import SwiftUI

/// The slides of the website's components/slides.tsx, in the same order and colors.
enum Slide: String, Identifiable {
    case start, visits, moment, products, categories, spent, saved, persona, share

    var id: String { rawValue }

    static func all(for stats: WrappedStats) -> [Slide] {
        let optional: [(Slide, Bool)] = [
            (.start, true), (.visits, true), (.moment, true),
            (.products, stats.topProducts.count >= 3),
            (.categories, stats.categories.count >= 3),
            (.spent, true), (.saved, stats.saved > 0), (.persona, true), (.share, true),
        ]
        return optional.filter(\.1).map(\.0)
    }

    var label: String {
        switch self {
        case .start: "Begin"
        case .visits: "Bezoeken"
        case .moment: "Je vaste moment"
        case .products: "Meest gekocht"
        case .categories: "Je schappen"
        case .spent: "Uitgegeven"
        case .saved: "Bespaard"
        case .persona: "Jouw type"
        case .share: "Delen"
        }
    }

    var grocery: String {
        switch self {
        case .start: "jar"
        case .visits: "milk"
        case .moment: "bread"
        case .products: "carrot"
        case .categories: "can"
        case .spent: "bottle"
        case .saved: "box"
        case .persona: "cheese"
        case .share: "divider"
        }
    }

    var background: Color {
        switch self {
        case .start, .share: .vla
        case .visits: .radijs
        case .moment: .aubergine
        case .products: .sla
        case .categories: .mandarijn
        case .spent: .spinazie
        case .saved: .kauwgom
        case .persona: .bosbes
        }
    }

    var foreground: Color {
        switch self {
        case .visits, .moment, .spent, .persona: .melk
        default: .aubergine
        }
    }
}

struct SlideView: View {
    let slide: Slide
    let stats: WrappedStats
    let isExample: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            switch slide {
            case .start: start
            case .visits: visits
            case .moment: moment
            case .products: products
            case .categories: categories
            case .spent: spent
            case .saved: saved
            case .persona: persona
            case .share: ShareSlide(stats: stats)
            }
        }
        .padding(.horizontal, 24)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .contentShape(.rect)
    }

    private func times(_ count: Int) -> String { "\(Format.number(count)) keer" }

    @ViewBuilder private var start: some View {
        Sign(text: "Jouw \(String(stats.year)) in kassabonnen", size: 110)
        Note(isExample ? "Dit is een voorbeeld met verzonnen boodschappen." : "Alles ligt klaar op de band.")
        if stats.missing > 0 {
            Note(stats.missing == 1
                ? "1 bon kon niet worden geladen en telt niet mee."
                : "\(stats.missing) bonnen konden niet worden geladen en tellen niet mee.")
        }
    }

    private var visitsNote: String {
        var text = "Gemiddeld elke \(Format.decimal(stats.daysBetweenVisits)) dagen. In \(stats.busiestMonth.name) kwam je het vaakst: \(times(stats.busiestMonth.visits))."
        if let change = stats.visitsChange, change != 0 {
            text += " Je ging \(times(abs(change))) \(change > 0 ? "vaker" : "minder") dan in dezelfde periode van \(stats.year - 1)."
        }
        return text
    }

    @ViewBuilder private var visits: some View {
        Sign(text: Format.number(stats.visits), size: 170, width: .expanded, maxLines: 1)
        Sign(text: "keer stond je aan de kassa", size: 44, width: .standard)
        Note(visitsNote)
    }

    @ViewBuilder private var moment: some View {
        VStack(alignment: .leading, spacing: 0) {
            Sign(text: "\(stats.topWeekday.capitalized) is je dag,", size: 60, width: .condensed, maxLines: 1)
            Sign(text: "\(stats.topHour) uur je tijd", size: 60, width: .condensed, maxLines: 1)
        }
        HourChart(hours: stats.hours)
    }

    @ViewBuilder private var products: some View {
        Sign(text: "Dit lag het vaakst op je band", size: 54, width: .condensed, maxLines: 2)
        TopProducts(products: stats.topProducts)
        let others = stats.uniqueProducts - stats.topProducts.count
        if others > 0 { Note("En nog \(Format.number(others)) andere producten.") }
    }

    @ViewBuilder private var categories: some View {
        Sign(text: "Hier ging het meeste geld heen", size: 54, width: .condensed, maxLines: 2)
        Shelf(categories: stats.categories)
    }

    @ViewBuilder private var spent: some View {
        VStack(alignment: .leading, spacing: 6) {
            Sign(text: "Je hele jaar kostte", size: 34, width: .standard)
            Sign(text: Format.euro(stats.spent, cents: false), size: 130, width: .condensed, maxLines: 1)
        }
        ReceiptPaper(lines: [
            ("Aantal bonnen", Format.number(stats.visits)),
            ("Gemiddelde bon", Format.euro(stats.averageReceipt)),
            ("Grootste bon, \(Format.day(stats.biggestReceipt.date))", Format.euro(stats.biggestReceipt.total)),
        ])
    }

    @ViewBuilder private var saved: some View {
        VStack(alignment: .leading, spacing: 10) {
            Sign(text: Format.euro(stats.saved, cents: false), size: 130, width: .condensed, maxLines: 1)
            Sign(text: "hield je in je zak", size: 40, width: .standard)
        }
        Note("Dat is \(Format.percent(stats.savedShare)) korting op alles wat je kocht.")
    }

    @ViewBuilder private var persona: some View {
        Sign(text: stats.persona.name, size: 130)
        Note(stats.persona.reason)
    }
}

private struct HourChart: View {
    let hours: [Int]
    private let first = 7

    var body: some View {
        let shown = Array(hours[first..<23])
        let most = max(shown.max() ?? 1, 1)
        HStack(alignment: .bottom, spacing: 4) {
            ForEach(Array(shown.enumerated()), id: \.offset) { index, count in
                VStack(spacing: 6) {
                    Spacer(minLength: 0)
                    Rectangle()
                        .fill(count == most ? Color.vla : Color.kauwgom.opacity(0.45))
                        .frame(height: max(3, 200 * CGFloat(count) / CGFloat(most)))
                    Text(index % 3 == 0 ? String(first + index) : " ")
                        .font(.caption.monospacedDigit())
                        .fixedSize()
                        .frame(width: 10)
                }
            }
        }
        .frame(height: 230)
        .accessibilityElement()
        .accessibilityLabel("Aantal bezoeken per uur van de dag")
    }
}

private struct TopProducts: View {
    let products: [WrappedStats.Product]
    private let colors: [Color] = [.mandarijn, .vla, .kauwgom, .melk, .melk.opacity(0.6)]

    var body: some View {
        VStack(spacing: 8) {
            ForEach(Array(products.enumerated()), id: \.offset) { index, product in
                HStack(spacing: 10) {
                    GeometryReader { space in
                        ZStack(alignment: .leading) {
                            RoundedRectangle(cornerRadius: 3)
                                .fill(colors[index])
                                .frame(width: space.size.width * product.quantity / products[0].quantity)
                            Text(product.name)
                                .font(.headline)
                                .lineLimit(2)
                                .minimumScaleFactor(0.8)
                                .padding(.horizontal, 12)
                        }
                        .frame(maxHeight: .infinity)
                    }
                    Text("\(Format.number(Int(product.quantity)))×")
                        .font(.title3.weight(.black))
                        .frame(width: 56, alignment: .trailing)
                }
                .frame(height: 52)
                .accessibilityElement(children: .combine)
            }
        }
    }
}

private struct Shelf: View {
    let categories: [WrappedStats.Category]
    private let colors: [(Color, Color)] = [
        (.spinazie, .melk), (.vla, .aubergine), (.radijs, .melk), (.melk, .aubergine), (.kauwgom, .aubergine),
    ]

    var body: some View {
        let total = categories.map(\.share).reduce(0, +)
        VStack(spacing: 0) {
            ForEach(Array(categories.enumerated()), id: \.offset) { index, category in
                HStack {
                    Text(category.name).font(.headline).lineLimit(2).minimumScaleFactor(0.8)
                    Spacer()
                    Text(Format.percent(category.share)).font(.title2.weight(.black))
                }
                .padding(.horizontal, 14)
                .frame(height: max(44, 320 * category.share / total))
                .background(colors[index].0)
                .foregroundStyle(colors[index].1)
                .accessibilityElement(children: .combine)
            }
        }
    }
}

private struct ReceiptPaper: View {
    let lines: [(String, String)]

    var body: some View {
        VStack(spacing: 14) {
            ForEach(lines, id: \.0) { label, value in
                HStack {
                    Text(label)
                    Spacer()
                    Text(value).fontWeight(.bold).monospacedDigit()
                }
                .accessibilityElement(children: .combine)
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 22)
        .padding(.bottom, 34)
        .foregroundStyle(Color.aubergine)
        .background(Color.melk, in: TornPaper())
    }
}

private struct TornPaper: Shape {
    func path(in rect: CGRect) -> Path {
        let teeth = max(1, Int(rect.width / 20))
        let step = rect.width / CGFloat(teeth)
        let edge = rect.maxY - step / 2
        return Path { path in
            path.move(to: CGPoint(x: rect.minX, y: rect.minY))
            path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
            path.addLine(to: CGPoint(x: rect.maxX, y: edge))
            for tooth in 0..<teeth {
                let right = rect.maxX - CGFloat(tooth) * step
                path.addLine(to: CGPoint(x: right - step / 2, y: rect.maxY))
                path.addLine(to: CGPoint(x: right - step, y: edge))
            }
            path.closeSubpath()
        }
    }
}
