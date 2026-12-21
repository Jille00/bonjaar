import Foundation
import JavaScriptCore

/// The result of computeStats in lib/wrapped/stats.ts. See types.ts for what each field means.
struct WrappedStats: Decodable {
    struct Month: Decodable { let name: String; let visits: Int }
    struct Product: Decodable { let name: String; let quantity: Double }
    struct Category: Decodable { let name: String; let share: Double }
    struct BiggestReceipt: Decodable { let total: Double; let date: String }
    struct Persona: Decodable { let name: String; let reason: String }
    struct Stores: Decodable {
        struct Favorite: Decodable { let street: String; let city: String; let visits: Int }
        struct Dot: Decodable { let x: Double; let y: Double; let visits: Int }
        let count: Int
        let favorite: Favorite
        let dots: [Dot]
        let offMap: Int
    }
    struct PriceChange: Decodable { let name: String; let from: Double; let to: Double }
    struct Prices: Decodable {
        let change: Double
        let products: Int
        let up: PriceChange?
        let down: PriceChange?
    }

    struct Choices: Decodable {
        let bags: Double
        let organicShare: Double
        let goodScoreShare: Double?
    }

    /// Pairs hold last year's number first and this year's second.
    struct Comparison: Decodable {
        let until: String
        let visits: [Double]
        let spent: [Double]
        let averageReceipt: [Double]
        let savedShare: [Double]?
        let uniqueProducts: [Double]?
        let started: [String]?
        let stopped: [String]?
    }

    let year: Int
    let missing: Int
    let visits: Int
    let daysBetweenVisits: Double
    let busiestMonth: Month
    let visitsChange: Int?
    let hours: [Int]
    let topWeekday: String
    let topHour: Int
    let topProducts: [Product]
    let uniqueProducts: Int
    let categories: [Category]
    let spent: Double
    let averageReceipt: Double
    let biggestReceipt: BiggestReceipt
    let saved: Double
    let savedShare: Double
    let stores: Stores?
    let prices: Prices?
    let choices: Choices
    let comparison: Comparison?
    let persona: Persona
}

/// See PriceReport in lib/wrapped/types.ts. Months look like "2026-03".
struct PriceReport: Decodable {
    struct Month: Codable { let month: String; let index: Double }
    struct Category: Decodable { let name: String; let change: Double; let products: Int }
    struct Item: Decodable { let name: String; let from: Double; let to: Double; let since: String; let until: String; let points: [ProductHistory.Point] }
    let change: Double
    let extra: Double?
    let months: [Month]
    let categories: [Category]
    let items: [Item]
}

/// The last known price of every month in which a product was seen, oldest first.
struct ProductHistory: Decodable {
    struct Point: Decodable { let month: String; let cents: Int }
    let name: String
    let points: [Point]
}

/// Food prices according to Statistics Netherlands. See OfficialPrices in lib/wrapped/types.ts.
struct OfficialPrices: Decodable {
    let months: [PriceReport.Month]
    let until: String
    let change: Double
    let ownChange: Double
}

/// One price that someone shares. See pricesToShare in lib/wrapped/prices.ts.
struct PricePoint: Decodable {
    let id: Int
    let name: String
    let category: String?
    let month: String
    let cents: Int

    var json: [String: Any] {
        ["id": id, "name": name, "category": category ?? NSNull(), "month": month, "cents": cents]
    }
}

/// See Insights in lib/wrapped/types.ts.
struct Insights: Decodable {
    struct Month: Decodable { let month: String; let spent: Double; let visits: Int }
    struct Category: Decodable { let name: String; let spent: Double; let share: Double }
    struct Store: Decodable { let street: String; let city: String; let spent: Double; let visits: Int }
    struct History: Decodable {
        /// "stuk", "kilo" or "liter".
        let unit: String
        let approximate: Bool
        let points: [ProductHistory.Point]
    }
    struct Product: Decodable {
        let name: String
        let category: String?
        let size: String?
        let brand: String?
        let organic: Bool
        let nutriScore: String?
        let quantity: Double
        let spent: Double
        let receipts: Int
        let first: String
        let last: String
        let history: History
    }
    struct NutriScore: Decodable { let products: Int; let shares: [String: Double] }
    struct Bags: Decodable { let count: Double; let spent: Double }
    struct Organic: Decodable { let products: Int; let share: Double; let spent: Double; let spentShare: Double }

    let visits: Int
    let spent: Double
    let saved: Double
    let months: [Month]
    let categories: [Category]
    let uncategorized: Double
    let brands: [Category]
    let stores: [Store]
    let products: [Product]
    let bags: Bags
    let deposit: Double
    let organic: Organic?
    let nutriScore: NutriScore?
    let detailed: Bool
}

/// See YearSummary in lib/wrapped/archive.ts.
struct YearSummary: Decodable, Identifiable {
    let year: Int
    let visits: Int
    let spent: Double
    let since: String?

    var id: Int { year }
}

/// Runs the website's own statistics code, so both always show the same numbers. An actor, because the
/// calculations take a moment with many receipts and would keep the screen waiting.
actor StatsEngine {
    struct ScriptError: Error {}

    /// The version of the receipts that the script has now.
    private var version: Int?

    private lazy var context: JSContext? = {
        guard let file = Bundle.main.url(forResource: "wrapped", withExtension: "js"),
              let script = try? String(contentsOf: file, encoding: .utf8)
        else { return nil }
        let context = JSContext()
        context?.evaluateScript(script)
        return context?.exception == nil ? context : nil
    }()

    /// Hands over the receipts that everything below is about. Does nothing when the script has them already.
    func use(_ receipts: [SavedReceipt], version: Int) throws {
        guard version != self.version else { return }
        let json = String(decoding: try JSONEncoder().encode(receipts), as: UTF8.self)
        let _: Int = try run("(json) => String((globalThis.saved = withDate(JSON.parse(json))).length)", with: [json])
        self.version = version
    }

    /// Returns nil when there are no receipts for the year.
    func stats(for year: Int) throws -> WrappedStats? {
        try run("(year) => JSON.stringify(computeStats(payloadForYear(saved, year)))", with: [year])
    }

    func years() throws -> [YearSummary] {
        try run("() => JSON.stringify(summarizeYears(saved))", with: [])
    }

    func example() -> WrappedStats? {
        try? run("() => JSON.stringify(computeStats(samplePayload()))", with: []) as WrappedStats?
    }

    /// Of one year, or of all years together. Returns nil with too little to compare.
    func prices(for year: Int?) throws -> PriceReport? {
        try run(inPeriod("comparePrices"), with: [year ?? 0])
    }

    func productHistories(for year: Int?) throws -> [ProductHistory] {
        try run(inPeriod("productHistories"), with: [year ?? 0])
    }

    /// Of one year, or of all years together.
    func insights(for year: Int?) throws -> Insights {
        try run(inPeriod("summarizePurchases"), with: [year ?? 0])
    }

    private func inPeriod(_ function: String) -> String {
        "(year) => JSON.stringify(\(function)(year ? payloadForYear(saved, year).receipts : saved))"
    }

    /// Returns nil when the official figures don't cover the same months.
    func align(_ months: [PriceReport.Month], with official: [PriceReport.Month]) -> OfficialPrices? {
        let json = { String(decoding: (try? JSONEncoder().encode($0 as [PriceReport.Month])) ?? Data(), as: UTF8.self) }
        return try? run(
            "(months, official) => JSON.stringify(alignOfficial(JSON.parse(months), JSON.parse(official)))",
            with: [json(months), json(official)]
        ) as OfficialPrices?
    }

    func pricesToShare() throws -> [PricePoint] {
        try run("(now) => JSON.stringify(pricesToShare(saved, now))", with: [Date.now.ISO8601Format()])
    }

    func examplePrices() -> PriceReport? {
        try? run("() => JSON.stringify(comparePrices(samplePayload().receipts))", with: []) as PriceReport?
    }

    func exampleProducts() -> [ProductHistory] {
        (try? run("() => JSON.stringify(productHistories(samplePayload().receipts))", with: [])) ?? []
    }

    private func run<Result: Decodable>(_ function: String, with arguments: [Any]) throws -> Result {
        guard let context else { throw ScriptError() }
        context.exception = nil
        let result = context.evaluateScript("(\(function))")?.call(withArguments: arguments)
        guard context.exception == nil, let json = result?.toString() else { throw ScriptError() }
        return try JSONDecoder().decode(Result.self, from: Data(json.utf8))
    }
}

enum Format {
    private static let dutch = Locale(identifier: "nl_NL")
    /// The phone can use another calendar, where this year is 2569.
    static let calendar: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/Amsterdam")!
        return calendar
    }()
    private static let dateStyle = Date.FormatStyle(locale: dutch, calendar: calendar, timeZone: calendar.timeZone)

    /// Without decimals. Int() crashes on numbers that don't fit, and those can come from the server.
    static func whole(_ value: Double) -> Int { Int(exactly: value.rounded(.towardZero)) ?? 0 }

    static func number(_ value: Int) -> String { value.formatted(.number.locale(dutch)) }
    static func decimal(_ value: Double) -> String {
        value.formatted(.number.precision(.fractionLength(0...1)).rounded(rule: .toNearestOrAwayFromZero).locale(dutch))
    }
    static func euro(_ value: Double, cents: Bool = true) -> String {
        value.formatted(
            .currency(code: "EUR").precision(.fractionLength(cents ? 2 : 0))
                .rounded(rule: .toNearestOrAwayFromZero).locale(dutch)
        )
    }
    static func percent(_ share: Double) -> String { "\(whole((share * 100).rounded()))%" }

    static func signedPercent(_ change: Double) -> String {
        let size = decimal(abs(change * 100))
        return size == "0" ? "0%" : "\(change > 0 ? "+" : "−")\(size)%"
    }

    /// Such as "Je vaste boodschappen werden 3,1% duurder".
    static func priceHeadline(_ subject: String, _ change: Double) -> String {
        let size = decimal(abs(change * 100))
        return size == "0" ? "\(subject) bleven even duur" : "\(subject) werden \(size)% \(change > 0 ? "duurder" : "goedkoper")"
    }

    /// Such as "3,1% duurder".
    static func movement(_ change: Double) -> String {
        let size = decimal(abs(change * 100))
        return size == "0" ? "even duur" : "\(size)% \(change > 0 ? "duurder" : "goedkoper")"
    }

    static func products(_ count: Int) -> String { count == 1 ? "1 product" : "\(number(count)) producten" }

    /// The middle of a month such as "2026-03".
    static func date(ofMonth month: String) -> Date {
        (try? Date.ISO8601FormatStyle().parse("\(month)-15T12:00:00Z")) ?? .distantPast
    }

    static func month(_ month: String, short: Bool = false) -> String {
        date(ofMonth: month).formatted(dateStyle.month(short ? .abbreviated : .wide).year())
    }

    /// Such as "jul ’26".
    static func axisMonth(_ date: Date) -> String {
        "\(date.formatted(dateStyle.month(.abbreviated))) ’\(date.formatted(dateStyle.year(.twoDigits)))"
    }

    static func day(_ iso: String) -> String {
        guard let date = date(iso) else { return "" }
        return day(date)
    }

    static func date(_ iso: String) -> Date? {
        [true, false].lazy.compactMap { try? Date.ISO8601FormatStyle(includingFractionalSeconds: $0).parse(iso) }.first
    }

    /// Such as "12 maart 2026".
    static func fullDay(_ iso: String) -> String {
        guard let date = date(iso) else { return "" }
        return date.formatted(dateStyle.day().month(.wide).year())
    }

    static func day(_ date: Date) -> String { date.formatted(dateStyle.day().month(.wide)) }
}
