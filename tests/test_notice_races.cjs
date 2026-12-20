"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const test=require("node:test");
const src=fs.readFileSync("research/terminal.js","utf8");
const receipts="yelsky.terminal.noticeReceipts";
function fixture(){
  const rules=[{key:"1:X:A",direction:"above",level:10}];
  const quote={close:11,currency:"USD",adjustment_policy:"unadjusted",source:"Test",as_of:"2026-11-16"};
  const row={ticker:"A",exchange:"X",cik:"1",market_price:quote};
  const report={rows:[row],as_of:"2026-11-17"};
  const calls=[],storage=new Map(),tokens=new Map();
  const f={rules,report,row,quote,calls,storage,saved:JSON.stringify(rules),active:true};
  const host={
    append(toggle,state){f.state=state;f.toggle=toggle;},
    contains(node){return f.active && node===f.state;},
    getClientRects(){return [{}];}
  };
  class Notification{
    static permission="granted";
    constructor(title,options){
      if(f.reject){f.beforeFailure?.();throw Error("Simulated delivery failure");}
      calls.push([title,options.body]);
    }
  }
  // Stable, distinct test tokens isolate receipt ordering from browser hashing.
  const crypto={subtle:{async digest(algorithm,bytes){
    assert.equal(algorithm,"SHA-256");
    const id=Array.from(bytes).join(",");
    if(!tokens.has(id)) tokens.set(id,tokens.size+1);
    return new Uint8Array(32).fill(tokens.get(id)).buffer;
  }}};
  const navigator={locks:{async request(key,fn){
    assert.equal(key,receipts);f.beforeLock?.();return fn();
  }}};
  const app=vm.runInNewContext(src+
    ";terminalState.tab='alerts';terminalNoticesOn=true;"+
    "({check:terminalPriceRule,run:terminalPriceNotices,off:()=>{terminalNoticesOn=false}})",{
    securityKey:r=>[r.cik,r.exchange,r.ticker].join(":"),
    report,crypto,navigator,Notification,TextEncoder,
    window:{isSecureContext:true,Notification,crypto},interfaceNode:()=>({setAttribute(){}}),
    readPreference:key=>{assert.equal(key,"yelsky.terminal.alerts");return f.saved;},
    localStorage:{
      getItem:key=>storage.get(key)??null,
      setItem:(key,v)=>{if(f.full)throw Error("Full");storage.set(key,v);},
      removeItem:key=>storage.delete(key)
    }
  });
  f.send=async()=>{
    const matches=rules.map(r=>app.check(r,report.rows,report.as_of).match).filter(Boolean);
    await app.run(host,matches,rules);
    return f.state.textContent;
  };
  f.off=app.off;f.permission=v=>Notification.permission=v;
  return f;
}
test("late quote, source, cutoff and identity changes never consume a receipt",async()=>{
  for(const change of [f=>f.quote.close=15,f=>f.quote.source="Corrected",f=>f.row.market_price=null,
    f=>f.report.as_of="2026-11-16",f=>f.report.rows.push(f.row),f=>f.report.rows=[],f=>f.quote.ticker="B"]){
    const f=fixture();f.beforeLock=()=>change(f);
    assert.match(await f.send(),/Snapshot changed/);
    assert.equal(f.calls.length,0);
    assert.equal(f.storage.size,0);
  }
});
test("revoked permission, off, removed view, concurrent edit, absent close",async()=>{
  for(const change of [f=>f.permission("denied"),f=>f.off(),f=>f.active=false,f=>f.saved="[]"]){
    const f=fixture();f.beforeLock=()=>change(f);await f.send();
    assert.equal(f.calls.length,0);assert.equal(f.storage.size,0);
  }
  const f=fixture();f.row.market_price=null;
  assert.match(await f.send(),/no matching/);
  assert.equal(f.storage.size,0);
});
test("a 500-receipt boundary preserves all current matches and generic wording",async()=>{
  const f=fixture();
  assert.match(await f.send(),/requested/);
  assert.equal(f.calls[0].join("|"),"YELSKY|A snapshot rule matched. Open Price rules to review.");
  const old=JSON.parse(f.storage.get(receipts));
  for(let i=0;i<499;i++)old.push(i.toString(16).padStart(64,"0"));
  f.storage.set(receipts,JSON.stringify(old));
  f.rules.push({...f.rules[0],level:9});
  f.saved=JSON.stringify(f.rules);
  assert.match(await f.send(),/requested/);
  const latest=JSON.parse(f.storage.get(receipts));
  assert.equal(latest.length,500);
  assert.ok(latest.includes(old[0]));
  assert.ok(!latest.includes(old[1]));
  assert.equal(new Set(latest).size,500);
  assert.match(await f.send(),/already checked/);
  assert.equal(f.calls.length,2);
});
test("failure rolls back only our own write and allows a retry",async()=>{
  for(const old of [null,JSON.stringify(["c".repeat(64)])]){
    const f=fixture();
    if(old!==null) f.storage.set(receipts,old);
    f.reject=true;
    assert.match(await f.send(),/unavailable/);
    assert.equal(f.storage.get(receipts)??null,old);
    f.reject=false;
    assert.match(await f.send(),/requested/);
    assert.equal(f.calls.length,1);
  }
  const f=fixture();f.reject=true;
  const other=JSON.stringify(["f".repeat(64)]);
  f.beforeFailure=()=>f.storage.set(receipts,other);
  await f.send();assert.equal(f.storage.get(receipts),other);
});
test("invalid or unwritable receipt storage blocks delivery without data loss",async()=>{
  for(const old of ["{","{}",'["bad"]',JSON.stringify(Array(501).fill("a".repeat(64)))]){
    const f=fixture();f.storage.set(receipts,old);
    assert.match(await f.send(),/unavailable/);
    assert.equal(f.storage.get(receipts),old);assert.equal(f.calls.length,0);
  }
  const f=fixture();f.full=true;
  assert.match(await f.send(),/unavailable/);
  assert.equal(f.calls.length,0);
});
