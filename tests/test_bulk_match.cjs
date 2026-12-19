const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const code=fs.readFileSync("research/interface.js","utf8");
const {bulkSymbols:parse,bulkCandidates:check}=vm.runInNewContext(code.slice(code.indexOf("function bulkSymbols("))+";({bulkSymbols,bulkCandidates})");
const rows=parse("\uFEFFTicker\r\naapl\r\n\r\n=A2\r\nAAPL\r\nBRK.B\n");
assert.equal(rows.length,5);
assert.equal(rows[3].line,5);
assert.equal(rows[0].symbol,rows[3].symbol);
assert.equal(rows[1].symbol,null);
assert.equal(rows[2].symbol,null);
assert.equal(rows[4].symbol,"BRK.B");
assert.throws(()=>parse("ticker\n"+"A\n".repeat(101)));
assert.throws(()=>parse("ticker,amount\nA,25"));
const result={symbol:"A",checked:1,candidates:[{figi:"ABCDEFGHIJKL"},{shareClassFIGI:"MNOPQRSTUVWX"}]};
assert.equal(check(result,"A").candidates.length,2);
assert.throws(()=>check(result,"B"));
for (const candidates of [[{}],[{figi:"bogus"}],Array(21).fill(result.candidates[0])])
  assert.throws(()=>check({...result,candidates},"A"));
console.log("Bulk preview order, validation, caps and candidate separation passed");
