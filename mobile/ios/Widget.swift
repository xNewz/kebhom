import SwiftUI
import WidgetKit

enum LoadState {
    case unpaired, hidden, reauth, failed, loaded
}

struct Entry: TimelineEntry {
    var date = Date()
    var site = ""
    var updated: Date?
    var state: LoadState = .hidden
    var balance: Double?
    var dailyBudget: Double?
    var dailyRemaining: Double?
    var spentToday: Double?
    var monthlyBudget: Double?
    var monthlySpent: Double?

    static var preview: Entry {
        Entry(
            site: "https://kebhom.app",
            updated: Date(),
            state: .loaded,
            balance: 48250.50,
            dailyBudget: 500,
            dailyRemaining: 320,
            spentToday: 180,
            monthlyBudget: 15000,
            monthlySpent: 6420
        )
    }
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { .preview }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        completion(context.isPreview ? .preview : Entry(site: Store.site, state: Store.key.isEmpty ? .unpaired : .hidden))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        Task {
            let key = Store.key
            let site = Store.site
            var entry = Entry(site: site, state: .hidden)
            if key.isEmpty {
                entry.state = .unpaired
            } else if Store.visible {
                do {
                    let data = try await API.call(site, "balance", key)
                    guard let balance = Double(data.balance ?? ""), let updated = data.updated else {
                        throw URLError(.cannotParseResponse)
                    }
                    entry.state = .loaded
                    entry.balance = balance
                    entry.updated = Date(timeIntervalSince1970: updated / 1000)
                    entry.dailyBudget = data.dailyBudget.flatMap(Double.init)
                    entry.dailyRemaining = data.dailyRemaining.flatMap(Double.init)
                    entry.spentToday = data.spentToday.flatMap(Double.init)
                    entry.monthlyBudget = data.monthlyBudget.flatMap(Double.init)
                    entry.monthlySpent = data.monthlySpent.flatMap(Double.init)
                } catch {
                    entry.state = (error as? URLError)?.code == .userAuthenticationRequired ? .reauth : .failed
                }
                if !Store.visible || Store.key != key {
                    entry = Entry(site: Store.site, state: Store.key.isEmpty ? .unpaired : .hidden)
                }
            }
            completion(Timeline(entries: [entry], policy: .after(Date().addingTimeInterval(1800))))
        }
    }
}

private func baht(_ value: Double, decimals: Int = 0) -> String {
    "฿ " + value.formatted(.number.precision(.fractionLength(decimals)))
}

private func statusText(_ state: LoadState) -> String {
    switch state {
    case .unpaired: return "แตะเพื่อจับคู่"
    case .hidden: return "฿ ••••••"
    case .reauth: return "จับคู่ใหม่"
    case .failed: return "อัปเดตไม่ได้"
    case .loaded: return ""
    }
}

private func actionURL(_ site: String, _ action: String) -> URL? {
    guard !site.isEmpty else { return nil }
    return URL(string: site + "/?widget=" + action)
}

private struct WidgetHeader: View {
    let title: String
    let updated: Date?
    var compact: Bool = false

    var body: some View {
        HStack(spacing: 6) {
            KebhomLogo(size: compact ? 16 : 18)
            Text(title)
                .font(.caption.bold())
                .foregroundStyle(KebhomTheme.mint)
                .lineLimit(1)
            Spacer(minLength: 4)
            if let updated {
                if compact {
                    Text(updated, format: .dateTime.hour().minute())
                        .font(.caption2)
                        .foregroundStyle(.white.opacity(0.65))
                } else {
                    Text(updated, format: .dateTime.day().month().hour().minute())
                        .font(.caption2)
                        .foregroundStyle(.white.opacity(0.68))
                }
            }
        }
    }
}

private struct ActionBar: View {
    let site: String
    var body: some View {
        if let add = actionURL(site, "add"), let scan = actionURL(site, "scan") {
            HStack(spacing: 10) {
                Link(destination: add) {
                    Label("เพิ่มรายการ", systemImage: "plus.circle.fill")
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 6)
                        .background(KebhomTheme.mint.opacity(0.18), in: Capsule())
                        .overlay(Capsule().stroke(KebhomTheme.mint.opacity(0.30), lineWidth: 0.6))
                }
                .foregroundStyle(KebhomTheme.mint)

                Link(destination: scan) {
                    Label("สแกนสลิป", systemImage: "doc.viewfinder")
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 6)
                        .background(.white.opacity(0.11), in: Capsule())
                        .overlay(Capsule().stroke(.white.opacity(0.18), lineWidth: 0.6))
                }
                .foregroundStyle(.white)
            }
            .font(.caption.bold())
        }
    }
}

private struct BudgetProgressBar: View {
    let spent: Double
    let limit: Double
    let isOver: Bool
    var body: some View {
        let ratio = limit > 0 ? min(max(spent / limit, 0), 1) : 0
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Capsule().fill(.white.opacity(0.15))
                Capsule()
                    .fill(isOver ? KebhomTheme.over : KebhomTheme.mint)
                    .frame(width: max(geo.size.width * ratio, ratio > 0 ? 6 : 0))
            }
        }
        .frame(height: 6)
    }
}

// MARK: - 1. Daily Budget Widget (งบรายวัน)

struct DailyBudgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: Entry

    private var hasBudget: Bool { (entry.monthlyBudget ?? 0) > 0 }
    private var remaining: Double { entry.dailyRemaining ?? 0 }
    private var daily: Double { entry.dailyBudget ?? 0 }
    private var spent: Double { entry.spentToday ?? 0 }
    private var isOver: Bool { hasBudget && remaining < 0 }

    var body: some View {
        switch family {
        case .accessoryInline:
            inlineLockView
        case .accessoryRectangular:
            rectLockView
        case .systemSmall:
            smallView
        default:
            mediumView
        }
    }

    private var inlineLockView: some View {
        Group {
            if entry.state != .loaded {
                Text("Kebhom · " + statusText(entry.state))
            } else if !hasBudget {
                Text("Kebhom · ยังไม่ตั้งงบ")
            } else if isOver {
                Text("เกินงบวันนี้ " + baht(abs(remaining)))
            } else {
                Text("งบวันนี้ " + baht(remaining))
            }
        }
        .containerBackground(.fill.tertiary, for: .widget)
    }

    private var rectLockView: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("Kebhom · งบวันนี้").font(.caption2).foregroundStyle(.secondary)
            if entry.state != .loaded {
                Text(statusText(entry.state)).font(.headline)
            } else if !hasBudget {
                Text("ยังไม่ได้ตั้งงบ").font(.headline)
            } else {
                Text(isOver ? "เกิน " + baht(abs(remaining)) : baht(remaining))
                    .font(.headline.bold())
                    .minimumScaleFactor(0.7)
                    .lineLimit(1)
                    .privacySensitive()
                Text("ใช้ไป \(baht(spent)) / \(baht(daily))")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .containerBackground(.fill.tertiary, for: .widget)
    }

    private var smallView: some View {
        VStack(alignment: .leading, spacing: 6) {
            WidgetHeader(title: "งบวันนี้", updated: entry.updated, compact: true)
            Spacer(minLength: 0)
            if entry.state != .loaded {
                Text(statusText(entry.state))
                    .font(.title3.bold())
                    .minimumScaleFactor(0.6)
                    .lineLimit(1)
            } else if !hasBudget {
                Text("ยังไม่ตั้งงบ").font(.headline.bold())
                Text("ตั้งงบเดือนในเว็บ Kebhom").font(.caption2).foregroundStyle(.white.opacity(0.75))
            } else {
                Text(isOver ? "เกินงบ" : "คงเหลือวันนี้")
                    .font(.caption2)
                    .foregroundStyle(isOver ? KebhomTheme.over : .white.opacity(0.75))
                Text(baht(abs(remaining)))
                    .font(.title.bold())
                    .foregroundStyle(isOver ? KebhomTheme.over : .white)
                    .minimumScaleFactor(0.5)
                    .lineLimit(1)
                    .privacySensitive()
                BudgetProgressBar(spent: spent, limit: daily, isOver: isOver)
                Text("ใช้ \(baht(spent)) / \(baht(daily))")
                    .font(.caption2)
                    .foregroundStyle(.white.opacity(0.8))
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
            }
            Spacer(minLength: 0)
        }
        .foregroundStyle(.white)
        .containerBackground(for: .widget) { KebhomTheme.widgetBackground }
        .widgetURL(entry.state == .loaded ? actionURL(entry.site, "add") : nil)
    }

    private var mediumView: some View {
        VStack(alignment: .leading, spacing: 8) {
            WidgetHeader(title: "Kebhom · งบรายวัน", updated: entry.updated)

            if entry.state != .loaded {
                Spacer(minLength: 0)
                Text(statusText(entry.state))
                    .font(.title.bold())
                    .minimumScaleFactor(0.5)
                    .lineLimit(1)
                Spacer(minLength: 0)
            } else if !hasBudget {
                Spacer(minLength: 0)
                Text("ยังไม่ได้ตั้งงบประมาณ").font(.headline.bold())
                Text("ตั้งงบเดือนในเว็บ Kebhom เพื่อดูงบรายวัน").font(.caption).foregroundStyle(.white.opacity(0.75))
                Spacer(minLength: 0)
            } else {
                HStack(alignment: .firstTextBaseline) {
                    Text(isOver ? "เกิน " + baht(abs(remaining)) : baht(remaining))
                        .font(.title.bold())
                        .foregroundStyle(isOver ? KebhomTheme.over : .white)
                        .minimumScaleFactor(0.5)
                        .lineLimit(1)
                        .privacySensitive()
                    Spacer()
                    Text("งบ/วัน " + baht(daily))
                        .font(.caption.bold())
                        .padding(.horizontal, 9)
                        .padding(.vertical, 3)
                        .background(KebhomTheme.surface, in: Capsule())
                        .overlay(Capsule().stroke(KebhomTheme.surfaceBorder, lineWidth: 0.6))
                        .foregroundStyle(KebhomTheme.mint)
                }
                BudgetProgressBar(spent: spent, limit: daily, isOver: isOver)
                HStack {
                    Text("ใช้ไปวันนี้ " + baht(spent))
                    Spacer()
                    if let mBudget = entry.monthlyBudget, let mSpent = entry.monthlySpent {
                        let mLeft = mBudget - mSpent
                        Text(mLeft >= 0 ? "เดือนนี้เหลือ " + baht(mLeft) : "เดือนนี้เกิน " + baht(abs(mLeft)))
                    }
                }
                .font(.caption2)
                .foregroundStyle(.white.opacity(0.8))
                .lineLimit(1)
            }

            ActionBar(site: entry.site)
        }
        .foregroundStyle(.white)
        .containerBackground(for: .widget) { KebhomTheme.widgetBackground }
    }
}

struct DailyBudgetWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "DailyBudget", provider: Provider()) { entry in
            DailyBudgetView(entry: entry)
        }
        .configurationDisplayName("งบรายวัน")
        .description("แสดงงบคงเหลือและยอดใช้จ่ายของวันนี้")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
    }
}

// MARK: - 2. Overview Widget (ภาพรวม: ยอดคงเหลือ + งบวันนี้)

struct OverviewView: View {
    @Environment(\.widgetFamily) var family
    let entry: Entry

    private var hasBudget: Bool { (entry.monthlyBudget ?? 0) > 0 }
    private var remaining: Double { entry.dailyRemaining ?? 0 }
    private var daily: Double { entry.dailyBudget ?? 0 }
    private var spent: Double { entry.spentToday ?? 0 }
    private var isOver: Bool { hasBudget && remaining < 0 }

    var body: some View {
        if family == .systemLarge {
            largeView
        } else {
            mediumView
        }
    }

    private var mediumView: some View {
        VStack(alignment: .leading, spacing: 8) {
            WidgetHeader(title: "Kebhom · ภาพรวม", updated: entry.updated)

            if entry.state != .loaded {
                Spacer(minLength: 0)
                Text(statusText(entry.state)).font(.title2.bold())
                Spacer(minLength: 0)
            } else {
                HStack(spacing: 10) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text("ยอดคงเหลือ").font(.caption2).foregroundStyle(.white.opacity(0.72))
                        Text(baht(entry.balance ?? 0, decimals: 2))
                            .font(.title3.bold())
                            .minimumScaleFactor(0.55)
                            .lineLimit(1)
                            .privacySensitive()
                        Spacer(minLength: 0)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(10)
                    .background(KebhomTheme.surface, in: RoundedRectangle(cornerRadius: 12))
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(KebhomTheme.surfaceBorder, lineWidth: 0.6))

                    VStack(alignment: .leading, spacing: 3) {
                        Text(isOver ? "เกินงบวันนี้" : "งบวันนี้เหลือ")
                            .font(.caption2)
                            .foregroundStyle(isOver ? KebhomTheme.over : .white.opacity(0.72))
                        if hasBudget {
                            Text(baht(abs(remaining)))
                                .font(.title3.bold())
                                .foregroundStyle(isOver ? KebhomTheme.over : KebhomTheme.mint)
                                .minimumScaleFactor(0.55)
                                .lineLimit(1)
                                .privacySensitive()
                            BudgetProgressBar(spent: spent, limit: daily, isOver: isOver)
                        } else {
                            Text("ยังไม่ตั้งงบ").font(.subheadline.bold()).foregroundStyle(.white.opacity(0.75))
                        }
                        Spacer(minLength: 0)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(10)
                    .background(KebhomTheme.surface, in: RoundedRectangle(cornerRadius: 12))
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(KebhomTheme.surfaceBorder, lineWidth: 0.6))
                }
            }

            ActionBar(site: entry.site)
        }
        .foregroundStyle(.white)
        .containerBackground(for: .widget) { KebhomTheme.widgetBackground }
    }

    private var largeView: some View {
        VStack(alignment: .leading, spacing: 11) {
            WidgetHeader(title: "Kebhom · ภาพรวมการเงิน", updated: entry.updated)

            if entry.state != .loaded {
                Spacer()
                Text(statusText(entry.state)).font(.title.bold())
                Spacer()
            } else {
                VStack(alignment: .leading, spacing: 4) {
                    Text("ยอดคงเหลือรวมทุกบัญชี").font(.caption).foregroundStyle(.white.opacity(0.72))
                    Text(baht(entry.balance ?? 0, decimals: 2))
                        .font(.largeTitle.bold())
                        .minimumScaleFactor(0.5)
                        .lineLimit(1)
                        .privacySensitive()
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(12)
                .background(KebhomTheme.surface, in: RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(KebhomTheme.surfaceBorder, lineWidth: 0.6))

                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Text(isOver ? "เกินงบวันนี้" : "งบรายวันวันนี้")
                            .font(.caption.bold())
                            .foregroundStyle(isOver ? KebhomTheme.over : KebhomTheme.mint)
                        Spacer()
                        if hasBudget {
                            Text("งบ/วัน " + baht(daily))
                                .font(.caption2).foregroundStyle(.white.opacity(0.8))
                        }
                    }
                    if hasBudget {
                        Text(baht(abs(remaining)))
                            .font(.title2.bold())
                            .foregroundStyle(isOver ? KebhomTheme.over : .white)
                            .privacySensitive()
                        BudgetProgressBar(spent: spent, limit: daily, isOver: isOver)
                        Text("ใช้ไปวันนี้ \(baht(spent))")
                            .font(.caption2).foregroundStyle(.white.opacity(0.75))
                    } else {
                        Text("ยังไม่ได้ตั้งงบประมาณ").font(.subheadline).foregroundStyle(.white.opacity(0.75))
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(12)
                .background(KebhomTheme.surface, in: RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(KebhomTheme.surfaceBorder, lineWidth: 0.6))

                if let mBudget = entry.monthlyBudget, mBudget > 0, let mSpent = entry.monthlySpent {
                    let mOver = mSpent > mBudget
                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Text("งบเดือนนี้").font(.caption.bold()).foregroundStyle(KebhomTheme.mint)
                            Spacer()
                            Text("\(baht(mSpent)) / \(baht(mBudget))")
                                .font(.caption2).foregroundStyle(.white.opacity(0.8))
                        }
                        BudgetProgressBar(spent: mSpent, limit: mBudget, isOver: mOver)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(12)
                    .background(KebhomTheme.surface, in: RoundedRectangle(cornerRadius: 14))
                    .overlay(RoundedRectangle(cornerRadius: 14).stroke(KebhomTheme.surfaceBorder, lineWidth: 0.6))
                }

                Spacer(minLength: 0)
            }

            ActionBar(site: entry.site)
        }
        .foregroundStyle(.white)
        .containerBackground(for: .widget) { KebhomTheme.widgetBackground }
    }
}

struct OverviewWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Overview", provider: Provider()) { entry in
            OverviewView(entry: entry)
        }
        .configurationDisplayName("ภาพรวมการเงิน")
        .description("แสดงทั้งยอดคงเหลือ งบรายวัน และงบเดือน")
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}

// MARK: - 3. Balance Widget (ยอดคงเหลือ — คง kind เดิม "Balance" ไว้)

struct BalanceCardView: View {
    @Environment(\.widgetFamily) var family
    let entry: Entry

    var body: some View {
        switch family {
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                Text("Kebhom · ยอดคงเหลือ").font(.caption2).foregroundStyle(.secondary)
                Text(entry.state == .loaded ? baht(entry.balance ?? 0, decimals: 2) : statusText(entry.state))
                    .font(.headline.bold())
                    .minimumScaleFactor(0.6)
                    .lineLimit(1)
                    .privacySensitive()
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .containerBackground(.fill.tertiary, for: .widget)

        case .systemSmall:
            VStack(alignment: .leading, spacing: 6) {
                WidgetHeader(title: "Kebhom", updated: entry.updated, compact: true)
                Spacer(minLength: 0)
                Text("ยอดคงเหลือ").font(.caption2).foregroundStyle(.white.opacity(0.75))
                Text(entry.state == .loaded ? baht(entry.balance ?? 0, decimals: 2) : statusText(entry.state))
                    .font(.title2.bold())
                    .minimumScaleFactor(0.5)
                    .lineLimit(1)
                    .privacySensitive()
                Spacer(minLength: 0)
            }
            .foregroundStyle(.white)
            .containerBackground(for: .widget) { KebhomTheme.widgetBackground }
            .widgetURL(entry.state == .loaded ? actionURL(entry.site, "add") : nil)

        default:
            VStack(alignment: .leading, spacing: 6) {
                WidgetHeader(title: "Kebhom · ยอดคงเหลือ", updated: entry.updated)
                Spacer(minLength: 0)
                Text(entry.state == .loaded ? baht(entry.balance ?? 0, decimals: 2) : statusText(entry.state))
                    .font(.title.bold())
                    .minimumScaleFactor(0.5)
                    .lineLimit(1)
                    .privacySensitive()
                Spacer(minLength: 0)
                ActionBar(site: entry.site)
            }
            .foregroundStyle(.white)
            .containerBackground(for: .widget) { KebhomTheme.widgetBackground }
        }
    }
}

struct BalanceWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Balance", provider: Provider()) { entry in
            BalanceCardView(entry: entry)
        }
        .configurationDisplayName("ยอดคงเหลือ")
        .description("ยอดคงเหลือรวมทุกบัญชี พร้อมปุ่มเพิ่มรายการและสแกนสลิป")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

// MARK: - 4. Quick Actions Widget (ทางลัดด่วน)

struct QuickActionsView: View {
    let entry: Entry
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            WidgetHeader(title: "Kebhom", updated: nil, compact: true)
            if let add = actionURL(entry.site, "add"), let scan = actionURL(entry.site, "scan") {
                Link(destination: add) {
                    Label("เพิ่มรายการ", systemImage: "plus.circle.fill")
                        .font(.subheadline.bold())
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .background(KebhomTheme.mint.opacity(0.20), in: RoundedRectangle(cornerRadius: 12))
                        .overlay(RoundedRectangle(cornerRadius: 12).stroke(KebhomTheme.mint.opacity(0.32), lineWidth: 0.6))
                        .foregroundStyle(KebhomTheme.mint)
                }
                Link(destination: scan) {
                    Label("สแกนสลิป", systemImage: "doc.viewfinder")
                        .font(.subheadline.bold())
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .background(KebhomTheme.surface, in: RoundedRectangle(cornerRadius: 12))
                        .overlay(RoundedRectangle(cornerRadius: 12).stroke(KebhomTheme.surfaceBorder, lineWidth: 0.6))
                        .foregroundStyle(.white)
                }
            } else {
                Spacer()
                Text("แตะเพื่อจับคู่").font(.headline.bold())
                Spacer()
            }
        }
        .foregroundStyle(.white)
        .containerBackground(for: .widget) { KebhomTheme.widgetBackground }
    }
}

struct QuickActionsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "QuickActions", provider: Provider()) { entry in
            QuickActionsView(entry: entry)
        }
        .configurationDisplayName("ทางลัดด่วน")
        .description("ปุ่มเพิ่มรายการและสแกนสลิปอย่างรวดเร็วโดยไม่แสดงยอดเงิน")
        .supportedFamilies([.systemSmall])
    }
}

// MARK: - Widget Bundle

@main
struct KebhomWidgets: WidgetBundle {
    var body: some Widget {
        DailyBudgetWidget()
        OverviewWidget()
        BalanceWidget()
        QuickActionsWidget()
    }
}
