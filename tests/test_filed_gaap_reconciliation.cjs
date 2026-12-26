"use strict";
const {test}=require("node:test"), assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const terminal=fs.readFileSync("research/terminal.js","utf8");
const api=terminal.slice(terminal.indexOf("function filedRecords("),terminal.indexOf("const publicOfferSubjects="));
const {records,study,download}=vm.runInNewContext(api+"\n"+fs.readFileSync("research/model_suite.js","utf8")+
  ";({records:filedGaapRecords,study:filedGaapReconciliation,download:filedGaapCSV})");
const before="2026-12-25",day="2007-04-06",known="2026-12-26";
const root="https://www.sec.gov/Archives/edgar/data/886125/000130817907000075/";
const columns=["2006-USD","2006-EUR","2005-EUR","2004-EUR"];
const receipts=options=>study(before,day,options);
function exportRows(options) {
  const [head,...rows]=download(before,day,options);
  assert.equal(new Set(head).size,head.length);
  return rows.map(cells=>{
    assert.equal(cells.length,head.length);
    for(const c of cells) {
      if(typeof c==="string") assert.doesNotMatch(c,/^\s*[=+@-]|[\r\t\n]/);
      if(typeof c==="number") assert.ok(Number.isFinite(c));
    }
    return Object.fromEntries(head.map((key,i)=>[key,cells[i]]));
  });
}

test("a single 2007 filing supplies all columns and has a separate knowledge date",()=>{
  for(const column of columns) for(const statement of ["income","equity"]) {
    const s={column,statement};
    assert.equal(study(day,day,s),null);
    assert.equal(study(before,"2007-04-05",s),null);
    assert.equal(study(before,day,{...s,knownThrough:"2026-12-25"}),null);
    assert.throws(()=>download(day,day,s));
    assert.throws(()=>download(before,"2007-04-05",s));
    assert.throws(()=>download(before,day,{...s,knownThrough:before}));
    const r=study("2007-04-07",day,{...s,knownThrough:known});
    assert.equal(r.issuer,"Alcatel-Lucent");
    assert.equal(r.cik,"0000886125");
    assert.equal(r.form,"20-F");
    assert.equal(r.filed,day);
    assert.equal(r.accepted,"2007-04-06 17:29:57");
    assert.equal(r.recorded,known);
    assert.equal(r.period,"2006-12-31");
    assert.equal(r.start,statement==="income"?column.slice(0,4)+"-01-01":null);
    assert.equal(r.end,column.slice(0,4)+"-12-31");
    assert.equal(r.source,root+"alcatelform20f.htm");
    assert.equal(r.index,root+"0001308179-07-000075-index.htm");
    assert.equal(r.scale,1e6);
    assert.match(decodeURIComponent(r.note38),/continuing 20.95% interest in Thales/);
    assert.match(r.scope,/discontinued under IFRS and continuing under U.S. GAAP/);
    assert.match(decodeURIComponent(r.note39),/Note 39 - Reconciliation to U.S. GAAP/);
    assert.match(decodeURIComponent(r.note40),statement==="income"?/Income Statements/:/Classified Balance Sheet/);
  }
});

test("consolidated IFRS less minority interests agrees with the parent before adjustments",()=>{
  for(const [statement,total,minority,parent,reported,adjustments] of [
    ["income",[-173,-131,971,645],[59,45,41,69],[-232,-176,930,576],[-780,-590,763,550],[-546,-414,-167,-26]],
    ["equity",[21103,15991,6704,5286],[657,498,477,373],[20446,15493,6227,4913],[25450,19284,8719,6864],[5004,3791,2492,1951]]
  ]) {
    columns.forEach((column,i)=>{
      const r=receipts({statement,column});
      assert.equal(r.total,total[i]);
      assert.equal(r.minority,minority[i]);
      assert.equal(r.parent,parent[i]);
      assert.equal(r.rows[0].amount,total[i]-minority[i]);
      assert.equal(r.reported,reported[i]);
      assert.equal(r.rows.at(-1).amount,reported[i]);
      assert.equal(r.rows.length,statement==="income"?16:13);
      assert.equal(r.sum,adjustments[i]);
      assert.equal(r.arithmetic,parent[i]+adjustments[i]);
      assert.equal(r.residual,reported[i]-r.arithmetic);
      assert.equal(r.change,reported[i]-parent[i]);
      assert.equal(r.comparison,statement==="equity" && !i?null:reported[i]);
    });
  }
});

test("FY2006 income has separate printed arithmetic, Note 40 and currency differences",()=>{
  const r=receipts({column:"2006-USD"});
  assert.deepEqual(Array.from(r.rows,x=>x.amount),[-232,-532,52,-61,-66,52,null,-5,80,null,4,null,-14,-12,-44,-780]);
  assert.equal(r.arithmetic,-778);
  assert.equal(r.comparison,-780);
  assert.equal(r.residual,-2);
  assert.equal(r.rows.at(-1).converted,-778.623);
  assert.equal(r.rows.at(-1).fxDifference,-1.377);
  assert.equal(r.rateDay,"2006-12-31");
  assert.equal(r.rate,1.3197);
  for(const statement of ["income","equity"]) {
    const usd=receipts({statement,column:"2006-USD"}),eur=receipts({statement,column:"2006-EUR"});
    usd.rows.forEach((row,i)=>{
      assert.equal(row.eur,eur.rows[i].amount);
      if(row.eur==null) {
        assert.equal(row.converted,null);
        assert.equal(row.fxDifference,null);
      } else {
        const value=BigInt(row.eur)*13197n;
        assert.equal(row.converted,Number(value)/1e4);
        assert.equal(row.fxDifference,Number(BigInt(row.amount)*10000n-value)/1e4);
      }
    });
    assert.equal(eur.rate,null);
    assert.equal(eur.rateDay,null);
    assert.ok(eur.rows.every(x=>x.converted===null && x.fxDifference===null));
  }
  const equity=receipts({statement:"equity",column:"2006-USD"});
  assert.equal(equity.rows.at(-1).fxDifference,0.9052);
  assert.equal(equity.control.length,0);
});

test("the Note 40 checks use continuing and discontinued results or the three EUR balance sheets",()=>{
  for(const [i,column] of columns.entries()) {
    const net=receipts({column});
    assert.deepEqual(Array.from(net.control,r=>r[1]),[[-780,-590,763,556][i],i===3?-6:null]);
    if(!i) continue;
    const r=receipts({statement:"equity",column});
    const controls=[[45643,11684,14178,497],[24184,9320,5673,472],[23888,9799,6850,375]][i-1];
    assert.deepEqual(Array.from(r.control,c=>c[1]),controls);
    assert.equal(controls.reduce((a,b)=>a-b),r.comparison);
    assert.equal(r.residual,0);
  }
});

test("eight exports retain signed values, source rows, dashes, page references and independent dates",()=>{
  for(const statement of ["income","equity"]) for(const column of columns) {
    const usd=column.endsWith("USD"),options={statement,column,knownThrough:known};
    const rows=exportRows(options),r=receipts(options);
    assert.equal(rows.length,statement==="income"?26:usd?20:25);
    for(const row of rows) {
      assert.equal(row["Report before"],before);
      assert.equal(row["Filed through"],day);
      assert.equal(row["Recorded through"],known);
      assert.equal(row["Catalogue date"],known);
      assert.equal(row["SEC document"],r.source);
      assert.equal(row["SEC index"],r.index);
      assert.ok([r.primary,r.note39,r.note40].includes(row["Source section"]));
      assert.equal(row["Period start"],r.start);
      assert.equal(row["Period end"],r.end);
      assert.equal(row["Filing period"],"2006-12-31");
      assert.equal(row.Currency,r.currency);
      if(!usd) assert.ok(row["Displayed EUR"]==null && row["USD per EUR"]==null);
      if(row.Basis==="Printed dash") assert.equal(row.Amount,null);
      else assert.ok(Number.isSafeInteger(row.Amount));
    }
    const calc=rows.filter(x=>x.Basis==="Calculated");
    assert.deepEqual(calc.map(row=>row.Amount),[r.sum,r.arithmetic,r.change,r.residual]);
    assert.equal(rows.some(x=>x.Section==="Note 40"),r.comparison!==null);
    assert.equal(rows.filter(x=>x.Role==="Adjustment").length,r.rows.length-2);
  }
});

test("date, label, amount, identity and source mutations invalidate the record and download",()=>{
  for(const invalid of ["",null,[],0,"2026-02-29","2007-4-6","2007-04-06T00:00:00Z","2026-12-26"])
    assert.throws(()=>study(before,invalid));
  for(const bad of [{knownThrough:"2007-04-31"},{column:"2005-USD"},{column:["2006-EUR"]},{statement:"constructor"},
      {statement:""},{column:"2004-usd"},{records:[]},{records:records().concat(records())}]) {
    assert.throws(()=>receipts(bad));
    assert.throws(()=>exportRows(bad));
  }
  for(const change of [r=>r.period="2004-12-31", r=>r.cik="0000000001",r=>r.form="20-F/A",
    r=>r.filed="2007-04-05",r=>r.recorded="2007-04-06",r=>r.accepted="2007-04-06 16:30:00",
    r=>r.document="other.htm",r=>r.accession="0001308179-07-000076",r=>r.columns.reverse(),
    r=>r.incomeChanges[5][2]=0,r=>r.incomeChanges[6][0]="=untrusted",r=>r.incomeChanges.reverse(),
    r=>r.equityChanges[0][3]++,r=>r.income40[1]=-591,r=>r.equity40[2]--,r=>r.assets.pop(),
    r=>r.usdPerEur10000=13200,r=>r.incomeClosing[0]=-778,r=>r.rateDay="2006-12-29",r=>r.scale=1000]) {
    const source=records();
    change(source[0]);
    assert.throws(()=>receipts({records:source}));
    assert.throws(()=>exportRows({records:source}));
  }
  const changed=receipts({});
  changed.rows[0].amount=0;
  assert.equal(receipts({}).rows[0].amount,-176);
});
