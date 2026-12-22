import { interestValue } from "@/lib/payoff";
import { allocate } from "@/lib/installments";
import { positiveAmount } from "@/lib/money";
import React, { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EXPENSE_CATEGORY_GROUPS, INCOME_CATEGORIES, type TransactionType, type Transaction, type Account, EXTENDED_BANK_LISTS } from "@/types";
import { db, offlineEnabled } from "@/lib/firebase";
import { collection, doc, setDoc, updateDoc } from "firebase/firestore";
import { useAuth } from "@/contexts/AuthContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { format, addDays } from "date-fns";
import { toast } from "sonner";
import { ArrowRightLeft, Upload, BellRing, Hash, X } from "lucide-react";
import { scanSlip } from "@/lib/scanSlip";
import { triggerInstantBudgetAlert } from "@/lib/triggerInstantAlert";

interface Props {
  scanMode?: boolean;
  isOpen: boolean;
  onClose: () => void;
  existingTransaction?: Transaction;
  accounts: Account[];
}

export const TransactionModal: React.FC<Props> = ({ isOpen, onClose, existingTransaction, accounts, scanMode }) => {
  const { user } = useAuth();
  const [type, setType] = useState<TransactionType>("expense");
  const [interest,setInterest]=useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [accountId, setAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
  const [note, setNote] = useState("");
  const { debts, goals, transactions: allTransactions } = useFinanceData();
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [repayDueDate, setRepayDueDate] = useState("");
  const [debtId, setDebtId] = useState("");
  const [goalId, setGoalId] = useState("");
  const [loading, setLoading] = useState(false);
  const [isProcessingSlip, setIsProcessingSlip] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const { outstandingLends, existingTags } = useMemo(() => {
    const lentOutBalances: Record<string, { totalLent: number; totalReceived: number; totalForgiven: number }> = {};
    const tagFreq: Record<string, number> = {};
    allTransactions.forEach((t) => {
      if (Array.isArray(t.tags)) {
        t.tags.forEach((tg) => {
          const clean = tg.trim();
          if (clean) tagFreq[clean] = (tagFreq[clean] || 0) + 1;
        });
      }
      if (t.type === "expense" && t.category === "ให้ยืม") {
        const key = t.note?.trim() || "ไม่ระบุ";
        if (!lentOutBalances[key]) lentOutBalances[key] = { totalLent: 0, totalReceived: 0, totalForgiven: 0 };
        lentOutBalances[key].totalLent += t.amount;
        if (t.isForgiven) {
          lentOutBalances[key].totalForgiven += t.amount;
        }
      } else if (t.type === "income" && t.category === "ได้รับคืน") {
        const key = t.note?.trim() || "ไม่ระบุ";
        if (!lentOutBalances[key]) lentOutBalances[key] = { totalLent: 0, totalReceived: 0, totalForgiven: 0 };
        lentOutBalances[key].totalReceived += t.amount;
      }
    });
    const outstanding = Object.entries(lentOutBalances)
      .map(([note, data]) => ({
        note,
        balance: Math.max(0, data.totalLent - data.totalReceived - data.totalForgiven),
      }))
      .filter((item) => item.balance > 0)
      .sort((a, b) => b.balance - a.balance);
    const topTags = Object.entries(tagFreq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([k]) => k);
    return { outstandingLends: outstanding, existingTags: topTags };
  }, [allTransactions]);

  useEffect(() => {
    if (existingTransaction) {
      setType(existingTransaction.type);
      const roundedAmount = Math.round((Number(existingTransaction.amount || 0) + Number.EPSILON) * 100) / 100;
      setAmount(roundedAmount.toString());
      setCategory(existingTransaction.category);
      setDate(format(new Date(existingTransaction.date), "yyyy-MM-dd'T'HH:mm"));
      setNote(existingTransaction.note || "");
      setTags(Array.isArray(existingTransaction.tags) ? existingTransaction.tags : []);
      setTagInput("");
      setAccountId(existingTransaction.accountId || "");
      setToAccountId(existingTransaction.toAccountId || "");
      setInterest(String(existingTransaction.debtInterest??""));
      setDebtId(existingTransaction.debtId || "");
      setGoalId(existingTransaction.goalId || "");
      setRepayDueDate(existingTransaction.repayDueDate || "");
    } else {
      setType("expense");
      setAmount("");
      setCategory("");
      setDate(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
      setNote("");
      setTags([]);
      setTagInput("");
      setToAccountId("");
      setInterest("");
      setDebtId("");
      setGoalId("");
      setRepayDueDate("");

    }
  }, [existingTransaction, isOpen]);

  useEffect(() => {
    if (isOpen && !existingTransaction && accounts.length > 0) {
      setAccountId(current => accounts.some(a => a.id === current) ? current : accounts[0].id);
    }
  }, [isOpen, existingTransaction, accounts]);

  const [slipHash, setSlipHash] = useState("");
  const scanRef = React.useRef<AbortController | null>(null);
  const [preview, setPreview] = useState<(Awaited<ReturnType<typeof scanSlip>> & { hash: string }) | null>(null);

  useEffect(() => {
    return () => {
      setPreview(null);
      setSlipHash("");
      setIsProcessingSlip(false);
      scanRef.current?.abort();
      scanRef.current = null;
    };
  }, [isOpen, existingTransaction]);

  const handleSlipScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPreview(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
      toast.error("กรุณาใช้ภาพ JPG, PNG หรือ WebP ขนาดไม่เกิน 10 MB");
      return;
    }
    scanRef.current?.abort();
    const controller = new AbortController();
    scanRef.current = controller;
    setIsProcessingSlip(true);
    const timeout = window.setTimeout(() => {
      if (scanRef.current !== controller) return;
      controller.abort();
      setIsProcessingSlip(false);
      toast.error("อ่านสลิปนานเกินไป กรุณาลองอีกครั้ง");
    }, 60000);
    try {
      const bytes = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const hash = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");
      if (controller.signal.aborted) return;
      if (allTransactions.some(item => item.slipHash === hash && item.id !== existingTransaction?.id)) {
        toast.warning("เคยบันทึกสลิปนี้แล้ว กรุณาตรวจประวัติรายการ");
        return;
      }
      const result = await scanSlip(file, controller.signal);
      if (controller.signal.aborted) return;
      if (result.amount || result.date || result.time) setPreview({ ...result, hash });
      else toast.warning("อ่านข้อมูลไม่ชัดเจน ลองใช้ภาพต้นฉบับหรือกรอกเอง");
    } catch {
      if (!controller.signal.aborted) toast.error("อ่านสลิปไม่ได้ กรุณาตรวจสอบไฟล์และการเชื่อมต่อ");
    } finally {
      window.clearTimeout(timeout);
      if (scanRef.current === controller) {
        scanRef.current = null;
        setIsProcessingSlip(false);
      }
    }
  };

  const saving = React.useRef(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isProcessingSlip || preview) return;
    if (!user || !amount || !date) return;
    if (!navigator.onLine && !offlineEnabled) {
      toast.error("ออฟไลน์อยู่ กรุณาเชื่อมต่อก่อนบันทึก");
      return;
    }
    
    if (type !== "transfer" && !category) return;

    if (accounts.length > 0 && !accountId) {
      toast.error(type === "transfer" ? "กรุณาเลือกบัญชีต้นทาง" : "กรุณาเลือกบัญชี");
      return;
    }

    if (type === "transfer") {
      if (!toAccountId) {
        toast.error("กรุณาเลือกบัญชีปลายทาง");
        return;
      }
      if (accountId === toAccountId) {
        toast.error("บัญชีต้นทางและปลายทางต้องไม่ซ้ำกัน");
        return;
      }
    }

    if (saving.current) return;
    const checkedAmount = positiveAmount(amount);
    if (checkedAmount === null) {
      toast.error("กรอกยอดเงินมากกว่า 0 และมีทศนิยมไม่เกิน 2 ตำแหน่ง");
      return;
    }
    const linkedDebt = type === "expense" && EXPENSE_CATEGORY_GROUPS["เงินผ่อนหนี้"].includes(category) && debtId !== "none" ? debtId || null : null;
    const debtInterest=linkedDebt?interestValue(interest,checkedAmount):null;
    if(debtInterest===undefined)return toast.error("ดอกเบี้ยต้องอยู่ระหว่าง 0 กับยอดชำระ");
    const schedule = debts.find(d => d.id === linkedDebt)?.installments;
    const samePayment = existingTransaction?.debtId === linkedDebt && existingTransaction?.type === "expense";
    if (schedule?.length && samePayment && existingTransaction?.amount !== checkedAmount) {
      toast.error("ยอดงวดถูกกำหนดไว้แล้ว หากจ่ายผิดให้ลบรายการแล้วบันทึกใหม่");
      return;
    }
    if (schedule?.length && !samePayment) {
      const paid = allTransactions.reduce((sum, t) =>
        t.type === "expense" && t.debtId === linkedDebt ? sum + Math.round(t.amount * 100) : sum, 0);
      const next = allocate(schedule, paid / 100).find(r => r.due > 0);
      if (checkedAmount !== next?.due) {
        toast.error(next ? `งวด ${next.date} ต้องจ่าย ${next.due.toFixed(2)} บาท` : "ชำระครบแล้ว");
        return;
      }
    }
    saving.current = true;
    setLoading(true);
    try {
      const pendingTags = tagInput
        .split(/[,\s]+/)
        .map((t) => t.replace(/^#/, "").trim())
        .filter(Boolean);
      const finalTags = Array.from(new Set([...tags, ...pendingTags]));

      const data = {
        userId: user.uid,
        accountId: accountId || null,
        toAccountId: type === "transfer" ? (toAccountId || null) : null,
        amount: checkedAmount,
        ...(slipHash && { slipHash }),
        type,
        category: type === "transfer" ? "โอนเงิน" : category,
        date,
        note,
        tags: finalTags,
        debtId: linkedDebt,
        debtInterest,
        goalId: category === "เงินออม" && goalId ? goalId : null,
        repayDueDate: type === "expense" && category === "ให้ยืม" && repayDueDate ? repayDueDate : null,
      };

      const ref = existingTransaction ? doc(db, "transactions", existingTransaction.id)
        : slipHash ? doc(db, "transactions", "slip_" + slipHash) : doc(collection(db, "transactions"));
      if (!existingTransaction && slipHash && allTransactions.some(tx => tx.id === ref.id || tx.slipHash === slipHash)) {
        toast.warning("สลิปนี้ถูกบันทึกแล้ว");
        return;
      }
      const write = existingTransaction ? updateDoc(ref, data) : setDoc(ref, { ...data, createdAt: Date.now() });
      if (!navigator.onLine && offlineEnabled) {
        toast.info("รอซิงก์รายการเมื่อกลับมาออนไลน์");
        void write.then(() => toast.success("ซิงก์รายการแล้ว")).catch(() => toast.error("ซิงก์ไม่สำเร็จ โปรดตรวจสอบประวัติ"));
      } else {
        await write;
        toast.success(existingTransaction ? "อัปเดตรายการสำเร็จ" : "เพิ่มรายการสำเร็จ");
        void triggerInstantBudgetAlert(user, data.type, data.category);
      }
      onClose();
    } catch (error) {
      console.error("Error saving document: ", error);
      toast.error("ไม่สามารถบันทึกรายการได้");
    } finally {
      saving.current = false;
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[95vw] sm:max-w-[440px] max-h-[90vh] flex flex-col p-0 overflow-hidden rounded-2xl border bg-background shadow-xl">
        <DialogHeader className="p-4 sm:p-5 pb-3 border-b shrink-0 bg-muted/20">
          <DialogTitle className="text-base sm:text-lg font-bold">
            {existingTransaction ? "แก้ไขรายการ" : "เพิ่มรายการใหม่"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Slip Scan Section */}
          <div className="flex flex-col gap-2 p-3 bg-secondary/30 rounded-lg border border-border/50">
            <div className="flex justify-between items-center">
              <div className="text-sm font-medium">สแกนข้อมูลจากสลิป (Auto-Fill)</div>
              <Button
                type="button"
                autoFocus={scanMode}
                variant={scanMode ? "default" : "outline"}
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={isProcessingSlip || loading}
                className="gap-2"
              >
                <Upload className="w-4 h-4" />
                {isProcessingSlip ? "กำลังประมวลผล..." : "อัปโหลดสลิป"}
              </Button>
            </div>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleSlipScan}
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
            />
            {preview ? (
              <div role="status" className="space-y-2 text-sm">
                <p>ตรวจสอบก่อนกรอก ระบบจะคงค่าเดิมในช่องที่อ่านไม่ได้</p>
                <p>ยอดเงิน {preview.amount ? preview.amount + " บาท" : "อ่านไม่ได้"}</p>
                <p>วันที่ {preview.date || "อ่านไม่ได้"} · เวลา {preview.time || "อ่านไม่ได้"}</p>
                <div className="flex gap-2">
                  <Button type="button" size="sm" disabled={!date && !(preview.date && preview.time) && !preview.amount}
                    onClick={() => {
                      setSlipHash(preview.hash);
                      if (preview.amount) setAmount(preview.amount);
                      const [day, clock] = date.split("T");
                      if ((preview.date || day) && (preview.time || clock)) {
                        setDate((preview.date || day) + "T" + (preview.time || clock));
                      }
                      setPreview(null);
                    }}>ใช้ข้อมูลจากสลิป</Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setPreview(null)}>ยกเลิก</Button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">อ่านยอดเงินและวันเวลาบนอุปกรณ์นี้ · JPG, PNG, WebP ไม่เกิน 10 MB</p>
            )}
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              variant={type === "expense" ? "default" : "outline"}
              className={`flex-1 ${type === "expense" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}`}
              onClick={() => { setType("expense"); setCategory(""); }}
            >
              รายจ่าย
            </Button>
            <Button
              type="button"
              variant={type === "income" ? "default" : "outline"}
              className={`flex-1 ${type === "income" ? "bg-emerald-500 text-white hover:bg-emerald-600" : ""}`}
              onClick={() => { setType("income"); setCategory(""); }}
            >
              รายรับ
            </Button>
            <Button
              type="button"
              variant={type === "transfer" ? "default" : "outline"}
              className={`flex-1 ${type === "transfer" ? "bg-blue-500 text-white hover:bg-blue-600" : ""}`}
              onClick={() => { setType("transfer"); setCategory("โอนเงิน"); }}
            >
              <ArrowRightLeft className="w-4 h-4 mr-1" /> โอนเงิน
            </Button>
          </div>

          <div className="space-y-2">
            <Label>จำนวนเงิน (บาท)</Label>
            <Input
              type="number"
              min="0.01"
              placeholder="0.00"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>

          {accounts.length > 0 ? (
            <div className={`grid gap-4 ${type === 'transfer' ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <div className="space-y-2">
                <Label>{type === 'transfer' ? 'จากบัญชี' : 'บัญชี'}</Label>
                <Select value={accountId} onValueChange={setAccountId} required>
                  <SelectTrigger>
                    <SelectValue placeholder="เลือกบัญชี" />
                  </SelectTrigger>
                  <SelectContent className="max-h-[300px]">
                    {accounts.map((acc) => (
                      <SelectItem key={acc.id} value={acc.id}>
                        <div className="flex items-center gap-2">
                          {acc.bankSymbol && EXTENDED_BANK_LISTS[acc.bankSymbol] ? (
                            <img src={EXTENDED_BANK_LISTS[acc.bankSymbol].icon} alt={EXTENDED_BANK_LISTS[acc.bankSymbol].name} className="w-4 h-4 rounded-sm" />
                          ) : (
                            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: acc.color }} />
                          )}
                          <span className="truncate max-w-[100px]">{acc.name}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {type === 'transfer' && (
                <div className="space-y-2">
                  <Label>เข้าบัญชี</Label>
                  <Select value={toAccountId} onValueChange={setToAccountId} required={type === 'transfer'}>
                    <SelectTrigger>
                      <SelectValue placeholder="เลือกบัญชี" />
                    </SelectTrigger>
                    <SelectContent className="max-h-[300px]">
                      {accounts.map((acc) => (
                        <SelectItem key={acc.id} value={acc.id} disabled={acc.id === accountId}>
                          <div className="flex items-center gap-2">
                            {acc.bankSymbol && EXTENDED_BANK_LISTS[acc.bankSymbol] ? (
                              <img src={EXTENDED_BANK_LISTS[acc.bankSymbol].icon} alt={EXTENDED_BANK_LISTS[acc.bankSymbol].name} className="w-4 h-4 rounded-sm" />
                            ) : (
                              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: acc.color }} />
                            )}
                            <span className="truncate max-w-[100px]">{acc.name}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          ) : (
            <div className="text-sm text-amber-600 dark:text-amber-400 p-2 bg-amber-50 dark:bg-amber-950/30 rounded border border-amber-200 dark:border-amber-900">
              คุณยังไม่ได้สร้างบัญชี รายการนี้จะไม่ถูกผูกกับบัญชีใดๆ
            </div>
          )}

          {type !== "transfer" && (
            <div className="space-y-2">
              <Label>หมวดหมู่</Label>
              <Select value={category} onValueChange={setCategory} required>
                <SelectTrigger>
                  <SelectValue placeholder="เลือกหมวดหมู่" />
                </SelectTrigger>
                <SelectContent className="max-h-[300px]">
                  {type === "expense" ? (
                    Object.entries(EXPENSE_CATEGORY_GROUPS).map(([group, cats]) => (
                      <SelectGroup key={group}>
                        <SelectLabel className="bg-muted/30 px-2 py-1.5 text-xs font-semibold text-muted-foreground">{group}</SelectLabel>
                        {cats.map(cat => (
                          <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                        ))}
                      </SelectGroup>
                    ))
                  ) : (
                    INCOME_CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              {category === "ให้ยืม" && (
                <div className="flex items-center gap-2 p-2.5 bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/50 rounded-lg text-xs leading-relaxed">
                  <span className="shrink-0">💡</span>
                  <span>รายการนี้จะไม่ถูกคิดเป็นรายจ่ายในงบประมาณ แต่จะตัดเงินในบัญชีและไปแสดงใน <b>"เงินรอรับคืน"</b></span>
                </div>
              )}
              {category === "ได้รับคืน" && (
                <div className="flex items-center gap-2 p-2.5 bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/50 rounded-lg text-xs leading-relaxed">
                  <span className="shrink-0">💡</span>
                  <span>รายการนี้จะไม่ถูกคิดเป็นรายได้ในงบประมาณ แต่จะเพิ่มเงินในบัญชีและตัดยอดใน <b>"เงินรอรับคืน"</b></span>
                </div>
              )}
            </div>
          )}

          {type === "expense" && EXPENSE_CATEGORY_GROUPS["เงินผ่อนหนี้"].includes(category) && debts.length > 0 && (
            <div className="space-y-2 p-3 bg-primary/5 border border-primary/20 rounded-lg">
              <Label className="text-primary font-medium">ผูกกับหนี้สินก้อนไหน?</Label>
              <Select value={debtId} onValueChange={v=>{setInterest("");setDebtId(v)}}>
                <SelectTrigger className="bg-background">
                  <SelectValue placeholder="เลือกหนี้สิน (ไม่บังคับ)" />
                </SelectTrigger>
                <SelectContent className="max-h-[300px]">
                  <SelectItem value="none">ไม่ระบุ</SelectItem>
                  {debts.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: d.color }} />
                        <span>{d.name}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {debtId && debtId!=="none" && <label className="block text-sm">ดอกเบี้ยที่รวมในยอดนี้ (ไม่บังคับ)
                <Input type="number" min="0" max={amount||undefined} step="0.01" value={interest} onChange={e=>setInterest(e.target.value)} placeholder="ไม่ทราบให้เว้นว่าง"/>
              </label>}
            </div>
          )}

          {type === "expense" && category === "เงินออม" && goals.length > 0 && (
            <div className="space-y-2 p-3 bg-emerald-500/5 border border-emerald-500/20 rounded-lg">
              <Label className="text-emerald-600 dark:text-emerald-500 font-medium">ผูกกับเป้าหมายออมเงิน?</Label>
              <Select value={goalId} onValueChange={setGoalId}>
                <SelectTrigger className="bg-background">
                  <SelectValue placeholder="เลือกเป้าหมาย (ไม่บังคับ)" />
                </SelectTrigger>
                <SelectContent className="max-h-[300px]">
                  <SelectItem value="none">ไม่ระบุ</SelectItem>
                  {goals.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: g.color }} />
                        <span>{g.name}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2">
            <Label>วันที่และเวลา</Label>
            <Input
              type="datetime-local"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          {type === "expense" && category === "ให้ยืม" && (
            <div className="space-y-2 p-3 bg-secondary/50 border border-primary/20 rounded-lg">
              <div className="flex items-center justify-between">
                <Label className="text-primary font-medium flex items-center gap-1.5">
                  <BellRing className="w-3.5 h-3.5" /> วันนัดคืน (ไม่บังคับ)
                </Label>
                {repayDueDate && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setRepayDueDate("")} className="h-6 px-2 text-[11px] text-muted-foreground">
                    ล้าง
                  </Button>
                )}
              </div>
              <Input
                type="date"
                className="bg-background"
                value={repayDueDate}
                min={date ? date.slice(0, 10) : undefined}
                onChange={(e) => setRepayDueDate(e.target.value)}
              />
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "1 สัปดาห์", days: 7 },
                  { label: "2 สัปดาห์", days: 14 },
                  { label: "1 เดือน", days: 30 },
                ].map(({ label, days }) => (
                  <Button
                    key={days}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setRepayDueDate(format(addDays(date ? new Date(date) : new Date(), days), "yyyy-MM-dd"))}
                    className="h-7 px-2.5 rounded-full text-[11px]"
                  >
                    +{label}
                  </Button>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">
                ระบบจะแจ้งเตือนที่กระดิ่งและหน้าหลักเมื่อใกล้/ถึงกำหนด ถ้าไม่ตั้งจะเตือนตามจำนวนวันที่ตั้งไว้
              </p>
            </div>
          )}

          {type === "income" && category === "ได้รับคืน" && outstandingLends.length > 0 ? (
            <div className="space-y-2 p-3 bg-secondary/50 border border-primary/20 rounded-lg">
              <Label className="text-primary font-medium">ได้รับคืนจากใคร?</Label>
              <Select 
                value={outstandingLends.some(l => l.note === note) ? note : "new"} 
                onValueChange={(val) => {
                  if (val === "new") {
                    setNote("");
                  } else {
                    setNote(val);
                  }
                }}
              >
                <SelectTrigger className="bg-background">
                  <SelectValue placeholder="เลือกรายการที่ให้ยืม" />
                </SelectTrigger>
                <SelectContent className="max-h-[300px]">
                  {outstandingLends.map(lend => (
                    <SelectItem key={lend.note} value={lend.note}>
                      {lend.note} (ค้าง ฿{lend.balance.toLocaleString()})
                    </SelectItem>
                  ))}
                  <SelectItem value="new">อื่น ๆ (พิมพ์เอง)</SelectItem>
                </SelectContent>
              </Select>
              
              {(!outstandingLends.some(l => l.note === note)) && (
                <Input
                  className="mt-2"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="พิมพ์ชื่อหรือรายละเอียด..."
                />
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <Label>บันทึกช่วยจำ (ไม่บังคับ)</Label>
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เพิ่มรายละเอียด..."
              />
            </div>
          )}

          {/* Tags Input */}
          <div className="space-y-2">
            <Label className="flex items-center gap-1.5">
              <Hash className="w-3.5 h-3.5 text-muted-foreground" />
              แท็ก (ไม่บังคับ)
            </Label>
            <div className="flex gap-1.5">
              <Input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    const clean = tagInput.replace(/^#/, "").trim();
                    if (clean && !tags.includes(clean)) {
                      setTags((prev) => [...prev, clean]);
                    }
                    setTagInput("");
                  }
                }}
                placeholder="พิมพ์แท็กแล้วกด Enter เช่น ทริปญี่ปุ่น, เบิกบริษัท"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 h-10 px-3"
                onClick={() => {
                  const clean = tagInput.replace(/^#/, "").trim();
                  if (clean && !tags.includes(clean)) {
                    setTags((prev) => [...prev, clean]);
                  }
                  setTagInput("");
                }}
              >
                เพิ่ม
              </Button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {tags.map((tg) => (
                  <span
                    key={tg}
                    className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md bg-primary/10 text-primary font-medium"
                  >
                    #{tg}
                    <button
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((item) => item !== tg))}
                      className="hover:text-foreground"
                      aria-label={`ลบแท็ก ${tg}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            {existingTags.filter((tg) => !tags.includes(tg)).length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] text-muted-foreground">แท็กที่ใช้บ่อย:</span>
                {existingTags
                  .filter((tg) => !tags.includes(tg))
                  .slice(0, 6)
                  .map((tg) => (
                    <button
                      key={tg}
                      type="button"
                      onClick={() => setTags((prev) => [...prev, tg])}
                      className="text-[11px] px-2 py-0.5 rounded-md border border-border bg-muted/30 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                    >
                      +#{tg}
                    </button>
                  ))}
              </div>
            )}
          </div>

          <div className="pt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">
              ยกเลิก
            </Button>
            <Button 
              type="submit" 
              disabled={loading || isProcessingSlip || !!preview || !amount || (type !== 'transfer' && !category) || (type === 'transfer' && !toAccountId)}
              className="rounded-xl px-5"
            >
              {loading ? "กำลังบันทึก..." : "บันทึก"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
