// Private, single-device quote viewer. No market credential is sent to clients.
const site="https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev";
export async function fingerprint(secret) {
  const raw=new TextEncoder().encode("yelsky-market-v1/"+secret);
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",raw));
  return Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("");
}
// This report is generated in Actions. Never serialize the private provider
// diagnostics or unrecognized fields alongside public government series.
const metrics=["CPI","payroll","unemployment","gdp","power","population","income","cme"];
function report(env,headers,privateView=false) {
  try {
    const {checked,series,sources}=JSON.parse(env.SOURCE_REPORT);
    const asOf=Date.parse(checked);
    if(!Number.isFinite(asOf)||asOf>Date.now()+60000) throw Error();
    if(privateView) return Response.json({checked,sources},{headers});
    const published={};
    for(const id of metrics) {
      const rows=series[id];
      if(!Array.isArray(rows)||!rows.length||rows.length>6) continue;
      if(!rows.every(row=>Array.isArray(row)&&row.length===2&&typeof row[0]==="string"&&
        /^20\d{2}(?:Q[1-4]|-(?:0[1-9]|1[012])(?:-\d\d)?)?$/.test(row[0])&&
        Number.isFinite(row[1])&&Math.abs(row[1])<=1e12)) continue;
      published[id]=rows;
    }
    return Response.json({checked:new Date(asOf).toISOString(),series:published},{headers});
  } catch {return new Response(null,{status:503,headers});}
}
export default {
  async fetch(req,env) {
    const origin=req.headers.get("Origin");
    const url=new URL(req.url);
    const series=url.pathname==="/series";
    const health=url.pathname==="/availability";
    if(origin!==site&&!(series&&origin==="https://yelsky-graphite.myel-extelldevelopmentllc.workers.dev")) return new Response(null,{status:403});
    const headers={
      "Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Authorization",
      "Access-Control-Allow-Methods":"GET","Cache-Control":"private, no-store",
      "Vary":"Origin, Authorization","X-Content-Type-Options":"nosniff",
    };
    const reject=status=>new Response(null,{status,headers});
    if(req.method==="OPTIONS") return reject(204);
    const match=/^\/quote\/([A-Z][A-Z0-9.]{0,11})$/.exec(url.pathname);
    if((!match&&!series&&!health)||req.method!=="GET"||url.search) return reject(400);
    if(series) return report(env,headers);
    const auth=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.get("Authorization")||"");
    if(!auth) return reject(401);
    const [approved,expires]=(env.OWNER_APPROVAL||"").split("/");
    if(!(Number(expires)>Date.now())||approved!==await fingerprint(auth[1])) return reject(403);
    if(health) return report(env,headers,true);
    if(!env.QUOTE_PROVIDER) return reject(503);
    if(!(await env.LIMIT.limit({key:"owner"})).success) return reject(429);
    const symbol=match[1];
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
