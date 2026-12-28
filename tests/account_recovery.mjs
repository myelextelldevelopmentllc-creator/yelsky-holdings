// Private pipe for browser_account_recovery.py. No listening socket, service
// bindings, persistent database, external requests or real identities.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {DatabaseSync} from 'node:sqlite';
import {handle} from '../cloudflare/worker.mjs';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../cloudflare/migrations/0001_private_research.sql', import.meta.url), 'utf8'));
const storage = {
  prepare(sql) {
    const query = db.prepare(sql);
    return {
      bind(...args) {
        return {
          first: () => query.get(...args),
          all: () => ({results: query.all(...args)}),
          run: () => ({meta: query.run(...args)}),
        };
      },
    };
  },
  batch(statements) {
    db.exec('BEGIN');
    try {
      const results = statements.map(statement => statement.run());
      db.exec('COMMIT');
      return results;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  },
};

const env = {
  ACCESS_TEAM_DOMAIN: 'test.cloudflareaccess.com', ACCESS_AUD: 'fixture',
  PRIVATE_RESEARCH_EMAIL: 'owner@example.invalid', RESEARCH_DB: storage,
};
const pair = await crypto.subtle.generateKey({
  name:'RSASSA-PKCS1-v1_5', modulusLength:2048,
  publicExponent:new Uint8Array([1,0,1]), hash:'SHA-256',
}, false, ['sign','verify']);
const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
jwk.kid = 'fixture';
globalThis.fetch = async (url, options) => {
  assert.equal(url, 'https://test.cloudflareaccess.com/cdn-cgi/access/certs');
  assert.equal(options.redirect, 'error');
  return Response.json({keys:[jwk]});
};

const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
async function token(sub) {
  const now = Math.floor(Date.now()/1000);
  const header = encode({alg:'RS256', kid:jwk.kid});
  const claims = encode({
    iss:'https://test.cloudflareaccess.com', aud:['fixture'], iat:now, exp:now+300,
    email:sub === 'outside' ? 'external@example.invalid' : 'owner@example.invalid', sub,
  });
  const message = header + '.' + claims;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(message));
  return message + '.' + Buffer.from(signature).toString('base64url');
}

for await (const line of createInterface({input:process.stdin})) {
  const {url, method, headers, body, subject} = JSON.parse(line);
  assert.equal(new URL(url).hostname, '127.0.0.1');
  if (subject) headers['Cf-Access-Jwt-Assertion'] = await token(subject);
  const result = await handle(new Request(url, {method, headers, body:body ?? undefined}), env);
  assert.equal(result.headers.get('cache-control'), 'no-store');
  const packet = {status:result.status, headers:Object.fromEntries(result.headers), body:await result.text()};
  process.stdout.write(JSON.stringify(packet) + '\n');
}
db.close();
