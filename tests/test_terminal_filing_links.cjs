const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const accession = "0001193125-26-436133";
const index = "https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/0001193125-26-436133-index.htm";
const cap = {
  estimated: true, shares: 7426194552, shares_date: "2026-10-22",
  shares_filed: "2026-10-28", accession, filing_url: index,
};
const msft = { ticker: "MSFT", cik: "0000789019", market_cap_provenance: cap };
const quarter = {
  status: "available", form: "10-Q", accession: "0001193125-26-123456",
  filed: "2026-04-29", period_end: "2026-03-31",
  source_url: "https://www.sec.gov/Archives/edgar/data/789019/000119312526123456/quarter.htm",
};

function node(tag, text) {
  return {
    tag, text, children: [],
    append(...items) { this.children.push(...items); },
    replaceChildren() { this.children = []; },
  };
}

function panel(as_of = "2026-10-28", sec_issuers = 0) {
  const host = node("div");
  const context = vm.createContext({
    report: { as_of, sec_issuers }, $: () => host, interfaceNode: node,
    line: (label, value) => node("p", label + " " + value),
    fmt: value => value.toLocaleString("en-US"), money: String,
  });
  vm.runInContext(fs.readFileSync("research/terminal.js", "utf8"), context);
  return row => {
    context.row = row;
    vm.runInContext("terminalState.selected = row; renderTerminalFiling()", context);
    return host;
  };
}

function descendants(root) {
  return [root, ...root.children.flatMap(descendants)];
}
const links = root => descendants(root).filter(n => n.tag === "a").map(n => n.href);

test("share evidence links to its SEC index without quarterly facts", () => {
  const host = panel()(msft);
  const share = host.children.find(n => n.tag === "section");
  assert.deepEqual(links(share), [index]);
  const text = descendants(share).map(n => n.text).join(" ");
  assert.match(text, /7,426,194,552/);
  assert.match(text, /2026-10-22 \/ 2026-10-28/);
});

test("a different quarterly source remains separate from the share index", () => {
  const host = panel()({ ...msft, quarterly_filing: quarter });
  assert.deepEqual(links(host.children.find(n => n.tag === "section")), [index]);
  assert.deepEqual(links(host), [index, quarter.source_url]);
});

test("missing share URL never falls back to the quarterly URL", () => {
  const host = panel()({ ...msft, quarterly_filing: quarter,
    market_cap_provenance: { ...cap, filing_url: null } });
  assert.deepEqual(links(host), [quarter.source_url]);
});

test("switching issuers or clearing selection removes the previous link", () => {
  const render = panel();
  assert.deepEqual(links(render(msft)), [index]);
  assert.deepEqual(links(render({ ticker: "OTHER" })), []);
  render(msft);
  assert.deepEqual(links(render(null)), []);
});

test("the report cutoff uses filing date even after the share observation", () => {
  const host = panel("2026-10-27")({ ...msft, quarterly_filing: {
    ...quarter, accession, filed: cap.shares_filed, period_end: "2026-09-30", source_url: index,
  } });
  assert.deepEqual(links(host), []);
  assert.ok(!descendants(host).some(n => n.text?.includes(accession)));
});

test("accept the generated .html index and reject non-SEC links", () => {
  const render = panel();
  for (const filing_url of [index + "l", "https://example.org/index.htm"]) {
    const host = render({ ...msft, market_cap_provenance: { ...cap, filing_url } });
    assert.deepEqual(links(host), filing_url === index + "l" ? [filing_url] : []);
  }
});

test("the SEC issuer, accession directory and index filename must all match", () => {
  const render = panel();
  for (const filing_url of [
    index.replace("/789019/", "/320193/"),
    index.replace("000119312526436133", "000119312526123456"),
    index.replace(accession, quarter.accession),
    index.replace("000119312526436133", "000119312526123456").replace(accession, quarter.accession),
    index + "?redirect=elsewhere",
  ]) {
    assert.deepEqual(links(render({ ...msft, market_cap_provenance: { ...cap, filing_url } })), []);
  }
  assert.deepEqual(links(render({ ...msft, cik: "789019" })), [index]);
  assert.deepEqual(links(render({ ...msft, market_cap_provenance: { ...cap, estimated: false } })), []);
});

test("issuer filing remains usable without a price, estimate or 10-Q facts", () => {
  const row = { ticker: "MSFT", cik: msft.cik, reported_shares: { ...cap, estimated: false } };
  const render = panel();
  const section = render(row).children.find(n => n.tag === "section");
  assert.deepEqual(links(section), [index]);
  const copy = descendants(section).map(n => n.text).join(" ");
  assert.match(copy, /7,426,194,552/);
  assert.doesNotMatch(copy, /Dated unadjusted close|Estimated market cap/);
  assert.deepEqual(links(panel("2026-10-27")(row)), []);
  assert.deepEqual(links(render({ ...row, reported_shares: { ...row.reported_shares, filing_url: null },
    quarterly_filing: quarter })), [quarter.source_url]);
  assert.deepEqual(links(render({ ticker: "NEXT" })), []);
});

test("SEC-only snapshots exclude same-day filings through the next cutoff", () => {
  const row = {ticker: "MSFT", cik: msft.cik, reported_shares: cap,
    quarterly_filing: {...quarter, accession, filed: cap.shares_filed, period_end: "2026-09-30", source_url: index}};
  assert.deepEqual(links(panel("2026-10-28", 1)(row)), []);
  assert.deepEqual(links(panel("2026-10-29", 1)(row)), [index, index]);
  assert.deepEqual(links(panel("2026-10-28")(row)), [index, index]);
  const render = panel("2026-10-29", 1);
  assert.deepEqual(links(render({...row, quarterly_filing: {...row.quarterly_filing, form:"10-K"}})), [index]);
  assert.deepEqual(links(render({...row, reported_shares: {...cap, shares_filed:"2026-02-30"}})), [index]);
});

test("October 28 publication and September 30 period are distinct from the October 22 count", () => {
  const row = {...msft, quarterly_filing: {...quarter, accession, period_end:"2026-09-30",
    filed:cap.shares_filed, source_url:index.replace(accession+"-index.htm","msft-20260930.htm")}};
  const host = panel("2026-10-29",1)(row);
  const copy = descendants(host).map(n=>n.text).join(" ");
  assert.match(copy,/7,426,194,552/);
  assert.match(copy,/2026-10-22 \/ 2026-10-28/);
  assert.match(copy,/2026-10-28 \/ 2026-09-30/);
  assert.deepEqual(links(host),[index,row.quarterly_filing.source_url]);
  for (const as_of of ["2026-10-22","2026-10-27","2026-02-29","not a date"]) {
    const early=panel(as_of)(row);
    assert.deepEqual(links(early),[]);
    assert.doesNotMatch(descendants(early).map(n=>n.text).join(" "),/7,426,194,552|0001193125-26-436133/);
  }
});

test("malformed or cross-issuer filings cannot populate either source panel", () => {
  const render=panel("2026-10-29",1);
  for (const change of [{cik:320193},{ticker:"AAPL"},{shares_filed:"2026-11-01"},
    {shares_date:"2026-10-30"},{shares_date:"2026-02-29"},{shares:-1},{shares:1.5},
    {shares:1e14},{shares:"42"},{shares:NaN}]) {
    const host=render({...msft,market_cap_provenance:{...cap,...change},quarterly_filing:quarter});
    assert.deepEqual(links(host),[quarter.source_url]);
    assert.doesNotMatch(descendants(host).map(n=>n.text).join(" "),/Reported outstanding/);
  }
  for (const change of [{symbol:"AAPL"},{cik:"0000320193"},{form:"8-K"},{accession:[accession]},
    {filed:"2026-04-31"},{period_end:"2026-06-30"},{source_url:"javascript:alert(1)"},
    {source_url:index},{source_url:quarter.source_url+"?next=elsewhere"},
    {source_url:quarter.source_url.replace("quarter.htm","../quarter.htm")},
    {source_url:quarter.source_url.replace("quarter.htm",accession+"-index.htm")}]) {
    assert.deepEqual(links(render({...msft,quarterly_filing:{...quarter,...change}})),[index]);
  }
  for(const facts of [42,{},[null,{basis:"point_in_time",value:42}],"bad"]) {
    assert.deepEqual(links(render({...msft,quarterly_filing:{...quarter,facts}})),[index,quarter.source_url]);
  }
  assert.deepEqual(links(render({...msft,market_cap_provenance:{...cap,accession:[accession]}})),[]);
  assert.deepEqual(links(render({...msft,market_cap_provenance:{...cap,cik:1},reported_shares:cap})),[index]);
});

test("a failed estimate never suppresses independently eligible shares or substitutes a quote", () => {
  // Artificial close used only to exercise the calculation, no market price is asserted.
  const quote={as_of:"2026-10-29",close:23,currency:"USD",adjustment_policy:"unadjusted",source:"fixture"};
  const basis={...cap,split_adjustment:2,split_source:"fixture splits",price_date:quote.as_of,price_source:quote.source};
  const row={...msft,market_cap_provenance:basis,market_cap_date:quote.as_of,
    market_price:quote,market_cap_usd:cap.shares*46};
  const render=panel("2026-10-30",1);
  const copy=host=>descendants(host).map(n=>n.text).join(" ");
  assert.match(copy(render(row)),/Estimated market cap 341604949392/);
  for (const bad of [{market_price:null},{market_cap_usd:row.market_cap_usd-1},{market_cap_date:"2026-10-30"},
    ...[{as_of:"2026-10-28"},{currency:"EUR"},{close:Infinity},{source:""},{source:"foreign"},
      {ticker:"AAPL"},{cik:320193},{adjustment_policy:"adjusted"}].map(change=>({market_price:{...quote,...change}})),
    ...[{price_date:"2026-10-30"},{split_adjustment:1},{split_source:""},{shares_date:"2026-01-01"},
      {shares_filed:"2026-10-29"}].map(change=>({market_cap_provenance:{...basis,...change}}))]) {
    const host=render({...row,...bad});
    assert.deepEqual(links(host),[index]);
    assert.match(copy(host),/7,426,194,552/);
    assert.doesNotMatch(copy(host),/Dated unadjusted close|Estimated market cap/);
  }
  assert.match(copy(panel("2026-11-05",1)(row)),/Estimated market cap/);
  for (const date of ["2026-10-29","2026-11-06"]) {
    const host=panel(date,1)(row);
    assert.deepEqual(links(host),[index]);
    assert.match(copy(host),/Estimate withheld/);
  }
});

test("bind quarterly document links to the declared primary while preserving the exact filing index",()=>{
  const render=panel("2026-10-29",1);
  const primary=index.replace(accession+"-index.htm","msft-20260930.htm");
  const q={...quarter,accession,cik:msft.cik,period_end:"2026-09-30",filed:"2026-10-28",
    primary_document:"msft-20260930.htm",source_url:primary};
  const read=patch=>links(render({...msft,quarterly_filing:{...q,...patch}}));
  assert.deepEqual(read({}),[index,primary]);
  for(const primary_document of ["unexpected.htm","../msft-20260930.htm","",null,["msft-20260930.htm"]])
    assert.deepEqual(read({primary_document}),[index]);
  for(const source_url of [index,index+"l"]) {
    assert.deepEqual(read({source_url}),[index,source_url]);
    assert.deepEqual(read({source_url,primary_document:null}),[index,source_url]);
  }
  assert.deepEqual(read({source_url:primary.replace("msft-20260930","exhibit")}),[index]);
  assert.deepEqual(read({source_url:primary,cik:"0000320193"}),[index]);
});

test("a legacy quarterly receipt without CIK must identify the selected issuer in the SEC URL",()=>{
  const render=panel("2026-10-29",1);
  const other={ticker:"AAPL",cik:"0000320193",quarterly_filing:quarter};
  const text=row=>descendants(render(row)).map(n=>n.text).join(" ");
  assert.match(text({...msft,quarterly_filing:quarter}),/0001193125-26-123456/);
  assert.doesNotMatch(text(other),/0001193125-26-123456/);
  assert.doesNotMatch(text({...other,quarterly_filing:{...quarter,source_url:null}}),/0001193125-26-123456/);
  assert.deepEqual(links(render(other)),[]);
  assert.deepEqual(links(render(msft)),[index]);
});

test("legacy share receipts with contradicting archive identity withhold counts and estimates", () => {
  const render = panel("2026-10-30", 1);
  const copy = host => descendants(host).map(n=>n.text).join(" ");
  const apple = {ticker:"AAPL", cik:"0000320193"};
  assert.match(copy(render(msft)), /7,426,194,552/);
  for (const row of [
    {...apple, reported_shares:cap},
    {...apple, market_cap_provenance:cap, reported_shares:cap},
    {...msft, reported_shares:cap, market_cap_provenance:null, cik:"320193"},
    ...[{filing_url:index.replace("/789019/", "/320193/")},
      {filing_url:index.replace("000119312526436133","000119312526123456")},
      {filing_url:index.replace(accession, quarter.accession)},
      {accession:[accession]}, {accession:"malformed"}].map(change =>
        ({...msft, market_cap_provenance:{...cap,...change}}))
  ]) {
    const host = render(row);
    assert.deepEqual(links(host), []);
    assert.doesNotMatch(copy(host), /7,426,194,552|2026-10-22|2026-10-28|0001193125-26-436133|Estimated market cap/);
  }
  const restored = render({...msft,market_cap_provenance:{...cap,filing_url:index.replace("/789019/", "/320193/")},
    reported_shares:{...cap,estimated:false,filing_url:null}});
  assert.match(copy(restored), /7,426,194,552/);
  assert.deepEqual(links(restored), []);
  assert.deepEqual(links(render(msft)), [index]);
});

test("all public snapshot consumers receive eligible shares and only a canonical index",()=>{
  const rows = [
    {...msft,reported_shares:cap},
    {...msft,reported_shares:{...cap,filing_url:"https://example.invalid"}},
    {...msft,reported_shares:{...cap,filing_url:null}},
    {ticker:"AAPL",cik:"0000320193",reported_shares:cap},
    {...msft,reported_shares:{...cap,cik:320193}},
    {...msft,reported_shares:{...cap,shares_filed:"2026-10-29"}},
    {...msft,reported_shares:{...cap,unit:"USD"}}
  ];
  const original=rows[1].reported_shares;
  // Each variant represents a separate snapshot. Competing dates inside a
  // single publication are checked below, independently of company order.
  for (const row of rows) vm.runInNewContext(fs.readFileSync("research/terminal.js","utf8"),
    {report:{as_of:"2026-10-29",sec_issuers:2,rows:[row]}});
  assert.equal(rows[0].reported_shares.filing_url,index);
  for (const row of rows.slice(1,3)) {
    assert.equal(row.reported_shares.shares,7426194552);
    assert.equal(row.reported_shares.filing_url,null);
  }
  assert.equal(original.filing_url,"https://example.invalid");
  for (const row of rows.slice(3)) assert.equal(row.reported_shares,null);
});

test("contradictory filing dates across share classes cannot improve the cutoff",()=>{
  const source=fs.readFileSync("research/terminal.js","utf8");
  for(const reverse of [true,false]) {
    const rows=[{...msft,reported_shares:cap},
      {...msft,ticker:"TEST",reported_shares:{...cap,shares_filed:"2026-10-29"}}];
    if(reverse) rows.reverse();
    vm.runInNewContext(source,{report:{as_of:"2026-10-29",sec_issuers:1,rows}});
    for(const row of rows) {
      assert.equal(row.reported_shares,null);
      assert.equal(row.market_cap_provenance,null);
      assert.equal(row.filing_date_conflict,true);
    }
  }
});
