"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs"), vm = require("node:vm");
const M = vm.runInNewContext(fs.readFileSync("research/terminal_math.js","utf8")+";TerminalMath");
const G = vm.runInNewContext(fs.readFileSync("research/graphite_plots.js","utf8")+";GraphitePlots");
const day = i=>new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10);
const points = Array.from({length:45},(_,i)=>({date:day(i),
  value:100+.8*i+5*Math.sin(2*Math.PI*i/9)+2*Math.cos(2*Math.PI*i/5)}));
const data = points.map(({date,value:v})=>[date,v,v+2,v-1,v,200].join("\t")).join("\n");
const bars = G.enterBars(data,day(44));
assert.equal(bars.length,45);
const header="date,open,high,low,close,volume";
assert.equal(G.enterBars(header+"\n"+data,day(44)).length,45);
assert.equal(G.enterBars(header.replaceAll(",","\t")+"\n"+data.replaceAll("\t",","),day(44)).length,45);
assert.throws(()=>G.enterBars(header,day(44)));
assert.equal(G.enterBars(header+"\r\n"+data.replaceAll("\t",","),day(44)).at(-1).close,bars[44].close);
for (const bad of ["",data+"\n"+data.split("\n")[0],data.replace("102","1,02"),
  data.replace("2024-01-01","2024-02-30"),data.replace("102","0"),data.replace("104","1030x"),
  data.replace("200\n","\n"), data.replace("200\n","Infinity\n"),data.replace("200\n","=1+1\n")])
  assert.throws(()=>G.enterBars(bad,day(44)));
assert.throws(()=>G.enterBars(data,day(43)));
const close=(v,w)=>assert.ok(Number.isFinite(v)&&Math.abs(v-w)<0.000001,v+" vs "+w);
// Independently computed on the above deterministic path with SMA-seeded EMAs.
for(const [name,n,first,before,last] of [
  ["rsi",14,14,56.266484,62.048236],
  ["bb-upper",20,19,131.144398,138.259943],
  ["bb-lower",20,19,105.851579,116.126259],
  ["macd",14,25,5.114401,4.793909],
  ["macd-signal",14,33,5.281935,5.298922],
  ["macd-histogram",14,33,-0.167534,-0.505013],
  ["volatility",14,14,40.091260,39.930727]]) {
  const values=M.technical(points,name,n);
  assert.ok(values.slice(0,first).every(p=>p.value===null));
  assert.ok(Number.isFinite(values[first].value));
  close(values[33].value,before);
  close(values[44].value,last);
  close(M.technical(points.slice(0,34),name,n).at(-1).value,before);
}
close(M.transform(points,"drawdown").at(-1).value,-2.603094);
const mean=a=>a.reduce((s,p)=>s+p.value,0)/a.length;
for (let n=2;n<=44;n++) {
  close(M.technical(points,"sma",n).at(-1).value,mean(points.slice(-n)));
  const alpha=2/(n+1);
  let ema=mean(points.slice(0,n))*Math.pow(1-alpha,points.length-n);
  for(let i=n;i<points.length;i++) ema+=points[i].value*alpha*Math.pow(1-alpha,points.length-1-i);
  close(M.technical(points,"ema",n).at(-1).value,ema);
}
const sparse = points.map((p,i)=>({...p,date:day(7*i)}));
assert.equal(M.dailyWindow(sparse),false);
assert.ok(M.technical(sparse,"volatility",20).every(p=>p.value===null));
const gap=points.filter((p,i)=>i<7||i>=16);
assert.equal(M.dailyWindow(gap),false);
assert.equal(M.technical(gap,"volatility",20)[20].value,null);
close(M.technical(gap,"volatility",20).at(-1).value,37.206292);
assert.throws(()=>M.technical([...points,{date:day(45),value:null}],"ema",3));
const result=G.dailyStudies(bars,bars,day(44));
close(result.beta,1);
assert.equal(result.n,44);
assert.equal(G.dailyStudies(bars,bars.slice(0,30),day(44)).beta,null);
assert.equal(G.dailyStudies(bars,bars,day(42)).end,day(42));
assert.equal(G.dailyStudies(bars,bars,day(12)).atr,null);
let prev=bars[0].close, tr=[];
for (const p of bars) {
  tr.push(Math.max(p.high-p.low,Math.abs(p.high-prev),Math.abs(p.low-prev)));
  prev=p.close;
}
const atr=tr.slice(14).reduce((a,v)=>a+(v-a)/14,tr.slice(0,14).reduce((a,b)=>a+b)/14);
close(result.atr,atr);
close(M.returnCorrelation(points,points).value,1);
assert.equal(M.returnCorrelation(points,points.slice(0,30)),null);
// Constant, nonzero log returns make Pearson correlation undefined.
for (const ratio of [2, .5, 1.01, 1]) {
  const fixed = points.map(({date},i)=>({date,value:ratio**i}));
  assert.equal(M.returnCorrelation(fixed,fixed),null);
  assert.equal(M.returnCorrelation(fixed,points),null);
  assert.equal(M.returnCorrelation(points,fixed),null);
}
const inverse=points.map(({date,value})=>({date,value:1/value}));
close(M.returnCorrelation(points,inverse).value,-1);
const tiny=points.map(({date},i)=>({date,value:1+(i%2)*1e-10}));
close(M.returnCorrelation(tiny,tiny).value,1);
const irregular=points.map(({date},i)=>({date,value:i===0?3:2**i}));
assert.equal(M.returnCorrelation(irregular,points.slice(1)),null);
console.log("Constant-return and paired-only correlation checks passed");
console.log("GP daily studies, EMA signal, cadence, independent vectors and entry validation passed");
