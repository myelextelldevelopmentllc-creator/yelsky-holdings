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
