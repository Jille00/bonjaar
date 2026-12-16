import SwiftUI

/// The image people share. Like on the website, it leaves out amounts, store and times.
struct ShareCard: View {
    static let size = CGSize(width: 360, height: 640)
    let stats: WrappedStats

    private func part(_ title: String, _ caption: String, _ size: CGFloat, _ color: Color) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Sign(text: title, size: size, width: .condensed, maxLines: 2, available: 300)
                .foregroundStyle(color)
            Text(caption).font(.system(size: 17, weight: .semibold))
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Mijn \(String(stats.year)) in kassabonnen")
                .font(.system(size: 20, weight: .semibold))
                .foregroundStyle(Color.kauwgom)
                .padding(.bottom, 8)
            Sign(text: stats.persona.name, size: 76, maxLines: 2, available: 300)
                .foregroundStyle(Color.vla)
            Spacer(minLength: 8)
            part("\(Format.number(stats.visits)) keer", "aan de kassa gestaan", 58, .melk)
            Spacer(minLength: 8)
            if let favourite = stats.topProducts.first {
                part(favourite.name, "lag het vaakst op de band", 48, .sla)
                Spacer(minLength: 8)
            }
            part(Format.percent(stats.savedShare), "korting gepakt", 58, .mandarijn)
            Spacer(minLength: 8)
        }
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
        .task {
            let renderer = ImageRenderer(content: ShareCard(stats: stats))
            renderer.scale = 3
            image = renderer.uiImage
        }
    }
}
