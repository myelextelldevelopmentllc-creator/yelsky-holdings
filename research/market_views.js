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
function normalizedMacroPoints(series, mode, range, anchor) {
  const source =
      mode === "yoy"
        ? series.year_over_year_observations || []
        : series.observations || [],
    byDate = new Map();
  for (const point of source)
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(point.date) &&
      Number.isFinite(Date.parse(point.date)) &&
      Number.isFinite(point.value)
    )
      byDate.set(point.date, { date: point.date, value: point.value });
  for (const date of series.missing_dates || [])
    if (!byDate.has(date) && /^\d{4}-\d{2}-\d{2}$/.test(date))
      byDate.set(date, { date, value: null });
  const end = Date.parse(anchor) || Date.now(),
    start = end - (MACRO_WINDOWS[range] || MACRO_WINDOWS["5y"]) * 86400000;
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
        "Too few observations to show a meaningful trend in this range. The latest published value is shown above; choose a longer period for a chart.",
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
function renderMacroDashboard() {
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
      latest = valid.at(-1) || [...(mode === "yoy" ? series.year_over_year_observations || [] : series.observations || [])].filter(p => Number.isFinite(p.value)).at(-1),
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
    const article = item.authorized_article;
    if (article?.text && article.credit && Date.parse(article.display_until_utc) > Date.now()) {
      dialog.append(interfaceNode("p", article.credit, "val-note"),
        interfaceNode("div", article.text, "news-reader-copy"));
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
  const news = report.news || { status: "unconfigured", items: [] },
    q = $("news-query").value.trim().toLowerCase(),
    scope = $("news-scope").value,
    order = $("news-order").value,
    window = $("news-window").value,
    watchedTickers = new Set(
      report.rows.filter(isWatched).map((r) => r.ticker),
    ),
    now = Date.now();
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
    unconfigured:
      "Add FINNHUB_API_KEY or MASSIVE_API_KEY as a repository secret to enable news.",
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
        "No headlines match these filters. Try another topic or timeframe. SEC filing events remain available below.",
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
  panel.ontoggle=()=>draw(true);
  new MutationObserver(()=>{if(!$("view-news").hidden) draw(true);})
    .observe($("view-news"),{attributes:true,attributeFilter:["hidden"]});
  $("view-news").querySelector(".page-heading").after(panel);
}
