// Exercise the actual paper summary fragment with synthetic, local marks.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync('research/terminal.js','utf8');
const start=code.indexOf('const priced = book.positions'),end=code.indexOf('let scenarioValue = 0',start);
assert.ok(start>=0 && end>start);
const securityKey=r=>[r.cik,r.exchange,r.ticker].join(':');
const a={cik:'0000000123',ticker:'A',exchange:'X',sic:'7370'};
const b={...a,ticker:'B',exchange:'Y'}, other={...b,cik:'456'};
const held=(r,value)=>({key:securityKey(r),value});
function view(rows,positions,equity=100){
  return vm.runInNewContext(code.slice(start,end)+';section.children',{book:{positions,equity},report:{rows},
    money:v=>v,securityKey,tn:(tag,txt)=>tag==='section'?{children:[],append(...x){this.children.push(...x)}}:txt,
    terminalTable:(_,v)=>v});
}
let count=0;
for (const alt of [b,{...b,cik:'123'},other]) {
  for(const values of [[20,20],[12,13],[10,0],[26,14],[24,1.01]]) {
    const list=[a,alt],pos=list.map((r,i)=>held(r,values[i]));
    for (const order of [pos,pos.slice().reverse()]) {
      const rows=view(list,order);
      const total=values[0]+values[1], largest=alt===other?Math.max(...values):total;
      assert.ok(rows[1].includes(largest.toFixed(1)+'% of marked equity'));
      assert.equal(rows.some(x=>String(x).includes('exceeds 25%')),largest>25);
      assert.equal(rows[2][0][1],total);
      count++;
    }
  }
}
for(const invalid of ['',undefined,'0000000000','1x','12345678901',true]){
  const unknown={...b,cik:invalid};
  const rows=view([a,unknown],[held(unknown,20),held(a,10)]);
  assert.match(rows[1],/largest issuer unavailable/);
  count++;
}
for (const rows of [[a,a],[a]]) {
  const result=view(rows,[held(a,35),held(b,12)]);
  assert.match(result[1],/largest issuer unavailable/);
  if(rows.length===1)assert.ok(result.some(x=>String(x).includes('exceeds 25%')));
  count++;
}
console.log(JSON.stringify({synthetic:true,passed:count}));
