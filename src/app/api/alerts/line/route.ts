import { NextResponse } from "next/server";
import QuickChart from "quickchart-js";
import { getAdminDb } from "@/lib/firebaseAdmin";
import type { Debt, Subscription, Transaction, UserSettings } from "@/types";
import { isLendingExpense, isLendingIncome } from "@/types";
import { getLendingIncomeExcessMap } from "@/lib/lendingIncome";
import {
  computeLendReminders,
  DEFAULT_LEND_REMINDER_DAYS,
  describeReminder,
} from "@/lib/lendReminders";
import {
  buildDailySummaryFlexMessage,
  buildSmartAlertFlexMessage,
  pushLineMessages,
  type LineAlertItem,
} from "@/lib/lineMessaging";
import { decryptSecret } from "@/lib/secretCrypto";

export const dynamic = "force-dynamic";

const THAI_MONTHS_SHORT = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];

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

  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value) - 1; // 0-indexed
  const day = Number(parts.find((p) => p.type === "day")?.value);
  return { year, month, day };
}

function formatThaiShort(year: number, month: number, day: number): string {
  return `${day} ${THAI_MONTHS_SHORT[month]} ${year + 543}`;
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

function extractApiKey(request: Request, url: URL): string | null {
  const headerKey = request.headers.get("x-api-key");
  if (headerKey) return headerKey.trim();

  const authHeader = request.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }

  return url.searchParams.get("apiKey");
}

function fmtBaht(val: number): string {
  return `฿${Math.abs(Math.round(val)).toLocaleString("th-TH")}`;
}

async function handleAlertRequest(request: Request) {
  try {
    const url = new URL(request.url);
    const expectedApiKey = envValue(process.env.API_SECRET_KEY);

    if (!expectedApiKey) {
      return NextResponse.json(
        { success: false, error: "Server missing API_SECRET_KEY configuration" },
        { status: 500 }
      );
    }

    const providedKey = extractApiKey(request, url);
    if (!providedKey || providedKey !== expectedApiKey) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Invalid API Key" },
        { status: 401 }
      );
    }

    const mode = (url.searchParams.get("mode") || "daily").toLowerCase(); // daily | warnings | test
    const dryRun = url.searchParams.get("dryRun") === "1" || url.searchParams.get("dryRun") === "true";
    const includeChart = url.searchParams.get("chart") !== "0";

    const adminDb = getAdminDb();

    // Resolve Kebhom Firebase userId early so Firestore settings.lineAlert credentials can be used
    let userId = url.searchParams.get("userId") || envValue(process.env.ALERT_DEFAULT_USER_ID);
    if (!userId) {
      const firstSettingSnap = await adminDb.collection("settings").limit(1).get();
      if (!firstSettingSnap.empty) {
        userId = firstSettingSnap.docs[0].id;
      }
    }

    const settingsSnap = userId ? await adminDb.collection("settings").doc(userId).get() : null;
    const settings = (settingsSnap?.exists ? settingsSnap.data() : {}) as Partial<UserSettings>;

    const lineToken =
      decryptSecret(settings.lineAlert?.lineChannelAccessToken) ||
      envValue(process.env.LINE_CHANNEL_ACCESS_TOKEN);
    const targetLineUserId =
      url.searchParams.get("lineUserId")?.trim() ||
      decryptSecret(settings.lineAlert?.lineUserId) ||
      envValue(process.env.LINE_USER_ID);

    if (!dryRun && (!lineToken || !targetLineUserId)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "กรุณากรอก LINE Channel Access Token และ LINE User ID ในหน้าตั้งค่าแจ้งเตือน LINE ก่อนใช้งาน",
        },
        { status: 400 }
      );
    }

    // Quick test mode
    if (mode === "test") {
      const nowBkk = getBangkokDateParts(new Date());
      const testMessage = {
        type: "text",
        text: `✅ Kebhom LINE Messaging API เชื่อมต่อสำเร็จ (${formatThaiShort(
          nowBkk.year,
          nowBkk.month,
          nowBkk.day
        )})`,
      };

      if (!dryRun) {
        await pushLineMessages(lineToken!, targetLineUserId!, [testMessage]);
      }

      return NextResponse.json({
        success: true,
        mode: "test",
        dryRun,
        sent: !dryRun,
      });
    }

    if (!userId) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Missing userId: pass ?userId=<firebaseUid> or set ALERT_DEFAULT_USER_ID in environment variables",
        },
        { status: 400 }
      );
    }

    // Fetch all required Firestore collections in parallel
    const [accountsSnap, txsSnap, subsSnap, debtsSnap] = await Promise.all([
      adminDb.collection("accounts").where("userId", "==", userId).get(),
      adminDb.collection("transactions").where("userId", "==", userId).get(),
      adminDb.collection("subscriptions").where("userId", "==", userId).where("isActive", "==", true).get(),
      adminDb.collection("debts").where("userId", "==", userId).get(),
    ]);

    const accounts = accountsSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Array<{
      id: string;
      initialBalance?: number;
    }>;
    const transactions = txsSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Transaction[];
    const subscriptions = subsSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Subscription[];
    const debts = debtsSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Debt[];

    // Overall balance
    const totalInitial = accounts.reduce((sum, acc) => sum + (acc.initialBalance || 0), 0);
    const allTimeIncome = transactions
      .filter((t) => t.type === "income")
      .reduce((sum, t) => sum + t.amount, 0);
    const allTimeExpense = transactions
      .filter((t) => t.type === "expense")
      .reduce((sum, t) => sum + t.amount, 0);
    const overallBalance = Math.round((totalInitial + allTimeIncome - allTimeExpense) * 100) / 100;

    // Cycle calculations anchored to Asia/Bangkok
    const nowBkk = getBangkokDateParts(new Date());
    const paydayDate = settings.paydayDate || 1;
    const { start: cycleStartDate, end: cycleEndDate } = getCurrentCycleRange(
      nowBkk.year,
      nowBkk.month,
      nowBkk.day,
      paydayDate
    );

    const currentCycleTxs = transactions.filter((t) => {
      const p = getBangkokDateParts(new Date(t.date));
      const txLocal = new Date(p.year, p.month, p.day);
      return txLocal >= cycleStartDate && txLocal <= cycleEndDate;
    });

    const lendingExcessMap = getLendingIncomeExcessMap(transactions);

    const totalIncome = currentCycleTxs.reduce((sum, t) => {
      if (t.type !== "income") return sum;
      if (!isLendingIncome(t)) return sum + t.amount;
      return sum + (lendingExcessMap.get(t.id) || 0);
    }, 0);

    const totalExpense = currentCycleTxs
      .filter((t) => t.type === "expense" && !isLendingExpense(t))
      .reduce((sum, t) => sum + t.amount, 0);

    const spentToday = currentCycleTxs
      .filter((t) => {
        if (t.type !== "expense" || isLendingExpense(t)) return false;
        const p = getBangkokDateParts(new Date(t.date));
        return p.year === nowBkk.year && p.month === nowBkk.month && p.day === nowBkk.day;
      })
      .reduce((sum, t) => sum + t.amount, 0);

    const budget = settings.monthlyBudget || 0;
    const todayStart = new Date(nowBkk.year, nowBkk.month, nowBkk.day);
    const daysLeftIncludingToday = Math.max(
      1,
      Math.round((cycleEndDate.getTime() - todayStart.getTime()) / 86400000)
    );
    const expenseBeforeToday = totalExpense - spentToday;
    const averageBudgetPerDay = Math.max(0, (budget - expenseBeforeToday) / daysLeftIncludingToday);
    const remainingDailyBudget = averageBudgetPerDay - spentToday;
    const remainingMonthlyBudget = budget - totalExpense;

    // Collect smart alerts (respecting user's smartAlerts config)
    const smart = {
      budgetThresholdPercent: settings.lineAlert?.smartAlerts?.budgetThresholdPercent ?? 80,
      billAdvanceDays: settings.lineAlert?.smartAlerts?.billAdvanceDays ?? 3,
      notifyCategoryBudget: settings.lineAlert?.smartAlerts?.notifyCategoryBudget ?? true,
      notifyUpcomingBills: settings.lineAlert?.smartAlerts?.notifyUpcomingBills ?? true,
      notifyLendReminders: settings.lineAlert?.smartAlerts?.notifyLendReminders ?? true,
    };

    const alerts: LineAlertItem[] = [];

    // 1. Overall budget warning
    if (smart.notifyCategoryBudget && budget > 0) {
      const pct = (totalExpense / budget) * 100;
      if (pct >= 100) {
        alerts.push({
          level: "danger",
          title: `งบรวมเกินกำหนดแล้ว (${pct.toFixed(0)}%)`,
          detail: `ใช้ไปแล้ว ${fmtBaht(totalExpense)} จากงบ ${fmtBaht(budget)}`,
        });
      } else if (pct >= smart.budgetThresholdPercent) {
        alerts.push({
          level: "warning",
          title: `งบรวมใกล้เต็มแล้ว (${pct.toFixed(0)}%)`,
          detail: `เหลือใช้ได้อีก ${fmtBaht(remainingMonthlyBudget)} ในรอบบิลนี้`,
        });
      }
    }

    // 2. Category budget warnings
    if (smart.notifyCategoryBudget) {
      const categoryBudgets = settings.categoryBudgets || {};
      const expByCat: Record<string, number> = {};
      currentCycleTxs
        .filter((t) => t.type === "expense" && !isLendingExpense(t))
        .forEach((t) => {
          expByCat[t.category] = (expByCat[t.category] || 0) + t.amount;
        });

      Object.entries(categoryBudgets).forEach(([cat, cap]) => {
        if (cap <= 0) return;
        const spent = expByCat[cat] || 0;
        const pct = (spent / cap) * 100;
        if (pct >= 100) {
          alerts.push({
            level: "danger",
            title: `หมวด “${cat}” เกินงบ (${pct.toFixed(0)}%)`,
            detail: `ใช้ไป ${fmtBaht(spent)} / ${fmtBaht(cap)}`,
          });
        } else if (pct >= smart.budgetThresholdPercent) {
          alerts.push({
            level: "warning",
            title: `หมวด “${cat}” ใกล้เต็มงบ (${pct.toFixed(0)}%)`,
            detail: `ใช้ไป ${fmtBaht(spent)} / ${fmtBaht(cap)}`,
          });
        }
      });
    }

    // 3. Upcoming subscriptions (within billAdvanceDays)
    if (smart.notifyUpcomingBills) {
      subscriptions.forEach((sub) => {
        const [sy, sm, sd] = sub.nextBillingDate.split("-").map(Number);
        if (!sy || !sm || !sd) return;
        const due = new Date(sy, sm - 1, sd);
        const diffDays = Math.round((due.getTime() - todayStart.getTime()) / 86400000);
        if (diffDays >= 0 && diffDays <= smart.billAdvanceDays) {
          alerts.push({
            level: diffDays === 0 ? "warning" : "info",
            title:
              diffDays === 0
                ? `บิลประจำตัดวันนี้: ${sub.name}`
                : `บิลประจำในอีก ${diffDays} วัน: ${sub.name}`,
            detail: `ยอด ${fmtBaht(sub.amount)} (${sub.category})`,
          });
        }
      });

      // 4. Upcoming debt due dates (within billAdvanceDays)
      debts.forEach((debt) => {
        const paid = transactions
          .filter((t) => t.debtId === debt.id && t.type === "expense")
          .reduce((s, t) => s + t.amount, 0);
        const outstanding = Math.max(0, debt.remainingAmount - paid);
        if (outstanding <= 0 || !debt.dueDate) return;

        const daysInCurrentMonth = new Date(nowBkk.year, nowBkk.month + 1, 0).getDate();
        const clampedDay = Math.min(debt.dueDate, daysInCurrentMonth);
        let due = new Date(nowBkk.year, nowBkk.month, clampedDay);
        if (due < todayStart) {
          const nextMonthDays = new Date(nowBkk.year, nowBkk.month + 2, 0).getDate();
          due = new Date(nowBkk.year, nowBkk.month + 1, Math.min(debt.dueDate, nextMonthDays));
        }
        const diffDays = Math.round((due.getTime() - todayStart.getTime()) / 86400000);
        if (diffDays >= 0 && diffDays <= smart.billAdvanceDays) {
          alerts.push({
            level: diffDays === 0 ? "danger" : "warning",
            title:
              diffDays === 0
                ? `ครบกำหนดจ่ายหนี้วันนี้: ${debt.name}`
                : `ครบกำหนดจ่ายหนี้ในอีก ${diffDays} วัน: ${debt.name}`,
            detail: `ยอดคงเหลือ ${fmtBaht(outstanding)}`,
          });
        }
      });
    }

    // 5. Lending reminders (overdue or due today)
    if (smart.notifyLendReminders) {
      const lendReminderDays = settings.lendReminderDays || DEFAULT_LEND_REMINDER_DAYS;
      const lendReminders = computeLendReminders(transactions, lendReminderDays).filter(
        (r) => r.status === "overdue" || r.status === "today"
      );
      lendReminders.slice(0, 3).forEach((r) => {
        alerts.push({
          level: r.status === "overdue" ? "warning" : "info",
          title: `ทวงเงินคืน: ${r.note}`,
          detail: `ค้าง ${fmtBaht(r.balance)} · ${describeReminder(r)}`,
        });
      });
    }

    // In warnings-only mode, skip pushing when there are no alerts
    if (mode === "warnings" && alerts.length === 0) {
      return NextResponse.json({
        success: true,
        mode,
        sent: false,
        reason: "No active warnings to send",
        alertsCount: 0,
      });
    }

    const rawAppUrl =
      settings.lineAlert?.appUrl?.trim() ||
      envValue(process.env.NEXT_PUBLIC_APP_URL) ||
      url.origin;
    const isPublicHttps =
      Boolean(rawAppUrl) &&
      rawAppUrl.startsWith("https://") &&
      !rawAppUrl.includes("your-domain.vercel.app") &&
      !rawAppUrl.includes("localhost");
    const appUrl = isPublicHttps ? rawAppUrl.replace(/\/$/, "") : undefined;

    // Generate a direct HTTPS PNG chart URL via QuickChart so LINE renders it reliably
    // even when testing from localhost or before NEXT_PUBLIC_APP_URL is configured.
    let chartImageUrl: string | undefined;
    if (includeChart) {
      try {
        const labels: string[] = [];
        const incomeSeries: number[] = [];
        const expenseSeries: number[] = [];
        const dayIndexByKey = new Map<string, number>();

        const cursor = new Date(
          cycleStartDate.getFullYear(),
          cycleStartDate.getMonth(),
          cycleStartDate.getDate()
        );
        const endDay = new Date(
          cycleEndDate.getFullYear(),
          cycleEndDate.getMonth(),
          cycleEndDate.getDate()
        );

        while (cursor <= endDay) {
          const y = cursor.getFullYear();
          const m = cursor.getMonth();
          const d = cursor.getDate();
          const key = `${y}-${m}-${d}`;
          dayIndexByKey.set(key, labels.length);
          labels.push(`${d}/${m + 1}`);
          incomeSeries.push(0);
          expenseSeries.push(0);
          cursor.setDate(cursor.getDate() + 1);
        }

        currentCycleTxs.forEach((t) => {
          if (t.type === "transfer") return;
          const p = getBangkokDateParts(new Date(t.date));
          const idx = dayIndexByKey.get(`${p.year}-${p.month}-${p.day}`);
          if (idx === undefined) return;
          if (t.type === "income") {
            const amt = isLendingIncome(t) ? lendingExcessMap.get(t.id) || 0 : t.amount;
            incomeSeries[idx] += Math.round(amt);
          } else if (t.type === "expense" && !isLendingExpense(t)) {
            expenseSeries[idx] += Math.round(t.amount);
          }
        });

        const chart = new QuickChart();
        chart.setWidth(720);
        chart.setHeight(360);
        chart.setBackgroundColor("#ffffff");
        chart.setConfig({
          type: "line",
          data: {
            labels,
            datasets: [
              {
                label: "Income",
                data: incomeSeries,
                borderColor: "#059669",
                backgroundColor: "rgba(5, 150, 105, 0.12)",
                borderWidth: 2,
                pointRadius: 2,
                fill: true,
                tension: 0.35,
              },
              {
                label: "Expense",
                data: expenseSeries,
                borderColor: "#e11d48",
                backgroundColor: "rgba(225, 29, 72, 0.12)",
                borderWidth: 2,
                pointRadius: 2,
                fill: true,
                tension: 0.35,
              },
            ],
          },
          options: {
            legend: {
              display: true,
              position: "top",
              labels: { boxWidth: 12, fontSize: 11 },
            },
            scales: {
              xAxes: [
                {
                  gridLines: { display: false },
                  ticks: { autoSkip: true, maxTicksLimit: 8, fontSize: 10 },
                },
              ],
              yAxes: [
                {
                  ticks: { beginAtZero: true, fontSize: 10 },
                  gridLines: { color: "rgba(148, 163, 184, 0.2)" },
                },
              ],
            },
          },
        });

        chartImageUrl = await chart.getShortUrl();
      } catch (chartErr) {
        console.error("QuickChart short URL generation failed:", chartErr);
        chartImageUrl = undefined;
      }
    }

    const dateLabel = formatThaiShort(nowBkk.year, nowBkk.month, nowBkk.day);
    const cycleLabel = `${formatThaiShort(
      cycleStartDate.getFullYear(),
      cycleStartDate.getMonth(),
      cycleStartDate.getDate()
    )} – ${formatThaiShort(
      cycleEndDate.getFullYear(),
      cycleEndDate.getMonth(),
      cycleEndDate.getDate()
    )}`;

    const flexMessage =
      mode === "warnings"
        ? buildSmartAlertFlexMessage({
            heading: `Kebhom · แจ้งเตือนสำคัญ (${alerts.length})`,
            subtitle: `${dateLabel} · รอบบิล ${cycleLabel}`,
            alerts,
            appUrl: isPublicHttps ? appUrl : undefined,
          })
        : buildDailySummaryFlexMessage({
            dateLabel,
            cycleLabel,
            overallBalance,
            budget,
            totalIncome,
            totalExpense,
            spentToday,
            averageBudgetPerDay,
            remainingDailyBudget,
            remainingMonthlyBudget,
            alerts,
            chartImageUrl,
            appUrl: isPublicHttps ? appUrl : undefined,
          });

    if (!dryRun) {
      await pushLineMessages(lineToken!, targetLineUserId!, [flexMessage]);
    }

    return NextResponse.json({
      success: true,
      mode,
      dryRun,
      sent: !dryRun,
      userId,
      alertsCount: alerts.length,
      summary: {
        overallBalance,
        budget,
        totalIncome,
        totalExpense,
        spentToday,
        remainingDailyBudget,
        remainingMonthlyBudget,
      },
      ...(dryRun ? { flexMessage } : {}),
    });
  } catch (error: any) {
    console.error("LINE Alert Cron API Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to process LINE alert" },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  return handleAlertRequest(request);
}

export async function POST(request: Request) {
  return handleAlertRequest(request);
}
