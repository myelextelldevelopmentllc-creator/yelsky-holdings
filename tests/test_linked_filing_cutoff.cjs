"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),test=require("node:test"),vm=require("node:vm");
const report={sec_issuers:4464,as_of:"2026-12-25"};
const code=["valuation","terminal"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n");
const api=vm.runInNewContext(code+";({terminalFilingView,eligibleQuarter,eligibleShares,quarterlyShareBridge,epsEditions})",
  {report,TextEncoder});
const day=report.as_of;
const read=(row,before=day)=>api.terminalFilingView(row,before);
// Issuer cover pages give point-in-time shares. The 10-Q income tables
// report weighted averages in millions for MSFT and thousands for AAPL.
function sample(apple=false) {
  const ticker=apple?"AAPL":"MSFT",cik=apple?"0000320193":"0000789019";
  const accession=apple?"0000320193-26-000020":"0001193125-26-436133";
  const start=apple?"2026-03-29":"2026-07-01",end=apple?"2026-06-27":"2026-09-30";
  const filed=apple?"2026-07-31":"2026-10-28";
  const index=a=>"https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+a.replaceAll("-","")+"/"+a+"-index.htm";
  const common={basis:"three_months",start,end,filed,accession,unit:"shares"};
  const q={status:"available",accession,filed,form:"10-Q",period_end:end,source_url:index(accession)+"l",facts:[
    {...common,key:"basic_weighted_average_shares",tag:"WeightedAverageNumberOfSharesOutstandingBasic",
      value:apple?14656110000:7426000000},
    {...common,key:"diluted_weighted_average_shares",tag:"WeightedAverageNumberOfDilutedSharesOutstanding",
      value:apple?14714676000:7446000000},
    {...common,key:"shares_outstanding",tag:"EntityCommonStockSharesOutstanding",basis:"point_in_time",
      value:apple?14594180000:7426194552,start:null,end:apple?"2026-07-17":"2026-10-22"}
  ]};
  const shareAcc=apple?"0000320193-26-000026":accession;
  const shares={accession:shareAcc,filing_url:index(shareAcc),shares:apple?14532182000:7426194552,
    shares_date:apple?"2026-10-23":"2026-10-22",shares_filed:apple?"2026-11-03":filed};
  return {ticker,cik,quarterly_filing:q,reported_shares:shares};
}
test("each filing and share receipt appears on the next day and leaves the workstation unchanged",()=>{
  const r=sample(),a=sample(true),source=JSON.stringify([r,a]);
  for (const before of ["2026-09-30","2026-10-22","2026-10-28"]) {
    const result=read(r,before);
    assert.equal(result.cap,null);
    assert.equal(result.filing,null);
    assert.equal(result.bridge,null);
  }
  const result=read(r,"2026-10-29");
  assert.equal(result.cap.shares,7426194552);
  assert.equal(result.filing.facts.length,3);
  assert.equal(result.bridge.difference,20000000);
  assert.equal(read(a,"2026-07-31").filing,null);
  const earlier=read(a,"2026-08-01");
  assert.equal(earlier.bridge.difference,58566000);
  assert.equal(earlier.filing.facts[2].value,14594180000);
  assert.equal(earlier.cap,null);
  assert.equal(read(a,"2026-11-03").cap,null);
  assert.equal(read(a,"2026-11-04").cap.shares,14532182000);
  assert.equal(api.eligibleQuarter(r),r.quarterly_filing);
  assert.equal(api.eligibleShares(r.reported_shares),r.reported_shares);
  assert.equal(JSON.stringify([r,a]),source);
  for (const before of ["2026-12-26","2026-02-29","bad","",{},null]) assert.equal(read(r,before),null);
});
test("only an exact validated archival SEC URL can identify a legacy EPS receipt",()=>{
  const r=sample(),q=r.quarterly_filing;
  assert.equal(api.quarterlyShareBridge(q,r),null);
  for(const patch of [{cik:null},{cik:"0000320193"},{source_url:null},{source_url:sample(true).quarterly_filing.source_url},
    {source_url:q.source_url+"?other"},{source_url:q.source_url.replace("789019","320193")},
    {form:"10-K"},{filed:"2026-02-29"},{end:"2025-09-30"},{currency:"EUR"}]){
    assert.equal(read({...r,quarterly_filing:{...q,...patch}}).bridge,null);
  }
  for (const patch of [{cik:null},{cik:"0000320193"},{accession:"0001193125-26-436132"},
    {unit:"USD"},{value:-1},{filed:day},{ticker:"AAPL"}]) {
    const copy=structuredClone(r);
    Object.assign(copy.quarterly_filing.facts[2],patch);
    assert.equal(read(copy).bridge,null);
  }
  assert.equal(read({...r,quarterly_filing:{...q,cik:r.cik}}).bridge.difference,20000000);
});
test("a later price cannot enter a share-only review or supply an inferred quote",()=>{
  // Artificial price and split inputs test chronology, not market data.
  const r=sample();
  const fixture={...report,as_of:"2026-11-02"};
  const local=vm.runInNewContext(code+";({terminalFilingView,datedTerminalCap})",{report:fixture,TextEncoder});
  r.market_price={source:"fixture",as_of:"2026-10-29",close:23,currency:"USD",adjustment_policy:"unadjusted"};
  r.market_cap_date="2026-10-29";
  r.market_cap_usd=23*r.reported_shares.shares;
  r.market_cap_provenance={...r.reported_shares,estimated:true,split_source:"fixture",split_adjustment:1,
    price_source:"fixture",price_date:r.market_cap_date};
  const view=before=>local.terminalFilingView(r,before);
  assert.equal(view("2026-10-28").cap,null);
  assert.equal(view("2026-10-29").cap.shares,7426194552);
  assert.equal(view("2026-10-29").estimate,null);
  assert.equal(view("2026-10-30").estimate,r.market_cap_usd);
  assert.equal(local.datedTerminalCap(r),r.market_cap_usd);
  r.market_cap_provenance.shares_filed="2026-10-30";
  assert.equal(view("2026-10-29").reported,true);
  assert.equal(view("2026-10-29").estimate,null);
  r.market_price=null;
  assert.equal(view(fixture.as_of).estimate,null);
});
test("the filing clock bounds supplemental EPS notes and cannot be bypassed by widening the local date input",()=>{
  const eps_disclosures=JSON.parse(fs.readFileSync("research/eps_disclosures.json","utf8"));
  const host={children:[],append(...items){this.children.push(...items);}};
  const notes=[],links=[];
  function element(tag,text) {
    const node={tag,text,children:[],selectedIndex:0,setAttribute(){},append:host.append,
      replaceChildren(){this.children=[];},add(value){this.append(value);}};
    if (tag==="input") notes.push(node);
    if (tag==="a") links.push(node);
    return node;
  }
  const mount=vm.runInNewContext(code+";terminalTable=()=>({}); mountEpsEditions",
    {report:{...report,eps_disclosures},TextEncoder,interfaceNode:element,Option:class {}});
  const row=sample();
  mount(host,row,"2024-10-30");
  assert.equal(host.children.length,0);
  mount(host,row,"2026-10-28");
  assert.equal(notes.at(-1).value,"2026-10-27");
  assert.equal(notes.at(-1).max,"2026-10-27");
  assert.match(links.at(-1).href,/0001193125-25-256321-index.htm$/);
  const n=links.length;
  const control=notes.at(-1);
  control.max=control.value="2026-10-28";
  control.oninput();
  assert.equal(links.length,n);
  mount(host,row,"2026-10-29");
  assert.match(links.at(-1).href,/0001193125-26-436133-index.htm$/);
  assert.equal(notes.at(-1).max,"2026-10-28");
});
