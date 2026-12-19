const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/market_views.js","utf8");
const run=vm.runInNewContext(src.slice(src.indexOf("function publicationReview("))+";"+ "publicationReview");
const row={id:"A",issued:"2025-03-01",known:"2025-03-03",source:"Synthetic",version:1};
const batch=(mode,rows,extra={},day="2025-05-01")=>run({permitted:true,publicOnly:true,publisher:"Test",mode,rows,...extra},day).rows;
const edit={version:2,issued:"2025-04-01",known:"2025-04-02"};
const a={...row,issuer:"Company",topic:"Notice",kind:"Issuer",original:"X",distributor:"Company"};
const b={...a,kind:"Syndicated",id:"B",distributor:"Wire"};
assert.equal(batch("Releases",[b,a]).length,1);
assert.equal(batch("Releases",[b])[0][3],"Syndication only");
assert.throws(()=>batch("Releases",[a,{...a,id:"2"}]),/originals/);
const v={...row,date:"2025-02-01",region:"X",language:"EN",topic:"Test",population:"Archive",hits:30,total:100};
for(const mode of ["Web attention","News trends"]) {
  const x={...v,id:"B",date:"2025-02-08",hits:40};
  const rev={...x,...edit,hits:50};
  assert.equal(batch(mode,[x,v,rev])[0][9],20);
  assert.equal(batch(mode,[x,v,rev],{},"2025-04-01")[0][9],10);
  assert.equal(batch(mode,[x,{...v,region:"Y"}])[0][9],null);
  assert.equal(batch(mode,[{...x,hits:null},v])[0][8],null);
  assert.throws(()=>batch(mode,[{...x,hits:200}]),/coverage/);
}
assert.throws(()=>batch("Releases",[a],{permitted:false}),/permitted/);
console.log("Syndication and release grouping, weekly comparisons, unmatched populations and vintages passed.");
