export type TransactionType = "income" | "expense" | "transfer";

export interface Account {
  id: string;
  userId: string;
  name: string;
  bankSymbol?: string;
  initialBalance: number;
  color: string;
  createdAt: number;
  lastReconciledAt?: number;
  lastReconciledBalance?: number;
}

export interface Debt {
  prepayment?: "locked" | "partial" | "full";
  minimumPayment?: number;
  closingFeePercent?: number;
  installments?: import("@/lib/installments").Installment[] | null;
  id: string;
  userId: string;
  name: string;
  totalAmount: number;
  remainingAmount: number;
  interestRate?: number;
  dueDate?: number; // 1-31 for day of month
  color: string;
  createdAt: number;
}

export interface Goal {
  id: string;
  userId: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  deadline?: string; // YYYY-MM-DD
  color: string;
  icon?: string;
  createdAt: number;
}

export interface Transaction {
  slipHash?: string;
  subscriptionId?: string;
  subscriptionDueDate?: string;
  id: string;
  userId: string;
  accountId?: string;
  toAccountId?: string;
  debtId?: string;
  debtInterest?: number | null;
  goalId?: string;
  amount: number;
  type: TransactionType;
  category: string;
  date: string; // ISO string format
  note?: string;
  tags?: string[];
  createdAt: number;
  isForgiven?: boolean;
  forgivenAt?: number;
  repayDueDate?: string | null; // YYYY-MM-DD, วันนัดคืน (เฉพาะรายการ "ให้ยืม")
}

export interface QuickTemplate {
  id: string;
  name: string;
  amount: number;
  type: "expense" | "income";
  category: string;
  accountId?: string;
  note?: string;
  tags?: string[];
}

export const ASSET_CATEGORIES = [
  "หุ้น",
  "กองทุนรวม",
  "ทองคำ",
  "คริปโต",
  "เงินฝาก/พันธบัตร",
  "อสังหาฯ",
  "อื่นๆ",
] as const;

export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

export interface AssetItem {
  id: string;
  name: string;
  category: AssetCategory;
  costBasis: number;
  currentValue: number;
  note?: string;
  updatedAt: number;
}

export interface Subscription {
  billingDay?: number;
  id: string;
  userId: string;
  name: string;
  amount: number;
  accountId: string;
  category: string;
  cycle: "monthly" | "yearly";
  nextBillingDate: string; // YYYY-MM-DD
  isActive: boolean;
  color: string;
  icon?: string;
  createdAt: number;
}

export const EXPENSE_CATEGORY_GROUPS = {
  "รายจ่ายคงที่": ["สาธารณูปโภค", "ค่าเช่า/ผ่อนบ้าน", "ค่าเน็ต/โทรศัพท์", "ค่าเช่าห้อง", "ค่าส่วนกลาง", "ประกัน", "การศึกษา", "ครอบครัว", "สัตว์เลี้ยง", "บริการออนไลน์"],
  "รายจ่ายผันแปร": ["อาหาร", "เดินทาง", "บันเทิง", "ช้อปปิ้ง", "สุขภาพ", "ทำบุญ", "ให้ยืม", "อื่นๆ"],
  "เงินออม/เงินลงทุน": ["เงินออม", "การลงทุน"],
  "เงินผ่อนหนี้": ["บัตรเครดิต", "สินเชื่อ/ผ่อนชำระ"]
};

export const EXPENSE_CATEGORIES = Object.values(EXPENSE_CATEGORY_GROUPS).flat();

export const INCOME_CATEGORIES = [
  "เงินเดือน",
  "โบนัส",
  "ฟรีแลนซ์/งานเสริม",
  "ธุรกิจ",
  "การลงทุน",
  "เงินปันผล/ดอกเบี้ย",
  "ค่าเช่า",
  "ของขวัญ",
  "รางวัล/เสี่ยงโชค",
  "ได้รับคืน",
  "อื่นๆ",
];

export interface LineSmartAlertConfig {
  budgetThresholdPercent: number; // default 80 (70 | 80 | 90 | 100)
  billAdvanceDays: number; // default 3 (1 | 3 | 5 | 7)
  notifyCategoryBudget: boolean; // default true
  notifyUpcomingBills: boolean; // default true (subscriptions + debts)
  notifyLendReminders: boolean; // default true
  instantBudgetAlert: boolean; // default true (push LINE immediately when saving expense crosses threshold)
}

export interface LineAlertSettings {
  enabled: boolean;
  lineChannelAccessToken?: string;
  lineUserId?: string;
  cronJobApiKey?: string;
  dailyHour: number; // 0-23 (Asia/Bangkok)
  dailyMinute: number; // 0-59
  mode: "daily" | "warnings";
  includeChart: boolean;
  appUrl?: string;
  cronJobId?: number | null;
  lastSyncedAt?: number;
  smartAlerts?: Partial<LineSmartAlertConfig>;
  sentInstantAlerts?: Record<string, number>;
}

export interface PlanningSettings {
  emergencyMonthsTarget: number;
  expenseLookbackMonths: number;
  currentAge: number;
  retirementAge: number;
  monthlyContribution: number;
  expectedAnnualReturn: number;
  inflationRate: number;
  safeWithdrawalRate: number;
  retirementMonthlyExpense: number;
  horizonYears: number;
  includeExcessCash: boolean;
}

export type BudgetQuotaMode = "reserved" | "budget";

export interface UserSettings {
  payoffBaseline?: {month:string;remaining:number}[];
  id: string;
  monthlyBudget: number;
  budgetQuotaMode?: BudgetQuotaMode;
  paydayDate?: number; // 1-31
  lendReminderDays?: number; // เตือนทวงเมื่อค้างเกินกี่วัน (กรณีไม่ได้ตั้งวันนัดคืน)
  categoryBudgets?: Record<string, number>;
  quickTemplates?: QuickTemplate[];
  assets?: AssetItem[];
  lineAlert?: LineAlertSettings;
  planning?: Partial<PlanningSettings>;
}

import { bankLists } from "thai-banks-logo";

export const EXTENDED_BANK_LISTS: Record<string, any> = {
  ...bankLists,
  CUSTOM_WALLET_1: {
    name: "เป๋าตัง",
    fullname: "กระเป๋าเงินอิเล็กทรอนิกส์",
    nameEN: "E-Wallet",
    symbol: "CUSTOM_WALLET_1",
    icon: "https://play-lh.googleusercontent.com/P55R06USyrtExssiU1Arb88uToqB8LUYMCl-7XqohLp2norQTRdDdppliIE3n5iwQmM20J6iOWGQGzxMdTuG",
    color: "#4f46e5"
  },
  LINEBK: {
    name: "LINE BK",
    fullname: "LINE BK (กสิกรไลน์)",
    nameEN: "LINE BK",
    symbol: "LINEBK",
    icon: "https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/05/ba/d6/05bad62f-35d7-1f7b-d03c-16caa11b98ea/basic_default-0-0-1x_U007epad-0-6-0-0-sRGB-0-85-220.png/100x100bb.jpg",
    color: "#06c755"
  },
  MAKE: {
    name: "MAKE by KBank",
    fullname: "MAKE by KBank",
    nameEN: "MAKE by KBank",
    symbol: "MAKE",
    icon: "https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/b7/16/14/b7161465-c44d-331a-6812-f165353fbea5/AppIcon-0-0-1x_U007emarketing-0-7-0-P3-85-220.png/100x100bb.jpg",
    color: "#00a950"
  },
  DIME: {
    name: "Dime!",
    fullname: "Dime! by KKP",
    nameEN: "Dime!",
    symbol: "DIME",
    icon: "https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/e2/36/61/e236612e-2546-2eac-95cb-1e118739aef6/AppIcon-0-0-1x_U007emarketing-0-11-0-85-220.png/100x100bb.jpg",
    color: "#2dd4bf"
  },
  KEPT: {
    name: "Kept by krungsri",
    fullname: "Kept by krungsri",
    nameEN: "Kept by krungsri",
    symbol: "KEPT",
    icon: "https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/e9/20/99/e9209940-6c92-8869-2b72-a5b9f1f3419c/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/100x100bb.jpg",
    color: "#ffc700"
  },
  SHOPEEPAY: {
    name: "ShopeePay",
    fullname: "ช้อปปี้เพย์",
    nameEN: "ShopeePay",
    symbol: "SHOPEEPAY",
    icon: "https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/86/d6/e8/86d6e894-ee1b-e5cc-372f-16e6a1516bda/AppIcon-1x_U007ephone-0-1-0-85-220-0.png/100x100bb.jpg",
    color: "#ee4d2d"
  },
  YOUTRIP: {
    name: "YouTrip",
    fullname: "YouTrip by KBank",
    nameEN: "YouTrip",
    symbol: "YOUTRIP",
    icon: "https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/c6/54/f7/c654f785-8d9c-2a92-240c-30ba4deb0c8d/AppIcon-0-0-1x_U007emarketing-0-6-0-85-220.png/100x100bb.jpg",
    color: "#5e35b1"
  },
  KTC: {
    name: "KTC",
    fullname: "บัตรเครดิต KTC",
    nameEN: "KTC",
    symbol: "KTC",
    icon: "https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/b7/34/41/b734417d-8db1-38b9-d79b-240fea3b050f/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/100x100bb.jpg",
    color: "#c8102e"
  },
  UCHOOSE: {
    name: "UCHOOSE",
    fullname: "บัตรเครดิตกรุงศรี / First Choice",
    nameEN: "UCHOOSE",
    symbol: "UCHOOSE",
    icon: "https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/68/2d/83/682d83a8-dcf4-9edd-75ec-053bf026dfdc/AppIconRainbow-0-0-1x_U007emarketing-0-6-0-sRGB-85-220.png/100x100bb.jpg",
    color: "#f59e0b"
  }
};

export const isLendingExpense = (tx: { type: string; category?: string; isForgiven?: boolean }) => 
  tx.type === "expense" && tx.category === "ให้ยืม" && !tx.isForgiven;

export const isForgivenLending = (tx: { type: string; category?: string; isForgiven?: boolean }) => 
  tx.type === "expense" && tx.category === "ให้ยืม" && !!tx.isForgiven;

export const isRawLendingExpense = (tx: { type: string; category?: string }) => 
  tx.type === "expense" && tx.category === "ให้ยืม";

export const isLendingIncome = (tx: { type: string; category?: string }) => 
  tx.type === "income" && tx.category === "ได้รับคืน";

export const isLendingTransaction = (tx: { type: string; category?: string; isForgiven?: boolean }) =>
  isLendingExpense(tx) || isLendingIncome(tx);

export const isRawLendingTransaction = (tx: { type: string; category?: string }) =>
  isRawLendingExpense(tx) || isLendingIncome(tx);
