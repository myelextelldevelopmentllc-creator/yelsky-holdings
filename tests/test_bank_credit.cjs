const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {credit,csv,reader}=vm.runInNewContext(["economic_accounts","release_analysis"].map(
  name=>fs.readFileSync("research/"+name+".js","utf8")).join("\n")+";({credit:publicBankCredit,csv:bankCreditCSV,reader:releaseAnalysis})");
const raw=fs.readFileSync("research/bank_credit.json","utf8"),editions=JSON.parse(raw),cutoff="2026-12-20";
const run=(known=cutoff,choice=null,data=editions)=>credit(data,cutoff,known,choice);
const check=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+" vs "+b);
const current=run(), {records:rows}=current, [latest]=rows;
assert.equal(rows.length,43);
assert.equal(latest.period,"2026-Q3");
assert.equal(latest.institutions,4205);
check(latest.loans,14195756.741);
check(latest.deposits,20899551.045);
check(latest.noncurrent,132647.966);
check(latest.coverage,169.26198250);
check(latest.noncurrentRate,0.93441983);
check(latest.loanDeposit,67.923740134);
check(latest.chargeOffPct,0.54870418);
check(latest.growth,(14195756.741/13936402.533-1)*100);
check(latest.depositYoy,(20899551.045/19749832.738-1)*100);
check(latest.spread,(288+287+278)/3);
check(latest.spreadChange,-52/3);
assert.equal(latest.tightening,0);
assert.equal(latest.signal,"Criteria unmet");
assert.equal(rows.at(-1).signal,"Missing prior quarter");
assert.equal(rows.filter(x=>x.signal==="Watch").map(r=>r.period).join(","),"2024-Q1,2020-Q4,2020-Q3");
for(const r of rows) {
  check(r.noncurrentRate,r.noncurrentPct);check(r.lateRate,r.latePct);
  check(r.delinquency,r.noncurrentRate+r.lateRate);
  assert.ok(r.domestic<=r.deposits && r.deposits<r.assets);
  assert.ok(r.coverage>0 && r.equityRatio>0);
}
const prior=run("2026-05-27");
assert.equal(prior.records.length,5);
assert.equal(prior.records.filter(r=>r.missing).length,2);
assert.equal(prior.records[0].period,"2026-Q1");
assert.equal(prior.records[0].loans,13692553);
assert.equal(prior.records[0].tightening,null);
assert.equal(prior.records[0].signal,"Spread edition absent");
assert.equal(prior.records[1].growth,null);
check(prior.records[0].depositYoy,100*(20547677/19468918-1));
assert.equal(run("2026-11-02").records[0].tightening,5.3);
assert.equal(run("2026-11-23").edition.known,"2026-05-27");
assert.equal(run("2026-11-24").records[0].spread,null);
assert.equal(run("2026-12-01").records[0].period,"2026-Q3");
assert.equal(run(cutoff,"FDIC Table II-A").records[0].loans,13692553);
assert.equal(run(cutoff,"FDIC QBP").records[2].loans,13692705.511);
for(const x of [current,prior]) {
  const downloaded=csv(x,x.records);
  assert.ok(downloaded.every(r=>r.length===downloaded[0].length));
  assert.equal(downloaded[1][8],x.records[0].assets);
  assert.equal(downloaded[1][4],x.edition.known);
}
const old=reader({analysis:"Bank health",definition:"FDIC industry",adjustment:"NSA",
  rows:rows.map(r=>({...r,area:"US",category:"Industry",known:current.edition.known,source:current.edition.source}))},cutoff);
for(const [i,r] of old.rows.entries()) {
  check(r[6],rows[i].noncurrentRate);
  check(r[7],rows[i].loanDeposit);
  if(i<39) check(r[8],rows[i].depositYoy);
}
assert.equal(JSON.stringify(editions),JSON.stringify(JSON.parse(raw)));
assert.throws(()=>run("2026-05-26"),/No packaged/);
assert.throws(()=>run("2026-06-30","FDIC QBP"),/published/);
assert.throws(()=>run("2026-12-21"),/report/);
for(const change of [data=>data[2].rows.pop(),data=>data[2].rows[2][0]="2016-Q1",
  data=>data[1].rows[2][1]=null,data=>data[0].fields.reverse(),data=>data[0].source+="?",
  data=>data[2].codes.reverse(),data=>data[3].rows[10][1]=101,data=>data[2].rows[1][3]=-1,
  data=>data[2].rows[0][10]+=50,data=>data[3].known="2026-11-24"]) {
  const broken=JSON.parse(raw);change(broken);assert.throws(()=>run(cutoff,null,broken));
}
console.log("FDIC quarter comparisons, independent rate reconciliation, H.15 spreads, SLOOS, vintages and failure checks passed.");
