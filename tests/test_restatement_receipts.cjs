const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=name=>fs.readFileSync("research/"+name,"utf8");
const {restatementHistory:read,restatementRows:lines}=vm.runInNewContext(
  source("terminal.js")+"\n"+source("fmp_research.js")+";({restatementHistory,restatementRows})");
const raw=source("restatement_receipts.json"),data=JSON.parse(raw),end="2026-12-20";
assert.equal(data.length,11);
const records=read([...data].reverse(),end);
const [q3,q2,q1,radio]=records;
assert.equal(records.length,4);
assert.equal(q3.original.accession,"0001837240-24-000168");
assert.equal(q3.amendment.accession,"0001837240-24-000230");
assert.equal(q3.original.source,"https://www.sec.gov/Archives/edgar/data/1837240/000183724024000168/sym-20240629.htm");
assert.equal(q3.amendment.source,"https://www.sec.gov/Archives/edgar/data/1837240/000183724024000230/sym-20240629.htm");
assert.equal(q3.notices[1].source,"https://www.sec.gov/Archives/edgar/data/1837240/000119312524266541/d868548d8ka.htm");
assert.equal(read(data,"2010-04-01").length,0);
assert.equal(read(data,"2010-07-28")[0].notices.length,0); // EDGAR accepted the evening before filing.
assert.equal(read(data,"2010-07-29")[0].notices[0].period,"2010-07-22");
assert.equal(read(data,"2010-08-23")[0].amendment,null);
assert.equal(read(data,"2010-08-24")[0].amendment.accession,"0001041657-10-000063");
assert.equal(read(data,"2024-02-08").length,1);
assert.equal(read(data,"2024-05-07").length,2);
assert.equal(read(data,"2024-07-31").length,3);
assert.equal(read(data,"2024-08-01").length,4);
assert.equal(read(data,"2024-11-18")[0].notices.length,0);
assert.equal(read(data,"2024-11-19")[0].notices.length,1);
assert.equal(read(data,"2024-11-27")[0].notices.length,1);
assert.equal(read(data,"2024-11-28")[0].notices.length,2);
for(const r of read(data,"2024-12-04").slice(0,3)) {
  assert.equal(r.amendment,null);
  assert.equal(r.notices[1].updates,r.notices[0].accession);
  assert.ok(lines(r).every(row=>row.values.length===1));
  assert.ok(!JSON.stringify(r).includes("10-Q/A"));
}
for(const r of read(data,"2024-12-05").slice(0,3)) {
  assert.equal(r.amendment.form,"10-Q/A");
  for(const row of lines(r)) {
    const [o,d,n]=row.values;
    assert.equal(row.values.length,3);
    assert.equal(Math.round((o+d)*100),Math.round(n*100));
  }
}
const values=(h,period,name)=>Array.from(lines(h).find(r=>r.duration===period && r.label===name).values);
assert.deepEqual(values(q1,"3 months","Revenue"),[368450,-8507,359943]);
assert.deepEqual(values(q1,"3 months","Net loss"),[-12967,-6105,-19072]);
assert.deepEqual(values(q1,"Balance sheet","Stockholders’ equity"),[160607,-217736,-57129]);
assert.deepEqual(values(q2,"3 months","Cost of revenue"),[380139,-17027,363112]);
assert.deepEqual(values(q2,"6 months","Cost of revenue"),[678483,-19484,658999]);
assert.deepEqual(values(q2,"6 months","Basic and diluted loss per share"),[-0.10,-0.03,-0.13]);
assert.deepEqual(values(q3,"3 months","Revenue"),[491862,-21524,470338]);
assert.deepEqual(values(q3,"9 months","Revenue"),[1284613,-61000,1223613]);
assert.deepEqual(values(q3,"9 months","Net loss"),[-68123,-32503,-100626]);
assert.deepEqual(values(radio,"Year","Net loss"),[-52887,0,-52887]);
assert.deepEqual(values(radio,"Balance sheet","Total equity"),[248053,-52225,195828]);
assert.deepEqual(values(radio,"Balance sheet","Redeemable noncontrolling interests"),[0,52225,52225]);
assert.equal(radio.amendment.index,"https://www.sec.gov/Archives/edgar/data/1041657/000104165710000063/0001041657-10-000063-index.html");
assert.match(radio.amendment.note,/net loss stayed the same/);
assert.throws(()=>read(data,"2024-02-31"),/cutoff/);
assert.throws(()=>read([...data,data[0]],end),/duplicate/);
for(const mutate of [
  d=>d[8].original=d[4].accession,d=>d[10].notice=d[6].accession,d=>d[7].updates=d[0].accession,
  d=>d[6].affected.pop(),d=>d[7].affected[1]=d[7].affected[0],d=>d[6].accounts=d[3].accounts,
  d=>d[8].cik=d[0].cik,d=>d[8].unit="USD",d=>d[8].perShare="USD",d=>d[7].filed=d[6].filed,
  d=>d[8].filed=d[7].filed,d=>d[7].document="other.htm",d=>d[8].period=d[9].period,
  d=>d[8].accounts.quarter.loss[1]="-6105",d=>d[10].accounts.nineMonths.revenue[0]++,
  d=>d[9].accounts.sixMonths.cost[1]++,d=>d[5].accounts.quarter.gross++,d=>d[4].accounts.balance.assets++,
  d=>d[10].accounts.quarter.commonLoss=[-2488,-2192,-4680],d=>delete d[9].accounts.sixMonths,
  d=>d[2].accounts.year.loss=[-52887,1,-52886],d=>d[2].accounts.balance.redeemable=[0,52224,52224],
  d=>d[7].issuer="Different",d=>d[7].note="",d=>d.splice(6,1),d=>d.splice(7,1),d=>d.splice(3,1)
]) {
  const changed=JSON.parse(raw);
  mutate(changed);
  assert.throws(()=>read(changed,end),/Check|duplicate/);
}
console.log("Original reports, non-reliance notices, amendments and signed account changes passed");
