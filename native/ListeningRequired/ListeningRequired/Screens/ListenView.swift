import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct ListenView: View {
    @State private var showingProfile = false

    var body: some View {
        VStack(spacing: 0) {
            LRMasthead(
                descriptor: "Music education\nfor curious families",
                actionLabel: "Open grown-up profile",
                action: { showingProfile = true }
            )

            ScrollView {
                LazyVStack(alignment: .leading, spacing: LRTheme.sectionSpacing) {
                    PassedDownTrackCard()
                        .padding(.horizontal, LRTheme.denseGutter)
                    CurriculumSection()
                }
                .padding(.top, 6)
                .padding(.bottom, 28)
            }
            .background(LRTheme.asphalt)
            .clipShape(UnevenRoundedRectangle(topLeadingRadius: 22, topTrailingRadius: 22))
        }
        .background(LRTheme.signalYellow.ignoresSafeArea())
        .navigationBarHidden(true)
        .navigationDestination(isPresented: $showingProfile) {
            ProfileView()
        }
    }
}
