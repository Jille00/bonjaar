import SwiftUI

struct StoryView: View {
    @Environment(YearModel.self) private var model
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let stats: WrappedStats
    let isExample: Bool
    @State private var index = 0
    @State private var goingBack = false

    var body: some View {
        let slides = Slide.all(for: stats)
        let slide = slides[index]
        VStack(spacing: 0) {
            HStack {
                Sign(text: "Bonjaar", size: 22, width: .expanded)
                Spacer()
                Button(isExample ? "Maak die van jou" : "Alle jaren") { model.goHome() }
                    .font(.headline)
                    .frame(minHeight: 44)
            }
            .padding(.horizontal, 24)
            // Leaves room for the slide, which does grow along with the text size.
            .dynamicTypeSize(...DynamicTypeSize.accessibility1)

            SlideView(slide: slide, stats: stats, isExample: isExample)
                .id(slide)
                .transition(reduceMotion ? .opacity : .push(from: goingBack ? .leading : .trailing))
                .onTapGesture(coordinateSpace: .local) { point in
                    go(to: index + (point.x < 110 ? -1 : 1), of: slides.count)
                }
                .gesture(DragGesture(minimumDistance: 30).onEnded { drag in
                    guard abs(drag.translation.width) > abs(drag.translation.height) else { return }
                    go(to: index + (drag.translation.width < 0 ? 1 : -1), of: slides.count)
                })

            Belt(slides: slides, index: index) { go(to: $0, of: slides.count) }
        }
        .foregroundStyle(slide.foreground)
        .background { slide.background.ignoresSafeArea() }
        .statusBarHidden()
    }

    private func go(to target: Int, of count: Int) {
        guard (0..<count).contains(target), target != index else { return }
        goingBack = target < index
        withAnimation(.snappy(duration: 0.5)) { index = target }
    }
}

/// The checkout belt. Every slide is one grocery, and the current one lies at the front.
private struct Belt: View {
    let slides: [Slide]
    let index: Int
    let onSelect: (Int) -> Void
    private let spacing: CGFloat = 84

    var body: some View {
        HStack(spacing: 0) {
            Color.clear
                .overlay(alignment: .bottomLeading) {
                    HStack(alignment: .bottom, spacing: 0) {
                        ForEach(Array(slides.enumerated()), id: \.element) { position, slide in
                            Button { onSelect(position) } label: {
                                Image(slide.grocery)
                                    .resizable()
                                    .scaledToFit()
                                    .frame(height: 78)
                                    .frame(width: spacing, alignment: .leading)
                            }
                            .buttonStyle(.plain)
                            .opacity(position == index ? 1 : 0.45)
                            .accessibilityLabel(slide.label)
                            .accessibilityAddTraits(position == index ? .isSelected : [])
                        }
                    }
                    .offset(x: 24 - CGFloat(index) * spacing)
                    .padding(.bottom, 12)
                }
                .clipped()
            if index < slides.count - 1 {
                Button { onSelect(index + 1) } label: {
                    Text(index == 0 ? "Start" : "Verder")
                        .font(.headline)
                        .padding(.horizontal, 22)
                        .padding(.vertical, 14)
                        .background(Color.vla, in: .capsule)
                        .foregroundStyle(Color.aubergine)
                }
                .padding(.horizontal, 16)
            }
        }
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
        .frame(height: 108)
        .background { Color.rubber.ignoresSafeArea(edges: .bottom) }
        .overlay(alignment: .top) { Color(hex: 0x8F8A93).frame(height: 7) }
    }
}
