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
  if (report.sec_issuers) host.append(actionReviewPanel(row));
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
  host.append(dealDirectoryPanel());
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

// Market-wide, normalized transactions. No issuer selection or inferred participant.
function dealDirectory(records,cutoff,kind,query="") {
  const text=x=>typeof x==="string" && x.trim()===x && x.length>0 && x.length<=180;
  const day=x=>text(x) && /^\d{4}-\d\d-\d\d$/.test(x) && Number.isFinite(Date.parse(x)) &&
    new Date(x).toISOString().slice(0,10)===x;
  const value=x=>x===null || Number.isFinite(x) && x>=0 && x<=1e15;
  const types=["Acquisition","IPO","Secondary","Buyback"];
  function check(v,msg) {if(!v) throw Error(msg);}
  check(day(cutoff) && types.includes(kind) && Array.isArray(records) && records.length>0 && records.length<=2000,
    "Supply a date, transaction type and 1–2,000 records.");
  const groups=new Map(), names=new Map();
  for(const r of records) {
    check(day(r?.known),"Supply a valid knowledge date.");
    if(r.known>cutoff) continue;
    check([r.id,r.version,r.issuer,r.name,r.source,r.currency].every(text) && types.includes(r.type) &&
      ["Announced","Authorized","Priced","Completed","Withdrawn"].includes(r.status) &&
      day(r.event) && day(r.filed) && r.event<=r.filed && r.filed<=r.known &&
      /^[A-Z]{3}$/.test(r.currency),"Check issuer, event, filing, currency, status and source.");
    if(!groups.has(r.id)) groups.set(r.id,[]);
    groups.get(r.id).push(r);
  }
  const list=[], league=new Map(), multiples=[];
  for(const versions of groups.values()) {
    versions.sort((a,b)=>a.known.localeCompare(b.known));
    const seen=new Set();
    let previous;
    for(const r of versions) {
      check(!seen.has(r.version) && (previous?r.known>previous.known && r.filed>=previous.filed &&
        r.replaces===previous.version && r.type===previous.type && r.issuer===previous.issuer &&
        r.currency===previous.currency:r.replaces===null),"Resolve a duplicate or broken transaction history.");
      previous=r;seen.add(r.version);
    }
    const r=previous;
    if(r.type!==kind) continue;
    check(Array.isArray(r.parties) && r.parties.length<=30,"Supply up to 30 participants per transaction.");
    const roles=new Map();
    for(const p of r.parties) {
      check(text(p?.id) && text(p.name) && text(p.role) && text(p.source) &&
        (!names.has(p.id) || names.get(p.id)===p.name),"Resolve participant identity and citation.");
      names.set(p.id,p.name);
      if(!roles.has(p.role)) roles.set(p.role,new Set());
      check(!roles.get(p.role).has(p.id),"Duplicate participant role.");
      roles.get(p.role).add(p.id);
    }
    const q=query.trim().toLowerCase();
    if(![r.id,r.issuer,r.name,r.status,...r.parties.flatMap(p=>[p.name,p.id,p.role])].some(s=>s.toLowerCase().includes(q))) continue;
    let values, amount;
    if(kind==="Acquisition") {
      check(text(r.target) && value(r.ev) && (r.ebitda===null || (Number.isFinite(r.ebitda) && Math.abs(r.ebitda)<=1e15)) &&
        text(r.basis) && day(r.financialDate) && r.financialDate<=r.event,"Verify target, financial period, EV and EBITDA.");
      const mult=r.ev!==null && r.ebitda>0?r.ev/r.ebitda:null;
      if(mult!==null && r.status==="Completed") multiples.push({value:mult,basis:r.basis,currency:r.currency});
      amount=r.ev;values=[r.target,r.financialDate,r.basis,r.ev,r.ebitda,mult];
    } else if(kind==="Buyback") {
      check(value(r.authorized) && value(r.spent) && (r.shares===null || Number.isSafeInteger(r.shares) && r.shares>=0),
        "Check authorization, reported spend and repurchased shares.");
      amount=r.spent;
      values=[r.authorized,r.spent,r.shares,r.spent!==null && r.shares>0?r.spent/r.shares:null];
    } else {
      check([r.primary,r.selling].every(v=>v===null || Number.isSafeInteger(v) && v>=0) && value(r.price),
        "Check issuer shares, selling-holder shares and offer price.");
      const proceeds=n=>n!==null && r.price!==null?n*r.price:null;
      amount=r.primary!==null && r.selling!==null?proceeds(r.primary+r.selling):null;
      values=[r.price,r.primary,r.selling,proceeds(r.primary),proceeds(r.selling)];
    }
    check([...values,amount].every(v=>typeof v!=="number" || Number.isFinite(v)),"Calculation out of range.");
    list.push({r,values,versions});
    if(r.status!=="Completed") continue;
    for(const p of r.parties) {
      const key=JSON.stringify([p.role,r.currency,p.id]);
      if(!league.has(key)) league.set(key,{role:p.role,currency:r.currency,id:p.id,name:p.name,count:0,value:0,missing:0});
      const g=league.get(key);
      g.count++;
      if(amount===null) g.missing++;
      else g.value+=amount/roles.get(p.role).size;
    }
  }
  list.sort((a,b)=>b.r.event.localeCompare(a.r.event) || a.r.id.localeCompare(b.r.id));
  const scores=[...league.values()];
  for(const g of scores) if(g.missing) g.value=null;
  scores.sort((a,b)=>a.role.localeCompare(b.role) || a.currency.localeCompare(b.currency) ||
    (b.value??-1)-(a.value??-1) || a.id.localeCompare(b.id));
  let previous,position=0;
  for(const g of scores) {
    if(!previous || g.role!==previous.role || g.currency!==previous.currency) position=0;
    position++;
    g.rank=g.value===null?null:position>1 && g.value===previous.value?previous.rank:position;
    previous=g;
  }
  let median=null;
  if(multiples.length && new Set(multiples.map(m=>JSON.stringify([m.currency,m.basis]))).size===1) {
    const x=multiples.map(m=>m.value).sort((a,b)=>a-b);
    median=(x[Math.floor((x.length-1)/2)]+x[Math.floor(x.length/2)])/2;
  }
  return {list,scores,median};
}

function dealDirectoryPanel() {
  const panel=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  panel.id="deal-directory";
  Object.assign(controls.style,{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"6px"});
  const file=tn("input"), through=tn("input"), type=tn("select"), query=tn("input"), output=tn("div"), status=tn("p","","val-note");
  file.type="file";file.accept=".json";through.type="date";through.value=through.max=report.as_of;query.type="search";
  status.setAttribute("role","status");
  for(const name of ["Acquisition","IPO","Secondary","Buyback"]) type.add(new Option(name));
  for(const [name,el] of [["Transaction JSON",file],["Known through",through],["Transaction type",type],["Issuer or party",query]]) {
    const label=tn("label",name+" ");
    el.setAttribute("aria-label",name);label.append(el);controls.append(label);
  }
  let token=0, records=null;
  function draw() {
    status.textContent="";output.replaceChildren();
    if(!records) return;
    try {
      if(!through.validity.valid) throw Error("Choose a date through "+report.as_of+".");
      const {list,scores,median}=dealDirectory(records,through.value,type.value,query.value);
      const fmt=n=>typeof n==="number"?n.toLocaleString("en-US",{maximumFractionDigits:5}):n;
      status.textContent=list.length+" matching deals through "+through.value+
        (type.value==="Acquisition"?" · completed EV / EBITDA median "+(median===null?"unavailable":fmt(median)+"×"):"");
      function table(title,cols,rows) {
        if(!rows.length) return;
        const box=tn("div");
        function page(i) {
          box.replaceChildren(tn("h4",title+" · "+rows.length),terminalTable(cols,rows.slice(i,i+12).map(r=>r.map(fmt))));
          if(i) box.append(tb("Previous",()=>page(i-12)));
          if(i+12<rows.length) box.append(tb("Next",()=>page(i+12)));
        }
        page(0);output.append(box);
      }
      const fields=type.value==="Acquisition"?["Target","Financials","Basis","EV","EBITDA","Multiple"]:
        type.value==="Buyback"?["Authorized","Spent","Shares","Average"]:["Price","New shares","Resold","Issuer gross","Seller gross"];
      table("Latest terms",["Deal","Issuer","Event","Status","Currency",...fields,"Filed","Known"],
        list.map(({r,values})=>[r.id,r.name+" · "+r.issuer,r.event,r.status,r.currency,...values,r.filed,r.known]));
      table("Participants",["Deal","Role","Party ID","Name","Source"],list.flatMap(({r})=>r.parties.map(p=>[r.id,p.role,p.id,p.name,p.source])));
      table("Completed sample · equal credit within role and currency",["Role","Currency","Rank","Party ID","Name","Deals","Missing","Credit"],
        scores.map(s=>[s.role,s.currency,s.rank,s.id,s.name,s.count,s.missing,s.value]));
      table("Version history and sources",["Deal","Version","Replaces","Status","Event","Filed","Known","Source"],
        list.flatMap(d=>d.versions.map(r=>[r.id,r.version,r.replaces,r.status,r.event,r.filed,r.known,r.source])));
    } catch(e) {output.replaceChildren();status.textContent=e.message;}
  }
  function clear(){token++;records=null;file.value=query.value="";draw();}
  file.onchange=async()=>{
    const item=file.files[0]; clear();const id=token;
    if(!item) return;
    try {
      if(item.size>5000000) throw Error();
      const data=JSON.parse(await item.text());
      if(id!==token) return;
      if(!Array.isArray(data)) throw Error();
      records=data;draw();
    } catch {if(id===token) status.textContent="Use a transaction array up to 5 MB.";}
  };
  query.oninput=through.oninput=type.onchange=draw;
  controls.append(tb("Clear transactions",clear));
  const help=tn("details");
  help.append(tn("summary","Transaction fields"),
    tn("p","One array of full versions. Include id, version, replaces, type, issuer, name, source, currency, status, event, filed, known and parties with id, name, role and source. Dates YYYY-MM-DD.","val-note"),
    tn("p","Acquisition needs target, financialDate, basis, ev and ebitda. IPO and Secondary need primary, selling and price. Buyback needs authorized, spent and shares. Missing amounts use null.","val-note"));
  panel.append(tn("summary","Transactions · precedents, offerings, buybacks and participants"),
    tn("p","Local market sample independent of the model issuer. Search changes the credit universe. Use comparable terms and unscaled currency amounts. No industry league coverage implied.","val-note"),
    controls,help,status,output);
  return panel;
}

function checkActionCutoff(asOf,before) {
  const day=s=>typeof s==="string" && s>="1900-01-01" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  if (!day(asOf) || !day(before) || before>asOf) throw Error("Use a valid filing cutoff through "+asOf+".");
  return day;
}

// Review the form metadata retained by recent_event_filings, not the private
// transaction directory. A CIK groups disclosures, never deals or instruments.
function actionReviewCases(rows,asOf,before) {
  const day=checkActionCutoff(asOf,before);
  const start=new Date(Date.parse(asOf)-90*86400000).toISOString().slice(0,10);
  if (before<=start) throw Error("Select a filing cutoff after the retained window starts on "+start+".");
  const forms=new Map([
    ["S-4",["Registration","Check the securities, consideration and conditions in the registration statement."]],
    ["425",["Communication","Check the speakers, parties and transaction references in the communication."]],
    ["DEFM14A",["Merger proxy","Check the proposals, meeting date and voting requirements in the proxy."]],
    ["13E-3",["Going private","Check the reporting parties, purpose, fairness and terms in the statement."]],
    ["8-K",["Context","Check whether the current report or exhibits actually concern this review."]]
  ]);
  const byIssuer=new Map();
  let rejected=0, conflicts=0;
  for (const row of rows) {
    if (!Array.isArray(row?.event_evidence) || !row.event_evidence.length) continue;
    if (typeof row.cik!=="string" || !/^\d{1,10}$/.test(row.cik) || !Number(row.cik)) {
      rejected+=row.event_evidence.length;
      continue;
    }
    const cik=row.cik.padStart(10,"0");
    if (!byIssuer.has(cik)) byIssuer.set(cik,{cik,name:row.name,symbols:new Set(),records:new Map()});
    const issuer=byIssuer.get(cik);
    if (typeof row.ticker==="string" && row.ticker) issuer.symbols.add(row.ticker);
    for (const r of row.event_evidence) {
      const filed=r?.filing_date, accession=r?.accession, form=r?.form;
      if (!day(filed)) {rejected++;continue;}
      if (filed<start || filed>=before) continue;
      if (typeof accession!=="string" || !/^\d{10}-\d\d-\d{6}$/.test(accession) ||
          !Number(accession.slice(0,10)) || !Number(accession.slice(-6))) {rejected++;continue;}
      const amendment=typeof form==="string" && form.endsWith("/A");
      const base=amendment?form.slice(0,-2):form;
      const doc=typeof r.primary_document==="string" && /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,199}$/.test(r.primary_document)
        ?r.primary_document:null;
      const records=issuer.records;
      if (records.has(accession)) {
        const prior=records.get(accession);
        if (prior && (prior.form!==form || prior.filed!==filed || prior.doc!==doc)) {
          records.set(accession,null);
          conflicts++;
        }
        continue;
      }
      // Index links are derived only from a validated issuer and accession.
      const url="https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+accession.replaceAll("-","")+"/"+accession+"-index.htm";
      records.set(accession,{filed,accession,form,base,amendment,doc,url});
    }
  }
  const issuers=[];
  for (const {cik,name,symbols,records} of byIssuer.values()) {
    const filings=[...records.values()].filter(r=>r && forms.has(r.base) && r.form!=="425/A")
      .sort((a,b)=>b.filed.localeCompare(a.filed)||a.accession.localeCompare(b.accession));
    const candidates=filings.filter(r=>r.base!=="8-K");
    if (!candidates.length) continue;
    for (const r of filings) {
      [r.kind,r.check]=forms.get(r.base);
      if (r.amendment) r.earlier=filings.filter(x=>x.form===r.base && x.filed<r.filed).length;
    }
    const amendments=candidates.filter(r=>r.amendment).length;
    const gaps=candidates.filter(r=>r.earlier===0).length;
    issuers.push({cik,name,symbols:[...symbols].sort(),filings,candidates,amendments,gaps,
      latest:candidates[0].filed});
  }
  issuers.sort((a,b)=>b.latest.localeCompare(a.latest)||a.cik.localeCompare(b.cik));
  return {issuers,start,before,rejected,conflicts};
}

// Manually checked SEC source paths. Each update belongs to one instrument
// and one action. Never infer a correction from a shared CIK or form suffix.
function actionReceiptBook() {
  function filing(cik,filed,form,accession,primary,exhibit) {
    const base="https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+accession.replaceAll("-","")+"/";
    return {cik,filed,form,accession,index_url:base+accession+"-index.htm",primary_url:base+primary,
      exhibit_url:exhibit?base+exhibit:""};
  }
  const nvMay=filing("0001045810","2024-05-22","8-K","0001045810-24-000113","nvda-20240522.htm","q1fy25pr.htm");
  const nvJun=filing("0001045810","2024-06-07","8-K","0001045810-24-000144","nvda-20240607.htm");
  const nvAug=filing("0001045810","2024-08-28","10-Q","0001045810-24-000264","nvda-20240728.htm");
  const geJun=filing("0000040545","2021-06-21","8-K","0000040545-21-000040","ge-20210618.htm","ge-pressreleaseannouncingr.htm");
  const geJul=filing("0000040545","2021-07-30","8-K","0001206774-21-001925","ge3936671-8k.htm");
  const tcfOct=filing("0000019612","2020-10-26","8-K","0000019612-20-000191","tcf093020form8kearning.htm","tcf093020form8kexhibit.htm");
  const tcfAmend=filing("0000019612","2020-10-28","8-K/A","0000019612-20-000193","tcf0930ormaearningsrel.htm","tcf0930ormex991release.htm");
  const mainAug=filing("0001396440","2026-08-04","8-K","0001396440-26-000088","main-20260804.htm","main-q22026xdividendprxexx.htm");
  const mainNov=filing("0001396440","2026-11-03","8-K","0001396440-26-000142","main-20261103.htm","main-q32026xdividendprxexx.htm");
  const mainPaid=filing("0001396440","2026-11-05","8-K","0001396440-26-000156","main-20261105.htm","main-q32026xearningsreleas.htm");
  const aqNov=filing("0001174169","2026-11-06","6-K","0001174169-26-000055","a2026q36k-earningsfilingco.htm","a2026q4-ex996xcommonandpre.htm");

  const actions=[];
  function add(action_id,issuer,ticker,instrument,terms,...editions) {
    actions.push({action_id,issuer,ticker,instrument,...terms,editions});
  }
  const nvidia="NVIDIA Corporation", ge="General Electric Company";
  add("NVDA-2024-split",nvidia,"NVDA","Common stock",{
      action:"Forward split",new_shares:10,old_shares:1,announced:"2024-05-22",record_date:"2024-06-06",
      effective_date:"2024-06-07",distribution_date:"2024-06-07",expected_trading_date:"2024-06-10"},
    {...nvMay,evidence:"Announced",effectiveness:"Expected",distribution:"Scheduled",note:"Nine additional shares for each existing share, due after the market close."},
    {...nvJun,evidence:"Effective",effectiveness:"Confirmed",distribution:"Scheduled",note:"The charter amendment took effect at 4:01 p.m. Eastern on June 7."},
    {...nvAug,evidence:"Distribution confirmed",effectiveness:"Confirmed",distribution:"Confirmed",note:"Note 1 confirms delivery of nine additional shares after the June 7 close."});
  add("NVDA-2024-dividend",nvidia,"NVDA","Common stock",{
      action:"Cash dividend",currency:"USD",amount_per_share:"0.10",basis:"Pre-split common share",
      alternate_currency:"USD",alternate_amount:"0.01",alternate_basis:"Post-split common share",
      announced:"2024-05-22",record_date:"2024-06-11",scheduled_payment_date:"2024-06-28"},
    {...nvMay,evidence:"Announced",note:"One quarterly dividend expressed on both share bases."});
  add("GE-2021-split",ge,"GE","Common stock",{
      action:"Reverse split",new_shares:1,old_shares:8,announced:"2021-06-18",approved:"2021-05-04",
      effective_date:"2021-07-30",expected_trading_date:"2021-08-02"},
    {...geJun,evidence:"Approved",effectiveness:"Expected",note:"Shareholders approved the split. Effectiveness was expected after the July 30 close."},
    {...geJul,evidence:"Effective",effectiveness:"Confirmed",note:"The charter amendment took effect when accepted for filing."});

  for(const [symbol,security,amount,basis] of [
    ["TCF","Common stock","0.35","Common share"],
    ["TCFCP","Depositary share · 1/1,000 of a 5.70% Series C preferred share","0.35625","Depositary share"]
  ]) add(symbol+"-2020-dividend","TCF Financial Corporation",symbol,security,{
      action:"Cash dividend",currency:"USD",amount_per_share:amount,basis,
      announced:"2020-10-26",scheduled_payment_date:"2020-12-01"},
    {...tcfOct,evidence:"Declared",record_date:"2020-11-16",note:"Quarterly dividend in the earnings release."},
    {...tcfAmend,evidence:"Record date corrected",record_date:"2020-11-13",correction_announced:"2020-10-27",
      note:"The 8-K/A changes only the record date from November 16 to November 13."});

  // Both release tables state ex-dividend and record dates separately.
  for(const [source,declared,ex_date,record_date,scheduled_payment_date,amount,kind] of [
    [mainAug,"2026-08-03","2026-09-21","2026-09-21","2026-09-28","0.30","Supplemental"],
    [mainAug,"2026-08-03","2026-10-08","2026-10-08","2026-10-15","0.265","Monthly"],
    [mainAug,"2026-08-03","2026-11-06","2026-11-06","2026-11-13","0.265","Monthly"],
    [mainAug,"2026-08-03","2026-12-08","2026-12-08","2026-12-15","0.265","Monthly"],
    [mainNov,"2026-11-02","2026-12-18","2026-12-18","2026-12-28","0.30","Supplemental"],
    [mainNov,"2026-11-02","2027-01-08","2027-01-08","2027-01-15","0.27","Monthly"],
    [mainNov,"2026-11-02","2027-02-05","2027-02-05","2027-02-12","0.27","Monthly"],
    [mainNov,"2026-11-02","2027-03-08","2027-03-08","2027-03-15","0.27","Monthly"]
  ]) {
    const releases=[{...source,evidence:"Declared",note:kind+" cash dividend."}];
    if(scheduled_payment_date==="2026-09-28") releases.push({...mainPaid,evidence:"Payment confirmed in Q3",
      note:"The quarterly results confirm the supplemental payment in Q3. The exact payment date remains the announced schedule."});
    add("MAIN-"+scheduled_payment_date,"Main Street Capital Corporation","MAIN","Common stock",{
      action:"Cash dividend",currency:"USD",amount_per_share:amount,basis:"Common share",announced:source.filed,
      declared,record_date,ex_date,scheduled_payment_date},...releases);
  }

  const algonquin="Algonquin Power & Utilities Corp.";
  add("AQN-2026-Q4",algonquin,"AQN","Common shares",{
      action:"Cash dividend",currency:"USD",amount_per_share:"0.0650",basis:"Common share",
      alternate_currency:"CAD",alternate_amount:"0.0907",alternate_basis:"Registered holder election per common share",
      announced:"2026-11-06",record_date:"2026-12-31",scheduled_payment_date:"2027-01-15"},
    {...aqNov,evidence:"Declared",note:"Registered holders may elect Canadian dollars. Only one amount is payable."});
  for(const [series,amount] of [["A","0.41100"],["D","0.42831"]]) {
    const ticker="AQN.PR."+series;
    add(ticker+"-2026-Q4",algonquin,ticker,"Series "+series+" preferred shares",{
        action:"Cash dividend",currency:"CAD",amount_per_share:amount,basis:"Series "+series+" preferred share",
        announced:"2026-11-06",record_date:"2026-12-15",scheduled_payment_date:"2026-12-31"},
      {...aqNov,evidence:"Declared",note:"Quarterly preferred dividend."});
  }
  return actions;
}

function actionReceiptRows(asOf,before,{query="",kind="",history=false}={}) {
  checkActionCutoff(asOf,before);
  const text=query.trim().toUpperCase(), cik=/^\d{1,10}$/.test(text)?text.padStart(10,"0"):null;
  const rows=[];
  for(const {editions,...terms} of actionReceiptBook()) {
    if(kind && terms.action!==kind) continue;
    const eligible=editions.filter(e=>e.filed<before);
    if(!eligible.length || text && text!==terms.ticker && cik!==eligible[0].cik) continue;
    for(const [i,source] of eligible.entries()) {
      const latest=i===eligible.length-1;
      if(!history && !latest) continue;
      rows.push({filed_before:before,...terms,...source,edition:latest?"Latest by cutoff":"Earlier filing",
        prior_accession:eligible[i-1]?.accession||"",prior_index:eligible[i-1]?.index_url||"",
        original_index:eligible[0].index_url});
    }
  }
  return rows.sort((a,b)=>b.filed.localeCompare(a.filed)||a.ticker.localeCompare(b.ticker)||a.action_id.localeCompare(b.action_id));
}

function actionReceiptCSV(rows) {
  const fields=["filed_before","action_id","cik","ticker","issuer","instrument","action","evidence","edition",
    "currency","amount_per_share","basis","alternate_currency","alternate_amount","alternate_basis",
    "new_shares","old_shares","announced","approved","declared","correction_announced","record_date","ex_date",
    "scheduled_payment_date","effective_date","effectiveness","distribution_date","distribution","expected_trading_date",
    "filed","form","accession","prior_accession","prior_index","index_url","primary_url","exhibit_url","original_index","note"];
  return [fields,...rows.map(row=>fields.map(key=>row[key]??""))];
}

function actionReceiptTable(rows) {
  function stack(head,...lines) {
    const cell=tn("div");
    const title=tn("strong");
    title.append(head);
    cell.append(title);
    for(const line of lines.filter(Boolean)) {
      const div=tn("div");
      div.append(line);
      cell.append(div);
    }
    return cell;
  }
  function link(text,url) {
    if(!url) return null;
    const a=tn("a",text+" ↗");
    a.href=url;
    a.style.whiteSpace="nowrap";
    a.target="_blank";
    a.rel="noopener noreferrer";
    return a;
  }
  function dated(label,value) {
    if(!value) return null;
    const line=tn("span",label+" "), time=tn("time",value);
    time.dateTime=value;
    time.style.whiteSpace="nowrap";
    line.append(time);
    return line;
  }
  return terminalTable(["Security at filing","Terms","Dates","Evidence at cutoff","SEC source"],rows.map(r=>{
    const terms=r.amount_per_share?r.currency+" "+r.amount_per_share+" · "+r.basis:r.new_shares+" new for "+r.old_shares+" old";
    const alternate=r.alternate_amount && r.alternate_currency+" "+r.alternate_amount+" · "+r.alternate_basis;
    return [
      stack(r.ticker,r.instrument,r.issuer,"CIK "+r.cik),
      stack(r.action,terms,alternate),
      stack(dated("Announced",r.announced),dated("Approved",r.approved),dated("Declared",r.declared),
        dated("Correction announced",r.correction_announced),dated("Record",r.record_date),
        dated("Ex-dividend",r.ex_date),dated("Scheduled pay",r.scheduled_payment_date),
        dated(r.effectiveness==="Confirmed"?"Effective":"Expected effective",r.effective_date),
        dated(r.distribution==="Confirmed"?"Distributed":"Scheduled distribution",r.distribution_date),
        dated("Expected adjusted trading",r.expected_trading_date)),
      stack(r.evidence,r.edition,r.note),
      stack(dated(r.form+" ·",r.filed),link(r.accession,r.index_url),link("Filing",r.primary_url),link("Exhibit",r.exhibit_url),
        link("Prior "+r.prior_accession,r.prior_index),
        r.prior_index && r.prior_index!==r.original_index && link("Original index",r.original_index))
    ];
  }));
}


function actionReviewPanel(selected) {
  const panel=tn("details",undefined,"health-section");
  panel.id="action-review";
  const controls=tn("div",undefined,"monitor-controls"), date=tn("input"), query=tn("input"), focus=tn("select");
  const status=tn("p","","val-note"), queue=tn("div"), review=tn("div");
  status.setAttribute("role","status");
  date.type="date";
  date.value=date.max=report.as_of;
  query.type="search";
  query.placeholder="Ticker or CIK";
  for (const [title,value] of [["All candidates","all"],["Splits and dividends","receipts"],["With amendments","amended"],
      ["No earlier base form retained","gap"],["Merger proxy","proxy"],["Multiple filing types","multiple"]])
    focus.add(new Option(title,value));
  for (const [text,input] of [["Action filings before",date],["Review issuer",query],["Evidence filter",focus]]) {
    const label=tn("label",text+" ");
    label.append(input);
    controls.append(label);
    input.oninput=()=>draw(0);
  }
  const receiptControls=tn("div",undefined,"monitor-controls"), kind=tn("select"), history=tn("input");
  const typeLabel=tn("label","Action type "), historyLabel=tn("label");
  for(const name of ["","Cash dividend","Forward split","Reverse split"]) kind.add(new Option(name||"All actions",name));
  history.type="checkbox";
  typeLabel.append(kind);
  historyLabel.append(history," Show earlier filings");
  kind.oninput=history.onchange=()=>draw(0);
  receiptControls.append(typeLabel,historyLabel);
  const intro=tn("p",undefined,"val-note");
  const switchView=tb("Splits and dividends",()=>{
    focus.value=focus.value==="receipts"?"all":"receipts";
    draw(0);
  });
  controls.append(switchView,
    tb("Model issuer",()=>{query.value=selected.cik;draw(0);}),
    tb("Reset review",()=>{
      query.value=kind.value="";
      history.checked=false;
      focus.value="all";
      if(!date.readOnly) date.value=report.as_of;
      draw(0);
    }));
  function receipts() {
    const rows=actionReceiptRows(report.as_of,date.value,{query:query.value,kind:kind.value,history:history.checked});
    const count=new Set(rows.map(r=>r.action_id)).size;
    status.textContent=rows.length?count+" action"+(count===1?"":"s")+" · "+rows.length+" filing record"+
      (rows.length===1?"":"s")+" · Filed before "+date.value+".":"No matching action filed before "+date.value+".";
    if(!rows.length) return;
    const download=tb("Export action receipts",()=>terminalCSV(actionReceiptCSV(rows),"action-receipts-before-"+date.value+".csv"));
    queue.append(download,actionReceiptTable(rows));
  }
  function inspect(issuer) {
    review.replaceChildren();
    const heading=tn("h4",issuer.name+" · CIK "+issuer.cik);
    heading.tabIndex=-1;
    const bar=tn("div",undefined,"monitor-controls"), left=tn("select"), right=tn("select"), detail=tn("div");
    for (const [label,field] of [["Review filing",left],["Compare filing",right]]) {
      if (field===right) field.add(new Option("No comparison",""));
      for (const f of field===left?issuer.candidates:issuer.filings)
        field.add(new Option(f.filed+" · "+f.form+" · "+f.accession,f.accession));
      const wrapper=tn("label",label+" ");
      wrapper.append(field);
      field.onchange=show;
      bar.append(wrapper);
    }
    bar.append(tb("Close filing review",()=>review.replaceChildren()));
    review.append(heading,bar,detail);
    function show() {
      detail.replaceChildren();
      for (const option of right.options) option.disabled=option.value===left.value;
      if (right.value===left.value) right.value="";
      const files=[left.value,right.value].filter(Boolean).map(id=>issuer.filings.find(r=>r.accession===id));
      const link=f=>{
        const a=tn("a",f.accession+" ↗");
        a.href=f.url;
        a.target="_blank";
        a.rel="noopener noreferrer";
        return a;
      };
      const rows=[
        ["Filing date",f=>f.filed],["SEC index",link],["Primary document",f=>f.doc||"Unavailable"],
        ["Review purpose",f=>f.kind],["Amendment",f=>f.amendment?"Yes · "+f.earlier+" earlier "+f.base+" filing"+(f.earlier===1?"":"s")+" retained":"No /A suffix"],
        ["Inspect in source",f=>f.check]
      ];
      detail.append(terminalTable(["SEC EDGAR",...files.map(f=>f.form)],rows.map(([label,fn])=>[label,...files.map(fn)])));
      if (files.length===2) {
        const days=Math.abs(Date.parse(files[0].filed)-Date.parse(files[1].filed))/86400000;
        detail.append(tn("p","Filing dates are "+days+" calendar days apart. Verify a shared transaction and original filing before treating either document as a revision.","val-note"));
      }
      detail.append(tn("p","Verify the affected security, approved terms, exchange or split ratio, record date and effective date in the original documents. Announcement, approval and completion are unconfirmed. No adjustments are applied.","val-note"));
    }
    show();
    heading.focus();
  }
  let snapshot;
  function draw(offset) {
    queue.replaceChildren();
    review.replaceChildren();
    status.textContent="";
    if (!panel.open) return;
    receiptControls.hidden=focus.value!=="receipts";
    switchView.textContent=receiptControls.hidden?"Splits and dividends":"Restructuring filings";
    intro.textContent=receiptControls.hidden?
      "SEC EDGAR · S-4, 425, DEFM14A and 13E-3 filings and supported amendments. Current reports provide context only. Each CIK groups filings only. Earlier base counts refer to the same form type, without a verified amendment link. Up to 10 recent filings per issuer in the 90-day snapshot. Missing originals may fall outside that selection.":
      "Selected SEC filings across years. Search by historical ticker for one security or CIK for all its classes. Dates and amounts follow the issuer. Missing dates were not stated. Scheduled payments and trading dates do not confirm settlement or trading. No adjustments are applied.";
    try {
      if(!receiptControls.hidden) return receipts();
      if (snapshot?.before!==date.value) snapshot=actionReviewCases(report.rows,report.as_of,date.value);
    } catch(e) {status.textContent=e.message;return;}
    const text=query.value.trim().toUpperCase();
    const list=snapshot.issuers.filter(i=>{
      if (text && !i.symbols.includes(text) && !(/^\d{1,10}$/.test(text) && text.padStart(10,"0")===i.cik)) return false;
      if (focus.value==="amended") return i.amendments>0;
      if (focus.value==="gap") return i.gaps>0;
      if (focus.value==="proxy") return i.candidates.some(f=>f.base==="DEFM14A");
      if (focus.value==="multiple") return new Set(i.candidates.map(f=>f.base)).size>1;
      return true;
    });
    const count=list.reduce((n,i)=>n+i.candidates.length,0);
    status.textContent=list.length+" issuer"+(list.length===1?"":"s")+" · "+count+
      " candidate filing"+(count===1?"":"s")+" · From "+snapshot.start+" through the day before "+snapshot.before+
      " · Snapshot exclusions: "+snapshot.rejected+" invalid, "+snapshot.conflicts+" conflicting.";
    if (!list.length) return;
    const shown=list.slice(offset,offset+10);
    if (list.length>10) {
      const bar=tn("div",undefined,"monitor-controls");
      const prev=tb("Previous candidates",()=>draw(offset-10)), next=tb("Next candidates",()=>draw(offset+10));
      prev.disabled=offset===0;
      next.disabled=offset+10>=list.length;
      bar.append(prev,tn("span",(offset+1)+"–"+(offset+shown.length)+" of "+list.length),next);
      queue.append(bar);
    }
    queue.append(terminalTable(["Review · CIK","Current ticker(s)","Latest filed","Filing counts","Amended","No earlier base","Context · 8-K family"],
      shown.map(i=>{
        const counts=new Map();
        for (const r of i.candidates) counts.set(r.form,(counts.get(r.form)||0)+1);
        return [tb(i.cik,()=>inspect(i)),i.symbols.join(", "),i.latest,
          [...counts].map(([form,n])=>form+" × "+n).join(" · "),i.amendments,i.gaps,i.filings.length-i.candidates.length];
      })));
  }
  panel.append(tn("summary","Corporate actions · Restructuring filings, splits and dividends"),
    intro,controls,receiptControls,status,review,queue);
  panel.ontoggle=()=>draw(0);
  return panel;
}
