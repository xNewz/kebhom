import React from "react";
import { Cloud, Shield, GraduationCap, PawPrint } from "lucide-react";
import {
  ArrowRightLeft,
  ArrowDownLeft,
  ArrowUpRight,
  Users,
  Utensils,
  Car,
  ShoppingBag,
  Home,
  HeartPulse,
  Gamepad2,
  Zap,
  Wifi,
  PiggyBank,
  TrendingUp,
  CreditCard,
  Landmark,
  Briefcase,
  Gift,
  Award,
  HeartHandshake,
  Banknote,
  Building2,
  CircleDollarSign,
  type LucideIcon,
} from "lucide-react";
import type { Transaction } from "@/types";
import { isLendingTransaction } from "@/types";

interface TransactionIconProps {
  transaction: Transaction;
  className?: string;
  iconClassName?: string;
}

const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  // Expense - Fixed
  "สาธารณูปโภค": Zap,
  "ค่าเช่า/ผ่อนบ้าน": Home,
  "ค่าเช่าห้อง": Home,
  "ค่าส่วนกลาง": Building2,
  "ประกัน": Shield,
  "การศึกษา": GraduationCap,
  "ครอบครัว": HeartHandshake,
  "สัตว์เลี้ยง": PawPrint,
  "บริการออนไลน์": Cloud,
  "ค่าเน็ต/โทรศัพท์": Wifi,
  // Expense - Variable
  "อาหาร": Utensils,
  "เดินทาง": Car,
  "บันเทิง": Gamepad2,
  "ช้อปปิ้ง": ShoppingBag,
  "สุขภาพ": HeartPulse,
  "ทำบุญ": HeartHandshake,
  // Expense - Saving / Investment
  "เงินออม": PiggyBank,
  "การลงทุน": TrendingUp,
  // Expense - Debt
  "บัตรเครดิต": CreditCard,
  "สินเชื่อ/ผ่อนชำระ": Landmark,
  // Income
  "เงินเดือน": Banknote,
  "โบนัส": Award,
  "ฟรีแลนซ์/งานเสริม": Briefcase,
  "ธุรกิจ": Building2,
  "เงินปันผล/ดอกเบี้ย": CircleDollarSign,
  "ค่าเช่า": Home,
  "ของขวัญ": Gift,
  "รางวัล/เสี่ยงโชค": Award,
};

export function TransactionIcon({ transaction, className = "", iconClassName = "" }: TransactionIconProps) {
  const isTransfer = transaction.type === "transfer";
  const isIncome = transaction.type === "income";
  const isLend = isLendingTransaction(transaction);

  const baseClasses = "shrink-0 rounded-full flex items-center justify-center";

  const colorClasses = isTransfer
    ? "bg-muted text-foreground border border-border"
    : isLend
    ? "bg-muted text-foreground border border-border"
    : isIncome
    ? "bg-primary/20 text-foreground border border-primary/30"
    : "bg-destructive/10 text-destructive border border-destructive/20";

  const Icon: LucideIcon = isTransfer
    ? ArrowRightLeft
    : isLend
    ? Users
    : CATEGORY_ICON_MAP[transaction.category] ?? (isIncome ? ArrowDownLeft : ArrowUpRight);

  return (
    <div className={`${baseClasses} ${colorClasses} ${className}`}>
      <Icon className={iconClassName || "w-4 h-4"} />
    </div>
  );
}
