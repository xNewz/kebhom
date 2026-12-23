import { HelpTip } from "@/components/HelpTip";
import { ScheduleEditor } from "./Installments";
import { readPlan, type Draft } from "@/lib/installments";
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
import { type Debt } from "@/types";
import { db } from "@/lib/firebase";
import { collection, addDoc, doc, updateDoc } from "firebase/firestore";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  existingDebt?: Debt;
  paid: number;
}

const COLORS = [
  "#ef4444",
  "#f97316",
  "#f59e0b",
  "#84cc16",
  "#22c55e",
  "#06b6d4",
  "#3b82f6",
  "#6366f1",
  "#a855f7",
  "#ec4899",
  "#64748b",
  "#333333",
];

export const DebtModal: React.FC<Props> = ({
  isOpen,
  onClose,
  existingDebt,
  paid,
}) => {
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [totalAmount, setTotalAmount] = useState("");
  const [remainingAmount, setRemainingAmount] = useState("");
  const [interestRate, setInterestRate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [loading, setLoading] = useState(false);

  const [mode, setMode] = useState<NonNullable<Debt["prepayment"]>>("partial");
  const [minimum, setMinimum] = useState("");
  const [fee, setFee] = useState("");
  const [scheduled, setScheduled] = useState(false);
  const [draft, setDraft] = useState<Draft[]>([]);
  const plan = scheduled ? readPlan(draft) : null;
  const valid = scheduled
    ? !!plan && plan.total >= paid
    : !!totalAmount && !!remainingAmount;
  useEffect(() => {
    setMode(
      existingDebt?.prepayment ??
        (existingDebt?.installments?.length ? "locked" : "partial"),
    );
    setMinimum(String(existingDebt?.minimumPayment || ""));
    setFee(String(existingDebt?.closingFeePercent || ""));
    setScheduled(!!existingDebt?.installments?.length);
    setDraft(
      existingDebt?.installments?.map((r) => ({
        date: r.date,
        amount: String(r.amount),
      })) ?? [{ date: "", amount: "" }],
    );
    if (existingDebt) {
      setName(existingDebt.name);
      setTotalAmount(existingDebt.totalAmount.toString());
      setRemainingAmount(existingDebt.remainingAmount.toString());
      setInterestRate(existingDebt.interestRate?.toString() || "");
      setDueDate(existingDebt.dueDate?.toString() || "");
      setColor(existingDebt.color);
    } else {
      setName("");
      setTotalAmount("");
      setRemainingAmount("");
      setInterestRate("");
      setDueDate("");
      setColor(COLORS[Math.floor(Math.random() * COLORS.length)]);
    }
  }, [existingDebt, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim() || !valid) return;

    setLoading(true);
    try {
      const data = {
        userId: user.uid,
        name: name.trim(),
        prepayment: mode,
        minimumPayment: scheduled ? 0 : Number(minimum),
        closingFeePercent: mode === "locked" ? 0 : Number(fee),
        installments: plan?.rows ?? null,
        totalAmount: plan?.total ?? parseFloat(totalAmount),
        remainingAmount: plan?.total ?? parseFloat(remainingAmount),
        interestRate:
          !scheduled && interestRate ? parseFloat(interestRate) : null,
        dueDate: !scheduled && dueDate ? parseInt(dueDate, 10) : null,
        color,
      };

      if (existingDebt) {
        await updateDoc(doc(db, "debts", existingDebt.id), data);
        toast.success("อัปเดตข้อมูลหนี้สินสำเร็จ");
      } else {
        await addDoc(collection(db, "debts"), {
          ...data,
          createdAt: Date.now(),
        });
        toast.success("เพิ่มหนี้สินก้อนใหม่สำเร็จ");
      }
      onClose();
    } catch (error) {
      console.error("Error saving debt: ", error);
      toast.error("ไม่สามารถบันทึกข้อมูลหนี้ได้");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[425px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {existingDebt ? "แก้ไขข้อมูลหนี้สิน" : "เพิ่มหนี้สินก้อนใหม่"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-4">
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <Label>ชื่อหนี้สิน / สินเชื่อ</Label>
              <HelpTip
                title="ชื่อหนี้สิน / สินเชื่อ"
                content="ตั้งชื่อที่แยกแต่ละสัญญาได้ชัด เช่น บัตรเครดิตใบหลัก หรือผ่อนโทรศัพท์"
              />
            </div>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="เช่น ผ่อนบ้าน, บัตรเครดิตใบที่ 1"
              required
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">วิธีกรอกหนี้</span>
            <HelpTip
              title="วิธีกรอกหนี้"
              content="เลือกแบบเดิมเมื่อทราบยอดรวมและยอดคงเหลือ เลือกกำหนดยอดรายงวดเมื่อเจ้าหนี้กำหนดวันและยอดแต่ละงวดไว้แล้ว ระบบจะรวมยอดให้"
            />
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant={scheduled ? "outline" : "default"}
              aria-pressed={!scheduled}
              onClick={() => {
                if (scheduled) setMode("partial");
                setScheduled(false);
              }}
            >
              แบบเดิม
            </Button>
            <Button
              type="button"
              variant={scheduled ? "default" : "outline"}
              aria-pressed={scheduled}
              onClick={() => {
                if (!scheduled) setMode("locked");
                setScheduled(true);
              }}
            >
              กำหนดยอดรายงวด
            </Button>
          </div>
          {scheduled ? (
            <ScheduleEditor
              rows={draft}
              change={setDraft}
              total={plan?.total}
              paid={paid}
            />
          ) : (
            <>
              {existingDebt?.installments && (
                <p className="text-sm text-destructive">
                  บันทึกแบบเดิมจะลบตารางงวด แต่เก็บประวัติการจ่ายไว้
                </p>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <Label>ยอดหนี้ทั้งหมด (บาท)</Label>
                    <HelpTip
                      title="ยอดหนี้ทั้งหมด (บาท)"
                      content="ยอดตั้งต้นของสัญญา ใช้คำนวณเปอร์เซ็นต์ที่ชำระแล้ว เช่น กู้ 50,000 บาท ให้ใส่ 50,000"
                    />
                  </div>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={totalAmount}
                    onChange={(e) => setTotalAmount(e.target.value)}
                    placeholder="เช่น 1000000"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <Label>ยอดคงเหลือปัจจุบัน (บาท)</Label>
                    <HelpTip
                      title="ยอดคงเหลือปัจจุบัน (บาท)"
                      content="กรอกยอดคงเหลือก่อนหักรายการชำระที่บันทึกในแอป ระบบหักรายการเหล่านั้นให้อีกครั้งเมื่อคำนวณยอดคงเหลือ"
                    />
                  </div>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={remainingAmount}
                    onChange={(e) => setRemainingAmount(e.target.value)}
                    placeholder="เช่น 950000"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <Label>ดอกเบี้ยต่อปี (%) (ไม่บังคับ)</Label>
                    <HelpTip
                      title="ดอกเบี้ยต่อปี (%) (ไม่บังคับ)"
                      content="กรอกอัตราต่อปี เช่น 12 สำหรับ 12% ต่อปี หากเว้นว่าง ตัวจำลองจะคิดดอกเบี้ยเป็นศูนย์"
                    />
                  </div>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={interestRate}
                    onChange={(e) => setInterestRate(e.target.value)}
                    placeholder="เช่น 3.5"
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <Label>วันครบกำหนดชำระของเดือน (ไม่บังคับ)</Label>
                    <HelpTip
                      title="วันครบกำหนดชำระของเดือน (ไม่บังคับ)"
                      content="ใส่เลข 1–31 เพื่อใช้เตือนทุกเดือน หากเดือนนั้นไม่มีวันที่เลือกจะใช้วันสุดท้ายของเดือน"
                    />
                  </div>
                  <Input
                    type="number"
                    min="1"
                    max="31"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    placeholder="เช่น 15"
                  />
                </div>
              </div>
            </>
          )}
          <fieldset className="space-y-3 rounded-lg border p-3">
            <legend className="px-1 text-sm font-semibold">
              เงื่อนไขสำหรับตัวจำลอง{" "}
              <HelpTip
                title="เงื่อนไขสำหรับตัวจำลอง"
                content="เลือกตามสัญญา หากจ่ายตามงวดเท่านั้น ระบบจะไม่จัดเงินโปะให้ หากปิดได้เฉพาะเต็มยอด ระบบจะสะสมเงินจนพอรวมค่าปรับ"
              />
            </legend>
            <select
              className="h-10 w-full rounded-md border bg-background px-2 text-sm"
              aria-label="การโปะหนี้"
              value={mode}
              onChange={(e) => setMode(e.target.value as typeof mode)}
            >
              <option value="locked">จ่ายตามงวดเท่านั้น</option>
              <option value="partial">โปะบางส่วนหรือปิดก่อนกำหนดได้</option>
              <option value="full">ปิดก่อนกำหนดได้เฉพาะเต็มยอด</option>
            </select>
            {!scheduled && (
              <div className="text-sm space-y-1">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="plan-minimum">ขั้นต่ำต่อเดือน (บาท)</label>
                  <HelpTip
                    title="ขั้นต่ำต่อเดือน (บาท)"
                    content="ยอดขั้นต่ำที่เจ้าหนี้กำหนด ตัวจำลองจะกันยอดนี้หรือดอกเบี้ยที่สูงกว่าก่อนจัดเงินโปะ"
                  />
                </div>
                <Input
                  id="plan-minimum"
                  type="number"
                  min={mode === "partial" ? 0 : 0.01}
                  required={mode !== "partial"}
                  step="0.01"
                  value={minimum}
                  onChange={(e) => setMinimum(e.target.value)}
                  placeholder="ถ้าไม่ระบุ จะกันดอกเบี้ยก่อน"
                />
              </div>
            )}
            {mode !== "locked" && (
              <div className="text-sm space-y-1">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="plan-fee">ค่าปรับปิดก่อนกำหนด (% ของยอดปิด)</label>
                  <HelpTip
                    title="ค่าปรับปิดก่อนกำหนด (% ของยอดปิด)"
                    content="ใส่เปอร์เซ็นต์ค่าปรับตามสัญญา เช่น 2 หมายถึงค่าปรับ 200 บาท เมื่อปิดยอด 10,000 บาท"
                  />
                </div>
                <Input
                  id="plan-fee"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  placeholder="0"
                />
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              ใช้จำลองเท่านั้น ไม่เปลี่ยนยอดชำระจริงตามสัญญา
            </p>
          </fieldset>
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <Label>สีประจำหนี้ก้อนนี้</Label>
              <HelpTip
                title="สีประจำหนี้ก้อนนี้"
                content="สีช่วยแยกสัญญาบนการ์ดหนี้ เปลี่ยนได้ภายหลังโดยไม่กระทบยอด"
              />
            </div>
            <div className="flex flex-wrap gap-2 mt-1">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`w-6 h-6 rounded-full border-2 transition-all ${color === c ? "border-primary scale-110" : "border-transparent hover:scale-110"}`}
                  style={{ backgroundColor: c }}
                  onClick={() => setColor(c)}
                  aria-label={`Select color ${c}`}
                />
              ))}
            </div>
          </div>

          <div className="pt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              ยกเลิก
            </Button>
            <Button type="submit" disabled={loading || !name.trim() || !valid}>
              {loading ? "กำลังบันทึก..." : "บันทึก"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
