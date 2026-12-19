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
    output.disabled = false;
    output.onclick = () => terminalCSV(csv, "graphite-risk-" + report.as_of + ".csv");
  } catch (error) { host.append(tn("p",error.message)); }
}
