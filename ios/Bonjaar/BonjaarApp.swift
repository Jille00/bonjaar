import SwiftUI

@main
struct BonjaarApp: App {
    @State private var model = YearModel()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .preferredColorScheme(.light)
        }
    }
}

struct RootView: View {
    @Environment(YearModel.self) private var model
    @Environment(\.scenePhase) private var phase

    var body: some View {
        content.onChange(of: phase) { if phase == .active { model.unlock() } }
    }

    @ViewBuilder private var content: some View {
        switch model.stage {
        case .home:
            if model.hasReceipts { YearsView() } else { StartView() }
        case .shop:
            ShopScreen()
        case .story(let stats, let isExample):
            StoryView(stats: stats, isExample: isExample)
        }
    }
}
