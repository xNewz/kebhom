"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart2,
  Bell,
  Calculator,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Landmark,
  LayoutDashboard,
  Lock,
  MonitorPlay,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  UserCheck,
  UserPlus,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/ModeToggle";
import { LandingLiveDemo } from "@/components/LandingLiveDemo";

const SHOWCASE_TABS = [
  {
    id: "overview",
    label: "ภาพรวม & บัญชี",
    title: "การ์ดสรุปยอดและบัญชีธนาคารจริงจากระบบ",
    desc: "แยกยอดเงินคงเหลือ รายรับ รายจ่าย และสุทธิรอบนี้ พร้อมการ์ดบัญชีธนาคารไทยและ Tooltip อธิบายสูตรคำนวณ",
  },
  {
    id: "budget",
    label: "งบประมาณ & 4 กลุ่มรายจ่าย",
    title: "ลองสลับโหมดหักกันเงิน / ไม่หักกันเงินได้จริง",
    desc: "แสดงโครงสร้างรายจ่าย 4 กลุ่มหลัก งบรวมประจำรอบ และงบแยกตามหมวดหมู่แบบอินเทอร์แอกทีฟ",
  },
  {
    id: "charts",
    label: "กราฟ & กระแสเงินสด",
    title: "กราฟ Recharts จริงจากหน้าหลักของ Kebhom",
    desc: "เปรียบเทียบสัดส่วนรายจ่ายตามหมวดหมู่และกระแสเงินสดรายวัน รองรับทั้งโหมดสว่าง/มืด และจอมือถือ/เดสก์ท็อป",
  },
  {
    id: "transactions",
    label: "ธุรกรรม & ค้นหา/กรอง",
    title: "ตารางรายการจริง ค้นหา กรองหมวด บัญชี และ #แท็กได้ทันที",
    desc: "ทดสอบพิมพ์ค้นหา กดกรองแท็ก หรือสลับหน้า pagination ได้เหมือนใช้งานจริงในระบบ",
  },
] as const;

const FEATURE_GROUPS = [
  {
    badge: "ติดตามประจำวัน",
    title: "บันทึกไว คุมงบแม่นยำทุกรอบเงินเดือน",
    accent: "text-teal-600 dark:text-teal-400 bg-teal-500/10 border-teal-500/20",
    items: [
      {
        icon: LayoutDashboard,
        name: "หน้าหลักภาพรวมการเงิน",
        desc: "สรุปยอดคงเหลือ รายรับ รายจ่าย สุทธิ และโควตาใช้ได้ต่อวันแบบเรียลไทม์",
      },
      {
        icon: ScanLine,
        name: "สแกนสลิป & บันทึกด่วน",
        desc: "อ่านยอดเงินและวันเวลาจากภาพสลิปบนเครื่อง พร้อมปุ่มบันทึกด่วนคลิกเดียว",
      },
      {
        icon: CalendarDays,
        name: "ปฏิทินการเงิน & คาดการณ์ 30 วัน",
        desc: "เห็นวันตัดบิล วันจ่ายหนี้ วันนัดคืนเงิน และแนวโน้มเงินสดล่วงหน้า",
      },
    ],
  },
  {
    badge: "วิเคราะห์ & รายงาน",
    title: "เปลี่ยนข้อมูลรายจ่ายให้เป็นคำแนะนำที่ใช้ได้จริง",
    accent: "text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/20",
    items: [
      {
        icon: Sparkles,
        name: "ผู้ช่วยวิเคราะห์ (AI)",
        desc: "สรุปพฤติกรรมการใช้เงิน คะแนนสุขภาพการเงิน และคำเตือนรายหมวดอัตโนมัติ",
      },
      {
        icon: BarChart2,
        name: "รายงานเชิงลึก 12 เดือน",
        desc: "กราฟแนวโน้มรายปี ตารางสรุปรายหมวด และอันดับรายจ่ายสูงสุด Top 5",
      },
      {
        icon: FileSpreadsheet,
        name: "ส่งออกไฟล์ครบทุกรูปแบบ",
        desc: "รองรับ Excel (.xlsx) จัดรูปแบบภาษาไทย, PDF, CSV และภาพใบเสร็จ PNG",
      },
    ],
  },
  {
    badge: "วางแผนอนาคต",
    title: "มองเห็นความมั่งคั่งสุทธิและเป้าหมายระยะยาว",
    accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
    items: [
      {
        icon: Landmark,
        name: "มูลค่าสุทธิ & พอร์ตสินทรัพย์",
        desc: "ติดตามสินทรัพย์รวมเทียบหนี้สิน กำไรขาดทุน และงบดุลส่วนตัว",
      },
      {
        icon: ShieldCheck,
        name: "กองทุนฉุกเฉิน & เกษียณ FIRE",
        desc: "มาตรวัดเงินสำรองจากค่าใช้จ่ายจริง และตัวจำลองดอกเบี้ยทบต้นระยะยาว",
      },
      {
        icon: Target,
        name: "เป้าหมายการออม",
        desc: "ตั้งกระปุกแยกเป้าหมาย คำนวณยอดออมแนะนำต่อวัน/เดือน และออมเพิ่มได้ทันที",
      },
    ],
  },
  {
    badge: "ภาระผูกพัน & ภาษี",
    title: "กันเงินก่อนใช้ ไม่พลาดบิล งวดหนี้ และภาษี",
    accent: "text-orange-600 dark:text-orange-400 bg-orange-500/10 border-orange-500/20",
    items: [
      {
        icon: MonitorPlay,
        name: "จัดการรายจ่ายประจำ",
        desc: "รวมบิลรายเดือน/รายปี ค่าสมาชิก พร้อมกันเงินล่วงหน้าเข้าโควตาประจำวัน",
      },
      {
        icon: CreditCard,
        name: "จัดการหนี้สิน & แผนปลดหนี้",
        desc: "ติดตามยอดงวดที่เหลือ ประวัติจ่ายหนี้ และจำลองแผนปิดหนี้ Avalanche/Snowball",
      },
      {
        icon: Calculator,
        name: "คำนวณภาษีเงินได้",
        desc: "คำนวณภาษีขั้นบันไดตามเกณฑ์ไทย พร้อมช่วยวางแผนลดหย่อนเพิ่มเติม",
      },
    ],
  },
];

const STEPS = [
  {
    icon: UserPlus,
    num: "01",
    title: "สมัครสมาชิก",
    desc: "ลงทะเบียนได้ง่ายทั้งอีเมล/รหัสผ่าน หรือบัญชี Google ใช้เวลาไม่ถึง 1 นาที",
  },
  {
    icon: UserCheck,
    num: "02",
    title: "รอแอดมินอนุมัติสิทธิ์",
    desc: "ระบบบันทึกคำขอและจะปลดล็อกหน้าใช้งานให้อัตโนมัติทันทีที่แอดมินอนุมัติ",
  },
  {
    icon: Zap,
    num: "03",
    title: "เริ่มจัดการเงินได้ทันที",
    desc: "เพิ่มบัญชี ตั้งรอบเงินเดือนออก บันทึกรายการ และดูสรุปผ่านเว็บหรือแอปได้ทุกที่",
  },
];

const FAQS = [
  {
    q: "ข้อมูลการเงินของฉันเป็นส่วนตัวไหม?",
    a: "ข้อมูลธุรกรรม บัญชี และเป้าหมายของคุณถูกแยกสิทธิ์ตามบัญชีผู้ใช้ (UID) ด้วย Firebase Security Rules ผู้อื่นไม่สามารถเข้าถึงข้อมูลของคุณได้",
  },
  {
    q: "ทำไมสมัครสมาชิกแล้วต้องรอแอดมินอนุมัติก่อน?",
    a: "เพื่อให้แอดมินตรวจสอบและควบคุมสิทธิ์การเข้าใช้งานระบบได้อย่างปลอดภัย เมื่ออนุมัติแล้วหน้าจอของคุณจะเปิดเข้าใช้งานให้อัตโนมัติแบบเรียลไทม์",
  },
  {
    q: "รองรับการสแกนสลิปแบบปลอดภัยไหม?",
    a: "รองรับครับ ระบบอ่านข้อมูลยอดเงินและวันเวลาจากภาพสลิปบนอุปกรณ์ของคุณโดยตรง และตรวจสอบสลิปซ้ำด้วยค่า hash ก่อนบันทึก",
  },
  {
    q: "ใช้งานบนมือถือและตั้งแจ้งเตือนได้ไหม?",
    a: "ใช้งานได้เต็มรูปแบบบนเว็บ/มือถือ รองรับโหมดออฟไลน์, วิดเจ็ตหน้าจอหลัก (iOS/macOS/Android) และการแจ้งเตือนงบ บิล และหนี้ผ่าน LINE",
  },
];

export function LandingPage() {
  const [activeTab, setActiveTab] = useState<(typeof SHOWCASE_TABS)[number]["id"]>("overview");
  const currentTab = SHOWCASE_TABS.find((t) => t.id === activeTab) || SHOWCASE_TABS[0];

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-primary/20">
      {/* Sticky Navbar */}
      <header className="sticky top-0 z-50 border-b border-border/70 bg-background/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-primary/15 flex items-center justify-center">
              <img src="/icon.svg" alt="Kebhom" className="w-6 h-6" />
            </div>
            <div className="flex flex-col leading-tight">
              <span className="font-bold text-base tracking-tight">Kebhom</span>
              <span className="text-[11px] text-muted-foreground hidden sm:inline">ผู้ช่วยจัดการเงินส่วนบุคคล</span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm text-muted-foreground">
            <a href="#preview" className="hover:text-foreground transition-colors">ทดลองดูระบบจริง</a>
            <a href="#features" className="hover:text-foreground transition-colors">ฟีเจอร์ทั้งหมด</a>
            <a href="#how-it-works" className="hover:text-foreground transition-colors">วิธีเริ่มใช้งาน</a>
            <a href="#faq" className="hover:text-foreground transition-colors">คำถามที่พบบ่อย</a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ModeToggle className="h-9 w-9" />
            <Button variant="ghost" size="sm" asChild className="rounded-xl hidden sm:inline-flex">
              <Link href="/login">เข้าสู่ระบบ</Link>
            </Button>
            <Button size="sm" asChild className="rounded-xl px-4">
              <Link href="/register">สมัครใช้งาน</Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section with REAL Dashboard KPI Strip */}
        <section className="relative overflow-hidden border-b border-border/60">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-14 sm:pt-20 sm:pb-20 text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-border bg-muted/50 text-xs font-medium text-muted-foreground mb-6">
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              แพลตฟอร์มจัดการการเงินส่วนบุคคลสำหรับคนไทย
            </div>

            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-tight max-w-3xl mx-auto">
              จัดการเงินส่วนตัวครบจบในที่เดียว{" "}
              <span className="text-primary">รู้ทันทุกบาทก่อนสิ้นเดือน</span>
            </h1>

            <p className="mt-4 text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              บันทึกรายรับ–รายจ่าย กันเงินหนี้และบิลประจำอัตโนมัติตามรอบเงินเดือนออก
              วิเคราะห์สุขภาพการเงินด้วย AI ไปจนถึงวางแผนเกษียณและคำนวณภาษีไทย
            </p>

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button size="lg" asChild className="w-full sm:w-auto rounded-xl px-7 h-12 text-base gap-2">
                <Link href="/register">
                  เริ่มต้นสมัครใช้งาน
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild className="w-full sm:w-auto rounded-xl px-7 h-12 text-base">
                <Link href="/login">เข้าสู่ระบบ</Link>
              </Button>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                แยกข้อมูลรายบัญชีปลอดภัย
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                ซิงก์เรียลไทม์ทุกอุปกรณ์
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                อนุมัติสิทธิ์โดยแอดมิน
              </span>
            </div>

            {/* Real Dashboard Component Preview (Zero SVG / Zero Fake Mockup) */}
            <div className="mt-10 sm:mt-14 rounded-2xl border border-border bg-muted/25 p-4 sm:p-6 max-w-5xl mx-auto text-left shadow-xl shadow-primary/5 space-y-5">
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">ตัวอย่างจริงจากหน้าหลัก Kebhom (ข้อมูลสาธิต)</span>
                <span className="hidden sm:inline">คลิกไอคอน ? บนการ์ดเพื่อดูสูตรคำนวณจริง</span>
              </div>
              <LandingLiveDemo section="kpi" />
              <LandingLiveDemo section="accounts" />
            </div>
          </div>
        </section>

        {/* Key Metrics Strip */}
        <section className="border-b border-border/60 bg-muted/25">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums text-primary">10+</div>
              <div className="text-xs sm:text-sm text-muted-foreground mt-1">โมดูลการเงินครบวงจร</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums text-primary">2 โหมด</div>
              <div className="text-xs sm:text-sm text-muted-foreground mt-1">ปฏิทิน / รอบเงินเดือนออก</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums text-primary">4 ช่องทาง</div>
              <div className="text-xs sm:text-sm text-muted-foreground mt-1">Web · iOS · macOS · Android</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums text-primary">LINE</div>
              <div className="text-xs sm:text-sm text-muted-foreground mt-1">แจ้งเตือนงบ บิล และหนี้อัตโนมัติ</div>
            </div>
          </div>
        </section>

        {/* Interactive REAL Components Showcase */}
        <section id="preview" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              ลองกดใช้งานคอมโพเนนต์จริงของระบบ
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground mt-2">
              สลับแท็บเพื่อสัมผัสหน้าจอจริงที่ใช้ใน Kebhom พร้อมข้อมูลสาธิตที่โต้ตอบได้
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-2 mb-6">
            {SHOWCASE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-all ${
                  activeTab === tab.id
                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                    : "bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted/50"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-border bg-muted/20 overflow-hidden shadow-lg">
            <div className="p-4 sm:p-6 border-b border-border/60 bg-card text-left">
              <h3 className="font-semibold text-base sm:text-lg">{currentTab.title}</h3>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">{currentTab.desc}</p>
            </div>
            <div className="p-4 sm:p-6 text-left">
              {activeTab === "overview" && (
                <div className="space-y-5">
                  <LandingLiveDemo section="kpi" />
                  <LandingLiveDemo section="accounts" />
                </div>
              )}
              {activeTab === "budget" && <LandingLiveDemo section="budget" />}
              {activeTab === "charts" && <LandingLiveDemo section="charts" />}
              {activeTab === "transactions" && <LandingLiveDemo section="transactions" />}
            </div>
          </div>
        </section>

        {/* Feature Groups */}
        <section id="features" className="border-t border-border/60 bg-muted/20 py-16 sm:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-12">
            <div className="text-center max-w-2xl mx-auto">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                ฟีเจอร์ครบทุกมิติของการเงินส่วนบุคคล
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground mt-2">
                จัดหมวดหมู่ชัดเจน 4 กลุ่มหลัก เริ่มใช้ได้ง่ายและเติบโตไปพร้อมแผนการเงินของคุณ
              </p>
            </div>

            <div className="space-y-8">
              {FEATURE_GROUPS.map((group) => (
                <div key={group.badge} className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                    <span className={`inline-flex w-fit items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${group.accent}`}>
                      {group.badge}
                    </span>
                    <h3 className="text-lg sm:text-xl font-semibold">{group.title}</h3>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {group.items.map((item) => (
                      <div
                        key={item.name}
                        className="rounded-2xl border border-border bg-card p-5 space-y-2.5 hover:border-primary/40 transition-colors"
                      >
                        <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                          <item.icon className="w-5 h-5" />
                        </div>
                        <div className="font-semibold text-base">{item.name}</div>
                        <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              เริ่มต้นใช้งานได้ใน 3 ขั้นตอน
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground mt-2">
              สมัครง่าย ปลอดภัยด้วยระบบตรวจสอบและอนุมัติสิทธิ์จากผู้ดูแลระบบ
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {STEPS.map((step) => (
              <div key={step.num} className="rounded-2xl border border-border bg-card p-6 space-y-3 relative">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                    <step.icon className="w-5 h-5" />
                  </div>
                  <span className="text-2xl font-bold text-muted-foreground/30 tabular-nums">{step.num}</span>
                </div>
                <h3 className="font-semibold text-lg">{step.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>

          {/* Ecosystem / Trust Row */}
          <div className="mt-8 rounded-2xl border border-border bg-muted/30 p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="flex items-start gap-3">
              <Lock className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-sm">ความปลอดภัยระดับฐานข้อมูล</div>
                <p className="text-xs text-muted-foreground mt-0.5">ควบคุมสิทธิ์ด้วย Firebase Auth &amp; Security Rules แยกข้อมูลรายบัญชี</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Bell className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-sm">แจ้งเตือนอัจฉริยะผ่าน LINE</div>
                <p className="text-xs text-muted-foreground mt-0.5">เตือนทันทีเมื่องบเกินเกณฑ์ พร้อมสรุปบิลประจำและงวดหนี้ล่วงหน้า</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Smartphone className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-sm">ใช้งานได้ทุกหน้าจอ</div>
                <p className="text-xs text-muted-foreground mt-0.5">รองรับเว็บ, PWA ออฟไลน์ และวิดเจ็ตบน iOS / macOS / Android</p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-border/60 bg-muted/20 py-16 sm:py-20">
          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <div className="text-center mb-10">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">คำถามที่พบบ่อย</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {FAQS.map((faq) => (
                <div key={faq.q} className="rounded-2xl border border-border bg-card p-5 space-y-2">
                  <h3 className="font-semibold text-sm sm:text-base">{faq.q}</h3>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{faq.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
          <div className="rounded-3xl bg-primary text-primary-foreground p-8 sm:p-12 text-center space-y-5">
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight">
              พร้อมควบคุมการเงินของคุณให้ชัดเจนขึ้นหรือยัง?
            </h2>
            <p className="text-sm sm:text-base opacity-90 max-w-xl mx-auto">
              สมัครใช้งาน Kebhom วันนี้ ส่งคำขออนุมัติแล้วเริ่มวางแผนการเงินของคุณได้ครบจบในที่เดียว
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Button size="lg" variant="secondary" asChild className="w-full sm:w-auto rounded-xl px-8 h-12 font-semibold gap-2">
                <Link href="/register">
                  สมัครสมาชิกเลย
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="w-full sm:w-auto rounded-xl px-8 h-12 bg-transparent border-primary-foreground/30 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
              >
                <Link href="/login">มีบัญชีแล้ว เข้าสู่ระบบ</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/60 py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <img src="/icon.svg" alt="Kebhom" className="w-5 h-5" />
            <span className="font-semibold text-foreground">Kebhom</span>
            <span>· ระบบจัดการการเงินส่วนบุคคล</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#features" className="hover:text-foreground">ฟีเจอร์</a>
            <Link href="/login" className="hover:text-foreground">เข้าสู่ระบบ</Link>
            <Link href="/register" className="hover:text-foreground">สมัครสมาชิก</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
