import Foundation
import SwiftData

/// 1:1 port of `syncChild` (`src/stores/connected-family-store.ts:611-699`): drain the local
/// outbox in strict FIFO order, then pull-and-overwrite the authoritative server snapshot
/// (server-wins, no field-level merge). Listener-mode devices maintain the offline
/// snapshot/outbox; caregiver devices always read live — same asymmetry as Expo's
/// `useListenerCache` gate.
@MainActor
public final class SyncEngine: ObservableObject {
    public enum SyncStatus: Equatable, Sendable {
        case idle
        case syncing
        case ready
        case offline(message: String)
        case revoked
    }

    @Published public private(set) var statusByChild: [String: SyncStatus] = [:]
    @Published public private(set) var lastSyncedAtByChild: [String: Date] = [:]

    private let modelContext: ModelContext
    private let accountStore: AccountStore
    private let service: ConnectedChildService

    public init(modelContext: ModelContext, accountStore: AccountStore, service: ConnectedChildService = ConnectedChildService()) {
        self.modelContext = modelContext
        self.accountStore = accountStore
        self.service = service
    }

    public func syncChild(_ childID: String) async {
        statusByChild[childID] = .syncing
        let isListener = accountStore.mode == .listener
        let token = await accountStore.validAccessToken()

        do {
            _ = try await service.getFeatureFlags(accessToken: token)
            _ = try await service.touchDeviceMembership(platform: "ios", appVersion: appVersionString, accessToken: token)

            if isListener {
                try await drainOutbox(childID: childID, accessToken: token)
            }

            try await pullCloudChild(childID: childID, accessToken: token, persistSnapshot: isListener)

            statusByChild[childID] = .ready
            lastSyncedAtByChild[childID] = Date()
        } catch {
            handleSyncFailure(childID: childID, error: error, isListener: isListener)
        }
    }

    // MARK: - Outbox drain (listener only)

    private func drainOutbox(childID: String, accessToken: String?) async throws {
        let descriptor = FetchDescriptor<SDOutboxMutation>(
            predicate: #Predicate { $0.childID == childID },
            sortBy: [SortDescriptor(\.createdAt, order: .forward)]
        )
        let outbox = try modelContext.fetch(descriptor)
        for mutation in outbox {
            do {
                try await dispatch(mutation, accessToken: accessToken)
                modelContext.delete(mutation)
                try modelContext.save()
            } catch {
                mutation.attempts += 1
                mutation.lastError = String(describing: error)
                try? modelContext.save()
                // Strict in-order delivery: abort the rest of this pass, retry from the top next sync.
                throw error
            }
        }
    }

    // nonisolated: a pure function of its argument, touching no instance state. Marking it
    // nonisolated (rather than inheriting SyncEngine's @MainActor) keeps its result from being
    // treated as "derived from main-actor-isolated state" when sent across the actor boundary.
    private nonisolated func decodePayload(_ data: Data) -> [String: Any] {
        (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
    }

    private func dispatch(_ mutation: SDOutboxMutation, accessToken: String?) async throws {
        switch mutation.kind {
        case "operational-event":
            let payload = decodePayload(mutation.payloadJSON)
            try await service.recordOperationalEvent(
                eventType: payload["eventType"] as? String ?? "sync",
                outcome: payload["outcome"] as? String ?? "failed",
                reasonCode: payload["reasonCode"] as? String ?? "none",
                platform: payload["platform"] as? String ?? "ios",
                appVersion: payload["appVersion"] as? String ?? appVersionString,
                accessToken: accessToken
            )
        case "complete-assignment":
            let payload = decodePayload(mutation.payloadJSON)
            guard let assignmentID = payload["assignmentId"] as? String else { return }
            try await service.completeConnectedAssignment(assignmentID: assignmentID, clientMutationID: mutation.id, accessToken: accessToken)
        case "add-crate-entry":
            // Decoded inline (not through a shared local) so the compiler can see this is a
            // fresh, unaliased value when it's sent across the actor boundary below.
            try await service.saveChildCrateEntry(clientMutationID: mutation.id, payload: decodePayload(mutation.payloadJSON), accessToken: accessToken)
        case "add-reflection":
            try await service.saveChildReflection(clientMutationID: mutation.id, payload: decodePayload(mutation.payloadJSON), accessToken: accessToken)
        default: // "record-progress"
            let payload = decodePayload(mutation.payloadJSON)
            guard let assignmentID = payload["assignmentId"] as? String, let stage = payload["stage"] as? String else { return }
            try await service.recordAssignmentProgress(assignmentID: assignmentID, stage: stage, clientMutationID: mutation.id, accessToken: accessToken)
        }
    }

    // MARK: - Pull + overwrite

    private func pullCloudChild(childID: String, accessToken: String?, persistSnapshot: Bool) async throws {
        async let assignmentsTask = service.listAssignmentsRaw(childID: childID, accessToken: accessToken)
        async let crateTask = service.listChildCrateRaw(childID: childID, accessToken: accessToken)
        async let reflectionsTask = service.listChildReflectionsRaw(childID: childID, accessToken: accessToken)
        async let sharedTask = service.listSharedMusicCollectionsRaw(childID: childID, accessToken: accessToken)
        async let childTask = service.getChild(childID: childID, accessToken: accessToken)

        let (assignmentsData, crateData, reflectionsData, sharedData, childDTO) =
            try await (assignmentsTask, crateTask, reflectionsTask, sharedTask, childTask)

        guard let childDTO else {
            throw SupabaseError(kind: .unauthorized, message: "This listener device no longer has access to the child profile.")
        }

        if persistSnapshot {
            let snapshotDescriptor = FetchDescriptor<SDSyncedChildSnapshot>(predicate: #Predicate { $0.childID == childID })
            let snapshot = (try? modelContext.fetch(snapshotDescriptor).first) ?? {
                let created = SDSyncedChildSnapshot(childID: childID)
                modelContext.insert(created)
                return created
            }()
            snapshot.assignmentsJSON = assignmentsData
            snapshot.crateJSON = crateData
            snapshot.reflectionsJSON = reflectionsData
            snapshot.sharedCollectionsJSON = sharedData
            snapshot.syncRevision = childDTO.syncRevision
            snapshot.syncedAt = Date()
        }

        upsertChildProfile(childDTO)
        try modelContext.save()
    }

    private func upsertChildProfile(_ dto: ConnectedChildService.ChildDTO) {
        let dtoID = dto.id
        let descriptor = FetchDescriptor<SDChildProfile>(predicate: #Predicate { $0.id == dtoID })
        if let existing = try? modelContext.fetch(descriptor).first {
            existing.nickname = dto.nickname
            existing.avatar = dto.avatar
            existing.lane = dto.lane
            existing.providers = dto.providers
            existing.autoReleaseNext = dto.autoReleaseNext
            existing.shareMusicLibrary = dto.shareMusicLibrary
            existing.syncRevision = dto.syncRevision
        } else {
            let created = SDChildProfile(
                id: dto.id,
                familyID: dto.familyId,
                nickname: dto.nickname,
                avatar: dto.avatar,
                lane: dto.lane,
                providers: dto.providers,
                autoReleaseNext: dto.autoReleaseNext,
                shareMusicLibrary: dto.shareMusicLibrary,
                syncRevision: dto.syncRevision,
                createdAt: dto.createdAt
            )
            modelContext.insert(created)
        }
    }

    // MARK: - Failure handling

    private func hasCachedSnapshot(childID: String) -> Bool {
        let descriptor = FetchDescriptor<SDSyncedChildSnapshot>(predicate: #Predicate { $0.childID == childID })
        return (try? modelContext.fetch(descriptor).first) != nil
    }

    private func handleSyncFailure(childID: String, error: Error, isListener: Bool) {
        let supabaseError = error as? SupabaseError
        let message = supabaseError?.message ?? String(describing: error)
        let revoked = supabaseError?.indicatesRevokedAccess ?? false

        if revoked {
            if isListener { accountStore.markRevoked() }
            statusByChild[childID] = .revoked
            return
        }

        let hasCache = isListener && hasCachedSnapshot(childID: childID)
        statusByChild[childID] = .offline(message: hasCache ? message : "No cached lessons are available. \(message)")
    }

    private var appVersionString: String {
        Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0.1.0"
    }
}
