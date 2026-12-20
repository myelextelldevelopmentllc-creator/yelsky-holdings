"use strict";
const assert=require("node:assert/strict");
const {relationshipQueue,graphHistory,graphSelection,snapshot,parseEdge,filingQueue} = require("../research/relationship_review.js");
const issuer=cik=>({kind:"issuer",cik:cik.padStart(10,"0"),name:"Issuer "+cik,private:"hidden detail"});
const edge=(id,source,target,kind="supplies")=>parseEdge({candidate_id:id,source,target,kind,decision:"confirmed",
  observed_at:"2026-02-01T00:00:00Z",reviewed_at:"2026-03-01T00:00:00Z",
  reviewer:"Private reviewer",note:"Private rationale",private:"hidden detail",
  evidence_label:"Synthetic citation "+id,evidence_url:"https://example.invalid/"+id});
const a=edge("a",issuer("1"),issuer("2")), b=edge("b",issuer("2"),issuer("3"));
const c=edge("c",issuer("1"),issuer("4")), d=edge("d",issuer("4"),issuer("5"),"owns");
const options={focal:"0000000001",cutoff:Date.parse("2026-06-01"),
  reviewedThrough:Date.parse("2026-06-01"),direction:"both",depth:2,kind:""};
const rows=[a,b,c,d];
const snapshotIds=(extra={})=>Array.from(snapshot(rows,{...options,...extra}).keys());
assert.deepEqual(snapshotIds(),["a","c","b","d"]);
assert.deepEqual(snapshotIds({direction:"out",depth:1}),["a","c"]);
assert.deepEqual(snapshotIds({kind:"supplies"}),["a","c","b"]);
assert.deepEqual(snapshotIds({direction:"in"}),[]);
assert.deepEqual(snapshotIds({focal:issuer("3").cik,direction:"in"}),["b","a"]);
assert.deepEqual(snapshotIds({reviewedThrough:Date.parse("2026-02-28")}),[]);
assert.deepEqual(snapshotIds({cutoff:Date.parse("2026-01-31")}),[]);
assert.equal(graphSelection(filingQueue,options),null);
for(const change of [{decision:"rejected"},{decision:"revoked"},{decision:undefined},
  {reviewer:""},{note:""},{reviewed_at:"2026-06-01T00:00:01Z"},
  {valid_from:"2026-06-02T00:00:00Z"},{valid_until:"2026-06-01T00:00:00Z"}]) {
  const selected=graphSelection([{...a,...change},b,c,d],options);
  // Without a, b is unreachable. Neither edge is exportable.
  assert.deepEqual(selected.links.map(item=>item.id),["c","d"]);
  assert.deepEqual(selected.links.at(-1).path,["c","d"]);
}
assert.throws(()=>graphSelection([{...a,candidate_id:"extracted-v2:example"}],options),/handoff/);
assert.throws(()=>graphSelection(rows,{...options,direction:"bad"}),/Check graph/);
assert.equal(graphSelection(rows,{...options,direction:"in"}),null);
const file=graphSelection(rows,options);
assert.equal(file.synthetic,true);
assert.equal(file.format,"yelsky-reviewed-graph-v1");
assert.equal(file.links.length,4);
assert.equal(file.as_of,"2026-06-01T00:00:00.000Z");
assert.equal(file.links[0].evidence_url,a.evidence_url);
assert.deepEqual(file.links[2].path,["a","b"]);
assert.doesNotMatch(JSON.stringify(file),/Private reviewer|Private rationale|hidden detail/);
const reverse=graphSelection(rows,{...options,focal:issuer("3").cik,direction:"in"});
assert.equal(reverse.links[0].source.cik,b.source.cik);
assert.equal(reverse.links[0].target.cik,b.target.cik);
assert.deepEqual(reverse.links[1].path,["b","a"]);
const page=graphSelection([c,a],{...options,depth:1});
assert.deepEqual(page.links.map(item=>item.id),["c","a"]);
const history=graphHistory();
const state={focal:issuer("1").cik,mode:"then",asOf:"2026-06-01",depth:"2",direction:"both",kind:""};
history.remember({...state,private:"hidden detail"});
history.remember(state);
assert.equal(history.back,false);
history.remember({...state,focal:issuer("2").cik});
history.remember({...state,asOf:"2026-05-01",mode:"now"});
assert.equal(history.forward,false);
assert.equal(history.move(-1).focal,issuer("2").cik);
assert.deepEqual(history.move(-1),state);
assert.equal(history.move(-1),null);
assert.equal(history.move(1).focal,issuer("2").cik);
history.remember({...state,kind:"owns"});
assert.equal(history.move(1),null);
assert.equal(history.move(-1).focal,issuer("2").cik);
history.clear();
assert.equal(history.move(-1),null);
assert.equal(history.forward,false);
for(let i=0;i<200;i++) history.remember({...state,focal:String(i)});
let steps=0;
while(history.move(-1)) steps++;
assert.equal(steps,99);

const format="yelsky-disclosed-relationships-v1";
const candidates=relationshipQueue({format,candidates:[a,b]});
assert.equal(candidates.ledger,false);
assert.equal(candidates.edges.length,2);
assert.equal(relationshipQueue({format,decisions:[c]}).ledger,true);
for (const bad of [null,{},[],{format:"other",candidates:[a]},
    {format,candidates:[a],decisions:[b]},{format,candidates:null,decisions:[b]},
    {format,decisions:[a,{...b,candidate_id:a.candidate_id}]},
    {format,decisions:[a,null]},{format,candidates:[a,{...b,observed_at:"2026-02-30T00:00:00Z"}]},
    {format,decisions:[]},{format,candidates:""},{format,decisions:[a,{...b,source:b.target}]},
    {format,decisions:[b,{...a,evidence_url:"javascript:alert(1)"}]}])
  assert.throws(()=>relationshipQueue(bad));
const limit=Array.from({length:1000},(_,i)=>({...a,candidate_id:"r"+i}));
assert.equal(relationshipQueue({format,candidates:limit}).edges.length,1000);
assert.throws(()=>relationshipQueue({format,candidates:[...limit,b]}),/invalid_relationship_rows/);
