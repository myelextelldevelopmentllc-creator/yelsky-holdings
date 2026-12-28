const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), vm = require("node:vm");
const env = vm.createContext({URL, TextEncoder, structuredClone, crypto: require("node:crypto").webcrypto});
for (const name of ["indicators","economic_accounts","release_analysis","market_views"])
  vm.runInContext(fs.readFileSync("research/"+name+".js","utf8"),env);

test("legacy chart drops impossible calendar dates, conflicting cells and invalid cutoffs",()=>{
  const points = (observations, date="2024-03-01") =>
    Array.from(env.normalizedMacroPoints({observations},"index","3m",date),p=>p.value);
  const good={date:"2024-02-29",value:0};
  assert.deepEqual(points([good,{date:"2024-02-30",value:4}]),[0]);
  assert.deepEqual(points([good,{...good,value:9}]),[null]);
  assert.deepEqual(points([good],"2024-03-41"),[]);
  assert.deepEqual(points([good],"2024-02-29T25:00:00Z"),[]);
  assert.deepEqual(points([good],"2024-03-01T00:30:00+01:00"),[0]);
});

const replay = vm.runInContext("macroReplay",env);
const read = (rows,codes=["USA","CAN","XKX"]) => replay.read(rows,new Set(codes));
const select = (book,through="2025-03-31",published=through,known=published) =>
  replay.select(book,{through,published,known});
const fiscal = {code:"CAN",series:"GC.BAL.CASH.GD.ZS",period:"2023",value:-2.4,
  unit:"% GDP",adjustment:"Annual",published:"2024-04-30",known:"2024-05-01",
  citation:"https://data.worldbank.org/indicator/GC.BAL.CASH.GD.ZS"};
const revised = {...fiscal,published:"2024-06-10",known:"2024-07-02",value:0};

test("valid period, publication and local knowledge have independent inclusive day boundaries",()=>{
  const book=read([revised,fiscal]);
  assert.equal(select(book,"2023-12-30","2025-01-01","2025-01-01").length,0);
  assert.equal(select(book,"2023-12-31","2024-04-29","2024-07-02").length,0);
  assert.equal(select(book,"2023-12-31","2024-04-30","2024-04-30").length,0);
  for(const [p,k] of [["2024-04-30","2024-05-01"],["2024-06-09","2024-07-02"],["2024-06-10","2024-07-01"]]){
    const [r]=select(book,"2023-12-31",p,k);
    assert.equal(r.value,-2.4);
    assert.equal(r.lag,121);
    assert.equal(r.history.length,1);
    assert.equal(r.revision,null);
  }
  const [r]=select(book,"2023-12-31","2024-06-10","2024-07-02");
  assert.equal(r.value,0);
  assert.equal(r.revision,2.4);
  assert.deepEqual(Array.from(r.history,f=>f.value),[-2.4,0]);
  assert.throws(()=>select(book,"2025-02-29"));
});
test("later suppressions remain missing, mixed countries stay distinct and stale age uses period end",()=>{
  const book=read([fiscal,{...fiscal,code:"XKX",value:0},{...revised,value:null}]);
  const rows=select(book,"2026-03-20");
  assert.equal(rows.length,2);
  const can=rows.find(r=>r.code==="CAN"), xkx=rows.find(r=>r.code==="XKX");
  assert.equal(can.value,null);
  assert.equal(can.revision,null);
  assert.equal(xkx.value,0);
  assert.ok(xkx.stale);
  assert.equal(xkx.age,810);
});
test("reject unbound countries, unsupported measures, ambiguous editions and inconsistent metadata",()=>{
  for (const patch of [{code:"WLD"},{code:"CAN "},{code:"USA",series:"constructor"},
    {series:"GC.DOD.TOTL.GD.ZS"},{value:NaN},{value:"1"},{value:true},{adjustment:"SA"},
    {unit:"USD"},{period:"2024"},{known:"2024-02-15"},{published:"2024-02-30"},
    {citation:"https://data.worldbank.org.example/indicator/GC.BAL.CASH.GD.ZS"},
    {citation:"https://data.worldbank.org/indicator/GC.DOD.TOTL.GD.ZS"},{proxy:true}])
    assert.throws(()=>read([{...fiscal,...patch}]),JSON.stringify(patch));
  assert.throws(()=>read([fiscal,{...fiscal,value:0,known:"2024-04-30"}]));
  assert.throws(()=>read(Array(10001).fill(fiscal)));
  assert.throws(()=>read([]));
});
const cpi = {code:"USA",series:"CUUR0000SA0",unit:"1982-84=100",adjustment:"NSA",
  period:"2023-02",value:300,published:"2023-03-14",known:"2023-03-15",
  citation:"https://www.bls.gov/news.release/archives/cpi_03142023.htm"};
test("unadjusted inflation requires the exact twelve-month base in the same release set",()=>{
  const current={...cpi,period:"2024-02",value:315,published:"2024-03-12",known:"2024-03-13",
    citation:"https://www.bls.gov/news.release/archives/cpi_03122024.htm"};
  const [latest]=select(read([cpi,current]));
  assert.equal(latest.yoy,5);
  assert.equal(latest.lag,12);
  assert.equal(latest.stale,true);
  assert.equal(select(read([{...cpi,period:"2023-01"},current]))[0].yoy,null);
  for(const patch of [{value:0},{value:-5},{code:"CAN"},{period:"2024-03"},{period:"2024-13"},{unit:"%"}])
    assert.throws(()=>read([{...current,...patch}]));
});
const yieldRow = {code:"USA",period:"2025-03-28",unit:"%",adjustment:"NSA",series:"DGS2",value:-0.1,
  published:"2025-03-28",known:"2025-03-29",citation:"https://www.federalreserve.gov/releases/h15/"};
test("10Y minus 2Y uses equal observation days, exact basis points, no overnight proxy",()=>{
  const ten={...yieldRow,series:"DGS10",value:0.03};
  const slope = rows=> select(read(rows)).find(r=>r.series==="DGS10").slope;
  assert.equal(slope([ten,yieldRow]),13);
  assert.equal(slope([ten,{...yieldRow,period:"2025-03-27"}]),null);
  assert.equal(slope([ten,{...yieldRow,series:"DFF",published:"2025-03-29"}]),null);
  assert.equal(slope([ten,{...yieldRow,value:null}]),null);
  assert.throws(()=>read([{...ten,value:5.001}]));
  assert.throws(()=>read([{...ten,citation:"https://fred.stlouisfed.org/series/DGS10"}]));
});

const report = {
  as_of:"2026-12-25",
  fx_reference:JSON.parse(fs.readFileSync("research/fx_reference_editions.json")),
  state_releases:JSON.parse(fs.readFileSync("research/state_releases.json"))
};
test("publisher archive replays US national BEA annual revision and BLS hiring flow without a knowledge claim",async()=>{
  assert.equal(typeof replay.archive,"function");
  const {rows,issues}=await replay.archive(report);
  assert.equal(issues.length,0);
  const gdp = day=>select(rows,"2026-03-31",day).find(r=>r.series==="bea:nipa:real_gdp:qoq_saar");
  assert.equal(gdp("2026-06-24").period,"2025-Q4");
  assert.equal(gdp("2026-06-25").value,2.1);
  assert.equal(gdp("2026-09-30").value,2.5);
  assert.equal(gdp("2026-09-30").revision,0.4);
  assert.equal(gdp("2026-09-30").known,null);
  assert.match(gdp("2026-09-30").citation,/gdp2q26-3rd.pdf#page=8$/);
  const hires=day=>select(rows,"2026-01-31",day).find(r=>r.series==="JTS000000000000000HIL");
  assert.equal(hires("2026-03-12"),undefined);
  assert.equal(hires("2026-03-13").value,5294);
  assert.equal(hires("2026-03-31").revision,53);
  assert.equal(hires("2026-03-31").unit,"thousand hires");
  assert.equal(hires("2026-03-31").adjustment,"SA");
  assert.equal(select(rows,"2025-12-31","2026-01-12").filter(r=>r.series===cpi.series).length,0);
  assert.equal(select(rows,"2025-12-31","2026-01-13").find(r=>r.series===cpi.series).value,324.054);
});
test("preserve H.10 publication lag, printed direction, ND and distinct ECB fixing",async()=>{
  const {rows}=await replay.archive(report);
  const fx=day=>select(rows,"2026-12-18",day).filter(r=>r.period==="2026-12-18" && r.unit==="USD per EUR");
  assert.equal(fx("2026-12-18").length,1);
  assert.equal(fx("2026-12-18")[0].value,1.0704);
  const h10=fx("2026-12-21").find(r=>r.series==="H10:USD_per_EUR");
  assert.equal(h10.lag,3);
  assert.equal(h10.printed,"1.0693");
  assert.equal(rows.find(r=>r.series==="H10:USD_per_EUR" && r.period==="2026-11-26").value,null);
  assert.equal(rows.filter(r=>r.series.startsWith("H10:")).length,1610);
});
test("policy announcement day can precede the effective day and never stands in for the effective funds rate",async()=>{
  const {rows}=await replay.archive(report);
  const decisions=select(rows,"2025-12-31").filter(r=>r.frequency==="decision");
  assert.equal(decisions.length,24);
  const fed=decisions.find(r=>r.code==="USA");
  assert.equal(fed.published,"2025-12-10");
  assert.equal(fed.effective,"2025-12-11");
  assert.equal(fed.printed,"3.50–3.75");
  assert.notEqual(fed.series,"DFF");
});
test("bad FX or BEA receipts cannot supply rows or hide independent BLS releases",async()=>{
  const bad=structuredClone(report);
  bad.fx_reference[0].rates[0][1]="0.0001";
  bad.state_releases.at(-1).rows[0][1]=123;
  const {rows,issues}=await replay.archive(bad);
  assert.equal(issues.length,2);
  assert.equal(rows.some(r=>r.series.startsWith("H10:") || r.period==="2026-Q3"),false);
  assert.ok(rows.some(r=>r.series==="JTS000000000000000HIL"));
});

test("the service receipt only supports a dated snapshot, never a publication or a backdated curve",()=>{
  assert.equal(typeof replay.snapshot,"function");
  const day="2025-04-02", stamp=day+"T02:00:00Z";
  const entries=[["t2y","2025-04-01",3.32],["t10y","2025-04-01",3.11],["CPI","2025-01",316],
    ["payroll","2025-02",150200],["gdp","2024Q4",2.3],["fedFunds","2025-04-01",3.45]]
    .map(([id,d,v])=>env.publicSeriesEntry(id,[d,v],stamp));
  assert.equal(replay.snapshot(entries,"2025-04-01").length,0);
  const rows=replay.snapshot(entries,day);
  assert.equal(rows.length,6);
  assert.ok(rows.every(r=>!r.published && !r.known && r.checked===stamp));
  const ten=rows.find(r=>r.series==="DGS10");
  assert.equal(ten.slope,-21);
  assert.equal(ten.stale,false);
  assert.equal(rows.find(r=>r.series==="bea:nipa:real_gdp:qoq_saar").period,"2024-Q4");
  assert.equal(rows.find(r=>r.series==="CUUR0000SA0").adjustment,"NSA");
  assert.ok(replay.snapshot(entries,"2025-07-02").every(r=>r.stale));
  for (const patch of [{checked:"2025-04-01T20:00:00Z"},{observation:"2025-03-31"}]) {
    const mixed=[{...entries[0],...patch},entries[1]];
    assert.equal(replay.snapshot(mixed,day).find(r=>r.series==="DGS10").slope,null);
  }
});
test("the report boundary applies before replay even if the query is later",async()=>{
  const early={as_of:"2026-01-01",fx_reference:[],state_releases:[]};
  const {rows,issues}=await replay.archive(early);
  assert.equal(issues.length,0);
  assert.equal(rows.length,24);
  assert.equal(rows.some(r=>r.published>"2026-01-01"),false);
});
test("reject future dated H.15 and BEA citations even when supplied clocks are earlier",()=>{
  assert.throws(()=>read([{...yieldRow,citation:yieldRow.citation+"20260401/"}]));
  const gdp = {...yieldRow,period:"2024-Q4",series:"bea:nipa:real_gdp:qoq_saar",adjustment:"SAAR",
    citation:"https://www.bea.gov/sites/default/files/2025-03/gdp4q24-3rd.pdf#page=4"};
  assert.equal(read([gdp])[0].end,"2024-12-31");
  assert.throws(()=>read([{...gdp,citation:gdp.citation.replace("2025-03","2026-12")}]));
  assert.throws(()=>read([{...gdp,citation:"https://www.bea.gov/news/2026/gross-domestic-product-2026"}]));
});
test("private release parsing does not round underflow, extra decimals or duplicate fields into a report",()=>{
  assert.equal(typeof replay.parse,"function");
  const source=JSON.stringify([{...yieldRow,value:2.2}]);
  const parse=s=>replay.parse(source.replace('"value":2.2',s),new Set());
  assert.equal(parse('"value":2.20')[0].value,2.2);
  for(const token of ['"value":1e-1000','"value":2.20000000000000000001','"value":null,"value":0',
    '"value":null,"v\\u0061lue":0']) assert.throws(()=>parse(token));
  assert.throws(()=>read([{...fiscal,value:1.01000000001}]));
});
test("policy report excludes a same-day decision with an unknown hour, then includes it in later reports",async()=>{
  const decisions=async day=>(await replay.archive({as_of:day,fx_reference:[],state_releases:[]})).rows
    .filter(r=>r.published==="2025-12-10");
  assert.equal((await decisions("2025-12-10")).length,0);
  assert.equal((await decisions("2025-12-11")).length,1);
});
test("a DFF overnight effective rate cannot be known on the fixing day",()=>{
  assert.throws(()=>read([{...yieldRow,series:"DFF"}]));
});
