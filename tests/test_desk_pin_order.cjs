"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {reorderPin:move,filterRecentTargets:filter}=vm.runInNewContext(
  fs.readFileSync("research/terminal_shell.js","utf8")+";({reorderPin,filterRecentTargets})");
const entries=Object.freeze(Array.from({length:40},(_,i)=>Object.freeze({key:String(i)})));
for(const [i,j] of [[0,1],[2,1],[38,39],[39,38],[4,4],[0,39],[39,0]]) {
  const next=move(entries,i,j);
  assert.equal(next.length,40);
  assert.equal(next[j],entries[i]);
  assert.equal(new Set(next).size,40);
  assert.deepEqual(move(next,j,i),entries);
  assert.equal(entries[i].key,String(i));
}
for(const i of [-1,1.1,40,null,"3",NaN,Infinity]){
  assert.throws(()=>move(entries,i,1));
  assert.throws(()=>move(entries,0,i));
}
const recent=[{name:"10-Q filing · MSFT / NASDAQ"},{name:"10-Q filing · AAPL / NASDAQ"},
  {name:"Risk"},{name:"Annual receipts · MSFT"}];
const describe=x=>x.name;
assert.deepEqual(filter(recent,describe," msft   10-q "),[recent[0]]);
assert.deepEqual(filter(recent,describe,"FIlInG"),recent.slice(0,2));
assert.deepEqual(filter(recent,describe,".*"),[]);
assert.equal(filter(recent,describe,"  "),recent);
assert.equal(filter(recent,describe,"msft").length,2);
assert.equal(recent.length,4);
