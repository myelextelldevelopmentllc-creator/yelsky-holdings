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
  const tags=statementTags();
  // Group the listings before making a decision. A later conflicting class
  // must not be hidden by whichever ticker happened to sort first.
  for(const row of rows) {
    if(typeof row?.cik!=="string" || !/^\d{10}$/.test(row.cik) || !Number(row.cik)) continue;
    if(!seen.has(row.cik)) seen.set(row.cik,[]);
    seen.get(row.cik).push(row);
  }
  for(const [cik,group] of seen) {
    const tickers=new Set(group.map(r=>r.ticker));
    const end=group[0].period_end;
    if(group.some(r=>r.category!=="operating" || r.period_end!==end) || !valid(end) || end>=cutoff ||
      (Date.parse(cutoff)-Date.parse(end))/86400000>550) {excluded++;continue;}
    const evidence=[],omissions=[],receipts=new Map();
    const statements=group.map(r=>{
      const [year]=annualReceipts({cik,period_end:end,metrics:r.metrics,evidence:r.evidence,
        period_starts:r.period_starts},cutoff);
      return new Map(year.lines.map(line=>[line.key,line]));
    });
    function read(key,signed=false) {
      const first=statements[0].get(key);
      for(let i=0;i<statements.length;i++) {
        const line=statements[i].get(key), proof=group[i].evidence?.[key];
        if(!line?.url || !tags[key].includes(line.tag) || !Number.isFinite(line.value) ||
           (!signed && line.value<0) || (Object.hasOwn(proof,"value") && proof.value!==line.value) ||
           (line.section!=="Balance" && !valid(line.start))) {
          omissions.push(key+" · missing or incompatible annual evidence");
          return null;
        }
        if(["value","start","tag","filed","accession"].some(k=>first[k]!==line[k])) {
          omissions.push(key+" · conflicting issuer listings");
          return null;
        }
      }
      receipts.set(key,first);
      evidence.push([key,first.value,first.tag,first.filed,first.accession,first.start]);
      return first.value;
    }
    function together(...keys) {
      const items=keys.map(k=>receipts.get(k));
      if(items.some(x=>!x)) return false;
      if(sameAnnualFiling(...items)) return true;
      omissions.push(keys.join(" / ")+" · different filing or fiscal interval");
      return false;
    }
    const cash=read("cash"), due=read("debt_current"), op=read("operating_income",true);
    const interest=read("interest_expense"), assets=read("current_assets"), liabilities=read("current_liabilities");
    const flow=read("operating_cash",true), earnings=read("net_income",true), equity=read("equity",true);
    const ratio=(a,b)=>a!==null && b>0 && Number.isFinite(a/b)?a/b:null;
    const liquidity=together("current_assets","current_liabilities");
    const service=together("operating_income","interest_expense") && interest>0;
    const maturity=together("cash","debt_current");
    const shortfall=maturity ? Math.max(0,due-cash) : null;
    const flags=[
      ["Operating cash flow below zero",flow===null?null:flow<0],
      ["Equity below zero",equity===null?null:equity<0],
      ["Current assets below current liabilities",liquidity?assets<liabilities:null],
      ["Operating income below positive interest expense",service?op<interest:null],
      ["Cash below current portion of long-term debt",maturity?cash<due:null]
    ];
    const known=flags.filter(([,v])=>v!==null).length, hits=flags.filter(([,v])=>v).length;
    const downside=together("net_income","operating_cash","operating_income")?earnings>0 && flow<0 && op>0:null;
    const complete=known===5 && sameAnnualFiling(...[...receipts.values()].filter(r=>r.key!=="net_income"));
    if(known===5 && !complete) omissions.push("Composite · checks use different annual statements");
    if(interest===0) omissions.push("Interest coverage · no positive expense");
    eligible.push({cik,tickers,end,flags,evidence,omissions,shortfall,coverage:service?ratio(op,interest):null,
      current:liquidity?ratio(assets,liabilities):null,downside,known,hits,score:complete?hits:null});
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
    ["Missing checks",r=>r.score===null]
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
    if (row.evidence.length) detail.append(terminalTable(["Input","USD","SEC tag","Period","Filed","Index"],
      row.evidence.map(([key,value,tag,day,acc,start])=>{
        const link=tn("a",acc+" ↗");
        link.href="https://www.sec.gov/Archives/edgar/data/"+Number(row.cik)+"/"+acc.replaceAll("-","")+"/"+acc+"-index.htm";
        link.target="_blank";
        link.rel="noopener noreferrer";
        return [key,number(value),tag,start?start+" to "+row.end:"As of "+row.end,day,link];
      })));
    for(const note of row.omissions) detail.append(tn("p",note.replaceAll("_"," "),"val-note"));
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
      " outside sector, date or listing scope · filings before "+report.as_of+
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
    tn("p","Operating issuers with fiscal years ending within 550 days. Each adverse check adds one point. Scores require all five checks from one annual statement. Select a ticker for the source and rule breakdown.","val-note"),
    controls,status,table,detail,
    tn("p","Debt gap measures the current portion of long-term debt above reported cash. Profit with cash burn requires positive net and operating income with negative operating cash flow. Missing evidence is shown as a dash. No loan terms, default probability, borrow availability or trade recommendation is implied.","val-note"));
  panel.ontoggle=()=>draw(true);
  $("scan-form").before(panel);
  mountOperatingScreens(panel);
  mountSavedUniverse(panel);
  mountIssuerChecks(panel);
}

if(typeof report!=="undefined" && report.sec_issuers && typeof document!=="undefined")
  queueMicrotask(mountCreditReview);

// Operating company screens use a reviewed, common-date universe. No default zeroes.
function operatingScreens(data,cutoff) {
  const day=d=>typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  const cite=s=>typeof s==="string" && s.trim().length>0 && s.length<=150;
  const amount=n=>Number.isFinite(n) && Math.abs(n)<=Number.MAX_SAFE_INTEGER;
  const positive=n=>amount(n) && n>0;
  const days=(b,a)=>(Date.parse(b)-Date.parse(a))/86400000;
  if (!day(cutoff) || !day(data?.asOf) || data.asOf>cutoff || !cite(data.universe) ||
      data.unit!=="USD" || !Array.isArray(data.rows) || !data.rows.length || data.rows.length>5000)
    throw Error("Use a dated USD universe up to the report date with 1–5,000 issuers.");
  const valid=f=>day(f?.end) && day(f.filed) && f.end<=f.filed && f.filed<data.asOf && cite(f.source);
  const seen=new Set(), ranks=[], scores=[], exclusions=[];
  function inputs(f) {
    if (![f.sales,f.assets,f.sga].every(positive) ||
        ![f.receivables,f.cogs,f.currentAssets,f.ppe,f.depreciation,f.currentLiabilities,f.longDebt]
          .every(v=>amount(v) && v>=0) || f.currentAssets+f.ppe>f.assets ||
        f.receivables>f.currentAssets || !positive(f.depreciation+f.ppe)) return null;
    return [f.receivables/f.sales,(f.sales-f.cogs)/f.sales,1-(f.currentAssets+f.ppe)/f.assets,
      f.sales,f.depreciation/(f.depreciation+f.ppe),f.sga/f.sales,(f.currentLiabilities+f.longDebt)/f.assets];
  }
  for (const row of data.rows) {
    const id=row?.cik;
    if (typeof id!=="string" || !/^\d{10}$/.test(id) || !Number(id) || seen.has(id))
      throw Error("Use one unique ten-digit CIK per issuer.");
    seen.add(id);
    const {current:f,prior:p}=row;
    if (row.sector!=="operating" || typeof row.sic!=="string" || !/^[1-9]\d{3}$|^0[1-9]\d{2}$/.test(row.sic) ||
        [49,60,61,62,63,64,65,66,67].includes(Number(row.sic.slice(0,2))) || Number(row.sic)>=9000) {
      exclusions.push([id,"Both","Sector or classification"]);continue;
    }
    if (!valid(f) || days(data.asOf,f.end)>550) {
      exclusions.push([id,"Both","Stale, undated or unavailable annual filing"]);continue;
    }
    const capital=f.operatingNwc+f.ppe;
    if (positive(f.ebit) && amount(f.operatingNwc) && amount(f.ppe) && f.ppe>=0 && positive(capital) &&
        positive(row.ev) && row.evDate===data.asOf && cite(row.evSource) &&
        Number.isFinite(f.ebit/row.ev) && Number.isFinite(f.ebit/capital))
      ranks.push({id,end:f.end,yieldRate:f.ebit/row.ev,roc:f.ebit/capital,capital,filing:f.source,evSource:row.evSource});
    else exclusions.push([id,"Magic Formula","Check EBIT, capital, EV and same-date pricing evidence"]);
    if (!valid(p) || days(f.end,p.end)<350 || days(f.end,p.end)>380 || !amount(f.continuingIncome) || !amount(f.cfo)) {
      exclusions.push([id,"M-score","Check consecutive periods, filing dates, income and CFO"]);continue;
    }
    const now=inputs(f), prior=inputs(p);
    if (!now || !prior || prior.some(n=>n<=0) || now[1]<=0 || now[4]<=0) {
      exclusions.push([id,"M-score","Incomplete inputs or invalid ratio base"]);continue;
    }
    const parts=now.map((v,i)=>[1,4].includes(i)?prior[i]/v:v/prior[i]);
    parts.push((f.continuingIncome-f.cfo)/f.assets);
    const weights=[.920,.528,.404,.892,.115,-.172,-.327,4.679];
    const score=parts.reduce((s,v,i)=>s+v*weights[i],-4.84);
    if (Number.isFinite(score)) scores.push({id,score,parts,prior:p.source,current:f.source});
    else exclusions.push([id,"M-score","Unstable ratios"]);
  }
  for (const metric of ["yieldRate","roc"]) {
    ranks.sort((a,b)=>b[metric]-a[metric]);
    let rank=0;
    ranks.forEach((r,i)=>{
      if (!i || r[metric]!==ranks[i-1][metric]) rank=i+1;
      r[metric+"Rank"]=rank;
      r.sum=(r.sum||0)+rank;
    });
  }
  ranks.sort((a,b)=>a.sum-b.sum || a.id.localeCompare(b.id));
  scores.sort((a,b)=>b.score-a.score || a.id.localeCompare(b.id));
  return {ranks,scores,exclusions};
}

function mountOperatingScreens(host) {
  const panel=tn("details",undefined,"health-section"), file=tn("input"), mode=tn("select"), query=tn("input");
  panel.id="operating-screens";
  file.type="file";file.accept=".json";file.setAttribute("aria-label","Operating company JSON");
  query.type="search";query.placeholder="Filter CIK";query.setAttribute("aria-label","Filter CIK");
  for(const option of ["Magic Formula","Beneish M-score","Exclusions"]) mode.add(new Option(option));
  mode.setAttribute("aria-label","Operating model");
  const controls=tn("div",undefined,"monitor-controls"), status=tn("p","","val-note"), table=tn("div");
  status.setAttribute("role","status");
  let result, summary, offset=0, version=0;
  const pct=n=>(n*100).toFixed(2)+"%";
  const fixed=n=>n.toFixed(3);
  function draw() {
    table.replaceChildren();status.textContent="";
    if (!result) return;
    if(result.headers) {
      const term=query.value.trim().toLowerCase();
      const rows=result.rows.filter(row=>row.some(x=>String(x??"").toLowerCase().includes(term)));
      status.textContent=result.note+" · "+rows.length+" results";
      if(rows.length) table.append(terminalTable(result.headers,rows.slice(offset,offset+15).map(row=>row.map(x=>
        typeof x==="number"?x.toLocaleString("en-US",{maximumFractionDigits:6}):x))));
      if(offset) table.append(tb("Previous records",()=>{offset-=15;draw();}));
      if(offset+15<rows.length) table.append(tb("More records",()=>{offset+=15;draw();}));
      return;
    }
    const {ranks,scores,exclusions}=result;
    const index=mode.selectedIndex;
    const rows=[ranks,scores,exclusions][index].filter(r=>(r.id||r[0]).includes(query.value.trim()));
    status.textContent=summary+" · "+ranks.length+" ranked · "+scores.length+" scored · "+rows.length+" matching rows";
    if (!rows.length) return;
    const slice=rows.slice(offset,offset+15);
    if (index===0) table.append(terminalTable(["CIK","Fiscal end","Rank sum","EBIT / EV","Yield rank","EBIT / capital","Return rank","Capital USD","Filing","EV source"],
      slice.map(r=>[r.id,r.end,r.sum,pct(r.yieldRate),r.yieldRateRank,pct(r.roc),r.rocRank,r.capital.toLocaleString("en-US"),r.filing,r.evSource])));
    if (index===1) table.append(terminalTable(["CIK","M-score","DSRI","GMI","AQI","SGI","DEPI","SGAI","LVGI","TATA","Prior","Current"],
      slice.map(r=>[r.id,fixed(r.score),...r.parts.map(fixed),r.prior,r.current])));
    if (index===2) table.append(terminalTable(["CIK","Screen","Excluded because"],slice));
    if (offset) table.append(tb("Previous results",()=>{offset-=15;draw();}));
    if (offset+15<rows.length) table.append(tb("More results",()=>{offset+=15;draw();}));
  }
  function reset() {
    version++;result=null;offset=0;query.value="";query.placeholder="Filter CIK";
    query.setAttribute("aria-label","Filter CIK");mode.hidden=false;draw();
  }
  window.addEventListener("pagehide",reset);
  query.oninput=mode.onchange=()=>{offset=0;draw();};
  file.onchange=async()=>{
    reset();
    const item=file.files[0], token=version;
    if (!item) return;
    try {
      if (item.size>8000000) throw Error("Use a file up to 8 MB.");
      const text=await item.text();
      if (token!==version) return;
      const data=JSON.parse(text);
      if(data?.view) {
        result=issuerDirectory(data,report.as_of);
        mode.hidden=true;query.placeholder="Filter records";query.setAttribute("aria-label","Filter records");
        draw();return;
      }
      result=operatingScreens(data,report.as_of);
      summary=data.universe+" · "+data.asOf+" · "+data.rows.length+" issuers";
      draw();
    } catch(e) {if(token===version) status.textContent=e instanceof SyntaxError?"Invalid issuer JSON.":e.message;}
  };
  controls.append(file,mode,query,tb("Clear companies",()=>{file.value="";reset();}));
  const help=tn("details");
  help.append(tn("summary","Operating company fields"),
    tn("p","For published disclosures supply view, permitted and publicOrganizations true, through and rows with id, issuer, date, filed, known and source. Public organization identifiers only. Use full replacements."),
    tn("p","Issuer roles · role, subject, jurisdiction, scope, status and end. Common owners · party, basis, instrument, lot and shares. Bonds · instrument, currency, principal, couponPct, maturity, rating and if rated agency, action and ratingDate. Sustainability · metric, unit, method, scope and value."),
    tn("p","One local extract with universe, asOf, unit (USD) and rows. Include cik, sector (operating), sic, ev, evDate, evSource, current and prior annual records. Both records require end, filed and source. Use ISO dates and whole USD basis. Current needs ebit, operatingNwc, ppe, continuingIncome and cfo. Both years need sales, receivables, cogs, currentAssets, ppe, assets, depreciation, sga, currentLiabilities and longDebt.","val-note"));
  panel.append(tn("summary","Operating companies · Magic Formula, Beneish M-score and issuer disclosures"),controls,
    tn("p","Local dated universe · lower rank sums favor higher EBIT yield and return on tangible capital. Eight-variable M-score is a screening statistic. It cannot establish misconduct. Financials and utilities excluded.","val-note"),
    status,table,help);
  host.after(panel);
}

function issuerDirectory(p,asOf) {
  const text=v=>typeof v==="string" && v.length>0 && v.length<=140 && v===v.trim();
  const day=v=>text(v) && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0,10)===v;
  const number=v=>Number.isFinite(v) && Math.abs(v)<=1e15;
  const check=(ok,msg)=>{if(!ok) throw Error(msg);};
  check(p?.permitted===true && p.publicOrganizations===true && day(asOf) && day(p.through) && p.through<asOf &&
    Array.isArray(p.rows) && p.rows.length && p.rows.length<=3000,"Supply permitted public organization data through a day before the report.");
  const records=new Map(),seen=new Set();
  for(const r of p.rows) {
    check(day(r?.known),"Check disclosure date.");
    if(r.known>p.through) continue;
    check([r.id,r.issuer,r.source].every(text) && day(r.filed) && r.filed<=r.known && day(r.date) && r.date<=r.filed,
      "Check issuer, public date, source and effective date.");
    const id=JSON.stringify([r.id,r.known]);
    check(!seen.has(id),"Duplicate record and knowledge date.");
    seen.add(id);
    const old=records.get(r.id);
    check(!old || old.issuer===r.issuer,"Issuer changed across record versions.");
    if(!old || r.filed>old.filed || r.filed===old.filed && r.known>old.known) records.set(r.id,r);
  }
  const data=[...records.values()], cite=r=>r.id+" · "+r.filed+" / "+r.known+" · "+r.source;
  const evidence="Record · filed / known · source";
  const table=(headers,rows,note)=>({headers,rows,note:p.view+" · "+p.through+" · "+note});
  if(p.view==="Common owners") {
    const distinct=new Set(), groups=new Map();
    for(const r of data) {
      check([r.party,r.instrument,r.lot].every(text) && ["Disclosed owner","Manager discretion"].includes(r.basis) &&
        number(r.shares) && r.shares>0,"Check party ID, reporting basis, instrument, distinct lots and positive shares.");
      const key=JSON.stringify([r.date,r.basis,r.party]);
      const lot=JSON.stringify([key,r.instrument,r.lot]);
      check(!distinct.has(lot),"Duplicate lot. Reconcile repeated filings first.");distinct.add(lot);
      const g=groups.get(key)??new Map(), item=g.get(r.instrument)??{r,shares:0,refs:[]};
      check(item.r.issuer===r.issuer && g.size<=50,"Check security mapping or narrow the owner sample.");
      item.shares+=r.shares;item.refs.push(cite(r));
      check(number(item.shares),"Aggregate exceeds numeric limits.");
      g.set(r.instrument,item);groups.set(key,g);
    }
    const pairs=[];
    for(const g of groups.values()) {
      const list=[...g.values()];
      for(let i=0;i<list.length;i++) for(const b of list.slice(i+1)) {
        const a=list[i],r=a.r;
        if(r.issuer===b.r.issuer) continue;
        check(pairs.length<5000,"Narrow the paired sample.");
        pairs.push([r.date,r.party,r.basis,r.issuer,r.instrument,a.shares,b.r.issuer,b.r.instrument,b.shares,
          a.refs.length,b.refs.length,a.refs[0],b.refs[0]]);
      }
    }
    return table(["As of","Public ID","Basis","Issuer A","Instrument A","Shares A","Issuer B","Instrument B","Shares B",
      "Lots A","Lots B","First evidence A","First evidence B"],pairs,"Pairs by exact reporting date and basis. Manager discretion does not establish ownership.");
  }
  if(p.view==="Issuer roles") {
    const roles=["Competitor","Acquisition","Brand owner","Manufacturer","Distributor","Physical asset"];
    return table(["Issuer","Role","Counterparty / asset","Jurisdiction","Scope","Status","Effective","End","Date window",evidence],
      data.map(r=>{
        check(roles.includes(r.role) && [r.subject,r.jurisdiction,r.scope,r.status].every(text) &&
          (r.end===null || day(r.end) && r.end>=r.date) && (r.role!=="Competitor" || r.subject!==r.issuer),
          "Check relationship type, reported scope and interval.");
        return [r.issuer,r.role,r.subject,r.jurisdiction,r.scope,r.status,r.date,r.end,
          r.end && r.end<p.through?"Ended":"Within dates",cite(r)];
      }),"Reported relationships only. No implied acquisition completion, distribution rights or supplier links.");
  }
  if(p.view==="Bonds") {
    return table(["Issuer","Instrument","As of","Currency","Principal","Coupon %","Maturity","Agency","Rating","Action","Rating date",evidence],
      data.map(r=>{
        check(text(r.instrument) && text(r.currency) && /^[A-Z]{3}$/.test(r.currency) && day(r.maturity) &&
          number(r.principal) && r.principal>=0 && (r.couponPct===null || number(r.couponPct) && r.couponPct>=0) &&
          (r.rating===null || text(r.rating) && text(r.agency) && text(r.action) && day(r.ratingDate) && r.ratingDate<=r.date),
          "Check bond terms, rating date, agency and action.");
        return [r.issuer,r.instrument,r.date,r.currency,r.principal,r.couponPct,r.maturity,
          r.rating===null?null:r.agency,r.rating,r.rating===null?null:r.action,r.rating===null?null:r.ratingDate,cite(r)];
      }),"Dated instrument terms and attributed ratings only. Check subsequent actions.");
  }
  check(p.view==="Sustainability","Choose Issuer roles, Common owners, Bonds or Sustainability.");
  const series=new Map();
  const rows=data.sort((a,b)=>a.date.localeCompare(b.date)).map(r=>{
    check([r.metric,r.unit,r.scope,r.method].every(text) && (r.value===null || number(r.value)),
      "Supply method, metric, boundary and units.");
    const key=JSON.stringify([r.issuer,r.metric,r.unit,r.scope,r.method]);
    const old=series.get(key);
    check(!old || old.date!==r.date,"Reconcile duplicate reporting periods.");
    series.set(key,r);
    return [r.issuer,r.metric,r.scope,r.method,r.unit,r.date,r.value,old?.date??null,
      old?.value!=null && r.value!==null?r.value-old.value:null,cite(r),old?cite(old):null];
  });
  return table(["Issuer","Metric","Boundary","Method","Unit","Period","Value","Previous","Change",evidence,"Prior source"],
    rows.reverse(),"Previous supplied period with identical method and scope. No composite score.");
}

// Compare published observations only. Never rescore the universe, match
// listings by ticker alone, or substitute a user-adjusted score for a missing one.
function savedUniverse(rows,original,left,right) {
  if(left===right) throw Error("Select two different strategies.");
  const seen=new Set(), runs=[new Set(),new Set()];
  const data=rows.map(row=>{
    const screens=original.get(row)||row.screens||{};
    const key=JSON.stringify([row.cik,row.exchange,row.ticker]);
    if(seen.has(key)) throw Error("Duplicate listing key. Comparison withheld.");
    seen.add(key);
    const pair=[left,right].map((name,i)=>{
      const s=screens[name];
      if(s?.run_id) runs[i].add(s.run_id);
      const ok=s?.reason==="screened" && typeof s.run_id==="string" && s.run_id.length>0 &&
        Number.isFinite(s.score) && s.score>=0 && s.score<=100 &&
        Number.isSafeInteger(s.rank) && s.rank>0;
      return {score:ok?s.score:null,rank:ok?s.rank:null,group:s?.peer_cohort||"",
        reason:ok?"":s?.reason==="screened"?"Incomplete score receipt":s?.reason||"Not run"};
    });
    const [a,b]=pair;
    const cohort=a.group && a.group===b.group?a.group:"Unmatched cohort";
    return {ticker:row.ticker,cik:row.cik,exchange:row.exchange,cohort,a,b,
      state:a.rank&&b.rank?"Both":a.rank?"Left only":b.rank?"Right only":"Neither"};
  });
  if(runs.some(r=>r.size>1)) throw Error("Mixed strategy runs. Comparison withheld.");
  return {data,runs:runs.map(set=>[...set][0]||"Unavailable")};
}

function mountSavedUniverse(anchor) {
  const panel=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  panel.id="saved-universe";
  const input=(label,options)=>{
    const field=tn("label",label+" "),select=tn("select");
    select.setAttribute("aria-label",label);
    for(const [id,name] of options) select.add(new Option(name,id));
    field.append(select);controls.append(field);return select;
  };
  const choices=["quality","growth","event_driven","quantitative","turnaround","value","deep_value","garp"]
    .map(id=>[id,displayStrategy(id)]);
  const a=input("First strategy",choices), b=input("Second strategy",choices);
  b.value="growth";
  const cohort=input("Published cohort",[["","All cohorts"]]);
  const states=["Both","Left only","Right only","Neither"];
  const outcome=input("Coverage",[["","All listings"],...states.map(s=>[s,s])]);
  outcome.value="Both";
  const filter=tn("input"), note=tn("p",undefined,"val-note"), source=tn("p",undefined,"val-note");
  const table=tn("div",undefined,"table-wrap");
  filter.type="search";filter.placeholder="Ticker or CIK";filter.setAttribute("aria-label","Filter saved comparisons");
  note.setAttribute("role","status");
  let result,offset=0;
  const prev=tb("Previous comparisons",()=>{offset-=15;draw();});
  const next=tb("More comparisons",()=>{offset+=15;draw();});
  const field=x=>x.rank===null?"—":x.score.toFixed(2)+" · #"+x.rank;
  function draw(){
    table.replaceChildren();
    prev.disabled=next.disabled=true;
    if(!result) return;
    const text=filter.value.trim().toUpperCase();
    const selected=result.data.filter(r=>(!cohort.value||r.cohort===cohort.value) &&
      (!text||r.ticker.startsWith(text)||String(r.cik).includes(text)));
    const count=states.map(s=>s+" "+selected.filter(r=>r.state===s).length);
    const visible=selected.filter(r=>!outcome.value||r.state===outcome.value)
      .sort((x,y)=>(x.a.rank??Infinity)-(y.a.rank??Infinity)||(x.b.rank??Infinity)-(y.b.rank??Infinity)||x.ticker.localeCompare(y.ticker));
    note.textContent=selected.length+" listings · "+count.join(" · ")+(visible.length?
      " · showing "+(offset+1)+"–"+Math.min(offset+15,visible.length)+" of "+visible.length:" · No matching listings");
    prev.disabled=!offset;next.disabled=offset+15>=visible.length;
    if(visible.length) table.append(terminalTable(["Ticker","Venue","CIK","Cohort",
      displayStrategy(a.value)+" · rank",displayStrategy(b.value)+" · rank","Coverage","Left exclusion","Right exclusion"],
      visible.slice(offset,offset+15).map(r=>[r.ticker,r.exchange,r.cik||"—",r.cohort,
        field(r.a),field(r.b),r.state,r.a.reason||"—",r.b.reason||"—"])));
  }
  function update(){
    result=null;offset=0;source.textContent="";
    const preferred=cohort.value;
    cohort.replaceChildren(new Option("All cohorts",""));
    try {
      result=savedUniverse(report.rows,originalScreens,a.value,b.value);
      for(const group of [...new Set(result.data.map(r=>r.cohort))].sort()) cohort.add(new Option(group,group));
      if([...cohort.options].some(o=>o.value===preferred)) cohort.value=preferred;
      source.textContent="SEC snapshot "+report.as_of+" · Left run "+result.runs[0]+" · Right run "+result.runs[1];
    } catch(e) {note.textContent=e.message;}
    draw();
  }
  a.onchange=b.onchange=update;
  cohort.onchange=outcome.onchange=filter.oninput=()=>{offset=0;draw();};
  panel.ontoggle=()=>{if(panel.open)update();};
  controls.append(filter,prev,next);
  panel.append(tn("summary","Compare saved strategies"),controls,note,table,source,
    tn("p","Saved scores and original ranks for the same listing. Filters keep ranks fixed. Cohorts come from the saved runs. Listings may share an issuer. No country assignment, historical performance or investment return is implied.","val-note"));
  anchor.before(panel);
}

// Human-invoked checks over one published listing. No expression language,
// background execution, notes, model calls or user-supplied documents.
const issuerCheckNames=Object.freeze({
  equity:"Equity · reported shares",
  macro:"Macro · rate sensitivity",
  quant:"Quant · operating margin",
  risk:"Risk · working capital",
  supply:"Supply · input cost stress",
  forensic:"Accounting · cash less earnings",
  banking:"Banking · equity / assets",
  news:"News · latest retained 8-K",
  audit:"Audit · annual FCF reconciliation"
});

class IssuerCheckLookupError extends Error {}

function runIssuerChecks(snapshot, query, before, roles, shock) {
  if (!snapshot?.sec_issuers || !Array.isArray(snapshot.rows) ||
      typeof snapshot.snapshot_id!=="string" || !/^[a-f0-9]{64}$/.test(snapshot.snapshot_id) ||
      !publicFilingDay(snapshot.as_of) || !publicFilingDay(before) || before>snapshot.as_of)
    throw Error("Use an SEC publication and a filing cutoff no later than its snapshot date.");
  if (!Array.isArray(roles) || !roles.length || roles.length>Object.keys(issuerCheckNames).length ||
      new Set(roles).size!==roles.length || ![...roles].every(k=>typeof k==="string" && Object.hasOwn(issuerCheckNames,k)) ||
      ![1,5,10].includes(shock)) throw Error("Unsupported check or cost shock.");
  const term=typeof query==="string"?query.trim().toUpperCase():"";
  const cik=/^\d{1,10}$/.test(term)?term.padStart(10,"0"):null;
  const matches=snapshot.rows.filter(r=>term && (cik?r?.cik===cik:r?.ticker===term));
  if (matches.length!==1)
    throw new IssuerCheckLookupError(matches.length?"Multiple listings. Use a unique ticker or CIK.":"Enter an exact published ticker or CIK.");
  const [row]=matches;
  if (typeof row.cik!=="string" || !/^\d{10}$/.test(row.cik) || !Number(row.cik) ||
      typeof row.ticker!=="string" || !/^[A-Z0-9.-]{1,20}$/.test(row.ticker))
    throw new IssuerCheckLookupError("Invalid published issuer identity.");
  const tags={
    revenue:["Revenues","SalesRevenueNet","RevenueFromContractWithCustomerExcludingAssessedTax"],
    operating_income:["OperatingIncomeLoss"], operating_cash:["NetCashProvidedByUsedInOperatingActivities"],
    net_income:["NetIncomeLoss"], cost_of_revenue:["CostOfRevenue","CostOfGoodsAndServicesSold"],
    current_assets:["AssetsCurrent"],current_liabilities:["LiabilitiesCurrent"],
    debt_current:["LongTermDebtCurrent"],debt_noncurrent:["LongTermDebtNoncurrent"],
    equity:["StockholdersEquity"],assets:["Assets"],capex:["PaymentsToAcquirePropertyPlantAndEquipment"]
  };
  const signed=["operating_income","net_income","operating_cash","equity"];
  const rules={
    equity:[[], "Point-in-time common shares. No price, dilution or share-class allocation."],
    macro:[["debt_current","debt_noncurrent"],"Extra annual interest if all reported long-term debt reprices +100 bp. No rate feed, maturity schedule or hedge effects."],
    quant:[["operating_income","revenue"],"Operating income ÷ positive revenue × 100."],
    risk:[["current_assets","current_liabilities"],"Current assets less current liabilities. No cash forecast."],
    supply:[["cost_of_revenue","operating_income"],"Operating income after a "+shock+"% rise in total cost of revenue, other inputs fixed. Supplier, commodity and location exposures unavailable."],
    forensic:[["operating_cash","net_income"],"Operating cash less net income. A difference alone does not establish misstatement."],
    banking:[["equity","assets"],"Book equity ÷ positive assets × 100 for bank or broker listings. Regulatory capital unavailable."],
    news:[[], "SEC filing date only. No licensed headlines, event interpretation or complete event history."],
    audit:[["operating_cash","capex"],"Operating cash less nonnegative PP&E payments must equal published annual free cash flow."]
  };
  function check(id) {
    const [keys,method]=rules[id], inputs=[];
    const result=(state,value=null,unit="",reason="")=>({id,name:issuerCheckNames[id],state,value,unit,method,reason,inputs});
    const gap=reason=>result("Unavailable",null,"",reason);
    const withheld=reason=>result("Withheld",null,"",reason);
    try {
      if (id==="equity") {
        const cap=row.reported_shares;
        const url=publishedIndex(row.cik,cap?.accession,cap?.shares_filed,before);
        if (!url || ![url,url+"l"].includes(cap.filing_url) || !publicFilingDay(cap.shares_date) ||
            cap.shares_date>cap.shares_filed || !Number.isSafeInteger(cap.shares) || cap.shares<=0 ||
            (cap.cik!=null && cap.cik!==row.cik) || (cap.unit!==undefined && cap.unit!=="shares"))
          return gap("No eligible share count and canonical filing index.");
        inputs.push({tag:"EntityCommonStockSharesOutstanding",value:cap.shares,unit:"shares",period:cap.shares_date,
          filed:cap.shares_filed,accession:cap.accession,url:cap.filing_url});
        return result("Reported",cap.shares,"shares");
      }
      if (id==="news") {
        if (!Array.isArray(row.event_evidence) || row.event_evidence.length>10)
          return gap("No bounded SEC event extract.");
        const events=[];
        for (const e of row.event_evidence) {
          if (!["8-K","8-K/A"].includes(e?.form)) continue;
          const url=publishedIndex(row.cik,e.accession,e.filing_date,before);
          if (url && (e.cik==null || e.cik===row.cik))
            events.push({tag:e.form,accession:e.accession,filed:e.filing_date,url});
        }
        if (!events.length) return gap("No eligible 8-K or amendment in retained SEC records.");
        const latest=events.map(e=>e.filed).sort().at(-1);
        inputs.push(...events.filter(e=>e.filed===latest));
        return result("Filed",latest);
      }
      if (id==="banking" && row.category!=="bank_or_broker") return gap("Outside the published bank or broker cohort.");
      const period=row.period_end;
      if (!publicFilingDay(period) || period>=before) return gap("No eligible annual period.");
      const issues=[];
      for (const key of keys) {
        const value=row.metrics?.[key], proof=row.evidence?.[key];
        const url=publishedIndex(row.cik,proof?.accession,proof?.filed,before);
        if (!url || proof.filed<period || !tags[key].includes(proof.tag) ||
            (proof.cik!=null && proof.cik!==row.cik) || (proof.unit!==undefined && proof.unit!=="USD") ||
            (proof.currency!==undefined && proof.currency!=="USD") ||
            (proof.taxonomy!==undefined && proof.taxonomy!=="us-gaap") ||
            (proof.form!=null && !["10-K","10-K/A"].includes(proof.form)) ||
            (proof.end!=null && proof.end!==period) ||
            (proof.source_url!=null && ![url,url+"l"].includes(proof.source_url)) ||
            !Number.isFinite(value) || Math.abs(value)>Number.MAX_SAFE_INTEGER) {
          issues.push(key.replaceAll("_"," "));
          continue;
        }
        inputs.push({tag:proof.tag,value,unit:"USD",period,filed:proof.filed,accession:proof.accession,url});
      }
      if (issues.length) return gap("Missing or ineligible · "+issues.join(", "));
      if (inputs.some(r=>r.accession!==inputs[0].accession || r.filed!==inputs[0].filed))
        return withheld("Inputs come from different filings.");
      if (inputs.some((r,i)=>r.value<0 && !signed.includes(keys[i])))
        return withheld("Unexpected negative input. Check the signed amount.");
      const [a,b]=inputs.map(r=>r.value);
      if (id==="audit" && a-b!==row.metrics.free_cash_flow)
        return withheld("Published FCF missing or inconsistent.");
      const ratio=id==="quant" || id==="banking";
      if (ratio && b<=0) return withheld("Positive denominator required.");
      const value=ratio?a/b*100:id==="macro"?(a+b)/100:id==="supply"?b-a*shock/100:a-b;
      if (!Number.isFinite(value) || Math.abs(value)>Number.MAX_SAFE_INTEGER)
        return withheld("Amount exceeds the calculation range.");
      return result(id==="macro" || id==="supply"?"Scenario":id==="audit"?"Reconciled":"Calculated",value,ratio?"%":"USD");
    } catch {
      // Never expose error objects or partial evidence from a failed check.
      inputs.length=0;
      return result("Failed",null,"","Check failed independently. Inspect the snapshot.");
    }
  }
  return {version:"issuer-checks/1",snapshot:snapshot.snapshot_id,asOf:snapshot.as_of,before,
    ticker:row.ticker,cik:row.cik,costShockPercent:shock,checks:roles.map(check)};
}

// Apply exactly the same rules as the single-listing review. Never infer a
// primary listing, count aliases twice, or export the original query text.
function issuerCheckBatch(snapshot, text, before, roles, shock) {
  const terms=typeof text==="string"?text.split(",").map(x=>x.trim().toUpperCase()):[];
  if (!terms.length || terms.length>25 || !terms.every(t=>/^[A-Z0-9.-]{1,20}$/.test(t)))
    throw Error("Use up to 25 comma-separated tickers or CIKs. Check for blank entries.");
  const records=[], skipped=[], seen=new Set();
  for (const [index,term] of terms.entries()) {
    let run;
    try {
      run=runIssuerChecks(snapshot,term,before,roles,shock);
    } catch (e) {
      if (e instanceof IssuerCheckLookupError) {
        skipped.push({position:index+1,reason:e.message});
        continue;
      }
      throw e;
    }
    const key=run.cik+"/"+run.ticker;
    if (seen.has(key)) {
      skipped.push({position:index+1,reason:"Duplicate listing."});
      continue;
    }
    seen.add(key);
    records.push(run);
  }
  if (!records.length) throw Error("No unique published listing matched. Check each ticker or CIK.");
  return {version:"issuer-batch/1",snapshot:snapshot.snapshot_id,asOf:snapshot.as_of,before,records,skipped};
}

function mountIssuerChecks(anchor) {
  const panel=tn("details",undefined,"health-section"), form=tn("form",undefined,"monitor-controls");
  panel.id="issuer-checks";
  const query=tn("input"), before=tn("input"), role=tn("select"), shock=tn("select");
  query.type="search";
  query.placeholder="Ticker or CIK, up to 25";
  query.maxLength=550;
  query.autocomplete="off";
  before.type="date";
  before.max=before.value=report.as_of;
  role.add(new Option("All checks","all"));
  for (const [id,title] of Object.entries(issuerCheckNames)) role.add(new Option(title,id));
  for (const n of [1,5,10]) shock.add(new Option("+"+n+"%",String(n)));
  for (const [title,field] of [["Published issuer",query],["Filings before",before],["Specialist",role],["Cost shock",shock]]) {
    const label=tn("label",title);
    field.setAttribute("aria-label",title);
    label.append(field);
    form.append(label);
  }
  const submit=tn("button","Run issuer checks","btn secondary"), status=tn("p","","val-note"), output=tn("div");
  submit.type="submit";
  form.append(submit);
  status.setAttribute("role","status");
  const format=v=>typeof v!=="number"?v??"—":v!==0 && Math.abs(v)<0.0001?
    v.toExponential(3):v.toLocaleString("en-US",{maximumFractionDigits:4});
  form.oninput=()=>{
    output.replaceChildren();
    status.textContent="Run checks for the selected inputs.";
    shock.disabled=!["all","supply"].includes(role.value);
  };
  form.onsubmit=event=>{
    event.preventDefault();
    output.replaceChildren();
    const roles=role.value==="all"?Object.keys(issuerCheckNames):[role.value];
    const batch=query.value.includes(",");
    let run;
    try {
      const review=batch?issuerCheckBatch:runIssuerChecks;
      run=review(report,query.value,before.value,roles,Number(shock.value));
    } catch (e) { status.textContent=e.message;return; }
    const saved={...run,runAtUTC:new Date().toISOString()};
    const listings=batch?run.records:[run];
    const entries=listings.flatMap(r=>r.checks.map(check=>({listing:r,check})));
    const gaps=entries.filter(e=>e.check.value===null).length;
    const label=batch?listings.length+" distinct listing"+(listings.length===1?"":"s")+" · "+run.skipped.length+" skipped":run.ticker+" · CIK "+run.cik;
    status.textContent=label+" · "+entries.length+" checks · "+gaps+
      " without results · filings before "+run.before+" · run "+saved.runAtUTC;
    const info=tn("div");
    function inspect(c,listing,focus=false) {
      info.replaceChildren(tn("h3",(batch?listing.ticker+" · CIK "+listing.cik+" · ":"")+c.name),tn("p",c.method,"val-note"));
      if (c.reason) info.append(tn("p",c.reason,"val-note"));
      if (batch && focus) {
        info.tabIndex=-1;
        info.focus({preventScroll:true});
        info.scrollIntoView({block:"center"});
      }
      if (!c.inputs.length) return;
      info.append(terminalTable(["SEC tag / form","Period","Input","Unit","Filed","SEC index"],
        c.inputs.map(r=>{
          const link=tn("a",r.accession+" ↗");
          link.href=r.url;
          link.target="_blank";
          link.rel="noopener noreferrer";
          return [r.tag,r.period,format(r.value),r.unit,r.filed,link];
        })));
    }
    const grid=tn("div");
    function show(exceptionsOnly) {
      const visible=entries.filter(e=>!exceptionsOnly || e.check.value===null);
      info.replaceChildren();
      if (!visible.length) {
        grid.replaceChildren(tn("p","All matched listings returned results for the selected checks."));
        return;
      }
      grid.replaceChildren(terminalTable(["Review rule and sources","State","Result","Unit","Evidence","Exception"],
        visible.map(({listing,check:c})=>[tb((batch?listing.ticker+" · ":"")+c.name,()=>inspect(c,listing,true)),
          c.state,format(c.value),c.unit,c.inputs.length,c.reason])));
      inspect(visible[0].check,visible[0].listing);
    }
    if (batch) {
      for (const item of run.skipped)
        output.append(tn("p","Entry "+item.position+" · "+item.reason,"val-note"));
      const filter=tb("Without results ("+gaps+")",()=>{
        const enabled=filter.getAttribute("aria-pressed")!=="true";
        filter.setAttribute("aria-pressed",String(enabled));
        show(enabled);
      });
      filter.setAttribute("aria-pressed","false");
      output.append(filter);
    }
    output.append(...(batch?[info,grid]:[grid,info]),tn("p",run.version+" · SEC snapshot "+run.asOf+" · "+run.snapshot,"val-note"),
      tb(batch?"Export all checks and skipped entries":"Export checks and SEC inputs",
        ()=>saveDownload(JSON.stringify(saved,null,2),"issuer-checks-"+(batch?"batch":run.cik)+".json","application/json")));
    show(false);
  };
  panel.append(tn("summary","Issuer research checks · SEC evidence and scenarios"),
    tn("p","Separate up to 25 tickers or CIKs with commas. Open a rule for retained SEC inputs. "+
      "Annual calculations require a single filing. Earlier cutoffs cannot recover prior versions. "+
      "No live news, supplier locations or commodity exposure. Scenarios are hypothetical.","val-note"),
    form,status,output);
  anchor.before(panel);
}
