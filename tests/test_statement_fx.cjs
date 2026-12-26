const {test} = require("node:test");
const assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm");
const code = fs.readFileSync("research/terminal.js", "utf8");
const {catalogue, review, product, csv} = vm.runInNewContext(code +
  ";({catalogue:statementFxCatalogue,review:statementFxReview,product:statementFxProduct,csv:statementFxCSV})",
  {TextEncoder});
const before = "2026-12-25", cutoff = "2026-12-24", day = "2026-12-26";
const read = (through = cutoff, opts = {}, end = before) => review(catalogue(), end, through, opts);
const copy = data => JSON.parse(JSON.stringify(data));

test("after-hours acceptance is not a filing day, backdating the public cutoff never unlocks a later receipt", () => {
  assert.equal(read("2025-04-29").length, 0);
  assert.equal(read("2025-04-30").length, 1);
  assert.equal(read("2026-04-30", {}, "2026-05-01").length, 1);
  assert.equal(read("2026-04-30", {fixing:"2025-12-31"}).length, 0);
  assert.equal(read("2026-05-01", {}, "2026-05-02").length, 2);
  const [latest, previous] = read();
  assert.equal(latest.accepted, "2026-04-30T19:32:38-04:00");
  assert.equal(latest.filed, "2026-05-01");
  assert.equal(previous.accepted, "2025-04-30T16:20:22-04:00");
  assert.equal(previous.filed, "2025-04-30");
  assert.equal(read(cutoff, {knownThrough:"2026-12-25"}).length, 0);
  assert.equal(read(cutoff, {knownThrough:day}).length, 2);
  assert.equal(read("2025-04-30", {knownThrough:day}).length, 1);
  assert.doesNotMatch(JSON.stringify(read("2026-04-30")), /050533|1\.174|990404|843515/);
});

test("exact fixing and directed issuer reference rate only, independent of nearby official FX observations", () => {
  assert.equal(read(cutoff, {fixing:"2024-12-31"})[0].rate, "1.041");
  assert.equal(read(cutoff, {fixing:"2025-12-31"})[0].rate, "1.174");
  for (const date of ["2023-12-31","2024-12-30","2025-01-01","2026-01-01"])
    assert.equal(read(cutoff, {fixing:date}).length, 0);
  for (const opts of [{base:"USD",quote:"EUR"},{quote:"GBP"},{base:"USD"},{kind:"ppp"},
      {kind:"market_quote"},{kind:"executable_quote"},{kind:""},{quote:null},{base:["EUR"]}])
    assert.throws(() => read(cutoff, opts));
  for (const d of ["",null,{},0,true,"2026-02-29","2026-1-31","2026-12-26T01:01:00Z","0000-01-01"]) {
    assert.throws(() => read(d));
    assert.throws(() => read(cutoff, {}, d));
    if (d !== "") assert.throws(() => read(cutoff, {fixing:d}));
    if (d !== null) assert.throws(() => read(cutoff, {knownThrough:d}));
  }
  assert.throws(() => read(before));
  assert.throws(() => read(day));
});

test("integer products and signed residuals match the IFRS consolidated columns and original precision", () => {
  const [a, b] = read();
  assert.equal(a.rows.length, 12);
  assert.equal(b.rows.length, 12);
  assert.deepEqual(copy(a.rows.map(row => row.comparative)), copy(b.rows.map(row => row.eur)));
  assert.deepEqual(copy(a.rows.map(r => r.difference)),
    [12164,-144,15896,101494,117390,12216,81534,93750,20688,2952,23640,117390]);
  assert.deepEqual(copy(b.rows.map(r => r.difference)),
    [-1494,104,-2768,-21769,-24537,-1675,-17177,-18852,-5502,-183,-5685,-24537]);
  assert.equal(a.rows[4].calculated, 990286610);
  assert.equal(b.rows[4].calculated, 705024537);
  assert.equal(a.rows[4].tag, "ifrs-full:Assets");
  assert.equal(b.rows[2].label, "Total Current assests");
  assert.equal(a.rows[2].label, "Total current assets");
  for (const record of [a,b]) {
    const rows = record.rows;
    for (const key of ["eur","usd","comparative","calculated","difference"]) {
      assert.equal(rows[2][key]+rows[3][key], rows[4][key]);
      assert.equal(rows[5][key]+rows[6][key], rows[7][key]);
      assert.equal(rows[8][key]+rows[9][key], rows[10][key]);
      assert.equal(rows[7][key]+rows[10][key], rows[11][key]);
      assert.equal(rows[11][key], rows[4][key]);
    }
  }
});

test("amount entry supports zero, signed cents and large exact values without binary or settlement rounding", () => {
  for (const [amount, result] of [["0","0.00000"],["-0.01","-0.01174"],["1","1.17400"],
      ["1234.56","1449.37344"],["999999999999999.99","1173999999999999.98826"]])
    assert.equal(product(amount,"1.174"),result);
  for (const invalid of ["","1e2","2.000","+4","2.3 ","-.5","-0","-0.00","04","1,001.00","1\n",[],null,3,
      "1000000000000000", "0xFF", "=2+2", "２"]) assert.throws(() => product(invalid,"1.174"));
  for (const invalid of ["1.1740", "1.17", "0", 1.174, null, [], "1e3"]) assert.throws(() => product("1",invalid));
});

test("drift in identity, amounts, balance totals, terms, dates or currency prevents a public calculation", () => {
  for (const index of [0,1]) {
    for (const [key,value] of Object.entries({cik:"0000000001",filed:"2025-01-01",accepted:"2025-01-01T12:00:00Z",
        form:"10-K",fixing:"2024-12-30",rate:"1.175",standard:"GAAP",document:"other.htm",base:"USD",
        quote:"GBP",units:"base_per_quote",kind:"market_quote",recorded:"2025-01-01T00:00:00Z",scale:1})) {
      const records = catalogue();
      records[index][key] = value;
      assert.throws(() => review(records,before,cutoff), key);
    }
    for (let position=0; position<12; position++) {
      for (let column=0;column<3;column++) {
        const records = catalogue();
        records[index].amounts[position][column]++;
        assert.throws(() => review(records,before,cutoff));
      }
      const records = catalogue();
      records[index].lines[position][0] = "DifferentConcept";
      assert.throws(() => review(records,before,cutoff));
    }
  }
  const [first,last] = catalogue();
  for (const subset of [[],[first],[last],[first,first,last],[first,last,last]])
    assert.throws(() => review(subset,before,cutoff));
  const returned = read()[0];
  returned.rate = "2.222";
  returned.rows[0].eur = 0;
  assert.equal(read()[0].rows[0].eur, 87614);
  assert.equal(read()[0].rate, "1.174");
});

test("both evidence links and as-of controls survive every CSV row", () => {
  for (const r of read(cutoff, {knownThrough:day})) {
    const [head,...items] = csv(r);
    assert.equal(new Set(head).size, 32);
    assert.equal(items.length, 12);
    const root = "https://www.sec.gov/Archives/edgar/data/946394/"+r.accession.replaceAll("-","")+"/";
    assert.equal(r.index, root+r.accession+"-index.htm");
    assert.equal(r.source, root+r.document);
    assert.equal(r.statement, root+"R3.htm");
    assert.equal(r.policy, root+"R9.htm");
    for (const [i,row] of items.entries()) {
      assert.equal(row.length, head.length);
      const byName=Object.fromEntries(head.map((key,j) => [key,row[j]]));
      assert.equal(byName["Period end"], r.fixing);
      assert.equal(byName["Rate note"], r.policy);
      assert.equal(byName["Calculated USD"], r.rows[i].calculated);
      assert.equal(byName["Recorded through"],day);
      assert.equal(byName["Public through"],cutoff);
      for (const value of row) if(typeof value==="string") assert.doesNotMatch(value,/^[=@+-]|[\r\n\t]/);
    }
  }
});
