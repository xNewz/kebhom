import Foundation
import SwiftUI
import ActivityKit

struct KebhomActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var dailyRemaining: Double
        var dailyBudget: Double
        var spentToday: Double
        var balance: Double
        var hasBudget: Bool
        var hidden: Bool
        var updatedAt: Date
    }

    var title: String = "Kebhom"
}

enum Store {
    static let prefs = UserDefaults(suiteName: "group.th.kebhom.widget")!
    static var site: String { prefs.string(forKey: "site") ?? "" }
    static var key: String { prefs.string(forKey: "key") ?? "" }
    static var visible: Bool { prefs.bool(forKey: "visible") }
    static var liveActivityEnabled: Bool {
        if prefs.object(forKey: "liveActivityEnabled") == nil { return true }
        return prefs.bool(forKey: "liveActivityEnabled")
    }
    static func clear() {
        for field in ["site", "key", "visible", "liveActivityEnabled"] { prefs.removeObject(forKey: field) }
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

enum KebhomTheme {
    static let bgTop = Color(red: 0.03, green: 0.29, blue: 0.23)
    static let bgBottom = Color(red: 0.015, green: 0.14, blue: 0.12)
    static let surface = Color.white.opacity(0.09)
    static let surfaceBorder = Color.white.opacity(0.14)
    static let mint = Color(red: 0.44, green: 0.91, blue: 0.72)
    static let over = Color(red: 1.0, green: 0.49, blue: 0.43)

    static var widgetBackground: some View {
        ZStack {
            LinearGradient(colors: [bgTop, bgBottom], startPoint: .topLeading, endPoint: .bottomTrailing)
            RadialGradient(
                colors: [Color(red: 0.20, green: 0.83, blue: 0.60).opacity(0.22), .clear],
                center: .topTrailing,
                startRadius: 4,
                endRadius: 170
            )
        }
    }
}

struct KebhomLogo: View {
    var size: CGFloat = 44

    var body: some View {
        Canvas { context, canvasSize in
            let s = min(canvasSize.width, canvasSize.height) / 256.0
            context.scaleBy(x: s, y: s)

            // Background emerald circle
            let circle = Path(ellipseIn: CGRect(x: 8, y: 8, width: 240, height: 240))
            context.fill(
                circle,
                with: .linearGradient(
                    Gradient(colors: [Color(red: 0.20, green: 0.83, blue: 0.60), Color(red: 0.02, green: 0.59, blue: 0.41)]),
                    startPoint: CGPoint(x: 16, y: 16),
                    endPoint: CGPoint(x: 240, y: 240)
                )
            )

            // Shadow under coin
            let shadow = Path(ellipseIn: CGRect(x: 86, y: 176, width: 84, height: 20))
            context.fill(shadow, with: .color(Color(red: 0.01, green: 0.22, blue: 0.16).opacity(0.45)))

            // Golden coin
            let coin = Path(ellipseIn: CGRect(x: 86, y: 113, width: 84, height: 84))
            context.fill(
                coin,
                with: .linearGradient(
                    Gradient(colors: [Color(red: 1.0, green: 0.94, blue: 0.54), Color(red: 0.92, green: 0.70, blue: 0.03)]),
                    startPoint: CGPoint(x: 86, y: 113),
                    endPoint: CGPoint(x: 170, y: 197)
                )
            )

            let innerRing = Path(ellipseIn: CGRect(x: 99, y: 126, width: 58, height: 58))
            context.stroke(innerRing, with: .color(Color(red: 0.79, green: 0.54, blue: 0.02).opacity(0.5)), lineWidth: 4.5)

            var bar = Path()
            bar.move(to: CGPoint(x: 128, y: 134))
            bar.addLine(to: CGPoint(x: 128, y: 176))
            context.stroke(
                bar,
                with: .color(Color(red: 0.79, green: 0.54, blue: 0.02).opacity(0.6)),
                style: StrokeStyle(lineWidth: 6.5, lineCap: .round)
            )

            // Left leaf
            var leftLeaf = Path()
            leftLeaf.move(to: CGPoint(x: 128, y: 120))
            leftLeaf.addCurve(to: CGPoint(x: 95, y: 70), control1: CGPoint(x: 100, y: 120), control2: CGPoint(x: 75, y: 90))
            leftLeaf.addCurve(to: CGPoint(x: 128, y: 120), control1: CGPoint(x: 110, y: 55), control2: CGPoint(x: 128, y: 90))
            leftLeaf.closeSubpath()
            context.fill(leftLeaf, with: .color(Color(red: 0.93, green: 0.99, blue: 0.80)))

            // Right leaf
            var rightLeaf = Path()
            rightLeaf.move(to: CGPoint(x: 128, y: 115))
            rightLeaf.addCurve(to: CGPoint(x: 160, y: 55), control1: CGPoint(x: 150, y: 115), control2: CGPoint(x: 175, y: 80))
            rightLeaf.addCurve(to: CGPoint(x: 128, y: 115), control1: CGPoint(x: 140, y: 40), control2: CGPoint(x: 128, y: 85))
            rightLeaf.closeSubpath()
            context.fill(rightLeaf, with: .color(Color(red: 0.85, green: 0.98, blue: 0.62)))

            // Stem
            var stem = Path()
            stem.move(to: CGPoint(x: 128, y: 150))
            stem.addLine(to: CGPoint(x: 128, y: 100))
            context.stroke(
                stem,
                with: .color(Color(red: 0.75, green: 0.95, blue: 0.39)),
                style: StrokeStyle(lineWidth: 7, lineCap: .round)
            )
        }
        .frame(width: size, height: size)
    }
}
