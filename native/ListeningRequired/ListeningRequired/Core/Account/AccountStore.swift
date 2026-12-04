import Foundation
import SwiftData
import Combine

/// Owns device-mode routing, the current Supabase auth session, and token refresh. Mirrors
/// the role `useConnectedFamilyStore`'s mode/session fields play in Expo, kept as its own
/// `ObservableObject` peer to `AppStore` rather than merged into it (see the native port plan's
/// Phase 8 rationale — very different lifecycles: in-memory UI chrome vs. network+Keychain
/// account state vs. SwiftData-backed content).
///
/// Family/caregiver-roster orchestration (`createFamily`, invitations, etc.) lives in
/// `FamilyService`/`CaregiverTeamView` (Phase 4) and is driven from here via `resolveMode()`'s
/// caregiver branch once wired in at Phase 8; this file owns only the auth/session/mode mechanics
/// that don't depend on those RPCs.
@MainActor
public final class AccountStore: ObservableObject {
    @Published public private(set) var mode: DeviceMode = .unconfigured
    @Published public private(set) var currentUserID: String?
    @Published public private(set) var currentUserEmail: String?
    @Published public private(set) var isBusy = false
    @Published public var lastErrorMessage: String?

    private let authClient: SupabaseAuthClient
    private let rpcClient: SupabaseRPCClient
    private let sessionStore: AuthSessionStore
    private let modelContext: ModelContext

    private var currentSession: SupabaseSession?

    public init(
        modelContext: ModelContext,
        authClient: SupabaseAuthClient = .shared,
        rpcClient: SupabaseRPCClient = .shared,
        sessionStore: AuthSessionStore = AuthSessionStore()
    ) {
        self.modelContext = modelContext
        self.authClient = authClient
        self.rpcClient = rpcClient
        self.sessionStore = sessionStore
        self.mode = Self.readPersistedMode(modelContext)
    }

    // MARK: - Mode persistence (SDDeviceModeState singleton)

    private static func readPersistedMode(_ context: ModelContext) -> DeviceMode {
        let descriptor = FetchDescriptor<SDDeviceModeState>()
        guard let existing = try? context.fetch(descriptor).first else { return .unconfigured }
        return DeviceMode(rawValue: existing.mode) ?? .unconfigured
    }

    private func modeState() -> SDDeviceModeState {
        let descriptor = FetchDescriptor<SDDeviceModeState>()
        if let existing = try? modelContext.fetch(descriptor).first {
            return existing
        }
        let created = SDDeviceModeState()
        modelContext.insert(created)
        return created
    }

    private func persistMode(_ newMode: DeviceMode, listenerChildID: String? = nil, listenerDeviceID: String? = nil) {
        let state = modeState()
        state.mode = newMode.rawValue
        if let listenerChildID { state.listenerChildID = listenerChildID }
        if let listenerDeviceID { state.listenerDeviceID = listenerDeviceID }
        if newMode == .unconfigured {
            state.listenerChildID = nil
            state.listenerDeviceID = nil
        }
        try? modelContext.save()
        mode = newMode
    }

    public var listenerChildID: String? { modeState().listenerChildID }
    public var listenerDeviceID: String? { modeState().listenerDeviceID }

    // MARK: - Session restore (call once at launch)

    public func restoreSessionOnLaunch() async {
        guard let session = await sessionStore.load() else {
            persistMode(.unconfigured)
            return
        }
        currentSession = session
        currentUserID = session.user.id
        currentUserEmail = session.user.email
        _ = await refreshIfNeeded()
        await resolveMode()
    }

    // MARK: - Caregiver identity: recoverable, adult-owned email OTP

    public func requestCaregiverOtp(email: String) async throws {
        isBusy = true
        defer { isBusy = false }
        try await authClient.requestOtp(email: email)
    }

    public func verifyCaregiverOtp(email: String, code: String) async throws {
        isBusy = true
        defer { isBusy = false }
        let session = try await authClient.verifyOtp(email: email, token: code)
        try await sessionStore.save(session)
        currentSession = session
        currentUserID = session.user.id
        currentUserEmail = session.user.email
        await resolveMode()
    }

    // MARK: - Listener identity: one anonymous Supabase user per device

    public func signInListenerAnonymously() async throws {
        if let currentSession, currentSession.user.isAnonymous == true {
            return
        }
        isBusy = true
        defer { isBusy = false }
        let session = try await authClient.signInAnonymously()
        try await sessionStore.save(session)
        currentSession = session
        currentUserID = session.user.id
        persistMode(.pendingListener)
    }

    // MARK: - Sign out

    public func signOut() async {
        if let currentSession {
            try? await authClient.signOut(accessToken: currentSession.accessToken)
        }
        await sessionStore.clear()
        currentSession = nil
        currentUserID = nil
        currentUserEmail = nil
        persistMode(.unconfigured)
    }

    // MARK: - Token refresh ("refresh 60s before expiry, retry once on 401")

    @discardableResult
    private func refreshIfNeeded() async -> Bool {
        guard let session = currentSession, session.needsRefresh else { return true }
        do {
            let refreshed = try await authClient.refreshSession(refreshToken: session.refreshToken)
            try await sessionStore.save(refreshed)
            currentSession = refreshed
            return true
        } catch {
            return false
        }
    }

    /// Call before any RPC that needs a valid bearer token.
    public func validAccessToken() async -> String? {
        _ = await refreshIfNeeded()
        return currentSession?.accessToken
    }

    /// Flips to `.revoked` when the server rejects a request as no-longer-authorized — call this
    /// from any RPC call site that catches a `SupabaseError` with `indicatesRevokedAccess == true`.
    public func markRevoked() {
        persistMode(.revoked)
    }

    /// Re-runs mode resolution — call after a listener device detects its own pairing approval
    /// (`ClaimCodeView`'s poll loop) so `mode` flips from `.pendingListener` to `.listener`.
    public func refreshMode() async {
        await resolveMode()
    }

    // MARK: - Mode resolution after sign-in

    /// Mirrors the post-auth probe Expo's `_layout.tsx` effect performs: an anonymous identity
    /// resolves its mode by checking for an active device membership (`my_active_device_membership`);
    /// a non-anonymous identity is a caregiver.
    private func resolveMode() async {
        guard let session = currentSession else {
            persistMode(.unconfigured)
            return
        }
        if session.user.isAnonymous == true {
            let membership: DeviceMembershipDTO? = try? await rpcClient.call(
                "my_active_device_membership",
                accessToken: session.accessToken
            )
            if let membership, membership.status == "active" {
                persistMode(.listener, listenerChildID: membership.childId, listenerDeviceID: membership.id)
            } else {
                persistMode(.pendingListener)
            }
        } else {
            persistMode(.caregiver)
        }
    }
}

/// Mirrors the `device_memberships` row shape used throughout
/// `src/services/connected-family-backend.ts`.
public struct DeviceMembershipDTO: Decodable, Sendable {
    public let id: String
    public let authUserId: String
    public let familyId: String
    public let childId: String
    public let deviceLabel: String
    public let status: String
    public let lastSeenAt: Date?
    public let createdAt: Date
    public let revokedAt: Date?
}
