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
function annualDiagnostics(history,cutoff,issued,market,manufacturing,cik) {
  const finite=Number.isFinite;
  if(!terminalFilingDay(cutoff) || !Array.isArray(history) || !history.length || typeof cik!=="string" || cik.length!==10 || !filingRowCik({cik}))
    throw Error("Annual facts unavailable.");
  const tags=statementTags(), periods=[];
  for (const p of history.slice(0,3)) {
    const previous=periods.at(-1);
    if (!terminalFilingDay(p?.period_end) || p.period_end>=cutoff ||
        (p.cik!==undefined && (!filingRowCik(p) || Number(p.cik)!==Number(cik))) ||
        (previous && p.period_end>=previous.period_end)) throw Error("Check issuer, fiscal periods and cutoff.");
    if (previous) {
      const gap=(Date.parse(previous.period_end)-Date.parse(p.period_end))/86400000;
      if (gap<350 || gap>380) break;
    }
    // Keep only the same standardized inputs as the Terminal accounts view.
    // Older annual packets store the duration start separately from the receipt.
    const evidence={};
    for (const [key,proof] of Object.entries(p.evidence||{})) {
      if (!Object.hasOwn(tags,key) || !tags[key].includes(proof?.tag) ||
          (proof.unit!==undefined && proof.unit!=="USD") ||
          (proof.currency!==undefined && proof.currency!=="USD") ||
          (proof.taxonomy!==undefined && proof.taxonomy!=="us-gaap")) continue;
      const start=p.period_starts?.[key];
      if (start!=null && proof.start!=null && start!==proof.start) continue;
      evidence[key]=start==null?proof:{...proof,start};
    }
    periods.push({...p,evidence});
  }
  const receipts=annualReceipts({cik,history:periods},cutoff);
  const [drivers]=issuerReturnDrivers(receipts);
  const evidence=[];
  const lines=receipts.map(y=>new Map(y.lines.filter(r=>r.url).map(r=>[r.key,r])));
  function field(i,key) {
    const r=lines[i]?.get(key);
    if (!r) return null;
    evidence.push([receipts[i].period,key,r.value,r.tag,r.filed,r.accession]);
    return r.value;
  }
  const together=(i,...keys)=>sameAnnualFiling(...keys.map(key=>lines[i]?.get(key)));
  // An annual-sized flow may still overlap its opening balance or start late.
  // Check both fiscal years independently for a change in returns or turnover.
  const aligned=(i,...keys)=>!receipts[i+1] ||
    keys.every(key=>adjacentFiscalStart(lines[i]?.get(key),receipts[i+1].period));
  const comparable=(...keys)=>[0,1].every(i=>together(i,...keys) && aligned(i,...keys)) &&
    keys.every(key=>lines[0].get(key).tag===lines[1].get(key).tag &&
      !receipts[0].presentation?.fields.includes(key));
  const ratio=(a,b)=>finite(a)&&finite(b)&&b>0&&finite(a/b)?a/b:null;
  const diff=(a,b)=>finite(a)&&finite(b)?a-b:null;
  const mean=(a,b)=>finite(a)&&finite(b)&&a>0&&b>0?(a+b)/2:null;
  const compare=(a,b)=>finite(a)&&finite(b)?a>b:null;
  const years=[0,1,2].map(i=>Object.fromEntries(["net_income","operating_cash","capex","revenue","gross_profit",
    "assets","equity","current_assets","current_liabilities","debt_noncurrent","liabilities",
    "interest_expense","operating_income","retained_earnings"].map(key=>[key,field(i,key)])));
  const [a,b,c]=years;
  const assets=mean(a.assets,b.assets);
  // Terminal labels these two returns in percent. Diagnostics uses decimals.
  const margin=drivers.reason?null:drivers.margin/100, roe=drivers.reason?null:drivers.roe/100;
  // Current balances cannot be negative. Their difference legitimately can.
  const liquid=i=>together(i,"current_assets","current_liabilities") &&
    years[i].current_assets>=0 && years[i].current_liabilities>=0;
  const current=i=>liquid(i)?
    ratio(years[i].current_assets,years[i].current_liabilities):null;
  const wc=liquid(0)?diff(a.current_assets,a.current_liabilities):null;
  const accruals=together(0,"net_income","operating_cash","assets") && aligned(0,"net_income","operating_cash")?
    ratio(diff(a.net_income,a.operating_cash),assets):null;
  const roa=i=>aligned(i,"net_income")?ratio(years[i].net_income,years[i+1].assets):null;
  const debtRatio=i=>together(i,"assets","debt_noncurrent") && years[i].debt_noncurrent>=0?
    ratio(years[i].debt_noncurrent,mean(years[i].assets,years[i+1].assets)):null;
  // 3M separated historical sales and operating income from the
  // discontinued business, but opening assets can still include it.
  const turnoverScope=receipts[0]?.mixedScope || receipts[1]?.mixedScope;
  const zScope=receipts[0]?.mixedScope || receipts[0]?.operatingScope;
  const pensionScope=diagnosticPensionScope(periods,cutoff,cik,receipts);
  const flags=[
    ["Positive ROA",compare(roa(0),0)],["Positive operating cash",compare(a.operating_cash,0)],
    ["ROA improved",!pensionScope && comparable("net_income")?compare(roa(0),roa(1)):null],
    ["Cash exceeds income",together(0,"operating_cash","net_income")?compare(a.operating_cash,a.net_income):null],
    ["Lower noncurrent debt / average assets",compare(debtRatio(1),debtRatio(0))],
    ["Higher current ratio",compare(current(0),current(1))],
    ["No common equity issued",issued==="no"?true:issued==="yes"?false:null],
    ["Gross margin improved",comparable("gross_profit","revenue")?
      compare(ratio(a.gross_profit,a.revenue),ratio(b.gross_profit,b.revenue)):null],
    ["Asset turnover improved",!turnoverScope && comparable("revenue")?compare(ratio(a.revenue,b.assets),ratio(b.revenue,c.assets)):null]
  ];
  const coherentScore=[0,1].every(i=>{
    const flows=["net_income","gross_profit","revenue",...(i?[]:["operating_cash"])];
    return aligned(i,...flows) && together(i,...flows,"assets","debt_noncurrent","current_assets","current_liabilities");
  });
  const score=coherentScore && flags.every(([,v])=>v!==null)?flags.filter(([,v])=>v).length:null;
  const zParts=[ratio(wc,a.assets),ratio(a.retained_earnings,a.assets),ratio(a.operating_income,a.assets),
    market>0?ratio(market,a.liabilities):null,ratio(a.revenue,a.assets)];
  const z=manufacturing && !zScope && together(0,"current_assets","current_liabilities","assets","retained_earnings",
    "operating_income","liabilities","revenue") && zParts.every(finite)?zParts.reduce((s,v,i)=>s+v*[1.2,1.4,3.3,.6,1][i],0):null;
  // Use the same annual receipts as the score. Presentation breaks
  // withhold changes, while each comparable year's amount remains visible.
  const cashChecks=annualCashChecks(periods,cutoff,cik,receipts);
  return {period:periods[0].period_end,prior:periods[1]?.period_end,cashChecks,flags,score,z,evidence,
    driverReason:drivers.reason,turnoverScope,zScope,pensionScope,values:[
    ["Current ratio",current(0)],["Working capital · USD",wc],
    ["Operating income / interest",together(0,"operating_income","interest_expense")?
      ratio(a.operating_income,a.interest_expense):null],
    ["Accruals / average assets",accruals],["Net margin",margin],["Asset turnover",drivers.turnover??null],
    ["Equity multiplier",drivers.multiplier??null],["DuPont ROE",roe]]};
}

// Compare adjacent annual USD observations, retaining each filing receipt.
// The published history contains the latest eligible version at report cutoff.
function annualCashChecks(history,cutoff,cik,checked) {
  const valid=d=>typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  if (!valid(cutoff) || typeof cik!=="string" || !/^\d{10}$/.test(cik) || !Number(cik) || !Array.isArray(history) ||
      !history.length) throw Error("Missing annual history or issuer.");
  // The cash table also runs without the Terminal scripts. A year can supply
  // the opening balance even when it has no displayed column of its own.
  const validIssuer=typeof filingRowCik==="function"?filingRowCik:
    row=>(typeof row.cik==="string" || Number.isSafeInteger(row.cik)) &&
      /^\d{1,10}$/.test(row.cik) && Number(row.cik)>0;
  const matches=row=>validIssuer(row) && Number(row.cik)===Number(cik);
  const wrongIssuer=year=>year?.cik!==undefined && !matches(year);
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
    ["Current ratio","×",["current_assets","current_liabilities"],(x,y)=>x>=0 && y>0?x/y:null],
    ["Working capital","USD",["current_assets","current_liabilities"],(x,y)=>x>=0 && y>=0?x-y:null],
    ["Accruals / average assets","%",["net_income","operating_cash","assets","prior_assets"],
      (x,y,a,b)=>a>0 && b>0?100*((x-y)/(a/2+b/2)):null]];
  const years=history.slice(0,3);
  for(const [i,y] of years.entries()){
    if (!valid(y?.period_end) || y.period_end>=cutoff || (i && years[i-1].period_end<=y.period_end))
      throw Error("Invalid fiscal year order.");
    if(i){
      const span=(Date.parse(years[i-1].period_end)-Date.parse(y.period_end))/86400000;
      if(span<350 || span>380){ years.length=i;break; }
    }
  }
  const receipts=checked ?? (typeof annualReceipts==="function" ?
    annualReceipts({cik,history:years},cutoff) : null);
  const pensionScope=diagnosticPensionScope(years,cutoff,cik,receipts);
  function read(i,name){
    const prior=name==="prior_assets", key=prior?"assets":name;
    const j=i+Number(prior), y=years[j], proof=y?.evidence?.[key], value=y?.values?.[key];
    if(receipts) {
      const r=receipts[j], line=r?.lines?.find(l=>l.key===key);
      if(!line?.url || r.period!==y?.period_end || line.value!==value ||
          line.accession!==proof?.accession || line.filed!==proof?.filed || line.tag!==proof?.tag ||
          (line.start??null)!==(proof?.start??y?.period_starts?.[key]??null) ||
          line.form!==proof?.form) return null;
    }
    if (!Number.isFinite(value) || !tags[key].includes(proof?.tag) || !valid(proof.filed) ||
        proof.filed<y.period_end || proof.filed>=cutoff || typeof proof.accession!=="string" ||
        !/^\d{10}-\d{2}-\d{6}$/.test(proof.accession) || !Number(proof.accession.slice(0,10)) ||
        !Number(proof.accession.slice(-6)) || (proof.unit!==undefined && proof.unit!=="USD") ||
        (proof.currency!==undefined && proof.currency!=="USD") ||
        (proof.taxonomy!==undefined && proof.taxonomy!=="us-gaap") ||
        (proof.form!=null && !["10-K","10-K/A"].includes(proof.form)) ||
        (proof.end!=null && proof.end!==y.period_end) ||
        (proof.cik!=null && !matches(proof))) return null;
    if(Object.hasOwn(y.annual_exclusions||{},key)) return null;
    const instant=["current_assets","current_liabilities","assets"].includes(key);
    // The standalone view may be used without the Models receipt reader.
    // Preserve legacy lines but require a complete, agreeing bound receipt.
    const bound=Object.hasOwn(proof,"value") ||
      ["cik","end","currency","unit","taxonomy","form"].every(k=>Object.hasOwn(proof,k));
    if(bound && (proof.value!==value || !matches(proof) || proof.end!==y.period_end ||
        proof.currency!=="USD" || proof.unit!=="USD" || proof.taxonomy!=="us-gaap" ||
        !["10-K","10-K/A"].includes(proof.form) ||
        (instant ? Object.hasOwn(proof,"start") || Object.hasOwn(y.period_starts||{},key) :
          !valid(proof.start) || y.period_starts!==undefined && y.period_starts?.[key]!==proof.start))) return null;
    const published=y.period_starts?.[key], start=proof.start??published;
    if(start!=null){
      if((published!=null && published!==start) || !valid(start) ||
          ["current_assets","current_liabilities","assets"].includes(key)) return null;
      const days=1+(Date.parse(y.period_end)-Date.parse(start))/86400000;
      if(days<350 || days>380) return null;
    }
    return {value,tag:proof.tag,accession:proof.accession,filed:proof.filed,prior,start};
  }
  // This table can also run independently of the valuation scripts.
  const follows=typeof adjacentFiscalStart==="function"?adjacentFiscalStart:
    (line,end)=>line.start==null || Date.parse(line.start)-Date.parse(end)===86400000;
  const aligned=(i,inputs)=>!years[i+1] || inputs.every(line=>follows(line,years[i+1].period_end));
  return metrics.map(([label,unit,keys,calc])=>{
    const cell=i=>{
      if(wrongIssuer(years[i]) || (keys.includes("prior_assets") && wrongIssuer(years[i+1])))
        return {value:null,reason:"Issuer mismatch"};
      const inputs=keys.map(k=>read(i,k));
      if(inputs.some(x=>!x)) return {value:null,reason:"Missing or invalid receipt"};
      if(inputs.some(x=>!x.prior && (x.accession!==inputs[0].accession || x.filed!==inputs[0].filed)))
        return {value:null,reason:"Different filings"};
      if(new Set(inputs.map(x=>x.start).filter(d=>d!=null)).size>1)
        return {value:null,reason:"Different fiscal starts"};
      if(inputs.some(x=>x.prior) && !aligned(i,inputs))
        return {value:null,reason:"Fiscal start differs from opening balance"};
      const value=calc(...inputs.map(x=>x.value));
      if(keys.includes("capex") && keys.includes("operating_cash") &&
          (receipts?.[i]?.fcfConflict || Object.hasOwn(years[i].annual_exclusions||{},"free_cash_flow") ||
           Object.hasOwn(years[i].values,"free_cash_flow") && years[i].values.free_cash_flow!==value))
        return {value:null,reason:"Stored free cash flow conflicts with its inputs or was excluded"};
      return Number.isFinite(value)?{value,inputs}:{value:null,reason:"Check denominator, sign or range"};
    };
    const now=cell(0), prior=cell(1);
    let reason=now.reason || (!years[1]?"No adjacent year":prior.reason);
    if(!reason && wrongIssuer(years[2]) && prior.inputs.some(x=>x.start!=null)) reason="Issuer mismatch";
    if(!reason && keys.includes("net_income") && pensionScope)
      reason="Pension accounting basis differs or is unverified";
    if(!reason && keys.some(key=>receipts?.[0]?.presentation?.fields.includes(key)))
      reason="Reporting scope changed";
    if(!reason && now.inputs.some((x,i)=>x.tag!==prior.inputs[i].tag)) reason="Tag changed";
    if(!reason && (!aligned(0,now.inputs) || !aligned(1,prior.inputs)))
      reason="Fiscal start differs";
    if(!reason && unit==="USD" && prior.value<=0) reason="Nonpositive prior base";
    const change=reason?null:unit==="USD"?100*(now.value/prior.value-1):now.value-prior.value;
    if(!reason && !Number.isFinite(change)) reason="Outside numeric range";
    return {label,unit,now,prior,change:reason?null:change,reason:reason||""};
  });
}

// The annual note can affect the comparison of earnings even when neither
// cash nor total assets changed. Validate the pair again when a caller
// supplies cached receipts without the presentation metadata.
function diagnosticPensionScope(years,cutoff,cik,receipts) {
  if(cik!=="0000066740" || cutoff<="2022-02-09" || years.length<2 ||
      !["2019-12-31","2020-12-31","2021-12-31"].includes(years[0].period_end)) return null;
  if(receipts && ![0,1].every(i=>receipts[i]?.period===years[i].period_end &&
      receipts[i]?.lines?.some(l=>l.key==="net_income" && l.url))) return null;
  if(receipts && typeof pensionComparison==="function" && typeof annualPresentationColumns==="function") {
    const check=pensionComparison(annualPresentationColumns(cik),years[0].period_end,years[1].period_end,
      receipts[0].lines,receipts[1].lines,cutoff);
    return check?.fields.includes("net_income")?check:null;
  }
  // Standalone cash checks have no Terminal annual reader. Only the
  // net-income columns reviewed in PENSION_PRESENTATION.md can be matched.
  const editions={
    "0001558370-20-000581":["2020-02-06",2019,0],
    "0001558370-21-000737":["2021-02-04",2020,0],
    "0000066740-22-000010":["2022-02-09",2021,1],
    "0000066740-23-000014":["2023-02-08",2022,1],
    "0000066740-24-000016":["2024-02-07",2023,1]
  };
  const amounts=[{2018:5349,2019:4570,2020:5384},{2019:4517,2020:5449,2021:5921}];
  const basis=y=>{
    const r=y.evidence?.net_income, year=Number(y.period_end.slice(0,4));
    if(!Object.hasOwn(editions,r?.accession)) return null;
    const [filed,last,version]=editions[r.accession];
    const start=r.start??y.period_starts?.net_income;
    return r.filed===filed && r.filed<cutoff && (r.form===undefined || r.form==="10-K") &&
      y.period_end===year+"-12-31" && year<=last && year>=last-2 &&
      (start==null || start===year+"-01-01") &&
      y.values?.net_income===amounts[version][year]*1e6?version:null;
  };
  const a=basis(years[0]), b=basis(years[1]);
  if(a!==null && a===b) return null;
  return {kind:"pension",fields:["net_income"],filed:"2022-02-09",accession:"0000066740-22-000010",
    source:"https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R11.htm"};
}

// The number of rendered options is bounded. Every matching listing is
// reachable, including same-ticker listings on distinct exchanges.
function diagnosticListingPage(rows,query,offset=0) {
  const q=query.trim().toUpperCase(), exact=[], other=[];
  const cik=/^\d{1,10}$/.test(q)?q.padStart(10,"0"):null;
  rows.forEach((row,i)=>{
    if(q && (row.ticker===q || (cik && row.cik===cik))) exact.push(i);
    else if(!q || row.ticker.startsWith(q) || row.cik.includes(q) ||
            row.name?.toUpperCase().includes(q)) other.push(i);
  });
  const matches=exact.concat(other), size=100;
  if(!Number.isSafeInteger(offset) || offset<0 || offset%size ||
     (offset!==0 && offset>=matches.length)) throw RangeError("Invalid listing page");
  return {indexes:matches.slice(offset,offset+size),total:matches.length,
    previous:offset===0?null:offset-size,next:offset+size<matches.length?offset+size:null};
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
  add("Ticker or CIK or name ",query);
  add("SEC issuer ",pick);
  const paging=tn("div",undefined,"monitor-controls"), count=tn("span");
  let page;
  function move(offset) {
    if(offset==null) return;
    filter(offset);
    pick.focus();
  }
  const prev=tb("Previous listings",()=>move(page.previous)), next=tb("More listings",()=>move(page.next));
  count.setAttribute("role","status");
  paging.append(prev,count,next);
  controls.append(paging);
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
  function filter(offset=0) {
    page=diagnosticListingPage(report.rows,query.value,offset);
    pick.replaceChildren(new Option("Select an issuer",""));
    for(const i of page.indexes) {
      const row=report.rows[i];
      pick.add(new Option(row.ticker+" · "+row.exchange+" · "+row.cik+" · "+row.name,String(i)));
    }
    pick.disabled=!page.total;
    prev.disabled=page.previous===null;
    next.disabled=page.next===null;
    prev.hidden=next.hidden=prev.disabled && next.disabled;
    count.textContent=page.total?(offset+1)+"–"+(offset+page.indexes.length)+" of "+page.total+" listings":"No matching listings";
    reset();
  }
  function draw() {
    output.replaceChildren();
    if (!current) return;
    const {row}=current;
    const history=current.history.slice(Number(period.value));
    const mfg=/^[23]\d{3}$/.test(row.sic);
    const result=annualDiagnostics(history,report.as_of,issue.value,cap.valueAsNumber,mfg,row.cik);
    const fmt=n=>Number.isFinite(n)?n.toLocaleString("en-US",{maximumFractionDigits:5}):"—";
    const evidence=tn("details");
    evidence.append(tn("summary","Inspect dated inputs"),terminalTable(
      ["Fiscal end","Measure","USD","SEC tag","Filed","Accession"],
      result.evidence.map(([end,key,amount,...receipt])=>
        [end,key,amount.toLocaleString("en-US",{maximumFractionDigits:20}),...receipt])));
    output.append(tn("h3",row.ticker+" · Fiscal year ending "+result.period+" · SEC cutoff before "+report.as_of),
      terminalTable(result.values.map(v=>v[0]),[result.values.map(v=>fmt(v[1]))]),evidence);
    if(result.driverReason) output.append(tn("p","DuPont ROE withheld · "+result.driverReason,"val-note"));
    if(result.pensionScope) {
      const note=tn("p","ROA improvement and F-score withheld. 3M revised its pension accounting. "+
        "Changes in cash conversion and accruals also require two earnings figures on the same basis. ","val-note");
      const source=tn("a","Pension accounting · filed "+result.pensionScope.filed);
      source.href=result.pensionScope.source;
      source.target="_blank";
      source.rel="noopener noreferrer";
      note.append(source);
      output.append(note);
    }
    const restricted=result.zScope || result.turnoverScope;
    if(restricted) {
      output.append(mixedScopeNote(restricted));
      const held=[];
      if(result.turnoverScope) held.push("Turnover comparison and F-score");
      if(mfg && result.zScope) held.push("Altman Z proxy");
      if(held.length) output.append(tn("p",held.join(" · ")+" withheld · "+restricted.reason,"val-note"));
    }
    const checks=result.cashChecks;
    const table=terminalTable(["Annual measure","Unit",result.period,result.prior||"Prior",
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
      terminalTable(["Signal","Result"],result.flags.map(([label,v])=>[label,
        v===null?(label==="Asset turnover improved" && result.turnoverScope ||
          label==="ROA improved" && result.pensionScope?"Withheld":"Missing"):v?"Yes":"No"])),
      tn("p","Analyst inputs apply only to this fiscal year. ROA and F-score turnover use opening assets. A reported fiscal start must follow the opening balance by one day. Noncurrent debt must be nonnegative in both years and uses average assets. DuPont uses average assets and equity. Altman uses the public manufacturing weights with operating income as an EBIT proxy. A dash indicates missing or incompatible inputs. Scores are screening aids.","val-note"));
  }
  async function fetchHistory() {
    const row=report.rows[Number(pick.value)];
    reset();
    const request=revision;
    if (!pick.value || !row) return;
    output.textContent="Loading annual evidence…";
    try {
      const data=await verifiedAnnualHistory(row);
      if (revision!==request) return;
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
  query.oninput=()=>filter();
  pick.onchange=reset;
  period.onchange=()=>{issue.value=cap.value="";draw();};
  cap.oninput=issue.onchange=draw;
  filter();
  panel.append(tn("summary","Annual diagnostics · Liquidity, DuPont and financial strength"),
    tn("p","Choose a listing and fiscal year. Ratios use decimals. Enter optional issuance and market value only from evidence available by the cutoff.","val-note"),
    controls,output);
  $("scan-form").before(panel);
}
