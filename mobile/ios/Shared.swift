import Foundation

enum Store {
    static let prefs = UserDefaults(suiteName: "group.th.kebhom.widget")!
    static var site: String { prefs.string(forKey: "site") ?? "" }
    static var key: String { prefs.string(forKey: "key") ?? "" }
    static var visible: Bool { prefs.bool(forKey: "visible") }
    static func clear() {
        for field in ["site", "key", "visible"] { prefs.removeObject(forKey: field) }
    }
}

struct Reply: Decodable {
    var key: String?
    var balance: String?
    var updated: Double?
    var dailyBudget: String?
    var dailyRemaining: String?
    var spentToday: String?
    var monthlyBudget: String?
    var monthlySpent: String?
}

final class API: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }

    static func call(_ site: String, _ action: String, _ token: String) async throws -> Reply {
        guard let url = URL(string: site + "/api/widget?action=" + action),
              url.scheme == "https" else { throw URLError(.badURL) }
        var request = URLRequest(url: url, timeoutInterval: 10)
        request.httpMethod = "POST"
        request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        let (data, response) = try await URLSession.shared.data(for: request, delegate: API())
        let status = (response as? HTTPURLResponse)?.statusCode
        if status == 401 { throw URLError(.userAuthenticationRequired) }
        guard status == 200 else { throw URLError(.badServerResponse) }
        return try JSONDecoder().decode(Reply.self, from: data)
    }
}
