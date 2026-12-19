const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {find,read}=vm.runInNewContext(fs.readFileSync("research/fmp_research.js","utf8")+";({find:filingPassages,read:secSubmissionReview})");
for(const [line,expected] of [
  ["Operating margins improved.","Positive wording"],["Costs deteriorated.","Negative wording"],
  ["Demand improved but pricing deteriorated.","Mixed"],["Demand did not improve.",null],
  ["Revenues never improved.","Negation or withdrawal"],["If demand improved, costs could fall.","Conditional"],
  ["An improvement plan was announced.",null],["We filed our SEC reports.",null],
  ["No layoffs occurred.","Negation or withdrawal"],["A workforce reduction may occur.","Conditional"]])
  assert.equal(find([line],"10-Q")[0]?.signal||null,expected);
const report=`<SEC-HEADER>
ACCESSION NUMBER: 0000000321-26-000001
CONFORMED SUBMISSION TYPE: 8-K/A
CONFORMED PERIOD OF REPORT: 20260930
FILED AS OF DATE: 20261028
CENTRAL INDEX KEY: 0000320193
</SEC-HEADER>
<DOCUMENT>
<TYPE>8-K/A
<SEQUENCE>1
<TEXT><p>Item 2.05 Exit costs</p><p>We eliminated 200 positions effective 2026-10-20.</p>
<p>The FTC investigation was withdrawn.</p><script>Workforce reduction</script></TEXT>
</DOCUMENT>
<DOCUMENT>
<TYPE>EX-10.1
<SEQUENCE>2
<TEXT>Section 6.02 Covenants
The leverage ratio shall not exceed 3.50 to 1 unless waived.</TEXT>
</DOCUMENT>`;
const scan=(s=report)=>read(s,320193,"2026-10-28","passages");
const r=scan();
assert.equal(r.form,"8-K/A");
assert.equal(r.matches.length,4);
assert.equal(r.matches[0].effective,"2026-10-20");
assert.equal(r.matches[1].detail,"FTC");
assert.equal(r.matches[1].signal,"Negation or withdrawal");
assert.equal(r.matches[3].section,"Section 6.02");
assert.equal(r.matches[3].signal,"Exception or waiver");
assert.equal(r.matches[3].detail,"not exceed 3.50 to 1");
assert.equal(scan(report.replace("EX-10.1","EX-99")).matches.length,2);
assert.equal(scan(report.replace("2026-10-20","2026-02-30")).matches[0].effective,null);
assert.throws(()=>read(report,320193,"2026-10-27","passages"));
assert.throws(()=>read(report,1,"2026-10-28","passages"));
console.log("Ten labeled wording controls, SEC events, EX-10 limits, exceptions, amendments, source and cutoff passed.");
const cov=find(["Section 6.1 Maximum leverage ratio","shall not exceed 4.5x,","except when waived.","Section 6.2 Limits"],"EX-10.1",true)[0];
assert.equal(cov.signal,"Exception or waiver");
assert.equal(cov.detail,"not exceed 4.5x");
assert.doesNotMatch(cov.context,/6.2/);
assert.equal(find(["Workforce reduction effective April 2, 2025."],"8-K")[0].effective,"2025-04-02");
assert.equal(find(["Layoffs effective 2025-04-01 or effective 2025-04-02."],"8-K")[0].effective,null);
assert.equal(find(["Layoffs effective February 29, 2025."],"8-K")[0].effective,null);
console.log("Multiple dates, long month names, adjacent thresholds and section boundaries passed.");
