// Broad-market questions use the full private index for retrieval and a dated public snapshot.
let marketQuestionSources = [];
function marketQuestionPassages(question, passages, limit = 8) {
  const terms = [...new Set(brainTokens(question))];
  if (/crash|sell.?off|bear market|recession/i.test(question))
    terms.push('drawdown', 'credit', 'liquidity', 'volatility', 'breadth', 'recession');
  const scored = passages.filter(passage => !/^user_uploads\/(?:0[0-6]_|YELSKY_master|BRAIN_MANIFEST|manifest\.json|documents\.jsonl)/i.test(passage.source_path)).map(passage => {
    const title = passage.title.toLowerCase(), body = passage.text.toLowerCase();
    const score = terms.reduce((total, term) => total +
      (body.includes(term) ? 1 : 0) + (title.includes(term) ? 3 : 0), 0);
    return { passage, score };
  }).filter(item => item.score > 0).sort((a, b) =>
    b.score - a.score || a.passage.chunk_id.localeCompare(b.passage.chunk_id));
  const counts = new Map(), selected = [];
  for (const item of scored) {
    const id = item.passage.document_id;
    if ((counts.get(id) || 0) >= 2) continue;
    counts.set(id, (counts.get(id) || 0) + 1);
    selected.push(item.passage);
    if (selected.length === limit) break;
  }
  return selected;
}
// Older reports retain their original evidence packet. Recheck the report
// identity and public dates before displaying any numbers or publisher links.
function marketQuestionEvidence(report) {
  const packet=report?.market_evidence, cutoff=report?.as_of;
  const day=value=>typeof value==="string" && value>="0001-01-01" && /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
  const unavailable={benchmarks:{},series:[],headlines:[],limits:["No matching dated market evidence for this report."]};
  if(!day(cutoff) || packet?.version!==1 || packet.as_of!==cutoff ||
      typeof report.snapshot_id!=="string" || !report.snapshot_id || packet.snapshot_id!==report.snapshot_id)
    return unavailable;
  const stamp=value=>{
    if(typeof value!=="string" || !day(value.slice(0,10)) ||
        !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value))
      return null;
    const instant=Date.parse(value);
    if(!Number.isFinite(instant)) return null;
    const utc=new Date(instant).toISOString();
    if(!day(utc.slice(0,10))) return null;
    // Date.parse drops microseconds. Keep the source fraction for comparisons.
    const fraction=(value.match(/\.(\d+)/)?.[1]||"").padEnd(6,"0");
    const text=utc.slice(0,19)+(fraction==="000000"?"":"."+fraction)+"Z";
    return {text,date:utc.slice(0,10),ms:instant,micros:Number(fraction.slice(3))};
  };
  const status=(feed,claimed)=>typeof feed?.status==="string" && feed.status!=="available"?feed.status:
    typeof claimed==="string"?claimed:"unavailable";
  let macro_status=status(report.macro,packet.macro_status);
  let news_status=status(report.news,packet.news_status);
  const observed=stamp(packet.macro_retrieved_at_utc), received=stamp(report.news?.retrieved_at_utc);
  if(macro_status==="available" && packet.macro_retrieved_at_utc!=null && (!observed || observed.date>cutoff))
    macro_status="unavailable";
  if(news_status==="available" && report.news?.retrieved_at_utc!=null) {
    if(!received) news_status="unavailable";
    else if(received.date>cutoff) news_status="after_cutoff";
  }
  const benchmarks={},series=[],headlines=[];
  for(const code of ["SPY","QQQ","DIA","IWM"]) {
    const quote=packet.benchmarks?.[code];
    if(day(quote?.as_of) && quote.as_of<=cutoff && Number.isFinite(quote.close) && quote.close>0)
      benchmarks[code]=quote;
  }
  const eligible=p=>day(p?.date) && p.date<=(observed?.date||cutoff) && Number.isFinite(p.value);
  if(macro_status==="available" && Array.isArray(packet.series)) for(const item of packet.series.slice(0,12)) {
    if(typeof item?.id!=="string" || !item.id.trim() || (item.status!=null && item.status!=="available") ||
        !eligible(item.latest)) continue;
    const window=["UNRATE","CPIAUCSL","FEDFUNDS","GDPC1"].includes(item.id)?90:30;
    const comparison=eligible(item.comparison) &&
      Date.parse(item.latest.date)-Date.parse(item.comparison.date)>=window*86400000?item.comparison:null;
    series.push({...item,status:"available",comparison});
  }
  if(news_status==="available" && Array.isArray(packet.headlines)) for(const item of packet.headlines) {
    const published=stamp(item?.published_at_utc);
    if(!published || published.date>cutoff || typeof item.title!=="string" || !item.title.trim()) continue;
    if(received) {
      const age=(received.ms-published.ms)*1000+received.micros-published.micros;
      if(age<0 || age>14*86400000000) continue;
    }
    headlines.push({...item,published_at_utc:published.text});
    if(headlines.length===6) break;
  }
  const limits=Array.isArray(packet.limits)?packet.limits.filter(s=>typeof s==="string").map(s=>
    /^(Only one dated close per broad-market ETF|Each covered ETF has one dated close|No dated ETF closes are available)/.test(s)?
      "No verified multi-day index return or drawdown is available.":s):[];
  return {as_of:cutoff,macro_status,news_status,benchmarks,series,headlines,limits};
}

function marketQuestionReview() {
  enforceBrainEligibility();
  const question = $('brain-market-question').value.trim();
  const host = $('brain-market-evidence'), status = $('brain-market-status');
  host.replaceChildren();
  if (!question) { status.textContent = 'Enter a market question first.'; return false; }
  const packet = marketQuestionEvidence(report);
  marketQuestionSources = marketQuestionPassages(question, brainPassages);
  status.textContent = 'Evidence review · snapshot ' + (packet.as_of || report.as_of) +
    ' · ' + marketQuestionSources.length + ' relevant Brain passages selected from ' +
    brainPassages.length + ' imported passages.';
  host.append(tn('h4', 'What the evidence can support'));
  if (/crash|sell.?off|bear market|recession/i.test(question))
    host.append(tn('p', 'Insufficient evidence to decide whether a market crash is beginning. Assessing a trend requires verified multi-day index returns, breadth, volatility and current primary releases.', 'val-alert'));
  else host.append(tn('p', 'These are dated observations and historical research leads. Hosted AI is disabled; verify these observations against original sources.', 'val-note'));
  host.append(tn('p', 'Macro feed: ' + (packet.macro_status || 'unavailable') +
    ' · News feed: ' + (packet.news_status || 'unavailable') +
    ' · Financial cutoff: ' + (packet.as_of || report.as_of), 'val-note'));
  const benchmark = packet.benchmarks || {};
  if (!Object.keys(benchmark).length)
    host.append(tn('p', 'No dated broad-market ETF closes available in this snapshot.', 'val-note'));
  for (const ticker of ['SPY', 'QQQ', 'DIA', 'IWM']) {
    const item = benchmark[ticker];
    if (Number.isFinite(item?.close))
      host.append(tn('p', ticker + ' · $' + item.close.toFixed(2) + ' close on ' + item.as_of +
        ' · ' + (item.source || 'source unavailable'), 'val-note'));
  }
  for (const item of packet.series || []) {
    const latest = item.latest, comparison = item.comparison;
    if (!Number.isFinite(latest?.value)) continue;
    const change = Number.isFinite(comparison?.value) ?
      ' · prior ' + comparison.value + ' on ' + comparison.date : ' · comparison unavailable';
    const line = tn('p', (item.label || item.id) + ' · ' + latest.value + ' (' + (item.units || 'units unavailable') + ') on ' +
      latest.date + change + ' · ' + item.status, 'val-note');
    if (/^[A-Z0-9_]+$/.test(item.id) && item.source === 'https://fred.stlouisfed.org/series/' + item.id) {
      const link = tn('a', 'FRED source ↗'); link.href = item.source;
      link.target = '_blank'; link.rel = 'noopener noreferrer'; line.append(' ', link);
    }
    host.append(line);
  }
  if ((packet.headlines || []).length) {
    host.append(tn('h4', 'Dated news leads'));
    for (const [index, item] of packet.headlines.entries()) {
      const line = tn('p', '[N' + (index + 1) + '] ' + item.title + ' · ' +
        item.published_at_utc + ' · ' + (item.summary || 'Summary unavailable'), 'val-note');
      const url = safeArticleLink(item);
      if (url) {
        const link = tn('a', 'Open publisher ↗'); link.href = url;
        link.target = '_blank'; link.rel = 'noopener noreferrer'; line.append(' ', link);
      }
      host.append(line);
    }
  }
  const gaps = tn('ul');
  for (const gap of packet.limits || []) gaps.append(tn('li', gap));
  host.append(tn('h4', 'Missing evidence'), gaps);
  if (marketQuestionSources.length) {
    host.append(tn('h4', 'Relevant Brain passages'));
    marketQuestionSources.forEach((source, index) =>
      host.append(tn('p', '[B' + (index + 1) + '] ' + brainCitation(source) + ' · ' +
        source.text.slice(0, 350), 'val-note')));
  } else host.append(tn('p', 'Import the private Brain index to add research passages.', 'val-note'));
  return true;
}
$('brain-market-sample').onclick = () => {
  $('brain-market-question').value = 'Is the stock market in the early stages of a crash?';
  marketQuestionReview();
};
$('brain-market-review').onclick = marketQuestionReview;
$('brain-market-ai').onclick = () => {
  if (!marketQuestionReview()) return;
  $('brain-market-answer').replaceChildren(tn('p',
    'Hosted AI disabled. The local evidence review above remains available; no question or private passage was sent.', 'val-note'));
  $('brain-market-status').textContent = 'Local evidence review only; no AI-generated conclusion.';
};

// The public filing screen has a fixed grammar. It never enters the passage
// search, private library or market-question path above.
const filingScreenMeasures = new Map([
  ["revenue", ["revenue", "Check revenue recognition and the treatment of discontinued operations."]],
  ["gross profit", ["gross_profit", "Check the cost of sales classification and exclusions."]],
  ["operating income", ["operating_income", "Review restructuring and other nonrecurring operating items."]],
  ["net income", ["net_income", "Check attribution, taxes and discontinued operations."]],
  ["operating cash flow", ["operating_cash", "Review working capital movements and cash flow classification."]],
  ["assets", ["assets", "Check consolidation scope, acquisitions and impairment charges."]],
  ["liabilities", ["liabilities", "Review lease obligations, maturities and contingencies."]],
  ["cash", ["cash", "Check cash equivalents and restrictions on use."]],
  ["equity", ["equity", "Check noncontrolling interests, issuance and buybacks."]]
]);

function parseFilingScreen(question) {
  const reject = () => { throw Error("Use a supported annual measure and an inclusive USD threshold."); };
  if (typeof question !== "string" || question.length > 240 || /[^a-zA-Z0-9 $.?-]/.test(question)) reject();
  const match = /^(?:(?:find|show|list) companies with|which companies have) (.+?)\??$/
    .exec(question.trim().toLowerCase().replace(/ +/g, " "));
  if (!match) reject();
  const clauses = match[1].split(" and ");
  if (clauses.length > 3) reject();
  const used = new Set();
  return clauses.map(clause => {
    const parts = /^([a-z ]+) at (least|most) (-?)\$?(0|[1-9]\d{0,15})(?:\.(\d{1,3}))?(?: (thousand|million|billion|trillion))?$/.exec(clause);
    if (!parts) reject();
    const [, label, direction, sign, whole, fraction = "", scale] = parts;
    if (!filingScreenMeasures.has(label) || used.has(label)) reject();
    used.add(label);
    // Expand exact decimal units before conversion so equality remains inclusive.
    const places = scale ? {thousand:3, million:6, billion:9, trillion:12}[scale] : 0;
    if (fraction.length > places) reject();
    const limit = Number(sign + whole + fraction.padEnd(places, "0"));
    if (!Number.isSafeInteger(limit)) reject();
    const [metric, check] = filingScreenMeasures.get(label);
    return {label, metric, check, limit, minimum:direction === "least"};
  });
}

function screenAnnualFilings(snapshot, question) {
  const rules = parseFilingScreen(question);
  const api = publishedSEC(snapshot);
  const byIssuer = new Map();
  for (const row of snapshot.rows) {
    if (typeof row?.cik !== "string" || !/^\d{1,10}$/.test(row.cik) || !Number(row.cik)) continue;
    const cik = row.cik.padStart(10, "0");
    if (!byIssuer.has(cik)) byIssuer.set(cik, []);
    byIssuer.get(cik).push(row);
  }
  const results = [];
  let missing = 0, conflicts = 0, outside = 0;
  for (const [cik, rows] of byIssuer) {
    // Count one issuer, never combine different periods or sources across listings.
    const first = rows[0];
    const checks = rules.map(rule => api.inspect(cik, rule.metric));
    if (checks.some(c => c.status === "conflict")) { conflicts++; continue; }
    const facts = checks.map(c => c.fact);
    if (facts.some(f => !f)) { missing++; continue; }
    const dates = new Set(facts.filter(f => f.basis === "annual").map(f => f.start));
    const forms = new Set(facts.map(f => f.form).filter(Boolean));
    if (dates.size > 1 || forms.size > 1 || facts.some(f => f.period !== facts[0].period ||
        f.filed !== facts[0].filed || f.accession !== facts[0].accession)) { conflicts++; continue; }
    if (rules.some(({minimum, limit}, i) => minimum ? facts[i].value < limit : facts[i].value > limit)) {
      outside++;
      continue;
    }
    const tickers = [...new Set(rows.map(r => r.ticker).filter(t => typeof t === "string" && t))].sort();
    results.push({cik, tickers:tickers.join(", "), name:first.name, period:first.period_end, facts});
  }
  results.sort((a,b) => a.cik.localeCompare(b.cik));
  return {rules, results, missing, conflicts, outside, invalidIdentifiers:api.invalidIdentifiers, total:api.count, cutoff:api.cutoffExclusive};
}

function initFilingScreen() {
  const panel = tn("section", undefined, "health-section");
  panel.id = "research-screen";
  const controls = tn("div", undefined, "monitor-controls");
  const input = tn("input"), status = tn("p", "", "val-note"), body = tn("div");
  const sample = "Find companies with revenue at least $1 billion and operating income at least $0";
  input.type = "text";
  input.size = 78;
  input.placeholder = sample;
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("aria-label", "Annual SEC screen");
  status.setAttribute("role", "status");
  const help = tn("details");
  help.append(tn("summary", "Supported questions and measures"),
    tn("p", "Start with “Find companies with” or “Which companies have”. Join up to three distinct measures with “and”. " +
      "Use “at least” or “at most” with whole USD, or up to three decimal places with thousand, million, billion or trillion. " +
      "Example — Which companies have cash at most $2.5 million and net income at least -$500000?", "val-note"),
    tn("p", "Annual measures · " + [...filingScreenMeasures.keys()].join(", "), "val-note"));
  const number = n => n.toLocaleString("en-US", {maximumFractionDigits:15});
  const criterion = rule => rule.label + (rule.minimum ? " ≥ " : " ≤ ") + number(rule.limit) + " USD";
  function clear() {
    status.textContent = "";
    body.replaceChildren();
  }
  function reset() { input.value = ""; clear(); }
  function run() {
    clear();
    let screen;
    try { screen = screenAnnualFilings(report, input.value); }
    catch {
      status.textContent = "Screen unavailable. Check the supported questions, units and published SEC snapshot.";
      return;
    }
    const {rules, results, total, missing, conflicts, outside, cutoff} = screen;
    status.textContent = rules.map(criterion).join(" AND ") + " · " + results.length + " of " + total +
      " issuers match · Excluded " + outside + " outside thresholds, " + missing +
      " missing eligible receipts, " + conflicts + " conflicting listings or filing periods." +
      (screen.invalidIdentifiers ? " Also excluded "+screen.invalidIdentifiers+" rows without a valid CIK." : "");
    if (!results.length) return;
    const plan = tn("section"), list = tn("div"), pager = tn("div", undefined, "monitor-controls");
    const step = 10;
    let offset = 0;
    function review(issuer) {
      plan.replaceChildren();
      const title = tn("h4", "Research plan · " + issuer.name + " · CIK " + issuer.cik);
      title.tabIndex = -1;
      plan.append(title, tn("p", "Period ended " + issuer.period + " · SEC EDGAR filings before " +
        cutoff + " · Verify each threshold in the indexed filing.", "val-note"));
      const evidence = issuer.facts.map((f,i) => {
        const link = tn("a", f.accession + " ↗");
        link.href = f.index;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        const period = f.basis === "instant" ? "As of " + f.period :
          (f.start ? f.start + " to " : "Start unknown · ended ") + f.period;
        return [criterion(rules[i]), number(f.value), period, f.tag, f.filed, link];
      });
      plan.append(terminalTable(["Test", "Reported USD", "Period", "SEC tag", "Filed", "Filing index"], evidence));
      const checks = rules.map(rule => rule.check);
      checks.push("Check for subsequent amendments and confirm the fiscal period before comparing issuers.");
      const progress = tn("span", "", "val-note"), fields = [];
      const update = () => {
        progress.textContent = fields.filter(el => el.checked).length + " / " + fields.length +
          " manual checks marked · cleared on plan change or close";
      };
      for (const check of checks) {
        const item = tn("label"), box = tn("input");
        box.type = "checkbox";
        box.onchange = update;
        fields.push(box);
        item.append(box, " " + check);
        const line = tn("div");
        line.append(item);
        plan.append(line);
      }
      update();
      plan.append(progress, tb("Close plan", () => plan.replaceChildren()));
      title.focus();
    }
    const range = tn("span");
    const prev = tb("Previous issuers", () => { offset -= step; page(); });
    const next = tb("Next issuers", () => { offset += step; page(); });
    pager.append(prev, range, next);
    function page() {
      plan.replaceChildren();
      const shown = results.slice(offset, offset + step);
      range.textContent = (offset + 1) + "–" + (offset + shown.length) + " of " + results.length + " · CIK order";
      prev.disabled = !offset;
      next.disabled = offset + step >= results.length;
      list.replaceChildren(terminalTable(["Research plan", "Issuer", "Period end", ...rules.map(r => r.label + " · USD")],
        shown.map(issuer => [
          tb("Plan · " + (issuer.tickers || issuer.cik), () => review(issuer)),
          issuer.name, issuer.period, ...issuer.facts.map(f => number(f.value))
        ])));
    }
    page();
    body.append(plan, pager, list);
  }
  controls.append(tn("h3", "Annual SEC screen"), input, tb("Screen issuers", run),
    tb("Run example", () => { input.value = sample; run(); }), tb("Clear screen", reset));
  panel.append(controls, tn("p", "SEC EDGAR · latest annual figures filed before " + report.as_of +
    " · USD · fiscal periods vary · local rules only · no private sources or saved queries", "val-note"),
    help, status, body);
  $("brain-status").before(panel);
  input.oninput = clear;
  input.onkeydown = event => {
    if (event.key === "Enter") { event.preventDefault(); run(); }
    if (event.key === "Escape") reset();
  };
  window.addEventListener("pagehide", reset);
}

if (typeof document !== "undefined" && report.sec_issuers) initFilingScreen();
