const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const test=require("node:test");
const cases=vm.runInNewContext(fs.readFileSync("research/model_suite.js","utf8")+";actionReviewCases");
const cutoff="2026-12-19";
function entry(form,n,day="2026-11-01") {
  return {form,accession:"0000123456-26-"+String(n).padStart(6,"0"),filing_date:day,primary_document:"test.htm"};
}
const row=(events,cik="1",ticker="TEST")=>({cik,ticker,name:"Example",event_evidence:events});
const base=entry("S-4",1), amendment=entry("S-4/A",2,"2026-11-03"), context=entry("8-K",3,"2026-11-04");
const read=(rows,before=cutoff)=>cases(rows,cutoff,before);

test("group exact issuer and accession across classes, never group transactions",()=>{
  const rows=[row([base,amendment,context]),row([amendment,base],"0000000001","TEST.B"),row([base],"2")];
  const original=structuredClone(rows);
  const {issuers}=read(rows);
  assert.equal(issuers.length,2);
  const i=issuers[0];
  assert.equal(i.cik,"0000000001");
  assert.equal(i.symbols.join(" "),"TEST TEST.B");
  assert.equal(i.latest,amendment.filing_date);
  assert.equal(i.candidates.length,2);
  assert.equal(i.filings.length,3);
  assert.equal(i.candidates[0].earlier,1);
  assert.equal(i.gaps,0);
  assert.equal(i.candidates[0].url,"https://www.sec.gov/Archives/edgar/data/1/000012345626000002/0000123456-26-000002-index.htm");
  assert.equal(issuers[1].candidates[0].url.includes("/data/2/"),true);
  for(const k of ["deal","event","status","effective","ratio","terms","parent","completed"])
    assert.ok(!Object.hasOwn(i.candidates[0],k));
  assert.deepEqual(rows,original);
});

test("current reports and ownership filings alone never establish a candidate",()=>{
  const forms=["8-K","8-K/A","SC 13D","SC 13D/A","10-Q","425/A","S-4/A/A","DEFM14A?"];
  assert.equal(read([row(forms.map((form,i)=>entry(form,i+1)))]).issuers.length,0);
  const combo=read([row([context,entry("425",4),entry("DEFM14A",5),entry("13E-3",6)])]).issuers[0];
  assert.equal(combo.candidates.length,3);
  assert.equal(combo.amendments,0);
});

test("amendment without an earlier same-form filing remains unresolved",()=>{
  const i=read([row([amendment,entry("S-4",3,amendment.filing_date),entry("S-4",4,"2026-11-05"),
    entry("DEFM14A",5),entry("DEFM14A/A",6,"2026-11-03"),entry("13E-3/A",7)])]).issuers[0];
  assert.equal(i.amendments,3);
  assert.equal(i.gaps,2);
  assert.equal(i.candidates.find(r=>r.form==="S-4/A").earlier,0);
  assert.equal(i.candidates.find(r=>r.form==="DEFM14A/A").earlier,1);
});

test("calendar validation, retained window and exclusive cutoff",()=>{
  const data=[row([base,amendment,entry("425",5,"2026-09-19"),entry("425",6,"2026-09-20"),entry("425",7,cutoff)])];
  assert.equal(read(data).start,"2026-09-20");
  assert.equal(read(data).issuers[0].filings.length,3);
  assert.equal(read(data,"2026-11-03").issuers[0].amendments,0);
  assert.equal(read(data,"2026-11-01").issuers[0].filings.length,1);
  for (const bad of ["",null,"2026-02-29","2026-12-32","2026-12-20","2026-09-20"]) assert.throws(()=>read(data,bad));
});

test("conflicting revisions stay excluded in either order, future copies cannot suppress a receipt",()=>{
  for (const copy of [{...base,form:"425"},{...base,filing_date:"2026-11-02"},{...base,primary_document:"other.htm"}]) {
    for (const rows of [[row([base]),row([copy,base])],[row([copy]),row([base])]]) {
      const r=read(rows);
      assert.equal(r.conflicts,1);
      assert.equal(r.issuers.length,0);
    }
  }
  assert.equal(read([row([base,{...base,filing_date:cutoff}])]).issuers.length,1);
});

test("reject malformed identifiers and isolate document names from official links",()=>{
  const events=[{...base,filing_date:"2026-11-31"},entry("S-4",0),{...base,accession:"0000000000-26-000012"},
    {...base,accession:"bad"},null];
  const r=read([row(events),row([base],"0"),row([base],"issuer")]);
  assert.equal(r.issuers.length,0);
  assert.equal(r.rejected,7);
  const hostile={...base,primary_document:"https://invalid.example/test",url:"https://invalid.example/"};
  const [safe]=read([row([hostile])]).issuers[0].filings;
  assert.equal(safe.doc,null);
  assert.ok(safe.url.startsWith("https://www.sec.gov/Archives/edgar/data/1/"));
});
