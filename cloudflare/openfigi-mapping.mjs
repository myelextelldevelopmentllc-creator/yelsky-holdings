import {ProviderBudgetBlocked, reserveProviderBudget, holdProviderAccount,
        validAccountPolicy, reviewInstant, settleProviderAttempt} from "./provider-budget.mjs";

const ENDPOINT = "https://api.openfigi.com/v3/mapping";
const OPENFIGI_POLICY = Object.freeze({
  policy_id: "openfigi-v3-mapping-pilot",
  source: "OpenFIGI",
  url: ENDPOINT,
  purpose: "internal_research",
  method: "POST",
  enabled: false,
  free_access_verified: false,
  yelsky_quota_scope_verified: false,
  input_rights_verified: false,
  enums_verified: false,
  secret_scope_approved: false,
  review_status: "pending",
  rights_evidence: "Review pending",
  expires_at: "2026-12-28T00:00:00Z",
  daily_requests: 1,
  max_bytes: 512_000,
  max_request_bytes: 16_384,
  timeout_seconds: 8,
  max_page_size: 10,
});

const respond = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {"content-type":"application/json", "cache-control":"no-store", "x-content-type-options":"nosniff"},
});
const safePolicy = policy => policy?.enabled === true && policy.review_status === "approved" &&
  typeof policy.policy_id === "string" && policy.policy_id.trim() &&
  typeof policy.purpose === "string" && policy.purpose.trim() &&
  typeof policy.rights_evidence === "string" && policy.rights_evidence.trim() &&
  policy.free_access_verified === true && policy.yelsky_quota_scope_verified === true &&
  policy.input_rights_verified === true && policy.enums_verified === true &&
  policy.secret_scope_approved === true && policy.url === ENDPOINT && policy.method === "POST" &&
  Number.isInteger(policy.max_request_bytes) && policy.max_request_bytes > 0 &&
  Number.isInteger(policy.max_page_size) && policy.max_page_size > 0 && policy.max_page_size <= 10 &&
  Number.isInteger(policy.daily_requests) && policy.daily_requests > 0 && policy.daily_requests <= 100 &&
  Number.isInteger(policy.max_bytes) && policy.max_bytes >= 1024 && policy.max_bytes <= 10_000_000 &&
  Number.isInteger(policy.timeout_seconds) && policy.timeout_seconds > 0 && policy.timeout_seconds <= 30 &&
  Number.isFinite(reviewInstant(policy.expires_at));
const FIGI = /^[A-Z0-9]{12}$/;

function normalizeJobs(value, maxJobs) {
  if (!Array.isArray(value) || !value.length || value.length > maxJobs)
    throw new Error("invalid_mapping_jobs");
  const fields = new Set(["idType", "idValue", "exchCode", "micCode"]);
  return value.map(job => {
    if (!job || typeof job !== "object" || Array.isArray(job) ||
        !Object.keys(job).every(key => fields.has(key)) ||
        !["TICKER", "ID_ISIN"].includes(job.idType) || typeof job.idValue !== "string")
      throw new Error("invalid_mapping_jobs");
    const idValue = job.idValue.trim().toUpperCase();
    if (job.idType === "TICKER") {
      const venueFields = ["exchCode", "micCode"].filter(key => Object.hasOwn(job,key));
      if (!/^[A-Z0-9][A-Z0-9.-]{0,15}$/.test(idValue) || venueFields.length !== 1)
        throw new Error("invalid_mapping_jobs");
    } else if (!/^[A-Z]{2}[A-Z0-9]{10}$/.test(idValue) ||
        Object.hasOwn(job,"exchCode") || Object.hasOwn(job,"micCode")) {
      throw new Error("invalid_mapping_jobs");
    }
    const normalized = {idType:job.idType, idValue};
    for (const key of ["exchCode", "micCode"]) if (Object.hasOwn(job,key)) {
      if (typeof job[key] !== "string" || !/^[A-Za-z0-9-]{2,12}$/.test(job[key]))
        throw new Error("invalid_mapping_jobs");
      normalized[key] = job[key].toUpperCase();
    }
    return normalized;
  });
}

export function normalizeResponse(payload, jobCount) {
  if (!Array.isArray(payload) || payload.length !== jobCount)
    throw new Error("invalid_provider_response");
  return payload.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item))
      throw new Error("invalid_provider_response");
    // V3 uses a warning when the identifier cannot be mapped. An error is
    // not evidence of absence, and a mixed response must not create a match.
    if (Object.hasOwn(item,"error") || Object.hasOwn(item,"warning")) {
      if (Object.hasOwn(item,"data") || Object.hasOwn(item,"error") && Object.hasOwn(item,"warning"))
        throw new Error("invalid_provider_response");
      if (typeof item.error==="string" && item.error.trim()) return {index,status:"provider_error",candidates:[]};
      if (typeof item.warning==="string" && item.warning.trim())
        return {index,status:item.warning==="No identifier found."?"no_match":"provider_warning",candidates:[]};
      throw new Error("invalid_provider_response");
    }
    if (!Array.isArray(item.data) || item.data.length > 20)
      throw new Error("invalid_provider_response");
    const candidates = item.data.map(candidate => {
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate))
        throw new Error("invalid_provider_response");
      const fields = {};
      for (const key of ["figi", "compositeFIGI", "shareClassFIGI"]) {
        if (candidate[key] != null) {
          if (typeof candidate[key] !== "string" || !FIGI.test(candidate[key]))
            throw new Error("invalid_provider_response");
          fields[key] = candidate[key];
        }
      }
      if (!fields.figi)
        throw new Error("invalid_provider_response");
      return fields;
    });
    return {index, status:candidates.length ? "matched" : "no_match", candidates};
  });
}

export async function readBounded(response, maximum) {
  const announced = Number(response.headers.get("content-length"));
  if (Number.isFinite(announced) && announced > maximum) throw new Error("response_too_large");
  if (!response.body?.getReader) throw new Error("invalid_provider_response");
  const reader = response.body.getReader(), parts=[];
  let size=0;
  while (true) {
    const {done,value}=await reader.read();
    if (done) break;
    size+=value.byteLength;
    if (size>maximum) { await reader.cancel(); throw new Error("response_too_large"); }
    parts.push(value);
  }
  const bytes=new Uint8Array(size);let offset=0;
  for(const part of parts){bytes.set(part,offset);offset+=part.byteLength;}
  return new TextDecoder("utf-8",{fatal:true}).decode(bytes);
}

async function readRequestBounded(request, maximum) {
  const announced=Number(request.headers.get("content-length"));
  if(Number.isFinite(announced) && announced>maximum) throw new Error("request_too_large");
  const reader=request.body?.getReader();
  if(!reader) throw new Error("invalid_mapping_jobs");
  const parts=[];let size=0;
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>maximum){await reader.cancel();throw new Error("request_too_large");}
    parts.push(value);
  }
  const bytes=new Uint8Array(size);let offset=0;
  for(const part of parts){bytes.set(part,offset);offset+=part.byteLength;}
  return new TextDecoder("utf-8",{fatal:true}).decode(bytes);
}

export async function mapOpenFigi(request, env, {
  policy=OPENFIGI_POLICY,
  fetcher=fetch,
  now=()=>new Date(),
}={}) {
  if (request.method !== "POST") return respond({error:"Method not allowed"},405);
  // All authorization and rights gates run before parsing user data, checking
  // D1, or accessing the optional key. The production policy remains disabled.
  const observedAt=now();
  if (!safePolicy(policy)) return respond({error:"OpenFIGI mapping is disabled pending review"},503);
  if(!(observedAt instanceof Date) || !Number.isFinite(observedAt.valueOf()) ||
      observedAt.valueOf()>=reviewInstant(policy.expires_at))
    return respond({error:"OpenFIGI mapping policy review has expired"},503);
  if (!validAccountPolicy(policy,observedAt))
    return respond({error:"Shared account policy unavailable"},503);
  if (!env?.RESEARCH_DB) return respond({error:"Shared provider budget is unavailable"},503);
  let raw, jobs;
  try {
    raw=await readRequestBounded(request,policy.max_request_bytes);
    jobs=normalizeJobs(JSON.parse(raw),Math.min(policy.max_page_size,10));
  } catch(error) {
    return error.message==="request_too_large"?respond({error:"Mapping request too large"},413):
      respond({error:"Invalid mapping request"},400);
  }
  const apiKey=env.OPENFIGI_API_KEY;
  if(typeof apiKey!=="string" || !apiKey.trim() || apiKey.length>512)
    return respond({error:"OpenFIGI credential unavailable"},503);
  const body=JSON.stringify(jobs);
  const encoded=new TextEncoder().encode(body);
  if(encoded.byteLength>policy.max_request_bytes) return respond({error:"Mapping request too large"},413);
  const digest=await crypto.subtle.digest("SHA-256",encoded);
  const requestHash=[...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,"0")).join("");
  const reservedAt=now();
  if (!(reservedAt instanceof Date) || reservedAt<observedAt)
    return respond({error:"Invalid reservation time"},503);
  let receipt;
  try {
    ({receipt}=await reserveProviderBudget(env.RESEARCH_DB,policy,
      {method:"POST",requestHash,now:reservedAt,requireSettlement:true}));
  } catch (error) {
    const reason=error instanceof ProviderBudgetBlocked?error.message:"budget_unavailable";
    const status=["daily_budget_exhausted","account_budget_held"].includes(reason)?429:503;
    return respond({error:reason},status);
  }
  const dispatchAt=now();
  if (!validAccountPolicy(policy,dispatchAt) || dispatchAt<reservedAt) {
    // The budget slot was spent but no provider request left the Worker.
    try { await settleProviderAttempt(env.RESEARCH_DB,receipt); }
    catch { return respond({error:"Shared provider hold unavailable"},503); }
    return respond({error:"Unavailable at handoff"},503);
  }
  let upstream;
  try {
    upstream=await fetcher(ENDPOINT,{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(policy.timeout_seconds*1000),
      headers:{"accept":"application/json","content-type":"application/json","X-OPENFIGI-APIKEY":apiKey},
      body,
    });
  } catch {
    // A failed transport still used its full reservation. Cool down before
    // accepting a new request and do not automatically repeat the POST.
  }
  try {
    const receivedAt=now();
    if (!(receivedAt instanceof Date) || !Number.isFinite(receivedAt.valueOf()) || receivedAt<dispatchAt)
      throw new Error("invalid_response_time");
    if (!upstream || upstream.status===429 || (upstream.status===503 && upstream.headers.has("retry-after")) ||
        upstream.headers.get("ratelimit-remaining")==="0") {
      const due=[upstream?.headers.get("retry-after"), upstream?.headers.get("ratelimit-reset")]
        .filter(x=>x!=null);
      if (!due.length) due.push(null);
      for (const wait of due) await holdProviderAccount(env.RESEARCH_DB,policy,wait,receivedAt);
    }
    await settleProviderAttempt(env.RESEARCH_DB,receipt);
  } catch { return respond({error:"Shared provider hold unavailable"},503); }
  if (!upstream) return respond({error:"Provider request failed"},502);
  try {
    if(upstream.status===413) return respond({error:"Provider rejected mapping batch size"},413);
    if(upstream.status===429) return respond({error:"Provider rate limit reached"},429);
    if(!upstream.ok) return respond({error:"Provider request failed"},502);
    if((upstream.headers.get("content-type")||"").split(";")[0].trim().toLowerCase()!=="application/json")
      return respond({error:"Provider returned an unsupported response"},502);
    const payload=JSON.parse(await readBounded(upstream,policy.max_bytes));
    const results=normalizeResponse(payload,jobs.length);
    const retrievedAt=now();
    if (!validAccountPolicy(policy,retrievedAt) || retrievedAt<dispatchAt)
      return respond({error:"Unavailable at the response time"},503);
    return respond({source:"OpenFIGI",policy_id:policy.policy_id,request_hash:requestHash,
      retrieved_at:retrievedAt.toISOString(),results});
  } catch {
    return respond({error:"Provider response could not be validated"},502);
  }
}
