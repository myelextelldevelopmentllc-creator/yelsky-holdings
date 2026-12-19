const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const {scan,earlier}=vm.runInNewContext(fs.readFileSync("research/fmp_research.js","utf8")+
  ";({scan:filingPassages,earlier:earlierDisclosures})");
const line=s=>scan([s],"8-K")[0];
const reduction=line("The Company approved a reduction in workforce of 8%, effective immediately.");
assert.match(reduction.cue,/Issuer wording · Approval wording · Percentage mentioned 8% · Relative date only/);
assert.equal(reduction.effective,null);
assert.equal(reduction.detail,"Count not extracted");
assert.match(line("Our supplier may implement a reduction in force.").cue,/Other party mentioned · Check qualification/);
assert.equal(line("The Company implemented a reduction in force affecting 12 members of its workforce.").detail,"12 members of its workforce");
assert.equal(line("Layoffs affected 2,100 workers and 55 positions.").detail,"Multiple counts · review");
assert.equal(line("Layoffs affected 3.5 positions.").detail,"Count not extracted");
assert.equal(line("The OCC terminated its consent order.").cue,"Termination language");
assert.equal(line("The FTC issued a consent order.").cue,"Initiation language");
for(const sentence of ["The OCC may terminate its consent order.","The OCC has not terminated the consent order.",
  "The OCC terminated one consent order and issued another."]) assert.equal(line(sentence).cue,"Disposition uncertain");
assert.equal(line("The material weaknesses were remediated.").signal,"Review remediation");
assert.equal(line("The material weakness was not remediated.").signal,"Check qualification");
assert.equal(line("The material weakness remains unremediated.").signal,"Negative wording");
assert.equal(line("A material weakness remains unremediated.").cue,"Unremediated wording");
const report={cik:"1",period:"2025-06-30",form:"10-Q/A",accession:"B",filed:"2025-08-10",matches:[reduction]};
const prior={...report,form:"10-Q",accession:"A",filed:"2025-08-01"};
const others=[{cik:"2"},{period:"2025-03-31"},{form:"8-K"},{filed:"2025-08-10"},{filed:"2025-08-11"},
  {accession:"B"},{matches:[line("Costs deteriorated.")]}].map(x=>({...prior,...x}));
const hits=earlier({report,m:reduction},[report,prior,...others]);
assert.equal(hits.length,1);
assert.equal(hits[0].accession,"A");
console.log("Party cues, relative dates, ambiguous counts, termination, remediation and earlier filing checks passed");
