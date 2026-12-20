const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const fmp=fs.readFileSync("research/fmp_research.js","utf8");
const ui=fs.readFileSync("research/interface.js","utf8");
const code=fmp.slice(fmp.indexOf("function calendarDay("),fmp.indexOf("function renderExtendedResearch("))+
  ui.slice(ui.indexOf("function renderFinancialCalendar("),ui.indexOf('$("calendar-prev").onclick'));
const snap=vm.runInNewContext(code+";calendarSnapshot");
const date="2026-11-14",cutoff="2026-11-15";
const row={symbol:"EXAMPLE",date,currency:"USD",values:{epsEstimated:0,epsActual:0,revenueActual:25}};
const load=(feed,kind="earnings")=>snap(feed,kind,cutoff);
assert.equal(load(undefined).status,"unconfigured");
for(const status of [undefined,null,"",{},["available"],"not a valid provider status"]) {
  const value=load({status,rows:[row]});
  assert.equal(value.status,"status unavailable");
  assert.equal(value.rows.length,1);
  assert.equal(value.rows[0].values.epsActual,0);
}
for(const status of ["empty","unavailable","rate_limited","access_denied","network_error","failed"]) {
  assert.equal(load({status,rows:[row]}).status,status);
  assert.equal(load({status,rows:[row]}).rows.length,0);
}
const feed={status:"available",rows:[row],retrieved_at_utc:date+"T13:02:01.234567+00:00"};
assert.equal(load(feed).retrieved,feed.retrieved_at_utc);
assert.equal(load({...feed,rows:[]}).status,"empty");
assert.equal(load({...feed,rows:{}}).status,"invalid rows");
for(const stamp of ["2026-11-16T02:12:00Z","2026-10-32T11:00:00Z","bad timestamp",{},date+"T24:00:00Z"])
  assert.equal(load({...feed,retrieved_at_utc:stamp}).rows.length,0);
const loose=load({...feed,rows:[null,{},row,{...row,date:"2026-02-30"},{...row,symbol:7},
  {...row,values:{epsActual:"0",epsEstimated:Infinity}},{...row,date:cutoff}]});
assert.equal(loose.rejected,4);
assert.equal(loose.rows.length,3);
assert.equal(loose.rows[1].values.epsActual,null);
assert.equal(loose.rows[1].values.epsEstimated,null);
assert.equal(loose.rows[2].values.epsActual,null);
assert.equal(loose.rows[2].values.revenueActual,null);
assert.equal(loose.rows[2].values.epsEstimated,0);
const econ=load({rows:[{event:"Output",actual:2,date},{event:"Labor",date:cutoff,actual:5},
  {event:9,date}]},"economic");
assert.equal(econ.rows.length,2);
assert.equal(econ.rows[0].actual,2);
assert.equal(econ.rows[1].actual,null);
const div=load({rows:[{symbol:row.symbol,dividend:0,paymentDate:"2026-11-31",date}]},"dividend");
assert.equal(div.rows[0].dividend,0);
assert.equal(div.rows[0].paymentDate,null);

// The real Calendar and News functions run against small DOM recorders.
function node(tag,text="") {
  return {tag,textContent:text,children:[],attributes:{},value:"",
    append(...children){this.children.push(...children);},
    replaceChildren(...children){this.children=children;},
    setAttribute(k,v){this.attributes[k]=v;}};
}
const elements={},$=k=>elements[k]??(elements[k]=node(k));
const filing={form:"8-K",filing_date:date,accession:"0000000001-26-000006",primary_document:"example.htm"};
const report={as_of:cutoff,rows:[{ticker:"EXAMPLE",cik:"0000000001",event_evidence:[
  filing,{...filing,filing_date:cutoff},{...filing,cik:"123"},{...filing,filing_date:"invalid"}]}],
  extended_research:{additional_calendars:{"economic-calendar":{rows:{}},
    "dividends-calendar":{rows:[null]}}}};
const uiFns=vm.runInNewContext("let calendarSelectedDate=null;"+code+
  ";({month:renderFinancialCalendar,news:renderEarningsCalendar})",{
  $,report,calendarToday:()=>date,localStorage:{length:0},document:{createElement:node},
  interfaceNode:node,valElement:node,action:node,isWatched:()=>true,valueCell:x=>x,
  showValue:x=>x??"—",renderFinancialTable:x=>x});
$("calendar-month").value="2026-11";
for(const [input,label,n] of [[undefined,"unconfigured",0],[{},"status unavailable",0],
  [{rows:[row]},"status unavailable",1],[{status:null,rows:[row]},"status unavailable",1],
  [feed,"available",1],[{status:"rate_limited",rows:[row]},"rate_limited",0]]) {
  report.extended_research.calendar=input;
  for(const kind of ["all","earnings","filing"]) {
    $("calendar-kind").value=kind;
    uiFns.month();
    const status=$("calendar-status").textContent;
    assert.ok(status.startsWith("FMP earnings "+label));
    assert.doesNotMatch(status,/undefined|null/);
    const count=kind==="all"?n+1:kind==="earnings"?n:1;
    assert.equal($("calendar-day-events").children.filter(c=>c.tag==="article").length,count);
    assert.ok(status.includes(count+(count===1?" event in ":" events in ")+"2026-11"));
  }
  uiFns.news();
  assert.ok($("earnings-calendar").children[0].textContent.includes("FMP calendar · "+label));
  assert.ok($("earnings-count").textContent.startsWith(String(n)+" "));
}
$("calendar-kind").value="all";
$("calendar-from").value=cutoff;
uiFns.month();
assert.ok($("calendar-status").textContent.includes("0 events in 2026-11"));
$("calendar-through").value=date;
uiFns.month();
assert.match($("calendar-status").textContent,/Through date/);
assert.equal($("calendar-day-events").children.length,0);

// The News monitor rejects ineligible dates before it sorts or deduplicates.
const desk=fs.readFileSync("research/desk.js","utf8");
const deskStart=desk.indexOf("function renderFilingEvents(");
const deskEnd=desk.indexOf("\nfunction ",deskStart+1);
assert.ok(deskStart>=0 && deskEnd>deskStart);
const monitor=vm.runInNewContext(code+"\n"+desk.slice(deskStart,deskEnd)+
  "\n({render:renderFilingEvents,eligible:eligibleFilingEvents})",{interfaceNode:node,report});
const issuer=report.rows[0],monitorHost=node("section");
issuer.name="Example";
const older={...filing,filing_date:"2026-10-17",accession:"0000000001-26-000005"};
const invalid=[null,false,undefined,{},[],{...filing,form:" "},{...filing,accession:[filing.accession]},
  {...filing,cik:2},{...filing,cik:[]},...[null,undefined,"bad","2026-11-31",cutoff,"2027-01-01"].map(filing_date=>({...filing,filing_date}))];
issuer.event_evidence=[...invalid,older,filing,filing];
report.rows.push({...issuer,cik:1},{...issuer,cik:"0"},{...issuer,event_evidence:"bad"});
for(const item of invalid) assert.equal(monitor.eligible({...issuer,event_evidence:[item]},cutoff).length,0);
for(const cik of ["","0","00000000000",{},[1],-1,2.5]) assert.equal(monitor.eligible({...issuer,cik},cutoff).length,0);
for(const bad of [null,undefined,"bad","2026-02-30"]) assert.equal(monitor.eligible(issuer,bad).length,0);
assert.equal(monitor.eligible({...issuer,event_evidence:[{...filing,cik:1}]},cutoff).length,1);
monitor.render(monitorHost,30);
assert.equal(monitorHost.children.length,2);
assert.equal(monitorHost.children[0].children[0].textContent,date+" · SEC EDGAR");
assert.equal(monitorHost.children[0].children[1].href,
  "https://www.sec.gov/Archives/edgar/data/1/000000000126000006/0000000001-26-000006-index.htm");
assert.equal(monitorHost.children[1].children[0].textContent,older.filing_date+" · SEC EDGAR");
monitor.render(monitorHost,1);
assert.equal(monitorHost.children.length,1);
report.as_of=date;
monitor.render(monitorHost,30);
assert.equal(monitorHost.children.length,1);
assert.equal(monitorHost.children[0].children[0].textContent,older.filing_date+" · SEC EDGAR");
report.as_of="bad";
monitor.render(monitorHost,30);
assert.match(monitorHost.children[0].textContent,/No eligible filing/);
console.log("Calendar source state, row validity, provider isolation and filing cutoff checks passed.");
