const assert = require("node:assert/strict");
const vm = require("node:vm");
const prefix = vm.runInNewContext(require("node:fs").readFileSync("research/identity_review.js","utf8")+"\nlistingPrefix");
const timeline = ["First",null,"Second"].map((name,i)=>{
  const snapshot_id = "s"+i;
  return {snapshot_id,observed_at:"2026-01-0"+(i+1)+"T00:00:00.000001Z",
    status:name?"present":"not_observed",observation:name?{ticker:"AAA",exchange:"N",source_file:"fixture",snapshot_id,
      cik:String(i+1),security_name:name}:null};
});
const a = {as_of:timeline[2].observed_at,filters:{ticker:"AAA",exchange:null},snapshot_count:3,slot_count:1,
  instrument_resolution:"unresolved",slots:[{ticker:"AAA",exchange:"N",timeline,review_flags:["future flag"]}]};
const early = prefix(a,"2026-01-02");
assert.equal(early.rows.length,2);
assert.match(early.flags[0],/latest gap/);
assert.doesNotMatch(JSON.stringify(early),/Second|conflict|future flag|reappeared/);
assert.match(prefix(a,"2026-01-03").flags[0],/conflicting CIKs, name changed, reappeared/);
assert.equal(prefix(a,"2025-12-31").rows.length,0);
assert.throws(()=>prefix({...a,as_of:"2026-01-03T00:00:00Z"},"2026-01-03"));
assert.throws(()=>prefix({...a,slots:[...a.slots,...a.slots],slot_count:2},"2026-01-03"));
assert.throws(()=>prefix(a,"2026-02-29"));
timeline[0].observation.exchange="X";
assert.throws(()=>prefix(a,"2026-01-03"));
console.log("Listing prefix, gaps, conflicts, exact cutoff, dates and slot integrity passed");
