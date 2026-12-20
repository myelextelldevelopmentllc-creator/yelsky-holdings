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

for(const q of [{ticker:"OLD"},{symbol:"FOREIGN"},{cik:"0000000002"},{cik:[1]},{exchange:"OTHER"}])
  assert.ok(!run({},q).match);
assert.ok(run({},{cik:"0000000001",symbol:"TEST",exchange:"X"}).match);
assert.equal(run({enabled:false}).message,"Rule paused");
assert.equal(run({enabled:false}).match,undefined);
assert.equal(run({enabled:"yes"}).message,"Invalid rule");
assert.ok(run({enabled:true}).match);
assert.equal(check(rule,[null,row],"2026-11-17").row,row);
assert.equal(check(rule,null,"2026-11-17").message,"Security unavailable");
let raw=null,full=false,blocked=false;
const app=vm.runInNewContext(fs.readFileSync("research/terminal.js","utf8")+
  ";({read:readPriceRules,change:priceRuleChange,save:savePriceRules})",{
    securityKey:r=>[r.cik,r.exchange,r.ticker].join(":"),
    localStorage:{
      getItem(key){assert.equal(key,"yelsky.terminal.alerts"); if(blocked) throw Error();return raw;},
      setItem(key,value){assert.equal(key,"yelsky.terminal.alerts");if(full) throw Error();raw=value;}
    },document:{},$:()=>({hidden:true})
  });
const add=(list,entry=rule,rows=[row])=>app.change(list,entry,rows,"2026-11-17");
const empty=app.read();
assert.equal(empty.list.length,0);
assert.equal(add(empty).next.length,1);
assert.equal(empty.list.length,0);
assert.equal(add(empty,rule,[{...row,market_price:null}]).next.length,1);
assert.match(add(empty,rule,[]).error,/unique/);
assert.match(add(empty,rule,[row,row]).error,/unique/);
for(const bad of [{level:0},{level:Infinity},{direction:"invalid"},{key:"2:X:TEST"}])
  assert.match(add(empty,{...rule,...bad}).error,/unique/);
assert.equal(app.save(empty,add(empty).next),"");
assert.equal(raw,JSON.stringify([rule]));
assert.match(add(app.read()).error,/already saved/);
assert.match(add({list:[{...rule,enabled:false}]}).error,/already saved/);
assert.match(add({list:Array(100).fill({...rule,level:1})}).error,/limit/);
assert.match(app.save(empty,[]),/Saved rules changed/);
assert.equal(raw,JSON.stringify([rule]));
full=true;
assert.match(app.save(app.read(),[]),/Could not save/);
assert.equal(raw,JSON.stringify([rule]));
full=false;
assert.equal(app.save(app.read(),[]),"");
assert.equal(raw,"[]");
blocked=true;
assert.equal(app.read(),null);
assert.match(app.save(empty,[]),/unreadable/);
blocked=false;
for(const broken of ["null","[","{}","true",JSON.stringify(new Array(101))]) {
  raw=broken;
  assert.equal(app.read(),null);
  assert.match(add(app.read()).error,/unreadable/);
  assert.match(app.save(empty,[]),/unreadable/);
  assert.equal(raw,broken);
}
console.log("Price rule selection, failure recovery, pause, issuer checks and save races passed.");
