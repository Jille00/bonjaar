import SwiftUI

/// The frame of every image that people share, sized for a phone screen.
private struct ShareFrame<Content: View>: View {
    static var size: CGSize { CGSize(width: 360, height: 640) }
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 0) { content }
            .padding(.horizontal, 30)
            .padding(.top, 36)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .safeAreaInset(edge: .bottom, spacing: 0) {
                Sign(text: "Bonjaar", size: 26, width: .expanded)
                    .padding(.horizontal, 30)
                    .frame(maxWidth: .infinity, minHeight: 54, alignment: .leading)
                    .background(Color.radijs)
            }
            .foregroundStyle(Color.melk)
            .background(Color.aubergine)
            .frame(width: Self.size.width, height: Self.size.height)
    }
}

private struct ShareTitle: View {
    let text: String
    var body: some View {
        Text(text).font(.system(size: 20, weight: .semibold)).foregroundStyle(Color.kauwgom).padding(.bottom, 8)
    }
}

private struct SharePart: View {
    let title: String
    let caption: String
    let size: CGFloat
    let color: Color

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Sign(text: title, size: size, width: .condensed, maxLines: 2, available: 300).foregroundStyle(color)
            Text(caption).font(.system(size: 17, weight: .semibold))
        }
    }
}

/// Like on the website, this leaves out amounts, store and times.
struct ShareCard: View {
    let stats: WrappedStats

    var body: some View {
        ShareFrame {
            ShareTitle(text: "Mijn \(String(stats.year)) in kassabonnen")
            Sign(text: stats.persona.name, size: 76, maxLines: 2, available: 300).foregroundStyle(Color.vla)
            Spacer(minLength: 8)
            SharePart(title: "\(Format.number(stats.visits)) keer", caption: "aan de kassa gestaan", size: 58, color: .melk)
            Spacer(minLength: 8)
            if let favourite = stats.topProducts.first {
                SharePart(title: favourite.name, caption: "lag het vaakst op de band", size: 48, color: .sla)
                Spacer(minLength: 8)
            }
            SharePart(title: Format.percent(stats.savedShare), caption: "korting gepakt", size: 58, color: .mandarijn)
            Spacer(minLength: 8)
        }
    }
}

/// The image about prices. It leaves out what someone paid.
struct PriceShareCard: View {
    let report: PriceReport
    let official: OfficialPrices?

    var body: some View {
        ShareFrame {
            ShareTitle(text: "Mijn boodschappen werden")
            Sign(text: Format.movement(report.change), size: 88, maxLines: 2, available: 300).foregroundStyle(Color.vla)
            if let first = report.months.first, let last = report.months.last {
                Text("\(Format.month(first.month)) tot en met \(Format.month(last.month))")
                    .font(.system(size: 15, weight: .semibold))
                    .padding(.top, 8)
            }
            Spacer(minLength: 8)
            if let up = report.items.first, up.to > up.from {
                SharePart(title: up.name, caption: "grootste stijger, \(Format.signedPercent(up.to / up.from - 1))", size: 42, color: .mandarijn)
                Spacer(minLength: 8)
            }
            if let down = report.items.last, down.to < down.from {
                SharePart(title: down.name, caption: "grootste daler, \(Format.signedPercent(down.to / down.from - 1))", size: 42, color: .sla)
                Spacer(minLength: 8)
            }
            if let official {
                Text("Eten en drinken werd volgens het CBS \(Format.movement(official.change)), tot en met \(Format.month(official.until)).")
                    .font(.system(size: 14, weight: .semibold))
                    .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 8)
            }
        }
    }
}

@MainActor
func drawImage(_ content: some View) -> UIImage? {
    let renderer = ImageRenderer(content: content)
    renderer.scale = 3
    return renderer.uiImage
}

struct ShareSlide: View {
    let stats: WrappedStats
    @State private var image: UIImage?

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Sign(text: "Laat je bon zien", size: 46, width: .condensed)
            if let image {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFit()
                    .clipShape(.rect(cornerRadius: 6))
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .accessibilityLabel("Deelbare afbeelding: \(stats.persona.name), \(stats.visits) keer aan de kassa")
                Text("Je bedragen, winkel en tijden staan er niet op.").font(.subheadline.weight(.medium))
                ShareLink(
                    item: Image(uiImage: image),
                    preview: SharePreview("Mijn \(String(stats.year)) in kassabonnen", image: Image(uiImage: image))
                ) {
                    MainButtonLabel(title: "Deel afbeelding")
                }
            }
        }
        .padding(.vertical, 12)
        .task { image = drawImage(ShareCard(stats: stats)) }
    }
}
