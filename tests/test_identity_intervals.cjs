"use strict";
const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const {listingPrefix,siteDirectory,entityCrosswalk,compareListingSnapshots}=vm.runInNewContext(
  fs.readFileSync("research/identity_review.js","utf8")+";({listingPrefix,siteDirectory,entityCrosswalk,compareListingSnapshots})");
const list=rows=>Array.from(rows);
const snapshot=(date,id,rows)=>({as_of:date,snapshot_id:id.repeat(64),rows,
  sec_issuers:new Set(rows.map(row=>Number(row.cik))).size});
const first={ticker:"ABC",exchange:"N",cik:12,name:"First issuer",sic:"3571"};
const middle={...first,cik:"0000000012",exchange:"NASDAQ",ticker:"ABC-B"};
const later={...first,cik:"0012",name:"Later name"};
const alias={...first,ticker:"NAME",name:"Prior name only"};
const old=snapshot("2026-01-01","a",[first,middle,alias]);
const current=snapshot("2026-01-02","b",[later,middle,{...alias,ticker:"NEW"}]);
for(const s of [old,current]){
  const venues=entityCrosswalk(s,{mode:"venues"});
  assert.equal(venues.multipleVenues,1);
  assert.equal(venues.availableIssuers,1);
  assert.equal(venues.issuers[0].cik,"0000000012");
  assert.equal(venues.issuers[0].distinctListings,3);
  assert.equal(venues.collisions,0);
  assert.equal(siteDirectory(s.rows,"12").length,3);
}
const reused={...first,cik:23,name:"Second issuer"};
const ambiguous=snapshot("2026-01-02","b",[first,reused]);
const collisions=entityCrosswalk(ambiguous,{mode:"collisions"});
assert.equal(collisions.issuers.length,2);
assert.ok(collisions.issuers.every(i=>i.flags.includes("Same venue and ticker under different CIKs")));
const repeated=entityCrosswalk(snapshot("2026-01-02","b",[first,later]),{mode:"collisions"});
assert.equal(repeated.collisions,1);
assert.equal(repeated.issuers[0].listings.length,2);
assert.equal(entityCrosswalk(snapshot("2026-01-01","a",[{...first,cik:[12]}])).excluded,1);
assert.equal(siteDirectory([{...first,cik:[12]}],"12").length,0);
assert.equal(siteDirectory([null,{}, {...first,ticker:12},{...first,name:42}],"company").length,0);

const a=entityCrosswalk(old), b=entityCrosswalk(current);
const before=JSON.stringify([a,b]);
const diff=compareListingSnapshots(a,b);
const change=key=>diff.rows.find(r=>r.ticker===key);
assert.deepEqual(list(change("ABC").changes),["Name changed"]);
assert.equal(change("ABC").earlier.cik,change("ABC").later.cik);
assert.equal(change("ABC-B").changes.length,0);
assert.equal(change("NAME").later,null);
assert.deepEqual(list(change("NAME").changes),["Only earlier"]);
assert.equal(change("NEW").earlier,null);
assert.equal(JSON.stringify([a,b]),before);
const replacement=entityCrosswalk(snapshot("2026-01-03","c",[reused]));
assert.match(compareListingSnapshots(a,replacement).rows.find(r=>r.ticker==="ABC").changes[0],/possible ticker reuse/);
assert.throws(()=>compareListingSnapshots(b,a));
assert.throws(()=>compareListingSnapshots(a,a));
assert.throws(()=>compareListingSnapshots(a,collisions));
assert.throws(()=>compareListingSnapshots(a,repeated));
assert.throws(()=>compareListingSnapshots(entityCrosswalk(old,{field:"ticker",identifier:"ABC"}),b));
for (const spoil of [
  d=>d.asOf="2026-02-30", d=>d.asOf=b.asOf, d=>d.snapshotId=b.snapshotId, d=>d.selected++,
  d=>d.availableIssuers++, d=>d.excluded++, d=>d.related++, d=>d.complete=false, d=>d.complete="true",
  d=>d.issuers[0].listings[0].matched=false, d=>d.issuers[0].listings[0].venue="",
  d=>d.issuers[0].cik="0", d=>d.issuers[0].listings[0].sic="bad"
]){
  const data=structuredClone(a);
  spoil(data);
  assert.throws(()=>compareListingSnapshots(data,b));
}

// Same company under two venue labels. A second name, gap, unresolved
// observations and a conflicting CIK must not create a continuous security.
function audit(count=8){
  const slots=["NASDAQ","N"].map(exchange=>({ticker:"ABC",exchange,review_flags:["FUTURE SECRET"],
    timeline:Array.from({length:count},(_,i)=>{
      const snapshot_id="snapshot-"+i;
      const second=exchange==="N";
      const gap=second && i===3;
      const obs={snapshot_id,ticker:"ABC",exchange,security_name:second && i>=2?"Other label":"First issuer",
        cik:second && i>=6?null:second && i>=4?23:i%2?"0000000012":12,source_file:"directory",private:"PRIVATE"};
      const observed_at=new Date(Date.UTC(2026,0,1)+i*86400000).toISOString().replace(".000Z",".000001Z");
      return {snapshot_id,observed_at,sec_snapshot_id:"sec-"+i,source_hashes:{other:"other"+i,nasdaq:"nasdaq"+i},
        status:gap?"not_observed":"present",observation:gap?null:obs};
    })}));
  return {slots,slot_count:slots.length,snapshot_count:count,filters:{ticker:"ABC",exchange:null},
    as_of:slots[0].timeline.at(-1).observed_at,instrument_resolution:"unresolved"};
}
const sample=audit(), unchanged=JSON.stringify(sample);
const early=listingPrefix(sample,"2026-01-02");
assert.equal(early.rows.length,4);
assert.equal(early.intervals.length,2);
assert.equal(early.flags.length,0);
assert.ok(early.intervals.every(i=>i.count===2 && i.cik==="0000000012"));
assert.doesNotMatch(JSON.stringify(early),/PRIVATE|FUTURE|Other label|snapshot-2|0000000023/);
const gap=listingPrefix(sample,"2026-01-04");
assert.match(gap.flags[0],/latest gap/);
assert.doesNotMatch(JSON.stringify(gap),/reappeared|possible ticker reuse|0000000023/);
const all=listingPrefix(sample,"2026-01-08");
assert.ok(all.observations.every((o,i)=>!i || all.observations[i-1].observedAt<=o.observedAt));
assert.deepEqual(list(all.intervals.filter(i=>i.venue==="N").map(i=>i.count)),[2,1,2,1,1]);
assert.equal(all.intervals.find(i=>i.venue==="NASDAQ").count,8);
assert.equal(all.intervals.find(i=>i.venue==="N").lastSnapshot,"snapshot-1");
assert.match(all.observations.find(r=>r.cik==="0000000023").review.join(" "),/Reappeared.*possible ticker reuse/);
assert.equal(JSON.stringify(sample),unchanged);
const unknown=audit();
unknown.slots[1].timeline[2].observation.cik=null;
assert.match(listingPrefix(unknown,"2026-01-05").observations.find(r=>r.cik==="0000000023").review.join(" "),
  /possible ticker reuse/);
for (const spoil of [
  t=>t[1].observed_at=t[0].observed_at, t=>t[1].snapshot_id=t[0].snapshot_id,
  t=>t[1].observed_at="2026-01-01T00:00:00Z", t=>t[0].source_hashes.nasdaq="conflict",
  t=>t[0].observation.cik=["12"], t=>t[0].observation.cik=0, t=>t[0].observation.cik=-1,
  t=>t[0].observation.cik="12345678901", t=>t[0].observation.cik=true,
  t=>t[1].observation.exchange="Z", t=>t[1].observation.snapshot_id="mismatch"
]){
  const bad=structuredClone(sample);
  spoil(bad.slots[1].timeline);
  assert.throws(()=>listingPrefix(bad,"2026-01-08"));
}
const large=audit(2500);
assert.equal(listingPrefix(large,"2034-12-31").rows.length,5000);
assert.throws(()=>listingPrefix(audit(2501),"2034-12-31"));
console.log("SEC venue conflicts, dated aliases, CIK normalization, cutoff-only intervals, gaps, possible reuse and bounds passed.");
