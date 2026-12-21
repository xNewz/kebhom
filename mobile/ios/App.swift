import SwiftUI
import WidgetKit

@main struct Kebhom: App {
    @State private var code = ""
    @State private var status = Store.key.isEmpty ? "คัดลอกรหัสจากเมนูวิดเจ็ตหน้าจอหลักในเว็บ Kebhom" : "จับคู่แล้ว"
    @State private var busy = false
    @AppStorage("visible", store: Store.prefs) private var visible = false

    var body: some Scene {
        WindowGroup {
            NavigationStack {
                Form {
                    Section("เชื่อมต่อบัญชี") {
                        Text(status)
                        SecureField("วางรหัสจับคู่", text: $code)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        Button("จับคู่") { Task { await pair() } }
                            .disabled(code.isEmpty)
                    }
                    Section {
                        Toggle("แสดงยอดบนหน้าจอหลัก", isOn: $visible)
                            .onChange(of: visible) { _, _ in WidgetCenter.shared.reloadAllTimelines() }
                        Button("รีเฟรช") { WidgetCenter.shared.reloadAllTimelines() }
                        Button("ลบการจับคู่ในเครื่อง", role: .destructive) {
                            Store.clear()
                            status = "ลบการจับคู่แล้ว"
                            WidgetCenter.shared.reloadAllTimelines()
                        }
                    } footer: {
                        Text("หลังจับคู่ ให้กดค้างที่หน้าจอหลักแล้วเพิ่มวิดเจ็ต Kebhom")
                    }
                }.disabled(busy).navigationTitle("Kebhom Widget").tint(.green)
            }
        }
    }

    @MainActor func pair() async {
        let input = code.trimmingCharacters(in: .whitespacesAndNewlines)
        guard input.range(of: #"^https://[a-zA-Z0-9.-]+(:[0-9]+)?#[a-f0-9]{64}$"#,
                          options: .regularExpression) != nil else {
            status = "รูปแบบรหัสไม่ถูกต้อง"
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
            status = "จับคู่แล้ว"
            WidgetCenter.shared.reloadAllTimelines()
        } catch { status = "จับคู่ไม่ได้ กรุณาตรวจสอบเครือข่ายและสร้างรหัสใหม่" }
    }
}
