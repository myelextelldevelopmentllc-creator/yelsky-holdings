"use strict";
const test=require("node:test"),fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const page=vm.runInNewContext(fs.readFileSync("research/funnel.js","utf8")+";diagnosticListingPage");
const rows=Array.from({length:5804},(_,i)=>({ticker:"Z"+i,exchange:"X",cik:String(i+1).padStart(10,"0"),name:"Group "+i}));
test("every row remains reachable on the largest page boundary and the final short page",()=>{
  const results=[];
  for(let offset=0;offset!=null;) {
    const r=page(rows,"",offset);
    assert.equal(r.total,5804);
    assert.equal(r.previous,offset===0?null:offset-100);
    assert.equal(r.indexes.length,offset<5800?100:4);
    results.push(...r.indexes);
    offset=r.next;
  }
  assert.deepEqual(results,rows.map((_,i)=>i));
  for(const bad of [-1,1,0.2,5900,Infinity,"0"]) assert.throws(()=>page(rows,"",bad),/Invalid listing page/);
});
test("exact CIK and ticker precede partial hits, including two exchanges for a symbol",()=>{
  const extra=rows.concat([{...rows[5803],ticker:"Z",exchange:"Y"},{...rows[5803],ticker:"Z",exchange:"N"}]);
  assert.deepEqual(Array.from(page(extra," z ").indexes.slice(0,2)),[5804,5805]);
  assert.deepEqual(Array.from(page(extra,"5804").indexes),[5803,5804,5805]);
  assert.equal(page(extra,"group 5803").total,3);
  assert.equal(page(extra,"No match").total,0);
});
