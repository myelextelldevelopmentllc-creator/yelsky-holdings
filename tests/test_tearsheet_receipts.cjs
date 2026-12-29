const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const vm = require("node:vm");
const {decisionReport: build, decisionReportSheets: sheets, reportMatches: find} =
  vm.runInNewContext(["workbench","valuation","terminal","brain_decision"].map(
    name=>fs.readFileSync("research/"+name+".js","utf8")).join("\n") +
    "\n;({decisionReport,decisionReportSheets,reportMatches:typeof reportMatches==='function'?reportMatches:null})",
    {TextEncoder,report:{sec_issuers:true,as_of:"2026-12-26"},$:()=>({addEventListener(){}})});
const snapshot={sec_issuers:1, snapshot_id:"receipt challenge", as_of:"2026-12-26"};
const accession="0001193125-26-436133", cik="0000789019";
const index="https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/"+accession+"-index.htm";
const proof={accession:"0001193125-26-323660", filed:"2026-07-29", tag:"Revenues",value:100, cik,
  start:"2025-07-01",end:"2026-06-30",unit:"USD", currency:"USD", form:"10-K",taxonomy:"us-gaap"};
const issuer={ticker:"MSFT",cik,name:"Sample",period_end:proof.end,metrics:{revenue:100},evidence:{revenue:proof},
  reported_shares:{shares:7426194552,shares_date:"2026-10-22",shares_filed:"2026-10-28",accession,filing_url:index},
  quarterly_filing:{status:"available",form:"10-Q",filed:"2026-10-28",accession,period_end:"2026-09-30",source_url:index+"l"}};
test("a contradictory filing index cannot be replaced by a plausible one",()=>{
  for (const source_url of [index.replace("789019","320193"),index+"?redirect=no",index.replace("436133","436123")]) {
    const report=build({...issuer,quarterly_filing:{...issuer.quarterly_filing,source_url}},snapshot);
    assert.equal(report.events.length,0);
    assert.equal(report.facts[1][7],index);
    assert.equal(sheets(report)[1].rows.length,0);
  }
});
test("explicit conflicting annual receipt fields exclude only that fact",()=>{
  for(const mutation of [{cik:"0000320193"},{cik:["789019"]},{unit:"shares"},{currency:"EUR"},{form:"10-Q"},
      {value:101},{value:null},{end:"2026-03-31"},{start:"2026-04-01"},{start:"2025-02-29"},
      {accession:"0001193125-25-323660"},{source_url:index},{filing_url:index}]) {
    const report=build({...issuer,evidence:{revenue:{...proof,...mutation}}},snapshot);
    assert.equal(report.count,0,JSON.stringify(mutation));
    assert.equal(report.events.length,1);
    assert.deepEqual(Array.from(sheets(report)[0].rows,x=>x[0]),["Common outstanding"]);
  }
});
test("legacy evidence remains usable, including filings made by filing agents",()=>{
  const report=build({...issuer,evidence:{revenue:{tag:proof.tag,accession:proof.accession,filed:proof.filed}}},snapshot);
  assert.equal(report.count,1);
  assert.equal(report.events[0][4],index);
  assert.equal(build(issuer,snapshot).count,1);
  assert.equal(build({...issuer,cik:["789019"]},snapshot),null);
  assert.equal(build({...issuer,reported_shares:{...issuer.reported_shares,cik:"320193"}},snapshot).facts.length,1);
  assert.equal(build({...issuer,reported_shares:{...issuer.reported_shares,shares_filed:"2027-10-28"}},
    {...snapshot,as_of:"2027-12-01"}).facts.length,1);
});
test("most recent ten unique eligible event signals are retained after sorting",()=>{
  const event_evidence=Array.from({length:12},(_,i)=>({filing_date:"2026-12-"+(10+i),form:"8-K",
    accession:"0000789019-26-1000"+(10+i)}));
  event_evidence.push({...event_evidence[0],accession:"0000789019-25-100000",filing_date:"2026-12-24"},
    {...event_evidence[0],cik:"320193",accession:"0000789019-26-111111",filing_date:"2026-12-23"},event_evidence[11]);
  const report=build({...issuer,event_evidence},snapshot);
  assert.equal(report.events.length,11);
  assert.equal(report.events[0][0],"2026-12-21");
  assert.equal(report.events[9][0],"2026-12-12");
  assert.equal(report.events[10][4],index);
});
test("exact CIK and ticker match first and ambiguous selections require a choice",()=>{
  const rows=Array.from({length:80},(_,i)=>({ticker:"T"+i,name:"MSFT partner 789019",cik:String(1000+i)}));
  rows.push(issuer);
  for(const q of ["789019","0000789019","msft"," MSFT "])assert.equal(find(rows,q).rows[0],issuer);
  assert.equal(find(rows,"partner").choose,true);
  assert.equal(find([...rows,{...issuer,cik:"999"}],"msft").choose,true);
  assert.equal(find(rows,"zzzzz").rows.length,0);
});
test("history and summary have to agree before an annual amount is exported",()=>{
  const history=[{period_end:issuer.period_end, values:issuer.metrics,evidence:issuer.evidence}];
  assert.equal(build({...issuer,history},snapshot).count,1);
  for(const change of [{annual_exclusions:{revenue:"conflicting_annual_observations"}},
    {period_starts:{revenue:"2026-04-01"}},{evidence:{revenue:{...proof,ticker:"AAPL"}}},
    {evidence:{revenue:{...proof,symbol:"AAPL"}}},{evidence:{revenue:{...proof,exchange:"NYSE"}}}]) {
    const report=build({...issuer,history,...change},snapshot);
    assert.equal(report.count,0,JSON.stringify(change));
    assert.equal(report.facts[0][1],7426194552);
  }
});
test("share fallback, events and quarters must have consistent issuer and publication evidence",()=>{
  const fallback={...issuer.reported_shares,estimated:true};
  const reportWith = cap=>build({...issuer,reported_shares:null,market_cap_provenance:cap},snapshot);
  assert.equal(reportWith(fallback).facts.length,2);
  for (const change of [{unit:"USD"},{ticker:"OTHER"},{exchange:"LSE"},{symbol:"APPL"},
      {filing_url:index.replace("789019","320193")},{shares:1e13+1},{estimated:"true"}]) {
    assert.equal(reportWith({...fallback,...change}).facts.length,1,JSON.stringify(change));
  }
  for(const change of [{source_url:undefined},{ticker:"AAPL"},{symbol:"OTHER"},{exchange:"NYSE"}]){
    const report=build({...issuer,quarterly_filing:{...issuer.quarterly_filing,...change}},snapshot);
    assert.equal(report.events.length,0);
    assert.equal(report.facts.at(-1)[7],index);
  }
  const event={ticker:"AAPL",form:"8-K",accession:"0001193125-26-000001",filing_date:"2026-12-21"};
  assert.equal(build({...issuer,event_evidence:[event]},snapshot).events.length,1);
});
