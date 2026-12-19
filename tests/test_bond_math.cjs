const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const bond=vm.runInNewContext(fs.readFileSync("research/valuation.js","utf8")+";bulletBond",{TextEncoder});
const base={price:100,coupon:5,frequency:2,periods:10,remaining:1,shock:100};
const close=(v,w,tol=1e-9)=>assert.ok(Math.abs(v-w)<tol,v+" vs "+w);
const b=bond(base);
close(b.ytm,0.05);
close(b.macaulay,4.4854327646226);
close(b.modified,b.macaulay/1.025);
const zero=bond({...base,price:100/1.02**10,coupon:0});
close(zero.ytm,.04);
close(zero.macaulay,5);
close(zero.convexity,110/(2*1.02)**2);
close(zero.shifted,100/1.025**10);
const negative=bond({...base,periods:1,price:101,coupon:0});
close(negative.ytm,2*(100/101-1));
const fraction=bond({...base,periods:1,price:102.5/Math.sqrt(1.025)-1.25,remaining:.5});
close(fraction.ytm,.05);
close(fraction.macaulay,.25);
close(fraction.accrued,1.25);
// Direct annuity repricing against independent centered finite differences.
const pv=y=>100/(1+y/2)**10+5*(1-(1+y/2)**-10)/y;
const h=1e-5;
close(b.convexity,(pv(.05+h)+pv(.05-h)-200)/h**2/100,1e-5);
close(b.dv01,(pv(.05-h)-pv(.05+h))/(2*h*10000));
for(const bad of [{price:0},{periods:1.5},{frequency:3},{remaining:0},{coupon:-1},{shock:Infinity},{price:NaN}])
  assert.throws(()=>bond({...base,...bad}));
assert.equal(bond({...base,coupon:0,frequency:1,periods:1,price:101,shock:-10000}).shifted,null);
console.log("Par, zero, negative, stub discount, finite differences, shock and invalid terms passed");
