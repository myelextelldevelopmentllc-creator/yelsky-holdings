const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const api = vm.runInNewContext(readFileSync("research/identity_review.js","utf8") +
  ";({nyseIssuerEvents,nyseIssuerCSV})");
const asOf="2026-12-25";
const events = (change={}) => JSON.parse(JSON.stringify(api.nyseIssuerEvents({
  asOf, filedBefore:asOf, through:asOf, ...change
})));
const pick = (rows, key) => rows.find(r=>r.id===key);

test("two symbols are reassigned but the intervening succession keeps both the symbol and SEC number",()=>{
  const rows=events();
  const old=pick(rows,"old-aa"), first=pick(rows,"arconic-pa"), next=pick(rows,"arconic-de"),
    alcoa=pick(rows,"new-aa"), split=pick(rows,"new-arnc"), howmet=pick(rows,"howmet");
  assert.equal(old.symbol,alcoa.symbol);
  assert.equal(old.cik,"0000004281");
  assert.equal(alcoa.cik,"0001675149");
  assert.equal(old.party,first.party);
  assert.equal(first.cik,next.cik);
  assert.equal(first.symbol,next.symbol);
  assert.notEqual(first.party,next.party);
  assert.notEqual(first.instrument,next.instrument);
  assert.equal(next.instrument,howmet.instrument);
  assert.equal(next.symbol,split.symbol);
  assert.notEqual(next.cik,split.cik);
  assert.equal(split.cik,"0001790982");
  assert.equal(howmet.symbol,"HWM");
  const rename=pick(rows,"rename-howmet");
  assert.equal(rename.event,"2020-03-31");
  assert.equal(rename.symbol,null);
  assert.equal(rename.party,howmet.party);
  assert.equal(howmet.event,"2020-04-01");
  assert.equal(pick(events({filedBefore:"2020-04-06"}),"rename-howmet"),undefined);
  assert.equal(pick(rows,"rename").event,"2016-10-31");
  assert.equal(first.event,"2016-11-01");
  assert.equal(next.event,"2017-12-31");
  assert.equal(next.filed,"2018-02-26");
  assert.equal(next.acceptedET,"2018-02-23 17:34:24");
  assert.ok(events({query:"4281"}).every(r=>r.cik===old.cik));
  assert.ok(events({query:" ARnc "}).every(r=>r.symbol==="ARNC"));
  assert.ok(events({query:"AA"}).every(r=>r.symbol==="AA"));
  assert.equal(events({query:"A"}).length,0);
  assert.equal(events({query:"0000876661"}).length,0);
});

test("scheduled distributions stay separate from filed outcomes and exchange notices",()=>{
  const planned=events({filedBefore:"2016-11-01"});
  assert.equal(planned.length,1);
  assert.equal(planned[0].scheduled,"2016-11-01");
  assert.equal(planned[0].received,null);
  assert.equal(planned[0].held,null);
  assert.equal(events({filedBefore:"2018-02-26"}).some(r=>r.id==="arconic-de"),false);
  const partial=events({filedBefore:"2020-04-04"});
  assert.ok(pick(partial,"new-arnc"));
  assert.equal(pick(partial,"howmet"),undefined);
  const rows=events();
  assert.deepEqual(["new-aa","arconic-de","new-arnc"].map(key=>{
    const r=pick(rows,key); return [r.received,r.held,r.record,r.basis];
  }),[[1,3,"2016-10-20","Spin-off"],[1,1,null,"Conversion"],[1,4,"2020-03-19","Spin-off"]]);
  const merger=pick(rows,"merger"), notice=pick(rows,"notice");
  assert.equal(merger.cash,30);
  assert.equal(merger.currency,"USD");
  assert.equal(merger.cik,merger.filer);
  assert.equal(notice.cash,null);
  assert.equal(notice.suspended,"2023-08-18");
  assert.equal(notice.scheduled,"2023-08-29");
  assert.equal(notice.exhibit,"https://www.sec.gov/Archives/edgar/data/876661/000087666123000671/ruleprovisionnotice.htm");
  assert.equal(notice.cik,"0001790982");
  assert.equal(notice.filer,"0000876661");
  assert.equal(notice.index,"https://www.sec.gov/Archives/edgar/data/876661/000087666123000671/0000876661-23-000671-index.htm");
  assert.ok(notice.primary.endsWith("/primary_doc.xml"));
  assert.match(notice.detail,/effective date.*unknown/i);
  assert.equal(events({kind:"notice",filedBefore:"2023-08-18"}).length,0);
  assert.equal(events({kind:"notice",filedBefore:"2023-08-19"}).length,1);
  const [header,row]=api.nyseIssuerCSV({asOf,through:"2023-08-18",filedBefore:"2023-08-19",kind:"notice"});
  assert.equal(row[header.indexOf("Trading suspended")],"2023-08-18");
  assert.equal(row[header.indexOf("Scheduled day")],"2023-08-29");
  assert.equal(row[header.indexOf("Cash per eligible share")],null);
});

test("SEC archive binds filer, filing and primary document. Every dated boundary is independent",()=>{
  const rows=events();
  assert.equal(new Set(rows.map(x=>x.id)).size,rows.length);
  assert.equal(new Set(rows.map(x=>x.accession)).size,10);
  assert.equal(new Set(rows.map(x=>x.party)).size,4);
  for(const r of rows){
    const prefix="https://www.sec.gov/Archives/edgar/data/"+Number(r.filer)+"/"+r.accession.replaceAll("-","")+"/";
    assert.equal(r.index,prefix+r.accession+"-index.htm");
    for(const url of [r.primary,r.exhibit].filter(Boolean)){
      assert.ok(url.startsWith(prefix));
      assert.match(url.slice(prefix.length),/^[\w.-]+\.(htm|xml)$/);
    }
    const advance=(value,n)=>new Date(Date.parse(value)+86400000*n).toISOString().slice(0,10);
    assert.equal(pick(events({filedBefore:r.filed}),r.id),undefined);
    assert.deepEqual(pick(events({filedBefore:advance(r.filed,1)}),r.id),r);
    assert.equal(pick(events({through:advance(r.event,-1)}),r.id),undefined);
    assert.deepEqual(pick(events({through:r.event}),r.id),r);
    assert.equal(pick(events({knownThrough:"2026-12-25"}),r.id),undefined);
    assert.deepEqual(pick(events({knownThrough:"2026-12-26"}),r.id),r);
    assert.equal(pick(events({asOf:r.filed,filedBefore:r.filed,through:r.filed}),r.id),undefined);
  }
});

test("reject malformed dates and unsupported modes, with no mutation of public evidence",()=>{
  for(const key of ["asOf","filedBefore","through","knownThrough"])
    for(const day of ["","2023-02-29","2020-2-3",null,123,{},[]])
      assert.throws(()=>events({[key]:day}));
  for(const row of [{filedBefore:"2026-12-26"},{through:"2027-01-01"},{kind:"live"},
      {query:"00000000000"},{query:"0"},{query:["AA"]},{query:"AA OR *"},{query:"=1+1"}])
    assert.throws(()=>events(row));
  const first=api.nyseIssuerEvents({asOf,through:asOf,filedBefore:asOf});
  first[0].primary="https://example.invalid";
  assert.notEqual(events()[0].primary,first[0].primary);
});

test("event CSV reflects the same filter, terms, dates and links as the table",()=>{
  const options={asOf,through:"2020-04-01",filedBefore:"2020-04-04",query:"ARNC",knownThrough:"2026-12-26"};
  const rows=events(options),[header,...csv]=api.nyseIssuerCSV(options);
  assert.equal(csv.length,rows.length);
  assert.equal(new Set(header).size,header.length);
  rows.forEach((r,i)=>{
    assert.equal(csv[i].length,header.length);
    for(const [col,value] of Object.entries({"Event day":r.event,"Filing date":r.filed,"Issuer CIK":r.cik,"Filed before":options.filedBefore,
        "Recorded through":options.knownThrough,"Instrument key":r.instrument,"SEC index":r.index,"Source":r.primary,
        "Exhibit":r.exhibit,"Received":r.received,"Per shares held":r.held}))
      assert.equal(csv[i][header.indexOf(col)],value,col);
  });
  assert.throws(()=>api.nyseIssuerCSV({...options,through:""}));
  assert.equal(api.nyseIssuerCSV({...options,query:"XYZ"}).length,1);
});
