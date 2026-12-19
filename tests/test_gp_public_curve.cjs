const assert=require("node:assert/strict");
const test=require("node:test");
const read=path=>require("node:fs").readFileSync("research/"+path+".js","utf8");
const rates=read("indicators"), plots=read("graphite_plots");
const code=rates.slice(rates.indexOf("const dailyRateKeys"),rates.indexOf("function showDailySpreads"))+
  plots.slice(plots.indexOf("function gpTreasuryDates"),plots.indexOf("let refreshGraphitePlots"));
const parse=require("node:vm").runInNewContext(code+";gpTreasuryDates");
const checked="2025-01-06T17:30:00.000Z",now=Date.parse(checked);
const a="2025-01-02",b="2025-01-03",c="2025-01-06";
const series={t3m:[[a,0],[b,1],[c,2]],t2y:[[a,1],[b,2]],t10y:[[a,-1],[b,3],[c,4]],t30y:[[a,1],[b,4],[c,5]]};
test("newest common date first, preserve zero and negative rates",()=>{
  const result=parse({series,checked},now);
  assert.deepEqual([...result.dates.keys()],[b,a]);
  assert.deepEqual(Array.from(result.dates.get(a),p=>p.value),[0,1,-1,1]);
  assert.deepEqual(Array.from(result.dates.get(b),p=>p.id),["DGS3MO","DGS2","DGS10","DGS30"]);
});
test("no substitution or interpolation across failed tenors",()=>{
  for (const t2y of [undefined,[],[[a,1],[a,2]],[[b,2],[a,1]],[[a,null]],[[a,"4"]],[["2025-01-07",4]],[["2025-02-30",1]]]) {
    assert.equal(parse({checked,series:{...series,t2y}},now).dates.size,0);
  }
});
test("publication checks require real zoned timestamps and no lookahead",()=>{
  for (const time of [null,now,"2025-01-03","2025-02-30T17:30:00Z","2025-01-06T17:30:01Z"]) {
    assert.throws(()=>parse({series,checked:time},now));
  }
  assert.equal(parse({series,checked:"2025-01-06T12:30:00-05:00"},now).checked,checked);
});
