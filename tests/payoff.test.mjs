import test from "node:test";
import assert from "node:assert/strict";
import { simulatePayoff, actualHistory } from "../src/lib/payoff.ts";
const loan = (id, currentOutstanding, interestRate = 0) => ({
  id,
  name: id,
  currentOutstanding,
  interestRate,
  plan: [],
});
const run = (debts, budget, extra = 0, strategy = "avalanche") =>
  simulatePayoff(debts, budget, extra, strategy, "2027-01");
const schedule = [
  2094.22,
  ...Array(7).fill(800.11),
  799.35,
  542.29,
  542.29,
  649.68,
].map((due, i) => ({
  date: "2027-" + String(i + 1).padStart(2, "0") + "-05",
  due,
}));
const fixed = { ...loan("fixed", 10228.6), plan: schedule };
test("locked 12-instalment plan ignores extra and never adds interest", () => {
  const p = run([fixed], 0, 2000);
  assert.equal(p.end, "2027-12");
  assert.equal(p.cost, 0);
  assert.deepEqual(
    p.timeline.map((r) => r.payment),
    schedule.map((r) => r.due),
  );
  assert.equal(p.timeline[0].remaining, 8134.38);
  assert.equal(p.timeline.at(-1).remaining, 0);
});
test("monthly interest is paid on every debt first, strategies prioritize different principals", () => {
  const loans = [loan("a", 10000, 12), loan("b", 500, 6)];
  const a = run(loans, 605);
  const b = run(loans, 605, 0, "snowball");
  assert.equal(a.timeline[0].remaining, 9997.5);
  assert.deepEqual(
    a.timeline[0].payments.map((p) => p.amount),
    [602.5, 2.5],
  );
  assert.equal(b.order[0].id, "b");
  assert.equal(b.order[0].month, "2027-01");
  assert.ok(run(loans, 605, 500).interest < a.interest);
  assert.ok(run(loans, 100).problem);
  assert.equal(run([loan("a", 0.01)], 0.01).months, 1);
});
test("partial prepayment, full-only accumulation, fees and short budgets", () => {
  const d = { ...loan("d", 1200), minimumPayment: 100, closingFeePercent: 10 };
  const full = run([{ ...d, prepayment: "full" }], 100, 400);
  assert.equal(full.timeline[0].remaining, 1100);
  assert.equal(full.timeline[0].saved, 400);
  assert.equal(full.timeline[1].saved, 800);
  assert.equal(full.end, "2027-03");
  assert.equal(full.fees, 90);
  assert.equal(full.timeline[2].payment, 1090);
  const locked = run([{ ...d, prepayment: "locked" }], 100, 400);
  assert.equal(locked.months, 12);
  assert.equal(locked.fees, 0);
  assert.equal(run([d], 100, 400).timeline[0].remaining, 700);
  assert.ok(run([d], 99).problem);
  assert.ok(run([loan("a", 5000)], 1).problem);
  assert.ok(run([{ ...fixed, prepayment: "partial" }], 0, 500).months < 12);
});
test("actual monthly balances use linked expenses only and do not go negative", () => {
  const data = actualHistory(
    [{ id: "a", createdAt: "2026-12-31", remainingAmount: 500 }],
    [
      { type: "expense", date: "2027-01-01", debtId: "a", amount: 250.1 },
      { type: "income", date: "2027-01-01", debtId: "a", amount: 99 },
      { type: "expense", date: "2027-02-02", debtId: "a", amount: 400 },
    ],
    "2027-02-10",
    "2026-10",
    (x) => x,
  );
  assert.deepEqual(
    data.map((r) => r.actual),
    [500, 249.9, 0],
  );
});
