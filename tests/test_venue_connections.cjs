"use strict";
const assert=require("node:assert/strict"), fs=require("node:fs"), test=require("node:test"), vm=require("node:vm");
const js=fs.readFileSync("research/desk.js","utf8");
const [read,csv]=vm.runInNewContext(js.slice(js.indexOf("function secMarketStudies("),
  js.indexOf("function mountVenueConnections("))+";[venueConnections,venueConnectionCSV]");
const end="2026-12-25", all=day=>read(day,end);
test("a common clock only admits published samples",()=>{
  for(const [date,id] of [["2014-03-20","venues"],["2020-09-16","quotes"],["2026-06-17","orders"],
    ["2026-06-17","registered"],["2026-09-10","overnight"],["2026-10-31","events"]]) {
    const prior=new Date(Date.parse(date)-86400000).toISOString().slice(0,10);
    assert.ok(!all(prior).some(x=>x.id===id));
    assert.ok(all(date).some(x=>x.id===id));
  }
  for(const d of ["2026-12-26","2026-02-29","",null]) assert.throws(()=>all(d));
  assert.throws(()=>csv("2000-01-01",end,"All evidence"));
  assert.throws(()=>csv(end,end,"Private"));
});
test("firm estimates remain separate by population and never sum to a firm count",()=>{
  const rows=all(end).filter(x=>x.id==="orders"||x.id==="registered");
  assert.deepEqual(Array.from(rows,x=>x.value).sort((a,b)=>a-b),[595,806,3277]);
  assert.equal(rows.filter(x=>x.period==="2026-01" && x.unit==="Firms").length,2);
  assert.ok(rows.every(x=>x.publication.includes("2026-12163.pdf") && x.url.includes("34-105655")));
  assert.ok(rows.filter(x=>x.id==="orders").every(x=>x.note.includes("overlap")));
});
test("venue components and printed totals are not forced to balance",()=>{
  const rows=all(end).filter(x=>x.id==="venues");
  assert.equal(rows.filter(x=>x.method==="Printed").length,6);
  const gaps=rows.filter(x=>x.method==="Calculated");
  assert.deepEqual(Array.from(gaps,x=>[x.unit,x.value]),[["Billion shares",0],["USD billion",0.01]]);
  assert.ok(gaps.every(x=>x.note.includes("rounding") && x.reference.includes("Table 1")));
  assert.equal(all(end).filter(x=>x.id==="overnight").length,2);
  assert.ok(all(end).filter(x=>x.id==="timing").every(x=>x.unit.includes("ATS")));
});
test("OTC events use the day after filing and retain evidence even with same symbol",()=>{
  for(const [day,n] of [["2026-10-30",0],["2026-10-31",1],["2026-11-17",1],["2026-11-18",2],["2026-12-18",2],["2026-12-19",3]]) {
    const rows=all(day).filter(x=>x.id==="events");
    assert.equal(rows.length,n);
    for(const x of rows){
      assert.equal(Date.parse(x.available)-Date.parse(x.issued),86400000);
      assert.ok(x.url.startsWith("https://www.sec.gov/Archives/edgar/data/1720893/") && x.publication.startsWith("https://www.sec.gov/"));
      assert.equal(x.value,null);
    }
  }
});
test("each visible cut has an evidence-linked flat export",()=>{
  const data=all(end);
  for(const filter of ["All evidence",...new Set(data.map(x=>x.group))]){
    const selection=data.filter(x=>filter==="All evidence" || x.group===filter);
    const [head,...rows]=csv(end,end,filter);
    assert.equal(new Set(head).size,head.length);
    assert.equal(rows.length,selection.length);
    rows.forEach((row,i)=>{
      const x=selection[i];
      assert.equal(row.length,head.length);
      assert.equal(row[head.indexOf("Value")],x.value);
      assert.equal(row[head.indexOf("Unit")],x.unit);
      assert.equal(row[head.indexOf("Original")],x.url);
      assert.equal(row[head.indexOf("Evidence through")],end);
      assert.ok(x.issued<=x.available && x.available<=end && x.note && x.reference);
    });
  }
});
test("the projected rows retain their own qualifications and identity",()=>{
  const rows=all(end);
  for(const x of rows) {
    if(x.group==="Broker populations") {
      assert.ok(x.reference.includes("proposal 34-105655"));
      assert.equal(x.method,"SEC estimate");
      if(x.id==="orders")assert.match(x.note,/notes 566 and 567/);
    }
    if(x.id==="events")assert.match(x.note,/BTAIQ.*CIK 0001720893/);
    if(x.id==="venues")assert.doesNotMatch(x.note,/last column/);
  }
  assert.deepEqual(Array.from(rows.filter(x=>x.method==="Lower bound"),x=>x.value),[93,8]);
});
