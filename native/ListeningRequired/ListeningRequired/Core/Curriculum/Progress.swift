import Foundation

/// `UNIT_OVERVIEW_SECTIONS` from `src/domain/crate.ts`.
public enum OverviewSection: String, CaseIterable, Codable, Sendable {
    case why
    case music
    case briefing
}

/// The core collection id for the 10 base units, mirrors `CORE_COLLECTION_ID` in
/// `src/domain/content-ref.ts`.
public let coreCollectionID = "core-v1"

public struct UnitOverviewAck: Sendable, Equatable {
    public let unitID: String
    public let section: OverviewSection
    public init(unitID: String, section: OverviewSection) {
        self.unitID = unitID
        self.section = section
    }
}

public struct ExploredRef: Sendable, Equatable, Hashable {
    public let collectionID: String
    public let lessonID: String
    public init(collectionID: String, lessonID: String) {
        self.collectionID = collectionID
        self.lessonID = lessonID
    }
}

public struct LessonSummary: Sendable, Equatable {
    public let id: String
    public let minLane: ListeningLane
    public init(id: String, minLane: ListeningLane) {
        self.id = id
        self.minLane = minLane
    }
}

/// Pure port of `src/domain/progress.ts` + the lane-visibility helpers in `src/content/index.ts`.
/// Deliberately takes plain value types rather than SwiftData `@Model` types directly, so this
/// gating logic stays unit-testable (and Linux-buildable) independent of SwiftData's macro
/// support — the thin SwiftUI views map `SDUnit`/`SDLesson`/`SDUnitOverviewAcknowledgement`/
/// `SDExploredLesson` into these value types before calling in.
public enum Progress {
    public static func hasAcknowledgedUnitOverviewSection(
        _ acknowledgements: [UnitOverviewAck],
        unitID: String,
        section: OverviewSection
    ) -> Bool {
        acknowledgements.contains { $0.unitID == unitID && $0.section == section }
    }

    public static func isUnitOverviewComplete(_ acknowledgements: [UnitOverviewAck], unitID: String) -> Bool {
        OverviewSection.allCases.allSatisfy { section in
            hasAcknowledgedUnitOverviewSection(acknowledgements, unitID: unitID, section: section)
        }
    }

    public static func firstIncompleteUnitOverviewSection(
        _ acknowledgements: [UnitOverviewAck],
        unitID: String
    ) -> OverviewSection? {
        OverviewSection.allCases.first { section in
            !hasAcknowledgedUnitOverviewSection(acknowledgements, unitID: unitID, section: section)
        }
    }

    public static func isContentExplored(_ explored: [ExploredRef], collectionID: String, lessonID: String) -> Bool {
        explored.contains(ExploredRef(collectionID: collectionID, lessonID: lessonID))
    }

    public static func visibleLessons(_ lessons: [LessonSummary], lane: ListeningLane) -> [LessonSummary] {
        lessons.filter { lane.allows($0.minLane) }
    }

    /// Completion follows the family's current lane and requires every visible checkpoint —
    /// mirrors `isRouteComplete` in `src/domain/progress.ts`.
    public static func isRouteComplete(
        _ lessons: [LessonSummary],
        lane: ListeningLane,
        explored: [ExploredRef],
        collectionID: String = coreCollectionID
    ) -> Bool {
        let visible = visibleLessons(lessons, lane: lane)
        guard !visible.isEmpty else { return false }
        return visible.allSatisfy { isContentExplored(explored, collectionID: collectionID, lessonID: $0.id) }
    }

    /// Count of lane-visible lessons explored so far — unlike `isRouteComplete`, this is a partial
    /// count, so the Home-tab tracker can move after a single lesson instead of only flipping once
    /// every lesson in the unit is done.
    public static func exploredLessonCount(
        _ lessons: [LessonSummary],
        lane: ListeningLane,
        explored: [ExploredRef],
        collectionID: String = coreCollectionID
    ) -> Int {
        visibleLessons(lessons, lane: lane).filter { isContentExplored(explored, collectionID: collectionID, lessonID: $0.id) }.count
    }

    /// The next lesson available on this family's lane, skipping restricted checkpoints —
    /// mirrors `getNextLesson` in `src/content/index.ts`.
    public static func nextLesson(_ lessons: [LessonSummary], after lessonID: String, lane: ListeningLane) -> LessonSummary? {
        let visible = visibleLessons(lessons, lane: lane)
        guard let index = visible.firstIndex(where: { $0.id == lessonID }) else { return nil }
        let nextIndex = visible.index(after: index)
        return nextIndex < visible.endIndex ? visible[nextIndex] : nil
    }
}
