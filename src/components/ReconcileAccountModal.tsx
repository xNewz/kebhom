"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { addDoc, collection, doc, updateDoc } from "firebase/firestore";
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Scale } from "lucide-react";
import { toast } from "sonner";

import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import {
  type Account,
  EXPENSE_CATEGORY_GROUPS,
  EXTENDED_BANK_LISTS,
  INCOME_CATEGORIES,
} from "@/types";
import { calculateReconciliation } from "@/lib/reconcile";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface ReconcileAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  account?: Account;
  appBalance: number;
}

const fmtMoney = (n: number) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function ReconcileAccountModal({
  isOpen,
  onClose,
  account,
  appBalance,
}: ReconcileAccountModalProps) {
  const { user } = useAuth();
  const [actualInput, setActualInput] = useState("");
  const [date, setDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [category, setCategory] = useState("อื่นๆ");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const submitLock = useRef(false);

  useEffect(() => {
    if (!isOpen || !account) return;
    const rounded = Math.round((Number(appBalance || 0) + Number.EPSILON) * 100) / 100;
    setActualInput(rounded.toFixed(2));
    setDate(format(new Date(), "yyyy-MM-dd"));
    setCategory("อื่นๆ");
    setNote("");
  }, [isOpen, account, appBalance]);

  const parsedActual = actualInput.trim() === "" ? null : Number(actualInput);
  const isValidActual = parsedActual !== null && Number.isFinite(parsedActual);

  const result = useMemo(() => {
    if (!isValidActual || parsedActual === null) return null;
    return calculateReconciliation(appBalance, parsedActual);
  }, [appBalance, isValidActual, parsedActual]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !account || !result || submitLock.current) return;

    submitLock.current = true;
    setSaving(true);
    try {
      const now = Date.now();
      const txDate = `${date}T${format(new Date(), "HH:mm")}`;

      if (!result.isMatched && result.adjustmentType) {
        await addDoc(collection(db, "transactions"), {
          userId: user.uid,
          accountId: account.id,
          toAccountId: null,
          amount: result.adjustmentAmount,
          type: result.adjustmentType,
          category: category || result.defaultCategory,
          date: txDate,
          note: note.trim() || result.defaultNote,
          tags: ["ปรับยอด"],
          createdAt: now,
        });
      }

      await updateDoc(doc(db, "accounts", account.id), {
        lastReconciledAt: now,
        lastReconciledBalance: result.actualBalance,
      });

      if (result.isMatched) {
        toast.success(`ยอดบัญชี "${account.name}" ตรงกับธนาคารแล้ว`);
      } else {
        const label = result.adjustmentType === "income" ? "รายรับปรับยอด" : "รายจ่ายปรับยอด";
        toast.success(
          `บันทึก${label} ฿${fmtMoney(result.adjustmentAmount)} ให้ "${account.name}" เรียบร้อยแล้ว`
        );
      }
      onClose();
    } catch (error) {
      console.error("Error reconciling account:", error);
      toast.error("ไม่สามารถปรับยอดบัญชีได้");
    } finally {
      submitLock.current = false;
      setSaving(false);
    }
  };

  if (!account) return null;

  const bank = account.bankSymbol ? EXTENDED_BANK_LISTS[account.bankSymbol] : null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-primary" />
            เช็กยอดบัญชีจริง
          </DialogTitle>
          <DialogDescription>
            เทียบยอดในแอปกับยอดจริงในธนาคาร แล้วลงรายการปรับยอด ณ วันที่ตรวจ โดยไม่กระทบงบเดือนก่อนๆ
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4 pt-1">
          {/* Account Summary */}
          <div className="flex items-center justify-between gap-3 rounded-xl border bg-muted/30 px-3.5 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {bank ? (
                <img src={bank.icon} alt={bank.name} className="w-6 h-6 rounded-md shrink-0" />
              ) : (
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0"
                  style={{ backgroundColor: account.color }}
                />
              )}
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">{account.name}</div>
                <div className="text-xs text-muted-foreground">ยอดที่คำนวณใน Kebhom</div>
              </div>
            </div>
            <div className="text-base font-bold tabular-nums shrink-0">
              ฿{fmtMoney(appBalance)}
            </div>
          </div>

          {/* Real Bank Balance Input */}
          <div className="space-y-1.5">
            <Label htmlFor="reconcile-actual" className="text-xs font-medium text-muted-foreground">
              ยอดเงินจริงในแอปธนาคาร (บาท)
            </Label>
            <Input
              id="reconcile-actual"
              type="number"
              inputMode="decimal"
              step="0.01"
              value={actualInput}
              onChange={(e) => setActualInput(e.target.value)}
              placeholder="0.00"
              required
              className="h-11 text-lg font-semibold tabular-nums"
            />
          </div>

          {/* Diff Status Banner */}
          {result && (
            <div
              className={`rounded-xl border px-3.5 py-3 flex items-center justify-between gap-2 ${
                result.isMatched
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : result.adjustmentType === "income"
                    ? "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                    : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-medium min-w-0">
                {result.isMatched ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>ยอดตรงกันเป๊ะ! ไม่ต้องปรับยอด</span>
                  </>
                ) : result.adjustmentType === "income" ? (
                  <>
                    <ArrowDownLeft className="w-4 h-4 shrink-0" />
                    <span>เงินจริงเกินมา (ลงเป็นรายรับ)</span>
                  </>
                ) : (
                  <>
                    <ArrowUpRight className="w-4 h-4 shrink-0" />
                    <span>เงินจริงขาดไป (ลงเป็นรายจ่าย)</span>
                  </>
                )}
              </div>
              <span className="font-bold tabular-nums shrink-0 text-sm">
                {result.isMatched
                  ? "฿0.00"
                  : `${result.diff > 0 ? "+" : "-"}฿${fmtMoney(result.adjustmentAmount)}`}
              </span>
            </div>
          )}

          {/* Adjustment Details (only when diff != 0) */}
          {result && !result.isMatched && (
            <div className="space-y-3 rounded-xl border p-3.5 bg-muted/15">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">หมวดรายการปรับยอด</Label>
                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger className="w-full h-9 text-sm">
                      <SelectValue placeholder="เลือกหมวดหมู่" />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      {result.adjustmentType === "income"
                        ? INCOME_CATEGORIES.filter((c) => c !== "ได้รับคืน").map((cat) => (
                            <SelectItem key={cat} value={cat}>
                              {cat}
                            </SelectItem>
                          ))
                        : Object.entries(EXPENSE_CATEGORY_GROUPS).map(([group, cats]) => {
                            const filtered = cats.filter((c) => c !== "ให้ยืม");
                            if (filtered.length === 0) return null;
                            return (
                              <SelectGroup key={group}>
                                <SelectLabel className="text-xs text-muted-foreground bg-muted/30">
                                  {group}
                                </SelectLabel>
                                {filtered.map((cat) => (
                                  <SelectItem key={cat} value={cat}>
                                    {cat}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            );
                          })}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">วันที่ปรับยอด</Label>
                  <DatePicker value={date} onChange={(v) => v && setDate(v)} />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reconcile-note" className="text-xs text-muted-foreground">
                  บันทึกช่วยจำ (ไม่บังคับ)
                </Label>
                <Input
                  id="reconcile-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={result.defaultNote}
                  className="h-9 text-sm"
                />
              </div>
              <p className="text-[11px] text-muted-foreground">
                ระบบจะติดแท็ก <span className="font-medium text-foreground">#ปรับยอด</span> ให้อัตโนมัติเพื่อตรวจสอบย้อนหลังได้ง่าย
              </p>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={onClose}>
              ยกเลิก
            </Button>
            <Button type="submit" disabled={saving || !result}>
              {saving
                ? "กำลังบันทึก..."
                : result?.isMatched
                  ? "ยืนยันว่ายอดตรงกัน"
                  : "ปรับยอดส่วนต่าง"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
