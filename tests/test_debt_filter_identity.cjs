const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync("research/valuation.js", "utf8");
const directory = vm.runInNewContext(source.slice(source.indexOf("function debtDirectory(")) + ";debtDirectory");
const at = "2026-07-02T15:00:00Z";
const bond = {
  id:"terms", instrument:"Example-2030", issuer:"Example City", version:"original", replaces:null,
  known:"2026-06-30T10:00:00Z", source:"Synthetic terms", type:"Bond", currency:"USD",
  issue:"2026-01-01", maturity:"2030-01-01", seniority:"Senior", couponPct:0
};
const event = {
  id:"notice", instrument:bond.instrument, issuer:bond.issuer, version:"original", replaces:null,
  known:at, source:"Synthetic notice", type:"Municipal",
  category:"Rating", event:"2026-06-26", filed:"2026-06-27T10:00:00Z"
};
const auction = {
  id:"offer", instrument:bond.instrument, issuer:bond.issuer, version:"original", replaces:null,
  known:at, source:"Synthetic auction", type:"Auction", reopening:true,
  announced:"2026-06-01T12:00:00Z", settlement:"2026-06-03", results:null
};

test("a search cannot hide incompatible in-cutoff issuers or invalid event and bid dates", () => {
  for (const query of ["", "Senior", "Rating", "Other issuer", "no matches"]) {
    for (const rows of [
      [bond, {...event, issuer:"Other issuer"}],
      [{...auction, issuer:"Other issuer"}, bond],
      [{...event, issuer:"Other issuer"}, auction],
      [bond, {...event, filed:"2026-06-25T23:59:59Z"}],
      [bond, {...auction, announced:"2026-07-02T15:00:01Z"}],
      [bond, {...auction, accepted:1200}]
    ]) {
      assert.throws(() => directory(rows,at,query), /issuer|municipal|announcement|unpublished/, query);
    }
  }
});

test("filter after validating the latest known version, preserving only matching histories", () => {
  const next = {...event, version:"revised", replaces:"original", known:"2026-07-03T10:00:00Z",
    category:"Correction", filed:"2026-07-03T09:00:00Z"};
  const rows = [next, event, bond, auction];
  const before = structuredClone(rows);
  const terms = directory(rows,at,"sENior");
  assert.equal(terms.bonds.length,1);
  assert.equal(terms.bonds[0][7],0);
  assert.equal(terms.events.length + terms.auctions.length,0);
  assert.equal(terms.history.length,1);
  assert.equal(directory(rows,at,"rating").events[0][6],1);
  const revised = directory(rows,next.known,"correction");
  assert.equal(revised.events.length,1);
  assert.deepEqual(Array.from(revised.history,v=>v[1]),["original","revised"]);
  assert.equal(directory(rows,next.known,"rating").history.length,0);
  assert.equal(directory([{...next, issuer:"Different"},event,bond],at,"Senior").bonds.length,1);
  assert.deepEqual(rows,before);
});
