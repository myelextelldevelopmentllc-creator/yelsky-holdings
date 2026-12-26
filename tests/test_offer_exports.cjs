"use strict";
const {test}=require("node:test"), assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const js=fs.readFileSync("research/terminal.js","utf8");
const {events,proceeds,clauses}=vm.runInNewContext(js.slice(js.indexOf("function filedRecords("),
  js.indexOf("function mountFilingLanguages("))+
  ";({events:publicOfferCSV,proceeds:publicProceedsCSV,clauses:filingLanguageCSV})");
const offer=JSON.parse(fs.readFileSync("research/offer_receipts.json","utf8"));
const pair=JSON.parse(fs.readFileSync("research/filing_language_sources.json","utf8"));
const end="2026-12-25";
function read([head,...lines]) {
  assert.equal(new Set(head).size,head.length);
  return Array.from(lines,line=>{
    assert.equal(line.length,head.length);
    for(const cell of line) if(typeof cell==="string") assert.doesNotMatch(cell,/^\s*[=+@-]|[\r\n\t]/);
    return Object.fromEntries(head.map((name,i)=>[name,line[i]]));
  });
}
test("all thirteen source rows have the correct event, issuer, fiscal link and filing window",()=>{
  const ids={sigilon:"0001821323",sequans:"0001383395",tenaya:"0001858848",gvi:"0001021444"};
  for(const r of offer) {
    const [row]=read(events(offer,end,r.filed,r.deal,r.filed,r.step));
    assert.equal(row.Accession,r.accession);
    assert.equal(row["Filer CIK"],r.cik);
    assert.equal(row["Target or issuer CIK"],ids[r.deal]);
    assert.equal(row["Event date or month"],r.event_date);
    const root="https://www.sec.gov/Archives/edgar/data/"+Number(r.cik)+"/"+r.accession.replaceAll("-","")+"/";
    assert.equal(row["SEC document"],root+r.document);
    assert.equal(row["SEC index"],root+r.accession+"-index.htm");
    assert.throws(()=>events(offer,r.filed,r.filed,r.deal,r.filed,r.step));
  }
  const window=read(events(offer,end,"2023-08-10","sigilon","2023-07-18"));
  assert.deepEqual(window.map(r=>r.Event),["Amendment 1","Amendment 2","Final result"]);
  assert.equal(window[2]["Shares tendered and not withdrawn"],1718493);
  assert.equal(window[2]["Combined % outstanding"],76.61);
  assert.match(window[2]["Outcome as filed"],/expected/);
  assert.ok(window.every(r=>r["Filer CIK"]==="0000059478" && r.Purchaser==="Shenandoah Acquisition Corporation"));
  assert.throws(()=>events(offer,end,"2023-08-10","sigilon","","Completion"));
});

test("withdrawal rights remain distinct from bid termination and a merger closing",()=>{
  const [open,amend,ended]=read(events(offer,end,end,"sequans"));
  assert.equal(open.Purchaser,"Renesas Electronics Europe GmbH");
  assert.equal(open["Purchaser parent"],"Renesas Electronics Corporation");
  assert.equal(open["USD per ADS"],"3.03");
  assert.equal(open["USD per share"],"0.7575");
  assert.match(amend["Holder withdrawal"],/before expiry/i);
  assert.equal(amend["Outcome as filed"],undefined);
  assert.equal(ended["Event date or month"],"2024-02-22");
  assert.equal(ended.Filed,"2024-02-23");
  assert.match(ended["Outcome as filed"],/terminated/);
  assert.throws(()=>proceeds(offer,end,end,"sequans"));
  const [done]=read(events(offer,end,end,"sigilon","","Completion"));
  assert.equal(done.Role,"Target");
  assert.equal(done.Filer,done["Target or issuer"]);
});

test("prospectus and actual values preserve price bases, rounding, timing and both source links",()=>{
  const initial=read(proceeds(offer,end,"2024-03-17","tenaya"));
  assert.deepEqual(initial.map(r=>r.USD),[49998002,3000013,46997989,46500000]);
  const all=read(proceeds(offer,end,"2024-03-18","tenaya"));
  const actual=all.filter(r=>r.Measure==="Net proceeds");
  assert.equal(actual.length,1);
  assert.equal(actual[0].USD,46500000);
  assert.equal(actual[0]["Event dates or months"],"2024-02 | 2024-02-12");
  assert.match(actual[0]["SEC documents"],/tnya-ex99_1\.htm.*R10\.htm/);
  assert.equal(all.at(-1).Measure,"Estimate less reported");
  assert.equal(all.at(-1).USD,0);
  assert.equal(all.filter(r=>r.Measure.startsWith("Net less")).length,0);
});

test("private use totals do not double count reconfirmed or reinvested bridge proceeds",()=>{
  const prior=read(proceeds(offer,end,"2007-03-28","gvi"));
  assert.equal(prior.at(-1).USD,1150000);
  assert.equal(prior.find(x=>x.Measure==="Revolving debt")["Reported use USD"],null);
  assert.ok(!prior.some(x=>x.Measure==="Net less itemized uses"));
  const full=read(proceeds(offer,end,"2007-03-29","gvi"));
  assert.deepEqual(full.slice(-2).map(r=>r.USD),[15850000,15650000]);
  assert.equal(full.find(x=>x.Measure==="Bridge principal reinvested").USD,600000);
  const repurchase=full.find(x=>x.Measure==="Share repurchase");
  assert.equal(repurchase["Intended less reported USD"],0);
  assert.match(repurchase.Accessions,/022861.*015238/);
});

test("filed bilingual anchors carry both languages, counterparties, dates, conflict basis and source",()=>{
  const [bit,sen]=pair;
  const old=read(clauses(pair,end,"2017-04-28",bit.accession));
  assert.equal(old.length,5);
  assert.equal(old[0]["Chinese opening date or year"],"2006");
  assert.equal(old[0]["Effective under clause 5.1 if dates agree"],null);
  const [r]=read(clauses(pair,end,end,sen.accession,"§13 · Conflict"));
  assert.equal(r["Source of English"],"Issuer-filed English");
  assert.equal(r["Conflict language"],"Chinese");
  assert.equal(r["Party A Chinese"],sen.party_a[0]);
  assert.equal(r["Party B English"],sen.party_b[1]);
  for(const lang of ["Chinese","English"])
    assert.equal(decodeURIComponent(r[lang+" link"].split("#:~:text=")[1]),r[lang+" anchor"]);
  assert.throws(()=>clauses(pair,end,"2017-10-29",sen.accession));
  assert.throws(()=>clauses(pair,end,end,bit.accession,"Missing"));
});

test("exports recheck source data and reject missing selections, malformed dates and untrusted fields",()=>{
  for(const bad of [null,undefined,"","2026-12-26","2024-02-30","2024-01-04T00:00:00Z",{}]) {
    assert.throws(()=>events(offer,end,bad,"gvi"));
    assert.throws(()=>proceeds(offer,end,bad,"gvi"));
    assert.throws(()=>clauses(pair,end,bad,pair[0].accession));
  }
  for(const bad of ["2024-02-30","2026-12-26","2023-1-01",null])
    assert.throws(()=>events(offer,end,end,"gvi",bad));
  const changed=JSON.parse(JSON.stringify(offer));
  changed[0].uses[0][0]=" =unexpected";
  assert.throws(()=>events(changed,end,end,"gvi"));
  assert.throws(()=>proceeds(changed,end,end,"gvi"));
  const badPair=JSON.parse(JSON.stringify(pair));
  badPair[0].anchors[2][3]="+unexpected";
  assert.throws(()=>clauses(badPair,end,end,pair[0].accession));
  assert.throws(()=>events(offer,end,end,"constructor"));
});
