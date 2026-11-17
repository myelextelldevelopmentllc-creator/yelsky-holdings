// Desk overview, explicit local scans, link-only news and browser-local notes.
let activeScan = null;
let savedScans = [];
function displayScanScreen(row) {
  const saved = row.screens[strategy] || {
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
        screens: originalScreens.get(row) || row.screens,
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
  const news = report.news || { status: "unconfigured", items: [] },
    q = $("news-query").value.trim().toLowerCase(),
    scope = $("news-scope").value;
  const tickers = new Set(report.rows.filter(isWatched).map((r) => r.ticker));
  const messages = {
    unconfigured:
      "Add FINNHUB_API_KEY or MASSIVE_API_KEY as a repository secret to enable news.",
    access_denied:
      "The news provider denied access for this key or plan. No headlines were published.",
    rate_limited:
      "The provider rate limit was reached. Try the next hourly build.",
    unavailable: "News was unavailable during this build.",
    stale: "The news snapshot is stale and has been withheld.",
    empty: "The provider returned no usable recent headlines.",
  };
  const items = (news.items || []).filter(
    (item) =>
      safeArticleLink(item) &&
      (!q ||
        (
          item.title +
          " " +
          item.publisher +
          " " +
          (item.tickers || []).join(" ")
        )
          .toLowerCase()
          .includes(q)) &&
      (scope !== "watchlist" ||
        (item.tickers || []).some((t) => tickers.has(t))),
  );
  $("news-status").textContent =
    (messages[news.status] ||
      (news.provider || "Market news") +
        " · " +
        items.length +
        " matching headlines") +
    " · Hourly build snapshot" +
    (news.retrieved_at_utc ? " · retrieved " + news.retrieved_at_utc : "") +
    ". Provider access: " +
    (news.providers || []).map((p) => p.provider + ": " + p.status).join("; ") +
    ".";
  $("news-items").replaceChildren();
  for (const item of items.slice(0, 100)) {
    const article = interfaceNode("article", undefined, "news-item"),
      link = interfaceNode("a", item.title);
    link.href = safeArticleLink(item);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    article.append(
      interfaceNode(
        "small",
        item.publisher +
          " · " +
          item.published_at_utc +
          (item.provider ? " · via " + item.provider : ""),
      ),
      link,
      interfaceNode("p", (item.tickers || []).join(" · "), "val-note"),
    );
    $("news-items").append(article);
  }
  if (!items.length)
    $("news-items").append(
      interfaceNode(
        "p",
        "No headlines match. SEC filing events remain available below.",
        "val-note",
      ),
    );
  renderFilingEvents($("news-events"), 30);
  renderEarningsCalendar();
}
function renderFilingEvents(host, limit) {
  host.replaceChildren();
  const seen = new Set(),
    events = [];
  for (const row of report.rows)
    for (const item of row.event_evidence || []) {
      const key = row.cik + ":" + item.accession;
      if (
        seen.has(key) ||
        !/^\d{10}-\d{2}-\d{6}$/.test(item.accession) ||
        !/^\d+$/.test(row.cik)
      )
        continue;
      seen.add(key);
      events.push({ ...item, row });
    }
  events.sort((a, b) => b.filing_date.localeCompare(a.filing_date));
  for (const item of events.slice(0, limit)) {
    const article = interfaceNode("article", undefined, "news-item"),
      link = interfaceNode(
        "a",
        item.row.ticker + " · " + item.form + " filing ↗",
      );
    link.href =
      "https://www.sec.gov/Archives/edgar/data/" +
      Number(item.row.cik) +
      "/" +
      item.accession.replaceAll("-", "") +
      "/" +
      item.accession +
      "-index.html";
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
      "Listed securities · not scan results",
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
  for (const row of report.rows.filter(isWatched).slice(0, 6))
    $("desk-watchlist").append(
      action(row.ticker + " · " + row.name, () => openRow(row)),
    );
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
  const label = interfaceNode(
      "label",
      "Research notes · saved in this browser",
    ),
    input = document.createElement("textarea"),
    status = interfaceNode(
      "small",
      "No server sync. Notes remain on this device.",
    );
  input.maxLength = 4000;
  input.rows = 4;
  input.value = readPreference("yelsky.note." + securityKey(row), "");
  input.setAttribute("aria-label", "Research notes for " + row.ticker);
  input.oninput = () => {
    try {
      localStorage.setItem("yelsky.note." + securityKey(row), input.value);
      status.textContent = "Saved in this browser.";
    } catch {
      status.textContent =
        "Browser storage unavailable. Copy your note before closing.";
    }
  };
  label.append(input);
  host.append(heading("Research journal"), label, status);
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
    ];
    const lines = activeScan.matches.map(({ row, score, rank }) => [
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
    ]);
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
  for (const id of ["news-query", "news-scope"])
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
  const host = $("macro-panel");
  host.replaceChildren();
  const macro = report.macro || { status: "unconfigured" };
  host.append(
    interfaceNode("h2", "Federal Reserve / macro indicators"),
    interfaceNode(
      "p",
      "Status: " +
        macro.status +
        (macro.retrieved_at_utc
          ? " · retrieved " + macro.retrieved_at_utc
          : "") +
        " · Observation dates reflect daily, monthly or quarterly releases, not live quotes.",
      "val-note",
    ),
  );
  if (!macro.series?.length) {
    host.append(
      interfaceNode(
        "p",
        "Economic data is unavailable for this snapshot.",
        "val-note",
      ),
    );
    return;
  }
  for (const series of macro.series) {
    const item = series.observations?.[0],
      card = interfaceNode("article", undefined, "news-item"),
      link = interfaceNode("a", series.label);
    link.href = series.source;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    card.append(
      link,
      line(
        (item?.date || "No observation") + " · " + series.status,
        item
          ? item.value.toLocaleString("en-US", { maximumFractionDigits: 3 })
          : "Unavailable",
      ),
      interfaceNode("small", series.units),
    );
    if (Number.isFinite(series.year_over_year_pct))
      card.append(
        line(
          "CPI change vs same month last year",
          series.year_over_year_pct.toFixed(2) + "%",
        ),
      );
    host.append(card);
  }
  host.append(
    interfaceNode(
      "p",
      "Revised economic observations are unsuitable for point-in-time backtests without historical vintages. Treasury yields are inputs for review, not an automatically selected discount rate.",
      "val-note",
    ),
  );
}
