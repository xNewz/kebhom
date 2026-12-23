"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { HelpTip } from "@/components/HelpTip";
import { PiggyBank, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { formatBaht } from "./formatters";

interface DashboardKpiStripProps {
  loadingTxs: boolean;
  loadingAccs: boolean;
  hideBalance: boolean;
  overallBalance: number;
  totalOutstandingDebt: number;
  accountsCount: number;
  totalIncome: number;
  incomeTxCount: number;
  totalExpense: number;
  expenseTxCount: number;
  budget: number;
  percentUsed: number;
  netBalanceMonthly: number;
  savingsRateMonthly: number | null;
  onGoToDebts: () => void;
}

export function DashboardKpiStrip({
  loadingTxs,
  loadingAccs,
  hideBalance,
  overallBalance,
  totalOutstandingDebt,
  accountsCount,
  totalIncome,
  incomeTxCount,
  totalExpense,
  expenseTxCount,
  budget,
  percentUsed,
  netBalanceMonthly,
  savingsRateMonthly,
  onGoToDebts,
}: DashboardKpiStripProps) {
  return (
    <section data-tour="kpi-strip" className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
      <Card className="shadow-none">
        <CardContent className="p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">
              เงินคงเหลือรวม
              <HelpTip
                title="เงินคงเหลือรวม"
                content="ยอดเงินตั้งต้นของทุกบัญชี + รายรับทั้งหมด − รายจ่ายทั้งหมดที่ผ่านมา (ไม่รวมหนี้สินในหน้าจัดการหนี้)"
                align="start"
              />
            </span>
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
                    onClick={onGoToDebts}
                    className="hover:text-foreground transition-colors underline-offset-2 hover:underline"
                  >
                    หนี้คงเหลือ {hideBalance ? "฿***" : formatBaht(totalOutstandingDebt)}
                  </button>
                ) : (
                  `จาก ${accountsCount} บัญชี`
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
            <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">
              สุทธิรอบนี้
              <HelpTip
                title="สุทธิรอบนี้"
                content="รายรับรอบนี้ − รายจ่ายรอบนี้ พร้อมแสดงอัตราการออม (ไม่นับการโอนระหว่างบัญชีและเงินให้ยืม)"
                align="end"
              />
            </span>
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
  );
}
