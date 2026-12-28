// Macro charts and a transparent, relevance-first research newsroom.
const MACRO_WINDOWS = { "3m": 92, "1y": 366, "3y": 1098, "5y": 1830 };
let macroWindow = "1y",
  macroGroup = "all",
  cpiMode = "index";
const NEWS_TOPICS = {
  all: "All stories",
  earnings: "Earnings & guidance",
  macro: "Economy & rates",
  deals: "Deals & capital",
  regulatory: "Regulatory & legal",
  markets: "Markets",
};
let newsTopic = "all",
  newsVisible = 9,
  newsSignature = "";
function macroGroupFor(id) {
  return ["FEDFUNDS", "DGS2", "DGS10", "T10Y2Y"].includes(id)
    ? "rates"
    : id === "BAMLH0A0HYM2"
      ? "credit"
      : "economy";
}
function macroDay(day) {
  return typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().startsWith(day);
}

function normalizedMacroPoints(series, mode, range, anchor) {
  if (typeof anchor !== "string" || !macroDay(anchor.slice(0, 10)) ||
      (anchor.length !== 10 && !/^.{10}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(anchor)))
    return [];
  const end = Date.parse(anchor),
    start = end - (MACRO_WINDOWS[range] || MACRO_WINDOWS["5y"]) * 86400000,
    source = mode === "yoy" ? series.year_over_year_observations : series.observations,
    byDate = new Map();
  if (!Number.isFinite(end) || !Array.isArray(source)) return [];
  for (const point of source) {
    if (!macroDay(point?.date) || !Number.isFinite(point.value)) continue;
    const {date, value} = point;
    const conflict = byDate.has(date) && byDate.get(date).value !== value;
    byDate.set(date, {date, value: conflict ? null : value});
  }
  if (Array.isArray(series.missing_dates))
    for (const date of series.missing_dates)
      if (macroDay(date)) byDate.set(date, {date, value: null});
  return [...byDate.values()]
    .filter((p) => Date.parse(p.date) >= start && Date.parse(p.date) <= end)
    .sort((a, b) => a.date.localeCompare(b.date));
}
function macroUnitSuffix(series, mode) {
  return mode === "yoy"
    ? "%"
    : /percentage points/i.test(series.units)
      ? " pp"
      : /percent/i.test(series.units)
        ? "%"
        : "";
}
function chartDate(value) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value + "T00:00:00Z"));
}
function macroNumber(value, compact = false) {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: compact ? 1 : 3,
    ...(compact ? { notation: "compact" } : {}),
  }).format(value);
}
function macroSvg(tag, attrs, text) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs))
    el.setAttribute(key, String(value));
  if (text !== undefined) el.textContent = text;
  return el;
}
function drawMacroChart(host, series, points, mode) {
  const valid = points.filter((p) => Number.isFinite(p.value)),
    suffix = macroUnitSuffix(series, mode);
  if (valid.length < 2 || (valid.length < 3 && /monthly|quarterly/i.test(series.units || ""))) {
    host.append(
      interfaceNode(
        "p",
        "Too few observations in this range. Choose a longer period to check for earlier data.",
        "chart-empty",
      ),
    );
    return;
  }
  const width = 600,
    height = 230,
    left = 68,
    right = 580,
    top = 20,
    bottom = 182;
  const values = valid.map((p) => p.value),
    rawMin = Math.min(...values),
    rawMax = Math.max(...values),
    pad = Math.max((rawMax - rawMin) * 0.13, Math.abs(rawMax) * 0.006, 0.025),
    min = rawMin - pad,
    max = rawMax + pad;
  const first = Date.parse(points[0].date),
    last = Date.parse(points.at(-1).date),
    x = (date) =>
      left +
      ((Date.parse(date) - first) / (last - first || 1)) * (right - left),
    y = (value) => bottom - ((value - min) / (max - min)) * (bottom - top);
  const svg = macroSvg("svg", {
    viewBox: "0 0 " + width + " " + height,
    role: "img",
    "aria-label":
      series.label + " trend, " + valid[0].date + " to " + valid.at(-1).date,
  });
  svg.append(
    macroSvg(
      "title",
      {},
      series.label + " · " + valid.length + " reported observations",
    ),
    macroSvg(
      "desc",
      {},
      "Time is proportional to observation dates. Y-axis uses an adaptive scale. Missing recorded observations break the line. No forecasts.",
    ),
  );
  for (let i = 0; i < 4; i++) {
    const value = min + ((max - min) * i) / 3,
      yy = y(value);
    svg.append(
      macroSvg("line", {
        x1: left,
        x2: right,
        y1: yy,
        y2: yy,
        class: "macro-gridline",
      }),
      macroSvg(
        "text",
        { x: left - 10, y: yy + 4, "text-anchor": "end", class: "macro-axis" },
        (Math.abs(value) >= 10000
          ? macroNumber(value, true)
          : new Intl.NumberFormat("en-US", {
              maximumFractionDigits: Math.min(
                4,
                Math.max(0, -Math.floor(Math.log10((max - min) / 3)) + 1),
              ),
            }).format(value)) + suffix,
      ),
    );
  }
  if (min < 0 && max > 0)
    svg.append(
      macroSvg("line", {
        x1: left,
        x2: right,
        y1: y(0),
        y2: y(0),
        class: "macro-zero",
      }),
    );
  let path = "",
    pen = false;
  for (const point of points) {
    if (point.value === null) {
      pen = false;
      continue;
    }
    path += (pen ? " L " : " M ") + x(point.date) + " " + y(point.value);
    pen = true;
  }
  svg.append(macroSvg("path", { d: path, fill: "none", class: "macro-line" }));
  if (valid.length < 65)
    for (const point of valid)
      svg.append(
        macroSvg("circle", {
          cx: x(point.date),
          cy: y(point.value),
          r: 2.4,
          class: "macro-data-dot",
        }),
      );
  const labels = [
    ...new Map(
      [
        points[0],
        points[Math.floor((points.length - 1) / 2)],
        points.at(-1),
      ].map((p) => [p.date, p]),
    ).values(),
  ];
  for (const [index, p] of labels.entries())
    svg.append(
      macroSvg(
        "text",
        {
          x: x(p.date),
          y: 213,
          "text-anchor":
            index === 0
              ? "start"
              : index === labels.length - 1
                ? "end"
                : "middle",
          class: "macro-axis",
        },
        new Intl.DateTimeFormat("en-US", {
          timeZone: "UTC",
          month: "short",
          year: "2-digit",
        }).format(new Date(p.date + "T00:00:00Z")),
      ),
    );
  const cursor = macroSvg("line", {
      x1: 0,
      x2: 0,
      y1: top,
      y2: bottom,
      class: "macro-cursor",
    }),
    dot = macroSvg("circle", { cx: 0, cy: 0, r: 5, class: "macro-selected" });
  svg.append(cursor, dot);
  const overlay = macroSvg("rect", {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
    fill: "transparent",
  });
  svg.append(overlay);
  const readout = interfaceNode("p", undefined, "macro-readout"),
    slider = document.createElement("input");
  slider.type = "range";
  slider.min = "0";
  slider.max = String(valid.length - 1);
  slider.value = slider.max;
  slider.setAttribute("aria-label", "Inspect " + series.label + " observation");
  function inspect(index) {
    index = Math.max(0, Math.min(valid.length - 1, index));
    const p = valid[index],
      xx = x(p.date);
    cursor.setAttribute("x1", xx);
    cursor.setAttribute("x2", xx);
    dot.setAttribute("cx", xx);
    dot.setAttribute("cy", y(p.value));
    readout.textContent =
      chartDate(p.date) + " · " + macroNumber(p.value) + suffix;
    slider.value = index;
    slider.setAttribute("aria-valuetext", readout.textContent);
  }
  overlay.onpointermove = (event) => {
    const box = svg.getBoundingClientRect(),
      xx = ((event.clientX - box.left) * width) / box.width;
    let best = 0;
    for (let i = 1; i < valid.length; i++)
      if (Math.abs(x(valid[i].date) - xx) < Math.abs(x(valid[best].date) - xx))
        best = i;
    inspect(best);
  };
  slider.oninput = () => inspect(Number(slider.value));
  host.append(svg, readout, slider);
  inspect(valid.length - 1);
  const table = interfaceNode("details", undefined, "macro-data-table");
  table.append(
    interfaceNode("summary", "View observations (" + valid.length + ")"),
  );
  const wrap = interfaceNode("div", undefined, "val-table-wrap"),
    grid = interfaceNode("table", undefined, "val-table"),
    head = interfaceNode("thead"),
    headrow = interfaceNode("tr"),
    body = interfaceNode("tbody");
  headrow.append(
    interfaceNode("th", "Observation date"),
    interfaceNode("th", "Value" + (suffix ? " (" + suffix.trim() + ")" : "")),
  );
  head.append(headrow);
  grid.append(head, body);
  for (const p of [...valid].reverse()) {
    const tr = interfaceNode("tr");
    tr.append(
      interfaceNode("td", p.date),
      interfaceNode("td", macroNumber(p.value) + suffix),
    );
    body.append(tr);
  }
  wrap.append(grid);
  table.append(wrap);
  host.append(table);
}
// End-of-day publisher replay. Only private, explicitly dated observations
// can support a local-knowledge claim. A service check is never a release.
const macroReplay = (() => {
  const definitions = {
    CUUR0000SA0: ["CPI-U, all items", "1982-84=100", "NSA", "monthly", "cpi"],
    WPU00000000: ["PPI, all commodities", "1982=100", "NSA", "monthly", "ppi"],
    CES0000000001: ["Nonfarm payrolls", "thousand jobs", "SA", "monthly", "empsit"],
    LNS14000000: ["Unemployment", "%", "SA", "monthly", "empsit"],
    "bea:nipa:real_gdp:qoq_saar": ["Real GDP growth, quarter over quarter", "%", "SAAR", "quarterly", "BEA"],
    "GC.DOD.TOTL.GD.ZS": ["Central government debt", "% GDP", "Annual", "annual", "WDI"],
    "GC.BAL.CASH.GD.ZS": ["Cash surplus or deficit", "% GDP", "Annual", "annual", "WDI"],
    "FP.CPI.TOTL.ZG": ["CPI inflation", "%", "Annual", "annual", "WDI"],
    "NY.GDP.MKTP.KD.ZG": ["Real GDP growth", "%", "Annual", "annual", "WDI"],
    "SL.UEM.TOTL.ZS": ["Unemployment · modeled ILO estimate", "%", "Annual", "annual", "WDI"],
  };
  for (const [key, maturity] of [["DGS3MO","3M"],["DGS2","2Y"],["DGS10","10Y"],["DGS30","30Y"],["DFF",null]])
    definitions[key] = [maturity ? "Treasury constant maturity · "+maturity : "Effective federal funds",
      "%", "NSA", "daily", "H.15"];

  const days = (to, from) => (Date.parse(to) - Date.parse(from)) / 86400000;
  const maxAge = {daily:7, monthly:75, quarterly:150, annual:730, decision:90};
  const key = r => [r.code,r.series,r.period].join("|");

  function periodEnd(period, frequency) {
    if (typeof period !== "string") return null;
    if (frequency === "daily" || frequency === "decision") return macroDay(period) ? period : null;
    if (frequency === "annual") return /^(19|20)\d\d$/.test(period) ? period+"-12-31" : null;
    const match = (frequency === "monthly" ? /^((?:19|20)\d\d)-(0[1-9]|1[0-2])$/ :
      /^((?:19|20)\d\d)-Q([1-4])$/).exec(period);
    if (!match) return null;
    const month = Number(match[2]) * (frequency === "monthly" ? 1 : 3);
    return new Date(Date.UTC(Number(match[1]),month,0)).toISOString().slice(0,10);
  }

  function validSource({series, citation, published}, source) {
    if (typeof citation !== "string" || citation.length > 400) return false;
    if (source === "WDI") return citation === "https://data.worldbank.org/indicator/"+series;
    if (source === "H.15") {
      const root = "https://www.federalreserve.gov/releases/h15/";
      return citation === root || citation === root+published.replaceAll("-","")+"/";
    }
    if (source === "BEA") {
      const news = "https://www.bea.gov/news/"+published.slice(0,4)+"/";
      const pdf = "https://www.bea.gov/sites/default/files/"+published.slice(0,7)+"/";
      return (citation.startsWith(news) && /^gross-domestic-product-[a-z0-9-]+$/.test(citation.slice(news.length))) ||
        (citation.startsWith(pdf) && /^gdp[a-z0-9-]+\.pdf(?:#page=\d+)?$/.test(citation.slice(pdf.length)));
    }
    const stamp = published.slice(5,7)+published.slice(8)+published.slice(0,4);
    return citation === "https://www.bls.gov/news.release/archives/"+source+"_"+stamp+".htm";
  }

  function validValue(series, value, source) {
    if (value === null) return true;
    if (!Number.isFinite(value) || Math.abs(value) > 1e12) return false;
    if (Number(value.toFixed(8)) !== value) return false;
    if (source === "H.15") return Math.abs(value) <= 100 && Math.round(value*100)/100 === value;
    if (source === "cpi" || source === "ppi") return value > 0;
    if (series === "CES0000000001" || series === "GC.DOD.TOTL.GD.ZS") return value >= 0;
    if (series === "LNS14000000" || series === "SL.UEM.TOTL.ZS") return value >= 0 && value <= 100;
    if (series === "GC.BAL.CASH.GD.ZS") return true;
    return value >= -100;
  }

  function parse(text, economies) {
    const raw = JSON.parse(text);
    // Flat records have nine scalar fields. Count separators outside strings
    // to detect duplicate keys that JSON.parse would silently collapse.
    const tokens = text.replace(/"(?:[^"\\]|\\.)*"/g,"");
    if (!Array.isArray(raw) || (tokens.match(/:/g) || []).length !== 9*raw.length)
      throw Error("Use nine distinct fields per release.");
    // No conversion of tiny values to reported zeros or rounded yield inputs.
    for (const [literal] of tokens.matchAll(/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g)) {
      const precision = literal.split(".")[1]?.length ?? 0;
      if (/[eE]/.test(literal) || precision > 8 ||
          Number(literal).toFixed(precision) !== literal)
        throw Error("Use plain numbers with up to eight decimal places and no rounding.");
    }
    return read(raw,economies);
  }

  function read(rows, economies) {
    if (!Array.isArray(rows) || !rows.length || rows.length > 10000)
      throw Error("Supply 1–10,000 authorized release rows.");
    const seen = new Set();
    return rows.map((r,i) => {
      const fail = () => { throw Error("Check the series, geography, units, dates and source in row "+(i+1)+"."); };
      if (typeof r?.series !== "string" || !Object.hasOwn(definitions,r.series) ||
          Object.keys(r).length !== 9) fail();
      const [title,unit,adjustment,frequency,source] = definitions[r.series];
      const end = periodEnd(r.period,frequency);
      if ((source === "WDI" ? !economies.has(r.code) : r.code !== "USA") ||
          r.unit !== unit || r.adjustment !== adjustment || !end ||
          !macroDay(r.published) || !macroDay(r.known) || r.known < r.published ||
          end > r.published || ((frequency !== "daily" || r.series === "DFF") && end === r.published) ||
          !validValue(r.series,r.value,source) || !validSource(r,source)) fail();
      const id = key(r)+"|"+r.published;
      if (seen.has(id)) throw Error("Duplicate publication for one observation.");
      seen.add(id);
      return {...r,title,frequency,end,stage:"Supplied edition"};
    });
  }

  function select(book,{through,published,known}) {
    if (![through,published,known].every(macroDay)) throw Error("Choose valid cutoff days.");
    const groups = new Map();
    for (const row of book) {
      if (row.end > through || row.published > published || (row.known && row.known > known)) continue;
      const id = key(row);
      if (!groups.has(id)) groups.set(id,[]);
      groups.get(id).push(row);
    }
    const result = [];
    for (const history of groups.values()) {
      history.sort((a,b)=>a.published.localeCompare(b.published));
      const row = history.at(-1), prior = history.at(-2);
      const related = (series,period) => groups.get(key({...row,series,period}))
        ?.reduce((a,b)=>a.published>b.published?a:b).value;
      const age = days(through,row.end);
      const revision = row.value != null && prior?.value != null ?
        Number((row.value-prior.value).toFixed(10)) : null;
      let slope = null, yoy = null;
      if (row.series === "DGS10" && row.value !== null) {
        const two = related("DGS2",row.period);
        if (two != null) slope = Math.round(100*row.value)-Math.round(100*two);
      }
      if (["CUUR0000SA0","WPU00000000"].includes(row.series) && row.value !== null) {
        const base = related(row.series,(Number(row.period.slice(0,4))-1)+row.period.slice(4));
        const change = base > 0 ? 100*(row.value/base-1) : NaN;
        if (Number.isFinite(change)) yoy = Number(change.toFixed(8));
      }
      result.push({...row,history,revision,slope,yoy,age,stale:age > maxAge[row.frequency],
        lag:days(row.published,row.end)});
    }
    return result.sort((a,b)=>b.end.localeCompare(a.end) || a.code.localeCompare(b.code) ||
      a.series.localeCompare(b.series));
  }

  async function archive(report) {
    const cutoff = report.as_of, rows = [], issues = [];
    if (!macroDay(cutoff)) throw Error("Missing report cutoff.");
    function add(row) {
      if (row.published > cutoff) return;
      const end = periodEnd(row.period,row.frequency);
      rows.push({known:null,code:"USA",...row,end});
    }
    // The selected Table 1 contains both levels in one edition. The
    // November column is not evidence of its first publication date.
    for (const [period,value] of [["2025-11",324.122],["2025-12",324.054]])
      add({series:"CUUR0000SA0",title:"BLS CPI-U, all items",unit:"1982-84=100",adjustment:"NSA",
        frequency:"monthly",stage:"Table 1",published:"2026-01-13",period,value,
        citation:"https://www.bls.gov/news.release/archives/cpi_01132026.htm"});

    const study = publishedLaborReleases("Total nonfarm",cutoff);
    for (const line of study.historyView?.rows ?? []) {
      const [period,measure,stage,value] = line, published = line[9];
      if (measure !== "Hires") continue;
      const source = study.sources.get(published);
      add({series:"JTS000000000000000HIL",title:"BLS nonfarm hires · monthly flow",
        unit:"thousand hires",adjustment:"SA",frequency:"monthly",period,value,published,
        stage:source.edition+" · Table 2 · "+stage,citation:source.source});
    }

    try {
      const book = await reviewedStateReleases(report.state_releases,cutoff);
      const {releases,benchmark} = stateQuarterly(cutoff,cutoff,"gdp","","high",stateRates,book);
      const gdp = {series:"bea:nipa:real_gdp:qoq_saar",title:"BEA real GDP growth, quarter over quarter",
        unit:"%",adjustment:"SAAR",frequency:"quarterly"};
      for (const [i,r] of releases.entries()) {
        add({...gdp,period:r.period.replace(" ","-"),value:benchmark[i],published:r.date,
          stage:r.issue+" · US benchmark",citation:r.link});
        // The national revision is printed separately from the state table.
        if (r.issue === "BEA 26-42")
          add({...gdp,period:"2026-Q1",value:2.5,published:r.date,
            stage:r.issue+" · Annual revision",citation:r.source+"#page=8"});
      }
    } catch { issues.push("BEA archive unavailable"); }

    for (const r of bankDecisions2025()) {
      if (r.published >= cutoff) continue;
      const code = {"ECB":"Euro area","Federal Reserve":"USA","Bank of England":"GBR"}[r.bank];
      const printed = (r.after/100).toFixed(2)+(r.width ? "–"+((r.after+r.width)/100).toFixed(2) : "");
      add({code,series:r.bank+":"+r.measure,title:r.bank+" · "+r.measure,frequency:"decision",
        unit:"%",adjustment:"N/A",period:r.meeting,published:r.published,effective:r.effective,
        value:r.after/100,printed,stage:"Announcement",citation:r.source});
    }
    try {
      for (const r of officialFxBook(report.fx_reference,cutoff))
        for (const leg of r.rows) {
          const pair = leg.denominator+"/"+leg.numerator;
          add({code:"FX",series:r.source+":"+leg.numerator+"_per_"+leg.denominator,title:r.name+" · "+pair,frequency:"daily",
            unit:leg.numerator+" per "+leg.denominator,adjustment:"N/A",period:r.observation,
            value:leg.value === null ? null : Number(leg.value),printed:leg.value,
            published:r.release,stage:"Reference fixing",citation:r.link});
        }
    } catch { issues.push("FX archive unavailable"); }
    return {rows,issues};
  }

  // Reuse the validated display rows. Never refetch, cache or export the
  // FRED-backed diagnostic, and never infer a release from the check time.
  function snapshot(entries,through) {
    if (!macroDay(through)) throw Error("Choose a valid snapshot day.");
    const ids = {CPI:"CUUR0000SA0",PPI:"WPU00000000",payroll:"CES0000000001",
      unemployment:"LNS14000000",gdp:"bea:nipa:real_gdp:qoq_saar",t3m:"DGS3MO",
      t2y:"DGS2",t10y:"DGS10",t30y:"DGS30",fedFunds:"DFF"};
    const rows = [];
    for (const entry of entries) {
      if (!Object.hasOwn(ids,entry.id) || !publicSeriesClock(entry.checked) ||
          entry.checked.slice(0,10) > through) continue;
      const series = ids[entry.id];
      const [title,unit,adjustment,frequency,source] = definitions[series];
      const period = entry.observation.replace("Q","-Q"), end = periodEnd(period,frequency);
      if (!end || end > entry.checked.slice(0,10) || entry.value === null ||
          !validValue(series,entry.value,source)) continue;
      const age = days(through,end);
      rows.push({series,code:"USA",period,title,unit,adjustment,frequency,age,
        stale:age > maxAge[frequency],value:entry.value,checked:entry.checked,
        citation:entry.link,stage:entry.source,slope:null});
    }
    const ten = rows.find(r=>r.series==="DGS10");
    const two = rows.find(r=>r.series==="DGS2");
    if (ten && two && ten.period === two.period && ten.checked === two.checked)
      ten.slope = Math.round(100*ten.value)-Math.round(100*two.value);
    return rows;
  }

  return {read,parse,select,archive,snapshot};
})();

function mountMacroReplay(host) {
  const panel = tn("details",undefined,"connected-panel"), controls = tn("div",undefined,"monitor-controls");
  panel.id = "macro-replay";
  panel.style.minWidth = "0";
  panel.style.overflowWrap = "anywhere";
  Object.assign(controls.style,{display:"flex",flexWrap:"wrap",alignItems:"end",gap:"8px"});
  function field(label,tag,type) {
    const input = tn(tag), wrap = tn("label",label+" ");
    if (type) input.type = type;
    input.setAttribute("aria-label",label);
    wrap.style.maxWidth = input.style.maxWidth = "100%";
    input.style.display = "block";
    wrap.append(input);
    controls.append(wrap);
    return input;
  }
  const mode = field("Replay source","select"), measure = field("Replay series","select");
  for (const [key,label] of [["archive","Official releases"],["receipt","US indicator check"],
      ["private","Private release history"]]) mode.add(new Option(label,key));
  const through = field("Period through","input","date"), published = field("Published by","input","date"),
    known = field("Known by","input","date");
  const local = tn("div"), rights = tn("input"), consent = tn("label"), file = tn("input");
  rights.type = "checkbox";
  file.type = "file";
  file.accept = ".json";
  file.style.maxWidth = "100%";
  file.setAttribute("aria-label","Private macro releases");
  consent.append(rights," I have permission to use these aggregate releases.");
  local.append(tn("p","Use a JSON array of dated editions up to 2 MB. For WDI, first load the economy list in Global Economy. Files stay in this tab. Uncheck to clear.","val-note"),consent,file);
  const note = tn("p",undefined,"val-note"), status = tn("p",undefined,"val-note"),
    output = tn("div",undefined,"macro-replay-output");
  status.setAttribute("role","status");
  panel.append(tn("summary","Macro release history · dates, lags and revisions"),controls,local,note,status,output);
  host.append(panel);
  let book, supplied = [], version = 0, page = 0;
  const perPage = 20;
  const number = n => n == null ? "—" : n.toLocaleString("en-US",{maximumFractionDigits:8});
  const deltaUnit = r => ["%","% GDP"].includes(r.unit) ? "pp" :
    r.unit.endsWith("=100") ? "index points" : r.unit;

  function observation(r) {
    const name = tn("div");
    name.append(tn("strong",r.period+" · "+r.code),tn("div",r.title));
    name.append(tn("div",r.series,"val-note"));
    const amount = tn("div",(r.printed ?? number(r.value))+" "+r.unit);
    amount.append(tn("div",r.frequency+" · "+r.adjustment,"val-note"));
    if (r.effective) amount.append(tn("div","Effective "+r.effective));
    if (r.series === "DGS10") amount.append(tn("div","10Y − 2Y · "+(r.slope == null ?
      "—" : String(r.slope).replace("-","−")+" bp")));
    if (!r.checked && ["CUUR0000SA0","WPU00000000"].includes(r.series))
      amount.append(tn("div","Year over year · "+number(r.yoy)+(r.yoy == null ? "" : "%")));
    const age = (r.stale ? "Stale · " : "Age ")+r.age+" d";
    const link = connectedLink(r.stage+" ↗",r.citation);
    name.append(amount);
    const history = tn("div");
    history.append(tn("strong",r.checked ? r.checked.slice(0,10) : r.published));
    if (r.checked) {
      history.append(tn("div",r.checked.slice(11,19)+" UTC","val-note"),tn("div",age),link);
      return [name,history];
    }
    history.append(tn("div","Lag "+r.lag+" d · "+age,"val-note"));
    if (r.known) history.append(tn("div","Known "+r.known));
    if (r.history.length > 1) {
      const revisions = tn("details");
      revisions.append(tn("summary",r.history.length+" editions · Δ "+
        (r.revision == null ? "—" : number(r.revision)+" "+deltaUnit(r))));
      for (const h of r.history.slice(0,-1)) {
        const line = tn("div",h.published+" · "+number(h.value)+" "+h.unit+(h.known?" · Known "+h.known:"")+" · ");
        line.append(connectedLink(h.stage+" ↗",h.citation));
        revisions.append(line);
      }
      history.append(revisions);
    }
    history.append(link);
    return [name,history];
  }

  function draw(reset = true) {
    output.replaceChildren();
    if (reset) page = 0;
    const receipt = mode.value === "receipt", privateFile = mode.value === "private";
    const dates = receipt ? [through] : privateFile ? [through,published,known] : [through,published];
    if (dates.some(d=>!macroDay(d.value) || d.value>d.max)) {
      status.textContent = "Choose valid days through "+through.max+".";
      return;
    }
    if (mode.value === "archive" && !book) return;
    const rows = receipt ? macroReplay.snapshot(publicSeriesEvidence,through.value) :
      macroReplay.select(privateFile ? supplied : book.rows,
        {through:through.value,published:published.value,known:known.value});
    const labels = new Map(rows.map(r=>[r.series,r.title]));
    const previous = measure.value;
    if (previous && !labels.has(previous)) labels.set(previous,measure.selectedOptions[0].text);
    measure.replaceChildren(new Option("All eligible series",""));
    for (const [id,title] of [...labels].sort((a,b)=>a[1].localeCompare(b[1])))
      measure.add(new Option(title,id));
    if (labels.has(previous)) measure.value = previous;
    const result = rows.filter(r=>!measure.value || r.series === measure.value);
    const warnings = mode.value === "archive" ? book.issues.join(" · ") : "";
    if (!result.length) {
      status.textContent = (privateFile && !supplied.length ? "No private release history loaded." :
        receipt ? "No eligible indicator check. Load indicators or change the date." :
        "No eligible releases by these dates.")+" "+warnings;
      return;
    }
    const start = page*perPage, visible = result.slice(start,start+perPage);
    status.textContent = (start+1)+"–"+(start+visible.length)+" of "+result.length+" observations · "+
      result.filter(r=>r.value == null).length+" missing · "+result.filter(r=>r.stale).length+" stale · "+
      (receipt ? "No release dates inferred" : "Δ vs previous eligible edition")+" "+warnings;
    if (result.length > perPage) {
      const earlier = tb("Older rows",()=>{page++;draw(false);});
      const later = tb("Newer rows",()=>{page--;draw(false);});
      earlier.disabled = start+visible.length >= result.length;
      later.disabled = !page;
      output.append(later,earlier);
    }
    const table = terminalTable(["Observation",receipt ? "Checked" : "Published"],visible.map(observation));
    table.querySelector("table").style.tableLayout = "fixed";
    output.append(table);
  }

  function clearFile() {
    version++;
    file.value = "";
    measure.replaceChildren();
    supplied = [];
    file.disabled = !rights.checked;
    draw();
  }
  rights.onchange = clearFile;
  file.onchange = async () => {
    const selected = file.files[0];
    clearFile();
    const token = version;
    if (!selected || !rights.checked) return;
    try {
      if (selected.size > 2000000) throw Error("Choose a file up to 2 MB.");
      const text = await selected.text();
      if (token !== version) return;
      const economies = new Set(Array.from($("economy-country-a").options,o=>o.value).filter(Boolean));
      supplied = macroReplay.parse(text,economies);
      draw();
    } catch (error) {
      if (token !== version) return;
      status.textContent = error instanceof SyntaxError ? "Invalid release JSON." : error.message;
    }
  };
  function resetMode() {
    const receipt = mode.value === "receipt", privateFile = mode.value === "private";
    through.max = through.value = receipt ? new Date().toISOString().slice(0,10) : report.as_of;
    for (const field of [published,known]) field.max = field.value = report.as_of;
    published.parentElement.hidden = receipt;
    known.parentElement.hidden = local.hidden = !privateFile;
    note.textContent = (receipt ?
      "Latest displayed US series, checked independently of the SEC report. The check must precede the end of the selected UTC day. Effective funds and Treasury yields are reference rates." :
      privateFile ? "User-supplied dates and attribution are unverified. Apply period end, publication and local knowledge separately. A database update alone cannot date a release." :
      "Selected publisher history through "+report.as_of+". Cutoffs include the selected day. BEA and policy archives end before the report day. Earlier local knowledge is unknown. Policy decisions use meeting dates. FX is a reference fixing.")+
      " Age runs from period end. Stale after 7 days for daily series, 75 monthly, 150 quarterly, 730 annual and 90 for decisions.";
    rights.checked = false;
    clearFile();
  }
  mode.onchange = resetMode;
  measure.onchange = () => draw();
  through.oninput = published.oninput = known.oninput = () => draw();
  document.addEventListener("yelsky-series-evidence",()=>{
    if (panel.open && mode.value === "receipt") draw();
  });
  panel.ontoggle = async () => {
    if (!panel.open) return;
    if (book) { draw(); return; }
    status.textContent = "Checking publisher history…";
    try {
      book = await macroReplay.archive(report);
      if (mode.value === "archive") draw();
    } catch { status.textContent = "Publisher history unavailable."; }
  };
  resetMode();
}

function renderMacroDashboard() {
  if ($("official-series") && !$("macro-replay")) mountMacroReplay($("official-series"));
  const host = $("macro-panel"),
    macro = report.macro || { status: "unconfigured" };
  host.replaceChildren();
  const heading = interfaceNode("div", undefined, "macro-heading"),
    copy = interfaceNode("div");
  copy.append(
    interfaceNode("div", "ECONOMIC CONDITIONS", "eyebrow"),
    interfaceNode("h2", "The macro picture."),
    interfaceNode(
      "p",
      "Federal Reserve data · " +
        macro.status +
        (macro.retrieved_at_utc
          ? " · retrieved " +
            new Date(macro.retrieved_at_utc).toLocaleString("en-US", {
              timeZone: "America/New_York",
              timeZoneName: "short",
            })
          : ""),
      "val-note",
    ),
  );
  heading.append(copy);
  const controls = interfaceNode("div", undefined, "macro-controls");
  const groups = document.createElement("select");
  groups.setAttribute("aria-label", "Macro indicator group");
  for (const [value, label] of [
    ["all", "All indicators"],
    ["rates", "Rates & yield curve"],
    ["economy", "Inflation & growth"],
    ["credit", "Credit conditions"],
  ])
    groups.append(new Option(label, value));
  groups.value = macroGroup;
  groups.onchange = () => {
    macroGroup = groups.value;
    renderMacroDashboard();
  };
  controls.append(groups);
  const range = interfaceNode("div", undefined, "segmented");
  range.setAttribute("aria-label", "Macro chart period");
  for (const [value, label] of [
    ["3m", "3M"],
    ["1y", "1Y"],
    ["3y", "3Y"],
    ["5y", "5Y"],
  ]) {
    const button = action(label, () => {
      macroWindow = value;
      renderMacroDashboard();
    });
    button.setAttribute("aria-pressed", String(value === macroWindow));
    range.append(button);
  }
  controls.append(range);
  heading.append(controls);
  host.append(heading);
  const list = (macro.series || []).filter(
      (series) =>
        macroGroup === "all" || macroGroupFor(series.id) === macroGroup,
    ),
    grid = interfaceNode("div", undefined, "macro-chart-grid");
  host.append(grid);
  if (!list.length)
    grid.append(
      interfaceNode(
        "p",
        "Economic observations are unavailable for this view.",
        "chart-empty",
      ),
    );
  for (const series of list) {
    const mode =
        series.id === "CPIAUCSL" && cpiMode === "yoy" ? "yoy" : "index",
      points = normalizedMacroPoints(
        series,
        mode,
        macroWindow,
        macro.retrieved_at_utc || report.as_of,
      ),
      valid = points.filter((p) => Number.isFinite(p.value)),
      latest = valid.at(-1),
      suffix = macroUnitSuffix(series, mode),
      card = interfaceNode("article", undefined, "macro-chart-card");
    card.dataset.series = series.id;
    const top = interfaceNode("div", undefined, "macro-card-head"),
      label = interfaceNode("div");
    label.append(
      interfaceNode("span", series.id, "macro-series-code"),
      interfaceNode("h3", series.label),
    );
    const source = interfaceNode("a", "FRED ↗");
    source.href =
      "https://fred.stlouisfed.org/series/" + encodeURIComponent(series.id);
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    source.setAttribute("aria-label", "Open " + series.label + " on FRED");
    top.append(label, source);
    card.append(top);
    const stats = interfaceNode("div", undefined, "macro-card-stats");
    stats.append(
      interfaceNode(
        "strong",
        latest ? macroNumber(latest.value) + suffix : "—",
      ),
      interfaceNode(
        "span",
        latest ? chartDate(latest.date) + " · " + series.status : series.status,
      ),
    );
    card.append(stats);
    card.append(
      interfaceNode(
        "p",
        mode === "yoy"
          ? "Percent change from the same month one year earlier"
          : series.units,
        "macro-units",
      ),
    );
    if (series.id === "CPIAUCSL") {
      const toggle = interfaceNode("div", undefined, "segmented cpi-toggle");
      for (const [value, label] of [
        ["index", "Index level"],
        ["yoy", "Inflation YoY"],
      ]) {
        const button = action(label, () => {
          cpiMode = value;
          renderMacroDashboard();
        });
        button.setAttribute("aria-pressed", String(cpiMode === value));
        button.disabled =
          value === "yoy" && !series.year_over_year_observations?.length;
        toggle.append(button);
      }
      card.append(toggle);
    }
    const chart = interfaceNode("div", undefined, "macro-chart");
    card.append(chart);
    drawMacroChart(chart, series, points, mode);
    grid.append(card);
  }
  host.append(
    interfaceNode(
      "p",
      "Adaptive Y-axis scales · Hover or use the observation slider to inspect values · Daily, monthly and quarterly release frequencies are preserved. Missing values are not estimated. Revised data requires historical vintages for backtesting.",
      "val-note",
    ),
  );
}
function newsTopicFor(item) {
  const text = item.title + " " + (item.summary || "");
  if (
    /\b(earnings|guidance|EPS|quarterly results|revenue forecast|profit forecast)\b/i.test(
      text,
    )
  )
    return "earnings";
  if (
    /\b(Fed|Federal Reserve|CPI|GDP|inflation|unemployment|Treasury|central bank|interest rates?|economy|economic)\b/i.test(
      text,
    )
  )
    return "macro";
  if (
    /\b(merger|acquisition|acquire[sd]?|takeover|buyout|IPO|buyback|share offering|stock split)\b/i.test(
      text,
    )
  )
    return "deals";
  if (
    /\b(antitrust|lawsuit|litigation|regulator|regulatory|SEC investigation|FDA|court ruling)\b/i.test(
      text,
    )
  )
    return "regulatory";
  return "markets";
}
function prioritizeNews(items, watchedTickers, now = Date.now()) {
  const weights = {
    earnings: 32,
    macro: 28,
    deals: 26,
    regulatory: 24,
    markets: 8,
  };
  return items
    .filter((item) => Number.isFinite(Date.parse(item.published_at_utc)))
    .map((item) => {
      const topic = newsTopicFor(item),
        watch = (item.tickers || []).some((t) => watchedTickers.has(t)),
        age = Math.max(0, (now - Date.parse(item.published_at_utc)) / 3600000),
        recency = Math.max(0, 24 - age);
      return {
        item,
        topic,
        watch,
        score: (watch ? 100 : 0) + weights[topic] + recency,
      };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        Date.parse(b.item.published_at_utc) -
          Date.parse(a.item.published_at_utc) ||
        a.item.url.localeCompare(b.item.url),
    );
}
function publicNewsImage(value) {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.hostname === "localhost" ||
      /\.(local|localhost)$/.test(url.hostname) ||
      /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2[0-9]|3[01])\.|0\.|\[)/.test(
        url.hostname,
      ) ||
      [...url.searchParams.keys()].some((k) =>
        ["apikey", "api_key", "token", "auth", "authorization"].includes(
          k.toLowerCase(),
        ),
      )
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}
function formatNewsDate(value) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
}
function newsInstant(value) {
  if (typeof value !== "string" ||
      !/^20\d\d-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(value))
    return null;
  const ms=Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().startsWith(value.slice(0,10)) ? ms : null;
}
function displayedArticle(article, now) {
  if (typeof article?.text!=="string" || !article.text.trim() || article.text.length>60000 ||
      typeof article.credit!=="string" || !article.credit.trim() || article.credit.length>300 ||
      !(newsInstant(article.display_until_utc)>now)) return null;
  return {text:article.text,credit:article.credit,display_until_utc:article.display_until_utc};
}
// Both renderers use the producer's 3-hour snapshot and 14-day article windows.
// Do not admit later receipts, even if a later file is supplied with an older report.
function newsSnapshot(feed, cutoff, now, validLink=publicNewsImage) {
  const statuses=new Set(["unconfigured","access_denied","rate_limited","unavailable","stale","empty","available"]);
  const result={status:feed==null?"unconfigured":"unavailable",items:[],providers:[],rejected:0};
  if (!feed || typeof feed!=="object" || !statuses.has(feed.status)) return result;
  if (Array.isArray(feed.providers)) {
    for (const entry of feed.providers.slice(0,20)) {
      if (typeof entry?.provider==="string" && entry.provider.trim() && entry.provider.length<=120 &&
          statuses.has(entry.status))
        result.providers.push({provider:entry.provider,status:entry.status});
    }
  }
  if (feed.status!=="available") return {...result,status:feed.status};
  if (!Number.isFinite(now) || !Array.isArray(feed.items) || feed.items.length>100 ||
      typeof cutoff!=="string" || !/^20\d\d-\d\d-\d\d$/.test(cutoff) ||
      !Number.isFinite(Date.parse(cutoff)) || new Date(cutoff).toISOString().slice(0,10)!==cutoff) return result;
  const received=newsInstant(feed.retrieved_at_utc);
  if (received===null || received>now+300000) return result;
  if (feed.retrieved_at_utc.slice(0,10)>cutoff) return {...result,status:"after_cutoff"};
  result.retrieved_at_utc=feed.retrieved_at_utc;
  if (now-received>3*3600000) return {...result,status:"stale"};
  const seen=new Set();
  for (const record of feed.items) {
    const time=newsInstant(record?.published_at_utc);
    if (time===null || time>Math.min(now,received) || received-time>14*86400000 ||
        typeof record.title!=="string" || !record.title.trim() || record.title.length>500 ||
        typeof record.publisher!=="string" || !record.publisher.trim() || record.publisher.length>120 ||
        typeof record.url!=="string" || !validLink(record.url) || seen.has(record.url)) {
      result.rejected++;
      continue;
    }
    const tickers=Array.isArray(record.tickers) ? record.tickers.filter(t=>
      typeof t==="string" && /^[A-Z0-9][A-Z0-9.\-]{0,15}$/.test(t)).slice(0,20) : [];
    result.items.push({
      title:record.title.trim(),publisher:record.publisher.trim(),published_at_utc:record.published_at_utc,
      provider:typeof record.provider==="string" && record.provider.length<=120 ? record.provider.trim() || null : null,
      url:record.url,tickers,summary:typeof record.summary==="string"?record.summary:null,
      image_url:typeof record.image_url==="string"?record.image_url:null,
      authorized_article:displayedArticle(record.authorized_article,now),
    });
    seen.add(record.url);
  }
  result.status=result.items.length?"available":"empty";
  return result;
}

function newsSummary(item) {
  const summary = item.summary?.trim();
  return summary && summary.toLowerCase() !== item.title.trim().toLowerCase() ? summary : null;
}

function newsReaderControl(item) {
  const sourceUrl = safeArticleLink(item);
  const button = action("Read briefing", () => {
    const dialog = interfaceNode("dialog", undefined, "news-reader");
    const title = interfaceNode("h2", item.title);
    title.id = "news-reader-heading";
    dialog.setAttribute("aria-labelledby", title.id);
    const closeReader = action("Close briefing", () => dialog.close());
    closeReader.autofocus = true;
    dialog.append(closeReader, title, interfaceNode("p",
      (item.publisher || "Publisher not supplied") + " · " + formatNewsDate(item.published_at_utc), "val-note"));
    const article = displayedArticle(item.authorized_article, Date.now());
    let expiry;
    if (article) {
      const credit=interfaceNode("p",article.credit,"val-note");
      const copy=interfaceNode("div",article.text,"news-reader-copy");
      dialog.append(credit,copy);
      const expire = () => {
        const remaining=newsInstant(article.display_until_utc)-Date.now();
        if (remaining>0) {
          expiry=setTimeout(expire,Math.min(remaining,2147483647));
          return;
        }
        copy.remove();
        credit.textContent="The article display period ended. Use the publisher link.";
      };
      expire();
    } else {
      const summary = newsSummary(item);
      dialog.append(interfaceNode("p", summary ? "Provider summary" : "Summary unavailable", "val-note"));
      if (summary) dialog.append(interfaceNode("p", summary));
      if (item.tickers?.length) dialog.append(interfaceNode("p", "Tagged tickers: " + item.tickers.join(", "), "val-note"));
    }
    const source = interfaceNode("a", "Open publisher article ↗");
    source.href = sourceUrl;
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    dialog.append(source);
    dialog.addEventListener("close", () => {
      clearTimeout(expiry);
      dialog.remove();
      button.focus();
    }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
  });
  button.setAttribute("aria-label", "Read briefing: " + item.title);
  return button;
}

function newsStoryCard(story, index) {
  const { item, topic, watch } = story,
    card = interfaceNode(
      "article",
      undefined,
      "news-story" + (index === 0 ? " lead-story" : ""),
    ),
    link = interfaceNode("a", undefined, "news-story-link");
  link.href = safeArticleLink(item);
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  const media = interfaceNode("div", undefined, "story-media topic-" + topic),
    placeholder = interfaceNode("div", undefined, "story-placeholder");
  const icon = macroSvg("svg", {
    viewBox: "0 0 48 48",
    class: "story-symbol",
    "aria-hidden": "true",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": 1.5,
  });
  icon.append(
    macroSvg("path", {
      d: {
        macro: "M4 36 17 25 25 31 43 10M32 10h11v11",
        earnings: "M8 39V23h8v16M20 39V10h8v29M32 39V18h8v21",
        deals: "M5 24 18 11 31 24 18 37Z M17 24 30 11 43 24 30 37Z",
        regulatory: "M24 7v33M13 41h22M9 15h30M11 15 5 28h12ZM37 15l-6 13h12Z",
        markets: "M3 28l10-6 8 10 9-15 7 6 8-9",
      }[topic],
    }),
  );
  placeholder.append(icon, interfaceNode("span", NEWS_TOPICS[topic]));
  media.append(placeholder);
  const url = publicNewsImage(item.image_url);
  if (url) {
    const img = document.createElement("img");
    img.src = url;
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.width = 640;
    img.height = 360;
    img.onload = () => {
      placeholder.hidden = true;
    };
    img.onerror = () => {
      img.remove();
      placeholder.hidden = false;
    };
    media.append(img);
  }
  const copy = interfaceNode("div", undefined, "story-copy");
  copy.append(
    interfaceNode(
      "span",
      (index === 0 ? "LEAD STORY / " : "") + NEWS_TOPICS[topic],
      "story-topic",
    ),
    interfaceNode("h3", item.title),
  );
  const summary = newsSummary(item);
  if (summary) copy.append(interfaceNode("p", summary, "story-summary"));
  link.append(media, copy);
  card.append(link);
  const metadata = interfaceNode("div", undefined, "story-meta");
  metadata.append(
    interfaceNode("strong", item.publisher || "Publisher not supplied"),
    interfaceNode("time", formatNewsDate(item.published_at_utc)),
  );
  metadata.lastChild.dateTime = item.published_at_utc;
  if (index === 0) copy.append(metadata);
  else card.append(metadata);
  const tags = interfaceNode("div", undefined, "story-tags");
  if (watch) tags.append(interfaceNode("span", "★ Watchlist", "watchlist-tag"));
  for (const ticker of (item.tickers || []).slice(0, 4)) {
    const button = action(ticker, () => {
      $("news-query").value = ticker;
      renderNews();
    });
    tags.append(button);
  }
  if (item.tickers?.length > 4)
    tags.append(interfaceNode("span", "+" + (item.tickers.length - 4)));
  card.append(tags);
  const footer = interfaceNode("div", undefined, "story-reader-action");
  footer.append(newsReaderControl(item), interfaceNode("small", item.provider || "News provider", "val-note"));
  card.append(footer);
  return card;
}
function renderNewsroom() {
  if (report.sec_issuers) mountFilingMonitor();
  const now = Date.now(),
    news = newsSnapshot(report.news, report.as_of, now),
    q = $("news-query").value.trim().toLowerCase(),
    scope = $("news-scope").value,
    order = $("news-order").value,
    window = $("news-window").value,
    watchedTickers = new Set(
      report.rows.filter(isWatched).map((r) => r.ticker),
    );
  const base = (news.items || []).filter(
    (item) =>
      safeArticleLink(item) &&
      Number.isFinite(Date.parse(item.published_at_utc)) &&
      (!q ||
        (
          item.title +
          " " +
          item.publisher +
          " " +
          (item.summary || "") +
          " " +
          (item.tickers || []).join(" ")
        )
          .toLowerCase()
          .includes(q)) &&
      (scope !== "watchlist" ||
        (item.tickers || []).some((t) => watchedTickers.has(t))) &&
      (window === "all" ||
        now - Date.parse(item.published_at_utc) <= Number(window) * 3600000),
  );
  const signature = JSON.stringify([q, scope, order, window, newsTopic]);
  if (signature !== newsSignature) {
    newsVisible = 9;
    newsSignature = signature;
  }
  const chips = $("news-topics");
  chips.replaceChildren();
  for (const [topic, label] of Object.entries(NEWS_TOPICS)) {
    const count =
        topic === "all"
          ? base.length
          : base.filter((item) => newsTopicFor(item) === topic).length,
      button = action(label + " " + count, () => {
        newsTopic = topic;
        renderNews();
      });
    button.setAttribute("aria-pressed", String(topic === newsTopic));
    chips.append(button);
  }
  const ranked = prioritizeNews(base, watchedTickers, now).filter(
    (story) => newsTopic === "all" || story.topic === newsTopic,
  );
  if (order === "latest")
    ranked.sort(
      (a, b) =>
        Date.parse(b.item.published_at_utc) -
          Date.parse(a.item.published_at_utc) ||
        a.item.url.localeCompare(b.item.url),
    );
  const messages = {
    unconfigured: "No licensed headline feed is attached to this snapshot.",
    after_cutoff: "News retrieved after the report date is withheld.",
    access_denied: "News provider access was denied.",
    rate_limited: "News provider rate limit reached.",
    unavailable: "News unavailable during this build.",
    stale: "Stale news snapshot withheld.",
    empty: "No usable recent headlines returned.",
  };
  $("news-status").textContent =
    (messages[news.status] ||
      ranked.length +
        " stories · " +
        new Set(base.map((i) => i.publisher)).size +
        " publishers") +
    (news.rejected ? " · " + news.rejected + " excluded records" : "") +
    " · Hourly snapshot" +
    (news.retrieved_at_utc
      ? " · retrieved " + formatNewsDate(news.retrieved_at_utc)
      : "");
  const host = $("news-items");
  host.replaceChildren();
  const board = interfaceNode(
    "div",
    undefined,
    "news-board" + (ranked.length === 1 ? " single-story" : ""),
  );
  host.append(board);
  for (const [index, story] of ranked.slice(0, newsVisible).entries())
    board.append(newsStoryCard(story, index));
  if (!ranked.length)
    board.append(
      interfaceNode(
        "p",
        news.status==="available" ? "No headlines match these filters. Try another topic or timeframe." :
          "SEC filing events are listed separately below.",
        "news-empty",
      ),
    );
  const footer = interfaceNode("div", undefined, "news-pagination");
  footer.append(
    interfaceNode(
      "span",
      "Showing " +
        Math.min(newsVisible, ranked.length) +
        " of " +
        ranked.length +
        " stories",
    ),
  );
  if (ranked.length > newsVisible)
    footer.append(
      action("Load more stories", () => {
        newsVisible += 9;
        renderNews();
      }),
    );
  host.append(footer);
  const method = interfaceNode("details", undefined, "news-method");
  method.append(
    interfaceNode("summary", "Sources & priority method"),
    interfaceNode(
      "p",
      "Priority uses watchlist matches, headline event categories and publication recency. Categories are keyword-based research aids, not verified materiality, sentiment or investment recommendations. Choose Latest first for chronological order. Images and short summaries appear only when returned by a provider; missing or failed images use a topic placeholder.",
      "val-note",
    ),
    interfaceNode(
      "p",
      (news.providers || [])
        .map((p) => p.provider + ": " + p.status)
        .join(" · "),
      "val-note",
    ),
  );
  host.append(method);
}

// A filing is an observation, not a transaction or a determination of status.
function filingTimeline(rows,cutoff) {
  const valid=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  if (!valid(cutoff)) throw Error("Invalid SEC cutoff.");
  const forms=new Map([["8-K","Current report"],["8-K/A","Amended current report"],
    ["425","Combination communication"],["S-4","Registration"],["S-4/A","Amended registration"],
    ["DEFM14A","Definitive merger proxy"]]);
  const events=new Map(), conflicts=new Set();
  let rejected=0;
  for (const row of rows) {
    const cik=row.cik;
    if (!Array.isArray(row.event_evidence)) continue;
    for(const item of row.event_evidence) {
      const day=item?.filing_date;
      if(valid(day) && day>=cutoff) continue;
      if(!valid(day) || typeof cik!=="string" || !/^\d{1,10}$/.test(cik) || !Number(cik) ||
        !forms.has(item.form) || typeof item.accession!=="string" || !/^\d{10}-\d\d-\d{6}$/.test(item.accession)) {
        rejected++;
        continue;
      }
      const accession=item.accession, key=Number(cik)+"/"+accession;
      if (conflicts.has(key)) continue;
      const existing=events.get(key);
      if(existing && (existing.day!==day || existing.form!==item.form)) {
        events.delete(key);
        conflicts.add(key);
        continue;
      }
      if(!existing) events.set(key,{day,cik,form:item.form,description:forms.get(item.form),accession,
        url:"https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+accession.replaceAll("-","")+"/"+accession+"-index.htm",
        symbols:new Set(),keys:new Set()});
      events.get(key).symbols.add(row.ticker);
      events.get(key).keys.add(row);
    }
  }
  const ordered=[...events.values()].sort((a,b)=>b.day.localeCompare(a.day) ||
    a.cik.localeCompare(b.cik) || a.accession.localeCompare(b.accession));
  return {ordered,conflicts:conflicts.size,rejected};
}

// Observe public publication metadata only. Never replace rows in a running analysis.
function compareFilingPublication(current, candidate, now) {
  function day(s) {
    return typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
      new Date(s).toISOString().slice(0,10)===s;
  }
  const hash=s=>typeof s==="string" && /^[0-9a-f]{64}$/.test(s);
  if (!day(current.as_of) || !hash(current.snapshot_id) ||
      candidate?.release_policy!=="sec_issuers_v1" || !hash(candidate.snapshot_id) ||
      !day(candidate.as_of) || candidate.as_of>now.toISOString().slice(0,10) ||
      !Number.isSafeInteger(candidate.sec_issuers) || candidate.sec_issuers<3000 ||
      !["filings","financial_facts"].every(k=>day(candidate.latest?.[k]) && candidate.latest[k]<candidate.as_of))
    throw Error("Invalid publication");
  const dayKey=candidate.as_of;
  if (current.snapshot_id===candidate.snapshot_id) {
    if (dayKey!==current.as_of) throw Error("Inconsistent publication");
    return "Same SEC snapshot · filings before "+dayKey+".";
  }
  if (dayKey<current.as_of) return "Older publication returned · keep this snapshot.";
  const difference=dayKey===current.as_of?"Different snapshot at the same cutoff":"Later cutoff available";
  return difference+" · filings before "+dayKey+" · latest filing "+candidate.latest.filings+
    ". Save your work before reloading to compare.";
}

// Reuse the workstation's single publication check. Hold the loaded snapshot
// while the analyst is comparing filings. No issuer or watchlist is sent.
let filingWatch=null;
function mountPublicationWatch(panel) {
  const label=tn("label"), opt=tn("input"), note=tn("p",undefined,"val-note");
  opt.type="checkbox";
  label.append(opt," Hold current snapshot and show SEC updates");
  note.setAttribute("role","status");
  panel.append(label,note);
  const news=$("view-news");
  function update() {
    if (!panel.open || news.hidden) opt.checked=false;
    if (!opt.checked) {
      filingWatch=null;
      note.textContent="Automatic refresh enabled. Select Hold to compare filings without a reload.";
      return;
    }
    note.textContent="Holding this snapshot · checking the public manifest each minute while visible. Leaving resumes automatic refresh.";
    filingWatch=latest=>{
      try {
        note.textContent="Holding this snapshot · "+compareFilingPublication(report,latest,new Date())+
          " Checked "+new Date().toISOString().slice(11,19)+" UTC.";
      } catch {
        note.textContent="Holding this snapshot · publication unavailable or invalid. Next check in one minute while visible.";
      }
    };
  }
  opt.onchange=update;
  panel.addEventListener("toggle",update);
  window.addEventListener("pagehide",()=>{opt.checked=false;update();});
  new MutationObserver(update).observe(news,{attributes:true,attributeFilter:["hidden"]});
  update();
}

function mountFilingMonitor() {
  if ($("filing-monitor")) return;
  const panel=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  panel.id="filing-monitor";
  const query=tn("input"), form=tn("select"), since=tn("input"), through=tn("input"), watched=tn("input");
  const output=tn("div"), status=tn("p");
  status.setAttribute("role","status");
  watched.type="checkbox";
  query.type="search";
  query.placeholder="Exact ticker or CIK";
  const cutoff=report.as_of;
  since.type=through.type="date";
  const lastDay=new Date(Date.parse(cutoff)-86400000).toISOString().slice(0,10);
  since.max=through.max=through.value=lastDay;
  for(const [label,value] of [["All filings",""],["Current reports","current"],["Combination filings","deal"],
    ...["8-K","8-K/A","425","S-4","S-4/A","DEFM14A"].map(x=>[x,x])])
    form.add(new Option(label,value));
  let offset=0, cache, cachedDay;
  const previous=tb("Previous",()=>{offset-=20;draw();}), next=tb("Next",()=>{offset+=20;draw();});
  function draw(reset=false) {
    if (reset) offset=0;
    output.replaceChildren();
    previous.disabled=next.disabled=true;
    if(!panel.open) return;
    if (!through.value || !through.validity.valid || !since.validity.valid || since.value && since.value>=through.value) {
      status.textContent="Use a through date before "+cutoff+" and an earlier alert date.";
      return;
    }
    if (cachedDay!==through.value) {
      const exclusive=new Date(Date.parse(through.value)+86400000).toISOString().slice(0,10);
      cache=filingTimeline(report.rows,exclusive);
      cachedDay=through.value;
    }
    const q=query.value.trim().toUpperCase(), type=form.value;
    const rows=cache.ordered.filter(e=>{
      if (e.day>through.value || e.day<=since.value) return false;
      if (type==="current" && !e.form.startsWith("8-K") || type==="deal" && e.form.startsWith("8-K")) return false;
      if (type && !["current","deal"].includes(type) && e.form!==type) return false;
      if (q && !e.symbols.has(q) && !(/^\d{1,10}$/.test(q) && Number(q)===Number(e.cik))) return false;
      return !watched.checked || [...e.keys].some(row=>isWatched(row));
    });
    if(offset>=rows.length) offset=0;
    const page=rows.slice(offset,offset+20);
    previous.disabled=!offset;
    next.disabled=offset+20>=rows.length;
    const reports=rows.filter(e=>e.form.startsWith("8-K")).length;
    const issuers=new Set(rows.map(e=>e.cik)).size;
    const count=(n,word)=>n+" "+word+(n===1?"":"s");
    status.textContent=count(rows.length,"filing")+" · "+count(reports,"current report")+(since.value?" after "+since.value:"")+
      " · "+count(issuers,"issuer")+(rows.length?" · showing "+(offset+1)+"–"+(offset+page.length):"")+
      (cache.rejected||cache.conflicts?" · Snapshot exclusions: "+cache.rejected+" invalid, "+cache.conflicts+" conflicting":"");
    if(!rows.length) return;
    output.append(terminalTable(["Filed","Form","Current tickers","Issuer CIK","Disclosure","SEC filing index"],
      page.map(e=>{
        const source=tn("a",e.accession+" ↗");
        source.href=e.url;
        source.target="_blank";
        source.rel="noopener noreferrer";
        const issuer=tb(e.cik,()=>{query.value=e.cik;draw(true);});
        return [e.day,e.form,[...e.symbols].sort().join(", "),issuer,e.description,source];
      })));
  }
  for(const [label,field] of [["Issuer ",query],["Form ",form],["Alert after ",since],["Through ",through],["Watched ",watched]]) {
    const group=tn("label",label);
    field.setAttribute("aria-label",label.trim());
    group.append(field);
    controls.append(group);
    field.oninput=()=>draw(true);
  }
  controls.append(previous,next,tb("Reset filters",()=>{
    query.value=form.value=since.value="";
    watched.checked=false;
    through.value=lastDay;
    draw(true);
  }));
  panel.append(tn("summary","SEC filing monitor · Current reports and combination filings"),
    tn("p","Snapshot through "+lastDay+" · Search retained filings only. Alert after excludes the selected date. Watchlist checks run on this page. Tickers are current associations. Filings do not establish deal status.","val-note"),
    controls,status,output);
  mountPublicationWatch(panel);
  panel.ontoggle=()=>draw(true);
  new MutationObserver(()=>{if(!$("view-news").hidden) draw(true);})
    .observe($("view-news"),{attributes:true,attributeFilter:["hidden"]});
  $("view-news").querySelector(".page-heading").after(panel);
  mountPublicationReview(panel,lastDay);
}

// Dated local metadata. No article text, patient reports, contact data or network lookups.
function publicationReview(packet,through) {
  const text=v=>typeof v==="string" && v.trim()===v && v.length>0 && v.length<=180;
  const day=v=>text(v) && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0,10)===v;
  const count=v=>Number.isSafeInteger(v) && v>=0 && v<=1e12;
  const list=v=>Array.isArray(v) && v.length>0 && v.length<=12 && v.every(text) && new Set(v).size===v.length;
  const check=(ok,msg)=>{if(!ok) throw Error(msg);};
  check(day(through) && packet?.permitted===true && packet.publicOnly===true && text(packet.publisher) &&
    Array.isArray(packet.rows) && packet.rows.length && packet.rows.length<=3000,
    "Use 1–3,000 permitted public metadata rows and identify the publisher.");
  const {mode}=packet;
  const byId=new Map(), latest=[], previous=new Map();
  for(const r of packet.rows) {
    check(day(r?.known),"Supply a valid receipt date.");
    if(r.known>through) continue;
    check(text(r.id) && day(r.issued) && r.issued<=r.known && count(r.version) && r.version>0 &&
      text(r.source),"Missing record ID, source, publication date or version.");
    if(!byId.has(r.id)) byId.set(r.id,[]);
    byId.get(r.id).push(r);
  }
  for(const rows of byId.values()) {
    rows.sort((a,b)=>a.version-b.version);
    rows.forEach((r,i)=>{
      check(r.version===i+1 && (!i || rows[i-1].issued<=r.issued && rows[i-1].known<=r.known),
        "Duplicate or incomplete version history. Supply sequential full replacements.");
      if(i) previous.set(r,rows[i-1]);
    });
    latest.push(rows.at(-1));
  }
  latest.sort((a,b)=>b.issued.localeCompare(a.issued) || a.id.localeCompare(b.id));
  const unique=new Set();
  const distinct=keys=>{
    const key=JSON.stringify(keys);
    check(!unique.has(key),"Duplicate series. Use a single version history.");
    unique.add(key);
  };
  const table=(head,rows,note)=>({head,rows,note:mode+" · "+packet.publisher+" · "+note});
  const cite=r=>r.id+" v"+r.version+" · "+r.issued+" / "+r.known+" · "+r.source;
  const receipt="Record · issued / known · source";
  function changes(r,keys) {
    const old=previous.get(r);
    return old?keys.filter(k=>old[k]!==r[k]).join(", ")||"No tracked change":"Initial";
  }
  if(mode==="Releases") {
    const groups=new Map();
    for(const r of latest) {
      check(text(r.issuer) && text(r.topic) && text(r.original) && text(r.distributor) &&
        ["Issuer","Syndicated"].includes(r.kind),"Check release origin and distribution type.");
      const key=JSON.stringify([r.issuer,r.original]);
      const g=groups.get(key)??{copies:[],primary:null};
      if(r.kind==="Issuer") {
        check(!g.primary,"Multiple originals for a single release.");
        g.primary=r;
      } else g.copies.push(r);
      groups.set(key,g);
    }
    return table(["Issuer","Original ID","Topic","Origin status","Original evidence","Copies","Distribution evidence"],
      [...groups.values()].map(g=>{
        const r=g.primary??g.copies[0];
        return [r.issuer,r.original,r.topic,g.primary?"Issuer release":"Syndication only",g.primary?cite(r):null,
          g.copies.length,g.copies.slice(0,3).map(x=>x.distributor+" · "+cite(x)).join(" / ")||null];
      }),"Grouped by issuer and explicit origin ID. Up to three distribution references. No article text.");
  }
  if(mode==="Web attention" || mode==="News trends") {
    const index=new Map();
    const key=(r,date)=>JSON.stringify([r.topic,r.population,r.region,r.language,date]);
    for(const r of latest) {
      check(text(r.topic) && text(r.population) && text(r.region) && text(r.language) &&
        day(r.date) && r.date<=r.issued && count(r.total) && (r.hits===null || count(r.hits) && r.hits<=r.total),
        "Check daily count, monitored population and coverage.");
      const id=key(r,r.date);
      check(!index.has(id),"Duplicate daily population.");
      index.set(id,r);
    }
    latest.sort((a,b)=>b.date.localeCompare(a.date));
    const share=r=>r && r.total && r.hits!==null?100*r.hits/r.total:null;
    return table(["Date","Region","Language","Topic","Population",receipt,"Matched","Total","Share %","7d Δ pp","Prior source"],
      latest.map(r=>{
        const old=index.get(key(r,new Date(Date.parse(r.date)-7*86400000).toISOString().slice(0,10)));
        const now=share(r), before=share(old);
        return [r.date,r.region,r.language,r.topic,r.population,cite(r),r.hits,r.total,now,
          before!==null && now!==null?now-before:null,old?cite(old):null];
      }),"Matched pages or deduplicated stories within the supplied daily corpus. No audience or sentiment inference.");
  }
  if(mode==="Notices") {
    const labels={Environment:"Rule",Workplace:"Standard",Recall:"Product",Permit:"Project",Litigation:"Docket"};
    return table(["Category","Organization","Authority","Region",receipt,"Event","Subject","Status","Changed","Prior evidence"],
      latest.map(r=>{
        check(text(r.kind) && Object.hasOwn(labels,r.kind) && [r.authority,r.region,r.organization,r.reference,r.status].every(text) &&
          day(r.date) && r.date<=r.issued,"Check regulatory record type, event date and organization.");
        const old=previous.get(r);
        check(!old || old.kind===r.kind && old.authority===r.authority,"Keep authority and category stable across revisions.");
        return [r.kind,r.organization,r.authority,r.region,cite(r),r.date,labels[r.kind]+" · "+r.reference,r.status,
          changes(r,["status","reference","date","organization"]),old?cite(old):null];
      }),"Published status only. A notice may be contested, amended or withdrawn. No legal finding inferred.");
  }
  if(mode==="Citations") {
    return table(["Opinion","Court","Decided","Cites","Pinpoint","Context","Treatment",receipt],latest.map(r=>{
      check([r.opinion,r.court,r.cites,r.pinpoint,r.context].every(text) && r.opinion!==r.cites &&
        day(r.decided) && r.decided<=r.issued && (r.treatment===null || text(r.treatment)),"Check opinion and pinpoint citation.");
      distinct([r.opinion,r.cites,r.pinpoint]);
      return [r.opinion,r.court,r.decided,r.cites,r.pinpoint,r.context,r.treatment??"Unresolved",cite(r)];
    }),"Directed public citations. No inference about binding authority or precedential effect.");
  }
  if(mode==="Trials" || mode==="Approvals") {
    const trial=mode==="Trials";
    return table(["Organization","Product","Authority",trial?"Phase":"Pathway","Date","Published status","Changed",receipt],
      latest.map(r=>{
        check([r.organization,r.product,r.authority,r.status,trial?r.phase:r.pathway].every(text) &&
          day(r.date) && r.date<=r.issued,"Check registration or action date, status and authority.");
        return [r.organization,r.product,r.authority,trial?r.phase:r.pathway,r.date,r.status,
          changes(r,["date","status",trial?"phase":"pathway"]),cite(r)];
      }),"Study or regulatory metadata only. A study, decision or status is not a clinical recommendation.");
  }
  if(mode==="Signals") {
    return table(["Month","Type","Product group","Event class",receipt,"Submitted","Duplicates","Distinct","Revision","Prior source"],
      latest.map(r=>{
        const keys=["month","kind","product","eventClass"],old=previous.get(r);
        const eligible=x=>text(x.month) && day(x.month+"-01") && x.month<x.issued.slice(0,7) &&
          ["Drug","Device"].includes(x.kind) && text(x.product) && text(x.eventClass) && x.aggregate===true &&
          (x.suppressed===true?x.submitted===null && x.duplicates===null:x.suppressed===false &&
            count(x.submitted) && count(x.duplicates) && x.duplicates<=x.submitted);
        check(eligible(r) && (!old || eligible(old) && keys.every(k=>r[k]===old[k])),
          "Use aligned aggregate cohorts and suppressed or reconciled counts only.");
        distinct(keys.map(k=>r[k]));
        const n=r.suppressed?null:r.submitted-r.duplicates;
        return [r.month,r.kind,r.product,r.eventClass,cite(r),r.submitted,r.duplicates,r.suppressed?"Suppressed":n,
          old && !old.suppressed && n!==null?n-(old.submitted-old.duplicates):null,old?cite(old):null];
      }),"Aggregate reports after declared duplicates. Counts cannot establish incidence, causality or relative safety.");
  }
  if(mode==="Patents") {
    const families=new Map();
    for(const r of latest) {
      check([r.assignee,r.family,r.jurisdiction,r.classEdition].every(text) && ["IPC","CPC"].includes(r.scheme) &&
        day(r.priority) && r.priority<=r.issued &&
        (r.code===null?r.theme===null:text(r.code) && (r.theme===null || text(r.theme))),
        "Check published assignee, priority, family and classification edition.");
      if(!families.has(r.family)) families.set(r.family,new Set());
      families.get(r.family).add(r.jurisdiction);
    }
    return table(["Family","Assignee","Jurisdiction","Priority",receipt,"Scheme","Edition","Class","Theme","Family jurisdictions"],
      latest.map(r=>[r.family,r.assignee,r.jurisdiction,r.priority,cite(r),r.scheme,r.classEdition,r.code??"Unknown",
        r.theme??"Unmapped",families.get(r.family).size]),"Distinct supplied publication jurisdictions per family. No inference of enforceability or present ownership.");
  }
  if(mode==="Research") {
    const edges=new Map();
    for(const r of latest) {
      check(list(r.institutions) && Array.isArray(r.patents) && (!r.patents.length || list(r.patents)),
        "Supply unique public institutional IDs and explicit patent references.");
      const add=(type,a,b)=>{
        const key=JSON.stringify([type,a,b]);
        const g=edges.get(key)??{type,a,b,reports:[]};
        g.reports.push(r);edges.set(key,g);
        check(edges.size<=12000,"Narrow the research collection to 12,000 connections.");
      };
      const orgs=r.institutions.slice().sort();
      for(const org of orgs) add("Affiliation",r.id,org);
      for(let i=0;i<orgs.length;i++) for(const b of orgs.slice(i+1)) add("Shared work",orgs[i],b);
      for(const patent of r.patents) add("Patent reference",r.id,patent);
    }
    return table(["Connection","From","To","Works","Earliest publication","Latest evidence"],[...edges.values()].map(g=>
      [g.type,g.a,g.b,g.reports.length,g.reports.at(-1).issued,cite(g.reports[0])]),
      "Institutional co-occurrence within public works. No commercial partnership inferred.");
  }
  if(mode==="Projects") {
    check(text(packet.taxonomy) && count(packet.minimumProjects) && packet.minimumProjects>=1,
      "Specify taxonomy edition and minimum disclosed project count.");
    const byTheme=new Map();
    for(const r of latest) {
      check(text(r.theme) && text(r.status) && list(r.organizations) && day(r.start) &&
        (r.end===null || day(r.end) && r.end>=r.start) &&
        (r.issuer===null?r.association===null:r.organizations.includes(r.issuer) && text(r.association)),
        "Check technology theme, dates and documented issuer participation.");
      if(!byTheme.has(r.theme)) byTheme.set(r.theme,[]);
      byTheme.get(r.theme).push(r);
    }
    const rows=[];
    for(const [theme,projects] of [...byTheme].sort((a,b)=>b[1].length-a[1].length)) {
      if(projects.length<packet.minimumProjects) continue;
      for(const r of projects) rows.push([theme,projects.length,r.id,r.start,r.end,r.status,cite(r),
        r.organizations.join(" · "),r.issuer,r.association]);
    }
    return table(["Theme","Projects","Project","Start","End","Status",receipt,"Organizations","Issuer","Association evidence"],
      rows,packet.taxonomy+" · Ranked by distinct project counts. Participation does not establish awards, revenue or investment performance.");
  }
  if(mode==="Space studies") {
    return table(["Accession / DOI","Organism","Mission","Theme","Study date",receipt,"Organization","Link basis"],
      latest.map(r=>{
        check([r.organism,r.mission,r.theme].every(text) && day(r.date) && r.date<=r.issued &&
          (r.organization===null?r.association===null:text(r.organization) && text(r.association)),
          "Supply permitted metadata and a citation for each named organization.");
        return [r.id,r.organism,r.mission,r.theme,r.date,cite(r),r.organization,r.association];
      }),"Public study metadata only. Exclude controlled or participant-level content.");
  }
  throw Error("Unknown publication view.");
}

function mountPublicationReview(anchor,lastDay) {
  const panel=tn("details",undefined,"health-section"),bar=tn("div",undefined,"monitor-controls");
  panel.id="publication-review";
  const file=tn("input"), date=tn("input"), query=tn("input"), status=tn("p","","val-note"), output=tn("div");
  file.type="file";file.accept=".json";date.type="date";date.max=date.value=lastDay;query.type="search";
  for(const [title,input] of [["Public metadata JSON",file],["Known through",date],["Find records",query]]) {
    const label=tn("label",title);
    input.setAttribute("aria-label",title);label.append(input);bar.append(label);
  }
  status.setAttribute("role","status");
  let token=0,packet,study,offset=0;
  function render(){
    output.replaceChildren();
    if(!study) return;
    const q=query.value.trim().toLowerCase();
    const rows=study.rows.filter(row=>row.some(x=>String(x??"").toLowerCase().includes(q)));
    status.textContent=study.note+" · "+rows.length+" / "+study.rows.length+" rows through "+date.value;
    const fmt=n=>typeof n==="number"?n.toLocaleString("en-US",{maximumFractionDigits:4}):n;
    if(rows.length) output.append(terminalTable(study.head,rows.slice(offset,offset+15).map(row=>row.map(fmt))));
    if(offset) output.append(tb("Previous records",()=>{offset-=15;render();}));
    if(offset+15<rows.length) output.append(tb("Next records",()=>{offset+=15;render();}));
  }
  function update(){
    status.textContent="";study=null;offset=0;render();
    if(!packet) return;
    try {
      if(!date.value || !date.validity.valid) throw Error("Choose a date through "+lastDay+".");
      study=publicationReview(packet,date.value);render();
    } catch(e) {status.textContent=e.message;}
  }
  function clear(){
    token++;file.value=query.value="";packet=null;update();
  }
  file.onchange=async()=>{
    const item=file.files[0];clear();const id=token;
    if(!item) return;
    try {
      if(item.size>5000000) throw Error();
      const value=JSON.parse(await item.text());
      if(id!==token) return;
      if(!value) throw Error();
      packet=value;update();
    } catch {if(id===token) status.textContent="Use metadata JSON up to 5 MB.";}
  };
  date.oninput=update;
  query.oninput=()=>{offset=0;render();};
  window.addEventListener("pagehide",clear);
  bar.append(tb("Clear records",clear));
  const help=tn("details");
  help.append(tn("summary","Local file fields"));
  for(const rule of [
    "One mode and publisher per file. Set permitted and publicOnly true. Each entry in rows has id, version from 1, issued, known and source. Use YYYY-MM-DD and full replacements.",
    "Releases · issuer, topic, original, kind (Issuer or Syndicated), distributor. Web attention or News trends · date, region, language, topic, population, total, hits.",
    "Notices · kind (Environment, Workplace, Recall, Permit, Litigation), date, organization, authority, region, reference, status. Citations · opinion, court, decided, cites, pinpoint, context, treatment.",
    "Trials or Approvals · organization, product, authority, status, date, phase or pathway. Signals · month, kind (Drug or Device), product group in product, eventClass, aggregate true, suppressed, submitted, duplicates.",
    "Patents · assignee, family, jurisdiction, priority, scheme, classEdition, code, theme. Research · institutions and patents arrays.",
    "Projects · taxonomy and minimumProjects in header. Use theme, status, organizations, start, end, issuer, association. Space studies · organism, mission, theme, date, organization, association."
  ]) help.append(tn("p",rule,"val-note"));
  panel.append(tn("summary","Public records · announcements, regulatory and research metadata"),
    tn("p","Private local view · Public metadata only. Exclude private, controlled and person-level records. Search filters the displayed result.","val-note"),
    bar,help,status,output);
  anchor.after(panel);
}

// Current SEC ticker associations. A CIK can have several share classes.
// The accession prefix identifies the submitter, which can be a filing agent.
function issuerCoverageHeatmap(rows,cutoff) {
  const day=v=>typeof v==="string" && /^\d{4}-\d\d-\d\d$/.test(v) &&
    Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
  if (!day(cutoff) || !Array.isArray(rows)) throw Error("Check SEC rows and filing cutoff.");
  const buckets=["1–89 days","90–179 days","180–364 days","365+ days"];
  const rejected={malformed:0,ineligible:0,conflicts:0};
  const issuers=[],groups=new Map(),sources=new Map(),ambiguous=new Set();
  const validCik=v=>typeof v==="string" && /^\d{1,10}$/.test(v) && Number(v)>0;
  const validAccession=v=>typeof v==="string" && /^\d{10}-\d\d-\d{6}$/.test(v) &&
    /[1-9]/.test(v.slice(0,10)) && /[1-9]/.test(v.slice(-6));
  const url=(cik,a)=>"https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+a.replaceAll("-","")+"/"+a+"-index.htm";
  for(const row of rows) {
    if(!row || !validCik(row.cik) || typeof row.name!=="string" || !row.name.trim() || row.name.length>240 ||
        typeof row.sic!=="string" || !/^\d{4}$/.test(row.sic) || row.sic==="0000") {
      rejected.malformed++;
      continue;
    }
    if(!day(row.period_end) || row.period_end>=cutoff || !row.evidence || Array.isArray(row.evidence)) {
      rejected.ineligible++;
      continue;
    }
    const cik=row.cik.padStart(10,"0");
    const candidates=[];
    for(const proof of Object.values(row.evidence)) {
      if(!proof || !day(proof.filed) || proof.filed>=cutoff || proof.filed<row.period_end ||
          !validAccession(proof.accession) || proof.accession.slice(11,13)!==proof.filed.slice(2,4) ||
          (proof.form!==undefined && !["10-K","10-K/A"].includes(proof.form)) ||
          (proof.form===undefined && (typeof proof.tag!=="string" || !proof.tag.trim())) ||
          (proof.period_end!==undefined && proof.period_end!==row.period_end) ||
          (proof.cik!==undefined && (!validCik(proof.cik) || Number(proof.cik)!==Number(cik)))) continue;
      const source=url(cik,proof.accession);
      if (proof.filing_url!==undefined && proof.filing_url!==source && proof.filing_url!==source+"l") continue;
      const key=cik+"|"+proof.filed;
      if(sources.has(proof.accession) && sources.get(proof.accession)!==key) ambiguous.add(proof.accession);
      sources.set(proof.accession,key);
      candidates.push({filed:proof.filed,accession:proof.accession,source});
    }
    if(!candidates.length) {rejected.ineligible++;continue;}
    candidates.sort((a,b)=>b.filed.localeCompare(a.filed)||b.accession.localeCompare(a.accession));
    const record={cik,name:row.name.trim(),ticker:typeof row.ticker==="string"?row.ticker.trim():"",
      sic:row.sic,period_end:row.period_end,...candidates[0]};
    if(!groups.has(cik)) groups.set(cik,[]);
    groups.get(cik).push(record);
  }
  const counts=new Map();
  for(const records of groups.values()) {
    const item=records[0];
    if(records.some(r=>r.sic!==item.sic || r.accession!==item.accession || r.period_end!==item.period_end ||
        ambiguous.has(r.accession))) {rejected.conflicts++;continue;}
    const age=(Date.parse(cutoff)-Date.parse(item.filed))/86400000;
    const bucket=age<90?0:age<180?1:age<365?2:3;
    const series=counts.get(item.sic)||[0,0,0,0];
    series[bucket]++;
    counts.set(item.sic,series);
    issuers.push({...item,age,bucket});
  }
  issuers.sort((a,b)=>a.sic.localeCompare(b.sic)||b.filed.localeCompare(a.filed)||a.cik.localeCompare(b.cik));
  const groupsBySic=Array.from(counts,([sic,values])=>({sic,values,total:values.reduce((a,b)=>a+b,0)}))
    .sort((a,b)=>b.total-a.total||a.sic.localeCompare(b.sic));
  return {buckets,issuers,groups:groupsBySic,rejected};
}

// Percent change in the number of units of the column currency bought by one
// unit of the row currency. The reciprocal percentage need not have equal size.
function historicalFxHeatmap(editions,through,start,end,codes) {
  const book=officialFxBook(editions,through).filter(item=>item.source==="H10");
  const a=book.find(r=>r.observation===start),b=book.find(r=>r.observation===end);
  const allowed=a?[a.anchor,...a.rows.map(r=>r.code)]:[];
  if (!a || !b || start>=end || !Array.isArray(codes) || codes.length<2 || codes.length>10 ||
      new Set(codes).size!==codes.length || codes.some(code=>!allowed.includes(code)))
    throw Error("Choose two published H.10 dates in chronological order.");
  const matrix=codes.map(base=>codes.map(quote=>{
    if(base===quote) return {state:"same"};
    const before=officialFxCross(a,base,quote),after=officialFxCross(b,base,quote);
    if(!before || !after) return {state:"missing"};
    return {state:"observed",before:before.value,after:after.value,change:100*(after.value/before.value-1)};
  }));
  return {matrix,start:a,end:b};
}

function mountIssuerCoverageHeatmap(monitor,openIssuer) {
  const panel=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  panel.id="issuer-coverage-heatmap";
  const status=tn("p","","val-note"), output=tn("div"), drill=tn("div");
  status.setAttribute("role","status");
  const field=(label,type="select")=>{
    const group=tn("label",label+" "), input=tn(type);
    input.setAttribute("aria-label",label);
    group.append(input);
    controls.append(group);
    return input;
  };
  const mode=field("Heatmap measure"),day=field("Heatmap cutoff","input");
  mode.add(new Option("SEC filing age by SIC","issuer"));
  if(report.fx_reference?.length) mode.add(new Option("Historical currency change","fx"));
  day.type="date";
  day.max=day.value=report.as_of;
  const sector=field("SIC prefix","input"), group=field("Currency group");
  sector.type="search";
  const start=field("Start observation"),end=field("End observation");
  const sets={
    "Major currencies":["USD","EUR","JPY","GBP","CAD","AUD","CHF","NZD"],
    "Europe":["EUR","USD","GBP","CHF","DKK","NOK","SEK"],
    "Asia Pacific":["USD","JPY","AUD","CNY","HKD","INR","KRW","MYR","SGD","THB"],
    "Other H.10 pairs":["USD","EUR","BRL","CAD","LKR","MXN","ZAR","TWD","VES"]
  };
  for(const name of Object.keys(sets)) group.add(new Option(name,name));
  const link=(title,url)=>{
    const a=tn("a",title+" ↗");
    a.href=url;a.target="_blank";a.rel="noopener noreferrer";
    return a;
  };
  const action=(text,label,onClick)=>{
    const b=tb(text,onClick);
    b.setAttribute("aria-label",label);
    return b;
  };
  function pages(rows,size,host,show,label) {
    let position=0;
    const prev=tb("Previous "+label,()=>{position-=size;paint();});
    const next=tb("Next "+label,()=>{position+=size;paint();});
    const page=tn("div"),caption=tn("span");
    function paint() {
      position=Math.max(0,Math.min(position,Math.floor((rows.length-1)/size)*size));
      prev.disabled=position===0;
      next.disabled=position+size>=rows.length;
      caption.textContent=(position+1)+"–"+Math.min(position+size,rows.length)+" of "+rows.length;
      page.replaceChildren(show(rows.slice(position,position+size)));
    }
    if(rows.length>size) {
      const bar=tn("div",undefined,"monitor-controls");
      bar.append(prev,caption,next);
      host.append(bar);
    }
    host.append(page);
    paint();
  }
  function renderCoverage() {
    if(!/^\d{0,4}$/.test(sector.value.trim())) throw Error("Use up to four SIC digits.");
    const result=issuerCoverageHeatmap(report.rows,day.value);
    const {buckets,rejected}=result;
    const groups=result.groups.filter(row=>row.sic.startsWith(sector.value.trim()));
    const total=groups.reduce((n,g)=>n+g.total,0);
    status.textContent=total+" distinct issuers · "+groups.length+" SIC groups · "+
      rejected.malformed+" malformed rows · "+rejected.ineligible+" ineligible rows · "+
      rejected.conflicts+" ambiguous issuers withheld across this report.";
    output.append(tn("p","Calendar days since the latest annual fact filing in this report, filed before "+day.value+
      ". Current ticker associations only. Zero means no eligible issuer in that cell.","val-note"));
    if(!groups.length) return;
    const index=new Map(report.rows.map(r=>[String(Number(r?.cik))+"|"+String(r?.ticker||"").trim(),r]));
    const inspect=(code,bucket)=>{
      drill.replaceChildren();
      const rows=result.issuers.filter(item=>item.sic===code && item.bucket===bucket);
      drill.append(tn("h4","SIC "+code+" · "+buckets[bucket]+" · "+rows.length+" issuers"));
      pages(rows,12,drill,part=>terminalTable(["Issuer","CIK","Fiscal year end","Filed","Age (days)","Source"],part.map(r=>{
        const item=index.get(String(Number(r.cik))+"|"+r.ticker);
        const button=action(r.ticker||r.name,"Open "+r.name+" in Terminal",()=>openIssuer(item));
        return [button,r.cik,r.period_end,r.filed,r.age,link(r.accession,r.source)];
      })),"issuers");
      drill.querySelector("button:not([disabled])")?.focus();
    };
    const peak=Math.max(...groups.flatMap(g=>g.values));
    pages(groups,12,output,subset=>{
      drill.replaceChildren();
      const table=terminalTable(["SIC",...buckets,"All"],subset.map(g=>[g.sic,...g.values.map((n,j)=>{
        if(!n) return "0";
        const button=action(String(n),"Inspect SIC "+g.sic+" · "+buckets[j]+" · "+n+" issuers",()=>inspect(g.sic,j));
        button.style.backgroundColor="color-mix(in srgb, var(--accent) "+Math.round(8+26*n/peak)+"%, var(--surface))";
        button.style.color="var(--ink)";
        return button;
      }),g.total]));
      return table;
    },"SIC groups");
  }
  function renderFx(refresh) {
    if(refresh) {
      const previous=[start.value,end.value];
      start.replaceChildren();end.replaceChildren();
      const days=officialFxBook(report.fx_reference,day.value).filter(r=>r.source==="H10").map(r=>r.observation);
      for(const el of [start,end]) {
        el.disabled=days.length<2;
        for(const date of days) el.add(new Option(date,date));
      }
      if(days.length<2) throw Error("Two released H.10 observations are required by this date.");
      if(previous.every(value=>days.includes(value))) [start.value,end.value]=previous;
      else [start.value,end.value]=[days[1],days[0]];
    }
    const codes=sets[group.value], data=historicalFxHeatmap(report.fx_reference,day.value,start.value,end.value,codes);
    const cells=data.matrix.flat().filter(c=>c.state==="observed");
    const limit=Math.max(0,...cells.map(c=>Math.abs(c.change)));
    const signed=v=>v===0?"0.00%":(v>0?"+":"−")+(Math.abs(v)<0.005?"<0.005":Math.abs(v).toFixed(2))+"%";
    status.textContent="Federal Reserve H.10 · "+start.value+" to "+end.value+" · "+cells.length+
      " of "+(codes.length*(codes.length-1))+" pairs observed. Historical reference rates only.";
    const intro=tn("p","Row currency buys units of the column currency. Positive means the row currency strengthened. "+
      "ND means missing. The diagonal compares the same currency. Releases · ","val-note");
    intro.append(link(data.start.release,data.start.link)," · ",link(data.end.release,data.end.link));
    const table=terminalTable(["Base / quote",...codes],data.matrix.map((line,i)=>[codes[i],...line.map((v,j)=>{
      if(v.state==="same") return "—";
      if(v.state==="missing") return "ND";
      const unit=codes[j]+" per "+codes[i];
      const button=action(signed(v.change),"Inspect "+unit+" · "+signed(v.change),()=>{
        const fmt=n=>String(Number(n.toPrecision(10)));
        drill.replaceChildren(tn("h4",unit+" · "+signed(v.change)),
          terminalTable(["Observation","Rate","H.10 release"],[data.start,data.end].map((s,index)=>
            [s.observation,fmt(index?v.after:v.before),link(s.release,s.link)])),
          tn("p","Change = 100 × ("+fmt(v.after)+" ÷ "+fmt(v.before)+" − 1). Rates are shown to ten significant digits. "+
            "The calculation uses full precision and never fills a missing date.","val-note"));
        drill.querySelector("a")?.focus();
      });
      if(v.change!==0) {
        const fill=v.change>0?"var(--gain)":"var(--loss)";
        button.style.backgroundColor="color-mix(in srgb, "+fill+" "+Math.round(12+24*Math.abs(v.change)/limit)+"%, var(--surface))";
        button.style.color="var(--ink)";
      }
      return button;
    })]));
    output.append(intro,table);
  }
  function draw(refresh=false) {
    output.replaceChildren();drill.replaceChildren();status.textContent="";
    const fx=mode.value==="fx";
    sector.parentElement.hidden=fx;
    for(const el of [group,start,end]) el.parentElement.hidden=!fx;
    if(!day.value || !day.validity.valid || day.value>report.as_of) {
      start.replaceChildren();end.replaceChildren();
      start.disabled=end.disabled=true;
      status.textContent="Choose a cutoff through "+report.as_of+".";
      return;
    }
    try {if(fx) renderFx(refresh);else renderCoverage();}
    catch(e) {status.textContent=e.message;output.replaceChildren();drill.replaceChildren();}
  }
  mode.onchange=day.oninput=()=>draw(true);
  start.onchange=end.onchange=group.onchange=sector.oninput=()=>draw();
  panel.append(tn("summary",report.fx_reference?.length?"Heatmaps · filing coverage and dated currency moves":"Heatmaps · filing coverage"),controls,status,output,drill);
  panel.ontoggle=()=>{if(panel.open) draw(true);};
  monitor.after(panel);
}
