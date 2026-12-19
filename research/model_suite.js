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
  if (row.category === "operating") renderDealModels(host, row);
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

// Deal inputs use USD millions, decimal rates and year-end cash flows.
function dealNumber(n, label, min = 0, max = 1e12) {
  if (!Number.isFinite(n) || n < min || n > max)
    throw Error("Check " + label + " (" + min + " to " + max + ").");
  return n;
}

function sponsorReturns(invested, payouts) {
  dealNumber(invested, "equity investment", 0.000001, 1e15);
  if (!Array.isArray(payouts) || !payouts.length || payouts.length > 30)
    throw Error("Enter 1 to 30 annual distributions, including exit proceeds.");
  const total = payouts.reduce(
    (sum, p) => sum + dealNumber(p, "distribution", 0, 1e15), 0,
  );
  const moic = total / invested;
  // A total loss has no finite rate satisfying the NPV equation.
  if (!total) return { moic, irr: null };
  // One outflow followed by nonnegative inflows gives a unique IRR.
  let lo = -1, hi = Math.max(1, moic);
  for (let i = 0; i < 160; i++) {
    const r = (lo + hi) / 2;
    const pv = payouts.reduceRight((v, p) => (v + p) / (1 + r), 0);
    if (pv > invested) lo = r;
    else hi = r;
  }
  const irr = (lo + hi) / 2;
  return { moic, irr: irr > -1 ? irr : null };
}

function buyoutCase({ entry, fees, senior, junior, seniorRate, juniorRate,
                        cashFlows, exitEbitda, exitMultiple }) {
  dealNumber(entry, "purchase EV", 0.000001);
  dealNumber(fees, "fees");
  dealNumber(senior, "senior debt");
  dealNumber(junior, "junior debt");
  dealNumber(seniorRate, "senior rate", 0, 1);
  dealNumber(juniorRate, "junior rate", 0, 1);
  dealNumber(exitEbitda, "exit EBITDA");
  dealNumber(exitMultiple, "exit multiple", 0, 100);
  if (!Array.isArray(cashFlows) || !cashFlows.length || cashFlows.length > 30)
    throw Error("Supply 1 to 30 years of cash flows.");
  const invested = entry + fees - senior - junior;
  dealNumber(invested, "sponsor equity", 0.000001, 1e15);
  const periods = cashFlows.map((cash, i) => {
    dealNumber(cash, "year " + (i + 1) + " free cash flow");
    const interest = senior * seniorRate + junior * juniorRate;
    if (cash + 1e-10 < interest)
      throw Error("Year " + (i + 1) + " cannot cover interest. Revise financing.");
    const available = Math.max(0, cash - interest);
    const first = Math.min(available, senior);
    const second = Math.min(available - first, junior);
    senior -= first;
    junior -= second;
    const distribution = available - first - second;
    return { year: i + 1, cash, interest, first, second, senior, junior, distribution };
  });
  const scenarios = [0.9, 1, 1.1].map((factor) => {
    const multiple = exitMultiple * factor;
    const ev = exitEbitda * multiple;
    const exit = Math.max(0, ev - senior - junior);
    const payouts = periods.map((p) => p.distribution);
    payouts[payouts.length - 1] += exit;
    return { multiple, ev, exit, shortfall: Math.max(0, senior + junior - ev),
             ...sponsorReturns(invested, payouts) };
  });
  return { invested, periods, scenarios };
}

function partsValuation(segments, cash, debt, overhead) {
  if (!Array.isArray(segments) || segments.length < 2 || segments.length > 30)
    throw Error("Enter 2 to 30 segments.");
  const names = new Set();
  const values = segments.map(({ name, ebitda, multiple, stake }) => {
    if (typeof name !== "string" || !name.trim() || names.has(name.trim().toLowerCase()))
      throw Error("Enter a distinct name for each segment.");
    names.add(name.trim().toLowerCase());
    return dealNumber(ebitda, "segment EBITDA") *
      dealNumber(multiple, "segment multiple", 0, 100) *
      dealNumber(stake, "ownership", 0, 1);
  });
  const enterprise = values.reduce((a, b) => a + b, 0) - dealNumber(overhead, "PV of overhead");
  return { values, enterprise, equity: enterprise + dealNumber(cash, "cash") - dealNumber(debt, "debt") };
}

function componentWacc({ equity, debt, riskFree, premium, beta, borrowing, tax }) {
  dealNumber(equity, "market equity", 0.000001);
  dealNumber(debt, "market debt");
  const equityRate = dealNumber(riskFree, "risk-free rate", -1, 1) +
    dealNumber(beta, "levered beta", -10, 10) * dealNumber(premium, "market premium", 0, 1);
  const debtRate = dealNumber(borrowing, "borrowing rate", 0, 1) * (1 - dealNumber(tax, "tax", 0, 1));
  const equityWeight = equity / (equity + debt);
  return { equityRate, debtRate, equityWeight, wacc: equityWeight * equityRate + (1 - equityWeight) * debtRate };
}

function renderDealModels(host, row) {
  const box = valElement("details");
  box.id = "deal-models";
  host.append(box);
  const selector = valElement("select"), body = valElement("div");
  selector.setAttribute("aria-label", "Deal analysis");
  const options = ["Leveraged buyout", "Sum of parts", "Cost of capital", "IRR and MOIC"];
  for (const name of options) selector.append(valElement("option", name));
  box.append(valElement("summary", "Deal models · LBO / sum of parts / WACC / IRR / MOIC"),
    selector, valElement("p", row.ticker + " · " + report.as_of +
    " · Analyst scenario only · USD millions · Local to this view, excluded from linked exports.", "val-note"), body);
  const money = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  const pct = (n) => n === null ? "No finite IRR" : (100 * n).toFixed(3) + "%";
  const mult = (n) => n.toFixed(4) + "×";
  const table = (title, headers, rows) => renderFinancialTable({ title, headers, rows });
  function render() {
    const grid = valElement("div", undefined, "scan-grid"), output = valElement("div");
    output.setAttribute("aria-live", "polite");
    const field = (title, text = false) => {
      const label = valElement("label", title), input = valElement("input");
      input.type = text ? "text" : "number";
      if (!text) input.step = "any";
      input.setAttribute("aria-label", title);
      label.append(input);
      grid.append(label);
      return () => {
        if (!input.value.trim()) throw Error("Complete " + title + ".");
        return text ? input.value.trim() : Number(input.value);
      };
    };
    const series = (name) => {
      const read = field(name, true);
      return () => read().split(",").map((s) => {
        if (!/^\d+(\.\d+)?$/.test(s.trim())) throw Error("Use comma-separated amounts with no grouping marks.");
        return Number(s);
      });
    };
    const basis = field("Source and date or scenario label", true);
    let calculate, note;
    if (selector.selectedIndex === 0) {
      note = "Debt-free, cash-free acquisition. Cash flow after taxes before debt service. Pay opening interest, sweep senior then junior principal and distribute surplus. Exit after final sweep.";
      const entry = field("Purchase EV"), fees = field("Fees"),
        senior = field("Senior debt"), seniorRate = field("Senior rate (%)"),
        junior = field("Junior debt"), juniorRate = field("Junior rate (%)"),
        cashFlows = series("Annual cash flows, comma separated"),
        exitEbitda = field("Exit EBITDA"), exitMultiple = field("Exit EV / EBITDA (×)");
      calculate = () => {
        const r = buyoutCase({ entry: entry(), fees: fees(), senior: senior(), seniorRate: seniorRate()/100,
          junior: junior(), juniorRate: juniorRate()/100, cashFlows: cashFlows(),
          exitEbitda: exitEbitda(), exitMultiple: exitMultiple() });
        return [table("Sponsor equity " + money(r.invested) + " · exit multiple ±10%",
          ["Case", "Multiple", "Exit EV", "Equity proceeds", "Unpaid debt", "MOIC", "Annual IRR"],
          r.scenarios.map((s,i) => [["Low","Base","High"][i], mult(s.multiple), money(s.ev),
            money(s.exit), money(s.shortfall), mult(s.moic), pct(s.irr)])),
          table("Annual waterfall · USD millions",
          ["Year", "Cash flow", "Interest", "Senior paid", "Junior paid", "Senior left", "Junior left", "Distribution"],
          r.periods.map(p => [String(p.year), ...[p.cash,p.interest,p.first,p.second,p.senior,p.junior,p.distribution].map(money)]))];
      };
    } else if (selector.selectedIndex === 1) {
      note = "Use full segment EBITDA, positive multiples and attributable ownership. Enter cash and debt on the same ownership basis. Deduct shared costs once.";
      const cash = field("Attributable cash"), debt = field("Attributable debt"), overhead = field("PV of shared costs");
      const segments = [];
      function add() {
        const id = "Segment " + (segments.length + 1) + " ";
        const name = field(id + "name", true), ebitda = field(id + "EBITDA"),
          multiple = field(id + "EV / EBITDA (×)"), stake = field(id + "owned (%)");
        segments.push(() => ({ name: name(), ebitda: ebitda(), multiple: multiple(), stake: stake()/100 }));
      }
      add(); add();
      const more = action("Add segment", () => {
        output.replaceChildren();
        add();
        more.disabled = segments.length >= 30;
      });
      calculate = () => {
        const parts = segments.map(read => read());
        const r = partsValuation(parts, cash(), debt(), overhead());
        return [table("Sum of parts", ["Segment / bridge", "USD millions"],
          [...parts.map((s,i) => ["Segment · " + s.name, money(r.values[i])]),
           ["Less shared costs", money(-overhead())], ["Enterprise value", money(r.enterprise)],
           ["Net cash", money(cash()-debt())], ["Equity bridge", money(r.equity)]])];
      };
      grid.append(more);
    } else if (selector.selectedIndex === 2) {
      note = "CAPM with market-value weights and tax-adjusted debt. Match dates, currency and horizon. Transfer to the DCF only after review.";
      const equity = field("Market equity"), debt = field("Market debt"), riskFree = field("Risk-free rate (%)"),
        premium = field("Equity risk premium (%)"), beta = field("Levered beta"),
        borrowing = field("Borrowing rate (%)"), tax = field("Marginal tax (%)");
      calculate = () => {
        const r = componentWacc({ equity: equity(), debt: debt(), riskFree: riskFree()/100,
          premium: premium()/100, beta: beta(), borrowing: borrowing()/100, tax: tax()/100 });
        return [table("Weighted average cost of capital", ["Component", "Rate / weight"],
          [["Equity weight", pct(r.equityWeight)], ["Debt weight", pct(1-r.equityWeight)],
           ["Cost of equity", pct(r.equityRate)], ["After-tax cost of debt", pct(r.debtRate)], ["WACC", pct(r.wacc)]])];
      };
    } else {
      note = "One initial investment and 1–30 nonnegative year-end distributions. Include zeros and final proceeds. All amounts in USD millions.";
      const invested = field("Initial equity"), payouts = series("Annual distributions, comma separated");
      calculate = () => {
        const r = sponsorReturns(invested(), payouts());
        return [table("Sponsor returns", ["MOIC", "Annual IRR"], [[mult(r.moic), pct(r.irr)]])];
      };
    }
    grid.oninput = () => output.replaceChildren();
    body.replaceChildren(valElement("p", note, "val-note"), grid, action("Run deal analysis", () => {
      output.replaceChildren();
      try {
        const label = basis();
        output.append(valElement("p", "Analyst inputs · " + label, "val-note"), ...calculate());
      } catch (e) {
        output.replaceChildren(valElement("p", e.message, "val-alert"));
      }
    }), output);
  }
  selector.onchange = render;
  render();
}
