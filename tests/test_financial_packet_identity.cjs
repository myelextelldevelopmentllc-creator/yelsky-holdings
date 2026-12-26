// Exercise the exact reader shared by charts, peer comparisons and Models.
const assert=require("node:assert/strict"), fs=require("node:fs"), test=require("node:test"), vm=require("node:vm");
const source=fs.readFileSync("research/terminal.js","utf8");
const row={cik:"0000789019",history_path:"index-financials/0000789019.json"};
const report={snapshot_id:"published",as_of:"2026-11-17",financial_history_root:"index-financials"};
const current={snapshot_id:report.snapshot_id,as_of:report.as_of,cik:row.cik,history:[
  {period_end:"2026-06-30",values:{revenue:1},evidence:{revenue:{cik:789019}}}
]};
function reader(reply=current,settings=report,ok=true) {
  const requests=[];
  const api=vm.runInNewContext(source+";({annualPacketOwner,verifiedAnnualHistory,annualHistoryPath})",{
    report:settings,fetch:async(path,options)=>{
      requests.push({path,options});
      return {ok,json:async()=>reply};
    }
  });
  return {...api,requests};
}
test("published histories require a bound issuer, snapshot, date and exact local path",async()=>{
  const api=reader();
  for(const history_path of ["index-financials/0000320193.json","../index-financials/0000789019.json",
                            row.history_path+"?legacy","https://other.invalid/"+row.history_path])
    await assert.rejects(api.verifiedAnnualHistory({...row,history_path}),/No published/);
  assert.equal(api.requests.length,0);
  assert.equal(await api.verifiedAnnualHistory(row),current);
  assert.equal(api.requests.length,1);
  assert.equal(api.requests[0].path,row.history_path);
  assert.equal(api.requests[0].options.credentials,"omit");
  assert.equal(api.requests[0].options.mode,"same-origin");
  assert.equal(api.requests[0].options.redirect,"error");
  for(const patch of [{cik:"0000320193"},{cik:789019},{cik:null},{cik:undefined},
      {as_of:"2026-11-16"},{snapshot_id:"old"},{history:null},{history:[null]},
      {history:[{cik:"0000320193"}]},{history:[{evidence:{revenue:{cik:320193}}}]}])
    await assert.rejects(reader({...current,...patch}).verifiedAnnualHistory(row),/issuer and snapshot/);
  await assert.rejects(reader(current,report,false).verifiedAnnualHistory(row),/unavailable/);
});
test("a named report uses its own directory and old publications retain their original rules",async()=>{
  const custom=reader(current,{...report,financial_history_root:"statements-financials"});
  assert.equal(custom.annualHistoryPath(row),null);
  assert.equal(await custom.verifiedAnnualHistory({...row,history_path:"statements-financials/"+row.cik+".json"}),current);
  const old={...report};delete old.financial_history_root;
  const legacy={...current};delete legacy.cik;
  assert.equal(await reader(legacy,old).verifiedAnnualHistory(row),legacy);
  assert.equal(reader(current,old).annualPacketOwner(row,{...legacy,cik:"0000320193"}),false);
  assert.equal(reader(current,report).annualPacketOwner(row,legacy),false);
  for(const root of ["../x-financials","https://other.invalid/x-financials","x?y-financials","x%2f-financials"]){
    const restricted=reader(current,{...report,financial_history_root:root});
    assert.equal(restricted.annualHistoryPath({...row,history_path:root+"/"+row.cik+".json"}),null);
  }
});
test("ordinary loads require the precise publication even for the same ticker map and date",async()=>{
  const id="7".repeat(32), newer="8".repeat(32);
  const settings={...report,data_build_id:id,financial_build_id:id};
  const packet={...current,build_id:id};
  const owner=reader(packet,settings);
  assert.equal(await owner.verifiedAnnualHistory(row),packet);
  for(const build_id of [undefined,null,newer,"NEW",7,[id]]){
    const altered={...packet,build_id};
    await assert.rejects(reader(altered,settings).verifiedAnnualHistory(row),/issuer and snapshot/);
    assert.equal(owner.annualPacketOwner(row,altered,{comparison:true}),build_id===newer);
  }
  for(const config of [{data_build_id:newer},{financial_build_id:null},{financial_build_id:undefined},
      {financial_history_root:undefined}]){
    assert.equal(reader(packet,{...settings,...config}).annualPacketOwner(row,packet),false);
  }
  assert.equal(owner.annualPacketOwner(row,{...packet,cik:"0000320193",build_id:newer},{comparison:true}),false);
});
