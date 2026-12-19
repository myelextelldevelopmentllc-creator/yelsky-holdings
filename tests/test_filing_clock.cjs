const fs=require("node:fs"), vm=require("node:vm"), assert=require("node:assert/strict");
const code=fs.readFileSync("research/terminal_shell.js","utf8");
const dates=vm.runInNewContext(code.slice(code.indexOf("function linkedFilingDates("),
  code.indexOf("function mountFilingClock("))+";linkedFilingDates");
for (const [day,before] of [["2026-10-27","2026-10-28"],["2026-10-28","2026-10-29"],
    ["2024-02-28","2024-02-29"],["2024-02-29","2024-03-01"],["2025-12-31","2026-01-01"]]) {
  assert.equal(dates(day,before).through,day);
  assert.equal(dates(day,before).before,before);
}
for (const bad of ["2025-02-29","2026-10-29","2026-10-30","2026-1-1","1899-12-31",null,{},42,""])
  assert.throws(()=>dates(bad,"2026-10-29"));
assert.throws(()=>dates("2026-01-01","2026-02-30"));
console.log("Filing-day inclusivity, UTC date boundaries and rejection cases passed");
