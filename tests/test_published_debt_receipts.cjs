"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),test=require("node:test"),vm=require("node:vm");
const src=fs.readFileSync("research/valuation.js","utf8");
const filed="2026-07-29",accession="0001193125-26-323660",period_end="2026-06-30";
function fixture() {
  const metrics={debt_current:9227,debt_noncurrent:31067,equity:442387};
  const evidence=Object.fromEntries(Object.entries({
    debt_current:"LongTermDebtCurrent",debt_noncurrent:"LongTermDebtNoncurrent",equity:"StockholdersEquity"
  }).map(([k,tag])=>[k,{filed,accession,tag}]));
  return {ticker:"MSFT",cik:"0000789019",name:"Microsoft",period_end,metrics,evidence};
}
function lookup(change) {
  const row=fixture();
  change(row);
  const node=(tag,text)=>({tag,text,children:[],setAttribute(){},append(...children){this.children.push(...children);},
    replaceChildren(...children){this.children=children;}});
  const panel=node("section");
  const api=vm.runInNewContext(src+";({publishedIssuerDebt})",{
    report:{as_of:"2026-12-19",rows:[row]},tn:node,tb:node,terminalTable:node,TextEncoder
  });
  api.publishedIssuerDebt(panel);
  const form=panel.children[0];
  form.children[0].value=row.ticker;
  form.onsubmit({preventDefault(){}});
  return panel.children[2].children[0].text.split("Long-term debt USD ")[1];
}
test("directory rejects negative, missing or mismatched debt without netting across filings",()=>{
  for(const edit of [r=>r.metrics.debt_current=-1,r=>r.metrics.debt_noncurrent=-1,
    r=>delete r.metrics.debt_current,r=>r.evidence.debt_current.accession="0001193125-26-436133",
    r=>r.evidence.debt_noncurrent.filed="2026-07-30",r=>r.evidence.debt_current.unit="shares",
    r=>r.evidence.debt_noncurrent.tag="Unknown",r=>r.evidence.debt_noncurrent.filed="2026-12-19"]) {
    assert.equal(lookup(edit),"— · Debt / equity —",edit.toString());
  }
});
test("equity affects only leverage and a genuine zero is retained",()=>{
  assert.equal(lookup(()=>{}),"40,294 · Debt / equity 0.09×");
  for(const edit of [r=>delete r.metrics.equity,r=>r.metrics.equity=0,r=>r.metrics.equity=-1,
    r=>r.evidence.equity.accession="0001193125-26-436133"]) {
    assert.equal(lookup(edit),"40,294 · Debt / equity —",edit.toString());
  }
  assert.equal(lookup(r=>r.metrics.debt_current=r.metrics.debt_noncurrent=0),"0 · Debt / equity 0×");
});
