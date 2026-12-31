import {test} from "node:test";
import assert from "node:assert/strict";
import service from "../cloudflare/quotes.mjs";

const site="https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev";
const receipt="2026-12-25T19:00:46+00:00";
const day="2026-12-22", month="2026-11";
const read=(series,checked=receipt)=>service.fetch(new Request("https://test.invalid/series",
  {headers:{Origin:site}}),{SOURCE_REPORT:JSON.stringify({checked,sources:{EIA:"private"},series})});

test("timestamps require real UTC civil time and object-shaped data",async()=>{
  for(const invalid of ["2026-02-29T00:00:00Z","2026-02-28T24:00:00Z","2026-02-28",
    "2026-02-28T00:00:00+01:00","2026-02-28T04:01:60Z",null,0,new Date(Date.now()+86400000).toISOString()]) {
    const res=await read({},invalid);
    assert.equal(res.status,503,String(invalid));
    assert.equal(await res.text(),"");
  }
  for(const obj of [[],1,"secret",null]) assert.equal((await read(obj)).status,503);
});
test("malformed rows invalidate just their metric without exposing diagnostics",async()=>{
  const valid={t3m:[[day,4.45]],PPI:[[month,10]],m2:[[month,23043.9]]};
  const checks={
    t2y:[[day,4.855]],t10y:[[day,5.026]],t30y:[[day,200]],fedFunds:[["2026-12-26",0]],
    brent:[[day,1.001]],wti:[["2026-02-29",0]],gas:[[day,0],[day,1]],
    CPI:[["2026-12",200]],power:[["2026-12",18.64]],unemployment:[[month,101]],
    gdp:[["2026Q4",-2]],cme:[["2026-12-25",0]],units:[["2024",1.1]],
    population:[["2023",10]],cityPower:[[month,0]],payroll:[[month,-1]],
    hires:[[month,2,3]],income:[["2024",11],["2024",12]],extra:[[day,19]]
  };
  const res=await read({...valid,...checks});
  assert.equal(res.status,200);
  assert.deepEqual(await res.json(),{checked:"2026-12-25T19:00:46.000Z",series:valid});
  assert.match(res.headers.get("Cache-Control"),/no-store/);
});
test("realistic negative daily prices, rate moves and GDP are not floored or capped to daily changes",async()=>{
  const good={wti:[["2020-04-20",-36.98]],t10y:[["2026-12-18",-100],[day,100]],
    fedFunds:[[day,0]],power:[["2026-10",18.64]],cityPower:[[month,0.194]],
    gdp:[["2026Q2",-2.3],["2026Q3",1.4]],cme:[["2026-12-24",0]],openingsRate:[[month,0]],
    population:[["2024",1]],CPI:[[month,130.75]]};
  const out=await (await read(good)).json();
  assert.deepEqual(out.series,good);
});
test("release boundaries for ACS, DONKI, expired residential power and closed macro periods",async()=>{
  const acs={rent:[["2024",1200]]};
  assert.deepEqual((await (await read(acs,"2026-01-28T23:59:59Z")).json()).series,{});
  assert.deepEqual((await (await read(acs,"2026-01-29T00:00:00Z")).json()).series,acs);
  for(const partial of [{power:[["2025-11",12]]},{power:[["2026-01",1000]]},
     {cme:[["2026-12-24",-1]]},{cme:[["2026-12-24",0.3]]},{m2:[[month,1],[month,2]]},{gdp:[["2026-07",3]]},
     {payroll:[["2026-10",5],["2026-09",1]]},{otherSeparations:[[month,"0"]]},
     {t2y:[]},{PPI:[[month,1],[month,null]]}]) {
    assert.deepEqual((await (await read(partial)).json()).series,{},JSON.stringify(partial));
  }
});

test("DONKI freshness uses the report receipt day, not the Worker clock",async()=>{
  const unchanged={wti:[["2024-02-28",79]]};
  for(const day of ["2023-12-30","2024-02-28","2024-02-29","2024-03-01"]){
    const series={...unchanged,cme:[[day,0]]};
    const res=await read(series,"2024-03-01T00:00:00Z");
    assert.equal(res.status,200);
    assert.deepEqual((await res.json()).series,day==="2024-02-29"?series:unchanged);
  }
});
