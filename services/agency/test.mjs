import assert from "node:assert/strict";
import service,{electricity,trade} from "./worker.mjs";
const token="a".repeat(64);
const now=new Date("2026-11-01");
const row={stateid:"US",sectorid:"RES",period:"2026-08",price:"17.55","price-units":"cents per kilowatthour"};
const data=(...rows)=>({response:{data:rows}});
assert.deepEqual(electricity(data(row,{...row,period:"2026-01"},{...row,stateid:"CA"}),now),[["2026-01",17.55],["2026-08",17.55]]);
for(const change of [{"price-units":undefined},{"price-units":"dollars per megawatthour"},{period:"2027-04"},{period:"2026-13"},{price:false},{price:"broken"},{price:0},{period:"2023-10"}])
  assert.throws(()=>electricity(data({...row,...change}),now));
assert.throws(()=>electricity(data(row,row),now));
const record={IndicatorCode:"ITS_MTV_AX",ReportingEconomyCode:"000",Year:2023,Value:50};
assert.ok(trade({Dataset:[record]}));
assert.ok(!trade([{...record,IndicatorCode:"other"}]));
assert.ok(trade([{indicatorCode:"ITS_MTV_AX",reportingEconomyCode:0,year:"2023",value:"35.50"}]));
for(const change of [{ReportingEconomyCode:""},{ReportingEconomyCode:false},{ReportingEconomyCode:"840"},
  {Year:2024},{Year:"2023.0"},{Value:true},{Value:"Infinity"},{Value:0},{Value:[123]}])
  assert.ok(!trade([{...record,...change}]));
assert.throws(()=>trade(Array(6).fill(record)));
const job={token,expires:Date.now()+90000,eia:"powerKey",wto:"tradeKey"};
const check=(access,vars=job,path="/refresh")=>service.fetch(new Request("https://example.org"+path,
  {method:"POST",headers:{Authorization:"Bearer "+access}}),{AGENCY_JOB:JSON.stringify(vars)});
let calls=0;
globalThis.fetch=async (url,init)=>{
  calls++;
  assert.equal(init.redirect,"manual");
  if(url.host==="api.eia.gov") {
    assert.equal(url.searchParams.get("api_key"),job.eia);
    assert.equal(init.headers["Ocp-Apim-Subscription-Key"],undefined);
    return Response.json(data({...row,period:new Date().toISOString().slice(0,7)}));
  }
  assert.equal(url.host,"api.wto.org");
  assert.equal(init.headers["Ocp-Apim-Subscription-Key"],job.wto);
  assert.equal(url.href.includes(job.wto),false);
  assert.deepEqual(Object.fromEntries(url.searchParams),{i:"ITS_MTV_AX",r:"000",ps:"2023",
    fmt:"json",mode:"full",lang:"1",meta:"false",pc:"TO",max:"5"});
  assert.equal(url.searchParams.has("api_key"),false);
  return Response.json([record]);
};
assert.equal((await check("bad")).status,403);
assert.equal((await check(token,{...job,expires:1})).status,403);
assert.equal((await check(token,job,"/refresh?url=bad")).status,403);
assert.equal(calls,0);
const result=await (await check(token)).json();
assert.equal(result.EIA.status,"series");
assert.deepEqual(result.WTO,{status:"sample"});
assert.equal(calls,2);
const wtoOnly=await (await check(token,{...job,eia:""})).json();
assert.deepEqual(wtoOnly,{EIA:{status:"absent"},WTO:{status:"sample"}});
assert.equal(calls,3);
globalThis.fetch=async url=>url.host==="api.eia.gov"?
  Response.json(data({...row,period:new Date().toISOString().slice(0,7),"price-units":"USD"})):
  Response.json([{...record,Year:2020}]);
assert.deepEqual(await (await check(token)).json(),{EIA:{status:"schema"},WTO:{status:"check"}});
globalThis.fetch=async()=>new Response("private details",{status:500});
assert.deepEqual(await (await check(token)).json(),{EIA:{status:"500"},WTO:{status:"500"}});
console.log("Agency authorization, fixed destinations, date and unit selection, trade identity and redaction passed");
