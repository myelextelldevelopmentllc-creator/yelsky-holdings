const assert=require("node:assert/strict");
const fs=require("node:fs");
const source=fs.readFileSync("research/global_economy.js","utf8");
const a=source.indexOf("function countryEdges"), b=source.indexOf("// Trade in goods only",a);
const c=source.indexOf("function merchandiseComparison"), d=source.indexOf("// Compare only accepted WDI",c);
const countryEdges=Function(source.slice(a,b)+";return countryEdges;")();
const merchandiseComparison=Function(source.slice(c,d)+";return merchandiseComparison;")();
const countries=new Set(["USA","FRA","DEU"]);
const batch={reporter:"USA",flow:"export",start:"2024-01-01",end:"2024-12-31",
 product:"All goods",edition:"Bilateral fixture",unit:"USD",edges:[
 {partner:"FRA",value:60,known:"2025-02-01",basis:"FOB",confidence:"reported",evidence:"mirror",mirror:{value:55,known:"2025-02-01",basis:"CIF",evidence:"partner"}},
 {partner:"DEU",value:40,known:"2026-02-01",basis:"FOB",confidence:"reported",evidence:"late"}],
 total:{value:100,known:"2025-02-01",evidence:"world total"}};
const out=countryEdges(batch,"2025-12-31",countries);
assert.equal(out.edges.length,1);
assert.equal(out.edges[0].from,"USA");
assert.equal(out.edges[0].to,"FRA");
assert.equal(out.coverage.datedOut,1);
assert.equal(out.coverage.partnerSharePct,60);
assert.equal(out.coverage.mirrorCompared,1);
assert.equal(out.coverage.mirrorDifference,5);
const idx=new Map();
for(const [code,id,period,value,updated] of [
 ["USA","TX.VAL.MRCH.CD.WT","2023",80,"2025-02-01"],["USA","TM.VAL.MRCH.CD.WT","2023",70,"2025-02-01"],
 ["USA","TX.VAL.MRCH.CD.WT","2024",100,"2025-02-01"],["USA","TM.VAL.MRCH.CD.WT","2024",90,"2025-02-01"]])
 idx.set(JSON.stringify([code,id,period]),{code,id,period,value,updated});
const w=merchandiseComparison(idx,"USA","2024","2025-12-31");
assert.equal(w.exports,100); assert.equal(w.imports,90); assert.equal(w.balance,10);
assert.equal(w.change,0);
idx.get(JSON.stringify(["USA","TM.VAL.MRCH.CD.WT","2024"])).updated="2025-03-01";
assert.equal(merchandiseComparison(idx,"USA","2024","2025-12-31").balance,null);
const first=batch.edges[0];
const one=(edge,total=batch.total,flow="export")=>countryEdges({...batch,flow,total,edges:[edge]},"2025-12-31",countries);
const matched=one(first,batch.total,"import");
assert.equal(matched.edges[0].from,"FRA");
assert.equal(matched.edges[0].to,"USA");
assert.equal(matched.coverage.mirrorDifference,-5);
assert.equal(matched.hhi,null);
const without=one({...first,mirror:null});
assert.equal(without.coverage.mirrorMissing,1);
assert.equal(without.coverage.mirrorDifference,null);
const cutoff=one({...first,mirror:{...first.mirror,known:"2026-01-01"}});
assert.equal(cutoff.coverage.mirrorDatedOut,1);
assert.equal(cutoff.coverage.mirrorDifference,null);
assert.equal(cutoff.edges[0].mirror,null);
const zero=one({...first,value:0,mirror:null},{...batch.total,value:0});
assert.equal(zero.coverage.partnerSharePct,null);
assert.equal(zero.hhi,null);
assert.equal(one(first,null).coverage.partnerSharePct,null);
assert.equal(one(first,{...batch.total,known:"2026-01-01"}).coverage.partnerSharePct,null);
const reconciled=countryEdges(batch,"2026-02-01",countries);
assert.equal(reconciled.hhi,5200);
assert.equal(reconciled.coverage.partnerSharePct,100);
assert.equal(reconciled.coverage.mirrorCompared,1);
assert.equal(reconciled.coverage.mirrorMissing,1);
const massive={...first,value:0,mirror:{...first.mirror,value:Number.MAX_SAFE_INTEGER}};
assert.throws(()=>countryEdges({...batch,edges:[massive,{...massive,partner:"DEU"}]},"2026-02-01",countries));
for (const day of [null,["2025-12-31"],"not-a-day","2025-02-29","2025-01-31"]) {
  const bad=merchandiseComparison(idx,"USA","2024",day);
  assert.equal(bad.exports,null);
  assert.equal(bad.balance,null);
}
console.log("Trade direction, denominator coverage, dated exclusions, mirror sign and WDI edition-pairing checks passed.");
