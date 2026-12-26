// Chemed example, USD. Refer to docs/SALES_SCOPE.md and the two 10-Ks.
const fs=require("node:fs"), vm=require("node:vm"), assert=require("node:assert/strict"), test=require("node:test");
const code=["workbench","valuation","terminal"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n");
const report={sec_issuers:1,as_of:"2026-12-25",snapshot_id:"test-snapshot"};
const {issuerAccounts,salesComparisonCSV,statementDefaults}=vm.runInNewContext(code+
  ";({issuerAccounts,salesComparisonCSV,statementDefaults})",{report,TextEncoder});
const cik="0000019584", tag="Revenues", alt="RevenueFromContractWithCustomerExcludingAssessedTax";
const base={cik,unit:"USD",taxonomy:"us-gaap",form:"10-K",tag,start:"2024-01-01",end:"2024-12-31",
  filed:"2026-02-27",accession:"0001562762-26-000020",value:2431287000};
const segment={...base,tag:alt,filed:"2025-02-28",accession:"0001562762-25-000038",value:1530978000};
function year(o) {
  return {period_end:o.end,period_starts:{revenue:o.start},values:{revenue:o.value},
    evidence:{revenue:{tag:o.tag,filed:o.filed,accession:o.accession}}};
}
function sample() {
  const current=year({...base,start:"2025-01-01",end:"2025-12-31",value:2529978000});
  const prior=year(base);
  prior.revenue_review={status:"aligned",reason:"comparative_edition",observations:[{...segment},{...base}]};
  return {cik,period_end:current.period_end,prior_end:prior.period_end,history_path:"index-financials/"+cik+".json",
    history:[current,prior],metrics:{...current.values},model:{warnings:[],defaults:{revenue_growth:2529978/2431287-1}}};
}
function review(row,before=report.as_of) {
  const packet={as_of:report.as_of,snapshot_id:report.snapshot_id,cik,history:row.history};
  return issuerAccounts(row,packet,before);
}
test("selected comparative is separate from segment and export uses the same receipt",()=>{
  const row=sample(),before=JSON.stringify(row);
  const {sales}=review(row);
  assert.equal(sales.length,2);
  assert.equal(sales[0].status,"Selected comparative");
  assert.equal(sales[0].value,2431287000);
  assert.equal(sales[1].status,"Other disclosure");
  assert.equal(sales[1].value,1530978000);
  assert.equal(sales[0].url,"https://www.sec.gov/Archives/edgar/data/19584/000156276226000020/0001562762-26-000020-index.htm");
  const [header,line]=salesComparisonCSV(sales,report.as_of);
  assert.equal(header.length,line.length);
  assert.deepEqual([...line],[cik,base.start,base.end,"us-gaap","Revenues","USD",base.value,
    "10-K",base.filed,base.accession,sales[0].url,sales[0].status,report.as_of,report.as_of,report.snapshot_id]);
  assert.equal(JSON.stringify(row),before);
});
test("exclusive cutoff never reveals a later selection or substitutes the competing number",()=>{
  const row=sample();
  const earlier=review(row,base.filed);
  assert.equal(earlier.sales.length,1);
  assert.equal(earlier.sales[0].status,"Source only");
  assert.equal(earlier.years.length,0);
  assert(!JSON.stringify(earlier.sales).includes(base.accession));
  assert.equal(review(row,segment.filed).sales.length,0);
  assert.equal(review(row,"2026-02-28").sales.length,2);
  assert.throws(()=>review(row,"2026-12-26"),/cutoff/);
});
test("withheld, duplicate, malformed and contradictory observations stay out of accepted rows",()=>{
  const row=sample(),prior=row.history[1];
  prior.revenue_review.observations.push({...base});
  assert.equal(review(row).sales.length,2);
  prior.revenue_review.observations.push({...base,value:1});
  assert(review(row).sales.every(x=>x.status==="Source only"));
  prior.revenue_review={status:"withheld",reason:"unresolved_scope",observations:[{...segment}]};
  prior.values={};prior.evidence={};
  assert.equal(review(row).sales[0].status,"Withheld · unresolved scope");
  assert.equal(review(row).years.length,1);
  for(const patch of [{filed:report.as_of},{source_url:"https://example.org"},{tag:"Assets"},
    {unit:"shares"},{cik:"0000320193"},{form:"10-Q"},{end:"2023-12-31"},{start:"2024-02-30"},
    {filed:"2024-06-01"},{value:true},{value:Infinity},{accession:"0000000000-25-000001"}]) {
    prior.revenue_review.observations=[{...base,...patch}];
    assert.equal(review(row).sales.length,0);
  }
});
test("DCF growth uses a consistent annual series and cannot inherit a capped segment comparison",()=>{
  const row=sample();
  assert.equal(statementDefaults(row).revenue_growth,2529978/2431287-1);
  row.model.defaults.revenue_growth=.2;
  assert.equal(statementDefaults(row).revenue_growth,null);
  row.history[1]=year(segment);
  assert.equal(statementDefaults(row).revenue_growth,null);
  row.history[1]=year({...segment,tag:"Revenues"});
  // A substituted tag cannot turn the same VITAS amount into a 10-K total.
  assert.equal(statementDefaults(row).revenue_growth,null);
  // An unrelated fixture with compatible inputs still gets the ordinary cap.
  row.cik="0000000001";
  row.history_path="index-financials/"+row.cik+".json";
  assert.equal(statementDefaults(row).revenue_growth,.2);
  row.history[0].period_starts.revenue="2025-01-02";
  assert.equal(statementDefaults(row).revenue_growth,null);
  delete row.history;
  assert.equal(statementDefaults(row).revenue_growth,null);
});
