import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct CollectionView: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss
    let collection: MusicCollection

    private var tracks: [Track] {
        collection.trackIDs.compactMap { store.catalog.track(id: $0) }
            .filter { store.lane.allows($0.minimumLane) }
    }

    var body: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Browse", onBack: { dismiss() })
            ScrollView {
                LazyVStack(spacing: 0) {
                    SleeveArtwork(identity: collection.id, mode: .banner)
                        .frame(maxWidth: .infinity)
                    titleBlock
                    trackList
                }
                .padding(.bottom, tracks.isEmpty ? 24 : 84)
            }
        }
        .background(LRTheme.asphalt.ignoresSafeArea())
        .navigationBarHidden(true)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if !tracks.isEmpty {
                footer
            }
        }
    }

    private var titleBlock: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(collection.title.uppercased())
                .lrDisplay(size: 38, relativeTo: .largeTitle, color: LRTheme.lightInk, tracking: -0.6)
                .lineSpacing(-7)
                .accessibilityAddTraits(.isHeader)
            Text(collection.subtitle)
                .font(.system(size: 15))
                .foregroundStyle(LRTheme.lightInk)
            HStack(spacing: 16) {
                Label("\(tracks.count) tracks", systemImage: "square.stack.3d.up.fill")
                if collection.isShared {
                    Label("Shared by your family", systemImage: "person.2.fill")
                }
            }
            .font(.caption.bold())
            .foregroundStyle(LRTheme.inverseMuted)
        }
        .padding(.horizontal, LRTheme.mainGutter)
        .padding(.vertical, 18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(LRTheme.asphalt)
    }

    private var trackList: some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionHeading(title: "Tracks in This Collection")
                .padding(.horizontal, LRTheme.mainGutter)
                .padding(.top, 16)
                .padding(.bottom, 4)
            if tracks.isEmpty {
                LREmptyState(
                    title: "Nothing eligible here",
                    explanation: "This collection has no tracks in the selected listening lane."
                )
            } else {
                ForEach(tracks) { track in
                    TrackRow(track: track, status: nil)
                    .padding(.horizontal, LRTheme.mainGutter)
                    Divider()
                        .overlay(LRTheme.divider)
                        .padding(.leading, LRTheme.mainGutter + 70)
                }
            }
        }
        .background(LRTheme.warmPaper)
        .clipShape(UnevenRoundedRectangle(topLeadingRadius: 14, topTrailingRadius: 14))
    }

    private var footer: some View {
        VStack(spacing: 0) {
            Divider().overlay(LRTheme.divider)
            LRPillButton(title: "Explore tracks", systemImage: "arrow.right") {
                if let first = tracks.first {
                    store.openPlayer(for: first)
                }
            }
            .padding(.horizontal, LRTheme.denseGutter)
            .padding(.vertical, 10)
        }
        .background(LRTheme.warmPaper)
    }
}
