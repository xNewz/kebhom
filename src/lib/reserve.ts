import { credited } from "@/lib/payoff";
import type { Debt, Subscription, Transaction } from "@/types";
import { allocate } from "@/lib/installments";
import {
  billDates,
  billingDate,
  dateKey,
  getCurrentCycleMonthYear,
  cycleRange,
} from "@/lib/cycle";
import { getBangkokDateParts } from "@/lib/bangkokDate";

type Payment = Pick<
  Transaction,
  "type" | "amount" | "debtId" | "debtInterest" | "date" | "subscriptionId"
>;
type Event = {
  date: string;
  name: string;
  kind: "debt" | "bill" | "reminder";
  amount: number;
  days: number;
  shortfall?: number;
  subscriptionId?: string;
  debtId?: string;
};
const cents = (n: number) => Math.round(n * 100);
const key = (value: number | string) => {
  const { year, month, day } = getBangkokDateParts(value);
  return dateKey(new Date(year, month, day));
};

export function reservePlan(
  debts: Debt[],
  subscriptions: Subscription[],
  transactions: Payment[],
  balance: number,
  payday = 1,
  now = Date.now(),
) {
  const { year, month, day } = getBangkokDateParts(now);
  const today = key(now);
  const label = getCurrentCycleMonthYear(new Date(year, month, day), payday);
  const current = cycleRange(label.year, label.month, payday);
  const next = cycleRange(label.year, label.month + 1, payday);
  const start = dateKey(current.start);
  const end = dateKey(current.end);
  const horizon = dateKey(next.end);
  let nextDebt = 0,
    nextBills = 0;
  const mandatory = new Set(
    debts.filter((d) => d.installments?.length).map((d) => d.id),
  );
  let fixedToday = 0;
  const paid = new Map<string, number>();
  const events: Event[] = [];
  const income = new Map<string, number>();
  let cash = cents(balance);
  for (const t of transactions) {
    if (
      t.type === "expense" &&
      (t.subscriptionId || mandatory.has(t.debtId ?? "")) &&
      key(t.date) === today
    )
      fixedToday += cents(t.amount);
    if (t.type === "expense" && t.debtId)
      paid.set(
        t.debtId,
        (paid.get(t.debtId) ?? 0) + cents(credited(t, mandatory.has(t.debtId))),
      );
    // Ledger balance already includes dated entries. Don't spend future income early.
    if (t.type === "income") {
      const on = key(t.date);
      if (on > today && on <= "9999-12-31") {
        cash -= cents(t.amount);
        income.set(on, (income.get(on) ?? 0) + cents(t.amount));
      }
    }
  }
  function add(
    date: string,
    name: string,
    kind: Event["kind"],
    amount: number,
    subscriptionId?: string,
    debtId?: string,
  ) {
    const days = (Date.parse(date) - Date.parse(today)) / 86400000;
    if (Number.isFinite(days) && date <= horizon)
      events.push({ date, name, kind, amount, days, subscriptionId, debtId });
  }
  for (const d of debts) {
    const credit = paid.get(d.id) ?? 0;
    if (d.installments?.length) {
      let firstPayable = true;
      for (const r of allocate(d.installments, credit / 100)) {
        if (r.due > 0) {
          add(r.date, d.name, "debt", r.due, undefined, firstPayable ? d.id : undefined);
          firstPayable = false;
        }
      }
    } else if (d.dueDate && cents(d.remainingAmount) > credit) {
      // Legacy balances aren't contractual monthly amounts.
      let firstReminder = true;
      for (let i = 0; i <= 2; i++) {
        const due = dateKey(billingDate(year, month + i, d.dueDate));
        if (due >= today) {
          add(due, d.name, "reminder", 0, undefined, firstReminder ? d.id : undefined);
          firstReminder = false;
        }
      }
    }
  }
  for (const s of subscriptions) {
    if (!s.isActive) continue;
    for (const on of billDates(s, horizon))
      add(
        on,
        s.name,
        "bill",
        s.amount,
        on === s.nextBillingDate ? s.id : undefined,
      );
  }
  events.sort((a, b) => a.date.localeCompare(b.date));
  const liquid = cash / 100;
  let debt = 0,
    bills = 0,
    firstShort = "",
    shortage = 0;
  const deposits = Array.from(income).sort(([a], [b]) => a.localeCompare(b));
  let index = 0;
  for (const e of events) {
    if (e.kind === "reminder") continue;
    // Preview the full upcoming salary cycle without reducing current cash.
    if (e.date > end) {
      if (e.kind === "debt") nextDebt += cents(e.amount);
      else nextBills += cents(e.amount);
      continue;
    }
    while (index < deposits.length && deposits[index][0] <= e.date)
      cash += deposits[index++][1];
    if (e.kind === "debt") debt += cents(e.amount);
    else bills += cents(e.amount);
    cash -= cents(e.amount);
    e.shortfall = Math.max(0, -cash) / 100;
    if (cash < 0) {
      firstShort ||= e.date;
      shortage = Math.max(shortage, -cash);
    }
  }
  return {
    today,
    payday,
    start,
    end,
    nextCycle: {
      start: dateKey(next.start),
      end: horizon,
      debt: nextDebt / 100,
      bills: nextBills / 100,
      reserved: (nextDebt + nextBills) / 100,
    },
    events,
    liquid,
    fixedToday: fixedToday / 100,
    debt: debt / 100,
    bills: bills / 100,
    reserved: (debt + bills) / 100,
    firstShort,
    shortage: shortage / 100,
    available: Math.max(0, cents(liquid) - debt - bills) / 100,
  };
}

export type ReservePlan = ReturnType<typeof reservePlan>;
export function debtAlerts(plan: ReservePlan, includeShortfall = true) {
  const alerts: {
    level: "danger" | "warning";
    title: string;
    detail: string;
  }[] = [];
  const fmt = (n: number) =>
    n.toLocaleString("th-TH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  if (includeShortfall && plan.firstShort)
    alerts.push({
      level: "danger",
      title: "เงินอาจไม่พอจ่ายตั้งแต่ " + plan.firstShort,
      detail: "ควรเตรียมเพิ่ม ฿" + fmt(plan.shortage) + " ภายในรอบนี้",
    });
  // Group by deadline to fit all four reminder windows in LINE's daily summary.
  for (const days of [0, 1, 3, 7]) {
    const group = plan.events.filter(
      (e) => e.kind !== "bill" && e.days === days,
    );
    if (!group.length) continue;
    const total = group.reduce((n, e) => n + cents(e.amount), 0) / 100;
    const name =
      group.length === 1 ? group[0].name : "หนี้ " + group.length + " รายการ";
    const unknown = group.some((e) => e.kind === "reminder");
    alerts.push({
      level: days === 0 ? "danger" : "warning",
      title: name + (days ? " · อีก " + days + " วัน" : " · ครบกำหนดวันนี้"),
      detail:
        group[0].date +
        (total ? " · จ่าย ฿" + fmt(total) : "") +
        (unknown ? " · ตรวจยอดหนี้แบบเดิมเพิ่ม" : ""),
    });
  }
  return alerts;
}
