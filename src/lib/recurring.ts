import {
  collection,
  doc,
  runTransaction,
  type Firestore,
} from "firebase/firestore";
import type { Subscription } from "@/types";
import { dateKey, billingDate } from "./cycle";
import { positiveAmount } from "./money";

export function nextDue(date: string, yearly: boolean, anchor: number) {
  const [year, month] = date.split("-").map(Number);
  return dateKey(billingDate(year, month - 1 + (yearly ? 12 : 1), anchor));
}

// The subscription is the cursor. Concurrent clients must re-read it before
// committing a charge. On a retry a completed period is never charged twice.
export async function chargeDue(
  db: Firestore,
  uid: string,
  id: string,
  today: string,
) {
  const ref = doc(db, "subscriptions", id);
  return runTransaction(db, async (tx) => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists()) return 0;
    const sub = snapshot.data() as Subscription;
    const amount = positiveAmount(sub.amount);
    let due = sub.nextBillingDate;
    if (
      sub.userId !== uid ||
      !sub.isActive ||
      !amount ||
      !sub.accountId ||
      !/^\d{4}-\d{2}-\d{2}$/.test(due) ||
      due > today
    )
      return 0;
    const anchor = sub.billingDay ?? Number(due.slice(-2));
    let count = 0;
    while (due <= today && count < 48) {
      const item = doc(collection(db, "transactions"));
      tx.set(item, {
        userId: uid,
        accountId: sub.accountId,
        amount,
        category: sub.category,
        type: "expense",
        date: due + "T00:00",
        createdAt: Date.now(),
        note: "รายจ่ายประจำ: " + sub.name,
        subscriptionId: id,
      });
      due = nextDue(due, sub.cycle === "yearly", anchor);
      count++;
    }
    tx.update(ref, { nextBillingDate: due, billingDay: anchor });
    return count;
  });
}
