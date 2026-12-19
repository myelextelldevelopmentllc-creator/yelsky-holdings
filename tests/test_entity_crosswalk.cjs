const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const crosswalk = vm.runInNewContext(fs.readFileSync("research/identity_review.js","utf8")+";entityCrosswalk");
const row = {ticker:"ALP",venue:"ignored",exchange:"N",cik:"0000000001",name:"Alpha Ltd",sic:"1001"};
const rows = [
  row, {...row, ticker:"ALP.B", exchange:"NASDAQ", sic:"1020"},
  {...row, ticker:"ALP.B", exchange:"NASDAQ", sic:"1020"},
  {...row, cik:"0000000002", exchange:"NASDAQ", name:"Other Ltd", sic:""},
  {...row, ticker:"BTA", cik:"0000000003", name:"ALPHA LTD"},
  {...row, ticker:"BTA.B", cik:"0000000003", name:"Beta Ltd"},
  {...row, ticker:"BROKEN", cik:"0"}, {...row, ticker:"=FORMULA"}, {...row, exchange:""}
];
for (const item of rows) Object.defineProperty(item,"private_note",{
  enumerable:true, get(){throw Error("Private content read");}
});
const snapshot = {rows, as_of:"2026-12-19", snapshot_id:"a".repeat(64), sec_issuers:3};
const groups = options => crosswalk(snapshot, options);
const result = groups({});
assert.equal(result.availableIssuers,3);
assert.equal(result.selected,6);
assert.equal(result.excluded,3);
assert.equal(result.issuers[0].distinctListings,2);
assert.equal(result.issuers[0].listings.length,3);
assert.equal(result.issuers[0].source,"https://www.sec.gov/edgar/browse/?CIK=0000000001");
assert.deepEqual(Array.from(result.issuers[0].flags),[
  "Repeated venue and ticker","Ticker shared across CIKs","Name shared across CIKs","SICs differ"
]);
assert(result.issuers.find(item => item.cik.endsWith("3")).flags.includes("Names differ"));
assert.equal(groups({mode:"review"}).issuers.length,3);
assert.equal(groups({mode:"multiple"}).issuers.length,2);
assert.equal(groups({mode:"missing"}).selected,1);
assert.equal(groups({identifier:"1",venue:"N",sic:"1020"}).selected,0);
const filtered = groups({identifier:"alp",venue:"N",sic:"100"});
assert.equal(filtered.selected,2); // Exact ticker and a distinct registrant name match.
assert.equal(filtered.related,3);
assert.equal(groups({identifier:"alp",field:"ticker",venue:"N"}).selected,1);
assert.equal(groups({identifier:"alp",field:"name"}).selected,4);
assert.throws(() => groups({identifier:"alp",field:"cik"}));
assert.throws(() => groups({identifier:"alp",field:"LEI"}));
const exact = groups({identifier:"2"});
assert.equal(exact.selected,1);
assert.equal(exact.issuers[0].listings[0].sic,null);
assert(exact.issuers[0].flags.includes("Ticker shared across CIKs"));
assert.equal(groups({identifier:"ALP.B"}).related,1);
assert.equal(groups({identifier:"Alpha Ltd"}).selected,4);
assert(!JSON.stringify(result).includes("ignored"));
assert.equal(Object.hasOwn(row,"matched"),false);
for (const query of [{mode:"all-private"},{sic:"12X"},{venue:"LSE!"},{identifier:"0"},{identifier:"12345678901"}])
  assert.throws(() => groups(query));
for (const edit of [{sec_issuers:0},{snapshot_id:"unpublished"},{as_of:"2026-02-30"},{rows:null}])
  assert.throws(() => crosswalk({...snapshot,...edit}));
console.log("Issuer grouping, shared names and symbols, duplicates, same-row filters, malformed data and export isolation passed");
