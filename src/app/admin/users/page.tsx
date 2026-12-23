"use client";

import React, { useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, updateDoc } from "firebase/firestore";
import { CheckCircle2, Clock, Search, ShieldCheck, ShieldX, Users } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/firebase";
import { useAuth, type UserApprovalStatus } from "@/contexts/AuthContext";
import { isAdminUid } from "@/lib/owner";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";

interface UserRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  status: UserApprovalStatus;
  role: "admin" | "user";
  createdAt?: number;
  updatedAt?: number;
}

type FilterTab = "all" | UserApprovalStatus;

function formatThaiDate(ms?: number) {
  if (!ms) return "—";
  try {
    return new Date(ms).toLocaleDateString("th-TH", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

export default function AdminUsersPage() {
  const { user, isAdmin } = useAuth();
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");
  const [busyUid, setBusyUid] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }

    const unsub = onSnapshot(
      collection(db, "users"),
      (snap) => {
        const list: UserRecord[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Partial<UserRecord>;
          const uid = data.uid || docSnap.id;
          list.push({
            uid,
            email: data.email || "",
            displayName: data.displayName || data.email?.split("@")[0] || "ผู้ใช้",
            photoURL: data.photoURL || "",
            status:
              data.status === "approved" || data.status === "rejected"
                ? data.status
                : isAdminUid(uid)
                ? "approved"
                : "pending",
            role: isAdminUid(uid) ? "admin" : "user",
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          });
        });
        list.sort((a, b) => {
          // Pending first, then newest
          if (a.status === "pending" && b.status !== "pending") return -1;
          if (b.status === "pending" && a.status !== "pending") return 1;
          return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
        });
        setUsers(list);
        setLoading(false);
      },
      (err) => {
        console.error("Failed to load users:", err);
        toast.error("ไม่สามารถโหลดรายชื่อผู้ใช้งานได้");
        setLoading(false);
      }
    );

    return unsub;
  }, [isAdmin]);

  const counts = useMemo(() => {
    return users.reduce(
      (acc, u) => {
        acc[u.status] += 1;
        return acc;
      },
      { pending: 0, approved: 0, rejected: 0 }
    );
  }, [users]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (filter !== "all" && u.status !== filter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, filter, search]);

  const updateStatus = async (target: UserRecord, nextStatus: UserApprovalStatus) => {
    if (!user || isAdminUid(target.uid)) return;
    setBusyUid(target.uid);
    try {
      await updateDoc(doc(db, "users", target.uid), {
        status: nextStatus,
        updatedAt: Date.now(),
        reviewedAt: Date.now(),
        reviewedBy: user.uid,
      });
      toast.success(
        nextStatus === "approved"
          ? `อนุมัติ ${target.displayName} แล้ว`
          : `ปฏิเสธสิทธิ์ ${target.displayName} แล้ว`
      );
    } catch (err) {
      console.error("Update user status error:", err);
      toast.error("อัปเดตสถานะไม่สำเร็จ");
    } finally {
      setBusyUid(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="max-w-md w-full text-center shadow-none">
          <CardContent className="pt-6 space-y-2">
            <ShieldX className="w-8 h-8 mx-auto text-destructive" />
            <h1 className="text-lg font-semibold">เฉพาะผู้ดูแลระบบเท่านั้น</h1>
            <p className="text-sm text-muted-foreground">
              คุณไม่มีสิทธิ์เข้าถึงหน้าจัดการผู้ใช้งาน
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur px-4 sm:px-6 h-14 flex items-center gap-3">
        <SidebarTrigger />
        <div className="flex items-center gap-2 min-w-0">
          <Users className="w-5 h-5 text-primary shrink-0" />
          <h1 className="text-base sm:text-lg font-semibold truncate">จัดการผู้ใช้งาน</h1>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4 sm:p-6 space-y-4">
        {/* Summary Cards */}
        <div className="grid grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setFilter("pending")}
            className={`text-left rounded-xl border p-3.5 transition-colors ${
              filter === "pending"
                ? "border-amber-500 bg-amber-500/10"
                : "border-border bg-card hover:bg-muted/40"
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="w-3.5 h-3.5 text-amber-500" />
              รออนุมัติ
            </div>
            <div className="text-2xl font-bold tabular-nums mt-1">{counts.pending}</div>
          </button>

          <button
            type="button"
            onClick={() => setFilter("approved")}
            className={`text-left rounded-xl border p-3.5 transition-colors ${
              filter === "approved"
                ? "border-emerald-500 bg-emerald-500/10"
                : "border-border bg-card hover:bg-muted/40"
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              อนุมัติแล้ว
            </div>
            <div className="text-2xl font-bold tabular-nums mt-1">{counts.approved}</div>
          </button>

          <button
            type="button"
            onClick={() => setFilter("rejected")}
            className={`text-left rounded-xl border p-3.5 transition-colors ${
              filter === "rejected"
                ? "border-destructive bg-destructive/10"
                : "border-border bg-card hover:bg-muted/40"
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <ShieldX className="w-3.5 h-3.5 text-destructive" />
              ไม่อนุมัติ
            </div>
            <div className="text-2xl font-bold tabular-nums mt-1">{counts.rejected}</div>
          </button>
        </div>

        {/* Filter & Search */}
        <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", "ทั้งหมด"],
                ["pending", "รออนุมัติ"],
                ["approved", "อนุมัติแล้ว"],
                ["rejected", "ไม่อนุมัติ"],
              ] as const
            ).map(([key, label]) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant={filter === key ? "default" : "outline"}
                onClick={() => setFilter(key)}
                className="rounded-lg h-8 text-xs"
              >
                {label}
              </Button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อหรืออีเมล..."
              className="pl-9 h-9 rounded-lg"
            />
          </div>
        </div>

        {/* Users List */}
        {loading ? (
          <div className="text-center py-12 text-sm text-muted-foreground">กำลังโหลดรายชื่อ...</div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
            ไม่พบผู้ใช้งานในหมวดนี้
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((item) => {
              const isOwner = isAdminUid(item.uid);
              const isBusy = busyUid === item.uid;
              return (
                <div
                  key={item.uid}
                  className="rounded-xl border border-border bg-card p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="h-10 w-10 rounded-full border border-border shrink-0">
                      <AvatarImage src={item.photoURL || undefined} referrerPolicy="no-referrer" />
                      <AvatarFallback className="text-xs font-semibold">
                        {(item.displayName || "U").slice(0, 1).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-sm truncate">{item.displayName}</span>
                        {isOwner ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                            <ShieldCheck className="w-3 h-3" />
                            แอดมิน
                          </span>
                        ) : item.status === "approved" ? (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            อนุมัติแล้ว
                          </span>
                        ) : item.status === "rejected" ? (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-destructive/10 text-destructive">
                            ไม่อนุมัติ
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
                            รออนุมัติ
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">{item.email}</div>
                      <div className="text-[11px] text-muted-foreground/80 mt-0.5 tabular-nums">
                        สมัครเมื่อ: {formatThaiDate(item.createdAt || item.updatedAt)}
                      </div>
                    </div>
                  </div>

                  {!isOwner && (
                    <div className="flex items-center gap-2 shrink-0">
                      {item.status !== "approved" && (
                        <Button
                          size="sm"
                          disabled={isBusy}
                          onClick={() => updateStatus(item, "approved")}
                          className="rounded-lg h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          อนุมัติ
                        </Button>
                      )}
                      {item.status !== "rejected" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => updateStatus(item, "rejected")}
                          className="rounded-lg h-8 text-xs text-destructive hover:text-destructive"
                        >
                          ไม่อนุมัติ
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
