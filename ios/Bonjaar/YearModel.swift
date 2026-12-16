import Foundation
import Observation

enum CollectProblem: String {
    case login, blocked, unavailable, empty

    var message: String {
        switch self {
        case .login: "Je bent niet meer ingelogd bij Albert Heijn. Begin opnieuw en log weer in."
        case .blocked: "Albert Heijn laat ons even niet door. Probeer het over een uur opnieuw."
        case .unavailable: "Je bonnen konden niet worden geladen. Controleer je internet en probeer het opnieuw."
        case .empty: "Geen bonnen gevonden voor dit jaar. Alleen aankopen waarbij je je Bonuskaart scande tellen mee."
        }
    }
}

@MainActor
@Observable
final class YearModel {
    enum Stage {
        case start(CollectProblem?)
        case shop
        case story(WrappedStats, isExample: Bool)
    }

    private(set) var stage: Stage = .start(nil)
    /// Nil until the visitor is logged in and the receipts are being read.
    private(set) var progress: Double?

    var year: Int
    let years: [Int]

    private let engine = StatsEngine()

    init() {
        let now = Calendar(identifier: .gregorian).dateComponents([.year, .month], from: .now)
        let current = now.year!
        years = [current, current - 1]
        // Until December, the last complete year makes the better story.
        year = now.month == 12 ? current : current - 1
    }

    func openShop() {
        progress = nil
        stage = .shop
    }

    func restart() { stage = .start(nil) }

    func openExample() {
        if let stats = engine.example() { stage = .story(stats, isExample: true) }
    }

    func report(_ event: CollectEvent) {
        guard case .shop = stage else { return }
        switch event {
        case .progress(let value): progress = value
        case .failed(let problem): stage = .start(problem)
        case .done(let payload):
            do {
                if let stats = try engine.stats(for: payload) {
                    stage = .story(stats, isExample: false)
                } else {
                    stage = .start(.empty)
                }
            } catch {
                stage = .start(.unavailable)
            }
        }
    }
}

enum CollectEvent {
    case progress(Double)
    case failed(CollectProblem)
    /// The payload as JSON, in the shape of lib/wrapped/types.ts.
    case done(String)
}
