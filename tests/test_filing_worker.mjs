import assert from 'node:assert/strict';
import {handle} from '../cloudflare/worker.mjs';

const origin = 'https://research.example.org';
const accession = '0000320193-26-000099';
const path = `/filings/0000320193/${accession}`;
const env = {SEC_CONTACT: 'Researcher research@example.org', ASSETS: {
  fetch: async () => new Response(JSON.stringify({filings: {
    '0000320193': {[accession]: 'quarter.htm'},
  }}), {headers: {'content-type': 'application/json'}}),
}};
assert.equal((await handle(new Request(origin + path, {method: 'POST'}), env)).status, 405);
assert.equal((await handle(new Request(origin + '/filings/0000320193/../bad'), env)).status, 400);
assert.equal((await handle(new Request(origin + '/filings/0000320193/0000320193-26-000098'), env)).status, 404);
assert.equal((await handle(new Request(origin + path), {...env, SEC_CONTACT: ''})).status, 503);
const originalFetch = globalThis.fetch;
try {
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    calls++;
    assert.match(url, /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/320193\//);
    assert.match(options.headers['User-Agent'], /research@example.org/);
    const response = new Response('<html><body>SEC filing</body></html>', {headers: {'content-type': 'text/html'}});
    Object.defineProperty(response, 'url', {value: url});
    return response;
  };
  const result = await handle(new Request(origin + path), env);
  assert.equal(result.status, 200);
  assert.equal(calls, 1);
  assert.match(result.headers.get('content-security-policy'), /sandbox/);
  assert.match(await result.text(), /SEC filing/);
} finally { globalThis.fetch = originalFetch; }
console.log('Filing route scope, SEC source, and sandbox response passed.');
