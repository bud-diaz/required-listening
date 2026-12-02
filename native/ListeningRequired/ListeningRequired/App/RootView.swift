import SwiftUI

struct RootView: View {
    @EnvironmentObject private var store: AppStore

    var body: some View {
        TabView(selection: $store.selectedTab) {
            tabNavigation { ListenView() }
                .tag(AppStore.Tab.listen)
                .tabItem { Label("Listen", systemImage: "headphones") }

            tabNavigation { ExploreView() }
                .tag(AppStore.Tab.explore)
                .tabItem { Label("Explore", systemImage: "magnifyingglass") }

            tabNavigation { CrateView() }
                .tag(AppStore.Tab.crate)
                .tabItem { Label("Crate", systemImage: "shippingbox") }

            tabNavigation { ProfileView() }
                .tag(AppStore.Tab.profile)
                .tabItem { Label("Profile", systemImage: "person.crop.circle") }
        }
        .tint(LRTheme.signalYellow)
        .toolbarBackground(LRTheme.asphalt, for: .tabBar)
        .toolbarBackground(.visible, for: .tabBar)
        .toolbarColorScheme(.dark, for: .tabBar)
        .fullScreenCover(isPresented: $store.isPlayerPresented) {
            NowPlayingView()
                .environmentObject(store)
        }
        .sheet(isPresented: $store.isLearningPresented) {
            LearningView()
                .environmentObject(store)
        }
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
