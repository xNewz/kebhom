// Parse decimal input without accepting partial numbers or rounding a fraction of a satang.
export function positiveAmount(value: string | number): number | null {
  const raw = String(value).trim();
  if (!/^(?:\d+|\d*\.\d{1,2})$/.test(raw)) return null;
  const amount = Number(raw);
  return amount >= 0.01 && amount < 1e12 ? amount : null;
}

export function dailyLimit(
  budget: number,
  spent: number,
  today: number,
  days: number,
  plan?: { reserved: number; fixedToday: number; available: number },
) {
  if (budget <= 0) return { limit: 0, remaining: 0 };
  // A payment moved from reserved to spent must not consume today's discretionary allowance.
  const fixed = Math.min(today, plan?.fixedToday ?? 0);
  const remainingBudget = budget - spent - (plan?.reserved ?? 0);
  const usable =
    plan && (plan.reserved || fixed)
      ? Math.min(remainingBudget, plan.available)
      : remainingBudget;
  const limit =
    fixed + Math.max(0, (usable + today - fixed) / Math.max(1, days));
  return { limit, remaining: limit - today };
}

export function spending(tx: {
  type: string;
  amount: number;
  category?: string;
  isForgiven?: boolean;
}) {
  return tx.type === "expense" && (tx.category !== "ให้ยืม" || tx.isForgiven)
    ? tx.amount
    : 0;
}

// A spending plan, not a credit rating. Only known scheduled bills are reserved.
export function outlook(
  balance: number,
  budget: number,
  spent: number,
  bills: number,
  history: number[],
  days: number,
) {
  const average = history.length
    ? history.reduce((sum, n) => sum + n, 0) / history.length
    : null;
  const buffer = balance - bills;
  const available = Math.max(
    0,
    budget > 0 ? Math.min(buffer, budget - spent - bills) : buffer,
  );
  const projected = buffer - ((average ?? 0) * days) / 30.4375;
  const score =
    budget > 0 && average !== null
      ? Math.round(
          50 * Math.max(0, Math.min(1, buffer / Math.max(1, average))) +
            50 * Math.max(0, Math.min(1, (budget - spent - bills) / budget)),
        )
      : null;
  return { available, projected, score, average };
}
