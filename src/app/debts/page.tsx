"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase";
import { collection, query, where, onSnapshot, deleteDoc, doc } from "firebase/firestore";
import type { Debt, Transaction, Account } from "@/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, CreditCard, PlusCircle, MoreVertical, Edit2, Trash2, TrendingDown } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { DebtModal } from "@/components/DebtModal";
import { DebtPaymentModal } from "@/components/DebtPaymentModal";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function DebtsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  const [debts, setDebts] = useState<Debt[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [debtToEdit, setDebtToEdit] = useState<Debt | undefined>(undefined);
  const [paymentDebt, setPaymentDebt] = useState<Debt | undefined>(undefined);

  useEffect(() => {
    if (!user) return;

    const qDebts = query(collection(db, "debts"), where("userId", "==", user.uid));
    const unsubDebts = onSnapshot(qDebts, (snapshot) => {
      const d: Debt[] = [];
      snapshot.forEach((doc) => d.push({ id: doc.id, ...doc.data() } as Debt));
      setDebts(d);
    });

    const qTxs = query(collection(db, "transactions"), where("userId", "==", user.uid));
    const unsubTxs = onSnapshot(qTxs, (snapshot) => {
      const txs: Transaction[] = [];
      snapshot.forEach((doc) => txs.push({ id: doc.id, ...doc.data() } as Transaction));
      setTransactions(txs);
      setLoadingData(false);
    });

    return () => {
      unsubDebts();
      unsubTxs();
    };
  }, [user]);

  const handleDeleteDebt = async (id: string) => {
    if (confirm("คุณแน่ใจหรือไม่ว่าต้องการลบหนี้ก้อนนี้? ประวัติการจ่ายหนี้ที่ผูกไว้จะไม่ถูกลบ แต่จะหลุดจากการผูกกับหนี้ก้อนนี้")) {
      try {
        await deleteDoc(doc(db, "debts", id));
        toast.success("ลบหนี้สินเรียบร้อยแล้ว");
      } catch (error) {
        toast.error("ไม่สามารถลบหนี้สินได้");
        console.error(error);
      }
    }
  };

  const handleEditDebt = (debt: Debt) => {
    setDebtToEdit(debt);
    setIsModalOpen(true);
  };

  const calculatedDebts = debts.map(debt => {
    const paidTxs = transactions.filter(t => t.debtId === debt.id && t.type === "expense");
    const totalPaid = paidTxs.reduce((sum, t) => sum + t.amount, 0);
    // current outstanding = base remaining amount minus payments made so far
    const currentOutstanding = Math.max(0, debt.remainingAmount - totalPaid);
    const progressPercent = debt.totalAmount > 0 
      ? Math.min(100, Math.max(0, ((debt.totalAmount - currentOutstanding) / debt.totalAmount) * 100))
      : 0;
    
    return {
      ...debt,
      totalPaid,
      currentOutstanding,
      progressPercent
    };
  });

  const totalOutstanding = calculatedDebts.reduce((sum, d) => sum + d.currentOutstanding, 0);

  if (loading || !user) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 md:pb-10 p-3 sm:p-4 md:p-8 transition-colors font-sans">
      <div className="max-w-4xl mx-auto space-y-5 md:space-y-6">
        
        <AppHeader
          title="จัดการหนี้สิน"
          subtitle="ติดตามยอดหนี้และสินเชื่อ"
          icon={<CreditCard className="w-4 h-4" />}
          actions={
            <Button onClick={() => { setDebtToEdit(undefined); setIsModalOpen(true); }} size="sm" className="gap-1.5">
              <PlusCircle className="w-4 h-4" />
              <span className="hidden sm:inline">เพิ่มหนี้สิน</span>
              <span className="sm:hidden">เพิ่ม</span>
            </Button>
          }
        />

        {/* Summary */}
        <Card className="shadow-none border-destructive/30">
          <CardHeader className="flex flex-row items-center justify-between pb-2 p-4 sm:p-6">
            <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">ยอดหนี้คงเหลือรวม</CardTitle>
            <div className="w-8 h-8 rounded-lg bg-destructive/10 text-destructive flex items-center justify-center">
              <TrendingDown className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
            {loadingData ? <Skeleton className="h-9 w-1/2" /> : (
              <div className="text-2xl sm:text-4xl font-bold tracking-tight text-destructive">
                ฿{totalOutstanding.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Debt List */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {loadingData ? (
            Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-44 w-full rounded-lg" />
            ))
          ) : calculatedDebts.length > 0 ? (
            calculatedDebts.map(debt => (
              <Card key={debt.id} className="shadow-none overflow-hidden relative group">
                <div className="absolute top-0 left-0 w-1 h-full" style={{ backgroundColor: debt.color }} />
                <CardHeader className="pl-5 pb-2 pt-4 pr-4 flex flex-row items-start justify-between">
                  <div className="space-y-0.5 pr-6 min-w-0">
                    <CardTitle className="text-base font-semibold flex items-center gap-2 truncate">
                      {debt.name}
                    </CardTitle>
                    {debt.dueDate && (
                      <p className="text-xs text-muted-foreground">
                        ชำระวันที่ {debt.dueDate} ทุกเดือน
                      </p>
                    )}
                  </div>
                  
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-8 w-8 absolute top-3 right-3 text-muted-foreground">
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => handleEditDebt(debt)} className="cursor-pointer">
                        <Edit2 className="h-4 w-4 mr-2" /> แก้ไขข้อมูล
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleDeleteDebt(debt.id)} className="text-destructive focus:text-destructive cursor-pointer">
                        <Trash2 className="h-4 w-4 mr-2" /> ลบ
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </CardHeader>
                <CardContent className="pl-5 pb-4 pt-1 pr-4">
                  <div className="flex justify-between items-end mb-3">
                    <div>
                      <p className="text-xs text-muted-foreground mb-0.5">ยอดคงเหลือ</p>
                      <p className="text-xl sm:text-2xl font-bold tracking-tight">฿{debt.currentOutstanding.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
                    </div>
                    <div className="text-right flex flex-col items-end gap-1.5">
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">จากทั้งหมด ฿{debt.totalAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
                        <Badge variant={debt.progressPercent >= 100 ? "secondary" : "outline"} className="text-xs">
                          {debt.progressPercent >= 100 ? 'ปลดหนี้แล้ว' : `${debt.progressPercent.toFixed(0)}%`}
                        </Badge>
                      </div>
                      {debt.progressPercent < 100 && (
                        <Button size="sm" onClick={() => setPaymentDebt(debt)} className="h-8 text-xs">
                          จ่ายหนี้
                        </Button>
                      )}
                    </div>
                  </div>
                  
                  <Progress 
                    value={debt.progressPercent} 
                    className="h-2 mb-3"
                    indicatorClassName="bg-primary"
                  />
                  
                  <div className="flex justify-between text-xs text-muted-foreground bg-muted/50 p-2.5 rounded-md border border-border">
                    <div>จ่ายแล้ว: <span className="text-foreground font-medium">฿{debt.totalPaid.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span></div>
                    {debt.interestRate ? (
                      <div>ดอกเบี้ย: <span className="text-foreground font-medium">{debt.interestRate}%/ปี</span></div>
                    ) : (
                      <div>ไม่มีดอกเบี้ย</div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))
          ) : (
            <Card className="col-span-1 md:col-span-2 shadow-none border-dashed">
              <CardContent className="text-center py-14 text-muted-foreground flex flex-col items-center">
                <div className="w-14 h-14 bg-muted rounded-full flex items-center justify-center mb-4">
                  <CreditCard className="w-7 h-7 opacity-40" />
                </div>
                <p className="mb-1 font-semibold text-foreground text-base">ยังไม่มีรายการหนี้สิน</p>
                <p className="text-sm max-w-sm mb-4">เพิ่มข้อมูลสินเชื่อหรือบัตรเครดิตของคุณ เพื่อเริ่มติดตามยอดคงเหลือและวางแผนปลดหนี้</p>
                <Button onClick={() => { setDebtToEdit(undefined); setIsModalOpen(true); }} className="gap-2">
                  <PlusCircle className="w-4 h-4" />
                  เพิ่มหนี้สินก้อนแรก
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <DebtModal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        existingDebt={debtToEdit}
      />
      <DebtPaymentModal
        isOpen={!!paymentDebt}
        onClose={() => setPaymentDebt(undefined)}
        debt={paymentDebt}
      />
    </div>
  );
}
