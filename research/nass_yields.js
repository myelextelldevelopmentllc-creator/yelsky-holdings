// YEL-INTEL-035. Public historical releases, independent of private research files.
function nassCornHistory(archive, state, cutoff, asOf) {
  const {day,check,latest}=aggregateTools;
  check(day(cutoff) && day(asOf) && cutoff<=asOf, "Choose a date through "+asOf+".");
  check(archive.states.includes(state),"Choose a listed state.");
  const editions=archive.releases.filter(e=>e.known<=cutoff);
  if (!editions.length) return null;
  const rows=[];
  for (const e of editions) {
    e.values.forEach((column,i)=>{
      check(column.length===archive.states.length,"Incomplete corn table.");
      column.forEach((value,j)=>rows.push({
        area:archive.states[j],category:"Corn for grain",period:e.first+i,
        yield:value,known:e.known,source:e.url,
        harvestedArea:e.harvested[i][j],production:e.production[i][j]
      }));
    });
  }
  const series=latest(rows,cutoff,r=>[r.area,r.period]);
  const history=series.filter(r=>r.area===state).sort((a,b)=>a.period-b.period);
  const first=new Map();
  for (const row of rows) if (row.area===state && !first.has(row.period)) first.set(row.period,row);
  const packet={definition:"USDA NASS corn for grain · bu/harvested acre",adjustment:"Annual",rows};
  // Keep each pair in its original edition. Both scale factors are 1,000.
  const production=releaseAnalysis({...packet,analysis:"Crops",
    definition:"USDA NASS corn for grain · 1,000 bushels and 1,000 acres",
    rows:rows.filter(r=>r.area===state).map(r=>({...r,period:String(r.period)}))
  },cutoff).rows.map(line=>({
    season:line[2],bushelsK:line[3],acresK:line[4],yield:line[5],growth:line[6],
    known:line[7],source:line[8],areaSource:line[8].replace(/#page=(\d+)$/,(_,p)=>"#page="+(Number(p)-1))
  }));
  const targetYears=[2023,2024,2025];
  const summary=releaseAnalysis({...packet,analysis:"Yield seasons",targetYears},cutoff).rows;
  const regional=history.map(r=>{
    const original=first.get(r.period);
    const change=original.known!==r.known && original.yield!=null && r.yield!=null ?
      r.yield-original.yield : null;
    // This view is retrospective. Show a baseline only alongside a released observation.
    const result=r.yield==null || !targetYears.includes(r.period) ? null :
      releaseAnalysis({...packet,analysis:"Yield validation",targetYear:r.period},cutoff)
        .rows.find(line=>line[0]===state);
    return {season:r.period,observed:r.yield,known:r.known,source:r.source,
      change,median:result?.[3]??null,low:result?.[4]??null,
      high:result?.[5]??null,error:result?.[7]??null};
  });
  return {editions,regional,production,summary:summary.filter(line=>line[3]>0)};
}

function mountNassCorn() {
  const target=$("release-analysis");
  if (!target || !report.nass_corn?.releases.length) return;
  const panel=tn("details",undefined,"health-section");
  panel.id="nass-corn";
  panel.style.gridColumn="1 / -1";
  panel.style.minWidth="0";
  const controls=tn("div",undefined,"monitor-controls"), state=tn("select"), cutoff=tn("input");
  const status=tn("p","","val-note"), output=tn("div");
  status.setAttribute("role","status");
  for (const name of report.nass_corn.states) state.add(new Option(name,name));
  state.value="Iowa";
  const mode=tn("select");
  mode.add(new Option("Yield and errors","yield"));
  mode.add(new Option("Harvest and production","production"));
  cutoff.type="date";
  cutoff.value=cutoff.max=report.as_of;
  for (const [name,input] of [["State",state],["Measure",mode],["Known through",cutoff]]) {
    input.setAttribute("aria-label",name);
    const label=tn("label",name+" ");
    label.append(input);
    controls.append(label);
  }
  panel.append(tn("summary","USDA NASS · Corn for grain history"),controls,status,output);
  target.before(panel);
  const num=v=>v==null?"—":v.toLocaleString("en-US",{maximumFractionDigits:3});
  const signed=v=>v>0?"+"+num(v):num(v);
  function receipt(url,day) {
    const a=tn("a",day+" ↗");
    a.href=url;
    a.target="_blank";
    a.rel="noopener noreferrer";
    a.title="USDA NASS Crop Production annual summary · "+day;
    return a;
  }
  function render() {
    output.replaceChildren();
    try {
      const view=nassCornHistory(report.nass_corn,state.value,cutoff.value,report.as_of);
      if (!view) {
        status.textContent="No USDA editions in this archive through "+cutoff.value+".";
        return;
      }
      const {editions,regional,production,summary}=view;
      const count=regional.filter(r=>r.observed!=null).length;
      const units=mode.value==="production"?"1,000 acres · 1,000 bushels":"bushels per harvested acre";
      status.textContent=state.value+" · "+count+" reported seasons · "+units+
        " · historical archive through "+editions.at(-1).known+" · USDA NASS";
      if (mode.value==="production") {
        output.append(terminalTable(
          ["Season","Harvest (1,000 acres)","Output (1,000 bu)","Yield (bu/ac)","Output YoY %","Area source","Output source"],
          production.map(r=>[r.season,num(r.acresK),num(r.bushelsK),num(r.yield),signed(r.growth),
            receipt(r.areaSource,r.known),receipt(r.source,r.known)])),
          tn("p","Harvested for grain only. Yearly change uses the prior season as known at the selected date. "+
            "A dash means no reported value or no comparison.","val-note"));
        return;
      }
      output.append(terminalTable(
        ["Season","Observed","Revision","Peer median","P10","P90","Error","USDA edition"],
        regional.map(r=>[String(r.season),num(r.observed),signed(r.change),num(r.median),
          num(r.low),num(r.high),signed(r.error),receipt(r.source,r.known)])),
        tn("p","Revision compares the latest value to the first edition here for each season. "+
          "Error is the peer median minus the observation. A dash indicates missing data or no comparison.","val-note"));
      if (summary.length) {
        output.append(tn("h3","All states · Historical holdout errors"),
          terminalTable(["Season","Training through","Matched states","MAE","RMSE","Mean error","In P10–P90"],
            summary.map(r=>[r[0],r[1],num(r[3]),num(r[4]),num(r[5]),signed(r[6]),r[7]])),
          tn("p","The baseline pools up to five prior seasons available before each target year, "+
            "excluding the evaluated state. P10–P90 describes the training sample. "+
            "Only seasons with reported outcomes are scored. These are historical comparisons.","val-note"));
      }
      const refs=tn("p","USDA NASS · Crop Production annual summaries ","val-note");
      for (const e of editions) refs.append(" ",receipt(e.url,e.known));
      output.append(refs);
    } catch (e) { status.textContent=e.message; }
  }
  cutoff.oninput=state.onchange=mode.onchange=render;
  panel.ontoggle=()=>{if (panel.open) render();};
}
if (typeof document!=="undefined" && typeof report!=="undefined") queueMicrotask(mountNassCorn);
