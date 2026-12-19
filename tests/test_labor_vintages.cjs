const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const run=vm.runInNewContext(["economic_accounts","release_analysis"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n")+";releaseAnalysis");
// US BLS September 2026 SA totals. Tables A, 4, 5 and 6 in the dated bulletins.
const row={period:"2026-09",area:"US",category:"Total nonfarm",issued:"2026-11-03",known:"2026-11-03",
  source:"https://www.bls.gov/news.release/archives/jolts_11032026.htm",
  Openings:[7523,4.5],Hires:[5402,3.4],Separations:[5319,3.3],Quits:[3365,2.1],Layoffs:[1641,1],Other:[313,0.2]};
const rev={...row,issued:"2026-12-01",known:"2026-12-01",
  source:"https://www.bls.gov/news.release/archives/jolts_12012026.htm",
  Openings:[7525,4.5],Hires:[5469,3.4],Separations:[5400,3.4],Quits:[3434,2.2],Layoffs:[1657,1],Other:[308,0.2]};
const calc=(rows,cutoff="2026-12-01")=>run({analysis:"JOLTS revisions",definition:"BLS",adjustment:"SA",rows},cutoff).rows;
assert.equal(calc([row,rev],"2026-11-02").length,0);
assert.equal(calc([row,rev],"2026-11-30")[0][4],7523);
const result=calc([rev,row]);
assert.equal(result.map(r=>r[6]).join(","),"2,67,81,69,16,-5");
assert.equal(result.map(r=>r[7]).join(","),"0,0,0.1,0.1,0,0");
assert.equal(result[0][10],rev.source);
assert.equal(result[0][13],row.source);
assert.equal(calc([row,{...rev,known:"2026-12-02"}])[0][6],null);
assert.equal(calc([row,{...rev,Hires:[null,3.4]}])[1][6],null);
assert.throws(()=>calc([row,row]),/Duplicate/);
assert.throws(()=>calc([{...row,issued:"2026-09-30"}]),/completed month/);
assert.throws(()=>calc([{...row,adjustment:"NSA"}]),/adjustment/);
assert.throws(()=>calc([{...row,Openings:[30,110]}]),/Openings/);
console.log("BLS September 2026 levels and rates, two vintages, receipt cutoffs, suppression and adjustment passed.");
