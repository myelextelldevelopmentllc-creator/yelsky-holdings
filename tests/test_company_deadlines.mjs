import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {ukRegistry} from "../cloudflare/company-register.mjs";

const screen=runInNewContext(readFileSync("research/uk_screen.js","utf8")+";UKScreen");
const fixture={company_number:"00445790",company_name:"Example",company_status:"active",
  accounts:{next_accounts:{due_on:"2025-06-30",overdue:true},next_due:"2025-06-30",address:"PRIVATE"},
  confirmation_statement:{next_due:"2025-07-01",overdue:false,officers:"PRIVATE"}};
const original=globalThis.fetch;
let calls=0;
async function profile(data) {
  globalThis.fetch=async(url,options)=>{
    calls++;
    assert.equal(url,"https://api.company-information.service.gov.uk/company/00445790");
    assert.equal(options.redirect,"manual");
    return Response.json(data);
  };
  const req=new Request("https://example.invalid/uk-register",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action:"profile",value:fixture.company_number})});
  const res=await ukRegistry(req,{COMPANIES_HOUSE_API_KEY:"synthetic"},{},code=>new Response(null,{status:code}));
  assert.equal(res.status,200);
  const body=await res.json();
  assert.doesNotMatch(JSON.stringify(body),/PRIVATE|synthetic/);
  return body.profile;
}
try {
  const checked=screen.registerDate(Date.parse("2025-06-30T23:30:00Z"));
  assert.equal(checked,"2025-07-01");
  const p=await profile(fixture);
  const [a,b]=screen.deadlines(p,checked);
  assert.equal(a.state,"1 day past date");
  assert.equal(a.source,"Overdue");
  assert.equal(b.state,"Due today");
  assert.equal(b.source,"Not overdue");
  const test=(changes)=>screen.deadlines({...p,...changes},checked)[0];
  assert.match(test({status:"liquidation"}).state,/status/);
  assert.match(test({status:"dissolved"}).state,/Ceased/);
  assert.match(test({accountsOverdue:false}).state,/against date/);
  assert.match(test({nextAccounts:""}).state,/unavailable/);
  assert.match(test({nextAccounts:"2025-07-02",accountsOverdue:null}).state,/Due in 1 day$/);
  assert.throws(()=>test({nextAccounts:"2025-02-29"}),/calendar/);
  assert.throws(()=>screen.registerDate(Date.now()+86400000),/future/);
  const bad=await profile({...fixture,accounts:{...fixture.accounts,next_due:"2025-08-30"}});
  assert.match(screen.deadlines(bad,checked)[0].state,/conflicting/);
  const fallback=await profile({...fixture,accounts:{next_due:"2025-07-12",overdue:"true"},confirmation_statement:null});
  assert.equal(fallback.nextAccounts,"2025-07-12");
  assert.equal(fallback.accountsOverdue,null);
  assert.equal(fallback.nextConfirmation,"");
  assert.equal(calls,3);
  const headers="CompanyNumber,CompanyName,CompanyCategory,CompanyStatus,Accounts.NextDueDate,ConfStmtNextDueDate";
  const rows=screen.parse(headers+"\n00445790,Synthetic,ltd,Active,30/06/2025,01/07/2025",checked).rows;
  assert.equal(rows[0].deadlines[0].source,"Not supplied");
  assert.equal(rows[0].deadlines[1].state,"Due today");
} finally {globalThis.fetch=original;}
console.log("Registry due dates, UK clock, flag conflicts, exceptions, source isolation and extract support passed.");
