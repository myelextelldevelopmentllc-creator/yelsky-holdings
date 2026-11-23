const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const controls = new Map();
const sandbox = {
  $: id => {
    if (!controls.has(id)) controls.set(id, { addEventListener() {} });
    return controls.get(id);
  },
  Intl, Date, Number, Math, safeArticleLink: item => item.url || null,
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('research/brain_decision.js', 'utf8'), sandbox);
const evaluate = vm.runInContext('evaluateBrainEvidence', sandbox);
const row = {
  ticker: 'TEST', period_end: '2026-09-30',
  market_price: { close: 100, as_of: '2026-11-19', source: 'Fixture' },
  quarterly_filing: { status: 'available', period_end: '2026-09-30', accession: 'test-accession' },
  trailing: { status: 'available', free_cash_flow: 1000000, period_end: '2026-09-30' },
  metrics: { revenue: 10000000, operating_income: 2000000, free_cash_flow: 900000 },
  model: { model_type: 'operating_dcf' }, evidence: {},
};
const snapshot = { as_of: '2026-11-20', snapshot_id: 'fixture' };
const inputs = {
  today: '2026-11-20', base: 150, bear: 70, minimumMargin: .2,
  balanceVerified: true, riskVerified: true, thesis: 'Research thesis and opposing thesis',
  citations: ['Fixture paper, p. 2'], newsReviewed: true, news: [],
};
assert.equal(evaluate(row, snapshot, inputs).state, 'LONG_CANDIDATE');
assert.equal(evaluate(row, snapshot, { ...inputs, base: 95, bear: 65 }).state, 'NO_TRADE');
assert.equal(evaluate(row, snapshot, { ...inputs, base: 110 }).state, 'WATCHLIST');
assert.equal(evaluate({ ...row, trailing: { ...row.trailing, free_cash_flow: -1 } }, snapshot, inputs).state, 'WATCHLIST');
assert.equal(evaluate(row, snapshot, { ...inputs, citations: [] }).state, 'INSUFFICIENT_EVIDENCE');
assert.equal(evaluate(row, snapshot, { ...inputs, base: NaN }).state, 'INSUFFICIENT_EVIDENCE');
assert.equal(evaluate(row, snapshot, { ...inputs, today: '2027-01-01' }).state, 'INSUFFICIENT_EVIDENCE');
const calculations = vm.runInContext('brainFinancialCalculations', sandbox)({
  ...row, market_cap_usd: 20000000, market_cap_date: '2026-11-19',
  market_cap_provenance: { source: 'Fixture estimated cap' },
  metrics: { ...row.metrics, net_income: 1500000 },
}, inputs);
assert.equal(calculations.maximumEntryPrice, 120);
assert.equal(calculations.annualFcfYield, .045);
assert.equal(calculations.trailingFcfYield, .05);
assert.equal(calculations.earningsYield, .075);
assert.equal(calculations.operatingMargin, .2);
assert.equal(vm.runInContext('brainFinancialCalculations', sandbox)(row, inputs).annualFcfYield, null);
console.log('Brain decision gates, margin, negative cash flow, missing citations and freshness passed.');

const learn = vm.runInContext('learnedBrainMargin', sandbox);
const outcomes = Array.from({ length: 5 }, (_, index) => ({
  created_at_utc: `2026-01-0${index + 1}`,
  cost_bps: 10,
  evaluation: { state: 'LONG_CANDIDATE', margin: .25 },
  outcome: { status: 'observed', verified: true, date: '2026-01-20', base_error_pct: 20 + index, change_pct: -10, net_change_pct: -10.2 },
}));
assert.equal(learn(outcomes, .2).value, .2);
assert.equal(learn(outcomes.slice(0, 4), .2).value, .2);
const news = vm.runInContext('relevantBrainNews', sandbox);
assert.equal(news(row, { as_of: '2026-11-20', news: { items: [
  { title: 'Company filing', url: 'https://example.com/story', tickers: ['TEST'], published_at_utc: '2026-11-19T12:00:00Z' },
  { title: 'Other company', url: 'https://example.com/other', tickers: ['OTHER'], published_at_utc: '2026-11-19T12:00:00Z' },
] } }).length, 1);
const outcome = vm.runInContext('brainOutcome', sandbox);
const historical = {
  cost_bps: 10,
  review_date: '2026-12-01',
  evaluation: { assumptions: { base: 150 }, facts: [
    { label: 'Dated close', value: 100, date: '2026-11-19', adjustment_policy: 'unadjusted' },
  ] },
};
assert.equal(outcome(historical, row, snapshot).status, 'pending');
const later = { ...row, market_price: { close: 120, as_of: '2026-12-02', source: 'Fixture', adjustment_policy: 'unadjusted' } };
assert.equal(outcome(historical, later, { snapshot_id: 'later' }).status, 'observed');
assert.equal(outcome(historical, later, { snapshot_id: 'later' }).base_error_pct, -20);
assert.equal(outcome(historical, later, { snapshot_id: 'later' }).net_change_pct, 19.8);
assert.equal(outcome(historical, { ...later, market_price: { ...later.market_price, adjustment_policy: 'split_adjusted' } }, { snapshot_id: 'later' }).status, 'pending');

assert.equal(learn(outcomes, .6).value, .6);
const holdout = Array.from({length: 5}, (_, index) => ({ created_at_utc: `2026-02-0${index + 1}`, cost_bps: 10, evaluation: {state: 'LONG_CANDIDATE', margin: index ? .35 : .22}, outcome: {status: 'observed', verified: true, base_error_pct: 20, change_pct: index ? 10 : -10, net_change_pct: index ? 9.8 : -10.2} }));
const rejected = Array.from({length: 5}, (_, index) => ({ created_at_utc: `2026-03-0${index + 1}`, cost_bps: 10, evaluation: {state: 'NO_TRADE', margin: .1}, outcome: {status: 'observed', verified: true, base_error_pct: 20, change_pct: -5, net_change_pct: -5.2} }));
assert.equal(learn([...outcomes, ...holdout], .2).value, .2);
assert.equal(learn([...outcomes, ...holdout, ...rejected], .2).value, .25);
