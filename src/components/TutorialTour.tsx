"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, X, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPageTourConfig, type TourStep } from "@/lib/tutorialSteps";

const LEGACY_STORAGE_KEY = "kebhom_tutorial_done_v1";
const SEEN_PAGES_STORAGE_KEY = "kebhom_tutorial_seen_pages_v1";

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function normalizePath(pathname: string): string {
  return pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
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

function readSeenPages(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(SEEN_PAGES_STORAGE_KEY);
    const parsed: Record<string, boolean> = raw ? JSON.parse(raw) : {};
    if (localStorage.getItem(LEGACY_STORAGE_KEY) === "1") {
      parsed["/"] = true;
    }
    return parsed;
  } catch {
    return {};
  }
}

function markPageSeen(route: string) {
  try {
    const current = readSeenPages();
    current[route] = true;
    localStorage.setItem(SEEN_PAGES_STORAGE_KEY, JSON.stringify(current));
    if (route === "/") {
      localStorage.setItem(LEGACY_STORAGE_KEY, "1");
    }
  } catch {
    // ignore storage errors
  }
}

function resolveStepsForPage(steps: TourStep[]): TourStep[] {
  return steps.filter((step) => {
    if (!step.skipIfMissing || !step.selectors?.length) return true;
    return findVisibleTarget(step.selectors) !== null;
  });
}

export function TutorialTour() {
  const pathname = usePathname();
  const routeKey = normalizePath(pathname);
  const pageConfig = getPageTourConfig(routeKey);

  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeSteps, setActiveSteps] = useState<TourStep[]>([]);
  const [activePageName, setActivePageName] = useState("");
  const [activeRoute, setActiveRoute] = useState(routeKey);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<Rect | null>(null);
  const [cardPos, setCardPos] = useState<{ top: number; left: number; centered: boolean }>({
    top: 0,
    left: 0,
    centered: true,
  });

  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const launchCurrentPageTour = useCallback(() => {
    const cfg = getPageTourConfig(routeKey);
    if (!cfg) return;
    const resolved = resolveStepsForPage(cfg.steps);
    if (resolved.length === 0) return;
    setActiveSteps(resolved);
    setActivePageName(cfg.pageName);
    setActiveRoute(cfg.route);
    setStepIndex(0);
    setIsOpen(true);
  }, [routeKey]);

  const finishTour = useCallback(() => {
    setIsOpen(false);
    markPageSeen(activeRoute || routeKey);
  }, [activeRoute, routeKey]);

  // Close cleanly if user navigates to another route while a tour is open
  useEffect(() => {
    if (isOpen && activeRoute !== routeKey) {
      setIsOpen(false);
    }
  }, [isOpen, activeRoute, routeKey]);

  // Listen for manual trigger event (from AppSidebar or AppHeader)
  useEffect(() => {
    const onStart = () => launchCurrentPageTour();
    window.addEventListener("kebhom:start-tour", onStart);
    return () => window.removeEventListener("kebhom:start-tour", onStart);
  }, [launchCurrentPageTour]);

  // Handle ?tour=1 query param or first-visit auto-start per page
  useEffect(() => {
    if (!mounted || !pageConfig) return;

    const url = new URL(window.location.href);
    const hasTourParam = url.searchParams.get("tour") === "1";

    if (hasTourParam) {
      url.searchParams.delete("tour");
      window.history.replaceState(window.history.state, "", url);
      const timer = window.setTimeout(() => {
        launchCurrentPageTour();
      }, 380);
      return () => window.clearTimeout(timer);
    }

    const seen = readSeenPages();
    if (!seen[pageConfig.route]) {
      const timer = window.setTimeout(() => {
        launchCurrentPageTour();
      }, 750);
      return () => window.clearTimeout(timer);
    }
  }, [mounted, pageConfig, launchCurrentPageTour]);

  const currentStep = activeSteps[stepIndex];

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
    const cardW = cardRef.current?.offsetWidth || Math.min(390, vw - 24);
    const cardH = cardRef.current?.offsetHeight || 250;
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
        if (stepIndex < activeSteps.length - 1) {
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
  }, [isOpen, stepIndex, activeSteps.length, finishTour]);

  if (!mounted || !isOpen || !currentStep) return null;

  const Icon = currentStep.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === activeSteps.length - 1;
  const progressPct = ((stepIndex + 1) / activeSteps.length) * 100;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`คู่มือการใช้งาน ${activePageName}: ${currentStep.title}`}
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
        className="fixed w-[min(390px,calc(100vw-24px))] rounded-2xl border border-border bg-card text-card-foreground shadow-2xl overflow-hidden transition-all duration-300 ease-out"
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
                <p className="text-[11px] font-medium text-muted-foreground tabular-nums truncate">
                  คู่มือ: {activePageName} · ขั้นตอน {stepIndex + 1} จาก {activeSteps.length}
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
            {activeSteps.map((s, idx) => (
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
                {isLast ? "เข้าใจแล้ว" : "ถัดไป"}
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
