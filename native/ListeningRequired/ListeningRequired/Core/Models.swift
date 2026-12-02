import Foundation

public enum ListeningLane: String, CaseIterable, Codable, Sendable {
    case younger
    case guided
    case full

    public func allows(_ minimum: ListeningLane) -> Bool {
        guard
            let selectedIndex = Self.allCases.firstIndex(of: self),
            let minimumIndex = Self.allCases.firstIndex(of: minimum)
        else { return false }
        return selectedIndex >= minimumIndex
    }
}

public enum VerificationState: String, Codable, Sendable {
    case approved
    case exactDestinationRequired
    case caregiverPreviewRequired
}

public struct Track: Identifiable, Hashable, Codable, Sendable {
    public let id: String
    public let title: String
    public let artistID: String
    public let artistName: String
    public let monogram: String
    public let minimumLane: ListeningLane
    public let verification: VerificationState
    public let caregiverNote: String?

    public init(
        id: String,
        title: String,
        artistID: String,
        artistName: String,
        monogram: String,
        minimumLane: ListeningLane,
        verification: VerificationState,
        caregiverNote: String? = nil
    ) {
        self.id = id
        self.title = title
        self.artistID = artistID
        self.artistName = artistName
        self.monogram = monogram
        self.minimumLane = minimumLane
        self.verification = verification
        self.caregiverNote = caregiverNote
    }
}

public struct Artist: Identifiable, Hashable, Codable, Sendable {
    public let id: String
    public let name: String
    public let monogram: String
    public let genre: String
    public let culturalContext: String
    public let trackIDs: [String]

    public init(
        id: String,
        name: String,
        monogram: String,
        genre: String,
        culturalContext: String,
        trackIDs: [String]
    ) {
        self.id = id
        self.name = name
        self.monogram = monogram
        self.genre = genre
        self.culturalContext = culturalContext
        self.trackIDs = trackIDs
    }
}

public struct MusicCollection: Identifiable, Hashable, Codable, Sendable {
    public let id: String
    public let title: String
    public let subtitle: String
    public let symbol: String
    public let trackIDs: [String]
    public let isShared: Bool

    public init(
        id: String,
        title: String,
        subtitle: String,
        symbol: String,
        trackIDs: [String],
        isShared: Bool = false
    ) {
        self.id = id
        self.title = title
        self.subtitle = subtitle
        self.symbol = symbol
        self.trackIDs = trackIDs
        self.isShared = isShared
    }
}

public enum PlaybackStatus: Equatable, Sendable {
    case idle
    case resolving
    case caregiverPreviewRequired
    case externalHandoff
    case demoPlaying
    case demoPaused
    case unavailable(message: String)

    public var isObservablePlayback: Bool {
        self == .demoPlaying || self == .demoPaused
    }

    public var statusLabel: String {
        switch self {
        case .idle: "Nothing playing"
        case .resolving: "Checking this recording"
        case .caregiverPreviewRequired: "Caregiver preview required"
        case .externalHandoff: "Ready to open your music service"
        case .demoPlaying: "Playing in debug preview"
        case .demoPaused: "Paused in debug preview"
        case let .unavailable(message): message
        }
    }
}

public struct Catalog: Sendable {
    public let artists: [Artist]
    public let tracks: [Track]
    public let collections: [MusicCollection]

    public init(
        artists: [Artist],
        tracks: [Track],
        collections: [MusicCollection]
    ) {
        self.artists = artists
        self.tracks = tracks
        self.collections = collections
    }

    public func eligibleTracks(for lane: ListeningLane) -> [Track] {
        tracks.filter { lane.allows($0.minimumLane) }
    }

    public func track(id: String) -> Track? {
        tracks.first { $0.id == id }
    }

    public func artist(id: String) -> Artist? {
        artists.first { $0.id == id }
    }

    public var hasUniqueStableIDs: Bool {
        Set(tracks.map(\.id)).count == tracks.count
            && Set(artists.map(\.id)).count == artists.count
            && Set(collections.map(\.id)).count == collections.count
    }
}
