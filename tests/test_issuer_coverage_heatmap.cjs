const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync("research/indicators.js","utf8")+"\n"+fs.readFileSync("research/market_views.js","utf8");
const {coverage,fx}=vm.runInNewContext(source+";({coverage:issuerCoverageHeatmap,fx:historicalFxHeatmap})");
const editions=JSON.parse(fs.readFileSync("research/fx_reference_editions.json","utf8"));
const cutoff="2026-12-20";
// Microsoft filed using a filing agent. The first ten accession digits are not the CIK.
const proof={tag:"RevenueFromContractWithCustomerExcludingAssessedTax",filed:"2026-07-29",accession:"0001193125-26-323660"};
const msft={ticker:"MSFT",cik:"0000789019",name:"MICROSOFT CORP",sic:"7372",period_end:"2026-06-30",
  evidence:{revenue:proof}};
const apple={ticker:"AAPL",cik:"0000320193",name:"Apple Inc.",sic:"3571",period_end:"2025-09-27",
  evidence:{revenue:{filed:"2025-10-31",form:"10-K",accession:"0000320193-25-000079"}}};
const set=coverage([msft,apple,{...msft,ticker:"test-class",cik:"789019"}],cutoff);
assert.equal(set.issuers.length,2);
assert.equal(set.groups.length,2);
assert.equal(set.issuers[1].cik,"0000789019");
assert.equal(set.issuers[1].source,"https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm");
assert.equal(set.issuers[1].age,144);
assert.equal(set.issuers[1].bucket,1);
assert.equal(set.groups[0].sic,"3571");
assert.equal(set.groups[0].values.join(","),"0,0,0,1");
assert.equal(set.groups[1].values.join(","),"0,1,0,0");
assert.equal(set.groups[1].total,1);
assert.equal(coverage([msft],"2026-07-29").issuers.length,0);
assert.equal(coverage([msft],"2026-07-30").issuers[0].age,1);
for(const [days,bucket] of [[1,0],[89,0],[90,1],[179,1],[180,2],[364,2],[365,3],[400,3]]) {
  const date=new Date(Date.parse(proof.filed)+days*86400000).toISOString().slice(0,10);
  assert.equal(coverage([msft],date).issuers[0].bucket,bucket);
}
for(const change of [{cik:0},{cik:"0000000000"},{sic:"0000"},{sic:"abc"},{name:"   "},{evidence:null},
  {period_end:"2026-09-30"},{period_end:"2026-06-31"},{period_end:"2027-06-30"},{period_end:""}])
  assert.equal(coverage([{...msft,...change}],cutoff).issuers.length,0);
for(const change of [{filed:"2026-02-30"},{filed:"2026-06-01"},{cik:"0000320193"},{period_end:"2025-06-30"},
    {form:"8-K"},{form:"10-Q"},{accession:"0001193125-25-323660"},{accession:"123456"},
    {filing_url:"https://www.sec.gov/Archives/edgar/data/320193/000119312526323660/0001193125-26-323660-index.htm"},
    {tag:""},{filed:"2026-12-20"},{accession:"0000000000-26-323660"}])
  assert.equal(coverage([{...msft,evidence:{revenue:{...proof,...change}}}],cutoff).issuers.length,0);
const conflict=coverage([msft,{...msft,sic:"3571"}],cutoff);
assert.equal(conflict.rejected.conflicts,1);
assert.equal(conflict.issuers.length,0);
assert.equal(coverage([msft,{...msft,cik:"0000320193"}],cutoff).issuers.length,0);
assert.equal(coverage([msft,{...msft,evidence:{revenue:{...proof,filed:"2026-07-30"}}}],cutoff).issuers.length,0);
for(const day of ["bad",null,"2026-11-31"]) assert.throws(()=>coverage([msft],day));
assert.throws(()=>coverage(null,cutoff));
assert.equal(coverage([],cutoff).issuers.length,0);
const codes=["USD","EUR","JPY","AUD"];
const matrix=(start="2026-12-10",end="2026-12-11",max=cutoff,symbols=codes)=>fx(editions,max,start,end,symbols);
const {matrix:cells,start,end}=matrix();
assert.equal(start.release,"2026-12-14");
assert.equal(end.release,"2026-12-14");
assert.equal(end.link,"https://www.federalreserve.gov/releases/h10/20261214/");
assert.equal(cells[0][0].state,"same");
assert.equal(cells[0][3].change,0);
assert.equal(cells[3][0].change,0);
assert.equal(cells[1][0].before,1.0805);
assert.equal(cells[1][0].after,1.079);
assert.ok(Math.abs(cells[1][0].change-100*(1.079/1.0805-1))<1e-10);
assert.ok(Math.abs(cells[0][1].change-100*(1.0805/1.079-1))<1e-10);
assert.ok(cells[0][1].change>0);
assert.ok(cells[1][0].change<0);
assert.ok(Math.abs(cells[1][2].change-100*(1.079*161.33/(1.0805*161.46)-1))<1e-10);
for(const [i,row] of cells.entries()) for(const [j,cell] of row.entries()) {
  if(i===j) assert.equal(cell.state,"same");
  else assert.ok(Math.abs((1+cell.change/100)*(1+cells[j][i].change/100)-1)<1e-12);
}
for(const day of ["2026-11-11","2026-11-26","2026-10-12"]){
  const empty=matrix(day,"2026-12-11").matrix;
  assert.equal(empty.flat().filter(x=>x.state==="missing").length,12);
  assert.equal(empty[0][1].change,undefined);
}
assert.throws(()=>matrix("2026-12-10","2026-12-11","2026-12-13"));
assert.throws(()=>matrix("2026-12-11","2026-12-10"));
assert.throws(()=>matrix("2026-12-10","2026-12-10"));
assert.throws(()=>matrix("2026-12-11","2026-12-18"));
assert.throws(()=>matrix("2026-12-10","2026-12-11",cutoff,["EUR","EUR"]));
assert.throws(()=>matrix("2026-12-10","2026-12-11",cutoff,["USD","RUB"]));

// Exercise the actual event handlers as well as the matrix functions.
const el=(tag,text)=>({tag,text,value:"",children:[],style:{},validity:{valid:true},
  setAttribute(k,v){this[k]=v;},querySelector(){return null;},
  append(...nodes){for(const n of nodes){if(typeof n==="object")n.parentElement=this;this.children.push(n);}},
  add(item){if(!this.children.length)this.value=item.value;this.children.push(item);},
  replaceChildren(...nodes){this.children=nodes;this.value="";}});
const mount=vm.runInNewContext(source+";mountIssuerCoverageHeatmap",{
  tn:el,tb:(text,click)=>({...el("button",text),click}),
  report:{rows:[msft,apple],as_of:cutoff,fx_reference:editions},
  Option:function(label,value){this.label=label;this.value=value;},
  terminalTable:(headers,rows)=>({headers,rows})
});
let panel,selected;
mount({after:p=>{panel=p;}},item=>{selected=item;});
panel.open=true;
panel.ontoggle();
const [,controls,status,output,drill]=panel.children;
const [mode,through,sector,group,first,last]=controls.children.map(label=>label.children[0]);
assert.ok(status.textContent.includes("2 distinct issuers"));
sector.value="7372";
sector.oninput();
assert.ok(status.textContent.includes("1 distinct issuers"));
const counts=output.children[1].children[0].rows[0];
assert.equal(counts[1],"0");
counts[2].click();
const receipt=drill.children[1].children[0].rows[0];
assert.equal(receipt[5].href,set.issuers[1].source);
receipt[0].click();
assert.equal(selected,msft);
through.value="2026-07-29";through.oninput();
assert.equal(drill.children.length,0);
assert.equal(output.children.length,1);
through.value=cutoff;through.oninput();
mode.value="fx";mode.onchange();
assert.ok(status.textContent.includes("56 of 56"));
const fxTable=output.children[1];
assert.equal(fxTable.rows[0][2].text,"+0.14%");
assert.equal(fxTable.rows[1][1].text,"−0.14%");
assert.equal(fxTable.rows[0][6].text,"0.00%");
fxTable.rows[1][1].click();
assert.equal(drill.children[1].rows[0][1],"1.0805");
assert.equal(drill.children[1].rows[1][1],"1.079");
first.value="2026-11-26";first.onchange();
assert.equal(output.children[1].rows[0][2],"ND");
assert.equal(drill.children.length,0);
through.value="2026-09-20";through.oninput();
assert.equal(output.children.length,0);
assert.equal(last.children.length,0);
through.value=cutoff;through.oninput();
group.value="Europe";group.onchange();
assert.ok(status.textContent.includes("42 of 42"));
through.value="2027-01-01";through.oninput();
assert.equal(output.children.length,0);
assert.equal(drill.children.length,0);
console.log("Issuer-level SEC freshness and directionally dated H.10 matrix checks passed.");

const nextWeek=matrix("2026-12-17","2026-12-18","2026-12-21");
assert.equal(nextWeek.end.release,"2026-12-21");
assert.equal(nextWeek.matrix[1][0].before,1.0713);
assert.equal(nextWeek.matrix[1][0].after,1.0693);
assert.throws(()=>matrix("2026-12-17","2026-12-18","2026-12-20"));
const changedFx=structuredClone(editions);
changedFx[0].rates[5][5]="1.0704";
assert.throws(()=>fx(changedFx,"2026-12-21","2026-12-17","2026-12-18",codes),/validation/);
