const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const src=fs.readFileSync("research/global_economy.js","utf8");
const calculate=vm.runInNewContext(src.slice(0,src.indexOf(";(() =>"))+";publishedCohort");
const sample=(period,value,updated="2026-01-05")=>({code:"BRA",id:"BN.CAB.XOKA.GD.ZS",period,value,updated});
const data=[sample("2024",-4),sample("2025",0)];
const study=(rows,codes=["BRA"],known="2026-01-06")=>calculate(rows,codes,"2025",known,"2026-01-06",new Set(["BRA","IND"]));
assert.equal(study(data).at(-1).difference,4);
assert.equal(study(data,["BRA","IND"]).length,10);
assert.equal(study(data,["IND"]).at(-1).current,null);
assert.equal(study([data[0],sample("2025",null)]).at(-1).difference,null);
assert.equal(study([data[0],sample("2025",2,"2026-01-06")]).at(-1).difference,null);
assert.equal(study(data,["BRA"],"2026-01-04").at(-1).current,null);
assert.throws(()=>study(data,["BRA"],"2026-01-07"));
assert.throws(()=>study(data,["BRA","BRA"]));
assert.throws(()=>study([...data,...data]));
assert.throws(()=>study(data,["WLD"]));

const exportRows=vm.runInNewContext(src.slice(0,src.indexOf(";(() =>"))+";publishedCohortCSV");
const allowed=new Set(src.match(/const economies = new Set\(\("([A-Z ]+)"\)/)[1].split(" "));
const pop="SP.POP.TOTL",cab="BN.CAB.XOKA.GD.ZS",unemployment="SL.UEM.TOTL.ZS";
const rows=[...allowed].flatMap(code=>[2024,2025].map(year=>({
  ...sample(String(year),year-2024),id:pop,name:"Test "+code,code})));
const full=(source=rows,group="all",year="2025",known="2026-01-06")=>
  calculate(source,group,year,known,"2026-01-06",allowed);
assert.ok(allowed.size>216);
assert.equal(full().length,allowed.size*5);
assert.equal(full().filter(r=>r.difference===1 && r.changeUnit==="persons").length,allowed.size);
assert.deepEqual(full().map(r=>r.code),full([...rows].reverse()).map(r=>r.code));
const ordered=[...allowed].reverse();
assert.deepEqual(Array.from(full(rows,ordered).filter(r=>r.id===pop),r=>r.code),ordered);
assert.throws(()=>full(rows,[...ordered,"BRA"]));
for(const invalid of [null,[],Array(1),{},["BRA",null],["BRA","bra"],["WLD"],["HIC"],["BRA","USA","USA"],[""]])
  assert.throws(()=>full(rows,invalid));
for(const invalid of [2025,"0000","1899",null,"2026","2025 ","2025-01-01",["2025"]])
  assert.throws(()=>full(rows,["USA"],invalid));
for(const invalid of ["2025-02-29","2026-01-08","2025-12-31","2026-1-5","2026-01-01T00:00:00Z"])
  assert.throws(()=>full(rows,"all","2025",invalid));

// Build membership and labels from eligible cells only, even when a label changes.
const partial=[{...data[0],name:"Brazil earlier"},
  {...data[1],name:"Brazil later",updated:"2026-01-06"},
  {...sample("2025",null),code:"IND",name:"India"},
  {...sample("2024",1),code:"WLD",name:"World"},
  {...sample("2024",2),code:"USA",name:"Future only",updated:"2026-01-06"},
  {...sample("2022",2),code:"JPN",name:"Outside pair"},
  {...sample("2025",2),code:"GBR",name:"Outside five",id:"NY.GDP.MKTP.CD"},
  {...sample("2025",2),code:"XKX",name:"Incomplete year",updated:"2025-11-01"}];
const prior=full(partial,"all","2025","2026-01-05");
assert.equal(prior.length,10);
assert.doesNotMatch(JSON.stringify(prior),/World|later|Future|Outside|Incomplete|2026-01-06/);
assert.equal(prior[0].name,"Brazil earlier");
assert.equal(prior[4].end,"Absent");
assert.equal(prior[9].start,"Absent");
assert.equal(prior[9].end,"Unreported");
assert.equal(prior[9].difference,null);
assert.equal(full(partial)[0].name,"Brazil later");
assert.equal(full(partial)[4].status,"Different updates");
assert.equal(full(partial)[4].difference,null);
assert.deepEqual(full(partial),full([...partial].reverse()));
assert.equal(full(rows,"all","2025","2026-01-04").length,0);
assert.throws(()=>full([...partial,data[0]]));
for(const bad of [false,"",undefined,NaN,Infinity,"3.1"])
  assert.throws(()=>full([sample("2025",bad)]));
for(const [id,value] of [[pop,-1],[unemployment,101],[unemployment,-0.01]])
  assert.throws(()=>full([{...data[0],id,value}]));
for(const [a,b,d] of [[10.116,12.006,1.89],[-0.2,0.1,0.3],[3e-10,4e-10,1e-10],[0,0,0],
                     [-Number.MAX_VALUE,Number.MAX_VALUE,null]]) {
  const outcome=study([sample("2024",a),sample("2025",b)]).at(-1);
  assert.equal(outcome.difference,d);
  assert.equal(outcome.status,d===null?"Outside numeric range":"Comparable");
}
const output=exportRows([prior[4],prior[9]],{[cab]:["Balance","% of GDP"]},"2025","2026-01-05","2026-01-06","All eligible economies");
assert.equal(output.length,3);
assert.equal(output[0].length,22);
assert.ok(output.every(r=>r.length===22));
assert.equal(output[1][5],"2024");
assert.equal(output[1][6],-4);
assert.equal(output[1][10],null);
assert.equal(output[1][12],undefined);
assert.equal(output[2][11],"Unreported");
assert.equal(output[2][12],"2026-01-05");
assert.equal(output[2][13],null);
assert.equal(output[2][14],"pp");
assert.equal(output[2][21],"https://data.worldbank.org/indicator/"+cab);
console.log("All supported economies, custom order, date exclusions, raw inputs, missingness, units and CSV passed");
