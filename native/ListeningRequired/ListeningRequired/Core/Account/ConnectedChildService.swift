import Foundation

/// 1:1 wrappers for the remaining calls in `src/services/connected-family-backend.ts` that
/// `SyncEngine` needs: reading a child's server-side state and draining outbox mutations.
///
/// Per the native port's scope boundaries, the caregiver-assigns-lessons feature (assignments,
/// shared music library) has no native UI — so its read endpoints are passed through as raw JSON
/// straight into `SDSyncedChildSnapshot`'s blob fields rather than decoded into a full Swift
/// domain model this app doesn't otherwise interpret.
public struct ConnectedChildService: Sendable {
    private let rpcClient: SupabaseRPCClient

    public init(rpcClient: SupabaseRPCClient = .shared) {
        self.rpcClient = rpcClient
    }

    public func listAssignmentsRaw(childID: String, accessToken: String?) async throws -> Data {
        try await rpcClient.selectRaw(
            table: "lesson_assignments",
            query: ["child_id": "eq.\(childID)", "order": "queue_position.asc"],
            accessToken: accessToken
        )
    }

    public func listChildCrateRaw(childID: String, accessToken: String?) async throws -> Data {
        try await rpcClient.selectRaw(
            table: "crate_entries",
            query: ["child_id": "eq.\(childID)", "deleted_at": "is.null", "order": "created_at.asc"],
            accessToken: accessToken
        )
    }

    public func listChildReflectionsRaw(childID: String, accessToken: String?) async throws -> Data {
        try await rpcClient.selectRaw(
            table: "reflections",
            query: ["child_id": "eq.\(childID)", "visibility": "eq.family", "deleted_at": "is.null", "order": "created_at.asc"],
            accessToken: accessToken
        )
    }

    public func listSharedMusicCollectionsRaw(childID: String, accessToken: String?) async throws -> Data {
        try await rpcClient.selectRaw(
            table: "shared_music_collections",
            query: ["child_id": "eq.\(childID)", "deleted_at": "is.null", "order": "created_at.asc"],
            accessToken: accessToken
        )
    }

    public struct ChildDTO: Decodable, Sendable {
        public let id: String
        public let familyId: String
        public let nickname: String
        public let avatar: String
        public let lane: String
        public let providers: [String]
        public let autoReleaseNext: Bool
        public let shareMusicLibrary: Bool
        public let syncRevision: Int
        public let createdAt: Date
    }

    public func getChild(childID: String, accessToken: String?) async throws -> ChildDTO? {
        let rows: [ChildDTO] = try await rpcClient.select(
            table: "children",
            query: ["id": "eq.\(childID)"],
            accessToken: accessToken
        )
        return rows.first
    }

    public struct FeatureFlagsDTO: Decodable, Sendable {
        public let pairingEnabled: Bool
        public let autoReleaseEnabled: Bool
    }

    public func getFeatureFlags(accessToken: String?) async throws -> FeatureFlagsDTO {
        let rows: [FeatureFlagsDTO] = try await rpcClient.select(
            table: "feature_flags",
            query: ["id": "eq.true", "select": "pairing_enabled,auto_release_enabled"],
            accessToken: accessToken
        )
        guard let row = rows.first else {
            throw SupabaseError(kind: .decoding, message: "feature_flags row missing")
        }
        return row
    }

    public func touchDeviceMembership(platform: String, appVersion: String, accessToken: String?) async throws -> DeviceMembershipDTO? {
        try await rpcClient.call(
            "touch_device_membership",
            params: ["p_platform": platform, "p_app_version": appVersion],
            accessToken: accessToken
        )
    }

    // MARK: - Outbox mutation dispatch targets

    public func completeConnectedAssignment(assignmentID: String, clientMutationID: String, accessToken: String?) async throws {
        let _: EmptyRPCResponse = try await rpcClient.call(
            "complete_assignment",
            params: ["p_assignment_id": assignmentID, "p_client_mutation_id": clientMutationID],
            accessToken: accessToken
        )
    }

    public func saveChildCrateEntry(clientMutationID: String, payload: sending [String: Any], accessToken: String?) async throws {
        let _: EmptyRPCResponse = try await rpcClient.call(
            "save_crate_entry",
            params: ["p_client_mutation_id": clientMutationID, "p_payload": payload],
            accessToken: accessToken
        )
    }

    public func saveChildReflection(clientMutationID: String, payload: sending [String: Any], accessToken: String?) async throws {
        let _: EmptyRPCResponse = try await rpcClient.call(
            "save_family_reflection",
            params: ["p_client_mutation_id": clientMutationID, "p_payload": payload],
            accessToken: accessToken
        )
    }

    public func recordAssignmentProgress(assignmentID: String, stage: String, clientMutationID: String, accessToken: String?) async throws {
        let _: EmptyRPCResponse = try await rpcClient.call(
            "record_assignment_progress",
            params: ["p_assignment_id": assignmentID, "p_stage": stage, "p_client_mutation_id": clientMutationID],
            accessToken: accessToken
        )
    }

    public func recordOperationalEvent(
        eventType: String,
        outcome: String,
        reasonCode: String,
        platform: String,
        appVersion: String,
        accessToken: String?
    ) async throws {
        let _: EmptyRPCResponse = try await rpcClient.call(
            "record_operational_event",
            params: [
                "p_event_type": eventType,
                "p_outcome": outcome,
                "p_reason_code": reasonCode,
                "p_platform": platform,
                "p_app_version": appVersion,
            ],
            accessToken: accessToken
        )
    }
}
