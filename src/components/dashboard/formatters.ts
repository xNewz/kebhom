export const PIE_COLORS = [
  "#10b981",
  "#3b82f6",
  "#8b5cf6",
  "#f59e0b",
  "#f43f5e",
  "#06b6d4",
  "#64748b",
];

export const EXPENSE_GROUPS_META = [
  { key: "รายจ่ายคงที่", label: "รายจ่ายคงที่", barClass: "bg-rose-500", dotClass: "bg-rose-500" },
  { key: "รายจ่ายผันแปร", label: "รายจ่ายผันแปร", barClass: "bg-amber-500", dotClass: "bg-amber-500" },
  { key: "เงินออม/เงินลงทุน", label: "ออม / ลงทุน", barClass: "bg-blue-500", dotClass: "bg-blue-500" },
  { key: "เงินผ่อนหนี้", label: "ผ่อนหนี้", barClass: "bg-violet-500", dotClass: "bg-violet-500" },
] as const;

export const MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

export type MobileChartTab = "pie" | "bar";
export type ViewMode = "calendar" | "cycle";

export function formatBaht(value: number, withSign = false): string {
  const abs = Math.abs(Math.round(value)).toLocaleString("th-TH");
  if (!withSign) return `฿${abs}`;
  if (value > 0) return `+฿${abs}`;
  if (value < 0) return `-฿${abs}`;
  return `฿${abs}`;
}

export function formatAxisBaht(val: number): string {
  if (val >= 1_000_000) return `฿${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `฿${(val / 1_000).toFixed(val % 1_000 === 0 ? 0 : 1)}k`;
  return `฿${val}`;
}
