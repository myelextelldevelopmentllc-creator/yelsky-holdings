// Deliberate synthetic controls for a bound screen, custom scan and drilldown.
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const {weightedScenario,localScan,terminalCheckRows}=vm.runInNewContext(
  ["workbench","scan","terminal"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n")+
  ";({weightedScenario,localScan,terminalCheckRows})");
const weights={a:.75,b:.25},spec={run_id:"saved-run",min_peers:6,weights,min_weight_coverage:.7};
const config={strategy:"example",limit:1,minScore:0,weights:{a:3,b:1}};
const base={score:50,peer_cohort:"sic_12",run_id:spec.run_id,min_peers:6,components:{
  a:{value:0,percentile:60,weight:.75,peers:7},b:{value:-.1,percentile:20,weight:.25,peers:6}}};
const checks=[];
function compare(label,screen,expected) {
  const row={ticker:"Test",exchange:"Synthetic",screens:{example:screen}};
  const copy=JSON.stringify(row);
  const matched=localScan([row],config,spec).matches;
  const visible=terminalCheckRows(row,config,spec).tests[1][1];
  const scored=weightedScenario(screen,config.weights,.7,spec);
  assert.equal(JSON.stringify(row),copy);
  checks.push({label,pass:expected===scored && (matched[0]?.score??null)===expected &&
    (expected===null ? visible==="Unavailable" : visible===expected)});
}
compare("eligible",base,50);
compare("partly covered",{...base,components:{a:base.components.a}},60);
for(const k of ["peer_cohort","run_id","min_peers"]){
  const s=structuredClone(base);delete s[k];compare("missing "+k,s,null);
}
for (const v of [{run_id:"other"},{peer_cohort:" "},{min_peers:5},{min_peers:0},{min_peers:6.1}])
  compare(JSON.stringify(v),{...base,...v},null);
for(const [key,values] of Object.entries({value:[undefined,null,"50",Infinity],weight:[-1,0,.5,null],
  peers:[0,1,4,5,6.1,"6",undefined],percentile:[null,-1,101]}))
  for(const v of values) {
    const s=structuredClone(base);s.components.b[key]=v;compare(key+String(v),s,null);
  }
const bad=checks.filter(r=>!r.pass);
console.log(JSON.stringify({passed:checks.length-bad.length,failed:bad.length,bad},null,2));
if(bad.length)process.exitCode=1;
