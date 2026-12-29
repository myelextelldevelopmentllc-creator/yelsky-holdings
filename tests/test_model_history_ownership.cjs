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
