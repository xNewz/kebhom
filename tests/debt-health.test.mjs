import test from "node:test";
import assert from "node:assert/strict";
import { loadFinanceModule } from "./reserve-helper.mjs";
import { credited, interestValue, actualHistory } from "../src/lib/payoff.ts";
const { debtHealth } = loadFinanceModule("debtHealth");
const debt = {
  id: "a",
  name: "example",
  totalAmount: 1200,
  remainingAmount: 1200,
  createdAt: "2026-12-01",
  installments: Array.from({ length: 12 }, (_, i) => ({
    date: "2027-" + String(i + 1).padStart(2, "0") + "-05",
    amount: 100,
  })),
};
const tx = debt.installments.map((r) => ({
  ...r,
  type: "expense",
  debtId: "a",
}));
const run = (debts, payments, today = "2027-06-10", cash = 400) =>
  debtHealth(debts, payments, [], today, cash, 1);
test("DSR includes zero income periods but excludes returns; paid months, milestones and countdown", () => {
  const h = run(
    [debt],
    [
      ...tx.slice(0, 6),
      { date: "2027-05-30", amount: 3000, type: "income" },
      { date: "2027-05-13", amount: 1000, type: "income", category: "ได้รับคืน" },
    ],
  );
  assert.equal(h.streak, 6);
  assert.equal(h.best, 6);
  assert.equal(h.progress, 50);
  assert.equal(h.goal, 75);
  assert.equal(h.untilGoal, 300);
  assert.equal(h.income, 1000);
  assert.equal(h.dsr, 10);
  assert.equal(h.coverage, 5);
  assert.equal(h.change, 100);
  assert.equal(h.days, 178);
  assert.equal(h.missing, 6);
  assert.equal(h.known, 0);
});
test("a late partial installment breaks a shared streak; a future payment does not unlock a badge", () => {
  const other = {
    ...debt,
    id: "b",
    totalAmount: 100,
    remainingAmount: 100,
    installments: [{ date: "2027-05-05", amount: 100 }],
  };
  const h = run(
    [debt, other],
    [
      ...tx,
      { debtId: "b", type: "expense", amount: 99, date: "2027-05-05" },
      { debtId: "b", type: "expense", amount: 1, date: "2027-05-06" },
    ],
  );
  assert.equal(h.best, 4);
  assert.equal(h.streak, 1);
  assert.equal(h.closed, 1);
  assert.equal(h.allClear, false);
  assert.equal(run([debt], tx, "2027-12-06").allClear, true);
  const june = {
    ...other,
    installments: [{ date: "2027-06-20", amount: 100 }],
  };
  assert.equal(run([debt, june], tx).streak, 5);
});
test("interest is recorded once and reduces only principal credit on ordinary debt", () => {
  const pay = { ...tx[0], debtInterest: 10.25 };
  assert.equal(credited(pay, true), 100);
  assert.equal(credited(pay, false), 89.75);
  const plain = { ...debt, installments: null };
  const h = run([plain], [pay], "2027-01-07");
  assert.equal(h.interest, 10.25);
  assert.equal(h.unknown, 1);
  assert.equal(h.dsr, null);
  assert.equal(h.coverage, null);
  assert.equal(h.change, 89.75);
  assert.equal(
    actualHistory([plain], [pay], "2027-01-07", "2026-12", (v) => v).at(-1)
      .actual,
    1110.25,
  );
  for (const value of ["101", "-1", "0.001", "1e1"])
    assert.equal(interestValue(value, 100), undefined);
  assert.equal(interestValue("", 100), null);
  assert.equal(interestValue("0", 100), 0);
});
test("next-cycle shortfall respects payday, recurring bills and dated income", () => {
  const h = debtHealth(
    [debt],
    [{ type: "income", amount: 200, date: "2027-01-06" }],
    [
      {
        nextBillingDate: "2027-01-01",
        amount: 80,
        isActive: true,
        cycle: "monthly",
      },
    ],
    "2026-12-21",
    150,
    25,
  );
  assert.equal(h.nextStart, "2026-12-25");
  assert.equal(h.nextEnd, "2027-01-24");
  assert.equal(h.shortage, 30);
  assert.equal(h.shortDate, "2027-01-05");
});

test("future payments do not consume cash twice or unlock achievements early", () => {
  const h = run([debt], tx, "2027-01-01", 0);
  assert.equal(h.shortage, 0);
  assert.equal(h.progress, 0);
  assert.equal(h.closed, 0);
});
test("month-end payday handles two calendar minimums falling in one pay cycle", () => {
  const plain = {
    ...debt,
    installments: null,
    minimumPayment: 100,
    dueDate: 30,
  };
  const h = debtHealth([plain], [], [], "2027-02-10", 2000, 31);
  assert.equal(h.nextStart, "2027-02-28");
  assert.equal(h.nextDue, 200);
});
