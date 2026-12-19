const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/interface.js","utf8");
const run=vm.runInNewContext(src.slice(src.indexOf("function derivativeDirectory("))+";"+ "derivativeDirectory");
const calc=vm.runInNewContext(src.slice(src.indexOf("function derivativeDirectory("))+";futuresCurve");
const one={id:"F1",month:"2025-02",expiry:"2025-02-20",listed:"2024-01-01",known:"2024-01-02T00:00:00Z",
  kind:"Future",series:"Test",underlying:"X",currency:"USD",venue:"TEST",multiplier:50,source:"Fixture"};
const two={...one,id:"F2",month:"2025-03",expiry:"2025-03-22"};
const price=(id,value,date)=>({id,value,known:date+"T17:00:00Z",source:"Fixture"});
const session=(date,hold,a,b)=>({date,hold,cash:price("X",90,date),prices:[price("F1",a,date),price("F2",b,date)]});
const sessions=[session("2025-01-06","F1",100,115),session("2025-01-07","F2",110,120),session("2025-01-08","F2",119,126)];
const f={authorized:true,rights:"Synthetic",version:"A",known:"2025-01-03T00:00:00Z",rule:"Switch at close",unit:"unit",
  calendar:"Example",complete:true,sessions};
const view=(data=f,contracts=[one,two],at="2025-01-09T00:00:00Z")=>calc({futures:data,contracts},at);
const study=view();
assert.ok(Math.abs(study.chain[0][7]-115.5)<1e-9);
assert.equal(study.chain[1][4],10);
assert.equal(study.chain[1][1],"F1");
assert.equal(study.curve[1][5],6300);
assert.equal(study.curve[1][6],36);
assert.equal(study.curve[1][7],7);
assert.ok(Math.abs(study.curve[1][8]-100*7/119*365/30)<1e-9);
assert.equal(view({...f,authorized:false}).chain.length,0);
assert.equal(view({...f,rights:""}).evidence.length,0);
assert.equal(view({...f,complete:false}).chain[0][7],null);
assert.equal(view(f,[one,two],"2025-01-08T16:59:59Z").chain[0][7],null);
const alter=x=>({...f,sessions:[sessions[0],{...sessions[1],...x},sessions[2]]});
assert.equal(view(alter({prices:sessions[1].prices.slice(1)})).chain[0][7],null);
assert.equal(view(alter({prices:[price("F1",-1,sessions[1].date),sessions[1].prices[1]]})).chain[1][7],null);
const fixed={...sessions[1].prices[0],value:105,known:"2025-01-09T02:00:00Z"};
const revised=alter({prices:[...sessions[1].prices,fixed]});
assert.equal(view(revised).chain[1][4],10);
assert.equal(view(revised,[one,two],fixed.known).chain[1][4],15);
assert.throws(()=>view({...f,sessions:[sessions[1],sessions[0]]}));
assert.throws(()=>view(f,[one,{...two,multiplier:100}]));
assert.throws(()=>view(alter({prices:[...sessions[1].prices,sessions[1].prices[0]]})));
assert.throws(()=>view({...f,known:"2025-01-07T00:00:00Z"}));
assert.throws(()=>view(alter({cash:price("Y",80,sessions[1].date)})));
console.log("Futures permissions, terms, settlement revisions, curve, expiry slope, roll gap and missing price checks passed.");

const closeTo=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9);
assert.equal(study.adjusted.length,3);
assert.deepEqual(Array.from(study.adjusted[0]),["2025-01-08","F2",126,0,126,1,126]);
assert.deepEqual(Array.from(study.adjusted[1]),["2025-01-07","F2",120,0,120,1,120]);
assert.equal(study.adjusted[2][4],110);
closeTo(study.adjusted[2][6],100*120/110);
closeTo(study.adjusted[0][6]/study.adjusted[2][6],study.chain[0][7]/100);
assert.equal(view(revised).adjusted[2][4],110);
assert.equal(view(revised,[one,two],fixed.known).adjusted[2][4],115);
for(const bad of [{...f,authorized:false},{...f,complete:false},{...f,sessions:sessions.slice(0,1)},
  alter({prices:sessions[1].prices.slice(1)}),alter({prices:[price("F1",0,sessions[1].date),sessions[1].prices[1]]})])
  assert.equal(view(bad).adjusted.length,0);
assert.equal(view(f,[one,two],"2025-01-08T16:59:59Z").adjusted.length,0);
assert.throws(()=>view(f,[{...one,known:"2025-01-06T18:00:00Z"},two]),/predates/);
const three={...two,id:"F3",month:"2025-04",expiry:"2025-04-20"};
const end=sessions[2].date;
const multi=view({...f,sessions:[...sessions.slice(0,2),{...sessions[2],hold:"F3",
  prices:[price("F2",126,end),price("F3",120,end)]}]},[one,two,three]);
assert.equal(multi.adjusted[0][4],120);
assert.equal(multi.adjusted[1][4],114);
assert.equal(multi.adjusted[2][4],104);
closeTo(multi.adjusted[2][6],100*120/110*120/126);
assert.equal(multi.curve[2][6],30);
console.log("Two-roll adjustments, revision timing, basis isolation and gap suppression passed.");

const schedule=sessions.map(({date,hold})=>({date,hold}));
const planned={...f,schedule};
assert.equal(view(planned).adjusted.length,3);
assert.throws(()=>view({...planned,sessions:[sessions[0],sessions[2]]}),/schedule/);
assert.throws(()=>view({...planned,sessions:sessions.slice(0,2)}),/Missing session/);
assert.throws(()=>view({...planned,schedule:[schedule[0],{...schedule[1],hold:"F1"},schedule[2]]}),/schedule/);
assert.throws(()=>view(alter({prices:[{...sessions[1].prices[0],session:sessions[0].date}]})),/different trading/);
assert.equal(view(planned,[one,two],"2025-01-06T19:00:00Z").chain.length,1);
assert.equal(view(f,[one,two,{...three,known:"2025-01-10T00:00:00Z",multiplier:0}]).curve.length,2);
assert.equal(calc({contracts:[one,two],futures:f,observations:[{known:"2025-01-10T00:00:00Z"}]},
  "2025-01-09T00:00:00Z").adjusted.length,3);
console.log("Explicit roll schedule, date gaps, holding mismatches and future input isolation passed.");

const moves=study.basisMoves;
assert.equal(moves.length,2);
assert.deepEqual(Array.from(moves[1]),["2025-01-06","2025-01-07","F1","F2",30,10,0,10,10,20,"Roll at close"]);
assert.deepEqual(Array.from(moves[0].slice(4)),[36,6,0,6,0,6,"Matched"]);
const cashUp=view(alter({cash:price("X",94,sessions[1].date)}));
assert.deepEqual(Array.from(cashUp.basisMoves[1].slice(4,10)),[26,10,4,6,10,16]);
assert.equal(cashUp.basisMoves[0][9],10);
assert.equal(multi.basisMoves[0][8],-6);
assert.equal(multi.basisMoves[0][9],0);
assert.equal(view(revised).basisMoves[1][7],10);
assert.equal(view(revised,[one,two],fixed.known).basisMoves[1][7],5);
assert.equal(view(revised,[one,two],fixed.known).basisMoves[1][9],20);
assert.equal(view({...f,authorized:false}).basisMoves.length,0);
assert.equal(view({...f,rights:""}).basisMoves.length,0);
assert.equal(view(planned,[one,two],"2025-01-06T19:00:00Z").basisMoves.length,0);
const late=view(f,[one,two],"2025-01-08T16:59:59Z").basisMoves;
assert.equal(late[0][4],null);
assert.equal(late[0][9],null);
assert.equal(late[0][10],"Missing settlement");
for(const row of view(alter({cash:null})).basisMoves) {
  assert.equal(row[10],"Missing cash");
  assert.ok(row.slice(5,10).every(x=>x===null));
}
const noExit=view(alter({prices:sessions[1].prices.slice(1)})).basisMoves;
assert.equal(noExit[1][4],30);
assert.equal(noExit[1][9],null);
assert.equal(noExit[0][9],6);
assert.equal(view({...f,complete:false}).basisMoves[0][9],null);
const signed=view(alter({prices:[price("F1",-1,sessions[1].date),sessions[1].prices[1]]}));
assert.equal(signed.chain[1][7],null);
assert.equal(signed.basisMoves[1][7],-101);
assert.equal(signed.basisMoves[1][8],121);
assert.equal(signed.basisMoves[1][9],20);
console.log("Raw basis attribution, cash coverage, signed moves and revision cutoffs passed.");
