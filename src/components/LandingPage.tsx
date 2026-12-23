"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart2,
  Bell,
  Calculator,
  CalendarDays,
  ChevronDown,
  CreditCard,
  FileSpreadsheet,
  Landmark,
  LayoutDashboard,
  LineChart,
  Lock,
  MonitorPlay,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Target,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/ModeToggle";
import { LandingLiveDemo } from "@/components/LandingLiveDemo";

const SHOWCASE_TABS = [
  {
    id: "overview",
    path: "/dashboard",
    label: "ภาพรวม",
    title: "สรุปยอดคงเหลือและบัญชีธนาคาร",
    desc: "แยกยอดเงินสด รายรับ รายจ่าย และสุทธิรอบนี้ พร้อมสูตรคำนวณบนการ์ด",
  },
  {
    id: "budget",
    path: "/budget",
    label: "งบประมาณ",
    title: "โหมดหักกันเงินและไม่หักกันเงิน",
    desc: "จำแนกรายจ่าย 4 กลุ่มหลัก ตั้งเพดานรายหมวด และกดสลับวิธีคิดโควตาต่อวันได้ทันที",
  },
  {
    id: "charts",
    path: "/analytics",
    label: "กราฟวิเคราะห์",
    title: "สัดส่วนหมวดหมู่และกระแสเงินสดรายวัน",
    desc: "กราฟเปรียบเทียบรายรับ–รายจ่ายในรอบปัจจุบัน ดูเข้าใจง่ายทั้งบนมือถือและคอมพิวเตอร์",
  },
  {
    id: "transactions",
    path: "/transactions",
    label: "ธุรกรรม",
    title: "ค้นหาและกรองรายการรายรอบ",
    desc: "กรองตามประเภท หมวดหมู่ บัญชี วันที่ หรือ #แท็ก พร้อมสรุปยอดที่กรองแบบเรียลไทม์",
  },
] as const;

const SYSTEM_PILLARS = [
  {
    metric: "1–31",
    label: "รอบเงินเดือน",
    desc: "กำหนดวันเงินเดือนออกเองได้ พร้อมนับวันคงเหลือในรอบอัตโนมัติ",
  },
  {
    metric: "4 กลุ่ม",
    label: "กันเงินล่วงหน้า",
    desc: "หักงวดหนี้และบิลประจำออกจากงบใช้จ่ายจริงก่อนคำนวณโควตาต่อวัน",
  },
  {
    metric: "LINE",
    label: "แจ้งเตือนอัตโนมัติ",
    desc: "ส่งเตือนเมื่องบถึงเกณฑ์ที่ตั้งไว้และสรุปบิลก่อนวันครบกำหนด",
  },
  {
    metric: "ส่วนตัว",
    label: "แยกข้อมูลรายบัญชี",
    desc: "ข้อมูลการเงินของคุณเป็นส่วนตัว เห็นได้เฉพาะบัญชีของคุณเท่านั้น",
  },
];

const FEATURE_GROUPS = [
  {
    num: "01",
    label: "ติดตามประจำวัน",
    title: "บันทึกไวและคุมงบตามรอบ",
    summary: "ออกแบบให้เช็กยอดใช้จ่ายที่เหลือได้ในไม่กี่วินาทีตั้งแต่เปิดแอป",
    items: [
      {
        icon: LayoutDashboard,
        name: "หน้าหลักภาพรวม",
        desc: "สรุปยอดคงเหลือ รายรับ รายจ่าย สุทธิ และโควตาใช้จ่ายต่อวันในหน้าเดียว",
      },
      {
        icon: ScanLine,
        name: "สแกนสลิปและบันทึกด่วน",
        desc: "อ่านยอดเงินและวันเวลาจากภาพสลิปบนอุปกรณ์โดยตรง พร้อมตรวจสลิปซ้ำก่อนบันทึก",
      },
      {
        icon: CalendarDays,
        name: "ปฏิทินและคาดการณ์ 30 วัน",
        desc: "รวมวันตัดบิล วันจ่ายหนี้ วันนัดคืนเงิน และแนวโน้มเงินสดล่วงหน้า",
      },
    ],
  },
  {
    num: "02",
    label: "วิเคราะห์และรายงาน",
    title: "อ่านพฤติกรรมการใช้เงินได้ตรงจุด",
    summary: "เปลี่ยนรายการรายวันให้เป็นตัวเลขที่ช่วยตัดสินใจได้ในรอบถัดไป",
    items: [
      {
        icon: LineChart,
        name: "วิเคราะห์สุขภาพการเงิน",
        desc: "เทียบรายจ่ายกับรอบก่อน ชี้หมวดที่ใช้เกินเกณฑ์ พร้อมคะแนนสุขภาพ 10–100",
      },
      {
        icon: BarChart2,
        name: "รายงาน 12 เดือน",
        desc: "กราฟแนวโน้มรายปี ตารางสรุปรายหมวด และอันดับรายจ่ายสูงสุด 5 อันดับ",
      },
      {
        icon: FileSpreadsheet,
        name: "ส่งออกไฟล์ภาษาไทย",
        desc: "ดาวน์โหลดเป็นไฟล์ Excel, PDF และรูปภาพสรุปรายการพร้อมส่งต่อได้ทันที",
      },
    ],
  },
  {
    num: "03",
    label: "วางแผนระยะยาว",
    title: "ติดตามความมั่งคั่งและเป้าหมายการออม",
    summary: "เห็นภาพสินทรัพย์สุทธิและระยะเวลาถึงเป้าหมายอย่างชัดเจน",
    items: [
      {
        icon: Landmark,
        name: "มูลค่าสุทธิและสินทรัพย์",
        desc: "รวมสินทรัพย์เทียบหนี้สิน คำนวณกำไรขาดทุน และงบดุลส่วนตัว",
      },
      {
        icon: ShieldCheck,
        name: "เงินสำรองและวางแผนเกษียณ",
        desc: "คำนวณเงินฉุกเฉินจากค่าใช้จ่ายจริง และจำลองดอกเบี้ยทบต้น 5–30 ปี",
      },
      {
        icon: Target,
        name: "เป้าหมายการออม",
        desc: "แยกกระปุกตามเป้าหมาย คำนวณยอดออมต่อวันและต่อเดือนให้อัตโนมัติ",
      },
    ],
  },
  {
    num: "04",
    label: "ภาระผูกพันและภาษี",
    title: "จัดการบิล งวดหนี้ และภาษีไทย",
    summary: "ลดความเสี่ยงลืมจ่ายบิลและเตรียมตัวก่อนยื่นภาษีปลายปี",
    items: [
      {
        icon: MonitorPlay,
        name: "รายจ่ายประจำ",
        desc: "รวมบิลรายเดือนและรายปี พร้อมกันเงินล่วงหน้าเข้าโควตารายวัน",
      },
      {
        icon: CreditCard,
        name: "หนี้สินและแผนปลดหนี้",
        desc: "ติดตามตารางผ่อนจริง เปรียบเทียบวิธีโปะหนี้เพื่อช่วยลดดอกเบี้ยและปิดหนี้ไวขึ้น",
      },
      {
        icon: Calculator,
        name: "คำนวณภาษีเงินได้",
        desc: "ดึงรายได้จากรายการบันทึกจริง ประเมินภาษีขั้นบันไดและค่าลดหย่อน",
      },
    ],
  },
];

const STEPS = [
  {
    num: "01",
    title: "สมัครสมาชิก",
    desc: "ลงทะเบียนด้วยอีเมลและรหัสผ่าน หรือเข้าสู่ระบบผ่านบัญชี Google ได้ทันที",
  },
  {
    num: "02",
    title: "รอแอดมินอนุมัติ",
    desc: "ระบบบันทึกคำขอและเปิดสิทธิ์เข้าใช้งานให้อัตโนมัติแบบเรียลไทม์เมื่ออนุมัติแล้ว",
  },
  {
    num: "03",
    title: "ตั้งค่าและเริ่มบันทึก",
    desc: "เพิ่มบัญชีธนาคาร กำหนดวันเงินเดือนออก และเริ่มติดตามรายรับ–รายจ่าย",
  },
];

const TRUST_ITEMS = [
  {
    icon: Lock,
    title: "ข้อมูลส่วนตัว ปลอดภัยทุกบัญชี",
    desc: "แยกข้อมูลการเงินของแต่ละบัญชีออกจากกัน คนอื่นไม่สามารถเปิดดูหรือแก้ไขได้",
  },
  {
    icon: Bell,
    title: "แจ้งเตือนผ่าน LINE",
    desc: "เตือนเมื่องบใกล้เต็ม พร้อมสรุปบิลประจำและงวดหนี้ก่อนวันครบกำหนด",
  },
  {
    icon: Smartphone,
    title: "ใช้งานผ่านเว็บได้ทันที",
    desc: "เปิดผ่านเบราว์เซอร์ได้ทั้งคอมพิวเตอร์และมือถือ ไม่ต้องติดตั้งแอปเพิ่มเติม",
  },
];

const FAQS = [
  {
    q: "ข้อมูลการเงินของฉันเป็นส่วนตัวหรือไม่",
    a: "เป็นส่วนตัวครับ ข้อมูลรายรับ–รายจ่าย บัญชี และเป้าหมายจะถูกแยกตามบัญชีของแต่ละคน ผู้อื่นไม่สามารถเปิดดูหรือแก้ไขได้",
  },
  {
    q: "ทำไมสมัครแล้วต้องรอแอดมินอนุมัติ",
    a: "เพื่อควบคุมสิทธิ์การเข้าใช้งานระบบ เมื่อแอดมินกดอนุมัติ หน้าจอของคุณจะเปิดเข้าใช้งานให้อัตโนมัติแบบเรียลไทม์",
  },
  {
    q: "การสแกนสลิปส่งรูปไปที่ไหน",
    a: "รูปสลิปจะถูกอ่านยอดเงินและวันเวลาบนเครื่องของคุณโดยตรง โดยไม่เก็บไฟล์รูปภาพไว้บนระบบ เก็บเฉพาะรหัสอ้างอิงเพื่อป้องกันการบันทึกซ้ำ",
  },
  {
    q: "รองรับมือถือและการแจ้งเตือนหรือไม่",
    a: "เปิดใช้งานผ่านเว็บเบราว์เซอร์ได้ทั้งบนคอมพิวเตอร์และมือถือ พร้อมรองรับการแจ้งเตือนผ่าน LINE",
  },
];

export function LandingPage() {
  const [activeTab, setActiveTab] = useState<(typeof SHOWCASE_TABS)[number]["id"]>("overview");
  const [openFaq, setOpenFaq] = useState<number>(0);
  const currentTab = SHOWCASE_TABS.find((t) => t.id === activeTab) || SHOWCASE_TABS[0];

  const scrollToSection = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    window.history.replaceState(null, "", `#${id}`);
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-sans antialiased selection:bg-primary/20">
      {/* Navigation */}
      <header className="sticky top-0 z-50 border-b border-border/80 bg-background/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <img src="/icon.svg" alt="Kebhom" className="w-7 h-7" />
            <span className="font-semibold text-[15px] tracking-tight">Kebhom</span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm text-muted-foreground">
            <a
              href="#preview"
              onClick={(e) => scrollToSection(e, "preview")}
              className="hover:text-foreground transition-colors"
            >
              หน้าจอระบบ
            </a>
            <a
              href="#features"
              onClick={(e) => scrollToSection(e, "features")}
              className="hover:text-foreground transition-colors"
            >
              ฟีเจอร์
            </a>
            <a
              href="#how-it-works"
              onClick={(e) => scrollToSection(e, "how-it-works")}
              className="hover:text-foreground transition-colors"
            >
              วิธีเริ่มใช้งาน
            </a>
            <a
              href="#faq"
              onClick={(e) => scrollToSection(e, "faq")}
              className="hover:text-foreground transition-colors"
            >
              คำถามที่พบบ่อย
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ModeToggle className="h-9 w-9" />
            <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
              <Link href="/login">เข้าสู่ระบบ</Link>
            </Button>
            <Button size="sm" asChild className="px-4 font-medium">
              <Link href="/register">สมัครใช้งาน</Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-border/80">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_70%_55%_at_50%_0%,rgba(16,185,129,0.08),transparent_70%)] dark:bg-[radial-gradient(ellipse_70%_55%_at_50%_0%,rgba(52,211,153,0.10),transparent_70%)]"
          />

          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-14 pb-16 sm:pt-20 sm:pb-24 space-y-12 sm:space-y-14">
            <div className="max-w-3xl mx-auto text-center space-y-6">

              <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold tracking-[-0.03em] leading-[1.12] text-foreground">
                รู้ทันทีว่าวันนี้ใช้เงินได้อีกเท่าไหร่
              </h1>

              <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto">
                Kebhom แยกยอดกันเงินหนี้และบิลประจำออกจากงบใช้จ่ายจริงตามรอบเงินเดือนออก
                พร้อมรายงาน 12 เดือน แผนปลดหนี้ และคำนวณภาษีไทยในที่เดียว
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                <Button size="lg" asChild className="h-11 px-7 text-sm font-medium gap-2 w-full sm:w-auto">
                  <Link href="/register">
                    สมัครใช้งานฟรี
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild className="h-11 px-7 text-sm font-medium w-full sm:w-auto">
                  <a href="#preview" onClick={(e) => scrollToSection(e, "preview")}>
                    ดูหน้าจอจริงของระบบ
                  </a>
                </Button>
              </div>

              <p className="text-xs text-muted-foreground pt-1">
                ข้อมูลแยกส่วนตัวรายบัญชี · ใช้งานผ่านเว็บเบราว์เซอร์ได้ทันที
              </p>
            </div>

            {/* Product Window Frame */}
            <div className="rounded-2xl border border-border bg-card shadow-[0_24px_70px_-28px_rgba(0,0,0,0.22)] dark:shadow-[0_28px_80px_-28px_rgba(0,0,0,0.65)] overflow-hidden">
              <div className="px-4 py-3 border-b border-border/80 bg-muted/35 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-border" />
                    <span className="w-2.5 h-2.5 rounded-full bg-border" />
                    <span className="w-2.5 h-2.5 rounded-full bg-border" />
                  </div>
                  <div className="hidden sm:flex items-center gap-1.5 ml-3 px-2.5 py-0.5 rounded-md border border-border/70 bg-background text-[11px] text-muted-foreground font-mono">
                    <Lock className="w-2.5 h-2.5" />
                    /dashboard
                  </div>
                </div>
                <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                  รอบเงินเดือนปัจจุบัน
                </span>
              </div>

              <div className="p-4 sm:p-6 bg-background/60 space-y-5">
                <LandingLiveDemo section="kpi" />
                <LandingLiveDemo section="accounts" />
              </div>
            </div>
          </div>
        </section>

        {/* System Pillars Strip */}
        <section className="border-b border-border/80 bg-muted/20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-0 lg:divide-x divide-border/70">
            {SYSTEM_PILLARS.map((pillar, idx) => (
              <div
                key={pillar.label}
                className={`space-y-1.5 ${idx === 0 ? "lg:pr-8" : idx === SYSTEM_PILLARS.length - 1 ? "lg:pl-8" : "lg:px-8"}`}
              >
                <div className="text-xl sm:text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                  {pillar.metric}
                </div>
                <div className="text-sm font-medium text-foreground">{pillar.label}</div>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{pillar.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Interactive Real Components Showcase */}
        <section id="preview" className="scroll-mt-16 max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-24 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Live Preview
              </div>
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.02em]">
                หน้าจอจริงของระบบ
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                เลือกแท็บเพื่อสำรวจแต่ละส่วนของ Kebhom และทดลองสลับโหมดคำนวณหรือกรองธุรกรรมได้ทันที
              </p>
            </div>

            <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl border border-border bg-muted/40 w-fit">
              {SHOWCASE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${
                    activeTab === tab.id
                      ? "bg-background text-foreground shadow-sm border border-border/80"
                      : "text-muted-foreground border border-transparent hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card shadow-[0_18px_50px_-28px_rgba(0,0,0,0.2)] dark:shadow-[0_24px_60px_-28px_rgba(0,0,0,0.6)] overflow-hidden">
            <div className="px-4 py-3 sm:px-6 border-b border-border/80 bg-muted/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h3 className="text-sm sm:text-base font-semibold text-foreground">{currentTab.title}</h3>
                <p className="text-xs sm:text-sm text-muted-foreground">{currentTab.desc}</p>
              </div>
              <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-border/70 bg-background text-[11px] text-muted-foreground font-mono shrink-0">
                {currentTab.path}
              </div>
            </div>
            <div className="p-4 sm:p-6 bg-background/50">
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

        {/* Feature Architecture (Editorial 2-column groups without card soup) */}
        <section id="features" className="scroll-mt-16 border-t border-border/80 bg-muted/20 py-20 sm:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-16">
            <div className="max-w-2xl space-y-2">
              <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Capabilities
              </div>
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.02em]">
                ออกแบบมาเพื่อครบทุกมิติของการเงิน
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                ครอบคลุมตั้งแต่การบันทึกรายวันไปจนถึงวางแผนหนี้ เงินสำรอง เกษียณ และภาษีเงินได้บุคคลธรรมดา
              </p>
            </div>

            <div className="divide-y divide-border/80">
              {FEATURE_GROUPS.map((group) => (
                <div
                  key={group.label}
                  className="py-10 first:pt-0 last:pb-0 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12"
                >
                  <div className="lg:col-span-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                      <span className="font-mono tabular-nums">{group.num}</span>
                      <span>·</span>
                      <span>{group.label}</span>
                    </div>
                    <h3 className="text-lg sm:text-xl font-semibold tracking-tight text-foreground">
                      {group.title}
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">{group.summary}</p>
                  </div>

                  <div className="lg:col-span-8 divide-y divide-border/60">
                    {group.items.map((item) => (
                      <div
                        key={item.name}
                        className="py-5 first:pt-0 last:pb-0 flex items-start gap-4"
                      >
                        <div className="w-9 h-9 rounded-lg border border-border bg-background text-foreground flex items-center justify-center shrink-0 mt-0.5">
                          <item.icon className="w-4 h-4" strokeWidth={1.75} />
                        </div>
                        <div className="space-y-1">
                          <div className="text-sm sm:text-base font-semibold text-foreground">
                            {item.name}
                          </div>
                          <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="scroll-mt-16 max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-24 space-y-14">
          <div className="max-w-2xl space-y-2">
            <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Getting Started
            </div>
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.02em]">
              เริ่มใช้งานได้ใน 3 ขั้นตอน
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              ระบบเปิดให้สมัครได้ทุกคนและตรวจสอบสิทธิ์โดยแอดมินก่อนเข้าใช้งาน
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10">
            {STEPS.map((step) => (
              <div key={step.num} className="space-y-4">
                <div className="flex items-center gap-4">
                  <span className="text-2xl font-semibold font-mono tabular-nums tracking-tight text-foreground">
                    {step.num}
                  </span>
                  <div className="h-px flex-1 bg-border" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base sm:text-lg font-semibold text-foreground">{step.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-border/80 pt-10 grid grid-cols-1 sm:grid-cols-3 gap-8">
            {TRUST_ITEMS.map((item) => (
              <div key={item.title} className="flex items-start gap-3.5">
                <div className="w-8 h-8 rounded-lg border border-border bg-muted/40 text-foreground flex items-center justify-center shrink-0 mt-0.5">
                  <item.icon className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-foreground">{item.title}</div>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Interactive FAQ */}
        <section id="faq" className="scroll-mt-16 border-t border-border/80 bg-muted/20 py-20 sm:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14">
            <div className="lg:col-span-4 space-y-2">
              <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                FAQ
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em]">
                คำถามที่พบบ่อย
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                ข้อมูลสำคัญเกี่ยวกับความเป็นส่วนตัว สิทธิ์การเข้าใช้งาน และอุปกรณ์ที่รองรับ
              </p>
            </div>

            <div className="lg:col-span-8 divide-y divide-border/80 border-t border-b border-border/80">
              {FAQS.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={faq.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="w-full py-5 flex items-center justify-between gap-4 text-left hover:text-foreground transition-colors"
                    >
                      <span className="text-sm sm:text-base font-medium text-foreground">{faq.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-5 pr-8 text-sm text-muted-foreground leading-relaxed">
                        {faq.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-24">
          <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-8 sm:p-12 lg:p-14 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_90%_at_0%_50%,rgba(16,185,129,0.08),transparent_70%)] dark:bg-[radial-gradient(ellipse_55%_90%_at_0%_50%,rgba(52,211,153,0.10),transparent_70%)]"
            />
            <div className="relative space-y-3 max-w-xl">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <Wallet className="w-3.5 h-3.5" />
                Kebhom Personal Finance
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em] leading-snug text-foreground">
                จัดการเงินตามรอบเงินเดือน
                <br className="hidden sm:inline" />
                ของคุณได้ในที่เดียว
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                สมัครบัญชีเพื่อส่งคำขออนุมัติแล้วเริ่มบันทึกและวางแผนการเงินของคุณได้ทันทีเมื่อเปิดสิทธิ์
              </p>
            </div>
            <div className="relative flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <Button size="lg" asChild className="h-11 px-7 text-sm font-medium gap-2">
                <Link href="/register">
                  สมัครใช้งาน
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild className="h-11 px-7 text-sm font-medium">
                <Link href="/login">เข้าสู่ระบบ</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/80 bg-muted/15 py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-8">

            <div className="space-y-3">
              <div className="text-xs font-semibold text-foreground">ผลิตภัณฑ์</div>
              <ul className="space-y-2 text-xs sm:text-sm text-muted-foreground">
                <li>
                  <a
                    href="#preview"
                    onClick={(e) => scrollToSection(e, "preview")}
                    className="hover:text-foreground transition-colors"
                  >
                    หน้าจอระบบ
                  </a>
                </li>
                <li>
                  <a
                    href="#features"
                    onClick={(e) => scrollToSection(e, "features")}
                    className="hover:text-foreground transition-colors"
                  >
                    ฟีเจอร์ทั้งหมด
                  </a>
                </li>
                <li>
                  <a
                    href="#how-it-works"
                    onClick={(e) => scrollToSection(e, "how-it-works")}
                    className="hover:text-foreground transition-colors"
                  >
                    วิธีเริ่มใช้งาน
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-semibold text-foreground">บัญชีผู้ใช้</div>
              <ul className="space-y-2 text-xs sm:text-sm text-muted-foreground">
                <li>
                  <Link href="/login" className="hover:text-foreground transition-colors">เข้าสู่ระบบ</Link>
                </li>
                <li>
                  <Link href="/register" className="hover:text-foreground transition-colors">สมัครใช้งาน</Link>
                </li>
                <li>
                  <a
                    href="#faq"
                    onClick={(e) => scrollToSection(e, "faq")}
                    className="hover:text-foreground transition-colors"
                  >
                    คำถามที่พบบ่อย
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-border/60 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>© {new Date().getFullYear()} Kebhom. สงวนลิขสิทธิ์</span>
            <span>ใช้งานผ่านเว็บเบราว์เซอร์</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
