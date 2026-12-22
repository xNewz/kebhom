// Label cycles starting after the 15th by the month in which they finish.
// Compute both boundaries independently so February never shifts later paydays.
export function billingDate(year: number, month: number, day: number) {
  const last = new Date(year, month + 1, 0).getDate();
  const valid = Number.isInteger(day) && day >= 1 && day <= 31 ? day : 1;
  return new Date(year, month, Math.min(last, valid));
}

export function cycleRange(year: number, month: number, payday: number) {
  const offset = payday > 15 ? -1 : 0;
  const start = billingDate(year, month + offset, payday);
  const next = billingDate(year, month + offset + 1, payday);
  return { start, end: new Date(next.getTime() - 1) };
}

export function getCurrentCycleMonthYear(date: Date, payday: number) {
  const year = date.getFullYear(),
    month = date.getMonth();
  const delta = date < billingDate(year, month, payday) ? -1 : 0;
  const label = new Date(year, month + delta + (payday > 15 ? 1 : 0), 1);
  return { year: label.getFullYear(), month: label.getMonth() };
}

export function getCurrentCycleRange(
  year: number,
  month: number,
  day: number,
  payday: number,
) {
  const label = getCurrentCycleMonthYear(new Date(year, month, day), payday);
  return cycleRange(label.year, label.month, payday);
}

export function dateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

// Advance from the original billing day even after a short month.
export function billDates(
  sub: { nextBillingDate: string; billingDay?: number; cycle: string },
  through: string,
) {
  const dates: string[] = [];
  let on = sub.nextBillingDate;
  const anchor = sub.billingDay || Number(on.slice(-2));
  while (on <= through && /^\d{4}-\d{2}-\d{2}$/.test(on)) {
    dates.push(on);
    const [y, m] = on.split("-").map(Number);
    const next = dateKey(
      billingDate(y, m - 1 + (sub.cycle === "yearly" ? 12 : 1), anchor),
    );
    if (next <= on) break;
    on = next;
  }
  return dates;
}
