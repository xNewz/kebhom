import { dailyLimit, spending } from "@/lib/money";
import { getCurrentCycleRange, dateKey } from "@/lib/cycle";
import { getBangkokDateParts, parseBangkokDate } from "@/lib/bangkokDate";
import { createHash, randomBytes } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import { AggregateField, Timestamp } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebaseAdmin";

// Same single-owner boundary as firestore.rules. Admin SDK bypasses rules.
import { OWNER_UID as owner } from "@/lib/owner";
const secret = () => randomBytes(32).toString("hex");
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const reply = (body: object, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

const DAY_MS = 86400000;

function currentCycle(now: number, payday: number) {
  const { year, month, day } = getBangkokDateParts(now);
  const range = getCurrentCycleRange(year, month, day, payday);
  const start = parseBangkokDate(dateKey(range.start)).getTime();
  const end = parseBangkokDate(dateKey(range.end)).getTime() + DAY_MS - 1;
  const todayStart = parseBangkokDate(
    dateKey(new Date(year, month, day)),
  ).getTime();
  return { start, end, todayStart, todayEnd: todayStart + DAY_MS - 1 };
}

export async function POST(request: Request) {
  const action = new URL(request.url).searchParams.get("action");
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (\S+)$/)?.[1];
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
      await state.set(
        { code: digest(code), until: Date.now() + 300000 },
        { merge: true },
      );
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
      const ok = await db.runTransaction(async (tx) => {
        const data = (await tx.get(state)).data();
        if (!data || data.code !== digest(token) || data.until <= Date.now())
          return false;
        const now = Date.now();
        const keys = Object.fromEntries(
          Object.entries(data.keys ?? {}).filter(
            ([, expiry]) => Number(expiry) > now,
          ),
        );
        tx.set(state, {
          keys: { ...keys, [digest(key)]: now + 30 * 86400000 },
        });
        return true;
      });
      return ok ? reply({ key }) : reply({}, 401);
    }
    if (action !== "balance") return reply({}, 400);
    const access = (await state.get()).data();
    if (!(access?.keys?.[digest(token)] > Date.now())) return reply({}, 401);

    const accounts = db.collection("accounts").where("userId", "==", owner);
    const items = db.collection("transactions").where("userId", "==", owner);
    const sum = (type: string) =>
      items
        .where("type", "==", type)
        .aggregate({ total: AggregateField.sum("amount") })
        .get();
    const settings = (await db.collection("settings").doc(owner).get()).data();
    const monthlyBudget = Number(settings?.monthlyBudget) || 0;
    const cycle = currentCycle(Date.now(), Number(settings?.paydayDate) || 1);
    // Legacy UTC ISO strings and local datetime inputs coexist. Include boundary
    // dates on either side, then filter exact instants in Bangkok below.
    const lower = new Date(cycle.start - DAY_MS).toISOString().slice(0, 10);
    const upper = new Date(cycle.end + 2 * DAY_MS).toISOString().slice(0, 10);
    const [initial, income, expense, txSnap] = await Promise.all([
      accounts.aggregate({ total: AggregateField.sum("initialBalance") }).get(),
      sum("income"),
      sum("expense"),
      items
        .where("date", ">=", lower)
        .where("date", "<", upper)
        // Match the existing userId/date/createdAt composite index.
        .orderBy("date", "desc")
        .orderBy("createdAt", "desc")
        .select("amount", "type", "category", "date", "isForgiven")
        .get(),
    ]);
    const balance =
      initial.data().total + income.data().total - expense.data().total;

    let monthlySpent = 0;
    let spentToday = 0;
    for (const doc of txSnap.docs) {
      const tx = doc.data() as {
        amount?: number;
        type?: string;
        category?: string;
        date?: string;
        isForgiven?: boolean;
      };
      const amt = spending({
        ...tx,
        type: tx.type ?? "",
        amount: Number(tx.amount) || 0,
      });
      if (!amt) continue;
      const ms = tx.date ? parseBangkokDate(tx.date).getTime() : NaN;
      if (!Number.isFinite(ms) || ms < cycle.start || ms > cycle.end) continue;
      monthlySpent += amt;
      if (ms >= cycle.todayStart && ms <= cycle.todayEnd) spentToday += amt;
    }

    const daysLeftIncludingToday = Math.max(
      1,
      Math.round((cycle.end - cycle.todayStart) / DAY_MS),
    );
    const { limit: dailyBudget, remaining: dailyRemaining } = dailyLimit(
      monthlyBudget,
      monthlySpent,
      spentToday,
      daysLeftIncludingToday,
    );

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
    if (
      stage === "auth" &&
      [
        "auth/argument-error",
        "auth/id-token-expired",
        "auth/id-token-revoked",
        "auth/invalid-id-token",
        "auth/user-disabled",
        "auth/user-not-found",
      ].includes(code)
    )
      return reply({ error: "login_required" }, 401);

    // Log only the failed operation and SDK code, never credentials or raw error messages.
    console.error(
      "[widget]",
      stage,
      /^(?:[a-z]+\/[a-z-]+|\d+)$/.test(code) ? code : "unknown",
    );
    return reply({ error: "widget_" + stage }, 503);
  }
}
