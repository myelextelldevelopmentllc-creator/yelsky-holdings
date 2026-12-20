const fs=require("node:fs"),assert=require("node:assert/strict"),vm=require("node:vm");
const source=fs.readFileSync("research/global_economy.js","utf8");
const raw=fs.readFileSync("research/residential_electricity.json","utf8");
const records=JSON.parse(raw),cutoff="2026-12-20";
const {study,select}=vm.runInNewContext(source.slice(source.indexOf("const residentialStates="),
  source.indexOf("function initResidentialElectricity("))+";({study:electricityStudy,select:residentialSelection})");
const shell=fs.readFileSync("research/terminal_shell.js","utf8");
const find=vm.runInNewContext(shell+";q=>matchResearchDestination(researchDestinations(),q)");
for(const q of ["energy burden","residential electricity prices","household bills","EIA census"])
  assert.ok(find(q).some(d=>d.panel==="global-releases" && d.route==="atlas"));
const run=(mode,through=cutoff,data=records)=>study(data,cutoff,through,mode);
const costs=run("All households"), renters=run("Renters"), owners=run("Owners");
const bills=run("Bills and income"),prices=run("Price change");
const state=(view,id)=>view.rows.find(r=>r.fips===id);
for(const view of [costs,renters,owners,bills,prices]) {
  assert.equal(view.rows.length,51);
  assert.equal(new Set(view.rows.map(r=>r.fips)).size,51);
  assert.equal(new Set(view.rows.map(r=>r.code)).size,51);
  assert.equal(view.rows.every(r=>r.values.length===view.columns.length && r.values.every(Number.isFinite)),true);
  assert.ok(view.sources.every(s=>s.links.length>=2 && s.links.every(([,url])=>url.startsWith("https://"))));
  assert.equal(select(view,"dc","State")[0].name,"District of Columbia");
  assert.equal(select(view,"west virginia","State")[0].code,"WV");
  assert.equal(select(view,"15","State")[0].name,"Hawaii");
  assert.equal(select(view,"Other","State").length,0);
  assert.equal(select(view,"CO","State").length,1);
}
assert.deepEqual(Array.from(state(costs,"15").values),[221.3,2.1]);
assert.deepEqual(Array.from(state(owners,"15").values),[227.3,1.9]);
assert.deepEqual(Array.from(state(renters,"15").values),[208.6,2.9]);
assert.deepEqual(Array.from(state(renters,"01").values),[144.3,3.6]);
assert.equal(select(renters,"",renters.columns[1])[0].code,"AL");
assert.equal(select(owners,"",owners.columns[0])[0].code,"HI");
assert.equal(select(costs,"","State")[0].code,"AL");
assert.equal(select(costs,"","State").at(-1).code,"WY");
assert.match(costs.note,/average annual household income/);
assert.match(costs.sources[0].links[2][1],/creativecommons.org\/licenses\/by\/4.0/);
assert.deepEqual(Array.from(state(bills,"08").values),[2557732,674,14.92,100.57,97113,1081]);
assert.deepEqual(Array.from(state(bills,"11").values),[318780,639,17.71,113.23,109707,4149]);
assert.equal(bills.rows.reduce((n,r)=>n+r.values[0],0),143144185);
assert.match(bills.note,/different populations/);
assert.doesNotMatch(bills.columns.join(" "),/burden|income share/i);
assert.equal(select(prices,"",prices.columns[2])[0].code,"HI");
assert.deepEqual(Array.from(state(prices,"15").values.slice(0,3)),[39.53,48.31,8.78]);
assert.deepEqual(Array.from(state(prices,"49").values.slice(0,3)),[14.03,13.41,-0.62]);
assert.match(prices.note,/preliminary/);
for(const entry of prices.rows) {
  const [previous,current,change,percent]=entry.values;
  assert.ok(Math.abs(change-current+previous)<1e-12);
  assert.ok(Math.abs(percent-100*(current/previous-1))<1e-10);
}
assert.equal(run("All households","2025-01-31").rows.length,0);
assert.equal(run("Owners","2025-02-01").rows.length,51);
assert.equal(run("Bills and income","2025-09-10").rows.length,0);
const onlyAcs=run("Bills and income","2025-09-11");
assert.deepEqual(Array.from(state(onlyAcs,"01").values),[null,null,null,null,66659,780]);
assert.equal(select(onlyAcs,"",onlyAcs.columns[3])[0].name,"Alabama");
assert.equal(onlyAcs.sources.length,1);
assert.equal(run("Bills and income","2025-10-07").sources.length,2);
assert.equal(run("Price change","2026-11-23").rows.length,0);
assert.equal(run("Price change","2026-11-24").rows.length,51);
const noIncome=run("Bills and income",cutoff,records.filter(r=>r.key!=="acs"));
assert.equal(noIncome.rows[0].values[4],null);
assert.equal(noIncome.rows[0].values[3],173.5);
assert.equal(noIncome.missing[0],"acs · edition missing");
assert.equal(run("Price change",cutoff,[]).rows.length,0);
for (const date of ["2026-12-21","2026-02-29","2026-09-31","",null]) assert.throws(()=>run("Renters",date));
for(const invalid of ["Total energy","Wholesale","",undefined]) assert.throws(()=>run(invalid));
assert.throws(()=>run("Owners",cutoff,null));
for(const change of [d=>d[3].rows.pop(),d=>d[3].rows[0][0]="72",d=>d[3].rows[0][0]="02",
    d=>d[3].rows[0][1]=null,d=>d[3].rows[0][1]=true,d=>d[3].rows[0][1]=0,
    d=>d[3].rows[0][2]=Infinity,d=>d[3].period="2025-09",d=>d[3].published="2025-11-24",
    d=>d[3].available="2026-11-23",d=>d[3].fields.reverse(),d=>d.push(d[3])]) {
  const data=JSON.parse(raw);change(data);
  assert.throws(()=>run("Price change",cutoff,data));
  assert.equal(run("Price change","2026-11-23",data).rows.length,0);
  assert.equal(run("Renters",cutoff,data).rows.length,51);
}
for(const change of [d=>d[2].rows[0][1]++,d=>d[2].rows[0][4]+=100,d=>d[1].rows[0][2]=-1,
    d=>d[1].rows[0][1]=1.5,d=>d[2].rows[0][0]="1"]) {
  const data=JSON.parse(raw);change(data);
  assert.throws(()=>run("Bills and income",cutoff,data));
}
const shuffled=JSON.parse(raw);
shuffled[1].rows.reverse();
assert.deepEqual(Array.from(run("Bills and income",cutoff,shuffled).rows[0].values),Array.from(bills.rows[0].values));
