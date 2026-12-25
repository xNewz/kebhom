import React from "react";
import {
  Sparkles,
  PlusCircle,
  CalendarRange,
  Wallet,
  Zap,
  Target,
  CreditCard,
  Search,
  Compass,
  Bell,
  CheckCircle2,
  Activity,
  BarChart3,
  ListFilter,
  PieChart,
  Download,
  Layers,
  TrendingUp,
  Table2,
  Landmark,
  Briefcase,
  Scale,
  ShieldCheck,
  Flame,
  SlidersHorizontal,
  Milestone,
  CalendarDays,
  Clock,
  PiggyBank,
  MonitorPlay,
  Percent,
  Calculator,
  FileCheck2,
  Receipt,
  Lightbulb,
  Users,
  Utensils,
  ImageDown,
  Hash,
} from "lucide-react";

export interface TourStep {
  id: string;
  title: string;
  description: string;
  tip?: string;
  selectors?: string[];
  placement?: "bottom" | "top" | "right" | "left" | "center";
  icon: React.ElementType;
  accentClass: string;
  /** ถ้าตั้งเป็น true และไม่พบ element บนหน้าจอ จะข้ามขั้นตอนนี้โดยอัตโนมัติ */
  skipIfMissing?: boolean;
}

export interface PageTourConfig {
  route: string;
  pageName: string;
  steps: TourStep[];
}

export const PAGE_TOURS: Record<string, PageTourConfig> = {
  "/": {
    route: "/",
    pageName: "หน้าหลัก",
    steps: [
      {
        id: "welcome",
        title: "ยินดีต้อนรับสู่ Kebhom",
        description:
          "ผู้ช่วยจัดการการเงินส่วนตัวที่รวมทั้งบันทึกรายรับ-รายจ่าย สแกนสลิป คุมงบ แจ้งเตือน LINE และส่งออกรายงานไว้ในที่เดียว มาดูจุดสำคัญทีละขั้น ใช้เวลาไม่ถึง 1 นาทีครับ",
        tip: "กดปุ่มลูกศรซ้าย/ขวาบนคีย์บอร์ด หรือปุ่มด้านล่างเพื่อเลื่อนขั้นตอนได้ตลอด และทุกหน้ามีคู่มือเฉพาะของหน้านั้นด้วย",
        placement: "center",
        icon: Sparkles,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "add-transaction",
        title: "เพิ่มรายการ & สแกนสลิปอัตโนมัติ",
        description:
          "กดปุ่มนี้เพื่อบันทึกรายรับ รายจ่าย หรือโอนเงินระหว่างบัญชี และสามารถอัปโหลดภาพสลิปเพื่อให้ระบบอ่านยอดเงินกับวันเวลาให้ทันที",
        tip: "รองรับการติด #แท็ก ผูกหนี้สิน ผูกเป้าหมายออม และบันทึกเงินให้ยืมพร้อมวันนัดคืน",
        selectors: ['[data-tour="add-transaction"]', '[data-tour="add-transaction-mobile"]'],
        placement: "bottom",
        icon: PlusCircle,
        accentClass: "bg-primary/15 text-primary",
      },
      {
        id: "period-control",
        title: "เลือกเดือน โหมดรอบบิล และตั้งงบ",
        description:
          "สลับมุมมองได้ทั้งแบบ ปฏิทิน (วันที่ 1–31) หรือ รอบบิลตามวันเงินเดือนออก พร้อมปุ่ม 'ตั้งงบ' เพื่อกำหนดงบรวมและเพดานงบแยกตามหมวดหมู่",
        tip: "หากตั้งงบหมวดหมู่ไว้ ระบบจะช่วยเตือนอัตโนมัติเมื่อใช้ใกล้เต็มหรือเกินงบ",
        selectors: ['[data-tour="period-control"]'],
        placement: "bottom",
        icon: CalendarRange,
        accentClass: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
      },
      {
        id: "kpi-strip",
        title: "สรุปยอดสำคัญ 4 ตัวหลัก",
        description:
          "ติดตามเงินคงเหลือรวมทุกบัญชี รายรับ รายจ่าย และยอดสุทธิพร้อมอัตราการออมแบบเรียลไทม์ สามารถกดไอคอนรูปตาด้านบนเพื่อซ่อนยอดเงินได้เมื่ออยู่ในที่สาธารณะ",
        tip: "แตะไอคอน (?) ข้างหัวข้อต่างๆ ได้ทุกหน้าเพื่อดูคำอธิบายวิธีคำนวณ",
        selectors: ['[data-tour="kpi-strip"]'],
        placement: "bottom",
        icon: Wallet,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "quick-templates",
        title: "บันทึกด่วนในคลิกเดียว",
        description:
          "สร้างปุ่มลัดสำหรับค่าใช้จ่ายที่เกิดบ่อย เช่น กาแฟเช้า หรือค่ารถไฟฟ้า กดครั้งเดียวบันทึกทันทีพร้อมปุ่ม 'เลิกทำ' เผื่อกดพลาด",
        selectors: ['[data-tour="quick-templates"]'],
        placement: "bottom",
        icon: Zap,
        accentClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
      },
      {
        id: "budget-section",
        title: "โครงสร้างรายจ่าย & งบประมาณรอบนี้",
        description:
          "เห็นสัดส่วนรายจ่ายทั้ง 4 กลุ่ม (คงที่, ผันแปร, ออม/ลงทุน, ผ่อนหนี้) พร้อมดูยอด 'ใช้ไปวันนี้' โควตาเฉลี่ยต่อวัน และยอดคงเหลือหรือเกินงบในวันนี้",
        selectors: ['[data-tour="budget-section"]'],
        placement: "top",
        icon: Target,
        accentClass: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
      },
      {
        id: "accounts-section",
        title: "บัญชีของฉัน",
        description:
          "รวมยอดเงินคงเหลือของทุกบัญชีธนาคารและกระเป๋าเงิน แตะที่การ์ดบัญชีเพื่อแก้ไขชื่อ เปลี่ยนสี/โลโก้ธนาคาร หรือปรับยอดตั้งต้นได้ตลอด",
        selectors: ['[data-tour="accounts-section"]'],
        placement: "top",
        icon: CreditCard,
        accentClass: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
      },
      {
        id: "transactions-section",
        title: "ค้นหา กรอง และส่งออกธุรกรรม",
        description:
          "ค้นหารายการจากบันทึกช่วยจำ หมวดหมู่ หรือ #แท็ก กรองตามประเภท บัญชี และวันที่ พร้อมสรุปยอดเฉพาะรายการที่กรอง และส่งออกไฟล์ CSV ได้ทันที",
        selectors: ['[data-tour="transactions-section"]'],
        placement: "top",
        icon: Search,
        accentClass: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
      },
      {
        id: "sidebar-nav",
        title: "เมนูวิเคราะห์และวางแผนครบวงจร",
        description:
          "แถบด้านข้างรวมหน้าวิเคราะห์เชิงลึกไว้ครบ ทั้งวิเคราะห์การเงิน, รายงานส่งออก PDF/Excel, มูลค่าสุทธิ, เงินสำรอง & เกษียณ, ปฏิทินการเงิน, เป้าหมายออม, รายจ่ายประจำ, หนี้สิน และคำนวณภาษี",
        selectors: ['[data-tour="sidebar-nav"]'],
        placement: "right",
        icon: Compass,
        accentClass: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
      },
      {
        id: "sidebar-tools",
        title: "แจ้งเตือน LINE & เครื่องมือเสริม",
        description:
          "ตั้งค่าแจ้งเตือนสรุปประจำวัน เตือนเมื่อใช้งบเกิน 80% หรือก่อนถึงวันตัดบิล/จ่ายหนี้ผ่าน LINE รวมถึงจัดการประวัติให้ยืม วิดเจ็ต และสำรองข้อมูลออฟไลน์ได้จากแถบนี้",
        selectors: ['[data-tour="sidebar-tools"]'],
        placement: "right",
        icon: Bell,
        accentClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
      },
      {
        id: "finish",
        title: "พร้อมเริ่มต้นใช้งานแล้ว!",
        description:
          "แนะนำให้เริ่มจากสร้างบัญชีแรกและตั้งงบประมาณรอบนี้ จากนั้นลองบันทึกรายการได้เลย เมื่อเข้าหน้าย่อยอื่นๆ จะมีคู่มือแนะนำเฉพาะของหน้านั้นให้ด้วยครับ",
        placement: "center",
        icon: CheckCircle2,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
    ],
  },

  "/insights": {
    route: "/insights",
    pageName: "วิเคราะห์การเงิน",
    steps: [
      {
        id: "insights-welcome",
        title: "หน้าวิเคราะห์การเงินอัตโนมัติ",
        description:
          "หน้านี้จะช่วยตรวจสุขภาพการเงินของคุณในแต่ละรอบบิล เทียบกับรอบก่อนหน้า และชี้จุดที่ควรระวังหรือหมวดที่คุมรายจ่ายได้ดีให้โดยอัตโนมัติ",
        tip: "สามารถกดไอคอนเข็มทิศที่มุมขวาบน หรือเมนู 'แนะนำการใช้งาน' ด้านข้างเพื่อเปิดคู่มือหน้านี้ซ้ำได้ทุกเมื่อ",
        placement: "center",
        icon: Sparkles,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "insights-period",
        title: "เลือกรอบบิลที่ต้องการวิเคราะห์",
        description:
          "เปลี่ยนเดือนและปีเพื่อดูผลวิเคราะห์ย้อนหลัง โดยระบบจะยึดวันเริ่มรอบบิล (Payday) ตามที่คุณตั้งค่าไว้ในหน้าหลักโดยอัตโนมัติ",
        selectors: ['[data-tour="insights-period"]'],
        placement: "bottom",
        icon: CalendarRange,
        accentClass: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
      },
      {
        id: "insights-kpi",
        title: "4 ตัวชี้วัดสุขภาพการเงิน",
        description:
          "ดูรายจ่ายรวมพร้อม % เทียบรอบก่อน, รายจ่ายเฉลี่ยต่อวันพร้อมคาดการณ์สิ้นรอบ, อัตราการออมสุทธิ และ 'ดัชนีสุขภาพการเงิน' คะแนนเต็ม 100",
        tip: "คะแนน 80 ขึ้นไปถือว่าสุขภาพการเงินดีมาก หากต่ำกว่า 60 ระบบจะระบุสาเหตุไว้ในการ์ดคำแนะนำด้านล่าง",
        selectors: ['[data-tour="insights-kpi"]'],
        placement: "bottom",
        icon: Activity,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "insights-budget",
        title: "แถบติดตามความคืบหน้างบประมาณ",
        description:
          "แสดงเปอร์เซ็นต์การใช้จ่ายเทียบกับงบรวมที่ตั้งไว้ และจำนวนวันที่เหลือในรอบบิลปัจจุบัน สีแถบจะเปลี่ยนเป็นสีส้มเมื่อเกิน 80% และสีแดงเมื่อเกินงบ",
        selectors: ['[data-tour="insights-budget"]'],
        placement: "bottom",
        icon: Target,
        accentClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
        skipIfMissing: true,
      },
      {
        id: "insights-cards",
        title: "ข้อสังเกตและคำแนะนำรายประเด็น",
        description:
          "ระบบจะสรุปประเด็นสำคัญให้ เช่น หมวดที่จ่ายพุ่งเกิน +30%, หมวดที่ใกล้เต็มงบ หรือหมวดที่ประหยัดได้มากขึ้น สามารถกดแท็บกรองดูเฉพาะ 'ควรระวัง' หรือ 'ทำได้ดี'",
        selectors: ['[data-tour="insights-cards"]'],
        placement: "top",
        icon: Lightbulb,
        accentClass: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
      },
      {
        id: "insights-chart",
        title: "กราฟเปรียบเทียบรายหมวด (รอบนี้ vs รอบก่อน)",
        description:
          "เปรียบเทียบสูงสุด 8 หมวดหมู่ที่ใช้จ่ายมากที่สุดแบบแท่งคู่ เพื่อให้เห็นชัดทันทีว่าหมวดไหนใช้เยอะขึ้นหรือลดลงจากรอบก่อนหน้า",
        tip: "นำเมาส์ชี้หรือแตะที่แท่งกราฟเพื่อดูตัวเลขบาทแบบละเอียด",
        selectors: ['[data-tour="insights-chart"]'],
        placement: "top",
        icon: BarChart3,
        accentClass: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
      },
      {
        id: "insights-breakdown",
        title: "รายละเอียดความเปลี่ยนแปลงรายหมวด",
        description:
          "เรียงลำดับหมวดที่จ่ายมากที่สุดพร้อมสัดส่วน % ของรายจ่ายทั้งหมด ยอดรอบก่อน และเปอร์เซ็นต์การเปลี่ยนแปลง (+ / -)",
        selectors: ['[data-tour="insights-breakdown"]'],
        placement: "top",
        icon: ListFilter,
        accentClass: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
      },
      {
        id: "insights-done",
        title: "พร้อมเช็กสุขภาพการเงินแล้ว!",
        description:
          "แนะนำให้เปิดดูหน้านี้สัปดาห์ละครั้งเพื่อปรับจังหวะการใช้เงินให้ทันก่อนสิ้นรอบบิลครับ",
        placement: "center",
        icon: CheckCircle2,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
    ],
  },

  "/reports": {
    route: "/reports",
    pageName: "รายงานเชิงลึก",
    steps: [
      {
        id: "reports-welcome",
        title: "รายงานเชิงลึก & ส่งออกเอกสาร",
        description:
          "รวบรวมภาพรวมรายรับ-รายจ่ายทั้งแบบรายเดือนและรายปี พร้อมกราฟแนวโน้ม 12 เดือน ตารางสรุปรายเดือน และส่งออกเป็นไฟล์ PDF, Excel (.xlsx) หรือ CSV ได้ทันที",
        placement: "center",
        icon: PieChart,
        accentClass: "bg-primary/15 text-primary",
      },
      {
        id: "reports-controls",
        title: "สลับมุมมองรายเดือน / รายปี",
        description:
          "เลือกดูข้อมูลแบบ 'รายเดือน' เพื่อเจาะลึกรายหมวด หรือ 'รายปี' เพื่อดูภาพรวมทั้ง 12 เดือนและเปรียบเทียบกับปีก่อนหน้า",
        selectors: ['[data-tour="reports-controls"]'],
        placement: "bottom",
        icon: CalendarRange,
        accentClass: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
      },
      {
        id: "reports-export",
        title: "ส่งออกรายงาน PDF / Excel / CSV",
        description:
          "กดปุ่ม 'ส่งออก' เพื่อดาวน์โหลดรายงานฉบับสมบูรณ์ ทั้ง PDF ภาษาไทยสวยพร้อมพิมพ์, Excel (.xlsx) แยกชีตพร้อมตาราง และ CSV สำหรับนำไปวิเคราะห์ต่อ",
        tip: "ไฟล์ที่ส่งออกจะตรงกับช่วงเวลาที่คุณเลือกไว้ (รายเดือนหรือรายปี)",
        selectors: ['[data-tour="reports-export"]'],
        placement: "bottom",
        icon: Download,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "reports-kpi",
        title: "สรุปผลประกอบการ 4 ตัวหลัก",
        description:
          "ดูรายรับรวม รายจ่ายรวม พร้อม % เทียบช่วงก่อนหน้า, กระแสเงินสดสุทธิพร้อมค่าเฉลี่ยต่อเดือน/วัน และอัตราการออมรวม",
        selectors: ['[data-tour="reports-kpi"]'],
        placement: "bottom",
        icon: Wallet,
        accentClass: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
      },
      {
        id: "reports-structure",
        title: "โครงสร้างรายจ่าย 4 กลุ่ม",
        description:
          "แบ่งรายจ่ายทั้งหมดออกเป็น 4 กลุ่ม (รายจ่ายคงที่, ผันแปร, ออม/ลงทุน, ผ่อนชำระหนี้) พร้อมเทียบสัดส่วนทั้งต่อรายจ่ายรวมและต่อรายรับ",
        tip: "ช่วยตรวจสอบความสมดุลตามหลัก 50/30/20 ได้ในพริบตา",
        selectors: ['[data-tour="reports-structure"]'],
        placement: "top",
        icon: Layers,
        accentClass: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
      },
      {
        id: "reports-trend",
        title: "กราฟแนวโน้ม 12 เดือน (3 มุมมอง)",
        description:
          "สลับดูได้ 3 รูปแบบ: 'รับ–จ่าย' แบบแท่งคู่, 'สุทธิรายเดือน' ดูว่าเดือนไหนเหลือเก็บหรือขาดทุน และ 'สะสมทั้งปี' ดูยอดเงินออมสะสมตั้งแต่ต้นปี",
        selectors: ['[data-tour="reports-trend"]'],
        placement: "top",
        icon: TrendingUp,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "reports-top5",
        title: "Top 5 หมวดรายจ่ายสูงสุด",
        description:
          "จัดอันดับ 5 หมวดที่ดึงเงินออกจากกระเป๋ามากที่สุดในช่วงเวลานี้ พร้อมจำนวนรายการและสัดส่วนเปอร์เซ็นต์",
        selectors: ['[data-tour="reports-top5"]'],
        placement: "top",
        icon: BarChart3,
        accentClass: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
      },
      {
        id: "reports-categories",
        title: "เจาะลึกทุกหมวดรายรับและรายจ่าย",
        description:
          "แสดงครบทุกหมวดหมู่ที่มีรายการเกิดขึ้น พร้อมจำนวนครั้ง สัดส่วน % และแถบความยาวเปรียบเทียบ",
        selectors: ['[data-tour="reports-categories"]'],
        placement: "top",
        icon: ListFilter,
        accentClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
      },
      {
        id: "reports-monthly-table",
        title: "ตารางสรุปผลรายเดือน (คลิกเจาะลึกได้)",
        description:
          "ในโหมดรายปี ตารางนี้จะสรุปรายรับ รายจ่าย สุทธิ และอัตราการออมครบทั้ง 12 เดือน สามารถคลิกที่แถวของเดือนใดก็ได้เพื่อสลับเข้าไปดูรายละเอียดของเดือนนั้นทันที",
        selectors: ['[data-tour="reports-monthly-table"]'],
        placement: "top",
        icon: Table2,
        accentClass: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
        skipIfMissing: true,
      },
      {
        id: "reports-done",
        title: "พร้อมดูรายงานและส่งออกแล้ว!",
        description:
          "หากมีรายการให้ยืมที่ยังค้างรับ ระบบจะแสดงสรุปไว้ท้ายหน้านี้ด้วย สามารถกดส่งออกเป็น PDF หรือ Excel เก็บไว้ดูรายเดือน/รายปีได้เลยครับ",
        placement: "center",
        icon: CheckCircle2,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
    ],
  },

  "/net-worth": {
    route: "/net-worth",
    pageName: "มูลค่าสุทธิ & พอร์ต",
    steps: [
      {
        id: "networth-welcome",
        title: "ติดตามมูลค่าสุทธิ & พอร์ตสินทรัพย์",
        description:
          "งบดุลส่วนตัวของคุณที่รวมเงินสดในทุกบัญชี พอร์ตการลงทุน เงินให้ยืมรอรับคืน และหักด้วยหนี้สินคงเหลือทั้งหมด เพื่อเห็นความมั่งคั่งสุทธิที่แท้จริง",
        placement: "center",
        icon: Landmark,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "networth-add",
        title: "เพิ่มสินทรัพย์หรือพอร์ตลงทุน",
        description:
          "กดปุ่มนี้เพื่อบันทึกกองทุนรวม หุ้น ทองคำ คริปโต ประกันสะสมทรัพย์ หรืออสังหาฯ โดยระบุต้นทุนและมูลค่าปัจจุบันเพื่อคำนวณกำไร/ขาดทุนอัตโนมัติ",
        tip: "แนะนำให้อัปเดตมูลค่าปัจจุบันเดือนละ 1 ครั้ง เพื่อให้งบดุลและแผนเกษียณแม่นยำ",
        selectors: ['[data-tour="networth-add"]'],
        placement: "bottom",
        icon: PlusCircle,
        accentClass: "bg-primary/15 text-primary",
      },
      {
        id: "networth-kpi",
        title: "สรุปฐานะการเงิน 4 มุมมอง",
        description:
          "แสดงมูลค่าสุทธิ (Net Worth), สินทรัพย์รวมทั้งหมด, มูลค่าพอร์ตพร้อมกำไร/ขาดทุนสะสม และหนี้สินคงเหลือพร้อมอัตราส่วนหนี้ต่อสินทรัพย์",
        selectors: ['[data-tour="networth-kpi"]'],
        placement: "bottom",
        icon: Scale,
        accentClass: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
      },
      {
        id: "networth-trend",
        title: "กราฟแนวโน้มมูลค่าสุทธิ 6 เดือน",
        description:
          "คำนวณย้อนหลังจากกระแสเงินสด พอร์ตลงทุน และหนี้สินตลอด 6 เดือนล่าสุด เพื่อให้เห็นว่าความมั่งคั่งของคุณเติบโตขึ้นอย่างต่อเนื่องหรือไม่",
        selectors: ['[data-tour="networth-trend"]'],
        placement: "top",
        icon: TrendingUp,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "networth-allocation",
        title: "สัดส่วนการกระจายสินทรัพย์",
        description:
          "ดูว่าทรัพย์สินของคุณกระจายอยู่ในเงินสด กองทุน หุ้น ทองคำ หรือลูกหนี้เป็นสัดส่วนเท่าไร เพื่อช่วยปรับพอร์ตไม่ให้กระจุกตัวเกินไป",
        selectors: ['[data-tour="networth-allocation"]'],
        placement: "top",
        icon: PieChart,
        accentClass: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
      },
      {
        id: "networth-portfolio",
        title: "ตารางพอร์ตสินทรัพย์ถือครอง",
        description:
          "จัดการรายการลงทุนทั้งหมดในที่เดียว เห็นต้นทุน มูลค่าปัจจุบัน และกำไร/ขาดทุนทั้งเป็นบาทและ % สามารถกดไอคอนดินสอเพื่ออัปเดตราคาปัจจุบันได้ทันที",
        selectors: ['[data-tour="networth-portfolio"]'],
        placement: "top",
        icon: Briefcase,
        accentClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
      },
      {
        id: "networth-balance-sheet",
        title: "งบดุลฝั่งสินทรัพย์ vs หนี้สิน",
        description:
          "สรุปแยกฝั่งซ้าย (Assets: เงินสด + พอร์ต + เงินให้ยืม) และฝั่งขวา (Liabilities & Equity: หนี้สิน + ความมั่งคั่งสุทธิ) โดยเชื่อมข้อมูลกับหน้าบัญชีและหน้าหนี้สินให้อัตโนมัติ",
        selectors: ['[data-tour="networth-balance-sheet"]'],
        placement: "top",
        icon: Landmark,
        accentClass: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
      },
      {
        id: "networth-done",
        title: "พร้อมอัปเดตพอร์ตแล้ว!",
        description:
          "มูลค่าพอร์ตที่คุณบันทึกในหน้านี้จะถูกส่งต่อไปเป็น 'พอร์ตตั้งต้น' ในหน้ากองทุนฉุกเฉิน & แผนเกษียณให้อัตโนมัติด้วยครับ",
        placement: "center",
        icon: CheckCircle2,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
    ],
  },

  "/planning": {
    route: "/planning",
    pageName: "เงินสำรอง & เกษียณ",
    steps: [
      {
        id: "planning-welcome",
        title: "วางแผนเงินสำรองฉุกเฉิน & เกษียณ (FIRE)",
        description:
          "วัดความพร้อมของเงินสำรองฉุกเฉินจากค่าใช้จ่ายจริงในบัญชี และจำลองการเติบโตของพอร์ตแบบดอกเบี้ยทบต้น 5–30 ปี เพื่อดูว่าคุณจะถึงอิสรภาพทางการเงินเมื่ออายุเท่าไร",
        placement: "center",
        icon: ShieldCheck,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "planning-actions",
        title: "ดึงค่าจริงจากบัญชี & บันทึกแผน",
        description:
          "กด 'ดึงค่าจริงจากบัญชี' เพื่อนำรายจ่ายและเงินออมเฉลี่ยจริงมาใส่ในตัวจำลองทันที และกด 'บันทึกแผน' เพื่อเก็บสมมติฐานของคุณไว้ในระบบ",
        selectors: ['[data-tour="planning-actions"]'],
        placement: "bottom",
        icon: SlidersHorizontal,
        accentClass: "bg-primary/15 text-primary",
      },
      {
        id: "planning-kpi",
        title: "4 ตัวเลขชี้วัดความพร้อม",
        description:
          "ดูจำนวนเดือนของเงินสำรองฉุกเฉินที่มีอยู่, พอร์ตตั้งต้นสำหรับลงทุน, ขนาดพอร์ตเป้าหมาย FIRE ตามกฎ SWR และคาดการณ์จำนวนปี/อายุที่จะถึงเป้าหมาย",
        selectors: ['[data-tour="planning-kpi"]'],
        placement: "bottom",
        icon: Flame,
        accentClass: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
      },
      {
        id: "planning-emergency",
        title: "มาตรวัดเงินสำรองฉุกเฉิน",
        description:
          "เลือกฐานค่าใช้จ่ายเฉลี่ยย้อนหลัง 3 หรือ 6 เดือน และตั้งเป้าเงินสำรอง (3 / 6 / 9 / 12 เดือน) ระบบจะคำนวณให้ว่าต้องเติมเพิ่มอีกเท่าไรและคาดว่าจะครบในกี่เดือน",
        tip: "ขีดสีขาวบนแถบแสดงเกณฑ์ขั้นต่ำ 3 เดือน หากมีเงินสดเกินเป้าหมายสามารถเปิดสวิตช์นำไปรวมเป็นพอร์ตตั้งต้น FIRE ได้",
        selectors: ['[data-tour="planning-emergency"]'],
        placement: "top",
        icon: ShieldCheck,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "planning-real-data",
        title: "ฐานข้อมูลจริงจากบัญชีของคุณ",
        description:
          "สรุปรายรับเฉลี่ย รายจ่ายเฉลี่ย ออมสุทธิต่อเดือน และ 4 หมวดรายจ่ายหลักจริงจากธุรกรรมของคุณ เพื่อให้การวางแผนอยู่บนตัวเลขจริงไม่ใช่การเดา",
        selectors: ['[data-tour="planning-real-data"]'],
        placement: "top",
        icon: Wallet,
        accentClass: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
      },
      {
        id: "planning-simulator",
        title: "แผงจำลองดอกเบี้ยทบต้น & FIRE",
        description:
          "ปรับอายุปัจจุบัน ระยะเวลาจำลอง (5–30 ปี) เงินลงทุนเพิ่มต่อเดือน (DCA) ค่าใช้จ่ายหลังเกษียณ ผลตอบแทนคาดหวัง เงินเฟ้อ และ SWR เพื่อทดลองฉากทัศน์ต่างๆ แบบเรียลไทม์",
        tip: "ลองเปิดสวิตช์ 'แสดงมูลค่าหักเงินเฟ้อ (Real Value)' เพื่อเทียบมูลค่าพอร์ตในอนาคตเป็นอำนาจซื้อเทียบเท่าเงินวันนี้",
        selectors: ['[data-tour="planning-simulator"]'],
        placement: "right",
        icon: SlidersHorizontal,
        accentClass: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
      },
      {
        id: "planning-chart",
        title: "กราฟเส้นทางเติบโตของพอร์ต",
        description:
          "เห็นความต่างระหว่าง 'เงินต้นสะสม' (สีฟ้า) กับ 'มูลค่าพอร์ตรวมพลังดอกเบี้ยทบต้น' (สีเขียว) เทียบกับเส้นประเป้าหมาย FIRE (สีส้ม)",
        selectors: ['[data-tour="planning-chart"]'],
        placement: "top",
        icon: TrendingUp,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "planning-milestones",
        title: "ตารางหมุดหมาย & รายได้ Passive ต่อเดือน",
        description:
          "ดูตัวเลขสรุปทุกช่วง 5 ปี (ปีที่ 5, 10, 15, 20, 25, 30) ทั้งเงินต้น ดอกเบี้ยทบต้น มูลค่าพอร์ต และรายได้ Passive ต่อเดือนที่ถอนใช้ได้ตามอัตรา SWR พร้อมป้าย FIRE เมื่อถึงเป้า",
        selectors: ['[data-tour="planning-milestones"]'],
        placement: "top",
        icon: Milestone,
        accentClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
      },
      {
        id: "planning-done",
        title: "พร้อมวางแผนอนาคตแล้ว!",
        description:
          "ปรับตัวเลขจนได้แผนที่เหมาะกับคุณ แล้วอย่าลืมกด 'บันทึกแผน' ที่มุมขวาบนเก็บไว้นะครับ",
        placement: "center",
        icon: CheckCircle2,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
    ],
  },

  "/calendar": {
    route: "/calendar",
    pageName: "ปฏิทินการเงิน",
    steps: [
      {
        id: "calendar-welcome",
        title: "ปฏิทินการเงิน & คาดการณ์กระแสเงินสด",
        description:
          "เห็นภาพรวมรายรับ-รายจ่ายรายวัน วันเงินเดือนออก กำหนดตัดบิลรายจ่ายประจำ วันครบกำหนดจ่ายหนี้ วันนัดคืนเงิน และกราฟคาดการณ์เงินสดล่วงหน้า 30 วัน",
        placement: "center",
        icon: CalendarDays,
        accentClass: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
      },
      {
        id: "calendar-nav",
        title: "เลื่อนดูเดือนต่างๆ หรือกลับวันนี้",
        description:
          "กดลูกศรซ้าย/ขวาเพื่อดูประวัติย้อนหลังหรือกำหนดการเดือนถัดไป และกดที่ชื่อเดือนตรงกลางเพื่อกระโดดกลับมาที่วันนี้ได้ทันที",
        selectors: ['[data-tour="calendar-nav"]'],
        placement: "bottom",
        icon: CalendarRange,
        accentClass: "bg-primary/15 text-primary",
      },
      {
        id: "calendar-kpi",
        title: "สรุปกระแสเงินสดและกำหนดการเดือนนี้",
        description:
          "ดูยอดเงินสดปัจจุบันพร้อมค่าใช้จ่ายเฉลี่ยต่อวัน, ยอดบิลประจำเดือนนี้, จำนวนกำหนดการทั้งหมด และยอดเงินสดคาดการณ์อีก 30 วันข้างหน้า",
        tip: "หากยอดคาดการณ์ 30 วันมีโอกาสติดลบ การ์ดใบขวาสุดจะขึ้นสีแดงเตือนทันที",
        selectors: ['[data-tour="calendar-kpi"]'],
        placement: "bottom",
        icon: Wallet,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "calendar-grid",
        title: "ปฏิทินรายวันพร้อมจุดสีแจ้งเตือน",
        description:
          "แต่ละวันจะแสดงยอดรับ (สีเขียว) ยอดจ่าย (สีแดง) และจุดสีมุมขวาบนแทนวันเริ่มรอบบิล บิลประจำ (สีส้ม) วันจ่ายหนี้ (สีม่วง) และวันนัดคืนเงิน (สีฟ้า)",
        tip: "คลิกที่ช่องวันที่ใดก็ได้เพื่อดูรายละเอียดทั้งหมดของวันนั้นทางด้านขวา",
        selectors: ['[data-tour="calendar-grid"]'],
        placement: "top",
        icon: CalendarDays,
        accentClass: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
      },
      {
        id: "calendar-day-detail",
        title: "รายละเอียดของวันที่เลือก",
        description:
          "แสดงครบทั้ง 'กำหนดการ / แจ้งเตือน' ที่ตรงกับวันนั้น และ 'รายการธุรกรรม' ที่บันทึกไว้จริง ช่วยเช็กได้ง่ายว่าวันนี้มีบิลอะไรรอตัดอยู่บ้าง",
        selectors: ['[data-tour="calendar-day-detail"]'],
        placement: "left",
        icon: Clock,
        accentClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
      },
      {
        id: "calendar-forecast",
        title: "กราฟคาดการณ์กระแสเงินสด 30 วันข้างหน้า",
        description:
          "จำลองยอดเงินสดคงเหลือรายวันล่วงหน้า 30 วัน โดยหักบิลประจำตามวันที่ตัดจริงและค่าใช้จ่ายเฉลี่ยรายวัน เพื่อให้เตรียมเงินในบัญชีได้ทันก่อนเงินขาดมือ",
        tip: "เส้นประสีแดงคือระดับ ฿0 หากกราฟแตะหรือต่ำกว่าเส้นนี้แสดงว่าควรเตรียมเติมเงินหรือลดรายจ่าย",
        selectors: ['[data-tour="calendar-forecast"]'],
        placement: "top",
        icon: TrendingUp,
        accentClass: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
      },
      {
        id: "calendar-done",
        title: "ไม่พลาดทุกกำหนดชำระเงินแล้ว!",
        description:
          "เพียงบันทึกบิลประจำและวันครบกำหนดหนี้ไว้ในระบบ ปฏิทินนี้จะอัปเดตและคาดการณ์กระแสเงินสดให้คุณอัตโนมัติครับ",
        placement: "center",
        icon: CheckCircle2,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
    ],
  },

  "/goals": {
    route: "/goals",
    pageName: "เป้าหมายการออม",
    steps: [
      {
        id: "goals-welcome",
        title: "วางแผนและติดตามเป้าหมายการออม",
        description:
          "ตั้งเป้าหมายการออมแยกเป็นกระปุก เช่น เที่ยวต่างประเทศ ดาวน์รถ หรือกองทุนสำรอง พร้อมคำนวณยอดออมแนะนำต่อเดือน/วันให้อัตโนมัติ",
        placement: "center",
        icon: Target,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "goals-add",
        title: "สร้างเป้าหมายการออมใหม่",
        description:
          "กดปุ่มนี้เพื่อตั้งชื่อเป้าหมาย กำหนดยอดเงินที่ต้องการ เงินตั้งต้น (ถ้ามี) เลือกไอคอน/สี และกำหนดวันครบกำหนดเพื่อให้ระบบช่วยคำนวณยอดออมแนะนำ",
        selectors: ['[data-tour="goals-add"]'],
        placement: "bottom",
        icon: PlusCircle,
        accentClass: "bg-primary/15 text-primary",
      },
      {
        id: "goals-kpi",
        title: "ภาพรวมความคืบหน้าการออม",
        description:
          "ติดตามยอดออมสะสมรวมทุกเป้าหมาย, ยอดเป้าหมายรวมที่ต้องออมเพิ่ม, จำนวนเป้าหมายที่สำเร็จแล้ว และยอดเงินที่คุณออมเพิ่มได้ในเดือนนี้",
        selectors: ['[data-tour="goals-kpi"]'],
        placement: "bottom",
        icon: PiggyBank,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "goals-toolbar",
        title: "กรองสถานะและเรียงลำดับเป้าหมาย",
        description:
          "สลับดูเฉพาะเป้าหมายที่ 'กำลังออม' หรือ 'สำเร็จแล้ว' และเรียงลำดับตามความใกล้สำเร็จ ใกล้ครบกำหนด หรือยอดที่ต้องออมเพิ่มได้",
        selectors: ['[data-tour="goals-toolbar"]'],
        placement: "bottom",
        icon: ListFilter,
        accentClass: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
        skipIfMissing: true,
      },
      {
        id: "goals-grid",
        title: "การ์ดเป้าหมาย & ปุ่มออมเพิ่ม",
        description:
          "แต่ละการ์ดแสดงแถบความคืบหน้า ยอดที่ยังต้องออมเพิ่ม และยอดแนะนำต่อเดือน/วัน กดปุ่ม 'ออมเพิ่ม' บนการ์ดเพื่อหักเงินจากบัญชีมาเติมเข้าเป้าหมายและลงประวัติธุรกรรมให้ทันที",
        tip: "สามารถกดเมนู 3 จุดมุมขวาบนของการ์ดเพื่อแก้ไขหรือลบเป้าหมายได้ตลอด",
        selectors: ['[data-tour="goals-grid"]'],
        placement: "top",
        icon: Target,
        accentClass: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
      },
      {
        id: "goals-done",
        title: "พร้อมปั้นเป้าหมายแรกแล้ว!",
        description:
          "ลองตั้งเป้าหมายที่อยากได้พร้อมวันครบกำหนด แล้วค่อยๆ กด 'ออมเพิ่ม' ทุกครั้งที่มีเงินเหลือเก็บนะครับ",
        placement: "center",
        icon: CheckCircle2,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
    ],
  },

  "/subscriptions": {
    route: "/subscriptions",
    pageName: "รายจ่ายประจำ",
    steps: [
      {
        id: "subs-welcome",
        title: "จัดการรายจ่ายประจำ & ค่าสมาชิก",
        description:
          "รวมค่าบริการที่ต้องจ่ายซ้ำทุกเดือนหรือทุกปี เช่น เน็ตบ้าน มือถือ สตรีมมิ่ง หรือฟิตเนส เพื่อให้รู้ต้นทุนแฝงรวมและไม่ลืมวันตัดบิล",
        placement: "center",
        icon: MonitorPlay,
        accentClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
      },
      {
        id: "subs-add",
        title: "เพิ่มรายการรายจ่ายประจำ",
        description:
          "กดปุ่มนี้เพื่อเพิ่มบริการใหม่ ระบุยอดเงิน รอบตัดบิล (รายเดือนหรือรายปี) บัญชีที่ใช้จ่าย และวันที่ตัดบิลรอบถัดไป",
        tip: "รายการที่เพิ่มไว้จะไปแสดงบนหน้าปฏิทินการเงินและใช้คำนวณคาดการณ์กระแสเงินสด 30 วันให้อัตโนมัติ",
        selectors: ['[data-tour="subs-add"]'],
        placement: "bottom",
        icon: PlusCircle,
        accentClass: "bg-primary/15 text-primary",
      },
      {
        id: "subs-kpi",
        title: "สรุปภาระค่าบริการประจำ",
        description:
          "เห็นต้นทุนเฉลี่ยต่อเดือน (แปลงรายการรายปีมาหาร 12 ให้แล้ว), ประมาณการรวมตลอดทั้งปี, ยอดที่จะตัดบิลภายใน 7 วันข้างหน้า และจำนวนรายการที่ใช้งานอยู่",
        selectors: ['[data-tour="subs-kpi"]'],
        placement: "bottom",
        icon: Wallet,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "subs-toolbar",
        title: "กรองสถานะและเรียงตามวันตัดบิล",
        description:
          "เลือกดูเฉพาะรายการที่ 'ใช้งานอยู่' หรือ 'พักใช้งาน' และเรียงตาม 'ใกล้ตัดบิลที่สุด' หรือ 'ยอดเงินสูงสุด' เพื่อเช็กว่ารายการไหนกินงบเยอะสุด",
        selectors: ['[data-tour="subs-toolbar"]'],
        placement: "bottom",
        icon: ListFilter,
        accentClass: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
        skipIfMissing: true,
      },
      {
        id: "subs-list",
        title: "บันทึกการจ่ายและพักบิล",
        description:
          "เมื่อชำระบิลแล้ว กด “จ่าย” กรอกยอดจริง เลือกบัญชีและวันที่ แล้วกดยืนยันเพื่อบันทึกทีละงวด พักรายการได้จากเมนูบนการ์ด",
        tip: "หากเปิดแจ้งเตือน LINE ในแถบด้านข้าง ระบบจะช่วยเตือนล่วงหน้าก่อนถึงวันตัดบิลให้ด้วย",
        selectors: ['[data-tour="subs-list"]'],
        placement: "top",
        icon: Clock,
        accentClass: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
      },
      {
        id: "subs-done",
        title: "คุมค่าบริการประจำได้อยู่หมัด!",
        description:
          "ลองตรวจสอบรายการรายปีและรายเดือนทั้งหมด แล้วพักบริการที่ไม่ได้ใช้เพื่อลดรายจ่ายแฝงกันครับ",
        placement: "center",
        icon: CheckCircle2,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
    ],
  },

  "/debts": {
    route: "/debts",
    pageName: "จัดการหนี้สิน",
    steps: [
      {
        id: "debts-welcome",
        title: "จัดการหนี้สิน กันเงินรอบเงินเดือน & วางแผนปลดหนี้",
        description:
          "รวมหนี้ทั้งแบบยอดรวม (บัตรเครดิต/สินเชื่อ) และแบบกำหนดยอดรายงวด (ผ่อนชำระตามใบแจ้งหนี้) ไว้ในที่เดียว พร้อมระบบกันเงินตามรอบเงินเดือน ปฏิทินจ่ายหนี้และบิล และเครื่องมือจำลองแผนปลดหนี้",
        tip: "แตะไอคอน (?) ข้างหัวข้อต่างๆ เพื่อดูสูตรและเงื่อนไขการคำนวณแต่ละส่วนได้ทุกเมื่อ",
        placement: "center",
        icon: CreditCard,
        accentClass: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
      },
      {
        id: "debts-add",
        title: "เพิ่มหนี้ได้ทั้งแบบเดิมและกำหนดยอดรายงวด",
        description:
          "เลือกเพิ่มหนี้ 'แบบเดิม' (ยอดรวม ยอดคงเหลือ ดอกเบี้ยต่อปี ขั้นต่ำต่อเดือน) หรือ 'กำหนดยอดรายงวด' (ใส่วันครบกำหนดและยอดจริงแต่ละงวด มีปุ่มเพิ่มทีละ 1 หรือ 6 เดือน) พร้อมตั้งเงื่อนไขการโปะและค่าปรับปิดยอดสำหรับตัวจำลอง",
        tip: "ยอดหนี้คงเหลือจะเชื่อมไปหักในหน้ามูลค่าสุทธิ (Net Worth) และแสดงกำหนดจ่ายในปฏิทินให้อัตโนมัติ",
        selectors: ['[data-tour="debts-add"]'],
        placement: "bottom",
        icon: PlusCircle,
        accentClass: "bg-primary/15 text-primary",
      },
      {
        id: "debts-kpi",
        title: "สรุปภาระหนี้และดอกเบี้ยเฉลี่ย",
        description:
          "ติดตามยอดหนี้คงเหลือรวม, ยอดที่ชำระลดต้นไปแล้ว, จำนวนก้อนที่ปลดหนี้สำเร็จ และดอกเบี้ยเฉลี่ยถ่วงน้ำหนักของหนี้แบบเดิม (ไม่รวมแผนรายงวด) พร้อมชี้ก้อนที่ดอกเบี้ยสูงที่สุด",
        selectors: ['[data-tour="debts-kpi"]'],
        placement: "bottom",
        icon: Percent,
        accentClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
      },
      {
        id: "debts-calendar",
        title: "กันเงินตามรอบเงินเดือน & ปฏิทินจ่ายหนี้และบิล",
        description:
          "สรุปยอดที่ต้องกันไว้จ่ายงวดหนี้และบิลประจำทั้ง 'เงินเดือนรอบนี้' และ 'รอบหน้า' แจ้งเตือนทันทีหากเงินสดอาจไม่พอในรอบนี้ พร้อมรายการเรียงตามวันครบกำหนดและปุ่ม 'จ่าย' เพื่อบันทึกชำระแต่ละงวดได้ทันที",
        tip: "ระบบคำนวณตามวันเงินเดือนออกที่ตั้งไว้ในหน้าหลัก โดยไม่โอนเงินจริง และนับรวมยอดค้างชำระให้ในรอบปัจจุบัน",
        selectors: ['[data-tour="debts-calendar"]'],
        placement: "top",
        icon: CalendarDays,
        accentClass: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
        skipIfMissing: true,
      },
      {
        id: "debts-required",
        title: "แผนชำระหนี้ตามงวดบังคับรายรอบเงินเดือน",
        description:
          "รวบรวมหนี้แบบกำหนดยอดรายงวดทุกก้อนมาจัดกลุ่มตามรอบเงินเดือน เพื่อให้เห็นยอดบังคับที่ต้องกันไว้ในแต่ละรอบล่วงหน้าจนถึงงวดสุดท้าย แตะแต่ละรอบเพื่อคลี่ดูรายละเอียดทีละก้อนได้",
        tip: "ยอดนี้แยกจากบิลประจำ และเมื่อบันทึกการจ่าย ระบบจะตัดงวดที่เก่าที่สุดให้ก่อนโดยอัตโนมัติ",
        selectors: ['[data-tour="debts-required"]'],
        placement: "top",
        icon: CalendarRange,
        accentClass: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
        skipIfMissing: true,
      },
      {
        id: "debts-planner",
        title: "จำลองแผนปลดหนี้ & กราฟเส้นทางปลดหนี้",
        description:
          "เลือกเทียบกลยุทธ์ 'ดอกเบี้ยสูงก่อน' (Avalanche) กับ 'ยอดน้อยก่อน' (Snowball) ใส่งบปกติและยอดโปะเพิ่มต่อเดือน แตะตารางเปรียบเทียบยอดโปะเพื่อดูเดือนที่ปิดหนี้ ยอดประหยัดสุทธิ และแผนจ่ายรายเดือนแบบละเอียด",
        tip: "กด 'บันทึกแผนไว้เทียบ' เหนือกราฟเส้นทางปลดหนี้ เพื่อเก็บเป้าหมายตั้งต้นไว้เทียบกับยอดจ่ายจริงในแต่ละเดือน",
        selectors: ['[data-tour="debts-planner"]'],
        placement: "top",
        icon: TrendingUp,
        accentClass: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
        skipIfMissing: true,
      },
      {
        id: "debts-toolbar",
        title: "กรองสถานะและเรียงลำดับหนี้",
        description:
          "สลับดูเฉพาะหนี้ที่ 'กำลังผ่อน' หรือ 'ปลดหนี้แล้ว' และเรียงลำดับตามยอดคงเหลือสูงสุด, ดอกเบี้ยสูงสุด (Avalanche), ยอดน้อยสุดก่อน (Snowball) หรือวันครบกำหนดชำระ",
        selectors: ['[data-tour="debts-toolbar"]'],
        placement: "bottom",
        icon: ListFilter,
        accentClass: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
        skipIfMissing: true,
      },
      {
        id: "debts-grid",
        title: "การ์ดหนี้ ตารางงวด & ปุ่มจ่ายหนี้",
        description:
          "ดูยอดคงเหลือ แถบความคืบหน้า ยอดที่จ่ายผ่านระบบแล้ว และคลี่ดูตารางงวดถัดไปสำหรับหนี้รายงวด กดปุ่ม 'จ่ายหนี้' เพื่อบันทึกรายจ่าย ตัดเงินจากบัญชี และลดยอดหนี้หรือตัดงวดให้อัตโนมัติ",
        tip: "กดเมนู 3 จุดมุมขวาบนของการ์ดเพื่อแก้ไขเงื่อนไขการโปะ ตารางงวด หรือลบรายการหนี้ได้ตลอด",
        selectors: ['[data-tour="debts-grid"]'],
        placement: "top",
        icon: CreditCard,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "debts-done",
        title: "พร้อมจัดการและวางแผนปลดหนี้แล้ว!",
        description:
          "ทุกครั้งที่จ่ายค่างวด แนะนำให้กดปุ่ม 'จ่าย' ในปฏิทินหรือปุ่ม 'จ่ายหนี้' บนการ์ด เพื่อให้ยอดคงเหลือ แผนกันเงิน และกราฟเส้นทางปลดหนี้อัปเดตตรงกันเสมอครับ",
        placement: "center",
        icon: CheckCircle2,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
    ],
  },

  "/tax": {
    route: "/tax",
    pageName: "คำนวณภาษีเงินได้",
    steps: [
      {
        id: "tax-welcome",
        title: "คำนวณภาษีเงินได้บุคคลธรรมดา",
        description:
          "ช่วยประเมินภาษีที่ต้องชำระแบบขั้นบันได (0%–35%) ตรวจสอบว่าถึงเกณฑ์ต้องยื่นแบบหรือไม่ และแนะนำยอดลดหย่อนเพิ่มเพื่อลดฐานภาษีให้ทันที",
        placement: "center",
        icon: Calculator,
        accentClass: "bg-primary/15 text-primary",
      },
      {
        id: "tax-source",
        title: "เลือกโหมดกรอกเอง หรือดึงจากระบบอัตโนมัติ",
        description:
          "สลับระหว่าง 'กรอกเอง' เพื่อจำลองรายได้ตามต้องการ หรือ 'ดึงจากระบบ' เพื่อรวมยอดรายรับทั้งหมดที่คุณบันทึกไว้ในปีนี้โดยอัตโนมัติ (ไม่นับเงินรับคืนหนี้)",
        selectors: ['[data-tour="tax-source"]'],
        placement: "bottom",
        icon: SlidersHorizontal,
        accentClass: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
      },
      {
        id: "tax-kpi",
        title: "สรุปตัวเลขภาษี 4 ตัวหลัก",
        description:
          "เห็นเงินได้รวมทั้งปี, เงินได้สุทธิหลังหักค่าใช้จ่ายและค่าลดหย่อน, ยอดภาษีที่ต้องชำระ (พร้อมค่าเฉลี่ยต่อเดือน) และฐานภาษีสูงสุดเทียบกับอัตราภาษีแท้จริง",
        selectors: ['[data-tour="tax-kpi"]'],
        placement: "bottom",
        icon: Receipt,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "tax-filing-status",
        title: "ตรวจสอบเกณฑ์การยื่นแบบภาษี",
        description:
          "แถบนี้จะบอกว่าคุณ 'ถึงเกณฑ์ต้องยื่นแบบ' หรือไม่ตามกฎหมายกรมสรรพากรและสถานภาพที่เลือก แม้ภาษีที่ต้องจ่ายจะเป็น ฿0 ก็ยังต้องยื่นแบบหากรายได้ถึงเกณฑ์",
        selectors: ['[data-tour="tax-filing-status"]'],
        placement: "bottom",
        icon: FileCheck2,
        accentClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
      },
      {
        id: "tax-inputs",
        title: "กรอกรายได้ สถานภาพ และปุ่มลัดค่าลดหย่อน",
        description:
          "กรอกเงินเดือน (เลือกได้ทั้งต่อเดือนหรือต่อปี) รายได้ทางอื่น สถานภาพ และค่าลดหย่อนรวม โดยมีปุ่มลัดด้านล่างสำหรับกดบวกประกันสังคม ประกันชีวิต หรือกองทุนลดหย่อนได้อย่างรวดเร็ว",
        tip: "ค่าลดหย่อนเริ่มต้นตั้งไว้ที่ 60,000 บาท (ลดหย่อนส่วนตัว) สามารถแก้ไขหรือกดปุ่มลัดบวกเพิ่มได้ทันที",
        selectors: ['[data-tour="tax-inputs"]'],
        placement: "right",
        icon: Calculator,
        accentClass: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
      },
      {
        id: "tax-waterfall",
        title: "สรุปเงินได้สุทธิ & คำแนะนำลดฐานภาษี",
        description:
          "แสดงขั้นตอนการหักค่าใช้จ่ายเหมา 50% (สูงสุด 100,000 บาท) และค่าลดหย่อน พร้อมกล่องคำแนะนำหากคุณมีภาษีต้องจ่าย ว่าระบุลดหย่อนเพิ่มอีกเท่าไรจะลดฐานภาษีลงได้",
        selectors: ['[data-tour="tax-waterfall"]'],
        placement: "top",
        icon: Lightbulb,
        accentClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
      },
      {
        id: "tax-brackets",
        title: "ตารางคำนวณภาษีแบบขั้นบันได",
        description:
          "แจกแจงให้เห็นชัดเจนทีละช่วงรายได้ตั้งแต่อัตรา 0% (ยกเว้น 150,000 บาทแรก) จนถึง 35% ว่าเงินได้ของคุณถูกคิดภาษีในแต่ละขั้นกี่บาท",
        selectors: ['[data-tour="tax-brackets"]'],
        placement: "top",
        icon: Table2,
        accentClass: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
      },
      {
        id: "tax-done",
        title: "พร้อมวางแผนภาษีแล้ว!",
        description:
          "ลองปรับยอดค่าลดหย่อนเพื่อดูภาษีที่ประหยัดได้ล่วงหน้าก่อนสิ้นปี เพื่อวางแผนซื้อกองทุนหรือประกันให้คุ้มค่าที่สุดครับ",
        placement: "center",
        icon: CheckCircle2,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
    ],
  },

  "/split-bill": {
    route: "/split-bill",
    pageName: "หารบิล & กองกลาง",
    steps: [
      {
        id: "split-welcome",
        title: "หารบิล & กองกลางทริป",
        description:
          "หน้านี้ช่วยแตกบิลที่จ่ายไปก่อนเป็นรายจ่ายจริงส่วนของคุณ และสร้างรายการ 'ให้ยืม' (รอรับคืน) ของเพื่อนแต่ละคนให้อัตโนมัติ พร้อมรูปสรุปบิล PNG และข้อความคัดลอกส่งทวงในแชทได้ทันที",
        tip: "กดปุ่มเข็มทิศมุมขวาบน หรือเมนู 'แนะนำการใช้งาน' ด้านข้างเพื่อเปิดคู่มือหน้านี้ซ้ำได้ทุกเมื่อ",
        placement: "center",
        icon: Receipt,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "split-basics",
        title: "กรอกข้อมูลบิลหลัก",
        description:
          "ใส่ชื่อบิล บัญชีที่ใช้จ่าย หมวดรายจ่ายส่วนของคุณ และวันเวลา หากเลือกโหมด 'แยกตามเมนู' ระบบจะคำนวณยอดรวมทั้งหมดให้อัตโนมัติจากราคาอาหาร",
        selectors: ['[data-tour="split-basics"]'],
        placement: "bottom",
        icon: Wallet,
        accentClass: "bg-primary/15 text-primary",
      },
      {
        id: "split-mode",
        title: "เลือกวิธีหารได้ 3 แบบ",
        description:
          "สลับได้ตามสถานการณ์: 'แยกตามเมนู' เมื่อแต่ละคนสั่งไม่เหมือนกัน, 'หารเท่ากัน' สำหรับแชร์เท่าๆ กันทั้งโต๊ะ หรือ 'กำหนดเอง' เพื่อกรอกยอดแต่ละคนตรงๆ",
        selectors: ['[data-tour="split-mode"]'],
        placement: "bottom",
        icon: SlidersHorizontal,
        accentClass: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
      },
      {
        id: "split-participants",
        title: "เพิ่มรายชื่อผู้ร่วมบิล",
        description:
          "ติ๊ก 'ส่วนของฉัน' หากคุณร่วมจ่ายด้วย (หรือเอาออกถ้าจ่ายแทนเพื่อนทั้งหมด) แล้วเพิ่มชื่อเพื่อนได้ไม่จำกัด พร้อมปุ่มลัดจากรายชื่อเพื่อนที่เคยยืมล่าสุด",
        tip: "เมื่อบันทึกแล้ว ชื่อเพื่อนแต่ละคนจะถูกใช้สร้างรายการ 'ให้ยืม' เพื่อให้ตามยอดคืนง่ายขึ้น",
        selectors: ['[data-tour="split-participants"]'],
        placement: "top",
        icon: Users,
        accentClass: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
      },
      {
        id: "split-items",
        title: "ใส่ราคาแต่ละเมนู & เลือกคนกิน",
        description:
          "เพิ่มรายการอาหารพร้อมราคา แล้วแตะเลือกชื่อคนที่กินในแต่ละเมนู (หรือกด 'ทุกคน') ระบบจะหารเฉพาะคนที่เลือกให้อัตโนมัติ พร้อมช่องใส่ Service Charge และ VAT (%)",
        tip: "มีปุ่มลัด 10% สำหรับ Service Charge และ 7% สำหรับ VAT ให้กดใช้ได้ทันที",
        selectors: ['[data-tour="split-items"]'],
        placement: "top",
        icon: Utensils,
        accentClass: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
        skipIfMissing: true,
      },
      {
        id: "split-meta",
        title: "ติดแท็กทริป & กำหนดวันนัดคืน",
        description:
          "เพิ่ม #แท็กทริป หรือกลุ่มเพื่อค้นหารวมกันภายหลัง (ระบบติด #หารบิล ให้อัตโนมัติ) และตั้งวันนัดคืนเพื่อให้ไปขึ้นเตือนบนปฏิทินการเงิน",
        selectors: ['[data-tour="split-meta"]'],
        placement: "top",
        icon: Hash,
        accentClass: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
      },
      {
        id: "split-preview",
        title: "ตัวอย่างรูปบิลสรุป PNG",
        description:
          "ระบบจะสร้างรูปสรุปบิลแบบเรียลไทม์พร้อมยอดของแต่ละคน ให้กด 'บันทึกรูป (PNG)' หรือ 'แชร์' ส่งเข้ากลุ่มแชทให้เพื่อนได้ทันทีโดยไม่ต้องแคปหน้าจอ",
        selectors: ['[data-tour="split-preview"]'],
        placement: "left",
        icon: ImageDown,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
      {
        id: "split-actions",
        title: "คัดลอกสรุป & บันทึกเข้าระบบ",
        description:
          "กด 'คัดลอกสรุป' เพื่อนำข้อความสรุปยอดไปวางในแชท หรือกด 'บันทึกหารบิลเข้าระบบ' เพื่อตัดรายจ่ายส่วนของคุณและสร้างยอดรอรับคืนของเพื่อนทุกคนพร้อมกันในคลิกเดียว",
        selectors: ['[data-tour="split-actions"]'],
        placement: "top",
        icon: CheckCircle2,
        accentClass: "bg-primary/15 text-primary",
      },
      {
        id: "split-history",
        title: "รายการหารบิลล่าสุด",
        description:
          "รวมรายการที่ติดแท็ก #หารบิล ล่าสุดไว้ทางขวาเพื่อให้ตรวจสอบย้อนหลังได้รวดเร็วทั้งส่วนของคุณและยอดที่รอรับคืน",
        selectors: ['[data-tour="split-history"]'],
        placement: "left",
        icon: Clock,
        accentClass: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
        skipIfMissing: true,
      },
      {
        id: "split-done",
        title: "พร้อมหารบิลกับเพื่อนแล้ว!",
        description:
          "เมื่อเพื่อนโอนคืนมาแล้ว สามารถเข้าไปกดรับคืนได้ที่เมนู 'ประวัติให้ยืม-คืนเงิน' เพื่อปิดยอดรอรับคืนให้ตรงกับความเป็นจริงครับ",
        placement: "center",
        icon: CheckCircle2,
        accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      },
    ],
  },
};

export function getPageTourConfig(pathname: string): PageTourConfig | null {
  const normalized = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  return PAGE_TOURS[normalized] ?? null;
}
