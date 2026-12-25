import test from "node:test";
import assert from "node:assert/strict";
import { calculateReconciliation } from "../src/lib/reconcile.ts";

test("calculateReconciliation detects exact match within sub-satang tolerance", () => {
  const res = calculateReconciliation(10500.1, 10500.1);
  assert.equal(res.isMatched, true);
  assert.equal(res.diff, 0);
  assert.equal(res.adjustmentType, null);
  assert.equal(res.adjustmentAmount, 0);
});

test("calculateReconciliation creates expense adjustment when actual balance is lower", () => {
  const res = calculateReconciliation(10500, 10320.25);
  assert.equal(res.isMatched, false);
  assert.equal(res.diff, -179.75);
  assert.equal(res.adjustmentType, "expense");
  assert.equal(res.adjustmentAmount, 179.75);
});

test("calculateReconciliation creates income adjustment when actual balance is higher", () => {
  const res = calculateReconciliation(2000.1, 2050.3);
  assert.equal(res.isMatched, false);
  assert.equal(res.diff, 50.2);
  assert.equal(res.adjustmentType, "income");
  assert.equal(res.adjustmentAmount, 50.2);
});
