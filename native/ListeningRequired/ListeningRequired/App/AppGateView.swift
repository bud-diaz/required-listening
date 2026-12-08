import SwiftUI

/// Gates the whole app behind first-run onboarding (For Grown-Ups setup + content-notice reading
/// gate), using the persisted flag from `SettingsStore`. Mirrors the `Stack.Protected` guards in
/// Expo's `src/app/_layout.tsx` that redirect to `/welcome` → `/field-manual` before `/`.
struct AppGateView: View {
    @State private var hasCompletedOnboarding = SettingsStore.bool(forKey: .hasCompletedOnboarding)

    var body: some View {
        if hasCompletedOnboarding {
            RootView()
        } else {
            OnboardingFlowView {
                SettingsStore.setBool(true, forKey: .hasCompletedOnboarding)
                hasCompletedOnboarding = true
            }
        }
    }
}

private struct OnboardingFlowView: View {
    enum Step { case setup, fieldManual }

    let onComplete: () -> Void
    @State private var step: Step = .setup

    var body: some View {
        switch step {
        case .setup:
            OnboardingSetupView(onContinue: { step = .fieldManual })
        case .fieldManual:
            FieldManualView(onComplete: onComplete)
        }
    }
}
