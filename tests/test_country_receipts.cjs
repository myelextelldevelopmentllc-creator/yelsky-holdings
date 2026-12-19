const assert=require("node:assert/strict");
const test=require("node:test");
const src=require("node:fs").readFileSync("research/global_economy.js","utf8");
const code=src.slice(src.indexOf("const countryFundamentals"),src.indexOf("const cohortDay"))+
  src.slice(src.indexOf("function wdiChangeUnit"),src.indexOf("function wdiMembership"));
const receipts=require("node:vm").runInNewContext(code+";wdiProfileReceipts");
const cpi="FP.CPI.TOTL.ZG", gdp="NY.GDP.MKTP.CD";
const indicators={[cpi]:["Inflation","% annual"],[gdp]:["GDP","current US$"],"FI.RES.TOTL.MO":["Private","months"]};
function record(id,year,value,updated="2025-05-10") {
  return [JSON.stringify(["CAN",id,year]),{value,updated}];
}
test("public receipts retain levels, percentage points, percent, zero and explicit gaps",()=>{
  const index=new Map([record(cpi,"2023",1.5),record(cpi,"2024",-0.1),record(gdp,"2023",5),record(gdp,"2024",0)]);
  const rows=receipts(index,["CAN","USA"],indicators,"2024",1);
  assert.equal(rows.length,4);
  assert.deepEqual(Array.from(rows[0].slice(10,13)),[-1.6,"pp","Comparable"]);
  assert.equal(rows[0][14],"https://data.worldbank.org/indicator/"+cpi);
  assert.equal(rows[1][12],"End absent");
  assert.equal(rows[2][8],0);
  assert.deepEqual(Array.from(rows[2].slice(10,13)),[-100,"%","Comparable"]);
  assert.equal(rows[3][10],null);
});
test("reasons for suppressed comparisons survive export",()=>{
  for (const [base,date,state] of [[null,"2025-05-10","Start unreported"],[0,"2025-05-10","Nonpositive start"],
    [2,"2025-05-01","Different updates"]]) {
    const index=new Map([record(gdp,"2021",base,date),record(gdp,"2024",10)]);
    const row=receipts(index,["CAN"],indicators,"2024",3)[1];
    assert.equal(row[4],"2021");
    assert.equal(row[6],date);
    assert.equal(row[10],null);
    assert.equal(row[12],state);
  }
  assert.throws(()=>receipts(new Map(),["CAN"],indicators,"2024",0));
});
