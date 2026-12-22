import AppKit
import Foundation
import QuartzCore
import Security

// MARK: - Widget Data Models

struct WidgetReply: Codable {
    var key: String?
    var balance: String?
    var updated: Double?
    var dailyBudget: String?
    var dailyRemaining: String?
    var spentToday: String?
    var monthlyBudget: String?
    var monthlySpent: String?
}

// MARK: - Keychain & Preferences Store

private enum DesktopVault {
    private static let service = "th.kebhom.desktop.widget"

    private static func query(_ account: String) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
    }

    static func read(_ account: String) -> Data? {
        var item: CFTypeRef?
        var req = query(account)
        req[kSecReturnData as String] = true
        guard SecItemCopyMatching(req as CFDictionary, &item) == errSecSuccess else { return nil }
        return item as? Data
    }

    @discardableResult
    static func write(_ data: Data, to account: String) -> Bool {
        let req = query(account)
        let attrs: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        let status = SecItemUpdate(req as CFDictionary, attrs as CFDictionary)
        if status != errSecItemNotFound {
            return status == errSecSuccess
        }
        return SecItemAdd(req.merging(attrs) { _, v in v } as CFDictionary, nil) == errSecSuccess
    }

    static func remove(_ account: String) {
        SecItemDelete(query(account) as CFDictionary)
    }
}

enum WidgetStore {
    private static let visibleKey = "kebhom.desktop.widget.visible"
    private static let desktopEnabledKey = "kebhom.desktop.widget.desktopEnabled"
    private static let desktopPinnedKey = "kebhom.desktop.widget.desktopPinned"
    private static let menuBarAmountKey = "kebhom.desktop.widget.menuBarAmount"

    static var key: String {
        let site = DesktopStore.site
        guard !site.isEmpty else { return "" }
        return DesktopVault.read("key:" + site).flatMap { String(data: $0, encoding: .utf8) } ?? ""
    }

    @discardableResult
    static func setKey(_ newKey: String, for site: String = DesktopStore.site) -> Bool {
        guard !site.isEmpty else { return false }
        DesktopVault.remove("last:" + site)
        return DesktopVault.write(Data(newKey.utf8), to: "key:" + site)
    }

    static func cache(_ reply: WidgetReply, for site: String = DesktopStore.site) {
        guard !site.isEmpty, let data = try? JSONEncoder().encode(reply) else { return }
        DesktopVault.write(data, to: "last:" + site)
    }

    static func cached(for site: String = DesktopStore.site) -> WidgetReply? {
        guard !site.isEmpty,
              let data = DesktopVault.read("last:" + site),
              let reply = try? JSONDecoder().decode(WidgetReply.self, from: data) else {
            return nil
        }
        return reply
    }

    static func clear(for site: String = DesktopStore.site) {
        guard !site.isEmpty else { return }
        DesktopVault.remove("key:" + site)
        DesktopVault.remove("last:" + site)
    }

    static var visible: Bool {
        get {
            if UserDefaults.standard.object(forKey: visibleKey) == nil { return true }
            return UserDefaults.standard.bool(forKey: visibleKey)
        }
        set { UserDefaults.standard.set(newValue, forKey: visibleKey) }
    }

    static var desktopWidgetEnabled: Bool {
        get {
            if UserDefaults.standard.object(forKey: desktopEnabledKey) == nil { return true }
            return UserDefaults.standard.bool(forKey: desktopEnabledKey)
        }
        set { UserDefaults.standard.set(newValue, forKey: desktopEnabledKey) }
    }

    static var desktopWidgetPinned: Bool {
        get { UserDefaults.standard.bool(forKey: desktopPinnedKey) }
        set { UserDefaults.standard.set(newValue, forKey: desktopPinnedKey) }
    }

    static var menuBarShowAmount: Bool {
        get {
            if UserDefaults.standard.object(forKey: menuBarAmountKey) == nil { return true }
            return UserDefaults.standard.bool(forKey: menuBarAmountKey)
        }
        set { UserDefaults.standard.set(newValue, forKey: menuBarAmountKey) }
    }
}

// MARK: - Widget HTTP Client

final class WidgetAPI: NSObject, URLSessionTaskDelegate {
    func urlSession(
        _ session: URLSession,
        task: URLSessionTask,
        willPerformHTTPRedirection response: HTTPURLResponse,
        newRequest request: URLRequest,
        completionHandler: @escaping (URLRequest?) -> Void
    ) {
        completionHandler(nil)
    }

    static func call(site: String, action: String, token: String) async throws -> WidgetReply {
        guard let url = URL(string: site + "/api/widget?action=" + action),
              url.scheme?.lowercased() == "https" else {
            throw URLError(.badURL)
        }
        var request = URLRequest(url: url, timeoutInterval: 12)
        request.httpMethod = "POST"
        request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        let (data, response) = try await URLSession.shared.data(for: request, delegate: WidgetAPI())
        let status = (response as? HTTPURLResponse)?.statusCode
        if status == 401 || status == 403 {
            if action == "balance" {
                WidgetStore.clear(for: site)
            }
            throw URLError(.userAuthenticationRequired)
        }
        guard status == 200 else {
            throw URLError(.badServerResponse)
        }
        return try JSONDecoder().decode(WidgetReply.self, from: data)
    }
}

// MARK: - Formatting Helpers

enum WidgetFormat {
    private static let intFormatter: NumberFormatter = {
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.maximumFractionDigits = 0
        f.locale = Locale(identifier: "en_US_POSIX")
        return f
    }()

    static func baht(_ raw: Double, hidden: Bool = false) -> String {
        if hidden { return "฿ ••••" }
        let absVal = abs(raw.rounded())
        let num = intFormatter.string(from: NSNumber(value: absVal)) ?? "\(Int(absVal))"
        return raw < 0 ? "-฿\(num)" : "฿\(num)"
    }

    static func bahtAbs(_ raw: Double, hidden: Bool = false) -> String {
        if hidden { return "฿ ••••" }
        let absVal = abs(raw.rounded())
        let num = intFormatter.string(from: NSNumber(value: absVal)) ?? "\(Int(absVal))"
        return "฿\(num)"
    }

    static func timeString(_ timestampMs: Double?) -> String {
        guard let ms = timestampMs else { return "" }
        let date = Date(timeIntervalSince1970: ms / 1000.0)
        let f = DateFormatter()
        f.dateFormat = "HH:mm"
        f.locale = Locale(identifier: "en_US_POSIX")
        return "อัปเดต \(f.string(from: date))"
    }
}

// MARK: - Render Menu Bar Icon

func makeMenuBarIcon(size: CGFloat = 18) -> NSImage {
    let img = NSImage(size: NSSize(width: size, height: size))
    img.lockFocus()
    if let ctx = NSGraphicsContext.current?.cgContext {
        let colorSpace = CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB()
        let s = size / 256.0
        ctx.saveGState()
        // Flip for CoreGraphics top-down drawing
        ctx.translateBy(x: 0, y: size)
        ctx.scaleBy(x: s, y: -s)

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

        let coinRect = CGRect(x: 86, y: 113, width: 84, height: 84)
        ctx.saveGState()
        ctx.addEllipse(in: coinRect)
        ctx.clip()
        let coinColors = [
            CGColor(colorSpace: colorSpace, components: [1.0, 0.94, 0.54, 1.0])!,
            CGColor(colorSpace: colorSpace, components: [0.92, 0.70, 0.03, 1.0])!,
        ] as CFArray
        if let grad = CGGradient(colorsSpace: colorSpace, colors: coinColors, locations: [0, 1]) {
            ctx.drawLinearGradient(grad, start: CGPoint(x: 86, y: 113), end: CGPoint(x: 170, y: 197), options: [])
        }
        ctx.restoreGState()

        let leftLeaf = CGMutablePath()
        leftLeaf.move(to: CGPoint(x: 128, y: 120))
        leftLeaf.addCurve(to: CGPoint(x: 95, y: 70), control1: CGPoint(x: 100, y: 120), control2: CGPoint(x: 75, y: 90))
        leftLeaf.addCurve(to: CGPoint(x: 128, y: 120), control1: CGPoint(x: 110, y: 55), control2: CGPoint(x: 128, y: 90))
        leftLeaf.closeSubpath()
        ctx.setFillColor(CGColor(colorSpace: colorSpace, components: [0.93, 0.99, 0.80, 1.0])!)
        ctx.addPath(leftLeaf)
        ctx.fillPath()

        let rightLeaf = CGMutablePath()
        rightLeaf.move(to: CGPoint(x: 128, y: 115))
        rightLeaf.addCurve(to: CGPoint(x: 160, y: 55), control1: CGPoint(x: 150, y: 115), control2: CGPoint(x: 175, y: 80))
        rightLeaf.addCurve(to: CGPoint(x: 128, y: 115), control1: CGPoint(x: 140, y: 40), control2: CGPoint(x: 128, y: 85))
        rightLeaf.closeSubpath()
        ctx.setFillColor(CGColor(colorSpace: colorSpace, components: [0.85, 0.98, 0.62, 1.0])!)
        ctx.addPath(rightLeaf)
        ctx.fillPath()

        ctx.restoreGState()
    }
    img.unlockFocus()
    img.isTemplate = false
    return img
}

// MARK: - Reusable Emerald Widget Card View

final class KebhomWidgetCardView: NSView {
    enum Style {
        case popover
        case desktop
    }

    private let style: Style
    private let gradientLayer = CAGradientLayer()
    private let progressTrack = NSView()
    private let progressFill = NSView()
    private var progressFillWidth: NSLayoutConstraint!

    private let statusBadge = NSTextField(labelWithString: "งบวันนี้")
    private let heroTitleLabel = NSTextField(labelWithString: "วันนี้เหลือใช้")
    private let heroAmountLabel = NSTextField(labelWithString: "—")
    private let dailySubLabel = NSTextField(labelWithString: "กำลังรอการเชื่อมต่อจากบัญชีที่ล็อกอิน")
    private let balanceValueLabel = NSTextField(labelWithString: "—")
    private let monthlyValueLabel = NSTextField(labelWithString: "—")
    private let updatedLabel = NSTextField(labelWithString: "")

    private let eyeButton = NSButton()
    private let refreshButton = NSButton()
    private let pinButton = NSButton()
    private let desktopToggleButton = NSButton()

    var onRefresh: (() -> Void)?
    var onToggleVisibility: (() -> Void)?
    var onQuickAction: ((String) -> Void)?
    var onOpenApp: (() -> Void)?
    var onToggleDesktopWidget: (() -> Void)?
    var onTogglePin: (() -> Void)?

    init(style: Style) {
        self.style = style
        super.init(frame: .zero)
        setupUI()
    }

    required init?(coder: NSCoder) { fatalError() }

    override func layout() {
        super.layout()
        gradientLayer.frame = bounds
    }

    private func setupUI() {
        wantsLayer = true
        layer?.cornerRadius = (style == .desktop) ? 22 : 0
        layer?.masksToBounds = true
        if style == .desktop {
            layer?.borderWidth = 1
            layer?.borderColor = NSColor.white.withAlphaComponent(0.18).cgColor
        }

        gradientLayer.colors = [
            KebhomPalette.bgTop.cgColor,
            KebhomPalette.bgBottom.cgColor,
        ]
        gradientLayer.startPoint = CGPoint(x: 0, y: 1)
        gradientLayer.endPoint = CGPoint(x: 1, y: 0)
        layer?.insertSublayer(gradientLayer, at: 0)

        // Header row
        let logo = KebhomLogoView()
        logo.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            logo.widthAnchor.constraint(equalToConstant: 22),
            logo.heightAnchor.constraint(equalToConstant: 22),
        ])

        let brandLabel = NSTextField(labelWithString: "Kebhom")
        brandLabel.font = .systemFont(ofSize: 13, weight: .bold)
        brandLabel.textColor = .white

        statusBadge.font = .systemFont(ofSize: 10, weight: .semibold)
        statusBadge.textColor = KebhomPalette.mint
        statusBadge.wantsLayer = true
        statusBadge.layer?.backgroundColor = KebhomPalette.mint.withAlphaComponent(0.16).cgColor
        statusBadge.layer?.cornerRadius = 7
        statusBadge.alignment = .center

        configureIconButton(eyeButton, symbol: "eye", tooltip: "ซ่อน/แสดงยอดเงิน", action: #selector(handleToggleVisibility))
        configureIconButton(refreshButton, symbol: "arrow.clockwise", tooltip: "รีเฟรชข้อมูล", action: #selector(handleRefresh))

        let spacer = NSView()
        spacer.setContentHuggingPriority(.defaultLow, for: .horizontal)

        var headerViews: [NSView] = [logo, brandLabel, statusBadge, spacer, eyeButton, refreshButton]
        if style == .desktop {
            configureIconButton(pinButton, symbol: "pin", tooltip: "ปักหมุดให้อยู่ด้านบนเสมอ", action: #selector(handleTogglePin))
            headerViews.append(pinButton)
        }

        let headerRow = NSStackView(views: headerViews)
        headerRow.orientation = .horizontal
        headerRow.alignment = .centerY
        headerRow.spacing = 6

        // Hero budget block
        heroTitleLabel.font = .systemFont(ofSize: 11, weight: .medium)
        heroTitleLabel.textColor = NSColor.white.withAlphaComponent(0.72)

        heroAmountLabel.font = .monospacedDigitSystemFont(ofSize: style == .desktop ? 28 : 30, weight: .bold)
        heroAmountLabel.textColor = KebhomPalette.mint

        dailySubLabel.font = .systemFont(ofSize: 11, weight: .regular)
        dailySubLabel.textColor = NSColor.white.withAlphaComponent(0.76)
        dailySubLabel.lineBreakMode = .byTruncatingTail

        // Progress bar
        progressTrack.translatesAutoresizingMaskIntoConstraints = false
        progressTrack.wantsLayer = true
        progressTrack.layer?.backgroundColor = NSColor.white.withAlphaComponent(0.14).cgColor
        progressTrack.layer?.cornerRadius = 3

        progressFill.translatesAutoresizingMaskIntoConstraints = false
        progressFill.wantsLayer = true
        progressFill.layer?.backgroundColor = KebhomPalette.mint.cgColor
        progressFill.layer?.cornerRadius = 3
        progressTrack.addSubview(progressFill)

        progressFillWidth = progressFill.widthAnchor.constraint(equalToConstant: 0)
        NSLayoutConstraint.activate([
            progressTrack.heightAnchor.constraint(equalToConstant: 6),
            progressFill.leadingAnchor.constraint(equalTo: progressTrack.leadingAnchor),
            progressFill.topAnchor.constraint(equalTo: progressTrack.topAnchor),
            progressFill.bottomAnchor.constraint(equalTo: progressTrack.bottomAnchor),
            progressFillWidth,
        ])

        // Summary boxes
        let balanceBox = makeStatBox(title: "เงินคงเหลือรวม", valueLabel: balanceValueLabel)
        let monthlyBox = makeStatBox(title: "ใช้ไปรอบนี้", valueLabel: monthlyValueLabel)
        let statsRow = NSStackView(views: [balanceBox, monthlyBox])
        statsRow.orientation = .horizontal
        statsRow.distribution = .fillEqually
        statsRow.spacing = 8

        // Quick action buttons
        let addBtn = makeActionButton(title: "+ เพิ่มรายการ", primary: true, action: #selector(handleQuickAdd))
        let scanBtn = makeActionButton(title: "สแกนสลิป", primary: false, action: #selector(handleQuickScan))
        let actionsRow = NSStackView(views: [addBtn, scanBtn])
        actionsRow.orientation = .horizontal
        actionsRow.distribution = .fillEqually
        actionsRow.spacing = 8

        var mainViews: [NSView] = [headerRow, heroTitleLabel, heroAmountLabel, dailySubLabel, progressTrack, statsRow, actionsRow]

        if style == .popover {
            let openAppBtn = makeFooterLinkButton(title: "เปิดแอป Kebhom", action: #selector(handleOpenApp))
            desktopToggleButton.title = "ซ่อนวิดเจ็ตเดสก์ท็อป"
            desktopToggleButton.isBordered = false
            desktopToggleButton.font = .systemFont(ofSize: 11, weight: .medium)
            desktopToggleButton.contentTintColor = KebhomPalette.mint
            desktopToggleButton.target = self
            desktopToggleButton.action = #selector(handleToggleDesktopWidget)

            updatedLabel.font = .systemFont(ofSize: 10)
            updatedLabel.textColor = NSColor.white.withAlphaComponent(0.55)

            let footerSpacer = NSView()
            footerSpacer.setContentHuggingPriority(.defaultLow, for: .horizontal)

            let footerRow = NSStackView(views: [openAppBtn, footerSpacer, desktopToggleButton])
            footerRow.orientation = .horizontal
            footerRow.alignment = .centerY

            mainViews.append(footerRow)
            mainViews.append(updatedLabel)
        }

        let rootStack = NSStackView(views: mainViews)
        rootStack.orientation = .vertical
        rootStack.alignment = .leading
        rootStack.spacing = (style == .desktop) ? 6 : 8
        rootStack.setCustomSpacing(2, after: heroTitleLabel)
        rootStack.setCustomSpacing(4, after: heroAmountLabel)
        rootStack.setCustomSpacing(10, after: progressTrack)
        rootStack.setCustomSpacing(10, after: statsRow)
        rootStack.translatesAutoresizingMaskIntoConstraints = false

        addSubview(rootStack)
        let pad: CGFloat = (style == .desktop) ? 14 : 16
        NSLayoutConstraint.activate([
            rootStack.topAnchor.constraint(equalTo: topAnchor, constant: pad),
            rootStack.bottomAnchor.constraint(equalTo: bottomAnchor, constant: -pad),
            rootStack.leadingAnchor.constraint(equalTo: leadingAnchor, constant: pad),
            rootStack.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -pad),
            headerRow.widthAnchor.constraint(equalTo: rootStack.widthAnchor),
            progressTrack.widthAnchor.constraint(equalTo: rootStack.widthAnchor),
            statsRow.widthAnchor.constraint(equalTo: rootStack.widthAnchor),
            actionsRow.widthAnchor.constraint(equalTo: rootStack.widthAnchor),
        ])

        if style == .popover, let footer = mainViews.dropLast().last {
            footer.widthAnchor.constraint(equalTo: rootStack.widthAnchor).isActive = true
        }
    }

    private func configureIconButton(_ btn: NSButton, symbol: String, tooltip: String, action: Selector) {
        btn.isBordered = false
        btn.image = NSImage(systemSymbolName: symbol, accessibilityDescription: tooltip)
        btn.contentTintColor = NSColor.white.withAlphaComponent(0.8)
        btn.toolTip = tooltip
        btn.target = self
        btn.action = action
        btn.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            btn.widthAnchor.constraint(equalToConstant: 22),
            btn.heightAnchor.constraint(equalToConstant: 22),
        ])
    }

    private func makeStatBox(title: String, valueLabel: NSTextField) -> NSView {
        let box = NSView()
        box.wantsLayer = true
        box.layer?.backgroundColor = NSColor.white.withAlphaComponent(0.08).cgColor
        box.layer?.cornerRadius = 10
        box.layer?.borderWidth = 1
        box.layer?.borderColor = NSColor.white.withAlphaComponent(0.10).cgColor

        let titleLbl = NSTextField(labelWithString: title)
        titleLbl.font = .systemFont(ofSize: 10, weight: .medium)
        titleLbl.textColor = NSColor.white.withAlphaComponent(0.66)

        valueLabel.font = .monospacedDigitSystemFont(ofSize: 13, weight: .semibold)
        valueLabel.textColor = .white
        valueLabel.lineBreakMode = .byTruncatingTail

        let stack = NSStackView(views: [titleLbl, valueLabel])
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 2
        stack.translatesAutoresizingMaskIntoConstraints = false

        box.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: box.topAnchor, constant: 7),
            stack.bottomAnchor.constraint(equalTo: box.bottomAnchor, constant: -7),
            stack.leadingAnchor.constraint(equalTo: box.leadingAnchor, constant: 9),
            stack.trailingAnchor.constraint(equalTo: box.trailingAnchor, constant: -9),
        ])
        return box
    }

    private func makeActionButton(title: String, primary: Bool, action: Selector) -> NSButton {
        let btn = NSButton(title: title, target: self, action: action)
        btn.isBordered = false
        btn.wantsLayer = true
        btn.layer?.cornerRadius = 9
        btn.font = .systemFont(ofSize: 12, weight: .semibold)
        if primary {
            btn.layer?.backgroundColor = KebhomPalette.mint.cgColor
            btn.contentTintColor = KebhomPalette.darkText
            btn.attributedTitle = NSAttributedString(
                string: title,
                attributes: [
                    .foregroundColor: KebhomPalette.darkText,
                    .font: NSFont.systemFont(ofSize: 12, weight: .semibold),
                ]
            )
        } else {
            btn.layer?.backgroundColor = NSColor.white.withAlphaComponent(0.13).cgColor
            btn.layer?.borderWidth = 1
            btn.layer?.borderColor = NSColor.white.withAlphaComponent(0.18).cgColor
            btn.attributedTitle = NSAttributedString(
                string: title,
                attributes: [
                    .foregroundColor: NSColor.white,
                    .font: NSFont.systemFont(ofSize: 12, weight: .semibold),
                ]
            )
        }
        btn.translatesAutoresizingMaskIntoConstraints = false
        btn.heightAnchor.constraint(equalToConstant: 28).isActive = true
        return btn
    }

    private func makeFooterLinkButton(title: String, action: Selector) -> NSButton {
        let btn = NSButton(title: title, target: self, action: action)
        btn.isBordered = false
        btn.font = .systemFont(ofSize: 11, weight: .medium)
        btn.contentTintColor = NSColor.white.withAlphaComponent(0.82)
        return btn
    }

    func update(
        reply: WidgetReply?,
        isPaired: Bool,
        isLoading: Bool,
        visible: Bool,
        desktopEnabled: Bool,
        pinned: Bool
    ) {
        let hidden = !visible
        eyeButton.image = NSImage(
            systemSymbolName: hidden ? "eye.slash" : "eye",
            accessibilityDescription: "ซ่อนหรือแสดงยอดเงิน"
        )
        if style == .desktop {
            pinButton.image = NSImage(
                systemSymbolName: pinned ? "pin.fill" : "pin",
                accessibilityDescription: "ปักหมุดด้านบน"
            )
            pinButton.contentTintColor = pinned ? KebhomPalette.mint : NSColor.white.withAlphaComponent(0.75)
        }
        desktopToggleButton.title = desktopEnabled ? "ซ่อนวิดเจ็ตเดสก์ท็อป" : "แสดงวิดเจ็ตเดสก์ท็อป"

        if !isPaired {
            statusBadge.stringValue = " รอล็อกอิน "
            statusBadge.textColor = .systemOrange
            heroTitleLabel.stringValue = "ยังไม่ได้เชื่อมต่อบัญชี"
            heroAmountLabel.stringValue = "เข้าสู่ระบบ"
            heroAmountLabel.textColor = .white
            dailySubLabel.stringValue = "เปิด Kebhom และล็อกอิน Google เพื่อเชื่อมวิดเจ็ตอัตโนมัติ"
            balanceValueLabel.stringValue = "—"
            monthlyValueLabel.stringValue = "—"
            updatedLabel.stringValue = ""
            progressFillWidth.constant = 0
            return
        }

        guard let reply else {
            statusBadge.stringValue = isLoading ? " กำลังโหลด " : " พร้อมใช้งาน "
            heroTitleLabel.stringValue = "กำลังดึงข้อมูลการเงิน..."
            heroAmountLabel.stringValue = "—"
            dailySubLabel.stringValue = "กดปุ่มรีเฟรชเพื่ออัปเดตล่าสุด"
            return
        }

        let balance = Double(reply.balance ?? "") ?? 0
        let dailyBudget = Double(reply.dailyBudget ?? "") ?? 0
        let dailyRemaining = Double(reply.dailyRemaining ?? "") ?? 0
        let spentToday = Double(reply.spentToday ?? "") ?? 0
        let monthlyBudget = Double(reply.monthlyBudget ?? "") ?? 0
        let monthlySpent = Double(reply.monthlySpent ?? "") ?? 0
        let hasBudget = monthlyBudget > 0

        balanceValueLabel.stringValue = WidgetFormat.baht(balance, hidden: hidden)
        if hasBudget {
            monthlyValueLabel.stringValue = hidden
                ? "฿ ••••"
                : "\(WidgetFormat.bahtAbs(monthlySpent)) / \(WidgetFormat.bahtAbs(monthlyBudget))"
        } else {
            monthlyValueLabel.stringValue = WidgetFormat.bahtAbs(monthlySpent, hidden: hidden)
        }

        if hasBudget {
            let isOver = dailyRemaining < 0
            statusBadge.stringValue = isOver ? " เกินงบวันนี้ " : " งบวันนี้ "
            statusBadge.textColor = isOver ? KebhomPalette.over : KebhomPalette.mint
            statusBadge.layer?.backgroundColor = (isOver ? KebhomPalette.over : KebhomPalette.mint).withAlphaComponent(0.18).cgColor

            heroTitleLabel.stringValue = isOver ? "วันนี้เกินงบไป" : "วันนี้เหลือใช้ได้"
            heroAmountLabel.stringValue = WidgetFormat.bahtAbs(dailyRemaining, hidden: hidden)
            heroAmountLabel.textColor = isOver ? KebhomPalette.over : KebhomPalette.mint

            dailySubLabel.stringValue = hidden
                ? "ใช้ไปวันนี้ ฿ •••• · โควตา ฿ ••••/วัน"
                : "ใช้ไปวันนี้ \(WidgetFormat.bahtAbs(spentToday)) · โควตา \(WidgetFormat.bahtAbs(dailyBudget))/วัน"

            let ratio = dailyBudget > 0 ? min(1.0, max(0.0, spentToday / dailyBudget)) : 0
            let trackWidth = max(progressTrack.bounds.width, (style == .desktop ? 282 : 288))
            progressFillWidth.constant = trackWidth * CGFloat(ratio)
            progressFill.layer?.backgroundColor = (isOver ? KebhomPalette.over : KebhomPalette.mint).cgColor
        } else {
            statusBadge.stringValue = " ยอดคงเหลือ "
            statusBadge.textColor = KebhomPalette.mint
            heroTitleLabel.stringValue = "ใช้ไปวันนี้"
            heroAmountLabel.stringValue = WidgetFormat.bahtAbs(spentToday, hidden: hidden)
            heroAmountLabel.textColor = .white
            dailySubLabel.stringValue = "ตั้งงบประมาณรอบนี้ในเว็บ Kebhom เพื่อดูโควตารายวัน"
            progressFillWidth.constant = 0
        }

        updatedLabel.stringValue = WidgetFormat.timeString(reply.updated)
    }

    @objc private func handleRefresh() { onRefresh?() }
    @objc private func handleToggleVisibility() { onToggleVisibility?() }
    @objc private func handleQuickAdd() { onQuickAction?("add") }
    @objc private func handleQuickScan() { onQuickAction?("scan") }
    @objc private func handleOpenApp() { onOpenApp?() }
    @objc private func handleToggleDesktopWidget() { onToggleDesktopWidget?() }
    @objc private func handleTogglePin() { onTogglePin?() }
}

// MARK: - Floating Desktop Widget Window

final class DesktopWidgetPanel: NSPanel {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { false }
}

// MARK: - Widget Manager (Menu Bar + Desktop Floating Widget)

final class DesktopWidgetManager: NSObject {
    private var statusItem: NSStatusItem!
    private let popover = NSPopover()
    private let popoverCard = KebhomWidgetCardView(style: .popover)

    private var desktopPanel: DesktopWidgetPanel!
    private let desktopCard = KebhomWidgetCardView(style: .desktop)

    private var refreshTimer: Timer?
    private var latestReply: WidgetReply?
    private var isLoading = false

    var onOpenApp: (() -> Void)?
    var onQuickAction: ((String) -> Void)?
    var onStatusToast: ((String) -> Void)?

    override init() {
        super.init()
        latestReply = WidgetStore.cached()
        setupStatusItem()
        setupPopover()
        setupDesktopPanel()
        wireCallbacks()
        renderAll()
        startAutoRefresh()
        if !WidgetStore.key.isEmpty {
            refresh()
        }
    }

    private func setupStatusItem() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let btn = statusItem.button {
            btn.image = makeMenuBarIcon(size: 17)
            btn.imagePosition = .imageLeading
            btn.font = .monospacedDigitSystemFont(ofSize: 12, weight: .semibold)
            btn.target = self
            btn.action = #selector(togglePopover(_:))
            btn.sendAction(on: [.leftMouseUp, .rightMouseUp])
        }
    }

    private func setupPopover() {
        let vc = NSViewController()
        popoverCard.frame = NSRect(x: 0, y: 0, width: 320, height: 288)
        vc.view = popoverCard
        popover.contentViewController = vc
        popover.contentSize = NSSize(width: 320, height: 288)
        popover.behavior = .transient
        popover.animates = true
    }

    private func setupDesktopPanel() {
        let size = NSSize(width: 310, height: 214)
        let screenFrame = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        let defaultOrigin = NSPoint(
            x: screenFrame.maxX - size.width - 24,
            y: screenFrame.maxY - size.height - 24
        )

        let panel = DesktopWidgetPanel(
            contentRect: NSRect(origin: defaultOrigin, size: size),
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = true
        panel.isMovableByWindowBackground = true
        panel.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle]
        panel.setFrameAutosaveName("KebhomDesktopWidgetFrame")
        panel.contentView = desktopCard

        // Right-click context menu on Desktop Widget
        let ctxMenu = NSMenu()
        let refreshItem = NSMenuItem(title: "รีเฟรชข้อมูล", action: #selector(menuRefresh), keyEquivalent: "")
        refreshItem.target = self
        ctxMenu.addItem(refreshItem)

        let visItem = NSMenuItem(title: "ซ่อน / แสดงยอดเงิน", action: #selector(menuToggleVisibility), keyEquivalent: "")
        visItem.target = self
        ctxMenu.addItem(visItem)

        let pinItem = NSMenuItem(title: "สลับปักหมุดด้านบน / วางบนเดสก์ท็อป", action: #selector(menuTogglePin), keyEquivalent: "")
        pinItem.target = self
        ctxMenu.addItem(pinItem)
        ctxMenu.addItem(.separator())

        let openItem = NSMenuItem(title: "เปิดแอป Kebhom", action: #selector(menuOpenApp), keyEquivalent: "")
        openItem.target = self
        ctxMenu.addItem(openItem)

        let hideItem = NSMenuItem(title: "ซ่อนวิดเจ็ตบนเดสก์ท็อป", action: #selector(menuHideDesktopWidget), keyEquivalent: "")
        hideItem.target = self
        ctxMenu.addItem(hideItem)

        desktopCard.menu = ctxMenu

        self.desktopPanel = panel
        applyDesktopPanelLevel()
        if WidgetStore.desktopWidgetEnabled {
            panel.orderFront(nil)
        }
    }

    private func applyDesktopPanelLevel() {
        if WidgetStore.desktopWidgetPinned {
            desktopPanel.level = .floating
        } else {
            // Sits on the desktop right above wallpaper, behind normal app windows
            desktopPanel.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopIconWindow)) + 1)
        }
    }

    private func wireCallbacks() {
        for card in [popoverCard, desktopCard] {
            card.onRefresh = { [weak self] in self?.refresh(notify: true) }
            card.onToggleVisibility = { [weak self] in self?.toggleVisibility() }
            card.onQuickAction = { [weak self] action in
                self?.popover.performClose(nil)
                self?.onQuickAction?(action)
            }
            card.onOpenApp = { [weak self] in
                self?.popover.performClose(nil)
                self?.onOpenApp?()
            }
            card.onToggleDesktopWidget = { [weak self] in self?.toggleDesktopWidget() }
            card.onTogglePin = { [weak self] in self?.toggleDesktopPin() }
        }
    }

    private func startAutoRefresh() {
        refreshTimer?.invalidate()
        refreshTimer = Timer.scheduledTimer(withTimeInterval: 300, repeats: true) { [weak self] _ in
            self?.refresh()
        }
    }

    // MARK: - Public Actions

    func pair(origin: String, code: String) {
        let currentSite = DesktopStore.site
        guard normalizeSiteURL(origin) == currentSite else { return }
        Task {
            do {
                let reply = try await WidgetAPI.call(site: currentSite, action: "pair", token: code)
                if let key = reply.key, WidgetStore.setKey(key, for: currentSite) {
                    await MainActor.run {
                        self.onStatusToast?("เชื่อมวิดเจ็ต macOS อัตโนมัติแล้ว")
                        self.refresh()
                    }
                }
            } catch {
                // Non-fatal
            }
        }
    }

    func refresh(notify: Bool = false) {
        let site = DesktopStore.site
        let key = WidgetStore.key
        guard !site.isEmpty, !key.isEmpty else {
            DispatchQueue.main.async { self.renderAll() }
            return
        }

        isLoading = true
        DispatchQueue.main.async { self.renderAll() }

        Task {
            do {
                let reply = try await WidgetAPI.call(site: site, action: "balance", token: key)
                WidgetStore.cache(reply, for: site)
                await MainActor.run {
                    self.latestReply = reply
                    self.isLoading = false
                    self.renderAll()
                    if notify { self.onStatusToast?("อัปเดตข้อมูลวิดเจ็ตแล้ว") }
                }
            } catch {
                await MainActor.run {
                    self.isLoading = false
                    self.renderAll()
                }
            }
        }
    }

    func toggleVisibility() {
        WidgetStore.visible.toggle()
        renderAll()
    }

    func toggleDesktopWidget() {
        WidgetStore.desktopWidgetEnabled.toggle()
        if WidgetStore.desktopWidgetEnabled {
            applyDesktopPanelLevel()
            desktopPanel.orderFront(nil)
        } else {
            desktopPanel.orderOut(nil)
        }
        renderAll()
    }

    func toggleDesktopPin() {
        WidgetStore.desktopWidgetPinned.toggle()
        applyDesktopPanelLevel()
        if WidgetStore.desktopWidgetEnabled {
            desktopPanel.orderFront(nil)
        }
        renderAll()
        onStatusToast?(WidgetStore.desktopWidgetPinned ? "ปักหมุดวิดเจ็ตไว้ด้านบนเสมอแล้ว" : "วางวิดเจ็ตไว้บนหน้าเดสก์ท็อปแล้ว")
    }

    func showPopoverFromApp() {
        if let btn = statusItem.button {
            if !popover.isShown {
                refresh()
                popover.show(relativeTo: btn.bounds, of: btn, preferredEdge: .minY)
                popover.contentViewController?.view.window?.makeKey()
            }
        }
    }

    func clearForSiteChange() {
        latestReply = nil
        renderAll()
    }

    // MARK: - Rendering

    private func renderAll() {
        let paired = !WidgetStore.key.isEmpty
        let visible = WidgetStore.visible
        let desktopEnabled = WidgetStore.desktopWidgetEnabled
        let pinned = WidgetStore.desktopWidgetPinned

        popoverCard.update(
            reply: latestReply,
            isPaired: paired,
            isLoading: isLoading,
            visible: visible,
            desktopEnabled: desktopEnabled,
            pinned: pinned
        )
        desktopCard.update(
            reply: latestReply,
            isPaired: paired,
            isLoading: isLoading,
            visible: visible,
            desktopEnabled: desktopEnabled,
            pinned: pinned
        )

        // Update Menu Bar label
        if let btn = statusItem.button {
            if !WidgetStore.menuBarShowAmount || !paired || !visible {
                btn.title = ""
            } else if let reply = latestReply {
                let monthlyBudget = Double(reply.monthlyBudget ?? "") ?? 0
                if monthlyBudget > 0 {
                    let rem = Double(reply.dailyRemaining ?? "") ?? 0
                    btn.title = rem < 0 ? " เกิน \(WidgetFormat.bahtAbs(rem))" : " \(WidgetFormat.bahtAbs(rem))"
                } else {
                    let bal = Double(reply.balance ?? "") ?? 0
                    btn.title = " \(WidgetFormat.baht(bal))"
                }
            } else {
                btn.title = ""
            }
        }
    }

    // MARK: - Menu / Button Selectors

    @objc private func togglePopover(_ sender: AnyObject?) {
        guard let btn = statusItem.button else { return }
        if popover.isShown {
            popover.performClose(sender)
        } else {
            refresh()
            popover.show(relativeTo: btn.bounds, of: btn, preferredEdge: .minY)
            popover.contentViewController?.view.window?.makeKey()
        }
    }

    @objc private func menuRefresh() { refresh(notify: true) }
    @objc private func menuToggleVisibility() { toggleVisibility() }
    @objc private func menuTogglePin() { toggleDesktopPin() }
    @objc private func menuOpenApp() { onOpenApp?() }
    @objc private func menuHideDesktopWidget() {
        WidgetStore.desktopWidgetEnabled = false
        desktopPanel.orderOut(nil)
        renderAll()
    }
}
