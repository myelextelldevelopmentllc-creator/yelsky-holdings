// All geographic calculations and paper scenarios stay in the current browser.
const atlasData = /*ATLAS_DATA*/null;
function renderAtlas() {
  const selection = $("atlas-place"), map = $("atlas-map");
  const {code, year, label, rows} = graphiteGeography.current();
  const observed = new Map(rows.map(r => [r.code, r]));
  const areas = new Map(atlasData.areas.filter(a => a[0]).map(([id, name]) => [id, name]));
  const names = new Map(areas);
  for (const row of rows) names.set(row.code, row.name);
  const old = selection.value;
  selection.replaceChildren(new Option("World", ""));
  for (const [id, name] of [...names].sort((a,b) => a[1].localeCompare(b[1])))
    selection.append(new Option(name + " · " + id, id));
  selection.value = names.has(code) ? code : names.has(old) ? old : "";
  const mapped = rows.filter(r => Number.isFinite(r.value) && areas.has(r.code)).length;
  $("atlas-legend").textContent = rows.length ?
    label + " · " + year + " · " + mapped + " regions with reported values · " +
    rows.length + " imported economies. Blue = reported, graphite = missing, violet outline = selection." :
    "No economic observations loaded. Import a World Bank WDI file in Macro to view coverage.";
  function paint() {
    const selected = selection.value;
    const row = observed.get(selected);
    $("atlas-detail").textContent = selected ? [
      names.get(selected), selected, areas.has(selected) ? "" : "No map geometry",
      row ? year + " · " + label + " · " + (row.value === null ? "Missing" : row.value.toLocaleString("en-US", {maximumFractionDigits:6})) + " · source updated " + row.updated :
        "No imported observation for this selection"
    ].filter(Boolean).join(" · ") : "Select a region from the map or the geography list.";
    map.replaceChildren();
    for (const [id, name, d] of atlasData.areas) {
      const path = document.createElementNS(map.namespaceURI, "path");
      path.setAttribute("d", d);
      path.setAttribute("fill-rule","evenodd");
      if (Number.isFinite(observed.get(id)?.value)) path.classList.add("reported");
      if (selected && id === selected) path.classList.add("selected");
      const title = document.createElementNS(map.namespaceURI, "title");
      title.textContent = name;
      path.append(title);
      if (id) path.onclick = () => { selection.value = id; paint(); };
      map.append(path);
    }
  }
  selection.onchange = paint;
  $("atlas-macro").onclick = () => {
    const linked = selection.value && graphiteGeography.focus(selection.value);
    navigateWorkspace("desk");
    (linked ? $("economy-profile") : $("global-economy")).scrollIntoView();
    if (!linked && selection.value) $("economy-status").textContent =
      "No imported economy profile for " + selection.value + ". The current profile is unchanged.";
  };
  paint();
}

let frozenRiskBook;
function renderRisk(rebuild = false) {
  const host = $("risk-table"), output = $("risk-output"), shock = $("risk-shock");
  $("risk-rebuild").onclick = () => renderRisk(true);
  $("risk-ledger").onclick = event => {
    event.preventDefault();
    navigateWorkspace("terminal");
    terminalTab("portfolio");
  };
  shock.oninput = () => renderRisk();
  output.disabled = true;
  host.replaceChildren();
  try {
    if (rebuild || !frozenRiskBook) {
      frozenRiskBook = null;
      const book = TerminalMath.ledger(terminalStore("ledger", []),
        new Map(report.rows.map(r => [securityKey(r), r.market_price])));
      frozenRiskBook = {...book, created: new Date().toISOString()};
    }
    const {created, cash, positions, equity} = frozenRiskBook;
    const move = shock.valueAsNumber / 100;
    if (!shock.validity.valid || !Number.isFinite(move)) throw Error("Use a change from −100 to +100 percent.");
    const invested = positions.filter(p => p.quantity > 0);
    const marked = Number.isFinite(equity);
    const basis = marked ? "published marks" : "paper cost";
    const amount = p => marked ? p.value : p.cost;
    const total = invested.reduce((n,p) => n + amount(p), cash);
    if (!Number.isFinite(total) || !Number.isFinite(total * (1 + move))) throw Error("Scenario exceeds numeric limits.");
    host.append(tn("p", "Frozen " + created + " · " + basis + " in USD · Cash remains unchanged. Rebuild to include new trades."),
      tn("p", marked ? "Uses available closing marks. Observation dates can differ." :
        "Price coverage is incomplete. All holdings use purchase cost including fees. This measures hypothetical cost exposure, not current portfolio returns.", "val-note"));
    if (!invested.length) host.append(tn("p","No open positions. Add a deposit and a simulated trade in the paper ledger."));
    const result = tn("h2", money(total) + " → " + money(total + (total - cash) * move));
    host.append(result);
    const entries = invested.map(p => [p.key, amount(p), marked ? p.priceDate : null]);
    entries.push(["Cash", cash, null]);
    const csv = [["frozen_utc","cutoff","basis","security","mark_date","base_usd","weight","shock","scenario_usd"]];
    const issuers = new Map(report.rows.map(r => [securityKey(r), r]));
    const cells = entries.map(([key, value, date]) => {
      const weight = total > 0 ? value / total : null, applied = key === "Cash" ? 0 : move;
      const after = value * (1 + applied);
      csv.push([created,report.as_of,basis,key,date,value,weight,applied,after]);
      const row = issuers.get(key);
      const label = row ? tb(key, () => { navigateWorkspace("terminal"); terminalSelect(row); }) : key;
      return [label,date,money(value),percent(weight),percent(applied),money(after)];
    });
    host.append(terminalTable(["Holding","Mark date","Basis","Weight","Shock","Scenario"], cells));
    output.disabled = false;
    output.onclick = () => terminalCSV(csv, "graphite-risk-" + report.as_of + ".csv");
  } catch (error) { host.append(tn("p",error.message)); }
}
