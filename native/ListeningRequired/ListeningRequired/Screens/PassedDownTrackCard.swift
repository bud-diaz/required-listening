import SwiftUI
import SwiftData
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

/// Home's rotating "Passed Down" transport card: cycles through one canonical track per curriculum
/// unit (`SDUnit.passedDownTrackID`/`passedDownBlurb`), auto-advancing roughly every 6s while Home
/// is the active tab. Rewind/fast-forward step through the same pool manually. The track leading
/// the rotation comes from the most recently explored unit (if any), and its play button opens
/// that unit instead of handing off to a music service — every other track's play button still
/// opens the caregiver's preferred music-service search (or offers a chooser when none is
/// preferred).
struct PassedDownTrackCard: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var accountStore: AccountStore
    @Query(sort: \SDUnit.number) private var units: [SDUnit]
    @Query private var allExplored: [SDExploredLesson]
    @Environment(\.openURL) private var openURL

    @State private var showingProviderChooser = false
    @State private var providerChoices: [MusicProvider] = []
    @State private var pendingQuery: String?
    @State private var navigationUnit: SDUnit?

    /// The unit whose most recently explored lesson is newer than every other unit's — `nil` if
    /// nothing has been explored yet.
    private var mostRecentlyExploredUnitID: String? {
        let latestByLessonID = Dictionary(
            allExplored.filter { $0.collectionID == coreCollectionID }.map { ($0.lessonID, $0.exploredAt) },
            uniquingKeysWith: max
        )
        guard !latestByLessonID.isEmpty else { return nil }
        return units
            .compactMap { unit -> (String, Date)? in
                guard let latest = unit.lessons.compactMap({ latestByLessonID[$0.id] }).max() else { return nil }
                return (unit.id, latest)
            }
            .max { $0.1 < $1.1 }?
            .0
    }

    private var pool: [(unit: SDUnit, track: Track)] {
        let base: [(unit: SDUnit, track: Track)] = units.compactMap { unit in
            guard let track = store.catalog.tracks.first(where: { $0.id == unit.passedDownTrackID }) else { return nil }
            guard store.lane.allows(track.minimumLane) else { return nil }
            return (unit, track)
        }
        guard
            let leadUnitID = mostRecentlyExploredUnitID,
            let leadIndex = base.firstIndex(where: { $0.unit.id == leadUnitID }),
            leadIndex != 0
        else { return base }
        var reordered = base
        let lead = reordered.remove(at: leadIndex)
        reordered.insert(lead, at: 0)
        return reordered
    }

    var body: some View {
        if accountStore.mode != .listener, !pool.isEmpty {
            let index = min(store.passedDownIndex, pool.count - 1)
            let current = pool[index]
            card(unit: current.unit, track: current.track)
                .onAppear { store.startPassedDownRotation(poolCount: pool.count) }
                .onDisappear { store.stopPassedDownRotation() }
                .onChange(of: store.selectedTab) { _, newTab in
                    if newTab == .listen {
                        store.startPassedDownRotation(poolCount: pool.count)
                    } else {
                        store.stopPassedDownRotation()
                    }
                }
                .confirmationDialog("Open with…", isPresented: $showingProviderChooser, titleVisibility: .visible) {
                    ForEach(providerChoices, id: \.self) { provider in
                        Button(provider.label) {
                            guard let query = pendingQuery, let url = buildSearchURL(provider: provider, query: query) else { return }
                            openURL(url)
                        }
                    }
                }
                .navigationDestination(item: $navigationUnit) { unit in
                    UnitOverviewView(unit: unit, lane: store.lane)
                }
        }
    }

    private func card(unit: SDUnit, track: Track) -> some View {
        GeometryReader { proxy in
            ZStack(alignment: .leading) {
                SleeveArtwork(identity: track.id, mode: .wideHero)
                    .frame(width: proxy.size.width, height: proxy.size.height)
                LinearGradient(
                    colors: [LRTheme.asphalt.opacity(0.98), LRTheme.asphalt.opacity(0.82), .clear],
                    startPoint: .leading,
                    endPoint: .trailing
                )
                VStack(alignment: .leading, spacing: 10) {
                    Text("PASSED DOWN")
                        .font(.system(size: 12, weight: .black))
                        .fontWidth(.condensed)
                    Text(track.title.uppercased())
                        .lrDisplay(size: 33, relativeTo: .title, color: LRTheme.lightInk, tracking: -0.6)
                        .lineSpacing(-6)
                        .lineLimit(2)
                        .minimumScaleFactor(0.6)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(track.artistName)
                        .font(.system(size: 15, weight: .semibold))
                    Text(unit.passedDownBlurb)
                        .font(.system(size: 14, weight: .bold))
                        .foregroundStyle(LRTheme.inverseMuted)
                        .lineLimit(4)
                        .fixedSize(horizontal: false, vertical: true)
                    transport(unit: unit, track: track)
                        .frame(maxWidth: .infinity, alignment: .center)
                }
                .frame(width: proxy.size.width, alignment: .leading)
                .foregroundStyle(LRTheme.lightInk)
                .padding(24)
            }
            .frame(width: proxy.size.width, height: proxy.size.height)
            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        }
        .frame(maxWidth: .infinity, minHeight: 310)
        .accessibilityElement(children: .contain)
    }

    private func transport(unit: SDUnit, track: Track) -> some View {
        let opensUnit = unit.id == mostRecentlyExploredUnitID
        return HStack(spacing: 20) {
            transportButton("backward.fill", label: "Previous passed-down track") {
                store.stepPassedDownTrack(by: -1, poolCount: pool.count)
            }
            Button {
                play(unit: unit, track: track, opensUnit: opensUnit)
            } label: {
                Image(systemName: "play.fill")
                    .font(.title3.bold())
                    .foregroundStyle(LRTheme.asphalt)
                    .frame(width: 52, height: 52)
                    .background(LRTheme.signalYellow)
                    .clipShape(Circle())
            }
            .buttonStyle(LRPressedButtonStyle())
            .accessibilityLabel(opensUnit ? "Open \(unit.displayName)" : "Open \(track.title) in your music service")
            transportButton("forward.fill", label: "Next passed-down track") {
                store.stepPassedDownTrack(by: 1, poolCount: pool.count)
            }
        }
        .padding(.top, 4)
    }

    private func transportButton(_ systemImage: String, label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: systemImage)
                .font(.headline.bold())
                .foregroundStyle(LRTheme.lightInk)
                .frame(width: 44, height: 44)
                .background(LRTheme.carbon)
                .clipShape(Circle())
        }
        .buttonStyle(LRPressedButtonStyle())
        .accessibilityLabel(label)
    }

    private func play(unit: SDUnit, track: Track, opensUnit: Bool) {
        if opensUnit {
            navigationUnit = unit
            return
        }
        switch store.openPlayPreferredProvider(for: track) {
        case .direct(let url):
            openURL(url)
        case .chooseAmong(let providers, let query):
            providerChoices = providers
            pendingQuery = query
            showingProviderChooser = true
        case .noProvidersEnabled:
            break
        }
    }
}
