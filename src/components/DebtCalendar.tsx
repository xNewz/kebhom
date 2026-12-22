"use client";
import type { ReservePlan } from "@/lib/reserve";
const fmt = (n: number) =>
  "฿" +
  n.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const date = (key: string) =>
  new Date(key).toLocaleDateString("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    year: "2-digit",
  });

export function DebtCalendar({
  plan,
  compact = false,
}: {
  plan: ReservePlan | null;
  compact?: boolean;
}) {
  if (!plan || (!plan.events.length && !plan.reserved)) return null;
  const due = plan.events.filter((e) => e.kind !== "bill");
  const next = due[0];
  return (
    <section className="rounded-xl border bg-card p-4 space-y-3">
      <div className="flex flex-wrap justify-between gap-1">
        <h2 className="font-semibold">เงินที่ต้องกันถึง {date(plan.end)}</h2>
        <span className="text-xs text-muted-foreground">
          ตามรอบเงินเดือน · ไม่โอนเงินจริง
        </span>
      </div>
      <div className="grid gap-2 grid-cols-2 sm:grid-cols-3 tabular-nums">
        {[
          ["งวดหนี้", plan.debt],
          ["บิลประจำ", plan.bills],
          ["เงินสดหลังกัน", plan.available],
        ].map(([title, value]) => (
          <div
            key={title}
            className="rounded-lg bg-muted/50 p-3 last:col-span-2 sm:last:col-span-1"
          >
            <p className="text-xs text-muted-foreground">{title}</p>
            <strong className="break-words">{fmt(Number(value))}</strong>
          </div>
        ))}
      </div>
      {plan.firstShort && (
        <p
          role="status"
          className="text-sm rounded-lg p-3 bg-destructive/10 text-destructive"
        >
          เงินอาจไม่พอ{plan.firstShort < plan.today ? "สำหรับยอดค้างตั้งแต่" : "ตั้งแต่"}{" "}
          {date(plan.firstShort)} · ต้องเตรียมเพิ่มสูงสุด {fmt(plan.shortage)} ในรอบนี้
        </p>
      )}
      {compact ? (
        next && (
          <a
            href="/debts"
            className="block text-sm underline underline-offset-4"
          >
            {next.days < 0 ? "ค้างชำระ" : "งวดถัดไป"} · {next.name} ·{" "}
            {date(next.date)} {next.amount ? fmt(next.amount) : ""}
          </a>
        )
      ) : (
        <>
          <h3 className="font-medium text-sm">
            ปฏิทินชำระหนี้และบิล · ยอดค้างและ 31 วันข้างหน้า
          </h3>
          <div className="divide-y max-h-80 overflow-y-auto">
            {plan.events.map((e, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-2 py-3 text-sm"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{e.name}</div>
                  <span className="text-xs text-muted-foreground">
                    {date(e.date)} ·{" "}
                    {e.kind === "bill"
                      ? "บิลประจำ"
                      : e.kind === "debt"
                        ? "งวดบังคับ"
                        : "หนี้แบบเดิม"}
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <div className="tabular-nums">
                    {e.amount ? fmt(e.amount) : "ไม่ระบุยอดงวด"}
                  </div>
                  {e.shortfall !== undefined && (
                    <div
                      className={
                        e.shortfall > 0
                          ? "text-xs text-destructive"
                          : "text-xs text-emerald-600"
                      }
                    >
                      {e.shortfall > 0
                        ? "ขาด " + fmt(e.shortfall)
                        : "เงินพอตามแผน"}
                    </div>
                  )}
                  <span
                    className={
                      e.days <= 0
                        ? "text-xs text-destructive"
                        : "text-xs text-muted-foreground"
                    }
                  >
                    {e.days < 0
                      ? "ค้าง " + -e.days + " วัน"
                      : e.days === 0
                        ? "ครบวันนี้"
                        : "อีก " + e.days + " วัน"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      <p className="text-xs text-muted-foreground">
        กันเฉพาะงวดที่ระบุยอดและบิลที่ยังไม่ตัด รวมยอดค้าง เงินสดไม่รวมรายรับล่วงหน้า
        การเตือนเงินขาดนับรายรับตามวันที่บันทึก และไม่รวมค่าใช้จ่ายที่ยังไม่ได้วางแผน
      </p>
    </section>
  );
}
