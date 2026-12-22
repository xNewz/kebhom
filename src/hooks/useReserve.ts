"use client";
import { useMemo, useState, useEffect } from "react";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { reservePlan } from "@/lib/reserve";

export function useReserve() {
  const { debts, transactions, subscriptions, accounts, userSettings, ready } =
    useFinanceData();
  const [day, setDay] = useState(() =>
    Math.floor((Date.now() + 25200000) / 86400000),
  );
  useEffect(() => {
    const timer = setInterval(
      () => setDay(Math.floor((Date.now() + 25200000) / 86400000)),
      60000,
    );
    return () => clearInterval(timer);
  }, []);
  return useMemo(() => {
    if (
      !ready.debts ||
      !ready.transactions ||
      !ready.settings ||
      !ready.subscriptions ||
      !ready.accounts
    )
      return null;
    const cash = transactions.reduce(
      (s, t) =>
        s +
        (t.type === "income" ? t.amount : t.type === "expense" ? -t.amount : 0),
      accounts.reduce((s, a) => s + a.initialBalance, 0),
    );
    return reservePlan(
      debts,
      subscriptions,
      transactions,
      cash,
      userSettings?.paydayDate,
      day * 86400000,
    );
  }, [debts, subscriptions, transactions, accounts, userSettings, day, ready]);
}
