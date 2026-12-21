import { NextResponse } from "next/server";
import { getAuth } from "firebase-admin/auth";
import { getAdminDb } from "@/lib/firebaseAdmin";
import type { Transaction, UserSettings } from "@/types";
import { isLendingExpense } from "@/types";
import { decryptSecret } from "@/lib/secretCrypto";
import {
  buildSmartAlertFlexMessage,
  pushLineMessages,
  type LineAlertItem,
} from "@/lib/lineMessaging";

export const dynamic = "force-dynamic";

function envValue(value?: string): string | undefined {
  return value?.trim().replace(/^(['"])([\s\S]*)\1$/, "$2").trim() || undefined;
}

function getBangkokDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  return {
    year: Number(parts.find((p) => p.type === "year")?.value),
    month: Number(parts.find((p) => p.type === "month")?.value) - 1,
    day: Number(parts.find((p) => p.type === "day")?.value),
  };
}

function getCurrentCycleRange(year: number, month: number, day: number, paydayDate: number) {
  const todayLocal = new Date(year, month, day);
  const monthOffset = paydayDate > 15 ? -1 : 0;

  const makeRange = (y: number, m: number) => {
    const start = new Date(y, m + monthOffset, paydayDate);
    const end = new Date(y, m + monthOffset + 1, paydayDate - 1, 23, 59, 59, 999);
    return { start, end };
  };

  for (const delta of [0, -1, 1]) {
    const probe = new Date(year, month + delta, 1);
    const range = makeRange(probe.getFullYear(), probe.getMonth());
    if (todayLocal >= range.start && todayLocal <= range.end) {
      return range;
    }
  }
  return makeRange(year, month);
}

function fmtBaht(val: number): string {
  return `฿${Math.abs(Math.round(val)).toLocaleString("th-TH")}`;
}

export async function POST(request: Request) {
  try {
    const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
    if (!token) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const adminDb = getAdminDb();
    const decoded = await getAuth().verifyIdToken(token);
    const uid = decoded.uid;

    const body = await request.json().catch(() => ({}));
    const txType = String(body?.type || "");
    const category = String(body?.category || "").trim();

    if (txType !== "expense" || !category || category === "ให้ยืม") {
      return NextResponse.json({ success: true, triggered: false });
    }

    const settingsRef = adminDb.collection("settings").doc(uid);
    const settingsSnap = await settingsRef.get();
    const settings = (settingsSnap.exists ? settingsSnap.data() : {}) as Partial<UserSettings>;
    const lineAlert = settings.lineAlert;

    if (!lineAlert || lineAlert.enabled === false) {
      return NextResponse.json({ success: true, triggered: false });
    }

    const smart = {
      budgetThresholdPercent: lineAlert.smartAlerts?.budgetThresholdPercent ?? 80,
      notifyCategoryBudget: lineAlert.smartAlerts?.notifyCategoryBudget ?? true,
      instantBudgetAlert: lineAlert.smartAlerts?.instantBudgetAlert ?? true,
    };

    if (!smart.instantBudgetAlert || !smart.notifyCategoryBudget) {
      return NextResponse.json({ success: true, triggered: false });
    }

    const lineToken =
      decryptSecret(lineAlert.lineChannelAccessToken) ||
      envValue(process.env.LINE_CHANNEL_ACCESS_TOKEN);
    const lineUserId =
      decryptSecret(lineAlert.lineUserId) || envValue(process.env.LINE_USER_ID);

    if (!lineToken || !lineUserId) {
      return NextResponse.json({ success: true, triggered: false });
    }

    const catCap = settings.categoryBudgets?.[category] || 0;
    const monthlyBudget = settings.monthlyBudget || 0;
    if (catCap <= 0 && monthlyBudget <= 0) {
      return NextResponse.json({ success: true, triggered: false });
    }

    const txsSnap = await adminDb
      .collection("transactions")
      .where("userId", "==", uid)
      .where("type", "==", "expense")
      .get();

    const nowBkk = getBangkokDateParts(new Date());
    const paydayDate = settings.paydayDate || 1;
    const { start: cycleStart, end: cycleEnd } = getCurrentCycleRange(
      nowBkk.year,
      nowBkk.month,
      nowBkk.day,
      paydayDate
    );
    const cycleKey = `${cycleStart.getFullYear()}-${String(cycleStart.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(cycleStart.getDate()).padStart(2, "0")}`;

    let totalExpense = 0;
    let catExpense = 0;

    txsSnap.forEach((docSnap) => {
      const tx = docSnap.data() as Transaction;
      if (isLendingExpense(tx)) return;
      const p = getBangkokDateParts(new Date(tx.date));
      const d = new Date(p.year, p.month, p.day);
      if (d < cycleStart || d > cycleEnd) return;
      totalExpense += tx.amount;
      if (tx.category === category) {
        catExpense += tx.amount;
      }
    });

    const sentMap: Record<string, number> = { ...(lineAlert.sentInstantAlerts || {}) };
    const nowTs = Date.now();
    // Prune dedup keys older than 45 days
    Object.keys(sentMap).forEach((k) => {
      if (nowTs - sentMap[k] > 45 * 86400000) delete sentMap[k];
    });

    const newAlerts: LineAlertItem[] = [];
    const newKeys: string[] = [];

    // 1. Check Category Budget
    if (catCap > 0) {
      const pct = (catExpense / catCap) * 100;
      const tier = pct >= 100 ? "100" : pct >= smart.budgetThresholdPercent ? "warn" : null;
      if (tier) {
        const key = `${cycleKey}|cat:${category}|${tier}`;
        if (!sentMap[key]) {
          newKeys.push(key);
          newAlerts.push({
            level: tier === "100" ? "danger" : "warning",
            title:
              tier === "100"
                ? `หมวด “${category}” เกินงบแล้ว (${pct.toFixed(0)}%)`
                : `หมวด “${category}” ใช้ถึง ${pct.toFixed(0)}% ของงบแล้ว`,
            detail:
              catExpense <= catCap
                ? `ใช้ไป ${fmtBaht(catExpense)} / ${fmtBaht(catCap)} (เหลือ ${fmtBaht(catCap - catExpense)})`
                : `ใช้ไป ${fmtBaht(catExpense)} / ${fmtBaht(catCap)} (เกิน ${fmtBaht(catExpense - catCap)})`,
          });
        }
      }
    }

    // 2. Check Overall Monthly Budget
    if (monthlyBudget > 0) {
      const pct = (totalExpense / monthlyBudget) * 100;
      const tier = pct >= 100 ? "100" : pct >= smart.budgetThresholdPercent ? "warn" : null;
      if (tier) {
        const key = `${cycleKey}|overall|${tier}`;
        if (!sentMap[key]) {
          newKeys.push(key);
          newAlerts.push({
            level: tier === "100" ? "danger" : "warning",
            title:
              tier === "100"
                ? `งบรวมรอบบิลนี้เกินกำหนดแล้ว (${pct.toFixed(0)}%)`
                : `งบรวมรอบบิลนี้ใช้ถึง ${pct.toFixed(0)}% แล้ว`,
            detail:
              totalExpense <= monthlyBudget
                ? `ใช้ไป ${fmtBaht(totalExpense)} / ${fmtBaht(monthlyBudget)} (เหลือ ${fmtBaht(monthlyBudget - totalExpense)})`
                : `ใช้ไป ${fmtBaht(totalExpense)} / ${fmtBaht(monthlyBudget)} (เกิน ${fmtBaht(totalExpense - monthlyBudget)})`,
          });
        }
      }
    }

    if (newAlerts.length === 0) {
      return NextResponse.json({ success: true, triggered: false });
    }

    const rawAppUrl = lineAlert.appUrl?.trim() || envValue(process.env.NEXT_PUBLIC_APP_URL) || "";
    const appUrl =
      rawAppUrl.startsWith("https://") &&
      !rawAppUrl.includes("localhost") &&
      !rawAppUrl.includes("your-domain.vercel.app")
        ? rawAppUrl.replace(/\/$/, "")
        : undefined;

    const dateLabel = new Date().toLocaleDateString("th-TH", {
      timeZone: "Asia/Bangkok",
      day: "numeric",
      month: "short",
      year: "numeric",
    });

    const flex = buildSmartAlertFlexMessage({
      heading: "Kebhom · แจ้งเตือนงบประมาณทันที",
      subtitle: `${dateLabel} · เกณฑ์แจ้งเตือน ${smart.budgetThresholdPercent}%`,
      alerts: newAlerts,
      appUrl,
    });

    await pushLineMessages(lineToken, lineUserId, [flex]);

    newKeys.forEach((k) => {
      sentMap[k] = nowTs;
    });
    await settingsRef.set(
      {
        lineAlert: {
          ...lineAlert,
          sentInstantAlerts: sentMap,
        },
      },
      { merge: true }
    );

    return NextResponse.json({ success: true, triggered: true, alertsCount: newAlerts.length });
  } catch (error: any) {
    console.error("Instant budget alert check error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to check budget alert" },
      { status: 500 }
    );
  }
}
