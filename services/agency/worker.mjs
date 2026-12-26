// Server-to-server only. No user-selected URLs, headers, parameters or response text.
// Accept JSON records only. Provider errors may arrive with HTTP 200, and
// String([value]) would otherwise turn an array into a plausible observation.
function checkedRecord(value) {
  if(!value || typeof value!=="object" || Array.isArray(value) ||
     Object.keys(value).some(key=>/^errors?$/i.test(key))) throw Error();
  return value;
}

// Reject lookalike metadata rather than treating a misspelled field as
// absent alongside conflicting, differently cased observations.
function recordWithFields(value,names) {
  checkedRecord(value);
  for(const key of Object.keys(value)) {
    if(!names.includes(key) && names.some(k=>k.toLowerCase()===key.toLowerCase())) throw Error();
  }
  return value;
}
export function electricity(data,now=new Date()) {
  const response=recordWithFields(recordWithFields(data,["response"]).response,["frequency","dateFormat","data"]);
  // Match the monthly US residential contract used by the Python collector.
  // Earlier API responses omitted these optional metadata fields.
  if(("frequency" in response && response.frequency!=="monthly") ||
     ("dateFormat" in response && response.dateFormat!=="YYYY-MM") ||
     !Array.isArray(response.data) || response.data.length>8) throw Error();
  const latest=now.toISOString().slice(0,7), rows=new Map(), seen=new Set();
  for(const r of response.data) {
    recordWithFields(r,["stateid","sectorid","stateDescription","sectorName","period","price","price-units"]);
    if(typeof r.stateid!=="string" || typeof r.sectorid!=="string") throw Error();
    if(r.stateid!=="US"||r.sectorid!=="RES") continue;
    if(("stateDescription" in r && (typeof r.stateDescription!=="string" ||
         !/^(United States|U\.?S\.?( Total)?)$/i.test(r.stateDescription))) ||
       ("sectorName" in r && (typeof r.sectorName!=="string" || !/^residential$/i.test(r.sectorName))) ||
       typeof r.period!=="string" || !/^20\d\d-(0[1-9]|1[0-2])$/.test(r.period) ||
       r.period>latest || seen.has(r.period)) throw Error();
    seen.add(r.period);
    if(!Object.hasOwn(r,"price")) throw Error();
    if(r.price===null||r.price==="") continue;
    if(r["price-units"]!=="cents per kilowatthour"||
       (typeof r.price!=="number" && typeof r.price!=="string")||
       !/^[0-9]{1,3}(?:\.\d+)?$/.test(String(r.price))||Number(r.price)<=0||Number(r.price)>=1000) throw Error();
    rows.set(r.period,Number(r.price));
  }
  const sorted=[...rows].sort(([a],[b])=>a.localeCompare(b)).slice(-6);
  if(!sorted.length||now-Date.parse(sorted.at(-1)[0]+"-01")>370*86400000) throw Error();
  return sorted;
}

function tradeField(row,field) {
  const alternative=field[0].toLowerCase()+field.slice(1);
  if(Object.keys(row).some(k=>k.toLowerCase()===field.toLowerCase() && k!==field && k!==alternative)) throw Error();
  if(Object.hasOwn(row,field) && Object.hasOwn(row,alternative) &&
     row[field]!==row[alternative]) throw Error();
  return Object.hasOwn(row,field)?row[field]:row[alternative];
}
export function trade(data) {
  const rows=Array.isArray(data)?data:recordWithFields(data,["Dataset"]).Dataset;
  if(!Array.isArray(rows)||rows.length<1||rows.length>5) throw Error();
  let found;
  for(const r of rows) {
    checkedRecord(r);
    const economy=tradeField(r,"ReportingEconomyCode");
    const year=tradeField(r,"Year");
    const value=tradeField(r,"Value");
    if(tradeField(r,"IndicatorCode")==="ITS_MTV_AX" &&
       [0,"0","000"].includes(economy) && [2023,"2023"].includes(year)) {
      // A point probe must bind one unique observation. More than one
      // matching row could represent different dimensions or revisions.
      if(found!==undefined) throw Error();
      found=(typeof value==="number" || (typeof value==="string" && /^[0-9]+(?:\.\d+)?$/.test(value))) &&
            Number.isFinite(Number(value)) && Number(value)>0;
    }
  }
  return found===true;
}
// JSON.parse keeps only the final value for a repeated member. Validate JSON
// syntax first, then walk string tokens in the same bounded response so escaped
// aliases and duplicate keys are caught before either agency inspects a value.
function agencyDocument(text) {
  const data=JSON.parse(text), stack=[];
  for(let i=0;i<text.length;i++) {
    const ch=text[i];
    if(ch==="{" || ch==="[") {
      if(stack.length>=32) throw Error();
      stack.push(ch==="{"?new Set():null);
    } else if(ch==="}" || ch==="]") {
      stack.pop();
    } else if(ch==='"') {
      const start=i;
      for(i++;i<text.length && text[i]!=='"';i++) if(text[i]==="\\") i++;
      let after=i+1;
      while(after<text.length && /\s/.test(text[after])) after++;
      if(text[after]!==":") continue;
      const name=JSON.parse(text.slice(start,i+1)), record=stack.at(-1);
      if(record.has(name)) throw Error();
      record.add(name);
    }
  }
  return data;
}

async function read(url,headers,parse) {
  try {
    const response=await fetch(url,{headers:{"Accept":"application/json",...headers},
      redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(30000)});
    if(!response.ok) return {status:String(response.status)};
    if(!response.body) return {status:"schema"};
    const stream=response.body.getReader(), decoder=new TextDecoder("utf-8",{fatal:true});
    let size=0,text="";
    while(true) {
      const {done,value}=await stream.read();
      if(done) break;
      if((size+=value.length)>262144) {await stream.cancel();return {status:"schema"};}
      try {text+=decoder.decode(value,{stream:true});}
      catch {await stream.cancel();return {status:"schema"};}
    }
    try {return parse(agencyDocument(text+decoder.decode()));}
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
    wto.search=new URLSearchParams({i:"ITS_MTV_AX",r:"000",ps:"2023",fmt:"json",
      mode:"full",lang:"1",meta:"false",pc:"TO",max:"5"});
    const [EIA,WTO]=await Promise.all([
      job.eia?read(eia,{},data=>({status:"series",power:electricity(data)})):{status:"absent"},
      job.wto?read(wto,{"Ocp-Apim-Subscription-Key":job.wto},
        data=>({status:trade(data)?"sample":"check"})):{status:"absent"}
    ]);
    return Response.json({EIA,WTO},{headers:{"Cache-Control":"no-store"}});
  }
};
