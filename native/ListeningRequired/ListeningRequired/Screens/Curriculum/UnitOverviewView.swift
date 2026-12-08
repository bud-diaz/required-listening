import SwiftUI
import SwiftData
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

/// Sequential why → music → briefing acknowledgement gate, then numbered lesson checkpoints.
/// Mirrors `src/app/unit/[id].tsx`.
struct UnitOverviewView: View {
    let unit: SDUnit
    let lane: ListeningLane

    @Environment(\.dismiss) private var dismiss
    @Environment(\.modelContext) private var modelContext
    @Query private var allAcknowledgements: [SDUnitOverviewAcknowledgement]
    @Query private var allExplored: [SDExploredLesson]

    @State private var viewingSection: OverviewSection?
    @State private var isReviewingOverview = false
    @State private var expandedReviewSection: OverviewSection?

    private var acks: [UnitOverviewAck] {
        allAcknowledgements
            .filter { $0.unitID == unit.id }
            .compactMap { ack in OverviewSection(rawValue: ack.section).map { UnitOverviewAck(unitID: ack.unitID, section: $0) } }
    }

    private var exploredRefs: [ExploredRef] {
        allExplored.map { ExploredRef(collectionID: $0.collectionID, lessonID: $0.lessonID) }
    }

    private var sortedLessons: [SDLesson] { unit.lessons.sorted { $0.number < $1.number } }

    private var lessonSummaries: [LessonSummary] {
        sortedLessons.compactMap { lesson in
            ListeningLane(rawValue: lesson.minLane).map { LessonSummary(id: lesson.id, minLane: $0) }
        }
    }

    private var isOverviewComplete: Bool { Progress.isUnitOverviewComplete(acks, unitID: unit.id) }
    private var isRouteComplete: Bool { Progress.isRouteComplete(lessonSummaries, lane: lane, explored: exploredRefs) }

    // Only ever set once (on first appearance) to resume at the right section after a relaunch —
    // never recomputed from live acknowledgement state afterward, so checking a box can't silently
    // advance the screen out from under the user. `advance(from:)` is the only thing that moves it.
    private var currentSection: OverviewSection { viewingSection ?? .why }

    var body: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Units", onBack: { dismiss() })
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    Text(unit.displayName.uppercased()).lrScreenTitle()
                    if isReviewingOverview {
                        accordionSections
                    } else if !isOverviewComplete {
                        overviewSections
                    } else {
                        checkpointList
                    }
                }
                .padding(LRTheme.mainGutter)
            }
        }
        .background(LRTheme.warmPaper)
        .onAppear {
            if viewingSection == nil {
                viewingSection = Progress.firstIncompleteUnitOverviewSection(acks, unitID: unit.id) ?? .why
            }
        }
    }

    private var overviewSections: some View {
        VStack(alignment: .leading, spacing: 16) {
            stepProgress
            sectionContent(currentSection)
            acknowledgeRow(currentSection)
        }
    }

    private var stepProgress: some View {
        HStack(spacing: 6) {
            ForEach(OverviewSection.allCases, id: \.self) { section in
                Capsule()
                    .fill(
                        Progress.hasAcknowledgedUnitOverviewSection(acks, unitID: unit.id, section: section)
                            ? LRTheme.signalYellow
                            : LRTheme.divider
                    )
                    .frame(height: 4)
            }
        }
    }

    @ViewBuilder
    private func sectionContent(_ section: OverviewSection) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(sectionTitle(section)).font(.caption.bold()).foregroundStyle(LRTheme.secondaryInk)
            sectionBody(section)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .topLeading)
        .background(LRTheme.activityPaper)
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private func sectionTitle(_ section: OverviewSection) -> String {
        switch section {
        case .why: return "WHY IT MATTERS"
        case .music: return "THE MUSIC"
        case .briefing: return "BRIEFING"
        }
    }

    @ViewBuilder
    private func sectionBody(_ section: OverviewSection) -> some View {
        switch section {
        case .why:
            Text(unit.whyItMatters).font(.body)
        case .music:
            Text(unit.passedDownBlurb).font(.body)
            Text(unit.youngerListenerNote).font(.footnote).foregroundStyle(LRTheme.secondaryInk)
        case .briefing:
            ForEach(unit.overviewSummary, id: \.self) { line in
                Text("•  \(line)").font(.body)
            }
            Text(unit.overviewClosing).font(.body).italic()
        }
    }

    private var accordionSections: some View {
        VStack(alignment: .leading, spacing: 16) {
            VStack(alignment: .leading, spacing: 12) {
                ForEach(OverviewSection.allCases, id: \.self) { section in
                    accordionRow(section)
                }
            }
            Button("Done reviewing") {
                isReviewingOverview = false
                expandedReviewSection = nil
            }
            .font(.footnote.bold())
            .foregroundStyle(LRTheme.secondaryInk)
            .frame(minHeight: LRTheme.minimumTarget, alignment: .leading)
        }
    }

    private func accordionRow(_ section: OverviewSection) -> some View {
        let isExpanded = expandedReviewSection == section
        return VStack(alignment: .leading, spacing: 0) {
            Button {
                expandedReviewSection = isExpanded ? nil : section
            } label: {
                HStack {
                    Text(sectionTitle(section)).font(.caption.bold()).foregroundStyle(LRTheme.secondaryInk)
                    Spacer()
                    Image(systemName: "chevron.right")
                        .foregroundStyle(LRTheme.secondaryInk)
                        .rotationEffect(.degrees(isExpanded ? 90 : 0))
                }
                .frame(minHeight: LRTheme.minimumTarget)
            }
            .buttonStyle(.plain)

            if isExpanded {
                sectionBody(section).padding(.top, 10)
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .topLeading)
        .background(LRTheme.activityPaper)
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .animation(.default, value: expandedReviewSection)
    }

    private func acknowledgeRow(_ section: OverviewSection) -> some View {
        let acknowledged = Progress.hasAcknowledgedUnitOverviewSection(acks, unitID: unit.id, section: section)
        return VStack(alignment: .leading, spacing: 10) {
            Button {
                acknowledge(section)
            } label: {
                HStack(spacing: 8) {
                    Image(systemName: acknowledged ? "checkmark.circle.fill" : "circle")
                    Text("I viewed this section")
                }
                .frame(minHeight: LRTheme.minimumTarget)
            }
            .disabled(acknowledged)

            LRPillButton(
                title: section == .briefing ? "Unlock checkpoints →" : "Continue →",
                enabled: acknowledged
            ) {
                advance(from: section)
            }
        }
    }

    private func acknowledge(_ section: OverviewSection) {
        guard !Progress.hasAcknowledgedUnitOverviewSection(acks, unitID: unit.id, section: section) else { return }
        modelContext.insert(SDUnitOverviewAcknowledgement(unitID: unit.id, section: section.rawValue, acknowledgedAt: Date()))
        try? modelContext.save()
    }

    private func advance(from section: OverviewSection) {
        guard let index = OverviewSection.allCases.firstIndex(of: section) else { return }
        let nextIndex = OverviewSection.allCases.index(after: index)
        guard nextIndex < OverviewSection.allCases.endIndex else { return }
        viewingSection = OverviewSection.allCases[nextIndex]
    }

    private var checkpointList: some View {
        VStack(alignment: .leading, spacing: 10) {
            Button("Review why / music / briefing") {
                expandedReviewSection = .why
                isReviewingOverview = true
            }
            .font(.footnote.bold())
            .foregroundStyle(LRTheme.secondaryInk)
            .frame(minHeight: LRTheme.minimumTarget, alignment: .leading)

            ForEach(sortedLessons, id: \.id) { lesson in
                if let minLane = ListeningLane(rawValue: lesson.minLane), lane.allows(minLane) {
                    NavigationLink {
                        LessonDetailView(unit: unit, lesson: lesson, lane: lane)
                    } label: {
                        lessonCard(lesson)
                    }
                    .buttonStyle(.plain)
                }
            }

            if isRouteComplete {
                Divider().overlay(LRTheme.divider)
                Text("Route explored ✓").font(.headline)
                LRPillNavigationLink(title: "Start optional Final Project →", style: .light) {
                    FinalProjectView(unit: unit, lane: lane)
                }
            }
        }
    }

    /// Lesson row styled like an album in a streaming library: a stable sleeve-artwork thumbnail
    /// (keyed off the lesson id, same recipe as `CatalogRow`/`TrackRow` elsewhere) plus title and
    /// a numbered subtitle, instead of a plain text row.
    private func lessonCard(_ lesson: SDLesson) -> some View {
        HStack(spacing: 12) {
            SleeveArtwork(identity: lesson.id, mode: .thumbnail)
                .frame(width: 58, height: 58)
            VStack(alignment: .leading, spacing: 3) {
                Text("LESSON \(lesson.number)")
                    .font(.caption2.bold())
                    .foregroundStyle(LRTheme.secondaryInk)
                Text(lesson.title)
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(LRTheme.ink)
                    .multilineTextAlignment(.leading)
            }
            Spacer(minLength: 4)
            if Progress.isContentExplored(exploredRefs, collectionID: coreCollectionID, lessonID: lesson.id) {
                Image(systemName: "checkmark.circle.fill").foregroundStyle(LRTheme.signalYellow)
            }
            Image(systemName: "chevron.right")
                .font(.system(size: 15, weight: .bold))
                .foregroundStyle(LRTheme.ink)
                .frame(width: LRTheme.minimumTarget, height: LRTheme.minimumTarget)
        }
        .frame(maxWidth: .infinity, minHeight: 72, alignment: .leading)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}
