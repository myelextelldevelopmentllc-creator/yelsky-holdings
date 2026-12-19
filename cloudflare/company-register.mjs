// Companies House queries use a separate server credential. Only company-level
// fields leave this boundary. Omit officers, addresses, chargees and free text.
import {readBounded} from "./openfigi-mapping.mjs";
const number=/^[A-Z0-9]{8}$/;
const field=(s,max=100)=>typeof s==="string"&&!/[\x00-\x1f\x7f]/.test(s)?s.slice(0,max).trim():"";
const date=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s)?s:"";
function company(r) {
  const id=r.company_number, name=field(r.title||r.company_name,200);
  if(typeof id!=="string"||!number.test(id)||!name) throw Error();
  return {id,name,status:field(r.company_status),formed:date(r.date_of_creation),type:field(r.company_type||r.type)};
}
export async function ukRegistry(req,env,headers,reject) {
  if(!env.COMPANIES_HOUSE_API_KEY) return reject(503);
  if(req.headers.get("Content-Type")!=="application/json") return reject(400);
  let query;
  try {query=JSON.parse(await readBounded(req,512));} catch {return reject(400);}
  const search=query?.action==="search";
  const value=query?.value;
  if(typeof value!=="string"||value!==value.trim()) return reject(400);
  if(search?!/^[\p{L}\p{N} &.,'’()\-]{2,80}$/u.test(value):
    !["profile","charges"].includes(query.action)||!number.test(value)) return reject(400);
  const path=search?"/search/companies?items_per_page=10&q="+encodeURIComponent(value):
    "/company/"+value+(query.action==="charges"?"/charges?items_per_page=20":"");
  try {
    const res=await fetch("https://api.company-information.service.gov.uk"+path,{
      headers:{Authorization:"Basic "+btoa(env.COMPANIES_HOUSE_API_KEY+":"),
        Accept:"application/json","User-Agent":"YelskyResearch/1.0"},
      signal:AbortSignal.timeout(10000),redirect:"manual",cache:"no-store"});
    if(!res.ok) return reject([404,429].includes(res.status)?res.status:502);
    const data=JSON.parse(await readBounded(res,512000));
    const out={checked:Date.now()};
    if(search) {
      out.matches=data.items.slice(0,10).map(company);
    } else if(query.action==="profile") {
      out.profile=company(data);
      if(out.profile.id!==value) return reject(502);
      const a=data.accounts, next=a?.next_accounts, statement=data.confirmation_statement;
      const due=date(next?.due_on), legacy=date(a?.next_due);
      const flag=v=>typeof v==="boolean" ? v : null;
      const conflict=Boolean((due && legacy && due!==legacy) ||
        (flag(next?.overdue)!==null && flag(a?.overdue)!==null && next.overdue!==a.overdue));
      Object.assign(out.profile,{sic:(data.sic_codes||[]).filter(s=>/^\d{4,5}$/.test(s)).slice(0,5),
        jurisdiction:field(data.jurisdiction),lastAccounts:date(data.accounts?.last_accounts?.made_up_to),
        nextAccounts:due||legacy,accountsConflict:conflict,
        accountsOverdue:flag(next?.overdue)??flag(a?.overdue),
        nextConfirmation:date(statement?.next_due),confirmationOverdue:flag(statement?.overdue),
        dissolved:date(data.date_of_cessation)});
    } else {
      if(!Number.isSafeInteger(data.total_count)||data.total_count<0||!Array.isArray(data.items)||
        data.items.length>data.total_count||data.total_count>0&&!data.items.length) throw Error();
      out.id=value;
      out.total=data.total_count;
      out.charges=data.items.slice(0,20).map(r=>({
        number:Number.isSafeInteger(r.charge_number)?r.charge_number:null,
        status:field(r.status),created:date(r.created_on),filed:date(r.delivered_on),
        satisfied:date(r.satisfied_on),type:field(r.classification?.type)}));
    }
    return Response.json(out,{headers});
  } catch {return reject(502);}
}
