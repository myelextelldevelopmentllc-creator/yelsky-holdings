// Offline. Run after applying annual-form-order.patch to 00766d38.
// Pass the archived SEC site directory as the only argument.
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const assert=require("node:assert/strict");
const folder=process.argv[2];
const load=f=>JSON.parse(fs.readFileSync(path.join(folder,f)));
const report={...load("refresh.json"),sec_issuers:true};
assert.equal(report.snapshot_id,"0e7ca77d0a48fdbe0ce7828f77011b116632c1de150076119aa0b0bf0b57ae16");
const cik="0000789019", row=load("index-data/chunk-0011.json").rows.find(r=>r.ticker==="MSFT");
assert.equal(row.cik,cik);
const original=load(row.history_path);
assert.equal(original.history[0].values.net_income,133749000000);
const src=["model_suite","valuation","terminal","funnel"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n");
let packet;
const api=vm.runInNewContext(src+";({verifiedAnnualHistory,annualDiagnostics,issuerAccounts,issuerReturnDrivers,annualReceipts})",
  {report,TextEncoder,fetch:async url=>{
    assert.equal(url,row.history_path);
    return {ok:true,json:async()=>packet};
  }});
async function check(scope,edit,hold) {
  const issuer=structuredClone(row);
  packet=structuredClone(original);
  const y=packet.history[0], gross=y.evidence.gross_profit;
  assert.equal(gross.accession,y.evidence.net_income.accession);
  y.evidence.net_income.form="10-K";
  if(scope!=="summary") Object.assign(gross,edit);
  if(scope!=="packet") Object.assign(issuer.evidence.gross_profit,edit);
  const before=JSON.stringify([packet,issuer]);
  const p=await api.verifiedAnnualHistory(issuer);
  const results=[p];
  if(scope!=="summary") results.push(packet);
  for(const source of results){
    const disputed=hold && !Object.keys(source.history[0].evidence).length;
    // The legacy packet requires a shared line as proof of issuer identity.
    // With no surviving receipt, a second owner check must refuse it.
    if(disputed) assert.throws(()=>api.issuerAccounts(issuer,source,report.as_of),/Issuer history does not match/);
    const years=disputed?api.annualReceipts({cik,history:source.history},report.as_of):
      api.issuerAccounts(issuer,source,report.as_of).years;
    const ix=years.findIndex(a=>a.period===row.period_end);
    const roe=ix<0?null:api.issuerReturnDrivers(years)[ix]?.roe;
    const d=api.annualDiagnostics(source.history.slice(0,3),report.as_of,"",null,false,cik);
    const numbers=[roe,d.values[7][1],d.values[3][1],d.cashChecks[6].now.value];
    if(hold) assert.ok(numbers.every(n=>n==null),JSON.stringify({scope,edit,numbers}));
    else assert.ok(numbers.every(Number.isFinite),JSON.stringify({scope,edit,numbers}));
    assert.ok(years.some(a=>a.period===packet.history[3].period_end &&
      a.lines.some(l=>l.key==="net_income" && l.value===packet.history[3].values.net_income)));
  }
  assert.equal(JSON.stringify([packet,issuer]),before);
}
(async()=>{
  let count=0;
  for(const scope of ["packet","summary","both"]) {
    for(const change of [{},{tag:"BadTag"},{unit:"EUR"},{currency:"GBP"},{taxonomy:"ifrs"},{start:"1990-01-01"}]){
      await check(scope,{form:"10-K/A",...change},true);count++;
    }
    await check(scope,{form:"10-K"},false);count++;
    await check(scope,{form:"10-K/A",accession:"0001193125-26-000004"},false);count++;
  }
  console.log(JSON.stringify({count,failed:0}));
})().catch(e=>{console.error(e);process.exitCode=1;});
