const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const context = vm.createContext({});
vm.runInContext(fs.readFileSync("research/investments.js","utf8"),context);
const sample = `<SEC-HEADER>
CENTRAL INDEX KEY: 0000320193
ACCESSION NUMBER: 0001193125-26-000001
FILED AS OF DATE: 20261028
CONFORMED SUBMISSION TYPE: DEF 14A
</SEC-HEADER>
<DOCUMENT>
<TYPE>DEF 14A
<SEQUENCE>1
<TEXT>
<p>Election of directors</p>
<table><tr><th>Nominee</th><th>Director since</th></tr><tr><td>Example Director</td><td>2020</td></tr></table>
<p>Summary Compensation Table</p>
<table><tr><td colspan="2">Name</td><td>Salary ($)</td></tr><tr><td>Fictional CEO</td><td>$</td><td>1,234</td></tr></table>
<p>The audit committee reviewed the synthetic related party transactions.</p>
<script>Director independence hidden-script</script>
<ix:hidden>Director independence hidden-xbrl</ix:hidden>
</TEXT>
</DOCUMENT>
<DOCUMENT>
<TYPE>EX-99
<SEQUENCE>2
<TEXT>Director independence exhibit-only</TEXT>
</DOCUMENT>`;
const read = (s,cutoff="2026-10-28")=>context.definitiveProxy(s,320193,cutoff);
const p = read(sample);
assert.equal(p.url,"https://www.sec.gov/Archives/edgar/data/320193/000119312526000001/0001193125-26-000001-index.htm");
assert.equal(p.sections[0].tables[0].rows[1][0],"Example Director");
assert.equal(p.sections[1].tables[0].rows[1][2],"1,234");
assert.equal(p.sections[1].tables[0].merged,true);
assert.equal(p.sections[2].passages.length,1);
assert.doesNotMatch(JSON.stringify(p),/hidden-script|hidden-xbrl|exhibit-only/);
assert.equal(read(sample.replaceAll("DEF 14A","DEF 14A/A")).form,"DEF 14A/A");
assert.throws(()=>read(sample,"2026-10-27"),/cutoff/);
assert.throws(()=>read(sample.replace("20261028","20260229")),/date/);
assert.throws(()=>read(sample.replace("0000320193","0000789019")),/issuer/);
assert.throws(()=>read(sample.replace("000001","not-an-id")),/accession/);
assert.throws(()=>read(sample.replaceAll("DEF 14A","PRE 14A")),/definitive/);
assert.throws(()=>read(sample.replace("<SEQUENCE>1","<SEQUENCE>2")),/primary/);
assert.throws(()=>read(sample.replace("</SEC-HEADER>","CENTRAL INDEX KEY: 0000320193\n</SEC-HEADER>")),/ambiguous/);
assert.throws(()=>read(sample+sample.slice(sample.indexOf("<DOCUMENT>"))),/primary/);
console.log("Proxy issuer, dates, primary-only text, amendments, governance, compensation and merged cells passed.");
const fields=(rows,topic=1,patch={})=>context.proxyFields({rows,number:1,merged:false,
  preceding:"Summary compensation table",...patch},p.sections[topic].name,p.filed);
const pay=[["Name","Year","Salary ($)","Total (USD)"],["CEO","2025","$1,234","0"]];
assert.equal(fields(pay)[0][4],"1,234.00");
assert.equal(fields(pay)[1][4],"0.00");
assert.equal(fields(pay,1,{merged:true}).length,0);
assert.equal(fields(pay,1,{preceding:"Summary compensation in thousands"}).length,0);
assert.equal(fields([pay[0],["","2024","10","10"]]).length,0);
assert.equal(fields([pay[0],["CEO","2027","10","10"]]).length,0);
assert.equal(fields([pay[0],["CEO","2024","10 (1)","—"]]).length,0);
assert.equal(fields([["Name","Year","Salary ($)","Salary ($)"],pay[1]]).length,0);
assert.equal(fields([["Nominee","Director since"],["Example","2020"]],0)[0][4],"2020");
assert.equal(fields([["Name","Independent","Audit committee"],["Example","Yes","Chair"]],2)[1][4],"Chair");
assert.equal(fields([["Name","Independent"],["Example"]],2).length,0);
console.log("Structured proxy roles, dated dollar fields, governance labels and unsupported table exclusions passed.");
assert.equal(fields(pay)[0][5],"$ as filed");
assert.equal(fields(pay)[1][5],"USD");
