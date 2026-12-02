import Testing
@testable import ListeningRequiredCore

@Test("Catalog IDs remain stable and unique")
func catalogIDsAreUnique() {
    #expect(AppCatalog.sample.hasUniqueStableIDs)
}

@Test("Listening lanes never expose a stricter track")
func lanesRestrictTracks() {
    let guidedOnly = Track(
        id: "guided-only",
        title: "Guided Only",
        artistID: "artist",
        artistName: "Artist",
        monogram: "A",
        minimumLane: .guided,
        verification: .approved
    )
    let catalog = Catalog(artists: [], tracks: [guidedOnly], lessons: [], collections: [])

    #expect(catalog.eligibleTracks(for: .younger).isEmpty)
    #expect(catalog.eligibleTracks(for: .guided) == [guidedOnly])
    #expect(catalog.eligibleTracks(for: .full) == [guidedOnly])
}

@Test("The learning flow preserves all five stages")
func learningStages() {
    #expect(LearningStage.allCases == [.read, .listen, .notice, .talk, .crate])
}

@Test("External handoff is never reported as observable playback")
func honestExternalHandoff() {
    #expect(!PlaybackStatus.externalHandoff.isObservablePlayback)
    #expect(PlaybackStatus.demoPlaying.isObservablePlayback)
    #expect(PlaybackStatus.externalHandoff.statusLabel.contains("music service"))
}

@Test("Every collection points to known catalog tracks")
func collectionReferencesAreValid() {
    let known = Set(AppCatalog.sample.tracks.map(\.id))
    let referenced = Set(AppCatalog.sample.collections.flatMap(\.trackIDs))
    #expect(referenced.isSubset(of: known))
}

@Test("An unmatched track never resolves to unrelated lesson content")
func unmatchedTrackHasNoLesson() {
    #expect(AppCatalog.sample.lesson(forTrackID: "missing-track") == nil)
    #expect(AppCatalog.sample.lesson(forTrackID: "chief-keef-citgo-instrumental") == nil)
}
