import { reserveModule } from "./reserve-helper.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { compileFunction } from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const owner = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8")
  .match(/request.auth.uid == '([^']+)'/)[1];

function fixture(overrides = {}, { debts=[], subscriptions=[], payments=[], settings = { monthlyBudget: 3000, paydayDate: 1 }, txDocs = [] } = {}) {
  let record;
  const state = {
    get: () => ({ data: () => record }),
    set: data => { record = { ...record, ...data }; },
    delete: () => { record = undefined; },
  };
  const query = (label, filters = []) => ({
    where(field, op, value) {
      if (field === "debtId") {
        assert.equal(op,"in");
        return { select:()=>({ get:()=>({docs:payments.filter(t=>value.includes(t.debtId)).map(t=>({data:()=>t}))}) }) };
      }
      if (field === "date") {
        assert.ok([">=", "<"].includes(op));
        assert.match(value, /^\d{4}-\d{2}-\d{2}$/);
        return query(label, [...filters, op]);
      }
      assert.equal(op, "==");
      if (field === "userId") assert.equal(value, owner);
      return query(field === "type" ? value : label);
    },
    get:()=>({docs:(label==="debts"?debts:subscriptions).map(d=>({id:d.id,data:()=>d}))}),
    orderBy(field, direction) {
      assert.equal(direction, "desc");
      return query(label, [...filters, field]);
    },
    select() {
      assert.deepEqual(filters, [">=", "<", "date", "createdAt"]);
      return { get: () => ({ docs: txDocs.map(d => ({ data: () => d })) }) };
    },
    aggregate: () => ({ get: () => ({ data: () => ({
      total: { accounts: 10, income: 20, expense: 4.75 }[label],
    }) }) }),
  });
  const db = {
    collection: name => {
      if (name === "widgetAccess") return { doc: () => state };
      if (name === "settings") return { doc: () => ({ get: () => ({ data: () => settings }) }) };
      return query(name);
    },
    runTransaction: fn => fn({
      get: () => state.get(),
      set: (_, data) => { record = data; },
    }),
  };
  const modules = {
    "@/lib/reserve": reserveModule,
    "@/lib/firebaseAdmin": { getAdminDb: () => db },
    "firebase-admin/auth": { getAuth: () => ({
      verifyIdToken: async token => ({ uid: token === "owner" ? owner : "other" }),
      createCustomToken: async uid => `custom_${uid}`,
    }) },
    ...overrides,
  };
  // Run the actual route with an in-memory Admin SDK boundary, without real credentials.
  const source = readFileSync(new URL("../src/app/api/widget/route.ts", import.meta.url), "utf8");
  const exports = {};
  compileFunction(ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }),
    ["require", "exports"])(name => modules[name] ?? (name.startsWith("@/lib/") ? require("../src/" + name.slice(2) + ".ts") : require(name)), exports);
  const call = (action, token) => exports.POST(new Request("https://example.test/api/widget?action=" + action, {
    method: "POST", headers: { Authorization: "Bearer " + token },
  }));
  return { call, state };
}

test("owner-only pairing, single use, two devices, read-only balance and revocation", async () => {
  const { call } = fixture();
  assert.equal((await call("issue", "other")).status, 403);
  const keys = [];
  for (let i = 0; i < 2; i++) {
    const { code } = await (await call("issue", "owner")).json();
    const { key } = await (await call("pair", code)).json();
    assert.equal((await call("pair", code)).status, 401);
    assert.equal((await call("issue", key)).status, 403);
    keys.push(key);
  }
  for (const key of keys) {
    const result = await call("balance", key);
    assert.equal(result.headers.get("cache-control"), "private, no-store");
    assert.equal((await result.json()).balance, "25.25");
  }
  await call("revoke", "owner");
  for (const key of keys) assert.equal((await call("balance", key)).status, 401);
});

test("expired pairing code and session are denied", async () => {
  const { call, state } = fixture();
  const issue = async () => (await (await call("issue", "owner")).json()).code;
  const code = await issue();
  state.set({ until: 1 });
  assert.equal((await call("pair", code)).status, 401);
  const { key } = await (await call("pair", await issue())).json();
  const keys = state.get().data().keys;
  keys[Object.keys(keys)[0]] = 1;
  assert.equal((await call("balance", key)).status, 401);
});

test("initialization failures return a safe diagnostic instead of an uncaught 500", async () => {
  const { call } = fixture({
    "@/lib/firebaseAdmin": { getAdminDb() { throw new Error("private credential details"); } },
  });
  const response = await call("issue", "owner");
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "widget_init" });
});

test("expired login and unavailable auth service have distinct responses", async () => {
  for (const [code, expected] of [["auth/id-token-expired", 401], ["auth/insufficient-permission", 503]]) {
    const { call } = fixture({
      "firebase-admin/auth": { getAuth: () => ({ verifyIdToken: async () => { throw { code }; } }) },
    });
    assert.equal((await call("issue", "owner")).status, expected);
  }
});

test("balance endpoint computes today's daily budget and excludes unforgiven lending", async () => {
  const nowIso = new Date().toISOString();
  const { call } = fixture({}, {
    settings: { monthlyBudget: 3100, paydayDate: 1 },
    txDocs: [
      { type: "expense", category: "อาหาร", amount: 120, date: nowIso },
      { type: "expense", category: "ให้ยืม", amount: 500, date: nowIso, isForgiven: false },
      { type: "expense", category: "ให้ยืม", amount: 80, date: nowIso, isForgiven: true },
      { type: "income", category: "เงินเดือน", amount: 10000, date: nowIso },
    ],
  });
  const { code } = await (await call("issue", "owner")).json();
  const { key } = await (await call("pair", code)).json();
  const body = await (await call("balance", key)).json();
  assert.equal(body.spentToday, "200.00");
  assert.equal(body.monthlyBudget, "3100.00");
  assert.equal(body.monthlySpent, "200.00");
  assert.ok(Number(body.dailyBudget) > 0);
  assert.equal(
    Number(body.dailyRemaining).toFixed(2),
    (Number(body.dailyBudget) - 200).toFixed(2),
  );
});

test("widget reserves only unpaid installments plus pending bills without altering account balance",async()=>{
  const {call}=fixture({},{
    debts:[{id:"d",installments:[{date:"2024-01-05",amount:12.25}]}],
    payments:[{type:"expense",amount:2,debtId:"d"}],
    subscriptions:[{isActive:true,nextBillingDate:new Date(Date.now()+7*3600000).toISOString().slice(0,10),amount:3,cycle:"yearly"}],
  });
  const {code}=await (await call("issue","owner")).json();
  const {key}=await (await call("pair",code)).json();
  const body=await (await call("balance",key)).json();
  assert.equal(body.balance,"25.25");
  assert.equal(body.debtReserve,"10.25");
  assert.equal(body.billReserve,"3.00");
});
