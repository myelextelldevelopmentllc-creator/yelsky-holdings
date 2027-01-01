// No market connection. Deliberately conflicting synthetic peer rows.
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const compare=vm.runInNewContext(fs.readFileSync("research/model_suite.js","utf8")+";comparableCompanies");
const cutoff="2026-12-31", mark="2026-12-29";
const subject={cik:"1",category:"operating",sic:"7372",ticker:"Subject"};
const peer={...subject,cik:"2",ticker:"Test",market_cap_date:mark,market_cap_usd:200,
  period_end:"2026-06-30",market_price:{as_of:mark},selection:{fresh:true,values:{pe:20,ev_ebitda:10,ev_sales:2}}};
const alternate={...peer,selection:{fresh:true,values:{pe:5,ev_ebitda:5,ev_sales:1}}};
let passed=0,failed=[];
function check(label,fn){try{fn();passed++;}catch(e){failed.push(label);}}
const run=(rows,end=cutoff)=>compare(subject,rows,end);
for (const reverse of [false,true]) {
  const pair=(a,b)=>reverse?[b,a]:[a,b];
  for(const patch of [{market_price:{as_of:"2027-01-01"}},{market_cap_date:"2027-01-01"},
      {market_cap_date:"2026-11-30"},{market_price:{as_of:"2026-02-29"}},{period_end:"2027-01-01"},
      {market_cap_usd:0},{period_end:"2024-01-01"},{market_cap_date:null}]) {
    check("inadmissible sibling",()=>assert.equal(run(pair(peer,{...alternate,...patch})).medians.pe.value,20));
    check("inadmissible alone",()=>assert.equal(run([{...alternate,...patch}]).medians.pe.count,0));
  }
  check("alias conflict",()=>assert.equal(run(pair(peer,{...alternate,cik:"0000000002"})).medians.pe.value,null));
  check("same date conflict",()=>assert.equal(run(pair(peer,alternate)).medians.pe.value,null));
  check("same issuer",()=>assert.equal(run(pair(peer,{...peer,cik:"0000000002"})).medians.pe.count,1));
  check("own alias",()=>assert.equal(run(pair(peer,{...alternate,cik:"0000000001"})).medians.pe.value,20));
  check("two issuers",()=>assert.equal(run(pair(peer,{...alternate,cik:"3"})).medians.pe.value,12.5));
  check("listing order",()=>assert.equal(run(pair(peer,{...peer,ticker:"AA"})).peers[0].ticker,"AA"));
}
check("no report date",()=>assert.equal(compare(subject,[peer]).medians.pe.value,null));
check("bad cutoff",()=>assert.equal(run([peer],"2026-02-29").medians.pe.value,null));
check("inclusive 30",()=>assert.equal(run([{...peer,market_cap_date:"2026-12-01",market_price:null}]).medians.pe.value,20));
check("specialist",()=>assert.equal(run([{...peer,category:"bank"}]).peers.length,0));
check("subject mark",()=>assert.equal(compare({...peer,market_cap_date:null},[],cutoff).subject.selection.values.pe,null));
console.log(JSON.stringify({synthetic:true,passed,failed}));if(failed.length)process.exitCode=1;
