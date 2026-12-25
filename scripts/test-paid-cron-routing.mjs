// Run from the project root with node scripts/test-paid-cron-routing.mjs.
// Exercise the real middleware, route, auth and payment worker without network or database access.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const { NextRequest } = require("next/server");
const path = "/api/cron/paid-conversions";
const hashHost = "https://hathor-booking-system-example1-hathor1.vercel.app";
const canonical = "https://www.hathorcruise.com";
const cron = JSON.parse(readFileSync("vercel.json", "utf8")).crons.find(c => c.path === path);
assert.ok(cron, "Payment endpoint must match the configured schedule");

Object.assign(process.env, {
  NEXT_PUBLIC_CUSTOM_DOMAIN_LIVE: "true",
  VERCEL_ENV: "production",
  PAID_TRACKING_ENABLED: "true",
  GA_MEASUREMENT_PROTOCOL_API_SECRET: randomUUID(),
  CRON_SECRET: randomUUID(),
});
let networkCalls = 0;
globalThis.fetch = async () => {
  networkCalls++;
  throw new Error("Unexpected network access in the routing test");
};
await build({
  stdin: {
    contents: [
      'export { middleware } from "./middleware"',
      'export { GET } from "./app/api/cron/paid-conversions/route"',
    ].join("\n"),
    resolveDir: process.cwd(),
  },
  bundle: true, platform: "node", packages: "external", format: "cjs",
  outfile: ".next/paid-cron-routing-test.cjs",
  plugins: [{
    name: "empty-payment-queue",
    setup(ctx) {
      ctx.onResolve({ filter: /^@\/lib\/booking-database$/ }, args => ({ path: args.path, namespace: "fixture" }));
      ctx.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
        contents: "export const bookingQuery = async () => { globalThis.testQueueReads++; return []; }",
      }));
    },
  }],
});
globalThis.testQueueReads = 0;
const { middleware, GET } = require("../.next/paid-cron-routing-test.cjs");
const headers = { authorization: `Bearer ${process.env.CRON_SECRET}` };
const request = new NextRequest(hashHost + cron.path, { headers });
const next = await middleware(request);
assert.equal(next.headers.get("location"), null, "A scheduled request stops at any redirect");
assert.equal(next.headers.get("x-middleware-next"), "1");
for (const opts of [{}, { headers: { authorization: "Bearer invalid" } }]) {
  const unauthorised = new NextRequest(hashHost + path, opts);
  assert.equal((await middleware(unauthorised)).headers.get("x-middleware-next"), "1");
  assert.equal((await GET(unauthorised)).status, 401);
}
assert.equal(globalThis.testQueueReads, 0);
const result = await GET(request);
assert.equal(result.status, 200);
assert.deepEqual(await result.json(), { attempted: 0, failed: 0 });
assert.equal(globalThis.testQueueReads, 1);
assert.equal(networkCalls, 0);

for (const [other, method] of [
  ["/booking?duration=3-nights-aswan-luxor", "GET"],
  ["/api/cron/analytics-digest", "GET"],
  [path + "-other", "GET"],
  [path, "POST"],
]) {
  const response = await middleware(new NextRequest(hashHost + other, { method }));
  assert.equal(response.status, 308);
  assert.equal(response.headers.get("location"), canonical + other);
}
assert.equal((await middleware(new NextRequest(canonical + path))).headers.get("x-middleware-next"), "1");
process.env.VERCEL_ENV = "preview";
assert.equal((await middleware(request)).status, 308);
console.log("Passed scheduled payment routing, authorization, empty queue, canonical redirects and preview isolation.");
