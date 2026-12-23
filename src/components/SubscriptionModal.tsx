import { positiveAmount } from "@/lib/money";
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
import { type Subscription, type Account, EXPENSE_CATEGORIES } from "@/types";
import { db } from "@/lib/firebase";
import { collection, addDoc, doc, updateDoc } from "firebase/firestore";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { CalendarDays } from "lucide-react";
import { subscriptionIcons, subscriptionPresets } from "./subscriptionOptions";
import { displayBillDate, parseBillDate, billPreview } from "@/lib/cycle";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  existingSubscription?: Subscription;
  accounts: Account[];
}

const COLORS = [
  "#e50914",
  "#1db954",
  "#3b82f6",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#64748b",
];
const ICONS = Object.entries(subscriptionIcons).map(([name, icon]) => ({
  name,
  icon,
}));
const bangkokDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Bangkok",
});

export const SubscriptionModal: React.FC<Props> = ({
  isOpen,
  onClose,
  existingSubscription,
  accounts,
}) => {
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState("");
  const [category, setCategory] = useState("อื่นๆ");
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");
  const [today, setToday] = useState("");
  const [dateInput, setDateInput] = useState("");
  const nextBillingDate = parseBillDate(dateInput);
  const billingDay =
    existingSubscription?.nextBillingDate === nextBillingDate &&
    existingSubscription.billingDay
      ? existingSubscription.billingDay
      : Number(nextBillingDate.slice(-2));
  const upcoming = billPreview(nextBillingDate, cycle === "yearly", billingDay);
  const [expanded, setExpanded] = useState(false);
  const [color, setColor] = useState(COLORS[0]);
  const [iconName, setIconName] = useState("MonitorPlay");
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setToday(bangkokDate.format(Date.now()));
    setExpanded(false);
    if (existingSubscription) {
      setName(existingSubscription.name);
      setAmount(existingSubscription.amount.toString());
      setAccountId(existingSubscription.accountId);
      setCategory(existingSubscription.category);
      setCycle(existingSubscription.cycle);
      setDateInput(displayBillDate(existingSubscription.nextBillingDate));
      setColor(existingSubscription.color);
      setIconName(existingSubscription.icon || "MonitorPlay");
      setIsActive(existingSubscription.isActive !== false);
    } else {
      setName("");
      setAmount("");
      setAccountId(accounts.length > 0 ? accounts[0].id : "");
      setCategory("อื่นๆ");
      setCycle("monthly");
      setDateInput(displayBillDate(bangkokDate.format(Date.now() + 86400000)));
      setColor(COLORS[Math.floor(Math.random() * COLORS.length)]);
      setIconName("MonitorPlay");
      setIsActive(true);
    }
  }, [existingSubscription, isOpen, accounts]);

  const saving = React.useRef(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !nextBillingDate || !name.trim()) return;

    if (!accountId) {
      toast.error("กรุณาเลือกบัญชีสำหรับหักเงิน");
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
        name: name.trim(),
        amount: checkedAmount,
        accountId,
        category,
        cycle,
        nextBillingDate,
        billingDay,
        color,
        icon: iconName,
        isActive,
      };

      if (existingSubscription) {
        await updateDoc(
          doc(db, "subscriptions", existingSubscription.id),
          data,
        );
        toast.success("อัปเดตรายจ่ายประจำสำเร็จ");
      } else {
        await addDoc(collection(db, "subscriptions"), {
          ...data,
          createdAt: Date.now(),
        });
        toast.success("เพิ่มรายจ่ายประจำสำเร็จ");
      }
      onClose();
    } catch (error) {
      console.error("Error saving subscription: ", error);
      toast.error("ไม่สามารถบันทึกได้");
    } finally {
      saving.current = false;
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[425px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {existingSubscription ? "แก้ไขรายจ่ายประจำ" : "เพิ่มรายจ่ายประจำ"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-4">
          {!existingSubscription && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>เลือกรายการด่วน</Label>
                <button
                  type="button"
                  className="text-xs text-primary"
                  aria-expanded={expanded}
                  onClick={() => setExpanded(!expanded)}
                >
                  {expanded ? "แสดงน้อยลง" : "ดูทั้งหมด"}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {subscriptionPresets
                  .slice(0, expanded ? undefined : 6)
                  .map(([title, group, icon]) => {
                    const Icon = subscriptionIcons[icon];
                    return (
                      <button
                        key={title}
                        type="button"
                        aria-pressed={name === title}
                        className="flex flex-col items-center rounded-lg border py-2 gap-1 text-xs hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10"
                        onClick={() => {
                          setName(title);
                          setCategory(group);
                          setIconName(icon);
                        }}
                      >
                        <Icon className="size-4" />
                        {title}
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="subscription-name">ชื่อรายจ่าย</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              id="subscription-name"
              placeholder="เช่น ค่าเช่าห้อง หรือพิมพ์ชื่ออื่น"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>จำนวนเงิน</Label>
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
            <div className="space-y-2">
              <Label>รอบบิล</Label>
              <Select value={cycle} onValueChange={(val: any) => setCycle(val)}>
                <SelectTrigger>
                  <SelectValue placeholder="เลือกรอบบิล" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="monthly">รายเดือน</SelectItem>
                  <SelectItem value="yearly">รายปี</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>ตัดเงินจากบัญชี</Label>
              <Select value={accountId} onValueChange={setAccountId} required>
                <SelectTrigger>
                  <SelectValue placeholder="เลือกบัญชี" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((acc) => (
                    <SelectItem key={acc.id} value={acc.id}>
                      {acc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>หมวดหมู่</Label>
              <Select value={category} onValueChange={setCategory} required>
                <SelectTrigger>
                  <SelectValue placeholder="เลือกหมวดหมู่" />
                </SelectTrigger>
                <SelectContent className="max-h-[200px]">
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="bill-date">วันที่ตัดบิลรอบถัดไป</Label>
            <div className="relative">
              <Input
                id="bill-date"
                inputMode="numeric"
                placeholder="วว/ดด/ปปปป"
                className="pr-12 tabular-nums"
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                onBlur={() => {
                  if (nextBillingDate)
                    setDateInput(displayBillDate(nextBillingDate));
                }}
                required
              />
              <label className="absolute inset-y-0 right-0 grid w-11 place-items-center overflow-hidden rounded-md focus-within:ring-2 focus-within:ring-primary">
                <CalendarDays className="size-4" />
                <input
                  type="date"
                  aria-label="เลือกวันที่จากปฏิทิน"
                  className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
                  value={nextBillingDate}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker?.();
                    } catch {
                      /* Native picker fallback */
                    }
                  }}
                  onChange={(e) =>
                    setDateInput(displayBillDate(e.target.value))
                  }
                />
              </label>
            </div>
            <p className="text-xs text-muted-foreground">
              วัน/เดือน/ปี (ค.ศ. หรือ พ.ศ.) · พิมพ์ 8 หลัก เช่น 31012027
            </p>
            {dateInput && !nextBillingDate && (
              <p className="text-xs text-destructive">
                กรุณากรอกวันที่ให้ครบและถูกต้อง
              </p>
            )}
            {nextBillingDate && (
              <div className="rounded-lg bg-muted/60 p-3 space-y-1 text-xs">
                <p className="font-medium">
                  {cycle === "monthly" ? "ตัดทุกเดือน วันที่ " + billingDay : "ตัดทุกปี"}{" "}
                  · 3 รอบถัดจากวันที่เลือก
                </p>
                <div className="flex flex-wrap justify-between gap-1 tabular-nums">
                  {upcoming.map((d) => (
                    <span key={d}>{displayBillDate(d)}</span>
                  ))}
                </div>
                {billingDay > 28 && (
                  <p className="text-muted-foreground">
                    เดือนที่ไม่มีวันที่ {billingDay} จะใช้วันสุดท้ายของเดือน
                  </p>
                )}
                {isActive && nextBillingDate < today && (
                  <p className="text-destructive">
                    วันที่ผ่านมาแล้ว ระบบจะบันทึกรายจ่ายย้อนหลังทุกงวดที่ถึงกำหนด
                  </p>
                )}
              </div>
            )}
          </div>

          {existingSubscription && (
            <div className="flex items-center gap-2 pt-2 pb-2">
              <Label className="flex-1 cursor-pointer" htmlFor="isActive">
                สถานะเปิดใช้งาน (หักอัตโนมัติ)
              </Label>
              <input
                id="isActive"
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-5 h-5 rounded accent-primary"
              />
            </div>
          )}

          <div className="space-y-2">
            <Label>ไอคอน</Label>
            <div className="flex gap-2 flex-wrap">
              {ICONS.map((IconObj) => {
                const Icon = IconObj.icon;
                return (
                  <button
                    key={IconObj.name}
                    aria-label={IconObj.name}
                    type="button"
                    onClick={() => setIconName(IconObj.name)}
                    className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                      iconName === IconObj.name
                        ? "ring-2 ring-primary ring-offset-2 bg-primary/10"
                        : "bg-muted hover:bg-muted/80"
                    }`}
                  >
                    <Icon className="w-5 h-5 text-foreground" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label>สี</Label>
            <div className="flex gap-2 flex-wrap">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-8 h-8 rounded-full transition-transform ${
                    color === c
                      ? "scale-110 ring-2 ring-primary ring-offset-2"
                      : "hover:scale-110"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="pt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              ยกเลิก
            </Button>
            <Button
              type="submit"
              disabled={loading || !name.trim() || !amount || !nextBillingDate}
            >
              {loading ? "กำลังบันทึก..." : "บันทึก"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
