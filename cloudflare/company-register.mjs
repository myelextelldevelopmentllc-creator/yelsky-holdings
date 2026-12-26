// Companies House queries use a separate server credential. Only company-level
// fields leave this boundary. Omit officers, addresses, chargees and free text.
import {readBounded} from "./openfigi-mapping.mjs";
const number=/^[A-Z0-9]{8}$/;
const field=(s,max=100)=>typeof s==="string"&&!/[\x00-\x1f\x7f]/.test(s)?s.slice(0,max).trim():"";
const root="https://api.company-information.service.gov.uk";
const isObject=v=>v!==null && typeof v==="object" && !Array.isArray(v);
function date(value) {
  if(value==null || value==="") return "";
  if(typeof value!=="string" || !/^\d{4}-\d\d-\d\d$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10)!==value)
    throw Error();
  return value;
}

// A JSON object may repeat a member, including escaped names. Check the same
// bounded text before a later value can silently change the company or dates.
function registerDocument(text) {
  const data=JSON.parse(text), stack=[];
  for(let i=0;i<text.length;i++) {
    const ch=text[i];
    if(ch==="{" || ch==="[") {
      if(stack.length>=32) throw Error();
      stack.push(ch==="{"?new Set():null);
    } else if(ch==="}" || ch==="]") {
      stack.pop();
    } else if(ch==='"') {
      const start=i;
      for(i++;i<text.length && text[i]!=='"';i++) if(text[i]==="\\") i++;
      let after=i+1;
      while(after<text.length && /\s/.test(text[after])) after++;
      if(text[after]!==":") continue;
      const name=JSON.parse(text.slice(start,i+1)), record=stack.at(-1);
      if(record.has(name)) throw Error();
      record.add(name);
    }
  }
  if (!isObject(data)) throw Error();
  return data;
}

// Official links are binding evidence only. Never follow or forward a supplied URL.
function checkLinks(links,expected,isCharge=false) {
  let linkedId;
  if(links==null) return;
  for(const item of (Array.isArray(links)?links:[links])) {
    if(!isObject(item)) throw Error();
    for(const key of ["self","charges"]) {
      if(!Object.hasOwn(item,key)) continue;
      const value=item[key];
      if(typeof value!=="string") throw Error();
      const path=value.startsWith(root+"/")?value.slice(root.length):value;
      if(isCharge && key==="self") {
        const prefix=expected+"/charges/";
        if(linkedId!==undefined || !path.startsWith(prefix)) throw Error();
        linkedId=path.slice(prefix.length);
        if(!chargeId.test(linkedId)) throw Error();
      } else if(path!==expected+(key==="charges"?"/charges":"")) throw Error();
    }
  }
  return linkedId;
}
const chargeId=/^[A-Za-z0-9_-]{1,128}$/;
function checkCharge(r,value,seen) {
  if(!isObject(r) || (r.company_number!=null && r.company_number!==value)) throw Error();
  const linkedId=checkLinks(r.links,"/company/"+value,true);
  if(Object.hasOwn(r,"id") && (typeof r.id!=="string" || !chargeId.test(r.id) ||
     (linkedId!==undefined && r.id!==linkedId))) throw Error();
  const remember=key=>{
    if(seen.has(key)) throw Error();
    seen.add(key);
  };
  if(r.id || linkedId) remember("id:"+(r.id||linkedId));
  if(r.charge_number!=null) {
    if(!Number.isSafeInteger(r.charge_number) || r.charge_number<=0) throw Error();
    remember("number:"+r.charge_number);
  }
  if(r.charge_code!=null) {
    if(typeof r.charge_code!=="string") throw Error();
    const code=r.charge_code.replaceAll(" ","").toUpperCase();
    if(/^[A-Z0-9]{8}\d{4}$/.test(code) && !code.startsWith(value)) throw Error();
    if(code) remember("code:"+code);
  }
}
function listItems(data,key,allowEmpty=false) {
  const total=data[key];
  if(total!==undefined && (!Number.isSafeInteger(total) || total<0)) throw Error();
  const items=allowEmpty && total===0 && data.items===undefined ? [] : data.items;
  if(!Array.isArray(items) || (total!==undefined && (items.length>total || (total>0 && !items.length)))) throw Error();
  return items;
}
function company(r) {
  const id=r.company_number, name=field(r.title||r.company_name,200);
  if(typeof id!=="string"||!number.test(id)||!name) throw Error();
  checkLinks(r.links,"/company/"+id);
  return {id,name,status:field(r.company_status),formed:date(r.date_of_creation),type:field(r.company_type||r.type)};
}
export async function ukRegistry(req,env,headers,reject) {
  if(!env.COMPANIES_HOUSE_API_KEY) return reject(503);
  if(req.headers.get("Content-Type")!=="application/json") return reject(400);
  let query;
  try {query=registerDocument(await readBounded(req,512));} catch {return reject(400);}
  const search=query?.action==="search";
  const value=query?.value;
  if(typeof value!=="string"||value!==value.trim()) return reject(400);
  if(search?!/^[\p{L}\p{N} &.,'’()\-]{2,80}$/u.test(value):
    !["profile","charges"].includes(query.action)||!number.test(value)) return reject(400);
  const path=search?"/search/companies?items_per_page=10&q="+encodeURIComponent(value):
    "/company/"+value+(query.action==="charges"?"/charges":"");
  try {
    const res=await fetch(root+path,{
      headers:{Authorization:"Basic "+btoa(env.COMPANIES_HOUSE_API_KEY+":"),
        Accept:"application/json","User-Agent":"YelskyResearch/1.0"},
      signal:AbortSignal.timeout(10000),redirect:"manual",cache:"no-store"});
    if(!res.ok) return reject([404,429].includes(res.status)?res.status:502);
    if(!/^application\/json(?:\s*;|$)/i.test(res.headers.get("content-type")||"")) throw Error();
    const data=registerDocument(await readBounded(res,512000));
    if(!search && data.company_number!=null && data.company_number!==value) throw Error();
    const out={checked:Date.now()};
    if(search) {
      out.matches=listItems(data,"total_results",true).slice(0,10).map(company);
      if(new Set(out.matches.map(c=>c.id)).size!==out.matches.length) throw Error();
    } else if(query.action==="profile") {
      out.profile=company(data);
      if(out.profile.id!==value) return reject(502);
      const a=data.accounts, next=a?.next_accounts, statement=data.confirmation_statement;
      if([a,next,statement,a?.last_accounts].some(v=>v!=null && !isObject(v))) throw Error();
      const due=date(next?.due_on), legacy=date(a?.next_due);
      const flag=v=>typeof v==="boolean" ? v : null;
      const conflict=Boolean((due && legacy && due!==legacy) ||
        (flag(next?.overdue)!==null && flag(a?.overdue)!==null && next.overdue!==a.overdue));
      const last=a?.last_accounts;
      const category=typeof last?.type==="string" && /^(full|small|medium|group|dormant|micro-entity|abridged|total-exemption-full|total-exemption-small|unaudited-abridged|audited-abridged)$/.test(last.type)?last.type:"";
      Object.assign(out.profile,{accountsFrom:date(last?.period_start_on),accountsTo:date(last?.period_end_on),
        accountsType:category,sic:(data.sic_codes||[]).filter(s=>/^\d{4,5}$/.test(s)).slice(0,5),
        jurisdiction:field(data.jurisdiction),lastAccounts:date(data.accounts?.last_accounts?.made_up_to),
        nextAccounts:due||legacy,accountsConflict:conflict,
        accountsOverdue:flag(next?.overdue)??flag(a?.overdue),
        nextConfirmation:date(statement?.next_due),confirmationOverdue:flag(statement?.overdue),
        dissolved:date(data.date_of_cessation)});
    } else {
      const items=listItems(data,"total_count"), seen=new Set();
      out.id=value;
      out.total=data.total_count??null;
      out.charges=items.slice(0,20).map(r=>{
        checkCharge(r,value,seen);
        const details=Array.isArray(r.particulars)?r.particulars:[r.particulars];
        const flag=key=>details.some(item=>item?.[key]===true)?true:
          details.length&&details.every(item=>item?.[key]===false)?false:null;
        const classification=Array.isArray(r.classification)?r.classification[0]:r.classification;
        return {
          number:Number.isSafeInteger(r.charge_number)&&r.charge_number>0?r.charge_number:null,
          status:["outstanding","satisfied","fully-satisfied","part-satisfied"].includes(r.status)?r.status:"",
          created:date(r.created_on),filed:date(r.delivered_on),satisfied:date(r.satisfied_on),
          type:["charge-description","nature-of-charge"].includes(classification?.type)?classification.type:"",
          fixed:flag("contains_fixed_charge"),floating:flag("contains_floating_charge"),
          allAssets:flag("floating_charge_covers_all"),negativePledge:flag("contains_negative_pledge")
        };
      });
    }
    return Response.json(out,{headers});
  } catch {return reject(502);}
}
