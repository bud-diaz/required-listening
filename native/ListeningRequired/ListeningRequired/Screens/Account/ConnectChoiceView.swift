import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

/// Entry point for an `.unconfigured` device: become a caregiver (email OTP) or join as a
/// listener (enter a pairing code). Mirrors the choice Expo's `_layout.tsx` routes to `/connect`.
struct ConnectChoiceView: View {
    let onBack: () -> Void

    private enum Destination: Hashable { case signIn, claimCode }
    @State private var destination: Destination?

    var body: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Back", onBack: onBack)
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("CONNECT YOUR FAMILY").lrScreenTitle()
                    Text("Grown-ups sign in with email. Kids and other devices join with a code from a grown-up.")
                        .font(.subheadline)
                        .foregroundStyle(LRTheme.secondaryInk)

                    LRPillButton(title: "I'm a grown-up", systemImage: "person.crop.circle") {
                        destination = .signIn
                    }
                    LRPillButton(title: "I have a code", systemImage: "number", style: .light) {
                        destination = .claimCode
                    }
                }
                .padding(LRTheme.mainGutter)
            }
        }
        .background(LRTheme.warmPaper)
        .navigationDestination(item: $destination) { destination in
            switch destination {
            case .signIn:
                CaregiverSignInView(onBack: { self.destination = nil })
            case .claimCode:
                ClaimCodeView(onBack: { self.destination = nil }, onPaired: onBack)
            }
        }
    }
}
