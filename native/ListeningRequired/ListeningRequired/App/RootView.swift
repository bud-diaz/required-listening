import SwiftUI

struct RootView: View {
    @EnvironmentObject private var store: AppStore

    var body: some View {
        TabView(selection: $store.selectedTab) {
            tabNavigation { ListenView() }
                .tag(AppStore.Tab.listen)
                .tabItem { Label("Home", systemImage: store.selectedTab == .listen ? "house.fill" : "house") }

            tabNavigation { ExploreView() }
                .tag(AppStore.Tab.explore)
                .tabItem { Label("Browse", systemImage: "magnifyingglass") }

            tabNavigation { CrateView() }
                .tag(AppStore.Tab.crate)
                .tabItem { Label("My Crate", systemImage: store.selectedTab == .crate ? "shippingbox.fill" : "shippingbox") }
        }
        .tint(LRTheme.signalYellow)
        .toolbarBackground(LRTheme.asphalt, for: .tabBar)
        .toolbarBackground(.visible, for: .tabBar)
        .toolbarColorScheme(.dark, for: .tabBar)
        .fullScreenCover(isPresented: $store.isPlayerPresented) {
            NowPlayingView()
                .environmentObject(store)
        }
        .preferredColorScheme(.light)
        // This app has no localization (English-only, hardcoded strings), but a device set to a
        // right-to-left system language/accessibility mirroring still flips SwiftUI's "leading"
        // alignment to the visual right — which, combined with this app's narrow fixed-width text
        // frames, clips English text from its start rather than wrapping it. Force LTR so layout
        // is correct regardless of the device's language/region settings.
        .environment(\.layoutDirection, .leftToRight)
    }

    @ViewBuilder
    private func tabNavigation<Content: View>(@ViewBuilder content: () -> Content) -> some View {
        NavigationStack {
            content()
                .safeAreaInset(edge: .bottom, spacing: 0) {
                    MiniPlayer()
                        .environmentObject(store)
                }
        }
    }
}
