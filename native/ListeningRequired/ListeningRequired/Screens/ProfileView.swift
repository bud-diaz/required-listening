import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct ProfileView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var accountStore: AccountStore
    @Environment(\.dismiss) private var dismiss
    @State private var showingConnectChoice = false

    private var laneDescription: String {
        switch store.lane {
        case .younger: "Only pre-cleared, caregiver-approved tracks and age-appropriate context."
        case .guided: "Adds cultural-context material that still expects a caregiver preview before playback."
        case .full: "Opens the complete curriculum, including mature or explicit source material."
        }
    }

    private var modeLabel: String {
        switch accountStore.mode {
        case .unconfigured: "Not connected"
        case .localFamily: "Local only"
        case .caregiver: "Caregiver"
        case .pendingListener: "Pairing…"
        case .listener: "Listener"
        case .revoked: "Access revoked"
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Back", onBack: { dismiss() })
            VStack(alignment: .leading, spacing: 4) {
                Text("GROWN-UP SETTINGS")
                    .lrScreenTitle()
                    .accessibilityAddTraits(.isHeader)
                Text(modeLabel)
                    .font(.subheadline.bold())
                    .foregroundStyle(LRTheme.secondaryInk)
            }
            .padding(.horizontal, LRTheme.mainGutter)
            .padding(.vertical, 14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(LRTheme.signalYellow)

            ScrollView {
                LazyVStack(alignment: .leading, spacing: 20) {
                    settingsSection("Listening Lane") {
                        Picker("Listening lane", selection: $store.lane) {
                            ForEach(ListeningLane.allCases, id: \.self) { lane in
                                Text(lane.rawValue.capitalized).tag(lane)
                            }
                        }
                        .pickerStyle(.segmented)
                        Text(laneDescription)
                            .font(.caption)
                            .foregroundStyle(LRTheme.secondaryInk)
                        Text("Lane checks apply to discovery, collections, and every playback entry.")
                            .font(.caption)
                            .foregroundStyle(LRTheme.secondaryInk)
                    }

                    settingsSection("Family") {
                        profileRow("Mode", value: modeLabel, symbol: "person.crop.circle")
                        if accountStore.mode == .unconfigured || accountStore.mode == .revoked {
                            Divider().overlay(LRTheme.divider)
                            Button {
                                showingConnectChoice = true
                            } label: {
                                HStack {
                                    Text("Connect your family")
                                    Spacer()
                                    Image(systemName: "chevron.right")
                                }
                                .frame(minHeight: LRTheme.minimumTarget)
                            }
                        } else if accountStore.mode == .caregiver {
                            Divider().overlay(LRTheme.divider)
                            NavigationLink {
                                CaregiverTeamView(onBack: { dismiss() })
                            } label: {
                                HStack {
                                    Text("Family team")
                                    Spacer()
                                    Image(systemName: "chevron.right")
                                }
                                .frame(minHeight: LRTheme.minimumTarget)
                            }
                        }
                    }

                    settingsSection("Music Services") {
                        Text("Turned on").font(.caption.bold()).foregroundStyle(LRTheme.secondaryInk)
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(MusicProvider.allCases, id: \.self) { provider in
                                    FilterChip(
                                        label: provider.label,
                                        selected: store.providerSettings.enabledProviders.contains(provider)
                                    ) {
                                        store.setProviderEnabled(!store.providerSettings.enabledProviders.contains(provider), for: provider)
                                    }
                                }
                            }
                        }
                        Text("Searches open outside the app. Keep at least one turned on.")
                            .font(.caption)
                            .foregroundStyle(LRTheme.secondaryInk)

                        Divider().overlay(LRTheme.divider)

                        Text("Preferred provider").font(.caption.bold()).foregroundStyle(LRTheme.secondaryInk)
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                FilterChip(label: "Ask each time", selected: store.providerSettings.preferredProvider == nil) {
                                    store.providerSettings.preferredProvider = nil
                                }
                                ForEach(MusicProvider.allCases.filter { store.providerSettings.enabledProviders.contains($0) }, id: \.self) { provider in
                                    FilterChip(
                                        label: provider.label,
                                        selected: store.providerSettings.preferredProvider == provider
                                    ) {
                                        store.providerSettings.preferredProvider = provider
                                    }
                                }
                            }
                        }

                        Divider().overlay(LRTheme.divider)
                        profileRow("Playback", value: "External handoff only", symbol: "arrow.up.right.square")
                    }

                    NavigationLink {
                        SettingsView()
                    } label: {
                        HStack {
                            Label("SETTINGS, PRIVACY & DATA", systemImage: "gearshape.fill")
                                .lrButtonLabel()
                            Spacer()
                            Image(systemName: "chevron.right")
                        }
                        .padding(.horizontal, 16)
                        .frame(minHeight: 52)
                        .background(LRTheme.signalYellow)
                        .clipShape(Capsule())
                    }
                    .buttonStyle(LRPressedButtonStyle())
                }
                .padding(LRTheme.mainGutter)
            }
            .background(LRTheme.warmPaper)
            .clipShape(UnevenRoundedRectangle(topLeadingRadius: 14, topTrailingRadius: 14))
        }
        .background(LRTheme.signalYellow.ignoresSafeArea())
        .navigationBarHidden(true)
        .sheet(isPresented: $showingConnectChoice) {
            NavigationStack {
                ConnectChoiceView(onBack: { showingConnectChoice = false })
            }
        }
    }

    private func settingsSection<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionHeading(title: title)
            VStack(alignment: .leading, spacing: 10, content: content)
                .padding(14)
                .background(LRTheme.activityPaper)
                .clipShape(RoundedRectangle(cornerRadius: 11, style: .continuous))
                .overlay { RoundedRectangle(cornerRadius: 11).stroke(LRTheme.divider) }
        }
    }

    private func profileRow(_ title: String, value: String, symbol: String) -> some View {
        HStack(spacing: 12) {
            Image(systemName: symbol)
                .font(.headline)
                .frame(width: 30)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.headline.bold())
                Text(value).font(.caption).foregroundStyle(LRTheme.secondaryInk)
            }
            Spacer()
        }
        .frame(minHeight: 48)
        .accessibilityElement(children: .combine)
    }
}

struct SettingsView: View {
    @EnvironmentObject private var store: AppStore

    var body: some View {
        List {
            Section("Family access") {
                LabeledContent("Mode", value: "Caregiver")
                LabeledContent("Connection", value: "Local only")
            }
            Section("Playback") {
                LabeledContent("Provider", value: store.providerSettings.effectivePreferredProvider?.label ?? "Ask each time")
                LabeledContent("Capability", value: "External handoff")
                Text("Listening Required does not host, download, or claim progress for external audio.")
                    .font(.footnote)
            }
            Section("Data") {
                Label("Export family data", systemImage: "square.and.arrow.up")
                Label("Delete local family data", systemImage: "trash")
                    .foregroundStyle(LRTheme.errorInk)
            }
        }
        .scrollContentBackground(.hidden)
        .background(LRTheme.warmPaper)
        .navigationTitle("Settings")
    }
}
