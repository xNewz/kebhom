import { format } from "date-fns";
import { th } from "date-fns/locale";

export interface SplitParticipant {
  name: string;
  amount: number;
}

export interface SplitMenuItem {
  name: string;
  price: number;
  consumerIds: string[];
}

export interface ItemizedSplitResult {
  subtotal: number;
  serviceCharge: number;
  vat: number;
  grandTotal: number;
  shares: Record<string, number>;
  unassignedCount: number;
}

const toSatang = (n: number): number => Math.round((n + Number.EPSILON) * 100);
const fromSatang = (s: number): number => s / 100;

/**
 * แบ่งยอดรวมให้เท่ากันแบบแม่นยำระดับสตางค์
 * โดยเศษสตางค์ที่เหลือจะถูกบวกให้ช่องแรก (ส่วนของฉัน) เพื่อให้ผลรวมเท่ากับยอดจริงเสมอ
 */
export function splitEqually(totalAmount: number, count: number): number[] {
  if (!Number.isFinite(totalAmount) || totalAmount <= 0 || count <= 0) return [];
  const totalSatang = toSatang(totalAmount);
  const base = Math.floor(totalSatang / count);
  const remainder = totalSatang - base * count;
  return Array.from({ length: count }, (_, i) => fromSatang(base + (i === 0 ? remainder : 0)));
}

export function sumMoney(amounts: number[]): number {
  const total = amounts.reduce((acc, n) => acc + toSatang(Number.isFinite(n) ? n : 0), 0);
  return fromSatang(total);
}

/**
 * คำนวณยอดแยกตามเมนู (Itemized Split)
 * - แต่ละเมนูจะถูกหารเท่ากันเฉพาะคนที่ถูกติ๊กว่ากิน/ใช้เมนูนั้น
 * - รองรับ Service Charge (%) และ VAT (%) โดยกระจายตามสัดส่วนยอดของแต่ละคน
 * - ควบคุมเศษสตางค์ให้ผลรวมของทุกคนเท่ากับ grandTotal เสมอ
 */
export function computeItemizedSplit(
  items: SplitMenuItem[],
  participantIds: string[],
  serviceChargePercent = 0,
  vatPercent = 0
): ItemizedSplitResult {
  const sharesSatang: Record<string, number> = {};
  for (const id of participantIds) {
    sharesSatang[id] = 0;
  }

  let subtotalSatang = 0;
  let unassignedCount = 0;
  const validSet = new Set(participantIds);

  for (const item of items) {
    if (!Number.isFinite(item.price) || item.price <= 0) continue;
    const priceSatang = toSatang(item.price);
    const activeConsumers = Array.from(new Set(item.consumerIds)).filter((id) => validSet.has(id));
    if (activeConsumers.length === 0) {
      unassignedCount += 1;
      subtotalSatang += priceSatang;
      continue;
    }
    subtotalSatang += priceSatang;
    const base = Math.floor(priceSatang / activeConsumers.length);
    const rem = priceSatang - base * activeConsumers.length;
    activeConsumers.forEach((cid, idx) => {
      sharesSatang[cid] = (sharesSatang[cid] || 0) + base + (idx === 0 ? rem : 0);
    });
  }

  const scRate = Math.max(0, Number.isFinite(serviceChargePercent) ? serviceChargePercent : 0) / 100;
  const vatRate = Math.max(0, Number.isFinite(vatPercent) ? vatPercent : 0) / 100;

  const serviceChargeSatang = Math.round(subtotalSatang * scRate);
  const vatSatang = Math.round((subtotalSatang + serviceChargeSatang) * vatRate);
  const grandTotalSatang = subtotalSatang + serviceChargeSatang + vatSatang;
  const extraSatang = serviceChargeSatang + vatSatang;

  if (extraSatang > 0 && subtotalSatang > 0 && unassignedCount === 0) {
    const activeIds = participantIds.filter((id) => (sharesSatang[id] || 0) > 0);
    if (activeIds.length > 0) {
      let distributed = 0;
      activeIds.forEach((id, idx) => {
        if (idx === activeIds.length - 1) return;
        const shareExtra = Math.floor((extraSatang * sharesSatang[id]) / subtotalSatang);
        sharesSatang[id] += shareExtra;
        distributed += shareExtra;
      });
      sharesSatang[activeIds[activeIds.length - 1]] += extraSatang - distributed;
    }
  }

  const shares: Record<string, number> = {};
  for (const id of participantIds) {
    shares[id] = fromSatang(sharesSatang[id] || 0);
  }

  return {
    subtotal: fromSatang(subtotalSatang),
    serviceCharge: fromSatang(serviceChargeSatang),
    vat: fromSatang(vatSatang),
    grandTotal: fromSatang(grandTotalSatang),
    shares,
    unassignedCount,
  };
}

export interface SplitValidationInput {
  title: string;
  totalAmount: number;
  myShare: number;
  friends: SplitParticipant[];
}

export interface SplitValidationResult {
  ok: boolean;
  error?: string;
  diff: number; // total - (myShare + sum(friends))
}

export function validateSplitBill(input: SplitValidationInput): SplitValidationResult {
  const title = input.title.trim();
  if (!title) {
    return { ok: false, error: "กรุณากรอกชื่อบิลหรือรายการ", diff: 0 };
  }
  if (!Number.isFinite(input.totalAmount) || input.totalAmount <= 0) {
    return { ok: false, error: "กรุณากรอกยอดรวมมากกว่า 0", diff: 0 };
  }
  if (input.friends.length === 0) {
    return { ok: false, error: "กรุณาเพิ่มเพื่อนที่ร่วมหารอย่างน้อย 1 คน", diff: 0 };
  }
  if (!Number.isFinite(input.myShare) || input.myShare < 0) {
    return { ok: false, error: "ยอดส่วนของฉันต้องไม่ติดลบ", diff: 0 };
  }
  for (const friend of input.friends) {
    if (!friend.name.trim()) {
      return { ok: false, error: "กรุณากรอกชื่อเพื่อนให้ครบทุกคน", diff: 0 };
    }
    if (!Number.isFinite(friend.amount) || friend.amount < 0) {
      return { ok: false, error: `ยอดของ "${friend.name.trim()}" ต้องไม่ติดลบ`, diff: 0 };
    }
  }
  const activeFriendCount = input.friends.filter((f) => f.amount > 0).length;
  if (activeFriendCount === 0) {
    return { ok: false, error: "ต้องมีเพื่อนที่มียอดต้องจ่ายคืนอย่างน้อย 1 คน", diff: 0 };
  }
  const totalSatang = toSatang(input.totalAmount);
  const allocatedSatang = toSatang(input.myShare) + input.friends.reduce((s, f) => s + toSatang(f.amount), 0);
  const diff = fromSatang(totalSatang - allocatedSatang);
  if (diff !== 0) {
    return {
      ok: false,
      error:
        diff > 0
          ? `ยอดรวมที่แบ่งยังขาดอีก ฿${diff.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
          : `ยอดรวมที่แบ่งเกินไป ฿${Math.abs(diff).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      diff,
    };
  }
  return { ok: true, diff: 0 };
}

const fmtMoney = (n: number) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatThaiYmd = (ymd: string): string => {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  const dateObj = new Date(y, m - 1, d);
  return `${format(dateObj, "d MMM", { locale: th })} ${dateObj.getFullYear() + 543}`;
};

export interface SplitSummaryInput {
  title: string;
  totalAmount: number;
  dateYmd: string; // YYYY-MM-DD
  myShare: number;
  friends: SplitParticipant[];
  repayDueDate?: string;
  tripTag?: string;
  itemBreakdown?: { name: string; price: number; consumers: string[] }[];
  serviceChargePercent?: number;
  vatPercent?: number;
}

export function buildSplitSummaryText(input: SplitSummaryInput): string {
  const title = input.title.trim() || "รายการหารบิล";
  const activeFriends = input.friends.filter((f) => f.amount > 0);
  const count = activeFriends.length + (input.myShare > 0 ? 1 : 0);
  const dateLabel = input.dateYmd ? formatThaiYmd(input.dateYmd) : "";
  const lines: string[] = [
    `สรุปหารบิล: ${title}${dateLabel ? ` (${dateLabel})` : ""}`,
  ];
  if (input.tripTag?.trim()) {
    lines.push(`ทริป/กลุ่ม: #${input.tripTag.trim().replace(/^#/, "")}`);
  }
  lines.push(`ยอดรวม: ฿${fmtMoney(input.totalAmount)}${count > 0 ? ` (หาร ${count} คน)` : ""}`);
  if (input.itemBreakdown && input.itemBreakdown.length > 0) {
    lines.push("รายการ:");
    for (const item of input.itemBreakdown) {
      lines.push(`• ${item.name} ฿${fmtMoney(item.price)} (${item.consumers.join(", ")})`);
    }
    const fees: string[] = [];
    if (input.serviceChargePercent && input.serviceChargePercent > 0) {
      fees.push(`SC ${input.serviceChargePercent}%`);
    }
    if (input.vatPercent && input.vatPercent > 0) {
      fees.push(`VAT ${input.vatPercent}%`);
    }
    if (fees.length > 0) {
      lines.push(`(+ ${fees.join(" / ")})`);
    }
  }
  lines.push("ยอดที่ต้องจ่าย:");
  if (input.myShare > 0) {
    lines.push(`- ส่วนของฉัน: ฿${fmtMoney(input.myShare)} (จ่ายแล้ว)`);
  }
  for (const f of activeFriends) {
    const cleanName = f.name.trim() || "ไม่ระบุ";
    lines.push(`- ${cleanName}: ฿${fmtMoney(f.amount)}`);
  }
  if (input.repayDueDate) {
    lines.push(`นัดคืน: ${formatThaiYmd(input.repayDueDate)}`);
  }
  lines.push("โอนคืนได้เลยนะครับ ขอบคุณครับ");
  return lines.join("\n");
}
