import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct NowPlayingView: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ZStack {
                LRTheme.asphalt.ignoresSafeArea()
                if let track = store.currentTrack {
                    ScrollView {
                        VStack(spacing: 22) {
                            AbstractArtwork(monogram: track.monogram, variant: 2, cornerRadius: 14)
                                .frame(maxWidth: 420)

                            HStack(alignment: .top) {
                                VStack(alignment: .leading, spacing: 5) {
                                    Text(track.title)
                                        .font(.system(.title2, design: .rounded, weight: .black))
                                        .fontWidth(.condensed)
                                    Text(track.artistName)
                                        .font(.headline)
                                        .foregroundStyle(LRTheme.concrete)
                                }
                                Spacer()
                                Button {
                                    store.toggleLike(track)
                                } label: {
                                    Image(systemName: store.likedTrackIDs.contains(track.id) ? "heart.fill" : "heart")
                                        .font(.title2)
                                        .frame(width: 44, height: 44)
                                }
                                .foregroundStyle(store.likedTrackIDs.contains(track.id) ? LRTheme.signalYellow : LRTheme.warmPaper)
                                .accessibilityLabel(store.likedTrackIDs.contains(track.id) ? "Remove from liked songs" : "Add to liked songs")
                            }

                            statusPanel(track)
                            controls

                            HStack(spacing: 12) {
                                Button { } label: {
                                    Label("Queue", systemImage: "list.bullet")
                                        .font(.subheadline.bold())
                                        .frame(maxWidth: .infinity, minHeight: 48)
                                        .background(LRTheme.carbon)
                                        .clipShape(RoundedRectangle(cornerRadius: 10))
                                }
                                Button {
                                    store.openLearning(for: track)
                                } label: {
                                    Label("Listen & Learn", systemImage: "book.fill")
                                        .font(.subheadline.bold())
                                        .foregroundStyle(LRTheme.ink)
                                        .frame(maxWidth: .infinity, minHeight: 48)
                                        .background(LRTheme.signalYellow)
                                        .clipShape(RoundedRectangle(cornerRadius: 10))
                                }
                            }
                            .buttonStyle(.plain)
                        }
                        .foregroundStyle(LRTheme.warmPaper)
                        .padding(.horizontal, 20)
                        .padding(.bottom, 32)
                    }
                } else {
                    ContentUnavailableView(
                        "Nothing selected",
                        systemImage: "headphones",
                        description: Text("Choose an eligible track from Listen or Explore.")
                    )
                    .foregroundStyle(LRTheme.warmPaper)
                }
            }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button {
                        dismiss()
                    } label: {
                        Image(systemName: "chevron.down")
                    }
                    .accessibilityLabel("Close Now Playing")
                }
                ToolbarItem(placement: .principal) {
                    VStack(spacing: 0) {
                        Text("PLAYBACK")
                            .font(.caption2.bold())
                            .foregroundStyle(LRTheme.signalYellow)
                        Text("The Crate")
                            .font(.caption.bold())
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button { } label: { Image(systemName: "ellipsis") }
                        .accessibilityLabel("More playback options")
                }
            }
            .toolbarColorScheme(.dark, for: .navigationBar)
            .toolbarBackground(LRTheme.asphalt, for: .navigationBar)
            .toolbarBackground(.visible, for: .navigationBar)
        }
    }

    @ViewBuilder
    private func statusPanel(_ track: Track) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Label(store.playbackStatus.statusLabel, systemImage: statusSymbol)
                .font(.headline.bold())
                .foregroundStyle(statusColor)
            if let note = track.caregiverNote,
               store.playbackStatus == .caregiverPreviewRequired {
                Text(note)
                    .font(.subheadline)
                Button("I reviewed this result") {
                    store.approvePreview()
                }
                .font(.headline.bold())
                .foregroundStyle(LRTheme.ink)
                .frame(maxWidth: .infinity, minHeight: 46)
                .background(LRTheme.signalYellow)
                .clipShape(RoundedRectangle(cornerRadius: 9))
            } else if store.playbackStatus == .externalHandoff {
                Text("Transport and listening progress stay with your selected music service. This app will not invent either one.")
                    .font(.subheadline)
                Button("Choose music service") {
#if DEBUG
                    store.togglePlayback()
#endif
                }
                .font(.headline.bold())
                .foregroundStyle(LRTheme.ink)
                .frame(maxWidth: .infinity, minHeight: 46)
                .background(LRTheme.signalYellow)
                .clipShape(RoundedRectangle(cornerRadius: 9))
            } else if store.playbackStatus.isObservablePlayback {
                Text("Deterministic debug preview — no audio or provider progress is claimed.")
                    .font(.caption)
                    .foregroundStyle(LRTheme.concrete)
                ProgressView(value: 0.38)
                    .tint(LRTheme.signalYellow)
                    .accessibilityLabel("Simulated debug progress")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .background(LRTheme.carbon)
        .clipShape(RoundedRectangle(cornerRadius: 10))
    }

    private var controls: some View {
        HStack {
            control("shuffle", label: "Shuffle", enabled: false) { }
            Spacer()
            control("backward.end.fill", label: "Previous", enabled: store.playbackStatus.isObservablePlayback) { }
            Spacer()
            Button {
                store.togglePlayback()
            } label: {
                Image(systemName: store.playbackStatus == .demoPlaying ? "pause.fill" : "play.fill")
                    .font(.title.bold())
                    .foregroundStyle(LRTheme.asphalt)
                    .frame(width: 64, height: 64)
                    .background(LRTheme.warmPaper)
                    .clipShape(Circle())
            }
            .disabled(store.playbackStatus == .caregiverPreviewRequired || store.playbackStatus == .externalHandoff)
            .accessibilityLabel(store.playbackStatus == .demoPlaying ? "Pause" : "Play")
            Spacer()
            control("forward.end.fill", label: "Next", enabled: store.playbackStatus.isObservablePlayback) { }
            Spacer()
            control("repeat", label: "Repeat", enabled: false) { }
        }
    }

    private func control(_ symbol: String, label: String, enabled: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.title3.bold())
                .frame(width: 44, height: 44)
        }
        .disabled(!enabled)
        .opacity(enabled ? 1 : 0.35)
        .accessibilityLabel(label)
        .accessibilityHint(enabled ? "" : "Unavailable for external handoff playback")
    }

    private var statusSymbol: String {
        switch store.playbackStatus {
        case .caregiverPreviewRequired: "person.2.fill"
        case .externalHandoff: "arrow.up.right.square"
        case .demoPlaying: "play.circle.fill"
        case .demoPaused: "pause.circle.fill"
        case .unavailable: "exclamationmark.triangle.fill"
        default: "waveform"
        }
    }

    private var statusColor: Color {
        switch store.playbackStatus {
        case .caregiverPreviewRequired: LRTheme.signalYellow
        case .unavailable: LRTheme.warningOrange
        default: LRTheme.warmPaper
        }
    }
}
