const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const policy=vm.runInNewContext(fs.readFileSync("research/indicators.js","utf8")+";policyWindow");
const from="2025-01-01",to="2025-12-31",cutoff="2026-01-01";
const all=policy("All",from,to,cutoff);
assert.equal(all.rows.length,24);
assert.equal(new Set(all.rows.map(r=>r.source)).size,24);
assert.equal(all.rows.filter(r=>r.after===r.before).length,13);
for(const [bank,net,initial,final,host] of [
  ["ECB",-100,300,200,"www.ecb.europa.eu"],
  ["Federal Reserve",-75,425,350,"www.federalreserve.gov"],
  ["Bank of England",-100,475,375,"www.bankofengland.co.uk"]]) {
  const {rows,totals}=policy(bank,from,to,cutoff);
  assert.equal(totals.length,1);
  assert.equal(totals[0].delta,net);
  assert.equal(rows.length,8);
  assert.equal(rows[0].after,final);
  assert.equal(rows.at(-1).before,initial);
  for(const [i,r] of rows.entries()) {
    assert.ok(r.source.startsWith("https://"+host+"/"));
    assert.ok(r.meeting<=r.published && (!r.effective || r.published<=r.effective));
    assert.equal(r.width,bank==="Federal Reserve"?25:0);
    if(i) {
      assert.ok(rows[i-1].published>r.published);
      assert.equal(rows[i-1].before,r.after);
    }
    if(bank==="Federal Reserve") assert.equal(r.note,r.source.replace("a.htm","a1.htm"));
    if(bank==="Bank of England") {
      assert.equal(r.effective,r.before===r.after?null:r.published);
      assert.equal(r.history,r.before===r.after?null:"https://www.bankofengland.co.uk/boeapps/database/Bank-Rate.asp");
    }
  }
}
const jun=policy("Federal Reserve","2025-06-18","2025-06-18","2025-06-19");
assert.equal(jun.rows[0].effective,"2025-06-20");
assert.equal(jun.totals[0].delta,0);
const uk=policy("Bank of England",from,"2025-02-05","2025-02-06");
assert.equal(uk.rows.length,0);
assert.equal(uk.totals[0].delta,null);
assert.equal(policy("Bank of England",from,"2025-02-06","2025-02-07").rows[0].meeting,"2025-02-05");
assert.equal(policy("All","2025-12-18",to,cutoff).rows.length,2);
for(const params of [["Other",from,to,cutoff],["All",to,from,cutoff],["ECB",from,to,to],
    ["All",from,"2025-02-29",cutoff],["All","2024-12-31",to,cutoff],["All",from,to,""],
    ["All",from,to,"bad"],["All",from,"2026-01-01","2026-01-02"]])
  assert.throws(()=>policy(...params),/announcement dates/);
console.log("2025 policy archive, publication cutoff, rate continuity and absent months passed");

const liquidity=vm.runInNewContext(fs.readFileSync("research/indicators.js","utf8")+";liquidityHistory");
const fed="Federal Reserve",eu="Eurosystem",report="2026-12-20";
for(const bank of [fed,eu]) {
  const rows=liquidity(bank,report,report);
  assert.equal(rows.length,8);
  for(const [i,r] of rows.entries()) {
    assert.equal(r.balances.length,4);
    assert.ok(r.balances.every(v=>Number.isSafeInteger(v) && v>=0));
    assert.equal(new Date(r.observed).getUTCDay(),bank===fed?3:5);
    assert.ok(r.observed<r.issued);
    assert.equal(liquidity(bank,r.issued,report).length,i);
    assert.ok(r.url.includes(r.issued.replaceAll("-","").slice(bank===fed?0:2)));
    if(i) assert.equal(Date.parse(r.observed)-Date.parse(rows[i-1].observed),604800000);
  }
}
const us=liquidity(fed,report,report),ecb=liquidity(eu,report,report);
assert.equal(us.at(-1).balances.join(","),"6749679,2919473,8921,339458");
assert.equal(us.at(-1).balances[1]-us.at(-2).balances[1],-123437);
assert.equal(liquidity(fed,"2026-11-27",report).at(-1).observed,"2026-11-18");
assert.equal(liquidity(fed,"2026-11-28",report).at(-1).observed,"2026-11-25");
assert.equal(ecb.at(-1).balances.join(","),"5898671,338672,55,1864567");
assert.equal(ecb.at(-1).balances[0]-ecb.at(-2).balances[0],7004); // ECB transaction change is 7,003
assert.equal(liquidity(eu,"2026-11-17","2026-11-17").at(-1).observed,"2026-11-06");
for(const invalid of ["",null,"bad","2026-02-29","2026-12-21","2026-12-17T00:00:00Z"]) {
  assert.throws(()=>liquidity(eu,invalid,report),/publication cutoff/);
}
assert.throws(()=>liquidity(fed,report,"bad"),/publication cutoff/);
assert.throws(()=>liquidity("Other",report,report),/banking system/);
console.log("Federal Reserve and Eurosystem weekly balances, holiday and release cutoffs passed");
