const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const context = vm.createContext({});
vm.runInContext(fs.readFileSync("research/model_suite.js","utf8"), context);
const {sponsorReturns, buyoutCase, partsValuation, componentWacc} = context;
const close = (x,y) => assert.ok(Math.abs(x-y) < 1e-9, x+" != "+y);
close(sponsorReturns(100,[0,121]).irr,0.1);
close(sponsorReturns(100,[10,110]).irr,0.1);
close(sponsorReturns(100,[0,25]).irr,-0.5);
close(sponsorReturns(100,[10,10,150]).moic,1.7);
assert.equal(sponsorReturns(100,[0,0]).irr,null);
assert.throws(() => sponsorReturns(100,[10,-2,100]));
assert.throws(() => sponsorReturns(0,[1]));
assert.throws(() => sponsorReturns(1,[]));
assert.equal(sponsorReturns(100,[100]).irr,0);
assert.equal(sponsorReturns(100,[40,0,60]).irr,0);
for (const [investment,payout,periods] of [[1e15,0.001,1],[1e15,0.001,30],
  [1e-6,1e15,1],[1e15,Number.MIN_VALUE,1],[1e15,Number.MIN_VALUE,30]]) {
  const result=sponsorReturns(investment,[...new Array(periods-1).fill(0),payout]);
  assert.ok(Number.isFinite(result.irr));
  const expected=(Math.log(payout)-Math.log(investment))/periods;
  close(result.logGross,expected);
  assert.ok(Math.abs(result.irr-Math.expm1(expected))<=1e-12*Math.max(1,Math.abs(result.irr)));
}
// An extreme first payment followed by a later positive receipt still
// gives a finite solution. Reprice in log space to avoid underflow.
const small=sponsorReturns(1e15,[0.001,0,1e-9]);
const logValue=(amount,year)=>Math.exp(Math.log(amount)-year*small.logGross);
close((logValue(0.001,1)+logValue(1e-9,3))/1e15,1);
assert.ok(sponsorReturns(100,[99.999]).irr<0);
assert.ok(sponsorReturns(100,[100.001]).irr>0);
const terms = {entry:100,fees:5,senior:40,junior:10,seniorRate:0.05,juniorRate:0.1,
  cashFlows:[33,31.5],exitEbitda:10,exitMultiple:10};
const result = buyoutCase(terms);
close(result.invested,55);
close(result.periods[0].interest,3);
close(result.periods[0].senior,10);
close(result.periods[0].junior,10);
close(result.periods[1].interest,1.5);
close(result.periods[1].distribution,10);
close(result.scenarios[1].moic,2);
close(result.scenarios[1].irr,Math.sqrt(2)-1);
close(result.scenarios[0].ev,90);
close(result.scenarios[2].ev,110);
const loss = buyoutCase({...terms,cashFlows:[3],exitMultiple:2}).scenarios[1];
close(loss.shortfall,30);
close(loss.moic,0);
assert.equal(loss.irr,null);
assert.throws(() => buyoutCase({...terms, cashFlows:[2]}), /cover interest/);
assert.throws(() => buyoutCase({...terms, senior:95}));
assert.throws(() => buyoutCase({...terms, fees:null}));
const a = {name:"A",multiple:10,ebitda:10,stake:0.5};
const b = {name:"B",multiple:5,ebitda:20,stake:1};
const parts = partsValuation([a,b],10,25,5);
close(parts.enterprise,145);
close(parts.equity,130);
assert.throws(() => partsValuation([a,{...b,name:" a "}],10,25,5));
assert.throws(() => partsValuation([a,{...b,stake:2}],10,25,5));
for (const multiple of [0,-0,-1,100.001,NaN,null,"10"]) {
  assert.throws(()=>partsValuation([a,{...b,multiple}],10,25,5),/segment multiple/i);
}
close(partsValuation([a,{...b,multiple:0.25}],10,25,5).equity,35);
close(partsValuation([a,{...b,multiple:100}],10,25,5).equity,2030);
close(partsValuation([a,{...b,stake:0}],10,25,5).equity,30);
close(partsValuation([a,{...b,ebitda:0}],10,25,5).equity,30);
const capital = {equity:60,debt:40,riskFree:0.04,beta:1.2,premium:0.05,borrowing:0.06,tax:0.25};
close(componentWacc(capital).wacc,0.078);
close(componentWacc({...capital, debt:0}).wacc,0.10);
assert.throws(() => componentWacc({...capital, tax:25}));
assert.throws(() => componentWacc({...capital, riskFree:null}));
console.log("Sponsor returns, buyout waterfall, shortfalls, sum of parts, CAPM WACC and invalid inputs passed.");

// A fixed USD-million tolerance must not finance an entire interest payment.
const smallDebt={...terms,senior:1e-9,seniorRate:0.05,junior:0,fees:0,cashFlows:[0]};
assert.throws(()=>buyoutCase(smallDebt),/cover interest/);
assert.throws(()=>buyoutCase({...smallDebt,cashFlows:[4.99999e-11]}),/cover interest/);
assert.equal(buyoutCase({...smallDebt,senior:3,seniorRate:0.1,cashFlows:[0.3]}).periods[0].first,0);
assert.equal(buyoutCase({...smallDebt,seniorRate:0}).periods[0].interest,0);
assert.equal(context.dealAmount(0),"0.00");
assert.equal(context.dealAmount(-0),"0.00");
assert.equal(context.dealAmount(1e-6),"1.000e-6");
assert.equal(context.dealAmount(-1e-6),"-1.000e-6");
assert.equal(context.dealAmount(0.0001),"0.0001");
assert.equal(context.dealAmount(1200.70),"1,200.70");
assert.equal(context.dealAmount(5e-324),"4.941e-324");
console.log("Deal cash scale, signed nonzero display and interest shortfalls passed.");

// Interest and repayment use decimal inputs. Binary residues at payoff must
// never turn a total loss into a finite return or invent principal payments.
for (const [senior,seniorRate,cash] of [[60,0.09,65.4],[59,0.1,64.9],[0.3,0.2,0.36]]) {
  const paid=buyoutCase({...terms,fees:0,senior,seniorRate,junior:0,cashFlows:[cash],exitEbitda:0});
  assert.equal(paid.periods[0].distribution,0);
  assert.equal(paid.periods[0].senior,0);
  for (const exit of paid.scenarios) {
    assert.equal(exit.irr,null);
    assert.equal(exit.moic,0);
  }
}
for (const [senior,seniorRate,cash] of [[100,0.29,29],[10000000,0.07,700000]]) {
  const interestOnly=buyoutCase({...terms,entry:senior+20,fees:0,senior,seniorRate,junior:0,cashFlows:[cash]});
  assert.equal(interestOnly.periods[0].interest,cash);
  assert.equal(interestOnly.periods[0].first,0);
  assert.equal(interestOnly.periods[0].senior,senior);
}
const exactTerms={...terms,senior:60,seniorRate:0.09,junior:0,exitEbitda:0};
assert.equal(buyoutCase({...exactTerms,cashFlows:[65.4000000000001]}).periods[0].distribution,1e-13);
assert.throws(()=>buyoutCase({...exactTerms,cashFlows:[5.399999999999999]}),/cover interest/);
const rollover=buyoutCase({...terms,senior:60,seniorRate:0.09,junior:5,juniorRate:0.08,
  cashFlows:[50.8,21.75],exitEbitda:0});
assert.equal(rollover.periods[1].interest,1.75);
assert.equal(rollover.periods[1].distribution,0);
assert.equal(rollover.scenarios[1].irr,null);
assert.equal(sponsorReturns(0.3,[0.1,0.2]).irr,0);
console.log("Exact debt service, break-even, high balances and genuine small payouts passed.");

const tenths=[{name:"One",ebitda:0.1,multiple:1,stake:1},{name:"Two",ebitda:0.2,multiple:1,stake:1}];
const neutral=partsValuation(tenths,0,0,0.3);
assert.equal(neutral.enterprise,0);
assert.equal(neutral.equity,0);
assert.equal(partsValuation(tenths,0,0.3,0).equity,0);
assert.equal(partsValuation(tenths,0.3,0.2,0.4).equity,0);
assert.equal(partsValuation(tenths,0.3,0.2,0.4).netCash,0.1);
assert.equal(partsValuation(tenths,0.3,0.2,0.400000000000001).equity,-1e-15);
const fraction=partsValuation(tenths.map(row=>({...row,stake:0.07})),0,0,0.021);
assert.equal(fraction.enterprise,0);
assert.equal(fraction.values[0],0.007);
assert.equal(fraction.values[1],0.014);
console.log("Segment ownership, expense and net cash cancellation checks passed.");
