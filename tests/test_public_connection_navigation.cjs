const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const shell=fs.readFileSync("research/terminal_shell.js","utf8");
const {entries,match}=vm.runInNewContext(shell+
  ";({entries:researchDestinations(),match:matchResearchDestination})");
const mapped=q=>Array.from(match(entries,q),d=>[d.route,d.panel]);
for(const q of ["API Control Center","Provider connections","API status","retry latency"])
  assert.deepEqual(mapped(q),[["data","provider-status-summary"]]);
assert.deepEqual(mapped("Private connection settings"),[["data","provider-status"]]);
assert.equal(entries.filter(d=>d.panel==="provider-status").length,1);

const src=fs.readFileSync("research/indicators.js","utf8");
const retry=vm.runInNewContext(src.slice(src.indexOf("function publicSeriesRetryTime("),
  src.indexOf("function initSourceDesk("))+";publicSeriesRetryTime");
const now=Date.parse("2026-12-20T12:00:00.250Z");
assert.equal(retry(" 90 ",now),now+90000);
assert.equal(retry(new Date(now+30000).toUTCString(),now),now+29750);
for(const x of [null,undefined,1,"","0","-4","5.4","1e6","90000000000000","2026-12-29",
  "Wed, 23 Dec 2026 25:00:00 GMT","Thu, 30 Feb 2027 01:00:00 GMT",new Date(now-1000).toUTCString()])
  assert.equal(retry(x,now),null);
console.log("Public requests and private settings route separately. Retry guidance respects seconds and HTTP dates.");
