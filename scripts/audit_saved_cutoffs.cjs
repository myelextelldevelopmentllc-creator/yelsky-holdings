// Use the frozen checkout and then the isolated proposal. No provider or mounted production site.
const fs=require("node:fs"), vm=require("node:vm"), assert=require("node:assert/strict");
const code=fs.readFileSync("research/terminal_shell.js","utf8");
const api=vm.runInNewContext(code.slice(code.indexOf("function linkedFilingDates("),code.indexOf("function mountPublicFields("))+
  ";({linkedFilingDates,workspaceClocks,publishedBoundaries})");
const pub={through:"2026-10-27",ids:["official-fx-reference"]};
const valid={version:1,basis:"public",sec:"2026-10-27",publications:pub};
const check=value=>api.workspaceClocks(value,"2026-12-31",["official-fx-reference","bea-payments"]);
assert.equal(check(valid),valid);
assert.equal(api.linkedFilingDates(valid.sec,"2026-12-31").before,"2026-10-28");
assert.equal(api.publishedBoundaries(pub.through,"2026-12-31")["datetime-local"],"2026-10-27T23:59");
const empty={...valid,sec:null,publications:null};
assert.equal(check(empty),empty);
const errors=[null,{},...[
  {basis:"known"},{version:"1"},{sec:"2026-12-31"},{sec:"2026-02-29"},{sec:"1899-12-31"},
  {sec:"2027-01-01"},{sec:undefined},{publications:undefined},
  ...[{ids:[]},{ids:["unknown"]},{ids:[...pub.ids,...pub.ids]},{through:"2026-13-01"},{through:"2027-01-01"}]
    .map(part=>({publications:{...pub,...part}}))
].map(part=>({...valid,...part}))];
for (const input of errors) assert.throws(()=>check(input));
console.log("Saved clock schema and calendar controls passed",4+errors.length);
// Exercise the actual parser without pairing, private records or vault traffic.
const vault=fs.readFileSync("research/vault.js","utf8");
const validate=vm.runInNewContext(vault.slice(0,vault.indexOf("function mergeWorkspaces("))+";checkVaultTemplates",{
  ...api, report:{rows:[],as_of:"2026-12-31"}, securityKey:()=>null, viewNames:{desk:"Desk"},
  document:{querySelectorAll:()=>[]},researchDestinations:()=>[],$:()=>({options:[{value:"revenue"}]})
});
const original={research:"",inspector:"",entities:{},open:false,metric:"revenue"};
const encode=layout=>JSON.stringify([{name:"Day",target:{route:"desk",tab:null,key:null},layout}]);
validate(encode(original));
validate(encode({...original,clocks:valid}));
for (const clocks of [...errors.filter(x=>x?.publications!==undefined),empty,
  {...valid,unexpected:true},{...valid,publications:{...pub,extra:"unknown"}}]) {
  assert.throws(()=>validate(encode({...original,clocks})),/incompatible/);
}
assert.throws(()=>validate(encode({...original,unknown:true})),/incompatible/);
console.log("Legacy, linked, unknown-key and invalid nested date template checks passed");
