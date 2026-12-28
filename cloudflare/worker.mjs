import { draftResearch } from "./ai-research.mjs";
import { draftMarketAnswer } from "./market-questions.mjs";
import { privateTranscript } from "./fmp-transcript.mjs";
import { mapOpenFigi } from "./openfigi-mapping.mjs";
// Public research assets; authenticated, owner-scoped private record API.
const keyCache = new Map();
const reply = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
const decode = (value) =>
  Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
    c.charCodeAt(0),
  );
export async function authenticate(request, env, fetcher = fetch) {
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD || !env.PRIVATE_RESEARCH_EMAIL)
    throw Error("unconfigured");
  if (!/^[a-zA-Z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM_DOMAIN))
    throw Error("unconfigured");
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) throw Error("unauthorized");
  const parts = token.split(".");
  if (parts.length !== 3 || token.length > 16000) throw Error("unauthorized");
  const header = JSON.parse(new TextDecoder().decode(decode(parts[0]))),
    claims = JSON.parse(new TextDecoder().decode(decode(parts[1]))),
    issuer = "https://" + env.ACCESS_TEAM_DOMAIN;
  const now = Date.now() / 1000;
  if (
    header.alg !== "RS256" ||
    typeof header.kid !== "string" ||
    claims.iss !== issuer ||
    !(Array.isArray(claims.aud) ? claims.aud : [claims.aud]).includes(
      env.ACCESS_AUD,
    ) ||
    !Number.isFinite(claims.exp) ||
    claims.exp <= now ||
    !Number.isFinite(claims.iat) ||
    claims.iat > now + 60 ||
    claims.iat >= claims.exp ||
    (claims.nbf !== undefined && (!Number.isFinite(claims.nbf) ||
      claims.nbf > now + 60 || claims.nbf >= claims.exp)) ||
    typeof claims.sub !== "string" ||
    !claims.sub.trim() ||
    typeof claims.email !== "string" ||
    claims.email.toLowerCase() !== env.PRIVATE_RESEARCH_EMAIL.toLowerCase()
  )
    throw Error("unauthorized");
  const cacheId = issuer + ":" + header.kid;
  let cached = keyCache.get(cacheId);
  if (!cached || cached.until < Date.now()) {
    const response = await fetcher(issuer + "/cdn-cgi/access/certs", {
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
    if (!response.ok) throw Error("unauthorized");
    const body = await response.text();
    if (body.length > 100000) throw Error("unauthorized");
    const jwk = JSON.parse(body).keys?.find(
      (k) => k.kid === header.kid && k.kty === "RSA",
    );
    if (!jwk) throw Error("unauthorized");
    const key = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    cached = { key, until: Date.now() + 300000 };
    if (keyCache.size > 30) keyCache.clear();
    keyCache.set(cacheId, cached);
  }
  if (
    !(await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      cached.key,
      decode(parts[2]),
      new TextEncoder().encode(parts[0] + "." + parts[1]),
    ))
  )
    throw Error("unauthorized");
  return issuer + "|" + claims.sub;
}

// A continuity check for manual sync only. Authentication and every SQL owner
// binding still come exclusively from the verified Cloudflare Access token.
async function accountTag(owner) {
  const bytes = new TextEncoder().encode("yelsky-account-v1/" + owner);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (v) => v.toString(16).padStart(2, "0")).join("");
}

export async function handle(request, env) {
  const url = new URL(request.url);
  // Link to EDGAR directly. Never proxy or serve cached filing documents.
  if (url.pathname === "/filings" || url.pathname.startsWith("/filings/"))
    return reply({ error: "Open the official SEC source from the filing panel." }, 403);
  if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
  let owner;
  try {
    owner = await authenticate(request, env);
  } catch (error) {
    return reply(
      {
        error:
          error.message === "unconfigured"
            ? "Private storage is not configured"
            : "Sign in to access private research",
      },
      error.message === "unconfigured" ? 503 : 401,
    );
  }
  if (url.pathname === "/api/login" && request.method === "GET")
    return Response.redirect(url.origin + "/#desk", 303);
  if (url.pathname === "/api/session" && request.method === "GET")
    return reply({ authenticated: true, account: await accountTag(owner) });
  if (["PUT", "DELETE", "POST"].includes(request.method)) {
    if (request.headers.get("origin") !== url.origin)
      return reply({ error: "Origin rejected" }, 403);
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
      return reply({ error: "JSON required" }, 415);
  }
  if (url.pathname === "/api/ai/research" && request.method === "POST")
    return draftResearch(request, env);
  if (url.pathname === "/api/ai/market" && request.method === "POST")
    return draftMarketAnswer(request, env);
  if (url.pathname === "/api/providers/openfigi/mapping")
    return mapOpenFigi(request, env);
  if (!env.RESEARCH_DB)
    return reply({ error: "Private storage is not configured" }, 503);
  if (url.pathname === "/api/fmp/transcript" && request.method === "GET")
    return privateTranscript(request, env, owner);
  // Preserve existing clients that do not yet send a precondition.
  const account = request.headers.get("X-Yelsky-Account");
  if (account !== null && account !== await accountTag(owner))
    return reply({ error: "Private account changed" }, 412);
  try {
    if (url.pathname === "/api/records" && request.method === "GET") {
      const after = url.searchParams.get("after") || "";
      if (after.length > 220) return reply({ error: "Invalid cursor" }, 400);
      const rows = await env.RESEARCH_DB.prepare(
        "SELECT record_key,payload,revision FROM research_records WHERE owner=? AND record_key>? ORDER BY record_key LIMIT 51",
      )
        .bind(owner, after)
        .all();
      const visible = rows.results.slice(0, 50);
      return reply({
        records: visible.map((r) => ({
          key: r.record_key,
          value: JSON.parse(r.payload),
          revision: r.revision,
        })),
        next: rows.results.length > 50 ? visible.at(-1).record_key : null,
      });
    }
    let key;
    try {
      key = decodeURIComponent(url.pathname.slice("/api/records/".length));
    } catch {
      return reply({ error: "Invalid record key" }, 400);
    }
    if (
      !url.pathname.startsWith("/api/records/") ||
      !/^yelsky\.[a-zA-Z0-9_.:\-]{1,200}$/.test(key)
    )
      return reply({ error: "Unknown record" }, 404);
    if (request.method === "GET") {
      const row = await env.RESEARCH_DB.prepare(
        "SELECT payload,revision,updated_at FROM research_records WHERE owner=? AND record_key=?",
      )
        .bind(owner, key)
        .first();
      return row
        ? reply({
            value: JSON.parse(row.payload),
            revision: row.revision,
            updated_at: row.updated_at,
          })
        : reply({ value: null, revision: 0 });
    }
    if (request.method === "PUT") {
      if (Number(request.headers.get("content-length")) > 65536)
        return reply({ error: "Record exceeds 64 KiB" }, 413);
      const reader = request.body?.getReader();
      if (!reader) return reply({ error: "JSON required" }, 400);
      let size = 0,
        parts = [];
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.length;
        if (size > 65536) {
          await reader.cancel();
          return reply({ error: "Record exceeds 64 KiB" }, 413);
        }
        parts.push(part.value);
      }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const part of parts) {
        bytes.set(part, offset);
        offset += part.length;
      }
      const raw = new TextDecoder().decode(bytes);
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return reply({ error: "Invalid JSON" }, 400);
      }
      if (
        !Number.isSafeInteger(body?.revision) ||
        body.revision >= Number.MAX_SAFE_INTEGER ||
        body.revision < 0 ||
        !Object.hasOwn(body, "value")
      )
        return reply({ error: "Revision and value required" }, 400);
      const payload = JSON.stringify(body.value),
        stamp = new Date().toISOString();
      // Insert first revision or compare-and-swap existing revision, then retain a bounded history.
      const change =
        body.revision === 0
          ? env.RESEARCH_DB.prepare(
              "INSERT OR IGNORE INTO research_records VALUES(?,?,?,1,?)",
            ).bind(owner, key, payload, stamp)
          : env.RESEARCH_DB.prepare(
              "UPDATE research_records SET payload=?,revision=revision+1,updated_at=? WHERE owner=? AND record_key=? AND revision=?",
            ).bind(payload, stamp, owner, key, body.revision);
      const result = await env.RESEARCH_DB.batch([
        change,
        env.RESEARCH_DB.prepare(
          "INSERT OR IGNORE INTO research_versions SELECT owner,record_key,revision,payload,updated_at FROM research_records WHERE owner=? AND record_key=?",
        ).bind(owner, key),
      ]);
      if (!result[0].meta.changes)
        return reply(
          { error: "Record changed on another device; reload before saving" },
          409,
        );
      await env.RESEARCH_DB.prepare(
        "DELETE FROM research_versions WHERE owner=? AND record_key=? AND revision<?",
      )
        .bind(owner, key, Math.max(1, body.revision + 1 - 19))
        .run();
      return reply({ revision: body.revision + 1, updated_at: stamp });
    }
    return reply({ error: "Method not allowed" }, 405);
  } catch {
    return reply({ error: "Private storage request failed" }, 503);
  }
}
export default { fetch: handle };
