"use client";

import { HelpTip } from "@/components/HelpTip";
import { useMemo, useState } from "react";
import { doc, setDoc } from "firebase/firestore";
import { toast } from "sonner";
import { Calculator } from "lucide-react";
import {
  LineChart,
  Line,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { db } from "@/lib/firebase";
import { parseBangkokDate } from "@/lib/bangkokDate";
import {
  actualHistory,
  monthNumber,
  monthKey,
  simulatePayoff,
  type PayoffDebt,
  type Strategy,
} from "@/lib/payoff";

const baht = (v: number) =>
  "฿" +
  v.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const bkk = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok" });
function key(value: string | number) {
  const date = parseBangkokDate(value);
  return Number.isFinite(+date) ? bkk.format(date) : "";
}
const month = (value: string) =>
  new Date(value + "-01").toLocaleDateString("th-TH", {
    month: "short",
    year: "2-digit",
    timeZone: "Asia/Bangkok",
  });
const methods = { avalanche: "ดอกเบี้ยสูงก่อน", snowball: "ยอดน้อยก่อน" };
const valid = (s: string) => /^\d{1,12}(?:\.\d{1,2})?$/.test(s);
type Point = {
  month: string;
  actual?: number;
  original?: number;
  baseline?: number;
  projected?: number;
};

export function DebtPayoffPlanner({
  debts,
  today,
}: {
  debts: PayoffDebt[];
  today: string;
}) {
  const { user } = useAuth();
  const { transactions, userSettings } = useFinanceData();
  const saved = userSettings?.payoffBaseline;
  const flexible = debts.filter(
    (d) => !d.plan.length && d.currentOutstanding > 0,
  );
  const canPay = debts.some(
    (d) =>
      d.currentOutstanding > 0 &&
      (d.prepayment ?? (d.plan.length ? "locked" : "partial")) !== "locked",
  );
  const minimum = flexible.reduce(
    (n, d) =>
      n +
      Math.min(
        d.currentOutstanding +
          (d.currentOutstanding * (d.interestRate || 0)) / 1200,
        Math.max(
          d.minimumPayment || 0,
          (d.currentOutstanding * (d.interestRate || 0)) / 1200,
        ),
      ),
    0,
  );
  const suggested =
    Math.ceil(
      Math.max(
        minimum * 1.2,
        flexible.reduce((n, d) => n + d.currentOutstanding, 0) / 24,
        1000,
      ) / 500,
    ) * 500;
  const [input, setInput] = useState<string | null>(null);
  const [extra, setExtra] = useState("1000");
  const [strategy, setStrategy] = useState<Strategy>("avalanche");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const normal = flexible.length ? (input ?? String(suggested)) : "0";
  const addition = canPay ? extra : "0";
  const validInput = valid(normal) && valid(addition);
  const start = today.slice(0, 7);
  const cases = useMemo(() => {
    const amounts = canPay
      ? Array.from(
          new Set([0, 500, 1000, 2000, valid(addition) ? Number(addition) : 0]),
        ).sort((a, b) => a - b)
      : [0];
    return amounts.map((amount) => ({
      amount,
      ...simulatePayoff(
        debts,
        valid(normal) ? Number(normal) : 0,
        amount,
        strategy,
        start,
      ),
    }));
  }, [debts, normal, addition, strategy, start, canPay]);
  const base = cases[0];
  const chosen = cases.find((c) => c.amount === Number(addition)) ?? base;
  const other = useMemo(
    () =>
      simulatePayoff(
        debts,
        valid(normal) ? Number(normal) : 0,
        chosen.amount,
        strategy === "avalanche" ? "snowball" : "avalanche",
        start,
      ),
    [debts, normal, chosen.amount, strategy, start],
  );
  const chart = useMemo(() => {
    const points = new Map<string, Point>();
    const point = (m: string) => {
      if (!points.has(m)) points.set(m, { month: m });
      return points.get(m)!;
    };
    const from = monthKey(
      Math.min(
        monthNumber(start) - 11,
        monthNumber(saved?.[0]?.month ?? start),
      ),
    );
    for (const r of actualHistory(debts, transactions, today, from, key))
      point(r.month).actual = r.actual;
    for (const r of saved ?? []) point(r.month).original = r.remaining;
    if (validInput) {
      for (const r of base.timeline) point(r.month).baseline = r.remaining;
      for (const r of chosen.timeline) point(r.month).projected = r.remaining;
      if (chosen.end && base.end && chosen.end < base.end) {
        for (const r of base.timeline)
          if (r.month > chosen.end) point(r.month).projected = 0;
      }
    }
    return Array.from(points.values()).sort((a, b) =>
      a.month.localeCompare(b.month),
    );
  }, [debts, transactions, today, start, saved, base, chosen, validInput]);
  const tracked = chart
    .filter(
      (p) =>
        p.actual !== undefined && p.original !== undefined && p.month < start,
    )
    .at(-1);
  const gap = tracked
    ? Math.round((tracked.actual! - tracked.original!) * 100) / 100
    : 0;
  const active = debts.some((d) => d.currentOutstanding > 0);
  async function save() {
    if (!user || saving || chosen.problem || !validInput || !active) return;
    if (saved?.length && !confirm) {
      setConfirm(true);
      return;
    }
    setSaving(true);
    try {
      await setDoc(
        doc(db, "settings", user.uid),
        {
          payoffBaseline: chosen.timeline.map(({ month, remaining }) => ({
            month,
            remaining,
          })),
        },
        { merge: true },
      );
      toast.success("บันทึกเป้าหมายยอดคงเหลือรายเดือนแล้ว");
      setConfirm(false);
    } catch {
      toast.error("บันทึกแผนไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Card className="space-y-5 p-4 sm:p-5 shadow-none min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <Calculator className="size-4 text-primary" />
          จำลองแผนปลดหนี้{" "}
          <HelpTip
            title="จำลองแผนปลดหนี้"
            content="เลือกดอกเบี้ยสูงก่อนเพื่อเน้นลดต้นทุน หรือยอดน้อยก่อนเพื่อทยอยปิดก้อนเล็ก ระบบกันขั้นต่ำและดอกเบี้ยก่อนจัดเงินเพิ่ม ตัวเลขจำลองไม่เปลี่ยนประวัติชำระจริง"
          />
        </h2>
        {active && canPay && (
          <div className="flex gap-1 rounded-lg bg-muted p-1">
            {(["avalanche", "snowball"] as const).map((k) => (
              <Button
                key={k}
                variant={strategy === k ? "default" : "ghost"}
                size="sm"
                className="text-xs"
                aria-pressed={strategy === k}
                onClick={() => setStrategy(k)}
              >
                {methods[k]}
              </Button>
            ))}
          </div>
        )}
      </div>
      {active && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {!!flexible.length && (
              <div className="text-sm space-y-1">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="plan-normal">
                    งบปกติสำหรับหนี้แบบเดิมต่อเดือน (บาท)
                  </label>
                  <HelpTip
                    title="งบปกติสำหรับหนี้แบบเดิมต่อเดือน (บาท)"
                    content="เงินที่จัดไว้จ่ายหนี้แบบเดิมหลังกันงวดบังคับแล้ว เช่น มีงบรวม 5,000 บาท กันงวดบังคับ 2,000 บาท ให้กรอก 3,000 บาท"
                  />
                </div>
                <Input
                  id="plan-normal"
                  type="number"
                  step="0.01"
                  min="0"
                  value={normal}
                  onChange={(e) => setInput(e.target.value)}
                  className="mt-1"
                />
              </div>
            )}
            {canPay ? (
              <div className="text-sm space-y-1">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="plan-extra">โปะเพิ่มต่อเดือน (บาท)</label>
                  <HelpTip
                    title="โปะเพิ่มต่อเดือน (บาท)"
                    content="เงินเพิ่มจากงบปกติในแต่ละเดือน ระบบจะใช้เฉพาะกับก้อนที่อนุญาตให้โปะ กรอก 0 เพื่อดูแผนเดิม"
                  />
                </div>
                <Input
                  id="plan-extra"
                  type="number"
                  step="0.01"
                  min="0"
                  value={addition}
                  onChange={(e) => setExtra(e.target.value)}
                  className="mt-1"
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                หนี้ที่เหลือจ่ายตามงวดเท่านั้น หากสัญญาอนุญาตให้โปะได้ ให้แก้ไขเงื่อนไขในหนี้ก้อนนั้น
              </p>
            )}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            เริ่มจำลองเดือนนี้ด้วยยอดคงเหลือปัจจุบัน กรอกงบที่ยังจ่ายได้หลังกันงวดบังคับ
            งวดบังคับจะบวกแยกตามเดือน ส่วนยอดค้างรวมในเดือนแรก
          </p>
          {!validInput ? (
            <p role="alert" className="text-sm text-destructive">
              กรอกยอดตั้งแต่ 0 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง
            </p>
          ) : (
            <>
              {canPay && (
                <>
                  <div className="flex items-center gap-1.5 text-sm font-medium">
                    เปรียบเทียบยอดโปะ{" "}
                    <HelpTip
                      title="เปรียบเทียบยอดโปะ"
                      content="แตะหนึ่งแถวเพื่อทดลองยอดนั้น ประหยัดสุทธิคือดอกเบี้ยและค่าปรับที่ลดลงเทียบกับไม่โปะ ถ้าเป็นลบแปลว่าต้นทุนสูงขึ้น ขีดแสดงว่าไม่มีผลเปรียบเทียบ"
                    />
                  </div>
                  <div className="rounded-xl border overflow-hidden text-xs sm:text-sm tabular-nums">
                    <div className="grid grid-cols-3 bg-muted p-3 font-medium">
                      <span>โปะต่อเดือน</span>
                      <span className="text-center">ปิดหนี้</span>
                      <span className="text-right">ประหยัดสุทธิ</span>
                    </div>
                    {cases.map((c) => (
                      <button
                        type="button"
                        aria-pressed={chosen === c}
                        key={c.amount}
                        onClick={() => setExtra(String(c.amount))}
                        className={
                          "grid grid-cols-3 w-full items-center text-left border-t p-3 " +
                          (chosen === c
                            ? "bg-primary/10 font-semibold"
                            : "hover:bg-muted/60")
                        }
                      >
                        <span>{c.amount ? "+" + baht(c.amount) : "ไม่โปะ"}</span>
                        <span className="text-center">
                          {c.end ? month(c.end) : "—"}
                        </span>
                        <span className="text-right">
                          {base.problem || c.problem || !c.amount
                            ? "—"
                            : baht(base.cost - c.cost)}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}
              {chosen.problem ? (
                <p role="alert" className="text-sm text-destructive">
                  {chosen.problem}
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    {[
                      ["คาดว่าปิดหนี้", month(chosen.end!)],
                      [
                        "เร็วขึ้น",
                        base.problem
                          ? "—"
                          : base.months - chosen.months + " เดือน",
                      ],
                      [
                        "ดอกเบี้ยหนี้แบบเดิม",
                        flexible.length ? baht(chosen.interest) : "—",
                      ],
                      ["ค่าปรับปิดยอด", baht(chosen.fees)],
                    ].map(([name, value]) => (
                      <div key={name} className="rounded-lg bg-muted/60 p-3">
                        <div className="text-muted-foreground">{name}</div>
                        <strong className="block text-base break-words mt-1">
                          {value}
                        </strong>
                      </div>
                    ))}
                  </div>
                  {canPay && !other.problem && (
                    <p className="text-xs text-muted-foreground">
                      เทียบที่ยอดโปะเท่ากัน · {methods[strategy]} {chosen.months}{" "}
                      เดือน ต้นทุน {baht(chosen.cost)} ·{" "}
                      {
                        methods[
                          strategy === "avalanche" ? "snowball" : "avalanche"
                        ]
                      }{" "}
                      {other.months} เดือน ต้นทุน {baht(other.cost)}
                    </p>
                  )}
                  <details className="rounded-lg border p-3 text-sm">
                    <summary className="cursor-pointer">
                      แผนจ่ายรายเดือน · {chosen.months} เดือน
                    </summary>
                    <div className="divide-y max-h-72 overflow-auto">
                      {chosen.timeline.map((r) => (
                        <div key={r.month} className="py-2">
                          <div className="flex justify-between">
                            <strong>{month(r.month)}</strong>
                            <strong>{baht(r.payment)}</strong>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            งวดบังคับ {baht(r.scheduled)} · คงเหลือ{" "}
                            {baht(r.remaining)}
                            {r.saved > 0 && " · สะสมรอปิดยอด " + baht(r.saved)}
                          </div>
                          {r.payments.map((d) => (
                            <div
                              key={d.id}
                              className="flex justify-between gap-2 pt-1 text-xs"
                            >
                              <span className="truncate">{d.name}</span>
                              <span>{baht(d.amount)}</span>
                            </div>
                          ))}
                          {chosen.order
                            .filter((d) => d.month === r.month)
                            .map((d) => (
                              <p
                                className="text-xs text-emerald-600"
                                key={d.id}
                              >
                                ปิด {d.name}
                              </p>
                            ))}
                        </div>
                      ))}
                    </div>
                  </details>
                </>
              )}
            </>
          )}
          <details className="text-xs text-muted-foreground leading-relaxed">
            <summary className="cursor-pointer">วิธีคำนวณและข้อจำกัด</summary>
            คิดดอกเบี้ยหนี้แบบเดิมจากยอดคงเหลือ × อัตราต่อปี ÷ 12 กันขั้นต่ำหรือดอกเบี้ยที่สูงกว่าก่อน
            หนี้รายงวดใช้ยอดตามสัญญาโดยไม่สมมติส่วนลดดอกเบี้ย
            การปิดเต็มยอดสะสมเงินไว้จนพอรวมค่าปรับ
            ประหยัดสุทธิเทียบดอกเบี้ยและค่าปรับกับกรณีไม่โปะ ผลจำลองไม่เปลี่ยนยอดเรียกเก็บจริง
          </details>
        </>
      )}
      <div className="border-t pt-4 space-y-3">
        <div className="flex flex-wrap gap-2 justify-between items-center">
          <h3 className="font-semibold">
            เส้นทางปลดหนี้{" "}
            <HelpTip
              title="เส้นทางปลดหนี้"
              content="เส้นยอดจริงมาจากรายการที่ผูกกับหนี้ เทียบกับยอดปลายเดือนที่จำลองไว้ กดบันทึกแผนไว้เทียบเพื่อเก็บเป้าหมายเดิม แม้ภายหลังจะปรับยอดโปะ"
            />
          </h3>
          {active && (
            <div className="flex gap-2">
              {confirm && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirm(false)}
                >
                  ยกเลิก
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={saving || !validInput || !!chosen.problem}
                onClick={save}
              >
                {confirm
                  ? "ยืนยันแทนแผนเดิม"
                  : saved?.length
                    ? "บันทึกแผนใหม่"
                    : "บันทึกแผนไว้เทียบ"}
              </Button>
            </div>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          ยอดคงเหลือปลายเดือนจากธุรกรรมที่ผูกกับหนี้ โดยเดือนนี้แสดงยอดจริงล่าสุดเทียบเป้าสิ้นเดือน
        </p>
        {tracked && (
          <p className="text-sm">
            {month(tracked.month)} ·{" "}
            {gap === 0
              ? "ตรงตามแผน"
              : (gap < 0 ? "หนี้ต่ำกว่าเป้า " : "หนี้สูงกว่าเป้า ") + baht(Math.abs(gap))}
          </p>
        )}
        <div className="h-72 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chart} margin={{ left: 0, right: 14, top: 10 }}>
              <CartesianGrid
                vertical={false}
                strokeDasharray="3 4"
                opacity={0.35}
              />
              <XAxis
                dataKey="month"
                tickFormatter={month}
                minTickGap={28}
                fontSize={11}
                tickLine={false}
              />
              <YAxis
                width={55}
                domain={[0, "auto"]}
                tickFormatter={(v) =>
                  Number(v).toLocaleString("en", { notation: "compact" })
                }
                fontSize={11}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                labelFormatter={(v) => month(String(v))}
                formatter={(v) => baht(Number(v))}
                contentStyle={{
                  background: "hsl(var(--card))",
                  borderRadius: 12,
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {active && validInput && chosen.amount > 0 && (
                <Line
                  dataKey="baseline"
                  name="ไม่โปะ"
                  stroke="#94a3b8"
                  dot={false}
                  strokeDasharray="5 5"
                  isAnimationActive={false}
                />
              )}
              {active && validInput && (
                <Line
                  dataKey="projected"
                  name="แผนจำลอง"
                  stroke="#10b981"
                  strokeWidth={3}
                  dot={chosen.months <= 12}
                  connectNulls
                  isAnimationActive={false}
                />
              )}
              {!!saved?.length && (
                <Line
                  dataKey="original"
                  name="แผนที่บันทึก"
                  stroke="#e69b25"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={saved.length === 1}
                  isAnimationActive={false}
                />
              )}
              <Line
                dataKey="actual"
                name="ยอดจริง"
                stroke="#4285f4"
                strokeWidth={3}
                dot={{ r: 3 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </Card>
  );
}
