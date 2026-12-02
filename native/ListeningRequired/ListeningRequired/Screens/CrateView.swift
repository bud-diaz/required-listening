import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct CrateView: View {
    enum CrateFilter: String, CaseIterable, Identifiable {
        case all = "All"
        case saved = "Saved"
        case collections = "Collections"
        var id: String { rawValue }
    }

    @EnvironmentObject private var store: AppStore
    @State private var filter: CrateFilter = .all
    @State private var showingProfile = false

    private var likedTracks: [Track] {
        store.visibleTracks.filter { store.likedTrackIDs.contains($0.id) }
    }

    private var savedArtists: [Artist] {
        store.catalog.artists.filter { store.savedArtistIDs.contains($0.id) }
    }

    private var sharedCollections: [MusicCollection] {
        store.catalog.collections.filter(\.isShared)
    }

    private var totalCount: Int {
        likedTracks.count + savedArtists.count + store.customCollections.count + sharedCollections.count
    }

    var body: some View {
        VStack(spacing: 0) {
            LRMasthead(
                descriptor: "Your family's\nlistening library",
                title: "My Crate",
                actionLabel: "Open grown-up profile",
                action: { showingProfile = true }
            )
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 16) {
                    filterStrip
                    crateContents
                    actions
                    Text("This standalone showcase keeps crate changes in memory only and does not claim account sync or persistence after relaunch.")
                        .font(.caption)
                        .foregroundStyle(LRTheme.secondaryInk)
                }
                .padding(.horizontal, LRTheme.denseGutter)
                .padding(.top, 8)
                .padding(.bottom, 28)
            }
            .background(LRTheme.warmPaper)
            .clipShape(UnevenRoundedRectangle(topLeadingRadius: 14, topTrailingRadius: 14))
        }
        .background(LRTheme.signalYellow.ignoresSafeArea())
        .navigationBarHidden(true)
        .navigationDestination(isPresented: $showingProfile) {
            ProfileView()
        }
    }

    private var filterStrip: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(CrateFilter.allCases) { item in
                    let count = switch item {
                    case .all: totalCount
                    case .saved: likedTracks.count + savedArtists.count
                    case .collections: store.customCollections.count + sharedCollections.count
                    }
                    FilterChip(label: "\(item.rawValue) (\(count))", selected: filter == item) {
                        filter = item
                    }
                }
            }
        }
    }

    @ViewBuilder
    private var crateContents: some View {
        if totalCount == 0, store.activeLesson == nil {
            LREmptyState(
                title: "Your crate starts with one song",
                explanation: "Browse the approved catalog to like a track, save an artist, or begin a listening session.",
                actionTitle: "Browse",
                action: { store.selectedTab = .explore }
            )
        } else {
            if (filter == .all || filter == .saved), (!likedTracks.isEmpty || !savedArtists.isEmpty) {
                yourMusic
            }
            if filter == .all, let lesson = store.activeLesson, let track = store.currentTrack {
                learningCrate(lesson: lesson, track: track)
            }
            if filter == .all || filter == .collections {
                collections
            }
        }
    }

    private var yourMusic: some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionHeading(title: "Your Music")
                .padding(.bottom, 4)
            ForEach(likedTracks) { track in
                TrackRow(track: track, status: "Liked track")
                Divider().overlay(LRTheme.divider).padding(.leading, 70)
            }
            ForEach(savedArtists) { artist in
                NavigationLink {
                    ArtistView(artist: artist)
                } label: {
                    HStack(spacing: 12) {
                        SleeveArtwork(identity: artist.id, mode: .thumbnail)
                            .frame(width: 64, height: 64)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(artist.name)
                                .font(.system(size: 15, weight: .bold))
                            Text("Saved artist · \(artist.genre)")
                                .font(.caption)
                                .foregroundStyle(LRTheme.secondaryInk)
                        }
                        Spacer()
                        Image(systemName: "chevron.right")
                            .font(.headline.bold())
                            .frame(width: LRTheme.minimumTarget, height: LRTheme.minimumTarget)
                    }
                    .foregroundStyle(LRTheme.ink)
                    .frame(minHeight: 78)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                Divider().overlay(LRTheme.divider).padding(.leading, 70)
            }
        }
    }

    private func learningCrate(lesson: Lesson, track: Track) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionHeading(title: "Learning Crate")
                .padding(.bottom, 4)
            Button {
                store.openLearning(for: track)
            } label: {
                HStack(spacing: 12) {
                    SleeveArtwork(identity: lesson.id, motif: .flow, mode: .thumbnail)
                        .frame(width: 64, height: 64)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(lesson.title)
                            .font(.system(size: 15, weight: .bold))
                            .foregroundStyle(LRTheme.ink)
                        Text("\(store.completedStages.count) of 5 learning stages acknowledged")
                            .font(.caption)
                            .foregroundStyle(LRTheme.secondaryInk)
                        ProgressIndicator(
                            completed: store.completedStages.count,
                            total: 5,
                            semanticLabel: "Learning stages acknowledged"
                        )
                    }
                    Spacer()
                    Image(systemName: "chevron.right")
                        .font(.headline.bold())
                        .frame(width: LRTheme.minimumTarget, height: LRTheme.minimumTarget)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
    }

    private var collections: some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionHeading(title: "My Collections", action: "+ New") {
                store.addCollection()
            }
            .padding(.bottom, 4)

            ForEach(store.customCollections) { collection in
                NavigationLink {
                    CollectionView(collection: collection)
                } label: {
                    collectionRow(collection, status: "Private on this device")
                }
                .buttonStyle(.plain)
                Divider().overlay(LRTheme.divider).padding(.leading, 70)
            }

            if !sharedCollections.isEmpty {
                Text("SHARED WITH YOUR FAMILY")
                    .font(.caption.bold())
                    .foregroundStyle(LRTheme.secondaryInk)
                    .padding(.top, store.customCollections.isEmpty ? 0 : 14)
                    .padding(.bottom, 3)
                ForEach(sharedCollections) { collection in
                    NavigationLink {
                        CollectionView(collection: collection)
                    } label: {
                        collectionRow(collection, status: "Shared collection")
                    }
                    .buttonStyle(.plain)
                    Divider().overlay(LRTheme.divider).padding(.leading, 70)
                }
            }
        }
    }

    private func collectionRow(_ collection: MusicCollection, status: String) -> some View {
        HStack(spacing: 12) {
            SleeveArtwork(identity: collection.id, mode: .thumbnail)
                .frame(width: 64, height: 64)
            VStack(alignment: .leading, spacing: 3) {
                Text(collection.title)
                    .font(.system(size: 15, weight: .bold))
                Text("\(status) · \(collection.trackIDs.count) tracks")
                    .font(.caption)
                    .foregroundStyle(LRTheme.secondaryInk)
            }
            Spacer()
            Image(systemName: "chevron.right")
                .font(.headline.bold())
                .frame(width: LRTheme.minimumTarget, height: LRTheme.minimumTarget)
        }
        .foregroundStyle(LRTheme.ink)
        .frame(minHeight: 78)
        .contentShape(Rectangle())
    }

    private var actions: some View {
        VStack(spacing: 10) {
            LRPillButton(title: "Add more to my crate", systemImage: "plus", style: .outline) {
                store.selectedTab = .explore
            }
            LRPillButton(title: "New private collection", systemImage: "square.stack.badge.plus", style: .light) {
                store.addCollection()
            }
        }
    }
}
