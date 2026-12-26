"use strict";
const {test}=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"), vm=require("node:vm");
const src=fs.readFileSync("research/uk_screen.js","utf8");
const review="2026-12-26";
function make(date=review) {
  class Clock extends Date {static now(){return Date.parse(date+"T08:00:00Z");}}
  return vm.runInNewContext(src+";UKScreen",{Date:Clock,Intl});
}
const uk=make();
const evidence=()=>uk.establishmentEvidence(review);
const plain=x=>JSON.parse(JSON.stringify(x));

test("only dated Companies House observations enter the separate establishment view",()=>{
  for(const invalid of [null,[],{},undefined,1,"","2026-02-29","2026-12-25","2026-12-26T00:00:00Z"]) {
    assert.equal(uk.establishmentEvidence(invalid),null);
    assert.equal(uk.establishmentLinks(uk.establishmentEvidence(invalid)).length,0);
  }
  const older=make("2026-12-25");
  assert.equal(older.establishmentEvidence(review),null);
  assert.throws(()=>older.establishmentLinks(evidence()));
  assert.deepEqual(uk.establishmentEvidence("2027-01-10"),evidence());
  assert.equal(uk.officialLink("FC042172","ukestablishments"),
    "https://find-and-update.company-information.service.gov.uk/company/FC042172/ukestablishments");
  for(const number of ["00012345","FC12345","FC1234567","BR027290","FC12345A","fc042172","../files"])
    assert.throws(()=>uk.officialLink(number,"ukestablishments"));
  const rows=uk.establishmentLinks(evidence());
  assert.equal(rows.length,4);
  assert.equal(new Set(rows.map(r=>r.company)).size,3);
  assert.ok(rows.every(r=>r.reviewed===review));
  assert.deepEqual(plain(rows.map(r=>[r.company,r.id,r.country,r.number,r.first,r.opened,r.companyStatus,r.status])),[
    ["FC042172","BR027290","Switzerland","417447788","2018-01-01","2018-01-01","Active","Open"],
    ["FC005522","BR000818","United States",null,"1965-06-01","1965-06-01","Active","Closed"],
    ["FC005522","BR025038","United States",null,"1965-06-01","2022-10-14","Active","Open"],
    ["FC036868","BR021956","Guernsey","7436","2018-02-02","2018-02-02","Converted / Closed","Closed"]
  ]);
  const [cem,old,newer,waterford]=rows;
  assert.equal(cem.companyName,"CEM 10 SAGL");
  assert.equal(cem.name,"CEM 10 SAL");
  assert.equal(cem.registry,"Business Register Of Canton Tessin (Ch)");
  assert.equal(old.name,"THE BANK OF NEW YORK MELLON");
  assert.equal(newer.name,old.name);
  assert.equal(old.registry,"State Of New York");
  assert.equal(old.notice,null);
  assert.equal(old.profileClosed,null);
  assert.equal(waterford.profileClosed,"2026-05-21");
  assert.deepEqual(plain(waterford.notice),{form:"OSDS01",closure:"2026-05-05",filed:"2026-05-21"});
  assert.equal(uk.reviewedCompanies(review).rows.length,9);
  assert.doesNotMatch(JSON.stringify(uk.reviewedCompanies(review)),/BR027290|FC005522|BR021956/);
  assert.doesNotMatch(JSON.stringify([evidence(),rows]),/address|postcode|officer|director|shareholder|subsidiary|joint venture|owner|control|price|rank/i);
});

test("withhold mismatched numbers, conflicting listings and incoherent dates",()=>{
  for(const mutate of [
    x=>x.reviewed="2026-12-25",
    x=>x.companies.push(x.companies[0]),
    x=>x.companies[0].id="FC000000",
    x=>x.companies[1].listed[0][1]="Open",
    x=>x.companies[1].listed.push(["BR021956","Closed"]),
    x=>x.companies[1].listed.pop(),
    x=>x.companies[1].first="1965-06-02",
    x=>x.companies[0].closed="2026-05-21",
    x=>x.companies[2].closed="2026-12-27",
    x=>x.companies[2].closed="2018-01-01",
    x=>x.companies[2].status="Dissolved",
    x=>x.branches[0].company="FC005522",
    x=>x.branches.push(x.branches[0]),
    x=>x.branches.pop(),
    x=>x.branches[1].id="BR025038",
    x=>x.branches[2].opened="2026-12-27",
    x=>x.branches[2].opened="2026-02-29",
    x=>x.branches[3].opened="2026-05-22",
    x=>x.notices[0].company="FC005522",
    x=>x.notices[0].branch="BR025038",
    x=>x.notices[0].form="other",
    x=>x.notices[0].filed="2026-12-27",
    x=>x.notices[0].closure="2017-01-01",
    x=>x.notices[0].closure="2026-05-22",
    x=>x.notices.push(x.notices[0])
  ]) {
    const data=evidence();
    mutate(data);
    assert.throws(()=>uk.establishmentLinks(data),String(mutate));
  }
});

test("linking ignores names, excludes unrelated fields and never fills a missing closure from the profile",()=>{
  const candidate=evidence();
  candidate.branches.reverse();
  candidate.companies.reverse();
  candidate.branches[0].name="Different name";
  candidate.branches[0].address="DO_NOT_SHOW";
  candidate.companies[0].claim="DO_NOT_SHOW";
  candidate.notices=[];
  const rows=uk.establishmentLinks(candidate);
  assert.equal(rows[0].company,"FC036868");
  assert.equal(rows[0].notice,null);
  assert.equal(rows[0].profileClosed,"2026-05-21");
  assert.equal(rows[0].name,"Different name");
  assert.doesNotMatch(JSON.stringify(rows),/DO_NOT_SHOW/);
  rows[0].name="Change";
  assert.equal(uk.establishmentLinks(evidence()).at(-1).name,"WATERFORD LIMITED");
});
