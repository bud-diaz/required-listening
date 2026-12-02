import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct ArtistView: View {
    @EnvironmentObject private var store: AppStore
    let artist: Artist

    private var tracks: [Track] {
        artist.trackIDs.compactMap { store.catalog.track(id: $0) }
            .filter { store.lane.allows($0.minimumLane) }
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 20) {
                ZStack(alignment: .bottomLeading) {
                    AbstractArtwork(monogram: artist.monogram, variant: artist.id.hashValue)
                        .frame(maxWidth: .infinity)
                    LinearGradient(colors: [.clear, LRTheme.asphalt.opacity(0.96)], startPoint: .center, endPoint: .bottom)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(artist.name.uppercased())
                            .font(.system(size: 42, weight: .black, design: .rounded))
                            .fontWidth(.condensed)
                            .minimumScaleFactor(0.7)
                        Text(artist.genre)
                            .font(.headline.bold())
                    }
                    .foregroundStyle(LRTheme.warmPaper)
                    .padding(16)
                }
                .clipShape(RoundedRectangle(cornerRadius: 14))

                HStack(spacing: 12) {
                    Button {
                        if let first = tracks.first { store.openPlayer(for: first) }
                    } label: {
                        Label("Play", systemImage: "play.fill")
                            .font(.headline.bold())
                            .frame(maxWidth: .infinity, minHeight: 48)
                            .foregroundStyle(LRTheme.ink)
                            .background(LRTheme.signalYellow)
                            .clipShape(RoundedRectangle(cornerRadius: 10))
                    }
                    Button {
                        store.toggleSavedArtist(artist)
                    } label: {
                        Label(
                            store.savedArtistIDs.contains(artist.id) ? "In Crate" : "Add to Crate",
                            systemImage: store.savedArtistIDs.contains(artist.id) ? "checkmark" : "plus"
                        )
                        .font(.headline.bold())
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .foregroundStyle(LRTheme.warmPaper)
                        .background(LRTheme.asphalt)
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                    }
                }
                .buttonStyle(.plain)

                VStack(alignment: .leading, spacing: 9) {
                    Label("CULTURAL CONTEXT", systemImage: "info.circle.fill")
                        .font(.headline.bold())
                        .foregroundStyle(.white)
                        .padding(.horizontal, 12)
                        .frame(maxWidth: .infinity, minHeight: 36, alignment: .leading)
                        .background(LRTheme.informationBlue)
                    Text(artist.culturalContext)
                        .font(.body)
                        .padding(.horizontal, 12)
                        .padding(.bottom, 12)
                }
                .background(.white.opacity(0.65))
                .clipShape(RoundedRectangle(cornerRadius: 10))
                .overlay { RoundedRectangle(cornerRadius: 10).stroke(LRTheme.informationBlue) }

                if let lesson = store.catalog.lessons.first(where: { $0.artistID == artist.id }),
                   let lessonTrack = store.catalog.track(id: lesson.trackID) {
                    Button {
                        store.openLearning(for: lessonTrack)
                    } label: {
                        HStack(spacing: 12) {
                            Image(systemName: "book.fill")
                                .font(.title2)
                            VStack(alignment: .leading, spacing: 2) {
                                Text("REQUIRED LISTENING")
                                    .font(.caption.bold())
                                Text(lesson.title)
                                    .font(.headline.bold())
                            }
                            Spacer()
                            Image(systemName: "arrow.right")
                        }
                        .foregroundStyle(LRTheme.ink)
                        .padding(14)
                        .background(LRTheme.signalYellow)
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                    }
                    .buttonStyle(.plain)
                }

                VStack(alignment: .leading, spacing: 14) {
                    SectionHeading(title: "Essential Tracks")
                    if tracks.isEmpty {
                        Text("No tracks are eligible for the selected listening lane.")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(Array(tracks.enumerated()), id: \.element.id) { index, track in
                            TrackRow(track: track, index: index)
                            if index < tracks.count - 1 { Divider() }
                        }
                    }
                }
            }
            .padding(LRTheme.horizontalPadding)
        }
        .background(LRTheme.warmPaper)
        .navigationTitle(artist.name)
        .navigationBarTitleDisplayMode(.inline)
    }
}
