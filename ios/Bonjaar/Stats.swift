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
    let persona: Persona
}

/// See YearSummary in lib/wrapped/archive.ts.
struct YearSummary: Decodable, Identifiable {
    let year: Int
    let visits: Int
    let spent: Double
    let since: String?

    var id: Int { year }
}

/// Runs the website's own statistics code, so both always show the same numbers.
@MainActor
final class StatsEngine {
    struct ScriptError: Error {}

    private lazy var context: JSContext? = {
        guard let file = Bundle.main.url(forResource: "wrapped", withExtension: "js"),
              let script = try? String(contentsOf: file, encoding: .utf8)
        else { return nil }
        let context = JSContext()
        context?.evaluateScript(script)
        return context
    }()

    /// Returns nil when there are no receipts for the year.
    func stats(for year: Int, in receipts: [SavedReceipt]) throws -> WrappedStats? {
        try run(
            "(json, year) => JSON.stringify(computeStats(payloadForYear(JSON.parse(json), year)))",
            with: [json(receipts), year]
        )
    }

    func years(in receipts: [SavedReceipt]) throws -> [YearSummary] {
        try run("(json) => JSON.stringify(summarizeYears(JSON.parse(json)))", with: [json(receipts)])
    }

    func example() -> WrappedStats? {
        try? run("() => JSON.stringify(computeStats(samplePayload()))", with: []) as WrappedStats?
    }

    private func json(_ receipts: [SavedReceipt]) throws -> String {
        String(decoding: try JSONEncoder().encode(receipts), as: UTF8.self)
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

    static func number(_ value: Int) -> String { value.formatted(.number.locale(dutch)) }
    static func decimal(_ value: Double) -> String {
        value.formatted(.number.precision(.fractionLength(0...1)).locale(dutch))
    }
    static func euro(_ value: Double, cents: Bool = true) -> String {
        value.formatted(.currency(code: "EUR").precision(.fractionLength(cents ? 2 : 0)).locale(dutch))
    }
    static func percent(_ share: Double) -> String { "\(Int((share * 100).rounded()))%" }

    static func day(_ iso: String) -> String {
        let strategies = [true, false].map { Date.ISO8601FormatStyle(includingFractionalSeconds: $0) }
        guard let date = strategies.lazy.compactMap({ try? $0.parse(iso) }).first else { return "" }
        return day(date)
    }

    static func day(_ date: Date) -> String {
        var style = Date.FormatStyle.dateTime.day().month(.wide).locale(dutch)
        style.timeZone = TimeZone(identifier: "Europe/Amsterdam")!
        return date.formatted(style)
    }
}
