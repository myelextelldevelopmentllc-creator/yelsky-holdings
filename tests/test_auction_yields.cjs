const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/valuation.js","utf8");
const {treasuryResults:results,treasuryReprice:check}=vm.runInNewContext(
  src.slice(src.indexOf("function treasuryResults("))+";({treasuryResults,treasuryReprice})");
const end="2026-12-20";
const rows=results(end).reverse();
assert.equal(rows.length,6);
assert.equal(results("2026-02-09").length,0);
assert.equal(results("2026-02-10").length,1);
assert.equal(results("2026-05-12").length,5);
assert.equal(results(end,"10").length,2);
assert.equal(results(end,"10","c-2036")[0].series,"C-2036");
assert.equal(results(end,"3","2056").length,0);
assert.equal(results(end,"","2026-05-15").length,3);
const cover=[2.631,2.393,2.665,2.551,2.407,2.306];
const prices=[99.948932,99.578196,99.999398,99.747787,99.256552,99.292811];
const high=[3.518,4.177,4.750,3.965,4.468,5.046];
for(const [i,r] of rows.entries()) {
  const m=check(r);
  assert.equal(+m.clean.toFixed(6),prices[i]);
  assert.equal(m.fraction,i<3?179/181:1);
  assert.equal(+m.ytm.toFixed(3),high[i]);
  assert.equal(+m.competitive.toFixed(3),cover[i]);
  assert.ok(Math.abs(m.shares.reduce((a,b)=>a+b)-100)<1e-10);
  assert.equal(m.change,0);
  assert.ok(check(r,100).change<0 && check(r,-100).change>0);
  // Independent closed form, price under a 37 bp scenario.
  const y=(r.high+.37)/200,n=r.term*2-1,v=(1+y)**(-n);
  const expected=((1+(1-v)/y)*r.coupon/2+100*v)/(1+m.fraction*y)-m.accrued;
  assert.ok(Math.abs(expected-check(r,37).shifted)<1e-9);
}
assert.equal(rows[0].cover,2.62);
assert.equal(rows[0].fima[1],105000000);
assert.equal(rows[3].fima[1],200000000);
assert.equal(rows[4].bid[1],41869018000);
assert.equal(rows[4].indirect[1],26775518000);
for(const patch of [{term:4},{high:null},{cover:2.63},{clean:99.94},{accrued:0},{other:[0,0]},
    {bid:[500,0]},{dealer:[1,1]},{next:"2026-08-16"},{issue:"2026-02-29"},{maturity:"2029-02-16"}])
  assert.throws(()=>check({...rows[0],...patch}));
for(const delta of [NaN,Infinity,-1001,1001,""]) assert.throws(()=>check(rows[0],delta));
assert.throws(()=>results("2026-02-29"));
assert.throws(()=>results(end,"50"));
