"use client";

import { credited } from "@/lib/payoff";
import { SpendingPlan } from "@/components/SpendingPlan";
import { dailyLimit, spending } from "@/lib/money";
import { cycleRange, getCurrentCycleMonthYear } from "@/lib/cycle";
import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { usePrivacy } from "@/contexts/PrivacyContext";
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
  isLendingExpense,
  isLendingIncome,
} from "@/types";
import { Button } from "@/components/ui/button";
import {
  Plus,
  PlusCircle,
  CreditCard,
  Eye,
  EyeOff,
  SlidersHorizontal,
  Lock,
} from "lucide-react";
import { QuickTemplatesBar } from "@/components/QuickTemplatesBar";
import { TransactionModal } from "@/components/TransactionModal";
import { TransactionDetailsModal } from "@/components/TransactionDetailsModal";
import { AccountModal } from "@/components/AccountModal";
import { ReconcileAccountModal } from "@/components/ReconcileAccountModal";
import { BudgetModal } from "@/components/BudgetModal";
import { LendingHistoryModal } from "@/components/LendingHistoryModal";
import { ProfileModal } from "@/components/ProfileModal";
import { ClearDataModal } from "@/components/ClearDataModal";
import { ModeToggle } from "@/components/ModeToggle";
import { format } from "date-fns";
import { formatThaiDate } from "@/lib/utils";
import { exportTransactionsToExcel } from "@/lib/reportExport";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { LendReminderBell, LendReminderBanner } from "@/components/LendReminders";
import {
  computeLendReminders,
  DEFAULT_LEND_REMINDER_DAYS,
} from "@/lib/lendReminders";
import { getLendingIncomeExcessMap } from "@/lib/lendingIncome";
import {
  MONTHS,
  type MobileChartTab,
  type ViewMode,
} from "@/components/dashboard/formatters";
import { DashboardKpiStrip } from "@/components/dashboard/DashboardKpiStrip";
import { DashboardBudgetSection } from "@/components/dashboard/DashboardBudgetSection";
import { DashboardAccountsSection } from "@/components/dashboard/DashboardAccountsSection";
import { DashboardChartsSection } from "@/components/dashboard/DashboardChartsSection";
import { DashboardTransactionsSection } from "@/components/dashboard/DashboardTransactionsSection";
import { LandingPage } from "@/components/LandingPage";

export default function Dashboard() {
  const { user, loading } = useAuth();
  const { hideBalance, toggleHideBalance, isLockEnabled, lockNow } = usePrivacy();
  const router = useRouter();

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
  const [accountToReconcile, setAccountToReconcile] = useState<Account | undefined>(undefined);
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

  const totalExpense = filteredTransactions.reduce((sum, t) => sum + spending(t), 0);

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
    const totalPaid = paidTxs.reduce((acc, t) => acc + credited(t, !!d.installments?.length), 0);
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
    const periodLabel = `${viewMode === "calendar" ? "ปฏิทิน" : "รอบบิล"}: ${formatThaiDate(
      cycleStartDate,
      "d MMM"
    )} – ${formatThaiDate(cycleEndDate, "d MMM yy")}`;
    exportTransactionsToExcel({
      periodLabel,
      fileName: `kebhom-transactions-${selectedYear}-${String(selectedMonth + 1).padStart(2, "0")}.xlsx`,
      transactions: filteredTransactions,
      accounts,
      totalIncome,
      totalExpense,
      netBalance: netBalanceMonthly,
      userEmail: user?.email,
    });
    toast.success("ส่งออกไฟล์ Excel (.xlsx) สำเร็จ");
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
  const averageBudgetPerDay = isCurrentMonth
    ? daily.limit - Math.min(spentToday, currentPlan?.fixedToday ?? 0)
    : budget / daysInMonth;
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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
        กำลังโหลด...
      </div>
    );
  }

  if (!user) {
    return <LandingPage />;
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

          <div className="flex gap-1.5 items-center shrink-0">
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
            {isLockEnabled && (
              <Button
                variant="outline"
                size="icon"
                onClick={lockNow}
                className="w-8 h-8 sm:w-9 sm:h-9"
                title="ล็อกแอปตอนนี้"
                aria-label="ล็อกแอปตอนนี้"
              >
                <Lock className="w-4 h-4 text-muted-foreground" />
              </Button>
            )}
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
              <SelectTrigger className="w-28.75 sm:w-32.5 h-9 bg-card text-xs sm:text-sm font-medium">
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
              <SelectTrigger className="w-19.5 sm:w-22 h-9 bg-card text-xs sm:text-sm font-medium">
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

        <DashboardKpiStrip
          loadingTxs={loadingTxs}
          loadingAccs={loadingAccs}
          hideBalance={hideBalance}
          overallBalance={overallBalance}
          totalOutstandingDebt={totalOutstandingDebt}
          accountsCount={accounts.length}
          totalIncome={totalIncome}
          incomeTxCount={incomeTxCount}
          totalExpense={totalExpense}
          expenseTxCount={expenseTxCount}
          budget={budget}
          percentUsed={percentUsed}
          netBalanceMonthly={netBalanceMonthly}
          savingsRateMonthly={savingsRateMonthly}
          onGoToDebts={() => router.push("/debts")}
        />

        {!hideBalance && <DebtCalendar plan={reserve} compact />}
        {reserve && <SpendingPlan balance={reserve.liquid} reserved={reserve.reserved} hidden={hideBalance} />}

        {/* Quick Templates (1-Click Logging) */}
        <QuickTemplatesBar
          templates={userSettings?.quickTemplates || []}
          accounts={accounts}
          hideBalance={hideBalance}
        />

        <DashboardBudgetSection
          loadingTxs={loadingTxs}
          hideBalance={hideBalance}
          totalExpense={totalExpense}
          expensesByBucket={expensesByBucket}
          netBalanceMonthly={netBalanceMonthly}
          budget={budget}
          percentUsed={percentUsed}
          isOverBudget={isOverBudget}
          isCurrentMonth={isCurrentMonth}
          rawPlan={rawPlan}
          budgetQuotaMode={budgetQuotaMode}
          onBudgetQuotaModeChange={handleBudgetQuotaModeChange}
          spentToday={spentToday}
          averageBudgetPerDay={averageBudgetPerDay}
          remainingDailyBudget={remainingDailyBudget}
          futureAverageBudget={futureAverageBudget}
          categoryBudgetItems={categoryBudgetItems}
          tableCategoryFilter={tableCategoryFilter}
          onSelectCategoryFilter={(category) => {
            const isSelected = tableCategoryFilter === category;
            setTableCategoryFilter(isSelected ? "all" : category);
            setCurrentPage(1);
            if (!isSelected) {
              document
                .getElementById("transactions-section")
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            }
          }}
          onOpenBudgetModal={() => setIsBudgetModalOpen(true)}
        />

        <DashboardAccountsSection
          loadingAccs={loadingAccs}
          accounts={accounts}
          hideBalance={hideBalance}
          getAccountBalance={getAccountBalance}
          onAddAccount={() => {
            setAccountToEdit(undefined);
            setIsAccountModalOpen(true);
          }}
          onEditAccount={handleEditAccount}
          onReconcileAccount={(acc) => setAccountToReconcile(acc)}
          onDeleteAccount={requestDeleteAccount}
          outstandingLends={outstandingLends}
          totalOutstandingLend={totalOutstandingLend}
          reminderByNote={reminderByNote}
          onOpenLendingHistory={() => setIsLendingHistoryOpen(true)}
          onForgivePerson={handleForgivePerson}
        />

        <DashboardChartsSection
          isDesktop={isDesktop}
          loadingTxs={loadingTxs}
          hideBalance={hideBalance}
          mobileChartsOpen={mobileChartsOpen}
          onToggleMobileCharts={() => setMobileChartsOpen(!mobileChartsOpen)}
          mobileChartTab={mobileChartTab}
          onMobileChartTabChange={setMobileChartTab}
          pieChartData={pieChartData}
          dailyData={dailyData}
          hasFilteredTransactions={filteredTransactions.length > 0}
        />

        <DashboardTransactionsSection
          loadingTxs={loadingTxs}
          hideBalance={hideBalance}
          transactions={transactions}
          filteredTransactionsCount={filteredTransactions.length}
          transactionsForTable={transactionsForTable}
          paginatedTransactions={paginatedTransactions}
          accounts={accounts}
          cycleStartDate={cycleStartDate}
          daysInMonth={daysInMonth}
          availableCategories={availableCategories}
          availableTags={availableTags}
          tableSearch={tableSearch}
          onTableSearchChange={(val) => {
            setTableSearch(val);
            setCurrentPage(1);
          }}
          tableTypeFilter={tableTypeFilter}
          onTableTypeFilterChange={(val) => {
            setTableTypeFilter(val);
            setCurrentPage(1);
          }}
          tableCategoryFilter={tableCategoryFilter}
          onTableCategoryFilterChange={(val) => {
            setTableCategoryFilter(val);
            setCurrentPage(1);
          }}
          tableAccountFilter={tableAccountFilter}
          onTableAccountFilterChange={(val) => {
            setTableAccountFilter(val);
            setCurrentPage(1);
          }}
          tableDateFilter={tableDateFilter}
          onTableDateFilterChange={(val) => {
            setTableDateFilter(val);
            setCurrentPage(1);
          }}
          tableTagFilter={tableTagFilter}
          onTableTagFilterChange={(val) => {
            setTableTagFilter(val);
            setCurrentPage(1);
          }}
          hasActiveTableFilters={hasActiveTableFilters}
          filteredTableTotals={filteredTableTotals}
          onResetTableFilters={resetTableFilters}
          onExport={handleExport}
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          onViewTx={handleViewTx}
          onEditTx={handleEditTx}
          onDeleteTx={setTxIdToDelete}
          onToggleForgiveDebt={handleToggleForgiveDebt}
        />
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
        onReconcile={(acc) => setAccountToReconcile(acc)}
      />

      <ReconcileAccountModal
        isOpen={!!accountToReconcile}
        onClose={() => setAccountToReconcile(undefined)}
        account={accountToReconcile}
        appBalance={accountToReconcile ? getAccountBalance(accountToReconcile.id) : 0}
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
