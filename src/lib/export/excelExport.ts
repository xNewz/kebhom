"use client";

import type { ReportExportPayload, TransactionsExportPayload } from "./types";
import {
  type CellSpec,
  buildWorksheetXml,
  computeAutoColWidths,
  downloadXlsxWorkbook,
  formatBahtText,
  formatThaiDateTimeShort,
  numCell,
  strCell,
  toArabicDigits,
} from "./xlsxCore";

export function exportReportToExcel(payload: ReportExportPayload) {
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
      const tagsText =
        Array.isArray(tx.tags) && tx.tags.length > 0 ? tx.tags.map((t) => `#${t}`).join(" ") : "";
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

  downloadXlsxWorkbook(sheets, `kebhom-report-${payload.periodFileSlug}.xlsx`);
}

export function exportTransactionsToExcel(payload: TransactionsExportPayload) {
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
  downloadXlsxWorkbook([{ name: "รายการธุรกรรม", xml: sheetXml }], payload.fileName);
}
