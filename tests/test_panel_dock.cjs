const assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm");
const {inspectorDock: dock, windowLinkName: name} = vm.runInNewContext(
  fs.readFileSync("research/terminal_shell.js","utf8")+";({inspectorDock,windowLinkName})");
for (const edge of ["left","right","above","below"])
  for (const size of [20,32,42]) assert.deepEqual({...dock({edge,size})},{edge,size});
for (const size of ["20",19,43,22.1,Infinity,NaN,null])
  assert.deepEqual({...dock({edge:"__proto__",size})},{edge:"right",size:25});
assert.equal(dock().size,25);
const snapshot={snapshot_id:"a".repeat(64),sec_issuers:3,as_of:"2026-11-17"};
assert.ok(name(snapshot,"A"));
assert.notEqual(name(snapshot,"A"),name(snapshot,"B"));
assert.notEqual(name(snapshot,"A"),name({...snapshot,as_of:"2026-11-16"},"A"));
assert.notEqual(name(snapshot,"A"),name({...snapshot,snapshot_id:"b".repeat(64)},"A"));
assert.equal(name(snapshot,""),null);
for (const bad of [{sec_issuers:0},{snapshot_id:""},{as_of:null}])
  assert.equal(name({...snapshot,...bad},"A"),null);
console.log("Four dock edges, bounded sizes, old layouts, issuer snapshot, date and link-group isolation passed.");
