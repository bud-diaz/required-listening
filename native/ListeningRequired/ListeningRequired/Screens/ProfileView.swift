import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct ProfileView: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Back", onBack: { dismiss() })
            VStack(alignment: .leading, spacing: 4) {
                Text("GROWN-UP SETTINGS")
                    .lrScreenTitle()
                    .accessibilityAddTraits(.isHeader)
                Text("Account-free local family")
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
                        Text("Lane checks apply to discovery, collections, and every playback entry.")
                            .font(.caption)
                            .foregroundStyle(LRTheme.secondaryInk)
                    }

                    settingsSection("Family") {
                        profileRow("Mode", value: "Caregiver", symbol: "person.crop.circle")
                        Divider().overlay(LRTheme.divider)
                        profileRow("Connection", value: "Local only", symbol: "person.2")
                        Divider().overlay(LRTheme.divider)
                        profileRow("Assignments", value: "No active listener assignment", symbol: "checklist")
                    }

                    settingsSection("Music Services") {
                        profileRow("Preferred provider", value: "Ask each time", symbol: "music.note.list")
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

                    Text("This native showcase does not inherit connected-family account authority from the Expo application.")
                        .font(.caption)
                        .foregroundStyle(LRTheme.secondaryInk)
                }
                .padding(LRTheme.mainGutter)
            }
            .background(LRTheme.warmPaper)
            .clipShape(UnevenRoundedRectangle(topLeadingRadius: 14, topTrailingRadius: 14))
        }
        .background(LRTheme.signalYellow.ignoresSafeArea())
        .navigationBarHidden(true)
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
    var body: some View {
        List {
            Section("Family access") {
                LabeledContent("Mode", value: "Caregiver")
                LabeledContent("Connection", value: "Local only")
            }
            Section("Playback") {
                LabeledContent("Provider", value: "Ask each time")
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
