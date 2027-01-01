// Synthetic boundary checks only. No commodity correspondence or session is licensed by this test.
const fs=require("node:fs"), path=require("node:path"), vm=require("node:vm");
const assert=require("node:assert/strict");
const read=file=>fs.readFileSync(path.resolve(__dirname,"../research",file+".js"),"utf8");
const lookup=vm.runInNewContext(read("workbench")+";commodityMatches");
const desk=read("desk");
const parse=vm.runInNewContext(desk.slice(desk.indexOf("function venueSessions("))+";venueSessions");
const failures=[];
let passed=0;
function test(label,fn) {
  try { fn(); passed++; } catch (e) { failures.push([label,e.message]); }
}
const valid="2025-07-03";
const q={source:"HTS",original:"0101.21.00",edition:"synthetic",target:"Schedule B",
  destination:"synthetic",through:valid,valid};
const row={...q,start:"2025-01-01",end:null,known:valid,citation:"Test",converted:"0101.21.0000",relation:"exact"};
for(const [source,code] of [["HTS","01012100"],["HTS","0101.21.00.00"],["HTS","0101210000"],
  ["Schedule B","0101.21.0000"],["Schedule B","0101210000"],["EBOPS","SA"],["HS","010121"]]) {
  test(source+" "+code,()=>{
    const query={...q,source,original:code};
    const result=lookup([{...row,...query}],query);
    assert.equal(result.rows[0].original,code);
    assert.equal(result.rows[0].converted,row.converted);
    assert.equal(result.referenceVerified,false);
  });
}
for(const [system,code] of [["HTS","Z1"],["Schedule B","Z1"],["HTS","1..2"],["Schedule B","01012100"],
  ["Schedule B","0101.2.10000"],["HTS","0101210A"],["HTS","01012100000"]]) {
  const query={...q,source:system,original:code};
  test("origin "+system+code,()=>assert.throws(()=>lookup([{...row,...query}],query)));
  test("target "+system+code,()=>assert.throws(()=>lookup([{...row,target:system,converted:code}],q)));
}
test("unknown edition",()=>assert.equal(lookup([row],{...q,edition:"no match"}).targets,0));
test("unknown date",()=>assert.equal(lookup([row],{...q,through:"2025-07-02"}).targets,0));
const date=valid, through=date+"T19:00:00Z";
const day={kind:"Early close",date,version:"synthetic",known:through,published:through,
  source:"synthetic",windows:[{phase:"Regular",start:date+"T13:30:00Z",end:date+"T17:00:00Z"}]};
const packet={venue:"XNYS",zone:"America/New_York",from:date,to:date,sessions:[day]};
for(const zone of ["Asia/Tokyo","UTC","America/Los_Angeles","America/Toronto"])
  test(zone,()=>assert.throws(()=>parse({...packet,zone},through),/XNYS/));
for(const zone of ["America/New_York","US/Eastern"]) test(zone,()=>{
  const x=parse({...packet,zone},through);
  assert.equal(x.intervals[0].localEnd,date+" 13:00:00");
  assert.equal(x.calendarVerified,false);
});
test("no invented identity",()=>assert.equal(parse({...packet,venue:"TEST",zone:"UTC"},through).calendarVerified,false));
test("missing day",()=>assert.equal(parse(packet,date+"T18:59:59Z").dates[0].kind,"Missing"));
console.log(JSON.stringify({passed,failed:failures.length,failures},null,2));
if(failures.length) process.exitCode=1;
