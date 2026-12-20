const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const sec=fs.readFileSync("research/terminal.js","utf8"),js=fs.readFileSync("research/investments.js","utf8");
const {disclosedPatents:read,patentMatches:find}=vm.runInNewContext(sec.slice(sec.indexOf("function filedRecords("),
  sec.indexOf("function documentLink("))+js+";({disclosedPatents,patentMatches})");
const raw=fs.readFileSync("research/disclosed_patents.json","utf8");
const data=JSON.parse(raw),before="2026-12-20";
const [ion,mad]=read(data,before,"2026-12-19");
assert.equal(ion.cik,"0000874015");
assert.equal(mad.cik,"0001157601");
assert.equal(mad.products[0].items.length,6);
assert.equal(mad.products[0].items[0].number,"7452882");
assert.equal(mad.products[0].items[0].expiry,"2026-09-12");
assert.equal(mad.products[0].items[5].expiry,"2045-02-04");
assert.match(mad.products[0].basis,/Roche/);
assert.equal(mad.products[0].followup.filed,"2026-11-03");
assert.equal(mad.products[0].followup.source,"https://www.sec.gov/Archives/edgar/data/1157601/000162828026069145/mdgl-20260930.htm");
assert.equal(ion.index,"https://www.sec.gov/Archives/edgar/data/874015/000087401526000115/0000874015-26-000115-index.htm");
assert.equal(ion.products.length,7);
assert.equal(ion.products.filter(p=>p.basis.includes("Biogen")).length,2);
assert.equal(ion.products.filter(p=>p.followup).length,1);
assert.equal(ion.products.find(p=>p.followup).followup.filed,"2026-11-09");
assert.equal(find(ion,"","").rows.length,35);
assert.equal(find(ion,"","").count,32);
assert.equal(find(ion,"","United States").count,19);
assert.equal(find(ion,"","Europe").count,13);
assert.equal(find(ion,"9,157,082","").rows.length,2);
assert.equal(find(ion,"9,157,082","").count,1);
assert.equal(find(ion,"9,157,082","Europe").count,0);
assert.equal(find(ion," QaLsOdY ","United States").count,3);
assert.equal(find(ion,"10,385,341","").rows[0].expiry,"2035");
assert.equal(find(ion,"2026","Europe").count,2);
assert.equal(find(mad,"2033","").count,4);
assert.equal(find(mad,"2026-09-12","").count,1);
assert.equal(find(mad,"title","").count,0);
for(const p of ion.products) for(const a of p.items) {
  assert.match(a.expiry,/^20\d\d$/);
  assert.equal(a.owner,undefined);
  assert.equal(a.status,undefined);
}
assert.equal(read(data,"2026-02-19","2026-02-19").length,0);
assert.equal(read(data,before,"2026-02-19").length,1);
assert.equal(read(data,"2026-02-26","2026-02-26").length,1);
assert.equal(read(data,before,"2026-02-26").length,2);
assert.equal(read(data,before,"2026-11-02")[1].products[0].followup,null);
assert.equal(read(data,before,"2026-11-03")[1].products[0].followup.filed,"2026-11-03");
assert.equal(read(data,before,"2026-11-08")[0].products.filter(p=>p.followup).length,0);
assert.equal(JSON.stringify(data),JSON.stringify(JSON.parse(raw)));
assert.throws(()=>read(data,before,"2026-12-21"));
assert.throws(()=>read(data,before,"2026-02-30"));
for(const corrupt of [
  x=>x.push(x[0]),x=>x.shift(),x=>x[0].form="8-K",x=>x[0].cik="0000320193",
  x=>x[1].products[0].items.push(x[1].products[0].items[0]),
  x=>x[1].products[0].items[2].expiry="2045",x=>x[1].products[0].items[0].expiry="2031-01-01",
  x=>x[1].products[0].basis="",x=>x[1].products[1].name=x[1].products[0].name,
  x=>x[0].products[0].items[0].expiry="2026-09-31",x=>x[0].products[0].items[0].expiry="2026",
  x=>x[0].products[0].items[0].number="123/evil",x=>x[1].products[0].items[0].region="unknown",
  x=>x[3].annual=x[0].accession,x=>x[3].product="Wrong product",x=>x[3].context=null,
  x=>x[2].period=x[0].period,x=>x[2].document="bad/document.htm",x=>x[2].products=[],
]) {
  const changed=JSON.parse(raw);
  corrupt(changed);
  assert.throws(()=>read(changed,before,"2026-12-19"));
}
console.log("Issuer-reported patents, repeated references and filing history passed");
