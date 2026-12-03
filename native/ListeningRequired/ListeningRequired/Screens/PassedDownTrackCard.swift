import SwiftUI
import SwiftData
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

/// Home's rotating "Passed Down" transport card: cycles through one canonical track per curriculum
/// unit (`SDUnit.passedDownTrackID`/`passedDownBlurb`), auto-advancing roughly every 6s while Home
/// is the active tab. Rewind/fast-forward step through the same pool manually; play opens the
/// caregiver's preferred music-service search (or offers a chooser when none is preferred).
struct PassedDownTrackCard: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var accountStore: AccountStore
    @Query(sort: \SDUnit.number) private var units: [SDUnit]
    @Environment(\.openURL) private var openURL

    @State private var showingProviderChooser = false
    @State private var providerChoices: [MusicProvider] = []
    @State private var pendingQuery: String?

    private var pool: [(unit: SDUnit, track: Track)] {
        units.compactMap { unit in
            guard let track = store.catalog.tracks.first(where: { $0.id == unit.passedDownTrackID }) else { return nil }
            guard store.lane.allows(track.minimumLane) else { return nil }
            return (unit, track)
        }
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
                        .lineLimit(2)
                        .fixedSize(horizontal: false, vertical: true)
                    transport(track: track)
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

    private func transport(track: Track) -> some View {
        HStack(spacing: 20) {
            transportButton("backward.fill", label: "Previous passed-down track") {
                store.stepPassedDownTrack(by: -1, poolCount: pool.count)
            }
            Button {
                play(track: track)
            } label: {
                Image(systemName: "play.fill")
                    .font(.title3.bold())
                    .foregroundStyle(LRTheme.asphalt)
                    .frame(width: 52, height: 52)
                    .background(LRTheme.signalYellow)
                    .clipShape(Circle())
            }
            .buttonStyle(LRPressedButtonStyle())
            .accessibilityLabel("Open \(track.title) in your music service")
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

    private func play(track: Track) {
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
