import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct NowPlayingView: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Close", onBack: { dismiss() })
            if let track = store.currentTrack {
                ScrollView {
                    VStack(alignment: .leading, spacing: 18) {
                        RecordSleeveHero(identity: track.id)
                        titleBlock(track)
                        statusPanel(track)
#if DEBUG
                        debugTransport
#endif
                        actions(track)
                    }
                    .padding(.horizontal, LRTheme.mainGutter)
                    .padding(.top, 16)
                    .padding(.bottom, 28)
                }
            } else {
                LREmptyState(
                    title: "Nothing selected",
                    explanation: "Choose an eligible track from Home or Browse.",
                    actionTitle: "Close",
                    action: { dismiss() }
                )
                .foregroundStyle(LRTheme.lightInk)
                .frame(maxHeight: .infinity)
            }
        }
        .background(LRTheme.asphalt.ignoresSafeArea())
        .preferredColorScheme(.light)
    }

    private func titleBlock(_ track: Track) -> some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text("PLAYBACK OPTIONS")
                    .font(.caption.bold())
                    .foregroundStyle(LRTheme.signalYellow)
                Text(track.title.uppercased())
                    .lrDisplay(size: 36, relativeTo: .largeTitle, color: LRTheme.lightInk, tracking: -0.6)
                    .lineSpacing(-7)
                    .accessibilityAddTraits(.isHeader)
                Text(track.artistName)
                    .font(.headline)
                    .foregroundStyle(LRTheme.inverseMuted)
            }
            Spacer(minLength: 4)
            Button {
                store.toggleLike(track)
            } label: {
                Image(systemName: store.likedTrackIDs.contains(track.id) ? "heart.fill" : "heart")
                    .font(.title2)
                    .foregroundStyle(store.likedTrackIDs.contains(track.id) ? LRTheme.signalYellow : LRTheme.lightInk)
                    .frame(width: LRTheme.minimumTarget, height: LRTheme.minimumTarget)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(store.likedTrackIDs.contains(track.id) ? "Remove from liked tracks" : "Like this track")
        }
    }

    @ViewBuilder
    private func statusPanel(_ track: Track) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Label(store.playbackStatus.statusLabel, systemImage: statusSymbol)
                .font(.headline.bold())
                .foregroundStyle(statusColor)
            switch store.playbackStatus {
            case .caregiverPreviewRequired:
                ProviderWarning(track: track)
                LRPillButton(title: "I reviewed this result", systemImage: "checkmark", style: .primary) {
                    store.approvePreview()
                }
            case .externalHandoff:
                Text("No exact provider destination is configured in this native showcase. Transport and listening progress stay with the family's music service; this app does not invent either one.")
                    .font(.system(size: 14))
                    .foregroundStyle(LRTheme.inverseMuted)
#if DEBUG
                LRPillButton(title: "Start debug preview", systemImage: "play.fill", style: .light) {
                    store.togglePlayback()
                }
#endif
            case .demoPlaying, .demoPaused:
                Text("DEBUG PREVIEW — NO AUDIO")
                    .font(.caption.bold())
                    .foregroundStyle(LRTheme.signalYellow)
                Text("This deterministic state exists only to test transport continuity. It is not a listening event.")
                    .font(.system(size: 13))
                    .foregroundStyle(LRTheme.inverseMuted)
            case let .unavailable(message):
                Text(message)
                    .font(.system(size: 14))
                    .foregroundStyle(LRTheme.inverseMuted)
            case .idle, .resolving:
                Text("Choose a track from the eligible catalog to continue.")
                    .font(.system(size: 14))
                    .foregroundStyle(LRTheme.inverseMuted)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(LRTheme.carbon)
        .clipShape(RoundedRectangle(cornerRadius: 11, style: .continuous))
    }

#if DEBUG
    private var debugTransport: some View {
        Group {
            if store.playbackStatus.isObservablePlayback {
                HStack(spacing: 24) {
                    Spacer()
                    Button {
                        store.togglePlayback()
                    } label: {
                        Image(systemName: store.playbackStatus == .demoPlaying ? "pause.fill" : "play.fill")
                            .font(.title.bold())
                            .foregroundStyle(LRTheme.asphalt)
                            .frame(width: 64, height: 64)
                            .background(LRTheme.activityPaper)
                            .clipShape(Circle())
                    }
                    .buttonStyle(LRPressedButtonStyle())
                    .accessibilityLabel(store.playbackStatus == .demoPlaying ? "Pause debug preview" : "Resume debug preview")
                    Spacer()
                }
            }
        }
    }
#endif

    private func actions(_ track: Track) -> some View {
        VStack(spacing: 10) {
            if store.canOpenLearning(for: track) {
                LRPillButton(title: "Listen & Learn", systemImage: "book.fill", style: .primary) {
                    dismiss()
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
                        store.openLearning(for: track)
                    }
                }
            }
            LRPillButton(
                title: store.likedTrackIDs.contains(track.id) ? "Remove from liked tracks" : "Add to liked tracks",
                systemImage: store.likedTrackIDs.contains(track.id) ? "heart.slash" : "heart",
                style: .dark
            ) {
                store.toggleLike(track)
            }
        }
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
        case .unavailable: LRTheme.burntOrange
        default: LRTheme.lightInk
        }
    }
}
