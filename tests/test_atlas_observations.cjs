const fs = require("node:fs"), vm = require("node:vm"), assert = require("node:assert/strict");
const parse = vm.runInNewContext(fs.readFileSync("research/graphite.js","utf8")+";parseAtlasObservations");
const header = "kind,name,longitude,latitude,date,known,destination_lon,destination_lat\n";
const row = "trade,Route,170,0,2026-11-12,2026-11-13,-170,3";
assert.deepEqual([...parse(header+row)[0]], ["trade","Route",170,0,"2026-11-12","2026-11-13",-170,3]);
for (const invalid of [row+"\n"+row, row.replace("trade","commodity"),row.replace("170,0","190,0"),
  row.replace("170,0","170,91"),row.replace("-170,3",","),row.replace("11-13","11-10"),
  row.replace("11-12","11-31"),row.replace("Route",""),row.replace("170,0","NaN,0")]) {
  assert.throws(()=>parse(header+invalid));
}
const data = JSON.parse(fs.readFileSync("research/atlas_data.json","utf8"));
for(const [type, name, lon, lat] of data.points){
  assert.ok(data.sources[type]?.url.endsWith(".geojson"));
  assert.ok(name && Math.abs(lat)<=90 && Math.abs(lon)<=180);
}
console.log("Atlas references, dates, duplicate detection, geographic bounds and route checks passed.");
