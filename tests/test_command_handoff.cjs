const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const {test}=require("node:test");
const shell=fs.readFileSync("research/terminal_shell.js","utf8");
const source=fs.readFileSync("research/terminal.js","utf8");
const search=vm.runInNewContext(shell+"\n"+source.slice(source.indexOf("function terminalListingRows("),
  source.indexOf("function terminalSelect(row)"))+";terminalListingRows");
const rows=Array.from({length:83},(_,i)=>({ticker:"XY."+i,name:"One Group",
  cik:"0000000088",exchange:i%2?"One":"Two",sic:"3712"}));
const extra={ticker:"XY",cik:"0000000040",name:"Different",exchange:"Two",sic:"1122"};
const listings=[...rows,extra];
test("Classic issuer, venue and SIC queries preserve all published classes",()=>{
  for (const q of ["CIK 88", "CIK:0000000088","3712","one group"])
    assert.deepEqual(Array.from(search(listings,q)),rows);
  for(const q of ["CIK 00000000088","CIK 88@Two","XY.82@One","XY.1@","XY@Two@Two"])
    assert.equal(search(listings,q).length,0);
  assert.equal(search(listings,"XY.82@two US Equity")[0],rows[82]);
  assert.equal(search(listings,"XY@Two")[0],extra);
  assert.equal(search(listings,"xy")[0],extra);
  assert.equal(search(listings,"  ").length,84);
});
