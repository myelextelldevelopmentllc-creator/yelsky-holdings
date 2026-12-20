const assert=require("node:assert/strict"),fs=require("node:fs");
const indicators=fs.readFileSync("research/indicators.js","utf8");
const shell=fs.readFileSync("research/terminal_shell.js","utf8");
const connected=fs.readFileSync("research/connected.js","utf8");
const handlers={};
const document={
  addEventListener:(type,fn)=>{handlers[type]=fn;},
  dispatchEvent:e=>handlers[e.type]?.(),
};
class Event { constructor(type) { this.type=type; } }
function tn(tag,text="") {
  return {tag,text,children:[],value:"",append(...xs){this.children.push(...xs);},
    replaceChildren(...xs){this.children=xs;this.value="";},setAttribute(k,v){this[k]=v;}};
}
const start=indicators.indexOf("const monthlyPower=");
const table=Function(indicators.slice(start,indicators.indexOf(";",start)+1)+"return monthlyPower;")();
const part=(src,a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+1));
const api=Function("document","Event","tn",indicators+
  part(connected,"function connectedLink(","function marketPanel(")+
  part(shell,"function mountPublishedInspector(","function inspectorDock(")+
  ";return {enter:publicSeriesEntry,publish:publishSeriesEvidence,snapshot:publicSeriesSnapshot,"+
  "mount:mountPublishedInspector,catalog:publicSeriesCatalog};")(document,Event,tn);
const checked="2025-04-17T01:15:00Z";
const raw={gdp:[["2025Q1",1.2]],wti:[["2025-04-15",75.25]],openings:[["2025-01",100]],
  t10y:[["2025-02-30",99]],gas:[["2025-04-18",45]],power:[["2099-99",37]],unknown:[["2025-02",9]]};
const {series,power}=api.snapshot(raw,checked,"2026-12-20",table);
assert.equal(series.t10y,undefined);
assert.equal(series.gas,undefined);
assert.equal(series.unknown,undefined);
assert.equal(series.power,undefined);
assert.equal(power.reference,true);
assert.equal(Object.keys(api.catalog).length,27);
const entries=["gdp","wti","openings"].map(id=>api.enter(id,series[id].at(-1),checked));
const [gdp,wti,openings]=entries;
assert.equal(gdp.source,"BEA · NIPA 1.1.1");
assert.equal(gdp.unit,"% annualized");
assert.equal(gdp.observation,"2025Q1");
assert.equal(gdp.value,1.2);
assert.equal(gdp.checked,checked);
assert.equal(wti.unit,"USD per barrel");
assert.equal(wti.link,"https://fred.stlouisfed.org/series/DCOILWTICO");
assert.equal(openings.unit,"thousands · last business day · SA");
assert.equal(api.enter("gdp",["2025Q1",NaN],checked),null);
assert.equal(api.enter("gdp",["2025Q1",0],"2025-02-30T12:00:00Z"),null);
assert.equal(api.enter("__proto__",["2025Q1",1],checked),null);
assert.equal(api.enter("gdp",table.points.at(-1),checked,table),null);
assert.equal(api.enter("power",["2026-02",999],checked,table),null);
const reference=api.enter("power",power.rows.at(-1),checked,table);
assert.equal(reference.checked,undefined);
assert.equal(reference.release,"2026-11-24");
assert.equal(reference.next,"2026-12-23");
assert.equal(reference.link,table.source);
assert.equal(reference.unit,"cents per kWh");
assert.ok(Object.isFrozen(reference));
const labels=element=>typeof element==="string"?element:
  [element.text,...element.children.map(labels)].join(" ");
let box;
api.mount({after(el){box=el;}});
assert.ok(box.hidden);
api.publish([...entries,reference]);
assert.equal(box.hidden,false);
const select=box.children[1].children[0],proof=box.children[2];
assert.equal(select.children.length,4);
assert.equal(select.value,"gdp");
assert.match(labels(proof),/1.2 % annualized/);
assert.match(labels(proof),/BEA/);
assert.match(labels(proof),/outside the SEC report cutoff/);
assert.match(labels(proof),/2025-04-17 01:15:00 UTC/);
select.value="power";select.onchange();
assert.match(labels(proof),/Table 5.3/);
assert.match(labels(proof),/2026-11-24/);
assert.doesNotMatch(labels(proof),/Checked|2025-04-17|BEA/);
const sourceLink=proof.children[0].children[5].children[0];
assert.equal(sourceLink.href,table.source);
assert.equal(sourceLink.target,"_blank");
assert.ok(sourceLink.rel.includes("noopener"));
api.publish([wti,reference]);
assert.equal(select.value,"power");
api.publish([wti]);
assert.equal(select.value,"wti");
assert.match(labels(proof),/75.25 USD per barrel/);
assert.doesNotMatch(labels(proof),/Table 5.3/);
api.publish([]);
assert.ok(box.hidden);
assert.equal(proof.children.length,0);
assert.equal(select.children.length,0);
console.log("Linked series inspector sources, units, cutoff, change and failure states passed.");
