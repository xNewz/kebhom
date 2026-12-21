"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase";
import { collection, query, where, onSnapshot, doc } from "firebase/firestore";
import type { Transaction, UserSettings } from "@/types";
import { isLendingExpense, isLendingIncome } from "@/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AppHeader } from "@/components/AppHeader";
import { HelpTip } from "@/components/HelpTip";
import { formatThaiDate } from "@/lib/utils";
import {
  Sparkles,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Lightbulb,
  CheckCircle2,
  Target,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  Activity,
  BarChart3,
  PiggyBank,
  CalendarDays,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

type InsightSeverity = "warning" | "success" | "info";
type InsightFilter = "all" | InsightSeverity;

const MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

interface InsightItem {
  id: string;
  severity: InsightSeverity;
  category: string;
  title: string;
  description: string;
  metric?: string;
  icon: React.ReactNode;
}

interface CategoryStat {
  category: string;
  current: number;
  last: number;
  diff: number;
  diffPercent: number | null;
  share: number;
}

function formatBaht(value: number, withSign = false): string {
  const abs = Math.abs(Math.round(value)).toLocaleString("th-TH");
  if (!withSign) return `฿${abs}`;
  if (value > 0) return `+฿${abs}`;
  if (value < 0) return `-฿${abs}`;
  return `฿${abs}`;
}

export default function Insights() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [userSettings, setUserSettings] = useState<UserSettings | null>(null);
  const [insightFilter, setInsightFilter] = useState<InsightFilter>("all");

  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const YEARS = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

  useEffect(() => {
    if (!user) return;

    const qTxs = query(collection(db, "transactions"), where("userId", "==", user.uid));
    const unsubTxs = onSnapshot(qTxs, (snapshot) => {
      const txs: Transaction[] = [];
      snapshot.forEach((docSnap) => txs.push({ id: docSnap.id, ...docSnap.data() } as Transaction));
      setTransactions(txs);
      setLoadingData(false);
    });

    const unsubSettings = onSnapshot(doc(db, "settings", user.uid), (docSnap) => {
      if (docSnap.exists()) {
        setUserSettings({ id: docSnap.id, ...docSnap.data() } as UserSettings);
      } else {
        setUserSettings(null);
      }
    });

    return () => {
      unsubTxs();
      unsubSettings();
    };
  }, [user]);

  const analysis = useMemo(() => {
    const paydayDate = userSettings?.paydayDate || 1;
    const monthOffset = paydayDate > 15 ? -1 : 0;

    const cycleStart = new Date(selectedYear, selectedMonth + monthOffset, paydayDate);
    cycleStart.setHours(0, 0, 0, 0);
    const cycleEnd = new Date(selectedYear, selectedMonth + monthOffset + 1, paydayDate - 1);
    cycleEnd.setHours(23, 59, 59, 999);

    const lastCycleStart = new Date(selectedYear, selectedMonth + monthOffset - 1, paydayDate);
    lastCycleStart.setHours(0, 0, 0, 0);
    const lastCycleEnd = new Date(selectedYear, selectedMonth + monthOffset, paydayDate - 1);
    lastCycleEnd.setHours(23, 59, 59, 999);

    const totalCycleDays = Math.max(1, Math.round((cycleEnd.getTime() - cycleStart.getTime()) / 86400000) + 1);
    const today = new Date();
    const isCurrentCycle = today >= cycleStart && today <= cycleEnd;
    const elapsedDays = isCurrentCycle
      ? Math.max(1, Math.min(totalCycleDays, Math.floor((today.getTime() - cycleStart.getTime()) / 86400000) + 1))
      : totalCycleDays;
    const remainingDays = isCurrentCycle ? Math.max(0, totalCycleDays - elapsedDays) : 0;

    const currentExpenses = transactions.filter((t) => {
      if (t.type !== "expense" || isLendingExpense(t)) return false;
      const d = new Date(t.date);
      return d >= cycleStart && d <= cycleEnd;
    });

    const lastExpenses = transactions.filter((t) => {
      if (t.type !== "expense" || isLendingExpense(t)) return false;
      const d = new Date(t.date);
      return d >= lastCycleStart && d <= lastCycleEnd;
    });

    const currentIncome = transactions
      .filter((t) => {
        if (t.type !== "income" || isLendingIncome(t)) return false;
        const d = new Date(t.date);
        return d >= cycleStart && d <= cycleEnd;
      })
      .reduce((sum, t) => sum + t.amount, 0);

    const currentTotal = currentExpenses.reduce((sum, t) => sum + t.amount, 0);
    const lastTotal = lastExpenses.reduce((sum, t) => sum + t.amount, 0);
    const totalDiff = currentTotal - lastTotal;
    const totalDiffPercent = lastTotal > 0 ? (totalDiff / lastTotal) * 100 : null;

    const avgDailySpend = currentTotal / elapsedDays;
    const projectedSpend = isCurrentCycle ? avgDailySpend * totalCycleDays : currentTotal;
    const netCashflow = currentIncome - currentTotal;
    const savingsRate = currentIncome > 0 ? (netCashflow / currentIncome) * 100 : null;

    const budget = userSettings?.monthlyBudget || 0;
    const remainingBudget = budget - currentTotal;
    const budgetPercent = budget > 0 ? (currentTotal / budget) * 100 : 0;
    const recommendedDaily = budget > 0 && remainingDays > 0 ? Math.max(0, remainingBudget / remainingDays) : 0;

    // Category aggregation
    const catMap: Record<string, { current: number; last: number }> = {};
    currentExpenses.forEach((tx) => {
      if (!catMap[tx.category]) catMap[tx.category] = { current: 0, last: 0 };
      catMap[tx.category].current += tx.amount;
    });
    lastExpenses.forEach((tx) => {
      if (!catMap[tx.category]) catMap[tx.category] = { current: 0, last: 0 };
      catMap[tx.category].last += tx.amount;
    });

    const categoryStats: CategoryStat[] = Object.entries(catMap)
      .map(([category, vals]) => {
        const diff = vals.current - vals.last;
        const diffPercent = vals.last > 0 ? (diff / vals.last) * 100 : null;
        const share = currentTotal > 0 ? (vals.current / currentTotal) * 100 : 0;
        return { category, current: vals.current, last: vals.last, diff, diffPercent, share };
      })
      .sort((a, b) => b.current - a.current || b.last - a.last);

    const chartData = categoryStats.slice(0, 8).map((c) => ({
      category: c.category,
      "รอบนี้": Math.round(c.current),
      "รอบก่อน": Math.round(c.last),
    }));

    // Health score (0 - 100)
    let healthScore = 78;
    let healthLabel = "เกณฑ์ปกติ";
    if (currentTotal === 0 && currentIncome === 0) {
      healthScore = 0;
      healthLabel = "รอข้อมูล";
    } else {
      if (budget > 0) {
        if (budgetPercent > 100) healthScore -= 30;
        else if (budgetPercent > 85 && remainingDays > 5) healthScore -= 15;
        else if (budgetPercent <= 80) healthScore += 10;
      }
      if (totalDiffPercent !== null) {
        if (totalDiffPercent > 25) healthScore -= 20;
        else if (totalDiffPercent > 10) healthScore -= 10;
        else if (totalDiffPercent < -10) healthScore += 12;
      }
      if (savingsRate !== null) {
        if (savingsRate >= 20) healthScore += 12;
        else if (savingsRate < 0) healthScore -= 20;
      }
      healthScore = Math.max(10, Math.min(100, Math.round(healthScore)));
      if (healthScore >= 80) healthLabel = "สุขภาพการเงินดีมาก";
      else if (healthScore >= 60) healthLabel = "อยู่ในเกณฑ์ปกติ";
      else healthLabel = "ควรเฝ้าระวังรายจ่าย";
    }

    // Build structured insights
    const items: InsightItem[] = [];

    if (isCurrentCycle && budget > 0) {
      if (remainingBudget < 0) {
        items.push({
          id: "budget_exceeded",
          severity: "warning",
          category: "งบประมาณ",
          title: "ใช้จ่ายเกินงบประมาณที่ตั้งไว้",
          description: `ยอดใช้จ่ายรวมเกินงบ ${formatBaht(budget)} แล้ว ควรชะลอรายจ่ายที่ไม่จำเป็นจนกว่าจะขึ้นรอบบิลใหม่`,
          metric: `เกิน ${formatBaht(Math.abs(remainingBudget))}`,
          icon: <AlertTriangle className="w-4 h-4" />,
        });
      } else if (remainingDays > 0) {
        const originalDaily = budget / totalCycleDays;
        if (recommendedDaily < originalDaily * 0.8) {
          items.push({
            id: "budget_tight",
            severity: "warning",
            category: "งบประมาณ",
            title: "อัตราการใช้จ่ายเร็วกว่าแผน",
            description: `เหลืออีก ${remainingDays} วันในรอบบิลนี้ แนะนำควบคุมรายจ่ายเฉลี่ยไม่เกิน ${formatBaht(recommendedDaily)}/วัน`,
            metric: `${formatBaht(recommendedDaily)}/วัน`,
            icon: <Target className="w-4 h-4" />,
          });
        } else {
          items.push({
            id: "budget_on_track",
            severity: "success",
            category: "งบประมาณ",
            title: "บริหารงบประมาณได้ตามเป้าหมาย",
            description: `เหลืออีก ${remainingDays} วันในรอบบิลนี้ สามารถใช้จ่ายเฉลี่ยได้ประมาณ ${formatBaht(recommendedDaily)}/วัน โดยไม่เกินงบ`,
            metric: `${formatBaht(recommendedDaily)}/วัน`,
            icon: <Target className="w-4 h-4" />,
          });
        }
      }
    }

    if (lastTotal > 0 && totalDiffPercent !== null) {
      if (totalDiffPercent > 20) {
        items.push({
          id: "overall_high",
          severity: "warning",
          category: "ภาพรวม",
          title: "รายจ่ายรวมสูงกว่ารอบก่อนอย่างมีนัยสำคัญ",
          description: `รอบนี้ใช้จ่าย ${formatBaht(currentTotal)} เพิ่มขึ้นจากรอบก่อน (${formatBaht(lastTotal)}) ควรตรวจสอบหมวดหมู่ที่เพิ่มขึ้นมากที่สุด`,
          metric: `+${totalDiffPercent.toFixed(1)}%`,
          icon: <TrendingUp className="w-4 h-4" />,
        });
      } else if (totalDiffPercent < -10 && currentTotal > 0) {
        items.push({
          id: "overall_low",
          severity: "success",
          category: "ภาพรวม",
          title: "ลดรายจ่ายลงได้เมื่อเทียบกับรอบก่อน",
          description: `ประหยัดลงไป ${formatBaht(Math.abs(totalDiff))} จากรอบก่อน (${formatBaht(lastTotal)}) ถือเป็นการคุมรายจ่ายที่ดี`,
          metric: `${totalDiffPercent.toFixed(1)}%`,
          icon: <TrendingDown className="w-4 h-4" />,
        });
      }
    } else if (currentTotal > 0 && lastTotal === 0) {
      items.push({
        id: "first_month",
        severity: "info",
        category: "เริ่มต้น",
        title: "กำลังสะสมฐานข้อมูลสำหรับเปรียบเทียบ",
        description: "รอบบิลก่อนหน้ายังไม่มีรายการรายจ่าย เมื่อใช้งานต่อเนื่องในรอบถัดไป ระบบจะวิเคราะห์แนวโน้มได้แม่นยำขึ้น",
        icon: <Lightbulb className="w-4 h-4" />,
      });
    }

    if (savingsRate !== null && currentIncome > 0) {
      if (savingsRate >= 20) {
        items.push({
          id: "savings_good",
          severity: "success",
          category: "กระแสเงินสด",
          title: "อัตราการออมอยู่ในระดับแข็งแรง",
          description: `รายรับสูงกว่ารายจ่าย คิดเป็นเงินคงเหลือสุทธิ ${formatBaht(netCashflow)} ในรอบบิลนี้`,
          metric: `${savingsRate.toFixed(1)}%`,
          icon: <PiggyBank className="w-4 h-4" />,
        });
      } else if (savingsRate < 0) {
        items.push({
          id: "cashflow_negative",
          severity: "warning",
          category: "กระแสเงินสด",
          title: "รายจ่ายสูงกว่ารายรับในรอบนี้",
          description: `กระแสเงินสดสุทธิติดลบ ${formatBaht(Math.abs(netCashflow))} ควรตรวจสอบรายการจ่ายก้อนใหญ่หรือรายได้เพิ่มเติม`,
          metric: `${savingsRate.toFixed(1)}%`,
          icon: <AlertTriangle className="w-4 h-4" />,
        });
      }
    }

    categoryStats.forEach((item) => {
      const catBudget = userSettings?.categoryBudgets?.[item.category] || 0;
      if (catBudget > 0 && item.current > 0) {
        const pct = (item.current / catBudget) * 100;
        if (pct > 100) {
          items.push({
            id: `cat_budget_over_${item.category}`,
            severity: "warning",
            category: `งบหมวด ${item.category}`,
            title: `หมวด “${item.category}” ใช้เกินงบที่ตั้งไว้`,
            description: `ใช้ไป ${formatBaht(item.current)} จากเพดาน ${formatBaht(catBudget)} (เกินมา ${formatBaht(item.current - catBudget)})`,
            metric: `${pct.toFixed(0)}%`,
            icon: <AlertTriangle className="w-4 h-4" />,
          });
        } else if (pct >= 80) {
          items.push({
            id: `cat_budget_near_${item.category}`,
            severity: "warning",
            category: `งบหมวด ${item.category}`,
            title: `หมวด “${item.category}” ใกล้เต็มงบแล้ว`,
            description: `ใช้ไป ${formatBaht(item.current)} จากเพดาน ${formatBaht(catBudget)} เหลืออีก ${formatBaht(catBudget - item.current)}`,
            metric: `${pct.toFixed(0)}%`,
            icon: <Target className="w-4 h-4" />,
          });
        }
      }

      if (item.last > 0 && item.diffPercent !== null) {
        if (item.diffPercent > 30 && item.current > 500) {
          items.push({
            id: `spike_${item.category}`,
            severity: "warning",
            category: item.category,
            title: `หมวด “${item.category}” เพิ่มขึ้นผิดปกติ`,
            description: `ใช้จ่าย ${formatBaht(item.current)} เทียบกับรอบก่อน ${formatBaht(item.last)} (เพิ่มขึ้น ${formatBaht(item.diff)})`,
            metric: `+${item.diffPercent.toFixed(0)}%`,
            icon: <TrendingUp className="w-4 h-4" />,
          });
        } else if (item.diffPercent < -30 && item.last > 1000 && item.current > 0) {
          items.push({
            id: `save_${item.category}`,
            severity: "success",
            category: item.category,
            title: `หมวด “${item.category}” ลดลงอย่างเห็นได้ชัด`,
            description: `ลดลง ${formatBaht(Math.abs(item.diff))} จากรอบก่อน (${formatBaht(item.last)} → ${formatBaht(item.current)})`,
            metric: `${item.diffPercent.toFixed(0)}%`,
            icon: <TrendingDown className="w-4 h-4" />,
          });
        }
      }
    });

    if (items.length === 0 && currentTotal > 0) {
      items.push({
        id: "normal",
        severity: "success",
        category: "ภาพรวม",
        title: "พฤติกรรมการใช้จ่ายอยู่ในเกณฑ์สมดุล",
        description: "ไม่พบความผิดปกติหรือหมวดหมู่ที่พุ่งสูงเกินเกณฑ์ในรอบบิลนี้",
        icon: <CheckCircle2 className="w-4 h-4" />,
      });
    }

    return {
      cycleStart,
      cycleEnd,
      totalCycleDays,
      elapsedDays,
      remainingDays,
      isCurrentCycle,
      currentTotal,
      lastTotal,
      totalDiff,
      totalDiffPercent,
      currentIncome,
      netCashflow,
      savingsRate,
      avgDailySpend,
      projectedSpend,
      budget,
      remainingBudget,
      budgetPercent,
      recommendedDaily,
      categoryStats,
      chartData,
      healthScore,
      healthLabel,
      insights: items,
    };
  }, [transactions, selectedMonth, selectedYear, userSettings]);

  const filteredInsights = useMemo(() => {
    if (insightFilter === "all") return analysis.insights;
    return analysis.insights.filter((i) => i.severity === insightFilter);
  }, [analysis.insights, insightFilter]);

  const counts = useMemo(
    () => ({
      all: analysis.insights.length,
      warning: analysis.insights.filter((i) => i.severity === "warning").length,
      success: analysis.insights.filter((i) => i.severity === "success").length,
      info: analysis.insights.filter((i) => i.severity === "info").length,
    }),
    [analysis.insights]
  );

  if (loading || !user) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">กำลังโหลด...</div>;
  }

  const severityStyles: Record<InsightSeverity, { border: string; iconWrap: string; badge: string }> = {
    warning: {
      border: "border-l-amber-500",
      iconWrap: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
      badge: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
    },
    success: {
      border: "border-l-emerald-500",
      iconWrap: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
    },
    info: {
      border: "border-l-blue-500",
      iconWrap: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
      badge: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
    },
  };

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 md:pb-10 p-3 sm:p-4 md:p-8 transition-colors font-sans">
      <div className="w-full space-y-5 md:space-y-6">
        <AppHeader
          title="วิเคราะห์การเงิน"
          subtitle={`รอบบิล ${formatThaiDate(analysis.cycleStart, "d MMM")} – ${formatThaiDate(analysis.cycleEnd, "d MMM yyyy")}`}
          icon={<Sparkles className="w-4 h-4" />}
          actions={
            <div className="flex items-center gap-1.5">
              <Select value={selectedMonth.toString()} onValueChange={(val) => setSelectedMonth(parseInt(val, 10))}>
                <SelectTrigger className="w-[95px] sm:w-[125px] h-9 bg-background text-xs sm:text-sm">
                  <SelectValue placeholder="เดือน" />
                </SelectTrigger>
                <SelectContent>
                  {MONTHS.map((m, i) => (
                    <SelectItem key={i} value={i.toString()}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={selectedYear.toString()} onValueChange={(val) => setSelectedYear(parseInt(val, 10))}>
                <SelectTrigger className="w-[78px] sm:w-[88px] h-9 bg-background text-xs sm:text-sm">
                  <SelectValue placeholder="ปี" />
                </SelectTrigger>
                <SelectContent>
                  {YEARS.map((y) => (
                    <SelectItem key={y} value={y.toString()}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          }
        />

        {/* KPI Overview Strip */}
        <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">รายจ่ายรอบนี้<HelpTip title="รายจ่ายรอบนี้" content="ยอดรายจ่ายรวมในรอบบิลปัจจุบัน พร้อมเทียบเปอร์เซ็นต์กับรอบบิลก่อนหน้า (ไม่นับการโอนระหว่างบัญชีและเงินให้ยืม)" align="start" /></span>
                <Wallet className="w-4 h-4 text-muted-foreground" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                    {formatBaht(analysis.currentTotal)}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs">
                    {analysis.totalDiffPercent !== null ? (
                      <span
                        className={`inline-flex items-center gap-0.5 font-medium tabular-nums ${
                          analysis.totalDiff > 0
                            ? "text-rose-600 dark:text-rose-400"
                            : analysis.totalDiff < 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-muted-foreground"
                        }`}
                      >
                        {analysis.totalDiff > 0 ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : analysis.totalDiff < 0 ? (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        ) : (
                          <Minus className="w-3.5 h-3.5" />
                        )}
                        {Math.abs(analysis.totalDiffPercent).toFixed(1)}%
                      </span>
                    ) : null}
                    <span className="text-muted-foreground truncate">
                      {analysis.lastTotal > 0 ? "เทียบกับรอบก่อน" : "ยังไม่มีข้อมูลรอบก่อน"}
                    </span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">รายจ่ายเฉลี่ยต่อวัน<HelpTip title="รายจ่ายเฉลี่ยต่อวัน" content="รายจ่ายรวมในรอบบิลนี้ หารด้วยจำนวนวันที่ผ่านมาแล้วในรอบบิล เพื่อช่วยประเมินจังหวะการใช้เงินรายวัน" align="center" /></span>
                <CalendarDays className="w-4 h-4 text-muted-foreground" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                    {formatBaht(analysis.avgDailySpend)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    {analysis.isCurrentCycle
                      ? `คาดการณ์สิ้นรอบ ${formatBaht(analysis.projectedSpend)}`
                      : `คำนวณจาก ${analysis.totalCycleDays} วัน`}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">อัตราการออมสุทธิ<HelpTip title="อัตราการออมสุทธิ" content="สัดส่วนเงินคงเหลือเทียบกับรายรับทั้งหมดในรอบบิล: (รายรับ − รายจ่าย) ÷ รายรับ × 100% เป้าหมายทั่วไปแนะนำอย่างน้อย 20%" align="center" /></span>
                <PiggyBank className="w-4 h-4 text-muted-foreground" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div
                    className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
                      analysis.savingsRate === null
                        ? "text-foreground"
                        : analysis.savingsRate >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {analysis.savingsRate !== null ? `${analysis.savingsRate.toFixed(1)}%` : "—"}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    {analysis.currentIncome > 0
                      ? `คงเหลือ ${formatBaht(analysis.netCashflow, true)}`
                      : "ยังไม่มีรายรับในรอบนี้"}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">ดัชนีสุขภาพการเงิน<HelpTip title="ดัชนีสุขภาพการเงิน" content="คะแนนเต็ม 100 ประเมินจากอัตราการออม การคุมงบประมาณ สัดส่วนค่าใช้จ่ายจำเป็น และความสม่ำเสมอของการบันทึกบัญชี" align="end" /></span>
                <Activity className="w-4 h-4 text-muted-foreground" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="flex items-baseline gap-2">
                    <span className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                      {analysis.healthScore > 0 ? analysis.healthScore : "—"}
                    </span>
                    {analysis.healthScore > 0 && (
                      <span className="text-xs text-muted-foreground">/ 100</span>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Progress
                      value={analysis.healthScore}
                      className="h-1.5"
                      indicatorClassName={
                        analysis.healthScore >= 80
                          ? "bg-emerald-500"
                          : analysis.healthScore >= 60
                            ? "bg-amber-500"
                            : "bg-rose-500"
                      }
                    />
                    <p className="text-xs text-muted-foreground truncate">{analysis.healthLabel}</p>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Budget Progress Strip (only when budget is configured) */}
        {!loadingData && analysis.budget > 0 && (
          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-primary shrink-0" />
                  <span className="text-sm font-semibold">ความคืบหน้างบประมาณรอบนี้</span>
                  <Badge variant="outline" className="text-[11px] font-medium tabular-nums">
                    {analysis.budgetPercent.toFixed(0)}%
                  </Badge>
                </div>
                <div className="text-xs sm:text-sm text-muted-foreground tabular-nums">
                  ใช้ไป <span className="font-semibold text-foreground">{formatBaht(analysis.currentTotal)}</span> /{" "}
                  {formatBaht(analysis.budget)}
                  {analysis.isCurrentCycle && analysis.remainingDays > 0 && (
                    <span className="ml-2">
                      · เหลืออีก <span className="font-medium text-foreground">{analysis.remainingDays}</span> วัน
                    </span>
                  )}
                </div>
              </div>
              <Progress
                value={Math.min(100, Math.max(0, analysis.budgetPercent))}
                className="h-2"
                indicatorClassName={
                  analysis.budgetPercent > 100
                    ? "bg-rose-500"
                    : analysis.budgetPercent > 80
                      ? "bg-amber-500"
                      : "bg-primary"
                }
              />
            </CardContent>
          </Card>
        )}

        {/* Insights & Recommendations */}
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h2 className="text-base font-semibold tracking-tight">ข้อสังเกตและคำแนะนำ</h2>
              <p className="text-xs text-muted-foreground">สรุปประเด็นสำคัญจากการใช้จ่ายและเปรียบเทียบกับรอบบิลก่อนหน้า</p>
            </div>
            <Tabs value={insightFilter} onValueChange={(v) => setInsightFilter(v as InsightFilter)}>
              <TabsList className="h-8">
                <TabsTrigger value="all" className="text-xs h-6 px-2.5">
                  ทั้งหมด ({counts.all})
                </TabsTrigger>
                <TabsTrigger value="warning" className="text-xs h-6 px-2.5">
                  ควรระวัง ({counts.warning})
                </TabsTrigger>
                <TabsTrigger value="success" className="text-xs h-6 px-2.5">
                  ทำได้ดี ({counts.success})
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {loadingData ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
          ) : filteredInsights.length > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {filteredInsights.map((item) => {
                const style = severityStyles[item.severity];
                return (
                  <Card key={item.id} className={`shadow-none border-l-[3px] ${style.border}`}>
                    <CardContent className="p-4 flex items-start gap-3">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${style.iconWrap}`}>
                        {item.icon}
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-muted-foreground">{item.category}</p>
                            <h3 className="text-sm font-semibold text-foreground leading-snug">{item.title}</h3>
                          </div>
                          {item.metric && (
                            <Badge variant="outline" className={`shrink-0 text-[11px] font-semibold tabular-nums ${style.badge}`}>
                              {item.metric}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">{item.description}</p>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="shadow-none border-dashed">
              <CardContent className="py-10 flex flex-col items-center justify-center text-center text-muted-foreground gap-1.5">
                <CheckCircle2 className="w-8 h-8 opacity-30" />
                <p className="text-sm font-medium text-foreground">ไม่มีรายการในหมวดนี้</p>
                <p className="text-xs">ลองเลือกแท็บอื่นหรือเปลี่ยนรอบบิลที่ด้านบน</p>
              </CardContent>
            </Card>
          )}
        </section>

        {/* Chart & Category Variance Breakdown */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <Card className="shadow-none xl:col-span-7">
            <CardHeader className="p-4 sm:p-5 pb-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-primary" />
                <CardTitle className="text-base font-semibold">เปรียบเทียบรายจ่ายตามหมวดหมู่</CardTitle>
              </div>
              <CardDescription className="text-xs">
                แสดงสูงสุด 8 หมวดหมู่ที่มียอดใช้จ่ายมากที่สุด เทียบระหว่างรอบนี้และรอบก่อน
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 pt-2">
              {loadingData ? (
                <Skeleton className="h-[340px] w-full" />
              ) : analysis.chartData.length > 0 ? (
                <div className="h-[340px] w-full">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                    <BarChart data={analysis.chartData} margin={{ top: 16, right: 8, left: -12, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                      <XAxis
                        dataKey="category"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                        dy={8}
                        angle={-25}
                        textAnchor="end"
                        interval={0}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                        tickFormatter={(val) => `฿${val >= 1000 ? `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k` : val}`}
                      />
                      <Tooltip
                        formatter={(value: any, name: any) => [formatBaht(Number(value)), name]}
                        contentStyle={{
                          backgroundColor: "hsl(var(--card))",
                          color: "hsl(var(--foreground))",
                          borderRadius: "10px",
                          border: "1px solid hsl(var(--border))",
                          boxShadow: "0 8px 24px -4px rgb(0 0 0 / 0.12)",
                          fontSize: "12px",
                        }}
                        labelStyle={{ color: "hsl(var(--foreground))", fontWeight: 600, marginBottom: 4 }}
                        cursor={{ fill: "hsl(var(--muted))", opacity: 0.45 }}
                      />
                      <Legend iconType="circle" wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                      <Bar dataKey="รอบนี้" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={32} />
                      <Bar dataKey="รอบก่อน" fill="hsl(var(--muted-foreground) / 0.35)" radius={[4, 4, 0, 0]} maxBarSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-[340px] flex flex-col items-center justify-center text-muted-foreground text-sm gap-1">
                  <BarChart3 className="w-8 h-8 opacity-25 mb-1" />
                  <p className="font-medium text-foreground">ไม่มีข้อมูลเปรียบเทียบ</p>
                  <p className="text-xs">เพิ่มรายจ่ายในรอบบิลนี้เพื่อเริ่มแสดงกราฟวิเคราะห์</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none xl:col-span-5">
            <CardHeader className="p-4 sm:p-5 pb-2">
              <CardTitle className="text-base font-semibold">รายละเอียดความเปลี่ยนแปลง</CardTitle>
              <CardDescription className="text-xs">เรียงตามยอดใช้จ่ายสูงสุดในรอบบิลนี้</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {loadingData ? (
                <div className="p-4 sm:p-5 space-y-3">
                  {[1, 2, 3, 4].map((i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : analysis.categoryStats.length > 0 ? (
                <div className="divide-y divide-border/70">
                  {analysis.categoryStats.slice(0, 8).map((row) => (
                    <div key={row.category} className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium truncate">{row.category}</span>
                          <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                            {row.share.toFixed(0)}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                            style={{ width: `${Math.min(100, Math.max(0, row.share))}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          รอบก่อน {formatBaht(row.last)}
                        </p>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5 min-w-[82px]">
                        <div className="text-sm font-semibold tabular-nums">{formatBaht(row.current)}</div>
                        {row.diffPercent !== null ? (
                          <div
                            className={`text-[11px] font-medium tabular-nums inline-flex items-center justify-end gap-0.5 ${
                              row.diff > 0
                                ? "text-rose-600 dark:text-rose-400"
                                : row.diff < 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-muted-foreground"
                            }`}
                          >
                            {row.diff > 0 ? "+" : ""}
                            {row.diffPercent.toFixed(0)}%
                          </div>
                        ) : (
                          <div className="text-[11px] text-muted-foreground">หมวดใหม่</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-16 text-center text-muted-foreground text-xs">
                  ยังไม่มีรายการรายจ่ายในรอบบิลนี้
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
