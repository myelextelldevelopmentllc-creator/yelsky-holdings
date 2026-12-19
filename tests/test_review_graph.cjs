const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const {parseEdge, reviewedDecision, snapshot, dependency, filingQueue, evidenceKey} =
  require("../research/relationship_review.js");

const now = Date.parse("2026-12-19T00:00Z");
const reviewed = row => parseEdge({...row, decision:"confirmed", reviewer:"Fixture reviewer",
  reviewed_at:"2026-06-01T00:00:00Z", note:"Test only"});
const [sales, parent, supplier] = filingQueue.map(reviewed);
const params = {focal:sales.source.cik, direction:"both", kind:"", depth:2, cutoff:now, reviewedThrough:now};
const paths = (rows, props={}) => snapshot(rows,{...params,...props});
const input = {metric:"revenue", currency:"USD", scope:"Test", basis:"Net revenue", attest:true,
  start:"2025-01-01", end:"2025-12-31", part:"1", total:"8", partDate:"2026-01-01", totalDate:"2026-01-02",
  partRef:"Part", totalRef:"Total", partUrl:"https://example.invalid/a", totalUrl:"https://example.invalid/b"};
const share = (change={},edge=sales,cutoff=now) => dependency(edge,{...input,...change},cutoff,now);

test("direct review queue matches filing evidence, with no decisions", () => {
  const rows = ["cummins-customer","lucid-relationship","solesence-customer"].flatMap(name =>
    JSON.parse(fs.readFileSync("docs/blueprint/examples/"+name+"-candidates.json")).candidates);
  assert.deepEqual(filingQueue,rows);
  assert.equal(paths(rows).size,0);
  assert.notEqual(evidenceKey(sales),evidenceKey({...sales,evidence_label:"Changed"}));
});

test("strict observation, review and effective cutoffs", () => {
  const published = Date.parse(sales.observed_at);
  assert.equal(paths([sales],{cutoff:published-1}).size,0);
  assert.equal(paths([sales],{cutoff:published}).size,1);
  assert.equal(paths([sales],{reviewedThrough:Date.parse(sales.reviewed_at)-1}).size,0);
  const edge = {...sales,valid_from:"2026-02-11T01:00:00+01:00",valid_until:"2026-03-01T00:00:00Z"};
  for (const [cutoff,count] of [["2026-02-10T23:59:59Z",0],["2026-02-11",1],["2026-03-01",0]])
    assert.equal(paths([edge],{cutoff:Date.parse(cutoff)}).size,count);
  for (const decision of ["rejected","revoked","pending"]) assert.equal(paths([{...sales,decision}]).size,0);
  assert.equal(reviewedDecision({...sales,reviewed_at:"2025-02-01T00:00:00Z"}),false);
  assert.equal(reviewedDecision({...sales,note:" "}),false);
  for (const change of [{observed_at:"2026-02-29T00:00Z"}, {valid_until:"2026-01-01"},
    {source:sales.target}, {evidence_url:"https://user@example.invalid"}, {weight:"1"},
    {target:{...parent.target,identity_evidence_url:"http://example.invalid"}}])
    assert.throws(()=>parseEdge({...sales,...change}));
});

test("traversal preserves ownership and incoming supply direction and exact legal party identity", () => {
  const focal = parent.source.cik, rows = [supplier,parent];
  assert.deepEqual(paths(rows,{focal}).get(supplier.candidate_id),[parent,supplier]);
  for (const props of [{depth:1},{direction:"out"},{kind:"owns"}])
    assert.deepEqual([...paths(rows,{focal,...props}).keys()],[parent.candidate_id]);
  assert.equal(paths(rows,{focal,direction:"in"}).size,0);
  const other = {...supplier,target:{...supplier.target,identity_evidence_url:"https://example.invalid/other"}};
  assert.equal(paths([parent,other],{focal}).size,1);
  const cycle = {...sales,source:sales.target,target:sales.source,candidate_id:"return"};
  assert.equal(paths([cycle,sales],{depth:5,direction:"out"}).size,2);
});

test("exact decimal supplier and buyer shares, no weight substitution or false zero", () => {
  assert.deepEqual(share({}, {...sales,weight:0.75}),{reporter:sales.source,counterparty:sales.target,percent:"12.50%"});
  assert.deepEqual(share({metric:"procurement",basis:"Cost of sales",part:"1.125",total:"3"}),
    {reporter:sales.target,counterparty:sales.source,percent:"37.50%"});
  assert.equal(share({part:"0"}).percent,"0.00%");
  assert.equal(share({part:"0.000000000001"}).percent,"<0.01%");
  assert.equal(share({part:"9007199254740992",total:"9007199254740993"}).percent,">99.99%");
  assert.equal(share({part:"2",total:"3"}).percent,"66.67%");
});

test("withhold incompatible, unsupported, future or uncited amounts", () => {
  for (const change of [{attest:false},{part:""},{part:"-1"},{part:"1e5"},{part:"9"},{partRef:" "},
    {partUrl:"file:///test"},{total:"0"},{total:""},{totalRef:""},{totalUrl:"javascript:void(0)"},
    {partDate:"2026-12-20"},{totalDate:"2025-01-01"},{currency:"US"},{basis:""},{scope:""},
    {metric:"owns"},{start:"2026-01-01"},{end:"2025-02-30"}]) assert.throws(()=>share(change));
  for (const edge of [parent,{...sales,decision:"revoked"},{...sales,valid_from:"2026-01-01T00:00:00Z"}])
    assert.throws(()=>share({},edge));
  assert.throws(()=>share({},sales,Date.parse("2026-01-01")));
});
