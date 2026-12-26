const assert=require("node:assert/strict");
const fs=require("node:fs");
const source=fs.readFileSync("research/connected.js","utf8");
const start=source.indexOf("function transportRows");
const end=source.indexOf("function paint",start);
assert(start>=0 && end>start);
const retry=source.slice(source.indexOf("function flightRetryDeadline("),source.indexOf("function initTraffic("));
const {transportRows:rows,safeUtc,normalizeTransportReceipt:receipt,updateVesselTrails:update,pruneVesselTrails:prune,trafficFailure:failure,recentMotion}=
  Function(retry+source.slice(start,end)+
    ";return {transportRows,safeUtc,normalizeTransportReceipt,updateVesselTrails,pruneVesselTrails,trafficFailure,recentMotion};")();

// Run the Worker extractors, without network calls, to check the exact wire format.
const worker=fs.readFileSync("cloudflare/connected.mjs","utf8");
const a=worker.indexOf("const region = {west:"), b=worker.indexOf("// Provider waits",a);
assert(a>=0 && b>a);
const {positions,vesselIndex,sources}=Function(worker.slice(a,b).replaceAll("export function","function")+
  ";return {positions,vesselIndex,sources};")();
const now=Date.parse("2026-12-20T04:52:40Z");
const geometry={coordinates:[25,60]};
const props={mmsi:230123456,timestampExternal:now,sog:0,cog:359.9};
for(const [age,count] of [[299999,1],[300000,0],[300001,0]]) {
  const data={features:[{geometry,properties:{...props,timestampExternal:now-age}}]};
  const points=positions("vessels",data,now);
  assert.equal(points.length,count);
  assert.equal(rows("vessels",points,now).length,count);
}
for(const [code,state,pattern] of [["timeout","failed",/timed out/],["invalid-json","failed",/malformed/],
  ["no-recent-data","empty",/No recent/],["http-429","quota",/limit/],["invalid-receipt","failed",/validated/],
  ["raw token not for display","failed",/No current/]]) {
  const response=failure("trains",503,code,"180",now);
  assert.match(response.message,pattern);
  assert.equal(response.state,state);
  assert.equal(response.until,now+180000);
  assert.equal(response.explicit,true);
  assert.doesNotMatch(JSON.stringify(response),/raw token/);
}
assert.equal(failure("flights",503,"timeout","5",now).until,now+200000);
assert.equal(failure("vessels",429,"",null,now).until,now+900000);
assert.equal(failure("vessels",429,"","9".repeat(55),now).until,Infinity);
assert.equal(failure("vessels",503,"no-recent-data",null,now).until,now+60000);
assert.equal(failure("vessels",503,"invalid-json",null,now).explicit,false);
assert.equal(failure("vessels",503,"timeout",new Date(now+3600000).toUTCString(),now).until,now+3600000);
const records={
  vessels:positions("vessels",{features:[{geometry,properties:props}]},now),
  flights:positions("flights",{now:now/1000,ac:[
    {flight:"ABC123 ",lat:60,lon:25,seen_pos:2.4},
    {flight:"ABC456",lat:60,lon:25,seen_pos:1,dbFlags:1}]},now),
  trains:positions("trains",[{trainNumber:123,location:geometry,timestamp:new Date(now).toISOString()}],now),
};
const particulars=vesselIndex([{mmsi:230123456,name:"EXAMPLE@@@@",destination:"TEST PORT",
  eta:(12<<16)+(31<<11)+(8<<6)+15,shipType:70,draught:255,callSign:"TEST",imo:1234567,timestamp:now}],now);
records.vessels[0].ship=particulars.get("230123456");
const packet=kind=>({kind,rows:records[kind],retrieved:now,interval:sources[kind].ttl});
for(const [kind,id] of [["vessels","MMSI 230123456"],["flights","ABC123"],["trains","Train 123"]]) {
  const original=packet(kind);
  const copy=JSON.stringify(original),clean=receipt(kind,original,now);
  assert.equal(clean.rows.length,1);
  assert.equal(clean.rows[0].id,id);
  assert.equal(clean.rows[0].time,kind==="flights"?now-2400:now);
  assert.equal(clean.interval,kind==="flights"?200:60);
  assert.equal(clean.retrieved,now);
  assert.equal(JSON.stringify(original),copy);
  for(const interval of [undefined,null,0,1,59,59.5,"60",NaN,Infinity,9999999])
    assert.equal(receipt(kind,{...original,interval},now).interval,sources[kind].ttl);
  for(const retrieved of [null,NaN,Infinity,-1,now/1000,1e20,now+5001,"bad",String(now)])
    assert.equal(receipt(kind,{...original,retrieved},now).retrieved,null);
}
assert.equal(safeUtc(now),"2026-12-20 04:52 UTC");
for(const v of [1e20,Infinity,now/1000,now+.5,"2026-12-20",null]) assert.equal(safeUtc(v),null);
for(const bad of [undefined,{},null,{...packet("vessels"),rows:{}},packet("trains"),
  {...packet("vessels"),rows:new Array(1001)}]) assert.equal(receipt("vessels",bad,now),null);
assert.equal(receipt("flights",{...packet("flights"),interval:60},now).interval,200);
assert.equal(receipt("trains",{...packet("trains"),interval:260},now).interval,260);
const base=Object.freeze(records.vessels[0]), ship=Object.freeze(base.ship);
const select=changes=>rows("vessels",[{...base,...changes}],now)[0];
assert.equal(select().knots,0);
assert.equal(select().course,359.9);
assert.equal(select().ship.eta,"12-31 08:15");
assert.equal(select().ship.draught,25.5);
assert.equal(select().ship.imo,"1234567");
assert.equal(select().ship.call,"TEST");
assert.equal(select().ship.name,"EXAMPLE");
assert.equal(select().ship.type,70);
assert.equal(select().ship.destination,"TEST PORT");
assert.equal(select({ship:{...ship,imo:"1234568"}}).ship.imo,undefined);
assert.equal(select({ship:{...ship,imo:"1234568"}}).ship.name,"EXAMPLE");
for(const bad of [{time:Math.floor(now/1000)},{lat:91},{lon:-181},{lat:"0"},{lon:NaN},{lat:Infinity},
   {time:now+5001},{time:now-300000},{time:now+.5},{id:""},{id:"ABC123"},{id:"MMSI 030123456"},
   {id:"MMSI 2301234567"},{id:["MMSI 230123456"]}]) assert.equal(select(bad),undefined);
for(const good of [{lat:-90,lon:180},{lat:90,lon:-180},{time:now+5000},{time:now-299999}]) assert.ok(select(good));
for(const bad of [null,"bad",[],{},[ship],...[now-86400001,now+5001,"bad",null,1e21,now/1000].map(updated=>({...ship,updated}))]) {
  const position=select({ship:bad});
  assert.equal(position.id,base.id);
  assert.equal(position.ship,undefined);
}
for(const eta of ["00-02 12:00","02-30 01:17","13-01 13:43","06-31 04:00","02-29 24:59",
                  "12-01 00:60","12-3 08:15",true])
  assert.equal(select({ship:{...ship,eta}}).ship.eta,undefined);
assert.equal(select({ship:{...ship,eta:"02-29 12:00"}}).ship.eta,"02-29 12:00");
const thin=select({ship:{...ship,imo:"0000000",draught:25.6,type:100,call:"12345678",
  name:"EXAMPLE\n",eta:"12-35 22:00"},knots:102.3,course:360});
assert.deepEqual(thin.ship,{destination:"TEST PORT",updated:now});
assert.equal(thin.course,undefined);
assert.equal(thin.knots,undefined);
assert.equal(rows("trains",[base],now).length,0);
assert.equal(rows("flights",[{...base,id:"ABC123"}],now)[0].ship,undefined);
assert.equal(rows("vessels",[base,base],now).length,1);
assert.equal(rows("vessels",[base,{...base,lon:26}],now).length,0);
assert.equal(rows("vessels",[base,{...base,lon:26,time:now+1}],now)[0].lon,26);
// A response can come from a cache. Validate its contents even when the
// current Worker would not emit contradictory observations.
const batch=(list,retrieved=now)=>receipt("vessels",{...packet("vessels"),rows:list,retrieved},now);
for(const patch of [{knots:4},{course:0},{knots:undefined},{ship:undefined},
  ...[{destination:"OTHER"},{name:"DIFFERENT"},{call:"NEW"},{imo:"1234568"},{updated:now-1},
      {eta:"11-30 12:15"},{type:71},{draught:25}].map(change=>({ship:{...ship,...change}}))]) {
  const other={...base,...patch}, newer={...base,time:now+1}, independent={...base,id:"MMSI 230123457"};
  for(const pair of [[base,other],[other,base]]) {
    const result=batch([...pair,base,independent]);
    assert.deepEqual(result.rows.map(r=>r.id),[independent.id]);
    assert.equal(result.conflicts,1);
    for(const list of [[...pair,newer],[newer,...pair],[pair[0],newer,pair[1]]]) {
      assert.equal(batch(list).rows[0].time,now+1);
      assert.equal(batch(list).conflicts,0);
    }
  }
}
assert.equal(batch([base,{...base,ship:{...ship,name:"EXAMPLE@@@@"},extra:"ignored"}]).rows.length,1);
for(const kind of ["flights","trains"]) {
  const a=records[kind][0], b={...a,lat:a.lat+.01};
  for(const pair of [[a,b],[b,a]]) {
    const result=receipt(kind,{...packet(kind),rows:pair},now);
    assert.equal(result.rows.length,0);
    assert.equal(result.conflicts,1);
  }
  assert.equal(receipt(kind,{...packet(kind),rows:[a,{...a,ship,knots:7}]},now).rows.length,1);
}
const early={...base,id:"MMSI 230123457",time:now-60000};
assert.equal(batch([base],now-5000).rows.length,1);
assert.equal(batch([base],now-5001).rows.length,0);
assert.equal(batch([base],now-86400000).rows.length,0);
assert.equal(batch([{...base,time:now-299999}],now+1).rows.length,0);
assert.equal(batch([base],"unknown").rows.length,1);
const partial=batch([base,early],now-60000);
assert.equal(partial.timeErrors,1);
assert.equal(partial.rows.length,1);
assert.equal(partial.rows[0].id,early.id);
// Worker fetches the daily particulars separately after position retrieval.
assert.equal(partial.rows[0].ship.updated,now);
const trail=new Map();
update(trail,[base],now);
update(trail,[base],now);
update(trail,[],now+301000);
update(trail,[{...base,time:now+360000,lat:61}],now+360000);
assert.equal(trail.get(base.id).length,2);
assert.equal(trail.get(base.id)[1].time-trail.get(base.id)[0].time,360000);
assert.equal(trail.get(base.id)[0].ship,undefined);
update(trail,[],now+1800000);
assert.equal(trail.get(base.id).length,1);
update(trail,[],now+2160000);
assert.equal(trail.size,0);
const position=(seconds,lon,patch={})=>({...base,time:now+seconds*1000,lon,...patch});
function session(){
  const history=new Map();
  let prior=[];
  function poll(seconds,...values){
    const retrieved=now+seconds*1000;
    const result=receipt("vessels",{...packet("vessels"),rows:values,retrieved},retrieved);
    result.rows=update(history,result.rows,retrieved,result,prior);
    prior=result.rows;
    return result;
  }
  return {history,poll,points:()=>history.get(base.id)||[]};
}
for (const [a,b] of [[26,27],[27,26]]) {
  const {history,poll,points}=session();
  assert.equal(poll(0,position(0,25)).rows.length,1);
  assert.equal(poll(60,position(60,a)).rows[0].lon,a);
  const tie=poll(120,position(60,b));
  assert.equal(tie.conflicts,1);
  assert.equal(tie.rows.length,0);
  assert.deepEqual(points()[1],{time:now+60000,conflict:true});
  const older=poll(180,position(30,28));
  assert.equal(older.older,1);
  assert.equal(older.rows.length,0);
  assert.equal(poll(240,position(240,29)).rows[0].lon,29);
  assert.deepEqual(points().map(p=>p.lon),[25,28,undefined,29]);
  assert.equal(poll(300,position(60,a)).rows.length,0);
  assert.equal(prune(history,now+1800000),now+1830000);
  assert.equal(prune(history,now+1860000),now+2040000);
  assert.deepEqual(points().map(p=>p.lon),[29]);
  assert.equal(prune(history,now+2040000),Infinity);
  assert.equal(history.size,0);
}
for(const patch of [{knots:15},{course:0},{ship:{...ship,name:"RIVAL"}}]){
  const {poll,points}=session();
  poll(0,base);
  assert.equal(poll(60,position(0,25,patch)).rows.length,0);
  poll(120);
  assert.equal(poll(180,base).rows.length,0);
  assert.equal(points()[0].conflict,true);
  assert.equal(poll(240,position(240,27)).rows.length,1);
}
{
  const {poll,points}=session();
  poll(0,base);
  const newer=position(0,25,{ship:{...ship,updated:now+50000,destination:"OTHER"}});
  assert.equal(poll(60,newer).rows[0].ship.destination,"OTHER");
  assert.equal(points().length,1);
  assert.deepEqual(Object.keys(points()[0]).sort(),["lat","lon","time"]);
  assert.equal(poll(120,base,position(0,26)).rows.length,0);
  assert.equal(poll(180,base).rows.length,0);
  assert.deepEqual(points(),[{time:now,conflict:true}]);
}
{
  const {poll,points}=session();
  for(let s=0;s<65;s++)poll(s,position(s,25));
  assert.equal(points().length,31);
  assert.equal(points()[0].time,now+34000);
  assert.equal(poll(65,position(1,26)).rows.length,0);
  assert.equal(points()[0].time,now+34000);
}
// Older samples bundled with the newest report can rebut a plotted
// observation, but cannot create a second history of unshown positions.
for (const patch of [{lon:27},{lat:61},{knots:4},{course:0},{knots:undefined},
  {ship:{...ship,name:"RIVAL"}}]) {
  const earlier=position(60,26), disputed=position(60,26,patch), newest=position(120,29);
  for (const mixed of [[disputed,newest],[newest,disputed],[earlier,disputed,newest],
      [disputed,newest,earlier],[newest,disputed,earlier],[newest,earlier,disputed]]) {
    const {poll,points}=session();
    poll(0,position(0,25));
    poll(60,earlier);
    const receipt=poll(120,...mixed);
    assert.deepEqual(receipt.rows.map(r=>r.lon),[29]);
    assert.equal(receipt.conflicts,0);
    assert.equal(receipt.trailConflicts,1);
    assert.equal("historyChecks" in receipt,false);
    assert.deepEqual(points().map(p=>p.lon),[25,undefined,29]);
    assert.deepEqual(points()[1],{time:now+60000,conflict:true});
    const replay=poll(180,newest,earlier,position(30,24));
    assert.equal(replay.trailConflicts,undefined);
    assert.deepEqual(points().map(p=>p.lon),[25,undefined,29]);
  }
}
for (const patch of [{knots:4},{course:0},{course:undefined},{knots:undefined}]) {
  const {poll,points}=session();
  poll(0,base);
  const first=points()[0];
  assert.deepEqual(recentMotion.get(first),{knots:0,course:359.9});
  poll(60);
  poll(120);
  const tie=poll(180,position(0,25,patch));
  assert.equal(tie.conflicts,1);
  assert.equal(tie.rows.length,0);
  assert.equal(recentMotion.has(first),false);
  assert.deepEqual(points(),[{time:now,conflict:true}]);
}
{
  const {history,poll,points}=session();
  poll(0,base);
  poll(60);
  const same=poll(120,base);
  assert.equal(same.rows[0].knots,0);
  const [first]=points();
  assert.equal(prune(history,now+299999),now+300000);
  assert.equal(recentMotion.has(first),true);
  assert.equal(prune(history,now+300000),now+1800000);
  assert.equal(recentMotion.has(first),false);
  assert.deepEqual(points(),[{time:now,lon:25,lat:60}]);
  assert.equal(poll(300,position(0,25,{knots:4})).rows.length,0);
  assert.equal(points()[0].conflict,undefined);
}
{
  const {poll,points}=session();
  poll(0,base);
  const newer=position(60,26);
  // Ignore malformed historical claims and do not keep particulars.
  const stable=poll(60,newer,position(0,NaN),position(0,25,{ship:{...ship,updated:now+50000,name:"FRESH"}}));
  assert.equal(stable.trailConflicts,undefined);
  assert.equal(JSON.stringify(stable).includes("FRESH"),false);
  assert.deepEqual(points().map(p=>p.lon),[25,26]);
  const late=poll(120,position(120,28),position(0,25,{course:34}));
  assert.equal(late.trailConflicts,1);
  assert.deepEqual(points().map(p=>p.lon),[undefined,26,28]);
}
console.log("Transport Worker wire format, freshness, speed, vessel particulars and observed history passed.");
