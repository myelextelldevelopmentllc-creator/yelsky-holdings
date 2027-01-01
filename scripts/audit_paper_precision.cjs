// Run against an isolated checkout before and after applying the two owner patches.
const assert = require("node:assert/strict");
const fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
function load(file, name) {
  const src = fs.readFileSync(path.resolve(__dirname, "../research", file), "utf8");
  return vm.runInNewContext(src + "\n;" + name);
}
const ledger = load("terminal_math.js", "TerminalMath.ledger");
const risk = load("graphite.js", "rollingRisk");
const row = (side, price, quantity=1, fee=0) => ({key:"A", side, price, quantity, fee});
const book = (...entries) => ledger(entries, new Map());
const errors = [];
let passed = 0;
function check(name, test) {
  try { test(); passed++; } catch (e) { errors.push({name, issue:e.message}); }
}
const d = row("deposit", 1), a = row("buy", 1);
for (const delta of [1e-9, Number.EPSILON]) {
  check("oversell "+delta, () => assert.throws(() => book(d,a,row("sell",1,1+delta)), /holdings/));
  check("excess cost "+delta, () => assert.throws(() => book(d,row("buy",1+delta)), /cash/));
}
check("no short from empty", () => assert.throws(() => book(d,row("sell",1,1e-12)), /holdings/));
check("fractional liquidation", () => {
  const result = book(row("deposit",.3), row("buy",1,.1), row("buy",1,.2), row("sell",1,.3));
  assert.equal(result.positions[0].quantity,0);
  assert.equal(result.positions[0].cost,0);
  assert.equal(result.cash,.3);
});
check("fractional purchase with fee", () => {
  const result = book(row("deposit",.03),row("buy",.1,.2,.01));
  assert.equal(result.cash,0);
  assert.equal(result.positions[0].cost,.03);
  assert.equal(result.equity,null);
});
check("exact withdrawal", () => assert.equal(book(d,row("withdraw",.9),row("withdraw",.1)).cash,0));
check("fee below unit last place", () => assert.throws(() => book(d,row("buy",1,1,1e-22)), /cash/));
check("aggregate overflow", () => assert.throws(() => book(...[1,2].map(()=>row("deposit",1e308))),/numeric/));
const series=(r,b)=>Array.from({length:21},(_,i)=>({day:i,r:r(i),b:b(i)}));
for(const scale of [1e-2,1e-9,1e-15,1e-165]) {
  const data=series(i=>i%2?scale:-scale,i=>i%2?-scale:scale);
  check("opposite sleeves "+scale,()=>{
    const p=risk(data,20,0).path[0];
    assert.equal(p.target,.5);assert.equal(p.beta,-1);assert.equal(p.turn,.5);
    data[20].b=.07;
    assert.equal(risk(data,20,0).path[0].beta,-1);
  });
}
check("tied sleeves",()=>{
  const data=series(i=>i%2?.2:.3,i=>i%2?.1:.2);
  assert.equal(risk(data,20,0).path[0].target,null);
});
check("small dispersion on a common level",()=>{
  const data=series(i=>i%2?.1000000001:.1,i=>i%2?.1:.1000000001);
  const p=risk(data,20,0).path[0];
  assert.equal(p.beta,-1);assert.equal(p.target,.5);
});
check("zero variance",()=>{
  const p=risk(series(i=>i%2?.01:-.01,()=>.1),20,0).path[0];
  assert.equal(p.beta,null);assert.equal(p.target,0);
});
console.log(JSON.stringify({passed, failed:errors.length,errors},null,2));
if (errors.length) process.exitCode=1;
