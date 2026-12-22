// Run after next build. Match the Vercel runtime where jwks-rsa cannot require ESM.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

assert.ok(
  !process.features.require_module,
  "Run with node --no-experimental-require-module tests/widget-build.mjs",
);
const require = createRequire(import.meta.url);
const { routeModule } =
  await require("../.next/server/app/api/widget/route.js");
const { POST } = await routeModule.userland;
const issue = (headers) =>
  POST(
    new Request("https://example.test/api/widget?action=issue", {
      method: "POST",
      headers,
    }),
  );

assert.equal((await issue({})).status, 401);
// Use a dummy project and malformed token. No live credentials or Firestore writes.
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "demo-widget";
delete process.env.FIREBASE_PRIVATE_KEY;
delete process.env.FIREBASE_CLIENT_EMAIL;
const result = await issue({ Authorization: "Bearer invalid-local-test" });
assert.equal(result.status, 401);
assert.deepEqual(await result.json(), { error: "login_required" });
console.log(
  "Widget production bundle loaded and rejected missing and malformed credentials.",
);

for (const name of ["chart", "summary"]) {
  const report = await require(
    "../.next/server/app/api/" + name + "/[userId]/route.js",
  );
  const { GET } = await report.routeModule.userland;
  const params = Promise.resolve({ userId: "demo" });
  delete process.env.API_SECRET_KEY;
  assert.equal(
    (await GET(new Request("https://example.test/"), { params })).status,
    503,
  );
  process.env.API_SECRET_KEY = "test-only";
  assert.equal(
    (await GET(new Request("https://example.test/"), { params })).status,
    401,
  );
  assert.equal(
    (
      await GET(
        new Request("https://example.test/", {
          headers: { Authorization: "Bearer test-only" },
        }),
        { params },
      )
    ).status,
    403,
  );
}
console.log(
  "Report routes denied missing config, absent credentials and non-owner data.",
);
