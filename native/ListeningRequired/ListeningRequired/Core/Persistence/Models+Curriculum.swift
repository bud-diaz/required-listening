import Foundation
import SwiftData

/// Seeded curriculum content + local progress. Entirely local-only — never synced to Supabase
/// (see the plan's architectural finding: curriculum progress is orthogonal to the connected-family
/// account/sync system in Expo too). Mirrors `src/content/schemas.ts`'s `Unit`/`Lesson`/`FinalProject`.
@Model
public final class SDUnit {
    @Attribute(.unique) public var id: String
    public var number: Int
    public var displayName: String
    public var monogram: String
    public var whyItMatters: String
    public var passedDownTrackID: String
    public var passedDownBlurb: String
    public var youngerListenerTrackIDs: [String]
    public var youngerListenerNote: String
    public var overviewSummary: [String]
    public var overviewClosing: String
    public var learnOutcomes: [String]
    public var estimatedMinutesPerLesson: Int
    public var contentFlags: [String]
    public var finalProjectPrompt: String
    public var finalProjectEarlyOptionIDs: [String]
    public var finalProjectLaterOptionIDs: [String]
    public var finalProjectInfluencedCount: Int

    @Relationship(deleteRule: .cascade, inverse: \SDTrack.unit)
    public var tracks: [SDTrack] = []
    @Relationship(deleteRule: .cascade, inverse: \SDLesson.unit)
    public var lessons: [SDLesson] = []

    public init(
        id: String,
        number: Int,
        displayName: String,
        monogram: String,
        whyItMatters: String,
        passedDownTrackID: String,
        passedDownBlurb: String,
        youngerListenerTrackIDs: [String],
        youngerListenerNote: String,
        overviewSummary: [String],
        overviewClosing: String,
        learnOutcomes: [String],
        estimatedMinutesPerLesson: Int,
        contentFlags: [String],
        finalProjectPrompt: String,
        finalProjectEarlyOptionIDs: [String],
        finalProjectLaterOptionIDs: [String],
        finalProjectInfluencedCount: Int
    ) {
        self.id = id
        self.number = number
        self.displayName = displayName
        self.monogram = monogram
        self.whyItMatters = whyItMatters
        self.passedDownTrackID = passedDownTrackID
        self.passedDownBlurb = passedDownBlurb
        self.youngerListenerTrackIDs = youngerListenerTrackIDs
        self.youngerListenerNote = youngerListenerNote
        self.overviewSummary = overviewSummary
        self.overviewClosing = overviewClosing
        self.learnOutcomes = learnOutcomes
        self.estimatedMinutesPerLesson = estimatedMinutesPerLesson
        self.contentFlags = contentFlags
        self.finalProjectPrompt = finalProjectPrompt
        self.finalProjectEarlyOptionIDs = finalProjectEarlyOptionIDs
        self.finalProjectLaterOptionIDs = finalProjectLaterOptionIDs
        self.finalProjectInfluencedCount = finalProjectInfluencedCount
    }
}

@Model
public final class SDTrack {
    @Attribute(.unique) public var id: String
    public var unitID: String
    public var title: String
    public var artist: String
    public var type: String
    public var minLane: String
    public var youngerListener: Bool
    public var cleanVersionStatus: String
    public var contentFlags: [String]
    public var caregiverNote: String?
    public var requiresCaregiverPreview: Bool

    public var unit: SDUnit?

    public init(
        id: String,
        unitID: String,
        title: String,
        artist: String,
        type: String,
        minLane: String,
        youngerListener: Bool,
        cleanVersionStatus: String,
        contentFlags: [String],
        caregiverNote: String? = nil,
        requiresCaregiverPreview: Bool
    ) {
        self.id = id
        self.unitID = unitID
        self.title = title
        self.artist = artist
        self.type = type
        self.minLane = minLane
        self.youngerListener = youngerListener
        self.cleanVersionStatus = cleanVersionStatus
        self.contentFlags = contentFlags
        self.caregiverNote = caregiverNote
        self.requiresCaregiverPreview = requiresCaregiverPreview
    }
}

@Model
public final class SDLesson {
    @Attribute(.unique) public var id: String
    public var unitID: String
    public var number: Int
    public var title: String
    public var bodyBlocksJSON: Data
    public var listenTrackIDs: [String]
    public var noticeText: String
    public var talkText: String
    public var activityText: String?
    public var minLane: String
    public var requiresCaregiverContext: Bool
    public var caregiverNote: String?
    public var contentFlags: [String]

    public var unit: SDUnit?

    public init(
        id: String,
        unitID: String,
        number: Int,
        title: String,
        bodyBlocksJSON: Data,
        listenTrackIDs: [String],
        noticeText: String,
        talkText: String,
        activityText: String? = nil,
        minLane: String,
        requiresCaregiverContext: Bool,
        caregiverNote: String? = nil,
        contentFlags: [String]
    ) {
        self.id = id
        self.unitID = unitID
        self.number = number
        self.title = title
        self.bodyBlocksJSON = bodyBlocksJSON
        self.listenTrackIDs = listenTrackIDs
        self.noticeText = noticeText
        self.talkText = talkText
        self.activityText = activityText
        self.minLane = minLane
        self.requiresCaregiverContext = requiresCaregiverContext
        self.caregiverNote = caregiverNote
        self.contentFlags = contentFlags
    }
}

/// Mirrors `UnitOverviewAcknowledgement` (`src/domain/crate.ts`). Uniqueness on `(unitID, section)`
/// is enforced at the call site (check-then-insert) rather than a schema constraint, since
/// composite `#Unique` macros require iOS 18+ and this app targets iOS 17.
@Model
public final class SDUnitOverviewAcknowledgement {
    public var unitID: String
    public var section: String
    public var acknowledgedAt: Date

    public init(unitID: String, section: String, acknowledgedAt: Date) {
        self.unitID = unitID
        self.section = section
        self.acknowledgedAt = acknowledgedAt
    }
}

/// Mirrors Expo's flat `explored: string[]` keyed by `contentKey` (`src/domain/content-ref.ts`).
/// Deleting the row is how a lesson becomes "un-explored" again.
@Model
public final class SDExploredLesson {
    public var collectionID: String
    public var lessonID: String
    public var exploredAt: Date

    public init(collectionID: String, lessonID: String, exploredAt: Date) {
        self.collectionID = collectionID
        self.lessonID = lessonID
        self.exploredAt = exploredAt
    }
}

@Model
public final class SDFinalProjectResponse {
    @Attribute(.unique) public var unitID: String
    public var text: String
    public var earlyTrackIDs: [String]
    public var laterTrackIDs: [String]
    public var updatedAt: Date

    public init(unitID: String, text: String, earlyTrackIDs: [String], laterTrackIDs: [String], updatedAt: Date) {
        self.unitID = unitID
        self.text = text
        self.earlyTrackIDs = earlyTrackIDs
        self.laterTrackIDs = laterTrackIDs
        self.updatedAt = updatedAt
    }
}

/// Singleton checked at launch to decide whether `CatalogSeeder` needs to (re-)run.
@Model
public final class SDContentSeedState {
    @Attribute(.unique) public var singletonKey: String
    public var seedVersion: Int
    public var seededAt: Date

    public init(seedVersion: Int = 0, seededAt: Date = .distantPast) {
        self.singletonKey = "singleton"
        self.seedVersion = seedVersion
        self.seededAt = seededAt
    }
}
