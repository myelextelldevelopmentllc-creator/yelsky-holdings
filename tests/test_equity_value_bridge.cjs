const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const src=fs.readFileSync("research/valuation.js","utf8");
const data=JSON.parse(fs.readFileSync("research/issuer_capitalization.json","utf8"));
const bridge=vm.runInNewContext(src+";datedValueBridge");
const today="2026-12-20",realty="0000726728",health="0000765880";
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,actual+" should match "+expected);
const eligible=(cik,date=today)=>bridge(data,cik,date);
const points=eligible(realty);
assert.equal(points.length,7);
assert.equal(eligible(realty,"2025-05-05").length,0);
assert.equal(eligible(realty,"2025-05-06").length,1);
assert.equal(eligible(realty,"2026-08-05").length,5);
assert.equal(eligible(realty,"2026-08-06").length,6);
assert.equal(eligible(realty,"2026-11-02").length,6);
assert.equal(eligible(health,"2026-11-02").length,2);
assert.equal(eligible(health,"2026-11-03").length,3);
assert.equal(eligible("0000789019").length,0);
for(const [i,[common,equity,debt,cash,ev]] of [
  [52386.627,52542.210,27955.536,319.007,80179],
  [52671.959,52826.469,29324.809,800.447,81351],
  [55920.3,56083.3,29337.6,417.2,85004],
  [52648.2,52799.4,29719.7,419.4,82100],
  [57049,57213,30541,388,87366],
  [58626.7,58792.9,31165.5,534.6,89424],
  [51637.3,51782.9,32004.1,355.8,83431]
].entries()){
  const p=points[i];
  assert.equal(p.commonReported,true);
  close(p.common,common);
  close(p.equity,equity);
  close(p.debt,debt);
  close(p.cash,cash);
  close(p.reconstruction,equity+debt-cash);
  close(p.residual,ev-(equity+debt-cash));
  close(p.enterprise,ev);
  close(p.common+p.other,p.equity);
  assert.equal(p.summaryEquity+p.summaryDebt-p.summaryCash,p.enterprise);
  assert.ok(p.index.includes("/data/726728/"));
  assert.equal(p.filed<today,true);
  if(i){
    const c=p.change;
    close(c.priceEffect+c.sharesEffect+c.rounding,p.common-points[i-1].common);
  }
}
assert.equal(points[3].change.enterprise,null);
const q2=points[5];
assert.equal(q2.index,"https://www.sec.gov/Archives/edgar/data/726728/000072672826000044/0000726728-26-000044-index.htm");
assert.equal(q2.exhibit,"https://www.sec.gov/Archives/edgar/data/726728/000072672826000044/realtyincomeq22026supple.htm");
assert.equal(q2.page,32);
close(q2.calculated,58626.67592);
close(q2.units,166.17672);
close(q2.reconstruction,89423.8);
close(q2.residual,0.2);
close(points[6].change.priceEffect,-7247.90732);
close(points[6].change.sharesEffect,258.57660);
close(points[6].change.rounding,-0.06928);
close(points[6].change.enterprise,-5993);
const doc=eligible(health);
assert.equal(doc[1].change.enterprise,null);
for(const [i,[common,equity,debt,ev]] of [
  [11423.17109,11652.287,10634.708,22286.995],
  [14754.551,15050.984,10244.434,25295.418],
  [13770.03392,14046.039,9604.113,23650.152]
].entries()){
  const point=doc[i];
  assert.equal(point.commonReported,false);
  close(point.calculated,common);
  close(point.equity,equity);
  close(point.debt,debt);
  assert.equal(point.cash,null);
  close(point.reconstruction,ev);
  close(point.enterprise,ev);
  close(point.residual,0);
}
close(doc[2].change.enterprise,-1645.266);
assert.equal(doc[2].index,"https://www.sec.gov/Archives/edgar/data/765880/000162828026068878/0001628280-26-068878-index.htm");
assert.equal(doc[2].exhibit,"https://www.sec.gov/Archives/edgar/data/765880/000162828026068878/ex99209302026.pdf#page=11");
assert.equal(bridge([{...data[0],rows:[...data[0].rows].reverse()}],realty,today)[0].period,"2025-03-31");
for(const mutate of [
  p=>p.shares=0,p=>p.price=null,p=>p.price=1.999,p=>p.shareUnit="shares",
  p=>p.otherShares=1,p=>p.amountUnit="USD thousands",p=>p.summaryUnit="USD thousands",
  p=>p.debtParts.pop(),p=>p.debtParts[1]=null,p=>p.debtParts[0]=0,p=>p.cash=null,p=>delete p.cash,
  p=>p.filed="2026-11-31",p=>p.period="2026-09-30",p=>p.accession="fake",
  p=>p.index=p.index.replace("726728/","765880/"),p=>p.exhibit="https://example.invalid",
  p=>p.equity=3,p=>p.enterprise+=1,p=>p.common-=2,p=>p.debt=null,p=>p.summaryCash+=1,
  p=>p.totalMarket+=1,p=>p.other=null,p=>p.cashBasis="Unverified",p=>p.page=0,
  p=>p.form="10-K",p=>p.attachment="99.1"
]) {
  const copy=JSON.parse(JSON.stringify(data));
  mutate(copy[0].rows[5]);
  assert.throws(()=>bridge(copy,realty,today));
}
for(const mutate of [
  p=>p.debtParts[0]=null,p=>p.cash=0,p=>p.debtParts.pop(),p=>p.debtNetLabel=true,p=>p.common=100,
  p=>p.equity+=1,p=>p.enterprise-=1,p=>p.price="19.97",p=>p.shares=null
]){
  const copy=JSON.parse(JSON.stringify(data));
  mutate(copy[1].rows[2]);
  assert.throws(()=>bridge(copy,health,today));
}
for(const day of ["",null,"2026-11-31","bad","2026-10-28T00:00:00Z"]) assert.throws(()=>eligible(realty,day));
for(const code of ["765880","",null,765880]) assert.throws(()=>eligible(code));
assert.throws(()=>bridge([data[0],data[0]],realty,today));
assert.throws(()=>bridge([{...data[0],currency:"CAD"}],realty,today));
assert.throws(()=>bridge([{...data[0],rows:[...data[0].rows,data[0].rows[1]]}],realty,today));
assert.throws(()=>bridge([{...data[0],rows:[...data[0].rows,{...data[0].rows[1],price:99}]}],realty,today));

// Use the actual control handlers. Model selection and archive selection are separate.
function createElement(type) {
  return {type,value:"",children:[],validity:{valid:true},setAttribute(){},
    append(...children){this.children.push(...children);},
    add(entry){this.children.push(entry);if(this.children.length===1)this.value=entry.value;},
    get options(){return this.children;},
    replaceChildren(){this.value="";this.children=[];}};
}
const mount=vm.runInNewContext(src.slice(0,src.indexOf("function renderValuationStudio("))+";mountDatedValueBridge",{
  document:{createElement},Option:function(text,value){this.text=text;this.value=value;},
  terminalTable:(headers,rows)=>({headers,rows})
});
const open=model=>{
  const host=createElement("div");
  mount(host,data,model,today);
  const panel=host.children[0];
  panel.open=true;panel.ontoggle();
  return panel.children;
};
const [,,controls,status,body,detail]=open({ticker:"O",cik:realty});
const [company,cutoff,measure]=controls.children.map(x=>x.children[0]);
assert.equal(company.value,realty);
assert.ok(status.textContent.includes("7 filings"));
assert.equal(body.children[0].rows.length,7);
assert.equal(body.children[0].rows[0][4],"51,637.300");
assert.ok(detail.children[1].children[0].href.includes("/726728/"));
const inspect=body.children[2].children[0];
inspect.value="2026-06-30";
inspect.onchange();
assert.equal(detail.children[1].children[2].href,q2.exhibit);
company.value=health;
company.onchange();
assert.ok(status.textContent.includes("Separate archive"));
assert.equal(body.children[0].rows.length,3);
assert.equal(detail.children[1].children[2].href,doc[2].exhibit);
assert.ok(!JSON.stringify(detail).includes("/726728/"));
measure.value="enterprise";
measure.onchange();
assert.equal(body.children[0].rows[0][5],"23,650.152");
cutoff.value="2026-05-05";
cutoff.oninput();
assert.equal(body.children.length,0);
assert.equal(detail.children.length,0);
cutoff.value="2025-05-05";
cutoff.oninput();
assert.equal(company.disabled,true);
assert.equal(detail.children.length,0);
cutoff.value="2027-01-01";
cutoff.oninput();
assert.equal(body.children.length,0);
assert.ok(status.textContent.includes("through 2026-12-20"));
for (const model of [{ticker:"AAPL",cik:"0000320193"},{ticker:"MSFT",cik:"0000789019"}]) {
  const view=open(model);
  assert.ok(view[3].textContent.includes(model.cik));
  assert.equal(view[4].children.length,0);
  assert.equal(view[5].children.length,0);
}
console.log("Dated SEC equity, pro-rata cash, debt, partnership units, rounding and issuer changes passed.");

// These are reviewed supplements, not an arbitrary collection of plausible EDGAR URLs.
for (const [i,issuer] of data.entries()) {
  const last=issuer.rows.at(-1);
  for (const row of issuer.rows) {
    const offset=issuer.rows.indexOf(row);
    assert.equal(eligible(issuer.cik,row.filed).length,offset);
    const after=new Date(Date.parse(row.filed)+86400000).toISOString().slice(0,10);
    assert.equal(eligible(issuer.cik,after).at(-1).accession,row.accession);
  }
  for (const alt of ["0000000000"+last.accession.slice(10),last.accession.slice(0,-6)+"000000",
      data[1-i].rows.at(-1).accession,last.accession.slice(0,-6)+"950222"]) {
    const copy=JSON.parse(JSON.stringify(data));
    const r=copy[i].rows.at(-1);
    for(const field of ["index","exhibit"])
      r[field]=r[field].replace(r.accession.replaceAll("-",""),alt.replaceAll("-","")).replace(r.accession,alt);
    r.accession=alt;
    assert.throws(()=>bridge(copy,issuer.cik,today),/validation/);
    assert.throws(()=>bridge([copy[i]],issuer.cik,today),/validation/);
  }
  for(const [key,value] of [["filed","2026-11-01"],["filed","2026-11-03"],["page",last.page+1]]) {
    const copy=JSON.parse(JSON.stringify(data));
    const row=copy[i].rows.at(-1);
    row[key]=value;
    if(key==="page") row.exhibit=row.exhibit.replace(/#page=\d+$/,"#page="+value);
    assert.throws(()=>bridge(copy,issuer.cik,today),/validation/);
    if(value==="2026-11-01") assert.throws(()=>bridge(copy,issuer.cik,"2026-11-02"),/validation/);
  }
}

for (const firm of data) {
  for (const mutate of [
    f=>f.debtLabels.reverse(),
    f=>f.name="Another issuer",
    f=>f.otherClass="Different shares",
    f=>f.debtBasis="Adjusted debt",
    f=>f.rows.at(-1).debtParts.reverse(),
    f=>{const parts=f.rows.at(-1).debtParts;parts[0]++;parts[1]--;},
    f=>{const row=f.rows.at(-1);row.shares++;row.otherShares--;},
  ]) {
    const copy=JSON.parse(JSON.stringify(firm));
    mutate(copy);
    assert.throws(()=>bridge([copy],firm.cik,today),/validation/);
  }
}

// A net label is disclosed only on the reviewed DOC receipt. The O bridge
// already subtracts cash, so no DOC label field belongs on those rows.
for (const firm of data) {
  for (const [index,row] of firm.rows.entries()) {
    const badLabels=firm.ticker==="O"?[true,false,null,"false",1]:[!row.debtNetLabel,null,0];
    for (const label of badLabels) {
      const copy=JSON.parse(JSON.stringify(firm));
      copy.rows[index].debtNetLabel=label;
      assert.throws(()=>bridge([copy],firm.cik,today),/validation/,
        firm.ticker+" "+row.period+" unexpected debt label "+label);
    }
  }
}
