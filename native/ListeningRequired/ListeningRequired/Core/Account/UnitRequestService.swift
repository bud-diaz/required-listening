import Foundation

/// Sends a family's artist/unit suggestion to the Required Listening team. Mirrors
/// `submitUnitRequest` in `src/services/unit-requests.ts`, calling the same `submit_unit_request`
/// RPC against the same `connected_families`-scoped client Expo uses. Anonymous call — no access
/// token required.
public struct UnitRequestService: Sendable {
    private let rpcClient: SupabaseRPCClient

    public init(rpcClient: SupabaseRPCClient = .shared) {
        self.rpcClient = rpcClient
    }

    public func submit(_ draft: UnitRequestDraft, clientRequestID: String = UUID().uuidString) async throws {
        var params: [String: Any] = [
            "p_client_request_id": clientRequestID,
            "p_request_type": draft.requestType.rawValue,
            "p_subject": draft.subject,
            "p_platform": "ios",
        ]
        params["p_why"] = draft.why ?? NSNull()
        params["p_must_hear"] = draft.mustHear ?? NSNull()
        params["p_listener_age"] = draft.listenerAge?.rawValue ?? NSNull()
        params["p_lane"] = draft.lane?.rawValue ?? NSNull()
        params["p_contact_name"] = draft.contactName ?? NSNull()
        params["p_contact_email"] = draft.contactEmail ?? NSNull()
        if let appVersion = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String {
            params["p_app_version"] = String(appVersion.prefix(32))
        } else {
            params["p_app_version"] = NSNull()
        }

        let _: EmptyRPCResponse = try await rpcClient.call(
            "submit_unit_request",
            params: params,
            accessToken: nil
        )
    }
}
