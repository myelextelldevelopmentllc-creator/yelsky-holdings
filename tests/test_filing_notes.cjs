const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {annualDisclosure:table,annualNoteFacts:facts}=vm.runInNewContext(
  fs.readFileSync("research/fmp_research.js","utf8")+";({annualDisclosure,annualNoteFacts})");
const data=JSON.parse(fs.readFileSync("research/annual_disclosures.json","utf8"));
const cutoff="2026-11-17";
const ms="0000789019",apple="0000320193";
assert.equal(data.length,2);
for(const [cik,day,total,expense,sales] of [[ms,"2026-07-30",46136,12405,331839],
  [apple,"2026-11-04",78678,13789,478834]]) {
  const d=table(data,cik,day);
  assert.equal(d.cik,cik);
  assert.equal(d.sales[0],sales);
  assert.equal(d.debt.total,total);
  assert.equal(d.compensation.expense[0],expense);
  const folder="https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+d.accession.replaceAll("-","")+"/";
  assert.equal(d.url,folder+d.accession+"-index.htm");
  assert.equal(d.primary,folder+d.document);
  assert.equal(table(data,cik,d.filed),null);
  assert.equal(table(data,cik,"2025-12-31"),null);
  assert.equal(table([d,d],cik,cutoff),null);
  for(const axis of ["segments","products","geography"]) {
    for(let i=0;i<3;i++)
      assert.equal(Object.values(d[axis].rows).reduce((sum,values)=>sum+values[i],0),d.sales[i]);
    const corrupt=structuredClone(d);
    Object.values(corrupt[axis].rows)[0][1]++;
    assert.equal(table([corrupt],cik,cutoff),null);
  }
  for(const patch of [{filed:"2026-01-01"},{end:"2025-10-01"},{document:"../file.htm"},
    {unit:"EUR"},{accession:"0000320193-26-000027"},{form:"10-K/A"},{sales:[1,2]},
    {debt:{...d.debt,total:1}},{compensation:{...d.compensation,expense:[1,null,2]}}])
    assert.equal(table([{...d,...patch}],cik,cutoff),null);
}
assert.equal(table(data,ms,cutoff).debt.principal[1],0);
assert.equal(table(data,apple,cutoff).products.rows.iPhone[0],254098);
assert.equal(table(data,"0000000001",cutoff),null);
assert.equal(table(data.map(d=>({...d,cik:apple})).slice(0,1),apple,cutoff),null);

// Database-shaped receipts for a duration and sparse instant principal, USD.
const rec={cik:ms,start:"2025-07-01",end:"2026-06-30",unit:"USD",taxonomy:"us-gaap",
  accession:"0001193125-26-323660",form:"10-K",filed:"2026-07-29",
  expense:12405000000,principal:[9250000000,0,null,0,500000000,34385000000]};
const parse=(...annual_notes)=>facts({cik:ms,history:[{period_end:rec.end}],annual_notes},cutoff);
assert.equal(parse(rec).length,1);
assert.equal(parse(rec)[0].principal[1],0);
assert.equal(parse(rec)[0].principal[2],null);
assert.equal(parse(rec)[0].expense,12405000000);
for(const patch of [{cik:apple},{end:"2026-04-30"},{filed:"2026-11-17"},{filed:"2026-02-29"},
  {filed:"2026-06-01"},{form:"10-Q"},{accession:"bad"},{unit:"EUR"},{taxonomy:"ifrs-full"}])
  assert.equal(parse({...rec,...patch}).length,0);
for(const start of ["2025-09-01","2026-06-01",null,"2025-02-29"]) {
  const result=parse({...rec,start})[0];
  assert.equal(result.expense,null);
  assert.equal(result.principal[0],9250000000);
}
for(const principal of [[0],[-1,0,0,0,0,0],[null,null,null,null,null,null],[0,"1",2,3,4,5],[0,1,2,3,4,Infinity]])
  assert.equal(parse({...rec,principal})[0].principal,null);
assert.equal(parse(rec,{...rec,expense:0}).length,0);
assert.equal(parse(rec,{...rec,filed:"2026-08-01"}).length,0);
const amendment={...rec,form:"10-K/A",filed:"2026-08-01",accession:"0001193125-26-323661",expense:0};
assert.equal(parse(rec,amendment).length,2);
assert.equal(parse(rec,amendment)[0].expense,0);
assert.equal(parse(rec,amendment)[1].expense,12405000000);
console.log("Dated 10-K note tables, separate axes, XBRL contexts, amendments and receipt links passed.");

// Exercise the renderer separately from the period and source validators.
function node(tag,text="") {
  return {tag,text,items:[],add(o){this.items.push(o);this.value??=o.value;},
    append(...items){this.items.push(...items);},replaceChildren(){this.items=[];},setAttribute(){}};
}
const render=vm.runInNewContext(fs.readFileSync("research/fmp_research.js","utf8")+";mountAnnualNotes",
  {valElement:node,Option:function(label,value){this.value=value;},terminalTable:(headers,rows)=>({headers,rows})});
const host=node("div"),link=(name,url)=>({name,url});
render(host,table(data,ms,cutoff),parse(rec,amendment),link);
const [,select,out]=host.items[0].items;
assert.equal(select.items.length,7);
for(const item of select.items) {
  select.value=item.value;
  select.onchange();
  const rows=out.items.at(-1).rows;
  assert.ok(rows.length>0);
  if(item.value==="Debt maturities") {
    assert.equal(rows[1][1],"0");
    assert.equal(rows.at(-1)[1],"46,136");
  }
  if(item.value==="Principal by filing") {
    assert.equal(rows[0][4],"—");
    assert.equal(rows[0][3],"0");
  }
  if(item.value==="Stock compensation by filing") {
    assert.equal(rows[0][3],"0");
    assert.equal(rows[1][3],"12,405,000,000");
  }
  if(item.value==="Reportable segments") {
    assert.equal(rows[0][4],"19,186");
    assert.equal(rows.at(-1)[5],"100.00%");
  }
}
const empty=node("div");
render(empty,null,[],link);
assert.equal(empty.items.length,0);
