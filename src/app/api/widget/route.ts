import { createHash, randomBytes } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import { AggregateField, Timestamp } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebaseAdmin";

// Same single-owner boundary as firestore.rules. Admin SDK bypasses rules.
const owner = "aWBhtKFUOiMG2hnm4AgFhkA1BWI3";
const secret = () => randomBytes(32).toString("hex");
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const reply = (body: object, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: Request) {
  const action = new URL(request.url).searchParams.get("action");
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return reply({}, 401);
  let stage = "init";
  try {
    const db = getAdminDb();
    const state = db.collection("widgetAccess").doc(owner);
    stage = "firestore";
    if (action === "issue" || action === "revoke") {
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
    const [initial, income, expense] = await Promise.all([
      accounts.aggregate({ total: AggregateField.sum("initialBalance") }).get(),
      sum("income"), sum("expense"),
    ]);
    const balance = initial.data().total + income.data().total - expense.data().total;
    return reply({ balance: balance.toFixed(2), updated: Timestamp.now().toMillis() });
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
