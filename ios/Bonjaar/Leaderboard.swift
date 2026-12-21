import Observation
import SwiftUI

/// The same answers as lib/leaderboard/rules.ts on the website.
struct Leaderboard: Decodable {
    struct Row: Decodable, Identifiable { let id: String; let name: String; let rank: Int; let score: Double }
    let year: Int
    let people: Int
    let boards: [String: [Row]]
    let mine: [String: Int]?
    /// Only for the board of a group of friends.
    var group: Group?

    struct Group: Decodable { let code: String; let name: String }
}

enum Board: String, CaseIterable, Identifiable {
    case visits, stores, savedShare, uniqueProducts, goodScoreShare, organicShare, bags

    var id: String { rawValue }

    var label: String {
        switch self {
        case .visits: "Aan de kassa"
        case .stores: "Winkels"
        case .savedShare: "Korting"
        case .uniqueProducts: "Producten"
        case .goodScoreShare: "Nutri-Score"
        case .organicShare: "Biologisch"
        case .bags: "Tasjes"
        }
    }

    func format(_ score: Double) -> String {
        let count = Format.number(Format.whole(score))
        return switch self {
        case .visits: "\(count) keer"
        case .stores: score == 1 ? "1 winkel" : "\(count) winkels"
        case .savedShare, .organicShare: Format.percent(score)
        case .uniqueProducts: score == 1 ? "1 soort" : "\(count) soorten"
        case .goodScoreShare: "\(Format.percent(score)) A of B"
        case .bags: score == 1 ? "1 tasje" : "\(count) tasjes"
        }
    }

    func score(in stats: WrappedStats) -> Double {
        switch self {
        case .visits: Double(stats.visits)
        case .stores: Double(stats.stores?.count ?? 0)
        case .savedShare: stats.savedShare
        case .uniqueProducts: Double(stats.uniqueProducts)
        case .goodScoreShare: stats.choices.goodScoreShare ?? 0
        case .organicShare: stats.choices.organicShare
        case .bags: stats.choices.bags
        }
    }
}

extension Board {
    static func scores(in stats: WrappedStats) -> [String: Double] {
        Dictionary(uniqueKeysWithValues: allCases.map { ($0.rawValue, $0.score(in: stats)) })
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
        case "group": "Deze groep bestaat niet. Controleer de code."
        case "groupName": "Deze groepsnaam kan niet. Gebruik 2 tot 20 letters, cijfers of spaties, en houd het netjes."
        case "full": "Deze groep zit vol."
        default: "De ranglijst is even niet bereikbaar. Probeer het later opnieuw."
        }
    }
}

/// Talks to the leaderboard and the groups on the website. Only a chosen name and seven scores are ever sent.
@MainActor
@Observable
final class LeaderboardClient {
    /// Whoever has the key can change or remove the entry, so it stays on this phone. The id and the
    /// name are missing until the website confirmed them.
    private struct Membership: Codable { let key: String; var id: String?; var name: String? }
    private struct Joined: Decodable { let id: String }

    static let shared = LeaderboardClient()

    private let storage = UserDefaults.standard
    private var membership = Secret<Membership>("ranglijst")
    /// Names that this person reported. They stay out of sight on this phone.
    private(set) var reported: Set<String> {
        didSet { storage.set(Array(reported), forKey: "gemeld") }
    }

    var name: String? { membership.value?.name }
    var id: String? { membership.value?.id }

    private init() {
        reported = Set(storage.stringArray(forKey: "gemeld") ?? [])
    }

    func load(year: Int?) async throws -> Leaderboard {
        var query: [URLQueryItem] = []
        if let year { query.append(URLQueryItem(name: "year", value: String(year))) }
        if let id { query.append(URLQueryItem(name: "id", value: id)) }
        return try await JSONDecoder().decode(Leaderboard.self, from: call("GET", query: query))
    }

    func join(name: String, stats: WrappedStats) async throws -> Leaderboard {
        // Saved first, so that people can still change or remove their name after a lost answer.
        try membership.read()
        let current = membership.value ?? Membership(key: UUID().uuidString.lowercased())
        try membership.save(current)
        let data = try await call(
            "POST", body: ["key": current.key, "year": stats.year, "name": name, "scores": Board.scores(in: stats)]
        )
        let id = try JSONDecoder().decode(Joined.self, from: data).id
        try membership.save(Membership(key: current.key, id: id, name: name))
        return try JSONDecoder().decode(Leaderboard.self, from: data)
    }

    func leave() async throws {
        try membership.read()
        if let key = membership.value?.key { _ = try await call("DELETE", body: ["key": key]) }
        try membership.save(nil)
    }

    func report(_ row: Leaderboard.Row, year: Int) async throws {
        _ = try await call("POST", path: "/meld", body: ["year": year, "id": row.id])
        reported.insert(row.id)
    }

    // MARK: Groups of friends

    /// A place in one group. The key is not the one of the public list, so the two can't be connected.
    struct SavedGroup: Codable, Identifiable {
        let code: String
        let group: String
        let id: String
        let name: String
        /// The scores that the group has, so that they are only sent again after a change.
        let sent: [String: [String: Double]]
    }
    private struct Groups: Codable { let key: String; let list: [SavedGroup] }
    enum Target { case code(String), new(String) }

    private var saved = Secret<Groups>("groepen")
    var groups: [SavedGroup] { saved.value?.list ?? [] }

    func place(in code: String) -> SavedGroup? { groups.first { $0.code == code } }

    func load(group code: String, year: Int) async throws -> Leaderboard {
        var query = [URLQueryItem(name: "code", value: code), URLQueryItem(name: "year", value: String(year))]
        if let id = place(in: code)?.id { query.append(URLQueryItem(name: "id", value: id)) }
        return try await JSONDecoder().decode(Leaderboard.self, from: call("GET", api: "groepen", query: query))
    }

    /// Joins a group or makes a new one. Also updates the scores of someone who is already in it.
    func join(
        _ target: Target, name: String, year: Int, years: [String: [String: Double]]
    ) async throws -> Leaderboard {
        // Saved first, for the same reason as on the public list.
        try saved.read()
        let key = saved.value?.key ?? UUID().uuidString.lowercased()
        if saved.value == nil { try saved.save(Groups(key: key, list: [])) }
        var body: [String: Any] = ["key": key, "name": name, "year": year, "years": years]
        switch target {
        case .code(let code): body["code"] = code
        case .new(let group): body["groupName"] = group
        }
        let data = try await call("POST", api: "groepen", body: body)
        let board = try JSONDecoder().decode(Leaderboard.self, from: data)
        guard let group = board.group else { throw LeaderboardProblem(code: "unavailable") }
        let id = try JSONDecoder().decode(Joined.self, from: data).id
        let place = SavedGroup(code: group.code, group: group.name, id: id, name: name, sent: years)
        var list = groups
        if let index = list.firstIndex(where: { $0.code == group.code }) {
            list[index] = place
        } else {
            list.append(place)
        }
        try saved.save(Groups(key: key, list: list))
        return board
    }

    func leave(group code: String) async throws {
        guard let key = saved.value?.key else { return }
        _ = try await call("DELETE", api: "groepen", body: ["key": key, "code": code])
        try saved.save(Groups(key: key, list: groups.filter { $0.code != code }))
    }

    func report(_ row: Leaderboard.Row, group code: String) async throws {
        _ = try await call("PATCH", api: "groepen", body: ["code": code, "id": row.id])
        reported.insert(row.id)
    }

    private func call(
        _ method: String, api: String = "ranglijst", path: String = "", query: [URLQueryItem] = [], body: [String: Any]? = nil
    ) async throws -> Data {
        do {
            return try await Site.call(method, "\(api)\(path)", query: query, body: body)
        } catch {
            throw LeaderboardProblem(code: error.code)
        }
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
        Sign(text: mine == nil ? "Hoe sta jij ervoor?" : "Je staat op de ranglijst", size: 60, maxLines: 2)
        if isExample {
            Note("Dit zijn de scores van het voorbeeld. Met je eigen bonnen kun je meedoen.")
        } else if mine == nil {
            Note("Dit zijn jouw scores. Je staat nog niet op de ranglijst: kies een naam om mee te doen, tegen iedereen of met vrienden.")
        }
        ScoreGrid(stats: stats, mine: mine)
        Button { isOpen = true } label: {
            MainButtonLabel(title: isExample ? "Bekijk de ranglijst" : mine != nil ? "Bekijk je plek" : "Kies een naam en doe mee")
        }
        .sheet(isPresented: $isOpen) {
            LeaderboardView(year: stats.year, stats: isExample ? nil : stats, isExample: isExample) { mine = $0 }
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
                    } else if board == .goodScoreShare, stats.choices.goodScoreShare == nil {
                        Text("Nog niet bekend").font(.title3.weight(.black))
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
    private enum Source: Equatable { case everyone, group(String), new }
    private struct Request: Equatable { let source: Source; let year: Int }

    /// Set when people come from their own story, so that they can join the public list.
    var stats: WrappedStats?
    var isExample = false
    var onChange: ([String: Int]?) -> Void
    private let firstYear: Int

    @Environment(YearModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var source = Source.everyone
    @State private var year: Int
    @State private var data: Leaderboard?
    @State private var board = Board.visits
    @State private var name = ""
    @State private var problem: String?
    @State private var isBusy = false
    @State private var isLeaving = false
    @State private var updated: Set<String> = []
    private let client = LeaderboardClient.shared

    init(year: Int?, stats: WrappedStats? = nil, isExample: Bool = false, onChange: @escaping ([String: Int]?) -> Void = { _ in }) {
        // In January people still look back at the year that just ended.
        let latest = Format.calendar.component(.year, from: .now.addingTimeInterval(-31 * 86_400))
        firstYear = year ?? latest
        _year = State(initialValue: firstYear)
        self.stats = stats
        self.isExample = isExample
        self.onChange = onChange
    }

    private var canJoinGroups: Bool { !isExample && !model.years.isEmpty }
    private var myId: String? {
        if case .group(let code) = source { return client.place(in: code)?.id }
        return client.id
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack(alignment: .top) {
                    Sign(text: "Ranglijst", size: 64, width: .condensed, maxLines: 1, available: 260)
                    Spacer()
                    Button("Sluit") { dismiss() }.font(.headline).frame(minHeight: 44)
                }
                Group {
                    sources
                    if source == .new {
                        NewGroupView(canJoin: canJoinGroups, isBusy: isBusy, join: joinGroup)
                        problemNote
                    } else {
                        if source == .everyone, let stats { joinForm(stats) }
                        if let group = data?.group { groupHeader(group) }
                        problemNote
                        pickers
                        receipt
                        Text("De scores komen van de telefoons en browsers van de deelnemers. Wij kunnen ze niet controleren. Bedragen, winkels en producten staan er niet op.")
                            .font(.footnote)
                    }
                    PrivacyLink().font(.headline).underline().frame(minHeight: 44)
                    if source == .everyone, client.id != nil {
                        Button("Haal mij van de ranglijst") { isLeaving = true }.font(.headline).underline().frame(minHeight: 44)
                    }
                    if case .group = source {
                        Button("Verlaat de groep") { isLeaving = true }.font(.headline).underline().frame(minHeight: 44)
                    }
                }
                // People can always close the screen.
                .disabled(isBusy)
            }
            .padding(24)
        }
        .scrollDismissesKeyboard(.interactively)
        .foregroundStyle(Color.melk)
        .background(Color.bosbes)
        .onAppear { name = client.name ?? "" }
        .task(id: Request(source: source, year: year)) { await load() }
        .alert(source == .everyone ? "Van de ranglijst af?" : "Groep verlaten?", isPresented: $isLeaving) {
            Button(source == .everyone ? "Haal mij eraf" : "Verlaat de groep", role: .destructive, action: leave)
            Button("Blijf erop", role: .cancel) {}
        } message: {
            Text("Je naam en je scores van alle jaren worden \(source == .everyone ? "" : "uit deze groep ")gewist.")
        }
    }

    private var sources: some View {
        ScrollView(.horizontal) {
            HStack {
                Pill(title: "Iedereen", isSelected: source == .everyone) { pick(.everyone) }
                ForEach(client.groups) { group in
                    Pill(title: group.group, isSelected: source == .group(group.code)) { pick(.group(group.code)) }
                }
                Pill(title: client.groups.isEmpty ? "Met vrienden" : "Nieuwe groep", isSelected: source == .new) { pick(.new) }
            }
        }
        .scrollIndicators(.hidden)
        .scrollClipDisabled()
    }

    @ViewBuilder private var problemNote: some View {
        if let problem {
            Text(problem)
                .font(.headline)
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color.vla)
                .foregroundStyle(Color.aubergine)
        }
    }

    private func joinForm(_ stats: WrappedStats) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            if client.id == nil {
                Sign(text: "Je doet nog niet mee", size: 40, width: .condensed, maxLines: 2)
            }
            Text("Kies een naam. Iedereen kan die zien, samen met je zeven scores van \(String(stats.year)). Gebruik liever niet je volledige naam.")
                .font(.body.weight(.medium))
                .fixedSize(horizontal: false, vertical: true)
            EntryField(prompt: "Je naam op de lijst", text: $name)
            Button {
                run {
                    let joined = try await client.join(name: name.trimmingCharacters(in: .whitespaces), stats: stats)
                    year = stats.year
                    data = joined
                    onChange(joined.mine)
                }
            } label: {
                MainButtonLabel(title: client.id == nil ? "Zet mij erop" : "Werk mijn naam en scores bij")
            }
            .disabled(name.trimmingCharacters(in: .whitespaces).count < 2)
        }
    }

    private func groupHeader(_ group: Leaderboard.Group) -> some View {
        let code = "\(group.code.prefix(4))-\(group.code.suffix(4))"
        return VStack(alignment: .leading, spacing: 10) {
            Sign(text: group.name, size: 44, width: .condensed, maxLines: 2)
            Text("Code: \(Text(code).bold())").font(.title3)
            ShareLink(
                item: Site.address.appending(path: "ranglijst")
                    .appending(queryItems: [URLQueryItem(name: "groep", value: group.code)]),
                message: Text("Doe mee met \(group.name) op Bonjaar. De code is \(code).")
            ) {
                MainButtonLabel(title: "Nodig vrienden uit")
            }
        }
    }

    /// The last three, and the one that people came from.
    private var years: [Int] {
        let latest = Format.calendar.component(.year, from: .now)
        return Set([latest, latest - 1, latest - 2, firstYear, year]).sorted(by: >)
    }

    private var pickers: some View {
        VStack(alignment: .leading, spacing: 8) {
            ScrollView(.horizontal) {
                HStack {
                    ForEach(years, id: \.self) { item in
                        Pill(title: String(item), isSelected: year == item) { pick(item) }
                    }
                }
            }
            .scrollIndicators(.hidden)
            .scrollClipDisabled()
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
                    Text(source == .everyone
                        ? "Nog niemand voor \(String(data.year)). Zet jezelf als eerste op de lijst."
                        : "Nog niemand in deze groep heeft scores van \(String(data.year)).")
                }
                ForEach(rows) { row in
                    RowView(row: row, board: board, isMine: row.id == myId) { report(row, year: data.year) }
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

    private func pick(_ new: Source) {
        guard new != source else { return }
        source = new
        data = nil
        problem = nil
    }

    private func pick(_ new: Int) {
        guard new != year else { return }
        year = new
        data = nil
        problem = nil
    }

    private func load() async {
        do {
            let loaded: Leaderboard
            switch source {
            case .new: return
            case .everyone: loaded = try await client.load(year: year)
            case .group(let code):
                // People agreed to this when they joined, so that the group never looks at old scores.
                if let place = client.place(in: code), canJoinGroups, !updated.contains(code) {
                    let scores = await model.scoresByYear()
                    guard !Task.isCancelled else { return }
                    // The group itself can still be shown when the new scores don't arrive.
                    var isSent = scores == place.sent
                    if !isSent {
                        isSent = (try? await client.join(.code(code), name: place.name, year: year, years: scores)) != nil
                    }
                    if isSent { updated.insert(code) }
                }
                loaded = try await client.load(group: code, year: year)
            }
            guard !Task.isCancelled else { return }
            data = loaded
            problem = nil
        } catch {
            if !Task.isCancelled { problem = error.localizedDescription }
        }
    }

    private func joinGroup(_ target: LeaderboardClient.Target, name: String) {
        run {
            let joined = try await client.join(target, name: name, year: year, years: await model.scoresByYear())
            guard let code = joined.group?.code else { return }
            updated.insert(code)
            data = joined
            source = .group(code)
        }
    }

    private func leave() {
        run {
            if case .group(let code) = source {
                try await client.leave(group: code)
                pick(.everyone)
            } else {
                try await client.leave()
                name = ""
                onChange(nil)
                data = nil
                data = try await client.load(year: year)
            }
        }
    }

    private func report(_ row: Leaderboard.Row, year: Int) {
        run {
            if case .group(let code) = source {
                try await client.report(row, group: code)
            } else {
                try await client.report(row, year: year)
            }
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

/// Where people make a group of friends or join one with a code.
private struct NewGroupView: View {
    let canJoin: Bool
    let isBusy: Bool
    let join: (LeaderboardClient.Target, String) -> Void
    @State private var group = ""
    @State private var code = ""
    @State private var name = ""

    private var trimmed: String { name.trimmingCharacters(in: .whitespaces) }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Sign(text: "Wie van je vrienden wint?", size: 48, width: .condensed)
            if canJoin {
                Text("Iedereen met de code ziet je naam en je zeven scores per jaar. Open je de groep later opnieuw, dan werken we je scores bij. Je staat er niet mee op de openbare ranglijst.")
                    .font(.body.weight(.medium))
                    .fixedSize(horizontal: false, vertical: true)
                EntryField(prompt: "Jouw naam in de groep", text: $name)
                block("Ik heb een code", prompt: "Code", text: $code, button: "Doe mee", shortest: 8) { join(.code(code), trimmed) }
                block("Maak een groep", prompt: "Naam van de groep", text: $group, button: "Maak groep", shortest: 2) { join(.new(group), trimmed) }
            } else {
                Text("Haal eerst je bonnen op. Daarna maak je een groep of doe je mee met een code.").font(.body.weight(.medium))
            }
        }
    }

    private func block(
        _ title: String, prompt: String, text: Binding<String>, button: String, shortest: Int, action: @escaping () -> Void
    ) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Sign(text: title, size: 30, width: .condensed, maxLines: 1, available: UIScreen.main.bounds.width - 88)
            EntryField(prompt: prompt, text: text)
            Button(action: action) { MainButtonLabel(title: button) }
                .disabled(trimmed.count < 2 || text.wrappedValue.trimmingCharacters(in: .whitespaces).count < shortest)
        }
        .padding(20)
        .foregroundStyle(Color.aubergine)
        .background(Color.sla)
    }
}

/// A text field on white paper, without corrections because names and products are not in the dictionary.
struct EntryField: View {
    let prompt: String
    @Binding var text: String

    var body: some View {
        TextField("", text: $text, prompt: Text(prompt).foregroundStyle(Color.aubergine.opacity(0.6)))
            .autocorrectionDisabled()
            .submitLabel(.done)
            .font(.title3)
            .padding(14)
            .foregroundStyle(Color.aubergine)
            .background(Color.melk)
            .accessibilityLabel(prompt)
    }
}

struct Pill: View {
    let title: String
    let isSelected: Bool
    var fill = Color.melk.opacity(0.15)
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.headline)
                .padding(.horizontal, 16)
                .frame(minHeight: 44)
                .background(isSelected ? Color.vla : fill, in: .capsule)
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
            Button { isReporting = true } label: { Image(systemName: "flag").frame(width: 44, height: 44).contentShape(.rect) }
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
