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
        configuration.userContentController.add(context.coordinator, name: Coordinator.channel)

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = true
        #if DEBUG
        webView.isInspectable = true
        #endif
        context.coordinator.observe(webView)
        webView.load(URLRequest(url: URL(string: "https://www.ah.nl/mijn")!))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}

    static func dismantleUIView(_ webView: WKWebView, coordinator: Coordinator) {
        webView.stopLoading()
        webView.configuration.userContentController.removeAllScriptMessageHandlers()
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
        static let channel = "bonjaar"
        private static let shop = "www.ah.nl"

        private let parent: ShopWebView
        private var collecting = false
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
            let loggedIn = try? await webView.callAsyncJavaScript(check, contentWorld: .page) as? Bool
            guard loggedIn == true, !collecting else { return }
            collecting = true
            parent.onEvent(.progress(0))
            do {
                try await webView.evaluateJavaScript(collectScript())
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
                guard let receipts: [SavedReceipt] = decode(body["receipts"]) else {
                    return parent.onEvent(.failed(.unavailable))
                }
                parent.onEvent(.batch(receipts))
            case "stores":
                // Only the map needs these, so the import goes on without them.
                if let stores: [String: SavedReceipt.Store] = decode(body["stores"]) {
                    parent.onEvent(.stores(stores))
                }
            case "products":
                // Only Mijn data needs these, so the import goes on without them.
                if let details: [ProductDetail] = decode(body["products"]) {
                    parent.onEvent(.products(details))
                }
            case "done":
                let result = body["payload"] as? [String: Any]
                parent.onEvent(.done(missing: result?["missing"] as? Int ?? 0))
            default:
                break
            }
        }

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
            parent.onEvent(.failed(.unavailable))
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            let code = (error as NSError).code
            // Cancelled by us or replaced by a newer load.
            if code == NSURLErrorCancelled || code == 102 { return }
            parent.onEvent(.failed(.unavailable))
        }
    }
}
