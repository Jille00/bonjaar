import Foundation

/// The code that the website gives for what went wrong. See lib/respond.ts.
struct SiteProblem: Error { let code: String }

/// Talks to the API of the website. Receipts never pass through here, only what people chose to share.
enum Site {
    private struct Failure: Decodable { let problem: String }

    private static let address: URL = {
        #if DEBUG
        if let local = UserDefaults.standard.string(forKey: "site").flatMap(URL.init) { return local }
        #endif
        return URL(string: "https://bonjaar.vercel.app")!
    }()

    static func call(
        _ method: String, _ path: String, query: [URLQueryItem] = [], body: [String: Any]? = nil
    ) async throws(SiteProblem) -> Data {
        var request = URLRequest(url: address.appending(path: "api/\(path)").appending(queryItems: query))
        request.httpMethod = method
        request.cachePolicy = .reloadIgnoringLocalCacheData
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "content-type")
            request.httpBody = try? JSONSerialization.data(withJSONObject: body)
        }
        guard let (data, response) = try? await URLSession.shared.data(for: request) else {
            throw SiteProblem(code: "unavailable")
        }
        guard (response as? HTTPURLResponse)?.statusCode == 200 else {
            throw SiteProblem(code: (try? JSONDecoder().decode(Failure.self, from: data).problem) ?? "unavailable")
        }
        return data
    }
}
