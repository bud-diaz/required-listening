import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct ArtistView: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss
    let artist: Artist

    private var tracks: [Track] {
        artist.trackIDs.compactMap { store.catalog.track(id: $0) }
            .filter { store.lane.allows($0.minimumLane) }
    }

    var body: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Browse", onBack: { dismiss() })
            ScrollView {
                LazyVStack(spacing: 0) {
                    SleeveArtwork(identity: artist.id, mode: .banner)
                    titleBlock
                    content
                }
            }
        }
        .background(LRTheme.asphalt.ignoresSafeArea())
        .navigationBarHidden(true)
    }

    private var titleBlock: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(artist.name.uppercased())
                .lrDisplay(size: 42, relativeTo: .largeTitle, color: LRTheme.lightInk, tracking: -0.7)
                .lineSpacing(-7)
                .accessibilityAddTraits(.isHeader)
            Text(artist.genre)
                .font(.headline)
                .foregroundStyle(LRTheme.inverseMuted)
            HStack(spacing: 10) {
                LRPillButton(title: "Playback options", systemImage: "arrow.up.right.square") {
                    if let first = tracks.first { store.openPlayer(for: first) }
                }
                LRPillButton(
                    title: store.savedArtistIDs.contains(artist.id) ? "In crate" : "Add to crate",
                    systemImage: store.savedArtistIDs.contains(artist.id) ? "checkmark" : "plus",
                    style: .dark
                ) {
                    store.toggleSavedArtist(artist)
                }
            }
        }
        .padding(LRTheme.mainGutter)
        .background(LRTheme.asphalt)
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: 18) {
            VStack(alignment: .leading, spacing: 8) {
                SectionHeading(title: "Cultural Context")
                Text(artist.culturalContext)
                    .font(.system(size: 15))
                    .lineSpacing(5)
                    .foregroundStyle(LRTheme.secondaryInk)
            }

            VStack(alignment: .leading, spacing: 6) {
                SectionHeading(title: "Required Listening")
                Button {
                    store.selectedTab = .units
                } label: {
                    HStack(spacing: 12) {
                        SleeveArtwork(identity: artist.id, motif: .flow, mode: .thumbnail)
                            .frame(width: 64, height: 64)
                        VStack(alignment: .leading, spacing: 3) {
                            Text("Explore this unit's curriculum")
                                .font(.system(size: 15, weight: .bold))
                            Text("Open in the Units tab")
                                .font(.caption)
                                .foregroundStyle(LRTheme.secondaryInk)
                        }
                        Spacer()
                        Image(systemName: "chevron.right")
                            .font(.headline.bold())
                            .frame(width: LRTheme.minimumTarget, height: LRTheme.minimumTarget)
                    }
                    .foregroundStyle(LRTheme.ink)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }

            VStack(alignment: .leading, spacing: 0) {
                SectionHeading(title: "Essential Tracks")
                    .padding(.bottom, 4)
                if tracks.isEmpty {
                    LREmptyState(
                        title: "No eligible tracks",
                        explanation: "No tracks for this artist are available in the selected listening lane."
                    )
                } else {
                    ForEach(tracks) { track in
                        TrackRow(track: track)
                        Divider().overlay(LRTheme.divider).padding(.leading, 70)
                    }
                }
            }
        }
        .padding(LRTheme.mainGutter)
        .background(LRTheme.warmPaper)
        .clipShape(UnevenRoundedRectangle(topLeadingRadius: 14, topTrailingRadius: 14))
    }
}
