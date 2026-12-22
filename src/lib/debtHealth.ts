import type { Debt, Subscription, Transaction } from "@/types";
import { credited, monthNumber, monthKey } from "@/lib/payoff";
import { getBangkokDateParts } from "@/lib/bangkokDate";
import {
  billDates,
  billingDate,
  cycleRange,
  dateKey,
  getCurrentCycleMonthYear,
} from "@/lib/cycle";

const cents = (n: number) => Math.round(n * 100);
const dayKey = (value: string | number) => {
  const { year, month, day } = getBangkokDateParts(value);
  return dateKey(new Date(year, month, day));
};

export function debtHealth(
  debts: Debt[],
  transactions: Transaction[],
  subs: Subscription[],
  today: string,
  liquid: number,
  payday: number,
  savedEnd?: string,
) {
  const [year, month, day] = today.split("-").map(Number);
  const current = getCurrentCycleMonthYear(
    new Date(year, month - 1, day),
    payday,
  );
  const start = (offset: number) =>
    dateKey(cycleRange(current.year, current.month + offset, payday).start);
  const periods = Array.from({ length: 13 }, (_, i) => start(i));
  const incomeStart = start(-3);
  const firstOfMonth = today.slice(0, 7) + "-01";
  const lastMonth = monthKey(monthNumber(today) - 1);
  // Future payments are already debited from liquid cash by the ledger.
  // Offset obligations for the forecast only, never award achievements early.
  const booked = new Map<string, number>();
  const payments = new Map<string, { date: string; tx: Transaction }[]>();
  const events: { date: string; cost: number; debt: boolean }[] = [];
  let income = 0,
    interest = 0,
    missing = 0,
    known = 0;
  for (const tx of transactions) {
    const date = dayKey(tx.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    if (tx.type === "income") {
      if (date >= incomeStart && date < periods[0] && tx.category !== "ได้รับคืน")
        income += cents(tx.amount);
      if (date > today && date < periods[2])
        events.push({ date, cost: -cents(tx.amount), debt: false });
    }
    if (tx.type !== "expense" || !tx.debtId) continue;
    if (date > today) {
      booked.set(tx.debtId, (booked.get(tx.debtId) ?? 0) + cents(tx.amount));
      continue;
    }
    if (!payments.has(tx.debtId)) payments.set(tx.debtId, []);
    payments.get(tx.debtId)!.push({ date, tx });
    if (tx.debtInterest == null) missing++;
    else {
      known++;
      interest += cents(tx.debtInterest);
    }
  }
  const status = new Map<number, boolean>();
  let pendingThisMonth = false;
  let original = 0,
    outstanding = 0,
    previous = 0,
    closed = 0,
    unknown = 0,
    lastDue = "",
    flexible = false,
    hadPrior = false;
  for (const d of debts) {
    const list = (payments.get(d.id) ?? []).sort((a, b) =>
      a.date.localeCompare(b.date),
    );
    const fixed = !!d.installments?.length;
    let planned = booked.get(d.id) ?? 0;
    const paid = (before?: string) =>
      list.reduce(
        (s, r) =>
          !before || r.date < before ? s + cents(credited(r.tx, fixed)) : s,
        0,
      );
    const remaining = Math.max(0, cents(d.remainingAmount) - paid());
    original += cents(d.totalAmount);
    outstanding += remaining;
    if (!remaining && d.totalAmount > 0) closed++;
    if (
      dayKey(d.createdAt) < firstOfMonth ||
      list.some((r) => r.date < firstOfMonth)
    ) {
      previous += Math.max(0, cents(d.remainingAmount) - paid(firstOfMonth));
      hadPrior = true;
    }
    if (fixed) {
      let required = 0,
        received = 0,
        index = 0,
        credit = paid();
      for (const row of d.installments!) {
        const amount = cents(row.amount);
        required += amount;
        const due = Math.max(0, amount - credit);
        credit = Math.max(0, credit - amount);
        if (due) {
          const cost = Math.max(0, due - planned);
          planned = Math.max(0, planned - due);
          if (cost) events.push({ date: row.date, cost, debt: true });
          if (row.date > lastDue) lastDue = row.date;
        }
        if (row.date > today) {
          if (row.date.slice(0, 7) === today.slice(0, 7))
            pendingThisMonth = true;
          continue;
        }
        while (index < list.length && list[index].date <= row.date)
          received += cents(list[index++].tx.amount);
        const m = monthNumber(row.date);
        // One missed installment invalidates the whole month, across all loans.
        const met = received >= required;
        if (row.date === today && !met) {
          pendingThisMonth = true;
          continue;
        }
        status.set(m, (status.get(m) ?? true) && met);
      }
    } else if (remaining) {
      flexible = true;
      if (!d.minimumPayment) {
        unknown++;
        continue;
      }
      let left = remaining;
      let paidInCycle = list.reduce(
        (s, r) => (r.date >= periods[0] ? s + cents(r.tx.amount) : s),
        0,
      );
      const [y, m] = periods[0].split("-").map(Number);
      for (let i = 0; i <= 12 && left > 0; i++) {
        // Calendar due dates can fall twice in a single end-of-month pay cycle.
        const due = dateKey(billingDate(y, m - 1 + i, d.dueDate || payday));
        if (due < periods[0] || due >= periods[12]) continue;
        const already =
          due < periods[1] ? Math.min(cents(d.minimumPayment), paidInCycle) : 0;
        paidInCycle -= already;
        const charges = already
          ? 0
          : Math.round((left * (d.interestRate || 0)) / 1200);
        const dueAmount = Math.min(
          left + charges,
          cents(d.minimumPayment) - already,
        );
        const cost = Math.max(0, dueAmount - planned);
        planned = Math.max(0, planned - dueAmount);
        if (cost) events.push({ date: due, cost, debt: true });
        left += charges - dueAmount;
      }
    }
  }
  for (const s of subs)
    if (s.isActive) {
      for (const date of billDates(s, periods[12]))
        events.push({ date, cost: cents(s.amount), debt: false });
    }
  const cycles = Array<number>(12).fill(0);
  let nextDue = 0,
    buffer = cents(liquid),
    shortage = 0,
    shortDate = "";
  events.sort((a, b) => a.date.localeCompare(b.date) || a.cost - b.cost);
  for (const e of events) {
    if (e.date >= periods[12]) continue;
    const i = periods.findIndex((s, index) => index > 0 && e.date < s) - 1;
    if (e.cost > 0) cycles[i] += e.cost;
    if (i === 1 && e.debt) nextDue += e.cost;
    if (i <= 1) {
      buffer -= e.cost;
      if (i === 1 && buffer < 0 && e.cost > 0) {
        shortDate ||= e.date;
        shortage = Math.max(shortage, -buffer);
      }
    }
  }
  let coverage = 0,
    cash = cents(liquid);
  let horizon = cycles.length;
  while (horizon && cycles[horizon - 1] === 0) horizon--;
  for (const cost of cycles.slice(0, horizon)) {
    if (cost > cash) break;
    coverage++;
    cash -= cost;
  }
  if (pendingThisMonth && status.get(monthNumber(today)))
    status.delete(monthNumber(today));
  let streak = 0,
    best = 0,
    prev = -1;
  for (const m of Array.from(status.keys()).sort((a, b) => a - b)) {
    streak = status.get(m) ? (prev === m - 1 ? streak + 1 : 1) : 0;
    best = Math.max(best, streak);
    prev = m;
  }
  if (prev < monthNumber(lastMonth)) streak = 0;
  const progress =
    original > 0 ? Math.max(0, ((original - outstanding) / original) * 100) : 0;
  const goal =
    original > 0 ? [25, 50, 75, 100].find((n) => n > progress) : undefined;
  const target = flexible ? savedEnd : lastDue.slice(0, 7);
  const monthsLeft = target ? monthNumber(target) - monthNumber(today) : null;
  const days =
    lastDue && !flexible
      ? Math.round((Date.parse(lastDue) - Date.parse(today)) / 86400000)
      : null;
  return {
    income: income / 300,
    dsr: income > 0 && !unknown ? (nextDue * 300) / income : null,
    nextDue: nextDue / 100,
    unknown,
    interest: interest / 100,
    known,
    missing,
    change: hadPrior ? (previous - outstanding) / 100 : null,
    coverage: cycles.some((n) => n > 0) && !unknown ? coverage : null,
    shortage: shortage / 100,
    shortDate,
    nextStart: periods[1],
    nextEnd: dateKey(cycleRange(current.year, current.month + 1, payday).end),
    closed,
    progress,
    goal,
    monthsLeft,
    untilGoal: goal
      ? Math.ceil(outstanding - (original * (100 - goal)) / 100) / 100
      : 0,
    streak,
    best,
    allClear: original > 0 && outstanding === 0,
    days,
    target,
    flexible,
  };
}
