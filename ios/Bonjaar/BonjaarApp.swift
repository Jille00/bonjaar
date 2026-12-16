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

    var body: some View {
        switch model.stage {
        case .start(let problem):
            StartView(problem: problem)
        case .shop:
            ShopScreen()
        case .story(let stats, let isExample):
            StoryView(stats: stats, isExample: isExample)
        }
    }
}
