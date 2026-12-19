import assert from "node:assert/strict";
import {ukRegistry} from "../cloudflare/company-register.mjs";

const native=globalThis.fetch;
const value="00243011";
let calls=0;
async function read(action,data,status=200) {
  globalThis.fetch=async(url,options)=>{
    calls++;
    assert.equal(url,"https://api.company-information.service.gov.uk/company/"+value+
      (action==="charges"?"/charges?items_per_page=20":""));
    assert.equal(options.redirect,"manual");
    assert.equal(options.cache,"no-store");
    return Response.json(data);
  };
  const request=new Request("https://example.invalid/uk-register",{method:"POST",
    headers:{"Content-Type":"application/json"},body:JSON.stringify({value,action})});
  const result=await ukRegistry(request,{COMPANIES_HOUSE_API_KEY:"fixture"},{},s=>new Response(null,{status:s}));
  assert.equal(result.status,status);
  const text=await result.text();
  assert.doesNotMatch(text,/REDACT|fixture/);
  return text?JSON.parse(text):null;
}
try {
  // Public register control, company 00243011. No addresses or parties copied.
  const company={company_number:value,company_name:"TESCO HOLDINGS LIMITED",type:"ltd",
    company_status:"active",date_of_creation:"1929-10-16",accounts:{last_accounts:{made_up_to:"2026-02-28"}},
    registered_office_address:{line:"REDACT"}};
  const {profile}=await read("profile",company);
  assert.equal(profile.id,value);
  assert.equal(profile.lastAccounts,"2026-02-28");
  assert.equal(profile.accountsFrom,"");
  const observed=await read("charges",{total_count:14,items:[
    {created_on:"1981-08-07",delivered_on:"1981-08-13",status:"outstanding"},
    {created_on:"1981-06-29",delivered_on:"1981-07-17",status:"satisfied"}]});
  assert.equal(observed.charges[0].filed,"1981-08-13");
  assert.equal(observed.charges[1].status,"satisfied");
  assert.equal(observed.charges[0].fixed,null);
  company.accounts.last_accounts={period_start_on:"2025-01-01",period_end_on:"2025-12-31",type:"micro-entity"};
  const {profile:period}=await read("profile",company);
  assert.equal(period.accountsType,"micro-entity");
  assert.equal(period.accountsFrom,"2025-01-01");
  assert.equal(period.accountsTo,"2025-12-31");
  company.accounts.last_accounts.type="REDACT";
  await read("profile",company);
  const item={classification:[{type:"nature-of-charge",description:"REDACT"}],
    particulars:[{description:"REDACT",contains_fixed_charge:true,contains_floating_charge:false}],
    persons_entitled:[{name:"REDACT"}],status:"part-satisfied",charge_number:3};
  const {charges}=await read("charges",{total_count:23,items:[item,
    {...item,classification:{type:"REDACT"},status:"REDACT",particulars:{contains_negative_pledge:true}},
    ...Array(21).fill({})]});
  assert.equal(charges.length,20);
  assert.equal(charges[0].type,"nature-of-charge");
  assert.equal(charges[0].fixed,true);
  assert.equal(charges[0].floating,false);
  assert.equal(charges[1].negativePledge,true);
  assert.equal(charges[1].status,"");
  await read("charges",{total_count:0,items:[item]},502);
  assert.equal(calls,6);
  console.log("Company 00243011 register controls, date coverage, 20-row bound, structured provisions, redaction and inconsistent count passed.");
} finally {globalThis.fetch=native;}
