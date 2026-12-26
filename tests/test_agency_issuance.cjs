"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),test=require("node:test"),vm=require("node:vm");
const {createHash}=require("node:crypto");
const file=fs.readFileSync("research/desk.js","utf8");
const {read,series,csv}=vm.runInNewContext(file.slice(file.indexOf("function agencyIssuanceViews("),
  file.indexOf("function mountAgencyIssuance("))+";({read:agencyIssuanceViews,series:agencyIssuanceSeries,csv:agencyIssuanceCSV})");
const current="2026-12-25", observed="2026-12-26", later="2026-12-27";
const table=(id,through=later,asOf=later)=>read(through,asOf).find(v=>v.id===id);
const notice=table("announcements"),fiscal=table("fiscal"),sep=table("table-2026-09"),oct=table("table-2026-10");
const gross="Total issuance",one="Ginnie Mae I total",two="Ginnie Mae II total",mf="I · Multifamily total";
const report=(v,id)=>v.rows.find(r=>r.id===id);
const fact=(v,id,key)=>report(v,id).facts.find(f=>f.key===key);
const prior=d=>new Date(Date.parse(d)-86400000).toISOString().slice(0,10);
const plain=x=>JSON.parse(JSON.stringify(x));
const digest=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");

test("source clocks, next-day eligibility and cutoff ceilings never expose undated details early",()=>{
  for(const [date,before,after] of [
    ["2023-08-07",0,4],["2023-12-08",4,5],["2024-11-14",5,6],["2025-12-19",6,7],
    ["2026-09-17",7,8],["2026-11-14",8,9],["2026-12-14",9,10],["2026-12-18",10,11],[later,11,170]
  ]) {
    const yesterday=read(prior(date),date).flatMap(v=>v.rows),now=read(date,date).flatMap(v=>v.rows);
    assert.equal(yesterday.length,before);
    assert.equal(now.length,after);
    const earlier=JSON.stringify(yesterday);
    for(const r of now) {
      const src=r.source;
      if(src.available!==date) continue;
      assert.ok(!earlier.includes(src.url));
      if(src.proof) assert.ok(!earlier.includes(src.proof));
      if(src.clock) assert.equal(src.publication,date);
      else assert.equal(src.publication??src.firstSeen,prior(date));
      assert.equal(src.firstSeen,src.publication?null:observed);
    }
  }
  for(const day of [current,observed]) {
    const samples=read(day,day);
    assert.deepEqual(Array.from(samples,v=>v.id),["announcements","fiscal"]);
    assert.doesNotMatch(JSON.stringify(samples),/521\.2|558\.7|610355|442650|FY 2027|26_ISS|2027_CJ|post-close|2026-12-27|later monthly/);
    for(const v of samples) {
      const rows=csv(day,day,v.id,v.rows[0].id,gross);
      assert.doesNotMatch(JSON.stringify(rows),/521\.2|558\.7|610355|442650|FY 2027|26_ISS|2027_CJ|post-close|2026-12-27/);
    }
    assert.throws(()=>csv(day,day,oct.id,"2026-08",gross));
    assert.throws(()=>csv(day,day,"adjustment","post-close",gross));
  }
  for(const invalid of [null,[],[current],undefined,{},"","0000-01-01","2026-02-29","2026-1-01","2026-11-31","2026-12-25Z"]) {
    assert.throws(()=>read(invalid,later));
    assert.throws(()=>read("2023-08-07",invalid));
  }
  assert.throws(()=>read(later,current));
  assert.throws(()=>csv(later,current,oct.id,"2026-08",gross));
  for(const invalid of ["__proto__",["announcements"],null,8,"","monthly"])
    assert.throws(()=>csv(current,current,invalid,"2026-11",gross));
  assert.throws(()=>csv(later,later,oct.id,"2026-11",gross));
  assert.throws(()=>csv(later,later,sep.id,"2026-10",gross));
  assert.throws(()=>csv(later,later,"fiscal","audit-2025",mf));
  assert.throws(()=>csv(later,later,"fiscal","audit-2025",[gross]));
});

test("the press notices preserve scale, bounds, nested multifamily issuance and missing retrospectively cited fields",()=>{
  assert.deepEqual(Array.from(notice.fields),[gross,one,two,mf,"Net portfolio growth","MBS outstanding"]);
  for(const [period,day,clock,printed,converted] of [
    ["2026-11","2026-12-14","3:00 PM",["40","1.86","38.13","1.77","20.40","3.07"],
      [40000,1860,38130,1770,20400,3070000]],
    ["2026-08","2026-09-17","12:14 PM",["52.14","2.17","49.97","2.09","24.46","3.01"],
      [52140,2170,49970,2090,24460,3010000]],
    ["2023-11","2023-12-08","10:30 AM",["31.7","810","30.9","660","18","2.51"],
      [31700,810,30900,660,18000,2510000]],
    ["2023-07","2023-08-07","12:00 PM",["37.5","900","36.6","740","18","2.440"],
      [37500,900,36600,740,18000,2440000]]
  ]) {
    const row=report(notice,period);
    assert.equal(row.source.publication,day);
    assert.equal(row.source.clock,clock);
    assert.deepEqual(Array.from(row.facts,f=>f.printed),printed);
    assert.deepEqual(Array.from(row.facts,f=>f.millions),converted);
    assert.equal(row.facts[1].unit,period.startsWith("2023")?"USD m":"USD bn");
    assert.equal(row.facts[3].unit,row.facts[1].unit);
    assert.equal(row.facts[5].unit,"USD tn");
    assert.equal(row.facts[5].kind,"Portfolio balance");
  }
  assert.equal(fact(notice,"2026-11",gross).difference,-10);
  assert.equal(fact(notice,"2026-08",gross).difference,0);
  assert.equal(fact(notice,"2023-11",gross).difference,undefined);
  assert.equal(fact(notice,"2023-11",one).qualifier,"More than");
  assert.equal(fact(notice,"2023-07",mf).qualifier,"Approximately");
  assert.equal(fact(notice,"2026-11","MBS outstanding").qualifier,"More than");
  for(const [period,n] of [["2023-06",39000],["2023-05",34000],["2023-04",33000]]) {
    const r=report(notice,period);
    assert.equal(r.facts[0].millions,n);
    assert.ok(r.facts.slice(1).every(f=>f.millions===null && f.printed===null && f.unit===null));
    assert.equal(r.source.url,report(notice,"2023-07").source.url);
    assert.match(r.scope,/Retrospective/);
  }
  assert.deepEqual(Array.from(series(notice,"2023-11",one).rows,r=>r.value),[1860,2170,null,900,null,null,null]);
  assert.deepEqual(Array.from(series(notice,"2023-11",mf).rows,r=>r.value),[1770,2090,null,null,null,null,null]);
  assert.equal(series(notice,"2026-11","MBS outstanding").rows[0].value,null);
});

test("separate annual disclosures, confirmation and the explicitly adjusted amount",()=>{
  assert.deepEqual(Array.from(fiscal.rows,r=>[r.id,r.source.publication,r.source.available,r.facts[0].millions,
    r.facts[1].millions,r.facts[1].qualifier]),[
    ["annual-2026","2026-12-18","2026-12-18",613100,3030000,"Reported"],
    ["audit-2026","2026-11-13","2026-11-14",613100,3000000,"More than"],
    ["audit-2025","2025-12-18","2025-12-19",526400,2800000,"Reported"],
    ["audit-2024","2024-11-13","2024-11-14",423400,2640000,"Reported"]
  ]);
  assert.equal(report(fiscal,"annual-2026").source.clock,"10:00 AM");
  assert.equal(report(fiscal,"annual-2026").period,report(fiscal,"audit-2026").period);
  assert.deepEqual(Array.from(fiscal.rows.slice(1),r=>r.source.url.split("#page=")[1]),["10","9","10"]);
  const item=table("adjustment").rows[0];
  assert.equal(item.period,"FY 2025");
  assert.equal(item.source.publication,null);
  assert.equal(item.source.firstSeen,observed);
  assert.equal(item.facts[2].kind,"Commitment sales");
  assert.deepEqual(Array.from(item.facts,f=>f.millions),[526400,521200,558700]);
  assert.equal(item.facts[0].millions,fact(fiscal,"audit-2025",gross).millions);
  assert.equal(item.facts[0].difference,item.facts[0].millions-item.facts[1].millions);
  assert.equal(item.facts[0].difference,5200);
  assert.equal(series(table("adjustment"),item.id,gross).maximum,null);
});

// Reproduce by hashing each agency Table 1 independently, top row first.
// The normalized row is [YYYY-MM, ...the 18 printed integer USD m values].
test("two 25-month editions, 900 published values, 432 common cells and all four arithmetic checks",()=>{
  const names=["I · Single-family","I · Multifamily CL/CS","I · Multifamily PL","I · Multifamily RX",
    "I · Multifamily PN","I · Multifamily LS","I · Multifamily LM",mf,one,"II · SF multiple issuer",
    "II · SF custom","II · ARM multiple issuer","II · ARM custom","II · FHA Secure","II · Jumbo","II · HMBS",two,gross];
  const data=v=>v.rows.map(r=>[r.period,...r.facts.map(f=>f.millions)]);
  assert.equal(digest(data(sep)),"c49581100c0500b2209b52ed9726687442207694eea25906b1f43a37af731930");
  assert.equal(digest(data(oct)),"e64099045f0c8fc6fad47483686b435eed4dcdad90cdb6dd404f712709adad7e");
  assert.deepEqual(plain(data(sep).slice(0,24)),plain(data(oct).slice(1)));
  let cells=0;
  const residuals=[];
  for(const [v,file] of [[sep,"2026-10/Sep26"],[oct,"2026-11/Oct26"]]) {
    assert.equal(v.rows.length,25);
    assert.deepEqual(Array.from(v.fields),names);
    for(const r of v.rows) {
      assert.equal(r.source.publication,null);
      assert.equal(r.source.firstSeen,observed);
      assert.equal(r.source.available,later);
      assert.ok(r.source.url.endsWith(file+"_ISS.pdf#page=1"));
      const nums=r.facts.map(f=>f.millions);
      assert.ok(r.facts.every(f=>f.unit==="USD m" && f.qualifier==="Reported" && Number.isSafeInteger(f.millions)));
      cells+=nums.length;
      for(const [at,parts] of [[7,[1,2,3,4,5,6]],[8,[0,7]],[16,[9,10,11,12,13,14,15]],[17,[8,16]]]) {
        const delta=parts.reduce((sum,j)=>sum+nums[j],0)-nums[at];
        assert.equal(r.facts[at].difference,delta);
        if(delta) residuals.push([r.period,at,delta]);
      }
    }
    assert.equal(fact(v,"2026-07","II · ARM multiple issuer").millions,3749);
    const zero=series(v,"2026-07","I · Multifamily RX");
    assert.equal(zero.maximum,0);
    assert.ok(zero.rows.every(r=>r.value===0 && r.fact.printed==="0"));
  }
  assert.equal(cells,900);
  assert.deepEqual(residuals,[["2026-10",8,-1]]);
});

test("calendar totals retain precision and exclude each year-to-date figure from full-year comparisons",()=>{
  const sept=table("calendar-2026-09"),oct=table("calendar-2026-10");
  const observed=v=>v.rows.map(r=>[r.id,r.facts[0].printed]);
  assert.equal(digest(observed(sept)),"5e549b7b3322137182e82191ed495989f23eca4c5591d7654ee79ed0ebccf29b");
  assert.equal(digest(observed(oct)),"1716f2b1057ee2f9c5053e0a73e85e3b7870ec8dac3baa160774410c85eb1c36");
  assert.deepEqual(plain(observed(sept).slice(1)),plain(observed(oct).slice(1)));
  for(const [v,ytd,delta] of [[sept,453940,4],[oct,498210,-1]]) {
    const chart=series(v,"2026",gross);
    assert.equal(chart.rows.length,47);
    assert.equal(chart.rows[0].value,null);
    assert.equal(chart.rows[0].fact.millions,ytd);
    assert.equal(chart.rows[0].fact.qualifier,"Partial period");
    assert.equal(chart.rows[0].fact.difference,delta);
    assert.equal(chart.rows[1].fact.difference,4);
    assert.ok(chart.rows.slice(2).every(r=>r.value!==null && r.fact.difference===undefined));
    assert.equal(chart.maximum,903180);
    assert.equal(chart.rows.at(-1).report.period,"CY 1980");
    assert.ok(chart.rows.every(r=>r.report.source.url.endsWith("_ISS.pdf#page=2")));
  }
  assert.throws(()=>csv(current,current,sept.id,"2026",gross));
});

test("whole dollar quarters reconcile to each annual Table 3 figure, partial quarter and conflicting header remain visible",()=>{
  const sept=table("quarters-2026-09"),oct=table("quarters-2026-10");
  const values=v=>v.rows.map(r=>[r.id,...r.facts.slice(1).concat(r.facts[0]).map(f=>f.printed===null?null:Number(f.printed))]);
  assert.equal(digest(values(sept)),"dce581d8b8caf19a0d4aa261bfc20763745c65fc7fd754abe8ee7a30275836d7");
  assert.equal(digest(values(oct)),"23f5d27c849255d6659778f6f8d407b7f3008e0cdd34187a30b0dfc29990211e");
  assert.deepEqual(plain(values(sept).slice(0,6)),plain(values(oct).slice(1)));
  for(const v of [sept,oct]) for(const r of v.rows) {
    assert.equal(r.source.available,later);
    assert.ok(r.source.url.endsWith("_ISS.pdf#page=2"));
    if(r.id==="2027") {
      assert.match(r.review,/title ends in FY 2026/);
      assert.equal(r.facts[1].qualifier,"Partial period");
      assert.equal(r.facts[1].millions,44265.032741);
      assert.equal(r.facts.filter(f=>f.millions===null).length,4);
      assert.ok(r.facts.every(f=>f.difference===undefined && !f.comparison));
      assert.ok(v.fields.every(k=>series(v,r.id,k).rows[0].value===null));
      continue;
    }
    assert.ok(r.facts.every(f=>f.unit==="USD" && f.millions===Number(f.printed)/1000000));
    const [total,...quarters]=r.facts;
    assert.equal(quarters.reduce((n,q)=>n+Number(q.printed),0),Number(total.printed));
    assert.equal(total.difference,0);
    if(r.id>="2024") {
      assert.equal(total.comparison.amount.millions,fact(fiscal,"audit-"+r.id,gross).millions);
      assert.equal(total.comparison.source.url,report(fiscal,"audit-"+r.id).source.url);
      assert.equal(total.comparison.difference,{"2024":-4034.578346,"2025":-5195.664134,"2026":-2744.908719}[r.id]);
    } else assert.equal(total.comparison,undefined);
  }
  assert.equal(series(oct,"2027","Fiscal Q1").maximum,234408.837652);
  assert.throws(()=>csv(later,later,sept.id,"2027",gross));
  assert.throws(()=>csv(later,later,oct.id,"2020",gross));
  assert.throws(()=>csv(observed,observed,oct.id,"2027","Fiscal Q1"));
});

test("August disagreement stays source specific without replacing either figure",()=>{
  for(const v of [sep,oct]) {
    assert.equal(v.rows.flatMap(r=>r.facts).filter(f=>f.comparison).length,4);
    for(const [key,amount,earlier,gap] of [[gross,51866,52140,-274],[one,1891,2170,-279],
        [two,49975,49970,5],[mf,1815,2090,-275]]) {
      const f=fact(v,"2026-08",key);
      assert.equal(f.millions,amount);
      assert.equal(f.comparison.amount.millions,earlier);
      assert.equal(f.comparison.difference,gap);
      assert.equal(f.comparison.source.url,report(notice,"2026-08").source.url);
    }
    assert.match(report(v,"2026-08").review,/disagree/);
  }
  for(const v of read(later,later)) for(const r of v.rows) for(const [id,record] of r.related??[])
    assert.ok(report(table(id),record));
});

test("CSV covers every available fact, preserves zero and gaps, and matches all 59 available series",()=>{
  let exports=0,rows=0,cells=0;
  for(const v of read(later,later)) for(const key of v.fields) {
    const id=v.rows.at(-1).id,result=series(v,id,key);
    const [header,...data]=csv(later,later,v.id,id,key);
    assert.equal(new Set(header).size,header.length);
    assert.equal(data.length,v.rows.length*v.fields.length);
    for(const [i,saved] of data.entries()) {
      assert.equal(saved.length,header.length);
      const r=v.rows[Math.floor(i/v.fields.length)],f=r.facts[i%v.fields.length],ref=r.source;
      const line=Object.fromEntries(header.map((k,i)=>[k,saved[i]]));
      assert.equal(line.Selected,r.id===id?"Yes":"No");
      assert.equal(line.Series,key);
      assert.equal(line.Measure,f.key);
      assert.equal(line.Qualifier,f.qualifier);
      assert.equal(line["Printed figure"],f.printed);
      assert.equal(line["Reference USD m"],f.millions);
      assert.equal(line["Chart USD m"],key===f.key && result.maximum!==null && f.qualifier==="Reported"?f.millions:null);
      assert.equal(line["Chart maximum USD m"],result.maximum);
      assert.equal(line["Difference USD m"],f.difference??null);
      assert.equal(line["Table less other USD m"],f.comparison?.difference);
      assert.equal(line["Other URL"],f.comparison?.source.url);
      assert.equal(line["Other time zone"],f.comparison?.source.clock?"Unspecified":"");
      assert.equal(line["Other source"],f.comparison?.source.name);
      assert.equal(line["Other publication evidence"],f.comparison?.source.proof);
      assert.equal(line["Other USD m"],f.comparison?.amount.millions);
      assert.equal(line["Source day"],ref.publication);
      assert.equal(line["Clock as printed"],ref.clock);
      assert.equal(line["First observed"],ref.firstSeen);
      assert.equal(line["Eligible from"],ref.available);
      assert.equal(line.Original,ref.url);
      assert.match(line.Original,/^https:\/\/www\.(ginniemae|hudoig|hud)\.gov\//);
      assert.ok(saved.every(c=>c==null || (typeof c==="string"?!/^[=+@-]/.test(c):Number.isFinite(c))));
      rows++;cells+=saved.length;
    }
    exports++;
  }
  assert.deepEqual([exports,rows,cells],[59,16921,659919]);
});
