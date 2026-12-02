import Foundation
import SwiftData

/// SwiftData mirrors of `src/domain/connected-family.ts` + the server rows returned by
/// `src/services/connected-family-backend.ts`. These are synced-mirror models: the server is
/// authoritative, local copies exist for caregiver-session convenience and the listener's
/// offline cache (`SDSyncedChildSnapshot`/`SDOutboxMutation` below).
@Model
public final class SDFamily {
    @Attribute(.unique) public var id: String
    public var createdBy: String
    public var createdAt: Date
    public var deletedAt: Date?

    public init(id: String, createdBy: String, createdAt: Date, deletedAt: Date? = nil) {
        self.id = id
        self.createdBy = createdBy
        self.createdAt = createdAt
        self.deletedAt = deletedAt
    }
}

/// Mirrors a row from the `list_family_caregivers` RPC. Exactly one row has `role == "owner"`
/// per family (server-enforced).
@Model
public final class SDFamilyMember {
    @Attribute(.unique) public var authUserID: String
    public var email: String
    public var role: String
    public var joinedAt: Date

    public init(authUserID: String, email: String, role: String, joinedAt: Date) {
        self.authUserID = authUserID
        self.email = email
        self.role = role
        self.joinedAt = joinedAt
    }
}

@Model
public final class SDFamilyInvitation {
    @Attribute(.unique) public var id: String
    public var familyID: String
    public var invitedEmail: String
    public var status: String
    public var invitedBy: String
    public var createdAt: Date
    public var expiresAt: Date
    public var acceptedAt: Date?
    public var acceptedBy: String?

    public init(
        id: String,
        familyID: String,
        invitedEmail: String,
        status: String,
        invitedBy: String,
        createdAt: Date,
        expiresAt: Date,
        acceptedAt: Date? = nil,
        acceptedBy: String? = nil
    ) {
        self.id = id
        self.familyID = familyID
        self.invitedEmail = invitedEmail
        self.status = status
        self.invitedBy = invitedBy
        self.createdAt = createdAt
        self.expiresAt = expiresAt
        self.acceptedAt = acceptedAt
        self.acceptedBy = acceptedBy
    }
}

@Model
public final class SDChildProfile {
    @Attribute(.unique) public var id: String
    public var familyID: String
    public var nickname: String
    public var avatar: String
    public var lane: String
    public var providers: [String]
    public var autoReleaseNext: Bool
    public var shareMusicLibrary: Bool
    public var syncRevision: Int
    public var createdAt: Date

    public init(
        id: String,
        familyID: String,
        nickname: String,
        avatar: String,
        lane: String,
        providers: [String],
        autoReleaseNext: Bool,
        shareMusicLibrary: Bool,
        syncRevision: Int,
        createdAt: Date
    ) {
        self.id = id
        self.familyID = familyID
        self.nickname = nickname
        self.avatar = avatar
        self.lane = lane
        self.providers = providers
        self.autoReleaseNext = autoReleaseNext
        self.shareMusicLibrary = shareMusicLibrary
        self.syncRevision = syncRevision
        self.createdAt = createdAt
    }
}

/// One auth identity binds to at most one child (server-unique on `auth_user_id`).
@Model
public final class SDDeviceMembership {
    @Attribute(.unique) public var id: String
    public var authUserID: String
    public var familyID: String
    public var childID: String
    public var deviceLabel: String
    public var status: String
    public var lastSeenAt: Date?
    public var createdAt: Date
    public var revokedAt: Date?

    public init(
        id: String,
        authUserID: String,
        familyID: String,
        childID: String,
        deviceLabel: String,
        status: String,
        lastSeenAt: Date? = nil,
        createdAt: Date,
        revokedAt: Date? = nil
    ) {
        self.id = id
        self.authUserID = authUserID
        self.familyID = familyID
        self.childID = childID
        self.deviceLabel = deviceLabel
        self.status = status
        self.lastSeenAt = lastSeenAt
        self.createdAt = createdAt
        self.revokedAt = revokedAt
    }
}

/// Listener-only offline cache: one row per child, whole-document overwrite on every sync pull.
/// Mirrors `connected_snapshots` in `src/data/sqlite-sync-repository.ts`. JSON blobs rather than a
/// normalized relational model, matching Expo's own cache strategy for this read-mostly mirror.
@Model
public final class SDSyncedChildSnapshot {
    @Attribute(.unique) public var childID: String
    public var assignmentsJSON: Data
    public var crateJSON: Data
    public var reflectionsJSON: Data
    public var sharedCollectionsJSON: Data
    public var syncRevision: Int
    public var syncedAt: Date?

    public init(
        childID: String,
        assignmentsJSON: Data = Data(),
        crateJSON: Data = Data(),
        reflectionsJSON: Data = Data(),
        sharedCollectionsJSON: Data = Data(),
        syncRevision: Int = 0,
        syncedAt: Date? = nil
    ) {
        self.childID = childID
        self.assignmentsJSON = assignmentsJSON
        self.crateJSON = crateJSON
        self.reflectionsJSON = reflectionsJSON
        self.sharedCollectionsJSON = sharedCollectionsJSON
        self.syncRevision = syncRevision
        self.syncedAt = syncedAt
    }
}

/// FIFO-drained mutation queue, listener-only. Mirrors `connected_outbox`. `id` doubles as the
/// client mutation id the server's `mutation_receipts` idempotency ledger keys on.
@Model
public final class SDOutboxMutation {
    @Attribute(.unique) public var id: String
    public var childID: String
    public var kind: String
    public var payloadJSON: Data
    public var attempts: Int
    public var createdAt: Date
    public var lastError: String?

    public init(
        id: String,
        childID: String,
        kind: String,
        payloadJSON: Data,
        attempts: Int = 0,
        createdAt: Date,
        lastError: String? = nil
    ) {
        self.id = id
        self.childID = childID
        self.kind = kind
        self.payloadJSON = payloadJSON
        self.attempts = attempts
        self.createdAt = createdAt
        self.lastError = lastError
    }
}

/// Local-only singleton mirroring Expo's `DeviceMode`. Drives top-level navigation.
@Model
public final class SDDeviceModeState {
    @Attribute(.unique) public var singletonKey: String
    public var mode: String
    public var listenerChildID: String?
    public var listenerDeviceID: String?

    public init(mode: String = DeviceMode.unconfigured.rawValue, listenerChildID: String? = nil, listenerDeviceID: String? = nil) {
        self.singletonKey = "singleton"
        self.mode = mode
        self.listenerChildID = listenerChildID
        self.listenerDeviceID = listenerDeviceID
    }
}

/// Caregiver-side in-flight pairing challenge being displayed/polled. Not long-lived — cleared once
/// claimed/approved/rejected/cancelled/expired.
@Model
public final class SDPendingPairingChallenge {
    @Attribute(.unique) public var id: String
    public var childID: String
    public var code: String
    public var confirmationPhrase: String
    public var expiresAt: Date
    public var status: String

    public init(id: String, childID: String, code: String, confirmationPhrase: String, expiresAt: Date, status: String) {
        self.id = id
        self.childID = childID
        self.code = code
        self.confirmationPhrase = confirmationPhrase
        self.expiresAt = expiresAt
        self.status = status
    }
}

/// Mirrors Expo's `DEVICE_MODES` (`src/domain/connected-family.ts`).
public enum DeviceMode: String, Codable, Sendable, CaseIterable {
    case unconfigured
    case localFamily = "local-family"
    case caregiver
    case pendingListener = "pending-listener"
    case listener
    case revoked
}
