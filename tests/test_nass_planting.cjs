const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const file=name=>fs.readFileSync("research/"+name,"utf8");
const raw=file("nass_planting.json"),archive=JSON.parse(raw);
const {read,errors,scenario}=vm.runInNewContext(
  file("economic_accounts.js")+"\n"+file("nass_yields.js")+
  ";({read:nassPlantingHistory,errors:nassPlantingErrors,scenario:nassPlantingScenario})");
const opts={asOf:"2026-12-20",through:"2026-12-20",crop:"corn",stage:"planted",week:"last"};
const run=(options={},a=archive)=>read(a,{...opts,...options});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+" vs "+b);
assert.equal(archive.progress.length,34);
assert.equal(archive.releases.length,16);
assert.equal(run({through:"2010-05-23"}).length,0);
assert.equal(run({through:"2010-05-24",week:"prior"})[0].sample.current,93);
assert.equal(run({through:"2011-01-13"})[0].outcome,null);
assert.equal(run({through:"2011-01-14"})[0].outcome,152.8);
assert.equal(run({through:"2015-02-04"}).at(-1).outcome,null);
assert.equal(run({through:"2015-02-05"}).at(-1).outcome,171);
assert.equal(run({through:"2019-02-07"}).at(-1).outcome,null);
assert.equal(run({through:"2019-02-08"}).at(-1).outcome,176.4);
assert.equal(run({through:"2024-03-10"}).at(-1).outcome,null);
assert.equal(run({through:"2024-03-11"}).at(-1).outcome,177.3);
assert.equal(run({through:"2026-01-11"}).at(-1).outcome,null);
assert.equal(run({through:"2026-01-12"}).at(-1).outcome,186.5);
assert.equal(run({through:"2026-05-31"}).at(-1).sample,null);
assert.equal(run({through:"2026-06-01"}).at(-1).sample.current,93);
const history=run();
assert.equal(history.length,17);
assert.equal(history[2].sample,null); // May 29, 2012 omits the planting table.
assert.equal(history[2].delta,null);
assert.equal(history[2].result.corn.yield,123.4);
assert.equal(history[9].delta,-32);
assert.equal(history[10].sample.current,93);
assert.equal(history[10].sample.average,89);
assert.equal(run({week:"prior"})[10].sample.coverage,91);
assert.equal(run({week:"prior",stage:"emerged"})[10].sample.coverage,92);
assert.equal(run({week:"prior",crop:"soy",stage:"emerged"})[9].movement,null);
assert.equal(run({week:"prior",crop:"soy",stage:"emerged"})[11].sample.current,41);
assert.equal(run({week:"prior",crop:"soy",stage:"emerged"})[11].sample.average,25);
assert.equal(run({crop:"soy",stage:"emerged"})[14].sample.current,39);
assert.equal(run({week:"prior"})[16].sample.current,86);
assert.equal(run({week:"prior"})[16].sample.average,83);
assert.equal(history[7].model,null);
assert.equal(history[8].train.length,5);
assert.ok(history[9].delta<history[9].model.low);
assert.equal(history.at(-1).outcome,null);
assert.equal(history.at(-1).result,undefined);
assert.equal(errors(history.slice(0,8)),null);
assert.equal(errors(history).count,8);
close(errors(history).baseline.mae,4.383333333333333);
close(errors(history).model.mae,14.074004763912345);
close(errors(history).model.rmse,20.30663845827882);
close(history.at(-1).model.estimate,188.73348369635264);
const last=history.at(-1),base=last.model.estimate;
const higher=scenario(last,"corn","planted",2);
assert.equal(higher.current,95);
close(higher.altered,base+2*last.model.slope);
assert.equal(last.model.estimate,base);
assert.equal(last.sample.current,93);
assert.equal(scenario(last,"corn","planted",0).change,0);
assert.throws(()=>scenario(last,"corn","planted",-8),/Keep/);
assert.throws(()=>scenario(last,"corn","planted",8),/Keep/);
assert.throws(()=>scenario(last,"corn","planted",NaN),/Keep/);
assert.throws(()=>scenario(last,"soy","planted",0),/Select/);
assert.throws(()=>scenario(history[2],"corn","planted",0),/Select/);
assert.throws(()=>scenario(run({stage:"emerged"}).at(-1),"corn","emerged",18),/Keep/);
// Independent normal equations with a different summation order. Verify
// each year's fitted line and confirm the bulletin alone gives the same fit.
for(const crop of ["corn","soy"]) for(const week of ["prior","last"]) for(const stage of ["planted","emerged"]) {
  const settings={crop,stage,week},series=run(settings);
  assert.equal(errors(series).count,8);
  assert.ok(errors(series).model.mae>errors(series).baseline.mae);
  for(const row of series) {
    if(!row.model) continue;
    const known=row.report.known;
    const early=run({...settings,through:known}).at(-1);
    assert.equal(early.season,row.season);
    assert.equal(early.outcome,null);
    close(early.model.estimate,row.model.estimate);
    const past=series.filter(p=>p.season<row.season && p.sample && p.baseline!==null && p.result.known<known);
    assert.deepEqual(Array.from(row.train),Array.from(past,p=>p.season));
    const n=past.length;
    let sx=0,sy=0,sxx=0,sxy=0;
    for(const p of past) {
      const x=p.sample.current-p.sample.average;
      const y=p.outcome-p.baseline;
      sx+=x;sy+=y;sxx+=x*x;sxy+=x*y;
    }
    const b=(n*sxy-sx*sy)/(n*sxx-sx*sx);
    close(row.model.slope,b);
    close(row.model.intercept,(sy-b*sx)/n);
    close(row.model.estimate,row.baseline+(sy-b*sx)/n+b*row.delta);
  }
}
const changed=JSON.parse(raw);
changed.releases.at(-1).corn.yield=150;
close(run({},changed).at(-2).model.estimate,history.at(-2).model.estimate);
assert.notEqual(run({},changed).at(-1).model.estimate,base);
const missing=JSON.parse(raw);
missing.releases.splice(-2,1);
assert.equal(run({},missing).at(-1).baseline,null);
assert.equal(run({},missing).at(-1).model,null);
const shuffled=JSON.parse(raw);
shuffled.progress.reverse();
shuffled.releases.reverse();
close(run({},shuffled).at(-1).model.estimate,base);
for(const opts of [{through:"2025-02-29"},{through:"2027-01-01"},{crop:"rice"},{stage:"harvest"},{week:"next"}])
  assert.throws(()=>run(opts),/Choose/);
for(const mutate of [
  a=>a.yieldUnit="tonnes",a=>a.source="other",a=>a.progress[0].known="2010-05-25",
  a=>a.progress[0].week="2010-05-22",a=>a.progress[1].corn.planted.current="90",
  a=>a.progress[0].soy.emerged.average=-1,a=>a.progress[0].corn.emerged.current=99,
  a=>a.progress[0].soy.planted.coverage=0,a=>a.progress[0].corn.emerged.previous=101,
  a=>a.progress[0].url="https://example.org/a.pdf",a=>a.progress.push(a.progress[0]),
  a=>a.releases.push(a.releases[0]),a=>a.releases[0].known=a.releases[0].issued,
  a=>a.releases[0].corn.production=0,a=>a.releases.at(-1).soy.yield=Infinity,
  a=>a.releases.at(-1).url=a.releases.at(-2).url,a=>a.releases.at(-1).issued="2026-01-10",
  a=>[a.progress.at(-1).url,a.progress.at(-2).url]=[a.progress.at(-2).url,a.progress.at(-1).url]
]) {
  const copy=JSON.parse(raw);mutate(copy);
  assert.throws(()=>run({},copy),/Check/);
}
console.log("Dated USDA progress, vintage isolation, 8 model variants, held-out errors and scenario checks passed");
