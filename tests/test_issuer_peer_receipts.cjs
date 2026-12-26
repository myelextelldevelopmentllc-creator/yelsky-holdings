"use strict";
const {test}=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const snapshot={snapshot_id:"25-dec",as_of:"2026-12-25"};
const code=["valuation","terminal"].map(name=>fs.readFileSync("research/"+name+".js","utf8")).join("\n");
const api=vm.runInNewContext(code+";({issuerAccountComparison,issuerAccounts,terminalFilingView,quarterlyShareBridge})",
  {report:{...snapshot,sec_issuers:true,rows:[]},TextEncoder});
const read=(entries,before=snapshot.as_of)=>api.issuerAccountComparison(entries,before);
// Annual and three-month receipts from the public December 25 SEC report.
const data={
  MSFT:["0000789019","2026-06-30","0001193125-26-323660","2026-07-29",331839,758376,
    "2026-07-01","2026-09-30","0001193125-26-436133","2026-10-28",7426000000,7446000000],
  AAPL:["0000320193","2026-09-26","0000320193-26-000026","2026-11-03",478834,404548,
    "2026-03-29","2026-06-27","0000320193-26-000020","2026-07-31",14656110000,14714676000],
  WMT:["0000104169","2026-01-31","0000104169-26-000055","2026-03-13",706413,284668,
    "2026-08-01","2026-10-31","0000104169-26-000174","2026-11-30",7931000000,7952000000]
};
function entry(ticker) {
  const [cik,period_end,acc,date,sales,assets,start,end,accession,filed,basic,diluted]=data[ticker];
  const evidence={revenue:{tag:"RevenueFromContractWithCustomerExcludingAssessedTax",accession:acc,filed:date},
    assets:{tag:"Assets",accession:acc,filed:date}};
  const metrics={revenue:sales*1e6,assets:assets*1e6};
  const source_url="https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+accession.replaceAll("-","")+
    "/"+accession+"-index.html";
  const q={form:"10-Q",period_end:end,accession,filed,source_url,status:"available",
    facts:["basic","diluted"].map((name,i)=>({key:name+"_weighted_average_shares",value:i?diluted:basic,
      tag:i?"WeightedAverageNumberOfDilutedSharesOutstanding":"WeightedAverageNumberOfSharesOutstandingBasic",
      basis:"three_months",accession,filed,start,end,unit:"shares"}))};
  return {issuer:{ticker,cik,metrics,evidence,period_end,quarterly_filing:q},
    packet:{...snapshot,history:[structuredClone({period_end,evidence,values:metrics})]}};
}
test("canonical SEC indexes prove legacy EPS pairs, including third-party filing agents",()=>{
  for(const ticker of Object.keys(data)) {
    const item=entry(ticker), original=structuredClone(item), q=item.issuer.quarterly_filing;
    const before=q.filed,after=new Date(Date.parse(before)+86400000).toISOString().slice(0,10);
    assert.equal(read([item],before).accounts[0].eps,null);
    const result=read([item],after).accounts[0].eps;
    assert.deepEqual(result,api.terminalFilingView(item.issuer,after).bridge);
    assert.equal(result.difference,data[ticker][11]-data[ticker][10]);
    assert.equal(api.quarterlyShareBridge(q,item.issuer),null);
    assert.deepEqual(item,original);
  }
  const selected=[entry("MSFT"),entry("AAPL")];
  assert.equal(read(selected,"2026-10-28").accounts[0].eps,null);
  assert.equal(read(selected,"2026-10-28").accounts[1].eps.difference,58566000);
  assert.equal(read(selected,"2026-10-29").accounts[0].eps.difference,20000000);
});

test("partial or contradictory identity, duplicate observations and rejected units never supply legacy EPS",()=>{
  for(const damage of [
    q=>delete q.source_url, q=>q.source_url=entry("AAPL").issuer.quarterly_filing.source_url,
    q=>q.source_url=q.source_url.replace("789019","320193"),q=>q.cik=null,q=>q.cik="0000320193",
    q=>q.other_observations=[{...q.facts[1],value:1}],q=>q.facts[0].unit="USD",
    q=>q.facts[1].start="2026-07-02",q=>q.facts[1].cik=320193,q=>q.facts[1].value=1,
    q=>q.facts[0].accession=data.AAPL[8],q=>q.facts[1].filed="2026-10-27",
    q=>q.facts.push({...q.facts[0]}),q=>q.facts.push({key:"unverified",unit:"USD",value:1}),
    q=>q.currency="EUR",q=>q.facts[1].filingDate="2026-10-29"
  ]) {
    const row=entry("MSFT");
    damage(row.issuer.quarterly_filing);
    const [account]=read([row]).accounts;
    assert.equal(account.eps,null,String(damage));
    assert.equal(account.years.length,1);
  }
});

test("an uncorroborated WMT history cannot clear valid MSFT or return under another issuer",()=>{
  const primary=entry("MSFT"),peer=entry("WMT");
  peer.packet.history[0].evidence.revenue.filed="2026-03-12";
  for(const rows of [[primary,peer],[peer,primary]]) {
    const before=structuredClone(rows);
    const {accounts,held,omitted}=read(rows);
    assert.equal(held,true);
    assert.equal(omitted[0],"WMT · 0000104169");
    assert.equal(accounts.length,1);
    assert.equal(accounts[0].row.ticker,"MSFT");
    assert.equal(accounts[0].years[0].lines.find(r=>r.key==="revenue").value,331839e6);
    assert.deepEqual(rows,before);
  }
  assert.equal(read([primary,entry("WMT")]).accounts.length,2);
  assert.equal(read([peer]).accounts.length,0);
  const stolen=entry("WMT");
  stolen.packet=primary.packet;
  assert.throws(()=>read([stolen]),/history does not match/);
  assert.throws(()=>read([primary],"2026-12-26"),/cutoff/);
  assert.throws(()=>read([primary],"2026-02-30"),/cutoff/);
  for(const change of [{snapshot_id:"other"},{as_of:"2026-12-24"},{cik:data.AAPL[0]}])
    assert.throws(()=>read([{issuer:primary.issuer,packet:{...primary.packet,...change}}]),/history does not match/);
});

test("conflicting claims across issuers remain in force until the peer is removed",()=>{
  const msft=entry("MSFT"), wmt=entry("WMT");
  wmt.packet.history[0].evidence.another={accession:data.MSFT[2],filed:"2026-07-28"};
  const compared=read([msft,wmt]);
  assert.equal(compared.held,true);
  assert.equal(compared.accounts.length,1);
  assert.equal(compared.accounts[0].row.ticker,"WMT");
  assert.equal(read([msft]).accounts[0].years.length,1);
  msft.packet.history[0].evidence.another={accession:data.WMT[2],filed:"2026-03-14"};
  assert.equal(read([msft,wmt]).accounts.length,0);
  assert.equal(read([msft,wmt]).omitted.length,2);
});
