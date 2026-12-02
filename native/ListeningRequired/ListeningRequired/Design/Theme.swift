import SwiftUI

enum LRTheme {
    static let signalYellow = Color(hex: 0xFFD21F)
    static let asphalt = Color(hex: 0x141414)
    static let warmPaper = Color(hex: 0xF5F1E7)
    static let carbon = Color(hex: 0x222222)
    static let roadGreen = Color(hex: 0x146B43)
    static let informationBlue = Color(hex: 0x0965A8)
    static let warningOrange = Color(hex: 0xE98A26)
    static let stopRed = Color(hex: 0xB92D32)
    static let concrete = Color(hex: 0xD8D4C9)
    static let ink = Color.black

    static let horizontalPadding: CGFloat = 16
    static let sectionSpacing: CGFloat = 24
    static let cardRadius: CGFloat = 12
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
}

extension View {
    func screenTitleStyle(inverse: Bool = false) -> some View {
        font(.system(.largeTitle, design: .rounded, weight: .black))
            .fontWidth(.condensed)
            .foregroundStyle(inverse ? LRTheme.warmPaper : LRTheme.ink)
    }

    func sectionTitleStyle(inverse: Bool = false) -> some View {
        font(.system(.title3, design: .rounded, weight: .black))
            .fontWidth(.condensed)
            .foregroundStyle(inverse ? LRTheme.warmPaper : LRTheme.ink)
    }
}
