const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync("research/fmp_research.js","utf8");
const {analystRangeSnapshot,analystRangeText}=vm.runInNewContext(
  source+"\n({analystRangeSnapshot,analystRangeText})"
);
const valid={status:"available",retrieved_at_utc:"2026-12-19T12:00:00Z",rows:[
  {symbol:"ABC",date:"2027-12-31",currency:"USD",values:{
    revenueAvg:100,revenueLow:80,revenueHigh:120,epsAvg:2,epsLow:1,epsHigh:3,
    numAnalystsRevenue:7,numAnalystsEps:5
  }},
  {symbol:"ABC",date:"2028-12-31",currency:"EUR",values:{
    revenueAvg:110,revenueLow:90,revenueHigh:130,epsAvg:2.2,epsLow:1.5,epsHigh:3,
    numAnalystsRevenue:8,numAnalystsEps:6
  }},
  {symbol:"ABC",date:"2029-12-31",currency:"USD",values:{
    revenueAvg:90,revenueLow:80,revenueHigh:100,epsAvg:2,epsLow:1,epsHigh:3,
    numAnalystsRevenue:7.5,numAnalystsEps:5
  }},
  {symbol:"ABC",date:"2030-12-31",currency:"USD",values:{
    revenueAvg:90,revenueLow:120,revenueHigh:100,epsAvg:2,epsLow:1,epsHigh:3,
    numAnalystsRevenue:7,numAnalystsEps:5
  }},
  {symbol:"OTHER",date:"2027-12-31",currency:"USD",values:{
    revenueAvg:1,epsAvg:1,numAnalystsRevenue:1,numAnalystsEps:1
  }}
]};
const packet=analystRangeSnapshot(valid,"ABC","2026-12-20");
assert.equal(packet.status,"available");
assert.equal(packet.retrieved,"2026-12-19T12:00:00Z");
assert.equal(packet.rows.length,2);
assert.equal(packet.rejected,3);
assert.equal(analystRangeText(packet.rows[0].values,"revenue"),"80 – 100 – 120");
assert.equal(analystRangeText(packet.rows[0].values,"eps"),"1 – 2 – 3");
const futureReceipt=analystRangeSnapshot({...valid,retrieved_at_utc:"2026-12-21T00:00:00Z"},"ABC","2026-12-20");
assert.equal(futureReceipt.status,"retrieval date unavailable");
const missing=analystRangeSnapshot({status:"access_denied",rows:[]},"ABC","2026-12-20");
assert.equal(missing.status,"access_denied");
assert.equal(missing.rows.length,0);
const single=(row)=>analystRangeSnapshot({...valid,rows:[row]},"ABC","2026-12-20");
const row=valid.rows[0];
for(const value of [-1,1e18,NaN,Infinity,[],true,"80"]) {
  assert.equal(single({...row,values:{...row.values,revenueLow:value}}).rows.length,0);
}
for(const utc of ["2026-12-20T24:00:00Z","2026-11-31T12:00:00Z","2026-11-17T12:00:00",null])
  assert.equal(analystRangeSnapshot({...valid,retrieved_at_utc:utc},"ABC","2026-12-20").rows.length,0);
for(const bad of [null,{},["ABC"]," ABC",""]) assert.equal(analystRangeSnapshot(valid,bad,"2026-12-20").rows.length,0);
const negative=single({...row,values:{epsLow:-3,epsAvg:-1,epsHigh:0,numAnalystsEps:4}});
assert.equal(analystRangeText(negative.rows[0].values,"eps"),"-3 – -1 – 0");
const counts=single({...row,currency:null});
assert.equal(counts.restricted,1);
assert.equal(counts.rows[0].values.numAnalystsEps,5);
assert.equal(counts.rows[0].values.epsAvg,null);
assert.equal(single({...row,currency:null,values:{epsAvg:2}}).rows.length,0);
assert.equal(single({...row,currency:"EUR =",values:{epsAvg:2}}).rows.length,0);
const copy=JSON.parse(JSON.stringify(row));
const both=()=>analystRangeSnapshot({...valid,rows:[row,copy]},"ABC","2026-12-20");
assert.equal(both().rows.length,1);
copy.values.epsAvg=2.1;
assert.equal(both().rows.length,0);
assert.equal(both().rejected,2);
const controls={};
function element(tag,text,className) {
  const node={tag,text,className,children:[],append(...args){this.children.push(...args);},
    add(option){if (!this.children.length) this.value=option.value; this.append(option);},
    setAttribute(name,value){if (name==="aria-label") controls[value]=this;},
    replaceChildren(...args){this.children=args;}};
  return node;
}
const documentStub={createElement:element};
const api=vm.runInNewContext(fs.readFileSync("research/valuation.js","utf8")+"\n"+source+
  "\nvar document=doc; ({renderExtendedResearch,financialWorkbook})",{
    doc:documentStub,TextEncoder,report:{as_of:"2026-12-20"},
    Option:function(label,value){this.label=label;this.value=value;},
    action:element,line:element
  });
let sheets;
const host=element("main");
api.renderExtendedResearch(host,{ticker:"ABC",fmp_research:{"analyst-estimates":valid}},s=>{sheets=s;});
assert.equal(sheets.filter(s=>s.title.toLowerCase().includes("analyst")).length,1);
const section=sheets.find(s=>s.title==="Annual analyst estimates");
assert.equal(section.rows.length,2);
assert.equal(section.rows[0][5],7);
assert.equal(section.rows[0][6],5);
assert.equal(section.rows[0][7],valid.retrieved_at_utc);
assert.doesNotMatch(JSON.stringify(sheets),/2029-12-31|2030-12-31|OTHER/);
const select=(name,value)=>{
  const node=controls["Analyst estimate "+name];
  assert.ok(node);
  node.value=value;
  node.onchange();
};
select("year","2028");
assert.equal(section.rows.length,1);
assert.equal(section.rows[0][2],"EUR");
const workbook=api.financialWorkbook([section],"ABC","2026-12-20");
const xml=Array.from(workbook,b=>String.fromCharCode(b)).join("");
assert.match(xml,/2028-12-31/);
assert.match(xml,/Revenue in reported currency units/);
assert.doesNotMatch(xml,/USD in millions|2027-12-31|2029-12-31|2030-12-31|OTHER/);
select("currency","USD");
assert.equal(section.rows.length,0);
select("year","all");
assert.equal(section.rows[0][2],"USD");
console.log("Analyst ranges, issuer and receipt checks, table filters and workbook passed.");
