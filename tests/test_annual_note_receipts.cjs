"use strict";
const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm"), test=require("node:test");
const code=name=>fs.readFileSync("research/"+name+".js","utf8");
const report={as_of:"2026-12-25",sec_issuers:4464};
const data=JSON.parse(fs.readFileSync("research/annual_disclosures.json","utf8"));
const readers=[["terminal","fmp_research"],["fmp_research"]].map(files=>vm.runInNewContext(
  files.map(code).join("\n")+";({annualDisclosure,annualNoteFacts,annualNoteCSV,annualNoteMeasures})",{report,TextEncoder}));
// Dates and amounts are from the two annual reports linked in ANNUAL_NOTE_RECEIPTS.md.
// Companyfacts-shaped rows below are controls, not a claim of archival coverage.
const companies=[
  {cik:"0000789019",accession:"0001193125-26-323660",filed:"2026-07-29",accepted:"16:08:01",
    document:"msft-20260630.htm",ends:["2026-06-30","2025-06-30","2024-06-30","2023-06-30"],
    expenses:[12405,11974,10734],benefits:[2089,2027,1826],after:[10316,9947,8908],
    due:[9250,0,2001,0,500,34385],face:[46136,49206],carrying:[40294,43151],current:[9227,2999],
    noncurrent:[31067,40152],counts:[82,41,-35,-10,78],values:[347.44,471,342.98,384.57,409.94],
    unrecognized:24.8,years:3},
  {cik:"0000320193",accession:"0000320193-26-000026",filed:"2026-11-03",accepted:"08:05:15",
    document:"aapl-20260926.htm",ends:["2026-09-26","2025-09-27","2024-09-28","2023-09-30"],
    expenses:[13789,12863,11688],benefits:[-3917,-3602,-3350],after:[9872,9261,8338],
    due:[9991,9300,5175,4956,3750,45506],face:[78678,91281],carrying:[78114,90678],current:[9906,12350],
    noncurrent:[68208,78328],counts:[151574,75538,-73529,-11178,142405],values:[189.75,260.81,185.44,215.25,227.67],
    unrecognized:24.1,years:2.6}
];
const next=s=>new Date(Date.parse(s)+86400000).toISOString().slice(0,10);
const usd=x=>x*1e6;
function packet(c) {
  const {cik,filed,accession,ends}=c;
  const history=ends.map((period_end,i)=>({cik,period_end,...(i<3?{
    period_starts:{operating_cash:next(ends[i+1])},
    evidence:{operating_cash:{tag:"NetCashProvidedByUsedInOperatingActivities",filed,accession}}}:{})}));
  const annual_notes=c.expenses.map((n,i)=>({cik,filed,accession,form:"10-K",unit:"USD",taxonomy:"us-gaap",
    expense:usd(n),start:next(ends[i+1]),end:ends[i],...(!i?{principal:c.due.map(usd)}:{})}));
  return {cik,history,annual_notes};
}
const coverage=(row,at=report.as_of)=>readers.map(r=>r.annualNoteFacts(row,at));
test("A backdated receipt or a competing date anywhere in an accession cannot appear early",()=>{
  for(const c of companies){
    const row=packet(c), initial=structuredClone(row), first=next(c.filed);
    for(const facts of coverage(row,c.filed)) assert.equal(facts.length,0);
    for(const facts of coverage(row,first)){
      assert.equal(facts.length,3);
      assert.deepEqual(Array.from(facts,r=>r.expense),c.expenses.map(usd));
      assert.deepEqual([...facts[0].principal],c.due.map(usd));
    }
    for(const before of ["2026-02-29","2026-12-26",null,{},c.filed]) {
      for(const r of readers)assert.equal(r.annualDisclosure(data,c.cik,before),null);
      for(const facts of coverage(row,before))assert.equal(facts.length,0);
    }
    const early=next(c.ends[0]), fake={...row.annual_notes[0],filed:early};
    for(const notes of [[fake],[fake,...row.annual_notes],[...row.annual_notes,fake]]){
      for(const facts of coverage({...row,annual_notes:notes},next(early)))assert.equal(facts.length,0);
    }
    const premature=amended(row,1,{filed:early});
    for(const facts of coverage({...row,annual_notes:[premature]},next(early)))assert.equal(facts.length,0);
    for(const alias of ["filed","filing_date","filingDate","filed_date","filedDate","sharesFiled","shares_filed"]){
      const bad=structuredClone(row);
      bad.annual_notes[2][alias]=report.as_of;
      for(const facts of coverage(bad,first))assert.equal(facts.length,0,alias);
    }
    assert.deepEqual(row,initial);
  }
});
test("Only the exact transcribed expense, principal, note and reporting periods qualify",()=>{
  for(const c of companies)for(const r of readers) {
    const valid=data.find(x=>x.cik===c.cik);
    for(const edit of [d=>d.compensation.expense[0]++,d=>d.compensation.expense[1]--,
      d=>d.compensation.note++,d=>d.debt.note++,d=>d.debt.principal.reverse(),
      d=>delete d.debt.principal[2],d=>d.filingDate=report.as_of,
      d=>d.debt.principal[1]++,d=>{d.debt.principal[0]++;d.debt.total++;},
      d=>d.currency="EUR",d=>d.start=next(next(c.ends[1])),d=>d.accepted="2020-11-25 00:00:01"]){
      const d=structuredClone(valid);
      edit(d);
      assert.equal(r.annualDisclosure([d],c.cik,report.as_of),null,String(edit));
    }
    for(const [i,other] of companies.entries())if(other!==c){
      const row=packet(c);
      for(const t of row.annual_notes)t.accession=other.accession;
      assert.equal(r.annualNoteFacts(row,report.as_of).length,0,"Other original "+i);
    }
    for(const mode of ["amount","start","unit","missing"]){
      const row=packet(c), latest=row.annual_notes[0];
      if(mode==="amount")latest.expense+=1;
      if(mode==="start")latest.start=next(latest.start);
      if(mode==="unit")latest.currency="EUR";
      if(mode==="missing")delete latest.start;
      const current=r.annualNoteFacts(row,report.as_of).find(x=>x.end===latest.end);
      if(mode==="unit")assert.equal(current,undefined);
      else{
        assert.equal(current.expense,null);
        assert.deepEqual([...current.principal],c.due.map(usd));
      }
    }
    const row=packet(c);
    row.annual_notes[0].principal[2]++;
    row.annual_notes[1].principal=c.due.map(usd);
    row.annual_notes[2].expense=1;
    const result=r.annualNoteFacts(row,report.as_of);
    assert.deepEqual(Array.from(result,r=>r.expense),c.expenses.slice(0,2).map(usd));
    assert.ok(result.every(x=>x.principal===null));
    const missing=packet(c);
    missing.annual_notes[0].principal[3]=null;
    const supported=r.annualNoteFacts(missing,report.as_of)[0];
    assert.equal(supported.principal[3],null);
    assert.equal(supported.principal[1],usd(c.due[1]));
    assert.equal(supported.total,null);
  }
});

// Separate synthetic accession numbers test the form and revision policy.
function amended(row,n,patch={}) {
  const base=row.annual_notes[0];
  return {...base,form:"10-K/A",filed:"2026-11-1"+n,accession:"0000000031-26-00000"+n,...patch};
}
test("Independent amendments survive other disputed dates, forms, duplicated rows and arrival orders",()=>{
  for(const c of companies)for(const reader of readers){
    const base=packet(c);
    const a=amended(base,1,{expense:0}),b=amended(base,2,{principal:[null,0,null,null,null,null]}),
      d=amended(base,3,{expense:30}),e=amended(base,4,{expense:40});
    const notes=[...base.annual_notes,a,b,d,e,{...a,filed:"2026-12-25"},{...b,form:"10-K"}];
    for(const list of [notes,[...notes].reverse(),[...notes.slice(4),...notes.slice(0,4)]]){
      const row={...base,annual_notes:list};
      for(const day of ["2026-11-13","2026-11-14","2026-11-15",report.as_of]){
        const result=reader.annualNoteFacts(row,day);
        const latest=result.filter(x=>x.end===c.ends[0]);
        assert.deepEqual(Array.from(latest,r=>r.accession),[e,d,base.annual_notes[0]].filter(r=>r.filed<day).map(r=>r.accession));
        assert.ok(latest.every(x=>x.expenseDiffers===(latest.length>1)));
        assert.ok(latest.every(x=>!x.principalDiffers));
      }
    }
    const altered=[...e.principal];altered[0]+=100;
    const sparse=[null,null,null,null,null,null];sparse[2]=altered[2];
    const row={...base,annual_notes:[a,{...b,principal:sparse},{...d,principal:altered},e,{...e,expense:90}]};
    const result=reader.annualNoteFacts(row,report.as_of);
    assert.equal(result.length,3);
    assert.equal(result.at(-1).expense,0);
    assert.deepEqual(Array.from(result,x=>x.principalDiffers),[true,false,true]);
    assert.equal(result[1].total,null);
    assert.equal(result[2].total,usd(c.face[0]));
    assert.equal(result[0].total,usd(c.face[0])+100);
    assert.ok(result.every(r=>r.url.includes("/"+Number(c.cik)+"/")));
  }
});
test("Reconcile amendment identity with the rest of the packet before applying the cutoff",()=>{
  for(const c of companies) for(const edit of [
    (r,bad)=>r.evidence={unselected:bad},(r,bad)=>r.history[3].evidence={anything:bad},
    (r,bad)=>r.quarterly_filing={other_observations:[bad]},(r,bad)=>r.trailing={evidence:[bad]},
    (r,bad)=>r.event_evidence=[bad],(r,bad)=>r.annual_notes.unshift({...bad,end:"1900-12-31",unit:"EUR"}),
    (r,bad)=>r.annual_notes.unshift({...bad,form:"10-Q"})
  ]){
    const row=packet(c),a=amended(row,1),b=amended(row,2);
    row.annual_notes.push(a,b);
    edit(row,{...a,filing_date:report.as_of});
    const old=structuredClone(row);
    for(const facts of coverage(row,"2026-11-20")){
      assert.equal(facts.length,4,String(edit));
      assert.equal(facts[0].accession,b.accession);
    }
    assert.deepEqual(row,old);
  }
});

test("Reconcile original debt, carrying values, signed benefits and award units against the two 10-Ks",()=>{
  for(const reader of readers)for(const c of companies){
    const row=packet(c), before=next(c.filed),d=reader.annualDisclosure(data,c.cik,before);
    const {compensation,movements,debt,gap}=reader.annualNoteMeasures(d);
    assert.deepEqual(Array.from(compensation,a=>a[2]),c.expenses);
    assert.deepEqual(Array.from(compensation,a=>a[3]),c.benefits);
    assert.deepEqual(Array.from(compensation,a=>a[4]),c.after);
    assert.deepEqual(Array.from(movements,a=>a[1]),c.counts);
    assert.deepEqual(Array.from(movements,a=>a[2]),c.values);
    assert.equal(movements.slice(0,4).reduce((n,a)=>n+a[1],0),movements[4][1]);
    assert.equal(gap,c.due[0]-c.current[0]);
    for(const [label,values] of [["Principal",c.face],["Carrying amount",c.carrying],
      ["Current portion",c.current],["Noncurrent portion",c.noncurrent]])
      assert.deepEqual([...debt.find(a=>a[0]===label)].slice(1),values);
    for(const i of [0,1]){
      assert.equal(debt.slice(0,-3).reduce((n,a)=>n+a[i+1],0),c.carrying[i]);
      assert.equal(c.current[i]+c.noncurrent[i],c.carrying[i]);
    }
    const all=reader.annualNoteCSV(row,data,before,report.as_of);
    const [headers,...records]=all, fields=label=>records.filter(a=>a[10]===label);
    const values=label=>Array.from(fields(label),a=>a[12]);
    const folder="https://www.sec.gov/Archives/edgar/data/"+Number(c.cik)+"/"+c.accession.replaceAll("-","")+"/";
    for(const line of records){
      assert.equal(line.length,headers.length);
      assert.deepEqual([...line].slice(0,3),[c.cik,report.as_of,before]);
      assert.deepEqual([...line].slice(4,7),["10-K",c.accession,c.filed]);
      assert.equal(line[15],folder+c.accession+"-index.htm");
      if(line[3]==="SEC Companyfacts"){
        assert.equal(line[11],"USD");
        assert.equal(line[14],"");
      }else{
        assert.equal(line[7],c.filed+" "+c.accepted);
        assert.equal(line[14],folder+c.document);
      }
    }
    assert.deepEqual(values("ShareBasedCompensation"),c.expenses.map(usd));
    assert.deepEqual(values("Share-based expense"),c.expenses);
    assert.deepEqual(values("Income tax benefit"),c.benefits);
    assert.deepEqual(values("Expense less benefit"),c.after);
    assert.deepEqual(values("Total principal"),[usd(c.face[0])]);
    assert.deepEqual(values("Principal"),c.face);
    assert.deepEqual(values("Unrecognized compensation cost"),[c.unrecognized]);
    assert.deepEqual(values("Expected recognition period"),[c.years]);
    assert.deepEqual(Array.from(fields("Share-based expense"),a=>[a[8],a[9]]),
      c.ends.slice(0,3).map((end,i)=>[next(c.ends[i+1]),end]));
    const awards=records.filter(a=>a[11]===(c===companies[0]?"million shares":"thousand RSUs"));
    assert.deepEqual(awards.map(a=>a[12]),c.counts);
    assert.deepEqual(records.filter(a=>a[11]==="USD per award").map(a=>a[12]),c.values);
    assert.deepEqual(records.filter(a=>a[10].startsWith("Principal due")).map(a=>a[12]),c.due);
  }
});
test("No annual table or export inferred from issuer history, and no mixed or future filing in CSV",()=>{
  for(const c of companies)for(const reader of readers){
    const row=packet(c), {cik,history}=row;
    const run=(packet,tables,before=report.as_of,asOf=report.as_of)=>reader.annualNoteCSV(packet,tables,before,asOf);
    for(const missing of [undefined,[],null,{}]){
      assert.equal(run({cik,history},missing).length,0);
      assert.ok(run(row,missing).slice(1).every(x=>x[3]==="SEC Companyfacts"));
    }
    for(const before of [c.filed,"2026-01-01","2026-12-26","2026-02-29",null,123])
      assert.equal(run(row,data,before).length,0);
    assert.equal(run(row,data,next(c.filed),c.filed).length,0);
    assert.equal(run(row,data,next(c.filed),"2026-12-26").length,0);
    assert.equal(run({cik,history},data).slice(1).some(x=>x[3]==="SEC Companyfacts"),false);
    const a=amended(row,1),b=amended(row,2,{expense:0,principal:[0,null,null,null,null,null]});
    row.annual_notes.push(a,b,{...a,filed:report.as_of});
    const original=structuredClone(row);
    const lines=run(row,data,"2026-11-13").slice(1);
    assert.ok(!lines.some(x=>x[5]===a.accession));
    const changed=lines.filter(x=>x[5]===b.accession);
    assert.equal(changed.length,8);
    assert.equal(changed[0][12],0);
    assert.equal(changed[1][12],0);
    assert.equal(changed.at(-1)[12],null);
    assert.equal(changed.filter(x=>x[13]==="Missing").length,5);
    assert.match(changed[0][13],/Different amounts/);
    assert.deepEqual(row,original);
  }
});

test("Annual tables, statement receipts and CSV quarantine conflicting claims across the full packet",()=>{
  for(const c of companies)for(const reader of readers) {
    const first=data.find(x=>x.cik===c.cik), other=data.find(x=>x.cik!==c.cik);
    const row=packet(c), stamp=report.as_of;
    for(const extra of [{filed:"2026-12-26"},{filed:"2026-01-01"},{filingDate:"2026-11-20"},{form:"10-K/A"}]){
      const copy={...other,accession:c.accession,filed:c.filed,...extra};
      for(const pair of [[first,copy],[copy,first]]){
        assert.equal(reader.annualDisclosure(pair,c.cik,stamp),null);
        assert.equal(reader.annualNoteCSV(row,pair,stamp,stamp).length,0);
      }
      const mixed=packet(c);
      mixed.annual_notes.push({...mixed.annual_notes[0],...extra});
      assert.equal(reader.annualNoteCSV(mixed,data,stamp,stamp).length,0);
    }
    const unrelated={...other,filingDate:"2026-01-01"};
    assert.deepEqual(reader.annualNoteCSV(row,[first,unrelated],stamp,stamp),
      reader.annualNoteCSV(row,data,stamp,stamp));
    const badHistory=packet(c);
    badHistory.history[0].evidence.operating_cash.filed="2026-12-26";
    assert.equal(reader.annualNoteCSV(badHistory,data,stamp,stamp).length,0);
    const change=amended(row,1);
    const dated=reader.annualNoteCSV({...row,annual_notes:[...row.annual_notes,change]},
      [first,{...other,accession:c.accession,filed:"2026-12-26"}],stamp,stamp).slice(1);
    assert.ok(dated.length>0 && dated.every(fields=>fields[5]===change.accession));
  }
});
