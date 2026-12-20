const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {score,scan,check}=vm.runInNewContext(["workbench","scan","terminal"]
  .map(name=>fs.readFileSync("research/"+name+".js","utf8")).join("\n")+";({score:weightedScenario,scan:localScan,check:terminalCheckRows})");
const weights={margin:1,cash:1},spec={weights,min_weight_coverage:0.75};
const config={strategy:"quality",limit:10,minScore:0,minMargin:null,weights};
const make=(ticker,cash,prior=50)=>({ticker,exchange:"NYSE",screens:{quality:{
  score:prior,components:{margin:{percentile:90},cash:{percentile:cash}}
}}});
const present=make("A",0),missing=make("B",null),absent=make("C",null);
delete absent.screens.quality.components.cash;
for(const value of [null,undefined,NaN,Infinity,-1,101,"50",false,[],{}]){
  const screen=make("X",value).screens.quality;
  assert.equal(score(screen,weights,.75),null);
  assert.equal(score(screen,weights,.5),90);
  assert.equal(score(screen,{margin:0,cash:1},0),null);
}
assert.equal(score(present.screens.quality,weights,1),45);
assert.equal(score(make("D",100).screens.quality,weights,1),95);
assert.equal(score(make("E",0,0).screens.quality,{cash:1},1),0);
assert.equal(score(make("F",0,null).screens.quality,weights,.5),null);
assert.equal(score(absent.screens.quality,weights,.5),90);
assert.equal(score(null,weights,0),null);
for(const w of [{margin:-1},{margin:"1"},{margin:Infinity},{margin:NaN},{margin:0},null])
  assert.equal(score(present.screens.quality,w,0),null);
for(const threshold of [null,undefined,-.1,2,"0.5",Infinity])
  assert.equal(score(present.screens.quality,weights,threshold),null);
const rows=[missing,present,absent],before=JSON.stringify(rows);
const strict=scan(rows,config,spec);
assert.equal(strict.totalMatches,1);
assert.equal(strict.matches[0].row.ticker,"A");
assert.equal(strict.matches[0].score,45);
assert.equal(strict.rejections.minimum_score_or_factor_coverage,2);
const loose=scan(rows,config,{...spec,min_weight_coverage:.5});
assert.equal(loose.matches.map(r=>r.row.ticker).join(),"B,C,A");
assert.equal(loose.matches.map(r=>r.score).join(),"90,90,45");
assert.equal(scan(rows,{...config,weights:null},spec).matches[0].score,50);
assert.equal(JSON.stringify(rows),before);
console.log("Desktop custom weights, missing percentiles, zeroes, ties and saved score isolation passed");

const missingVerdict=check(missing,config,spec),zeroVerdict=check(present,config,spec);
assert.equal(missingVerdict.pass,false);
assert.equal(missingVerdict.tests[1][2],"Missing");
assert.equal(zeroVerdict.pass,true);
assert.equal(zeroVerdict.tests[1][1],45);
