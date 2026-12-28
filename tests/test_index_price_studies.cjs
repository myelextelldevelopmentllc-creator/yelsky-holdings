"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs"), vm = require("node:vm");
const G = vm.runInNewContext(fs.readFileSync("research/graphite_plots.js","utf8")+";GraphitePlots", {URL});
const day = i => new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10);
const lines = Array.from({length:14},(_,i)=>[day(i),100,103,99,101].join(","));
lines.push([day(14),110,116,109,112].join(","));
const header = "date,open,high,low,close";
const text = [header,...lines].join("\n");
const meta = {name:"Test index",publisher:"Example (2024)",source:"https://example.org/data",date:day(15)};
const build = (input=text,fields={}) => G.enterIndex(input,{...meta,...fields},day(16));
test("index points cannot become USD prices or reported share volume",()=>{
  const input=build();
  assert.equal(input.unit,"index points");
  assert.equal(input.source,meta.source);
  assert.ok(input.points.every(p=>p.volume===null));
  assert.equal(G.resample(input.points,"week")[0].volume,null);
  assert.equal(G.resample(input.points,"month")[0].volume,null);
  const daily=G.datedIndicators(input.points,day(14));
  assert.ok(daily.every(d=>d.obv===null && d.mfi===null));
  assert.throws(()=>G.enterBars(text,day(16)));
  assert.throws(()=>build(lines.map(s=>s+",0").join("\n")));
  assert.equal(build(text.replaceAll(",","\t")).points.length,15);
});
test("reject bad OHLC, dates, attribution and unsafe source addresses",()=>{
  for(const bad of [text+"\n"+lines[0],"",text.replace("103","98"),text.replace(",99,",",0,"),
      text.replace("99","NaN"),text.replace(day(0),"2024-02-30"),text.replace("101","100\t1")])
    assert.throws(()=>build(bad),bad);
  for(const fields of [{name:" "},{publisher:""},{name:"=SUM(A1)"},{publisher:"a\u0000b"},
      {date:day(13)},{date:day(17)},{date:"2024-02-31"},{source:"https://abc:def@example.org"},
      {source:"javascript:alert(1)"},{source:"https://example.org/data?secret=yes"},
      {source:"https://example.org/#token"},{source:"http://example.org/"}])
    assert.throws(()=>build(text,fields),JSON.stringify(fields));
});
test("ATR cursor observes warm-up, overnight gaps, sparse dates and cutoff",()=>{
  const points=build().points;
  const r=G.dailyStudies(points,[],day(14));
  assert.equal(r.atrByDate.get(day(12)),null);
  assert.equal(r.atrByDate.get(day(13)),4);
  assert.equal(r.atrByDate.get(day(14)),(13*4+15)/14);
  assert.equal(G.dailyStudies(points,[],day(13)).atrByDate.has(day(14)),false);
  const sparse=points.map((p,i)=>({...p,date:day(i*3)}));
  assert.equal(G.dailyStudies(sparse,[],day(42)).atrByDate.get(day(42)),null);
  points.at(-1).date=day(22);
  assert.equal(G.dailyStudies(points,[],day(22)).atrByDate.get(day(22)),null);
});
