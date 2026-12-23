"use client";

import { isLendingExpense, isLendingIncome } from "@/types";
import type { ReportExportPayload } from "./types";
import {
  formatBahtText,
  formatThaiDateTimeShort,
  toArabicDigits,
  triggerBlobDownload,
} from "./xlsxCore";

// ---------- Direct Download A4 Thai PDF Builder (Canvas 2D -> PDF 1.4 JPEG) ----------

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function buildPdfFromJpegPages(
  pages: Array<{ jpegBytes: Uint8Array; width: number; height: number }>
): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    offset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    offset += b.length;
  };

  const pageW = 595.28; // A4 width in pt
  const pageH = 841.89; // A4 height in pt
  const totalObjs = 2 + pages.length * 3;
  const offsets: number[] = Array.from({ length: totalObjs + 1 }, () => 0);

  pushStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

  // 1: Catalog
  offsets[1] = offset;
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages
  offsets[2] = offset;
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>\nendobj\n`);

  pages.forEach((page, i) => {
    const pageObj = 3 + i * 3;
    const imgObj = pageObj + 1;
    const contentObj = pageObj + 2;

    offsets[pageObj] = offset;
    pushStr(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );

    offsets[imgObj] = offset;
    pushStr(
      `${imgObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(page.jpegBytes);
    pushStr("\nendstream\nendobj\n");

    const stream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
    offsets[contentObj] = offset;
    pushStr(
      `${contentObj} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}endstream\nendobj\n`
    );
  });

  const xrefOffset = offset;
  pushStr(`xref\n0 ${totalObjs + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let i = 1; i <= totalObjs; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  const out = new Uint8Array(offset);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

export function exportReportToPdf(payload: ReportExportPayload) {
  const PAGE_W = 1240; // A4 @ 150 DPI
  const PAGE_H = 1754;
  const MARGIN = 72;
  const CONTENT_W = PAGE_W - MARGIN * 2;
  const FOOTER_Y = PAGE_H - 46;
  const MAX_Y = PAGE_H - 86;
  const FONT_FAMILY =
    '"TH Sarabun New", "Sarabun", "IBM Plex Sans Thai", "Noto Sans Thai", -apple-system, BlinkMacSystemFont, "Thonburi", sans-serif';

  const accountNameById = new Map(payload.accounts.map((a) => [a.id, a.name]));
  const exportedAt = toArabicDigits(
    new Date().toLocaleString("th-TH-u-nu-latn", {
      dateStyle: "long",
      timeStyle: "short",
    })
  );

  const canvases: HTMLCanvasElement[] = [];
  let canvas!: HTMLCanvasElement;
  let ctx!: CanvasRenderingContext2D;
  let y = MARGIN;

  const newPage = () => {
    canvas = document.createElement("canvas");
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const c = canvas.getContext("2d");
    if (!c) throw new Error("Canvas 2D not supported");
    ctx = c;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    ctx.textBaseline = "top";
    canvases.push(canvas);
    y = MARGIN;
  };

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > MAX_Y) {
      newPage();
    }
  };

  const roundRect = (x: number, ry: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, ry);
    ctx.lineTo(x + w - r, ry);
    ctx.quadraticCurveTo(x + w, ry, x + w, ry + r);
    ctx.lineTo(x + w, ry + h - r);
    ctx.quadraticCurveTo(x + w, ry + h, x + w - r, ry + h);
    ctx.lineTo(x + r, ry + h);
    ctx.quadraticCurveTo(x, ry + h, x, ry + h - r);
    ctx.lineTo(x, ry + r);
    ctx.quadraticCurveTo(x, ry, x + r, ry);
    ctx.closePath();
  };

  const truncateText = (text: string, maxWidth: number): string => {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let out = text;
    while (out.length > 1 && ctx.measureText(out + "…").width > maxWidth) {
      out = out.slice(0, -1);
    }
    return out + "…";
  };

  const drawSectionTitle = (title: string) => {
    ensureSpace(48);
    ctx.fillStyle = "#059669";
    ctx.fillRect(MARGIN, y + 3, 6, 22);
    ctx.font = `700 22px ${FONT_FAMILY}`;
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "left";
    ctx.fillText(title, MARGIN + 16, y);
    y += 38;
  };

  // Start Page 1
  newPage();

  // Header
  ctx.font = `700 32px ${FONT_FAMILY}`;
  ctx.fillStyle = "#059669";
  ctx.textAlign = "left";
  ctx.fillText("Kebhom · รายงานสรุปการเงิน", MARGIN, y);

  ctx.font = `600 20px ${FONT_FAMILY}`;
  ctx.fillStyle = "#334155";
  ctx.fillText(payload.periodTitle, MARGIN, y + 42);

  ctx.font = `400 16px ${FONT_FAMILY}`;
  ctx.fillStyle = "#64748b";
  ctx.textAlign = "right";
  ctx.fillText(`ส่งออกเมื่อ: ${exportedAt}`, PAGE_W - MARGIN, y + 4);
  if (payload.userEmail) {
    ctx.fillText(`บัญชี: ${payload.userEmail}`, PAGE_W - MARGIN, y + 28);
  }
  ctx.fillText(
    `จำนวนทั้งหมด ${payload.periodTxCount.toLocaleString("en-US")} รายการ`,
    PAGE_W - MARGIN,
    y + (payload.userEmail ? 52 : 28)
  );
  ctx.textAlign = "left";

  y += 88;
  ctx.fillStyle = "#059669";
  ctx.fillRect(MARGIN, y, CONTENT_W, 3);
  y += 24;

  // KPI Strip (4 cards)
  const kpiGap = 16;
  const kpiW = (CONTENT_W - kpiGap * 3) / 4;
  const kpiH = 96;
  const kpis = [
    {
      label: "รายรับรวม",
      value: formatBahtText(payload.periodIncome, payload.periodIncome > 0),
      color: "#059669",
    },
    {
      label: "รายจ่ายรวม",
      value: payload.periodExpense > 0 ? `-${formatBahtText(payload.periodExpense)}` : "฿0",
      color: "#e11d48",
    },
    {
      label: "กระแสเงินสดสุทธิ",
      value: formatBahtText(payload.netBalance, true),
      color: payload.netBalance < 0 ? "#e11d48" : "#0f172a",
    },
    {
      label: "อัตราการออม",
      value: payload.savingsRate !== null ? `${payload.savingsRate.toFixed(1)}%` : "—",
      color:
        payload.savingsRate !== null && payload.savingsRate >= 20
          ? "#059669"
          : payload.savingsRate !== null && payload.savingsRate < 0
            ? "#e11d48"
            : "#0f172a",
    },
  ];

  kpis.forEach((k, idx) => {
    const x = MARGIN + idx * (kpiW + kpiGap);
    roundRect(x, y, kpiW, kpiH, 12);
    ctx.fillStyle = "#f8fafc";
    ctx.fill();
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = `500 16px ${FONT_FAMILY}`;
    ctx.fillStyle = "#64748b";
    ctx.fillText(k.label, x + 18, y + 18);

    ctx.font = `700 26px ${FONT_FAMILY}`;
    ctx.fillStyle = k.color;
    ctx.fillText(truncateText(k.value, kpiW - 36), x + 18, y + 48);
  });
  y += kpiH + 30;

  // 4-Group Expense Structure
  drawSectionTitle("โครงสร้างรายจ่าย 4 กลุ่ม");
  const groupColors: Record<string, string> = {
    "รายจ่ายคงที่": "#f43f5e",
    "รายจ่ายผันแปร": "#f59e0b",
    "เงินออม/เงินลงทุน": "#3b82f6",
    "เงินผ่อนหนี้": "#8b5cf6",
  };
  const groupEntries = Object.entries(payload.groupMap);
  const grpGap = 14;
  const grpW = (CONTENT_W - grpGap * 3) / 4;
  const grpH = 80;
  groupEntries.forEach(([label, amt], idx) => {
    const x = MARGIN + idx * (grpW + grpGap);
    const pct = payload.periodExpense > 0 ? (amt / payload.periodExpense) * 100 : 0;
    roundRect(x, y, grpW, grpH, 10);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = groupColors[label] || "#64748b";
    ctx.beginPath();
    ctx.arc(x + 20, y + 23, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = `500 15px ${FONT_FAMILY}`;
    ctx.fillStyle = "#475569";
    ctx.textAlign = "left";
    ctx.fillText(truncateText(label, grpW - 84), x + 32, y + 15);

    ctx.textAlign = "right";
    ctx.fillStyle = "#64748b";
    ctx.fillText(`${pct.toFixed(0)}%`, x + grpW - 14, y + 15);

    ctx.textAlign = "left";
    ctx.font = `700 22px ${FONT_FAMILY}`;
    ctx.fillStyle = "#0f172a";
    ctx.fillText(truncateText(formatBahtText(amt), grpW - 28), x + 16, y + 43);
  });
  y += grpH + 30;

  // Generic table helper
  const drawTable = (
    columns: Array<{ label: string; width: number; align?: "left" | "right" }>,
    rows: Array<Array<{ text: string; color?: string; bold?: boolean }>>,
    emptyMessage: string
  ) => {
    const rowH = 34;
    const headerH = 36;

    const drawHeader = () => {
      ctx.fillStyle = "#f1f5f9";
      ctx.fillRect(MARGIN, y, CONTENT_W, headerH);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(MARGIN, y + headerH);
      ctx.lineTo(MARGIN + CONTENT_W, y + headerH);
      ctx.stroke();

      ctx.font = `700 15px ${FONT_FAMILY}`;
      ctx.fillStyle = "#334155";
      let cx = MARGIN;
      columns.forEach((col) => {
        ctx.textAlign = col.align || "left";
        const tx = col.align === "right" ? cx + col.width - 12 : cx + 12;
        ctx.fillText(col.label, tx, y + 10);
        cx += col.width;
      });
      ctx.textAlign = "left";
      y += headerH;
    };

    ensureSpace(headerH + rowH);
    drawHeader();

    if (rows.length === 0) {
      ctx.font = `400 15px ${FONT_FAMILY}`;
      ctx.fillStyle = "#64748b";
      ctx.fillText(emptyMessage, MARGIN + 12, y + 9);
      y += rowH + 14;
      return;
    }

    rows.forEach((row, rIdx) => {
      if (y + rowH > MAX_Y) {
        newPage();
        drawHeader();
      }
      if (rIdx % 2 === 1) {
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(MARGIN, y, CONTENT_W, rowH);
      }
      let cx = MARGIN;
      columns.forEach((col, cIdx) => {
        const cell = row[cIdx] || { text: "" };
        ctx.font = `${cell.bold ? "700" : "400"} 15px ${FONT_FAMILY}`;
        ctx.fillStyle = cell.color || "#0f172a";
        ctx.textAlign = col.align || "left";
        const tx = col.align === "right" ? cx + col.width - 12 : cx + 12;
        ctx.fillText(truncateText(cell.text, col.width - 24), tx, y + 9);
        cx += col.width;
      });
      ctx.textAlign = "left";
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(MARGIN, y + rowH);
      ctx.lineTo(MARGIN + CONTENT_W, y + rowH);
      ctx.stroke();
      y += rowH;
    });
    y += 22;
  };

  // Monthly Trend Table (Yearly Mode)
  if (payload.viewMode === "yearly") {
    drawSectionTitle(`ตารางสรุปผลรายเดือน ปี พ.ศ. ${payload.selectedYear + 543}`);
    drawTable(
      [
        { label: "เดือน", width: CONTENT_W * 0.28 },
        { label: "รายรับ", width: CONTENT_W * 0.2, align: "right" },
        { label: "รายจ่าย", width: CONTENT_W * 0.2, align: "right" },
        { label: "สุทธิ", width: CONTENT_W * 0.18, align: "right" },
        { label: "อัตราการออม", width: CONTENT_W * 0.14, align: "right" },
      ],
      payload.yearlyData.map((m) => [
        { text: m.fullMonth, bold: m.income > 0 || m.expense > 0 },
        {
          text: m.income > 0 ? formatBahtText(m.income) : "—",
          color: m.income > 0 ? "#059669" : "#94a3b8",
        },
        {
          text: m.expense > 0 ? formatBahtText(m.expense) : "—",
          color: m.expense > 0 ? "#e11d48" : "#94a3b8",
        },
        {
          text: m.income > 0 || m.expense > 0 ? formatBahtText(m.balance, true) : "—",
          color: m.balance < 0 ? "#e11d48" : "#0f172a",
          bold: m.income > 0 || m.expense > 0,
        },
        {
          text: m.savingsRate !== null ? `${m.savingsRate.toFixed(1)}%` : "—",
          color: "#475569",
        },
      ]),
      "ยังไม่มีข้อมูลรายเดือน"
    );
  }

  // Category Breakdowns
  drawSectionTitle("รายจ่ายตามหมวดหมู่");
  drawTable(
    [
      { label: "หมวดหมู่", width: CONTENT_W * 0.36 },
      { label: "กลุ่ม", width: CONTENT_W * 0.24 },
      { label: "จำนวนครั้ง", width: CONTENT_W * 0.12, align: "right" },
      { label: "ยอดรวม", width: CONTENT_W * 0.16, align: "right" },
      { label: "สัดส่วน", width: CONTENT_W * 0.12, align: "right" },
    ],
    payload.sortedExpenseCategories.map((c) => [
      { text: c.name, bold: true },
      { text: c.group || "รายจ่ายผันแปร", color: "#64748b" },
      { text: String(c.count), color: "#475569" },
      { text: formatBahtText(c.value), color: "#e11d48", bold: true },
      { text: `${c.share.toFixed(1)}%`, color: "#475569" },
    ]),
    "ไม่มีรายจ่ายในช่วงเวลานี้"
  );

  drawSectionTitle("รายรับตามหมวดหมู่");
  drawTable(
    [
      { label: "หมวดหมู่", width: CONTENT_W * 0.52 },
      { label: "จำนวนครั้ง", width: CONTENT_W * 0.16, align: "right" },
      { label: "ยอดรวม", width: CONTENT_W * 0.18, align: "right" },
      { label: "สัดส่วน", width: CONTENT_W * 0.14, align: "right" },
    ],
    payload.sortedIncomeCategories.map((c) => [
      { text: c.name, bold: true },
      { text: String(c.count), color: "#475569" },
      { text: `+${formatBahtText(c.value)}`, color: "#059669", bold: true },
      { text: `${c.share.toFixed(1)}%`, color: "#475569" },
    ]),
    "ไม่มีรายรับในช่วงเวลานี้"
  );

  // Itemized Transaction Ledger
  const sortedTxs = [...payload.periodTransactions]
    .filter((t) => t.type !== "transfer")
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  if (sortedTxs.length > 0) {
    drawSectionTitle(`รายการธุรกรรมทั้งหมด (${sortedTxs.length.toLocaleString("en-US")} รายการ)`);
    drawTable(
      [
        { label: "วันที่", width: CONTENT_W * 0.2 },
        { label: "หมวดหมู่", width: CONTENT_W * 0.2 },
        { label: "บัญชี", width: CONTENT_W * 0.16 },
        { label: "รายละเอียด", width: CONTENT_W * 0.28 },
        { label: "จำนวนเงิน", width: CONTENT_W * 0.16, align: "right" },
      ],
      sortedTxs.map((tx) => {
        const isExp = tx.type === "expense";
        const lendingNote = isLendingExpense(tx) || isLendingIncome(tx) ? " [ยืม/คืน]" : "";
        const acc = tx.accountId ? accountNameById.get(tx.accountId) || "—" : "—";
        return [
          { text: formatThaiDateTimeShort(tx.date), color: "#64748b" },
          { text: `${tx.category || "—"}${lendingNote}` },
          { text: acc, color: "#64748b" },
          { text: tx.note || "—", color: "#334155" },
          {
            text: `${isExp ? "-" : "+"}${formatBahtText(tx.amount)}`,
            color: isExp ? "#e11d48" : "#059669",
            bold: true,
          },
        ];
      }),
      "ไม่มีรายการธุรกรรม"
    );
  }

  // Stamp footer & page numbers on every page
  const totalPages = canvases.length;
  canvases.forEach((cv, idx) => {
    const c = cv.getContext("2d");
    if (!c) return;
    c.strokeStyle = "#e2e8f0";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(MARGIN, FOOTER_Y - 12);
    c.lineTo(PAGE_W - MARGIN, FOOTER_Y - 12);
    c.stroke();

    c.font = `400 14px ${FONT_FAMILY}`;
    c.fillStyle = "#94a3b8";
    c.textBaseline = "top";
    c.textAlign = "left";
    c.fillText(`Kebhom Personal Finance · ${payload.periodTitle}`, MARGIN, FOOTER_Y);
    c.textAlign = "right";
    c.fillText(`หน้า ${idx + 1} / ${totalPages}`, PAGE_W - MARGIN, FOOTER_Y);
  });

  // Convert canvases to JPEG bytes and wrap into a direct-download PDF
  const pdfPages = canvases.map((cv) => {
    const dataUrl = cv.toDataURL("image/jpeg", 0.92);
    const base64 = dataUrl.split(",")[1] || "";
    return {
      jpegBytes: base64ToUint8Array(base64),
      width: cv.width,
      height: cv.height,
    };
  });

  const pdfBytes = buildPdfFromJpegPages(pdfPages);
  const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: "application/pdf" });
  triggerBlobDownload(blob, `kebhom-report-${payload.periodFileSlug}.pdf`);
}
