// Private, single-device quote viewer. No market credential is sent to clients.
const site="https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev";
export async function fingerprint(secret) {
  const raw=new TextEncoder().encode("yelsky-market-v1/"+secret);
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",raw));
  return Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("");
}
export default {
  async fetch(req,env) {
    const publicSymbol=/^\/public\/([A-Z][A-Z0-9.]{0,11})$/.exec(new URL(req.url).pathname);
    if(publicSymbol && req.method==="GET") return stockscan(publicSymbol[1]);
    const origin=req.headers.get("Origin");
    if(origin!==site) return new Response(null,{status:403});
    const headers={
      "Access-Control-Allow-Origin":site,"Access-Control-Allow-Headers":"Authorization",
      "Access-Control-Allow-Methods":"GET","Cache-Control":"private, no-store",
      "Vary":"Origin, Authorization","X-Content-Type-Options":"nosniff",
    };
    const reject=status=>new Response(null,{status,headers});
    if(req.method==="OPTIONS") return reject(204);
    const url=new URL(req.url);
    const match=/^\/quote\/([A-Z][A-Z0-9.]{0,11})$/.exec(url.pathname);
    if(!match || req.method!=="GET" || url.search) return reject(400);
    const auth=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.get("Authorization")||"");
    if(!auth) return reject(401);
    const [approved,expires]=(env.OWNER_APPROVAL||"").split("/");
    if(!(Number(expires)>Date.now())||approved!==await fingerprint(auth[1])) return reject(403);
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
function stockscan(ticker) {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${ticker} · StockScan</title>
<style>body{margin:0;background:#131722;color:white}a{color:#9cc7ff}</style>
<body><script async src="https://widget.stockscan.io/widget.js"></script>
<div class="stockscan-widget" data-type="price-block" data-symbols="${ticker}" data-theme="dark" style="width:190px"></div>
<a href="https://stockscan.io/stocks/${ticker}" target="_blank" rel="noopener">StockScan ↗</a></body></html>`,{
    headers:{"Content-Type":"text/html; charset=UTF-8","Referrer-Policy":"origin",
    "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src data: https://*.stockscan.io https://stockscan.io; script-src https://widget.stockscan.io; connect-src https://widget.stockscan.io; frame-src https://widget.stockscan.io; frame-ancestors "+site+" https://yelsky-graphite.myel-extelldevelopmentllc.workers.dev; base-uri 'none'; form-action 'none'"}});
}
