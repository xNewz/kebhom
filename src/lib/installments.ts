export type Installment = { date: string; amount: number };
export type Draft = { date: string; amount: string };

export function nextMonth(first: string, offset: number) {
  const [year, month, day] = first.split("-").map(Number);
  if (!year || !month || !day) return "";
  const end = new Date(Date.UTC(year, month + offset, 0));
  if (!Number.isFinite(+end) || end.getUTCFullYear() > 9999) return "";
  end.setUTCDate(Math.min(day, end.getUTCDate()));
  return end.toISOString().slice(0, 10);
}

export function readPlan(draft: Draft[]) {
  const rows: Installment[] = [];
  let cents = 0;
  for (const item of draft) {
    const amount = Number(item.amount);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(item.date) ||
      nextMonth(item.date, 0) !== item.date ||
      item.date <= (rows.at(-1)?.date ?? "") ||
      !/^(?:\d+|\d*\.\d{1,2})$/.test(item.amount) ||
      amount <= 0
    )
      return null;
    cents += Math.round(amount * 100);
    if (cents >= 1e14) return null;
    rows.push({ date: item.date, amount });
  }
  return rows.length ? { rows, total: cents / 100 } : null;
}

export function allocate(rows: Installment[], paid: number) {
  let credit = Math.max(0, Math.round(paid * 100));
  return rows.map((row) => {
    const cents = Math.round(row.amount * 100);
    const used = Math.min(credit, cents);
    credit -= used;
    return { ...row, due: (cents - used) / 100 };
  });
}
