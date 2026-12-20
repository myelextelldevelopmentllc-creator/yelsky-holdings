const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/valuation.js","utf8");
const {annualReceipts,filedComparison}=vm.runInNewContext(src.slice(src.indexOf("function annualReceipts("))+";({annualReceipts,filedComparison})");
function period(year,revenue,net_income){
  const values={revenue,net_income,assets:100,equity:50,operating_cash:30,capex:10,debt_current:2,debt_noncurrent:8};
  const evidence=Object.fromEntries(Object.keys(values).map(k=>[k,{tag:k.replaceAll("_",""),
    filed:year+"-08-01",accession:"0001193125-"+String(year).slice(2)+"-000001"}]));
  return {period_end:year+"-06-30",values,evidence};
}
const a=period(2026,100,20),b=period(2025,80,10),c=period(2024,50,5);
const years=(cut="2026-08-02")=>annualReceipts({cik:"789019",history:[c,b,a]},cut);
const income=()=>filedComparison(years(),0,"Income")[0];
const ratio=i=>filedComparison(years(),0,"Ratios")[i];
assert.equal(income().delta,20);
assert.equal(income().growth,25);
assert.equal(income().pairs[0][1].filed,"2025-08-01");
assert.equal(ratio(1).delta,10);
assert.equal(ratio(2).delta,20);
assert.equal(ratio(2).growth,null);
assert.equal(ratio(4).delta,0);
assert.equal(filedComparison(years(),2,"Income"),null);
assert.equal(filedComparison(years("2026-08-01"),0,"Income")[0].delta,null);
b.values.revenue=0;
assert.equal(income().growth,null);
assert.equal(income().delta,100);
b.values.revenue=-40;
assert.equal(income().growth,null);
b.evidence.revenue.tag="Revenues";
assert.equal(income().reason,"Tag changed");
assert.equal(income().delta,null);
c.evidence.equity.tag="EquityOther";
assert.equal(ratio(2).reason,"Tag changed");
assert.equal(ratio(2).delta,null);
assert.equal(ratio(1).delta,10);
delete b.evidence.capex;
assert.equal(ratio(0).delta,null);
assert.equal(filedComparison(annualReceipts({cik:"789019",history:[a,c]},"2026-08-02"),0,"Cash"),null);
console.log("Annual changes, receipt cutoff, incompatible tags, missing data, gaps, signs and return denominators passed.");
const sheets=vm.runInNewContext(src.slice(src.indexOf("function annualReceipts("))+";filedSheets");
const periods=years();
const [changes,sources]=sheets(periods,0,filedComparison(periods,0,"Ratios"),"0000789019","2026-08-02");
assert.equal(changes.rows[1][7],"pp");
assert.equal(changes.rows[2][6],null);
assert.equal(changes.rows[2][9],"Tag changed");
assert.equal(sources.rows.filter(r=>r[2]==="ROE" && r[4]==="equity").length,3);
assert.ok(sources.rows.every(r=>r[9].startsWith("https://www.sec.gov/Archives/")));

const {statementMix,statementMixExport}=vm.runInNewContext(
  src.slice(src.indexOf("function annualReceipts("))+";({statementMix,statementMixExport})");
function fiscal(y) {
  const record=period(y,y===2026?100:80,y===2026?20:12);
  for(const [key,tag] of Object.entries({revenue:"Revenues",net_income:"NetIncomeLoss",
      operating_cash:"NetCashProvidedByUsedInOperatingActivities",assets:"Assets",
      equity:"StockholdersEquity",capex:"PaymentsToAcquirePropertyPlantAndEquipment"}))
    record.evidence[key].tag=tag;
  return record;
}
function mix(edit=()=>{},cut="2026-08-02",year=2025) {
  const row=fiscal(2026), prev=fiscal(year);
  edit(row,prev);
  return statementMix(annualReceipts({cik:"789019",history:[row,prev]},cut),0);
}
const find=(data,key="net_income")=>data.series.find(r=>r.key===key);
assert.equal(find(mix()).change,5);
assert.equal(find(mix(),"equity").cells[0].percent,50);
assert.equal(find(mix(),"operating_cash").cells[0].percent,30);
assert.equal(find(mix(r=>r.values.net_income=-10)).cells[0].percent,-10);
assert.equal(find(mix(r=>r.values.net_income=0)).cells[0].percent,0);
assert.equal(find(mix(r=>r.values.capex=-4),"capex").cells[0].percent,null);
assert.equal(find(mix(r=>r.values.revenue=0)).cells[0].percent,null);
assert.equal(find(mix(r=>r.values.assets=-1),"equity").cells[0].percent,null);
assert.equal(find(mix((r,prev)=>prev.evidence.revenue.tag="SalesRevenueNet")).reason,"Tag changed");
assert.equal(find(mix(undefined,undefined,2024)).change,null);
assert.equal(find(mix(undefined,"2026-08-01")).cells[0].amount.url,undefined);
for(const patch of [{unit:"EUR"},{end:"2026-05-31"},{cik:"320193"},{start:"2026-04-01"},
  {accession:"0001193125-26-000099"},{filed:"2026-07-30"},{tag:"Assets"},{form:"10-Q"},{taxonomy:"dei"}]) {
  const item=find(mix(r=>Object.assign(r.evidence.net_income,patch)));
  assert.equal(item.change,null);
  assert.equal(item.cells[0].percent,null);
  assert.equal(item.cells[1].percent,15);
}
const exported=statementMixExport(mix(),"0000789019","2026-08-02");
assert.equal(exported.length,51);
const net=exported.find(row=>row[3]==="net_income");
assert.equal(net[5],20);
assert.equal(net[7],5);
assert.equal(net[12],"https://www.sec.gov/Archives/edgar/data/789019/000119312526000001/0001193125-26-000001-index.htm");
assert.equal(net[16],net[12]);
console.log("SEC common-size trends, filing pairs, sign checks, strict cutoffs and CSV evidence passed.");

const sparse=annualReceipts({cik:"789019",history:[fiscal(2026),fiscal(2025)]},"2026-08-02");
sparse[1].lines=sparse[1].lines.filter(x=>x.key!=="revenue" && x.key!=="equity");
const partial=statementMix(sparse,0);
assert.equal(find(partial).cells[1].reason,"Missing receipt");
assert.equal(find(partial,"equity").cells[1].amount.value,null);
assert.equal(find(partial).change,null);
assert.equal(statementMixExport(partial,"0000789019","2026-08-02")[2][13],null);

const factors=vm.runInNewContext(src.slice(src.indexOf("function annualReceipts("))+";annualFactorView");
function checkedYears(edit) {
  const current=fiscal(2026),previous=fiscal(2025);
  edit(current,previous);
  return annualReceipts({cik:"0000789019",history:[current,previous]},"2026-08-02");
}
for(const patch of [{cik:"320193"},{cik:["789019"]},{currency:"GBP"},{unit:"EUR"},
    {end:"2026-06-29"},{start:"2026-04-01"},{form:"10-Q"},{taxonomy:"ifrs-full"},{tag:"Assets"}]) {
  const checked=checkedYears(r=>Object.assign(r.evidence.operating_cash,patch));
  const line=checked[0].lines.find(r=>r.key==="operating_cash");
  assert.equal(line.value,null);
  assert.equal(line.url,undefined);
  assert.equal(checked[0].calculations[0].value,null);
  assert.equal(factors(checked,"2026-06-30","2026-08-02")[0].conversion,null);
  const comparison=filedComparison(checked,0,"Cash");
  assert.equal(comparison[0].reason,"Incompatible receipt");
  assert.equal(comparison[0].a,null);
  assert.equal(comparison[0].b,30);
  assert.equal(comparison[0].delta,null);
  const [amounts,receipts]=sheets(checked,0,comparison,"0000789019","2026-08-02");
  assert.equal(amounts.rows[0][4],null);
  assert.equal(receipts.rows.filter(r=>r[4]==="operating_cash").length,1);
  const row=statementMixExport(statementMix(checked,0),"0000789019","2026-08-02")
    .find(r=>r[3]==="operating_cash");
  assert.equal(row[9],null);
  assert.equal(row[12],null);
}
const openingMismatch=checkedYears((_,p)=>p.evidence.assets.unit="EUR");
assert.equal(openingMismatch[0].calculations[1].value,null);
assert.equal(openingMismatch[0].calculations[2].value,40);
const mixed=checkedYears(r=>r.evidence.capex.accession="0001193125-26-000004");
assert.equal(mixed[0].calculations[0].value,null);
assert.equal(mixed[0].lines.find(r=>r.key==="capex").value,10);
assert.equal(factors(mixed,"2026-06-30","2026-08-02")[0].fcf,null);
assert.equal(factors(mixed,"2026-06-30","2026-08-02")[0].conversion,150);
const otherStart=checkedYears(r=>{
  r.evidence.operating_cash.start="2025-07-01";
  r.evidence.capex.start="2025-07-02";
});
assert.equal(otherStart[0].calculations[0].value,null);
const good=checkedYears(r=>Object.assign(r.evidence.operating_cash,{
  cik:789019,form:"10-K/A",unit:"USD",taxonomy:"us-gaap",start:"2025-07-01",end:"2026-06-30"
}));
assert.equal(good[0].calculations[0].value,20);
console.log("Contradictory annual receipts withheld across statements, ratios, factors and exports");
