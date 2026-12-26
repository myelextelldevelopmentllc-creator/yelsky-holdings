import assert from "node:assert/strict";
import test from "node:test";
import worker,{GraphiteStore,positions,vesselIndex} from "../cloudflare/connected.mjs";

// Durable storage returns copies and serializes transactions. A fresh store
// simulates object eviction without erasing durable data.
class Storage {
  data=new Map();
  tail=Promise.resolve();
  get(key) {return structuredClone(this.data.get(key));}
  put(key,value) {this.data.set(key,structuredClone(value));}
  delete(key) {this.data.delete(key);}
  transaction(fn) {
    const result=this.tail.then(()=>fn(this));
    this.tail=result.catch(()=>{});
    return result;
  }
}
const instant=Date.parse("2026-03-01T00:00:00.000Z");
const request=path=>new Request("https://example.test/"+path);
const center=lon=>"flights?lat=0&lon="+lon;
const train={location:{coordinates:[25,60]},timestamp:new Date(instant).toISOString(),trainNumber:46};
const ship={geometry:{coordinates:[25,60]},properties:{mmsi:230123456,timestampExternal:instant}};
const flight={flight:"FIN123 ",lat:60,lon:25,seen_pos:0};
function fixture(t,reply) {
  const storage=new Storage(),state={storage,now:instant,calls:[]};
  state.restart=()=>{state.store=new GraphiteStore({storage});};
  state.restart();
  state.read=path=>state.store.fetch(request(path));
  t.mock.method(Date,"now",()=>state.now);
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    state.calls.push({url,options});
    return reply(url,options,state);
  });
  return state;
}
const assertHeld=(res,status,seconds)=>{
  assert.equal(res.status,503);
  assert.equal(res.headers.get("X-Feed-Status"),status);
  assert.equal(res.headers.get("Retry-After"),String(seconds));
};
const unavailable=(seconds,status=429)=>new Response("private upstream details",{
  status,headers:{"Retry-After":String(seconds)}});
const emptyArea=now=>Response.json({now,ac:[]});

test("position timestamps, flags and IDs cannot be coerced or repaired",()=>{
  const aircraft=(changes,now=instant)=>positions("flights",{now,ac:[{...flight,...changes}]},instant);
  for(const invalid of [{flight:["FIN123"]},{dbFlags:1},{dbFlags:"1"},{dbFlags:-1},{dbFlags:false},
      {seen_pos:"0"},{seen_pos:-1},{seen_pos:300},{lat:66},{lon:32}])
    assert.deepEqual(aircraft(invalid),[]);
  for(const now of [String(instant),instant+5001,NaN]) assert.deepEqual(aircraft({seen_pos:6},now),[]);
  assert.equal(aircraft({seen_pos:2.4},instant/1000)[0].time,instant-2400);
  for(const invalid of [{trainNumber:[46]},{timestamp:"2026-02-29T00:00:00Z"},
      {timestamp:"2026-02-28T24:00:00Z"},{timestamp:"2026-03-01T00:00:00"},
      {location:{type:"LineString",coordinates:[25,60]}}])
    assert.deepEqual(positions("trains",[{...train,...invalid}],instant),[]);
  assert.equal(positions("trains",[{...train,timestamp:"2026-03-01T02:00:00+02:00"}],instant).length,1);
  for(const changes of [{mmsi:[230123456]},{timestampExternal:instant+.5},{timestampExternal:instant+5001}])
    assert.deepEqual(positions("vessels",[{...ship,properties:{...ship.properties,...changes}}],instant),[]);
  assert.deepEqual(positions("vessels",[{...ship,mmsi:230123457}],instant),[]);
});

test("equal-time collisions are ambiguous until a later position or detail arrives",()=>{
  const conflict={...ship,geometry:{coordinates:[26,60]}};
  for(const pair of [[ship,conflict],[conflict,ship]]) {
    assert.equal(positions("vessels",[...pair,ship],instant).length,0);
    const fresh={...ship,properties:{...ship.properties,timestampExternal:instant+1}};
    assert.equal(positions("vessels",[...pair,fresh],instant)[0].time,instant+1);
  }
  const record={mmsi:230123456,timestamp:instant,name:"TEST",imo:9543756};
  const other={...record,name:"OTHER"};
  assert.equal(vesselIndex([record,other],instant).size,0);
  assert.equal(vesselIndex([record,other,{...record,timestamp:instant+1}],instant).get("230123456").name,"TEST");
  for(const imo of [9543755,[9543756]])
    assert.equal(vesselIndex([{...record,imo}],instant).get("230123456").imo,undefined);
  assert.equal(vesselIndex([{...record,mmsi:[230123456]}],instant).size,0);
});

test("equal-time displayed claims cannot depend on provider order",()=>{
  const observations=(kind,rows)=>positions(kind,kind==="flights"?{now:instant,ac:rows}:rows,instant);
  const vessel=changes=>({...ship,properties:{...ship.properties,...changes}});
  const moving=vessel({sog:0,cog:120});
  for(const [kind,first,second] of [
    ["vessels",moving,vessel({sog:4,cog:120})],
    ["vessels",moving,vessel({sog:0,cog:121})],
    ["vessels",moving,vessel({cog:120})],
    ["vessels",moving,vessel({sog:0})],
    ["trains",train,{...train,location:{coordinates:[25,61]}}],
    ["flights",flight,{...flight,flight:"FIN123",lon:26}]
  ]) {
    assert.equal(observations(kind,[first,first]).length,1);
    for(const pair of [[first,second],[second,first]])
      assert.deepEqual(observations(kind,[...pair,first]),[]);
  }
  const later=vessel({sog:5,cog:123,timestampExternal:instant+1});
  const rows=observations("vessels",[moving,ship,later,moving]);
  assert.deepEqual(rows,[{id:"MMSI 230123456",time:instant+1,lon:25,lat:60,knots:5,course:123}]);
});

test("streaming caps cover announced and unannounced bytes and keep partial data private",async t=>{
  let cancelled=0,announced=true;
  const state=fixture(t,()=>new Response(new ReadableStream({
    pull(controller) {controller.enqueue(new Uint8Array(1024*1024));},
    cancel(){cancelled++;}
  }),{headers:announced?{"Content-Length":String(30*1024*1024)}:{}}));
  for (const next of [true,false]) {
    announced=next;
    const res=await state.read("trains");
    assertHeld(res,"invalid-receipt",60);
    assert.equal(await res.text(),"");
    state.now+=60000;
  }
  assert.equal(cancelled,2);
  assert.equal(state.calls.length,2);
});

test("deadline covers a stalled response body after headers arrive",async t=>{
  const controller=new AbortController();
  let cancelled=false;
  t.mock.method(AbortSignal,"timeout",()=>controller.signal);
  const state=fixture(t,()=>new Response(new ReadableStream({
    start(c){c.enqueue(new TextEncoder().encode("["));},
    cancel(){cancelled=true;}
  })));
  const pending=state.read("trains");
  await new Promise(resolve=>setImmediate(resolve));
  controller.abort();
  assertHeld(await pending,"timeout",60);
  assert.equal(cancelled,true);
  assert.equal(state.calls.length,1);
});

test("vessel detail failures keep the position and wait across cold starts",async t=>{
  let attempts=0;
  const state=fixture(t,(url,options,s)=>{
    if(url.includes("/vessels?")) {
      attempts++;
      if(attempts===1) return unavailable(1200);
      return Response.json([{mmsi:230123456,timestamp:s.now,name:"FIXTURE"}]);
    }
    return Response.json({features:[{...ship,properties:{...ship.properties,timestampExternal:s.now}}]});
  });
  const first=async()=> (await (await state.read("vessels")).json()).rows[0];
  assert.equal((await first()).ship,undefined);
  state.now+=1199999;
  state.restart();
  assert.equal((await first()).ship,undefined);
  assert.equal(attempts,1);
  state.now++;
  state.restart();
  assert.equal((await first()).ship.name,"FIXTURE");
  assert.equal(attempts,2);
  assert.ok(!JSON.stringify([...state.storage.data]).includes("FIXTURE"));
  state.restart();
  assert.equal((await first()).ship,undefined);
  assert.equal(attempts,2);
});

test("cache hits expire individual five-minute-old rows without a provider retry",async t=>{
  const state=fixture(t,()=>Response.json([{...train,timestamp:new Date(instant-299999).toISOString()}]));
  assert.equal((await (await state.read("trains")).json()).rows.length,1);
  state.now++;
  assert.equal((await (await state.read("trains")).json()).rows.length,0);
  assert.equal(state.calls.length,1);
});

test("the shared allowance counts failed requests, coalesces duplicates and resets at UTC midnight",async t=>{
  const state=fixture(t,()=>{throw Error("provider failure");});
  state.storage.put("flightBudget",{used:479,reset:instant+86400000});
  const results=await Promise.all([state.read(center(1)),state.read(center(1)),state.read("flights")]);
  assert.equal(state.calls.length,1);
  assert.equal(state.storage.get("flightBudget").used,480);
  assert.equal(results[0].headers.get("X-Feed-Status"),"feed-error");
  assert.equal(results[1].headers.get("X-Feed-Status"),"feed-error");
  assertHeld(results[2],"flight-quota",86400);
  state.restart();
  state.now+=86399999;
  assertHeld(await state.read(center(2)),"flight-quota",1);
  assert.equal(state.calls.length,1);
  state.now++;
  await state.read(center(2));
  assert.equal(state.calls.length,2);
  assert.equal(state.storage.get("flightBudget").used,1);
});

test("a provider wait survives the reset, cold start and payload eviction across all centers",async t=>{
  const state=fixture(t,()=>unavailable(600));
  state.now=instant+86399000;
  assertHeld(await state.read(center(1)),"http-429",600);
  state.storage.delete("area:0,1");
  state.restart();
  state.now+=1001;
  for(const path of [center(1),center(2),"flights"]) assertHeld(await state.read(path),"flight-quota",599);
  assert.equal(state.calls.length,1);
  state.now+=598999;
  assertHeld(await state.read("flights"),"http-429",600);
  assert.equal(state.calls.length,2);
  assert.equal(state.storage.get("flightBudget").used,1);
});

test("an out-of-order flight cannot revive an evicted entry or spend the same center twice",async t=>{
  let release;
  const state=fixture(t,(_url,_options,s)=>s.calls.length===1?
    new Promise(resolve=>{release=resolve;}):emptyArea(s.now));
  const slow=state.read(center(0));
  await new Promise(resolve=>setImmediate(resolve));
  for(let lon=1;lon<=48;lon++) assert.equal((await state.read(center(lon))).status,200);
  release(emptyArea(state.now));
  assert.equal((await slow).status,200);
  assert.equal([...state.storage.data.keys()].filter(key=>key.startsWith("area:")).length,48);
  assert.equal(state.storage.get("area:0,0"),undefined);
  state.restart();
  assertHeld(await state.read(center(0)),"pending",200);
  assert.equal(state.calls.length,49);
  state.now+=200000;
  assert.equal((await state.read(center(0))).status,200);
  assert.equal(state.storage.get("flightBudget").used,50);
});

test("front Worker retains origin, method, region and IP limits before provider access",async t=>{
  const state=fixture(t,()=>unavailable(900,503));
  const origin="https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev";
  let enabled=false;
  const env={LIMIT:{limit:()=>({success:enabled})},STORE:{idFromName:x=>x,get:()=>state.store}};
  const call=(path,site=origin,method="GET")=>worker.fetch(new Request("https://example.test/"+path,
    {method,headers:{Origin:site,Authorization:"ignored fixture"}}),env);
  assert.equal((await call("flights","https://wrong.test")).status,403);
  assert.equal((await call("flights",origin,"POST")).status,405);
  assert.equal((await call("flights")).status,429);
  enabled=true;
  for(const query of ["lat=1&lon=2&lon=3","lat=91&lon=3","source=other"])
    assert.equal((await call("flights?"+query)).status,400);
  assert.equal(state.calls.length,0);
  assertHeld(await call(center(0)),"http-503",900);
  state.restart();
  const res=await call(center(4));
  assertHeld(res,"http-503",900);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"),origin);
  assert.equal(await res.text(),"");
  assert.equal(state.calls.length,1);
  const [{url,options}]=state.calls;
  assert.equal(url,"https://api.adsb.lol/v2/lat/0/lon/0/dist/150");
  assert.equal(options.redirect,"manual");
  assert.equal(new Headers(options.headers).has("Authorization"),false);
});

test("rail and vessel holds survive a cache miss without another metadata request",async t=>{
  const state=fixture(t,()=>new Response("{", {headers:{"Content-Type":"application/json"}}));
  for (const kind of ["trains","vessels"]) {
    state.storage.delete("cache");
    assertHeld(await state.read(kind),"invalid-json",60);
    state.storage.delete("cache");
    state.restart();
    assertHeld(await state.read(kind),"pending",60);
  }
  assert.equal(state.calls.length,2);
  assert.equal(state.calls.some(call=>call.url.includes("/vessels?")),false);
});

test("a stale slot cannot evict a newer reservation of the same center",async t=>{
  const state=fixture(t,(_url,_options,s)=>emptyArea(s.now));
  await state.read(center(0));
  state.now+=200000;
  await state.read(center(0));
  for(let lon=1;lon<=47;lon++) await state.read(center(lon));
  state.restart();
  assert.equal((await state.read(center(0))).status,200);
  assert.equal(state.calls.length,49);
  assert.equal([...state.storage.data.keys()].filter(key=>key.startsWith("area:")).length,48);
});

test("vessel detail bytes are bounded independently of the positions",async t=>{
  let cancelled=false;
  const state=fixture(t,url=>url.includes("/vessels?")?
    new Response(new ReadableStream({cancel(){cancelled=true;}}),{headers:{"Content-Length":"10000000"}}):
    Response.json({features:[ship]}));
  const result=await (await state.read("vessels")).json();
  assert.equal(cancelled,true);
  assert.equal(result.rows[0].id,"MMSI 230123456");
  assert.equal(result.rows[0].ship,undefined);
  assert.equal(state.calls.length,2);
});
