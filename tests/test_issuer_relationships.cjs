const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const src=fs.readFileSync("research/terminal.js","utf8");
const raw=fs.readFileSync("research/issuer_relationships.json","utf8");
const read=vm.runInNewContext(src.slice(src.indexOf("function filedRecords("),
  src.indexOf("function mountIssuerRelationships("))+";issuerRelationships");
const shell=fs.readFileSync("research/terminal_shell.js","utf8");
const find=vm.runInNewContext(shell+";q=>matchResearchDestination(researchDestinations(),q)");
for(const q of ["competitors","auditor history","subsidiaries","ventures"])
  assert.ok(find(q).some(d=>d.panel==="disclosure-pairs" && d.route==="identity"));

const day="2026-12-20",records=JSON.parse(raw);
const at=d=>read(records,day,d);
assert.equal(at("2017-05-22").length,0);
assert.equal(read(records,"2017-05-23","2017-05-23").length,0);
const [change]=at("2017-05-23");
assert.equal(change.period,"2017-05-18");
assert.equal(change.events[0][2],"Ernst & Young LLP");
assert.equal(change.events[1][0],"2017-05-22");
assert.equal(change.events[1][1],"Engagement");
assert.equal(change.source,"https://www.sec.gov/Archives/edgar/data/1490281/000149028117000081/form8-kxauditorchange.htm");
assert.equal(at("2018-02-13").length,1);
const [signed]=at("2018-02-14");
assert.equal(signed.events[0][0],"2018-02-14");
assert.equal(signed.events[0][2],"Deloitte & Touche LLP");
assert.equal(signed.since,2017);
assert.equal(signed.engagement.index,change.index);
assert.equal(at("2025-02-13").length,2);
const [first]=at("2025-02-14");
assert.equal(first.named,32);
assert.equal(first.total,553);
assert.equal(first.domestic,339);
assert.equal(first.foreign,214);
assert.equal(first.previous,undefined);
assert.equal(first.direct,"Prologis, L.P.");
assert.equal(at("2026-02-02").length,3);
const [pep]=at("2026-02-03");
assert.equal(pep.other,null);
assert.equal(pep.cik,"0000077476");
assert.equal(pep.period,"2025-12-27");
assert.equal(at("2026-02-12").length,4);
assert.equal(at("2026-02-13").length,6);
const list=at("2026-02-20");
assert.equal(list.length,7);
const [ko]=list;
assert.equal(ko.period,"2025-12-31");
assert.equal(ko.other.cik,pep.cik);
assert.equal(ko.other.source,pep.source);
assert.match(ko.index,/0001628280-26-010047-index.htm$/);
assert.equal(list.find(x=>x.cik===pep.cik).other.source,ko.source);
const current=list.find(x=>x.kind==="subsidiaries");
assert.equal(current.named,32);
assert.equal(current.total,583);
assert.equal(current.domestic-current.previous.domestic,34);
assert.equal(current.foreign-current.previous.foreign,-4);
assert.equal(current.total-first.total,30);
assert.equal(current.previous.filed,first.filed);
assert.equal(current.entities.find(e=>e[0]==="PLD International Holding L.P.")[3],185);
const note=list.find(x=>x.kind==="ventures");
assert.match(note.source,/000119312526051453\/R17.htm$/);
assert.equal(note.interests.length,10);
assert.equal(note.interests[0].points,1.4);
assert.equal(note.interests[1].points,0);
assert.equal(note.interests[8].points,null);
assert.equal(note.interests[8].old,null);
assert.equal(note.interests[8].amount,72314);
assert.equal(note.total[0],9274762);
assert.equal(note.total[1],10263233);
assert.equal(note.interests.reduce((s,e)=>s+e.amount,0),10263233);
for(const d of ["","2026-02-30","2026-12-21"]) assert.throws(()=>at(d));
assert.throws(()=>read(null,day,day));
assert.throws(()=>read(records.concat(records[0]),day,day));
for(const corrupt of [
  r=>r[0].competitor=r[0].cik, r=>r[0].period="2025-02-29", r=>r[0].cik="0000000000",
  r=>r[2].events[1][0]="2017-05-29", r=>r[2].events.reverse(), r=>r[3].since=2018,
  r=>r[4].entities.push(r[4].entities[0]), r=>r[4].domestic=-1, r=>r[4].entities[0][3]=1.5,
  r=>r[5].document="../unsafe.htm",r=>r[5].kind="unknown",r=>r[6].unit="USD",
  r=>r[6].ventures[1][1]=101, r=>r[6].total[0]++,r=>r[6].ventures[8][1]=0,
  r=>r[6].ventures.splice(0,1),r=>r[6].prior=r[6].period,
]) {
  const rows=JSON.parse(raw);
  corrupt(rows);
  assert.throws(()=>read(rows,day,day));
}
const edited=JSON.parse(raw);
edited[2].events[1][2]="Unverified firm";
assert.equal(read(edited,day,"2018-02-14")[0].engagement,undefined);

// Neither a same-year mismatch nor a replacement receipt can pair the companies.
for(const alter of [
  rows=>rows[0].period="2025-01-01", rows=>rows[1].period="2025-01-01",
  rows=>rows[1].accession="0000077476-26-000008", rows=>delete rows[0].comparison,
  rows=>rows[1].filed="2026-02-21",
]) {
  const rows=JSON.parse(raw);
  alter(rows);
  assert.equal(read(rows,day,day).filter(x=>x.kind==="competition" && x.other).length,0);
}
const reordered=read([...records].reverse(),day,day);
assert.equal(reordered.find(r=>r.cik===pep.cik).other.accession,ko.accession);
assert.equal(reordered.find(r=>r.since).engagement.filed,change.filed);
assert.equal(read([records[0]],day,day)[0].other,null);
assert.doesNotMatch(JSON.stringify(at("2026-02-19")),/0001628280-26-010047/);
const zero=JSON.parse(raw);
zero[4].foreign=0;
assert.equal(read(zero,day,"2025-02-14")[0].total,339);

assert.equal(ko.comparisonIssue,null);
assert.equal(pep.comparisonIssue,null);
for (const change of [{period:"2025-10-01"},{otherPeriod:"2025-12-30"},{earlierFiling:"0000077476-26-000008"}]) {
  const rows=JSON.parse(raw);
  Object.assign(rows[0].comparison,change);
  const filing=read(rows,day,day).find(r=>r.cik===ko.cik);
  assert.match(filing.comparisonIssue,/Comparison withheld/);
  assert.equal(filing.other,null);
  assert.equal(filing.comparison,undefined);
  assert.equal(filing.source,ko.source);
  assert.equal(rows[0].comparison.earlierFiling,change.earlierFiling||pep.accession);
}
const withoutReference=JSON.parse(raw);
delete withoutReference[0].comparison;
assert.equal(read(withoutReference,day,day)[0].comparisonIssue,null);
assert.match(read([records[0]],day,day)[0].comparisonIssue,/referenced earlier filing/);
