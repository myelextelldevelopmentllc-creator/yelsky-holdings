// Server-to-server only. No user-selected URLs, headers, parameters or response text.
export function electricity(data,now=new Date()) {
  const latest=now.toISOString().slice(0,7), rows=new Map();
  for(const r of data.response.data) {
    if(r.stateid!=="US"||r.sectorid!=="RES"||r.price==null||r.price==="") continue;
    if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(r.period)||r.period>latest||
       !/^[0-9]{1,3}(?:\.\d+)?$/.test(String(r.price))||Number(r.price)<=0||rows.has(r.period)) throw Error();
    rows.set(r.period,Number(r.price));
  }
  const sorted=[...rows].sort(([a],[b])=>a.localeCompare(b)).slice(-6);
  if(!sorted.length||now-Date.parse(sorted.at(-1)[0]+"-01")>370*86400000) throw Error();
  return sorted;
}
export function trade(data) {
  const rows=Array.isArray(data)?data:data.Dataset;
  if(!Array.isArray(rows)||rows.length<1||rows.length>10) throw Error();
  return rows.some(r=>String(r.IndicatorCode??r.indicatorCode)==="ITS_MTV_AX" &&
    Number(r.ReportingEconomyCode??r.reportingEconomyCode)===0 &&
    Number(r.Year??r.year)>=2022 && Number(r.Value??r.value)>0);
}
async function read(url,headers,parse) {
  try {
    const response=await fetch(url,{headers:{"Accept":"application/json",...headers},
      redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(30000)});
    if(!response.ok) return {status:String(response.status)};
    const stream=response.body.getReader(), decoder=new TextDecoder();
    let size=0,text="";
    while(true) {
      const {done,value}=await stream.read();
      if(done) break;
      if((size+=value.length)>262144) {await stream.cancel();return {status:"schema"};}
      text+=decoder.decode(value,{stream:true});
    }
    try {return parse(JSON.parse(text+decoder.decode()));}
    catch {return {status:"schema"};}
  } catch {return {status:"network"};}
}
export default {
  async fetch(req,env) {
    const reject=()=>new Response(null,{status:403,headers:{"X-Agency-Service":"denied"}});
    if(req.method!=="POST"||new URL(req.url).pathname!=="/refresh"||new URL(req.url).search) return reject();
    let job;
    try {job=typeof env.AGENCY_JOB==="string"?JSON.parse(env.AGENCY_JOB):env.AGENCY_JOB;} catch {return reject();}
    if(!/^[0-9a-f]{64}$/.test(job?.token)||!Number.isSafeInteger(job.expires)||
       job.expires<Date.now()||job.expires>Date.now()+240000||
       req.headers.get("Authorization")!=="Bearer "+job.token) return reject();
    const eia=new URL("https://api.eia.gov/v2/electricity/retail-sales/data/");
    eia.search=new URLSearchParams({api_key:job.eia,frequency:"monthly","data[0]":"price",
      "facets[stateid][]":"US","facets[sectorid][]":"RES","sort[0][column]":"period",
      "sort[0][direction]":"desc",length:"8"});
    const wto=new URL("https://api.wto.org/timeseries/v1/data");
    wto.search=new URLSearchParams({i:"ITS_MTV_AX",r:"000",ps:"2022-2025",fmt:"json",mode:"full",max:"10"});
    const [EIA,WTO]=await Promise.all([
      job.eia?read(eia,{},data=>({status:"series",power:electricity(data)})):{status:"absent"},
      job.wto?read(wto,{"Ocp-Apim-Subscription-Key":job.wto},
        data=>({status:trade(data)?"sample":"check"})):{status:"absent"}
    ]);
    return Response.json({EIA,WTO},{headers:{"Cache-Control":"no-store"}});
  }
};
