// Public navigation needs no provider, session or device lookup.
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),test=require("node:test");
const read=f=>fs.readFileSync("research/"+f,"utf8");
const {lookup,catalog,fx,points,directory}=vm.runInNewContext(
  ["indicators.js","graphite.js","terminal_shell.js"].map(read).join("\n")+
  "\n;({lookup:publishedDirectory,catalog:publicSeriesCatalog,fx:officialFxBook,points:atlasDirectory,directory:directoryLookup})");
const atlas=JSON.parse(read("atlas_data.json"));
const references=points(atlas.points);
const fixtures=JSON.parse(read("fx_reference_editions.json"));
const context={catalog:()=>catalog,rates:()=>fx(fixtures,"2026-12-25"),
  economies:()=>atlas.areas,points:q=>references.matches(q)};
test("explicit prefixes leave existing terminal actions and issuer lookups intact",()=>{
  const denied=new Proxy({},{get(){throw Error("unexpected data access");}});
  for(const q of ["FX","AIRPORT","Port","PORT US EQUITY","WDI GP","port DES","MACRO WDI","eurusd",
    "?", "@saved", "CIK 320193","FX@NYSE","FX@NYSE FA","WDI <GO> equity"])
    assert.equal(lookup(q,denied),null,q);
  const stock={ticker:"PORT",exchange:"NYSE",name:"PORT",cik:123};
  assert.equal(directory([stock],"PORT US EQUITY").rows[0],stock);
  assert.throws(()=>lookup("PORT a",context,-1),/offset/);
});
test("WDI geography follows only the published selection and a strict ISO3 code",()=>{
  const geo=lookup("wdi JPN",context);
  assert.equal(geo.count,1);
  assert.equal(geo.rows[0].code,"JPN");
  const known={economies:()=>[["USA","United States (USA)"],["GBR","United Kingdom (GBR)"],["-99","Fault"]]};
  assert.equal(lookup("WDI united",known).count,2);
  assert.equal(lookup("WDI fault",known).count,0);
  assert.equal(lookup("WDI USA",known).rows[0].label,"USA · United States · World Bank profile");
  assert.equal(lookup("wdi jpn",known).count,0);
  const privateResult=lookup("WDI Chile",{economies:()=>null});
  assert.equal(privateResult.count,0);
  assert.match(privateResult.empty,/private comparison/);
});
test("location queries retain every match and never join an airport to a port",()=>{
  for(const kind of ["port","airport"]) {
    const expected=references.records.filter(r=>r.kind===kind&&r.search.includes("a"));
    const seen=new Set();
    for(let i=0;i<expected.length;i+=40) {
      const batch=lookup(kind+" a",context,i);
      assert.equal(batch.count,expected.length);
      assert.equal(batch.rows.length,Math.min(40,expected.length-i));
      for(const r of batch.rows) {assert.equal(r.kind,kind);seen.add(r.id);}
    }
    assert.deepEqual(seen,new Set(expected.map(r=>r.id)));
  }
  assert.match(lookup("Airport jfk",context).rows[0].label,/John F Kennedy/);
  assert.equal(lookup("PORT JFK",context).count,0);
  assert.match(lookup("port Rotterdam",context).rows[0].label,/51\.9272°/);
});
test("FX direction and selected cutoff govern the original published fixing",()=>{
  const pairs=lookup("fx EUR/USD",context);
  assert.equal(pairs.count,2);
  assert.equal(pairs.rows[0].id,"ECB-2026-12-18");
  for(const q of ["FX usdeur","fx usd eur","FX USD / EUR"]) {
    const result=lookup(q,context);
    assert.equal(result.count,2);
    assert.equal(result.rows[0].base,"USD");
    assert.equal(result.rows[0].quote,"EUR");
  }
  for(const q of ["FX EUR//USD","FX USD/USD","FX XXX/XYZ","FX USD to EUR"])
    assert.equal(lookup(q,context).count,0);
  const prev=lookup("fx eur/usd",{rates:()=>fx(fixtures,"2026-12-17")});
  assert.ok(!prev.rows.some(r=>r.id==="ECB-2026-12-18"));
  assert.equal(lookup("fx eur/usd",{rates:()=>[]}).count,0);
});
test("series names, exact fields and agency codes resolve without requesting data",()=>{
  assert.equal(lookup("series DGS10",context).rows[0].key,"t10y");
  assert.equal(lookup("series CUUR0000SA0",context).rows[0].key,"CPI");
  assert.equal(lookup("series Treasury",context).count,4);
  assert.equal(lookup("series Missing001",context).count,0);
  for(const key of Object.keys(catalog)) assert.equal(lookup("series "+key,context).rows[0].key,key);
});
