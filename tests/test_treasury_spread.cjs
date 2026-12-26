const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const {treasuryBenchmark:load,indicativeSpread:calc}=vm.runInNewContext(
  fs.readFileSync("research/valuation.js","utf8")+";({treasuryBenchmark,indicativeSpread})",{TextEncoder});
const stamp="2026-12-19T06:47:24+00:00",date="2026-12-17";
const parse=(series,cutoff=date)=>load({series,checked:stamp},cutoff,Date.parse(stamp));
const data={t2y:[[date,4.81]],t10y:[[date,4.99]],t30y:[["2026-12-18",5.38]]};
const curves=parse(data);
assert.equal(curves.size,1);
const curve=curves.get(date);
const bp=(periods,frequency=2,remaining=1)=>calc(curve,{periods,frequency,remaining},0.05).bp;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,[a,b]);
close(bp(4),19);
close(bp(10),12.25);
close(bp(20),1);
close(bp(5,1),100*(200*(Math.sqrt(1.05)-1)-4.8775));
close(bp(11,2,0.5),11.6875);
assert.throws(()=>bp(1));
assert.throws(()=>bp(21));
assert.throws(()=>bp(61));
assert.throws(()=>parse(data,"2026-12-16"));
assert.throws(()=>load({checked:stamp,series:data},date,Date.parse(stamp)-1));
for(const rows of [[[date,2],[date,1]],[[date,"1"]],[["2026-02-30",3]],[["2026-12-20",1]]])
  assert.throws(()=>parse({...data,t2y:rows}));
console.log("Treasury dates, exact maturities, interpolation, stub, compounding, gaps and validation passed.");
const h15day="2026-12-22", checked="2026-12-23T02:00:01Z", now=Date.parse(checked);
const h15=(rate,when=checked,clock=now)=>load({checked:when,series:{t10y:[[h15day,rate]]}},h15day,clock);
close(calc(h15(5.02).get(h15day),{periods:20,frequency:2,remaining:1},0.06).bp,98);
for (const rate of [5.026,5.0200000001,-0.001,101,"5.02",null,Infinity])
  assert.throws(()=>h15(rate));
assert.throws(()=>h15(5.02,"2026-12-22T24:00:00Z"));
assert.throws(()=>h15(5.02,checked,NaN));
console.log("Models H.15 whole-basis-point and receipt boundary controls passed.");
