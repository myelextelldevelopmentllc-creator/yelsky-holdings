// All geographic calculations and paper scenarios stay in the current browser.
const atlasData = /*ATLAS_DATA*/null;
let atlasLocal = [], atlasRevision = 0;
function parseAtlasObservations(text) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.shift() !== "kind,name,longitude,latitude,date,known,destination_lon,destination_lat" ||
      !lines.length || lines.length > 5000) throw Error("Check the header and use 1–5,000 observations.");
  const keys = new Set();
  const coord = (s, max) => {
    if (!/^-?\d+(\.\d+)?$/.test(s) || Math.abs(+s)>max) throw Error("Invalid geographic coordinate.");
    return +s;
  };
  const valid = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().slice(0,10) === d;
  return lines.map(line=>{
    const fields = line.split(",").map(x=>x.trim());
    const [kind,name,x,y,date,known,dx,dy] = fields;
    if (fields.length !== 8 || !["commodity","aircraft","vessel","trade"].includes(kind) ||
        !name || name.length>120 || /[\x00-\x1f]/.test(name) || !valid(date) || !valid(known) ||
        known < date || (kind !== "trade" && (dx || dy))) throw Error("Invalid observation or availability date.");
    const key = JSON.stringify([kind,name,date]);
    if (keys.has(key)) throw Error("Duplicate asset and observation date.");
    keys.add(key);
    const row = [kind,name,coord(x,180),coord(y,90),date,known];
    if (kind === "trade") row.push(coord(dx,180),coord(dy,90));
    return row;
  });
}

function atlasLayer(map, observed, selection) {
  const mode = $("atlas-layer").value, through = $("atlas-through").value;
  const rotation = $("atlas-rotate").valueAsNumber, query = $("atlas-query").value.trim().toLowerCase();
  const globe = mode === "Globe", historic = mode === "History";
  $("atlas-rotate").disabled = !globe;
  const kinds = {Maritime:["port","vessel"],Aviation:["airport","aircraft"],Commodities:["commodity"],
    "Trade flows":["trade"],Terrain:["terrain"],Choropleth:[],World:[],History:["commodity","vessel","aircraft","trade"]};
  const eligible = atlasLocal.filter(r=>r[4]<=through && r[5]<=through && r[5]<=report.as_of);
  const latest = new Map();
  for (const r of eligible) {
    const key = JSON.stringify(r.slice(0,2));
    if (!latest.has(key) || r[4] > latest.get(key)[4]) latest.set(key,r);
  }
  const points = [...atlasData.points,...(historic ? eligible : latest.values())]
    .filter(r=>(!kinds[mode] || kinds[mode].includes(r[0])) && (r[0]+" "+r[1]).toLowerCase().includes(query));
  const node = (tag, attrs, title) => {
    const el = document.createElementNS(map.namespaceURI,tag);
    for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
    if (title) {
      const tip = document.createElementNS(map.namespaceURI,"title");
      tip.textContent=title;
      el.append(tip);
    }
    map.append(el);
    return el;
  };
  const project = (lon,lat) => {
    if (!globe) return [180+lon,90-lat];
    const a = (lon-rotation)*Math.PI/180, b = lat*Math.PI/180;
    if (Math.cos(a)<0) return null;
    return [180+86*Math.cos(b)*Math.sin(a),90-86*Math.sin(b)];
  };
  let note = "";
  if (globe) {
    map.replaceChildren();
    node("circle",{cx:180,cy:90,r:86,fill:"var(--surface)",stroke:"var(--muted)","stroke-width":.4});
    for (const [code,name,d] of atlasData.areas) {
      let path = "", previous = false;
      for (const [,cmd,x,y] of d.matchAll(/([ML])([\d.]+),([\d.]+)/g)) {
        const pair = project(Number(x)-180,90-Number(y));
        if (pair) path += (previous && cmd !== "M" ? "L" : "M")+pair.map(n=>n.toFixed(2)).join(",");
        previous = Boolean(pair);
      }
      if (path) node("path",{d:path,style:"fill:none;stroke:"+(selection && code===selection?"var(--focus)":"var(--muted)")},name);
    }
    note = "Rotate to see records on the far side.";
  }
  if (mode === "Choropleth") {
    const values = [...observed.values()].map(r=>r.value).filter(Number.isFinite);
    const lo = Math.min(...values), hi = Math.max(...values);
    [...map.querySelectorAll("path")].forEach((el,i)=>{
      const value = observed.get(atlasData.areas[i][0])?.value;
      if (!Number.isFinite(value)) return;
      const pct = hi===lo ? .5 : (value-lo)/(hi-lo);
      el.style.fill = "hsl(208 39% "+(24+pct*54)+"%)";
      el.querySelector("title").textContent += " · "+value;
    });
    note = values.length ? "WDI linear scale from dark "+lo+" to light "+hi+"." : "Import WDI observations in Macro.";
  }
  let shown=0;
  for (const [kind,name,lon,lat,date,,dx,dy] of points) {
    const point = project(lon,lat);
    if (!point) continue;
    shown++;
    const [cx,cy]=point;
    const label = [kind,name,date].filter(Boolean).join(" · ");
    if (kind === "trade" && !globe) {
      // Split at the antimeridian, keeping the shortest longitudinal displacement.
      const delta = ((dx-lon+540)%360)-180;
      for (const shift of [-360,0,360]) node("line",{x1:cx+shift,y1:cy,x2:cx+delta+shift,y2:90-dy,
        stroke:"var(--teal)","stroke-width":.45},label);
      node("rect",{x:dx+179,y:89-dy,width:2,height:2,fill:"var(--teal)"},label);
    }
    node("circle",{cx,cy,r:date || kind==="terrain"?1.15:.55, fill:date?"var(--gold)":"var(--accent)"},label);
  }
  const ledger = $("atlas-ledger");
  ledger.replaceChildren();
  if (points.length || mode === "Asset ledger") {
    let page=0;
    const draw = () => {
      const back = tb("Previous",()=>{page--;draw();}), next = tb("Next",()=>{page++;draw();});
      back.disabled = page===0;
      next.disabled = (page+1)*20>=points.length;
      ledger.replaceChildren(terminalTable(["Kind","Asset","Longitude","Latitude","Observation","Known","To lon","To lat"],
        points.slice(page*20,page*20+20).map(([k,n,x,y,d,t,dx,dy])=>[k,n,x,y,d||"Reference",t,dx,dy])),
        back,tn("span"," "+(page+1)+" / "+Math.max(1,Math.ceil(points.length/20))+" "),next);
    };
    draw();
  }
  $("atlas-export").disabled = !points.length;
  $("atlas-export").onclick = () => terminalCSV([["view","cutoff","source","kind","name","longitude","latitude","date","known","destination_lon","destination_lat"],
    ...points.map(([k,n,x,y,d,t,dx,dy])=>[mode,through,d?"Local upload":atlasData.sources[k].url,k,n,x,y,d,t,dx,dy])],"atlas.csv");
  $("atlas-coverage").textContent = [mode,mode==="World" || mode==="Choropleth" ? "" :
    points.length+" records · "+shown+" visible origins · "+(historic?"all eligible dates":"latest eligible per asset"),
    note,mode==="Trade flows"?"Circle to square · schematic links.":"",
    "Reference points are undated. The cutoff applies only to local asset observations. Open Live transport for current regional positions."].filter(Boolean).join(" · ");
}

function renderAtlas() {
  const selection = $("atlas-place"), map = $("atlas-map");
  const {code, year, label, rows} = graphiteGeography.current();
  const observed = new Map(rows.map(r => [r.code, r]));
  const areas = new Map(atlasData.areas.filter(a => a[0]).map(([id, name]) => [id, name]));
  const names = new Map(areas);
  for (const row of rows) names.set(row.code, row.name);
  const old = selection.value;
  selection.replaceChildren(new Option("World", ""));
  for (const [id, name] of [...names].sort((a,b) => a[1].localeCompare(b[1])))
    selection.append(new Option(name + " · " + id, id));
  selection.value = names.has(code) ? code : names.has(old) ? old : "";
  const mapped = rows.filter(r => Number.isFinite(r.value) && areas.has(r.code)).length;
  const legend = $("atlas-legend");
  $("atlas-legend").textContent = rows.length ?
    label + " · " + year + " · " + mapped + " regions with reported values · " +
    rows.length + " imported economies. Blue = reported, graphite = missing, violet outline = selection." :
    "No economic observations loaded. Import a World Bank WDI file in Macro to view coverage.";
  function paint() {
    const selected = selection.value;
    const row = observed.get(selected);
    $("atlas-detail").textContent = selected ? [
      names.get(selected), selected, areas.has(selected) ? "" : "No map geometry",
      row ? year + " · " + label + " · " + (row.value === null ? "Missing" : row.value.toLocaleString("en-US", {maximumFractionDigits:6})) + " · source updated " + row.updated :
        "No imported observation for this selection"
    ].filter(Boolean).join(" · ") : "Select a region from the map or the geography list.";
    map.replaceChildren();
    for (const [id, name, d] of atlasData.areas) {
      const path = document.createElementNS(map.namespaceURI, "path");
      path.setAttribute("d", d);
      path.setAttribute("fill-rule","evenodd");
      if (Number.isFinite(observed.get(id)?.value)) path.classList.add("reported");
      if (selected && id === selected) path.classList.add("selected");
      const title = document.createElementNS(map.namespaceURI, "title");
      title.textContent = name;
      path.append(title);
      if (id) path.onclick = () => { selection.value = id; paint(); };
      map.append(path);
    }
    const view = $("atlas-layer").value;
    legend.hidden = !["World","Choropleth"].includes(view);
    atlasLayer(map,observed,selected);
  }
  const through = $("atlas-through");
  through.max = report.as_of;
  through.value ||= report.as_of;
  for (const id of ["atlas-query","atlas-rotate","atlas-through","atlas-layer"]) $(id).oninput = paint;
  $("atlas-input").onchange = async e => {
    const rev = ++atlasRevision, file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 2000000) throw Error("File exceeds 2 MB.");
      const rows = parseAtlasObservations(await file.text());
      if (rev!==atlasRevision) return;
      atlasLocal = rows;
      $("atlas-import-result").textContent = rows.length+" observations imported. Filter by observation and availability date.";
      paint();
    } catch (error) {
      if (rev===atlasRevision) $("atlas-import-result").textContent = "Import rejected. "+error.message+" Existing records unchanged.";
    } finally { if (rev===atlasRevision) e.target.value=""; }
  };
  $("atlas-clear").onclick = () => {
    atlasRevision++;
    atlasLocal = [];
    $("atlas-input").value = "";
    $("atlas-import-result").textContent = "Local asset observations cleared.";
    paint();
  };
  selection.onchange = paint;
  $("atlas-macro").onclick = () => {
    const linked = selection.value && graphiteGeography.focus(selection.value);
    navigateWorkspace("desk");
    (linked ? $("economy-profile") : $("global-economy")).scrollIntoView();
    if (!linked && selection.value) $("economy-status").textContent =
      "No imported economy profile for " + selection.value + ". The current profile is unchanged.";
  };
  paint();
}

let frozenRiskBook;
function renderRisk(rebuild = false) {
  const host = $("risk-table"), output = $("risk-output"), shock = $("risk-shock");
  $("risk-rebuild").onclick = () => renderRisk(true);
  $("risk-ledger").onclick = event => {
    event.preventDefault();
    navigateWorkspace("terminal");
    terminalTab("portfolio");
  };
  shock.oninput = () => renderRisk();
  output.disabled = true;
  host.replaceChildren();
  try {
    if (rebuild || !frozenRiskBook) {
      frozenRiskBook = null;
      const book = TerminalMath.ledger(terminalStore("ledger", []),
        new Map(report.rows.map(r => [securityKey(r), r.market_price])));
      frozenRiskBook = {...book, created: new Date().toISOString()};
    }
    const {created, cash, positions, equity} = frozenRiskBook;
    const move = shock.valueAsNumber / 100;
    if (!shock.validity.valid || !Number.isFinite(move)) throw Error("Use a change from −100 to +100 percent.");
    const invested = positions.filter(p => p.quantity > 0);
    const marked = Number.isFinite(equity);
    const basis = marked ? "published marks" : "paper cost";
    const amount = p => marked ? p.value : p.cost;
    const total = invested.reduce((n,p) => n + amount(p), cash);
    if (!Number.isFinite(total) || !Number.isFinite(total * (1 + move))) throw Error("Scenario exceeds numeric limits.");
    host.append(tn("p", "Frozen " + created + " · " + basis + " in USD · Cash remains unchanged. Rebuild to include new trades."),
      tn("p", marked ? "Uses available closing marks. Observation dates can differ." :
        "Price coverage is incomplete. All holdings use purchase cost including fees. This measures hypothetical cost exposure, not current portfolio returns.", "val-note"));
    if (!invested.length) host.append(tn("p","No open positions. Add a deposit and a simulated trade in the paper ledger."));
    const result = tn("h2", money(total) + " → " + money(total + (total - cash) * move));
    host.append(result);
    const entries = invested.map(p => [p.key, amount(p), marked ? p.priceDate : null]);
    entries.push(["Cash", cash, null]);
    const csv = [["frozen_utc","cutoff","basis","security","mark_date","base_usd","weight","shock","scenario_usd"]];
    const issuers = new Map(report.rows.map(r => [securityKey(r), r]));
    const cells = entries.map(([key, value, date]) => {
      const weight = total > 0 ? value / total : null, applied = key === "Cash" ? 0 : move;
      const after = value * (1 + applied);
      csv.push([created,report.as_of,basis,key,date,value,weight,applied,after]);
      const row = issuers.get(key);
      const label = row ? tb(key, () => { navigateWorkspace("terminal"); terminalSelect(row); }) : key;
      return [label,date,money(value),percent(weight),percent(applied),money(after)];
    });
    host.append(terminalTable(["Holding","Mark date","Basis","Weight","Shock","Scenario"], cells));
    if(report.sec_issuers) portfolioPanels(frozenRiskBook,total,invested,amount,issuers,marked);
    output.disabled = false;
    output.onclick = () => terminalCSV(csv, "graphite-risk-" + report.as_of + ".csv");
  } catch (error) { host.append(tn("p",error.message)); }
}

// One aligned, flow-adjusted simple return per observed session, in percent.
// No price interpolation, calendar padding, subscription calls or ledger writes.
function portfolioHistory(text,cutoff,annualRate=0) {
  const fail=message=>{throw Error(message);};
  if(!Number.isFinite(annualRate)||annualRate<=-100||annualRate>100)
    fail("Use an annual hurdle above −100% and at most 100%.");
  const rows=text.trim().split(/\r?\n/), header=rows.shift();
  const paired=header==="date,return_pct,benchmark_pct";
  if(!paired&&header!=="date,return_pct") fail("Use date,return_pct with optional benchmark_pct.");
  if(rows.length<30||rows.length>10000) fail("Use 30–10,000 session returns.");
  const rate=(1+annualRate/100)**(1/252)-1;
  const read=value=>{
    if(!/^-?\d+(?:\.\d+)?$/.test(value)||+value<=-100||+value>10000) fail("Invalid simple return. Use percentages above −100 and at most 10,000.");
    return +value/100;
  };
  let prev="", wealth=1, peak=1, worst=0;
  const data=rows.map(row=>{
    const fields=row.split(","), day=fields[0];
    if(fields.length!==(paired?3:2)||!/^\d{4}-\d\d-\d\d$/.test(day)||
       !Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||
       day<=prev||day>cutoff) fail("Dates must be valid, unique, ascending and within the cutoff.");
    prev=day;
    const r=read(fields[1]), b=paired?read(fields[2]):null;
    wealth*=1+r;
    if(!(wealth>0&&Number.isFinite(wealth))) fail("Compounded growth exceeds the numeric range.");
    peak=Math.max(peak,wealth);
    const draw=wealth/peak-1;
    worst=Math.min(worst,draw);
    return {day,r,b,draw};
  });
  const n=data.length, sum=fn=>data.reduce((s,p)=>s+fn(p),0);
  const mean=sum(p=>p.r)/n, sd=fn=>Math.sqrt(sum(p=>fn(p)**2)/(n-1));
  const daily=sd(p=>p.r-mean);
  const downside=Math.sqrt(sum(p=>Math.min(0,p.r-rate)**2)/n);
  const ratio=den=>den>1e-12?Math.sqrt(252)*(mean-rate)/den:null;
  const losses=data.map(p=>-p.r).sort((a,b)=>b-a);
  // Nearest-rank quantile, then mean of the worst tail mass including a fractional boundary.
  function tail(level) {
    const mass=n*(100-level)/100, full=Math.floor(mass);
    const value=losses[full], es=(losses.slice(0,full).reduce((s,v)=>s+v,0)+(mass-full)*value)/mass;
    return {level,value,es};
  }
  const result={data,worst,compound:wealth-1,vol:daily*Math.sqrt(252),
    sharpe:ratio(daily),sortino:ratio(downside),tails:[tail(95),tail(99)]};
  if(paired) {
    const bench=sum(p=>p.b)/n, spread=mean-bench, bsd=sd(p=>p.b-bench);
    const cov=sum(p=>(p.r-mean)*(p.b-bench))/(n-1);
    result.benchmark={beta:bsd>1e-12?cov/(bsd*bsd):null,
      correlation:daily>1e-12&&bsd>1e-12?Math.min(1,Math.max(-1,cov/(daily*bsd))):null,
      tracking:sd(p=>p.r-p.b-spread)*Math.sqrt(252)};
  }
  return result;
}

function portfolioPanels(book,total,holdings,amount,issuers,marked) {
  if(!holdings.length||total<=0) return;
  const grid=tn("div",undefined,"risk-panels"), weights=tn("section"), stress=tn("section");
  weights.append(tn("h3","Exposure · "+(marked?"marked value":"paper cost")+" / USD"));
  const groups=new Map();
  for(const p of holdings) {
    const code=issuers.get(p.key)?.sic?.slice(0,2);
    const label=code?"SIC "+code+" · "+(sicGroupNames[code]||"Other industry"):"Unclassified";
    groups.set(label,(groups.get(label)||0)+amount(p));
  }
  const values=[...groups].sort((a,b)=>b[1]-a[1]);
  values.push(["Cash",book.cash]);
  weights.append(terminalTable(["Industry","Basis","Weight","Share of total"],values.map(([name,value])=>{
    const bar=tn("meter");
    bar.min=0;bar.max=1;bar.value=value/total;
    bar.setAttribute("aria-label",name+" "+percent(value/total));
    return [name,money(value),percent(value/total),bar];
  })));
  stress.append(tn("h3","Parallel shocks · holdings only"),
    terminalTable(["Shock","Change","Portfolio","Return"],[-.4,-.2,-.1,.1,.2].map(k=>{
      const change=(total-book.cash)*k;
      return [percent(k),money(change),money(total+change),percent(change/total)];
    })),tn("p","Illustrative scenarios · cash held fixed. No probabilities assigned.","val-note"));
  grid.append(weights,stress);
  $("risk-table").append(grid);
}

function initReturnAnalysis() {
  const panel=tn("section",undefined,"health-section"), grid=tn("div",undefined,"risk-panels");
  panel.id="risk-history";
  const form=tn("div",undefined,"monitor-controls"), load=tn("input"),rate=tn("input");
  const label=tn("label","Annual hurdle (%) "), note=tn("p",undefined,"val-note");
  label.append(rate);
  note.setAttribute("role","status");
  rate.id="risk-hurdle";rate.type="number";rate.step="any";rate.value="0";
  load.id="risk-import";load.type="file";load.accept=".csv";load.setAttribute("aria-label","Daily returns CSV");
  let version=0, input="", observer;
  const rolling=tn("div");
  function resetResults() {
    rolling.replaceChildren();
    observer?.disconnect();
    observer=null;
    grid.replaceChildren();
  }
  function clear() {
    version++;input="";resetResults();load.value="";note.textContent="No return history loaded.";
  }
  function draw() {
    resetResults();
    if(!input) return;
    try {
      const r=portfolioHistory(input,report.as_of,rate.valueAsNumber);
      const format=v=>Number.isFinite(v)?v.toFixed(3):"—";
      const pct=v=>Number.isFinite(v)?(100*v).toFixed(2)+"%":"—";
      const metrics=tn("section"),tails=tn("section"),plot=tn("section");
      const rows=[["Cumulative return",pct(r.compound)],["Annualized volatility",pct(r.vol)],
        ["Maximum drawdown",pct(r.worst)],["Sharpe",format(r.sharpe)],["Sortino",format(r.sortino)]];
      if(r.benchmark) rows.push(["Beta",format(r.benchmark.beta)],["Correlation",format(r.benchmark.correlation)],
        ["Annual tracking error",pct(r.benchmark.tracking)]);
      metrics.append(tn("h3","Portfolio statistics"),terminalTable(["Measure","Value"],rows));
      tails.append(tn("h3","Historical loss · 1 session"),terminalTable(["Confidence","VaR","Expected shortfall"],
        r.tails.map(t=>[t.level+"%",pct(t.value),pct(t.es)])),
        tn("p","Positive values are losses. A negative loss is a gain. Estimates based on fewer than five tail observations are especially uncertain.","val-note"));
      const chart=tn("div");
      chart.id="risk-drawdown";
      plot.append(tn("h3","Drawdown from peak · %"),chart);
      grid.append(metrics,tails,plot);
      addRollingRisk(rolling,r.data);
      addHedgeCandidates(rolling,r.data);
      const values=r.data.map(p=>({date:p.day,value:p.draw*100}));
      let width=0;
      function renderChart() {
        if(!chart.clientWidth||width===chart.clientWidth) return;
        width=chart.clientWidth;
        const index=chart.querySelector("input")?.value;
        chart.replaceChildren();
        drawGraphitePlot(chart,values,"Drawdown",0,false);
        if(index!==undefined) {
          const slider=chart.querySelector("input");
          slider.value=index;
          slider.oninput();
        }
      }
      renderChart();
      observer=new ResizeObserver(renderChart);
      observer.observe(chart);
      note.textContent=r.data[0].day+" through "+r.data.at(-1).day+" · "+r.data.length+" local session returns · "+
        (r.benchmark?"paired benchmark":"no benchmark supplied")+" · — undefined ratio.";
    } catch(error){grid.replaceChildren();note.textContent=error.message;}
  }
  load.onchange=async()=>{
    const file=load.files[0];
    if(!file) return;
    resetResults();
    input="";
    note.textContent="Reading local file…";
    const current=++version;
    if(file.size>1000000){note.textContent="File exceeds 1 MB.";return;}
    try {
      const text=await file.text();
      if(version!==current) return;
      if(!text.trim()) throw Error();
      input=text;draw();
    } catch {if(version===current) note.textContent="Cannot read this return file.";}
  };
  rate.oninput=draw;
  form.append(load,label,tb("Clear returns",clear));
  const method=tn("details");
  method.append(tn("summary","Input and calculation conventions"),
    tn("p","CSV header date,return_pct or date,return_pct,benchmark_pct. Supply 30–10,000 consecutive trading sessions in ascending YYYY-MM-DD order, with simple returns in percentage points adjusted for external cash flows. No calendar checks or gap filling. Dates cannot exceed the report cutoff."),
    tn("p","Volatility and tracking error use sample standard deviation × √252. Sharpe uses mean excess return over the daily equivalent of the annual hurdle. Sortino uses the root mean square of negative excess returns across all observations. Both ratios scale by √252. Drawdown includes the initial investment as a peak. VaR uses nearest rank on losses. Expected shortfall averages the worst tail with a fractional boundary when needed."));
  panel.append(tn("h2","Return history · local analysis"),
    tn("p","Separate from the paper ledger. Import daily returns to measure risk. No file leaves this tab.","val-note"),form,method,note,grid,rolling);
  $("view-risk").append(panel);
  clear();
}

// Session bootstrap of the supplied portfolio. Deterministic seed for replay.
function returnBootstrap(data, horizon, seed) {
  if (!Number.isInteger(seed) || seed<1 || seed>4294967295 ||
      !Number.isInteger(horizon) || horizon<1 || horizon>252)
    throw Error("Use 1–252 sessions and an integer seed from 1 to 4294967295.");
  const samples=[];
  for(let i=0;i<2000;i++) {
    let wealth=1;
    for(let j=0;j<horizon;j++) {
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      wealth*=1+data[Math.floor(seed*data.length/4294967296)].r;
    }
    if(!(wealth>0 && Number.isFinite(100*wealth))) throw Error("Simulation exceeds numeric range.");
    samples.push(wealth-1);
  }
  samples.sort((a,b)=>a-b);
  return {p05:samples[99],p50:samples[999],p95:samples[1899],loss:samples.filter(x=>x<0).length/2000};
}

// A two-sleeve minimum-variance exercise and a separate benchmark hedge.
// Compute weights on the previous window, then apply that day's realized returns.
function rollingRisk(data,lookback,bps) {
  if(!Number.isInteger(lookback) || lookback<20 || lookback>252 || lookback>=data.length)
    throw Error("Use 20–252 training sessions with at least one later observation.");
  if(!Number.isFinite(bps) || bps<0 || bps>1000) throw Error("Use 0–1,000 bp of one-way costs.");
  if(data.some(p=>!Number.isFinite(p.b))) throw Error("Include benchmark_pct for walk-forward analysis.");
  let wealth=1, unhedged=1, hedge=1, drift=1, portfolio=0, benchmark=0, costs=0, turns=0;
  const path=[];
  for(let i=lookback;i<data.length;i++) {
    let mr=0, mb=0, cov=0, vr=0, vb=0;
    for(let k=i-lookback;k<i;k++) {mr+=data[k].r;mb+=data[k].b;}
    mr/=lookback;
    mb/=lookback;
    for(let k=i-lookback;k<i;k++) {
      const ar=data[k].r-mr, ab=data[k].b-mb;
      cov+=ar*ab;
      vr+=ar*ar;
      vb+=ab*ab;
    }
    const spread=vr+vb-2*cov;
    const pct=spread>1e-16?Math.max(0,Math.min(1,(vb-cov)/spread)):null;
    const beta=vb>1e-16?cov/vb:null;
    // If the spread has zero variance all weights tie. Avoid hypothetical trading.
    const w=pct??drift, turn=Math.abs(w-drift);
    const {r,b,day}=data[i], fee=wealth*turn*bps/10000;
    const invested=wealth-fee, p=invested*w*(1+r), q=invested*(1-w)*(1+b);
    portfolio+=invested*w*r;
    benchmark+=invested*(1-w)*b;
    costs+=fee;
    turns+=turn;
    wealth=p+q;
    drift=p/wealth;
    unhedged*=1+r;
    const gross=beta===null?null:1+r-beta*b;
    hedge=hedge!==null && gross>0 && Number.isFinite(hedge*gross)?hedge*gross:null;
    if(!(wealth>0 && unhedged>0 && Number.isFinite(wealth+unhedged+costs+Math.abs(portfolio)+Math.abs(benchmark))))
      throw Error("Return path exceeds numeric range.");
    path.push({day,through:data[i-1].day,beta,target:pct,weight:w,turn,net:wealth-1});
  }
  return {path,unhedged:unhedged-1,hedged:hedge===null?null:hedge-1,portfolio,benchmark,costs,turns,net:wealth-1};
}

function addRollingRisk(host,data) {
  const panel=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  panel.id="rolling-risk";
  const inputs=[], result=tn("div");
  result.setAttribute("role","status");
  for(const [name,value] of [["Training sessions",20],["One-way cost (bp)",0],["Simulation sessions",21],["Seed",12345]]) {
    const label=tn("label",name+" "), input=tn("input");
    input.type="number";input.step=inputs.length===1?"any":"1";input.value=String(value);
    input.oninput=()=>result.replaceChildren();
    label.append(input);
    controls.append(label);
    inputs.push(input);
  }
  const pct=n=>Number.isFinite(n)?(n*100).toFixed(3)+"%":"—";
  function run() {
    result.replaceChildren();
    const [lookback,bps,horizon,seed]=inputs.map(x=>x.valueAsNumber);
    try {
      const s=returnBootstrap(data,horizon,seed);
      result.append(tn("h3","Portfolio simulation · 2,000 paths · "+horizon+" sessions"),
        terminalTable(["5th percentile","Median","95th percentile","Loss frequency"],[[s.p05,s.p50,s.p95,s.loss].map(pct)]),
        tn("p","Monte Carlo resamples individual observed sessions with replacement. No serial dependence or unseen shocks. Results describe scenarios only.","val-note"));
      const r=rollingRisk(data,lookback,bps);
      result.append(tn("h3","Walk-forward · "+r.path[0].day+" to "+r.path.at(-1).day+" · "+r.path.length+" test sessions"),
        terminalTable(["Original","Hedged gross","Portfolio contribution","Benchmark contribution","Cost impact","Blend net","Turnover"],
          [[r.unhedged,r.hedged,r.portfolio,r.benchmark,-r.costs,r.net,r.turns].map(pct)]),
        tn("p","Daily long-only minimum variance blend starts fully in the portfolio. One-way turnover uses drifted weights. Contributions plus signed costs reconcile to net return. The separate beta hedge assumes a zero-cost benchmark overlay. Missing beta or exhausted hedge wealth suppresses its result.","val-note"),
        tn("h3","Latest steps · prior-window estimates"),
        terminalTable(["Session","Training end","Beta","Portfolio weight","Benchmark weight","One-way turnover","Net to date"],
          r.path.slice(-10).reverse().map(p=>[p.day,p.through,p.beta===null?"—":p.beta.toFixed(4),
            pct(p.weight)+(p.target===null?" · held":""),pct(1-p.weight),pct(p.turn),pct(p.net)])));
    } catch(e) {result.append(tn("p",e.message));}
  }
  controls.append(tb("Run scenarios",run));
  panel.append(tn("summary","Monte Carlo and walk-forward risk"),
    tn("p","Research only · Local returns through "+data.at(-1).day+". Supply paired benchmark returns for the allocation and hedge comparison.","val-note"),
    controls,result);
  host.append(panel);
}

// Fixed-coefficient minimum-variance overlays. Only calibration risk determines ordering.
function hedgeCandidates(data,text,train) {
  if (!Number.isInteger(train) || train<20 || train>data.length-10)
    throw Error("Allow at least 20 calibration sessions and 10 later sessions.");
  const lines=text.trim().split(/\r?\n/), [first,...names]=lines.shift().split(",");
  if (first!=="date" || !names.length || names.length>30 ||
      names.some(n=>!/^[A-Z][A-Z0-9._-]{0,19}$/.test(n)) || new Set(names).size!==names.length)
    throw Error("Use date and 1–30 distinct uppercase instrument identifiers.");
  if (lines.length!==data.length) throw Error("Cover exactly the portfolio dates.");
  const columns=names.map(()=>[]);
  lines.forEach((line,i)=>{
    const [day,...values]=line.split(",");
    if (day!==data[i].day || values.length!==names.length) throw Error("Align every row to the portfolio dates.");
    values.forEach((s,j)=>{
      if (s==="") columns[j].push(null);
      else if (!/^-?\d+(?:\.\d+)?$/.test(s) || +s<=-100 || +s>10000) throw Error("Check candidate returns in percentage points.");
      else columns[j].push(+s/100);
    });
  });
  const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
  const centered=v=>{const m=mean(v);return v.map(a=>a-m);};
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const portfolio=data.map(d=>d.r), base=centered(portfolio.slice(0,train)), test=centered(portfolio.slice(train));
  const variance=dot(base,base), later=dot(test,test);
  if (variance<1e-18) throw Error("Portfolio has no measurable calibration variation.");
  const improvement=(v,c,w)=>1-dot(v.map((x,i)=>x+w*c[i]),v.map((x,i)=>x+w*c[i]))/dot(v,v);
  const ranked=[], excluded=[];
  columns.forEach((col,i)=>{
    const name=names[i];
    if (col.slice(0,train).includes(null)) return excluded.push([name,"Incomplete calibration"]);
    const overlay=centered(col.slice(0,train)), power=dot(overlay,overlay);
    if (power<1e-18) return excluded.push([name,"Constant calibration"]);
    const raw=-dot(base,overlay)/power, weight=Math.max(-1,Math.min(1,raw));
    const future=col.slice(train);
    const reason=future.includes(null)?"Incomplete test":later<1e-18?"Flat test portfolio":"";
    const after=reason?null:improvement(test,centered(future),weight);
    ranked.push({name,weight,capped:Math.abs(raw)>1,before:improvement(base,overlay,weight),after,reason});
  });
  ranked.sort((a,b)=>b.before-a.before || a.name.localeCompare(b.name));
  return {ranked,excluded};
}

function addHedgeCandidates(host,data) {
  const panel=tn("details",undefined,"health-section"), form=tn("div",undefined,"monitor-controls");
  panel.id="hedge-candidates";
  const file=tn("input"), train=tn("input"), output=tn("div"), label=tn("label","Calibration sessions ");
  file.type="file";file.accept=".csv";file.setAttribute("aria-label","Candidate returns CSV");
  train.type="number";train.min=20;train.max=data.length-10;train.value=Math.floor(data.length*2/3);
  label.append(train);
  output.setAttribute("role","status");
  let token=0;
  function clear(){ token++;output.replaceChildren(); }
  const pct=v=>(v*100).toFixed(2)+"%";
  const run=tb("Rank candidates",async()=>{
    clear();
    const current=token,n=train.valueAsNumber;
    try {
      const item=file.files[0];
      if (!item || item.size>5000000) throw Error("Select a candidate CSV up to 5 MB.");
      const text=await item.text();
      if (current!==token) return;
      const {ranked,excluded}=hedgeCandidates(data,text,n);
      output.append(tn("p","Calibration "+data[0].day+" → "+data[n-1].day+" · Test "+data[n].day+" → "+data.at(-1).day+
        " · "+ranked.length+" eligible · "+excluded.length+" excluded","val-note"));
      if (ranked.length) output.append(terminalTable(["Calibration rank","Candidate","Overlay / NAV","Limit","Variance reduction","Test reduction","Test status"],
        ranked.map((v,i)=>[i+1,v.name,pct(v.weight),v.capped?"Capped":"—",pct(v.before),
          v.after===null?"—":pct(v.after),v.reason || (v.after>0?"Reduced":v.after<0?"Increased risk":"Unchanged")])));
      if (excluded.length) output.append(terminalTable(["Excluded","Reason"],excluded));
    } catch(e) {if (current===token) output.textContent=e.message;}
  });
  train.oninput=file.onchange=clear;
  form.append(file,label,run,tb("Clear candidates",()=>{file.value="";clear();}));
  panel.append(tn("summary","Hedge candidates · minimum variance"),
    tn("p","Supply local percentage returns aligned to portfolio sessions in the same currency. Header example date,AAA,BBB. Leave missing returns blank. Each overlay uses a fixed weight capped at ±100% of NAV. Negative weights indicate shorts. Rank uses calibration variance reduction only. Gross scenarios omit costs, financing and availability.","val-note"),
    form,output);
  host.append(panel);
}
