"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase";
import { collection, query, where, onSnapshot, deleteDoc, doc, orderBy, updateDoc } from "firebase/firestore";
import type { Subscription, Account } from "@/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PlusCircle, ArrowLeft, MoreVertical, Edit2, Trash2, Calendar, CreditCard, MonitorPlay, Music, Wifi, Dumbbell, Shield, Zap, Sparkles } from "lucide-react";
import { SubscriptionModal } from "@/components/SubscriptionModal";
import { AppHeader } from "@/components/AppHeader";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const ICONS = {
  MonitorPlay,
  Music,
  Wifi,
  Dumbbell,
  CreditCard,
  Shield,
  Zap,
  Sparkles,
} as Record<string, any>;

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

  useEffect(() => {
    if (!user) return;

    const qSubs = query(collection(db, "subscriptions"), where("userId", "==", user.uid));
    const unsubSubs = onSnapshot(qSubs, (snapshot) => {
      const subs: Subscription[] = [];
      snapshot.forEach((doc) => subs.push({ id: doc.id, ...doc.data() } as Subscription));
      setSubscriptions(subs.sort((a, b) => new Date(a.nextBillingDate).getTime() - new Date(b.nextBillingDate).getTime()));
    });

    const qAccs = query(collection(db, "accounts"), where("userId", "==", user.uid), orderBy("createdAt", "asc"));
    const unsubAccs = onSnapshot(qAccs, (snapshot) => {
      const accs: Account[] = [];
      snapshot.forEach((doc) => accs.push({ id: doc.id, ...doc.data() } as Account));
      setAccounts(accs);
      setLoadingData(false);
    });

    return () => {
      unsubSubs();
      unsubAccs();
    };
  }, [user]);

  const handleDelete = async (id: string) => {
    if (confirm("คุณแน่ใจหรือไม่ว่าต้องการลบรายการนี้?")) {
      try {
        await deleteDoc(doc(db, "subscriptions", id));
        toast.success("ลบรายการสำเร็จ");
      } catch (error) {
        toast.error("ไม่สามารถลบรายการได้");
      }
    }
  };

  const handleToggleActive = async (sub: Subscription) => {
    try {
      await updateDoc(doc(db, "subscriptions", sub.id), {
        isActive: !sub.isActive
      });
      toast.success(sub.isActive ? "ปิดใช้งานสำเร็จ" : "เปิดใช้งานสำเร็จ");
    } catch (error) {
      toast.error("ไม่สามารถเปลี่ยนสถานะได้");
    }
  };

  const openEdit = (sub: Subscription) => {
    setSubToEdit(sub);
    setIsModalOpen(true);
  };

  const monthlyTotal = subscriptions
    .filter(s => s.isActive)
    .reduce((acc, s) => acc + (s.cycle === 'monthly' ? s.amount : s.amount / 12), 0);

  const yearlyTotal = subscriptions
    .filter(s => s.isActive)
    .reduce((acc, s) => acc + (s.cycle === 'yearly' ? s.amount : s.amount * 12), 0);

  if (loading || !user) return <div className="min-h-screen flex items-center justify-center">Loading...</div>;

  return (
    <div className="min-h-screen bg-background text-foreground p-3 sm:p-4 md:p-8 font-sans pb-24 md:pb-10">
      <div className="max-w-4xl mx-auto space-y-5 sm:space-y-6">
        
        <AppHeader
          title="รายจ่ายประจำ"
          subtitle="จัดการรายการตัดบิลรายเดือนและรายปี"
          icon={<MonitorPlay className="w-4 h-4" />}
          actions={
            <Button onClick={() => { setSubToEdit(undefined); setIsModalOpen(true); }} size="sm" className="gap-1.5">
              <PlusCircle className="w-4 h-4" />
              <span className="hidden sm:inline">เพิ่มรายการ</span>
              <span className="sm:hidden">เพิ่ม</span>
            </Button>
          }
        />

        {/* Summary */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <Card className="shadow-none">
            <CardHeader className="pb-1.5 p-4 sm:p-6">
              <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">ต่อเดือน</CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
              {loadingData ? <Skeleton className="h-7 sm:h-8 w-2/3" /> : (
                <div className="text-xl sm:text-2xl lg:text-3xl font-bold text-primary">฿{monthlyTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
              )}
            </CardContent>
          </Card>
          
          <Card className="shadow-none">
            <CardHeader className="pb-1.5 p-4 sm:p-6">
              <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">ต่อปี</CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
              {loadingData ? <Skeleton className="h-7 sm:h-8 w-2/3" /> : (
                <div className="text-xl sm:text-2xl lg:text-3xl font-bold text-foreground">฿{yearlyTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Subscriptions List */}
        <section className="space-y-3 sm:space-y-4">
          <h2 className="text-base sm:text-lg font-semibold tracking-tight">รายการทั้งหมด</h2>
          
          {loadingData ? (
            <div className="space-y-3">
              {[1, 2, 3].map(i => <Skeleton key={i} className="h-24 w-full rounded-lg" />)}
            </div>
          ) : subscriptions.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              {subscriptions.map(sub => {
                const Icon = sub.icon && ICONS[sub.icon] ? ICONS[sub.icon] : CreditCard;
                const acc = accounts.find(a => a.id === sub.accountId);
                
                // Calculate days left
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const nextDate = new Date(sub.nextBillingDate);
                const diffTime = nextDate.getTime() - today.getTime();
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                
                return (
                  <Card key={sub.id} className={`shadow-none overflow-hidden relative transition-opacity ${!sub.isActive ? 'opacity-60' : ''}`}>
                    <div className="absolute top-0 left-0 w-1 h-full" style={{ backgroundColor: sub.color }} />
                    <CardContent className="p-4 pl-5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 flex-1 overflow-hidden">
                        <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: `${sub.color}20` }}>
                          <Icon className="w-5 h-5" style={{ color: sub.color }} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-sm sm:text-base truncate">{sub.name}</h3>
                          <div className="text-xs text-muted-foreground flex items-center gap-1.5 truncate mt-0.5">
                            <Calendar className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{sub.cycle === 'monthly' ? 'รายเดือน' : 'รายปี'} • {acc?.name || 'ไม่ระบุ'}</span>
                          </div>
                          <div className="mt-1.5">
                            {sub.isActive ? (
                              <Badge variant={diffDays <= 3 ? "destructive" : "secondary"} className="text-[11px] font-medium">
                                {diffDays === 0 ? 'ตัดบิลวันนี้' : diffDays < 0 ? 'เลยกำหนด' : `อีก ${diffDays} วัน`}
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[11px] font-medium">ปิดใช้งาน</Badge>
                            )}
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <div className="font-bold text-base sm:text-lg">
                          ฿{sub.amount.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openEdit(sub)} className="cursor-pointer">
                              <Edit2 className="w-4 h-4 mr-2" /> แก้ไข
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleToggleActive(sub)} className="cursor-pointer">
                              <Zap className="w-4 h-4 mr-2" /> {sub.isActive ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleDelete(sub.id)} className="cursor-pointer text-destructive focus:text-destructive">
                              <Trash2 className="w-4 h-4 mr-2" /> ลบรายการ
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="border-dashed shadow-none">
              <CardContent className="flex flex-col items-center justify-center p-8 md:p-12 text-muted-foreground text-center">
                <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center mb-4">
                  <MonitorPlay className="w-7 h-7 opacity-50" />
                </div>
                <h3 className="font-semibold text-base mb-1 text-foreground">ยังไม่มีรายการรายจ่ายประจำ</h3>
                <p className="text-sm max-w-md mx-auto mb-4">
                  เพิ่มรายการที่คุณต้องจ่ายเป็นประจำทุกเดือนหรือทุกปี เช่น ค่าเน็ต ค่าสตรีมมิ่ง หรือค่าสมาชิกฟิตเนส เพื่อให้ระบบช่วยจดจำและหักเงินให้อัตโนมัติ
                </p>
                <Button onClick={() => { setSubToEdit(undefined); setIsModalOpen(true); }} className="gap-2">
                  <PlusCircle className="w-4 h-4" /> เริ่มเพิ่มรายการแรก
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
    </div>
  );
}
