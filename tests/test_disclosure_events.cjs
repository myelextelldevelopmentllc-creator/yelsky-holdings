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

// Short primary text controls and the annual report wording cited in docs/DISCLOSURE_EVENTS.md.
const original=scan(["The restructuring, which may include a work force reduction,",
  "which may include costs of employee severance and other costs related to workforce reductions."],"8-K");
assert.equal(original.length,2);
for(const m of original) {
  assert.equal(m.topic,"Workforce");
  assert.equal(m.signal,"Conditional");
  assert.equal(m.detail,"Count not extracted");
}
const update=line("the Company implemented a workforce reduction plan that will result in the termination of 11 employees");
assert.equal(update.detail,"11 employees");
assert.equal(update.cue,"Issuer wording · Implementation wording");
assert.equal(update.effective,null);
assert.equal(line("which the OCC terminated simultaneous with issuance of the Consent Order.").cue,"Disposition uncertain");
assert.equal(line("While no material weaknesses were identified as of December 31, 2025, we previously identified material weaknesses in our internal controls over financial reporting for fiscal years 2024 and 2023").signal,"Check qualification");
assert.equal(line("No material weakness was found.").signal,"Negation or withdrawal");
assert.equal(line("The OCC consent orders continue until terminated.").cue,"Disposition uncertain");
assert.equal(line("The OCC terminated both consent orders.").cue,"Termination language");
assert.equal(line("No work-force reductions were announced.").signal,"Negation or withdrawal");
assert.equal(line("Our workforce reductionism example."),undefined);
assert.equal(line("The workforce grew after a reduction in rates."),undefined);
assert.equal(line("The OCC requires a new order."),undefined);
console.log("Conditional workforce variants, implementation, mixed periods and regulatory disposition controls passed");
