// Isolated demo database only. Start the Firestore emulator with firestore.rules first.
import { createRequire } from "node:module";
import { initializeApp as adminInit, deleteApp } from "firebase-admin/app";
import { getFirestore as adminDb } from "firebase-admin/firestore";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";
import ts from "typescript";
import { initializeApp } from "firebase/app";
import * as fs from "firebase/firestore";
import * as cycle from "../src/lib/cycle.ts";
import * as money from "../src/lib/money.ts";

const owner = readFileSync("firestore.rules", "utf8").match(
  /request.auth.uid == '([^']+)'/,
)[1];
const source = readFileSync("src/lib/recurring.ts", "utf8");
const api = {};
compileFunction(
  ts.transpile(source, {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  }),
  ["require", "exports"],
)(
  (id) =>
    ({ "firebase/firestore": fs, "./cycle": cycle, "./money": money })[id],
  api,
);
const clients = [owner, owner, "other"].map((uid, i) => {
  const db = fs.getFirestore(
    initializeApp({ projectId: "demo-kebhom" }, "demo-" + i),
  );
  fs.connectFirestoreEmulator(db, "127.0.0.1", 18287, {
    mockUserToken: { sub: uid },
  });
  return db;
});
const [a, b, other] = clients;
fs.setLogLevel("silent");
try {
  const id = crypto.randomUUID();
  const item = fs.doc(a, "transactions", id);
  const data = {
    userId: owner,
    type: "expense",
    date: "2024-01-31",
    amount: 10,
    createdAt: 1,
  };
  const deny = (promise) =>
    assert.rejects(promise, { code: "permission-denied" });
  for (const amount of [0, -1, Infinity, "20", NaN])
    await deny(fs.setDoc(item, { ...data, amount }));
  for (const debtInterest of [-1, 11, "5"])
    await deny(fs.setDoc(item, { ...data, debtId: "demo", debtInterest }));
  await fs.setDoc(item, { ...data, debtId: "demo", debtInterest: 1.25 });
  await fs.setDoc(item, data);
  await deny(fs.updateDoc(item, { amount: 0 }));
  await deny(fs.updateDoc(item, { userId: "other" }));
  await deny(fs.updateDoc(item, { createdAt: 99 }));
  await deny(fs.getDoc(fs.doc(other, "transactions", id)));
  await fs.updateDoc(item, { amount: 1.01 });
  const sub = fs.doc(a, "subscriptions", id);
  await fs.setDoc(sub, {
    userId: owner,
    accountId: "demo",
    category: "อาหาร",
    amount: 10,
    cycle: "monthly",
    name: "test",
    isActive: true,
    nextBillingDate: "2024-01-31",
  });
  await fs.setDoc(fs.doc(a, "accounts", "demo"), {
    userId: owner,
    name: "demo",
    initialBalance: 100,
  });
  const payment = {
    accountId: "demo",
    date: "2024-03-20",
    amount: "12.50",
    note: "water",
  };
  await deny(
    fs.setDoc(fs.doc(a, "transactions", "old-" + id), {
      ...data,
      subscriptionId: id,
    }),
  );
  await assert.rejects(
    api.payBill(a, owner, id, "2024-01-31", { ...payment, amount: "0" }),
  );
  const results = await Promise.all(
    [a, b].map((db) => api.payBill(db, owner, id, "2024-01-31", payment)),
  );
  assert.equal(results.filter(Boolean).length, 1);
  const updated = (await fs.getDocFromServer(sub)).data();
  assert.equal(updated.nextBillingDate, "2024-02-29");
  assert.equal(updated.amount, 10);
  const charges = await fs.getDocs(
    fs.query(fs.collection(a, "transactions"), fs.where("userId", "==", owner)),
  );
  const recorded = charges.docs
    .map((d) => d.data())
    .filter((t) => t.subscriptionId === id);
  assert.equal(recorded.length, 1);
  assert.equal(recorded[0].amount, 12.5);
  assert.equal(recorded[0].date, "2024-03-20T00:00");
  assert.equal(recorded[0].subscriptionDueDate, "2024-01-31");
  assert.equal(await api.payBill(b, owner, id, "2024-01-31", payment), false);
  assert.equal(await api.payBill(b, owner, id, "2024-02-29", payment), true);
  assert.equal(
    (await fs.getDocFromServer(sub)).data().nextBillingDate,
    "2024-03-31",
  );
  await fs.updateDoc(sub, { isActive: false });
  assert.equal(await api.payBill(a, owner, id, "2024-03-31", payment), false);
  await fs.disableNetwork(a);
  const offlineRef = fs.doc(a, "transactions", "slip_" + id);
  const pending = fs.setDoc(offlineRef, data);
  assert.equal(
    (await fs.getDocFromCache(offlineRef)).metadata.hasPendingWrites,
    true,
  );
  await fs.enableNetwork(a);
  await pending;
  assert.equal((await fs.getDocFromServer(offlineRef)).data().amount, 10);
  await deny(
    fs.setDoc(fs.doc(b, "transactions", offlineRef.id), {
      ...data,
      createdAt: 2,
    }),
  );

  // Execute the restore handler with the real Admin SDK against this isolated emulator.
  process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:18287";
  const app = adminInit({ projectId: "demo-kebhom" }, "demo-restore");
  const admin = adminDb(app);
  try {
    const require = createRequire(import.meta.url);
    const restore = {};
    const modules = {
      "@/lib/firebaseAdmin": { getAdminDb: () => admin },
      "firebase-admin/auth": {
        getAuth: () => ({ verifyIdToken: async () => ({ uid: owner }) }),
      },
    };
    compileFunction(
      ts.transpile(readFileSync("src/app/api/restore/route.ts", "utf8"), {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      }),
      ["require", "exports"],
    )(
      (name) => modules[name] ?? require("../src/" + name.slice(2) + ".ts"),
      restore,
    );
    const backup = {
      version: 1,
      owner,
      exportedAt: new Date().toISOString(),
      settings: null,
      accounts: [],
      debts: [],
      goals: [],
      transactions: [
        { ...data, id, category: "อาหาร", amount: 50 },
        { ...data, id: "restored_" + id, category: "อาหาร" },
      ],
      subscriptions: [
        {
          id: "restored_" + id,
          name: "test",
          color: "green",
          createdAt: 1,
          accountId: "a",
          amount: 10,
          cycle: "monthly",
          nextBillingDate: "2024-01-31",
          isActive: true,
          category: "test",
          userId: owner,
        },
      ],
    };
    const invoke = () =>
      restore.POST(
        new Request("https://example.test/api/restore", {
          method: "POST",
          headers: { Authorization: "Bearer example" },
          body: JSON.stringify(backup),
        }),
      );
    assert.equal((await (await invoke()).json()).restored, 2);
    assert.equal((await (await invoke()).json()).restored, 0);
    assert.equal((await fs.getDocFromServer(item)).data().amount, 1.01);
    assert.equal(
      (
        await fs.getDocFromServer(fs.doc(a, "subscriptions", "restored_" + id))
      ).data().isActive,
      false,
    );
  } finally {
    await deleteApp(app);
  }
  console.log(
    "PASS offline queue, duplicate receipt, restore and restore replay",
  );
  console.log(
    "PASS permissions, amounts, immutable identifiers, concurrent recurring transactions and retries",
  );
} finally {
  await Promise.all(clients.map((db) => fs.terminate(db)));
}
