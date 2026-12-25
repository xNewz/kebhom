import test from "node:test";
import assert from "node:assert/strict";
import {
  splitEqually,
  sumMoney,
  validateSplitBill,
  computeItemizedSplit,
  buildSplitSummaryText,
} from "../src/lib/splitBill.ts";

test("splitEqually divides evenly and keeps satang precision", () => {
  assert.deepEqual(splitEqually(900, 3), [300, 300, 300]);
  assert.deepEqual(splitEqually(100, 3), [33.34, 33.33, 33.33]);
  assert.equal(sumMoney(splitEqually(100, 3)), 100);
  assert.equal(sumMoney(splitEqually(1000, 7)), 1000);
});

test("validateSplitBill accepts exact split and rejects mismatches", () => {
  const ok = validateSplitBill({
    title: "ค่าข้าวเย็น",
    totalAmount: 900,
    myShare: 300,
    friends: [
      { name: "โบว์", amount: 300 },
      { name: "นนท์", amount: 300 },
    ],
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.diff, 0);

  const short = validateSplitBill({
    title: "ค่าข้าวเย็น",
    totalAmount: 900,
    myShare: 300,
    friends: [
      { name: "โบว์", amount: 250 },
      { name: "นนท์", amount: 300 },
    ],
  });
  assert.equal(short.ok, false);
  assert.equal(short.diff, 50);

  const emptyName = validateSplitBill({
    title: "ค่าข้าว",
    totalAmount: 600,
    myShare: 300,
    friends: [{ name: "   ", amount: 300 }],
  });
  assert.equal(emptyName.ok, false);
});

test("computeItemizedSplit handles per-item consumers, SC, and VAT accurately", () => {
  const res = computeItemizedSplit(
    [
      { name: "ข้าวผัดปู", price: 300, consumerIds: ["me", "f1", "f2"] },
      { name: "สเต็กเนื้อ", price: 400, consumerIds: ["me", "f2"] },
      { name: "น้ำเปล่า", price: 60, consumerIds: ["f1"] },
    ],
    ["me", "f1", "f2"],
    0,
    0
  );
  assert.equal(res.subtotal, 760);
  assert.equal(res.grandTotal, 760);
  assert.equal(res.unassignedCount, 0);
  assert.equal(res.shares.me, 300); // 100 + 200
  assert.equal(res.shares.f1, 160); // 100 + 60
  assert.equal(res.shares.f2, 300); // 100 + 200

  // With 10% SC and 7% VAT
  const taxed = computeItemizedSplit(
    [
      { name: "ชาบู", price: 500, consumerIds: ["me", "f1"] },
      { name: "เบียร์", price: 100, consumerIds: ["f1"] },
    ],
    ["me", "f1"],
    10,
    7
  );
  assert.equal(taxed.subtotal, 600);
  assert.equal(taxed.serviceCharge, 60);
  assert.equal(taxed.vat, 46.2); // 7% of 660
  assert.equal(taxed.grandTotal, 706.2);
  assert.equal(sumMoney(Object.values(taxed.shares)), 706.2);

  // Detects unassigned items
  const unassigned = computeItemizedSplit(
    [{ name: "ของหวาน", price: 120, consumerIds: [] }],
    ["me", "f1"]
  );
  assert.equal(unassigned.unassignedCount, 1);
});

test("buildSplitSummaryText produces clean Thai summary message", () => {
  const text = buildSplitSummaryText({
    title: "ค่าข้าวเย็น",
    totalAmount: 900,
    dateYmd: "2026-12-25",
    myShare: 300,
    friends: [
      { name: "โบว์", amount: 300 },
      { name: "นนท์", amount: 300 },
    ],
    repayDueDate: "2027-01-01",
    tripTag: "ทริปหัวหิน",
    itemBreakdown: [
      { name: "ข้าวผัดปู", price: 300, consumers: ["ฉัน", "โบว์", "นนท์"] },
    ],
    serviceChargePercent: 10,
    vatPercent: 7,
  });
  assert.match(text, /สรุปหารบิล: ค่าข้าวเย็น/);
  assert.match(text, /25 ธ\.ค\. 2569/);
  assert.match(text, /#ทริปหัวหิน/);
  assert.match(text, /ยอดรวม: ฿900\.00 \(หาร 3 คน\)/);
  assert.match(text, /• ข้าวผัดปู ฿300\.00 \(ฉัน, โบว์, นนท์\)/);
  assert.match(text, /SC 10% \/ VAT 7%/);
  assert.match(text, /- โบว์: ฿300\.00/);
  assert.match(text, /- นนท์: ฿300\.00/);
  assert.match(text, /นัดคืน: 1 ม\.ค\. 2570/);
});
