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
env.SOURCE_REPORT=JSON.stringify({checked:"2026-03-01T00:00:00Z",sources:{EIA:"series",FMP:"check"},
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

// Reconstruct the private receipt from the compact sorted vector without
// exposing unknown keys, raw exception data or the public values.
const probe={checked:"2026-03-01T00:00:00Z",sources:{WTO:"400",BLS:"check",EIA:"403",GFW:"rights",FMP:"sample"},
  elapsed_ms:[0,134,295,null,600000],issues:{EIA:"gateway"},other:"must-not-escape",
  series:{CPI:[["2026-01",210]],power:[["2026-01","bad"]],unknown:"private"}};
env.SOURCE_REPORT=JSON.stringify(probe);
const response=await stats("availability",secret);
assert.equal(response.status,200);
assert.match(response.headers.get("cache-control"),/no-store/);
assert.deepEqual(await response.json(),{checked:probe.checked,sources:probe.sources,issues:probe.issues,
  elapsed_ms:{BLS:0,EIA:134,FMP:295,WTO:600000},coverage:{BLS:[1,18],EIA:[0,1]}});
const safe={checked:"2026-03-01T00:00:00.000Z",series:{CPI:[["2026-01",210]]}};
assert.deepEqual(await (await stats("series")).json(),safe);
for(const invalid of [
  {sources:null},{sources:["sample"]},{sources:{...probe.sources,providerUrl:"check"}},
  {sources:{...probe.sources,constructor:"sample"}},{sources:{...probe.sources,["__proto__"]:"sample"}},
  {sources:{...probe.sources,EIA:"private"}},{sources:{...probe.sources,FMP:"series"}},
  {sources:{...probe.sources,FMP:["sample"]}},{elapsed_ms:{EIA:1}},{elapsed_ms:[1]},
  {elapsed_ms:[0,601000,2,null,1]},{elapsed_ms:[0,1.5,2,null,1]},{elapsed_ms:[0,-1,2,null,1]},
  {elapsed_ms:[0,1,2,3,4]},{elapsed_ms:[0,"1",2,null,1]},{elapsed_ms:[0,false,2,null,1]},
  {issues:{EIA:"private"}},{issues:{unknown:"gateway"}},{issues:{BLS:"gateway"}},{issues:[]},
]) {
  env.SOURCE_REPORT=JSON.stringify({...probe,...invalid});
  const denied=await stats("availability",secret);
  assert.equal(denied.status,503);
  assert.equal(await denied.text(),"");
  assert.equal((await stats("availability")).status,401);
  assert.deepEqual(await (await stats("series")).json(),safe);
}
console.log("Owner probe budget, optional timing, coverage, malformed data and anonymous isolation passed");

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
globalThis.fetch=async()=>Response.json([{warning:"Some results may be incomplete."}]);
assert.equal((await stats("identifiers/MSFT",secret)).status,502);
globalThis.fetch=async()=>Response.json([{warning:"No identifier found.",data:null}]);
assert.equal((await stats("identifiers/MSFT",secret)).status,502);
globalThis.fetch=async()=>Response.json([{data:[{figi:"BBG000BPH459",compositeFIGI:null,shareClassFIGI:null}]}]);
assert.deepEqual((await (await stats("identifiers/MSFT",secret)).json()).candidates,[{figi:"BBG000BPH459"}]);
globalThis.fetch=async()=>Response.json([{data:[{figi:"bad"}]}]);
assert.equal((await stats("identifiers/MSFT",secret)).status,502);
globalThis.fetch=async()=>Response.json([{error:"provider message"}]);
assert.equal((await stats("identifiers/MSFT",secret)).status,502);
console.log("Owner-only lookup, ticker scope, candidate ambiguity, no match, untrusted response and key isolation passed");
env.COMPANIES_HOUSE_API_KEY="uk-test";
const register=(action,value,token=secret)=>service.fetch(new Request("https://example.test/uk-register",{
  method:"POST",headers:{Origin:origin,Authorization:"Bearer "+token,"Content-Type":"application/json"},
  body:JSON.stringify({action,value})}),env);
let requests=0;
const company={company_number:"00445790",company_name:"TEST",company_status:"active",date_of_creation:"2000-01-01",
  registered_office_address:"excluded",sic_codes:["11111"]};
globalThis.fetch=async(url,init)=>{
  requests++;
  assert.equal(init.headers.Authorization,"Basic "+btoa("uk-test:"));
  assert.equal(init.redirect,"manual");
  assert.equal(new URL(url).host,"api.company-information.service.gov.uk");
  if(url.includes("search/companies")) return Response.json({items:[company]});
  if(url.includes("/charges")) return Response.json({items:[{charge_number:2,persons_entitled:["excluded"],status:"outstanding"}],total_count:1});
  return Response.json(company);
};
assert.equal((await register("search","example","b".repeat(64))).status,403);
for(const [action,value] of [["profile","../etc"],["search","a"],["search","?q=x"],["other","00445790"]])
  assert.equal((await register(action,value)).status,400);
assert.equal(requests,0);
const search=await (await register("search","A & B")).json();
assert.equal(search.matches[0].id,"00445790");
const profile=await (await register("profile","00445790")).json();
assert.equal(profile.profile.sic[0],"11111");
const charges=await (await register("charges","00445790")).json();
assert.equal(charges.charges[0].number,2);
assert.ok(!JSON.stringify([profile,search,charges]).includes("excluded"));
assert.equal((await register("profile","00445791")).status,502);
globalThis.fetch=async()=>new Response(null,{status:429});
assert.equal((await register("search","ABC")).status,429);
console.log("Owner-only Companies House search, number match, charge fields, redaction and quota responses passed");
