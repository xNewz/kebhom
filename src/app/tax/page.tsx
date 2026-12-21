"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import type { Transaction } from "@/types";
import { isLendingIncome } from "@/types";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AppHeader } from "@/components/AppHeader";
import { HelpTip } from "@/components/HelpTip";
import {
  Calculator,
  AlertCircle,
  CheckCircle2,
  Wallet,
  Receipt,
  Percent,
  RotateCcw,
  Landmark,
  Lightbulb,
} from "lucide-react";

const TAX_BRACKETS = [
  { min: 0, limit: 150000, rate: 0, label: "0 – 150,000" },
  { min: 150000, limit: 300000, rate: 0.05, label: "150,001 – 300,000" },
  { min: 300000, limit: 500000, rate: 0.1, label: "300,001 – 500,000" },
  { min: 500000, limit: 750000, rate: 0.15, label: "500,001 – 750,000" },
  { min: 750000, limit: 1000000, rate: 0.2, label: "750,001 – 1,000,000" },
  { min: 1000000, limit: 2000000, rate: 0.25, label: "1,000,001 – 2,000,000" },
  { min: 2000000, limit: 5000000, rate: 0.3, label: "2,000,001 – 5,000,000" },
  { min: 5000000, limit: Infinity, rate: 0.35, label: "5,000,001 ขึ้นไป" },
] as const;

const DEDUCTION_PRESETS = [
  { label: "ส่วนตัว 60,000", mode: "set" as const, amount: 60000 },
  { label: "+ ประกันสังคม 9,000", mode: "add" as const, amount: 9000 },
  { label: "+ ประกันชีวิต 100,000", mode: "add" as const, amount: 100000 },
  { label: "+ กองทุนลดหย่อน 50,000", mode: "add" as const, amount: 50000 },
];

function formatBaht(value: number): string {
  return `฿${Math.max(0, Math.round(value)).toLocaleString("th-TH")}`;
}

export default function TaxCalculator() {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [dataSource, setDataSource] = useState<"manual" | "auto">("manual");

  const [salary, setSalary] = useState<string>("");
  const [salaryType, setSalaryType] = useState<"monthly" | "yearly">("monthly");
  const [otherIncome, setOtherIncome] = useState<string>("");
  const [maritalStatus, setMaritalStatus] = useState<"single" | "married">("single");
  const [deductions, setDeductions] = useState<string>("60000");

  useEffect(() => {
    if (!user) return;
    const qTxs = query(collection(db, "transactions"), where("userId", "==", user.uid));
    const unsub = onSnapshot(qTxs, (snapshot) => {
      const txs: Transaction[] = [];
      snapshot.forEach((docSnap) => {
        txs.push({ id: docSnap.id, ...docSnap.data() } as Transaction);
      });
      setTransactions(txs);
    });
    return () => unsub();
  }, [user]);

  const currentYear = new Date().getFullYear();

  const autoIncome = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            new Date(t.date).getFullYear() === currentYear &&
            t.type === "income" &&
            !isLendingIncome(t)
        )
        .reduce((acc, t) => acc + t.amount, 0),
    [transactions, currentYear]
  );

  const numSalary = Math.max(0, parseFloat(salary) || 0);
  const numOtherIncome = Math.max(0, parseFloat(otherIncome) || 0);
  const numDeductions = Math.max(0, parseFloat(deductions) || 0);

  const activeSalary = dataSource === "auto" ? 0 : numSalary;
  const activeOtherIncome = dataSource === "auto" ? autoIncome : numOtherIncome;

  const totalSalaryYearly =
    dataSource === "auto" ? 0 : salaryType === "monthly" ? activeSalary * 12 : activeSalary;
  const totalIncome = totalSalaryYearly + activeOtherIncome;

  const mustFile = useMemo(() => {
    const hasOther = activeOtherIncome > 0;
    if (maritalStatus === "single") {
      return hasOther ? totalIncome > 60000 : totalIncome > 120000;
    }
    return hasOther ? totalIncome > 120000 : totalIncome > 220000;
  }, [totalIncome, activeOtherIncome, maritalStatus]);

  const expenseDeduction = Math.min(totalIncome * 0.5, 100000);
  const totalDeducted = expenseDeduction + numDeductions;
  const netIncome = Math.max(0, totalIncome - totalDeducted);

  const taxCalculation = useMemo(() => {
    let tax = 0;
    let marginalRate = 0;
    let currentBracketMin = 0;
    const breakdown: { label: string; amount: number; rate: number; tax: number }[] = [];

    for (const b of TAX_BRACKETS) {
      if (netIncome > b.min) {
        const taxableInThisBracket = Math.min(netIncome - b.min, b.limit - b.min);
        const taxInThisBracket = taxableInThisBracket * b.rate;
        tax += taxInThisBracket;
        marginalRate = b.rate;
        currentBracketMin = b.min;

        breakdown.push({
          label: b.label,
          amount: taxableInThisBracket,
          rate: b.rate,
          tax: taxInThisBracket,
        });
      }
      if (netIncome <= b.limit) break;
    }

    if (breakdown.length === 0) {
      breakdown.push({
        label: TAX_BRACKETS[0].label,
        amount: 0,
        rate: 0,
        tax: 0,
      });
    }

    const effectiveRate = totalIncome > 0 ? (tax / totalIncome) * 100 : 0;
    const amountToLowerBracket =
      tax > 0 && currentBracketMin > 0 ? Math.max(0, netIncome - currentBracketMin) : 0;

    return { tax, breakdown, marginalRate, effectiveRate, amountToLowerBracket };
  }, [netIncome, totalIncome]);

  const handleReset = () => {
    setSalary("");
    setSalaryType("monthly");
    setOtherIncome("");
    setMaritalStatus("single");
    setDeductions("60000");
    setDataSource("manual");
  };

  const applyDeductionPreset = (mode: "set" | "add", amount: number) => {
    if (mode === "set") {
      setDeductions(String(amount));
    } else {
      setDeductions(String(numDeductions + amount));
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 md:pb-10 p-3 sm:p-4 md:p-8 transition-colors font-sans">
      <div className="w-full space-y-5 sm:space-y-6">
        <AppHeader
          title="คำนวณภาษีเงินได้"
          subtitle={`ประเมินภาษีเงินได้บุคคลธรรมดา ปีภาษี พ.ศ. ${currentYear + 543}`}
          icon={<Calculator className="w-4 h-4" />}
          actions={
            <div className="flex items-center gap-1.5">
              <Tabs value={dataSource} onValueChange={(v) => setDataSource(v as "manual" | "auto")}>
                <TabsList className="h-9">
                  <TabsTrigger value="manual" className="text-xs px-2.5">
                    กรอกเอง
                  </TabsTrigger>
                  <TabsTrigger value="auto" className="text-xs px-2.5">
                    ดึงจากระบบ ({currentYear})
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              <Button
                variant="outline"
                size="sm"
                onClick={handleReset}
                className="h-9 px-2.5 text-xs hidden sm:inline-flex"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                รีเซ็ต
              </Button>
            </div>
          }
        />

        {/* KPI Overview Strip */}
        <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">เงินได้รวมทั้งปี</span>
                <Wallet className="w-4 h-4 text-muted-foreground" />
              </div>
              <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                {formatBaht(totalIncome)}
              </div>
              <p className="text-xs text-muted-foreground tabular-nums truncate">
                เฉลี่ย {formatBaht(totalIncome / 12)} / เดือน
              </p>
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">เงินได้สุทธิ<HelpTip title="เงินได้สุทธิ" content="คำนวณจาก รายได้พึงประเมินรวม − ค่าใช้จ่าย − ค่าลดหย่อนทั้งหมด ยอดนี้คือฐานที่นำไปคำนวณภาษีเงินได้บุคคลธรรมดาแบบขั้นบันได" align="start" /></span>
                <Receipt className="w-4 h-4 text-muted-foreground" />
              </div>
              <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                {formatBaht(netIncome)}
              </div>
              <p className="text-xs text-muted-foreground tabular-nums truncate">
                หักค่าใช้จ่ายและลดหย่อน {formatBaht(totalDeducted)}
              </p>
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">ภาษีที่ต้องชำระ</span>
                <Landmark
                  className={`w-4 h-4 ${
                    taxCalculation.tax > 0 ? "text-amber-500" : "text-emerald-500"
                  }`}
                />
              </div>
              <div
                className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums ${
                  taxCalculation.tax > 0
                    ? "text-foreground"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {formatBaht(taxCalculation.tax)}
              </div>
              <p className="text-xs text-muted-foreground tabular-nums truncate">
                {taxCalculation.tax > 0
                  ? `เฉลี่ย ${formatBaht(taxCalculation.tax / 12)} / เดือน`
                  : "ได้รับการยกเว้นภาษี"}
              </p>
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">ฐานภาษีสูงสุด<HelpTip title="ฐานภาษีสูงสุด (Marginal Tax Rate)" content="อัตราภาษีในขั้นสูงสุดที่เงินได้สุทธิของคุณตกอยู่ ใช้ดูว่าทุก 1 บาทที่ลดหย่อนเพิ่มได้จะช่วยประหยัดภาษีได้กี่เปอร์เซ็นต์" align="end" /></span>
                <Percent className="w-4 h-4 text-muted-foreground" />
              </div>
              <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                {(taxCalculation.marginalRate * 100).toFixed(0)}%
              </div>
              <p className="text-xs text-muted-foreground tabular-nums truncate">
                อัตราภาษีแท้จริง {taxCalculation.effectiveRate.toFixed(1)}% ของรายได้
              </p>
            </CardContent>
          </Card>
        </section>

        {/* Filing Status Banner */}
        <Card
          className={`shadow-none border-l-[3px] ${
            mustFile ? "border-l-amber-500" : "border-l-emerald-500"
          }`}
        >
          <CardContent className="p-4 flex items-start gap-3">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                mustFile
                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {mustFile ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            </div>
            <div className="flex-1 min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-foreground">
                  {mustFile ? "ถึงเกณฑ์ต้องยื่นแบบแสดงรายการภาษี" : "ยังไม่ถึงเกณฑ์ขั้นต่ำที่ต้องยื่นภาษี"}
                </h2>
                <Badge
                  variant="outline"
                  className={`text-[11px] font-medium ${
                    mustFile
                      ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20"
                      : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                  }`}
                >
                  {mustFile ? "ต้องยื่นแบบ" : "ไม่ต้องยื่นแบบ"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {mustFile
                  ? "แม้คำนวณแล้วภาษีที่ต้องชำระเป็น ฿0 แต่หากมีรายได้ถึงเกณฑ์ตามกฎหมายยังคงต้องยื่นแบบแสดงรายการภายในกำหนด"
                  : "รายได้รวมทั้งปีของคุณยังไม่ถึงเกณฑ์ขั้นต่ำที่กรมสรรพากรกำหนดสำหรับสถานภาพที่เลือก"}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Main Content Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
          {/* Left: Inputs */}
          <div className="lg:col-span-5 space-y-4">
            <Card className="shadow-none">
              <CardHeader className="p-4 sm:p-5 pb-3 border-b border-border/70">
                <CardTitle className="text-base font-semibold">ข้อมูลรายได้และค่าลดหย่อน</CardTitle>
                <CardDescription className="text-xs">
                  กรอกรายได้ทั้งปีและรายการลดหย่อนเพื่อคำนวณภาษีแบบเรียลไทม์
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 space-y-4">
                {/* Salary */}
                <div
                  className={`space-y-2 transition-opacity ${
                    dataSource === "auto" ? "opacity-50 pointer-events-none" : ""
                  }`}
                >
                  <div className="flex justify-between items-center gap-2">
                    <Label className="text-xs font-medium">รายได้ประจำ (เงินเดือน)</Label>
                    <Select
                      value={salaryType}
                      onValueChange={(val) => setSalaryType(val as "monthly" | "yearly")}
                    >
                      <SelectTrigger className="h-7 w-[95px] text-xs bg-muted/40">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="monthly" className="text-xs">
                          ต่อเดือน
                        </SelectItem>
                        <SelectItem value="yearly" className="text-xs">
                          ต่อปี
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                      ฿
                    </span>
                    <Input
                      type="number"
                      min={0}
                      placeholder="0"
                      value={dataSource === "auto" ? 0 : salary}
                      onChange={(e) => setSalary(e.target.value)}
                      className="pl-8 h-10 text-sm tabular-nums"
                      disabled={dataSource === "auto"}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground text-right tabular-nums">
                    รวมทั้งปี: {formatBaht(totalSalaryYearly)}
                  </p>
                </div>

                {/* Other Income */}
                <div
                  className={`space-y-2 transition-opacity ${
                    dataSource === "auto" ? "pointer-events-none" : ""
                  }`}
                >
                  <Label className="text-xs font-medium">
                    รายได้ทางอื่น (ฟรีแลนซ์ ค้าขาย โบนัส ฯลฯ)
                  </Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                      ฿
                    </span>
                    <Input
                      type="number"
                      min={0}
                      placeholder="0"
                      value={dataSource === "auto" ? Math.round(autoIncome) : otherIncome}
                      onChange={(e) => setOtherIncome(e.target.value)}
                      className={`pl-8 pr-14 h-10 text-sm tabular-nums ${
                        dataSource === "auto"
                          ? "bg-primary/5 border-primary/30 text-primary font-semibold"
                          : ""
                      }`}
                      disabled={dataSource === "auto"}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">
                      / ปี
                    </span>
                  </div>
                  {dataSource === "auto" && (
                    <p className="text-[11px] text-primary font-medium">
                      ดึงยอดรายรับรวมจากธุรกรรมปี {currentYear} อัตโนมัติ (ไม่รวมเงินรับคืนหนี้)
                    </p>
                  )}
                </div>

                {/* Marital Status */}
                <div className="space-y-2">
                  <Label className="text-xs font-medium">สถานภาพ (ใช้เช็คเกณฑ์ยื่นภาษี)</Label>
                  <Select
                    value={maritalStatus}
                    onValueChange={(val) => setMaritalStatus(val as "single" | "married")}
                  >
                    <SelectTrigger className="h-10 text-xs sm:text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="single" className="text-xs sm:text-sm">
                        โสด / ยื่นแยก
                      </SelectItem>
                      <SelectItem value="married" className="text-xs sm:text-sm">
                        สมรส (ยื่นรวม)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Deductions */}
                <div className="space-y-2">
                  <Label className="text-xs font-medium">รวมค่าลดหย่อนภาษีทั้งปี</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                      ฿
                    </span>
                    <Input
                      type="number"
                      min={0}
                      value={deductions}
                      onChange={(e) => setDeductions(e.target.value)}
                      className="pl-8 h-10 text-sm tabular-nums"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {DEDUCTION_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => applyDeductionPreset(preset.mode, preset.amount)}
                        className="text-[11px] px-2 py-1 rounded-md border border-border bg-muted/30 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    ค่าเริ่มต้น 60,000 บาท (ลดหย่อนส่วนตัว) กดปุ่มด้านบนเพื่อบวกเพิ่มอย่างรวดเร็วได้
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right: Summary Waterfall & Bracket Table */}
          <div className="lg:col-span-7 space-y-4">
            {/* Calculation Waterfall */}
            <Card className="shadow-none">
              <CardHeader className="p-4 sm:p-5 pb-3">
                <CardTitle className="text-base font-semibold">สรุปการคำนวณเงินได้สุทธิ</CardTitle>
                <CardDescription className="text-xs">
                  หักค่าใช้จ่ายเหมา 50% (ไม่เกิน ฿100,000) และค่าลดหย่อนที่ระบุ
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 pt-0">
                <div className="divide-y divide-border/70 text-sm">
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">เงินได้พึงประเมินรวมทั้งปี</span>
                    <span className="font-semibold tabular-nums">{formatBaht(totalIncome)}</span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">หัก ค่าใช้จ่าย (50% สูงสุด 100,000)</span>
                    <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                      -{formatBaht(expenseDeduction)}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">หัก ค่าลดหย่อนรวม</span>
                    <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                      -{formatBaht(numDeductions)}
                    </span>
                  </div>
                  <div className="pt-3 pb-1 flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">เงินได้สุทธิที่นำไปคำนวณภาษี</span>
                    <span className="text-base font-bold tabular-nums text-foreground">
                      {formatBaht(netIncome)}
                    </span>
                  </div>
                </div>

                {taxCalculation.tax > 0 && taxCalculation.amountToLowerBracket > 0 && (
                  <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 p-3 flex items-start gap-2.5 text-xs">
                    <Lightbulb className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <p className="text-muted-foreground leading-relaxed">
                      หากลดหย่อนเพิ่มอีก{" "}
                      <span className="font-semibold text-foreground tabular-nums">
                        {formatBaht(taxCalculation.amountToLowerBracket)}
                      </span>{" "}
                      จะช่วยลดฐานภาษีสูงสุดของคุณลงจาก{" "}
                      <span className="font-semibold text-foreground tabular-nums">
                        {(taxCalculation.marginalRate * 100).toFixed(0)}%
                      </span>{" "}
                      และประหยัดภาษีได้ราว{" "}
                      <span className="font-semibold text-primary tabular-nums">
                        {formatBaht(taxCalculation.amountToLowerBracket * taxCalculation.marginalRate)}
                      </span>
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Tax Brackets Table */}
            <Card className="shadow-none overflow-hidden">
              <CardHeader className="p-4 sm:p-5 pb-2">
                <CardTitle className="text-base font-semibold inline-flex items-center gap-1.5">ตารางคำนวณภาษีแบบขั้นบันได<HelpTip title="ภาษีแบบขั้นบันได" content="ภาษีไทยคิดเป็นช่วงรายได้ (0%–35%) ไม่ได้นำฐานสูงสุดไปคูณรายได้ทั้งหมด โดยเงินได้สุทธิ 150,000 บาทแรกได้รับยกเว้นภาษี" align="start" /></CardTitle>
                <CardDescription className="text-xs">
                  แสดงอัตราภาษีและยอดภาษีในแต่ละช่วงเงินได้สุทธิ
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="h-10 px-4 sm:px-5 text-xs">ช่วงเงินได้สุทธิ (บาท)</TableHead>
                      <TableHead className="h-10 px-3 text-right text-xs">อัตรา</TableHead>
                      <TableHead className="h-10 px-3 text-right text-xs">เงินได้ในขั้นนี้</TableHead>
                      <TableHead className="h-10 px-4 sm:px-5 text-right text-xs">ภาษีขั้นนี้</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {taxCalculation.breakdown.map((b, i) => (
                      <TableRow key={i} className={b.tax > 0 ? "bg-primary/[0.04]" : ""}>
                        <TableCell className="py-2.5 px-4 sm:px-5 text-xs sm:text-sm whitespace-nowrap tabular-nums">
                          {b.label}
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-right text-xs sm:text-sm tabular-nums text-muted-foreground">
                          {b.rate === 0 ? "ยกเว้น" : `${(b.rate * 100).toFixed(0)}%`}
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-right text-xs sm:text-sm font-medium tabular-nums">
                          {formatBaht(b.amount)}
                        </TableCell>
                        <TableCell
                          className={`py-2.5 px-4 sm:px-5 text-right text-xs sm:text-sm font-semibold tabular-nums ${
                            b.tax > 0 ? "text-primary" : "text-muted-foreground"
                          }`}
                        >
                          {formatBaht(b.tax)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={3} className="py-3 px-4 sm:px-5 font-semibold text-xs sm:text-sm">
                        รวมภาษีเงินได้ที่ต้องชำระ
                      </TableCell>
                      <TableCell className="py-3 px-4 sm:px-5 text-right font-bold text-sm sm:text-base tabular-nums text-primary">
                        {formatBaht(taxCalculation.tax)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </CardContent>
            </Card>
          </div>
        </section>
      </div>
    </div>
  );
}
