// Separate origin so that market scripts never access Graphite account state.
const sites = ["yelsky-holdings-research","yelsky-graphite"]
  .map(name => "https://"+name+".myel-extelldevelopmentllc.workers.dev");
const venues = /^(NASDAQ|NYSE|AMEX|NYSEARCA|CBOE):[A-Z][A-Z0-9.]{0,11}$/;
const response = (status, body = null) => new Response(body, {status});
export function market(url) {
  const symbol = url.searchParams.get("symbol"), view = url.searchParams.get("view");
  const news = view === "news";
  if ((!news && view !== "quote") || !(news && !symbol || venues.test(symbol))) return response(400);
  const link = symbol ? "symbols/"+symbol.replace(":","-")+"/" : "news/";
  const config = {width:"100%", colorTheme:"dark", locale:"en", isTransparent:false};
  if (symbol) config.symbol = symbol;
  if (news) Object.assign(config,{height:"100%",displayMode:"regular"},
    symbol ? {feedMode:"symbol"} : {feedMode:"market",market:"stock"});
  const title = (symbol || "Stock market") + (news ? " news" : " price and financials");
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>body{margin:0;background:#131722;color:white;font:14px system-ui}
.tradingview-widget-container{height:calc(100vh - 36px)}.tradingview-widget-container__widget{height:100%}
.tradingview-widget-copyright{text-align:center;line-height:32px}a{color:#94baff}</style>
<div class="tradingview-widget-container">
<div class="tradingview-widget-container__widget"></div>
<div class="tradingview-widget-copyright"><a href="https://www.tradingview.com/${link}" rel="noopener nofollow" target="_blank"><span class="blue-text">${title}</span> by TradingView</a></div>
<script src="https://s3.tradingview.com/external-embedding/embed-widget-${news?"timeline":"symbol-info"}.js" async>${JSON.stringify(config)}</script>
</div></html>`,{headers:marketHeaders()});
}
function marketHeaders() {
  return {
    "Content-Type":"text/html; charset=UTF-8","Referrer-Policy":"origin",
    "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline' https://*.tradingview.com; script-src https://s3.tradingview.com; frame-src https://*.tradingview-widget.com https://*.tradingview.com; frame-ancestors "+sites.join(" ")+"; base-uri 'none'; form-action 'none'"
  };
}
// Fixed provider views. Keep display-only market data outside Graphite storage.
export function board(url) {
  const view=url.searchParams.get("view");
  const choices={
    stocks:["screener","screener/","US stock screener",{market:"us",defaultColumn:"overview",defaultScreen:"most_capitalized",showToolbar:true}],
    crypto:["screener","crypto-coins-screener/","Cryptocurrency market",{screener_type:"crypto_mkt",displayCurrency:"USD",defaultColumn:"overview"}],
    sectors:["stock-heatmap","heatmap/stock/","Stock heatmap",{dataSource:"SPX500",grouping:"sector",blockSize:"market_cap_basic",blockColor:"change",hasTopBar:true,isDataSetEnabled:true,isZoomEnabled:true,hasSymbolTooltip:true}],
    fx:["forex-cross-rates","markets/currencies/","Currency cross rates",{currencies:["USD","EUR","GBP","JPY","CHF","CAD","AUD","NZD","CNY","INR"]}],
    chart:["advanced-chart","chart/","Interactive chart",{theme:"dark",autosize:true,symbol:"NASDAQ:MSFT",allow_symbol_change:true,hide_volume:false,interval:"D",timezone:"Etc/UTC",style:"1"}],
    calendar:["events","economic-calendar/","Economic calendar",{importanceFilter:"-1,0,1"}],
  };
  if(!Object.hasOwn(choices,view)) return response(400);
  const [script,link,title,options]=choices[view];
  const config={locale:"en",colorTheme:"dark",isTransparent:false,width:"100%",height:"100%",...options};
  const symbol=url.searchParams.get("symbol");
  if (symbol) {
    if(view!=="chart"||!venues.test(symbol)) return response(400);
    config.symbol=symbol;
  }
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>body{margin:0;background:#131722;color:white;font:14px system-ui}
.tradingview-widget-container{height:100vh}.tradingview-widget-container__widget{height:calc(100% - 34px)}
.tradingview-widget-copyright{text-align:center;line-height:32px}a{color:#94baff}</style>
<div class="tradingview-widget-container">
<div class="tradingview-widget-container__widget"></div>
<div class="tradingview-widget-copyright"><a href="https://www.tradingview.com/${link}" rel="noopener nofollow" target="_blank"><span class="blue-text">${title}</span> by TradingView</a></div>
<script src="https://s3.tradingview.com/external-embedding/embed-widget-${script}.js" async>${JSON.stringify(config)}</script>
</div></html>`,{headers:marketHeaders()});
}


// Shyppy publishes a free fleet embed for up to 50 public identifiers.
// This function also runs in the isolated map document.
export function fleetAddress(raw) {
  const ids=[...new Set(raw.trim().split(/[,\s]+/))];
  if(!ids.length||ids.length>50||ids.some(id=>!/^([1-9]\d{6}|[2-7]\d{8})$/.test(id))) return "";
  const parts=[];
  for(const [key,len] of [["imo",7],["mmsi",9]]) {
    const group=ids.filter(id=>id.length===len);
    if(group.length) parts.push(key+"="+group.join(","));
  }
  return "https://getshyppy.com/widget/fleet?"+parts.join("&");
}
export function maritimeMap(url) {
  const q=url.searchParams;
  let init="var mst_lat=20,mst_lng=10,mst_zoom=2;";
  if(q.has("mmsi")) {
    if(q.size!==1||!/^[2-7]\d{8}$/.test(q.get("mmsi"))) return response(400);
    init="var mst_mmsi="+Number(q.get("mmsi"))+";";
  } else if(q.size) {
    if(q.size!==2) return response(400);
    for(const [key,limit] of [["lat",85],["lon",180]]) {
      const raw=q.get(key);
      if(!/^-?\d{1,3}(?:\.\d{1,6})?$/.test(raw)||Math.abs(+raw)>limit) return response(400);
    }
    init="var mst_lat="+Number(q.get("lat"))+",mst_lng="+Number(q.get("lon"))+",mst_zoom=10;";
  }
  const nonce=crypto.randomUUID();

  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Global AIS · MyShipTracking</title>
<style>
body{margin:0;background:#151a20;color:#e8ecf2;font:14px/1.4 system-ui}
nav{display:flex;align-items:center;gap:8px;padding:6px;height:34px}
button,input{font:inherit;color:inherit;background:#232c37;border:1px solid #65778c;border-radius:5px;padding:5px 9px}
button{cursor:pointer}button[aria-pressed=true]{background:#cde1fa;color:#121e2b}
input{min-width:0;flex:1}section{padding:8px}form{display:flex;gap:6px}
iframe{display:block;width:100%!important;height:calc(100vh - 46px)!important;border:0}
#result iframe{height:max(380px,calc(100vh - 195px))!important}
p{margin:4px 0 8px}a{color:#a9cdfb}
</style>
<body><nav><button id="world" aria-pressed="true">World AIS</button><button id="fleet" aria-pressed="false">Fleet map · Shyppy</button></nav>
<section hidden id="ships"><p>Enter up to 50 public IMO or MMSI numbers separated by commas. Show fleet sends those IDs to <a href="https://getshyppy.com/vessel-widget" target="_blank" rel="noopener noreferrer">Shyppy</a>. AIS updates every five minutes. Grey positions are over six hours old.</p>
<form id="lookup"><input id="ids" value="${q.get("mmsi")||""}" placeholder="IMO or MMSI" aria-label="Fleet identifiers" maxlength="640" autocomplete="off"><button>Show fleet</button></form>
<p role="status" id="notice"></p><div id="result"></div></section>
<script nonce="${nonce}">
${init}
const makeAddress=(${fleetAddress.toString()});
(()=>{
  const byId=id=>document.getElementById(id);
  const input=byId("ids"),result=byId("result"),notice=byId("notice");
  function reset(){result.replaceChildren();notice.textContent="";}
  input.oninput=reset;
  function toggle(show){
    reset();
    byId("ships").hidden=!show;
    byId("primary").hidden=show;
    byId("world").setAttribute("aria-pressed",String(!show));
    byId("fleet").setAttribute("aria-pressed",String(show));
    if(show) input.focus();
  }
  byId("world").onclick=()=>toggle(false);
  byId("fleet").onclick=()=>toggle(true);
  byId("lookup").onsubmit=event=>{
    event.preventDefault();reset();
    const url=makeAddress(input.value);
    if(!url){notice.textContent="Check the list. Use up to 50 seven-digit IMO or nine-digit vessel MMSI numbers.";return;}
    const map=document.createElement("iframe");
    map.title="Shyppy live fleet positions";
    map.referrerPolicy="no-referrer";
    map.src=url;
    result.append(map);
  };
})();
</script>
<div id="primary"><script id="myshiptrackingscript" src="https://www.myshiptracking.com/js/widgetApi.js" async defer></script></div></body></html>`,{headers:{
    "Content-Type":"text/html; charset=UTF-8","Referrer-Policy":"origin",
    "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-"+nonce+"' https://www.myshiptracking.com; frame-src https://*.myshiptracking.com https://myshiptracking.com https://getshyppy.com; frame-ancestors "+sites.join(" ")+"; base-uri 'none'; form-action 'none'"
  }});
}

export function flightArea(url) {
  const q=url.searchParams;
  if (!q.size) return null;
  if (q.size!==2 || !q.has("lat") || !q.has("lon")) throw Error("Invalid coordinates");
  const coord=(name,max)=>{
    const raw=q.get(name);
    if (!/^-?\d{1,3}(?:\.\d{1,6})?$/.test(raw)||Math.abs(+raw)>max) throw Error("Invalid coordinate");
    return Math.round(+raw*10)/10;
  };
  const lat=coord("lat",90),lon=coord("lon",180);
  return {lat,lon,range:150};
}
const region = {west:17,east:33,south:57,north:67};
const sources = {
  vessels:{ttl:60,url:t=>"https://meri.digitraffic.fi/api/ais/v1/locations?from="+(t-300000)},
  flights:{ttl:200,url:(_,area)=>area?`https://api.adsb.lol/v2/lat/${area.lat}/lon/${area.lon}/dist/150`:"https://api.adsb.lol/v2/lat/60/lon/25/dist/100"},
  trains:{ttl:60,url:()=>"https://rata.digitraffic.fi/api/v1/train-locations/latest/"}
};
function transportId(value,pattern) {
  return (typeof value==="string" || Number.isSafeInteger(value)) && pattern.test(String(value));
}
function trainTimestamp(value) {
  if (typeof value!=="string" ||
      !/^20\d\d-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)) return NaN;
  const time=Date.parse(value),day=value.slice(0,10);
  return Number.isFinite(time) && new Date(day).toISOString().startsWith(day)?time:NaN;
}
function recentPosition(time,now) {
  return Number.isSafeInteger(time) && time>=1e12 && time<=now+5000 && now-time<300000;
}
function positionRecords(kind,data,now) {
  if (!Number.isSafeInteger(now) || !Object.hasOwn(sources,kind)) return null;
  const records=kind==="flights"?data?.ac??data?.aircraft:data?.features??data;
  if (!Array.isArray(records) || records.length>15000) return null;
  if (kind==="flights") {
    if (!Number.isFinite(data.now)) return null;
    const at=data.now>=1e12?data.now:data.now*1000;
    if (!recentPosition(Math.round(at),now)) return null;
  }
  return records;
}
export function positions(kind,data,now,area=null) {
  const records=positionRecords(kind,data,now);
  if (!records) return [];
  const rows=new Map(), conflicts=new Set();
  const circle=kind==="flights"?(area||{lat:60,lon:25,range:100}):null;
  const add = (id,time,lon,lat,extra={}) => {
    if (!recentPosition(time,now) || !Number.isFinite(lon) || !Number.isFinite(lat) ||
        Math.abs(lon)>180 || Math.abs(lat)>90 ||
        (!area && (lon<region.west || lon>region.east || lat<region.south || lat>region.north))) return;
    if(circle) {
      const rad=Math.PI/180;
      const chord=Math.sin((lat-circle.lat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(circle.lat*rad)*Math.sin((lon-circle.lon)*rad/2)**2;
      if(chord>Math.sin(circle.range/3440/2)**2) return;
    }
    // Compare the normalized, displayed fields, including optional AIS speed
    // and course. A conflicting tie stays withheld until a newer observation.
    const item={id,time,lon,lat,...extra}, prior=rows.get(id);
    if(prior && prior.time>=time) {
      if(prior.time===time && JSON.stringify(prior)!==JSON.stringify(item)) conflicts.add(id);
      return;
    }
    conflicts.delete(id);
    rows.set(id,item);
  };
  if (kind==="flights") {
    const at=data.now>=1e12?data.now:data.now*1000;
    for (const a of records) {
      if(typeof a?.flight!=="string") continue;
      const id=a.flight.trim();
      if (!/^[A-Z]{3}\d[A-Z0-9]{0,4}$/.test(id) ||
          (a.dbFlags!==undefined && (!Number.isSafeInteger(a.dbFlags) || a.dbFlags<0 || (a.dbFlags&1))) ||
          !Number.isFinite(a.seen_pos) || a.seen_pos<0) continue;
      add(id,Math.round(at-1000*a.seen_pos),a.lon,a.lat);
    }
  } else for (const row of records) {
    const point=row?.geometry??row?.location;
    if (!Array.isArray(point?.coordinates) || (point.type!==undefined && point.type!=="Point")) continue;
    const [lon,lat]=point.coordinates;
    if (kind==="trains") {
      if (transportId(row.trainNumber,/^\d{1,6}$/))
        add("Train "+row.trainNumber,trainTimestamp(row.timestamp),lon,lat);
    } else {
      const p = row.properties || {}, id = p.mmsi ?? row.mmsi ?? row.id;
      if (transportId(id,/^[2-7]\d{8}$/)) {
        if(row.mmsi!=null && (!transportId(row.mmsi,/^[2-7]\d{8}$/) || String(id)!==String(row.mmsi))) continue;
        const extra={};
        if(Number.isFinite(p.sog)&&p.sog>=0&&p.sog<102.3) extra.knots=p.sog;
        if(Number.isFinite(p.cog)&&p.cog>=0&&p.cog<360) extra.course=p.cog;
        add("MMSI "+id,p.timestampExternal ?? p.timestamp,lon,lat,extra);
      }
    }
  }
  return [...rows.values()].filter(r=>!conflicts.has(r.id)).sort((a,b)=>b.time-a.time).slice(0,1000);
}

// Fintraffic supplies a separate daily window of self-reported AIS particulars.
// ETA is the AIS month/day/hour/minute bit field. It has no year.
export function vesselIndex(data,now) {
  const index=new Map(),conflicts=new Set();
  if (!Array.isArray(data) || data.length>=15000 || !Number.isSafeInteger(now)) return index;
  const clean=(value,max)=>typeof value==="string" && /^[ -~]+$/.test(value) ?
    value.slice(0,max).replace(/[@ ]+$/,"").trim() : "";
  for(const r of data) {
    if(!transportId(r?.mmsi,/^[2-7]\d{8}$/)||!Number.isSafeInteger(r.timestamp)||r.timestamp>now+5000||
      now-r.timestamp>86400000) continue;
    const id=String(r.mmsi),prior=index.get(id);
    if(prior?.updated>r.timestamp) continue;
    const item={updated:r.timestamp,name:clean(r.name,20),destination:clean(r.destination,20),call:clean(r.callSign,7)};
    if(transportId(r.imo,/^[1-9]\d{6}$/)) {
      const imo=String(r.imo);
      const sum=[...imo.slice(0,6)].reduce((total,digit,i)=>total+Number(digit)*(7-i),0);
      if(sum%10===Number(imo[6])) item.imo=imo;
    }
    if(Number.isInteger(r.draught)&&r.draught>0&&r.draught<=255) item.draught=r.draught/10;
    if(Number.isInteger(r.shipType)&&r.shipType>0&&r.shipType<100) item.type=r.shipType;
    if(Number.isInteger(r.eta)&&r.eta>0&&r.eta<1048576) {
      const month=r.eta>>16,day=r.eta>>11&31,hour=r.eta>>6&31,minute=r.eta&63;
      if(month>=1&&month<=12&&day>=1&&day<=new Date(Date.UTC(2000,month,0)).getUTCDate()&&hour<24&&minute<60) {
        const two=n=>String(n).padStart(2,"0");
        item.eta=two(month)+"-"+two(day)+" "+two(hour)+":"+two(minute);
      }
    }
    if(prior?.updated===item.updated) {
      if(JSON.stringify(prior)!==JSON.stringify(item)) conflicts.add(id);
      continue;
    }
    conflicts.delete(id);
    index.set(id,item);
  }
  for(const id of conflicts) index.delete(id);
  return index;
}
// Provider waits are relative to response receipt, not request start.
// Keep cache minimums and fail conservatively on malformed or elapsed dates.
export function trafficRetryUntil(raw,minimumSeconds,received=Date.now()) {
  const value=raw?.trim() || "";
  let until;
  if (/^\d+$/.test(value)) {
    until=received+Number(value)*1000;
  } else {
    const date=new Date(value);
    if (Number.isFinite(date.getTime()) && date.toUTCString()===value) until=date.getTime();
  }
  if (!Number.isSafeInteger(until) || until<=received || until>253402300799999)
    until=received+900000;
  return Math.max(until,received+minimumSeconds*1000);
}

// Enforce the limit on decoded bytes even when a compressed or chunked
// response omits its length. Keep the deadline active through the last byte.
async function transportJson(res,signal,limit) {
  const length=res.headers.get("Content-Length");
  if(!res.body || (length!==null && (!/^\d+$/.test(length) || Number(length)>limit))) {
    res.body?.cancel().catch(()=>{});
    throw new RangeError("Invalid transport body");
  }
  const reader=res.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
  const cancel=()=>reader.cancel().catch(()=>{});
  signal.addEventListener("abort",cancel,{once:true});
  let size=0,text="";
  try {
    while(true) {
      if(signal.aborted) throw signal.reason;
      const {done,value}=await reader.read();
      if(signal.aborted) throw signal.reason;
      if(done) break;
      if((size+=value.byteLength)>limit) throw new RangeError("Transport body too large");
      text+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(text+decoder.decode());
  } catch(error) {
    cancel();
    throw error;
  } finally {
    signal.removeEventListener("abort",cancel);
    reader.releaseLock();
  }
}

function transportWait(res,minimum) {
  const retry=res.headers.get("Retry-After");
  return res.status===429 || (res.status===503 && retry!==null) ?
    trafficRetryUntil(retry,minimum):0;
}

export class GraphiteStore {
  constructor(ctx) { this.db=ctx.storage; }
  async vesselDetails() {
    // Persist only the next permitted check. Voyage particulars stay in memory
    // and a cold start during a wait can still serve the independent positions.
    const now=Date.now();
    if(this.detailUntil>now) return this.details;
    this.detailUntil=now+300000;
    this.details=(async()=>{
      try {
        const held=await this.db.transaction(async txn=>{
          const until=await txn.get("detailUntil");
          if(until>now) return until;
          await txn.put("detailUntil",now+300000);
          return 0;
        });
        if(held) {this.detailUntil=held;return new Map();}
        const signal=AbortSignal.timeout(6500);
        const res=await fetch("https://meri.digitraffic.fi/api/ais/v1/vessels?from="+(now-86400000),
          {headers:{"Digitraffic-User":"Yelsky/Graphite 1.0","Accept-Encoding":"gzip",
            "User-Agent":"YELSKY-Site-Health/1.0","Accept":"application/json"},
            redirect:"manual",signal});
        if(res.status!==200) {
          res.body?.cancel().catch(()=>{});
          const wait=transportWait(res,res.status===429?900:300);
          if(wait) {
            this.detailUntil=Math.max(this.detailUntil,wait);
            await this.db.put("detailUntil",this.detailUntil);
          }
          return new Map();
        }
        return vesselIndex(await transportJson(res,signal,8*1024*1024),Date.now());
      } catch {return new Map();}
    })();
    return this.details;
  }
  async traffic(kind,area) {
    this.pending??=new Map();
    const key=area?"area:"+area.lat+","+area.lon:"cache";
    if(!this.pending.has(key)) this.pending.set(key,this.refresh(kind,area,key).finally(()=>this.pending.delete(key)));
    return this.pending.get(key);
  }
  async reserveFlight(key,cache,now,area) {
    // Charge before the single upstream attempt, including timeouts. The daily
    // count and provider wait cover all centers, including the default region.
    return this.db.transaction(async txn=>{
      const budget=await txn.get("flightBudget")||{reset:0,used:0};
      const nextDay=(Math.floor(now/86400000)+1)*86400000;
      if(!Number.isSafeInteger(budget.reset) || !Number.isSafeInteger(budget.used) || budget.used<0)
        return {status:"flight-quota",until:nextDay};
      if(budget.reset<=now) {budget.reset=nextDay;budget.used=0;}
      if(budget.used>=480 || budget.until>now) {
        const daily=budget.used>=480?budget.reset:0;
        return {status:daily?"flight-quota":budget.holdStatus||"flight-quota",
          until:Math.max(budget.until||0,daily)};
      }
      // A payload can be displaced before its minimum interval expires.
      // Retain the rounded center deadline only, pruning it on the next reservation.
      const recent=Object.fromEntries(Object.entries(budget.recent||{}).filter(([,until])=>until>now));
      if(recent[key]) return {status:"pending",until:recent[key]};
      recent[key]=cache.until;
      budget.recent=recent;
      budget.used++;
      if(area) {
        cache.slot="slot"+budget.used%48;
        cache.reservation=budget.reset+"/"+budget.used;
        const old=await txn.get(cache.slot);
        if(old && old!==key) {
          const previous=await txn.get(old);
          // Another slot may already own a newer result for this center.
          if(!previous?.slot || previous.slot===cache.slot) await txn.delete(old);
        }
        await txn.put(cache.slot,key);
      }
      await txn.put("flightBudget",budget);
      await txn.put(key,{...cache});
      return null;
    });
  }
  async refresh(kind,area,key) {
    const now=Date.now(), source=sources[kind];
    const prior=await this.db.get(key);
    if(prior?.until>now && prior.status) {
      if(kind==="flights" && !prior.payload) {
        const budget=await this.db.get("flightBudget");
        const until=Math.max(budget?.until||0,budget?.used>=480?budget.reset:0);
        if(until>prior.until) return {...prior,until};
      }
      return prior;
    }
    const cache={until:now+source.ttl*1000,payload:null,status:"pending"};
    if(kind==="flights") {
      const held=await this.reserveFlight(key,cache,now,area);
      if(held) return held;
    } else {
      const held=await this.db.transaction(async txn=>{
        const prior=await txn.get("hold:"+kind);
        if(prior?.until>now) return prior;
        await txn.put("hold:"+kind,{status:"pending",until:cache.until});
        await txn.put(key,{...cache});
        return null;
      });
      if(held) return held;
    }
    const signal=AbortSignal.timeout(15000);
    try {
      const res=await fetch(source.url(now,area),{redirect:"manual",signal,
        headers:{"Digitraffic-User":"Yelsky/Graphite 1.0","User-Agent":"YELSKY-Site-Health/1.0",
          "Accept-Encoding":"gzip","Accept":"application/json","Cache-Control":"no-cache"}});
      cache.status="http-"+res.status;
      if(res.status!==200) {
        res.body?.cancel().catch(()=>{});
        const wait=transportWait(res,source.ttl);
        if(wait) {
          cache.until=wait;
          if(kind==="flights") {
            await this.db.transaction(async txn=>{
              const budget=await txn.get("flightBudget");
              // Other centers can finish in either order. Never shorten a hold.
              if(budget.until>wait) cache.until=budget.until;
              else await txn.put("flightBudget",{...budget,until:wait,
                holdStatus:res.status===429?"flight-quota":"http-503"});
            });
          } else await this.db.put("hold:"+kind,{status:cache.status,until:wait});
        }
      } else {
        const dataset=await transportJson(res,signal,4*1024*1024),retrieved=Date.now();
        if(!positionRecords(kind,dataset,retrieved)) throw new RangeError("Invalid position records");
        const rows=positions(kind,dataset,retrieved,area);
        cache.status=rows.length?"ok":"no-recent-data";
        if(rows.length || (area && Array.isArray(dataset.ac)))
          cache.payload={kind,rows,region:area||region,retrieved,interval:source.ttl};
      }
    } catch(error) {
      cache.status=signal.aborted || ["AbortError","TimeoutError"].includes(error?.name)?"timeout":
        error instanceof SyntaxError?"invalid-json":error instanceof RangeError?"invalid-receipt":"feed-error";
    }
    if(area) {
      // A slow response cannot recreate a displaced cache entry.
      await this.db.transaction(async txn=>{
        if((await txn.get(key))?.reservation===cache.reservation) await txn.put(key,cache);
      });
    } else await this.db.put(key,cache);
    return cache;
  }
  async fetch(req) {
    const kind = new URL(req.url).pathname.slice(1);
    if (Object.hasOwn(sources,kind)) {
      let area;
      try {area=kind==="flights"?flightArea(new URL(req.url)):null;}
      catch {return response(400);}
      const data=await this.traffic(kind,area);
      if(!data.payload) {
        const seconds=Math.ceil((data.until-Date.now())/1000);
        return new Response(null,{status:503,headers:{"X-Feed-Status":data.status,
          ...(seconds>0?{"Retry-After":String(seconds)}:{})}});
      }
      const details=kind==="vessels"?await this.vesselDetails():null;
      const now=Date.now();
      // Recheck age on cache hits and after the optional particulars lookup.
      const rows=data.payload.rows.filter(r=>recentPosition(r.time,now)).map(r=>{
        const ship=details?.get(r.id.slice(5));
        return ship && now-ship.updated<=86400000 && ship.updated<=now+5000 ? {...r,ship} : r;
      });
      return Response.json({...data.payload,rows});
    }
    // A random bearer selects a single vault. Neither the pairing key nor plaintext
    // is sent here. The object ID is derived by the front Worker, never by clients.
    if (req.method==="GET") {
      const item = await this.db.get("sealed");
      return item ? Response.json(item) : response(404);
    }
    const revision=req.headers.get("If-Match");
    if (!/^"(0|[1-9]\d{0,9})"$/.test(revision)) return response(428);
    let box;
    if(req.method==="PUT") {
      if (!(Number(req.headers.get("Content-Length"))>0 && +req.headers.get("Content-Length")<=900000))
        return response(413);
      box=await req.text();
      if (!/^[a-zA-Z0-9_-]{40,900000}$/.test(box)) return response(400);
    }
    return this.db.transaction(async txn=>{
      const item = await txn.get("sealed");
      if (revision!=='"'+(item?.revision||0)+'"') return response(409);
      if (req.method==="DELETE") {
        await txn.delete("sealed");
        return response(204);
      }
      const next=(item?.revision||0)+1;
      await txn.put("sealed",{revision:next,box});
      return Response.json({revision:next});
    });
  }
}
export default {
  async fetch(req,env) {
    const url=new URL(req.url), kind=url.pathname.slice(1);
    if(kind==="board" && req.method==="GET") return board(url);
    if(kind==="maritime" && req.method==="GET") return maritimeMap(url);
    if (kind==="market" && req.method==="GET") return market(url);
    const origin=req.headers.get("Origin");
    const vault=kind==="vault";
    if (!sites.includes(origin) || (!vault && !Object.hasOwn(sources,kind))) return response(403);
    const headers={"Access-Control-Allow-Origin":origin,"Vary":"Origin","Cache-Control":"no-store",
      "X-Content-Type-Options":"nosniff","Access-Control-Allow-Headers":"Authorization, If-Match, Content-Type","Access-Control-Expose-Headers":"X-Feed-Status, Retry-After",
      "Access-Control-Allow-Methods":vault?"GET, PUT, DELETE":"GET"};
    if(req.method==="OPTIONS") return new Response(null,{status:204,headers});
    if (!["GET",...(vault?["PUT","DELETE"]:[])].includes(req.method)) return response(405);
    if (!(await env.LIMIT.limit({key:req.headers.get("CF-Connecting-IP")||"unknown"})).success)
      return new Response(null,{status:429,headers});
    let name=kind;
    if (vault) {
      const auth=req.headers.get("Authorization");
      if(!/^Bearer [a-zA-Z0-9_-]{43}$/.test(auth)) return response(401);
      const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(auth));
      name="vault/"+Array.from(new Uint8Array(digest)).join("-");
    }
    const stub=env.STORE.get(env.STORE.idFromName(name));
    const clean = new Request(req);
    clean.headers.delete("Authorization");
    const result=await stub.fetch(clean);
    if (!vault && result.status===503) {
      headers["X-Feed-Status"]=result.headers.get("X-Feed-Status");
      if(result.headers.has("Retry-After")) headers["Retry-After"]=result.headers.get("Retry-After");
    }
    return new Response(result.body,{status:result.status,headers:{...headers,"Content-Type":"application/json"}});
  }
};
