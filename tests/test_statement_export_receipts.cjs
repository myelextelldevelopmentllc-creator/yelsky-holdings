// The browser's statement table and formatted workbook share financialSections.
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const ctx=vm.createContext({TextEncoder,report:{sec_issuers:1,as_of:"2026-12-19"}});
const sections=vm.runInContext(["workbench","valuation"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n")+
  ";financialSections",ctx);
const cik="0000789019",date="2026-06-30";
const tags={revenue:"Revenues",assets:"Assets",operating_cash:"NetCashProvidedByUsedInOperatingActivities",
  capex:"PaymentsToAcquirePropertyPlantAndEquipment",liabilities:"Liabilities",equity:"StockholdersEquity"};
function read(edit=()=>{},cut=ctx.report.as_of) {
  const period={period_end:date,values:{revenue:331839,assets:758376,operating_cash:182935,capex:115948,
    free_cash_flow:66987,liabilities:300000,equity:458376},evidence:{}};
  for(const [k,tag] of Object.entries(tags))
    period.evidence[k]={tag,accession:"0001193125-26-323660",filed:"2026-07-29"};
  edit(period);
  const original=JSON.stringify(period);
  const row={cik,history:[period],model:{warnings:[]}};
  const packet=sections(row,{},null,"proxy",false,false,cut);
  assert.equal(JSON.stringify(period),original);
  return {value:name=>packet.slice(0,3).flatMap(s=>s.rows).find(r=>r.cells[0].startsWith(name)).cells[1].v,
    sources:JSON.stringify(packet.find(s=>s.title.includes("Sources")))};
}
assert.equal(read().value("Revenue"),331839);
assert.equal(read().value("Free cash"),66987);
assert.equal(read().value("Assets −"),0);
for(const patch of [{unit:"shares"},{currency:"EUR"},{filed:"2026-12-19"},{form:"10-Q"},
  {accession:"invalid"},{cik:"0000320193"},{tag:"WrongTag"},{end:"2026-06-29"}]){
  const t=read(y=>Object.assign(y.evidence.operating_cash,patch));
  assert.equal(t.value("Operating cash"),null);
  assert.equal(t.value("Free cash"),null);
  assert.equal(t.value("Capital expenditure"),115948);
  assert.equal(read(y=>Object.assign(y.evidence.revenue,patch)).value("Revenue"),null);
}
const wrong=read(y=>y.evidence.assets.unit="shares");
assert.equal(wrong.value("Total assets"),null);
assert.ok(!wrong.sources.includes('"Assets"'));
assert.ok(wrong.sources.includes('"Revenues"'));
assert.equal(wrong.value("Assets −"),null);
const mixed=read(y=>y.evidence.capex.accession="0001193125-26-323661");
assert.equal(mixed.value("Capital expenditure"),115948);
assert.equal(mixed.value("Free cash"),null);
assert.equal(read(y=>y.values.free_cash_flow=1).value("Free cash"),null);
assert.equal(read(y=>y.values.capex=-1).value("Free cash"),null);
assert.equal(read(y=>y.period_starts={operating_cash:"2025-07-01",capex:"2025-07-02"}).value("Free cash"),null);
assert.equal(read(y=>y.evidence.operating_cash.filed="2026-12-19","2027-01-01").value("Operating cash"),null);
assert.equal(read(()=>{},"2026-07-29").value("Revenue"),null);
assert.equal(read(()=>{},"2026-07-30").value("Revenue"),331839);
console.log("Statement and workbook inputs respect source cutoffs, units, US GAAP tags, identities and cash pair coherence");
