import SwiftUI

/// The slides of the website's components/slides.tsx, in the same order and colors.
enum Slide: String, Identifiable {
    case start, visits, moment, stores, products, categories, spent, prices, saved, comparison, persona, leaderboard, share

    var id: String { rawValue }

    static func all(for stats: WrappedStats) -> [Slide] {
        let optional: [(Slide, Bool)] = [
            (.start, true), (.visits, true), (.moment, true),
            (.stores, stats.stores != nil),
            (.products, stats.topProducts.count >= 3),
            (.categories, stats.categories.count >= 3),
            (.spent, true), (.prices, stats.prices != nil), (.saved, stats.saved > 0),
            (.comparison, stats.comparison != nil),
            (.persona, true), (.leaderboard, true), (.share, true),
        ]
        return optional.filter(\.1).map(\.0)
    }

    var label: String {
        switch self {
        case .start: "Begin"
        case .visits: "Bezoeken"
        case .moment: "Je vaste moment"
        case .stores: "Je winkels"
        case .products: "Meest gekocht"
        case .categories: "Je schappen"
        case .spent: "Uitgegeven"
        case .prices: "Prijzen"
        case .saved: "Bespaard"
        case .comparison: "Jaar tegen jaar"
        case .persona: "Jouw type"
        case .leaderboard: "Ranglijst"
        case .share: "Delen"
        }
    }

    var grocery: String {
        switch self {
        case .start, .comparison: "jar"
        case .visits: "milk"
        case .moment: "bread"
        case .products, .leaderboard: "carrot"
        case .categories, .prices: "can"
        case .spent, .stores: "bottle"
        case .saved: "box"
        case .persona: "cheese"
        case .share: "divider"
        }
    }

    var background: Color {
        switch self {
        case .start, .share: .vla
        case .visits, .prices: .radijs
        case .moment: .aubergine
        case .products, .leaderboard: .sla
        case .categories, .comparison: .mandarijn
        case .spent: .spinazie
        case .saved: .kauwgom
        case .persona, .stores: .bosbes
        }
    }

    var foreground: Color {
        switch self {
        case .visits, .moment, .stores, .spent, .prices, .persona: .melk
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
            case .start: ScrollingIfNeeded { start }
            case .visits: ScrollingIfNeeded { visits }
            case .moment: moment
            case .stores: if let found = stats.stores { ScrollingIfNeeded { StoreSlide(stores: found) } }
            case .products: ScrollingIfNeeded { products }
            case .categories: ScrollingIfNeeded { categories }
            case .spent: ScrollingIfNeeded { spent }
            case .prices: if let prices = stats.prices { PriceSlide(prices: prices, year: stats.year, isExample: isExample) }
            case .saved: ScrollingIfNeeded { saved }
            case .comparison: if let found = stats.comparison { ComparisonSlide(comparison: found, year: stats.year) }
            case .persona: ScrollingIfNeeded { persona }
            case .leaderboard: ScrollingIfNeeded { LeaderboardSlide(stats: stats, isExample: isExample) }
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
                ? "1 bon kon niet helemaal worden geladen, dus niet alles telt mee."
                : "\(stats.missing) bonnen konden niet helemaal worden geladen, dus niet alles telt mee.")
        }
    }

    private var visitsNote: String {
        if stats.visits == 1 { return "Dat was in \(stats.busiestMonth.name)." }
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
        // The rows have a fixed height.
        TopProducts(products: stats.topProducts).dynamicTypeSize(...DynamicTypeSize.accessibility1)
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

/// For slides that don't fit on the screen with large text.
private struct ScrollingIfNeeded<Content: View>: View {
    @ViewBuilder let content: Content

    private var stack: some View {
        VStack(alignment: .leading, spacing: 24) { content }.frame(maxWidth: .infinity, alignment: .leading)
    }

    var body: some View {
        ViewThatFits(in: .vertical) {
            stack
            ScrollView { stack }
        }
    }
}

private struct StoreSlide: View {
    let stores: WrappedStats.Stores

    private var note: String {
        let favorite = stores.favorite
        var text = stores.count == 1
            ? "Je ging altijd naar \(favorite.street) in \(favorite.city)."
            : "Je vaste stek: \(favorite.street) in \(favorite.city), \(Format.number(favorite.visits)) keer."
        if stores.offMap == 1 { text += " 1 winkel staat niet op de kaart." }
        if stores.offMap > 1 { text += " \(stores.offMap) winkels staan niet op de kaart." }
        return text
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            StoreMap(dots: stores.dots)
            Text("Kaart: © OpenStreetMap-bijdragers, CBS en Kadaster").font(.caption2).fixedSize(horizontal: false, vertical: true)
        }
        Sign(
            text: stores.count == 1 ? "Trouw aan één winkel" : "Je kwam in \(stores.count) winkels",
            size: 56, width: .condensed, maxLines: 2
        )
        Note(note)
    }
}

/// The picture and the positions both come from lib/wrapped/netherlands.ts.
private struct StoreMap: View {
    let dots: [WrappedStats.Stores.Dot]
    private static let size = UIImage(named: "netherlands")?.size ?? CGSize(width: 1, height: 1)

    var body: some View {
        let most = Double(dots.first?.visits ?? 1)
        Image("netherlands")
            .resizable()
            .scaledToFit()
            .overlay {
                GeometryReader { space in
                    let scale = space.size.width / Self.size.width
                    // The favorite comes first in the list and is drawn last, on top of its neighbours.
                    ForEach(Array(dots.enumerated().reversed()), id: \.offset) { index, dot in
                        Circle()
                            .fill(index == 0 ? Color.vla : Color.kauwgom)
                            .stroke(Color.aubergine, lineWidth: 1.5)
                            .frame(width: 2 * scale * (3 + 5 * (Double(dot.visits) / most).squareRoot()))
                            .position(x: dot.x * scale, y: dot.y * scale)
                    }
                }
            }
            // Grows into the space that the text leaves.
            .frame(minHeight: 160, idealHeight: 160, maxHeight: 360)
            .accessibilityElement()
            .accessibilityLabel("Kaart van Nederland met \(dots.count) winkels")
    }
}

private struct ComparisonSlide: View {
    let comparison: WrappedStats.Comparison
    let year: Int

    private var headline: String {
        let difference = (comparison.spent[1] - comparison.spent[0]).rounded()
        if difference == 0 { return "Je gaf evenveel uit als in \(String(year - 1))" }
        return "Je gaf \(Format.euro(abs(difference), cents: false)) \(difference > 0 ? "meer" : "minder") uit dan in \(String(year - 1))"
    }

    private var rows: [(label: String, pair: [Double]?, format: (Double) -> String)] {
        let count = { (value: Double) in Format.number(Format.whole(value)) }
        return [
            ("Bezoeken", comparison.visits, count),
            ("Uitgegeven", comparison.spent, { Format.euro($0, cents: false) }),
            ("Gemiddelde bon", comparison.averageReceipt, { Format.euro($0) }),
            ("Korting", comparison.savedShare, Format.percent),
            ("Soorten producten", comparison.uniqueProducts, count),
        ]
    }

    var body: some View {
        // The second one is for small iPhones, the last one for large text.
        ViewThatFits(in: .vertical) {
            content(headlineSize: 52, spacing: 20)
            content(headlineSize: 36, spacing: 10)
            ScrollView { content(headlineSize: 36, spacing: 10, labelsOnTop: true) }
        }
    }

    private func content(headlineSize: CGFloat, spacing: CGFloat, labelsOnTop: Bool = false) -> some View {
        VStack(alignment: .leading, spacing: spacing) {
            Sign(text: headline, size: headlineSize, width: .condensed)
            Group {
                if labelsOnTop { tallTable } else { table(spacing: spacing * 0.4) }
            }
            .monospacedDigit()
            .padding(.horizontal, 18)
            .padding(.top, 16)
            .padding(.bottom, 30)
            .background(Color.melk, in: TornPaper())
            habits("Nieuw op je band", comparison.started)
            habits("Niet meer gekocht", comparison.stopped)
            Text("Allebei tot en met \(Format.day(comparison.until)).").font(.subheadline.weight(.medium))
        }
    }

    private func table(spacing: CGFloat) -> some View {
        Grid(alignment: .trailing, horizontalSpacing: 14, verticalSpacing: spacing) {
            GridRow {
                Color.clear.frame(width: 1, height: 1)
                Text(String(year - 1))
                Text(String(year))
            }
            .font(.title3.weight(.black))
            ForEach(rows.filter { $0.pair != nil }, id: \.label) { row in
                GridRow {
                    Text(row.label).frame(maxWidth: .infinity, alignment: .leading)
                    Text(row.format(row.pair?[0] ?? 0))
                    Text(row.format(row.pair?[1] ?? 0)).bold()
                }
                .accessibilityElement(children: .combine)
            }
        }
    }

    /// With large text there is no room for the labels next to the numbers.
    private var tallTable: some View {
        VStack(alignment: .leading, spacing: 14) {
            halves(String(year - 1), String(year), weight: .black).font(.title3.weight(.black))
            ForEach(rows.filter { $0.pair != nil }, id: \.label) { row in
                VStack(alignment: .leading, spacing: 2) {
                    Text(row.label).fixedSize(horizontal: false, vertical: true)
                    halves(row.format(row.pair?[0] ?? 0), row.format(row.pair?[1] ?? 0))
                }
                .accessibilityElement(children: .combine)
            }
        }
    }

    private func halves(_ before: String, _ after: String, weight: Font.Weight = .bold) -> some View {
        HStack(spacing: 14) {
            Text(before).frame(maxWidth: .infinity, alignment: .leading)
            Text(after).fontWeight(weight).frame(maxWidth: .infinity, alignment: .leading)
        }
        .lineLimit(1)
        .minimumScaleFactor(0.4)
    }

    @ViewBuilder private func habits(_ label: String, _ names: [String]?) -> some View {
        if let names, !names.isEmpty {
            VStack(alignment: .leading, spacing: 2) {
                Text(label).font(.headline)
                Text(names.joined(separator: ", ")).lineLimit(2)
            }
            .accessibilityElement(children: .combine)
        }
    }
}

private struct PriceSlide: View {
    let prices: WrappedStats.Prices
    let year: Int
    let isExample: Bool
    @State private var isOpen = false

    var body: some View {
        // The other ones are for small iPhones, the last one for large text.
        ViewThatFits(in: .vertical) {
            content(headlineSize: 46, spacing: 24)
            content(headlineSize: 32, spacing: 12)
            content(headlineSize: 28, spacing: 10, showsNote: false)
            ScrollView { content(headlineSize: 28, spacing: 10) }
        }
        .sheet(isPresented: $isOpen) { PricesView(year: year, isExample: isExample) }
    }

    @ViewBuilder private func content(headlineSize: CGFloat, spacing: CGFloat, showsNote: Bool = true) -> some View {
        VStack(alignment: .leading, spacing: spacing) {
            Sign(text: Format.priceHeadline("Je vaste boodschappen", prices.change), size: headlineSize, width: .condensed)
            VStack(spacing: spacing / 2) {
                if let up = prices.up { PriceTag(label: "Grootste stijger", change: up, padding: spacing * 0.7) }
                if let down = prices.down { PriceTag(label: "Grootste daler", change: down, padding: spacing * 0.7) }
            }
            if showsNote { Note("Gemeten met \(prices.products) producten die je vaker kocht, zonder bonuskorting.") }
            Button("Bekijk alle prijzen") { isOpen = true }.font(.title3.bold()).underline().frame(minHeight: 44)
        }
    }
}

private struct PriceTag: View {
    let label: String
    let change: WrappedStats.PriceChange
    let padding: CGFloat

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.subheadline.bold())
            Text(change.name).font(.title3.weight(.medium)).lineLimit(2)
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Text(Format.euro(change.from)).strikethrough()
                Text(Format.euro(change.to)).font(.system(size: 34, weight: .black))
            }
        }
        .padding(padding)
        .frame(maxWidth: .infinity, alignment: .leading)
        .foregroundStyle(Color.aubergine)
        .background(Color.vla)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(label): \(change.name), van \(Format.euro(change.from)) naar \(Format.euro(change.to))")
    }
}

private struct HourChart: View {
    let hours: [Int]

    private var description: String {
        let text = "Aantal bezoeken per uur van de dag."
        guard let most = hours.max(), most > 0, let hour = hours.firstIndex(of: most) else { return text }
        return "\(text) Het vaakst om \(hour) uur: \(Format.number(most)) keer."
    }

    var body: some View {
        // Opening hours, or wider for someone who shops outside of them.
        let first = min(7, hours.firstIndex { $0 > 0 } ?? 7)
        let last = max(22, hours.lastIndex { $0 > 0 } ?? 22)
        let shown = Array(hours[first...last])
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
        .accessibilityLabel(description)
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
                    Text("\(Format.number(Format.whole(product.quantity)))×")
                        .font(.title3.weight(.black))
                        .fixedSize()
                        .frame(minWidth: 56, alignment: .trailing)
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

struct TornPaper: Shape {
    func path(in rect: CGRect) -> Path {
        let teeth = max(1, Format.whole(rect.width / 20))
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
