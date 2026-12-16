import Foundation
import JavaScriptCore

/// The result of computeStats in lib/wrapped/stats.ts. See types.ts for what each field means.
struct WrappedStats: Decodable {
    struct Month: Decodable { let name: String; let visits: Int }
    struct Product: Decodable { let name: String; let quantity: Double }
    struct Category: Decodable { let name: String; let share: Double }
    struct BiggestReceipt: Decodable { let total: Double; let date: String }
    struct Persona: Decodable { let name: String; let reason: String }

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
    let persona: Persona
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
    func stats(for payload: String) throws -> WrappedStats? {
        try run("(json) => JSON.stringify(computeStats(JSON.parse(json)))", with: [payload])
    }

    func example() -> WrappedStats? {
        try? run("() => JSON.stringify(computeStats(samplePayload()))", with: [])
    }

    private func run(_ function: String, with arguments: [Any]) throws -> WrappedStats? {
        guard let context else { throw ScriptError() }
        context.exception = nil
        let result = context.evaluateScript("(\(function))")?.call(withArguments: arguments)
        guard context.exception == nil, let json = result?.toString() else { throw ScriptError() }
        return try JSONDecoder().decode(WrappedStats?.self, from: Data(json.utf8))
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
        var style = Date.FormatStyle.dateTime.day().month(.wide).locale(dutch)
        style.timeZone = TimeZone(identifier: "Europe/Amsterdam")!
        return date.formatted(style)
    }
}
