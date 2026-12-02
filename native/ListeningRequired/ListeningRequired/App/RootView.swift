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

            UnitsListView()
                .tag(AppStore.Tab.units)
                .tabItem { Label("Units", systemImage: store.selectedTab == .units ? "book.closed.fill" : "book.closed") }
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
