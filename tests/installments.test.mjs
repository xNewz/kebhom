import test from "node:test";
import assert from "node:assert/strict";
import { nextMonth, readPlan, allocate } from "../src/lib/installments.ts";

const rows = [
  2094.22,
  ...Array(7).fill(800.11),
  799.35,
  542.29,
  542.29,
  649.68,
].map((n, i) => ({ date: nextMonth("2027-01-05", i), amount: String(n) }));
test("12 mandatory payments keep the lender's amounts and allocate oldest first", () => {
  const plan = readPlan(rows);
  assert.equal(plan.total, 10228.6);
  assert.equal(plan.rows.at(-1).date, "2027-12-05");
  assert.deepEqual(
    allocate(plan.rows, 2094.23)
      .slice(0, 3)
      .map((r) => r.due),
    [0, 800.1, 800.11],
  );
  assert.ok(allocate(plan.rows, plan.total).every((r) => !r.due));
  assert.equal(allocate(plan.rows, 0)[0].due, 2094.22);
});
test("installments reject invalid, repeated and out of order dates and invalid amounts", () => {
  for (const amount of ["", "0", "-5", "0.001", "1e3"])
    assert.equal(readPlan([{ ...rows[0], amount }]), null);
  assert.equal(readPlan([{ date: "2027-02-29", amount: "5" }]), null);
  assert.equal(readPlan([rows[0], rows[0]]), null);
  assert.equal(readPlan([rows[1], rows[0]]), null);
  assert.equal(nextMonth("2028-01-31", 1), "2028-02-29");
  assert.equal(nextMonth("2028-01-31", 2), "2028-03-31");
});
