// Explicitly scoped to the current browser session. Never infer a high or low from a close.
const GraphitePlots = (() => {
  const finite = Number.isFinite;
  const fields = ["date", "open", "high", "low", "close", "volume"];
  function parse(text, curve, cutoff) {
    const lines = text.trim().split(/\r?\n/);
    const columns = lines.shift().toLowerCase().trim();
    const keys = curve ? ["date", "months", "yield_pct"] : fields;
    if (columns !== keys.join(",") || !lines.length || lines.length > 10000)
      throw Error("Expected " + keys.join(",") + " and 1–10,000 rows.");
    const seen = new Set();
    const points = lines.map(line => {
      const cells = line.split(",").map(v => v.trim());
      const date = cells[0];
      if (cells.length !== keys.length || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          !finite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date || date > cutoff)
        throw Error("Check the ISO dates, column count and decision cutoff.");
      const row = {date};
      for (const [i,k] of keys.entries()) if (i) {
        if (!/^-?\d+(\.\d+)?$/.test(cells[i]) || !finite(+cells[i]) || Math.abs(+cells[i]) > 1e15)
          throw Error("Missing or invalid numeric value.");
        row[k] = +cells[i];
      }
      if (curve) {
        if (!Number.isInteger(row.months) || row.months < 1 || row.months > 1200)
          throw Error("Use positive maturities in months.");
      } else if (row.low <= 0 || row.low > Math.min(row.open,row.close) ||
          row.high < Math.max(row.open,row.close) || row.volume < 0 || !Number.isInteger(row.volume))
        throw Error("Invalid OHLC range or share volume.");
      const key = curve ? row.months : date;
      if (seen.has(key)) throw Error("Duplicate observation.");
      seen.add(key);
      return row;
    });
    if (curve && points.some(p => p.date !== points[0].date)) throw Error("Import one curve date at a time.");
    return points.sort((a,b) => curve ? a.months-b.months : a.date.localeCompare(b.date));
  }
  function resample(points, interval) {
    if (interval === "day") return points;
    const result = [];
    let lastKey;
    for (const p of points) {
      const d = new Date(p.date);
      d.setUTCDate(d.getUTCDate() - (d.getUTCDay()+6)%7);
      const key = interval === "week" ? d.toISOString().slice(0,10) : p.date.slice(0,7);
      if (key !== lastKey) result.push({...p});
      else {
        const item = result.at(-1);
        item.date = p.date;
        item.high = Math.max(item.high,p.high);
        item.low = Math.min(item.low,p.low);
        item.close = p.close;
        item.volume += p.volume;
        if (!Number.isSafeInteger(item.volume)) throw Error("Volume exceeds precise numeric range.");
      }
      lastKey = key;
    }
    return result;
  }
  function relative(a,b) {
    const other = new Map(b.map(p => [p.date,p.close]));
    const both = a.filter(p => other.has(p.date));
    return both.map(p => ({date:p.date, value:100*(p.close/both[0].close - other.get(p.date)/other.get(both[0].date))}));
  }
  return {parse, resample, relative};
})();

let refreshGraphitePlots = () => {};
function initGraphitePlots() {
  $("gp").hidden = false;
  const mode = $("gp-mode"), interval = $("gp-interval"), range = $("gp-window");
  const host = $("gp-plot"), output = $("gp-output"), status = $("gp-source");
  const inputs = new Map();
  for (const view of ["Financials","Candles","OHLC","Line","Area","Volume","Relative","Sovereign curve",
    "Sector","Correlation","Drawdown","Allocation","Economics","Factors"]) mode.add(new Option(view, view));
  for (const kind of ["price","benchmark","curve"]) {
    const input = $("gp-" + kind);
    let version = 0;
    input.onchange = async () => {
      const file = input.files[0], row = terminalState.selected;
      if (!file) return;
      const id = ++version, key = kind === "price" ? securityKey(row || {}) : kind;
      try {
        if (kind === "price" && !row) throw Error("Select a ticker before importing prices.");
        if (file.size > 2000000) throw Error("Maximum file size is 2 MB.");
        const points = GraphitePlots.parse(await file.text(),kind === "curve",report.as_of);
        if (version !== id) return;
        inputs.set(key,{name:file.name,points});
        $("gp-load").textContent = file.name + " · " + points.length + " rows for " + key;
        if (kind === "curve") mode.value = "Sovereign curve";
        if (kind === "price" && row === terminalState.selected) mode.value = "Candles";
        refreshGraphitePlots();
      } catch (error) {
        if (id === version) $("gp-load").textContent = "Import rejected. " + error.message + " Existing series unchanged.";
      } finally { if (id === version) input.value = ""; }
    };
  }
  function dataset(view, row) {
    const history = terminalState.historyRow === row ? terminalState.history : null;
    if (view === "Financials") {
      const key = $("terminal-financial-metric").value;
      return ["SEC fiscal years · " + key + " · USD", (history || []).filter(h => Number.isFinite(h.values?.[key]))
        .map(h => ({date:h.period_end,value:h.values[key]})), "Select a company and load financial history."];
    }
    if (view === "Economics") {
      const {rows,label,year} = graphiteGeography.current();
      return ["Local WDI · " + (label || "") + " · " + (year || "") + " · reported values only",
        rows.filter(r => Number.isFinite(r.value)).sort((a,b)=>b.value-a.value)
          .map(r => ({date:r.code,value:r.value})), "Import WDI observations in Macro."];
    }
    if (view === "Allocation") {
      const book = frozenRiskBook || TerminalMath.ledger(terminalStore("ledger", []),new Map());
      const marked = Number.isFinite(book.equity);
      const holdings = book.positions.filter(p=>p.quantity>0).map(p=>({date:p.key,value:marked?p.value:p.cost}));
      holdings.push({date:"Cash",value:book.cash});
      const total = holdings.reduce((sum,h)=>sum+h.value,0);
      return [(frozenRiskBook ? "Frozen RISK" : "Paper ledger") + (marked ? " · marked %" : " · cost including fees %"),
        total > 0 ? holdings.map(h=>({...h,value:h.value/total*100})) : [], "No funded paper portfolio."];
    }
    if (view === "Sector") {
      const groups = new Map(), issuers = new Set();
      for (const r of report.rows) {
        if (!r.sic || issuers.has(r.cik)) continue;
        issuers.add(r.cik);
        const group = r.sic.slice(0,2);
        groups.set(group,(groups.get(group)||0)+1);
      }
      return ["SEC · distinct issuers by two-digit SIC group", [...groups].sort((a,b)=>b[1]-a[1])
        .map(([k,value])=>({date:"SIC "+k,value}))];
    }
    if (view === "Factors") return ["SEC · quality factor peer percentiles (0–100)",
      Object.entries(row?.screens.quality?.components || {}).filter(([,v])=>Number.isFinite(v.percentile))
        .map(([date,v])=>({date,value:v.percentile})), "No quality factor coverage for this company."];
    if (view === "Sovereign curve") {
      const curve = inputs.get("curve");
      return ["Local yield % · " + (curve ? curve.name + " · " + curve.points[0].date : ""),
        (curve?.points || []).map(p=>({date:p.months+" mo",value:p.yield_pct})), "Import one dated sovereign curve."];
    }
    const source = row && inputs.get(securityKey(row));
    if (!source) return ["Local USD price data",[], "Import OHLCV for this ticker. Published quotes are unavailable."];
    const bars = input => GraphitePlots.resample(input.points.slice(-Number(range.value)), interval.value);
    const series = bars(source), unit = source.name + " · " + interval.value;
    if (["Correlation","Relative"].includes(view)) {
      const reference = inputs.get("benchmark");
      if (!reference) return [unit,[], "Import a reference series on the same adjustment basis."];
      const other = bars(reference), names = unit + " / " + reference.name;
      if (view === "Relative") {
        const matched = GraphitePlots.relative(series,other);
        return [names+" · return spread in percentage points",matched.length >= 2 ? matched : [], "Need two matched closing dates."];
      }
      const close = p => ({date:p.date,value:p.close});
      const pair = TerminalMath.returnCorrelation(series.map(close),other.map(close));
      return [names+" · Pearson coefficient on matched log returns",
        pair ? [{date:pair.observations+" paired intervals",value:pair.value}] : [],
        "Need 30 identical return intervals with nonzero variance."];
    }
    let peak = 0;
    return [unit + (view === "Volume" ? " · shares" : view === "Drawdown" ? " · security drawdown %" : " · USD"),
      series.map(p => {
        peak = Math.max(peak,p.close);
        return {...p, value:view === "Volume" ? p.volume : view === "Drawdown" ? 100*(p.close/peak-1) : p.close};
      })];
  }
  refreshGraphitePlots = () => {
    output.disabled = true;
    host.replaceChildren();
    const view = mode.value, row = terminalState.selected;
    interval.disabled = range.disabled = !["Candles","OHLC","Line","Area","Volume","Relative","Correlation","Drawdown"].includes(view);
    try {
      const [source,points,missing] = dataset(view,row);
      const context = ["Sector","Allocation","Economics","Sovereign curve"].includes(view) ? "" : row?.ticker || "";
      status.textContent = [view,context,source,points.length+" observations",points.length ? "" : missing].filter(Boolean).join(" · ");
      if (!points.length) return;
      drawGraphitePlot(host,points,view);
      output.disabled = false;
      output.onclick = () => terminalCSV([["cutoff","view","symbol","source","label","value","open","high","low","close","volume"],
        ...points.map(p=>[report.as_of,view,context,source,p.date,p.value,p.open,p.high,p.low,p.close,p.volume])],
        "graphite-"+view.toLowerCase().replaceAll(" ","-")+".csv");
    } catch (error) { status.textContent = error.message; }
  };
  mode.onchange = interval.onchange = range.onchange = refreshGraphitePlots;
  $("terminal-financial-metric").addEventListener("change", refreshGraphitePlots);
  refreshGraphitePlots();
}

function drawGraphitePlot(host, points, view) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns,"svg");
  svg.setAttribute("viewBox","0 0 920 300");
  svg.setAttribute("role","img");
  svg.setAttribute("aria-label",view+" · equally spaced observations");
  const elem = (tag, attrs, text) => {
    const n = document.createElementNS(ns,tag);
    for (const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
    if (text !== undefined) n.textContent = text;
    svg.append(n);
    return n;
  };
  const ohlc = view === "Candles" || view === "OHLC";
  const columns = ["Volume","Financials","Allocation","Economics","Factors","Sector","Correlation"].includes(view);
  let lo = Math.min(...points.map(p=>ohlc?p.low:p.value));
  let hi = Math.max(...points.map(p=>ohlc?p.high:p.value));
  if (columns) { lo = Math.min(0,lo); hi = Math.max(0,hi); }
  if (view === "Correlation") { lo = -1; hi = 1; }
  if (hi === lo) { hi += 1; lo -= 1; }
  const x = i => 8 + 810*(i+.5)/points.length, y = n => 255 - 236*(n-lo)/(hi-lo);
  const w = Math.max(.1,Math.min(32, 620/points.length));
  const line = (x1,y1,x2,y2,stroke) => elem("line",{x1,y1,x2,y2,stroke});
  for (let i=0;i<=4;i++) {
    const tick = lo + (hi-lo)*i/4;
    line(8,y(tick),818,y(tick),"var(--border)");
    elem("text",{x:828,y:y(tick)+4,fill:"currentColor","font-size":12},
      new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:3}).format(tick));
  }
  if (lo < 0 && hi > 0) line(8,y(0),818,y(0),"var(--muted)");
  if (ohlc || columns) {
    points.forEach((p,i)=>{
      const up = p.close >= p.open, color = up ? "#83b39a" : "#c38189", cx = x(i);
      if (ohlc) {
        line(cx,y(p.high),cx,y(p.low),color);
        if (view === "OHLC") {
          line(cx-w/2,y(p.open),cx,y(p.open),color);
          line(cx,y(p.close),cx+w/2,y(p.close),color);
        } else elem("rect",{x:cx-w/2,y:y(Math.max(p.open,p.close)),width:w,
          height:Math.max(.9,Math.abs(y(p.open)-y(p.close))),stroke:color,fill:up?"#174d32":"#5b2028"});
      } else elem("rect",{x:cx-w/2,y:Math.min(y(0),y(p.value)),width:w,
          height:Math.abs(y(0)-y(p.value)),fill:view==="Volume"?color:"var(--accent)"});
    });
  } else {
    const d = points.map((p,i)=>(i?"L":"M")+x(i)+","+y(p.value)).join("");
    if (view === "Area") elem("path",{d:d+"L"+x(points.length-1)+",255L"+x(0)+",255Z",fill:"#174d32"});
    elem("path",{d,fill:"none",stroke:"currentColor","stroke-width":2});
    if (points.length<=60) points.forEach((p,i)=>elem("circle",{cx:x(i),cy:y(p.value),r:3,fill:"var(--accent)"}));
  }
  for (const i of new Set([0,points.length-1]))
    elem("text",{x:i?818:8,y:281,"text-anchor":i?"end":"start",fill:"currentColor","font-size":12},points[i].date);
  const cursor = line(0,18,0,255,"var(--gold)");
  const slider = tn("input"), text = tn("output");
  slider.type = "range";
  slider.min = 0;
  slider.max = points.length-1;
  slider.value = points.length-1;
  slider.setAttribute("aria-label","Inspect GP observation");
  const update = () => {
    const i = Number(slider.value), p = points[i];
    cursor.setAttribute("x1",x(i)); cursor.setAttribute("x2",x(i));
    text.textContent = p.date + " · " + (ohlc ?
      ["open","high","low","close","volume"].map(k=>k+" "+p[k]).join(" · ") : p.value.toLocaleString("en-US",{maximumFractionDigits:8}));
    slider.setAttribute("aria-valuetext",text.textContent);
  };
  slider.oninput = update;
  svg.addEventListener("pointermove",event=>{
    const point = new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    slider.value = Math.floor((point.x-8)/810*points.length);
    update();
  });
  update();
  host.append(svg,slider,text,tn("p","Observation spacing · no interpolation of missing dates. Use the slider or arrow keys to inspect each value.","val-note"));
}
