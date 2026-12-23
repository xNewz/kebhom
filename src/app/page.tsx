"use client";

import { credited } from "@/lib/payoff";
import { SpendingPlan } from "@/components/SpendingPlan";
import { TransactionImage } from "@/components/TransactionImage";
import { dailyLimit, spending } from "@/lib/money";
import { cycleRange, getCurrentCycleMonthYear } from "@/lib/cycle";
import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { useReserve } from "@/hooks/useReserve";
import { DebtCalendar } from "@/components/DebtCalendar";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { db } from "@/lib/firebase";
import {
  collection,
  deleteDoc,
  doc,
  addDoc,
  updateDoc,
  setDoc,
} from "firebase/firestore";
import type { Transaction, Account, BudgetQuotaMode } from "@/types";
import {
  EXPENSE_CATEGORY_GROUPS,
  EXTENDED_BANK_LISTS,
  isLendingExpense,
  isLendingIncome,
  isLendingTransaction,
} from "@/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Plus,
  PlusCircle,
  TrendingUp,
  TrendingDown,
  Wallet,
  MoreVertical,
  Edit2,
  Trash2,
  Download,
  CreditCard,
  ArrowRight,
  Target,
  BarChart2,
  Users,
  Clock,
  Eye,
  EyeOff,
  History,
  HeartHandshake,
  ChevronDown,
  Layers,
  PiggyBank,
  SlidersHorizontal,
  Search,
  Hash,
  X,
} from "lucide-react";
import { QuickTemplatesBar } from "@/components/QuickTemplatesBar";
import { TransactionModal } from "@/components/TransactionModal";
import { TransactionDetailsModal } from "@/components/TransactionDetailsModal";
import { TransactionIcon } from "@/components/TransactionIcon";
import { TransactionAmount } from "@/components/TransactionAmount";
import { AccountModal } from "@/components/AccountModal";
import { BudgetModal } from "@/components/BudgetModal";
import { LendingHistoryModal } from "@/components/LendingHistoryModal";
import { ProfileModal } from "@/components/ProfileModal";
import { ClearDataModal } from "@/components/ClearDataModal";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { ModeToggle } from "@/components/ModeToggle";
import { HelpTip } from "@/components/HelpTip";
import { format } from "date-fns";
import { formatThaiDate } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { LendReminderBell, LendReminderBanner } from "@/components/LendReminders";
import {
  computeLendReminders,
  describeReminder,
  DEFAULT_LEND_REMINDER_DAYS,
} from "@/lib/lendReminders";
import { getLendingIncomeExcessMap } from "@/lib/lendingIncome";

const PIE_COLORS = ["#10b981", "#3b82f6", "#8b5cf6", "#f59e0b", "#f43f5e", "#06b6d4", "#64748b"];

const EXPENSE_GROUPS_META = [
  { key: "รายจ่ายคงที่", label: "รายจ่ายคงที่", barClass: "bg-rose-500", dotClass: "bg-rose-500" },
  { key: "รายจ่ายผันแปร", label: "รายจ่ายผันแปร", barClass: "bg-amber-500", dotClass: "bg-amber-500" },
  { key: "เงินออม/เงินลงทุน", label: "ออม / ลงทุน", barClass: "bg-blue-500", dotClass: "bg-blue-500" },
  { key: "เงินผ่อนหนี้", label: "ผ่อนหนี้", barClass: "bg-violet-500", dotClass: "bg-violet-500" },
] as const;

type MobileChartTab = "pie" | "bar";
type ViewMode = "calendar" | "cycle";

function formatBaht(value: number, withSign = false): string {
  const abs = Math.abs(Math.round(value)).toLocaleString("th-TH");
  if (!withSign) return `฿${abs}`;
  if (value > 0) return `+฿${abs}`;
  if (value < 0) return `-฿${abs}`;
  return `฿${abs}`;
}

function formatAxisBaht(val: number): string {
  if (val >= 1_000_000) return `฿${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `฿${(val / 1_000).toFixed(val % 1_000 === 0 ? 0 : 1)}k`;
  return `฿${val}`;
}

export default function Dashboard() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  const { transactions, accounts, debts, userSettings, ready } = useFinanceData();
  const reserve = useReserve();
  const loadingTxs = !ready.transactions;
  const loadingAccs = !ready.accounts;
  const settingsLoaded = ready.settings;

  const [transactionToEdit, setTransactionToEdit] = useState<Transaction | undefined>(undefined);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [scanMode, setScanMode] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    const action = url.searchParams.get("widget");
    if (action === "add" || action === "scan") {
      sessionStorage.setItem("widgetAction", action);
      url.searchParams.delete("widget");
      window.history.replaceState(window.history.state, "", url);
    }
    window.__kebhomOpenAction = (act: "add" | "scan") => {
      setTransactionToEdit(undefined);
      setScanMode(act === "scan");
      setIsModalOpen(true);
    };
    if (!user) return () => { delete window.__kebhomOpenAction; };
    const pending = sessionStorage.getItem("widgetAction");
    if (pending === "add" || pending === "scan") {
      sessionStorage.removeItem("widgetAction");
      setScanMode(pending === "scan");
      setIsModalOpen(true);
    }
    return () => { delete window.__kebhomOpenAction; };
  }, [user]);

  // Auto-pair widget when running inside the native Kebhom WebView app
  useEffect(() => {
    if (!user || !window.webkit?.messageHandlers?.kebhom || !window.__kebhomNeedsPair) return;
    window.__kebhomNeedsPair = false;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/widget?action=issue", {
          method: "POST",
          headers: { Authorization: "Bearer " + (await user.getIdToken()) },
        });
        if (!res.ok || cancelled) return;
        const { code } = await res.json();
        window.webkit?.messageHandlers?.kebhom?.postMessage({
          type: "pair",
          origin: location.origin,
          code,
        });
      } catch {
        // Non-fatal: user can still manage widget from settings
      }
    })();
    return () => { cancelled = true; };
  }, [user]);

  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isLendingHistoryOpen, setIsLendingHistoryOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isClearDataModalOpen, setIsClearDataModalOpen] = useState(false);
  const [transactionToView, setTransactionToView] = useState<Transaction | undefined>(undefined);
  const [accountToEdit, setAccountToEdit] = useState<Account | undefined>(undefined);
  const [txIdToDelete, setTxIdToDelete] = useState<string | null>(null);
  const [accountIdToDelete, setAccountIdToDelete] = useState<string | null>(null);



  const [hasSetInitialCycle, setHasSetInitialCycle] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("cycle");
  const [budgetQuotaMode, setBudgetQuotaMode] = useState<BudgetQuotaMode>("reserved");

  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [currentPage, setCurrentPage] = useState(1);
  const [tableDateFilter, setTableDateFilter] = useState<string | "all">("all");
  const [tableAccountFilter, setTableAccountFilter] = useState<string | "all">("all");
  const [tableTypeFilter, setTableTypeFilter] = useState<"all" | "expense" | "income" | "transfer">("all");
  const [tableCategoryFilter, setTableCategoryFilter] = useState<string | "all">("all");
  const [tableTagFilter, setTableTagFilter] = useState<string | "all">("all");
  const [tableSearch, setTableSearch] = useState("");
  const ITEMS_PER_PAGE = 10;
  const [hideBalance, setHideBalance] = useState<boolean>(false);
  const [mobileChartsOpen, setMobileChartsOpen] = useState(false);
  const [mobileChartTab, setMobileChartTab] = useState<MobileChartTab>("pie");
  const [isDesktop, setIsDesktop] = useState<boolean | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("hideBalance");
    if (saved) setHideBalance(saved === "true");
    const savedMode = localStorage.getItem("viewMode");
    if (savedMode === "calendar" || savedMode === "cycle") {
      setViewMode(savedMode as ViewMode);
    }
    const savedBudgetMode = localStorage.getItem("budgetQuotaMode");
    if (savedBudgetMode === "reserved" || savedBudgetMode === "budget") {
      setBudgetQuotaMode(savedBudgetMode);
    }
  }, []);

  useEffect(() => {
    if (!settingsLoaded) return;
    const remoteMode = userSettings?.budgetQuotaMode;
    if (remoteMode === "reserved" || remoteMode === "budget") {
      setBudgetQuotaMode(remoteMode);
      localStorage.setItem("budgetQuotaMode", remoteMode);
    } else if (user) {
      const savedLocal = localStorage.getItem("budgetQuotaMode");
      if (savedLocal === "reserved" || savedLocal === "budget") {
        setDoc(
          doc(db, "settings", user.uid),
          { budgetQuotaMode: savedLocal, updatedAt: Date.now() },
          { merge: true }
        ).catch((err) => console.error("Error migrating budgetQuotaMode:", err));
      }
    }
  }, [settingsLoaded, user, userSettings?.budgetQuotaMode]);

  const handleBudgetQuotaModeChange = (mode: BudgetQuotaMode) => {
    setBudgetQuotaMode(mode);
    localStorage.setItem("budgetQuotaMode", mode);
    if (!user) return;
    setDoc(
      doc(db, "settings", user.uid),
      { budgetQuotaMode: mode, updatedAt: Date.now() },
      { merge: true }
    ).catch((err) => {
      console.error("Error saving budgetQuotaMode:", err);
      toast.error("บันทึกโหมดงบประมาณไม่สำเร็จ");
    });
  };

  const toggleHideBalance = () => {
    const newValue = !hideBalance;
    setHideBalance(newValue);
    localStorage.setItem("hideBalance", newValue.toString());
  };

  useEffect(() => {
    setTableDateFilter("all");
    setTableCategoryFilter("all");
    setTableTagFilter("all");
    setCurrentPage(1);
  }, [selectedMonth, selectedYear]);

  const resetTableFilters = () => {
    setTableDateFilter("all");
    setTableAccountFilter("all");
    setTableTypeFilter("all");
    setTableCategoryFilter("all");
    setTableTagFilter("all");
    setTableSearch("");
    setCurrentPage(1);
  };

  useEffect(() => {
    if (settingsLoaded && !hasSetInitialCycle) {
      const today = new Date();
      const savedMode = localStorage.getItem("viewMode") as ViewMode | null;
      const initialMode = savedMode || "cycle";
      const payday = initialMode === "calendar" ? 1 : userSettings?.paydayDate || 1;
      const cycle = getCurrentCycleMonthYear(today, payday);
      if (selectedMonth !== cycle.month || selectedYear !== cycle.year) {
        setSelectedMonth(cycle.month);
        setSelectedYear(cycle.year);
      }
      setHasSetInitialCycle(true);
    }
  }, [settingsLoaded, userSettings, hasSetInitialCycle, selectedMonth, selectedYear]);



  const actualPayday = userSettings?.paydayDate || 1;
  const paydayDate = viewMode === "calendar" ? 1 : actualPayday;
  const { start: cycleStartDate, end: cycleEndDate } = cycleRange(selectedYear, selectedMonth, paydayDate);

  const filteredTransactions = transactions.filter((t) => {
    const d = new Date(t.date);
    return d >= cycleStartDate && d <= cycleEndDate;
  });

  const daysInMonth = Math.max(
    1,
    Math.round((cycleEndDate.getTime() - cycleStartDate.getTime()) / (1000 * 60 * 60 * 24))
  );

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    filteredTransactions.forEach((t) => {
      if (t.category) set.add(t.category);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, "th"));
  }, [filteredTransactions]);

  const availableTags = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredTransactions.forEach((t) => {
      t.tags?.forEach((tag) => {
        counts[tag] = (counts[tag] || 0) + 1;
      });
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([tag, count]) => ({ tag, count }));
  }, [filteredTransactions]);

  const normalizedSearch = tableSearch.trim().toLowerCase();
  const transactionsForTable = filteredTransactions.filter((t) => {
    if (tableDateFilter !== "all" && format(new Date(t.date), "yyyy-MM-dd") !== tableDateFilter) {
      return false;
    }
    if (
      tableAccountFilter !== "all" &&
      t.accountId !== tableAccountFilter &&
      t.toAccountId !== tableAccountFilter
    ) {
      return false;
    }
    if (tableTypeFilter !== "all" && t.type !== tableTypeFilter) {
      return false;
    }
    if (tableCategoryFilter !== "all" && t.category !== tableCategoryFilter) {
      return false;
    }
    if (tableTagFilter !== "all" && !(t.tags || []).includes(tableTagFilter)) {
      return false;
    }
    if (normalizedSearch) {
      const haystack = [
        t.category,
        t.note || "",
        ...(t.tags || []).map((tag) => `#${tag} ${tag}`),
        t.amount.toString(),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(normalizedSearch)) return false;
    }
    return true;
  });

  const hasActiveTableFilters =
    tableDateFilter !== "all" ||
    tableAccountFilter !== "all" ||
    tableTypeFilter !== "all" ||
    tableCategoryFilter !== "all" ||
    tableTagFilter !== "all" ||
    normalizedSearch.length > 0;

  const paginatedTransactions = transactionsForTable.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );
  const totalPages = Math.ceil(transactionsForTable.length / ITEMS_PER_PAGE);

  const lendingExcessMap = useMemo(() => getLendingIncomeExcessMap(transactions), [transactions]);

  const filteredTableTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    transactionsForTable.forEach((t) => {
      if (t.type === "income") {
        if (!isLendingIncome(t)) income += t.amount;
        else income += lendingExcessMap.get(t.id) || 0;
      } else if (t.type === "expense" && !isLendingExpense(t)) {
        expense += t.amount;
      }
    });
    return { income, expense };
  }, [transactionsForTable, lendingExcessMap]);

  const totalIncome = filteredTransactions.reduce((acc, t) => {
    if (t.type !== "income") return acc;
    if (!isLendingIncome(t)) return acc + t.amount;
    const excess = lendingExcessMap.get(t.id) || 0;
    return acc + excess;
  }, 0);

  const totalExpense = filteredTransactions.reduce((sum,t)=>sum+spending(t),0);

  const incomeTxCount = filteredTransactions.filter((t) => {
    if (t.type !== "income") return false;
    if (!isLendingIncome(t)) return true;
    return (lendingExcessMap.get(t.id) || 0) > 0;
  }).length;

  const expenseTxCount = filteredTransactions.filter(
    (t) => t.type === "expense" && !isLendingExpense(t)
  ).length;

  const allTimeIncome = transactions
    .filter((t) => t.type === "income")
    .reduce((acc, t) => acc + t.amount, 0);
  const allTimeExpense = transactions
    .filter((t) => t.type === "expense")
    .reduce((acc, t) => acc + t.amount, 0);
  const totalInitialBalances = accounts.reduce((acc, a) => acc + a.initialBalance, 0);
  const overallBalance =
    Math.round((totalInitialBalances + allTimeIncome - allTimeExpense + Number.EPSILON) * 100) /
    100;

  const totalOutstandingDebt = debts.reduce((sum, d) => {
    const paidTxs = transactions.filter((t) => t.debtId === d.id && t.type === "expense");
    const totalPaid = paidTxs.reduce((acc, t) => acc + credited(t,!!d.installments?.length), 0);
    return sum + Math.max(0, d.remainingAmount - totalPaid);
  }, 0);

  const expensesByCategory = filteredTransactions
    .filter((t) => t.type === "expense" && !isLendingExpense(t))
    .reduce(
      (acc, t) => {
        acc[t.category] = (acc[t.category] || 0) + t.amount;
        return acc;
      },
      {} as Record<string, number>
    );

  const categoryBudgetItems = useMemo(() => {
    const budgets = userSettings?.categoryBudgets;
    if (!budgets) return [];
    return Object.entries(budgets)
      .filter(([, cap]) => cap > 0)
      .map(([category, cap]) => {
        const spent = expensesByCategory[category] || 0;
        const pct = (spent / cap) * 100;
        return { category, cap, spent, pct, remaining: cap - spent };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [userSettings?.categoryBudgets, expensesByCategory]);

  const pieChartData = Object.keys(expensesByCategory)
    .map((key) => ({
      name: key,
      value: expensesByCategory[key],
      share: totalExpense > 0 ? (expensesByCategory[key] / totalExpense) * 100 : 0,
    }))
    .sort((a, b) => b.value - a.value);

  const categoryToGroup: Record<string, string> = {};
  Object.entries(EXPENSE_CATEGORY_GROUPS).forEach(([group, cats]) => {
    cats.forEach((c) => {
      categoryToGroup[c] = group;
    });
  });

  const expensesByBucket = filteredTransactions
    .filter((t) => t.type === "expense" && !isLendingExpense(t))
    .reduce(
      (acc, t) => {
        const group = categoryToGroup[t.category] || "รายจ่ายผันแปร";
        acc[group] = (acc[group] || 0) + t.amount;
        return acc;
      },
      {} as Record<string, number>
    );

  const fixedExp = expensesByBucket["รายจ่ายคงที่"] || 0;
  const variableExp = expensesByBucket["รายจ่ายผันแปร"] || 0;
  const savingExp = expensesByBucket["เงินออม/เงินลงทุน"] || 0;
  const debtExp = expensesByBucket["เงินผ่อนหนี้"] || 0;
  const netBalanceMonthly = totalIncome - (fixedExp + variableExp + savingExp + debtExp);
  const savingsRateMonthly = totalIncome > 0 ? (netBalanceMonthly / totalIncome) * 100 : null;

  const dailyData = Array.from({ length: daysInMonth }, (_, i) => {
    const d = new Date(cycleStartDate);
    d.setDate(d.getDate() + i);
    return { day: d.getDate(), displayDate: formatThaiDate(d, "d MMM"), income: 0, expense: 0 };
  });

  filteredTransactions.forEach((tx) => {
    if (tx.type === "transfer") return;
    const d = new Date(tx.date);
    const dayIndex = Math.floor((d.getTime() - cycleStartDate.getTime()) / (1000 * 60 * 60 * 24));
    if (dayIndex >= 0 && dayIndex < daysInMonth) {
      if (tx.type === "income") {
        if (!isLendingIncome(tx)) {
          dailyData[dayIndex].income += tx.amount;
        } else {
          const excess = lendingExcessMap.get(tx.id) || 0;
          if (excess > 0) dailyData[dayIndex].income += excess;
        }
      } else if (!isLendingExpense(tx)) {
        dailyData[dayIndex].expense += tx.amount;
      }
    }
  });

  const confirmDeleteTx = async () => {
    if (!txIdToDelete) return;
    try {
      await deleteDoc(doc(db, "transactions", txIdToDelete));
      toast.success("ลบรายการเรียบร้อยแล้ว");
    } catch (error) {
      toast.error("ไม่สามารถลบรายการได้");
      console.error(error);
    } finally {
      setTxIdToDelete(null);
    }
  };

  const requestDeleteAccount = (id: string) => {
    const hasTxs = transactions.some((t) => t.accountId === id || t.toAccountId === id);
    if (hasTxs) {
      toast.error("ไม่สามารถลบบัญชีที่มีรายการธุรกรรมหรือโอนเงินอยู่ได้ กรุณาลบหรือย้ายรายการก่อน");
      return;
    }
    setAccountIdToDelete(id);
  };

  const confirmDeleteAccount = async () => {
    if (!accountIdToDelete) return;
    try {
      await deleteDoc(doc(db, "accounts", accountIdToDelete));
      toast.success("ลบบัญชีเรียบร้อยแล้ว");
    } catch (error) {
      toast.error("ไม่สามารถลบบัญชีได้");
      console.error(error);
    } finally {
      setAccountIdToDelete(null);
    }
  };

  const handleEditTx = (tx: Transaction) => {
    setTransactionToEdit(tx);
    setIsModalOpen(true);
  };

  const handleToggleForgiveDebt = async (tx: Transaction) => {
    try {
      if (tx.isForgiven) {
        await updateDoc(doc(db, "transactions", tx.id), {
          isForgiven: false,
          forgivenAt: null,
        });
        toast.success("ยกเลิกการยกหนี้แล้ว (กลับเป็นเงินให้ยืมปกติ ไม่คิดในงบ)");
      } else {
        await updateDoc(doc(db, "transactions", tx.id), {
          isForgiven: true,
          forgivenAt: Date.now(),
        });
        toast.success(`ยกหนี้ให้ ฿${tx.amount.toLocaleString()} เรียบร้อยแล้ว (คิดเป็นรายจ่าย)`);
      }
      if (transactionToView && transactionToView.id === tx.id) {
        setTransactionToView({
          ...transactionToView,
          isForgiven: !transactionToView.isForgiven,
        });
      }
    } catch (error) {
      console.error("Error toggling forgiven debt: ", error);
      toast.error("ไม่สามารถปรับสถานะการยกหนี้ได้");
    }
  };

  const handleForgivePerson = async (personName: string, remainingBalance: number) => {
    if (remainingBalance <= 0) return;
    try {
      const targetTxs = transactions
        .filter(
          (t) =>
            t.type === "expense" &&
            t.category === "ให้ยืม" &&
            (t.note?.trim() || "ไม่ระบุ") === (personName.trim() || "ไม่ระบุ") &&
            !t.isForgiven
        )
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      if (targetTxs.length === 0) {
        toast.error("ไม่พบรายการให้ยืมที่คงค้างของบุคคลนี้");
        return;
      }

      let amountLeftToForgive = remainingBalance;

      for (const tx of targetTxs) {
        if (amountLeftToForgive <= 0) break;

        if (tx.amount <= amountLeftToForgive) {
          await updateDoc(doc(db, "transactions", tx.id), {
            isForgiven: true,
            forgivenAt: Date.now(),
          });
          amountLeftToForgive -= tx.amount;
        } else {
          const unforgivenPart = tx.amount - amountLeftToForgive;
          const forgivenPart = amountLeftToForgive;

          await updateDoc(doc(db, "transactions", tx.id), {
            amount: unforgivenPart,
          });

          await addDoc(collection(db, "transactions"), {
            userId: tx.userId,
            accountId: tx.accountId || null,
            toAccountId: tx.toAccountId || null,
            amount: forgivenPart,
            type: "expense",
            category: "ให้ยืม",
            date: tx.date,
            note: tx.note || "",
            createdAt: Date.now(),
            isForgiven: true,
            forgivenAt: Date.now(),
          });

          amountLeftToForgive = 0;
          break;
        }
      }

      toast.success(
        `ยกหนี้ให้ "${personName}" จำนวน ฿${remainingBalance.toLocaleString()} เรียบร้อยแล้ว (คิดเป็นรายจ่าย)`
      );
    } catch (error) {
      console.error("Error forgiving person debt: ", error);
      toast.error("เกิดข้อผิดพลาดในการยกหนี้");
    }
  };

  const handleViewTx = (tx: Transaction) => {
    setTransactionToView(tx);
    setIsViewModalOpen(true);
  };

  const handleCloseTxModal = () => {
    setScanMode(false);
    setIsModalOpen(false);
    setTimeout(() => setTransactionToEdit(undefined), 300);
  };

  const handleEditAccount = (acc: Account) => {
    setAccountToEdit(acc);
    setIsAccountModalOpen(true);
  };

  const handleCloseAccountModal = () => {
    setIsAccountModalOpen(false);
    setTimeout(() => setAccountToEdit(undefined), 300);
  };

  const handleExport = () => {
    if (filteredTransactions.length === 0) {
      toast.error("ไม่มีรายการให้ส่งออก");
      return;
    }
    const csvContent = [
      ["วันที่", "ประเภท", "จากบัญชี", "เข้าบัญชี", "หมวดหมู่", "จำนวนเงิน", "บันทึกช่วยจำ"],
      ...filteredTransactions.map((t) => {
        const acc = accounts.find((a) => a.id === t.accountId);
        const toAcc = accounts.find((a) => a.id === t.toAccountId);

        let typeStr = t.type === "income" ? "รายรับ" : "รายจ่าย";
        if (t.type === "transfer") typeStr = "โอนเงิน";

        return [
          t.date,
          typeStr,
          `"${acc ? acc.name : "ทั่วไป"}"`,
          `"${toAcc ? toAcc.name : "-"}"`,
          t.category,
          t.amount,
          `"${t.note || ""}"`,
        ];
      }),
    ]
      .map((e) => e.join(","))
      .join("\n");

    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `transactions_${selectedYear}_${selectedMonth + 1}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("ส่งออกข้อมูลสำเร็จ");
  };

  const handleExportRef = React.useRef(handleExport);
  useEffect(() => { handleExportRef.current = handleExport; });

  useEffect(() => {
    const onBudget = () => setIsBudgetModalOpen(true);
    const onLending = () => setIsLendingHistoryOpen(true);
    const onExport = () => handleExportRef.current();

    window.addEventListener("kebhom:open-budget", onBudget);
    window.addEventListener("kebhom:open-lending", onLending);
    window.addEventListener("kebhom:open-export", onExport);

    const url = new URL(window.location.href);
    const openParam = url.searchParams.get("open");
    if (openParam === "budget" || openParam === "lending" || openParam === "export") {
      url.searchParams.delete("open");
      window.history.replaceState(window.history.state, "", url);
      if (openParam === "budget") setIsBudgetModalOpen(true);
      else if (openParam === "lending") setIsLendingHistoryOpen(true);
      else if (openParam === "export") setTimeout(() => handleExportRef.current(), 600);
    }

    return () => {
      window.removeEventListener("kebhom:open-budget", onBudget);
      window.removeEventListener("kebhom:open-lending", onLending);
      window.removeEventListener("kebhom:open-export", onExport);
    };
  }, []);

  const MONTHS = [
    "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
  ];
  const YEARS = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

  const getAccountBalance = (accountId: string) => {
    const acc = accounts.find((a) => a.id === accountId);
    if (!acc) return 0;

    const accTxs = transactions.filter((t) => t.accountId === accountId && t.type !== "transfer");
    const inc = accTxs.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const exp = accTxs.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

    const transfersOut = transactions
      .filter((t) => t.type === "transfer" && t.accountId === accountId)
      .reduce((s, t) => s + t.amount, 0);
    const transfersIn = transactions
      .filter((t) => t.type === "transfer" && t.toAccountId === accountId)
      .reduce((s, t) => s + t.amount, 0);

    const total = acc.initialBalance + inc - exp - transfersOut + transfersIn;
    return Math.round((total + Number.EPSILON) * 100) / 100;
  };

  // Budget calculations
  const budget = userSettings?.monthlyBudget || 0;
  const percentUsed = budget > 0 ? (totalExpense / budget) * 100 : 0;
  const isOverBudget = percentUsed >= 100;

  const today = new Date();
  const isCurrentMonth = today >= cycleStartDate && today <= cycleEndDate;

  const spentToday = isCurrentMonth
    ? filteredTransactions
        .filter((t) => {
          if (t.type !== "expense" || isLendingExpense(t)) return false;
          const d = new Date(t.date);
          return (
            d.getFullYear() === today.getFullYear() &&
            d.getMonth() === today.getMonth() &&
            d.getDate() === today.getDate()
          );
        })
        .reduce((acc, t) => acc + t.amount, 0)
    : 0;

  let daysLeftIncludingToday = daysInMonth;
  if (isCurrentMonth) {
    const todayStart = new Date(today);
    todayStart.setHours(0, 0, 0, 0);
    daysLeftIncludingToday = Math.max(
      1,
      Math.round((cycleEndDate.getTime() - todayStart.getTime()) / 86400000)
    );
  }

  const rawPlan = isCurrentMonth && (viewMode === "cycle" || actualPayday === 1) ? reserve ?? undefined : undefined;
  const currentPlan = budgetQuotaMode === "reserved" ? rawPlan : undefined;
  const reserved = currentPlan?.reserved ?? 0;
  const daily = dailyLimit(budget, totalExpense, spentToday, daysLeftIncludingToday, currentPlan);
  const averageBudgetPerDay = isCurrentMonth ? daily.limit - Math.min(spentToday,currentPlan?.fixedToday ?? 0) : budget/daysInMonth;
  const remainingDailyBudget = isCurrentMonth ? daily.remaining : averageBudgetPerDay;
  const daysLeftAfterToday = daysLeftIncludingToday - 1;
  const futureAverageBudget =
    daysLeftAfterToday > 0 ? Math.max(0, (budget - totalExpense - reserved) / daysLeftAfterToday) : 0;

  // Outstanding Lent amounts
  const lentOutBalances: Record<
    string,
    {
      totalLent: number;
      totalReceived: number;
      totalForgiven: number;
      balance: number;
      latestDate: string;
    }
  > = {};

  transactions.forEach((t) => {
    if (t.type === "expense" && t.category === "ให้ยืม") {
      const key = t.note?.trim() || "ไม่ระบุ";
      if (!lentOutBalances[key]) {
        lentOutBalances[key] = {
          totalLent: 0,
          totalReceived: 0,
          totalForgiven: 0,
          balance: 0,
          latestDate: t.date,
        };
      }
      lentOutBalances[key].totalLent += t.amount;
      if (t.isForgiven) lentOutBalances[key].totalForgiven += t.amount;
      if (new Date(t.date) > new Date(lentOutBalances[key].latestDate)) {
        lentOutBalances[key].latestDate = t.date;
      }
    } else if (t.type === "income" && t.category === "ได้รับคืน") {
      const key = t.note?.trim() || "ไม่ระบุ";
      if (!lentOutBalances[key]) {
        lentOutBalances[key] = {
          totalLent: 0,
          totalReceived: 0,
          totalForgiven: 0,
          balance: 0,
          latestDate: t.date,
        };
      }
      lentOutBalances[key].totalReceived += t.amount;
    }
  });

  const outstandingLends = Object.entries(lentOutBalances)
    .map(([note, data]) => ({
      note,
      ...data,
      balance: Math.max(0, data.totalLent - data.totalReceived - data.totalForgiven),
    }))
    .filter((item) => item.balance > 0)
    .sort((a, b) => b.balance - a.balance);

  const totalOutstandingLend = outstandingLends.reduce((s, item) => s + item.balance, 0);

  const lendReminderDays = userSettings?.lendReminderDays || DEFAULT_LEND_REMINDER_DAYS;
  const lendReminders = computeLendReminders(transactions, lendReminderDays);
  const reminderByNote = Object.fromEntries(lendReminders.map((r) => [r.note, r]));

  const handleChangeReminderDays = async (days: number) => {
    if (!user) return;
    try {
      await setDoc(
        doc(db, "settings", user.uid),
        { lendReminderDays: days, updatedAt: Date.now() },
        { merge: true }
      );
      toast.success(`จะเตือนทวงเมื่อค้างเกิน ${days} วัน`);
    } catch (error) {
      console.error("Error saving reminder setting:", error);
      toast.error("บันทึกการตั้งค่าไม่สำเร็จ");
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
    <div className="min-h-screen bg-background text-foreground pb-24 md:pb-10 transition-colors font-sans">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-card">
        <div className="w-full flex justify-between items-center px-3 py-2 sm:px-4 md:px-6 sm:py-3">
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0 pr-2">
            <SidebarTrigger className="-ml-1 h-8 w-8 sm:h-7 sm:w-7 shrink-0" />
            <Separator orientation="vertical" className="h-4 sm:h-5" />
            <div className="flex flex-col min-w-0 flex-1 justify-center">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <img src="/icon.svg" alt="Kebhom" className="w-4 h-4 sm:w-5 sm:h-5 md:hidden shrink-0" />
                <h1 className="text-sm sm:text-lg font-semibold tracking-tight text-foreground truncate leading-snug">
                  ภาพรวมการเงิน
                </h1>
              </div>
              <p className="text-muted-foreground text-[11px] sm:text-xs truncate w-full leading-tight">
                สวัสดี, <span className="text-foreground font-medium">{user?.displayName || "ผู้ใช้"}</span>
              </p>
            </div>
          </div>

          <div className="flex gap-1.5 items-center flex-shrink-0">
            <Button
              variant="outline"
              size="icon"
              onClick={toggleHideBalance}
              className="w-8 h-8 sm:w-9 sm:h-9"
              aria-label="ซ่อนหรือแสดงยอดเงิน"
            >
              {hideBalance ? (
                <EyeOff className="w-4 h-4 text-muted-foreground" />
              ) : (
                <Eye className="w-4 h-4 text-muted-foreground" />
              )}
            </Button>
            <LendReminderBell
              reminders={lendReminders}
              reminderDays={lendReminderDays}
              onChangeReminderDays={handleChangeReminderDays}
              onOpenHistory={() => setIsLendingHistoryOpen(true)}
            />
            <ModeToggle className="h-8 w-8 sm:h-9 sm:w-9" />
            <Button
              onClick={() => {
                setAccountToEdit(undefined);
                setIsAccountModalOpen(true);
              }}
              variant="outline"
              size="sm"
              className="hidden sm:inline-flex gap-1.5 h-9"
            >
              <CreditCard className="w-4 h-4" />
              <span>เพิ่มบัญชี</span>
            </Button>
            <Button
              data-tour="add-transaction"
              onClick={() => {
                setTransactionToEdit(undefined);
                setIsModalOpen(true);
              }}
              size="sm"
              className="hidden sm:inline-flex gap-1.5 h-9"
            >
              <PlusCircle className="w-4 h-4" />
              <span>เพิ่มรายการ</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="w-full px-3 sm:px-4 md:px-6 pt-4 md:pt-5 space-y-5 md:space-y-6">
        {/* Floating Action Buttons (Mobile) */}
        <div className="md:hidden fixed bottom-4 right-3 z-50 flex flex-col gap-2 items-end">
          <Button
            type="button"
            variant="secondary"
            size="icon"
            onClick={() => {
              setAccountToEdit(undefined);
              setIsAccountModalOpen(true);
            }}
            className="w-11 h-11 rounded-full border border-border shadow-sm"
            aria-label="เพิ่มบัญชี"
          >
            <CreditCard className="w-4 h-4" />
          </Button>
          <Button
            data-tour="add-transaction-mobile"
            type="button"
            size="icon"
            onClick={() => {
              setTransactionToEdit(undefined);
              setIsModalOpen(true);
            }}
            className="w-14 h-14 rounded-full shadow-md"
            aria-label="เพิ่มรายการ"
          >
            <Plus className="w-6 h-6" />
          </Button>
        </div>

        {/* Lend Reminder Banner */}
        <LendReminderBanner
          reminders={lendReminders}
          onOpenHistory={() => setIsLendingHistoryOpen(true)}
        />

        {/* Period Control Strip */}
        <section data-tour="period-control" className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Select
              value={selectedMonth.toString()}
              onValueChange={(val) => setSelectedMonth(parseInt(val, 10))}
            >
              <SelectTrigger className="w-[115px] sm:w-[130px] h-9 bg-card text-xs sm:text-sm font-medium">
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

            <Select
              value={selectedYear.toString()}
              onValueChange={(val) => setSelectedYear(parseInt(val, 10))}
            >
              <SelectTrigger className="w-[78px] sm:w-[88px] h-9 bg-card text-xs sm:text-sm font-medium">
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

            <Badge variant="outline" className="h-9 px-3 text-xs font-normal text-muted-foreground hidden md:inline-flex">
              {viewMode === "calendar" ? "ปฏิทิน" : "รอบบิล"}: {formatThaiDate(cycleStartDate, "d MMM")} –{" "}
              {formatThaiDate(cycleEndDate, "d MMM yy")}
            </Badge>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2">
            <span className="text-[11px] text-muted-foreground md:hidden truncate">
              {formatThaiDate(cycleStartDate, "d MMM")} – {formatThaiDate(cycleEndDate, "d MMM yy")}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <Tabs
                value={viewMode}
                onValueChange={(val) => {
                  const mode = val as ViewMode;
                  setViewMode(mode);
                  localStorage.setItem("viewMode", mode);
                }}
              >
                <TabsList className="h-9">
                  <TabsTrigger value="calendar" className="text-xs px-2.5">
                    ปฏิทิน
                  </TabsTrigger>
                  <TabsTrigger value="cycle" className="text-xs px-2.5">
                    รอบบิล
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsBudgetModalOpen(true)}
                className="h-9 px-2.5 text-xs gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">ตั้งงบ</span>
              </Button>
            </div>
          </div>
        </section>

        {/* 4-Card Executive KPI Strip */}
        <section data-tour="kpi-strip" className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">เงินคงเหลือรวม<HelpTip title="เงินคงเหลือรวม" content="ยอดเงินตั้งต้นของทุกบัญชี + รายรับทั้งหมด − รายจ่ายทั้งหมดที่ผ่านมา (ไม่รวมหนี้สินในหน้าจัดการหนี้)" align="start" /></span>
                <Wallet className="w-4 h-4 text-muted-foreground" />
              </div>
              {loadingTxs || loadingAccs ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div
                    className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
                      overallBalance >= 0
                        ? "text-foreground"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {hideBalance ? "฿***" : formatBaht(overallBalance)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    {totalOutstandingDebt > 0 ? (
                      <button
                        type="button"
                        onClick={() => router.push("/debts")}
                        className="hover:text-foreground transition-colors underline-offset-2 hover:underline"
                      >
                        หนี้คงเหลือ {hideBalance ? "฿***" : formatBaht(totalOutstandingDebt)}
                      </button>
                    ) : (
                      `จาก ${accounts.length} บัญชี`
                    )}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">รายรับรอบนี้</span>
                <TrendingUp className="w-4 h-4 text-emerald-500" />
              </div>
              {loadingTxs ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
                    {hideBalance ? "฿***" : formatBaht(totalIncome, totalIncome > 0)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    {incomeTxCount > 0 ? `จาก ${incomeTxCount} รายการ` : "ยังไม่มีรายรับในรอบนี้"}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">รายจ่ายรอบนี้</span>
                <TrendingDown className="w-4 h-4 text-rose-500" />
              </div>
              {loadingTxs ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-rose-600 dark:text-rose-400">
                    {hideBalance ? "฿***" : totalExpense > 0 ? `-${formatBaht(totalExpense)}` : "฿0"}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    {budget > 0
                      ? `ใช้ไป ${percentUsed.toFixed(0)}% ของงบที่ตั้งไว้`
                      : expenseTxCount > 0
                        ? `จาก ${expenseTxCount} รายการ`
                        : "ยังไม่มีรายจ่ายในรอบนี้"}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">สุทธิรอบนี้<HelpTip title="สุทธิรอบนี้" content="รายรับรอบนี้ − รายจ่ายรอบนี้ พร้อมแสดงอัตราการออม (ไม่นับการโอนระหว่างบัญชีและเงินให้ยืม)" align="end" /></span>
                <PiggyBank className="w-4 h-4 text-muted-foreground" />
              </div>
              {loadingTxs ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div
                    className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
                      netBalanceMonthly >= 0
                        ? "text-foreground"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {hideBalance ? "฿***" : formatBaht(netBalanceMonthly, true)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    {savingsRateMonthly !== null
                      ? `อัตราการออม ${savingsRateMonthly.toFixed(1)}%`
                      : "ยังไม่สามารถคำนวณอัตราการออมได้"}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </section>

        {!hideBalance && <DebtCalendar plan={reserve} compact />}
        {reserve && <SpendingPlan balance={reserve.liquid} reserved={reserve.reserved} hidden={hideBalance} />}
        {/* Quick Templates (1-Click Logging) */}
        <QuickTemplatesBar
          templates={userSettings?.quickTemplates || []}
          accounts={accounts}
          hideBalance={hideBalance}
        />

        {/* Expense Structure & Budget Progress */}
        <section data-tour="budget-section" className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <Card className={`shadow-none ${budget > 0 ? "xl:col-span-7" : "xl:col-span-12"}`}>
            <CardHeader className="p-4 sm:p-5 pb-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-primary shrink-0" />
                  <div>
                    <CardTitle className="text-sm sm:text-base font-semibold">
                      โครงสร้างรายจ่ายรอบนี้
                    </CardTitle>
                    <CardDescription className="text-xs">
                      จำแนกรายจ่ายออกเป็น 4 กลุ่มหลัก
                    </CardDescription>
                  </div>
                </div>
                {!loadingTxs && (
                  <Badge
                    variant="outline"
                    className={`text-xs font-semibold tabular-nums ${
                      netBalanceMonthly >= 0
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                        : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
                    }`}
                  >
                    สุทธิ {hideBalance ? "฿***" : formatBaht(netBalanceMonthly, true)}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 pt-0 space-y-3.5">
              {loadingTxs ? (
                <Skeleton className="h-20 w-full" />
              ) : (
                <>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden flex">
                    {totalExpense > 0 &&
                      EXPENSE_GROUPS_META.map((group) => {
                        const amount = expensesByBucket[group.key] || 0;
                        const pct = (amount / totalExpense) * 100;
                        if (pct <= 0) return null;
                        return (
                          <div
                            key={group.key}
                            className={`${group.barClass} h-full transition-all duration-500`}
                            style={{ width: `${pct}%` }}
                          />
                        );
                      })}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {EXPENSE_GROUPS_META.map((group) => {
                      const amount = expensesByBucket[group.key] || 0;
                      const pct = totalExpense > 0 ? (amount / totalExpense) * 100 : 0;
                      return (
                        <div
                          key={group.key}
                          className="rounded-lg border border-border/70 bg-muted/20 p-2.5 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground truncate">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${group.dotClass}`} />
                              <span className="truncate">{group.label}</span>
                            </span>
                            <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">
                              {pct.toFixed(0)}%
                            </span>
                          </div>
                          <div className="text-sm font-bold tabular-nums">
                            {hideBalance ? "฿***" : formatBaht(amount)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {budget > 0 && (
            <Card className="shadow-none xl:col-span-5 flex flex-col justify-between">
              <CardHeader className="p-4 sm:p-5 pb-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Target className="w-4 h-4 text-primary shrink-0" />
                    <CardTitle className="text-sm sm:text-base font-semibold inline-flex items-center gap-1.5">
                      งบประมาณรอบนี้
                      <HelpTip
                        title="งบประมาณรอบนี้"
                        align="start"
                        content={
                          <div className="space-y-2">
                            <p>
                              <span className="font-medium text-foreground">แถบด้านบน:</span>{" "}
                              ใช้ไปแล้ว ÷ งบที่ตั้งไว้ (ยังไม่หักยอดกันเงินหนี้/บิล)
                            </p>
                            <div className="space-y-1 rounded-md bg-muted/50 p-2 text-[11px]">
                              <div className="font-medium text-foreground">สูตรโหมดหักกันเงิน</div>
                              <p>• งบหลังหัก = งบ − ใช้ไปแล้ว − ยอดกันเงิน</p>
                              <p>• ใช้ได้จริง = ค่าน้อยสุด(งบหลังหัก, เงินสดหลังกัน)</p>
                              <p>• โควตา/วัน = (ใช้ได้จริง + ใช้ไปวันนี้ − บิล/หนี้ที่จ่ายวันนี้) ÷ วันที่เหลือรวมวันนี้ (ขั้นต่ำ ฿0)</p>
                              <p>• วันนี้เหลือ/เกิน = (โควตา/วัน + บิล/หนี้ที่จ่ายวันนี้) − ใช้ไปวันนี้</p>
                            </div>
                            <div className="space-y-1 rounded-md bg-muted/50 p-2 text-[11px]">
                              <div className="font-medium text-foreground">สูตรโหมดไม่หักกันเงิน</div>
                              <p>• โควตา/วัน = (งบ − ใช้ไปแล้ว + ใช้ไปวันนี้) ÷ วันที่เหลือรวมวันนี้ (ขั้นต่ำ ฿0)</p>
                              <p>• วันนี้เหลือ/เกิน = โควตา/วัน − ใช้ไปวันนี้</p>
                            </div>
                          </div>
                        }
                      />
                    </CardTitle>
                  </div>
                  <Badge
                    variant="outline"
                    className={`text-xs font-semibold tabular-nums ${
                      isOverBudget
                        ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
                        : percentUsed > 80
                          ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20"
                          : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                    }`}
                  >
                    {percentUsed.toFixed(0)}%
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 pt-0 space-y-3">
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <span className="text-xl font-bold tracking-tight tabular-nums">
                        {hideBalance ? "฿***" : formatBaht(totalExpense)}
                      </span>
                      <span className="text-xs text-muted-foreground ml-1.5 tabular-nums">
                        / {hideBalance ? "฿***" : formatBaht(budget)}
                      </span>
                    </div>
                    {isOverBudget && (
                      <span className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        เกินงบแล้ว
                      </span>
                    )}
                  </div>
                  <Progress
                    value={Math.min(percentUsed, 100)}
                    className="h-2"
                    indicatorClassName={
                      isOverBudget
                        ? "bg-rose-500"
                        : percentUsed > 80
                          ? "bg-amber-500"
                          : "bg-primary"
                    }
                  />
                </div>

                {isCurrentMonth && rawPlan && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground tabular-nums truncate">
                      {budgetQuotaMode === "reserved"
                        ? rawPlan.reserved > 0
                          ? `หักยอดกันเงิน ${hideBalance ? "฿***" : formatBaht(rawPlan.reserved)}`
                          : "คำนวณแบบหักยอดกันเงิน"
                        : budget - totalExpense >= 0
                          ? `คงเหลือตามงบ ${hideBalance ? "฿***" : formatBaht(budget - totalExpense)}`
                          : `เกินงบ ${hideBalance ? "฿***" : formatBaht(Math.abs(budget - totalExpense))}`}
                    </span>
                    <Tabs
                      value={budgetQuotaMode}
                      onValueChange={(val) => handleBudgetQuotaModeChange(val as BudgetQuotaMode)}
                      className="shrink-0"
                    >
                      <TabsList className="h-7 p-0.5">
                        <TabsTrigger value="reserved" className="text-[11px] px-2 h-6">
                          หักกันเงิน
                        </TabsTrigger>
                        <TabsTrigger value="budget" className="text-[11px] px-2 h-6">
                          ไม่หักกันเงิน
                        </TabsTrigger>
                      </TabsList>
                    </Tabs>
                  </div>
                )}

                <div
                  className={`grid ${isCurrentMonth ? "grid-cols-3" : "grid-cols-2"} gap-2 rounded-lg border border-border/60 bg-muted/20 p-2.5 text-xs`}
                >
                  {isCurrentMonth && (
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-[11px] text-muted-foreground truncate">ใช้ไปวันนี้</p>
                      <p
                        className={`font-semibold tabular-nums truncate ${
                          spentToday > 0
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-foreground"
                        }`}
                      >
                        {hideBalance ? "฿***" : formatBaht(spentToday)}
                      </p>
                    </div>
                  )}
                  <div
                    className={`space-y-0.5 min-w-0 ${isCurrentMonth ? "border-l border-border/60 pl-2.5" : ""}`}
                  >
                    <p className="text-[11px] text-muted-foreground truncate">โควตาเฉลี่ยต่อวัน</p>
                    <p className="font-semibold tabular-nums truncate">
                      {hideBalance
                        ? "฿***"
                        : formatBaht(
                            remainingDailyBudget < 0 && isCurrentMonth
                              ? futureAverageBudget
                              : averageBudgetPerDay
                          )}
                      /วัน
                    </p>
                  </div>
                  <div className="space-y-0.5 min-w-0 border-l border-border/60 pl-2.5">
                    <p className="text-[11px] text-muted-foreground truncate">
                      {isCurrentMonth ? (remainingDailyBudget >= 0 ? "วันนี้เหลือใช้" : "วันนี้เกินงบ") : "คงเหลือรอบนี้"}
                    </p>
                    <p
                      className={`font-semibold tabular-nums truncate ${
                        isCurrentMonth
                          ? remainingDailyBudget >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                          : budget - totalExpense >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {hideBalance
                        ? "฿***"
                        : isCurrentMonth
                          ? formatBaht(Math.abs(remainingDailyBudget))
                          : formatBaht(Math.abs(budget - totalExpense))}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </section>

        {/* Category Budgets Progress */}
        {categoryBudgetItems.length > 0 && (
          <section>
            <Card className="shadow-none">
              <CardHeader className="p-4 sm:p-5 pb-3 flex flex-row items-center justify-between space-y-0 gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Target className="w-4 h-4 text-primary shrink-0" />
                  <div className="min-w-0">
                    <CardTitle className="text-sm sm:text-base font-semibold truncate">
                      <span className="inline-flex items-center gap-1.5">งบแยกตามหมวดหมู่<HelpTip title="งบแยกตามหมวดหมู่" content="เพดานงบรายหมวดที่ตั้งไว้ในหน้าตั้งงบ สามารถคลิกที่แต่ละการ์ดเพื่อกรองดูรายการของหมวดนั้นได้ทันที" align="start" /></span>
                    </CardTitle>
                    <CardDescription className="text-xs">
                      คลิกที่หมวดเพื่อกรองดูรายการในรอบนี้
                    </CardDescription>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsBudgetModalOpen(true)}
                  className="h-8 px-2.5 text-xs gap-1.5 shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>ปรับงบหมวด</span>
                </Button>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 pt-0">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {categoryBudgetItems.map((item) => {
                    const isOver = item.pct >= 100;
                    const isWarn = !isOver && item.pct >= 80;
                    const isSelected = tableCategoryFilter === item.category;
                    return (
                      <button
                        key={item.category}
                        type="button"
                        onClick={() => {
                          setTableCategoryFilter(isSelected ? "all" : item.category);
                          setCurrentPage(1);
                          if (!isSelected) {
                            document
                              .getElementById("transactions-section")
                              ?.scrollIntoView({ behavior: "smooth", block: "start" });
                          }
                        }}
                        className={`text-left rounded-lg border p-3 space-y-2 transition-colors ${
                          isSelected
                            ? "border-primary bg-primary/5"
                            : "border-border/70 bg-muted/20 hover:border-primary/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-semibold truncate">
                            {item.category}
                          </span>
                          <Badge
                            variant="outline"
                            className={`text-[10px] font-semibold tabular-nums shrink-0 ${
                              isOver
                                ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
                                : isWarn
                                  ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20"
                                  : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                            }`}
                          >
                            {item.pct.toFixed(0)}%
                          </Badge>
                        </div>
                        <Progress
                          value={Math.min(item.pct, 100)}
                          className="h-1.5"
                          indicatorClassName={
                            isOver
                              ? "bg-rose-500"
                              : isWarn
                                ? "bg-amber-500"
                                : "bg-emerald-500"
                          }
                        />
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                          <span>
                            {hideBalance ? "฿***" : formatBaht(item.spent)} /{" "}
                            {hideBalance ? "฿***" : formatBaht(item.cap)}
                          </span>
                          <span
                            className={
                              isOver
                                ? "text-rose-600 dark:text-rose-400 font-medium"
                                : "text-muted-foreground"
                            }
                          >
                            {isOver
                              ? `เกิน ${hideBalance ? "฿***" : formatBaht(Math.abs(item.remaining))}`
                              : `เหลือ ${hideBalance ? "฿***" : formatBaht(item.remaining)}`}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </section>
        )}

        {/* My Accounts */}
        <section data-tour="accounts-section" className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-semibold tracking-tight">บัญชีของฉัน</h2>
              {!loadingAccs && (
                <Badge variant="secondary" className="text-[11px] font-medium tabular-nums">
                  {accounts.length}
                </Badge>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setAccountToEdit(undefined);
                setIsAccountModalOpen(true);
              }}
              className="text-xs text-muted-foreground hover:text-foreground h-8 px-2 gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มบัญชี
            </Button>
          </div>

          {loadingAccs ? (
            <div className="flex gap-3 overflow-x-auto pb-2 scroller">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-24 w-52 sm:w-60 shrink-0 rounded-xl" />
              ))}
            </div>
          ) : accounts.length > 0 ? (
            <div className="flex gap-3 overflow-x-auto pb-2 pt-0.5 snap-x snap-mandatory scroller">
              {accounts.map((acc) => {
                const bal = getAccountBalance(acc.id);
                return (
                  <Card
                    key={acc.id}
                    className="w-48 sm:w-60 shrink-0 snap-start shadow-none interactive-card hover:border-primary/60 relative overflow-hidden group cursor-pointer"
                    onClick={() => handleEditAccount(acc)}
                  >
                    <div
                      className="absolute top-0 left-0 w-1 h-full transition-all duration-150 group-hover:w-1.5"
                      style={{ backgroundColor: acc.color }}
                    />
                    <CardHeader className="py-3 px-4 flex flex-row items-center justify-between space-y-0 pb-1.5">
                      <CardTitle className="text-xs sm:text-sm font-medium truncate flex items-center gap-2 text-muted-foreground">
                        {acc.bankSymbol && EXTENDED_BANK_LISTS[acc.bankSymbol] ? (
                          <img
                            src={EXTENDED_BANK_LISTS[acc.bankSymbol].icon}
                            alt={EXTENDED_BANK_LISTS[acc.bankSymbol].name}
                            className="w-4 h-4 rounded-sm shrink-0"
                          />
                        ) : (
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: acc.color }}
                          />
                        )}
                        <span className="truncate">{acc.name}</span>
                      </CardTitle>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 -mr-1 card-actions"
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`จัดการบัญชี ${acc.name}`}
                          >
                            <MoreVertical className="h-3.5 w-3.5 text-muted-foreground" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              handleEditAccount(acc);
                            }}
                            className="cursor-pointer"
                          >
                            <Edit2 className="h-4 w-4 mr-2" /> แก้ไขบัญชี
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              requestDeleteAccount(acc.id);
                            }}
                            className="text-destructive focus:text-destructive cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4 mr-2" /> ลบบัญชี
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </CardHeader>
                    <CardContent className="px-4 pb-3.5 pt-0">
                      <div
                        className={`text-lg sm:text-xl font-bold tracking-tight tabular-nums ${
                          bal >= 0 ? "text-foreground" : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {hideBalance
                          ? "฿***"
                          : `฿${bal.toLocaleString("th-TH", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}`}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="border-dashed shadow-none bg-transparent">
              <CardContent className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                <div className="w-11 h-11 rounded-full bg-muted flex items-center justify-center mb-2">
                  <CreditCard className="w-5 h-5 opacity-50" />
                </div>
                <p className="font-medium text-sm text-foreground">ยังไม่มีบัญชี</p>
                <Button
                  variant="link"
                  onClick={() => setIsAccountModalOpen(true)}
                  className="mt-0.5 text-xs"
                >
                  สร้างบัญชีแรกของคุณ
                </Button>
              </CardContent>
            </Card>
          )}
        </section>

        {/* Outstanding Lends */}
        {outstandingLends.length > 0 && (
          <section>
            <Card className="shadow-none">
              <CardHeader className="p-4 sm:p-5 pb-3 flex flex-row items-center justify-between space-y-0 gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Users className="w-4 h-4 text-violet-500 shrink-0" />
                  <div className="min-w-0">
                    <CardTitle className="text-sm sm:text-base font-semibold truncate">
                      ให้ยืมที่ยังไม่ได้คืน
                    </CardTitle>
                    <CardDescription className="text-xs">
                      รวมค้างรับ {hideBalance ? "฿***" : formatBaht(totalOutstandingLend)} ({outstandingLends.length} รายการ)
                    </CardDescription>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsLendingHistoryOpen(true)}
                  className="text-xs gap-1.5 h-8 px-2.5 shrink-0"
                >
                  <History className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">ประวัติทั้งหมด</span>
                </Button>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 pt-0">
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {outstandingLends.map((lend) => (
                    <div
                      key={lend.note}
                      className="flex justify-between items-center rounded-lg border border-border/70 bg-muted/20 p-3 gap-2.5"
                    >
                      <div className="flex flex-col min-w-0 flex-1 space-y-0.5">
                        <span className="font-semibold text-sm truncate">{lend.note}</span>
                        <span className="text-[11px] text-muted-foreground flex items-center gap-1 flex-wrap">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>{formatThaiDate(lend.latestDate, "d MMM yy")}</span>
                          {reminderByNote[lend.note] && (() => {
                            const r = reminderByNote[lend.note];
                            const variant =
                              r.status === "overdue"
                                ? "destructive"
                                : r.status === "today"
                                  ? "secondary"
                                  : "outline";
                            return (
                              <Badge
                                variant={variant}
                                className="px-1.5 py-0 text-[10px] font-medium whitespace-nowrap"
                              >
                                {r.status === "scheduled"
                                  ? `นัด ${formatThaiDate(r.dueDate, "d MMM")}`
                                  : describeReminder(r)}
                              </Badge>
                            );
                          })()}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-bold text-sm sm:text-base tabular-nums text-violet-600 dark:text-violet-400">
                          {hideBalance ? "฿***" : formatBaht(lend.balance)}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleForgivePerson(lend.note, lend.balance)}
                          className="text-xs h-7 px-2 gap-1 shrink-0"
                          title="ยกหนี้ให้ทั้งหมด (คิดเป็นรายจ่าย)"
                        >
                          <HeartHandshake className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">ยกหนี้</span>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </section>
        )}

        {/* Charts Section */}
        <section>
          {/* Mobile: Collapsible chart with tabs */}
          {isDesktop === false && (
            <Card className="shadow-none overflow-hidden">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setMobileChartsOpen(!mobileChartsOpen)}
                className="w-full flex items-center justify-between p-4 h-auto rounded-none"
              >
                <span className="text-sm font-semibold flex items-center gap-2">
                  <BarChart2 className="w-4 h-4 text-primary" />
                  กราฟสรุปรอบนี้
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${
                    mobileChartsOpen ? "rotate-180" : ""
                  }`}
                />
              </Button>
              {mobileChartsOpen && (
                <div className="border-t p-3.5 space-y-3 ui-reveal">
                  <Tabs
                    value={mobileChartTab}
                    onValueChange={(v) => setMobileChartTab(v as MobileChartTab)}
                  >
                    <TabsList className="grid w-full grid-cols-2 h-8">
                      <TabsTrigger value="pie" className="text-xs h-6">
                        หมวดหมู่
                      </TabsTrigger>
                      <TabsTrigger value="bar" className="text-xs h-6">
                        รายวัน
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                  <div>
                    {mobileChartTab === "pie" ? (
                      loadingTxs ? (
                        <Skeleton className="h-[200px] w-[200px] mx-auto rounded-full" />
                      ) : pieChartData.length > 0 ? (
                        <div className="h-[230px] w-full">
                          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                            <PieChart>
                              <Pie
                                data={pieChartData}
                                cx="50%"
                                cy="50%"
                                innerRadius={56}
                                outerRadius={78}
                                paddingAngle={3}
                                dataKey="value"
                                stroke="none"
                              >
                                {pieChartData.map((_entry, index) => (
                                  <Cell
                                    key={`cell-${index}`}
                                    fill={PIE_COLORS[index % PIE_COLORS.length]}
                                  />
                                ))}
                              </Pie>
                              <Tooltip
                                formatter={(value: any) => formatBaht(Number(value))}
                                contentStyle={{
                                  backgroundColor: "hsl(var(--card))",
                                  color: "hsl(var(--foreground))",
                                  borderRadius: "10px",
                                  border: "1px solid hsl(var(--border))",
                                  fontSize: "12px",
                                }}
                              />
                              <Legend iconType="circle" wrapperStyle={{ fontSize: "11px" }} />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                      ) : (
                        <div className="h-[200px] flex items-center justify-center text-muted-foreground text-xs">
                          ไม่มีรายจ่ายในรอบนี้
                        </div>
                      )
                    ) : loadingTxs ? (
                      <Skeleton className="h-[200px] w-full" />
                    ) : filteredTransactions.length > 0 ? (
                      <div className="h-[230px] w-full">
                        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                          <BarChart data={dailyData} margin={{ top: 8, right: 6, left: -20, bottom: 0 }}>
                            <CartesianGrid
                              strokeDasharray="3 3"
                              vertical={false}
                              stroke="hsl(var(--border))"
                            />
                            <XAxis
                              dataKey="day"
                              axisLine={false}
                              tickLine={false}
                              tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                              dy={5}
                            />
                            <YAxis
                              axisLine={false}
                              tickLine={false}
                              tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                              tickFormatter={formatAxisBaht}
                            />
                            <Tooltip
                              formatter={(value: any, name: any) => [
                                formatBaht(Number(value)),
                                name === "income" ? "รายรับ" : "รายจ่าย",
                              ]}
                              labelFormatter={(label, payload) =>
                                payload && payload.length > 0
                                  ? `วันที่ ${payload[0].payload.displayDate}`
                                  : `วันที่ ${label}`
                              }
                              contentStyle={{
                                backgroundColor: "hsl(var(--card))",
                                color: "hsl(var(--foreground))",
                                borderRadius: "10px",
                                border: "1px solid hsl(var(--border))",
                                fontSize: "11px",
                              }}
                            />
                            <Legend
                              formatter={(value) => (value === "income" ? "รายรับ" : "รายจ่าย")}
                              iconType="circle"
                              wrapperStyle={{ fontSize: "11px", paddingTop: "6px" }}
                            />
                            <Bar dataKey="income" fill="#10b981" radius={[3, 3, 0, 0]} maxBarSize={14} />
                            <Bar dataKey="expense" fill="#f43f5e" radius={[3, 3, 0, 0]} maxBarSize={14} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="h-[200px] flex items-center justify-center text-muted-foreground text-xs">
                        ไม่มีข้อมูลในรอบนี้
                      </div>
                    )}
                  </div>
                </div>
              )}
            </Card>
          )}

          {/* Desktop: Side-by-side charts */}
          {isDesktop === true && (
            <div className="grid grid-cols-12 gap-4">
              <Card className="shadow-none col-span-5">
                <CardHeader className="p-5 pb-2">
                  <CardTitle className="text-base font-semibold">สัดส่วนรายจ่ายตามหมวดหมู่</CardTitle>
                  <CardDescription className="text-xs">
                    {pieChartData.length > 0
                      ? `ทั้งหมด ${pieChartData.length} หมวดหมู่`
                      : "ยังไม่มีรายจ่ายในรอบนี้"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-5 pt-2">
                  {loadingTxs ? (
                    <Skeleton className="h-[260px] w-full" />
                  ) : pieChartData.length > 0 ? (
                    <div className="space-y-4">
                      <div className="h-[190px] w-full">
                        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                          <PieChart>
                            <Pie
                              data={pieChartData}
                              cx="50%"
                              cy="50%"
                              innerRadius={56}
                              outerRadius={80}
                              paddingAngle={3}
                              dataKey="value"
                              stroke="none"
                            >
                              {pieChartData.map((_entry, index) => (
                                <Cell
                                  key={`cell-${index}`}
                                  fill={PIE_COLORS[index % PIE_COLORS.length]}
                                />
                              ))}
                            </Pie>
                            <Tooltip
                              formatter={(value: any) => formatBaht(Number(value))}
                              contentStyle={{
                                backgroundColor: "hsl(var(--card))",
                                color: "hsl(var(--foreground))",
                                borderRadius: "10px",
                                border: "1px solid hsl(var(--border))",
                                boxShadow: "0 8px 24px -4px rgb(0 0 0 / 0.12)",
                                fontSize: "12px",
                              }}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="space-y-1.5">
                        {pieChartData.slice(0, 5).map((item, idx) => (
                          <div
                            key={item.name}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                              />
                              <span className="truncate font-medium">{item.name}</span>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                              <span className="text-muted-foreground">{item.share.toFixed(0)}%</span>
                              <span className="font-semibold min-w-[64px] text-right">
                                {hideBalance ? "฿***" : formatBaht(item.value)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="h-[260px] flex items-center justify-center text-muted-foreground text-xs">
                      ไม่มีรายจ่ายในรอบนี้
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="shadow-none col-span-7">
                <CardHeader className="p-5 pb-2">
                  <CardTitle className="text-base font-semibold inline-flex items-center gap-1.5">กระแสเงินสดรายวัน<HelpTip title="กระแสเงินสดรายวัน" content="กราฟแท่งเปรียบเทียบรายรับ (สีเขียว) และรายจ่าย (สีแดง) ในแต่ละวันของรอบบิลที่กำลังดูอยู่" align="start" /></CardTitle>
                  <CardDescription className="text-xs">
                    เปรียบเทียบรายรับและรายจ่ายในแต่ละวันของรอบนี้
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-5 pt-2">
                  {loadingTxs ? (
                    <Skeleton className="h-[300px] w-full" />
                  ) : filteredTransactions.length > 0 ? (
                    <div className="h-[300px] w-full">
                      <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                        <BarChart data={dailyData} margin={{ top: 12, right: 8, left: -14, bottom: 0 }}>
                          <CartesianGrid
                            strokeDasharray="3 3"
                            vertical={false}
                            stroke="hsl(var(--border))"
                          />
                          <XAxis
                            dataKey="day"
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
                            labelFormatter={(label, payload) =>
                              payload && payload.length > 0
                                ? `วันที่ ${payload[0].payload.displayDate}`
                                : `วันที่ ${label}`
                            }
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
                          <Bar dataKey="income" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={20} />
                          <Bar dataKey="expense" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={20} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="h-[300px] flex items-center justify-center text-muted-foreground text-xs">
                      ไม่มีข้อมูลในรอบนี้
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </section>

        {/* Transactions List */}
        <section id="transactions-section" data-tour="transactions-section">
          <Card className="shadow-none overflow-hidden">
            <CardHeader className="border-b border-border py-3.5 px-4 sm:px-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2.5">
                <div className="flex items-center gap-2">
                  <CardTitle className="text-sm sm:text-base font-semibold">ธุรกรรมล่าสุด</CardTitle>
                  {!loadingTxs && (
                    <Badge variant="secondary" className="text-[11px] font-medium tabular-nums">
                      {transactionsForTable.length} รายการ
                    </Badge>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <div className="relative flex-1 sm:flex-initial min-w-[160px] sm:w-[200px]">
                    <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      value={tableSearch}
                      onChange={(e) => {
                        setTableSearch(e.target.value);
                        setCurrentPage(1);
                      }}
                      placeholder="ค้นหาบันทึก, หมวด, #แท็ก..."
                      className="h-8 pl-8 pr-7 text-xs bg-background"
                    />
                    {tableSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setTableSearch("");
                          setCurrentPage(1);
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        aria-label="ล้างคำค้นหา"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <Select
                    value={tableTypeFilter}
                    onValueChange={(val) => {
                      setTableTypeFilter(val as "all" | "expense" | "income" | "transfer");
                      setCurrentPage(1);
                    }}
                  >
                    <SelectTrigger className="w-[100px] sm:w-[110px] h-8 text-xs bg-background">
                      <SelectValue placeholder="ประเภท" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all" className="text-xs">ทุกประเภท</SelectItem>
                      <SelectItem value="expense" className="text-xs">รายจ่าย</SelectItem>
                      <SelectItem value="income" className="text-xs">รายรับ</SelectItem>
                      <SelectItem value="transfer" className="text-xs">โอนเงิน</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select
                    value={tableCategoryFilter}
                    onValueChange={(val) => {
                      setTableCategoryFilter(val);
                      setCurrentPage(1);
                    }}
                  >
                    <SelectTrigger className="w-[115px] sm:w-[130px] h-8 text-xs bg-background">
                      <SelectValue placeholder="หมวดหมู่" />
                    </SelectTrigger>
                    <SelectContent className="max-h-[250px]">
                      <SelectItem value="all" className="text-xs">ทุกหมวดหมู่</SelectItem>
                      {availableCategories.map((cat) => (
                        <SelectItem key={cat} value={cat} className="text-xs">
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={tableAccountFilter}
                    onValueChange={(val) => {
                      setTableAccountFilter(val);
                      setCurrentPage(1);
                    }}
                  >
                    <SelectTrigger className="w-[110px] sm:w-[130px] h-8 text-xs bg-background">
                      <SelectValue placeholder="บัญชี" />
                    </SelectTrigger>
                    <SelectContent className="max-h-[250px]">
                      <SelectItem value="all" className="text-xs">
                        ทุกบัญชี
                      </SelectItem>
                      {accounts.map((acc) => (
                        <SelectItem key={acc.id} value={acc.id} className="text-xs">
                          <div className="flex items-center gap-1.5">
                            {acc.bankSymbol && EXTENDED_BANK_LISTS[acc.bankSymbol] ? (
                              <img
                                src={EXTENDED_BANK_LISTS[acc.bankSymbol].icon}
                                alt={EXTENDED_BANK_LISTS[acc.bankSymbol].name}
                                className="w-3.5 h-3.5 rounded-sm"
                              />
                            ) : (
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: acc.color }}
                              />
                            )}
                            <span className="truncate max-w-[90px]">{acc.name}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={tableDateFilter}
                    onValueChange={(val) => {
                      setTableDateFilter(val);
                      setCurrentPage(1);
                    }}
                  >
                    <SelectTrigger className="w-[110px] sm:w-[122px] h-8 text-xs bg-background">
                      <SelectValue placeholder="วันที่" />
                    </SelectTrigger>
                    <SelectContent className="max-h-[200px]">
                      <SelectItem value="all" className="text-xs">
                        ทั้งหมด (รอบนี้)
                      </SelectItem>
                      {Array.from({ length: daysInMonth }, (_, i) => {
                        const d = new Date(cycleStartDate);
                        d.setDate(d.getDate() + i);
                        return (
                          <SelectItem key={i} value={format(d, "yyyy-MM-dd")} className="text-xs">
                            {formatThaiDate(d, "d MMM")}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleExport}
                    disabled={filteredTransactions.length === 0}
                    className="h-8 px-2.5 text-xs gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">CSV</span>
                  </Button>
                  <TransactionImage transactions={transactions} filtered={transactionsForTable} accounts={accounts} hidden={hideBalance} />
                </div>
              </div>

              {/* Clickable #tag filter strip */}
              {availableTags.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scroller">
                  <Hash className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <button
                    type="button"
                    onClick={() => {
                      setTableTagFilter("all");
                      setCurrentPage(1);
                    }}
                    className={`shrink-0 text-[11px] px-2 py-0.5 rounded-full border transition-colors ${
                      tableTagFilter === "all"
                        ? "bg-primary text-primary-foreground border-primary"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    ทุกแท็ก
                  </button>
                  {availableTags.map(({ tag, count }) => {
                    const active = tableTagFilter === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          setTableTagFilter(active ? "all" : tag);
                          setCurrentPage(1);
                        }}
                        className={`shrink-0 text-[11px] px-2 py-0.5 rounded-full border transition-colors tabular-nums ${
                          active
                            ? "bg-primary text-primary-foreground border-primary"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        #{tag} ({count})
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Filtered summary bar */}
              {hasActiveTableFilters && (
                <div className="flex items-center justify-between gap-2 flex-wrap rounded-lg border border-border/70 bg-muted/25 px-3 py-1.5 text-xs">
                  <div className="flex items-center gap-3 flex-wrap tabular-nums">
                    <span className="text-muted-foreground">สรุปที่กรอง:</span>
                    {filteredTableTotals.income > 0 && (
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        รับ {hideBalance ? "฿***" : formatBaht(filteredTableTotals.income, true)}
                      </span>
                    )}
                    {filteredTableTotals.expense > 0 && (
                      <span className="font-semibold text-rose-600 dark:text-rose-400">
                        จ่าย -{hideBalance ? "฿***" : formatBaht(filteredTableTotals.expense)}
                      </span>
                    )}
                    {filteredTableTotals.income === 0 && filteredTableTotals.expense === 0 && (
                      <span className="text-muted-foreground">฿0</span>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={resetTableFilters}
                    className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground gap-1"
                  >
                    <X className="w-3 h-3" />
                    ล้างตัวกรอง
                  </Button>
                </div>
              )}
            </CardHeader>

            <CardContent className="p-0">
              {loadingTxs ? (
                <div className="p-4 sm:p-5 space-y-3">
                  {[1, 2, 3, 4].map((i) => (
                    <Skeleton key={i} className="h-14 w-full rounded-lg" />
                  ))}
                </div>
              ) : transactionsForTable.length > 0 ? (
                <div className="divide-y divide-border/70">
                  {paginatedTransactions.map((tx, idx) => {
                    const acc = accounts.find((a) => a.id === tx.accountId);
                    const toAcc = accounts.find((a) => a.id === tx.toAccountId);
                    const isTransfer = tx.type === "transfer";

                    return (
                      <div
                        key={tx.id}
                        onClick={() => handleViewTx(tx)}
                        className={`group flex justify-between items-center p-3 sm:px-5 sm:py-3.5 hover:bg-accent/40 active:bg-accent/60 transition-colors duration-150 relative gap-2.5 sm:gap-4 cursor-pointer${
                          idx >= 8 ? " deferred-row" : ""
                        }`}
                      >
                        {acc && (
                          <div
                            className="absolute top-0 left-0 w-1 h-full"
                            style={{ backgroundColor: isTransfer ? "#3b82f6" : acc.color }}
                          />
                        )}

                        <div className="flex items-center gap-3 flex-1 min-w-0 pl-1">
                          <TransactionIcon
                            transaction={tx}
                            className="w-9 h-9 sm:w-10 sm:h-10 text-xs sm:text-sm shrink-0"
                            iconClassName="w-4 h-4"
                          />

                          <div className="flex flex-col min-w-0 flex-1">
                            <span className="font-medium text-foreground truncate text-sm">
                              {isTransfer
                                ? "โอนเงิน"
                                : (tx.category === "ให้ยืม" || tx.category === "ได้รับคืน") && tx.note
                                  ? `${tx.category}: ${tx.note}`
                                  : tx.category}
                            </span>

                            {/* Mobile subtitle */}
                            <div className="flex items-center gap-1.5 mt-0.5 min-w-0 sm:hidden">
                              <span className="text-[11px] text-muted-foreground truncate">
                                {formatThaiDate(tx.date, "d MMM HH:mm")}
                              </span>
                              {isTransfer ? (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-medium truncate max-w-[90px]">
                                  {acc?.name}→{toAcc?.name}
                                </span>
                              ) : acc ? (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground truncate max-w-[72px]">
                                  {acc.name}
                                </span>
                              ) : null}
                              {tx.category === "ให้ยืม" && tx.isForgiven && (
                                <HeartHandshake className="w-3 h-3 text-rose-500 shrink-0" />
                              )}
                            </div>

                            {/* Desktop subtitle */}
                            <div className="hidden sm:flex items-center gap-2 mt-0.5 flex-wrap min-w-0">
                              {isTransfer ? (
                                <span className="text-[11px] px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-300 font-medium inline-flex items-center gap-1 truncate max-w-[200px]">
                                  <span className="truncate">{acc?.name}</span>
                                  <ArrowRight className="w-3 h-3 shrink-0" />
                                  <span className="truncate">{toAcc?.name}</span>
                                </span>
                              ) : acc ? (
                                <span className="text-[11px] px-2 py-0.5 rounded-md bg-muted text-muted-foreground font-medium truncate max-w-[120px]">
                                  {acc.name}
                                </span>
                              ) : null}
                              {tx.category === "ให้ยืม" && tx.isForgiven ? (
                                <span className="text-[11px] px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-700 dark:text-rose-400 font-medium inline-flex items-center gap-1">
                                  <HeartHandshake className="w-3 h-3" />
                                  ยกหนี้แล้ว
                                </span>
                              ) : isLendingTransaction(tx) ? (
                                <span className="text-[11px] px-2 py-0.5 rounded-md bg-violet-500/10 text-violet-700 dark:text-violet-300 font-medium">
                                  ไม่นับในงบ
                                </span>
                              ) : null}
                              <span className="text-xs text-muted-foreground truncate flex-1 min-w-0">
                                {formatThaiDate(tx.date, "d MMM yyyy HH:mm")}
                                {tx.note && ` · ${tx.note}`}
                              </span>
                            </div>

                            {tx.tags && tx.tags.length > 0 && (
                              <div className="flex items-center gap-1 mt-1 flex-wrap">
                                {tx.tags.map((tag) => (
                                  <button
                                    key={tag}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setTableTagFilter(tableTagFilter === tag ? "all" : tag);
                                      setCurrentPage(1);
                                    }}
                                    className={`text-[10px] px-1.5 py-0.5 rounded font-medium transition-colors ${
                                      tableTagFilter === tag
                                        ? "bg-primary text-primary-foreground"
                                        : "bg-primary/10 text-primary hover:bg-primary/20"
                                    }`}
                                  >
                                    #{tag}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                          <div className="flex flex-col items-end tabular-nums">
                            <TransactionAmount
                              transaction={tx}
                              className="text-xs sm:text-sm font-semibold tabular-nums"
                              minimumFractionDigits={2}
                              maximumFractionDigits={2}
                            />
                            {isLendingTransaction(tx) && (
                              <span className="text-[10px] text-muted-foreground">
                                {tx.category === "ให้ยืม" ? "ให้ยืม" : "รับคืน"}
                              </span>
                            )}
                          </div>

                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => e.stopPropagation()}
                                className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {tx.category === "ให้ยืม" && (
                                <>
                                  <DropdownMenuItem
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleForgiveDebt(tx);
                                    }}
                                    className="cursor-pointer text-amber-600 dark:text-amber-400 focus:text-amber-600"
                                  >
                                    <HeartHandshake className="h-4 w-4 mr-2" />
                                    {tx.isForgiven ? "ยกเลิกการยกหนี้" : "ยกหนี้ให้ (คิดเป็นรายจ่าย)"}
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                </>
                              )}
                              <DropdownMenuItem
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleEditTx(tx);
                                }}
                                className="cursor-pointer"
                              >
                                <Edit2 className="h-4 w-4 mr-2" /> แก้ไขรายการ
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setTxIdToDelete(tx.id);
                                }}
                                className="text-destructive focus:text-destructive cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4 mr-2" /> ลบรายการ
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                    );
                  })}

                  {totalPages > 1 && (
                    <div className="flex justify-between items-center px-4 sm:px-5 py-3 bg-muted/15 text-xs">
                      <span className="text-muted-foreground tabular-nums">
                        หน้า {currentPage} จาก {totalPages}
                      </span>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                          disabled={currentPage === 1}
                          className="h-7 text-xs px-3"
                        >
                          ก่อนหน้า
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                          disabled={currentPage === totalPages}
                          className="h-7 text-xs px-3"
                        >
                          ถัดไป
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-12 text-muted-foreground flex flex-col items-center px-4">
                  <div className="w-12 h-12 bg-muted rounded-full flex items-center justify-center mb-3">
                    <TrendingDown className="w-6 h-6 opacity-40" />
                  </div>
                  <p className="mb-1 font-medium text-foreground text-sm">
                    {hasActiveTableFilters ? "ไม่พบรายการที่ตรงกับเงื่อนไขที่กรอง" : "ยังไม่มีรายการในรอบนี้"}
                  </p>
                  {hasActiveTableFilters ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={resetTableFilters}
                      className="mt-2 h-8 text-xs gap-1.5"
                    >
                      <X className="w-3.5 h-3.5" />
                      ล้างตัวกรองทั้งหมด
                    </Button>
                  ) : (
                    <p className="text-xs">เพิ่มรายการแรกเพื่อเริ่มติดตามรายรับ–รายจ่ายของคุณ</p>
                  )}
                  {accounts.length === 0 && (
                    <p className="text-xs text-destructive mt-2">
                      กรุณาสร้างบัญชีก่อนเพิ่มรายการธุรกรรม
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      </main>

      <TransactionModal
        scanMode={scanMode}
        isOpen={isModalOpen}
        onClose={handleCloseTxModal}
        existingTransaction={transactionToEdit}
        accounts={accounts}
      />

      <TransactionDetailsModal
        isOpen={isViewModalOpen}
        onClose={() => {
          setIsViewModalOpen(false);
          setTimeout(() => setTransactionToView(undefined), 300);
        }}
        transaction={transactionToView}
        accounts={accounts}
        onToggleForgive={handleToggleForgiveDebt}
      />

      <AccountModal
        isOpen={isAccountModalOpen}
        onClose={handleCloseAccountModal}
        existingAccount={accountToEdit}
        currentBalance={accountToEdit ? getAccountBalance(accountToEdit.id) : undefined}
        onDelete={requestDeleteAccount}
      />

      <BudgetModal
        isOpen={isBudgetModalOpen}
        onClose={() => setIsBudgetModalOpen(false)}
        currentBudget={userSettings?.monthlyBudget || 0}
        currentPayday={userSettings?.paydayDate || 1}
        currentCategoryBudgets={userSettings?.categoryBudgets}
      />

      <LendingHistoryModal
        isOpen={isLendingHistoryOpen}
        onClose={() => setIsLendingHistoryOpen(false)}
        transactions={transactions}
        accounts={accounts}
        onToggleForgive={handleToggleForgiveDebt}
        onForgivePerson={handleForgivePerson}
      />

      <ProfileModal isOpen={isProfileModalOpen} onClose={() => setIsProfileModalOpen(false)} />

      <ClearDataModal
        isOpen={isClearDataModalOpen}
        onClose={() => setIsClearDataModalOpen(false)}
      />

      <AlertDialog open={!!txIdToDelete} onOpenChange={(open) => !open && setTxIdToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการลบรายการธุรกรรม</AlertDialogTitle>
            <AlertDialogDescription>
              ต้องการลบรายการนี้หรือไม่? ยอดคงเหลือของบัญชีที่เกี่ยวข้องจะถูกคำนวณใหม่อัตโนมัติ
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteTx}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              ลบรายการ
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!accountIdToDelete}
        onOpenChange={(open) => !open && setAccountIdToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการลบบัญชี</AlertDialogTitle>
            <AlertDialogDescription>
              ต้องการลบบัญชีนี้หรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteAccount}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              ลบบัญชี
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
