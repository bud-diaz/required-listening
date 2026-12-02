import Foundation
import SwiftData

/// Decodes the bundled `catalog.v1.json` (produced by `scripts/export-native-catalog.mjs` from
/// Expo's already-validated `units` export — see that script's header comment) and seeds it into
/// SwiftData on first launch, or whenever `seedVersion` is stale. Content is read-only/
/// caregiver-authored, never user-mutated, so a delete-then-insert per unit is safe.
public enum CatalogSeeder {
    /// Bump whenever `catalog.v1.json`'s shape or content changes in a way that requires re-seeding.
    public static let currentSeedVersion = 1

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

    private struct LessonDTO: Decodable {
        let id: String
        let number: Int
        let title: String
        let body: [JSONValue]
        let listenTrackIds: [String]
        let notice: String
        let talk: String
        let activity: String?
        let minLane: String
        let requiresCaregiverContext: Bool
        let caregiverNote: String?
        let contentFlags: [String]
    }

    private struct UnitDTO: Decodable {
        let id: String
        let number: Int
        let displayName: String
        let monogram: String
        let whyItMatters: String
        let passedDownTrackId: String
        let passedDownBlurb: String
        let youngerListenerTrackIds: [String]
        let youngerListenerNote: String
        let overviewSummary: [String]
        let overviewClosing: String
        let learnOutcomes: [String]
        let estimatedMinutesPerLesson: Int
        let contentFlags: [String]
        let finalProjectPrompt: String
        let finalProjectEarlyOptionIds: [String]
        let finalProjectLaterOptionIds: [String]
        let finalProjectInfluencedCount: Int
        let tracks: [TrackDTO]
        let lessons: [LessonDTO]
    }

    @MainActor
    public static func seedIfNeeded(modelContext: ModelContext) {
        let descriptor = FetchDescriptor<SDContentSeedState>()
        let state = (try? modelContext.fetch(descriptor).first) ?? {
            let created = SDContentSeedState()
            modelContext.insert(created)
            return created
        }()

        guard state.seedVersion < currentSeedVersion else { return }

        guard
            let url = Bundle.main.url(forResource: "catalog.v1", withExtension: "json"),
            let data = try? Data(contentsOf: url)
        else {
            assertionFailure("catalog.v1.json missing from bundle — run `npm run export:native-catalog`")
            return
        }

        guard let units = try? JSONDecoder().decode([UnitDTO].self, from: data) else {
            assertionFailure("catalog.v1.json failed to decode — regenerate with `npm run export:native-catalog`")
            return
        }

        for unitDTO in units {
            upsertUnit(unitDTO, modelContext: modelContext)
        }

        state.seedVersion = currentSeedVersion
        state.seededAt = Date()
        try? modelContext.save()
    }

    @MainActor
    private static func upsertUnit(_ dto: UnitDTO, modelContext: ModelContext) {
        let unitID = dto.id
        let existingDescriptor = FetchDescriptor<SDUnit>(predicate: #Predicate { $0.id == unitID })
        if let existing = try? modelContext.fetch(existingDescriptor).first {
            modelContext.delete(existing)
        }

        let unit = SDUnit(
            id: dto.id,
            number: dto.number,
            displayName: dto.displayName,
            monogram: dto.monogram,
            whyItMatters: dto.whyItMatters,
            passedDownTrackID: dto.passedDownTrackId,
            passedDownBlurb: dto.passedDownBlurb,
            youngerListenerTrackIDs: dto.youngerListenerTrackIds,
            youngerListenerNote: dto.youngerListenerNote,
            overviewSummary: dto.overviewSummary,
            overviewClosing: dto.overviewClosing,
            learnOutcomes: dto.learnOutcomes,
            estimatedMinutesPerLesson: dto.estimatedMinutesPerLesson,
            contentFlags: dto.contentFlags,
            finalProjectPrompt: dto.finalProjectPrompt,
            finalProjectEarlyOptionIDs: dto.finalProjectEarlyOptionIds,
            finalProjectLaterOptionIDs: dto.finalProjectLaterOptionIds,
            finalProjectInfluencedCount: dto.finalProjectInfluencedCount
        )
        modelContext.insert(unit)

        for trackDTO in dto.tracks {
            let track = SDTrack(
                id: trackDTO.id,
                unitID: dto.id,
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
            modelContext.insert(track)
        }

        for lessonDTO in dto.lessons {
            let bodyData = (try? JSONEncoder().encode(lessonDTO.body)) ?? Data()
            let lesson = SDLesson(
                id: lessonDTO.id,
                unitID: dto.id,
                number: lessonDTO.number,
                title: lessonDTO.title,
                bodyBlocksJSON: bodyData,
                listenTrackIDs: lessonDTO.listenTrackIds,
                noticeText: lessonDTO.notice,
                talkText: lessonDTO.talk,
                activityText: lessonDTO.activity,
                minLane: lessonDTO.minLane,
                requiresCaregiverContext: lessonDTO.requiresCaregiverContext,
                caregiverNote: lessonDTO.caregiverNote,
                contentFlags: lessonDTO.contentFlags
            )
            lesson.unit = unit
            modelContext.insert(lesson)
        }
    }
}

/// Minimal untyped-JSON passthrough so `LessonDTO.body` (a small discriminated union: text/callout/
/// list blocks) round-trips through decode-then-reencode without a dedicated Codable model —
/// matches the "store as JSON, not a full SwiftData sub-model" approach for display-only content.
enum JSONValue: Codable {
    case string(String)
    case number(Double)
    case bool(Bool)
    case object([String: JSONValue])
    case array([JSONValue])
    case null

    init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if container.decodeNil() {
            self = .null
        } else if let value = try? container.decode(Bool.self) {
            self = .bool(value)
        } else if let value = try? container.decode(Double.self) {
            self = .number(value)
        } else if let value = try? container.decode(String.self) {
            self = .string(value)
        } else if let value = try? container.decode([JSONValue].self) {
            self = .array(value)
        } else if let value = try? container.decode([String: JSONValue].self) {
            self = .object(value)
        } else {
            throw DecodingError.dataCorruptedError(in: container, debugDescription: "Unsupported JSON value")
        }
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        switch self {
        case .string(let value): try container.encode(value)
        case .number(let value): try container.encode(value)
        case .bool(let value): try container.encode(value)
        case .object(let value): try container.encode(value)
        case .array(let value): try container.encode(value)
        case .null: try container.encodeNil()
        }
    }
}
