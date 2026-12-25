import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { getDeployBootScript } from "../lib/deploy-boot";

const current = "abc123456789";
const fresh = {
  type: "navigate", responseStatus: 200, transferSize: 300, workerStart: 0,
  serverTiming: [{ name: "hathor-deploy", description: current }],
};

async function check(navigation: unknown, liveId = current, alreadyReloaded = false) {
  const requests: string[] = [];
  const redirects: string[] = [];
  const storage = new Map<string, string>();
  if (alreadyReloaded) storage.set("hathor-reload-guard-" + liveId, "1");
  runInNewContext(getDeployBootScript(current), {
    URL, navigator: {},
    location: { href: "https://example.test/contact?lang=de", replace: (url: string) => redirects.push(url) },
    performance: { getEntriesByType: () => [navigation] },
    sessionStorage: { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) },
    fetch: async (url: string) => {
      requests.push(url);
      return { json: async () => ({ id: liveId }) };
    },
  });
  await new Promise<void>(resolve => setImmediate(resolve));
  return { requests, redirects };
}

async function main() {
  assert.deepEqual(await check(fresh), { requests: [], redirects: [] });
  for (const navigation of [
    undefined, {}, { ...fresh, serverTiming: [] }, { ...fresh, transferSize: 0 },
    { ...fresh, type: "reload" }, { ...fresh, type: "back_forward" },
    { ...fresh, workerStart: 2 }, { ...fresh, responseStatus: 304 },
    { ...fresh, serverTiming: [{ name: "other", description: current }] },
  ]) {
    const result = await check(navigation);
    assert.equal(result.requests.length, 1);
    assert.match(result.requests[0], /^\/api\/deploy-id\?t=/);
    assert.deepEqual(result.redirects, []);
  }
  const changed = { ...fresh, serverTiming: [{ name: "hathor-deploy", description: "next" }] };
  assert.deepEqual((await check(changed, "next")).redirects, ["https://example.test/contact?lang=de&_d=next"]);
  assert.deepEqual((await check(changed, "next", true)).redirects, []);
  console.log("Deployment marker, fallback checks and reload protection passed.");
}

void main();
