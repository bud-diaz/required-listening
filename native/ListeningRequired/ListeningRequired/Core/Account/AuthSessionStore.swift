import Foundation

/// Keychain-backed persistence for the current `SupabaseSession`, mirroring the role
/// `authSessionStorage` plays in `src/services/supabase-client.ts`.
public actor AuthSessionStore {
    private let keychain = KeychainStore(service: "com.requiredlistening.app.supabase")
    private let account = "session"

    public init() {}

    public func load() -> SupabaseSession? {
        guard let data = keychain.load(account: account) else { return nil }
        return try? JSONDecoder().decode(SupabaseSession.self, from: data)
    }

    public func save(_ session: SupabaseSession) throws {
        let data = try JSONEncoder().encode(session)
        try keychain.save(data, account: account)
    }

    public func clear() {
        keychain.delete(account: account)
    }
}
