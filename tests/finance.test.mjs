import test from "node:test";
import assert from "node:assert/strict";
import { cycleRange, dateKey, getCurrentCycleRange } from "../src/lib/cycle.ts";
import { positiveAmount } from "../src/lib/money.ts";
import { reportAccess } from "../src/lib/reportAuth.ts";

test("reports reject missing server configuration, absent key and invalid headers", () => {
  const request = new Request("https://example.test/?apiKey=example");
  assert.equal(reportAccess(request, "  ").status, 503);
  assert.equal(
    reportAccess(new Request("https://example.test/"), "example").status,
    401,
  );
  assert.equal(reportAccess(request, "invalid").status, 401);
  assert.equal(reportAccess(request, "example"), undefined);
  const bearer = new Request("https://example.test/", {
    headers: { authorization: "Bearer example" },
  });
  assert.equal(reportAccess(bearer, "example"), undefined);
});

test("validate positive amounts to satang precision", () => {
  for (const input of [
    "",
    0,
    -50,
    "-0.01",
    "1.001",
    "1e3",
    "5บาท",
    NaN,
    Infinity,
    1e12,
  ]) {
    assert.equal(positiveAmount(input), null);
  }
  assert.equal(positiveAmount(".01"), 0.01);
  assert.equal(positiveAmount("1234.50"), 1234.5);
});

test("short month payday resets to the original day next month", () => {
  assert.equal(
    dateKey(getCurrentCycleRange(2024, 1, 29, 31).start),
    "2024-02-29",
  );
  assert.equal(
    dateKey(getCurrentCycleRange(2025, 1, 28, 31).end),
    "2025-03-30",
  );
  assert.equal(
    dateKey(getCurrentCycleRange(2025, 2, 31, 31).start),
    "2025-03-31",
  );
  assert.equal(
    dateKey(getCurrentCycleRange(2025, 0, 2, 10).start),
    "2024-12-10",
  );
});

test("all 31 paydays form contiguous non-overlapping cycles including leap years", () => {
  for (let year = 2023; year <= 2028; year++)
    for (let month = 0; month < 12; month++)
      for (let day = 1; day <= 31; day++) {
        const { start, end } = cycleRange(year, month, day);
        assert.equal(+end + 1, +cycleRange(year, month + 1, day).start);
        for (const d of [start, end])
          assert.deepEqual(
            getCurrentCycleRange(
              d.getFullYear(),
              d.getMonth(),
              d.getDate(),
              day,
            ),
            { start, end },
          );
      }
});

import { validateBackup } from "../src/lib/backup.ts";
import { dailyLimit, outlook, spending } from "../src/lib/money.ts";
import { getBangkokDateParts } from "../src/lib/bangkokDate.ts";

test("Bangkok calendar is stable for UTC, date-only and datetime-local inputs", () => {
  const expected = { year: 2026, month: 11, day: 21 };
  for (const raw of [
    "2026-12-20T17:00:00Z",
    "2026-12-21",
    "2026-12-21T23:59:59",
  ])
    assert.deepEqual(getBangkokDateParts(raw), expected);
});

test("exclude transfers and loan principal until forgiveness", () => {
  assert.equal(spending({ type: "transfer", amount: 90 }), 0);
  assert.equal(spending({ type: "expense", category: "ให้ยืม", amount: 90 }), 0);
  assert.equal(
    spending({
      type: "expense",
      category: "ให้ยืม",
      amount: 90,
      isForgiven: true,
    }),
    90,
  );
  assert.deepEqual(dailyLimit(100, 90, 50, 2), { limit: 30, remaining: -20 });
  assert.deepEqual(dailyLimit(0, 90, 50, 0), { limit: 0, remaining: 0 });
});

test("cash forecast caps spending at both available cash and uncommitted budget", () => {
  assert.equal(outlook(200, 500, 150, 100, [200], 5).available, 100);
  assert.equal(outlook(900, 500, 150, 100, [200], 5).available, 250);
  const empty = outlook(-5, 0, 0, 20, [], 1);
  assert.equal(empty.available, 0);
  assert.equal(empty.score, null);
});

test("backup rejects unexpected owners and duplicate documents and strips integrations", () => {
  const item = {
    userId: "demo",
    id: "id",
    createdAt: 1,
    amount: 10,
    type: "income",
    date: "2024-01-01",
    category: "อื่นๆ",
  };
  const file = {
    owner: "demo",
    version: 1,
    exportedAt: "2024-01-01",
    settings: { monthlyBudget: 10, lineAlert: { enabled: true } },
    accounts: [],
    goals: [],
    debts: [],
    subscriptions: [],
    transactions: [item],
  };
  assert.deepEqual(validateBackup(file, "demo").settings, {
    monthlyBudget: 10,
  });
  assert.throws(() => validateBackup(file, "other"));
  for (const change of [
    { userId: "other" },
    { id: "../invalid" },
    { date: "not-a-date" },
    { amount: -1 },
    { amount: 0 },
  ]) {
    assert.throws(() =>
      validateBackup(
        { ...file, transactions: [{ ...item, ...change }] },
        "demo",
      ),
    );
  }
  assert.throws(() =>
    validateBackup({ ...file, transactions: [item, item] }, "demo"),
  );
});
