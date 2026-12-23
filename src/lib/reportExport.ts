"use client";

import type { Account, Transaction } from "@/types";
import { isLendingExpense, isLendingIncome } from "@/types";

export interface ExportCategoryRow {
  name: string;
  value: number;
  count: number;
  share: number;
  group?: string;
}

export interface ExportMonthlyPoint {
  month: string;
  fullMonth: string;
  monthIndex: number;
  income: number;
  expense: number;
  balance: number;
  cumulative: number;
  savingsRate: number | null;
}

export interface ExportOutstandingLend {
  note: string;
  totalLent: number;
  totalReceived: number;
  balance: number;
  latestDate: string;
}

export interface ReportExportPayload {
  viewMode: "monthly" | "yearly";
  selectedYear: number;
  selectedMonth: number;
  periodTitle: string;
  periodFileSlug: string;
  userEmail?: string | null;
  periodIncome: number;
  periodExpense: number;
  netBalance: number;
  savingsRate: number | null;
  periodTxCount: number;
  groupMap: Record<string, number>;
  yearlyData: ExportMonthlyPoint[];
  sortedIncomeCategories: ExportCategoryRow[];
  sortedExpenseCategories: ExportCategoryRow[];
  periodTransactions: Transaction[];
  accounts: Account[];
  outstandingLends: ExportOutstandingLend[];
}

// ---------- Minimal Zero-Dependency OOXML (.xlsx) Builder ----------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipStore(entries: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression: STORE
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central file header signature
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of localParts) {
    out.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    out.set(part, pos);
    pos += part.length;
  }
  out.set(eocd, pos);
  return out;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function colLetter(index: number): string {
  let n = index;
  let result = "";
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

type CellSpec =
  | { type: "str"; value: string; style?: number }
  | { type: "num"; value: number; style?: number };

// Styles indices in xl/styles.xml:
// 0 = normal text
// 1 = bold header (light emerald fill)
// 2 = title bold
// 3 = currency (#,##0.00)
// 4 = currency bold (#,##0.00)
// 5 = percent (0.0%)
// 6 = integer (#,##0)

// Thai combining marks occupy 0 horizontal advance width in Excel/Numbers
const THAI_COMBINING_RE = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g;

function estimateCellVisualWidth(cell: CellSpec): number {
  let display: string;
  if (cell.type === "num") {
    const val = Number.isFinite(cell.value) ? cell.value : 0;
    if (cell.style === 5) {
      display = `${(val * 100).toFixed(1)}%`;
    } else if (cell.style === 6) {
      display = Math.round(val).toLocaleString("en-US");
    } else {
      const formatted = Math.abs(val).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      display = cell.style === 14 ? `+${formatted}` : val < 0 ? `-${formatted}` : formatted;
    }
  } else {
    display = cell.value;
  }

  const stripped = display.replace(THAI_COMBINING_RE, "");
  let width = 0;
  for (const ch of stripped) {
    const code = ch.charCodeAt(0);
    // TH Sarabun New 16pt glyph width estimation for Thai & Latin characters
    if (code >= 0x0e01 && code <= 0x0e5b) width += 1.25;
    else if (code >= 0x41 && code <= 0x5a) width += 1.15;
    else width += 1.05;
  }
  const boldStyles = new Set([1, 2, 4, 7, 8, 11, 12, 13, 14, 15, 16, 17, 18]);
  if (cell.style !== undefined && boldStyles.has(cell.style)) {
    width *= 1.08;
  }
  return width;
}

function computeAutoColWidths(
  rows: CellSpec[][],
  colCount: number,
  options?: { skipRowIndices?: number[]; minWidth?: number; maxWidth?: number; padding?: number }
): number[] {
  const skip = new Set(options?.skipRowIndices ?? []);
  const minW = options?.minWidth ?? 10;
  const maxW = options?.maxWidth ?? 48;
  const pad = options?.padding ?? 4;

  const maxLens = new Array<number>(colCount).fill(minW - pad);
  rows.forEach((row, rIdx) => {
    if (skip.has(rIdx)) return;
    row.forEach((cell, cIdx) => {
      if (cIdx >= colCount) return;
      const w = estimateCellVisualWidth(cell);
      if (w > maxLens[cIdx]) maxLens[cIdx] = w;
    });
  });

  return maxLens.map((len) => Math.min(maxW, Math.max(minW, Math.ceil(len + pad))));
}

function buildWorksheetXml(
  rows: CellSpec[][],
  colWidths: number[],
  mergedRanges: string[] = []
): string {
  const colsXml = colWidths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" bestFit="1" customWidth="1"/>`)
    .join("");

  const rowsXml = rows
    .map((cells, rIdx) => {
      const rowNum = rIdx + 1;
      const hasTitle = cells.some((c) => c.style === 2);
      const hasHeader = cells.some((c) => c.style === 1 || c.style === 7 || c.style === 8);
      const hasTotal = cells.some((c) => c.style === 17 || c.style === 18);
      // Generous row heights so stacked Thai vowels & tone marks never clip or overlap
      const rowHeight = hasTitle ? 34 : hasHeader ? 30 : hasTotal ? 28 : cells.length === 0 ? 12 : 24;

      const cellsXml = cells
        .map((cell, cIdx) => {
          const ref = `${colLetter(cIdx)}${rowNum}`;
          const styleAttr = cell.style !== undefined ? ` s="${cell.style}"` : ' s="0"';
          if (cell.type === "num") {
            const val = Number.isFinite(cell.value) ? cell.value : 0;
            return `<c r="${ref}"${styleAttr}><v>${val}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(
            cell.value
          )}</t></is></c>`;
        })
        .join("");
      return `<row r="${rowNum}" ht="${rowHeight}" customHeight="1">${cellsXml}</row>`;
    })
    .join("");

  const mergeXml =
    mergedRanges.length > 0
      ? `<mergeCells count="${mergedRanges.length}">${mergedRanges
          .map((ref) => `<mergeCell ref="${ref}"/>`)
          .join("")}</mergeCells>`
      : "";

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetFormatPr defaultRowHeight="24" customHeight="1"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
  ${mergeXml}
</worksheet>`;
}

function buildStylesXml(): string {
  // Use TH Sarabun New (same Sarabun typography as TH SarabunPSK, with Arabic 0-9 numerals)
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="4">
    <numFmt numFmtId="164" formatCode="[$-409]#,##0.00"/>
    <numFmt numFmtId="165" formatCode="[$-409]0.0%"/>
    <numFmt numFmtId="166" formatCode="[$-409]#,##0"/>
    <numFmt numFmtId="167" formatCode="[$-409]+#,##0.00;[$-409]-#,##0.00;[$-409]0.00"/>
  </numFmts>
  <fonts count="8">
    <font><sz val="16"/><color rgb="FF0F172A"/><name val="TH Sarabun New"/></font>
    <font><b/><sz val="16"/><color rgb="FF065F46"/><name val="TH Sarabun New"/></font>
    <font><b/><sz val="20"/><color rgb="FF065F46"/><name val="TH Sarabun New"/></font>
    <font><b/><sz val="16"/><color rgb="FFFFFFFF"/><name val="TH Sarabun New"/></font>
    <font><b/><sz val="16"/><color rgb="FF047857"/><name val="TH Sarabun New"/></font>
    <font><b/><sz val="16"/><color rgb="FFBE123C"/><name val="TH Sarabun New"/></font>
    <font><b/><sz val="16"/><color rgb="FF1D4ED8"/><name val="TH Sarabun New"/></font>
    <font><sz val="15"/><color rgb="FF64748B"/><name val="TH Sarabun New"/></font>
  </fonts>
  <fills count="8">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFECFDF5"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF065F46"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFF1F2"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEFF6FF"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE2E8F0"/></left>
      <right style="thin"><color rgb="FFE2E8F0"/></right>
      <top style="thin"><color rgb="FFE2E8F0"/></top>
      <bottom style="thin"><color rgb="FFE2E8F0"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="medium"><color rgb="FF065F46"/></top>
      <bottom style="medium"><color rgb="FF065F46"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="20">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="6" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="167" fontId="4" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="167" fontId="5" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="6" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="7" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="167" fontId="1" fillId="7" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="7" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
}

function strCell(value: string, style = 0): CellSpec {
  return { type: "str", value, style };
}

function numCell(value: number, style = 3): CellSpec {
  return { type: "num", value, style };
}

const THAI_DIGITS = "๐๑๒๓๔๕๖๗๘๙";
function toArabicDigits(str: string): string {
  return str.replace(/[๐-๙]/g, (d) => String(THAI_DIGITS.indexOf(d)));
}

function formatThaiDateTimeShort(iso: string): string {
  try {
    return toArabicDigits(
      new Date(iso).toLocaleString("th-TH-u-nu-latn", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    );
  } catch {
    return toArabicDigits(iso);
  }
}

function formatBahtText(value: number, withSign = false): string {
  const abs = toArabicDigits(
    Math.abs(Math.round(value * 100) / 100).toLocaleString("en-US", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })
  );
  if (!withSign) return `฿${abs}`;
  if (value > 0) return `+฿${abs}`;
  if (value < 0) return `-฿${abs}`;
  return `฿${abs}`;
}

export function exportReportToExcel(payload: ReportExportPayload) {
  const encoder = new TextEncoder();
  const accountNameById = new Map(payload.accounts.map((a) => [a.id, a.name]));
  const exportedAt = toArabicDigits(
    new Date().toLocaleString("th-TH-u-nu-latn", {
      dateStyle: "medium",
      timeStyle: "short",
    })
  );

  // Sheet 1: สรุปภาพรวม
  const summaryRows: CellSpec[][] = [
    [strCell("Kebhom · รายงานสรุปการเงิน", 2)],
    [strCell(`ช่วงเวลา: ${payload.periodTitle}`)],
    [strCell(`ส่งออกเมื่อ: ${exportedAt}${payload.userEmail ? ` · บัญชี: ${payload.userEmail}` : ""}`)],
    [],
    [strCell("รายการสรุปหลัก", 1), strCell("จำนวน (บาท / %)", 1)],
    [strCell("รายรับรวม"), numCell(payload.periodIncome, 3)],
    [strCell("รายจ่ายรวม"), numCell(payload.periodExpense, 3)],
    [strCell("กระแสเงินสดสุทธิ"), numCell(payload.netBalance, 4)],
    [
      strCell("อัตราการออม"),
      payload.savingsRate !== null ? numCell(payload.savingsRate / 100, 5) : strCell("—"),
    ],
    [strCell("จำนวนรายการทั้งหมด"), numCell(payload.periodTxCount, 6)],
    [],
    [strCell("โครงสร้างรายจ่าย 4 กลุ่ม", 1), strCell("ยอดรวม (บาท)", 1), strCell("สัดส่วนรายจ่าย", 1)],
    ...Object.entries(payload.groupMap).map(([groupName, amount]) => [
      strCell(groupName),
      numCell(amount, 3),
      numCell(payload.periodExpense > 0 ? amount / payload.periodExpense : 0, 5),
    ]),
  ];

  if (payload.viewMode === "yearly") {
    summaryRows.push(
      [],
      [
        strCell("สรุปผลรายเดือน", 1),
        strCell("รายรับ (บาท)", 1),
        strCell("รายจ่าย (บาท)", 1),
        strCell("สุทธิ (บาท)", 1),
        strCell("อัตราการออม", 1),
      ]
    );
    payload.yearlyData.forEach((m) => {
      summaryRows.push([
        strCell(m.fullMonth),
        numCell(m.income, 3),
        numCell(m.expense, 3),
        numCell(m.balance, 3),
        m.savingsRate !== null ? numCell(m.savingsRate / 100, 5) : strCell("—"),
      ]);
    });
  }

  // Sheet 2: สรุปตามหมวดหมู่
  const categoryRows: CellSpec[][] = [
    [
      strCell("ประเภท", 1),
      strCell("หมวดหมู่", 1),
      strCell("กลุ่มรายจ่าย", 1),
      strCell("จำนวนรายการ", 1),
      strCell("ยอดรวม (บาท)", 1),
      strCell("สัดส่วน", 1),
    ],
    ...payload.sortedIncomeCategories.map((c) => [
      strCell("รายรับ"),
      strCell(c.name),
      strCell("รายรับ"),
      numCell(c.count, 6),
      numCell(c.value, 3),
      numCell(c.share / 100, 5),
    ]),
    ...payload.sortedExpenseCategories.map((c) => [
      strCell("รายจ่าย"),
      strCell(c.name),
      strCell(c.group || "รายจ่ายผันแปร"),
      numCell(c.count, 6),
      numCell(c.value, 3),
      numCell(c.share / 100, 5),
    ]),
  ];

  // Sheet 3: รายการทั้งหมด
  const sortedTxs = [...payload.periodTransactions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );
  const ledgerRows: CellSpec[][] = [
    [
      strCell("วันที่และเวลา", 1),
      strCell("ประเภท", 1),
      strCell("หมวดหมู่", 1),
      strCell("บัญชี", 1),
      strCell("จำนวนเงิน (บาท)", 1),
      strCell("บันทึกช่วยจำ", 1),
      strCell("แท็ก", 1),
    ],
    ...sortedTxs.map((tx) => {
      const typeLabel =
        tx.type === "income" ? "รายรับ" : tx.type === "expense" ? "รายจ่าย" : "โอนเงิน";
      const signedAmount = tx.type === "expense" ? -tx.amount : tx.amount;
      const accName = tx.accountId ? accountNameById.get(tx.accountId) || "—" : "—";
      const tagsText = Array.isArray(tx.tags) && tx.tags.length > 0 ? tx.tags.map((t) => `#${t}`).join(" ") : "";
      return [
        strCell(formatThaiDateTimeShort(tx.date)),
        strCell(typeLabel),
        strCell(tx.category || "—"),
        strCell(accName),
        numCell(signedAmount, 3),
        strCell(tx.note || ""),
        strCell(tagsText),
      ];
    }),
  ];

  const summaryColWidths = computeAutoColWidths(summaryRows, 5, {
    skipRowIndices: [0, 1, 2],
    minWidth: 12,
    maxWidth: 40,
    padding: 4,
  });
  const categoryColWidths = computeAutoColWidths(categoryRows, 6, {
    minWidth: 11,
    maxWidth: 42,
    padding: 4,
  });
  const ledgerColWidths = computeAutoColWidths(ledgerRows, 7, {
    minWidth: 11,
    maxWidth: 46,
    padding: 4,
  });

  const sheets: Array<{ name: string; xml: string }> = [
    {
      name: "สรุปภาพรวม",
      xml: buildWorksheetXml(summaryRows, summaryColWidths, ["A1:E1", "A2:E2", "A3:E3"]),
    },
    { name: "สรุปตามหมวดหมู่", xml: buildWorksheetXml(categoryRows, categoryColWidths) },
    { name: "รายการทั้งหมด", xml: buildWorksheetXml(ledgerRows, ledgerColWidths) },
  ];

  if (payload.outstandingLends.length > 0) {
    const lendRows: CellSpec[][] = [
      [
        strCell("ผู้ยืม / รายการ", 1),
        strCell("ยอดให้ยืมรวม (บาท)", 1),
        strCell("ได้รับคืนแล้ว (บาท)", 1),
        strCell("ยอดคงค้าง (บาท)", 1),
        strCell("อัปเดตล่าสุด", 1),
      ],
      ...payload.outstandingLends.map((l) => [
        strCell(l.note),
        numCell(l.totalLent, 3),
        numCell(l.totalReceived, 3),
        numCell(l.balance, 4),
        strCell(formatThaiDateTimeShort(l.latestDate)),
      ]),
    ];
    const lendColWidths = computeAutoColWidths(lendRows, 5, {
      minWidth: 14,
      maxWidth: 44,
      padding: 4,
    });
    sheets.push({
      name: "เงินให้ยืมคงค้าง",
      xml: buildWorksheetXml(lendRows, lendColWidths),
    });
  }

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join("\n  ")}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${sheets
      .map(
        (s, i) =>
          `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
      )
      .join("\n    ")}
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join("\n  ")}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const zipEntries: Array<{ name: string; data: Uint8Array }> = [
    { name: "[Content_Types].xml", data: encoder.encode(contentTypesXml) },
    { name: "_rels/.rels", data: encoder.encode(rootRelsXml) },
    { name: "xl/workbook.xml", data: encoder.encode(workbookXml) },
    { name: "xl/_rels/workbook.xml.rels", data: encoder.encode(workbookRelsXml) },
    { name: "xl/styles.xml", data: encoder.encode(buildStylesXml()) },
    ...sheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: encoder.encode(s.xml),
    })),
  ];

  const xlsxBytes = buildZipStore(zipEntries);
  const blob = new Blob([xlsxBytes.buffer as ArrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `kebhom-report-${payload.periodFileSlug}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface TransactionsExportPayload {
  periodLabel: string;
  fileName: string;
  transactions: Transaction[];
  accounts: Account[];
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  userEmail?: string | null;
}

export function exportTransactionsToExcel(payload: TransactionsExportPayload) {
  const encoder = new TextEncoder();
  const accountNameById = new Map(payload.accounts.map((a) => [a.id, a.name]));
  const exportedAt = toArabicDigits(
    new Date().toLocaleString("th-TH-u-nu-latn", {
      dateStyle: "medium",
      timeStyle: "short",
    })
  );

  const sortedTxs = [...payload.transactions].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  const rows: CellSpec[][] = [
    [strCell("Kebhom · รายการธุรกรรม", 2)],
    [strCell(`ช่วงเวลา: ${payload.periodLabel}`, 19)],
    [
      strCell(
        `ส่งออกเมื่อ: ${exportedAt}${payload.userEmail ? ` · บัญชี: ${payload.userEmail}` : ""}`,
        19
      ),
    ],
    [],
    [
      strCell("รายรับรวม (บาท)", 1),
      numCell(payload.totalIncome, 14),
      strCell("รายจ่ายรวม (บาท)", 1),
      numCell(-payload.totalExpense, 15),
      strCell("สุทธิรอบนี้ (บาท)", 1),
      numCell(payload.netBalance, payload.netBalance >= 0 ? 14 : 15),
      strCell("จำนวนรายการ", 1),
      numCell(sortedTxs.length, 6),
    ],
    [],
    [
      strCell("วันที่และเวลา", 7),
      strCell("ประเภท", 7),
      strCell("จากบัญชี", 7),
      strCell("เข้าบัญชี", 7),
      strCell("หมวดหมู่", 7),
      strCell("จำนวนเงิน (บาท)", 8),
      strCell("บันทึกช่วยจำ", 7),
      strCell("แท็ก", 7),
    ],
  ];

  sortedTxs.forEach((tx, idx) => {
    const rowStyle = idx % 2 === 1 ? 10 : 9;
    const isIncome = tx.type === "income";
    const isExpense = tx.type === "expense";
    const typeLabel = isIncome ? "รายรับ" : isExpense ? "รายจ่าย" : "โอนเงิน";
    const typeStyle = isIncome ? 11 : isExpense ? 12 : 13;
    const amtStyle = isIncome ? 14 : isExpense ? 15 : 16;
    const signedAmount = isExpense ? -tx.amount : tx.amount;
    const fromAcc = tx.accountId ? accountNameById.get(tx.accountId) || "ทั่วไป" : "ทั่วไป";
    const toAcc = tx.toAccountId ? accountNameById.get(tx.toAccountId) || "-" : "-";
    const tagsText =
      Array.isArray(tx.tags) && tx.tags.length > 0
        ? tx.tags.map((t) => `#${t}`).join(" ")
        : "";

    rows.push([
      strCell(formatThaiDateTimeShort(tx.date), rowStyle),
      strCell(typeLabel, typeStyle),
      strCell(fromAcc, rowStyle),
      strCell(toAcc, rowStyle),
      strCell(tx.category || "-", rowStyle),
      numCell(signedAmount, amtStyle),
      strCell(tx.note || "", rowStyle),
      strCell(tagsText, rowStyle),
    ]);
  });

  rows.push([
    strCell(`รวมทั้งหมด (${sortedTxs.length} รายการ)`, 17),
    strCell("", 17),
    strCell("", 17),
    strCell("", 17),
    strCell("สุทธิรอบนี้", 17),
    numCell(payload.netBalance, 18),
    strCell(
      `รับ ${formatBahtText(payload.totalIncome)} · จ่าย ${formatBahtText(payload.totalExpense)}`,
      17
    ),
    strCell("", 17),
  ]);

  const colWidths = computeAutoColWidths(rows, 8, {
    skipRowIndices: [0, 1, 2, 4],
    minWidth: 12,
    maxWidth: 46,
    padding: 4,
  });
  // Ensure summary row labels fit neatly
  colWidths[0] = Math.max(colWidths[0], 22);
  colWidths[1] = Math.max(colWidths[1], 14);
  colWidths[5] = Math.max(colWidths[5], 18);

  const sheetXml = buildWorksheetXml(rows, colWidths, ["A1:H1", "A2:H2", "A3:H3"]);

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="รายการธุรกรรม" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const zipEntries: Array<{ name: string; data: Uint8Array }> = [
    { name: "[Content_Types].xml", data: encoder.encode(contentTypesXml) },
    { name: "_rels/.rels", data: encoder.encode(rootRelsXml) },
    { name: "xl/workbook.xml", data: encoder.encode(workbookXml) },
    { name: "xl/_rels/workbook.xml.rels", data: encoder.encode(workbookRelsXml) },
    { name: "xl/styles.xml", data: encoder.encode(buildStylesXml()) },
    { name: "xl/worksheets/sheet1.xml", data: encoder.encode(sheetXml) },
  ];

  const xlsxBytes = buildZipStore(zipEntries);
  const blob = new Blob([xlsxBytes.buffer as ArrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = payload.fileName.endsWith(".xlsx") ? payload.fileName : `${payload.fileName}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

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
  const offsets: number[] = new Array(totalObjs + 1).fill(0);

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
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `kebhom-report-${payload.periodFileSlug}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
