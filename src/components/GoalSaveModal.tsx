import { positiveAmount } from "@/lib/money";
import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { db } from "@/lib/firebase";
import { collection, addDoc } from "firebase/firestore";
import { useAuth } from "@/contexts/AuthContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { format } from "date-fns";
import { toast } from "sonner";
import { type Goal, EXTENDED_BANK_LISTS } from "@/types";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  goal?: Goal;
}

export const GoalSaveModal: React.FC<Props> = ({ isOpen, onClose, goal }) => {
  const { user } = useAuth();
  const { accounts } = useFinanceData();
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (accounts.length > 0 && !accountId) {
      setAccountId(accounts[0].id);
    }
  }, [accounts, accountId]);

  useEffect(() => {
    if (isOpen) {
      setAmount("");
      setDate(format(new Date(), "yyyy-MM-dd"));
      setNote("");
    }
  }, [isOpen]);

  const saving = React.useRef(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !goal || !amount || !date) return;

    if (accounts.length > 0 && !accountId) {
      toast.error("กรุณาเลือกบัญชี");
      return;
    }

    if (saving.current) return;
    const checkedAmount = positiveAmount(amount);
    if (checkedAmount === null) {
      toast.error("กรอกยอดเงินมากกว่า 0 และมีทศนิยมไม่เกิน 2 ตำแหน่ง");
      return;
    }
    saving.current = true;
    setLoading(true);
    try {
      const data = {
        userId: user.uid,
        accountId: accountId || null,
        toAccountId: null,
        amount: checkedAmount,
        type: "expense",
        category: "เงินออม", // Default saving category
        date,
        note: note || `ออมเงินเป้าหมาย: ${goal.name}`,
        goalId: goal.id,
      };

      await addDoc(collection(db, "transactions"), {
        ...data,
        createdAt: Date.now(),
      });
      toast.success(`บันทึกเงินออม ${goal.name} สำเร็จ`);
      onClose();
    } catch (error) {
      console.error("Error saving to goal: ", error);
      toast.error("ไม่สามารถบันทึกเงินออมได้");
    } finally {
      saving.current = false;
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>ออมเงิน: {goal?.name}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-4">
          <div className="space-y-2">
            <Label>จำนวนเงินที่ออม (บาท)</Label>
            <Input
              type="number"
              placeholder="0.00"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>

          {accounts.length > 0 ? (
            <div className="space-y-2">
              <Label>หักจากบัญชี</Label>
              <Select value={accountId} onValueChange={setAccountId} required>
                <SelectTrigger>
                  <SelectValue placeholder="เลือกบัญชี" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((acc) => (
                    <SelectItem key={acc.id} value={acc.id}>
                      <div className="flex items-center gap-2">
                        {acc.bankSymbol && EXTENDED_BANK_LISTS[acc.bankSymbol] ? (
                          <img src={EXTENDED_BANK_LISTS[acc.bankSymbol].icon} alt={EXTENDED_BANK_LISTS[acc.bankSymbol].name} className="w-4 h-4 rounded-sm" />
                        ) : (
                          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: acc.color }} />
                        )}
                        <span className="truncate max-w-[150px]">{acc.name}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="text-sm text-amber-600 p-2 bg-amber-50 rounded border border-amber-200">
              คุณยังไม่ได้สร้างบัญชี รายการนี้จะไม่ถูกผูกกับบัญชีใดๆ
            </div>
          )}

          <div className="space-y-2">
            <Label>วันที่</Label>
            <DatePicker
              value={date}
              onChange={(v) => {
                if (v) setDate(v);
              }}
            />
          </div>

          <div className="space-y-2">
            <Label>บันทึกช่วยจำ (ไม่บังคับ)</Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={`ออมเงิน: ${goal?.name}`}
            />
          </div>

          <div className="pt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              ยกเลิก
            </Button>
            <Button type="submit" disabled={loading || !amount}>
              {loading ? "กำลังบันทึก..." : "ออมเงิน"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
