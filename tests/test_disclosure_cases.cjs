const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const file=name=>fs.readFileSync("research/"+name,"utf8");
const {read,inspect,steps,extract}=vm.runInNewContext(
  file("terminal.js")+"\n"+file("fmp_research.js")+
  ";({read:disclosureCaseHistory,inspect:disclosureExcerpts,steps:workforceComparison,extract:filingPassages})");
const source=file("disclosure_cases.json"),data=JSON.parse(source),accounts=JSON.parse(file("restatement_receipts.json"));
const asof=(day="2026-12-20",raw=data,books=accounts)=>read([...raw].reverse(),day,books);
const [go,controls,bank]=asof();
assert.equal(data.length,11);
assert.equal(asof().length,3);
assert.equal(asof("2012-10-24").length,0);
assert.equal(bank.events.length,7);
assert.equal(bank.events[0].accession,bank.events[1].accession);
assert.equal(bank.events[0].index,"https://www.sec.gov/Archives/edgar/data/1033012/000119312512431883/0001193125-12-431883-index.html");
assert.equal(bank.events[1].source,"https://www.sec.gov/Archives/edgar/data/1033012/000119312512431883/d427799dex102.htm");
const positions=day=>asof(day)[0].positions;
assert.equal(positions("2012-10-25").get("ots").state,"replaced");
assert.equal(positions("2012-10-25").get("occ").state,"issued");
assert.equal(positions("2012-10-25").has("fed"),false);
assert.equal(positions("2014-09-29").get("fed").state,"reported");
assert.equal(positions("2014-09-29").has("cfpb"),false);
assert.equal(positions("2014-09-30").get("cfpb").state,"settled");
assert.equal(positions("2016-12-20").get("occ").state,"reported");
assert.equal(positions("2016-12-21").get("occ").day,"2016-12-19");
assert.equal(positions("2016-12-21").get("cfpb").state,"settled");
assert.equal(positions("2018-11-05").get("fed").state,"reported");
assert.equal(positions("2018-11-06").get("fed").day,"2018-08-14");
assert.equal(positions("2019-10-22").get("cfpb").state,"settled");
assert.equal(positions("2019-10-23").get("cfpb").day,"2019 Q3");
assert.equal(bank.positions.get("cfpb").state,"expired");
assert.equal(bank.positions.get("occ").state,"terminated");
assert.equal(bank.positions.get("fed").state,"lifted");
assert.equal(controls.events.length,2);
assert.equal(controls.accounts.amendment.source,controls.events[1].source);
assert.equal(asof("2024-11-18")[0].accounts.notices.length,0);
assert.equal(asof("2024-11-19")[0].accounts.notices.length,1);
assert.equal(asof("2024-12-04")[0].events.length,1);
assert.equal(asof("2024-12-04")[0].accounts.notices.length,2);
assert.ok(!JSON.stringify(asof("2024-12-04")).includes("not effective at the reasonable assurance level"));
assert.equal(asof("2024-12-05")[0].events.length,2);
assert.equal(asof("2026-04-07").length,2);
assert.equal(asof("2026-04-08")[0].events.length,1);
const prior=asof("2026-12-14")[0];
assert.equal(prior.events.length,1);
assert.equal(steps(prior).people.length,2);
assert.equal(steps(prior).money.length,4);
assert.ok(!JSON.stringify(steps(prior)).includes("2027"));
assert.equal(go.events[1].prior,go.events[0].accession);
assert.equal(go.events[1].source,"https://www.sec.gov/Archives/edgar/data/1500435/000162828026078897/gpro-20260407.htm");
const {people,money}=steps(go);
assert.equal(people.length,6);
assert.equal(people[0][2],631);
assert.equal(people[1][2],"≈145 (23%)");
assert.equal(people[2][2],"≈21");
assert.equal(people[3][2],25);
assert.equal(people[3][3],"2026-12-10");
assert.match(people[3][4],/2027-02/);
assert.equal(people[4][2],"≈75");
assert.equal(people[5][2],"≈160 (25%)");
assert.equal(money[0][2],"11.5–15");
assert.equal(money[1][2],1.5);
assert.equal(money[4][2],2.2);
assert.equal(money[5][2],"Up to ≈4.5");
assert.equal(money[6][2],null);
assert.match(inspect(go)[2].signal,/Implementation wording/);
assert.match(inspect(go)[3].signal,/Notice date cue 2026-12-10/);
assert.match(inspect(controls)[0].signal,/Insufficient/);
assert.match(inspect(controls)[1].signal,/Negative wording · Adverse controls conclusion/);
assert.match(inspect(controls)[2].signal,/Check qualification · Prospective remediation/);
assert.match(inspect(bank)[0].signal,/Disposition uncertain/);
assert.match(inspect(bank)[2].signal,/Disposition uncertain/);
assert.match(inspect(bank).at(-2).signal,/Positive wording/);
assert.match(inspect(bank).at(-1).signal,/Termination language/);
for(const h of asof()) for(const {r,signal,text} of inspect(h)) {
  assert.ok(h.events.includes(r));
  assert.ok(r.excerpts.includes(text));
  assert.ok(signal.length>0);
}
const scan=line=>extract([line],"10-Q")[0];
assert.equal(scan("The company expects solid results.").signal,"Conditional");
assert.equal(scan("If disclosure controls and procedures were not effective because of material weaknesses.").signal,"Check qualification");
assert.equal(scan("Our internal control over financial reporting was not effective due to the identification of material weaknesses.").signal,"Negative wording");
assert.equal(scan("The OCC supervisory agreement has not expired.").cue,"Disposition uncertain");
assert.equal(scan("The OCC supervisory agreement will remain in force until terminated.").cue,"Disposition uncertain");
assert.equal(scan("The OCC supervisory agreement expired.").cue,"Termination language");
assert.equal(scan("Employees were separated into conference rooms."),undefined);
assert.equal(scan("We notified 25 employees about the new policy."),undefined);
assert.equal(scan("We did not notify employees of the change."),undefined);
assert.throws(()=>asof("2023-02-29"),/cutoff/);
assert.throws(()=>asof(undefined,data,[]),/disclosure/);
for(const mutate of [
  d=>d[1].period=d[1].filed,d=>d.splice(1,1),d=>d.splice(0,1),d=>d.splice(3,1),
  d=>d[0].cik=d[7].cik,d=>d[2].prior=d[3].accession,d=>d[5].prior=d[3].accession,
  d=>d[6].actions[0][2]="2019-09-30",d=>d[4].actions[0][0]="fed",d=>d[4].actions[0][2]="2016-12-22",
  d=>d[5].actions[0][2]="2018-02-29",d=>d[6].actions=[],d=>d[5].key="constructor",d=>d[8].excerpts=[""],
  d=>d[10].prior=d[7].accession,d=>d[10].workforce.notified=100,d=>d[10].workforce.notice="2026-12-15",
  d=>d[9].workforce.headcount=500,d=>d[9].costs.q2[0]=1501,d=>d[9].costs.q3[1]++,
  d=>d[10].costs.remainder=0,d=>d[10].costs.unit="USD",d=>d[10].workforce.percent=23,
  d=>d[10].workforce.separated="21",d=>d[10].period="2026-12-10",d=>d[10].document="unknown.htm"
]) {
  const copy=JSON.parse(source);
  mutate(copy);
  assert.throws(()=>asof(undefined,copy),/disclosure|duplicate/);
}
console.log("SEC revised disclosures, workforce counts, controls language and separate agency timelines passed");
