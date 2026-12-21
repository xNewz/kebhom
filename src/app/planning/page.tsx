"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase";
import { collection, doc, onSnapshot, query, setDoc, where } from "firebase/firestore";
import type { Account, PlanningSettings, Transaction, UserSettings } from "@/types";
import { isLendingExpense, isLendingIncome } from "@/types";
import { getLendingIncomeExcessMap } from "@/lib/lendingIncome";
import { AppHeader } from "@/components/AppHeader";
import { HelpTip } from "@/components/HelpTip";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import {
  ShieldCheck,
  TrendingUp,
  Flame,
  PiggyBank,
  RotateCcw,
  Save,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  Clock,
} from "lucide-react";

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

const EMERGENCY_TARGET_OPTIONS = [3, 6, 9, 12];
const HORIZON_OPTIONS = [5, 10, 15, 20, 25, 30];

export default function PlanningPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.push("/login");
  }, [user, loading, router]);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [userSettings, setUserSettings] = useState<UserSettings | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [initializedFromSettings, setInitializedFromSettings] = useState(false);

  // Interactive parameters
  const [emergencyMonthsTarget, setEmergencyMonthsTarget] = useState(6);
  const [expenseLookbackMonths, setExpenseLookbackMonths] = useState<3 | 6>(6);
  const [currentAge, setCurrentAge] = useState(28);
  const [monthlyContribution, setMonthlyContribution] = useState(10000);
  const [expectedAnnualReturn, setExpectedAnnualReturn] = useState(7);
  const [inflationRate, setInflationRate] = useState(2.5);
  const [safeWithdrawalRate, setSafeWithdrawalRate] = useState(4);
  const [retirementMonthlyExpense, setRetirementMonthlyExpense] = useState(25000);
  const [horizonYears, setHorizonYears] = useState(25);
  const [includeExcessCash, setIncludeExcessCash] = useState(true);
  const [adjustForInflation, setAdjustForInflation] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;

    let accLoaded = false;
    let txLoaded = false;
    let settingsLoaded = false;
    const markReady = () => {
      if (accLoaded && txLoaded && settingsLoaded) setLoadingData(false);
    };

    const unsubAccs = onSnapshot(
      query(collection(db, "accounts"), where("userId", "==", user.uid)),
      (snap) => {
        const list: Account[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as Account));
        setAccounts(list);
        accLoaded = true;
        markReady();
      }
    );

    const unsubTxs = onSnapshot(
      query(collection(db, "transactions"), where("userId", "==", user.uid)),
      (snap) => {
        const list: Transaction[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as Transaction));
        setTransactions(list);
        txLoaded = true;
        markReady();
      }
    );

    const unsubSettings = onSnapshot(doc(db, "settings", user.uid), (snap) => {
      if (snap.exists()) {
        setUserSettings({ id: snap.id, ...snap.data() } as UserSettings);
      } else {
        setUserSettings(null);
      }
      settingsLoaded = true;
      markReady();
    });

    return () => {
      unsubAccs();
      unsubTxs();
      unsubSettings();
    };
  }, [user]);

  // Compute real financial metrics from Firestore
  const realStats = useMemo(() => {
    const initialSum = accounts.reduce((s, a) => s + a.initialBalance, 0);
    const allIncome = transactions
      .filter((t) => t.type === "income")
      .reduce((s, t) => s + t.amount, 0);
    const allExpense = transactions
      .filter((t) => t.type === "expense")
      .reduce((s, t) => s + t.amount, 0);
    const totalCash = Math.round((initialSum + allIncome - allExpense + Number.EPSILON) * 100) / 100;

    const assets = userSettings?.assets || [];
    const totalInvestments = assets.reduce((s, a) => s + a.currentValue, 0);

    // Lookback window: last N calendar months (including current month)
    const now = new Date();
    const startWindow = new Date(
      now.getFullYear(),
      now.getMonth() - (expenseLookbackMonths - 1),
      1,
      0,
      0,
      0,
      0
    );

    const lendingExcessMap = getLendingIncomeExcessMap(transactions);
    const activeMonths = new Set<string>();
    const expenseByCategory: Record<string, number> = {};
    let windowIncome = 0;
    let windowExpense = 0;

    transactions.forEach((t) => {
      if (t.type === "transfer") return;
      const d = new Date(t.date);
      if (Number.isNaN(d.getTime()) || d < startWindow || d > now) return;

      const ymKey = `${d.getFullYear()}-${d.getMonth()}`;
      if (t.type === "income") {
        const amt = isLendingIncome(t) ? lendingExcessMap.get(t.id) || 0 : t.amount;
        if (amt > 0) {
          windowIncome += amt;
          activeMonths.add(ymKey);
        }
      } else if (t.type === "expense" && !isLendingExpense(t)) {
        windowExpense += t.amount;
        activeMonths.add(ymKey);
        expenseByCategory[t.category] = (expenseByCategory[t.category] || 0) + t.amount;
      }
    });

    const divisor = Math.max(1, activeMonths.size);
    const avgMonthlyExpense = Math.round(windowExpense / divisor);
    const avgMonthlyIncome = Math.round(windowIncome / divisor);
    const avgMonthlySavings = Math.max(0, avgMonthlyIncome - avgMonthlyExpense);
    const savingsRate = avgMonthlyIncome > 0 ? (avgMonthlySavings / avgMonthlyIncome) * 100 : 0;

    const topCategories = Object.entries(expenseByCategory)
      .map(([category, total]) => ({
        category,
        monthlyAvg: Math.round(total / divisor),
        share: windowExpense > 0 ? (total / windowExpense) * 100 : 0,
      }))
      .sort((a, b) => b.monthlyAvg - a.monthlyAvg)
      .slice(0, 4);

    // Fallback to monthlyBudget if no transactions in lookback window
    const baselineExpense =
      avgMonthlyExpense > 0 ? avgMonthlyExpense : userSettings?.monthlyBudget || 15000;

    return {
      totalCash,
      totalInvestments,
      assetsCount: assets.length,
      activeMonthsCount: activeMonths.size,
      avgMonthlyExpense,
      baselineExpense,
      avgMonthlyIncome,
      avgMonthlySavings,
      savingsRate,
      topCategories,
    };
  }, [accounts, transactions, userSettings, expenseLookbackMonths]);

  // Initialize form from saved settings or real averages once data loads
  useEffect(() => {
    if (loadingData || initializedFromSettings) return;
    const saved = userSettings?.planning;
    if (saved) {
      if (saved.emergencyMonthsTarget) setEmergencyMonthsTarget(saved.emergencyMonthsTarget);
      if (saved.expenseLookbackMonths === 3 || saved.expenseLookbackMonths === 6) {
        setExpenseLookbackMonths(saved.expenseLookbackMonths);
      }
      if (typeof saved.currentAge === "number") setCurrentAge(saved.currentAge);
      if (typeof saved.monthlyContribution === "number") {
        setMonthlyContribution(saved.monthlyContribution);
      } else {
        setMonthlyContribution(realStats.avgMonthlySavings || 5000);
      }
      if (typeof saved.expectedAnnualReturn === "number") {
        setExpectedAnnualReturn(saved.expectedAnnualReturn);
      }
      if (typeof saved.inflationRate === "number") setInflationRate(saved.inflationRate);
      if (typeof saved.safeWithdrawalRate === "number") {
        setSafeWithdrawalRate(saved.safeWithdrawalRate);
      }
      if (typeof saved.retirementMonthlyExpense === "number") {
        setRetirementMonthlyExpense(saved.retirementMonthlyExpense);
      } else {
        setRetirementMonthlyExpense(realStats.baselineExpense);
      }
      if (typeof saved.horizonYears === "number") setHorizonYears(saved.horizonYears);
      if (typeof saved.includeExcessCash === "boolean") {
        setIncludeExcessCash(saved.includeExcessCash);
      }
    } else {
      setMonthlyContribution(realStats.avgMonthlySavings > 0 ? realStats.avgMonthlySavings : 5000);
      setRetirementMonthlyExpense(realStats.baselineExpense);
    }
    setInitializedFromSettings(true);
  }, [loadingData, initializedFromSettings, userSettings, realStats]);

  // Emergency Fund Calculations
  const emergencyMetrics = useMemo(() => {
    const monthlyNeed = realStats.baselineExpense;
    const targetAmount = monthlyNeed * emergencyMonthsTarget;
    const liquidCash = Math.max(0, realStats.totalCash);
    const monthsCovered = monthlyNeed > 0 ? liquidCash / monthlyNeed : 0;
    const progressPct = targetAmount > 0 ? Math.min(100, (liquidCash / targetAmount) * 100) : 0;
    const shortfall = Math.max(0, targetAmount - liquidCash);
    const excessCash = Math.max(0, liquidCash - targetAmount);
    const monthsToGoal =
      shortfall > 0 && realStats.avgMonthlySavings > 0
        ? Math.ceil(shortfall / realStats.avgMonthlySavings)
        : null;

    let status: "strong" | "building" | "low" = "low";
    if (monthsCovered >= emergencyMonthsTarget) status = "strong";
    else if (monthsCovered >= 3) status = "building";

    return {
      monthlyNeed,
      targetAmount,
      liquidCash,
      monthsCovered,
      progressPct,
      shortfall,
      excessCash,
      monthsToGoal,
      status,
    };
  }, [realStats, emergencyMonthsTarget]);

  // Compound Growth & FIRE Projection (5-30 years)
  const fireSimulation = useMemo(() => {
    const startingPortfolio =
      realStats.totalInvestments + (includeExcessCash ? emergencyMetrics.excessCash : 0);

    const nominalRate = expectedAnnualReturn / 100;
    const inflation = inflationRate / 100;
    const effectiveAnnualRate = adjustForInflation
      ? (1 + nominalRate) / (1 + inflation) - 1
      : nominalRate;
    const monthlyRate = effectiveAnnualRate / 12;

    const swr = Math.max(1, safeWithdrawalRate) / 100;
    const fireTargetToday = (retirementMonthlyExpense * 12) / swr;

    const series: Array<{
      year: number;
      age: number;
      label: string;
      principal: number;
      totalValue: number;
      gains: number;
      passiveMonthly: number;
      fireTarget: number;
    }> = [];

    let balance = startingPortfolio;
    let totalContributed = startingPortfolio;
    let fireReachYear: number | null = startingPortfolio >= fireTargetToday ? 0 : null;

    for (let y = 0; y <= horizonYears; y++) {
      // If viewing nominal values, inflate the FIRE target for year y; if real values, target stays in today's baht
      const targetAtYear = adjustForInflation
        ? fireTargetToday
        : fireTargetToday * Math.pow(1 + inflation, y);

      if (fireReachYear === null && balance >= targetAtYear) {
        fireReachYear = y;
      }

      const roundedBalance = Math.round(balance);
      const roundedPrincipal = Math.round(totalContributed);
      series.push({
        year: y,
        age: currentAge + y,
        label: y === 0 ? "วันนี้" : `ปีที่ ${y}`,
        principal: roundedPrincipal,
        totalValue: roundedBalance,
        gains: Math.max(0, roundedBalance - roundedPrincipal),
        passiveMonthly: Math.round((roundedBalance * swr) / 12),
        fireTarget: Math.round(targetAtYear),
      });

      // Compound 12 months forward
      for (let m = 0; m < 12; m++) {
        balance = balance * (1 + monthlyRate) + Math.max(0, monthlyContribution);
        totalContributed += Math.max(0, monthlyContribution);
      }
    }

    const finalPoint = series[series.length - 1];
    const milestoneYears = HORIZON_OPTIONS.filter((yr) => yr <= horizonYears);
    const milestones = milestoneYears
      .map((yr) => series.find((p) => p.year === yr))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    return {
      startingPortfolio,
      fireTargetToday: Math.round(fireTargetToday),
      fireReachYear,
      fireReachAge: fireReachYear !== null ? currentAge + fireReachYear : null,
      series,
      finalPoint,
      milestones,
    };
  }, [
    realStats.totalInvestments,
    emergencyMetrics.excessCash,
    includeExcessCash,
    expectedAnnualReturn,
    inflationRate,
    adjustForInflation,
    safeWithdrawalRate,
    retirementMonthlyExpense,
    horizonYears,
    currentAge,
    monthlyContribution,
  ]);

  const handleApplyRealData = () => {
    setMonthlyContribution(realStats.avgMonthlySavings > 0 ? realStats.avgMonthlySavings : 5000);
    setRetirementMonthlyExpense(realStats.baselineExpense);
    toast.success("ดึงค่าใช้จ่ายและเงินออมเฉลี่ยจริงจากบัญชีแล้ว");
  };

  const handleSavePlanning = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const payload: PlanningSettings = {
        emergencyMonthsTarget,
        expenseLookbackMonths,
        currentAge,
        retirementAge: fireSimulation.fireReachAge ?? currentAge + horizonYears,
        monthlyContribution,
        expectedAnnualReturn,
        inflationRate,
        safeWithdrawalRate,
        retirementMonthlyExpense,
        horizonYears,
        includeExcessCash,
      };
      await setDoc(
        doc(db, "settings", user.uid),
        { planning: payload, updatedAt: Date.now() },
        { merge: true }
      );
      toast.success("บันทึกสมมติฐานแผนการเงินแล้ว");
    } catch (error) {
      console.error("Save planning error:", error);
      toast.error("ไม่สามารถบันทึกสมมติฐานได้");
    } finally {
      setSaving(false);
    }
  };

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
          title="กองทุนฉุกเฉิน & แผนเกษียณ"
          subtitle="วัดความพร้อมเงินสำรองฉุกเฉินจากค่าใช้จ่ายจริง และจำลองการเติบโตของพอร์ตสู่เป้าหมาย FIRE"
          icon={<ShieldCheck className="w-4 h-4" />}
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleApplyRealData}
                className="h-8 sm:h-9 gap-1.5 text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">ดึงค่าจริงจากบัญชี</span>
                <span className="sm:hidden">ค่าจริง</span>
              </Button>
              <Button
                size="sm"
                onClick={handleSavePlanning}
                disabled={saving}
                className="h-8 sm:h-9 gap-1.5 text-xs"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? "กำลังบันทึก..." : "บันทึกแผน"}
              </Button>
            </div>
          }
        />

        {/* 4-Card Executive KPI Strip */}
        <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">
                  เงินสำรองฉุกเฉิน
                  <HelpTip
                    title="เงินสำรองฉุกเฉิน"
                    align="start"
                    content="คำนวณจาก เงินสดในบัญชีทั้งหมด ÷ ค่าใช้จ่ายเฉลี่ยจริงต่อเดือน โดยทั่วไปควรมีอย่างน้อย 3–6 เดือนเผื่อกรณีฉุกเฉินหรือขาดรายได้"
                  />
                </span>
                <ShieldCheck
                  className={`w-4 h-4 shrink-0 ${
                    emergencyMetrics.status === "strong"
                      ? "text-emerald-500"
                      : emergencyMetrics.status === "building"
                        ? "text-amber-500"
                        : "text-rose-500"
                  }`}
                />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="flex items-baseline gap-2">
                    <span
                      className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
                        emergencyMetrics.status === "strong"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : emergencyMetrics.status === "building"
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {emergencyMetrics.monthsCovered.toFixed(1)} เดือน
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    เป้า {emergencyMonthsTarget} เดือน ({formatBaht(emergencyMetrics.targetAmount)})
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">
                  พอร์ตตั้งต้น (FIRE)
                  <HelpTip
                    title="พอร์ตตั้งต้น"
                    content="ดึงมูลค่าสินทรัพย์ลงทุนปัจจุบันจากหน้า มูลค่าสุทธิ & พอร์ต และบวกเงินสดส่วนเกินที่เกินจากเงินสำรองฉุกเฉิน (หากเปิดสวิตช์รวมเงินสดส่วนเกิน)"
                  />
                </span>
                <PiggyBank className="w-4 h-4 text-blue-500 shrink-0" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                    {formatBaht(fireSimulation.startingPortfolio)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    พอร์ต {formatBaht(realStats.totalInvestments)}
                    {includeExcessCash && emergencyMetrics.excessCash > 0
                      ? ` + เงินสดส่วนเกิน ${formatBaht(emergencyMetrics.excessCash)}`
                      : ""}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">
                  เป้าหมาย FIRE (SWR {safeWithdrawalRate}%)
                  <HelpTip
                    title="เป้าหมาย FIRE (กฎ 4%)"
                    content="FIRE (Financial Independence, Retire Early) คือขนาดพอร์ตที่สร้างรายได้พอใช้หลังเกษียณ คำนวณจาก ค่าใช้จ่ายต่อปี ÷ อัตราถอนปลอดภัย (SWR) เช่น SWR 4% = 25 เท่าของค่าใช้จ่ายต่อปี"
                  />
                </span>
                <Flame className="w-4 h-4 text-orange-500 shrink-0" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                    {formatBaht(fireSimulation.fireTargetToday)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    เพื่อใช้ {formatBaht(retirementMonthlyExpense)}/เดือน หลังเกษียณ
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">
                  คาดการณ์ถึงเป้า FIRE
                  <HelpTip
                    title="ระยะเวลาถึงเป้า FIRE"
                    align="end"
                    content="จำนวนปีและอายุที่คาดว่าพอร์ตลงทุนจะเติบโตจนถึงเป้าหมาย FIRE (คำนวณรวมผลของเงินเฟ้อในอนาคตหากไม่ได้เปิดโหมดหักเงินเฟ้อ)"
                  />
                </span>
                <TrendingUp className="w-4 h-4 text-emerald-500 shrink-0" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
                    {fireSimulation.fireReachYear === 0
                      ? "ถึงเป้าแล้ว!"
                      : fireSimulation.fireReachYear !== null
                        ? `อีก ${fireSimulation.fireReachYear} ปี`
                        : `เกิน ${horizonYears} ปี`}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    {fireSimulation.fireReachAge !== null
                      ? `อายุ ${fireSimulation.fireReachAge} ปี · ปีที่ ${horizonYears} มี ${formatBaht(
                          fireSimulation.finalPoint?.totalValue || 0
                        )}`
                      : `ปีที่ ${horizonYears} คาดว่ามี ${formatBaht(
                          fireSimulation.finalPoint?.totalValue || 0
                        )}`}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Section 1: Emergency Fund Gauge */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <Card className="shadow-none xl:col-span-7">
            <CardHeader className="p-4 sm:p-5 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 space-y-0">
              <div>
                <CardTitle className="text-sm sm:text-base font-semibold flex items-center gap-2">
                  มาตรวัดเงินสำรองฉุกเฉิน
                  <HelpTip
                    title="วิธีคำนวณเงินสำรอง"
                    align="start"
                    content="ดึงรายจ่ายจริงเฉลี่ยต่อเดือนในช่วง 3 หรือ 6 เดือนล่าสุด (ไม่รวมการโอนระหว่างบัญชีและเงินให้ยืม) เทียบกับเงินสดในบัญชีทั้งหมด เส้นสีขาวบนแถบคือเกณฑ์ขั้นต่ำ 3 เดือน"
                  />
                  {emergencyMetrics.status === "strong" ? (
                    <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 border-0 text-[11px] gap-1 font-medium">
                      <CheckCircle2 className="w-3 h-3" />
                      ครบเป้าหมายแล้ว
                    </Badge>
                  ) : emergencyMetrics.status === "building" ? (
                    <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 border-0 text-[11px] gap-1 font-medium">
                      <Clock className="w-3 h-3" />
                      กำลังสะสม
                    </Badge>
                  ) : (
                    <Badge className="bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 border-0 text-[11px] gap-1 font-medium">
                      <AlertTriangle className="w-3 h-3" />
                      ควรเสริมด่วน
                    </Badge>
                  )}
                </CardTitle>
                <CardDescription className="text-xs mt-1">
                  คำนวณจากค่าใช้จ่ายจริงเฉลี่ย {expenseLookbackMonths} เดือนล่าสุด (
                  {realStats.activeMonthsCount > 0
                    ? `พบข้อมูล ${realStats.activeMonthsCount} เดือน`
                    : "ใช้งบประมาณรายเดือนเป็นฐาน"}
                  ) เทียบกับเงินสดในบัญชีทั้งหมด
                </CardDescription>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant={expenseLookbackMonths === 3 ? "default" : "outline"}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setExpenseLookbackMonths(3)}
                >
                  3 เดือน
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={expenseLookbackMonths === 6 ? "default" : "outline"}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setExpenseLookbackMonths(6)}
                >
                  6 เดือน
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-5 pt-1 space-y-5">
              {/* Target months selector */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">เป้าหมายจำนวนเดือนสำรอง:</span>
                <div className="flex items-center gap-1.5">
                  {EMERGENCY_TARGET_OPTIONS.map((m) => (
                    <Button
                      key={m}
                      type="button"
                      size="sm"
                      variant={emergencyMonthsTarget === m ? "secondary" : "ghost"}
                      className={`h-7 px-2.5 text-xs tabular-nums ${
                        emergencyMonthsTarget === m
                          ? "font-semibold border border-border"
                          : "text-muted-foreground"
                      }`}
                      onClick={() => setEmergencyMonthsTarget(m)}
                    >
                      {m} เดือน
                    </Button>
                  ))}
                </div>
              </div>

              {/* Visual Runway Bar */}
              <div className="space-y-2">
                <div className="flex items-end justify-between text-xs tabular-nums">
                  <div>
                    <span className="text-muted-foreground">เงินสดที่มีอยู่ </span>
                    <span className="text-base font-bold text-foreground">
                      {formatBaht(emergencyMetrics.liquidCash)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="font-semibold text-foreground">
                      {emergencyMetrics.progressPct.toFixed(0)}%
                    </span>
                    <span className="text-muted-foreground">
                      {" "}
                      ของเป้า {formatBaht(emergencyMetrics.targetAmount)}
                    </span>
                  </div>
                </div>

                <div className="relative h-4 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      emergencyMetrics.status === "strong"
                        ? "bg-emerald-500"
                        : emergencyMetrics.status === "building"
                          ? "bg-amber-500"
                          : "bg-rose-500"
                    }`}
                    style={{ width: `${Math.max(2, emergencyMetrics.progressPct)}%` }}
                  />
                  {/* 3-month safety marker when target > 3 */}
                  {emergencyMonthsTarget > 3 && (
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-background/80"
                      style={{ left: `${(3 / emergencyMonthsTarget) * 100}%` }}
                      title="ขั้นต่ำ 3 เดือน"
                    />
                  )}
                </div>

                <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
                  <span>0 เดือน</span>
                  {emergencyMonthsTarget > 3 && <span>ขั้นต่ำ 3 เดือน</span>}
                  <span>เป้า {emergencyMonthsTarget} เดือน</span>
                </div>
              </div>

              {/* Actionable summary strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="rounded-lg border border-border p-3 space-y-0.5">
                  <div className="text-[11px] text-muted-foreground">ค่าใช้จ่ายเฉลี่ย/เดือน</div>
                  <div className="text-sm font-bold tabular-nums">
                    {formatBaht(emergencyMetrics.monthlyNeed)}
                  </div>
                </div>
                <div className="rounded-lg border border-border p-3 space-y-0.5">
                  <div className="text-[11px] text-muted-foreground">
                    {emergencyMetrics.shortfall > 0 ? "ต้องเติมเพิ่มอีก" : "เงินสดส่วนเกินเป้า"}
                  </div>
                  <div
                    className={`text-sm font-bold tabular-nums ${
                      emergencyMetrics.shortfall > 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {emergencyMetrics.shortfall > 0
                      ? formatBaht(emergencyMetrics.shortfall)
                      : `+${formatBaht(emergencyMetrics.excessCash)}`}
                  </div>
                </div>
                <div className="rounded-lg border border-border p-3 space-y-0.5">
                  <div className="text-[11px] text-muted-foreground">
                    {emergencyMetrics.shortfall > 0 ? "คาดว่าครบเป้าใน" : "อัตราการออมจริง"}
                  </div>
                  <div className="text-sm font-bold tabular-nums">
                    {emergencyMetrics.shortfall > 0
                      ? emergencyMetrics.monthsToGoal !== null
                        ? `${emergencyMetrics.monthsToGoal} เดือน`
                        : "ต้องเพิ่มเงินออม"
                      : `${realStats.savingsRate.toFixed(0)}% / เดือน`}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Right Card: Real Cashflow & Top Expense Drivers */}
          <Card className="shadow-none xl:col-span-5">
            <CardHeader className="p-4 sm:p-5 pb-3">
              <CardTitle className="text-sm sm:text-base font-semibold flex items-center gap-1.5">
                ฐานข้อมูลจริงจากบัญชี ({expenseLookbackMonths} เดือนล่าสุด)
                <HelpTip
                  title="การเฉลี่ยข้อมูลจริง"
                  align="end"
                  content="หารเฉลี่ยเฉพาะจำนวนเดือนที่มีการบันทึกรายการจริง เพื่อไม่ให้เดือนที่ยังไม่ได้จดข้อมูลมาทำให้ค่าเฉลี่ยต่ำเกินจริง"
                />
              </CardTitle>
              <CardDescription className="text-xs">
                ตัวเลขเฉลี่ยต่อเดือนที่ใช้คำนวณเงินสำรองและอัตราการออมอัตโนมัติ
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 pt-0 space-y-4">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-muted/50 p-2.5">
                  <div className="text-[11px] text-muted-foreground">รายรับเฉลี่ย</div>
                  <div className="text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {formatBaht(realStats.avgMonthlyIncome)}
                  </div>
                </div>
                <div className="rounded-lg bg-muted/50 p-2.5">
                  <div className="text-[11px] text-muted-foreground">รายจ่ายเฉลี่ย</div>
                  <div className="text-sm font-bold tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
                    {formatBaht(realStats.avgMonthlyExpense)}
                  </div>
                </div>
                <div className="rounded-lg bg-muted/50 p-2.5">
                  <div className="text-[11px] text-muted-foreground">ออมสุทธิ/เดือน</div>
                  <div className="text-sm font-bold tabular-nums text-foreground mt-0.5">
                    {formatBaht(realStats.avgMonthlySavings)}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-muted-foreground">
                    หมวดรายจ่ายหลัก (เฉลี่ยต่อเดือน)
                  </span>
                  <Link
                    href="/net-worth"
                    className="text-primary hover:underline inline-flex items-center gap-0.5 text-[11px]"
                  >
                    จัดการพอร์ต ({realStats.assetsCount})
                    <ArrowUpRight className="w-3 h-3" />
                  </Link>
                </div>

                {realStats.topCategories.length > 0 ? (
                  <div className="space-y-2">
                    {realStats.topCategories.map((c) => (
                      <div key={c.category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="font-medium truncate">{c.category}</span>
                          <span className="text-muted-foreground">
                            {formatBaht(c.monthlyAvg)}/ด. ({c.share.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-primary/70"
                            style={{ width: `${Math.min(100, c.share)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground py-4 text-center">
                    ยังไม่มีรายการรายจ่ายในช่วง {expenseLookbackMonths} เดือนล่าสุด
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Section 2: Compound Growth & FIRE Simulator */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Parameters Control Panel */}
          <Card className="shadow-none xl:col-span-4">
            <CardHeader className="p-4 sm:p-5 pb-3">
              <CardTitle className="text-sm sm:text-base font-semibold">
                ตั้งค่าจำลองดอกเบี้ยทบต้น & FIRE
              </CardTitle>
              <CardDescription className="text-xs">
                ปรับตัวเลขเพื่อทดสอบเส้นทางการเติบโตของพอร์ตแบบเรียลไทม์
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 pt-1 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">อายุปัจจุบัน (ปี)</Label>
                  <Input
                    type="number"
                    min={15}
                    max={80}
                    value={currentAge}
                    onChange={(e) => setCurrentAge(Math.max(15, Math.min(80, Number(e.target.value) || 0)))}
                    className="h-9 tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground inline-flex items-center gap-1">
                    ระยะเวลาจำลอง (ปี)
                    <HelpTip
                      title="ระยะเวลาจำลอง"
                      content="จำนวนปีที่ต้องการดูเส้นทางการเติบโตแบบดอกเบี้ยทบต้น (เลือกได้ 5–30 ปี)"
                    />
                  </Label>
                  <Input
                    type="number"
                    min={5}
                    max={30}
                    value={horizonYears}
                    onChange={(e) =>
                      setHorizonYears(Math.max(5, Math.min(30, Number(e.target.value) || 5)))
                    }
                    className="h-9 tabular-nums"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {HORIZON_OPTIONS.map((yr) => (
                  <Button
                    key={yr}
                    type="button"
                    size="sm"
                    variant={horizonYears === yr ? "secondary" : "ghost"}
                    className={`h-6 px-2 text-[11px] tabular-nums ${
                      horizonYears === yr ? "font-semibold border border-border" : "text-muted-foreground"
                    }`}
                    onClick={() => setHorizonYears(yr)}
                  >
                    {yr} ปี
                  </Button>
                ))}
              </div>

              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground inline-flex items-center gap-1">
                  เงินลงทุนเพิ่มต่อเดือน (บาท)
                  <HelpTip
                    title="เงินลงทุนเพิ่มต่อเดือน (DCA)"
                    align="start"
                    content="จำนวนเงินที่คุณตั้งใจลงทุนเพิ่มสม่ำเสมอทุกเดือน ค่าเริ่มต้นดึงมาจากเงินออมสุทธิเฉลี่ยจริงในบัญชี"
                  />
                </Label>
                <Input
                  type="number"
                  min={0}
                  step={500}
                  value={monthlyContribution}
                  onChange={(e) => setMonthlyContribution(Math.max(0, Number(e.target.value) || 0))}
                  className="h-9 tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground inline-flex items-center gap-1">
                  ค่าใช้จ่ายที่ต้องการหลังเกษียณ (บาท/เดือน)
                  <HelpTip
                    title="ค่าใช้จ่ายหลังเกษียณ"
                    align="start"
                    content="ระบุเป็นมูลค่าเงินในปัจจุบันที่คาดว่าจะใช้ต่อเดือนหลังเกษียณ ระบบจะนำไปคูณ 12 แล้วหารด้วย SWR เพื่อหาขนาดพอร์ต FIRE"
                  />
                </Label>
                <Input
                  type="number"
                  min={1000}
                  step={1000}
                  value={retirementMonthlyExpense}
                  onChange={(e) =>
                    setRetirementMonthlyExpense(Math.max(1000, Number(e.target.value) || 1000))
                  }
                  className="h-9 tabular-nums"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                    ผลตอบแทน/ปี
                    <HelpTip
                      title="ผลตอบแทนคาดหวัง (% ต่อปี)"
                      align="start"
                      content="อัตราเติบโตเฉลี่ยต่อปีของพอร์ต เช่น เงินฝาก/ตราสารหนี้ 2–3%, กองทุนผสม 5–6%, กองทุนดัชนีหุ้นระยะยาว 7–9%"
                    />
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={25}
                    step={0.5}
                    value={expectedAnnualReturn}
                    onChange={(e) =>
                      setExpectedAnnualReturn(Math.max(0, Math.min(25, Number(e.target.value) || 0)))
                    }
                    className="h-9 tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                    เงินเฟ้อ/ปี
                    <HelpTip
                      title="อัตราเงินเฟ้อ (% ต่อปี)"
                      content="อัตราที่ค่าครองชีพสูงขึ้นทุกปี (เฉลี่ยระยะยาวประมาณ 2–3% ต่อปี) ทำให้มูลค่าเงินที่ต้องใช้ในอนาคตสูงขึ้นตาม"
                    />
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={15}
                    step={0.5}
                    value={inflationRate}
                    onChange={(e) =>
                      setInflationRate(Math.max(0, Math.min(15, Number(e.target.value) || 0)))
                    }
                    className="h-9 tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                    SWR (%)
                    <HelpTip
                      title="Safe Withdrawal Rate (SWR)"
                      align="end"
                      content="อัตราการถอนเงินจากพอร์ตมาใช้จ่ายต่อปีหลังเกษียณโดยพอร์ตไม่หมดเร็วเกินไป มาตรฐานนิยมใช้ 4% (หากต้องการปลอดภัยมากนิยมใช้ 3%–3.5%)"
                    />
                  </Label>
                  <Input
                    type="number"
                    min={2}
                    max={8}
                    step={0.5}
                    value={safeWithdrawalRate}
                    onChange={(e) =>
                      setSafeWithdrawalRate(Math.max(2, Math.min(8, Number(e.target.value) || 4)))
                    }
                    className="h-9 tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2 gap-2">
                  <div>
                    <div className="flex items-center gap-1">
                      <Label htmlFor="include-excess-cash" className="text-xs font-medium cursor-pointer">
                        รวมเงินสดส่วนเกินเข้าพอร์ตตั้งต้น
                      </Label>
                      <HelpTip
                        title="รวมเงินสดส่วนเกิน"
                        content="หากเงินสดในบัญชีมีมากกว่าเป้าหมายเงินสำรองฉุกเฉิน ระบบจะนำส่วนที่เกินไปสมทบเป็นเงินลงทุนตั้งต้นให้ทันที"
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      ส่วนที่เกินเงินสำรอง {emergencyMonthsTarget} เดือน (+
                      {formatBaht(emergencyMetrics.excessCash)})
                    </p>
                  </div>
                  <Switch
                    id="include-excess-cash"
                    checked={includeExcessCash}
                    onCheckedChange={setIncludeExcessCash}
                  />
                </div>

                <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2 gap-2">
                  <div>
                    <div className="flex items-center gap-1">
                      <Label htmlFor="adjust-inflation" className="text-xs font-medium cursor-pointer">
                        แสดงมูลค่าหักเงินเฟ้อ (Real Value)
                      </Label>
                      <HelpTip
                        title="Real Value (มูลค่าหักเงินเฟ้อ)"
                        content="แปลงตัวเลขพอร์ตในอนาคตกลับมาเป็นอำนาจซื้อเทียบเท่าเงินวันนี้ เพื่อให้เปรียบเทียบกับค่าครองชีพปัจจุบันได้ตรงไปตรงมา"
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      เทียบเป็นอำนาจซื้อ ณ ปีปัจจุบัน
                    </p>
                  </div>
                  <Switch
                    id="adjust-inflation"
                    checked={adjustForInflation}
                    onCheckedChange={setAdjustForInflation}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Growth Chart + Milestones Table */}
          <div className="xl:col-span-8 space-y-4">
            <Card className="shadow-none">
              <CardHeader className="p-4 sm:p-5 pb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 space-y-0">
                <div>
                  <CardTitle className="text-sm sm:text-base font-semibold">
                    เส้นทางเติบโตของพอร์ต ({horizonYears} ปี)
                  </CardTitle>
                  <CardDescription className="text-xs">
                    เปรียบเทียบมูลค่าพอร์ตรวมกับเงินต้นสะสม และเส้นเป้าหมาย FIRE
                  </CardDescription>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    มูลค่าพอร์ตรวม
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                    เงินต้นสะสม
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-orange-500" />
                    เป้า FIRE
                  </span>
                </div>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 pt-2">
                {loadingData ? (
                  <Skeleton className="h-[290px] w-full" />
                ) : (
                  <div className="h-[290px] w-full">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                      <AreaChart
                        data={fireSimulation.series}
                        margin={{ top: 12, right: 12, left: -8, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="fireTotalGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="firePrincipalGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.22} />
                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="hsl(var(--border))"
                        />
                        <XAxis
                          dataKey="label"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                          interval="preserveStartEnd"
                          dy={6}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                          tickFormatter={formatAxisBaht}
                        />
                        <Tooltip
                          formatter={(value: any, name: any) => [
                            formatBaht(Number(value)),
                            name === "totalValue"
                              ? "มูลค่าพอร์ตรวม"
                              : name === "principal"
                                ? "เงินต้นสะสม"
                                : "เป้า FIRE",
                          ]}
                          labelFormatter={(label, payload) => {
                            const age = payload?.[0]?.payload?.age;
                            return age ? `${label} (อายุ ${age} ปี)` : String(label);
                          }}
                          contentStyle={{
                            backgroundColor: "hsl(var(--card))",
                            color: "hsl(var(--foreground))",
                            borderRadius: "10px",
                            border: "1px solid hsl(var(--border))",
                            fontSize: "12px",
                          }}
                        />
                        <ReferenceLine
                          y={
                            adjustForInflation
                              ? fireSimulation.fireTargetToday
                              : fireSimulation.finalPoint?.fireTarget || fireSimulation.fireTargetToday
                          }
                          stroke="#f97316"
                          strokeDasharray="5 4"
                          strokeWidth={1.5}
                        />
                        <Area
                          type="monotone"
                          dataKey="totalValue"
                          stroke="#10b981"
                          strokeWidth={2}
                          fill="url(#fireTotalGrad)"
                        />
                        <Area
                          type="monotone"
                          dataKey="principal"
                          stroke="#3b82f6"
                          strokeWidth={1.75}
                          fill="url(#firePrincipalGrad)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Milestone Table */}
            <Card className="shadow-none overflow-hidden">
              <CardHeader className="p-4 sm:p-5 pb-3 border-b border-border">
                <CardTitle className="text-sm sm:text-base font-semibold">
                  ตารางหมุดหมายการเติบโต (Milestones)
                </CardTitle>
                <CardDescription className="text-xs">
                  รายได้ Passive ต่อเดือนคำนวณตามอัตราถอน {safeWithdrawalRate}% ต่อปี
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>ระยะเวลา</TableHead>
                        <TableHead className="text-right">เงินต้นสะสม</TableHead>
                        <TableHead className="text-right">ดอกเบี้ยทบต้น</TableHead>
                        <TableHead className="text-right">มูลค่าพอร์ตรวม</TableHead>
                        <TableHead className="text-right">
                          <span className="inline-flex items-center justify-end gap-1">
                            Passive / เดือน
                            <HelpTip
                              title="รายได้ Passive ต่อเดือน"
                              align="end"
                              content={`คำนวณจาก มูลค่าพอร์ต × ${safeWithdrawalRate}% (SWR) ÷ 12 เดือน แสดงจำนวนเงินที่ถอนมาใช้ได้ทุกเดือนในปีนั้น`}
                            />
                          </span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {fireSimulation.milestones.map((m) => {
                        const reached = m.totalValue >= m.fireTarget;
                        return (
                          <TableRow key={m.year}>
                            <TableCell className="font-medium tabular-nums">
                              <div className="flex items-center gap-1.5">
                                <span>ปีที่ {m.year}</span>
                                <span className="text-xs text-muted-foreground">
                                  (อายุ {m.age})
                                </span>
                                {reached && (
                                  <Badge
                                    variant="secondary"
                                    className="text-[10px] px-1.5 py-0 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-0"
                                  >
                                    FIRE
                                  </Badge>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="text-right tabular-nums text-muted-foreground">
                              {formatBaht(m.principal)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-medium">
                              +{formatBaht(m.gains)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums font-bold">
                              {formatBaht(m.totalValue)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums font-semibold text-primary">
                              {formatBaht(m.passiveMonthly)}/ด.
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>
      </div>
    </div>
  );
}
