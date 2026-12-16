import Observation
import SwiftUI

/// The same answers as lib/leaderboard/rules.ts on the website.
struct Leaderboard: Decodable {
    struct Row: Decodable, Identifiable { let id: String; let name: String; let rank: Int; let score: Double }
    let year: Int
    let people: Int
    let boards: [String: [Row]]
    let mine: [String: Int]?
}

enum Board: String, CaseIterable, Identifiable {
    case visits, stores, savedShare, uniqueProducts

    var id: String { rawValue }

    var label: String {
        switch self {
        case .visits: "Aan de kassa"
        case .stores: "Winkels"
        case .savedShare: "Korting"
        case .uniqueProducts: "Producten"
        }
    }

    func format(_ score: Double) -> String {
        let count = Format.number(Int(score))
        return switch self {
        case .visits: "\(count) keer"
        case .stores: score == 1 ? "1 winkel" : "\(count) winkels"
        case .savedShare: Format.percent(score)
        case .uniqueProducts: score == 1 ? "1 soort" : "\(count) soorten"
        }
    }

    func score(in stats: WrappedStats) -> Double {
        switch self {
        case .visits: Double(stats.visits)
        case .stores: Double(stats.stores?.count ?? 0)
        case .savedShare: stats.savedShare
        case .uniqueProducts: Double(stats.uniqueProducts)
        }
    }
}

struct LeaderboardProblem: LocalizedError {
    let code: String

    var errorDescription: String? {
        switch code {
        case "invalid": "Deze scores kunnen we niet plaatsen. Haal nieuwe bonnen op en probeer het nog eens."
        case "name": "Deze naam kan niet. Gebruik 2 tot 20 letters, cijfers of spaties, en houd het netjes."
        case "taken": "Deze naam is al bezet. Kies een andere."
        case "busy": "Dat waren veel pogingen. Probeer het over een uur opnieuw."
        default: "De ranglijst is even niet bereikbaar. Probeer het later opnieuw."
        }
    }
}

/// Talks to the leaderboard on the website. Only the chosen name and four scores are ever sent.
@MainActor
@Observable
final class LeaderboardClient {
    /// Whoever has the key can change or remove the entry, so it stays on this phone.
    private struct Membership: Codable { let key: String; let id: String; let name: String }
    private struct Joined: Decodable { let id: String }
    private struct Failure: Decodable { let problem: String }
    private struct Reply: Decodable {}

    static let shared = LeaderboardClient()

    private let address: URL = {
        #if DEBUG
        if let local = UserDefaults.standard.string(forKey: "site").flatMap(URL.init) { return local }
        #endif
        return URL(string: "https://bonjaar.vercel.app")!
    }()
    private let storage = UserDefaults.standard
    private var membership: Membership? {
        didSet { storage.set(membership.flatMap { try? JSONEncoder().encode($0) }, forKey: "ranglijst") }
    }
    /// Names that this person reported. They stay out of sight on this phone.
    private(set) var reported: Set<String> {
        didSet { storage.set(Array(reported), forKey: "gemeld") }
    }

    var name: String? { membership?.name }
    var id: String? { membership?.id }

    private init() {
        membership = storage.data(forKey: "ranglijst").flatMap { try? JSONDecoder().decode(Membership.self, from: $0) }
        reported = Set(storage.stringArray(forKey: "gemeld") ?? [])
    }

    func load(year: Int?) async throws -> Leaderboard {
        var query: [URLQueryItem] = []
        if let year { query.append(URLQueryItem(name: "year", value: String(year))) }
        if let id { query.append(URLQueryItem(name: "id", value: id)) }
        return try await JSONDecoder().decode(Leaderboard.self, from: call("GET", query: query))
    }

    func join(name: String, stats: WrappedStats) async throws -> Leaderboard {
        let key = membership?.key ?? UUID().uuidString.lowercased()
        let scores = Dictionary(uniqueKeysWithValues: Board.allCases.map { ($0.rawValue, $0.score(in: stats)) })
        let data = try await call("POST", body: ["key": key, "year": stats.year, "name": name, "scores": scores])
        membership = Membership(key: key, id: try JSONDecoder().decode(Joined.self, from: data).id, name: name)
        return try JSONDecoder().decode(Leaderboard.self, from: data)
    }

    func leave() async throws {
        if let membership { _ = try await call("DELETE", body: ["key": membership.key]) }
        membership = nil
    }

    func report(_ row: Leaderboard.Row, year: Int) async throws {
        _ = try await call("POST", path: "/meld", body: ["year": year, "id": row.id])
        reported.insert(row.id)
    }

    private func call(
        _ method: String, path: String = "", query: [URLQueryItem] = [], body: [String: Any]? = nil
    ) async throws -> Data {
        var request = URLRequest(url: address.appending(path: "api/ranglijst\(path)").appending(queryItems: query))
        request.httpMethod = method
        request.cachePolicy = .reloadIgnoringLocalCacheData
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "content-type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        guard let (data, response) = try? await URLSession.shared.data(for: request) else {
            throw LeaderboardProblem(code: "unavailable")
        }
        guard (response as? HTTPURLResponse)?.statusCode == 200 else {
            let problem = try? JSONDecoder().decode(Failure.self, from: data).problem
            throw LeaderboardProblem(code: problem ?? "unavailable")
        }
        return data
    }
}

/// The story slide. Taking part happens in a sheet, so the keyboard doesn't squeeze the story.
struct LeaderboardSlide: View {
    let stats: WrappedStats
    let isExample: Bool
    @State private var isOpen = false
    @State private var mine: [String: Int]?
    private let client = LeaderboardClient.shared

    var body: some View {
        Sign(text: mine == nil ? "Hoe sta jij ervoor?" : "Je staat op de ranglijst", size: 72, maxLines: 2)
        ScoreGrid(stats: stats, mine: mine)
        Button { isOpen = true } label: {
            MainButtonLabel(title: isExample || mine != nil ? "Bekijk de ranglijst" : "Doe mee")
        }
        .sheet(isPresented: $isOpen) {
            LeaderboardView(year: stats.year, stats: isExample ? nil : stats) { mine = $0 }
        }
        .task {
            guard !isExample, client.id != nil else { return }
            mine = try? await client.load(year: stats.year).mine
        }
    }
}

private struct ScoreGrid: View {
    let stats: WrappedStats
    let mine: [String: Int]?

    var body: some View {
        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], alignment: .leading, spacing: 18) {
            ForEach(Board.allCases) { board in
                VStack(alignment: .leading, spacing: 2) {
                    Text(board.label).font(.headline)
                    if let rank = mine?[board.rawValue] {
                        Text("\(rank)e").font(.system(size: 40, weight: .black))
                        Text(board.format(board.score(in: stats)))
                    } else {
                        Text(board.format(board.score(in: stats))).font(.title2.weight(.black))
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityElement(children: .combine)
            }
        }
    }
}

struct LeaderboardView: View {
    /// The year to start with. Without one, the website picks the latest.
    let year: Int?
    /// Set when people come from their own story, so that they can take part.
    var stats: WrappedStats?
    var onChange: ([String: Int]?) -> Void = { _ in }

    @Environment(\.dismiss) private var dismiss
    @State private var data: Leaderboard?
    @State private var board = Board.visits
    @State private var name = ""
    @State private var problem: String?
    @State private var isBusy = false
    @State private var isLeaving = false
    @FocusState private var isTyping: Bool
    private let client = LeaderboardClient.shared

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack(alignment: .top) {
                    Sign(text: "Ranglijst", size: 64, width: .condensed, maxLines: 1, available: 260)
                    Spacer()
                    Button("Sluit") { dismiss() }.font(.headline).frame(minHeight: 44)
                }
                if let stats { joinForm(stats) }
                if let problem {
                    Text(problem)
                        .font(.headline)
                        .padding(14)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.vla)
                        .foregroundStyle(Color.aubergine)
                }
                pickers
                receipt
                Text("De scores komen van de telefoons en browsers van de deelnemers. Wij kunnen ze niet controleren. Bedragen, winkels en producten staan er niet op.")
                    .font(.footnote)
                PrivacyLink().font(.headline).underline().frame(minHeight: 44)
                if client.id != nil {
                    Button("Haal mij van de ranglijst") { isLeaving = true }
                        .font(.headline)
                        .underline()
                        .frame(minHeight: 44)
                }
            }
            .padding(24)
        }
        .scrollDismissesKeyboard(.interactively)
        .foregroundStyle(Color.melk)
        .background(Color.bosbes)
        .disabled(isBusy)
        .task {
            name = client.name ?? ""
            await load(year)
        }
        .alert("Van de ranglijst af?", isPresented: $isLeaving) {
            Button("Haal mij eraf", role: .destructive) {
                run {
                    try await client.leave()
                    name = ""
                    onChange(nil)
                    data = try await client.load(year: data?.year ?? year)
                }
            }
            Button("Blijf erop", role: .cancel) {}
        } message: {
            Text("Je naam en je scores van alle jaren worden gewist.")
        }
    }

    private func joinForm(_ stats: WrappedStats) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Kies een naam. Iedereen kan die zien, samen met je vier scores van \(String(stats.year)). Gebruik liever niet je volledige naam.")
                .font(.body.weight(.medium))
                .fixedSize(horizontal: false, vertical: true)
            TextField("", text: $name, prompt: Text("Je naam op de lijst").foregroundStyle(Color.aubergine.opacity(0.6)))
                .textInputAutocapitalization(.words)
                .autocorrectionDisabled()
                .submitLabel(.done)
                .focused($isTyping)
                .font(.title3)
                .padding(14)
                .foregroundStyle(Color.aubergine)
                .background(Color.melk)
            Button {
                isTyping = false
                run {
                    let joined = try await client.join(
                        name: name.trimmingCharacters(in: .whitespaces), stats: stats
                    )
                    data = joined
                    onChange(joined.mine)
                }
            } label: {
                MainButtonLabel(title: data?.mine == nil ? "Zet mij erop" : "Werk mijn naam en scores bij")
            }
            .disabled(name.trimmingCharacters(in: .whitespaces).count < 2)
        }
    }

    private var pickers: some View {
        VStack(alignment: .leading, spacing: 8) {
            let latest = Calendar.current.component(.year, from: .now)
            HStack {
                ForEach([latest, latest - 1, latest - 2], id: \.self) { item in
                    Pill(title: String(item), isSelected: data?.year == item) { Task { await load(item) } }
                }
            }
            ScrollView(.horizontal) {
                HStack {
                    ForEach(Board.allCases) { item in
                        Pill(title: item.label, isSelected: board == item) { board = item }
                    }
                }
            }
            .scrollIndicators(.hidden)
            .scrollClipDisabled()
        }
    }

    private var receipt: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let data {
                let rows = (data.boards[board.rawValue] ?? []).filter { !client.reported.contains($0.id) }
                if rows.isEmpty {
                    Text("Nog niemand voor \(String(data.year)). Zet jezelf als eerste op de lijst vanuit je jaaroverzicht.")
                }
                ForEach(rows) { row in
                    RowView(row: row, board: board, isMine: row.id == client.id) {
                        run { try await client.report(row, year: data.year) }
                    }
                }
            } else {
                Text(problem == nil ? "De ranglijst wordt geladen." : "Geen ranglijst geladen.")
            }
        }
        .padding(.horizontal, 14)
        .padding(.top, 18)
        .padding(.bottom, 32)
        .frame(maxWidth: .infinity, alignment: .leading)
        .foregroundStyle(Color.aubergine)
        .background(Color.melk, in: TornPaper())
    }

    private func load(_ year: Int?) async {
        do {
            data = try await client.load(year: year)
            problem = nil
        } catch {
            problem = error.localizedDescription
        }
    }

    private func run(_ action: @escaping () async throws -> Void) {
        isBusy = true
        problem = nil
        Task {
            do { try await action() } catch { problem = error.localizedDescription }
            isBusy = false
        }
    }
}

private struct Pill: View {
    let title: String
    let isSelected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.headline)
                .padding(.horizontal, 16)
                .frame(minHeight: 44)
                .background(isSelected ? Color.vla : Color.melk.opacity(0.15), in: .capsule)
                .foregroundStyle(isSelected ? Color.aubergine : Color.melk)
        }
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }
}

private struct RowView: View {
    let row: Leaderboard.Row
    let board: Board
    let isMine: Bool
    let onReport: () -> Void
    @State private var isReporting = false

    var body: some View {
        HStack(spacing: 10) {
            Text(String(row.rank))
                .font(.system(size: row.rank <= 3 ? 30 : 18, weight: .black))
                .frame(minWidth: 30, alignment: .leading)
            Text(row.name).font(.headline).frame(maxWidth: .infinity, alignment: .leading)
            Text(board.format(row.score)).monospacedDigit()
            Button { isReporting = true } label: { Image(systemName: "flag").frame(width: 32, height: 44) }
                .accessibilityLabel("Meld de naam \(row.name)")
                .opacity(isMine ? 0 : 0.7)
                .disabled(isMine)
                .accessibilityHidden(isMine)
        }
        .padding(.horizontal, 6)
        .background(isMine ? Color.vla : .clear)
        .alert("‘\(row.name)’ melden?", isPresented: $isReporting) {
            Button("Meld deze naam", role: .destructive, action: onReport)
            Button("Annuleer", role: .cancel) {}
        } message: {
            Text("Je ziet de naam daarna niet meer. Melden meer mensen hem, dan verdwijnt hij voor iedereen.")
        }
    }
}
