"use client";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { db } from "@/lib/firebase";
import { displayBillDate } from "@/lib/cycle";
import { positiveAmount } from "@/lib/money";
import { payBill } from "@/lib/recurring";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";

export function BillPaymentButton({ id, due }: { id: string; due: string }) {
  const { user } = useAuth();
  const { subscriptions, accounts } = useFinanceData();
  const sub = subscriptions.find((s) => s.id === id);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [amount, setAmount] = useState("");
  const [account, setAccount] = useState("");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Bangkok",
  }).format(new Date());
  if (!sub?.isActive || sub.nextBillingDate !== due) return null;
  const estimate = sub.amount.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (saving.current) return;
        if (value) {
          setAccount(
            accounts.some((a) => a.id === sub.accountId) ? sub.accountId : "",
          );
          setAmount("");
          setNote("");
          setDate(today);
        }
        setOpen(value);
      }}
    >
      <DialogTrigger asChild>
        <Button
          size="sm"
          className="h-8 shrink-0"
          aria-label={"จ่าย " + sub.name + " งวด " + displayBillDate(due)}
        >
          จ่าย
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px] max-h-[90dvh] overflow-auto">
        <DialogHeader>
          <DialogTitle>บันทึกการจ่าย · {sub.name}</DialogTitle>
          <DialogDescription>
            งวด {displayBillDate(due)} · ประมาณ ฿{estimate}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4 text-sm"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!user || saving.current) return;
            if (!navigator.onLine)
              return toast.error("เชื่อมต่ออินเทอร์เน็ตก่อนยืนยันการจ่าย");
            if (!positiveAmount(amount) || !date || date > today || !account)
              return toast.error("ตรวจสอบยอด วันที่ และบัญชีอีกครั้ง");
            saving.current = true;
            setBusy(true);
            try {
              const ok = await payBill(db, user.uid, id, due, {
                amount,
                accountId: account,
                date,
                note,
              });
              if (ok) toast.success("บันทึกการจ่าย " + sub.name + " แล้ว");
              else toast.error("งวดนี้ถูกจ่ายหรือเปลี่ยนไปแล้ว กรุณาตรวจสอบรายการ");
              setOpen(false);
            } catch {
              toast.error("บันทึกไม่สำเร็จ กรุณาตรวจสอบบัญชีและการเชื่อมต่อ");
            } finally {
              saving.current = false;
              setBusy(false);
            }
          }}
        >
          <label className="block">
            ยอดที่จ่ายจริง (บาท)
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </label>
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={() => setAmount(sub.amount.toFixed(2))}
          >
            ใช้ยอดประมาณ ฿{estimate}
          </Button>
          <label className="block">
            จ่ายจากบัญชี
            <select
              className="block w-full h-10 bg-background border rounded-md px-2"
              required
              value={account}
              onChange={(e) => setAccount(e.target.value)}
            >
              <option value="">เลือกบัญชี</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            วันที่จ่ายจริง
            <Input
              type="date"
              max={today}
              value={date}
              required
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label className="block">
            บันทึกเพิ่มเติม (ไม่บังคับ)
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            ยืนยันเพื่อบันทึกรายจ่ายในแอปและปิดบิลนี้หนึ่งงวด ยอดประมาณรอบถัดไปยังเท่าเดิม
            ไม่มีการโอนเงินจริง
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              ยกเลิก
            </Button>
            <Button
              type="submit"
              disabled={
                busy ||
                !positiveAmount(amount) ||
                !account ||
                !date ||
                date > today
              }
            >
              {busy ? "กำลังบันทึก…" : "ยืนยันการจ่าย"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
