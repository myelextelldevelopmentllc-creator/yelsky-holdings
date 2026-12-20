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

// One row per USDA table and state. All four columns belong to the
// publication, including the historical comparison and five-year average.
function nassCornStages(archive,state,cutoff,asOf) {
  const {day,check}=aggregateTools;
  check(day(cutoff) && day(asOf) && cutoff<=asOf,"Choose a date through "+asOf+".");
  const states=archive.progressStates;
  check(Array.isArray(states) && states.length===18 && new Set(states).size===18 &&
    states.every(name=>archive.states.includes(name)) && Array.isArray(archive.progress),
    "Check USDA stage coverage.");
  check(archive.states.includes(state),"Choose a listed state.");
  const index=states.indexOf(state);
  if(index<0) return null;
  const rows=[],seen=new Set();
  for(const e of archive.progress) {
    check(day(e?.known),"Check USDA publication date.");
    if(e.known>cutoff) continue;
    check(day(e.week) && e.week<e.known && Array.isArray(e.stages) && e.stages.length &&
      typeof e.url==="string" &&
      /^https:\/\/esmis\.nal\.usda\.gov\/sites\/default\/release-files\/[a-z0-9]+\/[a-z0-9]+\/[a-z0-9]+\/prog\d{4}\.pdf$/.test(e.url),
      "Check USDA dates or source.");
    for(const s of e.stages) {
      const key=e.week+"/"+s?.stage;
      check(["Planted","Emerged","Silking","Dough","Dented","Mature","Harvested"].includes(s?.stage) &&
        [1,2].includes(s.page) && !seen.has(key),"Check USDA stage or duplicate.");
      seen.add(key);
      for(const name of ["reported","previous","average","priorYear"]) {
        const column=s[name];
        check(Array.isArray(column) && column.length===states.length &&
          column.every(n=>Number.isInteger(n) && n>=0 && n<=100),"Check USDA stage percentages.");
      }
      const observed=s.reported[index];
      const year=Number(e.week.slice(0,4));
      rows.push({stage:s.stage,week:e.week,known:e.known,observed,
        previous:s.previous[index],priorYear:s.priorYear[index],average:s.average[index],
        base:(year-5)+"–"+(year-1),weekly:observed-s.previous[index],
        gap:observed-s.average[index],source:e.url+"#page="+s.page});
    }
  }
  return rows.sort((a,b)=>b.week.localeCompare(a.week));
}

// Fixed historical experiment. Training and scoring read different annual
// editions. Never let the outcome release revise the training column.
function nassStageHoldout(archive,state,cutoff,asOf) {
  const {check,day}=aggregateTools;
  const observations=nassCornStages(archive,state,cutoff,asOf);
  if(!observations) return null;
  check(Array.isArray(archive.releases) && new Set(archive.states).size===archive.states.length,
    "Check USDA yield editions and states.");
  const states=archive.progressStates;
  function edition(date,year,document) {
    if(date>cutoff) return null;
    const releases=archive.releases.filter(e=>e?.known===date);
    if(!releases.length) return null;
    const e=releases[0],col=e.values?.[2];
    check(releases.length===1 && e.first===year-2 && Array.isArray(col) && col.length===archive.states.length &&
      e.url==="https://esmis.nal.usda.gov/sites/default/release-files/"+document,
      "Check USDA yield edition, season and source.");
    const values=new Map();
    for(const area of states) {
      const n=col[archive.states.indexOf(area)];
      check(n===null || Number.isFinite(n) && n>0 && n<=1000,"Check USDA yield in bushels per acre.");
      if(n!==null) values.set(area,n);
    }
    return {known:e.known,source:e.url,values};
  }
  const training=edition("2025-01-10",2024,"k3569432s/nk324887m/qn59s0097/cropan25.pdf#page=10");
  if(!training || cutoff<"2025-05-19") return [];
  const schedule=[
    ["2024-05-19","2025-05-18","Planted","Emerged"],
    ["2024-07-28","2025-07-27","Silking","Dough"],
    ["2024-09-15","2025-09-14","Dented","Mature","Harvested"]
  ];
  const stageRows=new Map(states.map(area=>[area,area===state?observations:nassCornStages(archive,area,cutoff,asOf)]));
  function point(area,week,stage) {
    const row=stageRows.get(area).find(r=>r.week===week && r.stage===stage);
    if(!row) return null;
    const issue={"05":"20","07":"30","09":"37"}[week.slice(5,7)];
    const page=stage==="Emerged" || stage==="Harvested"?2:1;
    check(day(row.known) && Date.parse(row.known)-Date.parse(week)===86400000 &&
      row.source.endsWith("/prog"+issue+week.slice(2,4)+".pdf#page="+page),
      "Check USDA bulletin publication date and page.");
    return row;
  }
  function percentile(peers,p) {
    const a=peers.map(r=>r.yield).sort((x,y)=>x-y);
    const index=(a.length-1)*p,lo=Math.floor(index);
    return a[lo]+(a[Math.ceil(index)]-a[lo])*(index-lo);
  }
  const trials=[];
  for(const [previous,week,...stages] of schedule) for(const stage of stages) {
    const fits=[];
    for(const area of states) {
      const target=point(area,week,stage);
      if(!target) continue;
      const peers=[];
      for(const peer of states) {
        if(peer===area || !training.values.has(peer)) continue;
        const prior=point(peer,previous,stage);
        if(!prior) continue;
        peers.push({state:peer,gap:prior.gap,distance:Math.abs(prior.gap-target.gap),
          yield:training.values.get(peer),known:prior.known,source:prior.source});
      }
      if(peers.length<9) continue;
      peers.sort((a,b)=>a.distance-b.distance || a.state.localeCompare(b.state));
      const sample=peers.filter(r=>r.distance<=peers[8].distance);
      fits.push({state:area,stage,target,sample,available:peers.length,training:training.source,
        trained:training.known,estimate:percentile(sample,.5),low:percentile(sample,.1),
        high:percentile(sample,.9),baseline:percentile(peers,.5)});
    }
    const focus=fits.find(r=>r.state===state);
    if(focus) trials.push({focus,fits});
  }
  // Join outcomes only after freezing each comparison. Never choose a stage
  // or neighborhood by its realized errors.
  const results=edition("2026-01-12",2025,"795725/cropan26.pdf#page=10");
  return trials.map(({focus,fits})=>{
    const scored=fits.filter(r=>results?.values.has(r.state));
    let mae=0,rmse=0,baselineMae=0,inside=0;
    for(const fit of scored) {
      const actual=results.values.get(fit.state),delta=fit.estimate-actual;
      mae+=Math.abs(delta);
      rmse+=delta*delta;
      baselineMae+=Math.abs(fit.baseline-actual);
      if(actual>=fit.low && actual<=fit.high) inside++;
    }
    const n=scored.length,actual=results?.values.get(state)??null;
    return {...focus,actual,error:actual===null?null:focus.estimate-actual,
      outcome:results?.source??null,reported:results?.known??null,
      score:n?{n,mae:mae/n,rmse:Math.sqrt(rmse/n),baselineMae:baselineMae/n,inside}:null};
  });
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
  mode.add(new Option("Crop progress by stage","stages"));
  mode.add(new Option("2025 yield validation by stage","holdout"));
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
  function receipt(url,day,title="Crop Production annual summary") {
    const a=tn("a",day+" ↗");
    a.href=url;
    a.target="_blank";
    a.rel="noopener noreferrer";
    a.title="USDA NASS "+title+" · "+day;
    return a;
  }
  function render() {
    output.replaceChildren();
    try {
      if (mode.value==="holdout") {
        const trials=nassStageHoldout(report.nass_corn,state.value,cutoff.value,report.as_of);
        if(!trials?.length) {
          status.textContent=trials?"Insufficient comparable USDA releases through "+cutoff.value+".":
            state.value+" is outside the 18 reporting states in these tables.";
          return;
        }
        const first=trials[0],scored=trials.filter(r=>r.score);
        status.textContent=state.value+" · 2025 historical validation · "+trials.length+
          " stages · bu/harvested acre · "+(first.actual===null?"No state outcome through "+cutoff.value:
          "Reported yield "+num(first.actual)+" on "+first.reported);
        const sources=tn("p","USDA NASS · 2024 training yields ","val-note");
        sources.append(receipt(first.training,first.trained));
        if(first.outcome) sources.append(" · 2025 outcomes ",receipt(first.outcome,first.reported));
        output.append(terminalTable(
          ["2025 stage","Bulletin","vs 5Y (pp)","Peers","Median","P10","P90","Baseline","Observed","Error"],
          trials.map(r=>[r.stage,receipt(r.target.source,r.target.known,"Crop Progress"),signed(r.target.gap),
            r.sample.length+" / "+r.available,num(r.estimate),num(r.low),num(r.high),num(r.baseline),num(r.actual),signed(r.error)])),
          sources,tn("p","Estimate uses the median yield of the nine closest other states in 2024, including distance ties. "+
            "Distance compares the stage’s gap to its own five-year average. Baseline uses all eligible other states. "+
            "P10–P90 describes peer yields. Error equals median minus observed yield.","val-note"));
        if(scored.length) {
          const better=scored.filter(r=>r.score.mae<r.score.baselineMae).length;
          output.append(tn("h3","State holdouts · 2025"),
            terminalTable(["Stage","States","Mean absolute error","Baseline MAE","RMSE","In P10–P90"],
              scored.map(({stage,score:q})=>[stage,q.n,num(q.mae),num(q.baselineMae),num(q.rmse),q.inside+" / "+q.n])),
            tn("p",better+" of "+scored.length+" stages had lower mean absolute error than the baseline. "+
              "One test season. Each stage uses the same state outcomes. No live forecast.","val-note"));
        }
        const choose=tn("label","Inspect 2024 peers "),stage=tn("select"),detail=tn("div");
        stage.setAttribute("aria-label","Inspect 2024 peers");
        for(const r of trials) stage.add(new Option(r.stage,r.stage));
        choose.append(stage);output.append(choose,detail);
        function peers() {
          const selected=trials.find(r=>r.stage===stage.value);
          detail.replaceChildren(terminalTable(["Other state","2024 vs 5Y (pp)","Distance (pp)","2024 yield","2024 bulletin"],
            selected.sample.map(r=>[r.state,signed(r.gap),num(r.distance),num(r.yield),receipt(r.source,r.known,"Crop Progress")])));
        }
        stage.onchange=peers;
        peers();
        return;
      }
      if (mode.value==="stages") {
        const rows=nassCornStages(report.nass_corn,state.value,cutoff.value,report.as_of);
        if (!rows?.length) {
          status.textContent=rows?"No crop progress releases through "+cutoff.value+" in this archive.":
            state.value+" is outside the 18 reporting states in these tables.";
          return;
        }
        status.textContent=state.value+" · Corn progress · "+rows.length+" stage observations · USDA NASS through "+rows[0].known;
        output.append(terminalTable(
          ["Week ending","Stage","Reported %","Prior week %","Weekly Δ (pp)","Prior year %","5Y period","5Y avg %","vs avg (pp)","Released"],
          rows.map(r=>[r.week,r.stage,num(r.observed),num(r.previous),signed(r.weekly),num(r.priorYear),
            r.base,num(r.average),signed(r.gap),receipt(r.source,r.known,"Crop Progress")])),
          tn("p","Selected weeks only. Weekly changes use the previous week printed in the same report. "+
            "The comparison year and five-year average use the USDA reference dates. "+
            "Stage shares overlap. A lead or lag in percentage points does not measure a yield change.","val-note"));
        return;
      }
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

// Historical release replay, in publication order. The predictor is for the
// selected 18 states. The response is the national annual yield estimate.
function nassPlantingHistory(archive,options) {
  const {day,check}=aggregateTools,{through,asOf,crop,stage,week}=options;
  check(day(through) && day(asOf) && through<=asOf,"Choose a date through "+asOf+".");
  check(["corn","soy"].includes(crop) && ["planted","emerged"].includes(stage) &&
    ["last","prior"].includes(week),"Choose a crop, a stage and a May week.");
  check(archive?.source==="USDA NASS" && archive.progressUnit==="% of acreage in 18 selected states" &&
    archive.yieldUnit==="bushels per acre" && archive.productionUnit==="billion bushels" &&
    Array.isArray(archive.progress) && Array.isArray(archive.releases),"Check the USDA source, coverage and units.");
  const yields=new Map(),weeks=new Map(),urls=new Set(),years=new Set();
  const pct=x=>Number.isInteger(x) && x>=0 && x<=100;
  function sunday(s) {
    const t=new Date(Date.UTC(s,4,31));
    t.setUTCDate(31-t.getUTCDay()-(week==="prior"?7:0));
    return t.toISOString().slice(0,10);
  }
  function visible(entry) {
    check(day(entry?.known),"Check the USDA publication date.");
    if(entry.known>through) return false;
    const {season,url}=entry;
    check(Number.isInteger(season) && season>=2010 && season<=Number(through.slice(0,4)) &&
      typeof url==="string" && !urls.has(url) &&
      /^https:\/\/esmis\.nal\.usda\.gov\/(?:sites\/default\/release-files|usda-esmis\/files)\/(?:[a-z0-9]+\/){1,3}[a-zA-Z0-9_-]+\.pdf$/.test(url),
      "Check the USDA edition and source URL.");
    years.add(season);
    urls.add(url);
    return true;
  }
  for(const e of archive.releases) {
    if(!visible(e)) continue;
    const {season,known,issued,url,revision}=e;
    const updates={2010:"2011-01-14",2014:"2015-02-05",2023:"2024-03-11"};
    check(day(issued),"Check the USDA issue date.");
    const file=season<2018 ? "CropProdSu-"+issued.slice(5)+"-"+(season+1)+(revision?"_revision":"") :
      "cropan"+String(season+1).slice(-2);
    const issueDay={2012:"01-11",2013:"01-10",2018:"02-08",2019:"01-10",2024:"01-10"}[season] || "01-12";
    check(issued===(season+1)+"-"+issueDay && issued<=known && known===(updates[season]||issued) &&
      (updates[season]?typeof revision==="string" && revision.trim():revision===null) &&
      !yields.has(season) && url.endsWith("/"+file+".pdf") &&
      [e.corn,e.soy].every(x=>Number.isFinite(x?.yield) && x.yield>0 && x.yield<500 &&
        Number.isFinite(x.production) && x.production>0 && x.production<100),
      "Check the USDA annual estimate, vintage and units.");
    yields.set(season,e);
  }
  for(const e of archive.progress) {
    if(!visible(e)) continue;
    const {season,url,week:ending,known}=e;
    const delta=(Date.parse(known)-Date.parse(ending))/86400000;
    const weekNo={2019:22,2020:23,2021:23,2022:23,2023:21,2024:21,2025:21,2026:22}[season];
    const file=season<2019 ? url.endsWith("/CropProg-"+known.slice(5)+"-"+season+".pdf") :
      weekNo && url.endsWith("/prog"+(weekNo-(Number(String(ending).slice(-2))<25?1:0))+String(season).slice(-2)+".pdf");
    const lag=Number(String(ending).slice(-2));
    check(day(ending) && ending.startsWith(season+"-05-") && +ending.slice(8)>=18 &&
      new Date(ending).getUTCDay()===0 && delta===(lag>=24 && lag<=30?2:1) && file && !weeks.has(ending),
      "Check the USDA survey week and release date.");
    for(const code of ["corn","soy"]) {
      const a=e[code]?.planted,b=e[code]?.emerged;
      for(const sample of [a,b]) {
        if(sample===null) continue;
        check(pct(sample?.current) && pct(sample.average) && pct(sample.coverage) && sample.coverage>0 &&
          (sample.previous===null || pct(sample.previous)) && Number.isInteger(sample.page) &&
          sample.page>0 && sample.page<=10,"Check USDA stage percentages, page and acreage coverage.");
      }
      // The May 26, 2020 bulletin lists the same 18 states but different
      // prior-year coverage in the stage headers. Keep both as published.
      check(!a || !b || (a.current>=b.current && (a.coverage===b.coverage || known==="2020-05-26")),
        "Check planted and emerged acreage on the same basis.");
    }
    weeks.set(ending,e);
  }
  if(!years.size) return [];
  const series=[];
  for(let season=Math.min(...years);season<=Math.max(...years);season++) {
    const end=sunday(season);
    if(end>through) continue;
    const report=weeks.get(end),sample=report?.[crop][stage]||null;
    const result=yields.get(season),outcome=result?.[crop].yield??null;
    const row={season,end,report,sample,delta:sample?sample.current-sample.average:null,
      movement:sample?.previous!=null?sample.current-sample.previous:null,
      result,outcome,baseline:null,model:null,train:[]};
    if(report) {
      // Use three consecutive prior annual summaries, never a later edition's
      // revised historical column, the target harvest or a future result.
      const prior=[1,2,3].map(i=>yields.get(season-i));
      if(prior.every(r=>r && r.known<report.known))
        row.baseline=prior.reduce((sum,r)=>sum+r[crop].yield,0)/prior.length;
      if(sample && row.baseline!==null) {
        const fit=series.filter(r=>r.baseline!==null && r.delta!==null && r.result && r.result.known<report.known);
        row.train=fit.map(r=>r.season);
        if(fit.length>=5) {
          // Regress historical yield minus the trailing mean on the published
          // progress gap in percentage points. Retain an intercept and the fit range.
          const mean=fn=>fit.reduce((s,r)=>s+fn(r),0)/fit.length;
          const x=mean(r=>r.delta),y=mean(r=>r.outcome-r.baseline);
          const spread=mean(r=>(r.delta-x)**2);
          if(spread>0) {
            const slope=mean(r=>(r.delta-x)*(r.outcome-r.baseline-y))/spread;
            const intercept=y-slope*x,limits=fit.map(r=>r.delta);
            const estimate=row.baseline+intercept+slope*row.delta;
            if(Number.isFinite(estimate) && estimate>0)
              row.model={estimate,slope,intercept,low:Math.min(...limits),high:Math.max(...limits)};
          }
        }
      }
    }
    series.push(row);
  }
  return series;
}

function nassPlantingErrors(rows) {
  const completed=rows.filter(r=>r.model && Number.isFinite(r.outcome));
  if(!completed.length) return null;
  function error(value) {
    const diffs=completed.map(r=>value(r)-r.outcome);
    return {mae:diffs.reduce((s,v)=>s+Math.abs(v),0)/diffs.length,
      rmse:Math.sqrt(diffs.reduce((s,v)=>s+v*v,0)/diffs.length)};
  }
  return {count:completed.length,model:error(r=>r.model.estimate),baseline:error(r=>r.baseline)};
}

function nassPlantingScenario(row,crop,stage,change) {
  const {check}=aggregateTools;
  check(row?.model && row.sample && row.report?.[crop]?.[stage]===row.sample,"Select a fitted season and stage.");
  const current=row.sample.current+change;
  const {planted,emerged}=row.report[crop];
  check(Number.isFinite(change) && current>=0 && current<=100 &&
    (row.sample.previous===null || current>=row.sample.previous) &&
    (stage==="planted" ? !emerged || current>=emerged.current : !planted || current<=planted.current),
    "Keep the assumed share between the previous week and 100%, with emergence at or below planting.");
  const {estimate,slope,low,high}=row.model,altered=estimate+change*slope;
  check(Number.isFinite(altered) && altered>0,"The assumption yields an invalid estimate.");
  const outside=x=>x<low || x>high;
  return {current,estimate,altered,change:altered-estimate,baselineOutside:outside(row.delta),
    scenarioOutside:outside(row.delta+change)};
}

function mountNassPlanting() {
  const target=$("release-analysis");
  if(!target || !report.nass_planting?.progress?.length || $("crop-replay")) return;
  const panel=tn("details",undefined,"health-section");
  panel.id="crop-replay";
  panel.style.gridColumn="1 / -1";
  panel.style.minWidth="0";
  panel.append(tn("summary","USDA · Corn and soybean yields by May progress"));
  target.before(panel);
  panel.ontoggle=()=>{
    if(!panel.open || panel.childElementCount>1) return;
    const bar=tn("div",undefined,"monitor-controls"),crop=tn("select"),stage=tn("select"),
      week=tn("select"),cutoff=tn("input"),season=tn("select"),shift=tn("input"),
      status=tn("p","","val-note"),history=tn("div"),inspect=tn("div");
    status.setAttribute("role","status");
    inspect.setAttribute("aria-live","polite");
    for(const [input,labels] of [[crop,{corn:"Corn for grain",soy:"Soybeans"}],
        [stage,{planted:"Planted",emerged:"Emerged"}],[week,{last:"Last Sunday in May",prior:"Previous Sunday"}]])
      for(const [key,label] of Object.entries(labels)) input.add(new Option(label,key));
    cutoff.type="date";
    cutoff.max=cutoff.value=report.as_of;
    shift.type="number";
    shift.step="any";
    shift.value="0";
    shift.style.width="8ch";
    for(const [name,input] of [["Crop",crop],["Stage",stage],["Week",week],["Known through",cutoff],
        ["Test season",season],["Change (pp)",shift]]) {
      const label=tn("label",name+" ");
      input.setAttribute("aria-label",name);
      label.append(input);
      bar.append(label);
    }
    bar.append(tb("Reset change",()=>{shift.value="0";scenario();}));
    const decimal=n=>Number.isFinite(n)?n.toFixed(2):"—";
    const pct=n=>Number.isFinite(n)?n+"%":"—";
    const points=n=>Number.isFinite(n)?(n>0?"+":"")+n:"—";
    const outside=r=>r.model && (r.delta<r.model.low || r.delta>r.model.high);
    function link(e,page) {
      return e ? documentLink(e.known,e.url+(page?"#page="+page:"")) : "—";
    }
    let rows=[];
    function scenario() {
      inspect.replaceChildren();
      const r=rows.find(item=>String(item.season)===season.value);
      if(!r) return;
      try {
        const x=nassPlantingScenario(r,crop.value,stage.value,shift.valueAsNumber);
        inspect.append(terminalTable(["Season","Reported","Assumed","3-year mean","Model","Scenario","Change","Annual estimate"],
          [[r.season,pct(r.sample.current),pct(Number(x.current.toFixed(3))),decimal(r.baseline),decimal(x.estimate),
            decimal(x.altered),decimal(x.change),decimal(r.outcome)]]),
          tn("p","Fit seasons "+r.train.join(", ")+" · Slope "+r.model.slope.toFixed(4)+
            " bu/acre per percentage point · Training range "+r.model.low+" to "+r.model.high+" pp"+
            (x.baselineOutside?" · Original outside range":"")+(x.scenarioOutside?" · Scenario outside range":"")+
            ". Changing the assumption leaves historical errors and reported data intact.","val-note"));
      } catch(error) { inspect.append(tn("p",error.message,"val-note")); }
    }
    function draw() {
      rows=[];
      inspect.replaceChildren();
      history.replaceChildren();
      season.replaceChildren();
      season.disabled=shift.disabled=true;
      shift.value="0";
      try {
        rows=nassPlantingHistory(report.nass_planting,{crop:crop.value,stage:stage.value,
          week:week.value,through:cutoff.value,asOf:report.as_of});
        if(!rows.length) { status.textContent="No USDA observations in this selection."; return; }
        const errors=nassPlantingErrors(rows);
        status.textContent=errors ? errors.count+" scored seasons · Mean absolute error, bu/acre · Three-year mean "+
          decimal(errors.baseline.mae)+" · Progress model "+decimal(errors.model.mae)+
          (errors.model.mae>errors.baseline.mae?" · Model error is higher":errors.model.mae<errors.baseline.mae?
            " · Model error is lower":" · Equal error")+
          " · RMSE "+decimal(errors.baseline.rmse)+" and "+decimal(errors.model.rmse)+" respectively." :
          "No scored seasons yet. A fit requires five earlier progress and outcome pairs after three years of history.";
        const latest=rows.slice().reverse();
        for(const r of latest) if(r.model) season.add(new Option(String(r.season),String(r.season)));
        season.disabled=shift.disabled=!season.options.length;
        scenario();
        history.append(terminalTable(["Week ended","USDA bulletin","Prior week","Current","Weekly Δ (pp)","5Y avg",
          "Gap (pp)","Coverage","US yield","Production","Annual source"],
          latest.map(r=>[r.end,link(r.report,r.sample?.page),pct(r.sample?.previous),pct(r.sample?.current),
            points(r.movement),pct(r.sample?.average),points(r.delta),pct(r.sample?.coverage),
            r.outcome?.toFixed(1),r.result?.[crop.value].production.toFixed(crop.value==="corn"?1:2),
            link(r.result,3)])));
        const notes=rows.filter(r=>r.result?.revision).map(r=>r.result.issued+" reissued "+r.result.known+" for "+r.result.revision);
        if(notes.length) history.append(tn("p","Annual source notes · "+notes.join(" · ")+".","val-note"));
        if(rows.some(r=>r.report?.known==="2020-05-26"))
          history.append(tn("p","May 26, 2020 · The planted and emerged headers give different prior-year coverage for the same 18 states. Each table keeps its published percentage.","val-note"));
        history.append(tn("h4","Yield replay · Bushels per acre"),
          terminalTable(["Season","Training pairs","3-year mean","Model","Annual estimate","Model minus annual","Scope"],
            latest.map(r=>[r.season,r.train.length,decimal(r.baseline),decimal(r.model?.estimate),
              decimal(r.outcome),r.model && r.outcome!==null?decimal(r.model.estimate-r.outcome):"—",
              !r.sample?"Stage missing":!r.model?"Insufficient training":outside(r)?"Outside training range":"Within range"])),
          tn("p","For each May bulletin, the baseline uses three consecutive prior US annual yields. A linear fit with an intercept relates prior departures from that baseline to the stage gap versus each published five-year average. Each fit uses only earlier releases. Errors use identical completed seasons. This is a historical sensitivity check. Weather, field conditions and satellite observations are outside the model.","val-note"),
          tb("Export replay",()=>{
            const headings=["Crop","Stage","Known through","Week ended","Issued","Percent","Prior week (%)","5Y (%)",
              "Gap (pp)","Coverage (%)","Stage source","Training seasons","3-year mean (bu/acre)","Model (bu/acre)",
              "Outside training range","US yield (bu/acre)","US production (billion bu)","Annual issue","Edition known","Annual source"];
            terminalCSV([headings,...rows.map(r=>[crop.value,stage.value,cutoff.value,r.end,r.report?.known,r.sample?.current,
              r.sample?.previous,r.sample?.average,r.delta,r.sample?.coverage,r.report?.url,r.train.join(" "),
              r.baseline,r.model?.estimate,outside(r),r.outcome,r.result?.[crop.value].production,r.result?.issued,
              r.result?.known,r.result?.url])],"nass-"+crop.value+"-"+stage.value+"-"+week.value+"-"+cutoff.value+".csv");
          }));
      } catch(error) {
        rows=[];
        season.replaceChildren();
        season.disabled=shift.disabled=true;
        history.replaceChildren();
        inspect.replaceChildren();
        status.textContent=error.message;
      }
    }
    crop.onchange=stage.onchange=week.onchange=cutoff.oninput=draw;
    season.onchange=()=>{shift.value="0";scenario();};
    shift.oninput=scenario;
    panel.append(bar,status,tn("p","USDA NASS · Progress covers 18 selected states. Coverage is their share of the prior year’s planted acreage. US yield is in bushels per harvested acre and production in billion bushels. Dashes mark missing reports or fields. Percentage-point changes affect the selected test season only.","val-note"),inspect,history);
    draw();
  };
}
if (typeof document!=="undefined" && typeof report!=="undefined") queueMicrotask(mountNassPlanting);
