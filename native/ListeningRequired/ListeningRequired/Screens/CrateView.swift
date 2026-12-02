import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct CrateView: View {
    @EnvironmentObject private var store: AppStore
    @State private var showingShared = false

    private var collections: [MusicCollection] {
        let all = store.catalog.collections + store.customCollections
        return all.filter { showingShared ? $0.isShared : !$0.isShared }
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 20) {
                HStack {
                    Text("The Crate")
                        .screenTitleStyle()
                        .accessibilityAddTraits(.isHeader)
                    Spacer()
                    Button {
                        store.addCollection()
                    } label: {
                        Image(systemName: "plus")
                            .font(.title2.bold())
                            .frame(width: 44, height: 44)
                    }
                    .foregroundStyle(LRTheme.ink)
                    .accessibilityLabel("Create a new private collection")
                }

                Picker("Crate view", selection: $showingShared) {
                    Text("My Crate").tag(false)
                    Text("Shared").tag(true)
                }
                .pickerStyle(.segmented)

                if !showingShared {
                    educationalCrate
                    libraryLinks
                }

                collectionList
            }
            .padding(.horizontal, LRTheme.horizontalPadding)
            .padding(.top, 14)
            .padding(.bottom, 24)
        }
        .background(LRTheme.warmPaper)
        .navigationBarHidden(true)
    }

    private var educationalCrate: some View {
        Button {
            if let track = store.currentTrack ?? store.visibleTracks.first {
                store.openLearning(for: track)
            }
        } label: {
            HStack(spacing: 14) {
                Image(systemName: "text.book.closed.fill")
                    .font(.title.bold())
                VStack(alignment: .leading, spacing: 3) {
                    Text("EDUCATIONAL CRATE")
                        .font(.headline.bold())
                    Text("Reflections and lesson takeaways")
                        .font(.subheadline)
                }
                Spacer()
                Image(systemName: "chevron.right")
            }
            .foregroundStyle(LRTheme.warmPaper)
            .padding(14)
            .background(LRTheme.stopRed)
            .clipShape(RoundedRectangle(cornerRadius: 12))
        }
        .buttonStyle(.plain)
    }

    private var libraryLinks: some View {
        VStack(spacing: 0) {
            libraryRow(
                title: "Liked Songs",
                subtitle: "\(store.likedTrackIDs.count) tracks",
                systemImage: "heart"
            )
            Divider()
            libraryRow(
                title: "Saved Artists",
                subtitle: "\(store.savedArtistIDs.count) artists",
                systemImage: "person.crop.square"
            )
            Divider()
            libraryRow(
                title: "Recently Played",
                subtitle: "Verified events only",
                systemImage: "clock"
            )
        }
        .padding(.horizontal, 12)
        .background(.white.opacity(0.62))
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .overlay { RoundedRectangle(cornerRadius: 12).stroke(LRTheme.concrete) }
    }

    private func libraryRow(title: String, subtitle: String, systemImage: String) -> some View {
        HStack(spacing: 14) {
            Image(systemName: systemImage)
                .font(.title2)
                .frame(width: 30)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.headline.bold())
                Text(subtitle).font(.caption).foregroundStyle(.secondary)
            }
            Spacer()
            Image(systemName: "chevron.right")
        }
        .frame(minHeight: 68)
        .accessibilityElement(children: .combine)
    }

    private var collectionList: some View {
        VStack(alignment: .leading, spacing: 12) {
            if showingShared {
                SectionHeading(title: "Shared With You")
            } else {
                SectionHeading(title: "My Collections", action: "+ New") {
                    store.addCollection()
                }
            }
            if collections.isEmpty {
                emptyCollectionView
            } else {
                ForEach(Array(collections.enumerated()), id: \.element.id) { index, collection in
                    NavigationLink {
                        CollectionView(collection: collection)
                    } label: {
                        HStack(spacing: 12) {
                            AbstractArtwork(monogram: String(collection.title.prefix(2)).uppercased(), variant: index)
                                .frame(width: 72, height: 56)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(collection.title)
                                    .font(.headline.bold())
                                Text(collection.isShared ? "Shared · \(collection.trackIDs.count) tracks" : "\(collection.trackIDs.count) tracks")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            Image(systemName: "ellipsis")
                                .frame(width: 44, height: 44)
                        }
                        .foregroundStyle(LRTheme.ink)
                    }
                    .buttonStyle(.plain)
                    Divider()
                }
            }
        }
    }

    @ViewBuilder
    private var emptyCollectionView: some View {
        if showingShared {
            ContentUnavailableView(
                "Nothing shared yet",
                systemImage: "person.2.slash",
                description: Text("A connected caregiver can share a private collection.")
            )
        } else {
            ContentUnavailableView(
                "Make your first collection",
                systemImage: "plus.square.dashed",
                description: Text("Collections stay private on this device until you explicitly share them.")
            )
        }
    }
}
