import SwiftUI
import WidgetKit
import UIKit

@main struct Kebhom: App {
    @State private var code = ""
    @State private var paired = !Store.key.isEmpty
    @State private var statusMessage: String?
    @State private var statusIsError = false
    @State private var busy = false
    @State private var refreshing = false
    @State private var confirmClear = false
    @State private var preview: Reply?
    @AppStorage("visible", store: Store.prefs) private var visible = false
    @Environment(\.openURL) private var openURL

    var body: some Scene {
        WindowGroup {
            ZStack {
                LinearGradient(
                    colors: [Color(red: 0.02, green: 0.16, blue: 0.13), Color(red: 0.01, green: 0.08, blue: 0.07)],
                    startPoint: .top,
                    endPoint: .bottom
                )
                .ignoresSafeArea()

                ScrollView(showsIndicators: false) {
                    VStack(spacing: 16) {
                        headerCard
                        if paired {
                            livePreviewCard
                        }
                        pairingCard
                        controlsCard
                        widgetGalleryCard
                    }
                    .padding(.horizontal, 18)
                    .padding(.vertical, 20)
                }
            }
            .preferredColorScheme(.dark)
            .tint(KebhomTheme.mint)
            .task {
                if paired { await loadPreview() }
            }
            .confirmationDialog(
                "ลบการจับคู่ในเครื่องนี้?",
                isPresented: $confirmClear,
                titleVisibility: .visible
            ) {
                Button("ลบการจับคู่", role: .destructive) {
                    Store.clear()
                    paired = false
                    preview = nil
                    statusIsError = false
                    statusMessage = "ลบการจับคู่เรียบร้อยแล้ว"
                    WidgetCenter.shared.reloadAllTimelines()
                }
                Button("ยกเลิก", role: .cancel) {}
            } message: {
                Text("วิดเจ็ตบนหน้าจอหลักจะหยุดแสดงยอดจนกว่าจะจับคู่ใหม่")
            }
        }
    }

    // MARK: - Header

    private var headerCard: some View {
        HStack(spacing: 14) {
            KebhomLogo(size: 54)
                .shadow(color: .black.opacity(0.35), radius: 8, y: 4)

            VStack(alignment: .leading, spacing: 4) {
                Text("Kebhom")
                    .font(.title2.bold())
                    .foregroundStyle(.white)
                Text("วิดเจ็ตติดตามการเงิน & งบรายวัน")
                    .font(.caption)
                    .foregroundStyle(.white.opacity(0.72))
            }

            Spacer()

            HStack(spacing: 6) {
                Circle()
                    .fill(paired ? KebhomTheme.mint : Color.orange)
                    .frame(width: 8, height: 8)
                Text(paired ? "เชื่อมต่อแล้ว" : "ยังไม่จับคู่")
                    .font(.caption.bold())
                    .foregroundStyle(paired ? KebhomTheme.mint : Color.orange)
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 6)
            .background((paired ? KebhomTheme.mint : Color.orange).opacity(0.14), in: Capsule())
        }
        .padding(16)
        .background(
            RoundedRectangle(cornerRadius: 20)
                .fill(KebhomTheme.surface)
                .overlay(RoundedRectangle(cornerRadius: 20).stroke(KebhomTheme.surfaceBorder, lineWidth: 1))
        )
    }

    // MARK: - Live Preview Card

    private var livePreviewCard: some View {
        let balance = preview?.balance.flatMap(Double.init)
        let dailyBudget = preview?.dailyBudget.flatMap(Double.init) ?? 0
        let dailyRemaining = preview?.dailyRemaining.flatMap(Double.init) ?? 0
        let spentToday = preview?.spentToday.flatMap(Double.init) ?? 0
        let hasBudget = (preview?.monthlyBudget.flatMap(Double.init) ?? 0) > 0
        let isOver = hasBudget && dailyRemaining < 0

        return VStack(alignment: .leading, spacing: 14) {
            HStack {
                Label("สรุปล่าสุด", systemImage: "sparkles")
                    .font(.caption.bold())
                    .foregroundStyle(KebhomTheme.mint)
                Spacer()
                if refreshing {
                    ProgressView().scaleEffect(0.75)
                } else if let ts = preview?.updated {
                    Text(Date(timeIntervalSince1970: ts / 1000), format: .dateTime.day().month().hour().minute())
                        .font(.caption2)
                        .foregroundStyle(.white.opacity(0.65))
                }
            }

            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("ยอดคงเหลือรวม")
                        .font(.caption2)
                        .foregroundStyle(.white.opacity(0.7))
                    if !visible {
                        Text("฿ ••••••").font(.title3.bold()).foregroundStyle(.white)
                    } else if let b = balance {
                        Text("฿ " + b.formatted(.number.precision(.fractionLength(2))))
                            .font(.title3.bold())
                            .foregroundStyle(.white)
                            .minimumScaleFactor(0.6)
                            .lineLimit(1)
                    } else {
                        Text("—").font(.title3.bold()).foregroundStyle(.white.opacity(0.5))
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(12)
                .background(.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))

                VStack(alignment: .leading, spacing: 4) {
                    Text(isOver ? "เกินงบวันนี้" : "งบวันนี้เหลือ")
                        .font(.caption2)
                        .foregroundStyle(isOver ? KebhomTheme.over : .white.opacity(0.7))
                    if !visible {
                        Text("฿ ••••••").font(.title3.bold()).foregroundStyle(KebhomTheme.mint)
                    } else if hasBudget {
                        Text("฿ " + abs(dailyRemaining).formatted(.number.precision(.fractionLength(0))))
                            .font(.title3.bold())
                            .foregroundStyle(isOver ? KebhomTheme.over : KebhomTheme.mint)
                            .minimumScaleFactor(0.6)
                            .lineLimit(1)
                        Text("ใช้ ฿\(spentToday.formatted(.number.precision(.fractionLength(0)))) / ฿\(dailyBudget.formatted(.number.precision(.fractionLength(0))))")
                            .font(.caption2)
                            .foregroundStyle(.white.opacity(0.7))
                            .lineLimit(1)
                    } else {
                        Text("ยังไม่ตั้งงบ")
                            .font(.subheadline.bold())
                            .foregroundStyle(.white.opacity(0.6))
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(12)
                .background(.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
            }

            if !Store.site.isEmpty {
                HStack(spacing: 10) {
                    Button {
                        if let url = URL(string: Store.site + "/?widget=add") { openURL(url) }
                    } label: {
                        Label("เพิ่มรายการ", systemImage: "plus.circle.fill")
                            .font(.subheadline.bold())
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 10)
                            .background(KebhomTheme.mint.opacity(0.18), in: RoundedRectangle(cornerRadius: 12))
                            .foregroundStyle(KebhomTheme.mint)
                    }

                    Button {
                        if let url = URL(string: Store.site + "/?widget=scan") { openURL(url) }
                    } label: {
                        Label("สแกนสลิป", systemImage: "doc.viewfinder")
                            .font(.subheadline.bold())
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 10)
                            .background(.white.opacity(0.10), in: RoundedRectangle(cornerRadius: 12))
                            .foregroundStyle(.white)
                    }
                }
            }
        }
        .padding(16)
        .background(
            RoundedRectangle(cornerRadius: 20)
                .fill(
                    LinearGradient(
                        colors: [KebhomTheme.bgTop.opacity(0.95), KebhomTheme.bgBottom.opacity(0.95)],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    )
                )
                .overlay(RoundedRectangle(cornerRadius: 20).stroke(KebhomTheme.mint.opacity(0.28), lineWidth: 1))
        )
    }

    // MARK: - Pairing Card

    private var pairingCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label(paired ? "จับคู่ใหม่ / เปลี่ยนบัญชี" : "เชื่อมต่อบัญชี Kebhom", systemImage: "link.circle.fill")
                .font(.subheadline.bold())
                .foregroundStyle(.white)

            Text("เปิดเว็บ Kebhom → เมนู → วิดเจ็ตหน้าจอหลัก → สร้างรหัสจับคู่ แล้ววางที่นี่")
                .font(.caption)
                .foregroundStyle(.white.opacity(0.68))

            HStack(spacing: 8) {
                SecureField("วางรหัสจับคู่", text: $code)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .padding(.horizontal, 12)
                    .padding(.vertical, 11)
                    .background(.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(.white.opacity(0.14), lineWidth: 1))

                Button {
                    if let pasted = UIPasteboard.general.string {
                        code = pasted.trimmingCharacters(in: .whitespacesAndNewlines)
                    }
                } label: {
                    Image(systemName: "doc.on.clipboard")
                        .font(.body.weight(.semibold))
                        .frame(width: 44, height: 44)
                        .background(.white.opacity(0.10), in: RoundedRectangle(cornerRadius: 12))
                        .foregroundStyle(KebhomTheme.mint)
                }
                .accessibilityLabel("วางจากคลิปบอร์ด")
            }

            Button {
                Task { await pair() }
            } label: {
                HStack {
                    if busy {
                        ProgressView().tint(.black)
                    } else {
                        Image(systemName: "checkmark.shield.fill")
                        Text("จับคู่บัญชี").fontWeight(.bold)
                    }
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 12)
                .background(
                    code.isEmpty || busy
                        ? Color.white.opacity(0.14)
                        : KebhomTheme.mint,
                    in: RoundedRectangle(cornerRadius: 12)
                )
                .foregroundStyle(code.isEmpty || busy ? .white.opacity(0.45) : Color(red: 0.01, green: 0.16, blue: 0.12))
            }
            .disabled(code.isEmpty || busy)

            if let msg = statusMessage {
                HStack(spacing: 6) {
                    Image(systemName: statusIsError ? "exclamationmark.triangle.fill" : "checkmark.circle.fill")
                    Text(msg)
                }
                .font(.caption)
                .foregroundStyle(statusIsError ? KebhomTheme.over : KebhomTheme.mint)
            }
        }
        .padding(16)
        .background(
            RoundedRectangle(cornerRadius: 20)
                .fill(KebhomTheme.surface)
                .overlay(RoundedRectangle(cornerRadius: 20).stroke(KebhomTheme.surfaceBorder, lineWidth: 1))
        )
    }

    // MARK: - Controls Card

    private var controlsCard: some View {
        VStack(spacing: 12) {
            Toggle(isOn: $visible) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("แสดงยอดบนหน้าจอหลัก")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.white)
                    Text("ปิดไว้หากต้องการซ่อนตัวเลขเป็น ฿ ••••••")
                        .font(.caption2)
                        .foregroundStyle(.white.opacity(0.62))
                }
            }
            .onChange(of: visible) { _, _ in
                WidgetCenter.shared.reloadAllTimelines()
                if paired { Task { await loadPreview() } }
            }

            Divider().overlay(.white.opacity(0.12))

            Button {
                Task {
                    WidgetCenter.shared.reloadAllTimelines()
                    if paired { await loadPreview() }
                    statusIsError = false
                    statusMessage = "ส่งคำสั่งรีเฟรชวิดเจ็ตแล้ว"
                }
            } label: {
                HStack {
                    Image(systemName: "arrow.clockwise")
                    Text("รีเฟรชวิดเจ็ตทั้งหมด").fontWeight(.semibold)
                    Spacer()
                }
                .padding(.vertical, 6)
                .foregroundStyle(KebhomTheme.mint)
            }

            if paired {
                Divider().overlay(.white.opacity(0.12))

                Button(role: .destructive) {
                    confirmClear = true
                } label: {
                    HStack {
                        Image(systemName: "trash")
                        Text("ลบการจับคู่ในเครื่อง").fontWeight(.semibold)
                        Spacer()
                    }
                    .padding(.vertical, 6)
                    .foregroundStyle(KebhomTheme.over)
                }
            }
        }
        .padding(16)
        .background(
            RoundedRectangle(cornerRadius: 20)
                .fill(KebhomTheme.surface)
                .overlay(RoundedRectangle(cornerRadius: 20).stroke(KebhomTheme.surfaceBorder, lineWidth: 1))
        )
    }

    // MARK: - Widget Gallery Guide

    private var widgetGalleryCard: some View {
        let items: [(String, String, String)] = [
            ("calendar", "งบรายวัน", "Small · Medium · ล็อกสกรีน"),
            ("rectangle.grid.2x2.fill", "ภาพรวมการเงิน", "Medium · Large"),
            ("banknote.fill", "ยอดคงเหลือ", "Small · Medium · ล็อกสกรีน"),
            ("bolt.fill", "ทางลัดด่วน", "Small · ซ่อนยอดเงิน"),
        ]
        return VStack(alignment: .leading, spacing: 12) {
            Label("วิดเจ็ตที่เลือกใช้ได้", systemImage: "square.grid.2x2")
                .font(.subheadline.bold())
                .foregroundStyle(.white)

            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                ForEach(items, id: \.1) { icon, title, subtitle in
                    VStack(alignment: .leading, spacing: 6) {
                        Image(systemName: icon)
                            .font(.body.bold())
                            .foregroundStyle(KebhomTheme.mint)
                            .frame(width: 30, height: 30)
                            .background(KebhomTheme.mint.opacity(0.15), in: RoundedRectangle(cornerRadius: 8))
                        Text(title)
                            .font(.caption.bold())
                            .foregroundStyle(.white)
                        Text(subtitle)
                            .font(.caption2)
                            .foregroundStyle(.white.opacity(0.62))
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(12)
                    .background(.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
                }
            }

            Text("กดค้างหน้าจอหลักหรือหน้าจอล็อก → แตะปุ่ม + → ค้นหา Kebhom")
                .font(.caption2)
                .foregroundStyle(.white.opacity(0.6))
        }
        .padding(16)
        .background(
            RoundedRectangle(cornerRadius: 20)
                .fill(KebhomTheme.surface)
                .overlay(RoundedRectangle(cornerRadius: 20).stroke(KebhomTheme.surfaceBorder, lineWidth: 1))
        )
    }

    // MARK: - Actions

    @MainActor func pair() async {
        let input = code.trimmingCharacters(in: .whitespacesAndNewlines)
        guard input.range(of: #"^https://[a-zA-Z0-9.-]+(:[0-9]+)?#[a-f0-9]{64}$"#,
                          options: .regularExpression) != nil else {
            statusIsError = true
            statusMessage = "รูปแบบรหัสไม่ถูกต้อง"
            return
        }
        let parts = input.components(separatedBy: "#")
        busy = true
        code = ""
        defer { busy = false }
        do {
            guard let key = try await API.call(parts[0], "pair", parts[1]).key else {
                throw URLError(.badServerResponse)
            }
            Store.prefs.set(parts[0], forKey: "site")
            Store.prefs.set(key, forKey: "key")
            paired = true
            statusIsError = false
            statusMessage = "จับคู่เรียบร้อยแล้ว เพิ่มวิดเจ็ตที่หน้าจอหลักได้เลย"
            WidgetCenter.shared.reloadAllTimelines()
            await loadPreview()
        } catch {
            statusIsError = true
            statusMessage = "จับคู่ไม่ได้ กรุณาตรวจสอบเครือข่ายและสร้างรหัสใหม่"
        }
    }

    @MainActor func loadPreview() async {
        guard !Store.key.isEmpty, !Store.site.isEmpty else { return }
        refreshing = true
        defer { refreshing = false }
        do {
            preview = try await API.call(Store.site, "balance", Store.key)
        } catch {
            if (error as? URLError)?.code == .userAuthenticationRequired {
                statusIsError = true
                statusMessage = "สิทธิ์หมดอายุ กรุณาจับคู่ใหม่"
            }
        }
    }
}
