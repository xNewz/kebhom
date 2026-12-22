"use client";

import { positiveAmount } from "@/lib/money";
import React, { useState } from "react";
import { db } from "@/lib/firebase";
import { addDoc, collection, deleteDoc, doc, setDoc } from "firebase/firestore";
import { useAuth } from "@/contexts/AuthContext";
import type { Account, QuickTemplate } from "@/types";
import { EXPENSE_CATEGORY_GROUPS, INCOME_CATEGORIES, EXTENDED_BANK_LISTS } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { format } from "date-fns";
import { toast } from "sonner";
import { triggerInstantBudgetAlert } from "@/lib/triggerInstantAlert";
import { Zap, Plus, Trash2, Settings2, Check } from "lucide-react";

interface QuickTemplatesBarProps {
  templates: QuickTemplate[];
  accounts: Account[];
  hideBalance?: boolean;
}

export function QuickTemplatesBar({
  templates,
  accounts,
  hideBalance = false,
}: QuickTemplatesBarProps) {
  const { user } = useAuth();
  const [loggingId, setLoggingId] = useState<string | null>(null);
  const [isManageOpen, setIsManageOpen] = useState(false);

  // Add form state
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<"expense" | "income">("expense");
  const [category, setCategory] = useState("อาหาร");
  const [accountId, setAccountId] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setName("");
    setAmount("");
    setType("expense");
    setCategory("อาหาร");
    setAccountId(accounts[0]?.id || "");
    setTagInput("");
  };

  const openManage = () => {
    resetForm();
    setIsManageOpen(true);
  };

  const logging = React.useRef(false);
  const handleQuickLog = async (tpl: QuickTemplate) => {
    if (!user || loggingId || logging.current) return;
    const checkedAmount = positiveAmount(tpl.amount);
    if (checkedAmount === null) return void toast.error("ยอดเงินไม่ถูกต้อง");
    logging.current = true;
    setLoggingId(tpl.id);
    try {
      const targetAccountId =
        tpl.accountId && accounts.some((a) => a.id === tpl.accountId)
          ? tpl.accountId
          : accounts[0]?.id || null;

      const docRef = await addDoc(collection(db, "transactions"), {
        userId: user.uid,
        accountId: targetAccountId,
        toAccountId: null,
        amount: checkedAmount,
        type: tpl.type,
        category: tpl.category,
        date: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
        note: tpl.note || tpl.name,
        tags: tpl.tags && tpl.tags.length > 0 ? tpl.tags : [],
        createdAt: Date.now(),
      });

      void triggerInstantBudgetAlert(user, tpl.type, tpl.category);
      toast.success(`บันทึก “${tpl.name}” ฿${tpl.amount.toLocaleString("th-TH")} แล้ว`, {
        action: {
          label: "เลิกทำ",
          onClick: async () => {
            try {
              await deleteDoc(doc(db, "transactions", docRef.id));
              toast.success("ยกเลิกรายการแล้ว");
            } catch {
              toast.error("ไม่สามารถยกเลิกรายการได้");
            }
          },
        },
      });
    } catch (error) {
      console.error("Quick log error:", error);
      toast.error("ไม่สามารถบันทึกรายการด่วนได้");
    } finally {
      logging.current = false;
      setLoggingId(null);
    }
  };

  const handleAddTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim() || !amount || !category) return;

    const numAmount = positiveAmount(amount);
    if (numAmount === null) {
      toast.error("กรุณาระบุยอดเงินมากกว่า 0");
      return;
    }

    const parsedTags = tagInput
      .split(/[,\s]+/)
      .map((t) => t.replace(/^#/, "").trim())
      .filter(Boolean);

    const newTpl: QuickTemplate = {
      id: `tpl_${Date.now()}`,
      name: name.trim(),
      amount: numAmount,
      type,
      category,
      ...(accountId ? { accountId } : {}),
      ...(parsedTags.length > 0 ? { tags: Array.from(new Set(parsedTags)) } : {}),
    };

    setSaving(true);
    try {
      const updated = [...templates, newTpl];
      await setDoc(
        doc(db, "settings", user.uid),
        { quickTemplates: updated, updatedAt: Date.now() },
        { merge: true }
      );
      toast.success(`เพิ่มรายการด่วน “${newTpl.name}” แล้ว`);
      resetForm();
    } catch (error) {
      console.error("Save template error:", error);
      toast.error("ไม่สามารถบันทึกรายการด่วนได้");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!user) return;
    try {
      const updated = templates.filter((t) => t.id !== id);
      await setDoc(
        doc(db, "settings", user.uid),
        { quickTemplates: updated, updatedAt: Date.now() },
        { merge: true }
      );
      toast.success("ลบรายการด่วนแล้ว");
    } catch (error) {
      console.error("Delete template error:", error);
      toast.error("ไม่สามารถลบรายการด่วนได้");
    }
  };

  return (
    <>
      <section data-tour="quick-templates" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-500" />
            <h2 className="text-xs sm:text-sm font-semibold tracking-tight text-foreground">
              บันทึกด่วน (1 คลิก)
            </h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={openManage}
            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground gap-1"
          >
            <Settings2 className="w-3.5 h-3.5" />
            {templates.length > 0 ? "จัดการ" : "เพิ่มรายการด่วน"}
          </Button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 scroller">
          {templates.map((tpl) => {
            const isBusy = loggingId === tpl.id;
            const isIncome = tpl.type === "income";
            return (
              <button
                key={tpl.id}
                type="button"
                disabled={!!loggingId}
                onClick={() => handleQuickLog(tpl)}
                className="shrink-0 inline-flex items-center gap-2 rounded-lg border border-border bg-card hover:border-primary/60 hover:bg-accent/40 active:scale-[0.98] transition-all px-3 py-2 text-left disabled:opacity-60"
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isIncome ? "bg-emerald-500" : "bg-rose-500"
                  }`}
                />
                <span className="text-xs sm:text-sm font-medium text-foreground whitespace-nowrap">
                  {tpl.name}
                </span>
                <span
                  className={`text-xs font-semibold tabular-nums whitespace-nowrap ${
                    isIncome
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-muted-foreground"
                  }`}
                >
                  {isBusy
                    ? "กำลังบันทึก..."
                    : hideBalance
                      ? "฿***"
                      : `${isIncome ? "+" : ""}฿${tpl.amount.toLocaleString("th-TH")}`}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={openManage}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border hover:border-primary/60 text-muted-foreground hover:text-foreground transition-colors px-3 py-2 text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{templates.length > 0 ? "เพิ่ม" : "สร้างรายการใช้บ่อย เช่น กาแฟ ฿65"}</span>
          </button>
        </div>
      </section>

      <Dialog open={isManageOpen} onOpenChange={setIsManageOpen}>
        <DialogContent className="w-[95vw] sm:max-w-[480px] max-h-[88vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-4 sm:p-5 pb-3 border-b shrink-0">
            <DialogTitle className="text-base font-semibold flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-500" />
              จัดการรายการด่วน (Quick Templates)
            </DialogTitle>
            <DialogDescription className="text-xs">
              สร้างปุ่มลัดสำหรับรายการที่ใช้บ่อย กดคลิกเดียวบันทึกทันทีพร้อมปุ่มเลิกทำ
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
            {/* Existing templates */}
            {templates.length > 0 && (
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">
                  รายการที่บันทึกไว้ ({templates.length})
                </Label>
                <div className="divide-y divide-border/70 rounded-lg border border-border overflow-hidden">
                  {templates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 bg-card"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              tpl.type === "income" ? "bg-emerald-500" : "bg-rose-500"
                            }`}
                          />
                          <span className="text-sm font-medium truncate">{tpl.name}</span>
                          <Badge variant="secondary" className="text-[10px] font-normal">
                            {tpl.category}
                          </Badge>
                        </div>
                        {tpl.tags && tpl.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1 pl-3.5">
                            {tpl.tags.map((tag) => (
                              <span key={tag} className="text-[10px] text-primary">
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-semibold tabular-nums">
                          ฿{tpl.amount.toLocaleString("th-TH")}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteTemplate(tpl.id)}
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          aria-label={`ลบ ${tpl.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Add new template form */}
            <form onSubmit={handleAddTemplate} className="space-y-3.5 pt-1">
              <div className="text-xs font-semibold text-foreground">เพิ่มรายการด่วนใหม่</div>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={type === "expense" ? "default" : "outline"}
                  className={
                    type === "expense"
                      ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      : ""
                  }
                  onClick={() => {
                    setType("expense");
                    setCategory("อาหาร");
                  }}
                >
                  รายจ่าย
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={type === "income" ? "default" : "outline"}
                  className={
                    type === "income" ? "bg-emerald-600 text-white hover:bg-emerald-700" : ""
                  }
                  onClick={() => {
                    setType("income");
                    setCategory("ฟรีแลนซ์/งานเสริม");
                  }}
                >
                  รายรับ
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">ชื่อปุ่มลัด</Label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="เช่น กาแฟเช้า, ค่ารถไฟฟ้า"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">ยอดเงิน (บาท)</Label>
                  <Input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="65"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">หมวดหมู่</Label>
                  <Select value={category} onValueChange={setCategory} required>
                    <SelectTrigger>
                      <SelectValue placeholder="เลือกหมวดหมู่" />
                    </SelectTrigger>
                    <SelectContent className="max-h-[240px]">
                      {type === "expense"
                        ? Object.entries(EXPENSE_CATEGORY_GROUPS).map(([group, cats]) => (
                            <SelectGroup key={group}>
                              <SelectLabel className="text-xs text-muted-foreground">
                                {group}
                              </SelectLabel>
                              {cats
                                .filter((c) => c !== "ให้ยืม")
                                .map((cat) => (
                                  <SelectItem key={cat} value={cat}>
                                    {cat}
                                  </SelectItem>
                                ))}
                            </SelectGroup>
                          ))
                        : INCOME_CATEGORIES.filter((c) => c !== "ได้รับคืน").map((cat) => (
                            <SelectItem key={cat} value={cat}>
                              {cat}
                            </SelectItem>
                          ))}
                    </SelectContent>
                  </Select>
                </div>

                {accounts.length > 0 && (
                  <div className="space-y-1.5">
                    <Label className="text-xs">บัญชีเริ่มต้น</Label>
                    <Select value={accountId} onValueChange={setAccountId}>
                      <SelectTrigger>
                        <SelectValue placeholder="เลือกบัญชี" />
                      </SelectTrigger>
                      <SelectContent className="max-h-[240px]">
                        {accounts.map((acc) => (
                          <SelectItem key={acc.id} value={acc.id}>
                            <div className="flex items-center gap-2">
                              {acc.bankSymbol && EXTENDED_BANK_LISTS[acc.bankSymbol] ? (
                                <img
                                  src={EXTENDED_BANK_LISTS[acc.bankSymbol].icon}
                                  alt={EXTENDED_BANK_LISTS[acc.bankSymbol].name}
                                  className="w-3.5 h-3.5 rounded-sm"
                                />
                              ) : (
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: acc.color }}
                                />
                              )}
                              <span className="truncate max-w-[120px]">{acc.name}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">แท็กอัตโนมัติ (ไม่บังคับ, คั่นด้วยเว้นวรรคหรือลูกน้ำ)</Label>
                <Input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  placeholder="เช่น กาแฟ ทำงาน"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsManageOpen(false)}>
                  ปิด
                </Button>
                <Button type="submit" size="sm" disabled={saving || !name.trim() || !amount} className="gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  {saving ? "กำลังบันทึก..." : "เพิ่มปุ่มลัด"}
                </Button>
              </div>
            </form>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
