import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

/// "For grown-ups" first-run setup: listening lane, music services, and the content-notice
/// acknowledgement that gates continuing. Mirrors Expo's `src/app/welcome.tsx`. Checking the
/// content-notice box only acknowledges it — advancing still requires the explicit "Start
/// listening" button, the same fix just applied to the per-unit acknowledgement gate in
/// `UnitOverviewView`.
struct OnboardingSetupView: View {
    let onContinue: () -> Void

    @EnvironmentObject private var store: AppStore
    @State private var acknowledgedContentNotice = false

    private var laneDescription: String {
        switch store.lane {
        case .younger:
            "Caregiver-led. Instrumentals and picks for little ones, plus beat-focused lessons. Heavier lessons stay hidden."
        case .guided:
            "Most lessons, with notes for grown-ups on the tougher topics. The heaviest tracks and lessons stay hidden."
        case .full:
            "Everything in the guide, with content labels. Best for older kids listening with you."
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("FOR GROWN-UPS").font(.caption.bold()).foregroundStyle(LRTheme.secondaryInk)
                        Text("1-minute setup").lrScreenTitle()
                    }

                    section("Pick a listening lane") {
                        Picker("Listening lane", selection: $store.lane) {
                            ForEach(ListeningLane.allCases, id: \.self) { lane in
                                Text(lane.rawValue.capitalized).tag(lane)
                            }
                        }
                        .pickerStyle(.segmented)
                        Text(laneDescription).font(.caption).foregroundStyle(LRTheme.secondaryInk)
                    }

                    section("Where do you listen?") {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(MusicProvider.allCases, id: \.self) { provider in
                                    FilterChip(
                                        label: provider.label,
                                        selected: store.providerSettings.enabledProviders.contains(provider)
                                    ) {
                                        store.setProviderEnabled(
                                            !store.providerSettings.enabledProviders.contains(provider),
                                            for: provider
                                        )
                                    }
                                }
                            }
                        }
                        Text("Searches open outside the app. Keep at least one turned on.")
                            .font(.caption)
                            .foregroundStyle(LRTheme.secondaryInk)
                    }

                    section("Content note", highlighted: true) {
                        Text(
                            "This guide assumes adult discretion and encourages context over censorship. Some " +
                            "artists and songs deal with violence, trauma, substances and adult behavior. Labels " +
                            "and lanes help you choose, but no label promises a record is right for every kid. " +
                            "Provider searches are not verified recordings. When a track says \u{201C}Parent " +
                            "preview required,\u{201D} a grown-up must preview the exact result before playing it."
                        )
                        .font(.footnote)
                        .foregroundStyle(LRTheme.ink)

                        Button {
                            acknowledgedContentNotice.toggle()
                        } label: {
                            HStack(spacing: 8) {
                                Image(systemName: acknowledgedContentNotice ? "checkmark.circle.fill" : "circle")
                                Text("Got it")
                            }
                            .frame(minHeight: LRTheme.minimumTarget)
                        }
                    }
                }
                .padding(LRTheme.mainGutter)
            }
            Divider().overlay(LRTheme.divider)
            LRPillButton(title: "Start listening", enabled: acknowledgedContentNotice, action: onContinue)
                .padding(LRTheme.mainGutter)
        }
        .background(LRTheme.warmPaper)
    }

    @ViewBuilder
    private func section<Content: View>(
        _ title: String,
        highlighted: Bool = false,
        @ViewBuilder content: () -> Content
    ) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title.uppercased()).font(.caption.bold()).foregroundStyle(LRTheme.secondaryInk)
            content()
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(highlighted ? LRTheme.selectedTint : LRTheme.activityPaper)
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}
