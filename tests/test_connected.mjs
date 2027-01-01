import assert from "node:assert/strict";
import worker, {positions,market,GraphiteStore,trafficRetryUntil} from "../cloudflare/connected.mjs";
const now=Date.now();
const ship={geometry:{coordinates:[25,60]},properties:{mmsi:230123456,timestampExternal:now}};
const vessels=(...features)=>positions("vessels",{features},now);
assert.equal(vessels(ship,ship).length,1);
for (const [age,expected] of [[299999,1],[300000,0],[300001,0]]) {
  const record={...ship,properties:{...ship.properties,timestampExternal:now-age}};
  assert.equal(vessels(record).length,expected);
}
assert.deepEqual(vessels({...ship,geometry:{coordinates:[500,60]}},
  {...ship,properties:{...ship.properties,timestampExternal:now-301000}},
  {...ship,properties:{...ship.properties,timestampExternal:now+10000}}),[]);
const flight={flight:"FIN123 ",seen_pos:1,lon:25,lat:60};
assert.deepEqual(positions("flights",{now:now/1000,ac:[flight,{...flight,dbFlags:1,flight:"MIL123"},
  {...flight,flight:"N123"}, {...flight,flight:"FIN555",seen_pos:900}]},now),
  [{id:"FIN123",time:now-1000,lon:25,lat:60}]);
assert.equal(positions("trains",[{...ship,trainNumber:1234,timestamp:new Date(now).toISOString()}],now).length,1);
const widget=query=>market(new URL("https://example.org/market?"+query));
assert.equal(widget("view=quote&symbol=NASDAQ:MSFT%3C").status,400);
assert.equal(widget("view=quote&symbol=null").status,400);
assert.match(await widget("view=quote&symbol=NASDAQ:MSFT").text(),/embed-widget-symbol-info/);
assert.match(await widget("view=news").text(),/embed-widget-timeline/);
const origin="https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev";
const db=new Map();
db.put=db.set;
db.transaction=fn=>fn(db);
const store = new GraphiteStore({storage:db});
const env={LIMIT:{limit:()=>({success:true})},STORE:{idFromName:x=>x,get:()=>store}};
const call=async(method,revision,body,auth="Bearer "+"a".repeat(43),site=origin)=>{
  const headers={Origin:site,Authorization:auth,"If-Match":'"'+revision+'"',"Content-Length":String(body?.length||0)};
  return worker.fetch(new Request("https://example.org/vault",{method,body,headers}),env);
};
assert.equal((await call("GET",0,undefined,"")).status,401);
assert.equal((await call("GET",0,undefined,"Bearer "+"a".repeat(43),"https://bad.invalid")).status,403);
assert.equal((await call("GET")).status,404);
assert.equal((await call("PUT",0,"wrong")).status,400);
assert.equal((await call("PUT",0,"z".repeat(50))).status,200);
assert.equal((await call("PUT",0,"k".repeat(50))).status,409);
assert.equal((await call("GET")).status,200);
assert.equal((await call("DELETE",0)).status,409);
assert.equal((await call("DELETE",1)).status,204);
assert.equal((await call("GET")).status,404);
console.log("Connected Worker validation, freshness, origin, revision and delete checks passed");
const train={location:{type:"Point",coordinates:[24.94,60.17]},timestamp:new Date(now).toISOString(),trainNumber:46};
assert.equal(positions("trains",[train],now)[0].id,"Train 46");
const upstream=globalThis.fetch;
let calls=0;
globalThis.fetch=async(url,options)=>{
  calls++;
  assert.match(options.headers["Accept-Encoding"],/gzip/);
  assert.equal(options.redirect,"manual");
  return Response.json([train]);
};
const traffic=new Request("https://example.org/trains");
const clock=Date.now;
try {
  // Start the fake clock before the first reservation. Otherwise a slow
  // startup shifts the 60-second hold relative to the simulated deadline.
  Date.now=()=>now;
  const [r1,r2]=await Promise.all([store.fetch(traffic),store.fetch(traffic)]);
  assert.equal((await r1.json()).rows.length,1);
  assert.equal((await r2.json()).rows.length,1);
  assert.equal((await store.fetch(traffic)).status,200);
  assert.equal(calls,1);
  db.delete("cache");
  Date.now=()=>now+59999;
  const pendingTrain=await store.fetch(traffic);
  assert.equal(pendingTrain.headers.get("X-Feed-Status"),"pending");
  assert.equal(pendingTrain.headers.get("Retry-After"),"1");
  assert.equal(calls,1);
  Date.now=()=>now+60000;
  globalThis.fetch=async()=>new Response(null,{status:429,headers:{"Retry-After":"400"}});
  const busy=await store.fetch(traffic);
  assert.equal(busy.status,503);
  assert.equal(busy.headers.get("X-Feed-Status"),"http-429");
  assert.equal(db.get("cache").until-Date.now(),400000);
  db.delete("cache");
  let redirects=0;
  globalThis.fetch=async()=>{
    redirects++;
    return new Response(null,{status:302,headers:{Location:"https://example.invalid/"}});
  };
  const restarted=new GraphiteStore({storage:db});
  const heldTrain=await restarted.fetch(traffic);
  assert.equal(heldTrain.headers.get("X-Feed-Status"),"http-429");
  assert.equal(redirects,0);
  Date.now=()=>now+459999;
  const lastHeld=await restarted.fetch(traffic);
  assert.equal(lastHeld.headers.get("X-Feed-Status"),"http-429");
  assert.equal(lastHeld.headers.get("Retry-After"),"1");
  assert.equal(redirects,0);
  Date.now=()=>now+460000;
  const redirected=await restarted.fetch(traffic);
  assert.equal(redirected.status,503);
  assert.equal(redirected.headers.get("X-Feed-Status"),"http-302");
  assert.equal(redirects,1);
} finally {Date.now=clock;}
globalThis.fetch=upstream;
console.log("Geographic train positions, compression, request coalescing, cache and rate limits passed");
const {flightArea}=await import("../cloudflare/connected.mjs");
const center=query=>flightArea(new URL("https://example.org/flights?"+query));
assert.deepEqual(center("lat=-33.91&lon=151.21"),{lat:-33.9,lon:151.2,range:150});
for(const invalid of ["lat=4","lat=91&lon=42","lat=NaN&lon=100","lat=1&lon=180.1","lat=2&lon=https://bad"])
  assert.throws(()=>center(invalid));
const atLine={...flight,lat:-16,lon:-179.9};
assert.equal(positions("flights",{now,ac:[flight,atLine]},now,center("lat=-16&lon=179.6")).length,1);
assert.equal(positions("flights",{now,ac:[flight,atLine]},now,center("lat=-30&lon=155")).length,0);
db.delete("cache");
globalThis.fetch=async url=>{
  assert.equal(url,"https://api.adsb.lol/v2/lat/-16/lon/179.6/dist/150");
  return Response.json({now,ac:[atLine]});
};
const req=new Request("https://example.org/flights?lat=-16&lon=179.6");
assert.equal((await (await store.fetch(req)).json()).rows.length,1);
db.set("flightBudget",{used:480,reset:now+300000});
assert.equal((await store.fetch(req)).status,200);
const exhausted=await store.fetch(new Request("https://example.org/flights?lat=0&lon=0"));
assert.equal(exhausted.headers.get("X-Feed-Status"),"flight-quota");
assert.ok(+exhausted.headers.get("Retry-After")>0);
db.delete("flightBudget");
globalThis.fetch=async()=>new Response(null,{status:429,headers:{"Retry-After":"222"}});
const busyFlight=await worker.fetch(new Request("https://example.org/flights?lat=0&lon=0",{headers:{Origin:origin}}),env);
assert.equal(busyFlight.headers.get("X-Feed-Status"),"http-429");
assert.ok(+busyFlight.headers.get("Retry-After")>220);
assert.match(busyFlight.headers.get("Access-Control-Expose-Headers"),/Retry-After/);
const elsewhere=await store.fetch(new Request("https://example.org/flights?lat=0&lon=1"));
assert.equal(elsewhere.headers.get("X-Feed-Status"),"flight-quota");
assert.ok(+elsewhere.headers.get("Retry-After")>220);
const received=Date.parse("2026-12-19T19:00:00.000Z");
const hour=new Date(received+3600000).toUTCString();
assert.equal(trafficRetryUntil(hour,200,received),received+3600000);
assert.equal(trafficRetryUntil("0250",200,received),received+250000);
assert.equal(trafficRetryUntil("10",200,received),received+200000);
for (const value of [null,"0","-1","1e6","Infinity","not a date","2028-12-01","9".repeat(40),
                      new Date(received-1000).toUTCString()])
  assert.equal(trafficRetryUntil(value,200,received),received+900000);

// Two in-flight areas can encounter different deadlines. Replay both orders.
for (const longFirst of [true,false]) {
  db.clear();
  const pending=[];
  globalThis.fetch=()=>{
    if (pending.length>=2) {
      pending.push(null);
      throw Error("Unexpected provider call during hold");
    }
    return new Promise(resolve=>pending.push(resolve));
  };
  const flightAt=lon=>store.fetch(new Request("https://example.org/flights?lat=1&lon="+lon));
  // The Map mock does not serialize transactions like Durable Objects.
  // Allow each budget reservation to finish while both HTTP calls stay pending.
  const first=flightAt(5);
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(pending.length,1);
  const second=flightAt(6);
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(pending.length,2);
  const through=Math.floor(Date.now()/1000)*1000+3600000;
  const long=new Date(through).toUTCString();
  const busy=value=>new Response(null,{status:429,headers:{"Retry-After":value}});
  pending[0](busy(longFirst?long:"260"));
  await first;
  pending[1](busy(longFirst?"260":long));
  await second;
  assert.equal(db.get("flightBudget").until,through);
  assert.equal(db.get("flightBudget").used,2);
  for (const lon of [5,6,7]) {
    const held=await flightAt(lon);
    assert.equal(held.status,503);
    assert.ok(Number(held.headers.get("Retry-After"))>=3590);
  }
  assert.equal(pending.length,2);
}
db.clear();
globalThis.fetch=upstream;
console.log("Provider dates, numeric waits and simultaneous flight limits passed");
console.log("Worldwide flight bounds, date line, provider host, area isolation and shared quota passed");
const {board}=await import("../cloudflare/connected.mjs");
const panel=query=>board(new URL("https://example.test/board?"+query));
assert.equal(panel("view=__proto__").status,400);
assert.equal(panel("view=chart&symbol=NASDAQ:MSFT%3C").status,400);
assert.equal(panel("view=crypto&symbol=NASDAQ:MSFT").status,400);
for(const view of ["stocks","sectors","fx","crypto","chart","calendar"]) {
  const r=panel("view="+view);
  assert.equal(r.status,200);
  assert.match(r.headers.get("Content-Security-Policy"),/frame-ancestors/);
  assert.match(await r.text(),/by TradingView/);
}
assert.match(await panel("view=chart&symbol=NYSE:IBM").text(),/NYSE:IBM/);
console.log("Six board views, chart identity, CSP, attribution and input checks passed");
const {maritimeMap,vesselIndex}=await import("../cloudflare/connected.mjs");
const maritime=query=>maritimeMap(new URL("https://example.org/maritime?"+query));
for(const bad of ["lon=0","lat=4&lon=900","lat=0&lon=%3C","mmsi=123","mmsi=230123456&lon=1","mmsi=230123456%3C"])
  assert.equal(maritime(bad).status,400);
const port=maritime("lat=1.2928&lon=103.7221");
const html=await port.text();
assert.match(html,/mst_lat=1.2928,mst_lng=103.7221,mst_zoom=10/);
assert.ok(port.headers.get("Content-Security-Policy").includes("nonce-"+html.match(/nonce="([^"]+)"/)[1]));
assert.match(await maritime("mmsi=230123456").text(),/mst_mmsi=230123456/);
const data={mmsi:230123456,timestamp:now-5000,name:"TEST@@@@ ",draught:68,eta:(12<<16)+(31<<11)+(8<<6)+15,
  destination:"TEST PORT",imo:9543756,callSign:"TRY",shipType:70};
const index=vesselIndex([data,{...data,timestamp:now-8000,name:"OLDER"},{...data,mmsi:230000000,timestamp:now-90000000}],now);
assert.equal(index.size,1);
assert.deepEqual(index.get("230123456"),{name:"TEST",updated:now-5000,destination:"TEST PORT",call:"TRY",imo:"9543756",type:70,draught:6.8,eta:"12-31 08:15"});
const missing=vesselIndex([{...data,draught:0,eta:0,imo:0}],now).get("230123456");
assert.ok(!missing.eta&&!missing.draught&&!missing.imo);
db.delete("cache");
let details=0;
globalThis.fetch=async url=>{
  if(url.includes("/vessels?")) {details++;return Response.json([data]);}
  return Response.json({features:[{...ship,properties:{...ship.properties,sog:0,cog:360}}]});
};
const ocean=new Request("https://example.org/vessels");
for(let i=0;i<2;i++) {
  const [r]=(await (await store.fetch(ocean)).json()).rows;
  assert.equal(r.ship.name,"TEST");
  assert.equal(r.knots,0);
  assert.equal(r.course,undefined);
}
assert.equal(details,1);
store.detailUntil=0;
db.delete("detailUntil");
globalThis.fetch=async()=>{details++;return new Response(null,{status:503});};
const [basic]=(await (await store.fetch(ocean)).json()).rows;
assert.ok(!basic.ship&&basic.id==="MMSI 230123456");
assert.equal(details,2);
globalThis.fetch=upstream;
console.log("World AIS port and identity validation, vessel join, recency, ETA, draught, zero speed and independent fallback passed");
const {fleetAddress}=await import("../cloudflare/connected.mjs");
assert.match(await maritime("").text(),/mst_lat=20,mst_lng=10,mst_zoom=2/);
assert.equal(fleetAddress("9332999,230123456 9332999"),"https://getshyppy.com/widget/fleet?imo=9332999&mmsi=230123456");
for(const value of ["","999","999999999","230123456&title=x","9332999<script>",Array.from({length:51},(_,i)=>1000000+i).join(",")])
  assert.equal(fleetAddress(value),"");
console.log("Explicit world overview, mixed fleet, duplicate removal, malformed identifiers and 50-vessel limit passed");
