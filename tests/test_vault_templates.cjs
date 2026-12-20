const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const test=require("node:test");
const key="0000320193:NASDAQ:AAPL";
const source=["private_sync","terminal_shell","vault"].map(file=>
  fs.readFileSync("research/"+file+".js","utf8")).join("\n");
const {checkVaultTemplates:check,privateRecordKey,vaultTemplates,mergeVault,mergeWorkspaces}=vm.runInNewContext(
  source+';publicationRouter={valid:code=>code==="RATES"};({checkVaultTemplates,privateRecordKey,vaultTemplates,mergeVault,mergeWorkspaces})',{
    viewNames:{desk:"Desk",terminal:"Terminal",news:"News"},
    report:{rows:[key]},securityKey:x=>x,
    document:{querySelectorAll:()=>[{dataset:{terminalTab:"charts"}}]},
    $:()=>({options:[{value:"revenue"}]})
  });
const workspace=(name="Annual")=>({name,target:{route:"terminal",tab:"charts",key},
  layout:{research:"A",inspector:"B",open:true,entities:{A:key,B:null},metric:"revenue",
          dock:{edge:"left",size:30},releases:{first:"bank-stress-history",second:"bea-payments",split:40}}});
const pack=(...items)=>JSON.stringify(items);

test("encrypted workspace key stays outside plaintext research sync",()=>{
  for(const k of [vaultTemplates,"yelsky.shell.v1.recent","yelsky.shell.v1.pins","yelsky.shell.v1.templates.token"])
    assert.equal(privateRecordKey(k),false);
  assert.equal(privateRecordKey("yelsky.note.annual"),true);
  check(pack(workspace()));
  check(pack({...workspace(),target:{route:"news",tab:null,key,panel:"filing-monitor",issuerFilter:true}}));
  check(pack({...workspace(),target:{route:"desk",tab:null,key:null,publication:"RATES"}}));
  check("[]");
});

test("reject malformed, unrecognized and hidden data across all nested fields",()=>{
  for(const value of ["{","null","{}",pack(null),pack(workspace(),workspace()),
    pack(...Array.from({length:21},(_,i)=>workspace("N"+i))),
    pack(workspace()).replace('"name"', '"name":"hidden","name"')])
    assert.throws(()=>check(value),/Invalid or incompatible/);
  for(const mutate of [
    t=>t.secret="hidden",t=>t.name="a".repeat(49),t=>t.name=" ",t=>t.name="A\nB",
    t=>t.target.key="unknown",t=>t.target.route="__proto__",t=>t.target.tab="unknown",
    t=>t.target.providerToken="hidden",t=>t.target.publication="RATES",t=>t.target.issuerFilter=true,
    t=>t.target.panel="filing-monitor",t=>delete t.layout,t=>t.layout.history=[],
    t=>t.layout.open="yes",t=>t.layout.research="C",t=>t.layout.metric="unknown",
    t=>t.layout.entities.A="hidden",t=>t.layout.entities.token="hidden",
    t=>t.layout.dock.size=45,t=>t.layout.dock.edge="unknown",t=>t.layout.dock.credentials="hidden",
    t=>t.layout.releases.split=99,t=>t.layout.releases.second="bank-stress-history",
    t=>t.layout.releases.first="unknown",t=>t.layout.releases.secret="hidden"
  ]) {
    const record=workspace();
    mutate(record);
    assert.throws(()=>check(pack(record)),/Invalid or incompatible/,String(mutate));
  }
});

test("merge disjoint names, converge in one update and require an explicit deletion",()=>{
  const a=workspace("A"), b=workspace("B"), c=workspace("C");
  const records=raw=>new Map([[vaultTemplates,raw]]);
  const merged=mergeVault(records(pack(a)),records(pack(b,a)),records(pack(c,a)));
  assert.equal(merged.conflicts.length,0);
  const together=merged.merged.get(vaultTemplates);
  assert.deepEqual(JSON.parse(together),[c,a,b]);
  assert.equal(mergeWorkspaces(pack(c,a),pack(c,a),together).value,together);
  assert.equal(mergeWorkspaces(pack(a),pack(a),"[]").value,"[]");
  assert.equal(mergeWorkspaces(pack(a),"[]",pack(a)).value,"[]");
  assert.throws(()=>mergeWorkspaces(pack(a),pack(a),undefined),/missing/);
  assert.throws(()=>mergeWorkspaces(pack(a),undefined,pack(a)),/missing/);
  assert.throws(()=>mergeWorkspaces(undefined,pack(a),pack(...Array.from({length:20},(_,i)=>workspace("B"+i)))),/exceed/);
});

test("conflicting edit and deletion are reviewed by name without losing other entries",()=>{
  const a=workspace("A"),b=workspace("B"),c=workspace("C"), edit=workspace("A");
  edit.layout.dock.edge="below";
  const inputs=[pack(a),pack(b,edit),pack(c)];
  assert.deepEqual([...mergeWorkspaces(...inputs).conflicts],["A"]);
  assert.deepEqual(JSON.parse(mergeWorkspaces(...inputs,()=>false).value),[c,b,edit]);
  assert.deepEqual(JSON.parse(mergeWorkspaces(...inputs,()=>true).value),[c,b]);
});
