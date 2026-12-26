"use strict";
const assert=require("node:assert/strict"), fs=require("node:fs"), test=require("node:test"), vm=require("node:vm");
const code=fs.readFileSync("research/desk.js","utf8");
const [read,exportRows]=vm.runInNewContext(code.slice(code.indexOf("function secMarketStudies("),
  code.indexOf("function mountSECMarketStudies("))+";[secMarketStudies,secMarketCSV]");
const report="2026-12-25", tables=(through=report)=>read(through,report);
const table=(id,through)=>tables(through).find(s=>s.id===id);
const cells=(id,through)=>JSON.parse(JSON.stringify(table(id,through).rows.map(r=>r.cells)));
const prior=date=>new Date(Date.parse(date)-86400000).toISOString().slice(0,10);

test("eligibility follows the cited edition, with a report ceiling and a complete source on each export",()=>{
  const current=tables();
  assert.equal(current.length,12);
  assert.equal(new Set(current.map(s=>s.topic)).size,3);
  assert.equal(new Set(current.map(s=>s.id)).size,12);
  assert.equal(current.flatMap(s=>s.rows).length,42);
  for(const study of current) {
    const csv=exportRows(study.id,report,report);
    assert.equal(csv.length,study.rows.length+1);
    for(const [i,r] of study.rows.entries()) {
      assert.equal(study.headers.length,r.cells.length);
      assert.equal(csv[0].length,csv[i+1].length);
      assert.deepEqual([...csv[i+1]],[report,study.topic,study.title,study.period,...r.cells,
        r.issued,r.available,r.reference,r.url,r.proof??"",study.note]);
      assert.match(r.url,/^https:\/\/www\.sec\.gov\//);
      assert.ok(r.issued<=r.available && r.available<=report);
      assert.ok(table(study.id,r.available).rows.some(x=>x.url===r.url));
      assert.ok(!JSON.stringify(tables(prior(r.available))).includes(r.url));
      if(r.proof) assert.ok(!JSON.stringify(tables(prior(r.available))).includes(r.proof));
    }
  }
  for(const bad of [null,"",[],{},"2026-02-29","2026-12-25T00:00:00Z","2026-12-26","2026-11-31"]) {
    assert.throws(()=>read(bad,report));
    assert.throws(()=>exportRows("cover",bad,report));
  }
  assert.throws(()=>read(report,"bad"));
  assert.throws(()=>exportRows("__proto__",report,report));
  assert.throws(()=>exportRows("events","2026-10-30",report));
  assert.equal(tables("2007-02-11").length,0);
  assert.equal(tables("2007-02-12").length,3);
  const altered=table("overnight");
  altered.rows[0].cells[2]=1;
  assert.equal(table("overnight").rows[0].cells[2],144.6);
});

test("NMS session and timing use separate populations and August 2026 units",()=>{
  assert.equal(table("overnight","2026-09-09"),undefined);
  assert.deepEqual(cells("overnight","2026-09-10"),[
    ["Shares","Million shares",144.6,-27,359,0.9],["Value","USD billion",7.4,-32,249,0.8]]);
  assert.deepEqual(cells("timing"),[
    ["8 pm to 9 pm",21.2,19.3,"Reported"],["3 am to 4 am",10.6,10.5,"Approximate"]]);
  assert.deepEqual(cells("breadth").map(r=>r[2]),[4208,8335,1814,82,34]);
  assert.match(table("breadth").note,/separately in each session/);
  assert.match(table("timing").note,/overnight ATS volume/);
  assert.match(table("overnight").note,/suppressed/);
});

test("the two SEC DERA studies keep volume units, methods and internal disagreements separate",()=>{
  assert.equal(table("orders","2013-10-31"),undefined);
  assert.equal(table("orders","2013-11-01").rows[0].issued,"2013-10");
  assert.deepEqual(cells("orders").map(r=>r.slice(1,5)),[
    [2890,32,88.7,88.7],[1495,18,48.16,49.02],[2296,28,75.01,76.27]]);
  assert.match(cells("orders")[1][5],/47\.07%/);
  assert.match(cells("orders")[2][5],/76\.72%/);
  assert.equal(table("venues","2014-03-19"),undefined);
  const [total,ats,non]=cells("venues","2014-03-20");
  assert.deepEqual(total,["All off-exchange",10.72,325.4,30.79,28.31,null]);
  assert.deepEqual(ats.slice(1,5),[4.19,130.06,12.04,11.31]);
  assert.deepEqual(non.slice(1,5),[6.53,195.33,18.75,16.99]);
  assert.ok(Math.abs(ats[5]-41900/1072)<1e-12);
  assert.ok(Math.abs(non[5]-65300/1072)<1e-12);
  assert.ok(Math.abs(ats[5]+non[5]-100)<1e-12);
  assert.deepEqual(cells("participants"),[[3,35,32.34,894,355],[5,45.41,44.84,1154,365],
    [10,66.58,65.35,1186,337],[20,84.81,84.95,1320,360]]);
  assert.match(table("participants").note,/255 broker-dealers/);
});

test("quoted OTC stocks are separate from listed off-exchange stocks and issuer notices are never backdated",()=>{
  assert.equal(table("quotes","2020-09-15"),undefined);
  assert.deepEqual(cells("quotes","2020-09-16").map(r=>r[1]),[93,90,44,2,8]);
  assert.match(table("quotes").note,/9,998/);
  assert.match(cells("quotes")[4][2],/60 calendar days/);
  assert.doesNotMatch(JSON.stringify(tables("2026-10-30")),/BTAIQ|1720893|Liquidation/);
  const events=table("events").rows;
  for(const [i,[event,filed,available,accession]] of [
    ["2026-12-17","2026-12-18","2026-12-19","0001104659-26-139112"],
    ["2026-11-13","2026-11-17","2026-11-18","0001104659-26-129119"],
    ["2026-09-08","2026-10-30","2026-10-31","0001104659-26-120737"]].entries()) {
    const r=events[i];
    assert.deepEqual([r.cells[0],r.issued,r.available],[event,filed,available]);
    assert.ok(r.reference.includes(accession));
    assert.ok(r.url.includes("/1720893/"+accession.replaceAll("-","")+"/"));
    assert.ok(r.proof.endsWith(accession+(i===0?".txt":"-index.htm")));
    assert.equal(cells("events",available).length,3-i);
    assert.doesNotMatch(JSON.stringify(tables(filed)),new RegExp(accession));
  }
  assert.doesNotMatch(JSON.stringify(exportRows("events","2026-11-17",report)),/Liquidation|cancelled/);
  assert.doesNotMatch(JSON.stringify(exportRows("events","2026-12-18",report)),/cancelled|139112/);
  assert.match(events[0].cells[2],/cancelled.*exception/);
  assert.match(events[2].cells[2],/suspended.*Form 25/);
});

test("Regulation SHO table data use matching cohorts, original changes and a separate short-sale flow analysis",()=>{
  assert.deepEqual(cells("cover").map(r=>r.slice(1,4)),[
    [6.14,6.87,0.73],[6.28,7.03,0.75],[6.64,7.91,1.27],[6.49,8.07,1.58]]);
  assert.deepEqual(cells("interest").map(r=>r.slice(1,4)),[
    [3.62,4.01,0.39],[3.75,4.25,0.49],[5.23,5.94,0.71],[5,5.6,0.6]]);
  assert.deepEqual(cells("volume").map(r=>r.slice(1,4)),[
    [24.41,26.32,1.91],[24.27,24.16,-0.11],[36.08,37.76,1.68],[35.55,35.75,0.2]]);
  for(const id of ["cover","interest","volume"]) {
    for(const [name,pre,post,published,derived,note] of cells(id)) {
      assert.equal(derived,Number((post-pre).toFixed(2)));
      assert.equal(note,published===derived?"Matches":"Review rounding");
      assert.ok(name.includes("pilot") || name.includes("control"));
    }
  }
  assert.deepEqual(cells("interest")[1].slice(-3),[0.49,0.5,"Review rounding"]);
  assert.match(table("cover").note,/same month/);
  assert.equal(table("flow","2026-12-16"),undefined);
  assert.deepEqual(cells("flow","2026-12-17"),[["Shares",51],["Trades",37.6],["Dollar volume",4.8]]);
  assert.match(table("flow").note,/None measures outstanding short interest/);
});
