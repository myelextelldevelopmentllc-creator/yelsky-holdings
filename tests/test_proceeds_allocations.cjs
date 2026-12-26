"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync("research/terminal.js","utf8");
const {records,read,download}=vm.runInNewContext(source.slice(source.indexOf("function filedRecords("),
  source.indexOf("function mountProceedsAllocation("))+
  ";({records:proceedsAllocationRecords,read:proceedsAllocationView,download:proceedsAllocationCSV})");
const report="2026-12-25",dates=["2023-01-27","2024-01-22","2024-12-30"];
const accepted=["2023-01-27 16:22:33","2024-01-19 19:07:54","2024-12-27 21:52:01"];
const ids=["0001062993-23-001487","0001062993-24-001096","0001062993-24-021234"];
const view=(key,day=report,before=report)=>read(records(),before,day,key);
function exportRows(key,day=report,before=report,data=records()) {
  const [header,...rows]=download(data,before,day,key);
  assert.equal(header.length,new Set(header).size);
  return rows.map(cells=>{
    assert.equal(cells.length,header.length);
    for(const c of cells) if(typeof c==="string") assert.doesNotMatch(c,/^\s*[+@=-]|[\x00-\x1f]/);
    return Object.fromEntries(header.map((name,i)=>[name,cells[i]]));
  });
}

test("filed day is inclusive within the exclusive report window, never replaced by acceptance",()=>{
  for(const day of ["2023-01-26",dates[0],"2024-01-19","2024-01-21",dates[1],"2024-12-27","2024-12-29",dates[2],report]) {
    for(const cutoff of [day,report]) for(const key of ["public","prior","july"]) {
      const indices=[0,1,2].filter(i=>(i!==0 || key!=="july") && dates[i]<=day && dates[i]<cutoff);
      const v=view(key,day,cutoff);
      if(!indices.length) {
        assert.ok(!v.rows && !v.options.some(([k])=>k===key));
        assert.throws(()=>exportRows(key,day,cutoff));
        continue;
      }
      assert.deepEqual(Array.from(v.sources,s=>s.accession),indices.map(i=>ids[i]));
      const expected=indices.map(i=>"https://www.sec.gov/Archives/edgar/data/1889823/"+ids[i].replaceAll("-","")+"/");
      for(const r of exportRows(key,day,cutoff,records().reverse())) {
        assert.equal(r["Report before"],cutoff);
        assert.equal(r["Filed through"],day);
        assert.equal(r.CIK,"0001889823");
        assert.equal(r.Issuer,"KWESST Micro Systems Inc.");
        assert.equal(r.Filed,indices.map(i=>dates[i]).join(" | "));
        assert.equal(r["Accepted ET"],indices.map(i=>accepted[i]).join(" | "));
        assert.equal(r.Accessions,indices.map(i=>ids[i]).join(" | "));
        assert.equal(r["SEC documents"],expected.map(s=>s+"form20f.htm").join(" | "));
        assert.equal(r["SEC indexes"],expected.map((s,n)=>s+ids[indices[n]]+"-index.htm").join(" | "));
      }
    }
  }
});

test("FY2022 combined plan stays separate from disclosed CAD amounts and from the FX check",()=>{
  const early=exportRows("public","2024-01-21");
  assert.equal(early.length,10);
  assert.deepEqual(early.map(r=>r["Plan USD"]),
    [1460000,220000,51000,529000,2469000,1355000,296000,2286226,2297213,10963439]);
  for(const r of early) {
    assert.equal(r.Closed,"2022-12-09");
    assert.equal(r["Reference date"],"2022-12-16");
    assert.equal(r["CAD per USD"],1.37);
    assert.equal(r["FX check CAD"],Math.round(r["Plan USD"]*1.37));
    for(const key of ["Use through","Plan CAD","Used CAD","Plan less used CAD","Net CAD"]) assert.ok(r[key]==null);
  }
  assert.doesNotMatch(JSON.stringify(early),/2023-09-30|0001062993-24-|1287581|1,287,581/);
});

test("one 2023 cumulative table survives the FY2024 repeat with exact totals and direction",()=>{
  for(const day of dates.slice(1)) {
    const rows=exportRows("public",day);
    assert.equal(rows.length,10);
    assert.ok(rows.every(r=>r["Use through"]==="2023-09-30" && r["Plan CAD"]===r["FX check CAD"]));
    assert.deepEqual(rows.map(r=>r["Plan CAD"]),[2000200,301400,69870,724730,3382530,1856350,405520,3132130,3147182,15019911]);
    assert.deepEqual(rows.map(r=>r["Used CAD"]),[2027517,338976,70000,683450,4128985,2447930,1287581,3132130,903342,15019911]);
    assert.equal(rows[6]["Plan less used CAD"],-882061);
    assert.equal(rows[8]["Plan less used CAD"],2243840);
    const sum=key=>rows.filter(r=>r.Role==="Allocation").reduce((s,r)=>s+r[key],0);
    assert.equal(sum("Plan USD")*137,1501991143);
    assert.equal(sum("Plan CAD"),15019912);
    assert.equal(sum("Used CAD"),15019911);
    assert.equal(sum("Plan less used CAD"),1);
    assert.equal(rows.at(-1)["Plan less used CAD"],0);
    assert.match(rows[0]["Reconciliation notes"],/CAD 1 difference/);
  }
});

test("estimated 2021 financing uses keep the prior transfer and printed dashes separate",()=>{
  for(const day of dates) {
    const rows=exportRows("prior",day);
    assert.equal(rows.length,14);
    assert.ok(rows.every(r=>r["Use from"]==="2021-04-29" && r["Use through"]==="2022-09-30" &&
      r.Closed==null && r["Net CAD"]==null && r["Gross USD"]==null));
    assert.deepEqual(rows.map(r=>r["Plan CAD"]),[400000,200000,500000,200000,500000,500000,191600,310527,
      150000,2516366,235345,2300000,2952127,5703838]);
    assert.deepEqual(rows.map(r=>r["Used CAD"]),[314087,305788,793852,15840,304162,761943,191600,310527,
      150000,2320694,235345,2495672,3147799,5703838]);
    assert.deepEqual(rows.map(r=>r["Filed unspent CAD"]),[85913,-105788,-293852,184160,195838,-261943,
      null,null,null,195672,null,-195672,-195672,day===dates[2]?0:null]);
    for(const r of rows) assert.equal(r["Plan less used CAD"],r["Plan CAD"]-r["Used CAD"]);
    assert.equal(rows[9]["Plan less used CAD"]+rows[11]["Plan less used CAD"],0);
    assert.match(rows[0]["Measurement basis"],/unaudited/);
  }
});

test("July private FIFO applies only to this placement and never adds cumulative snapshots",()=>{
  const first=exportRows("july","2024-12-29"),last=exportRows("july");
  assert.equal(first.length,1);
  assert.equal(last.length,1);
  for(const r of [...first,...last]) {
    assert.equal(r.Closed,"2023-07-21");
    assert.equal(r["Gross USD"],5588397);
    assert.equal(r["Net CAD"],6300000);
    assert.ok(r["Plan CAD"]==null && r["Plan USD"]==null && r["CAD per USD"]==null);
    assert.match(r["Measurement basis"],/0.1 million/);
  }
  assert.equal(first[0]["Used CAD"],900000);
  assert.equal(first[0]["Net less used CAD"],5400000);
  assert.equal(first[0]["Additional use CAD"],null);
  assert.equal(last[0]["Used CAD"],6300000);
  assert.equal(last[0]["Net less used CAD"],0);
  assert.equal(last[0]["Additional use CAD"],5400000);
  assert.equal(last[0]["Previous cumulative CAD"],900000);
  assert.equal(last[0]["Previous use through"],"2023-09-30");
  assert.equal(last[0]["Use through"],"2024-09-30");
});

test("incomplete or changed receipts and invalid filters cannot be shown or downloaded",()=>{
  for(const key of ["","constructor",["public"],null,0,undefined]) assert.throws(()=>exportRows(key));
  for(const bad of ["",null,"2024-02-30","2024-12-31Z",[],"2026-12-26"]) assert.throws(()=>exportRows("prior",bad));
  for(const mutation of [
    r=>r.push(r[0]),r=>r.splice(1,1),r=>r[1].publicCAD[3][1]++,r=>r[0].priorCAD[1][0]=" =1",
    r=>r[0].publicUSD.reverse(),r=>r[1].publicEnd="2024-09-30",r=>r[1].filed="2024-01-19",
    r=>r[2].accepted="2024-12-30 00:00:00",r=>r[2].julyNetCAD=7000000,r=>r[1].priorTotal[2]=0,
    r=>r[2].cadCentsPerUSD=138,r=>r[1].document="other.htm",r=>r[0].cik="0000320193",
    r=>r[1].julyUsedCAD=null,r=>r[1].fxDay="2022-12-09",r=>r[0].priorCAD[8][2]="150000"
  ]) {
    const data=records();mutation(data);
    for(const key of ["public","prior","july"]) {
      assert.throws(()=>read(data,report,report,key));
      assert.throws(()=>download(data,report,report,key));
    }
  }
  const data=records();
  data[2].priorTotal[2]=999;
  assert.equal(exportRows("prior",dates[1],report,data).at(-1)["Filed unspent CAD"],null);
  const seen=read(data,report,dates[1],"public");
  seen.rows[0].used=0;seen.sources[0].index="wrong";
  assert.equal(exportRows("public",dates[1],report,data)[0]["Used CAD"],2027517);
});
