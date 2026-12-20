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
    note = values.length ? "WDI linear scale from dark "+lo+" to light "+hi+"." : "Select a reported series and year in Macro.";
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

// Static Natural Earth points only. No positions, uploads, live availability or
// country assignment are derived from the selected coordinates.
function atlasDirectory(points) {
  const normalize = text => text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const records = [];
  for (const [id,row] of points.entries()) {
    const [kind,name,lon,lat] = row;
    if (!["port","airport"].includes(kind) || row.length !== 4) continue;
    if (typeof name !== "string" || !name.trim() || !Number.isFinite(lon) || Math.abs(lon)>180 ||
        !Number.isFinite(lat) || Math.abs(lat)>90) throw Error("Invalid transport reference.");
    records.push({id,kind,name,lon,lat,search:normalize(name)});
  }
  const matches = query => {
    const terms = normalize(query).trim().split(/\s+/);
    return records.filter(r => terms.every(term => r.search.includes(term)));
  };
  const angular = Math.PI/180;
  function nearest(origin, {kind="", query="", unit="km", radius=""}={}) {
    const units = {km:1, nmi:1.852, mi:1.609344};
    if (!Object.hasOwn(units,unit) || !["","port","airport"].includes(kind))
      throw Error("Select a valid facility type and distance unit.");
    if (!origin || !Number.isFinite(origin.lat) || Math.abs(origin.lat)>90 ||
        !Number.isFinite(origin.lon) || Math.abs(origin.lon)>180)
      throw Error("Enter latitude from −90 to 90 and longitude from −180 to 180.");
    if (radius !== "" && (!Number.isFinite(radius) || radius<0))
      throw Error("Enter a nonnegative radius in kilometres or leave it blank.");
    const results = [];
    for (const point of matches(query)) {
      if (point.id === origin.id || (kind && point.kind !== kind)) continue;
      // Haversine with shortest longitude difference, including ±180°.
      const dy = (point.lat-origin.lat)*angular;
      const delta = Math.abs(point.lon-origin.lon);
      const dx = Math.min(delta,360-delta)*angular;
      const poles = Math.abs(origin.lat)===90 || Math.abs(point.lat)===90;
      const h = Math.sin(dy/2)**2 + (poles ? 0 :
        Math.cos(origin.lat*angular)*Math.cos(point.lat*angular)*Math.sin(dx/2)**2);
      const km = 2*6371.0088*Math.asin(Math.sqrt(Math.min(1,h)));
      if (radius === "" || km <= radius) results.push({point,distance:km/units[unit]});
    }
    return results.sort((a,b)=>a.distance-b.distance || a.point.id-b.point.id);
  }
  return {records,matches,nearest};
}

function mountAtlasDistances() {
  if ($("port-distance")) return;
  const panel = tn("details");
  panel.id = "port-distance";
  panel.append(tn("summary","Nearest ports and airports · measure distance"));
  $("atlas-input").closest("details").before(panel);
  panel.ontoggle = () => {
    if (!panel.open) return;
    panel.ontoggle = null;
    const directory = atlasDirectory(atlasData.points);
    const source = tn("p","Natural Earth v5.1.2 · undated reference points · ","val-note");
    for (const kind of ["port","airport"]) {
      const count = directory.records.filter(row=>row.kind===kind).length;
      const link = tn("a",count.toLocaleString("en-US")+" "+kind+"s");
      link.href = atlasData.sources[kind].url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      source.append(link," · ");
    }
    source.append("Partial coverage. The map cutoff, imported observations and live traffic do not enter this calculation.");
    const grid = tn("div",undefined,"scan-grid");
    function field(title, options) {
      const label = tn("label",title);
      const input = tn(options ? "select" : "input");
      if (options) {
        for (const [value,text] of options) input.add(new Option(text,value));
      } else {
        input.autocomplete = "off";
        input.maxLength = 80;
        input.type = "search";
      }
      label.append(input);
      grid.append(label);
      return input;
    }
    const mode = field("Origin type",[["reference","Port or airport"],["manual","Enter coordinates"]]);
    const search = field("Find origin");
    search.placeholder = "Name or airport code";
    const selected = field("Origin reference",[]);
    const latitude = field("Latitude (°)");
    const longitude = field("Longitude (°)");
    const kind = field("Destination type",[["","Ports and airports"],["port","Ports"],["airport","Airports"]]);
    const query = field("Find destination");
    query.placeholder = "Optional name or code";
    const range = field("Radius (km)");
    range.placeholder = "Any distance";
    const unit = field("Display unit",[["km","Kilometres (km)"],["nmi","Nautical miles (nmi)"],["mi","Miles (mi)"]]);
    const status = tn("p"), results = tn("div"), controls = tn("div",undefined,"monitor-controls");
    status.setAttribute("role","status");
    const position = row => row.lat.toFixed(4)+"°, "+row.lon.toFixed(4)+"°";
    const title = row => row.name+" · "+row.kind+" · "+position(row);
    function choices() {
      const available = directory.matches(search.value).sort((a,b)=>a.name.localeCompare(b.name,"en"));
      selected.replaceChildren(new Option(available.length ? "Choose one of "+available.length+" matches" : "No matches",""));
      for (const row of available) selected.add(new Option(title(row),String(row.id)));
      if (available.length===1) selected.selectedIndex = 1;
    }
    function decimal(input) {
      const value = input.value.trim();
      if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value))
        throw Error("Use decimal degrees and a numeric radius. Enter both coordinates when using a custom origin.");
      return Number(value);
    }
    function draw() {
      const manual = mode.value === "manual";
      for (const input of [search,selected]) input.parentElement.hidden = manual;
      for (const input of [latitude,longitude]) input.parentElement.hidden = !manual;
      results.replaceChildren();
      controls.replaceChildren();
      controls.append(tb("Reset distance search",() => {
        for (const input of [search,latitude,longitude,query,range]) input.value = "";
        for (const input of [mode,kind,unit]) input.selectedIndex = 0;
        choices();
        draw();
        search.focus();
      }));
      const ref = directory.records.find(r=>String(r.id)===selected.value);
      if (!manual && !ref) {
        status.textContent = selected.options.length>1 ?
          "Choose an origin by name, type and coordinates or enter coordinates." : "No matching origin in these references.";
        return;
      }
      let origin, rows;
      const u = unit.value;
      try {
        origin = manual ? {name:"Entered coordinates",lat:decimal(latitude),lon:decimal(longitude)} : ref;
        rows = directory.nearest(origin,{kind:kind.value, query:query.value, unit:u,
          radius:range.value.trim() ? decimal(range) : ""});
      } catch (err) {
        status.textContent = err.message;
        return;
      }
      const caption = (manual ? origin.name+" · "+origin.lat+"°, "+origin.lon+"°" : title(origin));
      if (!rows.length) {
        status.textContent = caption+" · No other matching reference in range.";
        return;
      }
      let offset = 0;
      const pageSize = 8;
      const prev = tb("Previous distances",()=>{offset-=pageSize;page();});
      const next = tb("Next distances",()=>{offset+=pageSize;page();});
      controls.append(prev,next,tb("Export distances and coordinates",() => {
        const sourceOf = p => p.kind ? atlasData.sources[p.kind].url : "User coordinates";
        terminalCSV([["origin","origin_lat","origin_lon","origin_source","rank","kind","destination","latitude","longitude",
          "distance","unit","method","reference_date","source"],...rows.map(({point,distance},i)=>
          [origin.name,origin.lat,origin.lon,sourceOf(origin),i+1,point.kind,point.name,point.lat,point.lon,
            Number(distance.toPrecision(8)),u,"Great circle, spherical radius 6371.0088 km","Undated",sourceOf(point)])],
        "atlas-reference-distances.csv");
      }));
      function page() {
        prev.disabled = offset===0;
        next.disabled = offset+pageSize>=rows.length;
        status.textContent = caption+" · Results "+(offset+1)+"–"+Math.min(rows.length,offset+pageSize)+" of "+rows.length;
        results.replaceChildren(terminalTable(["Rank","Type","Destination","Latitude (°)","Longitude (°)","Distance ("+u+")","Compare"],
          rows.slice(offset,offset+pageSize).map(({point,distance},i)=>{
            const set = tb("Use as origin",()=>{
              mode.value = "reference";
              search.value = point.name;
              choices();
              selected.value = String(point.id);
              query.value = "";
              draw();
              selected.focus();
            });
            set.setAttribute("aria-label","Use as origin · "+title(point));
            return [offset+i+1,point.kind,point.name,point.lat.toFixed(4),point.lon.toFixed(4),
              distance>0 && distance<0.1 ? "<0.1" : distance.toFixed(1),set];
          })));
      }
      page();
    }
    grid.oninput = event => {
      if (event.target===search) choices();
      draw();
    };
    panel.append(source,grid,tn("p","Approximate great-circle distances · spherical radius 6,371.0088 km. No route, operating status or travel time. Coordinates stay in this tab unless you export them.","val-note"),
      status,controls,results);
    choices();
    draw();
  };
}

function renderAtlas() {
  mountAtlasDistances();
  const selection = $("atlas-place"), map = $("atlas-map");
  const {code, year, label, rows, published} = graphiteGeography.current();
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
    rows.length + " economies · " + (published===true?"Published WDI":published===false?"Private WDI":"WDI") +
    " · source updated " + rows[0].updated + ". Blue = reported, graphite = missing, violet outline = selection." :
    "No economic observations loaded. Open Macro to load world indicators.";
  function paint() {
    const selected = selection.value;
    const row = observed.get(selected);
    $("atlas-detail").textContent = selected ? [
      names.get(selected), selected, areas.has(selected) ? "" : "No map geometry",
      row ? year + " · " + label + " · " + (row.value === null ? "Missing" : row.value.toLocaleString("en-US", {maximumFractionDigits:6})) + " · source updated " + row.updated :
        "No observation for this selection"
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
      "No economy profile available for " + selection.value + ". The current profile is unchanged.";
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
// Compound consecutive simple returns. Longer windows share observations.
// Never annualize a one-session loss or assume independent rolling samples.
function historicalLoss(data,horizon) {
  if(![1,5,10,21].includes(horizon) || !Array.isArray(data) || data.length<horizon ||
    data.some(p=>!Number.isFinite(p?.r) || p.r<=-1 || p.r>100)) throw Error("Invalid loss window.");
  const n=data.length-horizon+1,losses=[];
  for(let i=0;i<n;i++) {
    if(horizon===1) {losses.push(-data[i].r);continue;}
    let factor=1;
    for(let edge=i;edge<i+horizon;edge++) factor*=1+data[edge].r;
    if(!(factor>0 && Number.isFinite(factor))) throw Error("Loss window exceeds numeric range.");
    losses.push(1-factor);
  }
  losses.sort((a,b)=>b-a);
  // Nearest-rank quantile, then mean of the worst tail mass including a fractional boundary.
  function tail(level) {
    const mass=n*(100-level)/100, full=Math.floor(mass);
    const value=losses[full], es=(losses.slice(0,full).reduce((s,v)=>s+v,0)+(mass-full)*value)/mass;
    return {level,value,es,mass};
  }
  return {n,tails:[tail(95),tail(99)]};
}

function portfolioHistory(text,cutoff,annualRate=0,opening="") {
  const fail=message=>{throw Error(message);};
  const dateOK=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  if(!dateOK(cutoff) || (opening!=="" && !dateOK(opening))) fail("Check the report cutoff and opening date.");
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
  let prev=opening, wealth=1, peak=1, worst=0, peakDate=opening, episode=null;
  let span=0, intervals=0, longest=0, unobserved=0, benchmarkWealth=1;
  const data=rows.map(row=>{
    const fields=row.split(","), day=fields[0];
    if(fields.length!==(paired?3:2)||!/^\d{4}-\d\d-\d\d$/.test(day)||
       !Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||
       day<=prev||day>cutoff) fail("Dates must be valid, unique, ascending and within the cutoff.");
    if(prev) {
      const days=(Date.parse(day)-Date.parse(prev))/86400000;
      span+=days;
      intervals++;
      longest=Math.max(longest,days);
      // Count intervening weekdays without treating them as exchange sessions.
      const weekday=new Date(prev).getUTCDay();
      const missing=days-1;
      unobserved+=5*Math.floor(missing/7);
      for(let k=1;k<=missing%7;k++) {
        const dow=(weekday+k)%7;
        if(dow!==0 && dow!==6) unobserved++;
      }
    }
    prev=day;
    const r=read(fields[1]), b=paired?read(fields[2]):null;
    if(paired) {
      benchmarkWealth*=1+b;
      if(!(benchmarkWealth>0&&Number.isFinite(benchmarkWealth))) fail("Benchmark growth exceeds the numeric range.");
    }
    wealth*=1+r;
    if(!(wealth>0&&Number.isFinite(wealth))) fail("Compounded growth exceeds the numeric range.");
    // Allow accumulated rounding at a recovered peak after conversion to
    // twelve decimal places in percentage points.
    if(wealth>=peak || peak-wealth<=peak*1e-13) {
      if(episode && !episode.recovered) episode.recovered=day;
      peak=Math.max(wealth,peak);
      peakDate=day;
    }
    const draw=peak-wealth<=peak*1e-13?0:wealth/peak-1;
    if(draw<worst) {
      worst=draw;
      episode={peak:peakDate || null,trough:day,recovered:null};
    }
    return {day,r,b,draw};
  });
  const benchmarkReturn=paired?benchmarkWealth-1:null;
  const cadence={longest,unobserved,sparse:longest>4 || span>2*intervals};
  // Keep observed wealth and drawdown for irregular series. Session-scaled
  // statistics would give a misleading horizon on weekly or monthly inputs.
  if(cadence.sparse) return {data,worst,episode,cadence,benchmarkReturn,compound:wealth-1,
    vol:null,sharpe:null,sortino:null,tails:[]};
  const n=data.length, sum=fn=>data.reduce((s,p)=>s+fn(p),0);
  const mean=sum(p=>p.r)/n, sd=fn=>Math.sqrt(sum(p=>fn(p)**2)/(n-1));
  const daily=sd(p=>p.r-mean);
  const downside=Math.sqrt(sum(p=>Math.min(0,p.r-rate)**2)/n);
  const ratio=den=>den>1e-12?Math.sqrt(252)*(mean-rate)/den:null;
  const result={data,worst,episode,cadence,benchmarkReturn,compound:wealth-1,vol:daily*Math.sqrt(252),
    sharpe:ratio(daily),sortino:ratio(downside),tails:historicalLoss(data,1).tails};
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

// Local spreadsheet entry. Convert closing values to the validated session-return format.
function riskEntryCSV(text, mode) {
  if (!["returns","values"].includes(mode)) throw Error("Choose a return format.");
  if (typeof text!=="string" || text.length>1000000) throw Error("Use at most 1 million characters.");
  const lines=text.replace(/\r\n?/g,"\n").replace(/\n+$/,"").split("\n");
  const values=mode==="values", count=lines.length-Number(values);
  if (count<30 || count>10000) throw Error("Supply 30–10,000 sessions plus an opening row for closing values.");
  const delimiter=lines[0].includes("\t")?"\t":",";
  const fields=lines[0].split(delimiter).length, base=values?3:2;
  const paired=fields===base+1;
  if (!paired && fields!==base) throw Error("Check the number of columns and input format.");
  const out=["date,return_pct"+(paired?",benchmark_pct":"")];
  let previous, index, lastDate="";
  function change(end,start) {
    const pct=100*((end-start)/start);
    if (!Number.isFinite(pct) || pct<=-100 || pct>10000) throw Error("Return outside supported range.");
    return pct.toFixed(12);
  }
  for (let i=0;i<lines.length;i++) {
    const parts=lines[i].split(delimiter).map(s=>s.trim());
    const day=parts.shift();
    if (parts.length!==fields-1 || !/^\d{4}-\d\d-\d\d$/.test(day) ||
        !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0,10)!==day || day<=lastDate ||
        parts.some(v=>!/^-?\d+(?:\.\d+)?$/.test(v) || !Number.isFinite(+v)))
      throw Error("Check row "+(i+1)+". Use ascending dates and plain decimals without headers.");
    lastDate=day;
    if (!values) {
      out.push([day,...parts].join(","));
      continue;
    }
    const [close,flow,benchmark]=parts.map(Number);
    if (close<=0 || close-flow<=0 || (paired && benchmark<=0) || (!i && flow!==0))
      throw Error("Closing, pre-flow and benchmark values must be positive. Opening flow must be zero.");
    if (i) out.push([day,change(close-flow,previous),...(paired?[change(benchmark,index)]:[])].join(","));
    previous=close;
    index=benchmark;
  }
  return out.join("\n");
}

// Federal Reserve Board, H.10. USD per currency unit. Keep the release
// date separate from the observation and preserve ND rather than filling it.
function riskCurrencyHistory(cutoff) {
  if(typeof cutoff!=="string" || !/^\d{4}-\d\d-\d\d$/.test(cutoff) ||
     !Number.isFinite(Date.parse(cutoff)) || new Date(cutoff).toISOString().slice(0,10)!==cutoff)
    throw Error("Check the report cutoff.");
  const rows=[
    ["2025-01-01",null,null,"2025-01-06"],
    ["2025-01-02",1.0261,1.2376,"2025-01-06"],
    ["2025-01-03",1.0292,1.2419,"2025-01-06"],
    ["2025-01-06",1.0397,1.2530,"2025-01-13"],
    ["2025-01-07",1.0369,1.2499,"2025-01-13"],
    ["2025-01-08",1.0313,1.2366,"2025-01-13"],
    ["2025-01-09",1.0298,1.2303,"2025-01-13"],
    ["2025-01-10",1.0238,1.2215,"2025-01-13"],
    ["2025-01-13",1.0209,1.2158,"2025-01-21"],
    ["2025-01-14",1.0292,1.2188,"2025-01-21"],
    ["2025-01-15",1.0282,1.2214,"2025-01-21"],
    ["2025-01-16",1.0303,1.2246,"2025-01-21"],
    ["2025-01-17",1.0287,1.2181,"2025-01-21"],
    ["2025-01-20",null,null,"2025-01-27"],
    ["2025-01-21",1.0423,1.2331,"2025-01-27"],
    ["2025-01-22",1.0420,1.2324,"2025-01-27"],
    ["2025-01-23",1.0420,1.2347,"2025-01-27"],
    ["2025-01-24",1.0515,1.2496,"2025-01-27"],
    ["2025-01-27",1.0492,1.2479,"2025-02-03"],
    ["2025-01-28",1.0427,1.2433,"2025-02-03"],
    ["2025-01-29",1.0416,1.2435,"2025-02-03"],
    ["2025-01-30",1.0420,1.2453,"2025-02-03"],
    ["2025-01-31",1.0400,1.2447,"2025-02-03"],
    ["2025-02-03",1.0277,1.2389,"2025-02-10"],
    ["2025-02-04",1.0379,1.2487,"2025-02-10"],
    ["2025-02-05",1.0419,1.2516,"2025-02-10"],
    ["2025-02-06",1.0368,1.2435,"2025-02-10"],
    ["2025-02-07",1.0329,1.2396,"2025-02-10"],
    ["2025-02-10",1.0312,1.2385,"2025-02-18"],
    ["2025-02-11",1.0346,1.2423,"2025-02-18"],
    ["2025-02-12",1.0392,1.2444,"2025-02-18"],
    ["2025-02-13",1.0428,1.2528,"2025-02-18"],
    ["2025-02-14",1.0498,1.2609,"2025-02-18"],
    ["2025-02-17",null,null,"2025-02-24"],
    ["2025-02-18",1.0457,1.2614,"2025-02-24"],
    ["2025-02-19",1.0406,1.2571,"2025-02-24"],
    ["2025-02-20",1.0475,1.2643,"2025-02-24"],
    ["2025-02-21",1.0455,1.2647,"2025-02-24"],
    ["2025-02-24",1.0478,1.2640,"2025-03-03"],
    ["2025-02-25",1.0498,1.2652,"2025-03-03"],
    ["2025-02-26",1.0514,1.2696,"2025-03-03"],
    ["2025-02-27",1.0414,1.2628,"2025-03-03"],
    ["2025-02-28",1.0402,1.2591,"2025-03-03"]
  ].filter(row=>row[3]<cutoff);
  const paired=rows.filter(row=>row[1]!==null && row[2]!==null);
  if(paired.length<31) throw Error("Fewer than 30 paired returns published before this cutoff.");
  const levels=paired.map(([day,eur,gbp])=>[day,eur,0,gbp].join(",")).join("\n");
  return {rows,opening:paired[0][0],csv:riskEntryCSV(levels,"values")};
}

// Feed the same dated H.10 publications as the reference-rate reader to
// the existing return engine. Do not join an ECB close to a New York noon rate.
function publishedRiskHistory(editions,cutoff,through,asset,benchmark) {
  const valid=d=>typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  if(!valid(cutoff)||!valid(through)||through>cutoff)
    throw Error("Choose a release date on or before the report cutoff.");
  const series=officialFxBook(editions,through).filter(x=>x.source==="H10").reverse();
  const codes=series[0]?.rows.map(row=>row.code)||[];
  if(!series.length) throw Error("No H.10 editions were published by that date.");
  if(!codes.includes(asset)||!codes.includes(benchmark)||asset===benchmark)
    throw Error("Choose two different H.10 currencies.");
  const rows=series.map((s,i)=>{
    if(i && Date.parse(s.observation)-Date.parse(series[i-1].observation)>3*86400000)
      throw Error("A weekly H.10 edition is missing. Choose an earlier cutoff.");
    const pair=[asset,benchmark].map(code=>officialFxCross(s,code,"USD"));
    if(pair.some(x=>!x) && s.rows.some(x=>x.value!==null))
      throw Error("Incomplete H.10 pair on "+s.observation+". No values filled.");
    const raw=[asset,benchmark].map(code=>{
      const row=s.rows.find(r=>r.code===code);
      return (row.value??"ND")+" "+row.numerator+"/"+row.denominator;
    });
    return [s.observation,pair[0]?.value??null,pair[1]?.value??null,s.release,s.link,...raw];
  });
  const paired=rows.filter(x=>x[1]!==null);
  if(paired.length<31) throw Error("Fewer than 30 paired returns published by this cutoff.");
  const decimal=x=>String(x).includes("e")?x.toFixed(24):String(x);
  const levels=paired.map(([day,a,b])=>[day,decimal(a),0,decimal(b)].join(",")).join("\n");
  return {rows,asset,benchmark,through,opening:paired[0][0],csv:riskEntryCSV(levels,"values")};
}

// Per-date contributions add to the difference in cumulative returns. Each
// leg starts at one and compounds on its own previous observation.
function riskPairReceipts(publication,result) {
  const {asset,benchmark,through,rows}=publication;
  const receipts=[["through","observed","release","source","asset","benchmark","asset_original","benchmark_original",
    "usd_per_asset","usd_per_benchmark","asset_return_pct","benchmark_return_pct","cumulative_gap_contribution_pp","state"]];
  let a=1,b=1,index=0;
  for(const [date,x,y,known,link,rawA,rawB] of rows) {
    const row=[through,date,known,link,asset,benchmark,rawA,rawB,x,y];
    if(x===null || date===publication.opening) {
      receipts.push([...row,null,null,null,x===null?"ND":"Opening"]);
      continue;
    }
    const point=result.data[index++];
    if(!point || point.day!==date || !Number.isFinite(point.r) || !Number.isFinite(point.b))
      throw Error("Cannot align H.10 dates with return history.");
    const gap=100*(a*point.r-b*point.b);
    receipts.push([...row,100*point.r,100*point.b,gap,"Observed"]);
    a*=1+point.r;
    b*=1+point.b;
  }
  if(index!==result.data.length) throw Error("Unmatched H.10 session.");
  return receipts;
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
  let version=0, input="", observer, source="", opening="", publication=null;
  const paste=tn("details"), mode=tn("select"), editor=tn("textarea"), guide=tn("p",undefined,"val-note");
  mode.setAttribute("aria-label","Return input format");
  mode.append(new Option("Session returns (%)","returns"),new Option("Closing values and flows","values"));
  editor.setAttribute("aria-label","Private risk observations");
  editor.rows=5;editor.cols=52;editor.autocomplete="off";editor.spellcheck=false;
  editor.style.maxWidth="100%";editor.style.display="block";
  const fileBox=tn("details");
  fileBox.append(tn("summary","Use a return CSV instead"),load);
  const rolling=tn("div");
  function resetResults() {
    rolling.replaceChildren();
    observer?.disconnect();
    observer=null;
    grid.replaceChildren();
  }
  function clear() {
    version++;input="";source="";opening="";publication=null;resetResults();load.value=editor.value="";note.textContent="No return history loaded.";
  }
  function draw() {
    resetResults();
    if(!input) return;
    try {
      const r=portfolioHistory(input,report.as_of,rate.valueAsNumber,opening);
      const format=v=>Number.isFinite(v)?v.toFixed(3):"—";
      const pct=v=>Number.isFinite(v)?(100*v).toFixed(2)+"%":"—";
      const metrics=tn("section"),tails=tn("section"),plot=tn("section");
      const rows=[["Cumulative return",pct(r.compound)],["Maximum drawdown",pct(r.worst)]];
      if(!r.cadence.sparse) rows.push(["Annualized volatility",pct(r.vol)],["Sharpe",format(r.sharpe)],["Sortino",format(r.sortino)]);
      if(r.benchmarkReturn!==null) rows.push(["Benchmark return",pct(r.benchmarkReturn)],
        ["Return difference",((r.compound-r.benchmarkReturn)*100).toFixed(2)+" pp"]);
      if(r.benchmark) rows.push(["Beta",format(r.benchmark.beta)],["Correlation",format(r.benchmark.correlation)],
        ["Annual tracking error",pct(r.benchmark.tracking)]);
      metrics.append(tn("h3",publication?(publication.asset||"EUR")+" statistics · USD basis":"Portfolio statistics"),terminalTable(["Measure","Value"],rows));
      if(r.episode) metrics.append(tn("p","Peak "+(r.episode.peak || "before first return")+" · Trough "+r.episode.trough+
        " · "+(r.episode.recovered?"Recovered "+r.episode.recovered:"Unrecovered at series end"),"val-note"));
      if(r.cadence.sparse) tails.append(tn("h3","Irregular dates"),
        tn("p","Annualized measures, loss estimates and rolling studies withheld. Check missing dates and frequency."));
      else {
        const choose=tn("select"), reportLoss=tn("div");
        choose.setAttribute("aria-label","Loss horizon in sessions");
        for(const h of [1,5,10,21]) choose.add(new Option(h+(h===1?" session":" sessions"),String(h)));
        reportLoss.id="historical-loss";
        function compareLoss() {
          const h=Number(choose.value), study=historicalLoss(r.data,h);
          reportLoss.replaceChildren(tn("p",study.n+(h===1?" observations":" overlapping windows · compounded returns"),"val-note"),
            terminalTable(["Confidence","VaR","Expected shortfall","Tail weight"],
              study.tails.map(t=>[t.level+"%",pct(t.value),pct(t.es),t.mass.toFixed(2)])),
            tn("p","Positive values are losses. Tail weight is measured in windows. "+
              (h>1?"Overlapping windows share observations. ":"")+
              (study.tails.some(t=>t.mass<1)?"Below one window, both measures equal the worst loss. ":"")+
              (study.tails.some(t=>t.mass<5)?"Estimates below five windows of tail weight are especially uncertain.":""),"val-note"));
        }
        choose.onchange=compareLoss;
        tails.append(tn("h3","Historical loss"),choose,reportLoss);
        compareLoss();
      }
      const chart=tn("div");
      chart.id="risk-drawdown";
      plot.append(tn("h3","Drawdown from peak · %"),chart);
      grid.append(metrics,tails,plot);
      tails.append(tn("p","Longest interval "+r.cadence.longest+" calendar days · Weekdays without observations "+
        r.cadence.unobserved+" (includes holidays). No exchange calendar assumed.","val-note"));
      if(publication?.asset) {
        const evidence=tn("details"), {asset,benchmark,through}=publication;
        const csv=riskPairReceipts(publication,r);
        evidence.id="risk-fx-sources";
        const fmt=n=>n===null?"ND":String(Number(n.toPrecision(9)));
        evidence.append(tn("summary","H.10 releases · original rates and return attribution"),
          tn("p","Historical noon buying rates. Each currency is valued in USD, taking the reciprocal where quoted per dollar. No interest, fees or leverage. ND days are skipped without filling. Each contribution is the change in the compounded return gap, in percentage points, from equal starting values.","val-note"),
          tb("Export H.10 evidence",()=>terminalCSV(csv,"h10-"+asset+"-"+benchmark+"-"+through+".csv")),
          terminalTable(["Observed",asset+" quote",benchmark+" quote","USD per "+asset,"USD per "+benchmark,
            asset+" %",benchmark+" %","Gap contribution (pp)","Released"],csv.slice(1).map(row=>{
            const a=tn("a",row[2]);
            a.href=row[3];a.rel="noopener noreferrer";a.target="_blank";
            return [row[1],row[6],row[7],fmt(row[8]),fmt(row[9]),
              ...row.slice(10,13).map(v=>v===null?row[13]:v.toFixed(5)),a];
          })));
        rolling.append(evidence);
      } else if(publication) {
        const evidence=tn("details");
        evidence.id="risk-fx-sources";
        evidence.append(tn("summary","Federal Reserve Board · H.10 observations and releases"),
          tn("p","Historical New York noon buying rates in USD per currency unit. Returns compare EUR with GBP. No interest, execution costs or leverage. ND means no observation. No gap filling.","val-note"),
          terminalTable(["Observed","USD per EUR","USD per GBP","Released"],publication.rows.map(([d,e,g,issued])=>{
            const a=tn("a",issued);
            a.href="https://www.federalreserve.gov/releases/h10/"+issued.replaceAll("-","")+"/";
            a.rel="noopener noreferrer";
            a.target="_blank";
            return [d,e===null?"ND":e.toFixed(4),g===null?"ND":g.toFixed(4),a];
          })));
        rolling.append(evidence);
      }
      if(!r.cadence.sparse) {
        addRollingRisk(rolling,r.data);
        addHedgeCandidates(rolling,r.data);
      }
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
      note.textContent=source+" · "+(opening || r.data[0].day)+" through "+r.data.at(-1).day+" · "+r.data.length+
        (r.cadence.sparse?" observed returns":publication?" historical returns":" local session returns")+" · "+
        (r.data[0].b!==null?"paired benchmark":"no benchmark supplied")+" · — undefined ratio.";
    } catch(error){grid.replaceChildren();note.textContent=error.message;}
  }
  load.onchange=async()=>{
    const file=load.files[0];
    if(!file) return clear();
    resetResults();
    editor.value="";paste.open=false;source="CSV";input="";opening="";publication=null;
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
  function invalidate() {
    version++;input="";source="";opening="";publication=null;load.value="";resetResults();
    note.textContent="Apply the observations to calculate risk.";
  }
  editor.oninput=invalidate;
  mode.onchange=()=>{
    invalidate();
    guide.textContent=mode.value==="values"
      ?"Date, closing value after flow, net flow at close, optional benchmark total-return index. Start with an opening value and zero flow. Deposits are positive. Withdrawals are negative. Use one currency. Exclude intraday flows."
      :"Date, session return in percentage points, optional benchmark return in percentage points. Adjust for external flows first.";
  };
  mode.onchange();
  paste.append(tn("summary","Enter or paste history"),mode,guide,
    tn("p","No header. Use tabs or commas, YYYY-MM-DD and plain decimals. Enter 30–10,000 consecutive sessions. Dates and gaps are your responsibility.","val-note"),
    editor,tb("Apply observations",()=>{
      invalidate();
      try {
        input=riskEntryCSV(editor.value,mode.value);
        if(mode.value==="values") opening=editor.value.split(/[\t,]/,1)[0].trim();
        source=mode.value==="values"?"Closing values · end-of-session flows":"Entered returns";
        draw();
      } catch(error){note.textContent=error.message;}
    }));
  const history=tb("EUR vs GBP · Jan–Feb 2025",()=>{
    invalidate();
    try {
      publication=riskCurrencyHistory(report.as_of);
      source="Historical FX · EUR vs GBP in USD · Federal Reserve Board H.10 · released through "+publication.rows.at(-1)[3];
      input=publication.csv;
      opening=publication.opening;
      draw();
    } catch(error){note.textContent=error.message;}
  });
  const published=tn("div",undefined,"monitor-controls");
  published.id="risk-published-pair";
  function showPublished() {
    let codes;
    try {
      const sourceRows=officialFxBook(report.fx_reference??[],report.as_of).find(s=>s.source==="H10")?.rows;
      if(!sourceRows) return;
      codes=sourceRows.map(row=>row.code).sort();
    } catch(error) {
      published.append(tn("p",error.message,"val-note"));
      return;
    }
    const field=(name,value,type)=>{
      const label=tn("label",name+" "),control=tn(type?"input":"select");
      if(type) {control.type=type;control.max=report.as_of;}
      else for(const code of codes) control.add(new Option(code,code));
      control.value=value;
      control.setAttribute("aria-label",name);
      label.append(control);published.append(label);
      return control;
    };
    const asset=field("H.10 currency","EUR"),benchmark=field("H.10 benchmark","GBP");
    const through=field("H.10 released through",report.as_of,"date");
    function apply() {
      invalidate();
      try {
        publication=publishedRiskHistory(report.fx_reference,report.as_of,through.value,asset.value,benchmark.value);
        source="Historical FX · "+asset.value+" vs "+benchmark.value+" in USD · Federal Reserve Board H.10 · released through "+publication.rows.at(-1)[3];
        input=publication.csv;
        opening=publication.opening;
        draw();
      } catch(error){note.textContent=error.message;}
    }
    for(const control of [asset,benchmark,through]) control.oninput=()=>{
      if(publication?.asset) {
        invalidate();
        note.textContent="Apply the selected H.10 currencies and release cutoff.";
      }
    };
    published.append(tb("Use published rates",apply));
  }
  showPublished();
  form.append(label,history,tb("Clear returns",clear));
  const method=tn("details");
  method.append(tn("summary","Input and calculation conventions"),
    tn("p","CSV header date,return_pct or date,return_pct,benchmark_pct. Supply 30–10,000 consecutive trading sessions in ascending YYYY-MM-DD order, with simple returns in percentage points adjusted for external cash flows. An interval over four days or average spacing over two days withholds session-based risk. Verify holidays and missing trading days. No gap filling. Dates cannot exceed the report cutoff."),
    tn("p","Volatility and tracking error use sample standard deviation × √252. Sharpe uses mean excess return over the daily equivalent of the annual hurdle. Sortino uses the root mean square of negative excess returns across all observations. Both ratios scale by √252. Drawdown includes the initial investment as a peak. VaR uses nearest rank on losses. Expected shortfall averages the worst tail with a fractional boundary when needed."));
  panel.append(tn("h2","Return history · local analysis"),
    tn("p","Separate from the paper ledger. Choose the historical currency comparison or enter private observations. Inputs stay in this tab.","val-note"),published,paste,fileBox,form,method,note,grid,rolling);
  $("view-risk").append(panel,optionRiskPanel());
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

function optionRisk(p,through,spotPct=0,volPoints=0) {
  function check(ok,message){if(!ok) throw Error(message);}
  const text=s=>typeof s==="string" && s.trim()!=="" && s.length<=180;
  const day=s=>text(s) && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s);
  const range=(x,lo,hi)=>Number.isFinite(x) && x>=lo && x<=hi;
  check(day(through) && day(p?.date) && day(p.known) && p.date<=p.known && p.known<=through &&
    [p.instrument,p.source,p.marketClose].every(text) && typeof p.currency==="string" &&
    /^[A-Z]{3}$/.test(p.currency) && p.exercise==="European" && range(p.spot,0.001,1e7) &&
    range(p.ratePct,-20,50) && range(p.dividendPct,0,50) && Array.isArray(p.quotes) &&
    p.quotes.length>0 && p.quotes.length<=250,
    "Use one known European close with spot, currency, rates and 1–250 sourced contracts.");
  check(range(spotPct,-95,200) && range(volPoints,-100,100),"Check spot shock (−95 to 200%) and vol shock (±100 points).");
  const S=p.spot,r=p.ratePct/100,q=p.dividendPct/100;
  const pdf=x=>Math.exp(-x*x/2)/Math.sqrt(2*Math.PI);
  function cdf(x) {
    if(Math.abs(x)>=8) return x>0?1:0;
    let term=x,sum=x;
    for(let i=3;i<=301;i+=2) {
      term*=x*x/i;
      if(sum===sum+term) break;
      sum+=term;
    }
    return Math.max(0,Math.min(1,0.5+sum*pdf(x)));
  }
  function model(spot,K,t,sign,v) {
    const root=Math.sqrt(t),df=Math.exp(-r*t),carry=Math.exp(-q*t);
    const d1=(Math.log(spot/K)+(r-q+v*v/2)*t)/(v*root),d2=d1-v*root;
    const a=sign*carry*cdf(sign*d1),b=sign*df*cdf(sign*d2);
    return {price:spot*a-K*b,delta:a,gamma:carry*pdf(d1)/(spot*v*root),
      vega:spot*carry*pdf(d1)*root/100,theta:(-spot*carry*pdf(d1)*v/(2*root)+q*spot*a-r*K*b)/365,
      rho:K*t*b/100};
  }
  const ids=new Set(),chains=new Map(),pairs=new Map(),lines=[];
  for(const c of p.quotes) {
    check(text(c?.id) && !ids.has(c.id) && ["Call","Put"].includes(c.side) && day(c.expiry) &&
      c.expiry>p.date && range(c.strike,0.001,1e7) && range(c.bid,0,1e8) && range(c.ask,c.bid,1e8) &&
      Number.isSafeInteger(c.quantity) && Math.abs(c.quantity)<=1e7 &&
      Number.isSafeInteger(c.multiplier) && range(c.multiplier,1,1e6),
      "Verify contract ID, expiry, side, strike, uncrossed bid and ask, signed lots and multiplier.");
    ids.add(c.id);
    const t=(Date.parse(c.expiry)-Date.parse(p.date))/31536000000;
    check(t<=10,"Use expiries within ten years.");
    const k=c.strike,spotPV=S*Math.exp(-q*t),strikePV=k*Math.exp(-r*t);
    const sign=c.side==="Call"?1:-1,mark=(c.bid+c.ask)/2;
    const line={c,sign,t,k,mark,forward:spotPV-strikePV,flags:[]};
    if(mark<=Math.max(0,sign*line.forward) || mark>=(sign===1?spotPV:strikePV)) line.flags.push("Boundary or outside");
    const key=c.expiry+c.side;
    if(!chains.has(key)) chains.set(key,[]);
    chains.get(key).push(line);
    const pair=c.expiry+"/"+k;
    if(!pairs.has(pair)) pairs.set(pair,[]);
    pairs.get(pair).push(line);
    lines.push(line);
  }
  for(const group of chains.values()) {
    group.sort((a,b)=>a.k-b.k);
    for(let i=1;i<group.length;i++) {
      const a=group[i-1],b=group[i];
      check(a.k!==b.k,"Duplicate strike within expiry and side.");
      const slope=(b.mark-a.mark)/(b.k-a.k);
      b.slope=slope;
      if(slope*b.sign>1e-8 || Math.abs(slope)>Math.exp(-r*b.t)+1e-8)
        for(const x of [a,b]) x.flags.push("Vertical spread");
      if(i>=2 && slope<a.slope-1e-8)
        for(const x of [group[i-2],a,b]) x.flags.push("Convexity");
    }
  }
  for(const pair of pairs.values()) if(pair.length===2) {
    const [call,put]=pair.sort((a,b)=>b.sign-a.sign);
    if(call.c.bid-put.c.ask>call.forward+1e-7 || call.c.ask-put.c.bid<call.forward-1e-7)
      for(const x of pair) x.flags.push("Parity");
  }
  const total={delta:0,gamma:0,vega:0,theta:0,rho:0,pnl:0};
  let held=0,valid=0,blocked=false,scenario=true;
  for(const line of lines) {
    const {c,t,k,sign,mark,flags}=line;
    const lots=c.quantity*c.multiplier;
    if(lots) held++;
    const calc=v=>model(S,k,t,sign,v);
    if(!flags.length && (calc(0.0001).price>=mark || calc(5).price<=mark)) flags.push("Outside IV range");
    if(flags.length) {if(lots) blocked=true;continue;}
    let low=0.0001,high=5;
    for(let i=0;i<60;i++) {
      const mid=(low+high)/2;
      if(calc(mid).price<mark) low=mid;else high=mid;
    }
    const v=(low+high)/2,g=calc(v);
    if(g.vega<1e-9 || Math.abs(g.price-mark)>1e-7) {
      flags.push("Unstable inversion");if(lots) blocked=true;continue;
    }
    valid++;
    line.iv=100*v;line.g=g;
    for(const key of ["delta","gamma","vega","theta","rho"]) total[key]+=lots*g[key];
    const shocked=v+volPoints/100;
    if(shocked<=0) {if(lots) scenario=false;}
    else {
      line.pnl=lots*(model(S*(1+spotPct/100),k,t,sign,shocked).price-mark);
      total.pnl+=line.pnl;
    }
  }
  if(!scenario) total.pnl=null;
  const skew=[];
  for(const group of chains.values()) {
    const first=group[0],last=group[group.length-1];
    skew.push([first.c.expiry,first.c.side,group.length,group.filter(x=>x.g).length,first.k,last.k,
      group.length>=2 && first.g && last.g?last.iv-first.iv:null]);
  }
  const realized=[];
  if(p.windows!==undefined) {
    check(Array.isArray(p.windows) && p.windows.length<=40,"Use up to 40 realized windows.");
    const ends=new Set();
    for(const w of p.windows) {
      check(day(w?.known),"Verify window knowledge dates.");
      if(w.known>through) continue;
      check(text(w.source) && w.instrument===p.instrument && w.marketClose===p.marketClose &&
        day(w.expiry) && w.expiry>p.date && w.expiry<=w.known && !ends.has(w.expiry) &&
        w.complete===true && Array.isArray(w.closes) && w.closes.length>=3 && w.closes.length<=4000 &&
        w.closes[0]?.date===p.date && w.closes[0]?.value===S &&
        w.closes[w.closes.length-1]?.date===w.expiry,"Require complete same-instrument closes from quote through expiry.");
      ends.add(w.expiry);
      let sum=0,previous;
      for(const d of w.closes) {
        check(day(d?.date) && range(d.value,0.001,1e7) && (!previous || d.date>previous.date),"Check ordered positive closes.");
        if(previous) sum+=Math.log(d.value/previous.value)**2;
        previous=d;
      }
      const matched=lines.filter(x=>p.known===p.date && x.c.expiry===w.expiry && x.g);
      for(const x of matched) {
        const rv=100*Math.sqrt(sum/x.t);
        realized.push([x.c.id,w.expiry,x.iv,rv,x.iv-rv,w.closes.length-1,w.known,w.source]);
      }
    }
  }
  lines.sort((a,b)=>a.c.expiry.localeCompare(b.c.expiry)||a.c.side.localeCompare(b.c.side)||a.k-b.k);
  return {lines,valid,skew,realized,held,total:held && !blocked?total:null};
}

function optionRiskPanel() {
  const panel=tn("details",undefined,"health-section"),controls=tn("div",undefined,"monitor-controls");
  panel.id="option-risk";
  const file=tn("input"),cut=tn("input"),move=tn("input"),vol=tn("input");
  file.type="file";file.accept=".json";cut.type="date";cut.value=cut.max=report.as_of;
  cut.style.minWidth="145px";file.style.minWidth="225px";
  for(const input of [move,vol]) {input.type="number";input.step="any";input.value="0";input.style.width="7em";}
  const status=tn("p","","val-note"),output=tn("div");
  status.setAttribute("role","status");
  for(const [name,el] of [["Option JSON",file],["Known through",cut],["Spot move %",move],["Vol points",vol]]) {
    const label=tn("label",name+" ");el.setAttribute("aria-label",name);label.append(el);controls.append(label);
  }
  let token=0,p;
  function draw() {
    status.textContent="";output.replaceChildren();
    if(!p) return;
    try {
      if(!cut.validity.valid) throw Error("Choose a cutoff through "+report.as_of+".");
      const {lines,valid,skew,realized,held,total}=optionRisk(p,cut.value,move.valueAsNumber,vol.valueAsNumber);
      const fmt=x=>typeof x==="number"?x.toLocaleString("en-US",{maximumFractionDigits:6}):x;
      status.textContent=[p.instrument,p.date,p.marketClose,p.source,"Known "+p.known,"Spot "+fmt(p.spot)+" "+p.currency,
        "Rate "+p.ratePct+"%","Dividend "+p.dividendPct+"%",valid+"/"+lines.length+" IVs"].join(" · ");
      const labels=["Delta","Gamma","Vega / pt","Theta / day","Rho / pt"];
      const greeks=g=>[g?.delta,g?.gamma,g?.vega,g?.theta,g?.rho];
      function table(title,headers,rows) {
        if(!rows.length) return;
        const box=tn("div");
        function page(i) {
          box.replaceChildren(tn("h4",title),terminalTable(headers,rows.slice(i,i+10).map(r=>r.map(fmt))));
          if(i) box.append(tb("Previous",()=>page(i-10)));
          if(i+10<rows.length) box.append(tb("Next",()=>page(i+10)));
        }
        page(0);output.append(box);
      }
      if(total) table("Portfolio · "+p.currency,["Held lines",...labels,"Shock P&L"],[[held,...greeks(total),total.pnl]]);
      else output.append(tn("p",held?"Portfolio withheld · check held lines.":"No positions in this sample.","val-note"));
      if(total && total.pnl===null) output.append(tn("p","Shock withheld · nonpositive scenario volatility.","val-note"));
      table("European midpoints",["ID","Expiry","Side","Strike","K / S","Bid","Ask","Mid","IV %","Checks"],
        lines.map(x=>[x.c.id,x.c.expiry,x.c.side,x.k,x.k/p.spot,x.c.bid,x.c.ask,x.mark,x.iv,
          [...new Set(x.flags)].join(", ")||"No flag"]));
      table("Sensitivities per underlying unit · shock P&L per position",
        ["ID","Lots","Multiplier",...labels,"Shock P&L"],lines.map(x=>[x.c.id,x.c.quantity,x.c.multiplier,...greeks(x.g),x.pnl]));
      table("Skew · high minus low strike IV",["Expiry","Side","Quoted","Solved","Low K","High K","Gap pp"],skew);
      table("Matched outcomes",["ID","Expiry","IV %","Realized %","IV − RV pp","Returns","Known","Source"],realized);
      if(!realized.length) output.append(tn("p","No matched realized window through "+cut.value+".","val-note"));
    } catch(e) {output.replaceChildren();status.textContent=e.message;}
  }
  function clear(){token++;file.value="";p=null;draw();}
  file.onchange=async()=>{
    const item=file.files[0];clear();const seq=token;
    if(!item) return;
    try {
      if(item.size>5000000) throw Error();
      const data=JSON.parse(await item.text());
      if(seq!==token) return;
      if(!data || typeof data!=="object") throw Error();
      p=data;draw();
    } catch {if(seq===token) status.textContent="Use an option snapshot up to 5 MB.";}
  };
  cut.oninput=move.oninput=vol.oninput=draw;controls.append(tb("Clear options",clear));
  const help=tn("details");
  help.append(tn("summary","Option fields and units"),
    tn("p","Provide instrument, currency, date, known, marketClose, source, spot, ratePct, dividendPct, exercise (European) and quotes. Each quote needs id, expiry, side (Call or Put), strike, bid, ask, signed quantity and multiplier.","val-note"),
    tn("p","Optional windows need instrument, marketClose, source, known, expiry, complete (true) and consecutive closes with date and value. Realized volatility uses squared log returns over actual years. Supply consistent units and complete calendars.","val-note"),
    tn("p","Delta and gamma measure sensitivity to unit spot moves. Vega and rho use one percentage point. Theta uses a calendar day. Instantaneous scenario reprices each contract with flat additive volatility shifts. Midpoint tests cover bounds, verticals, convexity and paired parity only.","val-note"));
  panel.append(tn("summary","Options · implied volatility, portfolio Greeks and matched outcomes"),
    tn("p","Private snapshot · European Black–Scholes–Merton, ACT/365, flat continuous rates and yield. Discrete payouts, exercise features, trading costs and liquidity can materially change results.","val-note"),
    controls,help,status,output);
  return panel;
}
