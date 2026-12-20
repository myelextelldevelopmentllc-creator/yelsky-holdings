const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const src=fs.readFileSync("research/global_economy.js","utf8");
const {history,csv}=vm.runInNewContext(src.slice(0,src.indexOf(";(() =>"))+
  ";({history:beaBalanceHistory,csv:beaBalanceCSV})");
const raw=fs.readFileSync("research/payments_releases.json","utf8"), input=JSON.parse(raw),day="2026-12-20";
const run=(asOf=day+"T23:59",data=input)=>history(data,day,asOf);
const all=run(),latest=all[0].latest,prior=all[1];
assert.equal(all.length,14);
assert.equal(all.reduce((a,h)=>a+h.versions.length,0),26);
assert.equal(latest.period,"2026-Q3");
assert.equal(latest.at,"2026-12-18T08:30:00-05:00");
assert.equal(latest.current,-361.410);
assert.equal(latest.gdpPct,-4.373);
assert.equal(latest.trade,-298.703);
assert.equal(latest.financial,-491.872);
assert.equal(latest.discrepancy,-129.764);
assert.equal(latest.residual,1);
assert.equal(prior.latest.current,-259.961);
assert.equal(prior.prior.current,-246.023);
assert.equal(prior.revision,-13.938);
assert.equal(all[2].revision,14.231);
assert.equal(all[0].revision,null);
assert.equal(all.at(-1).revision,null);
assert.equal(run("2026-12-18T08:29")[0].latest.financial,-369.699);
assert.equal(run("2026-12-18T08:30")[0].latest.current,-361.410);
assert.equal(run("2026-01-14T08:30")[0].latest.period,"2025-Q3");
const close=(a,b)=>assert.ok(Math.abs(a-b)<0.001001,a+" vs "+b);
for(const h of all) for(const x of h.versions) {
  close(x.current,x.receipts-x.payments);
  close(x.financial,x.assets-x.liabilities+x.derivatives);
  close(x.current+x.capital+x.discrepancy,x.financial);
  close(x.trade,x.exports-x.imports);
  close(x.trade,x.services+x.goods);
  close(x.primary,x.primaryIn-x.primaryOut);
  close(x.secondary,x.secondaryIn-x.secondaryOut);
  assert.ok(x.source.includes("www.bea.gov/sites/default/files/"));
}
for(const e of input) {
  const at=e.at.slice(0,16),after=run(at);
  assert.equal(after[0].latest.known,e.known);
  assert.equal(after[0].latest.period,e.rows[0].period);
  assert.ok(after.every(h=>h.versions.every(v=>v.at.slice(0,16)<=at)));
}
const exported=csv(all,day+"T23:59");
assert.equal(exported.length,27);
assert.equal(exported[1][exported[0].indexOf("current")],-361.41);
assert.equal(exported[2][exported[0].indexOf("current_revision_vs_prior")],-13.938);
assert.equal(exported[3][exported[0].indexOf("current_revision_vs_prior")],null);
const gap=run(day+"T23:59",input.filter(e=>!["2025-09-23","2026-01-14"].includes(e.known)));
assert.equal(gap.find(h=>h.period==="2025-Q2").versions.length,0);
assert.ok(csv(gap,day+"T23:59").every(row=>row.length===exported[0].length));
assert.equal(JSON.stringify(input),JSON.stringify(JSON.parse(raw)));
assert.throws(()=>run("2023-12-20T08:29"),/No BEA/);
for(const bad of ["2026-12-21T00:00","2026-02-30T08:30","2026-12-18T25:00","",null]) assert.throws(()=>run(bad));
for(const mutate of [e=>e.release+="?",e=>e.known="2023-12-01",e=>e.source=e.release,
  e=>e.at=e.known+"T08:30:00-04:00",e=>e.rows.reverse(),e=>e.rows[1].current*=-1,e=>e.rows[1].trade+=1,
  e=>e.rows[1].capital=null,e=>e.rows[0].assets+=1,e=>e.rows[0].receipts=-1,e=>e.rows[1].goodsOut=NaN]) {
  const bad=JSON.parse(raw);mutate(bad[0]);assert.throws(()=>run(day+"T23:59",bad),/BEA/);
}
assert.throws(()=>run(day+"T23:59",input.concat(input[0])));
console.log("BEA dated releases, revisions, trade, signed balance identities, rounding and missing observations passed.");
