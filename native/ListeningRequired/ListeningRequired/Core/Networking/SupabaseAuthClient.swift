import Foundation

/// GoTrue REST client. 1:1 mirror of `src/services/auth-session.ts`'s calls into
/// `supabase.auth.*`, hand-rolled against the GoTrue HTTP contract (verified against
/// `node_modules/@supabase/auth-js`) rather than depending on the official Swift SDK — see the
/// native port plan's Phase 0 rationale.
public actor SupabaseAuthClient {
    public static let shared = SupabaseAuthClient()

    private let baseURL: URL
    private let anonKey: String
    private let http: HTTPClient

    public init(baseURL: URL = SupabaseSecrets.url, anonKey: String = SupabaseSecrets.anonKey, http: HTTPClient = .shared) {
        self.baseURL = baseURL.appendingPathComponent("auth/v1")
        self.anonKey = anonKey
        self.http = http
    }

    /// Caregiver identity: recoverable, adult-owned email OTP.
    public func requestOtp(email: String) async throws {
        let body: [String: Any] = [
            "email": email,
            "data": [String: Any](),
            "create_user": true,
            "gotrue_meta_security": ["captcha_token": NSNull()],
        ]
        _ = try await send(path: "otp", body: body)
    }

    public func verifyOtp(email: String, token: String) async throws -> SupabaseSession {
        let body: [String: Any] = [
            "email": email,
            "token": token,
            "type": "email",
            "gotrue_meta_security": ["captcha_token": NSNull()],
        ]
        let envelope = try await send(path: "verify", body: body)
        return try decodeSession(envelope.data)
    }

    /// Listener identity: one anonymous Supabase user per device, scoped to one child at pairing time.
    public func signInAnonymously() async throws -> SupabaseSession {
        let body: [String: Any] = [
            "data": [String: Any](),
            "gotrue_meta_security": ["captcha_token": NSNull()],
        ]
        let envelope = try await send(path: "signup", body: body)
        return try decodeSession(envelope.data)
    }

    public func refreshSession(refreshToken: String) async throws -> SupabaseSession {
        let body: [String: Any] = ["refresh_token": refreshToken]
        let envelope = try await send(path: "token", query: "grant_type=refresh_token", body: body)
        return try decodeSession(envelope.data)
    }

    public func signOut(accessToken: String) async throws {
        _ = try await send(path: "logout", query: "scope=global", body: nil, bearer: accessToken)
    }

    private func decodeSession(_ data: Data) throws -> SupabaseSession {
        do {
            return try JSONDecoder.supabaseREST.decode(SupabaseSession.self, from: data)
        } catch {
            throw SupabaseError(kind: .decoding, message: "Failed to decode session: \(error)")
        }
    }

    private func send(path: String, query: String? = nil, body: [String: Any]?, bearer: String? = nil) async throws -> HTTPResponseEnvelope {
        var urlString = baseURL.appendingPathComponent(path).absoluteString
        if let query { urlString += "?\(query)" }
        guard let url = URL(string: urlString) else {
            throw SupabaseError(kind: .network, message: "Invalid URL for \(path)")
        }

        let headers: [String: String] = [
            "apikey": anonKey,
            "Authorization": "Bearer \(bearer ?? anonKey)",
            "Content-Type": "application/json",
        ]

        let bodyData: Data?
        if let body {
            bodyData = try JSONSerialization.data(withJSONObject: body)
        } else {
            bodyData = nil
        }

        let envelope = try await http.send(url: url, method: .post, headers: headers, body: bodyData)
        guard (200...299).contains(envelope.statusCode) else {
            throw SupabaseError.from(data: envelope.data, statusCode: envelope.statusCode)
        }
        return envelope
    }
}
