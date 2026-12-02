import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct ProfileView: View {
    @EnvironmentObject private var store: AppStore

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 22) {
                Text("Profile")
                    .screenTitleStyle()
                    .accessibilityAddTraits(.isHeader)

                HStack(spacing: 14) {
                    Image(systemName: "person.crop.circle.fill")
                        .font(.system(size: 54))
                    VStack(alignment: .leading, spacing: 3) {
                        Text("Caregiver mode")
                            .font(.title3.bold())
                        Text("Account-free local family")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                }

                profileSection("Listening lane") {
                    Picker("Listening lane", selection: $store.lane) {
                        ForEach(ListeningLane.allCases, id: \.self) { lane in
                            Text(lane.rawValue.capitalized).tag(lane)
                        }
                    }
                    .pickerStyle(.segmented)
                    Text("Lane checks apply to discovery, deep links, collections, and playback entry.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }

                profileSection("Family") {
                    profileRow("Connected Family", subtitle: "Not connected", symbol: "person.2")
                    Divider()
                    profileRow("Assignments", subtitle: "No active listener assignment", symbol: "checklist")
                    Divider()
                    profileRow("Family Replay", subtitle: "No verified listening events", symbol: "arrow.counterclockwise")
                }

                profileSection("Music services") {
                    profileRow("Preferred provider", subtitle: "Ask each time", symbol: "music.note.list")
                    Divider()
                    profileRow("Playback", subtitle: "External handoff only", symbol: "arrow.up.right.square")
                }

                NavigationLink {
                    SettingsView()
                } label: {
                    Label("Settings, privacy & data", systemImage: "gearshape.fill")
                        .font(.headline.bold())
                        .foregroundStyle(LRTheme.ink)
                        .frame(maxWidth: .infinity, minHeight: 52)
                        .background(LRTheme.signalYellow)
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                        .overlay { RoundedRectangle(cornerRadius: 10).stroke(LRTheme.ink, lineWidth: 2) }
                }
            }
            .padding(.horizontal, LRTheme.horizontalPadding)
            .padding(.top, 14)
            .padding(.bottom, 24)
        }
        .background(LRTheme.warmPaper)
        .navigationBarHidden(true)
    }

    private func profileSection<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionHeading(title: title)
            VStack(alignment: .leading, spacing: 10, content: content)
                .padding(14)
                .background(.white.opacity(0.62))
                .clipShape(RoundedRectangle(cornerRadius: 12))
                .overlay { RoundedRectangle(cornerRadius: 12).stroke(LRTheme.concrete) }
        }
    }

    private func profileRow(_ title: String, subtitle: String, symbol: String) -> some View {
        HStack(spacing: 12) {
            Image(systemName: symbol)
                .font(.title3)
                .frame(width: 30)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.headline.bold())
                Text(subtitle).font(.caption).foregroundStyle(.secondary)
            }
            Spacer()
            Image(systemName: "chevron.right")
        }
        .frame(minHeight: 50)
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
                LabeledContent("Provider", value: "Ask each time")
                LabeledContent("Capability", value: "External handoff")
                Text("Listening Required does not host, download, or claim progress for external audio.")
                    .font(.footnote)
            }
            Section("Data") {
                Label("Export family data", systemImage: "square.and.arrow.up")
                Label("Delete local family data", systemImage: "trash")
                    .foregroundStyle(LRTheme.stopRed)
            }
        }
        .scrollContentBackground(.hidden)
        .background(LRTheme.warmPaper)
        .navigationTitle("Settings")
    }
}
