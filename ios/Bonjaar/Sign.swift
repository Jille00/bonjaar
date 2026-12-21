import SwiftUI

extension Color {
    static let aubergine = Color(hex: 0x35103A)
    static let vla = Color(hex: 0xFFD23F)
    static let radijs = Color(hex: 0xD61F52)
    static let sla = Color(hex: 0xBFE05A)
    static let mandarijn = Color(hex: 0xFF8A1F)
    static let spinazie = Color(hex: 0x0F5B3E)
    static let bosbes = Color(hex: 0x3B3FD8)
    static let kauwgom = Color(hex: 0xFFB3CF)
    static let melk = Color(hex: 0xFDFDFF)
    static let rubber = Color(hex: 0x201A22)

    init(hex: UInt32) {
        self.init(
            red: Double(hex >> 16 & 0xFF) / 255,
            green: Double(hex >> 8 & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255
        )
    }
}

/// Headlines set like a market price sign: heavy and tight. Words are never broken. The text
/// shrinks until the longest word fits, because Dutch has long ones. It grows a little with the
/// text size that people chose.
struct Sign: View {
    let text: String
    var size: CGFloat
    var width: UIFont.Width = .compressed
    var maxLines = 4
    var available: CGFloat = UIScreen.main.bounds.width - 48

    @ScaledMetric(relativeTo: .largeTitle) private var percentage: CGFloat = 100

    private struct Setting { var lines: [String]; var size: CGFloat }

    private func font(_ size: CGFloat) -> UIFont {
        .systemFont(ofSize: size, weight: .black, width: width)
    }

    private var setting: Setting {
        var size = size * min(max(percentage / 100, 1), 1.3)
        while true {
            let attributes = [NSAttributedString.Key.font: font(size)]
            let fits = { (line: String) in (line as NSString).size(withAttributes: attributes).width <= available }
            var lines: [String] = []
            for word in text.split(separator: " ").map(String.init) {
                if let last = lines.last, fits("\(last) \(word)") {
                    lines[lines.count - 1] = "\(last) \(word)"
                } else {
                    lines.append(word)
                }
            }
            if size <= 20 || (lines.count <= maxLines && lines.allSatisfy(fits)) {
                return Setting(lines: lines, size: size)
            }
            size -= 2
        }
    }

    var body: some View {
        let setting = setting
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(setting.lines.enumerated()), id: \.offset) { _, line in
                Text(line)
                    .font(Font(font(setting.size)))
                    .fixedSize()
                    .frame(height: setting.size * 0.9)
            }
        }
        .accessibilityElement()
        .accessibilityLabel(text)
        .accessibilityAddTraits(.isHeader)
    }
}

struct Note: View {
    let text: String
    init(_ text: String) { self.text = text }
    var body: some View {
        Text(text).font(.title3.weight(.medium)).fixedSize(horizontal: false, vertical: true)
    }
}

struct MainButtonLabel: View {
    let title: String
    @Environment(\.isEnabled) private var isEnabled
    var body: some View {
        Text(title)
            .font(.title3.bold())
            .frame(maxWidth: .infinity)
            .padding(.vertical, 18)
            .background(Color.aubergine, in: .capsule)
            .foregroundStyle(Color.melk)
            .opacity(isEnabled ? 1 : 0.45)
    }
}
