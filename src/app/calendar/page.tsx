"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase";
import { collection, query, where, onSnapshot, doc } from "firebase/firestore";
import type { Account, Debt, Subscription, Transaction, UserSettings } from "@/types";
import { isLendingExpense, isLendingIncome } from "@/types";
import { AppHeader } from "@/components/AppHeader";
import { HelpTip } from "@/components/HelpTip";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts";
import { format } from "date-fns";
import { formatThaiDate } from "@/lib/utils";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Wallet,
  MonitorPlay,
  CreditCard,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Clock,
  Sparkles,
} from "lucide-react";

const WEEKDAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

interface CalendarEvent {
  id: string;
  kind: "subscription" | "debt" | "lend_due" | "payday";
  title: string;
  amount?: number;
  note?: string;
}

function formatBaht(value: number, withSign = false): string {
  const abs = Math.abs(Math.round(value)).toLocaleString("th-TH");
  if (!withSign) return `฿${abs}`;
  if (value > 0) return `+฿${abs}`;
  if (value < 0) return `-฿${abs}`;
  return `฿${abs}`;
}

function formatAxisBaht(val: number): string {
  const sign = val < 0 ? "-" : "";
  const abs = Math.abs(val);
  if (abs >= 1_000_000) return `${sign}฿${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}฿${(abs / 1_000).toFixed(abs % 1_000 === 0 ? 0 : 1)}k`;
  return `${sign}฿${abs}`;
}

export default function CalendarPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.push("/login");
  }, [user, loading, router]);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [userSettings, setUserSettings] = useState<UserSettings | null>(null);
  const [loadingData, setLoadingData] = useState(true);

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(format(today, "yyyy-MM-dd"));

  useEffect(() => {
    if (!user) return;

    let txReady = false;
    let accReady = false;
    const check = () => {
      if (txReady && accReady) setLoadingData(false);
    };

    const unsubAccs = onSnapshot(
      query(collection(db, "accounts"), where("userId", "==", user.uid)),
      (snap) => {
        const list: Account[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as Account));
        setAccounts(list);
        accReady = true;
        check();
      }
    );

    const unsubTxs = onSnapshot(
      query(collection(db, "transactions"), where("userId", "==", user.uid)),
      (snap) => {
        const list: Transaction[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as Transaction));
        setTransactions(list);
        txReady = true;
        check();
      }
    );

    const unsubSubs = onSnapshot(
      query(collection(db, "subscriptions"), where("userId", "==", user.uid)),
      (snap) => {
        const list: Subscription[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as Subscription));
        setSubscriptions(list);
      }
    );

    const unsubDebts = onSnapshot(
      query(collection(db, "debts"), where("userId", "==", user.uid)),
      (snap) => {
        const list: Debt[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as Debt));
        setDebts(list);
      }
    );

    const unsubSettings = onSnapshot(doc(db, "settings", user.uid), (snap) => {
      if (snap.exists()) setUserSettings({ id: snap.id, ...snap.data() } as UserSettings);
    });

    return () => {
      unsubAccs();
      unsubTxs();
      unsubSubs();
      unsubDebts();
      unsubSettings();
    };
  }, [user]);

  const currentCashBalance = useMemo(() => {
    const init = accounts.reduce((s, a) => s + a.initialBalance, 0);
    const inc = transactions.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const exp = transactions.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    return Math.round((init + inc - exp + Number.EPSILON) * 100) / 100;
  }, [accounts, transactions]);

  const activeDebts = useMemo(() => {
    return debts
      .map((d) => {
        const paid = transactions
          .filter((t) => t.debtId === d.id && t.type === "expense")
          .reduce((s, t) => s + t.amount, 0);
        return { ...d, currentOutstanding: Math.max(0, d.remainingAmount - paid) };
      })
      .filter((d) => d.currentOutstanding > 0);
  }, [debts, transactions]);

  // Build day map for the currently viewed month
  const { daysGrid, dayTxMap, dayEventsMap, monthSubTotal, monthUpcomingCount } = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startWeekday = firstDay.getDay();

    const txMap: Record<string, { income: number; expense: number; items: Transaction[] }> = {};
    transactions.forEach((t) => {
      const d = new Date(t.date);
      if (d.getFullYear() !== viewYear || d.getMonth() !== viewMonth) return;
      const key = format(d, "yyyy-MM-dd");
      if (!txMap[key]) txMap[key] = { income: 0, expense: 0, items: [] };
      txMap[key].items.push(t);
      if (t.type === "income" && !isLendingIncome(t)) txMap[key].income += t.amount;
      else if (t.type === "expense" && !isLendingExpense(t)) txMap[key].expense += t.amount;
    });

    const eventsMap: Record<string, CalendarEvent[]> = {};
    const addEvent = (key: string, ev: CalendarEvent) => {
      if (!eventsMap[key]) eventsMap[key] = [];
      eventsMap[key].push(ev);
    };

    // Payday marker
    const payday = userSettings?.paydayDate;
    if (payday && payday >= 1) {
      const clampedDay = Math.min(payday, daysInMonth);
      const key = format(new Date(viewYear, viewMonth, clampedDay), "yyyy-MM-dd");
      addEvent(key, {
        id: `payday-${key}`,
        kind: "payday",
        title: "วันเริ่มรอบบิล / เงินเดือนออก",
      });
    }

    // Subscriptions
    let subTotal = 0;
    subscriptions
      .filter((s) => s.isActive)
      .forEach((sub) => {
        const nextDate = new Date(sub.nextBillingDate);
        if (Number.isNaN(nextDate.getTime())) return;
        const billingDay = nextDate.getDate();

        const matchesMonth =
          sub.cycle === "monthly" ||
          (sub.cycle === "yearly" && nextDate.getMonth() === viewMonth);

        if (matchesMonth) {
          const clampedDay = Math.min(billingDay, daysInMonth);
          const key = format(new Date(viewYear, viewMonth, clampedDay), "yyyy-MM-dd");
          subTotal += sub.amount;
          addEvent(key, {
            id: `sub-${sub.id}-${key}`,
            kind: "subscription",
            title: sub.name,
            amount: sub.amount,
            note: sub.category,
          });
        }
      });

    // Debt due dates
    activeDebts.forEach((debt) => {
      if (!debt.dueDate) return;
      const clampedDay = Math.min(debt.dueDate, daysInMonth);
      const key = format(new Date(viewYear, viewMonth, clampedDay), "yyyy-MM-dd");
      addEvent(key, {
        id: `debt-${debt.id}-${key}`,
        kind: "debt",
        title: `ครบกำหนดชำระ: ${debt.name}`,
        amount: debt.currentOutstanding,
        note: "ยอดคงเหลือ",
      });
    });

    // Lending repay due dates
    transactions
      .filter((t) => t.type === "expense" && t.category === "ให้ยืม" && !t.isForgiven && t.repayDueDate)
      .forEach((t) => {
        const due = new Date(t.repayDueDate as string);
        if (due.getFullYear() === viewYear && due.getMonth() === viewMonth) {
          const key = format(due, "yyyy-MM-dd");
          addEvent(key, {
            id: `lend-${t.id}`,
            kind: "lend_due",
            title: `นัดคืนเงิน: ${t.note || "ไม่ระบุชื่อ"}`,
            amount: t.amount,
          });
        }
      });

    const cells: (Date | null)[] = [];
    for (let i = 0; i < startWeekday; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(new Date(viewYear, viewMonth, day));
    }

    const totalEvents = Object.values(eventsMap).reduce(
      (sum, evs) => sum + evs.filter((e) => e.kind !== "payday").length,
      0
    );

    return {
      daysGrid: cells,
      dayTxMap: txMap,
      dayEventsMap: eventsMap,
      monthSubTotal: subTotal,
      monthUpcomingCount: totalEvents,
    };
  }, [viewYear, viewMonth, transactions, subscriptions, activeDebts, userSettings?.paydayDate]);

  // 30-day Cashflow Forecast
  const { forecastData, projected30DayBalance, lowestProjectedBalance, avgDailySpend } = useMemo(() => {
    // Average daily non-subscription expense over the past 30 days
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const recentExp = transactions
      .filter((t) => {
        if (t.type !== "expense" || isLendingExpense(t)) return false;
        const d = new Date(t.date);
        return d >= thirtyDaysAgo && d <= new Date();
      })
      .reduce((s, t) => s + t.amount, 0);

    const dailyAvg = recentExp / 30;
    const activeSubs = subscriptions.filter((s) => s.isActive);

    const points: { dateLabel: string; balance: number; bills: number }[] = [];
    let running = currentCashBalance;
    let lowest = running;

    for (let i = 0; i <= 30; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() + i);

      let dayBills = 0;
      if (i > 0) {
        activeSubs.forEach((sub) => {
          const nextD = new Date(sub.nextBillingDate);
          if (Number.isNaN(nextD.getTime())) return;
          const matchesDay =
            sub.cycle === "monthly"
              ? d.getDate() === nextD.getDate()
              : d.getDate() === nextD.getDate() && d.getMonth() === nextD.getMonth();
          if (matchesDay) dayBills += sub.amount;
        });

        running = running - dailyAvg - dayBills;
      }

      if (running < lowest) lowest = running;

      points.push({
        dateLabel: formatThaiDate(d, "d MMM"),
        balance: Math.round(running),
        bills: Math.round(dayBills),
      });
    }

    return {
      forecastData: points,
      projected30DayBalance: running,
      lowestProjectedBalance: lowest,
      avgDailySpend: dailyAvg,
    };
  }, [today, transactions, subscriptions, currentCashBalance]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const goToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDateKey(format(today, "yyyy-MM-dd"));
  };

  const selectedDayTxs = useMemo(() => {
    const items = dayTxMap[selectedDateKey]?.items || [];
    return [...items].sort((a, b) => {
      const diff = new Date(b.date).getTime() - new Date(a.date).getTime();
      if (diff !== 0) return diff;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }, [dayTxMap, selectedDateKey]);
  const selectedDayEvents = dayEventsMap[selectedDateKey] || [];

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
        กำลังโหลด...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 md:pb-10 p-3 sm:p-4 md:p-8 transition-colors font-sans">
      <div className="w-full space-y-5 md:space-y-6">
        <AppHeader
          title="ปฏิทินการเงิน & กระแสเงินสด"
          subtitle="ติดตามรายรับ-รายจ่ายรายวัน กำหนดตัดบิล วันจ่ายหนี้ และคาดการณ์ยอดเงิน 30 วันข้างหน้า"
          icon={<CalendarDays className="w-4 h-4" />}
          actions={
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => shiftMonth(-1)}>
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <Button variant="outline" size="sm" className="h-9 px-3 text-xs font-medium" onClick={goToday}>
                {formatThaiDate(new Date(viewYear, viewMonth, 1), "MMMM yyyy")}
              </Button>
              <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => shiftMonth(1)}>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          }
        />

        {/* 4-Card KPI Strip */}
        <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">ยอดเงินสดปัจจุบัน</span>
                <Wallet className="w-4 h-4 text-muted-foreground" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                    {formatBaht(currentCashBalance, currentCashBalance < 0)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    ค่าใช้จ่ายเฉลี่ย {formatBaht(avgDailySpend)}/วัน
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">บิลประจำเดือนนี้<HelpTip title="บิลประจำเดือนนี้" content="ยอดรวมรายการประจำ (Recurring) และค่าบริการรายเดือนที่มีกำหนดตัดจ่ายภายในเดือนที่กำลังดูอยู่" align="start" /></span>
                <MonitorPlay className="w-4 h-4 text-amber-500" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-amber-600 dark:text-amber-400">
                    {formatBaht(monthSubTotal)}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    จากรายการที่เปิดใช้งาน
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">กำหนดการในเดือนนี้</span>
                <Clock className="w-4 h-4 text-violet-500" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                    {monthUpcomingCount} รายการ
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    บิลประจำ · วันจ่ายหนี้ · นัดคืนเงิน
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">คาดการณ์อีก 30 วัน<HelpTip title="คาดการณ์อีก 30 วัน" content="ยอดรายรับและรายจ่ายประจำที่คาดว่าจะเกิดขึ้นในช่วง 30 วันข้างหน้า เพื่อเตรียมเงินสดในบัญชีให้เพียงพอ" align="end" /></span>
                {projected30DayBalance < 0 ? (
                  <AlertTriangle className="w-4 h-4 text-rose-500" />
                ) : (
                  <Sparkles className="w-4 h-4 text-emerald-500" />
                )}
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div
                    className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
                      projected30DayBalance < 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {formatBaht(projected30DayBalance, projected30DayBalance < 0)}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {lowestProjectedBalance < 0
                      ? "เตือน: คาดว่ายอดอาจติดลบ"
                      : "กระแสเงินสดอยู่ในเกณฑ์ปลอดภัย"}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Calendar Grid + Selected Day Details */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <Card className="shadow-none xl:col-span-8">
            <CardHeader className="p-4 sm:p-5 pb-3 flex flex-row items-center justify-between gap-2 space-y-0">
              <div>
                <CardTitle className="text-sm sm:text-base font-semibold">
                  ปฏิทินเดือน {formatThaiDate(new Date(viewYear, viewMonth, 1), "MMMM yyyy")}
                </CardTitle>
                <CardDescription className="text-xs">
                  คลิกวันที่เพื่อดูรายการธุรกรรมและกำหนดการชำระเงินของวันนั้น
                </CardDescription>
              </div>
              <div className="hidden sm:flex items-center gap-3 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" /> รับ
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-rose-500" /> จ่าย
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-amber-500" /> บิลประจำ
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-violet-500" /> จ่ายหนี้
                </span>
              </div>
            </CardHeader>
            <CardContent className="p-3 sm:p-5 pt-0">
              <div className="grid grid-cols-7 gap-1 mb-1.5">
                {WEEKDAYS.map((day) => (
                  <div
                    key={day}
                    className="text-center text-[11px] font-medium text-muted-foreground py-1"
                  >
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {daysGrid.map((date, idx) => {
                  if (!date) {
                    return <div key={`empty-${idx}`} className="h-16 sm:h-20 rounded-lg bg-muted/15" />;
                  }

                  const key = format(date, "yyyy-MM-dd");
                  const isToday = key === format(today, "yyyy-MM-dd");
                  const isSelected = key === selectedDateKey;
                  const txInfo = dayTxMap[key];
                  const evs = dayEventsMap[key] || [];
                  const hasSub = evs.some((e) => e.kind === "subscription");
                  const hasDebt = evs.some((e) => e.kind === "debt");
                  const hasLend = evs.some((e) => e.kind === "lend_due");
                  const hasPayday = evs.some((e) => e.kind === "payday");

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedDateKey(key)}
                      className={`h-16 sm:h-20 rounded-lg border p-1.5 text-left flex flex-col justify-between transition-colors ${
                        isSelected
                          ? "border-primary bg-primary/5"
                          : isToday
                            ? "border-primary/50 bg-accent/30"
                            : "border-border/60 bg-card hover:bg-accent/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-xs font-semibold tabular-nums ${
                            isToday
                              ? "text-primary"
                              : isSelected
                                ? "text-foreground"
                                : "text-muted-foreground"
                          }`}
                        >
                          {date.getDate()}
                        </span>
                        <div className="flex items-center gap-0.5">
                          {hasPayday && <span className="w-1.5 h-1.5 rounded-full bg-primary" title="วันเริ่มรอบบิล" />}
                          {hasSub && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" title="บิลประจำ" />}
                          {hasDebt && <span className="w-1.5 h-1.5 rounded-full bg-violet-500" title="วันจ่ายหนี้" />}
                          {hasLend && <span className="w-1.5 h-1.5 rounded-full bg-sky-500" title="นัดคืนเงิน" />}
                        </div>
                      </div>

                      <div className="space-y-0.5 overflow-hidden">
                        {txInfo && txInfo.income > 0 && (
                          <div className="text-[10px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 truncate">
                            +{Math.round(txInfo.income).toLocaleString("th-TH")}
                          </div>
                        )}
                        {txInfo && txInfo.expense > 0 && (
                          <div className="text-[10px] font-semibold tabular-nums text-rose-600 dark:text-rose-400 truncate">
                            -{Math.round(txInfo.expense).toLocaleString("th-TH")}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Selected Day Panel */}
          <Card className="shadow-none xl:col-span-4 flex flex-col">
            <CardHeader className="p-4 sm:p-5 pb-3 border-b border-border">
              <CardTitle className="text-sm sm:text-base font-semibold">
                {formatThaiDate(selectedDateKey, "d MMMM yyyy")}
              </CardTitle>
              <CardDescription className="text-xs">
                {selectedDayTxs.length} ธุรกรรม · {selectedDayEvents.length} กำหนดการ
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 space-y-4 flex-1 overflow-y-auto max-h-[460px]">
              {selectedDayEvents.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold text-muted-foreground">กำหนดการ / แจ้งเตือน</p>
                  {selectedDayEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-lg border border-border/70 bg-muted/20 p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={`text-[10px] px-1.5 py-0 ${
                              ev.kind === "subscription"
                                ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20"
                                : ev.kind === "debt"
                                  ? "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/20"
                                  : ev.kind === "lend_due"
                                    ? "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20"
                                    : "bg-primary/10 text-primary border-primary/20"
                            }`}
                          >
                            {ev.kind === "subscription"
                              ? "บิลประจำ"
                              : ev.kind === "debt"
                                ? "จ่ายหนี้"
                                : ev.kind === "lend_due"
                                  ? "นัดคืนเงิน"
                                  : "รอบบิล"}
                          </Badge>
                          <span className="text-xs font-medium truncate">{ev.title}</span>
                        </div>
                        {ev.note && (
                          <p className="text-[11px] text-muted-foreground mt-0.5">{ev.note}</p>
                        )}
                      </div>
                      {ev.amount !== undefined && (
                        <span className="text-xs font-semibold tabular-nums shrink-0">
                          {formatBaht(ev.amount)}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-muted-foreground">รายการธุรกรรม</p>
                {selectedDayTxs.length > 0 ? (
                  <div className="space-y-2">
                    {selectedDayTxs.map((tx) => (
                      <div
                        key={tx.id}
                        className="rounded-lg border border-border/60 p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {tx.type === "income" ? (
                              <TrendingUp className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            ) : tx.type === "expense" ? (
                              <TrendingDown className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            ) : (
                              <CreditCard className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                            )}
                            <span className="text-xs font-medium truncate">{tx.category}</span>
                          </div>
                          {tx.note && (
                            <p className="text-[11px] text-muted-foreground truncate mt-0.5 pl-5">
                              {tx.note}
                            </p>
                          )}
                        </div>
                        <span
                          className={`text-xs font-semibold tabular-nums shrink-0 ${
                            tx.type === "income"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : tx.type === "expense"
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-blue-600 dark:text-blue-400"
                          }`}
                        >
                          {tx.type === "income" ? "+" : tx.type === "expense" ? "-" : ""}
                          {formatBaht(tx.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground py-6 text-center">
                    ไม่มีรายการธุรกรรมในวันนี้
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </section>

        {/* 30-Day Cashflow Forecast Chart */}
        <section>
          <Card className="shadow-none">
            <CardHeader className="p-4 sm:p-5 pb-2">
              <CardTitle className="text-sm sm:text-base font-semibold">
                <span className="inline-flex items-center gap-1.5">คาดการณ์กระแสเงินสด 30 วันข้างหน้า<HelpTip title="คาดการณ์กระแสเงินสด 30 วัน" content="จำลองยอดเงินคงเหลือรายวันล่วงหน้า 30 วัน โดยนำเงินสดปัจจุบันมารวมกับรายรับและหักบิลประจำตามวันที่กำหนด" align="start" /></span>
              </CardTitle>
              <CardDescription className="text-xs">
                จำลองยอดเงินคงเหลือจากยอดปัจจุบัน หักด้วยบิลประจำตามรอบตัดจริงและค่าใช้จ่ายเฉลี่ย ({formatBaht(avgDailySpend)}/วัน)
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 pt-2">
              {loadingData ? (
                <Skeleton className="h-[260px] w-full" />
              ) : (
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                    <AreaChart data={forecastData} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="forecastGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                      <XAxis
                        dataKey="dateLabel"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                        interval={4}
                        dy={6}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                        tickFormatter={formatAxisBaht}
                      />
                      <ReferenceLine y={0} stroke="#f43f5e" strokeDasharray="4 4" />
                      <Tooltip
                        formatter={(value: any) => [
                          formatBaht(Number(value), Number(value) < 0),
                          "ยอดเงินคาดการณ์",
                        ]}
                        contentStyle={{
                          backgroundColor: "hsl(var(--card))",
                          color: "hsl(var(--foreground))",
                          borderRadius: "10px",
                          border: "1px solid hsl(var(--border))",
                          fontSize: "12px",
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="balance"
                        stroke="#3b82f6"
                        strokeWidth={2}
                        fill="url(#forecastGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
