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

const utcInstant = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.valueOf())) throw new ProviderBudgetBlocked("invalid_time");
  return date;
};

export async function reserveProviderBudget(db, policy, {
  method,
  requestHash = null,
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
  if (typeof policy.expires_at !== "string" ||
      !/[zZ]|[+-]\d\d:\d\d$/.test(policy.expires_at) ||
      !Number.isFinite(Date.parse(policy.expires_at)) ||
      instant.valueOf() >= Date.parse(policy.expires_at))
    throw new ProviderBudgetBlocked("review_expired");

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
