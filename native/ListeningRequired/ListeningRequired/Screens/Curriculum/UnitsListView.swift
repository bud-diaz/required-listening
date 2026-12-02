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

/// The 10-unit curriculum entry point. Gated off for `.listener`-mode devices — matches Expo,
/// where a paired listener/child device has no self-directed curriculum screen (see the native
/// port plan's scope decision on listener curriculum access).
struct UnitsListView: View {
    @EnvironmentObject private var appStore: AppStore
    @EnvironmentObject private var accountStore: AccountStore
    @Query(sort: \SDUnit.number) private var units: [SDUnit]

    @State private var path: [CurriculumRoute] = []

    var body: some View {
        NavigationStack(path: $path) {
            Group {
                if accountStore.mode == .listener {
                    LREmptyState(
                        title: "Not available on this device",
                        explanation: "Self-directed units aren't available on a paired listener device."
                    )
                    .frame(maxHeight: .infinity)
                } else {
                    unitList
                }
            }
            .background(LRTheme.warmPaper)
            .navigationDestination(for: CurriculumRoute.self) { route in
                destination(for: route)
            }
        }
    }

    private var unitList: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 10) {
                LRMasthead(descriptor: "Curriculum", title: "Units")
                ForEach(units, id: \.id) { unit in
                    Button {
                        path.append(.unit(unit.id))
                    } label: {
                        HStack {
                            Text("\(unit.number). \(unit.displayName)")
                                .font(.headline)
                                .foregroundStyle(LRTheme.ink)
                            Spacer()
                            Image(systemName: "chevron.right")
                        }
                        .frame(minHeight: LRTheme.minimumTarget)
                        .padding(.horizontal, LRTheme.mainGutter)
                    }
                }
            }
            .padding(.vertical, 10)
        }
    }

    @ViewBuilder
    private func destination(for route: CurriculumRoute) -> some View {
        switch route {
        case .unit(let unitID):
            if let unit = units.first(where: { $0.id == unitID }) {
                UnitOverviewView(
                    unit: unit,
                    lane: appStore.lane,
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
                    lane: appStore.lane,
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
                FinalProjectView(unit: unit, lane: appStore.lane, onBack: { if !path.isEmpty { path.removeLast() } })
            }
        }
    }
}
