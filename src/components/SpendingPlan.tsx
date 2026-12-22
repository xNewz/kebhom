"use client";
import { useMemo, useState, useEffect } from "react";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { getBangkokDateParts } from "@/lib/bangkokDate";
import {
  dateKey,
  getCurrentCycleRange,
  cycleRange,
  getCurrentCycleMonthYear,
} from "@/lib/cycle";
import { outlook, spending } from "@/lib/money";
import { nextDue } from "@/lib/recurring";

export function SpendingPlan({
  balance,
  hidden,
}: {
  balance: number;
  hidden: boolean;
}) {
  const { transactions, subscriptions, userSettings, loading, ready } =
    useFinanceData();
  const [todayKey, setTodayKey] = useState(() =>
    Math.floor((Date.now() + 7 * 3600000) / 86400000),
  );
  useEffect(() => {
    const timer = window.setInterval(
      () => setTodayKey(Math.floor((Date.now() + 7 * 3600000) / 86400000)),
      60000,
    );
    return () => window.clearInterval(timer);
  }, []);
  const data = useMemo(() => {
    const { year, month, day } = getBangkokDateParts(todayKey * 86400000);
    const today = new Date(year, month, day);
    const payday = userSettings?.paydayDate || 1;
    const cycle = getCurrentCycleRange(year, month, day, payday);
    const current = getCurrentCycleMonthYear(today, payday);
    const history = [1, 2, 3].map((n) => ({
      ...cycleRange(current.year, current.month - n, payday),
      total: 0,
      seen: false,
    }));
    let spent = 0,
      bills = 0;
    for (const tx of transactions) {
      const point = getBangkokDateParts(tx.date);
      const date = new Date(point.year, point.month, point.day);
      if (date >= cycle.start && date <= cycle.end) spent += spending(tx);
      if (tx.subscriptionId || tx.note?.startsWith("รายจ่ายประจำ:")) continue;
      const past = history.find((h) => date >= h.start && date <= h.end);
      if (past && tx.type === "expense" && spending(tx) > 0) {
        past.total += tx.amount;
        past.seen = true;
      }
    }
    for (const sub of subscriptions) {
      if (!sub.isActive) continue;
      let due = sub.nextBillingDate;
      const anchor = sub.billingDay || Number(due.slice(-2));
      for (let i = 0; i < 48 && due <= dateKey(cycle.end); i++) {
        bills += sub.amount;
        due = nextDue(due, sub.cycle === "yearly", anchor);
      }
    }
    const samples = history.filter((h) => h.seen).map((h) => h.total);
    const days = Math.max(1, Math.round((+cycle.end - +today) / 86400000));
    const plan = outlook(
      balance,
      userSettings?.monthlyBudget || 0,
      spent,
      bills,
      samples,
      days,
    );
    return { ...plan, bills, days, count: samples.length, end: cycle.end };
  }, [transactions, subscriptions, userSettings, balance, todayKey]);
  if (loading || !ready.subscriptions || hidden) return null;
  const fmt = (v: number) =>
    "฿" + v.toLocaleString("th-TH", { maximumFractionDigits: 2 });
  return (
    <details className="rounded-xl border bg-card px-4 py-3 text-sm">
      <summary className="cursor-pointer font-medium">
        แผนถึง{" "}
        {data.end.toLocaleDateString("th-TH", {
          day: "numeric",
          month: "short",
        })}{" "}
        · ใช้ได้หลังกันบิล {fmt(data.available)}
      </summary>
      <div className="grid gap-4 sm:grid-cols-3 mt-4">
        {[
          ["บิลที่ยังไม่ตัด", fmt(data.bills)],
          ["คาดว่าเหลือปลายรอบ", data.count ? fmt(data.projected) : "รอประวัติ"],
          [
            "คะแนนสภาพคล่อง",
            data.score === null ? "รอข้อมูลงบและรายจ่าย" : data.score + "/100",
          ],
        ].map(([title, value]) => (
          <div key={title}>
            <div className="text-muted-foreground">{title}</div>
            <strong className="text-lg tabular-nums">{value}</strong>
          </div>
        ))}
      </div>
      <div className="mt-3 space-y-1 text-xs text-muted-foreground leading-relaxed">
        {data.average !== null && (
          <p>
            งบตั้งต้นจาก {data.count} รอบก่อนที่มีข้อมูล {fmt(data.average)} ต่อรอบ
            บวกบิลที่ต้องจ่าย
          </p>
        )}
        <p>
          กันเฉพาะรายจ่ายประจำที่เปิดใช้ ยอดใช้ได้จำกัดตามงบเมื่อกำหนดไว้
          คาดการณ์จากค่าใช้จ่ายเฉลี่ยต่อวันอีก {data.days} วัน ไม่รวมรายรับในอนาคต
        </p>
        <p>
          คะแนนประมาณการแบ่งครึ่งระหว่างเงินที่เหลือหลังกันบิลเทียบกับค่าใช้จ่ายเฉลี่ย
          และสัดส่วนงบที่เหลือ
        </p>
      </div>
    </details>
  );
}
