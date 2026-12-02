import Foundation

/// 1:1 RPC wrappers mirroring `src/services/connected-family-backend.ts`'s family/caregiver
/// calls (lines ~202-304), against `supabase/migrations/0010_multi_caregiver.sql`. Minimum
/// viable per the native port plan's scope decision — one roster screen, no bespoke onboarding
/// beyond what the RPCs require.
public struct FamilyService: Sendable {
    private let rpcClient: SupabaseRPCClient

    public init(rpcClient: SupabaseRPCClient = .shared) {
        self.rpcClient = rpcClient
    }

    public struct FamilyDTO: Decodable, Sendable {
        public let id: String
        public let createdBy: String
        public let createdAt: Date
        public let deletedAt: Date?
    }

    public func createFamily(accessToken: String?) async throws -> FamilyDTO {
        try await rpcClient.call("create_family", accessToken: accessToken)
    }

    public func deleteFamily(accessToken: String?) async throws {
        let _: EmptyRPCResponse = try await rpcClient.call("delete_family", accessToken: accessToken)
    }

    public struct FamilyInvitationDTO: Decodable, Sendable {
        public let id: String
        public let familyId: String
        public let invitedEmail: String
        public let status: String
        public let invitedBy: String
        public let createdAt: Date
        public let expiresAt: Date
        public let acceptedAt: Date?
        public let acceptedBy: String?
    }

    /// Owner only. Replaces any still-pending invitation already sent to the same email.
    public func inviteCaregiver(email: String, accessToken: String?) async throws -> FamilyInvitationDTO {
        try await rpcClient.call("create_family_invitation", params: ["p_email": email], accessToken: accessToken)
    }

    public func revokeInvitation(invitationID: String, accessToken: String?) async throws {
        let _: EmptyRPCResponse = try await rpcClient.call(
            "revoke_family_invitation",
            params: ["p_invitation_id": invitationID],
            accessToken: accessToken
        )
    }

    /// What a newly-signed-in caregiver sees before deciding whether to create their own family.
    public func myPendingInvitations(accessToken: String?) async throws -> [FamilyInvitationDTO] {
        try await rpcClient.call("my_pending_invitations", accessToken: accessToken)
    }

    /// Every invitation (any status) ever sent for the caller's own family.
    public func listFamilyInvitations(familyID: String, accessToken: String?) async throws -> [FamilyInvitationDTO] {
        try await rpcClient.select(
            table: "family_invitations",
            query: ["family_id": "eq.\(familyID)", "order": "created_at.desc"],
            accessToken: accessToken
        )
    }

    /// Joins the inviting family as a 'caregiver'. Fails if this identity already belongs to one.
    public func acceptInvitation(invitationID: String, accessToken: String?) async throws -> FamilyDTO {
        try await rpcClient.call(
            "accept_family_invitation",
            params: ["p_invitation_id": invitationID],
            accessToken: accessToken
        )
    }

    public struct FamilyCaregiverDTO: Decodable, Sendable {
        public let authUserId: String
        public let email: String
        public let role: String
        public let joinedAt: Date
    }

    /// Every caregiver on the caller's own family, including fellow caregivers' emails.
    public func listFamilyCaregivers(accessToken: String?) async throws -> [FamilyCaregiverDTO] {
        try await rpcClient.call("list_family_caregivers", accessToken: accessToken)
    }

    /// Owner only; cannot remove themselves (transfer ownership first).
    public func removeCaregiver(authUserID: String, accessToken: String?) async throws {
        let _: EmptyRPCResponse = try await rpcClient.call(
            "remove_caregiver",
            params: ["p_auth_user_id": authUserID],
            accessToken: accessToken
        )
    }

    /// Owner only. The target must already be an accepted caregiver on the same family.
    public func transferFamilyOwnership(newOwnerAuthUserID: String, accessToken: String?) async throws {
        let _: EmptyRPCResponse = try await rpcClient.call(
            "transfer_family_ownership",
            params: ["p_new_owner_auth_user_id": newOwnerAuthUserID],
            accessToken: accessToken
        )
    }

    /// Non-owner only — the owner must transfer ownership before they can leave.
    public func leaveFamily(accessToken: String?) async throws {
        let _: EmptyRPCResponse = try await rpcClient.call("leave_family", accessToken: accessToken)
    }
}
