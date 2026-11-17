// Explicit analyst scenarios. No missing opening balance is replaced with zero.
function threeStatementModel(b, a) {
  const opening = [
    "revenue",
    "cash",
    "working_assets",
    "ppe",
    "other_assets",
    "payables",
    "debt",
    "other_liabilities",
    "equity",
  ];
  for (const key of opening)
    if (!Number.isFinite(b[key]) || (key !== "equity" && b[key] < 0))
      throw Error("Verify opening " + key.replaceAll("_", " ") + ".");
  if (!(b.revenue > 0)) throw Error("Positive opening revenue is required.");
  const gap =
    b.cash +
    b.working_assets +
    b.ppe +
    b.other_assets -
    b.payables -
    b.debt -
    b.other_liabilities -
    b.equity;
  if (Math.abs(gap) > Math.max(1, Math.abs(b.equity) * 1e-8))
    throw Error(
      "Opening balance sheet does not balance: " + gap.toFixed(2) + " USD.",
    );
  const bounds = {
    years: [1, 10],
    growth: [-0.5, 1],
    gross_margin: [0, 1],
    opex_ratio: [0, 1],
    da_ratio: [0, 0.5],
    capex_ratio: [0, 1],
    working_assets_ratio: [0, 2],
    payables_ratio: [0, 2],
    interest_rate: [0, 0.5],
    tax_rate: [0, 0.6],
    payout: [0, 1],
    annual_repayment: [0, 1e15],
  };
  for (const [key, [lo, hi]] of Object.entries(bounds))
    if (!Number.isFinite(a[key]) || a[key] < lo || a[key] > hi)
      throw Error("Invalid " + key.replaceAll("_", " ") + ".");
  if (!Number.isInteger(a.years)) throw Error("Use whole forecast years.");
  let prev = { ...b };
  const periods = [];
  for (let year = 1; year <= a.years; year++) {
    const revenue = prev.revenue * (1 + a.growth),
      cogs = revenue * (1 - a.gross_margin),
      gross_profit = revenue - cogs,
      opex = revenue * a.opex_ratio;
    const da = Math.min(prev.ppe, revenue * a.da_ratio),
      ebit = gross_profit - opex - da,
      interest = prev.debt * a.interest_rate,
      pretax = ebit - interest,
      tax = Math.max(0, pretax) * a.tax_rate,
      net_income = pretax - tax;
    const working_assets = revenue * a.working_assets_ratio,
      payables = revenue * a.payables_ratio,
      dnwc = working_assets - prev.working_assets - (payables - prev.payables),
      cfo = net_income + da - dnwc,
      capex = revenue * a.capex_ratio,
      dividends = Math.max(0, net_income) * a.payout;
    const available = prev.cash + cfo - capex - dividends,
      repayment = Math.min(
        prev.debt,
        a.annual_repayment,
        Math.max(0, available),
      ),
      draw = Math.max(0, -available),
      debt = prev.debt - repayment + draw,
      cash = available - repayment + draw,
      ppe = prev.ppe + capex - da,
      equity = prev.equity + net_income - dividends;
    const other_assets = prev.other_assets,
      other_liabilities = prev.other_liabilities,
      assets = cash + working_assets + ppe + other_assets,
      liabilities = payables + debt + other_liabilities;
    const period = {
      year,
      revenue,
      cogs,
      gross_profit,
      opex,
      da,
      ebit,
      interest,
      pretax,
      tax,
      net_income,
      working_assets,
      payables,
      dnwc,
      cfo,
      capex,
      dividends,
      repayment,
      draw,
      debt,
      cash,
      ppe,
      equity,
      other_assets,
      other_liabilities,
      assets,
      liabilities,
      cfi: -capex,
      cff: draw - repayment - dividends,
      check: assets - liabilities - equity,
    };
    if (Object.values(period).some((v) => !Number.isFinite(v)))
      throw Error("Forecast exceeds numeric limits.");
    periods.push(period);
    prev = period;
  }
  return periods;
}
function comparableCompanies(subject, rows) {
  const seen = new Set([subject.cik]);
  const peers = rows.filter((row) => {
    if (
      row.cik === subject.cik ||
      seen.has(row.cik) ||
      row.category !== "operating" ||
      !subject.sic ||
      row.sic?.slice(0, 2) !== subject.sic.slice(0, 2)
    )
      return false;
    seen.add(row.cik);
    return true;
  });
  const median = (key) => {
    const values = peers
      .map((r) => r.selection?.values?.[key])
      .filter((v) => Number.isFinite(v) && v > 0)
      .sort((a, b) => a - b);
    return {
      count: values.length,
      value: values.length
        ? (values[Math.floor((values.length - 1) / 2)] +
            values[Math.ceil((values.length - 1) / 2)]) /
          2
        : null,
    };
  };
  return {
    peers,
    medians: Object.fromEntries(
      ["pe", "ev_ebitda", "ev_sales"].map((key) => [key, median(key)]),
    ),
  };
}
function dcfScenarioSet(
  revenue,
  a,
  mode = "proxy",
  deltas = { growth: 0.02, margin: 0.02, wacc: 0.01 },
) {
  if (
    Object.values(deltas).some((v) => !Number.isFinite(v) || v < 0 || v > 0.2)
  )
    throw Error("Use scenario shifts between 0 and 20 percentage points.");
  return [
    ["Bear", -1],
    ["Base", 0],
    ["Bull", 1],
  ].map(([name, sign]) => {
    const assumptions = {
      ...a,
      revenue_growth: a.revenue_growth + sign * deltas.growth,
      operating_margin: a.operating_margin + sign * deltas.margin,
      discount_rate: a.discount_rate - sign * deltas.wacc,
    };
    try {
      return {
        name,
        assumptions,
        result: modelProjection(revenue, assumptions, mode),
      };
    } catch (error) {
      return { name, assumptions, result: null, error: error.message };
    }
  });
}
function renderThreeStatement(host, row, onSections, draft = {}) {
  host.append(
    valElement("h3", "Linked three-statement forecast"),
    valElement(
      "p",
      "Simplified annual operating-company model. Verify all opening balances in USD millions. Working assets combine noncash operating current assets; other assets/liabilities stay constant. D&A is capped at beginning PP&E. Interest uses beginning debt; no tax benefit on losses. Cash deficits draw a modeled revolver; repayments are limited by cash. Financing availability is an assumption, not a commitment.",
      "val-note",
    ),
  );
  if (row.category !== "operating") {
    host.append(
      valElement(
        "p",
        "Specialized businesses require separate accounting schedules. This operating-company forecast is unavailable.",
        "val-alert",
      ),
    );
    onSections([]);
    return;
  }
  const m = row.metrics || {},
    n = (v) => (Number.isFinite(v) ? v : null),
    diff = (a, b) => (Number.isFinite(a) && Number.isFinite(b) ? a - b : null);
  const debt =
    Number.isFinite(m.debt_current) && Number.isFinite(m.debt_noncurrent)
      ? m.debt_current + m.debt_noncurrent
      : null;
  const initial = {
    revenue: n(m.revenue),
    cash: n(m.cash),
    working_assets: diff(m.current_assets, m.cash),
    ppe: n(m.property_plant_equipment),
    other_assets:
      Number.isFinite(m.assets) &&
      Number.isFinite(m.current_assets) &&
      Number.isFinite(m.property_plant_equipment)
        ? m.assets - m.current_assets - m.property_plant_equipment
        : null,
    payables: diff(m.current_liabilities, m.debt_current),
    debt,
    other_liabilities:
      Number.isFinite(m.liabilities) &&
      debt !== null &&
      Number.isFinite(m.current_liabilities) &&
      Number.isFinite(m.debt_current)
        ? m.liabilities - debt - (m.current_liabilities - m.debt_current)
        : null,
    equity: n(m.equity),
  };
  const defaults = {
    years: 5,
    growth: 0.05,
    gross_margin: 0.4,
    opex_ratio: 0.2,
    da_ratio: 0.03,
    capex_ratio: 0.04,
    working_assets_ratio: 0.2,
    payables_ratio: 0.1,
    interest_rate: 0.06,
    tax_rate: 0.25,
    payout: 0,
    annual_repayment: 0,
  };
  const form = valElement("form"),
    grid = valElement("div", undefined, "scan-grid"),
    output = valElement("div");
  form.append(grid);
  host.append(form, output);
  const inputs = {};
  for (const [kind, values] of [
    ["opening", initial],
    ["assumption", defaults],
  ])
    for (const [key, value] of Object.entries(values)) {
      const dollars = kind === "opening" || key === "annual_repayment",
        scale = dollars ? 1e6 : key === "years" ? 1 : 0.01,
        label = valElement(
          "label",
          (kind === "opening" ? "Opening " : "") +
            key.replaceAll("_", " ") +
            (dollars ? " ($m)" : key === "years" ? "" : " (%)"),
        ),
        input = document.createElement("input");
      input.type = "number";
      input.step = key === "years" ? "1" : "any";
      input.required = true;
      input.value =
        draft[kind + ":" + key] ??
        (value === null ? "" : String(value / scale));
      input.setAttribute("aria-label", label.textContent);
      label.append(input);
      grid.append(label);
      inputs[kind + ":" + key] = { input, scale };
    }
  const run = action("Calculate linked statements", calculate);
  form.append(run);
  form.onsubmit = (event) => {
    event.preventDefault();
    calculate();
  };
  form.oninput = () => {
    for (const [name, { input }] of Object.entries(inputs))
      draft[name] = input.value;
    draft.calculated = false;
    output.replaceChildren(
      valElement(
        "p",
        "Inputs changed. Recalculate before exporting.",
        "val-note",
      ),
    );
    onSections([]);
  };
  function calculate() {
    for (const [name, { input }] of Object.entries(inputs))
      draft[name] = input.value;
    draft.calculated = false;
    output.replaceChildren();
    onSections([]);
    try {
      const b = {},
        a = {};
      for (const [name, { input, scale }] of Object.entries(inputs)) {
        if (!input.value.trim())
          throw Error("Complete " + input.getAttribute("aria-label") + ".");
        const [kind, key] = name.split(":");
        (kind === "opening" ? b : a)[key] = Number(input.value) * scale;
      }
      const periods = threeStatementModel(b, a),
        headers = ["USD millions", ...periods.map((p) => "Year " + p.year)];
      const section = (title, keys) => ({
        title,
        headers,
        rows: keys.map((key) => ({
          total: [
            "net_income",
            "assets",
            "liabilities",
            "equity",
            "check",
            "cash",
            "cfo",
          ].includes(key),
          cells: [
            key.replaceAll("_", " "),
            ...periods.map((p) => valueCell(p[key])),
          ],
        })),
      });
      const sections = [
        section("Forecast income statement", [
          "revenue",
          "cogs",
          "gross_profit",
          "opex",
          "da",
          "ebit",
          "interest",
          "pretax",
          "tax",
          "net_income",
        ]),
        section("Forecast balance sheet", [
          "cash",
          "working_assets",
          "ppe",
          "other_assets",
          "assets",
          "payables",
          "debt",
          "other_liabilities",
          "liabilities",
          "equity",
          "check",
        ]),
        section("Forecast cash flow", [
          "net_income",
          "da",
          "dnwc",
          "cfo",
          "capex",
          "cfi",
          "dividends",
          "draw",
          "repayment",
          "cff",
          "cash",
        ]),
        {
          title: "Linked model inputs",
          headers: ["Input", "Value"],
          rows: [
            ...Object.entries(b).map(([k, v]) => [
              k + " (opening)",
              valueCell(v),
            ]),
            ...Object.entries(a).map(([k, v]) => [
              k,
              valueCell(
                v,
                k === "years"
                  ? "multiple"
                  : k === "annual_repayment"
                    ? "usd"
                    : "percent",
              ),
            ]),
          ],
        },
      ];
      sections.push({
        title: "Linked model provenance",
        headers: ["Field", "Value"],
        rows: [
          ["Company", row.ticker],
          ["Annual source period", row.period_end || "Unavailable"],
          ["Decision cutoff", report.as_of],
          ["Source", "https://www.sec.gov/edgar/browse/?CIK=" + row.cik],
          [
            "Input basis",
            "Opening values require analyst verification; assumptions are illustrative analyst scenarios.",
          ],
          [
            "Method",
            "Interest on beginning debt; no tax benefits on losses; revolver fills negative cash; other assets/liabilities held constant.",
          ],
          [
            "Export",
            "Numeric snapshot. Recalculate in dashboard after changing assumptions.",
          ],
        ],
      });
      for (const s of sections.slice(0, 3))
        output.append(renderFinancialTable(s));
      output.append(
        valElement(
          "p",
          "Maximum balance-sheet check: " +
            Math.max(...periods.map((p) => Math.abs(p.check))).toFixed(4) +
            " USD. Cash-flow and debt schedules are linked.",
          "val-note",
        ),
      );
      if (periods.some((p) => p.draw > 0))
        output.append(
          valElement(
            "p",
            "The forecast requires additional borrowing. Verify available credit and covenants.",
            "val-alert",
          ),
        );
      if (periods.some((p) => p.equity < 0))
        output.append(
          valElement(
            "p",
            "Negative equity occurs in this scenario. Review solvency and financing assumptions.",
            "val-alert",
          ),
        );
      draft.calculated = true;
      onSections(sections);
    } catch (error) {
      output.append(valElement("p", error.message, "val-alert"));
    }
  }
  if (draft.calculated) calculate();
  else onSections([]);
}
