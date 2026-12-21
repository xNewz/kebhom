"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase";
import { collection, query, where, onSnapshot, deleteDoc, doc } from "firebase/firestore";
import type { Goal, Transaction } from "@/types";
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
import { GoalModal } from "@/components/GoalModal";
import { GoalSaveModal } from "@/components/GoalSaveModal";
import { formatThaiDate } from "@/lib/utils";
import { toast } from "sonner";
import {
  Target,
  PlusCircle,
  MoreVertical,
  Edit2,
  Trash2,
  PiggyBank,
  CheckCircle2,
  CalendarClock,
  Wallet,
  Award,
  Sparkles,
  HelpCircle,
  Plane,
  Car,
  Home,
  Laptop,
  GraduationCap,
  Heart,
  Clock,
} from "lucide-react";

const ICONS: Record<string, React.ElementType> = {
  Target,
  Plane,
  Car,
  Home,
  Laptop,
  GraduationCap,
  Heart,
  Other: HelpCircle,
};

type GoalFilter = "all" | "active" | "completed";
type GoalSort = "progress" | "deadline" | "target" | "remaining";

interface EnrichedGoal extends Goal {
  totalSaved: number;
  remainingAmount: number;
  progressPercent: number;
  isCompleted: boolean;
  depositCount: number;
  lastSavedDate: string | null;
  daysLeft: number | null;
  isOverdue: boolean;
  suggestedPaceLabel: string | null;
  suggestedPaceAmount: number | null;
}

function formatBaht(value: number): string {
  return `฿${Math.max(0, Math.round(value)).toLocaleString("th-TH")}`;
}

export default function GoalsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  const [goals, setGoals] = useState<Goal[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [goalToEdit, setGoalToEdit] = useState<Goal | undefined>(undefined);
  const [savingGoal, setSavingGoal] = useState<Goal | undefined>(undefined);
  const [goalToDelete, setGoalToDelete] = useState<EnrichedGoal | null>(null);

  const [filter, setFilter] = useState<GoalFilter>("all");
  const [sortBy, setSortBy] = useState<GoalSort>("progress");

  useEffect(() => {
    if (!user) return;

    const qGoals = query(collection(db, "goals"), where("userId", "==", user.uid));
    const unsubGoals = onSnapshot(qGoals, (snapshot) => {
      const g: Goal[] = [];
      snapshot.forEach((docSnap) => g.push({ id: docSnap.id, ...docSnap.data() } as Goal));
      setGoals(g);
    });

    const qTxs = query(collection(db, "transactions"), where("userId", "==", user.uid));
    const unsubTxs = onSnapshot(qTxs, (snapshot) => {
      const txs: Transaction[] = [];
      snapshot.forEach((docSnap) => txs.push({ id: docSnap.id, ...docSnap.data() } as Transaction));
      setTransactions(txs);
      setLoadingData(false);
    });

    return () => {
      unsubGoals();
      unsubTxs();
    };
  }, [user]);

  const confirmDeleteGoal = async () => {
    if (!goalToDelete) return;
    try {
      await deleteDoc(doc(db, "goals", goalToDelete.id));
      toast.success(`ลบเป้าหมาย “${goalToDelete.name}” เรียบร้อยแล้ว`);
    } catch (error) {
      toast.error("ไม่สามารถลบเป้าหมายได้");
      console.error(error);
    } finally {
      setGoalToDelete(null);
    }
  };

  const handleEditGoal = (goal: Goal) => {
    setGoalToEdit(goal);
    setIsModalOpen(true);
  };

  const {
    enrichedGoals,
    overallTarget,
    overallSaved,
    overallRemaining,
    overallProgress,
    completedCount,
    activeCount,
    savedThisMonth,
    depositsThisMonth,
  } = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const savingTxs = transactions.filter(
      (t) => t.type === "expense" && t.category === "เงินออม" && !!t.goalId
    );

    let monthTotal = 0;
    let monthCount = 0;
    const txsByGoal: Record<string, Transaction[]> = {};

    savingTxs.forEach((tx) => {
      const gId = tx.goalId as string;
      if (!txsByGoal[gId]) txsByGoal[gId] = [];
      txsByGoal[gId].push(tx);

      const d = new Date(tx.date);
      if (d.getFullYear() === currentYear && d.getMonth() === currentMonth) {
        monthTotal += tx.amount;
        monthCount += 1;
      }
    });

    const enriched: EnrichedGoal[] = goals.map((goal) => {
      const gTxs = txsByGoal[goal.id] || [];
      const totalSavedInTxs = gTxs.reduce((sum, t) => sum + t.amount, 0);
      const totalSaved = goal.currentAmount + totalSavedInTxs;
      const remainingAmount = Math.max(0, goal.targetAmount - totalSaved);
      const progressPercent =
        goal.targetAmount > 0
          ? Math.min(100, Math.max(0, (totalSaved / goal.targetAmount) * 100))
          : 0;
      const isCompleted = goal.targetAmount > 0 && totalSaved >= goal.targetAmount;

      let lastSavedDate: string | null = null;
      gTxs.forEach((tx) => {
        if (!lastSavedDate || new Date(tx.date) > new Date(lastSavedDate)) {
          lastSavedDate = tx.date;
        }
      });

      let daysLeft: number | null = null;
      let isOverdue = false;
      let suggestedPaceLabel: string | null = null;
      let suggestedPaceAmount: number | null = null;

      if (goal.deadline) {
        const deadlineDate = new Date(goal.deadline);
        const deadlineStart = new Date(
          deadlineDate.getFullYear(),
          deadlineDate.getMonth(),
          deadlineDate.getDate()
        ).getTime();
        daysLeft = Math.ceil((deadlineStart - todayStart) / 86400000);
        isOverdue = !isCompleted && daysLeft < 0;

        if (!isCompleted && daysLeft > 0 && remainingAmount > 0) {
          if (daysLeft >= 30) {
            const monthsLeft = Math.max(1, daysLeft / 30);
            suggestedPaceLabel = "แนะนำออม/เดือน";
            suggestedPaceAmount = remainingAmount / monthsLeft;
          } else {
            suggestedPaceLabel = "แนะนำออม/วัน";
            suggestedPaceAmount = remainingAmount / daysLeft;
          }
        }
      }

      return {
        ...goal,
        totalSaved,
        remainingAmount,
        progressPercent,
        isCompleted,
        depositCount: gTxs.length,
        lastSavedDate,
        daysLeft,
        isOverdue,
        suggestedPaceLabel,
        suggestedPaceAmount,
      };
    });

    const targetSum = enriched.reduce((sum, g) => sum + g.targetAmount, 0);
    const savedSum = enriched.reduce((sum, g) => sum + g.totalSaved, 0);
    const remainingSum = enriched.reduce((sum, g) => sum + g.remainingAmount, 0);
    const progressPct = targetSum > 0 ? Math.min(100, (savedSum / targetSum) * 100) : 0;
    const completed = enriched.filter((g) => g.isCompleted).length;

    return {
      enrichedGoals: enriched,
      overallTarget: targetSum,
      overallSaved: savedSum,
      overallRemaining: remainingSum,
      overallProgress: progressPct,
      completedCount: completed,
      activeCount: enriched.length - completed,
      savedThisMonth: monthTotal,
      depositsThisMonth: monthCount,
    };
  }, [goals, transactions]);

  const displayedGoals = useMemo(() => {
    const filtered = enrichedGoals.filter((g) => {
      if (filter === "active") return !g.isCompleted;
      if (filter === "completed") return g.isCompleted;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "progress") {
        if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
        return b.progressPercent - a.progressPercent;
      }
      if (sortBy === "deadline") {
        if (a.daysLeft === null && b.daysLeft === null) return b.progressPercent - a.progressPercent;
        if (a.daysLeft === null) return 1;
        if (b.daysLeft === null) return -1;
        return a.daysLeft - b.daysLeft;
      }
      if (sortBy === "target") {
        return b.targetAmount - a.targetAmount;
      }
      return b.remainingAmount - a.remainingAmount;
    });
  }, [enrichedGoals, filter, sortBy]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
        กำลังโหลด...
      </div>
    );
  }

  const headerSubtitle =
    !loadingData && enrichedGoals.length > 0
      ? `ทั้งหมด ${enrichedGoals.length} เป้าหมาย · สำเร็จแล้ว ${completedCount} เป้าหมาย`
      : "วางแผนและติดตามความคืบหน้าการออมตามเป้าหมาย";

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 md:pb-10 p-3 sm:p-4 md:p-8 transition-colors font-sans">
      <div className="w-full space-y-5 md:space-y-6">
        <AppHeader
          title="เป้าหมายการออม"
          subtitle={headerSubtitle}
          icon={<Target className="w-4 h-4" />}
          actions={
            <Button
              onClick={() => {
                setGoalToEdit(undefined);
                setIsModalOpen(true);
              }}
              size="sm"
              className="gap-1.5 h-9"
            >
              <PlusCircle className="w-4 h-4" />
              <span className="hidden sm:inline">เพิ่มเป้าหมาย</span>
              <span className="sm:hidden">เพิ่ม</span>
            </Button>
          }
        />

        {/* KPI Overview Strip */}
        <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">ยอดออมสะสมรวม<HelpTip title="ยอดออมสะสมรวม" content="ผลรวมเงินที่ออมได้แล้วจากทุกเป้าหมายที่เปิดใช้งานอยู่ เทียบกับยอดเป้าหมายรวมทั้งหมด" align="start" /></span>
                <PiggyBank className="w-4 h-4 text-emerald-500" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatBaht(overallSaved)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    คิดเป็น {overallProgress.toFixed(1)}% ของเป้าหมายรวม
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">เป้าหมายรวมทั้งหมด</span>
                <Wallet className="w-4 h-4 text-muted-foreground" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                    {formatBaht(overallTarget)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    {overallRemaining > 0
                      ? `ยังต้องออมเพิ่ม ${formatBaht(overallRemaining)}`
                      : enrichedGoals.length > 0
                        ? "บรรลุครบทุกเป้าหมายแล้ว"
                        : "ยังไม่ได้ตั้งเป้าหมาย"}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">ความคืบหน้ารวม<HelpTip title="ความคืบหน้ารวม" content="เปอร์เซ็นต์ความสำเร็จเฉลี่ยของทุกเป้าหมาย คำนวณจาก ยอดออมสะสมรวม ÷ ยอดเป้าหมายรวม × 100%" align="center" /></span>
                <Award className="w-4 h-4 text-muted-foreground" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                      {completedCount}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      / {enrichedGoals.length} เป้าหมายสำเร็จ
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
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">ออมเพิ่มเดือนนี้<HelpTip title="ออมเพิ่มเดือนนี้" content="ยอดเงินที่คุณเติมเข้าเป้าหมายการออมทั้งหมดในเดือนปัจจุบัน เพื่อติดตามวินัยการออมรายเดือน" align="end" /></span>
                <Sparkles className="w-4 h-4 text-muted-foreground" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                    {formatBaht(savedThisMonth)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    {depositsThisMonth > 0
                      ? `ฝากเข้าเป้าหมาย ${depositsThisMonth} ครั้งในเดือนนี้`
                      : "ยังไม่มีรายการออมในเดือนนี้"}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Filter & Sort Toolbar */}
        {!loadingData && enrichedGoals.length > 0 && (
          <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <Tabs value={filter} onValueChange={(v) => setFilter(v as GoalFilter)}>
              <TabsList className="h-9">
                <TabsTrigger value="all" className="text-xs px-3">
                  ทั้งหมด ({enrichedGoals.length})
                </TabsTrigger>
                <TabsTrigger value="active" className="text-xs px-3">
                  กำลังออม ({activeCount})
                </TabsTrigger>
                <TabsTrigger value="completed" className="text-xs px-3">
                  สำเร็จแล้ว ({completedCount})
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground hidden sm:inline">เรียงตาม</span>
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as GoalSort)}>
                <SelectTrigger className="w-[175px] h-9 bg-background text-xs">
                  <SelectValue placeholder="เรียงตาม" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="progress">ใกล้สำเร็จที่สุด</SelectItem>
                  <SelectItem value="deadline">ใกล้ครบกำหนด</SelectItem>
                  <SelectItem value="target">ยอดเป้าหมายสูงสุด</SelectItem>
                  <SelectItem value="remaining">ยอดที่ต้องออมเพิ่ม</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </section>
        )}

        {/* Goal Cards Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {loadingData ? (
            Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-56 w-full rounded-xl" />
            ))
          ) : displayedGoals.length > 0 ? (
            displayedGoals.map((goal) => {
              const GoalIcon = ICONS[goal.icon || "Target"] || Target;

              return (
                <Card
                  key={goal.id}
                  className="shadow-none overflow-hidden relative flex flex-col justify-between"
                >
                  <div
                    className="absolute top-0 left-0 w-1 h-full"
                    style={{ backgroundColor: goal.color || "#10b981" }}
                  />

                  <div>
                    <CardHeader className="pl-5 pr-4 pt-4 pb-3 flex flex-row items-start justify-between gap-2">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: goal.color || "#10b981" }}
                        >
                          <GoalIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <CardTitle className="text-base font-semibold leading-snug truncate">
                            {goal.name}
                          </CardTitle>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {goal.isCompleted ? (
                              <Badge
                                variant="outline"
                                className="text-[11px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                              >
                                <CheckCircle2 className="w-3 h-3 mr-1" />
                                สำเร็จแล้ว
                              </Badge>
                            ) : goal.isOverdue ? (
                              <Badge
                                variant="outline"
                                className="text-[11px] font-medium bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
                              >
                                <CalendarClock className="w-3 h-3 mr-1" />
                                เลยกำหนด {Math.abs(goal.daysLeft || 0)} วัน
                              </Badge>
                            ) : goal.daysLeft !== null ? (
                              <Badge
                                variant="outline"
                                className="text-[11px] font-normal text-muted-foreground"
                              >
                                <CalendarClock className="w-3 h-3 mr-1" />
                                เหลืออีก {goal.daysLeft} วัน
                              </Badge>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">
                                ไม่กำหนดวันครบกำหนด
                              </span>
                            )}
                          </div>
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
                          {!goal.isCompleted && (
                            <>
                              <DropdownMenuItem
                                onClick={() => setSavingGoal(goal)}
                                className="cursor-pointer"
                              >
                                <PiggyBank className="h-4 w-4 mr-2" /> ออมเงินเพิ่ม
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                            </>
                          )}
                          <DropdownMenuItem
                            onClick={() => handleEditGoal(goal)}
                            className="cursor-pointer"
                          >
                            <Edit2 className="h-4 w-4 mr-2" /> แก้ไขเป้าหมาย
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setGoalToDelete(goal)}
                            className="text-destructive focus:text-destructive cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4 mr-2" /> ลบเป้าหมาย
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </CardHeader>

                    <CardContent className="pl-5 pr-4 pt-0 pb-4 space-y-3.5">
                      {/* Amount & Progress */}
                      <div className="space-y-2">
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                              {formatBaht(goal.totalSaved)}
                            </span>
                            <span className="text-xs text-muted-foreground ml-1.5 tabular-nums">
                              / {formatBaht(goal.targetAmount)}
                            </span>
                          </div>
                          <span className="text-xs font-semibold tabular-nums shrink-0 text-foreground">
                            {goal.progressPercent.toFixed(0)}%
                          </span>
                        </div>

                        <Progress
                          value={goal.progressPercent}
                          className="h-2"
                          indicatorStyle={{ backgroundColor: goal.color || "#10b981" }}
                        />
                      </div>

                      {/* Micro-metrics box */}
                      <div className="grid grid-cols-2 gap-2 rounded-lg border border-border/60 bg-muted/25 p-2.5 text-xs">
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-[11px] text-muted-foreground">คงเหลือที่ต้องออม</p>
                          <p className="font-semibold tabular-nums truncate">
                            {goal.isCompleted ? "ครบตามเป้าแล้ว" : formatBaht(goal.remainingAmount)}
                          </p>
                        </div>
                        <div className="space-y-0.5 min-w-0 border-l border-border/60 pl-2.5">
                          {goal.suggestedPaceLabel && goal.suggestedPaceAmount !== null ? (
                            <>
                              <p className="text-[11px] text-muted-foreground">
                                {goal.suggestedPaceLabel}
                              </p>
                              <p className="font-semibold tabular-nums truncate text-primary">
                                {formatBaht(goal.suggestedPaceAmount)}
                              </p>
                            </>
                          ) : (
                            <>
                              <p className="text-[11px] text-muted-foreground">ประวัติการออม</p>
                              <p className="font-semibold tabular-nums truncate">
                                {goal.depositCount > 0
                                  ? `${goal.depositCount} ครั้ง`
                                  : goal.currentAmount > 0
                                    ? `ตั้งต้น ${formatBaht(goal.currentAmount)}`
                                    : "ยังไม่เริ่มออม"}
                              </p>
                            </>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </div>

                  {/* Card Footer */}
                  <div className="pl-5 pr-4 py-3 border-t border-border/60 bg-muted/10 flex items-center justify-between gap-2">
                    <div className="text-[11px] text-muted-foreground flex items-center gap-1 min-w-0">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span className="truncate">
                        {goal.lastSavedDate
                          ? `ออมล่าสุด ${formatThaiDate(goal.lastSavedDate, "d MMM yy")}`
                          : goal.deadline
                            ? `เป้าหมาย ${formatThaiDate(goal.deadline, "d MMM yy")}`
                            : "ยังไม่มีรายการออม"}
                      </span>
                    </div>

                    {!goal.isCompleted ? (
                      <Button
                        size="sm"
                        onClick={() => setSavingGoal(goal)}
                        className="h-8 px-3 text-xs gap-1.5 shrink-0"
                      >
                        <PiggyBank className="w-3.5 h-3.5" />
                        ออมเพิ่ม
                      </Button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        บรรลุเป้า
                      </span>
                    )}
                  </div>
                </Card>
              );
            })
          ) : enrichedGoals.length > 0 ? (
            <Card className="col-span-1 md:col-span-2 xl:col-span-3 shadow-none border-dashed">
              <CardContent className="py-12 flex flex-col items-center justify-center text-center text-muted-foreground gap-1.5">
                <CheckCircle2 className="w-8 h-8 opacity-30" />
                <p className="text-sm font-medium text-foreground">ไม่มีเป้าหมายในหมวดนี้</p>
                <p className="text-xs">ลองสลับตัวกรองด้านบนเพื่อดูเป้าหมายทั้งหมด</p>
              </CardContent>
            </Card>
          ) : (
            <Card className="col-span-1 md:col-span-2 xl:col-span-3 shadow-none border-dashed">
              <CardContent className="text-center py-14 text-muted-foreground flex flex-col items-center">
                <div className="w-12 h-12 bg-muted rounded-full flex items-center justify-center mb-3">
                  <Target className="w-6 h-6 opacity-40" />
                </div>
                <p className="mb-1 font-semibold text-foreground text-base">ยังไม่มีเป้าหมายการออม</p>
                <p className="text-xs sm:text-sm max-w-sm mb-4">
                  ตั้งเป้าหมายการออมพร้อมวันครบกำหนด เพื่อให้ระบบช่วยคำนวณยอดออมแนะนำและติดตามความคืบหน้าให้คุณ
                </p>
                <Button
                  onClick={() => {
                    setGoalToEdit(undefined);
                    setIsModalOpen(true);
                  }}
                  size="sm"
                  className="gap-1.5"
                >
                  <PlusCircle className="w-4 h-4" />
                  ตั้งเป้าหมายแรก
                </Button>
              </CardContent>
            </Card>
          )}
        </section>
      </div>

      <GoalModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        existingGoal={goalToEdit}
      />

      <GoalSaveModal
        isOpen={!!savingGoal}
        onClose={() => setSavingGoal(undefined)}
        goal={savingGoal}
      />

      <AlertDialog open={!!goalToDelete} onOpenChange={(open) => !open && setGoalToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการลบเป้าหมายการออม</AlertDialogTitle>
            <AlertDialogDescription>
              ต้องการลบเป้าหมาย “{goalToDelete?.name}” หรือไม่? ประวัติรายการออมเงินที่บันทึกไว้จะยังคงอยู่ แต่จะไม่ผูกกับเป้าหมายนี้อีกต่อไป
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteGoal}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              ลบเป้าหมาย
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
