"use client";

import React, { useState, useMemo, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { Calculator, Flame, Snowflake, CheckCircle2, AlertTriangle } from "lucide-react";
import { HelpTip } from "@/components/HelpTip";

export interface PlannerDebtInput {
  id: string;
  name: string;
  currentOutstanding: number;
  interestRate?: number;
  color?: string;
}

interface SimulationResult {
  months: number;
  totalInterest: number;
  payoffOrder: { id: string; name: string; paidOffMonth: number; rate: number }[];
  timeline: { month: number; remaining: number }[];
  unpayable: boolean;
}

function formatBaht(value: number): string {
  return `฿${Math.max(0, Math.round(value)).toLocaleString("th-TH")}`;
}

function formatMonths(months: number): string {
  if (months <= 0) return "0 เดือน";
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return `${m} เดือน`;
  if (m === 0) return `${y} ปี`;
  return `${y} ปี ${m} เดือน`;
}

function simulatePayoff(
  debts: PlannerDebtInput[],
  monthlyBudget: number,
  strategy: "avalanche" | "snowball"
): SimulationResult {
  const MAX_MONTHS = 360;
  const items = debts
    .filter((d) => d.currentOutstanding > 0)
    .map((d) => ({
      id: d.id,
      name: d.name,
      balance: d.currentOutstanding,
      rate: (d.interestRate || 0) / 100 / 12,
      annualRate: d.interestRate || 0,
      paidOffMonth: 0,
    }));

  if (items.length === 0 || monthlyBudget <= 0) {
    return { months: 0, totalInterest: 0, payoffOrder: [], timeline: [], unpayable: true };
  }

  // Check if monthly budget covers first-month total interest
  const firstMonthInterest = items.reduce((s, d) => s + d.balance * d.rate, 0);
  if (monthlyBudget <= firstMonthInterest + 1) {
    return { months: MAX_MONTHS, totalInterest: 0, payoffOrder: [], timeline: [], unpayable: true };
  }

  let totalInterest = 0;
  const timeline: { month: number; remaining: number }[] = [
    { month: 0, remaining: Math.round(items.reduce((s, d) => s + d.balance, 0)) },
  ];

  let month = 0;
  while (month < MAX_MONTHS && items.some((d) => d.balance > 0.01)) {
    month++;

    // Accrue monthly interest
    items.forEach((d) => {
      if (d.balance > 0) {
        const interest = d.balance * d.rate;
        d.balance += interest;
        totalInterest += interest;
      }
    });

    // Pay minimum interest on all active debts first to avoid negative amortization, then focus extra budget
    let remainingBudget = monthlyBudget;

    // Sort active debts by strategy
    const active = items.filter((d) => d.balance > 0.01);
    active.sort((a, b) => {
      if (strategy === "avalanche") {
        if (b.annualRate !== a.annualRate) return b.annualRate - a.annualRate;
        return a.balance - b.balance;
      }
      if (a.balance !== b.balance) return a.balance - b.balance;
      return b.annualRate - a.annualRate;
    });

    // Allocate payment according to priority
    for (const d of active) {
      if (remainingBudget <= 0) break;
      const pay = Math.min(d.balance, remainingBudget);
      d.balance -= pay;
      remainingBudget -= pay;
      if (d.balance <= 0.01) {
        d.balance = 0;
        if (d.paidOffMonth === 0) d.paidOffMonth = month;
      }
    }

    const totalRem = Math.round(items.reduce((s, d) => s + d.balance, 0));
    timeline.push({ month, remaining: totalRem });
  }

  const payoffOrder = items
    .filter((d) => d.paidOffMonth > 0)
    .sort((a, b) => a.paidOffMonth - b.paidOffMonth)
    .map((d) => ({
      id: d.id,
      name: d.name,
      paidOffMonth: d.paidOffMonth,
      rate: d.annualRate,
    }));

  return {
    months: month,
    totalInterest: Math.round(totalInterest),
    payoffOrder,
    timeline,
    unpayable: items.some((d) => d.balance > 0.01),
  };
}

export function DebtPayoffPlanner({ debts }: { debts: PlannerDebtInput[] }) {
  const totalOutstanding = useMemo(
    () => debts.reduce((s, d) => s + d.currentOutstanding, 0),
    [debts]
  );

  const minRecommendedBudget = useMemo(() => {
    const monthlyInterest = debts.reduce(
      (s, d) => s + (d.currentOutstanding * (d.interestRate || 0)) / 100 / 12,
      0
    );
    const rough = Math.max(monthlyInterest * 1.5, totalOutstanding / 24, 1000);
    return Math.ceil(rough / 500) * 500;
  }, [debts, totalOutstanding]);

  const [budgetInput, setBudgetInput] = useState<string>(() => minRecommendedBudget.toString());
  const [selectedStrategy, setSelectedStrategy] = useState<"avalanche" | "snowball">("avalanche");

  useEffect(() => {
    if (!budgetInput || parseFloat(budgetInput) <= 0) {
      setBudgetInput(minRecommendedBudget.toString());
    }
  }, [minRecommendedBudget, budgetInput]);

  const monthlyBudget = Math.max(0, parseFloat(budgetInput) || 0);

  const avalanche = useMemo(
    () => simulatePayoff(debts, monthlyBudget, "avalanche"),
    [debts, monthlyBudget]
  );
  const snowball = useMemo(
    () => simulatePayoff(debts, monthlyBudget, "snowball"),
    [debts, monthlyBudget]
  );

  const chartData = useMemo(() => {
    if (avalanche.unpayable && snowball.unpayable) return [];
    const maxLen = Math.max(avalanche.timeline.length, snowball.timeline.length);
    const step = maxLen > 36 ? Math.ceil(maxLen / 24) : 1;
    const rows: { month: string; avalanche: number; snowball: number }[] = [];

    for (let i = 0; i < maxLen; i += step) {
      rows.push({
        month: `ด.${i}`,
        avalanche: avalanche.timeline[i]?.remaining ?? 0,
        snowball: snowball.timeline[i]?.remaining ?? 0,
      });
    }
    const lastIdx = maxLen - 1;
    if (lastIdx > 0 && rows[rows.length - 1]?.month !== `ด.${lastIdx}`) {
      rows.push({
        month: `ด.${lastIdx}`,
        avalanche: avalanche.timeline[lastIdx]?.remaining ?? 0,
        snowball: snowball.timeline[lastIdx]?.remaining ?? 0,
      });
    }
    return rows;
  }, [avalanche, snowball]);

  const interestSavedByAvalanche = Math.max(0, snowball.totalInterest - avalanche.totalInterest);
  const activePlan = selectedStrategy === "avalanche" ? avalanche : snowball;

  if (debts.length === 0) return null;

  return (
    <Card className="shadow-none">
      <CardHeader className="p-4 sm:p-5 pb-3 border-b border-border flex flex-col lg:flex-row lg:items-center justify-between gap-3 space-y-0">
        <div className="flex items-center gap-2">
          <Calculator className="w-4 h-4 text-primary shrink-0" />
          <div>
            <CardTitle className="text-sm sm:text-base font-semibold">
              <span className="inline-flex items-center gap-1.5">วางแผนปลดหนี้ (Avalanche vs. Snowball)<HelpTip title="Avalanche vs. Snowball" content="Avalanche โปะหนี้ดอกเบี้ยสูงสุดก่อน (ประหยัดดอกเบี้ยมากที่สุด) ส่วน Snowball โปะหนี้ยอดเล็กสุดก่อน (ปิดก้อนได้เร็ว สร้างกำลังใจ)" align="start" /></span>
            </CardTitle>
            <CardDescription className="text-xs">
              จำลองระยะเวลาปลดหนี้และเปรียบเทียบดอกเบี้ยรวมตามงบผ่อนชำระต่อเดือนของคุณ
            </CardDescription>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <Label className="text-xs text-muted-foreground whitespace-nowrap inline-flex items-center gap-1">งบจ่ายหนี้/เดือน<HelpTip title="งบจ่ายหนี้ต่อเดือน" content="ยอดเงินรวมทั้งหมดที่คุณพร้อมจ่ายหนี้ต่อเดือน (ต้องไม่น้อยกว่ายอดผ่อนขั้นต่ำรวม) ส่วนที่เกินขั้นต่ำจะถูกนำไปโปะตามกลยุทธ์ที่เลือก" align="end" /></Label>
            <div className="relative w-32">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                ฿
              </span>
              <Input
                type="number"
                min="100"
                step="500"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                className="h-8 pl-6 text-xs font-semibold tabular-nums text-right"
              />
            </div>
          </div>
          {[1000, 3000, 5000].map((inc) => (
            <Button
              key={inc}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setBudgetInput((monthlyBudget + inc).toString())}
              className="h-8 px-2 text-[11px] tabular-nums"
            >
              +฿{(inc / 1000).toFixed(0)}k
            </Button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-5 space-y-5">
        {avalanche.unpayable ? (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              งบจ่ายหนี้ <strong>{formatBaht(monthlyBudget)}/เดือน</strong> ยังไม่เพียงพอครอบคลุมดอกเบี้ยและตัดเงินต้น
              ลองเพิ่มงบเป็นประมาณ <strong>{formatBaht(minRecommendedBudget)}/เดือน</strong> ขึ้นไปเพื่อดูแผนปลดหนี้
            </div>
          </div>
        ) : (
          <>
            {/* Side-by-side strategy cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setSelectedStrategy("avalanche")}
                className={`text-left rounded-xl border p-4 space-y-2 transition-colors ${
                  selectedStrategy === "avalanche"
                    ? "border-primary bg-primary/5"
                    : "border-border bg-muted/20 hover:border-primary/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-rose-500" />
                    Avalanche (โปะดอกเบี้ยสูงสุดก่อน)
                  </span>
                  {interestSavedByAvalanche > 0 && (
                    <Badge
                      variant="outline"
                      className="text-[10px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                    >
                      ประหยัดกว่า {formatBaht(interestSavedByAvalanche)}
                    </Badge>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <div>
                    <p className="text-muted-foreground">ระยะเวลาปลดหนี้</p>
                    <p className="text-base font-bold tabular-nums">{formatMonths(avalanche.months)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">ดอกเบี้ยรวม</p>
                    <p className="text-base font-bold tabular-nums text-rose-600 dark:text-rose-400">
                      {formatBaht(avalanche.totalInterest)}
                    </p>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedStrategy("snowball")}
                className={`text-left rounded-xl border p-4 space-y-2 transition-colors ${
                  selectedStrategy === "snowball"
                    ? "border-primary bg-primary/5"
                    : "border-border bg-muted/20 hover:border-primary/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold flex items-center gap-1.5">
                    <Snowflake className="w-4 h-4 text-sky-500" />
                    Snowball (ปิดก้อนเล็กสุดก่อน)
                  </span>
                  <Badge variant="secondary" className="text-[10px] font-normal">
                    เห็นผลไว มีกำลังใจ
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <div>
                    <p className="text-muted-foreground">ระยะเวลาปลดหนี้</p>
                    <p className="text-base font-bold tabular-nums">{formatMonths(snowball.months)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">ดอกเบี้ยรวม</p>
                    <p className="text-base font-bold tabular-nums text-rose-600 dark:text-rose-400">
                      {formatBaht(snowball.totalInterest)}
                    </p>
                  </div>
                </div>
              </button>
            </div>

            {/* Chart + Payoff Order */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              <div className="xl:col-span-7 space-y-2">
                <p className="text-xs font-semibold text-muted-foreground">
                  เส้นทางยอดหนี้คงเหลือรายเดือน
                </p>
                <div className="h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                    <LineChart data={chartData} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                      <XAxis
                        dataKey="month"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                        tickFormatter={(v) =>
                          v >= 1_000_000
                            ? `฿${(v / 1_000_000).toFixed(1)}M`
                            : v >= 1_000
                              ? `฿${Math.round(v / 1_000)}k`
                              : `฿${v}`
                        }
                      />
                      <Tooltip
                        formatter={(val: any, name: any) => [
                          formatBaht(Number(val)),
                          name === "avalanche" ? "Avalanche" : "Snowball",
                        ]}
                        contentStyle={{
                          backgroundColor: "hsl(var(--card))",
                          color: "hsl(var(--foreground))",
                          borderRadius: "10px",
                          border: "1px solid hsl(var(--border))",
                          fontSize: "12px",
                        }}
                      />
                      <Legend
                        formatter={(v) => (v === "avalanche" ? "Avalanche" : "Snowball")}
                        wrapperStyle={{ fontSize: "11px" }}
                      />
                      <Line
                        type="monotone"
                        dataKey="avalanche"
                        stroke="#10b981"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="snowball"
                        stroke="#3b82f6"
                        strokeWidth={2}
                        strokeDasharray="4 4"
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="xl:col-span-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted-foreground">
                    ลำดับการปิดหนี้ ({selectedStrategy === "avalanche" ? "Avalanche" : "Snowball"})
                  </p>
                  <Tabs
                    value={selectedStrategy}
                    onValueChange={(v) => setSelectedStrategy(v as "avalanche" | "snowball")}
                  >
                    <TabsList className="h-7">
                      <TabsTrigger value="avalanche" className="text-[11px] h-5 px-2">
                        Avalanche
                      </TabsTrigger>
                      <TabsTrigger value="snowball" className="text-[11px] h-5 px-2">
                        Snowball
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>

                <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-1">
                  {activePlan.payoffOrder.map((step, idx) => (
                    <div
                      key={step.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-primary/15 text-primary font-bold flex items-center justify-center text-[11px] shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium truncate">{step.name}</p>
                          <p className="text-[10px] text-muted-foreground">
                            ดอกเบี้ย {step.rate > 0 ? `${step.rate}%/ปี` : "0%"}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        เดือนที่ {step.paidOffMonth}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
