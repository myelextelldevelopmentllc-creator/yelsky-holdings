// Workspace navigation and local preferences. Research facts remain unchanged.
let watchlistOnly = false;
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
  desk: "Desk overview",
  news: "News & events",
  universe: "Scan builder",
  watchlist: "Watchlist",
  models: "Financial models",
  terminal: "Research terminal",
  methodology: "Methodology",
  data: "Data & coverage",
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
function navigateWorkspace(view, changeHistory = true) {
  view = normalizeView(view);
  const section = view === "watchlist" ? "universe" : view;
  for (const panel of document.querySelectorAll("[data-workspace]"))
    panel.hidden = panel.dataset.workspace !== section;
  for (const link of document.querySelectorAll("[data-route]")) {
    const active = link.dataset.route === view;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  document.title = viewNames[view] + " — YELSKY HOLDINGS";
  $("view-name").textContent = viewNames[view];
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
  if (view === "desk") renderDesk();
  if (view === "news") renderNews();
  if (section === "universe") {
    page = 0;
    render();
  }
  if (view === "data") renderDataHealth();
  if (changeHistory && location.hash !== "#" + view)
    history.pushState(null, "", location.href.split("#")[0] + "#" + view);
  window.scrollTo({ top: 0, behavior: "auto" });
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
function renderDataHealth() {
  const host = $("data-health");
  host.replaceChildren();
  host.append(interfaceNode('p','Extended FMP research: '+(report.extended_research?.status||'unconfigured')+' · loaded symbols: '+(report.extended_research?.symbols?.join(', ')||'none')+'. Full-universe screening coverage is independent of this selected-company research sample.','val-note'));
  const priceRefresh = report.price_refresh || {};
  if (priceRefresh.status && priceRefresh.status !== 'not_recorded')
    host.append(interfaceNode('p', 'Price refresh: '+priceRefresh.status+' · provider: '+(priceRefresh.provider_status||'available')+' · price date: '+(priceRefresh.price_date||'unavailable')+'. '+(priceRefresh.message||''), 'val-note'));
  const companies = new Set(report.rows.map((r) => r.cik)).size;
  host.append(interfaceNode("p", "Coverage definitions: " + fmt(report.rows.length) + " listed security rows (scan universe), " + fmt(companies) + " distinct SEC company identifiers, and dated prices counted only when a published security has a valid close. Provider market-data totals can include symbols outside this candidate universe. These figures use different denominators.", "val-note"));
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
      "Across " + fmt(report.rows.length) + " listed candidates",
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
  readPreference("yelsky.appearance", "light") === "dark" ? "dark" : "light",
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
}
globalSearch.addEventListener("input", showSuggestions);
globalSearch.addEventListener("keydown", event => {
  if (event.key === "Escape") { closeSuggestions(); globalSearch.blur(); return; }
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    if (!suggestionRows.length) return;
    event.preventDefault();
    suggestionIndex = (suggestionIndex + (event.key === "ArrowDown" ? 1 : -1) + suggestionRows.length) % suggestionRows.length;
    [...suggestions.children].forEach((button,i) => button.setAttribute("aria-selected", String(i === suggestionIndex)));
    globalSearch.setAttribute("aria-activedescendant", "global-suggestion-" + suggestionIndex);
  }
  if (event.key === "Enter") {
    event.preventDefault();
    if (suggestionRows.length) { const row = suggestionRows[suggestionIndex]; closeSuggestions(); globalSearch.value = ""; openRow(row); }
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
window.addEventListener("popstate", () =>
  navigateWorkspace(location.hash, false),
);
window.addEventListener("hashchange", () =>
  navigateWorkspace(location.hash, false),
);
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
navigateWorkspace(location.hash, false);
