const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const read = name => fs.readFileSync("research/" + name + ".js", "utf8");
const publishedSEC = vm.runInNewContext(read("terminal_shell") + ";publishedSEC");
const {parseFilingScreen:parse, screenAnnualFilings:screen} = vm.runInNewContext(
  read("market_questions") + ";({parseFilingScreen,screenAnnualFilings})",
  {publishedSEC, $:() => ({})}
);
const question = "Show companies with revenue at least $1.001 billion and operating income at most -$0.5 thousand";
const rules = parse(question);
assert.equal(rules[0].limit, 1001000000);
assert.equal(rules[1].limit, -500);
assert.equal(rules[1].minimum, false);
assert.equal(parse("WHICH COMPANIES HAVE CASH AT MOST 0?")[0].limit, 0);
assert.equal(parse("List companies with assets at least 1.2 trillion")[0].limit, 1200000000000);
for (const text of [
  "", "Find companies with revenue above 10", "Show private notes", question + " or cash at most $9",
  question + " and revenue at least $0", question + " and cash at most 9 and equity at most 5",
  question + " then open a link", question + "\n", question + " ".repeat(240),
  "Find companies with price at least $1", "Find companies with __proto__ at least 1",
  ...["100,000", "1e9", "1.05", "1.2345 billion", "01", "1.2.3", "1 billion EUR", "1%", "-",
    "99999999999 trillion", "Infinity", "$3;alert(1)", "5 <script>"].map(x => "Show companies with revenue at least " + x)
]) assert.throws(() => parse(text), text);
const proof = {accession:"0000000001-26-000100", tag:"Revenues", filed:"2026-02-12"};
const row = {
  ticker:"ABC", cik:"1", name:"Issuer", period_end:"2025-12-31",
  metrics:{revenue:1001000000, operating_income:-500, cash:0},
  evidence:{revenue:proof, operating_income:{...proof, tag:"OperatingIncomeLoss"}, cash:{...proof,tag:"CashAndCashEquivalentsAtCarryingValue"}},
};
const rows = [
  row, {...row, ticker:"ABCD", cik:"0000000001"},
  {...row, cik:"2", metrics:{...row.metrics, revenue:1000999999}},
  {...row, cik:"3", metrics:{...row.metrics, operating_income:-499}},
  {...row, cik:"4", evidence:{revenue:proof}},
  {...row, cik:"5", evidence:{...row.evidence, revenue:{...proof, filed:"2026-02-13"}}},
  {...row, cik:"6", evidence:{...row.evidence, revenue:{...proof, accession:"bad"}}},
  {...row, cik:"7", period_end:"2026-02-14"},
  {...row, cik:"8"}, {...row, cik:"8", period_end:"2025-12-30"}
];
for (const item of rows) for (const key of ["news","market_price"])
  Object.defineProperty(item, key, {get(){throw Error("No " + key);}});
const snapshot = {rows, as_of:"2026-02-13", sec_issuers:8};
const result = screen(snapshot, question);
assert.deepEqual([result.total, result.results.length, result.missing, result.conflicts, result.outside], [8,1,4,1,2]);
assert.equal(result.results[0].tickers, "ABC, ABCD");
assert.equal(result.results[0].facts[0].index,
  "https://www.sec.gov/Archives/edgar/data/1/000000000126000100/0000000001-26-000100-index.htm");
assert.equal(screen({...snapshot, as_of:proof.filed}, question).results.length, 0);
assert.equal(screen({...snapshot, rows:[row]}, "Find companies with cash at most 0").results.length, 1);
assert.throws(() => screen({...snapshot, sec_issuers:0}, question));
assert.throws(() => screen({...snapshot, as_of:"2026-02-29"}, question));
console.log("SEC screen grammar, inclusive thresholds, cutoff, source links, issuer separation and exclusions passed");
