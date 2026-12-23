"use client";

import type { BudgetQuotaMode } from "@/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HelpTip } from "@/components/HelpTip";
import { Layers, SlidersHorizontal, Target } from "lucide-react";
import { EXPENSE_GROUPS_META, formatBaht } from "./formatters";

export interface CategoryBudgetItem {
  category: string;
  cap: number;
  spent: number;
  pct: number;
  remaining: number;
}

interface DashboardBudgetSectionProps {
  loadingTxs: boolean;
  hideBalance: boolean;
  totalExpense: number;
  expensesByBucket: Record<string, number>;
  netBalanceMonthly: number;
  budget: number;
  percentUsed: number;
  isOverBudget: boolean;
  isCurrentMonth: boolean;
  rawPlan: { reserved: number } | undefined;
  budgetQuotaMode: BudgetQuotaMode;
  onBudgetQuotaModeChange: (mode: BudgetQuotaMode) => void;
  spentToday: number;
  averageBudgetPerDay: number;
  remainingDailyBudget: number;
  futureAverageBudget: number;
  categoryBudgetItems: CategoryBudgetItem[];
  tableCategoryFilter: string;
  onSelectCategoryFilter: (category: string) => void;
  onOpenBudgetModal: () => void;
}

export function DashboardBudgetSection({
  loadingTxs,
  hideBalance,
  totalExpense,
  expensesByBucket,
  netBalanceMonthly,
  budget,
  percentUsed,
  isOverBudget,
  isCurrentMonth,
  rawPlan,
  budgetQuotaMode,
  onBudgetQuotaModeChange,
  spentToday,
  averageBudgetPerDay,
  remainingDailyBudget,
  futureAverageBudget,
  categoryBudgetItems,
  tableCategoryFilter,
  onSelectCategoryFilter,
  onOpenBudgetModal,
}: DashboardBudgetSectionProps) {
  return (
    <>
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
                    onValueChange={(val) => onBudgetQuotaModeChange(val as BudgetQuotaMode)}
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
                    <span className="inline-flex items-center gap-1.5">
                      งบแยกตามหมวดหมู่
                      <HelpTip
                        title="งบแยกตามหมวดหมู่"
                        content="เพดานงบรายหมวดที่ตั้งไว้ในหน้าตั้งงบ สามารถคลิกที่แต่ละการ์ดเพื่อกรองดูรายการของหมวดนั้นได้ทันที"
                        align="start"
                      />
                    </span>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    คลิกที่หมวดเพื่อกรองดูรายการในรอบนี้
                  </CardDescription>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={onOpenBudgetModal}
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
                      onClick={() => onSelectCategoryFilter(item.category)}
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
    </>
  );
}
