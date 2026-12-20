const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const contents=name=>fs.readFileSync("research/"+name,"utf8");
const {segmentEditions:read,segmentColumns:pair}=vm.runInNewContext(
  contents("terminal.js")+"\n"+contents("fmp_research.js")+";({segmentEditions,segmentColumns})");
const raw=contents("segment_recasts.json"),data=JSON.parse(raw);
const annual=JSON.parse(contents("annual_disclosures.json")),msft="0000789019",apple="0000320193",day="2026-12-20";
const [latest,year,first]=read(data,msft,day),[a,b]=read(data,apple,day);
assert.equal(latest.period,"2026-09-30");
assert.equal(latest.original.accession,first.accession);
assert.equal(first.segments.length,3);
assert.equal(latest.segments.length,2);
assert.equal(latest.segments[0],"Agents and Infra");
assert.equal(latest.source,"https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/msft-20260930.htm");
assert.equal(latest.original.source,"https://www.sec.gov/Archives/edgar/data/789019/000119312525256321/msft-20250930.htm");
assert.equal(latest.results[1].total,77673);
assert.equal(latest.results[1].operating,37961);
assert.equal(latest.results[0].total,92279);
assert.equal(latest.results[0].operating,45915);
assert.equal(latest.results[0].countries[0],49459);
assert.equal(first.results[0].revenue[0],33020);
assert.equal(latest.results[1].revenue[0],61672);
assert.equal(pair(latest,0).segments[0].growth,100*(76795-61672)/61672);
assert.equal(pair(latest,0).segments[1].growth,100*(15484-16001)/16001);
assert.equal(pair(latest,0).countries[0].weight,100*49459/92279);
assert.equal(pair(latest,0).segments[0].margin,100*40558/76795);
assert.equal(a.results[0].central.income,-54405);
assert.equal(a.results[0].central.research,-45765);
assert.equal(a.results[0].central.administration,-8640);
assert.equal(a.results[0].operating,158063);
assert.equal(pair(a,0).segments[0].sales,198083);
assert.equal(pair(a,0).countries[0].value,167746);
assert.equal(pair(b,1).countries[1].prior,72559);
assert.equal(pair(b,1).segments[0].prior,162560);
assert.equal(b.results[2].operating,114301);
for(const m of [latest,year,first,a,b]) for(const col of m.results) {
  const sum=xs=>xs.reduce((a,b)=>a+b,0);
  assert.equal(sum(col.countries),col.total);
  assert.equal(sum(col.revenue),col.total);
  assert.equal(sum(col.income)+(col.central?.income??0),col.operating);
  for(let i=0;i<m.segments.length;i++)
    assert.equal(col.revenue[i]-col.cost[i]-col.operatingExpense[i],col.income[i]);
}
for(const m of [a,year]) {
  const table=annual.find(r=>r.cik===m.cik);
  assert.equal(table.accession,m.accession);
  for(const [i,col] of m.results.entries()) {
    assert.equal(table.sales[i],col.total);
    for(const [j,label] of m.segments.entries())assert.equal(table.segments.rows[label][i],col.revenue[j]);
    for(const [j,label] of m.geography.entries())assert.equal(table.geography.rows[label][i],col.countries[j]);
  }
}
assert.equal(read(data,msft,"2026-10-28")[0].accession,year.accession);
assert.equal(read(data,msft,"2026-10-29")[0].accession,latest.accession);
assert.equal(read(data,msft,"2025-10-29").length,0);
assert.equal(read(data,apple,"2026-11-03")[0].accession,b.accession);
assert.equal(read(data,apple,"2025-10-31").length,0);
assert.equal(read(data,"0000000001",day).length,0);
assert.equal(JSON.stringify(data),JSON.stringify(JSON.parse(raw)));
assert.throws(()=>pair(latest,1));
assert.throws(()=>pair(latest,-1));
assert.throws(()=>read(data,msft,"2026-04-31"));
const zero=JSON.parse(JSON.stringify(latest));
zero.results[1].revenue[0]=0;
assert.equal(pair(zero,0).segments[0].growth,null);
assert.equal(pair(zero,0).segments[0].priorMargin,null);
for(const bad of [
  d=>d[0].results[0].central.research++,d=>d[1].results[0].cost[0]=null,d=>d[0].geography.reverse().pop(),
  d=>d[1].ends[1]="2024-02-30",d=>d[1].ends[2]=d[1].ends[1],d=>d[1].form="10-K/A",
  d=>d[0].results[0].income[1]--,d=>d[0].results[0].countries[2]=0,d=>d[0].document="other.htm",
  d=>d[0].segments[0]=d[0].segments[1],d=>d[0].unit="USD",d=>d[0].results[1].central=null
]) {
  const test=JSON.parse(raw);bad(test);
  assert.throws(()=>read(test,apple,day));
}
for(const bad of [
  d=>d.pop(),d=>d[3].recastOf=d[2].accession,d=>delete d[3].recastOf,
  d=>d[4].results[0].countries.reverse(),d=>d[4].period="2026-09-30",
  d=>d[4].results[1].revenue[1]=Infinity,d=>d[3].results[1].central={income:0}
]) {
  const test=JSON.parse(raw);bad(test);
  assert.throws(()=>read(test,msft,day));
}
console.log("Segment, recast, geographic revenue and expense reconciliations passed");
