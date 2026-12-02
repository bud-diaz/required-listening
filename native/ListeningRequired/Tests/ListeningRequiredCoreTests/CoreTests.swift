import Testing
@testable import ListeningRequiredCore

private func sampleTrack(
    id: String,
    minimumLane: ListeningLane,
    verification: VerificationState = .approved
) -> Track {
    Track(
        id: id,
        title: id,
        artistID: "artist",
        artistName: "Artist",
        monogram: "A",
        minimumLane: minimumLane,
        verification: verification
    )
}

@Test("Catalog IDs remain stable and unique")
func catalogIDsAreUnique() {
    let catalog = Catalog(
        artists: [Artist(id: "artist", name: "Artist", monogram: "A", genre: "Genre", culturalContext: "", trackIDs: ["t1"])],
        tracks: [sampleTrack(id: "t1", minimumLane: .younger)],
        collections: [MusicCollection(id: "c1", title: "Collection", subtitle: "", symbol: "star", trackIDs: ["t1"])]
    )
    #expect(catalog.hasUniqueStableIDs)
}

@Test("Listening lanes never expose a stricter track")
func lanesRestrictTracks() {
    let guidedOnly = sampleTrack(id: "guided-only", minimumLane: .guided)
    let catalog = Catalog(artists: [], tracks: [guidedOnly], collections: [])

    #expect(catalog.eligibleTracks(for: .younger).isEmpty)
    #expect(catalog.eligibleTracks(for: .guided) == [guidedOnly])
    #expect(catalog.eligibleTracks(for: .full) == [guidedOnly])
}

@Test("External handoff is never reported as observable playback")
func honestExternalHandoff() {
    #expect(!PlaybackStatus.externalHandoff.isObservablePlayback)
    #expect(PlaybackStatus.demoPlaying.isObservablePlayback)
    #expect(PlaybackStatus.externalHandoff.statusLabel.contains("music service"))
}

@Test("Every collection points to known catalog tracks")
func collectionReferencesAreValid() {
    let catalog = Catalog(
        artists: [],
        tracks: [sampleTrack(id: "t1", minimumLane: .younger)],
        collections: [MusicCollection(id: "c1", title: "Collection", subtitle: "", symbol: "star", trackIDs: ["t1"])]
    )
    let known = Set(catalog.tracks.map(\.id))
    let referenced = Set(catalog.collections.flatMap(\.trackIDs))
    #expect(referenced.isSubset(of: known))
}
