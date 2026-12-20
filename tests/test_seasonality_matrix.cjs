"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),test=require("node:test");
const {dailyStudies}=vm.runInNewContext(fs.readFileSync("research/graphite_plots.js","utf8")+";GraphitePlots");
const points=[["2023-12-28",30],["2023-12-29",100],["2024-01-31",110],["2024-02-29",110],
  ["2024-03-28",99],["2024-04-30",150],["2024-06-28",100],["2024-07-31",80],["2024-08-30",80]]
  .map(([date,close])=>({date,close,low:close,high:close}));
test("matrix and summary use the same dated closes across leap day, gaps and year boundaries",()=>{
  const {season,seasonalYears}=dailyStudies(points,[],"2024-08-31");
  const year=seasonalYears.get("2024");
  assert.equal(year.length,12);
  assert.equal(year[0].from,"2023-12-29");
  assert.equal(year[1].date,"2024-02-29");
  for(const [i,v] of [[0,10],[1,0],[2,-10],[6,-20]]) {
    assert.ok(Math.abs(year[i].value-v)<1e-11);
    assert.equal(season[i][0],year[i].value);
  }
  assert.equal(year[3].reason,"Following month missing");
  assert.equal(year[4],null);
  assert.equal(year[5].reason,"Previous month missing");
  assert.equal(year[7].reason,"Terminal month");
  assert.equal(season.flat().length,4);
});
test("later observations cannot enable the terminal return or fill absent years",()=>{
  const {season,seasonalYears}=dailyStudies(points,[],"2024-02-29");
  assert.equal(seasonalYears.get("2024")[1].reason,"Terminal month");
  assert.equal(seasonalYears.get("2024")[2],null);
  assert.equal(season.flat().length,1);
  const sparse=[points[0],{...points[1],date:"9999-11-30"}];
  assert.equal(dailyStudies(sparse,[],"9999-12-01").seasonalYears.size,2);
  const invalid=[points[0],{...points[2],close:0},points[3],points[4]];
  assert.equal(dailyStudies(invalid,[],"2024-05-01").season.flat().length,0);
});
