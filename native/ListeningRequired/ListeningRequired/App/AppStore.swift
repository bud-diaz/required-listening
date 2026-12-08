import Combine
import Foundation
import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

@MainActor
final class AppStore: ObservableObject {
    enum Tab: Hashable {
        case listen
        case explore
        case crate
        case profile
    }

    @Published var selectedTab: Tab = .listen
    @Published var lane: ListeningLane = .younger {
        didSet { SettingsStore.save(lane, forKey: .lane) }
    }
    @Published var currentTrack: Track?
    @Published var playbackStatus: PlaybackStatus = .idle
    @Published var isPlayerPresented = false
    @Published var likedTrackIDs: Set<String> = [] {
        didSet { SettingsStore.save(likedTrackIDs, forKey: .likedTrackIDs) }
    }
    @Published var savedArtistIDs: Set<String> = [] {
        didSet { SettingsStore.save(savedArtistIDs, forKey: .savedArtistIDs) }
    }
    @Published var searchQuery = ""
    @Published var customCollections: [MusicCollection] = [] {
        didSet { SettingsStore.save(customCollections, forKey: .customCollections) }
    }
    @Published private(set) var catalog = Catalog(artists: [], tracks: [], collections: [])
    @Published var providerSettings: ProviderSettings = .default {
        didSet { SettingsStore.save(providerSettings, forKey: .providerSettings) }
    }
    @Published private(set) var lessonPacks: [LessonPack] = LessonPack.bundled
    @Published private(set) var passedDownIndex: Int = 0

    private var passedDownTimer: Timer?

    /// Restores state persisted by the `didSet` observers above — without this, these properties
    /// would silently reset to their defaults on every relaunch.
    init() {
        if let savedProviderSettings = SettingsStore.load(ProviderSettings.self, forKey: .providerSettings) {
            providerSettings = savedProviderSettings
        }
        if let savedLane = SettingsStore.load(ListeningLane.self, forKey: .lane) {
            lane = savedLane
        }
        if let savedLikedTrackIDs = SettingsStore.load(Set<String>.self, forKey: .likedTrackIDs) {
            likedTrackIDs = savedLikedTrackIDs
        }
        if let savedSavedArtistIDs = SettingsStore.load(Set<String>.self, forKey: .savedArtistIDs) {
            savedArtistIDs = savedSavedArtistIDs
        }
        if let savedCollections = SettingsStore.load([MusicCollection].self, forKey: .customCollections) {
            customCollections = savedCollections
        }
    }

    var visibleTracks: [Track] {
        catalog.eligibleTracks(for: lane)
    }

    var playerIsActive: Bool {
        currentTrack != nil && playbackStatus != .idle
    }

    /// Called once at launch (after `CatalogSeeder.seedIfNeeded`) to source the catalog from the
    /// seeded 10-unit content instead of the retired `AppCatalog.sample` fixture.
    func loadCatalog(_ catalog: Catalog) {
        self.catalog = catalog
    }

    func openPlayer(for track: Track) {
        guard lane.allows(track.minimumLane) else {
            currentTrack = track
            playbackStatus = .unavailable(message: "This recording is outside the selected listening lane.")
            isPlayerPresented = true
            return
        }

        currentTrack = track
        switch track.verification {
        case .caregiverPreviewRequired:
            playbackStatus = .caregiverPreviewRequired
        case .exactDestinationRequired, .approved:
            playbackStatus = .externalHandoff
        }
        isPlayerPresented = true
    }

    func approvePreview() {
        guard currentTrack != nil else { return }
#if DEBUG
        playbackStatus = .demoPlaying
#else
        playbackStatus = .externalHandoff
#endif
    }

    func togglePlayback() {
#if DEBUG
        switch playbackStatus {
        case .demoPlaying:
            playbackStatus = .demoPaused
        case .demoPaused, .externalHandoff:
            playbackStatus = .demoPlaying
        case .caregiverPreviewRequired:
            break
        default:
            playbackStatus = .demoPaused
        }
#else
        playbackStatus = .externalHandoff
#endif
    }

    func toggleLike(_ track: Track) {
        if likedTrackIDs.contains(track.id) {
            likedTrackIDs.remove(track.id)
        } else {
            likedTrackIDs.insert(track.id)
        }
    }

    func toggleSavedArtist(_ artist: Artist) {
        if savedArtistIDs.contains(artist.id) {
            savedArtistIDs.remove(artist.id)
        } else {
            savedArtistIDs.insert(artist.id)
        }
    }

    func addCollection() {
        let count = customCollections.count + 1
        customCollections.append(
            MusicCollection(
                id: "family-collection-\(count)",
                title: "Family Collection \(count)",
                subtitle: "Private on this device",
                symbol: "waveform",
                trackIDs: []
            )
        )
    }

    @discardableResult
    func setProviderEnabled(_ enabled: Bool, for provider: MusicProvider) -> Bool {
        providerSettings.setEnabled(enabled, for: provider)
    }

    /// Starts (or restarts) a repeating ~6s rotation through the "Passed Down" track pool on
    /// Home. The Home card is responsible for calling this when it appears and whenever
    /// `selectedTab` becomes `.listen`, and `stopPassedDownRotation()` otherwise — tab visibility,
    /// not this view's own lifecycle inside a `LazyVStack`, is the authoritative "Home is active"
    /// signal.
    func startPassedDownRotation(poolCount: Int) {
        passedDownTimer?.invalidate()
        guard poolCount > 1 else { return }
        passedDownTimer = Timer.scheduledTimer(withTimeInterval: 6, repeats: true) { [weak self] _ in
            Task { @MainActor in
                self?.advancePassedDownTrack(poolCount: poolCount)
            }
        }
    }

    func stopPassedDownRotation() {
        passedDownTimer?.invalidate()
        passedDownTimer = nil
    }

    private func advancePassedDownTrack(poolCount: Int) {
        guard poolCount > 0 else { return }
        passedDownIndex = (passedDownIndex + 1) % poolCount
    }

    /// Manual rewind/fast-forward — also restarts the timer so a manual tap doesn't fight the
    /// next auto-tick.
    func stepPassedDownTrack(by delta: Int, poolCount: Int) {
        guard poolCount > 0 else { return }
        passedDownIndex = ((passedDownIndex + delta) % poolCount + poolCount) % poolCount
        startPassedDownRotation(poolCount: poolCount)
    }

    enum ProviderOpenAction {
        case direct(URL)
        case chooseAmong([MusicProvider], query: String)
        case noProvidersEnabled
    }

    /// Pure decision logic for the Red Track card's play button — the view owns
    /// `@Environment(\.openURL)` and a `.confirmationDialog` for the `chooseAmong` case, keeping
    /// this store free of UIKit/openURL usage like the rest of its surface.
    func openPlayPreferredProvider(for track: Track) -> ProviderOpenAction {
        let query = providerSearchQuery(for: track)
        if let provider = providerSettings.effectivePreferredProvider {
            guard let url = buildSearchURL(provider: provider, query: query) else { return .noProvidersEnabled }
            return .direct(url)
        }
        let enabled = MusicProvider.allCases.filter { providerSettings.enabledProviders.contains($0) }
        guard !enabled.isEmpty else { return .noProvidersEnabled }
        return .chooseAmong(enabled, query: query)
    }
}
