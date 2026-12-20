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
