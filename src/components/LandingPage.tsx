"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUp,
  Bell,
  Calculator,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  EyeOff,
  FileSpreadsheet,
  Fingerprint,
  Globe,
  Landmark,
  LayoutDashboard,
  LineChart,
  Lock,
  Monitor,
  Pause,
  Play,
  Receipt,
  Repeat,
  Scale,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Tablet,
  Target,
  TrendingUp,
  Users,
  Zap,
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

type ShowcaseTabId = (typeof SHOWCASE_TABS)[number]["id"];

const AT_A_GLANCE = [
  {
    title: "กันเงินล่วงหน้าก่อนใช้",
    desc: "หักงวดหนี้และบิลประจำออกจากงบใช้จ่ายจริงก่อนคำนวณโควตาต่อวัน เห็นเงินที่ใช้ได้จริงไม่หลอกตา",
  },
  {
    title: "สแกนสลิปบนเครื่อง",
    desc: "อ่านยอดเงินและวันเวลาจากภาพสลิปบนอุปกรณ์ของคุณโดยตรง ไม่เก็บไฟล์รูปภาพไว้บนระบบ",
  },
  {
    title: "แยกข้อมูลรายบัญชี",
    desc: "ข้อมูลการเงินของแต่ละบัญชีแยกจากกันเป็นส่วนตัว พร้อมปุ่มซ่อนยอดและล็อกหน้าจอด้วย PIN หรือ Face ID",
  },
];

const FEATURE_HIGHLIGHTS = [
  {
    icon: Users,
    badge: "/split-bill",
    title: "หารบิลและกองกลาง",
    desc: "แยกตามเมนู หารเท่ากัน หรือกำหนดเอง คำนวณ SC/VAT อัตโนมัติ สร้างรูปสรุปบิล PNG ข้อความแชท และบันทึกให้ยืมรอรับคืนได้ในคลิกเดียว",
    points: ["แยกตามเมนู / หารเท่า / กำหนดเอง", "ส่งออกรูปสรุปบิล PNG & ข้อความแชท", "ผูกเตือนทวงเงินยืมอัตโนมัติ"],
  },
  {
    icon: Scale,
    badge: "Reconciliation",
    title: "เช็กยอดบัญชีจริงในคลิกเดียว",
    desc: "เทียบยอดคงเหลือในแอปกับยอดจริงในแอปธนาคาร หากมีรายการลืมจดหรือค่าธรรมเนียมยิบย่อย ก็กดปรับยอดส่วนต่างพร้อมแท็ก #ปรับยอด ได้ทันที",
    points: ["จับรายการตกหล่นและค่าธรรมเนียม", "ลงรายการติดแท็ก #ปรับยอด", "ไม่กระทบงบประมาณเดือนเก่า"],
  },
  {
    icon: ScanLine,
    badge: "OCR Local",
    title: "สแกนสลิปพร้อมตรวจสลิปซ้ำ",
    desc: "เลือกรูปสลิปแล้วดึงยอดเงิน วันที่ และเวลาบนเครื่องของคุณโดยตรง เก็บเฉพาะรหัสอ้างอิงเพื่อป้องกันการบันทึกซ้ำโดยไม่ตั้งใจ",
    points: ["ประมวลผลรูปสลิปบนอุปกรณ์", "ตรวจจับสลิปซ้ำอัตโนมัติ", "ไม่ต้องอัปโหลดรูปเก็บไว้"],
  },
  {
    icon: Calculator,
    badge: "Debt & Tax",
    title: "แผนปลดหนี้และคำนวณภาษีไทย",
    desc: "เปรียบเทียบแผนโปะหนี้ Avalanche, Snowball และรายงวดบังคับ พร้อมประเมินภาษีเงินได้ขั้นบันได 0%–35% จากรายรับจริงที่คุณบันทึก",
    points: ["จำลองแผนปลดหนี้ลดดอกเบี้ย", "ดึงรายได้จริงเข้าคำนวณภาษี", "รองรับขั้นบันไดและค่าลดหย่อนไทย"],
  },
];

const MORE_FEATURES = [
  {
    icon: LayoutDashboard,
    name: "หน้าหลักตามรอบเงินเดือน",
    desc: "กำหนดวันเงินเดือนออก 1–31 พร้อมนับวันคงเหลือในรอบอัตโนมัติ",
  },
  {
    icon: Zap,
    name: "บันทึกด่วน 1 คลิก & #แท็ก",
    desc: "จดรายการประจำได้ไวและจัดกลุ่มด้วย #แท็ก เพื่อค้นหาและกรองภายหลัง",
  },
  {
    icon: CalendarDays,
    name: "ปฏิทินและคาดการณ์ 30 วัน",
    desc: "รวมวันตัดบิล วันจ่ายหนี้ วันนัดคืนเงิน และแนวโน้มเงินสดล่วงหน้า",
  },
  {
    icon: LineChart,
    name: "วิเคราะห์สุขภาพการเงิน",
    desc: "เทียบรายจ่ายกับรอบก่อน ชี้หมวดเกินเกณฑ์ พร้อมคะแนนสุขภาพ 10–100",
  },
  {
    icon: TrendingUp,
    name: "รายงานเชิงลึก 12 เดือน",
    desc: "ดูแนวโน้มรายปี ตารางสรุปรายหมวด และอันดับรายจ่ายสูงสุด",
  },
  {
    icon: FileSpreadsheet,
    name: "ส่งออก Excel / PDF / CSV",
    desc: "ดาวน์โหลดไฟล์สรุปภาษาไทยพร้อมนำไปเก็บหรือส่งต่อได้ทันที",
  },
  {
    icon: Landmark,
    name: "มูลค่าสุทธิ & พอร์ตสินทรัพย์",
    desc: "รวมสินทรัพย์เทียบหนี้สิน คำนวณกำไรขาดทุน และงบดุลส่วนตัว",
  },
  {
    icon: ShieldCheck,
    name: "เงินสำรอง & เกษียณ FIRE",
    desc: "คำนวณเงินฉุกเฉินจากรายจ่ายจริง และจำลองดอกเบี้ยทบต้น 5–30 ปี",
  },
  {
    icon: Target,
    name: "เป้าหมายการออม",
    desc: "แยกกระปุกตามเป้าหมาย คำนวณยอดออมต่อวันและต่อเดือนให้อัตโนมัติ",
  },
  {
    icon: Repeat,
    name: "รายจ่ายประจำ",
    desc: "รวมบิลรายเดือนและรายปี พร้อมกันเงินล่วงหน้าเข้าโควตารายวัน",
  },
  {
    icon: CreditCard,
    name: "จัดการหนี้สินหลายรูปแบบ",
    desc: "ติดตามตารางผ่อนจริง ยอดคงเหลือ ดอกเบี้ย และวันครบกำหนดแต่ละงวด",
  },
  {
    icon: Receipt,
    name: "วิดเจ็ตหน้าจอหลัก",
    desc: "ดูยอดคงเหลือและโควตาใช้จ่ายได้รวดเร็วผ่าน iOS และ WebView",
  },
];

const AUDIENCE_LIST = [
  {
    title: "มนุษย์เงินเดือน",
    desc: "อยากรู้ให้ชัดว่าหลังเงินเดือนออกและกันบิลจำเป็นหมดแล้ว ยังเหลือใช้จ่ายต่อวันเท่าไหร่โดยไม่ช็อตปลายเดือน",
  },
  {
    title: "คนมีหนี้และบิลหลายก้อน",
    desc: "มีทั้งบัตรเครดิต ผ่อนของ และบิลรายเดือน อยากรวมวันครบกำหนดไว้ที่เดียวและวางแผนโปะหนี้ลดดอกเบี้ย",
  },
  {
    title: "สายเที่ยวและกองกลาง",
    desc: "กินข้าวหรือไปทริปกับเพื่อนบ่อย อยากหารบิลแยกตามเมนู ส่งรูปสรุปให้เพื่อน และติดตามยอดที่ออกเงินแทนไปก่อน",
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

const FAQS = [
  {
    q: "ข้อมูลการเงินของฉันเป็นส่วนตัวหรือไม่",
    a: "เป็นส่วนตัวครับ ข้อมูลรายรับ–รายจ่าย บัญชี และเป้าหมายจะถูกแยกตามบัญชีของแต่ละคน ผู้อื่นไม่สามารถเปิดดูหรือแก้ไขได้",
  },
  {
    q: "มีปุ่มซ่อนตัวเลขหรือล็อกหน้าจอไหม",
    a: "มีครับ กดปุ่มซ่อนยอด (Privacy Mask) เพื่อเบลอตัวเลขทั้งแอปเวลาเปิดดูนอกบ้านได้ในคลิกเดียว และตั้งล็อกหน้าจอด้วยรหัส PIN 4 หรือ 6 หลัก (PBKDF2-SHA256) หรือ Face ID / Touch ID ได้ โดยการปลดล็อกจะจำไว้เฉพาะแท็บที่เปิดอยู่",
  },
  {
    q: "เช็กยอดบัญชีจริง (Reconciliation) ทำงานอย่างไร",
    a: "กดเทียบยอดในแอปกับยอดจริงจากแอปธนาคาร หากไม่ตรงกันระบบจะคำนวณส่วนต่างและสร้างรายการปรับยอดติดแท็ก #ปรับยอด ให้อัตโนมัติในคลิกเดียว โดยไม่กระทบงบประมาณของเดือนที่ผ่านมา",
  },
  {
    q: "หารบิล (/split-bill) รองรับแบบไหนบ้าง",
    a: "รองรับทั้งหารเท่ากัน แยกตามเมนู และกำหนดเอง พร้อมคำนวณ Service Charge / VAT สร้างรูปสรุปบิล PNG กับข้อความสำหรับส่งแชท และบันทึกยอดที่ออกให้เพื่อนก่อนเป็นรายการรอรับคืนได้ทันที",
  },
  {
    q: "การสแกนสลิปส่งรูปไปที่ไหน",
    a: "รูปสลิปจะถูกอ่านยอดเงินและวันเวลาบนเครื่องของคุณโดยตรง โดยไม่เก็บไฟล์รูปภาพไว้บนระบบ เก็บเฉพาะรหัสอ้างอิงเพื่อป้องกันการบันทึกซ้ำ",
  },
  {
    q: "ทำไมสมัครแล้วต้องรอแอดมินอนุมัติ",
    a: "เพื่อควบคุมสิทธิ์การเข้าใช้งานระบบ เมื่อแอดมินกดอนุมัติ หน้าจอของคุณจะเปิดเข้าใช้งานให้อัตโนมัติแบบเรียลไทม์",
  },
  {
    q: "รองรับมือถือและการแจ้งเตือน LINE หรือไม่",
    a: "เปิดใช้งานผ่านเว็บเบราว์เซอร์ได้ทั้งคอมพิวเตอร์ แท็บเล็ต และมือถือ พร้อมเชื่อมต่อแจ้งเตือนผ่าน LINE เมื่องบเกินเกณฑ์ บิลใกล้ตัด หรือถึงกำหนดทวงเงินยืม",
  },
];

export function LandingPage() {
  const [activeTab, setActiveTab] = useState<ShowcaseTabId>("overview");
  const [openFaq, setOpenFaq] = useState<number>(0);

  // Demo cursor state for #preview
  const [isDemoPlaying, setIsDemoPlaying] = useState(true);
  const [isPreviewHovered, setIsPreviewHovered] = useState(false);
  const [isClicking, setIsClicking] = useState(false);
  const [clickPulseKey, setClickPulseKey] = useState(0);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });

  const tabContainerRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<Record<ShowcaseTabId, HTMLButtonElement | null>>({
    overview: null,
    budget: null,
    charts: null,
    transactions: null,
  });

  const moveCursorToTab = (tabId: ShowcaseTabId) => {
    const container = tabContainerRef.current;
    const button = tabButtonRefs.current[tabId];
    if (!container || !button) return;
    const cRect = container.getBoundingClientRect();
    const bRect = button.getBoundingClientRect();
    setCursorPos({
      x: bRect.left - cRect.left + bRect.width * 0.62,
      y: bRect.top - cRect.top + bRect.height * 0.66,
      visible: true,
    });
  };

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const raf = requestAnimationFrame(() => moveCursorToTab(activeTab));
    const onResize = () => moveCursorToTab(activeTab);
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [activeTab]);

  useEffect(() => {
    if (!isDemoPlaying || isPreviewHovered) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let clickTimer: ReturnType<typeof setTimeout> | undefined;
    let releaseTimer: ReturnType<typeof setTimeout> | undefined;

    const interval = setInterval(() => {
      setActiveTab((prev) => {
        const currentIndex = SHOWCASE_TABS.findIndex((t) => t.id === prev);
        const nextTab = SHOWCASE_TABS[(currentIndex + 1) % SHOWCASE_TABS.length];
        moveCursorToTab(nextTab.id);
        clickTimer = setTimeout(() => {
          setIsClicking(true);
          setClickPulseKey((k) => k + 1);
          releaseTimer = setTimeout(() => setIsClicking(false), 260);
        }, 420);
        return nextTab.id;
      });
    }, 2400);

    return () => {
      clearInterval(interval);
      if (clickTimer) clearTimeout(clickTimer);
      if (releaseTimer) clearTimeout(releaseTimer);
    };
  }, [isDemoPlaying, isPreviewHovered]);

  const handleManualTabClick = (tabId: ShowcaseTabId) => {
    setActiveTab(tabId);
    setIsDemoPlaying(false);
    moveCursorToTab(tabId);
  };

  const currentTab = SHOWCASE_TABS.find((t) => t.id === activeTab) || SHOWCASE_TABS[0];

  const scrollToSection = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    window.history.replaceState(null, "", `#${id}`);
  };

  return (
    <div id="top" className="min-h-screen bg-background text-foreground font-sans antialiased selection:bg-emerald-500/20">
      {/* Navigation */}
      <header className="sticky top-0 z-50 border-b border-border/80 bg-background/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <img src="/icon.svg" alt="Kebhom" className="w-7 h-7" />
            <span className="font-semibold text-[15px] tracking-tight">Kebhom</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm text-muted-foreground">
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
              href="#security"
              onClick={(e) => scrollToSection(e, "security")}
              className="hover:text-foreground transition-colors"
            >
              ความปลอดภัย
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
            <Button size="sm" asChild className="px-4 font-medium bg-emerald-600 hover:bg-emerald-500 text-white">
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
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(16,185,129,0.12)_1px,transparent_1px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_65%_55%_at_50%_0%,#000_35%,transparent_100%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[460px] bg-[radial-gradient(ellipse_65%_55%_at_50%_0%,rgba(16,185,129,0.14),transparent_70%)] dark:bg-[radial-gradient(ellipse_65%_55%_at_50%_0%,rgba(52,211,153,0.14),transparent_70%)]"
          />

          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-16 pb-16 sm:pt-24 sm:pb-24 space-y-12 sm:space-y-14">
            <div className="max-w-3xl mx-auto text-center space-y-6">
              <h1 className="text-4xl sm:text-5xl lg:text-[3.75rem] font-semibold tracking-[-0.03em] leading-[1.12] text-foreground">
                รู้ทันทีว่าวันนี้
                <br className="hidden sm:inline" />{" "}
                <span className="bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 dark:from-emerald-300 dark:via-emerald-400 dark:to-teal-300 bg-clip-text text-transparent">
                  ใช้เงินได้อีกเท่าไหร่
                </span>
              </h1>

              <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto">
                Kebhom แยกยอดกันเงินหนี้และบิลประจำออกจากงบใช้จ่ายจริงตามรอบเงินเดือนออก
                พร้อมรายงาน 12 เดือน หารบิล แผนปลดหนี้ และคำนวณภาษีไทยในที่เดียว
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                <Button
                  size="lg"
                  asChild
                  className="h-11 px-7 text-sm font-medium gap-2 w-full sm:w-auto bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_10px_30px_-10px_rgba(16,185,129,0.55)]"
                >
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

              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 text-emerald-500" />
                  คอมพิวเตอร์
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Tablet className="w-3.5 h-3.5 text-emerald-500" />
                  แท็บเล็ต
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-emerald-500" />
                  มือถือ
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-emerald-500" />
                  แจ้งเตือน LINE
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-emerald-500" />
                  ใช้งานผ่านเว็บเบราว์เซอร์ได้ทันที
                </span>
              </div>
            </div>

            {/* Product Window Frame */}
            <div className="rounded-2xl border border-emerald-500/20 bg-card shadow-[0_24px_70px_-28px_rgba(0,0,0,0.22),0_0_0_1px_rgba(16,185,129,0.06)] dark:shadow-[0_28px_80px_-28px_rgba(0,0,0,0.75),0_0_60px_-24px_rgba(16,185,129,0.16)] overflow-hidden">
              <div className="px-4 py-3 border-b border-border/80 bg-muted/35 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-border" />
                    <span className="w-2.5 h-2.5 rounded-full bg-border" />
                    <span className="w-2.5 h-2.5 rounded-full bg-border" />
                  </div>
                  <div className="hidden sm:flex items-center gap-1.5 ml-3 px-2.5 py-0.5 rounded-md border border-border/70 bg-background text-[11px] text-muted-foreground font-mono">
                    <Lock className="w-2.5 h-2.5 text-emerald-500" />
                    /dashboard
                  </div>
                </div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  รอบเงินเดือนปัจจุบัน
                </div>
              </div>

              <div className="p-4 sm:p-6 bg-background/60 space-y-5">
                <LandingLiveDemo section="kpi" />
                <LandingLiveDemo section="accounts" />
              </div>
            </div>
          </div>
        </section>

        {/* At a glance */}
        <section className="border-b border-border/80 bg-muted/15">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-14 grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10 md:divide-x divide-border/70">
            {AT_A_GLANCE.map((item, idx) => (
              <div
                key={item.title}
                className={`space-y-2 ${idx === 0 ? "md:pr-8" : idx === 1 ? "md:px-8" : "md:pl-8"}`}
              >
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-foreground">
                  {item.title}
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Signature Concept Deep-Dive */}
        <section className="border-b border-border/80 py-20 sm:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-5 space-y-4">
              <div className="text-xs font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Core Concept
              </div>
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.02em] leading-[1.18] text-foreground">
                เงินคงเหลือในบัญชี
                <br />
                ไม่ใช่เงินที่ใช้ได้จริงทั้งหมด
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                แอปจดรายจ่ายทั่วไปมักให้คุณดูแค่ยอดคงเหลือรวม แต่ Kebhom กันเงินงวดหนี้ บิลประจำ
                และเป้าหมายออมออกไปก่อนตั้งแต่วันเงินเดือนออก คุณจึงเห็นตัวเลขที่ใช้ได้จริงในวันนี้แบบไม่เผลอใช้เกิน
              </p>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-6">
                <div className="flex items-center justify-between text-xs text-muted-foreground font-mono">
                  <span>ตัวอย่างสูตรรอบเงินเดือน (1–31)</span>
                  <span className="text-emerald-600 dark:text-emerald-400">reserved vs budget</span>
                </div>

                <div className="space-y-2.5">
                  <div className="h-3.5 w-full rounded-full bg-muted overflow-hidden flex">
                    <div className="h-full bg-rose-500/80 w-[22%]" title="กันหนี้ & บิลประจำ" />
                    <div className="h-full bg-amber-500/80 w-[18%]" title="เป้าหมายการออม" />
                    <div className="h-full bg-emerald-500 w-[60%]" title="งบใช้จ่ายจริงในรอบนี้" />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-rose-500/80" />
                      กันหนี้ & บิลประจำ
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber-500/80" />
                      เป้าหมายการออม
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-foreground font-medium">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      งบใช้จ่ายจริง
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <div className="rounded-xl border border-border/80 bg-muted/25 p-4 space-y-1">
                    <div className="text-xs text-muted-foreground">รายรับรอบนี้</div>
                    <div className="text-lg font-semibold tabular-nums text-foreground">฿48,500</div>
                  </div>
                  <div className="rounded-xl border border-border/80 bg-muted/25 p-4 space-y-1">
                    <div className="text-xs text-muted-foreground">หักกันเงิน & หนี้</div>
                    <div className="text-lg font-semibold tabular-nums text-rose-500">-฿19,400</div>
                  </div>
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-1">
                    <div className="text-xs text-emerald-700 dark:text-emerald-300">เหลือใช้จ่ายจริง</div>
                    <div className="text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                      ฿29,100
                    </div>
                  </div>
                </div>

                <p className="text-xs text-muted-foreground">
                  * ตัวเลขด้านบนเป็นตัวอย่างเพื่ออธิบายวิธีคำนวณโควตาต่อวันของระบบ
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Real Components Showcase + Animated Demo Cursor */}
        <section
          id="preview"
          className="scroll-mt-16 max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-24 space-y-8"
          onMouseEnter={() => setIsPreviewHovered(true)}
          onMouseLeave={() => setIsPreviewHovered(false)}
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <div className="text-xs font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Live Preview
              </div>
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.02em]">
                หน้าจอจริงของระบบ
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                ดูการทำงานแต่ละส่วนของ Kebhom หรือคลิกสลับแท็บเพื่อทดลองใช้งานด้วยตัวเอง
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div
                ref={tabContainerRef}
                className="relative inline-flex flex-wrap gap-1 p-1 rounded-xl border border-border bg-muted/40 w-fit"
              >
                {SHOWCASE_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabButtonRefs.current[tab.id] = el;
                    }}
                    type="button"
                    onClick={() => handleManualTabClick(tab.id)}
                    className={`relative px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${
                      activeTab === tab.id
                        ? "bg-background text-foreground shadow-sm border border-border/80"
                        : "text-muted-foreground border border-transparent hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}

                {/* Animated Emerald Demo Cursor */}
                {cursorPos.visible && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-0 z-20 hidden sm:block transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{
                      transform: `translate3d(${cursorPos.x}px, ${cursorPos.y}px, 0)`,
                    }}
                  >
                    {isClicking && (
                      <span
                        key={clickPulseKey}
                        className="absolute -top-2 -left-2 w-5 h-5 rounded-full bg-emerald-400/50 animate-ping"
                      />
                    )}
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      className={`drop-shadow-[0_2px_6px_rgba(16,185,129,0.45)] transition-transform duration-150 ${
                        isClicking ? "scale-90" : "scale-100"
                      }`}
                    >
                      <path
                        d="M4 3L19.5 11.2L12.6 13.1L9.8 20L4 3Z"
                        fill="#10b981"
                        stroke="#052e16"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsDemoPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-card text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                aria-label={isDemoPlaying ? "หยุดสาธิตอัตโนมัติ" : "เล่นสาธิตอัตโนมัติ"}
              >
                {isDemoPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5 text-emerald-500" />
                    หยุดสาธิต
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 text-emerald-500" />
                    เล่นสาธิต
                  </>
                )}
              </button>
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

        {/* Feature Highlights */}
        <section id="features" className="scroll-mt-16 border-t border-border/80 bg-muted/15 py-20 sm:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-16">
            <div className="max-w-2xl space-y-2">
              <div className="text-xs font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Features
              </div>
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.02em]">
                เครื่องมือที่หยิบใช้ได้จริงทุกวัน
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                ครอบคลุมตั้งแต่จดรายจ่าย เช็กยอดบัญชีจริง หารบิลกับเพื่อน ไปจนถึงวางแผนหนี้และภาษีไทย
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {FEATURE_HIGHLIGHTS.map((feat) => (
                <div
                  key={feat.title}
                  className="rounded-2xl border border-border bg-card p-6 sm:p-7 space-y-5 hover:border-emerald-500/35 transition-colors"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="w-10 h-10 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <feat.icon className="w-5 h-5" strokeWidth={1.75} />
                    </div>
                    <span className="px-2.5 py-0.5 rounded-md border border-border bg-muted/40 text-[11px] font-mono text-muted-foreground">
                      {feat.badge}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-lg font-semibold text-foreground">{feat.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">{feat.desc}</p>
                  </div>

                  <ul className="space-y-1.5 pt-1">
                    {feat.points.map((pt) => (
                      <li key={pt} className="flex items-center gap-2 text-xs sm:text-sm text-foreground/90">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {/* And the rest */}
            <div className="pt-6 border-t border-border/80 space-y-8">
              <div className="space-y-1">
                <h3 className="text-lg sm:text-xl font-semibold text-foreground">
                  และอื่นๆ ที่ครบในที่เดียว
                </h3>
                <p className="text-sm text-muted-foreground">
                  ไม่ต้องสลับหลายแอปเพื่อดูแลเงินรายวันกับแผนระยะยาว
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
                {MORE_FEATURES.map((item) => (
                  <div key={item.name} className="flex items-start gap-3">
                    <item.icon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" strokeWidth={1.75} />
                    <div className="space-y-0.5">
                      <div className="text-sm font-medium text-foreground">{item.name}</div>
                      <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Privacy/Security & LINE Alerts */}
        <section id="security" className="scroll-mt-16 border-t border-border/80 py-20 sm:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <div className="text-xs font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Privacy & Alerts
              </div>
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.02em]">
                เปิดดูนอกบ้านได้สบายใจ และไม่พลาดวันครบกำหนด
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <Lock className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-foreground">ซ่อนยอดเงิน & ล็อกหน้าจอ</h3>
                    <p className="text-xs text-muted-foreground">Privacy Mask · PIN 4/6 หลัก · WebAuthn</p>
                  </div>
                </div>

                <p className="text-sm text-muted-foreground leading-relaxed">
                  กดปุ่มเดียวเพื่อเบลอตัวเลขทั้งหมดเมื่อต้องเปิดแอปในที่สาธารณะ
                  พร้อมตัวเลือกล็อกก่อนเข้าแอปด้วยรหัส PIN ที่เข้ารหัสด้วย PBKDF2-SHA256 หรือ Face ID / Touch ID
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-xl border border-border/80 bg-muted/25 p-3.5 flex items-start gap-2.5">
                    <EyeOff className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="text-xs font-medium text-foreground">Privacy Mask</div>
                      <p className="text-xs text-muted-foreground">เบลอยอดทั้งแอปในคลิกเดียว</p>
                    </div>
                  </div>
                  <div className="rounded-xl border border-border/80 bg-muted/25 p-3.5 flex items-start gap-2.5">
                    <Fingerprint className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="text-xs font-medium text-foreground">PIN / Face ID</div>
                      <p className="text-xs text-muted-foreground">จำปลดล็อกเฉพาะในแท็บที่เปิด</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <Bell className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-foreground">แจ้งเตือนผ่าน LINE อัตโนมัติ</h3>
                    <p className="text-xs text-muted-foreground">เชื่อมต่อได้จากหน้าตั้งค่าการแจ้งเตือน</p>
                  </div>
                </div>

                <p className="text-sm text-muted-foreground leading-relaxed">
                  ไม่ต้องคอยเปิดแอปเช็กทุกวัน ระบบส่งข้อความแจ้งเตือนตรงเข้า LINE เมื่อมีรายการสำคัญหรือใกล้ครบกำหนดชำระ
                </p>

                <ul className="space-y-2.5 pt-1 text-sm text-foreground/90">
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    เตือนเมื่องบรายหมวดหรือรอบนี้แตะเกณฑ์ที่ตั้งไว้
                  </li>
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    สรุปบิลประจำและงวดหนี้ก่อนถึงวันครบกำหนด
                  </li>
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    ช่วยเตือนรายการให้ยืมและรอรับคืนจากการหารบิล
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Who it's for */}
        <section className="border-t border-border/80 bg-muted/15 py-16 sm:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="space-y-1.5">
              <div className="text-xs font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Who it&apos;s for
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em]">
                เหมาะกับใคร
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {AUDIENCE_LIST.map((person) => (
                <div
                  key={person.title}
                  className="rounded-xl border border-border bg-card p-6 space-y-2"
                >
                  <h3 className="text-base font-semibold text-foreground">{person.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{person.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="scroll-mt-16 border-t border-border/80 max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-24 space-y-12">
          <div className="max-w-2xl space-y-2">
            <div className="text-xs font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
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
                  <span className="text-2xl font-semibold font-mono tabular-nums tracking-tight text-emerald-600 dark:text-emerald-400">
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
        </section>

        {/* Interactive FAQ */}
        <section id="faq" className="scroll-mt-16 border-t border-border/80 bg-muted/15 py-20 sm:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14">
            <div className="lg:col-span-4 space-y-2">
              <div className="text-xs font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                FAQ
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em]">
                คำถามที่พบบ่อย
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                รายละเอียดเรื่องความเป็นส่วนตัว การเช็กยอด หารบิล และการแจ้งเตือน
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
                          isOpen ? "rotate-180 text-emerald-500" : ""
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
      </main>

      {/* Structured Footer */}
      <footer className="border-t border-border/80 bg-muted/15 py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-8">
            <div className="col-span-2 sm:col-span-1 space-y-3">
              <Link href="/" className="flex items-center gap-2">
                <img src="/icon.svg" alt="Kebhom" className="w-6 h-6" />
                <span className="font-semibold text-sm tracking-tight">Kebhom</span>
              </Link>
              <p className="text-xs text-muted-foreground leading-relaxed max-w-[220px]">
                เครื่องมือจัดการการเงินส่วนตัวตามรอบเงินเดือน แยกยอดกันเงินหนี้และบิลออกจากงบใช้จ่ายจริง
              </p>
            </div>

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
                    href="#security"
                    onClick={(e) => scrollToSection(e, "security")}
                    className="hover:text-foreground transition-colors"
                  >
                    ความปลอดภัย
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-semibold text-foreground">ฟีเจอร์เด่น</div>
              <ul className="space-y-2 text-xs sm:text-sm text-muted-foreground">
                <li>หารบิลและกองกลาง</li>
                <li>เช็กยอดบัญชีจริง</li>
                <li>สแกนสลิปบนเครื่อง</li>
                <li>แผนปลดหนี้และภาษีไทย</li>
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
                    href="#how-it-works"
                    onClick={(e) => scrollToSection(e, "how-it-works")}
                    className="hover:text-foreground transition-colors"
                  >
                    วิธีเริ่มใช้งาน
                  </a>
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

          <div className="pt-6 border-t border-border/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
            <div className="flex items-center gap-3">
              <span>© {new Date().getFullYear()} Kebhom. สงวนลิขสิทธิ์</span>
              <span className="hidden sm:inline text-border">·</span>
              <span className="hidden sm:inline">ใช้งานผ่านเว็บเบราว์เซอร์</span>
            </div>
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              กลับขึ้นด้านบน
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
