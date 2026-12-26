"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const {test} = require("node:test");
const vm = require("node:vm");
const {score, scan, check} = vm.runInNewContext(
  ["workbench", "scan", "terminal"].map(
    name => fs.readFileSync("research/"+name+".js","utf8")
  ).join("\n")+";({score:weightedScenario,scan:localScan,check:terminalCheckRows})"
);
function screen(points) {
  return {score:20, components:Object.fromEntries(points.map((percentile,i)=>["f"+i,{percentile}]))};
}
const weights = values => Object.fromEntries(values.map((v,i)=>["f"+i,v]));
const uniform = [1,1,1,1,1], decreasing = [5,4,3,2,1];
// Derived December 25 component percentiles in form order. The archived
// cash receipt is absent and therefore excluded, not interpreted as zero.
for(const [ticker,points,base,expected] of [
  ["SNWV",[5.23,null,7.37,16.94,94.44],uniform,31],
  ["JBL",[75.25,null,10.75,93.79,92.19],uniform,68],
  ["VMD",[null,62.90,66.33,75.83,66.92],uniform,68],
  ["SYNA",[null,69.88,38.98,30.97,51.55],decreasing,51],
  ["TPR",[null,91.67,92.86,91.67,91.67],[1,2,3,4,5],91.93],
]){
  test(ticker+" retains exact decimal ties, threshold and drilldown on rescaling",()=>{
    const source=screen(points);
    const row={ticker,exchange:"Reference",screens:{research:source}};
    const spec={weights:weights(base),min_weight_coverage:.65};
    for(const multiplier of [.001,.1,1,3,5,10,1e-20,1e20]){
      const w=weights(base.map(n=>n*multiplier));
      const config={strategy:"research",limit:1,minScore:expected,weights:w};
      assert.equal(score(source,w,.65),expected);
      assert.equal(scan([row],config,spec).matches[0].score,expected);
      assert.equal(check(row,config,spec).tests[1][1],expected);
      assert.equal(scan([row],{...config,minScore:expected+.01},spec).totalMatches,0);
    }
    assert.equal(source.score,20);
  });
}
test("Coverage boundary, no early point rounding, missing and invalid factors",()=>{
  const s=screen([10,null]);
  assert.equal(score(s,weights([.69999999,.30000001]),.7),10);
  assert.equal(score(s,weights([.69999998,.30000002]),.7),null);
  assert.equal(score(screen([12.344999999999999]),weights([1]),1),12.34);
  assert.equal(score(screen([12.345]),weights([1]),1),12.35);
  assert.equal(score(screen([.004,.005]),weights([1,1]),1),0);
  assert.equal(score(screen([0,100]),weights([1e-300,1e-300]),1),50);
  assert.equal(score(s,weights([Number.MIN_VALUE,0]),1),10);
  assert.equal(score(s,weights([NaN,1]),0),null);
  assert.equal(score(s,weights([0,1]),0),null);
});
test("Independent integer oracle, stable under order and scale, across 8192 combinations",()=>{
  let n=0;
  for(let a=0;a<32;a++)for(let b=1;b<=32;b++)for(const multiplier of [.01,.1,1,2,3,5,10,87]){
    const p=a*317%10001,q=b*313%10001;
    const exact=Math.floor((2*(p*a+q*b)+a+b)/(2*(a+b)))/100;
    const w=weights([a*multiplier,b*multiplier]);
    const input=screen([p/100,q/100]);
    assert.equal(score(input,w,1),exact);
    assert.equal(score(input,Object.fromEntries(Object.entries(w).reverse()),1),exact);
    n++;
  }
  assert.equal(n,8192);
});
