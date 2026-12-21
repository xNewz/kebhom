import { createHash, randomBytes } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import { AggregateField, Timestamp } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { parseBangkokDate } from "@/lib/bangkokDate";

// Same single-owner boundary as firestore.rules. Admin SDK bypasses rules.
const owner = "aWBhtKFUOiMG2hnm4AgFhkA1BWI3";
const secret = () => randomBytes(32).toString("hex");
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const reply = (body: object, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 86400000;

function bkkMs(year: number, month: number, day: number, endOfDay = false) {
  return Date.UTC(year, month, day, endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0, endOfDay ? 999 : 0) - BANGKOK_OFFSET_MS;
}

function currentCycle(nowMs: number, paydayDate: number) {
  const bkk = new Date(nowMs + BANGKOK_OFFSET_MS);
  const y = bkk.getUTCFullYear();
  const m = bkk.getUTCMonth();
  const d = bkk.getUTCDate();
  const monthOffset = paydayDate > 15 ? -1 : 0;
  const rangeFor = (year: number, month: number) => ({
    start: bkkMs(year, month + monthOffset, paydayDate, false),
    end: bkkMs(year, month + monthOffset + 1, paydayDate - 1, true),
  });
  for (const delta of [0, -1, 1]) {
    const r = rangeFor(y, m + delta);
    if (nowMs >= r.start && nowMs <= r.end) {
      return { ...r, todayStart: bkkMs(y, m, d, false), todayEnd: bkkMs(y, m, d, true) };
    }
  }
  const r = rangeFor(y, m);
  return { ...r, todayStart: bkkMs(y, m, d, false), todayEnd: bkkMs(y, m, d, true) };
}

export async function POST(request: Request) {
  const action = new URL(request.url).searchParams.get("action");
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return reply({}, 401);
  let stage = "init";
  try {
    const db = getAdminDb();
    const state = db.collection("widgetAccess").doc(owner);
    stage = "firestore";
    if (action === "issue" || action === "revoke" || action === "native_auth") {
      stage = "auth";
      const identity = await getAuth().verifyIdToken(token, true);
      stage = "firestore";
      if (identity?.uid !== owner) return reply({}, 403);
      if (action === "revoke") {
        await state.delete();
        return reply({ revoked: true });
      }
      const code = secret();
      await state.set({ code: digest(code), until: Date.now() + 300000 }, { merge: true });
      if (action === "native_auth") {
        stage = "auth";
        const customToken = await getAuth().createCustomToken(owner);
        return reply({ customToken, code });
      }
      return reply({ code });
    }
    if (!/^[a-f0-9]{64}$/.test(token)) return reply({}, 401);
    if (action === "pair") {
      const key = secret();
      const ok = await db.runTransaction(async tx => {
        const data = (await tx.get(state)).data();
        if (!data || data.code !== digest(token) || data.until <= Date.now()) return false;
        const now = Date.now();
        const keys = Object.fromEntries(Object.entries(data.keys ?? {}).filter(([, expiry]) => Number(expiry) > now));
        tx.set(state, { keys: { ...keys, [digest(key)]: now + 30 * 86400000 } });
        return true;
      });
      return ok ? reply({ key }) : reply({}, 401);
    }
    if (action !== "balance") return reply({}, 400);
    const access = (await state.get()).data();
    if (!(access?.keys?.[digest(token)] > Date.now())) return reply({}, 401);

    const accounts = db.collection("accounts").where("userId", "==", owner);
    const items = db.collection("transactions").where("userId", "==", owner);
    const sum = (type: string) => items.where("type", "==", type)
      .aggregate({ total: AggregateField.sum("amount") }).get();
    const [initial, income, expense, settingsSnap, txSnap] = await Promise.all([
      accounts.aggregate({ total: AggregateField.sum("initialBalance") }).get(),
      sum("income"),
      sum("expense"),
      db.collection("settings").doc(owner).get(),
      items.select("amount", "type", "category", "date", "isForgiven").get(),
    ]);
    const balance = initial.data().total + income.data().total - expense.data().total;

    const settings = settingsSnap.data() as { monthlyBudget?: number; paydayDate?: number } | undefined;
    const monthlyBudget = Number(settings?.monthlyBudget) || 0;
    const paydayDate = Number(settings?.paydayDate) || 1;
    const nowMs = Date.now();
    const cycle = currentCycle(nowMs, paydayDate);

    let monthlySpent = 0;
    let spentToday = 0;
    for (const doc of txSnap.docs) {
      const tx = doc.data() as { amount?: number; type?: string; category?: string; date?: string; isForgiven?: boolean };
      if (tx.type !== "expense") continue;
      if (tx.category === "ให้ยืม" && !tx.isForgiven) continue;
      const ms = tx.date ? parseBangkokDate(tx.date).getTime() : NaN;
      if (!Number.isFinite(ms) || ms < cycle.start || ms > cycle.end) continue;
      const amt = Number(tx.amount) || 0;
      monthlySpent += amt;
      if (ms >= cycle.todayStart && ms <= cycle.todayEnd) spentToday += amt;
    }

    const daysLeftIncludingToday = Math.max(1, Math.round((cycle.end - cycle.todayStart) / DAY_MS));
    const expenseBeforeToday = monthlySpent - spentToday;
    const dailyBudget = monthlyBudget > 0 ? Math.max(0, (monthlyBudget - expenseBeforeToday) / daysLeftIncludingToday) : 0;
    const dailyRemaining = monthlyBudget > 0 ? dailyBudget - spentToday : 0;

    return reply({
      balance: balance.toFixed(2),
      dailyBudget: dailyBudget.toFixed(2),
      dailyRemaining: dailyRemaining.toFixed(2),
      spentToday: spentToday.toFixed(2),
      monthlyBudget: monthlyBudget.toFixed(2),
      monthlySpent: monthlySpent.toFixed(2),
      updated: Timestamp.now().toMillis(),
    });
  } catch (error) {
    const code = String((error as { code?: unknown })?.code ?? "unknown");
    if (stage === "auth" && [
      "auth/argument-error", "auth/id-token-expired", "auth/id-token-revoked",
      "auth/invalid-id-token", "auth/user-disabled", "auth/user-not-found",
    ].includes(code)) return reply({ error: "login_required" }, 401);

    // Log only the failed operation and SDK code, never credentials or raw error messages.
    console.error("[widget]", stage, /^(?:[a-z]+\/[a-z-]+|\d+)$/.test(code) ? code : "unknown");
    return reply({ error: "widget_" + stage }, 503);
  }
}
