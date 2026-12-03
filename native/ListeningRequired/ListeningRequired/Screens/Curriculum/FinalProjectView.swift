import SwiftUI
import SwiftData
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

/// Per-unit, always-optional final project — unlocked once every lane-visible lesson in the unit
/// is explored. Mirrors `src/app/project/[unitId].tsx`.
struct FinalProjectView: View {
    let unit: SDUnit
    let lane: ListeningLane

    @Environment(\.dismiss) private var dismiss
    @Environment(\.modelContext) private var modelContext
    @Query private var allExplored: [SDExploredLesson]
    @Query private var allResponses: [SDFinalProjectResponse]

    @State private var text = ""
    @State private var selectedEarly: Set<String> = []
    @State private var selectedLater: Set<String> = []
    @State private var didLoadDraft = false

    private var exploredRefs: [ExploredRef] {
        allExplored.map { ExploredRef(collectionID: $0.collectionID, lessonID: $0.lessonID) }
    }
    private var lessonSummaries: [LessonSummary] {
        unit.lessons.compactMap { l in ListeningLane(rawValue: l.minLane).map { LessonSummary(id: l.id, minLane: $0) } }
    }
    private var isUnlocked: Bool { Progress.isRouteComplete(lessonSummaries, lane: lane, explored: exploredRefs) }
    private var existingResponse: SDFinalProjectResponse? { allResponses.first { $0.unitID == unit.id } }

    var body: some View {
        Group {
            if !isUnlocked {
                LREmptyState(
                    title: "Not unlocked yet",
                    explanation: "Explore every visible lesson in this unit first — the final project is always optional.",
                    actionTitle: "Back to unit",
                    action: { dismiss() }
                )
                .frame(maxHeight: .infinity)
                .background(LRTheme.warmPaper)
            } else {
                content
            }
        }
        .onAppear(perform: loadDraftIfNeeded)
    }

    private var content: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Unit", onBack: { dismiss() })
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text("FINAL PROJECT").lrScreenTitle()
                    Text("Optional").font(.caption.bold()).foregroundStyle(LRTheme.secondaryInk)
                    Text(unit.finalProjectPrompt).font(.body)

                    if !unit.finalProjectEarlyOptionIDs.isEmpty {
                        trackChipRow(title: "Early options", ids: unit.finalProjectEarlyOptionIDs, selection: $selectedEarly)
                    }
                    if !unit.finalProjectLaterOptionIDs.isEmpty {
                        trackChipRow(title: "Later options", ids: unit.finalProjectLaterOptionIDs, selection: $selectedLater)
                    }

                    TextEditor(text: $text)
                        .frame(minHeight: 160)
                        .padding(8)
                        .background(LRTheme.activityPaper)
                        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                        .onChange(of: text) { _, newValue in
                            if newValue.count > 3000 { text = String(newValue.prefix(3000)) }
                        }

                    LRPillButton(title: "Save", enabled: !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty) {
                        save()
                    }
                }
                .padding(LRTheme.mainGutter)
            }
        }
        .background(LRTheme.warmPaper)
    }

    private func trackChipRow(title: String, ids: [String], selection: Binding<Set<String>>) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title.uppercased()).font(.caption.bold()).foregroundStyle(LRTheme.secondaryInk)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(ids, id: \.self) { id in
                        FilterChip(
                            label: trackTitle(id),
                            selected: selection.wrappedValue.contains(id)
                        ) {
                            if selection.wrappedValue.contains(id) {
                                selection.wrappedValue.remove(id)
                            } else {
                                selection.wrappedValue.insert(id)
                            }
                        }
                    }
                }
            }
        }
    }

    private func trackTitle(_ id: String) -> String {
        unit.tracks.first { $0.id == id }?.title ?? id
    }

    private func loadDraftIfNeeded() {
        guard !didLoadDraft else { return }
        didLoadDraft = true
        guard let existing = existingResponse else { return }
        text = existing.text
        selectedEarly = Set(existing.earlyTrackIDs)
        selectedLater = Set(existing.laterTrackIDs)
    }

    private func save() {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        if let existing = existingResponse {
            existing.text = trimmed
            existing.earlyTrackIDs = Array(selectedEarly)
            existing.laterTrackIDs = Array(selectedLater)
            existing.updatedAt = Date()
        } else {
            modelContext.insert(
                SDFinalProjectResponse(
                    unitID: unit.id,
                    text: trimmed,
                    earlyTrackIDs: Array(selectedEarly),
                    laterTrackIDs: Array(selectedLater),
                    updatedAt: Date()
                )
            )
        }
        try? modelContext.save()
    }
}
