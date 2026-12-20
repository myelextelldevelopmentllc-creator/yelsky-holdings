const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/valuation.js","utf8");
const {annualReceipts,filedComparison,select,filedSheets}=vm.runInNewContext(src.slice(src.indexOf("function annualReceipts("))+";({annualReceipts,filedComparison,select:selectedFiledLines,filedSheets})");
function period(year,revenue,net_income){
  const values={revenue,net_income,assets:100,equity:50,operating_cash:30,capex:10,debt_current:2,debt_noncurrent:8};
  const evidence=Object.fromEntries(Object.keys(values).map(k=>[k,{tag:k.replaceAll("_",""),
    filed:year+"-08-01",accession:"0001193125-"+String(year).slice(2)+"-000001"}]));
  return {period_end:year+"-06-30",values,evidence};
}
const a=period(2026,100,20),b=period(2025,80,10),c=period(2024,50,5);
const years=(cut="2026-08-02")=>annualReceipts({cik:"789019",history:[c,b,a]},cut);

const history=years(), data=filedComparison(history,0,"Income");
const line=select(data,"  ReVENuE ","changes");
assert.equal(line.length,1);
assert.equal(line[0].name,"revenue");
assert.equal(line[0].delta,20);
assert.equal(select(data,"","all").length,data.length);
assert.equal(select(data,"revenue","review").some(x=>x.name==="revenue"),false);
assert.equal(select(data,"netincome","all").length,1);
assert.equal(select(data,".*","all").length,0);
assert.throws(()=>select(data,"","bad"));
const filtered=filedSheets(history,0,line,"0000789019","2026-08-02");
assert.equal(filtered[0].rows.length,1);
assert.equal(filtered[1].rows.length,2);
assert.equal(filtered[0].rows[0][6],20);
assert.equal(filtered[0].rows[0][7],"USD");
for(const row of filtered[1].rows){
  assert.equal(row[2],"revenue");
  assert.equal(row[4],"revenue");
  assert.equal(row[1],"2026-08-02");
  assert.match(row[9],/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/789019\//);
}
const missing=select(data,"interest expense","review");
assert.equal(missing.length,1);
const files=filedSheets(history,0,missing,"0000789019","2026-08-02");
assert.equal(files[0].rows[0].at(-1),"Missing input");
assert.equal(files[1].rows.length,0);
const exercise=select(filedComparison(history,0,"Ratios"),"roe","all");
const ratio=filedSheets(history,0,exercise,"0000789019","2026-08-02");
assert.equal(ratio[0].rows[0][7],"pp");
assert.equal(ratio[1].rows.length,5);
assert.ok(ratio[1].rows.every(r=>r[2]==="ROE"));
assert.equal(select(filedComparison(history,0,"Balance"),"assets","changes").length,0);
