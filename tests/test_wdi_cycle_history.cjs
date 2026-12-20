const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {study,history,csv}=vm.runInNewContext(fs.readFileSync("research/connected.js","utf8")+
  ";({study:countryCycle,history:countryCycleHistory,csv:cycleHistoryCSV})");
const peers=["USA","MEX","CAN"],cutoff="2026-12-20";
function snapshot() {
  const values={USA:[3,1,4,-2],CAN:[3,3,5,0],MEX:[-1,10,6,-5],JPN:[6,2,3,5]};
  return ["NY.GDP.MKTP.KD.ZG","FP.CPI.TOTL.ZG","SL.UEM.TOTL.ZS","BN.CAB.XOKA.GD.ZS"].map((id,i)=>{
    const rows=Object.entries(values).flatMap(([countryiso3code,series])=>["2023","2024","2025"].map(date=>({
      countryiso3code,date,indicator:{id},value:date==="2023"?1:date==="2024"&&countryiso3code==="CAN"&&i===1?null:series[i]})));
    return [{sourceid:"2",page:1,pages:1,total:rows.length,lastupdated:"2026-12-10"},rows];
  });
}
const pages=snapshot(), original=JSON.stringify(pages);
const run=(p=pages,scope=peers)=>history(p,2025,cutoff,scope,"USA",5);
const years=run();
assert.equal(years.length,5);
assert.equal(years[0].score,75);
assert.equal(years[0].components.map(c=>c.rank).join(","),"75,75,100,50");
assert.equal(years[0].components[0].ties,2);
assert.equal(years[0].components[1].ties,2);
assert.equal(years[0].components[1].lower,1);
assert.equal(years[0].eligible.join(","),"CAN,MEX,USA");
assert.equal(years[1].complete,2);
assert.equal(years[1].pressure,0);
assert.equal(years[1].score,null);
assert.equal(years[1].reason,"Fewer than three complete economies");
assert.equal(years[2].score,50);
assert.equal(years[2].components[2].ties,3);
assert.equal(years[2].phase,"No prior");
assert.equal(years[3].score,null);
assert.equal(years[3].growth,null);
assert.equal(years[3].phase,"Unknown");
assert.match(years[4].reason,/Missing/);
assert.ok(run(pages,peers.concat("JPN"))[0].score<75);
assert.equal(study(pages,2025,cutoff,peers).rows.find(x=>x.code==="MEX").pressure,3);
const exportRows=csv(years,cutoff,peers), index=key=>exportRows[0].indexOf(key);
assert.equal(exportRows.length,6);
assert.ok(exportRows.every(r=>r.length===exportRows[0].length));
assert.equal(exportRows[1][index("growth_contribution")],18.75);
assert.equal(exportRows[1][index("inflation_updated")],"2026-12-10");
assert.equal(exportRows[2][index("growth_contribution")],null);
assert.equal(exportRows[5][index("growth_pct")],null);
assert.equal(exportRows[1][index("unemployment_source")],"https://data.worldbank.org/indicator/SL.UEM.TOTL.ZS");
assert.equal(JSON.stringify(pages),original);
const mixed=snapshot();mixed[0][0].lastupdated="2026-12-11";
assert.ok(run(mixed).every(year=>year.score===null&&year.pressure===null));
assert.equal(run(mixed)[0].reason,"Unmatched WDI updates");
assert.equal(study(pages,2025,"2027-12-20",peers).stale,true);
assert.equal(study(pages,2025,cutoff,peers).stale,false);
for(const bad of [[],["USA","USA"],["USA","WLD"],["CAN","MEX"]]) assert.throws(()=>run(pages,bad));
assert.throws(()=>history(pages,2025,cutoff,peers,"CAN",500));
const malformed=snapshot();malformed[2][1][0].value=-1;
assert.throws(()=>run(malformed),/Invalid/);
const future=snapshot();future[0][0].lastupdated="2026-12-21";
assert.throws(()=>run(future),/future/);
console.log("WDI selected cohorts, exact ties, pressure, gaps, update boundaries, ranks and exported observations passed.");
