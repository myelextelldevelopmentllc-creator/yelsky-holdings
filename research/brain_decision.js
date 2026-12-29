// Decision support uses dated published observations and explicit analyst inputs.
let lastBrainDecision = null;
let brainModelSource = null;
function daysSince(date, asOf) {
  const current = Date.parse(asOf + "T00:00:00Z");
  const observed = Date.parse(date + "T00:00:00Z");
  return Number.isFinite(current) && Number.isFinite(observed)
    ? Math.round((current - observed) / 86400000) : Infinity;
}
function brainNewsTopic(item) {
  const text = [item.title, item.summary, item.authorized_article?.text?.slice(0, 2000)].filter(Boolean).join(" ");
  if (/\b(acquisition|merger|buyout|debt financing|share offering|buyback)\b/i.test(text)) return "Capital allocation";
  if (/\b(earnings|guidance|profit forecast|quarterly results)\b/i.test(text)) return "Earnings and guidance";
  if (/\b(lawsuit|litigation|regulator|FDA|court ruling)\b/i.test(text)) return "Regulatory or legal";
  return "Company update";
}
function brainNewsQuestion(item) {
  const topic = brainNewsTopic(item);
  if (topic === "Capital allocation") return "Check transaction terms, financing, dilution, debt and expected cash-flow effect in a primary filing.";
  if (topic === "Earnings and guidance") return "Compare the reported period with prior expectations, cash conversion and any revised guidance.";
  if (topic === "Regulatory or legal") return "Verify the primary order or filing and quantify possible costs, timing and downside scenarios.";
  return "Find the issuer filing or release and assess whether this changes the thesis or valuation inputs.";
}
function relevantBrainNews(row, snapshot, since) {
  if (!row) return [];
  return (snapshot.news?.items || [])
    .filter(item => (item.tickers || []).includes(row.ticker) && safeArticleLink(item) &&
      Number.isFinite(Date.parse(item.published_at_utc)) &&
      item.published_at_utc.slice(0, 10) <= snapshot.as_of &&
      (!since || item.published_at_utc > since))
    .sort((a, b) => b.published_at_utc.localeCompare(a.published_at_utc))
    .slice(0, 8);
}
function completedBrainOutcomes(notes) {
  return notes.filter(note => note.outcome?.status === "observed" &&
    note.outcome.verified === true &&
    Number.isFinite(note.cost_bps) && note.cost_bps >= 0 &&
    Number.isFinite(note.outcome.base_error_pct) &&
    note.evaluation?.state === "LONG_CANDIDATE");
}
function learnedBrainMargin(notes, requested) {
  const completed = completedBrainOutcomes(notes)
    .filter(note => Number.isFinite(note.evaluation?.margin) && Number.isFinite(note.outcome?.net_change_pct))
    .sort((a, b) => a.created_at_utc.localeCompare(b.created_at_utc));
  const rejected = notes.filter(note => ["NO_TRADE", "WATCHLIST"].includes(note.evaluation?.state) &&
    note.outcome?.status === "observed" && note.outcome.verified === true &&
    Number.isFinite(note.cost_bps) && Number.isFinite(note.outcome.net_change_pct));
  const pending = { value: requested, count: completed.length, rejected_count: rejected.length,
    adjustment: 0, validated: false };
  if (completed.length < 10 || rejected.length < 5) return pending;
  const split = Math.floor(completed.length / 2);
  const training = completed.slice(0, split);
  const holdout = completed.slice(split);
  const firstHoldoutDate = holdout[0].created_at_utc.slice(0, 10);
  if (training.some(note => !note.outcome.date || note.outcome.date >= firstHoldoutDate))
    return pending;
  const errors = training.map(note => Math.abs(note.outcome.base_error_pct)).sort((a, b) => a - b);
  const medianError = errors[Math.floor(errors.length / 2)];
  const adjustment = medianError >= 30 ? .1 : medianError >= 15 ? .05 : 0;
  if (!adjustment) return pending;
  const candidate = Math.max(requested, Math.min(.5, requested + adjustment));
  const losers = cutoff => holdout.filter(note => note.evaluation.margin >= cutoff && note.outcome.net_change_pct <= 0).length;
  const winners = cutoff => holdout.filter(note => note.evaluation.margin >= cutoff && note.outcome.net_change_pct > 0).length;
  const missedWinners = rejected.filter(note => note.outcome.net_change_pct > 0).length;
  if (losers(candidate) >= losers(requested) || winners(candidate) === 0 ||
      missedWinners > Math.floor(rejected.length / 2)) return pending;
  return { value: candidate, count: completed.length, adjustment: candidate - requested,
    validated: true, holdout_count: holdout.length, rejected_count: rejected.length,
    missed_winners: missedWinners };
}
function brainOutcome(note, row, snapshot) {
  const close = row?.market_price;
  const baseline = note.evaluation?.facts?.find(fact => fact.label === "Dated close");
  if (!note.review_date || !baseline?.date || !Number.isFinite(close?.close) || close.close <= 0 ||
      close.as_of < note.review_date || close.as_of <= baseline.date ||
      close.adjustment_policy !== baseline.adjustment_policy)
    return { status: "pending" };
  const base = note.evaluation?.assumptions?.base;
  if (!Number.isFinite(base) || base <= 0) return { status: "pending" };
  const change = 100 * (close.close - baseline.value) / baseline.value;
  const costBps = Number.isFinite(note.cost_bps) ? note.cost_bps : null;
  return { status: "observed", date: close.as_of, close: close.close,
    source: close.source, adjustment_policy: close.adjustment_policy,
    base_error_pct: 100 * (close.close - base) / base,
    change_pct: change,
    net_change_pct: costBps === null ? null : change - 2 * costBps / 100,
    snapshot_id: snapshot.snapshot_id };
}

function brainFinancialCalculations(row, inputs) {
  const price = row.market_price?.close;
  const cap = row.market_cap_usd;
  const annual = row.metrics || {};
  const trailing = row.trailing?.status === "available" ? row.trailing.free_cash_flow : null;
  const validCap = Number.isFinite(cap) && cap > 0 && !!row.market_cap_date;
  const ratio = (numerator, denominator) => Number.isFinite(numerator) &&
    Number.isFinite(denominator) && denominator > 0 ? numerator / denominator : null;
  return {
    baseUpside: ratio(inputs.base, price) === null ? null : inputs.base / price - 1,
    bearDownside: ratio(inputs.bear, price) === null ? null : inputs.bear / price - 1,
    maximumEntryPrice: Number.isFinite(inputs.base) && inputs.base > 0 &&
      Number.isFinite(inputs.minimumMargin) && inputs.minimumMargin >= 0 && inputs.minimumMargin <= 1
      ? inputs.base * (1 - inputs.minimumMargin) : null,
    annualFcfYield: validCap ? ratio(annual.free_cash_flow, cap) : null,
    trailingFcfYield: validCap ? ratio(trailing, cap) : null,
    earningsYield: validCap ? ratio(annual.net_income, cap) : null,
    operatingMargin: ratio(annual.operating_income, annual.revenue),
    capBasis: row.market_cap_provenance?.source || "Market-cap input",
    capDate: row.market_cap_date || null,
    annualPeriod: row.period_end || null,
    trailingPeriod: row.trailing?.period_end || null,
  };
}

function evaluateBrainEvidence(row, snapshot, inputs) {
  const gaps = [];
  if (!row) gaps.push("Select a company in Research terminal.");
  if (!Number.isFinite(daysSince(snapshot.as_of, inputs.today)) ||
      daysSince(snapshot.as_of, inputs.today) > 5 || daysSince(snapshot.as_of, inputs.today) < 0)
    gaps.push("The published research cutoff needs a current refresh.");
  if (!row) return { state: "INSUFFICIENT_EVIDENCE", gaps, facts: [], citations: [] };
  const price = row.market_price;
  if (!Number.isFinite(price?.close) || price.close <= 0 ||
      daysSince(price.as_of, inputs.today) > 5 || daysSince(price.as_of, inputs.today) < 0)
    gaps.push("A recent dated daily close is required.");
  if (!row.period_end || daysSince(row.period_end, snapshot.as_of) > 550 ||
      daysSince(row.period_end, snapshot.as_of) < 0)
    gaps.push("The selected annual SEC period needs review.");
  if (row.quarterly_filing?.status !== "available" ||
      daysSince(row.quarterly_filing.period_end, snapshot.as_of) > 200)
    gaps.push("A recent eligible 10-Q must be reviewed for intervening changes.");
  if (row.trailing?.status !== "available")
    gaps.push("Matching current and prior interim cash-flow periods are unavailable.");
  if (row.model?.model_type !== "operating_dcf")
    gaps.push("Review a suitable company-specific valuation model.");
  if (!Number.isFinite(row.metrics?.revenue) || !Number.isFinite(row.metrics?.operating_income) ||
      !Number.isFinite(row.metrics?.free_cash_flow))
    gaps.push("Annual revenue, operating income and free cash flow are required.");
  if (!Number.isFinite(inputs.base) || inputs.base <= 0 ||
      !Number.isFinite(inputs.bear) || inputs.bear < 0 || inputs.bear > inputs.base)
    gaps.push("Enter valid base and bear values per share with bear no higher than base.");
  if (!Number.isFinite(inputs.minimumMargin) || inputs.minimumMargin < 0 || inputs.minimumMargin > 1)
    gaps.push("Set a minimum margin between 0% and 100%.");
  if (!inputs.balanceVerified) gaps.push("Review current debt, cash and diluted valuation shares.");
  if (!inputs.riskVerified) gaps.push("Review downside, liquidity and the opposing thesis.");
  if (!inputs.thesis) gaps.push("Write a thesis and counter thesis.");
  if (!inputs.citations.length) gaps.push("Cite a relevant research passage.");
  if (!inputs.newsReviewed) gaps.push("Review dated ticker news and original publisher sources.");
  if (inputs.news.some(item => item.published_at_utc > (inputs.lastReviewUtc || "")) &&
      !inputs.newsReviewed) gaps.push("New ticker headlines require review.");
  const facts = [
    { label: "Financial cutoff", value: snapshot.as_of },
    { label: "Annual SEC source accessions", value: [...new Set(Object.values(row.evidence || {}).map(item => item.accession).filter(Boolean))].join(", ") || null },
    { label: "Latest 10-Q accession", value: row.quarterly_filing?.accession || null },
    { label: "Annual period", value: row.period_end || null },
    { label: "10-Q period", value: row.quarterly_filing?.period_end || null },
    { label: "Dated close", value: price?.close ?? null, date: price?.as_of || null,
      source: price?.source || null, adjustment_policy: price?.adjustment_policy || null },
    { label: "Annual free cash flow", value: row.metrics?.free_cash_flow ?? null },
    { label: "Trailing free cash flow", value: row.trailing?.status === "available" ? row.trailing.free_cash_flow : null,
      date: row.trailing?.period_end || null },
  ];
  const priceValue = price?.close;
  const margin = Number.isFinite(priceValue) && priceValue > 0 && Number.isFinite(inputs.base)
    ? 1 - priceValue / inputs.base : null;
  const bearLoss = Number.isFinite(priceValue) && priceValue > 0 && Number.isFinite(inputs.bear)
    ? inputs.bear / priceValue - 1 : null;
  let state = "INSUFFICIENT_EVIDENCE";
  if (!gaps.length) {
    if (inputs.base <= priceValue) state = "NO_TRADE";
    else if (row.trailing.free_cash_flow <= 0 || row.metrics.free_cash_flow <= 0)
      state = "WATCHLIST";
    else if (margin >= inputs.minimumMargin) state = "LONG_CANDIDATE";
    else state = "WATCHLIST";
  }
  return { state, gaps, facts, margin, bearLoss,
    model_source: inputs.modelSource || null,
    calculations: brainFinancialCalculations(row, inputs), citations: inputs.citations,
    assumptions: { base: inputs.base, bear: inputs.bear, minimum_margin: inputs.minimumMargin,
      balance_reviewed: inputs.balanceVerified, risk_reviewed: inputs.riskVerified,
      news_reviewed_at: inputs.newsReviewed ? new Date().toISOString() : null },
    news: inputs.news.map(item => ({ title: item.title, publisher: item.publisher,
      research_topic: brainNewsTopic(item), review_question: brainNewsQuestion(item),
      published_at_utc: item.published_at_utc, url: safeArticleLink(item),
      summary: item.summary || null })),
    ticker: row.ticker, snapshot_id: snapshot.snapshot_id, evaluated_at_utc: new Date().toISOString() };
}
function renderBrainDecision(result) {
  const host = $("brain-evaluation-result");
  host.replaceChildren();
  host.append(tn("h4", result.state.replaceAll("_", " ")));
  if (result.model_source)
    host.append(tn("p", "Scenario source: " + result.model_source.method + " · snapshot " +
      result.model_source.snapshot_id + " · annual period " + result.model_source.annual_period +
      ". Bear and base values were transferred from the editable model; review its debt and diluted-share inputs.", "val-note"));
  if (result.margin !== null && Number.isFinite(result.margin))
    host.append(tn("p", "Base margin at dated close: " + (result.margin * 100).toFixed(1) + "%"));
  if (result.bearLoss !== null && Number.isFinite(result.bearLoss))
    host.append(tn("p", "Bear scenario change from dated close: " + (result.bearLoss * 100).toFixed(1) + "%"));
  if (result.calculations) {
    const c = result.calculations;
    const showPct = value => Number.isFinite(value) ? (value * 100).toFixed(1) + "%" : "Unavailable";
    const showPrice = value => Number.isFinite(value) ? "$" + value.toFixed(2) : "Unavailable";
    const math = tn("details");
    math.open = true;
    math.append(tn("summary", "Company and scenario calculations"),
      tn("p", "Base upside: " + showPct(c.baseUpside) + " · bear change: " + showPct(c.bearDownside), "val-note"),
      tn("p", "Highest entry price for requested base margin: " + showPrice(c.maximumEntryPrice), "val-note"),
      tn("p", "Annual FCF yield: " + showPct(c.annualFcfYield) + " · trailing FCF yield: " + showPct(c.trailingFcfYield), "val-note"),
      tn("p", "Annual earnings yield: " + showPct(c.earningsYield) + " · operating margin: " + showPct(c.operatingMargin), "val-note"),
      tn("p", "Market cap: " + c.capBasis + " · " + (c.capDate || "date unavailable") +
        ". Annual period " + (c.annualPeriod || "unavailable") + "; trailing period " +
        (c.trailingPeriod || "unavailable") + ". Yields inherit market-cap and accounting limitations.", "val-note"));
    host.append(math);
  }
  const facts = tn("details");
  facts.append(tn("summary", "Dated facts and sources"));
  for (const fact of result.facts) facts.append(tn("p", fact.label + ": " +
    (fact.value ?? "Unavailable") + (fact.date ? " · " + fact.date : "") +
    (fact.source ? " · " + fact.source : ""), "val-note"));
  host.append(facts);
  if (result.gaps.length) {
    host.append(tn("h5", "Evidence required"));
    const list = tn("ul");
    for (const gap of result.gaps) list.append(tn("li", gap));
    host.append(list);
  }
  if (result.news?.length) {
    const news = tn("details");
    news.append(tn("summary", "Dated company news reviewed · " + result.news.length));
    for (const item of result.news) {
      const article = tn("article", undefined, "brain-news-item");
      article.append(tn("strong", item.title), tn("p", item.summary || "Provider summary unavailable", "val-note"),
        tn("small", item.publisher + " · " + item.published_at_utc, "val-note"));
      const link = tn("a", "Publisher source ↗");
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      article.append(link);
      news.append(article);
    }
    host.append(news);
  }
  if (result.citations.length) {
    const citations = tn("details");
    citations.append(tn("summary", "Research citations"));
    for (const source of result.citations) citations.append(tn("p", source, "val-note"));
    host.append(citations);
  }
  host.append(tn("p", "Research classification for human review. Confirm source pages and current prices before acting.", "val-note"));
}
function brainEvaluationInputs() {
  const row = terminalState.selected;
  const requested = $("brain-margin").value.trim() ? Number($("brain-margin").value) / 100 : NaN;
  const learned = learnedBrainMargin(readBrainNotes(), requested);
  enforceBrainEligibility();
  const citations = brainPassages.filter(p => brainCitations.has(p.chunk_id)).map(brainCitation);
  return {
    today: new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York" }).format(new Date()),
    base: $("brain-base-value").value.trim() ? Number($("brain-base-value").value) : NaN,
    bear: $("brain-bear-value").value.trim() ? Number($("brain-bear-value").value) : NaN,
    minimumMargin: learned.value,
    balanceVerified: $("brain-balance-verified").checked,
    riskVerified: $("brain-risk-verified").checked,
    thesis: $("brain-thesis").value.trim(), citations,
    newsReviewed: $("brain-news-reviewed").checked,
    news: relevantBrainNews(row, report),
    lastReviewUtc: null,
    modelSource: brainModelSource?.ticker === row?.ticker &&
      brainModelSource.snapshot_id === report.snapshot_id &&
      brainModelSource.base === Number($("brain-base-value").value) &&
      brainModelSource.bear === Number($("brain-bear-value").value)
      ? brainModelSource : null,
  };
}
$("brain-evaluate").onclick = () => {
  const result = evaluateBrainEvidence(terminalState.selected, report, brainEvaluationInputs());
  lastBrainDecision = result;
  renderBrainDecision(result);
  $("brain-decision").value = result.state;
  renderBrainLearning();
};

for (const id of ["brain-base-value", "brain-bear-value", "brain-margin", "brain-balance-verified", "brain-risk-verified", "brain-news-reviewed", "brain-thesis"]) {
  $(id).addEventListener("input", () => {
    lastBrainDecision = null;
    if (id === "brain-base-value" || id === "brain-bear-value") brainModelSource = null;
  });
}

// Only public filing fields enter the tearsheet. A filing form is a review
// signal, never evidence that a transaction closed or a forecast changed.
function decisionReport(row, snapshot) {
  const day = d => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
  const cutoff = snapshot?.as_of;
  const identity = v => (typeof v === "string" || Number.isSafeInteger(v)) &&
    /^\d{1,10}$/.test(v) && Number(v) ? String(v).padStart(10, "0") : null;
  const cik = identity(row?.cik);
  if (!snapshot?.sec_issuers || !day(cutoff) || !cik ||
      typeof snapshot.snapshot_id !== "string" || !snapshot.snapshot_id.trim()) return null;
  // The accession prefix can be a filing agent. Bind the index to the issuer
  // and check the supplied evidence before constructing a public citation.
  const source = (period, filed, receipt, share = false) => {
    const accession = receipt?.accession;
    if (!day(period) || !day(filed) || filed < period || filed >= cutoff ||
        typeof accession !== "string" || !/^\d{10}-\d{2}-\d{6}$/.test(accession) ||
        !Number(accession.slice(0,10)) || !Number(accession.slice(-6)) ||
        accession.slice(11,13) !== filed.slice(2,4) ||
        (receipt.cik !== undefined && identity(receipt.cik) !== cik) ||
        (typeof filingIdentity === "function" && !filingIdentity(row, receipt))) return null;
    const url = "https://www.sec.gov/Archives/edgar/data/" + Number(cik) + "/" +
      accession.replaceAll("-", "") + "/" + accession + "-index.htm";
    // A missing or unsuitable share-count link leaves the count unlinked.
    const references = share ? [receipt.source_url] : [receipt.source_url,receipt.filing_url];
    return references.every(v => v === undefined || v === url || v === url + "l") ? url : null;
  };
  // Reuse the statement reader's issuer, unit, duration, presentation and
  // amendment checks. Never substitute a similarly named historical value.
  let reviewed = null;
  if (typeof annualReceipts === "function") {
    reviewed = new Map();
    try {
      const current = packet => annualReceipts(packet, cutoff).find(entry => entry.period === row.period_end);
      const year = current(row);
      // A history receipt cannot override exclusions or different fiscal
      // starts on the summary used by this screen.
      const summary = row.history?.length ? current({...row, history:undefined}) : year;
      for (const line of year?.lines || []) {
        if (!line.comparable) continue;
        const other = summary?.lines.find(item => item.key === line.key);
        if (other?.comparable && (other.start == null || line.start == null || other.start === line.start) &&
            (other.form == null || line.form == null || other.form === line.form))
          reviewed.set(line.key, line);
      }
    } catch {
      // Bad history cannot authorize a summary. Other independent sections
      // (quarterly filings, share counts and events) can still be reviewed.
      reviewed.clear();
    }
  }
  function annual(key, proof, value) {
    if (!reviewed) {
      // Older standalone reports carried only the three receipt fields.
      return Object.keys(proof).every(k => ["tag","filed","accession"].includes(k));
    }
    const line = reviewed.get(key);
    return line?.value === value && line.tag === proof.tag && line.filed === proof.filed &&
      line.accession === proof.accession && (proof.value === undefined || proof.value === value) &&
      (proof.end === undefined || proof.end === row.period_end) &&
      (proof.form === undefined || proof.form === line.form) &&
      (proof.start === undefined || proof.start === line.start) &&
      (proof.currency === undefined || proof.currency === "USD") &&
      (proof.unit === undefined || proof.unit === "USD") &&
      (proof.taxonomy === undefined || proof.taxonomy === "us-gaap");
  }
  const facts = [], events = [];
  const metrics = {
    revenue:"Revenue", gross_profit:"Gross profit", operating_income:"Operating income",
    net_income:"Net income", operating_cash:"Operating cash flow", capex:"Capital expenditures",
    assets:"Assets", liabilities:"Liabilities", equity:"Equity", cash:"Cash"
  };
  for (const [key, label] of Object.entries(metrics)) {
    const proof = row.evidence?.[key], value = row.metrics?.[key];
    const url = source(row.period_end, proof?.filed, proof);
    if (!url || !Number.isFinite(value) || !annual(key, proof, value) || !/^[a-zA-Z][\w.-]*$/.test(proof.tag) ||
        typeof proof.tag !== "string") continue;
    facts.push([label, value, "USD", row.period_end, proof.filed, proof.tag, proof.accession, url]);
  }
  const count = facts.length;
  const cap = row.reported_shares ?? (row.market_cap_provenance?.estimated === true && row.market_cap_provenance);
  const index = source(cap?.shares_date, cap?.shares_filed, cap, true);
  if (index && Number.isSafeInteger(cap.shares) && cap.shares > 0 && cap.shares <= 1e13 &&
      (cap.unit === undefined || cap.unit === "shares") &&
      (typeof shareReceiptMatches !== "function" || shareReceiptMatches(row,cap))) {
    const link = [index, index + "l"].includes(cap.filing_url) ? cap.filing_url : "";
    facts.push(["Common outstanding", cap.shares, "Shares", cap.shares_date,
      cap.shares_filed, "Issuer count", cap.accession, link]);
  }
  const rules = new Map([
    ["8-K", "Current report · identify the item and check exhibits for financial impact."],
    ["SC 13D", "Ownership disclosure · check the reporting party, stake and purpose."],
    ["S-4", "Registration · check proposed consideration, dilution and closing conditions."],
    ["DEFM14A", "Merger proxy · verify voting terms, approvals and conditions."],
    ["13E-3", "Going-private disclosure · check conflicts, consideration and fairness."],
    ["425", "Transaction communication · verify terms against the registration or proxy."]
  ]);
  const q = row.quarterly_filing;
  if (q?.status === "available" && ["10-Q", "10-Q/A"].includes(q.form) &&
      (typeof quarterSource !== "function" || q.cik !== undefined || quarterSource(row,q))) {
    const url = source(q.period_end, q.filed, q);
    if (url) events.push([q.filed, q.form, "Quarter ended " + q.period_end +
      " · review liquidity and changes to risk factors.", q.accession, url]);
  }
  const signals = [], seen = new Set(events.map(e => e[3]));
  for (const item of Array.isArray(row.event_evidence) ? row.event_evidence : []) {
    if (typeof item?.form !== "string") continue;
    const { form, filing_date: filed, accession } = item;
    const signal = rules.get(form.replace(/\/A$/, ""));
    const url = source(filed, filed, item);
    if (!url || !signal || seen.has(accession) || daysSince(filed, cutoff) > 90) continue;
    seen.add(accession);
    signals.push([filed, form, (form.endsWith("/A") ? "Amendment · compare prior version. " : "") +
      signal, accession, url]);
  }
  const newest = (a,b) => b[0].localeCompare(a[0]) || b[3].localeCompare(a[3]);
  events.push(...signals.sort(newest).slice(0,10));
  events.sort(newest);
  const clean = text => typeof text === "string" ? text.replace(/[\x00-\x1f]/g, " ").trim() : "";
  const title = [clean(row.ticker), clean(row.name), "CIK " + cik].filter(Boolean).join(" · ");
  const coverage = count + "/10 annual USD fields with receipts. Up to 10 selected event filings in 90 days" +
    " plus the latest available quarterly report. Review prompts are based on form type only.";
  return { cik, title, cutoff, snapshot: snapshot.snapshot_id, coverage, facts, count, events };
}

function decisionReportSheets(data) {
  const meta = ["Issuer", "Filed before", "Snapshot", "Coverage"];
  const values = [data.title, data.cutoff, data.snapshot, data.coverage];
  const section = (title, headers, rows) => ({
    title, headers: [...headers, ...meta], rows: rows.map(row => [...row, ...values])
  });
  return [
    section("SEC receipts", ["Measure", "Value", "Unit", "Period end or observed", "Filed",
      "Tag or basis", "Accession", "SEC index"], data.facts),
    section("Filing review", ["Filed", "Form", "Review prompt", "Accession", "SEC index"], data.events)
  ];
}

function printDecisionReport(body) {
  // Separate document so private research inputs and notes cannot enter the PDF.
  const view = window.open("about:blank", "_blank");
  if (!view) return false;
  view.opener = null;
  const doc = view.document;
  doc.title = "YELSKY SEC research";
  doc.head.append(tn("style", `
    @page { size: landscape; margin: 12mm }
    body { font: 10pt sans-serif; overflow-wrap: anywhere }
    table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums }
    th, td { border-bottom: 1px solid #829CB4; padding: 3px; text-align: left }
    tr { break-inside: avoid } h3, h4 { break-after: avoid }
    a { color: inherit }
  `));
  doc.body.append(body.cloneNode(true));
  view.focus();
  view.print();
  return true;
}

function reportMatches(rows, text) {
  const query = text.trim().toLowerCase();
  if (!query) return {rows:[], choose:false};
  const isCik = /^\d{1,10}$/.test(query) && Number(query) > 0;
  const exact = [], other = [];
  for (const row of rows) {
    const ticker = String(row.ticker).toLowerCase();
    if (query && (ticker === query || (isCik && Number(query) === Number(row.cik)))) exact.push(row);
    else if ((ticker + " " + row.name + " " + row.cik).toLowerCase().includes(query)) other.push(row);
  }
  return {rows:exact.concat(other), choose:exact.length > 1 || (!exact.length && other.length > 1)};
}

function initDecisionReport() {
  const company = $("brain-company"), status = $("brain-status");
  if (!company || !status || !report.sec_issuers) return;
  const panel = tn("section", undefined, "health-section");
  panel.id = "decision-report";
  const controls = tn("div", undefined, "monitor-controls");
  const search = tn("input"), pick = tn("select"), result = tn("div");
  search.type = "search";
  search.placeholder = "Ticker, issuer or CIK";
  search.setAttribute("aria-label", "Search SEC reports");
  pick.setAttribute("aria-label", "Matching SEC issuer");
  let matches = [], pending = false, opened = null;
  function filter() {
    const found = reportMatches(report.rows, search.value);
    matches = found.rows;
    pick.replaceChildren(...matches.map(row => new Option(row.ticker + " · " + row.name + " · " + row.cik)));
    if (!matches.length) pick.add(new Option(search.value.trim() ? "No matching issuer" : "Search by ticker, issuer or CIK"));
    if (found.choose) pick.selectedIndex = -1;
    pick.disabled = !matches.length;
    open.disabled = !matches[pick.selectedIndex];
    choiceHint.textContent = found.choose ? "Choose a matching issuer." : "";
  }
  const choiceHint = tn("span", "", "val-note");
  choiceHint.setAttribute("role", "status");
  pick.onchange = () => {
    pending = true;
    result.replaceChildren();
    open.disabled = !matches[pick.selectedIndex];
    choiceHint.textContent = "";
  };
  const open = tb("Open issuer report", () => {
    const row = matches[pick.selectedIndex];
    if (row) {
      pending = false;
      opened = row;
      terminalSelect(row);
      draw();
    }
  });
  search.oninput = () => {
    filter();
    pending = !!search.value.trim();
    draw();
  };
  search.onkeydown = event => {
    if (event.key === "Enter") { event.preventDefault(); open.click(); }
  };
  controls.append(tn("h3", "SEC research · issuer tearsheet"), search, pick, open, choiceHint);
  panel.append(controls, result);
  status.before(panel);
  mountNtrsCitations(status);
  if (status.textContent.startsWith("Import a research index to begin."))
    status.textContent = "Private library search is optional. The SEC report uses published filings.";
  function draw() {
    result.replaceChildren();
    // Returning to Brain refreshes the linked company asynchronously. A
    // pending or unmatched query must never restore the previous download.
    if (pending) return;
    if (opened && opened !== terminalState.selected) {
      search.value = "";
      opened = null;
      filter();
    }
    const data = decisionReport(terminalState.selected, report);
    if (!data) {
      result.append(tn("p", "Choose an issuer to inspect published filings. No import required.", "val-note"));
      return;
    }
    const body = tn("article"), files = decisionReportSheets(data);
    body.append(tn("h3", data.title), tn("p", "SEC EDGAR · filed before " + data.cutoff +
      " · Snapshot " + data.snapshot, "val-note"), tn("p", data.coverage, "val-note"));
    function source(accession, url) {
      if (!url) return accession;
      const a = tn("a", accession + " ↗");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      return a;
    }
    body.append(tn("h4", "Catalysts to review · filing dates"));
    if (data.events.length) {
      body.append(terminalTable(["Filed", "Form", "Review prompt", "SEC index"],
        data.events.map(([date, form, signal, id, url]) => [date, form, signal, source(id, url)])));
    } else body.append(tn("p", "No eligible event or quarterly filing in this snapshot.", "val-note"));
    body.append(tn("h4", "Annual financials and reported shares"));
    if (data.facts.length) {
      body.append(terminalTable(["Measure", "Value", "Unit", "Period / observed", "Filed", "Tag or basis", "SEC index"],
        data.facts.map(([name, value, unit, period, filed, tag, id, url]) =>
          [name, value.toLocaleString("en-US", {maximumFractionDigits: 15}), unit, period, filed, tag, source(id, url)])));
    } else body.append(tn("p", "No verified annual receipts or reported share count.", "val-note"));
    const actions = tn("div", undefined, "monitor-controls");
    const base = "SEC-" + data.cik + "-" + data.cutoff;
    const hint = tn("span", "", "val-note");
    if (data.facts.length || data.events.length) {
      actions.append(tb("Report CSV", () => {
        const rows = files.flatMap(f => f.rows.length ? [f.headers, ...f.rows, []] : []);
        terminalCSV(rows, base + ".csv");
      }));
      actions.append(tb("Report XLSX", () => {
        const tabs = files.filter(file => file.rows.length).map(file => ({
          ...file,
          units: file === files[0] ? "USD in dollars. Shares in individual units." : "SEC filing dates and event types.",
          note: data.coverage
        }));
        saveDownload(financialWorkbook(tabs, "SEC " + data.cik, data.cutoff, true),
          base + "-report.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      }));
      if (data.count) actions.append(tb("Annual XLSX", () => {
        const annual = {...files[0], rows: files[0].rows.slice(0, data.count)};
        saveDownload(financialWorkbook([annual], "SEC " + data.cik, data.cutoff, true),
          base + "-annual.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      }));
      actions.append(tb("Print report / PDF", () => {
        hint.textContent = printDecisionReport(body) ? "" : "Allow a new window to print this report.";
      }), hint);
    }
    result.append(actions, body);
  }
  new MutationObserver(draw).observe(company, {childList:true});
  filter();
  draw();
}

// Public NTRS bibliography only. No library input, automatic requests or media.
const ntrsCitations=[
  ["20210010806","Drought: The Dust Bowl","Benjamin I Cook","Reprint","2019-07-31","2021-03-02"],
  ["20190032268","H53E: Remote Sensing Applications for Water Resources Management, Including Droughts, Floods, and Associated Water Cycle Extremes I","John D. Bolten","Abstract","2018-12-10","2019-10-25"],
  ["20150003561","Remote Sensing Technologies Mitigate Drought",null,"Other","2015-01-01","2015-03-26"],
  ["20150003544","Water Mapping Technology Rebuilds Lives in Arid Regions",null,"Other","2015-01-01","2015-03-26"],
  ["20120009908","Satellite Gravimetry Applied to Drought Monitoring","Matthew Rodell","Book chapter","2010-06-28","2013-08-25"],
  ["20100003168","Solutions Network Formulation Report. Visible/Infrared Imager/Radiometer Suite and Advanced Microwave Scanning Radiometer Data Products for National Drought Monitor Decision Support","Leland Estep","Other","2007-02-01","2013-08-25"],
  ["19800007223","Application of LANDSAT digital data for monitoring drought","D. R. Thompson and O. A. Wehmanen","Conference paper","1979-07-01","2013-08-10"],
  ["19780022696","Monitoring corn and soybean crop development by remote sensing techniques","C. J. Tucker, J. H. Elgin Jr. and J. E. Mcmurtrey III","Technical memorandum","1978-08-01","2013-09-03"]
].map(([id,title,creator,type,published,acquired])=>({
  id,title,creator,type,published,acquired,url:"https://ntrs.nasa.gov/citations/"+id,
  rights:"Work of the US Gov. Public Use Permitted."
}));

function findNtrsCitations(through, query="", type="") {
  if(typeof through!=="string" || !/^\d{4}-\d\d-\d\d$/.test(through) ||
     !Number.isFinite(Date.parse(through)) || new Date(through).toISOString().slice(0,10)!==through)
    throw Error("Choose a valid catalog date.");
  const terms=query.trim().toLowerCase().split(/\s+/);
  return ntrsCitations.filter(item=>{
    if(item.acquired>through || item.published>through || (type && item.type!==type)) return false;
    const haystack=[item.id,item.title,item.creator,item.type,item.published].join(" ").toLowerCase();
    return terms.every(term=>haystack.includes(term));
  });
}

function mountNtrsCitations(anchor) {
  const panel=tn("details",undefined,"health-section"), bar=tn("div",undefined,"monitor-controls");
  panel.id="ntrs-citations";
  const query=tn("input"), type=tn("select"), date=tn("input");
  query.type="search";
  query.maxLength=160;
  type.add(new Option("All types",""));
  for(const value of [...new Set(ntrsCitations.map(item=>item.type))].sort()) type.add(new Option(value,value));
  date.type="date";
  date.value=date.max=report.as_of;
  for(const [title,input] of [["NTRS ID or keywords",query],["Document type",type],["Catalog through",date]]) {
    const label=tn("label",title+" ");
    label.append(input);
    bar.append(label);
  }
  const status=tn("p","","val-note"), result=tn("div");
  status.setAttribute("role","status");
  function draw() {
    result.replaceChildren();
    if(!date.value || !date.validity.valid || date.value>report.as_of) {
      status.textContent="Choose a date through "+report.as_of+".";
      return;
    }
    const hits=findNtrsCitations(date.value,query.value,type.value);
    status.textContent=hits.length+" matching citations · Selected NASA Technical Reports Server records. "+
      "Both publication and catalog acquisition must fall on or before the selected date. "+
      "Rights refer to the cited records. Check the source before reusing any media.";
    if(!hits.length) return;
    result.append(terminalTable(["NASA NTRS","Title and attribution","Type","Published","Acquired","NTRS rights"],hits.map(item=>{
      const link=tn("a",item.id+" ↗");
      link.href=item.url;
      link.target="_blank";
      link.rel="noopener noreferrer";
      const citation=tn("div",item.title);
      citation.style.whiteSpace="normal";
      citation.style.maxWidth="38em";
      citation.append(tn("div",item.creator || "NASA Spinoff 2015 · author unlisted","val-note"));
      return [link,citation,item.type,item.published,item.acquired,item.rights];
    })));
  }
  bar.append(tb("Reset citations",()=>{query.value=type.value="";date.value=report.as_of;draw();}));
  bar.addEventListener("input",draw);
  panel.append(tn("summary","NASA research · water and agriculture"),bar,status,result);
  anchor.before(panel);
  draw();
}

if (typeof document !== "undefined") initDecisionReport();
