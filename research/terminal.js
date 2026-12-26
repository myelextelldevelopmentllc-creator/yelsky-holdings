// Independent terminal tools using the published dataset and explicit local inputs.
// One EDGAR accession has one filing date, even across comparative periods,
// different tags, joint filers, listings or a later download. Inspect all
// receipts before filtering by period, field or cutoff. A new amendment has
// its own accession. A missing optional date is not a competing claim.
function filingDateConflicts(records, baseline, index = new Map()) {
  const conflicts=new Set();
  const aliases=["filed","filing_date","filingDate","filed_date","filedDate","shares_filed","sharesFiled"];
  function receipt(r) {
    const a=r?.accession;
    if (typeof a!=="string" || !/^\d{10}-\d\d-\d{6}$/.test(a)) return;
    for (const field of aliases) {
      const d=r[field];
      if (d==null) continue;
      const prior=index.get(a) ?? baseline?.get(a);
      if (typeof d!=="string" || (prior!==undefined && prior!==d)) {
        conflicts.add(a);
        index.set(a,false);
      } else if (prior===undefined) index.set(a,d);
    }
  }
  function group(o) {
    if (!o || typeof o!=="object") return;
    for (const item of Object.values(o)) {
      if (Array.isArray(item)) item.forEach(receipt);
      else receipt(item);
    }
  }
  function annual(r) {
    group(r?.evidence);
    group(r?.other_observations);
    group(r?.comparative_facts);
    group(r?.conflicting_observations);
    group(r?.revenue_review?.observations);
  }
  for (const r of records) {
    annual(r);
    if (Array.isArray(r?.history)) r.history.forEach(annual);
    receipt(r?.reported_shares);
    receipt(r?.market_cap_provenance);
    receipt(r?.quarterly_filing);
    group(r?.quarterly_filing?.facts);
    group(r?.quarterly_filing?.comparative_facts);
    group(r?.quarterly_filing?.other_observations);
    group(r?.quarterly_filing?.excluded_facts);
    group(r?.trailing?.evidence);
    group(r?.event_evidence);
    group(r?.cash_basis?.periods);
  }
  return conflicts;
}

// Register the whole chunk set once. A later request is compared with this
// publication but cannot rewrite it, or poison a subsequent clean request.
const publishedFilingDays=new Map();

function withoutConflictingYear(year,bad) {
  if (!year || !bad.size) return year;
  const conflicts=Object.entries(year.evidence||{}).filter(([,r])=>bad.has(r?.accession));
  const review=year.revenue_review?.observations;
  const hideReview=Array.isArray(review) && review.some(r=>bad.has(r?.accession));
  if (!conflicts.length && !hideReview) return year;
  const copy={...year};
  if (hideReview) delete copy.revenue_review;
  if (!conflicts.length) return copy;
  copy.evidence={...year.evidence};
  const key=year.metrics?"metrics":"values", fields={...year[key]};
  for (const [name] of conflicts) {
    delete copy.evidence[name];
    if (Object.hasOwn(fields,name)) fields[name]=null;
    if (name==="capex" || name==="operating_cash") fields.free_cash_flow=null;
  }
  copy[key]=fields;
  return copy;
}

function consistentFilingHistory(row,history) {
  const bad=filingDateConflicts([row,...history],publishedFilingDays);
  return bad.size ? history.map(h=>withoutConflictingYear(h,bad)) : history;
}

// Late peer histories can disclose an accession absent from both summaries.
// Reconcile the *whole* packets on each render. Never carry a peer's rejected
// input into another selection, an independent chart or a later retry.
function comparedFilings(entries) {
  const claims=entries.flatMap(({issuer,packet})=>[issuer,...packet.history]);
  const bad=filingDateConflicts(claims,publishedFilingDays);
  if (!bad.size) return {entries,held:false};
  return {held:true,entries:entries.map(({issuer,packet})=>{
    const view={...issuer};
    guardFilingDates(view,bad);
    const history=packet.history.map(h=>withoutConflictingYear(h,bad));
    return {issuer:view,packet:{...packet,history}};
  })};
}

function guardFilingDates(row,bad) {
  if (!bad.size) return;
  const invalid=r=>bad.has(r?.accession);
  const rejected=list=>Array.isArray(list) && list.some(invalid);
  let held=false;
  const clean=withoutConflictingYear(row,bad);
  if (clean!==row) {
    held=true;
    row.metrics=clean.metrics;
    row.evidence=clean.evidence;
    // Preserve immutable historical rankings. Withhold signals, derived
    // metrics and defaults for all new scenarios using these annual totals.
    row.accounting_checks=[];
    const keys=new Set(Object.keys(row.selection?.values||{}));
    for (const screen of Object.values(row.screens||{})) {
      for (const key of Object.keys(screen?.components||{})) keys.add(key);
      for (const key of Object.keys(screen?.signals||{})) keys.add(key);
    }
    withholdScreenInputs(row,keys);
    if (row.model?.defaults) row.model={...row.model,defaults:Object.fromEntries(
      Object.keys(row.model.defaults).map(k=>[k,null]))};
  }
  if (Array.isArray(row.history)) row.history=row.history.map(h=>withoutConflictingYear(h,bad));
  const q=row.quarterly_filing;
  if (invalid(q) || rejected(q?.facts) || rejected(q?.comparative_facts) || rejected(q?.other_observations)) {
    row.quarterly_filing={status:"unavailable",reason:"conflicting_filing_dates"};
    held=true;
  }
  if (invalid(row.reported_shares) || invalid(row.market_cap_provenance)) {
    if (invalid(row.reported_shares)) row.reported_shares=null;
    row.market_cap_provenance=row.market_cap_usd=row.market_cap_date=null;
    held=true;
  }
  if (Object.values(row.trailing?.evidence||{}).some(rejected)) {
    row.trailing={status:"unavailable",reason:"conflicting_filing_dates"};
    held=true;
  }
  if (rejected(row.cash_basis?.periods)) {
    withholdScreenInputs(row,["fcf_consistency","fcf_growth_1y"]);
    held=true;
  }
  if (rejected(row.event_evidence)) {
    row.event_evidence=row.event_evidence.filter(r=>!invalid(r));
    held=true;
  }
  if (held) row.filing_date_conflict=true;
}

// The SEC snapshot uses "PaymentsToAcquirePropertyPlantAndEquipment" as
// a positive outlay. A negative fact cannot support CFO minus that outlay.
// Keep the signed payment and receipts intact. Never infer a corrected sign.
function negativeAnnualPayment(values) {
  return Number.isFinite(values?.capex) && values.capex < 0;
}
// A failed receipt invalidates its own line, not the other lines in the
// filing. Apply the same validation to GP, the issuer row and both exports.
// Keep the source record immutable for review and for earlier cutoffs.
function terminalAnnualValues(period,cik) {
  const v=period?.values;
  if (!report.sec_issuers) return v;
  if (!v || typeof v!=="object" || Array.isArray(v)) return {};
  let result=v;
  function withhold(key) {
    if (v[key]==null) return;
    if (result===v) result={...v};
    result[key]=null;
  }
  // Legacy public histories lack a financial directory marker. Losing
  // the whole evidence object must behave like losing its individual
  // receipts, including a denial recorded separately on the same year.
  if (typeof annualReceipts==="function") {
    let year;
    try {
      [year]=annualReceipts({cik,history:[period]},report.as_of);
    } catch {
      // Bad issuer or cutoff. Do not turn a rejected year into a raw plot.
    }
    const tags=statementTags();
    for(const key of Object.keys(v)) {
      if (v[key]==null || !Object.hasOwn(tags,key)) continue;
      const line=year?.lines.find(item=>item.key===key);
      if (!line?.url || !tags[key].includes(line.tag) || line.value!==v[key]) withhold(key);
    }
    const fcf=year?.calculations.find(c=>c.name==="Free cash flow")?.value;
    if (fcf!==v.free_cash_flow) withhold("free_cash_flow");
  } else if (report.financial_history_root!==undefined || report.release_policy==="sec_issuers_v1") {
    // A published SEC report requires the receipt reader.
    for(const key of Object.keys(v)) withhold(key);
  }
  const cash=period.evidence?.operating_cash, payment=period.evidence?.capex;
  if (negativeAnnualPayment(result) || !Number.isFinite(result.operating_cash) ||
      !Number.isFinite(result.capex) || !Number.isFinite(v.free_cash_flow) ||
      result.operating_cash-result.capex!==v.free_cash_flow ||
      (cash && payment && (cash.filed!==payment.filed || cash.accession!==payment.accession)))
    withhold("free_cash_flow");
  return result;
}
function terminalAnnualHistory(history,cik) {
  if (!report.sec_issuers) return history;
  const reviewed=consistentFilingHistory({cik},history);
  const checked=typeof annualReceipts==="function";
  const dates=new Set(),duplicate=new Set();
  if (checked) for (const p of reviewed) {
    if (dates.has(p?.period_end)) duplicate.add(p?.period_end);
    dates.add(p?.period_end);
  }
  return reviewed.filter(p=>!checked || terminalFilingDay(p?.period_end) &&
    p.period_end<report.as_of && !duplicate.has(p.period_end)).map(period=>{
    const values=terminalAnnualValues(period,cik ?? period?.cik);
    return values===period?.values?period:{...period,values};
  });
}
function withholdScreenInputs(row,factors) {
  if (row.selection?.values) {
    const values={...row.selection.values};
    for (const key of factors) if (Object.hasOwn(values,key)) values[key]=null;
    row.selection={...row.selection,values};
  }
  // Keep saved scores and ranks. Do not offer unsupported inputs to a
  // fresh custom-weight scenario or repeat the number in company detail.
  if (row.screens) {
    row.screens = {...row.screens};
    for (const [name, screen] of Object.entries(row.screens)) {
      if (!screen) continue;
      const view = {...screen};
      if (screen.signals) view.signals = {...screen.signals};
      if (screen.components) view.components = {...screen.components};
      for (const key of factors) {
        if (Object.hasOwn(view.signals || {}, key)) view.signals[key] = null;
        if (view.components) delete view.components[key];
      }
      row.screens[name] = view;
    }
  }
}

// Chemed discloses VITAS and Roto-Rooter separately. The archive selects
// the former for some periods. The independent consolidated amount comes
// from the same 10-K's R2, never from adding the segments. See ISSUER_REVENUE_SCOPE.md.
function issuerRevenueCatalogue(cik) {
  if (!(typeof cik==="string" || Number.isSafeInteger(cik)) || !/^\d{1,10}$/.test(cik) ||
      String(cik).padStart(10,"0")!=="0000019584") return null;
  return {
    cik:"0000019584",
    // Accession, filing day, EDGAR acceptance in New York and latest fiscal year.
    editions:{
      "0001562762-23-000057":["2023-02-27","10:14:48",2022],
      "0001562762-24-000045":["2024-02-29","09:41:07",2023],
      "0001562762-25-000038":["2025-02-28","09:01:12",2024],
      "0001562762-26-000020":["2026-02-27","09:36:24",2025]
    },
    // USD thousands. VITAS, Roto-Rooter, consolidated sales, operating income.
    columns:{
      2020:[1334667,744916,2079583,389680],
      2021:[1261246,878015,2139261,343038],
      2022:[1201564,933399,2134963,343496],
      2023:[1315065,949352,2264417,340569],
      2024:[1530978,900309,2431287,366493],
      2025:[1630101,899877,2529978,338246]
    }
  };
}

// null denotes a year outside the review. A rejected receipt is distinct
// from a legitimate segment observation retained for inspection only.
function issuerRevenueReceipt(spec,year,before) {
  const end=year?.period_end, source=year?.evidence?.revenue;
  const period=typeof end==="string"?Number(end.slice(0,4)):NaN;
  const accession=source?.accession;
  const edition=typeof accession==="string" && Object.hasOwn(spec.editions,accession)?spec.editions[accession]:null;
  if (!edition && !Object.hasOwn(spec.columns,period)) return null;
  const rejected={eligible:false};
  const amount=year?.values?.revenue, start=year?.period_starts?.revenue;
  const sameIssuer=id=>id===undefined || (typeof id==="string" || Number.isSafeInteger(id)) &&
    /^\d{1,10}$/.test(id) && String(id).padStart(10,"0")===spec.cik;
  if (!source || !sameIssuer(year.cik) || !sameIssuer(source.cik) ||
      !terminalFilingDay(before) || !terminalFilingDay(end) || end!==period+"-12-31" ||
      !terminalFilingDay(source.filed) || source.filed<end || source.filed>=before ||
      !Number.isSafeInteger(amount) || Object.hasOwn(year.annual_exclusions||{},"revenue") ||
      typeof accession!=="string" || !/^\d{10}-\d\d-\d{6}$/.test(accession) ||
      !Number(accession.slice(0,10)) || !Number(accession.slice(-6)) ||
      start!==undefined && start!==period+"-01-01" ||
      source.start!==undefined && source.start!==period+"-01-01" ||
      source.end!==undefined && source.end!==end ||
      source.currency!==undefined && source.currency!=="USD" ||
      source.unit!==undefined && source.unit!=="USD" ||
      source.taxonomy!==undefined && source.taxonomy!=="us-gaap" ||
      source.form!==undefined && !["10-K","10-K/A"].includes(source.form)) return rejected;
  if (edition && (edition[0]!==source.filed || period>edition[2] || period<edition[2]-2 ||
      source.form!==undefined && source.form!=="10-K")) return rejected;
  const bound=Object.hasOwn(source,"value") ||
    ["cik","end","currency","unit","taxonomy","form"].every(field=>Object.hasOwn(source,field));
  if (bound && (source.value!==amount || source.cik===undefined || source.end!==end ||
      source.start!==period+"-01-01" || source.form===undefined || source.taxonomy!=="us-gaap" ||
      source.currency!=="USD" || source.unit!=="USD")) return rejected;
  if (year.revenue_review?.status==="withheld" ||
      Array.isArray(year.revenue_review?.observations) && year.revenue_review.observations.some(o=>
        o?.accession===accession && o.tag===source.tag && o.end===end &&
        (o.value!==amount || o.filed!==source.filed || o.start!==period+"-01-01"))) return rejected;
  const [vitas,roto,total]=spec.columns[period].map(amount=>amount*1000);
  const eligible=source.tag==="Revenues" && amount===total;
  const base="https://www.sec.gov/Archives/edgar/data/19584/"+accession.replaceAll("-","")+"/";
  const index=base+accession+"-index.html";
  if (source.source_url!==undefined && ![index,index.slice(0,-1)].includes(source.source_url)) return rejected;
  if (!edition) {
    // An independently bound later statement can repeat a known total.
    // It cannot be labeled as one of the four manually reviewed filings.
    const confirmed=Object.values(spec.editions).some(([filed,,latest])=>
      filed<=source.filed && period<=latest && period>=latest-2);
    return {eligible:bound && confirmed && eligible};
  }
  const segment=source.tag==="RevenueFromContractWithCustomerExcludingAssessedTax" && amount===vitas;
  if ((!eligible && !segment) || vitas+roto!==total) return rejected;
  const [filed,time,latest]=edition;
  return {eligible,observation:{cik:spec.cik,end,start:start??source.start??null,amount,tag:source.tag,
    scope:eligible?"Consolidated":"VITAS only",vitas,roto,total,accession,filed,
    accepted:filed+"T"+time+"-05:00",index,statement:base+"R2.htm",segments:base+"che-"+latest+"1231x10k.htm"}};
}

function issuerRevenueEligible(cik,year,before) {
  const spec=issuerRevenueCatalogue(cik);
  return !spec || issuerRevenueReceipt(spec,year,before)?.eligible!==false;
}

function issuerRevenueHistory(cik,history,before) {
  const spec=issuerRevenueCatalogue(cik);
  if (!spec) return history;
  return history.map(year=>{
    if (year.values?.revenue==null) return year;
    const result=issuerRevenueReceipt(spec,year,before);
    if (!result || result.eligible) return year;
    return {...year,values:{...year.values,revenue:null},annual_exclusions:{
      ...year.annual_exclusions,revenue:result.observation?"segment_only":"unverified_issuer_revenue"}};
  });
}

// Only replace the view of a disputed saved result. Keep the reported amounts,
// original component objects, run IDs and source scores of other strategies.
// The workbench snapshots a second map before the receipt checks run.
function withholdComparedFactors(row,affected,reason) {
  const stale=[],saved=globalThis.originalScreens?.get(row);
  if (!affected.size) return stale;
  for (const [name,screen] of Object.entries(row.screens||{})) {
    if (screen && [...affected].some(k=>[screen,saved?.[name]].some(s=>
      s?.components?.[k]!=null || s?.signals?.[k]!=null))) stale.push(name);
  }
  withholdScreenInputs(row,[...affected]);
  for (const name of stale) Object.assign(row.screens[name],{score:null,rank:null,reason});
  if (saved && stale.length) {
    const visible={...saved};
    for (const name of stale) visible[name]={...row.screens[name]};
    globalThis.originalScreens.set(row,visible);
  }
  return stale;
}

// The summary arrives before the history. Reconcile its supplied signals
// against the dated filing columns, never manufacture a missing signal or
// replace a saved score with a newly calculated percentile.
function guardIssuerRevenue(row,before) {
  const spec=issuerRevenueCatalogue(row.cik);
  if (!spec || !row.metrics) return;
  const check=issuerRevenueReceipt(spec,{...row,values:row.metrics},before);
  if (!check) return;
  const end=typeof row.period_end==="string"?Number(row.period_end.slice(0,4)):NaN;
  const series=[];
  if (check.eligible) for (let year=end;year>=end-5;year--) {
    if (!Object.values(spec.editions).some(([filed,,last])=>filed<before && year<=last && year>=last-2)) break;
    const [,,revenue,income]=spec.columns[year];
    series.push({revenue,margin:income/revenue});
  }
  const rates=series.slice(1).map((prior,i)=>series[i].revenue/prior.revenue-1);
  const cagr=n=>{
    if (!series[n]) return null;
    const years=(Date.parse(end+"-12-31")-Date.parse((end-n)+"-12-31"))/86400000/365.25;
    return (series[0].revenue/series[n].revenue)**(1/years)-1;
  };
  const margins=series.slice(0,5).map(r=>r.margin);
  const mean=margins.length?margins.reduce((s,m)=>s+m,0)/margins.length:null;
  const expected={
    revenue_growth:rates[0],revenue_growth_1y:rates[0],
    revenue_cagr_3y:cagr(3),revenue_cagr_5y:cagr(5),
    revenue_growth_consistency:rates.length>=3?rates.filter(n=>n>0).length/rates.length:null,
    operating_margin_change:margins.length>=2?margins[0]-margins[1]:null,
    operating_margin_stability:margins.length>=3?
      -Math.sqrt(margins.reduce((s,m)=>s+(m-mean)**2,0)/margins.length):null
  };
  const same=(value,number)=>Number.isFinite(value) && Number.isFinite(number) && Math.abs(value-number)<1e-12;
  const affected=new Set();
  const saved=globalThis.originalScreens?.get(row);
  const screens=[...Object.values(row.screens||{}),...Object.values(saved||{})];
  if (!check.eligible) {
    for (const key of ["gross_margin","operating_margin","net_margin","fcf_margin","ebitda_margin",
      "capex_intensity","ev_sales","asset_turnover"]) affected.add(key);
  }
  for (const [key,number] of Object.entries(expected)) {
    const selected=row.selection?.values?.[key];
    if (selected!=null && !same(selected,number)) affected.add(key);
    for (const screen of screens) {
      const component=screen?.components?.[key],signal=screen?.signals?.[key];
      if ((component!=null && !same(component.value,number)) || (signal!=null && !same(signal,number)))
        affected.add(key);
    }
  }
  const stale=withholdComparedFactors(row,affected,"unsupported_issuer_revenue");
  const inputs=row.model?.defaults;
  if (inputs) {
    const defaults={...inputs};
    if (inputs.revenue_growth!=null && !same(inputs.revenue_growth,Math.max(-.2,Math.min(.2,rates[0]))))
      defaults.revenue_growth=null;
    if (!check.eligible) for (const k of ["operating_margin","ebitda_margin","capex_ratio","da_ratio"])
      if (Object.hasOwn(inputs,k)) defaults[k]=null;
    row.model={...row.model,defaults};
  }
  return stale;
}

// A legacy summary carries six-year signals but omits the annual filing
// columns. Never use an original and a recast column in the same window.
// Read the dated 10-K figures only to validate supplied signals. Do not fill
// missing scores, infer a new vintage or change the frozen run in storage.
function guardScreenPresentation(row,before) {
  const spec=annualPresentationColumns(row.cik);
  if (!spec || !row.metrics || !terminalFilingDay(before)) return;
  const revised=spec.editions[spec.revision][0];
  if (before<=revised || !terminalFilingDay(row.period_end)) return;
  const year=Number(row.period_end.slice(0,4));
  const first=spec.first[1],sales=spec.amounts.revenue[1],income=spec.amounts.operating_income[1];
  const at=year-first;
  if (at<0 || at>=sales.length) return;
  function basis(key) {
    const receipt=row.evidence?.[key];
    const edition=presentationEdition(spec,receipt?.accession);
    if (!edition || receipt.filed>=before || receipt.value!==undefined && receipt.value!==row.metrics[key] ||
        receipt.start!==undefined && row.period_starts?.[key]!==undefined &&
          row.period_starts[key]!==receipt.start ||
        !matchesPresentationColumn(spec,row.period_end,key,
      receipt,row.metrics[key],row.period_starts?.[key]??receipt.start)) return null;
    return edition[2];
  }
  const revenue=basis("revenue"),operating=basis("operating_income");
  // Matched pre-spin observations remain on their original basis.
  if (revenue===0 && operating===0) return;
  const affected=new Set(["revenue_cagr_5y","revenue_growth_consistency","operating_margin_stability"]);
  const views=[...Object.values(row.screens||{}),...Object.values(globalThis.originalScreens?.get(row)||{})];
  function check(key,expected) {
    const inputs=[row.selection?.values?.[key], ...views.flatMap(s=>[s?.components?.[key]?.value,s?.signals?.[key]])];
    if (!Number.isFinite(expected) || inputs.some(v=>v!=null &&
        (!Number.isFinite(v) || Math.abs(v-expected)>1e-12))) affected.add(key);
  }
  if (revenue!==0) {
    const annual=revenue===1 && at>0 ? sales[at]/sales[at-1]-1 : null;
    check("revenue_growth_1y",annual);
    check("revenue_growth",annual);
    const elapsed=(Date.UTC(year,11,31)-Date.UTC(year-3,11,31))/86400000/365.25;
    check("revenue_cagr_3y",revenue===1 && at>=3 ? (sales[at]/sales[at-3])**(1/elapsed)-1 : null);
    const inputs=row.model?.defaults;
    if (inputs?.revenue_growth!=null && (!Number.isFinite(annual) || !Number.isFinite(inputs.revenue_growth) ||
        Math.abs(inputs.revenue_growth-Math.max(-.2,Math.min(.2,annual)))>1e-12))
      row.model={...row.model,defaults:{...inputs,revenue_growth:null}};
  }
  const matched=revenue===1 && operating===1 &&
    row.evidence.revenue.accession===row.evidence.operating_income.accession;
  check("operating_margin_change",matched && at>0 ?
    income[at]/sales[at]-income[at-1]/sales[at-1] : null);
  const expected=matched?income[at]/sales[at]:null;
  check("operating_margin",expected);
  const defaults=row.model?.defaults;
  if (defaults?.operating_margin!=null && (!matched || !Number.isFinite(defaults.operating_margin) ||
      Math.abs(defaults.operating_margin-expected)>1e-12))
    row.model={...row.model,defaults:{...defaults,operating_margin:null}};
  const stale=withholdComparedFactors(row,affected,"changed_statement_scope");
  if(row.selection) row.selection={...row.selection,notes:{...row.selection.notes,
    statement_scope:"3M · Comparisons require the same reporting scope. Long windows crossing the Solventum separation are withheld. See the 10-K filed "+revised+" · Note 2."}};
  return stale;
}

// Headline coverage was drawn when the chunks arrived. Recount only
// changed strategies, with the same denominator as the initial display.
function updateIssuerRevenueCounts(changed) {
  if (!changed.size || typeof document==="undefined") return;
  for (const key of changed) {
    const count=report.rows.filter(r=>Number.isFinite(r.screens?.[key]?.score)).length;
    if (["quality","growth","value"].includes(key)) {
      const rate=percent(count/report.rows.length);
      $(key).textContent=fmt(count);
      $(key+"-pct").textContent=rate+" of candidates";
      $(key+"-track").style.setProperty("--progress",rate);
    }
    for (const button of document.querySelectorAll("#strategy-grid [data-strategy]")) {
      if (button.dataset.strategy===key && !button.disabled)
        button.querySelector(".count").textContent=fmt(count);
    }
  }
}

function reviewedIssuerRevenue(cik,history,before) {
  const spec=issuerRevenueCatalogue(cik);
  if (!spec || !Array.isArray(history) || !terminalFilingDay(report.as_of) ||
      !terminalFilingDay(before) || before>report.as_of) return [];
  const bad=filingDateConflicts(history,publishedFilingDays), rows=new Map();
  for (const year of history) {
    const end=year?.period_end;
    if (rows.has(end)) {
      rows.set(end,null);
      continue;
    }
    const receipt=issuerRevenueReceipt(spec,year,before)?.observation;
    rows.set(end,receipt && !bad.has(receipt.accession)?receipt:null);
  }
  return [...rows.values()].filter(Boolean).sort((a,b)=>b.end.localeCompare(a.end));
}

function issuerRevenueCSV(rows,before) {
  const fields=rows.map(o=>({cik:o.cik??null,period_end:o.end,values:{revenue:o.amount},
    evidence:{revenue:{tag:o.tag,accession:o.accession,filed:o.filed,start:o.start??undefined}}}));
  const checked=reviewedIssuerRevenue(rows[0]?.cik,fields,before);
  return [["Issuer CIK","Fiscal end","Retained start","Retained tag","Retained USD","Scope",
    "VITAS USD","Roto-Rooter USD","Consolidated USD","Consolidated tag","Form","Filed","Accepted",
    "Accession","Index","Consolidated statement","Segment source","Filed before","Snapshot cutoff","Snapshot ID"],
    ...checked.map(o=>[o.cik,o.end,o.start??"",o.tag,o.amount,o.scope,o.vitas,o.roto,o.total,
      "Revenues","10-K",o.filed,o.accepted,o.accession,o.index,o.statement,o.segments,before,
      report.as_of,report.snapshot_id])];
}
// A new percentile scenario may use a saved component only if its raw value
// still agrees with the same issuer's consecutive annual cash observations.
// A missing older period truncates proof. It never shortens the denominator.
function scanCashFactors(row,cutoff) {
  const blank={fcf_consistency:null,fcf_growth_1y:null};
  const basis=row.cash_basis;
  const day=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0,10)===s;
  const amount=n=>Number.isFinite(n) && Math.abs(n)<=Number.MAX_SAFE_INTEGER;
  if (!basis || !day(cutoff) || basis.cik!==row.cik || typeof row.cik!=="string" ||
      !/^\d{10}$/.test(row.cik) || !Number(row.cik) ||
      !Number.isInteger(basis.count) || basis.count<2 || basis.count>5 ||
      !Array.isArray(basis.periods) || basis.periods.length>basis.count) return blank;
  const flows=[];
  let newer=null;
  for (const r of basis.periods) {
    if (!day(r?.start) || !day(r.end) || !day(r.filed) || r.end>r.filed || r.filed>=cutoff ||
        Object.keys(r).some(k=>!["start","end","filed","accession","cash","payment"].includes(k)) ||
        typeof r.accession!=="string" || !/^\d{10}-\d\d-\d{6}$/.test(r.accession) ||
        !Number(r.accession.slice(0,10)) || !Number(r.accession.slice(-6)) ||
        !amount(r.cash) || !amount(r.payment) || r.payment<0 || !amount(r.cash-r.payment)) break;
    const days=(Date.parse(r.end)-Date.parse(r.start))/86400000+1;
    if (days<350 || days>380 || (newer && Date.parse(newer.start)-Date.parse(r.end)!==86400000)) break;
    if (!newer) {
      if (r.end!==row.period_end || r.cash!==row.metrics?.operating_cash || r.payment!==row.metrics?.capex ||
          r.cash-r.payment!==row.metrics?.free_cash_flow) break;
      for (const [key,tag] of [["operating_cash","NetCashProvidedByUsedInOperatingActivities"],
                              ["capex","PaymentsToAcquirePropertyPlantAndEquipment"]]) {
        const receipt=row.evidence?.[key];
        if (receipt?.tag!==tag || receipt.filed!==r.filed || receipt.accession!==r.accession ||
            row.period_starts?.[key]!==r.start || (receipt.start!=null && receipt.start!==r.start)) return blank;
      }
    }
    if (flows.length===1 && row.prior_end!==r.end) break;
    flows.push(r.cash-r.payment);
    newer=r;
  }
  const growth=flows[1]>0?flows[0]/flows[1]-1:null;
  return {
    fcf_consistency:flows.length===basis.count && flows.length>=3?flows.filter(x=>x>0).length/flows.length:null,
    fcf_growth_1y:Number.isFinite(growth)?growth:null
  };
}

function guardScanCash(row) {
  const screens=Object.values(row.screens||{});
  const factors=["fcf_consistency","fcf_growth_1y"];
  const hasWeights=screens.some(s=>factors.some(k=>s?.components?.[k]?.percentile!=null));
  if (report.financial_history_root===undefined && !row.cash_basis && !row.evidence?.operating_cash && !hasWeights) return;
  const proof=scanCashFactors(row,report.as_of);
  const omit=factors.filter(k=>{
    const expected=proof[k], shown=row.selection?.values?.[k];
    if (expected===null) return true;
    if (shown!=null && shown!==expected) return true;
    return screens.some(s=>(s?.components?.[k]!=null && s.components[k].value!==expected) ||
      (s?.signals?.[k]!=null && s.signals[k]!==expected));
  });
  if (omit.length) withholdScreenInputs(row,omit);
}

function guardAnnualCash(row) {
  if (typeof matchedCashReceipts==="function" &&
      (row.trailing?.status==="available" && !matchedCashReceipts(row,report.as_of) ||
       row.trailing?.reason==="changed_payment_scope")) {
    const t=row.trailing;
    const scope=typeof trailingStatementScope==="function" &&
      trailingStatementScope(row,t.annual_end,t.period_end,report.as_of);
    let operating=null;
    if (scope?.paymentOnly) {
      try {
        const bridge=periodBridge(row,report.as_of);
        if (bridge.year===t.annual_end && bridge.end===t.period_end) operating=bridge.operatingCash;
      } catch { /* Incomplete receipts. */ }
    }
    row.trailing={...t,status:"unavailable",reason:scope?.reason||"incompatible_trailing_cash",
      operating_cash:operating,capex:null,free_cash_flow:null,
      ...(scope?.paymentOnly?{current_ytd_fcf:null,prior_ytd_fcf:null}:{})};
  }
  if (Array.isArray(row.history)) row.history = terminalAnnualHistory(row.history,row.cik);
  const original=row.metrics;
  if (!original) return;
  row.metrics=terminalAnnualValues({period_end:row.period_end, values:original,
    evidence:row.evidence, period_starts:row.period_starts,annual_exclusions:row.annual_exclusions},row.cik);
  // Old cash-only packets do not declare a margin. Leave their independent
  // saved screen intact when neither a margin nor its inputs is supplied.
  if (report.sec_issuers && (row.evidence || report.financial_history_root!==undefined || typeof annualReceipts==="function") &&
      (row.selection?.values?.operating_margin!=null || "revenue" in original ||
        "operating_income" in original || report.financial_history_root!==undefined) &&
      terminalMetric(row,"margin")==null)
    withholdScreenInputs(row,["operating_margin","operating_margin_change","operating_margin_stability"]);
  if (!negativeAnnualPayment(original) &&
      (original.free_cash_flow==null || row.metrics.free_cash_flow!=null)) return;
  // Preserve row identity for saved rankings and selections. Only replace
  // derived presentation fields, never the source objects or saved runs.
  row.metrics = {...row.metrics, free_cash_flow: null};
  if (row.trailing?.status === "available" && row.period_end &&
      row.trailing.annual_end === row.period_end) {
    row.trailing = {...row.trailing, status: "unavailable",
      reason: negativeAnnualPayment(row.metrics) ? "negative_annual_payment" : "incompatible_annual_cash",
      free_cash_flow: null};
  }
  withholdScreenInputs(row,["fcf","free_cash_flow","free_cash_flow_yield","fcf_consistency",
    "fcf_growth_1y","fcf_margin","fcf_yield"]);
  if (Array.isArray(row.accounting_checks)) {
    row.accounting_checks = row.accounting_checks.map(check =>
      check.name === "FCF = operating cash − capex"
        ? {...check, status: "analyst_review", difference: null} : check);
  }

}
// Run once after all chunks load, before Scan, Brain or Graphite renders.
if (typeof report !== "undefined" && report?.sec_issuers && Array.isArray(report.rows)) {
  const bad=filingDateConflicts(report.rows,undefined,publishedFilingDays);
  const changes=new Set();
  report.rows.forEach(row => {
    guardFilingDates(row,bad);
    guardIssuerRevenue(row,report.as_of)?.forEach(name=>changes.add(name));
    guardScreenPresentation(row,report.as_of)?.forEach(name=>changes.add(name));
    guardAnnualCash(row);
    guardScanCash(row);
    // The monitor, its CSV, scan, chart and research brief share these rows.
    // Drop contradictory evidence before it reaches any of those consumers.
    const cap=row.reported_shares;
    if (!cap) return;
    if (!shareReceiptMatches(row,cap) || !eligibleShares(cap)) row.reported_shares=null;
    else if (cap.filing_url && !shareFilingIndex(row,cap))
      row.reported_shares={...cap,filing_url:null};
  });
  updateIssuerRevenueCounts(changes);
}

const terminalState = {
  selected: null,
  tab: "snapshot",
  chart: null,
  chartName: "",
  chartUnit: "",
  chartKind: "fundamental",
  comparison: [],
  request: 0,
  peerRequest: 0,
};
function terminalStore(key, fallback) {
  try {
    const v = JSON.parse(
      readPreference("yelsky.terminal." + key, JSON.stringify(fallback)),
    );
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
function terminalSave(key, value) {
  try {
    localStorage.setItem("yelsky.terminal." + key, JSON.stringify(value));
  } catch {
    const status = $("report-load-status");
    status.hidden = false;
    status.textContent =
      "Browser storage is unavailable or full. Changes were not saved; export your research.";
    throw Error("Browser storage could not save this change.");
  }
}
function tn(tag, text, cls) {
  return interfaceNode(tag, text, cls);
}
function tb(text, action) {
  const b = tn("button", text, "btn secondary");
  b.type = "button";
  b.onclick = action;
  return b;
}
function terminalCSV(rows, name) {
  const cell = (v) =>
    '"' +
    String(v ?? "")
      .replaceAll('"', '""')
      .replace(/^[=+@-]/, typeof v === "number" ? "$&" : "'$&") +
    '"';
  saveDownload(
    rows.map((r) => r.map(cell).join(",")).join("\r\n"),
    name,
    "text/csv;charset=utf-8",
  );
}
function terminalMetric(row, key) {
  if (key === "close") return terminalClose(row)?.close;
  if (key === "market_cap") return row.market_cap_provenance?.estimated ? datedTerminalCap(row) : row.market_cap_usd;
  if (key === "margin") {
    if (typeof report!=="undefined" && report?.sec_issuers && row.evidence) {
      const sales=row.evidence.revenue, income=row.evidence.operating_income;
      const salesStart=sales?.start ?? row.period_starts?.revenue;
      const incomeStart=income?.start ?? row.period_starts?.operating_income;
      if (!income || !sales || income.accession!==sales.accession || income.filed!==sales.filed ||
          (salesStart!=null && incomeStart!=null && salesStart!==incomeStart)) return null;
    }
    const {revenue,operating_income}=row.metrics||{};
    const margin=Number.isFinite(revenue) && revenue>0 && Number.isFinite(operating_income)
      ? 100*operating_income/revenue : null;
    return Number.isFinite(margin)?margin:null;
  }
  return row.metrics?.[key];
}
const terminalFields = [
  ["close", "Daily close ($)"],
  ["market_cap", "Market cap ($)"],
  ["revenue", "Annual revenue ($)"],
  ["free_cash_flow", "Annual FCF ($)"],
  ["margin", "Operating margin (%)"],
  ["assets", "Assets ($)"],
  ["liabilities", "Liabilities ($)"],
];
function terminalTable(headers, rows) {
  const wrap = tn("div", undefined, "tablewrap"),
    table = tn("table", undefined, "terminal-table"),
    head = tn("thead"),
    tr = tn("tr");
  headers.forEach((h) => tr.append(tn("th", h)));
  head.append(tr);
  table.append(head);
  const body = tn("tbody");
  rows.forEach((cells) => {
    const line = tn("tr");
    cells.forEach((value) => {
      const td = tn("td");
      td.append(
        value instanceof Node
          ? value
          : document.createTextNode(String(value ?? "—")),
      );
      line.append(td);
    });
    body.append(line);
  });
  table.append(body);
  wrap.append(table);
  return wrap;
}
function terminalSecurityOptions(select) {
  report.rows.forEach((r) => {
    const o = tn("option", r.ticker + " · " + r.name + " · " + r.exchange);
    o.value = securityKey(r);
    select.append(o);
  });
}
// Preserve SIC and name searches in the picker and use the same qualified
// venue / issuer rules in both shells. An association is not a screen result.
function terminalListingRows(rows,input) {
  const term=String(input||"").toLowerCase().trim().replace(/\s+/g," ");
  if(!term) return rows;
  if(term.includes("@") || /^cik[: ]/.test(term) || / equity$/.test(term)) {
    const found=directoryLookup(rows,term);
    if(found.count===found.rows.length) return found.rows;
    // Multiple pages of matching classes can share an issuer. Resolve the
    // complete set before rendering small pages, including in Classic.
    return rows.filter(row=>directoryLookup([row],term).count>0);
  }
  const exact=[], partial=[];
  for(const row of rows) {
    if(String(row.ticker).toLowerCase()===term) exact.push(row);
    else if([row.ticker,row.name,row.exchange,row.sic].join(" ").toLowerCase().includes(term))
      partial.push(row);
  }
  return exact.concat(partial);
}

function terminalListingLabel(r) {
  return [r.ticker,r.name,r.exchange,r.cik && "CIK "+r.cik].filter(Boolean).join(" · ");
}

function terminalListingPage(host,rows,start,limit,select,showPage) {
  const end=Math.min(rows.length,start+limit);
  for(const row of rows.slice(start,end))
    host.append(tb(terminalListingLabel(row),()=>select(row)));
  function link(name,index) {
    const button=tb(name,()=>{
      showPage(index);
      host.querySelector("button")?.focus();
      host.scrollTop=0;
    });
    host.append(button);
  }
  if(start>0) link("Previous listings",Math.max(0,start-limit));
  if(end<rows.length) link("More listings",end);
}

function renderTerminalSearch(start=0) {
  const host=$("terminal-search-results");
  host.replaceChildren();
  const rows=terminalListingRows(report.rows,$("terminal-search").value);
  $("terminal-search-count").textContent=fmt(rows.length)+" matches"+
    (rows.length?" · "+fmt(start+1)+"–"+fmt(Math.min(rows.length,start+30)):"")+
    " · "+(report.sec_issuers?"SEC ticker associations":"published common-share candidates only");
  terminalListingPage(host,rows,start,30,terminalSelect,renderTerminalSearch);
}
function terminalSelect(row) {
  if (terminalState.selected !== row && terminalState.chartKind === "fundamental") {
    terminalState.chart = null;
    terminalState.chartName = terminalState.chartUnit = "";
    $("terminal-chart").replaceChildren();
    $("terminal-chart-status").textContent = "Load history for the selected issuer.";
  }
  const changed = terminalState.selected !== row;
  terminalState.selected = row;
  if (changed) {
    terminalState.history = terminalState.historyRow = null;
    terminalState.chartReceipt=null;
    clearTerminalPeer();
    const ruleIssuer=$("terminal-alert-security");
    if (ruleIssuer) ruleIssuer.value=row?securityKey(row):"";
  }
  if ($('issuer-market')) marketPanel($('issuer-market'),currentSymbol(row));
  terminalState.request++;
  $("terminal-selected").textContent =
    row ? row.ticker + " / " + row.name + " · " + row.exchange : "Select a company to begin";
  renderTerminalSnapshot();
  renderTerminalFiling();
  renderTerminalCheck();
  if (terminalState.tab === "charts") refreshGraphitePlots();
  renderBrainCompany();
  terminalShell?.changed();
}
function terminalTab(name) {
  terminalState.tab = name;
  if (document.querySelector('.terminal-toolbox [data-terminal-tab="' + name + '"]'))
    document.querySelector('.terminal-toolbox').open = true;
  document
    .querySelectorAll("[data-terminal-panel]")
    .forEach((p) => (p.hidden = p.dataset.terminalPanel !== name));
  document
    .querySelectorAll("[data-terminal-tab]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.terminalTab === name)),
    );
  if (name === "charts") refreshGraphitePlots();
  if (name === "compare") renderTerminalCompare();
  if (name === "filing") renderTerminalFiling();
  if (name === "brain") renderBrainCompany();
  if (name === "ideas") renderTerminalIdeas();
  if (name === "portfolio") renderTerminalPortfolio();
  if (name === "investments") renderInvestmentJournal();
  if (name === "alerts") renderTerminalAlerts();
  terminalShell?.changed();
}
// SEC-only publications include filings through the previous calendar day.
// Legacy price reports use an inclusive cutoff.
function secPeriodEligible(period, filed) {
  const valid = value => typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
  return valid(period) && valid(filed) && period <= filed && filed < report.as_of;
}
function filingIdentity(row,record) {
  return !!record && (record.cik===undefined ||
    ((typeof record.cik==="string" || Number.isSafeInteger(record.cik)) &&
     /^\d{1,10}$/.test(record.cik) && Number(record.cik)>0 && Number(record.cik)===Number(row.cik))) &&
    (record.ticker===undefined || record.ticker===row.ticker) &&
    (record.symbol===undefined || record.symbol===row.ticker) &&
    (record.exchange===undefined || record.exchange===row.exchange);
}

function terminalFilingDay(date) {
  return typeof date==="string" && /^\d{4}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date;
}

function filingRowCik(row) {
  const id=row?.cik;
  return (typeof id==="string" || Number.isSafeInteger(id)) && /^\d{1,10}$/.test(id) && Number(id)>0;
}
function quarterSource(row,q) {
  if(!filingRowCik(row) || !filingIdentity(row,q) || typeof q.accession!=="string" ||
      !/^\d{10}-\d\d-\d{6}$/.test(q.accession) || typeof q.source_url!=="string") return null;
  const root="https://www.sec.gov/Archives/edgar/data/"+Number(row.cik)+"/"+q.accession.replaceAll("-","")+"/";
  const name=q.source_url.slice(root.length);
  if(!q.source_url.startsWith(root) || !/^[a-z0-9][a-z0-9_-]{0,179}\.(?:html?|txt)$/i.test(name)) return null;
  // The report builder normally supplies the index alongside a separate primary filename.
  // A direct document must match that filename if the receipt declares one.
  if(/-index\.html?$/i.test(name)) {
    if(![q.accession+"-index.html",q.accession+"-index.htm"].includes(name)) return null;
  } else if(q.primary_document!==undefined && name!==q.primary_document) return null;
  return q.source_url;
}

// Older DEI receipts may carry the filing's CIK only in its archive URL.
// The accession prefix can belong to a filing agent, never use it as the CIK.
function shareReceiptMatches(row,cap) {
  if (!filingIdentity(row,cap) || !filingRowCik(row) ||
      (cap.unit!==undefined && cap.unit!=="shares")) return false;
  if (cap.accession != null && (typeof cap.accession !== "string" ||
      !/^\d{10}-\d{2}-\d{6}$/.test(cap.accession))) return false;
  if (cap.filing_url == null || cap.filing_url === "") return true;
  if (typeof cap.filing_url !== "string") return false;
  const archive = /^https?:\/\/(?:www\.)?sec\.gov\/Archives\/edgar\/data\/(\d+)\/([^/]+)\/([^?#]*)/i.exec(cap.filing_url.trim());
  if (!archive) return true; // Non-archive URLs cannot create links below.
  return Number(archive[1]) === Number(row.cik) && typeof cap.accession === "string" &&
    archive[2] === cap.accession.replaceAll("-", "") &&
    [cap.accession+"-index.htm", cap.accession+"-index.html"].includes(archive[3]);
}

function shareFilingIndex(row,cap) {
  if (!shareReceiptMatches(row,cap) || !cap.accession) return null;
  const index="https://www.sec.gov/Archives/edgar/data/"+Number(row.cik)+"/"+
    cap.accession.replaceAll("-","")+"/"+cap.accession+"-index.htm";
  return cap.filing_url===index || cap.filing_url===index+"l" ? cap.filing_url : null;
}

// Mirror the SEC cap builder's price and share windows. A failed price check
// withholds the estimate only. Share provenance has its own publication date.
function terminalClose(row) {
  const price=row.market_price;
  if (!filingIdentity(row,price) || !terminalFilingDay(report.as_of) || !terminalFilingDay(price.as_of) ||
    price.as_of>=report.as_of || Date.parse(report.as_of)-Date.parse(price.as_of)>7*86400000 ||
    price.currency!=="USD" || price.adjustment_policy!=="unadjusted" ||
    typeof price.source!=="string" || !price.source.trim() ||
    !Number.isFinite(price.close) || price.close<=0) return null;
  return price;
}
function datedTerminalCap(row) {
  const cap=row.market_cap_provenance,price=terminalClose(row);
  if(cap?.estimated!==true || !shareReceiptMatches(row,cap) || !eligibleShares(cap) ||
    typeof cap.accession!=="string" || !/^\d{10}-\d\d-\d{6}$/.test(cap.accession) ||
    !price || !terminalFilingDay(cap.price_date) || cap.price_date!==price.as_of || cap.price_date!==row.market_cap_date ||
    (cap.as_of!==undefined && cap.as_of!==price.as_of) ||
    cap.shares_filed>=price.as_of || Date.parse(price.as_of)-Date.parse(cap.shares_date)>90*86400000 ||
    cap.price_source!==price.source || typeof cap.split_source!=="string" || !cap.split_source.trim() ||
    ![price.close,cap.split_adjustment,row.market_cap_usd].every(n=>Number.isFinite(n) && n>0)) return null;
  const expected=cap.shares*cap.split_adjustment*price.close;
  return expected>0 && expected<1e16 &&
    Math.abs(row.market_cap_usd-expected)<=Math.max(0.005,Number.EPSILON*expected*4)
    ? row.market_cap_usd : null;
}

function eligibleQuarter(row) {
  const q = row.quarterly_filing;
  if (!filingRowCik(row) || !filingIdentity(row,q) || (q.cik===undefined && !quarterSource(row,q)) ||
      q.status!=="available" || !["10-Q","10-Q/A"].includes(q.form) ||
      typeof q.accession!=="string" || !/^\d{10}-\d\d-\d{6}$/.test(q.accession) ||
      !terminalFilingDay(q.period_end) || !terminalFilingDay(q.filed) ||
      !terminalFilingDay(report.as_of) || q.period_end>q.filed) return null;
  return (report.sec_issuers?q.filed<report.as_of:q.filed<=report.as_of) ? q : null;
}
function eligibleShares(cap) {
  if (!Number.isSafeInteger(cap?.shares) || cap.shares<=0 || cap.shares>1e13 ||
      !terminalFilingDay(cap.shares_date) || !terminalFilingDay(cap.shares_filed) ||
      !terminalFilingDay(report.as_of) || cap.shares_date>cap.shares_filed) return null;
  return (report.sec_issuers?cap.shares_filed<report.as_of:cap.shares_filed<=report.as_of) ? cap : null;
}
// EPS denominators must refer to the same quarter in one filing. Never
// substitute the point-in-time DEI count or a year-to-date observation.
function quarterlyShareBridge(filing,row) {
  if (!Array.isArray(filing?.facts) || filing.status!=="available" ||
      (row && (!filingRowCik(row) || filing.cik===undefined || !filingIdentity(row,filing))) ||
      typeof filing.accession!=="string" ||
      !["10-Q","10-Q/A"].includes(filing.form) || !/^\d{10}-\d{2}-\d{6}$/.test(filing.accession) ||
      !secPeriodEligible(filing.period_end,filing.filed)) return null;
  function single(key,tag) {
    const rows=filing.facts.filter(f=>f?.basis==="three_months" && f.key===key);
    if (rows.length!==1) return null;
    const [r]=rows;
    return (!row || filingIdentity(row,r)) && r.tag===tag && r.unit==="shares" && r.end===filing.period_end && r.filed===filing.filed &&
      r.accession===filing.accession && secPeriodEligible(r.start,r.filed) &&
      Number.isSafeInteger(r.value) && r.value>0 ? r : null;
  }
  const basic=single("basic_weighted_average_shares","WeightedAverageNumberOfSharesOutstandingBasic");
  const diluted=single("diluted_weighted_average_shares","WeightedAverageNumberOfDilutedSharesOutstanding");
  if (!basic || !diluted || basic.start!==diluted.start || diluted.value<basic.value) return null;
  const days=(Date.parse(basic.end)-Date.parse(basic.start))/86400000+1;
  if (days<77 || days>105) return null;
  const difference=diluted.value-basic.value;
  return {basic:basic.value,diluted:diluted.value,difference,pct:100*difference/basic.value,start:basic.start,end:basic.end};
}

// Both columns come from the same 10-Q. A historical comparator becomes visible
// with this edition, even if its reporting period ended much earlier.
function epsEditions(raw,cik,before,through=before) {
  const valid=n=>Number.isSafeInteger(n) && n>=0;
  const positive=n=>Number.isFinite(n) && n>0;
  const visible=[],seen=new Set();
  if(typeof cik!=="string" || !/^\d{10}$/.test(cik) || !Number(cik)) throw Error("Select an issuer.");
  const apple=cik==="0000320193";
  for(const r of filedRecords(raw,before,through)) {
    if(r.cik!==cik) continue;
    const {period,quarter,current:c,comparison:p,rsu,fy}=r;
    if((!apple && cik!=="0000789019") || r.form!=="10-Q" ||
        !terminalFilingDay(period) || period>r.filed || seen.has(period) || c?.end!==period ||
        r.document!==(apple?"aapl-":"msft-")+period.replaceAll("-","")+".htm" ||
        r.filed.slice(2,4)!==r.accession.slice(11,13) ||
        !terminalFilingDay(p?.end) || ![364,365,366,371].includes((Date.parse(period)-Date.parse(p.end))/86400000) ||
        !Number.isInteger(fy) || ![1,2,3].includes(quarter) || r.shares!==(apple?"thousands":"millions") ||
        (apple ? (fy!==2026 || period!==["2025-12-27","2026-03-28","2026-06-27"][quarter-1] ||
          p.end!==["2024-12-28","2025-03-29","2025-06-28"][quarter-1]) :
          (quarter!==1 || period!==String(fy-1)+"-09-30" || p.end!==String(fy-2)+"-09-30")))
      throw Error("Check the 10-Q period, comparative and share unit.");
    seen.add(period);
    const scale=apple?1000:1;
    for(const x of [c,p]) {
      if(![x.basic,x.effect,x.diluted,x.expense,x.earnings].every(valid) || !x.basic || !x.earnings ||
          x.basic+x.effect!==x.diluted || ![x.basicEPS,x.dilutedEPS].every(positive))
        throw Error("Incomplete or inconsistent EPS denominators.");
      // The numerators and denominators are both rounded in these six reports.
      for(const [shares,eps] of [[x.basic,x.basicEPS],[x.diluted,x.dilutedEPS]]) {
        const low=(x.earnings-0.5)*scale/(shares+0.5),high=(x.earnings+0.5)*scale/(shares-0.5);
        if(Math.abs(eps*100-Math.round(eps*100))>1e-7 || eps+0.005<low || eps-0.005>high)
          throw Error("Reported EPS does not reconcile within the published precision.");
      }
    }
    if(apple) {
      const a=rsu;
      if(a?.start!=="2025-09-27" || ![a.opening,a.granted,a.vested,a.forfeited,a.closing,a.expenseYTD].every(valid) ||
          ![a.taxQuarter,a.taxYTD].every(n=>Number.isSafeInteger(n) && n<=0) ||
          ![a.openingFair,a.grantFair,a.vestFair,a.forfeitFair,a.closingFair,a.costBillions,a.years].every(positive) ||
          a.opening+a.granted-a.vested-a.forfeited!==a.closing || a.expenseYTD<c.expense ||
          (quarter===1 && (a.expenseYTD!==c.expense || a.taxYTD!==a.taxQuarter)))
        throw Error("Invalid restricted stock unit activity or compensation period.");
      const last=visible.find(x=>x.fy===fy && x.quarter===quarter-1);
      if(last) {
        const b=last.rsu;
        if(a.opening!==b.opening || a.openingFair!==b.openingFair || a.granted<b.granted ||
            a.vested<b.vested || a.forfeited<b.forfeited ||
            b.expenseYTD+c.expense!==a.expenseYTD || b.taxYTD+a.taxQuarter!==a.taxYTD)
          throw Error("Quarter and year-to-date disclosures do not reconcile.");
      }
    } else if(rsu!==undefined) throw Error("Unexpected award activity for this filing.");
    visible.push({...r,extraPct:100*c.effect/c.basic,priorPct:100*p.effect/p.basic,
      basicChangePct:100*(c.basic-p.basic)/p.basic,dilutedChangePct:100*(c.diluted-p.diluted)/p.diluted,
      expenseChange:c.expense-p.expense});
  }
  return visible.reverse();
}

function mountEpsEditions(host,row,before=report.as_of) {
  const raw=report.eps_disclosures;
  if(!Array.isArray(raw) || !raw.some(r=>r?.cik===row.cik && terminalFilingDay(r.filed) && r.filed<before)) return;
  const box=tn("section",undefined,"health-section"),panel=tn("details"),bar=tn("div",undefined,"scan-grid");
  const date=tn("input"),edition=tn("select"),out=tn("div"),note=tn("p","","val-note");
  box.id="eps-disclosures";
  panel.append(tn("summary","10-Q notes · dilution and stock compensation"),bar,note,out);
  note.setAttribute("role","status");
  box.append(panel);
  host.append(box);
  const input=tn("label","Notes filed through"),which=tn("label","Reporting period");
  date.type="date";
  const lastDay=new Date(Date.parse(before)-86400000).toISOString().slice(0,10);
  date.value=date.max=lastDay;
  input.append(date); which.append(edition); bar.append(input,which);
  const num=n=>n.toLocaleString("en-US"),pct=n=>(n>0?"+":"")+n.toFixed(2)+"%";
  let rows=[];
  function draw() {
    out.replaceChildren();
    const r=rows[edition.selectedIndex];
    if(!r) return;
    const {current:c,comparison:p,rsu:a}=r;
    const link=tn("p",r.form+" · filed "+r.filed+" · ","val-note");
    link.append(documentLink(r.section,r.source)," · ",documentLink(r.accession,r.index));
    const values=(x,extra)=>[x.end,num(x.basic),num(x.effect),num(x.diluted),pct(extra),
      num(x.earnings),x.basicEPS.toFixed(2),x.dilutedEPS.toFixed(2),num(x.expense)];
    out.append(link,
      tn("h3","Three months ended · weighted-average shares in "+r.shares),
      terminalTable(["Quarter","Basic","Award effect","Diluted","Effect / basic","Earnings ($m)","Basic EPS ($)","Diluted EPS ($)","Compensation ($m)"],
        [values(c,r.extraPct),values(p,r.priorPct)]),
      tn("p","Same-quarter change · basic "+pct(r.basicChangePct)+" · diluted "+pct(r.dilutedChangePct)+
        " · share-based compensation "+(r.expenseChange>0?"+":"")+num(r.expenseChange)+" USD million."),
      tn("p","Each pair uses one filing’s presentation and rounded denominators. Award effects measure incremental shares for EPS. Issuance, repurchases and outstanding shares require separate evidence.","val-note"));
    if(!a) return;
    const roll=tn("details");
    roll.append(tn("summary","Restricted stock units · "+(3*r.quarter)+" months ended "+r.period),
      terminalTable(["Activity","RSUs (thousands)","Weighted-average grant-date fair value ($)"],[
        ["Opening · "+a.start,num(a.opening),a.openingFair.toFixed(2)],
        ["Granted","+"+num(a.granted),a.grantFair.toFixed(2)],
        ["Vested","−"+num(a.vested),a.vestFair.toFixed(2)],
        ["Forfeited","−"+num(a.forfeited),a.forfeitFair.toFixed(2)],
        ["Closing · "+r.period,num(a.closing),a.closingFair.toFixed(2)]]),
      terminalTable(["USD million","Quarter","Fiscal year to date"],[
        ["Share-based compensation expense",num(c.expense),num(a.expenseYTD)],
        ["Related income tax benefit",num(a.taxQuarter),num(a.taxYTD)]]),
      tn("p","Unrecognized RSU cost at "+r.period+" · $"+a.costBillions.toFixed(1)+
        " billion. Company estimate of weighted-average recognition period · "+a.years.toFixed(1)+" years.","val-note"));
    out.append(roll);
  }
  function refresh() {
    edition.replaceChildren();
    edition.disabled=true;
    out.replaceChildren();
    rows=[];
    try {
      if(!date.value || date.value>lastDay) throw Error("Choose a date through "+lastDay+".");
      rows=epsEditions(raw,row.cik,before,date.value);
      for(const r of rows) edition.add(new Option("FY"+r.fy+" Q"+r.quarter+" · "+r.period,r.period));
      edition.disabled=!rows.length;
      note.textContent=rows.length?row.ticker+" · Selected original 10-Q editions. Check EDGAR for subsequent amendments.":
        "No matching note disclosures through "+date.value+".";
      draw();
    } catch(e) { note.textContent=e.message; }
  }
  date.oninput=refresh;
  edition.onchange=draw;
  refresh();
}

// The filing clock narrows the retained SEC snapshot. It cannot recover
// earlier quarters, quotes or share observations from a newer receipt.
function terminalFilingView(row,before) {
  const sec=!!report.sec_issuers;
  if (!terminalFilingDay(before) || !terminalFilingDay(report.as_of) || before>report.as_of)
    return null;
  const available=day=>!sec || day<before;
  const quarter=eligibleQuarter(row);
  const checked=sec && typeof modelFiling==="function";
  const filing=quarter && available(quarter.filed) && (!sec ||
    (quarter.end===undefined || quarter.end===quarter.period_end) &&
    (quarter.currency===undefined || quarter.currency==="USD") &&
    Number(quarter.accession.slice(0,10))>0 && Number(quarter.accession.slice(-6))>0)
    ? (checked?modelFiling(row):quarter) : null;
  const eligible=cap=>shareReceiptMatches(row,cap) && eligibleShares(cap) && available(cap.shares_filed) &&
    (!sec || cap.accession==null || Number(cap.accession.slice(0,10))>0 && Number(cap.accession.slice(-6))>0);
  const basis=row.market_cap_provenance;
  const estimated=basis?.estimated===true && eligible(basis);
  const reported=!estimated && eligible(row.reported_shares);
  const cap=reported?row.reported_shares:eligible(basis)?basis:null;
  const estimate=estimated && terminalFilingDay(basis.price_date) && basis.price_date<before ? datedTerminalCap(row) : null;
  // Some legacy SEC extracts identify the issuer only in the filing
  // index. Require an exact issuer and accession URL, plus validation
  // of the supplied observations before handing off the EPS pair.
  let identified=filing;
  if (checked && filing && filing.cik===undefined && filing.excluded_count===0 &&
      quarterSource(row,quarter)===filing.source_url && filing.source_url)
    identified={...filing,cik:row.cik};
  return {filing,cap,reported,estimate,bridge:quarterlyShareBridge(identified,row)};
}

// Preserve the annual panel and its own controls while the linked clock
// updates the surrounding share and quarterly sections for this issuer.
const filingAccountOwners=new WeakMap();
function renderTerminalFiling() {
  const host = $("terminal-filing");
  const existing=host.querySelector?.("#issuer-accounts");
  host.replaceChildren();
  const row = terminalState.selected;
  if (!row) { host.append(tn("p", "Select a company above to inspect its filing facts.")); return; }
  const before=report.sec_issuers && typeof activeTerminalFilingCutoff==="function" ?
    activeTerminalFilingCutoff() ?? report.as_of : report.as_of;
  const view=terminalFilingView(row,before);
  host.append(tn("h2", row.ticker + " · latest eligible 10-Q facts"));
  if (!view) {
    host.append(tn("p","Choose a valid filing cutoff within this snapshot."));
    return;
  }
  if (report.sec_issuers) host.append(tn("p","Filed before "+before+
    ". Only retained share and quarterly receipts are available. Earlier versions are not reconstructed.","val-note"));
  const {cap,reported,estimate,filing,bridge}=view;
  const share = tn("section", undefined, "health-section");
  share.append(tn("h3", reported ? "SEC reported shares · issuer level" : "Share-count evidence used for estimated market cap"));
  if (!cap) {
    share.append(tn("p", "No share-count evidence is available at this cutoff."));
  } else if (reported || cap.estimated===true) {
    share.append(line("Reported outstanding common shares", fmt(cap.shares)),
      line("Observed / filed", (cap.shares_date || "Unavailable") + " / " + (cap.shares_filed || "Unavailable")),
      line("Filing accession", cap.accession || "Unavailable"));
    if (!reported) {
      if(estimate!==null) share.append(
        line("Split factor to price date", String(cap.split_adjustment) + "×"),
        line("Dated unadjusted close", "$" + row.market_price.close+" · "+cap.price_date),
        line("Estimated market cap",money(estimate)));
      else share.append(tn("p","Estimate withheld. Check the price, split basis, dates and issuer.","val-note"));
    }
    const index=shareFilingIndex(row,cap);
    if (index) {
      const source = tn("a", "Open share-count filing index on SEC ↗");
      source.href = index;
      source.target = "_blank";
      source.rel = "noopener noreferrer";
      share.append(source);
    }
  } else share.append(tn("p", "No SEC-based share estimate was used for this company's published market cap."));
  share.append(tn("p", "Outstanding shares are a point-in-time count. Diluted weighted-average shares are a different measure for EPS and are not a verified current diluted valuation denominator.", "val-note"));
  host.append(share);
  if (report.sec_issuers && row.history_path) {
    const accounts=existing && filingAccountOwners.get(existing)===row ? existing : issuerAccountsPanel(row);
    filingAccountOwners.set(accounts,row);
    host.append(accounts);
  }
  mountEpsEditions(host,row,before);
  if (filing?.status !== "available") { host.append(tn("p", "No eligible 10-Q facts are available at this cutoff.")); return; }
  host.append(line("Form / accession", filing.form + " · " + filing.accession),
    line("Filed / period ended", filing.filed + " / " + (filing.period_end || "Unavailable")),
    tn("p", "Source: SEC companyfacts and submissions archives. Facts were eligible after the filing date. This view contains selected standardized XBRL facts, not the entire filing text, notes, MD&A or risk disclosures.", "val-note"));
  if (bridge) {
    const block=tn("section",undefined,"health-section");
    block.id="eps-share-bridge";
    block.append(tn("h3","Quarterly EPS · Weighted-average shares"),
      terminalTable(["Period","Basic","Diluted","Incremental shares","Increase over basic"],
        [[bridge.start+" to "+bridge.end,fmt(bridge.basic),fmt(bridge.diluted),fmt(bridge.difference),
          bridge.pct>0 && bridge.pct<0.005?"<0.01%":bridge.pct.toFixed(2)+"%"]]),
      tn("p","SEC "+filing.form+" · "+filing.accession+" · Filed "+filing.filed+
        ". The difference measures the EPS denominator only. Actual issuance and split-adjusted share growth require separate evidence.","val-note"));
    host.append(block);
  }
  const sections = [
    ["Three-month income and EPS share basis", "three_months"],
    ["Year-to-date income and cash flow", "year_to_date"],
    ["Balance sheet and share count", "point_in_time"],
  ];
  for (const [title, basis] of sections) {
    const facts = (Array.isArray(filing.facts)?filing.facts:[]).filter(f =>
      f?.basis===basis && typeof f.key==="string" && typeof f.tag==="string" &&
      Number.isFinite(f.value) && ["USD","shares"].includes(f.unit) &&
      f.accession===filing.accession && f.filed===filing.filed && filingIdentity(row,f) &&
      terminalFilingDay(f.end) && f.end<=filing.filed &&
      (basis==="point_in_time" || (f.end===filing.period_end && terminalFilingDay(f.start) && f.start<=f.end)));
    const section = tn("section", undefined, "health-section");
    section.append(tn("h3", title));
    section.append(facts.length ? terminalTable(["Reported item", "Value", "Period / observation", "SEC tag"], facts.map(f => [
      labels[f.key] || f.key.replaceAll("_", " "),
      f.unit === "shares" ? fmt(f.value) + " shares" : money(f.value),
      f.start ? f.start + " to " + f.end : f.end,
      f.tag,
    ])) : tn("p", "No standardized facts for this section in the selected filing."));
    host.append(section);
  }
  if (filing.other_observations?.length && Number.isSafeInteger(filing.excluded_count)) {
    const other=tn("details",undefined,"health-section");
    other.append(tn("summary","Other reported periods · excluded from current comparisons"),
      tn("p","These observations cover another balance date or a nonstandard reporting interval. Review the exact dates in the selected filing.", "val-note"),
      terminalTable(["Reported item","Value","Period / observation","SEC tag"],
        filing.other_observations.map(f=>[labels[f.key] || f.key.replaceAll("_"," "),
          f.unit==="shares"?fmt(f.value)+" shares":money(f.value),f.start?f.start+" to "+f.end:f.end,f.tag])));
    host.append(other);
  }
  if (Number.isSafeInteger(filing.excluded_count) && filing.excluded_count>0)
    host.append(tn("p","Withheld observations or conflicting groups: "+filing.excluded_count+
      ". Check the original filing before using these figures.","val-note"));
  if (quarterSource(row,filing)) {
    const source = tn("a", "Open complete original 10-Q on SEC ↗");
    source.href = filing.source_url;
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    host.append(source);
  }
  host.append(tn("p", "Complete notes, management discussion, risk factors, legal proceedings and issuer-specific tables are not contained in this extract. Review the original 10-Q for a complete investment assessment.", "val-note"));
}
// Dated paraphrases of 10-K Item 1 and the accompanying segment disclosures.
// Only these source records are curated. Never infer a description from a ticker or SIC.
const issuerBusinessSources=Object.freeze({
  "0000789019": {
    end:"2026-06-30",filed:"2026-07-29",accession:"0001193125-26-323660",document:"msft-20260630.htm",
    business:"Microsoft provides cloud infrastructure, AI tools, business software, devices, operating systems and gaming services.",
    segments:["Productivity and Business Processes","Intelligent Cloud","More Personal Computing"],
  },
  "0000320193": {
    end:"2026-09-26",filed:"2026-11-03",accession:"0000320193-26-000026",document:"aapl-20260926.htm",
    business:"Apple sells smartphones, computers, tablets, wearables and accessories and provides digital content, payment and other services. Its reporting segments are geographic.",
    segments:["Americas","Europe","Greater China","Japan","Rest of Asia Pacific"],
  },
  "0001652044": {
    end:"2025-12-31",filed:"2026-02-05",accession:"0001652044-26-000018",document:"goog-20251231.htm",
    business:"Alphabet operates Google’s search, advertising, media, subscription, device and cloud products. Other Bets groups smaller businesses.",
    segments:["Google Services","Google Cloud","Other Bets"],
  },
  "0001018724": {
    end:"2025-12-31",filed:"2026-02-06",accession:"0001018724-26-000004",document:"amzn-20251231.htm",
    business:"Amazon operates consumer stores and seller services, media and subscriptions, devices and cloud infrastructure.",
    segments:["North America","International","AWS"],
  },
  "0001045810": {
    end:"2026-01-25",filed:"2026-02-25",accession:"0001045810-26-000021",document:"nvda-20260125.htm",
    business:"NVIDIA supplies accelerated computing, networking, software and AI platforms for data centers and vehicles, plus consumer and professional graphics processors.",
    segments:["Compute & Networking","Graphics"],
  },
  "0000012927": {
    end:"2025-12-31",filed:"2026-01-30",accession:"0001628280-26-004357",document:"ba-20251231.htm",
    business:"Boeing develops and manufactures commercial and defense aircraft, space and security systems and provides aftermarket support.",
    segments:["Commercial Airplanes","Defense, Space & Security","Global Services"],
  },
  "0001467858": {
    end:"2025-12-31",filed:"2026-01-27",accession:"0001467858-26-000013",document:"gm-20251231.htm",
    business:"General Motors designs and sells vehicles and parts, offers software and subscriptions and provides financing through GM Financial.",
    segments:["GM North America","GM International","GM Financial"],
  },
});
function issuerBusinessProfile(row, cutoff) {
  const day=d=>typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  const cikOf=id=>(typeof id==="string" || Number.isSafeInteger(id)) && /^\d{1,10}$/.test(id) &&
    Number(id)>0 ? String(id).padStart(10,"0") : null;
  const cik=cikOf(row?.cik);
  if (!day(cutoff) || !cik) return null;
  const base="https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/";
  const sources=(accession,document)=>{
    const folder=base+accession.replaceAll("-","")+"/";
    return {index:folder+accession+"-index.htm",document:document?folder+document:null};
  };
  const profile={cik,register:"https://www.sec.gov/edgar/browse/?CIK="+cik+"&owner=exclude",
    annual:null,update:null,amendments:[]};
  const record=issuerBusinessSources[cik];
  if (!record || record.filed>=cutoff) return profile;
  profile.annual={...record,segments:record.segments.slice(),...sources(record.accession,record.document)};
  if (cik==="0000789019" && "2026-10-28"<cutoff) {
    const accession="0001193125-26-436133";
    profile.update={filed:"2026-10-28",end:"2026-09-30",accession,
      segments:["Agents and Infra","Devices and Consumer"],...sources(accession,"msft-20260930.htm")};
  }
  // Only call a record an amendment when its explicit form, period and issuer agree.
  const seen=new Set();
  for (const item of Array.isArray(row.event_evidence)?row.event_evidence:[]) {
    const id=item?.accession;
    if (item?.form!=="10-K/A" || item.report_date!==record.end ||
        (item.cik!=null && cikOf(item.cik)!==cik) || !day(item.filing_date) ||
        item.filing_date<record.filed || item.filing_date>=cutoff ||
        typeof id!=="string" || !/^\d{10}-\d{2}-\d{6}$/.test(id) ||
        Number(id.slice(0,10))===0 || Number(id.slice(-6))===0 || seen.has(id) || id===record.accession) continue;
    seen.add(id);
    profile.amendments.push({filed:item.filing_date,accession:id,...sources(id)});
  }
  profile.amendments.sort((a,b)=>b.filed.localeCompare(a.filed));
  return profile;
}
function renderIssuerBusiness(host,row,cutoff) {
  const profile=issuerBusinessProfile(row,cutoff);
  if (!profile) return;
  const link=(title,url)=>{
    const a=tn("a",title);
    a.href=url;a.target="_blank";a.rel="noopener noreferrer";
    return a;
  };
  const panel=tn("details"), record=profile.annual;
  panel.id="issuer-business-profile";
  panel.append(tn("summary","Issuer profile · "+row.name+" · CIK "+profile.cik),
    tn("p",row.ticker+" · "+row.exchange+" · SIC "+(row.sic||"not reported")+
      " · report cutoff "+cutoff,"val-note"));
  if (record) {
    panel.append(tn("p",record.business),
      tn("p","10-K segments for year ended "+record.end+" · "+record.segments.join(" / ")),
      link("10-K Item 1 and segment notes · filed "+record.filed+" ↗",record.document),
      " · ",link(record.accession+" ↗",record.index));
    const q=profile.update;
    if (q) panel.append(tn("p","The 10-Q for "+q.end+" recasts earlier periods into "+
      q.segments.join(" / ")+". Compare segments on the same reporting basis."),
      link("10-Q segment change · filed "+q.filed+" ↗",q.document)," · ",link(q.accession+" ↗",q.index));
    for (const amendment of profile.amendments) {
      const note=tn("p","Check the original summary against ");
      note.append(link("10-K/A · "+amendment.filed+" · "+amendment.accession+" ↗",amendment.index));
      panel.append(note);
    }
    panel.append(tn("p","Summary of the cited filings. Amendment coverage is incomplete.","val-note"));
  } else {
    panel.append(tn("p","No reviewed business summary for this issuer at the cutoff. See Item 1 in its dated 10-K or the corresponding annual report.","val-note"));
  }
  panel.append(link("SEC issuer filings and amendments ↗",profile.register),
    tn("span"," · current EDGAR directory, outside this snapshot","val-note"));
  host.append(panel);
}

// Reviewed paraphrases of selected annual risk factors. Keep each filing
// separate even when the same subject appears in the following year.
function issuerRiskReceipts(records,cik,before,cutoff,topic="") {
  if(!Array.isArray(records) || !filingRowCik({cik}) || !terminalFilingDay(cutoff) ||
      !terminalFilingDay(before) || before>cutoff || !["","Infrastructure","Components"].includes(topic))
    throw Error("Check the issuer, topic and filing cutoff.");
  const id=String(cik).padStart(10,"0"),seen=new Set(),rows=[];
  const symbol={"0000789019":"msft","0000320193":"aapl"}[id];
  if(!symbol) return [];
  for(const record of records){
    if(record?.cik!==id) continue;
    const {accession,document,form,filed,end,items}=record;
    if(form!=="10-K" || !terminalFilingDay(filed) || !terminalFilingDay(end) ||
       filed<end || filed>=cutoff || typeof accession!=="string" ||
       !/^\d{10}-\d\d-\d{6}$/.test(accession) || !Number(accession.slice(0,10)) ||
       !Number(accession.slice(-6)) || accession.slice(11,13)!==filed.slice(2,4) ||
       document!==symbol+"-"+end.replaceAll("-","")+".htm" || seen.has(accession) ||
       !Array.isArray(items) || !items.length) throw Error("Invalid annual risk filing.");
    seen.add(accession);
    if(filed>=before) continue;
    const root="https://www.sec.gov/Archives/edgar/data/"+Number(id)+"/"+accession.replaceAll("-","")+"/";
    const topics=new Set();
    for(const item of items){
      if(!["Infrastructure","Components"].includes(item?.topic) || topics.has(item.topic) ||
         ![item.location,item.summary].every(text=>typeof text==="string" && text.trim() && text.length<=500))
        throw Error("Check the Item 1A source notes.");
      topics.add(item.topic);
      if(topic && item.topic!==topic) continue;
      rows.push({cik:id,accession,filed,end,topic:item.topic,location:item.location,summary:item.summary,
        url:root+document,index:root+accession+"-index.htm"});
    }
  }
  return rows.sort((a,b)=>b.end.localeCompare(a.end)||a.topic.localeCompare(b.topic));
}
function renderRiskReceipts(host,row,records,cutoff) {
  if(!filingRowCik(row) || !Array.isArray(records) ||
     !records.some(r=>r?.cik===String(row.cik).padStart(10,"0"))) return;
  const panel=tn("details"),bar=tn("div",undefined,"monitor-controls"),before=tn("input"),topic=tn("select");
  panel.id="issuer-risk-receipts";
  before.type="date";before.value=before.max=cutoff;
  before.setAttribute("aria-label","Risk filings before");
  topic.setAttribute("aria-label","Risk topic");
  topic.add(new Option("All selected topics",""));
  for(const name of ["Components","Infrastructure"]) topic.add(new Option(name,name));
  const label=tn("label","10-K filed before "),body=tn("div"),status=tn("p","","val-note");
  label.append(before);
  status.setAttribute("role","status");
  const print=tb("Print risk brief / PDF",()=>{
    if(print.disabled || !panel.isConnected) return;
    if(!printDecisionReport(body)) status.textContent="Print window blocked. Allow pop-ups to print the selected evidence.";
  });
  bar.append(label,topic,print);
  function update(){
    body.replaceChildren();print.disabled=true;status.textContent="";
    try {
      const rows=issuerRiskReceipts(records,row.cik,before.value,cutoff,topic.value);
      if(!rows.length) {status.textContent="No selected disclosure before this date.";return;}
      body.append(tn("h3",row.ticker+" · CIK "+rows[0].cik+" · 10-K Item 1A · Filed before "+before.value),
        tn("p","Selected annual disclosures, paraphrased. A missing topic can reflect limited coverage. "+
          "Check the full filing and subsequent amendments. These notes do not establish changes in severity.","val-note"));
      body.append(terminalTable(["Fiscal end","Topic","Find this phrase in Item 1A","Risk summary","Filed and accession"],
        rows.map(r=>{
          const evidence=tn("div");
          evidence.append(filedLink({url:r.url,tag:"10-K Item 1A",accession:r.accession},r.filed+" · 10-K ↗"),
            tn("br"),filedLink({...r,url:r.index,tag:"SEC index"},r.accession+" ↗"));
          return [r.end,r.topic,"“"+r.location+"”",r.summary,evidence];
        })));
      print.disabled=false;
    } catch(e){status.textContent=e.message;}
  }
  before.oninput=topic.onchange=update;
  panel.append(tn("summary","Risk factors · Annual Item 1A comparison"),bar,status,body);
  host.append(panel);update();
}

function renderTerminalSnapshot() {
  const host = $("terminal-snapshot");
  host.replaceChildren();
  const row = terminalState.selected;
  if (!row) {
    host.append(tn("p", "Choose a company above."));
    return;
  }
  host.append(
    tn("h2", row.ticker + " · Company snapshot"),
    tn(
      "p",
      "Financial period " +
        (row.period_end || "unavailable") +
        " · price date " +
        (terminalClose(row)?.as_of || "unavailable") +
        " · decision cutoff " +
        report.as_of,
      "val-note",
    ),
  );
  if (report.sec_issuers) {
    renderIssuerBusiness(host,row,report.as_of);
    renderRiskReceipts(host,row,report.issuer_risk_receipts,report.as_of);
  }
  const grid = tn("div", undefined, "health-grid");
  terminalFields.forEach(([key, label]) => {
    const card = tn("article", undefined, "health-card"),
      value = terminalMetric(row, key);
    card.append(
      tn("span", label),
      tn(
        "strong",
        Number.isFinite(value)
          ? key === "margin"
            ? value.toFixed(1) + "%"
            : key === "close"
              ? "$" + value.toFixed(2)
              : money(value)
          : report.sec_issuers && key==="market_cap" && currentSymbol(row) ? "See Market above" : "Unavailable",
      ),
    );
    grid.append(card);
  });
  host.append(grid);
  if (row.filing_date_conflict)
    host.append(tn("p","Conflicting SEC filing dates. Affected figures and new calculations are withheld. Saved rankings are historical.","val-note"));
  if (report.sec_issuers && negativeAnnualPayment(row.metrics)) {
    host.append(tn("p", "Annual FCF withheld. The SEC filing reports a negative PP&E payment (" +
      money(row.metrics.capex) + "). Review the signed amount in Cash. Saved rankings and raw downloads are unchanged.", "val-note"));
  }
  host.append(
    tn(
      "p",
      "Market cap: " +
        (row.market_cap_provenance?.estimated
          ? (datedTerminalCap(row)===null?"Estimate withheld":"SEC share-based estimate")
          : row.market_cap_usd
            ? "Published provider/input"
            : "Unavailable") +
        " · dated " +
        (row.market_cap_date || "unavailable") +
        ". SIC " +
        (row.sic || "unknown") +
        ". Annual figures are not LTM/NTM.",
      "val-note",
    ),
  );
  const actions = tn("div", undefined, "terminal-actions");
  actions.append(
    tb(isWatched(row) ? "Remove from watchlist" : "Add to watchlist", () => {
      toggleWatched(row);
      renderTerminalSnapshot();
    }),
    tb("Open financial models", () => {
      navigateWorkspace("models");
      openValuation(row);
    }),
    tb("Add to peer comparison", () => {
      if (
        !terminalState.comparison.includes(securityKey(row)) &&
        terminalState.comparison.length < 5
      )
        terminalState.comparison.push(securityKey(row));
      terminalTab("compare");
    }),
    tb("Load financial history", () => terminalLoadHistory(row)),
    tb("Print research brief", () => window.print()),
  );
  host.append(actions);
  const proofs = Object.entries(row.evidence || {}).map(([metric, proof]) => {
    const a = tn("a", proof.accession || "Unavailable");
    if (/^\d+$/.test(row.cik) && /^[0-9-]+$/.test(proof.accession || "")) {
      a.href =
        "https://www.sec.gov/Archives/edgar/data/" +
        Number(row.cik) +
        "/" +
        proof.accession.replaceAll("-", "") +
        "/";
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    return [metric, proof.tag, proof.filed, a];
  });
  const evidence = tn("details");
  evidence.append(
    tn("summary", "Reported financial sources"),
    terminalTable(["Metric", "Tag", "Filed", "Accession"], proofs),
  );
  host.append(evidence);
  host.append(
    terminalTable(
      ["Accounting check", "Status", "Difference"],
      (row.accounting_checks || []).map((c) => [
        c.name,
        c.status,
        c.difference === null ? "—" : fmt(c.difference),
      ]),
    ),
  );
  const headlines = newsSnapshot(report.news, report.as_of, Date.now());
  const news = headlines.items.filter(n=>n.tickers.includes(row.ticker)).slice(0, 8);
  const section = tn("section");
  section.append(tn("h3", "Company news"));
  if (!news.length)
    section.append(tn("p", headlines.status==="stale" ? "Stale news snapshot withheld." :
      headlines.status==="after_cutoff" ? "News retrieved after the report date is withheld." :
      "No ticker-tagged news in this published snapshot."));
  for (const item of news)
    section.append(newsReaderControl(item),
      tn("p", item.published_at_utc + " · " + item.publisher, "val-note"));
  host.append(section);
}
function alignChartHistory() {
  const primary=terminalState.chartReceipt, peer=terminalState.peerReceipt;
  const view=comparedFilings([primary,peer].filter(Boolean));
  terminalState.historyConflict=view.held;
  if (primary) {
    terminalState.history=terminalAnnualHistory(view.entries[0].packet.history,primary.issuer.cik);
    terminalState.historyRow=primary.issuer;
    refreshGraphitePlots();
  }
  terminalState.peerHistory=peer?terminalAnnualHistory(view.entries.at(-1).packet.history,peer.issuer.cik):null;
  if (primary) terminalFinancialChart();
  else if (terminalState.chartKind==="fundamental" && terminalState.chart) renderTerminalChart();
}

async function terminalLoadHistory(row) {
  const token = ++terminalState.request,
    status = $("terminal-chart-status");
  terminalTab("charts");
  status.textContent = "Loading reported annual history…";
  try {
    const data = await verifiedAnnualHistory(row);
    if (token !== terminalState.request) return;
    terminalState.chartReceipt={issuer:row,packet:originalAnnualPackets.get(data)||data};
    alignChartHistory();
  } catch (e) {
    if (token === terminalState.request) status.textContent = e.message;
  }
}
function terminalFinancialChart() {
  const metric = $("terminal-financial-metric").value;
  if (!terminalState.history) return;
  terminalState.chart = terminalState.history
    .filter((p) => Number.isFinite(p.values?.[metric]))
    .map((p) => ({ date: p.period_end, value: p.values[metric] }));
  terminalState.chartName =
    terminalState.historyRow.ticker + " · " + metric.replaceAll("_", " ");
  terminalState.chartUnit = "USD";
  terminalState.chartKind = "fundamental";
  renderTerminalChart();
}
function terminalChartData() {
  let points = terminalState.chart || [];
  const range = $("terminal-range").value;
  if (range !== "all" && points.length) {
    const end = Date.parse(points.at(-1).date);
    points = points.filter(
      (p) => end - Date.parse(p.date) <= Number(range) * 366 * 86400000,
    );
  }
  return TerminalMath.transform(points, $("terminal-transform").value);
}
function renderTerminalChart() {
  const host = $("terminal-chart");
  host.replaceChildren();
  const status = $("terminal-chart-status");
  try {
    const raw = TerminalMath.series(terminalState.chart || []);
    terminalState.chart = raw;
    const points = terminalChartData(),
      mode = $("terminal-transform").value,
      indicator = $("terminal-indicator").value,
      n = Number($("terminal-period").value);
    let extra = [];
    let peer = [];
    if (
      terminalState.chartKind === "fundamental" &&
      terminalState.peerHistory
    ) {
      if (mode !== "raw")
        throw Error(
          "Annual peer overlays require As reported so different fiscal year ends are not rebased as equal dates.",
        );
      const metric = $("terminal-financial-metric").value;
      peer = terminalState.peerHistory
        .filter((p) => Number.isFinite(p.values?.[metric]))
        .map((p) => ({ date: p.period_end, value: p.values[metric] }))
        .filter(
          (p) =>
            points.length &&
            p.date >= points[0].date &&
            p.date <= points.at(-1).date,
        );
    }
    if (indicator !== "none") {
      if (terminalState.chartKind !== "daily_price")
        throw Error(
          "Technical indicators require an imported daily positive-price series.",
        );
      if (mode !== "raw")
        throw Error("Choose As reported for technical indicators.");
      if (raw.some((p) => p.value <= 0))
        throw Error("Prices must be positive.");
      extra = TerminalMath.technical(raw, indicator, n).filter((p) =>
        points.some((x) => x.date === p.date),
      );
    }
    const valid = points.filter((p) => Number.isFinite(p.value));
    if (valid.length < 2)
      throw Error(
        "At least two valid observations are required for this view.",
      );
    const indicatorSeparate = ["rsi", "roc", "volatility", "macd"].includes(
      indicator,
    );
    host.append(
      tn("h3", terminalState.chartName),
      tn(
        "p",
        "Source: " +
          (terminalState.chartKind === "fundamental"
            ? "reported SEC annual history"
            : "user-imported CSV") +
          " · " +
          (mode === "raw" ? terminalState.chartUnit : "percent") +
          " · " +
          raw[0].date +
          " to " +
          raw.at(-1).date,
        "val-note",
      ),
    );
    function plot(lines, label) {
      const all = lines.flat().filter((p) => Number.isFinite(p.value));
      if (!all.length) return;
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 900 260");
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", label);
      let low = Math.min(...all.map((p) => p.value)),
        high = Math.max(...all.map((p) => p.value));
      if (low === high) {
        low -= 1;
        high += 1;
      }
      if (label === "RSI") {
        low = 0;
        high = 100;
      }
      const start = Date.parse(points[0].date),
        end = Date.parse(points.at(-1).date);
      const x = (d) =>
          65 + ((Date.parse(d) - start) / (end - start || 1)) * 810,
        y = (v) => 220 - ((v - low) / (high - low)) * 195;
      for (let i = 0; i <= 4; i++) {
        const v = low + ((high - low) * i) / 4,
          text = document.createElementNS(svg.namespaceURI, "text");
        text.setAttribute("x", "2");
        text.setAttribute("y", String(y(v)));
        text.setAttribute("fill", "currentColor");
        text.setAttribute("font-size", "11");
        text.textContent = new Intl.NumberFormat("en-US", {
          notation: "compact",
          maximumFractionDigits: 2,
        }).format(v);
        const grid = document.createElementNS(svg.namespaceURI, "line");
        grid.setAttribute("x1", "65");
        grid.setAttribute("x2", "875");
        grid.setAttribute("y1", String(y(v)));
        grid.setAttribute("y2", String(y(v)));
        grid.setAttribute("stroke", "#94a3b8");
        grid.setAttribute("stroke-opacity", "0.22");
        svg.append(grid, text);
      }
      lines.forEach((line, j) => {
        const path = document.createElementNS(svg.namespaceURI, "path");
        let draw = "",
          gap = true;
        line.forEach((p) => {
          if (!Number.isFinite(p.value)) {
            gap = true;
            return;
          }
          draw +=
            (gap ? "M" : "L") +
            x(p.date).toFixed(2) +
            "," +
            y(p.value).toFixed(2) +
            " ";
          gap = false;
        });
        path.setAttribute("d", draw);
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", j ? "#ca8a04" : "#0d9488");
        path.setAttribute("stroke-width", "2");
        svg.append(path);
      });
      host.append(
        svg,
        tn("p", points[0].date + " — " + points.at(-1).date, "val-note"),
      );
    }
    plot(
      indicatorSeparate ? [points] : [points, peer, extra],
      terminalState.chartName,
    );
    if (peer.length)
      host.append(
        tn(
          "p",
          "Teal: " +
            terminalState.chartName +
            " · Amber: " +
            terminalState.peerName +
            " (same metric / USD; fiscal dates preserved)",
          "val-note",
        ),
      );
    else if (
      terminalState.peerHistory &&
      terminalState.chartKind === "fundamental"
    )
      host.append(
        tn("p", "No peer observations overlap this chart range.", "val-note"),
      );
    if (terminalState.historyConflict && terminalState.chartKind==="fundamental")
      host.append(tn("p","Conflicting filing dates. Affected annual observations are withheld.","val-note"));
    const inspect = tn("label", "Inspect observation"),
      slider = tn("input"),
      value = tn("output");
    slider.type = "range";
    slider.min = "0";
    slider.max = String(points.length - 1);
    slider.value = String(points.length - 1);
    slider.setAttribute("aria-label", "Inspect chart observation");
    const inspectUpdate = () => {
      const p = points[Number(slider.value)];
      value.textContent =
        p.date +
        " · " +
        (Number.isFinite(p.value) ? p.value.toFixed(4) : "Unavailable");
      slider.setAttribute("aria-valuetext", value.textContent);
    };
    slider.oninput = inspectUpdate;
    inspectUpdate();
    inspect.append(slider, value);
    host.append(inspect);
    const stats = TerminalMath.statistics(points);
    if (stats)
      host.append(
        tn(
          "p",
          "Visible observations · mean " +
            stats.mean.toFixed(2) +
            " · median " +
            stats.median.toFixed(2) +
            " · low " +
            stats.low.toFixed(2) +
            " · high " +
            stats.high.toFixed(2) +
            " · population σ " +
            stats.std.toFixed(2),
          "val-note",
        ),
      );
    host.append(
      tb("Export chart SVG", () => {
        const panes = [...host.querySelectorAll("svg")],
          output = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "svg",
          );
        output.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        output.setAttribute("viewBox", "0 0 900 " + panes.length * 290);
        output.setAttribute("color", "#152538");
        output.setAttribute(
          "style",
          "background:white;font-family:Arial,sans-serif",
        );
        panes.forEach((pane, i) => {
          const copy = pane.cloneNode(true);
          copy.setAttribute("x", "0");
          copy.setAttribute("y", String(i * 290 + 25));
          copy.setAttribute("width", "900");
          copy.setAttribute("height", "260");
          const title = document.createElementNS(output.namespaceURI, "text");
          title.setAttribute("x", "65");
          title.setAttribute("y", String(i * 290 + 20));
          title.setAttribute("fill", "#152538");
          title.textContent = pane.getAttribute("aria-label");
          output.append(title, copy);
        });
        saveDownload(
          output.outerHTML,
          "yelsky-research-chart.svg",
          "image/svg+xml",
        );
      }),
    );
    if (indicatorSeparate) {
      host.append(tn("h4", indicator.toUpperCase() + " · separate scale"));
      plot([extra], indicator.toUpperCase());
    }
    const table = tn("details");
    table.append(tn("summary", "Show observations and export"));
    table.append(
      terminalTable(
        [
          "Date",
          mode === "raw" ? terminalState.chartUnit : "Change (%)",
          indicator !== "none" ? indicator.toUpperCase() : "",
        ],
        points.map((p) => [
          p.date,
          Number.isFinite(p.value) ? p.value.toFixed(4) : "Unavailable",
          extra.find((x) => x.date === p.date)?.value?.toFixed(4) || "—",
        ]),
      ),
    );
    table.append(
      tb("Download chart CSV", () =>
        terminalCSV(
          [
            ["date", "value", "indicator", "units"],
            ...points.map((p) => [
              p.date,
              p.value,
              extra.find((x) => x.date === p.date)?.value,
              mode === "raw" ? terminalState.chartUnit : "percent",
            ]),
          ],
          "yelsky-chart.csv",
        ),
      ),
    );
    host.append(table);
    status.textContent =
      valid.length +
      " observations · " +
      (terminalState.chartKind === "daily_price"
        ? "Indicators use observation counts; daily volatility assumes 252 sessions/year. Import split-adjusted prices for comparable history; this tool cannot certify adjustments."
        : "Annual data; no daily indicators or interpolated quarterly observations.") +
      " MACD uses 12/26 EMA; RSI uses Wilder smoothing. Historical charts are not projections.";
  } catch (e) {
    status.textContent = e.message;
  }
}
function terminalCheckRows(row, config, spec) {
  const tests = [];
  const add = (name, value, pass, missing = false) =>
    tests.push([
      name,
      value ?? "Unavailable",
      missing ? "Missing" : pass ? "Pass" : "Fail",
    ]);
  const source = row.screens?.[config.strategy];
  add(
    "Original " + config.strategy + " eligibility",
    source?.reason,
    Number.isFinite(source?.score),
    !source,
  );
  const score =
    config.weights && source
      ? weightedScenario(source, config.weights, spec.min_weight_coverage ?? 1)
      : source?.score;
  add(
    "Minimum score" + (config.weights ? " (custom weights)" : ""),
    score,
    Number.isFinite(score) && score >= config.minScore,
    !Number.isFinite(score),
  );
  for (const [key, label, bound, direction] of [
    ["revenue", "Revenue ($)", config.minRevenue, "min"],
    ["free_cash_flow", "FCF ($)", config.minFcf, "min"],
    [
      "margin",
      "Operating margin (%)",
      config.minMargin === null ? null : config.minMargin * 100,
      "min",
    ],
    ["close", "Minimum daily close ($)", config.minPrice, "min"],
    ["close", "Maximum daily close ($)", config.maxPrice, "max"],
  ]) {
    if (bound === null || bound === undefined) continue;
    const value = terminalMetric(row, key);
    add(
      label + " " + (direction === "min" ? "≥" : "≤") + " " + bound,
      value,
      Number.isFinite(value) &&
        (direction === "min" ? value >= bound : value <= bound),
      !Number.isFinite(value),
    );
  }
  if (config.maxLeverage !== null && config.maxLeverage !== undefined) {
    const v =
      row.metrics?.assets > 0 && Number.isFinite(row.metrics.liabilities)
        ? row.metrics.liabilities / row.metrics.assets
        : null;
    add(
      "Liabilities / assets ≤ " + config.maxLeverage,
      v,
      Number.isFinite(v) && v <= config.maxLeverage,
      !Number.isFinite(v),
    );
  }
  if (config.positiveFcf)
    add(
      "Positive FCF",
      row.metrics?.free_cash_flow,
      row.metrics?.free_cash_flow > 0,
      !Number.isFinite(row.metrics?.free_cash_flow),
    );
  if (config.positiveTrailingFcf)
    add(
      "Positive trailing FCF from matching interim filings",
      row.trailing?.status === "available" ? row.trailing.free_cash_flow : null,
      row.trailing?.status === "available" && row.trailing.free_cash_flow > 0,
      row.trailing?.status !== "available",
    );
  if (config.requirePrice)
    add(
      "Dated close available",
      terminalClose(row)?.close,
      !!terminalClose(row),
      !terminalClose(row),
    );
  if (config.query)
    add(
      "Company query",
      config.query,
      (row.ticker + " " + row.name)
        .toLowerCase()
        .includes(config.query.toLowerCase()),
    );
  if (config.sic) add("SIC prefix", row.sic, row.sic.startsWith(config.sic));
  if (config.excludeEstimatedCaps)
    add(
      "Exclude estimated market caps",
      row.market_cap_provenance?.estimated ? "Estimated" : "Not flagged",
      !row.market_cap_provenance?.estimated,
    );
  if (config.watchlist)
    add(
      "Watchlist membership",
      isWatched(row) ? "Saved" : "Not saved",
      isWatched(row),
    );
  for (const [key, bound] of Object.entries(config.indicators || {})) {
    const item = SELECTION_INDICATORS.find((x) => x[0] === key),
      v = row.selection?.values?.[key];
    add(
      (item?.[1] || key) + " " + bound,
      v,
      Number.isFinite(v) && (item[2] === "min" ? v >= bound : v <= bound),
      !Number.isFinite(v),
    );
  }
  const scoped = config.watchlist && !isWatched(row) ? [] : [row],
    result = localScan(scoped, { ...config, limit: 1 }, spec);
  return { tests, pass: result.totalMatches === 1 };
}
function renderTerminalCheck() {
  const host = $("terminal-check");
  host.replaceChildren();
  const row = terminalState.selected;
  if (!row) {
    host.append(
      tn(
        "p",
        "Choose a company to check against the current Scan builder criteria.",
      ),
    );
    return;
  }
  try {
    const config = scanConfig(),
      spec = report.screen_configs?.[config.strategy];
    if (!spec) throw Error("Selected scan strategy is unavailable.");
    const result = terminalCheckRows(row, config, spec);
    host.append(
      tn(
        "h3",
        row.ticker +
          " · " +
          (result.pass ? "Pass" : "Does not pass") +
          " current scan",
      ),
      tn(
        "p",
        "Uses the current Scan builder settings, not a new market-data request. All selected criteria are inspected; exclusions in the scan show the first rejection only. Custom-weight verdict uses the scan engine.",
        "val-note",
      ),
      terminalTable(["Criterion", "Observed value", "Status"], result.tests),
    );
  } catch (e) {
    host.append(tn("p", e.message));
  }
}
function renderTerminalCompare() {
  const host = $("terminal-compare-table");
  host.replaceChildren();
  const rows = terminalState.comparison
    .map((key) => report.rows.find((r) => securityKey(r) === key))
    .filter(Boolean);
  const heads = ["Metric", ...rows.map((r) => r.ticker + " / " + r.exchange)];
  const body = [
    ["Financial period", ...rows.map((r) => r.period_end)],
    ["Price date", ...rows.map((r) => terminalClose(r)?.as_of)],
    ["Market-cap date", ...rows.map((r) => r.market_cap_date)],
    ...terminalFields.map(([key, label]) => [
      label,
      ...rows.map((r) => {
        const v = terminalMetric(r, key);
        return Number.isFinite(v)
          ? key === "margin"
            ? v.toFixed(2)
            : fmt(v)
          : "Unavailable";
      }),
    ]),
    [
      "Cap basis",
      ...rows.map((r) =>
        r.market_cap_provenance?.estimated
          ? (datedTerminalCap(r)===null?"Estimate withheld":"Estimated")
          : r.market_cap_usd
            ? "Provider/input"
            : "Unavailable",
      ),
    ],
  ];
  host.append(
    terminalTable(heads, body),
    tb("Download comparison CSV", () =>
      terminalCSV([heads, ...body], "yelsky-peer-comparison.csv"),
    ),
  );
  const remove = tn("div", undefined, "terminal-actions");
  rows.forEach((r) =>
    remove.append(
      tb("Remove " + r.ticker, () => {
        terminalState.comparison = terminalState.comparison.filter(
          (k) => k !== securityKey(r),
        );
        renderTerminalCompare();
      }),
    ),
  );
  host.append(
    remove,
    tn(
      "p",
      "Manually selected peers, maximum five. Different fiscal periods and accounting bases may not be comparable. Missing estimates and forward multiples are not inferred.",
      "val-note",
    ),
  );
}
// A matched historical sample may predate the chart. Never attach the old
// coefficient to a newer endpoint without a common final return interval.
function matchedEndCorrelation(a,b) {
  if(a.length<2 || b.length<2 || a.at(-1).date!==b.at(-1).date ||
      a.at(-2).date!==b.at(-2).date) return null;
  const result=TerminalMath.returnCorrelation(a,b);
  return result?{...result,end:a.at(-1).date}:null;
}
function portfolioReturnHistory(saved,cutoff) {
  if(!terminalFilingDay(cutoff) || !["split","total_return"].includes(saved?.adjustment) ||
     typeof saved.source!=="string" || !saved.source.trim() ||
     !Array.isArray(saved.points) || saved.points.length>10000 ||
     saved.points.some(p=>!terminalFilingDay(p?.date) || !(p.value>0) || !Number.isFinite(p.value))) return null;
  try {
    const points=TerminalMath.series(saved.points).filter(p=>p.date<cutoff);
    if(points.length<31) return null;
    return {source:saved.source.trim(),adjustment:saved.adjustment,points};
  } catch { return null; }
}
function portfolioPair(a,b) {
  if(!a || !b || a.adjustment!==b.adjustment) return null;
  return matchedEndCorrelation(a.points,b.points);
}

function renderTerminalPortfolio() {
  const host = $("terminal-portfolio-table");
  host.replaceChildren();
  try {
    const trades = terminalStore("ledger", []),
      quotes = new Map(
        report.rows.map((r) => [securityKey(r), r.market_price]),
      ),
      book = TerminalMath.ledger(trades, quotes);
    host.append(
      tn(
        "h3",
        "Paper cash " +
          money(book.cash) +
          " · " +
          (book.equity === null
            ? "Total unavailable: missing prices"
            : "Marked equity " + money(book.equity)),
      ),
      tn(
        "p",
        "Manual simulated transactions; no brokerage orders. Marks use each security’s published EOD date. Average-cost basis includes fees; returns, FX, splits and dividends are not automatically reconciled.",
        "val-note",
      ),
    );
    if (Number.isFinite(book.equity) && book.equity > 0) {
      const priced = book.positions.filter(position => Number.isFinite(position.value) && position.value > 0);
      const holdingsValue = priced.reduce((sum, position) => sum + position.value, 0);
      const groups = new Map();
      for (const position of priced) {
        const issuer = report.rows.find(row => securityKey(row) === position.key);
        const sector = issuer?.sic?.slice(0, 2) || "Unknown";
        groups.set(sector, (groups.get(sector) || 0) + position.value);
      }
      const largest = priced.reduce((best, position) => position.value > (best?.value || 0) ? position : best, null);
      const section = tn("section", undefined, "health-section");
      section.append(tn("h3", "Portfolio concentration"),
        tn("p", "Positions marked " + money(holdingsValue) +
          " · largest issuer " + (largest?.key || "unavailable") +
          " · " + (largest ? (largest.value / book.equity * 100).toFixed(1) : "—") + "% of marked equity", "val-note"),
        terminalTable(["SIC group", "Marked value ($)", "Share of marked equity"],
          [...groups].sort((a, b) => b[1] - a[1]).map(([sector, value]) =>
            [sector, value, (value / book.equity * 100).toFixed(1) + "%"])));
      if (largest && largest.value / book.equity > .25)
        section.append(tn("p", "The largest issuer exceeds 25% of marked equity. Review your own concentration limit.", "val-alert"));
      let scenarioValue = 0, scenarioMarked = 0, scenarioCount = 0;
      for (const position of priced) {
        let notes = [];
        try { notes = JSON.parse(localStorage.getItem("yelsky.brain.notes." + position.key) || "[]"); }
        catch { /* Ignore invalid local research records. */ }
        if (!Array.isArray(notes)) continue;
        const withBear = notes.slice().reverse().find(note =>
          Number.isFinite(note.evaluation?.assumptions?.bear) &&
          note.evaluation.assumptions.bear >= 0);
        if (!withBear) continue;
        scenarioValue += position.quantity * withBear.evaluation.assumptions.bear;
        scenarioMarked += position.value;
        scenarioCount++;
      }
      section.append(tn("p", scenarioCount ?
        "Analyst bear scenarios cover " + scenarioCount + " of " + priced.length +
        " marked positions · current value " + money(scenarioMarked) +
        " · scenario value " + money(scenarioValue) +
        " · difference " + money(scenarioValue - scenarioMarked) +
        ". Scenarios use saved values per share and may be stale." :
        "No saved per-share bear scenarios cover marked positions. Save an evaluated Brain decision to compare downside.", "val-note"));
      const histories = priced.slice().sort((a, b) => b.value - a.value).slice(0, 10).map(position => {
        try {
          const history = JSON.parse(localStorage.getItem("yelsky.price-history.v1." + position.key) || "null");
          return [position.key,portfolioReturnHistory(history,report.as_of)];
        } catch { return [position.key, null]; }
      }).filter(([, history]) => history);
      const pairs = [];
      for (let first = 0; first < histories.length; first++)
        for (let second = first + 1; second < histories.length; second++) {
          const a=histories[first][1], b=histories[second][1], result=portfolioPair(a,b);
          if (result) pairs.push([histories[first][0], histories[second][0],
            result.value.toFixed(2), result.observations,result.end,
            a.adjustment==="split"?"Split adjusted":"Total return",a.source,b.source]);
        }
      if (pairs.length) section.append(tn("h4", "Matched log-return correlations"),
        terminalTable(["Position A", "Position B", "Correlation", "Paired intervals","Through","Basis","Source A","Source B"], pairs));
      section.append(tn("p", "Saved USD histories before "+report.as_of+". Each pair needs 30 returns with matching dates, including the last interval, and the same declared adjustment method. Only the ten largest marked positions are considered. Check the historical end date. Missing sessions can make intervals longer than one day.", "val-note"));
      const liquidity = priced.map(position => {
        const quote = quotes.get(position.key);
        const dailyDollars = Number.isFinite(quote?.volume_shares) && quote.volume_shares > 0 &&
          Number.isFinite(quote.close) ? quote.volume_shares * quote.close : null;
        return dailyDollars ? [position.key, quote.as_of, money(dailyDollars),
          (100 * position.value / dailyDollars).toFixed(2) + "%"] : null;
      }).filter(Boolean).slice(0, 10);
      if (liquidity.length) section.append(tn("h4", "One-session liquidity observations"),
        terminalTable(["Position", "Observation date", "Reported dollar turnover", "Paper position / turnover"], liquidity));
      section.append(tn("p", "Uses dated published closes and current SIC labels. One session’s share volume × close is an approximate dollar turnover, not normal liquidity or executable capacity. Beta, currency exposure and drawdown still need verified history and position data.", "val-note"));
      host.append(section);
    }
    host.append(
      terminalTable(
        [
          "Security",
          "Quantity",
          "Cost ($)",
          "Close ($)",
          "Mark date",
          "Value ($)",
          "Unrealized ($)",
          "Realized ($)",
        ],
        book.positions.map((p) => [
          p.key,
          p.quantity,
          p.cost,
          p.price,
          p.priceDate,
          p.value,
          p.unrealized,
          p.realized,
        ]),
      ),
    );
    host.append(
      tb("Export paper transactions", () =>
        terminalCSV(
          [
            ["time", "security", "side", "quantity", "price", "fee"],
            ...trades.map((t) => [
              t.time,
              t.key,
              t.side,
              t.quantity,
              t.price,
              t.fee,
            ]),
          ],
          "yelsky-paper-ledger.csv",
        ),
      ),
    );
    host.append(
      terminalTable(
        [
          "Recorded time",
          "Security",
          "Side",
          "Quantity",
          "Price/amount ($)",
          "Fee ($)",
        ],
        trades
          .slice(-50)
          .reverse()
          .map((t) => [t.time, t.key, t.side, t.quantity, t.price, t.fee]),
      ),
    );
  } catch (e) {
    host.append(tn("p", "Ledger needs review: " + e.message));
  }
}
function terminalAddTrade(event) {
  event.preventDefault();
  try {
    const side = $("terminal-trade-side").value,
      key = $("terminal-trade-security").value,
      price = Number($("terminal-trade-price").value),
      quantity = Number($("terminal-trade-quantity").value),
      fee = Number($("terminal-trade-fee").value);
    const rows = terminalStore("ledger", []);
    if (rows.length >= 2000)
      throw Error("Export the ledger; the 2,000-entry limit was reached.");
    const trade = {
      side,
      key,
      price,
      quantity,
      fee,
      time: new Date().toISOString(),
    };
    TerminalMath.ledger([...rows, trade], new Map());
    terminalSave("ledger", [...rows, trade]);
    $("terminal-trade-status").textContent = "Paper transaction recorded.";
    renderTerminalPortfolio();
  } catch (e) {
    $("terminal-trade-status").textContent = e.message;
  }
}
// Opt-in lives only in this tab. Do not send an issuer, condition or price to
// the OS, or start any background monitor when the panel is closed.
let terminalNoticesOn = false;
function terminalPriceRule(rule, rows, cutoff) {
  const valid = d => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;
  if (!rule || typeof rule.key !== "string" || !rule.key.trim() ||
      !["above","below"].includes(rule.direction) || !Number.isFinite(rule.level) || rule.level <= 0 ||
      (rule.enabled!==undefined && typeof rule.enabled!=="boolean"))
    return {message:"Invalid rule"};
  const candidates = (Array.isArray(rows)?rows:[]).filter(r => r && securityKey(r) === rule.key);
  if (candidates.length !== 1) return {message:candidates.length ? "Ambiguous security" : "Security unavailable"};
  const row = candidates[0], price = row.market_price;
  if (rule.enabled===false) return {row,message:"Rule paused"};
  if (!price || !Number.isFinite(price.close) || price.close <= 0 ||
      (price.ticker!=null && price.ticker!==row.ticker) ||
      (price.symbol!=null && price.symbol!==row.ticker) ||
      (price.exchange!=null && price.exchange!==row.exchange) ||
      (price.cik!=null && ((typeof price.cik!=="string" && !Number.isSafeInteger(price.cik)) ||
        !/^\d{1,10}$/.test(price.cik) || Number(price.cik)!==Number(row.cik))) ||
      !valid(cutoff) || !valid(price.as_of) || price.as_of >= cutoff ||
      Date.parse(cutoff)-Date.parse(price.as_of) > 7*86400000 ||
      typeof price.source !== "string" || !price.source.trim() ||
      price.currency !== "USD" || price.adjustment_policy !== "unadjusted")
    return {row,message:"Price unavailable · check date, currency and source"};
  const hit = rule.direction === "above" ? price.close > rule.level : price.close < rule.level;
  const message = (hit ? "Threshold met" : "Threshold not met") +
    " · unadjusted USD close $" + price.close + " · " + price.as_of + " · " + price.source;
  return {row,message,match:hit ? JSON.stringify([rule.key,rule.direction,rule.level,
    price.as_of,price.close,price.source]) : null};
}

function terminalPriceNotices(host, matches, rules) {
  const state = tn("p", "", "val-note");
  state.setAttribute("role","status");
  const capable = window.isSecureContext && typeof window.Notification === "function" &&
    navigator.locks?.request && window.crypto?.subtle;
  const enabled = () => capable && Notification.permission === "granted" && terminalNoticesOn;
  const visible = () => host.contains(state) && terminalState.tab === "alerts" && host.getClientRects().length>0;
  const active = () => enabled() && visible();
  const toggle = tb("", async () => {
    if (terminalNoticesOn) {
      terminalNoticesOn = false;
      renderTerminalAlerts();
      return;
    }
    toggle.disabled = true;
    try {
      const permission = Notification.permission === "default"
        ? await Notification.requestPermission() : Notification.permission;
      if (!visible()) return;
      terminalNoticesOn = permission === "granted";
      renderTerminalAlerts();
    } catch {
      state.textContent = "Desktop permission unavailable. Rules remain visible here.";
      toggle.disabled = false;
    }
  });
  if (!capable || Notification.permission !== "granted") terminalNoticesOn = false;
  toggle.textContent = enabled() ? "Turn off desktop notices" : "Enable notices for this tab";
  toggle.disabled = !capable || Notification.permission === "denied";
  host.append(toggle,state);
  state.textContent = !capable ? "Desktop notices unavailable in this browser." :
    toggle.disabled ? "Desktop notices blocked by browser settings. Rules remain visible here." :
    !enabled() ? "Optional generic desktop notice when this panel checks a matching close. Off after reload." :
    "Notices on for this tab · no matching rules.";
  if (!enabled() || !matches.length) return;

  const key = "yelsky.terminal.noticeReceipts";
  state.textContent = "Checking prior notices…";
  async function deliver() {
    const digests = await Promise.all([...new Set(matches)].map(async match => {
      const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(match));
      return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,"0")).join("");
    }));
    await navigator.locks.request(key, () => {
      if (!active()) return;
      if (JSON.stringify(terminalStore("alerts",null)) !== JSON.stringify(rules)) {
        state.textContent = "Saved rules changed. Reopen Price rules to check them.";
        return;
      }
      // Quotes or the report day can change while hashing or waiting behind
      // another tab. Never consume a receipt for an out-of-date match.
      const current=rules.map(rule=>terminalPriceRule(rule,report.rows,report.as_of).match).filter(Boolean);
      if (current.length!==matches.length || current.some((match,i)=>match!==matches[i])) {
        state.textContent = "Snapshot changed. Reopen Price rules to check current closes.";
        return;
      }
      const previous = localStorage.getItem(key);
      const seen = previous === null ? [] : JSON.parse(previous);
      if (!Array.isArray(seen) || seen.length>500 || !seen.every(s => typeof s==="string" && /^[a-f0-9]{64}$/.test(s)))
        throw Error("Invalid receipts");
      const fresh = digests.filter(s => !seen.includes(s));
      if (!fresh.length) {
        state.textContent = "Notices on · already checked these matching closes.";
        return;
      }
      // Refresh the recency of the whole active set so adding one match
      // cannot evict another active match and trigger a duplicate next time.
      const activeIds=new Set(digests);
      const next=JSON.stringify([...seen.filter(id=>!activeIds.has(id)),...activeIds].slice(-500));
      localStorage.setItem(key,next);
      try {
        new Notification("YELSKY", {body:"A snapshot rule matched. Open Price rules to review."});
        state.textContent = "Desktop notice requested · no background monitoring.";
      } catch (error) {
        if(localStorage.getItem(key)===next){
          if(previous===null) localStorage.removeItem(key);
          else localStorage.setItem(key,previous);
        }
        throw error;
      }
    });
  }
  return deliver().catch(() => {
    state.textContent = "Desktop notice unavailable. Check permission and browser storage. Rules remain visible here.";
  });
}
function readPriceRules() {
  try {
    const raw=localStorage.getItem("yelsky.terminal.alerts");
    const list=raw===null?[]:JSON.parse(raw);
    if (Array.isArray(list) && list.length<=100) return {raw,list};
  } catch {}
  return null;
}
function priceRuleChange(snapshot,rule,rows,cutoff) {
  if (!snapshot || !Array.isArray(snapshot.list)) return {error:"Saved price rules are unreadable."};
  const {list}=snapshot;
  const result=terminalPriceRule(rule, rows, cutoff);
  if (!result.row || rule.enabled===false) return {error:"Choose a unique listed security, a condition and a positive price."};
  if (list.some(a=>a?.key===rule.key && a.direction===rule.direction && a.level===rule.level))
    return {error:"Rule already saved. Check whether the existing rule is paused."};
  if (list.length>=100) return {error:"Price rule limit reached. Remove a rule before adding another."};
  return {next:[...list,{key:rule.key,direction:rule.direction,level:rule.level}]};
}
function savePriceRules(snapshot,next) {
  // Do not erase an unreadable or concurrently edited list.
  const current=readPriceRules();
  if (!snapshot || !current) return "Saved price rules are unreadable. No change saved.";
  if (snapshot.raw!==current.raw) return "Saved rules changed. Review the refreshed list before trying again.";
  if (!Array.isArray(next) || next.length>100) return "Invalid price rule list.";
  try {
    terminalSave("alerts",next);
    return "";
  } catch {
    return "Could not save price rules. Check available browser storage.";
  }
}
function renderTerminalAlerts(notice="") {
  const host = $("terminal-alert-list");
  host.replaceChildren();
  if (typeof notice==="string" && notice) {
    const status=tn("p",notice,"val-note");
    status.setAttribute("role","status");
    host.append(status);
  }
  const snapshot = readPriceRules();
  if (!snapshot) {
    host.append(tn("p","Saved price rules are unreadable."));
    return;
  }
  const alerts=snapshot.list;
  const results = alerts.map(a => terminalPriceRule(a,report.rows,report.as_of));
  terminalPriceNotices(host, results.map(r=>r.match).filter(Boolean), alerts);
  if (!alerts.length) host.append(tn("p", "No price rules saved."));
  alerts.forEach((a, i) => {
    const {row,message} = results[i];
    const line = tn("div", undefined, "health-section");
    const valid=message!=="Invalid rule";
    line.append(
      tn("strong", !valid ? "Invalid rule" :
        (row?.ticker || a.key) + " " + a.direction + " $" + a.level),
      tn("p", message));
    if (valid) line.append(tb(a.enabled===false?"Resume rule":"Pause rule",()=>{
      const next=alerts.map((rule,j)=>j===i?{...rule,enabled:rule.enabled===false}:rule);
      renderTerminalAlerts(savePriceRules(snapshot,next));
    }));
    line.append(tb("Remove rule", () => {
      renderTerminalAlerts(savePriceRules(snapshot,alerts.filter((_,j)=>j!==i)));
    }));
    host.append(line);
  });
}
function renderTerminalIdeas() {
  const host = $("terminal-idea-list");
  host.replaceChildren();
  const ideas = terminalStore("ideas", []);
  if (!ideas.length) host.append(tn("p", "No ideas saved. Record one before the event so the original thesis stays visible."));
  const actions = tn("div", undefined, "terminal-actions");
  actions.append(tb("Export idea journal CSV", () => terminalCSV(
    [["saved_at_utc", "snapshot_id", "decision_cutoff", "ticker", "event", "event_date", "review_date", "decision", "baseline", "thesis", "scenarios", "trigger"],
     ...ideas.map(i => [i.saved_at_utc, i.snapshot_id, i.decision_cutoff, i.ticker, i.event, i.event_date, i.review_date, i.decision, i.baseline, i.thesis, i.scenarios, i.trigger])],
    "yelsky-idea-journal.csv")));
  host.append(actions);
  ideas.slice().reverse().forEach((idea) => {
    const item = tn("details", undefined, "health-section");
    item.append(tn("summary", `${idea.ticker} · ${idea.decision.replaceAll("_", " ")} · ${idea.event} · saved ${idea.saved_at_utc}`));
    for (const [label, value] of [["Event date", idea.event_date || "Unknown"], ["Review date", idea.review_date], ["Snapshot", idea.snapshot_id], ["Decision cutoff", idea.decision_cutoff], ["Baseline", idea.baseline], ["Thesis / sources", idea.thesis], ["Bull / base / bear", idea.scenarios], ["Invalidation / trigger", idea.trigger]])
      item.append(line(label, value || "Unavailable"));
    host.append(item);
  });
}
function clearTerminalPeer() {
  terminalState.peerRequest++;
  terminalState.peerHistory=null;
  terminalState.peerReceipt=null;
  terminalState.historyConflict=false;
  terminalState.peerName="";
  const peer=$("terminal-chart-peer");
  if (peer) peer.value="";
}

async function changeTerminalPeer(e) {
  const select=e.target, key=select.value, issuer=terminalState.selected;
  const token=++terminalState.peerRequest;
  const current=()=>token===terminalState.peerRequest && issuer===terminalState.selected && key===select.value;
  terminalState.peerHistory=null;
  terminalState.peerReceipt=null;
  terminalState.historyConflict=false;
  terminalState.peerName="";
  // Clearing the peer restores the primary receipts, even on a failed load.
  alignChartHistory();
  if (!key) return;
  const row=report.rows.find(r=>securityKey(r)===key);
  try {
    if (!row) throw Error("Choose a peer from this report.");
    const data=await verifiedAnnualHistory(row);
    if (!current()) return;
    terminalState.peerReceipt={issuer:row,packet:originalAnnualPackets.get(data)||data};
    terminalState.peerName=row.ticker;
    alignChartHistory();
  } catch (err) {
    if (!current()) return;
    clearTerminalPeer();
    $("terminal-chart-status").textContent=err.message;
  }
}

async function importTerminalChart(e) {
  const file=e.target.files[0];
  if (!file) return;
  const token=++terminalState.request;
  const unit=$("terminal-import-unit").value, kind=$("terminal-import-kind").value;
  try {
    if (file.size>2*1024*1024) throw Error("CSV must be smaller than 2 MB.");
    const input=await file.text();
    if (token!==terminalState.request) return;
    const points=TerminalMath.csv(input);
    clearTerminalPeer();
    terminalState.history=terminalState.historyRow=null;
    terminalState.chartReceipt=null;
    terminalState.chart=points;
    terminalState.chartName=file.name;
    terminalState.chartUnit=unit;
    terminalState.chartKind=kind;
    $("terminal-transform").value="raw";
    $("terminal-indicator").value="none";
    renderTerminalChart();
  } catch (err) {
    if (token===terminalState.request) $("terminal-chart-status").textContent=err.message;
  }
}

function initTerminal() {
  initDisclosurePairs();
  initInvestmentJournal();
  $("terminal-search").placeholder="Ticker, name, exchange, SIC, CIK or ticker@venue";
  renderTerminalSearch();
  $("terminal-search").oninput = () => {
    renderTerminalSearch();
    $("terminal-search-results").parentElement.open = true;
  };
  document
    .querySelectorAll("[data-terminal-tab]")
    .forEach((b) => (b.onclick = () => terminalTab(b.dataset.terminalTab)));
  $("terminal-check-button").onclick = renderTerminalCheck;
  terminalSecurityOptions($("terminal-chart-peer"));
  terminalSecurityOptions($("terminal-peer"));
  terminalSecurityOptions($("terminal-trade-security"));
  terminalSecurityOptions($("terminal-alert-security"));
  terminalSecurityOptions($("terminal-idea-security"));
  $("terminal-chart-peer").onchange = changeTerminalPeer;
  $("terminal-peer-add").onclick = () => {
    const key = $("terminal-peer").value;
    if (
      !terminalState.comparison.includes(key) &&
      terminalState.comparison.length < 5
    )
      terminalState.comparison.push(key);
    renderTerminalCompare();
  };
  for (const id of [
    "terminal-range",
    "terminal-transform",
    "terminal-indicator",
    "terminal-period",
  ])
    $(id).onchange = renderTerminalChart;
  $("terminal-financial-metric").onchange = terminalFinancialChart;
  $("terminal-import").onchange = importTerminalChart;
  $("terminal-save-chart").onclick = () => {
    const name = $("terminal-template-name").value.trim().slice(0, 60);
    if (!name || ["__proto__", "constructor", "prototype"].includes(name))
      return;
    const templates = terminalStore("templates", {});
    templates[name] = {
      range: $("terminal-range").value,
      transform: $("terminal-transform").value,
      indicator: $("terminal-indicator").value,
      period: $("terminal-period").value,
    };
    terminalSave("templates", templates);
    terminalTemplateOptions();
  };
  function terminalTemplateOptions() {
    const select = $("terminal-templates");
    select.replaceChildren(tn("option", "Choose a chart template"));
    select.firstChild.value = "";
    Object.keys(terminalStore("templates", {}))
      .slice(0, 30)
      .forEach((name) => {
        const o = tn("option", name);
        o.value = name;
        select.append(o);
      });
  }
  terminalTemplateOptions();
  $("terminal-templates").onchange = (e) => {
    const t = terminalStore("templates", {})[e.target.value];
    if (t) {
      for (const k of ["range", "transform", "indicator", "period"])
        $("terminal-" + k).value = t[k];
      renderTerminalChart();
    }
  };
  $("terminal-delete-chart").onclick = () => {
    const all = terminalStore("templates", {});
    delete all[$("terminal-templates").value];
    terminalSave("templates", all);
    terminalTemplateOptions();
  };
  $("terminal-trade-form").onsubmit = terminalAddTrade;
  $("terminal-idea-form").onsubmit = (e) => {
    e.preventDefault();
    try {
      const ideas = terminalStore("ideas", []);
      if (ideas.length >= 500) throw Error("Export the idea journal; the 500-entry limit was reached.");
      const key = $("terminal-idea-security").value;
      const row = report.rows.find(r => securityKey(r) === key);
      if (!row) throw Error("Choose a published company.");
      const value = id => $("terminal-idea-" + id).value.trim();
      const review = value("review"), eventDate = value("date");
      if (!review || Number.isNaN(Date.parse(review)) || eventDate && Number.isNaN(Date.parse(eventDate))) throw Error("Enter valid event and review dates.");
      const idea = {key, ticker: row.ticker, snapshot_id: report.snapshot_id,
        decision_cutoff: report.as_of, saved_at_utc: new Date().toISOString(),
        event: value("event"), event_date: eventDate, review_date: review,
        decision: value("decision"), baseline: value("baseline"), thesis: value("thesis"),
        scenarios: value("scenarios"), trigger: value("trigger")};
      if (["event", "baseline", "thesis", "scenarios", "trigger"].some(k => !idea[k])) throw Error("Complete the thesis, scenarios and revisit trigger.");
      terminalSave("ideas", [...ideas, idea]);
      $("terminal-idea-status").textContent = "Idea saved with snapshot and timestamp. No paper trade was created.";
      renderTerminalIdeas();
    } catch (error) { $("terminal-idea-status").textContent = error.message; }
  };
  $("terminal-alert-form").onsubmit = (e) => {
    e.preventDefault();
    const rule={key:$("terminal-alert-security").value,direction:$("terminal-alert-direction").value,
      level:Number($("terminal-alert-level").value)};
    const snapshot=readPriceRules();
    const change=priceRuleChange(snapshot,rule,report.rows,report.as_of);
    renderTerminalAlerts(change.error||savePriceRules(snapshot,change.next));
  };
  $("terminal-command-open").onclick = () => {
    const d = $("terminal-command");
    // Never append a new keyboard request to the previous mode's query.
    $("terminal-command-query").value = "";
    d.showModal();
    $("terminal-command-query").focus();
    renderTerminalCommands();
  };
  $("terminal-command-query").oninput = () => renderTerminalCommands();
  $("terminal-command-query").addEventListener("keydown", event => {
    if (terminalShell || event.isComposing || event.defaultPrevented) return;
    const hits=$("terminal-command-results").querySelectorAll("button");
    if (!hits.length) return;
    if (event.key==="Enter" && event.target.value.trim() && hits.length===1) {
      event.preventDefault();
      hits[0].click();
    } else if (event.key==="ArrowDown" || event.key==="ArrowUp") {
      event.preventDefault();
      hits[event.key==="ArrowDown"?0:hits.length-1].focus();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (!e.isComposing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      $("terminal-command-open").click();
    }
  });
  initTerminalSettings();
  initTerminalViews();
  terminalTab("snapshot");
}
function renderTerminalCommands(start=0) {
  if (terminalShell) return terminalShell.commands();
  const q=$("terminal-command-query").value.trim().toLowerCase();
  const host=$("terminal-command-results");
  host.replaceChildren();
  function visit(route,listing) {
    $("terminal-command").close();
    if ($("overlay")?.classList.contains("open")) $("close").click();
    if ($("gp")?.classList.contains("expanded")) $("gp-expand").click();
    navigateWorkspace(route);
    if(listing) {
      terminalSelect(listing);
      terminalTab("snapshot");
    }
    $("main-content").focus({preventScroll:true});
  }
  if(!start) for (const [name,label] of Object.entries(viewNames)) {
    if(label.toLowerCase().includes(q)) host.append(tb(label,()=>visit(name)));
  }
  const rows=terminalListingRows(report.rows,q);
  const note=tn("p","","val-note");
  note.setAttribute("role","status");
  const pages=rows.length>12;
  if(q && !rows.length && !host.children.length) note.textContent="No matching workspace or published company.";
  else if(pages) note.textContent="Listings "+(start+1)+"–"+Math.min(rows.length,start+12)+" of "+rows.length;
  else if(rows.length>1) note.textContent=rows.length+" listings · Choose a security.";
  if(note.textContent) host.append(note);
  terminalListingPage(host,rows,start,12,r=>visit("terminal",r),renderTerminalCommands);
}
function initTerminalViews() {
  const host = $("terminal-views"),
    columns = [
      "Company",
      "Exchange",
      "SIC",
      "Revenue",
      "Free cash flow",
      "Daily close",
      "Score",
      "Coverage",
    ];
  let saved = terminalStore(
    "columns",
    columns.map(() => true),
  );
  if (!Array.isArray(saved)) saved = columns.map(() => true);
  columns.forEach((name, i) => {
    const label = tn("label"),
      input = tn("input");
    input.type = "checkbox";
    input.checked = saved[i] !== false || i === 0;
    input.disabled = i === 0;
    input.onchange = () => {
      saved[i] = input.checked;
      terminalSave("columns", saved);
      apply();
    };
    label.append(input, document.createTextNode(name));
    host.append(label);
  });
  function apply() {
    document
      .querySelectorAll(".universe-table tr")
      .forEach((tr) =>
        [...tr.children].forEach(
          (c, i) => (c.hidden = i > 0 && saved[i] === false),
        ),
      );
  }
  const controls = tn("div", undefined, "terminal-actions"),
    name = tn("input"),
    select = tn("select");
  name.placeholder = "Table view name";
  name.maxLength = 60;
  name.setAttribute("aria-label", "Table view name");
  select.setAttribute("aria-label", "Saved table views");
  function refreshViews() {
    select.replaceChildren(tn("option", "Choose a table view"));
    select.firstChild.value = "";
    Object.keys(terminalStore("tableViews", {}))
      .slice(0, 30)
      .forEach((key) => {
        const o = tn("option", key);
        o.value = key;
        select.append(o);
      });
  }
  refreshViews();
  select.onchange = () => {
    const v = terminalStore("tableViews", {})[select.value];
    if (!Array.isArray(v)) return;
    saved = v.slice(0, 8);
    [...host.querySelectorAll("input[type=checkbox]")].forEach(
      (input, i) => (input.checked = i === 0 || saved[i] !== false),
    );
    terminalSave("columns", saved);
    apply();
  };
  controls.append(
    name,
    tb("Save table view", () => {
      const key = name.value.trim();
      if (!key || ["__proto__", "constructor", "prototype"].includes(key))
        return;
      const views = terminalStore("tableViews", {});
      views[key] = [...saved];
      terminalSave("tableViews", views);
      refreshViews();
    }),
    select,
    tb("Delete table view", () => {
      const views = terminalStore("tableViews", {});
      delete views[select.value];
      terminalSave("tableViews", views);
      refreshViews();
    }),
  );
  host.after(controls);
  const body = $("rows");
  new MutationObserver(apply).observe(body, { childList: true });
  apply();
}

function initTerminalSettings() {
  const select = $("terminal-theme"),
    media = matchMedia("(prefers-color-scheme: dark)");
  let theme = terminalStore(
    "theme",
    readPreference("yelsky.appearance", "dark"),
  );
  select.value = ["light", "dark", "system"].includes(theme) ? theme : "light";
  const applyTheme = () =>
    setAppearance(
      select.value === "system"
        ? media.matches
          ? "dark"
          : "light"
        : select.value,
    );
  select.onchange = () => {
    terminalSave("theme", select.value);
    applyTheme();
  };
  media.addEventListener("change", () => {
    if (select.value === "system") applyTheme();
  });
  if (select.value === "system") applyTheme();
  $("theme-toggle").addEventListener("click", () => {
    select.value = document.documentElement.dataset.theme;
    terminalSave("theme", select.value);
  });
  const groups = [...document.querySelectorAll(".side-nav")],
    original = groups.map((g) =>
      [...g.querySelectorAll("[data-route]")].map((a) => a.dataset.route),
    );
  function apply(order) {
    groups.forEach((g, i) => {
      for (const key of order[i] || []) {
        const a = [...g.children].find((n) => n.dataset.route === key);
        if (a) g.append(a);
      }
    });
  }
  function render() {
    const host = $("terminal-nav-settings");
    host.replaceChildren();
    groups.forEach((g) =>
      [...g.children].forEach((a, i) => {
        const row = tn("div", undefined, "terminal-actions");
        row.append(
          tn("span", a.textContent.trim()),
          tb("Move up", () => {
            if (a.previousElementSibling)
              g.insertBefore(a, a.previousElementSibling);
            save();
          }),
          tb("Move down", () => {
            if (a.nextElementSibling) g.insertBefore(a.nextElementSibling, a);
            save();
          }),
        );
        host.append(row);
      }),
    );
  }
  function save() {
    terminalSave(
      "navigation",
      groups.map((g) => [...g.children].map((a) => a.dataset.route)),
    );
    render();
  }
  const saved = terminalStore("navigation", original);
  if (Array.isArray(saved)) apply(saved);
  render();
  $("terminal-nav-reset").onclick = () => {
    apply(original);
    save();
  };
}

// The private disclosure ledger is independent of the selected US security.
// Rows are analyst evidence, never provider-verified results.
function disclosureRows(records,through) {
  function date(s) {
    return typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
      Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  }
  const text=s=>typeof s==="string" && s.trim() && s.length<=4000;
  if (!date(through) || !Array.isArray(records) || !records.length || records.length>200)
    throw Error("Choose a valid cutoff and a JSON array of 1–200 records.");
  const result=[], seen=new Set();
  for (const [index,r] of records.entries()) {
    function check(ok) { if(!ok) throw Error("Check disclosure fields on row "+(index+1)+"."); }
    check(r && date(r.published) && date(r.known) && r.known>=r.published);
    if (r.published>through || r.known>through) continue;
    check([r.issuer,r.document,r.anchor,r.original,r.source].every(text));
    const key=JSON.stringify([r.source,r.issuer,r.document,r.anchor,r.known]);
    check(!seen.has(key));
    seen.add(key);
    let english="No English text available at this cutoff", label="Original only";
    if (r.english!=null) {
      check(date(r.englishKnown) && r.englishKnown>=r.published);
      if (r.englishKnown<=through) {
        check(text(r.english) && text(r.englishAnchor) && ["submitted","human","AI"].includes(r.translation));
        label=({submitted:"Submitted English",human:"Human translation",AI:"AI translation"})[r.translation]+
          " · "+r.englishAnchor+" · "+r.englishKnown;
        english=r.english;
      }
    }
    let tender=null, proceeds=null;
    if (r.tender) {
      const t=r.tender;
      check(["offer","amendment","withdrawal","result"].includes(t.event) &&
        [t.offer,t.bidder,t.target,t.terms].every(text) && date(t.start) && date(t.end) && t.start<=t.end);
      tender=[t.offer,t.event,t.bidder,t.target,t.start,t.end,t.terms];
    }
    if (r.proceeds) {
      const p=r.proceeds, amount=v=>typeof v==="string" && /^(0|[1-9]\d{0,24})$/.test(v);
      check(["public","private"].includes(p.placement) && text(p.use) && text(p.unit) &&
        date(p.asOf) && p.asOf<=r.published && amount(p.planned) && (p.actual===null || amount(p.actual)));
      const delta=p.actual===null?"Unknown":String(BigInt(p.planned)-BigInt(p.actual));
      proceeds=[p.asOf,p.placement,p.use,p.unit,p.planned,p.actual??"Unknown",delta];
    }
    result.push({r,label,english,tender,proceeds});
  }
  return result.sort((a,b)=>a.r.known.localeCompare(b.r.known)||a.r.published.localeCompare(b.r.published));
}

// Selected public disclosures are separate from local extracts. Never let a
// document filename or a user-supplied value set the origin of an SEC link.
function filedRecords(records,before,through=before) {
  const day=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  if(!day(before) || !day(through) || through>before) throw Error("Check the publication cutoff.");
  if(!Array.isArray(records) || records.length>500) throw Error("Invalid SEC collection.");
  const visible=[],seen=new Set();
  for(const item of records) {
    if(!day(item?.filed)) throw Error("Check the SEC filing date.");
    if(item.filed>=before || item.filed>through) continue;
    const {cik,accession,document,section,form}=item;
    const key=accession+"/"+document;
    if(typeof cik!=="string" || !/^\d{10}$/.test(cik) || !Number(cik) ||
        typeof accession!=="string" || !/^\d{10}-\d\d-\d{6}$/.test(accession) ||
        !Number(accession.slice(0,10)) || !Number(accession.slice(-6)) ||
        typeof document!=="string" || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}\.(htm|txt)$/.test(document) ||
        ![section,form].every(s=>typeof s==="string" && s.trim() && s.length<=160) || seen.has(key))
      throw Error("Invalid or duplicate SEC receipt.");
    seen.add(key);
    const root="https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+accession.replaceAll("-","")+"/";
    visible.push({...item,source:root+document,index:root+accession+"-index.htm"});
  }
  return visible.sort((a,b)=>a.filed.localeCompare(b.filed) || a.accession.localeCompare(b.accession));
}

function documentLink(label,url) {
  const a=tn("a",label+" ↗");
  a.href=url;
  a.rel="noopener noreferrer";
  a.target="_blank";
  return a;
}

// Independent of private imports. Only the reviewed public edition is eligible.
// Each receipt is bound to its filing date and a CRC-32 of its sorted JSON
// fields (UTF-16LE). This catches data drift, including switched exhibit
// anchors and small amounts. It does not authenticate an external filing.
const publicOfferEdition={
  "0001144204-04-022861":["2004-12-28",0xe7c0cf85],
  "0001144204-07-015238":["2007-03-29",0x3fcc1641],
  "0001193125-23-186293":["2023-07-13",0x73c26a7b],
  "0001193125-23-188884":["2023-07-18",0x0aa60312],
  "0001193125-23-200603":["2023-08-01",0x78f09ac1],
  "0001193125-23-208193":["2023-08-10",0xca7fcd2e],
  "0001193125-23-210739":["2023-08-11",0x8f20e92a],
  "0001193125-23-231944":["2023-09-11",0xd1d0823f],
  "0001193125-23-250727":["2023-10-04",0xeb409c79],
  "0001193125-24-028514":["2024-02-08",0x70020f1d],
  "0001193125-24-043457":["2024-02-23",0x48ad52b6],
  "0000950170-24-032826":["2024-03-18",0xeddd5dc9],
  "0000950170-24-032828":["2024-03-18",0x2435c46f]
};
const publicLanguageEdition={
  "0001144204-17-023266":["2017-04-28",0xf9e8c515],
  "0001571049-17-008361":["2017-10-30",0x7bf9ace7]
};
function checkedPublicRecords(records,before,through,edition) {
  if(through===undefined) throw Error("Check the publication cutoff.");
  const rows=filedRecords(records,before,through);
  const seen=new Set();
  for(const r of records) {
    if(typeof r.accession!=="string" || !Object.hasOwn(edition,r.accession) || seen.has(r.accession) ||
        r.filed!==edition[r.accession][0]) throw Error("Check SEC accession and filing date.");
    seen.add(r.accession);
    if(r.filed>=before || r.filed>through) continue;
    const data=JSON.stringify(r,Object.keys(r).sort());
    if(data.length>16000) throw Error("Check SEC record length.");
    let crc=0xffffffff;
    for(let i=0;i<data.length;i++) {
      crc^=data.charCodeAt(i);
      for(let j=0;j<16;j++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    if(((crc^0xffffffff)>>>0)!==edition[r.accession][1]) throw Error("Check the SEC source edition.");
  }
  for(const [id,[filed]] of Object.entries(edition))
    if(filed<before && filed<=through && !seen.has(id)) throw Error("Incomplete SEC source edition.");
  return rows;
}

const publicOfferSubjects={
  sigilon:{kind:"Tender",title:"Sigilon Therapeutics · Eli Lilly",issuer:"Sigilon Therapeutics, Inc.",
    issuerCIK:"0001821323",bidder:"Shenandoah Acquisition Corporation",parent:"Eli Lilly and Company",parentCIK:"0000059478"},
  sequans:{kind:"Tender",title:"Sequans Communications · Renesas",issuer:"Sequans Communications S.A.",
    issuerCIK:"0001383395",bidder:"Renesas Electronics Europe GmbH",parent:"Renesas Electronics Corporation",parentCIK:"0001774474"},
  tenaya:{kind:"Public placement",title:"Tenaya Therapeutics",issuer:"Tenaya Therapeutics, Inc.",issuerCIK:"0001858848"},
  gvi:{kind:"Private placement",title:"GVI Security Solutions",issuer:"GVI Security Solutions, Inc.",issuerCIK:"0001021444"}
};

function publicOfferReview(records,before,through,deal) {
  const check=ok=>{if(!ok) throw Error("Check the offer, proceeds and source receipts.");};
  check(typeof deal==="string" && Object.hasOwn(publicOfferSubjects,deal));
  const subject={...publicOfferSubjects[deal]};
  const rows=checkedPublicRecords(records,before,through,publicOfferEdition).filter(item=>{
    check(Object.hasOwn(publicOfferSubjects,item.deal));
    return item.deal===deal;
  });
  const text=s=>typeof s==="string" && s.trim() && s.length<=800 && !/[\x00-\x1f]/.test(s);
  const money=v=>Number.isSafeInteger(v) && v>=0;
  const dayOrMonth=s=>typeof s==="string" && /^\d{4}-\d\d(-\d\d)?$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,s.length)===s;
  let estimated=null,net=null,gross=null,uses=[],accounted=null,remainder=null;
  for(const r of rows) {
    check(text(r.step) && text(r.description) && text(r.date_basis));
    check(r.event_date===null || dayOrMonth(r.event_date) && r.event_date<=r.filed);
    const byParent=subject.bidder && r.form!=="8-K";
    check(r.cik===(byParent?subject.parentCIK:subject.issuerCIK));
    r.filer=byParent?subject.parent:subject.issuer;
    r.role=byParent?"Bidder parent":subject.bidder?"Target":"Issuer";
    if(subject.kind==="Tender") {
      check(["SC TO-T","SC TO-T/A","8-K"].includes(r.form));
      check([r.reported_net,r.reported_gross,r.estimated_net,r.uses].every(v=>v==null));
      if(r.price_ads!=null) check(Number.isSafeInteger(r.shares_per_ads) && r.shares_per_ads>0 &&
        Math.round(Number(r.price_share)*10000)*r.shares_per_ads===Math.round(Number(r.price_ads)*10000));
      if(r.tendered!=null || r.tender_pct!=null)
        check(Number.isSafeInteger(r.tendered) && r.tendered>0 && Number.isFinite(r.tender_pct) &&
          r.tender_pct>0 && r.tender_pct<=100 && money(r.already_owned) &&
          r.combined_pct>=r.tender_pct && r.combined_pct<=100 && r.step==="Final result");
      continue;
    }
    if(r.offering_price!=null) {
      // The prospectus quotes per-unit prices in thousandths of a dollar
      // and the aggregate columns in whole dollars. Round only each total.
      const mills=s=>Number(s.replace(".",""));
      const quoted=r.shares*mills(r.price_share)+r.warrants*mills(r.price_warrant);
      const fees=(r.shares+r.warrants)*mills(r.discount_per_unit);
      check(money(quoted) && money(fees) && quoted>=fees && Math.round(quoted/1000)===r.offering_price &&
        Math.round(fees/1000)===r.discounts && Math.round((quoted-fees)/1000)===r.before_expenses &&
        r.estimated_net<=r.before_expenses);
    }
    // Two documents can confirm a single receipt. Conflicting amounts cannot
    // be resolved by summing them or silently choosing the latest report.
    for(const [next,prior] of [[r.estimated_net,estimated],[r.reported_net,net],[r.reported_gross,gross]])
      if(next!=null) check(money(next) && (prior===null || next===prior));
    estimated=r.estimated_net??estimated;
    net=r.reported_net??net;
    gross=r.reported_gross??gross;
    check(net===null || gross===null || net<=gross);
    if(r.uses!==undefined) {
      check(Array.isArray(r.uses) && r.uses.length>0 && r.uses.length<=40);
      const names=new Set();
      r.uses=r.uses.map(item=>item.slice());
      const priorUses=uses;
      uses=r.uses.map(item=>{
        check(Array.isArray(item) && item.length===3);
        const [name,planned,actual]=item;
        check(text(name) && !names.has(name) && (planned===null || money(planned)) &&
          (actual===null || money(actual)) && (planned!==null || actual!==null));
        const prior=priorUses.find(u=>u.name===name);
        if(prior) check(prior.planned===planned && (prior.actual===null || prior.actual===actual));
        names.add(name);
        return {name,planned,actual,delta:planned!==null && actual!==null?planned-actual:null};
      });
      check(priorUses.every(u=>names.has(u.name)));
      const known=uses.filter(u=>u.actual!==null);
      accounted=known.length?known.reduce((n,u)=>n+u.actual,0):null;
      check(accounted===null || money(accounted) && (net===null || accounted<=net));
      remainder=net!==null && known.length===uses.length?net-accounted:null;
    }
  }
  return {subject,rows,estimated,net,gross,variance:estimated!==null && net!==null?estimated-net:null,
    uses,accounted,remainder};
}

function offerSelection(records,before,through,deal,from="",step="") {
  const view=publicOfferReview(records,before,through,deal);
  if(from!=="" && (typeof from!=="string" || !/^\d{4}-\d\d-\d\d$/.test(from) ||
      !Number.isFinite(Date.parse(from)) || new Date(from).toISOString().slice(0,10)!==from || from>through))
    throw Error("Check the filing range.");
  const inRange=view.rows.filter(r=>r.filed>=from);
  return {...view,inRange,selected:inRange.filter(r=>step==="" || r.step===step)};
}

function publicOfferCSV(records,before,through,deal,from="",step="") {
  const {subject:s,selected}=offerSelection(records,before,through,deal,from,step);
  if(!selected.length) throw Error("Choose an eligible SEC event.");
  return [["Report before","Filed from","Filed through","Type","Target or issuer","Target or issuer CIK",
    "Purchaser","Purchaser parent","Parent CIK","Filer","Filer CIK","Role","Filed","Form","Event",
    "Event date or month","Date basis","Expiry as stated","Holder withdrawal","Outcome as filed",
    "USD per share","USD per ADS","Shares per ADS","Maximum contingent USD per right",
    "Offered common shares","Pre-funded warrants","USD per warrant","Discount USD per unit",
    "Shares tendered and not withdrawn","Tendered % outstanding","Already owned shares","Combined % outstanding",
    "Description","Section","Accession","SEC document","SEC index"],
    ...selected.map(r=>[before,from,through,s.kind,s.issuer,s.issuerCIK,s.bidder,s.parent,s.parentCIK,
      r.filer,r.cik,r.role,r.filed,r.form,r.step,r.event_date,r.date_basis,r.expiry,r.withdrawal,r.outcome,
      r.price_share,r.price_ads,r.shares_per_ads,r.cvr_max,r.shares,r.warrants,r.price_warrant,r.discount_per_unit,
      r.tendered,r.tender_pct,r.already_owned,
      r.combined_pct,r.description,r.section,r.accession,r.source,r.index])];
}

// Reconcile one placement across all eligible documents, independently of
// the event display filter. A second confirmation is a citation, never cash.
function publicProceedsCSV(records,before,through,deal) {
  const view=publicOfferReview(records,before,through,deal);
  const {subject:s,rows}=view;
  if(!rows.length || s.bidder) throw Error("Choose an eligible placement.");
  const lines=[["Report before","All filings through","Placement","Issuer","Issuer CIK","Measure","USD",
    "Intended USD","Reported use USD","Intended less reported USD","Basis","Filed","Event dates or months",
    "Forms","Sections","Accessions","SEC documents","SEC indexes"]];
  function line(name,value,note,evidence,planned=null,actual=null,delta=null) {
    const list=field=>evidence.map(r=>r[field]??"Unstated").join(" | ");
    lines.push([before,through,s.kind,s.issuer,s.issuerCIK,name,value,planned,actual,delta,note,list("filed"),
      list("event_date"),list("form"),list("section"),list("accession"),list("source"),list("index")]);
  }
  for(const [field,label,note] of [
    ["offering_price","Offering price","Prospectus total before deductions"],
    ["discounts","Underwriting discounts and commissions","Prospectus deduction"],
    ["before_expenses","Before expenses","Offering price less underwriting amounts"],
    ["reported_gross","Gross proceeds","Rounded amount at closing"],
    ["estimated_net","Net estimate","Rounded prospectus estimate"],
    ["reported_net","Net proceeds","One receipt at reported precision"],
    ["reinvested","Bridge principal reinvested","Included in bridge repayment. Do not add again."]
  ]) {
    const evidence=rows.filter(r=>r[field]!=null);
    if(evidence.length) line(label,evidence[0][field],note,evidence);
  }
  if(view.variance!==null) line("Estimate less reported",view.variance,"Rounded net amounts",rows);
  for(const u of view.uses) line(u.name,null,"Blank means unknown. Payment dates may be unspecified.",
    rows.filter(r=>r.uses?.some(([name])=>name===u.name)),u.planned,u.actual,u.delta);
  if(view.accounted!==null) line("Itemized uses reported",view.accounted,"Known amounts counted once",rows);
  if(view.remainder!==null) line("Net less itemized uses",view.remainder,
    "Arithmetic remainder of rounded amounts. No inference about available cash.",rows);
  return lines;
}

function disclosureTable(title,headers,rows) {
  const table=terminalTable(headers,rows);
  table.tabIndex=0;
  table.setAttribute("role","region");
  table.setAttribute("aria-label",title);
  return table;
}

function mountPublicOffers(panel) {
  const group=tn("details",undefined,"health-section");
  group.id="public-offer-receipts";
  group.append(tn("summary","SEC tender offers and capital proceeds"));
  panel.append(group);
  group.ontoggle=()=>{
    if(!group.open || group.childElementCount>1) return;
    const controls=tn("div",undefined,"monitor-controls"),output=tn("div"),status=tn("p","","val-note");
    status.setAttribute("role","status");
    const pick=tn("select"), start=tn("input"),day=tn("input"),kind=tn("select");
    start.type=day.type="date";
    start.max=day.max=day.value=report.as_of;
    for(const [label,field] of [["Transaction",pick],["Filed from",start],["Filed through",day],["Event type",kind]]) {
      const wrapper=tn("label",label+" ");
      field.setAttribute("aria-label",label);
      wrapper.append(field);
      controls.append(wrapper);
    }
    let preferred="";
    const save=tb("Export SEC events",()=>download(false)), proceeds=tb("Export proceeds",()=>download(true));
    controls.append(save,proceeds);
    const invalid=()=>{
      output.replaceChildren();
      pick.replaceChildren();
      kind.replaceChildren();
      pick.disabled=kind.disabled=save.disabled=proceeds.disabled=true;
      status.textContent="Offer records failed validation. Check the source package.";
    };
    function download(amounts) {
      try {
        if(!day.validity.valid || !start.validity.valid || start.value>day.value) return render();
        const records=report.offer_receipts;
        const data=amounts?publicProceedsCSV(records,report.as_of,day.value,pick.value):
          publicOfferCSV(records,report.as_of,day.value,pick.value,start.value,kind.value);
        terminalCSV(data,"sec-"+pick.value+(amounts?"-proceeds-":"-events-")+day.value+".csv");
      } catch {invalid();}
    }
    const dollars=n=>n===null?"—":"$"+n.toLocaleString("en-US");
    function render() {
      const records=report.offer_receipts;
      output.replaceChildren();
      status.textContent="";
      const previous=kind.value;
      pick.disabled=kind.disabled=save.disabled=proceeds.disabled=true;
      pick.replaceChildren();
      kind.replaceChildren();
      proceeds.hidden=true;
      if(!records?.length) {status.textContent="No selected SEC transactions before "+report.as_of+".";return;}
      if(!day.value || !day.validity.valid || !start.validity.valid || start.value>day.value) {
        status.textContent="Choose a valid filing range through "+report.as_of+".";
        return;
      }
      let result;
      try {
        const eligible=checkedPublicRecords(records,report.as_of,day.value,publicOfferEdition);
        for(const [key,subject] of Object.entries(publicOfferSubjects))
          if(eligible.some(r=>r.deal===key)) pick.add(new Option(subject.kind+" · "+subject.title,key));
        pick.disabled=!pick.length;
        if(preferred) pick.value=preferred;
        if(!pick.value) {
          status.textContent="No selected SEC transaction at this cutoff. Choose an eligible transaction or a later date.";
          return;
        }
        preferred=pick.value;
        result=offerSelection(records,report.as_of,day.value,pick.value,start.value);
      } catch {invalid();return;}
      const {subject,rows,inRange}=result;
      kind.replaceChildren(new Option("All events",""));
      for(const step of new Set(inRange.map(r=>r.step))) kind.add(new Option(step,step));
      if(inRange.some(r=>r.step===previous)) kind.value=previous;
      const subset=inRange.filter(r=>!kind.value || r.step===kind.value);
      status.textContent=subset.length+" of "+rows.length+" selected SEC records · filings before "+report.as_of+
        ". Dates use the filing date. Selected records may omit amendments.";
      if(!subset.length) return;
      kind.disabled=save.disabled=false;
      proceeds.hidden=proceeds.disabled=!!subject.bidder;
      const detail=tn("div");
      detail.setAttribute("aria-live","polite");
      const show=r=>{
        detail.replaceChildren(tn("h4",r.step+" · filed "+r.filed),
          tn("p",r.date_basis+(r.event_date?" · "+r.event_date:"")+" · "+r.filer+" · "+r.role+" CIK "+r.cik),
          tn("p",r.description),documentLink(r.section,r.source),tn("span"," · "),
          documentLink(r.accession,r.index));
        if(r.expiry) detail.append(tn("p","Expiry · "+r.expiry));
        if(r.withdrawal) detail.append(tn("p","Holder withdrawal · "+r.withdrawal));
        if(r.outcome) detail.append(tn("p","Reported outcome · "+r.outcome));
        if(r.shares_per_ads) detail.append(tn("p","Each ADS represents "+r.shares_per_ads+" ordinary shares."));
        if(r.tendered!=null) detail.append(tn("p",r.tendered.toLocaleString("en-US")+
          " shares tendered and not withdrawn · "+r.tender_pct.toFixed(2)+"% of outstanding shares."));
      };
      output.append(tn("p",subject.bidder?
        "Target · "+subject.issuer+" · CIK "+subject.issuerCIK+". Purchaser · "+subject.bidder+
        ". Parent · "+subject.parent+" · CIK "+subject.parentCIK+".":
        "Issuer · "+subject.issuer+" · CIK "+subject.issuerCIK+"."),
        disclosureTable("Selected SEC events",["Filed","Event date","Form","Event","Filer role","Evidence","Filing index"],subset.map(r=>[
          r.filed,r.event_date??"See detail",r.form,tb(r.step,()=>show(r)),r.role,
          documentLink(r.section,r.source),documentLink(r.accession,r.index)])),detail);
      show(subset.at(-1));
      if(subject.kind==="Tender") {
        output.append(tn("p","A holder’s withdrawal right is distinct from termination by a bidder. "+
          "An acceptance for payment alone cannot establish a completed merger.","val-note"));
        return;
      }
      output.append(tn("h4","Proceeds through "+day.value+" · USD"),
        tn("p","The reconciliation and proceeds export use all filings through this date, including those outside "+
          "the start date or event filter. A dash means no comparable figure. Amounts reflect issuer rounding.","val-note"));
      const prospectus=rows.find(r=>r.offering_price!=null);
      if(prospectus) output.append(tn("p","Prospectus · "+dollars(prospectus.offering_price)+" offering price less "+
        dollars(prospectus.discounts)+" underwriting discounts and commissions = "+
        dollars(prospectus.before_expenses)+" before expenses. The prospectus gives an estimate of net proceeds."));
      const proof=tn("p","Reconciliation sources · ");
      for(const r of rows) proof.append(documentLink(r.form+" · "+r.filed,r.source)," ");
      output.append(proof,
        disclosureTable("Placement proceeds in USD",["Gross reported","Net estimate","Net reported","Estimate − reported"],
          [[result.gross,result.estimated,result.net,result.variance].map(dollars)]));
      if(result.uses.length) output.append(disclosureTable("Itemized uses in USD",["Use","Intended","Reported use","Intended − reported"],
        result.uses.map(u=>[u.name,dollars(u.planned),dollars(u.actual),dollars(u.delta)])));
      output.append(tn("p","Itemized uses reported "+dollars(result.accounted)+
        " · Net less itemized uses "+dollars(result.remainder)+
        ". A remainder does not establish spending, unused cash or a current balance.","val-note"));
    }
    pick.onchange=()=>{preferred=pick.value;kind.value="";render();};
    start.oninput=day.oninput=kind.onchange=render;
    group.append(tn("p","Selected SEC filings included with this report. No import required. "+
      "Export SEC events follows the visible rows. Open an event to inspect its terms.","val-note"),controls,status,output);
    render();
  };
}

// KWESST, CIK 1889823, Item 5.B. One snapshot per reviewed Form 20-F.
// Repeated columns are transcribed once. Their measurement dates stay fixed.
function proceedsAllocationRecords() {
  const base=()=>({cik:"0001889823",form:"20-F",document:"form20f.htm",section:"Item 5.B",
    issuer:"KWESST Micro Systems Inc.",publicClose:"2022-12-09",fxDay:"2022-12-16",cadCentsPerUSD:137,
    publicUSD:[
      ["March 2022 borrowings",1460000],["August 2022 borrowings",220000],["CEBA loans",51000],
      ["Product development",529000],["General and administrative",2469000],["Selling and marketing",1355000],
      ["Research and development, net",296000],["Negative working capital at Sep 30, 2022 excluding these loans",2286226],
      ["Unallocated working capital",2297213]
    ],totalUSD:10963439,
    // Plan, estimated unaudited use and issuer's unspent column. Preserve printed dashes.
    priorStart:"2021-04-29",priorEnd:"2022-09-30",
    priorCAD:[
      ["TASCS IFM",400000,314087,85913],["BLDS",200000,305788,-105788],["Phantom",500000,793852,-293852],
      ["GreyGhost",200000,15840,184160],["ATAK",500000,304162,195838],["LEC",500000,761943,-261943],
      ["CEO and employee loans",191600,191600,null],["Unsecured borrowings",310527,310527,null],
      ["Prepaid royalties to DEFSEC",150000,150000,null],["Unallocated working capital",2516366,2320694,195672],
      ["Transferred from 2020 financing",235345,235345,null]
    ],development:[2300000,2495672,-195672],allocated:[2952127,3147799,-195672],priorTotal:[5703838,5703838,null]});
  const later=()=>({...base(),publicEnd:"2023-09-30",
    // Expected CAD, reported expenditures CAD. FY2024 repeats FY2023's columns.
    publicCAD:[[2000200,2027517],[301400,338976],[69870,70000],[724730,683450],[3382530,4128985],
      [1856350,2447930],[405520,1287581],[3132130,3132130],[3147182,903342]],publicTotal:[15019911,15019911],
    julyClose:"2023-07-21",julyGrossUSD:5588397,julyNetCAD:6300000});
  return [
    {...base(),period:"2022-09-30",filed:"2023-01-27",accepted:"2023-01-27 16:22:33",accession:"0001062993-23-001487"},
    {...later(),period:"2023-09-30",filed:"2024-01-22",accepted:"2024-01-19 19:07:54",accession:"0001062993-24-001096",
      julyUsedCAD:900000},
    {...later(),period:"2024-09-30",filed:"2024-12-30",accepted:"2024-12-27 21:52:01",accession:"0001062993-24-021234",
      julyUsedCAD:6300000,priorTotal:[5703838,5703838,0]}
  ];
}

function proceedsAllocationView(records,before,through,selection) {
  const editions=checkedPublicRecords(records,before,through,{
    "0001062993-23-001487":["2023-01-27",0x14a12564],
    "0001062993-24-001096":["2024-01-22",0x82172d9f],
    "0001062993-24-021234":["2024-12-30",0x52bd23cb]
  });
  const options=[];
  if(editions.length) options.push(["public","Public · U.S. IPO and Canadian offering"],["prior","Private · 2021 financing"]);
  if(editions.length>1) options.push(["july","Private · July 2023 placement"]);
  const title=options.find(([key])=>key===selection)?.[1];
  if(!title) return {options};
  const latest=editions.at(-1),sources=editions.slice(selection==="july"?1:0).map(
    ({period,filed,accepted,form,source,index,accession})=>({period,filed,accepted,form,source,index,accession}));
  const rows=[],notes=[],view={options,title,rows,notes,sources,issuer:latest.issuer,cik:latest.cik};
  const check=ok=>{if(!ok) throw Error("Check the financing amounts and filing dates.");};
  const sum=(field,count=rows.length)=>rows.slice(0,count).reduce((s,row)=>s+row[field],0);
  const n=x=>x.toLocaleString("en-US");
  if(selection==="public") {
    const {publicUSD,publicCAD,cadCentsPerUSD}=latest;
    view.close=latest.publicClose;
    view.end=latest.publicEnd;
    view.fxDay=latest.fxDay;
    view.fx=cadCentsPerUSD/100;
    view.section="Item 5.B · U.S. IPO and Canadian offering · Use of Proceeds";
    view.basis="Combined 12-month USD plan. The FX check uses the issuer’s rounded CAD per USD reference.";
    notes.push("The USD plan covers both offerings. The FX check rounds each USD amount × "+view.fx+
      " CAD per USD to the nearest dollar. KWESST cites the Bank of Canada on "+view.fxDay+
      ". The issuer supplies no actual exchange rates for each expense.");
    const line=(use,usd,cad,role)=>{
      const [plan,used]=cad||[];
      const converted=Math.floor((usd*cadCentsPerUSD+50)/100);
      if(cad) check(plan===converted);
      return {use,role,usd,converted,plan,used,delta:cad?plan-used:null};
    };
    publicUSD.forEach(([use,usd],i)=>rows.push(line(use,usd,publicCAD?.[i],"Allocation")));
    const total=line("All uses",latest.totalUSD,latest.publicTotal,"Filed total");
    check(sum("usd")===total.usd);
    if(publicCAD) {
      check(sum("used")===total.used && sum("plan")===total.plan+1);
      view.basis+=" Later tables say US IPO and repeat all nine USD lines. Reported uses follow FIFO.";
      notes.push("The later US IPO table repeats all nine USD amounts from the combined plan. "+
        "CAD plans add to "+n(sum("plan"))+" vs "+n(total.plan)+" filed. The CAD 1 difference is consistent "+
        "with rounding each line separately. Reported use totals CAD "+n(total.used)+".",
        "The issuer applies first in, first out (FIFO). Product development is estimated. Administration includes "+
        "litigation settlements and excludes noncash costs. Unallocated costs include equipment, inventory and FX.");
    } else notes.push("The first filing supplies the USD plan. CAD plan and use columns remain blank until disclosed.");
    notes.push("CEBA excludes the forgivable amount. A loan settlement involved units. Reported uses cannot establish cash payments.");
    rows.push(total);
    sources.forEach((r,i)=>r.role=["Combined plan","Plan and FIFO use","Same spending table through "+view.end][i]);
  } else if(selection==="prior") {
    view.start=latest.priorStart;
    view.end=latest.priorEnd;
    view.section="Item 5.B · Use of Proceeds from Prior Financings · FY2022 Fiscal 2021 Highlights";
    view.basis="Estimated unaudited CAD uses. Includes the 2020 transfer. No attribution to a single closing.";
    const add=(use,role,[plan,used,unspent])=>{
      const delta=plan-used;
      check(unspent===null?delta===0:unspent===delta);
      rows.push({use,role,plan,used,unspent,delta});
    };
    for(const [use,...values] of latest.priorCAD) add(use,"Allocation",values);
    const subtotal=(use,count,totals)=>{
      check(sum("plan",count)===totals[0] && sum("used",count)===totals[1]);
      add(use,count===latest.priorCAD.length?"Filed total":"Filed subtotal",totals);
    };
    subtotal("Product development",6,latest.development);
    subtotal("Specific allocations including development",9,latest.allocated);
    subtotal("All uses including transfer",latest.priorCAD.length,latest.priorTotal);
    notes.push("The issuer’s table refers to brokered financing. Its total includes CAD 235,345 from 2020 and "+
      "exceeds the April brokered gross of CAD 4,470,071. The issuer separately reports CAD 1,500,000 gross in September. "+
      "The table cannot establish the net proceeds of either closing.",
      "Product development exceeded plan by CAD "+n(-latest.development[2])+
      ". Unallocated working capital was below plan by the same amount. The table excludes common-share settlements. "+
      "TASCS IFM is net of CAD 1 million in customer funding.",
      "The unspent column preserves printed dashes. Plan less used is calculated independently.");
    sources.forEach((r,i)=>r.role=(i?"Repeated uses":"Estimated uses")+
      (editions[i].priorTotal[2]===null?" · total unspent shown as dash":" · total unspent shown as zero"));
  } else {
    const previous=sources.length>1?editions[1]:null;
    const {julyGrossUSD:gross,julyNetCAD:net,julyUsedCAD:used}=latest;
    check(used<=net && (!previous || (previous.julyNetCAD===net && previous.julyUsedCAD<=used)));
    view.close=latest.julyClose;
    view.end=latest.period;
    view.section="Item 5.B · July 2023 private placement · Use of Proceeds";
    view.basis="Cumulative FIFO use. CAD amounts rounded to 0.1 million. No quantified plan by use.";
    rows.push({use:"General working capital",role:"Cumulative use",gross,net,used,remainder:net-used,
      priorEnd:previous?.period,priorUsed:previous?.julyUsedCAD,change:previous?used-previous.julyUsedCAD:null});
    sources.forEach((r,i)=>r.role=i?"Full draw after the IPO proceeds":"Estimated use through "+r.period);
    notes.push("The issuer estimates use on a first in, first out basis. The residual is net proceeds less "+
      "the disclosed use at the same date. Closing gross is USD. CAD amounts are rounded to the nearest 0.1 million.");
    if(previous) notes.push("The latest amount includes CAD "+n(previous.julyUsedCAD)+" through "+previous.period+
      ". Additional use was about CAD "+n(used-previous.julyUsedCAD)+
      ". KWESST says it used the IPO proceeds first. Do not add these cumulative observations.");
  }
  return view;
}

function proceedsAllocationCSV(records,before,through,selection) {
  const v=proceedsAllocationView(records,before,through,selection);
  if(!v.rows) throw Error("Choose an available financing.");
  const refs=key=>v.sources.map(r=>r[key]).join(" | ");
  return [["Report before","Filed through","Issuer","CIK","Financing","Closed","Use from","Use through","Role","Use",
    "Plan USD","CAD per USD","Reference date","FX check CAD","Plan CAD","Used CAD","Plan less used CAD","Filed unspent CAD",
    "Gross USD","Net CAD","Net less used CAD","Previous use through","Previous cumulative CAD","Additional use CAD",
    "Measurement basis","Reconciliation notes","Section","Fiscal periods","Filed","Accepted ET","Evidence roles","Accessions",
    "SEC documents","SEC indexes"],
    ...v.rows.map(r=>[before,through,v.issuer,v.cik,v.title,v.close,v.start,v.end,r.role,r.use,r.usd,v.fx,v.fxDay,r.converted,
      r.plan,r.used,r.delta,r.unspent,r.gross,r.net,r.remainder,r.priorEnd,r.priorUsed,r.change,v.basis,v.notes.join(" "),v.section,
      ...["period","filed","accepted","role","accession","source","index"].map(refs)])];
}

function mountProceedsAllocation(panel) {
  const group=tn("details",undefined,"health-section");
  group.id="sec-proceeds-allocations";
  group.append(tn("summary","SEC financing plans and actual uses · CAD and USD"));
  panel.append(group);
  group.ontoggle=()=>{
    if(!group.open || group.childElementCount>1) return;
    const controls=tn("div",undefined,"monitor-controls"),output=tn("div"),status=tn("p","","val-note");
    status.setAttribute("role","status");
    const pick=tn("select"),day=tn("input");
    day.type="date";
    day.max=day.value=report.as_of;
    for(const [label,field] of [["Financing filed through",day],["Financing",pick]]) {
      const wrapper=tn("label",label+" ");
      field.setAttribute("aria-label",label);
      wrapper.append(field);
      controls.append(wrapper);
    }
    const records=proceedsAllocationRecords();
    let choice="public";
    const invalidate=message=>{
      output.replaceChildren();
      pick.replaceChildren();
      pick.disabled=save.disabled=true;
      status.textContent=message;
    };
    const save=tb("Export allocations",()=>{
      if(!day.validity.valid || !day.value || choice!==pick.value) return render();
      try {
        terminalCSV(proceedsAllocationCSV(records,report.as_of,day.value,choice),
          "sec-1889823-"+choice+"-allocations-"+day.value+".csv");
      } catch {invalidate("Check the financing and SEC source records.");}
    });
    controls.append(save);
    const amount=v=>v==null?"—":v.toLocaleString("en-US");
    function render() {
      invalidate("Select a valid filing date through "+report.as_of+".");
      if(!day.value || !day.validity.valid) return;
      let view;
      try {view=proceedsAllocationView(records,report.as_of,day.value,choice);}
      catch {invalidate("Check the financing and SEC source records.");return;}
      for(const [key,title] of view.options) pick.add(new Option(title,key));
      pick.disabled=!pick.length;
      pick.value=choice;
      if(!view.rows) {
        status.textContent=pick.length?"Choose an available financing or a later date.":"No selected filing by this date.";
        return;
      }
      save.disabled=false;
      const {sources,rows}=view;
      status.textContent=view.issuer+" · CIK "+view.cik+" · "+sources.length+
        " selected 20-F filing"+(sources.length===1?"":"s")+" before "+report.as_of+" and through "+day.value+".";
      const head=["Use","Role"],fields=[];
      const columns=choice==="july"?[
        ["gross","Gross USD"],["net","Net CAD"],["used","Cumulative use CAD"],["remainder","Net − used CAD"],
        ["priorEnd","Previous date"],["priorUsed","Previous use CAD"],["change","Additional use CAD"]
      ]:[
        ...(choice==="public"?[["usd","Plan USD"],["converted","FX check CAD"]]:[]),
        ["plan","Plan CAD"],["used","Used CAD"],["delta","Plan − used CAD"],
        ...(choice==="prior"?[["unspent","Filed unspent CAD"]]:[])
      ];
      for(const [key,label] of columns) {fields.push(key);head.push(label);}
      output.append(tn("h4",view.title),
        tn("p",[(view.close?"Closed "+view.close:""),(view.start?"Use from "+view.start:""),
          view.end?"Use through "+view.end:"No quantified use in this table"].filter(Boolean).join(" · ")),
        tn("p",view.basis),disclosureTable("Financing allocations",head,rows.map(r=>[
          r.use,r.role,...fields.map(key=>amount(r[key]))])),
        tn("p","A dash marks an unavailable amount. "+(choice==="july"?"":"A negative plan less used means spending above plan. "+
          "Totals and subtotals overlap allocations. ")+
          "An arithmetic difference cannot establish cash on hand.","val-note"),
        ...view.notes.map(note=>tn("p",note)),
        tn("h4","Source history · "+view.section),
        disclosureTable("Financing source history",
          ["Fiscal period","Filed","Accepted ET","Evidence","SEC filing","SEC index"],
          sources.map(r=>[r.period,r.filed,r.accepted,r.role,documentLink(r.form,r.source),documentLink(r.accession,r.index)])));
    }
    pick.onchange=()=>{choice=pick.value;render();};
    day.oninput=render;
    group.append(tn("p","Selected SEC records included with this report. No import required. "+
      "Compare the latest reported uses for one financing with its earlier filings. Filing dates govern availability.",
      "val-note"),controls,status,output);
    render();
  };
}

function pairedFilingSections(records,before,through) {
  const text=(s,n)=>typeof s==="string" && s.trim() && s.length<=n && !/[\u0000-\u001f]/.test(s);
  const check=ok=>{if(!ok) throw Error("Check paired SEC exhibit, language and section anchors.");};
  return checkedPublicRecords(records,before,through,publicLanguageEdition).map(item=>{
    check(item.pair==="issuer-filed" && text(item.issuer,120) && text(item.agreement,140) &&
      Array.isArray(item.anchors) && item.anchors.length>0 && item.anchors.length<=40);
    for(const party of [item.party_a,item.party_b]) check(Array.isArray(party) && party.length===2 &&
      party.every(name=>text(name,120)) && /[\u3400-\u9fff]/.test(party[0]) && /[a-z]/i.test(party[1]));
    check(item.party_a[0]!==item.party_b[0] && item.party_a[1]!==item.party_b[1]);
    check(item.opening_en<=item.filed && item.opening_zh<=item.filed &&
      item.effective===(item.opening_zh===item.opening_en?item.opening_en:null));
    const seen=new Set();
    const target=passage=>item.source+"#:~:text="+encodeURIComponent(passage).replaceAll("-","%2D");
    const sections=item.anchors.map(row=>{
      check(Array.isArray(row) && row.length===4);
      const [label,zh,en,note]=row;
      check(text(label,80) && !seen.has(label) && text(zh,100) && text(en,100) && text(note,240));
      check(/[\u3400-\u9fff]/.test(zh) && /[a-z]/i.test(en));
      seen.add(label);
      return {label,zh,en,note,original:target(zh),english:target(en)};
    });
    return {...item,party_a:[...item.party_a],party_b:[...item.party_b],anchors:item.anchors.map(a=>a.slice()),sections};
  });
}

function filingLanguageCSV(records,before,through,accession,label="") {
  const r=pairedFilingSections(records,before,through).find(item=>item.accession===accession);
  const clauses=r?.sections.filter(a=>label==="" || a.label===label);
  if(!clauses?.length) throw Error("Choose a filed exhibit and eligible clause.");
  return [["Report before","Exhibits filed through","Issuer","CIK","Filed","Form","Exhibit","Agreement",
    "Party A Chinese","Party A English","Party B Chinese","Party B English",
    "Chinese opening date or year","English opening date","Effective under clause 5.1 if dates agree",
    "Source of English","Conflict language","Clause","Chinese anchor","English anchor",
    "Chinese link","English link","Review note","Accession","SEC document","SEC index"],
    ...clauses.map(a=>[before,through,r.issuer,r.cik,r.filed,r.form,r.section,r.agreement,
      ...r.party_a,...r.party_b,r.opening_zh,r.opening_en,r.effective,"Issuer-filed English","Chinese",
      a.label,a.zh,a.en,a.original,a.english,a.note,r.accession,r.source,r.index])];
}

function mountFilingLanguages(panel) {
  const box=tn("details",undefined,"health-section");
  box.id="filed-language-review";
  box.append(tn("summary","SEC bilingual exhibits · Chinese and English"));
  panel.append(box);
  box.ontoggle=()=>{
    if(!box.open || box.childElementCount>1) return;
    const controls=tn("div",undefined,"monitor-controls"),output=tn("div"),status=tn("p","","val-note");
    status.setAttribute("role","status");
    const date=tn("input"),pick=tn("select"),section=tn("select");
    date.type="date";
    date.max=date.value=report.as_of;
    for(const [title,input] of [["Exhibits filed through",date],["Issuer and exhibit",pick],["Clause",section]]) {
      const label=tn("label",title+" ");
      label.append(input);
      input.setAttribute("aria-label",title);
      controls.append(label);
    }
    const save=tb("Export filed anchors",()=>{
      try {
        const table=filingLanguageCSV(report.filing_languages,report.as_of,date.value,pick.value,section.value);
        terminalCSV(table,"sec-clauses-"+pick.value+"-"+date.value+".csv");
      } catch {render();}
    });
    controls.append(save);
    function render() {
      const saved=pick.value,filter=section.value;
      output.replaceChildren();
      pick.replaceChildren();
      section.replaceChildren();
      pick.disabled=section.disabled=save.disabled=true;
      if(!report.filing_languages?.length) {status.textContent="No paired exhibits in this report.";return;}
      let records;
      try {records=pairedFilingSections(report.filing_languages,report.as_of,date.value);}
      catch {
        status.textContent=date.value && date.validity.valid?"Could not verify the paired exhibits.":
          "Choose an exhibit cutoff through "+report.as_of+".";
        return;
      }
      if(!records.length) {status.textContent="No paired exhibits at this cutoff.";return;}
      for(const r of records) pick.add(new Option(r.issuer+" · "+r.section,r.accession));
      if(records.some(r=>r.accession===saved)) pick.value=saved;
      const r=records[pick.selectedIndex];
      pick.disabled=section.disabled=save.disabled=false;
      section.add(new Option("All clauses",""));
      for(const a of r.sections) section.add(new Option(a.label,a.label));
      if(r.accession===saved && r.sections.some(a=>a.label===filter)) section.value=filter;
      status.textContent=r.form+" · filed "+r.filed+" · CIK "+r.cik+
        " · Issuer-filed language versions. No machine translation. Filings before "+report.as_of+".";
      const passage=(value,url,lang)=>{
        const link=documentLink(value,url);
        link.lang=lang;
        link.hreflang=lang;
        return link;
      };
      const table=disclosureTable("Issuer-filed bilingual clauses",["Anchor","中文 · Original","English · Filed","Review note"],
        r.sections.filter(a=>!section.value || section.value===a.label).map(a=>[a.label,
          passage(a.zh,a.original,"zh-Hans"),passage(a.en,a.english,"en"),a.note]));
      for(const cell of table.querySelectorAll("th,td")) {
        cell.style.whiteSpace="normal";
        cell.style.overflowWrap="anywhere";
        cell.style.textAlign="left";
      }
      const party=(label,names)=>{
        const p=tn("p",label+" · "), zh=tn("span",names[0]), en=tn("span",names[1]);
        zh.lang="zh-Hans"; en.lang="en";
        p.append(zh," · ",en);
        return p;
      };
      output.append(documentLink(r.agreement+" · "+r.section,r.source),tn("span"," · "),
        documentLink(r.accession,r.index),party("Party A",r.party_a),party("Party B",r.party_b),
        tn("p",r.effective?"Opening dates agree. Section 5.1 gives effect on "+r.effective+".":
          "Section 5.1 refers to the opening date. The Chinese text gives only "+r.opening_zh+
          " and the English text gives "+r.opening_en+". Effective date withheld."),
        tn("p","The exhibit gives Chinese priority if the versions conflict. Review notes are analyst summaries.","val-note"),table,
        tn("p","Select either phrase to open the same filed exhibit. If the browser cannot highlight it, use the section reference. "+
          "Review notes are separate from the source text. These selected clauses cannot establish later changes or current enforceability.","val-note"));
    }
    date.oninput=pick.onchange=section.onchange=render;
    box.append(tn("p","Selected public SEC exhibits included with this report. No import required. "+
      "Export filed anchors follows the selected exhibit and clause.","val-note"),controls,status,output);
    render();
  };
}

// Each entry describes one filed document. Year-end and event dates never open the cutoff.
const relationshipIssuers={
  "0000021344":"The Coca-Cola Company",
  "0000077476":"PepsiCo, Inc.",
  "0001490281":"Groupon, Inc.",
  "0001045609":"Prologis, Inc."
};
const relationshipKinds={
  competition:"Competitors",auditor:"Auditor history",
  subsidiaries:"Subsidiaries",ventures:"Unconsolidated ventures"
};

function issuerRelationships(records,before,through) {
  const filed=filedRecords(records,before,through);
  const valid=x=>{if(!x) throw Error("Inconsistent issuer relationship evidence.");};
  const text=x=>typeof x==="string" && x.trim()===x && x.length>0 && x.length<=180;
  const day=x=>text(x) && /^\d{4}-\d\d-\d\d$/.test(x) &&
    Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10)===x;
  const count=x=>Number.isSafeInteger(x) && x>=0 && x<1e9;
  const percent=x=>Number.isFinite(x) && x>=0 && x<=100;
  const unique=new Set(), prior=new Map();
  const result=[];
  for(const r of filed) {
    const {cik,period,kind}=r;
    valid(text(kind) && Object.hasOwn(relationshipIssuers,cik) && Object.hasOwn(relationshipKinds,kind) &&
      day(period) && period<=r.filed && (r.form==="10-K" || (kind==="auditor" && r.form==="8-K")));
    const key=[cik,kind,period].join("/");
    valid(!unique.has(key));
    unique.add(key);
    const item={...r,issuer:relationshipIssuers[cik],label:relationshipKinds[kind]};
    if(kind==="competition") {
      valid(text(r.scope) && text(r.competitor) && r.competitor!==cik &&
        Object.hasOwn(relationshipIssuers,r.competitor));
      // A missing comparison is legitimate. A supplied comparison that cannot
      // be corroborated must never look like a successful unpaired lookup.
      item.other=null;
      item.comparisonIssue=null;
      // Only the later receipt carries comparison metadata. A common calendar
      // year or a name match cannot establish a reciprocal statement.
      if(r.comparison!==undefined) {
        const match=r.comparison;
        valid(match && day(match.period) && day(match.otherPeriod) &&
          typeof match.earlierFiling==="string" && /^\d{10}-\d\d-\d{6}$/.test(match.earlierFiling));
        const other=result.find(x=>x.kind===kind && x.cik===r.competitor && x.competitor===cik &&
          x.accession===match.earlierFiling && x.filed<r.filed &&
          x.period===match.otherPeriod && period===match.period);
        if(other) {
          valid(!other.other);
          item.other={...other};
          other.other=r;
        } else {
          item.comparisonIssue="Comparison withheld. The referenced earlier filing and both fiscal periods could not be matched.";
          delete item.comparison;
        }
      }
    } else if(kind==="auditor") {
      valid(Array.isArray(r.events) && r.events.length>0);
      let last="";
      for(const e of r.events) {
        valid(Array.isArray(e) && e.length===3 && day(e[0]) && e[0]>=period &&
          e[0]<=r.filed && e[0]>last && text(e[2]) &&
          (r.form==="8-K"?["Dismissal","Engagement"].includes(e[1]):e[1]==="Audit report"));
        last=e[0];
      }
      if(r.form==="10-K") {
        valid(r.events.length===1 && Number.isInteger(r.since) && r.since>=1800 &&
          r.since<=Number(period.slice(0,4)));
        const action=prior.get(cik);
        if(action && action.events.some(e=>e[1]==="Engagement" && e[2]===r.events[0][2] &&
            e[0].slice(0,4)===String(r.since))) item.engagement=action;
      } else {
        valid(r.since==null);
        prior.set(cik,r);
      }
    } else if(kind==="subsidiaries") {
      valid(text(r.direct) && r.direct!==item.issuer && count(r.domestic) && count(r.foreign) &&
        Array.isArray(r.entities) && r.entities.length>0);
      const groups=new Map();
      for(const e of r.entities) {
        valid(Array.isArray(e) && text(e[0]) && text(e[1]) && (e.length===2 ||
          (e.length===4 && ["domestic","foreign","all"].includes(e[2]) && count(e[3]))));
        const group=e[2]||"named",old=groups.get(e[0]);
        if(old) valid(old[0]===e[1] && old[1]!==group &&
          [old[1],group].sort().join()==="domestic,foreign");
        groups.set(e[0],[e[1],old?"both":group]);
      }
      const previous=prior.get(cik+"/subs");
      item.named=groups.size;
      item.total=r.domestic+r.foreign;
      if(previous && previous.direct===r.direct && previous.period<period) item.previous=previous;
      prior.set(cik+"/subs",r);
    } else {
      valid(day(r.prior) && r.prior<period && r.unit==="USD thousands" &&
        Array.isArray(r.total) && r.total.length===2 && r.total.every(count) &&
        Array.isArray(r.ventures) && r.ventures.length>0);
      const names=new Set(),sums=[0,0];
      item.interests=r.ventures.map(e=>{
        valid(Array.isArray(e) && e.length===5 && text(e[0]) && !names.has(e[0]));
        names.add(e[0]);
        const [name,a,b,old,amount]=e;
        valid(((a===null && old===null) || (percent(a) && count(old))) && percent(b) && count(amount));
        if(old!==null) sums[0]+=old;
        sums[1]+=amount;
        return {name,a,b,old,amount,points:a===null?null:Number((b-a).toFixed(4))};
      });
      valid(sums.every((sum,i)=>sum===r.total[i]));
    }
    result.push(item);
  }
  return result.reverse();
}

function mountIssuerRelationships(panel) {
  const box=tn("details",undefined,"health-section");
  box.id="issuer-relationships";
  box.append(tn("summary","Competitors · Auditor history · Subsidiaries and ventures"));
  panel.append(box);
  box.ontoggle=()=>{
    if(!box.open || box.childElementCount>1) return;
    const bar=tn("div",undefined,"monitor-controls"),output=tn("div"),status=tn("p","","val-note");
    status.setAttribute("role","status");
    const date=tn("input"),issuer=tn("select"),kind=tn("select"),search=tn("input");
    date.type="date";
    date.max=date.value=report.as_of;
    search.type="search";
    search.maxLength=100;
    for(const [title,control] of [["Filed through",date],["Reporting issuer",issuer],
      ["Relationship",kind],["Name or jurisdiction",search]]) {
      const label=tn("label",title+" ");
      control.setAttribute("aria-label",title);
      label.append(control);
      bar.append(label);
    }
    const number=x=>x==null?"—":x.toLocaleString("en-US");
    const signed=x=>(x>0?"+":"")+number(x);
    const filing=(r,anchor="")=>documentLink(r.form+" · "+r.section+" · "+r.filed,
      r.source+(anchor?"#:~:text="+encodeURIComponent(anchor):""));
    function draw() {
      const oldIssuer=issuer.value,oldKind=kind.value;
      output.replaceChildren();
      issuer.replaceChildren();
      kind.replaceChildren();
      issuer.disabled=kind.disabled=search.disabled=true;
      let records;
      try {records=issuerRelationships(report.issuer_relationships,report.as_of,date.value);}
      catch {
        status.textContent=date.value && date.validity.valid?"Could not verify relationship records.":
          "Choose a filing cutoff through "+report.as_of+".";
        return;
      }
      if(!records.length) {status.textContent="No relationship filings at this cutoff.";return;}
      const ids=[...new Set(records.map(r=>r.cik))];
      for(const cik of ids) issuer.add(new Option(relationshipIssuers[cik],cik));
      if(ids.includes(oldIssuer)) issuer.value=oldIssuer;
      const selected=records.filter(r=>r.cik===issuer.value);
      const kinds=[...new Set(selected.map(r=>r.kind))];
      for(const k of kinds) kind.add(new Option(relationshipKinds[k],k));
      if(kinds.includes(oldKind)) kind.value=oldKind;
      issuer.disabled=kind.disabled=search.disabled=false;
      const q=search.value.trim().toLowerCase();
      const matches=(...values)=>values.join(" ").toLowerCase().includes(q);
      const pct=x=>x==null?"—":x.toFixed(1)+"%";
      let shown=0;
      for(const r of selected.filter(x=>x.kind===kind.value)) {
        const lead=tn("p"),body=tn("div");
        const table=(headers,rows)=>{
          if(rows.length) {
            shown+=rows.length;
            body.append(terminalTable(headers,rows));
          }
        };
        let anchor;
        if(r.kind==="competition") {
          const name=relationshipIssuers[r.competitor];
          if(!matches(name,r.scope)) continue;
          anchor=name;
          table(["Named company","Issuer description","Other company’s filing"],[
            [name,r.scope,r.other?documentLink(r.other.period+" · filed "+r.other.filed,
              r.other.source+"#:~:text="+encodeURIComponent(r.issuer)):
                (r.comparisonIssue || "No reciprocal filing in this selection")]]);
          body.append(tn("p","Each issuer describes its own competition. Fiscal year endings differ. "+
            "These statements establish neither market share nor comparable valuation.","val-note"));
        } else if(r.kind==="auditor") {
          anchor=r.events[0][2];
          table(["Date","Event","Firm","Corroboration"],r.events.filter(e=>matches(...e)).map(e=>
            [e[0],e[1],e[2],r.engagement?filing(r.engagement):"—"]));
          if(r.since) body.append(tn("p","The audit report states service since "+r.since+
            ". The report signature date and engagement date are separate events.","val-note"));
        } else if(r.kind==="subsidiaries") {
          anchor=r.direct;
          const prev=r.previous;
          const change=prev?" · "+signed(r.total-prev.domestic-prev.foreign)+" from "+prev.period:"";
          body.append(tn("p",r.direct+" is a direct subsidiary of "+r.issuer+". The partnership reports "+
            number(r.domestic)+" domestic and "+number(r.foreign)+" foreign subsidiaries ("+number(r.total)+change+
            "). "+r.named+" additional entities named in the exhibit. Group counts can overlap. Do not sum these rows.","val-note"));
          table(["Named entity","Organization","Subsidiary scope","Reported count","Evidence"],
            r.entities.filter(e=>matches(e[0],e[1],e[2])).map(e=>[e[0],e[1],e[2]||"Named only",number(e[3]),
              documentLink("Exhibit 21.1",r.source+"#:~:text="+encodeURIComponent(e[0]))]));
        } else {
          anchor="Unconsolidated Co-Investment Ventures";
          body.append(tn("p","Investments and advances · "+r.unit+" · full table "+number(r.total[0])+
            " on "+r.prior+" and "+number(r.total[1])+" on "+r.period+
            ". Ownership changes are percentage points. A dash preserves a missing comparison. No control inferred.","val-note"));
          table(["Venture",r.prior,r.period,"Δ pp","Prior amount","Amount"],
            r.interests.filter(e=>matches(e.name)).map(e=>[e.name,pct(e.a),pct(e.b),
              e.points==null?"—":signed(e.points),number(e.old),number(e.amount)]));
        }
        if(!body.querySelector("table")) continue;
        lead.append(tn("span",(r.form==="8-K"?"First event ":"Period ended ")+r.period+" · "),
          filing(r,anchor),tn("span"," · "),documentLink(r.accession,r.index));
        output.append(lead,body);
      }
      for(const c of output.querySelectorAll("th:first-child,td:first-child")) {
        c.style.whiteSpace="normal";
        c.style.overflowWrap="anywhere";
      }
      status.textContent="CIK "+issuer.value+" · "+shown+" matching rows · Selected historical filings before "+
        report.as_of+". Check the filing index for amendments. This collection does not establish current relationships.";
    }
    date.oninput=search.oninput=draw;
    issuer.onchange=kind.onchange=()=>{search.value="";draw();};
    box.append(bar,status,output);
    draw();
  };
}


// The schedule reconciles to outstanding face value. The balance sheet records
// term debt after discounts, issuance costs and hedge accounting adjustments.
function reportedCapitalStructure(records,before,through) {
  const rows=filedRecords(records,before,through);
  const annual=[],issues=[],seen=new Set();
  const check=x=>{if(!x) throw Error("Check capital structure source, units and reconciliation.");};
  const amount=x=>Number.isSafeInteger(x) && Math.abs(x)<1e10;
  const day=x=>typeof x==="string" && /^\d{4}-\d\d-\d\d$/.test(x) &&
    Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10)===x;
  for(const r of rows) {
    check(r.issuer==="Apple Inc." && r.cik==="0000320193" && r.unit==="USD millions" &&
      day(r.period) && r.period<=r.filed && amount(r.principal) && r.principal>0 &&
      !seen.has(r.accession) && !seen.has(r.form+"/"+r.period));
    seen.add(r.accession);
    seen.add(r.form+"/"+r.period);
    if(r.form==="8-K") {
      check(Array.isArray(r.series) && r.series.length>0 && r.series.length<=50);
      const dates=new Set();
      let principal=0,annualCoupon=0;
      for(const series of r.series) {
        check(Array.isArray(series) && series.length===3);
        const [due,bps,face]=series;
        check(day(due) && due>r.period && !dates.has(due) &&
          Number.isInteger(bps) && bps>=0 && bps<=10000 && amount(face) && face>0);
        dates.add(due);
        principal+=face;
        annualCoupon+=bps*face;
      }
      check(principal===r.principal && Number.isSafeInteger(annualCoupon));
      issues.push({...r,coupon:annualCoupon/10000,rate:annualCoupon/principal/100});
      continue;
    }
    check(r.form==="10-K" && Array.isArray(r.due) && r.due.length===6 &&
      r.due.every(x=>amount(x) && x>=0) && r.due.reduce((a,b)=>a+b,0)===r.principal);
    check([r.discount,r.hedging,r.paid,r.retained,r.oci,r.equity].every(amount) &&
      [r.current,r.noncurrent,r.carrying,r.commercial,r.assets,r.liabilities].every(x=>amount(x) && x>=0) &&
      Number.isInteger(r.cpRate) && r.cpRate>=0 && r.cpRate<=10000);
    check(r.principal+r.discount+r.hedging===r.carrying &&
      r.current+r.noncurrent===r.carrying && r.paid+r.retained+r.oci===r.equity &&
      r.liabilities+r.equity===r.assets && r.carrying+r.commercial<=r.liabilities);
    const issue=issues.find(x=>x.accession===r.issue);
    if([r.issue,r.newPrincipal,r.earlierPrincipal].some(x=>x!==undefined))
      check(issue && issue.period<=r.period && issue.principal===r.newPrincipal &&
        amount(r.earlierPrincipal) && r.earlierPrincipal>=0 && r.earlierPrincipal+r.newPrincipal===r.principal);
    const debt=r.carrying+r.commercial,capital=debt+r.equity;
    annual.push({...r,issue,debt,capital,share:capital>0 && r.equity>=0?100*debt/capital:null});
  }
  return {annual:annual.sort((a,b)=>b.period.localeCompare(a.period)),issues};
}

function mountCapitalStructure(panel) {
  const box=tn("details",undefined,"health-section");
  box.id="reported-capital-structure";
  box.append(tn("summary","Apple · Reported debt, equity and note maturities"));
  panel.append(box);
  box.ontoggle=()=>{
    if(!box.open || box.childElementCount>1) return;
    const bar=tn("div",undefined,"monitor-controls"),date=tn("input"),scope=tn("select"),period=tn("select"),
      output=tn("div"),note=tn("p","","val-note");
    date.type="date";
    date.max=date.value=report.as_of;
    note.setAttribute("role","status");
    for(const [label,key] of [["Book capitalization","book"],["Debt reconciliation","debt"],
      ["Principal payments","due"],["Issued series","series"]]) scope.add(new Option(label,key));
    for(const [label,ctrl] of [["Documents filed through",date],["Measure",scope],["Fiscal period",period]]) {
      const field=tn("label",label+" ");
      ctrl.setAttribute("aria-label",label);
      field.append(ctrl);
      bar.append(field);
    }
    const amount=x=>x==null?"—":x.toLocaleString("en-US",{maximumFractionDigits:4});
    function draw() {
      output.replaceChildren();
      const selected=period.value;
      period.replaceChildren();
      period.disabled=true;
      let result;
      try {result=reportedCapitalStructure(report.issuer_debt_series,report.as_of,date.value);}
      catch {
        note.textContent=date.value && date.validity.valid?"Could not reconcile the filed capital structure.":
          "Choose a filing cutoff through "+report.as_of+".";
        return;
      }
      const {annual,issues}=result;
      const series=scope.value==="series";
      note.textContent="Apple Inc. · CIK 0000320193 · USD millions · SEC documents before "+report.as_of+".";
      if(!series) {
        period.add(new Option("Compare periods",""));
        for(const r of annual) period.add(new Option(r.period,r.period));
        if(annual.some(r=>r.period===selected)) period.value=selected;
        period.disabled=!annual.length;
      }
      const rows=series?issues:annual.filter(r=>!period.value || r.period===period.value);
      if(!rows.length) {
        note.textContent+=" No matching document at this cutoff.";
        return;
      }
      if(series) for(const r of rows) {
        output.append(tn("p","Issued "+r.period+" · Senior unsecured notes · Semiannual interest on May 12 and November 12."),
          terminalTable(["Maturity","Stated coupon","Issued principal","Annual coupon"],
            r.series.map(([due,bps,face])=>[due,(bps/100).toFixed(3)+"%",amount(face),amount(face*bps/10000)])),
          tn("p","Original principal "+amount(r.principal)+" · Weighted coupon "+r.rate.toFixed(3)+
            "% · Annualized coupon "+amount(r.coupon)+". Based on original face amounts. Subsequent balances and actual interest expense can differ.","val-note"));
      } else if(scope.value==="due") {
        output.append(tn("p","Future face amounts at each fiscal year-end. Compare schedules separately. The same maturities can recur across filings.","val-note"));
        for(const r of rows) output.append(terminalTable(
          ["Schedule at",...r.due.map((_,i)=>i===5?"Thereafter":String(Number(r.period.slice(0,4))+i+1)),"Total"],
          [[r.period,...r.due.map(amount),amount(r.principal)]]));
      } else {
        const debt=scope.value==="debt";
        const measures=debt?[
          ["Term principal","principal"],["Premium, discount and issuance costs","discount"],
          ["Hedge adjustments","hedging"],["Carrying value","carrying"],["Current portion","current"],
          ["Noncurrent portion","noncurrent"],["Commercial paper","commercial"],
          ["Paper weighted rate","cpRate"],["Total borrowings","debt"]
        ]:[
          ["Term debt carrying value","carrying"],["Commercial paper","commercial"],["Total borrowings","debt"],
          ["Common stock and paid-in capital","paid"],["Retained earnings / deficit","retained"],
          ["Accumulated other comprehensive income / loss","oci"],["Book equity","equity"],
          ["Borrowings plus book equity","capital"],["Debt share of book capital","share"]
        ];
        output.append(terminalTable(["Measure",...rows.map(r=>r.period)],measures.map(([label,key])=>[
          label,...rows.map(r=>key==="cpRate"?(r.cpRate/100).toFixed(2)+"%":
            key==="share"?(r.share==null?"—":r.share.toFixed(2)+"%"):amount(r[key]))])),
          tn("p","Senior unsecured term notes plus unsecured commercial paper. Debt share uses carrying value and book equity. "+
            "Other liabilities and market valuations are excluded. Negative book equity suppresses the ratio.","val-note"));
        if(debt) for(const r of rows) if(r.issue) {
          const link=tn("p",r.period+" · Prior series "+amount(r.earlierPrincipal)+" + new series "+amount(r.newPrincipal)+
            " = "+amount(r.principal)+" principal · ");
          link.append(documentLink("Issue terms",r.issue.source));
          output.append(link);
        }
      }
      for(const r of rows) {
        const line=tn("p",r.period+" · "+r.form+" filed "+r.filed+" · ");
        line.append(documentLink(r.section,r.source),tn("span"," · "),documentLink(r.accession,r.index));
        output.append(line);
      }
    }
    date.oninput=scope.onchange=period.onchange=draw;
    box.append(bar,note,output);
    draw();
  };
}

// Ellomay 20-F, R3 (consolidated position) and R9 (Note 3). Keep the
// original EUR, convenience USD and comparative EUR columns in thousands.
// Each representative rate has a dollar numerator and a one-euro denominator.
function statementFxCatalogue() {
  const common = {
    cik:"0000946394", issuer:"Ellomay Capital Ltd.", form:"20-F", standard:"IFRS",
    section:"Consolidated statements of financial position", scale:1000,
    base:"EUR", quote:"USD", kind:"reference_fixing", units:"quote_per_base",
    recorded:"2026-12-26T07:27:29Z"
  };
  const lines = [
    ["CashAndCashEquivalents", "Cash and cash equivalents"],
    ["CurrentRestrictedCashAndCashEquivalents", "Restricted cash"],
    ["CurrentAssets", "Total current assets"],
    ["NoncurrentAssets", "Total non-current assets"],
    ["Assets", "Total assets"],
    ["CurrentLiabilities", "Total current liabilities"],
    ["NoncurrentLiabilities", "Total non-current liabilities"],
    ["Liabilities", "Total liabilities"],
    ["EquityAttributableToOwnersOfParent", "Total equity attributed to shareholders of the Company"],
    ["NoncontrollingInterests", "Non-Controlling Interest"],
    ["Equity", "Total equity"],
    ["EquityAndLiabilities", "Total liabilities and equity"]
  ];
  return [
    {...common, accession:"0001213900-25-037643", document:"ea0238513-20f_ellomay.htm",
      filed:"2025-04-30", accepted:"2025-04-30T16:20:22-04:00", end:"2024-12-31",
      fixing:"2024-12-31", rate:"1.041", note:"Note 3 · Presentation Currency",
      lines:lines.map(([tag, label]) => [tag, tag==="CurrentAssets" ? "Total Current assests" :
        tag==="NoncurrentLiabilities" ? "Total Non-current liabilities" : label]),
      amounts:[
        [41134,42819,51127], [656,683,810], [62848,65422,93776], [614409,639578,519076],
        [677257,705000,612852], [86675,90227,88661], [461297,480193,399092],
        [547972,570420,487753], [118622,123480,114995], [10663,11100,10104],
        [129285,134580,125099], [677257,705000,612852]
      ]},
    {...common, accession:"0001213900-26-050533", document:"ea0286054-20f_ellomay.htm",
      filed:"2026-05-01", accepted:"2026-04-30T19:32:38-04:00", end:"2025-12-31",
      fixing:"2025-12-31", rate:"1.174", note:"Note 3 · Convenience Translation", lines,
      amounts:[
        [87614,102871,41134], [656,770,656], [114196,134082,62848], [729319,856322,614409],
        [843515,990404,677257], [92016,108039,86675], [586359,688467,461297],
        [678375,796506,547972], [140588,165071,118622], [24552,28827,10663],
        [165140,193898,129285], [843515,990404,677257]
      ]}
  ];
}

// Products use integral euro cents and thousandths of a USD per EUR. Keep all
// five product decimals. No quote inversion, substitute date or rounding.
function statementFxProduct(amount, rate) {
  if (typeof amount !== "string" || !/^-?(0|[1-9]\d{0,14})(\.\d{1,2})?$/.test(amount))
    throw Error("Enter euros with up to 15 whole digits and two decimals, without separators.");
  if (typeof rate !== "string" || !/^[1-9]\d{0,3}\.\d{3}$/.test(rate))
    throw Error("Check the published precision of the dollar rate.");
  const [whole, part = ""] = amount.split(".");
  const cents = BigInt(whole + part.padEnd(2, "0"));
  if (cents === 0n && amount.startsWith("-")) throw Error("Enter zero without a minus sign.");
  const result = cents * BigInt(rate.replace(".", ""));
  const digits = (result < 0n ? -result : result).toString().padStart(6, "0");
  return (result < 0n ? "-" : "") + digits.slice(0, -5) + "." + digits.slice(-5);
}

function statementFxReview(records, before, through,
    {knownThrough = null, fixing = "", base = "EUR", quote = "USD", kind = "reference_fixing"} = {}) {
  const day = d => terminalFilingDay(d) && d >= "1900-01-01";
  if (!day(before) || !day(through) || through >= before || (knownThrough !== null && !day(knownThrough)) ||
      (fixing !== "" && !day(fixing))) throw Error("Check filing, recording and fixing dates.");
  if (base !== "EUR" || quote !== "USD" || kind !== "reference_fixing")
    throw Error("Only the issuer’s direct USD per EUR reference rate is available.");
  const editions = checkedPublicRecords(records, before, through, {
    "0001213900-25-037643":["2025-04-30", 0x013b4afd],
    "0001213900-26-050533":["2026-05-01", 0x9b245721]
  });
  const results = [];
  let prior;
  for (const r of editions) {
    if (knownThrough !== null && knownThrough < r.recorded.slice(0, 10)) continue;
    if (r.base !== base || r.quote !== quote || r.kind !== kind || r.fixing !== r.end ||
        r.scale !== 1000 || r.amounts.length !== r.lines.length)
      throw Error("Check the unit and exact year-end fixing.");
    const fields = new Map();
    const rows = r.lines.map(([tag, label], index) => {
      const [eur, usd, comparative] = r.amounts[index];
      if (![eur, usd, comparative].every(Number.isSafeInteger) || fields.has(tag))
        throw Error("Check the statement amount and IFRS tag.");
      const native = BigInt(eur) * 1000n;
      const product = statementFxProduct(native.toString(), r.rate);
      // The source columns are whole thousands and the rate has three places.
      // Their product in USD units must therefore be an exact integer.
      if (!product.endsWith(".00000")) throw Error("Check the translation scale.");
      const calculated = BigInt(product.split(".")[0]);
      const difference = BigInt(usd) * 1000n - calculated;
      if (![calculated, difference].every(v => Number.isSafeInteger(Number(v))))
        throw Error("Statement amount exceeds exact export limits.");
      const row = {tag:"ifrs-full:" + tag, label, eur, usd, comparative,
        calculated:Number(calculated), difference:Number(difference)};
      if (prior && prior.get(tag)?.eur !== comparative)
        throw Error("Review the prior EUR column against the preceding statement.");
      fields.set(tag, row);
      return row;
    });
    for (const key of ["eur", "usd", "comparative"]) {
      const v = tag => fields.get(tag)[key];
      if (v("CurrentAssets") + v("NoncurrentAssets") !== v("Assets") ||
          v("CurrentLiabilities") + v("NoncurrentLiabilities") !== v("Liabilities") ||
          v("NoncontrollingInterests") + v("EquityAttributableToOwnersOfParent") !== v("Equity") ||
          v("Liabilities") + v("Equity") !== v("EquityAndLiabilities") ||
          v("EquityAndLiabilities") !== v("Assets"))
        throw Error("The consolidated statement totals do not reconcile.");
    }
    prior = fields;
    if (fixing && fixing !== r.fixing) continue;
    const root = r.source.slice(0, r.source.lastIndexOf("/") + 1);
    const {amounts, lines, ...receipt} = r;
    results.push({...receipt, rows, statement:root+"R3.htm", policy:root+"R9.htm",
      comparativeEnd:(Number(r.end.slice(0, 4)) - 1) + "-12-31", before, through, knownThrough});
  }
  return results.reverse();
}

function statementFxCSV(r) {
  return [["Issuer","CIK","Form","Standard","Statement","Period end","Statement label","IFRS QName",
    "EUR thousands","USD thousands as presented","Calculated USD","Presented less calculated USD",
    "Comparative end","Comparative EUR thousands","Rate","Base","Quote","Units","Rate type","Fixing date",
    "Policy","Filed","EDGAR accepted","Recorded UTC","Accession","SEC index","Original filing","Statement link",
    "Rate note","Report before","Public through","Recorded through"],
    ...r.rows.map(row => [r.issuer,r.cik,r.form,r.standard,r.section,r.end,row.label,row.tag,
      row.eur,row.usd,row.calculated,row.difference,r.comparativeEnd,row.comparative,r.rate,r.base,
      r.quote,r.units,r.kind,r.fixing,r.note,r.filed,r.accepted,r.recorded,r.accession,r.index,r.source,
      r.statement,r.policy,r.before,r.through,r.knownThrough])];
}

function mountStatementFx(panel) {
  const box = tn("details", undefined, "health-section");
  box.id = "statement-fx";
  box.append(tn("summary", "Balance sheet translation · Ellomay Capital · EUR to USD"));
  panel.append(box);
  const before = report.as_of, records = statementFxCatalogue();
  const through = tn("input"), clock = tn("select"), known = tn("input"), fixing = tn("select");
  const amount = tn("input"), result = tn("output"), controls = tn("div", undefined, "monitor-controls");
  const status = tn("p", "", "val-note"), evidence = tn("div"), calculator = tn("div", undefined, "monitor-controls");
  const save = tb("Export statement check", () => draw(true));
  const label = (name, control) => {
    const node = tn("label", name + " ");
    control.setAttribute("aria-label", name);
    node.append(control);
    return node;
  };
  status.setAttribute("role", "status");
  through.type = known.type = "date";
  if (terminalFilingDay(before))
    through.value = through.max = new Date(Date.parse(before) - 86400000).toISOString().slice(0, 10);
  clock.add(new Option("Public record", "public"));
  clock.add(new Option("Known to this catalogue", "known"));
  known.value = records[0].recorded.slice(0, 10);
  const knownLabel = label("Recorded through", known);
  controls.append(label("Public through", through), label("Availability", clock), knownLabel,
    label("Statement fixing", fixing), save);
  amount.type = "text";
  amount.autocomplete = "off";
  amount.placeholder = "Exact EUR, e.g. 125.50";
  const clearAmount = () => {
    amount.value = "";
    result.textContent = "";
  };
  calculator.append(label("Local EUR amount", amount), tb("Clear amount", clearAmount), result);
  box.append(tn("p", "Reproduce the issuer’s convenience translation in two consolidated IFRS balance sheets. " +
      "A positive difference means the filing shows more dollars than the displayed rate produces. " +
      "Amounts and rates have limited precision. A difference alone cannot establish an error or a more precise rate.", "val-note"),
    controls, status, calculator, evidence);

  function read() {
    if (report.as_of !== before || !["public", "known"].includes(clock.value))
      throw Error("Check the report and availability mode.");
    return statementFxReview(records, before, through.value,
      {knownThrough:clock.value === "known" ? known.value : null});
  }
  function draw(download = false) {
    const choice = fixing.value;
    knownLabel.hidden = clock.value !== "known";
    evidence.replaceChildren();
    if (!download) clearAmount();
    save.disabled = fixing.disabled = calculator.hidden = true;
    fixing.replaceChildren(new Option("Latest eligible filing", ""));
    let editions;
    try {
      editions = read();
    } catch (error) {
      clearAmount();
      status.textContent = error.message;
      return;
    }
    if (!editions.length) {
      clearAmount();
      status.textContent = "No eligible filing and matching year-end rate under these cutoffs.";
      return;
    }
    fixing.disabled = false;
    for (const r of editions) fixing.add(new Option(r.fixing, r.fixing));
    const r = choice ? editions.find(x => x.fixing === choice) : editions[0];
    if (!r) {
      clearAmount();
      fixing.selectedIndex = -1;
      status.textContent = "That exact fixing is unavailable. Choose another statement.";
      return;
    }
    fixing.value = choice;
    status.textContent = r.end + " · 1 EUR = " + r.rate + " USD · " + r.form + " filed " +
      r.filed + " · EDGAR accepted " + r.accepted + " · recorded " + r.recorded;
    const links = tn("p", "CIK " + r.cik + " · ");
    links.append(documentLink(r.accession, r.index), " · ", documentLink("Original filing", r.source),
      " · ", documentLink("Consolidated position", r.statement), " · ", documentLink(r.note, r.policy));
    const n = value => value.toLocaleString("en-US");
    const table = terminalTable(["Statement line", "EUR thousands", "Filed USD thousands",
        "Calculated USD", "Filed less calculated USD", "Prior EUR thousands", "IFRS tag"],
      r.rows.map(row => [row.label, n(row.eur), n(row.usd), n(row.calculated),
        n(row.difference), n(row.comparative), row.tag]));
    table.tabIndex = 0;
    table.setAttribute("role", "region");
    table.setAttribute("aria-label", "IFRS balance sheet translation");
    evidence.append(tn("p", "The calculator uses the displayed reference rate. Your entry stays in this tab and is excluded from the export. " +
        "This rate does not establish a tradable quote or payment amount.", "val-note"), links,
      tn("p", "Filed amounts use thousands. Calculated amounts and differences use whole US dollars. " +
        "The " + r.comparativeEnd + " comparative stays in euros. Assets equal liabilities plus equity in all three columns.", "val-note"), table);
    calculator.hidden = save.disabled = false;
    if (download) {
      amount.oninput();
      terminalCSV(statementFxCSV(r), "ellomay-fx-" + r.fixing + ".csv");
    }
  }
  amount.oninput = () => {
    result.textContent = "";
    if (!amount.value) return;
    try {
      const available = read();
      const row = fixing.value ? available.find(r => r.fixing === fixing.value) : available[0];
      if (!row || fixing.selectedIndex < 0) throw Error("Choose an available statement.");
      result.textContent = statementFxProduct(amount.value, row.rate) + " USD";
    } catch (error) {
      result.textContent = error.message;
    }
  };
  through.oninput = known.oninput = clock.onchange = fixing.onchange = () => draw();
  box.ontoggle = () => { if (box.open) draw(); else clearAmount(); };
  window.addEventListener("pagehide", clearAmount);
  new MutationObserver(() => { if (panel.hidden) clearAmount(); })
    .observe(panel, {attributes:true, attributeFilter:["hidden"]});
}

// Each tuple is a separate observation from the issuer's consolidated annual
// statement. Comparatives are available with this accession, never retroactively.
// Amounts are exactly as displayed in currency millions. See STATEMENT_EDITIONS.md.
const annualSalesCatalogue=Object.freeze([
  // CIK, accession, accepted (New York offset), fiscal year, R table, values newest first.
  ["0000924613","0000924613-24-000013","2024-02-29T11:48:06-05:00",2023,3,[22258,24911,22202]],
  ["0000924613","0000924613-25-000008","2025-03-13T13:24:32-04:00",2024,3,[19220,21138,23761]],
  ["0000924613","0001628280-26-015034","2026-03-05T10:19:13-05:00",2025,3,[19889,19220,21138]],
  ["0001000184","0001104659-26-020058","2026-02-26T07:01:22-05:00",2025,2,[36800,34176,31207]],
  ["0000789019","0001193125-26-323660","2026-07-29T16:08:01-04:00",2026,2,[331839,281724,245122]],
].map(item=>{Object.freeze(item[5]);return Object.freeze(item);}));
const annualSalesRecorded="2026-12-26T04:35:52Z";
function annualSalesScope(cik) {
  // These are three distinct source concepts. Mapping is limited to these
  // statements and dates, not a canonical rule for the general ledger.
  switch(cik) {
    case "0000924613": return {issuer:"Nokia Corporation",form:"20-F",standard:"IFRS",currency:"EUR",
      start:"01-01",end:"12-31",label:"Net sales",tag:"ifrs-full:RevenueFromContractsWithCustomers",
      document:year=>"nok-"+year+"1231.htm"};
    case "0001000184": return {issuer:"SAP SE",form:"20-F",standard:"IFRS",currency:"EUR",
      start:"01-01",end:"12-31",label:"Total revenue",tag:"ifrs-full:Revenue",
      document:year=>"sap-"+year+"1231x20f.htm"};
    case "0000789019": return {issuer:"Microsoft Corporation",form:"10-K",standard:"US GAAP",currency:"USD",
      start:"07-01",end:"06-30",label:"Revenue",tag:"us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax",
      document:year=>"msft-"+year+"0630.htm"};
    default: throw Error("Select a covered annual statement issuer.");
  }
}
function annualSalesEditions(before,through,{cik="",knownThrough=null,latest=false}={}) {
  if (!terminalFilingDay(before) || !terminalFilingDay(through) || through>=before)
    throw Error("Choose a publication date before the report cutoff.");
  if (typeof latest!=="boolean") throw Error("Choose a filing history mode.");
  if (cik!=="") annualSalesScope(cik);
  if (knownThrough!==null && !terminalFilingDay(knownThrough))
    throw Error("Choose a valid research knowledge date.");
  const editions=annualSalesCatalogue.map(([id,accession,accepted,year,table,amounts])=>{
    const scope=annualSalesScope(id);
    return {cik:id,accession,accepted,filed:accepted.slice(0,10),year,table,amounts,
      section:scope.label,form:scope.form,document:scope.document(year)};
  });
  const available=filedRecords(editions,before,through);
  if (knownThrough!==null && knownThrough<annualSalesRecorded.slice(0,10)) return [];
  const rows=[],last=new Map();
  for(const item of available) {
    if (cik && item.cik!==cik) continue;
    const s=annualSalesScope(item.cik);
    const statement=item.source.slice(0,item.source.lastIndexOf("/")+1)+"R"+item.table+".htm";
    for (const [i,amount] of item.amounts.entries()) {
      const period=item.year-i, end=period+"-"+s.end;
      const start=(period-(s.start==="01-01"?0:1))+"-"+s.start;
      const key=[item.cik,s.tag,s.currency,start,end].join("/");
      const previous=last.get(key);
      const row={cik:item.cik,issuer:s.issuer,standard:s.standard,currency:s.currency,
        label:s.label,tag:s.tag,period,start,end,amount,unit:"millions",edition:item.year,
        kind:i===0?"Current year":"Comparative",filed:item.filed,accepted:item.accepted,
        recorded:annualSalesRecorded,accession:item.accession,form:item.form,index:item.index,
        source:item.source,statement,prior:previous?.amount??null,priorAccession:previous?.accession??null,
        change:previous?amount-previous.amount:null};
      rows.push(row);
      last.set(key,row);
    }
  }
  return (latest?[...last.values()]:rows).sort((a,b)=>a.issuer.localeCompare(b.issuer) ||
    b.end.localeCompare(a.end) || b.accepted.localeCompare(a.accepted));
}
function annualSalesExport(rows,before,through,knownThrough) {
  return [["Issuer","CIK","Standard","Form","Statement line","XBRL QName","Period start","Period end",
    "Annual edition","Column","Reported amount","Currency","Unit","Prior edition amount","Change vs prior edition",
    "Prior accession","Filed","EDGAR accepted","Recorded UTC","Accession","SEC index","Statement","Original filing",
    "Snapshot before","Public through","Recorded through","Mapping"],
    ...rows.map(x=>[x.issuer,x.cik,x.standard,x.form,x.label,x.tag,x.start,x.end,x.edition,x.kind,x.amount,
      x.currency,x.unit,x.prior,x.change,x.priorAccession,x.filed,x.accepted,x.recorded,x.accession,
      x.index,x.statement,x.source,before,through,knownThrough,"annual-sales-review-v1"])];
}
function mountAnnualSales(panel) {
  const box=tn("details",undefined,"health-section");
  box.id="statement-editions";
  box.append(tn("summary","Annual revenue · IFRS and US GAAP filing history"));
  panel.append(box);
  box.ontoggle=()=>{
    if (!box.open || box.childElementCount>1) return;
    const controls=tn("div",undefined,"monitor-controls"),summary=tn("p","","val-note"),out=tn("div");
    summary.setAttribute("role","status");
    const issuer=tn("select"),edition=tn("select"),through=tn("input"),clock=tn("select"),known=tn("input");
    const before=report.as_of;
    through.type=known.type="date";
    if (terminalFilingDay(before))
      through.value=through.max=new Date(Date.parse(before)-86400000).toISOString().slice(0,10);
    known.value=annualSalesRecorded.slice(0,10);
    issuer.add(new Option("All covered issuers",""));
    for (const id of new Set(annualSalesCatalogue.map(x=>x[0]))) issuer.add(new Option(annualSalesScope(id).issuer,id));
    clock.add(new Option("Public record","public"));
    clock.add(new Option("Known to this catalogue","known"));
    edition.add(new Option("Every filing","all"));
    edition.add(new Option("Most recent per period","latest"));
    let knownLabel;
    for (const [label,field] of [["Statement issuer",issuer],["Filing history",edition],["Public through",through],
        ["Availability",clock],["Recorded through",known]]) {
      const l=tn("label",label+" ");
      field.setAttribute("aria-label",label);
      l.append(field); controls.append(l);
      if(field===known) knownLabel=l;
    }
    const save=tb("Export filing history",()=>{});
    controls.append(save);
    box.append(controls,summary,out);
    function paint() {
      const knowledge=clock.value==="known"?known.value:null;
      knownLabel.hidden=knowledge===null;
      out.replaceChildren(); save.disabled=true;save.onclick=null;
      let rows;
      try {
        rows=annualSalesEditions(before,through.value,{cik:issuer.value,latest:edition.value==="latest",knownThrough:knowledge});
      } catch (e) {summary.textContent=e.message;return;}
      if (!rows.length) {
        summary.textContent="No matching statement was available under these dates. Catalogue recorded "+annualSalesRecorded+".";
        return;
      }
      const count=new Set(rows.map(x=>x.accession)).size;
      summary.textContent=count+" filings represented · "+rows.length+" annual observations · recorded "+annualSalesRecorded+
        ". Selected consolidated statements only. Published through "+through.value+
        ". Original currency millions. Changes compare the same period across filings."+
        (knowledge===null?" Public record reconstructed from the specified filings.":" Catalogue entries through "+knowledge+".");
      const csv=annualSalesExport(rows,before,through.value,knowledge);
      save.disabled=false;
      save.onclick=()=>terminalCSV(csv,"yelsky-statement-editions-"+through.value+".csv");
      const n=value=>value==null?"—":value.toLocaleString("en-US");
      const table=terminalTable(["Issuer · basis","Fiscal end","Reported","Unit","Previous","Change",
        "Edition","Filed","SEC source","Prior filing"],rows.map(r=>[r.issuer+" · "+r.standard,r.end,n(r.amount),r.currency+" m",n(r.prior),
          r.change>0?"+"+n(r.change):n(r.change),r.edition+" · "+r.kind,r.filed,documentLink(r.label,r.statement),
          r.priorAccession?documentLink(r.priorAccession,"https://www.sec.gov/Archives/edgar/data/"+Number(r.cik)+"/"+
            r.priorAccession.replaceAll("-","")+"/"+r.priorAccession+"-index.htm"):"—"]));
      table.tabIndex=0;
      table.setAttribute("aria-label","Reported annual sales by filing edition");
      out.append(table);
      for (const [accession,r] of new Map(rows.map(x=>[x.accession,x]))) {
        const file=tn("details");
        file.append(tn("summary",r.issuer+" · "+r.form+" · "+r.filed+" · "+r.label),
          tn("p","CIK "+r.cik+" · "+r.tag+" · "+r.standard+" · accepted "+r.accepted+
            ". Amounts are those reported for each fiscal period in this filing."),
          documentLink(accession,r.index),document.createTextNode(" · "),documentLink("Original filing",r.source));
        out.append(file);
      }
      if (rows.some(r=>r.accession==="0000924613-25-000008")) {
        const receipt=rows.find(r=>r.accession==="0000924613-25-000008");
        const notes=receipt.statement.replace("R3.htm","R50.htm");
        const note=tn("p","Nokia re-presented 2023 net sales after separating Submarine Networks. "+
          "The 2024 edition excludes EUR 1,120 million of 2023 discontinued sales. ","val-note");
        note.append(documentLink("Discontinued operations",notes));out.append(note);
      }
      if (rows.some(r=>r.cik==="0001000184"))
        out.append(tn("p","SAP presents Qualtrics separately. These totals exclude discontinued operations and do not use pro forma acquisition revenue.","val-note"));
      out.append(tn("p","No FX conversion or adjustment for acquisitions. Annual periods and recognition policies differ. A revised comparative alone does not imply an accounting error.","val-note"));
    }
    issuer.onchange=edition.onchange=clock.onchange=through.oninput=known.oninput=paint;
    paint();
  };
}

// Three observed presentation changes. The prior edition explains a change
// in scope. Only adjacent columns in the newer filing enter a growth rate.
const bridgeRecorded = "2026-12-26T07:44:06Z";
const threeMBridgeRecorded = "2026-12-26T07:51:51Z";
function statementBridgeCatalogue() {
  const shared = {recorded:bridgeRecorded, standard:"IFRS", form:"20-F", currency:"EUR"};
  const revenue = statementFxCatalogue().map(({cik, issuer, accession, document, filed, accepted, end}, i) => ({
    ...shared, cik, issuer, accession, document, filed, accepted, end,
    section:"Note 18A · Revenues", scale:1000, table:"R24.htm",
    // Most recent year first. An absent subsidy column has no reported amount.
    solar:i ? [25028,22853,29801] : [25373,31813,39601],
    power:i ? [8863,11574,17628] : [15094,17021,12640],
    subsidies:i ? [8936,6040,1406] : null,
    total:i ? [42827,40467,48834] : [40467,48834,52241]
  }));
  const nokia = annualSalesCatalogue.filter(([id,,,year]) => id==="0000924613" && year<=2024)
    .map(([cik, accession, accepted, year, table, values]) => {
      const scope = annualSalesScope(cik);
      return {...shared, cik, issuer:scope.issuer, accession, document:scope.document(year),
        filed:accepted.slice(0,10), accepted, end:year+"-12-31", section:scope.label,
        scale:1000000, tag:scope.tag, table:"R"+table+".htm", total:[...values],
        discontinued:year===2024 ? [1059,1120,1150] : null};
    });
  // The 2024 10-K carries both comparative periods on a continuing basis.
  // Note 2 separately reports net sales of the discontinued operation.
  const company = {recorded:threeMBridgeRecorded,standard:"US GAAP",form:"10-K",
    cik:"0000066740",issuer:"3M Company",currency:"USD",section:"Net sales",
    scale:1000000,tag:"us-gaap:Revenues",table:"R3.htm"};
  return [...revenue,...nokia,
    {...company,accession:"0000066740-24-000016",document:"mmm-20231231.htm",
      filed:"2024-02-07",accepted:"2024-02-07T09:25:16-05:00",end:"2023-12-31",
      total:[32681,34229,35355],discontinued:null},
    {...company,accession:"0000066740-25-000006",document:"mmm-20241231.htm",
      filed:"2025-02-05",accepted:"2025-02-05T09:57:15-05:00",end:"2024-12-31",
      total:[24575,24610,26161],discontinued:[1987,8071,8068]}
  ];
}

function statementBridges(before, through, {kind="ellomay", knownThrough=null,
    records=statementBridgeCatalogue(), fxRecords=statementFxCatalogue()} = {}) {
  const day = d => terminalFilingDay(d) && d >= "1900-01-01";
  if (!day(before) || !day(through) || through>=before || (knownThrough!==null && !day(knownThrough)))
    throw Error("Choose valid publication and catalogue dates before reviewing statements.");
  if (!["ellomay","nokia","3m","currency"].includes(kind)) throw Error("Choose a statement comparison.");
  const recorded = kind==="3m" ? threeMBridgeRecorded : bridgeRecorded;
  const review = {kind, before, through, knownThrough, recorded};
  if (knownThrough!==null && knownThrough<recorded.slice(0,10)) return null;
  if (kind==="currency") {
    const [now, old] = statementFxReview(fxRecords,before,through,{knownThrough});
    if (!old) return null;
    if (now.cik!==old.cik || now.comparativeEnd!==old.end || now.units!==old.units)
      throw Error("Check issuer, period and exchange rate direction.");
    const previous = new Map(old.rows.map(r => [r.tag,r]));
    const priorRate = Number(old.rate.replace(".","")), currentRate = Number(now.rate.replace(".",""));
    const rows = now.rows.map(r => {
      const p = previous.get(r.tag);
      if (!p || p.eur!==r.comparative) throw Error("Unmatched balance sheet comparative.");
      // EUR thousands times USD thousandths per EUR yields exact USD units.
      const movement = (r.eur-p.eur)*priorRate;
      const rateEffect = r.eur*(currentRate-priorRate);
      const residual = r.difference-p.difference;
      const change = (r.usd-p.usd)*1000;
      if (![movement,rateEffect,residual,change].every(Number.isSafeInteger) ||
          change!==movement+rateEffect+residual) throw Error("Unreconciled USD change.");
      return {label:r.label, priorLabel:p.label, tag:r.tag, priorEUR:p.eur, currentEUR:r.eur,
        priorUSD:p.usd, currentUSD:r.usd, priorDifference:p.difference, currentDifference:r.difference,
        movement,rateEffect,residual,change};
    });
    return {...review, old, now, rows};
  }
  const cik = {ellomay:"0000946394",nokia:"0000924613","3m":"0000066740"}[kind];
  const [old, now] = checkedPublicRecords(records,before,through,{
    "0001213900-25-037643":["2025-04-30",0xb7dc0138],
    "0001213900-26-050533":["2026-05-01",0x814081aa],
    "0000924613-24-000013":["2024-02-29",0xf6573d7a],
    "0000924613-25-000008":["2025-03-13",0x82a89c6d],
    "0000066740-24-000016":["2024-02-07",0xd2ba46b6],
    "0000066740-25-000006":["2025-02-05",0x1268bf18]
  }).filter(r => r.cik===cik);
  if (!now) return null;
  for (const filing of [old,now]) {
    const root = filing.source.slice(0,filing.source.lastIndexOf("/")+1);
    filing.statement = root+filing.table;
    if (filing.discontinued) {
      if (kind==="nokia") filing.policy = root+"R20.htm";
      filing.reconciliation = root+(kind==="nokia" ? "R50.htm" : "R12.htm");
    }
  }
  const year = Number(now.end.slice(0,4));
  if (old.end!==(year-1)+"-12-31" || old.scale!==now.scale || old.currency!==now.currency ||
      old.standard!==now.standard || old.form!==now.form || old.tag!==now.tag)
    throw Error("Incompatible filing periods or reporting units.");
  const measures = now.discontinued ? [["total","Net sales"]] : [
    ["solar","Solar electricity"], ["power","Gas and power"], ["subsidies","Subsidies"],
    ["total","Total revenues"], ["residual","Total less components"]
  ];
  function value(doc,key,i) {
    if (key!=="residual") return doc[key]?.[i] ?? null;
    const components = doc.subsidies ? [doc.solar,doc.power,doc.subsidies] : [doc.solar,doc.power];
    return doc.total[i]-components.reduce((sum,amounts) => sum+amounts[i],0);
  }
  const rows = [];
  for (const i of [0,1]) {
    const excluded = now.discontinued?.[i+1] ?? null;
    if (old.total[i]-now.total[i+1] !== (excluded ?? 0))
      throw Error("The two revenue scopes do not reconcile.");
    for (const [key,label] of measures) {
      const current = value(now,key,i), prior = value(now,key,i+1), earlier = value(old,key,i);
      const change = current-prior;
      const growth = key!=="residual" && prior>0 ? Number((100*change/prior).toFixed(6)) : null;
      rows.push({key,label,year:year-i,current,prior,earlier,excluded,
        recast:earlier===null ? null : prior-earlier,change,growth});
    }
  }
  return {...review, old, now, rows};
}

// This index identifies reviewed, dated presentation changes. A shared SEC
// tag, an issuer name or the size of a change cannot establish a scope break.
// The affected fields below are the lines re-presented in both income
// statements. Net income attributable to the parent retains both operations.
function annualPresentationColumns(cik) {
  if (!(typeof cik==="string" || Number.isSafeInteger(cik)) || !/^\d{1,10}$/.test(cik) ||
      String(cik).padStart(10,"0")!=="0000066740") return null;
  return {
    kind:"3m", original:"0000066740-24-000016", revision:"0000066740-25-000006",
    // Note 1 of the FY2021 10-K, USD millions. Prior and adjusted
    // columns are separate from the later discontinued operations.
    pension:{
      accession:"0000066740-22-000010",filed:"2022-02-09",
      source:"https://www.sec.gov/Archives/edgar/data/66740/000006674022000010/R11.htm",
      editions:{
        "0001558370-20-000581":["2020-02-06",2019,0],
        "0001558370-21-000737":["2021-02-04",2020,0],
        "0000066740-22-000010":["2022-02-09",2021,1]
      },
      first:[2018,2019],
      amounts:{
        pretax_income:[[7000,5712,6711],[5643,6795,7204]],
        tax_expense:[[1637,1130,1318],[1114,1337,1285]],
        net_income:[[5349,4570,5384],[4517,5449,5921]],
        retained_earnings:[[40636,42135,43761],[42130,43821,45821]]
      }
    },
    // Each 10-K supplies three years. Bind an observation to its edition
    // even if a later publication reproduced the exact same amount.
    editions:{
      "0000066740-23-000014":["2023-02-08",2022,0],
      "0000066740-24-000016":["2024-02-07",2023,0],
      "0000066740-25-000006":["2025-02-05",2024,1],
      "0000066740-26-000014":["2026-02-03",2025,1]
    },
    // USD millions, original FY2020–23 and continuing FY2022–25.
    // ResearchAndDevelopmentExpense comes from Note 1. The statement
    // includes additional related expenses, a different issuer concept.
    first:[2020,2022],
    amounts:{
      revenue:[[32184,35355,34229,32681],[26161,24610,24575,24948]],
      cost_of_revenue:[[16605,18795,19232,18477],[15853,14983,14447,14991]],
      selling_general_administrative:[[6929,7197,9049,21526],[7232,19198,4221,3997]],
      research_development:[[1100,1200,1100,1000],[800,700,700,null]],
      operating_income:[[7161,7369,6539,-9128],[4369,-10689,4822,4629]],
      pretax_income:[[6795,7204,6392,-9688],[4204,-11271,4819,4213]],
      tax_expense:[[1337,1285,612,-2691],[188,-2867,804,1003]],
      net_income:[[5449,5921,5777,-6995],[5777,-6995,4173,3250]]
    }
  };
}

// A purported earlier release cannot borrow the latest column from a
// 10-K that was not public at a selected cutoff. A date filter may be
// turned back after the complete series has already been opened.
function presentationColumnDay(spec,period,key) {
  if (!spec || !Object.hasOwn(spec.amounts,key)) return null;
  for (const [filed,last,basis] of Object.values(spec.editions))
    if (basis===1 && period===last+"-12-31") return filed;
  return null;
}

function presentationEdition(spec,accession) {
  return typeof accession==="string" && Object.hasOwn(spec.editions,accession)
    ? spec.editions[accession] : null;
}

function pensionColumn(spec,period,key,receipt,value,start) {
  const policy=spec.pension, year=Number(period.slice(0,4));
  if (!policy || !Object.hasOwn(policy.amounts,key) || year<2018 || year>2021) return;
  const early=presentationEdition(policy,receipt?.accession);
  const later=presentationEdition(spec,receipt?.accession);
  // Later annual reports can repeat the adjusted column. A balance can
  // appear as an opening retained earnings line in the equity statement.
  if (!early && !later) return;
  const [filed,last,method]=early || later;
  const adjusted=early?method:1;
  const amount=policy.amounts[key][adjusted][year-policy.first[adjusted]];
  if (receipt.filed!==filed || period!==year+"-12-31" ||
      receipt.form!==undefined && receipt.form!=="10-K" ||
      start!=null && (key==="retained_earnings" || start!==year+"-01-01") ||
      year>last || year<last-(key==="retained_earnings"?3:2) ||
      !Number.isFinite(amount) || value!==amount*1e6) return null;
  return adjusted;
}

function pensionComparison(spec,period,prior,lines,previous,before) {
  const policy=spec?.pension;
  if (!policy || before<=policy.filed || !["2019-12-31","2020-12-31","2021-12-31"].includes(period)) return null;
  const fields=Object.keys(policy.amounts).filter(key=>{
    const x=lines.find(r=>r.key===key), y=previous.find(r=>r.key===key);
    if (!x?.url || !y?.url) return false;
    const a=pensionColumn(spec,period,key,x,x.value,x.start);
    const b=pensionColumn(spec,prior,key,y,y.value,y.start);
    return a==null || b==null || a!==b;
  });
  if (!fields.length) return null;
  return {kind:"pension",fields,filed:policy.filed,accession:policy.accession,source:policy.source};
}

function matchesPresentationColumn(spec,period,key,receipt,value,start) {
  if (pensionColumn(spec,period,key,receipt,value,start)===null) return false;
  const edition=presentationEdition(spec,receipt?.accession);
  if (!edition || !Object.hasOwn(spec.amounts,key)) return true;
  const [filed,last,basis]=edition,year=Number(period.slice(0,4));
  const millions=spec.amounts[key][basis][year-spec.first[basis]];
  // The FY2025 note defines R&D but supplies no separate numeric series.
  if (key==="research_development" && last===2025) return false;
  return receipt.filed===filed && (receipt.form===undefined || receipt.form==="10-K") &&
    year<=last && year>=last-2 && period===year+"-12-31" &&
    (start==null || start===year+"-01-01") &&
    Number.isFinite(millions) && value===millions*1e6;
}

// 3M Note 2 identifies discontinued net income and PP&E payments and
// states that consolidated cash flows were not separated. In these three
// columns sales and operating income exclude the discontinued business.
// A later 10-K/A is not itself proof of how the issuer treated those lines.
function mixedAnnualScope(spec,period,line,before) {
  if (spec?.kind!=="3m" || !["2022-12-31","2023-12-31","2024-12-31"].includes(period) ||
      !["revenue","operating_income"].includes(line?.key) || !Number.isFinite(line.value) ||
      !terminalFilingDay(line.filed) || !terminalFilingDay(before) || line.filed>=before) return null;
  const accession=spec.revision, filed=spec.editions[accession][0];
  if (filed>=before) return null;
  const edition=presentationEdition(spec,line.accession);
  const verified=edition && matchesPresentationColumn(spec,period,line.key,line,line.value,line.start);
  // An earlier date alone does not establish an original presentation.
  if (verified && edition[2]===0) return null;
  const recast=verified && edition[2]===1;
  const source="https://www.sec.gov/Archives/edgar/data/66740/000006674025000006/R12.htm";
  return {filed,accession,source,reason:recast?
    "Continuing and consolidated operations":"Unverified reporting scope"};
}

function mixedScopeNote(scope) {
  const note=tn("p","3M reports continuing sales and operating income separately. Cash flows and net income "+
    "include discontinued operations in the affected years. Ratios combining those scopes are withheld. ","val-note");
  note.append(documentLink("Discontinued operations · filed "+scope.filed,scope.source));
  return note;
}

// Called by the USD annual filing reader, with an exclusive public cutoff.
// Derive the affected years from the checked same-period reconciliation.
// Never send a future edition to an earlier comparison or factor view.
function annualPresentationReview(cik,before) {
  const spec=annualPresentationColumns(cik);
  if (!spec || !terminalFilingDay(before) || before<"1900-01-01") return null;
  const id=String(cik).padStart(10,"0");
  const through=new Date(Date.parse(before)-86400000).toISOString().slice(0,10);
  const study=statementBridges(before,through,{kind:spec.kind});
  if (!study) return null;
  const {old,now,rows}=study;
  if (old.cik!==id || now.cik!==id || old.accession!==spec.original || now.accession!==spec.revision ||
      now.form!=="10-K" || now.standard!=="US GAAP" || now.currency!=="USD" || !now.reconciliation)
    throw Error("Check the original and revised annual filing scopes.");
  const periods=rows.filter(r=>r.excluded>0 && r.recast===-r.excluded && r.earlier-r.excluded===r.prior)
    .map(r=>(r.year-1)+"-12-31");
  if (!periods.length) throw Error("Check the evidence for discontinued operations.");
  const columns={};
  for (const [key,amounts] of Object.entries(spec.amounts)) {
    if (key==="net_income") continue;
    columns[key]=[{},{}];
    for (const [filed,last,basis] of Object.values(spec.editions)) {
      if (filed>=before) continue;
      for (let year=last-2;year<=last;year++) {
        const amount=amounts[basis][year-spec.first[basis]];
        if (Number.isFinite(amount)) columns[key][basis][year+"-12-31"]=amount*1e6;
      }
    }
  }
  for (const [i,edition] of [old,now].entries())
    if (edition.total.some((n,j)=>columns.revenue[i][(Number(edition.end.slice(0,4))-j)+"-12-31"]!==n*edition.scale))
      throw Error("Check the income statement against the discontinued operations note.");
  return {fields:Object.keys(columns),columns,periods,original:old.accession,originalFiled:old.filed,
    accession:now.accession,filed:now.filed,source:now.reconciliation};
}

function statementBridgeCSV(study) {
  const {kind,old,now,rows} = study;
  const heads = prefix => ["Filed","EDGAR accepted","Recorded UTC","Accession","Index","Original",
    "Statement","Policy","Reconciliation"].map(f => prefix+" "+f);
  const fields = r => [r.filed,r.accepted,r.recorded,r.accession,r.index,r.source,r.statement,
    r.policy??null,r.reconciliation??null];
  const common = [now.issuer,now.cik,now.form,now.standard,kind,now.section,study.before,
    study.through,study.knownThrough,study.recorded,...fields(old),...fields(now)];
  const header = ["Issuer","CIK","Form","Standard","Review","Section","Report before","Public through",
    "Recorded through","Review recorded UTC",...heads("Earlier"),...heads("Later")];
  if (kind==="currency") return [[...header,"Line","Prior label","IFRS QName","Prior fixing","Current fixing",
    "Prior USD per EUR","Current USD per EUR","Rate type","Prior EUR thousands","Current EUR thousands",
    "Prior filed USD thousands","Current filed USD thousands","Prior residual USD","Current residual USD",
    "EUR movement at prior rate USD","Rate effect on current EUR in USD","Residual change USD","Filed change USD"],
    ...rows.map(r => [...common,r.label,r.priorLabel,r.tag,old.fixing,now.fixing,old.rate,now.rate,now.kind,
      r.priorEUR,r.currentEUR,r.priorUSD,r.currentUSD,r.priorDifference,r.currentDifference,
      r.movement,r.rateEffect,r.residual,r.change])];
  return [[...header,"Line","XBRL QName","Currency","Scale","Start","End","Prior start","Prior end",
    "Earlier edition prior","Prior period reclassification","Prior discontinued sales","Later edition prior",
    "Later edition current","Annual change","Growth percent","Basis"],
    ...rows.map(r => [...common,r.label,now.tag??null,now.currency,now.scale,r.year+"-01-01",r.year+"-12-31",
      (r.year-1)+"-01-01",(r.year-1)+"-12-31",r.earlier,r.recast,r.excluded,r.prior,r.current,r.change,r.growth,
      now.discontinued ? "Continuing net sales" : r.key==="residual" ? "Filed total less displayed components" :
        "Subsidies presented separately in later filing"])];
}

function mountStatementBridges(panel) {
  const box = tn("details",undefined,"health-section"), controls = tn("div",undefined,"monitor-controls");
  const before = report.as_of, select = tn("select"), through = tn("input"), clock = tn("select"), known = tn("input");
  const output = tn("div"), status = tn("p","","val-note"), save = tb("Export comparison",() => draw(true));
  box.id = "statement-bridges";
  status.setAttribute("role","status");
  box.append(tn("summary","Statement changes · revenue classification and currency"),controls,status,output);
  panel.append(box);
  function field(text,element) {
    const label = tn("label",text+" ");
    element.setAttribute("aria-label",text);
    label.append(element);
    controls.append(label);
    return label;
  }
  select.add(new Option("Ellomay · revenue","ellomay"));
  select.add(new Option("Nokia · net sales","nokia"));
  select.add(new Option("3M · net sales","3m"));
  select.add(new Option("Ellomay · EUR and USD balances","currency"));
  field("Comparison",select);
  through.type = known.type = "date";
  if (terminalFilingDay(before))
    through.value = through.max = new Date(Date.parse(before)-86400000).toISOString().slice(0,10);
  field("Public through",through);
  clock.add(new Option("Public record","public"));
  clock.add(new Option("Known to this catalogue","known"));
  field("Availability",clock);
  known.value = bridgeRecorded.slice(0,10);
  const knownLabel = field("Recorded through",known);
  controls.append(save);
  const amt = x => x==null ? "—" : x.toLocaleString("en-US");
  function draw(download=false) {
    knownLabel.hidden = clock.value!=="known";
    save.disabled = true;
    output.replaceChildren();
    let study;
    try {
      if (before!==report.as_of || !["known","public"].includes(clock.value))
        throw Error("Check the open report and availability mode.");
      study = statementBridges(before,through.value,{kind:select.value,
        knownThrough:clock.value==="known" ? known.value : null});
    } catch (error) {
      status.textContent = error.message;
      return;
    }
    if (!study) {
      status.textContent = "Two eligible filings are required. No comparison under these cutoffs.";
      return;
    }
    const {old,now,kind,rows} = study;
    const fx = kind==="currency";
    const unit = fx ? "Changes in USD" : now.currency+(now.scale===1000000 ? " millions" : " thousands");
    status.textContent = now.issuer+" · CIK "+now.cik+" · "+now.standard+" · "+unit+" · Review recorded "+study.recorded;
    let grid;
    if (fx) {
      output.append(tn("p",old.end+" to "+now.end+" · USD per EUR rose from "+old.rate+" to "+now.rate+
        ". Translate the euro change at the earlier rate, then apply the rate change to the ending euro amount. "+
        "The remaining difference is the change in the residual from using the displayed amounts and rates.","val-note"));
      grid = terminalTable(["Statement line","EUR change at earlier rate","Rate effect","Residual change","Filed USD change"],
        rows.map(r => [r.label,amt(r.movement),amt(r.rateEffect),amt(r.residual),amt(r.change)]));
    } else {
      output.append(tn("p","Annual growth uses two adjacent years from the later filing. The first two amount columns "+
        "show the prior year as previously reported and the signed adjustment to the new presentation. "+
        "A dash means no separate amount or applicable comparison.","val-note"));
      grid = terminalTable(["Year","Line","Earlier filing prior","Presentation change",...(now.discontinued ? ["Discontinued"] : []),
        "Later filing prior","Current","Annual change","Growth"],
        rows.map(r => [r.year,r.label,amt(r.earlier),amt(r.recast),...(now.discontinued ? [amt(r.excluded)] : []),
          amt(r.prior),amt(r.current),amt(r.change),r.growth===null ? "—" : r.growth.toFixed(3)+"%"]));
    }
    grid.tabIndex = 0;
    grid.setAttribute("role","region");
    grid.setAttribute("aria-label","Statement change calculations");
    output.append(grid,tn("p",fx ?
      "These are convenience translations. The rate effect does not establish a realized currency gain or a cash flow. "+
      "The export includes the original figures in thousands and each residual in whole dollars." : now.discontinued ?
      (kind==="nokia" ? "Nokia reported Submarine Networks as discontinued. " :
        "3M separated Solventum on April 1, 2024. Note 2 reports the discontinued operation separately. ")+
      "Subtract discontinued sales from the earlier total to reach the continuing comparative. "+
      "The reclassification already includes that subtraction." :
      "Note 18A presents subsidies separately. No allocation to individual activities is inferred. "+
      "The 2023 components in the later filing exceed its total by EUR 1,000. The reported total remains the basis for growth.","val-note"));
    for (const receipt of [old,now]) {
      const link = tn("p",receipt.form+" filed "+receipt.filed+" · EDGAR accepted "+receipt.accepted+" · ");
      link.append(documentLink(receipt.accession,receipt.index)," · ",documentLink("Original",receipt.source),
        " · ",documentLink(receipt.section,receipt.statement));
      if (receipt.policy) link.append(" · ",documentLink(receipt.note || "Discontinued operations",receipt.policy));
      if (receipt.reconciliation) link.append(" · ",documentLink("Reconciliation",receipt.reconciliation));
      output.append(link);
    }
    save.disabled = false;
    if (download) terminalCSV(statementBridgeCSV(study),"statement-"+kind+"-"+through.value+".csv");
  }
  through.oninput = known.oninput = clock.onchange = select.onchange = () => draw();
  box.ontoggle = () => { if (box.open) draw(); };
}

function initDisclosurePairs() {
  const panel=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  panel.id="disclosure-pairs";
  const file=tn("input"), day=tn("input"), pick=tn("select"), result=tn("div"), status=tn("p");
  status.setAttribute("role","status");
  file.type="file";
  file.accept=".json";
  day.type="date";
  day.value=day.max=report.as_of;
  for (const [title,field] of [["Disclosure JSON ",file],["Known through ",day],["Evidence ",pick]]) {
    const label=tn("label",title);
    label.append(field);
    controls.append(label);
  }
  let records=null, version=0;
  function render() {
    pick.replaceChildren();
    result.replaceChildren();
    pick.onchange=null;
    status.textContent="";
    if (!records) return;
    try {
      if (!day.value || !day.validity.valid) throw Error("Choose a date through "+report.as_of+".");
      const visible=disclosureRows(records,day.value);
      status.textContent=visible.length+" records visible · analyst supplied · no completion or deployment inferred.";
      if (!visible.length) return;
      for (const [i,{r}] of visible.entries()) pick.add(new Option((i+1)+" · "+r.issuer+" · "+r.document+" · "+r.known,i));
      const pair=tn("div");
      function show() {
        const {r,label,english}=visible[pick.selectedIndex];
        pair.replaceChildren(tn("p",r.source+" · "+r.document+" · published "+r.published+" · known "+r.known),
          terminalTable(["Original · "+r.anchor,label],[[r.original,english]]));
        for(const cell of pair.querySelectorAll("td,th")) {
          cell.style.whiteSpace="pre-wrap";
          cell.style.overflowWrap="anywhere";
          cell.style.width="50%";
          cell.style.textAlign="left";
        }
      }
      result.append(pair);
      pick.onchange=show;
      show();
      for (const [key,title,headers] of [
        ["tender","Tender events",["Offer","Event","Bidder","Target","Start","End","Disclosed terms"]],
        ["proceeds","Placement proceeds · signed difference in disclosed units",["As of","Placement","Use","Unit","Planned","Actual","Plan − actual"]]
      ]) {
        const entries=visible.flatMap(({r,[key]:fields},i)=>fields?
          [[tb(String(i+1),()=>{pick.selectedIndex=i;show();}),r.issuer,r.known,...fields]]:[]);
        if (entries.length) result.append(tn("h3",title),terminalTable(["Evidence","Issuer","Known",...headers],entries));
      }
    } catch (e) { status.textContent=e.message; }
  }
  function clear() {
    version++;
    records=null;
    file.value="";
    render();
  }
  file.onchange=async()=>{
    const input=file.files[0];
    clear();
    const id=version;
    if (!input) return;
    local.open=true;
    try {
      if (input.size>1048576) throw Error();
      const parsed=JSON.parse(await input.text());
      if (id!==version) return;
      if (!Array.isArray(parsed)) throw Error();
      records=parsed;
      render();
    } catch { if(id===version) status.textContent="Use a disclosure JSON array up to 1 MiB."; }
  };
  day.oninput=render;
  const help=tn("details");
  help.append(tn("summary","Import fields and conventions"),
    tn("p","Use one JSON object per anchored passage in an array. Required text fields are issuer, source, document, anchor, original, published and known. Use YYYY-MM-DD dates. Optional english requires englishAnchor, englishKnown and translation (submitted, human or AI). Derived text never changes the original."),
    tn("p","Optional tender object fields are offer, event (offer, amendment, withdrawal or result), bidder, target, terms, start and end. Optional proceeds fields are placement (public or private), use, asOf, unit, planned and actual. Use whole amounts as digit strings in identical units or null for unknown actuals. A difference does not establish available cash."));
  controls.append(tb("Clear disclosures",clear));
  panel.append(tn("summary","Bilingual disclosures · Tender offers and proceeds · Issuer relationships"));
  mountIssuerRelationships(panel);
  mountFilingLanguages(panel);
  mountPublicOffers(panel);
  mountProceedsAllocation(panel);
  mountCapitalStructure(panel);
  const local=tn("details");
  local.append(tn("summary","Optional local disclosures"),
    tn("p","Open permitted local extracts. Review original and English evidence side by side. Document labels come from your file. Records stay in this tab.","val-note"),
    controls,help,status,result);
  panel.append(local);
  $("view-identity").append(panel);
  mountAnnualSales($("view-identity"));
  mountStatementFx($("view-identity"));
  mountStatementBridges($("view-identity"));
}

// Inspect the SEC annual extract already selected by metrics.py. Field names
// describe that extract only. They are not approved cross-taxonomy mappings.
// Restrict accepted source pairs to research.metrics.TAGS, checked against
// the publisher in browser_issuer_accounts.py. Never infer a field from its label.
const issuerAccountTags={
  "revenue":["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet"],
  "operating_income":["OperatingIncomeLoss"],
  "net_income":["NetIncomeLoss"],
  "operating_cash":["NetCashProvidedByUsedInOperatingActivities"],
  "capex":["PaymentsToAcquirePropertyPlantAndEquipment"],
  "depreciation_amortization":["DepreciationDepletionAndAmortization", "DepreciationDepletionAndAmortizationPropertyPlantAndEquipment"],
  "assets":["Assets"],
  "liabilities":["Liabilities"],
  "gross_profit":["GrossProfit"],
  "cost_of_revenue":["CostOfRevenue", "CostOfGoodsAndServicesSold"],
  "research_development":["ResearchAndDevelopmentExpense"],
  "selling_general_administrative":["SellingGeneralAndAdministrativeExpense"],
  "interest_expense":["InterestExpenseNonOperating", "InterestExpense"],
  "current_assets":["AssetsCurrent"],
  "current_liabilities":["LiabilitiesCurrent"],
  "property_plant_equipment":["PropertyPlantAndEquipmentNet"],
  "retained_earnings":["RetainedEarningsAccumulatedDeficit"],
  "investing_cash":["NetCashProvidedByUsedInInvestingActivities"],
  "financing_cash":["NetCashProvidedByUsedInFinancingActivities"],
  "pretax_income":["IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest", "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments"],
  "tax_expense":["IncomeTaxExpenseBenefit"],
  "equity":["StockholdersEquity"],
  "cash":["CashAndCashEquivalentsAtCarryingValue"],
  "debt_current":["LongTermDebtCurrent"],
  "debt_noncurrent":["LongTermDebtNoncurrent"]
};
// Conflicting concepts are inspection evidence only. Never choose the largest,
// last or only visible candidate as a substitute for the published line.
function salesComparisons(cik,history,before) {
  const day=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0,10)===s;
  if (!day(before) || !day(report.as_of) || before>report.as_of || typeof cik!=="string" ||
      !/^\d{10}$/.test(cik) || !Number(cik) || !Array.isArray(history)) return [];
  const rows=[];
  for (const year of history) {
    const review=year?.revenue_review;
    if (!review || !Array.isArray(review.observations) ||
        !day(year.period_end) || year.period_end>=before) continue;
    const observed=new Map();
    let complete=true;
    for (const o of review.observations) {
      const days=(Date.parse(o?.end)-Date.parse(o?.start))/86400000;
      if (o?.cik!==cik || o.taxonomy!=="us-gaap" || o.unit!=="USD" ||
          (o.currency!==undefined && o.currency!=="USD") || !issuerAccountTags.revenue.includes(o.tag) ||
          !Number.isFinite(o.value) || Math.abs(o.value)>Number.MAX_SAFE_INTEGER ||
          !["10-K","10-K/A"].includes(o.form) || !day(o.start) || o.end!==year.period_end ||
          !day(o.filed) || o.filed<o.end || o.filed>=before || !(days>=330 && days<=380) ||
          typeof o.accession!=="string" || !/^\d{10}-\d\d-\d{6}$/.test(o.accession) ||
          !Number(o.accession.slice(0,10)) || !Number(o.accession.slice(-6))) {
        complete=false;
        continue;
      }
      const {filed,accession,form,start,end,tag,value}=o;
      const url="https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+
          accession.replaceAll("-","")+"/"+accession+"-index.htm";
      if (o.source_url!=null && o.source_url!==url) { complete=false;continue; }
      const fact={cik,start,end,tag,value,form,filed,accession,url};
      observed.set(JSON.stringify(fact),fact);
    }
    const items=[...observed.values()];
    const selected=year.evidence?.revenue;
    const match=o=>selected?.accession===o.accession && selected.filed===o.filed &&
      selected.tag===o.tag && o.tag==="Revenues" && year.values?.revenue===o.value &&
      year.period_starts?.revenue===o.start && (selected.start==null || selected.start===o.start);
    const aligned=complete && issuerRevenueEligible(cik,year,before) &&
      review.status==="aligned" && review.reason==="comparative_edition" &&
      items.filter(match).length===1 && items.filter(o=>o.tag==="Revenues" &&
        o.accession===selected.accession).length===1;
    const withheld=complete && review.status==="withheld" && review.reason==="unresolved_scope" &&
      !selected && year.values?.revenue==null;
    for (const item of items) {
      const status=aligned?(match(item)?"Selected comparative":"Other disclosure"):
        withheld?"Withheld · unresolved scope":"Source only";
      rows.push({...item,status});
    }
  }
  return rows.sort((a,b)=>b.end.localeCompare(a.end)||b.filed.localeCompare(a.filed)||
      b.accession.localeCompare(a.accession)||a.tag.localeCompare(b.tag)||a.value-b.value);
}
function salesComparisonCSV(observations,before) {
  return [["CIK","Fiscal start","Fiscal end","Taxonomy","Tag","Unit","Value","Form","Filed",
      "Accession","SEC index","Review","Filed before","Snapshot cutoff","Snapshot ID"],
    ...observations.map(o=>[o.cik,o.start,o.end,"us-gaap",o.tag,"USD",o.value,o.form,o.filed,
      o.accession,o.url,o.status,before,report.as_of,report.snapshot_id])];
}

function issuerAccounts(row, packet, before) {
  const validDay=d=>typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  if (!validDay(before) || !validDay(report.as_of) || before>report.as_of)
    throw Error("Enter a filing cutoff no later than "+report.as_of+".");
  if (!report.snapshot_id || packet?.snapshot_id!==report.snapshot_id || packet.as_of!==report.as_of ||
      !annualPacketOwner(row,packet))
    throw Error("Issuer history does not match this publication.");
  // Do not substitute the embedded latest values when no eligible year remains.
  const history=consistentFilingHistory(row,packet.history).map(h=>{
    const evidence={};
    for (const [key,r] of Object.entries(h?.evidence||{})) {
      const stock=["assets","current_assets","property_plant_equipment","cash","debt_current","debt_noncurrent",
        "current_liabilities","liabilities","retained_earnings","equity"].includes(key);
      if(r?.cik!=null && (!(typeof r.cik==="string" || Number.isSafeInteger(r.cik)) ||
         !/^\d{1,10}$/.test(r.cik) || Number(r.cik)!==Number(row.cik))) continue;
      if(r?.end!=null && r.end!==h.period_end || r?.form!=null && !["10-K","10-K/A"].includes(r.form)) continue;
      if(r?.start!=null) {
        const days=1+(Date.parse(h.period_end)-Date.parse(r.start))/86400000;
        if(stock || !validDay(r.start) || !(days>=350 && days<=380)) continue;
      }
      if (r && Object.hasOwn(issuerAccountTags,key) && issuerAccountTags[key].includes(r.tag) &&
          (r.taxonomy===undefined || r.taxonomy==="us-gaap") &&
          (r.unit===undefined || r.unit==="USD") && (r.currency===undefined || r.currency==="USD"))
        evidence[key]=r;
    }
    return {...h,evidence};
  });
  const years=history.length?annualReceipts({cik:row.cik,history},before)
    .filter(y=>y.lines.some(r=>r.url)):[];
  // PP&E payments are subtracted as positive outlays. Keep the reported
  // sign and receipt in Cash, but never turn a negative payment into inflow.
  for (const year of years) {
    const payment=year.lines.find(r=>r.key==="capex")?.value;
    if (!Number.isFinite(payment) || payment<0)
      year.calculations.find(c=>c.name==="Free cash flow").value=null;
  }
  let ttm=null, eps=null, trailingScope=null, operatingCash=null;
  const q=row.quarterly_filing;
  // The panel has its own date. Reuse the Filing panel's validated
  // issuer and SEC index proof without adding an inferred CIK to the
  // stored 10-Q or taking its dates from another panel.
  const bad=filingDateConflicts([row,...packet.history],publishedFilingDays);
  const visible=q?.filed<before && !bad.has(q.accession);
  const view=visible && report.sec_issuers?terminalFilingView(row,before):null;
  if (visible) eps=report.sec_issuers?view?.bridge??null:quarterlyShareBridge(q,row);
  if (years.length && visible && (!report.sec_issuers || view?.filing) &&
      filingIdentity(row,q) && !Object.values(row.trailing?.evidence||{}).some(list=>Array.isArray(list) &&
        list.some(item=>bad.has(item?.accession)))) {
    if (typeof trailingStatementScope==="function")
      trailingScope=trailingStatementScope(row,years[0].period,q.period_end,before);
    if (trailingScope?.paymentOnly || !trailingScope && row.trailing?.status==="available") {
      try {
        const b=periodBridge({...row,history},before);
        if (b.ttm && b.year===years[0].period) ttm=b;
        if (b.year===years[0].period) operatingCash=b.operatingCash;
      } catch { /* The annual snapshot and interim evidence need not overlap. */ }
    }
  }
  const original=originalAnnualPackets.get(packet);
  return {row,years,ttm,eps,trailingScope,operatingCash,sales:salesComparisons(row.cik,history,before),
    issuerRevenue:reviewedIssuerRevenue(row.cik,
      original?consistentFilingHistory(row,original.history):history,before)};
}

function issuerAccountComparison(entries,before) {
  if(!terminalFilingDay(before) || !terminalFilingDay(report.as_of) || before>report.as_of)
    throw Error("Enter a filing cutoff no later than "+report.as_of+".");
  if(!report.snapshot_id || !entries.every(({issuer,packet})=>packet?.snapshot_id===report.snapshot_id &&
      packet.as_of===report.as_of && annualPacketOwner(issuer,packet)))
    throw Error("Issuer history does not match this publication.");
  // Reconcile all claims before dropping a peer. A conflict can belong
  // to a joint filing. Never retry either issuer with the original packet.
  const group=comparedFilings(entries), accounts=[], omitted=[];
  for(const {issuer,packet} of group.entries) {
    if(group.held && !annualPacketOwner(issuer,packet)) {
      // Some legacy packets lose every confirming receipt for the
      // latest period. No other period can establish the missing owner.
      omitted.push(issuer.ticker+" · "+issuer.cik);
      continue;
    }
    accounts.push(issuerAccounts(issuer,packet,before));
  }
  return {accounts,omitted,held:group.held};
}

// Decompose the reported return using matched SEC receipts, never a quote
// or an imputed opening balance. The two fiscal ends can use different filings.
function issuerReturnDrivers(years) {
  return years.map((year,i)=>{
    const prior=years[i+1],period=year.period;
    const missing=reason=>({period,reason,inputs:[]});
    if(!prior || prior.period!==year.prior) return missing("No comparable opening year");
    if(year.mixedScope) {
      // ROA and ROE can still be computed directly from independently
      // matched consolidated amounts. This is not a DuPont attribution.
      const direct=name=>year.calculations.find(c=>c.name===name)?.value??null;
      return {...missing(year.mixedScope.reason),roa:direct("ROA"),roe:direct("ROE")};
    }
    const inputs=[];
    for(const y of [year,prior]) {
      const keys=y===year?["net_income","revenue","assets","equity"]:["assets","equity"];
      const receipts=keys.map(key=>y.lines.find(r=>r.key===key));
      if(!receipts.every(r=>r?.url && Number.isFinite(r.value)))
        return missing("Incomplete inputs · "+y.period);
      if(receipts.some(r=>r.accession!==receipts[0].accession || r.filed!==receipts[0].filed))
        return missing("Different filings · "+y.period);
      const starts=new Set(receipts.map(r=>r.start).filter(date=>date!=null));
      if(starts.size>1) return missing("Different duration starts · "+y.period);
      if(y===year && starts.size && Date.parse([...starts][0])-Date.parse(prior.period)!==86400000)
        return missing("Duration does not follow the opening balance · "+prior.period);
      for(const r of receipts) inputs.push({...r,period:y.period});
    }
    const [profit,sales,assets,equity,openingAssets,openingEquity]=inputs.map(r=>r.value);
    if(!(sales>0)) return missing("Nonpositive revenue");
    if(Math.min(assets,equity,openingAssets,openingEquity)<=0)
      return missing("Nonpositive assets or equity");
    const meanAssets=(assets+openingAssets)/2, meanEquity=(equity+openingEquity)/2;
    const margin=profit/sales*100,turnover=sales/meanAssets,multiplier=meanAssets/meanEquity;
    const roa=profit/meanAssets*100,roe=profit/meanEquity*100;
    const agrees=(a,b)=>Number.isFinite(b) && Math.abs(a-b)<=1e-10*Math.max(1,Math.abs(a));
    if(![meanAssets,meanEquity,margin,turnover,multiplier,roa,roe].every(Number.isFinite) ||
       !agrees(roa,margin*turnover) || !agrees(roe,margin*turnover*multiplier))
      return missing("Calculation does not reconcile");
    const pension=year.presentation?.kind==="pension" && year.presentation.fields.includes("net_income");
    return {period,inputs,margin,turnover,multiplier,roa,roe,...(pension?{presentation:year.presentation}:{})};
  });
}

// Attribute the change in margin × turnover × multiplier. Average over
// all six factor replacement orders, giving each interaction equal treatment.
function issuerReturnChanges(drivers) {
  return drivers.slice(0,-1).map((current,i)=>{
    const prior=drivers[i+1], dates={period:current.period,from:prior.period};
    const fail=reason=>({...dates,reason});
    if(current.reason || prior.reason) return fail(current.reason||prior.reason);
    if(current.presentation) return fail("Pension accounting changed");
    const gap=(Date.parse(current.period)-Date.parse(prior.period))/86400000;
    if(!(gap>=350 && gap<=380) || current.inputs.length!==6 || prior.inputs.length!==6)
      return fail("Need adjacent complete years");
    if(current.inputs.some((input,j)=>input.tag!==prior.inputs[j].tag))
      return fail("SEC tag changed");
    for(const j of [2,3]) {
      const opening=current.inputs[j+2],closing=prior.inputs[j];
      if(opening.period!==prior.period || opening.period!==closing.period || opening.value!==closing.value ||
         opening.accession!==closing.accession || opening.filed!==closing.filed)
        return fail("Opening balance differs from prior close");
    }
    const a=[prior.margin,prior.turnover,prior.multiplier],b=[current.margin,current.turnover,current.multiplier];
    const pieces=a.map((value,k)=>{
      const j=(k+1)%3, l=(k+2)%3;
      return (b[k]-value)*(2*a[j]*a[l]+a[j]*b[l]+b[j]*a[l]+2*b[j]*b[l])/6;
    });
    const delta=current.roe-prior.roe,sum=pieces.reduce((total,value)=>total+value,0);
    if(!Number.isFinite(delta) || !Number.isFinite(sum) ||
       Math.abs(sum-delta)>1e-9*Math.max(1,Math.abs(delta))) return fail("Attribution does not reconcile");
    return {...dates,delta,margin:pieces[0],turnover:pieces[1],multiplier:pieces[2]};
  });
}

// Balance-sheet long-term debt only. No short-term borrowings, debt
// substitutes, investments or estimated portions enter this comparison.
function issuerDebtHistory(years) {
  const rows=years.map(year=>{
    const {period,lines}=year;
    const item=key=>lines.find(r=>r.key===key && r.url && r.comparable!==false && Number.isFinite(r.value));
    const current=item("debt_current"),later=item("debt_noncurrent");
    const unavailable=reason=>({period,reason,inputs:[]});
    if(!current || !later) return unavailable("Missing debt portion");
    const matches=r=>r && r.filed===current.filed && r.accession===current.accession;
    if(!matches(later)) return unavailable("Debt portions from different filings");
    const total=current.value+later.value;
    if(current.value<0 || later.value<0 || !Number.isFinite(total)) return unavailable("Check debt amounts");
    const inputs=[current,later],notes=[];
    const cash=item("cash"),equity=item("equity");
    let afterCash=null,multiple=null;
    if(matches(cash) && cash.value>=0) {
      inputs.push(cash);
      afterCash=total-cash.value;
    } else notes.push("Check cash receipt");
    if(matches(equity) && equity.value>0 && Number.isFinite(total/equity.value)) {
      inputs.push(equity);
      multiple=total/equity.value;
    } else notes.push("Check equity receipt or sign");
    return {period,inputs,notes,current:current.value,later:later.value,total,afterCash,multiple};
  });
  return rows.map((r,i)=>{
    const prior=rows[i+1];
    const comparable=Number.isFinite(r.total) && Number.isFinite(prior?.total) &&
      years[i].prior===prior.period;
    return {...r,change:comparable?r.total-prior.total:null};
  });
}

function issuerTagHistory(years,key) {
  const facts=years.map(y=>({period:y.period,...y.lines.find(r=>r.key===key)}));
  const tags=new Set(facts.filter(r=>r.url).map(r=>r.tag));
  return {facts,state:tags.size>1?"Tag changed":!tags.size?"No receipt":
    facts.some(r=>!r.url)?"Coverage gap":facts.length===1?"Single receipt":"Same tag"};
}

// Annual cash bridge. Each measure has an independent evidence set so a
// missing revenue fact cannot erase an otherwise supported cash-flow value.
function issuerCashConversion(years) {
  const ratio=(x,y)=>y>0?x/y:null;
  const outlay=(x,y)=>y>=0?statementFCF(x,y):null;
  const measures=[
    ["Operating cash","USD","operating_cash",x=>x],
    ["PP&E payments","USD","capex",x=>x>=0?x:null],
    ["Free cash flow","USD","operating_cash capex",outlay],
    ["Capex / revenue","%","capex revenue",(x,y)=>x>=0?ratio(100*x,y):null],
    ["FCF margin","%","operating_cash capex revenue",(x,y,z)=>y>=0?ratio(100*(x-y),z):null],
    ["Cash conversion","×","operating_cash net_income",ratio],
    ["Net income less operating cash","USD","net_income operating_cash",(x,y)=>x-y],
    ["Current ratio","×","current_assets current_liabilities",(x,y)=>x>=0?ratio(x,y):null],
    ["Cash ratio","×","cash current_liabilities",(x,y)=>x>=0?ratio(x,y):null],
    ["Working capital","USD","current_assets current_liabilities",(x,y)=>x>=0 && y>=0?x-y:null]
  ];
  function cell(y,fields,calculate) {
    if(!y) return {reason:"No adjacent fiscal year"};
    const keys=fields.split(" ");
    if(y.fcfConflict && keys.includes("operating_cash") && keys.includes("capex"))
      return {reason:"Stored free cash flow conflicts with its inputs or was excluded"};
    if(y.mixedScope && keys.includes("revenue")) return {reason:y.mixedScope.reason};
    const inputs=keys.map(key=>y.lines.find(line=>line.key===key));
    if(inputs.some(r=>!r?.url || !Number.isFinite(r.value) || r.comparable===false))
      return {reason:"Missing SEC input"};
    if(!sameAnnualFiling(...inputs)) return {reason:"Different filings or duration starts"};
    const value=calculate(...inputs.map(r=>r.value));
    if(!Number.isFinite(value)) return {reason:"Check sign, denominator or range"};
    return {value,inputs:inputs.map(r=>({...r,period:y.period}))};
  }
  return years.map((y,i)=>{
    const prior=years[i+1]?.period===y.prior?years[i+1]:null;
    const rows=measures.map(([label,unit,fields,calculate])=>{
      const now=cell(y,fields,calculate), previous=cell(prior,fields,calculate);
      let reason=now.reason || previous.reason;
      if(!reason && fields.split(" ").some(key=>y.presentation?.fields.includes(key)))
        reason="Reporting scope changed";
      if(!reason && now.inputs.some((r,j)=>r.tag!==previous.inputs[j].tag)) reason="Tag changed";
      if(!reason && now.inputs.some(r=>r.start && Date.parse(r.start)-Date.parse(prior.period)!==86400000))
        reason="Fiscal start differs";
      const delta=reason?null:now.value-previous.value;
      if(!reason && !Number.isFinite(delta)) reason="Outside numeric range";
      return {label,unit,now:now.value??null,previous:previous.value??null,change:reason?null:delta,
        reason:reason||"",inputs:[...(now.inputs||[]),...(previous.inputs||[])]};
    });
    return {period:y.period,prior:prior?.period,rows};
  });
}

function issuerAccountPeer(query,selected) {
  const text=query.trim().toUpperCase();
  const cik=/^\d{1,10}$/.test(text)?text.padStart(10,"0"):null;
  const matches=new Map();
  for (const row of report.rows) {
    if (cik?row.cik===cik:row.ticker===text) matches.set(row.cik,row);
  }
  if (matches.size!==1) throw Error(matches.size?"Multiple issuers. Enter a CIK.":"No published issuer matched.");
  const peer=matches.values().next().value;
  if (peer.cik===selected.cik) throw Error("Select a different issuer CIK.");
  return peer;
}

// Legacy SEC publications lack packet CIKs. The URL and snapshot are shared
// context, not evidence that the server returned this company's history.
// Match a filed observation against the independently loaded summary. A
// date or accession alone is insufficient (co-filers and filing agents).
function sharedAnnualObservation(cik,reference,latest) {
  const end=reference.period_end;
  if(!terminalFilingDay(end) || latest?.period_end!==end) return false;
  return Object.entries(reference.evidence||{}).some(([key,summary])=>{
    const proof=latest.evidence?.[key], amount=reference.metrics?.[key];
    if(!proof || !summary || !Number.isFinite(amount) || latest.values?.[key]!==amount ||
       Object.hasOwn(reference.annual_exclusions||{},key) || Object.hasOwn(latest.annual_exclusions||{},key) ||
       typeof summary.tag!=="string" || !/^[a-zA-Z][a-zA-Z0-9]*$/.test(summary.tag) ||
       !terminalFilingDay(summary.filed) || summary.filed<end || summary.filed>=report.as_of ||
       typeof summary.accession!=="string" || !/^\d{10}-\d{2}-\d{6}$/.test(summary.accession) ||
       !Number(summary.accession.slice(0,10)) || !Number(summary.accession.slice(-6))) return false;
    return proof.accession===summary.accession && proof.filed===summary.filed && proof.tag===summary.tag &&
      [summary,proof].every(r=>(r.cik===undefined || (typeof r.cik==="string" || Number.isSafeInteger(r.cik)) &&
        /^\d{1,10}$/.test(r.cik) && Number(r.cik)===Number(cik)) &&
        (r.end===undefined || r.end===end) && (r.value===undefined || r.value===amount));
  });
}

function legacyAnnualOwner(row,history,comparison) {
  if(!history.length) return row.period_end==null && !Object.keys(row.evidence||{}).length;
  if(comparison) {
    // A deliberate comparison may contain a new fiscal year or amendment.
    // Only use matching observations from the tab's previously checked
    // periods to identify an older packet, never a ticker or the URL.
    const earlier=Array.isArray(row.history)?row.history:[];
    if(history.length>30 || earlier.length>30) return false;
    return history.some(year=>sharedAnnualObservation(row.cik,row,year) ||
      earlier.some(h=>h && sharedAnnualObservation(row.cik,{...h,metrics:h.values},year)));
  }
  return !history.slice(1).some(h=>!terminalFilingDay(h?.period_end) || h.period_end>=row.period_end) &&
    sharedAnnualObservation(row.cik,row,history[0]);
}

// New exports declare their financial directory and require a matching,
// zero-padded CIK on every response. Never downgrade a modern report.
function annualPacketOwner(row,packet,{comparison=false}={}) {
  const cik=row?.cik;
  if(typeof cik!=="string" || !/^\d{10}$/.test(cik) || !Number(cik) ||
     !Array.isArray(packet?.history)) return false;
  // The same ticker-map hash and UTC cutoff can identify multiple reports.
  // Only an explicit vintage comparison can read a different publication.
  const validBuild=id=>typeof id==="string" && /^[a-f0-9]{32}$/.test(id);
  if(report.financial_build_id!==undefined) {
    if(!validBuild(report.financial_build_id) || !validBuild(packet.build_id) ||
       report.financial_history_root===undefined ||
       report.data_build_id!==undefined && report.financial_build_id!==report.data_build_id ||
       !comparison && packet.build_id!==report.financial_build_id) return false;
  } else if(packet.build_id!==undefined && !(comparison && validBuild(packet.build_id) && packet.cik===cik))
    return false;
  if(packet.cik!==undefined || report.financial_history_root!==undefined) {
    if(packet.cik!==cik) return false;
  } else if((report.sec_issuers || row.period_end!==undefined || row.evidence!==undefined) &&
            !legacyAnnualOwner(row,packet.history,comparison)) return false;
  const matches=id=>id===undefined || (typeof id==="string" || Number.isSafeInteger(id)) &&
    /^\d{1,10}$/.test(id) && Number(id)===Number(cik);
  return packet.history.every(h=>h && typeof h==="object" && !Array.isArray(h) &&
    matches(h.cik) && (report.financial_history_root===undefined ||
      Object.values(h.evidence||{}).every(proof=>matches(proof?.cik))));
}

function annualHistoryPath(row) {
  const root=report.financial_history_root ?? "index-financials";
  if(typeof root!=="string" || !/^[^/\\?#%:]+-financials$/.test(root) ||
     typeof row?.cik!=="string" || !/^\d{10}$/.test(row.cik) || !Number(row.cik)) return null;
  const expected=root+"/"+row.cik+".json";
  return row.history_path===expected ? expected : null;
}

// Keep a private reference to unfiltered inputs only while an active
// comparison needs it. Other consumers receive the checked projection.
const originalAnnualPackets=new WeakMap();
async function verifiedAnnualHistory(row) {
  const packet=await issuerAccountHistory(row);
  if(!report.snapshot_id || packet?.snapshot_id!==report.snapshot_id || packet.as_of!==report.as_of ||
      !annualPacketOwner(row,packet)) throw Error("History does not match this issuer and snapshot.");
  const history=issuerRevenueHistory(row.cik,consistentFilingHistory(row,packet.history),report.as_of);
  if (history===packet.history) return packet;
  const view={...packet,history};
  originalAnnualPackets.set(view,packet);
  return view;
}

async function issuerAccountHistory(row) {
  if (!annualHistoryPath(row))
    throw Error("No published annual history for this CIK.");
  const response=await fetch(row.history_path,{mode:"same-origin",redirect:"error",credentials:"omit"});
  if (!response.ok) throw Error("Annual history unavailable.");
  return response.json();
}

function issuerAccountsPanel(row) {
  const panel=tn("details",undefined,"health-section"), form=tn("form",undefined,"monitor-controls");
  panel.id="issuer-accounts";
  const search=tn("input"), before=tn("input"), view=tn("select");
  search.type="search";
  search.maxLength=32;
  search.placeholder="Ticker or CIK";
  before.type="date";
  before.value=before.max=report.as_of;
  function control(text,input) {
    const label=tn("label",text);
    input.setAttribute("aria-label",text);
    label.append(input);
    form.append(label);
  }
  for (const name of ["Income","Balance","Cash","Ratios","ROE drivers","Long-term debt","TTM and EPS","Cash conversion"]) view.append(tn("option",name));
  control("Statement",view);
  control("Filings before",before);
  control("Compare issuer",search);
  const compare=tn("button","Compare","btn secondary");
  compare.type="submit";
  form.append(compare,tb("Clear peer",()=>{search.value="";resetPeer();}));
  const status=tn("p","","val-note"), output=tn("div");
  status.setAttribute("role","status");
  panel.append(tn("summary","Annual accounts · Compare issuers and inspect SEC tags"),form,status,output);
  let request=0, primary=null, peer=null, loading=false;
  const number=v=>Number.isFinite(v)?v.toLocaleString("en-US",{maximumFractionDigits:6}):"—";
  const heading=a=>a.row.ticker+" · "+a.row.cik;
  const dated=a=>heading(a)+" · "+(a.years[0]?.period||"No eligible year");

  function evidence(account,key) {
    const {facts,state}=issuerTagHistory(account.years,key);
    const box=tn("details");
    box.append(tn("summary",state));
    for (const r of facts) {
      const p=tn("p",r.period+" · "+number(r.value)+" · ");
      p.style.overflowWrap="anywhere";
      if (r.url) p.append(r.tag+" · ",filedLink(r,r.filed+" · "+r.accession+" ↗"));
      else p.append("No eligible receipt");
      box.append(p);
    }
    return box;
  }
  function salesEvidence(accounts) {
    for (const account of accounts) {
      const cutoff=before.value;
      const columns=account.issuerRevenue;
      if (columns.length) {
        const review=tn("details",undefined,"issuer-revenue");
        review.append(tn("summary",heading(account)+" · Issuer and segment revenue · "+columns.length+" fiscal years"),
          tn("p","The consolidated statement reports total service revenues and sales. A VITAS receipt covers "+
            "only that segment. Its value is excluded from issuer comparisons. This table shows the filing's "+
            "separate figures in USD and leaves the archive unchanged.","val-note"),
          tb("Export issuer revenue review",()=>terminalCSV(issuerRevenueCSV(columns,cutoff),
            "issuer-revenue-"+account.row.cik+"-"+cutoff+".csv")),
          terminalTable(["Fiscal end","Retained scope","Retained USD","VITAS","Roto-Rooter","Consolidated","Sources"],
            columns.map(o=>{
              const links=tn("div");
              links.append(documentLink("10-K · "+o.filed,o.index)," · ",
                documentLink("Statement",o.statement)," · ",documentLink("Segments",o.segments));
              return [o.end,o.scope,number(o.amount),number(o.vitas),number(o.roto),number(o.total),links];
            })));
        output.append(review);
      }
      const list=account.sales;
      if (!list.length) continue;
      const details=tn("details",undefined,"sales-comparisons");
      details.append(tn("summary",heading(account)+" · Revenue scope · "+list.length+" observations"),
        tn("p","US GAAP · USD · SEC Companyfacts. Distinct concepts can describe a business segment or "+
          "the whole issuer. Only a corroborated comparative enters a disputed annual line. "+
          "Source-only observations cannot resolve a comparison at this cutoff.","val-note"),
        tb("Export revenue evidence",()=>terminalCSV(salesComparisonCSV(list,cutoff),
          "revenue-evidence-"+account.row.cik+"-"+cutoff+".csv")),
        terminalTable(["Fiscal period","USD","Status","SEC tag","Form","Filed · index"],
          list.map(o=>[o.start+" to "+o.end,number(o.value),o.status,o.tag,o.form,
            filedLink(o,o.filed+" · "+o.accession+" ↗")])));
      output.append(details);
    }
  }
  function annual(accounts) {
    const year=accounts.find(a=>a.years.length)?.years[0];
    if (!year) return;
    const ratios=view.value==="Ratios";
    const heads=[ratios?"Calculation":"Published field · USD",...accounts.map(dated)];
    const rows=[];
    if (ratios) {
      heads.push("Basis");
      for (const c of year.calculations) {
        rows.push([c.name+" ("+c.unit+")",...accounts.map(a=>{
          const item=a.years[0]?.calculations.find(r=>r.name===c.name);
          return number(item?.value);
        }),c.formula]);
      }
    } else {
      heads.push(...accounts.map(a=>a.row.ticker+" · SEC history"));
      if (accounts.length===2) heads.push("Latest tags");
      for (const item of year.lines.filter(r=>r.section===view.value)) {
        const lines=accounts.map(a=>a.years[0]?.lines.find(r=>r.key===item.key));
        const cells=[item.key.replaceAll("_"," "),...lines.map(r=>number(r?.value)),
          ...accounts.map(a=>evidence(a,item.key))];
        if (lines.length===2) cells.push(!lines.every(r=>r?.url)?"Missing":
          lines[0].tag===lines[1].tag?"Same tag":"Different tags");
        rows.push(cells);
      }
    }
    const table=terminalTable(heads,rows);
    for (const tr of table.querySelectorAll("tbody tr")) {
      accounts.forEach((a,i)=>{tr.cells[i+1].style.textAlign="right";});
    }
    output.append(table);
    if (ratios) for (const a of accounts) {
      const y=a.years[0];
      if (!y) continue;
      const inputs=tn("details");
      inputs.append(tn("summary",heading(a)+" · Annual inputs and sources"),
        terminalTable(["Fiscal end","Input","USD","SEC tag","Filed · accession"],
          a.years.filter(z=>z===y || z.period===y.prior).flatMap(z=>z.lines.filter(r=>r.url).map(r=>
            [z.period,r.key,number(r.value),r.tag,filedLink(r,r.filed+" · "+r.accession+" ↗")]))));
      output.append(inputs);
    }
    output.append(tn("p",ratios?
      "Free cash flow requires a nonnegative PP&E payment. Cash preserves the signed amount. Returns use mean positive opening and closing balances. Invested capital uses long-term debt including its current portion, plus equity less cash. Effective tax is tax expense over positive pretax income, limited to 0–100%. See annual inputs for dates.":
      "Open SEC history for amounts, original tags, filing dates and accessions by fiscal end. Balance entries are period-end values. Income and cash flows are annual. Matching tags alone do not establish comparability.","val-note"));
  }
  function leverage(accounts) {
    output.append(tn("p","Long-term debt · USD. Total includes both current and noncurrent portions. "+
      "Change uses the previous adjacent fiscal year. Debt less cash deducts cash and equivalents only. "+
      "The multiple uses positive book equity from the same filing. Short-term borrowings are excluded.","val-note"));
    for(const a of accounts) {
      output.append(tn("h3",heading(a)));
      if(!a.years.length) {
        output.append(tn("p","No eligible annual filings."));
        continue;
      }
      const rows=issuerDebtHistory(a.years).map(r=>{
        let evidence=r.reason;
        if(!evidence) {
          evidence=tn("details");
          evidence.append(tn("summary","SEC inputs · "+r.inputs.length),
            terminalTable(["Tag","USD","Filed · accession"],r.inputs.map(line=>[
              line.tag,number(line.value),filedLink(line,line.filed+" · "+line.accession+" ↗")
            ])));
          if(r.notes.length) evidence.append(tn("p",r.notes.join(" · "),"val-note"));
        }
        const delta=(r.change>0?"+":"")+number(r.change);
        return [r.period,number(r.current),number(r.later),number(r.total),delta,
          number(r.afterCash),number(r.multiple),evidence];
      });
      const table=terminalTable(["Fiscal end","Current","Noncurrent","Total","Change","Debt less cash","Debt / equity ×","Evidence"],rows);
      for(const tr of table.querySelectorAll(":scope > table > tbody > tr"))
        for(let i=1;i<=6;i++) tr.cells[i].style.textAlign="right";
      output.append(table);
    }
  }
  function drivers(accounts) {
    output.append(tn("p","DuPont analysis · Net margin × asset turnover = ROA. ROA × equity multiplier = ROE. "+
      "Turnover uses sales divided by mean assets. The multiplier uses mean assets divided by mean equity. "+
      "Calculations use unrounded inputs and require one filing per fiscal end.","val-note"));
    for(const a of accounts) {
      output.append(tn("h3",heading(a)));
      const history=issuerReturnDrivers(a.years);
      const mixed=a.years.find(y=>y.mixedScope);
      if(mixed) output.append(mixedScopeNote(mixed.mixedScope),
        tn("p","Where decomposition is withheld, eligible ROA and ROE use net income divided directly "+
          "by mean assets and mean equity. See Ratios for calculation inputs.","val-note"));
      if(!history.length) {
        output.append(tn("p","No eligible annual filings."));
        continue;
      }
      const rows=history.map(r=>{
        let evidence=r.reason;
        if(!evidence) {
          evidence=tn("details");
          evidence.append(tn("summary","Six SEC inputs"),
            terminalTable(["Fiscal end","Tag","USD","Filed · accession"],r.inputs.map(line=>[
              line.period,line.tag,number(line.value),filedLink(line,line.filed+" · "+line.accession+" ↗")
            ])));
        }
        return [r.period,...[r.margin,r.turnover,r.multiplier,r.roa,r.roe].map(number),evidence];
      });
      const table=terminalTable(["Fiscal end","Net margin %","Turnover ×","Equity multiplier ×","ROA %","ROE %","Evidence"],rows);
      // The nested SEC evidence table has only four columns.
      for(const tr of table.querySelectorAll(":scope > table > tbody > tr"))
        for(let i=1;i<=5;i++) tr.cells[i].style.textAlign="right";
      output.append(table);
      const changes=issuerReturnChanges(history);
      const pension=history.find(y=>y.presentation?.kind==="pension");
      if(pension) output.append(presentationNote(pension.presentation));
      const pp=n=>Number.isFinite(n)?(n>0?"+":"")+number(n):"—";
      if(changes.length) {
        const attribution=tn("details");
        attribution.append(tn("summary","Attribute the change in ROE"),
          tn("p","Percentage points. Each contribution averages all six orders of replacing the prior factors "+
            "with current values. Use the SEC inputs for both years above. The calculation describes the arithmetic, "+
            "without attributing business causes.","val-note"));
        const bridge=terminalTable(["From","To","Net margin","Turnover","Equity multiplier","ROE change","Check"],
          changes.map(r=>[r.from,r.period,pp(r.margin),pp(r.turnover),pp(r.multiplier),pp(r.delta),r.reason||"Reconciled"]));
        for(const tr of bridge.querySelectorAll("tbody tr"))
          for(let j=2;j<=5;j++) tr.cells[j].style.textAlign="right";
        attribution.append(bridge);output.append(attribution);
      }
    }
  }
  function conversion(accounts) {
    output.append(tn("p","Free cash flow is operating cash less nonnegative PP&E payments. "+
      "Cash conversion uses positive net income. Current and cash ratios divide current assets and cash equivalents, "+
      "respectively, by current liabilities. Working capital subtracts current liabilities from current assets. "+
      "Changes are absolute, in percentage points for margins and capex intensity.","val-note"));
    for(const a of accounts) {
      output.append(tn("h3",heading(a)));
      const years=issuerCashConversion(a.years);
      const pension=a.years.find(y=>y.presentation?.kind==="pension");
      if(pension) output.append(presentationNote(pension.presentation));
      const mixed=a.years.find(y=>y.mixedScope);
      if(mixed) output.append(mixedScopeNote(mixed.mixedScope));
      if(!years.length) output.append(tn("p","No eligible annual filings."));
      for(const [i,y] of years.entries()) {
        const period=tn("details");
        period.open=i===0;
        period.append(tn("summary",y.period+(y.prior?" versus "+y.prior:" · no adjacent fiscal year")));
        const rows=y.rows.map(r=>{
          const receipt=tn("div");
          if(r.reason) receipt.append(tn("span",r.reason));
          if(r.inputs.length) {
            const links=tn("details");
            links.append(tn("summary",r.inputs.length+" SEC inputs"));
            for(const line of r.inputs) {
              const item=tn("p",line.period+" · "+line.tag+" · "+number(line.value)+" USD · ");
              item.style.overflowWrap="anywhere";
              item.append(filedLink(line,line.filed+" · "+line.accession+" ↗"));
              links.append(item);
            }
            receipt.append(links);
          }
          return [r.label+" · "+r.unit,number(r.now),number(r.previous),number(r.change),receipt];
        });
        const table=terminalTable(["Measure",y.period,y.prior||"Prior","Change","Evidence"],rows);
        for(const tr of table.querySelectorAll("tbody tr"))
          for(let j=1;j<=3;j++) tr.cells[j].style.textAlign="right";
        period.append(table);
        output.append(period);
      }
    }
  }
  function interim(accounts) {
    for (const a of accounts) {
      const b=a.ttm, q=a.row.quarterly_filing, e=a.eps;
      output.append(tn("h3",heading(a)));
      if (b) {
        const t=b.ttm;
        output.append(terminalTable(["Free cash flow · USD","Annual "+b.year,"+ YTD "+b.end,
          "− prior YTD "+t.comparable,"TTM "+b.end],
          [["Operating cash less PP&E payments",number(t.annual),number(t.current),number(t.prior),number(t.fcf)]]));
        const sources=tn("details");
        sources.append(tn("summary","Cash flow inputs · SEC filings"),
          terminalTable(["Period","Field","Tag","Filed · accession"],
            [...b.lines.filter(l=>["operating_cash","capex"].includes(l.key)).map(l=>[b.year,l.key,l.annual]),
              ...t.links.map(l=>[l.role==="current"?b.end:t.comparable,l.key,
                {...l,tag:a.row.trailing.evidence[l.role][l.key==="capex"?1:0].tag}])]
              .map(([date,key,r])=>[date,key,r.tag,filedLink(r,r.filed+" · "+r.accession+" ↗")])));
        output.append(sources);
      } else if (a.trailingScope?.note) output.append(trailingScopeNote(a.trailingScope,a.operatingCash));
      else output.append(tn("p","No reconciled trailing cash flow at this cutoff."));
      if (e) {
        const url="https://www.sec.gov/Archives/edgar/data/"+Number(a.row.cik)+"/"+
          q.accession.replaceAll("-","")+"/"+q.accession+"-index.htm";
        output.append(terminalTable(["Quarter · EPS shares","Basic","Diluted","Difference","Filed · accession"],
          [[e.start+" to "+e.end,number(e.basic),number(e.diluted),number(e.difference),
            filedLink({url,tag:q.form,accession:q.accession},q.filed+" · "+q.accession+" ↗")]]));
      } else output.append(tn("p","No matched quarterly EPS denominators at this cutoff."));
    }
    output.append(tn("p","Weighted-average shares measure the quarterly EPS denominator. The difference does not establish issuance or split-adjusted dilution.","val-note"));
  }
  function render() {
    output.replaceChildren();
    if (!primary) return;
    try {
      const selected=[primary,peer].filter(Boolean);
      const {accounts,omitted,held}=issuerAccountComparison(selected,before.value);
      const notices=accounts.map(a=>heading(a)+" · "+a.years.length+" eligible fiscal ends");
      if(held) notices.push("Conflicting SEC dates. Affected filing figures withheld.");
      for(const id of omitted) notices.push(id+" withheld. No independent issuer match remains.");
      status.textContent=notices.join("   |   ");
      if(!accounts.length) return;
      if (view.value==="ROE drivers") drivers(accounts);
      else if (view.value==="Long-term debt") leverage(accounts);
      else if (view.value==="TTM and EPS") interim(accounts);
      else if (view.value==="Cash conversion") conversion(accounts);
      else annual(accounts);
      if (view.value==="Income") salesEvidence(accounts);
      output.append(tn("p","SEC Companyfacts · US GAAP · 10-K, 10-Q and amendments · Snapshot cutoff "+report.as_of+
        ". Latest eligible year per issuer. Dates may differ. A dash means unavailable. The cutoff filters retained receipts only. Taxonomy versions, dimensions, acceptance times and prior revisions are unavailable. No IFRS equivalence or reviewed normalization is implied.","val-note"));
    } catch(e) { status.textContent=e.message; }
  }
  function resetPeer() {
    request++;
    peer=null;
    render();
  }
  search.oninput=resetPeer;
  before.oninput=view.onchange=render;
  form.onsubmit=async event=>{
    event.preventDefault();
    resetPeer();
    const token=request;
    if (!primary || !search.value.trim()) return;
    try {
      const issuer=issuerAccountPeer(search.value,row);
      status.textContent="Loading "+issuer.ticker+"…";
      const packet=await issuerAccountHistory(issuer);
      if (request!==token || !panel.isConnected) return;
      issuerAccounts(issuer,packet,before.value);
      peer={issuer,packet};
      render();
    } catch(e) { if (request===token) status.textContent=e.message; }
  };
  panel.ontoggle=async()=>{
    if (!panel.open || loading || primary) return;
    loading=true;
    compare.disabled=true;
    status.textContent="Loading published SEC accounts…";
    try {
      const packet=await issuerAccountHistory(row);
      if (!panel.isConnected) return;
      primary={issuer:row,packet};
      render();
    } catch { status.textContent="Matching SEC history unavailable. Reopen to retry."; }
    finally { loading=false; compare.disabled=false; }
  };
  return panel;
}
