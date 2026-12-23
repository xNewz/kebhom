import test from "node:test";
import assert from "node:assert/strict";
import {
  parseBillDate,
  displayBillDate,
  billPreview,
  billDates,
} from "../src/lib/cycle.ts";

test("day first date accepts Gregorian and Buddhist years, no times", () => {
  for (const raw of ["31/01/2027", "31012027", "31/1/2570", "๓๑๐๑๒๕๗๐"])
    assert.equal(parseBillDate(raw), "2027-01-31");
  for (const raw of [
    "31/02/2027",
    "29/02/2027",
    "00/01/2027",
    "01/13/2027",
    "01/01/2027 01:00",
    "",
  ])
    assert.equal(parseBillDate(raw), "");
  assert.equal(displayBillDate("2027-01-31"), "31/01/2027");
});
test("rent preview matches the reserve schedule and retains the original day", () => {
  const dates = billPreview("2027-01-31", false, 31);
  assert.deepEqual(dates, ["2027-02-28", "2027-03-31", "2027-04-30"]);
  assert.deepEqual(
    billDates(
      { cycle: "monthly", nextBillingDate: "2027-01-31", billingDay: 31 },
      "2027-04-30",
    ).slice(1),
    dates,
  );
  assert.deepEqual(billPreview("2027-02-28", true, 29), [
    "2028-02-29",
    "2029-02-28",
    "2030-02-28",
  ]);
});
