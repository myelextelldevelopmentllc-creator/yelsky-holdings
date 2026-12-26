"use strict";
const assert=require("node:assert/strict"), test=require("node:test"), vm=require("node:vm");
const {createHash}=require("node:crypto"),fs=require("node:fs");
const source=fs.readFileSync("research/desk.js","utf8");
const [views,chart,csv]=vm.runInNewContext(source.slice(source.indexOf("function brokerIndustryViews("),
  source.indexOf("function mountBrokerIndustry("))+";[brokerIndustryViews,brokerIndustryChart,brokerIndustryCSV]");
const report="2026-12-25",all=views(report,report);
const sample=id=>all.find(s=>s.id===id);
const digest=matrix=>createHash("sha256").update(JSON.stringify(matrix)).digest("hex");
const previous=day=>new Date(Date.parse(day)-86400000).toISOString().slice(0,10);
const share=(part,whole)=>Number((100*part/whole).toFixed(2));
const metrics=v=>v.metrics.length?v.metrics.map(i=>v.headers[i]):[""];

// Independent transcription from the Federal Register copies of Tables 1A
// and 1B, and a separate reading of SEC DERA Tables 2 and 3. See the scope
// and serialized field order in docs/BROKER_INDUSTRY.md.
const register=[
  ["size-2017-12-A","89666cc5e9900ef89b2322bd7ceaff98b32b0ecec3daa3f35a76b5bd8413ef49",3841,366,5,"0.0",228,60],
  ["size-2017-12-B","1394e0de3cd19a3619220e99a25a0c43c7ca84b438f4ad20bdd9fd68db0cac2e",2857,360,0,"-0.6",229,60],
  ["size-2018-12-A","11f811fd7049d93ab5d5bcfec1a45b9b0378f9fa906329fe70b8c65f7c039d0c",3764,563,0,"+0.1",405,90],
  ["size-2018-12-B","c9fdcc0b2d6c7e8a95100af36af65bb1f658ab350940b648e1fbe1a48cd6f4cd",2766,452,0,"+0.2",406,91],
];
test("registration tables preserve all 128 original figures and the firm-count conflict",()=>{
  for(const [id,hash,firms,dual,gap,assetGap,page,gov] of register) {
    const v=sample(id),totals=v.rows[7];
    assert.deepEqual(Array.from(v.rows,r=>r[0]),["Over $50bn","$1bn to $50bn","$500m to $1bn","$100m to $500m",
      "$10m to $100m","$1m to $10m","Under $1m","Published total"]);
    assert.equal(digest(v.rows.map(r=>[r[1],r[2],r[4],r[5]])),hash);
    assert.equal(totals[1],firms);
    assert.equal(totals[2],dual);
    for(const [,n,both,pct] of v.rows) assert.equal(pct,share(both,n));
    const difference=i=>v.rows.slice(0,7).reduce((s,r)=>s+r[i],0)-totals[i];
    assert.equal(difference(1),gap);
    assert.equal(difference(2),0);
    assert.equal(difference(5),0);
    assert.equal(difference(4).toFixed(1),assetGap.replace("+",""));
    assert.ok(v.review.includes(assetGap+" USD bn"));
    assert.equal(v.review.includes("Unresolved"),gap>0);
    if(gap) assert.match(v.review,/3,846.*3,841/);
    assert.ok(v.url.endsWith("#page="+page));
    assert.ok(v.publication.endsWith("#page="+gov));
  }
});

test("the change in the adviser registration definition stays visible and scoped",()=>{
  const first=sample("size-2017-12-A"),second=sample("size-2018-12-A");
  assert.match(first.definition,/State investment adviser registrations are excluded.*389/);
  assert.match(second.definition,/SEC or state.*898.*359 dual firms excluding state advisers/);
  assert.ok(first.definitionURL.endsWith("#page=226"));
  assert.ok(second.definitionURL.endsWith("#page=402"));
  assert.equal(first.rows.at(-1)[3],9.53);
  assert.equal(second.rows.at(-1)[3],14.96);
  for(const id of ["size-2017-12-B","size-2018-12-B"]) {
    assert.doesNotMatch(sample(id).definition,/359/);
    assert.match(sample(id).coverage,/subset.*Form BR/);
  }
  assert.doesNotMatch(JSON.stringify(views("2019-07-11",report)),/86031|2018-12|359 dual|2019-07-12/);
});

test("a publication cutoff gates the complete view, chart and links",()=>{
  assert.equal(all.length,8);
  assert.equal(new Set(all.map(v=>v.id)).size,8);
  assert.equal(new Set(all.map(v=>[v.topic,v.title].join("|"))).size,8);
  for(const [issued,published,at,reference] of [
    ["2018-04-18","2018-05-09",2,"2018-08582.pdf"],
    ["2019-06-05","2019-07-12",4,"2019-12164.pdf"],
    ["2025-06","2025-06-26",6,"broker-dealer-activity-united-states"],
    ["2026-06-11","2026-06-17",8,"2026-12163.pdf"]
  ]) {
    const before=views(previous(published),report),now=views(published,published);
    assert.equal(before.length,at-2);
    assert.equal(now.length,at);
    const entrants=now.filter(v=>v.published===published);
    assert.equal(entrants.length,2);
    for(const v of entrants) {
      assert.equal(v.issued,issued);
      assert.ok(v.publication.includes(reference));
      assert.ok(!JSON.stringify(before).includes(v.url));
      assert.ok(!JSON.stringify(before).includes(v.publication));
      assert.throws(()=>csv(v.id,previous(published),report,metrics(v)[0]));
    }
  }
  for(const invalid of [null,undefined,0,{},[],["2019-07-12"],"0000-01-01","2026-2-07","2025-02-29","2026-11-31","2026-01-01T10:00",""]) {
    assert.throws(()=>views(invalid,report));
    assert.throws(()=>views("2018-05-09",invalid));
  }
  assert.throws(()=>views("2026-12-26",report));
  for(const bad of ["__proto__",["clearing"],"unknown","",null]) assert.throws(()=>csv(bad,report,report,"All firms"));
  for(const bad of [null,undefined,["All firms"],"Other","Period","Asset difference USD bn",""])
    assert.throws(()=>csv("clearing",report,report,bad));
  assert.throws(()=>csv("registered",report,report,"Firms"));
  assert.throws(()=>csv("orders",report,report,""));
});

test("same-quarter denominators, assets in USD billions and independently rounded totals",()=>{
  const clearing=sample("clearing"),top=sample("concentration");
  assert.equal(clearing.rows.length,15);
  assert.equal(top.rows.length,15);
  const year=row=>Number(row[0].slice(0,4));
  const printed=r=>[year(r),r[1],r[4],r[2],r[5],r[3],r[6]];
  assert.equal(digest(clearing.rows.map(printed)),"da31fedd4dbd48535d187d0c1284f48296f78cba55ca02b1143477fb8133066c");
  assert.equal(digest(top.rows.map(r=>[year(r),...r.slice(1)])),"2b6812bd1f22e6bed3ea75e85265b4a8c55028791417025987bbebdef05027f6");
  const gaps=[];
  for(const [i,[period,allFirms,carrying,other,assets,carryingAssets,otherAssets,firmPct,assetPct,gap]] of clearing.rows.entries()) {
    assert.equal(period,(2010+i)+" Q4");
    assert.equal(allFirms,carrying+other);
    assert.equal(firmPct,share(carrying,allFirms));
    assert.equal(assetPct,share(carryingAssets,assets));
    assert.equal(gap,Number((carryingAssets+otherAssets-assets).toFixed(1))||0);
    if(gap) gaps.push([period,gap]);
    const [quarter,one,oneShare,five,fiveShare]=top.rows[i];
    assert.equal(quarter,period);
    assert.ok(one<five && five<allFirms && oneShare<fiveShare && fiveShare<=100);
  }
  assert.deepEqual(gaps,[["2018 Q4",-0.1],["2020 Q4",-0.1],["2023 Q4",0.1]]);
  assert.equal(clearing.rows[7][1],3895);
  assert.equal(clearing.rows[8][1],3794);
  assert.match(clearing.coverage,/excludes missing IDs/);
  assert.match(top.review,/overlap/);
  assert.ok(clearing.url.endsWith("#page=6") && top.url.endsWith("#page=7"));
});

test("separate Q4 registration and January order samples avoid an inferred total or prior comparison",()=>{
  const registered=sample("registered"),orders=sample("orders");
  assert.equal(registered.period,"2025 Q4");
  assert.deepEqual(Array.from(registered.rows[0]),["Registered broker-dealers",3277]);
  assert.equal(chart(registered,"").values.length,0);
  assert.equal(orders.period,"2026-01");
  assert.deepEqual(Array.from(orders.rows,r=>Array.from(r)),
    [["Individual customer",806],["Institutional customer",595]]);
  assert.match(orders.review,/approximate.*overlap/);
  assert.equal(orders.headers.length,2);
  assert.equal(orders.url.split("#page=")[1],"155");
  assert.equal(orders.definitionURL.split("#page=")[1],"156");
  assert.equal(registered.url.split("#page=")[1],"154");
});

test("every chart and CSV preserve the original cells, scope and dates including the independent totals",()=>{
  let series=0,rows=0,cells=0;
  for(const v of all) for(const metric of metrics(v)) {
    const [headers,...saved]=csv(v.id,report,report,metric);
    assert.equal(headers.length,new Set(headers).size);
    assert.equal(saved.length,v.rows.length);
    const plot=chart(v,metric),key=v.headers.indexOf(metric);
    const expectedRows=v.id.startsWith("size-")?7:v.id==="registered"?0:v.rows.length;
    assert.equal(plot.values.length,expectedRows);
    if(metric) {
      const expected=v.rows.slice(0,expectedRows).map(row=>row[key]);
      assert.deepEqual([...plot.values],[...expected]);
      assert.equal(plot.max,metric.endsWith("%")?100:Math.max(...expected));
      assert.ok(plot.values.every(n=>n>=0 && n<=plot.max));
      series++;
    } else assert.equal(plot.max,null);
    for(const [i,row] of saved.entries()) {
      assert.equal(row.length,headers.length);
      assert.deepEqual([...row],[report,report,v.topic,v.title,v.period,...v.rows[i],metric,
        i<expectedRows?v.rows[i][key]:null,plot.max,v.id==="size-2018-12-A" && i===7?359:null,v.source,v.issued,v.published,v.reference,v.url,v.publication,
        v.definitionURL??"",v.definition,v.coverage,v.method,v.review]);
      assert.match(v.url,/^https:\/\/www\.sec\.gov\/files\/.*\.pdf#page=\d+$/);
      assert.match(v.publication,/^https:\/\/www\.(sec|govinfo)\.gov\//);
      assert.ok(row.every(x=>typeof x==="string"?!/^[=+@-]/.test(x):x===null || Number.isFinite(x)));
      rows++;
      cells+=row.length;
    }
  }
  assert.deepEqual([series,rows,cells],[33,343,9326]);
});
