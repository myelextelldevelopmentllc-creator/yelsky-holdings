const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const {scan,earlier,lineage}=vm.runInNewContext(fs.readFileSync("research/fmp_research.js","utf8")+
  ";({scan:filingPassages,earlier:earlierDisclosures,lineage:disclosureLineage})");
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

// Check exact topic-relative locators, including an earlier match with no finding.
for(const topic of ["Tone","Workforce","Regulatory"]) {
  const candidate=(report,entry)=>({report,m:{topic},entry,review:"Relevant"});
  const untouched=candidate(prior,null);
  const base=candidate(prior,{outcome:"Original disclosure",party:"Sample  Issuer"});
  const changed=candidate(report,{outcome:"Updates earlier terms",party:"sample issuer",prior:"A",passageIndex:"1"});
  const last=candidate({...report,filed:"2025-08-15",accession:"C"},
    {outcome:"Reaffirms earlier terms",party:"Sample Issuer",prior:"B",passageIndex:"0"});
  const rows=[untouched,base,changed,last];
  const status=()=>lineage(rows).get(last);
  assert.equal(status(),"Analyst chain to original · 2 links");
  base.review="False positive";
  assert.match(status(),/False positive/);
  base.review="Relevant";
  changed.entry.party="Another issuer";
  assert.match(status(),/named parties differ/);
  changed.entry.party=base.entry.party;
  changed.entry.passageIndex="0";
  assert.match(status(),/finding missing/);
  changed.entry.passageIndex="";
  assert.match(status(),/unavailable/);
  changed.entry.passageIndex="1";
  for(const override of [{cik:"2"},{period:"2025-03-31"},{form:"8-K"},{filed:report.filed}]) {
    base.report={...prior,...override};
    assert.match(status(),/unavailable/);
  }
  base.report=prior;
  const other=candidate({...report,filed:"2025-08-12",accession:"D"},{...changed.entry});
  rows.push(other);
  assert.match(status(),/multiple findings/);
  other.review="Needs context";
  assert.equal(status(),"Analyst chain to original · 2 links");
  changed.entry.outcome="Withdraws earlier terms";
  assert.match(status(),/earlier withdrawal/);
  changed.entry.outcome="Scope unresolved";
  assert.match(status(),/check scope/);
  changed.entry.outcome="Updates earlier terms";
  changed.entry.prior="";
  assert.match(status(),/no earlier passage/);
}
console.log("Three-topic amendment links, attribution, branch conflicts, review changes and withdrawals passed.");

const audit="Our audit included assessing the risk that a material weakness exists.";
assert.equal(line(audit).signal,"Check qualification");
assert.match(line(audit).cue,/Audit procedure/);
assert.equal(line(audit+" We identified a material weakness.").signal,"Check qualification");
assert.equal(line("The company identified a material weakness.").signal,"Negative wording");
assert.equal(line("Our audit revealed a material weakness.").signal,"Negative wording");
for(const procedure of [
  "Our audit included assessing the risks that material weaknesses exist.",
  "Audit procedures assessed the risk that a material weakness may exist.",
  "Our audit assessed the risk that a material weakness existed.",
]) {
  assert.match(line(procedure).cue,/Audit procedure/);
  assert.equal(line(procedure).signal,"Check qualification");
}
assert.equal(line("Our audit confirmed material weaknesses existed.").signal,"Negative wording");

const termination=line("The company issued a news release announcing that its consent order with the Office of the Comptroller of the Currency had terminated.");
assert.equal(termination.topic,"Regulatory");
assert.equal(termination.detail,"Office of the Comptroller of the Currency");
assert.equal(termination.cue,"Termination language");
assert.equal(line("We issued a press release about an OCC consent order.").cue,"Disposition unspecified");
assert.equal(line("We issued a press release stating the OCC terminated a consent order and issued another.").cue,"Disposition uncertain");
assert.equal(line("We issued a news release announcing we entered into a consent order with the OCC.").cue,"Initiation language");
assert.equal(line("The Office of the Comptroller of the Currency issued a news release."),undefined);
