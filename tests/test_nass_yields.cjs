// Exercise published observations, revisions and the holding-period boundary without a network.
const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const archive=JSON.parse(fs.readFileSync("research/nass_corn.json","utf8"));
const src=["economic_accounts","release_analysis","nass_yields"].map(n=>
  fs.readFileSync("research/"+n+".js","utf8")).join("\n");
const read=vm.runInNewContext(src+";nassCornHistory");
const study=(day,state="Iowa",data=archive)=>read(data,state,day,"2026-11-17");
assert.equal(study("2022-01-11"),null);
assert.throws(()=>study("2026-11-18"),/Choose a date/);
assert.throws(()=>study("2025-02-29"),/Choose a date/);
assert.throws(()=>study("2024-01-12","United States"),/listed state/);
const jan=study("2022-01-12");
assert.equal(jan.editions.length,1);
assert.equal(jan.summary.length,0);
assert.equal(jan.regional.length,3);
assert.equal(jan.regional.at(-1).observed,205);
assert.equal(study("2023-01-11").regional.at(-1).observed,205);
const revision=study("2023-01-12").regional[2];
assert.equal(revision.observed,204);
assert.equal(revision.change,-1);
assert.equal(revision.known,"2023-01-12");
assert.match(revision.source,/cropan23\.pdf#page=10$/);
const prior=study("2026-01-11");
assert.equal(prior.summary.length,2);
assert.equal(prior.regional.at(-1).season,2024);
assert.equal(prior.regional.some(r=>r.source.includes("cropan26")),false);
const last=study("2026-01-12");
assert.equal(last.summary.length,3);
assert.equal(last.regional.at(-1).observed,210);
assert.equal(last.regional.at(-1).median,167.5);
assert.equal(last.regional.at(-1).error,-42.5);
assert.equal(last.regional.at(-1).change,null);
for(const [i,[mae,rmse,bias,band]] of [
  ["22.146","27.435","-4.683","31/41"],
  ["30.585","38.143","4.390","26/41"],
  ["23.378","29.230","-5.329","35/41"]
].entries()){
  const r=last.summary[i];
  assert.equal(r[0],String(2023+i));
  assert.equal(r[1],(2022+i)+"-12-31");
  assert.equal(r[3],41);
  assert.equal(r[4].toFixed(3),mae);
  assert.equal(r[5].toFixed(3),rmse);
  assert.equal(r[6].toFixed(3),bias);
  assert.equal(r[7],band);
}
const withheld=study("2026-01-12","Maine");
assert.equal(withheld.regional.length,7);
assert.ok(withheld.regional.every(r=>r.observed===null && r.median===null && r.error===null));
// Counterfactual late revisions and the evaluated state's own history cannot train its baseline.
const changed=JSON.parse(JSON.stringify(archive));
for(const edition of changed.releases) for(const col of edition.values) {
  col[changed.states.indexOf("Iowa")]=400;
  if(edition.known>"2024-12-31") col.fill(400);
}
const replay=study("2026-01-12","Iowa",changed).regional.at(-1);
assert.equal(replay.median,167.5);
assert.equal(replay.observed,400);
assert.equal(replay.error,-232.5);
console.log("NASS corn releases, cutoff, missing states, revisions and 123 held-out comparisons passed");

const harvested=last.production[0];
assert.equal(harvested.season,"2025");
assert.equal(harvested.acresK,13200);
assert.equal(harvested.bushelsK,2772000);
assert.equal(harvested.yield,210);
assert.equal(harvested.growth.toFixed(3),"5.522");
assert.match(harvested.areaSource,/cropan26\.pdf#page=9$/);
assert.match(harvested.source,/cropan26\.pdf#page=10$/);
assert.equal(prior.production[0].season,"2024");
assert.equal(prior.production[0].known,"2025-01-10");
assert.equal(prior.production.at(-1).growth,null);
assert.ok(withheld.production.every(r=>[r.acresK,r.bushelsK,r.yield,r.growth].every(v=>v===null)));
for(const state of archive.states){
  const result=study("2026-01-12",state);
  for (const [j,r] of result.production.entries()) {
    const y=result.regional.at(-1-j);
    assert.equal(r.season,String(y.season));
    assert.equal(r.yield,y.observed);
    assert.equal(r.known,y.known);
    assert.equal(r.source,y.source);
  }
}
console.log("NASS harvest, production and yield matched for 48 states across 7 seasons");

const stages=vm.runInNewContext(src+";nassCornStages");
const progress=(date,state="Iowa",a=archive)=>stages(a,state,date,"2026-11-17");
assert.equal(progress("2024-05-19").length,0);
assert.equal(progress("2024-05-20").length,2);
assert.equal(progress("2025-09-14").length,11);
assert.equal(progress("2025-09-15","Delaware"),null);
assert.throws(()=>progress("2025-02-29"),/Choose a date/);
assert.throws(()=>progress("2026-11-18"),/Choose a date/);
assert.throws(()=>progress("2025-09-15","Unknown"),/listed state/);
const sep=progress("2025-09-15");
assert.equal(sep.length,14);
assert.equal(sep[0].stage,"Dented");
assert.equal(sep[0].week,"2025-09-14");
assert.equal(sep[0].known,"2025-09-15");
assert.equal(sep[0].observed,90);
assert.equal(sep[0].priorYear,83);
assert.equal(sep[0].previous,80);
assert.equal(sep[0].average,89);
assert.equal(sep[0].weekly,10);
assert.equal(sep[0].gap,1);
assert.equal(sep[0].base,"2020–2024");
assert.equal(sep[2].previous,0);
assert.equal(sep[2].weekly,3);
assert.match(sep[2].source,/prog3725\.pdf#page=2$/);
assert.equal(sep.at(-2).gap,-8);
assert.equal(sep.at(-1).base,"2019–2023");
assert.equal(progress("2025-05-19")[0].weekly,15);
for(const name of archive.progressStates){
  const list=progress("2025-09-15",name);
  assert.equal(list.length,14);
  for(const point of list) {
    assert.equal(point.weekly,point.observed-point.previous);
    assert.equal(point.gap,point.observed-point.average);
  }
}
for(const corrupt of [
  e=>e.stages.push(e.stages[0]), e=>e.stages[0].page=0, e=>e.week=e.known,
  e=>e.stages[0].reported[0]=101, e=>e.stages[0].priorYear[1]=null,
  e=>e.stages[0].average.pop(), e=>e.url="https://example.org/prog3725.pdf"
]){
  const broken=JSON.parse(JSON.stringify(archive));
  corrupt(broken.progress.at(-1));
  assert.equal(progress("2025-09-14","Iowa",broken).length,11);
  assert.throws(()=>progress("2025-09-15","Iowa",broken),/Check USDA/);
}
console.log("USDA corn stage progress and bulletin boundaries passed");
