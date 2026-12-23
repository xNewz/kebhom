"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart2,
  Bell,
  Calculator,
  CalendarDays,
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
  UserCheck,
  UserPlus,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/ModeToggle";
import { LandingLiveDemo } from "@/components/LandingLiveDemo";

const SHOWCASE_TABS = [
  {
    id: "overview",
    label: "ภาพรวม",
    title: "สรุปยอดคงเหลือและบัญชีธนาคาร",
    desc: "แยกยอดเงินสด รายรับ รายจ่าย และสุทธิรอบนี้ พร้อมสูตรคำนวณบนการ์ด",
  },
  {
    id: "budget",
    label: "งบประมาณ",
    title: "โหมดหักกันเงินและไม่หักกันเงิน",
    desc: "จำแนกรายจ่าย 4 กลุ่มหลัก ตั้งเพดานรายหมวด และกดสลับวิธีคิดโควตาต่อวันได้ทันที",
  },
  {
    id: "charts",
    label: "กราฟ",
    title: "สัดส่วนหมวดหมู่และกระแสเงินสดรายวัน",
    desc: "กราฟ Recharts แสดงเปรียบเทียบรายรับ–รายจ่ายในรอบปัจจุบันทั้งบนมือถือและเดสก์ท็อป",
  },
  {
    id: "transactions",
    label: "ธุรกรรม",
    title: "ค้นหาและกรองรายการรายรอบ",
    desc: "กรองตามประเภท หมวดหมู่ บัญชี วันที่ หรือ #แท็ก พร้อมสรุปยอดที่กรองแบบเรียลไทม์",
  },
] as const;

const SYSTEM_PILLARS = [
  {
    title: "รอบเงินเดือน",
    desc: "กำหนดวันเงินเดือนออกเองได้ 1–31 พร้อมคำนวณวันคงเหลือในรอบ",
  },
  {
    title: "กันเงินล่วงหน้า",
    desc: "หักงวดหนี้และบิลประจำที่เปิดใช้ออกจากงบใช้จ่ายจริงอัตโนมัติ",
  },
  {
    title: "แจ้งเตือน LINE",
    desc: "ส่งเตือนเมื่องบถึงเกณฑ์ที่ตั้งไว้และสรุปบิลก่อนครบกำหนด",
  },
  {
    title: "แยกสิทธิ์รายบัญชี",
    desc: "ข้อมูลแยกตามบัญชีผู้ใช้ด้วย Firebase Security Rules",
  },
];

const FEATURE_GROUPS = [
  {
    label: "ติดตามประจำวัน",
    title: "บันทึกไวและคุมงบตามรอบ",
    items: [
      {
        icon: LayoutDashboard,
        name: "หน้าหลักภาพรวม",
        desc: "สรุปยอดคงเหลือ รายรับ รายจ่าย สุทธิ และโควตาใช้จ่ายต่อวัน",
      },
      {
        icon: ScanLine,
        name: "สแกนสลิปและบันทึกด่วน",
        desc: "อ่านยอดเงินและวันเวลาจากภาพสลิปบนเครื่อง ตรวจสลิปซ้ำก่อนบันทึก",
      },
      {
        icon: CalendarDays,
        name: "ปฏิทินและคาดการณ์ 30 วัน",
        desc: "รวมวันตัดบิล วันจ่ายหนี้ วันนัดคืนเงิน และแนวโน้มเงินสดล่วงหน้า",
      },
    ],
  },
  {
    label: "วิเคราะห์และรายงาน",
    title: "อ่านพฤติกรรมการใช้เงินได้ตรงจุด",
    items: [
      {
        icon: LineChart,
        name: "วิเคราะห์สุขภาพการเงิน",
        desc: "เทียบรายจ่ายกับรอบก่อน ชี้หมวดที่ใช้เกินเกณฑ์ พร้อมคะแนน 10–100",
      },
      {
        icon: BarChart2,
        name: "รายงาน 12 เดือน",
        desc: "กราฟแนวโน้มรายปี ตารางสรุปรายหมวด และอันดับรายจ่ายสูงสุด 5 อันดับ",
      },
      {
        icon: FileSpreadsheet,
        name: "ส่งออกไฟล์ภาษาไทย",
        desc: "รองรับ Excel (.xlsx), PDF, CSV และภาพสรุปรายการ PNG",
      },
    ],
  },
  {
    label: "วางแผนระยะยาว",
    title: "ติดตามความมั่งคั่งและเป้าหมายการออม",
    items: [
      {
        icon: Landmark,
        name: "มูลค่าสุทธิและสินทรัพย์",
        desc: "รวมสินทรัพย์เทียบหนี้สิน คำนวณกำไรขาดทุน และงบดุลส่วนตัว",
      },
      {
        icon: ShieldCheck,
        name: "เงินสำรองและเกษียณ FIRE",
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
    label: "ภาระผูกพันและภาษี",
    title: "จัดการบิล งวดหนี้ และภาษีไทย",
    items: [
      {
        icon: MonitorPlay,
        name: "รายจ่ายประจำ",
        desc: "รวมบิลรายเดือนและรายปี พร้อมกันเงินล่วงหน้าเข้าโควตารายวัน",
      },
      {
        icon: CreditCard,
        name: "หนี้สินและแผนปลดหนี้",
        desc: "ติดตามตารางผ่อนจริง เทียบแผน Avalanche และ Snowball เพื่อลดดอกเบี้ย",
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
    icon: UserPlus,
    num: "01",
    title: "สมัครสมาชิก",
    desc: "ลงทะเบียนด้วยอีเมลและรหัสผ่าน หรือบัญชี Google",
  },
  {
    icon: UserCheck,
    num: "02",
    title: "รอแอดมินอนุมัติ",
    desc: "ระบบบันทึกคำขอและเปิดสิทธิ์เข้าใช้งานให้อัตโนมัติเมื่ออนุมัติแล้ว",
  },
  {
    icon: Wallet,
    num: "03",
    title: "ตั้งค่าและเริ่มบันทึก",
    desc: "เพิ่มบัญชี กำหนดวันเงินเดือนออก และเริ่มติดตามรายการรายรับ–รายจ่าย",
  },
];

const FAQS = [
  {
    q: "ข้อมูลการเงินของฉันเป็นส่วนตัวหรือไม่",
    a: "ข้อมูลธุรกรรม บัญชี และเป้าหมายแยกสิทธิ์ตาม UID ของผู้ใช้ด้วย Firebase Security Rules ผู้อื่นไม่สามารถเปิดดูหรือแก้ไขได้",
  },
  {
    q: "ทำไมสมัครแล้วต้องรอแอดมินอนุมัติ",
    a: "เพื่อควบคุมสิทธิ์การเข้าใช้งานระบบ เมื่อแอดมินกดอนุมัติ หน้าจอของคุณจะเปิดเข้าใช้งานให้อัตโนมัติแบบเรียลไทม์",
  },
  {
    q: "การสแกนสลิปส่งรูปไปที่ไหน",
    a: "ระบบอ่านยอดเงินและวันเวลาจากภาพสลิปบนอุปกรณ์ของคุณโดยตรง และเก็บเฉพาะค่า hash เพื่อกันบันทึกซ้ำ",
  },
  {
    q: "รองรับมือถือและการแจ้งเตือนหรือไม่",
    a: "ใช้งานได้ทั้งเว็บและมือถือ รองรับ PWA โหมดออฟไลน์ วิดเจ็ตบน iOS, macOS, Android และแจ้งเตือนผ่าน LINE",
  },
];

export function LandingPage() {
  const [activeTab, setActiveTab] = useState<(typeof SHOWCASE_TABS)[number]["id"]>("overview");
  const currentTab = SHOWCASE_TABS.find((t) => t.id === activeTab) || SHOWCASE_TABS[0];

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-primary/20">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <img src="/icon.svg" alt="Kebhom" className="w-7 h-7" />
            <span className="font-semibold text-base tracking-tight">Kebhom</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm text-muted-foreground">
            <a href="#preview" className="hover:text-foreground transition-colors">หน้าจอระบบ</a>
            <a href="#features" className="hover:text-foreground transition-colors">ฟีเจอร์</a>
            <a href="#how-it-works" className="hover:text-foreground transition-colors">วิธีเริ่มใช้งาน</a>
            <a href="#faq" className="hover:text-foreground transition-colors">คำถามที่พบบ่อย</a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ModeToggle className="h-9 w-9" />
            <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
              <Link href="/login">เข้าสู่ระบบ</Link>
            </Button>
            <Button size="sm" asChild className="px-4">
              <Link href="/register">สมัครใช้งาน</Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="border-b border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 sm:pt-16 sm:pb-20 space-y-10 sm:space-y-12">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-2xl space-y-4">
                <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-tight text-foreground">
                  รู้ทันทีว่าวันนี้ใช้เงินได้อีกเท่าไหร่
                </h1>
                <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl">
                  Kebhom แยกยอดกันเงินหนี้และบิลประจำออกจากเงินใช้จ่ายจริงตามรอบเงินเดือนออก
                  พร้อมรายงานรายปี แผนปลดหนี้ และคำนวณภาษีไทยในที่เดียว
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                <Button size="lg" asChild className="h-11 px-6 text-sm font-medium gap-2">
                  <Link href="/register">
                    สมัครใช้งาน
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild className="h-11 px-6 text-sm font-medium">
                  <Link href="/login">เข้าสู่ระบบ</Link>
                </Button>
              </div>
            </div>

            {/* Primary Visual: Real Dashboard Components */}
            <div className="rounded-xl border border-border bg-muted/20 p-4 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-border/70 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">หน้าหลัก</span>
                <span className="tabular-nums">รอบปัจจุบัน</span>
              </div>
              <LandingLiveDemo section="kpi" />
              <LandingLiveDemo section="accounts" />
            </div>
          </div>
        </section>

        {/* System Pillars */}
        <section className="border-b border-border bg-muted/15">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {SYSTEM_PILLARS.map((pillar) => (
              <div key={pillar.title} className="space-y-1">
                <div className="text-sm font-semibold text-foreground">{pillar.title}</div>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{pillar.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Interactive Real Components */}
        <section id="preview" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-xl">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                หน้าจอจริงของระบบ
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground">
                เลือกแท็บเพื่อดูการทำงานของแต่ละส่วนและทดลองสลับตัวกรองได้ทันที
              </p>
            </div>

            <div className="inline-flex flex-wrap gap-1 p-1 rounded-lg border border-border bg-muted/30 w-fit">
              {SHOWCASE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                    activeTab === tab.id
                      ? "bg-card text-foreground border border-border"
                      : "text-muted-foreground border border-transparent hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-muted/15 overflow-hidden">
            <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-border bg-card flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
              <h3 className="text-sm sm:text-base font-semibold text-foreground">{currentTab.title}</h3>
              <p className="text-xs sm:text-sm text-muted-foreground">{currentTab.desc}</p>
            </div>
            <div className="p-4 sm:p-6">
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
        <section id="features" className="border-t border-border bg-muted/15 py-16 sm:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-12">
            <div className="max-w-2xl space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                ฟีเจอร์แยกตามหน้าที่การใช้งาน
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground">
                ครอบคลุมตั้งแต่การบันทึกรายวันไปจนถึงวางแผนหนี้ เกษียณ และภาษี
              </p>
            </div>

            <div className="space-y-10">
              {FEATURE_GROUPS.map((group) => (
                <div key={group.label} className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-3 border-b border-border/70 pb-2.5">
                    <span className="text-xs font-medium text-muted-foreground">{group.label}</span>
                    <h3 className="text-base sm:text-lg font-semibold text-foreground">{group.title}</h3>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {group.items.map((item) => (
                      <div
                        key={item.name}
                        className="rounded-xl border border-border bg-card p-5 space-y-3 h-full"
                      >
                        <div className="w-9 h-9 rounded-lg border border-border bg-muted/40 text-foreground flex items-center justify-center">
                          <item.icon className="w-4 h-4" strokeWidth={1.75} />
                        </div>
                        <div className="space-y-1">
                          <div className="text-sm sm:text-base font-semibold text-foreground">{item.name}</div>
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
        <section id="how-it-works" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20 space-y-10">
          <div className="max-w-2xl space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              ขั้นตอนเริ่มใช้งาน
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground">
              ระบบเปิดให้สมัครได้ทุกคนและตรวจสอบสิทธิ์โดยแอดมินก่อนเข้าใช้งาน
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {STEPS.map((step) => (
              <div key={step.num} className="rounded-xl border border-border bg-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-lg border border-border bg-muted/40 text-foreground flex items-center justify-center">
                    <step.icon className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <span className="text-xs font-medium text-muted-foreground tabular-nums">{step.num}</span>
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-foreground">{step.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-border bg-muted/20 p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="flex items-start gap-3">
              <Lock className="w-4 h-4 text-foreground shrink-0 mt-1" strokeWidth={1.75} />
              <div className="space-y-1">
                <div className="text-sm font-semibold text-foreground">สิทธิ์การเข้าถึงระดับฐานข้อมูล</div>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  คุมสิทธิ์ด้วย Firebase Auth และ Security Rules แยกข้อมูลรายบัญชี
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Bell className="w-4 h-4 text-foreground shrink-0 mt-1" strokeWidth={1.75} />
              <div className="space-y-1">
                <div className="text-sm font-semibold text-foreground">แจ้งเตือนผ่าน LINE</div>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  เตือนเมื่องบใกล้เต็ม พร้อมสรุปบิลประจำและงวดหนี้ก่อนครบกำหนด
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Smartphone className="w-4 h-4 text-foreground shrink-0 mt-1" strokeWidth={1.75} />
              <div className="space-y-1">
                <div className="text-sm font-semibold text-foreground">รองรับหลายอุปกรณ์</div>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  ใช้งานได้ผ่านเว็บ PWA และวิดเจ็ตบน iOS, macOS และ Android
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-border bg-muted/15 py-16 sm:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">คำถามที่พบบ่อย</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {FAQS.map((faq) => (
                <div key={faq.q} className="rounded-xl border border-border bg-card p-5 space-y-2">
                  <h3 className="text-sm sm:text-base font-semibold text-foreground">{faq.q}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{faq.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
          <div className="rounded-xl border border-border bg-card p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
                จัดการเงินตามรอบเงินเดือนของคุณได้ในที่เดียว
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground">
                สมัครบัญชีเพื่อส่งคำขออนุมัติแล้วเริ่มบันทึกและวางแผนการเงินของคุณ
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <Button size="lg" asChild className="h-11 px-6 text-sm font-medium gap-2">
                <Link href="/register">
                  สมัครใช้งาน
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild className="h-11 px-6 text-sm font-medium">
                <Link href="/login">เข้าสู่ระบบ</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <img src="/icon.svg" alt="Kebhom" className="w-5 h-5" />
            <span className="font-medium text-foreground">Kebhom</span>
            <span>ระบบจัดการการเงินส่วนบุคคล</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#features" className="hover:text-foreground transition-colors">ฟีเจอร์</a>
            <Link href="/login" className="hover:text-foreground transition-colors">เข้าสู่ระบบ</Link>
            <Link href="/register" className="hover:text-foreground transition-colors">สมัครใช้งาน</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
