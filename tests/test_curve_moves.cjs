const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const test=require("node:test");
const {treasuryWindow:read,treasuryMoves:compare,curveMoveExport:exportRows}=vm.runInNewContext(
  fs.readFileSync("research/indicators.js","utf8")+";({treasuryWindow,treasuryMoves,curveMoveExport})");
const checked="2026-12-19T17:11:12+00:00",a="2026-12-16",b="2026-12-17";
const pair=(x,y)=>[[a,x],[b,y]];
const series={t3m:pair(4.39,4.4),t2y:pair(4.71,4.81),t10y:pair(4.9,4.99),t30y:pair(5.3,5.38),
  fedFunds:[["2026-12-13",4.14],...pair(4.14,4.14)]};
const get=(input=series)=>compare(read(input,checked),a,b);

test("published dates, all maturity pairs and long-minus-short basis points",()=>{
  const data=read(series,checked);
  assert.equal(data.dates.join(","),a+","+b);
  assert.equal(data.checked,"2026-12-19T17:11:12.000Z");
  const {yields,slopes}=get();
  assert.equal(yields.map(y=>y.move).join(","),"1,10,9,8,0");
  assert.equal(slopes.map(s=>s.last).join(","),"18,59,39,41,57,98");
  assert.equal(slopes.map(s=>s.move).join(","),"-1,8,-1,9,-2,7");
  assert.ok(slopes.every(x=>x.initial==="Positive" && x.ending==="Positive"));
});
test("preserve negative rates and zero without rounding a gap into a flat slope",()=>{
  const {slopes,yields}=get({t3m:pair(0,-.02),t2y:pair(-.01,0),t10y:pair(-.02,0),t30y:pair(0,.02)});
  assert.deepEqual([yields[0].first,yields[0].last,yields[0].move],[0,-2,-2]);
  const s=slopes[0];
  assert.deepEqual([s.first,s.last,s.move,s.initial,s.ending],[-1,0,1,"Inverted","Flat"]);
  assert.equal(slopes[1].ending,"Positive");
  assert.equal(slopes[3].initial,"Inverted");
});
test("union of actual Treasury dates, no DFF-only dates, interpolation or carry",()=>{
  const data=read({t2y:[[a,5]],t10y:[[b,4]],fedFunds:series.fedFunds},checked);
  const {slopes,yields}=compare(data,a,b);
  assert.ok(slopes.every(s=>s.move===null && s.ending==="Unavailable" && s.initial==="Unavailable"));
  assert.equal(yields[1].first,500);
  assert.equal(yields[1].last,null);
  assert.equal(yields[2].move,null);
  assert.equal(read({fedFunds:series.fedFunds},checked).dates.length,0);
  for(const days of [[a,a],[b,a],["2026-12-13",b],[a,"2026-12-18"],["",b]])
    assert.throws(()=>compare(data,...days),/chronological/);
});
test("invalid vintages, duplicate observations, future and invalid days stay out",()=>{
  for(const stamp of ["bad",null,"2026-02-29T10:00:00Z","2026-12-19T12:00:00"]) assert.equal(read(series,stamp),null);
  for(const t10y of [[[b,5],[a,4]],[[a,4],[a,5]],[["2026-02-29",5]],[["2026-12-20",5]],
    [[b,NaN]],[[b,null]],[[b,"3.55"]],[[b,4.001]],[[a,4,5]]]) {
    const result=get({...series,t10y});
    assert.equal(result.yields[2].move,null);
    assert.equal(result.slopes[0].last,null);
    assert.equal(result.slopes[3].last,41);
  }
});
test("CSV rows preserve units, source series, distinct missing vs zero and two dates",()=>{
  const rows=exportRows(get({...series,t30y:[[b,5.38]]}));
  assert.equal(rows.length,12);
  assert.ok(rows.every(r=>r.length===rows[0].length));
  assert.equal(rows[1][5],4.39);
  assert.equal(rows[5][7],0);
  assert.equal(rows[6][4],"bp");
  assert.equal(rows[6][7],-1);
  assert.equal(rows[6][11],"https://fred.stlouisfed.org/series/DGS10");
  assert.equal(rows[6][13],"https://fred.stlouisfed.org/series/DGS2");
  assert.deepEqual(Array.from(rows[8].slice(2,8)),[a,b,"bp",null,39,null]);
  assert.ok(rows.slice(1).every(row=>row.at(-1)==="2026-12-19T17:11:12.000Z"));
});
