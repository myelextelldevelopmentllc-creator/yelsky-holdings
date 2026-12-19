const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const source = ["terminal", "scan", "brain_decision"].map(name =>
  fs.readFileSync("research/" + name + ".js", "utf8")).join("\n");
const evidence = {capex: {tag: "PaymentsToAcquirePropertyPlantAndEquipment",
  filed: "2026-02-23", accession: "0001628280-26-010570"}};
function sample() {
  const period_end = "2025-12-31";
  const metrics = {operating_cash: 567400000, capex: -149900000, free_cash_flow: 717300000};
  return {ticker: "SAH", cik: "0001043509", period_end, metrics, evidence,
    history_path: "index-financials/0001043509.json",
    market_cap_usd: 1000000000, market_cap_date: period_end,
    selection: {values: {fcf: metrics.free_cash_flow, fcf_consistency: 1, roic: .1}},
    accounting_checks: [{name: "FCF = operating cash − capex", status: "pass", difference: 0}],
    // Synthetic ranking, independent of the published SAH screen.
    screens: {quality: {score: 65, rank: 8, run_id: "saved",
      signals: {free_cash_flow: metrics.free_cash_flow, free_cash_flow_yield: .7173, fcf_yield: .7173},
      components: {fcf_consistency: {value: 1}, operating_margin: {value: .07}}}}};
}
function load(rows, sec = 1) {
  const report = {sec_issuers: sec, rows, snapshot_id: "snapshot", as_of: "2026-12-19"};
  const ctx = vm.createContext({report, $: () => ({addEventListener() {}})});
  vm.runInContext(source, ctx);
  ctx.state = vm.runInContext("terminalState", ctx);
  return ctx;
}

test("shared presentation withholds SAH 717.3M and preserves signed evidence and saved ranks", () => {
  const row = sample();
  const {metrics, screens, selection} = row;
  const api = load([row]);
  assert.equal(api.report.rows[0], row);
  assert.equal(api.terminalMetric(row, "free_cash_flow"), null);
  assert.equal(row.metrics.operating_cash, 567400000);
  assert.equal(row.metrics.capex, -149900000);
  assert.equal(row.evidence, evidence);
  assert.equal(row.selection.values.fcf, null);
  assert.equal(row.selection.values.fcf_consistency, null);
  assert.equal(row.selection.values.roic, .1);
  assert.equal(row.accounting_checks[0].status, "analyst_review");
  const quality = row.screens.quality;
  assert.equal(quality.signals.free_cash_flow, null);
  assert.equal(quality.signals.free_cash_flow_yield, null);
  assert.equal(quality.signals.fcf_yield, null);
  assert.equal(quality.components.fcf_consistency, undefined);
  assert.equal(quality.components.operating_margin.value, .07);
  assert.equal(quality.run_id, "saved");
  assert.equal(quality.rank, 8);
  assert.equal(quality.score, 65);
  assert.equal(metrics.free_cash_flow, 717300000);
  assert.equal(selection.values.fcf, 717300000);
  assert.equal(screens.quality.signals.free_cash_flow, 717300000);
});

test("Brain and Scan treat withheld cash as missing, never as zero or a positive result", () => {
  const row = sample();
  row.trailing = {status: "available", annual_end: row.period_end, free_cash_flow: 22};
  const api = load([row]);
  const results = api.brainFinancialCalculations(row, {});
  assert.equal(results.annualFcfYield, null);
  assert.equal(results.trailingFcfYield, null);
  const evaluation = api.evaluateBrainEvidence(row, api.report,
    {today: api.report.as_of, citations: [], news: []});
  assert.equal(evaluation.facts.find(x => x.label === "Annual free cash flow").value, null);
  assert.equal(evaluation.state, "INSUFFICIENT_EVIDENCE");
  const scan = options => api.localScan([row],
    {strategy: "quality", minScore: 0, limit: 10, ...options}, {});
  assert.equal(scan({}).totalMatches, 1);
  assert.equal(scan({minFcf: -1000}).rejections.missing_required_input, 1);
  assert.equal(scan({positiveFcf: true}).totalMatches, 0);
  assert.equal(scan({positiveTrailingFcf: true}).totalMatches, 0);
});

test("ordinary losses, zero, other trailing periods and legacy reports remain intact", () => {
  const other = sample();
  const trailing = other.trailing = {status: "available", annual_end: "2024-12-31", free_cash_flow: 9};
  const rows = [0, 3, 8].map(capex => ({...sample(), metrics: {
    operating_cash: 3, capex, free_cash_flow: 3 - capex}}));
  const before = structuredClone(rows);
  load([other, ...rows]);
  assert.deepEqual(rows, before);
  assert.equal(other.trailing, trailing);
  const legacy = sample();
  const history = [{values: legacy.metrics}];
  const api = load([legacy], 0);
  assert.deepEqual(legacy, sample());
  assert.equal(api.terminalAnnualHistory(history), history);
});

test("embedded and fetched annual histories retain signed outlays and valid fiscal years", async () => {
  const row = sample();
  const loss = {period_end: "2024-12-31", values: {operating_cash: 3, capex: 8, free_cash_flow: -5}};
  const history = row.history = [{period_end: row.period_end, values: row.metrics, evidence}, loss];
  const api = load([row]);
  assert.equal(row.history[0].values.free_cash_flow, null);
  const data = {snapshot_id: api.report.snapshot_id, as_of: api.report.as_of, history};
  const status = {};
  api.$ = id => id === "terminal-financial-metric" ? {value: "free_cash_flow"} : status;
  api.fetch = async () => ({ok: true, json: async () => data});
  api.refreshGraphitePlots = api.terminalTab = api.renderTerminalChart = () => {};
  await api.terminalLoadHistory(row);
  assert.equal(api.state.history[0].values.free_cash_flow, null);
  assert.equal(api.state.history[0].values.capex, -149900000);
  assert.equal(api.state.history[0].evidence, evidence);
  assert.equal(api.state.history[1], loss);
  assert.equal(api.state.chart.length, 1);
  assert.equal(api.state.chart[0].value, -5);
  assert.equal(history[0].values.free_cash_flow, 717300000);
  data.as_of = "2026-12-20";
  await api.terminalLoadHistory(row);
  assert.match(status.textContent, /does not match/);
});
