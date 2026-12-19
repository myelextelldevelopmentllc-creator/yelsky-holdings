const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/market_views.js","utf8");
const run=vm.runInNewContext(src.slice(src.indexOf("function publicationReview("))+";"+ "publicationReview");
const row={id:"A",issued:"2025-03-01",known:"2025-03-03",source:"Synthetic",version:1};
const batch=(mode,rows,extra={},day="2025-05-01")=>run({permitted:true,publicOnly:true,publisher:"Test",mode,rows,...extra},day).rows;
const edit={version:2,issued:"2025-04-01",known:"2025-04-02"};
const n={...row,organization:"X",authority:"Regulator",region:"R",reference:"A",status:"Review",date:"2025-02-01"};
for(const kind of ["Environment","Workplace","Recall","Permit","Litigation"]) {
  const notice={...n,kind},close={...notice,...edit,status:"Closed"};
  assert.equal(batch("Notices",[notice,close])[0][8],"status");
  assert.equal(batch("Notices",[notice,close],{},"2025-04-01")[0][7],"Review");
  assert.throws(()=>batch("Notices",[close]),/incomplete/);
  assert.throws(()=>batch("Notices",[notice,{...close,authority:"Y"}]),/authority/);
}
const c={...row,opinion:"A",court:"Court",decided:"2024-01-01",cites:"B",pinpoint:"§2",context:"Test",treatment:null};
assert.equal(batch("Citations",[c])[0][6],"Unresolved");
assert.throws(()=>batch("Citations",[{...c,cites:"A"}]),/opinion/);
assert.throws(()=>batch("Citations",[c,{...c,id:"Y"}]),/Duplicate/);
console.log("Authority continuity, notice categories, withdrawals and directed pinpoint references passed.");
