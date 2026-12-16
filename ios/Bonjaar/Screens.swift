import SwiftUI

struct StartView: View {
    @Environment(YearModel.self) private var model
    let problem: CollectProblem?

    var body: some View {
        @Bindable var model = model
        VStack(alignment: .leading, spacing: 18) {
            HStack {
                Sign(text: "Bonjaar", size: 24, width: .expanded)
                Spacer()
                Picker("Jaar", selection: $model.year) {
                    ForEach(model.years, id: \.self) { Text(String($0)).tag($0) }
                }
                .tint(Color.aubergine)
            }
            Spacer(minLength: 0)
            Sign(text: "Een jaar boodschappen op de band", size: 96)
            if let problem {
                Text(problem.message)
                    .font(.headline)
                    .padding(14)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color.melk)
            }
            Text("Log in bij Albert Heijn. Bonjaar leest dan je kassabonnen van \(String(model.year)): datums, bedragen, kortingen en producten. Ze blijven op je telefoon en we bewaren je wachtwoord niet.")
                .font(.body.weight(.medium))
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            Button { model.openShop() } label: { MainButtonLabel(title: "Akkoord, maak mijn jaar") }
            Button("Bekijk het voorbeeld") { model.openExample() }
                .font(.headline)
                .underline()
                .frame(maxWidth: .infinity, minHeight: 44)
            Text("Bonjaar is niet verbonden aan Albert Heijn.")
                .font(.footnote)
                .frame(maxWidth: .infinity)
        }
        .padding(24)
        .foregroundStyle(Color.aubergine)
        .background(Color.vla)
    }
}

struct ShopScreen: View {
    @Environment(YearModel.self) private var model
    @State private var host = ""

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Button("Stop") { model.restart() }.fontWeight(.bold)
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
                ShopWebView(year: model.year, host: $host) { model.report($0) }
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
            Note("Met 200 bonnen duurt dit ongeveer een minuut. Houd de app open.")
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
