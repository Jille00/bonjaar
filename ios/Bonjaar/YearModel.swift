import Foundation
import Observation

enum CollectProblem: String {
    case login, blocked, unavailable, storage, empty

    var message: String {
        switch self {
        case .login: "Je bent niet meer ingelogd bij Albert Heijn. Probeer het opnieuw en log weer in."
        case .blocked: "Albert Heijn laat ons even niet door. Probeer het over een uur opnieuw."
        case .unavailable: "Niet alles kon worden geladen. Controleer je internet en probeer het opnieuw."
        case .storage: "Je bonnen konden niet worden bewaard. Maak ruimte vrij op je telefoon en probeer het opnieuw."
        case .empty: "Geen bonnen gevonden. Alleen aankopen waarbij je je Bonuskaart scande tellen mee."
        }
    }
}

enum CollectEvent {
    case progress(Double)
    case batch([SavedReceipt])
    case stores([String: SavedReceipt.Store])
    case products([ProductDetail])
    case failed(CollectProblem)
    case done(missing: Int)
}

@MainActor
@Observable
final class YearModel {
    enum Stage {
        case home
        case shop
        case story(WrappedStats, isExample: Bool)
    }

    private(set) var stage: Stage = .home
    private(set) var years: [YearSummary] = []
    private(set) var problem: CollectProblem?
    /// Nil until the visitor is logged in and the receipts are being read.
    private(set) var progress: Double?
    /// How many receipts the last import added, to confirm that it worked.
    private(set) var added: Int?

    private let archive = ReceiptArchive()
    private let engine = StatsEngine()

    var savedIds: [String] { archive.receipts.map(\.id) }
    var productIds: [Int] { archive.productIds }
    var isComplete: Bool { archive.isComplete }
    var updatedAt: Date? { archive.updatedAt }
    var missing: Int { archive.missing }

    init() { refreshYears() }

    private func refreshYears() {
        years = archive.receipts.isEmpty ? [] : (try? engine.years(in: archive.receipts)) ?? []
    }

    func openShop() {
        progress = nil
        problem = nil
        added = nil
        stage = .shop
    }

    func goHome() { stage = .home }

    func open(_ year: YearSummary) {
        if let stats = try? engine.stats(for: year.year, in: archive.receipts) {
            stage = .story(stats, isExample: false)
        }
    }

    func stats(for year: Int) -> WrappedStats? { (try? engine.stats(for: year, in: archive.receipts)) ?? nil }

    func openExample() {
        if let stats = engine.example() { stage = .story(stats, isExample: true) }
    }

    func prices(for year: Int?) -> PriceReport? { (try? engine.prices(for: year, in: archive.receipts)) ?? nil }

    func products(for year: Int?) -> [ProductHistory] {
        (try? engine.productHistories(for: year, in: archive.receipts)) ?? []
    }

    func insights(for year: Int?) -> Insights? { try? engine.insights(for: year, in: archive.receipts) }

    /// Newest first.
    func receipts(for year: Int?) -> [SavedReceipt] {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/Amsterdam")!
        return archive.receipts
            .compactMap { receipt in Format.date(receipt.date).map { (receipt, $0) } }
            .filter { year == nil || calendar.component(.year, from: $0.1) == year }
            .sorted { $0.1 > $1.1 }
            .map(\.0)
    }

    func examplePrices() -> PriceReport? { engine.examplePrices() }

    func exampleProducts() -> [ProductHistory] { engine.exampleProducts() }

    func align(_ months: [PriceReport.Month], with official: [PriceReport.Month]) -> OfficialPrices? {
        engine.align(months, with: official)
    }

    /// The four leaderboard scores of every saved year, for groups of friends.
    func scoresByYear() -> [String: [String: Double]] {
        var scores: [String: [String: Double]] = [:]
        for year in years {
            guard let stats = try? engine.stats(for: year.year, in: archive.receipts) else { continue }
            scores[String(year.year)] = Board.scores(in: stats)
        }
        return scores
    }

    /// Empty until everything is imported, because every month is shared once.
    func pricesToShare() -> [PricePoint] {
        isComplete ? (try? engine.pricesToShare(from: archive.receipts)) ?? [] : []
    }

    func clear() {
        do {
            try archive.clear()
            problem = nil
        } catch {
            problem = .storage
        }
        added = nil
        refreshYears()
    }

    func report(_ event: CollectEvent) {
        guard case .shop = stage else { return }
        switch event {
        case .progress(let value):
            progress = value
        case .batch(let receipts):
            do {
                try archive.add(receipts)
                added = (added ?? 0) + receipts.count
            } catch {
                finish(with: .storage)
            }
        case .stores(let stores):
            do { try archive.addStores(stores) } catch { finish(with: .storage) }
        case .products(let details):
            do { try archive.addDetails(details) } catch { finish(with: .storage) }
        case .failed(let problem):
            finish(with: problem)
        case .done(let missing):
            do {
                try archive.finish(missing: missing)
                added = added ?? 0
                finish(with: archive.receipts.isEmpty ? .empty : nil)
            } catch {
                finish(with: .storage)
            }
        }
    }

    /// Also after a problem: whatever was saved before it can already be viewed.
    private func finish(with problem: CollectProblem?) {
        self.problem = problem
        refreshYears()
        stage = .home
    }
}
