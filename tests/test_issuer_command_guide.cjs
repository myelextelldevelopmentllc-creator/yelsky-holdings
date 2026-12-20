const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const {guide,find}=vm.runInNewContext(fs.readFileSync("research/terminal_shell.js","utf8")+
  ";({guide:commandGuide,find:directoryLookup})");
const sec={sec_issuers:2,as_of:"2026-12-19"};
const codes="HOME EQS WATCH DES FA CHECK CHART BRAIN COMP JOURNAL NEWS ALERT IDEAS PORT SET CAL MODEL ATLAS RISK EXPOSURE IDENTITY DATA STORE HELP METHOD".split(" ");
const hints=codes.map(code=>guide(code,sec));
assert.equal(new Set(hints).size,codes.length);
for (const hint of hints) {
  assert.match(hint,/SEC filings before 2026-12-19$/);
  assert.ok(hint.split(" · ").length>=4);
  assert.doesNotMatch(hint,/live|entitled|unlocked/i);
}
assert.equal(guide("toString",sec),"");
assert.match(guide("ALERT",sec,{ticker:"AAPL"}),/AAPL ALERT.*Private rules/);
assert.match(guide("NEWS",sec,{ticker:"AAPL"}),/AAPL NEWS.*SEC current/);
assert.match(guide("CHART",sec),/MSFT GP.*optional private data/);
assert.match(guide("FA",sec),/share source.*CIK 320193 FA/);
assert.match(guide("NEWS",{as_of:"2026-02-29"}),/Report date unavailable/);
assert.doesNotMatch(guide("NEWS",{as_of:"2026-06-30"}),/SEC/);
const rows=[{ticker:"MSFT",name:"Microsoft",exchange:"NASDAQ",cik:"0000789019"}];
assert.equal(find(rows,"MSFT US EQUITY").rows[0],rows[0]);
assert.equal(find(rows,"MSFT@NYSE US EQUITY").count,0);
console.log("All 25 command hints, source dates, issuer suffix and private scope checks passed");
const {entries,explain}=vm.runInNewContext(fs.readFileSync("research/terminal_shell.js","utf8")+
  ";({entries:researchDestinations(),explain:researchGuide})");
const published="MACRO WDI RATES LABOR ENERGY PRICES HOUSING ENV".split(" ");
for(const code of published) {
  const hint=guide(code,sec);
  assert.ok(hint.includes(code),code);
  assert.ok(hint.endsWith("SEC filings before 2026-12-19"));
}
const seen=new Set();
for(const {panel,label} of entries) {
  const hint=explain(panel,label,sec);
  assert.ok(hint.endsWith(" · ? "+label+" · SEC filings before 2026-12-19"),panel);
  assert.ok(!seen.has(hint.split(" · ")[0]),panel);
  seen.add(hint.split(" · ")[0]);
}
assert.equal(explain("constructor","",sec),"");
assert.match(explain("device-vault","Sync",{as_of:"2026-02-30"}),/date unavailable/);
console.log(published.length,"publication guides and",seen.size,"distinct panel guides passed");
