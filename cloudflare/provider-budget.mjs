/** Shared D1 request reservations for approved provider policies.
 *
 * This module performs no network requests and reads no secrets. Callers must
 * provide a server-side policy loaded from an approved registry; never accept
 * policy limits or enablement from an HTTP request body.
 */
export class ProviderBudgetBlocked extends Error {
  constructor(code) {
    super(code);
    this.name = "ProviderBudgetBlocked";
  }
}

// Date.parse alone silently moves impossible dates into a later month.
export function reviewInstant(text) {
  if (typeof text!=="string" ||
      !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(text))
    return NaN;
  const ms=Date.parse(text);
  return Number.isFinite(ms) && new Date(text.slice(0,10)).toISOString().slice(0,10)===text.slice(0,10)?ms:NaN;
}
const utcInstant = value => {
  const ms=value instanceof Date?value.valueOf():reviewInstant(value);
  if (!Number.isFinite(ms) || ms<0) throw new ProviderBudgetBlocked("invalid_time");
  return new Date(ms);
};
const id = s => typeof s==="string" && /^[a-z0-9][a-z0-9._-]{0,95}$/.test(s);
const count = n => Number.isSafeInteger(n) && n>=1 && n<=100;

export function validAccountPolicy(policy, now) {
  const a=policy?.account_budget;
  const reviewed=reviewInstant(a?.reviewed_at);
  const bytes=policy?.max_request_bytes ?? (policy?.method==="GET"?0:NaN);
  return id(a?.id) && id(policy.policy_id) &&
    now instanceof Date && Number.isFinite(now.valueOf()) &&
    Number.isFinite(reviewed) && reviewed<=now.valueOf() && now.valueOf()<reviewInstant(policy.expires_at) &&
    count(a.daily_requests) && count(a.per_minute) &&
    Number.isSafeInteger(a.daily_bytes) && a.daily_bytes>0 && a.daily_bytes<=1_000_000_000 &&
    Number.isSafeInteger(bytes) && bytes>=(policy.method==="GET"?0:1) && bytes<=1_000_000 &&
    a.cost_ceiling===0 && a.payload_storage_bytes===0;
}

// D1 batches are transactional. The decision and reservation are one SQL
// statement, not a read in the Worker followed by a write. No refunds on
// network errors, redirects or rate limits. Old day rows inform the UTC seam.
async function reserveAccount(db, policy, instant, method, hash, pending) {
  if (!validAccountPolicy(policy,instant)) throw new ProviderBudgetBlocked("account_policy_invalid");
  if (typeof db.batch!=="function") throw new ProviderBudgetBlocked("shared_database_unavailable");
  const group=policy.account_budget, day=instant.toISOString().slice(0,10);
  const prior=new Date(instant.valueOf()-86400000).toISOString().slice(0,10);
  const bytes=policy.max_bytes + (policy.max_request_bytes??0);
  const prune=db.prepare("DELETE FROM provider_account_attempt WHERE account=? AND day_utc<? AND pending=0")
    .bind(group.id,prior);
  const attempt=db.prepare(`INSERT INTO provider_account_attempt
      (account,policy_id,day_utc,ordinal,reserved_ms,reserved_bytes,operation_limit,
       day_limit,minute_limit,byte_limit,method,request_hash,pending)
    SELECT ?1,?2,?3,1+COUNT(*) FILTER(WHERE day_utc=?3 AND policy_id=?2),
           ?4,?5,?6,?7,?8,?9,?10,?11,?12
    FROM provider_account_attempt WHERE account=?1
    HAVING NOT EXISTS (SELECT 1 FROM provider_account_hold WHERE account=?1 AND retry_ms>?4)
       AND COUNT(*) FILTER(WHERE pending=1 OR reserved_ms>?4)=0
       AND COUNT(*) FILTER(WHERE reserved_ms>?4-60000)<?8
       AND COUNT(*) FILTER(WHERE day_utc=?3 AND policy_id=?2)<?6
       AND COUNT(*) FILTER(WHERE day_utc=?3)<?7
       AND COALESCE(SUM(reserved_bytes) FILTER(WHERE day_utc=?3),0)+?5<=?9
       AND COUNT(*) FILTER(WHERE day_utc=?3 AND
           (day_limit<>?7 OR minute_limit<>?8 OR byte_limit<>?9
            OR (policy_id=?2 AND operation_limit<>?6)))=0
    RETURNING ordinal`).bind(group.id,policy.policy_id,day,instant.valueOf(),bytes,
      policy.daily_requests,group.daily_requests,group.per_minute,group.daily_bytes,method,hash,pending?1:0);
  const result=await db.batch([prune,attempt]);
  if (result?.length!==2 || result.some(r=>!r?.success) || !Array.isArray(result[1].results))
    throw new ProviderBudgetBlocked("shared_database_unavailable");
  const ordinal=result[1].results[0]?.ordinal;
  if (!ordinal) throw new ProviderBudgetBlocked("account_budget_held");
  if (!Number.isSafeInteger(ordinal) || ordinal<1 || ordinal>policy.daily_requests)
    throw new ProviderBudgetBlocked("shared_database_unavailable");
  return {status:"reserved",used:ordinal,remaining:policy.daily_requests-ordinal,scope:"shared_yelsky_account",
    ...(pending ? {receipt:{account:group.id,policy:policy.policy_id,day,ordinal,ms:instant.valueOf()}} : {})};
}

// A request that could receive a provider hold reserves an in-flight slot.
// Clear it only after any hold was durably recorded. On a failed write an
// operator must reconcile the pending attempt before the account can resume.
export async function settleProviderAttempt(db,receipt) {
  const row=await db.prepare(`UPDATE provider_account_attempt SET pending=0
    WHERE account=? AND day_utc=? AND policy_id=? AND ordinal=? AND reserved_ms=? AND pending=1
    RETURNING ordinal`).bind(receipt.account,receipt.day,receipt.policy,receipt.ordinal,receipt.ms).first();
  if (row?.ordinal!==receipt.ordinal) throw new ProviderBudgetBlocked("shared_database_unavailable");
}

// The provider may return a 429 across UTC midnight. An earlier response
// completing late cannot shorten a newer hold. Never store a response body.
export async function holdProviderAccount(db,policy,header,now=new Date()) {
  const ms=utcInstant(now).valueOf(), account=policy?.account_budget?.id;
  if (!id(account)) throw new ProviderBudgetBlocked("account_policy_invalid");
  const raw=typeof header==="string"?header.trim():"";
  const seconds=/^\d+$/.test(raw)?Number(raw):null;
  const proposed=seconds===null?Date.parse(raw):ms+seconds*1000;
  const until=Number.isFinite(proposed) && proposed>ms ? Math.min(8640000000000000,proposed) :
    seconds!==null && !Number.isFinite(proposed)?8640000000000000:ms+60000;
  const hold=await db.prepare(`INSERT INTO provider_account_hold (account,retry_ms)
    VALUES (?,?) ON CONFLICT(account) DO UPDATE SET retry_ms=MAX(retry_ms,excluded.retry_ms)
    RETURNING retry_ms`).bind(account,until).first();
  if (!Number.isSafeInteger(hold?.retry_ms) || hold.retry_ms<until)
    throw new ProviderBudgetBlocked("shared_database_unavailable");
  return hold.retry_ms;
}

export async function reserveProviderBudget(db, policy, {
  method,
  requestHash = null,
  requireSettlement = false,
  now = new Date(),
} = {}) {
  if (!db || typeof db.prepare !== "function")
    throw new ProviderBudgetBlocked("shared_database_unavailable");
  if (!policy || typeof policy !== "object")
    throw new ProviderBudgetBlocked("incomplete_policy");
  if (policy.enabled !== true)
    throw new ProviderBudgetBlocked("disabled");
  if (policy.free_access_verified !== true)
    throw new ProviderBudgetBlocked("free_access_unverified");
  if (policy.yelsky_quota_scope_verified !== true)
    throw new ProviderBudgetBlocked("quota_scope_unverified");
  if (policy.review_status !== "approved")
    throw new ProviderBudgetBlocked("review_not_approved");
  if (typeof policy.policy_id !== "string" || !policy.policy_id.trim() ||
      typeof policy.rights_evidence !== "string" || !policy.rights_evidence.trim())
    throw new ProviderBudgetBlocked("incomplete_policy");
  if (!Number.isInteger(policy.daily_requests) || policy.daily_requests < 1 ||
      policy.daily_requests > 100)
    throw new ProviderBudgetBlocked("invalid_budget");
  if (!Number.isInteger(policy.max_bytes) || policy.max_bytes < 1024 ||
      policy.max_bytes > 10_000_000 || !Number.isInteger(policy.timeout_seconds) ||
      policy.timeout_seconds < 1 || policy.timeout_seconds > 30)
    throw new ProviderBudgetBlocked("invalid_policy_limits");
  if (typeof method !== "string" || method.toUpperCase() !== policy.method)
    throw new ProviderBudgetBlocked("method_not_allowed");
  if (method.toUpperCase() === "POST") {
    if (typeof requestHash !== "string" || !/^[0-9a-f]{64}$/.test(requestHash))
      throw new ProviderBudgetBlocked("request_hash_required");
  } else if (method.toUpperCase() === "GET") {
    if (requestHash !== null) throw new ProviderBudgetBlocked("request_hash_not_allowed");
  } else {
    throw new ProviderBudgetBlocked("method_not_allowed");
  }
  const instant = utcInstant(now);
  if (!Number.isFinite(reviewInstant(policy.expires_at)) ||
      instant.valueOf()>=reviewInstant(policy.expires_at))
    throw new ProviderBudgetBlocked("review_expired");
  if (policy.account_budget!==undefined)
    return reserveAccount(db,policy,instant,method.toUpperCase(),requestHash,requireSettlement);
  if (requireSettlement) throw new ProviderBudgetBlocked("account_policy_invalid");

  const day = instant.toISOString().slice(0, 10);
  // One atomic SQLite upsert prevents two Worker instances sharing this D1
  // database from reserving the same remaining daily slot.
  const result = await db.prepare(
    `INSERT INTO provider_request_budget
       (policy_id, day_utc, used, daily_limit, last_method, last_request_hash, updated_at_utc)
     VALUES (?, ?, 1, ?, ?, ?, ?)
     ON CONFLICT(policy_id, day_utc) DO UPDATE SET
       used = used + 1,
       last_method = excluded.last_method,
       last_request_hash = excluded.last_request_hash,
       updated_at_utc = excluded.updated_at_utc
     WHERE used < daily_limit AND daily_limit = excluded.daily_limit
     RETURNING used, daily_limit`
  ).bind(policy.policy_id, day, policy.daily_requests, method.toUpperCase(),
    requestHash, instant.toISOString()).first();
  if (!result) throw new ProviderBudgetBlocked("daily_budget_exhausted");
  return {
    status: "reserved",
    used: result.used,
    remaining: result.daily_limit - result.used,
    scope: "shared_yelsky_d1",
  };
}
