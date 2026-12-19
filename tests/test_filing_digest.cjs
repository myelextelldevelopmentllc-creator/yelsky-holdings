const assert = require("node:assert/strict"), vm = require("node:vm"), fs = require("node:fs");
const src = fs.readFileSync("research/brain.js","utf8");
const digest = vm.runInNewContext(fs.readFileSync("research/fmp_research.js","utf8") +
  "\n" + src.slice(src.indexOf("function brainFilingDigest(")) + "\nbrainFilingDigest");
const snapshot = {sec_issuers:1, snapshot_id:"fixture", as_of:"2026-10-29"};
const a = {tag:"Assets", filed:"2026-07-29", accession:"0001193125-26-323660"};
const q = {status:"available", form:"10-Q", period_end:"2026-09-30", filed:"2026-10-28",
  accession:"0001193125-26-436133"};
const f = {key:"assets", tag:a.tag, basis:"point_in_time", value:120, unit:"USD", start:null,
  end:q.period_end, filed:q.filed, accession:q.accession};
const issuer = {cik:"0000789019", period_end:"2026-06-30", metrics:{assets:100}, evidence:{assets:a},
  quarterly_filing:{...q,facts:[f]}, news:"PRIVATE", market_price:{source:"PRIVATE"}};
const calc = (patch={},before=snapshot.as_of,threshold=20) => digest({...issuer,...patch},snapshot,before,threshold);
const annual = patch => ({evidence:{assets:{...a,...patch}}});
const quarter = (patch={},facts=[f]) => ({quarterly_filing:{...q,...patch,facts}});
const change = patch => calc(quarter({},[{...f,...patch}])).rows[0];
const report = calc();
assert.equal(report.matched,1);
assert.equal(report.flags,1);
assert.equal(report.rises,1);
assert.equal(report.rows[0].delta,20);
assert.equal(report.rows[0].percent,20);
assert.equal(report.rows[0].interim.url,"https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm");
assert.equal(report.rows[0].annual.accession,a.accession);
assert(!JSON.stringify(report).includes("PRIVATE"));
assert.equal(calc({},snapshot.as_of,50).flags,0);
assert.equal(change({value:0}).percent,-100);
assert.equal(calc({metrics:{assets:0}}).rows[0].percent,null);
assert.equal(calc({metrics:{assets:-1}}).rows[0].reason,"Sign reversal");
const earlier = calc({},q.filed);
assert.equal(earlier.matched,0);
assert(!JSON.stringify(earlier).includes(q.accession));
assert.equal(calc({},a.filed).annual,undefined);
assert.equal(calc(quarter({},[f,f])).matched,0);
for (const patch of [{unit:"shares"},{tag:"CurrentAssets"},{basis:"three_months"},{start:"2026-07-01"},
  {value:Infinity},{value:null},{value:"100"},{end:"2026-06-30"},{filed:a.filed},{accession:a.accession}])
  assert.equal(change(patch).interim,null);
for (const patch of [{tag:"Liabilities"},{filed:"2026-02-30"},{filed:"2026-06-29"},
  {taxonomy:"dei"},{currency:"EUR"},{unit:"thousands"},{accession:"../1"}])
  assert.equal(calc(annual(patch)).matched,0);
for (const patch of [{form:"8-K"},{cik:"0000000001"},{status:"unavailable"},{source_url:"https://example.invalid"}])
  assert.equal(calc(quarter(patch)).matched,0);
assert.equal(calc({period_end:"2024-12-31"}).rows[0].reason,"Period gap");
assert.equal(calc({period_end:q.period_end,...annual({filed:"2026-10-01"})}).matched,0);
assert.equal(calc(annual({filed:q.filed})).rows[0].reason,"Check filing order");
const reverse=calc({period_end:"2026-10-01",...annual({filed:"2026-10-27"}),
  ...quarter({filed:"2026-10-15"},[{...f,filed:"2026-10-15"}])});
assert.equal(reverse.quarterFirst,true);
assert.equal(reverse.rows[0].delta,-20);
assert.equal(reverse.falls,1);
assert.throws(()=>calc({cik:"abc"}));
assert.throws(()=>calc({},"2026-10-30"));
assert.throws(()=>calc({},"2026-02-29"));
assert.throws(()=>calc({},snapshot.as_of,0));
console.log("Digest passed SEC receipts, cutoff, periods, tags, units, duplicates, thresholds, reversal and missing-data checks");

const keys=["current_assets","current_liabilities","cash"];
const tags=["AssetsCurrent","LiabilitiesCurrent","CashAndCashEquivalentsAtCarryingValue"];
const paired={
  metrics:{current_assets:100,current_liabilities:50,cash:20},
  evidence:Object.fromEntries(keys.map((key,i)=>[key,{...a,tag:tags[i]}])),
  ...quarter({},keys.map((key,i)=>({...f,key,tag:tags[i],value:[150,60,30][i]})))
};
const review=calc(paired).liquidity;
assert.equal(review[0].annual.value,2);
assert.equal(review[0].interim.value,2.5);
assert.equal(review[0].delta,0.5);
assert.equal(review[1].interim.value,0.5);
assert.equal(review[2].delta,40);
assert.equal(review[2].annual.numerator,100);
assert.equal(review[2].annual.liabilities,50);
assert.equal(review[2].interim.url,report.rows[0].interim.url);
assert(calc(paired,q.filed).liquidity.every(item=>item.delta===null));
assert(!JSON.stringify(calc(paired,q.filed)).includes(q.accession));
const altered=patch=>calc({...paired,evidence:{...paired.evidence,current_assets:{
  ...paired.evidence.current_assets,...patch}}}).liquidity;
for(const patch of [{accession:"0001193125-26-323661"},{filed:"2026-07-28"},
  {start:"2026-01-01"},{end:"2026-06-29"},{basis:"annual"},{unit:"shares"}]) {
  assert.equal(altered(patch)[0].delta,null);
  assert.equal(altered(patch)[1].interim.value,0.5);
}
const zero=calc({...paired,metrics:{...paired.metrics,current_liabilities:0}}).liquidity;
assert.equal(zero[0].delta,null);
assert.equal(zero[2].delta,-10);
const reversed=calc({...paired,period_end:"2026-10-01",
  evidence:Object.fromEntries(keys.map((key,i)=>[key,{...a,filed:"2026-10-27",tag:tags[i]}])),
  ...quarter({filed:"2026-10-15"},paired.quarterly_filing.facts.map(x=>({...x,filed:"2026-10-15"})))}).liquidity;
assert.equal(reversed[0].delta,-0.5);
console.log("SEC liquidity measures passed filing identity, cutoff, period and zero denominator checks.");
