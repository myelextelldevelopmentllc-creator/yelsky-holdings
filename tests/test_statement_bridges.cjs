const {test} = require("node:test");
const assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm");
const api = vm.runInNewContext(fs.readFileSync("research/terminal.js","utf8")+
  ";({review:statementBridges, csv:statementBridgeCSV, records:statementBridgeCatalogue, fx:statementFxCatalogue})",
  {TextEncoder});
const before="2026-12-25", through="2026-12-24", recorded="2026-12-26";
const read = (kind="ellomay", day=through, options={}, end=before) => api.review(end,day,{kind,...options});
const copy = x => JSON.parse(JSON.stringify(x));

test("two filings, public day and catalogue clock bound each selected comparison", () => {
  for (const [kind,prior,eligible,next] of [
    ["3m","2025-02-04","2025-02-05","2025-02-06"],
    ["nokia","2025-03-12","2025-03-13","2025-03-14"],
    ["ellomay","2026-04-30","2026-05-01","2026-05-02"],
    ["currency","2026-04-30","2026-05-01","2026-05-02"]]) {
    assert.equal(read(kind,"2024-02-28"),null);
    assert.equal(read(kind,prior,{},eligible),null);
    assert.equal(read(kind,prior,{knownThrough:recorded}),null);
    assert.throws(() => read(kind,eligible,{},eligible));
    assert.equal(read(kind,eligible,{knownThrough:before}),null);
    const at=read(kind,eligible,{knownThrough:recorded},next);
    assert.equal(at.now.filed,eligible);
    assert.ok(at.old.filed<eligible);
    assert.equal(at.kind,kind);
    if (kind==="3m") assert.doesNotMatch(JSON.stringify(at),/0924613|0946394|1\.174|20-F|IFRS|EUR/);
    else if (kind==="nokia") assert.doesNotMatch(JSON.stringify(at),/050533|037643|1\.174|015034|0066740/);
    else assert.equal(at.now.accepted,"2026-04-30T19:32:38-04:00");
    for (const d of ["","0000-02-01","2025-02-29","2026-05-01T11:11",null,[],0,true]) {
      assert.throws(() => read(kind,d));
      if (d!==null) assert.throws(() => read(kind,through,{knownThrough:d}));
      assert.throws(() => read(kind,through,{},d));
    }
  }
  for (const kind of [null,1,["currency"],"","other","constructor"]) assert.throws(() => read(kind));
});

test("Ellomay Note 18A retains both editions and keeps the signed comparative residual", () => {
  const s=read();
  assert.equal(s.now.scale,1000);
  assert.equal(s.old.subsidies,null);
  assert.deepEqual(copy(s.rows.map(r => [r.year,r.key,r.earlier,r.recast,r.prior,r.current,r.change,r.growth])),[
    [2025,"solar",25373,-2520,22853,25028,2175,9.51735],
    [2025,"power",15094,-3520,11574,8863,-2711,-23.42319],
    [2025,"subsidies",null,null,6040,8936,2896,47.94702],
    [2025,"total",40467,0,40467,42827,2360,5.831912],
    [2025,"residual",0,0,0,0,0,null],
    [2024,"solar",31813,-2012,29801,22853,-6948,-23.314654],
    [2024,"power",17021,607,17628,11574,-6054,-34.343091],
    [2024,"subsidies",null,null,1406,6040,4634,329.587482],
    [2024,"total",48834,0,48834,40467,-8367,-17.133554],
    [2024,"residual",0,-1,-1,0,1,null]
  ]);
  for (const year of [2024,2025]) {
    const [solar,power,subsidies,total,gap]=s.rows.filter(r=>r.year===year);
    for (const key of ["prior","current","change"])
      assert.equal(solar[key]+power[key]+subsidies[key]+gap[key],total[key]);
    assert.equal(solar.earlier+power.earlier,total.earlier);
  }
  assert.ok(s.rows[0].current<s.rows[0].earlier && s.rows[0].growth>0);
  assert.ok(s.now.statement.endsWith("/R24.htm") && s.old.statement.endsWith("/R24.htm"));
});

test("Nokia uses continuing operations for both years and a distinct old-scope reconciliation", () => {
  const s=read("nokia");
  assert.equal(s.now.scale,1000000);
  assert.deepEqual(copy(s.rows.map(r => [r.year,r.earlier,r.excluded,r.recast,r.prior,r.current,r.change,r.growth])),[
    [2024,22258,1120,-1120,21138,19220,-1918,-9.073706],
    [2023,24911,1150,-1150,23761,21138,-2623,-11.039098]
  ]);
  for (const row of s.rows) {
    assert.equal(row.earlier-row.excluded,row.prior);
    assert.notEqual(row.growth,Number((100*(row.current-row.earlier)/row.earlier).toFixed(6)));
  }
  assert.equal(s.now.policy,"https://www.sec.gov/Archives/edgar/data/924613/000092461325000008/R20.htm");
  assert.ok(s.now.reconciliation.endsWith("/R50.htm"));
  assert.equal(s.old.policy,undefined);
});

test("3M retains Solventum comparatives separately from continuing USD net sales", () => {
  const s=read("3m");
  assert.deepEqual([s.now.cik,s.now.form,s.now.standard,s.now.tag,s.now.currency,s.now.scale],
    ["0000066740","10-K","US GAAP","us-gaap:Revenues","USD",1000000]);
  assert.equal(s.old.accepted,"2024-02-07T09:25:16-05:00");
  assert.equal(s.now.accepted,"2025-02-05T09:57:15-05:00");
  assert.equal(s.now.reconciliation,"https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/R12.htm");
  assert.equal(s.old.reconciliation,undefined);
  assert.deepEqual(copy(s.old.total),[32681,34229,35355]);
  assert.deepEqual(copy(s.now.total),[24575,24610,26161]);
  assert.deepEqual(copy(s.now.discontinued),[1987,8071,8068]);
  assert.deepEqual(copy(s.rows.map(r=>[r.year,r.earlier,r.excluded,r.recast,r.prior,r.current,r.change,r.growth])),[
    [2024,32681,8071,-8071,24610,24575,-35,-0.142219],
    [2023,34229,8068,-8068,26161,24610,-1551,-5.928672]
  ]);
  for (const r of s.rows) {
    assert.equal(r.earlier-r.excluded,r.prior);
    assert.equal(r.current-r.prior,r.change);
    assert.equal(r.growth,Number(((r.current/r.prior-1)*100).toFixed(6)));
    assert.notEqual(r.growth,Number(((r.current/r.earlier-1)*100).toFixed(6)));
  }
  assert.equal(s.rows[0].prior,s.rows[1].current);
  const records=api.records(), pair=records.filter(r=>r.cik==="0000066740");
  for (const r of pair) for (const key of ["total","discontinued"]) {
    if (!r[key]) continue;
    for (const i of [0,1,2]) {
      r[key][i]++;
      assert.throws(()=>read("3m",through,{records}));
      r[key][i]--;
    }
  }
  // A balanced but false reclassification is still an altered filing.
  pair[1].total[1]+=100;
  pair[1].discontinued[1]-=100;
  assert.throws(()=>read("3m",through,{records}));
});

test("all 12 currency reconciliations retain the signed contribution of displayed precision", () => {
  const s=read("currency");
  assert.equal(s.rows.length,12);
  assert.equal(s.old.rate,"1.041");
  assert.equal(s.now.rate,"1.174");
  assert.deepEqual(copy(s.rows.slice(0,5).map(r=>[r.movement,r.rateEffect,r.residual,r.change])),[
    [48385680,11652662,13658,60052000],[0,87248,-248,87000],
    [53453268,15188068,18664,68660000],[119621310,96999427,123263,216744000],
    [173074578,112187495,141927,285404000]
  ]);
  for (const r of s.rows) {
    const prev=r.priorEUR*1041, present=r.currentEUR*1174;
    assert.equal(r.priorUSD*1000-prev,r.priorDifference);
    assert.equal(r.currentUSD*1000-present,r.currentDifference);
    assert.equal(r.movement+r.rateEffect,present-prev);
    assert.equal(r.residual,r.currentDifference-r.priorDifference);
    assert.equal(r.change,r.movement+r.rateEffect+r.residual);
    assert.equal(r.change,1000*(r.currentUSD-r.priorUSD));
  }
  for (const k of ["movement","rateEffect","residual","change"]) {
    assert.equal(s.rows[4][k],s.rows[11][k]);
    assert.equal(s.rows[7][k]+s.rows[10][k],s.rows[4][k]);
  }
});

test("incomplete or contradictory original values do not survive a date or issuer filter", () => {
  for (const [factory,option,kind] of [[api.records,"records","ellomay"],[api.fx,"fxRecords","currency"]]) {
    const input=factory(), run=records=>read(kind,through,{[option]:records});
    assert.deepEqual(copy(run(factory().reverse())),copy(run(input)));
    for (const record of input) {
      assert.throws(()=>run(input.filter(r=>r!==record)));
      assert.throws(()=>run([...input,record]));
      for (const key of Object.keys(record)) {
        const bad=copy(input), r=bad.find(v=>v.accession===record.accession);
        if (Array.isArray(r[key])) r[key][0]=0;
        else r[key]=r[key]===null?0:null;
        assert.throws(()=>run(bad),key);
      }
    }
  }
  const bad=api.records();
  bad[0].solar[0]++; bad[0].power[0]--;
  assert.throws(()=>read("ellomay",through,{records:bad}));
  const s=read();
  s.rows[0].current=1; s.now.total[0]=10;
  assert.equal(read().rows[0].current,25028);
  assert.equal(read().now.total[0],42827);
});

test("every exported row retains the source pair, period, units, date scope and signed numeric cells", () => {
  for (const kind of ["ellomay","nokia","3m","currency"]) {
    const s=read(kind,through,{knownThrough:recorded});
    const [header,...lines]=api.csv(s);
    assert.equal(new Set(header).size,header.length);
    assert.equal(lines.length,s.rows.length);
    for (const [i,line] of lines.entries()) {
      assert.equal(line.length,header.length);
      const v=Object.fromEntries(header.map((key,index)=>[key,line[index]])),row=s.rows[i];
      for (const [name,r] of [["Earlier",s.old],["Later",s.now]]) {
        assert.equal(v[name+" Accession"],r.accession);
        const root="https://www.sec.gov/Archives/edgar/data/"+Number(r.cik)+"/"+r.accession.replaceAll("-","")+"/";
        assert.equal(v[name+" Original"],root+r.document);
        assert.equal(v[name+" Index"],root+r.accession+"-index.htm");
        assert.equal(v[name+" Statement"],root+(kind==="ellomay"?"R24.htm":"R3.htm"));
        assert.equal(v[name+" Filed"],r.filed);
      }
      assert.deepEqual([v["Report before"],v["Public through"],v["Recorded through"]],[before,through,recorded]);
      if (kind==="currency") {
        assert.equal(v["Filed change USD"],row.change);
        assert.equal(v["Current USD per EUR"],"1.174");
        assert.equal(v["Prior USD per EUR"],"1.041");
      } else {
        assert.equal(v["XBRL QName"],s.now.tag??null);
        assert.equal(v["Currency"],kind==="3m"?"USD":"EUR");
        assert.equal(v["Scale"],kind==="ellomay"?1000:1000000);
        assert.equal(v["Prior start"],(row.year-1)+"-01-01");
        assert.equal(v["Prior end"],(row.year-1)+"-12-31");
        assert.equal(v.Start,row.year+"-01-01");
        assert.equal(v.End,row.year+"-12-31");
        assert.equal(v["Annual change"],row.change);
        assert.equal(v["Growth percent"],row.growth);
        assert.equal(v["Earlier edition prior"],row.earlier);
      }
      for (const cell of line) if (typeof cell==="string") assert.doesNotMatch(cell,/^[=@+-]|[\r\n\t]/);
    }
  }
});
