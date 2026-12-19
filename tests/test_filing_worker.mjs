import assert from 'node:assert/strict';
import {handle} from '../cloudflare/worker.mjs';

const origin = 'https://research.example.org';
const path = '/filings/0000320193/0000320193-26-000099';
const originalFetch = globalThis.fetch;
const originalCaches = globalThis.caches;
let requests = 0;
const unexpected = () => { requests++; throw Error('Unexpected document access'); };
try {
  globalThis.fetch = unexpected;
  globalThis.caches = {default: {match: unexpected, put: unexpected}};
  for (const route of [path, path + '?cached=1', '/filings/', '/filings/bad']) {
    for (const method of ['GET', 'HEAD', 'POST']) {
      const response = await handle(new Request(origin + route, {method}), {
        SEC_CONTACT: 'Researcher research@example.org', ASSETS: {fetch: unexpected},
      });
      assert.equal(response.status, 403);
      assert.equal(response.headers.get('cache-control'), 'no-store');
    }
  }
  assert.equal(requests, 0);
} finally {
  globalThis.fetch = originalFetch;
  globalThis.caches = originalCaches;
}
console.log('Original filing requests denied without cache, asset or upstream access.');
