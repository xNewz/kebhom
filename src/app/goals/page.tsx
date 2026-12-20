"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase";
import { collection, query, where, onSnapshot, deleteDoc, doc } from "firebase/firestore";
import type { Goal, Transaction } from "@/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Target, PlusCircle, MoreVertical, Edit2, Trash2, TrendingUp, HelpCircle, Plane, Car, Home, Laptop, GraduationCap, Heart } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { GoalModal } from "@/components/GoalModal";
import { GoalSaveModal } from "@/components/GoalSaveModal";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const ICONS: Record<string, React.ElementType> = {
  Target, Plane, Car, Home, Laptop, GraduationCap, Heart, Other: HelpCircle
};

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

  useEffect(() => {
    if (!user) return;

    const qGoals = query(collection(db, "goals"), where("userId", "==", user.uid));
    const unsubGoals = onSnapshot(qGoals, (snapshot) => {
      const g: Goal[] = [];
      snapshot.forEach((doc) => g.push({ id: doc.id, ...doc.data() } as Goal));
      setGoals(g);
    });

    const qTxs = query(collection(db, "transactions"), where("userId", "==", user.uid));
    const unsubTxs = onSnapshot(qTxs, (snapshot) => {
      const txs: Transaction[] = [];
      snapshot.forEach((doc) => txs.push({ id: doc.id, ...doc.data() } as Transaction));
      setTransactions(txs);
      setLoadingData(false);
    });

    return () => {
      unsubGoals();
      unsubTxs();
    };
  }, [user]);

  const handleDeleteGoal = async (id: string) => {
    if (confirm("คุณแน่ใจหรือไม่ว่าต้องการลบเป้าหมายการออมนี้? ประวัติการออมที่ผูกไว้จะไม่ถูกลบ แต่จะหลุดจากการผูกกับเป้าหมายนี้")) {
      try {
        await deleteDoc(doc(db, "goals", id));
        toast.success("ลบเป้าหมายเรียบร้อยแล้ว");
      } catch (error) {
        toast.error("ไม่สามารถลบเป้าหมายได้");
        console.error(error);
      }
    }
  };

  const handleEditGoal = (goal: Goal) => {
    setGoalToEdit(goal);
    setIsModalOpen(true);
  };

  const calculatedGoals = goals.map(goal => {
    const savedTxs = transactions.filter(t => t.goalId === goal.id && t.type === "expense" && t.category === "เงินออม");
    const totalSavedInTxs = savedTxs.reduce((sum, t) => sum + t.amount, 0);
    const totalSaved = goal.currentAmount + totalSavedInTxs;
    const progressPercent = goal.targetAmount > 0 
      ? Math.min(100, Math.max(0, (totalSaved / goal.targetAmount) * 100))
      : 0;
    
    return {
      ...goal,
      totalSaved,
      progressPercent
    };
  });

  const overallTarget = calculatedGoals.reduce((sum, g) => sum + g.targetAmount, 0);
  const overallSaved = calculatedGoals.reduce((sum, g) => sum + g.totalSaved, 0);
  const overallProgress = overallTarget > 0 ? (overallSaved / overallTarget) * 100 : 0;

  if (loading || !user) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 md:pb-10 p-3 sm:p-4 md:p-8 transition-colors font-sans">
      <div className="max-w-4xl mx-auto space-y-5 md:space-y-6">
        
        <AppHeader
          title="เป้าหมายการออม"
          subtitle="ติดตามความคืบหน้าเพื่อความฝัน"
          icon={<Target className="w-4 h-4" />}
          actions={
            <Button onClick={() => { setGoalToEdit(undefined); setIsModalOpen(true); }} size="sm" className="gap-1.5">
              <PlusCircle className="w-4 h-4" />
              <span className="hidden sm:inline">เพิ่มเป้าหมาย</span>
              <span className="sm:hidden">เพิ่ม</span>
            </Button>
          }
        />

        {/* Summary */}
        <Card className="shadow-none">
          <CardHeader className="flex flex-row items-center justify-between pb-2 p-4 sm:p-6">
            <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">ออมสำเร็จแล้ว</CardTitle>
            <div className="w-8 h-8 rounded-lg bg-secondary text-primary flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
            {loadingData ? <Skeleton className="h-9 w-1/2 mb-3" /> : (
              <div className="mb-3">
                <div className="text-2xl sm:text-4xl font-bold tracking-tight text-primary">
                  ฿{overallSaved.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </div>
                <div className="text-xs sm:text-sm text-muted-foreground mt-1">
                  จากเป้า ฿{overallTarget.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </div>
              </div>
            )}
            <Progress 
              value={overallProgress} 
              className="h-2.5"
              indicatorClassName="bg-primary"
            />
          </CardContent>
        </Card>

        {/* Goal List */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {loadingData ? (
            Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-48 w-full rounded-lg" />
            ))
          ) : calculatedGoals.length > 0 ? (
            calculatedGoals.map(goal => {
              const GoalIcon = ICONS[goal.icon || "Target"] || Target;
              const isCompleted = goal.progressPercent >= 100;
              
              return (
                <Card key={goal.id} className="shadow-none overflow-hidden relative group">
                  <div className="absolute top-0 left-0 w-1 h-full" style={{ backgroundColor: goal.color }} />

                  <CardHeader className="pl-5 pb-2 pt-4 pr-4 flex flex-row items-start justify-between">
                    <div className="flex items-center gap-3 pr-6">
                      <div className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0" style={{ backgroundColor: goal.color }}>
                        <GoalIcon className="w-4 h-4" />
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <CardTitle className="text-base font-semibold flex items-center gap-2 truncate">
                          {goal.name}
                        </CardTitle>
                        {goal.deadline && (
                          <p className="text-xs text-muted-foreground">
                            ภายใน {new Date(goal.deadline).toLocaleDateString("th-TH", { year: 'numeric', month: 'short', day: 'numeric' })}
                          </p>
                        )}
                      </div>
                    </div>
                    
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 absolute top-3 right-3 text-muted-foreground">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => handleEditGoal(goal)} className="cursor-pointer">
                          <Edit2 className="h-4 w-4 mr-2" /> แก้ไขข้อมูล
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleDeleteGoal(goal.id)} className="text-destructive focus:text-destructive cursor-pointer">
                          <Trash2 className="h-4 w-4 mr-2" /> ลบ
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </CardHeader>
                  
                  <CardContent className="pl-5 pb-4 pt-1 pr-4">
                    <div className="flex justify-between items-end mb-3 mt-1">
                      <div>
                        <p className="text-xs text-muted-foreground mb-0.5">เก็บได้แล้ว</p>
                        <p className="text-xl sm:text-2xl font-bold tracking-tight">฿{goal.totalSaved.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
                      </div>
                      <div className="text-right flex flex-col items-end gap-1.5">
                        <div>
                          <p className="text-xs text-muted-foreground mb-1">เป้า ฿{goal.targetAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
                          <Badge variant={isCompleted ? "default" : "secondary"} className="text-xs">
                            {isCompleted ? 'สำเร็จ' : `${goal.progressPercent.toFixed(0)}%`}
                          </Badge>
                        </div>
                        {!isCompleted && (
                          <Button size="sm" onClick={() => setSavingGoal(goal)} className="h-8 text-xs">
                            ออมเงิน
                          </Button>
                        )}
                      </div>
                    </div>
                    
                    <Progress 
                      value={goal.progressPercent} 
                      className="h-2 mb-2"
                      indicatorStyle={{ backgroundColor: goal.color }}
                    />
                    
                    {goal.currentAmount > 0 && (
                      <p className="text-xs text-muted-foreground text-right">ตั้งต้น ฿{goal.currentAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
                    )}
                  </CardContent>
                </Card>
              );
            })
          ) : (
            <Card className="col-span-1 md:col-span-2 shadow-none border-dashed">
              <CardContent className="text-center py-14 text-muted-foreground flex flex-col items-center">
                <div className="w-14 h-14 bg-muted rounded-full flex items-center justify-center mb-4">
                  <Target className="w-7 h-7 opacity-40" />
                </div>
                <p className="mb-1 font-semibold text-foreground text-base">ยังไม่มีเป้าหมายการออม</p>
                <p className="text-sm max-w-sm mb-4">ตั้งเป้าหมายเล็กๆ น้อยๆ เพื่อให้การเก็บเงินของคุณมีจุดหมายและสนุกยิ่งขึ้น</p>
                <Button onClick={() => { setGoalToEdit(undefined); setIsModalOpen(true); }} className="gap-2">
                  <PlusCircle className="w-4 h-4" />
                  ตั้งเป้าหมายแรก
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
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
    </div>
  );
}
