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
const monthly={frequency:"monthly",dateFormat:"YYYY-MM",data:[row]};
assert.deepEqual(electricity({response:monthly},now),[["2026-08",17.55]]);
for(const bad of [
  {response:monthly,error:"not authorized"},{response:monthly,errors:["error"]},
  ...[{error:false},{frequency:"annual"},{dateFormat:"YYYY"},{frequency:null},
      {data:Array.from({length:9},(_,i)=>({...row,period:"2026-0"+(i+1)}))}]
    .map(change=>({response:{...monthly,...change}})),
  data({...row,period:["2026-08"]}),data({...row,price:["17.55"]}),
  data({...row,price:{}}),data({...row,price:" "}),data({...row,error:"private"}),
  data(row,null),data(row,[]),data({...row,period:"2025-09"})
]) assert.throws(()=>electricity(bad,now));
const series=Array.from({length:8},(_,i)=>({...row,period:"2026-0"+(8-i),price:10+i}));
assert.deepEqual(electricity(data(...series),now),series.slice(0,6).reverse().map(r=>[r.period,r.price]));
for(const bad of [
  {error:"gateway",Dataset:[record]},{errors:["invalid"],Dataset:[record]},
  [record,{...record,error:"private"}],[record,null],[record,[]],
  [{...record,indicatorCode:"other"}],[{...record,year:2024}],
  [{...record,reportingEconomyCode:"840"}],[{...record,value:0}]
]) assert.throws(()=>trade(bad));
assert.ok(trade([{...record,indicatorCode:record.IndicatorCode,year:record.Year}]));
assert.ok(trade([{...record,Year:2022},record]));
for(const key of ["Error","ERROR","Errors","eRrOrS"]) {
  assert.throws(()=>trade({Dataset:[record],[key]:{}}));
  assert.throws(()=>trade([record,{[key]:false}]));
  assert.throws(()=>electricity({response:monthly,[key]:"unavailable"},now));
  assert.throws(()=>electricity(data({...row,[key]:null}),now));
}
for(const other of [record,{...record,Value:90},{...record,Value:null},{...record,Value:""},
  {indicatorCode:"ITS_MTV_AX",reportingEconomyCode:0,year:"2023",value:"12"}]) {
  assert.throws(()=>trade([record,other]));
  assert.throws(()=>trade([other,record]));
}
assert.throws(()=>trade([{...record,YEAR:"2025"}]));
for(const alias of ["dataset","DATASET","dataSet","DaTaSeT"]) {
  const other=[{...record,Value:-20}];
  assert.throws(()=>trade({Dataset:[record],[alias]:other}));
  assert.throws(()=>trade({[alias]:other,Dataset:[record]}));
}
for(const stateDescription of ["United States","U.S. Total","US"]) {
  const point={...row,stateDescription,sectorName:"residential"};
  assert.deepEqual(electricity(data(point),now),[["2026-08",17.55]]);
}
for(const change of [{stateDescription:"New York"},{sectorName:"Industrial"},{stateDescription:["US"]},
  {stateid:["US"]},{sectorid:["RES"]},{SectorName:"commercial"},{sectorName:null},{price:null}]) {
  assert.throws(()=>electricity(data(row,{...row,...change}),now));
  assert.throws(()=>electricity(data({...row,...change},row),now));
}
for(const key of ["Frequency","dateformat","DATA"])
  assert.throws(()=>electricity({response:{...monthly,[key]:"annual"}},now));
const job={token,expires:Date.now()+90000,eia:"powerKey",wto:"tradeKey"};
const check=(access,vars=job,path="/refresh")=>service.fetch(new Request("https://example.org"+path,
  {method:"POST",headers:{Authorization:"Bearer "+access}}),{AGENCY_JOB:JSON.stringify(vars)});
let calls=0;
globalThis.fetch=async (url,init)=>{
  calls++;
  assert.equal(init.redirect,"manual");
  if(url.host==="api.eia.gov") {
    assert.equal(url.pathname,"/v2/electricity/retail-sales/data/");
    assert.deepEqual(Object.fromEntries(url.searchParams),{
      api_key:job.eia,frequency:"monthly","data[0]":"price","facets[stateid][]":"US",
      "facets[sectorid][]":"RES","sort[0][column]":"period","sort[0][direction]":"desc",length:"8"
    });
    assert.equal(init.headers["Ocp-Apim-Subscription-Key"],undefined);
    return Response.json(data({...row,period:new Date().toISOString().slice(0,7)}));
  }
  assert.equal(url.host,"api.wto.org");
  assert.equal(url.pathname,"/timeseries/v1/data");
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
for(const response of [
  ()=>Response.json({error:"DO NOT RELAY",Dataset:[record],response:monthly}),
  ()=>Response.json({Dataset:[record,{...record,Value:null}],response:{
    data:[{...row,period:new Date().toISOString().slice(0,7),sectorName:"industrial"}]}}),
  ()=>new Response(null,{status:204}),
  ()=>Response.json({response:monthly,Dataset:[record],extra:"x".repeat(262144)}),
  ()=>new Response("not JSON")
]) {
  globalThis.fetch=async()=>response();
  const reply=await check(token);
  assert.equal(reply.headers.get("Cache-Control"),"no-store");
  assert.deepEqual(await reply.json(),{EIA:{status:"schema"},WTO:{status:"schema"}});
}
globalThis.fetch=async()=>{throw Error("DO NOT RELAY");};
assert.deepEqual(await (await check(token)).json(),{EIA:{status:"network"},WTO:{status:"network"}});

// Exercise the raw boundary, before JSON.parse can discard a duplicate key.
const month=new Date().toISOString().slice(0,7);
const valid={response:{data:[{...row,period:month}]},Dataset:[record],
  detail:'"price":0, { } [ ] \\ a quoted "key"',items:[{"a":4},{"a":9}]};
const validText=JSON.stringify(valid);
const rawReply=async payload=>{
  globalThis.fetch=async()=>new Response(payload);
  return (await check(token)).json();
};
assert.deepEqual(await rawReply(validText),{EIA:{status:"series",power:[[month,17.55]]},WTO:{status:"sample"}});
const malformed=[
  validText.replace('"price":','"price" : 20, "price":'),
  validText.replace('"price":','"pr\\u0069ce":20,"price":'),
  validText.replace('"Value":','"Value":-10, "Value":'),
  validText.replace('"Value":','"V\\u0061lue":-10, "Value":'),
  validText.replace('"Dataset":','"Dataset": [], "Dataset":'),
  validText.replace('"response":','"response":null,"response":'),
  validText.replace('"a":4','"a":2,"a":4'),
  validText.replace('"a":4','"a":'+"[".repeat(32)+"1"+"]".repeat(32)),
  new Uint8Array([...new TextEncoder().encode(validText.slice(0,-1)+',"x":"'),255,34,125])
];
for(const text of malformed) {
  assert.notEqual(text,validText);
  assert.deepEqual(await rawReply(text),{EIA:{status:"schema"},WTO:{status:"schema"}});
}
const incomplete={...row,period:"2026-09"};
delete incomplete.price;
assert.throws(()=>electricity(data(row,incomplete),now));
assert.throws(()=>electricity(data({...row,price:"999.99999999999999999"}),now));
assert.deepEqual(electricity(data({...row,price:"999.99"}),now),[["2026-08",999.99]]);
console.log("Agency authorization, fixed destinations, date and unit selection, trade identity and redaction passed");
