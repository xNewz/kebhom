import { HelpTip } from "@/components/HelpTip";
import { interestValue } from "@/lib/payoff";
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
import { type Debt, EXTENDED_BANK_LISTS } from "@/types";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  debt?: Debt;
  next?: {date:string;due:number};
}

export const DebtPaymentModal: React.FC<Props> = ({ isOpen, onClose, debt, next }) => {
  const { user } = useAuth();
  const { accounts } = useFinanceData();
  const [accountId, setAccountId] = useState("");
  const [interest,setInterest]=useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (accounts.length > 0 && !accountId) {
      setAccountId(accounts[0].id);
    }
  }, [accounts, accountId]);

  useEffect(() => {
    if (isOpen) {
      setInterest("");
      setAmount(next?.due.toFixed(2) ?? "");
      setDate(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
      setNote("");
    }
  }, [isOpen, next?.due]);

  const saving = React.useRef(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !debt || !amount || !date) return;

    if (accounts.length > 0 && !accountId) {
      toast.error("กรุณาเลือกบัญชี");
      return;
    }

    if (saving.current) return;
    const checkedAmount = positiveAmount(amount);
    if (debt.installments?.length && (!next || checkedAmount !== next.due)) {
      toast.error("กรุณาตรวจสอบยอดงวดล่าสุด");
      return;
    }
    if (checkedAmount === null) {
      toast.error("กรอกยอดเงินมากกว่า 0 และมีทศนิยมไม่เกิน 2 ตำแหน่ง");
      return;
    }
    const debtInterest=interestValue(interest,checkedAmount);
    if(debtInterest===undefined) return toast.error("ดอกเบี้ยต้องอยู่ระหว่าง 0 กับยอดชำระ");
    saving.current = true;
    setLoading(true);
    try {
      const data = {
        userId: user.uid,
        accountId: accountId || null,
        toAccountId: null,
        amount: checkedAmount,
        type: "expense",
        category: "สินเชื่อ/ผ่อนชำระ", // default category for debt payment
        date,
        note: note || `ชำระหนี้: ${debt.name}`,
        debtId: debt.id,
        debtInterest,
      };

      await addDoc(collection(db, "transactions"), {
        ...data,
        createdAt: Date.now(),
      });
      toast.success(`บันทึกการชำระหนี้ ${debt.name} สำเร็จ`);
      onClose();
    } catch (error) {
      console.error("Error saving payment: ", error);
      toast.error("ไม่สามารถบันทึกการชำระหนี้ได้");
    } finally {
      saving.current = false;
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>ชำระหนี้: {debt?.name}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-4">
          <div className="space-y-2">
            {next && <p className="text-sm">ชำระเต็มยอดที่เหลือของงวด {next.date}</p>}
            <div className="flex items-center gap-1.5"><Label>จำนวนเงินที่จ่าย (บาท)</Label><HelpTip title="จำนวนเงินที่จ่าย (บาท)" content="กรอกยอดที่จ่ายจริงรวมดอกเบี้ย หากเป็นหนี้รายงวด ระบบกำหนดยอดที่เหลือของงวดเก่าที่สุดให้" /></div>
            <Input
              type="number"
              placeholder="0.00"
              step="0.01"
              min="0.01"
              readOnly={!!debt?.installments?.length}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>

          <div className="text-sm space-y-1"><div className="flex items-center gap-1.5"><label htmlFor="plan-interest">ดอกเบี้ยที่รวมในยอดนี้ (ไม่บังคับ)</label><HelpTip title="ดอกเบี้ยที่รวมในยอดนี้ (ไม่บังคับ)" content="ถ้าจ่าย 1,000 บาท รวมดอกเบี้ย 100 บาท หนี้แบบเดิมจะลดเงินต้น 900 บาท ส่วนหนี้รายงวดจะตัดเต็ม 1,000 บาท" /></div><Input id="plan-interest" type="number" step="0.01" min="0" max={amount || undefined} value={interest} onChange={e=>setInterest(e.target.value)} placeholder="ไม่ทราบให้เว้นว่าง"/>
            <span className="text-xs text-muted-foreground">{debt?.installments?.length?"ตัดงวดเต็มยอดตามสัญญา":"หักเฉพาะเงินต้นจากหนี้คงเหลือ หากเว้นว่างจะหักเต็มยอดตามเดิม"}</span>
          </div>
          {accounts.length > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5"><Label>จ่ายจากบัญชี</Label><HelpTip title="จ่ายจากบัญชี" content="เลือกบัญชีที่ใช้จ่ายจริง ระบบจะลงรายจ่ายในบัญชีนี้และผูกกับหนี้ให้ในครั้งเดียว" /></div>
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
            <div className="flex items-center gap-1.5"><Label>วันที่และเวลา</Label><HelpTip title="วันที่และเวลา" content="ใช้วันที่จ่ายเงินจริงเพื่อให้ยอดอยู่ในรอบเงินเดือนและรายงานที่ถูกต้อง" /></div>
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <DatePicker
                  value={date.split("T")[0] || ""}
                  onChange={(dPart) => {
                    if (!dPart) return;
                    const tPart = date.split("T")[1]?.slice(0, 5) || "00:00";
                    setDate(`${dPart}T${tPart}`);
                  }}
                />
              </div>
              <Input
                type="time"
                aria-label="เวลา"
                value={date.split("T")[1]?.slice(0, 5) || "00:00"}
                onChange={(e) => {
                  const dPart = date.split("T")[0] || format(new Date(), "yyyy-MM-dd");
                  setDate(`${dPart}T${e.target.value || "00:00"}`);
                }}
                required
                className="w-28 shrink-0 h-10 tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5"><Label>บันทึกช่วยจำ (ไม่บังคับ)</Label><HelpTip title="บันทึกช่วยจำ (ไม่บังคับ)" content="ใส่เลขงวดหรือรายละเอียดที่ต้องการค้นหาในประวัติธุรกรรมภายหลัง" /></div>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={`ชำระหนี้: ${debt?.name}`}
            />
          </div>

          <div className="pt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              ยกเลิก
            </Button>
            <Button type="submit" disabled={loading || !amount}>
              {loading ? "กำลังบันทึก..." : "บันทึกชำระหนี้"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
