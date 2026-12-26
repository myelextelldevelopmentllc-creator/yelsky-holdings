const {test}=require("node:test");
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const lookup=vm.runInNewContext(fs.readFileSync("research/terminal_shell.js","utf8")+";directoryLookup");
const rows=Array.from({length:81},(_,i)=>({cik:"0000000171",exchange:i%2?"N":"Q",
  ticker:"XY."+i,name:"Example Classes"}));
test("pages cover every class once and carry the whole-set ambiguity",()=>{
  for(const term of ["CIK 171","CIK:0000000171","example classes"]) {
    const seen=[];
    for(let i=0;i<4;i++) {
      const result=lookup(rows,term,i*40);
      assert.equal(result.count,81);
      assert.equal(result.ambiguous,term.startsWith("CIK"));
      assert.equal(result.rows.length,[40,40,1,0][i]);
      seen.push(...result.rows);
    }
    assert.deepEqual(seen,rows);
  }
});
test("invalid offsets and qualified misses cannot leak unrelated results",()=>{
  for(const x of [true,null,-1,NaN,Infinity,0.1,"40",1e30])
    assert.throws(()=>lookup(rows,"CIK 171",x),/offset/);
  for(const term of ["CIK:", "CIK:17x","XY.80@N","XY.80@N@Q"])
    assert.equal(lookup(rows,term,40).count,0);
  assert.equal(lookup(rows,"XY.80@Q").rows[0],rows[80]);
  assert.equal(lookup(rows,"XY.80@Q",40).rows.length,0);
  assert.equal(lookup(rows,"XY.8").count,1);
});
