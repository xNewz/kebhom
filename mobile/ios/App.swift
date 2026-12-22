import SwiftUI
import WebKit
import WidgetKit
import UIKit
import ActivityKit

@main struct Kebhom: App {
    @StateObject private var controller = WebAppController()
    @AppStorage("visible", store: Store.prefs) private var visible = true
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            Group {
                if controller.site.isEmpty {
                    SiteSetupView(controller: controller)
                } else {
                    MainWebView(controller: controller)
                }
            }
            .tint(KebhomTheme.mint)
            .onOpenURL { url in
                controller.handleDeepLink(url)
            }
            .onChange(of: scenePhase) { _, phase in
                if phase == .active {
                    Task { await controller.syncLiveActivity() }
                }
            }
            .sheet(isPresented: $controller.showWidgetSettings) {
                WidgetSettingsSheet(controller: controller, visible: $visible)
            }
        }
    }
}

// MARK: - Main WebView Screen

struct MainWebView: View {
    @ObservedObject var controller: WebAppController

    var body: some View {
        ZStack(alignment: .top) {
            controller.topBarColor.ignoresSafeArea()

            KebhomWebViewRepresentable(controller: controller)
                .ignoresSafeArea(.container, edges: .bottom)

            if controller.isLoading && !controller.showSplash {
                ProgressView()
                    .progressViewStyle(.linear)
                    .tint(KebhomTheme.mint)
                    .padding(.top, 1)
            }

            if let error = controller.loadError {
                VStack(spacing: 14) {
                    KebhomLogo(size: 64)
                    Text("ไม่สามารถเชื่อมต่อเว็บ Kebhom ได้")
                        .font(.headline)
                        .foregroundStyle(.white)
                    Text(error)
                        .font(.caption)
                        .foregroundStyle(.white.opacity(0.7))
                        .multilineTextAlignment(.center)
                    HStack(spacing: 12) {
                        Button("ลองใหม่") { controller.reload() }
                            .buttonStyle(.borderedProminent)
                            .tint(KebhomTheme.mint)
                            .foregroundStyle(.black)
                        Button("ตั้งค่า URL") { controller.showWidgetSettings = true }
                            .buttonStyle(.bordered)
                            .foregroundStyle(.white)
                    }
                }
                .padding(24)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color(red: 0.02, green: 0.12, blue: 0.10))
            }

            if controller.showSplash && controller.loadError == nil {
                SplashLoadingView()
                    .transition(.opacity)
                    .zIndex(10)
            }

            if let toast = controller.statusToast {
                HStack(spacing: 8) {
                    Image(systemName: "checkmark.circle.fill").foregroundStyle(KebhomTheme.mint)
                    Text(toast).font(.caption.bold()).foregroundStyle(.white)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 9)
                .background(.ultraThinMaterial, in: Capsule())
                .overlay(Capsule().stroke(KebhomTheme.mint.opacity(0.4), lineWidth: 1))
                .padding(.top, 12)
                .transition(.move(edge: .top).combined(with: .opacity))
                .zIndex(20)
            }
        }
        .preferredColorScheme(controller.showSplash ? .dark : (controller.isDarkTheme ? .dark : .light))
        .animation(.easeOut(duration: 0.35), value: controller.showSplash)
    }
}

struct SplashLoadingView: View {
    @State private var appeared = false
    @State private var pulse = false

    var body: some View {
        ZStack {
            KebhomTheme.widgetBackground.ignoresSafeArea()

            VStack(spacing: 20) {
                ZStack {
                    Circle()
                        .fill(KebhomTheme.mint.opacity(pulse ? 0.22 : 0.08))
                        .frame(width: 136, height: 136)
                        .blur(radius: 18)
                        .scaleEffect(pulse ? 1.08 : 0.92)

                    KebhomLogo(size: 88)
                        .shadow(color: .black.opacity(0.35), radius: 14, y: 6)
                        .scaleEffect(appeared ? 1.0 : 0.86)
                        .opacity(appeared ? 1.0 : 0.0)
                }

                VStack(spacing: 6) {
                    Text("Kebhom")
                        .font(.title.bold())
                        .foregroundStyle(.white)
                    Text("กำลังโหลดข้อมูลการเงิน...")
                        .font(.caption)
                        .foregroundStyle(.white.opacity(0.72))
                }
                .opacity(appeared ? 1.0 : 0.0)

                ProgressView()
                    .tint(KebhomTheme.mint)
                    .scaleEffect(1.1)
                    .padding(.top, 6)
            }
        }
        .onAppear {
            withAnimation(.spring(response: 0.5, dampingFraction: 0.75)) {
                appeared = true
            }
            withAnimation(.easeInOut(duration: 1.4).repeatForever(autoreverses: true)) {
                pulse = true
            }
        }
    }
}

// MARK: - First-time URL Setup (only shown if no site URL saved yet)

struct SiteSetupView: View {
    @ObservedObject var controller: WebAppController
    @State private var input = ""
    @State private var error: String?

    var body: some View {
        ZStack {
            LinearGradient(
                colors: [KebhomTheme.bgTop, KebhomTheme.bgBottom],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
            .ignoresSafeArea()

            VStack(spacing: 20) {
                Spacer()
                KebhomLogo(size: 80)
                    .shadow(color: .black.opacity(0.35), radius: 12, y: 6)

                VStack(spacing: 6) {
                    Text("Kebhom")
                        .font(.largeTitle.bold())
                        .foregroundStyle(.white)
                    Text("กรอก URL เว็บ Kebhom ของคุณเพื่อเริ่มใช้งาน\nระบบจะเชื่อมวิดเจ็ตให้อัตโนมัติหลังล็อกอิน")
                        .font(.subheadline)
                        .foregroundStyle(.white.opacity(0.78))
                        .multilineTextAlignment(.center)
                }

                VStack(spacing: 12) {
                    TextField("วางลิงก์เว็บ Kebhom (ขึ้นต้นด้วย https)", text: $input)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .keyboardType(.URL)
                        .padding(14)
                        .background(.white.opacity(0.10), in: RoundedRectangle(cornerRadius: 14))
                        .overlay(RoundedRectangle(cornerRadius: 14).stroke(.white.opacity(0.18), lineWidth: 1))
                        .foregroundStyle(.white)

                    if let error {
                        Text(error).font(.caption).foregroundStyle(KebhomTheme.over)
                    }

                    Button {
                        if let clean = normalizeSiteURL(input) {
                            error = nil
                            controller.setSite(clean)
                        } else {
                            error = "กรุณากรอก URL ที่ขึ้นต้นด้วย https"
                        }
                    } label: {
                        Text("เข้าสู่ Kebhom")
                            .font(.headline)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 14)
                            .background(KebhomTheme.mint, in: RoundedRectangle(cornerRadius: 14))
                            .foregroundStyle(Color(red: 0.01, green: 0.16, blue: 0.12))
                    }
                    .disabled(input.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
                .padding(20)
                .background(KebhomTheme.surface, in: RoundedRectangle(cornerRadius: 22))
                .overlay(RoundedRectangle(cornerRadius: 22).stroke(KebhomTheme.surfaceBorder, lineWidth: 1))

                Spacer()
            }
            .padding(24)
        }
        .preferredColorScheme(.dark)
    }
}

// MARK: - Native Widget Settings Sheet (opened from Web Menu -> วิดเจ็ตหน้าจอหลัก)

struct WidgetSettingsSheet: View {
    @ObservedObject var controller: WebAppController
    @Binding var visible: Bool
    @Environment(\.dismiss) private var dismiss
    @State private var siteInput = ""
    @State private var editingSite = false
    @State private var siteError: String?

    var body: some View {
        NavigationStack {
            ZStack {
                LinearGradient(
                    colors: [Color(red: 0.02, green: 0.16, blue: 0.13), Color(red: 0.01, green: 0.08, blue: 0.07)],
                    startPoint: .top,
                    endPoint: .bottom
                )
                .ignoresSafeArea()

                ScrollView {
                    VStack(spacing: 16) {
                        HStack(spacing: 12) {
                            KebhomLogo(size: 46)
                            VStack(alignment: .leading, spacing: 3) {
                                Text("วิดเจ็ตหน้าจอหลัก")
                                    .font(.headline)
                                    .foregroundStyle(.white)
                                Text(controller.isPaired ? "เชื่อมต่ออัตโนมัติแล้ว" : "กำลังรอการเชื่อมต่อจากบัญชีที่ล็อกอิน")
                                    .font(.caption)
                                    .foregroundStyle(controller.isPaired ? KebhomTheme.mint : .orange)
                            }
                            Spacer()
                        }
                        .padding(16)
                        .background(KebhomTheme.surface, in: RoundedRectangle(cornerRadius: 18))
                        .overlay(RoundedRectangle(cornerRadius: 18).stroke(KebhomTheme.surfaceBorder, lineWidth: 1))

                        VStack(spacing: 12) {
                            Toggle(isOn: $visible) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("แสดงยอดบนวิดเจ็ต")
                                        .font(.subheadline.weight(.semibold))
                                        .foregroundStyle(.white)
                                    Text("ปิดไว้เพื่อซ่อนตัวเลขเป็น ฿ ••••••")
                                        .font(.caption2)
                                        .foregroundStyle(.white.opacity(0.65))
                                }
                            }
                            .onChange(of: visible) { _, _ in
                                WidgetCenter.shared.reloadAllTimelines()
                                Task { await controller.syncLiveActivity() }
                            }

                            Divider().overlay(.white.opacity(0.12))

                            Toggle(isOn: Binding(
                                get: { controller.liveActivityEnabled },
                                set: { controller.setLiveActivityEnabled($0) }
                            )) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("แสดงงบวันนี้บน Dynamic Island")
                                        .font(.subheadline.weight(.semibold))
                                        .foregroundStyle(.white)
                                    Text("กดค้างที่ Dynamic Island เพื่อดูงบและกดเพิ่มรายการด่วน")
                                        .font(.caption2)
                                        .foregroundStyle(.white.opacity(0.65))
                                }
                            }

                            Divider().overlay(.white.opacity(0.12))

                            Button {
                                WidgetCenter.shared.reloadAllTimelines()
                                Task { await controller.syncLiveActivity(forceStart: controller.liveActivityEnabled) }
                                controller.showToast("รีเฟรชวิดเจ็ตและ Dynamic Island แล้ว")
                                dismiss()
                            } label: {
                                HStack {
                                    Image(systemName: "arrow.clockwise")
                                    Text("รีเฟรชวิดเจ็ต & Dynamic Island").fontWeight(.semibold)
                                    Spacer()
                                }
                                .padding(.vertical, 4)
                                .foregroundStyle(KebhomTheme.mint)
                            }

                            Divider().overlay(.white.opacity(0.12))

                            Button {
                                controller.triggerAutoPairFromWeb()
                                dismiss()
                            } label: {
                                HStack {
                                    Image(systemName: "link.badge.plus")
                                    Text("ซิงก์สิทธิ์วิดเจ็ตใหม่อัตโนมัติ").fontWeight(.semibold)
                                    Spacer()
                                }
                                .padding(.vertical, 4)
                                .foregroundStyle(.white)
                            }
                        }
                        .padding(16)
                        .background(KebhomTheme.surface, in: RoundedRectangle(cornerRadius: 18))
                        .overlay(RoundedRectangle(cornerRadius: 18).stroke(KebhomTheme.surfaceBorder, lineWidth: 1))

                        let items: [(String, String, String)] = [
                            ("calendar", "งบรายวัน", "Small · Medium · ล็อกสกรีน"),
                            ("rectangle.grid.2x2.fill", "ภาพรวมการเงิน", "Medium · Large"),
                            ("banknote.fill", "ยอดคงเหลือ", "Small · Medium · ล็อกสกรีน"),
                            ("bolt.fill", "ทางลัดด่วน", "Small · ซ่อนยอดเงิน"),
                        ]
                        VStack(alignment: .leading, spacing: 10) {
                            Text("วิดเจ็ตที่เพิ่มได้").font(.subheadline.bold()).foregroundStyle(.white)
                            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                                ForEach(items, id: \.1) { icon, title, subtitle in
                                    VStack(alignment: .leading, spacing: 5) {
                                        Image(systemName: icon)
                                            .font(.subheadline.bold())
                                            .foregroundStyle(KebhomTheme.mint)
                                        Text(title).font(.caption.bold()).foregroundStyle(.white)
                                        Text(subtitle).font(.caption2).foregroundStyle(.white.opacity(0.62))
                                    }
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .padding(12)
                                    .background(.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
                                }
                            }
                            Text("กดค้างหน้าจอหลักหรือหน้าจอล็อก → แตะ + → ค้นหา Kebhom")
                                .font(.caption2)
                                .foregroundStyle(.white.opacity(0.6))
                        }
                        .padding(16)
                        .background(KebhomTheme.surface, in: RoundedRectangle(cornerRadius: 18))
                        .overlay(RoundedRectangle(cornerRadius: 18).stroke(KebhomTheme.surfaceBorder, lineWidth: 1))

                        VStack(alignment: .leading, spacing: 10) {
                            HStack {
                                Text("URL เว็บ Kebhom").font(.caption.bold()).foregroundStyle(.white.opacity(0.75))
                                Spacer()
                                Button(editingSite ? "ยกเลิก" : "เปลี่ยน") {
                                    siteInput = controller.site
                                    siteError = nil
                                    editingSite.toggle()
                                }
                                .font(.caption.bold())
                                .foregroundStyle(KebhomTheme.mint)
                            }
                            if editingSite {
                                TextField("วางลิงก์เว็บ Kebhom", text: $siteInput)
                                    .textInputAutocapitalization(.never)
                                    .autocorrectionDisabled()
                                    .keyboardType(.URL)
                                    .padding(10)
                                    .background(.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 10))
                                    .foregroundStyle(.white)
                                if let siteError {
                                    Text(siteError).font(.caption2).foregroundStyle(KebhomTheme.over)
                                }
                                Button("บันทึก URL") {
                                    if let clean = normalizeSiteURL(siteInput) {
                                        controller.setSite(clean)
                                        editingSite = false
                                        dismiss()
                                    } else {
                                        siteError = "กรุณากรอก URL ที่ขึ้นต้นด้วย https"
                                    }
                                }
                                .buttonStyle(.borderedProminent)
                                .tint(KebhomTheme.mint)
                                .foregroundStyle(.black)
                            } else {
                                Text(controller.site)
                                    .font(.caption)
                                    .foregroundStyle(.white.opacity(0.85))
                                    .lineLimit(1)
                                    .truncationMode(.middle)
                            }
                        }
                        .padding(16)
                        .background(KebhomTheme.surface, in: RoundedRectangle(cornerRadius: 18))
                        .overlay(RoundedRectangle(cornerRadius: 18).stroke(KebhomTheme.surfaceBorder, lineWidth: 1))
                    }
                    .padding(18)
                }
            }
            .navigationTitle("ตั้งค่าวิดเจ็ต")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("เสร็จสิ้น") { dismiss() }
                        .foregroundStyle(KebhomTheme.mint)
                }
            }
        }
        .preferredColorScheme(.dark)
    }
}

// MARK: - WebView Representable

struct KebhomWebViewRepresentable: UIViewRepresentable {
    @ObservedObject var controller: WebAppController

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        config.userContentController.add(controller, name: "kebhom")

        let themeScript = WKUserScript(
            source: #"""
            (function() {
              function syncTheme() {
                try {
                  var header = document.querySelector('header');
                  var bg = header ? getComputedStyle(header).backgroundColor : '';
                  if (!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') {
                    bg = getComputedStyle(document.body).backgroundColor;
                  }
                  if (!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') {
                    bg = getComputedStyle(document.documentElement).backgroundColor;
                  }
                  var m = bg && bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
                  if (m && window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.kebhom) {
                    var r = parseInt(m[1], 10), g = parseInt(m[2], 10), b = parseInt(m[3], 10);
                    var lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
                    window.webkit.messageHandlers.kebhom.postMessage({
                      type: 'theme', r: r / 255, g: g / 255, b: b / 255, isDark: lum < 0.5
                    });
                  }
                } catch (e) {}
              }
              if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', syncTheme);
              } else {
                syncTheme();
              }
              window.addEventListener('load', syncTheme);
              var obs = new MutationObserver(function() { requestAnimationFrame(syncTheme); });
              obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
            })();
            """#,
            injectionTime: .atDocumentEnd,
            forMainFrameOnly: true
        )
        config.userContentController.addUserScript(themeScript)

        if Store.key.isEmpty {
            let script = WKUserScript(
                source: "window.__kebhomNeedsPair = true;",
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true
            )
            config.userContentController.addUserScript(script)
        }

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = controller
        webView.uiDelegate = controller
        webView.allowsBackForwardNavigationGestures = true
        webView.isOpaque = false
        let defaultBg = UIColor(red: 0.09, green: 0.09, blue: 0.095, alpha: 1)
        webView.backgroundColor = defaultBg
        webView.scrollView.backgroundColor = defaultBg

        let refresh = UIRefreshControl()
        refresh.tintColor = UIColor(red: 0.44, green: 0.91, blue: 0.72, alpha: 1)
        refresh.addTarget(controller, action: #selector(WebAppController.handlePullToRefresh(_:)), for: .valueChanged)
        webView.scrollView.refreshControl = refresh

        controller.webView = webView
        controller.loadInitialURL()
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

// MARK: - WebAppController

final class WebAppController: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    @Published var site: String = Store.site
    @Published var isPaired: Bool = !Store.key.isEmpty
    @Published var isLoading: Bool = false
    @Published var showSplash: Bool = !Store.site.isEmpty
    @Published var loadError: String?
    @Published var showWidgetSettings: Bool = false
    @Published var statusToast: String?
    @Published var topBarColor: Color = Color(red: 0.09, green: 0.09, blue: 0.095)
    @Published var isDarkTheme: Bool = true
    @Published var liveActivityEnabled: Bool = Store.liveActivityEnabled

    weak var webView: WKWebView?
    private var pendingAction: String?
    private var pendingAuthToken: String?

    override init() {
        super.init()
        if Store.prefs.object(forKey: "visible") == nil {
            Store.prefs.set(true, forKey: "visible")
        }
        if showSplash {
            DispatchQueue.main.asyncAfter(deadline: .now() + 6.0) { [weak self] in
                self?.dismissSplash()
            }
        }
    }

    private func dismissSplash() {
        if showSplash {
            withAnimation(.easeOut(duration: 0.35)) {
                showSplash = false
            }
        }
    }

    func setSite(_ newSite: String) {
        if Store.site != newSite {
            pendingAuthToken = nil
            Store.clear()
            isPaired = false
            WidgetCenter.shared.reloadAllTimelines()
            Task { await stopLiveActivity() }
        }
        Store.prefs.set(newSite, forKey: "site")
        site = newSite
        loadError = nil
        loadInitialURL()
    }

    func loadInitialURL() {
        guard !site.isEmpty else { return }
        var urlString = site
        if let action = pendingAction {
            urlString += "/?widget=" + action
            pendingAction = nil
        }
        guard let url = URL(string: urlString) else { return }
        loadError = nil
        webView?.load(URLRequest(url: url))
    }

    func reload() {
        loadError = nil
        if webView?.url != nil {
            webView?.reload()
        } else {
            loadInitialURL()
        }
    }

    @objc func handlePullToRefresh(_ sender: UIRefreshControl) {
        reload()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) {
            sender.endRefreshing()
        }
    }

    func handleDeepLink(_ url: URL) {
        guard url.scheme == "kebhom" else { return }
        let host = url.host ?? ""
        if host == "auth" {
            handleAuthCallback(url)
            return
        }
        if host == "settings" {
            showWidgetSettings = true
            return
        }
        if host == "add" || host == "scan" {
            if let webView, webView.url != nil {
                let js = "if (window.__kebhomOpenAction) { window.__kebhomOpenAction('\(host)'); true; } else { false; }"
                webView.evaluateJavaScript(js) { [weak self] result, _ in
                    if (result as? Bool) != true, let self, let target = URL(string: self.site + "/?widget=" + host) {
                        webView.load(URLRequest(url: target))
                    }
                }
            } else {
                pendingAction = host
            }
        }
    }

    private func handleAuthCallback(_ callbackURL: URL) {
        let fragment = callbackURL.fragment ?? ""
        var params: [String: String] = [:]
        for pair in fragment.split(separator: "&") {
            let kv = pair.split(separator: "=", maxSplits: 1)
            if kv.count == 2,
               let k = String(kv[0]).removingPercentEncoding,
               let v = String(kv[1]).removingPercentEncoding {
                params[k] = v
            }
        }
        if let code = params["code"] {
            Task { await pairWidget(origin: site, code: code, notify: true) }
        }
        if let token = params["token"] {
            completeWebAuth(token)
        }
    }

    private func completeWebAuth(_ token: String) {
        DispatchQueue.main.async { [weak self] in
            guard let self, let url = self.webView?.url,
                  normalizeSiteURL(url.absoluteString) == self.site else { return }
            guard let encoded = try? JSONEncoder().encode(token),
                  let literal = String(data: encoded, encoding: .utf8) else { return }
            let js = "if (window.__kebhomCompleteAuth) { window.__kebhomCompleteAuth(\(literal)); true; } else { false; }"
            self.webView?.evaluateJavaScript(js) { [weak self] result, _ in
                if (result as? Bool) != true {
                    self?.pendingAuthToken = token
                    if let self, let url = URL(string: self.site + "/login") {
                        self.webView?.load(URLRequest(url: url))
                    }
                }
            }
        }
    }

    func triggerAutoPairFromWeb() {
        let js = """
        (async () => {
          window.__kebhomNeedsPair = true;
          location.reload();
        })();
        """
        webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    func showToast(_ message: String) {
        DispatchQueue.main.async {
            withAnimation { self.statusToast = message }
            DispatchQueue.main.asyncAfter(deadline: .now() + 2.6) {
                withAnimation {
                    if self.statusToast == message { self.statusToast = nil }
                }
            }
        }
    }

    // MARK: - JS Bridge

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let url = message.frameInfo.request.url,
              normalizeSiteURL(url.absoluteString) == site,
              message.name == "kebhom", let body = message.body as? [String: Any],
              let type = body["type"] as? String else { return }

        switch type {
        case "theme":
            if let r = body["r"] as? Double, let g = body["g"] as? Double, let b = body["b"] as? Double {
                let dark = (body["isDark"] as? Bool) ?? true
                DispatchQueue.main.async {
                    self.topBarColor = Color(red: r, green: g, blue: b)
                    self.isDarkTheme = dark
                    let uiColor = UIColor(red: r, green: g, blue: b, alpha: 1)
                    self.webView?.backgroundColor = uiColor
                    self.webView?.scrollView.backgroundColor = uiColor
                }
            }
        case "startAuth":
            startNativeGoogleAuth()
        case "pair":
            if let origin = body["origin"] as? String, let code = body["code"] as? String {
                Task { await pairWidget(origin: origin, code: code, notify: true) }
            }
        case "refreshWidgets":
            WidgetCenter.shared.reloadAllTimelines()
            Task { await self.syncLiveActivity() }
        case "openWidgetSettings":
            DispatchQueue.main.async { self.showWidgetSettings = true }
        default:
            break
        }
    }

    // MARK: - Dynamic Island / Live Activity

    func setLiveActivityEnabled(_ enabled: Bool) {
        Store.prefs.set(enabled, forKey: "liveActivityEnabled")
        liveActivityEnabled = enabled
        if enabled {
            Task {
                await syncLiveActivity(forceStart: true)
                showToast("เปิด Dynamic Island แล้ว")
            }
        } else {
            Task {
                await stopLiveActivity()
                showToast("ปิด Dynamic Island แล้ว")
            }
        }
    }

    func syncLiveActivity(forceStart: Bool = false) async {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        let currentSite = Store.site
        let currentKey = Store.key
        guard Store.visible, !currentSite.isEmpty, !currentKey.isEmpty else {
            await stopLiveActivity()
            return
        }

        let existing = Activity<KebhomActivityAttributes>.activities
        guard forceStart || Store.liveActivityEnabled || !existing.isEmpty else { return }

        do {
            let data = try await API.call(currentSite, "balance", currentKey)
            guard currentKey == Store.key, currentSite == Store.site else { return }
            Store.cache(data, for: currentKey)
            let balance = Double(data.balance ?? "") ?? 0
            let dailyBudget = Double(data.dailyBudget ?? "") ?? 0
            let dailyRemaining = Double(data.dailyRemaining ?? "") ?? 0
            let spentToday = Double(data.spentToday ?? "") ?? 0
            let monthlyBudget = Double(data.monthlyBudget ?? "") ?? 0

            let state = KebhomActivityAttributes.ContentState(
                dailyRemaining: dailyRemaining,
                dailyBudget: dailyBudget,
                spentToday: spentToday,
                balance: balance,
                hasBudget: monthlyBudget > 0,
                hidden: !Store.visible,
                updatedAt: Date()
            )
            let content = ActivityContent(state: state, staleDate: Date().addingTimeInterval(3600))

            if let first = existing.first {
                await first.update(content)
                for extra in existing.dropFirst() {
                    await extra.end(nil, dismissalPolicy: .immediate)
                }
            } else if forceStart || Store.liveActivityEnabled {
                _ = try Activity.request(
                    attributes: KebhomActivityAttributes(),
                    content: content,
                    pushType: nil
                )
            }
        } catch {
            if (error as? URLError)?.code == .userAuthenticationRequired {
                await stopLiveActivity()
                WidgetCenter.shared.reloadAllTimelines()
            }
        }
    }

    func stopLiveActivity() async {
        for activity in Activity<KebhomActivityAttributes>.activities {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
    }

    // MARK: - System Safari Google Sign-In (avoids WKWebView/ASWebAuth sessionStorage partitioning)

    private func startNativeGoogleAuth() {
        guard let url = URL(string: site + "/login?native=1") else { return }
        DispatchQueue.main.async {
            UIApplication.shared.open(url)
        }
    }

    private func pairWidget(origin: String, code: String, notify: Bool) async {
        do {
            guard origin == Store.site, let key = try await API.call(origin, "pair", code).key else { return }
            guard origin == Store.site, Store.setKey(key) else {
                showToast("เก็บรหัสจับคู่ใน Keychain ไม่สำเร็จ")
                return
            }
            if Store.prefs.object(forKey: "visible") == nil {
                Store.prefs.set(true, forKey: "visible")
            }
            await MainActor.run {
                self.isPaired = true
                WidgetCenter.shared.reloadAllTimelines()
                if notify { self.showToast("เชื่อมวิดเจ็ตอัตโนมัติแล้ว") }
            }
            await syncLiveActivity()
        } catch {
            // Silently ignore; user can re-sync from Widget Settings
        }
    }

    // MARK: - WKNavigationDelegate

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        DispatchQueue.main.async {
            self.isLoading = true
            self.loadError = nil
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        DispatchQueue.main.async {
            self.isLoading = false
            self.dismissSplash()
            if let token = self.pendingAuthToken {
                self.pendingAuthToken = nil
                self.completeWebAuth(token)
            }
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let nsError = error as NSError
        if nsError.code == NSURLErrorCancelled { return }
        DispatchQueue.main.async {
            self.isLoading = false
            self.dismissSplash()
            self.loadError = error.localizedDescription
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            if url.host == URL(string: site)?.host {
                webView.load(navigationAction.request)
            } else {
                UIApplication.shared.open(url)
            }
        }
        return nil
    }
}

private func normalizeSiteURL(_ raw: String) -> String? {
    var trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.hasSuffix("/") { trimmed.removeLast() }
    guard let url = URL(string: trimmed), url.scheme == "https", let host = url.host, !host.isEmpty else {
        return nil
    }
    if let port = url.port {
        return "https://\(host):\(port)"
    }
    return "https://\(host)"
}
