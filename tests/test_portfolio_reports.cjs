const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/investments.js","utf8");
const run=vm.runInNewContext(src.slice(src.indexOf("function issuerDisclosures("))+";"+ "issuerDisclosures");
const cik="0000320193",through="2025-03-01";
const h={security:"S",weightPct:40,shares:200};
const a={entity:"Issuer",id:"A",version:"v1",replaces:null,sequence:1,source:"Example",currency:"USD",public:true,
  portfolio:"P1",classification:"Test",kind:"ETF",period:"2024-12-31",filed:"2025-01-10",released:"2025-01-12",
  known:"2025-01-14",mapped:"2024-12-01",instrument:"S",basis:"NAV",complete:true,positions:[h,{...h,security:"A",weightPct:60}]};
const b={...a,id:"B",portfolio:"P2",kind:"Institution",positions:[{...h,weightPct:20},{...h,security:"B",weightPct:80}]};
const packet={cik,entity:"Issuer",linkKnown:"2024-01-01",linkSource:"Fixture",analysis:"Holdings"};
const read=(rows,cut=through)=>run({...packet,rows},cik,cut);
const sample=read([a,b]);
assert.equal(sample.overlaps[0][4],20);
assert.equal(sample.overlaps[0][3],1);
assert.equal(sample.rows[0][5],12);
assert.equal(read([a,b],a.released).rows.length,0);
assert.equal(read([a,{...b,kind:"Index"}]).overlaps.length,0);
assert.equal(read([a,{...b,kind:"Hedge fund",complete:false}]).overlaps[0][4],null);
assert.equal(read([a,{...b,basis:"Reported long book"}]).overlaps[0][4],null);
const amendment={...b,sequence:2,replaces:"v1",version:"v2",positions:a.positions,known:"2025-02-01"};
assert.equal(read([amendment,b,a]).overlaps[0][4],100);
assert.equal(read([amendment,b,a],a.known).overlaps[0][4],20);
for(const bad of [{...a,positions:[h]},{...a,positions:[h,h]},{...a,mapped:through},{...a,public:false},amendment])
  assert.throws(()=>read([bad]));
assert.throws(()=>run({...packet,rows:[a]},"0000000000",through));
console.log("Holding identity, release lag, index isolation, manager classification, common weights and version checks passed.");
