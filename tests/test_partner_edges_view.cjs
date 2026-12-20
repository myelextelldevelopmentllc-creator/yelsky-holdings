const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync("research/global_economy.js","utf8");
const {read,review}=vm.runInNewContext(source.slice(source.indexOf("function censusGoodsRows("),
  source.indexOf("function appendCensusGoodsRelease("))+
  ";({read:censusGoodsRows,review:censusBilateralFlow})");
const edition=JSON.parse(fs.readFileSync("research/census_goods_202610.json","utf8"));
assert.equal(read(edition,"2026-12-07","2026","oct"),null);
const data=read(edition,"2026-12-08","2026","oct");
assert.equal(data.rows.length,233);
const flow=review(data,"Mexico");
assert.equal(flow.focal,"United States");
assert.equal(flow.flows[0].from,"United States");
assert.equal(flow.flows[0].to,"Mexico");
assert.equal(flow.flows[1].from,"Mexico");
assert.equal(flow.flows[1].to,"United States");
assert.equal(flow.flows[0].value,36655.7);
assert.equal(flow.flows[1].value,67044);
assert.equal(flow.flows[0].percent,100*36655.7/227158.9);
assert.equal(flow.flows[1].percent,100*67044/387158.9);
assert.equal(flow.flows[0].known,"2026-12-08");
assert.equal(flow.flows[0].source,edition.source+"#page=57");
assert.equal(flow.flows[1].mirror,null);
assert.equal(review(data,"Christmas Island").flows[0].value,null);
assert.equal(review(data,"Christmas Island").flows[1].percent,null);
assert.equal(review(data,"TOTAL"),null);
assert.equal(review(data,"Not a partner"),null);
assert.throws(()=>review(null,"Mexico"),/Choose a Census partner/);
assert.throws(()=>review(data,"Mexico","mirror"),/direction/);
assert.throws(()=>read({...edition,source:"https://bad.example/"}, "2026-12-08","2026","oct"),/Check Census/);
assert.throws(()=>read(edition,"2026-12-32","2026","oct"),/Check Census/);

// US exports vs Taiwan imports, Taiwan exports vs US imports. Signs remain
// exporter minus importer after reversing the selected direction.
for(const [year,period,imports,exports,outGap,inGap] of [
  ["2026","oct",5358,32933,850.8,-170.9],
  ["2026","ytd",49746,240708,674.3,-7727.9],
  ["2025","oct",3799,21135,1062.8,-1131.7],
  ["2025","ytd",39718,151621,4941.7,-4842.4]
]) {
  const result=read(edition,"2026-12-20",year,period);
  const x=review(result,"Taiwan","exports"),m=review(result,"Taiwan","imports");
  assert.equal(x.flows[0].mirror.value,imports);
  assert.equal(m.flows[0].mirror.value,exports);
  assert.equal(x.flows[0].mirror.table,5);
  assert.equal(m.flows[0].mirror.table,4);
  assert.equal(x.flows[0].mirror.difference,outGap);
  assert.equal(m.flows[0].mirror.difference,inGap);
  assert.equal(m.flows[1].mirror.difference,outGap);
  assert.equal(x.flows[1].mirror.difference,inGap);
  assert.equal(x.flows[0].mirror.known,year==="2026"?"2026-11-09":"2025-11-07");
  assert.equal(x.flows[0].page,year==="2026"?58:63);
  assert.equal(x.flows[0].mirror.source,
    "https://service.mof.gov.tw/public/Data/statistic/trade/news/11510/11510_%E8%8B%B1%E6%96%87%E6%96%B0%E8%81%9E%E7%A8%BF.pdf#page=3".replaceAll("11510",year==="2026"?"11510":"11410"));
  for(const e of m.flows) assert.equal(e.total,result.world[e.key]);
}
const absent=JSON.parse(JSON.stringify(edition));
absent.tables["2026"].find(r=>r[0]==="Taiwan")[3]=null;
const gap=review(read(absent,"2026-12-08","2026","oct"),"Taiwan").flows[1];
assert.equal(gap.percent,null);
assert.equal(gap.mirror.difference,null);
assert.equal(gap.mirror.value,32933);
console.log("US trade direction, denominators, two Taiwan releases, signed mirror differences and cutoffs passed.");
