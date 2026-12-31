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
  if (report.sec_issuers) host.append(actionReviewPanel(row), lifecyclePanel(), filedGaapPanel());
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

// Amounts are USD millions. Small real proceeds must remain distinct from
// a total loss, and small negative bridge entries must retain their sign.
function dealAmount(value) {
  if (value === 0) return "0.00";
  if (Math.abs(value) < 0.00005) return value.toExponential(3);
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

// Finite decimal amounts for the debt waterfall. Preserve exact products and
// differences until the display or the numerical IRR solver needs a Number.
// In particular, do not round a fully repaid loan into a tiny distribution.
class DealDecimal {
  constructor(units, exponent) {
    this.units = units;
    this.exponent = units === 0n ? 0 : exponent;
  }
  static from(value) {
    const [digits, power = "0"] = String(value).split("e");
    const [integer, fraction = ""] = digits.split(".");
    return new DealDecimal(BigInt(integer + fraction), Number(power) - fraction.length);
  }
  plus(other) {
    const exponent = Math.min(this.exponent, other.exponent);
    const atScale = amount => amount.units * 10n ** BigInt(amount.exponent - exponent);
    return new DealDecimal(atScale(this) + atScale(other), exponent);
  }
  minus(other) {
    return this.plus(new DealDecimal(-other.units, other.exponent));
  }
  times(other) {
    return new DealDecimal(this.units * other.units, this.exponent + other.exponent);
  }
  min(other) {
    return this.minus(other).units < 0n ? this : other;
  }
  number() {
    const value = Number(this.units + "e" + this.exponent);
    if (!Number.isFinite(value) || (this.units !== 0n && value === 0))
      throw Error("Cash amount outside calculator precision.");
    return value;
  }
}

function sponsorReturns(invested, payouts) {
  dealNumber(invested, "equity investment", 0.000001, 1e15);
  if (!Array.isArray(payouts) || !payouts.length || payouts.length > 30)
    throw Error("Enter 1 to 30 annual distributions, including exit proceeds.");
  const total = payouts.reduce(
    (sum, p) => sum.plus(DealDecimal.from(dealNumber(p, "distribution", 0, 1e15))), DealDecimal.from(0),
  ).number();
  const moic = total / invested;
  // A total loss has no finite rate satisfying the NPV equation.
  if (!total) return { moic, irr: null };
  if (total === invested) return {moic, irr:0, logGross:0};
  // Solve for log(1 + IRR). Small positive recoveries can round to
  // exactly -1 when expressed as a rate. Keep their finite log factor.
  const terms = [];
  payouts.forEach((payment, index) => {
    if (!payment) return;
    const difference = (payment - invested) / invested;
    const logRatio = Math.abs(difference) < 0.5 ? Math.log1p(difference) :
      Math.log(payment) - Math.log(invested);
    terms.push({year:index + 1, logRatio});
  });
  // At this lower bound one discounted payment covers the outlay.
  // At the upper bound each contributes at most 1 / terms.length.
  let lo = Math.max(...terms.map(t => t.logRatio / t.year));
  let hi = lo + Math.log(terms.length);
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) break;
    const pv = terms.reduce((sum,t) => sum + Math.exp(t.logRatio - t.year * mid),0);
    if (pv > 1) lo = mid;
    else hi = mid;
  }
  const logGross = (lo + hi) / 2;
  return {moic, irr:Math.expm1(logGross), logGross};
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
  const decimal = DealDecimal.from;
  let seniorLeft = decimal(senior), juniorLeft = decimal(junior);
  const invested = decimal(entry).plus(decimal(fees)).minus(seniorLeft).minus(juniorLeft).number();
  dealNumber(invested, "sponsor equity", 0.000001, 1e15);
  const distributions = [];
  const periods = cashFlows.map((cash, i) => {
    dealNumber(cash, "year " + (i + 1) + " free cash flow");
    const interest = seniorLeft.times(decimal(seniorRate)).plus(juniorLeft.times(decimal(juniorRate)));
    const available = decimal(cash).minus(interest);
    if (available.units < 0n)
      throw Error("Year " + (i + 1) + " cannot cover interest. Revise financing.");
    const first = available.min(seniorLeft);
    const second = available.minus(first).min(juniorLeft);
    seniorLeft = seniorLeft.minus(first);
    juniorLeft = juniorLeft.minus(second);
    const distribution = available.minus(first).minus(second);
    distributions.push(distribution);
    return {year: i + 1, cash, interest: interest.number(), first: first.number(), second: second.number(),
            senior: seniorLeft.number(), junior: juniorLeft.number(), distribution: distribution.number()};
  });
  const debt = seniorLeft.plus(juniorLeft);
  const scenarios = [0.9, 1, 1.1].map((factor) => {
    const multiple = decimal(exitMultiple).times(decimal(factor));
    const ev = decimal(exitEbitda).times(multiple);
    const net = ev.minus(debt);
    const exit = net.units > 0n ? net : decimal(0);
    const payouts = periods.map(p => p.distribution);
    payouts[payouts.length - 1] = distributions.at(-1).plus(exit).number();
    return {multiple: multiple.number(), ev: ev.number(), exit: exit.number(),
            shortfall: net.units < 0n ? -net.number() : 0, ...sponsorReturns(invested, payouts)};
  });
  return { invested, periods, scenarios };
}

function partsValuation(segments, cash, debt, overhead) {
  if (!Array.isArray(segments) || segments.length < 2 || segments.length > 30)
    throw Error("Enter 2 to 30 segments.");
  const names = new Set();
  const decimal = DealDecimal.from;
  const values = segments.map(({ name, ebitda, multiple, stake }) => {
    if (typeof name !== "string" || !name.trim() || names.has(name.trim().toLowerCase()))
      throw Error("Enter a distinct name for each segment.");
    names.add(name.trim().toLowerCase());
    if (!Number.isFinite(multiple) || multiple <= 0 || multiple > 100)
      throw Error("Enter a positive segment multiple up to 100×.");
    return decimal(dealNumber(ebitda, "segment EBITDA")).times(decimal(multiple))
      .times(decimal(dealNumber(stake, "ownership", 0, 1)));
  });
  const enterprise = values.reduce((a, b) => a.plus(b), decimal(0))
    .minus(decimal(dealNumber(overhead, "PV of overhead")));
  const netCash = decimal(dealNumber(cash, "cash")).minus(decimal(dealNumber(debt, "debt")));
  return {values: values.map(amount => amount.number()), enterprise: enterprise.number(),
          netCash: netCash.number(), equity: enterprise.plus(netCash).number()};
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
  const money = dealAmount;
  const pct = (n) => n === null ? "No finite IRR" : (100 * n).toFixed(3) + "%";
  const returnRate = ({irr}) => {
    if (irr === null) return "No finite IRR";
    const display = pct(irr);
    if (display === "-100.000%") return "-100% < IRR < -99.999%";
    return display === "-0.000%" ? "0.000%" : display;
  };
  const mult = n => n.toFixed(4) + "×";
  const recovery = ({moic,irr}) => irr !== null && moic < 0.00005 ? "<0.0001×" : mult(moic);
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
        const amount = Number(s);
        if (amount === 0 && /[1-9]/.test(s)) throw Error("Amount too small for the calculator.");
        return amount;
      });
    };
    const basis = field("Source and date or scenario label", true);
    const percentRate = (value, label = "interest rate (%)") => DealDecimal.from(dealNumber(value, label, 0, 100))
      .times(DealDecimal.from(0.01)).number();
    let calculate, note;
    if (selector.selectedIndex === 0) {
      note = "Debt-free, cash-free acquisition. Cash flow after taxes before debt service. Pay opening interest, sweep senior then junior principal and distribute surplus. Exit after final sweep.";
      const entry = field("Purchase EV"), fees = field("Fees"),
        senior = field("Senior debt"), seniorRate = field("Senior rate (%)"),
        junior = field("Junior debt"), juniorRate = field("Junior rate (%)"),
        cashFlows = series("Annual cash flows, comma separated"),
        exitEbitda = field("Exit EBITDA"), exitMultiple = field("Exit EV / EBITDA (×)");
      calculate = () => {
        const r = buyoutCase({ entry: entry(), fees: fees(), senior: senior(), seniorRate: percentRate(seniorRate()),
          junior: junior(), juniorRate: percentRate(juniorRate()), cashFlows: cashFlows(),
          exitEbitda: exitEbitda(), exitMultiple: exitMultiple() });
        return [table("Sponsor equity " + money(r.invested) + " · exit multiple ±10%",
          ["Case", "Multiple", "Exit EV", "Equity proceeds", "Unpaid debt", "MOIC", "Annual IRR"],
          r.scenarios.map((s,i) => [["Low","Base","High"][i], mult(s.multiple), money(s.ev),
            money(s.exit), money(s.shortfall), recovery(s), returnRate(s)])),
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
        segments.push(() => ({ name: name(), ebitda: ebitda(), multiple: multiple(), stake: percentRate(stake(), "ownership (%)") }));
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
           ["Net cash", money(r.netCash)], ["Equity bridge", money(r.equity)]])];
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
        return [table("Sponsor returns", ["MOIC", "Annual IRR"], [[recovery(r), returnRate(r)]])];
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

// Alcatel-Lucent, 2006 Form 20-F. The four columns are the issuer's
// convenience USD for 2006, then EUR for 2006, 2005 and 2004, in millions.
// Null preserves a printed dash. Note 40 has no USD balance sheet column.
function filedGaapRecords() {
  return [{
    issuer:"Alcatel-Lucent", cik:"0000886125", accession:"0001308179-07-000075", form:"20-F",
    period:"2006-12-31", filed:"2007-04-06", accepted:"2007-04-06 17:29:57", recorded:"2026-12-26",
    document:"alcatelform20f.htm", section:"Notes 39 and 40", scale:1000000,
    columns:["2006-USD","2006-EUR","2005-EUR","2004-EUR"], usdPerEur10000:13197, rateDay:"2006-12-31",
    // IFRS financial statements, F-5 and F-7.
    totalIncome:[-173,-131,971,645], minorityIncome:[59,45,41,69], parentIncome:[-232,-176,930,576],
    totalEquity:[21103,15991,6704,5286], minorityEquity:[657,498,477,373], parentEquity:[20446,15493,6227,4913],
    // Note 39, F-124. Preserve the disclosed order and signs, including tax.
    incomeOpening:[-232,-176,930,576], incomeClosing:[-780,-590,763,550],
    incomeChanges:[
      ["Business combinations and goodwill amortization","38(a)(b)",-532,-403,-100,-43],
      ["Capitalized development costs","38(c)",52,39,23,73],
      ["Restructuring","38(d)",-61,-47,-52,-97],
      ["Sale and leaseback","38(h)",-66,-50,-2,23],
      ["Compound financial instruments","38(i)",52,39,-27,-33],
      ["Discontinued operations","38(l)",null,null,null,-35],
      ["Share-based payments","38(g)",-5,-4,69,60],
      ["Pension and post-retirement benefits","38(f)",80,61,-9,30],
      ["Cumulative adjustments on sale of subsidiaries","38(m)",null,null,34,null],
      ["Inventory write-down reversals","38(j)",4,3,null,-25],
      ["Marketable securities at fair value","38(o)",null,null,-21,null],
      ["Equity affiliates","38(n)",-14,-10,-3,-3],
      ["Other adjustments","",-12,-9,-14,-4],["Tax effect","",-44,-33,-65,28]
    ],
    equityOpening:[20446,15493,6227,4913], equityClosing:[25450,19284,8719,6864],
    equityChanges:[
      ["Business combinations and goodwill amortization","38(a)(b)",5850,4433,3265,3107],
      ["Capitalized development costs","38(c)",-192,-146,-194,-224],
      ["Restructuring","38(d)",16,12,60,109],
      ["Sale and leaseback","38(h)",-323,-245,-195,-193],
      ["Compound financial instruments","38(i)",-1109,-840,-116,-734],
      ["Pension and post-retirement benefits","38(f)",1105,837,-420,-287],
      ["Discontinued operations","38(l)",null,null,null,3],
      ["Inventory write-down reversals","38(j)",-28,-21,-25,-25],
      ["Equity affiliates","38(n)",24,18,100,101],
      ["Other adjustments","",7,5,17,48],["Tax effect","",-346,-262,null,46]
    ],
    // Independent U.S. GAAP checks, Note 40, F-125 and F-128–129.
    continuing:[-780,-590,763,556], discontinued:[null,null,null,-6], income40:[-780,-590,763,550],
    assets:[45643,24184,23888], currentLiabilities:[11684,9320,9799], noncurrentLiabilities:[14178,5673,6850],
    minority40:[497,472,375], equity40:[19284,8719,6864]
  }];
}

function filedGaapReconciliation(before, through, {statement="income",column="2006-EUR",
    knownThrough=null,records=filedGaapRecords()} = {}) {
  const day=checkActionCutoff(before,through);
  if (knownThrough!==null && !day(knownThrough)) throw Error("Check the catalogue date.");
  if (!["income","equity"].includes(statement) ||
      !["2006-EUR","2005-EUR","2004-EUR","2006-USD"].includes(column))
    throw Error("Select a filed statement and a published column.");
  const [r]=checkedPublicRecords(records,before,through,{"0001308179-07-000075":["2007-04-06",0xf5668eb0]});
  if (!r || (knownThrough!==null && knownThrough<r.recorded)) return null;
  const income=statement==="income", i=r.columns.indexOf(column), convenience=i===0;
  const currency=column.slice(-3), year=column.slice(0,4);
  const start=income?year+"-01-01":null, end=year+"-12-31";
  const check=ok=>{if(!ok) throw Error("Check the published accounting reconciliation.");};
  const mainPage=income?"F-5":"F-7", controlPage=income?"F-125":"F-128–129";
  const link=text=>r.source+"#:~:text="+encodeURIComponent(text);
  const primary=link(income?"Consolidated income statements":"Liabilities and shareholders’ equity");
  const note38=link("continuing 20.95% interest in Thales");
  const note39=link("Note 39 - Reconciliation to U.S. GAAP");
  const note40=link(income?"Summarized U.S. GAAP Consolidated Income Statements":"Classified Balance Sheet as of December");
  const total=(income?r.totalIncome:r.totalEquity)[i], minority=(income?r.minorityIncome:r.minorityEquity)[i];
  const parent=(income?r.parentIncome:r.parentEquity)[i];
  const opening=income?r.incomeOpening:r.equityOpening, closing=income?r.incomeClosing:r.equityClosing;
  check(total-minority===parent && parent===opening[i]);
  const adjustments=income?r.incomeChanges:r.equityChanges;
  const lines=[["IFRS attributable to parent","",...opening],...adjustments,["U.S. GAAP as filed","",...closing]];
  const rows=lines.map(([label,reference,...values],index)=>{
    const role=!index?"IFRS":index===lines.length-1?"U.S. GAAP":"Adjustment";
    const amount=values[i], eur=convenience?values[1]:null;
    check(values.length===4 && values.every(n=>n===null || Number.isSafeInteger(n)));
    // Integer ten-thousandths of USD millions. No intermediate rounding.
    const product=eur===null?null:eur*r.usdPerEur10000;
    const difference=product===null || amount===null?null:amount*10000-product;
    return {label,reference,role,amount,eur,converted:product===null?null:product/10000,
      fxDifference:difference===null?null:difference/10000};
  });
  const sum=rows.slice(1,-1).reduce((value,row)=>row.amount===null?value:value+row.amount,0);
  const arithmetic=parent+sum, reported=closing[i], residual=reported-arithmetic;
  // A published pair can agree across notes while the displayed addends
  // do not sum to it. Keep this check independent of the Note 39 arithmetic.
  const control=[];
  let comparison=null;
  if (income) {
    control.push(["Continuing operations",r.continuing[i]],["Discontinued operations",r.discontinued[i]]);
    comparison=r.income40[i];
    check(r.continuing[i]+(r.discontinued[i]??0)===comparison);
  } else if (!convenience) {
    const j=i-1;
    control.push(["Assets",r.assets[j]],["Current liabilities",r.currentLiabilities[j]],
      ["Noncurrent liabilities",r.noncurrentLiabilities[j]],["Minority interests",r.minority40[j]]);
    comparison=r.equity40[j];
    check(r.assets[j]-r.currentLiabilities[j]-r.noncurrentLiabilities[j]-r.minority40[j]===comparison);
  }
  check(comparison===null || comparison===reported);
  const scope="The 2006 IFRS results include Lucent from December 1. Businesses earmarked for Thales were "+
    "discontinued under IFRS and continuing under U.S. GAAP for 2004–06. Note 38(l) explains the difference.";
  return {before,through,knownThrough,statement,column,currency,start,end,convenience,rows,control,comparison,scope,note38,
    total,minority,parent,sum,arithmetic,reported,residual,change:reported-parent,mainPage,controlPage,primary,note39,note40,
    rate:convenience?r.usdPerEur10000/10000:null,rateDay:convenience?r.rateDay:null,
    issuer:r.issuer,cik:r.cik,form:r.form,accession:r.accession,source:r.source,index:r.index,
    period:r.period,filed:r.filed,accepted:r.accepted,recorded:r.recorded,scale:r.scale};
}

function filedGaapCSV(before,through,options) {
  const v=filedGaapReconciliation(before,through,options);
  if (!v) throw Error("No filing at these cutoffs.");
  const csv=[["Report before","Filed through","Recorded through","Catalogue date","Issuer","CIK","Form",
    "Filing period","Filed","Accepted ET","Accession","Statement","Period start","Period end","Presentation",
    "Currency","Scale","Section","Page","Role","Measure","Note reference","Basis","Amount",
    "Reference date","USD per EUR","Displayed EUR","EUR times rate in USD","Printed USD less conversion",
    "Note 40 check","Reporting scope","Note 38 policy","Source section","SEC document","SEC index"]];
  function add(section,page,link,role,measure,amount,details={}) {
    const rate=v.convenience && section==="Note 39" && role!=="Calculation";
    csv.push([before,through,v.knownThrough,v.recorded,v.issuer,v.cik,v.form,v.period,v.filed,v.accepted,v.accession,
      v.statement,v.start,v.end,v.convenience?"USD convenience translation":"EUR reporting column",v.currency,v.scale,
      section,page,role,measure,details.reference,role==="Calculation"?"Calculated":amount===null?"Printed dash":"As filed",
      amount,rate?v.rateDay:null,rate?v.rate:null,details.eur,details.converted,details.fxDifference,
      v.comparison===null?"No USD equity column":"Agrees at printed precision",v.scope,v.note38,link,v.source,v.index]);
  }
  for (const [label,value] of [["Total",v.total],["Minority interests",v.minority],["Attributable to parent",v.parent]])
    add("IFRS as adopted by EU",v.mainPage,v.primary,"Statement",label,value);
  for (const row of v.rows) add("Note 39","F-124",v.note39,row.role,row.label,row.amount,row);
  for (const [label,value] of [["Sum of printed adjustments",v.sum],["IFRS plus printed adjustments",v.arithmetic],
      ["U.S. GAAP less IFRS as filed",v.change],["Filed U.S. GAAP less arithmetic",v.residual]])
    add("Note 39","F-124",v.note39,"Calculation",label,value);
  if (v.comparison!==null) {
    for (const [label,value] of v.control) add("Note 40",v.controlPage,v.note40,"Component",label,value);
    add("Note 40",v.controlPage,v.note40,"U.S. GAAP",v.statement==="income"?"Net income or loss":"Shareholders’ equity",v.comparison);
  }
  return csv;
}

function filedGaapPanel() {
  const panel=tn("details",undefined,"health-section"),controls=tn("div",undefined,"monitor-controls");
  panel.id="filed-gaap-reconciliation";
  const status=tn("p","","val-note"),output=tn("div"),before=report.as_of;
  status.setAttribute("role","status");
  const statement=tn("select"),column=tn("select"),day=tn("input"),clock=tn("select"),known=tn("input");
  statement.add(new Option("Net income or loss","income"));
  statement.add(new Option("Shareholders’ equity","equity"));
  for (const year of [2006,2005,2004]) column.add(new Option(year+" · EUR",year+"-EUR"));
  column.add(new Option("2006 · USD convenience","2006-USD"));
  day.type=known.type="date";
  day.max=day.value=before;
  clock.add(new Option("Public filing","public"));
  clock.add(new Option("Known to this catalogue","known"));
  const records=filedGaapRecords();
  known.value=records[0].recorded;
  function field(label,input) {
    const wrapper=tn("label",label+" ");
    input.setAttribute("aria-label",label);
    wrapper.append(input);
    controls.append(wrapper);
    input.oninput=()=>draw();
    return wrapper;
  }
  field("Statement",statement);
  field("Published column",column);
  field("Filed through",day);
  field("Availability",clock);
  const knownLabel=field("Recorded through",known);
  const save=tb("Export reconciliation",()=>draw(true));
  controls.append(save);
  const amount=n=>n===null?"—":n.toLocaleString("en-US",{maximumFractionDigits:4});
  function draw(download=false) {
    save.disabled=true;
    output.replaceChildren();
    knownLabel.hidden=clock.value!=="known";
    try {
      if (report.as_of!==before || !["public","known"].includes(clock.value) ||
          !day.validity.valid || (!knownLabel.hidden && !known.validity.valid))
        throw Error("Check the report and filing dates.");
      const options={statement:statement.value,column:column.value,records,knownThrough:knownLabel.hidden?null:known.value};
      const v=filedGaapReconciliation(before,day.value,options);
      if (!v) {
        status.textContent="No eligible statement at these filing and catalogue dates.";
        return;
      }
      const unit=v.currency+" millions";
      status.textContent=v.issuer+" · CIK "+v.cik+" · Form "+v.form+" for "+v.period+
        " · filed "+v.filed+" · accepted "+v.accepted+" ET · recorded "+v.recorded+".";
      output.append(tn("h4",statement.selectedOptions[0].text+" · "+
        (v.start?v.start+" through ":"At ")+v.end+" · "+unit),
        tn("p","IFRS as adopted by the EU. Total "+amount(v.total)+" less minority interests "+amount(v.minority)+
          " gives "+amount(v.parent)+" attributable to the parent."),documentLink("IFRS · "+v.mainPage,v.primary),
        " · ",documentLink("Note 39 · F-124",v.note39)," · ",documentLink("Note 40 · "+v.controlPage,v.note40),
        " · ",documentLink("20-F",v.source)," · ",documentLink(v.accession,v.index),
        tn("h4","Note 39 · Issuer’s estimated adjustments"),
        disclosureTable("Filed GAAP adjustments",["Measure","Policy note",unit],v.rows.map(r=>[
          r.label,r.reference||"—",amount(r.amount)])),
        tn("p","Dashes in amount columns are as printed and contribute no amount to the sum.","val-note"),
        disclosureTable("Filed GAAP arithmetic",["Printed adjustments","IFRS plus adjustments","Filed U.S. GAAP",
          "Filed less arithmetic","Filed U.S. GAAP less IFRS"],[[v.sum,v.arithmetic,v.reported,v.residual,v.change].map(amount)]),
        tn("p",v.residual===0?"The displayed adjustments reconcile to the filed amount.":
          "Unresolved difference of "+amount(v.residual)+" "+unit+". The published figures are preserved. "+
          "The filing does not explain the difference here."),
        tn("h4","Note 40 · U.S. GAAP cross-check"));
      if (v.comparison===null)
        output.append(tn("p","No USD balance sheet column in Note 40. Select the EUR column to check equity."));
      else output.append(disclosureTable("U.S. GAAP components",["Measure",unit],
        v.control.map(([label,value])=>[label,amount(value)])),
        tn("p",(v.statement==="income"?"Continuing plus discontinued operations":"Assets less both liability groups and minority interests")+
          " gives "+amount(v.comparison)+" "+unit+". Note 40 agrees with the filed Note 39 result."));
      if (v.convenience) output.append(tn("h4","Convenience translation · Note 39"),
        tn("p","The issuer cites "+v.rate+" USD per EUR on "+v.rateDay+
          ". This check multiplies the displayed EUR amounts by that reference. It cannot establish unrounded amounts or an actual transaction rate."),
        disclosureTable("Convenience translation",["Measure","EUR millions","USD at stated rate","Printed USD","Printed less conversion"],
          v.rows.map(r=>[r.label,amount(r.eur),amount(r.converted),amount(r.amount),amount(r.fxDifference)])));
      output.append(tn("p",v.scope+" This comparison applies only to the selected filing.","val-note"),
        documentLink("Note 38(l) · Discontinued operations",v.note38));
      save.disabled=false;
      if (download) terminalCSV(filedGaapCSV(before,day.value,options),"sec-886125-"+v.statement+"-"+v.column+".csv");
    } catch (error) {
      save.disabled=true;
      output.replaceChildren();
      status.textContent=error.message;
    }
  }
  panel.append(tn("summary","Filed IFRS to U.S. GAAP reconciliation"),
    tn("p","Historical SEC example independent of the selected model. No import required. "+
      "The filing must precede the report date. Catalogue mode also checks when this review was recorded.","val-note"),
    controls,status,output);
  panel.ontoggle=()=>{if(panel.open) draw();};
  return panel;
}

// Selected public disclosures, independent of the visible directory, local
// action imports and price adjustments. A symbol is context from that document.
function disclosedLifecycle(before, through, cik = "") {
  const day = value => typeof value === "string" && value >= "1900-01-01" &&
    /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
  if (!day(before) || !day(through) || through > before)
    throw Error("Choose a valid publication day through the report date.");
  if (Number.isSafeInteger(cik)) cik = String(cik);
  if (cik !== "" && (typeof cik !== "string" || !/^\d{1,10}$/.test(cik) || !Number(cik)))
    throw Error("Use an issuer CIK of one to ten digits.");
  const filter = cik && cik.padStart(10, "0");

  const bold = {cik:"0001782303", issuer:"Boundless Bio, Inc.", symbol:"BOLD"};
  const aatd = {cik:bold.cik, issuer:"Serapha Bio, Inc.", symbol:"AATD"};
  const rapid = {cik:"0001380106", issuer:"Rapid Micro Biosystems, Inc.", symbol:"RPID"};
  const bioxcel = {cik:"0001720893", issuer:"BioXcel Therapeutics, Inc.", symbol:"BTAIQ"};
  const bx = {...bioxcel, issuer:"BX Liquidation, Inc."};
  const rows = [];
  function receipt(entity, accession, document, published, time, observations,
                   form = "8-K", verification = "SEC index") {
    if (published >= before || published > through || (filter && entity.cik !== filter)) return;
    const exchange = form === "25-NSE";
    const directory = "https://www.sec.gov/Archives/edgar/data/" + Number(entity.cik) + "/";
    // Exchange notices are filed by Nasdaq for the issuer. Keep the
    // issuer directory as separate evidence of publication, and use the
    // observed filer path for the actual notice and filing index.
    const filerCik = exchange ? "0001354457" : entity.cik;
    const root = "https://www.sec.gov/Archives/edgar/data/" + Number(filerCik) + "/" +
      accession.replaceAll("-", "") + "/";
    const index = root + accession + "-index.htm";
    // Directory modification stamps corroborate public availability only.
    // A Form 25 signature and a directory stamp cannot supply a filing timestamp.
    const date_source = verification === "SEC index" ? index :
      verification === "SEC submission header" ? root + accession + ".txt" : directory;
    for (const [kind, status, event_date, section, description, venue = ""] of observations) {
      rows.push({...entity, kind, status, event_date, section, description,
        form, published, filed:verification === "SEC directory" ? null : published,
        accepted:time ? published + " " + time : null,
        accession, document, source:root + document, index, verification, date_source,
        filer_cik:filerCik,
        filer:exchange ? "Nasdaq Stock Market LLC" : entity.issuer, venue});
    }
  }

  const inland = {cik:"0001528985", issuer:"Inland Real Estate Income Trust, Inc.", symbol:""};
  const ge = {cik:"0000040545", issuer:"General Electric Company", symbol:"GE"};
  const spruce = {cik:"0001683553", issuer:"Spruce Biosciences, Inc.", symbol:"SPRB"};

  receipt(inland, "0001564590-20-011618", "ck0001528985-10k_20191231.htm", "2020-03-18", "16:38:58", [
    ["Distribution", "Declaration reported", "2020-03-17", "Note 18 · Subsequent events",
      "The annual report dates the Q1 cash declaration to March 17. Inland announced $0.226875 per share for March 31 holders, with payment expected April 1."]
  ], "10-K");
  receipt(inland, "0000892626-20-000016", "ireit-8k20200330.htm", "2020-03-30", "17:05:52", [
    ["Distribution", "Postponement announced", "2020-03-30", "Item 8.01",
      "Inland moved the Q1 record date from March 31 to May 29 and expected payment from April 1 to June 1. The amount remained $0.226875 per share."]
  ], "8-K", "SEC submission header");
  receipt(inland, "0001564590-20-025110", "ck0001528985-10q_20200331.htm", "2020-05-13", "16:59:48", [
    ["Distribution", "Declaration dates conflict", "2020-03-10", "Note 8 · Distributions",
      "This quarterly report gives March 10 for the same Q1 declaration, where the annual report gives March 17. The amount and revised dates agree. Treat these as one distribution."]
  ], "10-Q");
  receipt(inland, "0001564590-20-027057", "ck0001528985-ex991_16.htm", "2020-05-27", "17:00:46", [
    ["Distribution", "Rescinded", "2020-05-27", "Item 8.01 · Exhibit 99.1",
      "Inland announced immediate rescission of the Q1 distribution and suspension of distributions. The June 1 payment schedule no longer applied."]
  ], "8-K", "SEC submission header");
  receipt(inland, "0001564590-20-040299", "ck0001528985-10q_20200630.htm", "2020-08-14", "16:21:53", [
    ["Distribution", "Reversal confirmed", null, "Note 8 · Six months ended June 30",
      "In thousands of USD, Inland recorded 8,173 declared and 8,173 rescinded. The full $8.173 million reversal offsets the Q1 declaration. The period also includes a separate $10.841 million payment."]
  ], "10-Q");
  receipt(inland, "0001564590-21-043049", "ck1528985-10q_20210630.htm", "2021-08-10", "15:43:26", [
    ["Distribution", "Earlier payment identified", null, "Note 8 · Comparative footnotes 1 and 2",
      "The $10.841 million paid in Q1 2020 related to the Q4 2019 distribution for December 31 holders. Inland again confirmed rescission of the Q1 2020 declaration."]
  ], "10-Q");

  receipt(ge, "0000040545-24-000040", "ex991spinapprovalpressrele.htm", "2024-02-29", "16:54:09", [
    ["Distribution", "Spin-off approval announced", "2024-02-29", "Exhibit 99.1 · Distribution terms",
      "GE announced a conditional spin-off of GE Vernova. March 19 holders were to receive one GE Vernova share per four GE shares before the April 2 open and retain their GE shares."]
  ]);
  receipt(ge, "0001193125-24-084038", "d792336d8k.htm", "2024-04-02", "06:42:06", [
    ["Distribution", "Spin-off completed", "2024-04-02", "Introductory note",
      "GE completed the separation at 00:10 ET. March 19 holders received one GE Vernova share per four GE shares. GE said it would pay cash for fractions. GEV identifies GE Vernova, a separate company."]
  ]);

  receipt(spruce, "0000950170-25-058863", "sprb-20250421.htm", "2025-04-25", "17:15:10", [
    ["Suspension", "Notice received", "2025-04-22", "Item 3.01",
      "Nasdaq scheduled a trading suspension for the April 29 open over the minimum bid price. Spruce appealed and expected OTC trading under SPRB."]
  ]);
  receipt(spruce, "0000950170-25-098340", "sprb-20250722.htm", "2025-07-24", "16:12:04", [
    ["Split", "Ratio set", "2025-07-23", "Item 5.03",
      "The board selected a 1-for-75 reverse split, effective August 4. Spruce anticipated split-adjusted trading on OTC Pink as SPRB on August 5 and cash for fractional shares."]
  ]);
  receipt({...spruce, symbol:"SPRBD"}, "0000950170-25-108888", "sprb-20250630.htm", "2025-08-14", "16:15:56", [
    ["Suspension", "Descriptions conflict", "2025-04-29", "Note 1 and Part II · Risk factors",
      "Note 1 describes a delisting. The risk factors describe a trading suspension and a June 9 letter accepting the appeal. A legal removal date remains unresolved."],
    ["Symbol", "Adjusted trading confirmed", "2025-08-07", "Cover and Note 1",
      "Spruce reported that trading after the 1-for-75 split began on OTCQB under SPRBD on August 7. Its July schedule had pointed to August 5 on OTC Pink under SPRB."]
  ], "10-Q");
  receipt(spruce, "0001193125-25-274234", "sprb-20250930.htm", "2025-11-10", "16:10:38", [
    ["Symbol", "Nasdaq trading resumed", "2025-09-15", "Note 1 and Part II · Risk factors",
      "Spruce reported that its common stock resumed trading on the Nasdaq Capital Market under SPRB after the OTCQB period. The two sections still differ on how to describe the April event."]
  ], "10-Q");
  receipt(spruce, "0001193125-26-345876", "sprb-20260630.htm", "2026-08-12", "09:10:42", [
    ["Suspension", "Conflict repeated", "2025-04-29", "Note 1 and Part II · Risk factors",
      "Note 1 calls the April 29, 2025 event a delisting. The risk factors describe a suspension and say Spruce received notice on June 9 that Nasdaq had accepted its appeal. No legal removal date is assigned."]
  ], "10-Q");
  receipt(spruce, "0001193125-26-452714", "sprb-20260930.htm", "2026-11-09", "08:10:34", [
    ["Suspension", "Later disclosure", "2025-04-29", "Note 1 and Part II · Risk factors",
      "Both sections now describe a Nasdaq suspension. Note 1 reports that OTC trading began under SPRB that day. This quarterly disclosure leaves the earlier wording on record."],
    ["Split", "Legal and trading dates distinguished", "2025-08-04", "Note 1 · Reverse stock split",
      "Spruce dates the 1-for-75 reverse split to August 4 and the first split-adjusted OTCQB trading to August 7 under SPRBD. It confirms Nasdaq trading resumed September 15, 2025."]
  ], "10-Q");

  receipt(bold, "0001193125-26-278570", "d159021d8k.htm", "2026-06-23", "08:30:21", [
    ["Deal", "Agreement signed", "2026-06-22", "Item 1.01",
      "Boundless agreed to acquire Serapha Bio through Boulder Merger Sub. The agreement called for Serapha to survive as a wholly owned subsidiary, subject to closing conditions."]
  ]);
  receipt(bold, "0001193125-26-374787", "d111273d8k.htm", "2026-08-28", "17:25:54", [
    ["Deal", "Terms amended", "2026-08-28", "Item 1.01 · Amendment 1",
      "The parties added exchange-ratio adjustments for Serapha restricted stock units and pre-funded warrants in place of shares above a holder’s ownership limit."]
  ]);
  receipt(bioxcel, "0001104659-26-120737", "tm2624733d2_8k.htm", "2026-10-30", "17:15:18", [
    ["Suspension", "Issuer confirmed", "2026-09-08", "Cover footnote",
      "BioXcel reported that Nasdaq trading stopped and OTC Pink trading began under BTAIQ. It reported no Nasdaq Form 25 as of this filing."]
  ]);
  // These are the issuer's later accounts of separate events. Do not
  // backdate public availability to the halt, exchange filing or split.
  const amaze = {cik:"0001880343", issuer:"Amaze Holdings, Inc.", symbol:"AMZE"};
  const venueNote = "NYSE American Delisting and OTC Quotation";
  receipt(amaze, "0001493152-26-051840", "form10-q.htm", "2026-11-13", "17:18:35", [
    ["Suspension", "Trading halt reported", "2026-07-13", venueNote,
      "NYSE Regulation halted the common stock over its low price. A halt is distinct from removal.", "NYSE American"],
    ["Split", "Reverse split effective", "2026-07-24", venueNote,
      "Amaze effected a 1-for-8 reverse split and reported regaining listing compliance on July 27.", "NYSE American"],
    ["Suspension", "Immediate suspension notice", "2026-09-29", venueNote,
      "NYSE American notified Amaze of suspension and delisting proceedings. The issuer reported no appeal.", "NYSE American"],
    ["Form 25", "Exchange filing reported", "2026-10-01", venueNote,
      "The issuer reported the exchange’s Form 25 filing. The source here is the issuer’s later 10-Q.", "NYSE American"],
    ["Delisting", "Effective date confirmed by issuer", "2026-10-12", venueNote,
      "Amaze identified October 12 as the effective date of removal of its common stock from NYSE American.", "NYSE American"],
    ["Venue", "Quotation reported", null, venueNote,
      "Amaze reported quotation under AMZE. The first quotation day and trading volume are not established.", "OTC Pink"],
    ["Venue", "Application pending at disclosure", "2026-11-03", venueNote,
      "The issuer applied for quotation and reported no decision by the date of the 10-Q.", "OTCID Basic Market"]
  ], "10-Q");
  receipt(rapid, "0001104659-26-128328", "tm2629893d1_8k.htm", "2026-11-16", "16:14:35", [
    ["Deal", "Agreement signed", "2026-11-16", "Item 1.01",
      "Rapid, Merck KGaA of Darmstadt, Germany, and EMD Holdings NewCo II agreed to a transaction including a conditional cash tender at $0.75 per Class A or B share."]
  ]);
  receipt(bx, "0001104659-26-129119", "tm2630073d1_nt10q.htm", "2026-11-17", "17:00:04", [
    ["Name", "Legal change effective", "2026-11-13", "Part III",
      "BioXcel Therapeutics became BX Liquidation, Inc. The issuer said FINRA and its transfer agent had yet to process the change. OTC Pink still quoted BTAIQ."]
  ], "NT 10-Q");
  receipt(bold, "0001193125-26-482926", "d16726d8k.htm", "2026-12-01", "07:33:24", [
    ["Distribution", "Pre-closing dividend declared", "2026-11-30", "Item 8.01",
      "The board declared a conditional special dividend for December 14 holders. The company estimated $2.10 to $2.25 per pre-split share and scheduled payment for December 17."]
  ]);
  receipt(bold, "0001193125-26-488904", "d172586d8k.htm", "2026-12-07", "07:23:44", [
    ["Deal", "Share issuance approved", "2026-12-03", "Item 5.07 · Proposal 1",
      "Boundless shareholders voted for issuing shares to Serapha holders in the proposed merger."],
    ["Split", "Range approved", "2026-12-03", "Item 5.07 · Proposal 2",
      "Shareholders approved one new share per 10 to 60 existing shares. The proposal left the final ratio to the board with Serapha’s agreement."]
  ]);

  receipt(bold, "0001193125-26-488904", "d172586dex991.htm", "2026-12-07", "07:23:44", [
    ["Split", "Ratio set", "2026-12-04", "Exhibit 99.1 · Board decision",
      "The board approved a final 1-for-30 ratio with Serapha’s agreement. Boundless expected the split to take legal effect on December 18 after paying the special dividend."],
    ["Symbol", "Trading outlook issued", "2026-12-07", "Exhibit 99.1 · Expected start",
      "Boundless expected the combined company to trade as Serapha Bio under AATD on December 21, subject to closing."]
  ]);
  receipt(rapid, "0001104659-26-135829", "tm2629893d6_8k.htm", "2026-12-09", null, [
    ["Deal", "Tender accepted", "2026-12-09", "Item 2.01 · Offer",
      "The purchaser accepted all shares validly tendered and not withdrawn. The depositary counted 35,543,518 Class A shares. The issuer described payment as pending."],
    ["Deal", "Merger completed", "2026-12-09", "Item 2.01 · Merger",
      "After the tender, the purchaser merged into Rapid. Rapid survived as a wholly owned subsidiary of Merck KGaA, Darmstadt, Germany."],
    ["Suspension", "Expected", "2026-12-09", "Item 3.01",
      "Rapid expected Nasdaq trading in Class A shares to stop before the open. This statement does not confirm a suspension."],
    ["Form 25", "Issuer request", null, "Item 3.01",
      "Rapid asked Nasdaq to file a removal notice for Class A common stock. Rapid separately stated its intention to file Form 15."]
  ], "8-K", "Published filing metadata and SEC directory");
  receipt({...rapid, symbol:""}, "0001354457-26-001155", "primary_doc.xml", "2026-12-09", null, [
    ["Form 25", "Exchange notice signed", "2026-12-09", "Notification of removal · Class A",
      "Nasdaq signed a Class A common stock notice under 17 CFR 240.12d2-2(a)(3). The XML gives no effective delisting or deregistration date."]
  ], "25-NSE", "SEC directory");
  const leslie = {cik:"0001821806", issuer:"Leslie’s, Inc.", symbol:"LESL"};
  const annual = ["0001193125-26-498520", "lesl-20261003.htm", "2026-12-16", "08:00:47"];
  receipt(leslie, ...annual, [
    ["Suspension", "Issuer confirmed", "2026-10-06", "Cover and Nasdaq Delisting",
      "Leslie’s reported that trading of its common stock under LESL on Nasdaq was suspended.", "Nasdaq Global Select Market"],
    ["Form 25", "Exchange filing reported", "2026-12-11", "Cover and Nasdaq Delisting",
      "The 10-K reports the Nasdaq Form 25 filing. The exchange submission is a separate record.", "Nasdaq Global Select Market"],
    ["Delisting", "Prospective at disclosure", null, "Cover and Nasdaq Delisting",
      "The company expected removal ten calendar days after the notice. The filing does not confirm completion or a final Section 12(b) deregistration day.", "Nasdaq Global Select Market"]
  ], "10-K");
  receipt({...leslie, symbol:"LESLQ"}, ...annual, [
    ["Venue", "Trading began", "2026-10-06", "Cover",
      "The company reported that its common stock began trading under LESLQ on OTC Markets Group’s Pink Limited Market.", "Pink Limited Market"]
  ], "10-K");
  receipt(bx, "0001104659-26-139112", "tm2632303d1_8k.htm", "2026-12-18", "16:05:22", [
    ["Name", "FINRA processing reported", "2026-11-24", "Items 5.03 and 8.01",
      "BX Liquidation reported that FINRA processed its name change effective November 24. The OTC Pink symbol remained BTAIQ."],
    ["Symbol", "Plan effective", "2026-12-17", "Items 1.03 and 8.01",
      "The plan cancelled common shares except as evidence of a distribution right. The issuer said OTC Pink quotation would end. No last trade is established."]
  ], "8-K", "SEC submission header");
  receipt({...rapid, symbol:""}, "0001193125-26-504224", "d191311d1512g.htm", "2026-12-21", null, [
    ["Registration", "Form 15 certification signed", "2026-12-21", "Class A common stock · certifications",
      "Rapid invoked Rules 12g-4(a)(1) and 12h-3(b)(1)(i) for Class A shares. This does not establish a last trade, exchange removal day or completed deregistration."]
  ], "15-12G", "SEC directory");
  receipt(aatd, "0001193125-26-504504", "d208851d8k.htm", "2026-12-21", "09:25:08", [
    ["Symbol", "Cover observation", null, "Cover and Item 8.01",
      "Serapha Bio, formerly Boundless Bio, showed AATD on the Nasdaq Capital Market. The cover does not establish the first trading day."]
  ]);
  receipt(aatd, "0001193125-26-507016", "d103009d8k.htm", "2026-12-22", "17:17:24", [
    ["Distribution", "Pre-closing dividend paid", "2026-12-17", "Introductory note · Dividend",
      "Boundless paid December 14 holders $2.25 per pre-split share. The amount reached the high end of the estimate."],
    ["Distribution", "Ex-dividend date", "2026-12-18", "Introductory note · Dividend",
      "The issuer reports that Nasdaq set the ex-dividend date one business day after the payment date for this same pre-closing dividend."],
    ["Split", "Reverse split effective", "2026-12-18", "Items 2.01 and 5.03",
      "One new share for 30 existing Boundless shares (1-for-30) took legal effect at 08:45 ET before the merger."],
    ["Deal", "Merger completed", "2026-12-18", "Introductory note and Item 2.01",
      "The target survived as Serapha Bio Operating Company Corp., a wholly owned subsidiary. The exchange ratio was 0.2892 public-company shares per pre-merger Serapha share, subject to the filing’s terms."],
    ["Name", "Legal change effective", "2026-12-18", "Item 5.03",
      "The public issuer changed its name from Boundless Bio, Inc. to Serapha Bio, Inc. at 08:48 ET."],
    ["Symbol", "Trading confirmed", "2026-12-22", "Cover and Item 2.01",
      "The cover lists AATD. The issuer reported that trading on a post-split and post-merger basis began at the December 22 open."]
  ]);
  return rows.sort((a, b) => a.published.localeCompare(b.published));
}

function lifecycleKinds() {
  return ["", "Deal", "Distribution", "Split", "Name", "Symbol", "Suspension", "Form 25",
    "Delisting", "Venue", "Registration"];
}

function lifecycleSelection(before, through, query = "", kind = "", order = "Publication") {
  if (typeof query !== "string" || query.length > 120 ||
      !lifecycleKinds().includes(kind) ||
      !["Publication", "Event day"].includes(order))
    throw Error("Check the issuer, event type and order.");
  const match = query.trim().toUpperCase();
  const accession = /^(\d{10})(?:-(\d\d)-|(\d\d))(\d{6})$/.exec(match);
  const document = accession && [accession[1],accession[2]||accession[3],accession[4]].join("-");
  const numeric = !document && /^\d+$/.test(match);
  const eligible = disclosedLifecycle(before, through, numeric ? match : "");
  // Resolve aliases only inside the eligible disclosures. Keep an exchange
  // notice for a matched issuer even when the notice does not give a ticker.
  const issuers = new Set(eligible.filter(r => !match || numeric || r.symbol === match ||
    r.issuer.toUpperCase().includes(match)).map(r => r.cik));
  const events = eligible.filter(r => (document ? r.accession === document : issuers.has(r.cik)) &&
    (!kind || r.kind === kind));
  if (order === "Event day")
    events.sort((a, b) => (a.event_date || "9999-12-31").localeCompare(b.event_date || "9999-12-31"));
  const visible = new Set(events.map(r => r.cik));
  // These are observations in two specific report editions. They never join
  // or alter live rows. Omission from an edition has no legal interpretation.
  const snapshots = [];
  function edition(utc, artifact, sha256, records) {
    if (utc.slice(0, 10) > through) return;
    for (const [cik, symbol, name, venue] of records) {
      if (visible.has(cik)) snapshots.push({
        utc, artifact, sha256, cik, symbol, name, venue, status:symbol ? "Present" : "Absent from report"
      });
    }
  }
  edition("2026-12-19T18:04:47.897358Z", "17322828925",
    "791a76a0a761341753a9aa95e2a52a5b12fc844b896d6436bd1a040718429511", [
      ["0001782303", "BOLD", "Boundless Bio, Inc.", "NASDAQ"],
      ["0001380106", "RPID", "RAPID MICRO BIOSYSTEMS, INC.", "NASDAQ"]
    ]);
  edition("2026-12-25T16:48:51.919083Z", "17860068200",
    "3e2b91f9166df393ddd1cd72fc4981682ae231f15badea8fb1accb3139192b16", [
      ["0001782303", "BOLD", "Serapha Bio, Inc.", "NASDAQ"],
      ["0001380106", "", "", ""]
    ]);
  return {events, snapshots};
}

function lifecyclePanel() {
  const panel = tn("details", undefined, "health-section");
  panel.id = "disclosure-lifecycle";
  const controls = tn("div", undefined, "monitor-controls");
  const through = tn("input"), query = tn("input"), kind = tn("select"), order = tn("select");
  const status = tn("p", "", "val-note"), output = tn("div");
  status.setAttribute("role", "status");
  const before = report.as_of;
  through.type = "date";
  through.max = through.value = before;
  query.type = "search";
  query.placeholder = "Ticker, name, CIK or accession";
  query.maxLength = 120;
  for (const value of lifecycleKinds())
    kind.add(new Option(value || "All events", value));
  for (const value of ["Publication", "Event day"]) order.add(new Option(value, value));
  for (const [title, input] of [["Public through", through], ["Issuer history", query],
      ["Event type", kind], ["Order by", order]]) {
    const label = tn("label", title + " ");
    label.append(input);
    controls.append(label);
    input.oninput = () => draw();
  }
  const save = tb("Export events", () => draw("events"));
  const directory = tb("Export directory checks", () => draw("directory"));
  controls.append(save, directory, tb("Reset history", () => {
    through.value = before;
    query.value = kind.value = "";
    order.value = "Publication";
    draw();
  }));
  function stack(head, ...lines) {
    const cell = tn("div");
    cell.append(tn("strong", head));
    for (const line of lines) cell.append(tn("br"), line);
    return cell;
  }
  function draw(download) {
    output.replaceChildren();
    save.disabled = directory.disabled = true;
    let events, snapshots;
    try {
      if (report.as_of !== before) throw Error("Reopen the model after the report changes.");
      ({events, snapshots} = lifecycleSelection(before, through.value, query.value, kind.value, order.value));
    } catch (error) {
      status.textContent = error.message;
      return;
    }
    if (!events.length) {
      status.textContent = "No selected disclosures match these filters.";
      return;
    }
    const documents = new Set(events.map(r => r.source)).size;
    status.textContent = events.length + (events.length === 1 ? " event" : " events") + " · " +
      documents + (documents === 1 ? " SEC document" : " SEC documents") + " · " +
      (order.value === "Publication" ? "Earliest publication first" : "Earliest event first, undated last");
    if (snapshots.length) {
      output.append(tn("h4", "Published directory checks"));
      for (const s of snapshots) {
        const entry = s.symbol ? [s.symbol, s.name, s.venue].join(" · ") : s.status;
        output.append(tn("p", s.utc.slice(0, 10) + " · CIK " + s.cik + " · " + entry +
          " · Archive " + s.artifact, "val-note"));
      }
      output.append(tn("p", "A report can retain an older ticker or omit an issuer. Neither establishes a trading or delisting date.", "val-note"));
    }
    const table = terminalTable(["Public day", "Issuer at disclosure", "Event and date", "What the source says", "Evidence"],
      events.map(r => {
        const links = [documentLink(r.accession, r.source), documentLink("Index", r.index)];
        if (r.date_source !== r.index) links.push(documentLink("Date source", r.date_source));
        return [
          stack(r.published, r.filed ? "Filed " + r.filed : "Filing day unverified",
            r.accepted ? "Accepted " + r.accepted.slice(11) : "Acceptance time unverified", r.verification),
          stack(r.symbol || "No symbol stated", r.issuer, "CIK " + r.cik),
          stack(r.kind, r.status, r.event_date || "Date unstated", ...(r.venue ? [r.venue] : [])),
          r.description,
          stack(r.form, r.section, "Filer · " + r.filer + " · " + r.filer_cik, ...links)
        ];
      }));
    table.tabIndex = 0;
    table.setAttribute("role", "region");
    table.setAttribute("aria-label", "Corporate event evidence");
    output.append(table);
    save.disabled = false;
    directory.disabled = !snapshots.length;
    if (download === "events" || (download === "directory" && snapshots.length)) {
      const records = download === "events" ? events : snapshots;
      const fields = Object.keys(records[0]);
      terminalCSV([["report_before", "public_through", ...fields],
        ...records.map(r => [before, through.value, ...fields.map(key => r[key])])],
        "corporate-" + download + "-" + through.value + ".csv");
    }
  }
  panel.append(tn("summary", "Corporate events · distributions, mergers and listings"),
    tn("p", "Selected SEC disclosures across issuers. No import required. Search a ticker or name to follow its issuer CIK, or an exact accession for a single filing. This review leaves listings, prices and forecasts unchanged.", "val-note"),
    tn("p", "SEC evidence must be public before " + before + " and by the selected day. Directory checks use the report day. Acceptance times follow EDGAR. Same-day rows may lack a confirmed sequence.", "val-note"),
    controls, status, output);
  panel.ontoggle = () => { if (panel.open) draw(); };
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
