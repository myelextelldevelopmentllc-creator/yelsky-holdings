import assert from 'node:assert/strict';
import {mapOpenFigi} from '../cloudflare/openfigi-mapping.mjs';

let secretReads=0, networkCalls=0;
const disabledEnv={RESEARCH_DB:{prepare(){throw new Error('must_not_reach_database');}},
  get OPENFIGI_API_KEY(){secretReads++;return 'synthetic-only';}};
const blocked=await mapOpenFigi(new Request('https://research.example.org/api/providers/openfigi/mapping',
  {method:'POST',headers:{'content-type':'application/json'},body:'[]'}),disabledEnv,
  {fetcher:async()=>{networkCalls++;throw new Error('must_not_call_provider');}});
assert.equal(blocked.status,503);
assert.equal(secretReads,0);
assert.equal(networkCalls,0);

const policy={account_budget:{id:'figi-review',reviewed_at:'2026-11-28T00:00:00Z',daily_requests:1,per_minute:1,
  daily_bytes:528384,cost_ceiling:0,payload_storage_bytes:0},policy_id:'fixture-openfigi-v1',source:'OpenFIGI',
  url:'https://api.openfigi.com/v3/mapping',purpose:'internal_research',method:'POST',
  enabled:true,free_access_verified:true,yelsky_quota_scope_verified:true,
  input_rights_verified:true,enums_verified:true,secret_scope_approved:true,
  review_status:'approved',rights_evidence:'synthetic test policy',
  expires_at:'2026-12-01T00:00:00Z',daily_requests:1,max_bytes:512000,
  max_request_bytes:16384,timeout_seconds:8,max_page_size:10};
let used=0, bodySent, requestHeaders;
const d1={prepare(sql){return {bind(...args){return {sql,args,async first(){
  assert.match(sql,/UPDATE provider_account_attempt SET pending=0/);
  assert.equal(args[0],policy.account_budget.id);
  return {ordinal:args[3]};
}};}};},async batch([prune,attempt]) {
  assert.match(prune.sql,/DELETE FROM provider_account_attempt/);
  assert.match(attempt.sql,/INSERT INTO provider_account_attempt/);
  const args=attempt.args;
  assert.equal(args[0],policy.account_budget.id);assert.equal(args[1],policy.policy_id);
  assert.equal(args[5],1);assert.match(args[10],/^[0-9a-f]{64}$/);
  assert.equal(args[4],528384);
  return [{success:true},{success:true,results:used>=1?[]:[{ordinal:++used}]}];
}};
const enabledEnv={RESEARCH_DB:d1,get OPENFIGI_API_KEY(){secretReads++;return 'synthetic-test-key';}};
const invalidBody=await mapOpenFigi(new Request('https://research.example.org/api/providers/openfigi/mapping',
  {method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify([{idType:'TICKER',idValue:'ABC'}])}),enabledEnv,{policy,
   now:()=>new Date('2026-11-28T12:00:00Z'),fetcher:async()=>{networkCalls++;}});
assert.equal(invalidBody.status,400);
assert.equal(secretReads,0);
const expired=await mapOpenFigi(new Request('https://research.example.org/api/providers/openfigi/mapping',
  {method:'POST',headers:{'content-type':'application/json'},body:'[]'}),enabledEnv,
  {policy:{...policy,expires_at:'2026-11-28T12:00:00Z'},now:()=>new Date('2026-11-28T12:00:00Z')});
assert.equal(expired.status,503);
assert.equal(secretReads,0);
const request=new Request('https://research.example.org/api/providers/openfigi/mapping',
  {method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify([{idType:'ID_ISIN',idValue:'us0000000001'}])});
const result=await mapOpenFigi(request,enabledEnv,{policy,now:()=>new Date('2026-11-28T12:00:00Z'),
  fetcher:async(url,options)=>{
    networkCalls++;assert.equal(url,'https://api.openfigi.com/v3/mapping');
    assert.equal(options.method,'POST');assert.equal(options.redirect,'error');
    requestHeaders=options.headers;bodySent=options.body;
    return new Response(JSON.stringify([{data:[{figi:'BBG000000001',compositeFIGI:'BBG000000002',name:'must be discarded'}]}]),
      {status:200,headers:{'content-type':'application/json'}});
  }});
assert.equal(result.status,200);
const json=await result.json();
assert.equal(json.results[0].candidates[0].figi,'BBG000000001');
assert.equal(JSON.stringify(json).includes('must be discarded'),false);
assert.equal(requestHeaders['X-OPENFIGI-APIKEY'],'synthetic-test-key');
assert.deepEqual(JSON.parse(bodySent),[{idType:'ID_ISIN',idValue:'US0000000001'}]);
assert.equal(secretReads,1);
assert.equal(networkCalls,1);
const exhausted=await mapOpenFigi(new Request('https://research.example.org/api/providers/openfigi/mapping',
  {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify([{idType:'ID_ISIN',idValue:'US0000000001'}])}),
  enabledEnv,{policy,now:()=>new Date('2026-11-28T12:01:00Z'),fetcher:async()=>{networkCalls++;}});
assert.equal(exhausted.status,429);
assert.equal(networkCalls,1);
const tooLarge=await mapOpenFigi(new Request('https://research.example.org/api/providers/openfigi/mapping',
  {method:'POST',headers:{'content-type':'application/json'},body:' '.repeat(40)}),enabledEnv,
  {policy:{...policy,max_request_bytes:16},now:()=>new Date('2026-11-28T12:00:00Z')});
assert.equal(tooLarge.status,413);
assert.equal(networkCalls,1);
console.log('OpenFIGI Worker policy gate, secret timing, request bounds, response sanitization and shared reservation checks passed.');
