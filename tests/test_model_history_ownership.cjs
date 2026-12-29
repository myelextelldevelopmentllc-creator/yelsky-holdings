const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const test = require("node:test");

// Controlled fixtures, not real SEC observations. A filing agent submits
// both issuers' statements. Its own CIK is not an issuer identity.
const cik="0000000101", other="0000000102";
const end="2026-06-30", prior="2025-06-30";
const report={as_of:"2026-12-25",snapshot_id:"archived",sec_issuers:true,rows:[]};
const fact=(filed,sequence)=>({tag:"Revenues",filed,accession:"0001193125-26-"+sequence});
const latest={period_end:end,values:{revenue:110},evidence:{revenue:fact("2026-07-30","000001")}};
const older={period_end:prior,values:{revenue:100},evidence:latest.evidence};
const original={cik,period_end:end,prior_end:prior,ticker:"TST",metrics:latest.values,
  evidence:latest.evidence,history_path:"index-financials/"+cik+".json"};
const packet=history=>({as_of:report.as_of,snapshot_id:report.snapshot_id,history});
const foreign={...older,period_end:"2025-09-30",evidence:{revenue:fact("2026-11-14","000002")}};
const src=["valuation","workbench","terminal","funnel","fmp_research"]
  .map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n");
function create(initial,settings={}) {
  let reply=initial, requests=0;
  const api=vm.createContext({report:{...report,...settings},TextEncoder,Intl,
    $:()=>({replaceChildren(){}}),fetch:async()=>{
      requests++;
      return {ok:true,json:async()=>structuredClone(reply)};
    }});
  vm.runInContext(src,api);
  api.valElement=()=>({});
  api.renderValuationStudio=()=>{};
  return {api,send(next){reply=next;},requests:()=>requests};
}

for (const [description,history] of Object.entries({
  empty:[], partial:[{}], "claims only":[{period_end:end,cik}], duplicate:[latest,latest],
  "out of order":[older,latest], "wrong prior":[latest,foreign],
  "foreign wrapper":[{...foreign,period_end:end},older],
  "foreign legacy receipt":[latest,{...older,evidence:{revenue:{...older.evidence.revenue,cik:other}}}],
  "missing expected comparison":[latest],
})) {
  test("reject "+description+" and refetch on retry",async()=>{
    const row=structuredClone(original);
    const {api,send,requests}=create({...packet(history),cik});
    await api.openValuation(row);
    assert.equal(row.history,undefined);
    assert.match(row.history_warning,/could not be loaded/);
    send(packet([latest,older]));
    await api.openValuation(row);
    assert.equal(requests(),2);
    assert.equal(row.history_warning,null);
    assert.equal(row.history[1].period_end,prior);
    await api.openValuation(row);
    assert.equal(requests(),2);
  });
}
test("no annual summary can have a legitimately empty history",async()=>{
  const row={...original,metrics:{},evidence:{},period_end:null,prior_end:null};
  const {api}=create(packet([]));
  await api.openValuation(row);
  assert.deepEqual(row.history,[]);
  assert.equal(row.history_warning,null);
});
test("an empty cached response cannot disable a later successful retry",async()=>{
  const row={...original,history:[]};
  const {api,requests}=create(packet([latest,older]));
  await api.openValuation(row);
  assert.equal(requests(),1);
  assert.equal(row.history.length,2);
});
test("same fiscal end does not authorize a prior year claimed by another issuer",async()=>{
  const claims={...original,cik:other,evidence:foreign.evidence};
  const data=packet([latest,{...foreign,period_end:prior}]);
  const row=structuredClone(original);
  const {api}=create(data,{rows:[claims]});
  await api.openValuation(row);
  assert.equal(row.history,undefined);
  assert.match(row.history_warning,/could not be loaded/);
  claims.cik=cik;
  await api.openValuation(row);
  assert.equal(row.history.length,2);
});

test("an older year from an unrelated filing cannot borrow the issuer's CIK",async()=>{
  const row=structuredClone(original);
  const alien={...foreign,period_end:"2024-06-30"};
  const {api,send,requests}=create(packet([latest,older,alien]));
  await api.openValuation(row);
  assert.equal(row.history.length,2);
  assert.equal(row.unlinked_model_years,1);
  assert.match(api.annualDetailNotice(row),/DCF withheld/);
  assert.equal(api.dcfRevenueMatches(row,report.as_of,api.reviewedStatementHistory(row,report.as_of)),false);
  const dated={...older,period_end:"2024-06-30"};
  send(packet([latest,older,dated]));
  await api.openValuation(row);
  assert.equal(requests(),2);
  assert.equal(row.history.length,3);
  assert.equal(row.unlinked_model_years,0);
});

test("published identifier fields cannot be stripped from a modern report",async()=>{
  const build_id="b".repeat(32);
  const meta={financial_build_id:build_id,financial_history_root:"index-financials"};
  const annual=h=>({...h,cik,evidence:{revenue:{...h.evidence.revenue,cik}}});
  const modern=[annual(latest),annual(older)];
  for(const mutate of [h=>delete h.cik,h=>delete h.evidence.revenue.cik,
      h=>h.evidence.revenue.cik=other]){
    const invalid=structuredClone(modern);
    mutate(invalid[1]);
    const row=structuredClone(original);
    const {api,send}=create({...packet(invalid),build_id,cik},meta);
    await api.openValuation(row);
    assert.equal(row.history,undefined);
    send({...packet(modern),build_id,cik});
    await api.openValuation(row);
    assert.equal(row.history.length,2);
  }
});

const asset={tag:"Assets",filed:"2026-07-30",accession:"0001193125-26-000001"};
const mixed={...older,values:{assets:900,revenue:70321},evidence:{assets:asset,revenue:foreign.evidence.revenue}};
test("one valid legacy line cannot authorize other years or different filing receipts",async()=>{
  const row=structuredClone(original);
  const {api,send,requests}=create({...packet([latest,mixed]),annual_notes:["unrelated filing"]});
  await api.openValuation(row);
  assert.equal(row.history.length,2);
  assert.equal(row.history[1].values.assets,900);
  assert.equal(row.history[1].values.revenue,undefined);
  assert.equal(row.history[1].evidence.revenue,undefined);
  assert.equal(row.annual_notes,undefined);
  assert.equal(row.unlinked_model_fields,1);
  assert.equal(row.unlinked_model_years,0);
  assert.match(api.annualDetailNotice(row),/DCF withheld/);
  assert.equal(api.dcfRevenueMatches(row,report.as_of,api.reviewedStatementHistory(row)),false);
  assert.ok(!JSON.stringify(api.annualReceipts(row,report.as_of)).includes("70321"));
  send(packet([latest,older]));
  await api.openValuation(row);
  assert.equal(requests(),2);
  assert.equal(row.unlinked_model_fields,0);
  assert.equal(row.history[1].values.revenue,100);
});
test("excluded, unknown and non-USD lines cannot establish ownership",async()=>{
  for(const change of [
    h=>h.annual_exclusions={assets:"segment_only"},
    h=>h.evidence.assets.unit="EUR",
    h=>h.evidence.assets.tag="Unmapped",
    h=>{h.values.unknown=900;h.evidence.unknown=h.evidence.assets;delete h.evidence.assets;}
  ]) {
    const h=structuredClone(mixed);
    change(h);
    const row=structuredClone(original);
    const {api}=create(packet([latest,h]));
    await api.openValuation(row);
    assert.equal(row.history.length,1,String(change));
    assert.equal(row.unlinked_model_years,1);
    assert.ok(!JSON.stringify(row.history).includes("70321"));
  }
});
test("a matching legacy accession cannot excuse a changed latest amount",async()=>{
  const head={...latest,values:{assets:900,revenue:70321},evidence:{assets:asset,...latest.evidence}};
  const row=structuredClone({...original,metrics:{assets:900,...original.metrics},evidence:head.evidence});
  const {api}=create(packet([head,older]));
  await api.openValuation(row);
  assert.equal(row.history[0].values.assets,900);
  assert.equal(row.history[0].values.revenue,undefined);
  assert.equal(row.unlinked_model_fields,1);
});

test("a filing cannot have two publication days even under the same CIK",async()=>{
  const bad=structuredClone(mixed);
  bad.evidence.assets.filed="2026-07-31";
  const row=structuredClone(original);
  const {api}=create(packet([latest,bad]));
  await api.openValuation(row);
  assert.equal(row.history.length,0);
  assert.equal(row.unlinked_model_years,2);
  assert.match(api.annualDetailNotice(row),/DCF withheld/);
});

test("count raw observations before date conflicts strip the entire detail",async()=>{
  const row=structuredClone(original);
  const bad={...older,evidence:{revenue:{...older.evidence.revenue,filing_date:"2026-07-31"}}};
  const {api,send}=create(packet([latest,bad]));
  await api.openValuation(row);
  assert.equal(row.unlinked_model_fields,2);
  assert.equal(row.unlinked_model_years,2);
  assert.match(api.annualDetailNotice(row),/Embedded summary only/);
  assert.equal(api.reviewedStatementHistory(row,report.as_of)[0].values.revenue,undefined);
  send(packet([latest,older]));
  await api.openValuation(row);
  assert.equal(row.unlinked_model_fields,0);
  assert.equal(api.reviewedStatementHistory(row,report.as_of).at(-1).values.revenue,110);
});
test("a missing or failed detail cannot relabel another company's summary receipt",async()=>{
  for (const history_path of [undefined,original.history_path]) {
    const row=structuredClone({...original,history_path,evidence:foreign.evidence});
    const {api}=create(packet([]),{rows:[{cik:other,evidence:foreign.evidence}]});
    await api.openValuation(row);
    const prior=api.reviewedStatementHistory(row,report.as_of)[0];
    assert.equal(prior.values.revenue,undefined);
    assert.equal(prior.evidence.revenue,undefined);
  }
});
test("invalid and future summary periods cannot become statement headers",async()=>{
  for(const period_end of ["2026-02-31",report.as_of,"2027-06-30"]) {
    const row=structuredClone({...original,period_end});
    const {api}=create(packet([]));
    await api.openValuation(row);
    assert.equal(api.reviewedStatementHistory(row,report.as_of).length,0);
  }
});
test("each available identifier on a packet must match the selected listing",async()=>{
  for(const meta of [{ticker:"BAD"},{symbol:"OTHER"},{exchange:"OTHER"}]) {
    const row=structuredClone(original);
    const {api}=create({...packet([latest,older]),...meta});
    await api.openValuation(row);
    assert.equal(row.history,undefined);
    assert.match(row.history_warning,/could not be loaded/);
  }
});
test("missing latest lines and incompatible summary units remain visible as omissions",async()=>{
  for(const fault of ["both","amount","receipt","string","unit"]) {
    const head=structuredClone({...latest,values:{assets:900,...latest.values},evidence:{assets:asset,...latest.evidence}});
    const row=structuredClone({...original,metrics:head.values,evidence:head.evidence});
    if (fault==="unit") row.evidence.assets.unit="EUR";
    if (fault==="string") head.values.assets="900";
    if (fault==="both"||fault==="amount") delete head.values.assets;
    if (fault==="both"||fault==="receipt") delete head.evidence.assets;
    const {api}=create(packet([head,older]));
    await api.openValuation(row);
    assert.equal(row.unlinked_model_fields,1,fault);
    assert.equal(row.history[0].values.assets,undefined);
    assert.equal(row.history[0].values.revenue,110);
    assert.match(api.annualDetailNotice(row),/DCF withheld/);
  }
});
