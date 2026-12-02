import Foundation

/// 1:1 RPC wrappers mirroring the pairing calls in
/// `src/services/connected-family-backend.ts` (lines ~354-430), against the server functions in
/// `supabase/migrations/0004_functions.sql` and `0006_claim_by_code.sql`. Response shapes (array
/// vs. single object vs. void) are taken directly from each function's `returns` clause.
public struct PairingService: Sendable {
    private let rpcClient: SupabaseRPCClient

    public init(rpcClient: SupabaseRPCClient = .shared) {
        self.rpcClient = rpcClient
    }

    public struct CreatedChallenge: Sendable {
        public let id: String
        public let code: String
        public let confirmationPhrase: String
        public let expiresAt: Date
    }

    private struct CreatedChallengeRow: Decodable {
        let id: String
        let code: String
        let confirmationPhrase: String
        let expiresAt: Date
    }

    /// `create_pairing_challenge` returns `table(...)` — PostgREST encodes this as a JSON array.
    public func createPairingChallenge(childID: String, accessToken: String?) async throws -> CreatedChallenge {
        let rows: [CreatedChallengeRow] = try await rpcClient.call(
            "create_pairing_challenge",
            params: ["p_child_id": childID],
            accessToken: accessToken
        )
        guard let row = rows.first else {
            throw SupabaseError(kind: .decoding, message: "create_pairing_challenge returned no rows")
        }
        return CreatedChallenge(id: row.id, code: row.code, confirmationPhrase: row.confirmationPhrase, expiresAt: row.expiresAt)
    }

    public struct ChallengeStatus: Decodable, Sendable {
        public let id: String
        public let status: String
        public let confirmationPhrase: String
        public let expiresAt: Date
    }

    /// `pairing_challenges` is a plain table select (`.maybeSingle()` in Expo), not an RPC.
    public func getPairingChallengeStatus(challengeID: String, accessToken: String?) async throws -> ChallengeStatus? {
        let rows: [ChallengeStatus] = try await rpcClient.select(
            table: "pairing_challenges",
            query: ["id": "eq.\(challengeID)", "select": "id,status,confirmation_phrase,expires_at"],
            accessToken: accessToken
        )
        return rows.first
    }

    public enum ClaimResult: Sendable {
        case ok(confirmationPhrase: String)
        case failed(reason: String)
    }

    private struct ClaimRow: Decodable {
        let ok: Bool
        let reason: String?
        let confirmationPhrase: String?
    }

    /// `claim_pairing_challenge_by_code` returns `table(...)`. The server returns a uniform
    /// "wrong-code" shape for both "no such code" and "wrong code" to prevent challenge-existence
    /// enumeration — this wrapper does not try to distinguish those cases either.
    public func claimPairingChallengeByCode(code: String, accessToken: String?) async throws -> ClaimResult {
        let rows: [ClaimRow] = try await rpcClient.call(
            "claim_pairing_challenge_by_code",
            params: ["p_code": code],
            accessToken: accessToken
        )
        guard let row = rows.first else {
            throw SupabaseError(kind: .decoding, message: "claim_pairing_challenge_by_code returned no rows")
        }
        if row.ok, let confirmationPhrase = row.confirmationPhrase {
            return .ok(confirmationPhrase: confirmationPhrase)
        }
        return .failed(reason: row.reason ?? "wrong-code")
    }

    /// `approve_pairing_challenge` returns a single `device_memberships` row (composite type, not
    /// SETOF) — PostgREST encodes this as a single JSON object.
    public func approvePairingChallenge(challengeID: String, deviceLabel: String, accessToken: String?) async throws -> DeviceMembershipDTO {
        try await rpcClient.call(
            "approve_pairing_challenge",
            params: ["p_challenge_id": challengeID, "p_device_label": deviceLabel],
            accessToken: accessToken
        )
    }

    public func rejectPairingChallenge(challengeID: String, accessToken: String?) async throws {
        let _: EmptyRPCResponse = try await rpcClient.call(
            "reject_pairing_challenge",
            params: ["p_challenge_id": challengeID],
            accessToken: accessToken
        )
    }

    public func cancelPairingChallenge(challengeID: String, accessToken: String?) async throws {
        let _: EmptyRPCResponse = try await rpcClient.call(
            "cancel_pairing_challenge",
            params: ["p_challenge_id": challengeID],
            accessToken: accessToken
        )
    }

    /// The listener device discovers its own child binding this way — never from the claim
    /// response (matches Expo: `completeListenerPairing`). Returns `nil` if there's no active
    /// membership for the caller's identity.
    public func myActiveDeviceMembership(accessToken: String?) async throws -> DeviceMembershipDTO? {
        try await rpcClient.call("my_active_device_membership", accessToken: accessToken)
    }

    public func revokeDeviceMembership(membershipID: String, accessToken: String?) async throws {
        let _: EmptyRPCResponse = try await rpcClient.call(
            "revoke_device_membership",
            params: ["p_membership_id": membershipID],
            accessToken: accessToken
        )
    }

    public func listDeviceMemberships(familyID: String, accessToken: String?) async throws -> [DeviceMembershipDTO] {
        try await rpcClient.select(
            table: "device_memberships",
            query: ["family_id": "eq.\(familyID)"],
            accessToken: accessToken
        )
    }
}
