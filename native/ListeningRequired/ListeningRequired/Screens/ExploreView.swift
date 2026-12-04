import SwiftUI
import SwiftData
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct ExploreView: View {
    enum BrowseFilter: String, CaseIterable, Identifiable {
        case all = "All"
        case units = "Foundational Units"
        case packs = "Packs"
        var id: String { rawValue }
    }

    @EnvironmentObject private var store: AppStore
    @Query private var installedUnits: [SDUnit]
    @State private var filter: BrowseFilter = .all

    private func installedCount(for pack: LessonPack) -> Int {
        let installedIDs = Set(installedUnits.map(\.id))
        return PackCatalog.unitSummaries(for: pack.id).filter { installedIDs.contains($0.id) }.count
    }

    private var searchResults: [Track] {
        let query = store.searchQuery.trimmingCharacters(in: .whitespacesAndNewlines).localizedLowercase
        guard !query.isEmpty else { return [] }
        return store.visibleTracks.filter {
            $0.title.localizedLowercase.contains(query) || $0.artistName.localizedLowercase.contains(query)
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            LRMasthead(
                descriptor: "Curated listening\nsessions that teach\nthrough music",
                title: "Browse"
            )

            ScrollView {
                LazyVStack(alignment: .leading, spacing: 16) {
                    filterStrip
                    searchField
                    if store.searchQuery.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                        catalogGrid
                    } else {
                        results
                    }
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
    }

    private var filterStrip: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(BrowseFilter.allCases) { item in
                    FilterChip(label: item.rawValue, selected: filter == item) {
                        filter = item
                    }
                }
            }
        }
        .accessibilityLabel("Browse filters")
    }

    private var searchField: some View {
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass")
                .foregroundStyle(LRTheme.secondaryInk)
            TextField("Search approved artists and tracks", text: $store.searchQuery)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
            if !store.searchQuery.isEmpty {
                Button {
                    store.searchQuery = ""
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .frame(width: LRTheme.minimumTarget, height: LRTheme.minimumTarget)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Clear search")
            }
        }
        .padding(.leading, 14)
        .frame(minHeight: 48)
        .background(LRTheme.activityPaper)
        .clipShape(RoundedRectangle(cornerRadius: 11, style: .continuous))
        .overlay { RoundedRectangle(cornerRadius: 11).stroke(LRTheme.divider, lineWidth: 1) }
    }

    @ViewBuilder
    private var catalogGrid: some View {
        if filter == .all || filter == .units {
            VStack(alignment: .leading, spacing: 10) {
                SectionHeading(title: "Foundational Units")
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(spacing: 12) {
                        ForEach(store.catalog.artists) { artist in
                            NavigationLink {
                                ArtistView(artist: artist)
                            } label: {
                                VStack(alignment: .leading, spacing: 7) {
                                    ZStack(alignment: .bottomLeading) {
                                        SleeveArtwork(identity: artist.id, mode: .wideHero)
                                            .frame(width: 260, height: 213)
                                        LinearGradient(colors: [.clear, LRTheme.asphalt.opacity(0.9)], startPoint: .center, endPoint: .bottom)
                                        Text(artist.name.uppercased())
                                            .lrDisplay(size: 24, relativeTo: .title2, color: LRTheme.lightInk, tracking: -0.3)
                                            .lineSpacing(-5)
                                            .padding(10)
                                    }
                                    .frame(width: 260, height: 213)
                                    .clipShape(RoundedRectangle(cornerRadius: 9, style: .continuous))
                                    Text(artist.genre)
                                        .font(.system(size: 13))
                                        .foregroundStyle(LRTheme.secondaryInk)
                                        .lineLimit(2)
                                    Label("Cultural context", systemImage: "book.closed")
                                        .font(.caption.bold())
                                        .foregroundStyle(LRTheme.ink)
                                }
                                .frame(width: 260, alignment: .leading)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .scrollTargetLayout()
                }
                .scrollTargetBehavior(.viewAligned)
            }
        }

        if filter == .all || filter == .packs {
            VStack(alignment: .leading, spacing: 10) {
                SectionHeading(title: "Packs")
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(spacing: 12) {
                        ForEach(store.lessonPacks) { pack in
                            NavigationLink {
                                PackDetailView(pack: pack)
                            } label: {
                                LessonPackCard(pack: pack, installedCount: installedCount(for: pack))
                            }
                            .buttonStyle(.plain)
                            .frame(width: 260)
                        }
                    }
                    .scrollTargetLayout()
                }
                .scrollTargetBehavior(.viewAligned)
            }
        }

        NavigationLink {
            RequestUnitView()
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                Text("SUGGEST AN ARTIST OR UNIT")
                    .font(.caption.bold())
                    .foregroundStyle(LRTheme.ink)
                Text("Who should the next unit be about? Tell the Required Listening team.")
                    .font(.system(size: 13))
                    .foregroundStyle(LRTheme.secondaryInk)
                    .multilineTextAlignment(.leading)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(14)
            .background(LRTheme.activityPaper)
            .clipShape(RoundedRectangle(cornerRadius: 11, style: .continuous))
            .overlay { RoundedRectangle(cornerRadius: 11).stroke(LRTheme.divider, lineWidth: 1) }
        }
        .buttonStyle(.plain)
    }

    private var results: some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionHeading(title: "Approved Catalog")
            if searchResults.isEmpty {
                LREmptyState(
                    title: "No matches in your listening catalog",
                    explanation: "Try another artist or track title.",
                    actionTitle: "Clear search",
                    action: { store.searchQuery = "" }
                )
            } else {
                ForEach(searchResults) { track in
                    TrackRow(track: track)
                    Divider().overlay(LRTheme.divider)
                }
            }
            VStack(alignment: .leading, spacing: 5) {
                Label("EXTERNAL PROVIDER SEARCH", systemImage: "arrow.up.right.square")
                    .font(.caption.bold())
                Text("External results still require a caregiver to preview the exact recording and never become an approved catalog match.")
                    .font(.system(size: 13))
                    .foregroundStyle(LRTheme.secondaryInk)
            }
            .padding(12)
            .background(LRTheme.selectedTint)
            .clipShape(RoundedRectangle(cornerRadius: 9))
        }
    }
}
