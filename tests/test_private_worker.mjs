import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {authenticate,handle} from '../cloudflare/worker.mjs';
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk=await crypto.subtle.exportKey('jwk',pair.publicKey);jwk.kid='test-key';
const env={ACCESS_TEAM_DOMAIN:'test.cloudflareaccess.com',ACCESS_AUD:'test-audience',PRIVATE_RESEARCH_EMAIL:'owner@example.org'};
const originalFetch=globalThis.fetch;globalThis.fetch=async()=>new Response(JSON.stringify({keys:[jwk]}));
const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
async function token(changes={},header={alg:'RS256',kid:'test-key'}){const now=Date.now()/1000,h=enc(header),p=enc({iss:'https://test.cloudflareaccess.com',aud:['test-audience'],iat:now,exp:now+300,email:'owner@example.org',sub:'owner',...changes});const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(h+'.'+p));return h+'.'+p+'.'+Buffer.from(signature).toString('base64url');}
const valid=await token();
const req=(path,options={},jwt=valid)=>new Request('https://research.example.org/api/'+path,{...options,headers:{'Cf-Access-Jwt-Assertion':jwt,'Origin':'https://research.example.org','Content-Type':'application/json',...options.headers}});
assert.equal(await authenticate(req('session'),env),'https://test.cloudflareaccess.com|owner');
for(const changes of [{email:'other@example.org'},{iss:'https://evil.example'},{aud:['other']},{exp:0},{nbf:Date.now()/1000+500}]){const bad=await token(changes);await assert.rejects(()=>authenticate(req('session',{},bad),env));}

const none=await token({}, {alg:'none',kid:'test-key'});await assert.rejects(()=>authenticate(req('session',{},none),env));
assert.equal((await handle(new Request('https://research.example.org/api/session'),env)).status,401);
assert.equal((await handle(req('session'),{})).status,503);
assert.equal((await handle(req('records/yelsky.note.test'),env)).status,503);
const aiOnlyEnv={...env,OPENAI_API_KEY:'test-key'};
assert.equal((await handle(req('ai/market',{method:'POST',body:'{}'}),aiOnlyEnv)).status,503);
assert.equal((await handle(req('ai/market',{method:'POST',body:'{}',headers:{Origin:'https://outside.example'}}),aiOnlyEnv)).status,403);
const folder=mkdtempSync(join(tmpdir(),'yelsky-private-')),file=join(folder,'test.sqlite');
const py=`import sys,json,sqlite3
v=json.load(sys.stdin);db=sqlite3.connect(v['file']);db.row_factory=sqlite3.Row
if 'schema' in v:db.executescript(v['schema']);print('[]')
else:
 out=[]
 with db:
  for s in v['statements']:
   c=db.execute(s['sql'],s['args']);rows=[dict(r) for r in c.fetchall()] if c.description else []
   out.append({'results':rows,'meta':{'changes':max(0,c.rowcount)}})
 print(json.dumps(out))`;
function sql(statements,schema){const r=spawnSync('python3',['-c',py],{input:JSON.stringify({file,statements,schema}),encoding:'utf8'});if(r.status)throw Error(r.stderr);return JSON.parse(r.stdout);}
sql([],readFileSync('cloudflare/migrations/0001_private_research.sql','utf8'));
env.RESEARCH_DB={prepare(query){return {sql:query,args:[],bind(...args){this.args=args;return this;},async first(){return sql([this])[0].results[0]||null;},async all(){return sql([this])[0];},async run(){return sql([this])[0];}};},async batch(statements){return sql(statements);}};
assert.equal((await handle(new Request('https://research.example.org/api/ai/research', {method:'POST',body:'{}'}),env)).status,401);
assert.equal((await handle(req('ai/research',{method:'POST',body:'{}',headers:{Origin:'https://outside.example'}}),env)).status,403);
assert.equal((await handle(req('ai/research',{method:'POST',body:'{}'}),env)).status,503);
let openfigiSecretReads=0;
const openfigiDisabledEnv={...env,get OPENFIGI_API_KEY(){openfigiSecretReads++;return 'synthetic-only';}};
const disabledMapping=await handle(req('providers/openfigi/mapping',{method:'POST',body:'[]'}),openfigiDisabledEnv);
assert.equal(disabledMapping.status,503);
assert.equal((await disabledMapping.json()).error,'OpenFIGI mapping is disabled pending review');
assert.equal(openfigiSecretReads,0);
const key='records/yelsky.note.test';
let response=await handle(req(key,{method:'PUT',body:JSON.stringify({revision:0,value:'private note'})}),env);assert.equal(response.status,200);
assert.equal((await (await handle(req(key),env)).json()).value,'private note');
assert.equal((await handle(req(key,{method:'PUT',body:JSON.stringify({revision:0,value:'overwrite'})}),env)).status,409);
assert.equal((await handle(req(key,{method:'PUT',headers:{Origin:'https://evil.example'},body:'{}'}),env)).status,403);
assert.equal((await handle(req(key,{method:'PUT',body:JSON.stringify({revision:1,value:'x'.repeat(70000)})}),env)).status,413);
assert.equal((await (await handle(req(key,{},await token({sub:'different-owner'})),env)).json()).value,null);
const other=await token({sub:'different-owner'});
assert.equal((await (await handle(req('records',{},other),env)).json()).records.length,0);
assert.equal((await handle(req(key,{method:'PUT',body:JSON.stringify({revision:1,value:'cross-owner overwrite'})},other),env)).status,409);
await handle(req(key,{method:'DELETE',body:'{}'},other),env);
assert.equal((await (await handle(req(key),env)).json()).value,'private note');
const list=await (await handle(req('records'),env)).json();assert.equal(list.records.length,1);
for(let revision=1;revision<23;revision++)assert.equal((await handle(req(key,{method:'PUT',body:JSON.stringify({revision,value:'version '+revision})}),env)).status,200);
const count=sql([{sql:'SELECT COUNT(*) AS n FROM research_versions',args:[]}])[0].results[0].n;assert.equal(count,20);
globalThis.fetch=originalFetch;rmSync(folder,{recursive:true,force:true});
console.log('Signed Access identity, issuer/audience/expiry/email checks, owner isolation, SQL persistence, conflicts, origin checks, size bounds and version retention passed.');
