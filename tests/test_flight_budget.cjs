const assert = require("node:assert/strict");
const test = require("node:test");
const src = require("node:fs").readFileSync("research/connected.js","utf8");
const code = src.slice(src.indexOf("function flightRetryDeadline("),src.indexOf("function initTraffic("));
const [until,notice] = require("node:vm").runInNewContext(code+";[flightRetryDeadline,flightRetryNotice]");
const now = Date.parse("2026-12-19T18:00:00.990Z");
test("Flight backoff preserves the entire shared wait and rounds displayed seconds up",()=>{
  for (const seconds of [1,60,300,86400,172801]) {
    assert.equal(until(String(seconds),now),now+seconds*1000);
  }
  assert.equal(notice(until("300",now)),"Try again after 2026-12-19 18:05:01 UTC.");
  assert.equal(until("Sat, 19 Dec 2026 18:40:07 GMT",now),Date.parse("2026-12-19T18:40:07Z"));
});
test("Malformed quota headers cannot induce a rapid retry or an invalid UTC timestamp",()=>{
  for (const header of [null,"","-1","1.5","2ms","2026-12-20","Fri, 18 Dec 2026 10:00:00 GMT"])
    assert.equal(until(header,now),now+900000);
  assert.equal(until("0",now),now+1000);
  assert.equal(notice(until("9".repeat(40),now)),"Try again later.");
});
