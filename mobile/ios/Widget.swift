import SwiftUI
import WidgetKit

struct Entry: TimelineEntry {
    var date = Date()
    var value = "฿ ••••••"
    var site = ""
    var updated: Date?
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry() }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(Entry()) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        Task {
            let key = Store.key
            var entry = Entry(site: Store.site)
            if key.isEmpty {
                entry = Entry(value: "แตะเพื่อจับคู่")
            } else if Store.visible {
                do {
                    let data = try await API.call(entry.site, "balance", key)
                    guard let balance = Double(data.balance ?? ""), let updated = data.updated else {
                        throw URLError(.cannotParseResponse)
                    }
                    entry.value = "฿ " + balance.formatted(.number.precision(.fractionLength(2)))
                    entry.updated = Date(timeIntervalSince1970: updated / 1000)
                } catch {
                    entry.value = (error as? URLError)?.code == .userAuthenticationRequired ? "จับคู่ใหม่" : "อัปเดตไม่ได้"
                }
                if !Store.visible || Store.key != key { entry = Entry(site: Store.site) }
            }
            completion(Timeline(entries: [entry], policy: .after(Date().addingTimeInterval(1800))))
        }
    }
}

struct Card: View {
    let entry: Entry
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text("Kebhom · ยอดคงเหลือ")
                Spacer()
                if let updated = entry.updated {
                    Text(updated, format: .dateTime.day().month().hour().minute())
                }
            }.font(.caption).foregroundStyle(.mint)
            Text(entry.value).font(.title.bold()).minimumScaleFactor(0.5).lineLimit(1).privacySensitive()
            if !entry.site.isEmpty,
               let add = URL(string: entry.site + "/?widget=add"),
               let scan = URL(string: entry.site + "/?widget=scan") {
                HStack {
                    Link(destination: add) { Label("เพิ่มรายการ", systemImage: "plus.circle.fill") }
                    Spacer()
                    Link(destination: scan) { Label("สแกนสลิป", systemImage: "doc.viewfinder") }
                }.font(.subheadline.bold()).foregroundStyle(.mint)
            }
        }.foregroundStyle(.white)
         .containerBackground(Color(red: 0.03, green: 0.24, blue: 0.20), for: .widget)
    }
}

@main struct BalanceWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Balance", provider: Provider()) { entry in Card(entry: entry) }
            .configurationDisplayName("Kebhom")
            .description("ยอดคงเหลือ เพิ่มรายการ และสแกนสลิป")
            .supportedFamilies([.systemMedium])
    }
}
