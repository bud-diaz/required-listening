import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct ListenView: View {
    @EnvironmentObject private var store: AppStore

    private var featuredTrack: Track? { store.visibleTracks.first }
    private var lesson: Lesson? { store.catalog.lessons.first }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: LRTheme.sectionSpacing) {
                header
                missionCard
                continueLearning
                continueListening
                editorialCollections
            }
            .padding(.horizontal, LRTheme.horizontalPadding)
            .padding(.top, 8)
            .padding(.bottom, 24)
        }
        .background(LRTheme.warmPaper)
        .navigationBarHidden(true)
    }

    private var header: some View {
        HStack {
            BrandMark(compact: true)
            Spacer()
            NavigationLink {
                ProfileView()
            } label: {
                Image(systemName: "bell")
                    .font(.title3.bold())
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel("Notifications and family activity")
            NavigationLink {
                SettingsView()
            } label: {
                Image(systemName: "gearshape.fill")
                    .font(.title3.bold())
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel("Settings")
        }
        .foregroundStyle(LRTheme.ink)
    }

    private var missionCard: some View {
        Button {
            store.selectedTab = .explore
        } label: {
            HStack(spacing: 14) {
                Image(systemName: "figure.2.and.child.holdinghands")
                    .font(.system(size: 52, weight: .black))
                    .frame(width: 78)
                VStack(alignment: .leading, spacing: 8) {
                    Text("PASS DOWN\nTHE BANGERS. →")
                        .font(.system(.title, design: .rounded, weight: .black))
                        .fontWidth(.condensed)
                    Text("Hip-hop & R&B for every generation.")
                        .font(.subheadline.bold())
                }
                Spacer(minLength: 0)
            }
            .foregroundStyle(LRTheme.ink)
            .padding(16)
            .frame(maxWidth: .infinity, minHeight: 152, alignment: .leading)
            .background(LRTheme.signalYellow)
            .clipShape(RoundedRectangle(cornerRadius: 14))
            .overlay { RoundedRectangle(cornerRadius: 14).stroke(LRTheme.ink, lineWidth: 2) }
        }
        .buttonStyle(.plain)
        .accessibilityHint("Opens guided curriculum and discovery")
    }

    @ViewBuilder
    private var continueLearning: some View {
        if let lesson, let track = store.catalog.track(id: lesson.trackID) {
            VStack(alignment: .leading, spacing: 10) {
                SectionHeading(title: "Continue Learning", action: "Lesson Plan") {
                    store.selectedTab = .explore
                }
                Button {
                    store.openLearning(for: track)
                } label: {
                    VStack(alignment: .leading, spacing: 12) {
                        HStack(alignment: .top) {
                            Label("NEXT LESSON", systemImage: "book.closed.fill")
                                .font(.caption.bold())
                            Spacer()
                            Text("1 OF 5 STAGES")
                                .font(.caption2.bold())
                        }
                        Text(lesson.title)
                            .font(.system(.title2, design: .rounded, weight: .black))
                            .fontWidth(.condensed)
                        Text("The Soul Foundation · \(track.artistName)")
                            .font(.subheadline.bold())
                        ProgressView(value: Double(store.completedStages.count), total: 5)
                            .tint(LRTheme.signalYellow)
                    }
                    .foregroundStyle(LRTheme.warmPaper)
                    .padding(16)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(LRTheme.asphalt)
                    .clipShape(RoundedRectangle(cornerRadius: LRTheme.cardRadius))
                }
                .buttonStyle(.plain)
                .accessibilityHint("Continues the five-stage lesson")
            }
        }
    }

    @ViewBuilder
    private var continueListening: some View {
        if let track = store.currentTrack ?? featuredTrack {
            VStack(alignment: .leading, spacing: 10) {
                SectionHeading(title: "Continue Listening", action: "See All") {
                    store.selectedTab = .explore
                }
                TrackRow(track: track)
                    .padding(10)
                    .background(Color.white.opacity(0.5))
                    .clipShape(RoundedRectangle(cornerRadius: LRTheme.cardRadius))
                    .overlay { RoundedRectangle(cornerRadius: LRTheme.cardRadius).stroke(LRTheme.concrete) }
            }
        }
    }

    private var editorialCollections: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionHeading(title: "Editorial Collections")
            ForEach(Array(store.catalog.collections.prefix(2).enumerated()), id: \.element.id) { index, collection in
                NavigationLink {
                    CollectionView(collection: collection)
                } label: {
                    EditorialBanner(
                        collection: collection,
                        tone: index == 0 ? LRTheme.signalYellow : LRTheme.roadGreen
                    )
                }
                .buttonStyle(.plain)
            }
        }
    }
}
