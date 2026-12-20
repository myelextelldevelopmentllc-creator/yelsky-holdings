const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const file=p=>fs.readFileSync("research/"+p,"utf8");
const desk=file("desk.js"),term=file("terminal.js"),raw=file("venue_volume_reports.json");
const {volumes,compare}=vm.runInNewContext([
  term.slice(term.indexOf("function filedRecords("),term.indexOf("function documentLink(")),
  desk.slice(desk.indexOf("function activityRows("),desk.indexOf("function initMarketActivity(")),
  "({volumes:venueVolumeReports,compare:matchedActivityPeriods})",
].join("\n"));
const rows=JSON.parse(raw),date="2026-12-20",at=d=>volumes(rows,date,d);
assert.equal(at("2026-10-28").length,0);
assert.equal(volumes(rows,"2026-10-29","2026-10-29").length,0);
assert.equal(at("2026-10-29")[0].cik,"0001758730");
assert.equal(at("2026-11-05").length,1);
const [mktx,tw]=at("2026-11-06");
assert.equal(mktx.rows.length,12);
assert.equal(tw.rows.length,6);
assert.equal(mktx.source,"https://www.sec.gov/Archives/edgar/data/1278021/000119312526450679/mktx-20260930.htm");
assert.equal(tw.index,"https://www.sec.gov/Archives/edgar/data/1758730/000175873026000144/0001758730-26-000144-index.htm");
assert.equal(tw.rows.find(r=>r.label==="Total rates").current,125463492);
assert.equal(mktx.rows.find(r=>r.label==="Total rates").current,1806677);
assert.equal(tw.rows.find(r=>r.label==="Total credit").current,3940476);
assert.equal(mktx.rows.find(r=>r.label==="Total credit excluding SD PT").current,997632);
assert.equal(mktx.rows.at(-1).change,315852);
assert.equal(mktx.rows.at(-1).pct.toFixed(1),"12.7");
assert.equal(mktx.rows[0].change,36015);
assert.equal(mktx.rows[0].pct.toFixed(1),"8.6");
assert.equal(mktx.rows[1].change,47319);
assert.match(mktx.basis,/single-counted/);
assert.match(tw.basis,/Cash credit excludes/);
assert.throws(()=>at("2027-01-01"));
for(const corrupt of [
  rows=>rows[0].filed="2026-10-27",rows=>rows[0].unit="shares",rows=>rows[1].volume["Total rates"][1]++,
  rows=>rows[1].volume["High grade including SD PT"][1]=0,
  rows=>delete rows[0].volume["Cash credit"],rows=>rows[0].volume["Cash credit"][0]=null,
  rows=>rows[1].cik=rows[0].cik,rows=>rows[0].months=9,rows=>rows[0].prior=rows[0].period,
  rows=>rows.push(rows[1]),rows=>rows[0].volume["Total credit"][1]=997632,
]) {
  const copy=JSON.parse(raw);
  corrupt(copy);
  assert.throws(()=>volumes(copy,date,date));
}
const a={kind:"otc",source:"Synthetic",id:"S",universe:"Test only",frequency:"Weekly",
  definition:"Matched shares",market:"OTC equity",venue:"Test venue",event:null,
  start:"2026-01-05",end:"2026-01-11",published:"2026-01-12",known:"2026-01-13",shares:50};
const b={...a,start:"2026-01-12",end:"2026-01-18",published:"2026-01-19",known:"2026-01-20",shares:60};
const corrected={...a,shares:80,published:"2026-02-01",known:"2026-02-02"};
assert.equal(compare([b,a],"2026-01-19").length,1);
assert.equal(compare([b,corrected,a],"2026-02-01")[0].pct,20);
const newPair=compare([corrected,b,a],"2026-02-02");
assert.equal(newPair.length,2);
assert.equal(newPair[0].change,-20);
assert.equal(newPair[0].pct,-25);
assert.equal(newPair[0].priorKnown,"2026-02-02");
assert.equal(newPair[1].status,"Missing prior period");
assert.equal(compare([{...a,shares:0},b],date)[0].status,"Zero base");
assert.equal(compare([{...a,shares:0},b],date)[0].pct,null);
assert.equal(compare([a,{...b,shares:null}],date)[0].change,null);
for(const patch of [{market:"Listed off-exchange"},{source:"Other"},{definition:"Other"},
    {id:"Different"},{venue:"Other venue"},{universe:"Another"},{frequency:"Monthly"},
    {start:"2026-01-07"},{frequency:null}]) {
  const row=compare([{...a,...patch},b],date)[0];
  assert.equal(row.status,"Missing prior period");
  assert.equal(row.pct,null);
}
const month1={...a,frequency:"Monthly",start:"2024-01-01",end:"2024-01-31"};
const month2={...b,frequency:"Monthly",start:"2024-02-01",end:"2024-02-29"};
assert.equal(compare([month2,month1],date)[0].change,10);
assert.equal(compare([month2,{...month1,end:"2024-01-30"}],date)[0].pct,null);
const first={...a,kind:"ats",complete:true,facilities:[{name:"A",shares:30,trades:4},{name:"B",shares:20,trades:5}]};
const next={...b,kind:"ats",complete:true,facilities:[{name:"B",shares:20,trades:4},{name:"A",shares:40,trades:6}]};
assert.equal(compare([next,first],date)[0].pct,20);
assert.equal(compare([next,{...first,complete:false}],date)[0].pct,null);
first.facilities[0].shares=null;
assert.equal(compare([next,first],date)[0].status,"Missing or incomplete shares");
first.facilities[0].name="New venue";
assert.equal(compare([next,first],date)[0].status,"Different venue population");
assert.equal(compare([next,first],date)[0].change,null);
assert.throws(()=>compare([a,a],date));
