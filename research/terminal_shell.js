// Optional navigation around the existing workspaces. Research records stay with their original owners.
let terminalShell = null;
let publicationRouter = null;
function savedPublication(state) {
  const target=state?.yelskyShell?.target;
  const code=target ? (target.route==="desk" && target.tab===null && !target.panel &&
    (target.key==null || typeof target.key==="string") ? target.publication : null) :
    state?.yelskyPublication;
  return publicationRouter?.valid(code) ? code : null;
}

// Only declared destinations may be visited from saved browser data. Labels and
// keywords are static: never index uploaded content, notes or account settings.
function researchDestinations() {
  return [
    ["desk", "coverage-desk", "SEC coverage by issuer", "annual receipts gaps accounting free cash flow"],
    ["desk", "release-analysis", "USDA wheat balances and sales", "WASDE FAS grain exports crop supply demand releases"],
    ["desk", "crop-replay", "Corn and soybean yield history", "USDA progress planted emerged soybeans harvest crop agriculture model validation"],
    ["identity", "derivative-contracts", "Options and futures contracts", "derivatives roll adjustment curve contract specifications"],
    ["identity", "fund-disclosures", "Fund disclosures and holdings", "funds public portfolio reports"],
    ["identity", "bulk-match", "Bulk ticker reconciliation", "security match symbols spreadsheet CSV XLSX"],
    ["identity", "identifier-desk", "Identifier converter", "security identifiers OpenFIGI SEC mapping"],
    ["desk", "growth-forecast", "GDP growth forecast", "annual baseline score persistence WDI backtest"],
    ["desk", "country-cycle", "Annual country cycles", "G20 WDI country scoring peer ranks unemployment macro GDP pressures"],
    ["desk", "bank-stress-history", "Federal Reserve bank stress", "CET1 supervisory capital minimum scenarios bank hurdle"],
    ["desk", "bank-credit-history", "FDIC credit conditions", "SLOOS loan quality bank funding late deposits noncurrent charge offs credit cycle"],
    ["desk", "bea-payments", "BEA balance of payments", "international transactions revisions capital financial accounts trade deficit"],
    ["desk", "official-fx-reference", "Official FX reference rates", "ECB H10 H.10 exchange rates currency crosses"],
    ["universe", "issuer-checks", "Issuer research checks", "SEC batch validation audit scenarios"],
    ["brain", "evidence-tables", "Extract SEC tables", "cited inputs evidence financial filings"],
    ["brain", "research-screen", "Financial question screen", "SEC companies income revenue natural language"],
    ["brain", "brain-filing-digest", "Filing changes", "balance sheet digest material movements"],
    ["brain", "restatement-receipts", "SEC restatements", "non-reliance warnings amended accounts prior reports Symbotic Radio One"],
    ["brain", "disclosure-history", "Workforce and regulatory events", "layoffs charges orders control weaknesses compliance sentiment company language"],
    ["news", "filing-monitor", "SEC filing monitor", "8-K watch alerts publication snapshot"],
    ["atlas", "port-distance", "Port and airport distance", "nearest coordinates nautical miles"],
    ["identity", "entity-crosswalk", "SEC listing crosswalk", "CIK issuer mapping tickers share classes"],
    ["desk", "market-activity", "Off-exchange activity", "short volume ATS OTC trading rates credit Tradeweb MarketAxess fixed income"],
    ["desk", "venue-sessions", "Exchange sessions", "market hours holidays closures volume"],
    ["desk", "sensor-notice", "Satellite mission notices", "sensor lifecycle"],
    ["desk", "forecast-review", "Forecast revisions", "energy economic forecasts"],
    ["universe", "annual-diagnostics", "Annual diagnostics", "liquidity DuPont financial ratios"],
    ["universe", "saved-universe", "Compare saved strategies", "strategy comparison"],
    ["universe", "credit-review", "Credit and downside review", "credit risk financial stress"],
    ["universe", "operating-screens", "Operating company screens", "magic formula Beneish"],
    ["terminal", "source-spread", "Compare price sources", "prices differences gaps"],
    ["terminal", "intraday-sample", "Intraday research", "spreads depth VWAP"],
    ["terminal", "constituent-review", "Market breadth", "constituents ranks"],
    ["investments", "proxy-review", "Proxy review", "executive compensation board directors committees elections voting governance"],
    ["investments", "investment-book", "Journal positions and cash", "confirmations decision FIFO realized gains broker fees matched buys"],
    ["investments", "grant-review", "Patent evidence", "patents assignee grants"],
    ["investments", "issuer-disclosures", "Issuer disclosures", "ownership roles public filings"],
    ["investments", "interest-history", "Corporate interests over time", "ownership history"],
    ["atlas", "live-traffic", "Live transport", "track aircraft flights vessels ships trains rail"],
    ["atlas", "customs-districts", "US customs districts", "merchandise trade ports"],
    ["atlas", "energy-assets", "Energy facilities", "power infrastructure issuer assets"],
    ["atlas", "global-releases", "Regional releases", "climate trade electricity prices residential bills income energy affordability household burden EIA Census DOE LEAD"],
    ["risk", "option-risk", "Options and implied volatility", "greeks derivatives"],
    ["risk", "risk-history", "Risk return history", "H10 H.10 currency returns paired benchmark drawdown Sharpe Sortino VaR tail loss"],
    ["identity", "disclosure-pairs", "Bilingual disclosures", "tender offers procurement competitors auditors history subsidiaries ventures relationships capitalization debt maturities notes"],
    ["identity", "commodity-codes", "Commodity classification", "codes converter"],
    ["identity", "trade-exposure", "Trade requirements", "tariffs policy exposure"],
    ["identity", "uk-register", "Companies House", "UK register company lookup charges"],
    ["identity", "uk-screen", "Private company screener", "UK screening"],
    ["exposure", "contract-scope", "Contract screener", "concentration single source"],
    ["models", "bond-study", "Bond yield and duration", "bonds convexity fixed income"],
    ["models", "debt-directory", "Debt search", "municipal bonds disclosures"],
    ["models", "annual-receipts", "Annual filing receipts", "active model SEC financial statements ratios annual periods"],
    ["models", "period-bridge", "Fiscal period bridge", "active model annual interim year to date quarter"],
    ["models", "public-filing-desk", "Model filing evidence", "active model SEC 10K 10Q source review extended research"],
    ["models", "reported-segment-results", "Reported segment results", "active model recasts geographic mix operating income segment filing"],
    ["data", "provider-status-summary", "API Control Center", "provider connections data availability API status receipts retry latency coverage"],
    ["data", "provider-status", "Private connection settings", "private diagnostic checks"],
    ["data", "device-vault", "Encrypted device sync", "vault pair devices private storage"],
  ].map(([route, panel, label, keywords]) => ({
    route, panel, label, keywords,
    tab: route === "terminal" ? "charts" : ["investments","brain"].includes(route) ? route : null,
  }));
}

function matchResearchDestination(items, input) {
  const words = text => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const terms = words(input).filter(s => !["how","do","i","where","can","find","show","me","the","a","to","for","and","of"].includes(s));
  if (input && !terms.length) return [];
  return items.filter(item => {
    const haystack = words([item.label,item.keywords,item.route].join(" "));
    return terms.every(term => haystack.some(word => word.startsWith(term)));
  });
}

function reorderPin(items,from,to) {
  if(!Array.isArray(items) || !Number.isInteger(from) || !Number.isInteger(to) ||
     Math.min(from,to)<0 || Math.max(from,to)>=items.length) throw Error("Invalid pin position.");
  const next=items.slice();
  next.splice(to,0,...next.splice(from,1));
  return next;
}

function filterRecentTargets(items,describe,query) {
  const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if(!words.length) return items;
  return items.filter(item=>{
    const label=describe(item).toLowerCase();
    return words.every(word=>label.includes(word));
  });
}

// Hints describe the loaded report or the local action. They never probe
// an authenticated service or grant access while the user is typing.
function reportCutoffHint(snapshot) {
  const day=snapshot.as_of;
  const valid=typeof day==="string" && /^\d{4}-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10)===day;
  return valid?(snapshot.sec_issuers?"SEC filings before ":"Report date ")+day:"Report date unavailable";
}
function commandGuide(code,snapshot,row) {
  const cutoff=reportCutoffHint(snapshot);
  const published=!!snapshot.sec_issuers;
  const issuer=row?.ticker||"MSFT", coverage=published?"Published SEC snapshot":"Loaded report";
  const entries={
    HOME:["Open the market monitor and switch published studies.","MON"],
    EQS:["Filter reported fundamentals and export matching companies.","EQS"],
    WATCH:["Review the watchlist saved in this browser.","WATCH","Private list"],
    DES:["Inspect an issuer, its identifiers and financial snapshot.",issuer+" DES"],
    FA:["Inspect the share source and quarterly filing separately.","CIK 320193 FA"],
    CHECK:["Examine accounting checks and missing inputs.",issuer+" CHECK"],
    CHART:["Chart dated history and inspect source dates. Price studies need eligible bars.",issuer+" GP","Report and optional private data"],
    BRAIN:["Review the selected issuer and its research evidence.",issuer+" BRAIN","Private workspace"],
    COMP:["Compare the selected issuer with another security.",issuer+" COMP"],
    JOURNAL:["Review investment records for the selected issuer.",issuer+" JOURNAL","Private journal"],
    NEWS:published?["Filter the SEC monitor by issuer. Existing date and watch filters still apply.",issuer+" NEWS","SEC current and combination filings"]:
      ["Search available headlines by ticker or company.","NEWS","Report news coverage"],
    ALERT:["Check price rules for an issuer. Opening the form saves nothing.",issuer+" ALERT","Private rules on dated prices"],
    IDEAS:["Record a thesis and review date.","IDEAS","Private ideas"],
    PORT:["Inspect holdings, weights and concentration.","PORT","Private portfolio"],
    SET:["Adjust local terminal preferences.","SET","Browser settings"],
    CAL:["Inspect event dates and their sources.","CAL"],
    MODEL:["Check model assumptions and filing evidence.","MODEL","Model inputs and report"],
    ATLAS:["Inspect geographic layers and observation timestamps.","ATLAS","Layer coverage varies"],
    RISK:["Review exposures and dated risk series.","RISK","Report and optional private data"],
    EXPOSURE:["Review disclosed relationships and their sources.","SPLC","Disclosed relationships"],
    IDENTITY:["Match an identifier and examine candidate issuers.","IDENTITY"],
    DATA:["Check source coverage, last success and provider restrictions.","DATA","Source status"],
    STORE:["Review storage, backups and encrypted sync.","STORE","Private storage"],
    HELP:["Find the research workflow and keyboard instructions.","HELP","Guide"],
    METHOD:["Inspect formulas and screening assumptions.","METHOD","Methodology"],
    MACRO:["Compare published indicators by observation date and unit.","MACRO","Economy releases"],
    WDI:["Select countries and the same indicator and year before comparing.","MACRO WDI","World Bank annual observations"],
    RATES:["Match maturity and observation date. Rates are percentages.","MACRO RATES","Treasury and policy releases"],
    LABOR:["Check release date, frequency and seasonal adjustment before comparing jobs and wages.","MACRO LABOR","Labor releases"],
    ENERGY:["Compare physical units and release dates for oil, gas and electricity.","MACRO ENERGY","Energy releases"],
    PRICES:["Compare GDP and price measures on consistent periods and index bases.","MACRO PRICES","Output and prices"],
    HOUSING:["Inspect survey coverage and the release date for housing and income.","MACRO HOUSING","Population and housing releases"],
    ENV:["Check observation dates and units for weather and solar activity.","MACRO ENV","Environment releases"]
  };
  if(!Object.hasOwn(entries,code)) return "";
  const [description,example,scope=coverage]=entries[code];
  return description+" · "+example+" · "+scope+" · "+cutoff;
}

// Only static panel descriptions go into the command directory. A lookup
// neither reads saved records nor starts a provider request.
function researchGuide(panel,label,snapshot) {
  const notes={
    "coverage-desk":"Filter SEC issuers and inspect missing annual receipts before comparing totals.",
    "release-analysis":"Select a USDA wheat release and compare balances in the same unit.",
    "crop-replay":"Compare the forecast edition with later harvest figures by crop and state.",
    "derivative-contracts":"Check the contract multiplier, expiry and roll method before comparing prices.",
    "fund-disclosures":"Check report date, publication and fund identifier before adding weights.",
    "bulk-match":"Check ambiguous rows before using matched tickers. Imported identifiers stay local.",
    "identifier-desk":"Choose an identifier type and verify venue and share class on each candidate.",
    "growth-forecast":"Compare held-out annual errors against the persistence baseline.",
    "country-cycle":"Choose an indicator and year to compare World Bank peers with reported values.",
    "bank-stress-history":"Select a bank and scenario. Compare the minimum capital ratio with its hurdle.",
    "bank-credit-history":"Compare loan categories and survey dates before reading changes in standards.",
    "bea-payments":"Inspect the BEA account, quarter, sign and release edition.",
    "official-fx-reference":"Choose two currencies and inspect the common fixing date and quote direction.",
    "issuer-checks":"Select issuers and compare reported values, exclusions and source links.",
    "evidence-tables":"Verify the SEC table heading, units and original cells before reusing a value.",
    "research-screen":"Set the financial criterion and inspect included and excluded SEC issuers.",
    "brain-filing-digest":"Select an issuer and trace balance changes to dated filings.",
    "restatement-receipts":"Compare the warning date, affected periods and subsequent amendment.",
    "disclosure-history":"Inspect disclosure dates and distinguish reported events from commentary.",
    "filing-monitor":"Filter by issuer and form, then open the SEC index for the filing date.",
    "port-distance":"Choose locations and compare nautical miles. Distances do not imply a route.",
    "entity-crosswalk":"Check exchange, ticker and share class against the issuer CIK.",
    "market-activity":"Inspect the reporting venue and denominator before interpreting volume.",
    "venue-sessions":"Select a venue and day and verify the session time zone and closures.",
    "sensor-notice":"Check mission status against the notice date before using observations.",
    "forecast-review":"Compare two forecast vintages for the same target period.",
    "annual-diagnostics":"Choose an issuer and open the fiscal receipts behind a ratio or change.",
    "saved-universe":"Compare dated runs against their saved universes and factor settings.",
    "credit-review":"Inspect debt, cash, coverage and downside assumptions on the same date.",
    "operating-screens":"Review eligibility and filing inputs before interpreting the score.",
    "source-spread":"Match instrument, currency and price timestamp before calculating a spread.",
    "intraday-sample":"Set a time window and verify observed trades and volume before reading VWAP.",
    "constituent-review":"Check dated membership and return coverage before ranking the universe.",
    "proxy-review":"Choose a meeting and trace directors, compensation and votes to the proxy and results.",
    "investment-book":"Inspect private confirmations and FIFO lots without sending any orders.",
    "grant-review":"Verify the assignee, grant date and issuer attribution in the source.",
    "issuer-disclosures":"Check ownership role and effective date against the filing.",
    "interest-history":"Compare dated ownership disclosures and check superseding reports.",
    "live-traffic":"Choose a transport layer and check the last observation, coverage and retry time.",
    "customs-districts":"Choose a district, flow and month to compare merchandise value.",
    "energy-assets":"Check the facility identity, reported operator and ownership date.",
    "global-releases":"Match the region, physical units and release date before comparing observations.",
    "option-risk":"Review expiry, strike and rate conventions before interpreting the model Greeks.",
    "risk-history":"Match observation dates and benchmark intervals before reading drawdown or tail losses.",
    "disclosure-pairs":"Compare dated passages and check issuer identity across original disclosures.",
    "commodity-codes":"Select the classification edition and inspect one-to-many matches.",
    "trade-exposure":"Check the commodity code, jurisdiction and effective date of the requirement.",
    "uk-register":"Find a company number and inspect registry status, filings and charges.",
    "uk-screen":"Set eligibility and date filters and check exclusions in the UK extract.",
    "contract-scope":"Check disclosed counterparties, reporting period and concentration denominator.",
    "bond-study":"Enter dated bond cash flows and check yield and duration conventions.",
    "debt-directory":"Search disclosed debt and verify maturity and currency in the filing.",
    "annual-receipts":"Select an issuer model and follow each fiscal line to its SEC filing.",
    "period-bridge":"Compare fiscal, interim and prior-year periods before using trailing amounts.",
    "public-filing-desk":"Compare SEC filing editions for the active issuer and check amendments.",
    "reported-segment-results":"Match reporting structure and units before comparing segment results.",
    "provider-status-summary":"Inspect the latest provider receipt, coverage and permitted retry time.",
    "provider-status":"Review private connection diagnostics without exposing credentials.",
    "device-vault":"Review pairing, encrypted records and synchronization choices for this device."
  };
  if(!Object.hasOwn(notes,panel)) return "";
  return notes[panel]+" · ? "+label+" · "+reportCutoffHint(snapshot);
}

function initTerminalShell() {
  if (report.sec_issuers) Object.defineProperty(window,"YelskySEC",{value:publishedSEC(report)});
  const prefix = "yelsky.shell.v1.";
  const toggle = $("shell-switch");
  const mobileNav = $("shell-mobile-nav");
  const dialog = $("terminal-command");
  const query = $("terminal-command-query");
  const results = $("terminal-command-results");
  const launcher = $("terminal-command-open");
  const launcherText = launcher.textContent;
  const heading = dialog.querySelector("h2");
  const classicHeading = heading.textContent;
  const defaultTab = new Map([["terminal", "snapshot"], ["brain", "brain"], ["investments", "investments"]]);
  const tabs = new Map(Array.from(document.querySelectorAll("[data-terminal-tab]"), button =>
    [button.dataset.terminalTab, button.textContent.trim()]));
  const routeCodes = {
    atlas: "ATLAS", risk: "RISK", desk: "HOME", universe: "EQS", watchlist: "WATCH", terminal: "DES", brain: "BRAIN",
    investments: "JOURNAL", news: "NEWS", models: "MODEL", calendar: "CAL",
    methodology: "METHOD", guide: "HELP", data: "DATA", identity: "IDENTITY",
    exposure: "EXPOSURE", storage: "STORE",
  };
  const tabCodes = {
    filing: "FA", check: "CHECK", charts: "CHART", compare: "COMP", ideas: "IDEAS",
    portfolio: "PORT", alerts: "ALERT", settings: "SET",
  };
  const functions = Object.keys(viewNames).map(route => ({
    code: routeCodes[route], label: viewNames[route], route, tab: defaultTab.get(route) || null,
  }));
  for (const [tab, code] of Object.entries(tabCodes))
    functions.push({code, label: tabs.get(tab), route: "terminal", tab});

  // The terminal and inspector can keep their own security or join either named group.
  const blankLayout = () => ({research: "", inspector: "", entities: {}, dock: inspectorDock(), releases:null, open: false, metric: "revenue"});
  const destinations = report.sec_issuers ? researchDestinations() : [];
  const destinationFor = target => destinations.find(d => d.panel === target.panel &&
    d.route === target.route && d.tab === target.tab);
  let activeDetail = null;
  let layout = blankLayout();
  let byKey;
  let paused = false;
  let pending = false;
  let commandIndex = 0;
  let commandActions = [];
  const lists = {pins: [], recent: [], templates: []};
  const limits = {pins: 40, recent: 12, templates: 20};

  function status(message) { $("shell-status").textContent = message; }
  function write(name, value) {
    try { localStorage.setItem(prefix + name, JSON.stringify(value)); }
    catch { status("Browser storage is unavailable. These changes apply to this tab only."); }
  }
  function validTarget(target) {
    return target && Object.hasOwn(viewNames, target.route) &&
      (defaultTab.has(target.route) ? tabs.has(target.tab) : target.tab === null) &&
      (!Object.hasOwn(target,"panel") || !!destinationFor(target)) &&
      (!Object.hasOwn(target,"publication") || (report.sec_issuers && target.route === "desk" &&
        !target.panel && publications.some(([code]) => code === target.publication))) &&
      (target.key == null || typeof target.key === "string");
  }
  function readList(name) {
    let items;
    try { items = JSON.parse(readPreference(prefix + name, "[]")); } catch {}
    if (!Array.isArray(items)) return [];
    return items.filter(item => name === "templates"
      ? typeof item?.name === "string" && item.name.length > 0 && validTarget(item.target)
      : validTarget(item)).slice(0, limits[name]);
  }
  function saveList(name, items) {
    lists[name] = items;
    write(name, items);
  }
  function loadLayout(saved) {
    const next = blankLayout();
    if (!saved || typeof saved !== "object") return next;
    for (const panel of ["research", "inspector"]) {
      if (["A", "B"].includes(saved[panel])) next[panel] = saved[panel];
    }
    for (const slot of ["research", "inspector", "A", "B"]) {
      if (saved.entities && Object.hasOwn(saved.entities, slot))
        next.entities[slot] = byKey.has(saved.entities[slot]) ? saved.entities[slot] : null;
    }
    next.open = saved.open === true;
    next.dock = inspectorDock(saved.dock);
    next.releases = releaseLayout(saved.releases);
    if (Array.from($("shell-metric").options).some(option => option.value === saved.metric))
      next.metric = saved.metric;
    return next;
  }
  function selection() { return terminalState.selected ? securityKey(terminalState.selected) : null; }
  function destinationPanel(id) {
    const host = $(id);
    // The aggregate reader has a section around the disclosure control.
    return ["release-analysis","country-cycle"].includes(id) ? host?.querySelector(":scope > details") : host;
  }
  function current() {
    const route = normalizeView(location.hash);
    const tab = defaultTab.has(route) ? terminalState.tab : null;
    if (activeDetail && (activeDetail.route !== route || activeDetail.tab !== tab)) activeDetail = null;
    if (activeDetail?.panel) {
      const panel = destinationPanel(activeDetail.panel);
      if (!panel || panel.hidden || (panel.tagName === "DETAILS" && !panel.open)) activeDetail = null;
    }
    return {route, tab, key: selection(), ...activeDetail};
  }
  function same(a, b) {
    return a && b && a.route === b.route && a.tab === b.tab && a.key === b.key &&
      a.panel === b.panel && a.publication === b.publication && !!a.issuerFilter === !!b.issuerFilter;
  }
  function nameOf(target) {
    const publication = publications.find(([code]) => code === target.publication);
    if (publication) return publication[0] + " · " + publication[1];
    const label = destinationFor(target)?.label || (target.tab && target.tab !== defaultTab.get(target.route) ? tabs.get(target.tab) : viewNames[target.route]);
    if (!target.key || (!defaultTab.has(target.route) && !target.issuerFilter)) return label;
    const row = byKey.get(target.key);
    return label + " · " + (row ? row.ticker + " / " + row.exchange : target.key);
  }
  function slot(panel) { return layout[panel] || panel; }
  function selectKey(key) {
    const row = byKey.get(key) || null;
    if (terminalState.selected !== row) terminalSelect(row);
  }
  const publications=[
    ["MACRO","Economy","All indicators"],
    ["WDI","World Bank · Country profiles and trade"],
    ["RATES","Treasuries, policy and money","Rates and money","published-rates"],
    ["LABOR","Employment, wages and JOLTS","Jobs and wages","published-labor"],
    ["ENERGY","Crude oil, natural gas and power","Energy","published-energy"],
    ["PRICES","GDP, CPI and producer prices","Output and prices"],
    ["HOUSING","Population, incomes and housing","People and housing"],
    ["ENV","Environment and solar activity","Environment"]
  ];
  function showPublication(code) {
    const item=publications.find(([key])=>key===code);
    if(!item || !report.sec_issuers) return;
    const world=code==="WDI";
    const area=$(world?"global-economy":"official-series");
    const load=$(world?"economy-official":"load-series");
    if(!area || !load) return;
    area.tabIndex=-1;
    area.focus({preventScroll:true});
    area.scrollIntoView({block:"start"});
    if(world) {
      // Explicit WDI navigation must preserve private selections, even mid-import.
      if(!load.disabled && !$("economy-rights").checked && !$("economy-import").files.length &&
          !$("economy-indicator").options.length) load.click();
      return;
    }
    const group=area.querySelector('select[aria-label="Indicator group"]');
    if(group && code!=="MACRO") {
      group.value=item[2];
      group.dispatchEvent(new Event("change"));
    }
    const detail=item[3] && $(item[3]);
    if(detail) detail.open=true;
    if(!load.disabled && !area.querySelector("[data-series]")) load.click();
  }
  // All publication entry points use the same declared codes, including
  // direct monitor actions, command search, pinned views and history.
  publicationRouter = {
    valid(code) {
      return !!report.sec_issuers && publications.some(([key])=>key===code);
    },
    enter(code) {
      activeDetail = code ? {route:"desk", tab:null, publication:code} : null;
      if (code) showPublication(code);
    }
  };
  // Model filing panels are created by the Extended research tab. Do not
  // change the active company or reset an already selected filing cutoff.
  function filingTab(id) {
    if (!["reported-segment-results","public-filing-desk"].includes(id) ||
        $("public-filing-desk") || typeof valuationCompany==="undefined" || !valuationCompany) return null;
    if (id==="reported-segment-results") {
      try {
        if (!segmentEditions(report.segment_recasts??[],valuationCompany.cik,report.as_of).length) return null;
      } catch { return null; }
    }
    return Array.from($("valuation-studio")?.querySelectorAll('[role="tab"]')??[])
      .find(el=>el.textContent==="Extended research" && !el.disabled) || null;
  }
  function openDetail(target) {
    activeDetail = null;
    const {route, tab} = target;
    const item = destinationFor(target);
    if (!item) return;
    if (item.route==="models" && !$(item.panel)) filingTab(item.panel)?.click();
    const panel = destinationPanel(item.panel);
    if (!panel || panel.hidden) return status("This function is unavailable in the current report.");
    for (let parent = panel; parent; parent = parent.parentElement)
      if (parent.tagName === "DETAILS") parent.open = true;
    activeDetail = {route, tab, panel:item.panel};
    if (item.panel==="filing-monitor" && target.issuerFilter===true && byKey.has(target.key)) {
      const input=panel.querySelector('input[aria-label="Issuer"]');
      if (input) {
        input.value=byKey.get(target.key).cik;
        input.dispatchEvent(new Event("input",{bubbles:true}));
        activeDetail.issuerFilter=true;
      }
    }
    const anchor = panel.querySelector(":scope > summary") || panel;
    if (anchor === panel) anchor.tabIndex = -1;
    anchor.focus({preventScroll:true});
    anchor.scrollIntoView({block:"center"});
  }
  function visit(target, savedLayout) {
    cancelLookup();
    if (target.key && !byKey.has(target.key)) {
      status("This company is unavailable in the current snapshot.");
      return;
    }
    if (savedLayout) layout = loadLayout(savedLayout);
    // Entering the journal renders its form immediately for the selected issuer.
    if (Object.hasOwn(target, "key")) selectKey(target.key);
    navigateWorkspace(target.route,true,target.publication);
    if (target.tab && terminalState.tab !== target.tab) terminalTab(target.tab);
    if (target.tab==="alerts" && target.key && $("terminal-alert-security"))
      $("terminal-alert-security").value=target.key;
    if (report.sec_issuers && target.tab==="charts" && terminalState.selected)
      terminalLoadHistory(terminalState.selected);
    if (!target.publication) {
      $("main-content").focus({preventScroll: true});
      openDetail(target);
    }
  }
  function addEntries(host, items, describe, open, remove) {
    host.replaceChildren();
    for (const [i, item] of items.entries()) {
      const li = tn("li"), label = describe(item);
      li.append(tb(label, () => open(item)));
      if (remove) {
        const button = tb("Remove", () => remove(i));
        button.setAttribute("aria-label", "Remove " + label);
        li.append(button);
      }
      host.append(li);
    }
    if (!items.length) host.append(tn("li", "None saved", "shell-empty"));
  }
  const recentQuery=tn("input");
  recentQuery.type="search";
  recentQuery.maxLength=72;
  recentQuery.autocomplete="off";
  recentQuery.placeholder="Find in history";
  recentQuery.setAttribute("aria-label","Filter recent functions and issuers");
  recentQuery.setAttribute("aria-controls","shell-recent");
  recentQuery.style.maxWidth="100%";
  $("shell-recent").before(recentQuery);
  recentQuery.oninput=renderRecent;
  function renderRecent() {
    const matches=filterRecentTargets(lists.recent,nameOf,recentQuery.value);
    addEntries($("shell-recent"),matches,nameOf,target=>visit(target));
    if(!matches.length && recentQuery.value.trim())
      $("shell-recent").firstElementChild.textContent="No matching history";
  }
  function movePin(item,offset,shortcut=false) {
    const from=lists.pins.indexOf(item), to=from+offset;
    if(from<0 || to<0 || to>=lists.pins.length) return;
    status("Moved "+nameOf(item)+" to position "+(to+1)+" of "+lists.pins.length+".");
    saveList("pins",reorderPin(lists.pins,from,to));
    renderShelf();
    const row=$("shell-pins").children[to];
    const button=row.querySelector('[data-move="'+offset+'"]');
    (!shortcut && button && !button.disabled?button:row.firstElementChild).focus();
  }
  function pinControls() {
    if(lists.pins.length<2) return;
    for(const [i,item] of lists.pins.entries()) {
      const row=$("shell-pins").children[i], menu=row.firstElementChild;
      row.style.flexWrap="wrap";
      menu.style.overflowWrap="anywhere";
      for(const [offset,word,symbol] of [[-1,"up","↑"],[1,"down","↓"]]) {
        const button=tb(symbol,()=>movePin(item,offset));
        button.dataset.move=String(offset);
        button.disabled=i+offset<0 || i+offset>=lists.pins.length;
        button.title="Move pin "+word+" · "+nameOf(item);
        button.setAttribute("aria-label",button.title);
        row.append(button);
      }
      menu.setAttribute("aria-keyshortcuts","Alt+ArrowUp Alt+ArrowDown");
      menu.onkeydown=e=>{
        if(!e.altKey || e.shiftKey || e.ctrlKey || e.metaKey ||
           !["ArrowUp","ArrowDown"].includes(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        movePin(item,e.key==="ArrowUp"?-1:1,true);
      };
    }
  }
  function renderShelf() {
    addEntries($("shell-pins"), lists.pins, nameOf, target => visit(target),
      index => removeItem("pins", index));
    pinControls();
    renderRecent();
    addEntries($("shell-templates"), lists.templates, item => item.name,
      item => visit(item.target, item.layout), index => removeItem("templates", index));
  }
  function removeItem(name, index) {
    saveList(name, lists[name].filter((_, i) => i !== index));
    renderShelf();
    $(name === "templates" ? "shell-template-name" : "shell-pin-function").focus();
  }
  function pin(target) {
    if (lists.pins.some(item => same(item, target))) return status("Already pinned.");
    if (lists.pins.length >= limits.pins) return status("Remove a pin before adding another.");
    status("Pinned " + nameOf(target) + ".");
    saveList("pins", [target, ...lists.pins]);
    renderShelf();
  }
  const catalog=report.sec_issuers ? mountPublicFields(window.YelskySEC) : null;
  if (report.sec_issuers) {
    mountFilingClock(report.as_of, catalog.refresh);
    mountPublishedDates(report);
  }
  const showLab=report.sec_issuers ? mountEvidenceLab(window.YelskySEC) : null;
  function inspect() {
    const host = $("shell-evidence");
    const row = byKey.get(layout.entities[slot("inspector")]);
    if (showLab) showLab(row?.cik);
    catalog?.update(row?.cik,row?.ticker);
    host.replaceChildren();
    if (!row) {
      host.append(tn("p", "Select a company, then inspect it or join its research link group."));
      return;
    }
    const metric = layout.metric, price = metric === "close";
    const proof = row.evidence?.[metric], quote = row.market_price;
    // Inspect the original quote so we can explain why a close was withheld.
    // Never publish the raw value unless it passes the eligibility checks below.
    const value = price ? quote?.close : terminalMetric(row, metric);
    const matched = !price || filingIdentity(row, quote);
    // Match the producers' date-only eligibility without inventing publication timestamps.
    const textFact = fact => typeof fact === "string" && fact.trim() ? fact : null;
    const isoDate = fact => {
      if (typeof fact !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(fact) ||
          fact.startsWith("0000-")) return null;
      const date = new Date(fact + "T00:00:00Z");
      return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === fact ? fact : null;
    };
    const cutoff = isoDate(report.as_of);
    const period = isoDate(price ? quote?.as_of : row.period_end);
    const filed = isoDate(proof?.filed);
    const periodEligible = Boolean(cutoff && period && period <= cutoff);
    // report.py publishes only massive.read_eod quotes: prior 1–7 calendar days,
    // positive raw USD closes. Adjusted chart series are not daily report quotes.
    const quoteAge = price && periodEligible
      ? (Date.parse(cutoff + "T00:00:00Z") - Date.parse(period + "T00:00:00Z")) / 86400000 : null;
    const quoteFresh = quoteAge !== null && quoteAge >= 1 && quoteAge <= 7;
    const rawQuote = quote?.adjustment_policy === "unadjusted";
    const filingConflict = !price && proof?.filed != null &&
      (!filed || !periodEligible || filed < period || filed >= cutoff);
    // Missing receipts may leave a reported value visible with a warning.
    // Contradictory dates must not appear as eligible observations.
    const observed = matched && Number.isFinite(value) && periodEligible && !filingConflict &&
      (!price || (value > 0 && quote?.currency === "USD" && quoteFresh && rawQuote &&
        (!report.sec_issuers || terminalClose(row) !== null)));
    const basis = price && rawQuote ? priceAdjustmentLabels.unadjusted : null;
    // The legacy annual producer binds facts to the issuer CIK in its query.
    // An accession prefix identifies the submitter, not necessarily that issuer.
    // These checks validate the supplied metadata, not the original filing bytes.
    const cik = typeof row.cik === "string" || Number.isSafeInteger(row.cik) ? String(row.cik) : "";
    const validIssuer = /^[0-9]{1,10}$/.test(cik) && /[1-9]/.test(cik);
    const accession = typeof proof?.accession === "string" &&
      /^[0-9]{10}-[0-9]{2}-[0-9]{6}$/.test(proof.accession) &&
      /[1-9]/.test(proof.accession.slice(0, 10)) &&
      /[1-9]/.test(proof.accession.slice(-6)) ? proof.accession : null;
    // The three annual inspector choices mirror research/metrics.py TAGS.
    const tags = {revenue: ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet"],
      operating_income: ["OperatingIncomeLoss"], assets: ["Assets"]};
    const tag = Object.hasOwn(tags, metric) && tags[metric].includes(proof?.tag) ? proof.tag : null;
    const filingEvidence = Boolean(periodEligible && !filingConflict && filed && validIssuer && tag && accession);
    const quoteEvidence = Boolean(quoteFresh && rawQuote && textFact(quote?.source) && basis);
    const observationStatus = !Number.isFinite(value) ? "No value in this report"
      : !matched ? "Quote does not match selected issuer"
      : price && quote?.currency !== "USD" ? "Unsupported or missing quote currency; USD-only inspector"
      : price && value <= 0 ? "Invalid daily close"
      : !cutoff ? "Invalid or missing report cutoff; observation unavailable"
      : !periodEligible ? (price ? "Invalid, missing or future quote date; observation unavailable"
        : "Invalid, missing or future financial period; observation unavailable")
      : price && !quoteFresh ? "Daily close must be 1–7 calendar days before report cutoff; observation unavailable"
      : price && !rawQuote ? "Unsupported or missing quote adjustment; unadjusted daily close required"
      : filingConflict ? "Filing date conflicts with annual eligibility; observation unavailable"
      : price ? (quoteEvidence ? "Published USD close" : "USD close; quote evidence incomplete")
      : filingEvidence ? "Reported annual value with filing evidence" : "Reported annual value; filing evidence incomplete";
    host.append(tn("h3", row.ticker + " / " + row.exchange), tn("p", row.name),
      tn("strong", observed ? new Intl.NumberFormat("en-US",
        {style: "currency", currency: "USD", maximumFractionDigits: 2}).format(value) : "Unavailable", "shell-observation"));
    // This legacy published report does not carry a reviewed dual-cutoff receipt.
    // Do not turn a period, filing date or snapshot ID into an availability timestamp.
    const fields = [
      ["Observation status", observationStatus],
      ["Source", observed ? (price ? textFact(quote?.source) : filingEvidence ? "SEC companyfacts" : null) : null],
      [price ? "Price date" : "Financial period end", observed ? period : null],
      ["Report cutoff (date only)", cutoff],
      ["Units", observed ? (price ? "USD per share" : "USD") : null],
    ];
    if (price) {
      fields.push(["Price basis", observed ? basis : null],
        ["Eligibility rule", "Unadjusted USD daily close, 1–7 calendar days before report cutoff; not an intraday or execution quote"]);
    } else {
      fields.push(["Issuer CIK", observed && validIssuer ? cik : null],
        ["SEC tag", observed ? tag : null], ["Filed (date only)", observed ? filed : null],
        ["Accession", observed ? accession : null],
        ["Filing verification", filingEvidence && observed
          ? "Supplied metadata passes validation; original filing and issuer binding not independently verified"
          : "Incomplete or invalid filing metadata; original filing not independently verified"],
        ["Eligibility rule", "Legacy annual US-GAAP facts: eligible from the calendar day after filing"]);
    }
    fields.push(["Public availability timestamp", null], ["First known locally timestamp", null],
      ["Historical replay", "Not verified by this published snapshot"], ["Snapshot", report.snapshot_id]);
    const details = tn("dl");
    for (const [field, fact] of fields)
      details.append(tn("dt", field), tn("dd", fact || "Unavailable"));
    host.append(details);
  }
  if (report.sec_issuers) mountPublishedInspector($("shell-evidence"));
  let drawReleases=null;
  if(report.sec_issuers) queueMicrotask(()=>queueMicrotask(()=>{
    const macro=$("global-economy")?.closest(".macro-workspace");
    if(!macro) return;
    drawReleases=mountReleaseLayout(macro,value=>{
      layout.releases=value;
      sync(false);
    });
    if(drawReleases) drawReleases(layout.releases,!!terminalShell);
  }));
  const drawDock = report.sec_issuers && mountInspectorDock(dock => {
    layout.dock = dock;
    sync(false);
  });
  const windows = report.sec_issuers && mountWindowLink(report, selection, key => {
    if (!terminalShell || (key !== null && !byKey.has(key))) return false;
    if (selection() !== key) {
      selectKey(key);
      if (key && current().route === "terminal" && terminalState.tab === "charts")
        terminalLoadHistory(byKey.get(key));
    }
    return true;
  });
  function render() {
    const row = terminalState.selected;
    $("shell-company").textContent = row ? "Research company · " + row.ticker + " / " + row.exchange : "No research company selected";
    $("shell-inspect").setAttribute("aria-expanded", String(layout.open));
    $("shell-inspector").hidden = !layout.open;
    $("shell-layout").classList.toggle("with-inspector", layout.open);
    $("shell-research-group").value = layout.research;
    $("shell-inspector-group").value = layout.inspector;
    $("shell-metric").value = layout.metric;
    $("shell-inspect-selection").disabled = !selection();
    $("shell-pin-company").disabled = !selection();
    if (drawDock) drawDock(layout.dock);
    if (drawReleases) drawReleases(layout.releases);
    if (windows) windows.send();
    if (layout.open) inspect();
    if ($("shell-navigation").open) renderShelf();
  }
  function sync(push) {
    const target = current();
    layout.entities[slot("research")] = target.key;
    const previous = history.state?.yelskyShell?.target;
    const state = {...history.state, yelskyShell: {target, layout}};
    delete state.yelskyPublication;
    // The legacy router already pushes when the hash changes. Same-hash company/tab changes need an entry here.
    if (push && validTarget(previous) && !same(previous, target)) history.pushState(state, "");
    else history.replaceState(state, "");
    const recent = target.tab || target.issuerFilter ? target : {route: target.route, tab: null, ...activeDetail};
    if (!same(lists.recent[0], recent))
      saveList("recent", [recent, ...lists.recent.filter(item => !same(item, recent))].slice(0, limits.recent));
    render();
  }
  function changed() {
    if (paused || pending) return;
    pending = true;
    queueMicrotask(() => {
      pending = false;
      if (terminalShell && !paused) sync(true);
    });
  }
  function restore() {
    const route = normalizeView(location.hash);
    const saved = history.state?.yelskyShell;
    const hasTarget = validTarget(saved?.target) && saved.target.route === route;
    paused = true;
    try {
      activeDetail = null;
      if (hasTarget) {
        layout = loadLayout(saved.layout);
        selectKey(saved.target.key);
      }
      const publication=savedPublication(history.state);
      navigateWorkspace(location.hash, false, publication);
      if (hasTarget && !publication) {
        if (route==="desk" && !saved.target.panel) $("main-content").focus({preventScroll:true});
        if (saved.target.tab && terminalState.tab !== saved.target.tab) terminalTab(saved.target.tab);
        openDetail(saved.target);
      }
      sync(false);
    } finally { paused = false; }
  }
  function changeGroup(panel, group) {
    const prior = layout.entities[slot(panel)] || null;
    layout[panel] = group;
    const destination = slot(panel);
    if (!Object.hasOwn(layout.entities, destination) || (group && !layout.entities[destination] && prior))
      layout.entities[destination] = prior;
    if (panel === "research") selectKey(layout.entities[destination]);
    sync(true);
  }
  function markOption(index) {
    commandIndex = index;
    for (const [i, button] of Array.from(results.children).entries())
      button.setAttribute("aria-selected", String(i === index));
    const active = results.children[index];
    help.textContent=active?.dataset.guide || instructions;
    if (active) {
      query.setAttribute("aria-activedescendant", active.id);
      active.scrollIntoView({block: "nearest"});
    } else query.removeAttribute("aria-activedescendant");
  }
  const help=tn("p","","val-note"), feedback=tn("p","","val-note");
  help.id="shell-command-help";
  const instructions="? GP · ? bond yield · CIK 320193 FA · TICKER@EXCHANGE GP · @related · @pins · @recent · @saved"+
    (report.sec_issuers?" · FLDS sales · SEC accession · FX EUR/USD · SERIES DGS10 · WDI JPN · PORT Rotterdam · AIRPORT JFK":"");
  help.textContent=instructions;
  feedback.id="shell-command-status";
  feedback.setAttribute("role","status");
  feedback.setAttribute("aria-atomic","true");
  results.before(help,feedback);
  // A page bounds the DOM, never the issuer or listing universe.
  const pages=tn("div"), previous=tb("Previous securities",()=>turnPage(-1)),
        next=tb("More securities",()=>turnPage(1));
  pages.id="shell-command-pages";
  pages.hidden=true;
  previous.setAttribute("aria-keyshortcuts","Alt+PageUp");
  next.setAttribute("aria-keyshortcuts","Alt+PageDown");
  pages.append(previous,next);
  results.after(pages);
  let firstSecurity=0;
  function turnPage(direction) {
    if (!terminalShell || pages.hidden || (direction===1?next:previous).disabled) return;
    const offset=firstSecurity+direction*40;
    query.focus();
    commands(offset);
  }
  // Exclude imported country labels and the device's private research. The
  // existing public parsers retain their own date and source checks.
  function privateGeography() {
    return $("economy-rights")?.checked || $("economy-import")?.files?.length ||
      ($("economy-country-a")?.options.length && !graphiteGeography?.current().published);
  }
  const directoryContext={
    fields:text=>publicFieldResults(window.YelskySEC,text),
    rates() {
      const day=$("official-fx-cutoff")?.value??report.as_of;
      return day&&day<=report.as_of&&report.fx_reference?officialFxBook(report.fx_reference,day):[];
    },
    economies() {
      if(privateGeography()) return null;
      const countries=$("economy-country-a");
      if(countries?.options.length&&graphiteGeography?.current().published)
        return Array.from(countries.options,o=>[o.value,o.text]);
      return atlasData.areas.map(([code,name])=>[code,name]);
    },
    points:query=>atlasDirectory(atlasData.points).matches(query),
    filings:accession=>accessionDirectory(report.rows,accession,activeTerminalFilingCutoff()??report.as_of),
    catalog:()=>publicSeriesCatalog
  };
  let cancelLookup=()=>{};
  function followReference(item) {
    if(item.kind==="field") {
      cancelLookup();
      if(!catalog || !window.YelskySEC.metrics.includes(item.metric)) return;
      if(!layout.open && !layout.entities[slot("inspector")])
        layout.entities[slot("inspector")]=selection();
      layout.open=true;
      sync(false);
      catalog.open(item.metric);
      return;
    }
    if(item.kind==="filing") {
      // The user may have changed the linked cutoff since opening this list.
      // Never redirect a stale result to a different issuer or receipt.
      const current=directoryContext.filings(item.accession).find(entry=>entry.key===item.key);
      if(!current || current.url!==item.url || current.label!==item.label || !byKey.has(item.key)) {
        status("This filing is outside the selected evidence. Search again.");
        return;
      }
      visit({route:"terminal",tab:"filing",key:item.key});
      const source=Array.from($("terminal-filing").querySelectorAll("a[href]"))
        .find(link=>link.getAttribute("href")===current.url);
      if(!source || selection()!==item.key) {
        status("This filing is no longer available in the issuer view.");
        return;
      }
      source.focus({preventScroll:true});
      source.scrollIntoView({block:"center"});
      return;
    }
    const isGeo=item.kind==="wdi",isSeries=item.kind==="series",isFx=item.kind==="fx";
    const route=isGeo||isSeries||isFx?"desk":"atlas";
    const panel=isGeo?"global-economy":isSeries?"official-series":isFx?"official-fx-reference":"port-distance";
    if(isGeo&&privateGeography()) {status("The current private country comparison is unchanged.");return;}
    if(isGeo||isSeries) visit({route,tab:null,publication:isGeo?"WDI":"MACRO"});
    else visit({route,tab:null,panel});
    const host=$(panel);
    if(!host) {status("Reference panel unavailable in this report.");return;}
    const focus=el=>{
      el.focus({preventScroll:true});
      el.scrollIntoView({block:"center"});
    };
    // Publication loading and the lazy Atlas chooser can finish later. A
    // new navigation or user edit always takes precedence over this action.
    const observer=new MutationObserver(apply),events=new AbortController();
    const cancel=()=>{
      clearTimeout(timer);
      events.abort();
      observer.disconnect();
      cancelLookup=()=>{};
    };
    const fail=()=>{
      cancel();
      status("No matching published item in this view. Check coverage and dates.");
    };
    const timer=setTimeout(fail,31000);
    cancelLookup=cancel;
    observer.observe(host,{subtree:true,childList:true,attributes:true,attributeFilter:["disabled","open"]});
    for(const type of ["pointerdown","keydown","pagehide","popstate","hashchange"])
      window.addEventListener(type,cancel,{capture:true,signal:events.signal});
    function apply() {
      if(events.signal.aborted||normalizeView(location.hash)!==route||!host.isConnected||dialog.open) return cancel();
      if(isFx) {
        const source=$("official-fx-source"),base=$("official-fx-base"),quote=$("official-fx-quote");
        if(!host.open) return cancel();
        if(!source?.options.length) return;
        cancel();
        let eligible;
        try {eligible=directoryContext.rates().find(entry=>entry.id===item.id);}
        catch {return fail();}
        if(!eligible||!officialFxCross(eligible,item.base,item.quote)||!Array.from(source.options).some(o=>o.value===item.id)) {
          status("This pair is outside the selected FX cutoff.");
          return;
        }
        source.value=item.id;
        source.dispatchEvent(new Event("change"));
        base.value=item.base;quote.value=item.quote;
        quote.dispatchEvent(new Event("change"));
        focus(base);
        return;
      }
      if(isGeo) {
        if(privateGeography()) return cancel();
        if(!graphiteGeography?.current().published) {
          if(!$("economy-official")?.disabled) fail();
          return;
        }
        cancel();
        if(!graphiteGeography.focus(item.code)) return fail();
        focus($("economy-country-a"));
      } else if(isSeries) {
        const card=Array.from(host.querySelectorAll("[data-metric]")).find(el=>el.dataset.metric===item.key);
        if(!card) {
          if(!$("load-series")?.disabled) fail();
          return;
        }
        cancel();
        if(card.hidden) {
          const filter=host.querySelector('select[aria-label="Indicator group"]');
          if(!filter) return fail();
          filter.value="All indicators";
          filter.dispatchEvent(new Event("change"));
          if(card.hidden) return fail();
        }
        card.tabIndex=-1;
        focus(card);
      } else {
        if(!host.open) return cancel();
        const search=host.querySelector('input[type="search"]');
        if(!search) return;
        cancel();
        const [mode,origin]=host.querySelectorAll("select");
        if(!mode||!origin||!Array.from(mode.options).some(o=>o.value==="reference")) return fail();
        mode.value="reference";
        search.value=item.name;
        search.dispatchEvent(new Event("input",{bubbles:true}));
        origin.value=String(item.id);
        if(!origin.value) return fail();
        origin.dispatchEvent(new Event("input",{bubbles:true}));
        focus(origin);
      }
    }
    apply();
  }
  function commands(offset=0) {
    cancelLookup();
    previous.textContent="Previous securities";
    next.textContent="More securities";
    pages.hidden=true;
    firstSecurity=offset;
    const text=query.value.trim().toLowerCase().replace(/\s*<go>$/,"").trim();
    const saved=text.match(/^@(pins|recent|saved)(?:\s+(.*))?$/);
    const related=text.match(/^@related(?:\s+(.*))?$/);
    const guide=text.startsWith("?");
    const term=(guide?text.slice(1).trim():text).replace(/(^|\s)gp$/,"$1chart")
      .replace(/^splc$/,"exposure").replace(/^mon$/,"home");
    const labels={CHART:"GP",EXPOSURE:"SPLC",HOME:"MON"};
    results.replaceChildren();
    commandActions=[];
    function option(label,target,layout,guideText) {
      const run=()=>{
        dialog.close();
        // Cancel preserves the underlying selection. Navigation must not leave
        // the next screen covered by a stale drawer or inert under a chart.
        if ($("overlay")?.classList.contains("open")) $("close").click();
        if ($("gp")?.classList.contains("expanded")) $("gp-expand").click();
        if(target.resource) followReference(target.resource);
        else visit(target,layout);
      };
      const button=tb(label,run);
      if(guideText) button.dataset.guide=guideText;
      button.id="shell-command-"+commandActions.length;
      button.style.color="var(--chrome-text, var(--ink))";
      button.setAttribute("role","option");
      button.tabIndex=-1;
      results.append(button);
      commandActions.push(run);
    }
    let ambiguous=false,extra="";
    // Some public panels mount only on first navigation. Keep their static
    // entries discoverable without mounting a workspace while the user types.
    function availablePanel(id) {
      const panel=$(id);
      if (panel) return !panel.hidden;
      if (id==="reported-segment-results" || id==="public-filing-desk") return !!filingTab(id);
      switch (id) {
        case "provider-status-summary": return !!$("data-health");
        case "filing-monitor": return !!$("view-news");
        case "port-distance": return !!$("atlas-input");
        case "bulk-match":
        case "identifier-desk":
        case "derivative-contracts":
        case "fund-disclosures":
        case "entity-crosswalk": return !!$("identity-candidate");
        case "brain-filing-digest": return !!terminalState.selected && !!$("brain-status");
        default: return false;
      }
    }
    function panelResults(input, relatedOnly) {
      const route = normalizeView(location.hash);
      const available = destinations.filter(d => (!relatedOnly || d.route === route ||
        (route === "watchlist" && d.route === "universe") ||
        (route === "storage" && d.route === "data") ||
        (defaultTab.has(route) && defaultTab.has(d.route))) && availablePanel(d.panel));
      for (const {route,tab,panel,label} of matchResearchDestination(available,input))
        option(label+" · "+viewNames[route],{route,tab,panel},undefined,researchGuide(panel,label,report));
    }
    let resources=null;
    if(report.sec_issuers&&!guide&&!related&&!saved) {
      try {resources=publishedDirectory(text,directoryContext,offset);}
      catch {resources={rows:[],count:0,empty:"This source failed validation. Check coverage and dates."};}
    }
    if(resources) {
      for(const entry of resources.rows) option(entry.label,{resource:entry});
      if(resources.count>resources.rows.length) {
        pages.hidden=false;
        previous.textContent="Previous references";
        next.textContent="More references";
        previous.disabled=offset===0;
        next.disabled=offset+resources.rows.length>=resources.count;
        extra=" · References "+(offset+1)+"–"+(offset+resources.rows.length)+" of "+resources.count+" · Alt + Page Up or Page Down";
      }
      ambiguous=resources.count>1;
    } else if(related) {
      panelResults(related[1] || "", true);
    } else if(saved) {
      const name=saved[1]==="saved"?"templates":saved[1];
      for(const entry of lists[name]) {
        const template=name==="templates";
        const target=template?entry.target:entry;
        if(target.key && !byKey.has(target.key)) continue;
        const label=(template?entry.name+" · ":"")+nameOf(target);
        if(label.toLowerCase().includes(saved[2]??""))
          option(label,target,template?entry.layout:undefined);
      }
    } else {
      const matches=functions.filter(fn=>[fn.code,fn.label,fn.route,fn.tab,labels[fn.code]]
        .some(word=>word?.toLowerCase().includes(term)));
      matches.sort((a,b)=>Number(b.code.toLowerCase()===term)-Number(a.code.toLowerCase()===term));
      for(const fn of matches) {
        const label=fn.code+(labels[fn.code]?" / "+labels[fn.code]:"")+" · "+fn.label;
        option(label,{route:fn.route,tab:fn.tab},undefined,guide || term?commandGuide(fn.code,report):"");
      }
      // Keep unqualified ticker text available for issuer discovery.
      if(report.sec_issuers) for(const [code,label] of publications) {
        const word=code.toLowerCase();
        const match=guide ? (word+" "+label.toLowerCase()).includes(term) :
          (code==="MACRO" && "macro economy".includes(term)) || term==="macro "+word;
        if(match) option(code+" · "+label,{route:"desk",tab:null,publication:code},undefined,commandGuide(code,report));
      }
      if (guide) {
        panelResults(term,false);
        if(catalog && (term==="flds" || term==="field catalog"))
          option("FLDS · SEC field catalog",{resource:{kind:"field",metric:"revenue"}},undefined,
            "Enter FLDS with a metric, alias or SEC tag to inspect a field.");
      }
      if(term && !guide) {
        const words=term.split(/\s+/);
        const fn=words.length>1 && functions.find(f=>
          (["DES","FA","CHECK","BRAIN","CHART","COMP","JOURNAL","ALERT"].includes(f.code) ||
           (f.code==="NEWS" && report.sec_issuers && availablePanel("filing-monitor"))) &&
          f.code.toLowerCase()===words.at(-1));
        if(fn) words.pop();
        const found=directoryLookup(report.rows,words.join(" "),offset);
        ambiguous=found.ambiguous;
        if (!fn && !found.count && !term.includes("@") && !/^cik[: ]/.test(term)) panelResults(term,false);
        if(found.count>found.rows.length) {
          const last=offset+found.rows.length;
          pages.hidden=false;
          previous.disabled=offset===0;
          next.disabled=last>=found.count;
          extra=" · Securities "+(offset+1)+"–"+last+" of "+found.count+" · Alt + Page Up or Page Down";
        }
        for(const row of found.rows) {
          const label=row.ticker+" · "+row.name+" / "+row.exchange+" · CIK "+row.cik+(fn?" · "+fn.label:"");
          const target={route:fn?fn.route:"terminal",tab:fn?fn.tab:"snapshot",key:securityKey(row)};
          if (fn?.code==="NEWS") Object.assign(target,{panel:"filing-monitor",issuerFilter:true});
          option(label,target,undefined,commandGuide(fn?.code||"DES",report,row));
        }
      }
    }
    query.setAttribute("aria-expanded","true");
    // Paging must not activate a coincidentally matching workspace. Listing
    // collisions require an explicit choice on every page, including the last.
    markOption(ambiguous || offset ? -1 : 0);
    if (commandIndex<0) results.scrollTop=0;
    feedback.textContent=ambiguous&&resources?"Choose a reference with ↑ or ↓ before Enter."+extra:
      ambiguous?"Multiple exact securities. Choose with ↑ or ↓ before Enter."+extra:
      guide?"↑ ↓ move · Page Up / Down jump · Enter opens · Esc closes. Append FA, GP or DES to a company.":
      commandActions.length+" results"+extra;
    if(!commandActions.length) results.append(tn("p",resources?resources.empty:saved?"No matching saved entries.":"No matching function or published company."));
  }
  function enable(on, fromLoad = false) {
    if (!on && !activeDetail?.publication) activeDetail = null;
    if (on && !byKey) byKey = new Map(report.rows.map(row => [securityKey(row), row]));
    terminalShell = on ? {changed, restore, commands} : null;
    document.documentElement.dataset.shell = on ? "v2" : "classic";
    $("shell-tools").hidden = !on;
    mobileNav.hidden = !on && !report.sec_issuers;
    mobileNav.setAttribute("aria-expanded", "false");
    toggle.textContent = on ? "Hide terminal tools" : "Show terminal tools";
    toggle.setAttribute("aria-pressed", String(on));
    launcher.textContent = on ? "Functions / Ctrl K" : launcherText;
    launcher.setAttribute("aria-keyshortcuts","Control+k Meta+k");
    launcher.setAttribute("aria-label", on ? "Open function directory" : "Open command search");
    help.hidden=feedback.hidden=!on;
    pages.hidden=true;
    if(on) query.setAttribute("aria-describedby",help.id+" "+feedback.id);
    else query.removeAttribute("aria-describedby");
    heading.textContent = on ? "Function directory" : classicHeading;
    if (on) {
      for (const name of Object.keys(lists)) lists[name] = readList(name);
      query.setAttribute("role", "combobox");
      query.setAttribute("aria-autocomplete", "list");
      query.setAttribute("aria-controls", results.id);
      query.setAttribute("aria-expanded", "false");
      results.setAttribute("role", "listbox");
      if (fromLoad) restore();
      else sync(false);
    } else {
      $("shell-inspector").hidden = true;
      $("shell-layout").classList.remove("with-inspector");
      if (windows) windows.stop();
      if (drawDock) drawDock(layout.dock);
      if (drawReleases) drawReleases(null,false);
      for (const attribute of ["role", "aria-autocomplete", "aria-controls", "aria-activedescendant", "aria-expanded"])
        query.removeAttribute(attribute);
      results.removeAttribute("role");
    }
    if (!fromLoad) write("enabled", on);
  }
  toggle.onclick = () => {
    enable(!terminalShell);
    // A collapsed navigation rail hides the switch. Keep the return path reachable.
    (mobileNav.offsetWidth ? mobileNav : toggle).focus({preventScroll: true});
  };
  toggle.hidden = false;
  mobileNav.onclick = () => mobileNav.setAttribute("aria-expanded",
    String(mobileNav.getAttribute("aria-expanded") !== "true"));
  $("shell-sidebar-nav").addEventListener("click", event => {
    if (mobileNav.offsetWidth && event.target.closest('a[href^="#"]')) {
      mobileNav.setAttribute("aria-expanded", "false");
      $("main-content").focus({preventScroll: true});
    }
  });
  mobileNav.closest(".sidebar").addEventListener("keydown", event => {
    if (event.key === "Escape" && mobileNav.offsetWidth && mobileNav.getAttribute("aria-expanded") === "true") {
      mobileNav.setAttribute("aria-expanded", "false");
      mobileNav.focus();
    }
  });
  $("shell-cutoff").textContent = report.as_of ? "Cutoff " + report.as_of : "Cutoff unavailable";
  for (const panel of ["research", "inspector"]) {
    const select = $("shell-" + panel + "-group");
    for (const [value, label] of [["", "Independent"], ["A", "Group A"], ["B", "Group B"]])
      select.add(new Option(label, value));
    select.onchange = () => changeGroup(panel, select.value);
  }
  $("shell-inspect").onclick = () => {
    layout.open = !layout.open;
    if (layout.open && !layout.entities[slot("inspector")])
      layout.entities[slot("inspector")] = selection();
    sync(false);
  };
  $("shell-inspect-selection").onclick = () => {
    layout.entities[slot("inspector")] = selection();
    sync(false);
  };
  $("shell-metric").onchange = event => { layout.metric = event.target.value; sync(false); };
  $("shell-brain").onclick = () => visit({route: "brain", tab: "brain"});
  $("shell-navigation").ontoggle = () => { if (terminalShell && $("shell-navigation").open) renderShelf(); };
  $("shell-pin-function").onclick = () => {
    const {route, tab} = current();
    pin({route, tab, ...activeDetail});
  };
  $("shell-pin-company").onclick = () => {
    if (selection()) pin({route: "terminal", tab: "snapshot", key: selection()});
  };
  $("shell-save-workspace").onsubmit = event => {
    event.preventDefault();
    const input = $("shell-template-name"), name = input.value.trim();
    if (!name) return status("Enter a workspace name.");
    if (lists.templates.some(item => item.name === name)) return status("A workspace with that name already exists.");
    if (lists.templates.length >= limits.templates) return status("Remove a workspace before adding another.");
    status("Saved workspace " + name + ".");
    saveList("templates", [{name, target: current(), layout: structuredClone(layout)}, ...lists.templates]);
    input.value = "";
    renderShelf();
  };
  query.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (event.key==="Escape") {
      event.preventDefault();
      event.stopPropagation();
      dialog.close();
      if ($("gp")?.classList.contains("expanded")) $("gp-expand").focus();
      else if (!$("overlay")?.classList.contains("open")) launcher.focus();
      return;
    }
    if (!terminalShell || !commandActions.length) return;
    if (event.altKey && (event.key==="PageDown" || event.key==="PageUp")) {
      event.preventDefault();
      turnPage(event.key==="PageDown"?1:-1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if(commandIndex>=0) commandActions[commandIndex]();
    } else if ((event.ctrlKey || event.metaKey) && (event.key==="Home" || event.key==="End")) {
      event.preventDefault();
      markOption(event.key==="Home" ? 0 : commandActions.length-1);
    } else if (event.key==="PageDown" || event.key==="PageUp") {
      event.preventDefault();
      markOption(Math.max(0,Math.min(commandActions.length-1,commandIndex+(event.key==="PageDown"?8:-8))));
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const from=commandIndex<0 && event.key==="ArrowUp"?0:commandIndex;
      markOption((from + (event.key === "ArrowDown" ? 1 : -1) + commandActions.length) % commandActions.length);
    }
  });
  // A native close event may arrive after the next keyboard invocation.
  dialog.addEventListener("close", () => {
    if (terminalShell && !dialog.open) query.setAttribute("aria-expanded", "false");
  });
  window.addEventListener("storage", event => {
    if (!terminalShell) return;
    for (const name of Object.keys(lists))
      if (event.key === null || event.key === prefix + name) lists[name] = readList(name);
    if ($("shell-navigation").open) renderShelf();
  });
  // Restore both modes. Otherwise a Classic reload leaves the directory-only
  // help visible and the launcher without a keyboard shortcut description.
  const enabled=readPreference(prefix+"enabled",report.sec_issuers?"true":"false")==="true";
  enable(enabled,true);
  if (!enabled && savedPublication(history.state))
    navigateWorkspace(location.hash, false, savedPublication(history.state));
}


// No reference to a report row crosses this boundary. Do not add market,
// user, research or provider fields to this public SEC-only contract.
function publishedSEC(snapshot) {
  const issuers=new Map(), cutoff=snapshot.as_of;
  function day(value) {
    return typeof value==="string" && /^\d{4}-\d\d-\d\d$/.test(value) &&
      Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
  }
  function normalize(value) {
    if (typeof value!=="string" || !/^\d{1,10}$/.test(value) || !Number(value))
      throw new TypeError("CIK must be a positive 1–10 digit string.");
    return value.padStart(10,"0");
  }
  if (!(snapshot.sec_issuers===true || Number.isSafeInteger(snapshot.sec_issuers) && snapshot.sec_issuers>0)
      || !day(cutoff) || !Array.isArray(snapshot.rows)) throw Error("SEC snapshot required.");
  let invalidIdentifiers=0;
  for (const row of snapshot.rows) {
    if(typeof row?.cik!=="string" || !/^\d{1,10}$/.test(row.cik) || !Number(row.cik)) {
      invalidIdentifiers++;
      continue;
    }
    const cik=normalize(row.cik);
    if (!issuers.has(cik)) issuers.set(cik,[]);
    issuers.get(cik).push(row);
  }
  const keys=[...issuers.keys()].sort();
  // Deliberate subset of issuerAccountTags. Do not expand the API implicitly
  // when the full statement viewer gains another line.
  const tags={
    revenue:["RevenueFromContractWithCustomerExcludingAssessedTax","Revenues","SalesRevenueNet"],
    operating_income:["OperatingIncomeLoss"],net_income:["NetIncomeLoss"],
    operating_cash:["NetCashProvidedByUsedInOperatingActivities"],
    capex:["PaymentsToAcquirePropertyPlantAndEquipment"],assets:["Assets"],liabilities:["Liabilities"],
    equity:["StockholdersEquity"],current_assets:["AssetsCurrent"],current_liabilities:["LiabilitiesCurrent"],
    cash:["CashAndCashEquivalentsAtCarryingValue"],interest_expense:["InterestExpenseNonOperating","InterestExpense"],
    gross_profit:["GrossProfit"],cost_of_revenue:["CostOfRevenue","CostOfGoodsAndServicesSold"],
    retained_earnings:["RetainedEarningsAccumulatedDeficit"]
  };
  const balances=new Set(["assets","liabilities","equity","current_assets","current_liabilities","cash","retained_earnings"]);
  const metrics=Object.freeze(Object.keys(tags));
  // Same field IDs and tag allowlist as inspect(). No new issuer data is
  // collected. Units are those in the existing public companyfacts contract.
  const dictionary={
    revenue:["Revenue",["sales","turnover"],"Recognized net sales or contract revenue. Check the reported tag before comparing periods."],
    operating_income:["Operating income",["operating profit","income from operations"],"Operating profit or loss as reported, before non-operating items."],
    net_income:["Net income",["net earnings","profit or loss"],"Net income or loss attributed to the parent. Distinguish this from consolidated income including outside interests."],
    operating_cash:["Operating cash flow",["CFO","OCF","cash from operations"],"Net cash provided by or used in operating activities."],
    capex:["PP&E payments",["capital expenditures","plant and equipment"],"Payments tagged as property, plant and equipment. Check the statement for combined software or other expenditures."],
    assets:["Total assets",["asset balance"],"Carrying value of all reported assets at fiscal year end."],
    liabilities:["Total liabilities",["liability balance"],"Reported obligations at fiscal year end, including non-debt liabilities."],
    equity:["Stockholders’ equity",["book equity","shareholders equity"],"Reported stockholders’ equity or deficit, excluding noncontrolling interests."],
    current_assets:["Current assets",["short term assets"],"Assets classified as current by the issuer."],
    current_liabilities:["Current liabilities",["short term liabilities"],"Liabilities classified as current by the issuer."],
    cash:["Cash and equivalents",["cash balance","cash equivalents"],"Cash and cash equivalents at carrying value. Restricted cash and investments are separate concepts."],
    interest_expense:["Interest expense",["interest costs"],"Interest expense for the fiscal period. Check whether the tag is restricted to non-operating expense."],
    gross_profit:["Gross profit",["gross income"],"Reported gross profit before operating expenses. This field is a dollar amount."],
    cost_of_revenue:["Cost of revenue",["cost of sales","COGS"],"Reported costs of revenue or of goods and services sold. Review issuer classifications."],
    retained_earnings:["Retained earnings",["accumulated deficit"],"Earnings retained in the business or the accumulated deficit at year end."]
  };
  function describe(metric) {
    if(!metrics.includes(metric)) throw new RangeError("Unsupported annual metric.");
    const [name,aliases,definition]=dictionary[metric];
    return {schema:"yelsky.sec.field.v1",id:"sec.annual."+metric,metric,name,aliases:[...aliases],definition,
      tags:[...tags[metric]],basis:balances.has(metric)?"instant":"annual",taxonomy:"us-gaap",
      type:"number",unit:"USD",currency:"USD",scale:1,source:"SEC EDGAR companyfacts",
      access:"Public snapshot facts only. Check original source terms for reuse.",
      scope:"One retained annual period per issuer. No historical reconstruction."};
  }
  function fieldDate(before) {
    if(!day(before) || before<"1900-01-01" || before>cutoff)
      throw new RangeError("Choose a date within the report cutoff.");
  }
  function restrict(result,before) {
    return result.fact && result.fact.filed>=before ? {status:"outside",fact:null} : result;
  }
  function inspectAt(cik,metric,before=cutoff) {
    fieldDate(before);
    return restrict(inspect(cik,metric),before);
  }
  function coverage(metric,before=cutoff) {
    const definition=describe(metric);
    fieldDate(before);
    const counts={available:0,missing:0,invalid:0,conflict:0,outside:0};
    let unknownStarts=0, firstEnd=null, lastEnd=null;
    for(const key of keys) {
      const {status,fact}=restrict(inspect(key,metric),before);
      counts[status]++;
      if(!fact) continue;
      if(fact.basis==="annual" && !fact.start) unknownStarts++;
      if(!firstEnd || fact.period<firstEnd) firstEnd=fact.period;
      if(!lastEnd || fact.period>lastEnd) lastEnd=fact.period;
    }
    return {schema:"yelsky.sec.coverage.v1",id:definition.id,cutoffExclusive:before,snapshotBefore:cutoff,
      total:keys.length,invalidIdentifiers,counts,unknownStarts,firstEnd,lastEnd};
  }
  function one(row,cik,metric) {
    const period=row.period_end, value=row.metrics?.[metric], proof=row.evidence?.[metric];
    if(value==null || proof==null) return {status:"missing",fact:null};
    const invalid={status:"invalid",fact:null};
    if (!Number.isFinite(value) || Math.abs(value)>Number.MAX_SAFE_INTEGER || !day(period) || !day(proof.filed) || !tags[metric].includes(proof.tag) ||
        period>proof.filed || proof.filed>=cutoff || !proof || typeof proof!=="object" || Array.isArray(proof) ||
        typeof proof.accession!=="string" || !/^\d{10}-\d{2}-\d{6}$/.test(proof.accession) ||
        !Number(proof.accession.slice(0,10)) || !Number(proof.accession.slice(-6))) return invalid;
    // A filing agent may submit on behalf of the issuer. Its accession
    // prefix must not be used to infer the issuer's CIK.
    if (Object.hasOwn(proof,"cik") && (!(typeof proof.cik==="string" || Number.isSafeInteger(proof.cik)) ||
        !/^\d{1,10}$/.test(proof.cik) || String(proof.cik).padStart(10,"0")!==cik)) return invalid;
    for (const [key,expected] of [["end",period],["value",value],["taxonomy","us-gaap"],["unit","USD"],["currency","USD"]])
      if(Object.hasOwn(proof,key) && proof[key]!==expected) return invalid;
    if(Object.hasOwn(proof,"form") && !["10-K","10-K/A"].includes(proof.form)) return invalid;
    const retained=row.period_starts;
    if(Object.hasOwn(row,"period_starts") && (!retained || typeof retained!=="object" || Array.isArray(retained)))
      return invalid;
    const instant=balances.has(metric);
    const start=proof.start??retained?.[metric]??null;
    if (instant) {
      if(start!==null || retained?.[metric]!=null) return invalid;
    } else if(retained || Object.hasOwn(proof,"start")) {
      if(!day(start) || retained && retained[metric]!==start ||
         Object.hasOwn(proof,"start") && proof.start!==start) return invalid;
      const days=(Date.parse(period)-Date.parse(start))/86400000+1;
      if(days<350 || days>380) return invalid;
    }
    const accession=proof.accession;
    return {status:"available",fact:{cik,metric,period,value,unit:"USD",filed:proof.filed,tag:proof.tag,
      accession,start,basis:instant?"instant":"annual",form:proof.form??null,
      index:"https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+accession.replaceAll("-","")+"/"+accession+"-index.htm"}};
  }
  function inspect(cik,metric) {
    cik=normalize(cik);
    if(!metrics.includes(metric)) throw new RangeError("Unsupported annual metric.");
    const group=issuers.get(cik);
    if(!group) return {status:"missing",fact:null};
    const first=one(group[0],cik,metric);
    for(let i=1;i<group.length;i++) {
      const other=one(group[i],cik,metric);
      if(other.status!==first.status || first.fact && Object.keys(first.fact).some(k=>first.fact[k]!==other.fact[k]))
        return {status:"conflict",fact:null};
    }
    return first;
  }
  return Object.freeze({
    version:1, source:"SEC EDGAR", cutoffExclusive:cutoff, count:keys.length, invalidIdentifiers, metrics,
    list(offset=0,limit=50) {
      if (!Number.isSafeInteger(offset) || offset<0 || !Number.isInteger(limit) || limit<1 || limit>100)
        throw new RangeError("Use a nonnegative integer offset and a limit of 1–100.");
      return keys.slice(offset,offset+limit);
    },
    inspect,inspectAt,describe,coverage,
    annual(cik,metric) {return inspect(cik,metric).fact;}
  });
}

// Match only receipts already held by the issuer panel. An accession's
// first ten digits may identify an agent. They are never a security key.
function accessionDirectory(rows,accession,before) {
  if(!report.sec_issuers || !terminalFilingDay(before) || before>report.as_of ||
      typeof accession!=="string" || !/^\d{10}-\d\d-\d{6}$/.test(accession) ||
      !Number(accession.slice(0,10)) || !Number(accession.slice(-6))) return [];
  const results=[],seen=new Set(),conflicts=new Set(),days=new Map();
  for(const row of rows) {
    if(row?.reported_shares?.accession!==accession && row?.market_cap_provenance?.accession!==accession &&
        row?.quarterly_filing?.accession!==accession) continue;
    if(!filingRowCik(row) || typeof row.ticker!=="string" || !row.ticker.trim() ||
       typeof row.exchange!=="string" || !row.exchange.trim()) continue;
    const key=securityKey(row),issuer=Number(row.cik);
    seen.add(key);
    const view=terminalFilingView(row,before);
    if(!view) continue;
    const {cap,filing,reported}=view;
    const index=cap?.accession===accession && (reported || cap.estimated===true) && shareFilingIndex(row,cap);
    const source=filing?.accession===accession && quarterSource(row,filing);
    const quarter=source && quarterSource(row,row.quarterly_filing)===source &&
      (source.endsWith("/"+accession+"-index.htm") || source.endsWith("/"+accession+"-index.html"));
    if(!index && !quarter) continue;
    const filed=index?cap.shares_filed:filing.filed;
    if((quarter && filed!==filing.filed) || (days.has(issuer) && days.get(issuer)!==filed)) conflicts.add(issuer);
    days.set(issuer,filed);
    const labels=[];
    if(index) labels.push("shares as of "+cap.shares_date);
    if(quarter) labels.push(filing.form+" ended "+filing.period_end);
    results.push({kind:"filing",key,issuer,accession,url:index||source,
      label:row.ticker+" / "+row.exchange+" · CIK "+row.cik+" · "+accession+" · filed "+filed+" · "+labels.join(" · ")});
  }
  // The navigation map resolves one row per listing. A second row with
  // the same key could otherwise redirect even when its accession differs.
  const unique=new Set();
  for(const row of rows) {
    if(!row) continue;
    const key=securityKey(row);
    if(!seen.has(key)) continue;
    if(unique.has(key)) conflicts.add(Number(row.cik));
    unique.add(key);
  }
  return results.filter(entry=>!conflicts.has(entry.issuer));
}

// Explicit resource prefixes keep tickers, saved workspaces and issuer search
// separate. All lookups use public references in memory. Typing never fetches.
function publishedDirectory(input,context,offset=0) {
  const term=input.trim().toLowerCase();
  const field=/^flds(?:\s+(.+))?$/.exec(term);
  if(field && !/^flds (?:(?:us )?equity (?:gp|fa|des|chart)|us equity|gp|fa|des|chart|check|brain|comp|journal|alert|news)$/.test(term)) {
    if(!Number.isSafeInteger(offset)||offset<0) throw new RangeError("Invalid resource offset.");
    const rows=context.fields(field[1]??"");
    return {kind:"field",rows:rows.slice(offset,offset+40),count:rows.length,
      empty:"No matching annual SEC field. Try FLDS sales, FLDS CFO or FLDS AssetsCurrent."};
  }
  const prefix=/^(?:sec|acc|accession)\s+(.+)$/.exec(term);
  const match=/^(\d{10})(?:-(\d{2})-|(\d{2}))(\d{6})$/.exec(prefix?prefix[1]:term);
  if(match || (prefix && /^\d/.test(prefix[1]))) {
    if(!Number.isSafeInteger(offset)||offset<0) throw new RangeError("Invalid resource offset.");
    const value=match && [match[1],match[2]||match[3],match[4]].join("-");
    const results=value?context.filings(value).sort((a,b)=>a.label.localeCompare(b.label,"en")):[];
    return {kind:"filing",rows:results.slice(offset,offset+40),count:results.length,
      empty:value?"No matching share or quarterly index at this filing cutoff.":"Use the full SEC accession, with both hyphens or neither."};
  }
  const resource=/^(fx|wdi|port|airport|series)\s+(.+)$/.exec(term);
  if(!resource||/\s+(?:(?:us\s+)?equity|gp|fa|des|chart|check|brain|comp|journal|alert|news)$/i.test(input)) return null;
  if(!Number.isSafeInteger(offset)||offset<0) throw new RangeError("Invalid resource offset.");
  const [,kind,raw]=resource;
  const clean=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
  const query=clean(raw),tokens=query.split(/\s+/);
  const fits=text=>tokens.every(token=>clean(text).includes(token));
  let rows=[],empty="No matching public reference in this report.";
  if(kind==="fx") {
    const pair=/^([a-z]{3})(?:\s*\/\s*|\s+)?([a-z]{3})$/.exec(query);
    empty="Use FX EUR/USD to find a published currency pair.";
    if(pair) {
      const base=pair[1].toUpperCase(),quote=pair[2].toUpperCase();
      empty="No published "+base+"/"+quote+" pair at the selected FX cutoff.";
      const shown=new Set();
      for(const entry of context.rates()) {
        if(base===quote||shown.has(entry.source)||!officialFxCross(entry,base,quote)) continue;
        shown.add(entry.source);
        rows.push({kind,base,quote,id:entry.id,
          label:base+"/"+quote+" · "+entry.name+" · "+entry.observation+" · released "+entry.release});
      }
    }
  } else if(kind==="wdi") {
    const countries=context.economies();
    if(countries===null) empty="A private comparison is open. Clear it in Macro before opening public profiles.";
    else {
      empty="No matching economy. Open MACRO WDI to load the complete published directory.";
      const listed=new Map();
      for(const [code,name] of countries) {
        if(/^[A-Z]{3}$/.test(code)&&typeof name==="string"&&name.trim())
          listed.set(code,name.replace(/\s*\([A-Z]{3}\)$/,""));
      }
      for(const [code,name] of listed) if(fits(code+" "+name))
        rows.push({kind,code,label:code+" · "+name+" · World Bank profile",exact:code.toLowerCase()===query});
    }
  } else if(kind==="series") {
    for(const [key,[title,unit,source]] of Object.entries(context.catalog())) {
      if(fits(key+" "+title+" "+source)) rows.push({kind,key,label:title+" · "+source+" · "+unit,
        exact:key.toLowerCase()===query||clean(source.split(" · ").at(-1))===query});
    }
    empty="No matching official series. Try SERIES DGS10 or SERIES payroll.";
  } else {
    for(const row of context.points(query)) {
      if(row.kind!==kind) continue;
      rows.push({kind,id:row.id,name:row.name,
        label:row.name+" · "+kind+" · "+row.lat.toFixed(4)+"°, "+row.lon.toFixed(4)+"° · Natural Earth"});
    }
  }
  if(rows.some(r=>r.exact)) rows=rows.filter(r=>r.exact);
  if(kind!=="fx") rows.sort((a,b)=>a.label.localeCompare(b.label,"en"));
  return {kind,rows:rows.slice(offset,offset+40),count:rows.length,empty};
}

// Published associations only. An issuer ID can have several securities.
function directoryLookup(rows,input,offset=0) {
  if (!Number.isSafeInteger(offset) || offset<0) throw new RangeError("Invalid directory offset.");
  const clean=x=>String(x??"").trim().replace(/\s+/g," ").toLowerCase();
  const term=clean(input).replace(/\s+(?:us\s+)?equity$/,"");
  const cik=term.match(/^cik(?:\s*:\s*|\s+)(\d{1,10})$/);
  const exact=[],partial=[];
  const parts=term.split("@");
  const exchange=parts.length>1?parts[1].trim():null;
  const ticker=parts[0].trim();
  if(!ticker || parts.length>2 || exchange==="" || (!cik && /^cik[: ]/.test(term)))
    return {rows:[],ambiguous:false,count:0};
  for(const row of rows) {
    const symbol=clean(row.ticker);
    if(exchange!==null && (clean(row.exchange)!==exchange || symbol!==ticker)) continue;
    if(cik) {
      if(/^\d{1,10}$/.test(String(row.cik)) && String(row.cik).padStart(10,"0")===cik[1].padStart(10,"0")) exact.push(row);
    } else if(symbol===ticker) exact.push(row);
    else if(clean([row.ticker,row.name,row.exchange].join(" ")).includes(term)) partial.push(row);
  }
  const all=exact.length?exact:partial;
  return {rows:all.slice(offset,offset+40),ambiguous:exact.length>1,count:all.length};
}

// A single, bounded rule over the same annual, public-only interface as the directory.
// No expression strings, report rows, owner state or user-supplied code cross this boundary.
function annualRule(api,cik,left,right,comparison,threshold) {
  if(!api.metrics.includes(left) || !api.metrics.includes(right) || left===right ||
     !["at least","below"].includes(comparison) || !Number.isFinite(threshold))
    throw new RangeError("Choose two different annual facts and a finite threshold.");
  const first=api.inspect(cik,left), second=api.inspect(cik,right);
  const a=first.fact, b=second.fact;
  const reason=first.status==="conflict" || second.status==="conflict" ?
      "Conflicting filing receipts across listings for this CIK." :
    first.status==="invalid" || second.status==="invalid" ?
      "Check the issuer, tag, unit, fiscal dates and filing receipt." :
    !a || !b ? "Two eligible filing receipts required." :
    a.period!==b.period || a.accession!==b.accession || a.filed!==b.filed ||
      (a.form && b.form && a.form!==b.form) ? "The annual facts have different filing receipts." :
    a.basis==="annual" && b.basis==="annual" && (!a.start || a.start!==b.start) ?
      "Two annual flows require matching fiscal starts." :
    b.value<=0 ? "A positive denominator is required." :
    !Number.isFinite(a.value/b.value) ? "Ratio outside numeric range." : null;
  const ratio=reason ? null : a.value/b.value;
  return {schema:"yelsky.annual-rule.v1",source:api.source,cutoffExclusive:api.cutoffExclusive,
    cik,left,right,comparison,threshold,ratio,reason,inputs:[a,b],states:[first.status,second.status],
    match:reason ? null : comparison==="below" ? ratio<threshold : ratio>=threshold};
}

// SEC filing dates are inclusive here. Statements use a strict upper bound.
// Source-specific dates, prices, models, imports and the page cutoff stay local.
function linkedFilingDates(through,cutoff) {
  function valid(day) {
    return typeof day==="string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && day>="1900-01-01" &&
      Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10)===day;
  }
  if (!valid(cutoff) || !valid(through) || through>=cutoff) throw Error("Outside SEC snapshot");
  return {through,before:new Date(Date.parse(through)+86400000).toISOString().slice(0,10)};
}

// A date entered but not applied is not a publication cutoff. The
// issuer panel and public directory read only the last successful link.
let terminalFilingBefore=null;
function activeTerminalFilingCutoff() {
  return terminalFilingBefore;
}

function mountFilingClock(cutoff, refreshFields) {
  const panels=[
    ["filing-monitor",'input[aria-label="Through"]',"through","Filing monitor"],
    ["issuer-accounts",'input[type="date"]',"before","Annual accounts"],
    ["brain-filing-digest",'input[type="date"]',"before","Filing changes"],
    ["evidence-tables",'input[type="date"]',"before","SEC tables"],
    ["action-review",'input[type="date"]',"before","Corporate actions"]
  ];
  const hub=tn("details"), day=tn("input"), label=tn("label","SEC filings through ");
  hub.id="shell-filing-clock";
  const lastDay=new Date(Date.parse(cutoff)-86400000).toISOString().slice(0,10);
  day.type="date";
  day.min="1900-01-01";
  day.value=day.max=lastDay;
  label.append(day);
  const status=tn("p","Independent dates.","val-note");
  status.setAttribute("role","status");
  // The digest copies its last filter into a fresh input on issuer changes.
  // Keep each panel's original date independently of its current DOM node.
  const dates=new Map(), saved=new WeakMap();
  let linked=null;

  function sync() {
    const names=[];
    for (const [id,selector,kind,name] of panels) {
      const panel=$(id), fields=panel?.querySelectorAll(selector);
      if (fields?.length!==1) continue;
      const field=fields[0], prior=saved.get(field);
      if (field.type!=="date" || field.max!==(kind==="through"?lastDay:cutoff)) continue;
      if (!linked && !prior) continue;
      if (linked && !prior) {
        const hint=tn("span"," · Linked in Inspector","val-note");
        field.after(hint);
        if (!dates.has(id)) dates.set(id,field.value);
        saved.set(field,{readOnly:field.readOnly,hint});
        field.readOnly=true;
      } else if (!linked) {
        prior.hint.remove();
        field.readOnly=prior.readOnly;
        saved.delete(field);
      }
      const next=linked?linked[kind]:dates.get(id);
      if (field.value!==next) {
        field.value=next;
        field.dispatchEvent(new Event("input",{bubbles:true}));
      }
      names.push(name);
    }
    const message=linked?"Through "+linked.through+" · filed before "+linked.before+" · "+
      (names.join(", ")||"Waiting for eligible panels"):"Independent dates.";
    if(status.textContent!==message) status.textContent=message;
  }
  // Reapply on issuer switches and on local Reset buttons. Observe only while
  // linked. Never initiate a document request or open a panel on the user's behalf.
  const roots=panels.map(([id])=>"#"+id).join(",");
  const observe=new MutationObserver(records=>{
    if (linked && records.some(record=>[...record.addedNodes,...record.removedNodes].some(node=>
      node.nodeType===1 && (node.matches(roots) || node.querySelector(roots))))) sync();
  });
  function afterReset(event) {
    if (event.target.closest("button") && event.target.closest(roots))
      queueMicrotask(()=>{if (linked) sync();});
  }
  function refreshFilingPanel() {
    terminalFilingBefore=linked?.before??null;
    refreshFields?.();
    if (typeof renderTerminalFiling==="function" && $("terminal-filing")) renderTerminalFiling();
    sync();
  }
  const clear=tb("Unlink and restore",()=>{
    observe.disconnect();
    document.removeEventListener("click",afterReset);
    linked=null;
    refreshFilingPanel();
    dates.clear();
    clear.disabled=true;
    day.value=lastDay;
  });
  clear.disabled=true;
  const apply=tb("Link dates",()=>{
    try {
      linked=linkedFilingDates(day.value,cutoff);
    } catch {
      status.textContent="Choose a date from 1900 through "+lastDay+". "+
        (linked?"Still linked through "+linked.through+".":"Independent dates.");
      return;
    }
    clear.disabled=false;
    refreshFilingPanel();
    observe.observe(document.body,{subtree:true,childList:true});
    document.addEventListener("click",afterReset);
  });
  hub.append(tn("summary","Link SEC filing dates"),label,apply,clear,status,
    tn("p","This tab only. Linked filing filters exclude later filings. The rest of the workstation stays at its own dates. Earlier versions are not reconstructed.","val-note"));
  $("shell-evidence").before(hub);
}

// Published macro releases use inclusive day boundaries. SEC filing dates use
// a separate exclusive cutoff. Never propagate a value into an upload or a feed.
function publishedBoundaries(day,cutoff) {
  const valid=d=>typeof d==="string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && d>="1900-01-01" &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  if(!valid(day) || !valid(cutoff) || day>cutoff) throw Error("Outside publication snapshot");
  return {date:day,"datetime-local":day+"T23:59"};
}
function linkPublishedField(field,choices,reset) {
  const original=field.value, locked=field.readOnly, resetDisabled=reset?.disabled;
  // Lazy panels such as Official FX populate their choices on first input.
  // Snapshot the independent defaults before a linked cutoff can replace them.
  if(choices.length && choices.every(el=>!el.options.length))
    field.dispatchEvent(new Event("input",{bubbles:false}));
  const controls=choices.map(el=>[el,el.value]);
  const hint=tn("span"," · Linked in Inspector","val-note");
  field.after(hint);
  field.readOnly=true;
  if(reset) reset.disabled=true;
  function apply(value) {
    if(field.value===value) return;
    field.value=value;
    field.dispatchEvent(new Event("input",{bubbles:true}));
  }
  return {apply,restore(){
    hint.remove();
    field.readOnly=locked;
    if(reset) reset.disabled=resetDisabled;
    apply(original);
    // Restore the edition before its dependent quarter, bank or pair.
    for(const [el,value] of controls) {
      if(el.value===value || !Array.from(el.options).some(option=>option.value===value)) continue;
      el.value=value;
      el.dispatchEvent(new Event("change",{bubbles:true}));
    }
  }};
}
function mountPublishedDates(data) {
  const definitions=[
    ["bank_stress","bank-stress-history","Fed stress tests","Fed editions through",["Stress exercise","Stress institution"]],
    ["bank_credit","bank-credit-history","FDIC credit","Credit data through",["FDIC edition","Credit quarter"]],
    ["payments_releases","bea-payments","BEA payments","BEA known through ET",["Payments quarter"]],
    ["fx_reference","official-fx-reference","Official FX","FX release cutoff",
      ["Official FX observation","FX base currency","FX quote currency"]]
  ].filter(([key])=>data[key]?.length);
  if(!definitions.length) return;
  const hub=tn("details"),field=tn("input"),label=tn("label","Released through ");
  hub.id="shell-published-clock";
  field.type="date";field.min="1900-01-01";field.max=field.value=data.as_of;
  label.append(field);
  const choices=tn("div",undefined,"monitor-controls"),status=tn("p","Independent dates.","val-note");
  status.setAttribute("role","status");
  const items=definitions.map(([,id,name,aria,dependents])=>{
    const item=tn("label",name+" "),check=tn("input");
    check.type="checkbox";check.checked=true;
    item.append(check);choices.append(item);
    return {id,name,aria,dependents,check};
  });
  const linked=new Map();
  function unlink(item) {
    linked.get(item)?.restore();
    linked.delete(item);
  }
  const clear=tb("Restore publication dates",()=>{
    for(const item of items) unlink(item);
    field.value=data.as_of;
    clear.disabled=true;
    status.textContent="Independent dates.";
  });
  clear.disabled=true;
  const apply=tb("Apply publication dates",()=>{
    let bounds;
    try { bounds=publishedBoundaries(field.value,data.as_of); }
    catch {
      status.textContent="Choose a valid date through "+data.as_of+". Current filters are unchanged.";
      return;
    }
    const missing=[];
    for(const item of items) {
      if(!item.check.checked) {unlink(item);continue;}
      const panel=$(item.id);
      const el=panel?.querySelector('input[aria-label="'+item.aria+'"]');
      const type=item.id==="bea-payments"?"datetime-local":"date";
      if(!el || el.type!==type || el.max!==publishedBoundaries(data.as_of,data.as_of)[type]) {
        unlink(item);missing.push(item.name);continue;
      }
      if(linked.get(item)?.field!==el) {
        unlink(item);
        const controls=item.dependents.map(name=>panel.querySelector('select[aria-label="'+name+'"]')).filter(Boolean);
        const reset=item.id==="bea-payments" && Array.from(panel.querySelectorAll("button"))
          .find(b=>b.textContent==="Latest release");
        linked.set(item,{field:el,...linkPublishedField(el,controls,reset)});
      }
      linked.get(item).apply(bounds[type]);
    }
    clear.disabled=!linked.size;
    status.textContent=(linked.size?"Through "+bounds.date+" · "+Array.from(linked.keys(),x=>x.name).join(", "):
      "Independent dates.")+(missing.length?" · No matching panel for "+missing.join(", "):"");
  });
  hub.append(tn("summary","Link publication dates"),label,choices,apply,clear,status,
    tn("p","Apply links the checked archives and restores unchecked panels. BEA uses 23:59 Eastern. "+
      "The filter covers retained releases only. SEC filings, Risk inputs and other tabs stay independent.","val-note"));
  $("shell-evidence").before(hub);
}

// The catalog reads detached SEC receipts. Keep it independent of the saved
// four-choice observation lens so pre-existing vault layouts remain usable.
function publicFieldResults(api,query) {
  const clean=value=>value.trim().toLowerCase().replace(/[_\s-]+/g," ");
  const term=clean(query), terms=term.split(" ");
  const rows=[];
  for(const metric of api.metrics) {
    const field=api.describe(metric);
    const labels=[field.id,metric,field.name,...field.aliases,...field.tags].map(clean);
    if(!terms.every(t=>labels.some(label=>label.includes(t)))) continue;
    rows.push({kind:"field",metric,exact:labels.includes(term),
      label:field.name+" · "+field.id+" · USD · "+(field.basis==="annual"?"annual flow":"year end")});
  }
  return rows.some(r=>r.exact)?rows.filter(r=>r.exact):rows;
}

function fieldExport(api,cik,metric,before) {
  const field=api.describe(metric);
  const {fact}=api.inspectAt(cik,metric,before);
  if(!fact) return null;
  // Values and identifiers come from the validated receipt only. Never use
  // a company label, free-text command or other private field as a CSV cell.
  return [
    ["Field ID","Dictionary","Issuer","Value","Unit","Currency","Scale","Basis","Start","Period end",
     "Filed","Before (exclusive)","Snapshot before (exclusive)","Form","Taxonomy","Tag","Accession",
     "Filing index","Source","Classification","Scope","Reuse"],
    [field.id,field.schema,"CIK "+fact.cik,fact.value,field.unit,field.currency,field.scale,fact.basis,
     fact.start,fact.period,fact.filed,before,api.cutoffExclusive,fact.form,field.taxonomy,fact.tag,
     fact.accession,fact.index,field.source,"Reported",field.scope,field.access]
  ];
}

function mountPublicFields(api) {
  const panel=tn("details"), label=tn("label","Public field"), picker=tn("select");
  const output=tn("div"), coverage=tn("p",undefined,"val-note");
  const selector=tn("summary","SEC field catalog · FLDS");
  panel.id="shell-sec-fields";
  picker.setAttribute("aria-label","Public SEC field");
  for(const metric of api.metrics) picker.add(new Option(api.describe(metric).name,metric));
  label.append(picker);
  output.setAttribute("role","status");
  coverage.setAttribute("role","status");
  panel.append(selector,label,output,coverage);
  const observation=$("shell-metric").closest("label");
  observation.before(panel);
  let cik=null, ticker="", summary=null;
  const before=()=>activeTerminalFilingCutoff()??api.cutoffExclusive;
  function show() {
    output.replaceChildren();
    coverage.replaceChildren();
    observation.hidden=panel.open;
    $("shell-evidence").hidden=panel.open;
    selector.textContent=panel.open?"SEC field catalog · Close to return":"SEC field catalog · FLDS";
    if(!panel.open) return;
    const metric=picker.value, cutoff=before(), field=api.describe(metric);
    const note=text=>tn("p",text,"val-note");
    output.append(tn("strong",field.id),note(field.name+" · USD × 1 · "+(field.basis==="instant"?"year end":"annual flow")),
      tn("p",field.definition),note(field.source+" · US GAAP"),note("Filed before "+cutoff));
    if(cik) {
      const {status,fact}=api.inspectAt(cik,metric,cutoff);
      output.append(tn("p",(ticker?ticker+" · ":"")+"CIK "+cik));
      if(fact) {
        const line=tn("strong",fact.value.toLocaleString("en-US",{maximumSignificantDigits:17})+" USD");
        const link=tn("a",fact.accession);
        link.href=fact.index;
        link.target="_blank";
        link.rel="noopener noreferrer";
        const file=tb("Export field CSV",()=>{
          // An old button must not follow a different issuer or a later edit.
          if(!panel.open || !file.isConnected || picker.value!==metric || before()!==cutoff || cik!==fact.cik) return;
          const rows=fieldExport(api,cik,metric,cutoff);
          if(rows) terminalCSV(rows,"SEC-"+cik+"-"+metric+"-"+fact.period+".csv");
          else show();
        });
        const receipt=tn("p");
        receipt.append(link);
        output.append(line,tn("p",(fact.basis==="instant"?"As of ":fact.start?fact.start+" to ":"Start unknown · ended ")+fact.period),
          note(fact.tag),tn("p",(fact.form||"Form not retained")+" · filed "+fact.filed),receipt,file);
      } else {
        output.append(tn("p",{
          missing:"Missing value or filing receipt.",invalid:"Invalid receipt. Check dates, tag, units and issuer.",
          conflict:"Listings for this CIK disagree.",outside:"Outside the linked filing dates."
        }[status]));
      }
    } else output.append(tn("p","Choose Inspect selected company or link an issuer group."));
    const glossary=tn("details");
    glossary.append(tn("summary","Tags, scope and reuse"),note(field.tags.join(" · ")),
      note(field.aliases.join(" · ")),note(field.scope),note(field.access));
    output.append(glossary);
    if(!summary || summary.id!==field.id || summary.cutoffExclusive!==cutoff)
      summary=api.coverage(metric,cutoff);
    const {counts,total,firstEnd,lastEnd,invalidIdentifiers,unknownStarts}=summary;
    coverage.textContent="Report issuers · "+counts.available+" of "+total+
      " eligible · "+counts.missing+" missing · "+counts.invalid+" invalid · "+counts.conflict+
      " conflicting · "+counts.outside+" outside cutoff. "+
      (firstEnd?"Period ends "+firstEnd+" – "+lastEnd+". ":"")+
      (unknownStarts?unknownStarts+" flow starts unknown. ":"")+
      (invalidIdentifiers?invalidIdentifiers+" rows with invalid CIK excluded. ":"")+
      "Snapshot coverage only.";
  }
  panel.ontoggle=show;
  picker.onchange=show;
  return {
    update(issuer,symbol) {
      ticker=typeof symbol==="string" && /^[a-z0-9./-]{1,24}$/i.test(symbol)?symbol:"";
      cik=typeof issuer==="string" && /^\d{1,10}$/.test(issuer) && Number(issuer)?issuer.padStart(10,"0"):null;
      show();
    },
    open(metric) {
      if(!api.metrics.includes(metric)) return;
      picker.value=metric;
      panel.open=true;
      show();
      picker.focus({preventScroll:true});
      picker.scrollIntoView({block:"center"});
    },
    refresh:show
  };
}

function mountEvidenceLab(api) {
  const panel=tn("details"), output=tn("div");
  panel.id="shell-annual-rule";
  const subject=tn("p"), selection=(title,items,initial)=>{
    const label=tn("label",title), field=tn("select");
    for(const item of items) field.add(new Option(item.replaceAll("_"," "),item));
    field.value=initial;
    label.append(field);
    panel.append(label);
    return field;
  };
  panel.append(tn("summary","Annual evidence · Lab"),subject,
    tn("p","SEC · Local rules only · No AI or code execution","val-note"));
  const question=selection("Question",["Does the rule match?","What supports this result?","Which facts are missing?"],"Does the rule match?");
  const left=selection("Numerator",api.metrics,"operating_income");
  const right=selection("Denominator",api.metrics,"revenue");
  const comparison=selection("Ratio (×)",["at least","below"],"at least");
  const label=tn("label","Threshold (×)"), threshold=tn("input");
  threshold.type="number";
  threshold.step="any";
  threshold.value="0.1";
  label.append(threshold);
  output.setAttribute("role","status");
  panel.append(label,output);
  $("shell-evidence").before(panel);
  let cik=null;
  function update() {
    output.replaceChildren();
    if(!panel.open || !cik) return;
    let rule;
    try {
      rule=annualRule(api,cik,left.value,right.value,comparison.value,threshold.valueAsNumber);
    } catch(error) {
      output.append(tn("p",error.message));
      return;
    }
    const missing=[rule.left,rule.right].flatMap((key,i)=>rule.inputs[i]?[]:[key+" ("+rule.states[i]+")"]);
    const result=rule.reason || (rule.match?"Match":"No match")+" · "+rule.ratio.toLocaleString("en-US",{maximumSignificantDigits:6})+"×";
    const answer=question.selectedIndex===1 ? "Filing receipts · "+rule.inputs.filter(Boolean).length+" of 2" :
      question.selectedIndex===2 ? (missing.length?"Missing · "+missing.join(", "):"Both receipts available") : result;
    output.append(tn("strong",answer));
    if(answer!==result) output.append(tn("p",result));
    output.append(tn("p","Filed before "+rule.cutoffExclusive));
    for(const item of rule.inputs) {
      if(!item) continue;
      const link=tn("a",item.accession);
      link.href=item.index;
      link.target="_blank";
      link.rel="noopener noreferrer";
      output.append(tn("p",item.tag+" · "+item.value+" USD · "+
        (item.basis==="instant"?"as of ":item.start?item.start+" to ":"start unknown · ended ")+
        item.period+" · filed "+item.filed),link);
    }
    output.append(tb("Download JSON for Python",()=>{
      const file=tn("a");
      file.href=URL.createObjectURL(new Blob([JSON.stringify(rule,null,2)],{type:"application/json"}));
      file.download="annual-rule-"+rule.cik+".json";
      file.click();
      setTimeout(()=>URL.revokeObjectURL(file.href),1000);
    }));
  }
  panel.addEventListener("input",update);
  panel.ontoggle=update;
  return value=>{
    cik=value;
    subject.textContent=cik?"Inspector CIK "+cik:"Select a company to inspect.";
    update();
  };
}

// Desktop settings travel with workspace history. Live links are per window only.
// The public series selection is independent of security groups, metrics and saved layouts.
function mountPublishedInspector(anchor) {
  const box=tn("details"), summary=tn("summary","Public series sources");
  box.id="shell-series-evidence";
  const label=tn("label","Indicator "), select=tn("select"), proof=tn("div");
  select.setAttribute("aria-label","Inspect public series");
  proof.setAttribute("aria-live","polite");
  label.append(select);
  box.append(summary,label,proof);
  anchor.after(box);
  function show() {
    proof.replaceChildren();
    const row=publicSeriesEvidence.find(entry=>entry.id===select.value);
    if (!row) return;
    const values=tn("dl");
    const observed=row.value.toLocaleString("en-US",{maximumFractionDigits:10});
    const checked=row.checked && publicSeriesClock(row.checked);
    const fields=[
      ["Observation",row.observation],["Value",observed+" "+row.unit],
      ["Source",connectedLink(row.source+" ↗",row.link)],["Method",row.method],
      ...(row.release ? [["Table release",row.release],["Next scheduled issue",row.next]] :
        [["Checked",checked?checked.toISOString().slice(0,19).replace("T"," ")+" UTC":"Unknown"],
         ["Refresh",!checked?"Invalid receipt":Date.now()-checked.getTime()>36*3600000?
            "Overdue · dated observation":"Snapshot, subject to revision"]]),
      ["Date basis","Macro uses separately dated public observations outside the SEC report cutoff."],
      ["Historical use","Publication time and revision history are not established by this snapshot."],
      ["Use rights","Check the cited source before redistribution."],
    ];
    for (const [name,value] of fields) {
      const detail=tn("dd");
      detail.append(value);
      values.append(tn("dt",name),detail);
    }
    proof.append(values);
  }
  function replace() {
    const prior=select.value;
    select.replaceChildren();
    for (const row of publicSeriesEvidence) {
      const option=tn("option",row.title);
      option.value=row.id;
      select.append(option);
    }
    box.hidden=!publicSeriesEvidence.length;
    if (publicSeriesEvidence.length)
      select.value=publicSeriesEvidence.some(row=>row.id===prior)?prior:publicSeriesEvidence[0].id;
    show();
  }
  select.onchange=show;
  box.ontoggle=show;
  document.addEventListener("yelsky-series-evidence",replace);
  replace();
}

// Only these packaged releases populate their panels without opening a feed.
function releasePanels() {
  return [["bank-credit-history","FDIC credit"],["bank-stress-history","Fed stress tests"],
    ["bea-payments","BEA payments"]];
}
function releaseLayout(value) {
  const valid=id=>releasePanels().some(([key])=>key===id);
  if(!value || !valid(value.first) || !valid(value.second) || value.first===value.second) return null;
  const split=Number.isInteger(value.split) && value.split>=35 && value.split<=65?value.split:50;
  return {first:value.first,second:value.second,split};
}
function releaseColumns(split,width) {
  // Keep both content boxes usable when the inspector is beside the desk.
  const pair=Number.isInteger(split) && split>=35 && split<=65 && Number.isFinite(width) &&
    (width-6)*Math.min(split,100-split)/100>=400;
  return pair?"minmax(0,"+split+"fr) minmax(0,"+(100-split)+"fr)":"minmax(0,1fr)";
}
function mountReleaseLayout(macro,commit) {
  const options=releasePanels().filter(([id])=>$(id)?.parentElement===macro);
  if(options.length<2) return null;
  const tools=tn("div",undefined,"monitor-controls"), group=tn("div"), info=tn("output");
  tools.id="release-layout";group.id="release-pair";
  tools.style.gridColumn=group.style.gridColumn="1 / -1";
  tools.style.minWidth=group.style.minWidth="0";
  tools.style.flexWrap="wrap";group.style.gap="6px";group.style.alignItems="start";
  function picker(label,index) {
    const select=tn("select");
    for(const [id,title] of options) select.add(new Option(title,id));
    select.selectedIndex=index;
    select.setAttribute("aria-label",label);
    return select;
  }
  const left=picker("First release panel",0),right=picker("Second release panel",1);
  const size=tn("input");
  Object.assign(size,{type:"range",min:"35",max:"65",step:"1",value:"50"});
  size.setAttribute("aria-label","First panel width");
  size.style.width="7rem";size.style.accentColor="var(--accent)";
  const saved=[];
  let active=null;
  function resize(){
    if(!active) return;
    const columns=releaseColumns(active.split,group.clientWidth);
    group.style.gridTemplateColumns=columns;
    size.setAttribute("aria-valuetext",active.split+" percent");
    const message=columns==="minmax(0,1fr)"?"Stacked · split at wider widths":
      active.split+"% / "+(100-active.split)+"%";
    if(info.textContent!==message) info.textContent=message;
  }
  function restore() {
    for(const old of saved) {
      old.marker.replaceWith(old.panel);
      old.panel.style.gridColumn=old.column;
      old.panel.style.minWidth=old.minimum;
      old.panel.style.overflowX=old.overflow;
      old.panel.open=old.open;
    }
    saved.length=0;
    group.remove();
  }
  function draw(value,enabled=true) {
    tools.hidden=!enabled;
    const next=enabled?releaseLayout(value):null;
    if(next && ![next.first,next.second].every(id=>options.some(([key])=>id===key))) return draw(null);
    const moved=next?.first!==active?.first || next?.second!==active?.second;
    if(moved) restore();
    const changed=moved || next?.split!==active?.split;
    active=next;
    size.hidden=swap.hidden=reset.hidden=!next;
    if(!next) {
      size.value="50";info.textContent="";
      if(moved) {left.selectedIndex=0;right.selectedIndex=1;}
      return;
    }
    if(moved) {
      group.style.display="grid";
      tools.after(group);
      for(const id of [next.first,next.second]) {
        const panel=$(id),marker=document.createComment(id);
        saved.push({panel,marker,column:panel.style.gridColumn,minimum:panel.style.minWidth,
          overflow:panel.style.overflowX,open:panel.open});
        panel.before(marker);
        group.append(panel);
        panel.style.gridColumn="auto";panel.style.minWidth="0";panel.style.overflowX="auto";
        panel.open=true;
      }
    }
    if(changed) {left.value=next.first;right.value=next.second;size.value=String(next.split);}
    resize();
  }
  const swap=tb("Swap",()=>commit({first:active.second,second:active.first,split:100-active.split}));
  const reset=tb("Restore panels",()=>{commit(null);left.focus();});
  const apply=tb("Compare releases",()=>{
    const next=releaseLayout({first:left.value,second:right.value,split:Number(size.value)});
    if(!next) {info.textContent="Choose two different panels.";right.focus();return;}
    commit(next);
  });
  size.oninput=()=>{if(active) commit({...active,split:Number(size.value)});};
  tools.append(left,right,apply,swap,size,reset,info);
  macro.prepend(tools);
  if(typeof ResizeObserver!=="undefined") new ResizeObserver(resize).observe(group);
  else window.addEventListener("resize",resize);
  return draw;
}

function inspectorDock(saved) {
  const edge = ["left", "right", "above", "below"].includes(saved?.edge) ? saved.edge : "right";
  const size = Number.isInteger(saved?.size) && saved.size >= 20 && saved.size <= 42 ? saved.size : 25;
  return {edge, size};
}

function windowLinkName(snapshot, group) {
  if (!snapshot.sec_issuers || !/^[a-f0-9]{64}$/.test(snapshot.snapshot_id) ||
      !/^\d{4}-\d\d-\d\d$/.test(snapshot.as_of) || !["A", "B"].includes(group)) return null;
  return ["yelsky.issuer.v1", snapshot.snapshot_id, snapshot.as_of, group].join(".");
}

function mountInspectorDock(commit) {
  const host = $("shell-layout"), panel = $("shell-inspector");
  const desktop = matchMedia("screen and (min-width: 1100px)");
  const controls = tn("div"), edge = tn("select"), size = tn("input"), value = tn("output");
  edge.id = "shell-dock";
  size.id = "shell-size";
  for (const side of ["Right", "Left", "Above", "Below"])
    edge.add(new Option(side, side.toLowerCase()));
  Object.assign(size, {type:"range", min:"20", max:"42", step:"1"});
  edge.setAttribute("aria-label", "Inspector position");
  size.setAttribute("aria-label", "Inspector size");
  size.style.minWidth = "4rem";
  size.style.width = "6rem";
  size.style.accentColor = "var(--accent)";
  controls.style.display = "flex";
  controls.style.flexWrap = "wrap";
  controls.style.alignItems = "center";
  controls.style.gap = ".35rem";
  controls.append(edge, size, value, tb("Reset", () => commit(inspectorDock())));
  $("shell-inspector-title").after(controls);
  const workspaces = host.querySelectorAll(":scope > .workspace-view");
  function draw(dock) {
    const active = desktop.matches && host.classList.contains("with-inspector");
    const side = dock.edge, vertical = side === "above" || side === "below";
    const extent = "max(17rem," + dock.size + "%)";
    controls.style.display = desktop.matches ? "flex" : "none";
    edge.value = side;
    size.value = String(dock.size);
    const label = dock.size + (vertical ? "% viewport height" : "% workspace width (bounded)");
    size.setAttribute("aria-valuetext", label);
    value.textContent = dock.size + "%";
    value.title = label;
    host.style.gridTemplateColumns = !active ? "" : vertical ? "minmax(0,1fr)" :
      side === "left" ? extent + " minmax(0,1fr)" : "minmax(0,1fr) " + extent;
    panel.style.gridColumn = active && side !== "right" ? "1" : "";
    panel.style.gridRow = active && side === "below" ? "2" : "";
    panel.style.position = active && vertical ? "static" : "";
    panel.style.maxHeight = active && vertical ? dock.size + "dvh" : "";
    for (const section of workspaces) {
      section.style.gridColumn = active && side === "left" ? "2" : "";
      section.style.gridRow = active && side === "above" ? "2" : "";
    }
  }
  const settings = () => inspectorDock({edge:edge.value, size:Number(size.value)});
  edge.onchange = () => commit(settings());
  size.oninput = () => draw(settings());
  size.onchange = () => commit(settings());
  desktop.addEventListener("change", () => draw(settings()));
  return draw;
}

// Send only an exact published security key. Receiving windows keep their own
// routes, panels, inputs and source rules. No channel survives a page exit.
function mountWindowLink(snapshot, selection, receive) {
  const mode = tn("select"), label = tn("label", "Windows "), hint = tn("span");
  mode.id = "shell-window-link";
  mode.setAttribute("aria-label", "Issuer link across windows");
  mode.autocomplete = "off";
  mode.add(new Option("Off", ""));
  for (const group of ["A","B"]) {
    mode.add(new Option("Send "+group, "send"+group));
    mode.add(new Option("Follow "+group, "follow"+group));
  }
  hint.id = "shell-window-status";
  hint.setAttribute("role","status");
  label.append(mode);
  $("shell-inspect").after(label);
  const tools = tn("p"), open = tn("a", "Open another workspace");
  open.href = location.pathname + "#terminal";
  open.target = "_blank";
  open.rel = "noopener noreferrer";
  tools.append(open, " · Select Send in one window and Follow in the other. Links share only the issuer in this browser and report. ", hint);
  $("shell-navigation").append(tools);
  let channel, sent;
  function stop() {
    channel?.close();
    channel = null;
    sent = undefined;
    mode.value = "";
    hint.textContent = "";
  }
  function send(force = false) {
    if (!channel || !mode.value.startsWith("send")) return;
    const key = selection();
    if (force || key !== sent) {
      channel.postMessage({issuer:key});
      sent = key;
    }
  }
  mode.onchange = () => {
    const choice = mode.value;
    stop();
    if (!choice) return;
    const name = windowLinkName(snapshot, choice.slice(-1));
    try {
      if (!name) throw Error();
      const link = new BroadcastChannel(name);
      channel = link;
      mode.value = choice;
      const sending = choice.startsWith("send");
      hint.textContent = sending ? "Sending issuer changes." : "Waiting for sender.";
      link.onmessage = event => {
        if (link !== channel) return;
        if (sending) {
          if (event.data === "request") send(true);
          return;
        }
        const key = event.data?.issuer;
        if ((key === null || typeof key === "string") && receive(key))
          hint.textContent = key === null ? "Selection cleared." : "Issuer received.";
      };
      if (sending) send();
      else link.postMessage("request");
    } catch {
      stop();
      $("shell-status").textContent = "Window links unavailable in this browser or report.";
    }
  };
  window.addEventListener("pagehide", stop);
  return {stop, send};
}
