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
  if (report.sec_issuers) initAnnualDiagnostics();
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

// Input basis: annual USD SEC facts, newest first. Suppress missing measures,
// including incomplete scores. No cross-issuer fallback or implicit zeroes.
function annualDiagnostics(history,cutoff,issued,market,manufacturing) {
  const valid=d=>typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  const finite=Number.isFinite;
  if(!valid(cutoff) || !Array.isArray(history) || !history.length) throw Error("Annual facts unavailable.");
  const periods=history.slice(0,3);
  for (const [i,p] of periods.entries()) {
    if (!valid(p.period_end) || p.period_end>=cutoff || (i && p.period_end>=periods[i-1].period_end))
      throw Error("Check fiscal periods and cutoff.");
    if (i) {
      const gap=(Date.parse(periods[i-1].period_end)-Date.parse(p.period_end))/86400000;
      if (gap<345 || gap>385) {periods.length=i;break;}
    }
  }
  const evidence=[];
  function field(i,key) {
    const p=periods[i], proof=p?.evidence?.[key], value=p?.values?.[key];
    if (!finite(value) || !valid(proof?.filed) || proof.filed>=cutoff || proof.filed<p.period_end ||
        !proof.tag || !proof.accession) return null;
    evidence.push([p.period_end,key,value,proof.tag,proof.filed,proof.accession]);
    return value;
  }
  const ratio=(a,b)=>finite(a)&&finite(b)&&b>0&&finite(a/b)?a/b:null;
  const diff=(a,b)=>finite(a)&&finite(b)?a-b:null;
  const mean=(a,b)=>finite(a)&&finite(b)&&a>0&&b>0?(a+b)/2:null;
  const compare=(a,b)=>finite(a)&&finite(b)?a>b:null;
  const years=[0,1,2].map(i=>Object.fromEntries(["net_income","operating_cash","capex","revenue","gross_profit",
    "assets","equity","current_assets","current_liabilities","debt_noncurrent","liabilities",
    "interest_expense","operating_income","retained_earnings"].map(key=>[key,field(i,key)])));
  const [a,b,c]=years;
  const assets=mean(a.assets,b.assets), equity=mean(a.equity,b.equity);
  const margin=ratio(a.net_income,a.revenue), turnover=ratio(a.revenue,assets), leverage=ratio(assets,equity);
  const roe=[margin,turnover,leverage].every(finite)?margin*turnover*leverage:null;
  const current=r=>ratio(r.current_assets,r.current_liabilities);
  const wc=diff(a.current_assets,a.current_liabilities), accruals=ratio(diff(a.net_income,a.operating_cash),assets);
  const roa=ratio(a.net_income,b.assets);
  const flags=[
    ["Positive ROA",compare(roa,0)],["Positive operating cash",compare(a.operating_cash,0)],
    ["ROA improved",compare(roa,ratio(b.net_income,c.assets))],
    ["Cash exceeds income",compare(a.operating_cash,a.net_income)],
    ["Lower noncurrent debt / average assets",compare(ratio(b.debt_noncurrent,mean(b.assets,c.assets)),ratio(a.debt_noncurrent,assets))],
    ["Higher current ratio",compare(current(a),current(b))],
    ["No common equity issued",issued==="no"?true:issued==="yes"?false:null],
    ["Gross margin improved",compare(ratio(a.gross_profit,a.revenue),ratio(b.gross_profit,b.revenue))],
    ["Asset turnover improved",compare(ratio(a.revenue,b.assets),ratio(b.revenue,c.assets))]
  ];
  const score=flags.every(([,v])=>v!==null)?flags.filter(([,v])=>v).length:null;
  const zParts=[ratio(wc,a.assets),ratio(a.retained_earnings,a.assets),ratio(a.operating_income,a.assets),
    market>0?ratio(market,a.liabilities):null,ratio(a.revenue,a.assets)];
  const z=manufacturing && zParts.every(finite)?zParts.reduce((s,v,i)=>s+v*[1.2,1.4,3.3,.6,1][i],0):null;
  return {period:periods[0].period_end,flags,score,z,evidence,values:[
    ["Current ratio",current(a)],["Working capital · USD",wc],
    ["Operating income / interest",ratio(a.operating_income,a.interest_expense)],
    ["Accruals / average assets",accruals],["Net margin",margin],["Asset turnover",turnover],
    ["Equity multiplier",leverage],["DuPont ROE",roe]]};
}

// Compare adjacent annual USD observations, retaining each filing receipt.
// The published history contains the latest eligible version at report cutoff.
function annualCashChecks(history,cutoff,cik) {
  const valid=d=>typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  if (!valid(cutoff) || !/^\d{10}$/.test(cik) || !Number(cik) || !Array.isArray(history) ||
      !history.length) throw Error("Missing annual history or issuer.");
  const tags={
    revenue:["Revenues","RevenueFromContractWithCustomerExcludingAssessedTax","SalesRevenueNet"],
    net_income:["NetIncomeLoss"], operating_income:["OperatingIncomeLoss"], gross_profit:["GrossProfit"],
    operating_cash:["NetCashProvidedByUsedInOperatingActivities"],
    capex:["PaymentsToAcquirePropertyPlantAndEquipment"], assets:["Assets"],
    current_assets:["AssetsCurrent"], current_liabilities:["LiabilitiesCurrent"]};
  const metrics=[
    ["Revenue","USD",["revenue"],x=>x],
    ["Gross margin","%",["gross_profit","revenue"],(x,y)=>y>0?100*(x/y):null],
    ["Operating margin","%",["operating_income","revenue"],(x,y)=>y>0?100*(x/y):null],
    ["Operating cash","USD",["operating_cash"],x=>x],
    ["Capital expenditure","USD",["capex"],x=>x>=0?x:null],
    ["Free cash flow","USD",["operating_cash","capex"],(x,y)=>y>=0?x-y:null],
    ["Cash conversion","×",["operating_cash","net_income"],(x,y)=>y>0?x/y:null],
    ["Current ratio","×",["current_assets","current_liabilities"],(x,y)=>y>0?x/y:null],
    ["Working capital","USD",["current_assets","current_liabilities"],(x,y)=>x-y],
    ["Accruals / average assets","%",["net_income","operating_cash","assets","prior_assets"],
      (x,y,a,b)=>a>0 && b>0?100*((x-y)/(a/2+b/2)):null]];
  const years=history.slice(0,3);
  for(const [i,y] of years.entries()){
    if (!valid(y?.period_end) || y.period_end>=cutoff || (i && years[i-1].period_end<=y.period_end))
      throw Error("Invalid fiscal year order.");
    if(i){
      const span=(Date.parse(years[i-1].period_end)-Date.parse(y.period_end))/86400000;
      if(span<345 || span>385){ years.length=i;break; }
    }
  }
  function read(i,name){
    const prior=name==="prior_assets", key=prior?"assets":name;
    const y=years[i+Number(prior)], proof=y?.evidence?.[key], value=y?.values?.[key];
    if (!Number.isFinite(value) || !tags[key].includes(proof?.tag) || !valid(proof.filed) ||
        proof.filed<y.period_end || proof.filed>=cutoff || typeof proof.accession!=="string" ||
        !/^\d{10}-\d{2}-\d{6}$/.test(proof.accession) || !Number(proof.accession.slice(0,10)) ||
        !Number(proof.accession.slice(-6)) || (proof.unit!=null && proof.unit!=="USD") ||
        (proof.end!=null && proof.end!==y.period_end) ||
        (proof.cik!=null && String(proof.cik).padStart(10,"0")!==cik)) return null;
    return {value,tag:proof.tag,accession:proof.accession,filed:proof.filed,prior};
  }
  return metrics.map(([label,unit,keys,calc])=>{
    const cell=i=>{
      const inputs=keys.map(k=>read(i,k));
      if(inputs.some(x=>!x)) return {value:null,reason:"Missing or invalid receipt"};
      if(inputs.some(x=>!x.prior && (x.accession!==inputs[0].accession || x.filed!==inputs[0].filed)))
        return {value:null,reason:"Different filings"};
      const value=calc(...inputs.map(x=>x.value));
      return Number.isFinite(value)?{value,inputs}:{value:null,reason:"Check denominator, sign or range"};
    };
    const now=cell(0), prior=cell(1);
    let reason=now.reason || (!years[1]?"No adjacent year":prior.reason);
    if(!reason && now.inputs.some((x,i)=>x.tag!==prior.inputs[i].tag)) reason="Tag changed";
    if(!reason && unit==="USD" && prior.value<=0) reason="Nonpositive prior base";
    const change=reason?null:unit==="USD"?100*(now.value/prior.value-1):now.value-prior.value;
    if(!reason && !Number.isFinite(change)) reason="Outside numeric range";
    return {label,unit,now,prior,change:reason?null:change,reason:reason||""};
  });
}

function initAnnualDiagnostics() {
  const panel=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  panel.id="annual-diagnostics";
  const query=tn("input"), pick=tn("select"), issue=tn("select"), cap=tn("input"), output=tn("div");
  query.type="search";
  cap.type="number";
  cap.min="0";
  cap.step="any";
  issue.add(new Option("Unknown",""));
  issue.add(new Option("Yes","yes"));
  issue.add(new Option("No","no"));
  function add(label,input) {
    const field=tn("label",label);
    field.append(input);
    controls.append(field);
  }
  add("Ticker or CIK ",query);
  add("SEC issuer ",pick);
  const load=tb("Load annual facts",fetchHistory);
  controls.append(load);
  add("Issued common equity in FY? ",issue);
  add("FY-end market equity (USD) ",cap);
  const period=tn("select");
  add("Fiscal year end ",period);
  let current=null, revision=0;
  function reset() {
    revision++;
    current=null;
    output.replaceChildren();
    period.replaceChildren();period.disabled=true;
    issue.value=cap.value="";
    issue.disabled=cap.disabled=true;
    load.disabled=!pick.value;
  }
  function filter() {
    const q=query.value.trim().toUpperCase();
    pick.replaceChildren(new Option("Select an issuer",""));
    report.rows.forEach((row,i)=>{
      if (pick.length<=100 && (row.ticker.startsWith(q)||row.cik.includes(q)))
        pick.add(new Option(row.ticker+" · "+row.cik+" · "+row.name,String(i)));
    });
    reset();
  }
  function draw() {
    output.replaceChildren();
    if (!current) return;
    const {row}=current;
    const history=current.history.slice(Number(period.value));
    const mfg=/^[23]\d{3}$/.test(row.sic);
    const result=annualDiagnostics(history,report.as_of,issue.value,cap.valueAsNumber,mfg);
    const fmt=n=>Number.isFinite(n)?n.toLocaleString("en-US",{maximumFractionDigits:5}):"—";
    const evidence=tn("details");
    evidence.append(tn("summary","Inspect dated inputs"),terminalTable(
      ["Fiscal end","Measure","USD","SEC tag","Filed","Accession"],result.evidence));
    output.append(tn("h3",row.ticker+" · Fiscal year ending "+result.period+" · SEC cutoff before "+report.as_of),
      terminalTable(result.values.map(v=>v[0]),[result.values.map(v=>fmt(v[1]))]),evidence);
    const checks=annualCashChecks(history,report.as_of,row.cik);
    const table=terminalTable(["Annual measure","Unit",result.period,history[1]?.period_end||"Prior",
        "Change","Review"],checks.map(r=>[r.label,r.unit,fmt(r.now.value),fmt(r.prior.value),
        r.change===null?"—":fmt(r.change)+(r.unit==="USD"?"%":r.unit==="%"?" pp":"×"),r.reason]));
    table.id="annual-cash-checks";
    const links=tn("div",undefined,"monitor-controls"), seen=new Set();
    for(const r of checks) for(const c of [r.now,r.prior]) for(const x of c.inputs||[]){
      if (seen.has(x.accession)) continue;
      seen.add(x.accession);
      const a=tn("a","SEC · "+x.filed+" · "+x.accession);
      a.href="https://www.sec.gov/Archives/edgar/data/"+Number(row.cik)+"/"+x.accession.replaceAll("-","")+"/"+x.accession+"-index.htm";
      a.target="_blank";a.rel="noopener noreferrer";
      links.append(a);
    }
    output.append(tn("h3","Annual changes · cash and operating results"),table,links,
      tn("p","Latest eligible versions at the report cutoff. Changes use adjacent years and matching tags. "+
        "Free cash flow deducts PP&E payments from operating cash. Cash conversion divides operating cash by positive net income. "+
        "Accruals use net income less operating cash. The table above uses decimal ratios.","val-note"));
    if (row.category!=="operating") {
      output.append(tn("p","Composite diagnostics require a comparable operating issuer."));
      return;
    }
    issue.disabled=false;
    cap.disabled=!mfg;
    output.append(tn("h3","Piotroski F-score · "+(result.score===null?"Incomplete":result.score+" / 9")+
      "   |   Altman Z proxy · "+(mfg?fmt(result.z):"Manufacturing only")),
      terminalTable(["Signal","Result"],result.flags.map(([label,v])=>[label,v===null?"Missing":v?"Yes":"No"])),
      tn("p","Analyst inputs apply only to this fiscal year. ROA and F-score turnover use opening assets. Debt uses average assets. DuPont uses average assets and equity. Altman uses the public manufacturing weights with operating income as an EBIT proxy. A dash means missing data or an invalid denominator. Scores are screening aids.","val-note"));
  }
  async function fetchHistory() {
    const row=report.rows[Number(pick.value)];
    reset();
    const request=revision;
    if (!pick.value || !row) return;
    output.textContent="Loading annual evidence…";
    try {
      if (!/^\d{10}$/.test(row.cik) || row.history_path!=="index-financials/"+row.cik+".json") throw Error();
      const response=await fetch(row.history_path,{redirect:"error"});
      if(!response.ok) throw Error();
      const data=await response.json();
      if (revision!==request) return;
      if (data.snapshot_id!==report.snapshot_id || data.as_of!==report.as_of) throw Error();
      if(!Array.isArray(data.history) || !data.history.length || data.history.some((y,i)=>
        !y || typeof y.period_end!=="string" || !/^\d{4}-\d\d-\d\d$/.test(y.period_end) ||
        !Number.isFinite(Date.parse(y.period_end)) || new Date(y.period_end).toISOString().slice(0,10)!==y.period_end ||
        y.period_end>=report.as_of || (i && data.history[i-1].period_end<=y.period_end))) throw Error();
      current={row,history:data.history};
      for(const [i,y] of data.history.entries()) period.add(new Option(y.period_end,String(i)));
      period.disabled=period.length<2;
      draw();
    } catch {
      if (revision===request) {reset();output.textContent="Matching annual facts unavailable.";}
    }
  }
  query.oninput=filter;
  pick.onchange=reset;
  period.onchange=()=>{issue.value=cap.value="";draw();};
  cap.oninput=issue.onchange=draw;
  filter();
  panel.append(tn("summary","Annual diagnostics · Liquidity, DuPont and financial strength"),
    tn("p","Filter the first 100 matches. Ratios use decimals. Enter optional issuance and market value only from evidence available by the cutoff.","val-note"),
    controls,output);
  $("scan-form").before(panel);
}
