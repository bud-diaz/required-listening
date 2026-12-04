import Foundation

/// Outbound music-service links. Mirrors `src/lib/links.ts` — this app never plays audio itself,
/// it only opens a *search* on a provider the caregiver allowed, so it never claims a specific
/// version is the clean one.
public enum MusicProvider: String, CaseIterable, Codable, Sendable {
    case spotify
    case appleMusic = "apple-music"
    case youtubeMusic = "youtube-music"
    case youtube

    public var label: String {
        switch self {
        case .spotify: "Spotify"
        case .appleMusic: "Apple Music"
        case .youtubeMusic: "YouTube Music"
        case .youtube: "YouTube"
        }
    }
}

/// Mirrors `buildSearchUrl` in `src/lib/links.ts`.
public func buildSearchURL(provider: MusicProvider, query: String) -> URL? {
    guard let encoded = query.trimmingCharacters(in: .whitespacesAndNewlines)
        .addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) else { return nil }
    switch provider {
    case .spotify:
        return URL(string: "https://open.spotify.com/search/\(encoded)")
    case .appleMusic:
        return URL(string: "https://music.apple.com/us/search?term=\(encoded)")
    case .youtubeMusic:
        return URL(string: "https://music.youtube.com/search?q=\(encoded)")
    case .youtube:
        return URL(string: "https://www.youtube.com/results?search_query=\(encoded)")
    }
}

/// Mirrors `searchQueryFor` in `src/lib/links.ts`.
public func providerSearchQuery(for track: Track) -> String {
    "\(track.title) \(track.artistName)"
}

/// A caregiver's music-service preferences. Mirrors the `providers`/`preferredProvider` fields on
/// Expo's family settings.
public struct ProviderSettings: Codable, Sendable, Equatable {
    public var enabledProviders: Set<MusicProvider>
    public var preferredProvider: MusicProvider?

    public init(enabledProviders: Set<MusicProvider>, preferredProvider: MusicProvider?) {
        self.enabledProviders = enabledProviders
        self.preferredProvider = preferredProvider
    }

    public static let `default` = ProviderSettings(enabledProviders: Set(MusicProvider.allCases), preferredProvider: nil)

    /// A caregiver-chosen default only counts while its service is still enabled; disabling a
    /// service must fall back to asking every time rather than silently keeping a stale
    /// preference. Mirrors `effectivePreferredProvider` in `src/lib/links.ts`.
    public var effectivePreferredProvider: MusicProvider? {
        guard let preferredProvider, enabledProviders.contains(preferredProvider) else { return nil }
        return preferredProvider
    }

    /// Refuses to leave zero providers enabled. Clears `preferredProvider` if the provider being
    /// disabled was the preferred one. Returns `false` (no change made) if the toggle was refused.
    @discardableResult
    public mutating func setEnabled(_ enabled: Bool, for provider: MusicProvider) -> Bool {
        if enabled {
            enabledProviders.insert(provider)
            return true
        }
        guard enabledProviders.count > 1 else { return false }
        enabledProviders.remove(provider)
        if preferredProvider == provider {
            preferredProvider = nil
        }
        return true
    }
}
