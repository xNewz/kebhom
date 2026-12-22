import test from "node:test";
import assert from "node:assert/strict";
import { compileFunction } from "node:vm";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import { reserveModule } from "./reserve-helper.mjs";
const require = createRequire(import.meta.url);

test("LINE warnings dry run shows a due installment and shortage, respecting notification preferences", async () => {
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const smartAlerts = { notifyUpcomingBills: true };
  const settings = { lineAlert: { enabled: true, smartAlerts } };
  const data = {
    accounts: [{ initialBalance: 1500 }],
    transactions: [],
    subscriptions: [],
    debts: [{ name: "Demo", installments: [{ date: today, amount: 2094.22 }] }],
  };
  const db = {
    collection(name) {
      return {
        doc: () => ({ get: () => ({ exists: true, data: () => settings }) }),
        where() {
          return this;
        },
        get: () => ({
          docs: data[name].map((d) => ({ id: name, data: () => d })),
        }),
      };
    },
  };
  const modules = {
    "@/lib/reserve": reserveModule,
    "@/lib/firebaseAdmin": { getAdminDb: () => db },
    "@/lib/secretCrypto": { decryptSecret: () => "" },
    "@/types": {},
    "@/lib/lineMessaging": {
      ...require("../src/lib/lineMessaging.ts"),
      pushLineMessages: () => assert.fail("unexpected push"),
    },
  };
  const route = {};
  const source = readFileSync(
    new URL("../src/app/api/alerts/line/route.ts", import.meta.url),
    "utf8",
  );
  compileFunction(
    ts.transpile(source, {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    }),
    ["require", "exports", "process"],
  )(
    (name) =>
      modules[name] ??
      require(name.startsWith("@/") ? "../src/" + name.slice(2) + ".ts" : name),
    route,
    { env: { API_SECRET_KEY: "demo" } },
  );
  const request = async () =>
    (
      await route.POST(
        new Request(
          "https://example.test/?userId=demo&dryRun=1&chart=0&mode=warnings",
          { headers: { "x-api-key": "demo" } },
        ),
      )
    ).json();
  const result = await request();
  assert.equal(result.sent, false);
  assert.equal(result.alertsCount, 2);
  assert.match(JSON.stringify(result.flexMessage), /594\.22/);
  assert.match(JSON.stringify(result.flexMessage), /2,094\.22/);
  smartAlerts.notifyUpcomingBills = false;
  assert.equal((await request()).alertsCount, 0);
});
