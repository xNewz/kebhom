"use client";

import { DataSettings } from "./DataSettings";
import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Sparkles,
  BarChart2,
  Target,
  MonitorPlay,
  CreditCard,
  Calculator,
  SlidersHorizontal,
  History,
  Wallet,
  Download,
  FileSpreadsheet,
  UserCircle,
  Trash2,
  LogOut,
  ChevronsUpDown,
  Landmark,
  CalendarDays,
  Bell,
  ShieldCheck,
  Compass,
  Users,
  ReceiptText,
  Lock,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ProfileModal } from "@/components/ProfileModal";
import { ClearDataModal } from "@/components/ClearDataModal";
import { WidgetSetup } from "@/components/WidgetSetup";
import { LineAlertModal } from "@/components/LineAlertModal";
import { SecuritySettingsModal } from "@/components/SecuritySettingsModal";

const MAIN_NAV = [
  { title: "หน้าหลัก", href: "/", icon: LayoutDashboard },
  { title: "ผู้ช่วยวิเคราะห์ (AI)", href: "/insights", icon: Sparkles },
  { title: "รายงานเชิงลึก", href: "/reports", icon: BarChart2 },
  { title: "มูลค่าสุทธิ & พอร์ต", href: "/net-worth", icon: Landmark },
  { title: "เงินสำรอง & เกษียณ", href: "/planning", icon: ShieldCheck },
  { title: "ปฏิทินการเงิน", href: "/calendar", icon: CalendarDays },
  { title: "เป้าหมายการออม", href: "/goals", icon: Target },
  { title: "รายจ่ายประจำ", href: "/subscriptions", icon: MonitorPlay },
  { title: "จัดการหนี้สิน", href: "/debts", icon: CreditCard },
  { title: "คำนวณภาษี", href: "/tax", icon: Calculator },
];

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAdmin, logout } = useAuth();
  const { isMobile, setOpenMobile } = useSidebar();

  const [dataOpen,setDataOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isClearDataOpen, setIsClearDataOpen] = useState(false);
  const [isWidgetSetupOpen, setIsWidgetSetupOpen] = useState(false);
  const [isLineAlertOpen, setIsLineAlertOpen] = useState(false);
  const [isSecurityOpen, setIsSecurityOpen] = useState(false);

  const closeMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  const triggerDashboardAction = (action: "budget" | "lending" | "export") => {
    closeMobile();
    if (pathname === "/") {
      window.dispatchEvent(new CustomEvent(`kebhom:open-${action}`));
    } else {
      router.push(`/?open=${action}`);
    }
  };

  const handleOpenWidgets = () => {
    closeMobile();
    if (window.webkit?.messageHandlers?.kebhom) {
      window.webkit.messageHandlers.kebhom.postMessage({ type: "openWidgetSettings" });
    } else {
      setIsWidgetSetupOpen(true);
    }
  };

  return (
    <>
      <Sidebar collapsible="icon">
        <SidebarHeader className="border-b border-sidebar-border/60 py-3">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" asChild tooltip="Kebhom">
                <Link href="/" onClick={closeMobile}>
                  <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary/15 shrink-0">
                    <img src="/icon.svg" alt="Kebhom" className="size-6" />
                  </div>
                  <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                    <span className="truncate font-semibold text-foreground">Kebhom</span>
                    <span className="truncate text-xs text-muted-foreground">ผู้ช่วยจัดการเงิน</span>
                  </div>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup data-tour="sidebar-nav">
            <SidebarGroupLabel>เมนูหลัก</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {MAIN_NAV.map((item) => {
                  const isActive =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname === item.href || pathname.startsWith(item.href + "/");
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton asChild isActive={isActive} tooltip={item.title}>
                        <Link href={item.href} onClick={closeMobile}>
                          <item.icon />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarSeparator />

          <SidebarGroup data-tour="sidebar-tools">
            <SidebarGroupLabel>เครื่องมือและตั้งค่า</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    onClick={() => triggerDashboardAction("budget")}
                    tooltip="ตั้งงบประมาณ"
                  >
                    <SlidersHorizontal />
                    <span>ตั้งงบประมาณ</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname === "/split-bill" || pathname.startsWith("/split-bill/")}
                    tooltip="หารบิล & กองกลาง"
                  >
                    <Link href="/split-bill" onClick={closeMobile}>
                      <ReceiptText />
                      <span>หารบิล & กองกลาง</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    onClick={() => triggerDashboardAction("lending")}
                    tooltip="ประวัติให้ยืม-คืนเงิน"
                  >
                    <History />
                    <span>ประวัติให้ยืม-คืนเงิน</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton onClick={handleOpenWidgets} tooltip="วิดเจ็ตหน้าจอหลัก">
                    <Wallet />
                    <span>วิดเจ็ตหน้าจอหลัก</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    onClick={() => {
                      closeMobile();
                      setIsLineAlertOpen(true);
                    }}
                    tooltip="แจ้งเตือน LINE"
                  >
                    <Bell />
                    <span>แจ้งเตือน LINE</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    onClick={() => triggerDashboardAction("export")}
                    tooltip="ส่งออกข้อมูล (Excel)"
                  >
                    <FileSpreadsheet />
                    <span>ส่งออกข้อมูล (Excel)</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    onClick={() => {
                      closeMobile();
                      window.dispatchEvent(new CustomEvent("kebhom:start-tour"));
                    }}
                    tooltip="แนะนำการใช้งาน"
                  >
                    <Compass />
                    <span>แนะนำการใช้งาน</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                {isAdmin && (
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      isActive={pathname === "/admin/users"}
                      tooltip="จัดการผู้ใช้งาน"
                    >
                      <Link href="/admin/users" onClick={closeMobile}>
                        <Users />
                        <span>จัดการผู้ใช้งาน</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="border-t border-sidebar-border/60">
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton
                    size="lg"
                    className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                    tooltip={user?.displayName || "บัญชีผู้ใช้"}
                  >
                    <Avatar className="h-8 w-8 rounded-lg border border-border shrink-0">
                      <AvatarImage
                        src={user?.photoURL || undefined}
                        alt={user?.displayName || "Profile"}
                        referrerPolicy="no-referrer"
                      />
                      <AvatarFallback className="rounded-lg bg-secondary text-secondary-foreground text-xs font-semibold">
                        {(user?.displayName || "U").slice(0, 1).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                      <span className="truncate font-semibold text-foreground">
                        {user?.displayName || "ผู้ใช้"}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {user?.email || ""}
                      </span>
                    </div>
                    <ChevronsUpDown className="ml-auto size-4 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  className="w-56 rounded-lg"
                  side={isMobile ? "top" : "right"}
                  align="end"
                  sideOffset={6}
                >
                  <DropdownMenuLabel className="p-0 font-normal">
                    <div className="flex items-center gap-2 px-2 py-2 text-left text-sm">
                      <Avatar className="h-8 w-8 rounded-lg border border-border">
                        <AvatarImage
                          src={user?.photoURL || undefined}
                          alt={user?.displayName || "Profile"}
                          referrerPolicy="no-referrer"
                        />
                        <AvatarFallback className="rounded-lg bg-secondary text-secondary-foreground text-xs font-semibold">
                          {(user?.displayName || "U").slice(0, 1).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="grid flex-1 text-left text-sm leading-tight">
                        <span className="truncate font-semibold">{user?.displayName || "ผู้ใช้"}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          {user?.email || ""}
                        </span>
                      </div>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => {
                      closeMobile();
                      setIsProfileOpen(true);
                    }}
                    className="py-2"
                  >
                    <UserCircle />
                    <span>แก้ไขโปรไฟล์</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => { closeMobile(); setIsSecurityOpen(true); }}>
                    <Lock /> ความเป็นส่วนตัว & ล็อกแอป
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => { closeMobile(); setDataOpen(true); }}>
                    <Download /> สำรองข้อมูลและโหมดออฟไลน์
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => {
                      closeMobile();
                      setIsClearDataOpen(true);
                    }}
                    className="text-destructive focus:text-destructive py-2"
                  >
                    <Trash2 />
                    <span>ล้างข้อมูลทั้งหมด</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      closeMobile();
                      logout();
                    }}
                    className="text-destructive focus:text-destructive py-2"
                  >
                    <LogOut />
                    <span>ออกจากระบบ</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      {dataOpen && <DataSettings close={()=>setDataOpen(false)} />}
      {isWidgetSetupOpen && <WidgetSetup close={() => setIsWidgetSetupOpen(false)} />}
      <LineAlertModal isOpen={isLineAlertOpen} onClose={() => setIsLineAlertOpen(false)} />
      <SecuritySettingsModal isOpen={isSecurityOpen} onClose={() => setIsSecurityOpen(false)} />
      <ProfileModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />
      <ClearDataModal isOpen={isClearDataOpen} onClose={() => setIsClearDataOpen(false)} />
    </>
  );
}
