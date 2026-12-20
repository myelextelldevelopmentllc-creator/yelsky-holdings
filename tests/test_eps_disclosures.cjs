const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const raw=fs.readFileSync("research/eps_disclosures.json","utf8"),source=fs.readFileSync("research/terminal.js","utf8");
const read=vm.runInNewContext(source+";epsEditions");
const data=JSON.parse(raw),apple="0000320193",msft="0000789019",day="2026-12-20";
const a=read(data,apple,day),m=read(data,msft,day);
assert.equal(a.length,3);
assert.equal(m.length,3);
for(const issuer of [msft,apple]) {
  const rows=read([...data].reverse(),issuer,day);
  for(const [i,r] of rows.entries()) {
    assert.equal(r.cik,issuer);
    assert.equal(r.shares,issuer===apple?"thousands":"millions");
    const scale=r.shares==="thousands"?1000:1;
    for(const x of [r.current,r.comparison]) {
      assert.equal(x.basic+x.effect,x.diluted);
      assert.equal((x.earnings*scale/x.basic).toFixed(2),x.basicEPS.toFixed(2));
      assert.equal((x.earnings*scale/x.diluted).toFixed(2),x.dilutedEPS.toFixed(2));
    }
    assert.equal(r.extraPct,100*r.current.effect/r.current.basic);
    assert.equal(r.dilutedChangePct,100*(r.current.diluted-r.comparison.diluted)/r.comparison.diluted);
    assert.equal(r.expenseChange,r.current.expense-r.comparison.expense);
    assert.equal(read(data,issuer,r.filed).length,2-i);
    assert.equal(read(data,issuer,day,r.filed)[0].period,r.period);
    assert.ok(r.source.endsWith("/"+r.document));
    assert.ok(r.index.endsWith("/"+r.accession+"-index.htm"));
    if(issuer===apple) {
      const u=r.rsu;
      assert.equal(u.opening+u.granted-u.vested-u.forfeited,u.closing);
      assert.equal(a.slice(i).reduce((s,x)=>s+x.current.expense,0),u.expenseYTD);
      assert.equal(a.slice(i).reduce((s,x)=>s+x.rsu.taxQuarter,0),u.taxYTD);
    } else if(i<2) assert.equal(JSON.stringify(r.comparison),JSON.stringify(m[i+1].current));
  }
}
assert.equal(JSON.stringify(data),JSON.stringify(JSON.parse(raw)));
assert.equal(m[0].current.basic,7426);
assert.equal(m[0].current.diluted,7446);
assert.equal(m[0].current.effect,20);
assert.equal(m[0].extraPct.toFixed(3),"0.269");
assert.equal(m[0].current.expense,3134);
assert.equal(m[0].index,"https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm");
assert.equal(read(data,msft,"2026-10-28")[0].current.basic,7433);
assert.equal(read(data,msft,"2026-10-29")[0].current.basic,7426);
assert.equal(read(data,msft,day,"2026-10-27")[0].period,"2025-09-30");
assert.equal(read(data,msft,day,"2026-10-28")[0].period,"2026-09-30");
assert.equal(read(data,apple,"2026-01-30").length,0);
assert.equal(read(data,"0000059478",day).length,0);
assert.equal(read([data[5]],apple,day)[0].rsu.expenseYTD,10523);
assert.equal(a[0].current.expense,3401);
assert.equal(a[0].rsu.closing,143962);
assert.equal(a[0].rsu.costBillions,26.7);
assert.equal(a[0].rsu.years,2.7);
assert.equal(a[0].rsu.taxYTD,-3217);
assert.equal(a[1].current.basicEPS,2.02);
assert.equal(a[2].current.effect,62198);
assert.throws(()=>read(data,apple,day,"2026-12-21"));
assert.throws(()=>read(data,apple,day,"2026-04-31"));
assert.throws(()=>read(data,undefined,day));
for(const mutate of [
  x=>x[5].period="2026-06-30",x=>x[5].document="msft-20260627.htm",x=>x[3].filed="2025-11-30",
  x=>x[5].form="10-Q/A",x=>x[4].comparison.end=x[4].period,x=>x[5].quarter=1,
  x=>x[5].current.basicEPS=2.03+0.001,x=>x[5].current.dilutedEPS=2.03,
  x=>x[3].shares="millions",x=>x[4].current.expense=7122,x=>x[4].current.expense=null,
  x=>x[5].rsu.expenseYTD=3401,x=>x[5].rsu.taxYTD=3217,x=>x[5].rsu.closing--,
  x=>x[5].rsu.openingFair=100,x=>x[4].rsu.years=NaN,x=>x[5].rsu=null,
  x=>x[5].comparison.effect=0,x=>x[3].current.earnings=Infinity,x=>x[4].current.diluted=-1,
  x=>x[5].rsu.grantFair="258.16",x=>x[3].current.basic=0,x=>x.push({...x[5],accession:"0000320193-26-000072"})
]) {
  const sample=JSON.parse(raw);
  mutate(sample);
  assert.throws(()=>read(sample,apple,day));
}
const forged=JSON.parse(raw);
forged[2].current.basic=7426194552;
assert.throws(()=>read(forged,msft,day));
assert.equal(read(forged,msft,"2026-10-28").length,2);
console.log("Same-filing EPS, unit precision, award reconciliation and cutoff checks passed");
