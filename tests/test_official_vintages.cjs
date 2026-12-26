const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),test=require("node:test");
const indicators=fs.readFileSync("research/indicators.js","utf8");
const plots=fs.readFileSync("research/graphite_plots.js","utf8");
const gp=plots.slice(plots.indexOf("function gpTreasuryDates"),plots.indexOf("let refreshGraphitePlots"));
class Clock extends Date {static now(){return Date.parse("2026-12-26T00:00:00Z");}}
const {residentialIssue:issue,publicSeriesSnapshot:snapshot,publicSeriesEntry:entry,
  checkedDailySeries:daily,treasuryWindow:windowFor,treasuryMoves:moves,gpTreasuryDates:chart}=
  vm.runInNewContext(indicators+"\n"+gp+
    ";({residentialIssue,publicSeriesSnapshot,publicSeriesEntry,checkedDailySeries,treasuryWindow,treasuryMoves,gpTreasuryDates})",
    {Date:Clock});
const checked="2026-12-18T23:30:00Z",day="2026-12-22";
const read=(raw,today=day)=>snapshot(raw,checked,today,issue(today),"2026-11-17");
const a="2026-12-16",b="2026-12-17";
const pair=(first,last)=>[[a,first],[b,last]];

test("EIA Table 5.3 residential issues switch by release day and retain the prior comparison",()=>{
  for(const invalid of ["2026-11-23","2026-11-31","2026-99-10","2026-12-22T00:00:00Z",null])
    assert.equal(issue(invalid),null);
  assert.equal(read({},"2026-11-23").power.rows.length,0);
  const old=issue("2026-11-24");
  assert.equal(old,issue("2026-12-21"));
  assert.equal(old.points.at(-1)[0],"2026-09");
  assert.equal(old.points.at(-1)[1],18.17);
  assert.equal(old.next,"2026-12-23");
  const current=issue(day);
  assert.equal(current,issue("2027-01-25"));
  assert.equal(current.release,day);
  assert.equal(current.next,"2027-01-25");
  assert.equal(current.source,"https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=epmt_5_03");
  assert.deepEqual(Array.from(current.points,point=>Array.from(point)),[
    ["2026-05",18.44],["2026-06",18.35],["2026-07",18.31],
    ["2026-08",18.16],["2026-09",18.17],["2026-10",18.64]]);
  assert.equal(read({},"2026-12-21").power.rows,old.points);
  assert.equal(read({}).power.rows,current.points);
});

test("the EIA table stays outside the automated series and never replaces an equal or newer API period",()=>{
  const table=issue(day),cityPower=[["2026-10",.21]];
  for (const power of [null,[["2026-09",19]],[[day,18]], [["2026-10",0]], [["2026-12",19]]]) {
    const result=read({power,cityPower});
    assert.equal(result.series.power,undefined);
    assert.equal(result.series.cityPower,cityPower);
    assert.equal(result.power.reference,true);
    assert.equal(result.power.rows,table.points);
    const proof=entry("power",result.power.rows.at(-1),checked,table);
    assert.equal(proof.release,day);
    assert.equal(proof.checked,undefined);
    assert.equal(proof.unit,"cents per kWh");
    assert.match(proof.method,/Preliminary/);
  }
  for (const period of ["2026-10","2026-11"]) {
    const rows=[[period,19.03]],result=read({power:rows});
    assert.equal(result.power.reference,false);
    assert.equal(result.power.rows,rows);
    assert.equal(result.series.power,rows);
    const proof=entry("power",rows[0],checked);
    assert.equal(proof.checked,checked);
    assert.equal(proof.release,undefined);
  }
});

test("rates, chart, source inspector and Treasury moves reject precision or scale errors together",()=>{
  const base={t3m:pair(4.39,4.40),t2y:pair(4.71,4.81),t10y:pair(4.90,4.99),t30y:pair(5.30,5.38),
    fedFunds:pair(4.14,4.14)};
  for (const key of Object.keys(base)) for (const invalid of [4.996,-4.996,1e9,-1e9,NaN,Infinity,true,"4.99"]) {
    const raw={...base,[key]:pair(4.14,invalid)},before=JSON.stringify(raw);
    const result=read(raw);
    assert.equal(result.series[key],undefined);
    assert.ok(result.withheld[key]);
    assert.equal(Object.keys(result.withheld).length,1);
    assert.equal(entry(key,[b,invalid],checked),null);
    assert.equal(windowFor(raw,checked).points[Object.keys(base).indexOf(key)].values.size,0);
    assert.equal(chart({series:raw,checked}).dates.size,key==="fedFunds"?2:0);
    assert.equal(JSON.stringify(raw),before);
  }
  assert.equal(Object.keys(daily({sofr:pair(4.996,1e9)},checked)).length,0);
  const good=read(base);
  assert.equal(Object.keys(good.withheld).length,0);
  assert.equal(chart({series:base,checked}).dates.get(b)[2].value,4.99);
  const changes=moves(windowFor(good.series,checked),a,b);
  assert.equal(changes.slopes[0].first,19);
  assert.equal(changes.slopes[0].last,18);
  assert.equal(changes.slopes[0].move,-1);
});

test("signed, zero and sharply changing observations survive without interpolation or rounding",()=>{
  const raw={t2y:pair(-.01,0),t10y:pair(0,-.02),fedFunds:pair(-.01,10.01),
    brent:pair(-1,200),wti:pair(-37.63,5.79),gas:pair(0,22.11)};
  const valid=read(raw);
  for (const key of Object.keys(raw)) assert.equal(valid.series[key],raw[key]);
  const changes=moves(windowFor(valid.series,checked),a,b);
  assert.equal(changes.slopes[0].move,-3);
  assert.equal(changes.yields[4].move,1002);
  for (const key of ["brent","wti","gas"]) {
    const result=read({...raw,[key]:pair(1,2.001)});
    assert.equal(result.series[key],undefined);
    assert.match(result.withheld[key],/fractions of a cent/);
    assert.equal(result.series.t2y,raw.t2y);
  }
});

test("daily records use real zoned receipt times and calendar days",()=>{
  const data={t3m:[["2026-02-27",1]]};
  for (const stamp of [null,"bad","2026-02-28","2026-02-29T12:00:00Z","2026-02-28T24:00:00Z"]) {
    assert.equal(daily(data,stamp).t3m,undefined);
    assert.equal(windowFor(data,stamp),null);
  }
  assert.equal(daily(data,"2026-02-26T22:00:00-05:00").t3m,data.t3m);
  assert.equal(daily(data,"2026-02-27T01:00:00+05:00").t3m,undefined);
});
