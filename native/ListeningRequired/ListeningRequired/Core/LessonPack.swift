import Foundation

/// A browsable lesson pack. Cosmetic metadata here; the real per-unit content (lessons/tracks)
/// lives in the bundled manifest JSON in `Resources/` and is read on demand via `PackCatalog`
/// (`Core/Persistence/PackMapper.swift`) — browsing a pack's units, and installing one into
/// "Your Curriculum", goes through that, not this struct. This is still a lighter pass than
/// Expo's real packs feature: no remote-catalog refresh, signed manifests, or byte-accurate
/// download tracking — those stay Expo-only for now.
public struct LessonPack: Identifiable, Hashable, Sendable {
    public let id: String
    public let title: String
    public let theme: String
    public let summary: String
    public let publisher: String
    public let unitCount: Int

    public init(id: String, title: String, theme: String, summary: String, publisher: String, unitCount: Int) {
        self.id = id
        self.title = title
        self.theme = theme
        self.summary = summary
        self.publisher = publisher
        self.unitCount = unitCount
    }

    public static let bundled: [LessonPack] = [
        LessonPack(
            id: "pack-01-soul-foundation",
            title: "The Soul Foundation",
            theme: "The Roots of Modern R&B",
            summary: "These artists helped establish the emotional and musical foundation that modern R&B and hip-hop continue to build upon. Their music emphasizes rich instrumentation, expressive vocals, romance, storytelling, and the connection between gospel, funk, and soul.",
            publisher: "Paperweight",
            unitCount: PackCatalog.unitSummaries(for: "pack-01-soul-foundation").count
        ),
        LessonPack(
            id: "pack-02-the-new-wave",
            title: "The New Wave",
            theme: "Melody Takes Over Hip-Hop",
            summary: "These artists blurred the line between rapping and singing, bringing Auto-Tune, atmospheric production, and emotional vulnerability into the center of mainstream hip-hop and R&B.",
            publisher: "Paperweight",
            unitCount: PackCatalog.unitSummaries(for: "pack-02-the-new-wave").count
        ),
    ]
}
