const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const {run,archive,cropArchive}=vm.runInNewContext(["economic_accounts","release_analysis"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n")+";({run:releaseAnalysis,archive:wheatArchive,cropArchive})");
const common={area:"Example",commodity:"Corn",unit:"kt",definition:"Test",adjustment:"NSA"};
const p={...common,analysis:"Crop balance",useBasis:"Domestic plus exports"};
const a={seasonStart:"2025-09-01",seasonEnd:"2026-08-31",vintage:"A",issued:"2025-08-02",known:"2025-08-03",
  source:"Example",status:"Forecast",opening:10,production:100,imports:10,domestic:80,exports:20,ending:20};
const b={...a,vintage:"B",issued:"2025-10-01",known:"2025-10-05",production:110,ending:30};
const calc=(rows,packet=p,cut=b.known)=>run({...packet,rows},cut).rows;
assert.equal(calc([b,a])[0][11],30);
assert.equal(calc([b,a])[0][12],10);
assert.equal(calc([b,a],p,b.issued)[0][11],20);
assert.equal(calc([a],{...p,useBasis:"Domestic"})[0][11],25);
assert.equal(calc([{...a,imports:null}])[0][11],null);
assert.equal(calc([{...a,ending:19}])[0][11],null);
assert.equal(calc([{...a,domestic:0,exports:0,ending:120}])[0][11],null);
assert.equal(calc([{...a,opening:.1,production:.2,imports:0,domestic:.2,exports:0,ending:.1}])[0][11],50);
assert.throws(()=>calc([a,a]));
assert.throws(()=>calc([{...a,unit:"lb"}]));
const sale={...common,analysis:"Export sales",destination:"Example B"};
const w={...a,issued:"2025-10-01",known:"2025-10-02",period:"2025-09-11",netSales:10,shipped:8,outstanding:51};
const x={...w,period:"2025-09-18",netSales:-2,shipped:12,outstanding:37};
const next=calc([x,w],sale)[1];
assert.equal(next[6],-14);
assert.equal(next[7],-14);
assert.equal(next[8],0);
assert.equal(calc([w,{...x,period:"2025-09-25"}],sale)[1][8],null);
assert.equal(calc([w,{...x,outstanding:null}],sale)[1][7],null);
const before={...w,seasonStart:"2024-09-01",seasonEnd:"2025-08-31",period:"2025-08-28"};
assert.equal(calc([before,{...w,period:"2025-09-04"}],sale)[1][7],null);
for(const bad of [{period:"2025-10-03"},{shipped:-1},{destination:"Other"},{seasonEnd:"2026-11-01"}])
  assert.throws(()=>calc([{...w,...bad}],sale));
console.log("Crop balances, forecast revisions, sales cancellations, missing weeks and season isolation passed.");
// USDA WASDE 677 p.11, November column only. Prior seasons use the same
// publication vintage and must not leak into the November 9 snapshot.
const wheat={...p,area:"US",commodity:"Wheat",unit:"million bushels",definition:"WASDE 677"};
const releases=[
  [2024,"Reported",696,1979,150,1141,829,855],
  [2025,"Estimate",855,1989,125,1141,908,920],
  [2026,"Forecast",920,1534,145,1106,750,743]
].map(([year,status,opening,production,imports,domestic,exports,ending])=>({
  seasonStart:year+"-06-01",seasonEnd:(year+1)+"-05-31",vintage:"677",issued:"2026-11-10",
  known:"2026-11-10",source:"USDA WASDE 677 p.11",status,opening,production,imports,domestic,exports,ending
}));
assert.equal(calc(releases,wheat,"2026-11-09").length,0);
const observed=calc(releases,wheat,"2026-11-10");
assert.equal(observed.length,3);
for(const [i,total] of [1970,2049,1856].entries()) {
  assert.equal(observed[i][9],0);
  assert.equal(observed[i][10],total);
  assert.equal(observed[i][11],100*releases[i].ending/total);
}
console.log("USDA WASDE 677 wheat balances and publication cutoff passed for three marketing years.");

const annual=archive("Crop balance"),weekly=archive("Export sales");
const annualAt=date=>run(annual,date).rows;
const weeklyAt=date=>run(weekly,date).rows;
assert.equal(annualAt("2024-09-11").length,0);
const sep=annualAt("2024-09-12");
assert.equal(sep.length,2);
assert.equal(sep[0][11],100*702/1818);
assert.equal(sep[1][11],100*828/1961);
assert.equal(sep[1][12],null);
assert.equal(annualAt("2026-11-09")[1][2],"Forecast");
const updated=annualAt("2026-11-10");
assert.equal(updated.length,4);
assert.equal(updated[1][2],"Reported");
assert.equal(updated[1][12],100*855/1970-100*828/1961);
assert.equal(updated[3][11],100*743/1856);
assert.equal(weeklyAt("2023-12-20").length,0);
const dec=weeklyAt("2023-12-21");
assert.equal(dec.length,2);
assert.ok(Math.abs(dec[1][8]-0.1)<1e-9);
assert.equal(weeklyAt("2026-02-19").length,2);
const previous=weeklyAt("2026-02-20")[2];
assert.equal(previous[3],288);
assert.equal(previous[7],null);
const feb=weeklyAt("2026-02-26")[3];
assert.equal(feb[3],243);
assert.equal(feb[4],540);
assert.equal(feb[5],4878);
assert.equal(feb[6],-297);
assert.equal(feb[7],-297);
assert.equal(feb[8],0);
assert.throws(()=>archive("Other"));
console.log("USDA wheat archive, edition cutoffs, historical revisions and shipment reconciliation passed.");

const history=(rows,packet=p,cut="2026-12-01")=>run({...packet,rows},cut).historyView.rows;
const mid={...a,vintage:"A2",issued:"2025-09-01",known:"2025-10-06",production:104,ending:24};
const versions=history([mid,b,a]);
assert.equal(versions.length,3);
assert.equal(versions[0][4],null);
assert.equal(versions[0][9],null);
assert.equal(versions[1][9],4);
assert.equal(versions[2][4],"A2");
assert.equal(versions[2][9],6);
assert.equal(versions[2][11],6);
assert.equal(versions[2][15],6);
assert.equal(history([mid,b,a],p,b.known)[1][9],10);
assert.equal(history([a,{...b,ending:null}])[1][15],null);
assert.equal(history([a,{...b,opening:2}])[1][9],null);
const real=run(annual,"2026-11-10").historyView;
assert.equal(real.rows.length,5);
assert.equal(real.rows[2][4],"WASDE 652");
assert.equal(real.rows[2][15],27);
assert.equal(real.rows[3][4],null);
assert.ok(real.rows.every(row=>row.length===real.headers.length));
assert.equal(run(annual,"2026-11-09").historyView.rows.length,2);

const corrected={...w,issued:"2025-10-03",known:"2025-10-04",vintage:"Correction",
  netSales:-1,shipped:null,outstanding:47};
const weeklyHistory=history([x,corrected,w],sale);
assert.equal(weeklyHistory[1][8],-11);
assert.equal(weeklyHistory[1][9],null);
assert.equal(weeklyHistory[1][10],-4);
assert.equal(weeklyHistory[2][8],null);
assert.equal(history([x,corrected,w],sale,"2025-10-03").length,2);
assert.equal(calc([x],sale)[0][11],null);
assert.ok(calc([w,x,corrected],sale)[1][11].startsWith("Correction · "));
assert.equal(calc([w,x,corrected],sale)[1][7],-10);
assert.equal(calc([w,x,corrected],sale,"2025-10-03")[1][7],-14);
// The 26 February release repeats the prior week. Preserve both receipts.
assert.equal(weeklyAt("2026-02-26")[2][10].split(" · ")[0],"FAS 2026-02-20");
assert.equal(weeklyAt("2026-02-26")[3][11].split(" · ")[0],"FAS 2026-02-26");
assert.equal(weeklyAt("2026-03-04").length,4);
const march=weeklyAt("2026-03-05");
assert.equal(march.length,5);
assert.equal(march[4][3],203.1);
assert.equal(march[4][4],348.9);
assert.equal(march[4][5],4732.2);
assert.ok(Math.abs(march[4][8])<1e-9);
assert.equal(weeklyAt("2026-03-11").length,5);
const follow=run(weekly,"2026-03-12");
assert.equal(follow.rows.length,6);
assert.equal(follow.historyView.rows.length,9);
assert.equal(follow.rows[5][3],455.4);
assert.equal(follow.rows[5][4],432);
assert.equal(follow.rows[5][5],4755.6);
assert.ok(Math.abs(follow.rows[5][8])<1e-9);
const reprints=follow.historyView.rows.filter(row=>row[4]!==null);
assert.equal(reprints.length,3);
assert.ok(reprints.every(row=>row.slice(8,11).every(value=>value===0)));
console.log("Crop release history, delayed revisions, prior-week evidence and missing fields passed.");

const corn=cropArchive("Crop balance","Corn"),exportsUS=cropArchive("Export sales","Corn");
for (const packet of [corn,exportsUS]) {
  assert.equal(packet.commodity,"Corn");
  assert.ok(packet.rows.every(r=>r.seasonStart.endsWith("-09-01") && r.seasonEnd.endsWith("-08-31")));
  assert.ok(packet.publications.every(item=>item.url.startsWith("https://") &&
    packet.rows.some(row=>row.vintage===item.vintage && row.known===item.issued)));
}
assert.throws(()=>cropArchive("Export sales","Other"),/commodity/);
assert.throws(()=>cropArchive("Other","Corn"),/crop view/);
assert.equal(run(corn,"2026-10-08").rows.length,0);
const october=run(corn,"2026-11-09");
assert.equal(october.rows.length,3);
assert.equal(october.rows.at(-1)[8],1849);
assert.equal(october.rows.at(-1)[10],16305);
assert.equal(october.rows.at(-1)[12],null);
const november=run(corn,"2026-11-10");
assert.equal(november.historyView.rows.length,6);
assert.ok(november.historyView.rows.every(r=>r[7]===0));
assert.equal(november.rows.at(-1)[8],1758);
assert.equal(november.rows.at(-1)[10],16255);
assert.equal(november.rows.at(-1)[11],100*1758/16255);
assert.equal(november.rows.at(-1)[12],100*1758/16255-100*1849/16305);
assert.equal(november.historyView.rows.at(-1).slice(10,16).join(","),"0,-141,0,-25,-25,-91");
assert.equal(run(exportsUS,"2026-02-19").rows.length,0);
assert.equal(run(exportsUS,"2026-03-11").rows.length,3);
const cornWeeks=run(exportsUS,"2026-03-12").rows;
assert.equal(cornWeeks.length,4);
assert.equal(cornWeeks[0][8],null);
assert.equal(cornWeeks[1][8],0);
assert.ok(Math.abs(cornWeeks[2][8]+0.1)<1e-9);
assert.equal(cornWeeks[3].slice(2,9).join(","),"2026-03-05,1503.3,1684.8,24776.8,-181.5,-181.5,0");
assert.ok(cornWeeks[3][11].startsWith("FAS 2026-03-05"));
assert.equal(run({...exportsUS,rows:exportsUS.rows.filter((_,i)=>i!==2)},"2026-03-12").rows.at(-1)[8],null);
console.log("Corn balances, September seasons, published net sales and precision residuals passed.");

// USDA WASDE 676–678, published October, November and December 2026.
// The comparative columns become available on each edition's publication date.
const beans=cropArchive("Crop balance","Soybeans"),beanSales=cropArchive("Export sales","Soybeans");
assert.equal(beans.unit,"million bushels");
assert.equal(beans.publications.length,3);
assert.equal(beans.rows.length,9);
assert.equal(run(beans,"2026-10-08").rows.length,0);
for(const [date,reports,production,domestic,sales,ending,use] of [
  ["2026-10-09",1,4562,2892,1695,315,4587],["2026-11-09",1,4562,2892,1695,315,4587],
  ["2026-11-10",2,4574,2894,1720,300,4614],["2026-12-09",2,4574,2894,1720,300,4614],
  ["2026-12-10",3,4574,2874,1740,300,4614]
]) {
  const check=run(beans,date),row=check.rows.at(-1);
  assert.equal(check.rows.length,3);
  assert.equal(check.historyView.rows.length,3*reports);
  assert.ok(check.historyView.rows.every(x=>x[7]===0 && x[2]<=date));
  assert.equal(row.slice(0,3).join(","),"2026-09-01,2027-08-31,Forecast");
  assert.equal(row.slice(3,11).join(","),[315,production,25,domestic,sales,ending,0,use].join(","));
  assert.equal(row[11],100*ending/use);
  assert.equal(row[12],reports===1?null:100*ending/use-100*315/4587);
  assert.ok(row[13].includes("p. 15"));
}
assert.equal(beans.publications.at(-1).url,
  "https://esmis.nal.usda.gov/sites/default/release-files/796182/wasde1226.pdf#page=15");
for(const [packet,novEnd,decEnd,use,revision,page] of [
  [annual,743,748,1856,"0,0,5,0,0,5",11],[corn,1758,1858,16155,"0,0,0,0,-100,100",12],
  [beans,300,300,4614,"0,0,0,-20,20,0",15]]) {
  assert.equal(run(packet,"2026-12-09").rows.at(-1)[8],novEnd);
  const after=run(packet,"2026-12-10"),last=after.rows.at(-1);
  assert.equal(last[8],decEnd);
  assert.equal(last[10],use);
  assert.equal(last[11],100*decEnd/use);
  assert.ok(last[13].includes("WASDE 678"));
  assert.ok(packet.publications.at(-1).url.endsWith("wasde1226.pdf#page="+page));
  assert.equal(after.historyView.rows.at(-1).slice(10,16).join(","),revision);
  assert.equal(after.historyView.rows.at(-1)[4],"WASDE 677");
}
assert.equal(beanSales.unit,"thousand metric tons");
assert.equal(run(beanSales,"2026-03-04").rows.length,0);
assert.equal(run(beanSales,"2026-03-11").rows.length,1);
const weeks=run(beanSales,"2026-03-12").rows;
assert.equal(weeks.length,2);
assert.equal(weeks[0].slice(0,6).join(","),"2025-09-01,2026-08-31,2026-02-26,383.5,1119.5,9880.6");
assert.equal(weeks[0][8],null);
assert.equal(weeks[1].slice(2,6).join(","),"2026-03-05,456.7,995.3,9342");
assert.equal(weeks[1][6].toFixed(1),"-538.6");
assert.equal(weeks[1][7].toFixed(1),"-538.6");
assert.equal(weeks[1][8],0);
assert.ok(weeks[1][11].includes("FAS 2026-03-05"));
assert.ok(beanSales.publications[0].url.endsWith("2-26-26.pdf#page=30"));
assert.ok(beanSales.publications[1].url.endsWith("3-5-26.pdf#page=32"));
console.log("Three soybean vintages, December wheat and corn, weekly commitments and source cutoffs passed.");
