"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import type { Account, Transaction } from "@/types";
import { EXPENSE_CATEGORY_GROUPS, isLendingExpense, isLendingIncome } from "@/types";
import { getLendingIncomeExcessMap } from "@/lib/lendingIncome";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AppHeader } from "@/components/AppHeader";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { exportReportToExcel, exportReportToPdf } from "@/lib/reportExport";
import { toast } from "sonner";
import { HelpTip } from "@/components/HelpTip";
import { formatThaiDate } from "@/lib/utils";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  PieChart as PieChartIcon,
  PiggyBank,
  Users,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  BarChart3,
  Layers,
  Download,
  FileSpreadsheet,
  FileText,
  ChevronRight,
  CalendarRange,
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
  AreaChart,
  Area,
  ReferenceLine,
} from "recharts";

const MONTHS_SHORT = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];

const MONTHS_FULL = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

type ChartView = "income_expense" | "net_cashflow" | "cumulative";

interface CategoryRow {
  name: string;
  value: number;
  count: number;
  share: number;
  group?: string;
}

interface MonthlyPoint {
  month: string;
  fullMonth: string;
  monthIndex: number;
  income: number;
  expense: number;
  balance: number;
  cumulative: number;
  savingsRate: number | null;
}

const EXPENSE_GROUPS_META = [
  { key: "รายจ่ายคงที่", label: "รายจ่ายคงที่", barClass: "bg-rose-500", dotClass: "bg-rose-500" },
  { key: "รายจ่ายผันแปร", label: "รายจ่ายผันแปร", barClass: "bg-amber-500", dotClass: "bg-amber-500" },
  { key: "เงินออม/เงินลงทุน", label: "ออม / ลงทุน", barClass: "bg-blue-500", dotClass: "bg-blue-500" },
  { key: "เงินผ่อนหนี้", label: "ผ่อนชำระหนี้", barClass: "bg-violet-500", dotClass: "bg-violet-500" },
] as const;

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

export default function Reports() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [viewMode, setViewMode] = useState<"yearly" | "monthly">("yearly");
  const [chartView, setChartView] = useState<ChartView>("income_expense");

  useEffect(() => {
    if (!user) return;

    const qTxs = query(collection(db, "transactions"), where("userId", "==", user.uid));
    const unsubTxs = onSnapshot(qTxs, (snapshot) => {
      const txs: Transaction[] = [];
      snapshot.forEach((docSnap) => txs.push({ id: docSnap.id, ...docSnap.data() } as Transaction));
      setTransactions(txs);
      setLoadingData(false);
    });

    const qAccs = query(collection(db, "accounts"), where("userId", "==", user.uid));
    const unsubAccs = onSnapshot(qAccs, (snapshot) => {
      const accs: Account[] = [];
      snapshot.forEach((docSnap) => accs.push({ id: docSnap.id, ...docSnap.data() } as Account));
      setAccounts(accs);
    });

    return () => {
      unsubTxs();
      unsubAccs();
    };
  }, [user]);

  const lendingExcessMap = useMemo(() => getLendingIncomeExcessMap(transactions), [transactions]);

  const report = useMemo(() => {
    const monthlyRaw = Array.from({ length: 12 }, (_, i) => ({
      month: MONTHS_SHORT[i],
      fullMonth: MONTHS_FULL[i],
      monthIndex: i,
      income: 0,
      expense: 0,
      balance: 0,
      cumulative: 0,
      savingsRate: null as number | null,
    }));

    const incomeCategoryMap: Record<string, { value: number; count: number }> = {};
    const expenseCategoryMap: Record<string, { value: number; count: number }> = {};
    const groupMap: Record<string, number> = {
      "รายจ่ายคงที่": 0,
      "รายจ่ายผันแปร": 0,
      "เงินออม/เงินลงทุน": 0,
      "เงินผ่อนหนี้": 0,
    };

    const categoryToGroup: Record<string, string> = {};
    Object.entries(EXPENSE_CATEGORY_GROUPS).forEach(([group, cats]) => {
      cats.forEach((c) => {
        categoryToGroup[c] = group;
      });
    });

    // Previous period for YoY / MoM comparison
    const prevYear = viewMode === "yearly" ? selectedYear - 1 : selectedMonth === 0 ? selectedYear - 1 : selectedYear;
    const prevMonth = selectedMonth === 0 ? 11 : selectedMonth - 1;

    let periodIncome = 0;
    let periodExpense = 0;
    let periodTxCount = 0;
    let prevIncome = 0;
    let prevExpense = 0;

    transactions.forEach((tx) => {
      if (tx.type === "transfer") return;
      const date = new Date(tx.date);
      const y = date.getFullYear();
      const m = date.getMonth();

      const isCurrentPeriod =
        viewMode === "yearly" ? y === selectedYear : y === selectedYear && m === selectedMonth;

      const isPrevPeriod =
        viewMode === "yearly" ? y === prevYear : y === prevYear && m === prevMonth;

      const effectiveIncome =
        tx.type === "income"
          ? isLendingIncome(tx)
            ? lendingExcessMap.get(tx.id) || 0
            : tx.amount
          : 0;
      const effectiveExpense = tx.type === "expense" && !isLendingExpense(tx) ? tx.amount : 0;

      if (isCurrentPeriod) {
        if (effectiveIncome > 0) {
          periodIncome += effectiveIncome;
          periodTxCount += 1;
          const catName = isLendingIncome(tx) ? "ได้รับคืน (ส่วนเกินหนี้)" : tx.category;
          if (!incomeCategoryMap[catName]) incomeCategoryMap[catName] = { value: 0, count: 0 };
          incomeCategoryMap[catName].value += effectiveIncome;
          incomeCategoryMap[catName].count += 1;
        } else if (effectiveExpense > 0) {
          periodExpense += effectiveExpense;
          periodTxCount += 1;
          if (!expenseCategoryMap[tx.category]) expenseCategoryMap[tx.category] = { value: 0, count: 0 };
          expenseCategoryMap[tx.category].value += effectiveExpense;
          expenseCategoryMap[tx.category].count += 1;

          const group = categoryToGroup[tx.category] || "รายจ่ายผันแปร";
          groupMap[group] += effectiveExpense;
        }
      }

      if (isPrevPeriod) {
        if (effectiveIncome > 0) prevIncome += effectiveIncome;
        else if (effectiveExpense > 0) prevExpense += effectiveExpense;
      }

      if (y === selectedYear) {
        if (effectiveIncome > 0) monthlyRaw[m].income += effectiveIncome;
        else if (effectiveExpense > 0) monthlyRaw[m].expense += effectiveExpense;
      }
    });

    let runningTotal = 0;
    const yearlyData: MonthlyPoint[] = monthlyRaw.map((d) => {
      const balance = d.income - d.expense;
      runningTotal += balance;
      const savingsRate = d.income > 0 ? (balance / d.income) * 100 : null;
      return {
        ...d,
        balance,
        cumulative: runningTotal,
        savingsRate,
      };
    });

    const netBalance = periodIncome - periodExpense;
    const savingsRate = periodIncome > 0 ? (netBalance / periodIncome) * 100 : null;
    const incomeDiffPercent = prevIncome > 0 ? ((periodIncome - prevIncome) / prevIncome) * 100 : null;
    const expenseDiffPercent = prevExpense > 0 ? ((periodExpense - prevExpense) / prevExpense) * 100 : null;

    const activeMonthsCount = Math.max(
      1,
      yearlyData.filter((m) => m.income > 0 || m.expense > 0).length
    );
    const daysInSelectedMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    const avgNetPerUnit =
      viewMode === "yearly" ? netBalance / activeMonthsCount : netBalance / daysInSelectedMonth;

    const sortedIncomeCategories: CategoryRow[] = Object.entries(incomeCategoryMap)
      .map(([name, info]) => ({
        name,
        value: info.value,
        count: info.count,
        share: periodIncome > 0 ? (info.value / periodIncome) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value);

    const sortedExpenseCategories: CategoryRow[] = Object.entries(expenseCategoryMap)
      .map(([name, info]) => ({
        name,
        value: info.value,
        count: info.count,
        share: periodExpense > 0 ? (info.value / periodExpense) * 100 : 0,
        group: categoryToGroup[name] || "รายจ่ายผันแปร",
      }))
      .sort((a, b) => b.value - a.value);

    return {
      yearlyData,
      periodIncome,
      periodExpense,
      netBalance,
      savingsRate,
      periodTxCount,
      prevIncome,
      prevExpense,
      incomeDiffPercent,
      expenseDiffPercent,
      avgNetPerUnit,
      activeMonthsCount,
      groupMap,
      sortedIncomeCategories,
      sortedExpenseCategories,
      topExpenses: sortedExpenseCategories.slice(0, 5),
    };
  }, [transactions, selectedYear, selectedMonth, viewMode, lendingExcessMap]);

  const outstandingLends = useMemo(() => {
    const lentOutBalances: Record<
      string,
      { totalLent: number; totalReceived: number; balance: number; latestDate: string }
    > = {};

    transactions.forEach((t) => {
      if (t.type === "expense" && t.category === "ให้ยืม" && !t.isForgiven) {
        const key = t.note?.trim() || "ไม่ระบุ";
        if (!lentOutBalances[key]) {
          lentOutBalances[key] = { totalLent: 0, totalReceived: 0, balance: 0, latestDate: t.date };
        }
        lentOutBalances[key].totalLent += t.amount;
        if (new Date(t.date) > new Date(lentOutBalances[key].latestDate)) {
          lentOutBalances[key].latestDate = t.date;
        }
      } else if (t.type === "income" && t.category === "ได้รับคืน") {
        const key = t.note?.trim() || "ไม่ระบุ";
        if (!lentOutBalances[key]) {
          lentOutBalances[key] = { totalLent: 0, totalReceived: 0, balance: 0, latestDate: t.date };
        }
        lentOutBalances[key].totalReceived += t.amount;
      }
    });

    return Object.entries(lentOutBalances)
      .map(([note, data]) => ({ note, ...data, balance: data.totalLent - data.totalReceived }))
      .filter((item) => item.balance > 0)
      .sort((a, b) => b.balance - a.balance);
  }, [transactions]);

  const totalOutstandingLend = useMemo(
    () => outstandingLends.reduce((sum, item) => sum + item.balance, 0),
    [outstandingLends]
  );

  const periodTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      const d = new Date(tx.date);
      const y = d.getFullYear();
      const m = d.getMonth();
      return viewMode === "yearly" ? y === selectedYear : y === selectedYear && m === selectedMonth;
    });
  }, [transactions, viewMode, selectedYear, selectedMonth]);

  const buildExportPayload = () => {
    const periodTitle =
      viewMode === "yearly"
        ? `ปี พ.ศ. ${selectedYear + 543} (มกราคม – ธันวาคม)`
        : `เดือน${MONTHS_FULL[selectedMonth]} พ.ศ. ${selectedYear + 543}`;
    const periodFileSlug =
      viewMode === "yearly"
        ? `${selectedYear}`
        : `${selectedYear}-${String(selectedMonth + 1).padStart(2, "0")}`;

    return {
      viewMode,
      selectedYear,
      selectedMonth,
      periodTitle,
      periodFileSlug,
      userEmail: user?.email,
      periodIncome: report.periodIncome,
      periodExpense: report.periodExpense,
      netBalance: report.netBalance,
      savingsRate: report.savingsRate,
      periodTxCount: report.periodTxCount,
      groupMap: report.groupMap,
      yearlyData: report.yearlyData,
      sortedIncomeCategories: report.sortedIncomeCategories,
      sortedExpenseCategories: report.sortedExpenseCategories,
      periodTransactions,
      accounts,
      outstandingLends,
    };
  };

  const handleExportExcel = () => {
    exportReportToExcel(buildExportPayload());
    toast.success("ดาวน์โหลดไฟล์ Excel (.xlsx) แล้ว");
  };

  const handleExportPdf = () => {
    exportReportToPdf(buildExportPayload());
    toast.success("เปิดหน้าต่างพิมพ์ / บันทึกเป็น PDF แล้ว");
  };

  const handleExportCSV = () => {
    const lines: string[] = [];
    const periodLabel =
      viewMode === "yearly"
        ? `ปี_${selectedYear}`
        : `${MONTHS_FULL[selectedMonth]}_${selectedYear}`;

    lines.push("สรุปรายงานการเงิน," + periodLabel);
    lines.push(`รายรับรวม,${Math.round(report.periodIncome)}`);
    lines.push(`รายจ่ายรวม,${Math.round(report.periodExpense)}`);
    lines.push(`กระแสเงินสดสุทธิ,${Math.round(report.netBalance)}`);
    lines.push(
      `อัตราการออม (%),${report.savingsRate !== null ? report.savingsRate.toFixed(1) : "0"}`
    );
    lines.push("");

    if (viewMode === "yearly") {
      lines.push("เดือน,รายรับ,รายจ่าย,สุทธิ,อัตราการออม (%)");
      report.yearlyData.forEach((m) => {
        lines.push(
          `${m.fullMonth},${Math.round(m.income)},${Math.round(m.expense)},${Math.round(m.balance)},${
            m.savingsRate !== null ? m.savingsRate.toFixed(1) : ""
          }`
        );
      });
      lines.push("");
    }

    lines.push("ประเภท,หมวดหมู่,จำนวนรายการ,ยอดรวม,สัดส่วน (%)");
    report.sortedIncomeCategories.forEach((c) => {
      lines.push(`รายรับ,"${c.name}",${c.count},${Math.round(c.value)},${c.share.toFixed(1)}`);
    });
    report.sortedExpenseCategories.forEach((c) => {
      lines.push(`รายจ่าย,"${c.name}",${c.count},${Math.round(c.value)},${c.share.toFixed(1)}`);
    });

    const csvContent = "\uFEFF" + lines.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `kebhom-report-${periodLabel}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const YEARS = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
        กำลังโหลด...
      </div>
    );
  }

  const periodSubtitle =
    viewMode === "yearly"
      ? `สรุปผลประกอบการปี พ.ศ. ${selectedYear + 543} (ม.ค. – ธ.ค.)`
      : `สรุปผลประกอบการเดือน${MONTHS_FULL[selectedMonth]} พ.ศ. ${selectedYear + 543}`;

  const compareLabel = viewMode === "yearly" ? "เทียบปีก่อน" : "เทียบเดือนก่อน";

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 md:pb-10 p-3 sm:p-4 md:p-8 transition-colors font-sans">
      <div className="w-full space-y-5 md:space-y-6">
        <AppHeader
          title="รายงานเชิงลึก"
          subtitle={periodSubtitle}
          icon={<PieChartIcon className="w-4 h-4" />}
          actions={
            <div className="flex gap-1.5 items-center flex-wrap justify-end">
              <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as "monthly" | "yearly")}>
                <TabsList className="h-9">
                  <TabsTrigger value="monthly" className="text-xs px-2.5">
                    รายเดือน
                  </TabsTrigger>
                  <TabsTrigger value="yearly" className="text-xs px-2.5">
                    รายปี
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              {viewMode === "monthly" && (
                <Select
                  value={selectedMonth.toString()}
                  onValueChange={(val) => setSelectedMonth(parseInt(val, 10))}
                >
                  <SelectTrigger className="w-[95px] sm:w-[118px] h-9 bg-background text-xs sm:text-sm">
                    <SelectValue placeholder="เดือน" />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTHS_FULL.map((m, i) => (
                      <SelectItem key={i} value={i.toString()}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Select
                value={selectedYear.toString()}
                onValueChange={(val) => setSelectedYear(parseInt(val, 10))}
              >
                <SelectTrigger className="w-[76px] sm:w-[88px] h-9 bg-background text-xs sm:text-sm">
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
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={loadingData || report.periodTxCount === 0}
                    className="h-9 px-2.5 text-xs gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>ส่งออก</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem onClick={handleExportPdf} className="gap-2 cursor-pointer">
                    <FileText className="w-4 h-4 text-rose-500" />
                    <span>รายงาน PDF (พร้อมพิมพ์)</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleExportExcel} className="gap-2 cursor-pointer">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    <span>ไฟล์ Excel (.xlsx)</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleExportCSV} className="gap-2 cursor-pointer">
                    <Download className="w-4 h-4 text-muted-foreground" />
                    <span>ไฟล์ CSV</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          }
        />

        {/* KPI Overview Strip */}
        <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">รายรับรวม</span>
                <TrendingUp className="w-4 h-4 text-emerald-500" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatBaht(report.periodIncome, report.periodIncome > 0)}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs">
                    {report.incomeDiffPercent !== null ? (
                      <span
                        className={`inline-flex items-center gap-0.5 font-medium tabular-nums ${
                          report.incomeDiffPercent > 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : report.incomeDiffPercent < 0
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-muted-foreground"
                        }`}
                      >
                        {report.incomeDiffPercent > 0 ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : report.incomeDiffPercent < 0 ? (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        ) : (
                          <Minus className="w-3.5 h-3.5" />
                        )}
                        {Math.abs(report.incomeDiffPercent).toFixed(1)}%
                      </span>
                    ) : null}
                    <span className="text-muted-foreground truncate">
                      {report.prevIncome > 0 ? compareLabel : "ยังไม่มีข้อมูลเปรียบเทียบ"}
                    </span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">รายจ่ายรวม</span>
                <TrendingDown className="w-4 h-4 text-rose-500" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-rose-600 dark:text-rose-400">
                    {report.periodExpense > 0 ? `-${formatBaht(report.periodExpense)}` : "฿0"}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs">
                    {report.expenseDiffPercent !== null ? (
                      <span
                        className={`inline-flex items-center gap-0.5 font-medium tabular-nums ${
                          report.expenseDiffPercent > 0
                            ? "text-rose-600 dark:text-rose-400"
                            : report.expenseDiffPercent < 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-muted-foreground"
                        }`}
                      >
                        {report.expenseDiffPercent > 0 ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : report.expenseDiffPercent < 0 ? (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        ) : (
                          <Minus className="w-3.5 h-3.5" />
                        )}
                        {Math.abs(report.expenseDiffPercent).toFixed(1)}%
                      </span>
                    ) : null}
                    <span className="text-muted-foreground truncate">
                      {report.prevExpense > 0 ? compareLabel : "ยังไม่มีข้อมูลเปรียบเทียบ"}
                    </span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">กระแสเงินสดสุทธิ<HelpTip title="กระแสเงินสดสุทธิ" content="ส่วนต่างระหว่างรายรับรวมกับรายจ่ายรวมในช่วงเวลาที่เลือก ค่าเป็นบวกหมายถึงมีเงินเหลือเก็บหรือลงทุนเพิ่ม" align="start" /></span>
                <Wallet className="w-4 h-4 text-muted-foreground" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div
                    className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
                      report.netBalance >= 0
                        ? "text-foreground"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {formatBaht(report.netBalance, true)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    เฉลี่ย {formatBaht(report.avgNetPerUnit, true)} /{" "}
                    {viewMode === "yearly" ? "เดือน" : "วัน"}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">อัตราการออม<HelpTip title="อัตราการออม" content="เปอร์เซ็นต์ของรายรับที่เหลือเก็บหลังหักรายจ่ายทั้งหมดในช่วงเวลาที่เลือก ยิ่งสูงยิ่งช่วยให้ถึงเป้าหมายการเงินเร็วขึ้น" align="end" /></span>
                <PiggyBank className="w-4 h-4 text-muted-foreground" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div
                    className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
                      report.savingsRate === null
                        ? "text-foreground"
                        : report.savingsRate >= 20
                          ? "text-emerald-600 dark:text-emerald-400"
                          : report.savingsRate >= 0
                            ? "text-foreground"
                            : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {report.savingsRate !== null ? `${report.savingsRate.toFixed(1)}%` : "—"}
                  </div>
                  <div className="space-y-1.5">
                    <Progress
                      value={
                        report.savingsRate !== null
                          ? Math.min(100, Math.max(0, report.savingsRate))
                          : 0
                      }
                      className="h-1.5"
                      indicatorClassName={
                        report.savingsRate !== null && report.savingsRate >= 20
                          ? "bg-emerald-500"
                          : report.savingsRate !== null && report.savingsRate >= 0
                            ? "bg-amber-500"
                            : "bg-rose-500"
                      }
                    />
                    <p className="text-xs text-muted-foreground tabular-nums truncate">
                      {report.periodTxCount.toLocaleString("th-TH")} รายการใน
                      {viewMode === "yearly" ? "ปีนี้" : "เดือนนี้"}
                    </p>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Expense Structure Breakdown */}
        <section>
          <Card className="shadow-none">
            <CardHeader className="p-4 sm:p-5 pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-primary shrink-0" />
                  <div>
                    <CardTitle className="text-base font-semibold inline-flex items-center gap-1.5">โครงสร้างรายจ่าย 4 กลุ่ม<HelpTip title="โครงสร้างรายจ่าย 4 กลุ่ม" content="จัดกลุ่มรายจ่ายตามหลัก 50/30/20 ได้แก่ ค่าใช้จ่ายจำเป็น (Needs) ค่าใช้จ่ายตามใจ (Wants) การออม/ลงทุน (Savings) และหนี้สิน (Debt)" align="start" /></CardTitle>
                    <CardDescription className="text-xs">
                      สัดส่วนการจัดสรรรายจ่ายเทียบกับยอดรายจ่ายทั้งหมด
                    </CardDescription>
                  </div>
                </div>
                {!loadingData && (
                  <Badge
                    variant="outline"
                    className={`w-fit text-xs font-semibold tabular-nums ${
                      report.netBalance >= 0
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                        : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
                    }`}
                  >
                    คงเหลือสุทธิ {formatBaht(report.netBalance, true)}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 pt-0 space-y-4">
              {loadingData ? (
                <Skeleton className="h-20 w-full" />
              ) : (
                <>
                  {/* Stacked distribution bar */}
                  <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden flex">
                    {report.periodExpense > 0 &&
                      EXPENSE_GROUPS_META.map((group) => {
                        const amount = report.groupMap[group.key] || 0;
                        const pct = (amount / report.periodExpense) * 100;
                        if (pct <= 0) return null;
                        return (
                          <div
                            key={group.key}
                            className={`${group.barClass} h-full transition-all duration-500`}
                            style={{ width: `${pct}%` }}
                            title={`${group.label}: ${formatBaht(amount)} (${pct.toFixed(1)}%)`}
                          />
                        );
                      })}
                  </div>

                  {/* 4-column group metrics */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {EXPENSE_GROUPS_META.map((group) => {
                      const amount = report.groupMap[group.key] || 0;
                      const shareOfExpense =
                        report.periodExpense > 0 ? (amount / report.periodExpense) * 100 : 0;
                      const shareOfIncome =
                        report.periodIncome > 0 ? (amount / report.periodIncome) * 100 : null;
                      return (
                        <div
                          key={group.key}
                          className="rounded-lg border border-border/70 bg-muted/20 p-3 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-xs text-muted-foreground truncate">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${group.dotClass}`} />
                              <span className="truncate">{group.label}</span>
                            </span>
                            <span className="text-[11px] font-medium text-muted-foreground tabular-nums shrink-0">
                              {shareOfExpense.toFixed(0)}%
                            </span>
                          </div>
                          <div className="text-sm sm:text-base font-bold tabular-nums">
                            {formatBaht(amount)}
                          </div>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            {shareOfIncome !== null
                              ? `${shareOfIncome.toFixed(1)}% ของรายรับ`
                              : "ไม่มีรายรับเปรียบเทียบ"}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Charts & Top 5 Expenses */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <Card className="shadow-none xl:col-span-8">
            <CardHeader className="p-4 sm:p-5 pb-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-primary shrink-0" />
                  <div>
                    <CardTitle className="text-base font-semibold">
                      <span className="inline-flex items-center gap-1.5">แนวโน้มการเงินปี พ.ศ. {selectedYear + 543}<HelpTip title="แนวโน้มการเงินรายปี" content="กราฟเปรียบเทียบรายรับ รายจ่าย และเงินออมสุทธิรายเดือนตลอดทั้งปี เพื่อดูฤดูกาลใช้จ่ายและเดือนที่ออมได้มากที่สุด" align="start" /></span>
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {chartView === "income_expense"
                        ? "เปรียบเทียบรายรับและรายจ่ายตลอด 12 เดือน"
                        : chartView === "net_cashflow"
                          ? "กระแสเงินสดสุทธิ (รายรับ − รายจ่าย) ในแต่ละเดือน"
                          : "ยอดกระแสเงินสดสุทธิสะสมตั้งแต่ต้นปีถึงปลายปี"}
                    </CardDescription>
                  </div>
                </div>
                <Tabs value={chartView} onValueChange={(v) => setChartView(v as ChartView)}>
                  <TabsList className="h-8">
                    <TabsTrigger value="income_expense" className="text-xs h-6 px-2.5">
                      รับ–จ่าย
                    </TabsTrigger>
                    <TabsTrigger value="net_cashflow" className="text-xs h-6 px-2.5">
                      สุทธิรายเดือน
                    </TabsTrigger>
                    <TabsTrigger value="cumulative" className="text-xs h-6 px-2.5">
                      สะสมทั้งปี
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 pt-2">
              {loadingData ? (
                <Skeleton className="h-[320px] w-full" />
              ) : (
                <div className="h-[320px] w-full">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                    {chartView === "income_expense" ? (
                      <BarChart
                        data={report.yearlyData}
                        margin={{ top: 14, right: 8, left: -12, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="hsl(var(--border))"
                        />
                        <XAxis
                          dataKey="month"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                          dy={8}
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
                            name === "income" ? "รายรับ" : "รายจ่าย",
                          ]}
                          contentStyle={{
                            backgroundColor: "hsl(var(--card))",
                            color: "hsl(var(--foreground))",
                            borderRadius: "10px",
                            border: "1px solid hsl(var(--border))",
                            boxShadow: "0 8px 24px -4px rgb(0 0 0 / 0.12)",
                            fontSize: "12px",
                          }}
                          labelStyle={{
                            color: "hsl(var(--foreground))",
                            fontWeight: 600,
                            marginBottom: 4,
                          }}
                          cursor={{ fill: "hsl(var(--muted))", opacity: 0.45 }}
                        />
                        <Legend
                          formatter={(value) => (value === "income" ? "รายรับ" : "รายจ่าย")}
                          iconType="circle"
                          wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }}
                        />
                        <Bar
                          dataKey="income"
                          fill="#10b981"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={26}
                        />
                        <Bar
                          dataKey="expense"
                          fill="#f43f5e"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={26}
                        />
                      </BarChart>
                    ) : (
                      <AreaChart
                        data={report.yearlyData}
                        margin={{ top: 14, right: 8, left: -12, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="cashflowGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop
                              offset="5%"
                              stopColor={chartView === "net_cashflow" ? "#3b82f6" : "#10b981"}
                              stopOpacity={0.28}
                            />
                            <stop
                              offset="95%"
                              stopColor={chartView === "net_cashflow" ? "#3b82f6" : "#10b981"}
                              stopOpacity={0}
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="hsl(var(--border))"
                        />
                        <XAxis
                          dataKey="month"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                          dy={8}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                          tickFormatter={formatAxisBaht}
                        />
                        <ReferenceLine
                          y={0}
                          stroke="hsl(var(--muted-foreground))"
                          strokeOpacity={0.45}
                          strokeDasharray="3 3"
                        />
                        <Tooltip
                          formatter={(value: any) => [
                            formatBaht(Number(value), true),
                            chartView === "net_cashflow" ? "สุทธิรายเดือน" : "ยอดสุทธิสะสม",
                          ]}
                          contentStyle={{
                            backgroundColor: "hsl(var(--card))",
                            color: "hsl(var(--foreground))",
                            borderRadius: "10px",
                            border: "1px solid hsl(var(--border))",
                            boxShadow: "0 8px 24px -4px rgb(0 0 0 / 0.12)",
                            fontSize: "12px",
                          }}
                          labelStyle={{
                            color: "hsl(var(--foreground))",
                            fontWeight: 600,
                            marginBottom: 4,
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey={chartView === "net_cashflow" ? "balance" : "cumulative"}
                          stroke={chartView === "net_cashflow" ? "#3b82f6" : "#10b981"}
                          strokeWidth={2.5}
                          fillOpacity={1}
                          fill="url(#cashflowGradient)"
                        />
                      </AreaChart>
                    )}
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Top 5 Expenses */}
          <Card className="shadow-none xl:col-span-4 flex flex-col">
            <CardHeader className="p-4 sm:p-5 pb-2">
              <CardTitle className="text-base font-semibold">Top 5 หมวดรายจ่ายสูงสุด</CardTitle>
              <CardDescription className="text-xs">
                หมวดที่มียอดใช้จ่ายมากที่สุดใน{viewMode === "yearly" ? "ปีนี้" : "เดือนนี้"}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 flex-1 flex flex-col">
              {loadingData ? (
                <div className="p-4 sm:p-5 space-y-3">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Skeleton key={i} className="h-11 w-full" />
                  ))}
                </div>
              ) : report.topExpenses.length > 0 ? (
                <div className="divide-y divide-border/70">
                  {report.topExpenses.map((expense, idx) => (
                    <div key={expense.name} className="px-4 sm:px-5 py-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-5 h-5 rounded-md bg-muted text-muted-foreground text-[11px] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <span className="text-sm font-medium truncate">{expense.name}</span>
                        </div>
                        <span className="text-sm font-semibold tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                          {formatBaht(expense.value)}
                        </span>
                      </div>
                      <div className="pl-7 space-y-1">
                        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-rose-500/85 transition-all duration-300"
                            style={{ width: `${Math.min(100, Math.max(0, expense.share))}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                          <span>{expense.count} รายการ</span>
                          <span>{expense.share.toFixed(1)}% ของรายจ่ายรวม</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex-1 py-14 flex flex-col items-center justify-center text-muted-foreground text-xs gap-1">
                  <PieChartIcon className="w-8 h-8 opacity-25 mb-1" />
                  <p className="font-medium text-foreground">ไม่มีข้อมูลรายจ่าย</p>
                  <p>ยังไม่มีรายการรายจ่ายใน{viewMode === "yearly" ? "ปีนี้" : "เดือนนี้"}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Category Breakdowns */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="shadow-none">
            <CardHeader className="p-4 sm:p-5 pb-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-semibold">รายรับตามหมวดหมู่</CardTitle>
                  <CardDescription className="text-xs">
                    {report.sortedIncomeCategories.length} หมวดหมู่
                  </CardDescription>
                </div>
                {!loadingData && (
                  <span className="text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatBaht(report.periodIncome, report.periodIncome > 0)}
                  </span>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {loadingData ? (
                <div className="p-4 sm:p-5 space-y-3">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-11 w-full" />
                  ))}
                </div>
              ) : report.sortedIncomeCategories.length > 0 ? (
                <div className="divide-y divide-border/70">
                  {report.sortedIncomeCategories.map((item) => (
                    <div key={item.name} className="px-4 sm:px-5 py-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-medium truncate">{item.name}</span>
                          <span className="text-[11px] text-muted-foreground tabular-nums shrink-0">
                            ({item.count})
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                          <span className="text-xs text-muted-foreground">
                            {item.share.toFixed(1)}%
                          </span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400 min-w-[76px] text-right">
                            +{formatBaht(item.value)}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500/85 transition-all duration-300"
                          style={{ width: `${Math.min(100, Math.max(0, item.share))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-12 text-center text-muted-foreground text-xs">
                  ไม่มีรายรับใน{viewMode === "yearly" ? "ปีนี้" : "เดือนนี้"}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardHeader className="p-4 sm:p-5 pb-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-semibold">รายจ่ายตามหมวดหมู่</CardTitle>
                  <CardDescription className="text-xs">
                    {report.sortedExpenseCategories.length} หมวดหมู่
                  </CardDescription>
                </div>
                {!loadingData && (
                  <span className="text-sm font-bold tabular-nums text-rose-600 dark:text-rose-400">
                    {report.periodExpense > 0 ? `-${formatBaht(report.periodExpense)}` : "฿0"}
                  </span>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {loadingData ? (
                <div className="p-4 sm:p-5 space-y-3">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-11 w-full" />
                  ))}
                </div>
              ) : report.sortedExpenseCategories.length > 0 ? (
                <div className="divide-y divide-border/70">
                  {report.sortedExpenseCategories.map((item) => (
                    <div key={item.name} className="px-4 sm:px-5 py-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-medium truncate">{item.name}</span>
                          <span className="text-[11px] text-muted-foreground tabular-nums shrink-0">
                            ({item.count})
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                          <span className="text-xs text-muted-foreground">
                            {item.share.toFixed(1)}%
                          </span>
                          <span className="font-semibold text-rose-600 dark:text-rose-400 min-w-[76px] text-right">
                            -{formatBaht(item.value)}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-rose-500/85 transition-all duration-300"
                          style={{ width: `${Math.min(100, Math.max(0, item.share))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-12 text-center text-muted-foreground text-xs">
                  ไม่มีรายจ่ายใน{viewMode === "yearly" ? "ปีนี้" : "เดือนนี้"}
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Monthly Summary Table (Yearly Mode) */}
        {viewMode === "yearly" && (
          <section>
            <Card className="shadow-none">
              <CardHeader className="p-4 sm:p-5 pb-2">
                <div className="flex items-center gap-2">
                  <CalendarRange className="w-4 h-4 text-primary shrink-0" />
                  <div>
                    <CardTitle className="text-base font-semibold">
                      ตารางสรุปผลรายเดือน ปี พ.ศ. {selectedYear + 543}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      คลิกที่แถวของแต่ละเดือนเพื่อเจาะดูรายละเอียดรายเดือน
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {loadingData ? (
                  <div className="p-4 sm:p-5">
                    <Skeleton className="h-64 w-full" />
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="h-10 px-4 sm:px-5 text-xs">เดือน</TableHead>
                        <TableHead className="h-10 px-3 text-right text-xs">รายรับ</TableHead>
                        <TableHead className="h-10 px-3 text-right text-xs">รายจ่าย</TableHead>
                        <TableHead className="h-10 px-3 text-right text-xs">สุทธิ</TableHead>
                        <TableHead className="h-10 px-4 sm:px-5 text-right text-xs">
                          อัตราการออม
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.yearlyData.map((row) => {
                        const hasData = row.income > 0 || row.expense > 0;
                        return (
                          <TableRow
                            key={row.monthIndex}
                            onClick={() => {
                              setSelectedMonth(row.monthIndex);
                              setViewMode("monthly");
                            }}
                            className={`cursor-pointer ${!hasData ? "opacity-50" : ""}`}
                          >
                            <TableCell className="py-2.5 px-4 sm:px-5 font-medium text-xs sm:text-sm">
                              <span className="inline-flex items-center gap-1">
                                {row.fullMonth}
                                <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60" />
                              </span>
                            </TableCell>
                            <TableCell className="py-2.5 px-3 text-right tabular-nums text-xs sm:text-sm text-emerald-600 dark:text-emerald-400">
                              {row.income > 0 ? formatBaht(row.income) : "—"}
                            </TableCell>
                            <TableCell className="py-2.5 px-3 text-right tabular-nums text-xs sm:text-sm text-rose-600 dark:text-rose-400">
                              {row.expense > 0 ? formatBaht(row.expense) : "—"}
                            </TableCell>
                            <TableCell
                              className={`py-2.5 px-3 text-right tabular-nums font-medium text-xs sm:text-sm ${
                                !hasData
                                  ? "text-muted-foreground"
                                  : row.balance >= 0
                                    ? "text-foreground"
                                    : "text-rose-600 dark:text-rose-400"
                              }`}
                            >
                              {hasData ? formatBaht(row.balance, true) : "—"}
                            </TableCell>
                            <TableCell className="py-2.5 px-4 sm:px-5 text-right tabular-nums text-xs sm:text-sm">
                              {row.savingsRate !== null ? (
                                <Badge
                                  variant="outline"
                                  className={`text-[11px] font-medium tabular-nums ${
                                    row.savingsRate >= 20
                                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                                      : row.savingsRate >= 0
                                        ? "bg-muted text-foreground"
                                        : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
                                  }`}
                                >
                                  {row.savingsRate.toFixed(1)}%
                                </Badge>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                    <TableFooter>
                      <TableRow>
                        <TableCell className="py-3 px-4 sm:px-5 font-semibold text-xs sm:text-sm">
                          รวมทั้งปี
                        </TableCell>
                        <TableCell className="py-3 px-3 text-right tabular-nums font-semibold text-xs sm:text-sm text-emerald-600 dark:text-emerald-400">
                          {formatBaht(report.periodIncome)}
                        </TableCell>
                        <TableCell className="py-3 px-3 text-right tabular-nums font-semibold text-xs sm:text-sm text-rose-600 dark:text-rose-400">
                          {formatBaht(report.periodExpense)}
                        </TableCell>
                        <TableCell
                          className={`py-3 px-3 text-right tabular-nums font-bold text-xs sm:text-sm ${
                            report.netBalance >= 0
                              ? "text-foreground"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {formatBaht(report.netBalance, true)}
                        </TableCell>
                        <TableCell className="py-3 px-4 sm:px-5 text-right tabular-nums font-semibold text-xs sm:text-sm">
                          {report.savingsRate !== null ? `${report.savingsRate.toFixed(1)}%` : "—"}
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                  </Table>
                )}
              </CardContent>
            </Card>
          </section>
        )}

        {/* Outstanding Lends Section */}
        {outstandingLends.length > 0 && (
          <section>
            <Card className="shadow-none">
              <CardHeader className="p-4 sm:p-5 pb-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-violet-500 shrink-0" />
                    <div>
                      <CardTitle className="text-base font-semibold">รายการให้ยืมคงค้าง</CardTitle>
                      <CardDescription className="text-xs">
                        ยอดค้างรับทั้งหมด {outstandingLends.length} รายการ (ไม่รวมรายการที่ยกหนี้แล้ว)
                      </CardDescription>
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className="bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/20 font-semibold tabular-nums"
                  >
                    รวม {formatBaht(totalOutstandingLend)}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 pt-0">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {outstandingLends.map((lend) => (
                    <div
                      key={lend.note}
                      className="flex justify-between items-center rounded-lg border border-border/70 bg-muted/20 p-3.5 gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="font-semibold text-sm truncate">{lend.note}</p>
                        <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span className="truncate">ล่าสุด {formatThaiDate(lend.latestDate)}</span>
                        </p>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        <p className="font-bold text-sm sm:text-base tabular-nums text-violet-600 dark:text-violet-400">
                          {formatBaht(lend.balance)}
                        </p>
                        <p className="text-[10px] text-muted-foreground tabular-nums">
                          ยืม {formatBaht(lend.totalLent)} · คืน {formatBaht(lend.totalReceived)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </section>
        )}
      </div>
    </div>
  );
}
