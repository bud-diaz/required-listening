import SwiftUI
import SwiftData
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

private enum CurriculumRoute: Hashable {
    case unit(String)
    case lesson(unitID: String, lessonID: String)
    case finalProject(String)
}

/// The 10-unit curriculum, embedded directly in Home (not a standalone tab — Home and the old
/// Units tab were redundant with Browse). Owns its own navigation path/destinations; relies on
/// an ancestor `NavigationStack` already provided by `RootView`'s `tabNavigation` wrapper around
/// the Home tab. Gated off for `.listener`-mode devices — matches Expo, where a paired
/// listener/child device has no self-directed curriculum screen.
struct CurriculumSection: View {
    @EnvironmentObject private var appStore: AppStore
    @EnvironmentObject private var accountStore: AccountStore
    @Query(sort: \SDUnit.number) private var units: [SDUnit]
    @Query private var allExplored: [SDExploredLesson]

    @State private var path: [CurriculumRoute] = []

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

    private var completedCount: Int { units.filter(isUnitComplete).count }

    var body: some View {
        if accountStore.mode == .listener {
            EmptyView()
        } else if !units.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                header
                VStack(spacing: 0) {
                    ForEach(units, id: \.id) { unit in
                        unitRow(unit)
                        if unit.id != units.last?.id {
                            Divider().overlay(LRTheme.darkDivider).padding(.leading, 70)
                        }
                    }
                }
            }
            .padding(.horizontal, LRTheme.denseGutter)
            .modifier(CurriculumNavigationDestinations(path: $path, units: units, lane: appStore.lane))
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 6) {
            SectionHeading(title: "Your Curriculum", color: LRTheme.lightInk)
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
        return Button {
            path.append(.unit(unit.id))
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
                    Text(complete ? "Explored" : "Not started")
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

/// Factored into its own `ViewModifier` so `CurriculumSection.body` stays readable — attaches the
/// route destinations to whatever view it's applied to, using the `NavigationStack` ancestor
/// `tabNavigation` already provides for the Home tab.
private struct CurriculumNavigationDestinations: ViewModifier {
    @Binding var path: [CurriculumRoute]
    let units: [SDUnit]
    let lane: ListeningLane

    func body(content: Content) -> some View {
        content.navigationDestination(for: CurriculumRoute.self) { route in
            switch route {
            case .unit(let unitID):
                if let unit = units.first(where: { $0.id == unitID }) {
                    UnitOverviewView(
                        unit: unit,
                        lane: lane,
                        onBack: { if !path.isEmpty { path.removeLast() } },
                        onOpenLesson: { lesson in path.append(.lesson(unitID: unitID, lessonID: lesson.id)) },
                        onOpenFinalProject: { path.append(.finalProject(unitID)) }
                    )
                }
            case .lesson(let unitID, let lessonID):
                if let unit = units.first(where: { $0.id == unitID }), let lesson = unit.lessons.first(where: { $0.id == lessonID }) {
                    LessonDetailView(
                        unit: unit,
                        lesson: lesson,
                        lane: lane,
                        onBack: { if !path.isEmpty { path.removeLast() } },
                        onNextLesson: { next in
                            if !path.isEmpty {
                                path[path.count - 1] = .lesson(unitID: unitID, lessonID: next.id)
                            }
                        }
                    )
                }
            case .finalProject(let unitID):
                if let unit = units.first(where: { $0.id == unitID }) {
                    FinalProjectView(unit: unit, lane: lane, onBack: { if !path.isEmpty { path.removeLast() } })
                }
            }
        }
    }
}
