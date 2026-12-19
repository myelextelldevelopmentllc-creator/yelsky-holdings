const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const js=fs.readFileSync("research/desk.js","utf8");
const parse=vm.runInNewContext(js.slice(js.indexOf("function venueSessions("))+";venueSessions");
const day="2025-03-10", prior="2025-03-07", cutoff=day+"T17:00:00Z";
const win=(phase,start,end,d=day)=>({phase,start:d+"T"+start+":00Z",end:d+"T"+end+":00Z"});
const meta={source:"Fixture",version:"1",published:"2025-01-02T00:00:00Z",known:"2025-01-03T00:00:00Z"};
const regular=win("Regular","13:30","20:00");
const base={...meta,date:day,kind:"Full",windows:[win("Pre","12:00","13:30"),regular,win("Post","20:00","23:00")]};
const update={...base,version:"2",kind:"Early close",published:day+"T15:00:00Z",known:cutoff,
  windows:[base.windows[0],win("Regular","13:30","17:00"),win("Post","17:00","20:00")]};
const print=(id,time,condition="Regular lot")=>({id,at:day+"T"+time+":00Z",known:cutoff,condition,
  size:5,unit:"shares",venue:"TEST",source:"Fixture",instrument:"TEST1"});
const sample={venue:"TEST",zone:"America/New_York",from:prior,to:day,sessions:[update,base,
  {...base,date:prior,windows:[win("Regular","14:30","21:00",prior)]},
  {...meta,date:"2025-03-08",kind:"Weekend",windows:[]}],prints:[
    print("1","13:29"),print("2","13:30"),print("3","17:00"),print("4","11:00"),
    print("5","14:01","Odd lot"),print("6","14:02"),{...print("7","14:03"),known:day+"T17:01:00Z"}]};
const before=parse(sample,day+"T16:59:59Z");
assert.equal(before.volumes.length,0);
assert.equal(before.dates.at(-1).kind,"Full");
assert.equal(before.intervals[2].complete,false);
const result=parse(sample,cutoff);
assert.equal(result.dates.map(d=>d.kind).join(","),"Full,Weekend,Missing,Early close");
assert.equal(result.intervals[0].localStart,prior+" 09:30:00");
assert.equal(result.intervals[2].localStart,day+" 09:30:00");
assert.equal(result.intervals[2].localEnd,day+" 13:00:00");
assert.equal(result.intervals[2].complete,true);
assert.equal(result.volumes.map(v=>v.phase+v.size).join(","),"Pre5,Regular10,Post5,Unassigned5,Regular5");
const fold={...base,date:"2025-11-02",windows:[win("Regular","05:30","06:30","2025-11-02")]};
const [hour]=parse({...sample,from:fold.date,to:fold.date,sessions:[fold],prints:[]},cutoff).intervals;
assert.equal(hour.localStart,hour.localEnd);
assert.notEqual(hour.start,hour.end);
for(const change of [{venue:"xx"},{zone:"No/Such"},{from:"2025-02-29"},{to:"2028-01-01"},
  {sessions:[base,base]},{sessions:[{...base,kind:"Closed"}]},{sessions:[{...base,windows:[regular,regular]}]},
  {sessions:[{...base,windows:[win("Regular","09:30","09:00")]}]},
  {sessions:[{...base,known:"2024-12-01T00:00:00Z"}]},{prints:[sample.prints[0],sample.prints[0]]},
  ...[{venue:"OTHR"},{size:null},{at:day+"T17:10:00Z"},{condition:""}].map(p=>({prints:[{...sample.prints[0],...p}]}))
]) assert.throws(()=>parse({...sample,...change},cutoff));
console.log("UTC bounds, DST gap and fold, revisions, missing dates, overlap, venue, knowledge time and volume grouping passed");
// NYSE cash equities. See docs/VENUE_SESSIONS.md for the public schedule.
// Times of ingestion and publication below are synthetic boundaries.
const late={...base,known:"2025-03-10T18:00:00Z"};
assert.equal(parse({...sample,sessions:[update,late]},"2025-03-10T19:00:00Z").dates.at(-1).version,"2");
for(const [date,holiday,start,end] of [
  ["2025-07-03","2025-07-04","13:30","17:00"],["2025-11-28","2025-11-27","14:30","18:00"]
]) {
  const [from,to]=[date,holiday].sort();
  const x=parse({from,to,zone:sample.zone,venue:"XNYS",sessions:[
    {...meta,date,kind:"Early close",windows:[win("Regular",start,end,date)]},
    {...meta,date:holiday,kind:"Holiday",windows:[]}]}, "2025-12-01T00:00:00Z");
  assert.equal(x.intervals.length,1);
  assert.equal(x.intervals[0].localEnd,date+" 13:00:00");
  assert.equal(x.dates.find(d=>d.date===holiday).kind,"Holiday");
}
console.log("Delayed older revision and 2025 NYSE summer and winter offset checks passed");
