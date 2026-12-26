const assert = require("node:assert/strict");
const fs = require("node:fs"), vm = require("node:vm");
const source = name => fs.readFileSync("research/"+name+".js","utf8");
const ui = source("interface"), shell = source("terminal_shell"), desk = source("desk");
function block(body, start, end) {
  const a=body.indexOf(start), b=body.indexOf(end,a+start.length);
  assert.ok(a>=0 && b>a);
  return body.slice(a,b);
}
// Exercise the actual navigation functions with a small history stack. The
// Playwright suite uses real controls and focus in an assembled report.
function harness(enabled=true, sec=true) {
  const nodes=new Map(), jobs=[];
  let focus="", index=0;
  const stack=[{hash:"#desk",state:null}], location={hash:"#desk",href:"http://127.0.0.1/#desk"};
  function node(name) {
    if (!nodes.has(name)) nodes.set(name,{
      name,dataset:{},attributes:{},options:[],files:[],clicks:0,value:"",
      setAttribute(k,v){this.attributes[k]=String(v);},
      removeAttribute(k){delete this.attributes[k];},
      focus(){focus=name;},scrollIntoView(){},dispatchEvent(){this.changes=(this.changes||0)+1;},
      click(){this.clicks++;},closest(){return null;},
      classList:{toggle(){},contains(){return false;}},
      querySelector(selector){
        if (selector==='[data-function="MACRO"]') return node("MACRO");
        if (selector==='select[aria-label="Indicator group"]') return node("group");
        if (selector==="[data-series]") return this.ready?{}:null;
        return null;
      }
    });
    return nodes.get(name);
  }
  const links=["desk","calendar"].map(route=>{
    const a=node("link-"+route);a.dataset.route=route;return a;
  });
  const functions=node("graphite-functions");
  functions.children=["MACRO","MON","FA"].map(code=>{
    const b=node(code);b.dataset.function=code;return b;
  });
  const document={title:"",querySelectorAll:q=>q==="[data-route]"?links:[],querySelector:()=>null};
  const history={
    get state(){return stack[index].state;},
    replaceState(state){stack[index]={hash:location.hash,state};},
    pushState(state,text,url) {
      if(url) location.hash="#"+url.split("#")[1];
      stack.length=++index;
      stack.push({state,hash:location.hash});
    }
  };
  const code=[
    block(shell,"let terminalShell = null","// Only declared destinations"),
    block(ui,"const viewNames =","function updateEmptyState"),
    block(ui,"function followWorkspaceHistory()","window.addEventListener(\"popstate\""),
    block(shell,"  function validTarget(","  function readList("),
    block(shell,"  function current()","  function nameOf("),
    block(shell,"  let cancelLookup=","  function followReference("),
    block(shell,"  const publications=","  function addEntries("),
    block(shell,"  function sync(push)","  function changeGroup("),
    block(desk,"  const active={desk:","  new MutationObserver(()=>{search.open=false;contextState();"),
    "if(enabled) terminalShell={restore,changed};",
    "({navigateWorkspace,visit,followWorkspaceHistory,current,contextState,savedPublication,setLookup:fn=>{cancelLookup=fn}})"
  ].join("\n");
  const noop=()=>{};
  const api=vm.runInNewContext(code,{
    document,history,location,window:{scrollTo:noop},$:node,functions,enabled,
    Event:class {constructor(type){this.type=type;}},
    report:{sec_issuers:sec?2:0},watchlistOnly:false,terminalState:{selected:null,tab:"snapshot"},
    defaultTab:new Map(),tabs:new Map(),activeDetail:null,selection:()=>null,
    destinationPanel:()=>null,destinationFor:()=>null,byKey:new Map(),layout:{entities:{}},
    pending:false,paused:false,slot:x=>x,lists:{recent:[]},limits:{recent:12},saveList:noop,
    render:noop,renderDesk:noop,renderFinancialCalendar:noop,loadLayout:x=>x,selectKey:noop,
    summary:node("summary"),title:node("title"),queueMicrotask:fn=>jobs.push(fn),
  });
  function flush() {
    while (jobs.length) jobs.shift()();
    api.contextState();
    assert.equal([...links,...functions.children].filter(n=>n.attributes["aria-current"]==="page").length,1);
  }
  function move(by) {index+=by;location.hash=stack[index].hash;api.followWorkspaceHistory();flush();}
  api.followWorkspaceHistory();flush();
  return {node,stack,document,history,location,focus:()=>focus,api,flush,move,
    go:(view,code)=>{api.navigateWorkspace(view,true,code);flush();},
    command:code=>{api.visit({route:"desk",tab:null,publication:code});flush();}};
}
for (const enabled of [true,false]) {
  const h=harness(enabled), n=h.node;
  assert.equal(n("view-name").textContent,"Desk overview");
  assert.equal(n("MON").attributes["aria-pressed"],"true");
  n("group").value="Energy";
  h.go("desk","MACRO");
  assert.equal(n("group").value,"Energy");
  assert.equal(n("view-name").textContent,"Economy");
  assert.equal(h.document.title,"Economy — YELSKY HOLDINGS");
  assert.equal(n("MACRO").attributes["aria-current"],"page");
  assert.equal(n("MACRO").attributes["aria-pressed"],"true");
  assert.equal(n("link-desk").attributes["aria-current"],undefined);
  assert.equal(n("MON").attributes["aria-pressed"],"false");
  assert.equal(h.focus(),"official-series");
  assert.equal(h.location.hash,"#desk");
  assert.equal(h.stack.length,2);
  assert.equal(n("load-series").clicks,1);
  n("official-series").ready=true;
  h.go("desk","MACRO");
  assert.equal(h.stack.length,2);
  h.move(-1);
  assert.equal(n("view-name").textContent,"Desk overview");
  assert.equal(n("MACRO").attributes["aria-current"],undefined);
  assert.equal(h.focus(),"main-content");
  h.move(1);
  assert.equal(n("view-name").textContent,"Economy");
  assert.equal(h.focus(),"official-series");
  assert.equal(n("load-series").clicks,1);
  h.go("desk");
  assert.equal(h.api.current().publication,undefined);
  assert.equal(n("MON").attributes["aria-pressed"],"true");
  assert.equal(h.stack.length,3);
  h.move(-1);
  assert.equal(n("view-name").dataset.publication,"MACRO");
  h.go("calendar");
  assert.equal(n("view-name").textContent,"Financial calendar");
  assert.equal(n("MACRO").attributes["aria-current"],undefined);
  assert.equal(n("MACRO").attributes["aria-pressed"],"false");
  h.move(-1);
  assert.equal(n("MACRO").attributes["aria-current"],"page");
  assert.equal(n("load-series").clicks,1);
}
const h=harness();
// Visit must clear a pending reference before continuing with a new command.
// First run the real initializer and then simulate a reference still loading.
h.command("MACRO");
let cancelledAt;
h.api.setLookup(()=>{cancelledAt=h.api.current().publication;h.api.setLookup(()=>{});});
h.command("RATES");
assert.equal(cancelledAt,"MACRO");
assert.equal(h.node("group").value,"Rates and money");
assert.equal(h.node("published-rates").open,true);
assert.equal(h.node("view-name").textContent,"Economy · RATES");
h.node("economy-rights").checked=true;
h.command("WDI");
assert.equal(h.focus(),"global-economy");
assert.equal(h.node("economy-official").clicks,0);
assert.equal(h.node("economy-rights").checked,true);
assert.equal(h.api.current().publication,"WDI");
h.node("economy-rights").checked=false;
h.node("economy-import").files=[{}];
h.command("WDI");
assert.equal(h.node("economy-official").clicks,0);
h.node("economy-import").files=[];
h.node("economy-indicator").options=[{}];
h.command("WDI");
assert.equal(h.node("economy-official").clicks,0);
h.node("economy-indicator").options=[];
h.command("WDI");
assert.equal(h.node("economy-official").clicks,1);
for (const code of ["unknown",["WDI"],null,"<img>"]) {
  h.go("desk",code);
  assert.equal(h.node("view-name").textContent,"Desk overview");
}
for (const target of [{route:"desk",tab:null,panel:"hidden"},{route:"calendar",tab:null},
  {route:"desk",tab:1},{route:"desk",tab:null,key:{}}])
  assert.equal(h.api.savedPublication({yelskyShell:{target:{...target,publication:"WDI"}}}),null);
const legacy=harness(true,false);
legacy.go("desk","MACRO");
assert.equal(legacy.node("view-name").textContent,"Desk overview");
assert.equal(legacy.node("load-series").clicks,0);
console.log("Workspace heading, pressed state, history, publication focus and private selection checks passed.");
