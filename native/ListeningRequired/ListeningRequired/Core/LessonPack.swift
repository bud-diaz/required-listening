import Foundation

/// A browsable lesson pack. Metadata only — ported from the editorial fields in Expo's
/// `src/content/packs/catalog.remote.v1.json`. This is intentionally a lightweight pass: it does
/// not port lesson/track content, download byte sizes, signed manifests, remote-catalog refresh,
/// or install/update/remove lifecycle from `src/domain/lesson-packs.ts` /
/// `src/services/lesson-pack-download.ts` / `src/services/lesson-pack-catalog.ts` — those stay
/// Expo-only for now. "Installed" is tracked separately as a local `Set<String>` of pack IDs
/// (`AppStore.installedPackIDs`), not a field on this struct.
public struct LessonPack: Identifiable, Hashable, Sendable {
    public let id: String
    public let title: String
    public let theme: String
    public let summary: String
    public let publisher: String
    public let lessonCount: Int

    public init(id: String, title: String, theme: String, summary: String, publisher: String, lessonCount: Int) {
        self.id = id
        self.title = title
        self.theme = theme
        self.summary = summary
        self.publisher = publisher
        self.lessonCount = lessonCount
    }

    public static let bundled: [LessonPack] = [
        LessonPack(
            id: "pack-01-soul-foundation",
            title: "The Soul Foundation",
            theme: "The Roots of Modern R&B",
            summary: "These artists helped establish the emotional and musical foundation that modern R&B and hip-hop continue to build upon. Their music emphasizes rich instrumentation, expressive vocals, romance, storytelling, and the connection between gospel, funk, and soul.",
            publisher: "Paperweight",
            lessonCount: 50
        ),
        LessonPack(
            id: "pack-02-the-new-wave",
            title: "The New Wave",
            theme: "Melody Takes Over Hip-Hop",
            summary: "These artists blurred the line between rapping and singing, bringing Auto-Tune, atmospheric production, and emotional vulnerability into the center of mainstream hip-hop and R&B.",
            publisher: "Paperweight",
            lessonCount: 50
        ),
    ]
}
