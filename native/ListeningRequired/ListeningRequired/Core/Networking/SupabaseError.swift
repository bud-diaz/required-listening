import Foundation

public enum SupabaseErrorKind: Sendable {
    case network
    case decoding
    case auth(message: String)
    case postgrest(code: String?, message: String)
    /// RLS rejected the request or the token is no longer valid — the device's access was revoked.
    case unauthorized
}

public struct SupabaseError: Error, Sendable {
    public let kind: SupabaseErrorKind
    public let message: String
    public let statusCode: Int?

    public init(kind: SupabaseErrorKind, message: String, statusCode: Int? = nil) {
        self.kind = kind
        self.message = message
        self.statusCode = statusCode
    }

    /// Mirrors the regex Expo uses in `syncChild` to tell "this device's access was revoked"
    /// apart from an ordinary offline/network failure.
    public var indicatesRevokedAccess: Bool {
        if case .unauthorized = kind { return true }
        if statusCode == 401 || statusCode == 403 { return true }
        let haystack = message.lowercased()
        return ["no longer has access", "active listener membership", "required", "not authorized"]
            .contains { haystack.contains($0) }
    }

    static func from(data: Data, statusCode: Int) -> SupabaseError {
        struct PostgrestErrorBody: Decodable { let code: String?; let message: String?; let details: String?; let hint: String? }
        struct GoTrueErrorBody: Decodable { let error: String?; let error_description: String?; let msg: String?; let error_code: String? }

        let unauthorized = statusCode == 401 || statusCode == 403

        if let body = try? JSONDecoder().decode(PostgrestErrorBody.self, from: data), let message = body.message {
            let kind: SupabaseErrorKind = unauthorized ? .unauthorized : .postgrest(code: body.code, message: message)
            return SupabaseError(kind: kind, message: message, statusCode: statusCode)
        }
        if let body = try? JSONDecoder().decode(GoTrueErrorBody.self, from: data) {
            let message = body.msg ?? body.error_description ?? body.error ?? "Authentication error"
            return SupabaseError(kind: unauthorized ? .unauthorized : .auth(message: message), message: message, statusCode: statusCode)
        }
        let decodedBody = String(data: data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines)
        let fallback = (decodedBody?.isEmpty == false ? decodedBody : nil) ?? "Unknown error (status \(statusCode))"
        return SupabaseError(kind: unauthorized ? .unauthorized : .network, message: fallback, statusCode: statusCode)
    }
}
