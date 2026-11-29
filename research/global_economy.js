/* Private, in-memory annual WDI comparison. No network or persistent storage. */
// The report builder inlines this module into a shared non-strict script.
// A bare block can leak function declarations (Annex B) into the dashboard scope.
;(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const indicators = {
    "NY.GDP.MKTP.CD": ["Nominal GDP", "current US$"],
    "NY.GDP.MKTP.KD.ZG": ["Real GDP growth", "% annual"],
    "NY.GDP.PCAP.CD": ["Nominal GDP per capita", "current US$ per person"],
    "FP.CPI.TOTL.ZG": ["Consumer price inflation", "% annual"],
    "SL.UEM.TOTL.ZS": ["Unemployment (modeled ILO estimate)", "% of labor force"],
    "SP.POP.TOTL": ["Population", "persons"],
    "NE.TRD.GNFS.ZS": ["Trade in goods and services", "% of GDP"],
    "BN.CAB.XOKA.GD.ZS": ["Current account balance", "% of GDP"]
  };
  // ISO 3166-1 alpha-3 country/territory codes and World Bank's XKX.
  // Exclude World Bank regional/income aggregates; no sovereignty inference.
  const economies = new Set(("AFG ALA ALB DZA ASM AND AGO AIA ATA ATG ARG ARM ABW AUS AUT AZE BHS BHR BGD BRB BLR BEL BLZ BEN BMU BTN BOL BES BIH BWA BVT BRA IOT BRN BGR BFA BDI CPV KHM CMR CAN CYM CAF TCD CHL CHN CXR CCK COL COM COG COD COK CRI CIV HRV CUB CUW CYP CZE DNK DJI DMA DOM ECU EGY SLV GNQ ERI EST SWZ ETH FLK FRO FJI FIN FRA GUF PYF ATF GAB GMB GEO DEU GHA GIB GRC GRL GRD GLP GUM GTM GGY GIN GNB GUY HTI HMD VAT HND HKG HUN ISL IND IDN IRN IRQ IRL IMN ISR ITA JAM JPN JEY JOR KAZ KEN KIR PRK KOR KWT KGZ LAO LVA LBN LSO LBR LBY LIE LTU LUX MAC MDG MWI MYS MDV MLI MLT MHL MTQ MRT MUS MYT MEX FSM MDA MCO MNG MNE MSR MAR MOZ MMR NAM NRU NPL NLD NCL NZL NIC NER NGA NIU NFK MKD MNP NOR OMN PAK PLW PSE PAN PNG PRY PER PHL PCN POL PRT PRI QAT REU ROU RUS RWA BLM SHN KNA LCA MAF SPM VCT WSM SMR STP SAU SEN SRB SYC SLE SGP SXM SVK SVN SLB SOM ZAF SGS SSD ESP LKA SDN SUR SJM SWE CHE SYR TWN TJK TZA THA TLS TGO TKL TON TTO TUN TUR TKM TCA TUV UGA UKR ARE GBR USA UMI URY UZB VUT VEN VNM VGB VIR WLF ESH YEM ZMB ZWE XKX").split(" "));
  const maxFiles = 40, maxBytes = 2_000_000, maxRows = 100_000;
  let records = [], revision = 0, loading = false;
  const indicator = byId("economy-indicator"), year = byId("economy-year");
  const search = byId("economy-search"), sort = byId("economy-sort");
  const input = byId("economy-import"), rights = byId("economy-rights");
  const status = byId("economy-status"), results = byId("economy-results");
  const coverage = byId("economy-coverage");
  const node = (tag, text) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    return el;
  };
  function validDate(value) {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  }
  function parseFiles(payloads) {
    const byKey = new Map(), vintages = new Map();
    let skipped = 0, read = 0;
    for (const payload of payloads) {
      if (!Array.isArray(payload) || payload.length !== 2 ||
          !payload[0] || !Array.isArray(payload[1])) throw Error("Invalid WDI response format");
      const [meta, rows] = payload;
      if (String(meta.sourceid) !== "2" || !validDate(meta.lastupdated))
        throw Error("WDI source ID 2 and a valid source update date are required");
      const page = Number(meta.page), pages = Number(meta.pages), total = Number(meta.total);
      if (!Number.isSafeInteger(page) || !Number.isSafeInteger(pages) || page < 1 ||
          page > pages || !Number.isSafeInteger(total) || total < rows.length)
        throw Error("Invalid WDI pagination metadata");
      read += rows.length;
      if (read > maxRows) throw Error("Observation limit exceeded");
      for (const raw of rows) {
        const code = raw?.countryiso3code, id = raw?.indicator?.id;
        if (!Object.prototype.hasOwnProperty.call(indicators, id))
          throw Error("Unsupported indicator: use one of the eight documented series");
        if (!economies.has(code)) { skipped++; continue; }
        const name = raw.country?.value, period = raw.date, value = raw.value;
        if (typeof name !== "string" || !name.trim() || name.length > 200 ||
            typeof period !== "string" || !/^\d{4}$/.test(period) ||
            Number(period) < 1900 || Number(period) > 2100 ||
            !Object.prototype.hasOwnProperty.call(raw, "value") ||
            (value !== null && (typeof value !== "number" || !Number.isFinite(value))) ||
            (value !== null && ["NY.GDP.MKTP.CD","NY.GDP.PCAP.CD","SP.POP.TOTL","SL.UEM.TOTL.ZS"].includes(id) && value < 0) ||
            (value !== null && id === "SL.UEM.TOTL.ZS" && value > 100))
          throw Error("Invalid annual observation");
        if (vintages.has(id) && vintages.get(id) !== meta.lastupdated)
          throw Error("Mixed source update dates for one indicator; import a consistent batch");
        vintages.set(id, meta.lastupdated);
        const key = JSON.stringify([code,id,period]);
        const row = {code, name:name.trim(), id, period, value, updated:meta.lastupdated};
        const previous = byKey.get(key);
        if (previous && JSON.stringify(previous) !== JSON.stringify(row))
          throw Error("Conflicting duplicate observation");
        byKey.set(key, row);
      }
    }
    if (!byKey.size) throw Error("No supported economy observations found");
    return {rows:[...byKey.values()], skipped};
  }
  function setOptions(select, options, preferred) {
    select.replaceChildren(...options.map(([v,l]) => new Option(l,v)));
    if (options.some(([v]) => v === preferred)) select.value = preferred;
  }
  function updateYears() {
    const periods = [...new Set(records.filter(r => r.id === indicator.value).map(r => r.period))].sort().reverse();
    setOptions(year, periods.map(p => [p,p]), year.value);
  }
  function renderEconomyComparison() {
    const selected = records.filter(r => r.id === indicator.value && r.period === year.value);
    const query = search.value.trim().toLowerCase();
    const visible = selected.filter(r => (r.code + " " + r.name).toLowerCase().includes(query));
    visible.sort((a,b) => {
      if (sort.value === "name") return a.name.localeCompare(b.name) || a.code.localeCompare(b.code);
      if (a.value === null || b.value === null)
        return a.value === b.value ? a.code.localeCompare(b.code) : a.value === null ? 1 : -1;
      return (sort.value === "asc" ? a.value-b.value : b.value-a.value) || a.code.localeCompare(b.code);
    });
    results.replaceChildren();
    if (!selected.length) { coverage.textContent = ""; return; }
    const unit = indicators[indicator.value][1];
    const available = selected.filter(r => r.value !== null).length;
    coverage.textContent = available + " reported values / " + selected.length +
      " imported economies for " + year.value + " · " + visible.length +
      " shown · WDI source update " + selected[0].updated + " · " + unit +
      ". Coverage is limited to the selected files.";
    const table = node("table"), head = node("thead"), hr = node("tr"), body = node("tbody");
    table.setAttribute("aria-label", "Annual economy comparison");
    for (const label of ["Economy","ISO code","Reported value (" + unit + ")","Year"]) {
      const th = node("th",label); th.scope = "col"; hr.append(th);
    }
    head.append(hr); table.append(head, body);
    const formatter = new Intl.NumberFormat("en-US",{maximumFractionDigits:2});
    for (const row of visible) {
      const tr = node("tr");
      for (const value of [row.name,row.code,row.value === null ? "Not reported" : formatter.format(row.value),row.period])
        tr.append(node("td",value));
      body.append(tr);
    }
    results.append(table);
    if (!visible.length) results.append(node("p","No imported economies match this search."));
  }
  function clear() {
    revision++; records = []; loading = false;
    input.value = ""; rights.checked = false; input.disabled = true;
    for (const control of [indicator,year,search,sort]) control.disabled = true;
    indicator.replaceChildren(); year.replaceChildren(); search.value = ""; sort.value = "desc";
    status.textContent = "No data imported. The existing US macro dashboard is unchanged.";
    renderEconomyComparison();
  }
  rights.addEventListener("change",() => { if (!rights.checked) clear(); else input.disabled = loading; });
  byId("economy-clear").addEventListener("click",clear);
  indicator.addEventListener("change",() => { updateYears(); renderEconomyComparison(); });
  year.addEventListener("change",renderEconomyComparison);
  search.addEventListener("input",renderEconomyComparison);
  sort.addEventListener("change",renderEconomyComparison);
  input.addEventListener("change",async () => {
    const files = [...input.files], token = ++revision;
    if (!files.length || !rights.checked) return;
    loading = true; input.disabled = true;
    try {
      if (files.length > maxFiles || files.some(f => f.size > maxBytes))
        throw Error("Choose at most 40 JSON files, each up to 2 MB");
      const parsed = parseFiles(await Promise.all(files.map(async f => JSON.parse(await f.text()))));
      if (token !== revision || !rights.checked) return;
      records = parsed.rows;
      const ids = [...new Set(records.map(r => r.id))];
      setOptions(indicator, ids.sort().map(id => [id,indicators[id][0]]), indicator.value);
      updateYears();
      for (const control of [indicator,year,search,sort]) control.disabled = false;
      status.textContent = "Imported " + records.length + " unique annual observations across " +
        new Set(records.map(r => r.code)).size + " economies and " + ids.length +
        " indicators. Excluded " + parsed.skipped + " aggregate or non-country rows. Local only.";
      renderEconomyComparison();
    } catch (error) {
      if (token === revision) status.textContent = "Import rejected: " + error.message +
        (records.length ? ". Previous valid batch retained." : ".");
    } finally {
      if (token === revision) { loading = false; input.disabled = !rights.checked; input.value = ""; }
    }
  });
})();
