import Foundation
import SwiftData

/// Decodes bundled lesson-pack manifests (ported from Expo's `src/content/packs/*.v1.json`) and
/// lets a caregiver install individual units out of a pack directly into the same `SDUnit`/
/// `SDLesson`/`SDTrack` SwiftData models `CatalogSeeder` uses for the 10 built-in units — an
/// installed unit shows up in "Your Curriculum" automatically, the same way, with no extra wiring.
///
/// A pack's `sections` are its browsable "units"; a pack's `tracks`/`lessons` arrays are flat
/// (not nested per unit), so a track's unit ownership is derived from which unit's lessons
/// reference it (`lesson.listen`), and a unit's "passed down" track is simply the first track its
/// first lesson references. Pack manifests don't carry the narrative fields built-in units have
/// (`whyItMatters`, `passedDownBlurb`, a final-project prompt with real options) — those are
/// filled in from the pack's own existing editorial copy (`section.summary`, the first lesson's
/// `notice`, `pack.centralLesson`) rather than invented per-unit, and the final-project option
/// lists are left empty (`FinalProjectView` already hides those rows when empty).
public enum PackCatalog {
    private struct PromptDTO: Decodable {
        let text: String
    }

    private struct LessonDTO: Decodable {
        let id: String
        let number: Int
        let title: String
        let body: [JSONValue]
        let listen: [String]
        let notice: PromptDTO
        let talk: PromptDTO
        let activity: PromptDTO?
        let minLane: String
        let requiresCaregiverContext: Bool
        let caregiverNote: String?
        let contentFlags: [String]
    }

    private struct TrackDTO: Decodable {
        let id: String
        let title: String
        let artist: String
        let type: String
        let minLane: String
        let youngerListener: Bool
        let cleanVersionStatus: String
        let contentFlags: [String]
        let caregiverNote: String?
        let requiresCaregiverPreview: Bool
    }

    private struct SectionDTO: Decodable {
        let unitId: String
        let number: Int
        let monogram: String
        let title: String
        let summary: String
        let lessonIds: [String]
    }

    private struct ManifestDTO: Decodable {
        let packId: String
        let title: String
        let theme: String
        let summary: String
        let educationalConnections: [String]
        let centralLesson: String
        let publisher: String
        let estimatedMinutesPerLesson: Int
        let tracks: [TrackDTO]
        let lessons: [LessonDTO]
        let sections: [SectionDTO]
    }

    /// Maps a pack ID to its bundled JSON resource name — add an entry here whenever a new pack
    /// is bundled in `Resources/`.
    private static let resourceNames: [String: String] = [
        "pack-01-soul-foundation": "pack-01-soul-foundation",
        "pack-02-the-new-wave": "pack-02-the-new-wave",
    ]

    /// Re-decoded on every call rather than cached — these manifests are well under 150KB each
    /// and are only read when browsing/installing packs (not on any hot path), so the simplicity
    /// of staying free of shared mutable state (awkward to make concurrency-safe as a plain
    /// nonisolated cache under Swift 6's strict checking) is worth the trivial repeated-decode cost.
    private static func manifest(for packID: String) -> ManifestDTO? {
        guard
            let resourceName = resourceNames[packID],
            let url = Bundle.main.url(forResource: resourceName, withExtension: "json"),
            let data = try? Data(contentsOf: url)
        else { return nil }
        return try? JSONDecoder().decode(ManifestDTO.self, from: data)
    }

    /// Browsable units within a pack, independent of install state — for the pack detail screen.
    public static func unitSummaries(for packID: String) -> [PackUnitSummary] {
        guard let manifest = manifest(for: packID) else { return [] }
        return manifest.sections
            .sorted { $0.number < $1.number }
            .map { PackUnitSummary(id: $0.unitId, number: $0.number, monogram: $0.monogram, title: $0.title, summary: $0.summary) }
    }

    /// Inserts one pack unit (and its lessons/tracks) into SwiftData as a real `SDUnit`, same as
    /// `CatalogSeeder`'s built-in units. No-ops (returns `false`) if already installed or if the
    /// pack/unit can't be found.
    @MainActor
    @discardableResult
    public static func installUnit(unitID: String, fromPack packID: String, into context: ModelContext) -> Bool {
        guard let manifest = manifest(for: packID) else { return false }
        guard let section = manifest.sections.first(where: { $0.unitId == unitID }) else { return false }

        let existingDescriptor = FetchDescriptor<SDUnit>(predicate: #Predicate { $0.id == unitID })
        guard (try? context.fetch(existingDescriptor).first) == nil else { return false }

        let lessonsByID = Dictionary(uniqueKeysWithValues: manifest.lessons.map { ($0.id, $0) })
        let unitLessons = section.lessonIds.compactMap { lessonsByID[$0] }.sorted { $0.number < $1.number }
        guard !unitLessons.isEmpty else { return false }

        let referencedTrackIDs = Set(unitLessons.flatMap(\.listen))
        let unitTracks = manifest.tracks.filter { referencedTrackIDs.contains($0.id) }
        let unitContentFlags = Set(unitLessons.flatMap(\.contentFlags) + unitTracks.flatMap(\.contentFlags))

        let passedDownTrackID = unitLessons.first?.listen.first ?? unitTracks.first?.id ?? ""
        let passedDownBlurb = unitLessons.first?.notice.text ?? section.summary

        let unit = SDUnit(
            id: section.unitId,
            number: section.number,
            displayName: section.title,
            monogram: section.monogram,
            whyItMatters: section.summary,
            passedDownTrackID: passedDownTrackID,
            passedDownBlurb: passedDownBlurb,
            youngerListenerTrackIDs: unitTracks.filter(\.youngerListener).map(\.id),
            youngerListenerNote: "Verify the exact version before playing for younger listeners.",
            overviewSummary: manifest.educationalConnections,
            overviewClosing: manifest.centralLesson,
            learnOutcomes: [],
            estimatedMinutesPerLesson: manifest.estimatedMinutesPerLesson,
            contentFlags: Array(unitContentFlags),
            finalProjectPrompt: "Reflect on \(section.title): \(manifest.centralLesson) Pick a favorite track from this unit and explain why it matters.",
            finalProjectEarlyOptionIDs: [],
            finalProjectLaterOptionIDs: [],
            finalProjectInfluencedCount: 0
        )
        context.insert(unit)

        for trackDTO in unitTracks {
            let track = SDTrack(
                id: trackDTO.id,
                unitID: unit.id,
                title: trackDTO.title,
                artist: trackDTO.artist,
                type: trackDTO.type,
                minLane: trackDTO.minLane,
                youngerListener: trackDTO.youngerListener,
                cleanVersionStatus: trackDTO.cleanVersionStatus,
                contentFlags: trackDTO.contentFlags,
                caregiverNote: trackDTO.caregiverNote,
                requiresCaregiverPreview: trackDTO.requiresCaregiverPreview
            )
            track.unit = unit
            context.insert(track)
        }

        for lessonDTO in unitLessons {
            let bodyData = (try? JSONEncoder().encode(lessonDTO.body)) ?? Data()
            let lesson = SDLesson(
                id: lessonDTO.id,
                unitID: unit.id,
                number: lessonDTO.number,
                title: lessonDTO.title,
                bodyBlocksJSON: bodyData,
                listenTrackIDs: lessonDTO.listen,
                noticeText: lessonDTO.notice.text,
                talkText: lessonDTO.talk.text,
                activityText: lessonDTO.activity?.text,
                minLane: lessonDTO.minLane,
                requiresCaregiverContext: lessonDTO.requiresCaregiverContext,
                caregiverNote: lessonDTO.caregiverNote,
                contentFlags: lessonDTO.contentFlags
            )
            lesson.unit = unit
            context.insert(lesson)
        }

        try? context.save()
        return true
    }
}

public struct PackUnitSummary: Identifiable, Hashable, Sendable {
    public let id: String
    public let number: Int
    public let monogram: String
    public let title: String
    public let summary: String
}
