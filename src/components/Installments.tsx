import { HelpTip } from "@/components/HelpTip";
import { dateKey, getCurrentCycleRange } from "@/lib/cycle";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { nextMonth, type Draft, type allocate } from "@/lib/installments";

const baht = (n: number) =>
  "฿" +
  n.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const label = (date: string) =>
  new Date(date + "T12:00:00+07:00").toLocaleDateString("th-TH-u-ca-gregory", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  });

export function ScheduleEditor({
  rows,
  change,
  total,
  paid,
}: {
  rows: Draft[];
  change: (rows: Draft[]) => void;
  total?: number;
  paid: number;
}) {
  function patch(index: number, value: Partial<Draft>) {
    change(rows.map((r, i) => (i === index ? { ...r, ...value } : r)));
  }
  function append(count: number) {
    const last = rows[rows.length - 1];
    const anchor = rows[0].date;
    const regular = nextMonth(anchor, rows.length - 1) === last.date;
    change([
      ...rows,
      ...Array.from({ length: count }, (_, i) => ({
        date: regular
          ? nextMonth(anchor, rows.length + i)
          : nextMonth(last.date, i + 1),
        amount: last.amount,
      })),
    ]);
  }
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        กรอกยอดที่เจ้าหนี้เรียกเก็บรวมดอกเบี้ย เรียงจากงวดแรกถึงงวดสุดท้าย
        ระบบจะคัดลอกยอดล่าสุดเมื่อเพิ่มเดือน
      </p>
      {paid > 0 && (
        <p className="text-sm">
          รวมงวดที่จ่ายผ่านระบบแล้วด้วย ระบบจะหัก {baht(paid)} จากงวดแรกตามลำดับ
        </p>
      )}
      <div className="flex justify-between text-xs font-medium">
        <span>
          วันครบกำหนด{" "}
          <HelpTip
            title="วันครบกำหนดรายงวด"
            content="กรอกวันที่ตามใบแจ้งหนี้จากเก่าไปใหม่ ห้ามซ้ำกัน ปุ่มเพิ่มเดือนจะสร้างวันถัดไปให้ และแก้วันที่แต่ละงวดได้"
          />
        </span>
        <span className="pr-10">
          ยอดต่องวด (บาท){" "}
          <HelpTip
            title="ยอดต่องวด"
            content="ใส่ยอดที่ต้องจ่ายรวมดอกเบี้ยแต่ละงวด ปุ่มเพิ่มเดือนคัดลอกยอดล่าสุดให้ ตรวจยอดงวดสุดท้ายก่อนบันทึก"
          />
        </span>
      </div>
      {rows.map((row, i) => (
        <div
          key={i}
          className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_28px] items-center gap-1"
        >
          <DatePicker
            className="min-w-0 px-2 text-xs sm:text-sm h-9"
            ariaLabel={"วันครบกำหนดงวด " + (i + 1)}
            value={row.date}
            onChange={(v) => patch(i, { date: v })}
          />
          <Input
            type="number"
            className="min-w-0 px-1 text-right"
            required
            min="0.01"
            step="0.01"
            inputMode="decimal"
            aria-label={"ยอดงวด " + (i + 1)}
            placeholder="0.00"
            value={row.amount}
            onChange={(e) => patch(i, { amount: e.target.value })}
          />
          <Button
            type="button"
            variant="ghost"
            className="p-0"
            aria-label={"ลบงวด " + (i + 1)}
            disabled={rows.length === 1}
            onClick={() => change(rows.filter((_, j) => j !== i))}
          >
            ×
          </Button>
        </div>
      ))}
      <div className="flex gap-2">
        {[1, 6].map((n) => (
          <Button
            key={n}
            variant="outline"
            size="sm"
            type="button"
            onClick={() => append(n)}
          >
            + {n} เดือน
          </Button>
        ))}
      </div>
      <p className="rounded-lg bg-muted p-3 text-sm" aria-live="polite">
        {total === undefined
          ? "กรอกวันเรียงกันไม่ซ้ำและยอดมากกว่า 0 ให้ครบทุกงวด"
          : total < paid
            ? "ยอดรวมต่ำกว่ายอดที่จ่ายไปแล้ว"
            : rows.length +
              " งวด · รวม " +
              baht(total) +
              " · คงเหลือ " +
              baht(total - paid)}
      </p>
    </div>
  );
}

type Plan = ReturnType<typeof allocate>;
export function ScheduleList({ plan }: { plan: Plan }) {
  const next = plan.find((r) => r.due > 0);
  return (
    <details className="rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer font-medium">
        {next
          ? "งวดถัดไป " + label(next.date) + " · " + baht(next.due)
          : "ชำระครบแล้ว"}{" "}
        · ดู {plan.length} งวด
      </summary>
      <div className="mt-2 divide-y">
        {plan.map((r) => (
          <div
            className="flex flex-wrap justify-between gap-1 py-2"
            key={r.date}
          >
            <span>{label(r.date)}</span>
            <span className="tabular-nums">
              {r.due === 0
                ? "จ่ายแล้ว "
                : r.due < r.amount
                  ? "เหลือ " + baht(r.due) + " จาก "
                  : ""}
              {baht(r.amount)}
            </span>
          </div>
        ))}
      </div>
    </details>
  );
}

export function RequiredPlan({
  debts,
  payday,
  today,
}: {
  payday: number;
  today: string;
  debts: { id: string; name: string; plan: Plan }[];
}) {
  const rows = debts
    .flatMap((d) =>
      d.plan
        .filter((r) => r.due > 0)
        .map((r) => ({ ...r, id: d.id, name: d.name })),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!rows.length) return null;
  const months = new Map<string, typeof rows>();
  for (const r of rows) {
    const [year, month, day] = (r.date < today ? today : r.date)
      .split("-")
      .map(Number);
    const key = dateKey(
      getCurrentCycleRange(year, month - 1, day, payday).start,
    );
    if (!months.has(key)) months.set(key, []);
    months.get(key)!.push(r);
  }
  return (
    <section
      data-tour="debts-required"
      className="rounded-xl border bg-card p-4 space-y-3"
    >
      <h2 className="font-semibold">
        แผนชำระหนี้ตามงวดบังคับ{" "}
        <HelpTip
          title="แผนชำระหนี้ตามงวดบังคับ"
          content="แตะวันที่เงินออกเพื่อดูหนี้ทุกก้อนที่ต้องจ่ายจากเงินเดือนรอบนั้น ยอดนี้ไม่รวมบิลประจำ เมื่อชำระแล้วจะตัดงวดเก่าที่สุดก่อน"
        />
      </h2>
      <p className="text-sm text-muted-foreground">
        กันเงินตามยอดที่เหลือแต่ละรอบเงินเดือนก่อนจัดงบโปะหนี้อื่น · งวดสุดท้าย{" "}
        {label(rows[rows.length - 1].date)}
      </p>
      <div className="divide-y max-h-96 overflow-auto">
        {Array.from(months, ([month, list], i) => (
          <details key={month} open={i === 0} className="py-3 text-sm">
            <summary className="cursor-pointer font-medium">
              <span className="float-right tabular-nums">
                {baht(
                  list.reduce((s, r) => s + Math.round(r.due * 100), 0) / 100,
                )}
              </span>
              เงินเดือน {label(month)}{" "}
              {list[0].date < today && (
                <span className="text-destructive">มีงวดค้าง</span>
              )}
            </summary>
            {list.map((r) => (
              <div
                key={r.id + r.date}
                className="flex justify-between gap-2 pt-3 text-muted-foreground"
              >
                <span>
                  {label(r.date)} · {r.name}
                </span>
                <span>{baht(r.due)}</span>
              </div>
            ))}
          </details>
        ))}
      </div>
    </section>
  );
}
