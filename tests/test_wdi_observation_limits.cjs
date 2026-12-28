"use strict";
const fs = require("node:fs"), vm = require("node:vm");
const test = require("node:test"), assert = require("node:assert/strict");
const src = fs.readFileSync("research/global_economy.js", "utf8");
const begin = src.indexOf(";(() =>");
const {parseFiles, publishedCohort} = vm.runInNewContext(
  src.slice(0, begin) +
  src.slice(src.indexOf("  const indicators = {", begin), src.indexOf("  let records = []", begin)) +
  src.slice(src.indexOf("  function validDate(value)", begin), src.indexOf("  function setOptions(", begin)) +
  ";({parseFiles,publishedCohort})", {report: {as_of: "2026-12-26"}});
const pop = "SP.POP.TOTL", trade = "NE.TRD.GNFS.ZS", gdp = "NY.GDP.MKTP.CD";
const rates = ["FP.CPI.TOTL.ZG", "BN.CAB.XOKA.GD.ZS", "NY.GDP.MKTP.KD.ZG"];
function page(id, value, code="BRA") {
  return [{sourceid:"2", lastupdated:"2026-12-16", page:1, pages:1, total:1},
    [{date:"2025", countryiso3code:code, country:{value:code}, indicator:{id}, value}]];
}
function valid(id, value) {
  for(const published of [true, false])
    assert.equal(parseFiles([page(id, value)], published).rows[0].value, value);
}
test("population uses persons, trade can exceed 100 percent and missing is distinct from zero", () => {
  for(const id of [pop,trade,gdp,"SL.UEM.TOTL.ZS",...rates]) {
    valid(id,null);
    valid(id,0);
    for(const v of [true,"42",NaN,Infinity,-Infinity]) assert.throws(()=>parseFiles([page(id,v)]));
  }
  valid(pop,2147483648);
  valid(trade,391.25);
  for(const [id,v] of [[pop,0.5],[pop,1e16],[pop,-1],[trade,-0.01],[trade,1.1e17],[gdp,1.1e17],
                        ["SL.UEM.TOTL.ZS",100.01],["SL.UEM.TOTL.ZS",-0.01]])
    for(const publication of [true,false]) assert.throws(()=>parseFiles([page(id,v)],publication));
});
test("rate bounds retain deflation, recession and current account deficit",()=>{
  for(const id of rates) {
    for(const v of [-1000000,-8.12,1000000]) valid(id,v);
    for(const v of [-1000001,1000001]) assert.throws(()=>parseFiles([page(id,v)]));
  }
  valid("SL.UEM.TOTL.ZS",100);
  const privateOnly=page("BX.KLT.DINV.WD.GD.ZS",-8);
  assert.equal(parseFiles([privateOnly],false).rows[0].value,-8);
  assert.throws(()=>parseFiles([privateOnly],true));
});
test("cohort rejects malformed eligible values but cannot see later records",()=>{
  const row={code:"BRA",id:pop,value:3.5,period:"2025",updated:"2026-12-16"};
  const compare=known=>publishedCohort([row],["BRA"],"2025",known,"2026-12-26",new Set(["BRA"]));
  assert.throws(()=>compare("2026-12-16"),/Invalid annual/);
  assert.ok(compare("2026-12-15").every(x=>x.current===null));
});
test("published metadata and observation identity must be unambiguous",()=>{
  for(const meta of [{page:true},{total:[1]},{pages:"1.0"},{sourceid:[2]},{per_page:0}]) {
    const p=page(pop,42);
    Object.assign(p[0],meta);
    assert.throws(()=>parseFiles([p],true));
  }
  const p=page(pop,42);
  assert.throws(()=>parseFiles([p,p],true));
  assert.equal(parseFiles([p,p],false).rows.length,1);
  const extra=page(trade,20)[1][0];
  assert.throws(()=>parseFiles([[{...p[0],total:2},[p[1][0],extra]]],true));
  assert.equal(parseFiles([p,page(pop,101,"WLD")],true).skipped,1);
});
test("the report year bounds the ten-year public window without clipping private history",()=>{
  const prior=page(pop,42);
  for (const year of ["1900","2015","2026"]) {
    prior[1][0].date=year;
    assert.throws(()=>parseFiles([prior],true));
  }
  prior[1][0].date="2016";
  assert.equal(parseFiles([prior],true).rows[0].period,"2016");
  prior[1][0].date="1997";
  assert.equal(parseFiles([prior],false).rows[0].period,"1997");
});
