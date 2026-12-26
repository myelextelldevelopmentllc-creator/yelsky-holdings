// Local contract checks only. No API credentials or external requests.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {ukRegistry} from "../cloudflare/company-register.mjs";

function at(date="2026-12-26T13:00:00Z") {
  class Clock extends Date {static now(){return Date.parse(date);}}
  return runInNewContext(readFileSync("research/uk_screen.js","utf8")+";UKScreen",{Date:Clock,Intl});
}
const uk=at(), through="2026-12-26", id="00243011";
const profile={company_number:id,company_name:"TESCO HOLDINGS LIMITED",company_status:"active",
  type:"ltd",date_of_creation:"1929-10-16",links:{self:"/company/"+id,charges:"/company/"+id+"/charges"},
  accounts:{last_accounts:{period_end_on:"2026-02-28",type:"full"}},
  registered_office_address:{line:"PRIVATE"},officers:"PRIVATE"};
const url="/company/"+id+"/charges/";
const charge={links:[{self:url+"kKyS4LY1x5UO6H0FxyFcgu_6sYg"}],
  created_on:"1981-08-07",delivered_on:"1981-08-13",status:"outstanding",
  persons_entitled:[{name:"PRIVATE"}],particulars:{description:"PRIVATE"}};

async function receipt(action,payload,expected=200,media="application/json") {
  const original=globalThis.fetch;
  let calls=0;
  globalThis.fetch=async (target,init)=>{
    calls++;
    assert.equal(new URL(target).origin,"https://api.company-information.service.gov.uk");
    assert.equal(init.redirect,"manual");
    assert.equal(init.cache,"no-store");
    return new Response(typeof payload==="string"?payload:JSON.stringify(payload),
      {headers:{"Content-Type":media}});
  };
  try {
    const req=new Request("https://example.invalid/uk-register",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({action,value:action==="search"?"TESCO":id})});
    const res=await ukRegistry(req,{COMPANIES_HOUSE_API_KEY:"offline-fixture"},{},s=>new Response(null,{status:s}));
    assert.equal(calls,1);
    assert.equal(res.status,expected);
    const raw=await res.text();
    assert.doesNotMatch(raw,/PRIVATE|offline-fixture|kKyS4|links|persons_entitled|charge_code/);
    if(expected===200) return JSON.parse(raw);
    assert.equal(raw,"");
  } finally { globalThis.fetch=original; }
}

test("lookup is issuer-specific, as-of bounded and separate from private-screen eligibility",()=>{
  const current=uk.reviewedLookup(through,"search","  Tesco ");
  assert.equal(current.date,through);
  assert.deepEqual(Array.from(current.matches,c=>c.id),["00243011","00445790"]);
  const [holding,plc]=current.matches;
  assert.equal(holding.eligible,true);
  assert.equal(holding.accounts,"2026-02-28");
  assert.equal(holding.filed,"2026-10-26");
  assert.equal(holding.charges,14);
  assert.equal(holding.selected,3);
  assert.equal(plc.eligible,false);
  assert.equal(plc.charges,null);
  assert.equal(plc.filed,null);
  assert.equal(uk.reviewedLookup(through,"profile","00445790").matches[0].name,"TESCO PLC");
  assert.equal(uk.reviewedLookup(through,"profile","NI656008").matches[0].dissolved,"2024-03-12");
  assert.equal(uk.reviewedLookup(through,"profile","SC886053").matches[0].accounts,null);
  assert.equal(uk.reviewedLookup("2026-12-25","search","Tesco").matches.length,0);
  assert.equal(uk.reviewedLookup("2026-12-19","search","Pink"),null);
  assert.equal(uk.reviewedLookup("2026-12-25","profile","08375332").matches[0].selected,6);
  assert.equal(at("2026-12-25T23:59:59Z").reviewedLookup(through,"search","Tesco").matches.length,0);
  assert.throws(()=>uk.reviewedLookup(through,"profile","445790"));
  assert.throws(()=>uk.reviewedLookup(through,"profile",445790));
  assert.throws(()=>uk.reviewedLookup(through,"other",id));
  assert.throws(()=>uk.reviewedLookup(through,"search"," "));
});

test("company profile, search and charges agree with every supplied register number",async()=>{
  const result=await receipt("profile",profile);
  assert.equal(result.profile.accountsTo,"2026-02-28");
  assert.equal(result.profile.lastAccounts,"");
  await receipt("profile",{...profile,links:{self:"/company/00445790"}},502);
  await receipt("profile",{...profile,links:{charges:"/company/00445790/charges"}},502);
  await receipt("profile",{...profile,links:{self:"https://example.invalid/company/"+id}},502);
  await receipt("profile",{...profile,links:{self:"https://api.company-information.service.gov.uk/company/"+id}});
  await receipt("search",{items:[profile]});
  await receipt("search",{items:[{...profile,links:{self:"/company/00445790"}}]},502);
  await receipt("search",{items:[profile,profile]},502);
  await receipt("charges",{items:[charge],total_count:14});
  await receipt("charges",{items:[{...charge,links:{self:url+"Xz-0_"}}],total_count:14});
  for(const self of ["/company/00445790/charges/key",url+"id?wrong",url+"..",url+"id/next",url+"%2e","",{}]){
    await receipt("charges",{items:[{...charge,links:[{self}]}],total_count:14},502);
  }
  await receipt("charges",{items:[charge,charge],total_count:2},502);
  await receipt("charges",{company_number:"00445790",items:[charge],total_count:14},502);
});

test("wrong media, repeated keys, non-scalar or malformed dates cannot turn into fresh evidence",async()=>{
  await receipt("profile",profile,502,"text/html");
  await receipt("profile",'{"company_number":"00445790","company_\\u006eumber":"00243011","company_name":"PRIVATE"}',502);
  await receipt("charges",'{"items":[{"charge_number":1,"charge_number":2}],"total_count":1}',502);
  for(const bad of [["2026-02-28"],"2026-02-29","2026-01-01T00:00:00Z",{}]){
    await receipt("profile",{...profile,accounts:{last_accounts:{period_end_on:bad}}},502);
    await receipt("charges",{items:[{...charge,created_on:bad}],total_count:1},502);
  }
  await receipt("profile",{...profile,company_name:'Quoted " string and } [ : \\.'});
  const link={self:"/company/"+id};
  await receipt("search",{items:[{...profile,links:link},{...profile,links:{self:"/company/00445790"},company_number:"00445790"}]});
});

test("empty search must agree with explicit totals when items are absent",async()=>{
  const empty={kind:"search#companies",start_index:0,items_per_page:10,total_results:0};
  assert.deepEqual((await receipt("search",empty)).matches,[]);
  assert.deepEqual((await receipt("search",{items:[]})).matches,[]);
  for (const bad of [{},{...empty,items:null},{...empty,items:[profile]},{total_results:1},
    {items:[],total_results:1},{items:[profile],total_results:"1"},{items:[],total_results:-1}])
    await receipt("search",bad,502);
});

test("conflicting, repeated or malformed charge references cannot be counted twice",async()=>{
  const record={...charge,id:"aa",charge_number:1,charge_code:id+"0001",links:[{self:url+"aa"}]};
  const second={...record,id:"bb",charge_number:2,charge_code:id+"0002",links:undefined};
  const ok=await receipt("charges",{items:[record,second],total_count:2});
  assert.equal(ok.charges.length,2);
  assert.equal(ok.charges[0].id,undefined);
  for(const rows of [[{...record,id:"bb"}],[{...record,id:["aa"]}],
    [{...record,links:[{self:url+"aa"},{self:url+"bb"}]}],
    [record,{...second,id:"aa"}],[{...record,id:undefined},{...second,id:"aa"}],
    [record,{...second,charge_number:1}],[record,{...second,charge_code:"0024 3011 0001"}],
    [{...record,links:undefined},{...second,id:"aa"}],[{...record,charge_number:0}]])
    await receipt("charges",{items:rows,total_count:rows.length},502);
});

test("missing charge totals remain unknown and partial from the Worker through the UI",async()=>{
  for(const items of [[],[charge]]) {
    const packet=await receipt("charges",{items});
    assert.equal(packet.total,null);
    packet.checked=Date.parse("2026-12-26T12:00:00Z");
    const reviewed=uk.chargesPacket(packet,id);
    assert.equal(reviewed.evidence.partial,true);
    assert.equal(reviewed.total,null);
    assert.equal(reviewed.charges.length,items.length);
    assert.throws(()=>uk.chargesPacket({...packet,total:undefined},id));
  }
  for(const total_count of [null,false,1.1,"1",-1])
    await receipt("charges",{items:[charge],total_count},502);
});
