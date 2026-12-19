const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const c = vm.createContext({});
vm.runInContext(fs.readFileSync("research/fmp_research.js", "utf8"), c);
const fixture = (form, body) => `<SEC-DOCUMENT>test
<SEC-HEADER>test
ACCESSION NUMBER: 0000000321-26-000045
CONFORMED SUBMISSION TYPE: ${form}
CONFORMED PERIOD OF REPORT: 20260930
FILED AS OF DATE: 20261028
CENTRAL INDEX KEY: 0000320193
</SEC-HEADER>
<DOCUMENT>
<TYPE>${form}
<SEQUENCE>1
<TEXT>
${body}
</TEXT>
</DOCUMENT>
<DOCUMENT>
<TYPE>EX-99
<SEQUENCE>2
<TEXT>
Item 1A. Risk factors
This material is an exhibit only and must never be used for the comparison.
</TEXT></DOCUMENT>`;
const source = fixture("10-K", `<div>ITEM 1A. Risk Factors</div>
<p>Item 2. Properties</p>
<div>Item&nbsp;1A. Risk Factors</div>
<script>hidden</script>
<p>Supply costs may increase if the synthetic procurement agreement is terminated.</p>
<div>Item 2. Properties</div>
<p>Do not include this.</p>
<div>Item 3. Legal Proceedings</div>
<p>There are no pending legal matters in this synthetic example.</p>
<div>Item 4. Mine Safety</div>`);
const read = (text) => c.secSubmissionReview(text, 320193, "2026-10-28");
const result = read(source);
assert.equal(result.items.length, 2);
assert.equal(result.items[0].candidates, 2);
assert.match(result.items[0].paragraphs.join(" "), /Supply costs/);
assert.doesNotMatch(JSON.stringify(result), /hidden|exhibit only|Do not include/);
assert.equal(result.url, "https://www.sec.gov/Archives/edgar/data/320193/000000032126000045/0000000321-26-000045-index.htm");
assert.throws(() => c.secSubmissionReview(source,320193,"2026-10-27"), /cutoff/);
assert.throws(() => c.secSubmissionReview(source,1,"2026-10-28"), /issuer/);
assert.throws(() => read(source.replace("20260930","20260931")), /date/);
assert.throws(() => read(source.replace("000045","ABC045")), /accession/);
assert.throws(() => read(source.replace("SEQUENCE>1","SEQUENCE>4")), /primary/);
assert.throws(() => read(source.replace("</SEC-HEADER>", "CENTRAL INDEX KEY: 0000320193\n</SEC-HEADER>")), /ambiguous/);
assert.throws(() => read(fixture("10-Q","Item 1. Financial statements\nNo recognized item")), /No supported/);
for (const [form,title,item] of [
  ["10-Q/A","Item 1. Legal Proceedings","1"],
  ["10-K","Item 9. Changes in and Disagreements with Accountants","9"],
  ["8-K","Item 4.01 Changes in Registrant's Certifying Accountant","4.01"],
  ["8-K/A","Item 1.03 Bankruptcy or Receivership","1.03"],
  ["8-K","Item 5.02 Departure of Directors or Certain Officers","5.02"],
]) {
  const report = read(fixture(form,title+"\nSynthetic narrative describing this item in a fictional filing.\nSIGNATURES\nOutside"));
  assert.equal(report.items[0].item,item);
  assert.doesNotMatch(report.items[0].paragraphs.join(" "), /Outside/);
}
const diff = c.secSectionChanges(["a","b","b"],["b","a","c"]);
assert.deepEqual([...diff.removed],["b"]);
assert.deepEqual([...diff.added],["c"]);
console.log("Primary-only SEC evidence, form mapping, issuer, cutoff, dates, source links and duplicate-aware diff passed.");
