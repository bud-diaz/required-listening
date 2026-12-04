import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

enum LRTheme {
    static let signalYellow = Color(hex: 0xFFD000)
    static let yellowPressed = Color(hex: 0xE9B900)
    static let asphalt = Color(hex: 0x141310)
    static let deepBlack = Color(hex: 0x0B0B09)
    static let carbon = Color(hex: 0x262420)

    // Adaptive — the "paper" chrome used by ordinary forms/cards/lesson/onboarding screens.
    // First-pass dark values; flagged for an on-device visual QA pass.
    static let warmPaper = Color(light: 0xF7EED5, dark: 0x1C1A16)
    static let activityPaper = Color(light: 0xFAF2E3, dark: 0x262420)
    static let ink = Color(light: 0x0B0B09, dark: 0xF7EED5)
    static let secondaryInk = Color(light: 0x534B40, dark: 0xC8C1AF)
    static let divider = Color(light: 0xCFC4AA, dark: 0x4B4740)
    static let progressTrack = Color(light: 0xD1C6AA, dark: 0x655F53)
    static let selectedTint = Color(light: 0xFFEBAD, dark: 0x4A3F1A)
    static let warningInk = Color(light: 0x71370D, dark: 0xE08A52)
    static let successInk = Color(light: 0x245D40, dark: 0x5FC79A)
    static let errorInk = Color(light: 0x9A2926, dark: 0xE57871)

    // Always dark, by design — the music-player "shell" (Home's content well, Now Playing,
    // Artist/Collection, the tab bar, record-sleeve artwork) stays this dark palette in both
    // system appearances, matching the original showcase design rather than following the
    // system setting.
    static let lightInk = Color(hex: 0xFFF5DD)
    static let inverseMuted = Color(hex: 0xC8C1AF)
    static let darkDivider = Color(hex: 0x4B4740)
    static let darkProgressTrack = Color(hex: 0x655F53)

    // Artwork-only inks.
    static let burntOrange = Color(hex: 0xE95C24)
    static let amber = Color(hex: 0xF3A12C)
    static let ochre = Color(hex: 0xC58D36)
    static let plum = Color(hex: 0x613D64)
    static let dustyPink = Color(hex: 0xC6878E)
    static let dustyBlue = Color(hex: 0x6E9DB7)
    static let sleeveCream = Color(hex: 0xE9D5AD)
    static let sleeveBlack = Color(hex: 0x171512)

    static let mainGutter: CGFloat = 20
    static let denseGutter: CGFloat = 14
    static let sectionSpacing: CGFloat = 20
    static let cardRadius: CGFloat = 11
    static let paperRadius: CGFloat = 14
    static let minimumTarget: CGFloat = 44
}

extension Color {
    init(hex: UInt, alpha: Double = 1) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: alpha
        )
    }

    /// Picks `light`/`dark` based on the active trait collection, for colors that should follow
    /// the system appearance (unlike the fixed `init(hex:)` above).
    init(light: UInt, dark: UInt, alpha: Double = 1) {
        #if canImport(UIKit)
        self.init(UIColor { traits in
            UIColor(Color(hex: traits.userInterfaceStyle == .dark ? dark : light, alpha: alpha))
        })
        #else
        self.init(hex: light, alpha: alpha)
        #endif
    }
}

private struct LRDisplayModifier: ViewModifier {
    @ScaledMetric private var scaledSize: CGFloat
    let color: Color
    let tracking: CGFloat

    init(size: CGFloat, relativeTo textStyle: Font.TextStyle, color: Color, tracking: CGFloat) {
        _scaledSize = ScaledMetric(wrappedValue: size, relativeTo: textStyle)
        self.color = color
        self.tracking = tracking
    }

    func body(content: Content) -> some View {
        content
            .font(.system(size: scaledSize, weight: .black))
            .fontWidth(.condensed)
            .tracking(tracking)
            .foregroundStyle(color)
    }
}

extension View {
    func lrDisplay(
        size: CGFloat,
        relativeTo textStyle: Font.TextStyle = .title,
        color: Color = LRTheme.ink,
        tracking: CGFloat = -0.4
    ) -> some View {
        modifier(LRDisplayModifier(size: size, relativeTo: textStyle, color: color, tracking: tracking))
    }

    func lrScreenTitle(color: Color = LRTheme.ink) -> some View {
        lrDisplay(size: 36, relativeTo: .largeTitle, color: color, tracking: -0.5)
    }

    func lrSectionTitle(color: Color = LRTheme.ink) -> some View {
        lrDisplay(size: 19, relativeTo: .title3, color: color, tracking: 0)
    }

    func lrButtonLabel(color: Color = LRTheme.ink) -> some View {
        lrDisplay(size: 16, relativeTo: .headline, color: color, tracking: 0.1)
    }
}
