const assert=require("node:assert/strict");
const fs=require("node:fs"), vm=require("node:vm");
const source=name=>fs.readFileSync("research/"+name+".js","utf8");
const day="2026-12-20", stamp="2026-12-19T07:30:12.000765+00:00";
const issuer={ticker:"ABC",cik:"0000000007",exchange:"NYSE",period_end:"2026-09-30",
  metrics:{revenue:55e6,total_assets:71e6,assets:71e6}};
const record={symbol:"ABC",date:issuer.period_end,currency:"USD",values:{revenue:60e6}};
const packet=rows=>({status:"available",retrieved_at_utc:stamp,rows});
const entry=packet([record]);
const income="income-statement", balance="balance-sheet-statement", cash="cash-flow-statement", shares="shares-float";
function element(tag,textContent) {
  return {tag,textContent,children:[],append(...nodes){this.children.push(...nodes);},
    setAttribute(){},replaceChildren(...nodes){this.children=nodes;}};
}
const api=vm.runInNewContext(source("valuation")+"\n"+source("fmp_research")+
  "\nvar document=doc; ({statementProviderSnapshot,renderExtendedResearch,financialWorkbook})",
  {doc:{createElement:element},TextEncoder,report:{as_of:day},action:element,line:element});
const read=(data=entry,endpoint=income,asOf=day)=>api.statementProviderSnapshot(endpoint,data,issuer,asOf);
assert.equal(read().rows[0].values.revenue,60e6);
assert.equal(read({...entry,retrieved_at_utc:"2026-12-20T23:59:59Z"}).rows.length,1);
assert.equal(read(entry,income,"2026-12-18").rows.length,0);
assert.equal(read(entry,income,"2026-02-29").rows.length,0);
for (const retrieved_at_utc of [null,false,stamp.slice(0,19),"2026-12-21T00:00:00Z",
    "2026-02-29T00:00:00Z","2026-12-19T24:00:00Z","2026-12-19T13:29:00-07:00"])
  assert.equal(read({...entry,retrieved_at_utc}).rows.length,0);
for (const status of ["failed","access_denied","rate_limited","stale","empty",null,"unexpected raw message"])
  assert.equal(read({...entry,status}).rows.length,0);
for (const patch of [{symbol:"DEF"},{cik:"0000000031"},{rows:{}},{rows:Array(11).fill(record)}])
  assert.equal(read({...entry,...patch}).rows.length,0);
for (const patch of [{symbol:"DEF"},{symbol:null},{cik:"0000000031"},{ticker:"DEF"},{exchange:"Other"},
    {date:"2026-12-20"},{date:"2026-02-29"},{date:"2026-11-9"},{currency:"="},{currency:null},
    {values:null},{values:[]},{values:{totalAssets:99}},...[true,0/0,Infinity,1e18,"4321",null]
      .map(revenue=>({values:{revenue}}))])
  assert.equal(read(packet([{...record,...patch}])).rows.length,0);
const copy={...record,values:{...record.values}};
assert.equal(read(packet([record,copy])).rows.length,1);
for (const change of [{currency:"EUR"},{values:{revenue:66e6}}]) {
  const result=read(packet([record,{...copy,...change},record]));
  assert.equal(result.rows.length,0);
  assert.equal(result.rejected,3);
}
const floatRow={symbol:"ABC",date:"2026-12-19",currency:null,
  values:{floatShares:8e6,outstandingShares:10e6,freeFloat:80}};
assert.equal(read(packet([floatRow]),shares).rows.length,1);
for (const patch of [{freeFloat:101},{freeFloat:-1},{floatShares:11e6},{floatShares:-1}])
  assert.equal(read(packet([{...floatRow,values:{...floatRow.values,...patch}}]),shares).rows.length,0);
const unknown=read(packet([{...record,currency:null,values:{...record.values,weightedAverageShsOut:7e6}}]));
assert.equal(unknown.rows[0].values.weightedAverageShsOut,7e6);
assert.equal(unknown.rows[0].values.revenue,undefined);

// Exercise the actual table renderer, comparison data and OOXML writer from
// one mixed edition. Neither a filtered cell nor a raw error may reappear.
function render(fmp_research) {
  let sheets;
  const host=element("main");
  api.renderExtendedResearch(host,{...issuer,fmp_research},sections=>{sheets=sections;});
  const xml=Array.from(api.financialWorkbook(sheets,"ABC",day),c=>String.fromCharCode(c)).join("");
  const comparison=sheets.find(s=>s.title.startsWith("Same-period")).rows;
  return {xml,display:JSON.stringify(host),comparison,sheets};
}
const rejected={...record,symbol:"OTHER",values:{revenue:98765e6}};
const input={
  [income]:packet([rejected,{...record,values:{...record.values,wrongField:98765e6}}]),
  [balance]:packet([{...record,currency:"EUR",values:{totalAssets:81e6}}]),
  [cash]:packet([{...record,values:{capitalExpenditure:-3e6,operatingCashFlow:10e6}}]),
  [shares]:packet([floatRow]),
};
const {xml,display,comparison,sheets}=render(input);
assert.equal(sheets.length,6);
assert.equal(comparison[0][1].v,55e6);
assert.equal(comparison[0][2].v,60e6);
assert.equal(comparison[0][3].v,5e6);
assert.equal(comparison[3][1].v,71e6);
assert.equal(comparison[3][2].v,null);
assert.equal(comparison[3][3].v,null);
for (const output of [xml,display]) {
  assert.match(output,/EUR million/);
  assert.match(output,/million shares/);
  assert.match(output,/2026-12-19T07:30:12/);
  assert.doesNotMatch(output,/98765|98,765|OTHER|wrongField/);
}
assert.match(xml,/<v>-3<\/v>/);
assert.match(xml,/<v>0\.8<\/v>/);
assert.equal(input[income].rows[0],rejected);
for (const bad of [packet([rejected]),{...entry,status:"unexpected raw message"},
    {...entry,retrieved_at_utc:"2026-12-21T00:00:00Z"},packet([record,{...record,values:{revenue:98765e6}}])]) {
  const failed=render({[income]:bad});
  assert.equal(failed.sheets.some(s=>s.title==="income statement"),false);
  assert.equal(failed.comparison[0][2].v,null);
  assert.equal(failed.comparison[0][3].v,null);
  assert.doesNotMatch(failed.xml+failed.display,/98765|98,765|OTHER|unexpected raw message|2026-12-21/);
}
console.log("FMP identity, receipt cutoff, conflict, units, comparison and workbook isolation passed.");
