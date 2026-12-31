const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const snapshot = vm.runInNewContext(fs.readFileSync("research/indicators.js", "utf8") +
  ";publicSeriesSnapshot");
const checked = "2024-03-01T01:00:00Z";
const today = "2024-03-02";
const table = {release:"2024-02-01", points:[["2023-12",14]]};
function read(day, asOf, now=today, count=0) {
  const raw = {cme:[[day,count]], fedfunds:[["2024-02",5.33]]};
  return snapshot(raw, checked, now, table, asOf).series.cme;
}
for (const asOf of ["2024-02-29", "2024-02-30", "2024-03-32", null, 20240301, "bad"])
  assert.equal(read("2024-02-29",asOf),undefined);
for (const now of ["2024-02-29",null,"2024-03-32"])
  assert.equal(read("2024-02-29",today,now),undefined);
for (const day of ["2023-12-01","2024-02-28","2024-03-01","2024-02-30"])
  assert.equal(read(day,today),undefined);
for (const count of [0,37])
  assert.deepEqual(read("2024-02-29","2024-03-01",today,count),[["2024-02-29",count]]);
console.log("DONKI seven-day window, leap day, cutoff and zero-count controls passed.");
