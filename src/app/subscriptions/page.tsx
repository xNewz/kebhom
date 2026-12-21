"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase";
import { collection, query, where, onSnapshot, deleteDoc, doc, orderBy, updateDoc } from "firebase/firestore";
import type { Subscription, Account } from "@/types";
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
import { SubscriptionModal } from "@/components/SubscriptionModal";
import { AppHeader } from "@/components/AppHeader";
import { HelpTip } from "@/components/HelpTip";
import { formatThaiDate } from "@/lib/utils";
import { toast } from "sonner";
import {
  PlusCircle,
  MoreVertical,
  Edit2,
  Trash2,
  Calendar,
  CreditCard,
  MonitorPlay,
  Music,
  Wifi,
  Dumbbell,
  Shield,
  Zap,
  Sparkles,
  CalendarClock,
  Wallet,
  CheckCircle2,
  PauseCircle,
  Clock,
} from "lucide-react";

const ICONS: Record<string, React.ElementType> = {
  MonitorPlay,
  Music,
  Wifi,
  Dumbbell,
  CreditCard,
  Shield,
  Zap,
  Sparkles,
};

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

  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [subToEdit, setSubToEdit] = useState<Subscription | undefined>(undefined);
  const [subToDelete, setSubToDelete] = useState<EnrichedSubscription | null>(null);

  const [filter, setFilter] = useState<SubFilter>("all");
  const [sortBy, setSortBy] = useState<SubSort>("next_billing");

  useEffect(() => {
    if (!user) return;

    const qSubs = query(collection(db, "subscriptions"), where("userId", "==", user.uid));
    const unsubSubs = onSnapshot(qSubs, (snapshot) => {
      const subs: Subscription[] = [];
      snapshot.forEach((docSnap) => subs.push({ id: docSnap.id, ...docSnap.data() } as Subscription));
      setSubscriptions(subs);
    });

    const qAccs = query(
      collection(db, "accounts"),
      where("userId", "==", user.uid),
      orderBy("createdAt", "asc")
    );
    const unsubAccs = onSnapshot(qAccs, (snapshot) => {
      const accs: Account[] = [];
      snapshot.forEach((docSnap) => accs.push({ id: docSnap.id, ...docSnap.data() } as Account));
      setAccounts(accs);
      setLoadingData(false);
    });

    return () => {
      unsubSubs();
      unsubAccs();
    };
  }, [user]);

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
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const accMap = new Map(accounts.map((a) => [a.id, a.name]));

    const enriched: EnrichedSubscription[] = subscriptions.map((sub) => {
      const nextDate = new Date(sub.nextBillingDate);
      const nextStart = new Date(
        nextDate.getFullYear(),
        nextDate.getMonth(),
        nextDate.getDate()
      ).getTime();
      const diffDays = Math.ceil((nextStart - today.getTime()) / 86400000);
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
      : "จัดการรายการตัดบิลรายเดือนและรายปีอัตโนมัติ";

  return (
    <div className="min-h-screen bg-background text-foreground p-3 sm:p-4 md:p-8 font-sans pb-24 md:pb-10">
      <div className="w-full space-y-5 sm:space-y-6">
        <AppHeader
          title="รายจ่ายประจำ"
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
            >
              <PlusCircle className="w-4 h-4" />
              <span className="hidden sm:inline">เพิ่มรายการ</span>
              <span className="sm:hidden">เพิ่ม</span>
            </Button>
          }
        />

        {/* KPI Overview Strip */}
        <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">เฉลี่ยต่อเดือน<HelpTip title="ค่าสมาชิกเฉลี่ยต่อเดือน" content="ค่าใช้จ่ายสมาชิกทั้งหมดที่แปลงเป็นต้นทุนเฉลี่ยต่อเดือน (รายการรายปีจะถูกหาร 12 และรายสัปดาห์จะคูณ 4.33)" align="start" /></span>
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
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">ประมาณการต่อปี<HelpTip title="ประมาณการต่อปี" content="ยอดค่าบริการสมาชิกรวมตลอด 12 เดือนหากยังใช้งานทุกรายการที่เปิดอยู่ต่อเนื่อง ช่วยเห็นต้นทุนแฝงระยะยาว" align="center" /></span>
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
                <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1">ตัดบิลใน 7 วัน<HelpTip title="ตัดบิลใน 7 วัน" content="จำนวนและยอดรวมของค่าบริการที่จะถึงกำหนดตัดบัตรหรือชำระเงินภายใน 7 วันข้างหน้า" align="end" /></span>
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
                      ? `${upcoming7DaysCount} รายการที่ใกล้ตัดบิล`
                      : "ไม่มีรายการใน 7 วันนี้"}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">สถานะรายการ</span>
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
          <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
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
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as SubSort)}>
                <SelectTrigger className="w-[165px] h-9 bg-background text-xs">
                  <SelectValue placeholder="เรียงตาม" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="next_billing">ใกล้ตัดบิลที่สุด</SelectItem>
                  <SelectItem value="amount_desc">ยอดเงินสูงสุด</SelectItem>
                  <SelectItem value="name">ชื่อรายการ (ก–ฮ)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </section>
        )}

        {/* Subscriptions List */}
        <section>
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
                              ? "ตัดบิลวันนี้"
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

                    {/* Footer */}
                    <div className="pl-5 pr-4 py-2.5 border-t border-border/60 bg-muted/10 flex items-center justify-between gap-2">
                      <div className="text-[11px] text-muted-foreground flex items-center gap-1 min-w-0">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          รอบถัดไป {formatThaiDate(sub.nextBillingDate, "d MMM yy")}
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
                  เพิ่มรายการที่ต้องจ่ายเป็นประจำทุกเดือนหรือทุกปี เช่น ค่าเน็ต ค่าสตรีมมิ่ง หรือค่าสมาชิก เพื่อให้ระบบช่วยติดตามรอบบิลให้อัตโนมัติ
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
              ต้องการลบรายการ “{subToDelete?.name}” หรือไม่? ระบบจะหยุดติดตามและไม่สร้างรายการตัดบิลให้อัตโนมัติอีกต่อไป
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
