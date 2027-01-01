const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const source=fs.readFileSync("research/interface.js","utf8").split("function displayStrategy")[0];
const key="yelsky.watchlist.v1",a={ticker:"MSFT",exchange:"NASDAQ",cik:"0000789019"};
const b={ticker:"AAPL",exchange:"NASDAQ",cik:"0000320193"};
const id=r=>[r.cik,r.exchange,r.ticker].join(":");
let count=0;
for(const saved of [false,true]){
  for(const caseName of ["quota","denied","drop","corrupt","stale","normal"]){
    const prior=JSON.stringify(saved?[id(a)]:[]);
    let stored=prior,fault="",renders=0,invalidated=0;
    const shell={textContent:""}, dom={querySelectorAll:()=>[],focus:()=>{}};
    const localStorage={
      getItem(k){assert.equal(k,key);if(fault==="denied")throw Error("blocked");return stored;},
      setItem(k,v){assert.equal(k,key);if(fault==="quota")throw Error("storage detail");
        if(fault!=="drop")stored=v;}
    };
    const boot=()=>vm.runInNewContext(source+";({toggleWatched,isWatched})",{
      localStorage,$:k=>k==="shell-status"?shell:dom,fmt:String,report:{rows:[a,b]},
      activeScan:{config:{watchlist:true}},invalidateScan(){invalidated++;},render(){renders++;}
    });
    const w=boot();assert.equal(w.isWatched(a),saved);
    if(caseName==="corrupt") stored="{";
    if(caseName==="stale") stored=JSON.stringify([id(b)]);
    const original=stored;
    fault=caseName;w.toggleWatched(a);
    if(caseName!=="normal"){
      assert.equal(w.isWatched(a),saved);assert.equal(stored,original);
      assert.equal(renders+invalidated,0);assert.match(shell.textContent,/Watchlist unchanged/);
      assert.ok(!shell.textContent.includes("storage detail"));
      fault="";stored=prior;w.toggleWatched(a);
    }
    assert.equal(shell.textContent,"");assert.equal(renders,1);assert.equal(invalidated,1);
    assert.equal(w.isWatched(a),!saved);assert.equal(boot().isWatched(a),!saved);
    assert.equal(boot().isWatched({...a,exchange:"NYSE"}),false);count++;
  }
}
console.log(JSON.stringify({count,failed:0}));
