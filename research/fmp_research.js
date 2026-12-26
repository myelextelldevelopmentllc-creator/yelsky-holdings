const FMP_LABELS = {
  weightedAverageShsOut: "Basic weighted-average shares",
  weightedAverageShsOutDil: "Diluted weighted-average shares",
  outstandingShares: "Shares outstanding",
  floatShares: "Float shares",
  freeFloat: "Free float (%)",
  revenueAvg: "Consensus annual revenue",
  epsAvg: "Consensus annual EPS",
  numAnalystsEps: "EPS analyst count",
  numAnalystsRevenue: "Revenue analyst count",
  capitalExpenditure: "Capital expenditure · signed source value",
};
function fmpValue(key, value) {
  if (!Number.isFinite(value)) return valueCell(null);
  if (/numAnalysts|^year$|^quarter$/.test(key)) return String(value);
  if (/eps/i.test(key)) return valueCell(value, "price");
  if (key === "freeFloat") return valueCell(value / 100, "percent");
  return valueCell(value, /shares|shsout/i.test(key) ? "shares" : "usd");
}
function calendarDay(value) {
  return typeof value==="string" && /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
}

function eligibleFilingEvents(row, cutoff) {
  const cik = value => (typeof value === "string" || Number.isSafeInteger(value)) &&
    /^\d{1,10}$/.test(value) && Number(value) > 0 ? Number(value) : null;
  const issuer = cik(row?.cik);
  if (!issuer || !calendarDay(cutoff) || !Array.isArray(row.event_evidence)) return [];
  const seen = new Set();
  return row.event_evidence.filter(item => {
    if (!calendarDay(item?.filing_date) || item.filing_date >= cutoff ||
        typeof item.form !== "string" || !item.form.trim() ||
        typeof item.accession !== "string" || !/^\d{10}-\d{2}-\d{6}$/.test(item.accession) ||
        (item.cik != null && cik(item.cik) !== issuer) || seen.has(item.accession)) return false;
    seen.add(item.accession);
    return true;
  });
}

// Calendar and News consume the same bounded, dated snapshot. Keep usable
// scheduled events if the producer omitted its status. Do not echo errors.
function calendarSnapshot(feed,kind,cutoff) {
  const statuses=["available","partial","empty","unconfigured","unavailable","budget_exhausted",
    "access_denied","rate_limited","invalid_request","not_found","server_error","provider_error",
    "oversized","invalid_json","invalid_schema","network_error","failed","stale"];
  const missing=feed==null;
  const status=missing?"unconfigured":statuses.includes(feed.status)?feed.status:"status unavailable";
  const result={status,rows:[],retrieved:null,rejected:0};
  if(missing) return result;
  const raw=feed.retrieved_at_utc;
  if(raw!=null) {
    if(typeof raw!=="string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(raw) ||
        !calendarDay(raw.slice(0,10)) || !Number.isFinite(Date.parse(raw)) ||
        new Date(raw).toISOString().slice(0,19)!==raw.slice(0,19) ||
        !calendarDay(cutoff) || raw.slice(0,10)>cutoff)
      return {...result,status:"retrieval date unavailable"};
    result.retrieved=raw;
  }
  if(!["available","partial","status unavailable","stale"].includes(status)) return result;
  if(!Array.isArray(feed.rows) || !calendarDay(cutoff))
    return {...result,status:status==="status unavailable"?status:"invalid rows"};
  const text=(s,max)=>typeof s==="string" && s.trim() && s.length<=max?s.trim():null;
  const amount=n=>Number.isFinite(n) && Math.abs(n)<1e18?n:null;
  const through=result.retrieved?.slice(0,10)||cutoff;
  for(const r of feed.rows) {
    if(!calendarDay(r?.date)) { result.rejected++;continue; }
    const currency=typeof r.currency==="string" && /^[A-Z]{3}$/.test(r.currency)?r.currency:null;
    if(kind==="economic") {
      const event=text(r.event,300);
      if(!event) { result.rejected++;continue; }
      result.rows.push({event,date:r.date,country:text(r.country,20)||"Global",
        previous:amount(r.previous),estimate:amount(r.estimate),actual:r.date<through?amount(r.actual):null});
      continue;
    }
    if(typeof r.symbol!=="string" || !/^[A-Za-z0-9.-]{1,19}$/.test(r.symbol)) { result.rejected++;continue; }
    const item={symbol:r.symbol,date:r.date,currency};
    if(kind==="dividend") {
      result.rows.push({...item,dividend:amount(r.dividend),
        paymentDate:calendarDay(r.paymentDate)?r.paymentDate:null});
    } else if(kind==="earnings") {
      const v=r.values;
      const values={epsEstimated:amount(v?.epsEstimated),revenueEstimated:amount(v?.revenueEstimated),
        epsActual:r.date<=through?amount(v?.epsActual):null,revenueActual:r.date<=through?amount(v?.revenueActual):null};
      result.rows.push({...item,values});
    }
  }
  if(!result.rows.length && status==="available") result.status=result.rejected?"invalid rows":"empty";
  return result;
}

function calendarSourceLabel(snapshot) {
  return snapshot.status+(snapshot.retrieved?" · retrieved "+snapshot.retrieved:"")+
    (snapshot.rejected?" · "+snapshot.rejected+" invalid rows skipped":"");
}

function renderEarningsCalendar() {
  const host = $("earnings-calendar");
  if (!host) return;
  host.replaceChildren();
  const calendar = calendarSnapshot(report.extended_research?.calendar,"earnings",report.as_of),
    query = $("news-query").value.trim().toLowerCase(),
    onlyWatched = $("news-scope").value === "watchlist",
    watchedTickers = new Set(
      report.rows.filter(isWatched).map((r) => r.ticker),
    );
  host.append(
    valElement(
      "p",
      "FMP calendar · " +
        calendarSourceLabel(calendar) +
        " · Scheduled dates can change. Empty actuals are not zeros.",
      "val-note",
    ),
  );
  const rows = (calendar.rows || []).filter(
    (r) =>
      (!query || r.symbol.toLowerCase().includes(query)) &&
      (!onlyWatched || watchedTickers.has(r.symbol)),
  );
  const counter=$("earnings-count");
  if(counter) counter.textContent=rows.length+(rows.length===1?" event":" events");
  if (!rows.length) {
    host.append(
      valElement(
        "p",
        "No earnings events available for this filter.",
        "val-note",
      ),
    );
    return;
  }
  host.append(
    renderFinancialTable({
      title: "Earnings calendar · reported source units",
      headers: [
        "Date",
        "Company",
        "Currency",
        "EPS estimate",
        "EPS actual",
        "Surprise (%)",
        "Revenue estimate (m)",
        "Revenue actual (m)",
      ],
      rows: rows.slice(0, 100).map((r) => {
        const v = r.values,
          surprise =
            Number.isFinite(v.epsActual) &&
            Number.isFinite(v.epsEstimated) &&
            v.epsEstimated !== 0
              ? (v.epsActual - v.epsEstimated) / Math.abs(v.epsEstimated)
              : null;
        return [
          r.date,
          r.symbol,
          r.currency || "Unspecified",
          valueCell(v.epsEstimated, "price"),
          valueCell(v.epsActual, "price"),
          valueCell(surprise, "percent"),
          valueCell(v.revenueEstimated),
          valueCell(v.revenueActual),
        ];
      }),
    }),
  );
  host.append(
    valElement(
      "p",
      "Up to 100 events displayed. EPS units follow the issuer/provider and are not assumed to be USD; revenue is displayed in millions of source currency.",
      "val-note",
    ),
  );
}

function analystRangeSnapshot(entry, ticker, cutoff) {
  const result = {status:typeof entry?.status==="string" ? entry.status : "unavailable",
    retrieved:null, rows:[], rejected:0, restricted:0};
  if (!calendarDay(cutoff)) return {...result,status:"cutoff unavailable"};
  if (typeof ticker!=="string" || !/^[A-Z0-9][A-Z0-9.-]{0,18}$/.test(ticker))
    return {...result,status:"issuer unavailable"};
  if (!["available","partial"].includes(result.status)) return result;
  const receipt = entry.retrieved_at_utc;
  if (typeof receipt!=="string" ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(receipt) ||
      !Number.isFinite(Date.parse(receipt)) || !calendarDay(receipt.slice(0,10)) ||
      new Date(receipt).toISOString().slice(0,19)!==receipt.slice(0,19) ||
      receipt.slice(0,10)>cutoff)
    return {...result,status:"retrieval date unavailable"};
  result.retrieved = receipt;
  if (!Array.isArray(entry.rows)) return {...result,status:"invalid rows"};
  const fields = ["revenueAvg","revenueLow","revenueHigh","epsAvg","epsLow","epsHigh",
    "numAnalystsRevenue","numAnalystsEps"];
  const ordered = (low,avg,high) => (low==null || high==null || low<=high) &&
    (low==null || avg==null || low<=avg) && (high==null || avg==null || avg<=high);
  const counts = ["numAnalystsRevenue","numAnalystsEps"];
  const records = new Map();
  for (const record of entry.rows) {
    const data = record?.values;
    if (record?.symbol!==ticker || !calendarDay(record?.date) ||
        (record.currency!=null && (typeof record.currency!=="string" || !/^[A-Z]{3}$/.test(record.currency))) ||
        !data || typeof data!=="object" || Array.isArray(data) ||
        fields.some(k=>data[k]!=null && (!Number.isFinite(data[k]) || Math.abs(data[k])>=1e18))) {
      result.rejected++;
      continue;
    }
    const v = Object.fromEntries(fields.map(k=>[k,data[k]??null]));
    const currency = record.currency??null;
    if (!ordered(v.revenueLow,v.revenueAvg,v.revenueHigh) || !ordered(v.epsLow,v.epsAvg,v.epsHigh) ||
        [v.revenueLow,v.revenueAvg,v.revenueHigh].some(x=>x!=null && x<0) ||
        counts.some(k=>v[k]!=null && (!Number.isInteger(v[k]) || v[k]<0 || v[k]>100000))) {
      result.rejected++;
      continue;
    }
    // A provider response may include counts without a reporting currency.
    // Avoid converting an unknown amount to USD by default.
    if (!currency) {
      for (const field of fields) if (!counts.includes(field)) v[field]=null;
    }
    if (!fields.some(k=>Number.isFinite(v[k]))) {result.rejected++;continue;}
    const key = record.date+"|"+currency;
    const item = {symbol:ticker,date:record.date,currency,values:v};
    const prev = records.get(key);
    if (prev===undefined) records.set(key,item);
    else if (prev===null || fields.some(k=>prev.values[k]!==v[k])) {
      // Conflicting observations in this edition have no independent vintage.
      result.rejected+=prev===null ? 1 : 2;
      records.set(key,null);
    }
  }
  result.rows = Array.from(records.values()).filter(Boolean).sort((a,b)=>
    a.date.localeCompare(b.date) || (a.currency||"").localeCompare(b.currency||""));
  result.restricted = result.rows.filter(item=>!item.currency).length;
  if (!result.rows.length) result.status=result.rejected?"invalid rows":"empty";
  return result;
}

function analystRangeText(v,kind) {
  const values = ["Low","Avg","High"].map(suffix=>v[kind+suffix]);
  if (!values.some(Number.isFinite)) return "Unavailable";
  return values.map(x=>Number.isFinite(x)?String(x):"—").join(" – ");
}

function renderAnalystRangeReview(host,row,entry,cutoff) {
  const snapshot = analystRangeSnapshot(entry,row.ticker,cutoff);
  const section = {
    title:"Annual analyst estimates",
    units:"Revenue in reported currency units. EPS in reported currency per share. Analyst counts in people.",
    note:"Financial Modeling Prep annual targets as retrieved. Filters match the displayed table.",
    headers:["Target date","Issuer","Currency","Revenue low / average / high",
      "EPS low / average / high","Revenue analysts","EPS analysts","FMP retrieved UTC"],
    rows:[]
  };
  const box=valElement("section",undefined,"analyst-range-review");
  box.id="analyst-range-review";
  box.append(valElement("h4","Annual analyst estimates and counts"),
    valElement("p","FMP annual targets at the retrieval time. Revenue uses currency units and EPS is per share. Past target dates are historical estimates. Ratings and revisions are outside this snapshot.","val-note"));
  const status=valElement("p","FMP analyst estimates · "+snapshot.status+
    (snapshot.retrieved?" · retrieved "+snapshot.retrieved:"")+
    (snapshot.rejected?" · "+snapshot.rejected+" invalid or conflicting records skipped":"")+
    (snapshot.restricted?" · Counts only where currency is missing.":""),"val-note");
  status.id="analyst-range-status";
  box.append(status);
  host.append(box);
  if (!snapshot.rows.length) return {section,snapshot};
  const controls=valElement("div",undefined,"val-controls");
  function filter(label,name,all,options) {
    const field=valElement("label",label), select=valElement("select");
    select.setAttribute("aria-label",name);
    select.add(new Option(all,"all"));
    for (const option of [...new Set(options)].sort()) select.add(new Option(option,option));
    field.append(select);
    controls.append(field);
    return select;
  }
  const year=filter("Target year","Analyst estimate year","All target years",snapshot.rows.map(r=>r.date.slice(0,4)));
  const currency=filter("Currency","Analyst estimate currency","All currencies",snapshot.rows.map(r=>r.currency||"Not supplied"));
  const table=valElement("div");
  function draw() {
    // The workbook consumes this same section object and therefore the same filtered rows.
    section.rows=snapshot.rows.filter(item=>
      (year.value==="all" || item.date.startsWith(year.value)) &&
      (currency.value==="all" || (item.currency||"Not supplied")===currency.value)).map(item=>[
        item.date,item.symbol,item.currency||"Not supplied",
        analystRangeText(item.values,"revenue"),analystRangeText(item.values,"eps"),
        item.values.numAnalystsRevenue??"Unavailable",item.values.numAnalystsEps??"Unavailable",
        snapshot.retrieved
      ]);
    table.replaceChildren(section.rows.length?renderFinancialTable(section):
      valElement("p","No estimates match this filter.","val-note"));
  }
  year.onchange=currency.onchange=draw;
  box.append(controls,table);
  draw();
  return {section,snapshot};
}

// Match the four observed datasets from fmp_research.py. Consensus targets
// can be future-dated and use the separate analystRangeSnapshot contract.
const FMP_OBSERVED_FIELDS = {
  "income-statement": ["revenue","operatingIncome","netIncome","epsDiluted","weightedAverageShsOut","weightedAverageShsOutDil"],
  "balance-sheet-statement": ["totalAssets","totalLiabilities","totalStockholdersEquity","cashAndCashEquivalents","shortTermDebt","longTermDebt","totalDebt"],
  "cash-flow-statement": ["operatingCashFlow","capitalExpenditure","freeCashFlow"],
  "shares-float": ["outstandingShares","floatShares","freeFloat"],
};

function statementProviderSnapshot(endpoint,entry,issuer,cutoff) {
  const result={status:"unavailable",retrieved:null,rows:[],rejected:0};
  if (!Object.hasOwn(FMP_OBSERVED_FIELDS,endpoint)) return result;
  if (entry?.status!=="available") {
    if (["empty","unconfigured","budget_exhausted","access_denied","rate_limited","invalid_request",
      "not_found","server_error","provider_error","oversized","invalid_json","invalid_schema",
      "network_error","failed","stale"].includes(entry?.status)) result.status=entry.status;
    return result;
  }
  const ticker=issuer?.ticker;
  const day=date=>calendarDay(date) && !date.startsWith("0000-");
  const cik=id=>(typeof id==="string" || Number.isSafeInteger(id)) && /^\d{1,10}$/.test(id) && Number(id)>0;
  const matches=r=>(r.cik===undefined || (cik(r.cik) && cik(issuer.cik) && Number(r.cik)===Number(issuer.cik))) &&
    (r.ticker===undefined || r.ticker===ticker) && (r.exchange===undefined || r.exchange===issuer.exchange);
  if (typeof ticker!=="string" || !/^[A-Z0-9][A-Z0-9.-]{0,18}$/.test(ticker) ||
      !matches(entry) || (entry.symbol!==undefined && entry.symbol!==ticker))
    return {...result,status:"issuer mismatch"};
  const utc=entry.retrieved_at_utc;
  if (!day(cutoff) || typeof utc!=="string" ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(utc) ||
      !day(utc.slice(0,10)) || !Number.isFinite(Date.parse(utc)) ||
      new Date(utc).toISOString().slice(0,19)!==utc.slice(0,19) || utc.slice(0,10)>cutoff)
    return {...result,status:"retrieval date unavailable"};
  result.retrieved=utc;
  if (!Array.isArray(entry.rows) || entry.rows.length>10) return {...result,status:"invalid rows"};
  const fields=FMP_OBSERVED_FIELDS[endpoint], periods=new Map();
  for (const row of entry.rows) {
    const data=row?.values;
    if (row?.symbol!==ticker || !matches(row) || !day(row.date) || row.date>utc.slice(0,10) ||
        (row.currency!=null && (typeof row.currency!=="string" || !/^[A-Z]{3}$/.test(row.currency))) ||
        !data || typeof data!=="object" || Array.isArray(data) ||
        fields.some(k=>data[k]!=null && (!Number.isFinite(data[k]) || Math.abs(data[k])>=1e18 ||
          (/shares|shsout/i.test(k) && data[k]<0))) ||
        (endpoint==="shares-float" && ((data.freeFloat!=null && (data.freeFloat<0 || data.freeFloat>100)) ||
          (data.floatShares!=null && data.outstandingShares!=null && data.floatShares>data.outstandingShares)))) {
      result.rejected++;
      continue;
    }
    // Counts and percentages need no currency. A missing currency cannot
    // support monetary amounts, including per-share earnings.
    const values={};
    for (const key of fields) {
      if (Object.hasOwn(data,key) && (row.currency || key==="freeFloat" || /shares|shsout/i.test(key)))
        values[key]=data[key]??null;
    }
    if (!Object.values(values).some(Number.isFinite)) {result.rejected++; continue;}
    const currency=row.currency??null, previous=periods.get(row.date);
    if (previous===undefined) periods.set(row.date,{symbol:ticker,date:row.date,currency,values});
    else if (!previous || previous.currency!==currency || fields.some(k=>previous.values[k]!==values[k])) {
      // No version or amendment order is supplied for duplicate dates.
      result.rejected+=previous?2:1;
      periods.set(row.date,null);
    }
  }
  result.rows=Array.from(periods.values()).filter(Boolean).sort((a,b)=>b.date.localeCompare(a.date));
  result.status=result.rows.length?"available":result.rejected?"invalid rows":"empty";
  return result;
}

function renderExtendedResearch(host, row, onSections) {
  if(report.sec_issuers) mountPublicFilings(host,row,report.as_of);
  renderSecComparison(host, row, report.as_of);
  host.append(
    valElement("h3", "FMP fundamentals, estimates & transcripts"),
    valElement(
      "p",
      "Additional provider figures are shown alongside SEC facts and do not overwrite them. Annual weighted-average diluted shares differ from current shares outstanding. Consensus estimates are not reported results or historical estimate revisions. Values are in source-currency millions except EPS, counts and percentages.",
      "val-note",
    ),
  );
  const research = row.fmp_research;
  if (!research) {
    host.append(
      valElement(
        "p",
        "Extended research has not been loaded for this company. Data & coverage lists the loaded research universe.",
        "val-alert",
      ),
    );
    onSections([]);
    return;
  }
  const sections = [], observations = {};
  for (const endpoint of Object.keys(FMP_OBSERVED_FIELDS)) {
    const entry = statementProviderSnapshot(endpoint,research[endpoint],row,report.as_of);
    observations[endpoint]=entry;
    host.append(
      line(
        endpoint.replaceAll("-", " "),
        entry.status +
          (entry.retrieved ? " · " + entry.retrieved : "") +
          (entry.rejected ? " · " + entry.rejected + " invalid or conflicting records withheld" : ""),
      ),
    );
    if (!entry.rows.length) continue;
    const section = {
      title: endpoint.replaceAll("-", " "),
      units: "Amounts and share counts in millions. EPS per share. Float percentage as reported.",
      note: "Financial Modeling Prep · "+row.ticker+" · retrieved "+entry.retrieved,
      headers: ["Period / observation date", "Metric", "Value", "Unit"],
      rows: entry.rows.flatMap((record) =>
        Object.entries(record.values).map(([key, value]) => [
          record.date,
          FMP_LABELS[key] || key.replace(/([A-Z])/g, " $1"),
          fmpValue(key, value),
          key==="freeFloat"?"%":/shares|shsout/i.test(key)?"million shares":
            record.currency+(key==="epsDiluted"?"/share":" million"),
        ]),
      ),
    };
    sections.push(section);
    host.append(renderFinancialTable(section));
  }
  const analystReview=renderAnalystRangeReview(host,row,research["analyst-estimates"],report.as_of);
  if (analystReview.snapshot.rows.length) sections.push(analystReview.section);
  const comparisons = [
    ["income-statement", "revenue", "revenue"],
    ["income-statement", "operatingIncome", "operating_income"],
    ["income-statement", "netIncome", "net_income"],
    ["balance-sheet-statement", "totalAssets", "assets"],
    ["balance-sheet-statement", "totalLiabilities", "liabilities"],
  ];
  const comparison = {
    title: "Same-period USD comparison · differences require review",
    note: "SEC and eligible Financial Modeling Prep observations. Difference equals FMP less SEC.",
    headers: ["Metric", "SEC ($m)", "FMP ($m)", "Difference ($m)"],
    rows: comparisons.map(([endpoint, field, metric]) => {
      const record = observations[endpoint].rows.find(
          (r) => r.date === row.period_end && r.currency === "USD",
        ),
        source = record?.values?.[field],
        sec = row.metrics?.[metric];
      return [
        metric,
        valueCell(sec),
        valueCell(source),
        valueCell(
          Number.isFinite(sec) && Number.isFinite(source) ? source - sec : null,
        ),
      ];
    }),
  };
  sections.push(comparison);
  host.append(renderFinancialTable(comparison));
  const metadata = research["earning-call-transcript-dates"] || {
    status: "unavailable",
    rows: [],
  };
  host.append(
    valElement("h4", "Earnings-call transcripts"),
    valElement(
      "p",
      "Transcript index: " +
        metadata.status +
        ". Full text is fetched only through your authenticated private research account. It is not embedded in the public dashboard or Excel export.",
      "val-note",
    ),
  );
  const reader = valElement("section", undefined, "transcript-reader");
  for (const record of (metadata.rows || []).slice(0, 8)) {
    const year = record.values.year,
      quarter = record.values.quarter;
    host.append(
      action(
        record.date +
          " · " +
          year +
          " Q" +
          quarter +
          " · Open private transcript",
        async () => {
          reader.replaceChildren(
            valElement("p", "Loading private transcript…", "val-note"),
          );
          try {
            const response = await fetch(
              "/api/fmp/transcript?" +
                new URLSearchParams({ symbol: row.ticker, year, quarter }),
              { credentials: "same-origin", redirect: "error" },
            );
            if (response.status === 401)
              throw Error(
                "Sign in under Data & coverage to read private transcripts.",
              );
            let data;
            try {
              data = await response.json();
            } catch {
              throw Error("Private transcript service is not configured.");
            }
            if (!response.ok)
              throw Error(data.error || "Transcript request failed.");
            const label = valElement("label", "Find in transcript"),
              input = document.createElement("input"),
              content = valElement("pre", data.content);
            input.type = "search";
            input.setAttribute("aria-label", "Find in private transcript");
            label.append(input);
            const status = valElement(
              "p",
              "Use a word or phrase to find matching transcript paragraphs.",
              "val-note",
            );
            input.oninput = () => {
              const q = input.value.trim().toLowerCase();
              const paragraphs = data.content.split(/\n+/),
                matches = q
                  ? paragraphs.filter((p) => p.toLowerCase().includes(q))
                  : paragraphs;
              content.textContent = matches.join("\n\n");
              status.textContent = q
                ? matches.length + " matching paragraphs"
                : "Full transcript";
            };
            reader.replaceChildren(
              valElement(
                "h4",
                data.symbol + " · " + data.year + " Q" + data.quarter,
              ),
              valElement(
                "p",
                "FMP transcript · " + data.date + " · Private account access",
                "val-note",
              ),
              label,
              status,
              content,
            );
            reader.append(
              action("Download private transcript", () =>
                saveDownload(
                  data.content,
                  row.ticker + "-" + year + "-Q" + quarter + "-transcript.txt",
                  "text/plain",
                ),
              ),
            );
          } catch (error) {
            reader.replaceChildren(valElement("p", error.message, "val-alert"));
          }
        },
      ),
    );
  }
  host.append(reader);
  sections.push({
    title: "Extended research provenance",
    headers: ["Field", "Value"],
    rows: [
      ["Provider", "Financial Modeling Prep"],
      ["Company", row.ticker],
      ["Report cutoff", report.as_of],
      ["FMP analyst availability", analystReview.snapshot.status],
      ["Analyst retrieval UTC", analystReview.snapshot.retrieved||"No eligible receipt"],
      [
        "Period basis",
        "Annual source statements and annual consensus estimates; not NTM.",
      ],
      [
        "Reconciliation",
        "Review issuer currency, period and definitions before using source differences.",
      ],
      [
        "Transcripts",
        "Full text excluded from this export; private reader only.",
      ],
    ],
  });
  onSections(sections);
}

// SEC complete submissions are untrusted local text. Never mount their HTML.
function secSubmissionReview(source, issuer, cutoff, notesOnly = false) {
  if (typeof source !== "string" || source.length > 25000000)
    throw Error("Use a complete EDGAR submission up to 25 MB.");
  const header = source.match(/<SEC-HEADER>([\s\S]*?)<\/SEC-HEADER>/i)?.[1];
  if (!header) throw Error("Missing SEC header. Use the complete submission text file.");
  function field(label) {
    const lines = header.split(/\r?\n/).map(s => s.trim()).filter(s => s.startsWith(label + ":"));
    if (lines.length !== 1) throw Error("Missing or ambiguous " + label + ".");
    return lines[0].slice(label.length + 1).trim();
  }
  function date(s) {
    const iso = s.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(Date.parse(iso)) ||
        new Date(iso).toISOString().slice(0,10) !== iso) throw Error("Invalid filing date.");
    return iso;
  }
  const cik = field("CENTRAL INDEX KEY"), accession = field("ACCESSION NUMBER");
  if (!/^\d{10}$/.test(cik) || cik !== String(issuer).padStart(10,"0") || !Number(cik))
    throw Error("This submission does not identify the selected issuer.");
  if (!/^\d{10}-\d{2}-\d{6}$/.test(accession)) throw Error("Invalid accession.");
  const form = field("CONFORMED SUBMISSION TYPE");
  if (!/^(10-K|10-Q|8-K)(\/A)?$/.test(form)) throw Error("Use a 10-K, 10-Q, 8-K or amendment.");
  const filed = date(field("FILED AS OF DATE")), period = date(field("CONFORMED PERIOD OF REPORT"));
  if (filed > date(cutoff) || period > filed) throw Error("Outside the filing cutoff or inconsistent period.");
  const url = "https://www.sec.gov/Archives/edgar/data/" + Number(cik) + "/" +
    accession.replaceAll("-", "") + "/" + accession + "-index.htm";
  const documents = source.split(/<DOCUMENT>/i).slice(1);
  const primary = documents.filter(doc => doc.match(/^\s*<TYPE>([^\r\n]+)/im)?.[1].trim() === form &&
    /^\s*<SEQUENCE>1\s*$/im.test(doc));
  if (primary.length !== 1) throw Error("Expected one matching primary filing document.");
  const raw = primary[0].match(/<TEXT>([\s\S]*?)<\/TEXT>/i)?.[1];
  if (!raw) throw Error("Primary document has no text.");
  if (notesOnly===true || notesOnly==="auditors") {
    if (!form.startsWith("10-K")) throw Error(notesOnly==="auditors"?"Auditor history requires a 10-K or 10-K/A.":"Annual notes require a 10-K or 10-K/A.");
    if (notesOnly==="auditors")
      return {cik,accession,form,period,filed,url,auditor:annualSecNotes(raw,cik,period,true)};
    return {cik, accession, form, period, filed, url, notes:annualSecNotes(raw,cik,period)};
  }
  function readLines(raw) {
  const clean = raw.replace(/<(script|style|ix:header|ix:hidden)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<\/?(?:p|div|li|br|h[1-6]|tr|table)\b[^>]*>/gi, "\n")
    .replace(/<[^<>]+>/g, " ").replace(/&(?:nbsp|#160|#xa0);/gi, " ")
    .replace(/&(?:#8217|rsquo);/gi, "'").replace(/&(?:mdash|ndash|#821[12]|#x201[34]);/gi, "—")
    .replace(/&amp;/gi, "&");
  const lines = clean.split(/\r?\n/).map(s => s.replace(/\s+/g, " ").trim()).filter(Boolean);
  if (lines.length > 150000) throw Error("Too many document lines for this view.");
  return lines;
  }
  const lines=readLines(raw);
  if (notesOnly==="passages") {
    const matches=filingPassages(lines,form);
    for (const doc of documents) {
      const type=doc.match(/^\s*<TYPE>(EX-10(?:[.\-]\d+)?)\s*$/im)?.[1];
      const sequence=doc.match(/^\s*<SEQUENCE>(\d+)\s*$/im)?.[1];
      if (!type || !sequence || sequence==="1") continue;
      const contract=doc.match(/<TEXT>([\s\S]*?)<\/TEXT>/i)?.[1];
      if (!contract) continue;
      matches.push(...filingPassages(readLines(contract),type+" #"+sequence,true));
      if (matches.length>2000) throw Error("Too many passage candidates. Review individual contracts.");
    }
    return {cik,accession,form,period,filed,url,matches};
  }
  const kinds = form.startsWith("8-K") ? {
    "1.03": ["Bankruptcy or receivership", /bankruptcy|receivership/i],
    "2.05": ["Exit or disposal activities", /^item\s+2\.05\s*[.\-:–—|]*\s*costs? associated with exit or disposal activities\b/i],
    "4.01": ["Auditor changes", /accountant|auditor/i],
    "5.02": ["Directors and officers", /director|officer|compensatory/i],
  } : {
    "1A": ["Risk factors", /risk factors/i],
    [form.startsWith("10-K") ? "3" : "1"]: ["Legal proceedings", /legal proceedings/i],
    ...(form.startsWith("10-K") ? {"9": ["Auditor changes", /accountant/i]} : {}),
  };
  const sections = [];
  let current;
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^item\s+(\d{1,2}(?:\.\d{2}|[a-z])?)(?=[\s.\-:–—]|$)/i);
    if (current?.item==="2.05" && /^(?:forward[- ]looking statements|safe harbor statement|signatures?)[.:]?$/i.test(lines[i])) current=null;
    if (match || /^(?:part [ivx]+\b|signatures?$|exhibit index$)/i.test(lines[i])) {
      current = null;
      if (!match) continue;
      const item = match[1].toUpperCase(), spec = kinds[item];
      if (!spec || !spec[1].test((lines[i] + " " + (lines[i+1] || "")).slice(0,250))) continue;
      // An index entry with the title on its own line has no narrative.
      const titleLines=item==="2.05" && !spec[1].test(lines[i]) ? 2 : 1;
      current = { item, topic:spec[0], line:i+1, paragraphs:[], titleLines };
      sections.push(current);
    }
    if (current) current.paragraphs.push(lines[i]);
  }
  // Index entries often duplicate headings. Keep the longest matching body and
  // show the candidate count so an analyst can check the filing for omissions.
  const items = [];
  for (const item of Object.keys(kinds)) {
    const candidates = sections.filter(s => s.item === item);
    const matches = candidates.filter(s => item!=="2.05" || s.paragraphs.length>s.titleLines)
      .map(({titleLines,...s}) => ({...s, length:s.paragraphs.join(" ").length})).sort((a,b) => b.length-a.length);
    if (matches[0]?.length >= 60 && matches[0].paragraphs.length >= 2)
      items.push({...matches[0], candidates:candidates.length});
  }
  if (!items.length) throw Error("No supported section with a readable body. Check the original filing.");
  items.sort((a, b) => a.line - b.line);
  return { cik, accession, form, period, filed, url, items };
}

function secSectionChanges(earlier, later) {
  const count = rows => {
    const map = new Map();
    for (const row of rows) map.set(row, (map.get(row) || 0) + 1);
    return map;
  };
  function unmatched(rows, other) {
    const left = count(other);
    return rows.filter(row => {
      if (!left.get(row)) return true;
      left.set(row, left.get(row) - 1);
      return false;
    });
  }
  return { removed:unmatched(earlier, later), added:unmatched(later, earlier) };
}

function renderSecComparison(host, row, cutoff) {
  const box = valElement("details"), grid = valElement("div", undefined, "scan-grid");
  box.id = "sec-compare";
  host.append(box);
  const files = valElement("input"), through = valElement("input"), output = valElement("div");
  files.type = "file"; files.multiple = true; files.accept = ".txt";
  through.type = "date"; through.max = through.value = cutoff;
  output.setAttribute("aria-live","polite");
  for (const [name,input] of [["EDGAR submissions",files],["Filed through",through]]) {
    const label = valElement("label", name);
    input.setAttribute("aria-label",name);
    label.append(input); grid.append(label);
  }
  let generation = 0;
  function clear() { generation++; output.replaceChildren(); }
  files.onchange = through.oninput = clear;
  async function read(notesOnly) {
    clear();
    const ticket = generation;
    try {
      const selected = [...files.files];
      if (!selected.length || selected.length > 8 || selected.some(f => f.size > 25000000) ||
          selected.reduce((n,f) => n+f.size,0) > 50000000)
        throw Error("Choose 1–8 submissions up to 25 MB each and 50 MB total.");
      if (!through.value || through.value > cutoff) throw Error("Use a date within the report cutoff.");
      const reports = [];
      for (const file of selected) {
        const text = await file.text();
        if (ticket !== generation) return;
        const r = secSubmissionReview(text, row.cik, through.value, notesOnly);
        if (reports.some(s => s.accession === r.accession)) throw Error("Duplicate accession.");
        reports.push(r);
      }
      reports.sort((a,b) => a.filed.localeCompare(b.filed) || a.accession.localeCompare(b.accession));
      if (notesOnly==="passages") {renderFilingPassages(output,reports);return;}
      if (notesOnly==="auditors") {renderAuditorHistory(output,reports);return;}
      if (notesOnly) {
        output.append(valElement("p","Reported USD facts only. Check members for overlap, omissions and eliminations. Maturity buckets may be incomplete. Each filing stands alone.","val-note"),
          ...reports.map(renderNoteTables));
        return;
      }
      const topics = new Set(reports.flatMap(r => r.items.map(s => s.topic)));
      const select = valElement("select"), result = valElement("div");
      select.setAttribute("aria-label", "Disclosure topic");
      for (const topic of topics) select.append(valElement("option",topic));
      output.append(select,result);
      function show() {
        result.replaceChildren();
        let prev = null;
        for (const r of reports) {
          const item = r.items.find(s => s.topic === select.value);
          const link = valElement("a",r.accession);
          link.href = r.url; link.target = "_blank"; link.rel = "noopener noreferrer";
          const title = valElement("p", r.form + " · filed " + r.filed + " · report " + r.period + " · ");
          title.append(link);
          result.append(title);
          if (!item) {
            result.append(valElement("p","No matching section extracted. The event status is unknown.","val-note"));
            prev = null;
            continue;
          }
          result.append(valElement("p","Item " + item.item + " · normalized line " + item.line +
            " · " + item.candidates + " heading(s) · longest match shown","val-note"));
          if(item.item==="2.05") result.append(valElement("p",
            "Exit costs can include facility closures. Verify the affected parties, workforce scope and implementation status in the source.","val-note"));
          function excerpts(name, paragraphs, expanded) {
            const group = valElement("details");
            group.open = expanded;
            group.append(valElement("summary",name + " · " + paragraphs.length + " lines"));
            let index = 0;
            function more() {
              button.remove();
              for (const p of paragraphs.slice(index,index+12)) {
                const line = valElement("p",p);
                line.style.overflowWrap = "anywhere";
                group.append(line);
              }
              index += 12;
              if (index < paragraphs.length) group.append(button);
            }
            const button = action("Next 12 lines",more);
            more();
            result.append(group);
          }
          if (prev && prev.filed < r.filed && prev.family === r.form.split("/")[0]) {
            const diff = secSectionChanges(prev.paragraphs,item.paragraphs);
            excerpts("Removed from " + prev.accession,diff.removed,true);
            excerpts("Added in " + r.accession,diff.added,true);
          } else if (prev) {
            result.append(valElement("p","Different form families or same filing date. Compare manually.","val-note"));
          }
          excerpts("Extracted text",item.paragraphs,reports.length === 1);
          prev = { ...item, filed:r.filed, accession:r.accession, family:r.form.split("/")[0] };
        }
      }
      select.onchange = show;
      show();
    } catch (e) {
      if (ticket === generation) output.replaceChildren(valElement("p",e.message,"val-alert"));
    }
  }
  box.append(valElement("summary","SEC filing comparison · optional private documents for risks, legal proceedings, auditors and 8-K items"),
    valElement("p",row.ticker+" · Select local complete submission .txt files for one issuer. Review extracted passages at the source. Heading matches are leads only. Formatting changes can produce differences. No uploads or exports.","val-note"),
    grid,action("Read filing sections",() => read(false)),
    action("Review events and covenants",()=>read("passages")),
    action("Annual XBRL notes",() => read(true)),action("Auditor history",()=>read("auditors")),
    valElement("p","10-K inline XHTML · segment and geographic revenue, debt maturities and stock compensation · USD","val-note"),output);
}
// Parse only the primary XML-compatible annual inline document. Never create a
// browsing context for a filing or import any of its nodes into the dashboard.
function annualSecNotes(raw, cik, period, auditorsOnly=false) {
  if (raw.length > 12000000 || /<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(raw))
    throw Error("Use an XML-compatible primary document under 12 MB without DTDs.");
  const doc = new DOMParser().parseFromString(raw.trim(), "application/xml");
  if (doc.getElementsByTagName("parsererror").length || doc.getElementsByTagName("*").length > 180000)
    throw Error("Unsupported annual XML document. Review the original notes.");
  const instance = "http://www.xbrl.org/2003/instance";
  const ix = "http://www.xbrl.org/2013/inlineXBRL";
  const dim = "http://xbrl.org/2006/xbrldi";
  const nodes = (root,ns,key) => [...root.getElementsByTagNameNS(ns,key)];
  function single(root,ns,key) {
    const list = nodes(root,ns,key);
    return list.length===1 ? list[0].textContent.trim() : null;
  }
  function resolve(el,name) {
    const match = /^([\w.-]+):([\w.-]+)$/.exec(name || "");
    return match ? [el.lookupNamespaceURI(match[1]),match[2]] : [null,null];
  }
  const gaap = /^https?:\/\/fasb\.org\/us-gaap\/20\d\d(?:-\d\d-\d\d)?$/;
  const axisNS = /^https?:\/\/fasb\.org\/(?:us-gaap|srt)\/20\d\d(?:-\d\d-\d\d)?$/;
  const ids = new Set(), dollars = new Set(), contexts = new Map();
  function unique(el) {
    const id = el.getAttribute("id");
    if (!id || ids.has(id)) throw Error("Missing or duplicated XBRL context or unit.");
    ids.add(id);
    return id;
  }
  for (const unit of nodes(doc,instance,"unit")) {
    const id = unique(unit), measures = nodes(unit,instance,"measure");
    if (measures.length !== 1 || unit.children.length !== 1 || measures[0].parentNode !== unit) continue;
    const [ns,code] = resolve(measures[0],measures[0].textContent.trim());
    if (ns === "http://www.xbrl.org/2003/iso4217" && code === "USD") dollars.add(id);
  }
  for (const ctx of nodes(doc,instance,"context")) {
    const id = unique(ctx), ident = nodes(ctx,instance,"identifier");
    if (ident.length !== 1 || !/^https?:\/\/www\.sec\.gov\/CIK$/.test(ident[0].getAttribute("scheme")) ||
        ident[0].textContent.trim() !== cik || nodes(ctx,instance,"scenario").length ||
        nodes(ctx,dim,"typedMember").length) continue;
    const start = single(ctx,instance,"startDate"), end = single(ctx,instance,"endDate");
    const instant = single(ctx,instance,"instant");
    const days = (Date.parse(period)-Date.parse(start))/86400000+1;
    if (auditorsOnly && (nodes(ctx,instance,"period").length!==1 ||
        nodes(ctx,instance,"startDate").length!==1 || nodes(ctx,instance,"endDate").length!==1 ||
        nodes(ctx,instance,"instant").length || nodes(ctx,instance,"segment").length)) continue;
    const annual = end === period && /^\d{4}-\d\d-\d\d$/.test(start) && days >= 350 && days <= 380 &&
      new Date(start).toISOString().slice(0,10) === start && !instant;
    if (!annual && (instant !== period || start || end)) continue;
    const members = nodes(ctx,dim,"explicitMember"), segments = nodes(ctx,instance,"segment");
    if (members.length > 1 || segments.length !== members.length ||
        segments.some(s => s.children.length !== 1 || members[0].parentNode !== s)) continue;
    let group = "Consolidated", member = "", namespace = "";
    if (members.length) {
      const m = members[0], [ns,axis] = resolve(m,m.getAttribute("dimension"));
      if (!axisNS.test(ns) || !["StatementBusinessSegmentsAxis","StatementGeographicalAxis"].includes(axis)) continue;
      group = axis === "StatementBusinessSegmentsAxis" ? "Business segments" : "Geographic revenue";
      [namespace,member] = resolve(m,m.textContent.trim());
      if (!namespace || !member) continue;
    }
    contexts.set(id,{annual,start,group,member,namespace});
  }
  if (auditorsOnly) {
    const entries=[];
    for (const el of nodes(doc,ix,"nonNumeric")) {
      const [ns,tag]=resolve(el,el.getAttribute("name"));
      if (!/^https?:\/\/xbrl\.sec\.gov\/dei\/20\d\d(?:-\d\d-\d\d)?$/.test(ns) ||
          !["AuditorName","AuditorLocation","AuditorFirmId"].includes(tag)) continue;
      const ref=el.getAttribute("contextRef"), ctx=contexts.get(ref);
      if (!ctx?.annual || ctx.member) continue;
      if (el.children.length || ["format","continuedAt","target"].some(key=>el.hasAttribute(key)) ||
          el.hasAttributeNS("http://www.w3.org/2001/XMLSchema-instance","nil"))
        return {reason:"Unsupported auditor tag"};
      entries.push({ns,ref,start:ctx.start,tag,value:el.textContent.trim().replace(/\s+/g," ")});
    }
    return auditorIdentity(entries);
  }
  const revenue = ["RevenueFromContractWithCustomerExcludingAssessedTax","Revenues","SalesRevenueNet"];
  const debt = ["NextTwelveMonths","YearTwo","YearThree","YearFour","YearFive","AfterYearFive"]
    .map(s => "LongTermDebtMaturitiesRepaymentsOfPrincipalIn" + s);
  debt[5] = "LongTermDebtMaturitiesRepaymentsOfPrincipalAfterYearFive";
  const facts = new Map();
  for (const f of nodes(doc,ix,"nonFraction")) {
    const [ns,tag] = resolve(f,f.getAttribute("name"));
    const context = f.getAttribute("contextRef"), c = contexts.get(context);
    if (!gaap.test(ns) || !c || !dollars.has(f.getAttribute("unitRef"))) continue;
    const turnover = revenue.includes(tag), comp = tag === "ShareBasedCompensation";
    if (turnover ? !c.annual : c.member || (comp ? !c.annual : !debt.includes(tag) || c.annual)) continue;
    const format = f.getAttribute("format"), scale = f.getAttribute("scale") ?? "0";
    const [registry,style] = resolve(f,format);
    const text = f.textContent.trim(), sign = f.getAttribute("sign");
    if (f.hasAttributeNS("http://www.w3.org/2001/XMLSchema-instance","nil") ||
        f.hasAttribute("continuedAt") || f.children.length ||
        (format && (!/^https?:\/\/www\.xbrl\.org\/inlineXBRL\/transformation\//.test(registry) ||
          !["num-dot-decimal","numdotdecimal"].includes(style))) ||
        !/^-?\d{1,2}$/.test(scale) || Math.abs(Number(scale)) > 12 ||
        !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text) ||
        (sign !== null && sign !== "-")) continue;
    const value = Number(text.replaceAll(",","")) * 10 ** Number(scale) * (sign === "-" ? -1 : 1);
    if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) continue;
    const key = JSON.stringify([tag,c.start,c.group,c.namespace,c.member]);
    if (facts.has(key) && facts.get(key).value !== value)
      throw Error("Conflicting values for a disclosure. Inspect the source.");
    facts.set(key,{...c,context,tag,value});
  }
  const rows = [...facts.values()];
  if (!rows.length || rows.length > 400) throw Error("No supported annual USD notes or too many values. Check the filing.");
  const bridges = [];
  for (const tag of revenue) {
    const entries = rows.filter(f => f.tag === tag);
    for (const start of new Set(entries.map(f => f.start))) {
      const same = entries.filter(f => f.start === start);
      const total = same.find(f => !f.member)?.value;
      for (const group of ["Business segments","Geographic revenue"]) {
        const parts = same.filter(f => f.group === group);
        if (!parts.length) continue;
        const sum = parts.reduce((n,f) => n+f.value,0);
        if (Math.abs(sum)>Number.MAX_SAFE_INTEGER) throw Error("Component sum exceeds the supported range.");
        bridges.push({tag,start,group,sum,total,gap:total === undefined ? null : total-sum});
      }
    }
  }
  return {rows,bridges};
}

// Keep the three DEI facts in one consolidated duration context. Never fill
// missing fields from a prior filing, amended period or similarly named firm.
function auditorIdentity(entries) {
  if (!entries.length) return {reason:"No eligible auditor facts"};
  const {ref,start,ns}=entries[0], fields=new Map();
  for (const fact of entries) {
    if (fact.ns!==ns || fact.ref!==ref || fact.start!==start)
      return {reason:"Multiple auditor contexts"};
    if (fields.has(fact.tag) && fields.get(fact.tag)!==fact.value)
      return {reason:"Conflicting auditor facts"};
    fields.set(fact.tag,fact.value);
  }
  const id=fields.get("AuditorFirmId"), name=fields.get("AuditorName"), location=fields.get("AuditorLocation");
  if (!id || !name || !location) return {reason:"Incomplete auditor facts"};
  if (!/^[1-9]\d*$/.test(id) || id.length>20 ||
      ![name,location].every(v=>/^[\p{L}\p{N}].{0,149}$/u.test(v)))
    return {reason:"Invalid auditor facts"};
  return {ref,start,id,name,location};
}

function auditorHistory(reports) {
  const rows=[...reports].sort((a,b)=>a.period.localeCompare(b.period) || a.filed.localeCompare(b.filed));
  return rows.map((r,i)=>{
    const prev=rows[i-1], a=r.auditor;
    const revision=row=>row.form.endsWith("/A") || rows.some(other=>other!==row && other.period===row.period);
    let status=a.reason;
    if (!status) {
      if (revision(r)) status="Review filing versions";
      else if (!prev) status="First supplied period";
      else if (prev.cik!==r.cik || prev.auditor.reason || revision(prev) || prev.filed>=r.filed ||
               Date.parse(a.start)-Date.parse(prev.period)!==86400000) status="No comparable prior period";
      else if (a.id!==prev.auditor.id) status="Different firm ID";
      else if (a.name!==prev.auditor.name || a.location!==prev.auditor.location) status="Same ID · details differ";
      else status="Same firm ID";
    }
    return {report:r,status};
  });
}

function renderAuditorHistory(host,reports) {
  const rows=auditorHistory(reports).map(({report:r,status})=>{
    const a=r.auditor, link=valElement("a",r.accession);
    link.href=r.url;link.target="_blank";link.rel="noopener noreferrer";
    return [r.period,a.name||"—",a.id||"—",a.location||"—",status,r.form,r.filed,link,a.start||"—",a.ref||"—"];
  });
  host.append(valElement("p","Auditor history · SEC DEI · supplied filings only. Compare adjacent annual periods by reported PCAOB firm ID. Check appointment and resignation dates in Items 9 and 4.01. No tenure inferred.","val-note"),
    terminalTable(["Period end","Auditor","PCAOB ID","Location","Comparison","Form","Filed","SEC index","Period start","Context"],rows));
}

function renderNoteTables(r) {
  const box = valElement("div");
  const money = v => v == null ? "Unavailable" : v.toLocaleString("en-US",{maximumFractionDigits:4});
  const link = valElement("a", r.accession);
  link.href=r.url; link.target="_blank"; link.rel="noopener noreferrer";
  const title = valElement("p",r.form + " · filed " + r.filed + " · period ended " + r.period + " · ");
  title.append(link);
  box.append(title);
  for (const b of r.notes.bridges)
    box.append(valElement("p", b.group+" · "+b.tag+" · from "+b.start+" · disclosed sum USD "+money(b.sum)+
      " · consolidated "+money(b.total)+" · residual "+money(b.gap),"val-note"));
  box.append(renderFinancialTable({title:"Annual USD notes · unreported buckets remain unknown",
    headers:["Disclosure","Member / scope","Start","USD","XBRL context"],
    rows:r.notes.rows.map(f => [f.tag, f.member ? f.group+" · "+f.member : "Consolidated",
      f.start ?? "At period end", money(f.value), "ID · " + f.context])}));
  return box;
}

// Candidate lines are never promoted to facts. Preserve conflicting amendments.
function passageDate(line) {
  const months="january february march april may june july august september october november december".split(" ");
  const dates=[...line.matchAll(/\beffective(?: as of| on)?\s+(?:(\d{4}-\d\d-\d\d)|([a-z]+)\s+(\d{1,2}),\s+(\d{4}))\b/gi)];
  if (dates.length!==1) return null;
  const [,iso,month,day,year]=dates[0];
  const value=iso || [year,String(months.indexOf(month.toLowerCase())+1).padStart(2,"0"),day.padStart(2,"0")].join("-");
  return Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value ? value : null;
}

// A leading date can describe a decision or notice before any workers leave.
// Keep it out of the effective-date field and never infer it from the filing date.
function workforceMilestone(line) {
  const scheduled=[...line.matchAll(/\b(?:to be implemented|scheduled for implementation) on (\d{4}-\d\d-\d\d|[a-z]+\s+\d{1,2},\s+\d{4})\b/gi)];
  if(scheduled.length) {
    const day=scheduled.length===1 && passageDate("effective "+scheduled[0][1]);
    return day && !/\b(?:postponed|delayed|cancell?ed|previously|rescheduled|abandoned|withdrawn|was|were)\b/i.test(line)
      ?"Planned implementation date cue "+day:"";
  }
  // A filing paragraph may start with an unrelated introductory sentence.
  // Do not choose between multiple dated sentences or combine different events.
  const starts=line.split(/[.!?]\s+(?=On\s+)/i);
  if(starts.length>2 || starts.length===2 && (/^On\s/i.test(starts[0]) ||
     /\b(?:work[ -]?force|layoffs?|laid off|reduction in force|job cuts?)\b/i.test(starts[0]))) return "";
  const lead=starts.at(-1).match(/^On\s+(\d{4}-\d\d-\d\d|[a-z]+\s+\d{1,2},\s+\d{4}),?\s+(.+)$/i);
  if (!lead) return "";
  const day=passageDate("effective "+lead[1]);
  // Require a single event verb near the leading date in the first sentence.
  const clause=lead[2].split(/[!?]|\.\s+(?=[A-Z])/)[0];
  if(!/\b(?:work[ -]?force|layoffs?|laid off|reduction in force|job cuts?)\b/i.test(clause) &&
      !/\bnotified \d[\d,]* (?:affected )?employees\b[^.!?]{0,95}\bemployment will be terminated\b/i.test(clause)) return "";
  const actions=[...clause.matchAll(/\b(approved|announced|notified|implemented|completed|laid off)\b/gi)];
  if(!day || actions.length!==1 || actions[0].index>120 ||
     /\b(?:not|never|no|may|might|could|would|if|previously|until|after|before|prior|expects?|intends?)\b/i.test(clause) ||
     /\b(?:\d{4}-\d\d-\d\d|[a-z]+\s+\d{1,2},\s+\d{4})\b/i.test(clause)) return "";
  const names={approved:"Approval",announced:"Announcement",notified:"Notice",
    implemented:"Implementation",completed:"Completion","laid off":"Layoff"};
  return names[actions[0][1].toLowerCase()]+" date cue "+day;
}

// Language cues apply only to a quoted line. Never infer the employer or legal result.
function disclosureCue(line,topic) {
  const wording=line.replace(/\bMay\s+\d{1,2},\s+\d{4}\b/gi," ")
    .replace(/\b(?:approved|implemented) (?:a|the) plan to\b/gi," ");
  const possible=/\b(may|might|could|would|if|potential|proposed|expects? to|plans? to(?! date\b)|intends? to|seeks? to|pending)\b/i.test(wording);
  const denied=/\b(not|never|no|neither|without|denied)\b/i.test(line);
  if(topic==="Regulatory") {
    const ended=/\b(terminat(?:e|ed|ing|ion)|rescind(?:ed)?|lifted|expired|withdrawn|dismissed|vacated)\b/i.test(line);
    // Announcing an event does not itself initiate a regulatory action.
    const action=line.replace(/\bissued (?:an? |the )?(?:news|press) release\b/gi," ");
    const opened=/\b(issued|issuance|entered into|initiated|commenced|imposed|opened)\b/i.test(action);
    const conditionalEnd=/\b(?:until|unless|subject to|request(?:ed|ing)?|seeking|seek)\b/i.test(line);
    const amended=/\bamend(?:ed|ment|ments|ing)\b[^.!?]{0,100}\bconsent orders?\b|\bconsent orders?\b[^.!?]{0,45}\b(?:was|were|as) amended\b/i.test(line);
    if(denied || possible || ended && (amended || opened || conditionalEnd ||
        /\b(?:will|would|should|expected to|when|upon|once|following a request)\b/i.test(wording))) return "Disposition uncertain";
    if(amended) return "Amendment language";
    return ended?"Termination language":opened?"Initiation language":"Disposition unspecified";
  }
  if(topic==="Workforce") {
    const third=/\b(?:suppliers?|customers?|clients?|competitors?|contractors?|subsidiar(?:y|ies)|vendors?)\b/i.test(line);
    const self=/\b(we|our|the company|the registrant)\b/i.test(line);
    const who=third?"Other party mentioned":self?"Issuer wording":"Party unresolved";
    // An expected completion is not evidence the reduction happened. Keep
    // explicit implementation followed by projected savings distinguishable.
    const forecast=/\b(?:will|may|might|would|could|should) (?:have been|be) separated\b/i.test(line) ||
      /\b(?:will|shall|would|should|can|could|may|might|to)\s+(?:have\s+)?(?:be|been)\s+(?:fully\s+)?(?:completed|eliminated|laid off)\b/i.test(line) ||
      /\b(?:expects?|anticipates?|estimates?|believes?)\s+that\b[^.!?]*\b(?:completed|implemented|eliminated|laid off)\b/i.test(line);
    const status=denied || possible || forecast?"Check qualification":/\b(?:to be implemented|scheduled for implementation|will be implemented)\b/i.test(line)?
      "Plan wording":/\b(?:implemented|completed|laid off|eliminated|(?:have been|were) separated under (?:a|the) restructuring plan)\b/i.test(line)?
      "Implementation wording":/\bapproved\b/i.test(line)?"Approval wording":
      /\bnotified\b/i.test(line)?"Notification wording":
      /\b(?:planned|plan to|plans? for|will (?:reduce|eliminate|lay off|cut|terminate|implement)|scheduled for implementation|to be implemented)\b/i.test(line)?"Plan wording":"Status unresolved";
    const pct=line.match(/\b(?:100(?:\.0+)?|\d{1,2}(?:\.\d+)?)\s*%/g) || [];
    const percentage=pct.length===1?"Percentage mentioned "+pct[0]:pct.length?"Multiple percentages":"";
    const timing=/\beffective immediately\b/i.test(line)?"Relative date only":"";
    const milestone=third || denied || possible || forecast?"":workforceMilestone(line);
    return [who,status,percentage,timing,milestone].filter(Boolean).join(" · ");
  }
  if(topic==="Tone" && /\bmaterial weakness(?:es)?\b/i.test(line)) {
    // "Not effective" can affirm a weakness. Future remediation is neither
    // a clean controls opinion nor evidence that work is already complete.
    if(/\b(?:will|would|could|may|might|expects? to|intends? to|plans? to) (?:successfully )?remediate\b/i.test(line) ||
        /\b(?:timely (?:and effectively )?remediate any|remediation (?:plan|of these)) material weaknesses\b/i.test(line))
      return "Prospective remediation";
    if(/\b(?:disclosure controls and procedures|internal control over financial reporting) (?:was|were|is|are) not effective\b/i.test(line) &&
        /\b(?:because of|due to) (?:the (?:existence|identification) of )?(?:(?:a|the) )?material weakness(?:es)?\b/i.test(line)) {
      const other=line.replace(/\bnot effective\b/i,"");
      return possible || /\b(?:no|not|never|denied|without|neither|if|assuming|would|unless|previously)\b/i.test(other)
        ? "Qualified conclusion" : "Adverse controls conclusion";
    }
    // Auditors describe testing for a risk even in a clean opinion.
    // Preserve mixed findings for review instead of discarding the passage.
    if (/\bassess(?:ing|ed) the risks? that (?:a )?material weakness(?:es)? (?:(?:may|might|could) )?exist(?:s|ed)?\b/i.test(line) &&
        /\b(our audit|audit procedures)\b/i.test(line)) return "Audit procedure · check opinion separately";
    if (/\bno material weakness(?:es)?\b/i.test(line) && /\b(previously|prior years?|historically)\b/i.test(line))
      return "Mixed periods · check dates";
    if (/\bremediated\b/i.test(line) &&
        /\b(?:partially|partly|some|except|remaining|remain(?:s|ed)?|unremediated|unresolved|incomplete|newly identified)\b/i.test(line))
      return "Remediation uncertain";
    if (/\bunremediated\b/i.test(line)) return "Unremediated wording";
    if (/\bremediated\b/i.test(line))
      return denied || possible?"Remediation uncertain":"Remediation wording";
  }
  return "";
}

function eligibleEarlierFiling(r,p) {
  return p.cik===r.cik && p.filed<r.filed && p.accession!==r.accession &&
    (!r.form.endsWith("/A") || (p.form.replace(/\/A$/,"")===r.form.slice(0,-2) && p.period===r.period));
}

function earlierDisclosures(item,reports) {
  return reports.filter(p=>eligibleEarlierFiling(item.report,p) &&
    p.matches.some(m=>m.topic===item.m.topic));
}

// Recompute from the visible topic on every edit. A saved analyst link is
// evidence of review, never automatic confirmation that an event occurred.
function disclosureLineage(rows) {
  const topics=new Map(), links=new Map(), successors=new Map();
  const key=(accession,topic)=>JSON.stringify([accession,topic]);
  const party=s=>s.trim().replace(/\s+/g," ").toLowerCase();
  for(const item of rows) {
    const id=key(item.report.accession,item.m.topic);
    if(!topics.has(id)) topics.set(id,[]);
    topics.get(id).push(item);
  }
  for(const item of rows) {
    const e=item.entry;
    if(item.review!=="Relevant" || !e?.prior || !/^(0|[1-9]\d*)$/.test(e.passageIndex)) continue;
    const prev=topics.get(key(e.prior,item.m.topic))?.[Number(e.passageIndex)];
    if(!prev || !eligibleEarlierFiling(item.report,prev.report)) continue;
    links.set(item,prev);
    successors.set(prev,(successors.get(prev)||0)+1);
  }
  function inspect(item) {
    let current=item, depth=0;
    while(true) {
      const e=current.entry;
      if(current.review!=="Relevant") return "Unresolved · earlier passage marked "+current.review;
      if(!e) return "Unresolved · earlier finding missing";
      if(party(e.party)!==party(item.entry.party)) return "Unresolved · named parties differ";
      if(e.outcome==="Scope unresolved") return "Unresolved · check scope";
      if(e.outcome==="Original disclosure") {
        if(current.report.form.endsWith("/A") || e.prior) return "Unresolved · check origin";
        return depth?"Analyst chain to original · "+depth+" link"+(depth===1?"":"s"):"Analyst origin";
      }
      if(!e.prior) return "Unresolved · no earlier passage linked";
      const previous=links.get(current);
      if(!previous) return "Unresolved · earlier passage unavailable";
      if(successors.get(previous)>1) return "Unresolved · multiple findings cite one passage";
      if(previous.entry?.outcome==="Withdraws earlier terms") return "Unresolved · earlier withdrawal";
      // Earlier eligibility strictly decreases the filing date on every step.
      current=previous;
      depth++;
    }
  }
  const result=new Map();
  for(const item of rows) if(item.review==="Relevant" && item.entry)
    result.set(item,inspect(item));
  return result;
}

function passageWorksheet(item,redraw,reports) {
  const {m,report:r}=item, form=valElement("details"), grid=valElement("div",undefined,"scan-grid");
  form.append(valElement("summary","Record source findings"));
  if (m.context) {
    const text=valElement("p","Following text · "+m.context,"val-note");
    text.style.overflowWrap="anywhere";
    form.append(text);
  }
  const inputs={};
  const fields={party:"Named party",effective:"Effective date",finding:m.topic==="Covenants"?"Term and measurement basis":"Finding",exception:"Exceptions or limits"};
  for(const [key,title] of Object.entries(fields)) {
    const label=valElement("label",title),input=valElement("input");
    input.type=key==="effective"?"date":"text";
    input.setAttribute("aria-label",title);input.maxLength=300;
    input.value=item.entry?.[key]??(key==="effective"?m.effective||"":"");
    inputs[key]=input;label.append(input);grid.append(label);
  }
  const outcome=valElement("select"), note=valElement("p","","val-note");
  outcome.setAttribute("aria-label","Filing relationship");
  for(const choice of ["Choose relationship","Original disclosure","Updates earlier terms","Reaffirms earlier terms","Withdraws earlier terms","Scope unresolved"])
    outcome.add(new Option(choice));
  if (item.entry) outcome.value=item.entry.outcome;
  const prior=valElement("select"), preview=valElement("p","","val-note");
  prior.setAttribute("aria-label","Prior filing");
  prior.add(new Option("No prior filing linked",""));
  const eligible=earlierDisclosures(item,reports);
  for(const p of eligible) prior.add(new Option([p.filed,p.form,p.accession].join(" · "),p.accession));
  prior.value=item.entry?.prior||"";
  const passage=valElement("select"), excerpt=valElement("p","","val-note");
  passage.style.maxWidth="100%";
  passage.setAttribute("aria-label","Prior passage");
  excerpt.style.overflowWrap="anywhere";
  let hits=[];
  function showPassage() {
    const hit=hits[passage.selectedIndex-1];
    excerpt.textContent=hit?[hit.section,hit.signal,hit.cue,hit.text].filter(Boolean).join(" · "):"";
  }
  function compare() {
    preview.replaceChildren();
    passage.replaceChildren(new Option("Select earlier passage",""));
    passage.hidden=true;
    hits=[];
    showPassage();
    const p=eligible.find(s=>s.accession===prior.value);
    if(!p) return;
    hits=p.matches.filter(h=>h.topic===m.topic);
    const link=valElement("a","Earlier SEC index · "+p.accession);
    link.href=p.url; link.target="_blank"; link.rel="noopener noreferrer";
    preview.append(link,document.createTextNode(" · "+hits.length+" same-topic candidates · verify the event and party"));
    preview.style.overflowWrap="anywhere";
    passage.hidden=false;
    hits.forEach((hit,i)=>passage.add(new Option(hit.documentName+" line "+hit.line+" · "+hit.text.slice(0,80),String(i))));
    if(item.entry?.prior===p.accession) passage.value=item.entry.passageIndex;
    showPassage();
  }
  passage.onchange=showPassage;
  prior.onchange=compare;compare();
  const save=action("Record finding",()=>{
    const row=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value.trim()]));
    if (item.review!=="Relevant" || !row.party || !row.finding || !row.exception || !outcome.selectedIndex ||
        (r.form.endsWith("/A") && outcome.value==="Original disclosure")) {
      note.textContent="Mark relevant and supply the named party, finding, limitations and relationship. Review amendments separately.";
      return;
    }
    if(prior.value && !["Updates earlier terms","Reaffirms earlier terms","Withdraws earlier terms"].includes(outcome.value)) {
      note.textContent="Choose an update, reaffirmation or withdrawal before linking a prior filing.";
      return;
    }
    const hit=hits[passage.selectedIndex-1];
    if(prior.value && !hit) {
      note.textContent="Select the earlier passage that supports this link.";
      return;
    }
    item.entry={...row,outcome:outcome.value,prior:prior.value,passageIndex:passage.value,
      locator:hit?[hit.documentName,hit.section,"line "+hit.line].join(" · "):""};
    redraw();
  });
  form.append(grid,outcome,prior,preview,passage,excerpt,save,action("Remove finding",()=>{item.entry=null;redraw();}),note);
  return form;
}

function filingPassages(lines,documentName,contract=false) {
  const workforcePatterns=[
    /\bemployees (?:have been|were) separated under (?:a|the) (?:workforce reduction|restructuring) plan\b/i,
    /\bnotified (?:\d[\d,]* )?(?:affected )?employees\b[^.!?]{0,95}\b(?:employment will be terminated|will be laid off)\b/i,
    /\breductions? of (?:(?:approximately )?\d+(?:\.\d+)?% of )?(?:its|our|the company['’]s) (?:global |full-time |total )?work[ -]?force(?! (?:costs?|expenses?|spending|turnover)\b)\b/i,
    /\b(?:will reduce|reduced|cut) (?:its |our )?(?:full-time workforce|headcount)(?! (?:costs?|expenses?|spending|turnover)\b)\b/i,
    /\b(?:layoffs?|laid off|(?:will|plans? to) (?:cut|eliminate|terminate) (?:approximately )?[\d,]+ (?:jobs|positions|employees)|reduc(?:e|es|ed|ing) (?:its|our|the(?: company['’]s)?) (?:global )?work[ -]?force(?! (?:costs?|expenses?|spending|turnover)\b)|work[ -]?force reductions?|reductions? in (?:work[ -]?)?force|job cuts?|eliminat(?:ed|ing|e) [\d,]+ (?:positions|jobs))\b/i
  ];
  const workforceCue=s=>workforcePatterns.some(pattern=>pattern.test(s));
  const agencyAction=/\b(?:investigations?|enforcement actions?|consent orders?|supervisory agreements?|subpoenas?|settlements?|notices? of violation|final rules?|approvals?)\b/i;
  const regulators=[
    /\b(?:SEC|Securities and Exchange Commission)\b/i,/\b(?:DOJ|Department of Justice)\b/i,
    /\b(?:FTC|Federal Trade Commission)\b/i,/\b(?:FDA|Food and Drug Administration)\b/i,
    /\b(?:EPA|Environmental Protection Agency)\b/i,/\b(?:CFPB|Consumer Financial Protection Bureau)\b/i,
    /\b(?:OCC|Office of the Comptroller of the Currency)\b/i,/\bFederal Reserve\b/i
  ];
  const matches=[];
  let section="Unidentified section";
  const positive=/\b(?:improved|outperformed|exceeded expectations|raised guidance|record profit|solid results|strong, consistent earnings)\b/i;
  const negative=/\b(?:deteriorated|underperformed|missed expectations|lowered guidance|material weakness(?:es)?)\b/i;
  for (const [index,line] of lines.entries()) {
    if (/^(?:signatures?|exhibit index|forward[- ]looking statements|safe harbor statement)[.:]?$/i.test(line)) section="Unidentified section";
    const heading=line.match(/^(?:item|section|article)\s+[\dA-Z.()\-]+\b/i);
    if (heading) section=heading[0];
    const uncertain=/\b(?:may|might|could|would|if|possible|hypothetical|potential|risk of)\b/i.test(
      line.replace(/\bMay\s+\d{1,2},\s+\d{4}\b/gi," "));
    const negated=/\b(?:not|no|never|denied|without|neither|withdrawn|rescinded)\b/i.test(line);
    let actor,ambiguous=false;
    for(const pattern of regulators) {
      const mention=line.match(pattern);
      if(!mention) continue;
      if(actor){actor="Multiple agencies · review";ambiguous=true;break;}
      actor=mention[0];
    }
    // A date in a proposed or withdrawn action cannot establish effectiveness.
    const suspended=/\b(?:postponed|rescheduled|delayed|cancell?ed|abandoned|proposed|pending|subject to|expects? to|intends? to|plans? to)\b/i.test(line);
    // Never prefill a worksheet date from a different sentence, party or topic.
    const effective=uncertain || negated || suspended ? null : passageDate(line);
    const sentences=effective?line.split(/[;!?]\s*|\.\s+/).filter(Boolean):[];
    function matchedDate(topic) {
      if(!effective || topic==="Tone") return null;
      if(sentences.length===1) return effective;
      const relevant=sentences.filter(s=>topic==="Workforce"?workforceCue(s):
        topic==="Regulatory" && agencyAction.test(s) && regulators.some(pattern=>pattern.test(s)));
      return relevant.length===1 && passageDate(relevant[0])===effective?effective:null;
    }
    const startIndex=matches.length;
    const context=[];
    for(let i=index+1;i<=index+2 && i<lines.length;i++) {
      if (/^(?:(?:section|item|article)\s+[A-Z0-9]|(?:signatures?|forward[- ]looking statements|safe harbor statement|exhibit index)[.:]?$)/i.test(lines[i])) break;
      context.push(lines[i].slice(0,1200));
    }
    function add(topic,signal,detail) {
      if (matches.length>=2000 || line.length>12000) throw Error("Passage limit exceeded. Review the source directly.");
      const cue=topic==="Regulatory" && ambiguous?"Disposition uncertain":disclosureCue(line,topic);
      const date=topic==="Tone" || cue==="Disposition uncertain" || cue.startsWith("Other party mentioned") ||
        cue.includes("Check qualification")?null:matchedDate(topic);
      if (topic==="Tone") {
        if (cue==="Audit procedure · check opinion separately") signal="Check qualification";
        if (cue==="Adverse controls conclusion") signal="Negative wording";
        if (cue==="Prospective remediation" || cue==="Qualified conclusion") signal="Check qualification";
        if (cue==="Remediation wording") signal="Review remediation";
        if (cue==="Remediation uncertain" || cue==="Mixed periods · check dates") signal="Check qualification";
      }
      matches.push({topic,documentName,section,line:index+1,signal,detail,effective:date,cue,context:context.join(" "),text:line});
    }
    const caveat=negated?"Negation or withdrawal":uncertain?"Conditional":"Review";
    if (!contract) {
      if(workforceCue(line)) {
        const counts=line.match(/(?<![\d.,-])(?:~\s*|\b(?:about|approximately|roughly|nearly|over|under) )?\b(?:\d{1,3}(?:,\d{3})+|\d+) (?:positions|employees and contract workers|affected employees|employees|jobs|workers|FTEs|staff members|staff|members of (?:its|our) workforce)\b/gi)||[];
        const detail=counts.length===1?counts[0]:counts.length?"Multiple counts · review":"Count not extracted";
        add("Workforce",caveat,detail);
      }
      if (actor && agencyAction.test(line))
        add("Regulatory",caveat,actor);
      const up=line.match(positive)?.[0], down=line.match(negative)?.[0];
      const projected=/\b(?:expect(?:s|ed)?|anticipate(?:s|d)?|forecast(?:s|ed)?|predicted|hopes? for|will deliver)\b/i.test(line);
      if (up || down) add("Tone",negated||uncertain?caveat:projected?"Conditional":up&&down?"Mixed":up?"Positive wording":"Negative wording",
        [up,down].filter(Boolean).join(" · "));
    }
    if (/\b(?:covenants?|leverage ratio|interest coverage ratio|debt service coverage|restricted payments?|minimum liquidity)\b/i.test(line)) {
      const clause=[line,...context].join(" ");
      const limit=clause.match(/(?:not (?:exceed|less than|greater than)|at (?:most|least)|no (?:more|less) than|less than|greater than|[<>]=?)\s*\$?[\d,.]+(?:\s*(?::\s*1(?:\.0+)?|to 1(?:\.0+)?|%|x|million|billion))?/i)?.[0];
      const exception=/\b(?:except|unless|provided that|subject to|waiv\w*|carve.out|notwithstanding)\b/i.test(clause);
      add("Covenants",exception?"Exception or waiver":"Check definitions",limit||"Read clause");
    }
    if(matches.length-startIndex>1)
      for(let i=startIndex;i<matches.length;i++) matches[i].effective=null;
  }
  return matches;
}

function renderFilingPassages(host,reports) {
  const select=valElement("select"), result=valElement("div");
  select.setAttribute("aria-label","Passage type");
  for(const name of ["Workforce","Regulatory","Tone","Covenants"]) select.add(new Option(name));
  const candidates=reports.flatMap(report=>report.matches.map(m=>({m,report,review:"Unchecked"})));
  let offset=0;
  function earlierSource(entry) {
    if (!entry.prior) return entry.outcome==="Original disclosure"?"—":"Unlinked";
    const source=reports.find(report=>report.accession===entry.prior);
    const link=valElement("a",entry.prior+" · "+entry.locator);
    link.href=source.url;
    link.target="_blank";
    link.rel="noopener noreferrer";
    link.title="Earlier SEC index · filed "+source.filed;
    return link;
  }
  function draw() {
    const rows=candidates.filter(r=>r.m.topic===select.value);
    result.replaceChildren(valElement("p",rows.length+" candidate lines in "+reports.length+" filings · "+
      rows.filter(r=>r.review==="Relevant").length+" marked relevant. Review state stays in this result only.","val-note"));
    const reviewed=rows.filter(r=>r.entry && r.review==="Relevant");
    if (reviewed.length) {
      const states=disclosureLineage(rows);
      const unresolved=reviewed.filter(item=>states.get(item).startsWith("Unresolved")).length;
      result.append(valElement("p",unresolved+" of "+reviewed.length+" findings unresolved. Links compare analyst-entered parties and passages. Check event identity and dates in the filings.","val-note"),
        terminalTable(["Analyst party","Effective","Finding","Limits","Relationship and evidence","Prior filing","Filed","Accession","Locator"],
          reviewed.map(item=>{
            const {entry:e,report:r,m}=item;
            return [e.party,e.effective||"Unknown",e.finding,e.exception,e.outcome+" · "+states.get(item),earlierSource(e),r.filed,r.accession,
              m.documentName+" · "+m.section+" · "+m.line];
          })));
    }
    for (const item of rows.slice(offset,offset+10)) {
      const {m,report:r}=item, link=valElement("a",r.accession), status=valElement("select");
      link.href=r.url;link.target="_blank";link.rel="noopener noreferrer";
      status.setAttribute("aria-label","Review "+r.accession+" "+m.documentName+" line "+m.line);
      for (const value of ["Unchecked","Relevant","False positive","Needs context"]) status.add(new Option(value));
      status.value=item.review;
      status.onchange=()=>{item.review=status.value;if (item.review!=="Relevant") item.entry=null;draw();};
      const title=valElement("p",[r.cik,r.form,r.filed,m.documentName,m.section,"Line "+m.line].join(" · ")+" · ");
      title.append(link);
      const quote=valElement("p",m.text);
      quote.style.overflowWrap="anywhere";
      result.append(title,valElement("strong",[m.signal,m.detail,m.cue,"Effective "+(m.effective||"unknown")].filter(Boolean).join(" · ")),quote,status,passageWorksheet(item,draw,reports));
    }
    if(offset) result.append(action("Previous passages",()=>{offset-=10;draw();}));
    if(offset+10<rows.length) result.append(action("More passages",()=>{offset+=10;draw();}));
  }
  select.onchange=()=>{offset=0;draw();};
  host.append(valElement("p","Unverified lexical matches in primary filings. Covenants also include EX-10 text. Check parties, exceptions, amendments and adjacent lines. Tone describes wording only. No match does not rule out an event.","val-note"),select,result);
  draw();
}

function publicFilingDay(s) {
  return typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0,10)===s;
}

function publishedIndex(cik,accession,filed,cutoff) {
  if(!/^\d{10}$/.test(cik) || !Number(cik) || typeof accession!=="string" ||
    !/^\d{10}-\d\d-\d{6}$/.test(accession) || !Number(accession.slice(0,10)) || !Number(accession.slice(-6)) ||
    !publicFilingDay(filed) || !publicFilingDay(cutoff) || filed>=cutoff) return null;
  return "https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+accession.replaceAll("-","")+"/"+accession+"-index.htm";
}

function filingIssuerMatches(id,cik) {
  return id===undefined || (typeof id==="string" || Number.isSafeInteger(id)) &&
    /^\d{1,10}$/.test(id) && Number(id)===Number(cik);
}

function publishedAnnualFacts(history,cik,cutoff) {
  const facts=new Map(),periods=new Set();
  if(!Array.isArray(history) || history.length>30) throw Error("Annual history unavailable.");
  const columns=typeof annualPresentationColumns==="function"?annualPresentationColumns(cik):null;
  const review=columns && annualPresentationReview(cik,cutoff);
  const bad=typeof filingDateConflicts==="function"?filingDateConflicts(history,
    typeof publishedFilingDays!=="undefined"?publishedFilingDays:undefined):null;
  for(const h of history) {
    const end=h?.period_end;
    if(!publicFilingDay(end) || periods.has(end)) throw Error("Invalid or repeated fiscal period.");
    periods.add(end);
    if(end>=cutoff) continue;
    if(!filingIssuerMatches(h.cik,cik)) throw Error("Annual issuer mismatch.");
    for(const [key,receipt] of Object.entries(h.evidence||{})) {
      const value=h.values?.[key];
      if(bad?.has(receipt?.accession) || Object.hasOwn(h.annual_exclusions||{},key)) continue;
      if(key==="revenue" && typeof issuerRevenueEligible==="function" && !issuerRevenueEligible(cik,h,cutoff)) continue;
      const url=publishedIndex(cik,receipt?.accession,receipt?.filed,cutoff);
      if(!url || receipt.filed<end || !/^[a-z][a-z_]{0,64}$/.test(key) ||
          typeof receipt.tag!=="string" || !/^[A-Za-z][A-Za-z0-9]{0,199}$/.test(receipt.tag) ||
          !Number.isFinite(value)) continue;
      const instant=["assets","current_assets","property_plant_equipment","cash","debt_current","debt_noncurrent",
        "current_liabilities","liabilities","retained_earnings","equity"].includes(key);
      const retained=h.period_starts?.[key];
      const start=receipt.start===undefined?retained:receipt.start;
      if(retained!==undefined && start!==retained) throw Error("Conflicting annual receipt dates.");
      const duration=start===undefined ? null : 1+(Date.parse(end)-Date.parse(start))/86400000;
      if((Object.hasOwn(receipt,"value") && receipt.value!==value) ||
         !filingIssuerMatches(receipt.cik,cik) || !Object.hasOwn(issuerAccountTags,key) ||
         !issuerAccountTags[key].includes(receipt.tag) ||
         receipt.end!==undefined && receipt.end!==end ||
         receipt.form!==undefined && !["10-K","10-K/A"].includes(receipt.form) ||
         receipt.taxonomy!==undefined && receipt.taxonomy!=="us-gaap" ||
         receipt.currency!==undefined && receipt.currency!=="USD" ||
         receipt.unit!==undefined && receipt.unit!=="USD" ||
         duration!==null && (instant || !publicFilingDay(start) ||
           (retained===undefined ? !(duration>=350 && duration<=380) : !(duration>=331 && duration<=381))))
        throw Error("Inconsistent annual receipt.");
      const reviewed=columns && presentationColumnDay(columns,end,key);
      if(columns && (reviewed && reviewed>=cutoff ||
          !matchesPresentationColumn(columns,end,key,receipt,value,start))) continue;
      const fact={cik,end,key,value,url,filed:receipt.filed,tag:receipt.tag,
        accession:receipt.accession,instant,start,shortOrLong:duration!==null && (duration<350 || duration>380)};
      if(review && key==="revenue") {
        fact.review=review;
        fact.mixedScope=mixedAnnualScope(columns,end,{...fact,form:receipt.form},cutoff);
      }
      facts.set(end+"/"+key,fact);
    }
  }
  return facts;
}

// The two packets are observations from a tab and the published site. A
// newer download need not contain a later filing. Preserve both receipts.
function publishedRevision(a,b) {
  if(a.cik!==b.cik || a.end!==b.end || a.key!==b.key)
    throw Error("Mismatched annual observations.");
  if(a.tag!==b.tag) return {reason:"Tag changed"};
  if(a.start && b.start && a.start!==b.start) return {reason:"Duration changed"};
  if(a.accession===b.accession) {
    if(a.filed!==b.filed) return {reason:"Conflicting dates"};
    if(a.value===b.value) return null;
    return {reason:"Value changed",conflict:"Same filing"};
  }
  if(a.filed===b.filed) return {reason:a.value===b.value?"Source changed":"Multiple filings on one day",conflict:"Same day"};
  if(!a.instant && (!a.start || !b.start)) return {reason:"Period start unavailable"};
  if(a.shortOrLong || b.shortOrLong) return {reason:"Outside 350–380 days"};
  const later=b.filed>a.filed?b:a,earlier=later===b?a:b;
  const delta=later.value-earlier.value;
  return {reason:a.value===b.value?"Source changed":"Value changed",later,
    delta:Number.isFinite(delta)?delta:null};
}

// Each ratio is calculated inside one packet. Never borrow the denominator
// from the other snapshot, or from another filing for the same fiscal year.
function publishedRatios(facts) {
  const ratios=new Map();
  const sales=[...facts.values()].filter(r=>r.key==="revenue").sort((a,b)=>b.end.localeCompare(a.end));
  for(const [i,r] of sales.entries()) {
    const add=(label,n,base,change=false)=>{
      if(base.value<=0) return;
      const value=(n.value/base.value-(change?1:0))*100;
      if(Number.isFinite(value)) ratios.set(r.end+"/"+label,{end:r.end,label,value,n,base});
    };
    const prior=sales[i+1];
    if(!r.start || r.shortOrLong) continue;
    if(prior?.start && !prior.shortOrLong && prior.tag===r.tag &&
       (!r.review || typeof differentAnnualPresentation==="function" &&
        !differentAnnualPresentation(r.review,r.end,prior.end,"revenue",r,prior))) {
      const gap=(Date.parse(r.end)-Date.parse(prior.end))/86400000;
      // Two annual-sized windows can still overlap or leave days uncovered.
      if(gap>=350 && gap<=380 && Date.parse(r.start)-Date.parse(prior.end)===86400000)
        add("Revenue growth",r,prior,true);
    }
    if(r.value<=0) continue;
    for(const [key,label] of [["gross_profit","Gross margin"],["operating_income","Operating margin"],["net_income","Net margin"]]) {
      if(key==="net_income" && r.mixedScope) continue;
      const profit=facts.get(r.end+"/"+key);
      if(profit && profit.accession===r.accession && profit.filed===r.filed &&
          profit.start===r.start)
        add(label,profit,r);
    }
  }
  return ratios;
}

function publishedRatioChanges(before,after) {
  const rows=[],right=publishedRatios(after);
  for(const [key,a] of publishedRatios(before)) {
    const b=right.get(key);
    if(!b || a.base.end!==b.base.end) continue;
    const numerator=publishedRevision(a.n,b.n),denominator=publishedRevision(a.base,b.base);
    const changed=[numerator,denominator].filter(Boolean);
    if(!changed.length || changed.some(r=>!r.later)) continue;
    // If the two inputs moved in opposite directions there is no single
    // newer pair. Leave the separate raw observations visible instead.
    const fromSite=changed.map(r=>r.later===b.n || r.later===b.base);
    if(fromSite.some(x=>x!==fromSite[0])) continue;
    const latest=fromSite[0]?b:a,prior=fromSite[0]?a:b;
    const delta=latest.value-prior.value;
    if(latest.value!==prior.value && Number.isFinite(delta)) rows.push({latest,prior,delta});
  }
  return rows;
}

function comparePublishedFacts(before,after) {
  const changes=[];
  let matched=0,onlyBefore=0;
  for(const [id,a] of before) {
    const b=after.get(id);
    if(!b) {onlyBefore++;continue;}
    matched++;
    const revision=publishedRevision(a,b);
    if(revision) changes.push({a,b,...revision});
  }
  return {changes,matched,onlyBefore,onlyAfter:after.size-matched};
}

// Read the public example as a document lead only. No graph or ownership writes.
function publishedExhibits(packet,cik,cutoff) {
  if(!publicFilingDay(cutoff) || !/^\d{10}$/.test(cik) || !Number(cik) ||
     packet?.format!=="yelsky-disclosed-relationships-v1" ||
     !Array.isArray(packet.candidates) || packet.candidates.length>250) throw Error("Invalid exhibit list.");
  const iso=s=>typeof s==="string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString()===s.slice(0,-1)+".000Z";
  return packet.candidates.filter(r=>{
    const target=r?.target;
    const path=typeof r?.evidence_url==="string" &&
      /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/([1-9]\d{0,9})\/(\d{18})\/[a-zA-Z0-9_-]{1,160}\.html?$/.exec(r.evidence_url);
    return r?.kind==="owns" && r.source?.kind==="issuer" && r.source.cik===cik &&
      target?.kind==="legal_entity" && target.identity_evidence_url===r.evidence_url &&
      typeof target.legal_name==="string" && target.legal_name.trim() && target.legal_name.length<=200 &&
      typeof target.jurisdiction==="string" && /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/.test(target.jurisdiction) &&
      path && path[1]===String(Number(cik)) && typeof r.evidence_label==="string" &&
      /^Exhibit 21(?:\.\d+)?\b/i.test(r.evidence_label) && iso(r.valid_from) && iso(r.observed_at) &&
      r.valid_from<=r.observed_at && r.observed_at.slice(0,10)<cutoff &&
      (r.valid_until==null || (iso(r.valid_until) && r.valid_until.slice(0,10)>=cutoff));
  });
}

// Selected Item 2.05 facts from the primary documents linked below. Each
// date is the public filing date, never an inferred employee separation date.
function workforceFilings(cik,before) {
  const records=[
    ["0001463101","Enphase Energy","2026-11-20","0001463101-26-000112","enph-20261120.htm",
      "Employee notice","Headcount cuts and function moves affect about 320 employees (12%)."],
    ["0001467623","Dropbox","2026-10-28","0001467623-26-000052","dbx-20261028.htm",
      "Announced","About 9% of the global workforce."],
    ["0001871638","Blaize Holdings","2026-09-30","0001871638-26-000057","blz-20260924.htm",
      "Plan implemented","About 26% of employees. Substantial completion was forecast for year-end."],
    ["0001795586","Chime Financial","2026-08-05","0001795586-26-000046","chym-20260731.htm",
      "Committed plan","About 10% of the workforce."],
    ["0001299130","Pacific Biosciences","2026-08-05","0001299130-26-000117","pacb-20260730.htm",
      "Board approval","Expected reduction of about 40 employees (8%)."],
    ["0001783879","Robinhood Markets","2026-06-16","0001783879-26-000071","hood-20260616.htm",
      "Announced","About 10% of full-time employees. Open roles were also affected."],
    ["0000896878","Intuit","2026-05-20","0000896878-26-000024","intu-20260520.htm",
      "Plan announced","About 17% of the full-time workforce."],
    ["0001659352","Codiak BioSciences","2023-03-27","0001193125-23-079964","d467120d8k.htm",
      "Restructuring","34 employees (69%). Completion was expected in April."]
  ];
  const rows=[];
  for(const [issuer,name,filed,accession,file,stage,scope] of records) {
    if(cik!=="all" && cik!==issuer) continue;
    const url=publishedIndex(issuer,accession,filed,before);
    if(url) rows.push({issuer,name,filed,accession,url,stage,scope,
      primary:filingDocument(url,file)});
  }
  return rows;
}

// Each 8-K/A explicitly identifies the original 8-K. A later publication
// cannot change what the earlier version showed, even within the same event.
function workforceHistory(cik,before) {
  const cases=[
    ["0001500435","GoPro",[
      ["2026-04-07","0001628280-26-024066","gpro-20260407.htm","Approved plan",
        "About 145 employees (23%). Substantial completion expected by year-end 2026."],
      ["2026-12-14","0001628280-26-078897","gpro-20260407.htm","Timing and scope update",
        "About 21 separated to date. About 75 expected in phase 2, primarily Q1 2027. The projected headcount decline of about 160 includes voluntary attrition. Substantial completion expected in 2027."]
    ]],
    ["0001011006","Yahoo!",[
      ["2009-04-21","0001157523-09-002788","a5944552.htm","Announced plan",
        "About 5% of employees worldwide. Charges could not yet be estimated."],
      ["2009-06-19","0001193125-09-134215","d8ka.htm","Cost estimate only",
        "Estimated net restructuring charges of USD 22–27 million for Q2 2009. No change to the planned 5% scope."]
    ]]
  ];
  const rows=[];
  for(const [issuer,name,versions] of cases) {
    if(cik!=="all" && cik!==issuer) continue;
    let initial;
    for(const [filed,accession,file,stage,scope] of versions) {
      const url=publishedIndex(issuer,accession,filed,before);
      if(!url) break;
      const primary=filingDocument(url,file);
      if(!primary) break;
      const form=initial?"8-K/A":"8-K";
      rows.push({issuer,name,form,filed,accession,url,primary,stage,scope,original:initial||null});
      initial=initial||accession;
    }
  }
  return rows;
}

// Anchor to the validated issuer and accession. A snapshot supplies a
// filename only. Do not follow a URL, traversal, encoded path or query.
function filingDocument(index,file) {
  if(typeof file!=="string" || !/^[a-zA-Z0-9_-]{1,160}\.html?$/i.test(file)) return null;
  return index.slice(0,index.lastIndexOf("/")+1)+file;
}

// The reviewed terms belong to the exact original forms in annual_disclosures.
// Never create an annual table from an issuer identifier or a history alone.
// Years are newest first. Keep both the units and tax benefit signs as filed.
function annualNoteOriginals() {
  return [
    {cik:"0000789019",accession:"0001193125-26-323660",filed:"2026-07-29",accepted:"2026-07-29 16:08:01",
      document:"msft-20260630.htm",ends:["2026-06-30","2025-06-30","2024-06-30","2023-06-30"],
      sales:[331839,281724,245122],expense:[12405,11974,10734],benefit:[2089,2027,1826],note:17,
      awards:"Nonvested stock awards",unit:"million shares",counts:[82,41,-35,-10,78],
      grantValues:[347.44,471,342.98,384.57,409.94],unrecognized:24.8,years:3,
      vesting:"Stock awards generally vest over four or five years. Grants already include one million performance stock units covering target awards and above-target adjustments.",
      due:[9250,0,2001,0,500,34385],face:[46136,49206],current:[9227,2999],
      carrying:[40294,43151],noncurrent:[31067,40152],fairValue:[36.5,40.4],
      adjustments:[["Discount and issuance costs",-1081,-1155],["Hedge fair value adjustment",-11,-36],
        ["Premium on debt exchange",-4750,-4864]],
      scope:"Long-term debt maturities including the current portion.",
      terms:"Senior unsecured obligations. Interest is due twice a year, or annually on euro debt."},
    {cik:"0000320193",accession:"0000320193-26-000026",filed:"2026-11-03",accepted:"2026-11-03 08:05:15",
      document:"aapl-20260926.htm",ends:["2026-09-26","2025-09-27","2024-09-28","2023-09-30"],
      sales:[478834,416161,391035],expense:[13789,12863,11688],benefit:[-3917,-3602,-3350],note:12,
      awards:"Restricted stock units",unit:"thousand RSUs",counts:[151574,75538,-73529,-11178,142405],
      grantValues:[189.75,260.81,185.44,215.25,227.67],unrecognized:24.1,years:2.6,
      vesting:"Under the 2022 plan, RSUs generally vest over four years of service and settle one share per unit. The company withholds shares for taxes on most vested units.",
      due:[9991,9300,5175,4956,3750,45506],face:[78678,91281],current:[9906,12350],
      carrying:[78114,90678],noncurrent:[68208,78328],fairValue:[64,80.4],
      adjustments:[["Net premium, discount and issuance costs",-277,-309],["Hedge fair value adjustment",-287,-294]],
      scope:"Term debt principal at fiscal year end.",
      terms:"Senior unsecured notes pay interest in arrears. Fixed rates range from 0.500% to 4.850%. Excludes commercial paper."}
  ];
}

function annualNoteCutoff(before) {
  if(!publicFilingDay(before)) return false;
  return typeof report==="undefined" || publicFilingDay(report?.as_of) && before<=report.as_of;
}

function annualNoteStart(source,i) {
  return new Date(Date.parse(source.ends[i+1])+86400000).toISOString().slice(0,10);
}

function annualDisclosure(tables,cik,before,row={}) {
  const source=annualNoteOriginals().find(d=>d.cik===cik);
  if(!source || !Array.isArray(tables) || !annualNoteCutoff(before)) return null;
  const matches=tables.filter(d=>d?.cik===cik);
  if(matches.length!==1) return null;
  const d=matches[0], {accession,filed,document}=source;
  const url=publishedIndex(cik,d.accession,d.filed,before);
  if(!url || d.form!=="10-K" || d.unit!=="USD millions" || d.accession!==accession ||
     d.filed!==filed || d.end!==source.ends[0] || d.document!==document ||
     (d.currency!==undefined && d.currency!=="USD") ||
     (d.start!==undefined && d.start!==annualNoteStart(source,0)) ||
     (d.accepted!==undefined && d.accepted!==source.accepted) ||
     annualNoteConflicts(row,tables).has(accession)) return null;
  const series=(v,n)=>Array.isArray(v) && v.length===n && [...v].every(x=>Number.isSafeInteger(x) && x>=0);
  const note=s=>Number.isSafeInteger(s?.note) && s.note>0 && s.note<100;
  const same=(values,original)=>series(values,original.length) && original.every((v,i)=>values[i]===v);
  if(!same(d.sales,source.sales) || d.compensation?.note!==source.note ||
     !same(d.compensation.expense,source.expense) || d.debt?.note!==10 ||
     !same(d.debt.principal,source.due) || d.debt.total!==source.face[0] ||
     d.debt.principal.reduce((s,x)=>s+x,0)!==d.debt.total || d.debt.scope!==source.scope ||
     source.counts.slice(0,4).reduce((s,x)=>s+x,0)!==source.counts[4] ||
     source.carrying.some((v,i)=>v!==source.current[i]+source.noncurrent[i] ||
       v!==source.adjustments.reduce((s,row)=>s+row[i+1],source.face[i]))) return null;
  for(const cut of [d.segments,d.geography,d.products]) {
    if(!note(cut) || typeof cut.scope!=="string" || !cut.rows || typeof cut.rows!=="object" ||
       Array.isArray(cut.rows) || !Object.keys(cut.rows).every(k=>k.trim().length && k.length<120)) return null;
    const amounts=Object.values(cut.rows);
    if(!amounts.every(x=>series(x,3)) ||
       d.sales.some((total,i)=>amounts.reduce((s,x)=>s+x[i],0)!==total)) return null;
  }
  return {...d,url,primary:filingDocument(url,document),source};
}

// Reconcile every claim before the selected-date or period filter. A later
// date or another form for an accession cannot revive a backdated copy.
function annualNoteConflicts(row,tables) {
  // One filing day per accession across joint filers, originals and
  // supplementary rows. An unrelated conflict must not hide a valid form.
  const records=[...(Array.isArray(row?.annual_notes)?row.annual_notes:[]),
    ...(Array.isArray(tables)?tables:[])];
  const bad=typeof filingDateConflicts==="function"?
    filingDateConflicts([row,{evidence:records}],typeof publishedFilingDays==="undefined"?undefined:publishedFilingDays):
    new Set();
  const forms=new Map(),days=new Map();
  function check(item) {
    const id=item?.accession;
    if(typeof id!=="string") return;
    if(item.form!=null) {
      if(forms.has(id) && forms.get(id)!==item.form) bad.add(id);
      forms.set(id,item.form);
    }
    for(const key of ["filed","filingDate","filing_date","filedDate","filed_date","sharesFiled","shares_filed"]){
      const day=item[key];
      if(day==null) continue;
      if(!publicFilingDay(day) || days.has(id) && days.get(id)!==day) bad.add(id);
      days.set(id,day);
    }
  }
  for(const r of records){
    check(r);
    if(typeof r?.accession==="string" && (!publicFilingDay(r.filed) || !["10-K","10-K/A"].includes(r.form)))
      bad.add(r.accession);
  }
  // Include form declarations and support the standalone filing reader.
  const group=o=>Object.values(o||{}).forEach(r=>Array.isArray(r)?r.forEach(check):check(r));
  for(const h of [row,...(Array.isArray(row.history)?row.history:[])]){
    for(const g of [h?.evidence,h?.other_observations,h?.conflicting_observations,
      h?.comparative_facts,h?.revenue_review?.observations]) group(g);
  }
  const q=row.quarterly_filing;
  for(const receipt of [q,row.reported_shares,row.market_cap_provenance])check(receipt);
  for(const g of [q?.facts,q?.other_observations,q?.comparative_facts,q?.excluded_facts,
    row.event_evidence,row.trailing?.evidence,row.cash_basis?.periods]) group(g);
  return bad;
}

function annualNoteFacts(row,before,tables) {
  if(!annualNoteCutoff(before) || typeof row?.cik!=="string" || !Array.isArray(row.annual_notes) ||
     !Array.isArray(row.history) || row.history.length>30) return [];
  const periods=new Map(),groups=new Map(),originals=annualNoteOriginals();
  const bad=annualNoteConflicts(row,tables);
  for(const year of row.history){
    const end=year?.period_end;
    if(!publicFilingDay(end)) continue;
    periods.set(end,!periods.has(end) && filingIssuerMatches(year.cik,row.cik)?year:null);
  }
  for(const item of row.annual_notes) {
    if(item?.cik!==row.cik || bad.has(item.accession)) continue;
    const {end,accession,filed,start,principal,expense}=item;
    const url=publishedIndex(row.cik,accession,filed,before),year=periods.get(end);
    if(!url || !year || end>filed) continue;
    const key=accession+"/"+end;
    if(groups.has(key)) {groups.set(key,null);continue;}
    groups.set(key,null);
    if(item.unit!=="USD" || item.taxonomy!=="us-gaap" ||
       (item.currency!==undefined && item.currency!=="USD")) continue;
    // A separate amendment for the reviewed fiscal year cannot precede
    // its original. Earlier years keep their own, independent filing days.
    if(originals.some(r=>r.cik===row.cik && r.ends[0]===end && filed<r.filed)) continue;
    const source=originals.find(r=>r.accession===accession),column=source?.ends.indexOf(end);
    if(source && (source.cik!==row.cik || source.filed!==filed || item.form!=="10-K" ||
       (item.document!==undefined && item.document!==source.document) ||
       (item.accepted!==undefined && item.accepted!==source.accepted) || column<0 || column>=3)) continue;
    const value=x=>Number.isFinite(x) && Math.abs(x)<=Number.MAX_SAFE_INTEGER;
    const days=publicFilingDay(start)?1+(Date.parse(end)-Date.parse(start))/86400000:0;
    // Only use the submitted expense start. An opening balance or the
    // source form can corroborate that date, never supply a missing one.
    const previous=[...periods.keys()].filter(t=>t<end).sort().at(-1);
    const gap=(Date.parse(end)-Date.parse(previous))/86400000;
    const comp=value(expense) && days>=350 && days<=380 &&
      (!(gap>=350 && gap<=380) || Date.parse(start)-Date.parse(previous)===86400000) &&
      ["revenue","net_income","operating_cash","operating_income"].every(k=>
        [year.period_starts?.[k],year.evidence?.[k]?.start].every(d=>d==null || d===start)) &&
      (!source || start===annualNoteStart(source,column) && expense===source.expense[column]*1e6);
    const debt=Array.isArray(principal) && principal.length===6 && principal.some(value) &&
      [...principal].every((x,i)=>x===null || value(x) && x>=0 &&
        (!source || column===0 && x===source.due[i]*1e6));
    const total=debt && principal.every(value)?principal.reduce((s,x)=>s+x,0):null;
    if(comp || debt) groups.set(key,{end,accession,filed,url,form:item.form,
      start:comp?start:null,expense:comp?expense:null,principal:debt?[...principal]:null,
      total:value(total)?total:null});
  }
  const facts=[...groups.values()].filter(Boolean)
    .sort((a,b)=>b.filed.localeCompare(a.filed) || b.end.localeCompare(a.end) ||
      a.accession.localeCompare(b.accession));
  // Compare overlapping observations, never null with zero or two different
  // duration starts. Distinct originals and amendments stay visible together.
  const amounts=new Map();
  function track(id,x) {
    if(!amounts.has(id)) amounts.set(id,new Set());
    amounts.get(id).add(x);
  }
  for(const r of facts){
    if(r.expense!=null) track(r.end+"/"+r.start,r.expense);
    r.principal?.forEach((v,i)=>{if(v!==null) track(r.end+"/"+i,v);});
  }
  return facts.map(r=>({...r,
    expenseDiffers:r.expense!=null && amounts.get(r.end+"/"+r.start).size>1,
    principalDiffers:!!r.principal?.some((v,i)=>v!==null && amounts.get(r.end+"/"+i).size>1)}));
}

// Express each derived number once for both the panel and its CSV. Principal
// due, carrying value, estimated fair value and award quantities have distinct
// bases. Do not use one to populate another.
function annualNoteMeasures(table) {
  const s=table.source;
  const compensation=s.expense.map((amount,i)=>[annualNoteStart(s,i),s.ends[i],amount,s.benefit[i],
    amount-Math.abs(s.benefit[i])]);
  const movements=["Opening balance","Granted","Vested","Forfeited","Closing balance"]
    .map((label,i)=>[label,s.counts[i],s.grantValues[i]]);
  const debt=[["Principal",...s.face],...s.adjustments,["Carrying amount",...s.carrying],
    ["Current portion",...s.current],["Noncurrent portion",...s.noncurrent]];
  return {compensation,movements,debt,gap:s.due[0]-s.current[0]};
}

function annualNoteCSV(row,tables,before,snapshot) {
  if(!annualNoteCutoff(snapshot) || !publicFilingDay(before) || before>snapshot) return [];
  const table=annualDisclosure(tables,row?.cik,before,row),facts=annualNoteFacts(row,before,tables);
  if(!table && !facts.length) return [];
  const rows=[["Issuer CIK","Report as of","Filed before","Source","Form","Accession","Filed",
    "Accepted per SEC index","Start","End or instant","Measure","Units","Value","Basis or terms",
    "Primary document","Filing index"]];
  function put(record,source,start,end,label,unit,value,basis="Reported"){
    rows.push([row.cik,snapshot,before,source,record.form,record.accession,record.filed,
      record.source?.accepted||"",start||"",end,label,unit,value,basis,record.primary||"",record.url]);
  }
  if(table){
    const s=table.source, {compensation,movements,debt,gap}=annualNoteMeasures(table);
    const stock="10-K Note "+s.note, debtNote="10-K Note 10", usd="USD millions";
    for(const [start,end,expense,benefit,net] of compensation){
      put(table,stock,start,end,"Share-based expense",usd,expense);
      put(table,stock,start,end,"Income tax benefit",usd,benefit,"Reported sign");
      put(table,stock,start,end,"Expense less benefit",usd,net,"Calculated as expense less the absolute benefit");
    }
    for(const [label,count,fair] of movements){
      const start=label==="Opening balance" || label==="Closing balance"?"":annualNoteStart(s,0);
      const end=label==="Opening balance"?s.ends[1]:table.end;
      put(table,stock,start,end,s.awards+" · "+label,s.unit,count,s.vesting);
      put(table,stock,start,end,label+" · weighted-average grant-date fair value","USD per award",fair);
    }
    put(table,stock,"",table.end,"Unrecognized compensation cost","USD billions",s.unrecognized,s.awards);
    put(table,stock,"",table.end,"Expected recognition period","years",s.years,"Reported weighted average");
    for(let i=0;i<2;i++){
      for(const [label,...amounts] of debt)
        put(table,debtNote,"",s.ends[i],label,usd,amounts[i],label==="Current portion"?
          "Current amount shown as a positive balance":s.scope);
      put(table,debtNote,"",s.ends[i],"Estimated fair value","USD billions",s.fairValue[i],"Level 2");
    }
    const first=Number(table.end.slice(0,4))+1;
    s.due.forEach((n,i)=>put(table,debtNote,"",table.end,"Principal due · "+(i===5?"Thereafter":"FY "+(first+i)),usd,n,s.terms));
    put(table,debtNote,"",table.end,"Next fiscal year principal less current carrying amount",usd,gap,"Calculated difference");
  }
  for(const r of facts){
    const repeated="Different amounts across filings. Check each source";
    if(r.expense!=null) put(r,"SEC Companyfacts",r.start,r.end,"ShareBasedCompensation","USD",r.expense,
      r.expenseDiffers?repeated:"Reported");
    if(r.principal){
      const names=["Next 12 months","Year 2","Year 3","Year 4","Year 5","After year 5"];
      r.principal.forEach((amount,i)=>put(r,"SEC Companyfacts","",r.end,"Principal · "+names[i],
        "USD",amount,amount===null?"Missing":r.principalDiffers?repeated:"Reported"));
      put(r,"SEC Companyfacts","",r.end,"Total principal","USD",r.total,
        r.total===null?"Total withheld":"Calculated from six amounts in this filing");
    }
  }
  return rows;
}

function mountAnnualNotes(host,table,facts,link,context) {
  if(!table && !facts.length) return;
  const panel=valElement("details"),control=valElement("select"),output=valElement("div");
  panel.id="annual-filing-notes";
  panel.append(valElement("summary","Annual notes · SEC filings"),control,output);
  control.setAttribute("aria-label","Annual note view");
  const fmt=x=>Number.isFinite(x)?x.toLocaleString("en-US",{maximumFractionDigits:6}):"—";
  const percent=(n,base)=>base>0?(100*n/base).toFixed(2)+"%":"—";
  const draw=new Map();
  function add(name,render) {
    control.add(new Option(name,name));
    draw.set(name,render);
  }
  if(context){
    const {row,tables,before,snapshot}=context;
    const count=new Set(facts.map(r=>r.accession)).size;
    const status=valElement("p","Filed before "+before+" · report as of "+snapshot+" · "+
      (table?"One original report":"No original note table")+" · "+count+" Companyfacts filing"+
      (count===1?"":"s")+". The sources can repeat a figure. Do not add them together.","val-note");
    const download=valElement("button","Download debt and compensation CSV","btn secondary");
    download.type="button";
    control.style.maxWidth=download.style.maxWidth="100%";
    download.style.whiteSpace="normal";
    download.onclick=()=>{
      const rows=annualNoteCSV(row,tables,before,snapshot);
      if(rows.length) terminalCSV(rows,"sec-annual-notes-"+row.cik+"-before-"+before+".csv");
    };
    panel.append(status,download);
  }
  if(table) {
    const year=Number(table.end.slice(0,4)),s=table.source;
    const {compensation,movements,debt:carrying,gap}=annualNoteMeasures(table);
    function source(section) {
      const line=valElement("p","Historical 10-K · fiscal year ended "+table.end+
        " · filed "+table.filed+" · accepted "+s.accepted+" per SEC index · USD millions unless stated · ","val-note");
      line.append(link("Note "+section.note+" in 10-K ↗",table.primary)," · ",link(table.accession,table.url));
      output.append(line,valElement("p","Original filing. Check subsequent amendments separately. "+
        (section.scope||""),"val-note"));
    }
    function trends(section,rows,title) {
      if(section!==table.compensation) source(section);
      const series=(name,values)=>[name,...values.map(fmt),fmt(values[0]-values[1]),percent(values[0],table.sales[0])];
      const lines=Object.entries(rows).map(([name,values])=>series(name,values));
      if(section!==table.compensation) lines.push(series("Consolidated revenue",table.sales));
      output.append(terminalTable([title,"FY "+year,"FY "+(year-1),"FY "+(year-2),
        "Change vs FY "+(year-1),"FY "+year+" / revenue"],lines));
    }
    for(const [title,section] of [["Reportable segments",table.segments],["Geographic revenue",table.geography],
      ["Products and services",table.products]]) add(title,()=>trends(section,section.rows,title));
    add("Stock compensation",()=>{
      source(table.compensation);
      output.append(valElement("h4","Expense and income tax benefit"),
        terminalTable(["From","Through","Expense","Benefit as filed","Expense less benefit"],
          compensation.map(([start,end,...values])=>[start,end,...values.map(fmt)])),
        valElement("p","The last column subtracts the magnitude of the reported benefit once. "+
          "This calculation does not measure cash tax savings.","val-note"),
        valElement("h4",s.awards+" · "+annualNoteStart(s,0)+" through "+s.ends[0]),
        terminalTable(["Activity",s.unit,"Weighted-average grant-date fair value · USD"],
          movements.map(([label,count,fair])=>[label,fmt(count),fair.toFixed(2)])),
        valElement("p",s.vesting+" Opening plus grants less vesting and forfeitures reconciles to "+
          fmt(s.counts[4])+" "+s.unit+". These movements do not determine dilution.","val-note"),
        valElement("p","Unrecognized cost at "+table.end+" was USD "+s.unrecognized+
          " billion. Management expected recognition over a weighted average of "+s.years+" years.","val-note"));
      trends(table.compensation,{"Share-based expense":table.compensation.expense},"Expense");
    });
    add("Debt maturities",()=>{
      source(table.debt);
      output.append(valElement("h4","From principal to carrying amount"),
        terminalTable(["USD millions",s.ends[0],s.ends[1]],carrying.map(([label,...values])=>[label,...values.map(fmt)])),
        valElement("p","Principal plus signed adjustments equals the carrying amount. Current and noncurrent portions "+
          "are positive balances. The issuer estimated Level 2 fair value at USD "+s.fairValue[0].toFixed(1)+
          " billion and USD "+s.fairValue[1].toFixed(1)+" billion, respectively.","val-note"),
        valElement("h4","Principal due at "+table.end),
        valElement("p",s.terms+" Next fiscal year principal less the current carrying amount is USD "+
          fmt(gap)+" million. The schedule excludes future interest.","val-note"));
      const rows=table.debt.principal.map((x,i)=>[i===5?"Thereafter":"FY "+(year+i+1),fmt(x),percent(x,table.debt.total)]);
      rows.push(["Total principal",fmt(table.debt.total),percent(table.debt.total,table.debt.total)]);
      output.append(terminalTable(["Maturity","Principal · USD millions","Share of principal"],rows));
    });
  }
  const receipt=r=>link(r.form+" · "+r.accession,r.url);
  const expense=facts.filter(r=>r.expense!==null),debt=facts.filter(r=>r.principal);
  const review=differs=>differs?"Amounts differ · compare filings":"—";
  if(expense.length) add("Stock compensation by filing",()=>{
    output.append(valElement("p","SEC Companyfacts · ShareBasedCompensation · USD. Compare the same fiscal dates. "+
      "An amendment or changed value alone does not establish a restatement.","val-note"),
      terminalTable(["Filed","From","Through","Expense · USD","SEC index","Review"],
        expense.map(r=>[r.filed,r.start,r.end,fmt(r.expense),receipt(r),review(r.expenseDiffers)])));
  });
  if(debt.length) add("Principal by filing",()=>{
    output.append(valElement("p","SEC Companyfacts · long-term principal due from each period end · USD. "+
      "A total needs all six amounts in one filing. Changes compare overlapping buckets only and do not establish a restatement.","val-note"),
      terminalTable(["Filed","As of","Next 12 mo","Year 2","Year 3","Year 4","Year 5","After year 5","SEC index","Coverage","Total","Review"],
        debt.map(r=>[r.filed,r.end,...r.principal.map(fmt),receipt(r),r.principal.filter(Number.isFinite).length+" / 6",
          fmt(r.total),review(r.principalDiffers)])));
  });
  control.onchange=()=>{output.replaceChildren();draw.get(control.value)();};
  control.onchange();
  host.append(panel);
}

// Each column stays on its filing's segment basis. Central costs are a
// reconciliation, never another region. Geographic revenue is a second cut.
function segmentEditions(raw,cik,before) {
  const receipts=filedRecords(raw,before).filter(e=>e.cik===cik),seen=new Map();
  const sum=values=>values.reduce((a,b)=>a+b,0);
  const captions=xs=>Array.isArray(xs) && xs.length>1 && xs.length<=12 &&
    xs.every(x=>typeof x==="string" && x.trim() && x.length<=100) && new Set(xs).size===xs.length;
  const numbers=(xs,n,positive)=>Array.isArray(xs) && xs.length===n &&
    xs.every(x=>Number.isSafeInteger(x) && Math.abs(x)<1e9 && (!positive || x>=0));
  for(const r of receipts) {
    const {segments,geography,ends,results,period,form}=r;
    const apple=cik==="0000320193",annual=form==="10-K",len=annual?3:2;
    if((!apple && cik!=="0000789019") || (apple && !annual) || !(annual || form==="10-Q") ||
        r.unit!=="USD millions" || !captions(segments) || !captions(geography) ||
        !publicFilingDay(period) || period>=r.filed || r.accession.slice(11,13)!==r.filed.slice(2,4) ||
        r.document!==(apple?"aapl-":"msft-")+period.replaceAll("-","")+".htm" ||
        typeof r.basis!=="string" || !r.basis.trim() || seen.has(r.accession) ||
        !Array.isArray(ends) || ends.length!==len || period!==ends[0] ||
        !ends.every((end,i)=>publicFilingDay(end) && (!i ||
          [364,365,366,371].includes((Date.parse(ends[i-1])-Date.parse(end))/86400000))) ||
        !Array.isArray(results) || results.length!==len)
      throw Error("Check the SEC segment filing, units and periods.");
    for(const x of results) {
      const central=x?.central;
      if(!numbers(x?.revenue,segments.length,true) || !numbers(x.cost,segments.length,true) ||
          !numbers(x.operatingExpense,segments.length,true) || !numbers(x.income,segments.length,false) ||
          !numbers(x.countries,geography.length,true) || !numbers([x.total,x.operating],2,false) ||
          x.total<=0 || sum(x.countries)!==x.total || sum(x.revenue)!==x.total ||
          x.revenue.some((v,i)=>v-x.cost[i]-x.operatingExpense[i]!==x.income[i]) ||
          (apple ? (!central || !numbers([central.research,central.administration,central.income],3,false) ||
            central.research>0 || central.administration>0 ||
            central.research+central.administration!==central.income) : central!==null) ||
          sum(x.income)+(central?.income||0)!==x.operating)
        throw Error("Segment revenue, expenses or geographic totals do not reconcile.");
    }
    const recast=!annual && period==="2026-09-30";
    if(recast!==(r.recastOf!==undefined)) throw Error("Check the segment change disclosure.");
    if(recast) {
      const prior=seen.get(r.recastOf),x=results[1],y=prior?.results[0];
      if(!prior || prior.form!==form || prior.period!==ends[1] || prior.filed>=r.filed ||
          prior.segments.length!==3 || segments.length!==2 || y.total!==x.total ||
          y.operating!==x.operating || sum(x.cost)!==sum(y.cost) ||
          sum(x.operatingExpense)!==sum(y.operatingExpense) ||
          prior.geography.join("|")!==geography.join("|") || x.countries.some((v,j)=>v!==y.countries[j]))
        throw Error("Missing or inconsistent earlier disclosure for the recast period.");
      r.original=prior;
    } else delete r.original;
    seen.set(r.accession,r);
  }
  return receipts.reverse();
}

function segmentColumns(r,column) {
  if(!Number.isInteger(column) || column<0 || column+1>=r.results.length)
    throw Error("Choose two adjacent periods within one filing.");
  const a=r.results[column],b=r.results[column+1];
  const pct=(n,d)=>d?100*n/d:null;
  const segments=r.segments.map((label,i)=>({label,sales:a.revenue[i],prior:b.revenue[i],
    growth:pct(a.revenue[i]-b.revenue[i],b.revenue[i]),income:a.income[i],priorIncome:b.income[i],
    margin:pct(a.income[i],a.revenue[i]),priorMargin:pct(b.income[i],b.revenue[i])}));
  const countries=r.geography.map((label,i)=>({label,value:a.countries[i],prior:b.countries[i],
    growth:pct(a.countries[i]-b.countries[i],b.countries[i]),weight:pct(a.countries[i],a.total),
    priorWeight:pct(b.countries[i],b.total)}));
  return {segments,countries};
}

function mountSegmentResults(root,editions) {
  if(!editions.length) return;
  const wrap=tn("details"),bar=tn("div",undefined,"monitor-controls"),source=tn("select"),pair=tn("select");
  const output=tn("div");
  wrap.id="reported-segment-results";
  source.setAttribute("aria-label","Segment filing");
  pair.setAttribute("aria-label","Comparison periods");
  for(const r of editions)
    source.add(new Option(r.form+" · "+r.period+" · filed "+r.filed,r.accession));
  bar.append(source,pair);
  wrap.append(tn("summary","Segment income, geographic mix and recasts"),bar,output);
  root.append(wrap);
  const num=n=>n.toLocaleString("en-US"),pct=n=>n==null?"—":n.toFixed(2)+"%";
  function sourceLine(r) {
    const p=tn("p",r.form+" · filed "+r.filed+" · ","val-note");
    p.append(documentLink(r.section,r.source)," · ",documentLink("Index "+r.accession,r.index));
    return p;
  }
  function render() {
    const r=editions[source.selectedIndex],j=pair.selectedIndex;
    output.replaceChildren();
    const v=segmentColumns(r,j),a=r.results[j],b=r.results[j+1];
    const dates=[r.ends[j],r.ends[j+1]];
    const rows=v.segments.map(x=>[x.label,num(x.sales),num(x.prior),pct(x.growth),num(x.income),
      num(x.priorIncome),pct(x.margin),pct(x.priorMargin)]);
    if(a.central) rows.push(["Corporate",null,null,null,num(a.central.income),num(b.central.income),null,null]);
    rows.push(["Consolidated",num(a.total),num(b.total),pct(100*(a.total-b.total)/b.total),num(a.operating),num(b.operating),
      pct(100*a.operating/a.total),pct(100*b.operating/b.total)]);
    output.append(sourceLine(r),tn("p",(r.form==="10-K"?"Fiscal years":"Three months")+" ended "+dates.join(" and ")+
      " · USD millions · "+r.basis,"val-note"));
    if(r.original) output.append(tn("p","Note 1 · The company recast the earlier quarter into two segments. Use this basis for growth. Consolidated revenue and operating income are unchanged."));
    output.append(terminalTable(["Segment","Revenue","Prior","Growth","Operating income","Prior income","Margin","Prior margin"],rows));
    if(a.central) output.append(terminalTable(["Corporate expenses",...dates],[
      ["Research and development",num(a.central.research),num(b.central.research)],
      ["General and administrative",num(a.central.administration),num(b.central.administration)]]));
    output.append(tn("h4","Geographic revenue"),terminalTable(["Market",...dates,"Growth","Mix","Prior mix"],
      v.countries.map(x=>[x.label,num(x.value),num(x.prior),pct(x.growth),pct(x.weight),pct(x.priorWeight)])));
    const proof=tn("details");
    proof.append(tn("summary","Check segment costs · "+dates[0]),terminalTable(
      ["Segment","Revenue","Cost of revenue","Operating expenses","Operating income"],r.segments.map((name,i)=>
        [name,num(a.revenue[i]),num(a.cost[i]),num(a.operatingExpense[i]),num(a.income[i])])));
    output.append(proof);
    if(!r.original) return;
    const prior=r.original,u=prior.results[0],details=tn("details");
    details.append(tn("summary","Original three-segment presentation · "+prior.period),sourceLine(prior),
      tn("p","The company changed the reporting groups. No one-to-one reassignment of the old segment rows is assumed.","val-note"),
      terminalTable(["As originally reported","Revenue","Operating income"],
        [...prior.segments.map((name,i)=>[name,num(u.revenue[i]),num(u.income[i])]),
        ["Consolidated",num(u.total),num(u.operating)]]));
    output.append(details);
  }
  source.onchange=()=>{
    pair.replaceChildren();
    const r=editions[source.selectedIndex];
    for(let i=0;i<r.ends.length-1;i++)
      pair.add(new Option(r.ends[i]+" vs "+r.ends[i+1],String(i)));
    pair.disabled=pair.options.length===1;
    render();
  };
  pair.onchange=render;
  source.onchange();
}

function mountPublicFilings(host,row,cutoff) {
  const box=valElement("section"), form=valElement("div",undefined,"monitor-controls");
  box.id="public-filing-desk";
  const date=valElement("input"), timeline=valElement("div");
  const tag=valElement("label","Filed before ");
  date.type="date";date.max=date.value=cutoff;tag.append(date);
  const review=valElement("div"), exhibits=valElement("div");
  review.setAttribute("role","status");exhibits.setAttribute("role","status");
  function link(label,url) {
    const a=valElement("a",label);
    a.href=url;a.target="_blank";a.rel="noopener noreferrer";
    return a;
  }
  let version=0, baseline, allWorkforce=false;
  const cik=row.cik;
  function draw() {
    version++;baseline=null;
    for(const area of [timeline,review,exhibits]) area.replaceChildren();
    compare.disabled=read.disabled=true;
    if(!date.validity.valid || !publicFilingDay(date.value) || date.value>cutoff) {
      timeline.textContent="Select a valid date through "+cutoff+".";
      return;
    }
    const through=date.value, indexes=new Map();
    function include(form,accession,filed,period) {
      const url=publishedIndex(cik,accession,filed,through);
      if(!url || (period && (!publicFilingDay(period) || period>filed))) return;
      if(!indexes.has(accession)) indexes.set(accession,{form,accession,filed,url,periods:new Set()});
      if(period) indexes.get(accession).periods.add(period);
    }
    const annual=annualDisclosure(report.annual_disclosures,cik,through,row),
      notes=annualNoteFacts(row,through,report.annual_disclosures);
    if(annual) include(annual.form,annual.accession,annual.filed,annual.end);
    for(const r of notes) include(r.form,r.accession,r.filed,r.end);
    const interim=row.quarterly_filing;
    if(interim?.status==="available" && ["10-Q","10-Q/A"].includes(interim.form) &&
        publicFilingDay(interim.period_end) && filingIdentity(row,interim) &&
        (interim.cik!==undefined || quarterSource(row,interim)))
      include(interim.form,interim.accession,interim.filed,interim.period_end);
    let segments=[];
    try {
      segments=segmentEditions(report.segment_recasts??[],cik,through);
      for(const r of segments) include(r.form,r.accession,r.filed,r.period);
    } catch {
      segments=null;
    }
    for(const event of Array.isArray(row.event_evidence)?row.event_evidence:[]) {
      if(!["8-K","8-K/A"].includes(event?.form) || (event.cik!=null && event.cik!==cik)) continue;
      include(event.form,event.accession,event.filing_date);
      const entry=indexes.get(event.accession);
      if(!entry || entry.form!==event.form || entry.filed!==event.filing_date) continue;
      const primary=filingDocument(entry.url,event.primary_document);
      entry.primary=entry.primary===undefined || entry.primary===primary ? primary : null;
    }
    try {
      baseline=publishedAnnualFacts(row.history,cik,through);
      for(const r of baseline.values()) include("Annual facts",r.accession,r.filed,r.end);
    } catch {review.textContent="Annual receipts unavailable in this tab.";}
    const rows=[...indexes.values()].sort((a,b)=>b.filed.localeCompare(a.filed)||b.accession.localeCompare(a.accession));
    timeline.append(valElement("p",row.ticker+" · SEC snapshot "+cutoff+" · "+rows.length+
      " distinct filing indexes. Includes comparative periods. This is a selection of filings.","val-note"));
    if(rows.length) timeline.append(terminalTable(["Filed","Evidence","Fiscal periods","SEC filing index"],
      rows.map(r=>[r.filed,r.primary?link(r.form+" ↗",r.primary):r.form,[...r.periods].sort().join(", ")||"—",link(r.accession,r.url)])));
    const filings=valElement("div"), scope=valElement("select");
    scope.setAttribute("aria-label","Workforce filing coverage");
    scope.add(new Option("Selected issuer","issuer"));
    scope.add(new Option("All covered issuers","all"));
    scope.value=allWorkforce?"all":"issuer";
    function showWorkforce() {
      allWorkforce=scope.value==="all";
      const selected=allWorkforce?"all":cik;
      const records=workforceFilings(selected,through);
      const history=workforceHistory(selected,through);
      filings.replaceChildren(valElement("p",(allWorkforce?"All covered issuers":row.ticker)+" · "+
        (records.length+history.length)+" selected 8-K filings and amendments filed before "+through+
        ". Historical sample. Check subsequent filings before treating plans as completed.","val-note"));
      if(records.length) filings.append(terminalTable(
        ["Filed","Issuer","Disclosure","Reported scope","Primary","Filing index"],
        records.map(r=>[r.filed,r.name,r.stage,r.scope,link("8-K ↗",r.primary),link(r.accession,r.url)])));
      if(history.length) {
        const changes=valElement("section");
        changes.id="workforce-history";
        changes.append(valElement("h4","Additional Item 2.05 filing histories"),
          valElement("p","Shown in filing order for each issuer. Plans, departures and headcount changes can overlap. Do not add the figures.","val-note"),
          terminalTable(["Filed","Issuer","Disclosure","Reported scope","Primary","Filing index","Amends"],
            history.map(r=>[r.filed,r.name,r.stage,r.scope,link(r.form+" ↗",r.primary),link(r.accession,r.url),r.original])));
        filings.append(changes);
      }
    }
    scope.onchange=showWorkforce;
    const workforce=valElement("details");
    workforce.id="workforce-filings";
    workforce.append(valElement("summary","Workforce disclosures · SEC Item 2.05"),scope,filings);
    workforce.open=allWorkforce || workforceFilings(cik,through).length>0 || workforceHistory(cik,through).length>0;
    showWorkforce();
    mountAnnualNotes(timeline,annual,notes,link,{row,tables:report.annual_disclosures,before:through,snapshot:cutoff});
    if(segments) mountSegmentResults(timeline,segments);
    else timeline.append(valElement("p","Segment results withheld. Check the source, period and consolidated totals.","val-alert"));
    timeline.append(workforce);
    read.disabled=!/^\d{10}$/.test(cik)||!Number(cik);
    compare.disabled=!baseline?.size || row.history_path!=="index-financials/"+cik+".json";
  }
  async function request(button,output,path,render) {
    const id=version;
    button.disabled=true;
    output.textContent="Checking published evidence…";
    try {
      const response=await fetch("./"+path,{credentials:"omit",redirect:"error",cache:"no-store",
        mode:"same-origin",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)});
      if(!response.ok || !response.headers.get("content-type")?.startsWith("application/json")) throw Error();
      const text=await response.text();
      if(id!==version || !box.isConnected) return;
      if(text.length>1000000) throw Error();
      output.replaceChildren();
      render(JSON.parse(text));
    } catch {
      if(id===version) output.textContent="Published evidence unavailable or invalid. No records changed.";
    } finally {if(id===version) button.disabled=false;}
  }
  const compare=tb("Compare with published annual data",()=>request(compare,review,"index-financials/"+cik+".json",data=>{
    if(!annualPacketOwner(row,data,{comparison:true}) || !publicFilingDay(data?.as_of) || data.as_of<cutoff || data.as_of>new Date().toISOString().slice(0,10) ||
       typeof data.snapshot_id!=="string" || !/^[a-f0-9]{64}$/.test(data.snapshot_id)) throw Error();
    const latest=publishedAnnualFacts(data.history,cik,date.value);
    if(!latest.size) {
      review.textContent="No eligible published annual receipts before "+date.value+
        ". Check the tab’s filing indexes above or choose a later cutoff.";
      return;
    }
    const {matched,onlyBefore,onlyAfter,changes}=comparePublishedFacts(baseline,latest);
    const editions=report.financial_build_id && data.build_id ?
      " · "+(report.financial_build_id===data.build_id?"same build":"different builds"):"";
    review.append(valElement("p","Tab "+cutoff+" vs site "+data.as_of+editions+" · "+matched+" matched · "+
      onlyBefore+" tab only · "+onlyAfter+" site only · "+changes.length+" differences. Filed before "+date.value+
      ". A revision or a new source alone cannot establish a restatement.","val-note"));
    const cell=f=>{
      const div=valElement("div",f.value.toLocaleString("en-US",{maximumFractionDigits:10}));
      div.append(valElement("br"),link(f.filed+" ↗",f.url),valElement("br"),valElement("small",f.tag));
      if(f.start) div.append(valElement("br"),valElement("small","From "+f.start));
      div.style.overflowWrap="anywhere";
      return div;
    };
    const signed=(n,digits=10)=>Number.isFinite(n)?n.toLocaleString("en-US",{
      maximumFractionDigits:digits,signDisplay:"exceptZero"}):"—";
    if(changes.length) review.append(
      valElement("p","Change uses later minus earlier filing, regardless of download order. A dash means the two receipts cannot be ordered or compared.","val-note"),
      terminalTable(["Period","Metric","Tab USD","Site USD","Review","Later receipt","Change USD"],
        changes.map(({a,b,reason,later,delta,conflict})=>[a.end,a.key.replaceAll("_"," "),cell(a),cell(b),reason,
          later?link(later.filed+" ↗",later.url):conflict||"—",signed(delta)])));
    const ratios=publishedRatioChanges(baseline,latest);
    if(ratios.length) {
      function sources(r) {
        const span=valElement("span");
        span.append(link(r.n.filed+" ↗",r.n.url));
        if(r.base.accession!==r.n.accession) span.append(" / ",link(r.base.filed+" ↗",r.base.url));
        return span;
      }
      review.append(valElement("h4","Effect of filing changes"),
        terminalTable(["Period","Measure","Earlier","Later","Change (pp)","Earlier sources","Later sources"],
          ratios.map(({prior,latest,delta})=>[latest.end,latest.label,prior.value.toFixed(4)+"%",
            latest.value.toFixed(4)+"%",signed(delta,4),sources(prior),sources(latest)])));
    }
  }));
  const read=tb("Check subsidiary exhibits",()=>request(read,exhibits,"relationship-candidates.json",data=>{
    const rows=publishedExhibits(data,cik,date.value);
    exhibits.append(valElement("p",rows.length?
      "Published example · Unreviewed subsidiary candidates. No control, ownership percentage or joint venture established.":
      "No matching Exhibit 21 candidate in this limited example. Subsidiary coverage is unknown.","val-note"));
    if(rows.length) exhibits.append(terminalTable(["Candidate","Jurisdiction","As of","Observed","Source"],
      rows.map(r=>[r.target.legal_name,r.target.jurisdiction,r.valid_from.slice(0,10),r.observed_at.slice(0,10),
        link("Exhibit 21 ↗",r.evidence_url)])));
  }));
  date.oninput=draw;
  form.append(tag,compare,read);
  box.append(valElement("h3","Published SEC evidence"),form,timeline,review,exhibits);
  host.append(box);
  draw();
}


// Distinguish a later report about an amended plan from an amendment of an
// SEC report. The event, the report date and the effective date can differ.
function filingEventHistory(records,before,through) {
  const documents=filedRecords(records,before,through);
  const receipts=new Map(),rows=[],names=new Map();
  const valid=ok=>{if(!ok) throw Error("Check the event and its source lineage.");};
  const short=s=>typeof s==="string" && s===s.trim() && s.length>0 && s.length<=480;
  for(const r of documents) {
    const amended=["correction","supplement"].includes(r.link);
    valid(!receipts.has(r.accession) && ["original","follow-up","supplement","correction"].includes(r.link) &&
      r.form===(amended?"8-K/A":"8-K") && publicFilingDay(r.period) && r.period<=r.filed &&
      short(r.issuer) && (!names.has(r.cik) || names.get(r.cik)===r.issuer) &&
      Array.isArray(r.events) && r.events.length && r.events.length<=20);
    names.set(r.cik,r.issuer);
    const original=receipts.get(r.ref);
    if(r.link==="original") valid(r.ref===null);
    else valid(original && original.cik===r.cik && original.filed<r.filed &&
      (amended?r.period===original.period:r.period>=original.period));
    const entries=[];
    for(const event of r.events) {
      const {type,item,day,title,affected,detail,anchor,effective,condition}=event;
      valid([title,affected,detail,anchor].every(short) && r.section.includes(item) &&
        ((type==="Management" && item==="5.02") ||
          (type==="Chapter 11" && ["7.01","1.03"].includes(item)) ||
          (type==="Receivership" && item==="1.03")));
      valid((day===null || (publicFilingDay(day) && day<=r.filed)) &&
        // An expected start requires a dated decision. The decision may
        // precede the report period, and the start can follow the filing.
        (effective===null || (publicFilingDay(effective) && condition===null &&
          day!==null && effective>=day)) &&
        (condition===null || short(condition)));
      valid(!entries.some(e=>e.item===item && e.affected===affected));
      const match=original?.entries.find(e=>e.type===type && e.affected===affected);
      if(amended) valid(match && match.item===item && !match.corrected);
      // Only changes identified as corrections can supersede a prior event.
      // Do not allow a supplied link to suppress an unrelated disclosure.
      valid(!Object.hasOwn(event,"corrected") && !Object.hasOwn(event,"prior"));
      const row={...event,cik:r.cik,issuer:r.issuer,period:r.period,filed:r.filed,
        link:r.link,form:r.form,accession:r.accession,index:r.index,
        passage:r.source+"#:~:text="+encodeURIComponent(anchor),
        prior:original?{accession:original.accession,filed:original.filed,index:original.index,
          summary:match?match.title+" · "+match.detail:null}:null};
      if(r.link==="correction") match.corrected={accession:r.accession,filed:r.filed,index:r.index};
      rows.push(row);
      entries.push(row);
    }
    receipts.set(r.accession,{...r,entries});
  }
  return rows;
}

// Compare only accounts explicitly restated by an issuer. An 8-K/A can amend a
// warning without supplying the replacement 10-Q or 10-K financial statements.
function restatementHistory(records,before) {
  const filings=filedRecords(records,before),histories=new Map(),unique=new Set();
  const invalid=()=>{ throw Error("Check SEC statement periods, warning history and restatement totals."); };
  const hasKeys=(obj,expected)=>obj && typeof obj==="object" && !Array.isArray(obj) &&
    Object.keys(obj).length===expected.length && expected.every(k=>Object.hasOwn(obj,k));
  const integer=v=>Number.isSafeInteger(v) && Math.abs(v)<1e9;
  function amounts(r,original) {
    const annual=r.form.startsWith("10-K"),current=r.accounts;
    const income=["revenue","cost","gross","operating","loss","minorityLoss","commonLoss","epsCents"];
    const balance=["stockholders","minority","equity"];
    const sections=annual?{balance:[...balance,"paidIn",...(original?["redeemable"]:[])],year:["loss"]}:
      {balance:[...balance,"assets","liabilities"],quarter:income};
    if(!annual && r.period==="2024-03-30") sections.sixMonths=income;
    if(!annual && r.period==="2024-06-29") sections.nineMonths=income;
    if(r.unit!=="USD thousands" || (annual ? r.perShare!==undefined : r.perShare!=="US cents") ||
        !hasKeys(current,Object.keys(sections))) invalid();
    for(const [part,fields] of Object.entries(sections)) {
      const data=current[part],end={};
      if(!hasKeys(data,fields)) invalid();
      for(const k of fields) {
        const v=data[k];
        if(original) {
          // The Radio One amendment shows a dash for the old mezzanine line.
          const first=k==="redeemable" ? 0 : original.accounts[part][k];
          if(!Array.isArray(v) || v.length!==3 || !v.every(integer) || first!==v[0] || v[0]+v[1]!==v[2]) invalid();
          end[k]=v[2];
        } else {
          if(!integer(v)) invalid();
          end[k]=v;
        }
      }
      if(part==="balance") {
        if(end.stockholders+end.minority!==end.equity ||
           (!annual && end.assets!==end.liabilities+end.equity) ||
           (annual && original && (data.equity[1]!==-data.redeemable[1] ||
             data.paidIn[1]!==data.stockholders[1]))) invalid();
      } else if(annual) {
        if(original && data.loss[1]!==0) invalid();
      } else if(end.revenue-end.cost!==end.gross || end.commonLoss+end.minorityLoss!==end.loss) invalid();
    }
  }
  for(const r of filings) {
    const {cik,form,period,accession,document,filed}=r;
    const annual=cik==="0001041657",warning=form==="8-K" || form==="8-K/A",change=form.endsWith("/A");
    const filename=annual ? (warning?"form8-kjuly222010.htm":change?"form10-ka2009.htm":"form10-k2009.htm") :
      (warning && change?"d868548d8ka.htm":"sym-"+String(period).replaceAll("-","")+".htm");
    if(!publicFilingDay(period) || period>filed || unique.has(accession) ||
       accession.slice(11,13)!==filed.slice(2,4) || document!==filename ||
       (!annual && cik!=="0001837240") || r.issuer!==(annual?"Radio One":"Symbotic") ||
       typeof r.note!=="string" || !r.note.trim() || r.note.length>700) invalid();
    unique.add(accession);
    if(annual && (warning || change)) r.index+="l";
    if(warning) {
      const affected=Array.from(histories.values()).filter(h=>h.original.cik===cik);
      if(r.section!=="Item 4.02" || r.accounts!==undefined || r.original!==undefined ||
          period!==(annual?"2010-07-22":"2024-11-18") || !Array.isArray(r.affected) ||
          affected.length!==(annual?1:3) || affected.length!==r.affected.length) invalid();
      for(const h of affected) {
        const previous=h.notices.at(-1);
        if(!r.affected.includes(h.original.accession) || h.original.filed>=period || h.amendment ||
            change!==!!previous || r.updates!==previous?.accession ||
            (change && (previous.period!==period || previous.filed>=filed || previous.form!=="8-K"))) invalid();
        h.notices.push(r);
      }
      continue;
    }
    if(form!==(annual?"10-K":"10-Q")+(change?"/A":"") || period>=filed ||
       (annual ? period!=="2009-12-31" : !["2023-12-30","2024-03-30","2024-06-29"].includes(period)) ||
       r.section!==(annual?(change?"Note 2":"Item 8"):(change?"Note 3":"Part I, Item 1"))) invalid();
    if(!change) {
      if(r.original!==undefined || r.notice!==undefined ||
          Array.from(histories.values()).some(h=>h.original.cik===cik && h.original.period===period)) invalid();
      amounts(r);
      histories.set(accession,{original:r,notices:[],amendment:null});
    } else {
      const h=histories.get(r.original),latest=h?.notices.at(-1);
      if(!latest || h.amendment || h.original.cik!==cik || h.original.period!==period ||
         latest.filed>=filed || latest.accession!==r.notice) invalid();
      amounts(r,h.original);
      h.amendment=r;
    }
  }
  return Array.from(histories.values()).sort((a,b)=>b.original.period.localeCompare(a.original.period));
}

function restatementRows(h) {
  const parts={balance:"Balance sheet",quarter:"3 months",sixMonths:"6 months",nineMonths:"9 months",year:"Year"};
  const labels={assets:"Total assets",liabilities:"Total liabilities",stockholders:"Stockholders’ equity",
    minority:"Noncontrolling interests",equity:"Total equity",revenue:"Revenue",cost:"Cost of revenue",
    gross:"Gross profit",operating:"Operating loss",loss:"Net loss",minorityLoss:"Loss to noncontrolling interests",
    commonLoss:"Loss to common stockholders",epsCents:"Basic and diluted loss per share",paidIn:"Additional paid-in capital",
    redeemable:"Redeemable noncontrolling interests"};
  const source=h.amendment || h.original;
  return Object.entries(source.accounts).flatMap(([part,items])=>Object.entries(items).map(([k,v])=>{
    const share=k==="epsCents",factor=share?100:1;
    const cells=Array.isArray(v)?v:[v];
    return {duration:parts[part],label:labels[k],unit:share?"USD/share":source.unit,
      values:cells.map(x=>x/factor)};
  }));
}

function secHistoryPanel(host,id,title,data,read,describe,show) {
  const panel=tn("details",undefined,"health-section");
  panel.id=id;
  panel.append(tn("summary",title));
  host.after(panel);
  panel.ontoggle=()=>{
    if(!panel.open || panel.childElementCount>1) return;
    const bar=tn("div",undefined,"monitor-controls"),select=tn("select"),before=tn("input"),
      status=tn("p","","val-note"),body=tn("div");
    status.setAttribute("role","status");
    before.type="date";
    before.max=before.value=report.as_of;
    for(const [name,field] of [["Filed before",before],["Company and report",select]]) {
      const label=tn("label",name+" ");
      field.setAttribute("aria-label",name);
      label.append(field);
      bar.append(label);
    }
    function draw() {
      const chosen=select.value;
      select.replaceChildren();
      select.disabled=true;
      body.replaceChildren();
      try {
        if(!publicFilingDay(before.value) || before.value>report.as_of)
          throw Error("Use a valid date through "+report.as_of+".");
        const list=read(data,before.value);
        for(const row of list) {
          const option=tn("option",describe(row));
          option.value=row.original.accession;
          select.append(option);
        }
        if(!list.length) {
          status.textContent="No eligible documents in this collection before "+before.value+".";
          return;
        }
        select.disabled=false;
        const item=list.find(row=>row.original.accession===chosen) || list[0];
        select.value=item.original.accession;
        status.textContent=show(body,item,before.value);
      } catch(error) {
        body.replaceChildren();
        status.textContent=error.message;
      }
    }
    bar.append(tb("Latest report date",()=>{ before.value=report.as_of; draw(); }));
    panel.append(bar,status,body);
    before.oninput=select.onchange=draw;
    draw();
  };
  return panel;
}

function secHistoryTable(receipts) {
  return terminalTable(["Filed","Report date","Document","SEC filing index","Company disclosure"],
    receipts.map(r=>{
      const detail=tn("div",r.note);
      detail.style.whiteSpace="normal";
      detail.style.minWidth="24ch";
      detail.style.maxWidth="72ch";
      return [r.filed,r.period,documentLink(r.form+" · "+r.section,r.source),documentLink(r.accession,r.index),detail];
    }));
}

function mountRestatementReceipts(host) {
  return secHistoryPanel(host,"restatement-receipts","SEC restatements · Warnings and corrected accounts",
    report.restatement_receipts,restatementHistory,h=>h.original.issuer+" · "+h.original.period,
    (body,h,before)=>{
      const {original,notices,amendment}=h,history=[original,...notices,...(amendment?[amendment]:[])];
      const rows=restatementRows(h),head=["Period","Account","Units","Originally reported"];
      if(amendment) head.push("Signed adjustment","As restated");
      const status=amendment ? "Restated · Use the amended accounts filed "+amendment.filed+". Original amounts are superseded." :
        notices.length ? "Do not rely on these original accounts. No amended statements in this selection yet." :
        "Original filing · No subsequent warning in this collection before "+before+".";
      const cells=rows.map(r=>[r.duration,r.label,r.unit,...r.values]);
      body.append(tn("h4",original.issuer+" · CIK "+original.cik+" · Period ended "+original.period),
        secHistoryTable(history),
        tn("p","Selected SEC statements only. Amounts follow each published duration independently. Rounding can cause differences between quarters and year-to-date totals.","val-note"),
        terminalTable(head,cells.map(row=>row.map((x,i)=>{
          if(i<3) return x;
          const digits=row[2]==="USD/share"?2:0;
          return x.toLocaleString("en-US",{minimumFractionDigits:digits,maximumFractionDigits:digits,
            signDisplay:i===4?"exceptZero":"auto"});
        }))));
      if(amendment && original.form==="10-K")
        body.append(tn("p","The amendment shows a dash for the original redeemable balance. The comparison uses zero for that line.","val-note"));
      body.append(tb("Export comparison",()=>{
        const meta=["Issuer","CIK","Period ended","Filed before","Reliance status","Original","Notice history","Amendment","Original source","Correction source"];
        const context=[original.issuer,original.cik,original.period,before,status,original.accession,
          notices.map(r=>r.source).join(" "),amendment?.accession,original.source,amendment?.source];
        terminalCSV([[...meta,...head],...cells.map(row=>[...context,...row])],
          "sec-accounts-"+original.cik+"-"+original.period+"-before-"+before+".csv");
      }));
      return status;
    });
}

// A change in one regulatory instrument does not close the others. Keep the
// issuer, legal entity and earlier receipt together, including same-day exhibits.
function disclosureCaseHistory(data,before,accounts) {
  const rows=filedRecords(data,before),known=new Map(),cases=new Map();
  const bank="0001033012",work="0001500435",controls="0001837240";
  const types={
    order:[bank,"8-K","d427799d8k.htm"],terms:[bank,"EX-10.2","d427799dex102.htm","order"],
    review:[bank,"10-Q","fbc2014063010-q.htm","order"],
    settlement:[bank,"8-K","a8-kcurrentreport20140929.htm"],
    lifting:[bank,"EX-99.1","consentorderpressrelease-f.htm","order"],
    liftingParent:[bank,"10-Q","fbc2018093010q.htm","review"],
    expiration:[bank,"EX-99.1","pressrelease3q2019.htm","settlement"],
    controls:[controls,"10-Q","sym-20240629.htm"],revised:[controls,"10-Q/A","sym-20240629.htm","controls"],
    plan:[work,"8-K","gpro-20260407.htm"],supplement:[work,"8-K/A","gpro-20260407.htm","plan"]
  };
  const titles={[bank]:"Flagstar · Regulatory orders",[work]:"GoPro · Workforce and costs",
    [controls]:"Symbotic · Disclosure controls"};
  const fail=()=>{ throw Error("Check the disclosure source, attribution and sequence."); };
  const actions={order:["ots replaced","occ issued"],review:["occ reported","fed reported"],
    settlement:["cfpb settled"],lifting:["occ terminated"],liftingParent:["fed lifted"],expiration:["cfpb expired"]};
  const text=s=>typeof s==="string" && s.trim() && s.length<=600;
  // Process the primary report before its same-accession exhibit in either input order.
  rows.sort((a,b)=>a.filed.localeCompare(b.filed) || Number(a.key==="terms")-Number(b.key==="terms"));
  for(const r of rows) {
    const {key,cik,form}=r;
    if(!Object.hasOwn(types,key) || known.has(key)) fail();
    const [issuer,kind,name,prior]=types[key],parent=known.get(prior);
    if(cik!==issuer || form!==kind || r.document!==name || !publicFilingDay(r.period) || r.period>r.filed ||
       r.accession.slice(11,13)!==r.filed.slice(2,4) || (prior && !parent) || r.prior!==parent?.accession ||
       (parent && (key==="terms" ? parent.filed!==r.filed || parent.period!==r.period || parent.accession!==r.accession :
         parent.filed>=r.filed || parent.accession===r.accession || (form.endsWith("/A") && parent.period!==r.period))) ||
       !text(r.note) || !Array.isArray(r.excerpts) || !r.excerpts.length || r.excerpts.length>8 ||
       !r.excerpts.every(text)) fail();
    if(["order","terms","settlement","lifting"].includes(key)) r.index+="l";
    known.set(key,r);
    if(!cases.has(cik)) cases.set(cik,{original:r,title:titles[cik],events:[],positions:new Map()});
    const h=cases.get(cik);
    h.events.push(r);
    const required=actions[key]||[];
    if(!Array.isArray(r.actions??[]) || (r.actions??[]).length!==required.length) fail();
    for(const [i,item] of (r.actions??[]).entries()) {
      if(!Array.isArray(item) || item.length!==3) fail();
      const [agency,state,day]=item,previous=h.positions.get(agency);
      if(agency+" "+state!==required[i] || (state==="reported" ? day!==null : state==="expired" ?
         day!=="2019 Q3" || r.filed<"2019-10-01" : !publicFilingDay(day) || day>r.filed ||
         (previous && day<=previous.receipt.filed)) ||
         (key==="order" || key==="settlement") && day!==r.period ||
         (["lifted","expired","terminated"].includes(state) && !previous)) fail();
      h.positions.set(agency,{state,day,receipt:r});
    }
    if(cik===work) {
      const w=r.workforce,c=r.costs,valid=n=>Number.isSafeInteger(n) && n>0 && n<=1e7;
      const pair=a=>Array.isArray(a) && a.length===2 && a.every(valid) && a[0]<=a[1];
      if(!w || c?.unit!=="USD thousands" || !valid(w.percent) || w.percent>100 ||
         !valid(w.completion) || w.completion<Number(r.filed.slice(0,4))) fail();
      if(key==="plan") {
        if(!publicFilingDay(w.basis) || w.basis>=r.period || !valid(w.headcount) || !valid(w.planned) ||
           Math.round(100*w.planned/w.headcount)!==w.percent ||
           ![c.aggregate,c.q2,c.q3,c.q4].every(pair) ||
           c.aggregate.some((n,i)=>n!==c.q2[i]+c.q3[i]+c.q4[i])) fail();
      } else {
        if(![w.notified,w.phaseTwo,w.withAttrition,w.separated,c.q2Severance,c.phaseTwoCeiling].every(valid) ||
           w.notified>w.phaseTwo || w.separated+w.phaseTwo>w.withAttrition ||
           Math.round(100*w.withAttrition/parent.workforce.headcount)!==w.percent || c.remainder!==null ||
           !publicFilingDay(w.notice) || w.notice>r.filed || w.notice<=parent.filed ||
           !publicFilingDay(w.plannedEnd+"-01") || w.plannedEnd+"-01"<=r.filed ||
           w.completion!==Number(w.plannedEnd.slice(0,4))) fail();
      }
    }
    if(cik===controls) {
      const related=restatementHistory(accounts,before).find(item=>item.original.accession===h.original.accession);
      const source=key==="controls"?related?.original:related?.amendment;
      if(!source || ["cik","filed","period","form","document","accession"].some(k=>r[k]!==source[k])) fail();
      h.accounts=related;
    }
  }
  if(known.has("order")!==known.has("terms") ||
      (!!cases.get(controls)?.accounts.amendment)!==known.has("revised")) fail();
  return Array.from(cases.values()).sort((a,b)=>b.original.filed.localeCompare(a.original.filed));
}

function disclosureExcerpts(h) {
  return h.events.flatMap(r=>r.excerpts.map(text=>{
    const hits=filingPassages([text],r.form);
    const signals=hits.map(hit=>[hit.topic,hit.signal,hit.cue].filter(Boolean).join(" · "));
    return {r,text,signal:signals.join(" / ") || "Insufficient wording for a signal"};
  }));
}

function workforceComparison(h) {
  const [plan,update]=h.events,w=plan.workforce,c=plan.costs;
  const range=a=>a[0]===a[1]?a[0]/1000:(a[0]/1000)+"–"+(a[1]/1000);
  const people=[
    [plan,"Q1 ending headcount",w.headcount,w.basis,"Reported"],
    [plan,"Worldwide plan","≈"+w.planned+" ("+w.percent+"%)","By end "+w.completion,"Initial estimate"]];
  const money=[
    [plan,"Whole plan charges",range(c.aggregate),"Original estimate"],
    ...["q2","q3","q4"].map(k=>[plan,k.toUpperCase()+" 2026 cash",range(c[k]),"Original estimate"])];
  if(update) {
    const u=update.workforce,v=update.costs;
    people.push([update,"Separated to date","≈"+u.separated,"By "+update.filed,"Excludes Phase 2 notices"],
      [update,"US notices",u.notified,u.notice,"Termination planned "+u.plannedEnd],
      [update,"Phase 2","≈"+u.phaseTwo,"Q1 2027","Expected · Includes US notices"],
      [update,"Total decline incl. attrition","≈"+u.withAttrition+" ("+u.percent+"%)","By completion in "+u.completion,"Broader estimate"]);
    money.push([update,"Q2 2026 severance",v.q2Severance/1000,"Recorded charge"],
      [update,"Phase 2 charges","Up to ≈"+v.phaseTwoCeiling/1000,"Expected cash mostly Q1 2027"],
      [update,"Remaining plan costs",null,"No estimate in amendment"]);
  }
  return {people,money};
}

function mountDisclosureCases(host) {
  const read=(data,cutoff)=>disclosureCaseHistory(data,cutoff,report.restatement_receipts);
  return secHistoryPanel(host,"disclosure-history","Workforce, regulatory orders and control findings",
    report.disclosure_cases,read,h=>h.title,(body,h,before)=>{
      const events=[...h.events,...(h.accounts?.notices||[])].sort((a,b)=>a.filed.localeCompare(b.filed));
      const latest=events.at(-1),excerpts=disclosureExcerpts(h);
      let status="Last selected filing "+latest.filed+" · Historical evidence through this document only.";
      const cite=r=>documentLink(r.filed+" · "+r.form,r.source);
      const grid=(labels,rows)=>terminalTable(["Source",...labels],rows.map(([r,...values])=>[cite(r),...values]));
      body.append(tn("h4",h.title+" · CIK "+h.original.cik));
      if(h.original.key==="plan") {
        const {people,money}=workforceComparison(h);
        body.append(grid(["Scope","Employees","When","Basis"],people),
          grid(["Costs","USD millions","Basis"],money));
        if(h.events.length>1) {
          status+=" GoPro changed the timing. The revised total includes voluntary departures. Counts overlap.";
          body.append(tn("p","Do not add notices to separations or combine expense estimates with cash payments. The earlier whole-plan range is historical.","val-note"));
        }
      } else if(h.accounts) {
        if(h.accounts.amendment) status+=" Revised conclusion · Material weaknesses identified.";
        else if(h.accounts.notices.length) status+=" Non-reliance notice · Read the warning before using the earlier report.";
      } else {
        const names={ots:["Flagstar Bank","OTS agreement"],occ:["Flagstar Bank","OCC order"],
          fed:["Flagstar Bancorp","Federal Reserve agreement"],cfpb:["Flagstar Bank","CFPB order"]};
        body.append(grid(["Entity","Instrument","Latest disclosure","Event date or quarter"],
          Array.from(h.positions,([id,{receipt,state,day}])=>[receipt,...names[id],
            state==="reported"?"Reported in force":state,day||"No new date"])),
          tn("p","The status describes the most recent selected disclosure for each instrument. A separate agreement may have different terms.","val-note"));
      }
      body.append(tn("h4","Chronology"),secHistoryTable(events));
      const short=value=>{
        const box=tn("div",value);
        box.style.whiteSpace="normal";
        box.style.minWidth="24ch";
        box.style.maxWidth="65ch";
        return box;
      };
      body.append(tn("h4","Inspect the wording"),
        tn("p","The filing identifies the reporting company. The text check uses each excerpt alone, so it may lack the speaker or scope. Tone describes language, without assigning an investment rating.","val-note"),
        grid(["Source excerpt","Text check"],excerpts.map(({r,text,signal})=>[r,short(text),short(signal)])),
        tb("Export evidence",()=>{
          const rows=events.flatMap(r=>{
            const quotes=excerpts.filter(x=>x.r===r);
            return (quotes.length?quotes:[{}]).map(q=>[h.title,r.cik,before,r.filed,r.period,r.form,r.accession,
              r.section,r.note,q.text,q.signal,r.source,r.index]);
          });
          terminalCSV([["Case","CIK","Filed before","Filed","Report date","Form","Accession","Section",
            "Summary","Excerpt","Text check","Source","SEC index"],...rows],
            "sec-events-"+h.original.cik+"-before-"+before+".csv");
        }));
      return status;
    });
}

function mountFilingEventHistory(host) {
  const panel=tn("details",undefined,"health-section");
  panel.id="filed-event-timeline";
  panel.append(tn("summary","SEC events · Management changes, Chapter 11 and receivership"));
  host.after(panel);
  if(report.restatement_receipts?.length) mountRestatementReceipts(panel);
  if(report.disclosure_cases?.length) mountDisclosureCases(panel);
  panel.ontoggle=()=>{
    if(!panel.open || panel.childElementCount>1) return;
    const bar=tn("div",undefined,"monitor-controls"),start=tn("input"),end=tn("input"),
      type=tn("select"),company=tn("select"),status=tn("p","","val-note"),
      output=tn("div"),inspect=tn("div");
    status.setAttribute("role","status");
    inspect.setAttribute("aria-live","polite");
    start.type=end.type="date";
    start.max=end.max=end.value=report.as_of;
    for(const [title,field] of [["Filed from",start],["Filed through",end],
        ["Reporting company",company],["Event type",type]]) {
      const label=tn("label",title+" ");
      field.setAttribute("aria-label",title);
      label.append(field);
      bar.append(label);
    }
    const labels={original:"Original",correction:"Correction",supplement:"Supplement","follow-up":"Later report"};
    function read(r) {
      inspect.replaceChildren();
      inspect.append(tn("h4",r.title+" · "+r.issuer+" · CIK "+r.cik),
        tn("p",r.affected+" · "+r.detail),tn("p","Report date "+r.period+
          " · Event "+(r.day||"date unspecified")+" · Effective "+(r.effective||r.condition||"date unspecified")),
        documentLink(r.form+" · Item "+r.item,r.passage),tn("span"," · "),
        documentLink(r.accession+" · filed "+r.filed,r.index));
      if(r.prior) {
        const prior=tn("p",labels[r.link]+" · Earlier filing ");
        prior.append(documentLink(r.prior.filed,r.prior.index));
        if(r.prior.summary) prior.append(tn("span"," · Earlier wording · "+r.prior.summary));
        inspect.append(prior);
      }
      if(r.corrected) {
        const warning=tn("p","Superseded · See the correction filed ");
        warning.append(documentLink(r.corrected.filed,r.corrected.index));
        inspect.prepend(warning);
      }
    }
    function draw() {
      const priorCompany=company.value,priorType=type.value;
      output.replaceChildren();
      inspect.replaceChildren();
      company.replaceChildren();
      type.replaceChildren();
      company.disabled=type.disabled=true;
      if(!end.validity.valid || !publicFilingDay(end.value) || end.value>report.as_of ||
        !start.validity.valid || (start.value && (!publicFilingDay(start.value) || start.value>end.value))) {
        status.textContent="Use an ordered filing range through "+report.as_of+".";
        return;
      }
      let events;
      try {events=filingEventHistory(report.filing_events,report.as_of,end.value);}
      catch {status.textContent="Event history could not be verified.";return;}
      const names=new Map(events.map(e=>[e.cik,e.issuer]));
      company.add(new Option("All companies",""));
      for(const [cik,name] of names) company.add(new Option(name,cik));
      if(names.has(priorCompany)) company.value=priorCompany;
      const scoped=events.filter(e=>!company.value || company.value===e.cik);
      const types=new Set(scoped.map(r=>r.type));
      type.add(new Option("All events",""));
      for(const label of types) type.add(new Option(label,label));
      if(types.has(priorType)) type.value=priorType;
      company.disabled=!names.size;
      type.disabled=!types.size;
      const rows=scoped.filter(r=>r.filed>=start.value && (!type.value || r.type===type.value));
      status.textContent=rows.length+" event rows · Selected historical reports filed before "+report.as_of+
        ". Earlier references may predate your range. Conditional actions stay conditional until directly confirmed.";
      if(!rows.length) return;
      const table=terminalTable(["Filed","Reporter","Event","Filing link","Effective or condition"],
        rows.map(r=>[r.filed,r.issuer,tb(r.title,()=>read(r)),
          documentLink((r.corrected?"Superseded":labels[r.link])+" · "+r.form,r.index),
          r.effective||r.condition||"—"]));
      table.querySelector("table").setAttribute("aria-label","Events by filing date");
      output.append(table);
      read(rows.at(-1));
    }
    start.oninput=end.oninput=company.onchange=type.onchange=draw;
    panel.append(bar,status,output,inspect);
    draw();
  };
}
