import { reserveModule } from "./reserve-helper.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const { reservePlan, debtAlerts } = reserveModule;
const now = Date.parse("2026-12-28T17:00:00Z");
const debt = {
  id: "d",
  name: "A",
  installments: [
    { date: "2027-01-05", amount: 2094.22 },
    { date: "2027-02-05", amount: 800.11 },
  ],
};
const bill = {
  name: "B",
  amount: 100,
  isActive: true,
  nextBillingDate: "2026-12-31",
  billingDay: 31,
};
test("Bangkok payday reserve includes outstanding bills and excludes the next cycle", () => {
  const p = reservePlan([debt], [bill], [], 1500, 25, now);
  assert.equal(p.end, "2027-01-24");
  assert.equal(p.reserved, 2194.22);
  assert.equal(p.firstShort, "2027-01-05");
  assert.equal(p.shortage, 694.22);
  assert.equal(p.available, 0);
  assert.equal(debtAlerts(p).length, 2);
  const paid = reservePlan(
    [debt],
    [],
    [{ type: "expense", debtId: "d", amount: 2094.22 }],
    600,
    25,
    now,
  );
  assert.equal(paid.reserved, 0);
  assert.deepEqual(debtAlerts(paid), []);
});
test("partial payments, past due and forecast deposit timing", () => {
  const paid = { type: "expense", debtId: "d", amount: 94.22 };
  const check = (date) =>
    reservePlan(
      [debt],
      [],
      [paid, { type: "income", amount: 800, date }],
      2300,
      25,
      now,
    );
  assert.equal(check("2027-01-06").shortage, 500);
  assert.equal(check("2027-01-05").shortage, 0);
  assert.equal(check("2027-01-05").liquid, 1500);
  const late = reservePlan(
    [debt],
    [],
    [paid],
    3000,
    25,
    Date.parse("2027-01-26"),
  );
  assert.equal(late.debt, 2800.11);
  assert.equal(late.available, 199.89);
});
test("LINE reminders on 7, 3, 1 and due day, legacy month-end reminders never reserve principal", () => {
  for (let n = 0; n <= 8; n++) {
    const p = reservePlan([debt], [], [], 5000, 25, now + (7 - n) * 86400000);
    assert.equal(debtAlerts(p).length, [0, 1, 3, 7].includes(n) ? 1 : 0);
  }
  const p = reservePlan(
    [{ id: "x", dueDate: 31, remainingAmount: 3000 }],
    [],
    [],
    10,
    1,
    Date.parse("2028-02-28"),
  );
  assert.equal(p.events[0].date, "2028-02-29");
  assert.equal(p.debt, 0);
});

import { dailyLimit } from "../src/lib/money.ts";
test("a scheduled payment consumes the reserve only once, not the daily allowance", () => {
  const due = Date.parse("2027-01-05");
  const unpaid = reservePlan([debt], [], [], 10000, 25, due);
  const paid = reservePlan(
    [debt],
    [],
    [{ type: "expense", amount: 2094.22, date: "2027-01-05", debtId: "d" }],
    7905.78,
    25,
    due,
  );
  const before = dailyLimit(5100, 0, 0, 20, unpaid);
  const after = dailyLimit(5100, 2094.22, 2094.22, 20, paid);
  assert.equal(before.remaining.toFixed(2), after.remaining.toFixed(2));
  assert.equal(
    dailyLimit(5000, 0, 0, 20, { ...unpaid, available: 0 }).remaining,
    0,
  );
});
