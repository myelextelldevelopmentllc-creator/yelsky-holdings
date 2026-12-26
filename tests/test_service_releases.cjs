const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const src=fs.readFileSync("research/global_economy.js","utf8");
const {verify,available,study,csv}=vm.runInNewContext(
  src.slice(0,src.indexOf(";(() =>"))+
  ";({verify:reviewedServiceReleases,available:availableServiceReleases,study:serviceTradeStudy,csv:serviceTradeCSV})",
  {structuredClone,TextEncoder,crypto:require("node:crypto").webcrypto});
const book=JSON.parse(fs.readFileSync("research/service_releases.json","utf8"));
const asOf="2026-12-25",through="2026-12-24T23:59";
const recent={asOf,through,published:"2026-12-08T08:30-05:00",kind:"partner",period:"2026 Q3",
  series:"Ireland",product:"Total services",view:"current"};
const annual={...recent,published:"2019-10-15",kind:"detail",period:"2018"};
const national={...recent,kind:"category",product:"All countries",series:"Total services",period:"2026-10"};
const get=(base,more={})=>study(book,{...base,...more});
const row=(base,more)=>get(base,more).rows[0];

test("verify the complete dated prefix, every cell and its provenance",async()=>{
  assert.deepEqual(await verify(book,asOf),book);
  for(const [i,edition] of book.entries()) {
    const end=edition.published.slice(0,10);
    assert.equal((await verify(book.slice(0,i),end)).length,i);
    await assert.rejects(verify(book.slice(0,i+1),end));
    const before=i?end+"T08:29":end+"T23:59";
    const eligible=i?end+"T08:30":"2019-10-16T00:00";
    assert.equal(available(book,asOf,before).length,i);
    assert.equal(available(book,asOf,eligible).length,i+1);
  }
  for(const edit of [
    b=>b.pop(),b=>b.reverse(),b=>b[5]=b[2],
    b=>b[0].source="https://example.invalid/",
    b=>b[0].tables[0].rows[1].name="Ireland",
    b=>b[0].tables[0].rows[6].imports[0]=0,
    b=>b[10].tables[0].pages.reverse(),b=>b[10].tables[0].periods.reverse(),
    b=>b[10].tables[1].rows[9].exports[5]++,b=>b[1].published="2026-03-12T07:30-04:00"
  ]) {
    const changed=structuredClone(book);edit(changed);
    await assert.rejects(verify(changed,asOf));
  }
  await assert.rejects(verify(null,asOf));
  await assert.rejects(verify(book,"2026-02-29"));
});

test("a day-only release first appears at midnight in the following day's report",async()=>{
  const first=await verify(book.slice(0,1),"2019-10-16");
  for(const [cutoff,known,expected] of [
    ["2019-10-15","2019-10-15T00:00",0],
    ["2019-10-16","2019-10-15T23:59",0],
    ["2019-10-16","2019-10-16T00:00",1],
    ["2026-03-12","2026-03-12T00:00",1],
    ["2026-03-13","2026-03-12T08:29",1],
    ["2026-03-13","2026-03-12T08:30",2],
    [asOf,asOf+"T00:00",11]
  ]) assert.equal(available(book,cutoff,known).length,expected);
  const rows=study(first,{...annual,asOf:"2019-10-16",through:"2019-10-16T00:00"}).rows;
  assert.equal(rows[0].exports,48483);
  assert.throws(()=>available(first,"2019-10-16","2019-10-16T00:01"));
  for(const minute of ["00","30","59"])
    assert.throws(()=>available(book,asOf,"2026-03-08T02:"+minute),/daylight saving/);
  for(const t of ["2026-03-07T02:30","2026-03-08T01:59","2026-03-08T03:00","2026-03-09T02:00"])
    assert.equal(available(book,asOf,t).length,1);
});

test("invalid cutoffs and mismatched tables never fall back to other series",()=>{
  for(const value of ["","2026-12-25T00:01","2026-12-08T25:00","2026-02-29T08:30",
    "2026-12-08T08:30Z","2026-12-08T08:29","2026-12-08T8:30",null])
    assert.throws(()=>get(recent,{through:value}));
  for(const extra of [{asOf:"2026-12-08"},{product:"Insurance services"},{series:"Other"},
    {period:"2026-10"},{view:"all"},{kind:"detail"},{published:"2026-12-08"},{kind:"category"},
    {series:"",view:"history"},{kind:"__proto__"}]) assert.throws(()=>get(recent,extra));
  assert.throws(()=>get(annual,{through:"2019-10-15T23:59"}));
  assert.throws(()=>get(annual,{product:"Construction"}));
  assert.throws(()=>get(national,{series:"Ireland"}));
});

test("Exhibit 20b keeps printed balances, rounding and overlapping areas separate",()=>{
  const q=row(recent);
  assert.deepEqual([q.exports,q.imports,q.balance,q.net,q.rounding],[31036,8337,22698,22699,-1]);
  assert.deepEqual([q.change,q.last.period,q.last.balance,q.revision],[342,"2026 Q2",22356,null]);
  assert.equal(q.exportsSource,"https://www.bea.gov/sites/default/files/2026-12/trad1026.pdf#page=42");
  const revised=row(recent,{period:"2026 Q2"});
  assert.equal(revised.flagged,true);
  assert.deepEqual([revised.earlier.balance,revised.revision],[21748,608]);
  const all=get(recent,{series:""}).rows;
  assert.equal(all.length,27);
  assert.equal(all.filter(r=>r.role==="Named partner").length,23);
  assert.equal(all.filter(r=>r.role==="Area").length,3);
  const missing=all.find(r=>r.name==="CAFTA-DR");
  assert.deepEqual([missing.exports,missing.imports,missing.balance,missing.net,missing.change],
    ["n.a.","n.a.","n.a.",null,null]);
  const vintages=get(recent,{period:"2025",view:"revisions"}).rows;
  assert.deepEqual(Array.from(vintages,r=>r.balance),[68110,66293,66293,66293]);
  assert.equal(vintages[1].revision,-1817);
  assert.equal(vintages[1].flagged,false);
  assert.equal(get(recent,{period:"2025",view:"history"}).rows.length,3);
  const first=get(recent,{period:"2025",view:"revisions",published:book[1].published});
  assert.equal(first.rows.length,1);
  assert.doesNotMatch(JSON.stringify(csv(first)),/trad0426|66293/);
});

test("service classes use matching periods in a single national release",()=>{
  const oct=row(national),sep=row(national,{period:"2026-09"});
  assert.deepEqual([oct.exports,oct.imports,oct.balance,oct.rounding],[112036,82050,29986,null]);
  assert.deepEqual([sep.exports,sep.imports,sep.earlier.exports,sep.earlier.imports],[111457,80290,110543,79678]);
  assert.deepEqual([oct.change,sep.revision],[ -1181,302 ]);
  assert.ok(oct.exportsSource.endsWith("#page=17") && oct.importsSource.endsWith("#page=18"));
  assert.equal(get(national,{view:"history"}).rows.length,34);
  const ytd=row(national,{period:"2026 YTD 10"});
  assert.deepEqual([ytd.last.period,ytd.last.exports,ytd.balance,ytd.earlier],["2025 YTD 10",1028869,306514,null]);
  assert.equal(row(national,{period:"2025"}).last.period,"2024");
  assert.equal(row(national,{series:"Travel (all purposes)"}).exports,16718);
});

test("Table 2.2 retains signed bilateral differences and distinct suppressed, small and zero cells",()=>{
  const ip=row(annual,{product:"Charges for the use of intellectual property n.i.e."});
  assert.deepEqual([ip.exports,ip.imports,ip.balance,ip.line],[15519,3019,12500,17]);
  assert.ok(ip.exportsSource.endsWith("#page=60"));
  assert.equal(row(annual,{product:"Travel (all purposes)"}).balance,-914);
  const canada=row(annual,{series:"Canada"});
  assert.equal(canada.exports,64057);
  assert.ok(row(annual,{series:"Australia"}).exportsSource.endsWith("#page=7"));
  const small={...annual,product:"Maintenance and repair services n.i.e.",period:"2016"};
  for(const [p,name,mark,balance] of [[{...annual,period:"2016"},"Cyprus","(D)",null],
    [small,"Bulgaria","(*)",null],[small,"Cyprus",0,1]]) {
    const sample=row(p,{series:name});
    assert.deepEqual([sample.imports,sample.balance],[mark,balance]);
    assert.equal(sample.earlier,null);
  }
});

test("every original cell or mark and source page survives CSV in source order",()=>{
  let cells=0,count=0;
  for(const issue of book) for(const t of issue.tables) for(const [j,period] of t.periods.entries()) {
    const review=get(recent,{published:issue.published,kind:t.kind,period,product:t.product,series:""});
    const [headers,...lines]=csv(review);
    assert.equal(lines.length,t.rows.length);
    for(const [k,source] of t.rows.entries()) {
      const out=lines[k],field=key=>out[headers.indexOf(key)];
      assert.equal(out.length,headers.length);
      assert.equal(field("published"),issue.published);
      assert.equal(field("period"),period);
      assert.equal(field(t.kind==="category"?"service":"partner"),source.name);
      assert.equal(field("exports_source"),issue.source+"#page="+t.pages[Number(source.line>57)]);
      assert.equal(field("imports_source"),issue.source+"#page="+t.pages[t.kind==="category"?1:Number(source.line>57)]);
      for(const key of ["exports","imports",...(source.balances?["balance"]:[])]) {
        const value=source[key==="balance"?"balances":key][j];
        assert.equal(field(key),typeof value==="number"?value:null);
        assert.equal(field(key+"_mark"),typeof value==="string"?value:null);
        cells++;
      }
      count++;
    }
  }
  assert.deepEqual([cells,count],[15576,7302]);
});
