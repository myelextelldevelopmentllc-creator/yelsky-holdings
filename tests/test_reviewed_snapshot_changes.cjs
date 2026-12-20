"use strict";
const assert=require("node:assert/strict");
const {compareReviewedPaths:compare,parseEdge}=require("../research/relationship_review.js");
const issuer=i=>({kind:"issuer",name:"Test issuer "+i,cik:String(i).padStart(10,"0")});
const make=(id,a,b,extra={})=>parseEdge({candidate_id:id,kind:"supplies",source:issuer(a),target:issuer(b),
  decision:"confirmed",observed_at:"2018-01-01T00:00:00Z",reviewed_at:"2018-01-02T00:00:00Z",
  reviewer:"Private name",note:"Private rationale",evidence_label:"Citation "+id,
  evidence_url:"https://example.invalid/"+id,...extra});
const earlier="2018-01-02",cutoff=Date.parse("2018-01-04T23:59:59.999Z");
const opts={focal:issuer(1).cik,direction:"out",depth:3,cutoff,reviewedThrough:cutoff,kind:""};
const edges=[
  make("old",1,2,{valid_until:"2018-01-03T00:00:00Z"}),
  make("common",1,4),make("hop",4,2),make("end",2,3),
  make("starts",1,5,{valid_from:"2018-01-03T00:00:00Z"}),
  make("late-review",1,6,{reviewed_at:"2018-01-03T00:00:00Z"}),
  make("future",1,7,{observed_at:"2018-01-05T02:00:00Z",reviewed_at:"2018-01-05T03:00:00Z"}),
  make("removed",1,8,{decision:"revoked"}),make("rejected",1,9,{decision:"rejected"}),
  make("inbound",10,1,{kind:"owns"}),make("disconnected",11,12)
];
const run=(filter="changes",q="",settings={},mode="then")=>compare(edges,{...opts,...settings},earlier,mode,filter,q);
const ids=view=>view.items.map(x=>x.edge.candidate_id).sort().join();
const changed=run();
assert.equal(changed.beforeSize,4);
assert.equal(changed.afterSize,5);
assert.deepEqual(changed.counts,{entered:2,left:1,rerouted:1,same:2});
assert.equal(ids(changed),"end,late-review,old,starts");
assert.equal(ids(run("all")),"common,end,hop,late-review,old,starts");
assert.equal(ids(run("left")),"old");
assert.equal(ids(run("same")),"common,hop");
assert.equal(ids(run("entered")),"late-review,starts");
assert.equal(ids(run("entered","",{},"now")),"starts");
assert.equal(ids(run("all"," Citation old ")),"end,old");
assert.equal(ids(run("rerouted","Citation old")),"end");
assert.equal(ids(run("rerouted","Citation common")),"end");
assert.equal(ids(run("rerouted","Test issuer 4")),"end");
assert.equal(ids(compare(edges,opts,earlier,"then","all","Citation old","edge")),"old");
assert.equal(ids(compare(edges,opts,earlier,"then","all","Citation common","edge")),"common");
assert.equal(ids(compare(edges,opts,earlier,"then","rerouted","Test issuer 4","edge")),"");
assert.throws(()=>compare(edges,opts,earlier,"then","all","","invalid"),/comparison day/);
assert.equal(ids(run("all","private")),"");
assert.equal(ids(run("all","0000000003")),"end");
assert.equal(ids(run("all","issuer 2")),"end,hop,old");
assert.equal(ids(run("all","",{direction:"in"})),"inbound");
assert.equal(ids(run("all","",{kind:"owns"})),"");
assert.equal(ids(run("left","",{depth:2})),"end,old");
assert.equal(ids(run("all","",{depth:1})),"common,late-review,old,starts");
const delta=run("rerouted").items[0];
assert.equal(delta.before.map(r=>r.candidate_id).join(),"old,end");
assert.equal(delta.after.map(r=>r.candidate_id).join(),"common,hop,end");
assert.equal(delta.edge.evidence_url,"https://example.invalid/end");
assert.equal(changed.baseline.cutoff,Date.parse("2018-01-02T23:59:59.999Z"));
assert.equal(changed.baseline.reviewedThrough,changed.baseline.cutoff);
assert.equal(run("all","",{},"now").baseline.reviewedThrough,cutoff);
const now={reviewedThrough:Date.parse("2018-01-06")};
assert.ok(!ids(run("all","",now,"now")).includes("future"));
assert.throws(()=>run("all","",now),/comparison day/);
assert.throws(()=>run("all","",{reviewedThrough:cutoff-1},"now"),/comparison day/);
assert.throws(()=>run("all","",{focal:""}),/comparison day/);
assert.throws(()=>run("all","",{depth:0}),/depth/);
assert.throws(()=>run("other"),/comparison day/);
assert.throws(()=>run("all","",{},"future"),/comparison day/);
assert.throws(()=>compare(edges.concat(edges[0]),opts,earlier,"then"),/one current review/);
for(const day of ["invalid","2018-02-29","2018-01-04","2018-01-05",null]){
  assert.throws(()=>compare(edges,opts,day,"then"),/calendar|comparison day/);
}
// If an entire route expires, the earlier view remains inspectable even with no current edges.
const vanished=compare([edges[0],edges[3]],opts,earlier,"then");
assert.equal(vanished.afterSize,0);
assert.equal(ids(vanished),"end,old");
const tied=[make("A",1,2),make("B",1,3),make("C",2,4),make("D",3,4),make("E",4,5)];
const route=compare(tied,opts,earlier,"then","all");
assert.equal(route.counts.same,5);
assert.equal(route.items.find(x=>x.edge.candidate_id==="E").after[0].candidate_id,"A");
assert.equal(compare(tied,opts,earlier,"then").items.length,0);
assert.equal(compare([],opts,earlier,"then").items.length,0);
