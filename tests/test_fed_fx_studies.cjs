const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const src=["terminal_math","indicators"].map(file=>fs.readFileSync("research/"+file+".js","utf8")).join("\n");
const complete=JSON.parse(fs.readFileSync("research/fx_reference_editions.json","utf8"));
// Preserve the original assertions for the exact historical report packet.
const archive=complete.filter(e=>e.release<="2026-12-20");
const {fedFxStudy, fedFxStudyCSV}=vm.runInNewContext(src+";({fedFxStudy,fedFxStudyCSV})");
const run=(editions=archive,through="2026-12-14",end="2026-12-11",a="EUR",b="USD",n=14)=>
  fedFxStudy(editions,"2026-12-20",through,end,a,b,n);
const s=run(), last=s.rows.at(-1), csv=fedFxStudyCSV(s);
assert.equal(s.rows.length,65);
assert.equal(s.observations,62);
assert.equal(last.rate,1.079);
assert.equal(last.expression,"1.0790");
assert.equal(last.link,"https://www.federalreserve.gov/releases/h10/20261214/");
assert.equal(csv.length,66);
assert.equal(csv[0].length,20);
assert.equal(csv.at(-1)[19],last.link);
assert.equal(csv.at(-1)[9],"1.0790");
assert.equal(csv.at(-1)[18],last.volatility);
for(const r of s.rows.filter(r=>r.rate===null)){
  assert.equal(r.basis,"ND");
  for(const field of ["sma","ema","macd","macd-signal","macd-histogram","volatility","rsi","bb-lower","bb-upper"])
    assert.equal(r[field],null);
}
// Recalculate from the original USD per EUR columns, without TerminalMath or the cross-rate parser.
const columns=archive.filter(e=>e.source==="H10").sort((a,b)=>a.release.localeCompare(b.release))
  .flatMap(e=>e.rates.find(row=>row[0]==="EUR").slice(1)).filter(v=>v!==null).map(Number);
const avg=x=>x.reduce((sum,v)=>sum+v,0)/x.length;
const sd=(x,df)=>Math.hypot(...x.map(v=>v-avg(x)))/Math.sqrt(x.length-df);
function smooth(x,n,w=2/(n+1)){
  const y=[avg(x.slice(0,n))];
  for(const v of x.slice(n)) y.push(w*v+(1-w)*y.at(-1));
  return y;
}
function near(actual,expected){
  assert.ok(Number.isFinite(actual) && Math.abs(actual-expected)<1e-10,String(actual)+" vs "+expected);
}
const rates=s.rows.filter(r=>r.rate!==null);
const diffs=columns.slice(1).map((v,i)=>v-columns[i]);
const up=smooth(diffs.map(v=>Math.max(0,v)),14,1/14);
const down=smooth(diffs.map(v=>Math.max(0,-v)),14,1/14);
const ema=smooth(columns,14), fast=smooth(columns,12).slice(14);
const macd=smooth(columns,26).map((v,i)=>fast[i]-v), signals=smooth(macd,9);
for(const [i,r] of rates.entries()){
  assert.equal(r.rate,columns[i]);
  assert.ok(r.date<r.release && r.release<=s.through);
  if(i>=13){
    const window=columns.slice(i-13,i+1);
    near(r.sma,avg(window));
    near(r.ema,ema[i-13]);
    near(r["bb-lower"],avg(window)-2*sd(window,0));
    near(r["bb-upper"],avg(window)+2*sd(window,0));
  }else assert.equal(r.sma,null);
  if(i>=14){
    near(r.rsi,100*up[i-14]/(up[i-14]+down[i-14]));
    const logs=columns.slice(i-14,i+1).map(Math.log);
    const returns=logs.slice(1).map((x,j)=>x-logs[j]);
    near(r.volatility,sd(returns,1)*100*Math.sqrt(252));
  }else assert.equal(r.rsi,null);
  if(i>=25) near(r.macd,macd[i-25]);
  else assert.equal(r.macd,null);
  if(i>=33){
    near(r["macd-signal"],signals[i-33]);
    near(r["macd-histogram"],macd[i-25]-signals[i-33]);
  }else assert.equal(r["macd-signal"],null);
}
near(run(archive,undefined,undefined,"EUR","JPY").rows.at(-1).rate,1.079*161.33);
near(run(archive,undefined,undefined,"USD","EUR").rows.at(-1).rate,1/1.079);
assert.equal(run(archive,"2026-12-13","2026-12-04").rows.length,60);
assert.equal(run(archive,"2026-12-14","2026-12-07").rows.length,61);
assert.throws(()=>run(archive,"2026-12-13"),/No published/);
assert.throws(()=>run(archive,"2026-12-21"),/dates/);
assert.throws(()=>run(archive,"2026-11-31"),/dates/);
assert.throws(()=>run(archive,"2026-12-14","2026-12-12"),/No published/);
assert.throws(()=>run(archive,undefined,undefined,"EUR","EUR"),/valid H.10/);
for(const n of [1,61,3.5,NaN]) assert.throws(()=>run(archive,undefined,undefined,"EUR","USD",n),/observations/);
assert.throws(()=>run(archive.filter(e=>e.release!=="2026-12-07")),/Missing weekly/);
assert.throws(()=>run([...archive,archive[1]]),/validation/);
const malformed=JSON.parse(JSON.stringify(archive));
malformed[1].rates.find(row=>row[0]==="EUR")[3]=null;
assert.throws(()=>run(malformed),/Missing currency leg/);
malformed[1].rates.find(row=>row[0]==="EUR")[3]="0.0000";
assert.throws(()=>run(malformed),/validation/);

const latest=fedFxStudy(complete,"2026-12-25","2026-12-21","2026-12-18","EUR","USD",14);
assert.equal(latest.rows.length,70);
assert.equal(latest.observations,67);
assert.equal(latest.rows.at(-1).rate,1.0693);
near(latest.rows.at(-1).sma,avg(columns.slice(-9).concat([1.0742,1.0762,1.0674,1.0713,1.0693])));
assert.equal(fedFxStudyCSV(latest).at(-1)[19],"https://www.federalreserve.gov/releases/h10/20261221/");
assert.throws(()=>fedFxStudy(complete,"2026-12-25","2026-12-20","2026-12-18","EUR","USD",14),/No published/);
