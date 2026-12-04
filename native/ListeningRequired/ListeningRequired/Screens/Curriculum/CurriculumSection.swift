import SwiftUI
import SwiftData
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

private let collapsedUnitCount = 5

/// The 10-unit curriculum, embedded directly in Home (not a standalone tab — Home and the old
/// Units tab were redundant with Browse). Pushes onto the ancestor `NavigationStack` already
/// provided by `RootView`'s `tabNavigation` wrapper around the Home tab via plain
/// `NavigationLink`s, same as `ArtistView`/`CollectionView`. Gated off for `.listener`-mode
/// devices — matches Expo, where a paired listener/child device has no self-directed curriculum
/// screen.
struct CurriculumSection: View {
    @EnvironmentObject private var appStore: AppStore
    @EnvironmentObject private var accountStore: AccountStore
    @Query(sort: \SDUnit.number) private var units: [SDUnit]
    @Query private var allExplored: [SDExploredLesson]

    @State private var isExpanded = false

    private var visibleUnits: [SDUnit] {
        isExpanded ? units : Array(units.prefix(collapsedUnitCount))
    }

    private var exploredRefs: [ExploredRef] {
        allExplored.map { ExploredRef(collectionID: $0.collectionID, lessonID: $0.lessonID) }
    }

    private func lessonSummaries(_ unit: SDUnit) -> [LessonSummary] {
        unit.lessons.compactMap { lesson in
            ListeningLane(rawValue: lesson.minLane).map { LessonSummary(id: lesson.id, minLane: $0) }
        }
    }

    private func isUnitComplete(_ unit: SDUnit) -> Bool {
        Progress.isRouteComplete(lessonSummaries(unit), lane: appStore.lane, explored: exploredRefs)
    }

    private func exploredLessonCount(_ unit: SDUnit) -> Int {
        Progress.exploredLessonCount(lessonSummaries(unit), lane: appStore.lane, explored: exploredRefs)
    }

    private func visibleLessonCount(_ unit: SDUnit) -> Int {
        Progress.visibleLessons(lessonSummaries(unit), lane: appStore.lane).count
    }

    private var completedCount: Int { units.filter(isUnitComplete).count }

    var body: some View {
        if accountStore.mode == .listener {
            EmptyView()
        } else if !units.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                header
                VStack(spacing: 0) {
                    ForEach(visibleUnits, id: \.id) { unit in
                        unitRow(unit)
                        if unit.id != visibleUnits.last?.id {
                            Divider().overlay(LRTheme.darkDivider).padding(.leading, 70)
                        }
                    }
                }
            }
            .padding(.horizontal, LRTheme.denseGutter)
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 6) {
            SectionHeading(
                title: "Your Curriculum",
                action: units.count > collapsedUnitCount ? (isExpanded ? "Show less" : "Show all (\(units.count))") : nil,
                onAction: units.count > collapsedUnitCount ? { isExpanded.toggle() } : nil,
                color: LRTheme.lightInk
            )
            Text("\(completedCount) of \(units.count) units explored")
                .font(.caption)
                .foregroundStyle(LRTheme.inverseMuted)
            ProgressIndicator(
                completed: completedCount,
                total: max(units.count, 1),
                semanticLabel: "Units explored",
                inverse: true
            )
        }
    }

    private func unitRow(_ unit: SDUnit) -> some View {
        let complete = isUnitComplete(unit)
        return NavigationLink {
            UnitOverviewView(unit: unit, lane: appStore.lane)
        } label: {
            HStack(spacing: 12) {
                ZStack {
                    Circle()
                        .fill(complete ? LRTheme.signalYellow : LRTheme.carbon)
                        .frame(width: 44, height: 44)
                    if complete {
                        Image(systemName: "checkmark").foregroundStyle(LRTheme.ink)
                    } else {
                        Text(unit.monogram).font(.caption.bold()).foregroundStyle(LRTheme.lightInk)
                    }
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(unit.number). \(unit.displayName)")
                        .font(.system(size: 15, weight: .bold))
                        .foregroundStyle(LRTheme.lightInk)
                    Text(complete ? "Explored" : "\(exploredLessonCount(unit)) of \(visibleLessonCount(unit)) lessons")
                        .font(.caption)
                        .foregroundStyle(LRTheme.inverseMuted)
                }
                Spacer()
                Image(systemName: "chevron.right")
                    .font(.headline.bold())
                    .foregroundStyle(LRTheme.lightInk)
                    .frame(width: LRTheme.minimumTarget, height: LRTheme.minimumTarget)
            }
            .frame(minHeight: 60)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
