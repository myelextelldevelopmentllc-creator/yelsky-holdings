const assert = require("node:assert/strict"), test = require("node:test");
const {parseEdge,exposurePreview} = require("../research/relationship_review.js");

const issuer = i => ({kind:"issuer",name:"Synthetic "+i,cik:String(i).padStart(10,"0")});
const edge = (source,target,kind="supplies") => parseEdge({
  candidate_id:source+"-"+target,source:issuer(source),target:issuer(target),kind,weight:.9,
  evidence_url:"https://example.invalid/filing", evidence_label:"Synthetic exhibit",
  observed_at:"2026-02-01T00:00:00Z",reviewed_at:"2026-03-01T00:00:00Z",
  decision:"confirmed", reviewer:"Synthetic",note:"Fixture only"
});
const a=edge(1,2), b=edge(1,3), c=edge(4,1), peer=edge(1,5,"competes_with");
const cutoff=Date.parse("2026-06-01"), params={focal:issuer(1).cik,direction:"both",cutoff,reviewedThrough:cutoff};
const input={metric:"revenue",start:"2025-01-01",end:"2025-12-31",basis:"Net sales",currency:"USD",
  scope:"Consolidated",part:"35",total:"100",partDate:"2026-03-01",totalDate:"2026-03-01",attest:true,
  partUrl:"https://example.invalid/a",partRef:"A",totalUrl:"https://example.invalid/b",totalRef:"B"};
const saved=(decision,change={})=>[decision.candidate_id,{decision,input:{...input,...change},at:Date.parse("2026-03-10")}];
const show=(edges,values=[],opts={},metric="revenue",basis)=>exposurePreview(edges,{...params,...opts},new Map(values),metric,basis);

test("only direct confirmed peers enter the competitor lane, no legacy weight inference",()=>{
  const rows=show([a,c,peer,edge(4,5,"competes_with"),edge(6,1,"owns"),edge(1,7,"owns"),
    {...edge(1,8,"competes_with"),decision:"rejected"},{...edge(1,9),decision:"revoked"}]).rows;
  assert.deepEqual(rows.map(r=>r.lane),["Customer","Supplier","Competitor","Owner","Owned entity"]);
  assert.ok(rows.every(r=>r.measure===null));
  assert.equal(show([a,c],[],{direction:"in"}).rows[0].party.cik,c.source.cik);
  assert.equal(show([a,c],[],{kind:"competes_with"}).rows.length,0);
});

test("signed direction, zero versus unknown and exclusive reporter metric",()=>{
  const links=[saved(a),saved(b,{part:"0"}),saved(c,{metric:"procurement"}),saved(peer)];
  const sales=show([a,b,c,peer],links);
  assert.deepEqual(sales.rows.map(r=>r.measure?.ratio),[.35,0,undefined,undefined]);
  assert.equal(sales.rows[1].measure.percent,"0.00%");
  assert.deepEqual(show([a,b,c,peer],links,{},"procurement").rows.map(r=>r.measure?.ratio),
    [undefined,undefined,.35,undefined]);
  assert.equal(show([a],links,{focal:a.target.cik}).rows[0].measure,null);
});

test("a shared denominator, scope, period, currency and source are required",()=>{
  for (const change of [{total:"101"},{basis:"Segment"},{scope:"Other"},{start:"2025-01-02"},
    {totalRef:"B2"},{totalUrl:"https://example.invalid/c"},{currency:"GBP"},{totalDate:"2026-03-02"}]) {
    const links=[saved(a),saved(b,change)];
    const model=show([a,b],links);
    assert.equal(model.groups.size,2);
    assert.equal(model.rows[1].measure,null);
    const next=show([a,b],links,{},"revenue",[...model.groups.keys()][1]);
    assert.equal(next.rows[0].measure,null);
    assert.ok(next.rows[1].measure);
  }
});

test("suppress later confirmation, disclosure, calculation and changed evidence",()=>{
  const date=Date.parse;
  assert.equal(show([a],[saved(a)],{cutoff:date("2026-01-01")}).rows.length,0);
  assert.equal(show([a],[saved(a)],{reviewedThrough:date("2026-02-28")}).rows.length,0);
  assert.equal(show([a],[saved(a)],{reviewedThrough:date("2026-03-09")}).rows[0].measure,null);
  assert.equal(show([a],[saved(a)],{cutoff:date("2026-02-28")}).rows[0].measure,null);
  assert.equal(show([{...a,evidence_label:"New"}],[saved(a)]).rows[0].measure,null);
  for(const change of [{total:"0"},{attest:false},{partUrl:"file:///local"},{totalDate:"2026-06-02"}])
    assert.equal(show([a],[saved(a,change)]).rows[0].measure,null);
});
