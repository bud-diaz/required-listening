import Foundation

public struct SupabaseUser: Codable, Sendable, Equatable {
    public let id: String
    public let email: String?
    public let isAnonymous: Bool?

    enum CodingKeys: String, CodingKey {
        case id, email
        case isAnonymous = "is_anonymous"
    }
}

/// Mirrors the GoTrue session shape `src/services/auth-session.ts` stores via
/// `src/data/secure-store-adapter.ts`. `expiresAt` is normalized to an absolute `Date` at decode
/// time (the server returns a unix-seconds timestamp; older GoTrue versions only return
/// `expires_in`, so it's computed from "now" in that case).
public struct SupabaseSession: Codable, Sendable, Equatable {
    public let accessToken: String
    public let refreshToken: String
    public let expiresAt: Date
    public let user: SupabaseUser

    public init(accessToken: String, refreshToken: String, expiresAt: Date, user: SupabaseUser) {
        self.accessToken = accessToken
        self.refreshToken = refreshToken
        self.expiresAt = expiresAt
        self.user = user
    }

    enum CodingKeys: String, CodingKey {
        case accessToken = "access_token"
        case refreshToken = "refresh_token"
        case expiresAt = "expires_at"
        case expiresIn = "expires_in"
        case user
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        accessToken = try container.decode(String.self, forKey: .accessToken)
        refreshToken = try container.decode(String.self, forKey: .refreshToken)
        user = try container.decode(SupabaseUser.self, forKey: .user)

        if let expiresAtSeconds = try container.decodeIfPresent(Double.self, forKey: .expiresAt) {
            expiresAt = Date(timeIntervalSince1970: expiresAtSeconds)
        } else {
            let expiresIn = try container.decodeIfPresent(Double.self, forKey: .expiresIn) ?? 3600
            expiresAt = Date().addingTimeInterval(expiresIn)
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(accessToken, forKey: .accessToken)
        try container.encode(refreshToken, forKey: .refreshToken)
        try container.encode(expiresAt.timeIntervalSince1970, forKey: .expiresAt)
        try container.encode(user, forKey: .user)
    }

    /// Mirrors the "refresh shortly before expiry" behavior the Supabase JS SDK's autoRefresh gives
    /// Expo for free — refresh once we're within 60s of expiry rather than waiting for a 401.
    public var needsRefresh: Bool {
        expiresAt.timeIntervalSinceNow < 60
    }
}
