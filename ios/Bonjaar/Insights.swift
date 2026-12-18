import Charts
import SwiftUI

/// Everything someone bought, without a top five: every product, receipt, shelf and store.
struct InsightsView: View {
    private enum Part: String, CaseIterable { case overview = "Overzicht", products = "Producten", receipts = "Bonnen" }

    @Environment(YearModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var year: Int?
    @State private var part = Part.overview
    @State private var insights: Insights?
    @State private var receipts: [SavedReceipt] = []
    @State private var isCalculated = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                HStack(alignment: .top) {
                    Sign(text: "Mijn data", size: 64, width: .condensed, maxLines: 1, available: 260)
                    Spacer()
                    Button("Sluit") { dismiss() }.font(.headline).frame(minHeight: 44)
                }
                pickers
                if let insights, insights.visits > 0 {
                    switch part {
                    case .overview: OverviewPart(insights: insights)
                    case .products: ProductsPart(products: insights.products)
                    case .receipts: ReceiptsPart(receipts: receipts)
                    }
                } else {
                    Note(isCalculated ? "Er zijn geen bonnen in deze periode." : "Je boodschappen worden geteld.")
                }
            }
            .padding(24)
            .id(year)
        }
        .scrollDismissesKeyboard(.interactively)
        .foregroundStyle(Color.melk)
        .background(Color.bosbes)
        .task(id: year) { await load() }
    }

    private var pickers: some View {
        VStack(alignment: .leading, spacing: 8) {
            if model.years.count > 1 {
                ScrollView(.horizontal) {
                    HStack {
                        Pill(title: "Alle jaren", isSelected: year == nil) { year = nil }
                        ForEach(model.years) { item in
                            Pill(title: String(item.year), isSelected: year == item.year) { year = item.year }
                        }
                    }
                }
                .scrollIndicators(.hidden)
                .scrollClipDisabled()
            }
            HStack {
                ForEach(Part.allCases, id: \.self) { item in
                    Pill(title: item.rawValue, isSelected: part == item, fill: .aubergine) { part = item }
                }
            }
        }
    }

    private func load() async {
        // Takes a moment with many receipts, so that the screen can show up first.
        await Task.yield()
        insights = model.insights(for: year)
        receipts = model.receipts(for: year)
        isCalculated = true
    }
}

/// White paper with a torn edge, like the other lists in the app.
private struct Paper<Content: View>: View {
    var spacing: CGFloat = 14
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: spacing) { content }
            .padding(.horizontal, 18)
            .padding(.top, 20)
            .padding(.bottom, 34)
            .frame(maxWidth: .infinity, alignment: .leading)
            .foregroundStyle(Color.aubergine)
            .background(Color.melk, in: TornPaper())
    }
}

private struct ShowMore: View {
    let shown: Int
    let total: Int
    let action: () -> Void

    var body: some View {
        if shown < total {
            Button("Toon meer (\(Format.number(total - shown)))", action: action)
                .font(.headline).underline().frame(minHeight: 44)
        }
    }
}

private struct OverviewPart: View {
    let insights: Insights
    @State private var showsAllStores = false
    @State private var showsAllBrands = false

    var body: some View {
        VStack(alignment: .leading, spacing: 32) {
            totals
            if insights.months.count > 1 { months }
            if !insights.categories.isEmpty { categories }
            if !insights.brands.isEmpty { brands }
            if !insights.stores.isEmpty { stores }
            extras
        }
    }

    private var totals: some View {
        VStack(alignment: .leading, spacing: 6) {
            Sign(text: Format.euro(insights.spent, cents: false), size: 84)
            Note("Uitgegeven op \(insights.visits == 1 ? "1 bon" : "\(Format.number(insights.visits)) bonnen"), aan \(insights.products.count == 1 ? "1 product" : "\(Format.number(insights.products.count)) verschillende producten"). Je kreeg \(Format.euro(insights.saved, cents: false)) korting.")
        }
    }

    private var months: some View {
        let top = insights.months.max { $0.spent < $1.spent }
        return VStack(alignment: .leading, spacing: 14) {
            Sign(text: "Per maand", size: 40, width: .condensed, maxLines: 1)
            Chart(insights.months, id: \.month) { item in
                BarMark(x: .value("Maand", Format.date(ofMonth: item.month), unit: .month), y: .value("Uitgegeven", item.spent))
                    .foregroundStyle(Color.vla)
            }
            .chartXAxis {
                AxisMarks(values: .automatic(desiredCount: 4)) { value in
                    AxisValueLabel {
                        if let date = value.as(Date.self) { Text(Format.axisMonth(date)) }
                    }
                    .foregroundStyle(Color.melk)
                }
            }
            .chartYAxis {
                AxisMarks(values: .automatic(desiredCount: 3)) { value in
                    AxisGridLine().foregroundStyle(Color.melk.opacity(0.25))
                    AxisValueLabel {
                        if let amount = value.as(Double.self) { Text(Format.euro(amount, cents: false)) }
                    }
                    .foregroundStyle(Color.melk)
                }
            }
            .frame(height: 180)
            .accessibilityHidden(true)
            if let top {
                Text("Gemiddeld \(Format.euro(insights.spent / Double(insights.months.count), cents: false)) per maand. Je duurste maand was \(Format.month(top.month)), met \(Format.euro(top.spent, cents: false)).")
                    .font(.body.weight(.medium))
            }
        }
    }

    private var categories: some View {
        let most = insights.categories.map(\.share).max() ?? 1
        let groceries = insights.categories.map(\.spent).reduce(insights.uncategorized, +)
        return VStack(alignment: .leading, spacing: 16) {
            Sign(text: "Per schap", size: 40, width: .condensed, maxLines: 1)
            ForEach(insights.categories, id: \.name) { item in
                VStack(alignment: .leading, spacing: 4) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(item.name).bold()
                        Spacer(minLength: 12)
                        Text("\(Format.euro(item.spent, cents: false)) · \(Format.percent(item.share))").monospacedDigit()
                    }
                    GeometryReader { space in
                        Rectangle().fill(Color.vla).frame(width: max(2, space.size.width * item.share / most))
                    }
                    .frame(height: 14)
                    .accessibilityHidden(true)
                }
                .accessibilityElement(children: .combine)
            }
            if insights.uncategorized > 0, groceries > 0 {
                Text("Van \(Format.euro(insights.uncategorized, cents: false)) (\(Format.percent(insights.uncategorized / groceries))) is het schap niet bekend. Alleen van je meest gekochte producten zoeken we het op.")
                    .font(.footnote)
            }
        }
    }

    private var brands: some View {
        let limit = 5
        let list = showsAllBrands ? insights.brands : Array(insights.brands.prefix(limit))
        return VStack(alignment: .leading, spacing: 14) {
            Sign(text: "Per merk", size: 40, width: .condensed, maxLines: 1)
            Paper {
                ForEach(list, id: \.name) { brand in
                    HStack(alignment: .firstTextBaseline, spacing: 12) {
                        Text(brand.name).font(.headline)
                        Spacer(minLength: 12)
                        Text("\(Format.euro(brand.spent, cents: false)) · \(Format.percent(brand.share))").monospacedDigit()
                    }
                    .accessibilityElement(children: .combine)
                }
                if !showsAllBrands, insights.brands.count > limit {
                    Button("Toon alle \(insights.brands.count)") { showsAllBrands = true }
                        .font(.headline).underline().frame(minHeight: 44)
                }
            }
        }
    }

    private var stores: some View {
        let limit = 5
        let list = showsAllStores ? insights.stores : Array(insights.stores.prefix(limit))
        return VStack(alignment: .leading, spacing: 14) {
            Sign(text: "Per winkel", size: 40, width: .condensed, maxLines: 1)
            Paper {
                ForEach(Array(list.enumerated()), id: \.offset) { _, store in
                    HStack(alignment: .firstTextBaseline, spacing: 12) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(store.street).font(.headline)
                            Text("\(store.city) · \(store.visits == 1 ? "1 bezoek" : "\(Format.number(store.visits)) bezoeken")").font(.footnote)
                        }
                        Spacer(minLength: 12)
                        Text(Format.euro(store.spent, cents: false)).font(.title3.weight(.black)).monospacedDigit()
                    }
                    .accessibilityElement(children: .combine)
                }
                if !showsAllStores, insights.stores.count > limit {
                    Button("Toon alle \(insights.stores.count)") { showsAllStores = true }
                        .font(.headline).underline().frame(minHeight: 44)
                }
            }
        }
    }

    private var extras: some View {
        let bags = Int(insights.bags.count)
        return VStack(alignment: .leading, spacing: 14) {
            Sign(text: "Verder", size: 40, width: .condensed, maxLines: 1)
            Paper(spacing: 22) {
                Fact(
                    number: Format.number(bags), title: bags == 1 ? "tasje gekocht" : "tasjes gekocht",
                    detail: bags == 0 ? "Je nam steeds je eigen tas mee." : "Samen \(Format.euro(insights.bags.spent))."
                )
                if let organic = insights.organic {
                    Fact(
                        number: Format.percent(organic.share), title: "biologisch",
                        detail: organic.products == 0
                            ? "Geen enkel product had ‘bio’ of ‘biologisch’ in de naam."
                            : "\(Format.products(organic.products)), samen \(Format.euro(organic.spent, cents: false)). Dat is \(Format.percent(organic.spentShare)) van je geld. \(insights.detailed ? "Geteld met het keurmerk in de webwinkel, of met ‘bio’ in de naam." : "Geteld op naam: alleen producten met ‘bio’ of ‘biologisch’ in de naam.")"
                    )
                }
                if let score = insights.nutriScore { NutriScoreFact(score: score) }
                if insights.deposit > 0 {
                    Fact(number: Format.euro(insights.deposit, cents: false), title: "statiegeld betaald", detail: "Op flessen en blikjes.")
                }
            }
            if !insights.detailed {
                Note("Haal nieuwe bonnen op om ook de Nutri-Score, merken en verpakkingen van je producten te zien.")
            }
        }
    }
}

private struct Fact: View {
    let number: String
    let title: String
    let detail: String

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(number).font(Font(UIFont.systemFont(ofSize: 44, weight: .black, width: .compressed))).monospacedDigit()
                Text(title).font(.title3.bold())
            }
            Text(detail).font(.footnote).fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine)
    }
}

/// How much of what someone bought has each score.
private struct NutriScoreFact: View {
    private static let colors: [(String, Color)] = [
        ("A", .spinazie), ("B", .sla), ("C", .vla), ("D", .mandarijn), ("E", .radijs),
    ]
    let score: Insights.NutriScore

    var body: some View {
        let good = (score.shares["A"] ?? 0) + (score.shares["B"] ?? 0)
        VStack(alignment: .leading, spacing: 8) {
            Fact(
                number: Format.percent(good), title: "Nutri-Score A of B",
                detail: "Van alles wat je kocht met een score. Dat zijn \(Format.products(score.products))."
            )
            ForEach(Self.colors, id: \.0) { letter, color in
                let share = score.shares[letter] ?? 0
                HStack(spacing: 8) {
                    Text(letter).font(.headline).frame(width: 18, alignment: .leading)
                    GeometryReader { space in
                        Rectangle().fill(color).frame(width: max(2, space.size.width * share))
                    }
                    .frame(height: 14)
                    Text(Format.percent(share)).monospacedDigit().frame(width: 48, alignment: .trailing)
                }
                .font(.subheadline)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Score \(letter): \(Format.percent(share))")
            }
        }
    }
}

private struct ProductsPart: View {
    private enum Order: String, CaseIterable { case often = "Vaakst", spent = "Meeste geld", name = "A–Z" }
    private struct Row: Identifiable { let id: Int; let product: Insights.Product }
    private static let step = 40

    let products: [Insights.Product]
    @State private var query = ""
    @State private var order = Order.often
    @State private var open: Int?
    @State private var shown = ProductsPart.step

    private var rows: [Row] {
        let words = query.split(separator: " ")
        let found = products.enumerated()
            .filter { item in
                words.allSatisfy {
                    item.element.name.localizedStandardContains($0) || (item.element.brand ?? "").localizedStandardContains($0)
                }
            }
            .map { Row(id: $0.offset, product: $0.element) }
        switch order {
        case .often: return found
        case .spent: return found.sorted { $0.product.spent > $1.product.spent }
        case .name: return found.sorted { $0.product.name.localizedStandardCompare($1.product.name) == .orderedAscending }
        }
    }

    var body: some View {
        let rows = rows
        VStack(alignment: .leading, spacing: 14) {
            Sign(text: "Alles wat je kocht", size: 40, width: .condensed, maxLines: 2)
            EntryField(prompt: "Zoek een product", text: $query)
                .onChange(of: query) { reset() }
            ScrollView(.horizontal) {
                HStack {
                    ForEach(Order.allCases, id: \.self) { item in
                        Pill(title: item.rawValue, isSelected: order == item) {
                            order = item
                            reset()
                        }
                    }
                }
            }
            .scrollIndicators(.hidden)
            .scrollClipDisabled()
            Paper(spacing: 6) {
                Text(rows.isEmpty ? "Geen product gevonden met ‘\(query)’." : Format.products(rows.count)).font(.footnote.bold())
                ForEach(rows.prefix(shown)) { row in
                    Button { open = open == row.id ? nil : row.id } label: {
                        HStack(alignment: .firstTextBaseline, spacing: 12) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(row.product.name).font(.headline)
                                if let size = row.product.size { Text(size).font(.footnote) }
                            }
                            .multilineTextAlignment(.leading)
                            Spacer(minLength: 12)
                            Text("\(Format.number(Int(row.product.quantity)))×").font(.title3.weight(.black))
                            Text(Format.euro(row.product.spent)).frame(minWidth: 72, alignment: .trailing)
                        }
                        .monospacedDigit()
                        .frame(minHeight: 44)
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .accessibilityHint(open == row.id ? "Verbergt de details" : "Toont de details")
                    if open == row.id { detail(row.product) }
                }
                ShowMore(shown: shown, total: rows.count) { shown += Self.step }
            }
        }
    }

    private func reset() {
        open = nil
        shown = Self.step
    }

    private func detail(_ product: Insights.Product) -> some View {
        let times = product.receipts == 1 ? "1 bon" : "\(Format.number(product.receipts)) bonnen"
        let facts = [
            "Schap: \(product.category ?? "niet bekend")",
            product.brand.map { "Merk: \($0)" },
            product.organic ? "Biologisch" : nil,
            product.nutriScore.map { "Nutri-Score \($0)" },
        ].compactMap { $0 }
        return VStack(alignment: .leading, spacing: 8) {
            Text("Op \(times), van \(Format.fullDay(product.first)) tot \(Format.fullDay(product.last)). Gemiddeld \(Format.euro(product.spent / max(1, product.quantity))) per keer.")
            Text(facts.joined(separator: " · "))
            if !product.history.points.isEmpty {
                Text("Prijs per \(product.history.unit)").font(.footnote.bold()).padding(.top, 4)
                if product.history.approximate, let size = product.size {
                    Text("Elk pak wordt gewogen en heeft zijn eigen prijs. De prijs per kilo is omgerekend met \(size), dus hij schommelt met het gewicht van je pak.")
                        .font(.footnote)
                }
                HistoryView(points: product.history.points)
            }
        }
        .font(.subheadline)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.bottom, 12)
    }
}

private struct ReceiptsPart: View {
    private static let step = 30

    let receipts: [SavedReceipt]
    @State private var open: String?
    @State private var shown = ReceiptsPart.step

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Sign(text: "Al je bonnen", size: 40, width: .condensed, maxLines: 1)
            Paper(spacing: 6) {
                Text(receipts.count == 1 ? "1 bon" : "\(Format.number(receipts.count)) bonnen, nieuwste eerst").font(.footnote.bold())
                ForEach(receipts.prefix(shown)) { receipt in
                    Button { open = open == receipt.id ? nil : receipt.id } label: {
                        HStack(alignment: .firstTextBaseline, spacing: 12) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(Format.fullDay(receipt.date)).font(.headline)
                                if let store = receipt.store {
                                    Text("\(store.street.localizedCapitalized), \(store.city.localizedCapitalized)").font(.footnote)
                                }
                            }
                            Spacer(minLength: 12)
                            Text(Format.euro(receipt.total)).font(.title3.weight(.black)).monospacedDigit()
                        }
                        .multilineTextAlignment(.leading)
                        .frame(minHeight: 44)
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .accessibilityHint(open == receipt.id ? "Verbergt de producten" : "Toont de producten")
                    if open == receipt.id { lines(of: receipt) }
                }
                ShowMore(shown: shown, total: receipts.count) { shown += Self.step }
            }
        }
    }

    private func lines(of receipt: SavedReceipt) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            if receipt.products.isEmpty { Text("De producten van deze bon konden niet worden geladen.") }
            ForEach(Array(receipt.products.enumerated()), id: \.offset) { _, product in
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(amount(product.quantity)).frame(minWidth: 44, alignment: .leading)
                    Text(product.name).frame(maxWidth: .infinity, alignment: .leading)
                    Text(Format.euro(product.amount))
                }
                .accessibilityElement(children: .combine)
            }
            if receipt.discount > 0 {
                HStack {
                    Text("Korting").bold()
                    Spacer()
                    Text("−\(Format.euro(receipt.discount))").bold()
                }
                .padding(.top, 4)
            }
        }
        .font(.subheadline)
        .monospacedDigit()
        .padding(.bottom, 14)
    }

    /// Loose products have a weight in kilos.
    private func amount(_ quantity: Double) -> String {
        quantity == quantity.rounded() ? "\(Int(quantity))×" : "\(quantity.formatted(.number.precision(.fractionLength(0...3)).locale(Locale(identifier: "nl_NL")))) kg"
    }
}
