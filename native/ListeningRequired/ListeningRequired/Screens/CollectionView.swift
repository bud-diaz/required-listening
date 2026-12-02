import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct CollectionView: View {
    @EnvironmentObject private var store: AppStore
    let collection: MusicCollection

    private var tracks: [Track] {
        collection.trackIDs.compactMap { store.catalog.track(id: $0) }
            .filter { store.lane.allows($0.minimumLane) }
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 20) {
                EditorialBanner(collection: collection)
                Text(collection.isShared ? "Shared by your family" : "Curated by Listening Required")
                    .font(.subheadline.bold())
                    .foregroundStyle(.secondary)
                SectionHeading(title: "Tracks")
                if tracks.isEmpty {
                    ContentUnavailableView(
                        "Nothing eligible here",
                        systemImage: "lock.shield",
                        description: Text("Try another listening lane or collection.")
                    )
                } else {
                    ForEach(Array(tracks.enumerated()), id: \.element.id) { index, track in
                        TrackRow(track: track, index: index)
                        Divider()
                    }
                }
            }
            .padding(LRTheme.horizontalPadding)
        }
        .background(LRTheme.warmPaper)
        .navigationTitle(collection.title)
        .navigationBarTitleDisplayMode(.inline)
    }
}
