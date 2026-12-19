const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/connected.js","utf8");
const run=vm.runInNewContext(src+";"+ "macroEvidence");
const p={permitted:true,product:"Fixture",edition:"v1",method:"Test",unit:"index"};
const a={id:"A",region:"R",release:"2025-02-02",vintage:"2025-02-03",citation:"Fixture"};
const batch=(source,rows,props={},day="2025-05-01")=>run({...p,source,rows,...props},day);
const r={...a,date:"2025-01-01",resolutionM:100,coveragePct:90,uncertainty:0.02,quality:"Accepted",
  season:"Winter",mask:"Land",basis:"Measured",value:0.5};
const view=(kind,variable,unit,opts={})=>batch("Surface observations",[{...r,kind,variable,...opts}],{unit}).rows[0];
assert.equal(view("Weather","Temperature","°C",{value:-2})[5],"-2");
assert.equal(view("Soil","Surface","m³/m³",{frozen:true})[5],"—");
assert.equal(view("Soil","Root zone","m³/m³",{frozen:false})[5],"0.5");
assert.equal(view("Vegetation","EVI","index",{normal:0.2,baseline:"Earlier"})[10],"0.3");
assert.equal(view("Vegetation","NDVI","index",{normal:0.2,baseline:"Prior",quality:"Flagged"})[10],"—");
assert.equal(view("Pollution","NO2","mol/m²",{basis:"Column"})[5],"0.5");
assert.throws(()=>view("Pollution","NO2","mol/m²"),/native/);
assert.throws(()=>batch("Surface observations",[{...r,kind:"Pollution",basis:"Column",variable:"O3"}],
  {product:"TEMPO",unit:"mol/m²"}),/domain/);
assert.equal(view("Atmosphere","CO2","ppm",{basis:"Concentration"})[4],"Concentration");
assert.equal(view("Coastal","Chlorophyll","mg/m³")[5],"0.5");
assert.equal(view("Productivity","NPP","g C/m²/day",{basis:"Modeled"})[5],"0.5");
assert.equal(view("Lake","Temperature","°C")[5],"0.5");
assert.equal(view("Snow","Ice day","day of season",{value:10})[5],"10");
assert.equal(view("Cryosphere","Glacier area","km²")[5],"0.5");
const e={...a,at:"2025-01-15T10:00Z",kind:"Thermal",sensor:"Test",state:"Observed",signal:6,confidence:75,
  coveragePct:80,resolutionM:500};
assert.equal(batch("Regional events",[e],{threshold:5}).rows[0][8],"At or above threshold");
assert.throws(()=>batch("Regional events",[{...e,state:"Forecast"}],{threshold:5}),/sensor/);
for(const kind of ["Drought","Flood","Water stress","Change"])
  assert.equal(batch("Regional events",[{...e,kind,at:"2025-04-01T10:00Z",state:"Forecast"}],{threshold:5}).rows[0][3],"Forecast");
console.log("Ten observation classes, masking, native units, thermal flags and dated hazard states passed.");
