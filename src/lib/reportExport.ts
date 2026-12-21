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

function buildWorksheetXml(rows: CellSpec[][], colWidths: number[]): string {
  const colsXml = colWidths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join("");

  const rowsXml = rows
    .map((cells, rIdx) => {
      const rowNum = rIdx + 1;
      const cellsXml = cells
        .map((cell, cIdx) => {
          const ref = `${colLetter(cIdx)}${rowNum}`;
          const styleAttr = cell.style ? ` s="${cell.style}"` : "";
          if (cell.type === "num") {
            const val = Number.isFinite(cell.value) ? cell.value : 0;
            return `<c r="${ref}"${styleAttr}><v>${val}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(
            cell.value
          )}</t></is></c>`;
        })
        .join("");
      return `<row r="${rowNum}">${cellsXml}</row>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="3">
    <numFmt numFmtId="164" formatCode="#,##0.00"/>
    <numFmt numFmtId="165" formatCode="0.0%"/>
    <numFmt numFmtId="166" formatCode="#,##0"/>
  </numFmts>
  <fonts count="3">
    <font><sz val="11"/><name val="Sarabun"/></font>
    <font><b/><sz val="11"/><color rgb="FF065F46"/><name val="Sarabun"/></font>
    <font><b/><sz val="13"/><color rgb="FF0F172A"/><name val="Sarabun"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFECFDF5"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE2E8F0"/></left>
      <right style="thin"><color rgb="FFE2E8F0"/></right>
      <top style="thin"><color rgb="FFE2E8F0"/></top>
      <bottom style="thin"><color rgb="FFE2E8F0"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="7">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
    <xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
    <xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
  </cellXfs>
</styleSheet>`;
}

function strCell(value: string, style = 0): CellSpec {
  return { type: "str", value, style };
}

function numCell(value: number, style = 3): CellSpec {
  return { type: "num", value, style };
}

function formatThaiDateTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleString("th-TH", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function formatBahtText(value: number, withSign = false): string {
  const abs = Math.abs(Math.round(value * 100) / 100).toLocaleString("th-TH", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  if (!withSign) return `฿${abs}`;
  if (value > 0) return `+฿${abs}`;
  if (value < 0) return `-฿${abs}`;
  return `฿${abs}`;
}

export function exportReportToExcel(payload: ReportExportPayload) {
  const encoder = new TextEncoder();
  const accountNameById = new Map(payload.accounts.map((a) => [a.id, a.name]));
  const exportedAt = new Date().toLocaleString("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
  });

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

  const sheets: Array<{ name: string; xml: string }> = [
    { name: "สรุปภาพรวม", xml: buildWorksheetXml(summaryRows, [28, 18, 18, 18, 15]) },
    { name: "สรุปตามหมวดหมู่", xml: buildWorksheetXml(categoryRows, [14, 24, 20, 14, 18, 14]) },
    { name: "รายการทั้งหมด", xml: buildWorksheetXml(ledgerRows, [22, 12, 20, 18, 16, 30, 18]) },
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
    sheets.push({
      name: "เงินให้ยืมคงค้าง",
      xml: buildWorksheetXml(lendRows, [24, 18, 18, 18, 22]),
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

// ---------- Print-Ready A4 Thai PDF Export ----------

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function exportReportToPdf(payload: ReportExportPayload) {
  const accountNameById = new Map(payload.accounts.map((a) => [a.id, a.name]));
  const exportedAt = new Date().toLocaleString("th-TH", {
    dateStyle: "long",
    timeStyle: "short",
  });

  const sortedTxs = [...payload.periodTransactions]
    .filter((t) => t.type !== "transfer")
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const groupColors: Record<string, string> = {
    "รายจ่ายคงที่": "#f43f5e",
    "รายจ่ายผันแปร": "#f59e0b",
    "เงินออม/เงินลงทุน": "#3b82f6",
    "เงินผ่อนหนี้": "#8b5cf6",
  };

  const monthlySectionHtml =
    payload.viewMode === "yearly"
      ? `
      <section class="section">
        <h2>ตารางสรุปผลรายเดือน</h2>
        <table>
          <thead>
            <tr>
              <th>เดือน</th>
              <th class="num">รายรับ</th>
              <th class="num">รายจ่าย</th>
              <th class="num">สุทธิ</th>
              <th class="num">อัตราการออม</th>
            </tr>
          </thead>
          <tbody>
            ${payload.yearlyData
              .map(
                (m) => `
              <tr>
                <td>${escapeHtml(m.fullMonth)}</td>
                <td class="num green">${m.income > 0 ? formatBahtText(m.income) : "—"}</td>
                <td class="num red">${m.expense > 0 ? formatBahtText(m.expense) : "—"}</td>
                <td class="num ${m.balance < 0 ? "red" : ""}">${
                  m.income > 0 || m.expense > 0 ? formatBahtText(m.balance, true) : "—"
                }</td>
                <td class="num">${m.savingsRate !== null ? `${m.savingsRate.toFixed(1)}%` : "—"}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </section>`
      : "";

  const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>Kebhom รายงานการเงิน - ${escapeHtml(payload.periodTitle)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Sarabun", "IBM Plex Sans Thai", "Noto Sans Thai", "Tahoma", sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 0;
      font-size: 11px;
      line-height: 1.5;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #059669;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .brand { font-size: 18px; font-weight: 700; color: #059669; letter-spacing: -0.3px; }
    .subtitle { font-size: 12px; color: #334155; margin-top: 2px; font-weight: 600; }
    .meta { text-align: right; font-size: 10px; color: #64748b; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 16px;
    }
    .kpi {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 12px;
      background: #f8fafc;
    }
    .kpi-label { font-size: 10px; color: #64748b; margin-bottom: 4px; }
    .kpi-val { font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .green { color: #059669; }
    .red { color: #e11d48; }
    .section { margin-bottom: 16px; page-break-inside: avoid; }
    .section.allow-break { page-break-inside: auto; }
    h2 {
      font-size: 12.5px;
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 8px 0;
      padding-left: 8px;
      border-left: 3px solid #059669;
    }
    .group-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
    }
    .group-card {
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 8px 10px;
    }
    .group-head { display: flex; align-items: center; justify-content: space-between; font-size: 10px; color: #475569; }
    .dot { display: inline-block; width: 7px; height: 7px; border-radius: 99px; margin-right: 4px; }
    .group-val { font-size: 13px; font-weight: 700; margin-top: 3px; font-variant-numeric: tabular-nums; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    th {
      background: #f1f5f9;
      color: #334155;
      font-weight: 600;
      text-align: left;
      padding: 6px 8px;
      border-bottom: 1px solid #cbd5e1;
    }
    td {
      padding: 5px 8px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
    }
    tr { page-break-inside: avoid; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .muted { color: #64748b; font-size: 9.5px; }
    .footer {
      margin-top: 18px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 9.5px;
      color: #94a3b8;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">Kebhom · รายงานสรุปการเงิน</div>
      <div class="subtitle">${escapeHtml(payload.periodTitle)}</div>
    </div>
    <div class="meta">
      <div>พิมพ์เมื่อ: ${escapeHtml(exportedAt)}</div>
      ${payload.userEmail ? `<div>บัญชี: ${escapeHtml(payload.userEmail)}</div>` : ""}
      <div>จำนวนทั้งหมด ${payload.periodTxCount.toLocaleString("th-TH")} รายการ</div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi">
      <div class="kpi-label">รายรับรวม</div>
      <div class="kpi-val green">${formatBahtText(payload.periodIncome, payload.periodIncome > 0)}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">รายจ่ายรวม</div>
      <div class="kpi-val red">${payload.periodExpense > 0 ? `-${formatBahtText(payload.periodExpense)}` : "฿0"}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">กระแสเงินสดสุทธิ</div>
      <div class="kpi-val ${payload.netBalance < 0 ? "red" : ""}">${formatBahtText(payload.netBalance, true)}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">อัตราการออม</div>
      <div class="kpi-val ${payload.savingsRate !== null && payload.savingsRate >= 20 ? "green" : ""}">${
        payload.savingsRate !== null ? `${payload.savingsRate.toFixed(1)}%` : "—"
      }</div>
    </div>
  </div>

  <section class="section">
    <h2>โครงสร้างรายจ่าย 4 กลุ่ม</h2>
    <div class="group-grid">
      ${Object.entries(payload.groupMap)
        .map(([k, amt]) => {
          const pct = payload.periodExpense > 0 ? (amt / payload.periodExpense) * 100 : 0;
          return `
        <div class="group-card">
          <div class="group-head">
            <span><span class="dot" style="background:${groupColors[k] || "#64748b"}"></span>${escapeHtml(k)}</span>
            <span>${pct.toFixed(0)}%</span>
          </div>
          <div class="group-val">${formatBahtText(amt)}</div>
        </div>`;
        })
        .join("")}
    </div>
  </section>

  ${monthlySectionHtml}

  <section class="section">
    <div class="two-col">
      <div>
        <h2>รายรับตามหมวดหมู่</h2>
        <table>
          <thead>
            <tr>
              <th>หมวดหมู่</th>
              <th class="num">ครั้ง</th>
              <th class="num">ยอดรวม</th>
              <th class="num">สัดส่วน</th>
            </tr>
          </thead>
          <tbody>
            ${
              payload.sortedIncomeCategories.length > 0
                ? payload.sortedIncomeCategories
                    .map(
                      (c) => `
              <tr>
                <td>${escapeHtml(c.name)}</td>
                <td class="num">${c.count}</td>
                <td class="num green">${formatBahtText(c.value)}</td>
                <td class="num">${c.share.toFixed(1)}%</td>
              </tr>`
                    )
                    .join("")
                : `<tr><td colspan="4" class="muted">ไม่มีรายรับในช่วงเวลานี้</td></tr>`
            }
          </tbody>
        </table>
      </div>
      <div>
        <h2>รายจ่ายตามหมวดหมู่</h2>
        <table>
          <thead>
            <tr>
              <th>หมวดหมู่</th>
              <th class="num">ครั้ง</th>
              <th class="num">ยอดรวม</th>
              <th class="num">สัดส่วน</th>
            </tr>
          </thead>
          <tbody>
            ${
              payload.sortedExpenseCategories.length > 0
                ? payload.sortedExpenseCategories
                    .map(
                      (c) => `
              <tr>
                <td>${escapeHtml(c.name)}</td>
                <td class="num">${c.count}</td>
                <td class="num red">${formatBahtText(c.value)}</td>
                <td class="num">${c.share.toFixed(1)}%</td>
              </tr>`
                    )
                    .join("")
                : `<tr><td colspan="4" class="muted">ไม่มีรายจ่ายในช่วงเวลานี้</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  </section>

  ${
    sortedTxs.length > 0
      ? `
  <section class="section allow-break">
    <h2>รายการธุรกรรมทั้งหมด (${sortedTxs.length.toLocaleString("th-TH")} รายการ)</h2>
    <table>
      <thead>
        <tr>
          <th>วันที่</th>
          <th>หมวดหมู่</th>
          <th>บัญชี</th>
          <th>รายละเอียด</th>
          <th class="num">จำนวนเงิน</th>
        </tr>
      </thead>
      <tbody>
        ${sortedTxs
          .map((tx) => {
            const isExp = tx.type === "expense";
            const lendingNote =
              isLendingExpense(tx) || isLendingIncome(tx) ? " [ยืม/คืน]" : "";
            const acc = tx.accountId ? accountNameById.get(tx.accountId) || "—" : "—";
            return `
          <tr>
            <td class="muted">${escapeHtml(formatThaiDateTimeShort(tx.date))}</td>
            <td>${escapeHtml(tx.category || "—")}${lendingNote}</td>
            <td class="muted">${escapeHtml(acc)}</td>
            <td>${escapeHtml(tx.note || "—")}</td>
            <td class="num ${isExp ? "red" : "green"}">${isExp ? "-" : "+"}${formatBahtText(
              tx.amount
            )}</td>
          </tr>`;
          })
          .join("")}
      </tbody>
    </table>
  </section>`
      : ""
  }

  <div class="footer">
    <span>เอกสารสร้างอัตโนมัติจาก Kebhom Personal Finance</span>
    <span>${escapeHtml(payload.periodTitle)}</span>
  </div>
</body>
</html>`;

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1000);
    }
  }, 250);
}
