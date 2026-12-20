const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const test=require("node:test");

const src=fs.readFileSync("research/terminal.js","utf8");
const a={ticker:"A",cik:"0000000001"},b={ticker:"B",cik:"0000000002"},c={ticker:"C",cik:"0000000003"};
function pending(){
  let resolve,reject;
  const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
  return {promise,resolve,reject};
}
function session(){
  const nodes={},queue=[],plots=[];
  const $=id=>id==="issuer-market"?null:(nodes[id]??={value:"",replaceChildren(){this.cleared=true;}});
  const report={as_of:"2026-10-30",sec_issuers:1,rows:[a,b,c]};
  const api=vm.runInNewContext(src+[
    "", "verifiedAnnualHistory=loadHistory;",
    "renderTerminalChart=draw;",
    "renderTerminalSnapshot=renderTerminalFiling=renderTerminalCheck=renderBrainCompany=()=>{};",
    "({state:terminalState,choose:terminalSelect,peer:changeTerminalPeer,read:importTerminalChart,",
    " metric:terminalMetric,eps:quarterlyShareBridge})"
  ].join("\n"),{report,$,terminalShell:null,securityKey:r=>r.ticker,refreshGraphitePlots(){},
    TerminalMath:{csv:input=>[{date:"2026-09-01",value:Number(input)}]},
    loadHistory(row){const req=pending();queue.push({row,...req});return req.promise;},
    draw(){plots.push(api.state.peerName);}});
  const peer=$("terminal-chart-peer"),status=$("terminal-chart-status");
  const state=api.state;
  api.choose(a);
  state.chart=[{date:"2025-01-01",value:10}];
  state.chartName="A · revenue";
  state.historyRow=a;
  state.history=[{period_end:"2025-01-01"}];
  const select=value=>{peer.value=value;return api.peer({target:peer});};
  const read=(name,p)=>api.read({target:{files:[{name,size:8,text:()=>p}]}});
  return {...api,$,select,read,peer,status,queue,plots};
}
const history=[{period_end:"2025-01-01",values:{revenue:2}}];

test("old peer responses cannot return after a switch back to the same issuer and key",async()=>{
  const x=session(),old=x.select("B");
  x.choose(c);
  assert.equal(x.peer.value,"");
  assert.equal(x.state.chart,null);
  assert.equal(x.state.chartName,"");
  assert.equal(x.state.history,null);
  assert.equal(x.state.historyRow,null);
  assert.equal(x.$("terminal-chart").cleared,true);
  x.choose(a);
  x.state.chart=[{date:"2025-01-01",value:10}];
  const current=x.select("B");
  x.queue[1].resolve({history});await current;
  assert.equal(x.state.peerName,"B");
  const loaded=x.state.peerHistory;
  x.queue[0].resolve({history:[]});await old;
  assert.equal(x.state.peerHistory,loaded);
  assert.equal(x.state.peerHistory[0].values.revenue,2);
  x.choose(c);
  assert.equal(x.state.peerHistory,null);
  assert.equal(x.state.peerName,"");
});

test("clearing a peer, a current failure and a superseded rejection all remove old overlays",async()=>{
  const x=session(),old=x.select("B"),active=x.select("C");
  x.queue[1].resolve({history});await active;
  assert.equal(x.plots.at(-1),"C");
  x.status.textContent="new status";
  x.queue[0].reject(Error("old error"));await old;
  assert.equal(x.status.textContent,"new status");
  assert.equal(x.state.peerName,"C");
  const fail=x.select("B");
  assert.equal(x.state.peerHistory,null);
  assert.equal(x.plots.at(-1),"");
  x.queue[2].reject(Error("missing"));await fail;
  assert.equal(x.status.textContent,"missing");
  assert.equal(x.peer.value,"");
  const late=x.select("B");await x.select("");
  x.queue[3].resolve({history});await late;
  assert.equal(x.state.peerHistory,null);
  assert.equal(x.state.peerName,"");
});

test("late files cannot replace a new issuer, a later file or a newer error",async()=>{
  const x=session(),one=pending(),two=pending();
  const late=x.read("first.csv",one.promise);
  x.choose(b);
  one.resolve("33");await late;
  assert.equal(x.state.chart,null);
  const previous=x.read("second.csv",two.promise);
  x.$("terminal-import-kind").value="daily_price";
  x.$("terminal-import-unit").value="USD";
  const peer=x.select("C");
  await x.read("third.csv",Promise.resolve("17"));
  x.queue[0].resolve({history});await peer;
  two.reject(Error("late import"));await previous;
  assert.equal(x.state.chartName,"third.csv");
  assert.equal(x.state.chart[0].value,17);
  assert.equal(x.state.peerName,"");
  assert.equal(x.state.historyRow,null);
  assert.notEqual(x.status.textContent,"late import");
  x.choose(c);
  assert.equal(x.state.chartName,"third.csv");
  assert.equal(x.state.chartKind,"daily_price");
  await x.read("error.csv",Promise.reject(Error("read error")));
  assert.equal(x.status.textContent,"read error");
  assert.equal(x.state.chart[0].value,17);
});

test("a stale or foreign close and foreign EPS rows cannot appear as issuer observations",()=>{
  const x=session(),quote={as_of:"2026-10-23",source:"fixture",close:13,adjustment_policy:"unadjusted",currency:"USD"};
  const read=change=>x.metric({...a,market_price:{...quote,...change}},"close");
  assert.equal(read({cik:1}),13);
  for (const change of [{cik:2},{ticker:"B"},{as_of:"2026-10-22"},{as_of:"2026-10-30"},
    {currency:"EUR"},{adjustment_policy:"adjusted"},{close:0},{source:" "}]) assert.equal(read(change),undefined);
  const q={form:"10-Q",status:"available",period_end:"2026-09-30",filed:"2026-10-28",accession:"0000000001-26-000001"};
  const basic={basis:"three_months",filed:q.filed,accession:q.accession,unit:"shares",start:"2026-07-01",
    end:q.period_end,key:"basic_weighted_average_shares",tag:"WeightedAverageNumberOfSharesOutstandingBasic",value:120};
  const diluted={...basic,key:"diluted_weighted_average_shares",tag:"WeightedAverageNumberOfDilutedSharesOutstanding",value:125};
  assert.equal(x.eps({...q,facts:[basic,diluted]},a),null);
  q.cik=a.cik;
  assert.equal(x.eps({...q,facts:[basic,diluted]},a).difference,5);
  assert.equal(x.eps({...q,facts:[basic,{...diluted,cik:b.cik}]},a),null);
  assert.equal(x.eps({...q,ticker:"B",facts:[basic,diluted]},a),null);
});
