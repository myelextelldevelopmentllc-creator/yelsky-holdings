import assert from "node:assert/strict";
import worker, {positions,market,GraphiteStore} from "../cloudflare/connected.mjs";
const now=Date.now();
const ship={geometry:{coordinates:[25,60]},properties:{mmsi:230123456,timestampExternal:now}};
const vessels=(...features)=>positions("vessels",{features},now);
assert.equal(vessels(ship,ship).length,1);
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
