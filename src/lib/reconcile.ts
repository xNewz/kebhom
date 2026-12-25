export interface ReconciliationResult {
  appBalance: number;
  actualBalance: number;
  diff: number; // actual - app
  isMatched: boolean;
  adjustmentType: "income" | "expense" | null;
  adjustmentAmount: number;
  defaultCategory: string;
  defaultNote: string;
}

const roundSatang = (n: number) =>
  Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

export function calculateReconciliation(
  appBalance: number,
  actualBalance: number
): ReconciliationResult {
  const safeApp = roundSatang(appBalance);
  const safeActual = roundSatang(actualBalance);
  const diff = roundSatang(safeActual - safeApp);

  if (Math.abs(diff) < 0.005) {
    return {
      appBalance: safeApp,
      actualBalance: safeActual,
      diff: 0,
      isMatched: true,
      adjustmentType: null,
      adjustmentAmount: 0,
      defaultCategory: "อื่นๆ",
      defaultNote: "ปรับยอดบัญชีจริง",
    };
  }

  const isSurplus = diff > 0;
  return {
    appBalance: safeApp,
    actualBalance: safeActual,
    diff,
    isMatched: false,
    adjustmentType: isSurplus ? "income" : "expense",
    adjustmentAmount: roundSatang(Math.abs(diff)),
    defaultCategory: isSurplus ? "อื่นๆ" : "อื่นๆ",
    defaultNote: isSurplus
      ? "ปรับยอดบัญชีจริง (เงินเข้า/ส่วนเกิน)"
      : "ปรับยอดบัญชีจริง (ค่าธรรมเนียม/ลืมจด)",
  };
}
