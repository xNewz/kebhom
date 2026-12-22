"use client";
import { useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { db } from "@/lib/firebase";
import { chargeDue } from "@/lib/recurring";
import { getBangkokDateParts } from "@/lib/bangkokDate";
import { dateKey } from "@/lib/cycle";
import { toast } from "sonner";

export function RecurringProcessor() {
  const { user } = useAuth();
  const { subscriptions } = useFinanceData();
  useEffect(() => {
    if (!user) return;
    let disposed = false;
    const run = () => {
      if (!navigator.onLine) return;
      const { year, month, day } = getBangkokDateParts(Date.now());
      const today = dateKey(new Date(year, month, day));
      for (const sub of subscriptions) {
        if (
          !sub.isActive ||
          sub.nextBillingDate > today ||
          sub.userId !== user.uid
        )
          continue;
        void chargeDue(db, user.uid, sub.id, today)
          .then((count) => {
            if (count) toast.success("บันทึกรายจ่ายประจำ " + sub.name + " แล้ว");
          })
          .catch(() => {
            if (!disposed)
              toast.error("ยังไม่ได้บันทึกรายจ่ายประจำ จะลองใหม่เมื่อเชื่อมต่อ");
          });
      }
    };
    run();
    const timer = window.setInterval(run, 60000);
    window.addEventListener("online", run);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener("online", run);
    };
  }, [subscriptions, user]);
  return null;
}
