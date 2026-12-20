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

// Short controlled variants of reporting patterns in SEC primary documents.
// 0001422105-13-000166 (Item 2.05), 0000950170-23-036187 (Item 2.05)
// and 0001104659-24-079001 (Item 8.01). They do not represent full filings.
const plan=line("On December 17, 2013, the Company announced planned workforce reductions involving approximately 190 employees and contract workers.");
assert.equal(plan.detail,"approximately 190 employees and contract workers");
assert.match(plan.cue,/Plan wording · Announcement date cue 2013-12-17/);
assert.equal(plan.effective,null);
const approve=line("On July 27, 2023, the board approved a plan to reduce the Company’s workforce by approximately 255 employees, about 34% of the total.");
assert.equal(approve.detail,"approximately 255 employees");
assert.match(approve.cue,/Approval wording · Percentage mentioned 34% · Approval date cue 2023-07-27/);
assert.equal(approve.effective,null);
const notice=line("On May 12, 2025, we notified staff of a reduction in force.");
assert.equal(notice.signal,"Review");
assert.match(notice.cue,/Notification wording · Notice date cue 2025-05-12/);
assert.equal(notice.effective,null);
assert.match(line("On 2025-02-28 we implemented a plan to reduce our workforce.").cue,/Implementation date cue 2025-02-28/);
for(const phrase of [
  "On May 7, 2025 we may reduce our workforce.",
  "On 2025-02-29 we implemented a workforce reduction.",
  "On 2025-03-12 we announced and approved layoffs.",
  "On 2025-03-12 our vendor announced layoffs.",
  "On 2025-03-12 we did not implement the approved layoffs.",
  "On 2025-03-12 we announced another project. Layoffs had begun.",
  "On 2025-03-12 we announced layoffs effective 2025-04-01."
]) assert.ok(!line(phrase).cue.includes("date cue"));
assert.equal(line("On 2025-03-12 we announced layoffs effective 2025-04-01.").effective,"2025-04-01");
assert.equal(line("We reduce our workforce costs by lowering energy use."),undefined);
assert.equal(line("Our bank entered into an amendment to the 2020 OCC consent order.").cue,"Amendment language");
assert.equal(line("The OCC consent order was amended.").cue,"Amendment language");
assert.equal(line("The OCC may enter into an amendment to the consent order.").cue,"Disposition uncertain");
assert.equal(line("The OCC terminated the amended consent order.").cue,"Disposition uncertain");
assert.equal(line("A change to staffing was approved."),undefined);
console.log("Disclosure dates, notice, workforce plan and order amendment checks passed");

const upcoming=line("The company announced it will reduce its workforce by 10% effective December 31, 2025.");
assert.match(upcoming.cue,/Plan wording/);
assert.equal(upcoming.effective,"2025-12-31");
const scheduled=line("The company announced a reduction in force to be implemented on 2025-12-31.");
assert.match(scheduled.cue,/Plan wording · Planned implementation date cue 2025-12-31/);
assert.equal(scheduled.effective,null);
for(const edge of [
  "Layoffs previously scheduled for implementation on June 1, 2025 were cancelled.",
  "We did not announce a reduction in force to be implemented on 2025-09-01.",
  "The layoffs are scheduled for implementation on 2025-02-30.",
  "Our competitor announced layoffs to be implemented on December 3, 2025."
]) assert.ok(!line(edge).cue.includes("date cue"));
for(const staff of ["~190 employees","190 FTEs","190 staff","190 staff members","190 positions"])
  assert.equal(line("The workforce reduction affects "+staff+".").detail,staff);
console.log("Planned implementation and effective disclosures remain separate");

for(const phrase of [
  "The reduction in force may become effective December 31, 2025.",
  "We did not implement the workforce reduction effective September 1, 2025.",
  "A proposed reduction in force effective 2025-12-01 was postponed.",
  "The OCC consent order effective 2025-03-19 was withdrawn.",
  "Our layoffs effective 2025-02-28 were canceled.",
  "The workforce reduction is subject to approval, effective May 1, 2025."
]) assert.equal(line(phrase).effective,null);
for(const phrase of ["cut 500 jobs","terminate 500 employees","implement a workforce reduction","eliminate 200 positions"])
  assert.match(line("We will "+phrase+".").cue,/Plan wording/);
assert.equal(line("We eliminated 200 positions effective May 1, 2025.").effective,"2025-05-01");
console.log("Unconfirmed effective dates suppressed and projected employment cuts flagged");

assert.match(line("We reviewed operating costs. On May 12, 2026, we notified staff of a reduction in force.").cue,/Notice date cue 2026-05-12/);
for(const ambiguous of [
  "On May 1, 2026 we reviewed costs. On June 1, 2026 we approved layoffs.",
  "One division announced layoffs. On June 1, 2026 we approved a workforce reduction."
]) assert.ok(!line(ambiguous).cue.includes("date cue"));

// Pacific Biosciences 8-K, 0001299130-26-000117, Item 2.05.
// Projected completion must not read as completed implementation.
for (const future of [
  "The Company expects that the Reduction in Force will be completed by year end.",
  "Our workforce reduction is expected to be completed next month.",
  "On July 30, 2026, our layoffs will have been completed.",
  "We anticipate that layoffs will be implemented in stages.",
  "On July 30, 2026, employees will be laid off as part of a reduction in force.",
  "Our workforce reduction should be fully completed next quarter."
]) {
  const candidate=line(future);
  assert.equal(candidate.cue,(future.includes(", employees")?"Party unresolved":"Issuer wording")+" · Check qualification");
  assert.equal(candidate.effective,null);
}
assert.match(line("We completed the reduction in force on July 30, 2026.").cue,/Implementation wording/);
assert.match(line("Our workforce reduction will be implemented in stages.").cue,/Plan wording/);
console.log("Expected completion remains distinct from implemented workforce reductions");

const {readItem,publicCases,docLink}=vm.runInNewContext(fs.readFileSync("research/fmp_research.js","utf8")+
  ";({readItem:secSubmissionReview,publicCases:workforceFilings,docLink:filingDocument})");
const exitText=(form,body)=>`<SEC-HEADER>
ACCESSION NUMBER: 0000000321-26-000099
CONFORMED SUBMISSION TYPE: ${form}
CONFORMED PERIOD OF REPORT: 20260930
FILED AS OF DATE: 20261028
CENTRAL INDEX KEY: 0000320193
</SEC-HEADER>
<DOCUMENT>
<TYPE>${form}
<SEQUENCE>1
<TEXT>${body}</TEXT>
</DOCUMENT>
<DOCUMENT>
<TYPE>EX-99
<SEQUENCE>2
<TEXT>Item 2.05. Costs Associated with Exit or Disposal Activities
We reduced our workforce in this exhibit alone.</TEXT>
</DOCUMENT>`;
const exitHeading="Item&nbsp;2.05. Costs Associated with Exit or Disposal Activities.";
const clause205="Our facility closure will result in additional charges in the coming fiscal year.";
for(const form of ["8-K","8-K/A"]) {
  for(const heading of [exitHeading,"Item 2.05 &mdash; Costs Associated with Exit or Disposal Activities","ITEM 2.05 — Costs Associated with Exit or Disposal Activities",
    "<div>Item 2.05</div><div>Costs Associated with Exit or Disposal Activities</div>"]) {
    for(const end of ["Item 5.02. Officers","SIGNATURES","Forward-Looking Statements"]) {
      const data=exitText(form,heading+"\n"+clause205+"\n"+end+"\nOther business after the item.");
      const r=readItem(data,320193,"2026-10-28");
      assert.equal(r.items.length,1);
      assert.equal(r.items[0].item,"2.05");
      assert.equal(r.items[0].paragraphs.at(-1),clause205);
      assert.equal(readItem(data,320193,"2026-10-28","passages").matches.length,0);
    }
  }
}
for(const body of ["Item 2.05 of this report includes costs associated with exit or disposal activities.\n"+clause205,
  "Item 2.05\nCosts Associated with Exit or Disposal Activities\nSIGNATURES",
  "Item 2.05 Other expenses\n"+clause205])
  assert.throws(()=>readItem(exitText("8-K",body),320193,"2026-10-28"),/No supported/);
assert.throws(()=>readItem(exitText("10-K",exitHeading+"\n"+clause205),320193,"2026-10-28"),/No supported/);
const typedExit=exitText("8-K/A",exitHeading+"\n"+clause205);
assert.throws(()=>readItem(typedExit,320193,"2026-10-27"),/cutoff/);
assert.throws(()=>readItem(typedExit,789019,"2026-10-29"),/issuer/);
assert.equal(line("The plan involves a reduction of approximately 10% of the Company’s total workforce.").topic,"Workforce");
assert.equal(line("We announced a reduction of our global workforce by 9%.").topic,"Workforce");
assert.equal(line("We will reduce headcount by about 320 employees.").detail,"about 320 employees");
assert.equal(line("We will reduce headcount costs only by ending bonuses."),undefined);
assert.equal(line("A reduction of our workforce expenses was announced."),undefined);
const bounded=scan(["Item 2.05. Costs Associated with Exit or Disposal Activities",
  "Our board approved a reduction in force.","SIGNATURES","Our supplier reported layoffs."],"8-K");
assert.equal(bounded[0].context,"");
assert.equal(bounded[1].section,"Unidentified section");

const cases=publicCases("all","2026-12-01");
assert.equal(cases.length,8);
assert.equal(new Set(cases.map(r=>r.accession)).size,8);
for(const r of cases){
  assert.equal(publicCases(r.issuer,r.filed).length,0);
  assert.equal(publicCases(r.issuer,"2026-12-01").length,1);
  assert.equal(publicCases("all",r.filed).some(x=>x.issuer===r.issuer),false);
  assert.ok(r.url.endsWith("/"+r.accession+"-index.htm"));
  assert.ok(r.primary.startsWith("https://www.sec.gov/Archives/edgar/data/"+Number(r.issuer)+"/"+r.accession.replaceAll("-","")+"/"));
}
assert.equal(publicCases("0000320193","2026-12-01").length,0);
assert.equal(publicCases("all","2026-11-31").length,0);
const pacb=publicCases("0001299130","2026-08-06")[0];
assert.equal(pacb.primary,"https://www.sec.gov/Archives/edgar/data/1299130/000129913026000117/pacb-20260730.htm");
assert.equal(pacb.stage,"Board approval");
assert.equal(publicCases("0001871638","2026-10-01")[0].stage,"Plan implemented");
for(const file of ["../other.htm","a%2fb.htm","x.htm?y","https://example.com/a.htm","a.htm#x","item.pdf",null])
  assert.equal(docLink(pacb.url,file),null);
console.log("Item 2.05 boundaries, issuer and publication controls and dated workforce observations passed.");

const twoTitles=readItem(exitText("8-K",exitHeading+"\nItem 9.01\n"+exitHeading+"\n"+clause205),320193,"2026-10-28");
assert.equal(twoTitles.items[0].candidates,2);
assert.equal(twoTitles.items[0].paragraphs.at(-1),clause205);

{
const histories=vm.runInNewContext(fs.readFileSync("research/fmp_research.js","utf8")+";workforceHistory");
const go="0001500435",yahoo="0001011006";
assert.equal(histories("all","2009-04-21").length,0);
assert.equal(histories(yahoo,"2009-04-22").length,1);
assert.equal(histories(yahoo,"2009-06-19").length,1);
const costs=histories(yahoo,"2009-06-20");
assert.equal(costs.length,2);
assert.equal(costs[0].accession,"0001157523-09-002788");
assert.equal(costs[1].original,costs[0].accession);
assert.equal(costs[1].stage,"Cost estimate only");
assert.match(costs[1].scope,/USD 22–27 million/);
assert.equal(costs[1].primary,"https://www.sec.gov/Archives/edgar/data/1011006/000119312509134215/d8ka.htm");
assert.equal(histories(go,"2026-04-07").length,0);
const original=histories(go,"2026-04-08");
assert.equal(original.length,1);
assert.equal(original[0].original,null);
assert.match(original[0].scope,/145 employees/);
assert.equal(JSON.stringify(histories(go,"2026-12-14")),JSON.stringify(original));
assert.ok(!JSON.stringify(original).includes("078897"));
const phases=histories(go,"2026-12-15");
assert.equal(phases.length,2);
assert.equal(phases[0].form,"8-K");
assert.equal(phases[1].form,"8-K/A");
assert.equal(phases[1].original,"0001628280-26-024066");
assert.equal(phases[0].filed,"2026-04-07");
assert.equal(phases[1].filed,"2026-12-14");
assert.match(phases[1].scope,/21 separated.*75 expected.*160 includes voluntary attrition/);
assert.equal(phases[1].url,"https://www.sec.gov/Archives/edgar/data/1500435/000162828026078897/0001628280-26-078897-index.htm");
assert.equal(phases[0].primary,"https://www.sec.gov/Archives/edgar/data/1500435/000162828026024066/gpro-20260407.htm");
assert.equal(phases[1].primary,"https://www.sec.gov/Archives/edgar/data/1500435/000162828026078897/gpro-20260407.htm");
assert.equal(histories("all","2026-12-15").length,4);
assert.equal(histories("all","2026-02-29").length,0);
assert.equal(histories("0000320193","2026-12-15").length,0);
assert.equal(histories(1500435,"2026-12-15").length,0);
for(const text of [
  "The Company announced layoffs. A lease became effective March 12, 2025.",
  "We announced a workforce reduction; the new bonus plan is effective March 12, 2025.",
  "We announced layoffs. We announced additional layoffs effective March 12, 2025.",
  "Our supplier announced layoffs effective March 12, 2025.",
  "The OCC issued a consent order. New insurance is effective March 12, 2025.",
  "We improved our operations effective March 12, 2025."
]) assert.equal(line(text).effective,null);
assert.equal(line("Other results were filed. We eliminated 200 positions effective 2026-10-20.").effective,"2026-10-20");
assert.equal(line("The Federal Trade Commission (FTC) issued a consent order effective March 12, 2025.").effective,"2025-03-12");
assert.equal(line("The Federal Trade Commission (FTC) issued a consent order.").detail,"Federal Trade Commission");
const ambiguous=line("The SEC initiated an investigation and DOJ issued a subpoena effective March 12, 2025.");
assert.equal(ambiguous.detail,"Multiple agencies · review");
assert.equal(ambiguous.cue,"Disposition uncertain");
assert.equal(ambiguous.effective,null);
const mixed=scan(["The FTC issued a consent order and we announced layoffs effective March 12, 2025."],"8-K");
assert.equal(mixed.length,2);
assert.ok(mixed.every(r=>r.effective===null));
for(const text of ["We remediated some material weaknesses.","Material weaknesses were partially remediated.",
  "The first material weakness was remediated but a second remains unremediated."]) {
  assert.equal(line(text).cue,"Remediation uncertain");
  assert.equal(line(text).signal,"Check qualification");
}
console.log("Historical SEC amendment scope, filing boundaries, attribution and mixed remediation checks passed.");
}
