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
    /// A random key makes sure that every month counts once. It differs from the one of the leaderboard.
    private struct Sharing: Codable { let key: String; var months: [String] }

    static let shared = PricePool()

    private let storage = UserDefaults.standard
    private var sharing: Sharing? {
        didSet { storage.set(sharing.flatMap { try? JSONEncoder().encode($0) }, forKey: "prijzen") }
    }

    private init() {
        sharing = storage.data(forKey: "prijzen").flatMap { try? JSONDecoder().decode(Sharing.self, from: $0) }
    }

    func notYetShared(_ points: [PricePoint]) -> [PricePoint] {
        let months = Set(sharing?.months ?? [])
        return points.filter { !months.contains($0.month) }
    }

    func load(year: Int?) async throws -> SharedPrices {
        let query = year.map { [URLQueryItem(name: "year", value: String($0))] } ?? []
        return try JSONDecoder().decode(SharedPrices.self, from: await call("GET", query: query))
    }

    func share(_ points: [PricePoint]) async throws {
        // Saved first, so that a lost answer doesn't make someone count twice.
        let current = sharing ?? Sharing(key: UUID().uuidString.lowercased(), months: [])
        sharing = current
        for (year, points) in Dictionary(grouping: points, by: { $0.month.prefix(4) }).sorted(by: { $0.key < $1.key }) {
            let body: [String: Any] = ["key": current.key, "year": Int(year) ?? 0, "points": points.map(\.json)]
            let reply = try JSONDecoder().decode(Reply.self, from: await call("POST", body: body))
            sharing?.months = reply.months
        }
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
    @State private var shared: SharedPrices?
    @State private var problem: String?

    init(year: Int?, isExample: Bool) {
        self.isExample = isExample
        _year = State(initialValue: isExample ? nil : year)
    }

    private struct Request: Equatable { let source: Source; let year: Int? }

    private var years: [Int] {
        guard source == .everyone else { return model.years.map(\.year) }
        let latest = Calendar.current.component(.year, from: .now)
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
            PriceReportView(report: mine, subject: "Je vaste boodschappen")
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
                PriceReportView(report: report, subject: "Boodschappen")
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
            mine = isExample ? model.examplePrices() : model.prices(for: year)
            return
        }
        problem = nil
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
        .task { points = PricePool.shared.notYetShared(model.pricesToShare()) }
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
    let subject: String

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
            if report.months.count > 1 { PriceChart(months: report.months) }
            if report.categories.count > 1 { CategoryBars(categories: report.categories) }
            PriceItems(items: report.items)
        }
    }
}

private struct PriceChart: View {
    let months: [PriceReport.Month]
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
            VStack(alignment: .leading, spacing: 2) {
                Text("Wat een mandje van € 100 kost").font(.headline)
                Text("\(Format.month(shown.month)): \(Text(Format.euro(shown.index * 100)).bold())").monospacedDigit()
            }
            Chart {
                ForEach(months, id: \.month) { item in
                    LineMark(x: .value("Maand", Format.date(ofMonth: item.month)), y: .value("Prijs", item.index * 100))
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
