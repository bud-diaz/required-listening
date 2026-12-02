import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct ExploreView: View {
    @EnvironmentObject private var store: AppStore

    private let eras = [
        ("’70s", "The Roots", "record.circle"),
        ("’80s", "The Build", "radio"),
        ("’90s", "The Golden Era", "opticaldisc"),
        ("’00s", "The Expansion", "mic.fill"),
        ("’10s", "The New Wave", "laptopcomputer"),
        ("’20s", "What’s Next", "headphones"),
    ]

    private var searchResults: [Track] {
        guard !store.searchQuery.trimmingCharacters(in: .whitespaces).isEmpty else { return [] }
        let query = store.searchQuery.localizedLowercase
        return store.visibleTracks.filter {
            $0.title.localizedLowercase.contains(query) || $0.artistName.localizedLowercase.contains(query)
        }
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: LRTheme.sectionSpacing) {
                Text("Explore")
                    .screenTitleStyle()
                    .accessibilityAddTraits(.isHeader)

                searchField

                if store.searchQuery.isEmpty {
                    curriculumCard
                    eraGrid
                    genreCards
                    artistSection
                } else {
                    results
                }
            }
            .padding(.horizontal, LRTheme.horizontalPadding)
            .padding(.top, 14)
            .padding(.bottom, 24)
        }
        .background(LRTheme.warmPaper)
        .navigationBarHidden(true)
    }

    private var searchField: some View {
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass")
            TextField("Search approved artists and tracks", text: $store.searchQuery)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
            if !store.searchQuery.isEmpty {
                Button {
                    store.searchQuery = ""
                } label: {
                    Image(systemName: "xmark.circle.fill")
                }
                .accessibilityLabel("Clear search")
            }
        }
        .padding(.horizontal, 14)
        .frame(minHeight: 48)
        .background(.white)
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .overlay { RoundedRectangle(cornerRadius: 12).stroke(LRTheme.concrete) }
    }

    private var curriculumCard: some View {
        Button {
            if let track = store.visibleTracks.first {
                store.openLearning(for: track)
            }
        } label: {
            HStack(spacing: 14) {
                Image(systemName: "book.fill")
                    .font(.largeTitle.bold())
                VStack(alignment: .leading, spacing: 4) {
                    Text("CURRICULUM")
                        .font(.system(.title2, design: .rounded, weight: .black))
                        .fontWidth(.condensed)
                    Text("Guided listening by theme")
                        .font(.subheadline.bold())
                }
                Spacer()
                Image(systemName: "arrow.right")
                    .font(.title2.bold())
            }
            .foregroundStyle(LRTheme.warmPaper)
            .padding(16)
            .frame(maxWidth: .infinity, minHeight: 96)
            .background(LRTheme.informationBlue)
            .clipShape(RoundedRectangle(cornerRadius: LRTheme.cardRadius))
        }
        .buttonStyle(.plain)
    }

    private var eraGrid: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionHeading(title: "Browse by Era")
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 3), spacing: 16) {
                ForEach(eras, id: \.0) { era in
                    EraSign(decade: era.0, title: era.1, symbol: era.2)
                }
            }
        }
    }

    private var genreCards: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionHeading(title: "Browse by Genre")
            HStack(spacing: 12) {
                genreCard("Hip-Hop", symbol: "music.mic", color: LRTheme.roadGreen)
                genreCard("R&B + Soul", symbol: "record.circle", color: LRTheme.roadGreen)
            }
        }
    }

    private func genreCard(_ title: String, symbol: String, color: Color) -> some View {
        Label(title, systemImage: symbol)
            .font(.headline.bold())
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity, minHeight: 58)
            .background(color)
            .clipShape(RoundedRectangle(cornerRadius: 10))
    }

    private var artistSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionHeading(title: "Approved Artists")
            ForEach(Array(store.catalog.artists.enumerated()), id: \.element.id) { index, artist in
                NavigationLink {
                    ArtistView(artist: artist)
                } label: {
                    HStack(spacing: 14) {
                        AbstractArtwork(monogram: artist.monogram, variant: index)
                            .frame(width: 72, height: 72)
                        VStack(alignment: .leading, spacing: 4) {
                            Text(artist.name)
                                .font(.headline.bold())
                            Text(artist.genre)
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                            Label("Cultural context available", systemImage: "book.closed")
                                .font(.caption.bold())
                                .foregroundStyle(LRTheme.informationBlue)
                        }
                        Spacer()
                        Image(systemName: "chevron.right")
                    }
                    .foregroundStyle(LRTheme.ink)
                    .padding(10)
                    .background(.white.opacity(0.55))
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                }
                .buttonStyle(.plain)
            }
        }
    }

    private var results: some View {
        VStack(alignment: .leading, spacing: 16) {
            SectionHeading(title: "Approved Catalog")
            if searchResults.isEmpty {
                ContentUnavailableView.search(text: store.searchQuery)
            } else {
                ForEach(Array(searchResults.enumerated()), id: \.element.id) { index, track in
                    TrackRow(track: track, index: index)
                }
            }
            VStack(alignment: .leading, spacing: 8) {
                Label("External provider search", systemImage: "arrow.up.right.square")
                    .font(.headline.bold())
                Text("Search outside Listening Required only after a caregiver previews the exact recording. External results are not treated as approved catalog matches.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            .padding(14)
            .background(LRTheme.concrete.opacity(0.45))
            .clipShape(RoundedRectangle(cornerRadius: 12))
        }
    }
}
