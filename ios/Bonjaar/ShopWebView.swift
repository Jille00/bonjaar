import SwiftUI
import WebKit

/// Shows ah.nl, waits for the visitor to log in there, and then runs collect.js in the page.
struct ShopWebView: UIViewRepresentable {
    /// Receipts that the app already has, so that only new ones are read.
    let savedIds: [String]
    /// Products on those receipts that were never looked up in the webshop.
    let productIds: [Int]
    @Binding var host: String
    let onEvent: (CollectEvent) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        // Kept in memory only: the login is gone as soon as this screen closes.
        configuration.websiteDataStore = .nonPersistent()
        configuration.userContentController.add(
            context.coordinator, contentWorld: Coordinator.world, name: Coordinator.channel
        )

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = true
        #if DEBUG
        webView.isInspectable = true
        #endif
        context.coordinator.observe(webView)
        webView.load(URLRequest(url: Coordinator.start))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}

    static func dismantleUIView(_ webView: WKWebView, coordinator: Coordinator) {
        webView.stopLoading()
        webView.configuration.userContentController.removeAllScriptMessageHandlers(from: Coordinator.world)
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
        static let channel = "bonjaar"
        static let start = URL(string: "https://www.ah.nl/mijn")!
        /// Our scripts run apart from those of the page, which can't send us messages this way.
        static let world = WKContentWorld.world(name: "bonjaar")
        private static let shop = "www.ah.nl"

        private let parent: ShopWebView
        private var collecting = false
        /// Receipts that arrived in a shape that we don't know.
        private var unreadable = 0
        private var urlObservation: NSKeyValueObservation?

        init(_ parent: ShopWebView) { self.parent = parent }

        func observe(_ webView: WKWebView) {
            urlObservation = webView.observe(\.url) { [weak self] webView, _ in
                Task { @MainActor in self?.parent.host = webView.url?.host() ?? "" }
            }
        }

        // The app is for logging in, not for browsing: the page itself can't leave ah.nl.
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
            guard action.targetFrame?.isMainFrame ?? true else { return .allow }
            guard let url = action.request.url, url.scheme == "https", let host = url.host() else { return .cancel }
            return host == "ah.nl" || host.hasSuffix(".ah.nl") ? .allow : .cancel
        }

        // Links that want a new window open in this one, where the same rule applies.
        func webView(
            _ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
            for action: WKNavigationAction, windowFeatures: WKWindowFeatures
        ) -> WKWebView? {
            // Leaving the page would stop the import.
            if !collecting { webView.load(action.request) }
            return nil
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            Task { await collectIfLoggedIn(webView) }
        }

        private func collectIfLoggedIn(_ webView: WKWebView) async {
            guard !collecting, webView.url?.host() == Self.shop else { return }
            let check = """
            const response = await fetch("/gql", {
              method: "POST",
              credentials: "same-origin",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ query: "query FetchPosReceipts { posReceiptsPage(pagination: { offset: 0, limit: 1 }) { posReceipts { id } } }" }),
            });
            if (!response.ok) return false;
            return Boolean((await response.json()).data?.posReceiptsPage);
            """
            let loggedIn = try? await webView.callAsyncJavaScript(check, contentWorld: Self.world) as? Bool
            guard loggedIn == true, !collecting else { return }
            collecting = true
            parent.onEvent(.progress(0))
            do {
                _ = try await webView.evaluateJavaScript(collectScript(), contentWorld: Self.world)
            } catch {
                parent.onEvent(.failed(.unavailable))
            }
        }

        /// collect.js talks to the Chrome extension APIs, so it gets small stand-ins for the two it uses.
        private func collectScript() throws -> String {
            guard let file = Bundle.main.url(forResource: "collect", withExtension: "js") else {
                throw CocoaError(.fileNoSuchFile)
            }
            let saved = String(decoding: try JSONEncoder().encode(parent.savedIds), as: UTF8.self)
            let products = String(decoding: try JSONEncoder().encode(parent.productIds), as: UTF8.self)
            return """
            ((chrome) => {
            \(try String(contentsOf: file, encoding: .utf8))
            })({
              storage: { local: { get: async () => ({ savedIds: \(saved), productIds: \(products) }) } },
              runtime: { sendMessage: (message) => webkit.messageHandlers.\(Self.channel).postMessage(message) },
            });
            0;
            """
        }

        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.frameInfo.isMainFrame,
                  message.frameInfo.securityOrigin.host == Self.shop,
                  collecting,
                  let body = message.body as? [String: Any],
                  let type = body["type"] as? String
            else { return }

            switch type {
            case "progress":
                parent.onEvent(.progress(body["progress"] as? Double ?? 0))
            case "failed":
                let problem = (body["code"] as? String).flatMap(CollectProblem.init) ?? .unavailable
                parent.onEvent(.failed(problem))
            case "batch":
                guard let raw = body["receipts"] as? [Any] else {
                    return parent.onEvent(.failed(.unavailable))
                }
                let receipts: [SavedReceipt] = decodeEach(raw)
                unreadable += raw.count - receipts.count
                parent.onEvent(.batch(receipts))
            case "stores":
                // Only the map needs these, so the import goes on without them.
                if let stores: [String: SavedReceipt.Store] = decode(body["stores"]) {
                    parent.onEvent(.stores(stores))
                }
            case "products":
                // Only Mijn data needs these, so the import goes on without them.
                if let raw = body["products"] as? [Any] { parent.onEvent(.products(decodeEach(raw))) }
            case "done":
                let result = body["payload"] as? [String: Any]
                parent.onEvent(.done(missing: (result?["missing"] as? Int ?? 0) + unreadable))
            default:
                break
            }
        }

        /// One by one, so that a strange one doesn't hold back the others.
        private func decodeEach<Value: Decodable>(_ list: [Any]) -> [Value] { list.compactMap { decode($0) } }

        private func decode<Value: Decodable>(_ raw: Any?) -> Value? {
            guard let raw, JSONSerialization.isValidJSONObject(raw),
                  let data = try? JSONSerialization.data(withJSONObject: raw)
            else { return nil }
            return try? JSONDecoder().decode(Value.self, from: data)
        }

        // Leaving or reloading the page stops the script, so the visitor has to know.
        func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
            if collecting { parent.onEvent(.failed(.unavailable)) }
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            if collecting { return parent.onEvent(.failed(.unavailable)) }
            webView.load(URLRequest(url: webView.url ?? Self.start))
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            stopped(by: error)
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            stopped(by: error)
        }

        private func stopped(by error: Error) {
            let code = (error as NSError).code
            // Cancelled by us or replaced by a newer load.
            if code == NSURLErrorCancelled || code == 102 { return }
            parent.onEvent(.failed(.unavailable))
        }
    }
}
