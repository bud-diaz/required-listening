import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

/// Listener device "enter the code your grown-up gave you" screen. Ensures an anonymous session
/// exists, claims the code, then polls for its own device-membership binding once a caregiver
/// approves. Mirrors the listener side of `src/app/connect/pair.tsx`.
struct ClaimCodeView: View {
    let onBack: () -> Void
    let onPaired: () -> Void

    @EnvironmentObject private var accountStore: AccountStore
    private let pairingService = PairingService()

    @State private var code = ""
    @State private var isBusy = false
    @State private var errorMessage: String?
    @State private var waitingForApproval = false
    @State private var pollTask: Task<Void, Never>?

    var body: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Back", onBack: { pollTask?.cancel(); onBack() })
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    Text("I HAVE A CODE").lrScreenTitle()

                    if waitingForApproval {
                        VStack(alignment: .leading, spacing: 12) {
                            ProgressView("Waiting for your grown-up to approve this device…")
                            Text("Keep this screen open.")
                                .font(.footnote)
                                .foregroundStyle(LRTheme.secondaryInk)
                        }
                    } else {
                        Text("Enter the code shown on your grown-up's device.")
                            .font(.subheadline)
                            .foregroundStyle(LRTheme.secondaryInk)
                        TextField("123456", text: $code)
                            .textInputAutocapitalization(.characters)
                            .autocorrectionDisabled()
                            .font(.system(size: 28, weight: .bold, design: .monospaced))
                            .padding(14)
                            .background(LRTheme.activityPaper)
                            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))

                        if let errorMessage {
                            Text(errorMessage).font(.footnote).foregroundStyle(LRTheme.warningInk)
                        }

                        LRPillButton(title: isBusy ? "Checking…" : "Continue", enabled: !isBusy && !code.isEmpty) {
                            Task { await claim() }
                        }
                    }
                }
                .padding(LRTheme.mainGutter)
            }
        }
        .background(LRTheme.warmPaper)
        .onDisappear { pollTask?.cancel() }
    }

    private func claim() async {
        errorMessage = nil
        isBusy = true
        defer { isBusy = false }
        do {
            try await accountStore.signInListenerAnonymously()
            let token = await accountStore.validAccessToken()
            let result = try await pairingService.claimPairingChallengeByCode(code: code, accessToken: token)
            switch result {
            case .ok:
                waitingForApproval = true
                startPollingForApproval()
            case .failed:
                // Uniform error copy for wrong-code/expired/rate-limited — matches the server's
                // anti-enumeration design; don't surface which specific reason it was.
                errorMessage = "That code didn't work. Check it and try again."
            }
        } catch let error as SupabaseError {
            errorMessage = error.message
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func startPollingForApproval() {
        pollTask?.cancel()
        pollTask = Task {
            while !Task.isCancelled {
                let token = await accountStore.validAccessToken()
                if let membership = try? await pairingService.myActiveDeviceMembership(accessToken: token), membership.status == "active" {
                    await accountStore.refreshMode()
                    onPaired()
                    return
                }
                try? await Task.sleep(nanoseconds: 2_500_000_000)
            }
        }
    }
}
