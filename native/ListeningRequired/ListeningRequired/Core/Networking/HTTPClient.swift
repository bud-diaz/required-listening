import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

public enum HTTPMethod: String {
    case get = "GET"
    case post = "POST"
}

public struct HTTPResponseEnvelope: Sendable {
    public let statusCode: Int
    public let data: Data
}

/// Minimal URLSession wrapper shared by `SupabaseAuthClient` and `SupabaseRPCClient`. Deliberately
/// thin: the app only ever calls a fixed, known set of GoTrue/PostgREST endpoints (see
/// `SupabaseAuthClient`/`SupabaseRPCClient`), so no general-purpose request builder is needed.
public actor HTTPClient {
    public static let shared = HTTPClient()

    private let session: URLSession

    public init(session: URLSession = .shared) {
        self.session = session
    }

    public func send(url: URL, method: HTTPMethod, headers: [String: String], body: Data?) async throws -> HTTPResponseEnvelope {
        var request = URLRequest(url: url)
        request.httpMethod = method.rawValue
        for (key, value) in headers {
            request.setValue(value, forHTTPHeaderField: key)
        }
        request.httpBody = body

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw SupabaseError(kind: .network, message: error.localizedDescription)
        }

        guard let http = response as? HTTPURLResponse else {
            throw SupabaseError(kind: .network, message: "No HTTP response received")
        }

        return HTTPResponseEnvelope(statusCode: http.statusCode, data: data)
    }
}
