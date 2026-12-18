import SwiftUI

struct StartView: View {
    @Environment(YearModel.self) private var model

    var body: some View {
        GeometryReader { screen in
            // Large text doesn't fit on one screen.
            ScrollView {
                content.frame(minHeight: screen.size.height)
            }
            .scrollBounceBehavior(.basedOnSize)
        }
        .foregroundStyle(Color.aubergine)
        .background(Color.vla)
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: 18) {
            Sign(text: "Bonjaar", size: 24, width: .expanded)
            Spacer(minLength: 0)
            Sign(text: "Een jaar boodschappen op de band", size: 96)
            if let problem = model.problem { ProblemNote(problem: problem) }
            Text("Log één keer in bij Albert Heijn. Bonjaar leest dan al je kassabonnen: datums, winkels, bedragen, kortingen en producten. Ze worden alleen op deze telefoon bewaard. Je wachtwoord bewaren we niet.")
                .font(.body.weight(.medium))
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            Button { model.openShop() } label: { MainButtonLabel(title: "Akkoord, haal mijn bonnen op") }
            Button("Bekijk het voorbeeld") { model.openExample() }
                .font(.headline)
                .underline()
                .frame(maxWidth: .infinity, minHeight: 44)
            HStack(spacing: 4) {
                Text("Niet verbonden aan Albert Heijn.")
                PrivacyLink().underline()
            }
            .font(.footnote)
            .frame(maxWidth: .infinity)
        }
        .padding(24)
    }
}

/// The page also says how to reach us, for example about a name on the leaderboard.
struct PrivacyLink: View {
    var body: some View {
        Link("Privacy en contact", destination: URL(string: "https://bonjaar.vercel.app/privacy")!)
    }
}

struct ProblemNote: View {
    let problem: CollectProblem

    var body: some View {
        Text(problem.message)
            .font(.headline)
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.melk)
            .foregroundStyle(Color.aubergine)
    }
}

/// Every year is one shelf. Tapping it opens that year's story.
struct YearsView: View {
    @Environment(YearModel.self) private var model
    @State private var isClearing = false
    @State private var showsLeaderboard = false
    @State private var showsPrices = false
    @State private var showsInsights = false

    private let colors: [(Color, Color)] = [
        (.radijs, .melk), (.sla, .aubergine), (.mandarijn, .aubergine),
        (.spinazie, .melk), (.kauwgom, .aubergine), (.bosbes, .melk),
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Sign(text: "Bonjaar", size: 24, width: .expanded)
                    Spacer()
                    Menu {
                        Button("Bekijk het voorbeeld") { model.openExample() }
                        PrivacyLink()
                        Button("Wis alle bonnen", role: .destructive) { isClearing = true }
                    } label: {
                        Image(systemName: "ellipsis.circle").font(.title2).frame(width: 44, height: 44)
                    }
                    .accessibilityLabel("Meer")
                }
                .padding(.horizontal, 24)

                VStack(alignment: .leading, spacing: 14) {
                    Sign(text: "Kies een jaar", size: 64)
                    if let problem = model.problem { ProblemNote(problem: problem) }
                    if !model.isComplete {
                        Text("Nog niet al je bonnen zijn opgehaald. Wat er is, kun je al bekijken.")
                            .font(.body.weight(.medium))
                    } else if model.missing > 0 {
                        Text("\(model.missing == 1 ? "1 bon kon" : "\(Format.number(model.missing)) bonnen konden") niet worden geladen. Haal nieuwe bonnen op om het opnieuw te proberen.")
                            .font(.body.weight(.medium))
                    }
                }
                .padding(.horizontal, 24)
                .padding(.vertical, 20)

                ForEach(Array(model.years.enumerated()), id: \.element.id) { index, year in
                    let color = colors[index % colors.count]
                    Button { model.open(year) } label: { YearRow(year: year) }
                        .buttonStyle(.plain)
                        .foregroundStyle(color.1)
                        .background(color.0)
                }

                ExtraRow(title: "Prijzen", symbol: "chart.line.uptrend.xyaxis") { showsPrices = true }
                    .foregroundStyle(Color.melk)
                    .background(Color.aubergine)
                ExtraRow(title: "Mijn data", symbol: "list.bullet.rectangle") { showsInsights = true }
                    .foregroundStyle(Color.melk)
                    .background(Color.bosbes)
                ExtraRow(title: "Ranglijst", symbol: "list.number") { showsLeaderboard = true }
                    .background(Color.melk)

                VStack(spacing: 12) {
                    Button { model.openShop() } label: {
                        MainButtonLabel(title: model.isComplete ? "Haal nieuwe bonnen op" : "Haal de rest op")
                    }
                    Text(status).font(.footnote).multilineTextAlignment(.center)
                }
                .padding(24)
            }
        }
        .foregroundStyle(Color.aubergine)
        .background(Color.vla)
        .sheet(isPresented: $showsLeaderboard) { LeaderboardView(year: model.years.first?.year) }
        .sheet(isPresented: $showsInsights) { InsightsView() }
        .sheet(isPresented: $showsPrices) { PricesView(year: nil, isExample: false) }
        .alert("Alle bonnen wissen?", isPresented: $isClearing) {
            Button("Wis alle bonnen", role: .destructive) { model.clear() }
            Button("Bewaar ze", role: .cancel) {}
        } message: {
            Text("Ze verdwijnen van deze telefoon. Sta je op de ranglijst, dan blijf je daar staan tot je jezelf eraf haalt. Bij Albert Heijn verandert er niets, dus je kunt ze later opnieuw ophalen.")
        }
    }

    private var status: String {
        var parts: [String] = []
        if model.problem == nil, let added = model.added {
            switch added {
            case 0: parts.append("Er waren geen nieuwe bonnen.")
            case 1: parts.append("1 bon toegevoegd.")
            default: parts.append("\(Format.number(added)) bonnen toegevoegd.")
            }
        }
        if let date = model.updatedAt { parts.append("Bijgewerkt op \(Format.day(date)).") }
        parts.append("Je logt hiervoor opnieuw in.")
        return parts.joined(separator: " ")
    }
}

private struct ExtraRow: View {
    let title: String
    let symbol: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack {
                Sign(text: title, size: 40, width: .condensed, maxLines: 1)
                Spacer()
                Image(systemName: symbol).font(.title2.bold()).accessibilityHidden(true)
            }
            .padding(.horizontal, 24)
            .frame(minHeight: 80)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }
}

private struct YearRow: View {
    let year: YearSummary

    private var detail: String {
        var text = year.visits == 1 ? "1 bon" : "\(Format.number(year.visits)) bonnen"
        if let since = year.since { text += " sinds \(Format.day(since))" }
        return text
    }

    var body: some View {
        HStack(alignment: .center) {
            Sign(text: String(year.year), size: 68, width: .condensed, maxLines: 1)
            Spacer(minLength: 12)
            VStack(alignment: .trailing, spacing: 2) {
                Text(Format.euro(year.spent, cents: false)).font(.title3.weight(.black))
                Text(detail).font(.subheadline.weight(.medium)).multilineTextAlignment(.trailing)
            }
        }
        .padding(.horizontal, 24)
        .frame(minHeight: 104)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
    }
}

struct ShopScreen: View {
    @Environment(YearModel.self) private var model
    @State private var host = ""

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Button("Stop") { model.goHome() }.fontWeight(.bold)
                Spacer()
                // Shown so that people can check where they enter their password.
                Label(host.isEmpty ? "Laden" : host, systemImage: "lock.fill")
                    .font(.subheadline.weight(.semibold))
                Spacer()
                Text("Stop").fontWeight(.bold).hidden()
            }
            .padding()
            .background(Color.vla)

            ZStack {
                // Stays on screen underneath: the script runs in this page.
                ShopWebView(savedIds: model.savedIds, productIds: model.productIds, host: $host) { model.report($0) }
                if let progress = model.progress {
                    ProgressScreen(progress: progress)
                }
            }
        }
        .foregroundStyle(Color.aubergine)
    }
}

struct ProgressScreen: View {
    let progress: Double

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            Spacer()
            Sign(text: "Je bonnen worden gescand", size: 84)
            ProgressView(value: progress).tint(Color.aubergine).scaleEffect(y: 3)
            Note("Met 200 bonnen duurt dit ongeveer een minuut. Houd de app open. Stopt het halverwege, dan ga je later gewoon verder.")
            Spacer()
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .foregroundStyle(Color.aubergine)
        .background(Color.vla)
        // The scan stops when the phone locks itself.
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
    }
}
