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

public enum LearningStage: String, CaseIterable, Codable, Sendable, Identifiable {
    case read
    case listen
    case notice
    case talk
    case crate

    public var id: String { rawValue }

    public var title: String {
        switch self {
        case .read: "Read"
        case .listen: "Listen"
        case .notice: "Notice"
        case .talk: "Talk"
        case .crate: "Add to Crate"
        }
    }

    public var systemImage: String {
        switch self {
        case .read: "book.closed.fill"
        case .listen: "headphones"
        case .notice: "eye.fill"
        case .talk: "bubble.left.and.bubble.right.fill"
        case .crate: "shippingbox.fill"
        }
    }
}

public struct Lesson: Identifiable, Hashable, Codable, Sendable {
    public let id: String
    public let title: String
    public let artistID: String
    public let trackID: String
    public let read: String
    public let notice: String
    public let talk: String

    public init(
        id: String,
        title: String,
        artistID: String,
        trackID: String,
        read: String,
        notice: String,
        talk: String
    ) {
        self.id = id
        self.title = title
        self.artistID = artistID
        self.trackID = trackID
        self.read = read
        self.notice = notice
        self.talk = talk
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
    public let lessons: [Lesson]
    public let collections: [MusicCollection]

    public init(
        artists: [Artist],
        tracks: [Track],
        lessons: [Lesson],
        collections: [MusicCollection]
    ) {
        self.artists = artists
        self.tracks = tracks
        self.lessons = lessons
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

    public func lesson(forTrackID trackID: String) -> Lesson? {
        lessons.first { $0.trackID == trackID }
    }

    public var hasUniqueStableIDs: Bool {
        Set(tracks.map(\.id)).count == tracks.count
            && Set(artists.map(\.id)).count == artists.count
            && Set(lessons.map(\.id)).count == lessons.count
            && Set(collections.map(\.id)).count == collections.count
    }
}

public enum AppCatalog {
    public static let sample = Catalog(
        artists: [
            Artist(
                id: "al-green",
                name: "Al Green",
                monogram: "AG",
                genre: "Soul · R&B",
                culturalContext: "Al Green’s expressive vocals, live instrumentation, and gospel-rooted phrasing helped shape the emotional foundation sampled and reinterpreted across hip-hop and modern R&B.",
                trackIDs: [
                    "al-green-tired-of-being-alone",
                    "al-green-lets-stay-together",
                    "al-green-love-and-happiness",
                ]
            ),
            Artist(
                id: "chief-keef",
                name: "Chief Keef",
                monogram: "CK",
                genre: "Chicago Drill · Hip-Hop",
                culturalContext: "Chief Keef helped move Chicago drill and internet-native regional culture into the center of a new generation’s sound, visual language, and independent release strategy.",
                trackIDs: ["chief-keef-love-sosa-instrumental", "chief-keef-citgo-instrumental"]
            ),
        ],
        tracks: [
            Track(
                id: "al-green-tired-of-being-alone",
                title: "Tired of Being Alone",
                artistID: "al-green",
                artistName: "Al Green",
                monogram: "AG",
                minimumLane: .younger,
                verification: .caregiverPreviewRequired,
                caregiverNote: "Preview the exact provider result before playing. The source pack does not verify a specific recording destination."
            ),
            Track(
                id: "al-green-lets-stay-together",
                title: "Let’s Stay Together",
                artistID: "al-green",
                artistName: "Al Green",
                monogram: "AG",
                minimumLane: .younger,
                verification: .caregiverPreviewRequired,
                caregiverNote: "Preview the exact provider result before playing."
            ),
            Track(
                id: "al-green-love-and-happiness",
                title: "Love and Happiness",
                artistID: "al-green",
                artistName: "Al Green",
                monogram: "AG",
                minimumLane: .younger,
                verification: .caregiverPreviewRequired,
                caregiverNote: "Preview the exact provider result before playing."
            ),
            Track(
                id: "chief-keef-love-sosa-instrumental",
                title: "Love Sosa (Instrumental)",
                artistID: "chief-keef",
                artistName: "Chief Keef",
                monogram: "CK",
                minimumLane: .younger,
                verification: .exactDestinationRequired,
                caregiverNote: "An official instrumental release is not confirmed; use external search only."
            ),
            Track(
                id: "chief-keef-citgo-instrumental",
                title: "Citgo (Instrumental)",
                artistID: "chief-keef",
                artistName: "Chief Keef",
                monogram: "CK",
                minimumLane: .younger,
                verification: .exactDestinationRequired,
                caregiverNote: "An official instrumental release is not confirmed; use external search only."
            ),
        ],
        lessons: [
            Lesson(
                id: "soul-foundation-emotional-vocals",
                title: "Soul as Emotional Storytelling",
                artistID: "al-green",
                trackID: "al-green-tired-of-being-alone",
                read: "Soul music connects gospel-rooted expression, live instrumentation, and stories about love, vulnerability, and community. Those choices became part of hip-hop’s musical vocabulary through sampling and reinterpretation.",
                notice: "Follow the vocal tone before the words. Where does the performance sound tender, urgent, or restrained?",
                talk: "What can a singer communicate through phrasing and tone that the lyrics alone cannot?"
            ),
        ],
        collections: [
            MusicCollection(
                id: "roots-and-branches",
                title: "Roots & Branches",
                subtitle: "Foundations for a new generation",
                symbol: "building.columns.fill",
                trackIDs: ["al-green-tired-of-being-alone", "al-green-lets-stay-together"]
            ),
            MusicCollection(
                id: "parent-kid-picks",
                title: "Parent + Kid Picks",
                subtitle: "Bangers to share together",
                symbol: "person.2.fill",
                trackIDs: ["al-green-love-and-happiness", "chief-keef-love-sosa-instrumental"],
                isShared: true
            ),
            MusicCollection(
                id: "chicago-essentials",
                title: "Chicago Essentials",
                subtitle: "A city’s sound across generations",
                symbol: "building.2.fill",
                trackIDs: ["chief-keef-love-sosa-instrumental", "chief-keef-citgo-instrumental"]
            ),
        ]
    )
}
