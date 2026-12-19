const vm=require("node:vm"),fs=require("node:fs"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/global_economy.js","utf8");
const scan=vm.runInNewContext(src.slice(src.indexOf("function globalRelease("))+";globalRelease");
const countries=new Set(["USA","CAN","MEX"]);
const packet={source:"Fixture",basis:"Synthetic",unit:"USD",edition:"Test"};
const base={published:"2025-02-01",known:"2025-02-02",citation:"Test"};
const s={...base,reporter:"USA",partner:"CAN",code:"S1",flow:"Exports",year:"2024",value:40};
const run=(p,date="2025-03-01")=>scan({...packet,...p},date,countries);
const services={mode:"Services",classes:["S1"],rows:[s,{...s,year:"2023",value:25},{...s,known:"2025-03-01",value:0}]};
assert.equal(run(services).rows[0][7],-25);
assert.equal(run(services,"2025-02-28").rows[0][7],15);
assert.equal(run(services,"2025-02-01").rows.length,0);
for(const change of [{code:"S2"},{year:"2025"},{partner:"Unknown"}])
  assert.throws(()=>run({...services,rows:[{...s,...change}]}));
const f={...base,reporter:"USA",article:"1",measure:"Test",updated:"2024-01-01",implementation:null,singleWindow:"Reported",enquiry:null};
assert.equal(run({mode:"Facilitation",rows:[f,{...f,updated:"2025-01-01"}]}).rows[1][7],366);
const matrix={mode:"Export complexity",reporters:["CAN","MEX"],products:["A","B"],period:"2024",
  rows:[80,20,20,80].map((exports,i)=>({...base,reporter:i<2?"CAN":"MEX",product:i%2?"B":"A",exports,edition:"Test",year:"2024"}))};
assert.equal(run(matrix).rows[0][3],1.6);
assert.equal(run(matrix).rows[0][4],1);
assert.equal(run(matrix).rows[0][5],1);
assert.equal(run(matrix).rows[0][6],1);
assert.equal(run({...matrix,rows:matrix.rows.slice(1)}).rows[0][3],null);
assert.equal(run({...matrix,rows:matrix.rows.map(r=>({...r,exports:0}))}).rows[0][3],null);
assert.throws(()=>run({...matrix,rows:[...matrix.rows,matrix.rows[0]]}));
const climate={mode:"Climate",location:"Test",kind:"Station",variable:"Mean temperature",level:"2m",unit:"C",
  reference:"1991–2020",history:"No move reported",start:"2024-12-01",end:"2024-12-03",
  rows:[{...base,date:"2024-12-01",value:-4,normal:-5,quality:"Accepted",revision:"A"},
        {...base,date:"2024-12-02",value:42,normal:-5,quality:"Flagged",revision:"A"}]};
assert.equal(run(climate).rows[0][4],1);
assert.equal(run(climate).rows[1][2],null);
assert.match(run(climate).note,/1\/3 accepted/);
const power={...base,product:"Real time",version:"1",at:"2025-01-02T00:00Z",price:-5,energy:-3,congestion:-3,loss:1};
const packet2={mode:"Electricity",market:"Test",location:"Z1",unit:"USD/MWh",start:power.at,end:"2025-01-02T02:00Z",minutes:60,
  rows:[power,{...power,product:"Day ahead",price:5},{...power,at:"2025-01-02T01:00Z",price:5,loss:null},
    {...power,version:"2",known:"2025-03-01",price:-7}]};
const r=run(packet2,"2025-02-28");
assert.equal(r.rows[0][7],0);
assert.equal(r.rows[0][8],-10);
assert.equal(r.rows[2][7],null);
assert.equal(r.rows[2][8],null);
assert.match(r.note,/negative 1\/2 · sample SD 7.071/);
assert.match(r.note,/negative 0\/1 · sample SD —/);
assert.equal(run(packet2).rows[0][8],-12);
assert.throws(()=>run({...packet2,rows:[{...power,at:"2025-01-02T00:30Z"}]}));
assert.throws(()=>run({...packet2,unit:"USD/kWh"}));
console.log("EBOPS lags, report gaps, RCA, matched matrices, flagged climate days, price components, revisions and exact intervals passed");
for(const mismatch of [{market:"Elsewhere"},{unit:"EUR/MWh"},{minutes:15},{location:"Z2"}])
  assert.throws(()=>run({...packet2,rows:[{...power,...mismatch}]}),/Mixed/);
assert.throws(()=>run({...climate,rows:[{...climate.rows[0],kind:"Grid"}]}),/Mixed/);
console.log("Conflicting market, unit, resolution, location and climate type blocked");
\nconst noaaStation={mode:"Climate",source:"NOAA NCEI Daily Summaries",basis:"Daily Summaries API",unit:"°F",kind:"Station",station:"USW00094728",stationName:"New York City Central Park, NY",location:"USW00094728 · New York City Central Park, NY",variable:"TAVG",level:"daily mean",reference:"No normal supplied",history:"NCEI station record",start:"2024-01-01",end:"2024-01-03",availabilityCutoff:"2025-02-01",dataUrl:"https://www.ncei.noaa.gov/access/services/data/v1?dataset=daily-summaries",rows:[{date:"2024-01-01",value:35,normal:null,quality:"Accepted",revision:"NCEI daily-summaries",published:"2024-01-01",known:"2025-02-01",citation:"https://www.ncei.noaa.gov/access/services/data/v1"}]};
assert.match(run(noaaStation,"2025-02-01").note,/NOAA NCEI station USW00094728/);
assert.throws(()=>run({...noaaStation,availabilityCutoff:"2025-03-01"},"2025-02-28"),/availability cutoff/);
