import Foundation
import Observation

enum CollectProblem: String {
    case login, blocked, unavailable, storage, empty, locked, damaged, statistics

    var message: String {
        switch self {
        case .login: "Je bent niet meer ingelogd bij Albert Heijn. Probeer het opnieuw en log weer in."
        case .blocked: "Albert Heijn laat ons even niet door. Probeer het over een uur opnieuw."
        case .unavailable: "Niet alles kon worden geladen. Controleer je internet en probeer het opnieuw."
        case .storage: "Je bonnen konden niet worden bewaard. Maak ruimte vrij op je telefoon en probeer het opnieuw."
        case .empty: "Geen bonnen gevonden. Alleen aankopen waarbij je je Bonuskaart scande tellen mee."
        case .locked: "Je bewaarde bonnen zijn nu niet te openen. Ontgrendel je telefoon en open de app opnieuw."
        case .damaged: "Je eerder bewaarde bonnen konden niet worden gelezen. Haal ze opnieuw op."
        case .statistics: "Je bonnen staan op je telefoon, maar je overzicht kon niet worden gemaakt. Kijk of er een update van de app is."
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

    /// What the import that is running now can skip, and what it should look up. Set once at its start.
    private(set) var savedIds: [String] = []
    private(set) var productIds: [Int] = []
    /// Also true when the years couldn't be calculated.
    private(set) var hasReceipts = false
    private(set) var isLocked = false
    private var refresh: Task<Void, Never>?

    var isComplete: Bool { archive.isComplete }
    var updatedAt: Date? { archive.updatedAt }
    var missing: Int { archive.missing }

    init() { showArchive() }

    private func showArchive() {
        isLocked = archive.isLocked
        if archive.isLocked { problem = .locked } else if archive.isDamaged { problem = .damaged }
        refreshYears()
    }

    /// The phone was locked when the app started, and may not be anymore.
    func unlock() {
        guard isLocked else { return }
        problem = nil
        archive.load()
        showArchive()
    }

    private func refreshYears() {
        hasReceipts = !archive.receipts.isEmpty
        refresh?.cancel()
        guard hasReceipts else {
            years = []
            return
        }
        refresh = Task {
            let found = await calculate { try await $0.years() }
            guard !Task.isCancelled else { return }
            years = found ?? []
            if found == nil { problem = problem ?? .statistics }
        }
    }

    /// Runs something about the saved receipts. Returns nil when it fails.
    private func calculate<Result: Sendable>(_ work: (StatsEngine) async throws -> Result) async -> Result? {
        do {
            try await engine.use(archive.receipts, version: archive.version)
            return try await work(engine)
        } catch {
            return nil
        }
    }

    func openShop() {
        unlock()
        guard !isLocked else { return }
        savedIds = archive.receipts.filter { $0.isPartial != true }.map(\.id)
        productIds = archive.productIds
        progress = nil
        problem = nil
        added = nil
        stage = .shop
    }

    /// Also stops an import. What it saved until then is there to see.
    func goHome() {
        let wasImporting = if case .shop = stage { true } else { false }
        stage = .home
        if wasImporting { refreshYears() }
    }

    func open(_ year: YearSummary) {
        Task {
            let stats = await stats(for: year.year)
            guard case .home = stage else { return }
            if let stats { stage = .story(stats, isExample: false) } else { problem = .statistics }
        }
    }

    func stats(for year: Int) async -> WrappedStats? { await calculate { try await $0.stats(for: year) } ?? nil }

    func openExample() {
        Task {
            let stats = await engine.example()
            guard case .home = stage else { return }
            if let stats { stage = .story(stats, isExample: true) } else { problem = .statistics }
        }
    }

    func prices(for year: Int?) async -> PriceReport? { await calculate { try await $0.prices(for: year) } ?? nil }

    func products(for year: Int?) async -> [ProductHistory] {
        await calculate { try await $0.productHistories(for: year) } ?? []
    }

    /// Nil only when something went wrong.
    func insights(for year: Int?) async -> Insights? { await calculate { try await $0.insights(for: year) } }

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

    func examplePrices() async -> PriceReport? { await engine.examplePrices() }

    func exampleProducts() async -> [ProductHistory] { await engine.exampleProducts() }

    func align(_ months: [PriceReport.Month], with official: [PriceReport.Month]) async -> OfficialPrices? {
        await engine.align(months, with: official)
    }

    /// The seven leaderboard scores of every saved year, for groups of friends.
    func scoresByYear() async -> [String: [String: Double]] {
        var scores: [String: [String: Double]] = [:]
        for year in years {
            guard let stats = await stats(for: year.year) else { continue }
            scores[String(year.year)] = Board.scores(in: stats)
        }
        return scores
    }

    /// Empty until everything is imported, because every month is shared once.
    func pricesToShare() async -> [PricePoint] {
        isComplete ? await calculate { try await $0.pricesToShare() } ?? [] : []
    }

    func clear() {
        do {
            try archive.clear()
            problem = nil
        } catch {
            problem = .storage
        }
        isLocked = archive.isLocked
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
                added = (added ?? 0) + (try archive.add(receipts))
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
