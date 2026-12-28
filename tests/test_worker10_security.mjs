// Local protocol regressions. No Access account, hosted D1 or provider entitlement.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { authenticate, handle } from "../cloudflare/worker.mjs";
import { privateTranscript } from "../cloudflare/fmp-transcript.mjs";

const origin = "https://research.example";
const env = {
  ACCESS_TEAM_DOMAIN: "review.cloudflareaccess.com",
  ACCESS_AUD: "review",
  PRIVATE_RESEARCH_EMAIL: "owner@example.org",
};
const pair = await crypto.subtle.generateKey({
  name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, hash: "SHA-256",
  publicExponent: new Uint8Array([1, 0, 1]),
}, true, ["sign", "verify"]);
const key = await crypto.subtle.exportKey("jwk", pair.publicKey);
const encode = object => Buffer.from(JSON.stringify(object)).toString("base64url");

async function request(claims = {}, options = {}, path = "records", kid = "local") {
  const now = Math.floor(Date.now() / 1000);
  const jwt = encode({ alg: "RS256", kid }) + "." + encode({
    iss: "https://review.cloudflareaccess.com", aud: "review", sub: "first",
    email: "owner@example.org", iat: now, exp: now + 300, ...claims,
  });
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, Buffer.from(jwt));
  return new Request(origin + "/api/" + path, { ...options, headers: {
    "Cf-Access-Jwt-Assertion": jwt + "." + Buffer.from(sig).toString("base64url"),
    Origin: origin, ...options.headers,
  } });
}
const certs = kid => Response.json({ keys: [{ ...key, kid }] });
// Warm only the test key through the actual verification path.
await authenticate(await request(), env, async () => certs("local"));

test("the Access certificate fetch refuses redirects before reading a key", async () => {
  const req = await request({}, {}, "session", "new");
  await authenticate(req, env, async (url, init) => {
    assert.equal(url, "https://review.cloudflareaccess.com/cdn-cgi/access/certs");
    assert.equal(init.redirect, "error");
    return certs("new");
  });
});

test("owner session rejects ill-typed times and impossible validity intervals", async () => {
  const now = Math.floor(Date.now() / 1000);
  for (const claims of [{ nbf: "later" }, { nbf: null }, { iat: now + 30, exp: now + 20 },
    { nbf: now + 30, exp: now + 20 }, { sub: "   " }]) {
    assert.equal((await handle(await request(claims, {}, "session"), env)).status, 401);
  }
});

test("the owner, second user and anonymous session have distinct outcomes", async () => {
  assert.equal((await handle(await request({}, {}, "session"), env)).status, 200);
  for (const req of [new Request(origin + "/api/records"),
    await request({ email: "second@example.org" }), await request({ exp: 1 })]) {
    const response = await handle(req, env);
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});

test("cross-site private reads and non-JSON write types stop before storage", async () => {
  const read = await request({}, { headers: { "Sec-Fetch-Site": "cross-site" } });
  assert.equal((await handle(read, env)).status, 403);
  const write = type => request({}, { method: "PUT", body: "{}",
    headers: { "Content-Type": type } }, "records/yelsky.note.a");
  assert.equal((await handle(await write("application/jsonp"), env)).status, 415);
  assert.equal((await handle(await write("application/json; charset=utf-8"), env)).status, 503);
});

test("a failed record list returns a generic, non-cacheable response", async () => {
  const response = await handle(await request(), {
    ...env, RESEARCH_DB: { prepare() { throw Error("private detail"); } },
  });
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.doesNotMatch(await response.text(), /private detail/);
});

test("transcript requests refuse redirects and never send a key to the browser", async () => {
  const req = await request({}, {}, "fmp/transcript?symbol=AAPL&year=2025&quarter=1");
  let sent;
  const response = await privateTranscript(req, {
    FMP_API_KEY: "offline-only",
    RESEARCH_DB: { prepare: () => ({ bind: () => ({ first: () => null }) }) },
  }, "local", async (url, init) => {
    sent = { origin: new URL(url).origin, redirect: init.redirect };
    return new Response("", { status: 302 });
  });
  assert.deepEqual(sent, { origin: "https://financialmodelingprep.com", redirect: "error" });
  assert.equal(response.status, 502);
  assert.doesNotMatch(await response.text(), /offline-only/);
});

function downloadContext(failKey) {
  const entries = new Map([["yelsky.note.a", "old"], ["yelsky.sync.revisions", '{"yelsky.note.a":1}']]);
  const context = vm.createContext({ localStorage: {
    getItem: key => entries.get(key) ?? null,
    setItem(key, value) {
      if (key === failKey) throw Error("Quota exceeded");
      entries.set(key, value);
    },
    removeItem: key => entries.delete(key),
  } });
  vm.runInContext(readFileSync("research/private_sync.js", "utf8"), context);
  return { entries, apply: context.applyPrivateRecords };
}
const rows = [{ key: "yelsky.note.a", value: "new", revision: 2 },
  { key: "yelsky.note.b", value: "second", revision: 1 }];

test("a failed download restores both notes and the revision map", () => {
  for (const failKey of ["yelsky.note.b", "yelsky.sync.revisions"]) {
    const { entries, apply } = downloadContext(failKey);
    const before = new Map(entries);
    assert.throws(() => apply(rows), /Quota/);
    assert.deepEqual(entries, before);
  }
});

test("a download rejects duplicate, reserved and malformed rows before mutation", () => {
  const { entries, apply } = downloadContext();
  const before = new Map(entries);
  for (const extra of [rows[0], { ...rows[1], key: "yelsky.sync.revisions" },
    { ...rows[1], revision: 0 }, { ...rows[1], value: null }]) {
    assert.throws(() => apply([rows[0], extra]), /Invalid private/);
    assert.deepEqual(entries, before);
  }
  assert.equal(apply(rows), 2);
  assert.equal(entries.get("yelsky.note.a"), "new");
  assert.equal(entries.get("yelsky.note.b"), "second");
  assert.deepEqual(JSON.parse(entries.get("yelsky.sync.revisions")),
    { "yelsky.note.a": 2, "yelsky.note.b": 1 });
});

test("Download private research leaves browser state intact on quota failure", async () => {
  const values = new Map([["yelsky.note.a", "local"]]);
  const buttons = new Map();
  const context = vm.createContext({
    action(name, handler) { buttons.set(name, handler); return {}; },
    interfaceNode() { return { append() {} }; },
    $() { return { append() {} }; },
    confirm: () => true,
    fetch: async () => Response.json({ records: rows, next: null }),
    localStorage: {
      getItem: key => values.get(key) ?? null,
      setItem(key, value) {
        if (key === "yelsky.note.b") throw Error("Quota exceeded");
        values.set(key, value);
      },
      removeItem: key => values.delete(key),
    },
  });
  vm.runInContext(readFileSync("research/private_sync.js", "utf8"), context);
  context.initPrivateSync();
  await buttons.get("Download private research")();
  assert.deepEqual([...values], [["yelsky.note.a", "local"]]);
  assert.equal(buttons.has("Reload saved research"), false);
});

test("certificate response limit stops the stream before the next chunks", async () => {
  let cancelled = false;
  const body = new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(100001)); },
    pull(controller) { controller.enqueue(new Uint8Array(1)); controller.close(); },
    cancel() { cancelled = true; },
  }, { highWaterMark: 0 });
  const req = await request({}, {}, "session", "large");
  await assert.rejects(authenticate(req, env, async () => new Response(body)));
  assert.equal(cancelled, true);
});
