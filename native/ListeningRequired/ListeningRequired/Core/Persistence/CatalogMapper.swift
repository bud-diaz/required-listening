import Foundation
import SwiftData

/// Builds the app's `Catalog` (the type `AppStore`, `ListenView`, `ExploreView`, `ArtistView`,
/// and `CrateView` already consume) from the seeded `SDUnit`/`SDTrack` rows instead of the
/// retired `AppCatalog.sample` fixture. Each unit maps to one `Artist`; `MusicCollection`s stay
/// empty for now — no seeded content fills them, and Expo has no equivalent concept tied to units.
public enum CatalogMapper {
    @MainActor
    public static func buildCatalog(modelContext: ModelContext) -> Catalog {
        let units = (try? modelContext.fetch(FetchDescriptor<SDUnit>(sortBy: [SortDescriptor(\.number)]))) ?? []

        var artists: [Artist] = []
        var tracks: [Track] = []

        for unit in units {
            let sortedTracks = unit.tracks.sorted { $0.id < $1.id }
            artists.append(
                Artist(
                    id: unit.id,
                    name: unit.displayName,
                    monogram: unit.monogram,
                    genre: "Unit \(unit.number)",
                    culturalContext: unit.whyItMatters,
                    trackIDs: sortedTracks.map(\.id)
                )
            )
            for sdTrack in sortedTracks {
                guard let minLane = ListeningLane(rawValue: sdTrack.minLane) else { continue }
                tracks.append(
                    Track(
                        id: sdTrack.id,
                        title: sdTrack.title,
                        artistID: unit.id,
                        artistName: unit.displayName,
                        monogram: unit.monogram,
                        minimumLane: minLane,
                        verification: verificationState(for: sdTrack),
                        caregiverNote: sdTrack.caregiverNote
                    )
                )
            }
        }

        return Catalog(artists: artists, tracks: tracks, collections: [])
    }

    private static func verificationState(for track: SDTrack) -> VerificationState {
        if track.requiresCaregiverPreview {
            return .caregiverPreviewRequired
        }
        switch track.cleanVersionStatus {
        case "verified-clean", "instrumental":
            return .approved
        default:
            return .exactDestinationRequired
        }
    }
}
