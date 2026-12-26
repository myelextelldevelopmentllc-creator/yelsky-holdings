"use strict";
const fs=require("node:fs"),vm=require("node:vm"),test=require("node:test"),assert=require("node:assert/strict");
const report={sec_issuers:4464,as_of:"2026-12-25"};
const read=f=>fs.readFileSync("research/"+f+".js","utf8");
const core=read("interface").match(/function securityKey\(row\) \{[^}]+\}/)[0];
const code=[core,...["terminal_shell","valuation","terminal"].map(read)].join("\n");
const {directory,lookup}=vm.runInNewContext(code+"\n;({directory:accessionDirectory,lookup:publishedDirectory})",{report,TextEncoder});
const ms="0001193125-26-436133",apple="0000320193-26-000026",interim="0000320193-26-000020";
const index=(cik,a)=>"https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+a.replaceAll("-","")+"/"+a+"-index.htm";
function row(second=false) {
  const cik=second?"0000320193":"0000789019",accession=second?interim:ms,shares=second?apple:ms;
  return {cik,ticker:second?"AAPL":"MSFT",exchange:"NASDAQ",
    quarterly_filing:{accession,form:"10-Q",status:"available",source_url:index(cik,accession)+"l",facts:[],
      period_end:second?"2026-06-27":"2026-09-30",filed:second?"2026-07-31":"2026-10-28"},
    reported_shares:{accession:shares,shares:second?14532182000:7426194552,filing_url:index(cik,shares),
      shares_date:second?"2026-10-23":"2026-10-22",shares_filed:second?"2026-11-03":"2026-10-28"}};
}
const search=(rows,q,before=report.as_of,offset=0)=>lookup(q,{filings:a=>directory(rows,a,before)},offset);
test("the filing agent is not the issuer and one security can have two contemporaneous index receipts",()=>{
  const rows=[row(),row(true)],prior=JSON.stringify(rows);
  for(const query of [ms,"SEC "+ms,"acc "+ms.replaceAll("-",""),"Accession  "+ms,ms.replaceAll("-","")]) {
    const res=search(rows,query,"2026-10-29");
    assert.equal(res.count,1);
    assert.equal(res.rows[0].url,index("789019",ms));
    assert.equal(res.rows[0].key,"0000789019:NASDAQ:MSFT");
    assert.match(res.rows[0].label,/MSFT .*CIK 0000789019.*filed 2026-10-28.*shares as of 2026-10-22.*10-Q ended 2026-09-30/);
  }
  for(const day of ["2026-10-28","2026-10-22","2026-02-30","2027-01-01",null])
    assert.equal(search(rows,ms,day).count,0);
  assert.equal(JSON.stringify(rows),prior);
});
test("different sources and filing days stay independent",()=>{
  const a=row(true);
  assert.equal(search([a],apple,"2026-11-03").count,0);
  const q=search([a],interim,"2026-11-03").rows[0];
  assert.equal(q.url,index(a.cik,interim)+"l");
  assert.doesNotMatch(q.label,/shares/);
  const s=search([a],apple).rows[0];
  assert.equal(s.url,index(a.cik,apple));
  assert.doesNotMatch(s.label,/10-Q/);
  delete a.quarterly_filing;
  assert.equal(search([a],apple).count,1);
  delete a.reported_shares.filing_url;
  assert.equal(search([a],apple).count,0);
});
test("missing, mismatched or non-index URLs never create a share link or a substitute quarter",()=>{
  for(const url of [undefined,null,"",index(320193,ms),index(789019,ms)+"?x",index(789019,ms).replace(ms+"-index.htm","report.htm")]) {
    const r=row();
    r.reported_shares.filing_url=url;
    const found=search([r],ms);
    assert.equal(found.count,1);
    assert.doesNotMatch(found.rows[0].label,/shares/);
    assert.equal(found.rows[0].url,index(789019,ms)+"l");
    Object.assign(r.quarterly_filing,{cik:r.cik,source_url:url});
    assert.equal(search([r],ms).count,0);
  }
});
test("malformed issuer, date, share or conflicting retained records do not open",()=>{
  for(const patch of [{cik:"0000320193"},{exchange:"NYSE"},{shares_date:"2026-10-29"},
      {shares_filed:"2026-11-31"},{shares:0},{unit:"USD"},{shares:NaN}]) {
    const r=row();
    Object.assign(r.reported_shares,patch);
    delete r.quarterly_filing;
    assert.equal(search([r],ms).count,0);
  }
  const r=row();
  r.reported_shares.shares_filed="2026-10-27";
  assert.equal(search([r],ms).count,0);
  assert.equal(search([row(),row()],ms).count,0);
  assert.equal(search([row(),{...row(),reported_shares:null,quarterly_filing:null}],ms).count,0);
});
test("listed securities remain distinct across all result pages",()=>{
  const listings=Array.from({length:83},(_,i)=>({...row(),ticker:"CLASS"+i}));
  const seen=new Set();
  for(const offset of [0,40,80]) {
    const res=search(listings,ms,report.as_of,offset);
    assert.equal(res.count,83);
    for(const match of res.rows) seen.add(match.key);
  }
  assert.equal(seen.size,83);
  assert.throws(()=>search(listings,ms,report.as_of,-1),/offset/);
});
test("only exact syntax reads the public receipt directory",()=>{
  const denied=new Proxy({},{get(){throw Error("looked up non-accession");}});
  for(const text of ["SEC","ACC","ACC FA","SEC US EQUITY","ACC GP","CIK 789019","FX","https://example.org/"+ms,ms.slice(2)])
    assert.equal(lookup(text,denied),null);
  for(const v of [ms.replace("-",""),ms.slice(0,-1),ms+"#a",ms+" GP",ms+"0"]) assert.equal(lookup("SEC "+v,denied).count,0);
  for(const v of ["0000000000-26-123456","0001234567-26-000000"]) assert.equal(search([row()],v).count,0);
});
