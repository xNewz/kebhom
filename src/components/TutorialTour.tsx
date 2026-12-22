"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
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
  ChevronLeft,
  ChevronRight,
  X,
  Lightbulb,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "kebhom_tutorial_done_v1";

interface TourStep {
  id: string;
  title: string;
  description: string;
  tip?: string;
  selectors?: string[];
  placement?: "bottom" | "top" | "right" | "left" | "center";
  icon: React.ElementType;
  accentClass: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: "welcome",
    title: "ยินดีต้อนรับสู่ Kebhom",
    description:
      "ผู้ช่วยจัดการการเงินส่วนตัวที่รวมทั้งบันทึกรายรับ-รายจ่าย สแกนสลิป คุมงบ แจ้งเตือน LINE และส่งออกรายงานไว้ในที่เดียว มาดูจุดสำคัญทีละขั้น ใช้เวลาไม่ถึง 1 นาทีครับ",
    tip: "กดปุ่มลูกศรซ้าย/ขวาบนคีย์บอร์ด หรือปุ่มด้านล่างเพื่อเลื่อนขั้นตอนได้ตลอด",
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
      "แถบด้านข้างรวมหน้าวิเคราะห์เชิงลึกไว้ครบ ทั้งผู้ช่วย AI, รายงานส่งออก PDF/Excel, มูลค่าสุทธิ, เงินสำรอง & เกษียณ, ปฏิทินการเงิน, เป้าหมายออม, รายจ่ายประจำ, หนี้สิน และคำนวณภาษี",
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
      "แนะนำให้เริ่มจากสร้างบัญชีแรกและตั้งงบประมาณรอบนี้ จากนั้นลองบันทึกรายการได้เลย หากต้องการเปิดดูคู่มือนี้อีกครั้ง สามารถกดเมนู 'แนะนำการใช้งาน' ที่แถบด้านข้างได้ทุกเมื่อครับ",
    placement: "center",
    icon: CheckCircle2,
    accentClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  },
];

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function findVisibleTarget(selectors?: string[]): HTMLElement | null {
  if (!selectors || selectors.length === 0) return null;
  for (const sel of selectors) {
    const el = document.querySelector<HTMLElement>(sel);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return el;
    }
  }
  return null;
}

export function TutorialTour() {
  const pathname = usePathname();
  const router = useRouter();

  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<Rect | null>(null);
  const [cardPos, setCardPos] = useState<{ top: number; left: number; centered: boolean }>({
    top: 0,
    left: 0,
    centered: true,
  });

  const cardRef = useRef<HTMLDivElement>(null);
  const pendingLaunchRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const startTour = useCallback(() => {
    if (pathname !== "/") {
      pendingLaunchRef.current = true;
      router.push("/?tour=1");
      return;
    }
    setStepIndex(0);
    setIsOpen(true);
  }, [pathname, router]);

  const finishTour = useCallback(() => {
    setIsOpen(false);
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // ignore storage errors
    }
  }, []);

  // Listen for manual trigger event
  useEffect(() => {
    const onStart = () => startTour();
    window.addEventListener("kebhom:start-tour", onStart);
    return () => window.removeEventListener("kebhom:start-tour", onStart);
  }, [startTour]);

  // Handle ?tour=1 query param or first-visit auto-start on "/"
  useEffect(() => {
    if (!mounted || pathname !== "/") return;

    const url = new URL(window.location.href);
    const hasTourParam = url.searchParams.get("tour") === "1";

    if (hasTourParam || pendingLaunchRef.current) {
      pendingLaunchRef.current = false;
      if (hasTourParam) {
        url.searchParams.delete("tour");
        window.history.replaceState(window.history.state, "", url);
      }
      const timer = window.setTimeout(() => {
        setStepIndex(0);
        setIsOpen(true);
      }, 350);
      return () => window.clearTimeout(timer);
    }

    try {
      const done = localStorage.getItem(STORAGE_KEY);
      if (!done) {
        const timer = window.setTimeout(() => {
          setStepIndex(0);
          setIsOpen(true);
        }, 800);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // ignore storage errors
    }
  }, [mounted, pathname]);

  const currentStep = TOUR_STEPS[stepIndex];

  // Scroll target into view & track its bounding rect
  const updateTargetRect = useCallback(() => {
    if (!isOpen || !currentStep) return;
    if (currentStep.placement === "center" || !currentStep.selectors?.length) {
      setTargetRect(null);
      return;
    }
    const el = findVisibleTarget(currentStep.selectors);
    if (!el) {
      setTargetRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    const pad = 8;
    setTargetRect({
      top: Math.max(4, r.top - pad),
      left: Math.max(4, r.left - pad),
      width: Math.min(window.innerWidth - 8, r.width + pad * 2),
      height: Math.min(window.innerHeight - 8, r.height + pad * 2),
    });
  }, [isOpen, currentStep]);

  useEffect(() => {
    if (!isOpen || !currentStep) return;
    const el = findVisibleTarget(currentStep.selectors);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    }
    updateTargetRect();
    const t1 = window.setTimeout(updateTargetRect, 180);
    const t2 = window.setTimeout(updateTargetRect, 420);

    const onChange = () => updateTargetRect();
    window.addEventListener("resize", onChange);
    window.addEventListener("scroll", onChange, true);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("resize", onChange);
      window.removeEventListener("scroll", onChange, true);
    };
  }, [isOpen, stepIndex, currentStep, updateTargetRect]);

  // Compute smart card coordinates clamped inside viewport
  useLayoutEffect(() => {
    if (!isOpen) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardW = cardRef.current?.offsetWidth || Math.min(380, vw - 24);
    const cardH = cardRef.current?.offsetHeight || 240;
    const margin = 12;
    const gap = 14;

    if (!targetRect) {
      setCardPos({
        top: Math.max(margin, (vh - cardH) / 2),
        left: Math.max(margin, (vw - cardW) / 2),
        centered: true,
      });
      return;
    }

    const pref = currentStep?.placement || "bottom";
    const clampX = (x: number) => Math.max(margin, Math.min(vw - cardW - margin, x));
    const clampY = (y: number) => Math.max(margin, Math.min(vh - cardH - margin, y));

    const tryRight = () => {
      const x = targetRect.left + targetRect.width + gap;
      if (x + cardW + margin <= vw) {
        return {
          left: x,
          top: clampY(targetRect.top + targetRect.height / 2 - cardH / 2),
        };
      }
      return null;
    };

    const tryLeft = () => {
      const x = targetRect.left - cardW - gap;
      if (x >= margin) {
        return {
          left: x,
          top: clampY(targetRect.top + targetRect.height / 2 - cardH / 2),
        };
      }
      return null;
    };

    const tryBottom = () => {
      const y = targetRect.top + targetRect.height + gap;
      if (y + cardH + margin <= vh) {
        return {
          top: y,
          left: clampX(targetRect.left + targetRect.width / 2 - cardW / 2),
        };
      }
      return null;
    };

    const tryTop = () => {
      const y = targetRect.top - cardH - gap;
      if (y >= margin) {
        return {
          top: y,
          left: clampX(targetRect.left + targetRect.width / 2 - cardW / 2),
        };
      }
      return null;
    };

    const order =
      pref === "right"
        ? [tryRight, tryBottom, tryTop, tryLeft]
        : pref === "left"
          ? [tryLeft, tryBottom, tryTop, tryRight]
          : pref === "top"
            ? [tryTop, tryBottom, tryRight, tryLeft]
            : [tryBottom, tryTop, tryRight, tryLeft];

    for (const attempt of order) {
      const res = attempt();
      if (res) {
        setCardPos({ ...res, centered: false });
        return;
      }
    }

    // Fallback: clamp cleanly inside viewport
    setCardPos({
      top: clampY(vh - cardH - margin),
      left: clampX((vw - cardW) / 2),
      centered: false,
    });
  }, [isOpen, targetRect, stepIndex, currentStep]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        finishTour();
      } else if (e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault();
        if (stepIndex < TOUR_STEPS.length - 1) {
          setStepIndex((i) => i + 1);
        } else {
          finishTour();
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, stepIndex, finishTour]);

  if (!mounted || !isOpen || !currentStep) return null;

  const Icon = currentStep.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;
  const progressPct = ((stepIndex + 1) / TOUR_STEPS.length) * 100;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`คู่มือการใช้งาน: ${currentStep.title}`}
    >
      {/* Dimmed Backdrop with SVG Spotlight Cutout */}
      <svg
        className="fixed inset-0 w-full h-full transition-opacity duration-200"
        onClick={finishTour}
        aria-hidden="true"
      >
        <defs>
          <mask id="kebhom-tour-spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={targetRect.width}
                height={targetRect.height}
                rx="12"
                ry="12"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(2, 6, 23, 0.62)"
          mask="url(#kebhom-tour-spotlight-mask)"
        />
      </svg>

      {/* Highlight Ring around Spotlight Target */}
      {targetRect && (
        <div
          className="fixed pointer-events-none rounded-xl border-2 border-primary transition-all duration-300 ease-out"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            boxShadow: "0 0 0 4px hsl(var(--primary) / 0.22)",
          }}
        />
      )}

      {/* Interactive Popover Card */}
      <div
        ref={cardRef}
        className="fixed w-[min(380px,calc(100vw-24px))] rounded-2xl border border-border bg-card text-card-foreground shadow-2xl overflow-hidden transition-all duration-300 ease-out"
        style={{
          top: cardPos.top,
          left: cardPos.left,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Progress Line */}
        <div className="h-1 w-full bg-muted">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="p-4 sm:p-5 space-y-3.5">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${currentStep.accentClass}`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-muted-foreground tabular-nums">
                  ขั้นตอน {stepIndex + 1} จาก {TOUR_STEPS.length}
                </p>
                <h3 className="text-sm sm:text-base font-semibold leading-snug text-foreground">
                  {currentStep.title}
                </h3>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={finishTour}
              className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0 -mr-1 -mt-1"
              aria-label="ปิดคู่มือการใช้งาน"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>

          {/* Description */}
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            {currentStep.description}
          </p>

          {/* Optional Tip */}
          {currentStep.tip && (
            <div className="flex items-start gap-2 rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-[11px] sm:text-xs text-muted-foreground leading-relaxed">
              <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
              <span>{currentStep.tip}</span>
            </div>
          )}

          {/* Step Dots */}
          <div className="flex items-center justify-center gap-1 pt-0.5">
            {TOUR_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`ไปยังขั้นตอนที่ ${idx + 1}: ${s.title}`}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex
                    ? "w-5 bg-primary"
                    : idx < stepIndex
                      ? "w-1.5 bg-primary/45 hover:bg-primary/70"
                      : "w-1.5 bg-muted-foreground/30 hover:bg-muted-foreground/50"
                }`}
              />
            ))}
          </div>

          {/* Footer Controls */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
            {isFirst ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={finishTour}
                className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
              >
                ข้ามไปก่อน
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="h-8 px-2.5 text-xs gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                ย้อนกลับ
              </Button>
            )}

            <div className="flex items-center gap-1.5">
              {!isFirst && !isLast && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={finishTour}
                  className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  ข้าม
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  if (isLast) finishTour();
                  else setStepIndex((i) => i + 1);
                }}
                className="h-8 px-3.5 text-xs gap-1"
              >
                {isLast ? "เริ่มใช้งานเลย" : "ถัดไป"}
                {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
