"use client";

import React, { useEffect, useRef } from "react";

// Characters ordered from lightest to densest visual weight, tailored to Kebhom finance
const GLYPHS = [" ", ".", "·", "-", "=", "+", "0", "8", "%", "฿"];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Signed-distance / density field for a Kebhom finance emblem:
 * - Soft glowing ring + subtle Thai Baht vertical/curved silhouette at center-top
 * - Sweeping upward savings trend wave across the canvas
 */
function sampleField(nx: number, ny: number, t: number): number {
  // nx, ny normalized to [-1, 1] x [-1, 1] with aspect correction
  const x = nx * 1.45;
  const y = ny + 0.16;

  // 1) Concentric coin / ledger rings
  const r = Math.hypot(x, y);
  const outerRing = Math.exp(-Math.pow((r - 0.56) / 0.11, 2));
  const innerRing = Math.exp(-Math.pow((r - 0.34) / 0.09, 2)) * 0.55;

  // 2) Subtle stylized ฿ shape inside the coin
  const stem =
    Math.abs(x) < 0.055 && Math.abs(y) < 0.38 ? 0.92 * (1 - Math.abs(x) / 0.065) : 0;
  const upperLoopR = Math.hypot((x - 0.08) * 1.15, (y + 0.11) * 1.35);
  const lowerLoopR = Math.hypot((x - 0.09) * 1.05, (y - 0.12) * 1.25);
  const upperLoop =
    x > -0.02 ? Math.exp(-Math.pow((upperLoopR - 0.16) / 0.065, 2)) * 0.85 : 0;
  const lowerLoop =
    x > -0.02 ? Math.exp(-Math.pow((lowerLoopR - 0.18) / 0.065, 2)) * 0.85 : 0;
  const bahtShape = Math.max(stem, upperLoop, lowerLoop);

  // 3) Sweeping rising savings wave / cashflow pulse moving left-to-right
  const waveY = 0.28 - nx * 0.22 + Math.sin(nx * 2.8 - t * 0.65) * 0.11;
  const wave = Math.exp(-Math.pow((ny - waveY) / 0.22, 2)) * 0.42;

  // 4) Soft upward drifting shimmer band
  const shimmerPos = ((t * 0.24) % 2.4) - 1.2;
  const shimmer = Math.exp(-Math.pow((nx - shimmerPos) / 0.28, 2)) * 0.28;

  // Base ambient density so the grid feels alive like Termphin
  const ripple = Math.sin(nx * 3.5 + ny * 2.4 - t * 0.55) * 0.06 + 0.06;

  // Fade out smoothly toward edges
  const edgeFade = clamp01(1 - Math.hypot(nx * 0.86, ny * 0.92));
  const combined =
    (outerRing * 0.78 + innerRing + bahtShape * 0.75 + wave + ripple) *
    (1 + shimmer) *
    edgeFade;

  return clamp01(combined);
}

export function HeroFinanceMatrix() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let animId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let cols = 0;
    let rows = 0;
    const cellW = 16;
    const cellH = 18;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      width = parent.clientWidth;
      height = parent.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(width / cellW) + 1;
      rows = Math.ceil(height / cellH) + 1;
    };

    const draw = (timeSec: number) => {
      ctx.clearRect(0, 0, width, height);

      const isDark = document.documentElement.classList.contains("dark");
      ctx.font = '500 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const maxAlpha = isDark ? 0.28 : 0.19;
      const baseRgb = isDark ? "52, 211, 153" : "5, 150, 105"; // emerald-400 / emerald-600
      const highlightRgb = isDark ? "167, 243, 208" : "16, 185, 129"; // emerald-200 / emerald-500

      for (let r = 0; r < rows; r++) {
        const py = r * cellH + cellH * 0.5;
        const ny = (py / height) * 2 - 1;
        // Keep the top-hero band focused and fade lower area softly
        const verticalMask = clamp01(1.15 - Math.max(0, ny - 0.1) * 1.15);
        if (verticalMask <= 0.02) continue;

        for (let c = 0; c < cols; c++) {
          const px = c * cellW + cellW * 0.5;
          const nx = (px / width) * 2 - 1;

          // Subtle deterministic jitter so glyphs twinkle organically
          const seed = Math.sin(c * 12.9898 + r * 78.233) * 43758.5453;
          const frac = seed - Math.floor(seed);
          const twinkle = Math.sin(timeSec * (0.9 + frac * 1.2) + frac * 6.2831) * 0.08;

          const d = clamp01((sampleField(nx, ny, timeSec) + twinkle) * verticalMask);
          if (d < 0.08) continue;

          const glyphIdx = Math.min(
            GLYPHS.length - 1,
            Math.floor(d * (GLYPHS.length - 1) + 0.35),
          );
          const ch = GLYPHS[glyphIdx];
          if (ch === " ") continue;

          const alpha = clamp01(d * maxAlpha * 1.15);
          ctx.fillStyle =
            d > 0.62
              ? `rgba(${highlightRgb}, ${alpha.toFixed(3)})`
              : `rgba(${baseRgb}, ${alpha.toFixed(3)})`;
          ctx.fillText(ch, px, py);
        }
      }
    };

    resize();
    draw(0);

    const onResize = () => {
      resize();
      if (prefersReduced) draw(0);
    };
    window.addEventListener("resize", onResize);

    // Watch dark/light theme toggles so color updates immediately
    const observer = new MutationObserver(() => {
      if (prefersReduced) draw(0);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    if (!prefersReduced) {
      let lastFrame = 0;
      const start = performance.now();
      const loop = (now: number) => {
        // Cap at ~30fps for buttery visuals with very low CPU/GPU usage
        if (now - lastFrame >= 33) {
          lastFrame = now;
          draw((now - start) / 1000);
        }
        animId = requestAnimationFrame(loop);
      };
      animId = requestAnimationFrame(loop);
    }

    return () => {
      window.removeEventListener("resize", onResize);
      observer.disconnect();
      if (animId) cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-x-0 top-0 h-[560px] w-full [mask-image:radial-gradient(ellipse_78%_72%_at_50%_28%,#000_40%,transparent_100%)]"
    />
  );
}
