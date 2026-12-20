const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const {publishedIndex:index,publishedAnnualFacts:facts,comparePublishedFacts:compare,publishedExhibits:exhibits,publishedRatioChanges:ratios}=
  vm.runInNewContext(fs.readFileSync("research/terminal.js","utf8")+"\n"+fs.readFileSync("research/fmp_research.js","utf8")+
    ";({publishedIndex,publishedAnnualFacts,comparePublishedFacts,publishedExhibits,publishedRatioChanges})");
const cik="0001811210",day="2026-12-19";
const packet=JSON.parse(fs.readFileSync("docs/blueprint/examples/lucid-relationship-candidates.json"));
const lead=packet.candidates[0];
assert.equal(exhibits(packet,cik,day).length,1);
assert.equal(exhibits(packet,"0000789019",day).length,0);
assert.equal(exhibits(packet,cik,"2026-02-25").length,0);
assert.equal(exhibits(packet,cik,"2026-02-26").length,1);
for(const url of [lead.evidence_url+"?x=1",lead.evidence_url.replace("www.sec.gov","example.org"),
  lead.evidence_url.replace("1811210","789019"),lead.evidence_url.replace("011053/","011053/../")]) {
  const candidate={...lead,evidence_url:url,target:{...lead.target,identity_evidence_url:url}};
  assert.equal(exhibits({...packet,candidates:[candidate]},cik,day).length,0);
}
const proof={filed:"2026-12-18",accession:"0001683168-26-009669",tag:"InterestExpense"};
const year=(amount,receipt=proof)=>({period_end:"2025-09-30",values:{interest_expense:amount},evidence:{interest_expense:receipt}});
const parse=(...rows)=>facts(rows,"0000038264",day);
assert.equal(index(cik,proof.accession,day,day),null);
assert.equal(index(cik,"../"+proof.accession,proof.filed,day),null);
assert.equal(parse(year(0)).size,1);
assert.equal(parse(year(1,{...proof,filed:day})).size,0);
assert.equal(parse(year(Infinity)).size,0);
assert.throws(()=>parse(year(1),year(1)));
const current=parse(year(0));
const changes=(...rows)=>compare(parse(...rows),current);
assert.equal(changes(year(49143)).changes[0].reason,"Value changed");
assert.equal(changes(year(0,{...proof,accession:"0001683168-25-009068"})).changes[0].reason,"Source changed");
assert.equal(changes(year(99,{...proof,tag:"InterestExpenseNonOperating"})).changes[0].reason,"Tag changed");
assert.equal(changes(year(0)).changes.length,0);
assert.equal(changes().onlyAfter,1);
assert.equal(changes({...year(5),period_end:"2024-09-30"}).matched,0);
console.log("CIK, SEC host, source cutoff, zero, duplicates, missing periods and three difference classes passed.");

for(const patch of [
  {unit:"EUR"},{currency:"EUR"},{end:"2025-09-29"},{cik:789019},{cik:true},{tag:"Assets"},
  {taxonomy:"ifrs-full"},{form:"10-Q"},{start:"2025-08-01"},{start:"2025-02-29"}
]) assert.throws(()=>parse(year(1,{...proof,...patch})),/receipt/);
assert.throws(()=>parse({...year(1),cik:"0000789019"}),/issuer/);
assert.equal(changes(year(49143)).changes[0].later,undefined);
assert.equal(changes(year(1,{...proof,filed:"2026-12-17"})).changes[0].reason,"Conflicting dates");
const simultaneous=changes(year(1,{...proof,accession:"0001683168-26-009668"})).changes[0];
assert.equal(simultaneous.reason,"Multiple filings on one day");
assert.equal(simultaneous.delta,undefined);

// Massimo FY2024 10-K and 10-K/A, USD. Test tags are normalized.
// SEC indexes 0001641172-25-000763 and 0001641172-25-011711.
function edition(amended,cutoff="2025-05-21",mix=false) {
  const filed=amended?"2025-05-20":"2025-03-26";
  const accession=amended?"0001641172-25-011711":"0001641172-25-000763";
  const amounts=amended?[109325742,32459939,5049589,1761909]:[111209142,34343339,6811991,3154207];
  const history=[amounts,[115037544,35911090,12922894,10415225]].map((values,i)=>{
    const period_end=(2024-i)+"-12-31",row={period_end,values:{},evidence:{}};
    const tags={revenue:"Revenues",gross_profit:"GrossProfit",operating_income:"OperatingIncomeLoss",net_income:"NetIncomeLoss"};
    Object.entries(tags).forEach(([key,tag],idx)=>{
      row.values[key]=values[idx];
      row.evidence[key]={accession,filed,cik:1952853,end:period_end,start:(2024-i)+"-01-01",tag,
        form:amended?"10-K/A":"10-K",unit:"USD"};
    });
    if(mix) row.evidence.net_income.accession="0001641172-25-000765";
    return row;
  });
  return facts(history,"0001952853",cutoff);
}
const first=edition(false),revised=edition(true);
assert.equal(edition(true,"2025-05-20").size,0);
assert.equal(edition(false,"2025-03-26").size,0);
for(const [a,b] of [[first,revised],[revised,first]]) {
  const revenue=compare(a,b).changes.find(c=>c.a.key==="revenue"&&c.a.end==="2024-12-31");
  assert.equal(revenue.delta,-1883400);
  assert.equal(revenue.later.accession,"0001641172-25-011711");
  const effects=ratios(a,b);
  assert.equal(effects.length,4);
  for(const [name,was,now] of [
    ["Revenue growth","-3.3280","-4.9652"],["Gross margin","30.8818","29.6910"],
    ["Operating margin","6.1254","4.6188"],["Net margin","2.8363","1.6116"]]){
    const r=effects.find(r=>r.latest.label===name);
    assert.equal(r.prior.value.toFixed(4),was);
    assert.equal(r.latest.value.toFixed(4),now);
    assert.equal(r.delta,r.latest.value-r.prior.value);
  }
}
assert.equal(ratios(first,first).length,0);
assert.equal(ratios(first,edition(true,"2025-05-21",true)).length,3);
assert.equal(ratios(first,edition(true,"2025-05-20")).length,0);
assert.throws(()=>compare(current,facts([year(2)],"0000789019",day)),/Mismatched/);
console.log("Original and amended SEC receipts, reversed packets, ambiguous filings and margin changes passed.");

// Older histories can show both source amounts but cannot prove equal durations.
const legacy=entries=>new Map([...entries].map(([id,f])=>[id,{...f,start:undefined}]));
for(const [a,b] of [[legacy(first),revised],[first,legacy(revised)],[legacy(first),legacy(revised)]]) {
  const observations=compare(a,b).changes;
  assert.equal(observations.length,8);
  assert.ok(observations.every(c=>c.reason==="Period start unavailable" && c.delta===undefined));
  assert.ok(observations.every(c=>c.a.url && c.b.url));
  assert.equal(ratios(a,b).length,0);
}
const retained={...year(1),period_starts:{interest_expense:"2024-10-01"}};
assert.equal([...parse(retained).values()][0].start,"2024-10-01");
assert.throws(()=>parse({...retained,...year(1,{...proof,start:"2024-10-02"})}),/receipt/);
assert.throws(()=>parse({...retained,period_starts:{interest_expense:null}}),/receipt/);
const balance=(count,receipt)=>parse({period_end:"2025-09-30",values:{assets:count},
  evidence:{assets:{...receipt,tag:"Assets"}}});
const previous={...proof,filed:"2026-12-17",accession:"0001683168-26-009668"};
assert.equal(compare(balance(2,previous),balance(0,proof)).changes[0].delta,-2);
const partial=new Map(revised);
partial.set("2024-12-31/net_income",{...partial.get("2024-12-31/net_income"),start:undefined});
assert.equal(ratios(first,partial).length,3);
partial.set("2023-12-31/revenue",{...partial.get("2023-12-31/revenue"),start:undefined});
assert.equal(ratios(first,partial).length,2);

for(const length of [331,349,350,380,381]) {
  const start=new Date(Date.parse("2025-09-30")-(length-1)*86400000).toISOString().slice(0,10);
  const series=(value,receipt)=>parse({...year(value,receipt),period_starts:{interest_expense:start}});
  const change=compare(series(2,previous),series(5,proof)).changes[0];
  assert.equal(change.a.start,start);
  assert.equal(change.delta,length>=350 && length<=380?3:undefined);
  if(change.delta===undefined) assert.equal(change.reason,"Outside 350–380 days");
}
for(const start of ["2024-09-13","2024-11-05"])
  assert.throws(()=>parse({...year(1),period_starts:{interest_expense:start}}),/receipt/);
