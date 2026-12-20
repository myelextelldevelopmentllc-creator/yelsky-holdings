const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const read=name=>fs.readFileSync("research/"+name,"utf8");
const src=read("terminal.js"),brain=read("brain.js");
const {history,corpus,retrieve}=vm.runInNewContext([
  src.slice(src.indexOf("function filedRecords("),src.indexOf("function documentLink(")),
  read("fmp_research.js"),
  brain.slice(brain.indexOf("function validBrainReviewDate("),brain.indexOf("function initBrainSearchScope(")),
  "({history:filingEventHistory,corpus:brainFiledEvidence,retrieve:brainConceptRetrieve})"
].join("\n"));
const data=read("filing_events.json"),records=JSON.parse(data),asOf="2026-12-20";
const review=d=>history(records,asOf,d);
const snapshot={as_of:asOf,filing_events:records};
const ask=(q,d=asOf)=>retrieve(q,corpus(snapshot,null,q,d),d);
assert.equal(history(records,"2021-07-09","2021-07-09").length,0);
const [original]=review("2021-07-09");
assert.equal(original.corrected,undefined);
assert.equal(original.period,"2021-07-07");
assert.equal(original.day,"2021-06-28");
assert.equal(original.effective,"2021-07-26");
assert.match(original.detail,/Executive Officer/);
assert.equal(ask("Franco Valle","2021-07-12")[0].passage.document_id,original.accession);
const [prior,revision]=review("2021-07-12");
assert.equal(prior.corrected.accession,revision.accession);
assert.equal(revision.link,"correction");
assert.equal(revision.prior.accession,original.accession);
assert.equal(revision.effective,original.effective);
assert.match(revision.detail,/Chief Financial Officer/);
assert.equal(revision.index,"https://www.sec.gov/Archives/edgar/data/1840439/000119312521213137/0001193125-21-213137-index.htm");
assert.match(revision.passage,/d134421d8ka.htm#:~:text=incorrectly%20stated$/);
assert.equal(ask("Franco Valle").length,1);
assert.equal(ask("Franco Valle")[0].passage.document_id,revision.accession);
assert.equal(ask("Who was Biomea CFO?","2021-07-12").length,0);
assert.equal(ask("Who was Biomea CFO?","2021-07-13").length,1);
assert.equal(ask("Lucira bankruptcy","2023-09-25").length,0);
assert.equal(ask("Lucira bankruptcy","2023-09-26")[0].passage.document_id,"0001193125-23-241312");
const all=review(asOf);
assert.equal(all.length,11);
assert.equal(all.filter(r=>r.type==="Management").length,6);
assert.equal(all.filter(r=>r.type==="Chapter 11").length,4);
const [receiver]=all.filter(e=>e.type==="Receivership");
assert.equal(receiver.title,"Receiver requested");
assert.equal(receiver.effective,null);
assert.equal(receiver.item,"1.03");
assert.match(receiver.detail,/unconfirmed/);
assert.equal(ask("Lightning bankruptcy").length,0);
const legacy=all.filter(e=>e.cik==="0000870826");
assert.equal(legacy.length,4);
assert.equal(legacy[1].form,"8-K");
assert.equal(legacy[1].prior.accession,legacy[0].accession);
assert.equal(legacy[1].link,"follow-up");
assert.equal(legacy[2].prior.accession,legacy[1].accession);
assert.match(legacy[3].condition,/undetermined/);
assert.equal(legacy[3].effective,null);
const [neogen,committees]=all.slice(-2);
assert.equal(neogen.day,"2024-10-01");
assert.equal(neogen.effective,"2024-11-01");
assert.equal(neogen.corrected,undefined);
assert.equal(committees.day,null);
assert.equal(committees.link,"supplement");
assert.equal(committees.prior.accession,neogen.accession);
assert.match(committees.detail,/Governance and Sustainability/);
assert.equal(review("2024-12-16").length,10);
assert.equal(history([...records].reverse(),asOf,asOf)[0].corrected.accession,revision.accession);
assert.equal(ask("Thierry Bernard").length,2);
assert.equal(ask("James Alt resignation").length,0);
assert.throws(()=>review("2023-02-29"));
for(const bad of [r=>r[1].ref=null,r=>r[1].ref=r[2].accession,r=>r[1].form="8-K",
    r=>r[1].events[0].affected="Different person",r=>r[1].period="2021-07-08",
    r=>r[4].events[0].item="5.02",r=>r[5].events[0].day="2025-01-01",
    r=>r[6].events[1].effective="2024-03-01",r=>r[7].events[0].effective="2024-11-31",
    r=>r[7].events[0].anchor="",r=>r[8].cik="0000000001",
    r=>r[0].accession="not-a-receipt",r=>r.push(r[3]),r=>r.splice(0,1)]) {
  const rows=JSON.parse(data);
  bad(rows);
  assert.throws(()=>history(rows,asOf,asOf));
}

for (const change of [{effective:"2021-06-01"}, {day:null},
    {corrected:{accession:revision.accession}}, {prior:{filed:"2021-06-01"}}]) {
  const rows=JSON.parse(data);
  Object.assign(rows[0].events[0],change);
  assert.throws(()=>history(rows,asOf,asOf),/event and its source lineage/);
}
const simultaneous=JSON.parse(data);
simultaneous[0].events[0].effective=simultaneous[0].events[0].day;
assert.equal(history(simultaneous,asOf,"2021-07-09")[0].effective,"2021-06-28");
const later=JSON.parse(data);
later[1].events[0].effective="2021-05-01";
assert.equal(history(later,asOf,"2021-07-10")[0].corrected,undefined);
assert.throws(()=>history(later,asOf,"2021-07-12"));
