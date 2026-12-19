import assert from "node:assert/strict";
import service,{fingerprint} from "../cloudflare/quotes.mjs";
const origin="https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev";
const secret="d".repeat(64);
const grant=await fingerprint(secret);
const env={OWNER_APPROVAL:grant+"/"+(Date.now()+50000),QUOTE_PROVIDER:"fixture-credential",LIMIT:{limit:()=>({success:true})}};
const get=(token=secret,symbol="MSFT",site=origin)=>service.fetch(new Request("https://example.test/quote/"+symbol,
  {headers:{Origin:site,Authorization:"Bearer "+token}}),env);
let count=0;
globalThis.fetch=async(url,init)=>{
  assert.equal(url,"https://finnhub.io/api/v1/quote?symbol=MSFT");
  assert.equal(init.headers["X-Finnhub-Token"],"fixture-credential");
  assert.equal(init.redirect,"manual");
  count++;
  return Response.json({c:12,t:Math.floor(Date.now()/1000),extra:"sensitive"});
};
assert.equal((await get("")).status,401);
assert.equal((await get(grant)).status,403);
assert.equal((await get(secret,"MSFT","https://other.test")).status,403);
assert.equal((await get(secret,"MSFT?url=xyz")).status,400);
assert.equal(count,0);
const ok=await get();
assert.equal(ok.status,200);
assert.match(ok.headers.get("Cache-Control"),/no-store/);
const out=await ok.json();
assert.deepEqual(Object.keys(out),["symbol","price","observed","checked"]);
assert.equal(out.price,12);
globalThis.fetch=async()=>Response.json({c:1,t:Date.now()});
assert.equal((await get()).status,422);
globalThis.fetch=async()=>new Response(null,{status:302,headers:{Location:"https://unknown.test"}});
assert.equal((await get()).status,502);
env.OWNER_APPROVAL=grant+"/1";
assert.equal((await get()).status,403);
console.log("Owner-only quotes, no redirects, origin, expiry, timestamp, redaction and cache tests passed");

const stats=(path,token="",site=origin)=>service.fetch(new Request("https://example.test/"+path,
  {headers:{Origin:site,Authorization:"Bearer "+token}}),env);
const stage="https://yelsky-graphite.myel-extelldevelopmentllc.workers.dev";
assert.equal((await stats("series")).status,503);
env.SOURCE_REPORT=JSON.stringify({checked:new Date().toISOString(),sources:{EIA:"series",FMP:"check"},
  series:{power:[["2026-01",14.123]],wti:[["2026-01-02",72.25]],other:"private",gdp:[["2026Q1",1,"hidden"]],
    CPI:[["bad",2]],payroll:[["2026-01","123"]]}});
const pub=await stats("series","",stage);
assert.equal(pub.headers.get("Access-Control-Allow-Origin"),stage);
const data=await pub.json();
assert.deepEqual(data.series,{power:[["2026-01",14.123]],wti:[["2026-01-02",72.25]]});
assert.deepEqual(Object.keys(data),["checked","series"]);
assert.equal((await stats("availability")).status,401);
assert.equal((await stats("availability",secret)).status,403);
env.OWNER_APPROVAL=grant+"/"+(Date.now()+50000);
assert.equal((await stats("availability",secret,stage)).status,403);
assert.deepEqual((await (await stats("availability",secret)).json()).sources,{EIA:"series",FMP:"check"});
assert.equal((await stats("series?token=bad")).status,400);
assert.equal(count,1);
console.log("Public indicator allowlist, malformed records, staging scope and owner-only diagnostics passed");

let lookups=0;
globalThis.fetch=async (url,init)=>{
  lookups++;
  assert.equal(url,"https://api.openfigi.com/v3/mapping");
  assert.equal(init.headers["X-OPENFIGI-APIKEY"],"fixture-mapping");
  assert.equal(init.redirect,"error");
  assert.deepEqual(JSON.parse(init.body),[{idType:"TICKER",idValue:"MSFT",exchCode:"US",marketSecDes:"Equity"}]);
  return Response.json([{data:[{figi:"BBG000BPH459",name:"excluded"},{figi:"BBG000BPH460"}]}]);
};
assert.equal((await stats("identifiers/MSFT",secret)).status,503);
env.OPENFIGI_API_KEY="fixture-mapping";
assert.equal((await stats("identifiers/MSFT")).status,401);
assert.equal((await stats("identifiers/MSFT",grant)).status,403);
assert.equal((await stats("identifiers/MSFT",secret,stage)).status,403);
assert.equal((await stats("identifiers/MSFT?token=bad",secret)).status,400);
assert.equal(lookups,0);
const lookup=await (await stats("identifiers/MSFT",secret)).json();
assert.deepEqual(lookup.candidates,[{figi:"BBG000BPH459"},{figi:"BBG000BPH460"}]);
assert.equal(lookups,1);
globalThis.fetch=async()=>Response.json([{warning:"No identifier found."}]);
assert.deepEqual((await (await stats("identifiers/MSFT",secret)).json()).candidates,[]);
globalThis.fetch=async()=>Response.json([{data:[{figi:"bad"}]}]);
assert.equal((await stats("identifiers/MSFT",secret)).status,502);
globalThis.fetch=async()=>Response.json([{error:"provider message"}]);
assert.equal((await stats("identifiers/MSFT",secret)).status,502);
console.log("Owner-only lookup, ticker scope, candidate ambiguity, no match, untrusted response and key isolation passed");
