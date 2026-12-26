const assert=require("node:assert/strict"), test=require("node:test"), vm=require("node:vm"), fs=require("node:fs");
const view=vm.runInNewContext(fs.readFileSync("research/market_questions.js","utf8")+";marketQuestionEvidence",{$:()=>({})});
const as_of="2026-12-25",snapshot_id="example";
const identity={as_of,snapshot_id}, packet={...identity,version:1,macro_status:"available",news_status:"available"};
const read=(evidence={},report={})=>view({...identity,...report,market_evidence:{...packet,...evidence}});
const source={id:"DGS10",status:"available",latest:{date:as_of,value:-0.12},comparison:{date:"2026-11-25",value:0}};
const headline={title:"Market fixture",published_at_utc:"2026-12-25T00:00:00Z"};

test("older evidence cannot claim coverage, attach a different report or leak links",()=>{
  const limits=["Only one dated close per broad-market ETF is in this snapshot; no verified multi-day index return or drawdown is available.",
    "Market breadth and volatility term structure are unavailable."];
  const archive=read({benchmarks:{},limits});
  assert.doesNotMatch(archive.limits.join(" "),/Only one dated close/);
  assert.match(archive.limits.join(" "),/No verified multi-day/);
  assert.equal(archive.limits[1],limits[1]);
  const valid={headlines:[headline],series:[source],benchmarks:{SPY:{close:100,as_of}}};
  for(const bad of [{version:2},{snapshot_id:"other"},{snapshot_id:null},{as_of:"2026-12-26"},{as_of:"2026-02-30"}]) {
    const result=read({...valid,...bad});
    assert.equal(result.headlines.length+result.series.length+Object.keys(result.benchmarks).length,0);
    assert.match(result.limits[0],/No matching/);
  }
  assert.equal(view(null).headlines.length,0);
  assert.equal(read({headlines:{},series:[null,false],limits:{},benchmarks:7}).series.length,0);
});

test("accept only positive dated marks for known ETFs and preserve zero or negative economic observations",()=>{
  const good={close:12.34,as_of:"2024-02-29",source:"Test"};
  const list=read({benchmarks:{SPY:good,QQQ:{close:true,as_of},DIA:{close:-1,as_of},OTHER:good},
    series:[source,{...source,status:"rights_blocked"},{...source,latest:{date:as_of,value:true}}]});
  assert.deepEqual(Object.keys(list.benchmarks),["SPY"]);
  assert.equal(list.benchmarks.SPY.source,"Test");
  assert.equal(list.series.length,1);
  assert.equal(list.series[0].latest.value,-0.12);
  assert.equal(list.series[0].comparison.value,0);
  for(const date of ["2026-04-31","2026-W52-5","20261225","2026-12-26","",null]) {
    const invalid=read({benchmarks:{IWM:{...good,as_of:date}},series:[{...source,latest:{value:10,date}}]});
    assert.equal(invalid.series.length+Object.keys(invalid.benchmarks).length,0);
  }
  for(const value of [0,Infinity,NaN,"12.34",true,null,-1])
    assert.equal(Object.keys(read({benchmarks:{SPY:{...good,close:value}}}).benchmarks).length,0);
});

test("blocked and future-dated evidence is withheld at both feed and observation level",()=>{
  const evidence={series:[source],headlines:[headline]};
  for(const bad of ["rights_blocked","stale","unavailable","unconfigured"]) {
    for(const result of [read({...evidence,macro_status:bad,news_status:bad}),
        read(evidence,{macro:{status:bad},news:{status:bad}})])
      assert.equal(result.series.length+result.headlines.length,0);
  }
  for(const bad of ["2026-12-25T23:45:00-01:00","2026-02-30T10:00:00Z","bad"])
    assert.equal(read({...evidence,macro_retrieved_at_utc:bad}).series.length,0);
  for(const date of ["2026-11-26",as_of,"2026-12-26","2026-11-31"])
    assert.equal(read({series:[{...source,comparison:{date,value:12}}]}).series[0].comparison,null);
  assert.equal(read({series:[{...source,id:"UNRATE"}]}).series[0].comparison,null);
});

test("headlines cross midnight in UTC before applying the six item limit",()=>{
  const bad=["2026-12-26T00:00:00Z","2026-12-25T23:30:00-01:00","2026-02-30T00:00:00Z","2026-12-25",
    "2026-12-25T00:00:00","2026-12-24T24:00:00Z","2026-12-25T00:00:00+00:60",null,"",false];
  const good=["2026-12-26T00:30:00+01:00","2026-12-25T23:59:59.999999Z","2026-12-25T00:00:00+00:00"];
  const headlines=[...bad,...good].map(time=>({...headline,published_at_utc:time}));
  const original=structuredClone(headlines);
  const chosen=read({headlines}).headlines;
  assert.equal(chosen.length,3);
  assert.equal(chosen[0].published_at_utc,"2026-12-25T23:30:00Z");
  assert.equal(chosen[1].published_at_utc,good[1]);
  assert.deepEqual(headlines,original);
  assert.equal(read({headlines:[...headlines,...Array(8).fill(headline)]}).headlines.length,6);
});

test("a reported feed receipt caps publication down to the producer's microsecond and original 14-day limit",()=>{
  const times=["2026-12-25T11:00:00.000002Z","2026-12-25T11:00:00.000001Z",
    "2026-12-11T11:00:00.000001Z","2026-12-11T11:00:00Z"];
  const evidence={headlines:times.map(published_at_utc=>({...headline,published_at_utc}))};
  const received=retrieved_at_utc=>read(evidence,{news:{status:"available",retrieved_at_utc}});
  assert.deepEqual(Array.from(received(times[1]).headlines,h=>h.published_at_utc),times.slice(1,3));
  assert.equal(received("2026-12-26T00:00:00Z").news_status,"after_cutoff");
  assert.equal(received("invalid").headlines.length,0);
  assert.equal(read({series:[source],macro_retrieved_at_utc:"2026-12-24T12:00:00Z"}).series.length,0);
});
