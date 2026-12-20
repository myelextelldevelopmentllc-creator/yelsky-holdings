const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {stress,csv,legacy}=vm.runInNewContext(["economic_accounts","release_analysis"].map(
  name=>fs.readFileSync("research/"+name+".js","utf8")).join("\n")+";({stress:fedBankStress,csv:fedBankCSV,legacy:releaseAnalysis})");
const raw=fs.readFileSync("research/bank_stress.json","utf8"),editions=JSON.parse(raw),asOf="2026-12-20";
const run=(date=asOf,year=null,hurdle=4.5,archive=editions)=>stress(archive,asOf,date,year,hurdle);
const current=run(),prior=run("2026-06-23"),whatIf=run(asOf,2026,10);
assert.equal(current.years.join(","),"2026,2025");
assert.equal(current.banks.length,32);
assert.equal(current.banks[0].name,"First Citizens");
assert.equal(current.banks[0].minimum,6.7);
assert.equal(current.banks[0].margin,220);
assert.equal(current.banks.find(r=>r.name==="Charles Schwab Corp").decline,-180);
assert.equal(current.aggregate.decline,160);
assert.equal(current.aggregate.ending,12.7);
assert.equal(whatIf.banks.filter(r=>r.margin<0).length,13);
assert.equal(whatIf.banks[0].margin,-330);
assert.equal(whatIf.banks[0].base,220);
assert.equal(prior.banks.length,22);
assert.equal(prior.aggregate.decline,180);
assert.equal(prior.banks.find(r=>r.name==="Morgan Stanley").minimum,12.9);
assert.equal(prior.edition.known,"2025-09-30");
assert.equal(run("2025-09-30").edition.year,2025);
assert.equal(run("2026-06-24").edition.year,2026);
const download=csv(whatIf,"JPMorgan Chase");
assert.equal(download.length,3);
assert.equal(download[1][8],"Published aggregate");
assert.equal(download[2][13],200);
assert.equal(download[2][16],260);
assert.equal(download[2][17],"https://www.federalreserve.gov/publications/files/2026-dfast-results-20260624.pdf#page=20");
for(const s of [current,prior]) {
  const e=s.edition;
  const userRows=legacy({analysis:"Bank stress tests",definition:e.scenario,adjustment:"NSA",
    rows:e.banks.map(([category,startingCet1,,minimumCet1])=>({area:"US",category,period:e.start,
      startingCet1,minimumCet1,source:e.source,known:e.known}))},asOf).rows;
  assert.equal(userRows.length,s.banks.length);
  for(const r of s.banks) {
    const row=userRows.find(line=>line[1]===r.name);
    assert.equal(row[3],r.start);
    assert.equal(row[4],r.minimum);
    assert.ok(Math.abs(row[5]-r.decline)<1e-8);
    assert.equal(r.base,r.margin);
    assert.ok(r.ending>=r.minimum);
  }
  assert.equal(csv(s,"").length,s.banks.length+2);
}
assert.equal(JSON.stringify(editions),JSON.stringify(JSON.parse(raw)));
assert.throws(()=>csv(prior,"Ally"),/Select/);
for(const date of ["2025-09-29","2025-06-27","2026-02-31","2026-12-21",""]) assert.throws(()=>run(date));
for(const value of [null,NaN,-1,100.1,4.555,"8"]) assert.throws(()=>run(asOf,null,value),/threshold/);
assert.equal(run(asOf,null,8.01).aggregate.margin,319);
assert.throws(()=>run("2025-12-31",2026),/outside/);
for(const change of [e=>e.banks.pop(),e=>e.banks[0]=e.banks[1],e=>e.banks[1][3]=15,
  e=>e.banks[1][1]=null,e=>e.start="2026-Q4",e=>e.source+="?",e=>e.known=e.issued,
  e=>e.scenario="Baseline",e=>e.columns.reverse()]) {
  const broken=JSON.parse(raw);change(broken[0]);
  assert.throws(()=>run(asOf,null,4.5,broken));
}
console.log("Two dated Federal Reserve exercises and 54 institution comparisons with the private stress reader passed.");
