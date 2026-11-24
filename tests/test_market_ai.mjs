import assert from 'node:assert/strict';
import { draftMarketAnswer, marketReferences } from '../cloudflare/market-questions.mjs';

const packet = { version: 1, as_of: '2026-11-23', snapshot_id: 'snapshot',
  macro_status: 'available', news_status: 'available',
  series: [{ label: 'High-yield credit spread', units: 'Percent', status: 'available',
    source: 'https://fred.stlouisfed.org/series/BAMLH0A0HYM2',
    latest: { date: '2026-11-20', value: 3.5 },
    comparison: { date: '2026-10-01', value: 3.1 } }],
  benchmarks: { SPY: { close: 500, as_of: '2026-11-20', source: 'Dated close' } },
  headlines: [], limits: ['No verified multi-day broad-index history.'] };
const env = { OPENAI_API_KEY: 'test', ASSETS: { fetch: async () =>
  new Response(JSON.stringify(packet)) } };
const body = { question: 'Is the stock market in the early stages of a crash?',
  snapshot_id: 'snapshot', sources: [{ citation: 'Historical paper p. 1', text: 'Drawdown is a risk measure.' }] };
const request = value => new Request('https://example.org/api/ai/market', {
  method: 'POST', body: JSON.stringify(value),
});
assert.deepEqual(marketReferences(packet, body.sources).map(ref => ref.id), ['M1', 'P1', 'B1']);
assert.equal((await draftMarketAnswer(request(body), {})).status, 503);
assert.equal((await draftMarketAnswer(request({ ...body, question: '' }), env)).status, 400);
assert.equal((await draftMarketAnswer(request({ ...body, snapshot_id: 'old' }), env)).status, 412);
let sent;
const result = await draftMarketAnswer(request(body), env, async (_, options) => {
  sent = JSON.parse(options.body);
  return new Response(JSON.stringify({ choices: [{ message: { content:
    'Evidence is insufficient to classify a crash [M1] [P1].' } }] }));
});
assert.equal(result.status, 200);
assert.equal((await result.json()).as_of, packet.as_of);
assert.match(sent.messages[0].content, /single ETF close cannot establish a trend/);
assert.match(sent.messages[1].content, /Historical paper p. 1/);
const bad = await draftMarketAnswer(request(body), env, async () =>
  new Response(JSON.stringify({ choices: [{ message: { content: 'A crash is certain [B99].' } }] })));
assert.equal(bad.status, 502);
const overclaim = await draftMarketAnswer(request(body), env, async () =>
  new Response(JSON.stringify({ choices: [{ message: { content: 'A crash has begun [M1].' } }] })));
assert.equal(overclaim.status, 502);
console.log('Market question evidence, snapshot checks, citations and provider bounds passed.');
