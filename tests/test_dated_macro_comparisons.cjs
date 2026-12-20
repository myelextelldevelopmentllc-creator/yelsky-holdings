const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/indicators.js","utf8");
const code=src.slice(src.indexOf("const publicMacroUnits="),src.indexOf("function initSourceDesk()"));
const {parse,compare,display}=vm.runInNewContext(code+
  ";({parse:publicMacroWindow,compare:compareMacroPeriods,display:addMacroComparison})",{
  tn:(tag,text)=>({tag,text,items:[],append(...args){this.items.push(...args);},
    add(option){this.items.push(option);},setAttribute(){}}),
  Option:function(label,value){this.label=label;this.value=value;}
});
// Historical vintages, not a current estimate. Published 2025-08-28 and 2026-01-13.
// https://www.bea.gov/news/2025/gross-domestic-product-2nd-quarter-2025-second-estimate-and-corporate-profits-preliminary
// https://www.bls.gov/news.release/archives/cpi_01132026.htm (Table 1, unadjusted all items).
const checked="2026-01-13T17:00:00Z";
const gdp=parse("gdp",[["2025Q1",-0.5],["2025Q2",3.3]],"2025-08-28T18:00:00Z");
assert.equal(compare(gdp,0,1).change,3.8);
assert.equal(compare(gdp,0,1).unit,"percentage points");
assert.equal(compare(gdp,0,1).percent,null);
const cpi=parse("CPI",[["2025-11",324.122],["2025-12",324.054]],checked);
assert.equal(compare(cpi,0,1).change,-0.068);
assert.equal(compare(cpi,0,1).unit,"index points");
assert.equal(compare(cpi,0,1).percent.toFixed(5),"-0.02098");
for(const pair of [[1,0],[0,0],[-1,1],[0,2],[0.5,1],[null,1]])
  assert.equal(compare(cpi,...pair),null);

// Synthetic controls for gaps, time ordering, unit stability and malformed packets.
for(const [key,unit] of Object.entries({payroll:"thousand jobs",earnings:"USD per hour",
  unemployment:"percentage points",PPI:"index points",quits:"thousand quits",hires:"thousand hires",
  openings:"thousand openings",layoffs:"thousand layoffs and discharges"})) {
  const data=parse(key,[["2024-11",20],["2025-01",18],["2025-03",22]],checked);
  const answer=compare(data,0,2);
  assert.equal(answer.change,2);
  assert.equal(answer.unit,unit);
  assert.deepEqual(Array.from(answer.missing),["2024-12","2025-02"]);
  assert.equal(answer.percent?.toFixed(3)??null,key==="PPI"?"10.000":null);
}
const zero=parse("payroll",[["2025-10",5],["2025-12",0]],checked);
assert.equal(compare(zero,0,1).change,-5);
assert.deepEqual(Array.from(compare(zero,0,1).missing),["2025-11"]);
assert.deepEqual(Array.from(compare(parse("gdp",[["2024Q3",3],["2025Q2",2]],checked),0,1).missing),
  ["2024Q4","2025Q1"]);
for(const rows of [null,[],[["2025-11",1],["2025-11",1]],[["2025-09",1],["2025-01",2]],
  [["2025-13",2]],[["2025-10-01",5]],[["2026-01",1]],[["2026-02",5]],[["2025-07",NaN]],
  [["2025-07",1,"USD"]],[["2025-07",-1]],[["2025-07","8"]],[["2025-07",1e13]],
  Array.from({length:7},(_,i)=>["2025-0"+(i+1),i+1])])
  assert.equal(parse("CPI",rows,checked),null);
for(const stamp of [null,0,"2026-02-29T00:00:00Z","2026-01-01","2099-01-01T00:00:00Z"])
  assert.equal(parse("payroll",[["2025-03",0]],stamp),null);
for(const bad of [["gdp","2025-12",1],["gdp","2026Q1",1],["unemployment","2025-03",101],
  ["PPI","2025-02",0],["constructor","2025-03",42],["earnings","2025-03",-1]])
  assert.equal(parse(bad[0],[[bad[1],bad[2]]],checked),null);

const info={append(controls,result){this.controls=controls;this.result=result;}};
display(info,parse("gdp",[["2024Q3",1],["2025Q1",-1],["2025Q2",2]],checked),"Growth",
  new Intl.NumberFormat("en-US"));
assert.match(info.result.textContent,/Quarterly change · 3 percentage points/);
const [start,,end]=info.controls.items;
start.value="0";start.onchange();
assert.match(info.result.textContent,/across selected periods · 1 percentage point · missing 2024Q4/);
end.value="1";end.onchange();
assert.match(info.result.textContent,/-2 percentage points/);
start.value="1";start.onchange();
assert.equal(info.result.textContent,"Choose an earlier start period.");
console.log("GDP and CPI releases, month and quarter gaps, units, selector changes and invalid packets passed.");
