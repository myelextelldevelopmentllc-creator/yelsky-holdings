const vm = require("node:vm");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const c = vm.createContext({});
vm.runInContext(fs.readFileSync("research/connected.js","utf8"),c);
function pages() {
  return ["NY.GDP.MKTP.KD.ZG","FP.CPI.TOTL.ZG","SL.UEM.TOTL.ZS","BN.CAB.XOKA.GD.ZS"].map((id,i) => {
    const rows = ["CAN","USA","MEX","WLD"].flatMap((countryiso3code,k) =>
      ["2023","2024"].map(date => ({countryiso3code,indicator:{id},date,
        value:date==="2023" ? 1 : [[3,2,2,10],[2,3,6,-5],[-1,10,7,-8],[10,5,4,0]][k][i]})));
    return [{sourceid:"2",page:1,pages:1,total:rows.length,lastupdated:"2026-02-01"},rows];
  });
}
const run = p => c.countryCycle(p,2024,"2026-02-01");
const study = run(pages());
assert.equal(study.complete,3);
assert.equal(study.rows.length,19);
assert.equal(study.rows[0].code,"CAN");
assert.equal(study.rows[0].score,100);
assert.equal(study.rows[1].score,50);
assert.equal(study.rows[2].phase,"Turned negative");
assert.equal(study.rows[2].pressure,3);
assert.equal(study.rows[2].score,0);
assert.equal(study.rows[3].score,null);
let p = pages();
p[1][0].lastupdated = "2026-01-01";
assert.ok(run(p).rows.every(r=>r.score===null && r.pressure===null));
p = pages();
p[1][1][1].value = null;
assert.equal(run(p).complete,2);
assert.ok(run(p).rows.every(r=>r.score===null));
p = pages();
p[0][1][0].value = null;
assert.equal(run(p).rows[0].phase,"No prior");
p = pages();
p[0][1][1].value = 2;
assert.equal(run(p).rows[0].score,93.75);
p = pages();
p[0][1][0].date = "2024";
assert.throws(() => run(p), /duplicate/);
assert.throws(() => c.countryCycle(pages(),2024,"2025-12-31"), /future/);
assert.throws(() => c.countryCycle(pages(),2026,"2026-02-01"), /completed/);
console.log("GDP phases, pressure, peer scores, ties, missing data, vintage mismatch, duplicate and cutoff passed.");
if (process.argv[2]) {
  const data = JSON.parse(fs.readFileSync(process.argv[2],"utf8"));
  for (let y=2016;y<=2025;y++) {
    const result = c.countryCycle(data,y,process.argv[3]);
    console.log(y,result.complete,result.matched,result.rows.filter(r=>r.growth!==null).length);
  }
}
