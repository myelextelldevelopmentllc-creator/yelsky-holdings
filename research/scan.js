// Deterministic local scans of a published dataset. No new data ingestion is implied.
function validateScan(config, spec) {
  if (!config || !["string"].includes(typeof config.strategy) || !spec)
    throw Error("Choose an available research strategy.");
  if (!Number.isInteger(config.limit) || config.limit < 1 || config.limit > 250)
    throw Error("Choose a result limit from 1 to 250.");
  if (
    !Number.isFinite(config.minScore) ||
    config.minScore < 0 ||
    config.minScore > 100
  )
    throw Error("Minimum score must be from 0 to 100.");
  if (config.indicators)
    for (const [key, bound] of Object.entries(config.indicators)) {
      if (
        typeof SELECTION_INDICATORS === "undefined" ||
        !SELECTION_INDICATORS.some((s) => s[0] === key) ||
        !Number.isFinite(bound)
      )
        throw Error("Invalid selection indicator threshold.");
    }
  const fields = [
    "minRevenue",
    "minFcf",
    "minMargin",
    "maxLeverage",
    "minPrice",
    "maxPrice",
  ];
  for (const name of fields)
    if (
      config[name] !== null &&
      config[name] !== undefined &&
      !Number.isFinite(config[name])
    )
      throw Error("Invalid numeric criterion: " + name);
  if (config.minRevenue !== null && config.minRevenue < 0)
    throw Error("Minimum revenue cannot be negative.");
  if (
    (config.minPrice !== null && config.minPrice < 0) ||
    (config.maxPrice !== null && config.maxPrice < 0)
  )
    throw Error("Price bounds cannot be negative.");
  if (
    config.minPrice !== null &&
    config.maxPrice !== null &&
    config.minPrice > config.maxPrice
  )
    throw Error("Minimum price exceeds maximum price.");
  if (config.maxLeverage !== null && config.maxLeverage < 0)
    throw Error("Leverage limit cannot be negative.");
  if (config.weights) {
    const pairs = Object.entries(config.weights);
    if (
      !pairs.length ||
      !pairs.some(([, v]) => v > 0) ||
      pairs.some(
        ([k, v]) =>
          !Object.hasOwn(spec.weights || {}, k) || !Number.isFinite(v) || v < 0,
      )
    )
      throw Error(
        "Custom weights need valid nonnegative factors and a positive total.",
      );
  }
}
function localScan(rows, config, spec) {
  validateScan(config, spec);
  const matches = [],
    reasons = {};
  let basicPassed = 0;
  function reject(reason) {
    reasons[reason] = (reasons[reason] || 0) + 1;
  }
  for (const row of rows) {
    if (config.excludeEstimatedCaps && row.market_cap_provenance?.estimated) {
      reject("estimated_cap_excluded");
      continue;
    }
    const source = row.screens?.[config.strategy];
    if (!Number.isFinite(source?.score)) {
      reject(source?.reason || "no_source_score");
      continue;
    }
    const score = config.weights
      ? weightedScenario(source, config.weights, spec.min_weight_coverage ?? 1)
      : source.score;
    if (!Number.isFinite(score) || score < config.minScore) {
      reject("minimum_score_or_factor_coverage");
      continue;
    }
    if (
      config.query &&
      !(row.ticker + " " + row.name)
        .toLowerCase()
        .includes(config.query.toLowerCase())
    ) {
      reject("company_filter");
      continue;
    }
    if (config.sic && !(row.sic || "").startsWith(config.sic)) {
      reject("industry_filter");
      continue;
    }
    const m = row.metrics || {},
      margin =
        m.revenue > 0 && Number.isFinite(m.operating_income)
          ? m.operating_income / m.revenue
          : null,
      leverage =
        m.assets > 0 && Number.isFinite(m.liabilities)
          ? m.liabilities / m.assets
          : null;
    const requirements = [
      ["minRevenue", m.revenue, "min"],
      ["minFcf", m.free_cash_flow, "min"],
      ["minMargin", margin, "min"],
      ["maxLeverage", leverage, "max"],
      ["minPrice", row.market_price?.close, "min"],
      ["maxPrice", row.market_price?.close, "max"],
    ];
    let failed = false;
    for (const [field, value, direction] of requirements) {
      const bound = config[field];
      if (bound === null || bound === undefined) continue;
      if (
        !Number.isFinite(value) ||
        (direction === "min" ? value < bound : value > bound)
      ) {
        reject(!Number.isFinite(value) ? "missing_required_input" : field);
        failed = true;
        break;
      }
    }
    if (failed) continue;
    if (config.positiveFcf && !(m.free_cash_flow > 0)) {
      reject("positive_cash_flow");
      continue;
    }
    if (config.positiveTrailingFcf && !(row.trailing?.status === "available" && row.trailing.free_cash_flow > 0)) {
      reject("positive_trailing_cash_flow_required");
      continue;
    }
    if (config.requirePrice && !Number.isFinite(row.market_price?.close)) {
      reject("dated_price_required");
      continue;
    }
    basicPassed++;
    const financial =
      typeof indicatorPass === "function"
        ? indicatorPass(row, config.indicators)
        : { pass: true };
    if (!financial.pass) {
      reject(financial.reason);
      continue;
    }
    matches.push({ row, score });
  }
  matches.sort(
    (a, b) =>
      b.score - a.score ||
      a.row.ticker.localeCompare(b.row.ticker) ||
      a.row.exchange.localeCompare(b.row.exchange),
  );
  return {
    candidates: rows.length,
    basicPassed,
    totalMatches: matches.length,
    matches: matches
      .slice(0, config.limit)
      .map((m, i) => ({ ...m, rank: i + 1 })),
    rejections: reasons,
  };
}

// Standalone annual evidence review. Never mix this rule count into saved strategies.
function creditUniverse(rows,cutoff) {
  const seen=new Map(), eligible=[];
  let excluded=0;
  const valid=d=>typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  if(!valid(cutoff)) throw Error("Invalid cutoff.");
  for(const row of rows) {
    if(!/^\d{10}$/.test(row.cik) || !Number(row.cik)) continue;
    if(seen.has(row.cik)) {
      seen.get(row.cik).add(row.ticker);
      continue;
    }
    const tickers=new Set([row.ticker]);
    seen.set(row.cik,tickers);
    const end=row.period_end;
    if(row.category!=="operating" || !valid(end) || end>=cutoff ||
      (Date.parse(cutoff)-Date.parse(end))/86400000>550) {excluded++;continue;}
    const evidence=[];
    function read(key,signed=false) {
      const value=row.metrics?.[key], proof=row.evidence?.[key];
      if(!Number.isFinite(value) || (!signed && value<0) || !valid(proof?.filed) ||
        proof.filed<end || proof.filed>=cutoff || !proof.tag ||
        !/^\d{10}-\d\d-\d{6}$/.test(proof.accession)) return null;
      evidence.push([key,value,proof.tag,proof.filed,proof.accession]);
      return value;
    }
    const cash=read("cash"), due=read("debt_current"), op=read("operating_income",true);
    const interest=read("interest_expense"), assets=read("current_assets"), liabilities=read("current_liabilities");
    const flow=read("operating_cash",true), earnings=read("net_income",true), equity=read("equity",true);
    const ratio=(a,b)=>a!==null && b>0 && Number.isFinite(a/b)?a/b:null;
    const shortfall=cash!==null && due!==null ? Math.max(0,due-cash) : null;
    const less=(a,b)=>a!==null && b!==null?a<b:null;
    const flags=[
      ["Operating cash flow below zero",less(flow,0)],
      ["Equity below zero",less(equity,0)],
      ["Current assets below current liabilities",less(assets,liabilities)],
      ["Operating income below positive interest expense",interest>0?less(op,interest):null],
      ["Cash below current portion of long-term debt",less(cash,due)]
    ];
    const known=flags.filter(([,v])=>v!==null).length, hits=flags.filter(([,v])=>v).length;
    const downside=earnings===null || flow===null || op===null?null:earnings>0 && flow<0 && op>0;
    eligible.push({cik:row.cik,tickers,end,flags,evidence,shortfall,coverage:ratio(op,interest),
      current:ratio(assets,liabilities),downside,known,hits,score:known===5?hits:null});
  }
  eligible.sort((a,b)=>b.hits-a.hits || b.known-a.known || a.cik.localeCompare(b.cik));
  return {eligible,excluded};
}

function mountCreditReview() {
  const panel=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  panel.id="credit-review";
  const filter=tn("select"), query=tn("input"), status=tn("p"), table=tn("div"), detail=tn("div");
  status.setAttribute("role","status");
  query.type="search";
  query.placeholder="Ticker or CIK";
  const filters=[
    ["All eligible issuers",()=>true],
    ["Distress · at least two flags",r=>r.hits>=2],
    ["Downside · profit with cash burn",r=>r.downside===true],
    ["Refinancing · uncovered current debt",r=>r.shortfall>0],
    ["Interest coverage below 1×",r=>r.coverage!==null && r.coverage<1],
    ["Complete score",r=>r.score!==null],
    ["Missing checks",r=>r.known<5]
  ];
  for (const [label] of filters) filter.add(new Option(label));
  for(const [name,input] of [["Screen ",filter],["Issuer ",query]]) {
    const group=tn("label",name);
    input.setAttribute("aria-label",name.trim());
    group.append(input);
    controls.append(group);
    input.oninput=()=>draw(true);
  }
  let cache, offset=0;
  const prev=tb("Previous",()=>{offset-=15;draw();}), next=tb("Next",()=>{offset+=15;draw();});
  const number=v=>v===null?"—":v.toLocaleString("en-US",{maximumFractionDigits:3});
  function inspect(row) {
    detail.replaceChildren(tn("h3",row.cik+" · "+row.end+" · Reported USD"),
      terminalTable(["Rule","Outcome"],row.flags.map(([label,v])=>[label,v===null?"Missing":v?"Flag":"Clear"])));
    if (row.evidence.length) detail.append(terminalTable(["Input","USD","SEC tag","Filed","Index"],
      row.evidence.map(([key,value,tag,day,acc])=>{
        const link=tn("a",acc+" ↗");
        link.href="https://www.sec.gov/Archives/edgar/data/"+Number(row.cik)+"/"+acc.replaceAll("-","")+"/"+acc+"-index.htm";
        link.target="_blank";
        link.rel="noopener noreferrer";
        return [key,number(value),tag,day,link];
      })));
    detail.scrollIntoView({block:"nearest"});
  }
  function draw(reset=false) {
    if(reset) offset=0;
    table.replaceChildren();
    detail.replaceChildren();
    if(!panel.open) return;
    cache??=creditUniverse(report.rows,report.as_of);
    const q=query.value.trim().toUpperCase();
    const matches=cache.eligible.filter(r=>filters[filter.selectedIndex][1](r) &&
      (!q || r.cik.includes(q) || [...r.tickers].some(t=>t.startsWith(q))));
    prev.disabled=offset===0;
    next.disabled=offset+15>=matches.length;
    status.textContent=matches.length+" of "+cache.eligible.length+" eligible issuers · "+cache.excluded+
      " outside sector or date scope · filings before "+report.as_of+
      (matches.length?" · "+(offset+1)+"–"+Math.min(matches.length,offset+15):"");
    if (!matches.length) return;
    table.append(terminalTable(["Inspect","Fiscal end","Flags","Checks known","Risk score / 5","Current ratio",
      "Interest cover","Debt gap · USD","Profit with cash burn"],matches.slice(offset,offset+15).map(r=>[
        tb([...r.tickers].sort().join(", "),()=>inspect(r)),r.end,r.hits,r.known,number(r.score),
        number(r.current),number(r.coverage),number(r.shortfall),r.downside===null?"—":r.downside?"Yes":"No"
      ])));
  }
  controls.append(prev,next);
  panel.append(tn("summary","Credit and downside review · SEC annual evidence"),
    tn("p","Operating issuers with fiscal years ending within 550 days. Each adverse check adds one point. Scores require all five checks. Select a ticker for the source and rule breakdown.","val-note"),
    controls,status,table,detail,
    tn("p","Debt gap measures the current portion of long-term debt above reported cash. Profit with cash burn requires positive net and operating income with negative operating cash flow. Missing evidence is shown as a dash. No loan terms, default probability, borrow availability or trade recommendation is implied.","val-note"));
  panel.ontoggle=()=>draw(true);
  $("scan-form").before(panel);
}

if(typeof report!=="undefined" && report.sec_issuers && typeof document!=="undefined")
  queueMicrotask(mountCreditReview);
