const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const check=vm.runInNewContext(fs.readFileSync("research/terminal.js","utf8")+";terminalPriceRule",{
  securityKey:r=>[r.cik,r.exchange,r.ticker].join(":")
});
const rule={key:"1:X:TEST",direction:"above",level:10};
const price={close:11,currency:"USD",adjustment_policy:"unadjusted",source:"Synthetic",as_of:"2026-11-16"};
const row={cik:"1",exchange:"X",ticker:"TEST",market_price:price};
const run=(change={},q={},day="2026-11-17")=>check({...rule,...change},[{...row,market_price:{...price,...q}}],day);
assert.ok(run().match);
assert.match(run().message,/unadjusted USD close \$11 · 2026-11-16 · Synthetic/);
assert.ok(run({direction:"below",level:12}).match);
for(const change of [{key:"2:X:TEST"},{direction:"bad"},{level:0},{level:Infinity},{level:11},{direction:"below"}])
  assert.ok(!run(change).match);
for(const q of [{close:NaN},{close:0},{close:"11"},{as_of:"2026-11-17"},{as_of:"2026-11-18"},
  {as_of:"2026-11-09"},{as_of:"2026-02-30"},{source:" "},{adjustment_policy:"split"},{currency:"EUR"}])
  assert.ok(!run({},q).match);
assert.ok(!check(rule,[row,row],"2026-11-17").match);
assert.ok(run({},{as_of:"2026-11-10"}).match);
assert.equal(run().match,run({},{},"2026-11-18").match);
assert.notEqual(run().match,run({},{close:12}).match);
assert.notEqual(run().match,run({level:9}).match);
assert.notEqual(run().match,run({},{as_of:"2026-11-15"}).match);
console.log("Rule identity, direction, cutoff, price age, currency, adjustment, attribution and receipt keys passed");
