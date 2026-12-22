import AppKit
import QuartzCore
import WebKit

// MARK: - Persistent Store

enum DesktopStore {
    static let defaultSite = "https://money.pargorn.com"
    private static let siteKey = "kebhom.desktop.site"
    private static let zoomKey = "kebhom.desktop.zoom"

    static var site: String {
        get {
            let raw = UserDefaults.standard.string(forKey: siteKey) ?? ""
            return normalizeSiteURL(raw) ?? defaultSite
        }
        set { UserDefaults.standard.set(newValue, forKey: siteKey) }
    }

    static var pageZoom: Double {
        get {
            let val = UserDefaults.standard.double(forKey: zoomKey)
            return val > 0 ? val : 1.0
        }
        set { UserDefaults.standard.set(newValue, forKey: zoomKey) }
    }
}

func normalizeSiteURL(_ raw: String) -> String? {
    var trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.hasSuffix("/") { trimmed.removeLast() }
    guard let url = URL(string: trimmed),
          url.scheme?.lowercased() == "https",
          let host = url.host,
          !host.isEmpty else {
        return nil
    }
    if let port = url.port {
        return "https://\(host):\(port)"
    }
    return "https://\(host)"
}

// MARK: - Theme Palette

enum KebhomPalette {
    static let bgTop = NSColor(srgbRed: 0.03, green: 0.29, blue: 0.23, alpha: 1.0)
    static let bgBottom = NSColor(srgbRed: 0.015, green: 0.14, blue: 0.12, alpha: 1.0)
    static let mint = NSColor(srgbRed: 0.44, green: 0.91, blue: 0.72, alpha: 1.0)
    static let over = NSColor(srgbRed: 1.0, green: 0.49, blue: 0.43, alpha: 1.0)
    static let darkText = NSColor(srgbRed: 0.01, green: 0.16, blue: 0.12, alpha: 1.0)
}

// MARK: - Custom Kebhom Logo View (CoreGraphics)

final class KebhomLogoView: NSView {
    override var isFlipped: Bool { true }

    override func draw(_ dirtyRect: NSRect) {
        guard let ctx = NSGraphicsContext.current?.cgContext else { return }
        let colorSpace = CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB()
        let s = min(bounds.width, bounds.height) / 256.0
        ctx.saveGState()
        ctx.scaleBy(x: s, y: s)

        // Emerald circle
        let circleRect = CGRect(x: 8, y: 8, width: 240, height: 240)
        ctx.saveGState()
        ctx.addEllipse(in: circleRect)
        ctx.clip()
        let bgColors = [
            CGColor(colorSpace: colorSpace, components: [0.20, 0.83, 0.60, 1.0])!,
            CGColor(colorSpace: colorSpace, components: [0.02, 0.59, 0.41, 1.0])!,
        ] as CFArray
        if let grad = CGGradient(colorsSpace: colorSpace, colors: bgColors, locations: [0, 1]) {
            ctx.drawLinearGradient(grad, start: CGPoint(x: 16, y: 16), end: CGPoint(x: 240, y: 240), options: [])
        }
        ctx.restoreGState()

        // Coin shadow
        ctx.setFillColor(CGColor(colorSpace: colorSpace, components: [0.01, 0.22, 0.16, 0.45])!)
        ctx.fillEllipse(in: CGRect(x: 86, y: 176, width: 84, height: 20))

        // Golden coin
        let coinRect = CGRect(x: 86, y: 113, width: 84, height: 84)
        ctx.saveGState()
        ctx.addEllipse(in: coinRect)
        ctx.clip()
        let coinColors = [
            CGColor(colorSpace: colorSpace, components: [1.0, 0.94, 0.54, 1.0])!,
            CGColor(colorSpace: colorSpace, components: [0.92, 0.70, 0.03, 1.0])!,
        ] as CFArray
        if let coinGrad = CGGradient(colorsSpace: colorSpace, colors: coinColors, locations: [0, 1]) {
            ctx.drawLinearGradient(coinGrad, start: CGPoint(x: 86, y: 113), end: CGPoint(x: 170, y: 197), options: [])
        }
        ctx.restoreGState()

        // Inner coin ring
        ctx.setStrokeColor(CGColor(colorSpace: colorSpace, components: [0.79, 0.54, 0.02, 0.5])!)
        ctx.setLineWidth(4.5)
        ctx.strokeEllipse(in: CGRect(x: 99, y: 126, width: 58, height: 58))

        // Coin bar
        ctx.setStrokeColor(CGColor(colorSpace: colorSpace, components: [0.79, 0.54, 0.02, 0.6])!)
        ctx.setLineWidth(6.5)
        ctx.setLineCap(.round)
        ctx.beginPath()
        ctx.move(to: CGPoint(x: 128, y: 134))
        ctx.addLine(to: CGPoint(x: 128, y: 176))
        ctx.strokePath()

        // Left leaf
        let leftLeaf = CGMutablePath()
        leftLeaf.move(to: CGPoint(x: 128, y: 120))
        leftLeaf.addCurve(to: CGPoint(x: 95, y: 70), control1: CGPoint(x: 100, y: 120), control2: CGPoint(x: 75, y: 90))
        leftLeaf.addCurve(to: CGPoint(x: 128, y: 120), control1: CGPoint(x: 110, y: 55), control2: CGPoint(x: 128, y: 90))
        leftLeaf.closeSubpath()
        ctx.setFillColor(CGColor(colorSpace: colorSpace, components: [0.93, 0.99, 0.80, 1.0])!)
        ctx.addPath(leftLeaf)
        ctx.fillPath()

        // Right leaf
        let rightLeaf = CGMutablePath()
        rightLeaf.move(to: CGPoint(x: 128, y: 115))
        rightLeaf.addCurve(to: CGPoint(x: 160, y: 55), control1: CGPoint(x: 150, y: 115), control2: CGPoint(x: 175, y: 80))
        rightLeaf.addCurve(to: CGPoint(x: 128, y: 115), control1: CGPoint(x: 140, y: 40), control2: CGPoint(x: 128, y: 85))
        rightLeaf.closeSubpath()
        ctx.setFillColor(CGColor(colorSpace: colorSpace, components: [0.85, 0.98, 0.62, 1.0])!)
        ctx.addPath(rightLeaf)
        ctx.fillPath()

        // Stem
        ctx.setStrokeColor(CGColor(colorSpace: colorSpace, components: [0.75, 0.95, 0.39, 1.0])!)
        ctx.setLineWidth(7.0)
        ctx.setLineCap(.round)
        ctx.beginPath()
        ctx.move(to: CGPoint(x: 128, y: 150))
        ctx.addLine(to: CGPoint(x: 128, y: 100))
        ctx.strokePath()

        ctx.restoreGState()
    }
}

// MARK: - Gradient Backdrop View

final class EmeraldGradientView: NSView {
    private let gradientLayer = CAGradientLayer()

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
        gradientLayer.colors = [KebhomPalette.bgTop.cgColor, KebhomPalette.bgBottom.cgColor]
        gradientLayer.startPoint = CGPoint(x: 0, y: 1)
        gradientLayer.endPoint = CGPoint(x: 1, y: 0)
        layer?.addSublayer(gradientLayer)
    }

    required init?(coder: NSCoder) { fatalError() }

    override func layout() {
        super.layout()
        gradientLayer.frame = bounds
    }
}

// MARK: - Main View Controller

final class MainViewController: NSViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKDownloadDelegate {
    private var webView: WKWebView!
    private var splashView: EmeraldGradientView!
    private var setupView: EmeraldGradientView!
    private var setupInput: NSTextField!
    private var setupErrorLabel: NSTextField!

    private var errorOverlay: NSView!
    private var errorMessageLabel: NSTextField!

    private var progressBar: NSProgressIndicator!

    private var toastContainer: NSVisualEffectView!
    private var toastLabel: NSTextField!
    private var toastFinderButton: NSButton!
    private var toastHideWorkItem: DispatchWorkItem?
    private var lastSavedFileURL: URL?

    private var site: String = DesktopStore.site
    private var pageZoom: Double = DesktopStore.pageZoom
    private var pendingAuthToken: String?
    private var downloadDestinations: [ObjectIdentifier: URL] = [:]
    private var progressObservation: NSKeyValueObservation?
    weak var widgetManager: DesktopWidgetManager?

    override func loadView() {
        let root = NSView(frame: NSRect(x: 0, y: 0, width: 1280, height: 840))
        root.wantsLayer = true
        root.layer?.backgroundColor = NSColor(srgbRed: 0.04, green: 0.06, blue: 0.06, alpha: 1).cgColor
        self.view = root
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        setupWebView()
        setupProgressBar()
        setupErrorOverlay()
        setupSplashView()
        setupSiteSetupView()
        setupToastView()

        if site.isEmpty {
            splashView.isHidden = true
            setupView.isHidden = false
        } else {
            setupView.isHidden = true
            splashView.isHidden = false
            loadInitialURL()
            DispatchQueue.main.asyncAfter(deadline: .now() + 6.0) { [weak self] in
                self?.dismissSplash()
            }
        }
    }

    // MARK: - UI Setup

    private func setupWebView() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")
        config.userContentController.add(self, name: "kebhom")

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

        if WidgetStore.key.isEmpty {
            let pairScript = WKUserScript(
                source: "window.__kebhomNeedsPair = true;",
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true
            )
            config.userContentController.addUserScript(pairScript)
        }

        webView = WKWebView(frame: view.bounds, configuration: config)
        webView.translatesAutoresizingMaskIntoConstraints = false
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.allowsMagnification = true
        webView.pageZoom = CGFloat(pageZoom)
        webView.setValue(false, forKey: "drawsBackground")

        view.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.topAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])

        progressObservation = webView.observe(\.estimatedProgress, options: [.new]) { [weak self] wv, _ in
            DispatchQueue.main.async {
                guard let self else { return }
                let progress = wv.estimatedProgress
                if progress >= 1.0 || self.splashView.isHidden == false {
                    self.progressBar.isHidden = true
                } else {
                    self.progressBar.isHidden = false
                    self.progressBar.doubleValue = progress * 100.0
                }
            }
        }
    }

    private func setupProgressBar() {
        progressBar = NSProgressIndicator()
        progressBar.translatesAutoresizingMaskIntoConstraints = false
        progressBar.style = .bar
        progressBar.isIndeterminate = false
        progressBar.minValue = 0
        progressBar.maxValue = 100
        progressBar.isHidden = true
        view.addSubview(progressBar)
        NSLayoutConstraint.activate([
            progressBar.topAnchor.constraint(equalTo: view.topAnchor),
            progressBar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            progressBar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            progressBar.heightAnchor.constraint(equalToConstant: 3),
        ])
    }

    private func setupSplashView() {
        splashView = EmeraldGradientView()
        splashView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(splashView)
        NSLayoutConstraint.activate([
            splashView.topAnchor.constraint(equalTo: view.topAnchor),
            splashView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            splashView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            splashView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])

        let logo = KebhomLogoView()
        logo.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            logo.widthAnchor.constraint(equalToConstant: 92),
            logo.heightAnchor.constraint(equalToConstant: 92),
        ])

        let title = NSTextField(labelWithString: "Kebhom")
        title.font = .systemFont(ofSize: 28, weight: .bold)
        title.textColor = .white

        let subtitle = NSTextField(labelWithString: "กำลังโหลดข้อมูลการเงิน...")
        subtitle.font = .systemFont(ofSize: 13, weight: .regular)
        subtitle.textColor = NSColor.white.withAlphaComponent(0.75)

        let spinner = NSProgressIndicator()
        spinner.style = .spinning
        spinner.controlSize = .regular
        spinner.startAnimation(nil)

        let stack = NSStackView(views: [logo, title, subtitle, spinner])
        stack.orientation = .vertical
        stack.alignment = .centerX
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false

        splashView.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerXAnchor.constraint(equalTo: splashView.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: splashView.centerYAnchor),
        ])
    }

    private func setupSiteSetupView() {
        setupView = EmeraldGradientView()
        setupView.translatesAutoresizingMaskIntoConstraints = false
        setupView.isHidden = true
        view.addSubview(setupView)
        NSLayoutConstraint.activate([
            setupView.topAnchor.constraint(equalTo: view.topAnchor),
            setupView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            setupView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            setupView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])

        let logo = KebhomLogoView()
        logo.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            logo.widthAnchor.constraint(equalToConstant: 84),
            logo.heightAnchor.constraint(equalToConstant: 84),
        ])

        let title = NSTextField(labelWithString: "Kebhom for macOS")
        title.font = .systemFont(ofSize: 28, weight: .bold)
        title.textColor = .white

        let subtitle = NSTextField(wrappingLabelWithString: "กรอก URL เว็บ Kebhom ของคุณเพื่อเริ่มใช้งานบนเดสก์ท็อป")
        subtitle.alignment = .center
        subtitle.font = .systemFont(ofSize: 13)
        subtitle.textColor = NSColor.white.withAlphaComponent(0.8)

        let card = NSView()
        card.translatesAutoresizingMaskIntoConstraints = false
        card.wantsLayer = true
        card.layer?.backgroundColor = NSColor.white.withAlphaComponent(0.09).cgColor
        card.layer?.cornerRadius = 18
        card.layer?.borderWidth = 1
        card.layer?.borderColor = NSColor.white.withAlphaComponent(0.16).cgColor

        setupInput = NSTextField()
        setupInput.placeholderString = "วางลิงก์เว็บ Kebhom (ขึ้นต้นด้วย https)"
        setupInput.font = .systemFont(ofSize: 14)
        setupInput.bezelStyle = .roundedBezel
        setupInput.target = self
        setupInput.action = #selector(submitSiteSetup)

        setupErrorLabel = NSTextField(labelWithString: "")
        setupErrorLabel.font = .systemFont(ofSize: 12)
        setupErrorLabel.textColor = KebhomPalette.over
        setupErrorLabel.isHidden = true

        let openBtn = NSButton(title: "เข้าสู่ Kebhom", target: self, action: #selector(submitSiteSetup))
        openBtn.bezelStyle = .rounded
        openBtn.keyEquivalent = "\r"
        openBtn.contentTintColor = KebhomPalette.mint

        let cardStack = NSStackView(views: [setupInput, setupErrorLabel, openBtn])
        cardStack.orientation = .vertical
        cardStack.alignment = .leading
        cardStack.spacing = 12
        cardStack.translatesAutoresizingMaskIntoConstraints = false

        card.addSubview(cardStack)
        NSLayoutConstraint.activate([
            card.widthAnchor.constraint(equalToConstant: 440),
            cardStack.topAnchor.constraint(equalTo: card.topAnchor, constant: 22),
            cardStack.bottomAnchor.constraint(equalTo: card.bottomAnchor, constant: -22),
            cardStack.leadingAnchor.constraint(equalTo: card.leadingAnchor, constant: 22),
            cardStack.trailingAnchor.constraint(equalTo: card.trailingAnchor, constant: -22),
            setupInput.widthAnchor.constraint(equalTo: cardStack.widthAnchor),
            openBtn.widthAnchor.constraint(equalTo: cardStack.widthAnchor),
        ])

        let mainStack = NSStackView(views: [logo, title, subtitle, card])
        mainStack.orientation = .vertical
        mainStack.alignment = .centerX
        mainStack.spacing = 16
        mainStack.translatesAutoresizingMaskIntoConstraints = false

        setupView.addSubview(mainStack)
        NSLayoutConstraint.activate([
            mainStack.centerXAnchor.constraint(equalTo: setupView.centerXAnchor),
            mainStack.centerYAnchor.constraint(equalTo: setupView.centerYAnchor),
        ])
    }

    private func setupErrorOverlay() {
        errorOverlay = NSView()
        errorOverlay.translatesAutoresizingMaskIntoConstraints = false
        errorOverlay.wantsLayer = true
        errorOverlay.layer?.backgroundColor = NSColor(srgbRed: 0.02, green: 0.12, blue: 0.10, alpha: 1.0).cgColor
        errorOverlay.isHidden = true
        view.addSubview(errorOverlay)
        NSLayoutConstraint.activate([
            errorOverlay.topAnchor.constraint(equalTo: view.topAnchor),
            errorOverlay.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            errorOverlay.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            errorOverlay.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])

        let logo = KebhomLogoView()
        logo.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            logo.widthAnchor.constraint(equalToConstant: 72),
            logo.heightAnchor.constraint(equalToConstant: 72),
        ])

        let heading = NSTextField(labelWithString: "ไม่สามารถเชื่อมต่อเว็บ Kebhom ได้")
        heading.font = .systemFont(ofSize: 18, weight: .semibold)
        heading.textColor = .white

        errorMessageLabel = NSTextField(wrappingLabelWithString: "")
        errorMessageLabel.alignment = .center
        errorMessageLabel.font = .systemFont(ofSize: 13)
        errorMessageLabel.textColor = NSColor.white.withAlphaComponent(0.75)
        errorMessageLabel.preferredMaxLayoutWidth = 420

        let retryBtn = NSButton(title: "ลองใหม่", target: self, action: #selector(reload))
        retryBtn.bezelStyle = .rounded
        retryBtn.keyEquivalent = "\r"

        let settingsBtn = NSButton(title: "ตั้งค่า URL", target: self, action: #selector(openSettingsDialog))
        settingsBtn.bezelStyle = .rounded

        let buttons = NSStackView(views: [retryBtn, settingsBtn])
        buttons.orientation = .horizontal
        buttons.spacing = 12

        let stack = NSStackView(views: [logo, heading, errorMessageLabel, buttons])
        stack.orientation = .vertical
        stack.alignment = .centerX
        stack.spacing = 14
        stack.translatesAutoresizingMaskIntoConstraints = false

        errorOverlay.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerXAnchor.constraint(equalTo: errorOverlay.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: errorOverlay.centerYAnchor),
        ])
    }

    private func setupToastView() {
        toastContainer = NSVisualEffectView()
        toastContainer.translatesAutoresizingMaskIntoConstraints = false
        toastContainer.material = .hudWindow
        toastContainer.blendingMode = .withinWindow
        toastContainer.state = .active
        toastContainer.wantsLayer = true
        toastContainer.layer?.cornerRadius = 18
        toastContainer.layer?.borderWidth = 1
        toastContainer.layer?.borderColor = KebhomPalette.mint.withAlphaComponent(0.45).cgColor
        toastContainer.isHidden = true

        toastLabel = NSTextField(labelWithString: "")
        toastLabel.font = .systemFont(ofSize: 13, weight: .medium)
        toastLabel.textColor = .white

        toastFinderButton = NSButton(title: "เปิดใน Finder", target: self, action: #selector(revealLastSavedFile))
        toastFinderButton.bezelStyle = .inline
        toastFinderButton.isHidden = true

        let row = NSStackView(views: [toastLabel, toastFinderButton])
        row.orientation = .horizontal
        row.spacing = 10
        row.translatesAutoresizingMaskIntoConstraints = false

        toastContainer.addSubview(row)
        view.addSubview(toastContainer)

        NSLayoutConstraint.activate([
            toastContainer.topAnchor.constraint(equalTo: view.topAnchor, constant: 16),
            toastContainer.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            row.topAnchor.constraint(equalTo: toastContainer.topAnchor, constant: 8),
            row.bottomAnchor.constraint(equalTo: toastContainer.bottomAnchor, constant: -8),
            row.leadingAnchor.constraint(equalTo: toastContainer.leadingAnchor, constant: 16),
            row.trailingAnchor.constraint(equalTo: toastContainer.trailingAnchor, constant: -16),
        ])
    }

    // MARK: - Actions

    @objc private func submitSiteSetup() {
        if let clean = normalizeSiteURL(setupInput.stringValue) {
            setupErrorLabel.isHidden = true
            setSite(clean)
        } else {
            setupErrorLabel.stringValue = "กรุณากรอก URL ที่ขึ้นต้นด้วย https"
            setupErrorLabel.isHidden = false
        }
    }

    func setSite(_ newSite: String) {
        if site != newSite {
            WidgetStore.clear(for: site)
            widgetManager?.clearForSiteChange()
        }
        DesktopStore.site = newSite
        site = newSite
        setupView.isHidden = true
        errorOverlay.isHidden = true
        splashView.alphaValue = 1
        splashView.isHidden = false
        loadInitialURL()
        DispatchQueue.main.asyncAfter(deadline: .now() + 5.0) { [weak self] in
            self?.dismissSplash()
        }
    }

    func loadInitialURL() {
        guard !site.isEmpty, let url = URL(string: site) else { return }
        errorOverlay.isHidden = true
        webView.pageZoom = CGFloat(pageZoom)
        webView.load(URLRequest(url: url))
    }

    private func dismissSplash() {
        guard !splashView.isHidden else { return }
        NSAnimationContext.runAnimationGroup({ ctx in
            ctx.duration = 0.28
            self.splashView.animator().alphaValue = 0
        }, completionHandler: {
            self.splashView.isHidden = true
            self.splashView.alphaValue = 1
        })
    }

    @objc func reload() {
        errorOverlay.isHidden = true
        if webView.url != nil {
            webView.reload()
        } else {
            loadInitialURL()
        }
    }

    @objc func goHome() {
        guard !site.isEmpty, let url = URL(string: site) else { return }
        errorOverlay.isHidden = true
        webView.load(URLRequest(url: url))
    }

    @objc func goBack() {
        if webView.canGoBack { webView.goBack() }
    }

    @objc func goForward() {
        if webView.canGoForward { webView.goForward() }
    }

    @objc func zoomIn() { adjustZoom(delta: 0.1) }
    @objc func zoomOut() { adjustZoom(delta: -0.1) }

    @objc func resetZoom() {
        pageZoom = 1.0
        DesktopStore.pageZoom = 1.0
        webView.pageZoom = 1.0
        showToast("ขนาดหน้าจอ 100%")
    }

    private func adjustZoom(delta: Double) {
        let next = min(2.0, max(0.7, ((pageZoom + delta) * 10).rounded() / 10))
        pageZoom = next
        DesktopStore.pageZoom = next
        webView.pageZoom = CGFloat(next)
        showToast("ขนาดหน้าจอ \(Int(round(next * 100)))%")
    }

    @objc func openInBrowser() {
        if let target = webView.url ?? URL(string: site) {
            NSWorkspace.shared.open(target)
        }
    }

    @objc func clearWebData() {
        let store = WKWebsiteDataStore.default()
        store.fetchDataRecords(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes()) { records in
            store.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), for: records) {
                DispatchQueue.main.async {
                    self.showToast("ล้างแคชและออกจากระบบแล้ว")
                    self.goHome()
                }
            }
        }
    }

    @objc func openSettingsDialog() {
        let alert = NSAlert()
        alert.messageText = "ตั้งค่า URL เว็บ Kebhom"
        alert.informativeText = "กรอกลิงก์เว็บ Kebhom (ต้องขึ้นต้นด้วย https)"
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 340, height: 24))
        field.stringValue = site
        field.placeholderString = "วางลิงก์เว็บ Kebhom (ขึ้นต้นด้วย https)"
        alert.accessoryView = field
        alert.addButton(withTitle: "บันทึกและโหลดใหม่")
        alert.addButton(withTitle: "ยกเลิก")

        let handleResponse: (NSApplication.ModalResponse) -> Void = { response in
            if response == .alertFirstButtonReturn {
                if let clean = normalizeSiteURL(field.stringValue) {
                    self.setSite(clean)
                } else {
                    self.showToast("URL ไม่ถูกต้อง (ต้องขึ้นต้นด้วย https)")
                }
            }
        }

        if let window = view.window {
            alert.beginSheetModal(for: window, completionHandler: handleResponse)
        } else {
            handleResponse(alert.runModal())
        }
    }

    @objc private func revealLastSavedFile() {
        if let url = lastSavedFileURL {
            NSWorkspace.shared.activateFileViewerSelecting([url])
        }
    }

    func showToast(_ message: String, fileURL: URL? = nil) {
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.toastHideWorkItem?.cancel()
            self.toastLabel.stringValue = message
            self.lastSavedFileURL = fileURL
            self.toastFinderButton.isHidden = (fileURL == nil)
            self.toastContainer.alphaValue = 1
            self.toastContainer.isHidden = false

            let work = DispatchWorkItem { [weak self] in
                guard let self else { return }
                NSAnimationContext.runAnimationGroup({ ctx in
                    ctx.duration = 0.25
                    self.toastContainer.animator().alphaValue = 0
                }, completionHandler: {
                    self.toastContainer.isHidden = true
                    self.lastSavedFileURL = nil
                })
            }
            self.toastHideWorkItem = work
            DispatchQueue.main.asyncAfter(deadline: .now() + 3.8, execute: work)
        }
    }

    // MARK: - Deep Link (kebhom://auth#token=...)

    func handleDeepLink(_ url: URL) {
        guard url.scheme == "kebhom" else { return }
        NSApp.activate(ignoringOtherApps: true)
        view.window?.makeKeyAndOrderFront(nil)

        let host = url.host ?? ""
        if host == "auth" {
            let fragment = url.fragment ?? ""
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
                widgetManager?.pair(origin: site, code: code)
            }
            if let token = params["token"] {
                completeWebAuth(token)
            }
        } else if host == "settings" {
            widgetManager?.showPopoverFromApp()
        } else if host == "add" || host == "scan" {
            triggerQuickAction(host)
        }
    }

    func triggerQuickAction(_ action: String) {
        NSApp.activate(ignoringOtherApps: true)
        view.window?.makeKeyAndOrderFront(nil)
        let js = "if (window.__kebhomOpenAction) { window.__kebhomOpenAction('\(action)'); true; } else { false; }"
        webView.evaluateJavaScript(js) { [weak self] result, _ in
            if (result as? Bool) != true, let self, let target = URL(string: self.site + "/?widget=" + action) {
                self.webView.load(URLRequest(url: target))
            }
        }
    }

    @objc func triggerWidgetRePair() {
        let js = "window.__kebhomNeedsPair = true; location.reload();"
        webView.evaluateJavaScript(js, completionHandler: nil)
        showToast("กำลังซิงก์สิทธิ์วิดเจ็ตใหม่...")
    }

    private func completeWebAuth(_ token: String) {
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            guard let url = self.webView.url, normalizeSiteURL(url.absoluteString) == self.site else {
                self.pendingAuthToken = token
                return
            }
            guard let encoded = try? JSONEncoder().encode(token),
                  let literal = String(data: encoded, encoding: .utf8) else { return }
            let js = "if (window.__kebhomCompleteAuth) { window.__kebhomCompleteAuth(\(literal)); true; } else { false; }"
            self.webView.evaluateJavaScript(js) { [weak self] result, _ in
                if (result as? Bool) != true, let self {
                    self.pendingAuthToken = token
                    if let loginURL = URL(string: self.site + "/login") {
                        self.webView.load(URLRequest(url: loginURL))
                    }
                }
            }
        }
    }

    // MARK: - WKScriptMessageHandler

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame,
              let url = message.frameInfo.request.url,
              normalizeSiteURL(url.absoluteString) == site,
              message.name == "kebhom",
              let body = message.body as? [String: Any],
              let type = body["type"] as? String else { return }

        switch type {
        case "theme":
            if let r = body["r"] as? Double, let g = body["g"] as? Double, let b = body["b"] as? Double {
                let dark = (body["isDark"] as? Bool) ?? true
                DispatchQueue.main.async {
                    let color = NSColor(srgbRed: r, green: g, blue: b, alpha: 1.0)
                    self.view.window?.backgroundColor = color
                    self.view.window?.appearance = NSAppearance(named: dark ? .darkAqua : .aqua)
                }
            }
        case "startAuth":
            if let authURL = URL(string: site + "/login?native=1") {
                DispatchQueue.main.async {
                    NSWorkspace.shared.open(authURL)
                }
            }
        case "pair":
            if let origin = body["origin"] as? String, let code = body["code"] as? String {
                widgetManager?.pair(origin: origin, code: code)
            }
        case "refreshWidgets":
            widgetManager?.refresh()
        case "openWidgetSettings":
            DispatchQueue.main.async {
                self.widgetManager?.showPopoverFromApp()
            }
        default:
            break
        }
    }

    // MARK: - WKNavigationDelegate

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        DispatchQueue.main.async {
            self.dismissSplash()
            self.progressBar.isHidden = true
            if let title = webView.title, !title.isEmpty {
                self.view.window?.title = title
            }
            if let token = self.pendingAuthToken {
                self.pendingAuthToken = nil
                self.completeWebAuth(token)
            }
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let nsError = error as NSError
        if nsError.code == NSURLErrorCancelled || nsError.code == 102 { return }
        DispatchQueue.main.async {
            self.dismissSplash()
            self.progressBar.isHidden = true
            self.errorMessageLabel.stringValue = error.localizedDescription
            self.errorOverlay.isHidden = false
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, preferences: WKWebpagePreferences, decisionHandler: @escaping (WKNavigationActionPolicy, WKWebpagePreferences) -> Void) {
        if navigationAction.shouldPerformDownload {
            decisionHandler(.download, preferences)
            return
        }
        decisionHandler(.allow, preferences)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if !navigationResponse.canShowMIMEType {
            decisionHandler(.download)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    // MARK: - WKDownloadDelegate

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        DispatchQueue.main.async {
            let panel = NSSavePanel()
            panel.nameFieldStringValue = suggestedFilename.isEmpty ? "kebhom-export" : suggestedFilename
            panel.canCreateDirectories = true
            panel.directoryURL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
            let finish: (NSApplication.ModalResponse) -> Void = { result in
                if result == .OK, let dest = panel.url {
                    self.downloadDestinations[ObjectIdentifier(download)] = dest
                    completionHandler(dest)
                } else {
                    completionHandler(nil)
                }
            }
            if let window = self.view.window {
                panel.beginSheetModal(for: window, completionHandler: finish)
            } else {
                finish(panel.runModal())
            }
        }
    }

    func downloadDidFinish(_ download: WKDownload) {
        if let dest = downloadDestinations.removeValue(forKey: ObjectIdentifier(download)) {
            showToast("บันทึกไฟล์ \(dest.lastPathComponent) แล้ว", fileURL: dest)
        }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        downloadDestinations.removeValue(forKey: ObjectIdentifier(download))
        showToast("ดาวน์โหลดไม่สำเร็จ: \(error.localizedDescription)")
    }

    // MARK: - WKUIDelegate

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            if url.host == URL(string: site)?.host {
                webView.load(navigationAction.request)
            } else {
                NSWorkspace.shared.open(url)
            }
        }
        return nil
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.canChooseFiles = true
        if let window = view.window {
            panel.beginSheetModal(for: window) { response in
                completionHandler(response == .OK ? panel.urls : nil)
            }
        } else {
            completionHandler(panel.runModal() == .OK ? panel.urls : nil)
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert()
        alert.messageText = "Kebhom"
        alert.informativeText = message
        alert.addButton(withTitle: "ตกลง")
        if let window = view.window {
            alert.beginSheetModal(for: window) { _ in completionHandler() }
        } else {
            alert.runModal()
            completionHandler()
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = "Kebhom"
        alert.informativeText = message
        alert.addButton(withTitle: "ตกลง")
        alert.addButton(withTitle: "ยกเลิก")
        if let window = view.window {
            alert.beginSheetModal(for: window) { response in
                completionHandler(response == .alertFirstButtonReturn)
            }
        } else {
            completionHandler(alert.runModal() == .alertFirstButtonReturn)
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let alert = NSAlert()
        alert.messageText = "Kebhom"
        alert.informativeText = prompt
        let input = NSTextField(frame: NSRect(x: 0, y: 0, width: 280, height: 24))
        input.stringValue = defaultText ?? ""
        alert.accessoryView = input
        alert.addButton(withTitle: "ตกลง")
        alert.addButton(withTitle: "ยกเลิก")
        if let window = view.window {
            alert.beginSheetModal(for: window) { response in
                completionHandler(response == .alertFirstButtonReturn ? input.stringValue : nil)
            }
        } else {
            completionHandler(alert.runModal() == .alertFirstButtonReturn ? input.stringValue : nil)
        }
    }
}

// MARK: - AppDelegate & Native Menu Bar

final class AppDelegate: NSObject, NSApplicationDelegate {
    var window: NSWindow!
    let mainVC = MainViewController()
    var widgetManager: DesktopWidgetManager!

    func applicationDidFinishLaunching(_ notification: Notification) {
        widgetManager = DesktopWidgetManager()
        mainVC.widgetManager = widgetManager
        widgetManager.onOpenApp = { [weak self] in
            NSApp.activate(ignoringOtherApps: true)
            self?.window?.makeKeyAndOrderFront(nil)
        }
        widgetManager.onQuickAction = { [weak self] action in
            self?.mainVC.triggerQuickAction(action)
        }
        widgetManager.onStatusToast = { [weak self] msg in
            self?.mainVC.showToast(msg)
        }

        setupMainMenu()

        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1280, height: 840),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "Kebhom"
        window.minSize = NSSize(width: 860, height: 600)
        window.contentViewController = mainVC
        window.center()
        window.setFrameAutosaveName("KebhomMainWindow")
        window.isReleasedWhenClosed = false
        window.backgroundColor = NSColor(srgbRed: 0.04, green: 0.06, blue: 0.06, alpha: 1)
        window.makeKeyAndOrderFront(nil)

        self.window = window
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func toggleDesktopWidgetMenu() { widgetManager.toggleDesktopWidget() }
    @objc func toggleWidgetPinMenu() { widgetManager.toggleDesktopPin() }
    @objc func toggleWidgetVisibilityMenu() { widgetManager.toggleVisibility() }
    @objc func refreshWidgetMenu() { widgetManager.refresh(notify: true) }

    func application(_ application: NSApplication, open urls: [URL]) {
        for url in urls {
            mainVC.handleDeepLink(url)
        }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag {
            window?.makeKeyAndOrderFront(nil)
        }
        return true
    }

    private func setupMainMenu() {
        let mainMenu = NSMenu()

        // App Menu
        let appMenuItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "เกี่ยวกับ Kebhom", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        let settingsItem = NSMenuItem(title: "ตั้งค่า URL...", action: #selector(MainViewController.openSettingsDialog), keyEquivalent: ",")
        settingsItem.target = mainVC
        appMenu.addItem(settingsItem)
        let browserItem = NSMenuItem(title: "เปิดในเบราว์เซอร์", action: #selector(MainViewController.openInBrowser), keyEquivalent: "")
        browserItem.target = mainVC
        appMenu.addItem(browserItem)
        let clearItem = NSMenuItem(title: "ล้างแคชและออกจากระบบ", action: #selector(MainViewController.clearWebData), keyEquivalent: "")
        clearItem.target = mainVC
        appMenu.addItem(clearItem)
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "ซ่อน Kebhom", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthers = NSMenuItem(title: "ซ่อนแอปอื่น", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(hideOthers)
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "ออกจาก Kebhom", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appMenuItem.submenu = appMenu
        mainMenu.addItem(appMenuItem)

        // Edit Menu (enables Cmd+C/V/X/A/Z in WKWebView inputs)
        let editMenuItem = NSMenuItem()
        let editMenu = NSMenu(title: "แก้ไข")
        editMenu.addItem(withTitle: "เลิกทำ", action: Selector(("undo:")), keyEquivalent: "z")
        editMenu.addItem(withTitle: "ทำซ้ำ", action: Selector(("redo:")), keyEquivalent: "Z")
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "ตัด", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "คัดลอก", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "วาง", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "เลือกทั้งหมด", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editMenuItem.submenu = editMenu
        mainMenu.addItem(editMenuItem)

        // View / Navigation Menu
        let viewMenuItem = NSMenuItem()
        let viewMenu = NSMenu(title: "มุมมอง")
        let reloadItem = NSMenuItem(title: "รีเฟรชหน้า", action: #selector(MainViewController.reload), keyEquivalent: "r")
        reloadItem.target = mainVC
        viewMenu.addItem(reloadItem)

        let homeItem = NSMenuItem(title: "กลับหน้าหลัก", action: #selector(MainViewController.goHome), keyEquivalent: "h")
        homeItem.keyEquivalentModifierMask = [.command, .shift]
        homeItem.target = mainVC
        viewMenu.addItem(homeItem)
        viewMenu.addItem(.separator())

        let backItem = NSMenuItem(title: "ย้อนกลับ", action: #selector(MainViewController.goBack), keyEquivalent: "[")
        backItem.target = mainVC
        viewMenu.addItem(backItem)

        let forwardItem = NSMenuItem(title: "ไปข้างหน้า", action: #selector(MainViewController.goForward), keyEquivalent: "]")
        forwardItem.target = mainVC
        viewMenu.addItem(forwardItem)
        viewMenu.addItem(.separator())

        let zoomInItem = NSMenuItem(title: "ขยาย", action: #selector(MainViewController.zoomIn), keyEquivalent: "+")
        zoomInItem.target = mainVC
        viewMenu.addItem(zoomInItem)

        let zoomOutItem = NSMenuItem(title: "ย่อ", action: #selector(MainViewController.zoomOut), keyEquivalent: "-")
        zoomOutItem.target = mainVC
        viewMenu.addItem(zoomOutItem)

        let resetZoomItem = NSMenuItem(title: "ขนาดปกติ", action: #selector(MainViewController.resetZoom), keyEquivalent: "0")
        resetZoomItem.target = mainVC
        viewMenu.addItem(resetZoomItem)
        viewMenu.addItem(.separator())

        let fullScreen = NSMenuItem(title: "เต็มหน้าจอ", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        fullScreen.keyEquivalentModifierMask = [.command, .control]
        viewMenu.addItem(fullScreen)
        viewMenuItem.submenu = viewMenu
        mainMenu.addItem(viewMenuItem)

        // Widget Menu
        let widgetMenuItem = NSMenuItem()
        let widgetMenu = NSMenu(title: "วิดเจ็ต")

        let toggleDesktopItem = NSMenuItem(title: "แสดง / ซ่อนวิดเจ็ตบนเดสก์ท็อป", action: #selector(AppDelegate.toggleDesktopWidgetMenu), keyEquivalent: "w")
        toggleDesktopItem.keyEquivalentModifierMask = [.command, .shift]
        toggleDesktopItem.target = self
        widgetMenu.addItem(toggleDesktopItem)

        let pinWidgetItem = NSMenuItem(title: "ปักหมุดวิดเจ็ตไว้ด้านบนเสมอ", action: #selector(AppDelegate.toggleWidgetPinMenu), keyEquivalent: "")
        pinWidgetItem.target = self
        widgetMenu.addItem(pinWidgetItem)

        let hideAmountItem = NSMenuItem(title: "ซ่อน / แสดงยอดเงินบนวิดเจ็ต", action: #selector(AppDelegate.toggleWidgetVisibilityMenu), keyEquivalent: "")
        hideAmountItem.target = self
        widgetMenu.addItem(hideAmountItem)
        widgetMenu.addItem(.separator())

        let refreshWidgetItem = NSMenuItem(title: "รีเฟรชข้อมูลวิดเจ็ต", action: #selector(AppDelegate.refreshWidgetMenu), keyEquivalent: "")
        refreshWidgetItem.target = self
        widgetMenu.addItem(refreshWidgetItem)

        let repairWidgetItem = NSMenuItem(title: "ซิงก์สิทธิ์วิดเจ็ตใหม่", action: #selector(MainViewController.triggerWidgetRePair), keyEquivalent: "")
        repairWidgetItem.target = mainVC
        widgetMenu.addItem(repairWidgetItem)

        widgetMenuItem.submenu = widgetMenu
        mainMenu.addItem(widgetMenuItem)

        // Window Menu
        let windowMenuItem = NSMenuItem()
        let windowMenu = NSMenu(title: "หน้าต่าง")
        windowMenu.addItem(withTitle: "ย่อลง Dock", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "ปิดหน้าต่าง", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        windowMenuItem.submenu = windowMenu
        mainMenu.addItem(windowMenuItem)

        NSApp.mainMenu = mainMenu
        NSApp.windowsMenu = windowMenu
    }
}

// MARK: - Entry Point

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
