"use strict";
// Two distinct editions of U-Haul's March 2022 balance sheet. USD.
const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const code=["workbench","terminal","valuation"].map(f=>fs.readFileSync("research/"+f+".js","utf8")).join("\n");
const {financialSections}=vm.runInNewContext(code+";({financialSections})",
  {report:{as_of:"2026-12-25",sec_issuers:4464},TextEncoder});
const newer={accession:"0000950170-24-066736",filed:"2024-05-30"};
const earlier={accession:"0000004457-23-000052",filed:"2023-06-02"};
function balance(adjust=()=>{}){
  const h={period_end:"2022-03-31",values:{assets:17327183000,liabilities:11347089000,equity:5952492000},
    evidence:{assets:{tag:"Assets",...newer},liabilities:{tag:"Liabilities",...earlier},
      equity:{tag:"StockholdersEquity",...earlier}}};
  adjust(h,h.evidence);
  const original=structuredClone(h);
  const sections=financialSections({cik:"0000004457",history:[h]}, {},null,"proxy",false,false);
  assert.deepEqual(h,original);
  const sheet=sections[1],sources=sections.at(-1).rows;
  assert.equal(sources.find(r=>r[0]==="Balance check")[1],sheet.note);
  return {note:sheet.note,sources: sources.filter(r=>r[1]===h.period_end),
    amount:name=>sheet.rows.find(row=>row.cells[0]===name).cells[1].v,
    difference:sheet.rows.at(-1).cells[1].v};
}
test("UHAL · keep observations and links, withhold mixed-edition difference of $27,602,000",()=>{
  const r=balance();
  assert.equal(r.amount("Total assets"),17327183000);
  assert.equal(r.amount("Total liabilities"),11347089000);
  assert.equal(r.amount("Stockholders’ equity"),5952492000);
  assert.equal(r.difference,null);
  assert.match(r.note,/Different filings for 2022-03-31/);
  assert.equal(r.sources.length,3);
  for(const [key,,,,acc,link] of r.sources){
    assert.equal(acc,(key==="assets"?newer:earlier).accession);
    assert.equal(link,"https://www.sec.gov/Archives/edgar/data/4457/"+acc.replaceAll("-","")+"/"+acc+"-index.htm");
  }
});
test("same-filing residuals retain zero and signed differences",()=>{
  for(const change of [0,1000,-1000]){
    const r=balance((h,e)=>{
      Object.assign(e.assets,earlier);
      h.values.assets=17299581000+change;
    });
    assert.equal(r.difference,change);
    assert.doesNotMatch(r.note,/Different filings/);
  }
});
test("incompatible form, wrong issuer, date conflict, currency and missing input cannot reconcile",()=>{
  for(const patch of [{form:"10-K/A"},{cik:320193},{filed:"2023-06-01"},
       {currency:"EUR"},{end:"2021-03-31"},{tag:"AssetsCurrent"},{value:null}]){
    const r=balance((h,e)=>{
      Object.assign(e.assets,earlier,patch);
      e.liabilities.form="10-K";
    });
    assert.equal(r.difference,null);
  }
  assert.equal(balance(h=>delete h.values.equity).difference,null);
});
