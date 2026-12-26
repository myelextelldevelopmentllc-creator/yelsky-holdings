// Workspace navigation and local preferences. Research facts remain unchanged.
let watchlistOnly = false;
let calendarSelectedDate = null;
function readPreference(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
function writePreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}
function securityKey(row) {
  return [row.cik, row.exchange, row.ticker].join(":");
}
const priceAdjustmentLabels = {
  unadjusted: "Unadjusted close",
  split: "Split-adjusted close",
  total_return: "Dividend- and split-adjusted close",
};

let watched = new Set();
try {
  const values = JSON.parse(readPreference("yelsky.watchlist.v1", "[]"));
  if (Array.isArray(values))
    watched = new Set(values.filter((v) => typeof v === "string"));
} catch {}
function isWatched(row) {
  return watched.has(securityKey(row));
}
function updateWatchlistBadge() {
  const count = report.rows.filter(isWatched).length;
  $("watchlist-count").textContent = fmt(count);
}
function toggleWatched(row) {
  const key = securityKey(row);
  if (watched.has(key)) watched.delete(key);
  else watched.add(key);
  writePreference("yelsky.watchlist.v1", JSON.stringify([...watched]));
  updateWatchlistBadge();
  if(activeScan?.config.watchlist)invalidateScan();
  render();
  const button = [...$("rows").querySelectorAll(".row-star")].find(
    (b) => b.dataset.security === key,
  );
  (button || $("search")).focus();
}
function displayStrategy(name) {
  if (name === "garp") return "GARP";
  return name.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
const viewNames = {
  atlas: "Atlas", risk: "Portfolio risk",
  brain: "Investment Brain",
  investments: "Investment journal",
  calendar: "Financial calendar",
  guide: "AI & user guide",
  desk: "Desk overview",
  news: "News & events",
  universe: "Scan builder",
  watchlist: "Watchlist",
  models: "Financial models",
  terminal: "Research terminal",
  methodology: "Methodology",
  data: "Data & coverage",
  identity: "Entity identity review",
  exposure: "Exposure graph",
  storage: "Private research storage",
};
function normalizeView(hash) {
  const name = hash.replace(/^#\/?/, "");
  return name === "valuation-studio"
    ? "models"
    : name === "data-health"
      ? "data"
      : Object.hasOwn(viewNames, name)
        ? name
        : "desk";
}
function setWorkspaceHeading(view, publication) {
  const macro = $("graphite-functions")?.querySelector('[data-function="MACRO"]');
  const economic = !!(macro && view === "desk" && publication);
  for (const link of document.querySelectorAll("[data-route]")) {
    const active = !economic && link.dataset.route === view;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
    if (active && link.closest(".side-drawer")) link.closest(".side-drawer").open = true;
  }
  if (macro) {
    if (economic) macro.setAttribute("aria-current","page");
    else macro.removeAttribute("aria-current");
  }
  const heading = $("view-name");
  if (economic) heading.dataset.publication = publication;
  else delete heading.dataset.publication;
  heading.textContent = economic ? (publication === "MACRO" ? "Economy" : "Economy · " + publication) : viewNames[view];
  document.title = heading.textContent + " — YELSKY HOLDINGS";
}
function navigateWorkspace(view, changeHistory = true, requestedPublication = null) {
  view = normalizeView(view);
  const section = view === "watchlist" ? "universe" :
    ["brain", "investments"].includes(view) ? "terminal" : view === "storage" ? "data" : view;
  for (const panel of document.querySelectorAll("[data-workspace]"))
    panel.hidden = panel.dataset.workspace !== section;
  const publication = view === "desk" && publicationRouter?.valid(requestedPublication)
    ? requestedPublication : null;
  setWorkspaceHeading(view, publication);
  if (view === "watchlist" && !watchlistOnly) {
    $("search").value = "";
    $("industry").value = "all";
    $("coverage").value = "all";
    $("sort").value = "ticker";
  }
  watchlistOnly = view === "watchlist";
  $("universe-heading").textContent = watchlistOnly
    ? "Your watchlist."
    : "Design the scan. Find the signal.";
  $("universe-description").textContent = watchlistOnly
    ? "A focused list of the companies you’re following. Saved in this browser."
    : "A clear view of the universe. Screen the fundamentals, then follow the evidence.";
  $("scan-form").hidden = watchlistOnly;
  $("export-scan").hidden = watchlistOnly;
  if (view === "atlas") renderAtlas();
  if (view === "risk") renderRisk();
  if (view === "desk") renderDesk();
  if (view === "news") renderNews();
  if (view === "calendar") renderFinancialCalendar();
  if (view === "identity") { renderIdentityReview(); initBulkMatch(); initIdentifierDesk(); initDerivativeContracts(); initFundDisclosures(); }
  if (section === "universe") {
    page = 0;
    render();
  }
  if (section === "data") renderDataHealth();
  if (view === "terminal") terminalTab("snapshot");
  if (view === "brain") terminalTab("brain");
  if (view === "investments") terminalTab("investments");
  if (changeHistory && location.hash !== "#" + view) {
    history.pushState(publication ? {yelskyPublication:publication} : null, "", location.href.split("#")[0] + "#" + view);
  } else if (changeHistory && view === "desk" && !terminalShell &&
      savedPublication(history.state) !== publication) {
    // Hidden terminal tools still allow Back between the monitor and Economy.
    history.pushState(publication ? {yelskyPublication:publication} : null, "");
  }
  window.scrollTo({ top: 0, behavior: "auto" });
  publicationRouter?.enter(publication);
  terminalShell?.changed();
  if (view === "storage") requestAnimationFrame(() =>
    $("private-storage").scrollIntoView({ behavior: "auto", block: "start" }));
}
function updateEmptyState() {
  const title = $("empty").querySelector("strong"),
    copy = $("empty").querySelector("span:nth-of-type(2)");
  $("empty-browse").hidden = !watchlistOnly || report.rows.some(isWatched);
  if (watchlistOnly && !report.rows.some(isWatched)) {
    title.textContent = "Your watchlist is ready to build";
    copy.textContent = "Star a company in the stock screener to keep it here.";
  } else if (watchlistOnly) {
    title.textContent = "No saved companies match these filters";
    copy.textContent = "Reset the filters to see your saved companies.";
  } else {
    title.textContent = "No companies match these filters";
    copy.textContent = "Try all candidates or a different research lens.";
  }
}
function interfaceNode(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
// Counts use distinct issuers, never the number of tickers for a company.
function renderIssuerCoverage(host) {
  const panel = tn("section", undefined, "health-section");
  panel.id = "issuer-coverage";
  const fields = ["revenue", "operating_income", "net_income", "operating_cash", "capex"];
  const companies = new Map();
  for (const row of report.rows) {
    if (!companies.has(row.cik)) companies.set(row.cik, []);
    companies.get(row.cik).push(row);
  }
  const entries = Array.from(companies.values(), listings => {
    const row = listings[0], cap = eligibleShares(row.reported_shares);
    const tickers = listings.map(r => r.ticker).join(", ");
    const valid = fields.filter(key => {
      const proof = row.evidence?.[key];
      return Number.isFinite(row.metrics?.[key]) && secPeriodEligible(row.period_end, proof?.filed)
        && proof.tag && proof.accession;
    });
    const quarter = eligibleQuarter(row)?.filed || "";
    const shares = cap?.shares_filed || "";
    let index = "";
    if (shares && /^[0-9]{10}$/.test(row.cik) && +row.cik > 0 &&
        /^[0-9]{10}-[0-9]{2}-[0-9]{6}$/.test(cap.accession)) {
      const expected = "https://www.sec.gov/Archives/edgar/data/" + Number(row.cik) + "/" +
        cap.accession.replaceAll("-", "") + "/" + cap.accession + "-index.htm";
      if (cap.filing_url === expected || cap.filing_url === expected + "l") index = cap.filing_url;
    }
    return {row, tickers, valid, quarter, shares, index, listings,
      search: [row.cik, ...listings.map(r => r.ticker+" "+r.name)].join(" ").toLowerCase()};
  });
  const options = [
    ["All issuers", () => true],
    ["Incomplete annual fields", item => item.valid.length < fields.length],
    ["No eligible 10-Q", item => !item.quarter],
    ["No reported shares", item => !item.shares],
    ["Shares without valid link", item => item.shares && !item.index],
    ["Multiple tickers", item => item.listings.length > 1]
  ];
  const controls = tn("div", undefined, "monitor-controls");
  const search = tn("input"), scope = tn("select"), status = tn("span"), table = tn("div");
  search.type = "search";
  search.placeholder = "Company, ticker or CIK";
  search.setAttribute("aria-label", "Find issuer coverage");
  scope.setAttribute("aria-label", "Coverage filter");
  for (const [label, test] of options) scope.add(new Option(label+" ("+fmt(entries.filter(test).length)+")"));
  status.setAttribute("role","status");
  let offset = 0, matches = [];
  const size = 12;
  const prev = tb("Previous", () => { offset -= size; draw(); });
  const next = tb("Next", () => { offset += size; draw(); });
  const output = tb("Export coverage", () => {
    const rows = matches.map(({row,tickers,valid,quarter,shares,index}) => [
      row.cik, tickers, row.name, valid.length ? row.period_end : "",
      ...fields.map(key => valid.includes(key) ? "reported" : "unavailable"),
      quarter, shares, index, report.as_of, report.snapshot_id
    ]);
    terminalCSV([["CIK","tickers","issuer","annual_period",...fields,"quarter_filed","shares_filed",
      "share_filing_url","cutoff","snapshot_id"],...rows], "issuer-coverage-"+report.as_of+".csv");
  });
  function draw() {
    prev.disabled = offset === 0;
    next.disabled = offset + size >= matches.length;
    output.disabled = !matches.length;
    status.textContent = matches.length
      ? fmt(offset+1)+"–"+fmt(Math.min(offset+size,matches.length))+" of "+fmt(matches.length)+" issuers"
      : "No matching issuers";
    table.replaceChildren();
    if (!matches.length) return;
    const rows = matches.slice(offset,offset+size).map(({row,tickers,valid,quarter,shares,index,listings}) => {
      const symbols = tn("div");
      for (const listing of listings) {
        symbols.append(tb(listing.ticker, () => {
          navigateWorkspace("terminal");
          terminalSelect(listing);
          terminalTab("filing");
        }));
      }
      const link = index ? tn("a","SEC index ↗") : (shares ? "No valid link" : "—");
      if (index) {
        link.href = index;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.setAttribute("aria-label", tickers+" share-count filing index");
      }
      const missing = fields.filter(key => !valid.includes(key)).map(key => labels[key]);
      return [symbols, row.name, row.cik, valid.length ? row.period_end : "—", valid.length+"/5",
        missing.length ? missing.join(", ") : "None", quarter || "—", shares || "—", link];
    });
    const headings = ["Ticker","Issuer","CIK","FY end","Fields","Missing annual fields",
      "10-Q filed","Shares filed","Share source"];
    const result = terminalTable(headings, rows);
    for (const cell of result.querySelectorAll("tbody td"))
      cell.dataset.heading = headings[cell.cellIndex];
    table.append(result);
  }
  function filter() {
    const query = search.value.trim().toLowerCase();
    const test = options[scope.selectedIndex][1];
    matches = entries.filter(item => item.search.includes(query) && test(item));
    offset = 0;
    draw();
  }
  search.oninput = scope.onchange = filter;
  controls.append(search, scope, prev, next, output, status);
  panel.append(tn("h2","SEC issuer coverage · filings before "+report.as_of),
    tn("p","One row per CIK. Fields count dated annual revenue, operating income, net income, operating cash flow and capital expenditure. A dash means unavailable. Select a ticker for filing details.","val-note"),
    controls, table);
  host.append(panel);
  filter();
}

// Session-only receipts. Accept fixed labels, counts and timestamps from
// existing public reads. Never store requests, credentials, positions or bodies.
const publicSessionChecks=new Map();
function publicFeedReceipt(feed,http,state,count,checked,until,elapsed) {
  if(!["series","vessels","flights","trains"].includes(feed)) return;
  const time=Date.now(), previous=publicSessionChecks.get(feed);
  const code=Number.isInteger(http)&&http>=100&&http<=599?http:null;
  const validCount=Number.isSafeInteger(count)&&count>=0;
  const amount=validCount?count:null;
  // Store only fixed fields, in memory. A failed attempt never retains old values.
  // The last nonempty response time is separate from the current attempt.
  const received=state==="received" && code>=200 && code<300 && amount>0;
  const kind=state==="quota" || code===429?"quota":received?"received":
    state==="empty" && amount===0?"empty":"failed";
  let sourceTime=null;
  if(typeof checked==="number" && Number.isSafeInteger(checked)) sourceTime=checked;
  if(typeof checked==="string" && /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(checked)) {
    const stamp=checked.slice(0,10);
    if(Number.isFinite(Date.parse(stamp)) && new Date(stamp).toISOString().startsWith(stamp)) sourceTime=Date.parse(checked);
  }
  const success=kind==="received";
  publicSessionChecks.set(feed,{
    time,http:code,state:kind,count:success||kind==="empty"?amount:null,
    checked:(success||kind==="empty") && Number.isFinite(sourceTime) && sourceTime>0 && sourceTime<=time+5000?sourceTime:null,
    until:!success && Number.isSafeInteger(until) && until>time && until<=8640000000000000?
      Math.ceil(until/1000)*1000:null,
    elapsed:Number.isFinite(elapsed) && elapsed>=0 && elapsed<=3600000?Math.round(elapsed):null,
    lastData:success?time:previous?.lastData??null
  });
  const output=document.getElementById("public-session-checks");
  if(output) renderPublicSession(output);
}

function publicStatusTime(time) {
  return Number.isFinite(time) && time>0 && time<=8640000000000000?
    new Date(time).toISOString().slice(0,19).replace("T"," ")+" UTC":"—";
}

function publicSessionRows(now=Date.now()) {
  const sources={series:"Macro · indicators",vessels:"Atlas · AIS",flights:"Atlas · ADS-B",trains:"Atlas · rail"};
  return [...publicSessionChecks].sort((a,b)=>b[1].time-a[1].time).map(([id,r])=>{
    const result=r.state==="quota"?"Quota reached":r.state==="failed"?
      (r.http===null?"Request failed":r.http>=200&&r.http<300?"Invalid response":"Request failed"):
      r.state==="empty"?"No eligible rows":"Received";
    const count=r.count!==null && ["received","empty"].includes(r.state)?
      r.count+(id==="series"?" automated series":" recent positions at receipt"):"—";
    const hold=r.until?(now<r.until?"Try after ":"Wait ended ")+publicStatusTime(r.until):
      r.state==="quota"?"Retry time unknown":"—";
    const age=r.checked?(id==="series"?(now-r.checked>36*3600000?" · refresh overdue":""):
      (now-r.checked>=300000?" · past position window":"")):"";
    return [sources[id],publicStatusTime(r.time),result+(r.http?" · HTTP "+r.http:""),count,
      publicStatusTime(r.checked)+age,hold,r.elapsed===null?"—":r.elapsed+" ms",publicStatusTime(r.lastData)];
  });
}

function renderPublicSession(output) {
  const rows=publicSessionRows();
  output.replaceChildren(rows.length?
    terminalTable(["Public request","Last attempt","Outcome","Coverage","Source check","Retry guidance",
      "Elapsed","Last data response"],rows):
    interfaceNode("p","Load indicators in Macro or select a regional feed in Atlas to see public request results here.","val-note"));
}

function providerSnapshotRows(data) {
  const known=new Set(["available","blocked","disabled","unconfigured","cached","unavailable","partial",
    "stale","missing","pending","access_denied","rate_limited","not_recorded","not_attempted","failed","error"]);
  const state=s=>known.has(s)?s:"unknown";
  const count=x=>Number.isSafeInteger(x)&&x>=0?x.toLocaleString("en-US"):"—";
  const day=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s)?s:"—";
  const stamp=s=>typeof s==="string" && day(s.slice(0,10))!=="—" &&
    /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(s)?
    publicStatusTime(Date.parse(s)):"—";
  const prices=data.price_refresh||{}, history=data.history_status||{}, fmp=data.extended_research||{};
  const code=prices.http_status;
  const diagnostic=code===429?"Quota reached":code===402?"Plan restriction":
    code===403?"Access denied":code===401?"Authentication required":state(prices.provider_status);
  const fail=Number.isInteger(code)&&code>=400&&code<=599;
  const refresh=fail?"HTTP "+code+" · "+diagnostic:prices.provider_status!==undefined &&
    prices.provider_status!==null?diagnostic:"—";
  const rows=[
    ["Massive · daily closes","Price refresh: "+state(prices.status),refresh,stamp(prices.retrieved_at_utc),
      count(prices.symbols)+" symbols · "+day(prices.price_date)],
    ["Massive · adjusted history",state(history.status),"—",stamp(history.retrieved_at_utc),
      count(history.available)+" / "+count(history.requested)+" symbols"],
    ["Extended FMP research",state(fmp.status),"—",stamp(fmp.retrieved_at_utc),
      (Array.isArray(fmp.symbols)?count(fmp.symbols.length):"—")+" selected symbols"]
  ];
  const pilots=new Map([["World Bank","US annual population"],
    ["Federal Reserve Bank of New York","Global Supply Chain Pressure Index (GSCPI)"],
    ["GLEIF","Global LEI entity identity candidates"]]);
  const reasons=new Map([["optional provider release review pending","Release review pending"],
    ["dataset rights review pending","Rights review pending"],["review_expired","Review expired"],
    ["policy_disabled","Policy disabled"],["policy_mismatch","Policy mismatch"],
    ["cache_size_limit","Cache limit"],["rate_limited","Quota reached"]]);
  // Only exact, reviewed attribution from the producer may accompany a public value.
  const credits=new Map([
    ["World Bank",["Dataset-specific source terms; underlying third party data noted.",
      "The World Bank: World Development Indicators, SP.POP.TOTL."]],
    ["Federal Reserve Bank of New York",["NY Fed Terms of Use permit business use and distribution with attribution; changes must be labeled.",
      "Federal Reserve Bank of New York, Global Supply Chain Pressure Index, https://www.newyorkfed.org/research/policy/gscpi. Normalized from the vintage matrix; historical revisions retained."]],
    ["GLEIF",["CC0 1.0. Search results remain candidates; a human review is required before linking a LEI to an issuer.",
      "Global Legal Entity Identifier Foundation (GLEIF), Global LEI Index; CC0 1.0.","GLEIF Global LEI Index; CC0 1.0."]]
  ]);
  const notes=[],pilotAccess=[];
  if(Array.isArray(fmp.symbols) && fmp.symbols.length && Array.isArray(data.rows)) {
    const listed=new Set(data.rows.map(row=>row?.ticker));
    const selected=fmp.symbols.filter(symbol=>listed.has(symbol) &&
      typeof symbol==="string" && /^[A-Z][A-Z0-9.-]{0,11}$/.test(symbol));
    if(selected.length) notes.push("FMP · published symbols "+selected.join(", "));
  }
  for(const p of Array.isArray(data.provider_pilots)?data.provider_pilots:[]) {
    if(!p || !pilots.has(p.source) || pilots.get(p.source)!==p.indicator) continue;
    const [rights,...attributions]=credits.get(p.source);
    const credited=p.rights===rights && attributions.includes(p.attribution);
    const reason=reasons.get(p.refresh_reason);
    const attempt=state(p.refresh_status)+(reason?" · "+reason:"");
    const period=s=>typeof s==="string" && /^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/.test(s)?s:day(s);
    const detail=[];
    if(p.status==="available" || p.status==="cached") {
      if(count(p.rows_cached)!=="—") detail.push(count(p.rows_cached)+" cached rows");
      if(period(p.latest_period)!=="—") detail.push("period "+period(p.latest_period));
      if(period(p.latest_vintage)!=="—") detail.push("vintage "+period(p.latest_vintage));
      if(day(p.source_last_updated)!=="—") detail.push("updated "+day(p.source_last_updated));
      if(Number.isSafeInteger(p.page) && p.page>0 && Number.isSafeInteger(p.pages_total) &&
        p.pages_total>=p.page) detail.push("page "+p.page+" of "+p.pages_total);
      if(p.source==="Federal Reserve Bank of New York" && Number.isFinite(p.latest_value) &&
          credited) detail.push("index "+p.latest_value.toFixed(3));
    }
    rows.push([p.source+" · "+p.indicator,state(p.status),attempt,stamp(p.retrieved_at),detail.join(" · ")||"—"]);
    pilotAccess.push(["Provider pilot","No credential test",credited?"See recorded source terms":"Source terms unverified"]);
    if(credited) notes.push([p.source,p.rights,p.attribution].join(" · "));
    else if(p.rights || p.attribution) notes.push(p.source+" · Check attribution and terms before using the source.");
  }
  // Grant state cannot be inferred from an HTTP outcome, a saved price or a cache hit.
  const access = [
    ["Grouped daily bars","Server key status private","Market display review required"],
    ["Adjusted daily bars","Server key status private","Market display review required"],
    ["Issuer research","Server key status private","Research display review required"],
    ...pilotAccess
  ];
  rows.forEach((row,i)=>row.push(...access[i]));
  return {rows,notes};
}

function renderProviderStatus(host,data) {
  const panel=interfaceNode("section",undefined,"health-section");
  panel.id="provider-status-summary";
  const output=interfaceNode("div");
  output.id="public-session-checks";
  output.setAttribute("role","status");
  const {rows,notes}=providerSnapshotRows(data);
  panel.append(interfaceNode("h2","API Control Center"),interfaceNode("h3","Public requests in this tab"),output,
    interfaceNode("p","Elapsed time includes transfer and response checks. Last data response is the latest nonempty receipt in this tab. "+
      "Receipt counts describe the attempt shown. Quota balances and private key status are not returned by public feeds.","val-note"),
    interfaceNode("h3","Report snapshot"),
    terminalTable(["Dataset","Saved state","Refresh outcome","Recorded at","Coverage","Operation","Credentials","Reuse"],rows),
    interfaceNode("p","A cached report may survive a failed refresh. A 403 alone cannot establish key validity. A dash means the source supplied no detail. "+
      "History and FMP samples cover selected symbols. Check adjustments and corporate actions independently.","val-note"));
  for(const note of notes) panel.append(interfaceNode("p",note,"val-note"));
  renderPublicSession(output);
  host.append(panel);
}

function renderDataHealth() {
  const host = $("data-health");
  if (report.sec_issuers) $("view-data").querySelector(".page-heading h1").textContent = "Data and coverage";
  host.replaceChildren();
  host.append(interfaceNode("p", "Application build: " +
    (report.build_commit ? report.build_commit.slice(0, 7) : "local or unavailable") +
    " · financial cutoff: " + report.as_of + ". Compare this build with the latest merged commit before assuming a feature is deployed.", "val-note"));
  if (report.sec_issuers) renderIssuerCoverage(host);
  renderProviderStatus(host,report);
  const relationships = report.relationship_pilot || {};
  const graphSection = interfaceNode("section", undefined, "health-section");
  graphSection.append(interfaceNode("h2", "Evidence graph pilot"));
  graphSection.append(interfaceNode("p", (relationships.focal_company || "Company pilot") +
    " · " + (relationships.status || "unavailable") +
    " · disclosed relationships: " + ((relationships.relationships || [])
      .length) +
    " · CIK matches: " + ((relationships.relationships || [])
      .filter((item) => item.status === "recorded").length) +
    " · evidence: " + (relationships.source_url || "not available"),
    "val-note"));
  host.append(graphSection);
  const companies = new Set(report.rows.map((r) => r.cik)).size;
  host.append(interfaceNode("p", "Coverage definitions: " + fmt(report.rows.length) + " ticker rows (scan universe), " + fmt(companies) + " distinct SEC company identifiers, and dated prices counted only when a published security has a valid close. Provider market-data totals can include symbols outside this candidate universe. These figures use different denominators.", "val-note"));
  const withFinancials = report.rows.filter(
    (r) => r.period_end && Object.values(r.metrics || {}).some(Number.isFinite),
  ).length;
  const withPrices = report.rows.filter((r) =>
    Number.isFinite(r.market_price?.close),
  ).length;
  const grid = interfaceNode("div", undefined, "health-grid");
  host.append(grid);
  for (const [label, value, note] of [
    [
      "Unique companies",
      fmt(companies),
      "Across " + fmt(report.rows.length) + " ticker rows",
    ],
    [
      "Annual facts available",
      fmt(withFinancials),
      "Candidates with a selected annual period",
    ],
    [
      "Dated daily prices",
      fmt(withPrices),
      withPrices
        ? "End-of-day observations; never live quotes"
        : "No usable daily prices in this snapshot",
    ],
  ]) {
    const card = interfaceNode("article", undefined, "health-card");
    card.append(
      interfaceNode("span", label),
      interfaceNode("strong", value),
      interfaceNode("p", note),
    );
    grid.append(card);
  }
  const columns = interfaceNode("div", undefined, "health-columns");
  host.append(columns);
  const coverage = interfaceNode("section", undefined, "health-section");
  coverage.append(interfaceNode("h2", "Screening coverage"));
  columns.append(coverage);
  for (const name of available) {
    const scored = report.rows.filter((r) =>
      Number.isFinite(
        (originalScreens.get(r)?.[name] || r.screens[name])?.score,
      ),
    ).length;
    const row = interfaceNode("div", undefined, "health-row"),
      track = interfaceNode("i"),
      bar = interfaceNode("b");
    bar.style.setProperty(
      "--coverage",
      (report.rows.length ? (scored / report.rows.length) * 100 : 0) + "%",
    );
    track.append(bar);
    row.append(
      interfaceNode(
        "span",
        name.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      ),
      track,
      interfaceNode("strong", fmt(scored)),
    );
    coverage.append(row);
  }
  const source = interfaceNode("section", undefined, "health-section");
  source.append(
    interfaceNode("h2", "Source & availability"),
    line("Financial decision cutoff", report.as_of),
    line(
      "Nasdaq directory",
      report.nasdaq_file_time?.slice(0, 10) || "Unavailable",
    ),
    line(
      "Other exchange directory",
      report.other_file_time?.slice(0, 10) || "Unavailable",
    ),
    line(
      "Daily price coverage",
      withPrices
        ? fmt(withPrices) + " / " + fmt(report.rows.length)
        : "Unavailable",
    ),
    line("Accounting basis", "Annual US GAAP extracts"),
  );
  source.append(
    interfaceNode(
      "p",
      "A selected period does not imply a complete statement or sufficient factors for a score. Missing values are never replaced with invented financial data.",
      "val-note",
    ),
  );
  columns.append(source);
  const reasons = interfaceNode("section", undefined, "health-section");
  reasons.append(interfaceNode("h2", "Quality screen · coverage reasons"));
  const counts = new Map();
  for (const row of report.rows) {
    const screen = originalScreens.get(row)?.quality || row.screens.quality;
    const reason = screen?.reason || "screen_not_run";
    counts.set(reason, (counts.get(reason) || 0) + 1);
  }
  for (const [reason, count] of [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10))
    reasons.append(line(describe(reason), fmt(count)));
  host.append(reasons);
  const estimated=report.rows.filter(r=>r.market_cap_provenance?.estimated).length;
  host.append(interfaceNode('p','Market-cap inputs: '+fmt(report.rows.filter(r=>Number.isFinite(r.market_cap_usd)).length)+' available; '+fmt(estimated)+' use SEC-reported shares × a dated close, with corporate-action adjustments. They remain estimates. Open company details for observation dates, exclusions and original filings.','val-note'));
}
function appendFinancialTrend(host, row) {
  const history = (row.history || [])
    .filter((h) => Number.isFinite(Date.parse(h.period_end)))
    .slice(0, 5)
    .sort((a, b) => a.period_end.localeCompare(b.period_end));
  const figure = interfaceNode("figure", undefined, "financial-trend"),
    header = interfaceNode("figcaption", undefined, "trend-header"),
    copy = interfaceNode("div");
  copy.append(
    interfaceNode("h4", "Annual financial trend"),
    interfaceNode(
      "p",
      "Reported annual values · fiscal periods · USD",
      "val-note",
    ),
  );
  header.append(copy);
  figure.append(header);
  host.append(figure);
  const controls = interfaceNode("div", undefined, "trend-controls");
  controls.setAttribute("aria-label", "Financial trend metric");
  header.append(controls);
  const canvas = interfaceNode("div");
  figure.append(canvas);
  let currentMetric = "revenue";
  function draw(metric) {
    currentMetric = metric;
    canvas.replaceChildren();
    for (const button of controls.children)
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.metric === metric),
      );
    const points = history.filter((h) => Number.isFinite(h.values[metric]));
    if (points.length < 2) {
      canvas.append(
        interfaceNode(
          "p",
          "At least two reported annual periods are needed for this trend. Missing years are not estimated.",
          "val-note",
        ),
      );
      return;
    }
    const ns = "http://www.w3.org/2000/svg",
      make = (tag, attrs, text) => {
        const el = document.createElementNS(ns, tag);
        for (const [k, v] of Object.entries(attrs))
          el.setAttribute(k, String(v));
        if (text !== undefined) el.textContent = text;
        return el;
      };
    const chartWidth = figure.clientWidth < 600 ? 560 : 920;
    const svg = make("svg", {
      viewBox: "0 0 " + chartWidth + " 225",
      role: "img",
      "aria-label":
        (metric === "revenue" ? "Revenue" : "Free cash flow") +
        " across " +
        points.length +
        " reported annual periods",
    });
    const min = Math.min(0, ...points.map((h) => h.values[metric])),
      max = Math.max(0, ...points.map((h) => h.values[metric])),
      span = max - min || 1;
    const first = Date.parse(points[0].period_end),
      last = Date.parse(points.at(-1).period_end),
      x = (h) =>
        80 +
        ((Date.parse(h.period_end) - first) / (last - first || 1)) *
          (chartWidth - 116),
      y = (v) => 175 - ((v - min) / span) * 140;
    for (let i = 0; i < 4; i++) {
      const value = min + (span * i) / 3,
        yy = y(value);
      svg.append(
        make("line", {
          x1: 80,
          x2: chartWidth - 36,
          y1: yy,
          y2: yy,
          class: "trend-grid",
        }),
        make(
          "text",
          { x: 68, y: yy + 4, "text-anchor": "end", class: "trend-axis" },
          money(value),
        ),
      );
    }
    const path = points
      .map((h, i) => (i ? "L" : "M") + x(h) + " " + y(h.values[metric]))
      .join(" ");
    svg.append(
      make("path", {
        d:
          path +
          " L " +
          x(points.at(-1)) +
          " " +
          y(0) +
          " L " +
          x(points[0]) +
          " " +
          y(0) +
          " Z",
        class: "trend-area",
      }),
      make("path", { d: path, class: "trend-line" }),
    );
    for (const h of points) {
      const point = make("circle", {
        cx: x(h),
        cy: y(h.values[metric]),
        r: 4,
        class: "trend-dot",
        tabindex: 0,
        "aria-label": h.period_end + ": " + money(h.values[metric]),
      });
      point.append(
        make("title", {}, h.period_end + " · " + money(h.values[metric])),
      );
      svg.append(
        point,
        make(
          "text",
          { x: x(h), y: 208, "text-anchor": "middle", class: "trend-axis" },
          h.period_end.slice(0, 4),
        ),
      );
    }
    canvas.append(svg);
  }
  for (const [metric, label] of [
    ["revenue", "Revenue"],
    ["free_cash_flow", "Free cash flow"],
  ]) {
    const button = interfaceNode("button", label);
    button.type = "button";
    button.dataset.metric = metric;
    button.onclick = () => draw(metric);
    controls.append(button);
  }
  draw("revenue");
  if (typeof ResizeObserver !== "undefined") {
    let width = figure.clientWidth;
    const observer = new ResizeObserver(() => {
      if (!figure.isConnected) {
        observer.disconnect();
        return;
      }
      if (figure.clientWidth > 0 && figure.clientWidth !== width) {
        width = figure.clientWidth;
        draw(currentMetric);
      }
    });
    observer.observe(figure);
  }
}
function setAppearance(theme) {
  document.documentElement.dataset.theme = theme;
  writePreference("yelsky.appearance", theme);
  $("theme-toggle").setAttribute(
    "aria-label",
    theme === "dark"
      ? "Switch to light appearance"
      : "Switch to dark appearance",
  );
  $("theme-toggle").textContent = theme === "dark" ? "☀" : "◐";
}
setAppearance(
  readPreference("yelsky.appearance", "dark") === "dark" ? "dark" : "light",
);
$("theme-toggle").onclick = () =>
  setAppearance(
    document.documentElement.dataset.theme === "dark" ? "light" : "dark",
  );
function setDensity(compact) {
  document.documentElement.dataset.density = compact
    ? "compact"
    : "comfortable";
  $("density-toggle").setAttribute("aria-pressed", String(compact));
  $("density-toggle").textContent = compact
    ? "Comfortable rows"
    : "Compact rows";
  writePreference("yelsky.density", compact ? "compact" : "comfortable");
}
setDensity(readPreference("yelsky.density", "comfortable") === "compact");
$("density-toggle").onclick = () =>
  setDensity(document.documentElement.dataset.density !== "compact");
$("reset-filters").onclick = () => {
  $("search").value = "";
  $("global-search").value = "";
  $("industry").value = "all";
  $("coverage").value = "screened";
  $("sort").value = "score";
  page = 0;
  render();
};
$("tune-weights").onclick = () => navigateWorkspace("methodology");
const globalSearch = $("global-search"), suggestions = $("global-suggestions");
let suggestionRows = [], suggestionIndex = 0;
function closeSuggestions() {
  suggestionRows = [];
  suggestionIndex = 0;
  suggestions.hidden = true;
  globalSearch.setAttribute("aria-expanded", "false");
  globalSearch.removeAttribute("aria-activedescendant");
}
function showSuggestions() {
  const q = globalSearch.value.trim().toLowerCase();
  suggestions.replaceChildren();
  suggestionRows = q ? report.rows.filter(r =>
    r.ticker.toLowerCase().startsWith(q) || r.name.toLowerCase().includes(q)
  ).sort((a,b) => Number(!a.ticker.toLowerCase().startsWith(q)) - Number(!b.ticker.toLowerCase().startsWith(q)) || a.ticker.localeCompare(b.ticker)).slice(0,8) : [];
  suggestionIndex = 0;
  suggestionRows.forEach((row,i) => {
    const button = interfaceNode("button", row.ticker + " · " + row.name + " · " + row.exchange);
    button.type = "button";
    button.id = "global-suggestion-" + i;
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", String(i === suggestionIndex));
    button.onclick = () => { closeSuggestions(); globalSearch.value = ""; openRow(row); };
    suggestions.append(button);
  });
  suggestions.hidden = !suggestionRows.length;
  globalSearch.setAttribute("aria-expanded", String(!!suggestionRows.length));
  if (suggestionRows.length) globalSearch.setAttribute("aria-activedescendant", "global-suggestion-0");
  else globalSearch.removeAttribute("aria-activedescendant");
}
globalSearch.addEventListener("input", showSuggestions);
globalSearch.addEventListener("keydown", event => {
  if (event.isComposing) return;
  if (event.key === "Escape") { closeSuggestions(); globalSearch.blur(); return; }
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    if (suggestions.hidden || !globalSearch.value.trim() || !suggestionRows.length) return;
    event.preventDefault();
    suggestionIndex = (suggestionIndex + (event.key === "ArrowDown" ? 1 : -1) + suggestionRows.length) % suggestionRows.length;
    [...suggestions.children].forEach((button,i) => button.setAttribute("aria-selected", String(i === suggestionIndex)));
    globalSearch.setAttribute("aria-activedescendant", "global-suggestion-" + suggestionIndex);
  }
  if (event.key === "Enter") {
    event.preventDefault();
    if (!suggestions.hidden && globalSearch.value.trim() && suggestionRows.length) { const row = suggestionRows[suggestionIndex]; closeSuggestions(); globalSearch.value = ""; openRow(row); }
    else if (globalSearch.value.trim()) { $("terminal-search").value = globalSearch.value.trim(); globalSearch.value = ""; navigateWorkspace("terminal"); $("terminal-search").dispatchEvent(new Event("input")); }
  }
});
document.addEventListener("click", event => { if (!event.target.closest(".global-search-wrap")) closeSuggestions(); });
document.addEventListener("keydown", (event) => {
  if (
    event.key === "/" &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName) &&
    !document.activeElement.isContentEditable
  ) {
    event.preventDefault();
    $("global-search").focus();
  }
});
document.querySelector(".skip-link").addEventListener("click", (event) => {
  event.preventDefault();
  $("main-content").focus();
  $("main-content").scrollIntoView({ behavior: "auto" });
});
for (const link of document.querySelectorAll('a[href^="#"]')) {
  if (link.classList.contains("skip-link")) continue;
  link.addEventListener("click", (event) => {
    const hash = link.getAttribute("href");
    if (hash === "#") return;
    event.preventDefault();
    navigateWorkspace(hash);
  });
}
function followWorkspaceHistory() {
  if (terminalShell) terminalShell.restore();
  else {
    const publication=savedPublication(history.state);
    navigateWorkspace(location.hash, false, publication);
    if (!publication && normalizeView(location.hash)==="desk") $("main-content").focus({preventScroll:true});
  }
}
window.addEventListener("popstate", followWorkspaceHistory);
window.addEventListener("hashchange", followWorkspaceHistory);
const priceCount = report.rows.filter((r) =>
  Number.isFinite(r.market_price?.close),
).length;
$("price-connection").textContent = priceCount
  ? "End-of-day prices · " + fmt(priceCount) + " candidates"
  : "Market prices unavailable";
if(report.price_refresh?.status==='cached')$('price-connection').textContent+=' · prior cache; provider refresh failed';
if(report.price_refresh?.status==='unavailable')$('price-connection').textContent+=' · provider refresh failed';
$("universe-nav-count").textContent = fmt(report.rows.length);
updateWatchlistBadge();
initDesk();
initPrivateSync();
initTerminal();
if (report.sec_issuers) mountEvidenceTables();
navigateWorkspace(location.hash, false);
initTerminalShell();

function formatScreenScore(score) {
  return Number.isFinite(score) ? score.toFixed(1) : "—";
}

function screenScoreRing(score, label) {
  const ring = interfaceNode("span", undefined, "ring");
  const available = Number.isFinite(score);
  ring.setAttribute("role", "img");
  ring.setAttribute("aria-label", label + (available ? " " + formatScreenScore(score) + " out of 100" : " unavailable"));
  ring.style.setProperty("--progress", (available ? Math.min(100, Math.max(0, score)) : 0) + "%");
  const value = interfaceNode("span", formatScreenScore(score));
  value.setAttribute("aria-hidden", "true");
  ring.append(value);
  return ring;
}

function companyPriceChart(row, expanded = false) {
  const chart = interfaceNode("div", undefined, expanded ? "company-price-plot expanded" : "company-price-plot");
  const storageKey = "yelsky.price-history.v1." + securityKey(row);
  let history;
  try {
    history = JSON.parse(readPreference(storageKey, "null"));
  } catch {}
  const imported = Array.isArray(history?.points) && history.points.length >= 2;
  if (!imported) history = row.published_price_history;
  if (!expanded) chart.dataset.priceHistory = securityKey(row);
  if (!Array.isArray(history?.points) || history.points.length < 2 || !Object.hasOwn(priceAdjustmentLabels, history.adjustment)) {
    chart.append(interfaceNode("small", "No price history", "val-note"));
    return chart;
  }

  const { points, source, adjustment } = history;
  const first = points[0], last = points.at(-1);
  const low = Math.min(...points.map(p => p.value));
  const high = Math.max(...points.map(p => p.value));
  const width = expanded ? 320 : 96, height = expanded ? 130 : 28;
  const start = Date.parse(first.date), end = Date.parse(last.date);
  const coordinates = points.map(p => [
    3 + (width - 6) * (Date.parse(p.date) - start) / (end - start),
    high === low ? height / 2 : 3 + (height - 6) * (high - p.value) / (high - low),
  ].join(",")).join(" ");
  const pricing = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });
  const description = first.date + " to " + last.date + " · " + pricing.format(first.value) +
    " to " + pricing.format(last.value) + " · " + priceAdjustmentLabels[adjustment] + " · " + source +
    (history.adjustment_note ? " · " + history.adjustment_note : "");
  const svg = macroSvg("svg", {
    viewBox: "0 0 " + width + " " + height,
    role: "img",
    "aria-label": row.ticker + " USD price history. " + description,
  });
  svg.append(macroSvg("polyline", {
    points: coordinates, fill: "none", stroke: "currentColor",
    "stroke-width": "2", "vector-effect": "non-scaling-stroke",
  }));
  chart.title = description;
  chart.append(svg);
  if (expanded) {
    const axis = interfaceNode("div", undefined, "company-price-axis");
    axis.append(interfaceNode("span", first.date), interfaceNode("span", last.date));
    const inspect = document.createElement("input");
    inspect.type = "range";
    inspect.min = 0;
    inspect.max = points.length - 1;
    inspect.value = inspect.max;
    inspect.setAttribute("aria-label", "Inspect daily close");
    const readout = interfaceNode("p", "", "val-note");
    readout.setAttribute("aria-live", "polite");
    function showObservation() {
      const point = points[Number(inspect.value)];
      const text = point.date + " · " + pricing.format(point.value);
      readout.textContent = text;
      inspect.setAttribute("aria-valuetext", text);
    }
    inspect.oninput = showObservation;
    showObservation();
    chart.append(axis, inspect, readout, interfaceNode("p", "Range " + pricing.format(low) + "–" + pricing.format(high), "val-note"),
      interfaceNode("p", priceAdjustmentLabels[adjustment] + " · " + source + " · " + points.length +
        " observations · " + (imported ? "browser import" : "published selected-company feed") +
        (history.adjustment_note ? " · " + history.adjustment_note : ""), "val-note"));
  }
  return chart;
}

function appendCompanyPriceHistory(host, row) {
  const section = interfaceNode("section", undefined, "company-price-history");
  const plot = interfaceNode("div");
  const status = interfaceNode("p", "", "val-note");
  status.setAttribute("role", "status");
  const controls = interfaceNode("details");
  const source = document.createElement("input");
  source.required = true;
  source.maxLength = 120;
  const adjustment = document.createElement("select");
  adjustment.required = true;
  adjustment.append(new Option("Select adjustment policy", ""));
  for (const [key, label] of Object.entries(priceAdjustmentLabels)) adjustment.append(new Option(label, key));
  const file = document.createElement("input");
  file.type = "file";
  file.accept = ".csv,text/csv";
  file.required = true;
  const authorized = document.createElement("input");
  authorized.type = "checkbox";
  authorized.required = true;
  function control(text, input) {
    const label = interfaceNode("label", text);
    input.setAttribute("aria-label", text.trim());
    label.append(input);
    return label;
  }
  const form = document.createElement("form");
  const save = interfaceNode("button", "Save price history", "btn secondary");
  const key = "yelsky.price-history.v1." + securityKey(row);
  const remove = action("Remove imported history", () => {
    try {
      localStorage.removeItem(key);
      refresh();
      status.textContent = "Imported history removed.";
      controls.querySelector("summary").focus();
    } catch {
      status.textContent = "Browser storage is unavailable.";
    }
  });
  function refresh() {
    plot.replaceChildren(companyPriceChart(row, true));
    remove.hidden = readPreference(key, "null") === "null";
    for (const node of document.querySelectorAll("[data-price-history]")) {
      if (node.dataset.priceHistory === securityKey(row)) node.replaceWith(companyPriceChart(row));
    }
  }
  form.append(control("Price source", source), control("Adjustment policy", adjustment), control("Daily USD CSV", file),
    control(" I have permission to display these prices", authorized), save);
  form.onsubmit = async event => {
    event.preventDefault();
    save.disabled = true;
    try {
      const csv = file.files[0];
      const origin = source.value.trim();
      const policy = adjustment.value;
      if (!origin) throw Error("Enter the price provider or dataset name.");
      if (csv.size > 2 * 1024 * 1024) throw Error("CSV must be smaller than 2 MB.");
      const points = TerminalMath.csv(await csv.text());
      const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York" }).format(new Date());
      if (points.some(p => p.value <= 0 || p.date > today)) throw Error("Use positive closes and dates through today.");
      localStorage.setItem(key, JSON.stringify({ source: origin, adjustment: policy, points }));
      refresh();
      form.reset();
      status.textContent = "Price history saved in this browser.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      save.disabled = false;
    }
  };
  controls.append(interfaceNode("summary", "Import or replace price history"),
    interfaceNode("p", "Use date,value headers with unique trading dates (YYYY-MM-DD) and positive USD closes for this security. Check the dataset’s source, adjustment policy and display terms.", "val-note"),
    form, remove);
  section.append(heading("Daily price history"), plot, controls, status);
  host.append(section);
  refresh();
}

function calendarToday() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York", year: "numeric",
    month: "2-digit", day: "2-digit" }).format(new Date());
}
function moveCalendarMonth(amount) {
  const month = $("calendar-month").value || calendarToday().slice(0, 7);
  const date = new Date(month + "-01T12:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + amount);
  $("calendar-month").value = date.toISOString().slice(0, 7);
  calendarSelectedDate = null;
  renderFinancialCalendar();
}
function renderFinancialCalendar() {
  const host = $("calendar-events"), agenda = $("calendar-day-events");
  host.replaceChildren();
  agenda.replaceChildren();
  const today = calendarToday();
  const monthInput = $("calendar-month");
  if (!monthInput.value) monthInput.value = today.slice(0, 7);
  const month = monthInput.value;
  $("calendar-agenda-title").textContent="Selected day";
  if (!calendarDay(month+"-01")) {
    $("calendar-status").textContent="Choose a valid month.";
    return;
  }
  const feed=calendarSnapshot(report.extended_research?.calendar,"earnings",report.as_of);
  const events = feed.rows.map(item => ({
    date: item.date, ticker: item.symbol, kind: "earnings", title: "Earnings · provider scheduled date",
    source: "FMP", details: "EPS estimate " + showValue(valueCell(item.values?.epsEstimated, "price")) +
      " · EPS actual " + showValue(valueCell(item.values?.epsActual, "price")) +
      " · currency " + (item.currency || "not supplied"),
  }));
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key?.startsWith("yelsky.brain.notes.")) continue;
      let notes;
      try { notes = JSON.parse(localStorage.getItem(key)); } catch { continue; }
      if (!Array.isArray(notes)) continue;
      for (const note of notes) {
        if (calendarDay(note?.review_date)) events.push({ date: note.review_date,
          ticker: typeof note.ticker==="string" && note.ticker.trim() ? note.ticker : "General",
          kind: "review", title: "Research review", source: "Browser decision journal",
          details: typeof note.missing==="string" && note.missing || "Review the saved thesis" });
      }
    }
  } catch {}
  const additional = report.extended_research?.additional_calendars || {};
  const economic=calendarSnapshot(additional["economic-calendar"],"economic",report.as_of);
  const dividends=calendarSnapshot(additional["dividends-calendar"],"dividend",report.as_of);
  for (const item of economic.rows) {
    events.push({ date: item.date, ticker: item.country || "Global", kind: "economic", title: item.event,
      source: "FMP economic calendar", details: "Previous " + (item.previous ?? "Unavailable") +
        " · estimate " + (item.estimate ?? "Unavailable") + " · actual " + (item.actual ?? "Unavailable") +
        " · source event units" });
  }
  for (const item of dividends.rows) {
    events.push({ date: item.date, ticker: item.symbol, kind: "dividend", title: "Ex-dividend date",
      source: "FMP dividend calendar", details: "Dividend per share " + (item.dividend ?? "Unavailable") +
        " · currency " + (item.currency || "not supplied") + " · payment date " + (item.paymentDate || "unavailable") });
  }
  // SEC filing dates are observed events, unlike provider-scheduled earnings.
  // Restrict to the selected month before adding to the calendar event list.
  for (const row of report.rows) {
    if (typeof row?.ticker !== "string") continue;
    for (const filing of eligibleFilingEvents(row, report.as_of)) {
      if (filing.filing_date.slice(0, 7) !== month) continue;
      events.push({ date: filing.filing_date, ticker: row.ticker, kind: "filing",
        title: "SEC filing · " + filing.form, source: "SEC EDGAR",
        details: "Filed " + filing.filing_date + " · accession " + filing.accession,
        cik: row.cik, accession: filing.accession, document: filing.primary_document });
    }
  }
  const query = $("calendar-query").value.trim().toLowerCase();
  const from = $("calendar-from").value, through = $("calendar-through").value;
  const kind = $("calendar-kind").value;
  const watchedTickers = new Set(report.rows.filter(isWatched).map(row => row.ticker));
  const visible = events.filter(event => /^\d{4}-\d{2}-\d{2}$/.test(event.date || "") &&
    event.date.slice(0, 7) === month && (!from || event.date >= from) && (!through || event.date <= through) &&
    (kind === "all" || event.kind === kind) &&
    (!$("calendar-watchlist").checked || watchedTickers.has(event.ticker)) &&
    (event.ticker + " " + event.title + " " + event.details).toLowerCase().includes(query))
    .sort((a, b) => a.date.localeCompare(b.date) || a.ticker.localeCompare(b.ticker));
  const counts=new Map();
  for(const item of visible) counts.set(item.kind,(counts.get(item.kind)||0)+1);
  const totals=[["earnings","earnings"],["filing","SEC filings"],["review","reviews"],
    ["economic","economic"],["dividend","dividends"]].filter(([key])=>counts.has(key))
    .map(([key,label])=>counts.get(key)+" "+label).join(", ");
  $("calendar-status").textContent = "FMP earnings " + calendarSourceLabel(feed) + " · snapshot " + report.as_of +
    " · " + visible.length + (visible.length===1?" event in ":" events in ") + month + (totals?" ("+totals+")":"") +
    " · economic " + calendarSourceLabel(economic) + " · dividends " + calendarSourceLabel(dividends);
  if (from && through && from > through) {
    $("calendar-status").textContent = "Choose a Through date on or after From.";
    return;
  }
  const first = new Date(month + "-01T12:00:00Z");
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const byDate = new Map();
  for (const event of visible) {
    if (!byDate.has(event.date)) byDate.set(event.date, []);
    byDate.get(event.date).push(event);
  }
  if (!calendarSelectedDate?.startsWith(month)) {
    calendarSelectedDate = month === today.slice(0, 7) ? today :
      ([...byDate.keys()][0] || month + "-01");
  }
  for (const label of ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"])
    host.append(interfaceNode("div", label, "calendar-weekday"));
  for (let empty = 0; empty < first.getUTCDay(); empty++) {
    const spacer = interfaceNode("div", undefined, "calendar-spacer");
    spacer.setAttribute("aria-hidden", "true");
    host.append(spacer);
  }
  for (let day = 1; day <= days; day++) {
    const date = month + "-" + String(day).padStart(2, "0");
    const items = byDate.get(date) || [];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "calendar-day" + (date === today ? " is-today" : "");
    button.setAttribute("aria-label", date + ", " + items.length +
      (items.length === 1 ? " event" : " events"));
    button.setAttribute("aria-pressed", String(date === calendarSelectedDate));
    button.append(interfaceNode("strong", String(day), "calendar-date"));
    if (items.length) button.append(interfaceNode("span", items.length + (items.length === 1 ? " event" : " events"), "calendar-count"));
    for (const item of items.slice(0, 2))
      button.append(interfaceNode("span", item.ticker + " · " + item.title, "calendar-preview calendar-preview-" + item.kind));
    if (items.length > 2) button.append(interfaceNode("span", "+" + (items.length - 2) + " more", "calendar-more"));
    button.onclick = () => { calendarSelectedDate = date; renderFinancialCalendar(); };
    host.append(button);
  }
  $("calendar-agenda-title").textContent = "Events · " + calendarSelectedDate;
  const selected = byDate.get(calendarSelectedDate) || [];
  if (!selected.length) agenda.append(interfaceNode("p", "No events on this day for these filters.", "val-note"));
  for (const event of selected) {
    const card = interfaceNode("article", undefined, "calendar-event calendar-event-" + event.kind);
    card.append(interfaceNode("small", event.kind.toUpperCase() + " · " + event.source),
      interfaceNode("h3", event.ticker + " · " + event.title),
      interfaceNode("p", event.details, "val-note"));
    if (event.kind === "filing" && /^\d{1,10}$/.test(event.cik || "") && Number(event.cik)>0 &&
        /^[a-zA-Z0-9_-][\w.-]{0,160}\.htm(l)?$/i.test(event.document || "")) {
      const filingLink = document.createElement("a");
      filingLink.href = "https://www.sec.gov/Archives/edgar/data/" + String(Number(event.cik)) + "/" +
        event.accession.replaceAll("-", "") + "/" + event.document;
      filingLink.target = "_blank";
      filingLink.rel = "noopener noreferrer";
      filingLink.textContent = "Open filing at SEC.gov";
      card.append(filingLink);
    }
    const row = report.rows.find(row => row.ticker === event.ticker);
    if (row) card.append(action("Open " + row.ticker, () => {
      navigateWorkspace("terminal"); terminalSelect(row); terminalTab("snapshot");
    }));
    agenda.append(card);
  }
}
$("calendar-prev").onclick = () => moveCalendarMonth(-1);
$("calendar-next").onclick = () => moveCalendarMonth(1);
$("calendar-today").onclick = () => { $("calendar-month").value = calendarToday().slice(0, 7); calendarSelectedDate = null; renderFinancialCalendar(); };

for (const id of ["calendar-month", "calendar-query", "calendar-kind", "calendar-from", "calendar-through", "calendar-watchlist"])
  $(id).addEventListener("input", renderFinancialCalendar);


// Preview one column. Do not guess the identifier type, exchange or share class.
function bulkSymbols(text) {
  const rows = text.replace(/^\uFEFF/,"").replace(/\r?\n$/,"").split(/\r?\n/);
  if (!/^ticker$/i.test(rows.shift()?.trim()) || !rows.length || rows.length>100)
    throw Error("Use a ticker header followed by 1–100 US equity tickers, one per row.");
  return rows.map((raw,i)=>{
    const value=raw.trim().toUpperCase();
    return {line:i+2,raw,symbol:/^[A-Z][A-Z0-9.]{0,11}$/.test(value)?value:null};
  });
}

function bulkCandidates(data,symbol) {
  const fields=["figi","compositeFIGI","shareClassFIGI"];
  if (data?.symbol!==symbol || !Number.isSafeInteger(data.checked) || data.checked<=0 ||
      !Array.isArray(data.candidates) || data.candidates.length>20) throw Error();
  const candidates=data.candidates.map(item=>{
    if (!fields.some(k=>item[k]!=null)) throw Error();
    return fields.map(k=>{
      const id=item[k];
      if (id==null) return "—";
      if (typeof id!=="string" || !/^[A-Z0-9]{12}$/.test(id)) throw Error();
      return id;
    }).join(" / ");
  });
  return {candidates,checked:new Date(data.checked).toISOString()};
}

function initBulkMatch() {
  if ($("bulk-match")) return;
  const panel=tn("details",undefined,"health-section"), input=tn("textarea"), file=tn("input");
  panel.id="bulk-match";
  input.setAttribute("aria-label","Ticker column");
  input.placeholder="ticker";
  input.rows=4;
  input.maxLength=8192;
  file.type="file";
  file.accept=".csv,.txt,.xlsx";
  file.setAttribute("aria-label","Ticker CSV or XLSX");
  const controls=tn("div",undefined,"monitor-controls"), status=tn("p"), output=tn("div");
  status.setAttribute("role","status");
  const consent=tn("input"), label=tn("label");
  consent.type="checkbox";
  label.append(consent," Send the previewed US equity tickers to OpenFIGI for candidate lookup");
  let rows=[], results=new Map(), job, version=0;
  const preview=tb("Preview locally",read), send=tb("Look up batch",lookup);
  function reset() {
    version++;
    job?.abort();
    job=null;
    consent.checked=false;
    consent.disabled=send.disabled=true;
    rows=[];
    results.clear();
    status.textContent="";
    output.replaceChildren();
  }
  function render() {
    const table=rows.map(({line,raw,symbol})=>{
      const local=report.rows.filter(r=>r.ticker===symbol);
      const result=results.get(symbol);
      const ids=result?.candidates;
      const list=tn("div");
      for(const id of ids || []) list.append(tn("div",id));
      const state=!symbol?"Invalid · excluded":!ids?"Local only":ids.length>1?
        ids.length+" · ambiguous":ids.length?"1 candidate":"No match";
      return [line,raw,symbol||"—",local.map(r=>r.exchange+" "+r.cik).join(", ")||"—",
        state,ids?.length?list:"—",result?.checked||"—"];
    });
    output.replaceChildren(terminalTable(["Row","Input","Ticker","Local venue / CIK","Outcome",
      "Instrument / composite / share class","Checked UTC"],table));
  }
  const symbols=()=>[...new Set(rows.map(r=>r.symbol).filter(Boolean))];
  function read() {
    reset();
    try {
      rows=bulkSymbols(input.value);
      render();
      const n=symbols().length;
      consent.disabled=!marketDevice() || !n || n>10;
      status.textContent=rows.length+" rows · "+n+" distinct valid tickers · SEC snapshot "+report.as_of+
        (n>10?" · Limit external lookup to 10 distinct tickers.":!marketDevice()?" · Local matches only on this device.":"");
    } catch(e) { status.textContent=e.message; }
  }
  async function lookup() {
    const token=marketDevice(), batch=symbols();
    if (!token || job || consent.disabled || !consent.checked || !batch.length || batch.length>10) return;
    const controller=job=new AbortController();
    consent.checked=false;
    consent.disabled=send.disabled=true;
    try {
      for (const symbol of batch) {
        if (job!==controller || marketDevice()!==token) throw Error();
        status.textContent="Checking "+symbol+" · "+results.size+" of "+batch.length+" completed";
        const response=await fetch(priceHost+"/identifiers/"+encodeURIComponent(symbol),{
          credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",
          headers:{Authorization:"Bearer "+token},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])});
        if (!response.ok) throw Error();
        const data=await response.json();
        if (job!==controller || marketDevice()!==token) throw Error();
        results.set(symbol,bulkCandidates(data,symbol));
        render();
      }
      status.textContent=batch.length+" OpenFIGI results · candidates only · no identities changed.";
    } catch {
      if (job===controller) status.textContent="Stopped after "+results.size+" successful checks. Remaining rows are local only. No automatic retry.";
    } finally { if (job===controller) job=null; }
  }
  consent.onchange=()=>{send.disabled=!consent.checked;};
  input.oninput=reset;
  file.onchange=async()=>{
    const f=file.files[0];
    file.value="";
    clear();
    const id=version;
    if (!f) return;
    try {
      const xlsx=/\.xlsx$/i.test(f.name);
      if (f.size>(xlsx?512000:8192)) throw Error();
      const text=xlsx?await bulkWorkbook(f):await f.text();
      if (text.length>8192) throw Error();
      if (version!==id) return;
      input.value=text;
      read();
    } catch {if (version===id) status.textContent="Use CSV up to 8 KiB or a single-sheet XLSX up to 512 KB with plain text in column A only.";}
  };
  function clear() { input.value=""; reset(); }
  window.addEventListener("storage",e=>{if (!e.key || e.key===marketDeviceKey) clear();});
  window.addEventListener("pagehide",clear);
  new MutationObserver(()=>{if ($("view-identity").hidden) clear();})
    .observe($("view-identity"),{attributes:true,attributeFilter:["hidden"]});
  preview.dataset.preview="";
  controls.append(file,preview,label,send,tb("Clear batch",clear));
  panel.append(tn("summary","Bulk security reconciliation"),
    tn("p","Paste one spreadsheet column or import CSV or single-sheet XLSX (text in A). Start with ticker and include up to 100 rows. Local SEC matches are current snapshot associations. Only the listed valid symbols can leave this tab, once per distinct ticker, up to 10 per batch and 20 candidates each.","val-note"),
    input,controls,status,output);
  $("view-identity").querySelector(".page-heading").after(panel);
  reset();
}

// Read only plain shared or inline text in A1:A101 of one worksheet.
// Bounded ZIP central directory, no link resolution, macros, formulas or file writes.
async function bulkWorkbook(file) {
  const data=new Uint8Array(await file.arrayBuffer()), dv=new DataView(data.buffer);
  const u16=i=>dv.getUint16(i,true), u32=i=>dv.getUint32(i,true);
  const check=ok=>{if(!ok) throw Error("Unsupported workbook");};
  const decoder=new TextDecoder("utf-8",{fatal:true});
  const end=data.length-22;
  check(data.length<=512000 && end>0 && u32(end)===0x06054b50 && !u32(end+4) &&
    u16(end+8)===u16(end+10) && u16(end+10)<=100);
  let pos=u32(end+16);
  const entries=new Map();
  for(let i=0;i<u16(end+10);i++) {
    check(pos<end && u32(pos)===0x02014b50);
    const name=decoder.decode(data.slice(pos+46,pos+46+u16(pos+28)));
    check(!entries.has(name) && !name.includes("..") && !/vbaProject|externalLinks/i.test(name));
    entries.set(name,pos);
    pos+=46+u16(pos+28)+u16(pos+30)+u16(pos+32);
  }
  check(pos===end && [...entries.keys()].filter(n=>/^xl\/worksheets\/[^/]+\.xml$/.test(n)).length===1);
  async function xml(name) {
    const i=entries.get(name);
    check(i!==undefined);
    const local=u32(i+42), method=u16(i+10), size=u32(i+24);
    check(size<=128000 && !(u16(i+8)&1) && [0,8].includes(method) && u32(local)===0x04034b50);
    const start=local+30+u16(local+26)+u16(local+28);
    check(start+u32(i+20)<=u32(end+16));
    let stream=new Blob([data.slice(start,start+u32(i+20))]).stream();
    if(method===8) stream=stream.pipeThrough(new DecompressionStream("deflate-raw"));
    const bytes=new Uint8Array(size);
    let length=0;
    for await (const chunk of stream) {
      check(length+chunk.length<=size);
      bytes.set(chunk,length);
      length+=chunk.length;
    }
    let crc=-1;
    for(const byte of bytes) {
      crc^=byte;
      for(let k=0;k<8;k++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    check(length===size && (~crc>>>0)===u32(i+16));
    const text=decoder.decode(bytes);
    check(!/<!DOCTYPE|<!ENTITY/i.test(text));
    const doc=new DOMParser().parseFromString(text,"application/xml");
    check(!doc.querySelector("parsererror"));
    return doc;
  }
  const book=await xml("xl/workbook.xml");
  const sheets=book.querySelectorAll("sheet");
  check(sheets.length===1 && (sheets[0].getAttribute("state")||"visible")==="visible");
  const sheet=await xml("xl/worksheets/sheet1.xml");
  check(!sheet.querySelector("f,mergeCell,hyperlink"));
  const strings=entries.has("xl/sharedStrings.xml")?
    [...(await xml("xl/sharedStrings.xml")).querySelectorAll("si")]:[];
  const rows=[];
  for(const cell of sheet.querySelectorAll("sheetData row c")) {
    const row=Number(/^A([1-9]\d{0,2})$/.exec(cell.getAttribute("r"))?.[1]);
    check(row<=101 && row>rows.length && cell.parentElement.getAttribute("hidden")!=="1");
    const type=cell.getAttribute("t"), index=cell.querySelector("v")?.textContent;
    const entry=type==="inlineStr"?cell.querySelector("is"):type==="s" && /^\d+$/.test(index)?strings[Number(index)]:null;
    check(entry && entry.querySelectorAll("t").length===1);
    const raw=entry.querySelector("t").textContent;
    check(!/[\r\n]/.test(raw));
    rows[row-1]=raw;
  }
  return rows.join("\n");
}

// Private contract directory. Keep identities immutable and observations separately dated.
function derivativeDirectory(data, cutoff, filters={}) {
  function check(ok, message) {
    if (!ok) throw Error(message || "Check the contract directory fields and limits.");
  }
  const text=v=>typeof v==="string" && v.length>0 && v.length<=96 && v.trim()===v && !/[\x00-\x1f]/.test(v);
  const utc=v=>typeof v==="string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v) &&
    Number.isFinite(Date.parse(v)) && new Date(v).toISOString()===v.slice(0,-1)+".000Z";
  const day=v=>typeof v==="string" && v.length===10 && utc(v+"T00:00:00Z");
  const price=v=>Number.isFinite(v) && v>=0 && v<=1e12;
  const kinds=["Call","Put","Future"];
  const {query="",kind="",start="",end="",low=null,high=null}=filters;
  check(utc(cutoff) && typeof query==="string" && (!kind || kinds.includes(kind)) &&
    (!start || day(start)) && (!end || day(end)) && (!start || !end || start<=end) &&
    (low===null || price(low)) && (high===null || price(high)) && (low===null || high===null || low<=high),
    "Check the UTC cutoff, expiry range and strike bounds.");
  const contracts=new Map(), seen=new Set(), rows=[];
  check(data && Array.isArray(data.contracts) && data.contracts.length<=2000);
  for (const c of data.contracts) {
    if (utc(c?.known) && c.known>cutoff) continue;
    check(c && [c.id,c.underlying,c.venue,c.currency,c.source,c.series].every(text) &&
      /^[A-Z0-9]{4}$/.test(c.venue) && /^[A-Z]{3}$/.test(c.currency) && kinds.includes(c.kind) &&
      day(c.listed) && day(c.expiry) && c.listed<=c.expiry && utc(c.known) && price(c.multiplier) && c.multiplier>0,
      "Each contract needs an ID, series, underlying, MIC, currency, valid dates, multiplier and source.");
    check(!contracts.has(c.id),"Duplicate contract ID. Use distinct identifiers across venues and terms.");
    if (c.kind==="Future") {
      check(c.strike==null && c.exercise==null && typeof c.month==="string" &&
        /^\d{4}-(0[1-9]|1[0-2])$/.test(c.month),"Supply a delivery month for futures and omit option terms.");
    } else {
      check(price(c.strike) && ["American","European","Other"].includes(c.exercise) &&
        c.month==null,"Supply option strike and exercise style without a delivery month.");
    }
    contracts.set(c.id,{...c,stats:new Map()});
  }
  const observations=data.observations===undefined?[]:data.observations;
  check(Array.isArray(observations) && observations.length<=6000,"Use at most 6,000 observations.");
  for (const o of observations) {
    if (utc(o?.known) && o.known>cutoff) continue;
    const c=contracts.get(o?.id);
    check(c && c.kind!=="Future" && ["Quote","Volume","Interest"].includes(o.metric) && text(o.source) &&
      utc(o.at) && utc(o.known) && o.at<=o.known && o.at.slice(0,10)>=c.listed && o.at.slice(0,10)<=c.expiry,
      "Match each observation to an option ID, metric, source and valid observation and knowledge times.");
    if (o.metric==="Quote") {
      check(["Indicative","OPRA","Other"].includes(o.feed) && o.currency===c.currency &&
        price(o.bid) && price(o.ask) && o.bid<=o.ask,"Check quote feed, currency and bid/ask spread.");
    } else {
      check(Number.isSafeInteger(o.count) && o.count>=0,"Use nonnegative contract counts. Omit unavailable observations.");
    }
    const key=JSON.stringify([o.id,o.metric,o.at,o.known]);
    check(!seen.has(key),"Resolve duplicate observations for the same metric and time.");
    seen.add(key);
    const prior=c.stats.get(o.metric);
    if (!prior || prior.at<o.at || (prior.at===o.at && prior.known<o.known)) c.stats.set(o.metric,o);
  }
  const needle=query.trim().toUpperCase(), date=cutoff.slice(0,10);
  for (const c of contracts.values()) {
    if (c.known>cutoff || c.listed>date || (kind && kind!==c.kind) ||
      (start && c.expiry<start) || (end && c.expiry>end) ||
      (low!==null && (c.strike==null || c.strike<low)) ||
      (high!==null && (c.strike==null || c.strike>high)) ||
      ![c.id,c.venue,c.series,c.underlying].some(t=>t.toUpperCase().includes(needle))) continue;
    rows.push(c);
  }
  rows.sort((a,b)=>a.expiry.localeCompare(b.expiry) || (a.strike??-1)-(b.strike??-1) ||
    a.id.localeCompare(b.id));
  // Compare like-for-like groups only. An absent side is never an implied zero.
  const groups=new Map();
  for (const c of rows) if(c.kind!=="Future") {
    const terms=[c.underlying,c.venue,c.series,c.expiry,c.multiplier,c.currency,c.exercise];
    const key=JSON.stringify(terms);
    if (!groups.has(key)) groups.set(key,{terms,options:[]});
    groups.get(key).options.push(c);
  }
  const ratios=[];
  for (const {terms,options} of groups.values()) {
    for(const metric of ["Volume","Interest"]) {
      let calls=0, puts=0, count=0, mixed=false, at, source;
      for (const c of options) {
        const o=c.stats.get(metric);
        if(!o) continue;
        count++;
        if (at && (at!==o.at || source!==o.source)) mixed=true;
        at=o.at;
        source=o.source;
        if(c.kind==="Call") calls+=o.count;
        else puts+=o.count;
      }
      if(!count) continue;
      const reason=mixed?"Mixed times or sources":count!==options.length?"Incomplete input":
        !options.some(c=>c.kind==="Put") || !options.some(c=>c.kind==="Call")?"One side only":
        !Number.isSafeInteger(puts) || !Number.isSafeInteger(calls)?"Count overflow":calls===0?"Zero calls":"";
      ratios.push({terms,metric,count,total:options.length,reason,at:mixed?null:at,source:mixed?null:source,
        calls:reason?null:calls,puts:reason?null:puts,ratio:reason?null:puts/calls});
    }
  }
  return {rows,ratios};
}

function initDerivativeContracts() {
  if($("derivative-contracts")) return;
  const panel=tn("details",undefined,"health-section"), bar=tn("div",undefined,"monitor-controls");
  panel.id="derivative-contracts";
  const filters=tn("div",undefined,"monitor-controls"), status=tn("p"), output=tn("div");
  status.setAttribute("role","status");
  function field(host,name,type) {
    const label=tn("label",name+" "), el=tn(type==="select"?"select":"input");
    if(type!=="select") el.type=type;
    el.setAttribute("aria-label",name);
    label.style.marginInlineEnd="0.65em";
    label.append(el);
    host.append(label);
    return el;
  }
  const file=field(bar,"Contract JSON","file"), when=field(bar,"Known by UTC","datetime-local");
  file.accept=".json";
  when.step="1";
  when.max=when.value=report.as_of+"T23:59:59";
  const search=field(filters,"ID, series, venue or underlying","search"), kind=field(filters,"Type","select");
  search.maxLength=96;
  for (const name of ["","Call","Put","Future"]) kind.add(new Option(name||"All",name));
  const start=field(filters,"Expiry from","date"), end=field(filters,"Through","date");
  const low=field(filters,"Min strike","number"), high=field(filters,"Max strike","number");
  for (const input of [low,high]) {input.step="any";input.min="0";input.style.width="8em";}
  const fields=[search,kind,start,end,low,high];
  let packet=null, version=0, offset=0, ratioOffset=0;
  const size=20;
  function pager(index,total,change) {
    const nav=tn("div",undefined,"monitor-controls");
    const prev=tb("Previous",()=>change(index-size)), next=tb("Next",()=>change(index+size));
    prev.disabled=index===0;
    next.disabled=index+size>=total;
    nav.append(prev,tn("span",(index+1)+"–"+Math.min(total,index+size)+" of "+total),next);
    return nav;
  }
  function show() {
    output.replaceChildren();
    status.textContent="";
    if(!packet) return;
    try {
      if(!when.value || [when,...fields].some(el=>!el.validity.valid)) throw Error("Check your filters and cutoff through "+report.as_of+".");
      const cutoff=when.value+(when.value.length===16?":00Z":"Z");
      const {rows,ratios}=derivativeDirectory(packet,cutoff,{
        query:search.value,kind:kind.value,start:start.value,end:end.value,
        low:low.value?low.valueAsNumber:null,high:high.value?high.valueAsNumber:null});
      status.textContent=rows.length+" matching contracts · "+cutoff+" · local extract only";
      if(!rows.length) return;
      const stamp=t=>t?t.slice(0,10).replaceAll("-","‑")+" "+t.slice(11,19):null;
      const page=rows.slice(offset,offset+size), observations=[];
      for(const c of page) for(const o of c.stats.values()) observations.push([
        c.id,o.metric==="Interest"?"Open interest":o.metric,
        o.metric==="Quote"?o.bid+" / "+o.ask+" "+c.currency:o.count.toLocaleString("en-US")+" contracts",
        o.metric==="Quote"?o.feed:"—",stamp(o.at),stamp(o.known),o.source]);
      if(rows.length>size) output.append(pager(offset,rows.length,i=>{offset=i;show();}));
      output.append(terminalTable(["Contract","Underlying","MIC","Type","Strike / month","Expiry","Status by date","Exercise","Multiplier","Currency","Series","Listed","Known UTC","Source"],
        page.map(c=>[c.id,c.underlying,c.venue,c.kind,c.strike??c.month,c.expiry,
          c.expiry<cutoff.slice(0,10)?"Past expiry":"Check venue",c.exercise,c.multiplier,c.currency,c.series,c.listed,stamp(c.known),c.source])));
      if(observations.length) output.append(tn("h3","On this page · latest eligible observations"),
        terminalTable(["Contract","Metric","Bid / ask or count","Feed label","Observed UTC","Known UTC","Source"],observations));
      else output.append(tn("p","No eligible option observations on this page.","val-note"));
      if(packet.futures && rows.some(c=>c.kind==="Future")) {
        const detail=tn("section");
        output.append(detail);
        try {
          const study=futuresCurve(packet,cutoff);
          detail.append(tn("h3","Futures · unfiltered schedule"),tn("p",study.note,"val-note"));
          function display(title,headers,data,host=detail) {
            if(!data.length) return;
            const box=tn("div");
            const fmt=v=>typeof v==="number"?v.toLocaleString("en-US",{maximumFractionDigits:7}):v;
            function draw(i) {
              box.replaceChildren(tn("h4",title+" · "+data.length),terminalTable(headers,
                data.slice(i,i+size).map(row=>row.map(fmt))));
              if(data.length>size) box.append(pager(i,data.length,draw));
            }
            draw(0);host.append(box);
          }
          display("Last supplied session",["Contract","Month","Expiry","Multiplier","Settlement","Value / lot","Future − cash","Far − near","Slope % pa","Known UTC","Source"],study.curve);
          display("Settlement return chain",["Session","Earned on","Holding after close","Settle","Roll gap","Cash","Return %","Index","Coverage"],study.chain);
          if (study.basisMoves.length) {
            detail.append(tn("p","Basis = raw settlement − cash, in price units. The held contract’s move less the cash move "+
              "gives the change before switching. Add the switch gap for the closing basis change. The gap is not a return.","val-note"));
            display("Basis changes",["From","To","Held","After close","Closing basis","Δ held","Δ cash",
              "Δ before switch","Switch gap","Δ closing basis","Coverage"],study.basisMoves);
          }
          if (study.adjusted.length) {
            detail.append(tn("p","Roll comparison v1 · Retrospective through "+study.adjusted[0][0]+
              ". Earlier closes add subsequent roll gaps or multiply by new ÷ old settlement at each roll. "+
              "Both are estimates on the final contract scale. Use raw settlements for basis and lot value.","val-note"));
            display("Back-adjusted settlements",["Session","Held","Raw","Add","Additive","Factor","Ratio adjusted"],study.adjusted);
          } else if (study.chain.length) {
            detail.append(tn("p","Back adjustments require a roll, a declared complete calendar and positive settlements throughout.","val-note"));
          }
          if(study.evidence.length) {
            const controls=tn("div",undefined,"monitor-controls"), ledger=tn("div");
            detail.append(controls,ledger);
            const view=field(controls,"Settlement detail","select");
            view.add(new Option("Selected prices","prices"));
            if(study.revisions.length) view.add(new Option("Settlement revisions","revisions"));
            if(study.matched.length) view.add(new Option("Same-contract changes","changes"));
            function drawLedger() {
              ledger.replaceChildren();
              if(view.value==="revisions") {
                ledger.append(tn("p","Only observations with multiple versions by the cutoff. Each correction is relative to the prior version for that session, in price units.","val-note"));
                display("Settlement revisions",["Session","Type","Instrument","Known UTC","Price","Prior UTC",
                  "Prior price","Correction","Version","Source"],study.revisions,ledger);
              } else if(view.value==="changes") {
                ledger.append(tn("p","Adjacent supplied sessions, same contract and delivery month. Changes exclude switches and use unadjusted settlement prices. See selected prices for sources.","val-note"));
                display("Same-contract changes",["From","To","Contract","Month","Earlier","Later",
                  "Price change","Change / lot","Earlier known UTC","Later known UTC"],study.matched,ledger);
              } else display("Price evidence",["Session","Instrument","Price","Known UTC","Source"],study.evidence,ledger);
            }
            view.onchange=drawLedger;
            drawLedger();
          }
        } catch(e) {detail.replaceChildren(tn("p",e.message,"val-note"));}
      }
      if(ratios.length) {
        output.append(tn("h3","Put / call ratios · filtered selection across all pages"));
        if(ratios.length>size) output.append(pager(ratioOffset,ratios.length,i=>{ratioOffset=i;show();}));
        output.append(terminalTable(["Underlying","MIC","Series","Expiry","Multiplier","Currency","Exercise","Measure","Coverage","Puts","Calls","Put / call","Observed UTC","Source"],
          ratios.slice(ratioOffset,ratioOffset+size).map(r=>[...r.terms,r.metric==="Interest"?"Open interest":r.metric,
            r.count+"/"+r.total,r.puts,r.calls,r.reason||r.ratio.toFixed(4),stamp(r.at),r.source])));
      }
    } catch(e) {output.replaceChildren();status.textContent=e.message;}
  }
  function resetPages() {offset=ratioOffset=0;show();}
  for(const input of [...fields,when]) input.oninput=resetPages;
  function resetFilters() {for(const el of fields) el.value="";resetPages();}
  function clear() {
    version++;
    packet=null;
    file.value="";
    resetFilters();
  }
  file.onchange=async()=>{
    const f=file.files[0];
    clear();
    const id=version;
    if(!f) return;
    try {
      if(f.size>2097152) throw Error();
      const data=JSON.parse(await f.text());
      if(id!==version) return;
      if(!data || typeof data!=="object") throw Error();
      packet=data;
      resetPages();
    } catch {if(id===version) status.textContent="Use a contract JSON object up to 2 MiB.";}
  };
  window.addEventListener("pagehide",clear);
  new MutationObserver(()=>{if($("view-identity").hidden) clear();})
    .observe($("view-identity"),{attributes:true,attributeFilter:["hidden"]});
  bar.append(tb("Clear directory",clear));
  filters.append(tb("Reset filters",resetFilters));
  const help=tn("details");
  help.append(tn("summary","File fields and coverage"),
    tn("p","Use contracts (up to 2,000) with id, underlying, series, venue (MIC), currency, kind, multiplier, listed, expiry, source and known. Dates use YYYY-MM-DD. Supply strike and exercise for Call or Put, delivery month YYYY-MM for Future.","val-note"),
    tn("p","Optional observations need id, source, metric, at and known (UTC seconds ending Z). Quote needs feed (Indicative, OPRA or Other), currency, bid and ask. Supply contract count for Volume or Interest. An omitted measure is unavailable.","val-note"),
    tn("p","Optional futures object · authorized, rights, unit, calendar, complete, version, rule, known and sessions. Each session needs date, hold (after close), prices and cash or null. Each price needs id, value, known UTC and source. Use the underlying ID for cash. Optional price session must match its date. Supply schedule as a separate array of date and hold for strict roll checks. Calendar coverage is user-declared. Only use authorized local settlement records.","val-note"),
    tn("p","Only same-source and same-time measures enter each ratio. Coverage refers to supplied, filtered contracts. Feed labels come from the file. Confirm terms and rights separately. No sentiment or trade indication.","val-note"));
  panel.append(tn("summary","Derivatives · options and futures directory"),
    tn("p","Use an authorized file. This directory stays in the tab and clears when you leave Identity.","val-note"),
    bar,help,filters,status,output);
  $("bulk-match").after(panel);
}

// Search only public, dated reports. No valuation, pooling or conversion of notional into exposure.
function fundDisclosures(packet,through,query="",history=false) {
  const text=v=>typeof v==="string" && v.trim()===v && v.length>0 && v.length<=500;
  const day=v=>text(v) && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0,10)===v;
  const value=v=>v===null || (Number.isFinite(v) && Math.abs(v)<=1e16);
  function check(ok,reason) {if(!ok) throw Error(reason);}
  check(day(through) && Array.isArray(packet) && packet.length>0 && packet.length<=500,"Use a date and 1–500 public reports.");
  const latest=new Map(), seen=new Set(), reports=[];
  let n=0;
  for(const r of packet) {
    check(r?.public===true,"Only publicly released records are supported.");
    check([r.period,r.filed,r.released,r.known].every(day) && r.period<=r.filed && r.filed<=r.released &&
      r.released<=r.known,"Check period, filing, public release and knowledge dates.");
    if(r.known>through) continue;
    check([r.authority,r.fund,r.name,r.series,r.shareClass,r.accession,r.source,r.currency].every(text) &&
      ["EDINET","Open DART","SEC N-PORT","SEC N-MFP","SEC N-CEN"].includes(r.authority) && /^[A-Z]{3}$/.test(r.currency),
      "Supply a filing authority, fund, series, share class, accession, currency and source.");
    check([r.strategy,r.fees,r.risks,r.liquidity,r.leverage].every(v=>v===null || text(v)),
      "Use reported terms or explicit null values.");
    const positive=v=>v===null || value(v) && v>=0;
    if(r.authority==="SEC N-MFP") {
      check(text(r.category) && [r.wamDays,r.walDays,r.assets].every(positive) &&
        (r.wamDays===null || r.walDays===null || r.wamDays<=r.walDays),
        "Verify money market category, assets, WAM and WAL in days.");
    }
    if(r.authority==="SEC N-CEN") {
      check(text(r.structure) && r.holdings===null && Array.isArray(r.providers) && r.providers.length<=100 &&
        r.providers.every(x=>text(x?.role) && text(x.name) && text(x.source)),
        "Supply census structure and cited service providers separately from holdings.");
    }
    if(r.flows!==undefined) {
      const f=r.flows;
      check(r.authority==="SEC N-PORT" && [f?.netAssets,f?.shares,f?.subscriptions,f?.redemptions].every(positive) &&
        (f.returnPct===null || Number.isFinite(f.returnPct) && f.returnPct>=-100 && f.returnPct<=10000) &&
        (f.from===null || day(f.from) && f.from<r.period) && text(f.basis) &&
        ["Class","Series"].includes(f.scope) && typeof f.comparable==="boolean",
        "Check N-PORT asset scope, opening date, cash activity, total return and comparability.");
    }
    const key=JSON.stringify([r.authority,r.fund,r.series,r.shareClass,r.period]);
    const version=JSON.stringify([key,r.accession]), stamp=JSON.stringify([key,r.filed]);
    check(!seen.has(version) && !seen.has(stamp),"Resolve duplicate accessions or same-day amendments before import.");
    seen.add(version); seen.add(stamp);
    check(r.holdings===null || Array.isArray(r.holdings),"Give the holdings array or null.");
    const ids=new Set();
    for(const h of r.holdings??[]) {
      check(++n<=10000 && h?.public===true && [h.id,h.instrument,h.type,h.source].every(text) &&
        !ids.has(h.id) && [h.marketValue,h.notional,h.exposure].every(value),
        "Check public holding flags, distinct row IDs, amounts, sources and the 10,000 line limit.");
      ids.add(h.id);
    }
    if(!latest.has(key) || latest.get(key).filed<r.filed) latest.set(key,r);
    reports.push({r,key,lag:(Date.parse(r.released)-Date.parse(r.period))/86400000});
  }
  function bridge(r) {
    if(!r.flows) return null;
    const f=r.flows,prior=latest.get(JSON.stringify([r.authority,r.fund,r.series,r.shareClass,f.from]));
    const net=f.subscriptions!==null && f.redemptions!==null?f.subscriptions-f.redemptions:null;
    if(!prior?.flows || prior.currency!==r.currency || !f.comparable || prior.flows.scope!==f.scope ||
        prior.flows.basis!==f.basis || prior.flows.netAssets===null || f.netAssets===null ||
        f.returnPct===null || latest.get(JSON.stringify([r.authority,r.fund,r.series,r.shareClass,r.period]))!==r)
      return {net,prior:null,market:null,estimate:null};
    const market=prior.flows.netAssets*f.returnPct/100;
    return {net,prior:prior.accession,market,estimate:f.netAssets-prior.flows.netAssets-market};
  }
  const q=query.trim().toLowerCase();
  return reports.filter(({r,key})=>(history || latest.get(key)===r) &&
    [r.authority,r.fund,r.series,r.name,r.shareClass,r.accession].some(v=>v.toLowerCase().includes(q)))
    .map(({r,key,lag})=>({r,lag,current:latest.get(key)===r,bridge:bridge(r)}))
    .sort((a,b)=>b.r.period.localeCompare(a.r.period) || b.r.filed.localeCompare(a.r.filed));
}

function initFundDisclosures() {
  if($("fund-disclosures")) return;
  const panel=tn("details",undefined,"health-section"), bar=tn("div",undefined,"monitor-controls");
  panel.id="fund-disclosures";
  const output=tn("div"), status=tn("p","","val-note"), file=tn("input"), cutoff=tn("input"),
    search=tn("input"), history=tn("input"), select=tn("select");
  status.setAttribute("role","status");
  file.type="file"; file.accept=".json"; search.type="search"; history.type="checkbox";
  cutoff.type="date";
  cutoff.value=cutoff.max=new Date(Date.parse(report.as_of)-(report.sec_issuers?86400000:0)).toISOString().slice(0,10);
  for (const [name,input] of [["Public fund JSON",file],["Known through",cutoff],["Fund, code or series",search],["Earlier reports",history]]) {
    const label=tn("label",name+" ");
    label.style.marginInlineEnd="0.7em";
    input.setAttribute("aria-label",name);
    label.append(input);bar.append(label);
  }
  select.setAttribute("aria-label","Matching filing");
  select.style.maxWidth="100%";
  let token=0, packet=null, matches=[], offset=0;
  function detail() {
    output.replaceChildren();
    const item=matches[select.selectedIndex];
    if(!item) return;
    const {r,lag,current}=item;
    const records=r.holdings;
    output.append(tn("h3",r.name+" · "+r.fund+" · "+r.series+" · "+r.shareClass),
      terminalTable(["Authority","Accession","Period","Filed","Public","Known","Public lag · days","Version","Source"],
        [[r.authority,r.accession,r.period,r.filed,r.released,r.known,lag,current?"Latest for period":"Earlier",r.source]]),
      terminalTable(["Strategy","Fees","Risks","Liquidity","Leverage"],[[r.strategy,r.fees,r.risks,r.liquidity,r.leverage]]));
    const amount=v=>v===null?null:v.toLocaleString("en-US",{maximumFractionDigits:6});
    if(r.authority==="SEC N-CEN") {
      output.append(tn("h3","Reported structure · "+r.structure));
      if(r.providers.length) output.append(terminalTable(["Service","Provider","Source"],
        r.providers.map(x=>[x.role,x.name,x.source])));
      else output.append(tn("p","No public provider rows supplied.","val-note"));
      return;
    }
    if(r.authority==="SEC N-MFP") output.append(terminalTable(
      ["Money market category","Reported assets · "+r.currency,"WAM days","WAL days"],
      [[r.category,amount(r.assets),amount(r.wamDays),amount(r.walDays)]]));
    if(item.bridge) {
      const f=r.flows,b=item.bridge;
      output.append(tn("h3","Net asset bridge · "+r.currency+" · "+f.scope+" · "+f.basis),
        terminalTable(["From","Opening filing","Net assets","Shares","Subscriptions","Redemptions","Net cash"],
          [[f.from,b.prior,amount(f.netAssets),amount(f.shares),amount(f.subscriptions),amount(f.redemptions),amount(b.net)]]),
        terminalTable(["Total return %","Return effect","Estimated flow"],
          [[amount(f.returnPct),amount(b.market),amount(b.estimate)]]),
        tn("p","Estimated flow is the change less return on opening assets. Assumes end-period flows. Distributions, mergers and timing can cause discrepancies.","val-note"));
    }
    if(!records?.length) {
      output.append(tn("p",records===null?"Holdings unavailable.":"No holdings supplied. Coverage unknown.","val-note"));
      return;
    }
    const fmt=v=>v===null?null:v.toLocaleString("en-US",{maximumFractionDigits:8});
    output.append(tn("h3","Reported positions · "+r.currency+" · "+(offset+1)+"–"+Math.min(offset+15,records.length)+" of "+records.length),
      terminalTable(["Row","Instrument","Type","Market value","Notional","Reported exposure","Source"],
        records.slice(offset,offset+15).map(h=>[h.id,h.instrument,h.type,fmt(h.marketValue),fmt(h.notional),fmt(h.exposure),h.source])));
    if(offset) output.append(tb("Previous holdings",()=>{offset-=15;detail();}));
    if(offset+15<records.length) output.append(tb("More holdings",()=>{offset+=15;detail();}));
  }
  function refresh() {
    matches=[];offset=0;output.replaceChildren();select.replaceChildren();select.hidden=true;status.textContent="";
    if(!packet) return;
    try {
      if(!cutoff.validity.valid || !cutoff.value) throw Error("Choose a date through "+cutoff.max+".");
      matches=fundDisclosures(packet,cutoff.value,search.value,history.checked);
      status.textContent=matches.length+" matching public reports · "+cutoff.value;
      for(const {r} of matches) select.add(new Option([r.authority,r.fund,r.name,r.series,r.shareClass,r.period,r.accession].join(" · ")));
      select.hidden=!matches.length;detail();
    } catch(e) {status.textContent=e.message;}
  }
  function clear() {token++;packet=null;file.value="";search.value="";history.checked=false;refresh();}
  file.onchange=async()=>{
    const item=file.files[0];
    clear();
    const seq=token;
    if(!item) return;
    try {
      if(item.size>5000000) throw Error();
      const data=JSON.parse(await item.text());
      if(seq!==token) return;
      if(!Array.isArray(data)) throw Error();
      packet=data;refresh();
    } catch {if(seq===token) status.textContent="Use a public report array up to 5 MB.";}
  };
  cutoff.oninput=search.oninput=history.onchange=refresh;
  select.onchange=()=>{offset=0;detail();};
  window.addEventListener("pagehide",clear);
  new MutationObserver(()=>{if($("view-identity").hidden) clear();})
    .observe($("view-identity"),{attributes:true,attributeFilter:["hidden"]});
  bar.append(tb("Clear fund file",clear));
  const help=tn("details");
  help.append(tn("summary","Public extract fields"),
    tn("p","Supply an array with public true, authority (EDINET, Open DART, SEC N-PORT, SEC N-CEN or SEC N-MFP), fund, name, series, shareClass, accession, source, currency, period, filed, released and known. Give strategy, fees, risks, liquidity, leverage and holdings, using null if unavailable.","val-note"),
    tn("p","SEC N-MFP · category, assets, wamDays and walDays. SEC N-CEN · structure, holdings null and providers with role, name and source. SEC N-PORT optional flows · scope (Class or Series), basis, from (prior period or null), comparable flag, netAssets, shares, subscriptions, redemptions and returnPct. Use null for missing amounts.","val-note"),
    tn("p","Each holding needs public true, id, instrument, type, marketValue, notional, exposure and source. Supply only authorized public values in the report currency. Keep missing amounts null.","val-note"));
  panel.append(tn("summary","Fund disclosures · public reports and holdings"),
    tn("p","Private file review. Check disclosure and reuse rights first. Reported notional, market value and exposure stay separate. No current NAV.","val-note"),
    bar,help,status,select,output);
  $("derivative-contracts").after(panel);
  clear();
}

// The schedule is declared before its first session. A roll at settlement
// earns the outgoing contract's move, never the cross-contract price jump.
function futuresCurve(packet,cutoff) {
  const f=packet.futures;
  const text=x=>typeof x==="string" && x.trim()===x && x.length>0 && x.length<=180;
  const utc=x=>text(x) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(x) &&
    Number.isFinite(Date.parse(x)) && new Date(x).toISOString()===x.slice(0,-1)+".000Z";
  const day=x=>text(x) && utc(x+"T00:00:00Z");
  const empty=note=>({note,curve:[],chain:[],adjusted:[],basisMoves:[],evidence:[],revisions:[],matched:[]});
  function check(ok,msg) {if(!ok) throw Error(msg);}
  if(f?.authorized!==true || !text(f.rights)) return empty("Settlement analysis unavailable · verify private price rights.");
  check(utc(cutoff) && utc(f.known),"Check UTC dates for the schedule and cutoff.");
  if(f.known>cutoff) return empty("No eligible schedule at this cutoff.");
  check([f.unit,f.calendar,f.version,f.rule].every(text) && typeof f.complete==="boolean" &&
    Array.isArray(f.sessions) && f.sessions.length>0 && f.sessions.length<=2500,
    "Supply schedule version, rule, price unit, calendar, completeness and 1–2,500 sessions.");
  const contracts=new Map(derivativeDirectory(packet,cutoff,{kind:"Future"}).rows.map(c=>[c.id,c]));
  // A separate dated plan can catch omitted sessions or an early contract
  // switch. The free-text rule by itself cannot verify an exchange calendar.
  const plan=[];
  if (f.schedule!==undefined) {
    check(Array.isArray(f.schedule) && f.schedule.length>0 && f.schedule.length<=2500,"Check schedule size.");
    for(const item of f.schedule) {
      check(day(item?.date),"Check schedule dates.");
      if(item.date>cutoff.slice(0,10)) continue;
      check(text(item.hold) && item.date>f.known.slice(0,10) && (!plan.length || plan.at(-1).date<item.date),
        "Order the declared schedule and supply each closing holding.");
      plan.push(item);
    }
  }
  const chain=[],evidence=[],basisMoves=[],revisions=[],matched=[],rolls=new Map();
  let previous=null,last=null,basis=null,count=0,level=f.complete?100:null;
  const days=new Set();
  for(const s of f.sessions) {
    check(day(s?.date),"Supply ISO session dates.");
    if(s.date>cutoff.slice(0,10)) continue;
    check(!days.has(s.date),"Supply distinct ISO session dates.");
    if(f.schedule!==undefined) {
      const planned=plan[days.size];
      check(planned?.date===s.date && planned.hold===s.hold,"Session date or closing holding differs from the declared schedule.");
    }
    days.add(s.date);
    check((!previous || s.date>previous.date) && f.known.slice(0,10)<s.date,
      "Order sessions after the predeclared schedule date.");
    function contract(id) {
      const c=contracts.get(id);
      check(c && c.listed<=s.date && s.date<=c.expiry && c.known.slice(0,10)<=s.date,
        "Check futures contract identity, known terms and trading dates.");
      const key=JSON.stringify([c.underlying,c.series,c.currency,c.venue,c.multiplier]);
      if(basis===null) basis=key;
      check(basis===key,"Use one comparable futures series, venue, currency and multiplier.");
      return c;
    }
    const held=contract(s.hold);
    check(Array.isArray(s.prices) && s.prices.length<=250,"Supply up to 250 settlement records per session.");
    const prices=new Map(),versions=new Map(),seen=new Set();
    function observation(o,cash) {
      check(++count<=10000 && utc(o?.known),"Use at most 10,000 timestamped prices.");
      if(o.known>cutoff) return;
      const id=cash?null:o.id;
      check(o.session===undefined || o.session===s.date,"Price belongs to a different trading session.");
      if(cash) check(o.id===held.underlying,"Match cash to the underlying.");
      else check(contract(id).known<=o.known,"Settlement predates the supplied contract terms.");
      const key=JSON.stringify([id,o.known]);
      check(!seen.has(key) && o.known.slice(0,10)>=s.date && text(o.source) &&
        Number.isFinite(o.value) && Math.abs(o.value)<=1e10 &&
        (o.currency===undefined || o.currency===held.currency) && (o.unit===undefined || o.unit===f.unit),
        "Check duplicate timestamps, source, price, currency and unit.");
      seen.add(key);
      if(!versions.has(id)) versions.set(id,[]);
      versions.get(id).push(o);
    }
    for(const o of s.prices) observation(o,false);
    if(Array.isArray(s.cash)) {
      check(s.cash.length>0 && s.cash.length<=250,"Use null or 1–250 cash observations per session.");
      for(const o of s.cash) observation(o,true);
    } else if(s.cash!==null) observation(s.cash,true);
    // Select and audit the very same eligible versions. Keep cash and futures
    // in distinct groups even if an instrument ID matches its underlying.
    for(const [id,rows] of versions) {
      rows.sort((a,b)=>a.known<b.known?-1:1);
      const selected=rows.at(-1);
      prices.set(id,selected);
      if(rows.length>1) rows.forEach((o,i)=>{
        const prior=rows[i-1];
        revisions.push([s.date,id===null?"Cash":"Future",o.id,o.known,o.value,
          prior?.known??null,prior?.value??null,prior?o.value-prior.value:null,
          o===selected?"Selected":"Superseded",o.source]);
      });
      const earlier=id===null?null:last?.prices.get(id);
      if(f.complete && earlier) {
        const c=contracts.get(id), change=selected.value-earlier.value;
        matched.push([last.date,s.date,id,c.month,earlier.value,selected.value,change,
          change*c.multiplier,earlier.known,selected.known]);
      }
    }
    const spot=prices.get(null),cash=spot?.value??null;
    prices.delete(null);
    const closing=prices.get(held.id)?.value??null;
    const earned=previous?.held??held;
    const roll=earned.id!==held.id;
    if(roll) {
      contract(earned.id);
      check(earned.expiry<held.expiry && earned.month<held.month,"A roll requires a later delivery and expiry.");
    }
    const incoming=prices.get(earned.id)?.value??null;
    const gap=roll && closing!==null && incoming!==null?closing-incoming:null;
    if(roll) rolls.set(s.date,{oldPrice:incoming,newPrice:closing});
    // Compare the contract actually held overnight, before switching at the close.
    // Absolute differences remain meaningful at a zero or negative settlement.
    const closingBasis=closing!==null && cash!==null?closing-cash:null;
    if(previous) {
      const status=!f.complete?"Unverified calendar":
        previous.closing===null || incoming===null || closing===null?"Missing settlement":
        previous.cash===null || cash===null?"Missing cash":roll?"Roll at close":"Matched";
      const matched=f.complete && previous.closing!==null && incoming!==null && closing!==null &&
        previous.cash!==null && cash!==null;
      const futureMove=matched?incoming-previous.closing:null;
      const cashMove=matched?cash-previous.cash:null;
      basisMoves.push([previous.date,s.date,earned.id,held.id,closingBasis,futureMove,cashMove,
        matched?futureMove-cashMove:null,matched?(roll?gap:0):null,
        matched?closingBasis-(previous.closing-previous.cash):null,status]);
    }
    let reason="",move=null;
    if(!f.complete) reason="Unverified calendar";
    else if(incoming===null || closing===null) reason="Missing settlement";
    else if(incoming<=0 || closing<=0) reason="Nonpositive price";
    else if(level===null) reason="Earlier gap";
    else if(previous) {
      move=incoming/previous.closing-1;
      level*=1+move;
      check(Number.isFinite(level) && level>0 && Number.isFinite(move*100),"Return chain out of range.");
    }
    if(reason) level=null;
    chain.push([s.date,previous?earned.id:null,held.id,closing,gap,cash,move===null?null:move*100,level,
      reason || (roll?"Roll at close":previous?"Matched":"Base")]);
    for(const o of prices.values()) evidence.push([s.date,o.id,o.value,o.known,o.source]);
    if(spot) evidence.push([s.date,"Cash · "+spot.id,cash,spot.known,spot.source]);
    last={prices,cash,held,date:s.date};
    previous={held,date:s.date,closing,cash};
  }
  if(f.schedule!==undefined) check(plan.length===days.size,"Missing session from the declared schedule.");
  if(!last) return empty("No sessions through the cutoff.");
  const curve=[];
  let near=null;
  for(const c of contracts.values()) {
    if(c.listed>last.date || c.expiry<last.date || c.known.slice(0,10)>last.date ||
      JSON.stringify([c.underlying,c.series,c.currency,c.venue,c.multiplier])!==basis) continue;
    const o=last.prices.get(c.id),v=o?.value??null;
    const days=near?(Date.parse(c.expiry)-Date.parse(near.expiry))/86400000:0;
    const spread=v!==null && near && near.price!==null?v-near.price:null;
    const slope=spread!==null && near.price>0 && v>0 && days>0?100*spread/near.price*365/days:null;
    check(slope===null || Number.isFinite(slope),"Curve slope out of range.");
    curve.push([c.id,c.month,c.expiry,c.multiplier,v,v!==null?v*c.multiplier:null,
      v!==null && last.cash!==null?v-last.cash:null,spread,slope,o?.known,o?.source]);
    near={price:v,expiry:c.expiry};
  }
  // At a switch the closing holding already uses the new contract. Apply
  // its gap and factor only to earlier closes. Never bridge a broken chain.
  const adjusted=[];
  if (level!==null && rolls.size) {
    let shift=0, factor=1;
    for (let i=chain.length-1;i>=0;i--) {
      const [date,,id,close]=chain[i], scaled=close*factor;
      check(Number.isFinite(scaled) && scaled>0 && Number.isFinite(close+shift),"Roll adjustment out of range.");
      adjusted.push([date,id,close,shift,close+shift,factor,scaled]);
      const roll=rolls.get(date);
      if (roll) {
        shift+=roll.newPrice-roll.oldPrice;
        factor*=roll.newPrice/roll.oldPrice;
      }
    }
  }
  return {curve,chain:chain.reverse(),adjusted,basisMoves:basisMoves.reverse(),evidence:evidence.reverse(),
    revisions:revisions.reverse(),matched:matched.reverse(),
    note:[last.held.underlying,last.held.venue,last.held.currency+" / "+f.unit,last.date,f.calendar,
      "Schedule "+f.version,f.rule,f.known,f.rights,
      f.schedule?"Matched supplied plan":"User-declared sessions · no separate plan","Simple annualized adjacent slope. Index starts at 100. No fees or collateral interest."].join(" · ")};
}

// Read the existing openfigi_pilot.normalize format without touching live mapping,
// listing resolution, browser storage or the offline confirmation ledger.
async function identifierSnapshot(data) {
  function requireField(ok) {
    if (!ok) throw Error("Invalid OpenFIGI snapshot. Check scope, caps, dates, order and receipt IDs.");
  }
  const hex = value => typeof value==="string" && /^[a-f0-9]{64}$/.test(value);
  async function digest(...parts) {
    const bytes = new TextEncoder().encode(parts.join("\0"));
    const result = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(result), b=>b.toString(16).padStart(2,"0")).join("");
  }
  requireField(data?.format==="yelsky-openfigi-candidates-v1" && data.source==="OpenFIGI v3 mapping" &&
    data.source_url==="https://www.openfigi.com/api/documentation" &&
    data.terms_url==="https://www.openfigi.com/docs/terms-of-service" &&
    hex(data.request_sha256) && hex(data.response_sha256) && hex(data.snapshot_id) &&
    typeof data.retrieved_at==="string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(data.retrieved_at) &&
    Number.isFinite(Date.parse(data.retrieved_at)) &&
    new Date(data.retrieved_at).toISOString().slice(0,19)===data.retrieved_at.slice(0,19) &&
    Array.isArray(data.jobs) && data.jobs.length===data.job_count && data.job_count>0 && data.job_count<=10);
  const id = await digest(data.response_sha256,data.request_sha256,data.retrieved_at);
  requireField(data.snapshot_id===id);
  const figi = value=>typeof value==="string" && /^[A-Z0-9]{12}$/.test(value);
  const jobs=[], roles=new Map(), receipts=[];
  let missingParents=0;
  for (const [index,job] of data.jobs.entries()) {
    requireField(job?.job_index===index && ["TICKER","ID_ISIN"].includes(job.id_type) &&
      typeof job.id_value==="string" && typeof job.scope==="string" &&
      Array.isArray(job.candidates) && job.candidates.length<=200 &&
      ["matched","warning","error"].includes(job.outcome) &&
      (job.outcome==="matched")===(job.candidates.length>0));
    const isin=job.id_type==="ID_ISIN", value=job.id_value.toUpperCase();
    requireField(isin ? /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(value) : /^[A-Z0-9][A-Z0-9. /-]{0,31}$/.test(value));
    requireField((isin && job.scope_type==="" && job.scope==="") ||
      (job.scope_type==="exchCode" && /^[A-Z0-9]{1,12}$/.test(job.scope)) ||
      (job.scope_type==="micCode" && /^[A-Z0-9]{4}$/.test(job.scope)));
    const scope=job.scope_type ? job.scope_type+" "+job.scope : "Unscoped";
    const outcome=job.outcome==="error"?"Provider error":job.outcome==="warning"?
      (job.message==="No identifier found."?"No match":"Provider warning"):
      job.candidates.length>1?"Ambiguous":"One candidate";
    const candidates=[];
    for (const [i,item] of job.candidates.entries()) {
      requireField(item?.result_index===i && hex(item.candidate_id) && figi(item.figi) &&
        (item.composite_figi==null || figi(item.composite_figi)) &&
        (item.share_class_figi==null || figi(item.share_class_figi)));
      const {figi:instrument,composite_figi:composite,share_class_figi:shareClass}=item;
      receipts.push({index,i,instrument,expected:item.candidate_id});
      if (!roles.has(instrument)) roles.set(instrument,{composites:new Set(),classes:new Set()});
      const parents=roles.get(instrument);
      if (composite) parents.composites.add(composite);
      if (shareClass) parents.classes.add(shareClass);
      if (!shareClass || !composite) missingParents++;
      candidates.push({instrument,composite,shareClass});
    }
    jobs.push({index,type:job.id_type,value,scope,outcome,candidates});
  }
  requireField(receipts.length===data.candidate_count);
  await Promise.all(receipts.map(async r=>requireField(await digest(id,r.index,r.i,r.instrument)===r.expected)));
  const conflicts=new Set();
  for (const [instrument,p] of roles)
    if (p.composites.size>1 || p.classes.size>1) conflicts.add(instrument);
  return {id,when:data.retrieved_at,jobs,conflicts,missingParents};
}

// Directory evidence is a snapshot. A CIK is a registrant, not a security key.
// Do not collapse duplicate rows or transfer an instrument code across venues.
function secIdentifierReview(rows,raw) {
  if(typeof raw!=="string" || raw.length>100 || !Array.isArray(rows)) return null;
  const parts=raw.trim().toUpperCase().split("@").map(s=>s.trim());
  const [key,venue]=parts;
  if(parts.length>2 || (parts.length===2 && !/^[A-Z0-9][A-Z0-9 .&/-]{0,49}$/.test(venue))) return null;
  const id=key.match(/^(?:CIK(?:\s*:\s*|\s+))?(\d{1,10})$/);
  const cik=id && Number(id[1])>0?id[1].padStart(10,"0"):null;
  const ticker=!cik && key.match(/^(?:TICKER(?:\s*:\s*|\s+))?([A-Z][A-Z0-9.-]{0,14})$/)?.[1];
  if(!cik && !ticker) return null;
  const matches=[],issuers=new Set();
  let invalid=0;
  for(const row of rows) {
    if(!row || (cik?row.cik!==cik:row.ticker!==ticker)) continue;
    if(typeof row.cik!=="string" || !/^\d{10}$/.test(row.cik) || Number(row.cik)===0 ||
        typeof row.ticker!=="string" || !/^[A-Z][A-Z0-9.-]{0,14}$/.test(row.ticker)) {
      invalid++;
      continue;
    }
    const exchange=typeof row.exchange==="string"?row.exchange.trim():"";
    if(venue && exchange.toUpperCase()!==venue) continue;
    issuers.add(row.cik);
    matches.push({cik:row.cik,ticker:row.ticker,exchange:exchange||"—",
      name:typeof row.name==="string" && row.name.trim()?row.name.trim():"—",
      issuer:"https://www.sec.gov/edgar/browse/?CIK="+row.cik});
  }
  return {cik,ticker:ticker||null,venue:venue||null,matches,issuers:issuers.size,invalid};
}

// Filing-specific historical evidence. The issuers, forms and venues here come
// from the cover pages and ADS ratio sections, never from a ticker coincidence.
function adxnEvidence(cutoff,reportBefore) {
  if(typeof reportBefore!=="string" || !/^\d{4}-\d\d-\d\d$/.test(reportBefore) ||
     !Number.isFinite(Date.parse(reportBefore)) || new Date(reportBefore).toISOString().slice(0,10)!==reportBefore) return [];
  if(typeof cutoff!=="string" || !/^\d{4}-\d\d-\d\d$/.test(cutoff) ||
    !Number.isFinite(Date.parse(cutoff)) || new Date(cutoff).toISOString().slice(0,10)!==cutoff) return [];
  return [
    ["2023-10-23","424B3","0001104659-23-110607","tm2328899-1_424b3.htm","ADS Ratio Change"],
    ["2026-05-15","20-F","0001104659-26-062447","adxn-20251231x20f.htm","ADS trading history"]
  ].filter(([filed])=>filed<=cutoff && filed<reportBefore).map(([filed,form,accession,doc,section])=>{
    const root="https://www.sec.gov/Archives/edgar/data/1574232/"+accession.replaceAll("-","")+"/";
    return {filed,form,accession,section,document:root+doc,index:root+accession+"-index.htm",
      effective:"2023-10-23",previous:6,ordinary:120,oldADS:20};
  });
}

function addexDisclosure(panel) {
  const filings=adxnEvidence(report.as_of,report.as_of);
  if(!filings.length) return ()=>{};
  const group=tn("section",undefined,"health-section"),output=tn("div"),cutoff=tn("input");
  group.id="ads-filing-review";
  cutoff.type="date";
  cutoff.max=report.as_of;
  cutoff.setAttribute("aria-label","ADS evidence known through");
  function source(label,url) {
    const a=tn("a",label);
    a.href=url;
    a.target="_blank";
    a.rel="noopener noreferrer";
    return a;
  }
  function render() {
    output.replaceChildren();
    const receipts=cutoff.value<=report.as_of?adxnEvidence(cutoff.value,report.as_of):[];
    if(!receipts.length) {
      output.append(tn("p","No eligible ratio filing for this date. Report cutoff "+report.as_of+"."));
      return;
    }
    const change=receipts[0];
    output.append(tn("p","Addex Therapeutics Ltd · CIK 0001574232 · Historical disclosure only. "+
      "The two ADXN listings have different units. No price, FIGI or current listing inference.","val-note"),
      terminalTable(["Venue in filing","Symbol","Instrument","Unit at "+change.effective],[
        ["Nasdaq Capital Market","ADXN","American depositary share",change.ordinary+" ordinary shares"],
        ["SIX Swiss Exchange","ADXN","Ordinary share","1 ordinary share"]
      ]),
      tn("p","Effective "+change.effective+" · "+change.previous+" → "+change.ordinary+
        " ordinary shares per ADS. One new ADS replaced "+change.oldADS+
        " old ADSs. Fractional entitlements were sold for cash."),
      terminalTable(["Filed","Form","Issuer evidence","SEC filing index"],
        receipts.map(r=>[r.filed,r.form,source(r.section,r.document),source(r.accession,r.index)])));
    if(receipts.length===2) output.append(tn("p","The 20-F dates the prior six-share ratio from 2020-01-29 through 2023-10-22.","val-note"));
  }
  const toggle=tb("ADXN · Depositary shares and ordinary shares",()=>{
    group.hidden=!group.hidden;
    toggle.setAttribute("aria-expanded",String(!group.hidden));
    if(group.hidden) output.replaceChildren();
    else render();
  });
  toggle.setAttribute("aria-controls",group.id);
  const reset=()=>{
    group.hidden=true;
    toggle.setAttribute("aria-expanded","false");
    cutoff.value=report.as_of;
    output.replaceChildren();
  };
  const label=tn("label","Known through ");
  label.append(cutoff);
  cutoff.oninput=render;
  group.append(label,tn("span"," · SEC filings before "+report.as_of),output);
  panel.append(toggle,group);
  reset();
  return reset;
}

// Standalone SEC cover-page evidence. This can return a historical document
// for an issuer outside the packaged screening universe. It cannot create a
// directory row, establish a legal listing interval or convert a share count.
function adsAnnualDisclosures(request,through,reportBefore) {
  const day=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  if(!request||!day(through)||!day(reportBefore)||through>reportBefore) return [];
  const {cik,ticker,venue}=request;
  if((!cik&&!ticker)||(venue && venue!=="NASDAQ")) return [];
  const out=[];
  for(const [issuer,symbol,name,count,filings] of [
    ["0001973239","ARM","Arm Holdings plc",1,[
      ["2026-03-31","2026-05-26","16:35:23","0001973239-26-000097","arm-20260331.htm",1064055252],
      ["2025-03-31","2025-05-28","16:11:09","0001973239-25-000016","arm-20250331.htm",1056513738]
    ]],
    ["0001574232","ADXN","Addex Therapeutics Ltd",120,[
      ["2025-12-31","2026-05-15","16:00:46","0001104659-26-062447","adxn-20251231x20f.htm",147831814],
      ["2024-12-31","2025-05-15","16:01:57","0001104659-25-049380","adxn-20241231x20f.htm",128292969]
    ]]
  ]) {
    if((cik&&cik!==issuer)||(ticker&&ticker!==symbol)) continue;
    // A recycled or ambiguous ticker cannot select a different registrant.
    if(!cik && request.matches?.some(row=>row.cik!==issuer)) continue;
    for(const [period,filed,time,accession,path,ordinaryOutstanding] of filings) {
      if(filed>through||filed>=reportBefore) continue;
      const url="https://www.sec.gov/Archives/edgar/data/"+Number(issuer)+"/"+accession.replaceAll("-","")+"/";
      out.push({cik:issuer,ticker:symbol,issuer:name,exchange:"Nasdaq",instrument:"American depositary share",
        ordinaryPerADS:count,ordinaryOutstanding,period,filed,accepted:filed+" "+time+" ET",accession,
        document:url+path,index:url+accession+"-index.htm"});
    }
  }
  return out;
}

function adsEvidenceExport(rows,through,reportBefore) {
  return [["issuer","registrant_cik","ticker_in_filing","exchange_in_filing","instrument","ordinary_shares_per_ads",
    "ordinary_shares_outstanding","ordinary_as_of","form","filed","accepted_et","accession","sec_index","original",
    "known_through","report_before"],
    ...rows.map(r=>[r.issuer,r.cik,r.ticker,r.exchange,r.instrument,r.ordinaryPerADS,r.ordinaryOutstanding,
      r.period,"20-F",r.filed,r.accepted,r.accession,r.index,r.document,through,reportBefore])];
}

function issuerAdsEvidence(parent,request) {
  const before=report.as_of;
  if(!adsAnnualDisclosures(request,before,before).length) return;
  const area=tn("section",undefined,"health-section"),label=tn("label","Filed through "),cutoff=tn("input");
  const result=tn("div"),status=tn("p",undefined,"val-note");
  area.id="ads-annual-evidence";
  cutoff.type="date";
  cutoff.max=before;
  cutoff.value=before;
  cutoff.setAttribute("aria-label","Annual ADS filings through");
  label.append(cutoff);
  status.setAttribute("role","status");
  function render() {
    const chosen=cutoff.value, rows=adsAnnualDisclosures(request,chosen,before);
    result.replaceChildren();
    if(!rows.length) {
      status.textContent="No eligible annual filing in the reviewed selection. Check the date and report cutoff.";
      return;
    }
    const first=rows[0];
    status.textContent=first.issuer+" · CIK "+first.cik+" · "+first.exchange+" "+first.ticker+
      " · American depositary shares (ADS). The registered ordinary shares were not separately traded on Nasdaq.";
    const table=terminalTable(["Ordinary shares as of","Ordinary shares outstanding","Ordinary per ADS",
      "Accepted (ET)","20-F cover","SEC filing index"],rows.map(r=>[
      r.period,r.ordinaryOutstanding.toLocaleString("en-US"),String(r.ordinaryPerADS),r.accepted.slice(0,-3),
      connectedLink("Original ↗",r.document),connectedLink(r.accession,r.index)]));
    for(const cell of table.querySelectorAll("tr>:nth-child(2),tr>:nth-child(3)")) {
      cell.classList.add("numeric");
      cell.style.textAlign="right";
    }
    table.setAttribute("aria-label","Ordinary shares and depositary units");
    table.setAttribute("role","region");
    table.tabIndex=0;
    const csv=tb("Export 20-F evidence",()=>{
      if(parent.isConnected && csv.isConnected && cutoff.value===chosen && report.as_of===before)
        terminalCSV(adsEvidenceExport(rows,chosen,before),first.ticker+"-filing-units-"+chosen+".csv");
    });
    result.append(table,csv,tn("p","The count is for all outstanding ordinary shares. "+
      "ADSs outstanding are not derived. Historical filings do not establish current eligibility, price or FIGI.","val-note"));
  }
  cutoff.oninput=render;
  area.append(tn("h3","Separate 20-F evidence"),label,tn("span"," · Filings before "+before),status,result);
  parent.append(area);
  render();
}

function issuerLookup(panel) {
  const form=tn("form",undefined,"monitor-controls"), input=tn("input");
  const state=tn("p",undefined,"val-note"), table=tn("div");
  state.setAttribute("role","status");
  input.type="search";
  input.maxLength=100;
  input.autocomplete="off";
  input.setAttribute("aria-label","SEC ticker or CIK");
  input.placeholder="Ticker, CIK or ticker@venue";
  const submit=tn("button","Search SEC","btn secondary");
  submit.type="submit";
  const reset=()=>{
    table.replaceChildren();
    state.textContent="SEC snapshot · "+report.as_of+" · Exact ticker or issuer CIK. Add @venue to match the displayed venue. Search stays in this tab. Try ARM or ADXN for separate 20-F evidence.";
  };
  function preview(symbol) {
    const batch=$("bulk-match"), column=batch.querySelector("textarea");
    batch.open=true;
    if (column.value) {
      state.textContent="Existing batch preserved. Clear it before previewing another ticker.";
    } else {
      column.value="ticker\n"+symbol;
      column.dispatchEvent(new Event("input"));
      batch.querySelector("[data-preview]").click();
    }
    column.focus();
  }
  form.onsubmit=e=>{
    e.preventDefault();
    reset();
    const review=secIdentifierReview(report.rows,input.value);
    if(!review) {
      state.textContent="Enter a ticker or a positive CIK of up to ten digits. Use one exact @venue if needed.";
      return;
    }
    const {matches:rows,invalid,issuers}=review;
    const outcome=rows.length===1?"1 listing match.":rows.length?
      rows.length+" listing matches. Ambiguous · "+issuers+" distinct registrant"+(issuers===1?"":"s")+". No automatic selection.":
      "No match in this snapshot.";
    state.textContent="SEC snapshot · "+report.as_of+" · "+outcome+
      (invalid?" Excluded "+invalid+" invalid records.":"");
    if(!rows.length) {
      issuerAdsEvidence(table,review);
      return;
    }
    table.append(terminalTable(["Ticker","Listing name","Venue","Registrant CIK","OpenFIGI"],rows.map(r=>{
      const link=tn("a",r.cik);
      link.href=r.issuer;
      link.target="_blank";
      link.rel="noopener noreferrer";
      return [r.ticker,r.name,r.exchange,link,/^[A-Z][A-Z0-9.]{0,11}$/.test(r.ticker)?
        tb("Preview "+r.ticker,()=>preview(r.ticker)):"Unsupported ticker"];
    })),tn("p","SEC issuer directory · "+report.as_of+" report cutoff. This is a listing association. "+
      "The listing start date, share class, depositary ratio and FIGI are not inferred. "+
      "Preview copies only the ticker into a local batch. Confirm the venue before any separate authorized lookup.","val-note"));
    issuerAdsEvidence(table,review);
  };
  input.oninput=reset;
  const clear=()=>{input.value="";reset();};
  form.append(input,submit,tb("Clear search",clear));
  panel.append(form,state,table);
  clear();
  return clear;
}

// OpenFIGI FAQ, "How is the FIGI check digit calculated?" Check each
// character's product separately. A valid check digit cannot prove assignment.
function publicFigiField(raw) {
  const issue="Use a 12-character FIGI with no vowels or internal spaces.";
  if(typeof raw!=="string" || raw.length>64 || /[^ A-Za-z0-9]/.test(raw)) return {issue};
  const id=raw.trim().toUpperCase();
  if(!id) return {id:null};
  if(!/^[BCDFGHJKLMNPQRSTVWXYZ]{2}G[BCDFGHJKLMNPQRSTVWXYZ0-9]{8}\d$/.test(id)) return {issue};
  if(!/^(BB|KK)G/.test(id)) return {issue:"Provider prefix outside the BB and KK review."};
  let sum=0;
  for(let i=0;i<11;i++) {
    const product=parseInt(id[i],36)*(1+i%2);
    sum+=Math.floor(product/10)+product%10;
  }
  return (sum+Number(id[11]))%10===0 ? {id} : {issue:"Check digit mismatch."};
}

function publicFigiRoles(inputs,through) {
  const roles=["instrument","composite","shareClass"];
  const fields=roles.map(key=>publicFigiField(inputs?.[key]));
  const valid=fields.every(f=>!f.issue);
  const review="2026-12-26";
  const known=typeof through==="string" && /^\d{4}-\d\d-\d\d$/.test(through) &&
    through>=review && Number.isFinite(Date.parse(through)) && new Date(through).toISOString().slice(0,10)===through;
  // Public identifiers only. Example nulls and fields omitted from a
  // registry page have different meanings. Keep the source of each triple.
  const rows=known ? [
    {instrument:"BBG000BLNNH6",composite:"BBG000BLNNH6",shareClass:"BBG001S5S399",example:true,registry:true},
    {instrument:"BBG000NHN466",composite:"BBG000NHN304",shareClass:"BBG001S5S399",example:true},
    {instrument:"BBG000NRMJ71",composite:"BBG000NRMD01",shareClass:"BBG001S5S399",example:true},
    {instrument:"BBG009R4CLR3",composite:null,shareClass:null,example:true},
    {instrument:"BBG0002ZTPD8",composite:"BBG0002ZTPD8",shareClass:null,example:true},
    {instrument:"BBG00W5FR2T5",composite:"BBG00W5FR2T5",shareClass:"BBG00W5FR3L1",registry:true},
    {instrument:"BBG01X4QY3R1",composite:"BBG01X4QY3R1",shareClass:"BBG01X4QY4Q0",registry:true},
    {instrument:"BBG01J1GXZF0",composite:"BBG01J1GXZF0",shareClass:"BBG01J1GY084",registry:true},
    {instrument:"BBG000H4FSM0",registry:true}
  ] : [];
  const matches=valid ? rows.filter(row=>roles.every((key,i)=>!fields[i].id || fields[i].id===row[key])) : [];
  const current=valid && rows.find(row=>row.instrument===fields[0].id);
  const conflicts=current ? roles.filter((key,i)=>fields[i].id && current[key] && fields[i].id!==current[key]) : [];
  return {review:known?review:null,fields,valid,total:rows.length,matches,conflicts};
}

function publicFigiPanel(panel) {
  const group=tn("section",undefined,"health-section"), form=tn("form",undefined,"monitor-controls");
  const state=tn("p",undefined,"val-note"), results=tn("div"), fields={};
  group.id="public-figi-roles";
  state.setAttribute("role","status");
  const labels={instrument:"Instrument",composite:"Composite",shareClass:"Share class"};
  for(const [key,title] of Object.entries(labels)) {
    const label=tn("label",title+" FIGI "), input=tn("input");
    input.setAttribute("aria-label",title+" FIGI");
    input.autocomplete="off";
    input.spellcheck=false;
    input.size=15;
    input.maxLength=64;
    fields[key]=input;
    label.append(input);
    form.append(label," ");
  }
  function show() {
    results.replaceChildren();
    const inputs=Object.fromEntries(Object.entries(fields).map(([key,node])=>[key,node.value]));
    const check=publicFigiRoles(inputs,report.as_of);
    const entered=check.fields.filter(f=>f.id).map(f=>f.id);
    check.fields.forEach((f,i)=>Object.values(fields)[i].setAttribute("aria-invalid",String(!!f.issue)));
    if(!check.valid) {
      state.textContent=check.fields.map((f,i)=>f.issue?Object.values(labels)[i]+" · "+f.issue:"").filter(Boolean).join(" ");
      return;
    }
    const accepted=entered.length===1?"Format and check digit passed. ":entered.length?
      "All "+entered.length+" entered FIGIs passed format and check digit checks. ":"";
    const equal=new Set(entered).size<entered.length?"A FIGI occurs in more than one role. ":"";
    if(!check.review) {
      state.textContent=accepted+equal+"No dated role selection for this report. Format checks only.";
      return;
    }
    const count=check.matches.length+" of "+check.total;
    const status=check.conflicts.length ? "Different value in the selected source for "+
      check.conflicts.map(key=>labels[key].toLowerCase()).join(" and ")+". Check the original. " :
      !check.matches.length ? "No matching roles in this selection. Assignment remains unknown. " :
      entered.length ? count+" records match every entered role. " : check.total+" public records. ";
    state.textContent=accepted+equal+status+"OpenFIGI reviewed "+check.review+". The review date does not establish an effective date.";
    if(!check.matches.length) return;
    const parent=id=>id===null?"Null in example":id??"Not shown";
    const table=terminalTable(["Instrument FIGI","Composite FIGI","Share class FIGI","Source"],
      check.matches.map(row=>{
        const links=tn("span");
        if(row.example) links.append(connectedLink("Example ↗","https://www.openfigi.com/api/documentation"));
        if(row.registry) {
          if(row.example) links.append(" · ");
          links.append(connectedLink("Registry ↗","https://www.openfigi.com/id/"+row.instrument));
        }
        return [row.instrument,parent(row.composite),parent(row.shareClass),links];
      }));
    table.tabIndex=0;
    table.setAttribute("role","region");
    table.setAttribute("aria-label","FIGI roles and sources");
    results.append(table,tn("p","Example links open the public documentation. Registry links open the individual record. "+
        "A null parent or an omitted field cannot establish that a relationship is absent.","val-note"));
    if(table.scrollWidth>table.clientWidth) state.textContent+=" Scroll across for all roles and sources.";
  }
  function empty() {
    state.textContent="";
    results.replaceChildren();
    for(const input of Object.values(fields)) input.removeAttribute("aria-invalid");
  }
  const clear=()=>{
    form.reset();
    empty();
  };
  const toggle=tb("Check FIGI roles",()=>{
    group.hidden=!group.hidden;
    toggle.setAttribute("aria-expanded",String(!group.hidden));
    clear();
    if(!group.hidden) show();
  });
  toggle.setAttribute("aria-controls",group.id);
  const reset=()=>{
    group.hidden=true;
    toggle.setAttribute("aria-expanded","false");
    clear();
  };
  const submit=tn("button","Check identifiers","btn secondary");
  submit.type="submit";
  form.oninput=()=>{empty();state.textContent="Check identifiers to compare the entered roles.";};
  form.onsubmit=e=>{e.preventDefault();show();};
  form.append(submit,tb("Clear FIGI fields",()=>{clear();show();}));
  const note=tn("p","Check one or more public FIGIs locally. Leave unused roles blank. "+
    "No provider request or issuer lookup. A check digit cannot establish assignment, an issuer or an ADR. ","val-note");
  note.append(connectedLink("OpenFIGI format ↗","https://www.openfigi.com/about/faq")," · ",
    connectedLink("Public domain dedication ↗","https://www.openfigi.com/docs/terms-of-service"));
  group.append(note,form,state,results);
  panel.append(toggle,group);
  reset();
  return reset;
}

function initIdentifierDesk() {
  if ($("identifier-desk")) return;
  const panel=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  panel.id="identifier-desk";
  const file=tn("input"), type=tn("select"), query=tn("input"), scope=tn("select"), filter=tn("select");
  const status=tn("p"), results=tn("div"), receipt=tn("p",undefined,"val-note"), pager=tn("div",undefined,"monitor-controls");
  status.setAttribute("role","status");
  file.type="file";
  file.accept=".json";
  query.type="search";
  query.autocomplete="off";
  query.maxLength=32;
  query.placeholder="Exact identifier";
  for (const [name,input] of [["Authorized candidate file",file],["Identifier type",type],
      ["Identifier",query],["Venue scope",scope],["Review queue",filter]]) {
    const label=tn("label",name+" ");
    input.setAttribute("aria-label",name);
    label.append(input);
    controls.append(label);
  }
  type.add(new Option("Ticker","TICKER"));
  type.add(new Option("ISIN","ID_ISIN"));
  for (const option of ["All outcomes","Ambiguous","No match","Provider error","Provider warning","Parent conflict","Missing parent","Flagged"])
    filter.add(new Option(option,option));
  const back=tb("Previous",()=>{page--;draw();}), next=tb("Next",()=>{page++;draw();});
  const count=tn("span"), flagged=new Map(), limit=20;
  let version=0, snapshot, page=0;
  pager.append(back,count,next);
  function reset() {
    version++;
    snapshot=null;
    page=0;
    flagged.clear();
    query.value=file.value="";
    scope.replaceChildren(new Option("All venues",""));
    type.selectedIndex=filter.selectedIndex=0;
    results.replaceChildren();
    receipt.textContent=status.textContent="";
    pager.hidden=true;
  }
  function draw() {
    if (!snapshot) return;
    const {jobs,conflicts,missingParents}=snapshot, wanted=query.value.trim().toUpperCase();
    const visible=jobs.filter(job=>job.type===type.value && (!wanted || job.value===wanted) &&
      (!scope.value || job.scope===scope.value));
    const cells=[];
    for (const job of visible) {
      for (const [i,row] of (job.candidates.length?job.candidates:[null]).entries()) {
        const conflict=row && conflicts.has(row.instrument);
        const missing=row && (!row.composite || !row.shareClass);
        const key=job.index+"/"+i, f=filter.value;
        if (f!=="All outcomes" && f!==job.outcome && !(f==="Parent conflict" && conflict) &&
            !(f==="Missing parent" && missing) && !(f==="Flagged" && flagged.has(key))) continue;
        cells.push({job,row,conflict,missing,key});
      }
    }
    page=Math.max(0,Math.min(page,Math.ceil(cells.length/limit)-1));
    const start=page*limit;
    const lines=cells.slice(start,start+limit).map(({job,row,conflict,missing,key})=>{
      const reason=tn("select");
      reason.setAttribute("aria-label","Review "+key);
      for (const label of ["Unmarked","Check venue","Check parents","Check ADR","Check issuer","Recheck source"])
        reason.add(new Option(label,label));
      reason.value=flagged.get(key)||"Unmarked";
      reason.onchange=()=>{
        if (!reason.selectedIndex) flagged.delete(key);
        else flagged.set(key,reason.value);
        draw();
        (results.querySelector('[aria-label="Review '+key+'"]')||filter).focus({preventScroll:true});
      };
      return [job.index+1, job.value, job.scope, job.outcome, row?.instrument, row?.composite,
        row?.shareClass, [conflict?"Parent conflict":"",missing?"Missing parent":""].filter(Boolean).join(" · ")||"—",reason];
    });
    results.replaceChildren();
    if (lines.length) results.append(terminalTable(["Job","Input","Venue","Outcome","Instrument FIGI",
      "Composite FIGI","Share class FIGI","Evidence gaps","Flag"],lines));
    status.textContent=(visible.length?cells.length+" rows · "+visible.length+" matching jobs":"No such input in this file")+
      " · File totals · "+jobs.filter(j=>j.outcome==="Ambiguous").length+" ambiguous jobs · "+
      jobs.filter(j=>j.outcome==="No match").length+" no match · "+missingParents+" incomplete parents · "+
      conflicts.size+" conflicting instruments · "+flagged.size+" flagged";
    pager.hidden=cells.length<=limit;
    count.textContent=(start+1)+"–"+(start+lines.length)+" of "+cells.length;
    back.disabled=!page;
    next.disabled=start+limit>=cells.length;
  }
  file.onchange=async()=>{
    optional.hidden=false;
    toggle.setAttribute("aria-expanded","true");
    const source=file.files[0];
    reset();
    if (!source) return;
    const token=version;
    status.textContent="Checking local receipt…";
    try {
      if (source.size>2000000) throw Error();
      const packet=JSON.parse(await source.text());
      if (version!==token) return;
      const checked=await identifierSnapshot(packet);
      if (version!==token) return;
      snapshot=checked;
      type.value=snapshot.jobs[0].type;
      for (const value of new Set(snapshot.jobs.map(job=>job.scope))) scope.add(new Option(value,value));
      receipt.textContent="OpenFIGI v3 mapping · Retrieved "+snapshot.when+" · Snapshot "+snapshot.id+
        " · Supplied receipt IDs checked. Original payloads and historical effective dates unverified.";
      receipt.style.overflowWrap="anywhere";
      draw();
    } catch {
      if (version===token) {
        reset();
        status.textContent="Cannot verify this file. Use a sanitized v1 mapping snapshot up to 2 MB from the YELSKY importer.";
      }
    }
  };
  for (const input of [type,scope,filter,query]) input.oninput=()=>{
    if (input===type) {query.value="";scope.selectedIndex=0;}
    page=0;
    draw();
  };
  controls.append(tb("Clear review",reset));
  panel.append(tn("summary","Identifier converter · SEC and OpenFIGI"));
  const clearIssuer=issuerLookup(panel), clearADS=addexDisclosure(panel), clearFigi=publicFigiPanel(panel), optional=tn("div");
  const toggle=tb("Optional OpenFIGI file review",()=>{
    optional.hidden=!optional.hidden;
    toggle.setAttribute("aria-expanded",String(!optional.hidden));
  });
  optional.hidden=true;
  toggle.setAttribute("aria-expanded","false");
  optional.append(tn("p","Review a permitted mapping file locally. Candidates alone establish no issuer, ADR or listing link. Review flags clear on leaving Identity.","val-note"),
    controls,receipt,status,results,pager);
  panel.append(toggle,optional);
  panel.addEventListener("toggle",()=>{if(!panel.open) clearFigi();});
  $("bulk-match").before(panel);
  const leave=()=>{
    reset();
    clearIssuer();
    clearADS();
    clearFigi();
    optional.hidden=true;
    toggle.setAttribute("aria-expanded","false");
  };
  window.addEventListener("pagehide",leave);
  new MutationObserver(()=>{if ($("view-identity").hidden) leave();})
    .observe($("view-identity"),{attributes:true,attributeFilter:["hidden"]});
}

// Structured SEC facts already in this report. Keep the private Brain index,
// extracted text, model values and issuer-level share counts outside this table.
function evidenceFields() {
  // Bounded subset of metrics.TAGS and filing_view, with explicit period families.
  return [
    ["revenue","Revenue","flow","RevenueFromContractWithCustomerExcludingAssessedTax","Revenues","SalesRevenueNet"],
    ["gross_profit","Gross profit","flow","GrossProfit"],
    ["operating_income","Operating income","flow","OperatingIncomeLoss"],
    ["net_income","Net income","flow","NetIncomeLoss"],
    ["research_development","R&D expense","flow","ResearchAndDevelopmentExpense"],
    ["tax_expense","Income tax","flow","IncomeTaxExpenseBenefit"],
    ["operating_cash","Operating cash flow","flow","NetCashProvidedByUsedInOperatingActivities"],
    ["capex","PP&E payments","flow","PaymentsToAcquirePropertyPlantAndEquipment"],
    ["investing_cash","Investing cash flow","flow","NetCashProvidedByUsedInInvestingActivities"],
    ["financing_cash","Financing cash flow","flow","NetCashProvidedByUsedInFinancingActivities"],
    ["assets","Assets","balance","Assets"],
    ["liabilities","Liabilities","balance","Liabilities"],
    ["equity","Stockholders’ equity","balance","StockholdersEquity"],
    ["cash","Cash and equivalents","balance","CashAndCashEquivalentsAtCarryingValue"],
    ["basic_weighted_average_shares","Basic weighted shares","shares","WeightedAverageNumberOfSharesOutstandingBasic"],
    ["diluted_weighted_average_shares","Diluted weighted shares","shares","WeightedAverageNumberOfDilutedSharesOutstanding"]
  ].map(([key,label,family,...tags]) => ({key,label,family,tags}));
}

function evidenceTables(snapshot, input, before, basis, keys) {
  if (!Number.isSafeInteger(snapshot?.sec_issuers) || snapshot.sec_issuers<1 ||
      !Array.isArray(snapshot.rows) || typeof snapshot.snapshot_id!=="string" ||
      !/^[a-f0-9]{64}$/.test(snapshot.snapshot_id)) throw Error("A published SEC snapshot is required.");
  if (!publicFilingDay(before) || !publicFilingDay(snapshot.as_of) || before>snapshot.as_of)
    throw Error("Use a filing cutoff no later than "+snapshot.as_of+".");
  const periods = ["annual","three_months","year_to_date","point_in_time"];
  if (basis!=="all" && !periods.includes(basis)) throw Error("Choose a reporting basis.");
  if (!Array.isArray(keys)) throw Error("Choose one or more distinct fields.");
  const fields = evidenceFields().filter(f=>keys.includes(f.key));
  if (!fields.length || fields.length!==keys.length) throw Error("Choose one or more distinct fields.");
  if (typeof input!=="string" || input.length>300) throw Error("Enter up to 300 characters.");
  const requests = input.trim().toUpperCase().split(/[\s,]+/).filter(Boolean);
  if (!requests.length || requests.length>20) throw Error("Enter 1–20 exact tickers or CIKs.");
  const canonical = id => (typeof id==="string" || Number.isSafeInteger(id)) &&
    /^\d{1,10}$/.test(id) && Number(id)>0 ? String(id).padStart(10,"0") : null;
  const companies = new Map(), byIssuer = new Map(), byTicker = new Map();
  for (const row of snapshot.rows) {
    const cik = canonical(row?.cik);
    if (!byIssuer.has(cik)) byIssuer.set(cik,[]);
    byIssuer.get(cik).push(row);
    if (!byTicker.has(row?.ticker)) byTicker.set(row?.ticker,new Set());
    byTicker.get(row?.ticker).add(cik);
  }
  for (const code of requests) {
    const ids = byTicker.get(code);
    const numeric = /^\d+$/.test(code);
    if (!numeric && ids?.size>1) throw Error("Multiple issuers match "+code+". Specify the CIK.");
    const cik = numeric ? canonical(code) : ids?.values().next().value;
    if (cik===null) throw Error("Invalid issuer identity.");
    const listings = byIssuer.get(cik);
    if (!listings) throw Error("No published match for "+code+". Check the ticker or CIK.");
    if (listings.some(r=>typeof r.ticker!=="string" || !/^[A-Z0-9][A-Z0-9._-]*$/.test(r.ticker)))
      throw Error("Invalid listing identity.");
    companies.set(cik,listings);
  }

  // One accession has one filing date, even for a joint filing. Check
  // unselected lines and listings too, before applying the user's cutoff.
  const conflicts = filingDateConflicts(snapshot.rows);
  function extract(row, field, period) {
    const annual = period==="annual", q = row.quarterly_filing;
    const {key,tags,family} = field;
    const cik = canonical(row.cik);
    const belongs = record => record && (record.cik===undefined || canonical(record.cik)===cik) &&
      (record.ticker===undefined || record.ticker===row.ticker) &&
      (record.symbol===undefined || record.symbol===row.ticker) &&
      (record.exchange===undefined || record.exchange===row.exchange) &&
      (record.taxonomy===undefined || record.taxonomy==="us-gaap") &&
      (record.currency===undefined || record.currency==="USD");
    let fact, value, start = null, end, form;
    if (annual) {
      fact = row.evidence?.[key];
      value = row.metrics?.[key];
      end = row.period_end;
      if (!belongs(fact) || (fact.key!==undefined && fact.key!==key) ||
          (fact.value!==undefined && fact.value!==value) ||
          (fact.basis!==undefined && fact.basis!==(family==="balance"?"year_end":"annual")) ||
          (fact.form!==undefined && !["10-K","10-K/A"].includes(fact.form)) ||
          (fact.unit!==undefined && fact.unit!=="USD")) return null;
      form = fact.form ?? "10-K or 10-K/A";
      const starts = row.period_starts;
      if (starts!==undefined && (!starts || typeof starts!=="object" || Array.isArray(starts))) return null;
      if (family==="balance") {
        if (fact.start!=null || starts?.[key]!=null) return null;
      } else if (starts!==undefined || fact.start!==undefined) {
        // A legacy report can omit all start metadata. A declared start
        // must describe this line and agree with any date on the receipt.
        start = fact.start===undefined ? starts?.[key] : fact.start;
        if (!publicFilingDay(start) || (starts?.[key]!==undefined && starts[key]!==start)) return null;
      }
    } else {
      const sameLine = f=>f?.key===key && f.basis===period;
      if (q?.status!=="available" || !["10-Q","10-Q/A"].includes(q.form) ||
          !belongs(q) || (q.end!==undefined && q.end!==q.period_end) || !Array.isArray(q.facts) ||
          (q.other_observations!==undefined && (!Array.isArray(q.other_observations) ||
            q.other_observations.some(sameLine))) ||
          (q.comparative_facts!==undefined && (!Array.isArray(q.comparative_facts) ||
            q.comparative_facts.some(f=>sameLine(f) && f.end===q.period_end))) ||
          (q.excluded_facts!==undefined && (!Array.isArray(q.excluded_facts) ||
            q.excluded_facts.some(f=>sameLine(f) &&
              ["conflicting_observations","conflicting_revenue_concepts"].includes(f.reason))))) return null;
      const matches = q.facts.filter(sameLine);
      if (matches.length!==1) return null;
      [fact] = matches;
      if (!belongs(fact) || (fact.form!==undefined && fact.form!==q.form) ||
          fact.accession!==q.accession || fact.filed!==q.filed || fact.end!==q.period_end ||
          fact.unit!==(family==="shares" ? "shares" : "USD")) return null;
      value = fact.value;
      end = fact.end;
      form = q.form;
      if (period==="point_in_time") {
        if (fact.start!=null) return null;
      } else {
        start = fact.start;
        if (!publicFilingDay(start)) return null;
      }
    }
    if (conflicts.has(fact.accession)) return null;
    const url = publishedIndex(cik,fact.accession,fact.filed,before);
    if (!url || !publicFilingDay(end) || fact.filed<end || !tags.includes(fact.tag) ||
        !Number.isFinite(value) || Math.abs(value)>Number.MAX_SAFE_INTEGER ||
        (family==="shares" && (!Number.isSafeInteger(value) || value<=0)) ||
        (family==="shares" && fact.currency!==undefined) ||
        (fact.end!==undefined && fact.end!==end) ||
        (fact.source_url!=null && fact.source_url!==url && fact.source_url!==url+"l") ||
        (!annual && q.source_url!=null && q.source_url!==url && q.source_url!==url+"l")) return null;
    if (start) {
      // Use the same inclusive duration bands as the statement reader.
      const days = 1+(Date.parse(end)-Date.parse(start))/86400000;
      if ((annual && (days<350 || days>380)) ||
          (period==="three_months" && (days<75 || days>105)) ||
          (period==="year_to_date" && !((days>=165 && days<=205) || (days>=255 && days<=285))))
        return null;
    }
    return {value,form,start,end,tag:fact.tag,filed:fact.filed,accession:fact.accession,url};
  }

  const rows = [];
  for (const [cik,listings] of companies) {
    const tickers = [...new Set(listings.map(r=>r.ticker))].sort().join(", ");
    for (const period of periods) {
      if (basis!=="all" && basis!==period) continue;
      for (const field of fields) {
        const {key,label,family} = field;
        if (period==="annual" ? family==="shares" : (period==="point_in_time")!==(family==="balance")) continue;
        const proofs = listings.map(row=>extract(row,field,period));
        const conflict = new Set(proofs.map(p=>JSON.stringify(p))).size>1;
        const evidence = conflict ? null : proofs[0];
        const status = conflict ? "Listing conflict" : evidence ? "Cited" : "No eligible receipt";
        const unit = family==="shares" ? "shares" : "USD";
        const context = period==="annual" && family==="balance" ? "year_end" : period;
        rows.push({cik,tickers,key,label,basis:context,unit,status,...evidence});
      }
    }
  }
  return rows;
}

function mountEvidenceTables() {
  const panel = tn("details",undefined,"health-section");
  panel.id = "evidence-tables";
  panel.append(tn("summary","Extract a cited SEC table · multiple issuers"));
  $("brain-status").before(panel);
  const controls = tn("div",undefined,"scan-grid");
  const input = tn("input"), date = tn("input"), basis = tn("select");
  input.type = "search";
  input.autocomplete = "off";
  input.maxLength = 300;
  input.placeholder = "Up to 20, separated by commas";
  date.type = "date";
  date.max = date.value = report.as_of;
  const periods = {all:"All applicable bases",annual:"Annual and year-end",three_months:"Three months",
    year_to_date:"Year to date",point_in_time:"Quarter-end",year_end:"Year-end"};
  for (const [key,label] of Object.entries(periods)) if (key!=="year_end") basis.add(new Option(label,key));
  for (const [name,control] of [["Tickers or CIKs",input],["Table filed before",date],["Reporting basis",basis]]) {
    const label = tn("label",name);
    control.style.padding = "4px 6px";
    control.style.borderRadius = "2px";
    label.append(control);
    controls.append(label);
  }
  const checks = tn("div",undefined,"scan-checks"), boxes = [];
  checks.style.display = "grid";
  checks.style.gridTemplateColumns = "repeat(auto-fit, minmax(215px, 1fr))";
  checks.style.marginBlock = "6px";
  for (const field of evidenceFields()) {
    const label = tn("label"), box = tn("input");
    box.type = "checkbox";
    Object.assign(label.style,{display:"flex",alignItems:"center",gap:"6px"});
    Object.assign(box.style,{width:"16px",height:"16px",margin:"0"});
    box.value = field.key;
    box.checked = ["revenue","net_income","assets"].includes(field.key);
    boxes.push(box);
    label.append(box," "+field.label);
    checks.append(label);
  }
  const status = tn("p"), output = tn("div"), actions = tn("div",undefined,"terminal-actions");
  status.setAttribute("role","status");
  let rows = [], offset = 0;
  const size = 10;
  const prev = tb("Previous rows",()=>{offset-=size;draw();});
  const next = tb("Next rows",()=>{offset+=size;draw();});
  const save = tb("Export SEC table",()=>{
    // A newly loaded receipt may contradict the visible report.
    update(false);
    if (save.disabled) return;
    const columns = ["cik","tickers","key","basis","value","unit","start","end","form","tag","filed","accession","url","status"];
    terminalCSV([[...columns,"filed_before","snapshot_id"],...rows.map(r=>
      [...columns.map(k=>r[k]),date.value,report.snapshot_id])],"sec-table-"+date.value+".csv");
  });
  function draw() {
    output.replaceChildren();
    prev.disabled = offset<=0;
    next.disabled = offset+size>=rows.length;
    const cited = rows.filter(r=>r.url).length;
    save.disabled = !cited;
    if (!rows.length) { status.textContent = "Choose fields available for this reporting basis."; return; }
    status.textContent = cited+" of "+rows.length+" rows cited · Showing "+(offset+1)+"–"+Math.min(offset+size,rows.length)+
      " · Export includes all matching rows and flags missing evidence.";
    output.append(terminalTable(["Tickers / CIK","Field","Basis","Value","Unit","Start","End","Filed","Source / status"],
      rows.slice(offset,offset+size).map(row=>{
        const issuer = tn("div",row.tickers);
        issuer.append(tn("div",row.cik,"val-note"));
        const label = tn("div",row.label);
        if (row.tag) {
          const tag = tn("div",row.tag,"val-note");
          tag.style.whiteSpace = "normal";
          tag.style.overflowWrap = "anywhere";
          label.append(tag);
        }
        const source = tn("div",row.form || row.status);
        if (row.url) {
          const a = tn("a",row.accession+" ↗");
          a.href = row.url;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          source.append(tn("br"),a);
        }
        return [issuer,label,periods[row.basis],row.value?.toLocaleString("en-US",{maximumSignificantDigits:16}),
          row.unit,row.start,row.end,row.filed,source];
      })));
  }
  function update(reset=true) {
    if (reset) offset = 0;
    rows = [];
    try {
      rows = evidenceTables(report,input.value,date.value,basis.value,boxes.filter(b=>b.checked).map(b=>b.value));
    } catch (err) {
      output.replaceChildren();
      prev.disabled = next.disabled = save.disabled = true;
      status.textContent = err.message;
      return;
    }
    if (offset>=rows.length) offset = 0;
    draw();
  }
  controls.oninput = checks.oninput = update;
  actions.append(tb("Use terminal issuer",()=>{
    input.value = terminalState.selected?.cik || "";
    update();
    if (!input.value) status.textContent = "Choose an issuer in Terminal or enter one above.";
  }),tb("All fields",()=>{for (const box of boxes) box.checked = true; update();}),
    tb("Clear fields",()=>{for (const box of boxes) box.checked = false; update();}),prev,next,save);
  panel.append(tn("p","SEC EDGAR · latest published annual facts and selected 10-Q or 10-Q/A facts per issuer. "+
    "Only supported field and period combinations appear. Earlier cutoffs withhold later filings without reconstructing prior versions. "+
    "Earlier reports can lack annual start dates or the exact annual form. Weighted shares differ from outstanding shares. "+
    "This table reads the public snapshot without using your private library.","val-note"),controls,checks,actions,status,output);
  update();
}
