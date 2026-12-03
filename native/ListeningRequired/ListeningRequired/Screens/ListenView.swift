import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct ListenView: View {
    @EnvironmentObject private var store: AppStore
    @State private var showingProfile = false

    private var featuredTrack: Track? {
        store.visibleTracks.first
    }

    var body: some View {
        VStack(spacing: 0) {
            LRMasthead(
                descriptor: "Music education\nfor curious families",
                actionLabel: "Open grown-up profile",
                action: { showingProfile = true }
            )

            ScrollView {
                LazyVStack(alignment: .leading, spacing: LRTheme.sectionSpacing) {
                    CurriculumSection()
                    feature
                    collectionRail
                }
                .padding(.top, 6)
                .padding(.bottom, 28)
            }
            .background(LRTheme.asphalt)
            .clipShape(UnevenRoundedRectangle(topLeadingRadius: 22, topTrailingRadius: 22))
        }
        .background(LRTheme.signalYellow.ignoresSafeArea())
        .navigationBarHidden(true)
        .navigationDestination(isPresented: $showingProfile) {
            ProfileView()
        }
    }

    @ViewBuilder
    private var feature: some View {
        if let featuredTrack {
            FeaturedSessionCard(track: featuredTrack) {
                store.openPlayer(for: featuredTrack)
            }
            .padding(.horizontal, 6)
        } else {
            LREmptyState(
                title: "No track is available",
                explanation: "Choose another listening lane in the grown-up profile."
            )
            .foregroundStyle(LRTheme.lightInk)
        }
    }

    private var collectionRail: some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionHeading(title: "Explore Collections", color: LRTheme.lightInk)
                .padding(.horizontal, LRTheme.denseGutter)
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(alignment: .top, spacing: 12) {
                    ForEach(store.catalog.collections) { collection in
                        NavigationLink {
                            CollectionView(collection: collection)
                        } label: {
                            ZStack(alignment: .topLeading) {
                                SleeveArtwork(identity: collection.id, mode: .wideHero)
                                LinearGradient(
                                    colors: [LRTheme.asphalt.opacity(0.82), .clear],
                                    startPoint: .topLeading,
                                    endPoint: .bottomTrailing
                                )
                                Text(collection.title.uppercased())
                                    .lrDisplay(size: 23, relativeTo: .title3, color: LRTheme.lightInk, tracking: -0.3)
                                    .lineSpacing(-5)
                                    .lineLimit(3)
                                    .padding(10)
                            }
                            .frame(width: 174, height: 128)
                            .clipShape(RoundedRectangle(cornerRadius: 9, style: .continuous))
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Open \(collection.title), \(collection.trackIDs.count) tracks")
                    }
                }
                .padding(.horizontal, LRTheme.denseGutter)
            }
        }
    }
}
