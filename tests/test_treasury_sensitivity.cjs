const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/valuation.js","utf8");
const {treasuryResults:results,treasuryRisk:risk,treasuryPrior:prior}=vm.runInNewContext(
  src.slice(src.indexOf("function treasuryResults("))+";({treasuryResults,treasuryRisk,treasuryPrior})");
const near=(a,b,tol)=>assert.ok(Math.abs(a-b)<tol,a+" vs "+b);
const rows=results("2026-05-13");
assert.equal(rows.length,6);
for(const [i,r] of rows.entries()) {
  const base=risk(r), up=risk(r,1), down=risk(r,-1), stress=risk(r,100);
  // Centered differences on the full repricer. Include the irregular first interval.
  near(base.dv01,(down.shifted-up.shifted)/2,4e-7);
  near(base.modified,(down.shifted-up.shifted)/(2*.0001*base.dirty),4e-5);
  near(base.convexity,(up.shifted+down.shifted-2*base.clean)/(1e-8*base.dirty),.001);
  near(base.modified,stress.modified,1e-12);
  near(base.dv01,stress.dv01,1e-12);
  near(stress.shifted-base.clean+stress.error,stress.estimate,1e-11);
  assert.equal(base.error,0);
  assert.ok(Math.abs(up.error)<Math.abs(stress.error));
  assert.ok(stress.estimate<0 && stress.shifted<base.clean);
  if(i<3) {
    const p=prior(r);
    assert.equal(p.earlier.term,r.term);
    assert.equal(p.earlier.release,rows[i+3].release);
    assert.ok(p.earlier.release<r.release);
    near(p.bp,[29.6,29.1,44.7][i],1e-10);
    near(p.coverChange,[-.36,.01,-.08][i],1e-10);
  } else assert.equal(prior(r),null);
}
assert.throws(()=>risk(rows[0],1001));
assert.throws(()=>risk({...rows[0],next:"2026-11-16"}));
assert.throws(()=>risk({...rows[0],coupon:0}));
