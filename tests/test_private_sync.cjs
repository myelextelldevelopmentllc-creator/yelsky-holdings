const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const values = new Map([['yelsky.brain.notes.1:NAS:TEST', '[{"thesis":"dated"}]']]);
let revision = 0;
const context = {
  localStorage: {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  },
  fetch: async (path, options) => {
    if (!options.method) return new Response(JSON.stringify({ revision }), { status: 200 });
    const body = JSON.parse(options.body);
    assert.equal(body.revision, revision);
    assert.equal(body.value, values.get('yelsky.brain.notes.1:NAS:TEST'));
    revision += 1;
    return new Response(JSON.stringify({ revision }), { status: 200 });
  },
};
vm.createContext(context);
vm.runInContext(fs.readFileSync('research/private_sync.js', 'utf8'), context);
const key = 'yelsky.brain.notes.1:NAS:TEST';
(async () => {
  await vm.runInContext('privateSaveRecord', context)(key);
  assert.equal(revision, 1);
  assert.equal(JSON.parse(values.get('yelsky.sync.revisions'))[key], 1);
  revision = 2;
  await assert.rejects(() => vm.runInContext('privateSaveRecord', context)(key), /Download and review/);
  console.log('Private Brain note save and conflict checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
