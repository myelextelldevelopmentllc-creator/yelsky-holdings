const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync("research/global_economy.js","utf8");
const edition=JSON.parse(fs.readFileSync("research/census_goods_202610.json","utf8"));
const begin=source.indexOf("function censusGoodsRows("),end=source.indexOf("function appendCensusGoodsRelease(");
assert.ok(begin>0 && end>begin);
const read=vm.runInNewContext(source.slice(begin,end)+";censusGoodsRows");
const dated=(year="2026",period="oct",day="2026-12-08")=>read(edition,day,year,period);
assert.equal(dated("2026","oct","2026-12-07"),null);
assert.equal(dated("2025","ytd","2026-12-07"),null);
const {world,rows,source:url}=dated();
assert.equal(url,"https://www.census.gov/foreign-trade/Press-Release/ft900/ft900_2610.pdf");
assert.equal(rows.length,233);
assert.equal(world.exports,227158.9);
assert.equal(world.imports,387158.9);
assert.equal(world.balance,-159999.9);
assert.equal(world.deltaBalance,-87679.4);
assert.equal(world.cif,396899.9);
assert.equal(world.exportShare,100);
assert.equal(world.importShare,100);
for (const [name,exports,imports,balance,freight] of [
  ["Mexico",36655.7,67044,-30388.3,67489.7],
  ["Canada",30149.6,35045.7,-4896.1,35920.7],
  ["China",12213.1,32782.2,-20569.1,34982.8]
]) {
  const record=rows.find(r=>r.name===name);
  assert.equal(record.exports,exports);
  assert.equal(record.imports,imports);
  assert.equal(record.balance,balance);
  assert.equal(record.cif,freight);
  assert.equal(record.exportShare,100*exports/227158.9);
  assert.equal(record.importShare,100*imports/387158.9);
}
const mexico=rows.find(r=>r.name==="Mexico");
assert.equal(mexico.deltaExports,7132);
assert.equal(mexico.deltaImports,18552.7);
assert.equal(mexico.deltaBalance,-11420.7);
assert.equal(mexico.page,57);
assert.equal(mexico.priorPage,62);
assert.equal(rows.find(r=>r.name==="Naoero").priorPage,null);
assert.equal(rows.find(r=>r.name==="Naoero").deltaBalance,null);
assert.equal(rows.find(r=>r.name==="Maldives").deltaImports===null,false);
const ytd=dated("2026","ytd");
assert.equal(ytd.world.exports,2076390);
assert.equal(ytd.world.imports,3156230.9);
assert.equal(ytd.rows.find(r=>r.name==="Canada").exports,295772.2);
assert.equal(ytd.rows.find(r=>r.name==="China").imports,247790.8);
assert.equal(ytd.rows.find(r=>r.name==="Mexico").balance,-214407.3);
const older=dated("2025");
assert.equal(older.world.imports,274999.3);
assert.equal(older.world.deltaBalance,null);
assert.equal(older.rows.find(r=>r.name==="Nauru").exportShare>0,true);
const withheld=rows.find(r=>r.name==="Wallis and Futuna");
assert.equal(withheld.imports,null);
assert.equal(withheld.importShare,null);
assert.equal(withheld.deltaImports,null);
assert.equal(withheld.deltaBalance,null);
for(const bad of ["2026-11-31","",null,["2026-12-08"],"bad"]) assert.throws(()=>dated("2026","oct",bad));
for(const change of [
  d=>d.tables["2026"].pop(),d=>d.tables["2025"][4][0]=d.tables["2025"][1][0],
  d=>d.tables["2026"][0][2]=0,d=>d.tables["2026"][13][2]=-1,d=>d.tables["2026"][6][2]=true,
  d=>d.tables["2026"][4][2]=4.124,d=>d.tables["2026"][4][8]=1e18,d=>d.tables["2025"][13][1]=55,
  d=>d.tables["2026"][47][4]=31337,d=>d.units="USD",d=>d.source="https://example.invalid",
  d=>d.release="2025-12-08",d=>d.edition="wrong",d=>d.scope="test",d=>d.columns.reverse(),
  d=>d.periods[1]="January",d=>d.exhibits["2025"]="4",d=>d.time="00:00 UTC",d=>d.tables["2026"][0][5]=1
]) {
  const copy=JSON.parse(JSON.stringify(edition));
  change(copy);
  assert.throws(()=>read(copy,"2026-12-20","2026","oct"));
}
console.log("Census Exhibit 4/4a directional goods, reported balance, dated edition and missingness checks passed.");
