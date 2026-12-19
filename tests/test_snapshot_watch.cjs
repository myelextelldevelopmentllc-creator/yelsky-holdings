const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const source=fs.readFileSync("research/market_views.js","utf8");
const compare=vm.runInNewContext(source.slice(source.indexOf("function compareFilingPublication("),
  source.indexOf("function mountPublicationWatch("))+";compareFilingPublication");
const current={snapshot_id:"a".repeat(64),as_of:"2026-11-17"};
const manifest={...current,release_policy:"sec_issuers_v1",sec_issuers:4471,
  latest:{filings:"2026-11-14",financial_facts:"2026-11-15"}};
const changed={snapshot_id:"b".repeat(64)};
const check=fields=>compare(current,{...manifest,...fields},new Date("2026-11-18T00:00:00Z"));
assert.match(check({build_commit:"unrelated"}),/^Same SEC snapshot/);
assert.match(check(changed),/^Different snapshot/);
assert.match(check({...changed,as_of:"2026-11-18"}),/^Later cutoff/);
assert.match(check({...changed,as_of:"2026-11-16"}),/^Older publication/);
for (const invalid of [{as_of:"2026-11-18"},{...changed,as_of:"2026-11-19"},{snapshot_id:null},
    {sec_issuers:0},{sec_issuers:4444.9},{release_policy:"other"},{latest:null},
    {latest:{...manifest.latest,filings:"2026-11-17"}},
    {latest:{...manifest.latest,financial_facts:"2026-11-19"}},
    {latest:{...manifest.latest,financial_facts:"2026-02-29"}}])
  assert.throws(()=>check(invalid));
console.log("Four publication states and ten invalid or inconsistent manifests passed");
