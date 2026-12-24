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
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { EXPENSE_CATEGORY_GROUPS, INCOME_CATEGORIES, type TransactionType, type Transaction, type Account, EXTENDED_BANK_LISTS } from "@/types";
import { db, offlineEnabled } from "@/lib/firebase";
import { collection, doc, setDoc, updateDoc } from "firebase/firestore";
import { useAuth } from "@/contexts/AuthContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { format, addDays } from "date-fns";
import { th } from "date-fns/locale";
import { toast } from "sonner";
import {
  ArrowRightLeft,
  BellRing,
  CalendarIcon,
  ChevronDown,
  ChevronUp,
  Clock,
  Hash,
  ScanLine,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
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
  const [interest, setInterest] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [accountId, setAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
  const [note, setNote] = useState("");
  const { debts, goals, transactions: allTransactions } = useFinanceData();
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [showTags, setShowTags] = useState(false);
  const [repayDueDate, setRepayDueDate] = useState("");
  const [dateOpen, setDateOpen] = useState(false);
  const [repayDateOpen, setRepayDateOpen] = useState(false);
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
      const initialTags = Array.isArray(existingTransaction.tags) ? existingTransaction.tags : [];
      setType(existingTransaction.type);
      const roundedAmount = Math.round((Number(existingTransaction.amount || 0) + Number.EPSILON) * 100) / 100;
      setAmount(roundedAmount.toString());
      setCategory(existingTransaction.category);
      setDate(format(new Date(existingTransaction.date), "yyyy-MM-dd'T'HH:mm"));
      setNote(existingTransaction.note || "");
      setTags(initialTags);
      setShowTags(initialTags.length > 0);
      setTagInput("");
      setAccountId(existingTransaction.accountId || "");
      setToAccountId(existingTransaction.toAccountId || "");
      setInterest(String(existingTransaction.debtInterest ?? ""));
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
      setShowTags(false);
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
    const debtInterest = linkedDebt ? interestValue(interest, checkedAmount) : null;
    if (debtInterest === undefined) return toast.error("ดอกเบี้ยต้องอยู่ระหว่าง 0 กับยอดชำระ");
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

  const amountTone =
    type === "expense"
      ? "border-destructive/25 bg-destructive/5 focus-within:border-destructive/60 focus-within:ring-2 focus-within:ring-destructive/15"
      : type === "income"
      ? "border-emerald-500/30 bg-emerald-500/5 focus-within:border-emerald-500/60 focus-within:ring-2 focus-within:ring-emerald-500/15"
      : "border-blue-500/30 bg-blue-500/5 focus-within:border-blue-500/60 focus-within:ring-2 focus-within:ring-blue-500/15";

  const amountTextTone =
    type === "expense"
      ? "text-destructive"
      : type === "income"
      ? "text-emerald-600 dark:text-emerald-400"
      : "text-blue-600 dark:text-blue-400";

  const submitDisabled =
    loading ||
    isProcessingSlip ||
    !!preview ||
    !amount ||
    (type !== "transfer" && !category) ||
    (type === "transfer" && !toAccountId);

  const addTagFromInput = () => {
    const clean = tagInput.replace(/^#/, "").trim();
    if (clean && !tags.includes(clean)) {
      setTags((prev) => [...prev, clean]);
    }
    setTagInput("");
  };

  const availableQuickTags = existingTags.filter((tg) => !tags.includes(tg)).slice(0, 6);

  const parseLocalDate = (ymd?: string): Date | undefined => {
    if (!ymd) return undefined;
    const [y, m, d] = ymd.split("-").map(Number);
    if (!y || !m || !d) return undefined;
    return new Date(y, m - 1, d);
  };
  const selectedDate = parseLocalDate(date.split("T")[0]);
  const timePart = date.split("T")[1]?.slice(0, 5) || "00:00";
  const repayDateObj = parseLocalDate(repayDueDate);
  const minRepayDate = parseLocalDate(date.slice(0, 10));
  const formatThaiDate = (d: Date) => `${format(d, "d MMM", { locale: th })} ${d.getFullYear() + 543}`;
  const formatThaiCaption = (month: Date) => `${format(month, "MMMM", { locale: th })} ${month.getFullYear() + 543}`;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[95vw] sm:max-w-110 max-h-[90vh] flex flex-col gap-0 p-0 overflow-hidden rounded-2xl border bg-background shadow-2xl">
        {/* Sticky Header */}
        <DialogHeader className="px-4 sm:px-5 pt-4 pb-3 border-b shrink-0 bg-background">
          <DialogTitle className="text-base sm:text-lg font-bold tracking-tight">
            {existingTransaction ? "แก้ไขรายการ" : "เพิ่มรายการใหม่"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          {/* Scrollable Form Body */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
            {/* Segmented Type Switcher */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-muted/70 border border-border/40">
              <button
                type="button"
                onClick={() => { setType("expense"); setCategory(""); }}
                className={`flex items-center justify-center gap-1.5 h-9 rounded-lg text-sm font-medium transition-all ${
                  type === "expense"
                    ? "bg-destructive text-destructive-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <TrendingDown className="w-4 h-4 shrink-0" />
                รายจ่าย
              </button>
              <button
                type="button"
                onClick={() => { setType("income"); setCategory(""); }}
                className={`flex items-center justify-center gap-1.5 h-9 rounded-lg text-sm font-medium transition-all ${
                  type === "income"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <TrendingUp className="w-4 h-4 shrink-0" />
                รายรับ
              </button>
              <button
                type="button"
                onClick={() => { setType("transfer"); setCategory("โอนเงิน"); }}
                className={`flex items-center justify-center gap-1.5 h-9 rounded-lg text-sm font-medium transition-all ${
                  type === "transfer"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <ArrowRightLeft className="w-4 h-4 shrink-0" />
                โอนเงิน
              </button>
            </div>

            {/* Hero Amount Input */}
            <div className={`rounded-2xl border px-4 py-3 transition-all ${amountTone}`}>
              <Label htmlFor="tx-amount" className="text-xs font-medium text-muted-foreground">
                จำนวนเงิน (บาท)
              </Label>
              <div className="flex items-baseline gap-2 mt-1">
                <span className={`text-2xl font-bold select-none ${amountTextTone}`}>฿</span>
                <input
                  id="tx-amount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                  autoFocus={!scanMode && !existingTransaction}
                  className={`w-full min-w-0 bg-transparent text-3xl font-bold tabular-nums tracking-tight outline-none placeholder:text-muted-foreground/40 ${amountTextTone}`}
                />
              </div>
            </div>

            {/* Compact Slip Scan Bar */}
            <div className="rounded-xl border border-dashed border-border/80 bg-muted/30">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleSlipScan}
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
              />
              {preview ? (
                <div role="status" className="p-3 space-y-2 text-sm">
                  <div className="font-medium text-foreground">ตรวจสอบข้อมูลจากสลิปก่อนกรอก</div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-background border px-2.5 py-1.5">
                      <div className="text-muted-foreground">ยอดเงิน</div>
                      <div className="font-semibold tabular-nums">
                        {preview.amount ? `฿${preview.amount}` : "อ่านไม่ได้"}
                      </div>
                    </div>
                    <div className="rounded-lg bg-background border px-2.5 py-1.5">
                      <div className="text-muted-foreground">วันเวลา</div>
                      <div className="font-semibold tabular-nums">
                        {preview.date || "-"} {preview.time || ""}
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">ระบบจะคงค่าเดิมในช่องที่อ่านไม่ได้</p>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      className="flex-1 rounded-lg"
                      disabled={!date && !(preview.date && preview.time) && !preview.amount}
                      onClick={() => {
                        setSlipHash(preview.hash);
                        if (preview.amount) setAmount(preview.amount);
                        const [day, clock] = date.split("T");
                        if ((preview.date || day) && (preview.time || clock)) {
                          setDate((preview.date || day) + "T" + (preview.time || clock));
                        }
                        setPreview(null);
                      }}
                    >
                      ใช้ข้อมูลจากสลิป
                    </Button>
                    <Button type="button" variant="ghost" size="sm" className="rounded-lg" onClick={() => setPreview(null)}>
                      ยกเลิก
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  autoFocus={scanMode}
                  disabled={isProcessingSlip || loading}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left rounded-xl hover:bg-muted/60 transition-colors disabled:opacity-60"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-background border flex items-center justify-center shrink-0 text-primary">
                      <ScanLine className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium leading-tight">
                        {isProcessingSlip ? "กำลังอ่านข้อมูลสลิป..." : "สแกนสลิปอัตโนมัติ"}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        JPG, PNG, WebP ไม่เกิน 10 MB · อ่านบนเครื่อง
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-medium px-2.5 py-1 rounded-lg bg-background border shadow-xs">
                    {isProcessingSlip ? "รอ..." : "อัปโหลด"}
                  </span>
                </button>
              )}
            </div>

            {/* Accounts */}
            {accounts.length > 0 ? (
              <div className={`grid gap-3 ${type === "transfer" ? "grid-cols-2" : "grid-cols-1"}`}>
                <div className="space-y-1.5 min-w-0">
                  <Label className="text-xs font-medium text-muted-foreground">
                    {type === "transfer" ? "จากบัญชี" : "บัญชี"}
                  </Label>
                  <Select value={accountId} onValueChange={setAccountId} required>
                    <SelectTrigger className="w-full h-10 rounded-xl">
                      <SelectValue placeholder="เลือกบัญชี" />
                    </SelectTrigger>
                    <SelectContent className="max-h-75">
                      {accounts.map((acc) => (
                        <SelectItem key={acc.id} value={acc.id}>
                          <div className="flex items-center gap-2 min-w-0">
                            {acc.bankSymbol && EXTENDED_BANK_LISTS[acc.bankSymbol] ? (
                              <img src={EXTENDED_BANK_LISTS[acc.bankSymbol].icon} alt={EXTENDED_BANK_LISTS[acc.bankSymbol].name} className="w-4 h-4 rounded-sm shrink-0" />
                            ) : (
                              <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: acc.color }} />
                            )}
                            <span className="truncate">{acc.name}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {type === "transfer" && (
                  <div className="space-y-1.5 min-w-0">
                    <Label className="text-xs font-medium text-muted-foreground">เข้าบัญชี</Label>
                    <Select value={toAccountId} onValueChange={setToAccountId} required={type === "transfer"}>
                      <SelectTrigger className="w-full h-10 rounded-xl">
                        <SelectValue placeholder="เลือกบัญชี" />
                      </SelectTrigger>
                      <SelectContent className="max-h-75">
                        {accounts.map((acc) => (
                          <SelectItem key={acc.id} value={acc.id} disabled={acc.id === accountId}>
                            <div className="flex items-center gap-2 min-w-0">
                              {acc.bankSymbol && EXTENDED_BANK_LISTS[acc.bankSymbol] ? (
                                <img src={EXTENDED_BANK_LISTS[acc.bankSymbol].icon} alt={EXTENDED_BANK_LISTS[acc.bankSymbol].name} className="w-4 h-4 rounded-sm shrink-0" />
                              ) : (
                                <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: acc.color }} />
                              )}
                              <span className="truncate">{acc.name}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs text-amber-600 dark:text-amber-400 px-3 py-2 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-900">
                คุณยังไม่ได้สร้างบัญชี รายการนี้จะไม่ถูกผูกกับบัญชีใดๆ
              </div>
            )}

            {/* Category */}
            {type !== "transfer" && (
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-muted-foreground">หมวดหมู่</Label>
                <Select value={category} onValueChange={setCategory} required>
                  <SelectTrigger className="w-full h-10 rounded-xl">
                    <SelectValue placeholder="เลือกหมวดหมู่" />
                  </SelectTrigger>
                  <SelectContent className="max-h-75">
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
                  <div className="flex items-center gap-2 p-2.5 bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/50 rounded-xl text-xs leading-relaxed">
                    <span className="shrink-0">💡</span>
                    <span>รายการนี้จะไม่ถูกคิดเป็นรายจ่ายในงบประมาณ แต่จะตัดเงินในบัญชีและไปแสดงใน <b>&quot;เงินรอรับคืน&quot;</b></span>
                  </div>
                )}
                {category === "ได้รับคืน" && (
                  <div className="flex items-center gap-2 p-2.5 bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/50 rounded-xl text-xs leading-relaxed">
                    <span className="shrink-0">💡</span>
                    <span>รายการนี้จะไม่ถูกคิดเป็นรายได้ในงบประมาณ แต่จะเพิ่มเงินในบัญชีและตัดยอดใน <b>&quot;เงินรอรับคืน&quot;</b></span>
                  </div>
                )}
              </div>
            )}

            {/* Contextual Debt Link */}
            {type === "expense" && EXPENSE_CATEGORY_GROUPS["เงินผ่อนหนี้"].includes(category) && debts.length > 0 && (
              <div className="space-y-2 p-3 bg-primary/5 border border-primary/20 rounded-xl">
                <Label className="text-xs text-primary font-semibold">ผูกกับหนี้สินก้อนไหน?</Label>
                <Select value={debtId} onValueChange={v => { setInterest(""); setDebtId(v); }}>
                  <SelectTrigger className="bg-background rounded-xl">
                    <SelectValue placeholder="เลือกหนี้สิน (ไม่บังคับ)" />
                  </SelectTrigger>
                  <SelectContent className="max-h-75">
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
                {debtId && debtId !== "none" && (
                  <label className="block text-xs text-muted-foreground space-y-1">
                    <span>ดอกเบี้ยที่รวมในยอดนี้ (ไม่บังคับ)</span>
                    <Input
                      type="number"
                      min="0"
                      max={amount || undefined}
                      step="0.01"
                      value={interest}
                      onChange={e => setInterest(e.target.value)}
                      placeholder="ไม่ทราบให้เว้นว่าง"
                      className="bg-background rounded-xl"
                    />
                  </label>
                )}
              </div>
            )}

            {/* Contextual Savings Goal Link */}
            {type === "expense" && category === "เงินออม" && goals.length > 0 && (
              <div className="space-y-2 p-3 bg-emerald-500/5 border border-emerald-500/20 rounded-xl">
                <Label className="text-xs text-emerald-600 dark:text-emerald-500 font-semibold">ผูกกับเป้าหมายออมเงิน?</Label>
                <Select value={goalId} onValueChange={setGoalId}>
                  <SelectTrigger className="bg-background rounded-xl">
                    <SelectValue placeholder="เลือกเป้าหมาย (ไม่บังคับ)" />
                  </SelectTrigger>
                  <SelectContent className="max-h-75">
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

            {/* Date & Time */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="tx-date" className="text-xs font-medium text-muted-foreground">วันที่และเวลา</Label>
                <button
                  type="button"
                  onClick={() => setDate(format(new Date(), "yyyy-MM-dd'T'HH:mm"))}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  <Clock className="w-3 h-3" />
                  ตอนนี้
                </button>
              </div>
              <div className="flex items-center gap-2">
                <Popover open={dateOpen} onOpenChange={setDateOpen} modal>
                  <PopoverTrigger asChild>
                    <Button
                      id="tx-date"
                      type="button"
                      variant="outline"
                      className="flex-1 h-10 justify-start gap-2 rounded-xl font-normal tabular-nums"
                    >
                      <CalendarIcon className="w-4 h-4 text-muted-foreground shrink-0" />
                      <span className={selectedDate ? "text-foreground" : "text-muted-foreground"}>
                        {selectedDate ? formatThaiDate(selectedDate) : "เลือกวันที่"}
                      </span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto max-w-[calc(100vw-24px)] p-0" align="start" side="bottom" collisionPadding={12}>
                    <Calendar
                      mode="single"
                      locale={th}
                      selected={selectedDate}
                      defaultMonth={selectedDate}
                      formatters={{ formatCaption: formatThaiCaption }}
                      onSelect={(d) => {
                        if (!d) return;
                        setDate(`${format(d, "yyyy-MM-dd")}T${timePart}`);
                        setDateOpen(false);
                      }}
                    />
                  </PopoverContent>
                </Popover>
                <Input
                  type="time"
                  aria-label="เวลา"
                  value={timePart}
                  onChange={(e) => {
                    const dPart = date.split("T")[0] || format(new Date(), "yyyy-MM-dd");
                    setDate(`${dPart}T${e.target.value || "00:00"}`);
                  }}
                  required
                  className="w-28 shrink-0 h-10 rounded-xl tabular-nums"
                />
              </div>
            </div>

            {/* Contextual Lending Due Date */}
            {type === "expense" && category === "ให้ยืม" && (
              <div className="space-y-2 p-3 bg-secondary/50 border border-primary/20 rounded-xl">
                <div className="flex items-center justify-between">
                  <Label className="text-xs text-primary font-semibold flex items-center gap-1.5">
                    <BellRing className="w-3.5 h-3.5" /> วันนัดคืน (ไม่บังคับ)
                  </Label>
                  {repayDueDate && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setRepayDueDate("")} className="h-6 px-2 text-xs text-muted-foreground">
                      ล้าง
                    </Button>
                  )}
                </div>
                <Popover open={repayDateOpen} onOpenChange={setRepayDateOpen} modal>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full h-10 justify-start gap-2 rounded-xl bg-background font-normal tabular-nums"
                    >
                      <CalendarIcon className="w-4 h-4 text-muted-foreground shrink-0" />
                      <span className={repayDateObj ? "text-foreground" : "text-muted-foreground"}>
                        {repayDateObj ? formatThaiDate(repayDateObj) : "เลือกวันนัดคืน"}
                      </span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto max-w-[calc(100vw-24px)] p-0" align="start" side="bottom" collisionPadding={12}>
                    <Calendar
                      mode="single"
                      locale={th}
                      selected={repayDateObj}
                      defaultMonth={repayDateObj || minRepayDate}
                      disabled={(d) => (minRepayDate ? d < minRepayDate : false)}
                      formatters={{ formatCaption: formatThaiCaption }}
                      onSelect={(d) => {
                        setRepayDueDate(d ? format(d, "yyyy-MM-dd") : "");
                        setRepayDateOpen(false);
                      }}
                    />
                  </PopoverContent>
                </Popover>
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
                      className="h-7 px-2.5 rounded-full text-xs"
                    >
                      +{label}
                    </Button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  ระบบจะแจ้งเตือนที่กระดิ่งและหน้าหลักเมื่อใกล้/ถึงกำหนด ถ้าไม่ตั้งจะเตือนตามจำนวนวันที่ตั้งไว้
                </p>
              </div>
            )}

            {/* Repayment Source / Note */}
            {type === "income" && category === "ได้รับคืน" && outstandingLends.length > 0 ? (
              <div className="space-y-2 p-3 bg-secondary/50 border border-primary/20 rounded-xl">
                <Label className="text-xs text-primary font-semibold">ได้รับคืนจากใคร?</Label>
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
                  <SelectTrigger className="bg-background rounded-xl">
                    <SelectValue placeholder="เลือกรายการที่ให้ยืม" />
                  </SelectTrigger>
                  <SelectContent className="max-h-75">
                    {outstandingLends.map(lend => (
                      <SelectItem key={lend.note} value={lend.note}>
                        {lend.note} (ค้าง ฿{lend.balance.toLocaleString()})
                      </SelectItem>
                    ))}
                    <SelectItem value="new">อื่น ๆ (พิมพ์เอง)</SelectItem>
                  </SelectContent>
                </Select>

                {!outstandingLends.some(l => l.note === note) && (
                  <Input
                    className="mt-2 bg-background rounded-xl"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="พิมพ์ชื่อหรือรายละเอียด..."
                  />
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="tx-note" className="text-xs font-medium text-muted-foreground">บันทึกช่วยจำ (ไม่บังคับ)</Label>
                <Input
                  id="tx-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="เพิ่มรายละเอียด..."
                  className="h-10 rounded-xl"
                />
              </div>
            )}

            {/* Collapsible Tags */}
            <div className="rounded-xl border border-border/70 bg-muted/20 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowTags((prev) => !prev)}
                className="w-full flex items-center justify-between px-3 py-2.5 text-sm hover:bg-muted/40 transition-colors"
              >
                <span className="flex items-center gap-1.5 font-medium text-foreground">
                  <Hash className="w-3.5 h-3.5 text-muted-foreground" />
                  แท็ก
                  <span className="text-xs font-normal text-muted-foreground">(ไม่บังคับ)</span>
                  {tags.length > 0 && (
                    <span className="ml-1 text-xs px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-semibold tabular-nums">
                      {tags.length}
                    </span>
                  )}
                </span>
                {showTags ? (
                  <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                )}
              </button>

              {showTags && (
                <div className="px-3 pb-3 pt-1 space-y-2 border-t border-border/50 bg-background/60">
                  <div className="flex gap-1.5">
                    <Input
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === ",") {
                          e.preventDefault();
                          addTagFromInput();
                        }
                      }}
                      placeholder="เช่น ทริปญี่ปุ่น, เบิกบริษัท"
                      className="h-9 rounded-lg"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0 h-9 px-3 rounded-lg"
                      onClick={addTagFromInput}
                    >
                      เพิ่ม
                    </Button>
                  </div>
                  {tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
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
                  {availableQuickTags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-muted-foreground">ใช้บ่อย:</span>
                      {availableQuickTags.map((tg) => (
                        <button
                          key={tg}
                          type="button"
                          onClick={() => setTags((prev) => [...prev, tg])}
                          className="text-xs px-2 py-0.5 rounded-md border border-border bg-muted/30 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                        >
                          +#{tg}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 border-t bg-background/95 backdrop-blur px-4 sm:px-5 py-3 flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="rounded-xl h-11 px-4"
            >
              ยกเลิก
            </Button>
            <Button
              type="submit"
              disabled={submitDisabled}
              className="flex-1 rounded-xl h-11 font-semibold"
            >
              {loading ? "กำลังบันทึก..." : existingTransaction ? "บันทึกการแก้ไข" : "บันทึกรายการ"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
