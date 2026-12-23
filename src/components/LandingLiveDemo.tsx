"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import type { Account, BudgetQuotaMode, Transaction } from "@/types";
import { DashboardKpiStrip } from "@/components/dashboard/DashboardKpiStrip";
import { DashboardAccountsSection } from "@/components/dashboard/DashboardAccountsSection";
import { DashboardBudgetSection } from "@/components/dashboard/DashboardBudgetSection";
import { DashboardChartsSection } from "@/components/dashboard/DashboardChartsSection";
import { DashboardTransactionsSection } from "@/components/dashboard/DashboardTransactionsSection";
import type { MobileChartTab } from "@/components/dashboard/formatters";
import { formatThaiDate } from "@/lib/utils";

const DEMO_NOW = Date.now();
const isoDaysAgo = (days: number, hour = 12, minute = 30) => {
  const d = new Date(DEMO_NOW - days * 86400000);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

const DEMO_ACCOUNTS: Account[] = [
  {
    id: "demo-kbank",
    userId: "demo",
    name: "MAKE by KBank",
    bankSymbol: "MAKE",
    initialBalance: 48250,
    color: "#00a950",
    createdAt: DEMO_NOW - 90 * 86400000,
  },
  {
    id: "demo-linebk",
    userId: "demo",
    name: "LINE BK",
    bankSymbol: "LINEBK",
    initialBalance: 19623,
    color: "#06c755",
    createdAt: DEMO_NOW - 70 * 86400000,
  },
  {
    id: "demo-dime",
    userId: "demo",
    name: "Dime! Save",
    bankSymbol: "DIME",
    initialBalance: 29000,
    color: "#2dd4bf",
    createdAt: DEMO_NOW - 50 * 86400000,
  },
];

const DEMO_BALANCES: Record<string, number> = {
  "demo-kbank": 48250,
  "demo-linebk": 19623,
  "demo-dime": 29000,
};

const DEMO_TRANSACTIONS: Transaction[] = [
  {
    id: "tx-1",
    userId: "demo",
    accountId: "demo-kbank",
    amount: 42000,
    type: "income",
    category: "เงินเดือน",
    date: isoDaysAgo(10, 9, 0),
    note: "เงินเดือนประจำรอบ",
    tags: ["รายได้หลัก"],
    createdAt: DEMO_NOW - 10 * 86400000,
  },
  {
    id: "tx-2",
    userId: "demo",
    accountId: "demo-linebk",
    amount: 6500,
    type: "income",
    category: "ฟรีแลนซ์/งานเสริม",
    date: isoDaysAgo(6, 16, 15),
    note: "งานออกแบบเว็บลูกค้า",
    tags: ["งานเสริม"],
    createdAt: DEMO_NOW - 6 * 86400000,
  },
  {
    id: "tx-3",
    userId: "demo",
    accountId: "demo-kbank",
    amount: 6500,
    type: "expense",
    category: "ค่าเช่าห้อง",
    date: isoDaysAgo(9, 10, 30),
    note: "ค่าเช่าคอนโด",
    tags: ["รายจ่ายประจำ"],
    createdAt: DEMO_NOW - 9 * 86400000,
  },
  {
    id: "tx-4",
    userId: "demo",
    accountId: "demo-kbank",
    amount: 3500,
    type: "expense",
    category: "สินเชื่อ/ผ่อนชำระ",
    date: isoDaysAgo(8, 11, 20),
    note: "ค่างวดผ่อนมือถือ 0%",
    tags: ["หนี้"],
    createdAt: DEMO_NOW - 8 * 86400000,
  },
  {
    id: "tx-5",
    userId: "demo",
    accountId: "demo-linebk",
    amount: 145,
    type: "expense",
    category: "อาหาร",
    date: isoDaysAgo(0, 12, 10),
    note: "ข้าวกลางวัน + กาแฟเย็น",
    tags: ["ออฟฟิศ"],
    createdAt: DEMO_NOW - 3600000,
  },
  {
    id: "tx-6",
    userId: "demo",
    accountId: "demo-linebk",
    amount: 420,
    type: "expense",
    category: "อาหาร",
    date: isoDaysAgo(1, 19, 5),
    note: "มื้อเย็นกับเพื่อน",
    tags: ["อาหาร"],
    createdAt: DEMO_NOW - 86400000,
  },
  {
    id: "tx-7",
    userId: "demo",
    accountId: "demo-kbank",
    amount: 5000,
    type: "transfer",
    toAccountId: "demo-dime",
    category: "โอนเงิน",
    date: isoDaysAgo(5, 8, 45),
    note: "เก็บออมเข้าบัญชีดอกเบี้ยสูง",
    tags: ["ออมเงิน"],
    createdAt: DEMO_NOW - 5 * 86400000,
  },
  {
    id: "tx-8",
    userId: "demo",
    accountId: "demo-linebk",
    amount: 1200,
    type: "expense",
    category: "เดินทาง",
    date: isoDaysAgo(4, 18, 0),
    note: "เติมเงินบัตรรถไฟฟ้า",
    tags: ["เดินทาง"],
    createdAt: DEMO_NOW - 4 * 86400000,
  },
  {
    id: "tx-9",
    userId: "demo",
    accountId: "demo-dime",
    amount: 5000,
    type: "expense",
    category: "การลงทุน",
    date: isoDaysAgo(3, 14, 20),
    note: "DCA กองทุนรวม",
    tags: ["ลงทุน"],
    createdAt: DEMO_NOW - 3 * 86400000,
  },
  {
    id: "tx-10",
    userId: "demo",
    accountId: "demo-linebk",
    amount: 1512,
    type: "expense",
    category: "ช้อปปิ้ง",
    date: isoDaysAgo(2, 21, 10),
    note: "ของใช้ในบ้าน",
    tags: ["บ้าน"],
    createdAt: DEMO_NOW - 2 * 86400000,
  },
];

const DEMO_PIE_DATA = [
  { name: "ค่าเช่าห้อง", value: 6500, share: 35.6 },
  { name: "การลงทุน", value: 5000, share: 27.4 },
  { name: "สินเชื่อ/ผ่อนชำระ", value: 3500, share: 19.1 },
  { name: "ช้อปปิ้ง", value: 1512, share: 8.3 },
  { name: "เดินทาง", value: 1200, share: 6.6 },
  { name: "อาหาร", value: 565, share: 3.1 },
];

const DEMO_CATEGORY_BUDGETS = [
  { category: "อาหาร", cap: 6000, spent: 4920, pct: 82, remaining: 1080 },
  { category: "เดินทาง", cap: 2000, spent: 1200, pct: 60, remaining: 800 },
  { category: "ช้อปปิ้ง", cap: 1500, spent: 1512, pct: 100.8, remaining: -12 },
];

const DEMO_EXPENSES_BY_BUCKET: Record<string, number> = {
  "รายจ่ายคงที่": 6500,
  "รายจ่ายผันแปร": 3277,
  "เงินออม/เงินลงทุน": 5000,
  "เงินผ่อนหนี้": 3500,
};

const notifyDemo = () => {};

const subscribeDesktop = (onStoreChange: () => void) => {
  const mql = window.matchMedia("(min-width: 1024px)");
  mql.addEventListener("change", onStoreChange);
  return () => mql.removeEventListener("change", onStoreChange);
};

export type LandingDemoSection = "kpi" | "accounts" | "budget" | "charts" | "transactions";

export function LandingLiveDemo({ section }: { section: LandingDemoSection }) {
  const isDesktop = useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => true
  );
  const [budgetQuotaMode, setBudgetQuotaMode] = useState<BudgetQuotaMode>("reserved");
  const [mobileChartsOpen, setMobileChartsOpen] = useState(true);
  const [mobileChartTab, setMobileChartTab] = useState<MobileChartTab>("pie");

  const [tableSearch, setTableSearch] = useState("");
  const [tableTypeFilter, setTableTypeFilter] = useState<"all" | "expense" | "income" | "transfer">("all");
  const [tableCategoryFilter, setTableCategoryFilter] = useState("all");
  const [tableAccountFilter, setTableAccountFilter] = useState("all");
  const [tableDateFilter, setTableDateFilter] = useState("all");
  const [tableTagFilter, setTableTagFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);

  const cycleStartDate = useMemo(() => {
    const d = new Date(DEMO_NOW - 11 * 86400000);
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const dailyData = useMemo(() => {
    const days: Array<{ day: number; displayDate: string; income: number; expense: number }> = [];
    for (let i = 10; i >= 0; i--) {
      const d = new Date(DEMO_NOW - i * 86400000);
      const dayKey = d.getDate();
      const label = formatThaiDate(d, "d MMM");
      let inc = 0;
      let exp = 0;
      for (const tx of DEMO_TRANSACTIONS) {
        const td = new Date(tx.date);
        if (td.getDate() === dayKey && td.getMonth() === d.getMonth()) {
          if (tx.type === "income") inc += tx.amount;
          if (tx.type === "expense") exp += tx.amount;
        }
      }
      days.push({ day: dayKey, displayDate: label, income: inc, expense: exp });
    }
    return days;
  }, []);

  const availableCategories = useMemo(
    () => Array.from(new Set(DEMO_TRANSACTIONS.map((t) => t.category))),
    []
  );

  const availableTags = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const tx of DEMO_TRANSACTIONS) {
      for (const tag of tx.tags || []) {
        counts[tag] = (counts[tag] || 0) + 1;
      }
    }
    return Object.entries(counts).map(([tag, count]) => ({ tag, count }));
  }, []);

  const filteredTxs = useMemo(() => {
    return DEMO_TRANSACTIONS.filter((tx) => {
      if (tableTypeFilter !== "all" && tx.type !== tableTypeFilter) return false;
      if (tableCategoryFilter !== "all" && tx.category !== tableCategoryFilter) return false;
      if (tableAccountFilter !== "all" && tx.accountId !== tableAccountFilter) return false;
      if (tableTagFilter !== "all" && !(tx.tags || []).includes(tableTagFilter)) return false;
      if (tableDateFilter !== "all") {
        const d = new Date(tx.date);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        if (key !== tableDateFilter) return false;
      }
      if (tableSearch.trim()) {
        const q = tableSearch.toLowerCase();
        const hit =
          tx.category.toLowerCase().includes(q) ||
          (tx.note || "").toLowerCase().includes(q) ||
          (tx.tags || []).some((tag) => tag.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [tableSearch, tableTypeFilter, tableCategoryFilter, tableAccountFilter, tableDateFilter, tableTagFilter]);

  const filteredTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filteredTxs) {
      if (tx.type === "income") income += tx.amount;
      if (tx.type === "expense") expense += tx.amount;
    }
    return { income, expense };
  }, [filteredTxs]);

  const hasActiveFilters =
    Boolean(tableSearch.trim()) ||
    tableTypeFilter !== "all" ||
    tableCategoryFilter !== "all" ||
    tableAccountFilter !== "all" ||
    tableDateFilter !== "all" ||
    tableTagFilter !== "all";

  const resetFilters = () => {
    setTableSearch("");
    setTableTypeFilter("all");
    setTableCategoryFilter("all");
    setTableAccountFilter("all");
    setTableDateFilter("all");
    setTableTagFilter("all");
    setCurrentPage(1);
  };

  if (section === "kpi") {
    return (
      <DashboardKpiStrip
        loadingTxs={false}
        loadingAccs={false}
        hideBalance={false}
        overallBalance={96873}
        totalOutstandingDebt={14500}
        accountsCount={DEMO_ACCOUNTS.length}
        totalIncome={48500}
        incomeTxCount={2}
        totalExpense={18277}
        expenseTxCount={7}
        budget={25000}
        percentUsed={73.1}
        netBalanceMonthly={30223}
        savingsRateMonthly={62.3}
        onGoToDebts={notifyDemo}
      />
    );
  }

  if (section === "accounts") {
    return (
      <div className="space-y-4">
        <DashboardAccountsSection
          loadingAccs={false}
          accounts={DEMO_ACCOUNTS}
          hideBalance={false}
          getAccountBalance={(id) => DEMO_BALANCES[id] ?? 0}
          onAddAccount={notifyDemo}
          onEditAccount={notifyDemo}
          onDeleteAccount={notifyDemo}
          outstandingLends={[]}
          totalOutstandingLend={0}
          reminderByNote={{}}
          onOpenLendingHistory={notifyDemo}
          onForgivePerson={notifyDemo}
        />
      </div>
    );
  }

  if (section === "budget") {
    return (
      <div className="space-y-4">
        <DashboardBudgetSection
          loadingTxs={false}
          hideBalance={false}
          totalExpense={18277}
          expensesByBucket={DEMO_EXPENSES_BY_BUCKET}
          netBalanceMonthly={30223}
          budget={25000}
          percentUsed={73.1}
          isOverBudget={false}
          isCurrentMonth={true}
          rawPlan={{ reserved: 4140 }}
          budgetQuotaMode={budgetQuotaMode}
          onBudgetQuotaModeChange={setBudgetQuotaMode}
          spentToday={145}
          averageBudgetPerDay={budgetQuotaMode === "reserved" ? 215 : 560}
          remainingDailyBudget={budgetQuotaMode === "reserved" ? 70 : 415}
          futureAverageBudget={budgetQuotaMode === "reserved" ? 215 : 560}
          categoryBudgetItems={DEMO_CATEGORY_BUDGETS}
          tableCategoryFilter={tableCategoryFilter}
          onSelectCategoryFilter={(cat) => {
            setTableCategoryFilter((prev) => (prev === cat ? "all" : cat));
          }}
          onOpenBudgetModal={notifyDemo}
        />
      </div>
    );
  }

  if (section === "charts") {
    return (
      <DashboardChartsSection
        isDesktop={isDesktop}
        loadingTxs={false}
        hideBalance={false}
        mobileChartsOpen={mobileChartsOpen}
        onToggleMobileCharts={() => setMobileChartsOpen((v) => !v)}
        mobileChartTab={mobileChartTab}
        onMobileChartTabChange={setMobileChartTab}
        pieChartData={DEMO_PIE_DATA}
        dailyData={dailyData}
        hasFilteredTransactions={true}
      />
    );
  }

  return (
    <DashboardTransactionsSection
      loadingTxs={false}
      hideBalance={false}
      transactions={DEMO_TRANSACTIONS}
      filteredTransactionsCount={filteredTxs.length}
      transactionsForTable={filteredTxs}
      paginatedTransactions={filteredTxs.slice((currentPage - 1) * 5, currentPage * 5)}
      accounts={DEMO_ACCOUNTS}
      cycleStartDate={cycleStartDate}
      daysInMonth={11}
      availableCategories={availableCategories}
      availableTags={availableTags}
      tableSearch={tableSearch}
      onTableSearchChange={(v) => {
        setTableSearch(v);
        setCurrentPage(1);
      }}
      tableTypeFilter={tableTypeFilter}
      onTableTypeFilterChange={(v) => {
        setTableTypeFilter(v);
        setCurrentPage(1);
      }}
      tableCategoryFilter={tableCategoryFilter}
      onTableCategoryFilterChange={(v) => {
        setTableCategoryFilter(v);
        setCurrentPage(1);
      }}
      tableAccountFilter={tableAccountFilter}
      onTableAccountFilterChange={(v) => {
        setTableAccountFilter(v);
        setCurrentPage(1);
      }}
      tableDateFilter={tableDateFilter}
      onTableDateFilterChange={(v) => {
        setTableDateFilter(v);
        setCurrentPage(1);
      }}
      tableTagFilter={tableTagFilter}
      onTableTagFilterChange={(v) => {
        setTableTagFilter(v);
        setCurrentPage(1);
      }}
      hasActiveTableFilters={hasActiveFilters}
      filteredTableTotals={filteredTotals}
      onResetTableFilters={resetFilters}
      onExport={notifyDemo}
      currentPage={currentPage}
      totalPages={Math.max(1, Math.ceil(filteredTxs.length / 5))}
      onPageChange={setCurrentPage}
      onViewTx={notifyDemo}
      onEditTx={notifyDemo}
      onDeleteTx={notifyDemo}
      onToggleForgiveDebt={notifyDemo}
    />
  );
}
