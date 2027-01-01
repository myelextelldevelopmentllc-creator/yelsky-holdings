// Desk overview, explicit local scans, link-only news and browser-local notes.
let activeScan = null;
let savedScans = [];
function displayScanScreen(row) {
  const saved = row.screens[watchlistOnly ? "quality" : strategy] || {
    score: null,
    reason: "screen_not_run",
  };
  const match =
    !watchlistOnly &&
    activeScan?.config.strategy === strategy &&
    activeScan.byKey.get(securityKey(row));
  return match
    ? {
        ...saved,
        score: match.score,
        rank: match.rank,
        reason: activeScan.config.weights ? "browser_scenario" : saved.reason,
      }
    : saved;
}
function invalidateScan() {
  activeScan = null;
  $("export-scan").disabled = true;
  $("scan-status").textContent =
    "Criteria changed. Run the scan to produce results.";
  if (!watchlistOnly) render();
}
function scanConfig() {
  const number = (id, multiplier = 1) =>
    $(id).value.trim() === "" ? null : Number($(id).value) * multiplier;
  return {
    indicators: Object.fromEntries(
      [...$("scan-form").querySelectorAll("[data-indicator]")]
        .filter((i) => i.value.trim() !== "")
        .map((i) => [
          i.dataset.indicator,
          Number(i.value) * Number(i.dataset.scale),
        ]),
    ),
    strategy: $("scan-strategy").value,
    minScore: number("scan-score"),
    limit: number("scan-limit"),
    query: $("scan-query").value.trim(),
    sic: $("scan-sic").value.trim(),
    minRevenue: number("scan-revenue", 1e6),
    minFcf: number("scan-fcf", 1e6),
    minMargin: number("scan-margin", 0.01),
    maxLeverage: number("scan-leverage"),
    minPrice: number("scan-minprice"),
    maxPrice: number("scan-maxprice"),
    excludeEstimatedCaps: $("scan-no-estimated").checked,
    positiveFcf: $("scan-positive").checked,
    positiveTrailingFcf: $("scan-trailing-positive").checked,
    requirePrice: $("scan-price").checked,
    watchlist: $("scan-watchlist").checked,
    weights: $("scan-custom").checked
      ? Object.fromEntries(
          [...$("scan-weights").querySelectorAll("input")].map((input) => [
            input.dataset.factor,
            Number(input.value),
          ]),
        )
      : null,
  };
}
function scanWeightInputs() {
  $("scan-weights").replaceChildren();
  for (const [factor, weight] of Object.entries(
    report.screen_configs?.[$("scan-strategy").value]?.weights || {},
  )) {
    const label = interfaceNode("label", labels[factor] || factor),
      input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.step = "any";
    input.value = weight;
    input.dataset.factor = factor;
    label.append(input);
    $("scan-weights").append(label);
  }
}
function selectScanStrategy(name) {
  const button = [...document.querySelectorAll("[data-strategy]")].find(
    (b) => b.dataset.strategy === name && !b.disabled,
  );
  if (button) button.click();
}
function runDeskScan(event) {
  event.preventDefault();
  try {
    const config = scanConfig(),
      spec = report.screen_configs?.[config.strategy];
    validateScan(config, spec);
    selectScanStrategy(config.strategy);
    const source = new Map(report.rows.map((row) => [securityKey(row), row]));
    const candidates = report.rows
      .filter((row) => !config.watchlist || isWatched(row))
      .map((row) => ({
        ...row,
        // Saved rankings retain their original scores. Browser scenarios must use
        // only reviewed factors, including the receipt checks applied on load.
        screens: config.weights ? row.screens : (originalScreens.get(row) || row.screens),
      }));
    const result = localScan(candidates, config, spec);
    result.matches = result.matches.map((match) => ({
      ...match,
      row: source.get(securityKey(match.row)),
    }));
    activeScan = {
      ...result,
      config,
      byKey: new Map(result.matches.map((m) => [securityKey(m.row), m])),
      ranAt: new Date().toISOString(),
    };
    $("search").value = "";
    $("industry").value = "all";
    $("coverage").value = "all";
    $("sort").value = "score";
    page = 0;
    $("scan-status").textContent =
      "Scan complete. " +
      fmt(result.totalMatches) +
      " eligible matches; top " +
      fmt(result.matches.length) +
      " retained.";
    $("scan-metadata").textContent =
      displayStrategy(config.strategy) +
      " · " +
      fmt(result.candidates) +
      " candidates evaluated · " +
      fmt(result.totalMatches) +
      " matches · limit " +
      config.limit +
      " · cutoff " +
      report.as_of +
      " · run " +
      activeScan.ranAt +
      " · browser scan of snapshot " +
      report.snapshot_id.slice(0, 12) +
      (config.weights
        ? " · custom saved-percentile weights"
        : " · saved source rankings");
    $("scan-exclusions").replaceChildren(
      ...Object.entries(result.rejections)
        .sort((a, b) => b[1] - a[1])
        .map(([reason, count]) => line(describe(reason), fmt(count))),
    );
    $("export-scan").disabled = false;
    render();
    renderFunnel();
  } catch (error) {
    invalidateScan();
    $("scan-status").textContent = error.message;
  }
}
function presetOptions() {
  const value = $("scan-presets").value;
  $("scan-presets").replaceChildren(
    new Option("Choose a saved scan", ""),
    ...savedScans.map((p, i) => new Option(p.name, String(i))),
  );
  $("scan-presets").value = value;
}
function loadScan(config) {
  $("scan-strategy").value = config.strategy;
  for (const input of $("scan-form").querySelectorAll("[data-indicator]"))
    input.value =
      config.indicators?.[input.dataset.indicator] == null
        ? ""
        : config.indicators[input.dataset.indicator] /
          Number(input.dataset.scale);
  scanWeightInputs();
  const fields = {
    minScore: ["scan-score", 1],
    limit: ["scan-limit", 1],
    query: ["scan-query", 1],
    sic: ["scan-sic", 1],
    minRevenue: ["scan-revenue", 1e6],
    minFcf: ["scan-fcf", 1e6],
    minMargin: ["scan-margin", 0.01],
    maxLeverage: ["scan-leverage", 1],
    minPrice: ["scan-minprice", 1],
    maxPrice: ["scan-maxprice", 1],
  };
  for (const [field, [id, divisor]] of Object.entries(fields))
    $(id).value =
      config[field] == null
        ? ""
        : typeof config[field] === "number"
          ? config[field] / divisor
          : config[field];
  for (const [field, id] of [
    ["excludeEstimatedCaps", "scan-no-estimated"],
    ["positiveFcf", "scan-positive"],
    ["positiveTrailingFcf", "scan-trailing-positive"],
    ["requirePrice", "scan-price"],
    ["watchlist", "scan-watchlist"],
  ])
    $(id).checked = !!config[field];
  $("scan-custom").checked = !!config.weights;
  for (const input of $("scan-weights").querySelectorAll("input"))
    if (config.weights?.[input.dataset.factor] != null)
      input.value = config.weights[input.dataset.factor];
  invalidateScan();
}
function safeArticleLink(item) {
  try {
    const url = new URL(item.url);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
function renderNews() {
  renderNewsroom();
  renderFilingEvents($("news-events"), 30);
  renderEarningsCalendar();
  $("filing-count").textContent =
    String($("news-events").querySelectorAll(".news-item").length) +
    " recent filings shown";
}
function renderFilingEvents(host, limit) {
  host.replaceChildren();
  const seen = new Set(),
    events = [];
  for (const row of report.rows)
    for (const item of eligibleFilingEvents(row, report.as_of)) {
      const key = Number(row.cik) + ":" + item.accession;
      if (seen.has(key)) continue;
      seen.add(key);
      events.push({ ...item, row });
    }
  events.sort((a, b) => b.filing_date.localeCompare(a.filing_date));
  for (const item of events.slice(0, limit)) {
    const article = interfaceNode("article", undefined, "news-item"),
      link = interfaceNode(
        "a",
        item.row.ticker + " · " + item.row.name + " · " + item.form + " ↗",
      );
    link.href =
      "https://www.sec.gov/Archives/edgar/data/" +
      Number(item.row.cik) +
      "/" +
      item.accession.replaceAll("-", "") +
      "/" +
      item.accession +
      "-index.htm";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    article.append(
      interfaceNode("small", item.filing_date + " · SEC EDGAR"),
      link,
    );
    host.append(article);
  }
  if (!events.length)
    host.append(
      interfaceNode(
        "p",
        "No eligible filing events in this snapshot.",
        "val-note",
      ),
    );
}
function renderDesk() {
  const facts = report.rows.filter(
      (r) =>
        r.period_end && Object.values(r.metrics || {}).some(Number.isFinite),
    ),
    priced = report.rows.filter((r) => Number.isFinite(r.market_price?.close));
  $("desk-indicators").replaceChildren();
  for (const [label, value, note] of [
    [
      "Published universe",
      fmt(report.rows.length),
      report.sec_issuers ? "SEC ticker associations" : "Listed securities · not scan results",
    ],
    [
      "Annual financial coverage",
      percent(report.rows.length ? facts.length / report.rows.length : 0),
      "Financial cutoff " + report.as_of,
    ],
    [
      "Dated price coverage",
      fmt(priced.length),
      "End-of-day observations · not live",
    ],
  ]) {
    const card = interfaceNode("article", undefined, "health-card");
    card.append(
      interfaceNode("span", label),
      interfaceNode("strong", value),
      interfaceNode("p", note),
    );
    $("desk-indicators").append(card);
  }
  $("desk-benchmarks").replaceChildren();
  for (const ticker of ["SPY", "QQQ", "DIA", "IWM"]) {
    const price = report.benchmark_prices?.[ticker];
    $("desk-benchmarks").append(
      line(
        ticker,
        Number.isFinite(price?.close)
          ? "$" + price.close.toFixed(2) + " · " + price.as_of
          : "Unavailable",
      ),
    );
  }
  $("desk-watchlist").replaceChildren();
  for (const row of report.rows.filter(isWatched).slice(0, 6)) {
    const item = interfaceNode("div", undefined, "desk-watchlist-row");
    item.append(action(row.ticker + " · " + row.name, () => openRow(row, true)), companyPriceChart(row),
      screenScoreRing(row.screens.quality?.score, "Quality score"));
    $("desk-watchlist").append(item);
  }
  if (!report.rows.some(isWatched))
    $("desk-watchlist").append(
      interfaceNode(
        "p",
        "Star companies in your scan results to build a focused watchlist. Saved in this browser.",
        "val-note",
      ),
    );
  const groups = new Map();
  for (const row of facts) {
    const key = row.sic?.slice(0, 2) || "Unknown";
    groups.set(key, (groups.get(key) || 0) + 1);
  }
  $("desk-industries").replaceChildren(
    ...[...groups]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([key, count]) => line("SIC " + key, fmt(count))),
  );
  renderFilingEvents($("desk-events"), 5);
  renderMacro();
}
function appendResearchNote(host, row) {
  const key = "yelsky.note." + securityKey(row);
  const label = interfaceNode("label", "Research notes · " + row.ticker),
    input = document.createElement("textarea"),
    status = interfaceNode("small"),
    actions = interfaceNode("span");
  let baseline = "", conflict = false;
  input.maxLength = 4000;
  input.rows = 4;
  input.dataset.noteEditor = key;
  input.setAttribute("aria-label", "Research notes for " + row.ticker);
  status.setAttribute("role", "status");
  actions.hidden = true;
  function read() {
    try { return localStorage.getItem(key) ?? ""; }
    catch { return null; }
  }
  function connected() {
    return host.isConnected !== false && input.isConnected !== false;
  }
  function unavailable() {
    // A sync refresh may update an idle field. Never let it replace an unsaved edit.
    delete input.dataset.privateKey;
    status.textContent =
      "Browser storage unavailable or full. Copy your edit before closing this view.";
  }
  function accept(value, message) {
    baseline = value;
    if (input.value !== value) input.value = value;
    input.dataset.privateKey = key;
    conflict = false;
    actions.replaceChildren();
    actions.hidden = true;
    status.textContent = message;
  }
  function showConflict() {
    if (conflict) return;
    conflict = true;
    delete input.dataset.privateKey;
    status.textContent =
      "This note changed in another editor. Your edit is still here. Choose which version to keep.";
    const useSaved = interfaceNode("button", "Use saved note");
    useSaved.type = "button";
    useSaved.onclick = () => {
      if (!connected() || !conflict) return;
      const latest = read();
      if (latest === null) { unavailable(); return; }
      accept(latest, "Loaded the saved note.");
    };
    const keepMine = interfaceNode("button", "Keep my edit");
    keepMine.type = "button";
    keepMine.onclick = () => {
      if (conflict) save(true);
    };
    actions.replaceChildren(useSaved, keepMine);
    actions.hidden = false;
  }
  function save(overwrite) {
    if (!connected() || (conflict && !overwrite)) return;
    const current = read();
    if (current === null) { unavailable(); return; }
    if (!overwrite && current !== baseline && current !== input.value) {
      showConflict();
      return;
    }
    try {
      localStorage.setItem(key, input.value);
    } catch { unavailable(); return; }
    accept(input.value, "Saved in this browser.");
  }
  const initial = read();
  if (initial === null) unavailable();
  else accept(initial, initial ? "Saved in this browser." : "Notes save in this browser.");
  input.oninput = () => save(false);
  input.checkResearchNote = () => {
    if (!connected()) return;
    const latest = read();
    if (latest === null) { unavailable(); return; }
    if (latest !== input.value && latest !== baseline) showConflict();
  };
  // One listener for the document. A replaced drawer retains no active editor.
  if (!appendResearchNote.observing) {
    window.addEventListener("storage", checkResearchNoteEditors);
    appendResearchNote.observing = true;
  }
  label.append(input);
  host.append(heading("Research journal"), label, status, actions);
}
function checkResearchNoteEditors(event) {
  for (const field of document.querySelectorAll("textarea[data-note-editor]")) {
    if (event.key === null || event.key === field.dataset.noteEditor)
      field.checkResearchNote();
  }
}
function initDesk() {
  setupSelectionIndicators();
  for (const name of available)
    if (report.screen_configs?.[name])
      $("scan-strategy").append(new Option(displayStrategy(name), name));
  $("scan-strategy").value = strategy;
  scanWeightInputs();
  $("scan-form").addEventListener("input", (event) => {
    if (event.target.id !== "scan-name") invalidateScan();
  });
  $("scan-strategy").addEventListener("change", () => {
    scanWeightInputs();
    invalidateScan();
  });
  $("scan-form").onsubmit = runDeskScan;
  try {
    const saved = JSON.parse(readPreference("yelsky.scans.v1", "[]"));
    if (Array.isArray(saved))
      savedScans = saved
        .filter(
          (p) =>
            p &&
            typeof p.name === "string" &&
            p.config &&
            available.includes(p.config.strategy),
        )
        .slice(0, 20);
  } catch {}
  presetOptions();
  $("save-scan").onclick = () => {
    try {
      const config = scanConfig();
      validateScan(config, report.screen_configs?.[config.strategy]);
      const name = $("scan-name").value.trim();
      if (!name) throw Error("Enter a name for these criteria.");
      savedScans = savedScans.filter((p) => p.name !== name);
      if (savedScans.length >= 20)
        throw Error("Delete a preset before saving more than 20.");
      savedScans.push({ name, config });
      localStorage.setItem("yelsky.scans.v1", JSON.stringify(savedScans));
      presetOptions();
      $("scan-status").textContent =
        "Criteria saved in this browser. Run scan when ready.";
    } catch (error) {
      $("scan-status").textContent = error.message;
    }
  };
  $("scan-presets").onchange = () => {
    const preset = savedScans[Number($("scan-presets").value)];
    if ($("scan-presets").value !== "" && preset) {
      loadScan(preset.config);
      $("scan-name").value = preset.name;
    }
  };
  $("delete-scan").onclick = () => {
    if ($("scan-presets").value === "") return;
    savedScans.splice(Number($("scan-presets").value), 1);
    writePreference("yelsky.scans.v1", JSON.stringify(savedScans));
    presetOptions();
    $("scan-status").textContent = "Preset deleted.";
  };
  $("export-scan").onclick = () => {
    if (!activeScan) return;
    const cell = (value) => {
      let text = String(value ?? "");
      if (typeof value === "string" && /^[=+@\-\t\r]/.test(text))
        text = "'" + text;
      return '"' + text.replaceAll('"', '""') + '"';
    };
    const header = [
      "Ticker",
      "Name",
      "Exchange",
      "Score",
      "Rank",
      "Strategy",
      "Financial cutoff",
      "Snapshot",
      "Scan time UTC",
      "Revenue USD",
      "FCF USD",
      "Daily close USD",
      "Price date",
      "Scan criteria JSON",
      "Analyst review stage",
      "Selection indicators JSON",
      "Market cap source",
      "Market cap estimated",
      "CIK", "Market cap USD", "Market cap date", "Market cap status", "Research mode",
      "Saved quality score", "Saved quality rank", "Saved growth score", "Saved growth rank",
      "Saved value score", "Saved value rank",
    ];
    const lines = activeScan.matches.map(({ row, score, rank }) => {
      const saved = originalScreens.get(row) || row.screens;
      const status = row.market_cap_status || (Number.isFinite(row.market_cap_usd)
        ? row.market_cap_provenance?.estimated ? "estimated" : "available"
        : report.sec_issuers ? "no_quote_feed" : "missing");
      return [
        row.ticker,
        row.name,
        row.exchange,
        score,
        rank,
        activeScan.config.strategy,
        report.as_of,
        report.snapshot_id,
        activeScan.ranAt,
        row.metrics.revenue,
        row.metrics.free_cash_flow,
        row.market_price?.close,
        row.market_price?.as_of,
        JSON.stringify(activeScan.config),
        reviewedStage(row),
        JSON.stringify(row.selection?.values || {}),
        row.market_cap_provenance?.source,
        row.market_cap_provenance?.estimated,
        row.cik, row.market_cap_usd, row.market_cap_date, status,
        activeScan.config.weights ? "custom_weights" : "saved_rankings",
        ...["quality", "growth", "value"].flatMap(key => [saved[key]?.score, saved[key]?.rank]),
      ];
    });
    const url = URL.createObjectURL(
        new Blob(
          [
            "\ufeff" +
              [header, ...lines]
                .map((line) => line.map(cell).join(","))
                .join("\r\n"),
          ],
          { type: "text/csv;charset=utf-8" },
        ),
      ),
      link = document.createElement("a");
    link.href = url;
    link.download = "yelsky-scan-" + activeScan.config.strategy + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  for (const id of ["news-query", "news-scope", "news-order", "news-window"])
    $(id).addEventListener(
      id === "news-query" ? "input" : "change",
      renderNews,
    );
  const clock = () => {
    $("desk-clock").textContent = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZoneName: "short",
    }).format(new Date());
  };
  clock();
  setInterval(clock, 1000);
}

function renderMacro() {
  renderMacroDashboard();
}

// Production monitor. Keep the same security keys, research history and saved models.
function initMarketBoard() {
  const board=tn("details",undefined,"connected-panel"),controls=tn("div",undefined,"monitor-controls");
  board.id="market-board";
  const display=tn("div"), views={stocks:"Stocks",sectors:"Heatmap",crypto:"Crypto",fx:"FX",calendar:"Calendar",chart:"Chart"};
  board.append(tn("summary","Markets · stocks, heatmap, crypto, FX, calendar & charts"),
    tn("p","TradingView · provider times and coverage vary. US equity quotes are delayed. The SEC decision cutoff applies only to the research snapshot.","val-note"),
    controls,display);
  $("issuer-monitor").before(board);
  function view(key,symbol="") {
    display.replaceChildren();
    for (const button of controls.children) button.setAttribute("aria-pressed",String(button.dataset.market===key));
    if (!key) return;
    const frame=tn("iframe");
    frame.referrerPolicy="no-referrer";
    frame.title=views[key]+" · TradingView";
    frame.setAttribute("sandbox","allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox");
    frame.src=connectedHost+"board?"+new URLSearchParams({view:key,symbol});
    display.append(frame);
  }
  for (const [key,label] of Object.entries(views)) {
    const b=tb(label,()=>view(key));
    b.dataset.market=key;
    controls.append(b);
  }
  board.ontoggle=()=>{
    if(!board.open) view("");
    else if(!display.childElementCount) view("stocks");
  };
  new MutationObserver(()=>{if ($("view-desk").hidden) {board.open=false;view("");}})
    .observe($("view-desk"),{attributes:true,attributeFilter:["hidden"]});
  const launch=tb("Open market chart",()=>{
    const symbol=currentSymbol(terminalState.selected);
    if (!symbol) return;
    navigateWorkspace("desk");
    board.open=true;
    view("chart",symbol);
    board.scrollIntoView({block:"start"});
  });
  launch.id="market-chart";
  launch.title="Open the current issuer in a TradingView chart. Delays may apply.";
  $("terminal-selected").after(launch);
  const refresh=()=>{launch.hidden=!currentSymbol(terminalState.selected);};
  refresh();
  new MutationObserver(refresh).observe($("terminal-selected"),{childList:true});
}

function initIssuerMonitor() {
  initGraphitePlots();
  initReturnAnalysis();
  initConnected();
  initMarketBoard();
  initMarketActivity();
  mountDigitalMarketDashboard();
  initVenueSessions();
  const monitor = $("issuer-monitor");
  const search = $("monitor-search"), sort = $("monitor-sort");
  const functions = $("graphite-functions");
  const cutoff = report.as_of;
  document.documentElement.dataset.graphite = "true";
  monitor.hidden = functions.hidden = false;
  $("side-date").textContent = report.latest_fact_date;
  $("monitor-date").textContent = "Last SEC facts " + report.latest_fact_date + " · cutoff " + cutoff;
  $("monitor-note").textContent = "Fiscal year USD · issuer-level shares · — unavailable · open Market for current prices";
  $("provenance").textContent = "Current SEC ticker associations · " + fmt(report.sec_issuers) +
    " reporting issuers · filings before " + cutoff + " · snapshot " + report.snapshot_id;
  document.querySelector("#methodology .method-grid article p").textContent =
    "Current SEC ticker associations matched to submissions and USD facts. Instrument classes and historical membership remain unverified. Several symbols may represent one issuer.";
  $("candidates").previousElementSibling.textContent = "SEC tickers";
  $("candidates").nextElementSibling.textContent = fmt(report.sec_issuers) + " distinct reporting issuers";
  document.querySelector(".shell-edition strong").textContent = "GRAPHITE";
  const deskTitle = document.querySelector("#view-desk .page-heading");
  deskTitle.querySelector("h1").textContent = "Research desk";
  deskTitle.querySelector("p").textContent = "Screen reported results, inspect filings and record your thesis.";
  let page = 0, matches = [], size = 12;
  const open = (row, tab) => {
    navigateWorkspace("terminal");
    if (row) terminalSelect(row);
    if (tab === "charts" && row) terminalLoadHistory(row);
    else terminalTab(tab);
  };
  const actions = [
    ["MON", "Monitor", () => navigateWorkspace("desk")],
    ["FA", "Financials", () => open(terminalState.selected, "filing")],
    ["GP", "Charts", () => open(terminalState.selected, "charts")],
    ["SPLC", "Exposure", () => navigateWorkspace("exposure")],
    ["ATLAS", "Map", () => navigateWorkspace("atlas")],
    ["MACRO", "Economy", () => navigateWorkspace("desk",true,"MACRO")],
    ["EQS", "Scan", () => navigateWorkspace("universe")],
    ["BRAIN", "Library", () => navigateWorkspace("brain")],
    ["RISK", "Portfolio", () => navigateWorkspace("risk")],
    ["MODEL", "Valuation", () => navigateWorkspace("models")],
  ];
  for (const [code, label, run] of actions) {
    const b = tb(code, run);
    b.dataset.function = code;
    b.title = label;
    b.setAttribute("aria-label", code + " · " + label);
    b.append(tn("small", label));
    functions.append(b);
  }
  initInstitutionalShell(functions);
  const cashFlow = mountCoverageDesk(monitor, row => open(row, "filing"));
  mountIssuerCoverageHeatmap(monitor, row => open(row, "filing"));
  function filter() {
    const term = search.value.trim().toUpperCase(), key = sort.value;
    matches = report.rows.filter(r => (r.ticker + " " + r.name + " " + r.cik).toUpperCase().includes(term));
    const value = r => key === "filed" ? Date.parse(eligibleQuarter(r)?.filed) :
      key === "free_cash_flow" ? cashFlow(r)?.value : r.metrics[key];
    matches.sort((a,b) => {
      if (term && (a.ticker === term) !== (b.ticker === term)) return a.ticker === term ? -1 : 1;
      if (key !== "ticker") {
        const x = value(a), y = value(b);
        if (Number.isFinite(x) !== Number.isFinite(y)) return Number.isFinite(x) ? -1 : 1;
        if (Number.isFinite(x) && x !== y) return y - x;
      }
      return a.ticker.localeCompare(b.ticker);
    });
    page = 0;
    draw();
  }
  function draw() {
    const start = page * size, visible = matches.slice(start, start + size);
    $("monitor-body").replaceChildren();
    $("monitor-prev").disabled = !page;
    $("monitor-next").disabled = start + size >= matches.length;
    $("monitor-count").textContent = matches.length ?
      (start+1) + "–" + (start + visible.length) + " / " + fmt(matches.length) + " tickers" : "No matches. Clear the search to reset.";
    for (const r of visible) {
      const tr = tn("tr"), company = tn("td");
      const b = tb(r.ticker, () => open(r, "filing"));
      b.title = r.name + " · CIK " + r.cik;
      company.append(b);
      const symbol=currentSymbol(r);
      if (symbol) {
        const market=tb("Market",()=>{
          open(r,"snapshot");
          marketPanel($("issuer-market"),symbol,false,true);
        });
        market.title="Price, market cap and news for "+symbol+" via TradingView";
        company.append(market);
      }
      company.append(tn("span", r.name));
      tr.append(company, tn("td", r.period_end || "—"));
      for (const key of ["revenue", "net_income", "free_cash_flow"]) {
        const check = key === "free_cash_flow" ? cashFlow(r) : null;
        const value = check ? check.value : r.metrics[key];
        const cell = tn("td", money(value));
        cell.title = check && value == null ? check.reason + " · See SEC coverage" : fmt(value);
        tr.append(cell);
      }
      tr.append(tn("td", eligibleQuarter(r)?.filed || "—"), tn("td", fmt(eligibleShares(r.reported_shares)?.shares)));
      $("monitor-body").append(tr);
    }
  }
  $("monitor-export").onclick = () => {
    const rows = [["cutoff","ticker","cik","venue","fiscal_end","revenue_usd","net_income_usd",
      "free_cash_flow_usd","10q_filed","reported_shares","observed","filed","share_filing"]];
    for (const r of matches) {
      const cap = eligibleShares(r.reported_shares);
      rows.push([cutoff,r.ticker,r.cik,r.exchange,r.period_end,r.metrics.revenue,
        r.metrics.net_income,cashFlow(r)?.value,eligibleQuarter(r)?.filed,cap?.shares,
        cap?.shares_date,cap?.shares_filed,cap?.filing_url]);
    }
    terminalCSV(rows, "graphite-" + cutoff + ".csv");
  };
  search.oninput = sort.onchange = filter;
  search.onkeydown = e => { if (e.key === "Enter" && matches.length) open(matches[0], "filing"); };
  $("monitor-prev").onclick = () => { page--; draw(); };
  $("monitor-next").onclick = () => { page++; draw(); };
  filter();
}

// SEC workspaces share the existing route registry, selection and saved layouts.
function initInstitutionalShell(functions) {
  const top=document.querySelector(".topline"), side=document.querySelector(".sidebar");
  const nav=$("shell-mobile-nav"), directory=$("shell-sidebar-nav");
  nav.hidden=false;
  nav.textContent="Menu";
  directory.prepend($("shell-switch"));
  top.prepend(side,functions);
  const close=()=>nav.setAttribute("aria-expanded","false");
  document.addEventListener("click",e=>{if(!side.contains(e.target)) close();});
  side.addEventListener("focusout",e=>{if(e.relatedTarget&&!side.contains(e.relatedTarget)) close();});
  const bar=document.querySelector(".shell-bar");
  document.querySelector(".shell-edition").prepend($("view-name"));
  const shelf=$("shell-navigation");
  shelf.querySelector("summary").textContent="Workspaces";
  bar.append(shelf);
  const size=tb("Density",()=>$("density-toggle").click());
  size.title="Switch between compact and comfortable rows";
  directory.append(size);
  const links=tn("details"), intro=document.querySelector("#view-desk .page-heading");
  links.append(tn("summary","Research guide and project notes"));
  for(const node of [intro,...document.querySelectorAll("#view-desk > .research-path,#view-desk > .val-note")])
    links.append(node);
  // Keep the market monitor, watchlist and official releases independently navigable.
  const overview=tn("div",undefined,"desk-overview"),macro=tn("div",undefined,"macro-workspace");
  overview.append($("desk-watchlist").parentElement,$("desk-events").parentElement,
    $("desk-industries").parentElement,$("desk-benchmarks").parentElement);
  for(const group of document.querySelectorAll("#view-desk>.desk-columns")) group.remove();
  const historical=tn("details");
  historical.append(tn("summary","Historical macro snapshot · "+(report.macro?.status||"unconfigured")),$("macro-panel"));
  macro.append($("official-series"),$("global-economy"));
  $("view-desk").append(overview,macro,historical,links);
  for(const [id,label] of [["desk-watchlist","Watchlist"],["desk-events","Filing events"],
    ["desk-industries","SIC coverage"],["desk-benchmarks","Benchmark closes"]])
    $(id).parentElement.querySelector("h2").textContent=label;
  const guide=document.querySelector("#view-news .page-heading h1");
  guide.textContent="News and filing events";
  $("universe-heading").closest(".hero").classList.add("scan-heading");
  const tidyScan=()=>{
    const heading=$("universe-heading");
    const text=watchlistOnly?"Watchlist":"Equity screening";
    if(heading.textContent!==text) heading.textContent=text;
  };
  new MutationObserver(tidyScan).observe($("universe-heading"),{childList:true});
  tidyScan();

  const selected=$("terminal-selected"), context=selected.parentElement;
  context.classList.add("equity-context");
  const search=tn("details",undefined,"security-picker");
  const summary=tn("summary","Security");
  search.append(summary,context.querySelector("label"),$("terminal-search-count"),context.querySelector("details"));
  search.lastElementChild.open=true;
  search.ontoggle=()=>{if(search.open) $("terminal-search").focus();};
  search.addEventListener("keydown",e=>{
    if(e.key==="Escape"){search.open=false;summary.focus();}
  });
  const strip=tn("div",undefined,"function-strip"), title=tn("strong");
  strip.append(search,context.querySelector(".terminal-tabs"),title);
  context.prepend(strip);
  const toolbox=strip.querySelector(".terminal-toolbox");
  toolbox.querySelector("summary").textContent="Tools";
  strip.addEventListener("click",e=>{
    if(e.target.closest("[data-terminal-tab]")) toolbox.open=false;
  });
  const status=tn("footer",undefined,"research-status");
  status.append(tn("span","YELSKY   /   SEC EDGAR"),tn("span","Facts through "+(report.latest_fact_date||"—")),
    tn("span","Screen cutoff "+report.as_of),tn("span",fmt(report.sec_issuers)+" issuers"),
    tn("span","Current ticker associations"));
  $("shell-layout").after(status);
  const active={desk:"MON",exposure:"SPLC",atlas:"ATLAS",universe:"EQS",brain:"BRAIN",risk:"RISK",models:"MODEL"};
  function contextState() {
    const row=terminalState.selected, tab=terminalState.tab;
    const route=normalizeView(location.hash);
    const code=route==="desk" && $("view-name").dataset.publication ? "MACRO" :
      route==="terminal"?({filing:"FA",charts:"GP"})[tab]:active[route];
    for(const b of functions.children) b.setAttribute("aria-pressed",String(b.dataset.function===code));
    summary.textContent=row?row.ticker+" · "+row.exchange:"Select security";
    title.textContent=tab==="charts"?"GP   /   Chart studio":
      document.querySelector('[data-terminal-tab="'+tab+'"]')?.textContent||"Research";
    if((tab!=="charts"||route!=="terminal")&&$("gp").classList.contains("expanded")) $("gp-expand").click();
  }
  new MutationObserver(()=>{search.open=false;contextState();}).observe(selected,{childList:true});
  const tabs=new MutationObserver(()=>{
    toolbox.open=false;
    contextState();
  });
  for(const item of document.querySelectorAll("[data-terminal-panel]"))
    tabs.observe(item,{attributes:true,attributeFilter:["hidden"]});
  new MutationObserver(contextState).observe($("view-name"),{childList:true});
  contextState();
}

// Keep each delayed observation tied to its publisher, universe and period.
function activityRows(rows,cutoff) {
  const day=x=>typeof x==="string" && /^\d{4}-\d\d-\d\d$/.test(x) &&
    Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10)===x;
  const text=x=>typeof x==="string" && x.trim() && x.length<=120;
  const count=x=>Number.isSafeInteger(x) && x>=0;
  const number=x=>Number.isFinite(x)?x.toLocaleString("en-US",{maximumFractionDigits:4}):"—";
  if(!day(cutoff) || !Array.isArray(rows) || !rows.length || rows.length>250)
    throw Error("Use a cutoff and 1–250 JSON records.");
  // Exact half-up rounding for share ratios. Form both products as
  // integers before dividing, including when interest × sessions > 2^53.
  function shortRatio(n,d) {
    if(n===0n) return "0";
    let exponent=0;
    if(n*10000n<d) {
      while(n<d) { n*=10n; exponent--; }
    }
    let scaled=(n*20000n+d)/(2n*d);
    if(exponent && scaled===100000n) { scaled=10000n; exponent++; }
    const fraction=String(scaled%10000n).padStart(4,"0");
    if(exponent) return String(scaled/10000n)+"."+fraction+"e"+exponent;
    const suffix=fraction.replace(/0+$/,"");
    return (scaled/10000n).toLocaleString("en-US")+(suffix?"."+suffix:"");
  }
  // A vendor label and an equal row count cannot prove the trading dates
  // or the share basis. Compare each dated input before averaging.
  function shortWindow(r) {
    const eligible=e=>e && e.complete===true && text(e.source) &&
      e.id===r.id && e.universe===r.universe && e.start===r.start && e.end===r.end &&
      day(e.published) && day(e.known) && e.end<=e.published &&
      e.published<=e.known && e.known<=cutoff;
    const calendar=r.sessionEvidence, splits=r.splitEvidence;
    if(!calendar && !splits) return "Comparable per input only · session and split evidence missing";
    if(!eligible(calendar) || calendar.calendar!==r.calendar || !Array.isArray(calendar.dates) ||
        calendar.dates.length!==r.sessions || r.volumes.some((v,i)=>v.date!==calendar.dates[i]))
      return "Session evidence missing or inconsistent";
    if(!eligible(splits) || !Array.isArray(splits.events) || splits.events.length>r.sessions)
      return "Split evidence missing or inconsistent";
    const basis=r.basis.trim().toLowerCase();
    if(!["raw","end-date shares"].includes(basis)) return "Unsupported share basis";
    const events=new Map();
    let last="";
    for(const event of splits.events) {
      if(!event || !day(event.date) || event.date<=last || !calendar.dates.includes(event.date) ||
          !count(event.numerator) || !event.numerator || !count(event.denominator) || !event.denominator ||
          event.numerator===event.denominator) return "Invalid split history";
      events.set(event.date,event);
      last=event.date;
    }
    // Effective before trading on the event date. Adjust earlier sessions
    // only, with exact integer arithmetic across multiple or reverse splits.
    let numerator=1n, denominator=1n;
    for(let i=r.volumes.length-1;i>=0;i--) {
      const v=r.volumes[i];
      if(basis==="raw") {
        if(numerator!==denominator || (v.rawShares!==undefined && v.rawShares!==v.shares))
          return "Incompatible raw share basis";
      } else if(!count(v.rawShares) || BigInt(v.rawShares)*numerator!==BigInt(v.shares)*denominator)
        return "Adjusted shares do not reconcile";
      const event=events.get(v.date);
      if(event) {
        numerator*=BigInt(event.numerator);
        denominator*=BigInt(event.denominator);
      }
    }
    return null;
  }
  const result={ats:[],otc:[],short:[],debt:[],block:[],registrations:[],structured:[],shortSales:[],failures:[],positions:[]}, seen=new Set();
  const shortEditions=new Map();
  const published=new Map();
  for(const [i,r] of rows.entries()) {
    const check=ok=>{if (!ok) throw Error("Check dates, units, coverage or duplicates on row "+(i+1)+".");};
    check(r && day(r.end) && day(r.published) && day(r.known) && r.end<=r.published && r.published<=r.known);
    if (r.known>cutoff) continue;
    check(Object.hasOwn(result,r.kind) && [r.kind,r.source,r.id,r.universe].every(text));
    // The availability day alone cannot identify a backfilled publication
    // or distinguish two lookback windows ending on the same session.
    const key=JSON.stringify(r.kind==="short" ?
      [r.kind,r.source,r.id,r.universe,r.start,r.end,r.published,r.known] :
      [r.kind,r.source,r.id,r.universe,r.end,r.known]);
    check(!seen.has(key));
    seen.add(key);
    const base=[r.id,r.universe,r.end,r.published,r.known,r.source];
    if (["block","registrations","structured","shortSales","failures","positions"].includes(r.kind)) {
      // id is a stable source cell, independent of release or errata labels.
      check(day(r.start) && r.start<=r.end && text(r.definition) && text(r.version) && text(r.citation));
      const cell=JSON.stringify([r.kind,r.source,r.id,r.universe,r.start,r.end]);
      if(!published.has(cell)) published.set(cell,[]);
      published.get(cell).push(r);
    } else if(r.kind==="ats") {
      check(Array.isArray(r.facilities) && r.facilities.length && r.facilities.length<=100 &&
        typeof r.complete==="boolean");
      const ids=new Set();
      let volume=0, trades=0, reportedShares=0, reportedTrades=0;
      for(const f of r.facilities) {
        check(text(f.name) && !ids.has(f.name.trim().toUpperCase()) &&
          (f.shares===null || count(f.shares)) && (f.trades===null || count(f.trades)));
        ids.add(f.name.trim().toUpperCase());
        if (f.shares!==null) {volume+=f.shares; reportedShares++;}
        if (f.trades!==null) {trades+=f.trades; reportedTrades++;}
      }
      check(count(volume) && count(trades));
      const suppressed=reportedShares<ids.size || reportedTrades<ids.size;
      const hhi=r.complete && !suppressed && volume?
        r.facilities.reduce((sum,f)=>sum+(100*f.shares/volume)**2,0):null;
      result.ats.push([...base,ids.size,number(reportedShares?volume:null),number(reportedTrades?trades:null),number(hhi),
        suppressed?"Suppressed · partial":r.complete?"Complete per input":"Partial"]);
    } else if(r.kind==="short") {
      check(count(r.interest) && text(r.calendar) && text(r.basis) && day(r.start) && r.start<=r.end &&
        count(r.sessions) && r.sessions>0 && r.sessions<=366 &&
        Array.isArray(r.volumes) && r.volumes.length<=r.sessions && typeof r.comparable==="boolean");
      let last="", sum=0, missing=false;
      for(const v of r.volumes) {
        check(v && day(v.date) && v.date>=r.start && v.date<=r.end && v.date>last && (v.shares===null || count(v.shares)));
        last=v.date;
        missing ||= v.shares===null;
        sum+=v.shares??0;
      }
      check(count(sum));
      const reason=!r.comparable?"Incompatible basis":missing || r.volumes.length!==r.sessions?
        "Incomplete window":sum===0?"Zero volume":shortWindow(r);
      const adv=reason?"—":shortRatio(BigInt(sum),BigInt(r.sessions));
      const days=reason?"—":shortRatio(BigInt(r.interest)*BigInt(r.sessions),BigInt(sum));
      const evidence=e=>e.source+" · known "+e.known;
      const series=JSON.stringify([r.source,r.id,r.universe,r.start,r.end]);
      if(!shortEditions.has(series)) shortEditions.set(series,[]);
      shortEditions.get(series).push([...base,number(r.interest),r.start,r.volumes.length+"/"+r.sessions,r.calendar,r.basis,
        adv,days,reason ||
          "Local inputs reconciled · sessions "+evidence(r.sessionEvidence)+" · splits "+evidence(r.splitEvidence)]);
    } else if(r.kind==="otc") {
      check(["OTC equity","Listed off-exchange"].includes(r.market) && text(r.venue) &&
        (r.event===null || text(r.event)) && (r.shares===null || count(r.shares)));
      result.otc.push([...base,r.market,r.venue,number(r.shares),r.event??"Unreported"]);
    } else {
      check([r.product,r.unit,r.category].every(text) && (r.sentiment===null || text(r.sentiment))
        && (r.volume===null || (Number.isFinite(r.volume) && r.volume>=0)) &&
        (r.issues===null || count(r.issues)));
      result.debt.push([...base,r.product,r.category,number(r.issues),number(r.volume),r.unit,r.sentiment??"Unreported"]);
    }
  }
  // Preserve every disclosed edition. Arrival order is not publication
  // order, and same-day records have no intraday revision identifier.
  for(const versions of shortEditions.values()) {
    versions.sort((a,b)=>b[3].localeCompare(a[3]) || b[4].localeCompare(a[4]));
    const dates=new Set(), ambiguous=new Set();
    for(const row of versions) {
      if(dates.has(row[3])) ambiguous.add(row[3]);
      dates.add(row[3]);
    }
    for(const row of versions) {
      if(ambiguous.has(row[3])) {
        row.splice(-3,3,"—","—","Unresolved publication · repeated date");
      } else if(versions.length>1) {
        row[row.length-1]=(row===versions[0]?"Latest supplied publication":"Earlier publication")+" · "+row.at(-1);
      }
      result.short.push(row);
    }
  }
  for (const versions of published.values()) {
    versions.sort((a,b)=>a.published.localeCompare(b.published) || a.known.localeCompare(b.known));
    if (new Set(versions.map(r=>r.version)).size!==versions.length)
      throw Error("Duplicate publisher version. Check original and corrected cells.");
    for (const r of versions) {
      const base=[r.id,r.universe,r.end,r.published,r.known,r.source,r.start,r.version,
        r===versions.at(-1)?"Latest":"Earlier",r.citation];
      const optional=v=>v===null || count(v);
      if(r.kind==="shortSales") {
        if(r.start!==r.end || !text(r.venue) || ![r.shortShares,r.exemptShares,r.totalShares].every(optional) ||
          (r.totalShares!==null && (r.shortShares>r.totalShares || r.exemptShares>r.totalShares ||
            r.shortShares+r.exemptShares>r.totalShares)))
          throw Error("Check separate short and exempt shares against reported venue volume.");
        const shares=r.shortShares===null || r.exemptShares===null?null:r.shortShares+r.exemptShares;
        result.shortSales.push([...base,r.venue,number(r.shortShares),number(r.exemptShares),number(r.totalShares),
          number(r.totalShares && shares!==null?100*shares/r.totalShares:null),r.definition]);
      } else if(r.kind==="failures") {
        if(r.start!==r.end || !text(r.security) || !optional(r.balance) ||
          (r.referenceUSD!==null && (!Number.isFinite(r.referenceUSD) || r.referenceUSD<=0 || r.referenceUSD>1e8)))
          throw Error("Check settlement balance, security and USD reference price.");
        result.failures.push([...base,r.security,number(r.balance),number(r.referenceUSD),
          number(r.balance!==null && r.referenceUSD!==null?r.balance*r.referenceUSD:null),r.definition]);
      } else if(r.kind==="positions") {
        if(r.start!==r.end || ![r.contract,r.category].every(text) ||
          !["Futures only","Futures and options"].includes(r.scope) ||
          ![r.long,r.short,r.spreading,r.openInterest].every(optional) ||
          (r.openInterest!==null && Math.max(r.long,r.short)+r.spreading>r.openInterest))
          throw Error("Check position category, scope and contracts against open interest.");
        const net=r.long===null || r.short===null?null:r.long-r.short;
        result.positions.push([...base,r.contract,r.category,r.scope,number(r.long),number(r.short),number(r.spreading),
          number(net),number(r.openInterest),number(r.openInterest && net!==null?100*net/r.openInterest:null),r.definition]);
      } else if(r.kind==="block") {
        if(![r.atsTrades,r.otherTrades,r.atsShares,r.otherShares].every(optional))
          throw Error("Supply nonnegative ATS and non-ATS counts or null for suppressed cells.");
        const pct=(a,b)=>a===null || b===null || !count(a+b) || a+b===0?null:100*a/(a+b);
        result.block.push([...base,r.definition,number(r.atsTrades),number(r.otherTrades),number(pct(r.atsTrades,r.otherTrades)),
          number(r.atsShares),number(r.otherShares),number(pct(r.atsShares,r.otherShares))]);
      } else if(r.kind==="registrations") {
        if(!text(r.registration) || !optional(r.firms) || !text(r.coverage))
          throw Error("Supply an aggregate registration category, coverage and firm count or null.");
        result.registrations.push([...base,r.registration,number(r.firms),r.coverage,r.definition]);
      } else {
        const products=["TBA","Specified pool","ARM","Hybrid ARM","CMO","CMBS","ABS","CBO","CDO","CLO"];
        const label=v=>v===null || text(v);
        const metric=v=>v===null || Number.isFinite(v) && v>=0 && v<=1e15;
        if(!products.includes(r.product) || ![r.issuerClass,r.vintage,r.rating,r.term].every(label) ||
           ![r.price,r.couponPct,r.volume].every(metric) || !text(r.volumeUnit) || !text(r.priceBasis) ||
           !["Reported","Capped","Suppressed"].includes(r.volumeStatus) ||
           (r.volumeStatus==="Suppressed")!==(r.volume===null) || !["Daily","Weekly","Monthly"].includes(r.frequency))
          throw Error("Check structured category, characteristics, published units and volume suppression.");
        result.structured.push([...base,r.product,r.issuerClass,r.vintage,r.rating,r.term,number(r.couponPct),
          number(r.price),r.priceBasis,number(r.volume),r.volumeUnit,r.volumeStatus,r.frequency,r.definition]);
      }
    }
  }
  return result;
}

// Volume comparisons use a single issuer's two columns and counting basis.
// Rates and credit categories overlap across operators and are never combined.
function venueVolumeReports(records,before,through) {
  return filedRecords(records,before,through).reverse().map(r=>{
    const m=r.volume,check=ok=>{if(!ok) throw Error("Check venue, dates, units and volume totals.");};
    check(r.period==="2026-09-30" && r.prior==="2025-09-30" && r.months===3 &&
      r.form==="10-Q" && r.period<=r.filed && r.unit==="USD millions" &&
      m && typeof m==="object" && !Array.isArray(m));
    for(const [label,pair] of Object.entries(m))
      check(label.trim() && Array.isArray(pair) && pair.length===2 &&
        pair.every(v=>Number.isSafeInteger(v) && v>=0 && v<1e12));
    const sum=(total,...pieces)=>{
      for(const i of [0,1]) check(m[total]?.[i]===pieces.reduce((v,key)=>v+m[key]?.[i],0));
    };
    let basis;
    if(r.cik==="0001758730") {
      check(r.issuer==="Tradeweb Markets Inc." && r.document==="tw-20260930.htm" &&
        r.accession==="0001758730-26-000144" && r.filed==="2026-10-29" && Object.keys(m).length===6);
      sum("Total rates","Rates cash","Rates derivatives");
      sum("Total credit","Cash credit","Credit derivatives, China bonds and U.S. cash EP");
      basis="Cash credit excludes derivatives, China bonds and U.S. electronically processed high-grade and high-yield activity. "+
        "These are total platform volumes for the quarter. Rates include derivatives.";
    } else {
      check(r.cik==="0001278021" && r.issuer==="MarketAxess Holdings Inc." &&
        r.document==="mktx-20260930.htm" && r.accession==="0001193125-26-450679" &&
        r.filed==="2026-11-06" && Object.keys(m).length===12);
      sum("Total rates","U.S. government bonds","Agency and other government bonds");
      sum("Total credit excluding SD PT","High grade excluding SD PT","High yield excluding SD PT",
        "Emerging markets","Eurobonds","Other credit");
      sum("Total trading excluding SD PT","Total rates","Total credit excluding SD PT");
      for(const group of ["High grade","High yield"])
        for(const i of [0,1]) check(m[group+" including SD PT"]?.[i]>=m[group+" excluding SD PT"][i]);
      basis="SD PT means single-dealer portfolio trades. The two high-grade and high-yield bases overlap. "+
        "Matched-principal activity counts both sides. U.S. government bonds are single-counted.";
    }
    const rows=Object.entries(m).map(([label,[prior,current]])=>({
      label,prior,current,change:current-prior,pct:prior===0?null:100*(current-prior)/prior
    }));
    return {...r,rows,basis};
  });
}

function mountVenueVolumeReports(panel) {
  const box=tn("details",undefined,"health-section");
  box.id="venue-volume-reports";
  box.append(tn("summary","Tradeweb and MarketAxess · Filed rates and credit volume"));
  panel.append(box);
  box.ontoggle=()=>{
    if(!box.open || box.childElementCount>1) return;
    const bar=tn("div",undefined,"monitor-controls"),date=tn("input"),venue=tn("select"),
      order=tn("select"),filter=tn("input"),status=tn("p","","val-note"),output=tn("div");
    status.setAttribute("role","status");
    date.type="date";date.value=date.max=report.as_of;
    filter.type="search";filter.maxLength=64;
    for(const [name,value] of [["Filed order","reported"],["Current volume","volume"],["Change","delta"]])
      order.add(new Option(name,value));
    for(const [label,ctl] of [["Volumes filed through",date],["Platform",venue],["Filter measures",filter],["Order",order]]) {
      const tag=tn("label",label+" ");
      ctl.setAttribute("aria-label",label);
      tag.append(ctl);
      bar.append(tag);
    }
    const number=n=>n.toLocaleString("en-US"),signed=n=>(n>0?"+":"")+number(n);
    function draw() {
      const saved=venue.value;
      venue.replaceChildren();
      output.replaceChildren();
      venue.disabled=order.disabled=filter.disabled=true;
      let docs;
      try {docs=venueVolumeReports(report.venue_volume_reports,report.as_of,date.value);}
      catch {
        status.textContent=date.value && date.validity.valid?"Could not reconcile venue reports.":
          "Choose a filing cutoff through "+report.as_of+".";
        return;
      }
      if(!docs.length) {status.textContent="No eligible volume filings.";return;}
      for(const doc of docs) venue.add(new Option(doc.issuer,doc.cik));
      if(docs.some(doc=>doc.cik===saved)) venue.value=saved;
      const selected=docs[venue.selectedIndex];
      venue.disabled=order.disabled=filter.disabled=false;
      const rows=selected.rows.filter(x=>x.label.toLowerCase().includes(filter.value.trim().toLowerCase()));
      if(order.value==="volume") rows.sort((a,b)=>b.current-a.current);
      if(order.value==="delta") rows.sort((a,b)=>b.change-a.change);
      status.textContent=rows.length+" matching measures · Three months ended · "+selected.unit+" · "+
        selected.issuer+" · 10-Q filed "+selected.filed+". "+selected.basis;
      if(!rows.length) return;
      const url=selected.source;
      output.append(terminalTable(["Reported measure",selected.prior,selected.period,"Change","Change %"],
        rows.map(r=>[r.label,number(r.prior),number(r.current),signed(r.change),
          r.pct===null?"—":(r.pct>0?"+":"")+r.pct.toFixed(2)+"%"])),
        documentLink(selected.section,url),tn("span"," · "),documentLink(selected.accession,selected.index),
        tn("p","Issuer platform volumes only. Overlapping measures and different conventions prevent a market total. "+
          "No TRACE market share, sentiment, issue breadth or separate Rule 144A coverage.","val-note"));
    }
    date.oninput=filter.oninput=order.onchange=draw;
    venue.onchange=()=>{filter.value="";draw();};
    box.append(bar,status,output);
    draw();
  };
}

// Compare only explicitly aligned weekly or calendar-month cells. Suppressed
// or partial venue totals remain inspectable in the original evidence table.
function matchedActivityPeriods(rows,cutoff) {
  activityRows(rows,cutoff);
  const revisions=new Map(),series=new Map();
  for(const r of rows) {
    if(r.known>cutoff || !["otc","ats"].includes(r.kind)) continue;
    const cell=JSON.stringify([r.kind,r.source,r.id,r.universe,r.end]);
    if(!revisions.has(cell) || revisions.get(cell).known<r.known) revisions.set(cell,r);
  }
  for(const r of revisions.values()) {
    if(!["Weekly","Monthly"].includes(r.frequency) || typeof r.definition!=="string" ||
       !r.definition.trim() || r.definition.length>120) continue;
    const isATS=r.kind==="ats",finish=new Date(r.end);
    const start=new Date(r.end),prior=new Date(r.end);
    if(r.frequency==="Weekly") {
      start.setUTCDate(start.getUTCDate()-6);
      prior.setUTCDate(prior.getUTCDate()-7);
    } else {
      finish.setUTCMonth(finish.getUTCMonth()+1,0);
      if(finish.toISOString().slice(0,10)!==r.end) continue;
      start.setUTCDate(1);
      prior.setUTCDate(0);
    }
    if(r.start!==start.toISOString().slice(0,10)) continue;
    const venue=isATS?"ATS aggregate":r.market+" · "+r.venue;
    const key=JSON.stringify([r.kind,r.source,r.id,r.universe,r.frequency,r.definition,
      isATS?null:r.market,isATS?null:r.venue]);
    if(!series.has(key)) series.set(key,new Map());
    const shares=isATS?(r.complete && r.facilities.every(f=>f.shares!==null)?
      r.facilities.reduce((n,f)=>n+f.shares,0):null):r.shares;
    series.get(key).set(r.end,{venue,shares,prior:prior.toISOString().slice(0,10),r});
  }
  const output=[];
  for(const points of series.values()) for(const {venue,shares,prior,r} of points.values()) {
    const earlier=points.get(prior),previous=earlier?.shares??null;
    const roster=record=>JSON.stringify(record.facilities.map(q=>q.name.trim().toUpperCase()).sort());
    const changed=earlier && r.kind==="ats" && roster(earlier.r)!==roster(r);
    const status=!earlier?"Missing prior period":changed?"Different venue population":previous===null || shares===null?
      "Missing or incomplete shares":previous===0?"Zero base":"Comparable as supplied";
    output.push({venue,source:r.source,id:r.id,universe:r.universe,definition:r.definition,
      prior,end:r.end,known:r.known,priorKnown:earlier?.r.known??null,shares,previous,status,
      change:changed || previous===null || shares===null?null:shares-previous,
      pct:!changed && previous>0 && shares!==null?100*(shares-previous)/previous:null});
  }
  return output.sort((a,b)=>b.end.localeCompare(a.end));
}

// Published SEC research and issuer notices, independent of the optional
// local file. Keep each study's population, denominator and vintage together.
function secMarketStudies(through,asOf,minimum=10000) {
  const day=d=>typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  if(!day(through) || !day(asOf) || through>asOf) throw Error("Choose a valid date through the report date.");
  const studies=[], files="https://www.sec.gov/files/";
  const ats="ATS and listed stocks", otc="OTC equities", short="Short interest and liquidity";
  function add(topic,id,title,period,source,note,headers,values,thresholds) {
    const [issued,available,url,reference]=source;
    if(available>through) return;
    studies.push({topic,id,title,period,note,headers,thresholds,
      rows:values.map(cells=>({cells,issued,available,url,reference}))});
  }
  // Office of Analytics and Research, File 4-913. Only the published
  // takeaways are used. The first and last hours refer to ATS volume alone.
  const night=(page,reference)=>["2026-09-10","2026-09-10",
    files+"2026_TM_Overnight_Trading_Roundtable_Memo_090926.pdf#page="+page,"SEC staff · 4-913 · "+reference];
  const overnight="August 2026 · listed NMS stocks · 8 pm to 4 am Eastern";
  add(ats,"overnight","Overnight volume",overnight,night(9,"pp. 6 and 9"),
    "All overnight trading. Each overnight session begins on the preceding evening. Month and year changes compare August with July 2026 and August 2025. Staff combined corrected SIP messages with eligible TRF reports, including some suppressed from public display.",
    ["Daily average","Unit","Level","Month change %","Year change %","Mean % of all NMS volume"],
    [["Shares","Million shares",144.6,-27,359,0.9],["Value","USD billion",7.4,-32,249,0.8]]);
  add(ats,"timing","Overnight ATS timing",overnight,night(14,"Figure 3 · pp. 13–14"),
    "Percent of overnight ATS volume within each hour on a typical trade date. The last-hour estimates are approximate. The SEC separately attributes two non-ATS spikes to special-price batch reports. The figures cannot identify a dark venue or an individual order.",
    ["Eastern time","Of ATS shares %","Of ATS value %","Precision"],
    [["8 pm to 9 pm",21.2,19.3,"Reported"],["3 am to 4 am",10.6,10.5,"Approximate"]]);
  add(ats,"breadth","Overnight participation and concentration",overnight,night(17,"pp. 17 and 21"),
    "Each count requires at least one trade. The 100 most active stocks are selected separately in each session. Their shares of volume measure stock concentration, not venue concentration.",
    ["Session","Measure","Value","Unit"],
    [["Overnight","Average per trade date",4208,"Stocks"],["Overnight","Any day in month",8335,"Stocks"],
     ["Overnight","Every trade date",1814,"Stocks"],["Overnight","Top 100 share volume",82,"% of session"],
     ["Regular hours","Top 100 share volume",34,"% of session"]]);
  const sample="May 7–11, 2012 · listed NMS stocks";
  const non=(page,ref)=>["2014-03-20","2014-03-20",
    "https://www.sec.gov/dera/staff-papers/white-papers/otc-trading-white-paper-03-2014.pdf#page="+page,
    "SEC DERA · Non-ATS OTC trading · "+ref];
  add(ats,"venues","ATS and non-ATS estimates",sample,non(7,"Table 1"),
    "Off-exchange trading in listed stocks. ATS volume is adjusted for odd lots and unidentified venues. Reported shares use all TAQ volume. The last column divides each rounded share count by 10.72 billion off-exchange shares. Dollar totals can differ due to rounding.",
    ["Venue group","Shares (bn)","USD (bn)","Of all shares %","Of all USD %","Calculated % of off-exchange shares"],
    [["All off-exchange",10.72,325.40,30.79,28.31,null],
     ["ATS estimate",4.19,130.06,12.04,11.31,100*4.19/10.72],
     ["Non-ATS estimate",6.53,195.33,18.75,16.99,100*6.53/10.72]]);
  add(ats,"participants","Non-ATS participant concentration",sample,non(10,"Table 3 and p. 8"),
    "255 broker-dealers reported non-ATS off-exchange activity in this sample. Rank groups overlap. Percentages use non-ATS activity only. The sample excludes unfilled orders and aggregates fills by order. The table lacks the firm-level shares needed for a concentration index.",
    ["Largest firms","Of non-ATS shares %","Of non-ATS USD %","Average order (shares)","Average aggregate fill (shares)"],
    [[3,35,32.34,894,355],[5,45.41,44.84,1154,365],[10,66.58,65.35,1186,337],[20,84.81,84.95,1320,360]]);
  const atsStudy=(page,ref)=>["2013-10","2013-11-01",
    "https://www.sec.gov/divisions/riskfin/whitepapers/alternative-trading-systems-10-2013.pdf#page="+page,
    "SEC DERA · ATS study · "+ref];
  add(ats,"orders","ATS orders and fills",sample,atsStudy(8,"pp. 7–8, Table 3"),
    "26 identified venues. This October issue appears after month-end. Orders and aggregated fills are distinct from trades. Percentages include an adjustment for missing venues. The prose and Table 3 disagree on two concentration figures, so both are shown for review. Rank groups overlap.",
    ["Group","Orders (m)","Fills (m)","Of ATS shares % · table","Of ATS USD % · table","Source check"],
    [["All reporting",2890,32,88.70,88.70,"Partial coverage"],
     ["Top 5",1495,18,48.16,49.02,"Review · p. 7 says 47.07% of shares"],
     ["Top 10",2296,28,75.01,76.27,"Review · p. 8 says 76.72% of USD"]]);

  // The two papers share a sample week, but their populations and issue dates differ.
  // Percentages within a venue group cannot supply block counts or share volume.
  const block="Block trading", nonSample=sample+" · 6,684 stocks in the study";
  const tradeSource=non(16,"Table 7, Figure 3 and pp. 3, 11–12");
  const tradeScope="Percent of trades within each venue group. Staff separated fills, excluded odd lots and removed electronic communication networks where possible. A broker may combine smaller executions into a large customer trade. Counts and share volumes by size are unavailable.";
  const bands=[
    [100,"100",71.21,69.58,38.90],[101,"101–199",2.36,0.73,4.22],
    [200,"200–299",12.01,13.09,13.87],[300,"300–399",4.86,5.77,7.75],
    [400,"400–499",2.67,2.86,4.34],[500,"500–999",4.48,5.13,12.00],
    [1000,"1,000–4,999",2.20,2.58,14.13],[5000,"5,000–9,999",0.14,0.16,2.27],
    [10000,"10,000+",0.07,0.10,2.53]
  ];
  const thresholds=bands.filter(([low])=>low>=500).map(([low])=>low);
  if(!thresholds.includes(minimum)) throw Error("Choose a published trade size boundary.");
  const selected=bands.filter(([low])=>low>=minimum);
  add(block,"blockTrades","Trade frequency by minimum size",nonSample,tradeSource,
    "The study defines a block as 10,000 shares or more. Smaller cutoffs provide context. Calculated percentages sum rounded bands from Table 7. The text on page 11 gives selected comparisons. "+tradeScope,
    ["Venue group","Minimum shares","Calculated % of trades","Study text %","Check","Included size bands (shares)"],
    [["Exchanges",null,null],["Dark ATS",7.97,0.10],["Non-ATS OTC",30.92,2.53]].map(([group,large,blocks],i)=>{
      const reported=minimum===10000?blocks:minimum===500?large:null;
      const sum=selected.reduce((total,row)=>total+Math.round(row[i+2]*100),0)/100;
      return [group,minimum,sum,reported,reported===null?"Table only":sum===reported?"Matches":"Review rounding",
        selected.map(row=>row[1]).join(" + ")];
    }),thresholds);
  add(block,"tradeBands","Trades by size band",nonSample,tradeSource,tradeScope+
    " Each column uses its own total. Published percentages may sum to slightly more or less than 100% due to rounding.",
    ["Shares per trade","Exchanges %","Dark ATS %","Non-ATS OTC %"],bands.map(([,label,...values])=>[label,...values]));
  add(block,"nonOrders","Non-ATS orders and aggregate fills by size",nonSample,non(16,"Table 6, Figure 2 and pp. 3, 5, 8–11"),
    "Non-ATS OTC orders require at least one fill. Staff combined the fills for each order. Each column uses its own count, including odd lots. A partially filled block order can have a smaller aggregate fill. The columns cannot establish a fill rate.",
    ["Shares","% of orders","% of aggregate fills"],
    [["Under 100",20.80,17.36],["100",30.81,51.13],["101–199",3.34,2.42],["200–299",10.98,10.78],
     ["300–399",6.14,4.98],["400–499",3.43,2.68],["500–999",9.50,5.69],["1,000–4,999",11.19,4.30],
     ["5,000–9,999",1.80,0.40],["10,000+",2.00,0.27]]);
  const atsSample=sample+" · 6,680 stocks in the study";
  add(block,"atsBlocks","ATS orders and aggregate fills",atsSample,atsStudy(9,"Figure 1 and pp. 3–4, 8–9"),
    "Selected size categories across 26 identified ATS venues. Each percentage uses the full count of orders or aggregate fills, including odd lots. Staff combined fills by order. The study omits four stocks with no ATS orders or executions. Keep the other paper’s non-ATS sample separate.",
    ["Size category","% of orders","% of aggregate fills"],[["Blocks · 10,000+ shares",0.33,0.10],["Odd lots",1.16,6.30]]);
  add(block,"blockVenues","Variation across dark ATS venues",atsSample,atsStudy(11,"Table 4 and pp. 9–11"),
    "The paper compares 14 dark venues, each above 1% of all ATS dollar volume. Statistics describe each venue’s percentage of trades in a size band. The first band starts at 100 shares. The dark classification is approximate. The source uses trades in Table 4 and orders in the accompanying discussion.",
    ["Shares per trade","Minimum %","Lower quartile %","Median %","Upper quartile %","Maximum %","Mean %"],
    [["10,000+",0.02,0.06,0.08,0.10,20.60,1.57],["5,000–9,999",0.07,0.11,0.18,0.22,3.29,0.40],
     ["100",33.63,63.77,67.17,71.23,75.14,65]]);
  // Issuer claims enter on the day after filing. The final filing's
  // submission header supplies its filed date, CIK and document name.
  const root="https://www.sec.gov/Archives/edgar/data/1720893/";
  const events=[
    ["2026-12-18","2026-12-19","0001104659-26-139112","tm2632303d1_8k.htm","8-K · Items 1.03 and 8.01",
      "2026-12-17","BX Liquidation","Plan effective. Common shares cancelled, subject to the plan’s distribution evidence exception. Issuer says OTC Pink quotation ends."],
    ["2026-11-17","2026-11-18","0001104659-26-129119","tm2630073d1_nt10q.htm","NT 10-Q · Part III",
      "2026-11-13","BX Liquidation","Issuer reports its name changed from BioXcel Therapeutics. OTC Pink symbol still BTAIQ at filing."],
    ["2026-10-30","2026-10-31","0001104659-26-120737","tm2624733d2_8k.htm","8-K · cover note",
      "2026-09-08","BioXcel Therapeutics","Issuer reports Nasdaq trading suspended and OTC Pink trading began as BTAIQ. Form 25 still unfiled at this report."]
  ].filter(([,available])=>available<=through);
  if(events.length) studies.push({topic:otc,id:"events",title:"Issuer notices · BTAIQ",period:"Common stock · CIK 0001720893",
    note:"One issuer’s dated reports. Each notice is eligible the day after filing. Check the filings for legal terms. This selection cannot establish a current quote, recovery value or delisting date.",
    headers:["Event date","Issuer","Reported event"],rows:events.map(([issued,available,accession,doc,section,...cells])=>{
      const folder=root+accession.replaceAll("-","")+"/";
      return {cells,issued,available,reference:section+" · "+accession,url:folder+doc,
        proof:folder+accession+(accession.endsWith("139112")?".txt":"-index.htm")};
    })});
  add(otc,"quotes","Quoted OTC equities", "Calendar 2019 · average daily activity",
    ["2020-09-16","2020-09-16",files+"rules/final/2020/33-10842.pdf#page=220","SEC · 33-10842 · Table 2 and notes 642–645"],
    "The SEC estimates 9,998 quoted OTC securities on an average day. These categories overlap. The priced-quote and dollar-volume estimates are lower bounds. A quotation does not prove a trade. These securities are separate from off-exchange activity in listed NMS stocks.",
    ["Measure","% of quoted OTC securities","Definition"],
    [["Priced quote",93,"Bid or offer at day close"],["Piggyback eligible",90,"SEC historical quotation eligibility estimate"],
     ["Traded",44,"Positive daily trading volume"],["Inactive",2,"No reported volume in the last year"],
     ["Above $100,000",8,"Average daily dollar volume over the previous 60 calendar days"]]);
  add(short,"flow","Short-sale activity and market making","February 2–6, 2026 · CAT analysis",
    ["2026-12-11","2026-12-17",files+"rules/proposed/2026/34-107135.pdf#page=70","SEC proposed rule · 34-107135 · note 127"],
    "The SEC counted short sales involving the bona fide market making flag. The proposal was issued December 11 and its Federal Register version published December 17. Each percentage uses a different denominator. None measures outstanding short interest or days to cover.",
    ["Short-sale measure","% involving market making"],[["Shares",51],["Trades",37.6],["Dollar volume",4.8]]);
  const pilot=["2007-02-06","2007-02-12",files+"news/studies/2007/regshopilot020607.pdf#page=62",
    "SEC Office of Economic Analysis · Regulation SHO pilot · Table 3, Panel A"];
  const cohorts=["Listed · pilot","Listed · control","Nasdaq NM · pilot","Nasdaq NM · control"];
  for(const [id,title,definition,values] of [
    ["cover","Days to cover","Monthly short interest in shares divided by average daily shares traded in the same month. A cohort mean cannot give an individual security’s exit time.",
      [[6.14,6.87,0.73],[6.28,7.03,0.75],[6.64,7.91,1.27],[6.49,8.07,1.58]]],
    ["interest","Short interest","Monthly short interest as a percentage of shares outstanding. Short-sale volume measures a separate flow.",
      [[3.62,4.01,0.39],[3.75,4.25,0.49],[5.23,5.94,0.71],[5,5.60,0.60]]],
    ["volume","Short-sale volume","Short-sale shares as a percentage of total shares traded. This is a flow over a period.",
      [[24.41,26.32,1.91],[24.27,24.16,-0.11],[36.08,37.76,1.68],[35.55,35.75,0.20]]]
  ]) {
    const units=id==="cover"?"days":"%",delta=id==="cover"?"days":"pp";
    add(short,id,title+" · pilot cohorts","2005 · four months before May 2 vs six months from May 2",pilot,
      definition+" The report is dated February 6 with a February 12 page footer. Changes calculated from displayed averages can differ from SEC changes due to rounding. No borrow rate or squeeze forecast.",
      ["Cohort","Before ("+units+")","During ("+units+")","SEC change ("+delta+")","Calculated change ("+delta+")","Check"],
      values.map(([before,during,change],i)=>{
        const difference=(Math.round(during*100)-Math.round(before*100))/100;
        return [cohorts[i],before,during,change,difference,change===difference?"Matches":"Review rounding"];
      }));
  }
  return studies;
}

function secMarketCSV(id,through,asOf,minimum) {
  const study=secMarketStudies(through,asOf,minimum).find(s=>s.id===id);
  if(!study) throw Error("Choose an eligible SEC study or notice.");
  return [["Evidence through","Topic","Study","Coverage",...study.headers,
    "Issued or filed","Eligible from","Source reference","Original","Filing evidence","Scope and method"],
    ...study.rows.map(r=>[through,study.topic,study.title,study.period,...r.cells,
      r.issued,r.available,r.reference,r.url,r.proof??"",study.note])];
}

function mountSECMarketStudies(panel) {
  const box=tn("details",undefined,"health-section");
  box.id="sec-market-studies";
  box.append(tn("summary","SEC studies and issuer notices · ATS, blocks, OTC equities and short interest"));
  panel.append(box);
  box.ontoggle=()=>{
    if(!box.open || box.childElementCount>1) return;
    const controls=tn("div",undefined,"monitor-controls"),date=tn("input"),topic=tn("select"),table=tn("select");
    date.type="date";
    date.max=date.value=report.as_of;
    for(const [name,input] of [["Evidence through",date],["Market topic",topic],["Evidence table",table]]) {
      const label=tn("label",name+" ");
      input.setAttribute("aria-label",name);
      label.append(input);
      controls.append(label);
    }
    const size=tn("select"), sizeLabel=tn("label","Minimum shares ");
    size.setAttribute("aria-label","Minimum shares");
    sizeLabel.append(size);
    const minimum=()=>sizeLabel.isConnected?Number(size.value):undefined;
    const status=tn("p",undefined,"val-note"), output=tn("div");
    status.setAttribute("role","status");
    const exportButton=tb("Export SEC table",()=>{
      draw();
      if(!exportButton.disabled) terminalCSV(secMarketCSV(table.value,date.value,report.as_of,minimum()),
        "sec-market-"+table.value+(sizeLabel.isConnected?"-"+size.value:"")+"-"+date.value+".csv");
    });
    controls.append(exportButton);
    function draw() {
      const savedTopic=topic.value, savedTable=table.value, savedMinimum=minimum();
      topic.replaceChildren();
      table.replaceChildren();
      output.replaceChildren();
      topic.disabled=table.disabled=exportButton.disabled=true;
      let studies;
      try { studies=secMarketStudies(date.value,report.as_of,savedMinimum); }
      catch(error) { sizeLabel.remove(); status.textContent=error.message; return; }
      if(!studies.length) {sizeLabel.remove(); status.textContent="No eligible SEC study or notice in this selection.";return;}
      const topics=new Set(studies.map(s=>s.topic));
      for(const name of topics) topic.add(new Option(name,name));
      if(topics.has(savedTopic)) topic.value=savedTopic;
      const available=studies.filter(s=>s.topic===topic.value);
      for(const s of available) table.add(new Option(s.title,s.id));
      if(available.some(s=>s.id===savedTable)) table.value=savedTable;
      const study=available[table.selectedIndex], first=study.rows[0];
      const events=study.id==="events";
      if(!study.thresholds) sizeLabel.remove();
      else if(!sizeLabel.isConnected) {
        size.replaceChildren();
        for(const n of study.thresholds) size.add(new Option(n.toLocaleString("en-US")+(n===10000?" · blocks":""),String(n)));
        size.value=String(savedMinimum??10000);
        controls.insertBefore(sizeLabel,exportButton);
      }
      status.textContent=study.period+" · "+(events?study.rows.length+" filing records":
        "Issued "+first.issued+" · eligible from "+first.available)+". Historical selection. No live feed.";
      const format=v=>typeof v==="number"?v.toLocaleString("en-US",{maximumFractionDigits:2}):v??"—";
      const headers=events?[...study.headers,"Filed","SEC evidence"]:study.headers;
      const cells=study.rows.map(r=>{
        const row=r.cells.map(format);
        if(events) {
          const proof=tn("span");
          proof.append(documentLink(r.reference,r.url)," · ",documentLink("Filing record",r.proof));
          row.push(r.issued,proof);
        }
        return row;
      });
      const region=terminalTable(headers,cells);
      region.tabIndex=0;
      region.setAttribute("role","region");
      region.setAttribute("aria-label",study.title);
      output.append(region);
      if(!events) output.append(documentLink(first.reference,first.url));
      output.append(tn("p",study.note,"val-note"));
      if(region.scrollWidth>region.clientWidth) status.textContent+=" Scroll across for all columns.";
      topic.disabled=table.disabled=exportButton.disabled=false;
    }
    date.oninput=topic.onchange=table.onchange=size.onchange=draw;
    box.append(controls,status,output);
    draw();
  };
}

// Public research and regulatory notices only. Keep the paper date distinct
// from release, and every grade and registration panel on its own basis.
function bondActivityViews(through,asOf) {
  const day=d=>typeof d==="string" && /^[1-9]\d{3}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  if(!day(through) || !day(asOf) || through>asOf) throw Error("Choose a publication date within this report.");
  const views=[],files="https://www.sec.gov/files/";
  if(through>="2026-09-24") {
    const paper=files+"dera-trade-size-caps-corp-bonds-2609.pdf#page=";
    const release="https://www.sec.gov/about/divisions-offices/division-economic-risk-analysis/staff-papers-analyses/trade-size-caps-corporate-bond-trades";
    // Table 1 totals by side [par USD bn, trades]. Table 3 by original issue
    // size [CUSIPs, mean and median par %, mean and median trade %]. Table 4
    // [year, CUSIPs, par USD bn, CUSIPs by band, par %, trade %].
    const panels=[
      {panel:"B.1",annualPage:37,sidePage:27,sides:[[3024.9,15919764],[12355.2,31796057],[12775.9,20430296]],
        issues:[[36939,22.1,6.9,3,0.1],[14325,2.1,0,1,0],[5094,31.8,32.8,2.4,1.1],[5815,39.9,40.2,3,1.9],[3235,50.6,51.1,4.5,2.9]],
        annual:[
          [2018,17772,3345.8,[16008,13190,10622,8077,6075,2249],[3.7,13.2,33.3,22.3,19.4,8.1],[75.2,16.7,6,1.4,0.6,0.1]],
          [2019,19234,3625.4,[17209,14072,11257,8481,6370,2487],[3.7,14,32.4,21.4,19.6,8.9],[73.8,18,6.1,1.4,0.6,0.1]],
          [2020,19582,3890.4,[17347,14609,11722,8631,6609,2393],[3.1,14.3,34.7,21.7,18.9,7.4],[70.7,19.7,7.3,1.5,0.7,0.1]],
          [2021,18967,3517.9,[16642,14414,11947,9054,6759,2401],[3.1,14.7,34.6,21.7,18.5,7.4],[71.4,19.4,7,1.5,0.6,0.1]],
          [2022,19047,3942.1,[16873,14612,12131,9242,6798,2480],[4.8,15.5,32.9,21.1,18.2,7.4],[78.7,15.2,4.7,1,0.4,0.1]],
          [2023,21483,4379.7,[19280,15788,12520,9421,7124,2685],[5.2,16.1,32.2,20.8,18.3,7.4],[80.4,14.3,4,0.9,0.4,0.1]],
          [2024,24735,5455.8,[22522,17697,13560,10603,8330,3454],[4.7,15.8,31.5,20.3,18.7,8.8],[79.7,14.8,4.2,0.9,0.4,0.1]]
        ]},
      {panel:"C.1",annualPage:39,sidePage:27,sides:[[1134.1,4984886],[4519.5,7806772],[4736,6620993]],
        issues:[[91837,18.3,0,8.7,0],[62156,5,0,2.5,0],[2976,68.1,77.4,25.2,17.8],[3562,76.8,81.9,35,37.8],[1932,84.2,88.9,42.6,48.9]],
        annual:[
          [2018,19624,1485.7,[15368,11002,6567,3650,2235,597],[3.3,17.1,48.1,17,10.5,4],[65.7,22.8,9.9,1.2,0.4,0.1]],
          [2019,21015,1524.2,[17092,10739,6060,3460,2242,657],[3.4,17.3,46.7,17.3,10.9,4.4],[66,22.9,9.4,1.2,0.4,0.1]],
          [2020,25660,1764,[20860,13207,7061,3929,2582,796],[2.9,17.3,45.2,17.7,12,4.8],[64.3,23.9,10,1.3,0.5,0.1]],
          [2021,28088,1395.8,[22917,13665,7227,3761,2276,654],[3.2,18.2,45.6,17.4,11.3,4.3],[65.4,23.5,9.4,1.2,0.4,0.1]],
          [2022,28845,1361.6,[23780,12383,6309,3334,2061,646],[3.2,18.2,45.8,17,11.1,4.6],[66.1,23.1,9.2,1.1,0.4,0.1]],
          [2023,35547,1344.1,[30365,13752,6056,3255,1967,652],[3.3,16.7,45.6,17.8,11.3,5.3],[69.2,20.5,8.7,1.2,0.4,0.1]],
          [2024,41636,1514.2,[35823,15771,6452,3633,2295,771],[3.2,14.9,42.2,19.3,13.4,7.1],[70.7,19.4,8.1,1.3,0.4,0.1]]
        ]},
      {panel:"A.1",annualPage:35,sidePage:26,sides:[[4159,20904650],[16874.7,39602829],[17511.9,27051289]],
        issues:null,
        annual:[
          [2018,34299,4830.5,[29830,21867,15393,10855,7913,2784],[3.6,14.4,37.8,20.6,16.7,6.9],[72.5,18.4,7.1,1.3,0.5,0.1]],
          [2019,38281,5149.5,[33103,23406,16169,11165,8208,3078],[3.6,15,36.6,20.2,17.1,7.5],[71.6,19.4,7,1.3,0.6,0.1]],
          [2020,42986,5654.4,[36895,25910,17159,11423,8516,3060],[3,15.2,38,20.5,16.7,6.6],[68.7,20.9,8.1,1.5,0.6,0.1]],
          [2021,45294,4913.7,[38639,26585,17861,11947,8606,2993],[3.1,15.7,37.7,20.5,16.5,6.5],[69.7,20.5,7.7,1.4,0.6,0.1]],
          [2022,46138,5303.8,[39631,25597,17288,11773,8433,3027],[4.4,16.2,36.2,20.1,16.4,6.7],[76.2,16.7,5.5,1,0.4,0.1]],
          [2023,54868,5723.8,[48097,28030,17355,11745,8575,3259],[4.7,16.2,35.3,20.1,16.6,6.9],[78.5,15.3,4.8,0.9,0.4,0.1]],
          [2024,63846,6970,[56532,31723,18553,13074,9908,4089],[4.4,15.6,33.8,20.1,17.6,8.4],[78.3,15.5,4.8,0.9,0.4,0.1]]
        ]},
      {panel:"B.2",annualPage:38,sidePage:27,sides:[[315.1,413706],[2087.6,1008602],[2237.2,1060632]],
        issues:[[6918,44.3,47.7,15.4,8.9],[95,18,0,9,0],[1026,38.3,40.5,9.5,6.8],[2052,43.8,45.5,9.3,8.1],[899,54.5,57.3,13.5,12.5]],
        annual:[
          [2018,2761,557.8,[1417,2466,2450,1846,1419,536],[0.4,7.5,33.2,24.4,23,11.4],[33.3,33.1,23.7,6.3,3,0.5]],
          [2019,2920,607.8,[1634,2617,2543,1964,1531,611],[0.4,8.1,32,23.5,23.2,12.8],[28.1,37.2,24.6,6.3,3.1,0.6]],
          [2020,3193,661.2,[1904,2804,2757,2136,1588,590],[0.4,9.2,34.8,23.6,21.7,10.3],[25.2,40,25.5,6.1,2.8,0.5]],
          [2021,3240,649.7,[2196,2990,2894,2251,1702,584],[0.4,9.8,35.3,24,21.7,8.8],[23.2,42.1,25.4,6,2.7,0.4]],
          [2022,3298,637.7,[2357,3020,2972,2306,1662,506],[0.6,10.6,36.3,23.8,20.6,8.2],[26.5,42.3,23.3,5.3,2.3,0.3]],
          [2023,3844,615.7,[2399,3176,3232,2318,1779,578],[0.7,11.2,36.5,22.8,20.9,7.9],[29.1,41.6,22,4.8,2.2,0.3]],
          [2024,4003,910.2,[2838,3387,3443,2751,2155,841],[0.6,10.3,34.4,23.3,21.3,10.2],[27.9,41.8,22.3,5.2,2.4,0.4]]
        ]},
      {panel:"C.2",annualPage:40,sidePage:28,sides:[[702.1,1072527],[4499.6,2720502],[4761.7,2886053]],
        issues:[[10007,78.7,85.2,47.7,44.2],[163,50.6,65.3,35.4,30.8],[2162,77.4,82.2,39.8,37.5],[2974,80.2,83.2,41.8,39.1],[972,86.2,89.7,51.9,52.1]],
        annual:[
          [2018,3131,979.2,[1867,2759,2689,2062,1388,349],[0.3,12.5,56.8,17.1,9.2,4.1],[10.2,44,40.3,4.2,1.2,0.1]],
          [2019,3068,1078.3,[1969,2774,2694,2082,1523,417],[0.4,12.8,55.1,17.3,10,4.3],[13.4,43.6,37.6,4.1,1.2,0.1]],
          [2020,3762,1468.1,[2430,3404,3362,2675,1915,536],[0.5,13.9,54.2,17.5,10.3,3.7],[14.3,44.3,36.1,4,1.2,0.1]],
          [2021,4382,1580.3,[2904,4018,3875,3044,2154,611],[0.6,14.4,54.1,17.2,10.2,3.5],[17.1,44.8,33.2,3.6,1.1,0.1]],
          [2022,3741,1521.1,[2478,3399,3322,2535,1783,541],[1,17.1,52.5,16.5,9.5,3.5],[23.2,46.9,26.2,2.8,0.8,0.1]],
          [2023,3905,1486.1,[2485,3410,3350,2575,1748,453],[1,16.3,54.8,16.2,8.7,2.9],[24.6,44.2,27.6,2.8,0.7,0.1]],
          [2024,4284,1850.3,[2827,3771,3704,2980,2199,658],[0.9,14.6,53.2,17.9,10,3.4],[25.9,42.4,27.5,3.2,0.9,0.1]]
        ]},
      {panel:"A.2",annualPage:36,sidePage:26,sides:[[1017.2,1486233],[6587.3,3729104],[6999,3946685]],
        issues:null,
        annual:[
          [2018,5403,1537,[3193,4803,4747,3658,2675,865],[0.4,10.7,48.2,19.8,14.2,6.7],[18.1,40.3,34.6,4.9,1.8,0.3]],
          [2019,5609,1686.1,[3526,5056,4906,3836,2931,1002],[0.4,11.1,46.7,19.6,14.8,7.4],[18.1,41.5,33.4,4.8,1.8,0.3]],
          [2020,6401,2129.3,[4183,5699,5631,4489,3327,1099],[0.4,12.4,48.2,19.4,13.9,5.7],[17.3,43.1,33.2,4.6,1.6,0.2]],
          [2021,6991,2230,[4968,6434,6221,4960,3702,1181],[0.5,13.1,48.6,19.2,13.6,5.1],[18.7,44.1,31.3,4.2,1.5,0.2]],
          [2022,6546,2158.8,[4724,5975,5859,4545,3292,1026],[0.9,15.1,47.7,18.6,12.8,4.9],[24,45.8,25.5,3.4,1.2,0.2]],
          [2023,7291,2101.8,[4751,6163,6180,4600,3366,1020],[0.9,14.8,49.4,18.2,12.3,4.4],[25.7,43.5,26.2,3.3,1.1,0.1]],
          [2024,7693,2760.4,[5506,6639,6610,5295,4116,1463],[0.8,13.2,47,19.7,13.7,5.7],[26.4,42.3,26,3.8,1.3,0.2]]
        ]}
    ];
    const bands=["≤ $100k","Over $100k to $1m","Over $1m to $5m","Over $5m to $10m","Over $10m to $25m","Over $25m"];
    const issueSize=["All sizes","Under $100m","$100m to under $500m","$500m to under $1bn","$1bn or more"];
    const sides=["Interdealer","Customer buy","Customer sell"];
    const source="SEC DERA · Trade Size Caps in Corporate Bond Trades";
    const scope="US secondary corporate bond trades. Staff excluded ATS trades and reports with missing data. "+
      "An issue may trade in multiple bands or credit grades. Do not add CUSIP counts.";
    for(const {panel,annualPage,sidePage,sides:totals,annual,issues} of panels) {
      const registered=panel.endsWith(".1"), ig=panel.startsWith("B"), both=panel.startsWith("A");
      const product=registered?"Registered corporate":"Rule 144A corporate";
      const grade=both?"Both grades":ig?"Investment grade":"Non-investment grade";
      const cap=both?null:ig?5000000:1000000;
      const threshold=both?"Caps depend on grade. Combined cap rates are withheld.":
        "The study treats par strictly above $"+(cap/1000000)+" million as capped.";
      const add=(key,title,period,reference,page,note,headers,rows,year="")=>{
        views.push({id:key+"-"+panel+(year?"-"+year:""),product,title,grade,year,period,source,reference,
          issued:"2026-09-23",available:"2026-09-24",publication:release,url:paper+page,
          scope,method:note,headers,rows});
      };
      const table="Table 4 · "+panel+" · p. "+annualPage;
      const caveat=registered?" The 2018 grade panels exceed the combined par total by $1bn. Each panel retains its published figure.":"";
      const aggregates=annual.map(([year,count,par,,p,t],i)=>{
        const prior=annual[i-1];
        const capped=values=>values.slice(ig?3:2).reduce((s,n)=>s+Math.round(n*10),0)/10;
        return [year,count,prior?count-prior[1]:null,par,
          prior?(Math.round(par*10)-Math.round(prior[2]*10))/10:null,
          ...(both?[]:[capped(p),capped(t)])];
      }).reverse();
      add("annual","Annual activity","2018–2024",table,annualPage,
        "Breadth counts CUSIPs with a trade. Changes compare the previous year in this panel. Par is face value. "+
        threshold+(both?"":" Capped shares sum the "+(ig?"three":"four")+" largest rounded size bands. "+
        "Each percentage uses the year’s par volume or trade count, respectively. Inspect the bands in Trade size mix.")+caveat,
        ["Year","Traded CUSIPs","Change in CUSIPs","Par USD bn","Par change USD bn",
          ...both?[]:["Capped par %","Capped trades %"]],aggregates);
      for(const [year,count,,counts,p,t] of annual.slice().reverse()) {
        const status=i=>both && i===2?"Depends on grade":i>=(ig || both?3:2)?"Above cap":"At or below cap";
        add("sizes","Trade size mix",String(year),table,annualPage,
          "Trade size is par in USD. Each upper limit is inclusive. "+threshold+
          " Shares use all par or all trades in this panel and year. Rounded bands may differ from 100%. "+
          "The CUSIP share divides each band’s issue count by the annual total.",
          ["Par per trade","Traded CUSIPs","Annual CUSIPs","CUSIP share %","Par share %","Trade share %","Disclosure"],
          bands.map((b,i)=>[b,counts[i],count,Math.round(1000*counts[i]/count)/10,p[i],t[i],status(i)]),String(year));
      }
      const allTrades=totals.reduce((sum,[,n])=>sum+n,0);
      add("sides","Customer and dealer activity","2018–2024","Table 1 · "+panel+" · p. "+sidePage,sidePage,
        "Totals for the full seven years. Trade share divides each count by all trades in this panel. "+
        "Buy and sell refer to the customer. The study supplies no sentiment score. "+
        "Size distributions elsewhere in this paper can disagree. This view uses only Table 1 totals.",
        ["Trade side","Par USD bn","Trades","All trades in panel","Trade share %"],
        totals.map(([par,n],i)=>[sides[i],par,n,allTrades,Math.round(1000*n/allTrades)/10]));
      if(issues) {
        const page=registered?33:34;
        add("issues","Capping by issue size","2018–2023","Table 3 · "+(registered?"A":"B")+" · p. "+page,page,
          threshold+" Staff first measured capped par and trade shares for each CUSIP, then ranked the securities. "+
          "Each CUSIP has equal weight in the mean. All sizes includes records without matched issue size. "+
          "The study excludes 2024 here because issuance coverage was incomplete.",
          ["Original issue size","Traded CUSIPs","Mean capped par %","Median capped par %","Mean capped trades %","Median capped trades %"],
          issues.map((row,i)=>[issueSize[i],...row]));
      }
    }
  }
  // Use Federal Register publication, including a separate gate for the
  // later order. Neither release establishes a current dissemination rule.
  if(through>="2018-08-23") {
    const approved=through>="2018-10-12";
    const notice=files+"rules/sro/finra/2018/34-83882.pdf#page=";
    const agency={product:"Agency CRTs",grade:"Reported groups",year:"",period:"2017",issued:"2018-08-17",
      available:"2018-08-23",source:"SEC notice 34-83882 · FINRA economic baseline",
      publication:"https://www.govinfo.gov/content/pkg/FR-2018-08-23/pdf/2018-18167.pdf",
      scope:"Fannie Mae and Freddie Mac credit risk transfer securities only. Caps apply strictly above the stated par amount. "+
        "No broad agency sentiment measure is supplied.",
      order:approved?files+"rules/sro/finra/2018/34-84374.pdf":"",
      orderNote:approved?"SEC order 34-84374, issued 2018-10-05 and published 2018-10-12, approved a $5m cap across agency ratings. The 2017 sample retains its original caps.":""};
    views.push({...agency,id:"crt",title:"Activity by rating",reference:"pp. 5–7 · Tables 1–3",url:notice+6,
      method:"Two reports per interdealer trade and one per dealer–customer trade. Classes and outstanding USD are at Dec 31. "+
        "One class can have multiple CUSIPs. Other columns cover the year. "+
        "Reported capped value percentages for investment grade and unrated are withheld because Table 2 percentages conflict with the dollar totals.",
      headers:["Grade","Classes","Outstanding USD m","Reports","Nominal value USD m","Cap USD m","Capped reports",
        "Capped reports %","Capped value %"],
      rows:[["Investment grade",35,770,1988,8880.1,5,464,23.3,null],
        ["Non-investment grade",9,350,1950,8800.9,1,1728,88.6,98.4],
        ["Unrated",172,2877,10423,47077.7,5,1988,19.1,null]]});
    views.push({...agency,id:"single",title:"One report per trade",reference:"pp. 6–7 · notes 11–12",url:notice+6,
      method:"One report per interdealer or dealer–customer trade. The notice groups investment grade with unrated here. "+
        "Capped percentages use the trade total for that group. No capped counts are inferred.",
      headers:["Grade","Trades","Cap USD m","Capped trades %"],
      rows:[["Investment grade and unrated",11341,5,20.8],["Non-investment grade",1712,1,88.3]]});
  }
  return views;
}

function bondActivityCSV(id,through,asOf) {
  const v=bondActivityViews(through,asOf).find(t=>t.id===id);
  if(!v) throw Error("Choose an available bond table.");
  return [["Report date","Publication through","Product","Credit quality","View","Coverage",...v.headers,
    "Source","Document dated","Published","Reference","Original","Publication evidence","Scope","Method","Later order","Order evidence"],
    ...v.rows.map(row=>[asOf,through,v.product,v.grade,v.title,v.period,...row,
      v.source,v.issued,v.available,v.reference,v.url,v.publication,v.scope,v.method,v.orderNote??"",v.order??""])];
}

function mountBondActivity(panel) {
  const box=tn("details",undefined,"health-section");
  box.id="published-bond-activity";
  box.append(tn("summary","Fixed income · corporate bond activity and agency credit risk transfers"));
  panel.append(box);
  box.ontoggle=()=>{
    if(!box.open || box.childElementCount>1) return;
    const controls=tn("div",undefined,"monitor-controls"),status=tn("p",undefined,"val-note"),output=tn("div");
    status.setAttribute("role","status");
    const make=(title,tag="select")=>{
      const label=tn("label",title+" "),field=tn(tag);
      field.setAttribute("aria-label",title);
      label.append(field);
      controls.append(label);
      return field;
    };
    const date=make("Publication through","input"),product=make("Bond market"),view=make("Activity view");
    const grade=make("Credit quality"),year=make("Trade year");
    date.type="date";
    date.max=date.value=report.as_of;
    const fields=[[product,"product"],[view,"title"],[grade,"grade"],[year,"year"]];
    let selected;
    const save=tb("Export bond activity",()=>{
      const id=selected?.id;
      draw();
      if(id && selected?.id===id) terminalCSV(bondActivityCSV(id,date.value,report.as_of),
        "bond-activity-"+id+"-"+date.value+".csv");
    });
    controls.append(save);
    function cell(value,header) {
      if(value===null) return "—";
      if(typeof value!=="number") return value;
      if(header==="Year") return String(value);
      if(!header.endsWith("%")) return value.toLocaleString("en-US",{maximumFractionDigits:1});
      const number=tn("span",value.toFixed(1)+"%"),bar=tn("span");
      bar.setAttribute("aria-hidden","true");
      bar.style.cssText="display:block;width:5rem;height:3px;margin-top:.25rem;background:linear-gradient(to right,var(--accent) "+
        value+"%,var(--border) "+value+"%)";
      number.append(bar);
      return number;
    }
    function draw() {
      selected=null;
      save.disabled=true;
      output.replaceChildren();
      let available=[];
      try {available=bondActivityViews(date.value,report.as_of);}
      catch(error) {status.textContent=error.message;}
      if(!available.length) {
        for(const [field] of fields) {
          field.replaceChildren();
          field.disabled=true;
        }
        if(date.value && date.validity.valid) status.textContent="No selected bond publication is available by this date.";
        return;
      }
      for(const [field,key] of fields) {
        const previous=field.value,options=new Set(available.map(v=>v[key]));
        field.replaceChildren(...Array.from(options,name=>new Option(name,name)));
        if(options.has(previous)) field.value=previous;
        field.disabled=options.size===1;
        field.parentElement.hidden=field.disabled && (field===grade || field===year);
        available=available.filter(v=>v[key]===field.value);
      }
      const v=selected=available[0];
      const region=terminalTable(v.headers,v.rows.map(row=>row.map((value,i)=>cell(value,v.headers[i]))));
      region.tabIndex=0;
      region.setAttribute("role","region");
      region.setAttribute("aria-label",v.product+" · "+v.title);
      status.textContent=v.product+" · "+v.grade+" · "+v.period+" · published "+v.available;
      const sources=tn("p",v.source+" · dated "+v.issued+" · ","val-note");
      sources.append(documentLink(v.reference,v.url)," · ",documentLink("Publication record",v.publication));
      output.append(region,tn("p",v.method,"val-note"),tn("p",v.scope,"val-note"),sources);
      if(v.order) {
        const order=tn("p",v.orderNote+" ","val-note");
        order.append(documentLink("SEC order",v.order));
        output.append(order);
      }
      if(region.scrollWidth>region.clientWidth) status.textContent+=" · Scroll for all columns";
      save.disabled=false;
    }
    date.oninput=draw;
    for(const [field] of fields) field.onchange=draw;
    box.append(tn("p","Selected historical SEC publications. No import required. No live feed, quotes or individual trades. "+
      "Bars use a 0–100% scale. A dash means unavailable or withheld.","val-note"),controls,status,output);
    draw();
  };
}

// Public SEC economic analyses only. Keep each publication and its own
// denominator together. The filing systems named below are source methods.
function brokerIndustryViews(through,asOf) {
  const day=s=>typeof s==="string" && /^[1-9]\d{3}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  if(!day(through) || !day(asOf) || through>asOf) throw Error("Choose an evidence date within this report.");
  const sec="https://www.sec.gov/", files=sec+"files/", gov="https://www.govinfo.gov/content/pkg/FR-";
  const views=[],pct=(part,all)=>Math.round(10000*part/all)/100, tenth=x=>Math.round(x*10);
  const annual=(edition,all,retail)=>{
    const {period,issued,published,release,original,record,definition}=edition;
    const labels=["Over $50bn","$1bn to $50bn","$500m to $1bn","$100m to $500m","$10m to $100m",
      "$1m to $10m","Under $1m","Published total"];
    // In printed table order: registrations, dual registrants, balance
    // sheet assets (USD billion), customer accounts. Totals are verbatim.
    for(const [panel,data,page,publicationPage] of [["A",all,edition.allPage,edition.govPage],
                                                  ["B",retail,edition.retailPage,edition.retailGovPage]]) {
      const title=panel==="A"?"All registered":"Retail activity";
      const [firms,dual,assets]=data[7];
      const sizeRows=data.slice(0,7);
      const counts=sizeRows.reduce((n,r)=>n+r[0],0);
      const delta=(sizeRows.reduce((n,r)=>n+tenth(r[2]),0)-tenth(assets))/10;
      const rows=data.map(([total,both,amount,accounts],i)=>
        [labels[i],total,both,pct(both,total),amount,accounts]);
      const check=counts===firms?"The seven bands match the published firm count.":"Unresolved firm count difference. Bands sum to "+
        counts.toLocaleString("en-US")+" versus the published "+firms.toLocaleString("en-US")+". No bands are adjusted.";
      const dualNote=panel==="A" && edition.secOnly?
        " Footnote 898 separately reports "+edition.secOnly+" dual firms excluding state advisers.":"";
      views.push({id:"size-"+period+"-"+panel,topic:"Registrations by size",title:title+" · "+period,period,issued,published,
        source:"SEC · Regulation Best Interest · "+release,reference:"Table 1, panel "+panel+" · "+edition.pages[panel],
        url:original+"#page="+page,publication:record+"#page="+publicationPage,
        definitionURL:original+"#page="+edition.notePage,definition:definition+dualNote,
        secOnly:panel==="A"?edition.secOnly:null,
        coverage:panel==="A"?"Registered broker-dealers. Dual firms are a subset. Retail activity overlaps this population.":
          "Retail-facing firms are a subset of registered firms. The broad Form BR sales flag can include institutional activity.",
        method:"Dual share divides dual registrations by the printed firm count in that row. Assets belong to broker-dealers. "+
          "Customer accounts can overlap at clearing brokers and include adviser accounts at dual firms. Account counts do not identify unique customers.",
        review:check+" Asset bands less reported total "+(delta>0?"+":"")+delta.toFixed(1)+" USD bn. Published amounts are rounded.",
        headline:firms.toLocaleString("en-US")+" firms · "+dual.toLocaleString("en-US")+" also registered as advisers · "+
          pct(dual,firms).toFixed(2)+"% of this panel",
        headers:["Asset size","Firms","Dual firms","Dual share %","Assets USD bn","Customer accounts"],
        rows,metrics:[3,1,2,4,5],plotRows:7});
    }
  };
  if(through>="2019-07-12") annual({
    period:"2018-12",issued:"2019-06-05",published:"2019-07-12",release:"34-86031 · final",
    original:files+"rules/final/2019/34-86031.pdf",record:gov+"2019-07-12/pdf/2019-12164.pdf",
    allPage:405,retailPage:406,govPage:90,retailGovPage:91,notePage:402,pages:{A:"p. 405",B:"p. 406"},
    definition:"Dual includes SEC or state investment adviser registration (footnote 898). "+
      "The broader definition prevents a direct comparison with the earlier dual count.",secOnly:359
  },[
    [17,10,2879,40550200],
    [114,23,1363,96037591],
    [35,7,23,397814],
    [105,20,23,1603818],
    [490,115,17,4277432],
    [1021,182,3.6,460748],
    [1982,206,0.5,5675],
    [3764,563,4309,143333278]
  ],[
    [16,8,2806,40545792],
    [75,18,990,91991118],
    [21,5,13,365632],
    [84,17,18,1603818],
    [378,96,14,3762620],
    [783,153,2.8,450132],
    [1409,155,0.4,5672],
    [2766,452,3844,138724784]
  ]);
  if(through>="2018-05-09") annual({
    period:"2017-12",issued:"2018-04-18",published:"2018-05-09",release:"34-83062 · proposal",
    original:files+"rules/proposed/2018/34-83062.pdf",record:gov+"2018-05-09/pdf/2018-08582.pdf",
    allPage:228,retailPage:229,govPage:60,retailGovPage:60,notePage:226,pages:{A:"pp. 228–229",B:"p. 229"},
    definition:"Dual counts SEC investment adviser registrations only. State investment adviser registrations are excluded (footnote 389)."
  },[
    [16,10,2717,40969187],
    [102,20,1196,81611933],
    [38,7,26,4599330],
    [118,26,26,1957981],
    [482,94,17,2970133],
    [1035,141,4,233946],
    [2055,68,1,5588],
    [3841,366,3987,132348098]
  ],[
    [15,10,2647,40964945],
    [70,19,923,77667615],
    [23,7,16,4547574],
    [93,25,20,1957981],
    [372,94,14,2566203],
    [815,139,3,216158],
    [1469,66,0.4,5588],
    [2857,360,3624,127926064]
  ]);
  if(through>="2025-06-26") {
    const report=files+"dera-broker-dealer-activity-2506.pdf#page=";
    const study={topic:"Industry structure",period:"Q4 2010–2024",issued:"2025-06",published:"2025-06-26",
      source:"SEC DERA · Broker-Dealer Activity in the United States",definitionURL:report+4,
      publication:sec+"about/divisions-offices/division-economic-risk-analysis/staff-papers-analyses/broker-dealer-activity-united-states",
      coverage:"The SEC staff Q4 FOCUS sample excludes missing IDs, missing or zero assets, duplicate quarterly filings and apparent errors. "+
        "It includes registered OTC derivatives dealers. Keep this series separate from rulemaking counts."};
    // DERA Table 2. Published pairs of firm counts and USD billions of
    // assets for the whole sample, clearing/carrying and other firms.
    const sizes=[
      [2010,4758,4657.8,247,4344.4,4511,313.4],
      [2011,4589,4579.6,232,4338.1,4357,241.5],
      [2012,4512,4881.3,214,4554.5,4298,326.8],
      [2013,4369,4595.7,205,4309.1,4164,286.6],
      [2014,4297,4455,191,4125.1,4106,329.9],
      [2015,4149,4063.5,185,3762.6,3964,300.9],
      [2016,4024,3917.1,183,3599.9,3841,317.2],
      [2017,3895,4044.9,173,3625.9,3722,419],
      [2018,3794,4322.7,170,3806,3624,516.6],
      [2019,3690,4498.5,176,3923.1,3514,575.4],
      [2020,3583,5045.1,162,4329.6,3421,715.4],
      [2021,3527,5334.9,157,4475.7,3370,859.2],
      [2022,3513,5267.2,156,4487.7,3357,779.5],
      [2023,3427,5946.9,158,4781.7,3269,1165.3],
      [2024,3341,6416.1,158,5181.7,3183,1234.4]
    ];
    const activity=sizes.map(([year,n,assets,carry,ca,others,oa])=>
      [year+" Q4",n,carry,others,assets,ca,oa,pct(carry,n),pct(tenth(ca),tenth(assets)),(tenth(ca)+tenth(oa)-tenth(assets))/10]);
    views.push({...study,id:"clearing",title:"Clearing and carrying",reference:"Table 2 · p. 6",url:report+6,
      definition:"The clearing/carrying group reported carrying customer accounts in Part II item 0040. "+
        "Most also clear transactions. Other firms are the rest of the sample. Assets measure balance sheet totals, item 0940.",
      method:"Carrying shares divide each subset by the same quarter’s published total for firms or assets. "+
        "Asset difference equals group assets summed less the published total, in USD billions.",
      review:"The published asset totals are independent of the rounded parts. The difference can reach 0.1 USD bn in either direction.",
      headline:"Clearing and carrying firms · 247 in 2010 Q4 and 158 in 2024 Q4",
      headers:["Period","All firms","Carrying firms","Other firms","All assets USD bn","Carrying assets USD bn",
        "Other assets USD bn","Carrying firm share %","Carrying asset share %","Asset difference USD bn"],
      rows:activity,metrics:[1,2,3,4,5,6,7,8],plotRows:activity.length});
    const top=[
      [2010,48,93.8,238,99.4],
      [2011,46,93.4,230,99.5],
      [2012,46,92.4,226,99.4],
      [2013,44,90.8,219,99.3],
      [2014,43,89.4,215,99.2],
      [2015,42,89.3,208,99.2],
      [2016,41,88.1,202,99.2],
      [2017,39,85.6,195,99.1],
      [2018,38,83.5,190,99.1],
      [2019,37,81.2,185,99.1],
      [2020,36,80.7,180,99.1],
      [2021,36,79.7,177,99],
      [2022,36,79.7,176,99],
      [2023,35,78.5,172,99],
      [2024,34,79.1,168,99]
    ];
    views.push({...study,id:"concentration",title:"Asset concentration",reference:"Table 3 · p. 7",url:report+7,
      definition:"Firms ranked by total broker-dealer balance sheet assets. The top 1% is inside the top 5%.",
      method:"The SEC reports both group counts and each group’s share of total sample assets. Percentages use all sample assets.",
      review:"The groups overlap. Their published shares and counts must be read independently.",
      headline:"Largest 1% of firms · 93.8% of assets in 2010 Q4 and 79.1% in 2024 Q4",
      headers:["Period","Top 1% firms","Top 1% asset share %","Top 5% firms","Top 5% asset share %"],
      rows:top.map(([year,...values])=>[year+" Q4",...values]),metrics:[2,4,1,3],plotRows:top.length});
  }
  if(through>="2026-06-17") {
    const file=files+"rules/proposed/2026/34-105655.pdf#page=";
    const proposal={topic:"Recent SEC estimates",source:"SEC · Regulation NMS · proposal 34-105655",
      issued:"2026-06-11",published:"2026-06-17",publication:gov+"2026-06-17/pdf/2026-12163.pdf#page=46",
      headers:["Population","Firms"]};
    views.push({...proposal,id:"registered",title:"Registered · 2025 Q4",period:"2025 Q4",
      url:file+154,reference:"Registered broker-dealers · p. 154",definitionURL:null,
      definition:"Registered broker-dealers based on FOCUS report Form X-17A-5 Schedule II, as identified by the SEC.",
      coverage:"A single quarter in the proposal. This snapshot has no reported dual registration or retail breakdown here.",
      method:"Read the registration count directly. This proposal does not extend the filtered DERA series.",
      review:"No change against the 2024 staff sample is calculated.",
      headline:"3,277 registered broker-dealers in 2025 Q4",rows:[["Registered broker-dealers",3277]],metrics:[],plotRows:0});
    views.push({...proposal,id:"orders",title:"Order origins · 2026-01",period:"2026-01",
      url:file+155,reference:"NMS stocks · pp. 155–156",definitionURL:file+156,
      definition:"SEC estimates from the Consolidated Audit Trail. Counts use firm identifiers and at least one originating order in each customer class.",
      coverage:"Registered broker-dealers originating orders in NMS stocks during January. A firm can serve both classes.",
      method:"The individual customer class also includes non-proprietary accounts outside the institutional definition. See notes 566 and 567.",
      review:"Treat counts as approximate. No distinct total or participation share is available across these overlapping classes.",
      headline:"NMS order origins · estimated firms by customer class",
      rows:[["Individual customer",806],["Institutional customer",595]],metrics:[1],plotRows:2});
  }
  return views;
}

function brokerIndustryChart(view,measure) {
  const index=view.headers.indexOf(measure);
  if(!view.plotRows && measure==="") return {measure,max:null,values:[]};
  if(!view.metrics.includes(index)) throw Error("Choose a chart measure from this table.");
  const values=view.rows.slice(0,view.plotRows).map(row=>row[index]);
  const max=measure.endsWith("%")?100:Math.max(...values);
  return {measure,max,values};
}

function brokerIndustryCSV(id,through,asOf,measure) {
  const v=brokerIndustryViews(through,asOf).find(x=>x.id===id);
  if(!v) throw Error("Choose a published broker-dealer sample.");
  const plot=brokerIndustryChart(v,measure);
  return [["Report date","Evidence through","Topic","Sample","Coverage period",...v.headers,
    "Chart measure","Chart value","Chart maximum","Additional SEC-only dual count, all sizes",
    "Source","Document dated","Published","Reference",
    "Original","Publication record","Definition record","Definition","Coverage","Method","Reconciliation"],
    ...v.rows.map((row,i)=>[asOf,through,v.topic,v.title,v.period,...row,plot.measure,plot.values[i]??null,plot.max,
      v.secOnly && row[0]==="Published total"?v.secOnly:null,v.source,v.issued,v.published,v.reference,v.url,v.publication,v.definitionURL??"",v.definition,v.coverage,v.method,v.review])];
}

// A shared publication cutoff, with no implied overlap between the underlying
// firms, instruments, trades or time intervals. Reuse the actual source rows.
function venueConnections(through,asOf) {
  const broker=brokerIndustryViews(through,asOf);
  const studies=secMarketStudies(through,asOf);
  const result=[];
  for (const r of broker) {
    if (!["orders","registered"].includes(r.id)) continue;
    for(const [label,value] of r.rows) result.push({
      id:r.id,group:"Broker populations",period:r.period,label,unit:"Firms",value,
      issued:r.issued,available:r.published,url:r.url,publication:r.publication,
      reference:r.source+" · "+r.reference,method:"SEC estimate",
      note:[r.definition,r.coverage,r.method,r.review].join(" ")
    });
  }
  for(const s of studies) {
    const group=s.id==="quotes" || s.id==="events"?"OTC equities":
      s.id==="venues"?"Listed off-exchange":"Overnight activity";
    const scope=s.id==="venues"?
      "Off-exchange trading in listed stocks. ATS volume is adjusted for odd lots and unidentified venues. The SEC printed levels to two decimal places.":s.note;
    const add=(row,label,value,unit,method,extra="",period=s.period)=>{
      result.push({id:s.id,group,period,label,value,unit,method,
        available:row.available,issued:row.issued,url:row.url,
        reference:row.reference,publication:row.proof??"",note:[extra,scope].filter(Boolean).join(" ")});
    };
    if(s.id==="venues") {
      for(const [i,unit] of [[1,"Billion shares"],[2,"USD billion"]]) {
        for(const row of s.rows) add(row,row.cells[0],row.cells[i],unit,"Printed");
        // The table is printed to hundredths. Do the arithmetic in that scale.
        const [total,ats,other]=s.rows.map(row=>Math.round(100*row.cells[i]));
        add(s.rows[0],"Total less components",(total-ats-other)/100,unit,"Calculated",
          "All off-exchange less ATS and non-ATS estimates. A rounding gap cannot identify unreported activity.");
      }
    } else if(s.id==="timing") {
      for(const row of s.rows) {
        const [time,shares,value,precision]=row.cells;
        add(row,time,shares,"% of overnight ATS shares",precision);
        add(row,time,value,"% of overnight ATS value",precision);
      }
    } else if(s.id==="overnight") {
      for(const row of s.rows) {
        const [name,unit,level]=row.cells;
        add(row,name+" · daily average",level,unit,"Reported","All covered venues, including non-ATS.");
      }
    } else if(s.id==="quotes") {
      for(const row of s.rows) {
        const [name,pct,definition]=row.cells;
        const bound=name==="Priced quote" || name==="Above $100,000";
        add(row,name,pct,"% of quoted OTC securities",bound?"Lower bound":"SEC estimate",definition+".");
      }
    } else if(s.id==="events") {
      for(const row of s.rows) {
        const [date,issuer,event]=row.cells;
        add(row,issuer,null,"Issuer notice","Filed",s.title+" · "+s.period+". "+event,date);
      }
    }
  }
  return result.sort((a,b)=>b.available.localeCompare(a.available));
}

function venueConnectionCSV(through,asOf,filter) {
  const selected=venueConnections(through,asOf).filter(r=>filter==="All evidence" || r.group===filter);
  if(!selected.length) throw Error("No eligible venue evidence for this selection.");
  return [["Report date","Evidence through","Population","Period or event","Measure","Value","Unit",
    "Basis","Issued or filed","Available","Source","Original","Filing or publication record","Scope"],
    ...selected.map(r=>[asOf,through,r.group,r.period,r.label,r.value,r.unit,r.method,
      r.issued,r.available,r.reference,r.url,r.publication,r.note])];
}

function mountVenueConnections(panel) {
  const box=tn("details",undefined,"health-section");
  box.id="venue-connections";
  box.append(tn("summary","Compare SEC venue, broker and OTC evidence"));
  panel.append(box);
  box.ontoggle=()=>{
    if(!box.open || box.childElementCount>1) return;
    const controls=tn("div",undefined,"monitor-controls"), output=tn("div"),detail=tn("div");
    const day=tn("input"),group=tn("select"),status=tn("p",undefined,"val-note");
    day.type="date";
    day.max=day.value=report.as_of;
    for(const [input,label] of [[day,"Venue evidence through"],[group,"Evidence population"]]) {
      const wrap=tn("label",label+" ");
      wrap.append(input);
      controls.append(wrap);
    }
    // Keep the chosen population through a rewind, even if the new day has no rows.
    for(const name of ["All evidence","Broker populations","Listed off-exchange","Overnight activity","OTC equities"])
      group.add(new Option(name,name));
    status.setAttribute("role","status");
    detail.setAttribute("aria-live","polite");
    let renderedDay,renderedGroup;
    const save=tb("Export venue evidence",()=>{
      if(day.value!==renderedDay || group.value!==renderedGroup) draw();
      if(!save.disabled) terminalCSV(venueConnectionCSV(day.value,report.as_of,group.value),
        "venue-evidence-"+day.value+".csv");
    });
    function draw() {
      renderedDay=day.value;
      renderedGroup=group.value;
      save.disabled=true;
      output.replaceChildren();
      detail.replaceChildren();
      let data;
      try {
        data=venueConnections(day.value,report.as_of).filter(r=>group.value==="All evidence" || r.group===group.value);
      } catch(error) {status.textContent=error.message;return;}
      if(!data.length) {
        status.textContent="No published evidence for this population through "+day.value+".";
        return;
      }
      status.textContent=data.length+" rows through "+day.value+" · Historical SEC samples. "+
        "Firm counts can overlap. Order origins do not establish executions. ATS activity is not a measure of dark pools.";
      function show(r,button) {
        for(const item of output.querySelectorAll("button[aria-pressed]"))
          item.setAttribute("aria-pressed",String(button===item));
        detail.replaceChildren(tn("strong",r.label+" · "+r.period),tn("p",r.note,"val-note"));
        const source=tn("p","Issued or filed "+r.issued+" · Eligible "+r.available+" · ","val-note");
        source.append(documentLink(r.reference,r.url));
        if(r.publication) source.append(" · ",documentLink(r.id==="events"?"Filing evidence":"Publication record",r.publication));
        detail.append(source);
      }
      let first;
      const rows=data.map(r=>{
        const button=tb(r.label,()=>show(r,button));
        button.setAttribute("aria-pressed","false");
        button.style.whiteSpace="normal";
        first??=button;
        return [button,r.value===null?null:r.value.toLocaleString("en-US",{maximumFractionDigits:2}),
          r.unit,r.group,r.period,r.method,r.available];
      });
      const region=terminalTable(["Measure","Value","Unit","Population","Period or event","Basis","Available"],rows);
      region.tabIndex=0;
      region.setAttribute("role","region");
      region.setAttribute("aria-label","Venue evidence table");
      region.style.maxHeight="22rem";
      region.style.overflow="auto";
      output.append(region);
      show(data[0],first);
      if(region.scrollWidth>region.clientWidth) status.textContent+=" Scroll for all columns.";
      save.disabled=false;
    }
    controls.append(save,tb("Reset venue comparison",()=>{
      day.value=report.as_of;
      group.selectedIndex=0;
      draw();
    }));
    day.oninput=group.onchange=draw;
    box.append(controls,status,output,detail);
    draw();
  };
}

function mountBrokerIndustry(panel) {
  const box=tn("details",undefined,"health-section");
  box.id="broker-industry";
  box.append(tn("summary","Broker-dealer industry · registrations, concentration and order origins"));
  panel.append(box);
  box.ontoggle=()=>{
    if(!box.open || box.childElementCount>1) return;
    const controls=tn("div",undefined,"monitor-controls"),output=tn("div"),status=tn("p",undefined,"val-note");
    status.setAttribute("role","status");
    const field=(name,tag="select")=>{
      const label=tn("label",name+" "),input=tn(tag);
      input.setAttribute("aria-label",name);
      label.append(input);
      controls.append(label);
      return input;
    };
    const date=field("Broker evidence through","input"),topic=field("Industry view"),
      sample=field("Broker sample"),metric=field("Broker chart");
    date.type="date";
    date.max=date.value=report.as_of;
    let view;
    const save=tb("Export broker industry",()=>{
      const id=view?.id,measure=metric.value;
      draw();
      if(id && view?.id===id && metric.value===measure) terminalCSV(
        brokerIndustryCSV(id,date.value,report.as_of,measure),"broker-industry-"+id+"-"+date.value+".csv");
    });
    controls.append(save,tb("Restore broker defaults",()=>{
      date.value=report.as_of;
      topic.value=sample.value=metric.value="";
      draw();
    }));

    function choose(input,names) {
      const old=input.value;
      input.replaceChildren(...names.map(n=>new Option(n,n)));
      if(names.includes(old)) input.value=old;
      input.disabled=names.length<2;
    }
    const format=(value,header)=>{
      if(typeof value!=="number") return value;
      if(header.endsWith("%")) return value.toFixed(view.id==="concentration"?1:2)+"%";
      const decimals=header.endsWith("USD bn") && view.id==="clearing"?1:0;
      return value.toLocaleString("en-US",{minimumFractionDigits:decimals,maximumFractionDigits:1});
    };
    function chart(v,table) {
      const {measure,max,values}=brokerIndustryChart(v,metric.value);
      if(!values.length) return;
      const label=measure+" · "+v.title;
      const list=tn("div");
      list.setAttribute("role","group");
      list.setAttribute("aria-label",label);
      const rows=table.querySelectorAll("tbody tr");
      values.forEach((value,i)=>{
        const text=format(value,measure),name=v.rows[i][0];
        const button=tb("",()=>{
          rows.forEach(row=>{row.removeAttribute("aria-current");row.style.outline="";});
          const active=rows[i];
          active.tabIndex=-1;
          active.setAttribute("aria-current","true");
          active.style.outline="2px solid var(--accent)";
          active.style.outlineOffset="-2px";
          active.focus();
          active.cells[v.headers.indexOf(measure)].scrollIntoView({block:"nearest",inline:"nearest"});
        });
        button.setAttribute("aria-label",name+" · "+measure+" · "+text+" · Show row");
        Object.assign(button.style,{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(2rem,1.25fr) auto",
          gap:".5rem",alignItems:"center",textAlign:"left",whiteSpace:"normal",overflowWrap:"anywhere",
          width:"100%",marginBlock:"3px",fontVariantNumeric:"tabular-nums"});
        const track=tn("span"),bar=tn("span");
        track.setAttribute("aria-hidden","true");
        Object.assign(track.style,{display:"block",background:"var(--border)"});
        Object.assign(bar.style,{display:"block",height:".45rem",background:"var(--accent)",width:(value*100/max)+"%"});
        track.append(bar);
        button.append(tn("span",name),track,tn("span",text));
        list.append(button);
      });
      output.append(tn("strong",label),tn("p","Zero to "+format(max,measure)+". Select a bar to focus its table row."+
        (values.length<v.rows.length?" The published total is shown separately in the table.":""),"val-note"),list);
    }
    function draw(event) {
      const prior=view?.id;
      view=null;
      output.replaceChildren();
      save.disabled=true;
      let views=[];
      try {views=brokerIndustryViews(date.value,report.as_of);}
      catch(error) {status.textContent=error.message;}
      if(!views.length) {
        for(const input of [topic,sample,metric]) choose(input,[]);
        metric.parentElement.hidden=true;
        if(date.value && date.validity.valid) status.textContent="No selected SEC publication by this date.";
        return;
      }
      choose(topic,[...new Set(views.map(v=>v.topic))]);
      const available=views.filter(v=>v.topic===topic.value);
      choose(sample,available.map(v=>v.title));
      const v=view=available.find(v=>v.title===sample.value);
      choose(metric,v.metrics.map(i=>v.headers[i]));
      metric.parentElement.hidden=!v.metrics.length;
      const changed=event?.target===date && prior && prior!==v.id;
      status.textContent=(changed?"Previous sample unavailable by this date. Showing ":"")+
        (v.title.includes(v.period)?v.title:v.title+" · "+v.period)+" · published "+v.published;
      const region=terminalTable(v.headers,v.rows.map(row=>row.map((value,i)=>format(value,v.headers[i]))));
      region.tabIndex=0;
      region.setAttribute("role","region");
      region.setAttribute("aria-label",v.topic+" · "+v.title);
      const source=tn("p",v.source+" · dated "+v.issued+" · ","val-note");
      source.append(documentLink(v.reference,v.url)," · ",documentLink("Publication record",v.publication));
      if(v.definitionURL) source.append(" · ",documentLink("Definitions",v.definitionURL));
      output.append(tn("strong",v.headline),tn("p",v.definition,"val-note"),tn("p",v.coverage,"val-note"),
        tn("p",v.review,"val-note"));
      chart(v,region);
      output.append(region,tn("p",v.method,"val-note"),source);
      if(region.scrollWidth>region.clientWidth) status.textContent+=" · Scroll for all columns";
      save.disabled=false;
    }
    date.oninput=topic.onchange=sample.onchange=metric.onchange=draw;
    box.append(tn("p","Historical US SEC publications through the selected day. "+
      "Samples have different definitions. This selection excludes live records and private data.","val-note"),
      controls,status,output);
    draw();
  };
}

// Published single-class issuance is a primary-market flow. Keep each
// notice, fiscal statement and monthly edition tied to its own evidence.
function agencyIssuanceViews(through,asOf) {
  const check=(ok,message)=>{if(!ok) throw Error(message);};
  const day=s=>typeof s==="string" && /^[1-9]\d{3}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  check(day(through) && day(asOf) && through<=asOf,"Choose an evidence date within this report.");
  const next=d=>new Date(Date.parse(d)+86400000).toISOString().slice(0,10);
  const home="https://www.ginniemae.gov/",news=home+"newsroom/press-release/";
  const portfolio=news+"ginnie-mae-mortgage-backed-securities-portfolio-";
  const oig="https://www.hudoig.gov/",audit=oig+"reports-publications/oae-report/audit-government-national-mortgage-associations-fiscal-years-";
  const gross="Total issuance",first="Ginnie Mae I total",second="Ginnie Mae II total",multi="I · Multifamily total";
  const stock="MBS outstanding",net="Net portfolio growth",observed="2026-12-26";
  const views=[];
  function source(name,url,publication,clock,proof="") {
    const firstSeen=publication?null:observed;
    const available=clock?publication:next(publication||firstSeen);
    return {name,url,publication,clock,proof,firstSeen,available};
  }
  const dollars={m:0,bn:3,tn:6};
  function amount(key,printed,scale="bn",kind="Primary issuance",qualifier="Reported") {
    if(printed===null) return {key,kind,printed:null,unit:null,millions:null,qualifier:"Absent in this source"};
    const raw=String(printed),digits=dollars[scale];
    const [whole,fraction=""]=raw.split(".");
    check(/^\d+(?:\.\d+)?$/.test(raw) && fraction.length<=digits,"Check the stated amount and USD scale.");
    // Shift decimal digits only. Preserve 2.440 and 20.40 as printed.
    const millions=Number(whole+fraction.padEnd(digits,"0"));
    check(Number.isSafeInteger(millions),"Check the amount in USD millions.");
    return {key,kind,printed:raw,unit:"USD "+scale,millions,qualifier};
  }
  function checkFigure(fact,method,signed) {
    fact.method=method;
    fact.difference=signed;
  }
  function add(id,topic,title,reports) {
    const rows=reports.filter(r=>r.source.available<=through);
    if(!rows.length) return;
    const fields=rows[0].facts.map(f=>f.key);
    check(new Set(fields).size===fields.length && new Set(rows.map(r=>r.id)).size===rows.length &&
      rows.every(r=>r.facts.length===fields.length && r.facts.every((f,i)=>f.key===fields[i])),
      "Check the source rows and product labels.");
    views.push({id,topic,title,fields,rows});
  }

  const release=source("Ginnie Mae · November 2026 notice",portfolio+"reached-307-trillion","2026-12-14","3:00 PM");
  const august=source("Ginnie Mae · August 2026 notice",portfolio+"reached-301-trillion-august","2026-09-17","12:14 PM");
  const november=source("Ginnie Mae · November 2023 notice",portfolio+"reaches-251-trillion","2023-12-08","10:30 AM");
  const july=source("Ginnie Mae · July 2023 notice",portfolio+"reaches-2440-trillion-july","2023-08-07","12:00 PM");
  function notice(period,record,total,i,ii,mf,growth,balance) {
    const earlier=!i;
    const facts=[amount(gross,total),amount(first,...(i||[null])),amount(second,ii||null),
      amount(multi,...(mf||[null])),amount(net,growth||null,"bn","Net change"),
      amount(stock,balance?.[0]??null,"tn","Portfolio balance",balance?.[1])];
    const [combined,one,two]=facts;
    let review="The notice gives only a total for this earlier month.";
    if(!earlier && one.qualifier==="Reported") {
      const difference=one.millions+two.millions-combined.millions;
      checkFigure(combined,"Ginnie Mae I plus II less the stated total",difference);
      review="Ginnie Mae I plus II less the stated total is "+difference+
        " USD m. Independently rounded amounts can differ. Multifamily is included in I.";
    } else if(!earlier) review="The I amount is a lower bound. A check against the total is unavailable.";
    return {id:period,period,label:period,source:record,facts,review,
      scope:earlier?"Retrospective amount in the July 2023 release. No separate issue date is inferred.":
        "Selected monthly release. Gross issuance, net portfolio change and outstanding principal measure different quantities."};
  }
  const notices=[
    notice("2026-11",release,"40",["1.86"],"38.13",["1.77"],"20.40",["3.07","More than"]),
    notice("2026-08",august,"52.14",["2.17"],"49.97",["2.09"],"24.46",["3.01"]),
    notice("2023-11",november,"31.7",["810","m","Primary issuance","More than"],"30.9",
      ["660","m","Primary issuance","Approximately"],"18",["2.51"]),
    notice("2023-07",july,"37.5",["900","m"],"36.6",["740","m","Primary issuance","Approximately"],"18",["2.440"]),
    notice("2023-06",july,"39"),notice("2023-05",july,"34"),notice("2023-04",july,"33")
  ];
  const detailDay=next(observed);
  const augNotice=notices.find(r=>r.period==="2026-08");
  if(through>=detailDay) {
    augNotice.review+=" The September and October table editions disagree with this notice.";
    augNotice.related=[["table-2026-09",augNotice.id],["table-2026-10",augNotice.id]];
  }
  add("announcements","Monthly notices","Dated announcements",notices);

  // OIG dates refer to publication of each audit report. The amounts are
  // Ginnie Mae management's statements in those reports.
  const annual=[
    ["2026","2026-11-13","2027-FO-0002","2026-11/2027_fo_0002_508.pdf#page=10",audit+"2026","613.1","3","More than"],
    ["2025","2025-12-18","2026-FO-0001","2025-12/2026-fo-0001_508.pdf#page=9",oig+"node/62725","526.4","2.8"],
    ["2024","2024-11-13","2025-FO-0001","2024-11/2025-fo-0001.pdf#page=10",audit+"2024","423.4","2.64"]
  ];
  const fiscal=annual.map(([year,issued,report,path,proof,total,balance,qualifier])=>({
    id:"audit-"+year,period:"FY "+year,label:"FY "+year+" · OIG report",
    source:source("Ginnie Mae comments · HUD OIG "+report,oig+"sites/default/files/"+path,issued,null,proof),
    facts:[amount(gross,total),amount(stock,balance,"tn","Portfolio balance",qualifier)],
    review:"Ginnie Mae management supplied these figures in its response to the audit.",
    scope:"Fiscal year ended September 30. Distinguish annual issuance from the portfolio balance."
  }));
  fiscal.unshift({
    id:"annual-2026",period:"FY 2026",label:"FY 2026 · annual release",
    source:source("Ginnie Mae · FY 2026 financial report announcement",
      news+"ginnie-maes-fy26-annual-financial-report-global-investment-financed-more-15","2026-12-18","10:00 AM"),
    facts:[amount(gross,"613.1"),amount(stock,"3.03","tn","Portfolio balance")],
    review:"The annual release confirms the same issuance reported in November. The two sources cover the same fiscal year.",
    scope:"Fiscal year ended September 30. Read the reported total directly. Do not add REMIC issuance."
  });
  if(through>=detailDay) {
    const report=fiscal.find(r=>r.id==="audit-2025");
    report.review+=" The budget note’s post-close issuance agrees with this total.";
    report.related=[["adjustment","post-close"]];
  }
  add("fiscal","Fiscal disclosures","Annual reports",fiscal);

  // Publication days are absent for the justification and both monthly
  // tables. Their file paths and reference months are not publication proof.
  if(through<detailDay) return views;
  const adjustment=source("HUD · FY 2027 MBS budget justification · p. 26-2, note 1",
    "https://www.hud.gov/sites/default/files/CFO/documents/2027_CJ_Program_GNMA.pdf#page=2",null,null,
    "https://www.hud.gov/stat/cfo/cj-fy27");
  const previous=amount("Issuance before adjustment","521.2","bn","Prior figure");
  const adjusted=amount(gross,"526.4","bn","Revised issuance");
  checkFigure(adjusted,"Post-close amount less prior issuance",adjusted.millions-previous.millions);
  add("adjustment","Fiscal disclosures","FY 2025 adjustment",[{
    id:"post-close",period:"FY 2025",label:"FY 2025 · post-close adjustment",source:adjustment,
    related:[["fiscal","audit-2025"]],facts:[adjusted,previous,amount("Commitment authority sales","558.7","bn","Commitment sales")],
    scope:"The FY 2027 budget describes FY 2025. The commitment amount is separate from securities issued.",
    review:"Note 1 reports an adjustment after fiscal year-end. Issuance increased by 5,200 USD m. The actual adjustment day is unspecified."
  }]);

  // Table 1, USD millions. Twenty-four common rows agree cell for cell.
  // Preserve the full 25-month window of each edition, including zeros.
  const fields=["I · Single-family","I · Multifamily CL/CS","I · Multifamily PL","I · Multifamily RX",
    "I · Multifamily PN","I · Multifamily LS","I · Multifamily LM",multi,first,
    "II · SF multiple issuer","II · SF custom","II · ARM multiple issuer","II · ARM custom","II · FHA Secure",
    "II · Jumbo","II · HMBS",second,gross];
  const history=[
    ["2026-10",107,398,0,0,2448,0,0,2846,2954,24487,12702,3046,2,3,652,419,41311,44265],
    ["2026-09",72,426,0,0,1377,1,0,1804,1876,25205,16923,919,7,0,899,446,44399,46275],
    ["2026-08",76,416,0,0,1399,0,0,1815,1891,26160,20292,2248,2,0,736,537,49975,51866],
    ["2026-07",117,314,0,0,1046,1,0,1361,1478,27296,19238,3749,2,0,627,463,51375,52853],
    ["2026-06",116,400,0,0,796,0,0,1196,1312,30295,19734,1493,11,0,487,456,52476,53788],
    ["2026-05",104,341,0,0,1201,1,0,1543,1647,31101,18272,2630,0,0,497,500,53000,54647],
    ["2026-04",108,441,0,0,1261,0,0,1702,1810,32862,18823,2591,9,0,536,525,55346,57156],
    ["2026-03",90,349,0,0,954,0,0,1303,1393,26613,16554,632,0,0,288,438,44525,45918],
    ["2026-02",85,286,0,0,559,1,0,846,931,22704,14065,969,0,0,299,431,38468,39399],
    ["2026-01",105,383,0,0,549,5,0,937,1042,30214,17973,1958,0,2,319,534,51000,52042],
    ["2025-12",81,357,0,0,2121,0,0,2478,2559,29352,18413,600,0,0,419,481,49265,51824],
    ["2025-11",94,371,0,0,1566,0,0,1937,2031,30788,19437,1125,0,0,535,517,52402,54433],
    ["2025-10",81,366,0,0,1307,0,0,1673,1754,26496,19337,1734,0,0,307,527,48401,50155],
    ["2025-09",72,338,0,0,1193,3,0,1534,1606,22983,20204,329,12,0,412,491,44431,46037],
    ["2025-08",75,345,0,0,1032,0,0,1377,1452,24157,19895,801,43,0,332,502,45730,47182],
    ["2025-07",121,339,0,0,958,0,0,1297,1418,26096,18424,497,3,0,425,541,45986,47404],
    ["2025-06",174,322,0,0,983,0,0,1305,1479,27434,17859,156,6,0,276,510,46241,47720],
    ["2025-05",130,301,0,0,575,1,40,917,1047,28715,16594,156,3,0,301,544,46313,47360],
    ["2025-04",121,238,0,0,790,0,0,1028,1149,23260,16322,142,4,0,494,535,40757,41906],
    ["2025-03",101,250,0,0,1039,0,0,1289,1390,17610,13114,57,4,0,226,487,31498,32888],
    ["2025-02",111,225,0,0,761,1,0,987,1098,19058,12673,55,0,0,285,470,32541,33639],
    ["2025-01",151,234,0,0,543,13,0,790,941,23857,13677,131,0,0,241,589,38495,39436],
    ["2024-12",111,325,0,0,815,1,0,1141,1252,28510,12374,71,0,0,245,575,41775,43027],
    ["2024-11",104,257,0,0,518,1,0,776,880,36857,10717,71,0,0,314,583,48542,49422],
    ["2024-10",88,231,0,0,700,1,0,932,1020,28814,14031,112,0,0,609,598,44164,45184],
    ["2024-09",128,262,0,0,862,0,0,1124,1252,28942,13660,57,0,0,510,500,43669,44921]
  ];
  for(const [edition,path] of [["2026-10","2026-11/Oct26_ISS.pdf"],["2026-09","2026-10/Sep26_ISS.pdf"]]) {
    const record=source("Ginnie Mae · "+edition+" Issuance Summary · Table 1",
      home+"s3/sites/default/files/"+path+"#page=1",null,null);
    const rows=history.filter(r=>r[0]<=edition).slice(0,25).map(([period,...values])=>{
      check(values.length===fields.length && values.every(n=>Number.isSafeInteger(n) && n>=0),"Check monthly issuance.");
      const facts=fields.map((field,i)=>amount(field,values[i],"m"));
      for(const [start,end,method] of [
        [1,7,"Six multifamily categories less reported multifamily total"],
        [9,16,"Seven II components less reported II total"]
      ]) checkFigure(facts[end],method,values.slice(start,end).reduce((a,b)=>a+b,0)-values[end]);
      checkFigure(facts[8],"Single-family plus multifamily total less reported I total",values[0]+values[7]-values[8]);
      checkFigure(facts[17],"Ginnie Mae I plus II less the stated total",values[8]+values[16]-values[17]);
      const discrepancies=facts.filter(f=>f.difference);
      let review=discrepancies.length?discrepancies.map(f=>f.method+" is "+f.difference+" USD m.").join(" "):
        "The four checks on the published subtotals and total reconcile at the reported precision.";
      if(period===augNotice.period) {
        for(const fact of facts) {
          const match=augNotice.facts.find(r=>r.key===fact.key);
          if(match) fact.comparison={label:"Notice",source:augNotice.source,amount:match,difference:fact.millions-match.millions};
        }
        review+=" The table and the August notice disagree. The agency gives no explanation here. "+
          "The last column subtracts the notice from this edition without assuming a correction.";
      }
      const related=period===augNotice.period?[["announcements",augNotice.id]]:[];
      return {id:period,period,label:period,source:record,facts,review,related,
        scope:"Single-class primary issuance. SF means single-family. ARM means adjustable-rate mortgage. "+
          "Totals and components overlap. Each release window stands on its own."};
    });
    add("table-"+edition,"Monthly tables",edition+" · Table 1",rows);
  }
  // Page 2 reports calendar totals in USD billions and fiscal amounts
  // in individual USD. The two editions share the full calendar years.
  const calendar=[
    "539.98","462.80","393.89","550.73","903.18","812.06","524.11","416.05",
    "473.88","526.15","454.32","313.49","417.39","424.90","329.36","399.75",
    "454.03","269.98","97.01","81.13","85.27","124.30","217.88","172.28",
    "173.41","103.39","151.50","150.20","104.30","100.90","72.90","111.20",
    "138.00","81.90","62.60","64.40","57.10","55.20","94.90","101.40",
    "46.00","28.10","50.70","16.00","14.30","20.60"
  ];
  const amounts=[
    ["2026",156413445936,137356729823,165590849436,150994066086,610355091281],
    ["2025",137633181010,105962383735,136985520044,140623251077,521204335866],
    ["2024",94198728706,91415731292,108396465151,125354496505,419365421654],
    ["2023",104856037953,80658142763,106823741159,112215620940,404553542815],
    ["2022",203586316471,167172698997,147505167198,131206051820,649470234486],
    ["2021",234408837652,241778991406,239782936652,218038499448,934009265158],
    ["2020",170880697152,165703092062,188518083655,223426514743,748528387612]
  ];
  const toMillions=n=>n/1000000;
  function exact(key,usd,partial=false) {
    if(usd==null) return amount(key,null);
    check(Number.isSafeInteger(usd) && usd>=0,"Check the fiscal dollar figure.");
    return {key,kind:"Primary issuance",printed:String(usd),unit:"USD",millions:toMillions(usd),
      qualifier:partial?"Partial period":"Reported"};
  }
  for(const month of ["2026-10","2026-09"]) {
    const october=month==="2026-10",monthly=views.find(v=>v.id==="table-"+month);
    const page2=monthly.rows[0].source.url.replace("#page=1","#page=2");
    const calendarSource=source("Ginnie Mae · "+month+" Issuance Summary · Table 2",page2,null,null);
    const calendarRows=[october?"498.21":"453.94",...calendar].map((total,index)=>{
      const year=String(2026-index),partial=index===0;
      const label=partial?"Year to date · "+month:"CY "+year;
      const fact=amount(gross,total,"bn","Primary issuance",partial?"Partial period":"Reported");
      const matching=monthly.rows.filter(r=>r.period.startsWith(year+"-"));
      const related=[];
      let review="This edition has no complete set of monthly rows to check against this figure.";
      if(matching.length===(partial?(october?10:9):12)) {
        const sum=matching.reduce((n,r)=>n+r.facts.at(-1).millions,0);
        checkFigure(fact,"Monthly totals less calendar figure",sum-fact.millions);
        review="The "+matching.length+" matching months in Table 1 total "+sum.toLocaleString("en-US")+
          " USD m. Compare at the published precision of each table.";
        related.push([monthly.id,matching[0].id]);
      }
      return {id:year,period:label,label,source:calendarSource,facts:[fact],review,related,
        scope:partial?"Year to date at the edition month. Excluded from full-year bars.":
          "Completed calendar year. Fiscal disclosures use September year-ends."};
    });
    add("calendar-"+month,"Calendar years",month+" · Table 2",calendarRows);

    const fiscalSource=source("Ginnie Mae · "+month+" Issuance Summary · Table 3",page2,null,null);
    const quarterly=october?[["2027",44265032741,null,null,null,null],...amounts.slice(0,-1)]:amounts;
    const fiscalRows=quarterly.map(([year,q1,q2,q3,q4,total])=>{
      const partial=total===null,label="FY "+year+(partial?" · partial Q1":"");
      const facts=[exact(gross,total),...[q1,q2,q3,q4].map((q,i)=>exact("Fiscal Q"+(i+1),q,partial))];
      const related=[];
      let review;
      if(partial) {
        review="The last column is labeled FY 2027 but the table title ends in FY 2026. "+
          "Only the partial Q1 cell is present. The annual total and other quarters are absent.";
      } else {
        checkFigure(facts[0],"Four quarters less fiscal total",toMillions(q1+q2+q3+q4-total));
        review="The four quarters reconcile to the printed grand total in whole dollars.";
        if(october) review+=" The separate FY 2027 column extends beyond the caption and contains only partial Q1.";
        const management=fiscal.find(r=>r.id==="audit-"+year);
        if(management) {
          const other=management.facts[0];
          facts[0].comparison={label:"Management",source:management.source,amount:other,difference:toMillions(total-other.millions*1000000)};
          review+=" The last column subtracts management’s rounded figure. This comparison alone cannot identify an adjustment.";
          related.push(["fiscal",management.id]);
          if(year==="2025") {
            review+=" The table total rounds to the earlier amount in HUD’s budget note.";
            related.push(["adjustment","post-close"]);
          }
        }
      }
      return {id:year,period:label,label,source:fiscalSource,facts,review,related,
        scope:partial?"October edition. Partial fiscal quarter excluded from bars and arithmetic checks.":
          "Fiscal year ended September 30. Values are in individual US dollars. Q1 runs from October through December."};
    });
    add("quarters-"+month,"Fiscal quarters",month+" · Table 3",fiscalRows);
    for(const row of fiscal) {
      const year=row.period.slice(-4);
      if(october) row.review+=" Both Table 3 editions report a different total for this year.";
      (row.related??=[]).push(["quarters-"+month,year]);
    }
  }
  return views;
}

function agencyIssuanceSeries(view,reportID,field) {
  const index=view?.fields.indexOf(field)??-1;
  const selected=view?.rows.find(r=>r.id===reportID);
  if(index<0 || !selected) throw Error("Choose a period and measure in this issuance release.");
  const rows=view.rows.map(report=>{
    const fact=report.facts[index];
    return {report,fact,value:fact.qualifier==="Reported"?fact.millions:null};
  });
  const levels=rows.filter(r=>r.value!==null).map(r=>r.value);
  const maximum=levels.length>1?Math.max(...levels):null;
  return {view,field,index,selected,rows,maximum};
}

function agencyIssuanceCSV(through,asOf,id,reportID,field) {
  const view=agencyIssuanceViews(through,asOf).find(v=>v.id===id);
  const series=agencyIssuanceSeries(view,reportID,field);
  return [["Report date","Evidence through","View","Edition","Period","Observation","Selected","Series",
    "Measure","Type","Qualifier","Printed figure","Original unit","Reference USD m","Chart USD m","Chart maximum USD m",
    "Check","Difference USD m","Source","Source day","Clock as printed","Time zone","First observed","Eligible from",
    "Original","Publication evidence","Scope","Review","Other figure","Other unit","Other USD m","Table less other USD m",
    "Other day","Other clock","Other time zone","Other eligible from","Other URL","Other source","Other publication evidence"],
    ...series.rows.flatMap(({report,fact,value})=>report.facts.map(f=>{
      const other=f.comparison,source=report.source;
      return [asOf,through,view.topic,view.title,report.period,report.label,report===series.selected?"Yes":"No",field,
        f.key,f.kind,f.qualifier,f.printed,f.unit,f.millions,f===fact && series.maximum!==null?value:null,series.maximum,
        f.method??"",f.difference??null,source.name,source.publication,source.clock,source.clock?"Unspecified":"",
        source.firstSeen,source.available,source.url,source.proof,report.scope,report.review,
        other?.amount.printed,other?.amount.unit,other?.amount.millions,other?.difference,
        other?.source.publication,other?.source.clock,other?.source.clock?"Unspecified":"",other?.source.available,
        other?.source.url,other?.source.name,other?.source.proof];
    }))];
}

function mountAgencyIssuance(panel) {
  const box=tn("details",undefined,"health-section");
  box.id="agency-issuance";
  box.append(tn("summary","Agency MBS · Ginnie Mae issuance and outstanding balances"));
  panel.append(box);
  box.ontoggle=()=>{
    if(!box.open || box.childElementCount>1) return;
    const controls=tn("div",undefined,"monitor-controls"),status=tn("p",undefined,"val-note"),output=tn("div");
    status.setAttribute("role","status");
    function input(name,tag="select") {
      const label=tn("label",name+" "),item=tn(tag);
      item.setAttribute("aria-label",name);
      label.append(item);
      controls.append(label);
      return item;
    }
    const date=input("Issuance evidence through","input"),topic=input("Issuance view"),
      edition=input("Issuance edition"),period=input("Issuance observation"),field=input("Issuance measure");
    date.type="date";
    date.max=date.value=report.as_of;
    const selectors=[topic,edition,period,field];
    let study;
    const save=tb("Export issuance",()=>{
      const id=study?.view.id,record=period.value,key=field.value;
      draw();
      if(id && id===study?.view.id && record===period.value && key===field.value)
        terminalCSV(agencyIssuanceCSV(date.value,report.as_of,id,record,key),
          "agency-issuance-"+id+"-"+date.value+".csv");
    });
    controls.append(save,tb("Restore issuance defaults",()=>{
      date.value=report.as_of;
      selectors.forEach(s=>{s.value="";});
      draw();
    }));
    const format=value=>value==null?"—":value.toLocaleString("en-US",{maximumFractionDigits:6});
    const printed=f=>f.printed===null?"Absent in this source":
      (f.qualifier==="Reported"?"":f.qualifier+" ")+f.printed+" "+f.unit;
    function choose(control,choices,preferred) {
      const old=control.value;
      control.replaceChildren(...choices.map(([id,label])=>new Option(label,id)));
      if(choices.some(([id])=>id===old)) control.value=old;
      else if(preferred) control.value=preferred;
      control.disabled=choices.length<2;
    }
    function table(label,headers,rows) {
      const region=terminalTable(headers,rows);
      region.setAttribute("role","region");
      region.setAttribute("aria-label",label);
      region.tabIndex=0;
      return region;
    }
    function read(report,views) {
      const src=report.source,comparison=report.facts.find(f=>f.comparison)?.comparison;
      const title=tn("h4",report.label+" · "+src.name);
      title.tabIndex=-1;
      const stamp=src.publication?"Published "+src.publication+(src.clock?" · "+src.clock+" (time zone unspecified)":" · day only"):
        "Publication day unknown · first observed "+src.firstSeen;
      const reference=tn("p",stamp+" · eligible from "+src.available+" · ","val-note");
      reference.append(documentLink("Original",src.url));
      if(src.proof) reference.append(" · ",documentLink("Source record",src.proof));
      const headers=["Measure","As printed","Reference USD m","Type","Check","Difference USD m"];
      if(comparison) {
        const other=comparison.source;
        const clock=other.clock?" · "+other.clock+" (zone unspecified)":" · day only";
        reference.append(" · ",documentLink(other.name+" · "+other.publication+clock,other.url),
          " · eligible from "+other.available);
        if(other.proof) reference.append(" · ",documentLink("Comparison record",other.proof));
        const label=comparison.label;
        headers.push(label+" figure",label+" USD m","Table less "+label.toLowerCase()+" USD m");
      }
      const details=table("Issuance details",headers,report.facts.map(f=>{
        const scaled=(f.millions!==null && f.qualifier!=="Reported"?f.qualifier+" ":"")+format(f.millions);
        const cells=[f.key,printed(f),scaled,f.kind,f.method||"—",format(f.difference)];
        if(comparison) {
          const c=f.comparison;
          cells.push(c?printed(c.amount):"—",format(c?.amount.millions),format(c?.difference));
        }
        return cells;
      }));
      const selected=details.querySelectorAll("tbody tr")[study.index];
      selected.setAttribute("aria-current","true");
      selected.style.fontWeight="bold";
      output.append(title,reference,tn("p",report.scope,"val-note"),tn("p",report.review,"val-note"));
      if(report.related?.length) {
        const links=tn("div",undefined,"monitor-controls");
        for(const [id,row] of report.related) {
          const other=views.find(v=>v.id===id);
          if(!other?.rows.some(r=>r.id===row)) continue;
          links.append(tb("Review "+other.title,()=>{
            topic.value=other.topic;
            draw(null,{id,row});
            output.querySelector("h4").focus();
          }));
        }
        output.append(links);
      }
      output.append(details);
    }
    function history() {
      const {rows,maximum,field:key}=study;
      const note=maximum===0?"All reported values are zero.":maximum===null?
        "At least two reported points are needed for bars.":"Bars use zero to "+format(maximum)+" USD m.";
      const list=table("Issuance history",["Observation",key+" · USD m","As printed","Eligible from"],rows.map(({report,fact,value})=>{
        const open=tb(report.label,()=>{
          period.value=report.id;
          draw();
          output.querySelector("h4").focus();
        });
        open.setAttribute("aria-label","Review "+report.label);
        if(report===study.selected) open.setAttribute("aria-current","true");
        const amount=tn("span",value===null?"—":format(value));
        if(value!==null && maximum!==null) {
          const track=tn("span"),bar=tn("span");
          track.setAttribute("aria-hidden","true");
          Object.assign(track.style,{display:"block",background:"var(--border)",minWidth:"6rem",marginTop:"4px"});
          Object.assign(bar.style,{display:"block",height:"5px",background:"var(--accent)",
            width:(maximum?value*100/maximum:0)+"%"});
          track.append(bar);
          amount.append(track);
        }
        return [open,amount,printed(fact),report.source.available];
      }));
      list.style.maxHeight="23rem";
      output.append(tn("h4",key+" · selected releases"),tn("p",note+" Bars exclude bounds, estimates and partial periods. "+
        "Select an observation to see its source and components.","val-note"),list);
    }
    function draw(event,related) {
      const previous=study?.view.id;
      study=null;
      output.replaceChildren();
      save.disabled=true;
      let views;
      try {views=agencyIssuanceViews(date.value,report.as_of);}
      catch(error) {status.textContent=error.message;}
      if(!views?.length) {
        selectors.forEach(s=>choose(s,[]));
        if(views) status.textContent="No selected issuance evidence was available by this date.";
        return;
      }
      choose(topic,[...new Set(views.map(v=>v.topic))].map(t=>[t,t]));
      const available=views.filter(v=>v.topic===topic.value);
      choose(edition,available.map(v=>[v.id,v.title]));
      edition.parentElement.hidden=available.length===1;
      if(related) edition.value=related.id;
      const view=available.find(v=>v.id===edition.value);
      choose(period,view.rows.map(r=>[r.id,r.label]),view.id==="quarters-2026-10"?"2026":null);
      if(related) period.value=related.row;
      choose(field,view.fields.map(k=>[k,k]),"Total issuance");
      study=agencyIssuanceSeries(view,period.value,field.value);
      const changed=event?.target===date && previous && previous!==view.id;
      status.textContent=(changed?"Previous edition unavailable by this cutoff. Showing ":"")+
        view.title+" · "+view.rows.length+" observation"+(view.rows.length===1?"":"s")+" · evidence through "+date.value;
      read(study.selected,views);
      if(view.rows.length>1) history();
      if([...output.querySelectorAll(".tablewrap")].some(t=>t.scrollWidth>t.clientWidth))
        status.textContent+=" · Scroll the tables for all columns";
      save.disabled=false;
    }
    date.oninput=topic.onchange=edition.onchange=period.onchange=field.onchange=draw;
    box.append(tn("p","US primary issuance · Selected public reports. No trading volume, prices or live feed. "+
      "Figures in millions preserve the printed qualifications. A dash means unavailable. "+
      "The export includes every observation and measure in the selected edition.","val-note"),controls,status,output);
    draw();
  };
}

function initMarketActivity() {
  const panel=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  panel.id="market-activity";
  const file=tn("input"), day=tn("input"), status=tn("p"), host=tn("div");
  status.setAttribute("role","status");
  file.type="file";
  file.accept=".json";
  day.type="date";
  day.max=day.value=report.as_of;
  for(const [name,input] of [["Local aggregates ",file],["Known through ",day]]) {
    const label=tn("label",name);
    label.append(input);
    controls.append(label);
  }
  let data=null, version=0;
  function show() {
    status.textContent="";
    host.replaceChildren();
    if (!data) return;
    try {
      if (!day.value || !day.validity.valid) throw Error("Choose a day through "+report.as_of+".");
      if(!Array.isArray(data)) {
        const result=digitalActivity(data,day.value);
        status.textContent=result.note+" · "+result.values.length+" observations through "+day.value;
        function page(at) {
          host.replaceChildren();
          if(!result.values.length) return;
          host.append(terminalTable(result.head,result.values.slice(at,at+15).map(r=>r.map(v=>
            typeof v==="number"?v.toLocaleString("en-US",{maximumSignificantDigits:10}):v))));
          if(at) host.append(tb("Previous records",()=>page(at-15)));
          if(at+15<result.values.length) host.append(tb("More records",()=>page(at+15)));
        }
        page(0);return;
      }
      const results=activityRows(data,day.value);
      const aligned=matchedActivityPeriods(data,day.value);
      status.textContent=Object.values(results).flat().length+" dated records · local input · completeness supplied by analyst.";
      function stack(...lines) {
        const cell=tn("div");
        for(const value of lines) cell.append(tn("div",value??"—"));
        return cell;
      }
      for(const [kind,title,labels,format] of [
        ["shortSales","Reported short-sale flow · venue sample, separate from short interest",
          ["Venue","Short sh","Exempt sh","Total sh","Combined %","Basis"],r=>r.slice(10)],
        ["failures","Failures to deliver · settlement balance, never summed across dates",
          ["Security","Balance sh","Ref USD","Reference value USD","Basis"],r=>r.slice(10)],
        ["positions","CFTC positioning · contracts by report category",
          ["Contract","Category / scope","Long","Short","Spreading","Net","Open interest","Net % OI","Basis"],
          r=>[r[10],stack(r[11],r[12]),...r.slice(13)]],
        ["block","Published block comparisons · supplied ATS and non-ATS totals",
          ["Block definition","ATS trades","Non-ATS trades","ATS % trades","ATS shares","Non-ATS shares","ATS % shares"],r=>r.slice(10)],
        ["registrations","Broker-dealer registration categories · counts may overlap",
          ["Type","Firms","Coverage","Definition"],r=>r.slice(10)],
        ["structured","Securitized products · reported aggregates only",
          ["Product / class","Vintage / rating","Term / coupon %","Price / basis","Volume / unit / status","Frequency","Definition"],
          r=>[stack(r[10],r[11]),stack(r[12],r[13]),stack(r[14],r[15]),stack(r[16],r[17]),stack(r[18],r[19],r[20]),r[21],r[22]]]
      ]) if(results[kind].length) host.append(tn("h3",title),terminalTable(
        ["ID / universe","Start / end","Published / known","Source / citation","Version",...labels],
        results[kind].map(r=>[stack(r[0],r[1]),stack(r[6],r[2]),stack(r[3],r[4]),stack(r[5],r[9]),stack(r[7],r[8]),...format(r)])));
      for(const [kind,title,fields] of [
        ["ats","ATS activity · reported totals only",["Facilities","Shares","Trades","Volume HHI","Coverage"]],
        ["otc","OTC and listed activity",["Market","Venue","Shares","Reported event"]],
        ["short","Short interest and liquidity",["Short shares","Start","Sessions","Calendar","Basis","ADV","Days to cover","Check"]],
        ["debt","Debt breadth and volume",["Product","Category","Issues","Volume","Unit","Sentiment"]]
      ]) if(results[kind].length) host.append(tn("h3",title),terminalTable(
        ["ID","Universe","Period end","Published","Known","Source",...fields],results[kind]));
      if(aligned.length) {
        const volume=n=>n===null?"—":n.toLocaleString("en-US");
        const signed=n=>n>0?"+":"";
        host.append(tn("h3","Adjacent share volumes · Latest known versions"),
          terminalTable(["Series","Source / basis","Prior end / known","End / known","Prior shares","Shares","Δ shares","Δ %","Check"],
            aligned.map(r=>[stack(r.venue,r.id,r.universe),stack(r.source,r.definition),stack(r.prior,r.priorKnown),
              stack(r.end,r.known),volume(r.previous),volume(r.shares),signed(r.change)+volume(r.change),
              r.pct===null?"—":signed(r.pct)+r.pct.toFixed(2)+"%",r.status])));
      }
    } catch(e) {status.textContent=e.message;}
  }
  function clear() {
    version++;
    data=null;
    file.value="";
    show();
  }
  file.onchange=async()=>{
    const f=file.files[0];
    clear();
    const request=version;
    if (!f) return;
    local.open=true;
    try {
      if (f.size>1048576) throw Error();
      const parsed=JSON.parse(await f.text());
      if (request!==version) return;
      if (!Array.isArray(parsed) && !parsed?.digital) throw Error();
      data=parsed;
      show();
    } catch {if (request===version) status.textContent="Use an activity array or digital extract up to 1 MiB.";}
  };
  day.oninput=show;
  const help=tn("details");
  help.append(tn("summary","File fields and methodology"));
  for(const line of [
    "Digital object · permitted true, universe, method, digital and rows. Each has id, end, published, known and source. All dates YYYY-MM-DD. No wallet data.",
    "Supply · asset, chain, contract, kind (Native or Bridged), circulating, start, minted, burned. Dilution · asset, circulating, total, maximum, priceUSD, unlock, units, terms.",
    "Markets · asset, wrapped, capUSD. Venues · asset, venue, market Spot, coverage, reportedUSD, adjustedUSD. Protocol · chain, start, protocol, deduplicated, tvlUSD, liquidUSD, feesUSD, revenueUSD, distributedUSD. Pools · chain, start, pool, base, quote, baseReserve, quoteReserve, tvlUSD, ohlc, basis.",
    "Use an array with kind, source, id, universe, end, published and known. Dates use YYYY-MM-DD. Keep revisions separate. Use null for suppressed counts.",
    "For block, registrations, structured, shortSales, failures and positions add start, version, definition and citation. Keep a stable id per source cell. Earlier revisions remain visible.",
    "Set start equal to end for the following snapshots. shortSales · venue, shortShares (excluding exempt), exemptShares and totalShares. failures · security, balance and referenceUSD. positions · contract, category, scope (Futures only or Futures and options), long, short, spreading and openInterest. Supply directional positions net of separate spread counts.",
    "block · atsTrades, otherTrades, atsShares and otherShares. Use other for non-ATS only. Use one threshold and universe per row. No inferred trades.",
    "registrations · registration, firms and coverage. Aggregate counts only. Overlapping registrations are never added.",
    "structured · product, issuerClass, vintage, rating, term, couponPct, price, priceBasis, volume, volumeUnit, volumeStatus (Reported, Capped or Suppressed), frequency (Daily, Weekly or Monthly). Keep missing values null.",
    "For adjacent ATS or OTC comparisons also provide a stable id, definition, frequency (Weekly or Monthly) and start. Use full seven-day windows or calendar months. Missing prior periods, changed ATS rosters and suppressed shares prevent comparison.",
    "ats · Supply complete (boolean) and facilities with name, shares and trades. Use comparable ATS only. HHI sums squared percentage volume shares across fully reported facilities. ATS designation alone does not identify dark pools.",
    "otc · Include market (OTC equity or Listed off-exchange), venue, shares and event (text or null).",
    "short · Include interest (period-end shares), start, calendar, sessions (expected count), basis, comparable (boolean) and ordered volumes with date and shares. Days to cover divides interest by average daily share volume. Local checks do not verify a provider or forecast a squeeze.",
    "Add sessionEvidence and splitEvidence with the same id, universe, start and end, plus source, published, known and complete. Supply calendar and ordered dates in sessionEvidence. In splitEvidence supply events with date, numerator and denominator, or an empty list for confirmed no splits. Use raw when share units agree or end-date shares with rawShares on every volume.",
    "debt · Supply product, category, issues, volume, unit and sentiment. Use provider labels and null for absent measures. Keep 144A separate. No quotes or trade-level access."
  ]) help.append(tn("p",line,"val-note"));
  controls.append(tb("Clear activity",clear));
  panel.append(tn("summary","Delayed market activity · off-exchange, short sales, settlement, CFTC, debt, registrations and digital assets"));
  mountVenueVolumeReports(panel);
  mountSECMarketStudies(panel);
  mountBondActivity(panel);
  mountBrokerIndustry(panel);
  mountVenueConnections(panel);
  mountAgencyIssuance(panel);
  const sources=tn("p",undefined,"val-note"),local=tn("details");
  sources.append(documentLink("FINRA · ATS and non-ATS definitions","https://www.finra.org/filing-reporting/otc-transparency"),
    tn("span"," · "),documentLink("FINRA · reported OTC transparency data","https://otctransparency.finra.org/otctransparency/AtsIssueData"),
    tn("span"," · Delayed provider records open at source. ATS, OTC equity and listed off-exchange activity have different reporting populations."));
  local.append(tn("summary","Optional private aggregates"),
    tn("p","Open authorized aggregate records for private review. Nothing is submitted, saved or matched to live prices.","val-note"),
    controls,help,status,host);
  panel.append(sources,local);
  $("market-board").after(panel);
}

// A venue's supplied calendar is authoritative only for this private extract.
// Absolute bounds avoid guessing which occurrence of a repeated wall time is meant.
function venueSessions(packet, through) {
  function check(ok, reason) {
    if (!ok) throw Error(reason || "Check venue, IANA zone, dates and calendar format.");
  }
  const text=v=>typeof v==="string" && v.trim()===v && v.length>0 && v.length<=120 && !/[\x00-\x1f]/.test(v);
  const instant=v=>typeof v==="string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v) &&
    Number.isFinite(Date.parse(v)) && new Date(v).toISOString()===v.slice(0,-1)+".000Z";
  const day=v=>typeof v==="string" && v.length===10 && instant(v+"T00:00:00Z");
  const iso=ms=>new Date(ms).toISOString().slice(0,10);
  check(packet && instant(through));
  const {venue,zone,from,to,sessions,prints=[]}=packet;
  check(text(venue) && /^[A-Z0-9]{4}$/.test(venue) && text(zone) && (zone==="UTC" || zone.includes("/")));
  check(day(from) && day(to) && from<=to && Date.parse(to)-Date.parse(from)<=365*86400000 &&
    Array.isArray(sessions) && sessions.length<=1500 && Array.isArray(prints) && prints.length<=5000);
  let clock;
  try {
    clock=new Intl.DateTimeFormat("en-GB",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",
      hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
  } catch { throw Error("Use a supported IANA venue time zone."); }
  const local=t=>{
    const f=Object.fromEntries(clock.formatToParts(Date.parse(t)).map(part=>[part.type,part.value]));
    return f.year+"-"+f.month+"-"+f.day+" "+f.hour+":"+f.minute+":"+f.second;
  };
  const chosen=new Map(), versions=new Set(), intervals=[], dates=[];
  const order=["Pre","Regular","Post"];
  for (const r of sessions) {
    check(r && day(r.date) && r.date>=from && r.date<=to && instant(r.published) &&
      instant(r.known) && r.known>=r.published && text(r.source) && text(r.version),
      "Check session date, publication, knowledge time, source and version.");
    const key=r.date+"|"+r.known;
    check(!versions.has(key),"Two schedules share a date and knowledge time.");
    versions.add(key);
    const old=chosen.get(r.date);
    if (r.known<=through && (!old || old.published<r.published ||
        (old.published===r.published && old.known<r.known))) chosen.set(r.date,r);
  }
  for(let ms=Date.parse(from);ms<=Date.parse(to);ms+=86400000) {
    const date=iso(ms), r=chosen.get(date);
    if(!r) {dates.push({date,kind:"Missing"}); continue;}
    const closed=["Holiday","Weekend","Closed"].includes(r.kind);
    check((closed || ["Full","Early close"].includes(r.kind)) && Array.isArray(r.windows) &&
      r.windows.length<=12 && (closed?r.windows.length===0:r.windows.some(w=>w?.phase==="Regular")),
      "Closed days need no windows. Open days need regular hours.");
    dates.push(r);
    let prior=-1;
    for (const w of r.windows) {
      check(w && order.includes(w.phase) && order.indexOf(w.phase)>=prior &&
        instant(w.start) && instant(w.end) && w.start<w.end && Date.parse(w.end)-Date.parse(w.start)<=86400000,
        "Use ordered Pre, Regular and Post windows with explicit UTC boundaries.");
      const start=local(w.start), end=local(w.end);
      check(start.slice(0,10)>=iso(ms-86400000) && start.slice(0,10)<=date &&
        end.slice(0,10)<=iso(ms+86400000) && (w.phase==="Pre" || end.slice(0,10)>=date),
        "Window does not belong to this venue date.");
      check(!intervals.length || intervals.at(-1).end<=w.start,"Windows overlap or run backwards.");
      prior=order.indexOf(w.phase);
      intervals.push({...w,date,localStart:start,localEnd:end,complete:w.end<=through});
    }
  }
  const seen=new Set(), totals=new Map();
  for (const p of prints) {
    check(p && text(p.id) && text(p.instrument) && text(p.condition) && text(p.unit) &&
      text(p.source) && p.venue===venue && instant(p.at) && instant(p.known) && p.known>=p.at &&
      Number.isSafeInteger(p.size) && p.size>0,"Check observation identity, volume, condition, venue and UTC times.");
    if(p.known>through) continue;
    check(!seen.has(p.id),"Duplicate observation ID.");
    seen.add(p.id);
    const w=intervals.find(i=>p.at>=i.start && p.at<i.end);
    const phase=w?.phase??"Unassigned", date=w?.date??local(p.at).slice(0,10);
    const key=JSON.stringify([date,phase,p.instrument,p.condition,p.unit,p.source]);
    if(!totals.has(key)) totals.set(key,{date,phase,instrument:p.instrument,condition:p.condition,
      source:p.source,unit:p.unit,size:0,count:0,last:p.at,known:p.known});
    const agg=totals.get(key);
    agg.count++;
    agg.size+=p.size;
    check(Number.isSafeInteger(agg.size),"Volume exceeds integer precision.");
    if(p.at>agg.last) agg.last=p.at;
    if(p.known>agg.known) agg.known=p.known;
  }
  return {dates,intervals,volumes:[...totals.values()]};
}

function initVenueSessions() {
  const panel=tn("details",undefined,"health-section"), bar=tn("div",undefined,"monitor-controls");
  const file=tn("input"), cutoff=tn("input"), filter=tn("select"), output=tn("div"), status=tn("p");
  panel.id="venue-sessions";
  file.type="file";
  file.accept=".json";
  cutoff.type="datetime-local";
  cutoff.step="1";
  cutoff.max=cutoff.value=report.as_of+"T23:59:59";
  status.setAttribute("role","status");
  for (const name of ["All dates","Exceptions","Missing"]) filter.add(new Option(name,name));
  for (const [caption,input] of [["Venue JSON ",file],["Known by UTC ",cutoff],["Show days ",filter]]) {
    const label=tn("label",caption);
    label.append(input);
    bar.append(label);
  }
  let data=null, request=0;
  function render() {
    output.replaceChildren();
    status.textContent="";
    if (!data) return;
    try {
      if (!cutoff.value || !cutoff.validity.valid) throw Error("Choose a valid UTC cutoff through "+report.as_of+".");
      const t=cutoff.value+(cutoff.value.length===16?":00Z":"Z");
      const {dates,intervals,volumes}=venueSessions(data,t);
      const visible=dates.filter(r=>filter.value==="All dates" ||
        (filter.value==="Missing"?r.kind==="Missing":r.kind!=="Full"));
      const wanted=new Set(visible.map(r=>r.date));
      status.textContent=data.venue+" · "+data.zone+" · "+visible.length+" of "+dates.length+
        " days · "+dates.filter(r=>r.kind==="Missing").length+" missing · "+t;
      if (visible.length) output.append(terminalTable(["Venue day","Schedule","Regular hours · local","Version","Published UTC","Known UTC","Source"],
        visible.map(r=>[r.date,r.kind,intervals.filter(w=>w.date===r.date && w.phase==="Regular")
          .map(w=>w.localStart+" – "+w.localEnd).join(" / ")||"—",r.version,r.published,r.known,r.source])));
      const hours=intervals.filter(w=>wanted.has(w.date));
      if (hours.length) output.append(tn("h3","Scheduled windows"),terminalTable(
        ["Venue day","Phase","Local start","Local end","Start UTC","End UTC","At cutoff"],
        hours.map(w=>[w.date,w.phase,w.localStart,w.localEnd,w.start,w.end,w.complete?"Ended":w.start>t?"Upcoming":"In window"])));
      const rows=volumes.filter(v=>filter.value==="All dates" || wanted.has(v.date));
      if(rows.length) output.append(tn("h3","Observed volume only · coverage unknown"),terminalTable(
        ["Day","Instrument","Phase","Condition","Count","Size","Unit","Last UTC","Known UTC","Source"],
        rows.map(v=>[v.date,v.instrument,v.phase,v.condition,v.count,v.size.toLocaleString("en-US"),v.unit,v.last,v.known,v.source])));
    } catch(e) { output.replaceChildren(); status.textContent=e.message; }
  }
  function clear() {
    request++;
    file.value="";
    data=null;
    filter.selectedIndex=0;
    render();
  }
  file.onchange=async()=>{
    const f=file.files[0];
    clear();
    const id=request;
    if(!f) return;
    try {
      if(f.size>2097152) throw Error();
      const value=JSON.parse(await f.text());
      if(id!==request) return;
      if(!value || typeof value!=="object") throw Error();
      data=value;
      render();
    } catch { if(id===request) status.textContent="Use a venue JSON object up to 2 MiB."; }
  };
  filter.onchange=cutoff.oninput=render;
  window.addEventListener("pagehide",clear);
  bar.append(tb("Clear calendar",clear));
  const help=tn("details");
  help.append(tn("summary","File fields and conventions"),
    tn("p","Enter venue (MIC), zone (IANA), from and to (YYYY-MM-DD, up to 366 days), sessions and optional prints. Timestamps use YYYY-MM-DDTHH:mm:ssZ.","val-note"),
    tn("p","Session fields are date, kind (Full, Early close, Holiday, Weekend or Closed), source, version, published, known and windows. Each window has phase (Pre, Regular or Post), start and exclusive end. Use [] on closed days.","val-note"),
    tn("p","Optional observations need id, venue, instrument, source, condition, size, unit, at and known. Unassigned means outside supplied hours or missing coverage. No inferred closing prices.","val-note"));
  panel.append(tn("summary","Venue sessions · hours, exceptions and volume"),
    tn("p","Private schedule extract · latest known revision per day. Hours describe a schedule only. Confirm actual availability with the venue.","val-note"),bar,help,status,output);
  $("market-activity").after(panel);
}

function digitalActivity(p,through) {
  const text=v=>typeof v==="string" && v.length>0 && v.trim()===v && v.length<=150;
  const day=d=>text(d) && /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().slice(0,10)===d;
  const amount=n=>Number.isFinite(n) && n>=0 && n<=1e21;
  const check=(ok,msg)=>{if(!ok) throw Error(msg);};
  check(p?.permitted===true && text(p.universe) && text(p.method) && text(p.digital) && day(through) &&
    Array.isArray(p.rows) && p.rows.length && p.rows.length<=2000,"Supply permitted aggregate digital records and method.");
  const latest=new Map(), seen=new Set(), subjects=new Map();
  for(const r of p.rows) {
    check(day(r?.known),"Check release knowledge date.");
    if(r.known>through) continue;
    check(text(r.source) && text(r.id) && day(r.published) && day(r.end) && r.end<=r.published && r.published<=r.known,
      "Verify date order and source.");
    const identity=JSON.stringify([r.asset,r.chain,r.contract,r.kind,r.venue,r.protocol,r.pool,r.base,r.quote,
      r.start,r.end,r.market,r.wrapped,r.source]);
    check(!subjects.has(r.id) || subjects.get(r.id)===identity,"Version changed asset, period, market or source.");
    subjects.set(r.id,identity);
    const version=JSON.stringify([r.id,r.known]);
    check(!seen.has(version),"Duplicate version.");seen.add(version);
    const old=latest.get(r.id);
    if(!old || r.published>old.published || r.published===old.published && r.known>old.known) latest.set(r.id,r);
  }
  const rows=[...latest.values()],keys=new Set();
  const once=(...parts)=>{
    const k=JSON.stringify(parts);
    check(!keys.has(k),"Duplicate economic exposure.");keys.add(k);
  };
  const table=(head,values,note)=>({head,values,note:[p.digital,p.universe,p.method,note].join(" · ")});
  const receipt="Published / known · source", cite=r=>r.published+" / "+r.known+" · "+r.source;
  if(p.digital==="Supply") {
    const sums=new Map();
    for(const r of rows) {
      check([r.asset,r.chain,r.contract].every(text) && ["Native","Bridged"].includes(r.kind) &&
        amount(r.circulating) && (r.kind==="Native"?amount(r.minted) && amount(r.burned) && day(r.start) && r.start<=r.end:
          r.minted===null && r.burned===null),"Check chain, supply, issuance and bridge basis.");
      once(r.end,r.chain,r.contract);
      const key=JSON.stringify([r.asset,r.end]);
      if(r.kind==="Native") sums.set(key,(sums.get(key)??0)+r.circulating);
    }
    return table(["Date","Asset","Chain","Contract","Type","Units","From","Minted","Burned","Net","Native total",receipt],
      rows.map(r=>[r.end,r.asset,r.chain,r.contract,r.kind,r.circulating,r.kind==="Native"?r.start:null,
        r.minted,r.burned,r.kind==="Native"?r.minted-r.burned:null,sums.get(JSON.stringify([r.asset,r.end]))??null,cite(r)]),
      "Native units across supplied chains. Bridged units excluded from repeated native totals. Verify lock and release coverage.");
  }
  if(p.digital==="Dilution") {
    return table(["Date","Asset","Circulating","Total","Maximum","USD per token","Max FDV USD","Unlock","Units","Terms",receipt],
      rows.map(r=>{
        check(text(r.asset) && amount(r.circulating) && amount(r.total) && r.total>=r.circulating &&
          (r.maximum===null || amount(r.maximum) && r.maximum>=r.total) && (r.priceUSD===null || amount(r.priceUSD)) &&
          (r.unlock===null?r.units===null:day(r.unlock) && r.unlock>r.end && amount(r.units) && text(r.terms)),
          "Check supply bounds, price and dated unlock evidence.");
        return [r.end,r.asset,r.circulating,r.total,r.maximum,r.priceUSD,
          r.maximum!==null && r.priceUSD!==null?r.maximum*r.priceUSD:null,r.unlock,r.units,r.unlock?r.terms:null,cite(r)];
      }),"Maximum supply × same-day supplied price. Scheduled releases are not realized supply.");
  }
  if(["Markets","Venues"].includes(p.digital)) {
    const venue=p.digital==="Venues", groups=new Map();
    for(const r of rows) {
      check(text(r.asset) && (venue?text(r.venue) && r.market==="Spot" && amount(r.reportedUSD) &&
        (r.adjustedUSD===null || amount(r.adjustedUSD)) && text(r.coverage):
        typeof r.wrapped==="boolean" && amount(r.capUSD)),"Check market coverage, amounts and wrapper flags.");
      once(r.end,r.asset,venue?r.venue:null);
      const key=JSON.stringify([r.end,venue?r.asset:null]), group=groups.get(key)??[];
      if(venue || !r.wrapped) group.push(r);
      groups.set(key,group);
    }
    const values=[];
    for(const group of groups.values()) {
      const key=venue?"adjustedUSD":"capUSD";
      const sameBasis=!venue || new Set(group.map(r=>r.coverage)).size===1;
      const sum=sameBasis && group.every(r=>r[key]!==null)?group.reduce((s,r)=>s+r[key],0):null;
      const hhi=sum?group.reduce((s,r)=>s+10000*(r[key]/sum)**2,0):null;
      for(const r of group) values.push([r.end,r.asset,...venue?[r.venue,r.coverage,r.reportedUSD]:[],
        r[key],sum?100*r[key]/sum:null,hhi,cite(r)]);
    }
    return table(["Date","Asset",...venue?["Spot venue","Coverage","Reported USD"]:[],venue?"Adjusted USD":"Cap USD","Share %","HHI",receipt],
      values,venue?"Per asset and day. Missing adjusted volume or mixed coverage withholds comparison.":"Per supplied market day. Wrapped assets excluded.");
  }
  if(p.digital==="Protocol") {
    return table(["From","Through","Chain","Protocol","TVL USD","Liquid USD","Fees USD","Revenue USD","Distributed USD",receipt],
      rows.map(r=>{
        check(text(r.protocol) && text(r.chain) && day(r.start) && r.start<=r.end && r.deduplicated===true &&
          [r.tvlUSD,r.liquidUSD,r.feesUSD,r.revenueUSD,r.distributedUSD].every(v=>v===null || amount(v)),
          "Check interval, protocol, deduplication and USD measures.");
        once(r.chain,r.protocol,r.start,r.end);
        return [r.start,r.end,r.chain,r.protocol,r.tvlUSD,r.liquidUSD,r.feesUSD,r.revenueUSD,r.distributedUSD,cite(r)];
      }),"End balances and interval flows are separate. Supplied deduplication only. No cross-chain totals.");
  }
  check(p.digital==="Pools","Choose Supply, Dilution, Protocol, Pools, Markets or Venues.");
  return table(["From","Through","Chain","Pool","Base","Quote","Base reserve","Quote reserve","TVL USD","Open","High","Low","Close",receipt],
    rows.map(r=>{
      check([r.chain,r.pool,r.base,r.quote].every(text) && r.base!==r.quote && day(r.start) && r.start<=r.end &&
        amount(r.baseReserve) && amount(r.quoteReserve) && (r.tvlUSD===null || amount(r.tvlUSD)) &&
        (r.ohlc===null || Array.isArray(r.ohlc) && r.ohlc.length===4 && r.ohlc.every(amount) &&
          Math.max(...r.ohlc)===r.ohlc[1] && Math.min(...r.ohlc)===r.ohlc[2] && r.basis==="Trades"),
        "Check chain, ordered token IDs, balances and trade OHLC bounds.");
      once(r.chain,r.pool,r.start,r.end);
      return [r.start,r.end,r.chain,r.pool,r.base,r.quote,r.baseReserve,r.quoteReserve,r.tvlUSD,
        ...(r.ohlc??[null,null,null,null]),cite(r)];
    }),"Trade bars in quote per base. Reserve ratios are not executed prices.");
}

// Audit one annual field over the published universe. Earlier cutoffs can only
// remove evidence from this snapshot. No prior filing versions are substituted.
function deskCoverage(snapshot, key, before) {
  if (!snapshot?.sec_issuers || !Array.isArray(snapshot.rows) || !snapshot.snapshot_id ||
      !publicFilingDay(snapshot.as_of) || !publicFilingDay(before) || before>snapshot.as_of)
    throw Error("Choose a valid filing cutoff within this SEC publication.");
  const fcf = key === "free_cash_flow";
  if (!fcf && !Object.hasOwn(issuerAccountTags,key)) throw Error("Choose an annual SEC field.");
  const groups = new Map();
  let invalidIds = 0;
  for (const row of snapshot.rows) {
    if (typeof row?.cik!=="string" || !/^\d{10}$/.test(row.cik) || !Number(row.cik)) {
      invalidIds++;
      continue;
    }
    if (!groups.has(row.cik)) groups.set(row.cik,[]);
    groups.get(row.cik).push(row);
  }
  function read(row,field) {
    const value = row.metrics?.[field], p = row.evidence?.[field], end = row.period_end;
    if (value == null && !p) return {issue:"Absent"};
    if (!p) return {issue:"Missing receipt"};
    if (!publicFilingDay(p.filed) || !publicFilingDay(end) || end>p.filed)
      return {issue:"Invalid dates"};
    if (p.filed>=before) return {issue:"Outside cutoff"};
    const url = publishedIndex(row.cik,p.accession,p.filed,before);
    if (!url || !issuerAccountTags[field].includes(p.tag) ||
        (p.cik != null && p.cik!==row.cik) || (p.end != null && p.end!==end) ||
        (p.taxonomy != null && p.taxonomy!=="us-gaap") ||
        (p.unit != null && p.unit!=="USD") || (p.currency != null && p.currency!=="USD") ||
        (p.form != null && !["10-K","10-K/A"].includes(p.form)) ||
        (p.source_url != null && ![url,url+"l"].includes(p.source_url)))
      return {issue:"Invalid receipt"};
    if (!Number.isFinite(value) || Math.abs(value)>Number.MAX_SAFE_INTEGER) return {issue:"Invalid value"};
    return {field,value,end,tag:p.tag,filed:p.filed,accession:p.accession,url};
  }
  function assess(row) {
    const fields = fcf ? ["operating_cash","capex"] : [key];
    const inputs = fields.map(f=>read(row,f));
    const receipts = inputs.filter(r=>r.url);
    const exclude = (status,reason=status) => ({status,reason,receipts});
    const issues = inputs.flatMap((r,i)=>r.issue ? [fields[i]+" · "+r.issue] : []);
    if (issues.length) return exclude(inputs.find(r=>r.issue).issue,issues.join(" / "));
    const [first,payment] = inputs;
    let value = first.value;
    if (fcf) {
      if (payment.value<0) return exclude("Signed payment","Negative PP&E payment · outlay direction unresolved");
      if (first.accession!==payment.accession || first.filed!==payment.filed)
        return exclude("Different filings","Cash flow and payment require one filing");
      value = publishedStatementFCF(row.metrics);
      if (!Number.isFinite(value) || Math.abs(value)>Number.MAX_SAFE_INTEGER)
        return exclude("FCF mismatch","Published FCF absent or inconsistent with the two amounts");
    }
    const age = (Date.parse(before)-Date.parse(first.end))/86400000;
    const status = age>540 ? "Older than 540 days" : "Current";
    return {status,reason:status,receipts,value,age};
  }
  const rows = [], counts = new Map();
  let covered = 0;
  for (const [cik,list] of groups) {
    let audit = assess(list[0]);
    if (list.length>1) {
      const expected = JSON.stringify(audit);
      if (list.slice(1).some(row=>JSON.stringify(assess(row))!==expected))
        audit = {status:"Listing conflict",reason:"Listings disagree for one CIK",receipts:[]};
    }
    if (audit.value != null) covered++;
    counts.set(audit.status,(counts.get(audit.status)||0)+1);
    const tickers = [...new Set(list.map(r=>r.ticker))].sort().join(", ");
    rows.push({cik,tickers,...audit});
  }
  return {rows,counts,covered,invalidIds};
}

function mountCoverageDesk(monitor,openIssuer) {
  const primary = new Map(report.rows.map(r=>[r.cik,r]));
  const fcf = "free_cash_flow";
  const cash = deskCoverage(report,fcf,report.as_of);
  const byCIK = new Map(cash.rows.map(r=>[r.cik,r]));
  const box = tn("details",undefined,"health-section");
  box.id = "coverage-desk";
  monitor.after(box);
  const controls = tn("div",undefined,"monitor-controls");
  const field = tn("select"), cutoff = tn("input"), filter = tn("select"), query = tn("input");
  field.add(new Option("Free cash flow · derived",fcf));
  for (const key of Object.keys(issuerAccountTags).sort()) {
    const name = {capex:"PP&E payments",operating_cash:"Operating cash flow",
      property_plant_equipment:"Net PP&E",debt_current:"Current portion of long-term debt",
      debt_noncurrent:"Noncurrent long-term debt"}[key] || key[0].toUpperCase()+key.slice(1).replaceAll("_"," ");
    field.add(new Option(name,key));
  }
  cutoff.type="date"; cutoff.max=cutoff.value=report.as_of;
  query.type="search"; query.placeholder="Ticker or CIK"; query.maxLength=60;
  for(const [label,control] of [["Annual field",field],["Coverage filed before",cutoff],
    ["Coverage state",filter],["Find issuer",query]]) {
    const wrap=tn("label",label+" ");
    wrap.append(control);
    controls.append(wrap);
  }
  const summary = tn("p",undefined,"val-note"), count = tn("span"), output = tn("div");
  summary.setAttribute("role","status");
  let audit, matches=[], offset=0;
  const size=10;
  const previous=tb("Previous gaps",()=>{offset-=size; draw();});
  const next=tb("Next gaps",()=>{offset+=size; draw();});
  const save=tb("Export coverage review",()=>{
    const proof = r => [r?.field,r?.value,r?.end,r?.tag,r?.filed,r?.accession,r?.url];
    const labels = ["field","usd","end","tag","filed","accession","sec_index"];
    const header = ["cik","tickers","requested","state","reason","eligible_usd","age_days","filed_before",
      "report_date","snapshot_id",...labels.map(k=>"input_1_"+k),...labels.map(k=>"input_2_"+k)];
    terminalCSV([header,...matches.map(r=>[r.cik,r.tickers,field.value,r.status,r.reason,r.value,r.age,
      cutoff.value,report.as_of,report.snapshot_id,...proof(r.receipts[0]),...proof(r.receipts[1])])],
      "sec-coverage-"+field.value+"-"+cutoff.value+".csv");
  });
  const actions=tn("div",undefined,"terminal-actions");
  actions.append(previous,next,count,save);
  const note=tn("p","SEC EDGAR · annual US GAAP, USD. Coverage counts distinct CIKs with eligible receipts. Age runs from fiscal year end to the selected cutoff. FCF requires operating cash less nonnegative PP&E payments from one filing and agreement with published FCF. Earlier cutoffs hide later evidence without reconstructing prior filings. Issuer buttons open the full published snapshot.","val-note");
  const guide=tn("a","SEC financial data documentation ↗");
  guide.href="https://www.sec.gov/edgar/sec-api-documentation";
  guide.rel="noopener noreferrer"; guide.target="_blank";
  note.append(" ",guide);
  box.append(tn("summary","SEC coverage · annual fields, exclusions and source filings"),controls,summary,
    actions,output,note);
  const format=v=>v==null ? "—" : v.toLocaleString("en-US",{maximumSignificantDigits:16});
  function sources(receipts) {
    const cell=tn("div");
    for (const r of receipts) {
      const line=tn("div",r.field+" "+format(r.value)+" · "+r.filed+" · ");
      const link=tn("a",r.accession+" ↗");
      link.href=r.url; link.target="_blank"; link.rel="noopener noreferrer";
      line.append(link);
      const tag=tn("div",r.tag,"val-note");
      tag.style.overflowWrap="anywhere";
      tag.style.whiteSpace="normal";
      cell.append(line,tag);
    }
    return receipts.length ? cell : "—";
  }
  function draw() {
    previous.disabled=offset<=0;
    next.disabled=offset+size>=matches.length;
    save.disabled=!matches.length;
    count.textContent=matches.length ? (offset+1)+"–"+Math.min(offset+size,matches.length)+" of "+fmt(matches.length) : "No matching issuers";
    output.replaceChildren();
    if (matches.length) output.append(terminalTable(["Issuer / CIK","Decision","Fiscal end","Age · days","Eligible USD","Inputs · USD / filed / SEC index"],
      matches.slice(offset,offset+size).map(r=>{
        const button=tb(r.tickers,()=>openIssuer(primary.get(r.cik)));
        const issuer=tn("div");
        issuer.append(button,tn("div",r.cik,"val-note"));
        return [issuer,r.reason,r.receipts[0]?.end,r.age,format(r.value),sources(r.receipts)];
      })));
  }
  function narrow() {
    const term=query.value.trim().toUpperCase();
    matches=(audit?.rows||[]).filter(r=>
      (filter.value==="all" || (filter.value==="excluded" ? r.value==null : r.status===filter.value)) &&
      (!term || r.tickers.includes(term) || r.cik.includes(term)));
    offset=0;
    draw();
  }
  function refresh() {
    const state=filter.value;
    filter.replaceChildren();
    try {
      audit=field.value===fcf && cutoff.value===report.as_of ? cash : deskCoverage(report,field.value,cutoff.value);
      const {rows,counts,covered,invalidIds}=audit;
      const current=counts.get("Current")||0;
      const pct=n=>rows.length ? (100*n/rows.length).toFixed(1)+"%" : "—";
      summary.textContent=fmt(covered)+" / "+fmt(rows.length)+" issuers covered ("+pct(covered)+") · "+
        fmt(current)+" within 540 days ("+pct(current)+") · "+fmt(invalidIds)+" listing rows with invalid CIK";
      filter.add(new Option("Excluded · "+fmt(rows.length-covered),"excluded"));
      filter.add(new Option("All issuers · "+fmt(rows.length),"all"));
      for(const [key,n] of [...counts].sort()) filter.add(new Option(key+" · "+fmt(n),key));
      if ([...filter.options].some(o=>o.value===state)) filter.value=state;
    } catch (e) {
      audit=null;
      summary.textContent=e.message;
    }
    narrow();
  }
  field.onchange=cutoff.oninput=refresh;
  filter.onchange=query.oninput=narrow;
  box.ontoggle=()=>{if (box.open) refresh();};
  return row=>byCIK.get(row.cik) || {reason:"Invalid issuer identity"};
}

// No TradingView observations are read back from the provider frame. SEC
// measurements are historical accounting facts. They cannot set market prices.
function digitalMarketReview(records,before,through,sort="newest") {
  const seen=new Set(),quarters=[];
  if(!["newest","oldest","units","cost","fair"].includes(sort)) throw Error("Check sort order.");
  for(const r of filedRecords(records,before,through)) {
    const valid=r.cik==="0001050446" && r.issuer==="Strategy Inc." && r.form==="10-Q" &&
      r.asset==="BTC" && r.asset_name==="Bitcoin" && r.unit==="USD thousands" &&
      typeof r.period==="string" && /^\d{4}-\d\d-\d\d$/.test(r.period) &&
      Number.isFinite(Date.parse(r.period)) && new Date(r.period).toISOString().slice(0,10)===r.period &&
      r.period<=r.filed && /^R\d+\.htm$/.test(r.document) && !seen.has(r.period) &&
      Number.isSafeInteger(r.btc) && r.btc>0 && [r.cost,r.fair].every(n=>
        Number.isSafeInteger(n) && n>=0 && Number.isSafeInteger(n*1000));
    if(!valid) throw Error("Check the issuer, period, units and digital asset receipt.");
    seen.add(r.period);
    quarters.push({issuer:r.issuer,cik:r.cik,asset:r.asset,period:r.period,filed:r.filed,accession:r.accession,
      units:r.btc,cost:r.cost*1000,fair:r.fair*1000,difference:(r.fair-r.cost)*1000,
      source:r.source,index:r.index});
  }
  return quarters.sort((a,b)=>{
    if(sort==="oldest") return a.period.localeCompare(b.period);
    if(sort!=="newest" && a[sort]!==b[sort]) return b[sort]-a[sort];
    return b.period.localeCompare(a.period);
  });
}

function mountDigitalMarketDashboard() {
  if($("digital-market-dashboard")) return;
  const panel=tn("details",undefined,"health-section"),controls=tn("div",undefined,"monitor-controls");
  panel.id="digital-market-dashboard";
  const output=tn("div"),status=tn("p","","val-note"),order=tn("select"),day=tn("input");
  status.setAttribute("role","status");
  for(const [key,label] of [["newest","Newest first"],["oldest","Oldest first"],["units","Most BTC"],
      ["cost","Highest cost basis"],["fair","Highest fair value"]]) order.add(new Option(label,key));
  day.type="date";
  day.value=day.max=report.as_of;
  for(const [title,field] of [["BTC filings through",day],["Order issuer observations",order]]) {
    const label=tn("label",title+" ");
    field.setAttribute("aria-label",title);
    label.append(field);
    controls.append(label);
  }
  function draw() {
    output.replaceChildren();
    if(!day.value || !day.validity.valid) {status.textContent="Choose a date through "+report.as_of+".";return;}
    let rows;
    try {rows=digitalMarketReview(report.digital_asset_filings,report.as_of,day.value,order.value);}
    catch {status.textContent="Issuer observations failed validation. No amounts shown.";return;}
    if(!rows.length) {status.textContent="No eligible issuer observations through this date.";return;}
    status.textContent=rows[0].issuer+" · CIK "+rows[0].cik+" · "+rows.length+
      " SEC 10-Q observations · filings before "+report.as_of+" · historical, not live";
    const number=n=>n.toLocaleString("en-US");
    const inspect=tn("div");
    function show(r) {
      inspect.replaceChildren(tn("p","Bitcoin · BTC · "+r.period+" · filed "+r.filed+
        " · issuer USD thousands × 1,000. Fair value less cost basis is the difference between two balance amounts. "+
        "It does not measure trading returns or market capitalization.","val-note"),
        documentLink("SEC digital asset table",r.source)," · ",documentLink(r.accession,r.index));
    }
    output.append(terminalTable(["Period end","Asset","Approx. BTC","Cost basis USD","Fair value USD",
        "Fair less cost USD","Filed","SEC table"],
      rows.map(r=>[tb(r.period,()=>show(r)),r.asset,number(r.units),number(r.cost),number(r.fair),
        (r.difference>0?"+":"")+number(r.difference),r.filed,documentLink("10-Q",r.source)])),inspect);
    show(rows[0]);
  }
  const markets=tb("Open TradingView crypto screener",()=>{
    const board=$("market-board"),button=board.querySelector('[data-market="crypto"]');
    board.open=true;
    button.click();
    button.focus({preventScroll:true});
    board.scrollIntoView({block:"start"});
  });
  const external=documentLink("TradingView crypto markets","https://www.tradingview.com/crypto-coins-screener/");
  panel.append(tn("summary","Digital assets · crypto markets and issuer holdings"),
    markets," · ",external,
    tn("p","TradingView supplies the separate market view. Check venue, symbol, units and delays there. "+
      "The date control below filters issuer evidence only.","val-note"),
    tn("h3","Bitcoin holdings in SEC filings"),controls,status,output);
  order.onchange=day.oninput=draw;
  panel.ontoggle=()=>{if(panel.open) draw();};
  $("market-board").after(panel);
  mountDisclosedSupply(panel);
}

// Historical reported dollar amounts in millions. Actual issuer and prior-year
// columns share a source. Keep quarter flows separate from annual and YTD totals.
function circleSupplyEditions() {
  return [
    ["2025-12-31","10-K","0001876042-26-000062","2026-03-09T08:36:51-04:00",
      [75266,64870,12503,257465,226056],[43857,33342,2236,141342,121897]],
    ["2026-03-31","10-Q","0001876042-26-000150","2026-05-11T09:16:55-04:00",
      [77049,75200,13669,73539,71756],[59976,54136,3857,53222,37103]],
    ["2026-06-30","10-Q","0001876042-26-000248","2026-08-05T09:02:57-04:00",
      [73269,76524,12442,83004,86784],[61333,61039,6040,42174,40817]],
    ["2026-09-30","10-Q","0001876042-26-000311","2026-11-04T09:12:46-05:00",
      [73879,73264,13868,104304,103694],[73749,67842,10234,79680,67264]]
  ];
}

function disclosedSupply(before,through,editions=circleSupplyEditions()) {
  const check=ok=>{if(!ok) throw Error("Check USDC filing identity, period, units and cutoff.");};
  const day=d=>typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
      Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  check(day(before) && day(through) && through<=before && Array.isArray(editions));
  const registry=circleSupplyEditions(),seen=new Set(),rows=[];
  for (const edition of editions) {
    check(Array.isArray(edition) && edition.length===6);
    const [end,form,accession,accepted,current,prior]=edition;
    const record=registry.find(e=>e[2]===accession);
    check(record && record[0]===end && record[1]===form && record[3]===accepted && !seen.has(accession));
    seen.add(accession);
    const filed=accepted.slice(0,10);
    if (filed>=before || filed>through) continue;
    const base="https://www.sec.gov/Archives/edgar/data/1876042/"+accession.replaceAll("-","")+"/";
    for (const [i,amounts] of [current,prior].entries()) {
      check(Array.isArray(amounts) && amounts.length===5 && record[i+4].every((expected,j)=>
        Number.isSafeInteger(amounts[j]) && amounts[j]>=0 && amounts[j]===expected));
      const [closing,average,platform,minted,redeemed]=amounts;
      const year=Number(end.slice(0,4))-i;
      const quarter=Number(end.slice(5,7))/3;
      const start=year+"-"+(form==="10-K"?"01":String(3*quarter-2).padStart(2,"0"))+"-01";
      check(platform<=closing);
      rows.push({end:year+end.slice(4),start,frequency:form==="10-K"?"Year":"Q"+quarter,
        column:i?"Comparative":"Current period",closing,average,platform,minted,redeemed,
        net:minted-redeemed,change:i?null:closing-prior[0],percent:!i && prior[0]>0?(closing/prior[0]-1)*100:null,
        form,filed,accepted,accession,source:base+"crcl-"+end.replaceAll("-","")+".htm",
        index:base+accession+"-index.htm"});
    }
  }
  // Verify a stock-flow bridge only when the opening date is actually covered.
  for (const r of rows) {
    const opening=new Date(Date.parse(r.start)-86400000).toISOString().slice(0,10);
    const previous=rows.find(other=>other.end===opening);
    r.opening=previous?.closing??null;
    r.openingSource=previous?.index??null;
    r.residual=previous?r.closing-previous.closing-r.net:null;
  }
  return rows.sort((a,b)=>b.end.localeCompare(a.end));
}

function disclosedSupplyCSV(rows,before,through) {
  return [["Issuer","CIK","Asset","Basis","Period start","Period end","Reported column","Unit",
    "Closing","Daily average","On platform","Minted","Redeemed","Net issuance","YoY change",
    "YoY percent","Opening","Stock change less net issuance","Opening source","Form","Filed","Accepted",
    "Accession","Original","SEC index","Filings through","Snapshot before"],
    ...rows.map(r=>["Circle Internet Group, Inc.","0001876042","USDC",r.frequency,r.start,r.end,r.column,
      "USD millions",r.closing,r.average,r.platform,r.minted,r.redeemed,r.net,r.change,r.percent,r.opening,
      r.residual,r.openingSource,r.form,r.filed,r.accepted,r.accession,r.source,r.index,through,before])];
}

function mountDisclosedSupply(after) {
  const panel=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  panel.id="disclosed-usdc";
  const through=tn("input"),frequency=tn("select"),output=tn("div"),note=tn("p","","val-note");
  note.setAttribute("role","status");
  through.type="date";through.max=through.value=report.as_of;
  for (const name of ["All periods","Quarter","Year"]) frequency.add(new Option(name,name));
  for (const [name,input] of [["USDC filings through",through],["Period basis",frequency]]) {
    const label=tn("label",name+" ");input.setAttribute("aria-label",name);label.append(input);controls.append(label);
  }
  let visible=[];
  const save=tb("Export USDC",()=>{
    if (visible.length) terminalCSV(disclosedSupplyCSV(visible,report.as_of,through.value),
      "usdc-disclosures-"+through.value+".csv");
  });
  controls.append(save);
  const number=n=>n==null?"—":n.toLocaleString("en-US");
  const signed=n=>n==null?"—":(n>0?"+":"")+number(n);
  function show() {
    output.replaceChildren();visible=[];save.disabled=true;
    let rows;
    try {rows=disclosedSupply(report.as_of,through.value);}
    catch {note.textContent="Check the date and disclosed USDC evidence. No figures shown.";return;}
    visible=rows.filter(r=>frequency.value==="All periods" || (frequency.value==="Year"?r.frequency==="Year":r.frequency!=="Year"));
    if (!visible.length) {note.textContent="No qualifying Circle filings for this date and basis.";return;}
    save.disabled=false;
    note.textContent="Circle Internet Group, Inc. · CIK 0001876042 · USD millions · historical filings through "+
      visible[0].filed+" · snapshot excludes filings on or after "+report.as_of;
    const detail=tn("div");
    function inspect(r) {
      detail.replaceChildren(tn("p",r.start+" to "+r.end+" · "+r.column+" · accepted "+r.accepted+
        " · change from comparable year "+(r.percent==null?"—":(r.percent>0?"+":"")+r.percent.toFixed(2)+"%"),"val-note"),
        documentLink("Circle "+r.form,r.source)," · ",documentLink(r.accession,r.index));
      if (r.opening!=null) {
        const line=tn("p","Opening "+number(r.opening)+" · closing "+number(r.closing)+
          " · change less net issuance "+signed(r.residual)+" · ","val-note");
        line.append(documentLink("Opening balance source",r.openingSource));detail.append(line);
      } else detail.append(tn("p","No eligible opening balance for this period.","val-note"));
    }
    output.append(terminalTable(["End · inspect","Period","Circulation","Daily mean","On platform","Minted",
      "Redeemed","Net issuance","YoY Δ","Filed · index"],visible.map(r=>[
      tb(r.end,()=>inspect(r)),r.frequency,number(r.closing),number(r.average),number(r.platform),
      number(r.minted),number(r.redeemed),signed(r.net),signed(r.change),documentLink(r.filed,r.index)])),detail);
    inspect(visible[0]);
  }
  panel.append(tn("summary","USDC supply · Circle filings"),controls,note,output,
    tn("p","Circle includes its own USDC and on-platform balances in circulation. It excludes allowed but unissued tokens, access-denied tokens and pending burns. Minted less redeemed "+
      "covers Circle Mint fiat activity over the stated quarter or year. Comparative columns use the same filing. "+
      "Rounded figures can leave a residual. No chain allocation, bridge balances, trading price or live supply.","val-note"));
  through.oninput=frequency.onchange=show;
  panel.ontoggle=()=>{if(panel.open) show();};
  after.after(panel);
}
