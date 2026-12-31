import {ukRegistry} from "./company-register.mjs";
import {normalizeResponse, readBounded} from "./openfigi-mapping.mjs";
// Private, single-device quote viewer. No market credential is sent to clients.
const site="https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev";
export async function fingerprint(secret) {
  const raw=new TextEncoder().encode("yelsky-market-v1/"+secret);
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",raw));
  return Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("");
}
// This report is generated in Actions. Never serialize the private provider
// diagnostics or unrecognized fields alongside public government series.
const metrics=["CPI","payroll","unemployment","gdp","power","population","income","cme",
  "openings","hires","quits","layoffs","earnings","PPI","home","rent","units",
  "separations","otherSeparations","openingsRate","hiresRate","separationsRate","quitsRate",
  "layoffsRate","otherSeparationsRate",
  "cityPower","wti","brent","gas","t3m","t2y","t10y","t30y","fedFunds","m2"];
const acsFields=new Set(["population","income","home","rent","units"]);
const dailyRates=new Set(["t3m","t2y","t10y","t30y","fedFunds"]);
const energyPrices=new Set(["wti","brent","gas"]);
const positiveMonthly=new Set(["CPI","PPI","m2","power","cityPower"]);

// Mirrors scripts/source_refresh.validate_series. Treat a damaged series as
// one unit so a gap cannot turn two observations into adjacent periods.
function publishable(id,rows,day) {
  if(!Array.isArray(rows)||!rows.length||rows.length>6) return false;
  if((acsFields.has(id)||id==="cme") && rows.length!==1) return false;
  let previous="";
  for(const row of rows) {
    if(!Array.isArray(row)||row.length!==2) return false;
    const [period,value]=row;
    if(typeof period!=="string"||period<=previous||!Number.isFinite(value)||Math.abs(value)>1e12) return false;
    previous=period;
    if(acsFields.has(id)) {
      if(period!=="2024"||day<"2026-01-29"||!Number.isSafeInteger(value)||value<=0) return false;
    } else if(id==="gdp") {
      const quarter=day.slice(0,4)+"Q"+Math.ceil(Number(day.slice(5,7))/3);
      if(!/^20\d\dQ[1-4]$/.test(period)||period>=quarter) return false;
    } else if(dailyRates.has(id)||energyPrices.has(id)||id==="cme") {
      if(!/^20\d\d-\d\d-\d\d$/.test(period)||period>day||!Number.isFinite(Date.parse(period))||
         !new Date(period).toISOString().startsWith(period)) return false;
      if(id==="cme") {
        const end=new Date(Date.parse(day)-86400000).toISOString().slice(0,10);
        if(period!==end||!Number.isSafeInteger(value)||value<0) return false;
      } else if((dailyRates.has(id)&&Math.abs(value)>100)||Math.round(value*100)/100!==value) return false;
    } else if(!/^20\d\d-(?:0[1-9]|1[012])$/.test(period)||period>=day.slice(0,7)||
        value<0||(positiveMonthly.has(id)&&value===0)||
        ((id==="unemployment"||id==="openingsRate")&&value>100)||(id==="power"&&value>=1000)) return false;
  }
  return id!=="power"||Date.parse(day)-Date.parse(previous+"-01")<=370*86400000;
}
// This is a separate, owner-only wire format. Never echo raw report fields,
// even to an approved device. Keep these names in sync with source_refresh.
const checkNames=new Set(("AISStream Alpaca Alpha BEA BLS CDS CDSE Census Comtrade CourtListener DART DONKI EDINET "+
  "EIA EPO Earthdata Ember FINRA FIRMS FMP FRED Finnhub GFW GridStatus Massive NOAA OpenAI OpenAlex OpenFIGI "+
  "SEC Twelve UK UKstream USGS USITC WTO cg cmc sam tiingo").split(" "));
const publishers={
  FRED:["wti","brent","gas","t3m","t2y","t10y","t30y","fedFunds","m2"],
  BLS:["CPI","payroll","unemployment","openings","hires","quits","layoffs","separations","otherSeparations",
    "openingsRate","hiresRate","separationsRate","quitsRate","layoffsRate","otherSeparationsRate","earnings","cityPower","PPI"],
  BEA:["gdp"],EIA:["power"],Census:["population","income","home","rent","units"],DONKI:["cme"]
};
const checkStatus=/^(?:[345][0-9]{2}|series|metadata|sample|limited|rights|retiring|mapping|auth|absent|check|network|schema)$/;
function ownerCheck(data,published) {
  const {checked,sources,elapsed_ms:timings,issues={}}=data;
  if(!sources||typeof sources!=="object"||Array.isArray(sources)||
     !issues||typeof issues!=="object"||Array.isArray(issues)) throw Error();
  const names=Object.keys(sources).sort();
  if(!names.length||names.some(name=>!checkNames.has(name))||
     Object.keys(issues).some(name=>!Object.hasOwn(sources,name))||
     (timings!==undefined&&(!Array.isArray(timings)||timings.length!==names.length))) throw Error();
  const out={checked,sources:{},elapsed_ms:{},issues:{},coverage:{}};
  names.forEach((name,index)=>{
    const state=sources[name],ms=timings?.[index];
    if(typeof state!=="string"||!checkStatus.test(state)||
       (state==="series"&&!Object.hasOwn(publishers,name))) throw Error();
    out.sources[name]=state;
    if(ms!=null) {
      if(!Number.isSafeInteger(ms)||ms<0||ms>600000||["GFW","AISStream"].includes(name)||
         ["absent","rights","retiring"].includes(state)) throw Error();
      out.elapsed_ms[name]=ms;
    }
    if(Object.hasOwn(issues,name)) {
      if(!/^[345]\d{2}$/.test(state)||["GFW","AISStream"].includes(name)||
         !["gateway","rejected"].includes(issues[name])) throw Error();
      out.issues[name]=issues[name];
    }
    if(Object.hasOwn(publishers,name)) {
      const fields=publishers[name];
      out.coverage[name]=[fields.filter(id=>Object.hasOwn(published,id)).length,fields.length];
    }
  });
  return out;
}
function report(env,headers,privateView=false) {
  try {
    const data=JSON.parse(env.SOURCE_REPORT),{checked,series}=data;
    if(typeof checked!=="string"||
       !/^20\d\d-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(checked)) throw Error();
    const asOf=Date.parse(checked),day=checked.slice(0,10);
    if(!Number.isFinite(asOf)||asOf>Date.now()+60000||!new Date(asOf).toISOString().startsWith(day)) throw Error();
    if(!series||typeof series!=="object"||Array.isArray(series)) throw Error();
    const published={};
    for(const id of metrics) {
      if(Object.hasOwn(series,id)&&publishable(id,series[id],day)) published[id]=series[id];
    }
    if(privateView) return Response.json(ownerCheck(data,published),{headers});
    return Response.json({checked:new Date(asOf).toISOString(),series:published},{headers});
  } catch {return new Response(null,{status:503,headers});}
}
// Only authorized US equity tickers go to the mapping service. Each result
// remains a candidate, with independent listing, composite and share class IDs.
async function identifiers(symbol,env,headers,reject) {
  if(!env.OPENFIGI_API_KEY) return reject(503);
  try {
    const res=await fetch("https://api.openfigi.com/v3/mapping",{
      method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8500),
      headers:{"X-OPENFIGI-APIKEY":env.OPENFIGI_API_KEY,"Content-Type":"application/json","Accept":"application/json"},
      body:JSON.stringify([{idType:"TICKER",idValue:symbol,exchCode:"US",marketSecDes:"Equity"}])
    });
    if(!res.ok) return reject(res.status===429?429:502);
    if(!/^application\/json(?:;|$)/i.test(res.headers.get("Content-Type")||"")) return reject(502);
    const raw=JSON.parse(await readBounded(res,512000));
    const [{status,candidates}]=normalizeResponse(raw,1);
    if(status!=="matched" && status!=="no_match") return reject(502);
    return Response.json({symbol,checked:Date.now(),candidates},{headers});
  } catch {return reject(502);}
}
export default {
  async fetch(req,env) {
    const origin=req.headers.get("Origin");
    const url=new URL(req.url);
    const series=url.pathname==="/series";
    const registry=url.pathname==="/uk-register";
    const health=url.pathname==="/availability";
    if(origin!==site&&!(series&&origin==="https://yelsky-graphite.myel-extelldevelopmentllc.workers.dev")) return new Response(null,{status:403});
    const headers={
      "Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":registry?"Authorization, Content-Type":"Authorization",
      "Access-Control-Allow-Methods":registry?"POST":"GET","Cache-Control":"private, no-store",
      "Vary":"Origin, Authorization","X-Content-Type-Options":"nosniff",
    };
    const reject=status=>new Response(null,{status,headers});
    if(req.method==="OPTIONS") return reject(204);
    const match=/^\/(?:quote|identifiers)\/([A-Z][A-Z0-9.]{0,11})$/.exec(url.pathname);
    if((!match&&!series&&!health&&!registry)||req.method!==(registry?"POST":"GET")||url.search) return reject(400);
    if(series) return report(env,headers);
    const auth=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.get("Authorization")||"");
    if(!auth) return reject(401);
    const [approved,expires]=(env.OWNER_APPROVAL||"").split("/");
    if(!(Number(expires)>Date.now())||approved!==await fingerprint(auth[1])) return reject(403);
    if(health) return report(env,headers,true);

    if(!(await env.LIMIT.limit({key:"owner"})).success) return reject(429);
    if(registry) return ukRegistry(req,env,headers,reject);
    const symbol=match[1];
    if(url.pathname.startsWith("/identifiers/")) return identifiers(symbol,env,headers,reject);
    if(!env.QUOTE_PROVIDER) return reject(503);
    const timer=new AbortController(),deadline=setTimeout(()=>timer.abort(),9000);
    try {
      const res=await fetch("https://finnhub.io/api/v1/quote?symbol="+encodeURIComponent(symbol),{
        headers:{"X-Finnhub-Token":env.QUOTE_PROVIDER,"Accept":"application/json"},
        cache:"no-store",redirect:"manual",signal:timer.signal
      });
      if(!res.ok) return reject(res.status===429?429:502);
      const {c,t}=await res.json();
      if(!Number.isFinite(c)||c<=0||!Number.isSafeInteger(t)||t<=0||t*1000>Date.now()+5000) return reject(422);
      return Response.json({symbol,price:c,observed:t*1000,checked:Date.now()},{headers});
    } catch {return reject(502);}
    finally {clearTimeout(deadline);}
  }
};
