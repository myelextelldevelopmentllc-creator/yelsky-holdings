const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const sec=fs.readFileSync("research/terminal.js","utf8"),src=fs.readFileSync("research/investments.js","utf8");
const raw=fs.readFileSync("research/board_elections.json","utf8"),apple="0000320193",before="2026-12-20";
const {boardMeetings:read,boardSupport:support}=vm.runInNewContext(sec.slice(sec.indexOf("function filedRecords("),
  sec.indexOf("function documentLink("))+src+";({boardMeetings,boardSupport})");
const data=JSON.parse(raw),all=read(data,apple,before,before);
assert.equal(all.length,3);
for(const [i,m] of all.entries()) {
  const {proxy:p,result:v}=m;
  assert.equal(p.fy,2025-i);
  assert.equal(p.accession,v.proxy);
  assert.equal(v.period,p.period);
  assert.equal(p.nominees.length,8);
  assert.equal(p.nominees.filter(x=>x.independent).length,7);
  assert.equal(p.nominees.find(x=>x.chair).name,"Art Levinson");
  assert.equal(p.nominees.find(x=>x.people==="Chair").name,"Andrea Jung");
  assert.equal(p.nominees.find(x=>x.nominating==="Chair").name,"Sue Wagner");
  assert.equal(p.nominees.find(x=>x.audit==="Chair").name,"Ron Sugar");
  assert.equal(p.nominees.find(x=>x.name==="Wanda Austin").since,i===2?null:2024);
  assert.equal(p.nominees.find(x=>x.name==="Wanda Austin").audit,i===2?"":"Member");
  assert.equal(p.compensation[0].total,[74294811,74609802,63209845][i]);
  for(const e of p.compensation) {
    assert.equal(e.salary+e.stock+e.incentive+e.other,e.total);
    assert.ok(e.role.trim());
  }
  assert.equal(v.elected.length,8);
  for(const {name,votes} of v.elected) {
    assert.ok(p.nominees.some(x=>x.name===name));
    assert.equal(votes.reduce((a,b)=>a+b,0),[12025668472,12179669812,12408543808][i]);
    assert.ok(support(votes)>0 && support(votes)<=100);
  }
  assert.equal(read(data,apple,p.filed,p.filed).length,2-i);
  assert.equal(read(data,apple,before,p.filed)[0].result,null);
  assert.equal(read(data,apple,v.filed,v.filed)[0].result,null);
  assert.equal(read(data,apple,before,v.filed)[0].result.accession,v.accession);
}
assert.equal(all[0].proxy.compensation[1].salary,891519);
assert.equal(all[0].proxy.compensation.find(e=>e.name==="Luca Maestri").total,15482928);
assert.equal(all[0].result.elected[1].votes[0],9022191821);
assert.equal(all[0].result.advisory[0],8304055118);
assert.equal(support(all[0].result.advisory).toFixed(2),"91.40");
assert.equal(all[0].proxy.source,"https://www.sec.gov/Archives/edgar/data/320193/000130817926000008/aapl014016-def14a.htm");
assert.equal(all[0].result.index,"https://www.sec.gov/Archives/edgar/data/320193/000114036126006577/0001140361-26-006577-index.htm");
assert.equal(read(data,"0000789019",before,before).length,0);
assert.equal(read(data,apple,before,"2024-01-10").length,0);
assert.equal(read([...data].reverse(),apple,before,"2025-02-25").length,2);
assert.equal(JSON.stringify(data),JSON.stringify(JSON.parse(raw)));
assert.throws(()=>read(data,apple,before,"2026-12-21"));
assert.throws(()=>read(data,apple,before,"2026-02-29"));
assert.throws(()=>read(data,"320193",before,before));
for(const alter of [
  x=>x.push(x[0]),x=>x.shift(),x=>x[0].nominees.pop(),x=>x[0].nominees[0].audit="Audit",
  x=>x[0].nominees[2].audit="Member",x=>x[1].nominees[3].since=2028,x=>x[2].nominees[0].age=null,
  x=>x[0].nominees[1].independent="No",x=>x[1].nominees[0].chair=false,
  x=>x[2].compensation[1].salary=0,x=>x[1].compensation[1].role="",x=>x[0].compensation[0].stock="46970283",
  x=>x[5].proxy=x[1].accession,x=>x[5].filed="2026-02-23",x=>x[5].elected[0].votes[3]--,
  x=>x[4].auditor[0]++,x=>x[5].advisory[3]=-1,x=>x[3].elected[2].name="Different nominee",
  x=>x[3].elected[1].votes=null,x=>x[3].period="2024-02-30",x=>x[5].form="8-K/A",
  x=>x[0].document="bad/path.htm",x=>x[3].elected[1].votes[0]=0.25,
]) {
  const rows=JSON.parse(raw);
  alter(rows);
  assert.throws(()=>read(rows,apple,before,before));
}
const invalid=JSON.parse(raw);
invalid[5].elected=[];
assert.equal(read(invalid,apple,before,"2026-02-23")[0].result,null);
console.log("Dated proxy, executive and Item 5.07 checks passed");
