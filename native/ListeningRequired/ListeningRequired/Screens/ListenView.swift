import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct ListenView: View {
    @EnvironmentObject private var store: AppStore
    @State private var showingProfile = false

    private var featuredLesson: Lesson? {
        store.catalog.lessons.first { lesson in
            guard let track = store.catalog.track(id: lesson.trackID) else { return false }
            return store.lane.allows(track.minimumLane)
        }
    }

    private var featuredTrack: Track? {
        guard let featuredLesson else { return nil }
        return store.catalog.track(id: featuredLesson.trackID)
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
                    feature
                    learningContinuity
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
        if let lesson = featuredLesson, let track = featuredTrack {
            FeaturedSessionCard(lesson: lesson, track: track) {
                store.openLearning(for: track)
            }
            .padding(.horizontal, 6)
        } else {
            LREmptyState(
                title: "No listening session is available",
                explanation: "Choose another listening lane in the grown-up profile."
            )
            .foregroundStyle(LRTheme.lightInk)
        }
    }

    @ViewBuilder
    private var learningContinuity: some View {
        if let lesson = featuredLesson, let track = featuredTrack {
            VStack(alignment: .leading, spacing: 9) {
                SectionHeading(title: "Continue Listening", color: LRTheme.lightInk)
                Button {
                    store.openLearning(for: track)
                } label: {
                    HStack(spacing: 12) {
                        SleeveArtwork(identity: lesson.id, motif: .flow, mode: .thumbnail)
                            .frame(width: 76, height: 76)
                        VStack(alignment: .leading, spacing: 4) {
                            Text(lesson.title)
                                .font(.system(size: 15, weight: .bold))
                                .foregroundStyle(LRTheme.lightInk)
                                .multilineTextAlignment(.leading)
                            Text("\(store.completedStages.count) of 5 stages")
                                .font(.caption)
                                .foregroundStyle(LRTheme.inverseMuted)
                            ProgressIndicator(
                                completed: store.completedStages.count,
                                total: 5,
                                semanticLabel: "Learning stages completed",
                                inverse: true
                            )
                        }
                        Spacer(minLength: 4)
                        Image(systemName: "chevron.right")
                            .font(.headline.bold())
                            .foregroundStyle(LRTheme.lightInk)
                            .frame(width: LRTheme.minimumTarget, height: LRTheme.minimumTarget)
                    }
                    .padding(.trailing, 8)
                    .frame(maxWidth: .infinity, minHeight: 78)
                    .background(LRTheme.carbon)
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .overlay { RoundedRectangle(cornerRadius: 12).stroke(LRTheme.darkDivider, lineWidth: 1) }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityHint("Resumes the focused five-stage lesson")
            }
            .padding(.horizontal, LRTheme.denseGutter)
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
