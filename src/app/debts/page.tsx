"use client";

import { credited } from "@/lib/payoff";
import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { useReserve } from "@/hooks/useReserve";
import { DebtCalendar } from "@/components/DebtCalendar";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { db } from "@/lib/firebase";
import { deleteDoc, doc } from "firebase/firestore";
import type { Debt, Transaction } from "@/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { AppHeader } from "@/components/AppHeader";
import { HelpTip } from "@/components/HelpTip";
import { DebtModal } from "@/components/DebtModal";
import { DebtPaymentModal } from "@/components/DebtPaymentModal";
import { allocate } from "@/lib/installments";
import { ScheduleList, RequiredPlan } from "@/components/Installments";
import { DebtPayoffPlanner } from "@/components/DebtPayoffPlanner";
import { formatThaiDate } from "@/lib/utils";
import { toast } from "sonner";
import {
  CreditCard,
  PlusCircle,
  MoreVertical,
  Edit2,
  Trash2,
  TrendingDown,
  CheckCircle2,
  Percent,
  Wallet,
  CalendarDays,
  Clock,
  ShieldCheck,
} from "lucide-react";

type DebtFilter = "all" | "active" | "paid";
type DebtSort = "outstanding_desc" | "interest_desc" | "snowball" | "due_date";

interface EnrichedDebt extends Debt {
  plan: ReturnType<typeof allocate>;
  totalPaid: number;
  currentOutstanding: number;
  progressPercent: number;
  isPaidOff: boolean;
  paymentCount: number;
  lastPaidDate: string | null;
}

function formatBaht(value: number): string {
  return `฿${Math.max(0, value).toLocaleString("th-TH", {maximumFractionDigits: 2})}`;
}

export default function DebtsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  const { debts, transactions, ready } = useFinanceData();
  const reserve = useReserve();
  const loadingData = !(ready.debts && ready.transactions);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [debtToEdit, setDebtToEdit] = useState<Debt | undefined>(undefined);
  const [paymentDebt, setPaymentDebt] = useState<Debt | undefined>(undefined);
  const [debtToDelete, setDebtToDelete] = useState<EnrichedDebt | null>(null);

  const [filter, setFilter] = useState<DebtFilter>("all");
  const [sortBy, setSortBy] = useState<DebtSort>("outstanding_desc");



  const confirmDeleteDebt = async () => {
    if (!debtToDelete) return;
    try {
      await deleteDoc(doc(db, "debts", debtToDelete.id));
      toast.success(`ลบหนี้สิน “${debtToDelete.name}” เรียบร้อยแล้ว`);
    } catch (error) {
      toast.error("ไม่สามารถลบหนี้สินได้");
      console.error(error);
    } finally {
      setDebtToDelete(null);
    }
  };

  const handleEditDebt = (debt: Debt) => {
    setDebtToEdit(debt);
    setIsModalOpen(true);
  };

  const {
    enrichedDebts,
    totalOutstanding,
    totalOriginal,
    totalCleared,
    overallProgress,
    paidOffCount,
    activeCount,
    weightedInterestRate,
    highestRateDebt,
  } = useMemo(() => {
    const txsByDebt: Record<string, Transaction[]> = {};
    transactions.forEach((t) => {
      if (t.debtId && t.type === "expense") {
        if (!txsByDebt[t.debtId]) txsByDebt[t.debtId] = [];
        txsByDebt[t.debtId].push(t);
      }
    });

    const enriched: EnrichedDebt[] = debts.map((debt) => {
      const paidTxs = txsByDebt[debt.id] || [];
      const totalPaid = paidTxs.reduce((sum, t) => sum + Math.round(t.amount * 100), 0) / 100;
      const principal = paidTxs.reduce((s,t)=>s+Math.round(credited(t,!!debt.installments?.length)*100),0);
      const currentOutstanding = Math.max(0,Math.round(debt.remainingAmount*100)-principal)/100;
      const progressPercent =
        debt.totalAmount > 0
          ? Math.min(100, Math.max(0, ((debt.totalAmount - currentOutstanding) / debt.totalAmount) * 100))
          : currentOutstanding === 0
            ? 100
            : 0;
      const isPaidOff = currentOutstanding <= 0;

      let lastPaidDate: string | null = null;
      paidTxs.forEach((tx) => {
        if (!lastPaidDate || new Date(tx.date) > new Date(lastPaidDate)) {
          lastPaidDate = tx.date;
        }
      });

      return {
        ...debt,
        plan: allocate(debt.installments ?? [], totalPaid),
        totalPaid,
        currentOutstanding,
        progressPercent,
        isPaidOff,
        paymentCount: paidTxs.length,
        lastPaidDate,
      };
    });

    const outstandingSum = enriched.reduce((sum, d) => sum + d.currentOutstanding, 0);
    const originalSum = enriched.reduce((sum, d) => sum + d.totalAmount, 0);
    const clearedSum = Math.max(0, originalSum - outstandingSum);
    const progressPct = originalSum > 0 ? Math.min(100, (clearedSum / originalSum) * 100) : 0;
    const paidOff = enriched.filter((d) => d.isPaidOff).length;

    const activeDebts = enriched.filter((d) => !d.isPaidOff);
    const flexible = activeDebts.filter(d => !d.plan.length);
    const flexibleBalance = flexible.reduce((sum,d) => sum+d.currentOutstanding,0);
    const weightedRate =
      flexibleBalance > 0
        ? flexible.reduce((sum, d) => sum + d.currentOutstanding * (d.interestRate || 0), 0) /
          flexibleBalance
        : 0;

    const highestRate = activeDebts
      .filter((d) => (d.interestRate || 0) > 0)
      .sort((a, b) => (b.interestRate || 0) - (a.interestRate || 0))[0] || null;

    return {
      enrichedDebts: enriched,
      totalOutstanding: outstandingSum,
      totalOriginal: originalSum,
      totalCleared: clearedSum,
      overallProgress: progressPct,
      paidOffCount: paidOff,
      activeCount: activeDebts.length,
      weightedInterestRate: weightedRate,
      highestRateDebt: highestRate,
    };
  }, [debts, transactions]);

  const displayedDebts = useMemo(() => {
    const filtered = enrichedDebts.filter((d) => {
      if (filter === "active") return !d.isPaidOff;
      if (filter === "paid") return d.isPaidOff;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (a.isPaidOff !== b.isPaidOff) return a.isPaidOff ? 1 : -1;
      if (sortBy === "outstanding_desc") return b.currentOutstanding - a.currentOutstanding;
      if (sortBy === "interest_desc") return (b.interestRate || 0) - (a.interestRate || 0);
      if (sortBy === "snowball") return a.currentOutstanding - b.currentOutstanding;
      const dueDay = (d: EnrichedDebt) => Number(d.plan.find(r => r.due > 0)?.date.slice(-2)) || d.dueDate || 99;
      return dueDay(a) - dueDay(b);
    });
  }, [enrichedDebts, filter, sortBy]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
        กำลังโหลด...
      </div>
    );
  }

  const headerSubtitle =
    !loadingData && enrichedDebts.length > 0
      ? `กำลังผ่อนชำระ ${activeCount} รายการ · ปลดหนี้แล้ว ${paidOffCount} รายการ`
      : "ติดตามยอดหนี้คงเหลือ ดอกเบี้ย และวางแผนปลดหนี้อย่างเป็นระบบ";

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 md:pb-10 p-3 sm:p-4 md:p-8 transition-colors font-sans">
      <div className="w-full space-y-5 md:space-y-6">
        <AppHeader
          title="จัดการหนี้สิน"
          help="เลือกเพิ่มหนี้แบบยอดรวม หรือกรอกวันและยอดแต่ละงวดตามใบแจ้งหนี้ เมื่อจ่ายแล้วให้กดชำระที่ก้อนนั้น ระบบจะบันทึกรายจ่ายและปรับยอดคงเหลือให้ ไม่ต้องบันทึกซ้ำ"
          subtitle={headerSubtitle}
          icon={<CreditCard className="w-4 h-4" />}
          actions={
            <Button
              onClick={() => {
                setDebtToEdit(undefined);
                setIsModalOpen(true);
              }}
              size="sm"
              className="gap-1.5 h-9"
              data-tour="debts-add"
            >
              <PlusCircle className="w-4 h-4" />
              <span className="hidden sm:inline">เพิ่มหนี้สิน</span>
              <span className="sm:hidden">เพิ่ม</span>
            </Button>
          }
        />

        {/* KPI Overview Strip */}
        <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4" data-tour="debts-kpi">
          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">ยอดหนี้คงเหลือรวม<HelpTip title="ยอดหนี้คงเหลือรวม" content="รวมหนี้ที่ยังต้องจ่ายทุกก้อน หนี้แบบเดิมหักเฉพาะเงินต้นเมื่อระบุดอกเบี้ย ส่วนแผนรายงวดรวมยอดที่เจ้าหนี้เรียกเก็บแล้วหักยอดชำระเต็มงวด" align="start" /></span>
                <TrendingDown className="w-4 h-4 text-rose-500" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div
                    className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
                      totalOutstanding > 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {formatBaht(totalOutstanding)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    จากวงเงินตั้งต้น {formatBaht(totalOriginal)}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">ชำระลดต้นแล้ว<HelpTip title="ชำระลดต้นแล้ว" content="ยอดตั้งต้นทั้งหมดลบด้วยหนี้ที่ยังเหลือ รวมส่วนที่ชำระก่อนเริ่มใช้แอป สำหรับแผนรายงวดจะนับยอดที่จ่ายทั้งงวด" /></span>
                <Wallet className="w-4 h-4 text-emerald-500" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatBaht(totalCleared)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    ลดภาระหนี้ไปแล้ว {overallProgress.toFixed(1)}%
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">ความคืบหน้าปลดหนี้<HelpTip title="ความคืบหน้าปลดหนี้" content="ตัวเลขนับจำนวนก้อนที่ชำระครบ ส่วนแถบแสดงสัดส่วนยอดเงินที่ลดลงจากยอดตั้งต้นของทุกก้อน" /></span>
                <ShieldCheck className="w-4 h-4 text-muted-foreground" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                      {paidOffCount}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      / {enrichedDebts.length} ก้อนปลดหนี้แล้ว
                    </span>
                  </div>
                  <Progress value={overallProgress} className="h-1.5" indicatorClassName="bg-primary" />
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">ดอกเบี้ยเฉลี่ยถ่วงน้ำหนัก<HelpTip title="ดอกเบี้ยเฉลี่ยถ่วงน้ำหนัก" content="อัตราดอกเบี้ยเฉลี่ยต่อปีของหนี้แบบเดิม ไม่รวมแผนรายงวด คำนวณโดยถ่วงน้ำหนักตามยอดหนี้คงเหลือของแต่ละก้อน (หนี้ก้อนใหญ่มีผลต่อค่าเฉลี่ยมากกว่า)" align="end" /></span>
                <Percent className="w-4 h-4 text-muted-foreground" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                    {!enrichedDebts.some(d => !d.plan.length && !d.isPaidOff) ? "—" : weightedInterestRate > 0 ? `${weightedInterestRate.toFixed(2)}%` : "0%"}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {highestRateDebt
                      ? `สูงสุด: ${highestRateDebt.name} (${highestRateDebt.interestRate}%)`
                      : "เฉพาะหนี้แบบเดิม"}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </section>

        <DebtCalendar plan={reserve} />
        {!loadingData && reserve && <RequiredPlan debts={enrichedDebts} payday={reserve.payday} today={reserve.today} />}
        {!loadingData && reserve && enrichedDebts.length > 0 && (
          <section data-tour="debts-planner">
            <DebtPayoffPlanner debts={enrichedDebts} today={reserve.today} />
          </section>
        )}

        {/* Filter & Sort Toolbar */}
        {!loadingData && enrichedDebts.length > 0 && (
          <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5" data-tour="debts-toolbar">
            <Tabs value={filter} onValueChange={(v) => setFilter(v as DebtFilter)}>
              <TabsList className="h-9">
                <TabsTrigger value="all" className="text-xs px-3">
                  ทั้งหมด ({enrichedDebts.length})
                </TabsTrigger>
                <TabsTrigger value="active" className="text-xs px-3">
                  กำลังผ่อน ({activeCount})
                </TabsTrigger>
                <TabsTrigger value="paid" className="text-xs px-3">
                  ปลดหนี้แล้ว ({paidOffCount})
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground hidden sm:inline">เรียงตาม</span>
              <HelpTip title="กรองและเรียงรายการ" content="เลือกสถานะเพื่อดูเฉพาะหนี้ที่ยังผ่อนหรือปิดแล้ว เรียงดอกเบี้ยสูงสุดเพื่อดูก้อนที่มีอัตราสูงก่อน หรือเรียงยอดน้อยสุดเพื่อดูก้อนที่ใกล้ปิด การเรียงไม่เปลี่ยนแผนจ่าย" />
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as DebtSort)}>
                <SelectTrigger className="w-[195px] h-9 bg-background text-xs">
                  <SelectValue placeholder="เรียงตาม" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="outstanding_desc">ยอดคงเหลือสูงสุด</SelectItem>
                  <SelectItem value="interest_desc">ดอกเบี้ยสูงสุด (Avalanche)</SelectItem>
                  <SelectItem value="snowball">ยอดน้อยสุดก่อน (Snowball)</SelectItem>
                  <SelectItem value="due_date">วันครบกำหนดชำระ</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </section>
        )}

        {/* Debt Cards Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" data-tour="debts-grid">
          {loadingData ? (
            Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-56 w-full rounded-xl" />
            ))
          ) : displayedDebts.length > 0 ? (
            displayedDebts.map((debt) => (
              <Card
                key={debt.id}
                className="shadow-none overflow-hidden relative flex flex-col justify-between"
              >
                <div
                  className="absolute top-0 left-0 w-1 h-full"
                  style={{ backgroundColor: debt.color || "#f43f5e" }}
                />

                <div>
                  <CardHeader className="pl-5 pr-4 pt-4 pb-3 flex flex-row items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <CardTitle className="text-base font-semibold leading-snug truncate">
                        {debt.name}
                      </CardTitle>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {debt.isPaidOff ? (
                          <Badge
                            variant="outline"
                            className="text-[11px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                          >
                            <CheckCircle2 className="w-3 h-3 mr-1" />
                            ปลดหนี้แล้ว
                          </Badge>
                        ) : debt.plan.length ? (<Badge variant="outline">ผ่อนตามงวด</Badge>) : debt.dueDate ? (
                          <Badge
                            variant="outline"
                            className="text-[11px] font-normal text-muted-foreground"
                          >
                            <CalendarDays className="w-3 h-3 mr-1" />
                            ชำระทุกวันที่ {debt.dueDate}
                          </Badge>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            ไม่ระบุวันครบกำหนด
                          </span>
                        )}
                      </div>
                    </div>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 shrink-0 text-muted-foreground -mr-1 -mt-1"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {!debt.isPaidOff && (
                          <>
                            <DropdownMenuItem
                              onClick={() => setPaymentDebt(debt)}
                              className="cursor-pointer"
                            >
                              <CreditCard className="h-4 w-4 mr-2" /> บันทึกการจ่ายหนี้
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                          </>
                        )}
                        <DropdownMenuItem
                          onClick={() => handleEditDebt(debt)}
                          className="cursor-pointer"
                        >
                          <Edit2 className="h-4 w-4 mr-2" /> แก้ไขข้อมูล
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => setDebtToDelete(debt)}
                          className="text-destructive focus:text-destructive cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4 mr-2" /> ลบหนี้สิน
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </CardHeader>

                  <CardContent className="pl-5 pr-4 pt-0 pb-4 space-y-3.5">
                    {/* Balance & Progress */}
                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="min-w-0">
                          <span
                            className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
                              debt.isPaidOff
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-foreground"
                            }`}
                          >
                            {formatBaht(debt.currentOutstanding)}
                          </span>
                          <span className="text-xs text-muted-foreground ml-1.5 tabular-nums">
                            / {formatBaht(debt.totalAmount)}
                          </span>
                        </div>
                        <span className="text-xs font-semibold tabular-nums shrink-0 text-foreground">
                          {debt.progressPercent.toFixed(0)}%
                        </span>
                      </div>

                      <Progress
                        value={debt.progressPercent}
                        className="h-2"
                        indicatorClassName={debt.isPaidOff ? "bg-emerald-500" : "bg-primary"}
                      />
                    </div>

                    {!!debt.plan.length && <ScheduleList plan={debt.plan} />}
                    {/* Micro-metrics box */}
                    <div className="grid grid-cols-2 gap-2 rounded-lg border border-border/60 bg-muted/25 p-2.5 text-xs">
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-[11px] text-muted-foreground">จ่ายผ่านระบบแล้ว <HelpTip title="จ่ายผ่านระบบแล้ว" content="รวมยอดรายจ่ายที่ผูกกับหนี้ก้อนนี้ รวมดอกเบี้ยที่กรอกไว้ จึงอาจสูงกว่ายอดเงินต้นที่ลดลง" /></p>
                        <p className="font-semibold tabular-nums truncate">
                          {formatBaht(debt.totalPaid)}
                        </p>
                      </div>
                      <div className="space-y-0.5 min-w-0 border-l border-border/60 pl-2.5">
                        <p className="text-[11px] text-muted-foreground">อัตราดอกเบี้ย</p>
                        <p
                          className={`font-semibold tabular-nums truncate ${
                            debt.interestRate && debt.interestRate >= 15
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-foreground"
                          }`}
                        >
                          {debt.plan.length ? "ตามยอดรายงวด" : debt.interestRate ? `${debt.interestRate}% / ปี` : "ปลอดดอกเบี้ย"}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </div>

                {/* Footer */}
                <div className="pl-5 pr-4 py-3 border-t border-border/60 bg-muted/10 flex items-center justify-between gap-2">
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1 min-w-0">
                    <Clock className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      {debt.lastPaidDate
                        ? `จ่ายล่าสุด ${formatThaiDate(debt.lastPaidDate, "d MMM yy")} (${debt.paymentCount} ครั้ง)`
                        : "ยังไม่มีประวัติการจ่าย"}
                    </span>
                  </div>

                  {!debt.isPaidOff ? (
                    <Button
                      size="sm"
                      onClick={() => setPaymentDebt(debt)}
                      className="h-8 px-3 text-xs gap-1.5 shrink-0"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      จ่ายหนี้
                    </Button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      ชำระครบแล้ว
                    </span>
                  )}
                </div>
              </Card>
            ))
          ) : enrichedDebts.length > 0 ? (
            <Card className="col-span-1 md:col-span-2 xl:col-span-3 shadow-none border-dashed">
              <CardContent className="py-12 flex flex-col items-center justify-center text-center text-muted-foreground gap-1.5">
                <CheckCircle2 className="w-8 h-8 opacity-30" />
                <p className="text-sm font-medium text-foreground">ไม่มีรายการในหมวดนี้</p>
                <p className="text-xs">ลองสลับตัวกรองด้านบนเพื่อดูหนี้สินทั้งหมด</p>
              </CardContent>
            </Card>
          ) : (
            <Card className="col-span-1 md:col-span-2 xl:col-span-3 shadow-none border-dashed">
              <CardContent className="text-center py-14 text-muted-foreground flex flex-col items-center">
                <div className="w-12 h-12 bg-muted rounded-full flex items-center justify-center mb-3">
                  <CreditCard className="w-6 h-6 opacity-40" />
                </div>
                <p className="mb-1 font-semibold text-foreground text-base">ยังไม่มีรายการหนี้สิน</p>
                <p className="text-xs sm:text-sm max-w-sm mb-4">
                  เพิ่มข้อมูลสินเชื่อ บัตรเครดิต หรือรายการผ่อนชำระ เพื่อติดตามยอดคงเหลือและวางแผนปลดหนี้
                </p>
                <Button
                  onClick={() => {
                    setDebtToEdit(undefined);
                    setIsModalOpen(true);
                  }}
                  size="sm"
                  className="gap-1.5"
                >
                  <PlusCircle className="w-4 h-4" />
                  เพิ่มหนี้สินก้อนแรก
                </Button>
              </CardContent>
            </Card>
          )}
        </section>
      </div>

      <DebtModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        paid={enrichedDebts.find(d=>d.id===debtToEdit?.id)?.totalPaid ?? 0}
        existingDebt={debtToEdit}
      />

      <DebtPaymentModal
        isOpen={!!paymentDebt}
        onClose={() => setPaymentDebt(undefined)}
        debt={enrichedDebts.find(d=>d.id===paymentDebt?.id)}
        next={enrichedDebts.find(d=>d.id===paymentDebt?.id)?.plan.find(r=>r.due>0)}
      />

      <AlertDialog open={!!debtToDelete} onOpenChange={(open) => !open && setDebtToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการลบรายการหนี้สิน</AlertDialogTitle>
            <AlertDialogDescription>
              ต้องการลบ “{debtToDelete?.name}” หรือไม่? ประวัติรายการจ่ายหนี้ที่บันทึกไว้จะยังคงอยู่ แต่จะไม่ผูกกับหนี้ก้อนนี้อีกต่อไป
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteDebt}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              ลบหนี้สิน
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
