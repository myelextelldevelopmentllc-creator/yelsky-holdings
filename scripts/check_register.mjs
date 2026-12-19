import service,{fingerprint} from "../cloudflare/quotes.mjs";
const device="d".repeat(64);
const env={OWNER_APPROVAL:(await fingerprint(device))+"/"+(Date.now()+60000),
  COMPANIES_HOUSE_API_KEY:process.env.COMPANIES_HOUSE_API_KEY?.trim(),LIMIT:{limit:async()=>({success:true})}};
for(const [action,value] of [["search","Tesco"],["profile","00445790"],["charges","00445790"]]) {
  const req=new Request("https://example.test/uk-register",{method:"POST",headers:{
    Origin:"https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev",Authorization:"Bearer "+device,
    "Content-Type":"application/json"},body:JSON.stringify({action,value})});
  const res=await service.fetch(req,env);
  if(!res.ok) throw Error("Companies House "+action+" HTTP "+res.status);
  const data=await res.json();
  if(!(action==="search"?data.matches.length:action==="profile"?data.profile.id===value:data.id===value&&Array.isArray(data.charges)))
    throw Error("Unverified company result");
  console.log("Companies House",action,"passed");
}
