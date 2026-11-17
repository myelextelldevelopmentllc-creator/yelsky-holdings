const FMP_LABELS = {
  weightedAverageShsOut: "Basic weighted-average shares",
  weightedAverageShsOutDil: "Diluted weighted-average shares",
  outstandingShares: "Current shares outstanding",
  floatShares: "Float shares",
  freeFloat: "Free float (%)",
  revenueAvg: "Consensus annual revenue",
  epsAvg: "Consensus annual EPS",
  numAnalystsEps: "EPS analyst count",
  numAnalystsRevenue: "Revenue analyst count",
  capitalExpenditure: "Capital expenditure · signed source value",
};
function fmpValue(key, value) {
  if (!Number.isFinite(value)) return valueCell(null);
  if (/numAnalysts|^year$|^quarter$/.test(key)) return String(value);
  if (/eps/i.test(key)) return valueCell(value, "price");
  if (key === "freeFloat") return valueCell(value / 100, "percent");
  return valueCell(value, /shares|shsout/i.test(key) ? "shares" : "usd");
}
function renderEarningsCalendar() {
  const host = $("earnings-calendar");
  if (!host) return;
  host.replaceChildren();
  const calendar = report.extended_research?.calendar || {
      status: "unconfigured",
      rows: [],
    },
    query = $("news-query").value.trim().toLowerCase(),
    onlyWatched = $("news-scope").value === "watchlist",
    watchedTickers = new Set(
      report.rows.filter(isWatched).map((r) => r.ticker),
    );
  host.append(
    valElement(
      "p",
      "FMP calendar · " +
        calendar.status +
        (calendar.retrieved_at_utc
          ? " · retrieved " + calendar.retrieved_at_utc
          : "") +
        " · Scheduled dates can change. Empty actuals are not zeros.",
      "val-note",
    ),
  );
  const rows = (calendar.rows || []).filter(
    (r) =>
      (!query || r.symbol.toLowerCase().includes(query)) &&
      (!onlyWatched || watchedTickers.has(r.symbol)),
  );
  if (!rows.length) {
    host.append(
      valElement(
        "p",
        "No earnings events available for this filter.",
        "val-note",
      ),
    );
    return;
  }
  host.append(
    renderFinancialTable({
      title: "Earnings calendar · reported source units",
      headers: [
        "Date",
        "Company",
        "EPS estimate",
        "EPS actual",
        "Surprise (%)",
        "Revenue estimate (m)",
        "Revenue actual (m)",
      ],
      rows: rows.slice(0, 100).map((r) => {
        const v = r.values,
          surprise =
            Number.isFinite(v.epsActual) &&
            Number.isFinite(v.epsEstimated) &&
            v.epsEstimated !== 0
              ? (v.epsActual - v.epsEstimated) / Math.abs(v.epsEstimated)
              : null;
        return [
          r.date,
          r.symbol,
          valueCell(v.epsEstimated, "price"),
          valueCell(v.epsActual, "price"),
          valueCell(surprise, "percent"),
          valueCell(v.revenueEstimated),
          valueCell(v.revenueActual),
        ];
      }),
    }),
  );
  host.append(
    valElement(
      "p",
      "Up to 100 events displayed. EPS units follow the issuer/provider and are not assumed to be USD; revenue is displayed in millions of source currency.",
      "val-note",
    ),
  );
}
function renderExtendedResearch(host, row, onSections) {
  host.append(
    valElement("h3", "FMP fundamentals, estimates & transcripts"),
    valElement(
      "p",
      "Additional provider figures are shown alongside SEC facts and do not overwrite them. Annual weighted-average diluted shares differ from current shares outstanding. Consensus estimates are not reported results or historical estimate revisions. Values are in source-currency millions except EPS, counts and percentages.",
      "val-note",
    ),
  );
  const research = row.fmp_research;
  if (!research) {
    host.append(
      valElement(
        "p",
        "Extended research has not been loaded for this company. Data & coverage lists the loaded research universe.",
        "val-alert",
      ),
    );
    onSections([]);
    return;
  }
  const sections = [];
  for (const endpoint of [
    "income-statement",
    "balance-sheet-statement",
    "cash-flow-statement",
    "shares-float",
    "analyst-estimates",
  ]) {
    const entry = research[endpoint] || { status: "unavailable", rows: [] };
    host.append(
      line(
        endpoint.replaceAll("-", " "),
        entry.status +
          (entry.retrieved_at_utc ? " · " + entry.retrieved_at_utc : ""),
      ),
    );
    if (!entry.rows?.length) continue;
    const section = {
      title: endpoint.replaceAll("-", " "),
      headers: ["Period / observation date", "Metric", "Value", "Currency"],
      rows: entry.rows.flatMap((record) =>
        Object.entries(record.values).map(([key, value]) => [
          record.date,
          FMP_LABELS[key] || key.replace(/([A-Z])/g, " $1"),
          fmpValue(key, value),
          record.currency || "Not supplied",
        ]),
      ),
    };
    sections.push(section);
    host.append(renderFinancialTable(section));
  }
  const comparisons = [
    ["income-statement", "revenue", "revenue"],
    ["income-statement", "operatingIncome", "operating_income"],
    ["income-statement", "netIncome", "net_income"],
    ["balance-sheet-statement", "totalAssets", "assets"],
    ["balance-sheet-statement", "totalLiabilities", "liabilities"],
  ];
  const comparison = {
    title: "Same-period USD comparison · differences require review",
    headers: ["Metric", "SEC ($m)", "FMP ($m)", "Difference ($m)"],
    rows: comparisons.map(([endpoint, field, metric]) => {
      const record = research[endpoint]?.rows?.find(
          (r) => r.date === row.period_end && r.currency === "USD",
        ),
        source = record?.values?.[field],
        sec = row.metrics?.[metric];
      return [
        metric,
        valueCell(sec),
        valueCell(source),
        valueCell(
          Number.isFinite(sec) && Number.isFinite(source) ? source - sec : null,
        ),
      ];
    }),
  };
  sections.push(comparison);
  host.append(renderFinancialTable(comparison));
  const metadata = research["earning-call-transcript-dates"] || {
    status: "unavailable",
    rows: [],
  };
  host.append(
    valElement("h4", "Earnings-call transcripts"),
    valElement(
      "p",
      "Transcript index: " +
        metadata.status +
        ". Full text is fetched only through your authenticated private research account. It is not embedded in the public dashboard or Excel export.",
      "val-note",
    ),
  );
  const reader = valElement("section", undefined, "transcript-reader");
  for (const record of (metadata.rows || []).slice(0, 8)) {
    const year = record.values.year,
      quarter = record.values.quarter;
    host.append(
      action(
        record.date +
          " · " +
          year +
          " Q" +
          quarter +
          " · Open private transcript",
        async () => {
          reader.replaceChildren(
            valElement("p", "Loading private transcript…", "val-note"),
          );
          try {
            const response = await fetch(
              "/api/fmp/transcript?" +
                new URLSearchParams({ symbol: row.ticker, year, quarter }),
              { credentials: "same-origin", redirect: "error" },
            );
            if (response.status === 401)
              throw Error(
                "Sign in under Data & coverage to read private transcripts.",
              );
            let data;
            try {
              data = await response.json();
            } catch {
              throw Error("Private transcript service is not configured.");
            }
            if (!response.ok)
              throw Error(data.error || "Transcript request failed.");
            const label = valElement("label", "Find in transcript"),
              input = document.createElement("input"),
              content = valElement("pre", data.content);
            input.type = "search";
            input.setAttribute("aria-label", "Find in private transcript");
            label.append(input);
            const status = valElement(
              "p",
              "Use a word or phrase to find matching transcript paragraphs.",
              "val-note",
            );
            input.oninput = () => {
              const q = input.value.trim().toLowerCase();
              const paragraphs = data.content.split(/\n+/),
                matches = q
                  ? paragraphs.filter((p) => p.toLowerCase().includes(q))
                  : paragraphs;
              content.textContent = matches.join("\n\n");
              status.textContent = q
                ? matches.length + " matching paragraphs"
                : "Full transcript";
            };
            reader.replaceChildren(
              valElement(
                "h4",
                data.symbol + " · " + data.year + " Q" + data.quarter,
              ),
              valElement(
                "p",
                "FMP transcript · " + data.date + " · Private account access",
                "val-note",
              ),
              label,
              status,
              content,
            );
            reader.append(
              action("Download private transcript", () =>
                saveDownload(
                  data.content,
                  row.ticker + "-" + year + "-Q" + quarter + "-transcript.txt",
                  "text/plain",
                ),
              ),
            );
          } catch (error) {
            reader.replaceChildren(valElement("p", error.message, "val-alert"));
          }
        },
      ),
    );
  }
  host.append(reader);
  sections.push({
    title: "Extended research provenance",
    headers: ["Field", "Value"],
    rows: [
      ["Provider", "Financial Modeling Prep"],
      ["Company", row.ticker],
      ["Report cutoff", report.as_of],
      [
        "Period basis",
        "Annual source statements and annual consensus estimates; not NTM.",
      ],
      [
        "Reconciliation",
        "Review issuer currency, period and definitions before using source differences.",
      ],
      [
        "Transcripts",
        "Full text excluded from this export; private reader only.",
      ],
    ],
  });
  onSections(sections);
}
