const assert=require("node:assert/strict"),test=require("node:test"),fs=require("node:fs"),vm=require("node:vm");
const code=["terminal","valuation","funnel","fmp_research"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n");
const {publishedAnnualFacts,publishedRatioChanges}=vm.runInNewContext(code+
  ";({publishedAnnualFacts,publishedRatioChanges})",{TextEncoder});
// Massimo FY24 original and amended, EDGAR CIK 1952853. Only the adversarial
// start dates differ from the fiscal boundaries of the source documents.
function edition(revised,start) {
  const source=revised?{filed:"2025-05-20",accession:"0001641172-25-011711"}:
    {filed:"2025-03-26",accession:"0001641172-25-000763"};
  const metrics=revised?[109325742,32459939,5049589,1761909]:[111209142,34343339,6811991,3154207];
  const tags={revenue:"Revenues",gross_profit:"GrossProfit",operating_income:"OperatingIncomeLoss",net_income:"NetIncomeLoss"};
  const fields=f=>Object.fromEntries(Object.keys(tags).map((k,i)=>[k,f(k,i)]));
  return publishedAnnualFacts([metrics,[115037544,35911090,12922894,10415225]].map((amounts,i)=>({
    period_end:(2024-i)+"-12-31",values:fields((k,j)=>amounts[j]),
    evidence:fields(k=>({...source,tag:tags[k]})),period_starts:fields(()=>i?"2023-01-01":start)
  })),"0001952853","2025-05-21");
}
test("a gap or overlap in either edition suppresses only growth",()=>{
  const valid="2024-01-01";
  for(const start of [valid,"2024-01-03","2023-12-31"]) for(const dates of [[start,start],[start,valid],[valid,start]]) {
    const rows=publishedRatioChanges(edition(false,dates[0]),edition(true,dates[1]));
    const growth=rows.find(r=>r.latest.label==="Revenue growth");
    if(start===valid) {
      assert.ok(Math.abs(growth.latest.value+4.965163373098438)<1e-10);
      assert.ok(Math.abs(growth.prior.value+3.3279587401483467)<1e-10);
    } else assert.equal(growth,undefined);
    // Different duration starts also invalidate a cross-edition margin comparison.
    assert.equal(rows.filter(r=>r.latest.label.endsWith("margin")).length,dates[0]===dates[1]?3:0);
  }
});
