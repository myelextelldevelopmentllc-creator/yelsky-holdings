const assert = require("node:assert/strict");
const fs = require("node:fs"), vm = require("node:vm"), test = require("node:test");
const build = vm.runInNewContext(fs.readFileSync("research/graphite.js","utf8")+";atlasDirectory");
const data = JSON.parse(fs.readFileSync("research/atlas_data.json","utf8"));
const atlas = build(data.points);
const changi = atlas.matches("Singapore SIN").find(p=>p.kind==="airport");
const close = (actual,expected,tolerance=1e-7) => assert.ok(Math.abs(actual-expected)<tolerance,
  "expected "+expected+", got "+actual);

test("undated Natural Earth v5.1.2 references only, searchable names and stable duplicate IDs",()=>{
  for (const [kind,n] of [["airport",893],["port",1081]]) {
    assert.equal(atlas.records.filter(r=>r.kind===kind).length,n);
    assert.ok(data.sources[kind].url.endsWith("/v5.1.2/geojson/ne_10m_"+kind+"s.geojson"));
  }
  assert.equal(atlas.records.length,1974);
  assert.equal(atlas.matches("SAO PAULO gru")[0].name,"São Paulo-Guarulhos Int'l / GRU");
  assert.equal(atlas.matches("lhr")[0].name,"London Heathrow / LHR");
  assert.equal(new Set(atlas.matches("portland").map(p=>p.id)).size,4);
  assert.equal(build([["airport","Dated",2,3,"2026-01-01"],["terrain","Hill",0,0],
    ["aircraft","Flight",0,0],["vessel","Ship",0,0]]).records.length,0);
});

test("real Singapore airport to port references and exact conversions",()=>{
  const ports = atlas.nearest(changi,{kind:"port"});
  assert.equal(ports.length,1081);
  assert.equal(ports[0].point.name,"Singapore");
  assert.equal(ports[1].point.name,"Malacca");
  close(ports[0].distance,30.215,0.001);
  const km = ports[0].distance;
  close(atlas.nearest(ports[0].point,{kind:"airport",unit:"nmi"})[0].distance,km/1.852);
  close(atlas.nearest(changi,{unit:"mi",radius:km})[0].distance,km/1.609344);
  assert.equal(atlas.nearest(changi,{radius:km-0.0001}).length,0);
  assert.equal(atlas.nearest(changi,{kind:"airport"}).length,892);
  assert.equal(atlas.nearest(changi,{query:"unlisted test point"}).length,0);
  assert.equal(atlas.nearest(changi,{query:"london heathrow"})[0].point.name,"London Heathrow / LHR");
});

test("coincident points, stable tie order, poles, dateline and antipodes",()=>{
  const records = build([["port","East",179,0],["port","West",-179,0],
    ["airport","North",77,90],["airport","Other north",10,90],["port","Zero",0,0]]);
  const degree = 6371.0088*Math.PI/180;
  const from = lon=>records.nearest({lat:0,lon},{kind:"port"});
  close(from(179)[1].distance,2*degree);
  close(from(-180)[0].distance,degree);
  close(from(180)[2].distance,180*degree);
  assert.equal(from(180)[0].point.name,"East");
  assert.equal(from(180)[1].point.name,"West");
  assert.equal(records.nearest({lon:90,lat:90},{radius:0}).length,2);
  assert.equal(records.nearest(records.records[2],{radius:0}).length,1);
  assert.equal(records.nearest({lon:0,lat:0},{radius:0})[0].distance,0);
});

test("bounds, typed inputs and unsupported filters",()=>{
  for (const value of ["0",false,null,undefined,NaN,Infinity,181,-181])
    assert.throws(()=>atlas.nearest({lat:0,lon:value}));
  for(const lat of [91,-91,"",null,NaN]) assert.throws(()=>atlas.nearest({lon:0,lat}));
  for(const filter of [{unit:"hours"},{kind:"aircraft"},{radius:-1},{radius:Infinity},{radius:"0"}])
    assert.throws(()=>atlas.nearest(changi,filter));
  assert.throws(()=>build([["port","No location",NaN,0]]));
});
