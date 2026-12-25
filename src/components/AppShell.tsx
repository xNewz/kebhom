"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { Clock, LogOut, ShieldX } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { PrivacyLockScreen } from "@/components/PrivacyLockScreen";
import { TutorialTour } from "@/components/TutorialTour";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, isApproved, approvalStatus, logout } = useAuth();

  if (!user || pathname === "/login" || pathname === "/register" || pathname === "/home") {
    return <>{children}</>;
  }

  if (!isApproved) {
    const isRejected = approvalStatus === "rejected";
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground p-4">
        <Card className="w-full max-w-md shadow-none text-center">
          <CardHeader className="items-center space-y-3">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center ${
                isRejected
                  ? "bg-destructive/10 text-destructive"
                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
              }`}
            >
              {isRejected ? <ShieldX className="w-7 h-7" /> : <Clock className="w-7 h-7" />}
            </div>
            <CardTitle className="text-xl font-semibold">
              {isRejected ? "บัญชีไม่ได้รับการอนุมัติ" : "กำลังรอการอนุมัติจากแอดมิน"}
            </CardTitle>
            <CardDescription className="leading-relaxed">
              {isRejected
                ? "บัญชีนี้ไม่ได้รับสิทธิ์เข้าใช้งานระบบ Kebhom หากคิดว่ามีข้อผิดพลาด กรุณาติดต่อผู้ดูแลระบบ"
                : "ระบบบันทึกคำขอสมัครใช้งานของคุณเรียบร้อยแล้ว เมื่อแอดมินกดอนุมัติ หน้าจอนี้จะเปิดเข้าใช้งานให้อัตโนมัติ"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-sm">
              <div className="font-medium truncate">{user.displayName || "ผู้ใช้"}</div>
              <div className="text-xs text-muted-foreground truncate">{user.email}</div>
            </div>
            <Button variant="outline" onClick={logout} className="w-full gap-2 rounded-xl">
              <LogOut className="w-4 h-4" />
              ออกจากระบบ
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>{children}</SidebarInset>
      <TutorialTour />
      <PrivacyLockScreen />
    </SidebarProvider>
  );
}
