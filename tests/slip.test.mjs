import test from "node:test";
import assert from "node:assert/strict";
import { parseSlip } from "../src/lib/slip.ts";

for (const [text, amount] of [
  ["ค่าธรรมเนียม 10.00 บาท\nจำนวนเงิน 1,250.50 บาท\nยอดเงินคงเหลือ 9000.00 บาท", "1250.50"],
  ["จํ า น ว น เ งิ น\n๑,๒๐๐.๐๐", "1200.00"],
  ["Transfer Amount (THB): 100", "100.00"],
  ["THB 999.99\nFee 15.00 THB", "999.99"],
  ["฿500.00", "500.00"],
  ["Amount: 0.00\nFee\n25.00 THB", undefined],
  ["Reference 123456789\nBalance 123.00 THB", undefined],
  ["Amount 123.00\nAmount 125.00", undefined],
  ["Amount 12,34.00 บาท", undefined],
  ["Amount -50.00 THB", undefined],
  ["Amount 25.00 USD", undefined],
  ["Transfer 21/12/2025 10:25", undefined],
]) test(text, () => assert.equal(parseSlip(text).amount, amount));

for (const [text, date, time] of [
  ["๒๑ ธ.ค. ๖๘ ๙:๐๕ น.", "2025-12-21", "09:05"],
  ["29 กุมภาพันธ์ 2567 23:59:10", "2024-02-29", "23:59"],
  ["21 Dec 2025, 1:05 PM", "2025-12-21", "13:05"],
  ["21/12/25", "2025-12-21", undefined],
  ["2025-12-21 00:01", "2025-12-21", "00:01"],
  ["31/02/2568 25:61", undefined, undefined],
  ["10:25\n10:26", undefined, undefined],
]) test(text, () => {
  const result = parseSlip(text);
  assert.equal(result.date, date);
  assert.equal(result.time, time);
});

test("amount label with QR noise and unreadable currency", () => {
  assert.equal(parseSlip("จํานวน [ตซะ[ต]\n75.00 un\nค่าธรรมเนียม\n5.00 บาท").amount, "75.00");
  assert.equal(parseSlip("จำนวนรายการ 5\n75.00 un").amount, undefined);
});

test("month OCR noise must not replace the transaction day", () => {
  for (const month of ["๓.ค.", "ต3ต.ค.", "3ต.ค.", "ดต.ค."]) {
    assert.equal(parseSlip("12 " + month + " 67 11:17").date, "2024-10-12");
  }
  assert.equal(parseSlip("12 ธร.ค. 2569 - 17:42").date, "2026-12-12");
  assert.equal(parseSlip("12 ธส.ค. 2569 - 17:42").date, "2026-12-12");
});
