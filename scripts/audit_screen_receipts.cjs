// Local-only. Supply the historical SEC site root, never a URL.
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=n=>fs.readFileSync("research/"+n+".js","utf8");
const publishedSEC=vm.runInNewContext(src("terminal_shell")+";publishedSEC");
const screen=vm.runInNewContext(src("market_questions")+";screenAnnualFilings",{publishedSEC,$:()=>({})});
const archive=process.argv[2], root=path.join(archive,"index-data");
const read=f=>JSON.parse(fs.readFileSync(path.join(archive,f)));
const rows=fs.readdirSync(root).filter(f=>/^chunk-\d+\.json$/.test(f)).sort().flatMap(f=>read("index-data/"+f).rows);
const as_of=read("refresh.json").as_of;
const query="Find companies with revenue at least $331839000000 and operating income at least $155237000000";
const view=rows=>({as_of,rows,sec_issuers:true});
const all=screen(view(rows),query);
assert.equal(all.total,4460);
assert.deepEqual(Array.from(all.results,x=>x.tickers),["AAPL","MSFT"]);
const failed=[];let count=0;
for(const x of rows.filter(r=>["AAPL","MSFT"].includes(r.ticker))) {
  const history=read(x.history_path).history;
  const threshold="Find companies with revenue at least $"+x.metrics.revenue;
  function check(label,edit,expected=0){
    count++;
    const r=structuredClone(x);edit(r,r.evidence.revenue);
    const out=screen(view([r]),threshold);
    if(out.results.length!==expected || expected && out.results[0].summaryOnly!==!r.history)
      failed.push([r.ticker,label]);
  }
  check("summary",()=>{},1);
  check("with packet",r=>r.history=history,1);
  check("unconfirmed summary",r=>r.metrics.revenue++,1);
  check("different amount",r=>{r.history=history;r.metrics.revenue++;});
  check("duplicate",r=>r.history=[history[0],...history]);
  check("missing packet",r=>r.history=null);
  check("invalid issuer",r=>r.history=[{...history[0],cik:"0000000001"}]);
  check("excluded",r=>r.annual_exclusions={revenue:"conflict"});
  for(const [k,v] of Object.entries({basis:"quarter",key:"assets",unit:"shares",value:x.metrics.revenue+1,
    filed:as_of,period_end:"2000-01-01",source_url:"https://example.invalid/other"})){
    check(k,(r,p)=>p[k]=v);
    check("history "+k,r=>{r.history=structuredClone(history);r.history[0].evidence.revenue[k]=v;});
  }
}
console.log(JSON.stringify({count,failed,issuers:all.total,screen:all.results.map(r=>r.tickers)}));
assert.equal(failed.length,0);
