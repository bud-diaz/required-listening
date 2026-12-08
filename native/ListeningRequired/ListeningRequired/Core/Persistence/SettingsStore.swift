import Foundation

/// Lightweight UserDefaults-backed persistence for caregiver settings and app-level flags that
/// don't belong in the SwiftData schema (provider preferences, listening lane, onboarding state).
/// Unlike curriculum/account data, these are plain `Codable` values with no sync/versioning needs.
enum SettingsStore {
    enum Key: String {
        case providerSettings
        case lane
        case hasCompletedOnboarding
        case likedTrackIDs
        case savedArtistIDs
        case customCollections
    }

    static func save<T: Encodable>(_ value: T, forKey key: Key) {
        guard let data = try? JSONEncoder().encode(value) else { return }
        UserDefaults.standard.set(data, forKey: key.rawValue)
    }

    static func load<T: Decodable>(_ type: T.Type, forKey key: Key) -> T? {
        guard let data = UserDefaults.standard.data(forKey: key.rawValue) else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }

    static func bool(forKey key: Key) -> Bool {
        UserDefaults.standard.bool(forKey: key.rawValue)
    }

    static func setBool(_ value: Bool, forKey key: Key) {
        UserDefaults.standard.set(value, forKey: key.rawValue)
    }
}
