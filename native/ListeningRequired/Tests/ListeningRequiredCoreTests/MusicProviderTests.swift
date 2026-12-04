import Testing
@testable import ListeningRequiredCore

@Test("A caregiver-chosen preferred provider falls back to nil once its service is disabled")
func testEffectivePreferredProviderFallsBackWhenDisabled() {
    var settings = ProviderSettings(enabledProviders: Set(MusicProvider.allCases), preferredProvider: .spotify)
    #expect(settings.effectivePreferredProvider == .spotify)
    settings.setEnabled(false, for: .spotify)
    #expect(settings.preferredProvider == nil)
    #expect(settings.effectivePreferredProvider == nil)
}

@Test("Disabling the last enabled provider is refused")
func testRefusesToDisableLastProvider() {
    var settings = ProviderSettings(enabledProviders: [.spotify], preferredProvider: nil)
    let result = settings.setEnabled(false, for: .spotify)
    #expect(result == false)
    #expect(settings.enabledProviders == [.spotify])
}

@Test("Each provider's search URL points at its own host")
func testBuildSearchURLPerProviderHost() {
    #expect(buildSearchURL(provider: .spotify, query: "test")?.host == "open.spotify.com")
    #expect(buildSearchURL(provider: .appleMusic, query: "test")?.host == "music.apple.com")
    #expect(buildSearchURL(provider: .youtubeMusic, query: "test")?.host == "music.youtube.com")
    #expect(buildSearchURL(provider: .youtube, query: "test")?.host == "www.youtube.com")
}
