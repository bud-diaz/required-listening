import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct BrandMark: View {
    var compact = false

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: "headphones")
                .font(.system(size: compact ? 22 : 28, weight: .black))
            Text("LISTENING\nREQUIRED.")
                .font(.system(size: compact ? 13 : 16, weight: .black, design: .rounded))
                .fontWidth(.condensed)
                .lineSpacing(-3)
        }
        .foregroundStyle(LRTheme.ink)
        .padding(.horizontal, compact ? 9 : 12)
        .padding(.vertical, compact ? 6 : 8)
        .background(LRTheme.signalYellow)
        .clipShape(RoundedRectangle(cornerRadius: 10))
        .overlay {
            RoundedRectangle(cornerRadius: 10)
                .stroke(LRTheme.ink, lineWidth: 2)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Listening Required")
    }
}

struct SectionHeading: View {
    let title: String
    var action: String?
    var onAction: (() -> Void)?
    var inverse = false

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title)
                .sectionTitleStyle(inverse: inverse)
                .accessibilityAddTraits(.isHeader)
            Spacer()
            if let action, let onAction {
                Button(action, action: onAction)
                    .font(.subheadline.bold())
                    .foregroundStyle(LRTheme.informationBlue)
            }
        }
    }
}

struct AbstractArtwork: View {
    let monogram: String
    var variant = 0
    var cornerRadius: CGFloat = 12

    private var palette: [Color] {
        switch variant % 4 {
        case 1: [LRTheme.roadGreen, LRTheme.signalYellow, LRTheme.asphalt]
        case 2: [LRTheme.warningOrange, LRTheme.stopRed, LRTheme.warmPaper]
        case 3: [LRTheme.informationBlue, LRTheme.signalYellow, LRTheme.carbon]
        default: [LRTheme.signalYellow, LRTheme.stopRed, LRTheme.roadGreen]
        }
    }

    var body: some View {
        GeometryReader { proxy in
            ZStack {
                palette[2]
                Circle()
                    .fill(palette[1])
                    .frame(width: proxy.size.width * 0.62)
                    .offset(x: -proxy.size.width * 0.18, y: -proxy.size.height * 0.2)
                ForEach(0..<4, id: \.self) { index in
                    RoundedRectangle(cornerRadius: 3)
                        .fill(palette[0])
                        .frame(
                            width: proxy.size.width * 0.12,
                            height: proxy.size.height * (0.24 + Double(index) * 0.12)
                        )
                        .offset(
                            x: proxy.size.width * (0.12 + Double(index) * 0.15),
                            y: proxy.size.height * (0.28 - Double(index) * 0.06)
                        )
                }
                VStack(spacing: -3) {
                    Spacer()
                    ForEach(0..<3, id: \.self) { index in
                        Capsule()
                            .fill(index.isMultiple(of: 2) ? LRTheme.warmPaper : LRTheme.asphalt)
                            .frame(height: max(4, proxy.size.height * 0.055))
                            .rotationEffect(.degrees(index.isMultiple(of: 2) ? 4 : -3))
                    }
                }
                .offset(y: proxy.size.height * 0.08)
                Text(monogram)
                    .font(.system(size: max(13, proxy.size.width * 0.12), weight: .black, design: .rounded))
                    .fontWidth(.condensed)
                    .foregroundStyle(LRTheme.warmPaper)
                    .padding(6)
                    .background(LRTheme.asphalt.opacity(0.88))
                    .clipShape(RoundedRectangle(cornerRadius: 5))
                    .padding(8)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)
            }
            .clipped()
        }
        .aspectRatio(1, contentMode: .fit)
        .clipShape(RoundedRectangle(cornerRadius: cornerRadius))
        .overlay {
            RoundedRectangle(cornerRadius: cornerRadius)
                .stroke(LRTheme.ink.opacity(0.25), lineWidth: 1)
        }
        .accessibilityHidden(true)
    }
}

struct EditorialBanner: View {
    let collection: MusicCollection
    var tone: Color = LRTheme.signalYellow

    var body: some View {
        HStack(spacing: 14) {
            Image(systemName: collection.symbol)
                .font(.system(size: 40, weight: .black))
                .frame(width: 64)
            VStack(alignment: .leading, spacing: 3) {
                Text(collection.title.uppercased())
                    .font(.system(.title2, design: .rounded, weight: .black))
                    .fontWidth(.condensed)
                    .lineLimit(2)
                Text(collection.subtitle.uppercased())
                    .font(.caption.bold())
            }
            Spacer(minLength: 4)
            Image(systemName: "arrow.right.circle.fill")
                .font(.title)
        }
        .foregroundStyle(tone == LRTheme.roadGreen ? LRTheme.warmPaper : LRTheme.ink)
        .padding(14)
        .frame(maxWidth: .infinity, minHeight: 102, alignment: .leading)
        .background(tone)
        .clipShape(RoundedRectangle(cornerRadius: LRTheme.cardRadius))
        .accessibilityElement(children: .combine)
    }
}

struct TrackRow: View {
    @EnvironmentObject private var store: AppStore
    let track: Track
    var index = 0
    var inverse = false

    var body: some View {
        Button {
            store.openPlayer(for: track)
        } label: {
            HStack(spacing: 12) {
                AbstractArtwork(monogram: track.monogram, variant: index)
                    .frame(width: 56, height: 56)
                VStack(alignment: .leading, spacing: 3) {
                    Text(track.title)
                        .font(.body.bold())
                        .foregroundStyle(inverse ? LRTheme.warmPaper : LRTheme.ink)
                        .lineLimit(1)
                    Text(track.artistName)
                        .font(.subheadline)
                        .foregroundStyle(inverse ? LRTheme.concrete : .secondary)
                        .lineLimit(1)
                    if track.verification != .approved {
                        Label("External handoff", systemImage: "arrow.up.right.square")
                            .font(.caption.bold())
                            .foregroundStyle(inverse ? LRTheme.signalYellow : LRTheme.informationBlue)
                    }
                }
                Spacer()
                Image(systemName: "play.circle.fill")
                    .font(.title2)
                    .foregroundStyle(inverse ? LRTheme.signalYellow : LRTheme.asphalt)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint("Opens the track details and playback options")
    }
}

struct MiniPlayer: View {
    @EnvironmentObject private var store: AppStore

    var body: some View {
        if let track = store.currentTrack, store.playerIsActive {
            HStack(spacing: 10) {
                Button {
                    store.isPlayerPresented = true
                } label: {
                    HStack(spacing: 10) {
                    AbstractArtwork(monogram: track.monogram, variant: 2, cornerRadius: 4)
                        .frame(width: 44, height: 44)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(track.title)
                            .font(.subheadline.bold())
                            .lineLimit(1)
                        Text(store.playbackStatus.statusLabel)
                            .font(.caption)
                            .lineLimit(1)
                    }
                    Spacer()
                    }
                }
                .buttonStyle(.plain)
                Button {
                    store.togglePlayback()
                } label: {
                    Image(systemName: store.playbackStatus == .demoPlaying ? "pause.fill" : "play.fill")
                        .font(.title3.bold())
                        .frame(width: 44, height: 44)
                }
                .disabled(store.playbackStatus == .caregiverPreviewRequired)
                .accessibilityLabel(store.playbackStatus == .demoPlaying ? "Pause debug preview" : "Play debug preview")
            }
            .foregroundStyle(LRTheme.warmPaper)
            .padding(.horizontal, 10)
            .frame(height: 64)
            .background(LRTheme.carbon)
            .overlay(alignment: .top) {
                Rectangle().fill(LRTheme.signalYellow).frame(height: 2)
            }
            .accessibilityElement(children: .contain)
        }
    }
}

struct PrimarySignButton: View {
    let title: String
    let systemImage: String
    var inverse = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Label(title, systemImage: systemImage)
                .font(.headline.bold())
                .frame(maxWidth: .infinity, minHeight: 48)
                .foregroundStyle(LRTheme.ink)
                .background(LRTheme.signalYellow)
                .clipShape(RoundedRectangle(cornerRadius: 10))
                .overlay {
                    RoundedRectangle(cornerRadius: 10).stroke(LRTheme.ink, lineWidth: inverse ? 0 : 2)
                }
        }
        .buttonStyle(.plain)
    }
}

struct EraSign: View {
    let decade: String
    let title: String
    let symbol: String

    var body: some View {
        VStack(spacing: 10) {
            ZStack {
                RoundedRectangle(cornerRadius: 8)
                    .fill(LRTheme.signalYellow)
                    .overlay { RoundedRectangle(cornerRadius: 8).stroke(LRTheme.ink, lineWidth: 2) }
                    .rotationEffect(.degrees(45))
                    .frame(width: 72, height: 72)
                Image(systemName: symbol)
                    .font(.title2.bold())
            }
            Text(decade)
                .font(.headline.bold())
            Text(title)
                .font(.caption.bold())
                .multilineTextAlignment(.center)
        }
        .foregroundStyle(LRTheme.ink)
        .frame(maxWidth: .infinity, minHeight: 132)
        .accessibilityElement(children: .combine)
    }
}
