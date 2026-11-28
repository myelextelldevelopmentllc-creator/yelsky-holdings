import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {ProviderBudgetBlocked, reserveProviderBudget} from '../cloudflare/provider-budget.mjs';

const folder=mkdtempSync(join(tmpdir(),'yelsky-provider-budget-'));
const file=join(folder,'budget.sqlite');
const migration=readFileSync('cloudflare/migrations/0003_provider_request_budget.sql','utf8');
const py=`import json,sqlite3,sys
v=json.load(sys.stdin);db=sqlite3.connect(v['file']);db.row_factory=sqlite3.Row
if 'schema' in v:db.executescript(v['schema']);print('{}')
else:
 c=db.execute(v['sql'],v['args']);rows=[dict(r) for r in c.fetchall()] if c.description else []
 db.commit();print(json.dumps({'results':rows}))`;
function sql(statement, schema) {
  const input=schema===undefined?{file,sql:statement.sql,args:statement.args}:{file,schema};
  const result=spawnSync('python3',['-c',py],{input:JSON.stringify(input),encoding:'utf8'});
  if(result.status!==0)throw new Error('synthetic_d1_failure');
  return JSON.parse(result.stdout);
}
sql(null,migration);
const d1={prepare(query){return {query,args:[],bind(...args){this.args=args;return this;},
  async first(){return sql({sql:this.query,args:this.args}).results[0]||null;}};}};
const policy={policy_id:'fixture-post-v1',enabled:true,free_access_verified:true,
  yelsky_quota_scope_verified:true,review_status:'approved',rights_evidence:'synthetic test policy',
  daily_requests:2,max_bytes:512000,timeout_seconds:8,method:'POST',
  expires_at:'2026-12-01T00:00:00Z'};
const now=new Date('2026-11-28T12:00:00Z'),hash='a'.repeat(64);
try {
  assert.deepEqual(await reserveProviderBudget(d1,policy,{method:'POST',requestHash:hash,now}),
    {status:'reserved',used:1,remaining:1,scope:'shared_yelsky_d1'});
  assert.equal((await reserveProviderBudget(d1,policy,{method:'POST',requestHash:hash,now})).remaining,0);
  await assert.rejects(()=>reserveProviderBudget(d1,policy,{method:'POST',requestHash:hash,now}),
    error=>error instanceof ProviderBudgetBlocked && error.message==='daily_budget_exhausted');
  await assert.rejects(()=>reserveProviderBudget(d1,{...policy,daily_requests:3},
    {method:'POST',requestHash:hash,now}),
    error=>error instanceof ProviderBudgetBlocked && error.message==='daily_budget_exhausted');
  assert.equal((await reserveProviderBudget(d1,policy,{method:'POST',requestHash:hash,
    now:new Date('2026-11-29T00:00:00Z')})).used,1);
  for (const [changes,code,options] of [
    [{enabled:false},'disabled',{method:'POST',requestHash:hash,now}],
    [{free_access_verified:false},'free_access_unverified',{method:'POST',requestHash:hash,now}],
    [{yelsky_quota_scope_verified:false},'quota_scope_unverified',{method:'POST',requestHash:hash,now}],
    [{review_status:'pending'},'review_not_approved',{method:'POST',requestHash:hash,now}],
    [{},'request_hash_required',{method:'POST',now}],
    [{method:'GET'},'method_not_allowed',{method:'POST',requestHash:hash,now}],
    [{expires_at:'2026-11-28T12:00:00Z'},'review_expired',{method:'POST',requestHash:hash,now}],
  ]) await assert.rejects(()=>reserveProviderBudget(d1,{...policy,...changes},options),
    error=>error instanceof ProviderBudgetBlocked && error.message===code);
  await assert.rejects(()=>reserveProviderBudget(null,policy,{method:'POST',requestHash:hash,now}),
    error=>error instanceof ProviderBudgetBlocked && error.message==='shared_database_unavailable');
  const row=sql({sql:'SELECT used,daily_limit,last_method,last_request_hash FROM provider_request_budget WHERE policy_id=? AND day_utc=?',
    args:[policy.policy_id,'2026-11-28']}).results[0];
  assert.deepEqual(row,{used:2,daily_limit:2,last_method:'POST',last_request_hash:hash});
  console.log('Shared D1 reservation bounds, expiry, method, digest, disabled-policy and UTC rollover checks passed.');
} finally { rmSync(folder,{recursive:true,force:true}); }
