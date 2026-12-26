"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const {createHash,webcrypto}=require("node:crypto");
const test=require("node:test");
const source=fs.readFileSync("research/identity_review.js","utf8");
const compile=crypto=>vm.runInNewContext(source+";publishedListingComparison",{crypto,TextEncoder});
const evaluate=compile(webcrypto);
const digest=items=>createHash("sha256").update(JSON.stringify(items)).digest("hex");
const rows=JSON.parse(fs.readFileSync("research/sec_directory_history.json","utf8"));
const reference={version:1,policy:"sec_issuers_v1",as_of:"2026-12-19",rows,fields_sha256:digest(rows),
  snapshot_id:"29621a7657c7bbc62d00077e7b87adef781ab6e0dd2624d7ffbbe86b25962b7b",
  source_commit:"07119672daf2c5ab6790446a2f717b5438494ffd",retrieved_at:"2026-12-19T15:07:06.876145+00:00",
  build_commit:"f7f214ae54b293cbedc5ee070a38e3bd161b339c",generated_at_utc:"2026-12-19T18:04:47.897358+00:00"};
// Synthetic later snapshot. The earlier reference is the dated public archive.
function report(){
  const raw=structuredClone(rows);
  const b=raw.find(r=>r[0]==="BOLD");
  b[3]="Different reported name";
  b[4]="0001";
  const old=raw.find(r=>r[0]==="WTM");
  old[2]="9999999999";
  const current=raw.map(([ticker,exchange,cik,name,sic])=>({ticker,exchange,cik,name,sic:sic||""})).reverse();
  const target={as_of:"2026-12-25",snapshot_id:"f".repeat(64),fields_sha256:digest(raw),
    symbols:raw.length,issuers:new Set(raw.map(r=>r[2])).size};
  return {as_of:target.as_of,snapshot_id:target.snapshot_id,rows:current,sec_issuers:target.issuers,
    row_count:raw.length,directory_reference:{...structuredClone(reference),comparison:target}};
}
test("compare all public SEC keys and distinguish a changed filer from an issuer name",async()=>{
  const packet=report(),original=JSON.stringify(packet);
  const result=await evaluate(packet);
  assert.equal(JSON.stringify(packet),original);
  assert.equal(result.rows.length,5819);
  assert.equal(result.earlier.fieldsSha256,reference.fields_sha256);
  assert.equal(result.later.fieldsSha256,packet.directory_reference.comparison.fields_sha256);
  assert.equal(result.rows.filter(r=>r.changes.length).length,2);
  assert.deepEqual([...result.rows.find(r=>r.ticker==="BOLD").changes],["Name changed","SIC changed"]);
  assert.deepEqual([...result.rows.find(r=>r.ticker==="WTM").changes],["CIK changed · possible ticker reuse"]);
  assert.match(result.scope,/No effective dates/);
});
test("withhold retimed, malformed, incomplete, conflicting, or unsupported historical projections",async()=>{
  for(const change of [r=>r.source_commit=r.build_commit,r=>r.retrieved_at=r.generated_at_utc,r=>r.version=2,r=>r.as_of="2026-12-20",r=>r.policy="private",
    r=>r.build_commit="0".repeat(40),r=>r.generated_at_utc="2026-12-19",r=>r.snapshot_id="b".repeat(64),
    r=>r.rows.pop(),r=>r.rows[0].push("EXTRA"),r=>r.rows[0][3]="Altered",
    r=>r.rows.reverse(),r=>r.rows[0][2]=[1090872],r=>r.rows[0][4]="12",
    r=>r.fields_sha256="0".repeat(64),r=>r.comparison.issuers--,r=>r.comparison.as_of="2026-12-26",
    r=>r.comparison.fields_sha256="0".repeat(64)]){
    const data=report();
    change(data.directory_reference);
    await assert.rejects(evaluate(data),/reconcile/);
  }
  const x=report();
  x.as_of=x.directory_reference.comparison.as_of="2026-12-19";
  await assert.rejects(evaluate(x),/reconcile/);
  await assert.rejects(compile(null)(report()),/secure browser/);
});
test("changing any selected current field requires a new publication, no silent omission or dedup",async()=>{
  for(const change of [r=>r.row_count++,r=>r.rows.pop(),r=>r.snapshot_id="3".repeat(64),
    r=>r.rows[0].exchange="CHANGE",r=>r.rows[0].sic=null,r=>r.rows[0].ticker="TEST-CHANGED",
    r=>r.rows[0].name="Test issuer",r=>r.rows[0].cik="9999999998",r=>r.rows[0]=r.rows[1]]){
    const data=report();
    change(data);
    await assert.rejects(evaluate(data),/reconcile/);
  }
});

test("distinct local editions on one day remain distinguishable by recomputed public fields",async()=>{
  const {identifyLocalDirectories}=vm.runInNewContext(source+";({identifyLocalDirectories})",{crypto:webcrypto,TextEncoder});
  const first=await evaluate(report());
  const reordered=structuredClone(first);
  reordered.rows.reverse();
  for(const side of ["earlier","later"]) reordered[side].fieldsSha256="invalid";
  await identifyLocalDirectories(reordered);
  for(const side of ["earlier","later"]) assert.equal(reordered[side].fieldsSha256,first[side].fieldsSha256);
  // Keep the map hash, date and company identifier fixed.
  reordered.rows.find(x=>x.ticker==="BOLD").earlier.name="Different publication";
  await identifyLocalDirectories(reordered);
  assert.notEqual(reordered.earlier.fieldsSha256,first.earlier.fieldsSha256);
  assert.equal(reordered.later.fieldsSha256,first.later.fieldsSha256);
  assert.equal(reordered.earlier.snapshotId,first.earlier.snapshotId);
  assert.equal(reordered.earlier.asOf,first.earlier.asOf);
});
