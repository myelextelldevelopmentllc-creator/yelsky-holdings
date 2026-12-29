"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const vm=require("node:vm"),fs=require("node:fs");
const lookup=vm.runInNewContext(fs.readFileSync("research/valuation.js","utf8")+";modelLookup");
const near={ticker:"AMR",name:"Alpha Metallurgical Resources",exchange:"NYSE"};
const listing={ticker:"META",name:"Meta Platforms",exchange:"NASDAQ"};
test("exact ticker wins over a company name and a previously open issuer",()=>{
  const all=Array(220).fill(near).concat(listing);
  const result=lookup(all,"  mEtA ",near);
  assert.equal(result.rows[0],listing);
  assert.equal(result.selected,listing);
  assert.equal(all[0],near);
  assert.equal(lookup([near,listing],"metallurgical",listing).selected,near);
  assert.equal(lookup(all,"",listing).selected,listing);
  assert.equal(lookup(all,"",listing).rows[0],listing);
  assert.equal(lookup(all,"nonexistent",near).rows.length,0);
});
test("multiple exact listings require explicit selection, with all available",()=>{
  const rows=Array.from({length:151},(_,i)=>({...listing,exchange:"M"+i}));
  const matches=lookup([near,...rows],"META",rows[20]);
  assert.equal(matches.selected,null);
  assert.equal(matches.rows.length,151);
  assert.equal(matches.rows.at(-1).exchange,"M150");
  assert.equal(matches.rows.includes(near),false);
});
