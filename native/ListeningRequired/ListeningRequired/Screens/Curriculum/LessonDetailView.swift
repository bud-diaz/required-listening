import SwiftUI
import SwiftData
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

/// Unit-scoped lesson flow: briefing → listen → notice → talk → crate. The final "crate" step
/// carries the "mark lesson explored" toggle, which gates the "next lesson" button. Mirrors
/// `src/components/LessonFlow.tsx`.
struct LessonDetailView: View {
    enum Step: CaseIterable, Hashable { case briefing, listen, notice, talk, crate }

    let unit: SDUnit
    let lesson: SDLesson
    let lane: ListeningLane

    @Environment(\.dismiss) private var dismiss
    @Environment(\.modelContext) private var modelContext
    @Query private var allExplored: [SDExploredLesson]
    @Query private var allAcknowledgements: [SDUnitOverviewAcknowledgement]

    @State private var step: Step = .briefing

    private var exploredRefs: [ExploredRef] {
        allExplored.map { ExploredRef(collectionID: $0.collectionID, lessonID: $0.lessonID) }
    }
    private var isExplored: Bool {
        Progress.isContentExplored(exploredRefs, collectionID: coreCollectionID, lessonID: lesson.id)
    }

    private var isUnitOverviewComplete: Bool {
        let acks = allAcknowledgements
            .filter { $0.unitID == unit.id }
            .compactMap { ack in OverviewSection(rawValue: ack.section).map { UnitOverviewAck(unitID: ack.unitID, section: $0) } }
        return Progress.isUnitOverviewComplete(acks, unitID: unit.id)
    }

    private var lessonSummaries: [LessonSummary] {
        unit.lessons.sorted { $0.number < $1.number }.compactMap { l in
            ListeningLane(rawValue: l.minLane).map { LessonSummary(id: l.id, minLane: $0) }
        }
    }
    private var nextLessonModel: SDLesson? {
        guard let nextSummary = Progress.nextLesson(lessonSummaries, after: lesson.id, lane: lane) else { return nil }
        return unit.lessons.first { $0.id == nextSummary.id }
    }

    var body: some View {
        Group {
            // Deep-link-proof re-check, mirrors src/app/lesson/[unitId]/[lessonId].tsx redirecting
            // back to the unit overview if it hasn't been acknowledged.
            if !isUnitOverviewComplete {
                LREmptyState(
                    title: "Finish the unit overview first",
                    explanation: "Acknowledge each section of this unit before opening its lessons.",
                    actionTitle: "Back to unit",
                    action: { dismiss() }
                )
                .frame(maxHeight: .infinity)
                .background(LRTheme.warmPaper)
            } else {
                content
            }
        }
    }

    private var content: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Unit", onBack: { dismiss() })
            LRStageBanner(current: step, label: stepLabel, onSelect: { step = $0 })
            ScrollView {
                stepContent.padding(LRTheme.mainGutter)
            }
            .background(LRTheme.activityPaper)
            actions
        }
        .background(LRTheme.warmPaper)
    }

    private func stepLabel(_ step: Step) -> String {
        switch step {
        case .briefing: "Briefing"
        case .listen: "Listen"
        case .notice: "Notice"
        case .talk: "Talk"
        case .crate: "Crate"
        }
    }

    @ViewBuilder
    private var stepContent: some View {
        switch step {
        case .briefing:
            panel(eyebrow: "Lesson \(lesson.number)", title: lesson.title, body: bodyText.joined(separator: "\n\n"))
        case .listen:
            VStack(alignment: .leading, spacing: 12) {
                Text("LISTEN").font(.caption.bold()).foregroundStyle(LRTheme.secondaryInk)
                Text("\(lesson.listenTrackIDs.count) track(s) for this lesson. Open them together after a caregiver has previewed the exact result.")
                    .font(.system(size: 15))
                    .fixedSize(horizontal: false, vertical: true)
            }
        case .notice:
            panel(eyebrow: "Notice", title: "What do you notice?", body: lesson.noticeText)
        case .talk:
            panel(eyebrow: "Talk", title: "Make a connection", body: lesson.talkText)
        case .crate:
            crateStep
        }
    }

    private func panel(eyebrow: String, title: String, body: String) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(eyebrow.uppercased())
                .font(.caption.bold())
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(LRTheme.signalYellow)
                .clipShape(RoundedRectangle(cornerRadius: 5, style: .continuous))
            Text(title.uppercased())
                .lrDisplay(size: 28, relativeTo: .title, color: LRTheme.ink, tracking: -0.5)
            Text(body)
                .font(.system(size: 15))
                .lineSpacing(5)
                .fixedSize(horizontal: false, vertical: true)
            if let caregiverNote = lesson.caregiverNote {
                Divider().overlay(LRTheme.divider)
                HStack(alignment: .top, spacing: 9) {
                    Image(systemName: "person.2.fill").foregroundStyle(LRTheme.warningInk)
                    Text(caregiverNote).font(.system(size: 13)).foregroundStyle(LRTheme.secondaryInk)
                }
            }
        }
        .padding(20)
        .frame(maxWidth: .infinity, minHeight: 300, alignment: .topLeading)
        .background(LRTheme.activityPaper)
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private var crateStep: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("ADD TO CRATE").font(.caption.bold()).foregroundStyle(LRTheme.secondaryInk)
            Text("Finish this lesson after your family has shared one observation, question, or connection.")
                .font(.system(size: 15))
                .foregroundStyle(LRTheme.secondaryInk)
            Button {
                toggleExplored()
            } label: {
                Label(
                    isExplored ? "Explored ✓ (tap to undo)" : "Mark lesson explored",
                    systemImage: isExplored ? "checkmark.circle.fill" : "circle"
                )
                .frame(minHeight: LRTheme.minimumTarget)
            }
        }
        .padding(20)
        .frame(maxWidth: .infinity, minHeight: 300, alignment: .topLeading)
        .background(LRTheme.activityPaper)
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private var actions: some View {
        VStack(spacing: 9) {
            Divider().overlay(LRTheme.divider)
            if step == .crate, isExplored, let nextLessonModel {
                LRPillNavigationLink(title: "Proceed to next lesson →", systemImage: "arrow.right") {
                    LessonDetailView(unit: unit, lesson: nextLessonModel, lane: lane)
                }
            }
            HStack(spacing: 10) {
                if step != Step.allCases.first {
                    LRPillButton(title: "Back", systemImage: "arrow.left", style: .outline) {
                        stepBack()
                    }
                }
                LRPillButton(
                    title: step == .crate ? "Done" : "Next",
                    systemImage: step == .crate ? "checkmark" : "arrow.right",
                    style: step == .crate ? .outline : .primary
                ) {
                    advanceStep()
                }
            }
        }
        .padding(.horizontal, LRTheme.mainGutter)
        .padding(.top, 8)
        .padding(.bottom, 10)
        .background(LRTheme.activityPaper)
    }

    /// Steps back one stage at a time — separate from the header's back button, which exits the
    /// lesson entirely regardless of stage.
    private func stepBack() {
        guard let index = Step.allCases.firstIndex(of: step), index > Step.allCases.startIndex else { return }
        step = Step.allCases[Step.allCases.index(before: index)]
    }

    private func advanceStep() {
        guard let index = Step.allCases.firstIndex(of: step) else { return }
        let nextIndex = Step.allCases.index(after: index)
        if nextIndex < Step.allCases.endIndex {
            step = Step.allCases[nextIndex]
        } else {
            dismiss()
        }
    }

    private func toggleExplored() {
        if let existing = allExplored.first(where: { $0.collectionID == coreCollectionID && $0.lessonID == lesson.id }) {
            modelContext.delete(existing)
        } else {
            modelContext.insert(SDExploredLesson(collectionID: coreCollectionID, lessonID: lesson.id, exploredAt: Date()))
        }
        try? modelContext.save()
    }

    private struct BodyBlockDTO: Decodable {
        let type: String
        let text: String?
        let items: [String]?
    }

    private var bodyText: [String] {
        guard let blocks = try? JSONDecoder().decode([BodyBlockDTO].self, from: lesson.bodyBlocksJSON) else { return [] }
        return blocks.flatMap { block in
            block.type == "list" ? (block.items ?? []).map { "•  \($0)" } : [block.text ?? ""]
        }
    }
}
