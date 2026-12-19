const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const {investmentLots:lots,investmentFiling:filing,investmentBook:book}=vm.runInNewContext(
  fs.readFileSync("research/investments.js","utf8")+";({investmentLots,investmentFiling,investmentBook})",
  {securityKey:r=>[r.cik,r.exchange,r.ticker].join(":")});
const today="2026-12-19",now=Date.parse(today),cutoff="2026-11-17";
const listing={cik:"0000320193",ticker:"AAPL",exchange:"NASDAQ"};
const fill=(day,quantity,price,fee,reference)=>({executed_at_utc:"2026-10-"+day+"T14:00:00.000Z",quantity,price,fee,reference});
const a=fill(10,2,50,1,"first"),b=fill(11,2,70,1,"second"),sale=fill(12,3,60,2,"sell");
const entry={...listing,key:"0000320193:NASDAQ:AAPL",created_at_utc:"2026-10-01T00:00:00.000Z",
  choice:"invest",review_date:today,cutoff:"2026-10-28",fills:[b,a]};
const original=JSON.stringify(entry);
assert.equal(lots(entry,now).cost,242);
assert.equal(JSON.stringify(entry),original);
const result=lots({...entry,sales:[sale]},now);
assert.equal(result.cost,70.5);
assert.equal(result.quantity,1);
assert.equal(result.realized,6.5);
assert.equal(result.closed[0].matched[1].reference,"second");
assert.equal(result.closed[0].net,178);
assert.equal(result.closed[0].basis,171.5);
const closed=lots({...entry,sales:[fill(15,1,50,2,"sale-2"),sale]},now);
assert.equal(closed.cost,0);
assert.equal(closed.quantity,0);
assert.equal(closed.realized,-16);
const fractions=lots({...entry,fills:[fill(10,.3,90,3,"small")],
  sales:[fill(11,.1,99,1,"part"),fill(12,.2,87,1,"part2")]},now);
assert.equal(fractions.quantity,0);
assert.ok(Math.abs(fractions.realized+4.7)<1e-10);
for (const bad of [{quantity:5},{quantity:3.0000001},{price:Infinity},{quantity:-1},{fee:-3},
  {reference:" first "},{executed_at_utc:a.executed_at_utc},{executed_at_utc:"2026-10-09T00:00:00.000Z"},
  {executed_at_utc:"2027-02-15T00:00:00.000Z"},{executed_at_utc:"2026-11-31T00:00:00.000Z"}])
  assert.throws(()=>lots({...entry,sales:[{...sale,...bad}]},now));
for(const choice of ["watch","no_trade"]) assert.throws(()=>lots({...entry,choice},now));
const cap={shares:135,shares_date:"2026-10-22",shares_filed:"2026-10-28",accession:"0000320193-26-000001",
  filing_url:"https://www.sec.gov/Archives/edgar/data/320193/000032019326000001/0000320193-26-000001-index.htm"};
const row={...listing,reported_shares:cap};
assert.equal(filing(row,cutoff,today),cap);
assert.equal(filing(row,cap.shares_filed,today),null);
assert.equal(filing(row,cutoff,"2026-10-27"),null);
for (const bad of [{shares_date:"2026-11-12"},{shares_filed:"2026-09-31"},{shares:0},
    {filing_url:cap.filing_url+"#other"},{filing_url:"javascript:void(0)"},{filing_url:null}])
  assert.equal(filing({...row,reported_shares:{...cap,...bad}},cutoff,today),null);
const audit=(overrides={},rows=[row])=>book([{...entry,...overrides}],rows,cutoff,today,now)[0];
assert.equal(audit().notices.join(","),"Due today,New share filing");
assert.equal(audit({review_date:"2026-12-01",cutoff:"2026-10-30"}).notices.join(","),"Overdue");
assert.equal(audit({choice:"watch",review_date:"2027-01-01",cutoff:"2026-11-10",fills:[]}).notices.length,0);
assert.equal(audit({choice:"no_trade",fills:[]}).position,null);
assert.equal(audit({sales:[{...sale,quantity:8}]}).position,null);
assert.equal(audit({exchange:"Other"}).source,null);
assert.equal(audit({},[row,row]).source,null);
assert.equal(audit({},[{...row,cik:"0000000001"}]).source,null);
console.log("Private journal FIFO, fractional balances, fees, sale matching, cutoffs, identity and notices passed");

for (const bad of [{created_at_utc:"2026-02-31T00:00:00.000Z"},{review_date:"bogus"},{review_date:"2026-11-31"}]) {
  assert.equal(audit(bad).position,null);
  assert.ok(audit(bad).notices.includes("Check decision dates"));
}
const duplicates=book([entry,{...entry,fills:[{...a,reference:" first "}]}],[row],cutoff,today,now);
assert.ok(duplicates.every(item=>item.position===null&&item.notices.includes("Duplicate confirmation")));
assert.equal(audit({cik:"0000789019"}).position,null);
