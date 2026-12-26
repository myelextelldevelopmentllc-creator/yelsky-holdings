// SEC annual statement publication, comparison views, and workbook share one contract.
const {test} = require("node:test");
const {strict:assert} = require("node:assert");
const fs = require("node:fs"), vm = require("node:vm");
const {annualReceipts,financialSections} = vm.runInNewContext(
  ["workbench","valuation"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n")+
  ";({annualReceipts,financialSections})",{TextEncoder,report:{as_of:"2026-12-25",sec_issuers:true}});
const cik="0000789019", accession="0001193125-26-323660";
const index="https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/"+accession+"-index.htm";
const metadata={
  member_sha256:"a".repeat(64), url:"https://data.sec.gov/api/xbrl/companyfacts/CIK"+cik+".json",
  event:"response_retrieved", recorded_at_utc:"2026-12-25T16:34:59.522004+00:00",
  fields:["operating_cash","capex"]
};
function checked(edit=()=>{},cutoff="2026-12-25"){
  const h={cik,period_end:"2026-06-30",period_starts:{},values:{},evidence:{},
    annual_sources:[structuredClone(metadata)]};
  for(const [key,tag,amount] of [
    ["operating_cash","NetCashProvidedByUsedInOperatingActivities",182935],
    ["capex","PaymentsToAcquirePropertyPlantAndEquipment",115948],["assets","Assets",758376]]){
    h.values[key]=amount*1e6;
    h.evidence[key]={tag,accession,cik,end:h.period_end,value:h.values[key],filed:"2026-07-29",
      form:"10-K",currency:"USD",unit:"USD",taxonomy:"us-gaap"};
    if(key!=="assets") h.evidence[key].start=h.period_starts[key]="2025-07-01";
  }
  h.values.free_cash_flow=66987000000;
  edit(h,h.evidence.capex,h.annual_sources[0]);
  const row={cik,history:[h]}, before=JSON.stringify(row);
  const year=annualReceipts(row,cutoff)[0], sections=financialSections(row,{},null,"proxy",false,false,cutoff);
  assert.equal(before,JSON.stringify(row));
  return {line:k=>year.lines.find(x=>x.key===k), sources:sections.at(-1).rows,
    value:k=>sections.slice(0,3).flatMap(s=>s.rows).find(x=>x.cells[0].startsWith(k)).cells[1].v};
}
test("MSFT 2026 10-K · fiscal start, legal CIK, filing-agent accession and retrieved evidence",()=>{
  const data=checked(), r=data.line("capex");
  assert.equal(r.url,index);
  assert.equal(data.value("Free cash"),66987000000);
  assert.equal(data.line("assets").origin,null);
  assert.deepEqual(Array.from(data.sources.find(x=>x[0]==="capex")).slice(5),[index,"10-K",
    "2025-07-01","USD","us-gaap",cik,metadata.event,metadata.recorded_at_utc,metadata.member_sha256]);
  assert.equal(checked(()=>{},"2026-07-29").line("assets").value,null);
  assert.equal(checked(()=>{},"2026-07-30").line("assets").value,758376000000);
});
test("reject incomplete or contradictory identity, unit, form, value, tag and eligibility",()=>{
  const changes=Object.keys({cik:0,value:0,start:0,end:0,taxonomy:0,unit:0,currency:0,form:0,accession:0,tag:0,filed:0})
    .flatMap(key=>[(h,e)=>delete e[key],(h,e)=>e[key]=null]);
  for(const bad of [{value:115948},{value:"115948000000"},{form:"10-Q"},{tag:"InventedTag"},
    {tag:"Assets"},{taxonomy:"ifrs-full"},{currency:"CAD"},{cik:"0000320193"},
    {end:"2026-06-29"},{start:"2025-07-02"},{filed:"2026-12-25"},{unit:"shares"}])
    changes.push((h,e)=>Object.assign(e,bad));
  changes.push(h=>h.annual_exclusions={capex:"conflicting_annual_observations"},
    h=>h.values.capex=123,h=>delete h.period_starts.capex);
  for(const edit of changes){
    const r=checked(edit);
    assert.equal(r.value("Operating cash"),182935000000);
    assert.equal(r.value("Capital expenditure"),null);
    assert.equal(r.value("Free cash"),null);
    assert.equal(r.line("capex").url,undefined);
    assert.equal(r.sources.some(x=>x[0]==="capex"),false);
  }
});
test("instant metrics cannot acquire duration starts",()=>{
  for(const edit of [h=>h.evidence.assets.start="2025-07-01",h=>h.period_starts.assets=null]){
    const r=checked(edit);
    assert.equal(r.value("Total assets"),null);
    assert.equal(r.value("Free cash"),66987000000);
  }
});
test("ignore invalid processing metadata without losing the independently reported amount",()=>{
  for(const patch of [
    {url:metadata.url+"?private=PRIVATE_SENTINEL"}, {event:"member_extracted"}, {member_sha256:"A".repeat(64)},
    {fields:["assets"]}, {url:metadata.url.replace(cik,"0000320193")}, {recorded_at_utc:"2026-02-30T00:00:00+00:00"},
    {recorded_at_utc:"2026-07-27T00:00:00+00:00"}, {recorded_at_utc:"2026-08-01T24:00:00+00:00"}]){
    const r=checked((h,e,s)=>Object.assign(s,patch));
    assert.equal(r.line("capex").origin,null);
    assert.equal(r.value("Free cash"),66987000000);
    assert(!JSON.stringify(r.sources).includes("PRIVATE_SENTINEL"));
  }
  assert.equal(checked(h=>h.annual_sources.push(metadata)).line("capex").origin,null);
});
test("a malformed current receipt does not change how unrelated older evidence is read",()=>{
  const r=checked(h=>{
    h.evidence.operating_cash={tag:h.evidence.operating_cash.tag,accession,filed:"2026-07-29"};
    h.evidence.capex.value=10;
  });
  assert.equal(r.value("Operating cash"),182935000000);
  assert.equal(r.value("Capital expenditure"),null);
  assert.equal(r.value("Free cash"),null);
});
