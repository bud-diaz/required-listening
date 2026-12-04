import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

/// Caregiver email-OTP sign-in. Mirrors `src/app/connect/sign-in.tsx`'s two-step flow: request a
/// code, then verify it. Listener devices never see this screen — anonymous sign-in happens
/// transparently from `ClaimCodeView` instead (matches Expo).
struct CaregiverSignInView: View {
    @EnvironmentObject private var accountStore: AccountStore
    let onBack: () -> Void

    private enum Step {
        case enterEmail
        case enterCode
    }

    @State private var step: Step = .enterEmail
    @State private var email = ""
    @State private var code = ""
    @State private var isBusy = false
    @State private var errorMessage: String?

    var body: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Back", onBack: onBack)
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    Text(step == .enterEmail ? "GROWN-UP SIGN-IN" : "CHECK YOUR EMAIL")
                        .lrScreenTitle()

                    switch step {
                    case .enterEmail:
                        Text("We'll email you a one-time code — no password to remember.")
                            .font(.subheadline)
                            .foregroundStyle(LRTheme.secondaryInk)
                        TextField("you@example.com", text: $email)
                            .textContentType(.emailAddress)
                            .keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .padding(14)
                            .background(LRTheme.activityPaper)
                            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))

                    case .enterCode:
                        Text("Enter the 6-digit code we sent to \(email).")
                            .font(.subheadline)
                            .foregroundStyle(LRTheme.secondaryInk)
                        TextField("123456", text: $code)
                            .keyboardType(.numberPad)
                            .padding(14)
                            .background(LRTheme.activityPaper)
                            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                    }

                    if let errorMessage {
                        Text(errorMessage)
                            .font(.footnote)
                            .foregroundStyle(LRTheme.warningInk)
                    }

                    LRPillButton(
                        title: isBusy ? "Please wait…" : (step == .enterEmail ? "Send code" : "Verify code"),
                        enabled: !isBusy && primaryActionEnabled
                    ) {
                        Task { await primaryAction() }
                    }

                    if step == .enterCode {
                        Button("Use a different email") {
                            step = .enterEmail
                            code = ""
                            errorMessage = nil
                        }
                        .font(.footnote.bold())
                    }
                }
                .padding(LRTheme.mainGutter)
            }
        }
        .background(LRTheme.warmPaper)
    }

    private var primaryActionEnabled: Bool {
        switch step {
        case .enterEmail: !email.trimmingCharacters(in: .whitespaces).isEmpty
        case .enterCode: code.trimmingCharacters(in: .whitespaces).count == 6
        }
    }

    private func primaryAction() async {
        errorMessage = nil
        isBusy = true
        defer { isBusy = false }
        do {
            switch step {
            case .enterEmail:
                try await accountStore.requestCaregiverOtp(email: email)
                step = .enterCode
            case .enterCode:
                try await accountStore.verifyCaregiverOtp(email: email, code: code)
            }
        } catch let error as SupabaseError {
            errorMessage = error.message
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
