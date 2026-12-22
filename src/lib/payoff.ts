import type { Debt, Transaction } from "@/types";

// Scheduled totals already include the lender's charges. Ordinary debt
// balances are principal, so only reduce them by the principal paid.
export function credited(
  t: Pick<Transaction, "amount" | "debtInterest">,
  scheduled: boolean,
) {
  const interest = scheduled ? 0 : Math.max(0, t.debtInterest ?? 0);
  return (
    Math.max(0, Math.round(t.amount * 100) - Math.round(interest * 100)) / 100
  );
}
export function interestValue(raw: string, amount: number) {
  if (!raw.trim()) return null;
  const n = Number(raw);
  return /^(?:\d+|\d*\.\d{1,2})$/.test(raw) && n <= amount ? n : undefined;
}

export type Strategy = "avalanche" | "snowball";
export type PayoffDebt = Debt & {
  currentOutstanding: number;
  plan: { date: string; due: number }[];
};
const cents = (v: number) => Math.round(v * 100);

export function monthNumber(key: string) {
  return Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1;
}
export function monthKey(n: number) {
  return Math.floor(n / 12) + "-" + String((n % 12) + 1).padStart(2, "0");
}

// Flexible monthly budget is in addition to scheduled installments. Scheduled
// amounts already include charges, so no second interest calculation is applied.
export function simulatePayoff(
  debts: PayoffDebt[],
  budget: number,
  extra: number,
  strategy: Strategy,
  start: string,
) {
  const first = monthNumber(start);
  const items = debts
    .filter((d) => d.currentOutstanding > 0)
    .map((d) => {
      const fixed = d.plan.length > 0;
      const schedule = new Map<number, number>();
      for (const r of d.plan) {
        const m = Math.max(first, monthNumber(r.date));
        schedule.set(m, (schedule.get(m) ?? 0) + cents(r.due));
      }
      return {
        d,
        fixed,
        schedule,
        paid: 0,
        balance: cents(d.currentOutstanding),
        rate: fixed ? 0 : d.interestRate || 0,
        mode: d.prepayment ?? (fixed ? "locked" : "partial"),
        minimum: cents(d.minimumPayment || 0),
        fee: d.closingFeePercent || 0,
      };
    });
  const timeline: {
    month: string;
    remaining: number;
    scheduled: number;
    payment: number;
    saved: number;
    payments: { id: string; name: string; amount: number }[];
  }[] = [];
  const order: { id: string; name: string; month: string }[] = [];
  let interest = 0,
    fees = 0,
    carry = 0,
    baseCarry = 0;
  let problem = "";
  for (
    let m = first;
    m < first + 360 && items.some((i) => i.balance > 0);
    m++
  ) {
    const month = monthKey(m);
    const active = items.filter((i) => i.balance > 0);
    let normal = cents(budget),
      scheduled = 0,
      payment = 0;
    for (const i of active) {
      if (i.fixed) {
        const due = Math.min(i.balance, i.schedule.get(m) ?? 0);
        i.balance -= due;
        i.paid = due;
        scheduled += due;
        continue;
      }
      const cost = Math.round((i.balance * i.rate) / 1200);
      const required = Math.min(i.balance + cost, Math.max(cost, i.minimum));
      i.paid = required;
      normal -= required;
      interest += cost;
      payment += required;
      i.balance -= required - cost;
    }
    if (normal < 0) {
      problem =
        "งบปกติไม่พอขั้นต่ำและดอกเบี้ยใน " +
        month +
        " ขาด ฿" +
        (-normal / 100).toFixed(2);
      break;
    }
    normal += baseCarry;
    baseCarry = 0;
    const ranked = active
      .filter((i) => i.balance > 0 && i.mode !== "locked")
      .sort((a, b) =>
        strategy === "avalanche"
          ? b.rate - a.rate || a.balance - b.balance
          : a.balance - b.balance || b.rate - a.rate,
      );
    let surplus = cents(extra) + carry;
    carry = 0;

    for (const i of ranked) {
      // Base funds belong only to flexible debts. A full-only loan can
      // accumulate unused funds, without reducing its interest-bearing balance.
      const available = surplus + (i.fixed ? 0 : normal);
      if (!available) continue;
      const fee = Math.round((i.balance * i.fee) / 100);
      const close = available >= i.balance + fee;
      if (!close && (i.mode === "full" || available >= i.balance)) {
        carry += surplus;
        if (!i.fixed) baseCarry += normal;
        surplus = 0;
        if (!i.fixed) normal = 0;
        continue;
      }
      const principal = close ? i.balance : available;
      const used = principal + (close ? fee : 0);
      const base = i.fixed ? 0 : Math.min(normal, used);
      normal -= base;
      surplus -= used - base;
      i.balance -= principal;
      if (close) fees += fee;
      payment += used;
      i.paid += used;
    }
    for (const i of active)
      if (!i.balance) order.push({ id: i.d.id, name: i.d.name, month });
    timeline.push({
      month,
      remaining: active.reduce((s, i) => s + i.balance, 0) / 100,
      scheduled: scheduled / 100,
      payment: (scheduled + payment) / 100,
      saved: (carry + baseCarry) / 100,
      payments: active
        .filter((i) => i.paid)
        .map((i) => ({ id: i.d.id, name: i.d.name, amount: i.paid / 100 })),
    });
  }
  if (!problem && items.some((i) => i.balance > 0))
    problem = "ยังปิดหนี้ไม่ได้ภายใน 360 เดือน";
  return {
    timeline,
    order,
    problem,
    interest: interest / 100,
    fees: fees / 100,
    cost: (interest + fees) / 100,
    months: timeline.length,
    end: problem ? null : timeline.at(-1)?.month,
  };
}

// Reconstruct month-end balances using the same opening balance and recorded
// debt payments as the debt cards. No simulated interest in the actual series.
export function actualHistory(
  debts: Debt[],
  txs: Transaction[],
  today: string,
  from: string,
  toKey: (date: number | string) => string,
) {
  const fixed = new Set(
    debts.filter((d) => d.installments?.length).map((d) => d.id),
  );
  const payments = new Map<string, Map<string, number>>();
  for (const t of txs) {
    if (!t.debtId || t.type !== "expense") continue;
    const month = toKey(t.date).slice(0, 7);
    const map = payments.get(t.debtId) ?? new Map<string, number>();
    map.set(
      month,
      (map.get(month) ?? 0) + cents(credited(t, fixed.has(t.debtId))),
    );
    payments.set(t.debtId, map);
  }
  const sums = new Map<string, number>();
  const last = monthNumber(today);
  const first = Math.max(monthNumber(from), last - 359);
  for (const d of debts) {
    const map = payments.get(d.id);
    let opened = toKey(d.createdAt).slice(0, 7);
    let paid = 0;
    for (const [month, amount] of Array.from(
      map ?? new Map<string, number>(),
    )) {
      if (month < opened) opened = month;
      if (month < monthKey(first)) paid += amount;
    }
    for (let m = first; m <= last; m++) {
      const key = monthKey(m);
      if (key < opened) continue;
      paid += map?.get(key) ?? 0;
      sums.set(
        key,
        (sums.get(key) ?? 0) + Math.max(0, cents(d.remainingAmount) - paid),
      );
    }
  }
  return Array.from(sums, ([month, amount]) => ({
    month,
    actual: amount / 100,
  })).sort((a, b) => a.month.localeCompare(b.month));
}
