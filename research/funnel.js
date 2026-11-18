const SELECTION_INDICATORS = [
  ["revenue_cagr_3y", "Revenue CAGR · 3 years", "min", "percent"],
  ["revenue_cagr_5y", "Revenue CAGR · 5 years", "min", "percent"],
  [
    "revenue_growth_consistency",
    "Positive-sales-growth share of 3–5 annual changes",
    "min",
    "percent",
  ],
  [
    "operating_margin_change",
    "Annual operating-margin improvement (percentage points)",
    "min",
    "percent",
  ],
  ["roic", "Estimated ROIC", "min", "percent"],
  ["fcf", "Annual free cash flow", "min", "usd"],
  [
    "fcf_consistency",
    "Positive-FCF share of available 3–5 annual periods",
    "min",
    "percent",
  ],
  ["operating_margin", "Operating margin", "min", "percent"],
  ["debt_ebitda", "Long-term debt / EBITDA proxy", "max", "multiple"],
  ["pe", "Trailing P/E proxy", "max", "multiple"],
  ["ev_ebitda", "EV / EBITDA proxy", "max", "multiple"],
  ["ev_sales", "EV / sales proxy", "max", "multiple"],
  [
    "earnings_revisions",
    "Earnings revisions · no estimate-history feed",
    "min",
    "percent",
  ],
  [
    "insider_ownership",
    "Insider ownership · no ownership feed",
    "min",
    "percent",
  ],
  ["momentum", "Momentum · price history not connected", "min", "percent"],
  ["volatility", "Volatility · price history not connected", "max", "percent"],
];
function indicatorPass(row, criteria) {
  for (const [key, bound] of Object.entries(criteria || {})) {
    const spec = SELECTION_INDICATORS.find((s) => s[0] === key);
    if (!spec || !Number.isFinite(bound))
      throw Error("Invalid indicator threshold.");
    const value = row.selection?.values?.[key];
    if (!Number.isFinite(value))
      return { pass: false, reason: "missing_" + key };
    if (spec[2] === "min" ? value < bound : value > bound)
      return { pass: false, reason: "threshold_" + key };
  }
  return { pass: true };
}
function readReview(row) {
  try {
    return (
      JSON.parse(readPreference("yelsky.review." + securityKey(row), "{}")) ||
      {}
    );
  } catch {
    return {};
  }
}
function reviewedStage(row) {
  const r = readReview(row);
  return r.thesis?.trim() && r.source?.trim() && r.researched
    ? r.stage === "candidate" && r.moat === "supported"
      ? "candidate"
      : "researched"
    : "pending";
}
function funnelCounts(scan) {
  const retained = scan?.matches.map((m) => m.row) || [];
  return [
    ["Published securities", report.rows.length],
    ["Basic filters + strategy coverage", scan?.basicPassed ?? 0],
    ["Financial criteria passed", scan?.totalMatches ?? 0],
    ["Shortlist retained by your result limit", retained.length],
    [
      "Researched · analyst reviewed",
      retained.filter((r) => reviewedStage(r) !== "pending").length,
    ],
    [
      "Investment candidates · analyst designated",
      retained.filter((r) => reviewedStage(r) === "candidate").length,
    ],
  ];
}
function renderFunnel() {
  const host = $("selection-funnel");
  if (!host) return;
  host.replaceChildren();
  host.append(
    interfaceNode("h2", "Investment selection funnel"),
    interfaceNode(
      "p",
      "Actual counts from this scan, in listed securities. Companies may have multiple share classes. Research completion and investment candidacy require an analyst review; a score alone does not establish either.",
      "val-note",
    ),
  );
  const grid = interfaceNode("div", undefined, "funnel-stages");
  for (const [label, count] of funnelCounts(activeScan)) {
    const card = interfaceNode("article", undefined, "health-card");
    card.append(
      interfaceNode("span", label),
      interfaceNode("strong", activeScan ? fmt(count) : "—"),
    );
    grid.append(card);
  }
  host.append(grid);
}
function setupSelectionIndicators() {
  const details = interfaceNode("details"),
    summary = interfaceNode("summary", "Institutional selection indicators"),
    grid = interfaceNode("div", undefined, "scan-grid");
  details.append(
    summary,
    interfaceNode(
      "p",
      "Optional thresholds use recent annual facts and dated market-cap inputs. Blank skips a criterion. A selected threshold excludes missing values. Ratios labeled proxy require accounting review. Unsupported feeds stay unavailable.",
      "val-note",
    ),
    grid,
  );
  for (const [key, label, direction, format] of SELECTION_INDICATORS) {
    const count = report.rows.filter((r) =>
      Number.isFinite(r.selection?.values?.[key]),
    ).length;
    const field = interfaceNode(
        "label",
        (direction === "min" ? "Minimum " : "Maximum ") +
          label +
          (format === "percent" ? " (%)" : format === "usd" ? " ($m)" : " (×)"),
      ),
      input = document.createElement("input");
    input.type = "number";
    input.step = "any";
    input.dataset.indicator = key;
    input.dataset.scale =
      format === "percent" ? 0.01 : format === "usd" ? 1e6 : 1;
    input.setAttribute("aria-label", field.textContent);
    input.disabled = count === 0;
    input.dataset.availableCount = count;
    field.append(
      input,
      interfaceNode(
        "small",
        fmt(count) + " / " + fmt(report.rows.length) + " available",
      ),
    );
    grid.append(field);
  }
  details.append(
    interfaceNode(
      "p",
      "Competitive advantage is a qualitative review supported by sources, recorded in each company brief. Analyst revisions, insider ownership, momentum and volatility require additional source datasets; Finnhub news does not provide these indicators.",
      "val-note",
    ),
  );
  details.append(
    action("Clear indicator thresholds", () => {
      for (const input of details.querySelectorAll("[data-indicator]")) {
        input.value = "";
        input.disabled = Number(input.dataset.availableCount) === 0;
      }
      invalidateScan();
    }),
  );
  $("scan-form").insertBefore(
    details,
    $("scan-form").querySelector(".scan-actions"),
  );
  const host = interfaceNode("section", undefined, "health-section");
  host.id = "selection-funnel";
  $("scan-results").prepend(host);
}
function appendSelectionReview(host, row) {
  const review = readReview(row),
    section = interfaceNode("details"),
    summary = interfaceNode("summary", "Selection indicators & analyst review");
  section.className = "drawer-section";
  section.append(summary);
  for (const [key, label, , format] of SELECTION_INDICATORS) {
    const v = row.selection?.values?.[key];
    section.append(
      line(
        label,
        Number.isFinite(v)
          ? format === "percent"
            ? percent(v)
            : format === "usd"
              ? money(v)
              : v.toFixed(2) + "×"
          : "Unavailable",
      ),
    );
  }
  for (const note of Object.values(row.selection?.notes || {}))
    section.append(interfaceNode("p", note, "val-note"));
  const fields = {};
  for (const [key, title] of [
    ["thesis", "Research thesis / risks"],
    ["source", "Evidence / source references"],
  ]) {
    const label = interfaceNode("label", title),
      input = document.createElement("textarea");
    input.rows = 3;
    input.maxLength = 4000;
    input.value = review[key] || "";
    input.setAttribute("aria-label", title);
    label.append(input);
    section.append(label);
    fields[key] = input;
  }
  const moatLabel = interfaceNode("label", "Competitive advantage assessment"),
    moat = document.createElement("select");
  for (const [v, t] of [
    ["unknown", "Not assessed"],
    ["supported", "Supported by cited evidence"],
    ["unsupported", "Not supported"],
  ])
    moat.append(new Option(t, v));
  moat.value = review.moat || "unknown";
  moat.setAttribute("aria-label", "Competitive advantage assessment");
  moatLabel.append(moat);
  section.append(moatLabel);
  const checkLabel = interfaceNode("label", "Research completed"),
    check = document.createElement("input");
  check.type = "checkbox";
  check.checked = !!review.researched;
  check.setAttribute("aria-label", "Research completed");
  checkLabel.prepend(check);
  section.append(checkLabel);
  const stageLabel = interfaceNode("label", "Research designation"),
    stage = document.createElement("select");
  stage.append(
    new Option("Research only", "research"),
    new Option("Investment candidate", "candidate"),
  );
  stage.value = review.stage || "research";
  stage.setAttribute("aria-label", "Research designation");
  stageLabel.append(stage);
  section.append(stageLabel);
  const status = interfaceNode("p", undefined, "val-note");
  status.setAttribute("role", "status");
  section.append(
    action("Save analyst review", () => {
      try {
        const data = {
          thesis: fields.thesis.value.trim(),
          source: fields.source.value.trim(),
          moat: moat.value,
          researched: check.checked,
          stage: stage.value,
          updated_at: new Date().toISOString(),
        };
        if (data.researched && (!data.thesis || !data.source))
          throw Error(
            "Completed research needs a thesis and evidence references.",
          );
        if (
          data.stage === "candidate" &&
          (!data.researched || data.moat !== "supported")
        )
          throw Error(
            "Investment candidacy requires completed research and a supported competitive-advantage assessment.",
          );
        localStorage.setItem(
          "yelsky.review." + securityKey(row),
          JSON.stringify(data),
        );
        status.textContent =
          "Saved analyst designation in this browser. Not an investment recommendation.";
        renderFunnel();
      } catch (error) {
        status.textContent = error.message;
      }
    }),
    status,
  );
  host.append(section);
}
