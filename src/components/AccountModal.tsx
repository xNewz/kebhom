import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { type Account, EXTENDED_BANK_LISTS } from "@/types";
import { db } from "@/lib/firebase";
import { collection, addDoc, doc, updateDoc } from "firebase/firestore";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Scale } from "lucide-react";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  existingAccount?: Account;
  currentBalance?: number;
  onDelete?: (id: string) => void;
  onReconcile?: (acc: Account) => void;
}

const ACCOUNT_COLORS = [
  "#3b82f6", // blue-500
  "#10b981", // emerald-500
  "#f59e0b", // amber-500
  "#ef4444", // red-500
  "#8b5cf6", // violet-500
  "#ec4899", // pink-500
  "#64748b", // slate-500
];

export const AccountModal: React.FC<Props> = ({ isOpen, onClose, existingAccount, currentBalance, onDelete, onReconcile }) => {
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [balanceInput, setBalanceInput] = useState("0");
  const [color, setColor] = useState(ACCOUNT_COLORS[0]);
  const [bankSymbol, setBankSymbol] = useState("none");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (existingAccount) {
      setName(existingAccount.name);
      const rawBal = currentBalance !== undefined ? currentBalance : existingAccount.initialBalance;
      const roundedBal = Math.round((Number(rawBal || 0) + Number.EPSILON) * 100) / 100;
      setBalanceInput(roundedBal.toFixed(2));
      setColor(existingAccount.color);
      setBankSymbol(existingAccount.bankSymbol || "none");
    } else {
      setName("");
      setBalanceInput("0");
      setColor(ACCOUNT_COLORS[0]);
      setBankSymbol("none");
    }
  }, [existingAccount, currentBalance, isOpen]);

  const handleBankChange = (val: string) => {
    setBankSymbol(val);
    if (val !== "none" && EXTENDED_BANK_LISTS[val]) {
      const bank = EXTENDED_BANK_LISTS[val];
      if (!name || name === "") {
        setName(bank.name);
      }
      setColor(bank.color);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name) return;
    
    setLoading(true);
    try {
      let finalInitialBalance = parseFloat(balanceInput) || 0;
      
      if (existingAccount && currentBalance !== undefined) {
        const roundedCurrent = Math.round((Number(currentBalance || 0) + Number.EPSILON) * 100) / 100;
        const difference = finalInitialBalance - roundedCurrent;
        finalInitialBalance = existingAccount.initialBalance + difference;
      }
      finalInitialBalance = Math.round((finalInitialBalance + Number.EPSILON) * 100) / 100;

      const data = {
        userId: user.uid,
        name,
        bankSymbol: bankSymbol === "none" ? null : bankSymbol,
        initialBalance: finalInitialBalance,
        color,
      };

      if (existingAccount) {
        await updateDoc(doc(db, "accounts", existingAccount.id), data);
        toast.success("อัปเดตบัญชีสำเร็จ");
      } else {
        await addDoc(collection(db, "accounts"), {
          ...data,
          createdAt: Date.now(),
        });
        toast.success("สร้างบัญชีสำเร็จ");
      }
      onClose();
    } catch (error) {
      console.error("Error saving account: ", error);
      toast.error("ไม่สามารถบันทึกบัญชีได้");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{existingAccount ? "แก้ไขบัญชี" : "เพิ่มบัญชีใหม่"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-4">
          <div className="space-y-2">
            <Label htmlFor="bank">ไอคอนธนาคาร (ไม่บังคับ)</Label>
            <Select value={bankSymbol} onValueChange={handleBankChange}>
              <SelectTrigger id="bank">
                <SelectValue placeholder="ไม่มี (กำหนดเอง)" />
              </SelectTrigger>
              <SelectContent className="max-h-[300px]">
                <SelectItem value="none">ไม่มี (กำหนดเอง)</SelectItem>
                {Object.entries(EXTENDED_BANK_LISTS).map(([symbol, bank]) => (
                  <SelectItem key={symbol} value={symbol}>
                    <div className="flex items-center gap-2">
                      <img src={bank.icon} alt={bank.name} className="w-5 h-5 rounded" />
                      <span>{bank.name}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="name">ชื่อบัญชี</Label>
            <Input
              id="name"
              placeholder="เช่น เงินสด, กสิกร, บัตรเครดิต"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="balanceInput">{existingAccount ? "ยอดเงินคงเหลือปัจจุบัน (แก้ไขเพื่อปรับยอด)" : "ยอดยกมาเริ่มต้น"}</Label>
              {existingAccount && onReconcile && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onReconcile(existingAccount);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0"
                >
                  <Scale className="w-3.5 h-3.5" />
                  เช็กยอดจริง
                </button>
              )}
            </div>
            <Input
              id="balanceInput"
              type="number"
              step="0.01"
              value={balanceInput}
              onChange={(e) => setBalanceInput(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <Label>ป้ายสี</Label>
            <div className="flex gap-2 flex-wrap">
              {ACCOUNT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`w-8 h-8 rounded-full border-2 transition-all ${color === c ? 'border-primary scale-110' : 'border-transparent'}`}
                  style={{ backgroundColor: c }}
                  onClick={() => setColor(c)}
                />
              ))}
            </div>
          </div>

          <div className="pt-4 flex items-center justify-between gap-2">
            <div>
              {existingAccount && onDelete && (
                <Button 
                  type="button" 
                  variant="destructive" 
                  onClick={() => {
                    onDelete(existingAccount.id);
                    onClose();
                  }}
                >
                  ลบบัญชี
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                ยกเลิก
              </Button>
              <Button type="submit" disabled={loading || !name}>
                {loading ? "กำลังบันทึก..." : "บันทึกบัญชี"}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
