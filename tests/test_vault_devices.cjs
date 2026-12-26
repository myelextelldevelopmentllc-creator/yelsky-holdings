"use strict";
const assert = require("node:assert/strict");

// Private pipe used only by browser_vault_devices.py. Exercise the actual
// origin, bearer routing, If-Match and deletion path against disposable maps.
async function vaultFixture() {
  const {default:worker, GraphiteStore}=await import("../cloudflare/connected.mjs");
  const stores=new Map();
  const env={LIMIT:{limit:()=>({success:true})}, STORE:{
    idFromName:name=>name,
    get(name) {
      if(!stores.has(name)) {
        const storage=new Map();
        storage.put=storage.set;
        storage.transaction=fn=>fn(storage); // one request at a time on the pipe
        stores.set(name,new GraphiteStore({storage}));
      }
      const store=stores.get(name);
      return {fetch(request) {
        assert.ok(!request.headers.has("Authorization"));
        return store.fetch(request);
      }};
    }
  }};
  globalThis.fetch=()=>{throw Error("External request forbidden")};
  const input=require("node:readline").createInterface({input:process.stdin});
  for await (const line of input) {
    const {method,headers,body}=JSON.parse(line);
    if(method==="PUT") {
      assert.ok(/^[A-Za-z0-9_-]{40,900000}$/.test(body));
      headers["Content-Length"]=String(body.length);
    }
    const request=new Request("https://fixture.invalid/vault",{method,headers,body:body??undefined});
    const response=await worker.fetch(request,env);
    const packet={status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()};
    process.stdout.write(JSON.stringify(packet)+"\n");
  }
}

if(process.argv[2]==="--fixture" && !process.stdin.isTTY && !process.stdout.isTTY) {
  vaultFixture().catch(()=>{process.exitCode=1;process.stdin.destroy();});
} else {
  const test=require("node:test"),vm=require("node:vm"),fs=require("node:fs");
  const source=fs.readFileSync("research/vault.js","utf8");
  const {mergeVault,continuesVaultSnapshot:continues}=vm.runInNewContext(
    source+";({mergeVault,continuesVaultSnapshot})");

  test("only unchanged or advancing snapshots may proceed to authenticated sync",()=>{
    const previous={revision:4,box:"saved"};
    assert.equal(continues(previous,{...previous}),true);
    assert.equal(continues(previous,{revision:7,box:"newer"}),true);
    for(const item of [null,undefined,{}, {revision:4,box:"different"},
      ...[0,-1,3,4.5,"5",NaN,2**53].map(revision=>({revision,box:"saved"}))])
      assert.equal(continues(previous,item),false);
  });

  test("an uncertain commit cannot resolve an undo, including a workspace or watchlist",()=>{
    const note="yelsky.note.undo", watch="yelsky.watchlist.v1", shelf="yelsky.shell.v1.templates";
    const base=new Map([[note,"before"],[watch,'["first"]'],[shelf,'[{"name":"saved"}]']]);
    const removed=new Map([[watch,"[]"],[shelf,"[]"]]);
    assert.deepEqual(Object.fromEntries(mergeVault(base,base,removed).merged),Object.fromEntries(removed));
    const result=mergeVault(base,base,removed,undefined,true);
    assert.deepEqual([...result.conflicts],[note,watch,"saved"]);
    assert.deepEqual(Object.fromEntries(result.merged),Object.fromEntries(base));
    assert.equal(mergeVault(base,base,removed,()=>true,true).merged.get(shelf),"[]");
    assert.deepEqual([...mergeVault(base,removed,removed,undefined,true).conflicts],[]);
  });

  test("deleted notes and edited journals need review without discarding disjoint records",()=>{
    const note="yelsky.note.fixture", journal="yelsky.investment.1234";
    const base=new Map([[note,"start"],[journal,"original"]]);
    const a=new Map([[journal,"first"],["yelsky.note.left","left"]]);
    const b=new Map([[note,"edit"],[journal,"second"],["yelsky.note.right","right"]]);
    const before=[base,a,b].map(x=>[...x]);
    for(const [local,remote] of [[a,b],[b,a]]) {
      const {merged,conflicts}=mergeVault(base,local,remote);
      assert.deepEqual([...conflicts],[note,journal]);
      assert.equal(merged.get(note),local.get(note));
      assert.equal(merged.get(journal),local.get(journal));
      for(const side of ["left","right"])assert.equal(merged.get("yelsky.note."+side),side);
    }
    assert.deepEqual([base,a,b].map(x=>[...x]),before);
  });
}
