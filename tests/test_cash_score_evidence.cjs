"use strict";
const assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm");
const test = require("node:test");
const source = name => fs.readFileSync("research/"+name+".js","utf8");
const code = ["valuation","terminal","funnel"].map(source).join("\n");
const {annualCashChecks,annualDiagnostics,annualReceipts} =
  vm.runInNewContext(code+";({annualCashChecks,annualDiagnostics,annualReceipts})",{TextEncoder});
const text = source("funnel");
const local = vm.runInNewContext(text.slice(text.indexOf("function annualCashChecks("))+";annualCashChecks");
const cik="0000789019", day="2026-07-30";
const filing={accession:"0001193125-26-323660",filed:"2026-07-29"};
// Cash flow statement, Microsoft FY26 10-K, FY26 and FY25. USD.
const history=()=>[0,1].map(i=>({
  period_end:(2026-i)+"-06-30",
  period_starts:{operating_cash:(2025-i)+"-07-01",capex:(2025-i)+"-07-01"},
  values:{operating_cash:[182935e6,136162e6][i],capex:[115948e6,64551e6][i],
    free_cash_flow:[66987e6,71611e6][i]},
  evidence:{operating_cash:{...filing,tag:"NetCashProvidedByUsedInOperatingActivities"},
    capex:{...filing,tag:"PaymentsToAcquirePropertyPlantAndEquipment"}}
}));
const all=rows=>[local(rows,day,cik),annualCashChecks(rows,day,cik),
  annualDiagnostics(rows,day,"no",null,false,cik).cashChecks];
const pick=(rows,label="Free cash flow")=>rows.find(x=>x.label===label);
test("MSFT same filing comparison permits a verified formula or a missing derived field",()=>{
  for(const remove of [false,true]){
    const rows=history();
    if(remove)for(const r of rows)delete r.values.free_cash_flow;
    for(const table of all(rows)){
      const f=pick(table);
      assert.equal(f.now.value,66987e6);
      assert.equal(f.prior.value,71611e6);
      assert.ok(Math.abs(f.change-(66987-71611)/71611*100)<1e-10);
    }
  }
});
test("an excluded or contradictory FCF never reappears as a comparison or score input",()=>{
  for(const i of [0,1])for(const bad of [null,0,1,NaN,"66987000000",Infinity,"excluded"]){
    const rows=history();
    if(bad==="excluded")rows[i].annual_exclusions={free_cash_flow:"conflicting_annual_observations"};
    else rows[i].values.free_cash_flow=bad;
    const before=structuredClone(rows);
    for(const table of all(rows)){
      const f=pick(table);
      assert.equal(f[i?"prior":"now"].value,null);
      assert.equal(f[i?"now":"prior"].value,i?66987e6:71611e6);
      assert.equal(f.change,null);
      assert.match(f.reason,/conflicts|excluded/);
      assert.equal(pick(table,"Operating cash").now.value,182935e6);
      assert.equal(pick(table,"Capital expenditure").prior.value,64551e6);
    }
    assert.deepEqual(rows,before);
  }
});
test("a change in presentation withholds only the affected comparison",()=>{
  const rows=history(), checked=annualReceipts({cik,history:rows},day);
  checked[0].presentation={fields:["capex"]};
  const table=annualCashChecks(rows,day,cik,checked);
  for(const key of ["Capital expenditure","Free cash flow"]){
    assert.equal(pick(table,key).reason,"Reporting scope changed");
    assert.equal(pick(table,key).change,null);
    assert.ok(pick(table,key).prior.value>0);
  }
  assert.ok(pick(table,"Operating cash").change>0);
  checked[0].lines.find(x=>x.key==="capex").accession="0001193125-26-923660";
  assert.equal(pick(annualCashChecks(rows,day,cik,checked)).now.value,null);
});
