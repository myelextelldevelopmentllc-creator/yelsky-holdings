"use strict";
const assert=require("node:assert/strict"), fs=require("node:fs"), test=require("node:test"), vm=require("node:vm");
const src=fs.readFileSync("research/desk.js","utf8");
const [read,csv]=vm.runInNewContext(src.slice(src.indexOf("function bondActivityViews("),
  src.indexOf("function mountBondActivity("))+";[bondActivityViews,bondActivityCSV]");
const report="2026-12-25", all=read(report,report);
const table=id=>all.find(v=>v.id===id);
const rows=id=>JSON.parse(JSON.stringify(table(id).rows));
const tenth=v=>Math.round(10*v);

test("document, observation and publication days remain distinct, including the later agency order",()=>{
  assert.equal(read("2018-08-22",report).length,0);
  assert.equal(read("2018-08-23",report).length,2);
  assert.equal(read("2026-09-23",report).length,2);
  assert.doesNotMatch(JSON.stringify(read("2026-09-23",report)),/DERA|144A|2609\.pdf/);
  assert.equal(read("2026-09-24","2026-09-24").length,60);
  assert.throws(()=>csv("annual-B.2","2026-09-23",report));
  assert.throws(()=>csv("crt","2018-08-17",report));
  const early=csv("single","2018-10-11",report);
  assert.doesNotMatch(JSON.stringify(early),/84374|2018-10-12|approved/);
  assert.match(JSON.stringify(csv("single","2018-10-12",report)),/34-84374\.pdf/);
  for(const invalid of ["",null,undefined,[],"2026-09-31","2026-2-03","2026-02-29","0000-01-01",report+"T00:00:00Z"]) {
    assert.throws(()=>read(invalid,report));
    assert.throws(()=>read("2018-08-23",invalid));
  }
  for(const invalid of ["sizes-B.1-2025","annual-D.1","__proto__",[],null]) assert.throws(()=>csv(invalid,report,report));
  assert.throws(()=>read("2026-09-24","2026-09-23"));
  assert.throws(()=>csv("crt","2026-12-26",report));
});

test("all published combinations have a unique route and complete dated export",()=>{
  assert.equal(new Set(all.map(v=>[v.product,v.grade,v.title,v.year].join("|"))).size,60);
  assert.equal(new Set(all.map(v=>v.id)).size,60);
  assert.equal(all.flatMap(v=>v.rows).length,337);
  for(const v of all) {
    const [cols,...values]=csv(v.id,report,report);
    assert.equal(new Set(cols).size,cols.length);
    assert.equal(values.length,v.rows.length);
    assert.ok(v.issued<v.available && v.available<=report);
    assert.match(v.url,/^https:\/\/www\.sec\.gov\/files\/.*\.pdf#page=\d+$/);
    assert.match(v.publication,/^https:\/\/www\.(?:sec|govinfo)\.gov\//);
    for(const [i,line] of values.entries()) {
      assert.equal(line.length,cols.length);
      assert.deepEqual([...line],[report,report,v.product,v.grade,v.title,v.period,...v.rows[i],
        v.source,v.issued,v.available,v.reference,v.url,v.publication,v.scope,v.method,v.orderNote??"",v.order??""]);
      assert.ok(line.every(x=>typeof x==="string"? !/^[=+@-]/.test(x) : x===null || Number.isFinite(x)));
    }
  }
});

test("annual CUSIP counts stay panel-specific, size intervals and rounded cap percentages tie to Table 4",()=>{
  for(const [panel,page,issues,total,change,par,trade] of [
    ["A.1",35,63846,6970,8978],["A.2",36,7693,2760.4,402],
    ["B.1",37,24735,5455.8,3252,47.8,1.4],["B.2",38,4003,910.2,159,54.8,8],
    ["C.1",39,41636,1514.2,6089,82,9.9],["C.2",40,4284,1850.3,379,84.5,31.7]
  ]) {
    const annual=rows("annual-"+panel);
    assert.equal(annual.length,7);
    assert.deepEqual(annual[0].slice(0,4),[2024,issues,change,total]);
    assert.deepEqual([annual[0][5],annual[0][6]],[par,trade]);
    assert.equal(annual[6][2],null);
    assert.equal(annual[6][4],null);
    assert.equal(table("annual-"+panel).url.split("#page=")[1],String(page));
    for(const [i,row] of annual.entries()) {
      const [yr,n,delta,amount,parChange]=row;
      assert.equal(yr,2024-i);
      if(i<6) {
        assert.equal(delta,n-annual[i+1][1]);
        assert.equal(tenth(parChange),tenth(amount)-tenth(annual[i+1][3]));
      }
      const bins=rows("sizes-"+panel+"-"+yr);
      assert.equal(bins.length,6);
      assert.ok(bins.every(([,c,d,p])=>c>0 && c<=d && d===n && tenth(p)===Math.round(c*1000/n)));
      assert.ok(bins.reduce((s,b)=>s+b[1],0)>n);
      assert.equal(bins[1][6],"At or below cap");
      assert.equal(bins[3][6],"Above cap");
      assert.equal(bins[2][6],{"A":"Depends on grade","B":"At or below cap","C":"Above cap"}[panel[0]]);
      for(const k of [4,5]) {
        assert.ok(Math.abs(1000-bins.reduce((s,b)=>s+tenth(b[k]),0))<=3);
        if(panel[0]==="A") assert.equal(row.length,5);
        else assert.equal(tenth(row[k+1]),bins.filter(b=>b[6]==="Above cap").reduce((s,b)=>s+tenth(b[k]),0));
      }
    }
  }
  assert.deepEqual(rows("annual-B.1")[3],[2021,18967,-615,3517.9,-372.5,47.6,2.2]);
  assert.equal(rows("annual-B.1")[5][5],49.9);
  assert.equal(rows("annual-B.2")[1][5],51.6);
  assert.equal(rows("annual-C.2")[6][5],87.2);
  assert.deepEqual(["A.1","B.1","C.1"].map(p=>rows("annual-"+p)[6][3]),[4830.5,3345.8,1485.7]);
  assert.match(table("annual-A.1").method,/exceed the combined par total/);
});

test("customer side totals reconcile to Appendix n. 50 and are independent of annual size buckets",()=>{
  for(const [panel,tradeCounts,total] of [
    ["A.1",[20904650,39602829,27051289],87558768],
    ["A.2",[1486233,3729104,3946685],9162022]
  ]) {
    const records=rows("sides-"+panel);
    assert.deepEqual(records.map(r=>r[0]),["Interdealer","Customer buy","Customer sell"]);
    assert.deepEqual(records.map(r=>r[2]),tradeCounts);
    assert.ok(records.every(r=>r[3]===total));
    assert.equal(records.reduce((s,r)=>s+r[2],0),total);
    for(const [i,r] of records.entries()) {
      const byGrade=["B","C"].map(g=>rows("sides-"+g+panel.slice(1))[i]);
      assert.equal(r[2],byGrade[0][2]+byGrade[1][2]);
      assert.ok(Math.abs(tenth(r[1])-tenth(byGrade[0][1])-tenth(byGrade[1][1]))<=1);
      assert.equal(tenth(r[4]),Math.round(r[2]/total*1000));
    }
  }
});

test("issue averages and medians describe CUSIPs through 2023 including unmatched sizes",()=>{
  assert.deepEqual(rows("issues-B.1")[0],["All sizes",36939,22.1,6.9,3,0.1]);
  assert.deepEqual(rows("issues-C.2")[4],["$1bn or more",972,86.2,89.7,51.9,52.1]);
  for(const panel of ["B.1","B.2","C.1","C.2"]) {
    const view=table("issues-"+panel);
    assert.equal(view.period,"2018–2023");
    assert.equal(view.rows.length,5);
    assert.ok(view.rows[0][1]>view.rows.slice(1).reduce((s,r)=>s+r[1],0));
    assert.ok(view.rows.every(row=>row.slice(2).every(p=>p>=0 && p<=100)));
  }
  assert.equal(table("issues-A.1"),undefined);
});

test("agency CRT class counts, two-sided reports and single trades have distinct denominators",()=>{
  const agency=rows("crt"),one=rows("single");
  assert.deepEqual(agency.map(r=>r.slice(1,4)),[[35,770,1988],[9,350,1950],[172,2877,10423]]);
  assert.deepEqual(agency.map(r=>r.slice(4,7)),[[8880.1,5,464],[8800.9,1,1728],[47077.7,5,1988]]);
  assert.deepEqual(agency.map(r=>r[8]),[null,98.4,null]);
  assert.match(table("crt").method,/withheld/);
  for(const r of agency) assert.equal(Math.round(1000*r[6]/r[3]),tenth(r[7]));
  assert.deepEqual(one.map(r=>r.slice(1)),[[11341,5,20.8],[1712,1,88.3]]);
  assert.ok(one[0][1]<agency[0][3]+agency[2][3]);
  assert.ok(one[1][1]<agency[1][3]);
});
