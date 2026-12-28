const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('research/private_sync.js', 'utf8');
const key = 'yelsky.brain.notes.1:NAS:TEST', draft = 'yelsky.model.TEST';
const checkpoint = 'yelsky.sync.revisions', account = 'a'.repeat(64);
const notes = [{key, value:'updated', revision:2}, {key:draft, value:'draft', revision:3}];

function browser() {
  const values = {[key]:'initial'};
  const actions = new Map();
  const state = {account, revision:0, writes:[], values, pages:[], requests:[]};
  const storage = Object.create({
    getItem(name) {return this[name] ?? null;},
    setItem(name,value) {
      if (name === state.full) {
        state.full = null;
        throw Error('Storage full');
      }
      this[name] = value;
    },
    removeItem(name) {delete this[name];},
  });
  Object.assign(storage,values);
  state.values = storage;
  const context = vm.createContext({
    localStorage:storage, confirm:()=>true,
    interfaceNode:()=>({append(){}}), $:()=>({append(){}}),
    action(name, handler) {actions.set(name,handler);return {};},
    async fetch(path,options) {
      if (path === '/api/session') return Response.json({authenticated:true,account:state.account});
      state.requests.push({path,options});
      if (path.startsWith('/api/records/')) {
        if (!options.method) return Response.json({revision:state.revision});
        state.writes.push(JSON.parse(options.body));
        return Response.json({revision:++state.revision});
      }
      state.beforePage?.();
      const page = state.pages.shift();
      return page instanceof Response ? page : Response.json(page);
    },
  });
  state.save = vm.runInContext('' + source + '\ninitPrivateSync(); privateSaveRecord',context);
  state.download = actions.get('Download private research');
  state.upload = actions.get('Upload browser research');
  return state;
}

test('Brain save enforces current revision and account on read and write',async()=>{
  const b = browser();
  await b.save(key);
  assert.deepEqual(b.writes,[{revision:0,value:'initial'}]);
  assert.equal(JSON.parse(b.values[checkpoint])[key],1);
  b.revision=2;
  await assert.rejects(()=>b.save(key),/Download and review/);
  assert.equal(b.writes.length,1);
  for(const {options} of b.requests) {
    assert.equal(options.headers?.['X-Yelsky-Account'],account);
    assert.equal(options.redirect,'error');
  }
});

test('a different signed-in account cannot reuse revisions, read previous records or upload local notes',async()=>{
  const b = browser();
  await b.save(key);
  const before={...b.values};
  b.account='b'.repeat(64);
  b.requests=[];
  b.pages=[{records:notes,next:null}];
  await b.upload();
  await b.download();
  await assert.rejects(()=>b.save(key),/account/i);
  assert.deepEqual({...b.values},before);
  assert.deepEqual(b.requests,[]);
});

test('legacy local revision is insufficient to overwrite an existing remote record',async()=>{
  const b = browser();
  b.values[checkpoint]=JSON.stringify({[key]:1});
  b.revision=1;
  await assert.rejects(()=>b.save(key),/Download and review/);
  assert.deepEqual(b.writes,[]);
});

test('storage exhaustion rolls back overwritten and newly restored values including the checkpoint',async()=>{
  for (const full of [draft,checkpoint]) {
    const b = browser();
    b.full=full;
    b.pages=[{records:notes,next:null}];
    await b.download();
    assert.deepEqual({...b.values},{[key]:'initial'});
  }
});

test('a local edit during a download survives the response',async()=>{
  const b = browser();
  b.beforePage=()=>{b.values[key]='new local edit';};
  b.pages=[{records:notes,next:null}];
  await b.download();
  assert.deepEqual({...b.values},{[key]:'new local edit'});
});

test('failed second page and duplicate keys do not partially overwrite local records',async()=>{
  for (const second of [new Response(null,{status:412}),{records:notes,next:null}]) {
    const b = browser();
    b.pages=[{records:[notes[0]],next:key},second];
    await b.download();
    assert.deepEqual({...b.values},{[key]:'initial'});
  }
});

test('multi-page downloads preserve device-only settings and allow subsequent manual upload',async()=>{
  const b = browser();
  const shelf='yelsky.shell.v1.templates';
  b.values[shelf]='local';
  b.pages=[{records:[notes[0]],next:key},{records:[notes[1],{key:shelf,value:'server',revision:1}],next:null}];
  await b.download();
  assert.equal(b.values[key],'updated');
  assert.equal(b.values[draft],'draft');
  assert.equal(b.values[shelf],'local');
  assert.equal(JSON.parse(b.values[checkpoint])[draft],3);
  assert.equal(b.requests.length,2);
  for (const {options} of b.requests) assert.equal(options.headers?.['X-Yelsky-Account'],account);
  b.revision=2;
  await b.upload();
  assert.deepEqual(b.writes,[{revision:2,value:'updated'},{revision:3,value:'draft'}]);
});
