"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase";
import { collection, query, where, onSnapshot, doc, setDoc } from "firebase/firestore";
import type { Account, Debt, Transaction, UserSettings, AssetItem, AssetCategory } from "@/types";
import { ASSET_CATEGORIES } from "@/types";
import { AppHeader } from "@/components/AppHeader";
import { HelpTip } from "@/components/HelpTip";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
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
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { formatThaiDate } from "@/lib/utils";
import { toast } from "sonner";
import {
  Landmark,
  PlusCircle,
  Wallet,
  TrendingUp,
  TrendingDown,
  CreditCard,
  Edit2,
  Trash2,
  Briefcase,
  Scale,
} from "lucide-react";

const ALLOCATION_COLORS = [
  "#10b981",
  "#3b82f6",
  "#8b5cf6",
  "#f59e0b",
  "#06b6d4",
  "#ec4899",
  "#64748b",
  "#14b8a6",
];

function formatBaht(value: number, withSign = false): string {
  const abs = Math.abs(Math.round(value)).toLocaleString("th-TH");
  if (!withSign) return `฿${abs}`;
  if (value > 0) return `+฿${abs}`;
  if (value < 0) return `-฿${abs}`;
  return `฿${abs}`;
}

function formatAxisBaht(val: number): string {
  const sign = val < 0 ? "-" : "";
  const abs = Math.abs(val);
  if (abs >= 1_000_000) return `${sign}฿${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}฿${(abs / 1_000).toFixed(abs % 1_000 === 0 ? 0 : 1)}k`;
  return `${sign}฿${abs}`;
}

export default function NetWorthPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.push("/login");
  }, [user, loading, router]);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [userSettings, setUserSettings] = useState<UserSettings | null>(null);
  const [loadingData, setLoadingData] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<AssetItem | null>(null);
  const [assetToDelete, setAssetToDelete] = useState<AssetItem | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [category, setCategory] = useState<AssetCategory>("กองทุนรวม");
  const [costBasis, setCostBasis] = useState("");
  const [currentValue, setCurrentValue] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;

    let accLoaded = false;
    let txLoaded = false;
    const markReady = () => {
      if (accLoaded && txLoaded) setLoadingData(false);
    };

    const unsubAccs = onSnapshot(
      query(collection(db, "accounts"), where("userId", "==", user.uid)),
      (snap) => {
        const list: Account[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as Account));
        setAccounts(list);
        accLoaded = true;
        markReady();
      }
    );

    const unsubTxs = onSnapshot(
      query(collection(db, "transactions"), where("userId", "==", user.uid)),
      (snap) => {
        const list: Transaction[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as Transaction));
        setTransactions(list);
        txLoaded = true;
        markReady();
      }
    );

    const unsubDebts = onSnapshot(
      query(collection(db, "debts"), where("userId", "==", user.uid)),
      (snap) => {
        const list: Debt[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as Debt));
        setDebts(list);
      }
    );

    const unsubSettings = onSnapshot(doc(db, "settings", user.uid), (snap) => {
      if (snap.exists()) {
        setUserSettings({ id: snap.id, ...snap.data() } as UserSettings);
      } else {
        setUserSettings(null);
      }
    });

    return () => {
      unsubAccs();
      unsubTxs();
      unsubDebts();
      unsubSettings();
    };
  }, [user]);

  const assets = useMemo(() => userSettings?.assets || [], [userSettings?.assets]);

  const {
    totalCash,
    totalInvestments,
    totalCostBasis,
    unrealizedGain,
    unrealizedGainPct,
    totalOutstandingLend,
    totalLiabilities,
    totalAssets,
    netWorth,
    debtToAssetRatio,
    allocationData,
    trendData,
  } = useMemo(() => {
    const initialSum = accounts.reduce((s, a) => s + a.initialBalance, 0);
    const allIncome = transactions
      .filter((t) => t.type === "income")
      .reduce((s, t) => s + t.amount, 0);
    const allExpense = transactions
      .filter((t) => t.type === "expense")
      .reduce((s, t) => s + t.amount, 0);
    const cash = Math.round((initialSum + allIncome - allExpense + Number.EPSILON) * 100) / 100;

    // Outstanding lends
    const lendMap: Record<string, { lent: number; received: number; forgiven: number }> = {};
    transactions.forEach((t) => {
      if (t.type === "expense" && t.category === "ให้ยืม") {
        const key = t.note?.trim() || "ไม่ระบุ";
        if (!lendMap[key]) lendMap[key] = { lent: 0, received: 0, forgiven: 0 };
        lendMap[key].lent += t.amount;
        if (t.isForgiven) lendMap[key].forgiven += t.amount;
      } else if (t.type === "income" && t.category === "ได้รับคืน") {
        const key = t.note?.trim() || "ไม่ระบุ";
        if (!lendMap[key]) lendMap[key] = { lent: 0, received: 0, forgiven: 0 };
        lendMap[key].received += t.amount;
      }
    });
    const lendTotal = Object.values(lendMap).reduce(
      (sum, d) => sum + Math.max(0, d.lent - d.received - d.forgiven),
      0
    );

    const invTotal = assets.reduce((s, a) => s + a.currentValue, 0);
    const costTotal = assets.reduce((s, a) => s + a.costBasis, 0);
    const gain = invTotal - costTotal;
    const gainPct = costTotal > 0 ? (gain / costTotal) * 100 : 0;

    const liabilities = debts.reduce((sum, d) => {
      const paid = transactions
        .filter((t) => t.debtId === d.id && t.type === "expense")
        .reduce((acc, t) => acc + t.amount, 0);
      return sum + Math.max(0, d.remainingAmount - paid);
    }, 0);

    const assetsSum = Math.max(0, cash) + invTotal + lendTotal;
    const nw = cash + invTotal + lendTotal - liabilities;
    const dta = assetsSum > 0 ? (liabilities / assetsSum) * 100 : 0;

    // Allocation breakdown
    const buckets: Record<string, number> = {};
    if (cash > 0) buckets["เงินสดในบัญชี"] = cash;
    assets.forEach((a) => {
      if (a.currentValue > 0) {
        buckets[a.category] = (buckets[a.category] || 0) + a.currentValue;
      }
    });
    if (lendTotal > 0) buckets["เงินให้ยืมค้างรับ"] = lendTotal;

    const alloc = Object.entries(buckets)
      .map(([label, value]) => ({
        name: label,
        value,
        share: assetsSum > 0 ? (value / assetsSum) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value);

    // 6-month historical net worth trend (reconstructed from cash flow + current investments - liabilities)
    const now = new Date();
    const months: { label: string; netWorth: number; cash: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      const isCurrent = i === 0;
      const cutoff = isCurrent ? now : endOfMonth;

      // Subtract transactions that happened AFTER cutoff from current cash
      let cashAtDate = cash;
      transactions.forEach((t) => {
        const d = new Date(t.date);
        if (d > cutoff) {
          if (t.type === "income") cashAtDate -= t.amount;
          else if (t.type === "expense") cashAtDate += t.amount;
        }
      });

      // Reconstruct liabilities at cutoff by adding back debt payments made after cutoff
      let debtAtDate = liabilities;
      transactions.forEach((t) => {
        if (t.debtId && t.type === "expense" && new Date(t.date) > cutoff) {
          debtAtDate += t.amount;
        }
      });

      const nwAtDate = Math.round(cashAtDate + invTotal + lendTotal - debtAtDate);
      months.push({
        label: formatThaiDate(new Date(now.getFullYear(), now.getMonth() - i, 1), "MMM yy"),
        netWorth: nwAtDate,
        cash: Math.round(cashAtDate),
      });
    }

    return {
      totalCash: cash,
      totalInvestments: invTotal,
      totalCostBasis: costTotal,
      unrealizedGain: gain,
      unrealizedGainPct: gainPct,
      totalOutstandingLend: lendTotal,
      totalLiabilities: liabilities,
      totalAssets: assetsSum,
      netWorth: nw,
      debtToAssetRatio: dta,
      allocationData: alloc,
      trendData: months,
    };
  }, [accounts, transactions, debts, assets]);

  const openAddModal = () => {
    setEditingAsset(null);
    setName("");
    setCategory("กองทุนรวม");
    setCostBasis("");
    setCurrentValue("");
    setNote("");
    setIsModalOpen(true);
  };

  const openEditModal = (item: AssetItem) => {
    setEditingAsset(item);
    setName(item.name);
    setCategory(item.category);
    setCostBasis(item.costBasis.toString());
    setCurrentValue(item.currentValue.toString());
    setNote(item.note || "");
    setIsModalOpen(true);
  };

  const handleSaveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim()) return;

    const parsedCost = Math.max(0, parseFloat(costBasis) || 0);
    const parsedCurrent = Math.max(0, parseFloat(currentValue) || 0);

    setSaving(true);
    try {
      let updated: AssetItem[];
      if (editingAsset) {
        updated = assets.map((a) =>
          a.id === editingAsset.id
            ? {
                ...a,
                name: name.trim(),
                category,
                costBasis: parsedCost,
                currentValue: parsedCurrent,
                note: note.trim(),
                updatedAt: Date.now(),
              }
            : a
        );
      } else {
        const newItem: AssetItem = {
          id: `asset_${Date.now()}`,
          name: name.trim(),
          category,
          costBasis: parsedCost,
          currentValue: parsedCurrent,
          ...(note.trim() ? { note: note.trim() } : {}),
          updatedAt: Date.now(),
        };
        updated = [...assets, newItem];
      }

      await setDoc(
        doc(db, "settings", user.uid),
        { assets: updated, updatedAt: Date.now() },
        { merge: true }
      );
      toast.success(editingAsset ? "อัปเดตสินทรัพย์เรียบร้อยแล้ว" : "เพิ่มสินทรัพย์เรียบร้อยแล้ว");
      setIsModalOpen(false);
    } catch (error) {
      console.error("Save asset error:", error);
      toast.error("ไม่สามารถบันทึกข้อมูลสินทรัพย์ได้");
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteAsset = async () => {
    if (!user || !assetToDelete) return;
    try {
      const updated = assets.filter((a) => a.id !== assetToDelete.id);
      await setDoc(
        doc(db, "settings", user.uid),
        { assets: updated, updatedAt: Date.now() },
        { merge: true }
      );
      toast.success(`ลบ “${assetToDelete.name}” เรียบร้อยแล้ว`);
    } catch (error) {
      console.error("Delete asset error:", error);
      toast.error("ไม่สามารถลบสินทรัพย์ได้");
    } finally {
      setAssetToDelete(null);
    }
  };

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
        กำลังโหลด...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 md:pb-10 p-3 sm:p-4 md:p-8 transition-colors font-sans">
      <div className="w-full space-y-5 md:space-y-6">
        <AppHeader
          title="มูลค่าสุทธิ & พอร์ตสินทรัพย์"
          subtitle="ติดตามความมั่งคั่งสุทธิ พอร์ตการลงทุน และโครงสร้างสินทรัพย์เทียบกับหนี้สิน"
          icon={<Landmark className="w-4 h-4" />}
          actions={
            <Button onClick={openAddModal} size="sm" className="gap-1.5 h-9">
              <PlusCircle className="w-4 h-4" />
              <span className="hidden sm:inline">เพิ่มสินทรัพย์ / การลงทุน</span>
              <span className="sm:hidden">เพิ่มสินทรัพย์</span>
            </Button>
          }
        />

        {/* 4-Card Executive KPI Strip */}
        <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">มูลค่าสุทธิ (Net Worth)<HelpTip title="มูลค่าสุทธิ (Net Worth)" content="คำนวณจาก เงินสดและสินทรัพย์/พอร์ตการลงทุนรวม − หนี้สินคงเหลือทั้งหมด ใช้ดูฐานะการเงินภาพรวมที่แท้จริงของคุณ" align="start" /></span>
                <Scale className="w-4 h-4 text-primary" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div
                    className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
                      netWorth >= 0 ? "text-foreground" : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {formatBaht(netWorth, netWorth < 0)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    สินทรัพย์รวม − หนี้สินคงเหลือ
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">สินทรัพย์รวม</span>
                <Wallet className="w-4 h-4 text-emerald-500" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatBaht(totalAssets)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    เงินสด {formatBaht(totalCash)} · พอร์ต {formatBaht(totalInvestments)}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">พอร์ตการลงทุน / สินทรัพย์<HelpTip title="พอร์ตการลงทุน / สินทรัพย์" content="มูลค่ารวมของเงินสดในบัญชี กองทุน หุ้น ทองคำ คริปโต และทรัพย์สินอื่น ๆ ที่คุณบันทึกไว้" align="center" /></span>
                <Briefcase className="w-4 h-4 text-blue-500" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                    {formatBaht(totalInvestments)}
                  </div>
                  <p
                    className={`text-xs tabular-nums truncate font-medium ${
                      unrealizedGain > 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : unrealizedGain < 0
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-muted-foreground font-normal"
                    }`}
                  >
                    {totalCostBasis > 0
                      ? `${formatBaht(unrealizedGain, true)} (${unrealizedGain >= 0 ? "+" : ""}${unrealizedGainPct.toFixed(1)}%)`
                      : `${assets.length} รายการ`}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">หนี้สินคงเหลือรวม<HelpTip title="หนี้สินคงเหลือรวม" content="ยอดเงินต้นคงเหลือทั้งหมดจากหน้าจัดการหนี้สิน เช่น บัตรเครดิต สินเชื่อบ้าน หรือสินเชื่อรถ" align="end" /></span>
                <CreditCard className="w-4 h-4 text-rose-500" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div
                    className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
                      totalLiabilities > 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {formatBaht(totalLiabilities)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    หนี้ต่อสินทรัพย์ {debtToAssetRatio.toFixed(1)}%
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Charts Row */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <Card className="shadow-none xl:col-span-7">
            <CardHeader className="p-4 sm:p-5 pb-2">
              <CardTitle className="text-sm sm:text-base font-semibold">
                <span className="inline-flex items-center gap-1.5">แนวโน้มมูลค่าสุทธิ (6 เดือนล่าสุด)<HelpTip title="แนวโน้มมูลค่าสุทธิ" content="แสดงการเปลี่ยนแปลงของสินทรัพย์ หนี้สิน และมูลค่าสุทธิย้อนหลัง 6 เดือน เพื่อดูว่าฐานะการเงินเติบโตขึ้นต่อเนื่องหรือไม่" align="start" /></span>
              </CardTitle>
              <CardDescription className="text-xs">
                คำนวณจากยอดเงินสดในบัญชี พอร์ตสินทรัพย์ และหนี้สินคงเหลือย้อนหลัง
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 pt-2">
              {loadingData ? (
                <Skeleton className="h-[260px] w-full" />
              ) : (
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                    <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
                      <defs>
                        <linearGradient id="nwGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                      <XAxis
                        dataKey="label"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                        dy={6}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                        tickFormatter={formatAxisBaht}
                      />
                      <Tooltip
                        formatter={(value: any) => [formatBaht(Number(value), Number(value) < 0), "มูลค่าสุทธิ"]}
                        contentStyle={{
                          backgroundColor: "hsl(var(--card))",
                          color: "hsl(var(--foreground))",
                          borderRadius: "10px",
                          border: "1px solid hsl(var(--border))",
                          fontSize: "12px",
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="netWorth"
                        stroke="#10b981"
                        strokeWidth={2}
                        fill="url(#nwGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none xl:col-span-5">
            <CardHeader className="p-4 sm:p-5 pb-2">
              <CardTitle className="text-sm sm:text-base font-semibold">สัดส่วนสินทรัพย์</CardTitle>
              <CardDescription className="text-xs">
                การกระจายความมั่งคั่งในเงินสด พอร์ตลงทุน และลูกหนี้
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 pt-2">
              {loadingData ? (
                <Skeleton className="h-[260px] w-full" />
              ) : allocationData.length > 0 ? (
                <div className="space-y-4">
                  <div className="h-[175px] w-full">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                      <PieChart>
                        <Pie
                          data={allocationData}
                          cx="50%"
                          cy="50%"
                          innerRadius={50}
                          outerRadius={74}
                          paddingAngle={3}
                          dataKey="value"
                          stroke="none"
                        >
                          {allocationData.map((_entry, idx) => (
                            <Cell
                              key={idx}
                              fill={ALLOCATION_COLORS[idx % ALLOCATION_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value: any) => formatBaht(Number(value))}
                          contentStyle={{
                            backgroundColor: "hsl(var(--card))",
                            color: "hsl(var(--foreground))",
                            borderRadius: "10px",
                            border: "1px solid hsl(var(--border))",
                            fontSize: "12px",
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-1.5">
                    {allocationData.slice(0, 5).map((item, idx) => (
                      <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: ALLOCATION_COLORS[idx % ALLOCATION_COLORS.length] }}
                          />
                          <span className="truncate font-medium">{item.name}</span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                          <span className="text-muted-foreground">{item.share.toFixed(0)}%</span>
                          <span className="font-semibold min-w-[70px] text-right">
                            {formatBaht(item.value)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="h-[260px] flex items-center justify-center text-xs text-muted-foreground">
                  ยังไม่มีข้อมูลสินทรัพย์
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Portfolio Table */}
        <section>
          <Card className="shadow-none overflow-hidden">
            <CardHeader className="p-4 sm:p-5 pb-3 border-b border-border flex flex-row items-center justify-between gap-2 space-y-0">
              <div>
                <CardTitle className="text-sm sm:text-base font-semibold">
                  พอร์ตการลงทุนและสินทรัพย์ถือครอง
                </CardTitle>
                <CardDescription className="text-xs">
                  บันทึกหุ้น กองทุน ทองคำ คริปโต หรืออสังหาฯ เพื่ออัปเดตมูลค่าสุทธิให้แม่นยำ
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={openAddModal} className="h-8 text-xs gap-1.5 shrink-0">
                <PlusCircle className="w-3.5 h-3.5" />
                เพิ่มรายการ
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {loadingData ? (
                <div className="p-4 space-y-2.5">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : assets.length > 0 ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>สินทรัพย์</TableHead>
                        <TableHead>ประเภท</TableHead>
                        <TableHead className="text-right">ต้นทุน</TableHead>
                        <TableHead className="text-right">มูลค่าปัจจุบัน</TableHead>
                        <TableHead className="text-right">กำไร / ขาดทุน</TableHead>
                        <TableHead className="w-[90px] text-right">จัดการ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {assets.map((item) => {
                        const pnl = item.currentValue - item.costBasis;
                        const pnlPct = item.costBasis > 0 ? (pnl / item.costBasis) * 100 : 0;
                        return (
                          <TableRow key={item.id}>
                            <TableCell className="font-medium">
                              <div>{item.name}</div>
                              {item.note && (
                                <div className="text-[11px] text-muted-foreground">{item.note}</div>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge variant="secondary" className="text-[11px] font-normal">
                                {item.category}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right tabular-nums text-muted-foreground">
                              {formatBaht(item.costBasis)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums font-semibold">
                              {formatBaht(item.currentValue)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  pnl > 0
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : pnl < 0
                                      ? "text-rose-600 dark:text-rose-400"
                                      : "text-muted-foreground"
                                }`}
                              >
                                {pnl > 0 ? (
                                  <TrendingUp className="w-3.5 h-3.5" />
                                ) : pnl < 0 ? (
                                  <TrendingDown className="w-3.5 h-3.5" />
                                ) : null}
                                {formatBaht(pnl, true)}
                                {item.costBasis > 0 && (
                                  <span className="text-[11px] opacity-80">
                                    ({pnl >= 0 ? "+" : ""}{pnlPct.toFixed(1)}%)
                                  </span>
                                )}
                              </span>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                  onClick={() => openEditModal(item)}
                                  aria-label={`แก้ไข ${item.name}`}
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                  onClick={() => setAssetToDelete(item)}
                                  aria-label={`ลบ ${item.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="py-12 text-center text-muted-foreground flex flex-col items-center px-4">
                  <div className="w-11 h-11 rounded-full bg-muted flex items-center justify-center mb-2.5">
                    <Briefcase className="w-5 h-5 opacity-45" />
                  </div>
                  <p className="text-sm font-medium text-foreground mb-1">
                    ยังไม่มีรายการสินทรัพย์หรือการลงทุน
                  </p>
                  <p className="text-xs max-w-sm mb-3">
                    เพิ่มพอร์ตหุ้น กองทุนรวม ทองคำ หรือสินทรัพย์อื่นๆ เพื่อดูมูลค่าสุทธิและกำไรขาดทุนรวมในที่เดียว
                  </p>
                  <Button size="sm" variant="outline" onClick={openAddModal} className="gap-1.5 text-xs">
                    <PlusCircle className="w-3.5 h-3.5" />
                    เพิ่มสินทรัพย์รายการแรก
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Balance Sheet Summary */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="shadow-none">
            <CardHeader className="p-4 sm:p-5 pb-3">
              <CardTitle className="text-sm sm:text-base font-semibold text-emerald-600 dark:text-emerald-400">
                ฝั่งสินทรัพย์ (Assets)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 pt-0 space-y-2.5 text-sm">
              <div className="flex justify-between items-center py-1.5 border-b border-border/60">
                <span className="text-muted-foreground">เงินสดและเงินฝาก ({accounts.length} บัญชี)</span>
                <span className="font-semibold tabular-nums">{formatBaht(totalCash, totalCash < 0)}</span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-border/60">
                <span className="text-muted-foreground">พอร์ตการลงทุน / สินทรัพย์ ({assets.length} รายการ)</span>
                <span className="font-semibold tabular-nums">{formatBaht(totalInvestments)}</span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-border/60">
                <span className="text-muted-foreground">เงินให้ยืมที่รอรับคืน</span>
                <span className="font-semibold tabular-nums">{formatBaht(totalOutstandingLend)}</span>
              </div>
              <div className="flex justify-between items-center pt-1 font-bold">
                <span>รวมสินทรัพย์</span>
                <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatBaht(totalAssets)}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardHeader className="p-4 sm:p-5 pb-3">
              <CardTitle className="text-sm sm:text-base font-semibold text-rose-600 dark:text-rose-400">
                ฝั่งหนี้สินและส่วนสุทธิ (Liabilities & Equity)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 pt-0 space-y-2.5 text-sm">
              <div className="flex justify-between items-center py-1.5 border-b border-border/60">
                <span className="text-muted-foreground">หนี้สินคงเหลือ ({debts.length} รายการ)</span>
                <span className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                  {formatBaht(totalLiabilities)}
                </span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-border/60">
                <span className="text-muted-foreground">อัตราส่วนหนี้สินต่อสินทรัพย์</span>
                <span className="font-semibold tabular-nums">{debtToAssetRatio.toFixed(1)}%</span>
              </div>
              <div className="flex justify-between items-center pt-1 font-bold">
                <span>ความมั่งคั่งสุทธิ (Net Worth)</span>
                <span
                  className={`tabular-nums ${
                    netWorth >= 0 ? "text-foreground" : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {formatBaht(netWorth, netWorth < 0)}
                </span>
              </div>
            </CardContent>
          </Card>
        </section>
      </div>

      {/* Add / Edit Asset Dialog */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="w-[95vw] sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              {editingAsset ? "แก้ไขสินทรัพย์ / การลงทุน" : "เพิ่มสินทรัพย์ / การลงทุน"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              อัปเดตต้นทุนและมูลค่าปัจจุบันเพื่อคำนวณกำไรขาดทุนและมูลค่าสุทธิ
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveAsset} className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <Label className="text-xs">ชื่อสินทรัพย์</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="เช่น กองทุน S&P500, ทองคำแท่ง 2 บาท, หุ้น AAPL"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">ประเภทสินทรัพย์</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as AssetCategory)}>
                <SelectTrigger>
                  <SelectValue placeholder="เลือกประเภท" />
                </SelectTrigger>
                <SelectContent>
                  {ASSET_CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">ต้นทุน (บาท)</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={costBasis}
                  onChange={(e) => setCostBasis(e.target.value)}
                  placeholder="0"
                  required
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">มูลค่าปัจจุบัน (บาท)</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={currentValue}
                  onChange={(e) => setCurrentValue(e.target.value)}
                  placeholder="0"
                  required
                  className="tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">หมายเหตุ (ไม่บังคับ)</Label>
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น แพลตฟอร์มที่ถือครอง, สัดส่วนเป้าหมาย"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
                ยกเลิก
              </Button>
              <Button type="submit" size="sm" disabled={saving || !name.trim()}>
                {saving ? "กำลังบันทึก..." : editingAsset ? "บันทึกการแก้ไข" : "เพิ่มสินทรัพย์"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!assetToDelete} onOpenChange={(o) => !o && setAssetToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการลบสินทรัพย์</AlertDialogTitle>
            <AlertDialogDescription>
              ต้องการลบ “{assetToDelete?.name}” ออกจากพอร์ตหรือไม่?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteAsset}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              ลบรายการ
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
