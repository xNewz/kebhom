import { NextResponse } from "next/server";
import { getAuth } from "firebase-admin/auth";
import { getAdminDb } from "@/lib/firebaseAdmin";
import type { LineAlertSettings, LineSmartAlertConfig, UserSettings } from "@/types";
import {
  deleteCronJob,
  getCronJob,
  getCronJobHistory,
  listCronJobs,
  upsertLineAlertCronJob,
  type CronJobHistoryItem,
  type CronJobItem,
} from "@/lib/cronJobOrg";
import { POST as triggerLineAlert } from "@/app/api/alerts/line/route";
import { decryptSecret, encryptSecret } from "@/lib/secretCrypto";

export const dynamic = "force-dynamic";

function envValue(value?: string): string | undefined {
  return value?.trim().replace(/^(['"])([\s\S]*)\1$/, "$2").trim() || undefined;
}

function maskSecret(value?: string): string | null {
  const clean = value?.trim();
  if (!clean) return null;
  if (clean.length <= 6) return "••••••";
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

const DEFAULT_SMART_ALERTS: LineSmartAlertConfig = {
  budgetThresholdPercent: 80,
  billAdvanceDays: 3,
  notifyCategoryBudget: true,
  notifyUpcomingBills: true,
  notifyLendReminders: true,
  instantBudgetAlert: true,
};

const DEFAULT_LINE_ALERT: LineAlertSettings = {
  enabled: true,
  lineChannelAccessToken: "",
  lineUserId: "",
  cronJobApiKey: "",
  dailyHour: 20,
  dailyMinute: 0,
  mode: "daily",
  includeChart: true,
  appUrl: "",
  cronJobId: null,
  smartAlerts: DEFAULT_SMART_ALERTS,
};

async function verifyUser(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) {
    return { error: NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 }) };
  }

  try {
    getAdminDb();
    const decoded = await getAuth().verifyIdToken(token);
    const allowedEmail = envValue(process.env.NEXT_PUBLIC_ALLOWED_EMAIL);
    if (allowedEmail && decoded.email && decoded.email.toLowerCase() !== allowedEmail.toLowerCase()) {
      return { error: NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 }) };
    }
    return { uid: decoded.uid, email: decoded.email || "" };
  } catch {
    return { error: NextResponse.json({ success: false, error: "Invalid session token" }, { status: 401 }) };
  }
}

function resolvePublicAppUrl(request: Request, savedUrl?: string): string {
  const candidates = [
    savedUrl?.trim(),
    envValue(process.env.NEXT_PUBLIC_APP_URL),
    new URL(request.url).origin,
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const cleaned = raw.replace(/\/$/, "");
    if (
      cleaned.startsWith("https://") &&
      !cleaned.includes("your-domain.vercel.app") &&
      !cleaned.includes("localhost")
    ) {
      return cleaned;
    }
  }
  return "";
}

function resolveCredentials(saved: Partial<LineAlertSettings>) {
  const lineChannelAccessToken =
    decryptSecret(saved.lineChannelAccessToken) || envValue(process.env.LINE_CHANNEL_ACCESS_TOKEN) || "";
  const lineUserId = decryptSecret(saved.lineUserId) || envValue(process.env.LINE_USER_ID) || "";
  const cronJobApiKey =
    decryptSecret(saved.cronJobApiKey) || envValue(process.env.CRON_JOB_API_KEY) || "";
  const apiSecretKey = envValue(process.env.API_SECRET_KEY) || "";

  return {
    lineChannelAccessToken,
    lineUserId,
    cronJobApiKey,
    apiSecretKey,
  };
}

export async function GET(request: Request) {
  const auth = await verifyUser(request);
  if ("error" in auth) return auth.error;

  try {
    const adminDb = getAdminDb();
    const snap = await adminDb.collection("settings").doc(auth.uid).get();
    const settings = (snap.exists ? snap.data() : {}) as Partial<UserSettings>;
    const saved: LineAlertSettings = {
      ...DEFAULT_LINE_ALERT,
      ...(settings.lineAlert || {}),
    };

    const creds = resolveCredentials(saved);
    const resolvedAppUrl = resolvePublicAppUrl(request, saved.appUrl);

    let cronJob: CronJobItem | null = null;
    let cronHistory: CronJobHistoryItem[] = [];
    let predictedNext: number | undefined;
    let cronError: string | null = null;

    if (creds.cronJobApiKey) {
      try {
        if (saved.cronJobId) {
          cronJob = await getCronJob(creds.cronJobApiKey, saved.cronJobId);
        }
        if (!cronJob) {
          const jobs = await listCronJobs(creds.cronJobApiKey);
          cronJob =
            jobs.find(
              (j) => j.url?.includes("/api/alerts/line") || j.title?.toLowerCase().includes("kebhom")
            ) || null;
        }
        if (cronJob?.jobId) {
          const hist = await getCronJobHistory(creds.cronJobApiKey, cronJob.jobId);
          cronHistory = hist.history;
          predictedNext = hist.predictions[0];
        }
      } catch (err: any) {
        cronError = err?.message || "ไม่สามารถดึงสถานะจาก cron-job.org ได้";
      }
    }

    return NextResponse.json({
      success: true,
      status: {
        hasCronJobApiKey: Boolean(creds.cronJobApiKey),
        cronJobApiKeyMask: maskSecret(creds.cronJobApiKey),
        hasLineChannelToken: Boolean(creds.lineChannelAccessToken),
        lineChannelTokenMask: maskSecret(creds.lineChannelAccessToken),
        hasLineUserId: Boolean(creds.lineUserId),
        hasApiSecretKey: Boolean(creds.apiSecretKey),
        resolvedAppUrl,
      },
      // Never return raw secrets back to the client
      config: {
        enabled: saved.enabled,
        lineUserId: creds.lineUserId,
        dailyHour: saved.dailyHour,
        dailyMinute: saved.dailyMinute,
        mode: saved.mode,
        includeChart: saved.includeChart,
        appUrl: resolvedAppUrl,
        cronJobId: cronJob?.jobId ?? saved.cronJobId ?? null,
        lastSyncedAt: saved.lastSyncedAt ?? null,
        smartAlerts: {
          ...DEFAULT_SMART_ALERTS,
          ...(saved.smartAlerts || {}),
        },
      },
      cronJob: cronJob
        ? {
            jobId: cronJob.jobId,
            enabled: cronJob.enabled,
            title: cronJob.title,
            url: cronJob.url,
            lastStatus: cronJob.lastStatus,
            lastExecution: cronJob.lastExecution,
            nextExecution: cronJob.nextExecution || predictedNext,
          }
        : null,
      history: cronHistory,
      cronError,
    });
  } catch (error: any) {
    console.error("LINE Cron GET Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to load LINE alert settings" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await verifyUser(request);
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const action = String(body?.action || "sync");
    const adminDb = getAdminDb();
    const settingsRef = adminDb.collection("settings").doc(auth.uid);
    const snap = await settingsRef.get();
    const current: LineAlertSettings = {
      ...DEFAULT_LINE_ALERT,
      ...(((snap.exists ? snap.data() : {}) as Partial<UserSettings>).lineAlert || {}),
    };

    // Decrypt existing stored values, merge newly entered ones, and re-encrypt before saving
    const currentLineTokenPlain = decryptSecret(current.lineChannelAccessToken);
    const currentLineUserIdPlain = decryptSecret(current.lineUserId);
    const currentCronApiKeyPlain = decryptSecret(current.cronJobApiKey);

    const nextLineTokenPlain =
      typeof body?.lineChannelAccessToken === "string" && body.lineChannelAccessToken.trim()
        ? body.lineChannelAccessToken.trim()
        : currentLineTokenPlain;

    const nextLineUserIdPlain =
      typeof body?.lineUserId === "string" && body.lineUserId.trim()
        ? body.lineUserId.trim()
        : currentLineUserIdPlain;

    const nextCronApiKeyPlain =
      typeof body?.cronJobApiKey === "string" && body.cronJobApiKey.trim()
        ? body.cronJobApiKey.trim()
        : currentCronApiKeyPlain;

    const nextLineToken = encryptSecret(nextLineTokenPlain);
    const nextLineUserId = encryptSecret(nextLineUserIdPlain);
    const nextCronApiKey = encryptSecret(nextCronApiKeyPlain);

    const effectiveLineToken = nextLineTokenPlain || envValue(process.env.LINE_CHANNEL_ACCESS_TOKEN) || "";
    const effectiveLineUserId = nextLineUserIdPlain || envValue(process.env.LINE_USER_ID) || "";
    const effectiveCronApiKey = nextCronApiKeyPlain || envValue(process.env.CRON_JOB_API_KEY) || "";

    if (action === "delete") {
      const jobId = Number(body?.cronJobId || current.cronJobId || 0);
      if (effectiveCronApiKey && jobId) {
        await deleteCronJob(effectiveCronApiKey, jobId);
      }

      const updated: LineAlertSettings = {
        ...current,
        enabled: false,
        cronJobId: null,
        lastSyncedAt: Date.now(),
      };
      await settingsRef.set({ lineAlert: updated }, { merge: true });
      return NextResponse.json({ success: true, cronJob: null });
    }

    if (action === "test") {
      const apiSecret = envValue(process.env.API_SECRET_KEY);
      if (!apiSecret) {
        return NextResponse.json(
          { success: false, error: "ระบบยังไม่ได้ตั้งค่า API_SECRET_KEY บนเซิร์ฟเวอร์" },
          { status: 500 }
        );
      }

      // Persist newly entered credentials so /api/alerts/line picks them up immediately
      const updatedForTest: LineAlertSettings = {
        ...current,
        lineChannelAccessToken: nextLineToken,
        lineUserId: nextLineUserId,
        cronJobApiKey: nextCronApiKey,
      };
      await settingsRef.set({ lineAlert: updatedForTest }, { merge: true });

      if (!effectiveLineToken || !effectiveLineUserId) {
        return NextResponse.json(
          {
            success: false,
            error: "กรุณากรอก LINE Channel Access Token และ LINE User ID ก่อนทดสอบส่ง",
          },
          { status: 400 }
        );
      }

      const testMode = body?.testType === "daily" ? "daily" : "test";
      const reqUrl = new URL(request.url);
      const internalUrl = new URL("/api/alerts/line", reqUrl.origin);
      internalUrl.searchParams.set("mode", testMode);
      internalUrl.searchParams.set("userId", auth.uid);
      internalUrl.searchParams.set("lineUserId", effectiveLineUserId);
      if (body?.includeChart === false) internalUrl.searchParams.set("chart", "0");

      const internalReq = new Request(internalUrl.toString(), {
        method: "POST",
        headers: {
          "x-api-key": apiSecret,
        },
      });

      const res = await triggerLineAlert(internalReq);
      const data = await res.json();
      if (!res.ok || !data?.success) {
        return NextResponse.json(
          { success: false, error: data?.error || "ส่งข้อความทดสอบ LINE ไม่สำเร็จ" },
          { status: res.status || 500 }
        );
      }

      return NextResponse.json({
        success: true,
        result: data,
        status: {
          hasCronJobApiKey: Boolean(effectiveCronApiKey),
          cronJobApiKeyMask: maskSecret(effectiveCronApiKey),
          hasLineChannelToken: Boolean(effectiveLineToken),
          lineChannelTokenMask: maskSecret(effectiveLineToken),
          hasLineUserId: Boolean(effectiveLineUserId),
          hasApiSecretKey: true,
          resolvedAppUrl: resolvePublicAppUrl(request, current.appUrl),
        },
      });
    }

    // Default action: "sync" -> save user credentials & config to Firestore + upsert cron-job.org
    const apiSecret = envValue(process.env.API_SECRET_KEY);
    if (!apiSecret) {
      return NextResponse.json(
        { success: false, error: "ระบบยังไม่ได้ตั้งค่า API_SECRET_KEY บนเซิร์ฟเวอร์" },
        { status: 500 }
      );
    }

    const enabled = Boolean(body?.enabled ?? true);
    const dailyHour = Math.min(23, Math.max(0, Number(body?.dailyHour ?? 20)));
    const dailyMinute = Math.min(59, Math.max(0, Number(body?.dailyMinute ?? 0)));
    const mode: "daily" | "warnings" = body?.mode === "warnings" ? "warnings" : "daily";
    const includeChart = body?.includeChart !== false;

    const rawSmart = body?.smartAlerts || {};
    const smartAlerts: LineSmartAlertConfig = {
      budgetThresholdPercent: Math.min(
        100,
        Math.max(50, Number(rawSmart.budgetThresholdPercent ?? current.smartAlerts?.budgetThresholdPercent ?? 80))
      ),
      billAdvanceDays: Math.min(
        14,
        Math.max(1, Number(rawSmart.billAdvanceDays ?? current.smartAlerts?.billAdvanceDays ?? 3))
      ),
      notifyCategoryBudget: Boolean(
        rawSmart.notifyCategoryBudget ?? current.smartAlerts?.notifyCategoryBudget ?? true
      ),
      notifyUpcomingBills: Boolean(
        rawSmart.notifyUpcomingBills ?? current.smartAlerts?.notifyUpcomingBills ?? true
      ),
      notifyLendReminders: Boolean(
        rawSmart.notifyLendReminders ?? current.smartAlerts?.notifyLendReminders ?? true
      ),
      instantBudgetAlert: Boolean(
        rawSmart.instantBudgetAlert ?? current.smartAlerts?.instantBudgetAlert ?? true
      ),
    };

    const resolvedAppUrl = resolvePublicAppUrl(
      request,
      typeof body?.appUrl === "string" && body.appUrl.trim() ? body.appUrl.trim() : current.appUrl
    );

    // Always save user's credentials & preferences first so nothing is lost
    const baseUpdated: LineAlertSettings = {
      ...current,
      enabled,
      lineChannelAccessToken: nextLineToken,
      lineUserId: nextLineUserId,
      cronJobApiKey: nextCronApiKey,
      dailyHour,
      dailyMinute,
      mode,
      includeChart,
      appUrl: resolvedAppUrl,
      smartAlerts,
    };
    await settingsRef.set({ lineAlert: baseUpdated }, { merge: true });

    if (!effectiveLineToken || !effectiveLineUserId) {
      return NextResponse.json(
        {
          success: false,
          error: "บันทึกข้อมูลแล้ว แต่ยังขาด LINE Channel Access Token หรือ LINE User ID",
        },
        { status: 400 }
      );
    }

    if (!effectiveCronApiKey) {
      return NextResponse.json(
        {
          success: false,
          error: "บันทึกข้อมูล LINE แล้ว แต่ยังไม่ได้กรอก cron-job.org API Key สำหรับซิงก์ตั้งเวลา",
        },
        { status: 400 }
      );
    }

    if (!resolvedAppUrl) {
      return NextResponse.json(
        {
          success: false,
          error:
            "บันทึกข้อมูลแล้ว แต่ยังไม่พบ Public HTTPS URL (หากรันบน localhost ให้ deploy ขึ้น HTTPS หรือระบุ URL ของเว็บเพื่อให้ cron-job.org เรียกกลับได้)",
        },
        { status: 400 }
      );
    }

    const endpointUrl = new URL(`${resolvedAppUrl}/api/alerts/line`);
    endpointUrl.searchParams.set("mode", mode);
    endpointUrl.searchParams.set("userId", auth.uid);
    if (!includeChart) endpointUrl.searchParams.set("chart", "0");

    const { jobId } = await upsertLineAlertCronJob({
      apiKey: effectiveCronApiKey,
      existingJobId: body?.cronJobId ?? current.cronJobId ?? null,
      title: `Kebhom LINE Alert (${mode === "daily" ? "Daily Summary" : "Warnings Only"})`,
      url: endpointUrl.toString(),
      enabled,
      hour: dailyHour,
      minute: dailyMinute,
      apiSecretKey: apiSecret,
    });

    const syncedSettings: LineAlertSettings = {
      ...baseUpdated,
      cronJobId: jobId,
      lastSyncedAt: Date.now(),
    };

    await settingsRef.set({ lineAlert: syncedSettings }, { merge: true });

    const syncedJob = await getCronJob(effectiveCronApiKey, jobId);

    return NextResponse.json({
      success: true,
      status: {
        hasCronJobApiKey: Boolean(effectiveCronApiKey),
        cronJobApiKeyMask: maskSecret(effectiveCronApiKey),
        hasLineChannelToken: Boolean(effectiveLineToken),
        lineChannelTokenMask: maskSecret(effectiveLineToken),
        hasLineUserId: Boolean(effectiveLineUserId),
        hasApiSecretKey: true,
        resolvedAppUrl,
      },
      cronJob: syncedJob
        ? {
            jobId: syncedJob.jobId,
            enabled: syncedJob.enabled,
            title: syncedJob.title,
            url: syncedJob.url,
            lastStatus: syncedJob.lastStatus,
            lastExecution: syncedJob.lastExecution,
            nextExecution: syncedJob.nextExecution,
          }
        : { jobId, enabled, url: endpointUrl.toString() },
    });
  } catch (error: any) {
    console.error("LINE Cron POST Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "ซิงก์ cron-job.org ไม่สำเร็จ" },
      { status: 500 }
    );
  }
}
