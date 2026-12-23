import type { Account, Transaction } from "@/types";

export interface ExportCategoryRow {
  name: string;
  value: number;
  count: number;
  share: number;
  group?: string;
}

export interface ExportMonthlyPoint {
  month: string;
  fullMonth: string;
  monthIndex: number;
  income: number;
  expense: number;
  balance: number;
  cumulative: number;
  savingsRate: number | null;
}

export interface ExportOutstandingLend {
  note: string;
  totalLent: number;
  totalReceived: number;
  balance: number;
  latestDate: string;
}

export interface ReportExportPayload {
  viewMode: "monthly" | "yearly";
  selectedYear: number;
  selectedMonth: number;
  periodTitle: string;
  periodFileSlug: string;
  userEmail?: string | null;
  periodIncome: number;
  periodExpense: number;
  netBalance: number;
  savingsRate: number | null;
  periodTxCount: number;
  groupMap: Record<string, number>;
  yearlyData: ExportMonthlyPoint[];
  sortedIncomeCategories: ExportCategoryRow[];
  sortedExpenseCategories: ExportCategoryRow[];
  periodTransactions: Transaction[];
  accounts: Account[];
  outstandingLends: ExportOutstandingLend[];
}

export interface TransactionsExportPayload {
  periodLabel: string;
  fileName: string;
  transactions: Transaction[];
  accounts: Account[];
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  userEmail?: string | null;
}
