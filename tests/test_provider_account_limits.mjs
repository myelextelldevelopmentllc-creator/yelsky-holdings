// Execute Worker SQL on separate physical SQLite connections, including
// simultaneous attempts. No Cloudflare credentials or requests.
import assert from "node:assert/strict";
import test from "node:test";
import {spawn} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {holdProviderAccount,reserveProviderBudget} from "../cloudflare/provider-budget.mjs";
import {mapOpenFigi,normalizeResponse} from "../cloudflare/openfigi-mapping.mjs";

const migration=readFileSync("cloudflare/migrations/0004_provider_account.sql","utf8");
const run=String.raw`import sys,sqlite3,json
msg=json.load(sys.stdin)
db=sqlite3.connect(msg["file"],timeout=8)
db.row_factory=sqlite3.Row
if "script" in msg:
    db.executescript(msg["script"]);print('[]')
else:
    with db:
        db.execute('BEGIN IMMEDIATE')
        out=[]
        for stmt in msg["queries"]:
            rows=list(map(dict,db.execute(stmt["sql"],stmt["args"])))
            out.append({"success":True,"results":rows})
    print(json.dumps(out))`;
async function database(t) {
  const dir=mkdtempSync(join(tmpdir(),"shared-budget-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const execute=input=>new Promise((resolve,reject)=>{
    const child=spawn("python3",["-c",run]);
    let out="",err="";
    child.stdout.on("data",buf=>out+=buf);
    child.stderr.on("data",buf=>err+=buf);
    child.on("error",reject);
    child.on("close",code=>code===0?resolve(JSON.parse(out)):reject(Error(err)));
    child.stdin.end(JSON.stringify({file:join(dir,"audit.sqlite"),...input}));
  });
  await execute({script:migration});
  return {execute,prepare(sql) {return {bind(...args) {return {sql,args,async first() {
    return (await execute({queries:[{sql,args}]}))[0].results[0]??null;
  }}}}},batch:queries=>execute({queries})};
}
const account={id:"review-1",reviewed_at:"2026-12-20T00:00:00Z",daily_requests:4,per_minute:2,
  daily_bytes:6000,payload_storage_bytes:0,cost_ceiling:0};
const policy={enabled:true,free_access_verified:true,yelsky_quota_scope_verified:true,review_status:"approved",
  policy_id:"read-one",rights_evidence:"controlled offline test",expires_at:"2027-01-01T00:00:00Z",
  max_bytes:1500,timeout_seconds:3,method:"GET",daily_requests:2,account_budget:account};
const date=new Date("2026-12-25T23:59:45Z");
const at=(ms=0)=>new Date(date.valueOf()+ms);
const read=(db,p=policy,ms=0)=>reserveProviderBudget(db,p,{method:"GET",now:at(ms)});
test("two operations, workers and UTC days share one rolling allowance",async t=>{
  const db=await database(t);
  await db.execute({script:migration});
  const requests=await Promise.allSettled(Array.from({length:8},(_,i)=>read(db,{...policy,policy_id:"r"+i})));
  assert.equal(requests.filter(x=>x.status==="fulfilled").length,2);
  assert.ok(requests.filter(x=>x.status==="rejected").every(x=>x.reason.message==="account_budget_held"));
  await assert.rejects(read(db,policy,59000),/held/);
  assert.equal((await read(db,policy,60000)).used,1);
  const isolated={...policy,account_budget:{...account,id:"separate"}};
  assert.equal((await read(db,isolated)).used,1);
  const before=await db.prepare("SELECT COUNT(*) AS n FROM provider_account_attempt").bind().first();
  assert.equal(before.n,4);
  await read(db,policy,2*86400000);
  const after=await db.prepare("SELECT COUNT(*) AS n FROM provider_account_attempt").bind().first();
  assert.equal(after.n,3);
});
test("daily operation, shared byte ceiling, budget drift, stale clock and account expiry",async t=>{
  const db=await database(t);
  const a={...policy,max_bytes:2200}, b={...policy,policy_id:"read-two",max_bytes:1601};
  await read(db,a,-300000);await read(db,a,-200000);
  await assert.rejects(read(db,a),/held/);
  await assert.rejects(read(db,b),/held/);
  await assert.rejects(read(db,{...b,max_bytes:1600,account_budget:{...account,daily_bytes:9000}}),/held/);
  await assert.rejects(read(db,{...b,max_bytes:1600},-220000),/held/);
  assert.equal((await read(db,{...b,max_bytes:1600})).used,1);
  await assert.rejects(read(db,{...b,expires_at:"2026-12-25T18:59:45-05:00"}),/review_expired/);
  for (const bad of ["2026-12-31","2026-12-28T12:00:00","2026-02-30T12:00:00Z","2026-12-31 00:00:00Z"])
    await assert.rejects(read(db,{...policy,expires_at:bad}),/review_expired/);
  for (const patch of [{id:" "},{daily_bytes:1.2},{daily_requests:101},{cost_ceiling:1},{payload_storage_bytes:1},
      {reviewed_at:"2026-12-26T00:00:00Z"},{per_minute:0}])
    await assert.rejects(read(db,{...policy,account_budget:{...account,...patch}}),/account_policy_invalid/);
});
test("429s cannot shorten one another across operations and UTC midnight",async t=>{
  const db=await database(t);
  await holdProviderAccount(db,policy,"3601",date);
  await holdProviderAccount(db,policy,"2",at(1000));
  const b={...policy,policy_id:"read-two"};
  await assert.rejects(read(db,b,3600999),/held/);
  assert.equal((await read(db,b,3601000)).remaining,1);
  await holdProviderAccount(db,b,at(7200000).toUTCString(),at(3601000));
  await assert.rejects(read(db,policy,7100000),/held/);
  await holdProviderAccount(db,policy,"invalid",at(7200000));
  await assert.rejects(read(db,b,7259999),/held/);
  assert.equal((await read(db,b,7260000)).remaining,0);
});
test("OpenFIGI path never starts a provider call during hold or without approved account policy", async t=>{
  const db=await database(t);
  const p={...policy,method:"POST",input_rights_verified:true,enums_verified:true,secret_scope_approved:true,
    max_request_bytes:256,max_page_size:1,url:"https://api.openfigi.com/v3/mapping",purpose:"internal_research"};
  const env={RESEARCH_DB:db,get OPENFIGI_API_KEY(){keys++;return "fixture";}};
  let keys=0,calls=0;
  const run=(policy,now)=>mapOpenFigi(new Request("https://fixture.invalid/",{method:"POST",
    body:JSON.stringify([{idType:"ID_ISIN",idValue:"US0000000001"}])}),env,{policy,now:()=>now,
      fetcher:async()=>{calls++;return new Response("",{status:429,headers:{"retry-after":"900"}});}});
  assert.equal((await run({...p,account_budget:undefined},date)).status,503);
  assert.equal(keys,0);
  assert.equal((await run(p,date)).status,429);
  assert.equal((await run(p,at(899999))).status,429);
  assert.equal(calls,1);
  assert.equal((await run(p,at(900000))).status,429);
  assert.equal(calls,2);
  assert.deepEqual(normalizeResponse([{warning:"No identifier found."}],1),
    [{index:0,status:"no_match",candidates:[]}]);
  assert.throws(()=>normalizeResponse([{warning:"unknown",data:[]}],1));
});
test("reversible schema and failed transaction never reserve an outbound call",async t=>{
  const db=await database(t);
  await read(db,policy,-2*86400000);
  const bad={...db,batch:q=>db.batch([...q,{sql:"INSERT INTO no_such_meter VALUES (?)",args:[1]}])};
  await assert.rejects(read(bad));
  const existing=await db.prepare("SELECT COUNT(*) AS n FROM provider_account_attempt").bind().first();
  assert.equal(existing.n,1); // The earlier prune was rolled back too.
  await db.execute({script:"DROP TABLE provider_account_attempt; DROP TABLE provider_account_hold;"});
  await assert.rejects(read(db));
  await db.execute({script:migration});
  assert.equal((await read(db)).used,1);
});
test("a zero-remaining response starts a shared hold without retrying a partial result",async t=>{
  const db=await database(t);
  const p={...policy,method:"POST",input_rights_verified:true,enums_verified:true,secret_scope_approved:true,
    max_request_bytes:256,max_page_size:1,url:"https://api.openfigi.com/v3/mapping",purpose:"internal_research"};
  const env={RESEARCH_DB:db,OPENFIGI_API_KEY:"fixture-only"};
  let calls=0;
  const submit=ms=>mapOpenFigi(new Request("https://fixture.invalid/",{method:"POST",
    body:JSON.stringify([{idType:"ID_ISIN",idValue:"US0000000001"}])}),env,{policy:p,now:()=>at(ms),
      fetcher:async()=>{calls++;return new Response('[{"warning":"No identifier found."}]',
        {headers:{"ratelimit-remaining":"0","ratelimit-reset":"120","content-type":"application/json"}});}});
  const response=await submit(0);
  assert.equal(response.status,200);
  assert.equal(response.headers.get("cache-control"),"no-store");
  assert.equal((await response.json()).results[0].status,"no_match");
  assert.equal((await submit(100000)).status,429);
  assert.equal(calls,1);
  assert.equal((await submit(120000)).status,200);
  assert.equal(calls,2);
});
test("mapping keeps uncertainty distinct from an absent identifier, requiring an actual instrument",()=>{
  const rows=normalizeResponse([{warning:"Some results may be incomplete."},
    {data:[{figi:"BBG000000001",compositeFIGI:null,shareClassFIGI:null}]},
    {error:"No identifier found."}],3);
  assert.deepEqual(rows[0],{index:0,status:"provider_warning",candidates:[]});
  assert.deepEqual(rows[1],{index:1,status:"matched",candidates:[{figi:"BBG000000001"}]});
  assert.deepEqual(rows[2],{index:2,status:"provider_error",candidates:[]});
  for(const candidate of [{shareClassFIGI:"BBG000000001"},{figi:null,compositeFIGI:"BBG000000002"},
    {figi:"BBG000000001",compositeFIGI:"bad"}]) assert.throws(()=>normalizeResponse([{data:[candidate]}],1));
});
test("a hold survives failed persistence and overlapping provider deadlines use the later time",async t=>{
  const db=await database(t);
  const p={...policy,method:"POST",input_rights_verified:true,enums_verified:true,secret_scope_approved:true,
    max_request_bytes:256,max_page_size:1,url:"https://api.openfigi.com/v3/mapping",purpose:"internal_research"};
  const send=async(db,times,fetcher)=>{
    let calls=0;
    const answer=await mapOpenFigi(new Request("https://fixture.invalid/",{method:"POST",
      body:JSON.stringify([{idType:"ID_ISIN",idValue:"US0000000001"}])}),{RESEARCH_DB:db,OPENFIGI_API_KEY:"fixture"},
      {policy:p,now:()=>at(times.length>1?times.shift():times[0]),fetcher:()=>{calls++;return fetcher();}});
    return [answer.status,calls];
  };
  const limited=()=>new Response("",{status:429,headers:{"retry-after":"5",
    "ratelimit-remaining":"0","ratelimit-reset":"120"}});
  assert.deepEqual(await send(db,[100,0,10],limited),[503,0]);
  assert.deepEqual(await send(db,[1000],limited),[429,1]);
  assert.deepEqual(await send(db,[7000],limited),[429,0]);
  const faulty={...db,prepare(sql){
    if(sql.startsWith("INSERT INTO provider_account_hold")) throw Error("transaction error");
    return db.prepare(sql);
  }};
  assert.deepEqual(await send(faulty,[121001],limited),[503,1]);
  assert.deepEqual(await send(db,[122001],limited),[429,0]);
  await assert.rejects(read(db,{...policy,policy_id:"different"},3*86400000),/held/);
});
test("an approval that expires during D1 reservation never hands off a request",async t=>{
  const db=await database(t);
  let calls=0,wall=0;
  const p={...policy,method:"POST",input_rights_verified:true,enums_verified:true,secret_scope_approved:true,
    max_request_bytes:256,max_page_size:1,url:"https://api.openfigi.com/v3/mapping",purpose:"internal_research",
    expires_at:at(1000).toISOString()};
  const delayedDb={...db,async batch(statements){const result=await db.batch(statements);wall=2000;return result;}};
  const res=await mapOpenFigi(new Request("https://fixture.invalid/",{method:"POST",
    body:JSON.stringify([{idType:"ID_ISIN",idValue:"US0000000001"}])}),
    {RESEARCH_DB:delayedDb,OPENFIGI_API_KEY:"fixture"},{policy:p,now:()=>at(wall),
      fetcher:async()=>{calls++;return Response.json([{data:[]}]);}});
  assert.equal(res.status,503);assert.equal(calls,0);
  assert.equal((await read(db,{...policy,policy_id:"b"},3000)).used,1);
});
