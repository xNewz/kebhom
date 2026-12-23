"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { useFinanceData } from "@/contexts/FinanceDataContext";
import { db } from "@/lib/firebase";
import { deleteDoc, doc, updateDoc } from "firebase/firestore";
import type { Subscription } from "@/types";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { BillPaymentButton } from "@/components/BillPaymentButton";
import { SubscriptionModal } from "@/components/SubscriptionModal";
import { AppHeader } from "@/components/AppHeader";
import { HelpTip } from "@/components/HelpTip";
import { billPreview, displayBillDate } from "@/lib/cycle";
import {subscriptionIcons as ICONS} from "@/components/subscriptionOptions";
import { toast } from "sonner";
import {
  PlusCircle,
  MoreVertical,
  Edit2,
  Trash2,
  Calendar,
  CreditCard,
  MonitorPlay,
  CalendarClock,
  Zap,
  Wallet,
  CheckCircle2,
  PauseCircle,
  Clock,
} from "lucide-react";

type SubFilter = "all" | "active" | "paused";
type SubSort = "next_billing" | "amount_desc" | "name";

interface EnrichedSubscription extends Subscription {
  accountName: string;
  diffDays: number;
  monthlyEquivalent: number;
}

function formatBaht(value: number): string {
  return `฿${Math.max(0, Math.round(value)).toLocaleString("th-TH")}`;
}

export default function SubscriptionsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  const { subscriptions, accounts, ready } = useFinanceData();
  const loadingData = !(ready.subscriptions && ready.accounts);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [subToEdit, setSubToEdit] = useState<Subscription | undefined>(undefined);
  const [subToDelete, setSubToDelete] = useState<EnrichedSubscription | null>(null);

  const [filter, setFilter] = useState<SubFilter>("all");
  const [sortBy, setSortBy] = useState<SubSort>("next_billing");



  const confirmDelete = async () => {
    if (!subToDelete) return;
    try {
      await deleteDoc(doc(db, "subscriptions", subToDelete.id));
      toast.success(`ลบรายการ “${subToDelete.name}” สำเร็จ`);
    } catch (error) {
      toast.error("ไม่สามารถลบรายการได้");
      console.error(error);
    } finally {
      setSubToDelete(null);
    }
  };

  const handleToggleActive = async (sub: Subscription) => {
    try {
      await updateDoc(doc(db, "subscriptions", sub.id), {
        isActive: !sub.isActive,
      });
      toast.success(sub.isActive ? "พักใช้งานชั่วคราวแล้ว" : "เปิดใช้งานเรียบร้อยแล้ว");
    } catch (error) {
      toast.error("ไม่สามารถเปลี่ยนสถานะได้");
      console.error(error);
    }
  };

  const openEdit = (sub: Subscription) => {
    setSubToEdit(sub);
    setIsModalOpen(true);
  };

  const {
    enrichedSubs,
    monthlyTotal,
    yearlyTotal,
    activeCount,
    pausedCount,
    monthlyCycleCount,
    yearlyCycleCount,
    upcoming7DaysCount,
    upcoming7DaysTotal,
  } = useMemo(() => {
    const today = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Bangkok"}).format(new Date());
    const accMap = new Map(accounts.map((a) => [a.id, a.name]));

    const enriched: EnrichedSubscription[] = subscriptions.map((sub) => {
      const diffDays = (Date.parse(sub.nextBillingDate.slice(0,10))-Date.parse(today))/86400000;
      const monthlyEquivalent = sub.cycle === "monthly" ? sub.amount : sub.amount / 12;

      return {
        ...sub,
        accountName: accMap.get(sub.accountId) || "ไม่ระบุบัญชี",
        diffDays,
        monthlyEquivalent,
      };
    });

    const activeSubs = enriched.filter((s) => s.isActive);
    const monthlySum = activeSubs.reduce((sum, s) => sum + s.monthlyEquivalent, 0);
    const yearlySum = activeSubs.reduce(
      (sum, s) => sum + (s.cycle === "yearly" ? s.amount : s.amount * 12),
      0
    );
    const upcoming7 = activeSubs.filter((s) => s.diffDays >= 0 && s.diffDays <= 7);

    return {
      enrichedSubs: enriched,
      monthlyTotal: monthlySum,
      yearlyTotal: yearlySum,
      activeCount: activeSubs.length,
      pausedCount: enriched.length - activeSubs.length,
      monthlyCycleCount: activeSubs.filter((s) => s.cycle === "monthly").length,
      yearlyCycleCount: activeSubs.filter((s) => s.cycle === "yearly").length,
      upcoming7DaysCount: upcoming7.length,
      upcoming7DaysTotal: upcoming7.reduce((sum, s) => sum + s.amount, 0),
    };
  }, [subscriptions, accounts]);

  const displayedSubs = useMemo(() => {
    const filtered = enrichedSubs.filter((s) => {
      if (filter === "active") return s.isActive;
      if (filter === "paused") return !s.isActive;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "next_billing") {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return a.diffDays - b.diffDays;
      }
      if (sortBy === "amount_desc") {
        return b.monthlyEquivalent - a.monthlyEquivalent;
      }
      return a.name.localeCompare(b.name, "th");
    });
  }, [enrichedSubs, filter, sortBy]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
        กำลังโหลด...
      </div>
    );
  }

  const headerSubtitle =
    !loadingData && enrichedSubs.length > 0
      ? `ใช้งานอยู่ ${activeCount} รายการ · ทั้งหมด ${enrichedSubs.length} รายการ`
      : "ติดตามบิลรายเดือนและรายปี แล้วกดจ่ายเมื่อชำระจริง";

  return (
    <div className="min-h-screen bg-background text-foreground p-3 sm:p-4 md:p-8 font-sans pb-24 md:pb-10">
      <div className="w-full space-y-5 sm:space-y-6">
        <AppHeader
          title="รายจ่ายประจำ"
          help="เพิ่มรายการที่จ่ายซ้ำ เช่น ค่าเช่าห้อง เลือกบัญชีและวันเริ่มครั้งเดียว เมื่อชำระแล้ว กด “จ่าย” และกรอกยอดจริง ระบบจะบันทึกเฉพาะงวดที่ยืนยัน ไม่มีการโอนเงินจริง"
          subtitle={headerSubtitle}
          icon={<MonitorPlay className="w-4 h-4" />}
          actions={
            <Button
              onClick={() => {
                setSubToEdit(undefined);
                setIsModalOpen(true);
              }}
              size="sm"
              className="gap-1.5 h-9"
              data-tour="subs-add"
            >
              <PlusCircle className="w-4 h-4" />
              <span className="hidden sm:inline">เพิ่มรายการ</span>
              <span className="sm:hidden">เพิ่ม</span>
            </Button>
          }
        />

        {/* KPI Overview Strip */}
        <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4" data-tour="subs-kpi">
          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">เฉลี่ยต่อเดือน<HelpTip title="รายจ่ายประจำเฉลี่ยต่อเดือน" content="รวมยอดรายเดือนกับยอดรายปีที่หาร 12 แล้ว เช่น บิลปีละ 1,200 บาท คิดเฉลี่ยเดือนละ 100 บาท ยอดจริงจะบันทึกเมื่อยืนยันการจ่าย" align="start" /></span>
                <Wallet className="w-4 h-4 text-primary" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-primary">
                    {formatBaht(monthlyTotal)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    รายเดือน {monthlyCycleCount} · รายปี {yearlyCycleCount}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">ประมาณการต่อปี<HelpTip title="ประมาณการต่อปี" content="ยอดรายจ่ายประจำรวมตลอด 12 เดือนหากยังใช้งานทุกรายการที่เปิดอยู่ต่อเนื่อง ช่วยเห็นต้นทุนแฝงระยะยาว" align="center" /></span>
                <Calendar className="w-4 h-4 text-muted-foreground" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                    {formatBaht(yearlyTotal)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    เฉลี่ย {formatBaht(yearlyTotal / 365)} / วัน
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">ครบกำหนดใน 7 วัน<HelpTip title="ครบกำหนดใน 7 วัน" content="รวมบิลที่เปิดใช้งานและถึงกำหนดตั้งแต่วันนี้ถึงอีก 7 วัน ใช้ตรวจเงินในบัญชีก่อนถึงวันชำระ" align="end" /></span>
                <CalendarClock
                  className={`w-4 h-4 ${
                    upcoming7DaysCount > 0 ? "text-amber-500" : "text-muted-foreground"
                  }`}
                />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                    {formatBaht(upcoming7DaysTotal)}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    {upcoming7DaysCount > 0
                      ? `${upcoming7DaysCount} รายการที่ใกล้ครบกำหนด`
                      : "ไม่มีรายการใน 7 วันนี้"}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">สถานะรายการ<HelpTip title="สถานะรายการ" content="รายการที่พักจะหยุดเตือนและกันเงิน ก่อนเปิดอีกครั้งให้ตรวจวันครบกำหนดของงวดที่ยังไม่ได้จ่าย" /></span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
              {loadingData ? (
                <Skeleton className="h-8 w-2/3" />
              ) : (
                <>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                      {activeCount}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      / {enrichedSubs.length} ใช้งานอยู่
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    {pausedCount > 0 ? `พักใช้งาน ${pausedCount} รายการ` : "เปิดใช้งานครบทุกรายการ"}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Filter & Sort Toolbar */}
        {!loadingData && enrichedSubs.length > 0 && (
          <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5" data-tour="subs-toolbar">
            <Tabs value={filter} onValueChange={(v) => setFilter(v as SubFilter)}>
              <TabsList className="h-9">
                <TabsTrigger value="all" className="text-xs px-3">
                  ทั้งหมด ({enrichedSubs.length})
                </TabsTrigger>
                <TabsTrigger value="active" className="text-xs px-3">
                  ใช้งานอยู่ ({activeCount})
                </TabsTrigger>
                <TabsTrigger value="paused" className="text-xs px-3">
                  พักใช้งาน ({pausedCount})
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground hidden sm:inline">เรียงตาม</span>
              <HelpTip title="กรองและเรียงรายการ" content="กรองรายการที่เปิดใช้หรือพักไว้ แล้วเรียงตามวันตัดบิล จำนวนเงิน หรือชื่อ ยอดสรุปด้านบนยังคิดจากทุกรายการที่เปิดใช้" />
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as SubSort)}>
                <SelectTrigger className="w-[165px] h-9 bg-background text-xs">
                  <SelectValue placeholder="เรียงตาม" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="next_billing">ใกล้ครบกำหนดที่สุด</SelectItem>
                  <SelectItem value="amount_desc">ยอดเงินสูงสุด</SelectItem>
                  <SelectItem value="name">ชื่อรายการ (ก–ฮ)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </section>
        )}

        {/* Subscriptions List */}
        <section data-tour="subs-list">
          {loadingData ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-44 w-full rounded-xl" />
              ))}
            </div>
          ) : displayedSubs.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {displayedSubs.map((sub) => {
                const Icon = sub.icon && ICONS[sub.icon] ? ICONS[sub.icon] : CreditCard;
                const isUrgent = sub.isActive && sub.diffDays <= 3;

                return (
                  <Card
                    key={sub.id}
                    className={`shadow-none overflow-hidden relative flex flex-col justify-between transition-opacity ${
                      !sub.isActive ? "opacity-65" : ""
                    }`}
                  >
                    <div
                      className="absolute top-0 left-0 w-1 h-full"
                      style={{ backgroundColor: sub.color || "#10b981" }}
                    />

                    <CardContent className="p-4 pl-5 space-y-3.5">
                      {/* Header Row */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                            style={{ backgroundColor: `${sub.color || "#10b981"}1a` }}
                          >
                            <Icon className="w-5 h-5" style={{ color: sub.color || "#10b981" }} />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <h3 className="font-semibold text-sm sm:text-base leading-snug truncate">
                              {sub.name}
                            </h3>
                            <p className="text-xs text-muted-foreground truncate">
                              {sub.accountName}
                            </p>
                          </div>
                        </div>

                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 shrink-0 text-muted-foreground -mr-1 -mt-1"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openEdit(sub)} className="cursor-pointer">
                              <Edit2 className="w-4 h-4 mr-2" /> แก้ไขรายการ
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleToggleActive(sub)}
                              className="cursor-pointer"
                            >
                              <Zap className="w-4 h-4 mr-2" />{" "}
                              {sub.isActive ? "พักใช้งาน" : "เปิดใช้งาน"}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => setSubToDelete(sub)}
                              className="cursor-pointer text-destructive focus:text-destructive"
                            >
                              <Trash2 className="w-4 h-4 mr-2" /> ลบรายการ
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>

                      {/* Pricing & Billing Status */}
                      <div className="flex items-end justify-between gap-2 pt-1">
                        <div>
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
                              {formatBaht(sub.amount)}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              / {sub.cycle === "monthly" ? "เดือน" : "ปี"}
                            </span>
                          </div>
                          {sub.cycle === "yearly" && (
                            <p className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                              เฉลี่ย {formatBaht(sub.monthlyEquivalent)} / เดือน
                            </p>
                          )}
                        </div>

                        {sub.isActive ? (
                          <Badge
                            variant="outline"
                            className={`text-[11px] font-medium tabular-nums shrink-0 ${
                              isUrgent
                                ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
                                : sub.diffDays <= 7
                                  ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20"
                                  : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {sub.diffDays === 0
                              ? "ครบกำหนดวันนี้"
                              : sub.diffDays < 0
                                ? `เลยกำหนด ${Math.abs(sub.diffDays)} วัน`
                                : `อีก ${sub.diffDays} วัน`}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[11px] font-medium shrink-0">
                            <PauseCircle className="w-3 h-3 mr-1" />
                            พักใช้งาน
                          </Badge>
                        )}
                      </div>
                    </CardContent>

                    {sub.isActive && <details className="pl-5 pr-4 pb-3 text-xs text-muted-foreground">
                      <summary className="cursor-pointer">ดูอีก 3 รอบหลังจากรอบถัดไป</summary>
                      <div className="mt-2 flex flex-wrap gap-2 tabular-nums">
                        {billPreview(sub.nextBillingDate,sub.cycle==="yearly",sub.billingDay||Number(sub.nextBillingDate.slice(8,10))).map(d=><span key={d} className="rounded-md bg-muted px-2 py-1">{displayBillDate(d)}</span>)}
                      </div>
                    </details>}
                    {sub.isActive && <div className="px-4 pb-3 flex items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">บันทึกเมื่อจ่ายจริง</span>
                      <BillPaymentButton key={sub.nextBillingDate} id={sub.id} due={sub.nextBillingDate}/>
                    </div>}
                    {/* Footer */}
                    <div className="pl-5 pr-4 py-2.5 border-t border-border/60 bg-muted/10 flex items-center justify-between gap-2">
                      <div className="text-[11px] text-muted-foreground flex items-center gap-1 min-w-0">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          รอบถัดไป {displayBillDate(sub.nextBillingDate)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] text-muted-foreground">
                          {sub.isActive ? "ใช้งาน" : "พัก"}
                        </span>
                        <Switch
                          checked={sub.isActive}
                          onCheckedChange={() => handleToggleActive(sub)}
                          aria-label={`สลับสถานะ ${sub.name}`}
                        />
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : enrichedSubs.length > 0 ? (
            <Card className="shadow-none border-dashed">
              <CardContent className="py-12 flex flex-col items-center justify-center text-center text-muted-foreground gap-1.5">
                <CheckCircle2 className="w-8 h-8 opacity-30" />
                <p className="text-sm font-medium text-foreground">ไม่มีรายการในหมวดนี้</p>
                <p className="text-xs">ลองสลับตัวกรองด้านบนเพื่อดูรายการทั้งหมด</p>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-dashed shadow-none">
              <CardContent className="flex flex-col items-center justify-center py-14 px-6 text-muted-foreground text-center">
                <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-3">
                  <MonitorPlay className="w-6 h-6 opacity-40" />
                </div>
                <h3 className="font-semibold text-base mb-1 text-foreground">
                  ยังไม่มีรายการรายจ่ายประจำ
                </h3>
                <p className="text-xs sm:text-sm max-w-md mx-auto mb-4">
                  เพิ่มรายการที่ต้องจ่ายเป็นประจำทุกเดือนหรือทุกปี เช่น ค่าเช่าห้อง ค่าน้ำ ค่าไฟ หรือเบี้ยประกัน เพื่อให้ระบบช่วยติดตามรอบบิลให้อัตโนมัติ
                </p>
                <Button
                  onClick={() => {
                    setSubToEdit(undefined);
                    setIsModalOpen(true);
                  }}
                  size="sm"
                  className="gap-1.5"
                >
                  <PlusCircle className="w-4 h-4" />
                  เพิ่มรายการแรก
                </Button>
              </CardContent>
            </Card>
          )}
        </section>
      </div>

      <SubscriptionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        existingSubscription={subToEdit}
        accounts={accounts}
      />

      <AlertDialog open={!!subToDelete} onOpenChange={(open) => !open && setSubToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการลบรายจ่ายประจำ</AlertDialogTitle>
            <AlertDialogDescription>
              ต้องการลบรายการ “{subToDelete?.name}” หรือไม่? ระบบจะหยุดติดตามบิลนี้ รายจ่ายที่บันทึกไว้จะยังอยู่
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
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
