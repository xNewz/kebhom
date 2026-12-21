"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { EXPENSE_CATEGORY_GROUPS } from "@/types";
import { db } from "@/lib/firebase";
import { doc, setDoc } from "firebase/firestore";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Target, Layers } from "lucide-react";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: number;
  currentPayday?: number;
  currentCategoryBudgets?: Record<string, number>;
}

export const BudgetModal: React.FC<Props> = ({
  isOpen,
  onClose,
  currentBudget,
  currentPayday,
  currentCategoryBudgets,
}) => {
  const { user } = useAuth();
  const [tab, setTab] = useState<"overall" | "categories">("overall");
  const [amount, setAmount] = useState("");
  const [payday, setPayday] = useState("1");
  const [categoryInputs, setCategoryInputs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setAmount(currentBudget > 0 ? currentBudget.toString() : "");
      setPayday(currentPayday ? currentPayday.toString() : "1");
      const nextInputs: Record<string, string> = {};
      if (currentCategoryBudgets) {
        Object.entries(currentCategoryBudgets).forEach(([cat, val]) => {
          if (val > 0) nextInputs[cat] = val.toString();
        });
      }
      setCategoryInputs(nextInputs);
    }
  }, [isOpen, currentBudget, currentPayday, currentCategoryBudgets]);

  const totalCategoryBudget = useMemo(
    () =>
      Object.values(categoryInputs).reduce((sum, raw) => {
        const val = parseFloat(raw) || 0;
        return sum + (val > 0 ? val : 0);
      }, 0),
    [categoryInputs]
  );

  const activeCategoryCount = useMemo(
    () => Object.values(categoryInputs).filter((raw) => (parseFloat(raw) || 0) > 0).length,
    [categoryInputs]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setLoading(true);
    try {
      const budgetValue = Math.max(0, parseFloat(amount) || 0);
      const paydayValue = Math.min(31, Math.max(1, parseInt(payday, 10) || 1));

      const cleanCategoryBudgets: Record<string, number> = {};
      Object.entries(categoryInputs).forEach(([cat, raw]) => {
        const val = Math.round(((parseFloat(raw) || 0) + Number.EPSILON) * 100) / 100;
        if (val > 0) cleanCategoryBudgets[cat] = val;
      });

      await setDoc(
        doc(db, "settings", user.uid),
        {
          monthlyBudget: budgetValue,
          paydayDate: paydayValue,
          categoryBudgets: cleanCategoryBudgets,
          updatedAt: Date.now(),
        },
        { merge: true }
      );

      toast.success("บันทึกงบประมาณสำเร็จ");
      onClose();
    } catch (error) {
      console.error("Error saving budget: ", error);
      toast.error("ไม่สามารถบันทึกงบประมาณได้");
    } finally {
      setLoading(false);
    }
  };

  const numOverallBudget = parseFloat(amount) || 0;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[95vw] sm:max-w-[480px] max-h-[88vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-4 sm:p-5 pb-3 border-b shrink-0">
          <DialogTitle className="text-base font-semibold">ตั้งค่างบประมาณและรอบบิล</DialogTitle>
          <DialogDescription className="text-xs">
            กำหนดงบรวมรายเดือน วันเงินเดือนออก และเพดานงบแยกตามหมวดหมู่
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="px-4 sm:px-5 pt-3 shrink-0">
            <Tabs value={tab} onValueChange={(v) => setTab(v as "overall" | "categories")}>
              <TabsList className="grid w-full grid-cols-2 h-9">
                <TabsTrigger value="overall" className="text-xs gap-1.5">
                  <Target className="w-3.5 h-3.5" />
                  งบรวม & รอบบิล
                </TabsTrigger>
                <TabsTrigger value="categories" className="text-xs gap-1.5">
                  <Layers className="w-3.5 h-3.5" />
                  งบแยกหมวด ({activeCategoryCount})
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {tab === "overall" ? (
              <>
                <div className="space-y-2">
                  <Label className="text-xs font-medium">งบประมาณรวมต่อเดือน (บาท)</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                      ฿
                    </span>
                    <Input
                      type="number"
                      min="0"
                      placeholder="ตัวอย่าง: 15000"
                      step="0.01"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="pl-8 tabular-nums"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    ใช้ควบคุมรายจ่ายรวมและคำนวณโควตาเฉลี่ยต่อวันในหน้าหลักและวิดเจ็ต
                  </p>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-medium">วันที่เงินเดือนออก / วันเริ่มรอบบิล (1–31)</Label>
                  <Input
                    type="number"
                    min="1"
                    max="31"
                    placeholder="ตัวอย่าง: 25"
                    value={payday}
                    onChange={(e) => setPayday(e.target.value)}
                    required
                    className="tabular-nums"
                  />
                  <p className="text-xs text-muted-foreground">
                    ระบบจะใช้ตัดรอบบิลรายเดือนในหน้าหลักและหน้าวิเคราะห์การเงินอัตโนมัติ
                  </p>
                </div>
              </>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-xs">
                  <span className="text-muted-foreground">ยอดงบแยกหมวดรวม</span>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="font-semibold text-foreground">
                      ฿{Math.round(totalCategoryBudget).toLocaleString("th-TH")}
                    </span>
                    {numOverallBudget > 0 && (
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${
                          totalCategoryBudget > numOverallBudget
                            ? "text-amber-600 border-amber-500/30 bg-amber-500/10"
                            : "text-muted-foreground"
                        }`}
                      >
                        / ฿{Math.round(numOverallBudget).toLocaleString("th-TH")}
                      </Badge>
                    )}
                  </div>
                </div>

                {Object.entries(EXPENSE_CATEGORY_GROUPS).map(([group, cats]) => {
                  const visibleCats = cats.filter((c) => c !== "ให้ยืม");
                  if (visibleCats.length === 0) return null;
                  return (
                    <div key={group} className="space-y-2">
                      <p className="text-[11px] font-semibold text-muted-foreground">{group}</p>
                      <div className="space-y-2">
                        {visibleCats.map((cat) => (
                          <div key={cat} className="flex items-center justify-between gap-3">
                            <Label className="text-xs sm:text-sm font-normal flex-1 truncate">
                              {cat}
                            </Label>
                            <div className="relative w-32 sm:w-36 shrink-0">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">
                                ฿
                              </span>
                              <Input
                                type="number"
                                min="0"
                                step="100"
                                placeholder="ไม่จำกัด"
                                value={categoryInputs[cat] || ""}
                                onChange={(e) =>
                                  setCategoryInputs((prev) => ({
                                    ...prev,
                                    [cat]: e.target.value,
                                  }))
                                }
                                className="h-8 pl-6 text-xs sm:text-sm text-right tabular-nums"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="p-4 sm:p-5 pt-3 border-t flex justify-end gap-2 shrink-0 bg-muted/10">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              ยกเลิก
            </Button>
            <Button type="submit" size="sm" disabled={loading}>
              {loading ? "กำลังบันทึก..." : "บันทึกการตั้งค่า"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
