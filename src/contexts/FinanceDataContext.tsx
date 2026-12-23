"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, query, waitForPendingWrites, where } from "firebase/firestore";
import { toast } from "sonner";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import type { Account, Debt, Goal, Subscription, Transaction, UserSettings } from "@/types";

export interface FinanceDataReady {
  transactions: boolean;
  accounts: boolean;
  debts: boolean;
  goals: boolean;
  subscriptions: boolean;
  settings: boolean;
}

interface FinanceDataContextValue {
  transactions: Transaction[];
  accounts: Account[];
  debts: Debt[];
  goals: Goal[];
  subscriptions: Subscription[];
  userSettings: UserSettings | null;
  ready: FinanceDataReady;
  loading: boolean;
}

const INITIAL_READY: FinanceDataReady = {
  transactions: false,
  accounts: false,
  debts: false,
  goals: false,
  subscriptions: false,
  settings: false,
};

const FinanceDataContext = createContext<FinanceDataContextValue>({
  transactions: [],
  accounts: [],
  debts: [],
  goals: [],
  subscriptions: [],
  userSettings: null,
  ready: INITIAL_READY,
  loading: true,
});

export function FinanceDataProvider({ children }: { children: React.ReactNode }) {
  const { user, isApproved } = useAuth();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [userSettings, setUserSettings] = useState<UserSettings | null>(null);
  const [ready, setReady] = useState<FinanceDataReady>(INITIAL_READY);

  useEffect(() => {
    if (!user || !isApproved) {
      setTransactions([]);
      setAccounts([]);
      setDebts([]);
      setGoals([]);
      setSubscriptions([]);
      setUserSettings(null);
      setReady(INITIAL_READY);
      return;
    }

    const uid = user.uid;
    setReady(INITIAL_READY);

    const markReady = (key: keyof FinanceDataReady) => {
      setReady((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
    };

    const unsubTxs = onSnapshot(
      query(collection(db, "transactions"), where("userId", "==", uid)),
      (snapshot) => {
        const list: Transaction[] = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() } as Transaction);
        });
        list.sort((a, b) => {
          const diff = new Date(b.date).getTime() - new Date(a.date).getTime();
          if (diff !== 0) return diff;
          return (b.createdAt || 0) - (a.createdAt || 0);
        });
        setTransactions(list);
        markReady("transactions");
      },
      (error) => {
        console.error("Transactions fetch error:", error);
        markReady("transactions");
        toast.error("ไม่สามารถโหลดรายการธุรกรรมได้");
      }
    );

    const unsubAccs = onSnapshot(
      query(collection(db, "accounts"), where("userId", "==", uid)),
      (snapshot) => {
        const list: Account[] = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() } as Account);
        });
        list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        setAccounts(list);
        markReady("accounts");
      },
      (error) => {
        console.error("Accounts fetch error:", error);
        markReady("accounts");
        toast.error("ไม่สามารถโหลดข้อมูลบัญชีได้");
      }
    );

    const unsubDebts = onSnapshot(
      query(collection(db, "debts"), where("userId", "==", uid)),
      (snapshot) => {
        const list: Debt[] = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() } as Debt);
        });
        setDebts(list);
        markReady("debts");
      },
      (error) => {
        console.error("Debts fetch error:", error);
        markReady("debts");
      }
    );

    const unsubGoals = onSnapshot(
      query(collection(db, "goals"), where("userId", "==", uid)),
      (snapshot) => {
        const list: Goal[] = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() } as Goal);
        });
        setGoals(list);
        markReady("goals");
      },
      (error) => {
        console.error("Goals fetch error:", error);
        markReady("goals");
      }
    );

    const unsubSubs = onSnapshot(
      query(collection(db, "subscriptions"), where("userId", "==", uid)),
      (snapshot) => {
        const list: Subscription[] = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() } as Subscription);
        });
        setSubscriptions(list);
        markReady("subscriptions");
      },
      (error) => {
        console.error("Subscriptions fetch error:", error);
        markReady("subscriptions");
      }
    );

    const unsubSettings = onSnapshot(
      doc(db, "settings", uid),
      (docSnap) => {
        if (docSnap.exists()) {
          setUserSettings({ id: docSnap.id, ...docSnap.data() } as UserSettings);
        } else {
          setUserSettings(null);
        }
        markReady("settings");
      },
      (error) => {
        console.error("Settings fetch error:", error);
        markReady("settings");
      }
    );

    return () => {
      unsubTxs();
      unsubAccs();
      unsubDebts();
      unsubGoals();
      unsubSubs();
      unsubSettings();
    };
  }, [user, isApproved]);

  // Firestore snapshots include local edits before the widget API can see them.
  useEffect(() => {
    const bridge = window.webkit?.messageHandlers?.kebhom;
    if (!bridge || !user || !ready.transactions || !ready.accounts || !ready.debts || !ready.subscriptions || !ready.settings) return;
    let timer: number | undefined;
    let revision = 0;
    const schedule = () => {
      window.clearTimeout(timer);
      const current = ++revision;
      if (!navigator.onLine) return;
      timer = window.setTimeout(async () => {
        try {
          await waitForPendingWrites(db);
          if (current === revision && navigator.onLine) {
            bridge.postMessage({ type: "refreshWidgets" });
          }
        } catch {
          // Changing the signed-in user cancels pending waits.
        }
      }, 800);
    };
    schedule();
    window.addEventListener("online", schedule);
    return () => {
      revision++;
      window.clearTimeout(timer);
      window.removeEventListener("online", schedule);
    };
  }, [user, ready.transactions, ready.accounts, ready.settings, transactions,
    accounts, debts, subscriptions, ready.debts, ready.subscriptions, userSettings?.monthlyBudget, userSettings?.paydayDate, userSettings?.budgetQuotaMode]);

  const value = useMemo<FinanceDataContextValue>(
    () => ({
      transactions,
      accounts,
      debts,
      goals,
      subscriptions,
      userSettings,
      ready,
      loading: !(ready.transactions && ready.accounts && ready.settings),
    }),
    [transactions, accounts, debts, goals, subscriptions, userSettings, ready]
  );

  return <FinanceDataContext.Provider value={value}>{children}</FinanceDataContext.Provider>;
}

export function useFinanceData() {
  return useContext(FinanceDataContext);
}
