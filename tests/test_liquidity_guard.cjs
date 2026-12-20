// Scan, the adjacent annual comparison and Terminal must agree on sign and filing boundaries.
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const src=["valuation","terminal","funnel"].map(name=>fs.readFileSync("research/"+name+".js","utf8")).join("\n");
const {annualDiagnostics,annualCashChecks}=vm.runInNewContext(src+";({annualDiagnostics,annualCashChecks})",{TextEncoder});
const cik="0000789019",cutoff="2026-08-01";
function period(year,a,b) {
  const receipt={accession:"0001193125-26-323660",filed:"2026-07-29"};
  return {period_end:year+"-06-30",values:{current_assets:a,current_liabilities:b},
    evidence:{current_assets:{...receipt,tag:"AssetsCurrent"},current_liabilities:{...receipt,tag:"LiabilitiesCurrent"}}};
}
const cash=table=>Object.fromEntries(table.map(r=>[r.label,r]));
function run(a,b,ratio,capital,mutate=()=>{}) {
  const years=[period(2026,a,b),period(2025,25,20)];
  mutate(years[0]);
  const diag=annualDiagnostics(years,cutoff,"no",100,true,cik);
  assert.equal(diag.values[0][1],ratio);
  assert.equal(diag.values[1][1],capital);
  assert.equal(diag.flags.find(([k])=>k==="Higher current ratio")[1],ratio==null?null:ratio>1.25);
  for (const table of [cash(diag.cashChecks),cash(annualCashChecks(years,cutoff,cik))]) {
    for(const [key,want] of [["Current ratio",ratio],["Working capital",capital]]) {
      const r=table[key];
      assert.equal(r.now.value,want);
      if(want==null) {assert.equal(r.change,null);assert.ok(r.reason);}
      else assert.ok(Number.isFinite(r.change));
    }
  }
}
run(207710,168825,207710/168825,38885);
run(20,40,.5,-20);
run(0,5,0,-5);
run(5,0,null,5);
run(0,0,null,0);
for(const bad of [-1,-100,NaN,Infinity,null,"5",undefined]) {
  run(bad,50,null,null);
  run(50,bad,null,null);
  for(const [a,b] of [[bad,5],[5,bad]]) {
    const years=[period(2026,50,10),period(2025,a,b)];
    const diag=annualDiagnostics(years,cutoff,"no",100,true,cik);
    assert.equal(diag.values[1][1],40);
    assert.equal(diag.flags.find(([k])=>k==="Higher current ratio")[1],null);
    for(const key of ["Current ratio","Working capital"]) {
      assert.equal(cash(diag.cashChecks)[key].prior.value,null);
      assert.equal(cash(diag.cashChecks)[key].change,null);
    }
  }
}
for(const patch of [{accession:"0001193125-26-323661"},{filed:cutoff},{unit:"shares"}])
  run(10,20,null,null,p=>Object.assign(p.evidence.current_assets,patch));
console.log("Current/previous liquidity signs, negative working capital, zero denominators and matched receipts passed");
