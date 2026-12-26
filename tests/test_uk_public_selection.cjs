"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"), vm=require("node:vm");
const source=fs.readFileSync("research/uk_screen.js","utf8");
function screen(time="2026-12-26T12:00:00Z") {
  class Clock extends Date { static now() { return Date.parse(time); } }
  return vm.runInNewContext(source+";UKScreen",{Date:Clock,Intl});
}
const uk=screen();
const earlier="2026-12-20", latest="2026-12-26";
const plain=x=>JSON.parse(JSON.stringify(x));

test("a selection must be known by both the report date and the UK calendar",()=>{
  for(const cutoff of [undefined,null,[],{},false,"","no date","2026-02-29","2026-12-26T01:00Z","2026-12-19"]) {
    assert.equal(uk.reviewedCompanies(cutoff),null);
    assert.equal(uk.companyReviews(cutoff).length,0);
  }
  assert.deepEqual([...uk.companyReviews(latest)],[earlier,latest]);
  const first=uk.reviewedCompanies(earlier);
  assert.deepEqual(uk.reviewedCompanies("2026-12-25"),first);
  assert.deepEqual(plain(screen("2026-12-25T23:59:59Z").reviewedCompanies(latest)),plain(first));
  assert.equal(screen("2026-12-19T23:59:59Z").reviewedCompanies(latest),null);
  assert.deepEqual(uk.reviewedCompanies("2027-02-01"),uk.reviewedCompanies(latest));
  assert.equal(first.excluded.length,0);
  assert.deepEqual(first.rows.map(c=>c.id).join(","),"08375332,03070191");
  assert.ok(first.rows.every(c=>c.asOf===earlier && !uk.incomplete(c)));
  assert.doesNotMatch(JSON.stringify(first),/TESCO|SC334748|NI656008|2026-12-26/);
});

test("Companies House profiles, eligibility, event dates and filing evidence",()=>{
  const {date,rows,excluded}=uk.reviewedCompanies(latest);
  assert.equal(date,latest);
  assert.deepEqual(plain(excluded),[{id:"00445790",name:"TESCO PLC",type:"Public limited company"}]);
  const profiles=[
    ["08375332","PINK SINK LTD","2013-01-25","68209","2026-03-31","2026-06-19"],
    ["03070191","MOORLAND SITE SECURITY LIMITED","1995-06-20","82990","2026-01-31","2026-07-07"],
    ["00243011","TESCO HOLDINGS LIMITED","1929-10-16","70100","2026-02-28","2026-10-26"],
    ["SC259206","THE SCOTTISH SPORTS ASSOCIATION","2003-11-13","93199","2026-03-31",""],
    ["SC334748","SCOTTISH ORIENTEERING ASSOCIATION","2007-12-02","93199","2025-12-31",""],
    ["SC886053","AERO GROUND ROBOTICS LTD","2026-04-13","72190","",""],
    ["NI026853","ASSET MANAGEMENT (NI) LIMITED","1992-09-08","68320","2025-09-30",""],
    ["NI033057","ULSTER-NET (NI) LIMITED","1997-10-08","62090","2026-03-31",""],
    ["NI656008","NORTHERN NANO LIMITED","2018-09-28","20301","2022-09-30",""]
  ];
  assert.deepEqual(plain(rows.map(c=>[c.id,c.name,c.formed,c.sic.join(","),c.accounts,c.filed])),profiles);
  assert.equal(new Set(rows.map(c=>c.id)).size,9);
  for(const c of rows) {
    assert.equal(c.asOf,latest);
    assert.equal(c.source,"Companies House");
    assert.equal(c.status,c.id==="NI656008"?"dissolved":"active");
    assert.equal(c.dissolved,c.id==="NI656008"?"2024-03-12":"");
    assert.equal(c.form,c.sic[0]==="93199"?"Private guarantee · exempt":"Private limited");
    assert.equal(c.jurisdiction,c.id.startsWith("SC")?"scotland":
      c.id.startsWith("NI")?"northern ireland":"england & wales");
    assert.equal(uk.officialLink(c.id),"https://find-and-update.company-information.service.gov.uk/company/"+c.id);
    assert.ok(!c.accounts || (c.formed<=c.accounts && c.accounts<=(c.dissolved||latest)));
    assert.ok(!c.filed || (c.accounts && c.accounts<=c.filed && c.filed<=latest));
  }
  // The first accounts period ending in 2027 is not a reported period.
  assert.equal(rows.filter(c=>!c.accounts).length,1);
  assert.equal(rows.filter(c=>c.filed).length,3);
  assert.doesNotMatch(JSON.stringify({rows,excluded}),/2027-|address|charge|officer|director|holder|party|score|rank|price|device/i);
});

test("filters intersect, public forms stay out and the selection is isolated",()=>{
  const {rows}=uk.reviewedCompanies(latest);
  const ids=filters=>uk.filter(rows,filters).map(c=>c.id).join(",");
  assert.equal(ids({query:"tesCo"}),"00243011");
  assert.equal(ids({query:"00445790"}),"");
  assert.equal(ids({age:"new",jurisdiction:"scotland"}),"SC886053");
  assert.equal(ids({form:"Private guarantee · exempt",sic:"931",age:"older",status:"active",
    jurisdiction:"scotland"}),"SC259206,SC334748");
  assert.equal(ids({age:"mature",sic:"20301",status:"dissolved",query:"ni656008"}),"NI656008");
  assert.equal(ids({status:"active",sic:"20301"}),"");
  assert.equal(ids({missing:true,jurisdiction:"northern ireland"}),"NI026853,NI033057,NI656008");
  assert.equal(ids({missing:true,jurisdiction:"england & wales"}),"");
  const events=uk.events(uk.filter(rows,{status:"dissolved"}));
  assert.deepEqual(plain(events),[{year:"2024",formed:0,dissolved:1},{year:"2018",formed:1,dissolved:0}]);
  assert.equal(uk.events(rows).reduce((sum,year)=>sum+year.formed,0),9);
  const local=uk.parse("CompanyNumber,CompanyName,CompanyCategory\nSC259206,Local only,ltd",latest);
  local.rows[0].name="Local update";
  rows[0].name="Test update";
  assert.equal(uk.reviewedCompanies(latest).rows[0].name,"PINK SINK LTD");
  assert.equal(uk.reviewedCompanies(latest).rows.find(c=>c.id==="SC259206").name,"THE SCOTTISH SPORTS ASSOCIATION");
  assert.equal(uk.publishedRegisters(latest)[0].name,"PINK SINK LTD");
});
