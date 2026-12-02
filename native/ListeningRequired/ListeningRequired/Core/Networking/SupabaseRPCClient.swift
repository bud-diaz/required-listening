import Foundation

/// A no-payload marker for RPCs/table calls whose response body isn't needed by the caller.
public struct EmptyRPCResponse: Decodable, Sendable {}

/// PostgREST client scoped to the `connected_families` schema, mirroring
/// `src/services/supabase-client.ts`'s `db: { schema: 'connected_families' }` config and every
/// `supabase.rpc(...)` / `supabase.from(...)` call in `src/services/connected-family-backend.ts`.
public actor SupabaseRPCClient {
    public static let shared = SupabaseRPCClient()

    private let restBaseURL: URL
    private let anonKey: String
    private let schema: String
    private let http: HTTPClient

    public init(
        baseURL: URL = SupabaseSecrets.url,
        anonKey: String = SupabaseSecrets.anonKey,
        schema: String = "connected_families",
        http: HTTPClient = .shared
    ) {
        self.restBaseURL = baseURL.appendingPathComponent("rest/v1")
        self.anonKey = anonKey
        self.schema = schema
        self.http = http
    }

    /// `POST /rest/v1/rpc/<function>` — mirrors `supabase.rpc(function, params)`.
    @discardableResult
    public func call<Response: Decodable>(
        _ function: String,
        params: [String: Any] = [:],
        accessToken: String?
    ) async throws -> Response {
        let url = restBaseURL.appendingPathComponent("rpc/\(function)")
        let bodyData = try JSONSerialization.data(withJSONObject: params)

        let headers: [String: String] = [
            "apikey": anonKey,
            "Authorization": "Bearer \(accessToken ?? anonKey)",
            "Content-Type": "application/json",
            "Content-Profile": schema,
            "Accept-Profile": schema,
        ]

        let envelope = try await http.send(url: url, method: .post, headers: headers, body: bodyData)
        guard (200...299).contains(envelope.statusCode) else {
            throw SupabaseError.from(data: envelope.data, statusCode: envelope.statusCode)
        }
        if Response.self == EmptyRPCResponse.self {
            return EmptyRPCResponse() as! Response // swiftlint:disable:this force_cast
        }
        do {
            return try JSONDecoder.supabaseREST.decode(Response.self, from: envelope.data)
        } catch {
            throw SupabaseError(kind: .decoding, message: "Failed to decode \(function) response: \(error)")
        }
    }

    /// `GET /rest/v1/<table>?<query>` — mirrors `supabase.from(table).select(...)`.
    /// `query` values use PostgREST filter syntax, e.g. `["family_id": "eq.\(id)", "select": "*"]`.
    public func select<Response: Decodable>(
        table: String,
        query: [String: String] = [:],
        accessToken: String?
    ) async throws -> Response {
        let data = try await selectRaw(table: table, query: query, accessToken: accessToken)
        do {
            return try JSONDecoder.supabaseREST.decode(Response.self, from: data)
        } catch {
            throw SupabaseError(kind: .decoding, message: "Failed to decode \(table) response: \(error)")
        }
    }

    /// Same as `select`, but returns the raw JSON body undecoded — used by the sync engine to
    /// pass server rows straight into `SDSyncedChildSnapshot`'s JSON-blob fields without needing
    /// a full Swift domain model for content this app doesn't otherwise interpret (assignments,
    /// shared music collections — see the native port plan's scope boundaries).
    public func selectRaw(
        table: String,
        query: [String: String] = [:],
        accessToken: String?
    ) async throws -> Data {
        var components = URLComponents(url: restBaseURL.appendingPathComponent(table), resolvingAgainstBaseURL: false)!
        var items = query.map { URLQueryItem(name: $0.key, value: $0.value) }
        if query["select"] == nil {
            items.append(URLQueryItem(name: "select", value: "*"))
        }
        components.queryItems = items
        guard let url = components.url else {
            throw SupabaseError(kind: .network, message: "Invalid URL for table \(table)")
        }

        let headers: [String: String] = [
            "apikey": anonKey,
            "Authorization": "Bearer \(accessToken ?? anonKey)",
            "Accept-Profile": schema,
        ]

        let envelope = try await http.send(url: url, method: .get, headers: headers, body: nil)
        guard (200...299).contains(envelope.statusCode) else {
            throw SupabaseError.from(data: envelope.data, statusCode: envelope.statusCode)
        }
        return envelope.data
    }
}
