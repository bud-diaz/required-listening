import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct BrandMark: View {
    var compact = false
    // Both call sites sit on the fixed-yellow masthead/header chrome, so this stays a fixed dark
    // color rather than the adaptive `ink` — light text on bright yellow reads poorly in dark mode.
    var color = LRTheme.deepBlack

    var body: some View {
        Text("LISTENING\nREQUIRED")
            .lrDisplay(
                size: compact ? 18 : 26,
                relativeTo: compact ? .headline : .title,
                color: color,
                tracking: compact ? -0.3 : -0.7
            )
            .lineSpacing(compact ? -5 : -8)
            .fixedSize(horizontal: true, vertical: true)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Listening Required")
    }
}

struct LRMasthead: View {
    let descriptor: String
    var title: String?
    var actionLabel: String?
    var actionSystemImage = "person.crop.circle"
    var action: (() -> Void)?

    var body: some View {
        VStack(alignment: .leading, spacing: title == nil ? 0 : 10) {
            HStack(alignment: .center, spacing: 12) {
                BrandMark()
                Spacer(minLength: 8)
                HStack(spacing: 8) {
                    Text("//")
                        .font(.system(size: 24, weight: .black))
                    Text(descriptor.uppercased())
                        .font(.system(size: 10, weight: .black))
                        .fontWidth(.condensed)
                        .lineSpacing(-1)
                        .fixedSize(horizontal: true, vertical: true)
                    if let actionLabel, let action {
                        Button(action: action) {
                            Image(systemName: actionSystemImage)
                                .font(.system(size: 18, weight: .bold))
                                .frame(width: LRTheme.minimumTarget, height: LRTheme.minimumTarget)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(actionLabel)
                    }
                }
            }
            if let title {
                Text(title.uppercased())
                    .lrScreenTitle()
                    .accessibilityAddTraits(.isHeader)
            }
        }
        .padding(.horizontal, LRTheme.mainGutter)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(LRTheme.signalYellow)
        .foregroundStyle(LRTheme.deepBlack)
    }
}

struct LRDetailHeader: View {
    let backLabel: String
    let onBack: () -> Void

    var body: some View {
        HStack(spacing: 8) {
            Button(action: onBack) {
                Label(backLabel, systemImage: "chevron.left")
                    .font(.subheadline.bold())
                    .frame(minHeight: LRTheme.minimumTarget)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            Spacer()
            BrandMark(compact: true)
        }
        .padding(.horizontal, LRTheme.denseGutter)
        .frame(maxWidth: .infinity, minHeight: 48)
        .background(LRTheme.signalYellow)
        .foregroundStyle(LRTheme.deepBlack)
    }
}

/// A tappable row of stage labels with the current one highlighted, letting the user jump to any
/// stage directly — e.g. Briefing/Listen/Notice/Talk/Crate within a lesson. Mirrors Expo's
/// `StageTabs` (`src/components/LessonFlow.tsx`).
struct LRStageBanner<Step: CaseIterable & Hashable>: View {
    let current: Step
    let label: (Step) -> String
    let onSelect: (Step) -> Void

    var body: some View {
        HStack(spacing: 6) {
            ForEach(Array(Step.allCases), id: \.self) { step in
                Button {
                    onSelect(step)
                } label: {
                    Text(label(step).uppercased())
                        .font(.caption2.bold())
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                        .padding(.vertical, 8)
                        .frame(maxWidth: .infinity, minHeight: LRTheme.minimumTarget)
                        .background(step == current ? LRTheme.signalYellow : LRTheme.divider.opacity(0.4))
                        .foregroundStyle(step == current ? LRTheme.deepBlack : LRTheme.secondaryInk)
                        .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(step == current ? [.isSelected] : [])
            }
        }
        .padding(.horizontal, LRTheme.denseGutter)
        .padding(.top, 10)
    }
}

struct SectionHeading: View {
    let title: String
    var action: String?
    var onAction: (() -> Void)?
    var color = LRTheme.ink

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            Text(title.uppercased())
                .lrSectionTitle(color: color)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 4)
            if let action, let onAction {
                Button(action, action: onAction)
                    .font(.subheadline.bold())
                    .foregroundStyle(color)
                    .frame(minHeight: LRTheme.minimumTarget)
            }
        }
    }
}

struct LRPressedButtonStyle: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .opacity(configuration.isPressed ? 0.82 : 1)
            .scaleEffect(configuration.isPressed && !reduceMotion ? 0.985 : 1)
            .animation(reduceMotion ? nil : .easeOut(duration: 0.1), value: configuration.isPressed)
    }
}

enum LRPillStyle {
    case primary
    case light
    case outline
    case dark
}

struct LRPillButton: View {
    let title: String
    var systemImage: String?
    var style: LRPillStyle = .primary
    var enabled = true
    let action: () -> Void

    private var foreground: Color {
        switch style {
        case .primary: LRTheme.deepBlack
        case .dark: LRTheme.lightInk
        case .light, .outline: LRTheme.ink
        }
    }

    private var background: Color {
        switch style {
        case .primary: LRTheme.signalYellow
        case .light: LRTheme.activityPaper
        case .outline: .clear
        case .dark: LRTheme.carbon
        }
    }

    var body: some View {
        Button(action: action) {
            Group {
                if let systemImage {
                    Label(title.uppercased(), systemImage: systemImage)
                } else {
                    Text(title.uppercased())
                }
            }
            .lrButtonLabel(color: foreground)
            .frame(maxWidth: .infinity, minHeight: 52)
            .padding(.horizontal, 16)
            .background(background)
            .clipShape(Capsule())
            .overlay {
                if style == .outline {
                    Capsule().stroke(LRTheme.ink, lineWidth: 1.25)
                }
            }
        }
        .buttonStyle(LRPressedButtonStyle())
        .disabled(!enabled)
        .opacity(enabled ? 1 : 0.45)
    }
}

/// Same label styling as `LRPillButton`, but wraps a `NavigationLink(destination:)` instead of a
/// `Button(action:)` — used where the CTA pushes a new screen rather than running a closure.
struct LRPillNavigationLink<Destination: View>: View {
    let title: String
    var systemImage: String?
    var style: LRPillStyle = .primary
    var enabled = true
    @ViewBuilder let destination: () -> Destination

    private var foreground: Color {
        switch style {
        case .primary: LRTheme.deepBlack
        case .dark: LRTheme.lightInk
        case .light, .outline: LRTheme.ink
        }
    }

    private var background: Color {
        switch style {
        case .primary: LRTheme.signalYellow
        case .light: LRTheme.activityPaper
        case .outline: .clear
        case .dark: LRTheme.carbon
        }
    }

    var body: some View {
        NavigationLink {
            destination()
        } label: {
            Group {
                if let systemImage {
                    Label(title.uppercased(), systemImage: systemImage)
                } else {
                    Text(title.uppercased())
                }
            }
            .lrButtonLabel(color: foreground)
            .frame(maxWidth: .infinity, minHeight: 52)
            .padding(.horizontal, 16)
            .background(background)
            .clipShape(Capsule())
            .overlay {
                if style == .outline {
                    Capsule().stroke(LRTheme.ink, lineWidth: 1.25)
                }
            }
        }
        .disabled(!enabled)
        .opacity(enabled ? 1 : 0.45)
    }
}

struct FilterChip: View {
    let label: String
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(label)
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(LRTheme.ink)
                .padding(.horizontal, 14)
                .frame(minHeight: LRTheme.minimumTarget)
                .background {
                    Capsule()
                        .fill(selected ? LRTheme.signalYellow : Color.clear)
                        .padding(.vertical, 5)
                }
                .overlay {
                    if !selected {
                        Capsule()
                            .stroke(LRTheme.secondaryInk.opacity(0.75), lineWidth: 1)
                            .padding(.vertical, 5)
                    }
                }
        }
        .buttonStyle(.plain)
        .accessibilityValue(selected ? "Selected" : "Not selected")
    }
}

/// Wraps content (e.g. a row of `FilterChip`s) onto as many rows as needed, mirroring CSS's
/// `flexWrap: 'wrap'` — used where a fixed-column grid would clip or waste space.
struct FlowLayout: Layout {
    var spacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, rowHeight: CGFloat = 0
        for subview in subviews {
            let size = subview.sizeThatFits(.unspecified)
            if x + size.width > width, x > 0 {
                x = 0
                y += rowHeight + spacing
                rowHeight = 0
            }
            x += size.width + spacing
            rowHeight = max(rowHeight, size.height)
        }
        return CGSize(width: width == .infinity ? x : width, height: y + rowHeight)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX, y = bounds.minY, rowHeight: CGFloat = 0
        for subview in subviews {
            let size = subview.sizeThatFits(.unspecified)
            if x + size.width > bounds.maxX, x > bounds.minX {
                x = bounds.minX
                y += rowHeight + spacing
                rowHeight = 0
            }
            subview.place(at: CGPoint(x: x, y: y), proposal: .unspecified)
            x += size.width + spacing
            rowHeight = max(rowHeight, size.height)
        }
    }
}

enum SleeveMotif: Int, CaseIterable {
    case city
    case soul
    case flow
    case golden
    case southern
    case blueWave
}

enum SleeveArtworkMode {
    case square
    case wideHero
    case banner
    case thumbnail
    case recordSleeve

    var aspectRatio: CGFloat {
        switch self {
        case .square, .thumbnail, .recordSleeve: 1
        case .wideHero: 1.55
        case .banner: 2.35
        }
    }

    var cornerRadius: CGFloat {
        switch self {
        case .thumbnail: 7
        case .banner: 0
        default: 9
        }
    }
}

struct SleeveArtwork: View {
    let identity: String
    var motif: SleeveMotif?
    var mode: SleeveArtworkMode = .square

    private var resolvedMotif: SleeveMotif {
        if let motif { return motif }
        let lower = identity.localizedLowercase
        if lower.contains("al-green") || lower.contains("roots-and-branches") { return .soul }
        if lower.contains("tired-of-being-alone") { return .flow }
        if lower.contains("chicago") { return .city }
        if lower.contains("chief-keef") { return .southern }
        if lower.contains("parent-kid") { return .blueWave }
        return SleeveMotif.allCases[Int(stableSeed % UInt64(SleeveMotif.allCases.count))]
    }

    private var stableSeed: UInt64 {
        identity.utf8.reduce(UInt64(14_695_981_039_346_656_037)) { value, byte in
            (value ^ UInt64(byte)) &* 1_099_511_628_211
        }
    }

    var body: some View {
        Canvas(opaque: true, rendersAsynchronously: true) { context, size in
            let bounds = CGRect(origin: .zero, size: size)
            context.fill(Path(bounds), with: .color(baseColor))
            switch resolvedMotif {
            case .city: drawCity(context: &context, size: size)
            case .soul: drawSoul(context: &context, size: size)
            case .flow: drawFlow(context: &context, size: size)
            case .golden: drawGolden(context: &context, size: size)
            case .southern: drawSouthern(context: &context, size: size)
            case .blueWave: drawBlueWave(context: &context, size: size)
            }
            drawTexture(context: &context, size: size)
        }
        .aspectRatio(mode.aspectRatio, contentMode: .fill)
        .clipShape(RoundedRectangle(cornerRadius: mode.cornerRadius, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: mode.cornerRadius, style: .continuous)
                .stroke(LRTheme.sleeveCream.opacity(0.22), lineWidth: 0.75)
        }
        .accessibilityHidden(true)
    }

    private var baseColor: Color {
        switch resolvedMotif {
        case .city, .golden, .southern: LRTheme.sleeveBlack
        case .soul, .flow: LRTheme.sleeveCream
        case .blueWave: LRTheme.carbon
        }
    }

    private func drawCity(context: inout GraphicsContext, size: CGSize) {
        let center = CGPoint(x: size.width * 0.82, y: size.height * 0.12)
        for (index, color) in [LRTheme.burntOrange, LRTheme.sleeveCream, LRTheme.amber].enumerated() {
            let diameter = size.width * (0.72 - CGFloat(index) * 0.18)
            let rect = CGRect(x: center.x - diameter / 2, y: center.y - diameter / 2, width: diameter, height: diameter)
            context.stroke(Path(ellipseIn: rect), with: .color(color), lineWidth: max(8, size.width * 0.085))
        }
        let buildings: [(CGFloat, CGFloat, CGFloat)] = [(0.55, 0.24, 0.34), (0.68, 0.18, 0.46), (0.79, 0.27, 0.29), (0.9, 0.17, 0.53)]
        for (x, width, height) in buildings {
            let rect = CGRect(x: size.width * x, y: size.height * (1 - height), width: size.width * width, height: size.height * height)
            context.fill(Path(rect), with: .color(LRTheme.deepBlack))
            for window in 0..<3 {
                let windowRect = CGRect(x: rect.minX + 7 + CGFloat(window % 2) * 12, y: rect.minY + 9 + CGFloat(window) * 15, width: 5, height: 7)
                context.fill(Path(windowRect), with: .color(LRTheme.ochre))
            }
        }
        let vinyl = CGRect(x: size.width * 0.58, y: size.height * 0.62, width: size.width * 0.52, height: size.width * 0.52)
        context.fill(Path(ellipseIn: vinyl), with: .color(LRTheme.deepBlack))
        context.fill(Path(ellipseIn: vinyl.insetBy(dx: vinyl.width * 0.37, dy: vinyl.height * 0.37)), with: .color(LRTheme.burntOrange))
    }

    private func drawSoul(context: inout GraphicsContext, size: CGSize) {
        let colors = [LRTheme.plum, LRTheme.burntOrange, LRTheme.ochre, LRTheme.sleeveCream]
        for (index, color) in colors.enumerated() {
            let diameter = size.width * (1.65 - CGFloat(index) * 0.28)
            let rect = CGRect(x: -diameter * 0.48, y: size.height * 0.12 - diameter * 0.5, width: diameter, height: diameter)
            context.stroke(Path(ellipseIn: rect), with: .color(color), lineWidth: max(18, size.width * 0.14))
        }
        var profile = Path()
        profile.move(to: CGPoint(x: size.width * 0.72, y: size.height * 0.15))
        profile.addCurve(to: CGPoint(x: size.width * 0.92, y: size.height * 0.34), control1: CGPoint(x: size.width * 0.85, y: size.height * 0.08), control2: CGPoint(x: size.width * 0.84, y: size.height * 0.26))
        profile.addCurve(to: CGPoint(x: size.width * 0.78, y: size.height * 0.56), control1: CGPoint(x: size.width * 1.02, y: size.height * 0.43), control2: CGPoint(x: size.width * 0.84, y: size.height * 0.46))
        profile.addLine(to: CGPoint(x: size.width, y: size.height))
        profile.addLine(to: CGPoint(x: size.width * 0.48, y: size.height))
        profile.closeSubpath()
        context.fill(profile, with: .color(LRTheme.sleeveBlack))
        let earring = CGRect(x: size.width * 0.72, y: size.height * 0.47, width: size.width * 0.17, height: size.width * 0.17)
        context.stroke(Path(ellipseIn: earring), with: .color(LRTheme.sleeveCream), lineWidth: 2)
    }

    private func drawFlow(context: inout GraphicsContext, size: CGSize) {
        let colors = [LRTheme.plum, LRTheme.burntOrange, LRTheme.dustyPink, LRTheme.amber, LRTheme.sleeveCream]
        for (index, color) in colors.enumerated() {
            var path = Path()
            let shift = CGFloat(index) * size.height * 0.13
            path.move(to: CGPoint(x: -size.width * 0.15, y: size.height * 0.08 + shift))
            path.addCurve(
                to: CGPoint(x: size.width * 1.15, y: size.height * 0.38 + shift),
                control1: CGPoint(x: size.width * 0.28, y: size.height * 0.72 + shift),
                control2: CGPoint(x: size.width * 0.62, y: -size.height * 0.28 + shift)
            )
            context.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: max(22, size.height * 0.18), lineCap: .round))
        }
    }

    private func drawGolden(context: inout GraphicsContext, size: CGSize) {
        let body = CGRect(x: size.width * 0.12, y: size.height * 0.42, width: size.width * 0.76, height: size.height * 0.42)
        context.fill(Path(roundedRect: body, cornerRadius: size.width * 0.04), with: .color(LRTheme.ochre))
        let deck = CGRect(x: size.width * 0.39, y: size.height * 0.51, width: size.width * 0.22, height: size.height * 0.22)
        context.fill(Path(roundedRect: deck, cornerRadius: 4), with: .color(LRTheme.deepBlack))
        for x in [0.24, 0.76] as [CGFloat] {
            let speaker = CGRect(x: size.width * x - size.width * 0.12, y: size.height * 0.5, width: size.width * 0.24, height: size.width * 0.24)
            context.fill(Path(ellipseIn: speaker), with: .color(LRTheme.deepBlack))
            context.stroke(Path(ellipseIn: speaker.insetBy(dx: 6, dy: 6)), with: .color(LRTheme.amber), lineWidth: 2)
        }
        var handle = Path()
        handle.move(to: CGPoint(x: size.width * 0.31, y: size.height * 0.42))
        handle.addLine(to: CGPoint(x: size.width * 0.37, y: size.height * 0.25))
        handle.addLine(to: CGPoint(x: size.width * 0.67, y: size.height * 0.25))
        handle.addLine(to: CGPoint(x: size.width * 0.72, y: size.height * 0.42))
        context.stroke(handle, with: .color(LRTheme.ochre), lineWidth: 5)
    }

    private func drawSouthern(context: inout GraphicsContext, size: CGSize) {
        var wedge = Path()
        wedge.move(to: CGPoint(x: 0, y: size.height))
        wedge.addLine(to: CGPoint(x: size.width * 0.72, y: 0))
        wedge.addLine(to: CGPoint(x: size.width, y: 0))
        wedge.addLine(to: CGPoint(x: size.width * 0.32, y: size.height))
        wedge.closeSubpath()
        context.fill(wedge, with: .color(LRTheme.plum))
        var crown = Path()
        crown.move(to: CGPoint(x: size.width * 0.56, y: size.height * 0.62))
        crown.addLine(to: CGPoint(x: size.width * 0.64, y: size.height * 0.4))
        crown.addLine(to: CGPoint(x: size.width * 0.72, y: size.height * 0.57))
        crown.addLine(to: CGPoint(x: size.width * 0.82, y: size.height * 0.36))
        crown.addLine(to: CGPoint(x: size.width * 0.88, y: size.height * 0.68))
        crown.closeSubpath()
        context.stroke(crown, with: .color(LRTheme.amber), style: StrokeStyle(lineWidth: 5, lineJoin: .round))
    }

    private func drawBlueWave(context: inout GraphicsContext, size: CGSize) {
        let colors = [LRTheme.dustyBlue, LRTheme.sleeveCream, LRTheme.ochre]
        for (index, color) in colors.enumerated() {
            var path = Path()
            let base = size.height * (0.58 + CGFloat(index) * 0.13)
            path.move(to: CGPoint(x: 0, y: base))
            path.addCurve(to: CGPoint(x: size.width, y: base - size.height * 0.12), control1: CGPoint(x: size.width * 0.3, y: base - size.height * 0.22), control2: CGPoint(x: size.width * 0.7, y: base + size.height * 0.12))
            path.addLine(to: CGPoint(x: size.width, y: size.height))
            path.addLine(to: CGPoint(x: 0, y: size.height))
            path.closeSubpath()
            context.fill(path, with: .color(color))
        }
    }

    private func drawTexture(context: inout GraphicsContext, size: CGSize) {
        var state = stableSeed
        func next() -> CGFloat {
            state = state &* 6_364_136_223_846_793_005 &+ 1
            return CGFloat(state % 10_000) / 10_000
        }
        for _ in 0..<64 {
            let diameter = 0.6 + next() * 1.6
            let dot = CGRect(x: next() * size.width, y: next() * size.height, width: diameter, height: diameter)
            context.fill(Path(ellipseIn: dot), with: .color(LRTheme.deepBlack.opacity(0.07)))
        }
    }
}

struct RecordSleeveHero: View {
    let identity: String
    var motif: SleeveMotif?

    var body: some View {
        GeometryReader { proxy in
            let width = proxy.size.width
            let diskSize = min(width * 0.64, proxy.size.height * 0.92)
            let sleeveSize = min(width * 0.65, proxy.size.height * 0.92)
            ZStack(alignment: .leading) {
                ZStack {
                    Circle().fill(LRTheme.deepBlack)
                    ForEach(1..<9, id: \.self) { index in
                        Circle()
                            .stroke(LRTheme.darkDivider.opacity(0.55), lineWidth: 0.65)
                            .padding(CGFloat(index) * diskSize * 0.035)
                    }
                    Circle()
                        .fill(LRTheme.signalYellow)
                        .frame(width: diskSize * 0.22, height: diskSize * 0.22)
                    Circle()
                        .fill(LRTheme.deepBlack)
                        .frame(width: 6, height: 6)
                }
                .frame(width: diskSize, height: diskSize)
                .offset(x: width - diskSize)
                .accessibilityHidden(true)

                SleeveArtwork(identity: identity, motif: motif, mode: .recordSleeve)
                    .frame(width: sleeveSize, height: sleeveSize)
                    .shadow(color: .black.opacity(0.28), radius: 8, x: 4, y: 5)
            }
        }
        .aspectRatio(1.38, contentMode: .fit)
    }
}

struct FeaturedSessionCard: View {
    let track: Track
    let action: () -> Void

    var body: some View {
        ZStack(alignment: .leading) {
            SleeveArtwork(identity: track.id, motif: .city, mode: .wideHero)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            LinearGradient(
                colors: [LRTheme.asphalt.opacity(0.98), LRTheme.asphalt.opacity(0.82), .clear],
                startPoint: .leading,
                endPoint: .trailing
            )
            VStack(alignment: .leading, spacing: 10) {
                Text("FEATURED TRACK")
                    .font(.system(size: 12, weight: .black))
                    .fontWidth(.condensed)
                Text(track.title.uppercased())
                    .lrDisplay(size: 39, relativeTo: .largeTitle, color: LRTheme.lightInk, tracking: -0.7)
                    .lineSpacing(-7)
                    .lineLimit(3)
                    .minimumScaleFactor(0.6)
                    .frame(maxWidth: 230, alignment: .leading)
                Text(track.artistName)
                    .font(.system(size: 15, weight: .semibold))
                Button(action: action) {
                    HStack(spacing: 8) {
                        Text("START LISTENING")
                        Image(systemName: "arrow.right")
                    }
                    .lrButtonLabel()
                    .padding(.horizontal, 17)
                    .frame(minHeight: 46)
                    .background(LRTheme.signalYellow)
                    .clipShape(Capsule())
                }
                .buttonStyle(LRPressedButtonStyle())
            }
            .foregroundStyle(LRTheme.lightInk)
            .padding(20)
        }
        .frame(maxWidth: .infinity, minHeight: 310)
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        .accessibilityElement(children: .contain)
    }
}

struct EditorialCollectionCard: View {
    let collection: MusicCollection
    var motif: SleeveMotif?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ZStack(alignment: .topLeading) {
                SleeveArtwork(identity: collection.id, motif: motif, mode: .wideHero)
                LinearGradient(colors: [LRTheme.asphalt.opacity(0.84), .clear], startPoint: .topLeading, endPoint: .bottomTrailing)
                Text(collection.title.uppercased())
                    .lrDisplay(size: 24, relativeTo: .title2, color: LRTheme.lightInk, tracking: -0.3)
                    .lineSpacing(-5)
                    .lineLimit(3)
                    .padding(10)
            }
            .aspectRatio(1.22, contentMode: .fit)
            Text(collection.subtitle)
                .font(.system(size: 13))
                .foregroundStyle(LRTheme.secondaryInk)
                .lineLimit(3)
            Label("\(collection.trackIDs.count) tracks", systemImage: "record.circle")
                .font(.caption.bold())
                .foregroundStyle(LRTheme.ink)
        }
        .accessibilityElement(children: .combine)
    }
}

/// Browse's "Packs" carousel card. Metadata-only — no navigation destination in this lightweight
/// pass (there's no ported lesson/track content behind a pack yet); only the install pill is
/// interactive.
/// Browse's "Packs" carousel card — purely informational; tapping it (wired by the caller via
/// `NavigationLink`) opens `PackDetailView` where units are browsed/installed individually.
struct LessonPackCard: View {
    let pack: LessonPack
    let installedCount: Int

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(pack.title.uppercased())
                .lrDisplay(size: 20, relativeTo: .title3, color: LRTheme.ink, tracking: -0.3)
                .lineLimit(2)
            Text(pack.theme)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(LRTheme.secondaryInk)
            Text(pack.summary)
                .font(.system(size: 12))
                .foregroundStyle(LRTheme.secondaryInk)
                .lineLimit(3)
            Label("\(pack.publisher) · \(pack.unitCount) units", systemImage: "square.stack.3d.up.fill")
                .font(.caption.bold())
                .foregroundStyle(LRTheme.ink)
            Text(installedCount > 0 ? "\(installedCount) of \(pack.unitCount) installed" : "Tap to browse units")
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(installedCount > 0 ? LRTheme.ink : LRTheme.secondaryInk)
                .padding(.horizontal, 10)
                .frame(minHeight: 30)
                .background(installedCount > 0 ? LRTheme.signalYellow : Color.clear)
                .clipShape(Capsule())
                .overlay {
                    if installedCount == 0 {
                        Capsule().stroke(LRTheme.divider, lineWidth: 1)
                    }
                }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(LRTheme.activityPaper)
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay { RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(LRTheme.divider, lineWidth: 1) }
        .accessibilityElement(children: .combine)
    }
}

struct CatalogRow: View {
    let identity: String
    let title: String
    let subtitle: String
    var status: String?
    var motif: SleeveMotif?
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                SleeveArtwork(identity: identity, motif: motif, mode: .thumbnail)
                    .frame(width: 58, height: 58)
                VStack(alignment: .leading, spacing: 3) {
                    Text(title)
                        .font(.system(size: 15, weight: .bold))
                        .foregroundStyle(LRTheme.ink)
                        .multilineTextAlignment(.leading)
                    Text(subtitle)
                        .font(.system(size: 12))
                        .foregroundStyle(LRTheme.secondaryInk)
                        .multilineTextAlignment(.leading)
                    if let status {
                        Text(status)
                            .font(.caption2.bold())
                            .foregroundStyle(LRTheme.warningInk)
                    }
                }
                Spacer(minLength: 4)
                Image(systemName: "chevron.right")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(LRTheme.ink)
                    .frame(width: LRTheme.minimumTarget, height: LRTheme.minimumTarget)
            }
            .frame(maxWidth: .infinity, minHeight: 72, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
    }
}

struct TrackRow: View {
    @EnvironmentObject private var store: AppStore
    let track: Track
    var status: String?

    var body: some View {
        CatalogRow(
            identity: track.id,
            title: track.title,
            subtitle: track.artistName,
            status: status ?? (track.verification == .approved ? nil : "Playback options require review")
        ) {
            store.openPlayer(for: track)
        }
        .accessibilityHint("Opens playback options; it does not begin audio")
    }
}

struct ProgressIndicator: View {
    let completed: Int
    let total: Int
    let semanticLabel: String
    var inverse = false

    private var ratio: CGFloat {
        guard total > 0 else { return 0 }
        return min(1, max(0, CGFloat(completed) / CGFloat(total)))
    }

    var body: some View {
        GeometryReader { proxy in
            ZStack(alignment: .leading) {
                Capsule().fill(inverse ? LRTheme.darkProgressTrack : LRTheme.progressTrack)
                Capsule()
                    .fill(LRTheme.signalYellow)
                    .frame(width: proxy.size.width * ratio)
            }
        }
        .frame(height: 8)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(semanticLabel)
        .accessibilityValue("\(completed) of \(total)")
    }
}


struct ProviderWarning: View {
    let track: Track

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: "person.2.fill")
                .font(.headline)
            VStack(alignment: .leading, spacing: 3) {
                Text("CAREGIVER PREVIEW")
                    .font(.caption.bold())
                Text(track.caregiverNote ?? "Review the exact provider result before playing. Opening a service is not counted as listening.")
                    .font(.system(size: 13))
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .foregroundStyle(LRTheme.warningInk)
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(LRTheme.selectedTint)
        .clipShape(RoundedRectangle(cornerRadius: 9, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

struct MiniPlayer: View {
    @EnvironmentObject private var store: AppStore

    var body: some View {
        if let track = store.currentTrack, store.playerIsActive {
            Button {
                store.isPlayerPresented = true
            } label: {
                HStack(spacing: 10) {
                    SleeveArtwork(identity: track.id, mode: .thumbnail)
                        .frame(width: 44, height: 44)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(track.title)
                            .font(.subheadline.bold())
                            .lineLimit(1)
                        Text(store.playbackStatus.statusLabel)
                            .font(.caption)
                            .foregroundStyle(LRTheme.inverseMuted)
                            .lineLimit(1)
                    }
                    Spacer()
                    Group {
#if DEBUG
                        if store.playbackStatus.isObservablePlayback {
                            Image(systemName: store.playbackStatus == .demoPlaying ? "pause.fill" : "play.fill")
                        } else {
                            Image(systemName: "arrow.up.right")
                        }
#else
                        Image(systemName: "arrow.up.right")
#endif
                    }
                        .font(.headline.bold())
                        .frame(width: LRTheme.minimumTarget, height: LRTheme.minimumTarget)
                }
                .foregroundStyle(LRTheme.lightInk)
                .padding(.horizontal, 10)
                .frame(height: 64)
                .background(LRTheme.carbon)
                .overlay(alignment: .top) { Rectangle().fill(LRTheme.signalYellow).frame(height: 2) }
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Playback options for \(track.title), \(store.playbackStatus.statusLabel)")
        }
    }
}

struct LREmptyState: View {
    let title: String
    let explanation: String
    var actionTitle: String?
    var action: (() -> Void)?

    var body: some View {
        VStack(spacing: 12) {
            ZStack {
                Circle().fill(LRTheme.deepBlack).frame(width: 82, height: 82)
                Circle().stroke(LRTheme.darkDivider, lineWidth: 1).frame(width: 62, height: 62)
                Circle().fill(LRTheme.signalYellow).frame(width: 22, height: 22)
            }
            .accessibilityHidden(true)
            Text(title.uppercased())
                .lrSectionTitle()
                .multilineTextAlignment(.center)
            Text(explanation)
                .font(.subheadline)
                .foregroundStyle(LRTheme.secondaryInk)
                .multilineTextAlignment(.center)
            if let actionTitle, let action {
                LRPillButton(title: actionTitle, systemImage: "arrow.right", action: action)
            }
        }
        .padding(24)
        .frame(maxWidth: .infinity)
    }
}
