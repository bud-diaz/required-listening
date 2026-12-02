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
    @Published var lane: ListeningLane = .younger
    @Published var currentTrack: Track?
    @Published var playbackStatus: PlaybackStatus = .idle
    @Published var isPlayerPresented = false
    @Published var isLearningPresented = false
    @Published var likedTrackIDs: Set<String> = []
    @Published var savedArtistIDs: Set<String> = []
    @Published var completedStages: Set<LearningStage> = [.read]
    @Published var selectedLearningStage: LearningStage = .listen
    @Published var searchQuery = ""
    @Published var customCollections: [MusicCollection] = []

    let catalog = AppCatalog.sample

    var visibleTracks: [Track] {
        catalog.eligibleTracks(for: lane)
    }

    var activeLesson: Lesson? {
        guard let currentTrack else { return catalog.lessons.first }
        return catalog.lesson(forTrackID: currentTrack.id) ?? catalog.lessons.first
    }

    var playerIsActive: Bool {
        currentTrack != nil && playbackStatus != .idle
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

    func openLearning(for track: Track? = nil) {
        if let track { currentTrack = track }
        selectedLearningStage = completedStages.contains(.read) ? .listen : .read
        isLearningPresented = true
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

    func complete(_ stage: LearningStage) {
        completedStages.insert(stage)
        guard let index = LearningStage.allCases.firstIndex(of: stage) else { return }
        let nextIndex = LearningStage.allCases.index(after: index)
        if nextIndex < LearningStage.allCases.endIndex {
            selectedLearningStage = LearningStage.allCases[nextIndex]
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
}
