import Charts
import Observation
import SwiftUI

/// What everyone's prices say together. See SharedPrices in lib/prices/rules.ts.
struct SharedPrices: Decodable {
    let people: Int
    let report: PriceReport?
}

struct PricesProblem: LocalizedError {
    let code: String

    var errorDescription: String? {
        switch code {
        case "invalid": "Deze prijzen kunnen we niet gebruiken. Haal nieuwe bonnen op en probeer het nog eens."
        case "busy": "Dat waren veel pogingen. Probeer het over een uur opnieuw."
        case "crowd": "Vanaf dit netwerk is vandaag al genoeg gedeeld. Probeer het morgen opnieuw."
        default: "De gedeelde prijzen zijn even niet bereikbaar. Probeer het later opnieuw."
        }
    }
}

/// Shares prices with the website, once per month and only when people ask for it.
@MainActor
@Observable
final class PricePool {
    private struct Reply: Decodable { let months: [String] }
    private struct Official: Decodable { let months: [PriceReport.Month] }
    /// A random key makes sure that every month counts once. It differs from the one of the leaderboard.
    private struct Sharing: Codable { let key: String; var months: [String] }

    static let shared = PricePool()

    private var sharing = Secret<Sharing>("prijzen")

    private var official: [PriceReport.Month]?

    /// The food prices of Statistics Netherlands. Empty when they can't be reached, because they are an extra.
    func loadOfficial() async -> [PriceReport.Month] {
        if let official { return official }
        guard let data = try? await Site.call("GET", "cbs"),
              let loaded = try? JSONDecoder().decode(Official.self, from: data).months
        else { return [] }
        official = loaded
        return loaded
    }

    private init() {}

    func notYetShared(_ points: [PricePoint]) -> [PricePoint] {
        let months = Set(sharing.value?.months ?? [])
        return points.filter { !months.contains($0.month) }
    }

    func load(year: Int?) async throws -> SharedPrices {
        let query = year.map { [URLQueryItem(name: "year", value: String($0))] } ?? []
        return try JSONDecoder().decode(SharedPrices.self, from: await call("GET", query: query))
    }

    func share(_ points: [PricePoint]) async throws {
        // Saved first, so that a lost answer doesn't make someone count twice.
        try sharing.read()
        var current = sharing.value ?? Sharing(key: UUID().uuidString.lowercased(), months: [])
        try sharing.save(current)
        var problem: Error?
        for (year, points) in Dictionary(grouping: points, by: { $0.month.prefix(4) }).sorted(by: { $0.key < $1.key }) {
            let body: [String: Any] = ["key": current.key, "year": Int(year) ?? 0, "points": points.map(\.json)]
            do {
                let reply = try JSONDecoder().decode(Reply.self, from: await call("POST", body: body))
                current.months = reply.months
                try sharing.save(current)
            } catch {
                // The other years can still arrive.
                problem = problem ?? error
            }
        }
        if let problem { throw problem }
    }

    private func call(_ method: String, query: [URLQueryItem] = [], body: [String: Any]? = nil) async throws -> Data {
        do {
            return try await Site.call(method, "prijzen", query: query, body: body)
        } catch {
            throw PricesProblem(code: error.code)
        }
    }
}

/// The app's version of the website's page about prices, with all saved years.
struct PricesView: View {
    private enum Source { case mine, everyone }

    let isExample: Bool
    @State private var year: Int?
    @Environment(YearModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var source = Source.mine
    @State private var mine: PriceReport?
    @State private var isCalculated = false
    @State private var products: [ProductHistory] = []
    @State private var shared: SharedPrices?
    @State private var problem: String?

    init(year: Int?, isExample: Bool) {
        self.isExample = isExample
        _year = State(initialValue: isExample ? nil : year)
    }

    private struct Request: Equatable { let source: Source; let year: Int? }

    private var years: [Int] {
        guard source == .everyone else { return model.years.map(\.year) }
        let latest = Format.calendar.component(.year, from: .now)
        return [latest, latest - 1, latest - 2]
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                HStack(alignment: .top) {
                    Sign(text: "Prijzen", size: 64, width: .condensed, maxLines: 1, available: 260)
                    Spacer()
                    Button("Sluit") { dismiss() }.font(.headline).frame(minHeight: 44)
                }
                pickers
                if source == .mine { ownPrices } else { everyonesPrices }
            }
            .padding(24)
        }
        .scrollDismissesKeyboard(.interactively)
        .foregroundStyle(Color.melk)
        .background(Color.radijs)
        .task(id: Request(source: source, year: year)) { await load() }
    }

    private var pickers: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Pill(title: isExample ? "Voorbeeld" : "Die van jou", isSelected: source == .mine, fill: .aubergine) { pick(.mine) }
                Pill(title: "Iedereen", isSelected: source == .everyone, fill: .aubergine) { pick(.everyone) }
            }
            if source == .everyone || (!isExample && years.count > 1) {
                ScrollView(.horizontal) {
                    HStack {
                        Pill(title: "Alle jaren", isSelected: year == nil, fill: .aubergine) { year = nil }
                        ForEach(years, id: \.self) { item in
                            Pill(title: String(item), isSelected: year == item, fill: .aubergine) { year = item }
                        }
                    }
                }
                .scrollIndicators(.hidden)
                .scrollClipDisabled()
            }
        }
    }

    @ViewBuilder private var ownPrices: some View {
        if isExample { Note("Dit is een voorbeeld met verzonnen boodschappen.") }
        if let mine {
            PriceReportView(
                report: mine, subject: "Je vaste boodschappen", label: "Jouw mandje", products: products, isOwn: true
            )
            .id(year)
        } else if !isCalculated {
            Note("Je prijzen worden vergeleken.")
        } else {
            Note("Je kocht in deze periode te weinig producten vaker om prijzen te vergelijken. We hebben er minstens vijf nodig, met drie maanden ertussen.")
        }
        if !isExample { ShareBlock() }
    }

    @ViewBuilder private var everyonesPrices: some View {
        if let problem {
            Text(problem).font(.headline)
        } else if let shared {
            let people = shared.people == 1 ? "1 iemand" : "\(Format.number(shared.people)) mensen"
            if let report = shared.report {
                PriceReportView(
                    report: report, subject: "Boodschappen", label: "Ons mandje",
                    products: report.items.map { ProductHistory(name: $0.name, points: $0.points) }, isOwn: false
                )
                .id(year)
                Text("Gemeten door \(people) die hun prijzen deelden. Een prijs telt mee als minstens drie mensen hem zagen. Wij kunnen de prijzen niet controleren, en dit is niet de officiële inflatie.")
                    .font(.footnote)
            } else {
                Sign(text: "Nog te weinig prijzen", size: 56, width: .condensed)
                Note("Een prijs telt pas mee als minstens drie mensen hem zagen. \(shared.people == 0 ? "Nog niemand deelde prijzen." : "Tot nu toe deelde\(shared.people == 1 ? "" : "n") \(people) hun prijzen.")")
                Note("Deel die van jou. Hoe meer mensen meedoen, hoe beter het beeld.")
            }
        } else {
            Note("De prijzen worden geladen.")
        }
    }

    private func pick(_ new: Source) {
        guard new != source else { return }
        source = new
        year = nil
    }

    private func load() async {
        if source == .mine {
            // Takes a moment with many receipts, and the old prices belong to another period.
            mine = nil
            isCalculated = false
            let report = await isExample ? model.examplePrices() : model.prices(for: year)
            guard !Task.isCancelled else { return }
            let histories = await isExample ? model.exampleProducts() : model.products(for: year)
            guard !Task.isCancelled else { return }
            mine = report
            products = histories
            isCalculated = true
            return
        }
        problem = nil
        shared = nil
        do {
            let loaded = try await PricePool.shared.load(year: year)
            if !Task.isCancelled { shared = loaded }
        } catch {
            if !Task.isCancelled { problem = error.localizedDescription }
        }
    }
}

/// Nothing is sent before people press the button.
private struct ShareBlock: View {
    @Environment(YearModel.self) private var model
    @State private var points: [PricePoint]?
    @State private var isBusy = false
    @State private var problem: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if !model.isComplete {
                Sign(text: "Meet de inflatie mee", size: 40, width: .condensed, available: available)
                Note("Haal eerst al je bonnen op. Daarna kun je je prijzen delen.")
            } else if let points {
                Sign(text: points.isEmpty ? "Je prijzen tellen mee" : "Meet de inflatie mee", size: 40, width: .condensed, available: available)
                if points.isEmpty {
                    Note("Alles tot en met vorige maand is gedeeld. Het kan een dag duren voor je het bij Iedereen terugziet.")
                } else {
                    Note("Deel wat je producten per maand kostten. We krijgen alleen de productnaam, de categorie, de maand en de prijs. Niet je naam, en ook niet wanneer, waar of hoeveel je kocht.")
                    Note("Elke prijs tellen we los op. We weten dus niet welke van jou zijn en kunnen ze er later niet meer uithalen. De lopende maand sturen we niet mee.")
                    Button { share(points) } label: {
                        MainButtonLabel(title: points.count == 1 ? "Deel 1 prijs" : "Deel \(Format.number(points.count)) prijzen")
                    }
                    .disabled(isBusy)
                }
                if let problem { Text(problem).font(.headline) }
            }
            PrivacyLink().font(.headline).underline().frame(minHeight: 44)
        }
        .padding(20)
        .frame(maxWidth: .infinity, alignment: .leading)
        .foregroundStyle(Color.aubergine)
        .background(Color.vla)
        .task {
            let all = await model.pricesToShare()
            if !Task.isCancelled { points = PricePool.shared.notYetShared(all) }
        }
    }

    private var available: CGFloat { UIScreen.main.bounds.width - 88 }

    private func share(_ all: [PricePoint]) {
        isBusy = true
        problem = nil
        Task {
            do { try await PricePool.shared.share(all) } catch { problem = error.localizedDescription }
            // Also after a problem, because earlier years may have arrived.
            points = PricePool.shared.notYetShared(all)
            isBusy = false
        }
    }
}

private struct PriceReportView: View {
    let report: PriceReport
    /// Starts the headline, such as "Je vaste boodschappen".
    let subject: String
    /// Names the line in the chart, such as "Jouw mandje".
    let label: String
    let products: [ProductHistory]
    let isOwn: Bool
    @Environment(YearModel.self) private var model
    @State private var official: OfficialPrices?

    private var explanation: String {
        let first = Format.month(report.months.first?.month ?? "")
        let last = Format.month(report.months.last?.month ?? "")
        var text = "Van \(first) tot en met \(last), gemeten met \(Format.products(report.items.count))."
        if let extra = report.extra, abs(extra) >= 0.01 {
            text += " Alle prijswijzigingen samen \(extra > 0 ? "kostten" : "scheelden") je \(Format.euro(abs(extra)))."
        }
        return text + " Bonuskorting telt niet mee."
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 36) {
            VStack(alignment: .leading, spacing: 14) {
                Sign(text: Format.priceHeadline(subject, report.change), size: 56, width: .condensed)
                Note(explanation)
            }
            if report.months.count > 1 {
                VStack(alignment: .leading, spacing: 14) {
                    PriceChart(months: report.months, official: official?.months ?? [], label: label)
                    if let official { officialNote(official) }
                }
            }
            if isOwn { PriceShare(report: report, official: official) }
            if report.categories.count > 1 { CategoryBars(categories: report.categories) }
            if !products.isEmpty { ProductSearch(products: products) }
            PriceItems(items: report.items)
        }
        .task {
            let aligned = await model.align(report.months, with: await PricePool.shared.loadOfficial())
            if !Task.isCancelled { official = aligned }
        }
    }

    private func officialNote(_ official: OfficialPrices) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("Tot en met \(Format.month(official.until)) werd \(label.lowercased()) \(Format.movement(official.ownChange)). Eten en drinken werd volgens het CBS \(Format.movement(official.change)).")
                .font(.body.weight(.medium))
                .fixedSize(horizontal: false, vertical: true)
            Link("Bron: CBS, voeding en alcoholvrije dranken", destination: URL(string: "https://www.cbs.nl/nl-nl/cijfers/detail/86141NED")!)
                .font(.footnote)
                .underline()
        }
    }
}

/// The image to share, with a button. Drawn again when the official figures arrive.
private struct PriceShare: View {
    let report: PriceReport
    let official: OfficialPrices?
    @State private var image: UIImage?

    var body: some View {
        HStack(alignment: .center, spacing: 18) {
            if let image {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFit()
                    .frame(width: 130)
                    .clipShape(.rect(cornerRadius: 6))
                    .overlay(RoundedRectangle(cornerRadius: 6).stroke(Color.aubergine, lineWidth: 2))
                    .accessibilityLabel("Deelbare afbeelding: mijn boodschappen werden \(Format.movement(report.change))")
                VStack(alignment: .leading, spacing: 12) {
                    Sign(text: "Laat je inflatie zien", size: 34, width: .condensed, available: UIScreen.main.bounds.width - 196)
                    Text("Je bedragen en winkels staan er niet op. Je grootste stijger en daler wel.").font(.subheadline)
                    ShareLink(
                        item: Image(uiImage: image),
                        preview: SharePreview("Mijn boodschappen werden \(Format.movement(report.change))", image: Image(uiImage: image))
                    ) {
                        Text("Deel afbeelding")
                            .font(.headline)
                            .padding(.horizontal, 18)
                            .frame(minHeight: 44)
                            .background(Color.aubergine, in: .capsule)
                    }
                }
            }
        }
        .task(id: official?.until) { image = drawImage(PriceShareCard(report: report, official: official)) }
    }
}

/// Finds one product and shows every price it had.
private struct ProductSearch: View {
    private static let limit = 8
    let products: [ProductHistory]
    @State private var query = ""
    @State private var open: Int?

    private var found: [(offset: Int, element: ProductHistory)] {
        let words = query.split(separator: " ")
        guard !words.isEmpty else { return [] }
        return products.enumerated().filter { item in
            words.allSatisfy { item.element.name.localizedStandardContains($0) }
        }
    }

    var body: some View {
        let found = found
        VStack(alignment: .leading, spacing: 14) {
            Sign(text: "Zoek een product", size: 40, width: .condensed, maxLines: 1)
            Text("Bekijk elke prijs die een product had, zoals \(products[0].name).").font(.body.weight(.medium))
            EntryField(prompt: "Naam van een product", text: $query)
                .onChange(of: query) { open = nil }
            if !query.trimmingCharacters(in: .whitespaces).isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    if found.isEmpty { Text("Geen product gevonden met ‘\(query)’.") }
                    ForEach(found.prefix(Self.limit), id: \.offset) { index, product in
                        Button { open = open == index ? nil : index } label: {
                            HStack(alignment: .firstTextBaseline) {
                                Text(product.name).font(.headline).underline().multilineTextAlignment(.leading)
                                Spacer(minLength: 12)
                                Text(Format.euro(Double(product.points.last?.cents ?? 0) / 100)).font(.title3.weight(.black))
                            }
                            .frame(minHeight: 44)
                            .contentShape(.rect)
                        }
                        .buttonStyle(.plain)
                        if open == index { HistoryView(points: product.points) }
                    }
                    if found.count > Self.limit {
                        Text("En nog \(found.count - Self.limit). Typ meer om preciezer te zoeken.").font(.footnote)
                    }
                }
                .padding(.horizontal, 18)
                .padding(.top, 14)
                .padding(.bottom, 32)
                .frame(maxWidth: .infinity, alignment: .leading)
                .foregroundStyle(Color.aubergine)
                .background(Color.melk, in: TornPaper())
            }
        }
    }
}

struct HistoryView: View {
    let points: [ProductHistory.Point]

    var body: some View {
        let changes = points.enumerated().filter { $0.offset == 0 || $0.element.cents != points[$0.offset - 1].cents }.map(\.element)
        let last = Format.month(points.last?.month ?? "")
        VStack(alignment: .leading, spacing: 8) {
            if points.count == 1 {
                Text("Eén maand gekocht, in \(last). Er is dus nog niets te vergelijken.")
            } else {
                if changes.count > 1 {
                    Chart(points, id: \.month) { point in
                        // A price stays the same until it changes.
                        LineMark(x: .value("Maand", Format.date(ofMonth: point.month)), y: .value("Prijs", point.cents))
                            .interpolationMethod(.stepEnd)
                            .lineStyle(StrokeStyle(lineWidth: 3, lineJoin: .round))
                            .foregroundStyle(Color.radijs)
                    }
                    .chartYScale(domain: .automatic(includesZero: false))
                    .chartXAxis(.hidden)
                    .chartYAxis(.hidden)
                    .frame(height: 80)
                    .accessibilityHidden(true)
                }
                ForEach(Array(changes.enumerated()), id: \.offset) { index, point in
                    HStack {
                        Text(Format.month(point.month, short: true))
                        Spacer()
                        if index > 0 { Text(Format.signedPercent(Double(point.cents) / Double(changes[index - 1].cents) - 1)) }
                        Text(Format.euro(Double(point.cents) / 100)).bold().frame(minWidth: 64, alignment: .trailing)
                    }
                    .accessibilityElement(children: .combine)
                }
                Text("\(changes.count == 1 ? "De prijs veranderde niet. " : "")Laatst gezien in \(last).").font(.footnote)
            }
        }
        .monospacedDigit()
        .padding(.bottom, 12)
    }
}

private struct PriceChart: View {
    let months: [PriceReport.Month]
    let official: [PriceReport.Month]
    let label: String
    @State private var touched: Date?

    /// About four months. The last one is left out, because its label wouldn't fit.
    private var labeled: [Date] {
        stride(from: 0, to: months.count - 1, by: max(1, (months.count + 2) / 4)).map { Format.date(ofMonth: months[$0].month) }
    }

    private var shown: PriceReport.Month {
        guard let touched else { return months[months.count - 1] }
        return months.min {
            abs(Format.date(ofMonth: $0.month).distance(to: touched)) < abs(Format.date(ofMonth: $1.month).distance(to: touched))
        } ?? months[0]
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text("Wat een mandje van € 100 kost").font(.headline)
                Text(Format.month(shown.month))
                legend(label, shown.index, dash: [])
                if !official.isEmpty {
                    // CBS publishes a month only after it ends, so the newest months fall back to the last known figure.
                    let known = official.last { $0.month <= shown.month }
                    legend("CBS", known?.index, month: known?.month == shown.month ? nil : known?.month, dash: [0.1, 6])
                }
            }
            .monospacedDigit()
            Chart {
                ForEach(official, id: \.month) { item in
                    LineMark(x: .value("Maand", Format.date(ofMonth: item.month)), y: .value("Prijs", item.index * 100), series: .value("Lijn", "CBS"))
                        .lineStyle(StrokeStyle(lineWidth: 3, lineCap: .round, dash: [0.1, 6]))
                        .foregroundStyle(Color.melk)
                }
                ForEach(months, id: \.month) { item in
                    LineMark(x: .value("Maand", Format.date(ofMonth: item.month)), y: .value("Prijs", item.index * 100), series: .value("Lijn", label))
                        .lineStyle(StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
                        .foregroundStyle(Color.vla)
                }
                if touched != nil {
                    RuleMark(x: .value("Maand", Format.date(ofMonth: shown.month))).foregroundStyle(Color.melk).lineStyle(StrokeStyle(lineWidth: 1))
                }
                PointMark(x: .value("Maand", Format.date(ofMonth: shown.month)), y: .value("Prijs", shown.index * 100))
                    .symbolSize(130)
                    .foregroundStyle(Color.vla)
            }
            .chartXSelection(value: $touched)
            .chartYScale(domain: .automatic(includesZero: false))
            .chartYAxis {
                AxisMarks(position: .leading, values: .automatic(desiredCount: 4)) { value in
                    AxisGridLine().foregroundStyle(Color.melk.opacity(0.3))
                    AxisValueLabel {
                        if let euros = value.as(Double.self) { Text("€ \(Format.decimal(euros))").foregroundStyle(Color.melk) }
                    }
                }
            }
            .chartXAxis {
                AxisMarks(values: labeled) { value in
                    AxisValueLabel {
                        if let date = value.as(Date.self) {
                            Text(Format.axisMonth(date)).foregroundStyle(Color.melk)
                        }
                    }
                }
            }
            .frame(height: 230)
        }
    }
}

private extension PriceChart {
    /// The month is only named when it differs from the one above the legend.
    func legend(_ name: String, _ index: Double?, month: String? = nil, dash: [CGFloat]) -> some View {
        HStack(spacing: 8) {
            Path { $0.move(to: CGPoint(x: 2, y: 2)); $0.addLine(to: CGPoint(x: 24, y: 2)) }
                .stroke(dash.isEmpty ? Color.vla : Color.melk, style: StrokeStyle(lineWidth: 3, lineCap: .round, dash: dash))
                .frame(width: 26, height: 4)
                .accessibilityHidden(true)
            Text("\(name) \(Text(index.map { Format.euro($0 * 100) } ?? "nog niet bekend").bold())\(month.map { " (\(Format.month($0)))" } ?? "")")
        }
    }
}

private struct CategoryBars: View {
    let categories: [PriceReport.Category]

    var body: some View {
        // The zero line moves along, so that a list with only rises uses the full width.
        let low = min(0, categories.map(\.change).min() ?? 0)
        let high = max(0, categories.map(\.change).max() ?? 0)
        let range = high > low ? high - low : 1
        VStack(alignment: .leading, spacing: 16) {
            Sign(text: "Per schap", size: 40, width: .condensed, maxLines: 1)
            ForEach(categories, id: \.name) { item in
                VStack(alignment: .leading, spacing: 4) {
                    HStack(alignment: .firstTextBaseline) {
                        Text("\(Text(item.name).bold()) (\(Format.products(item.products)))")
                        Spacer(minLength: 12)
                        Text(Format.signedPercent(item.change)).font(.title3.bold()).monospacedDigit()
                    }
                    GeometryReader { space in
                        Rectangle()
                            .fill(item.change > 0 ? Color.vla : Color.sla)
                            .frame(width: space.size.width * abs(item.change) / range)
                            .offset(x: space.size.width * (min(item.change, 0) - low) / range)
                        Rectangle().fill(Color.melk).frame(width: 1).offset(x: space.size.width * -low / range)
                    }
                    .frame(height: 14)
                    .accessibilityHidden(true)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }
}

private struct PriceItems: View {
    private enum Direction { case up, down }
    private static let limit = 12

    let items: [PriceReport.Item]
    @State private var direction = Direction.up
    @State private var showsAll = false

    var body: some View {
        let up = items.filter { $0.to > $0.from }
        let down = Array(items.filter { $0.to < $0.from }.reversed())
        let same = items.count - up.count - down.count
        let list = direction == .up ? up : down
        VStack(alignment: .leading, spacing: 14) {
            Sign(text: "Per product", size: 40, width: .condensed, maxLines: 1)
            HStack {
                Pill(title: "Duurder (\(up.count))", isSelected: direction == .up, fill: .aubergine) { pick(.up) }
                Pill(title: "Goedkoper (\(down.count))", isSelected: direction == .down, fill: .aubergine) { pick(.down) }
            }
            VStack(alignment: .leading, spacing: 18) {
                if list.isEmpty { Text("Geen enkel product werd \(direction == .up ? "duurder" : "goedkoper").") }
                ForEach(Array((showsAll ? list : Array(list.prefix(Self.limit))).enumerated()), id: \.offset) { _, item in
                    row(item)
                }
                if !showsAll, list.count > Self.limit {
                    Button("Toon alle \(list.count)") { showsAll = true }.font(.headline).underline().frame(minHeight: 44)
                }
            }
            .padding(.horizontal, 18)
            .padding(.top, 20)
            .padding(.bottom, 34)
            .frame(maxWidth: .infinity, alignment: .leading)
            .foregroundStyle(Color.aubergine)
            .background(Color.melk, in: TornPaper())
            if same > 0 { Note("\(Format.products(same)) \(same == 1 ? "bleef" : "bleven") even duur.") }
        }
    }

    private func pick(_ new: Direction) {
        direction = new
        showsAll = false
    }

    private func row(_ item: PriceReport.Item) -> some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(item.name).font(.headline)
                Text("\(Format.month(item.since, short: true)) tot \(Format.month(item.until, short: true))").font(.footnote)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            VStack(alignment: .trailing, spacing: 2) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(Format.euro(item.from)).font(.footnote).strikethrough()
                    Text(Format.euro(item.to)).font(.title3.weight(.black))
                }
                Text(Format.signedPercent(item.to / item.from - 1)).font(.footnote.bold())
            }
            .monospacedDigit()
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(item.name), van \(Format.euro(item.from)) naar \(Format.euro(item.to))")
    }
}
