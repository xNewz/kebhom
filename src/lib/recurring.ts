import {
  collection,
  doc,
  runTransaction,
  type Firestore,
} from "firebase/firestore";
import type { Subscription } from "@/types";
import { advanceBilling, displayBillDate, parseBillDate } from "./cycle";
import { positiveAmount } from "./money";

// A confirmation covers one specific occurrence. A retry or another device
// cannot apply the confirmation to the next occurrence.
export async function payBill(
  db: Firestore,
  uid: string,
  id: string,
  expectedDue: string,
  payment: { amount: string; accountId: string; date: string; note: string },
) {
  const amount = positiveAmount(payment.amount);
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Bangkok",
  }).format(new Date());
  if (
    !amount ||
    !payment.accountId ||
    !payment.date ||
    payment.date > today ||
    parseBillDate(displayBillDate(payment.date)) !== payment.date ||
    !expectedDue ||
    parseBillDate(displayBillDate(expectedDue)) !== expectedDue
  )
    throw new Error("invalid-payment");
  const ref = doc(db, "subscriptions", id);
  const item = doc(collection(db, "transactions"));
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const sub = snap.data() as Subscription | undefined;
    if (
      !sub ||
      sub.userId !== uid ||
      !sub.isActive ||
      sub.nextBillingDate !== expectedDue
    )
      return false;
    const account = await tx.get(doc(db, "accounts", payment.accountId));
    if (account.data()?.userId !== uid) throw new Error("invalid-account");
    const anchor = sub.billingDay || Number(expectedDue.slice(-2));
    const next = advanceBilling(expectedDue, sub.cycle === "yearly", anchor);
    tx.set(item, {
      userId: uid,
      accountId: payment.accountId,
      amount,
      category: sub.category,
      type: "expense",
      date: payment.date + "T00:00",
      createdAt: Date.now(),
      note:
        "รายจ่ายประจำ: " +
        sub.name +
        (payment.note.trim() ? " · " + payment.note.trim() : ""),
      subscriptionId: id,
      subscriptionDueDate: expectedDue,
    });
    tx.update(ref, { nextBillingDate: next, billingDay: anchor });
    return true;
  });
}
