// Common desktop reader for normalized public aggregates. Inputs never leave the tab.
const aggregateTools=(()=>{
  const text=s=>typeof s==="string" && s===s.trim() && s.length>0 && s.length<=200;
  const day=s=>text(s) && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0,10)===s;
  const number=n=>Number.isFinite(n) && Math.abs(n)<=1e15;
  const fmt=n=>n==null?"—":typeof n==="number"?n.toLocaleString("en-US",{maximumFractionDigits:4}):n;
  function check(ok,reason) {if (!ok) throw Error(reason);}
  function fields(row,names,valid=number) {
    for (const key of names.split(" ")) check(valid(row[key]),"Check "+key+" in the extract.");
  }
  function latest(rows,cutoff,key) {
    check(day(cutoff) && Array.isArray(rows) && rows.length>0 && rows.length<=10000,"Use 1–10,000 rows and a valid date.");
    const seen=new Set(), selected=new Map();
    for (const r of rows) {
      check(day(r?.known),"Missing or invalid first-known date.");
      if (r.known>cutoff) continue;
      check(text(r.source),"Supply a table reference for each row.");
      const id=JSON.stringify(key(r)), version=id+"/"+r.known;
      check(!seen.has(version),"Duplicate observation vintage.");
      seen.add(version);
      if (!selected.has(id) || selected.get(id).known<r.known) selected.set(id,r);
    }
    return [...selected.values()];
  }
  function mount(id,title,options,calculate,hint) {
    const root=tn("section",undefined,"health-section"), panel=tn("details"), form=tn("div",undefined,"monitor-controls");
    root.id=id;root.style.gridColumn="1 / -1";root.style.minWidth="0";root.append(panel);
    const file=tn("input"), date=tn("input"), mode=tn("select"), query=tn("input");
    file.type="file";file.accept=".json";date.type="date";date.value=date.max=report.as_of;query.type="search";
    const local=tn("details");
    local.append(tn("summary","Use a private research file"));
    for (const key of Object.keys(options)) mode.add(new Option(key,key));
    for(const [name,el] of [["Analysis",mode],["Aggregate JSON",file],["Known through",date],["Find rows",query]]) {
      const label=tn("label",name+" ");el.setAttribute("aria-label",name);label.append(el);(el===file?local:form).append(label);
    }
    const status=tn("p","","val-note"), table=tn("div"), guide=tn("p","","val-note");
    status.setAttribute("role","status");
    const citations=tn("div",undefined,"monitor-controls");
    let packet,token=0,offset=0,study,archive=false,historyOpen=false;
    const historyButton=tb("Release history",()=>{
      historyOpen=!historyOpen;
      query.value="";offset=0;draw();
    });
    function draw() {
      table.replaceChildren();
      historyButton.hidden=!study?.historyView?.rows.length;
      if (historyButton.hidden) historyOpen=false;
      historyButton.textContent=historyOpen?"Latest observations":"Release history";
      if (!study) return;
      const view=historyOpen?study.historyView:study;
      const term=query.value.toLowerCase().trim();
      const rows=view.rows.filter(r=>r.some(v=>String(v??"").toLowerCase().includes(term)));
      status.textContent=[study.note,historyOpen?view.note:"",rows.length+" / "+view.rows.length+" rows","Known through "+date.value].filter(Boolean).join(" · ");
      if (!rows.length) return;
      table.append(terminalTable(view.headers,rows.slice(offset,offset+20).map(r=>r.map(fmt))));
      if (offset) table.append(tb("Previous rows",()=>{offset-=20;draw();}));
      if (offset+20<rows.length) table.append(tb("Next rows",()=>{offset+=20;draw();}));
    }
    function update() {
      study=null;offset=0;status.textContent="";table.replaceChildren();historyButton.hidden=true;
      citations.replaceChildren();
      citations.hidden=true;
      guide.textContent=options[mode.value];
      if (!packet) return;
      try {
        check(date.validity.valid && day(date.value),"Choose a valid cutoff.");
        check(packet.analysis===mode.value,"Select the matching analysis or replace this extract.");
        study=calculate(packet,date.value);
        if (archive) {
          const eligible=packet.publications.filter(item=>item.issued<=date.value);
          study.note="USDA historical releases · "+study.note;
          if (eligible.length) {
            citations.hidden=false;
            citations.append(tn("span","Source reports"));
            for(const item of eligible) {
              const link=tn("a",item.vintage+" ↗");
              link.href=item.url;
              link.target="_blank";
              link.rel="noopener noreferrer";
              citations.append(link);
            }
            const soy=packet.commodity==="Soybeans";
            const note=mode.value==="Crop balance" && soy?
              "Whole soybeans. Domestic use adds crush, seed and USDA residual. Reconciliation residual compares total supply with total use and ending stocks. Changes use the first eligible edition shown.":
              soy?"FAS commodity 801 · current marketing year. Net sales include cancellations. Each row uses the weekly exports and outstanding sales from the same release. Rounded figures may leave a difference.":
              mode.value==="Crop balance"?
              "Selected editions only. Latest observations compare the earliest and latest eligible editions shown.":
              packet.commodity==="Corn"?
              "Use the FAS summary for net sales and exports, and the current marketing year transactions for outstanding sales. "+
              "Each week appears once. Rounding can leave a residual.":
              "Net sales use current marketing year totals. Dec 7, 2023 uses reported new sales less purchases and cancellations. "+
              "Weekly tables repeat the prior week. Zero change means unchanged at published precision. "+
              "Rounding can leave a residual. Sales outstanding do not predict shipments.";
            citations.append(tn("span",note,"val-note"));
          } else study.note="No archived "+packet.commodity.toLowerCase()+" report was published by this date.";
        } else study.note="Private extract · "+study.note;
        draw();
      } catch(e) {status.textContent=e.message;}
    }
    function clear(){historyOpen=false;token++;file.value="";packet=null;archive=false;query.value="";update();}
    function showArchive(name,commodity="Wheat") {
      clear();
      mode.value=name;
      local.open=false;
      packet=cropArchive(name,commodity);
      archive=true;
      update();
    }
    file.onchange=async()=>{
      historyOpen=false;
      const seq=++token,item=file.files[0];packet=null;archive=false;query.value="";update();
      if (!item) return;
      local.open=true;
      try {
        check(item.size<=5000000,"Use a file up to 5 MB.");
        const raw=await item.text();
        if (seq!==token) return;
        const data=JSON.parse(raw);
        check(Object.hasOwn(options,data?.analysis),"Unknown analysis.");
        packet=data;mode.value=data.analysis;update();
      } catch(e) {if (seq===token) status.textContent=e instanceof SyntaxError?"Invalid aggregate JSON.":e.message;}
    };
    mode.onchange=()=>{
      if (id==="release-analysis" && ["Crop balance","Export sales"].includes(mode.value)) showArchive(mode.value,archive?packet.commodity:"Wheat");
      else clear();
    };
    date.oninput=update;query.oninput=()=>{offset=0;draw();};
    form.append(tb("Clear extract",clear));
    const detail=tn("details");
    detail.append(tn("summary","File structure"),tn("p",hint+" Each row needs known (first available ISO date) and source. Revisions replace earlier versions of the same observation. Local files only.","val-note"));
    const published=tb(id==="release-analysis"?"View published JOLTS":"View published US indicators",()=>{
      const target=$("official-series");
      if (id==="release-analysis") target.dispatchEvent(new Event("published-labor"));
      else {
        if (!target.querySelector("[data-series]")) $("load-series").click();
        const filter=target.querySelector("select");
        filter.value="All indicators";filter.dispatchEvent(new Event("change"));
        target.scrollIntoView({block:"start"});
      }
    });
    local.append(detail);
    const actions=tn("div",undefined,"monitor-controls");
    actions.append(published);
    if (id==="release-analysis") {
      actions.append(tb("USDA wheat balance",()=>showArchive("Crop balance")),
        tb("USDA wheat sales",()=>showArchive("Export sales")),
        tb("USDA corn balance",()=>showArchive("Crop balance","Corn")),
        tb("USDA corn sales",()=>showArchive("Export sales","Corn")),
        tb("USDA soybean balance",()=>showArchive("Crop balance","Soybeans")),
        tb("USDA soybean sales",()=>showArchive("Export sales","Soybeans")),historyButton);
    }
    panel.append(tn("summary",title),actions,
      tn("p","Published observations open without a file. Private extracts require release dates.","val-note"),
      form,guide,local,status,citations,table);
    $("global-economy").before(root);update();
  }
  return {text,day,number,check,fields,latest,mount};
})();

const accountsGuide={
  "Profit and income bridge":"USD millions. gdp, gdi, discrepancy, domestic, foreign, profits, iva, ccadj, adjusted. Use domestic and rest-of-world profits before adjustments.",
  "Household saving":"USD millions and persons. dpi, realDpi, saving, transfers, pce, realPce, population. Specify priceBase for chained dollars.",
  "Fixed assets":"Set area to industry and category to asset. stock, investment, depreciation in current-cost USD millions, quantityIndex and age in years. Supply priceBase.",
  "Regional purchasing power":"Published rpp (US = 100), realIncome and realPce per capita, priceBase and discontinued (true or false).",
  "Industry specialization":"Set area and industry category. Annual employment counts localIndustry, localTotal, nationalIndustry, nationalTotal. Use null for suppression. Compare adjacent years within one release.",
  "Satellite accounts":"Set category to sector. valueAdded and output in USD millions, jobs as counts and historical (true or false). Do not sum overlapping accounts.",
  "Distribution and household production":"quintiles (five income shares in %), weighting, uncertainty and unpaidProduction in USD millions. Use equivalized household income.",
  "Federal fiscal accounts":"Set area to agency, category to Treasury account. authority, obligations, outlays and agencyOutlays in USD millions. Use federal fiscal years."
};

function economicAccounts(packet,cutoff) {
  const {text,number,check,fields,latest}=aggregateTools;
  const {analysis,definition,rows}=packet;
  check(Object.hasOwn(accountsGuide,analysis) && text(definition),"Specify the table definition and analysis.");
  const data=latest(rows,cutoff,r=>{
    fields(r,"area category",text);
    check(Number.isInteger(r.year) && r.year>=1900 &&
      (analysis==="Federal fiscal accounts"?r.year+"-09-30":r.year+"-12-31")<r.known,"Check completed fiscal or calendar year.");
    return [r.area,r.category,r.year];
  });
  const key=(r,y=r.year)=>JSON.stringify([r.area,r.category,y]);
  const prior=new Map(data.map(r=>[key(r),r]));
  const nonnegative=v=>number(v) && v>=0;
  const match=(a,b)=>Math.abs(a-b)<=.01;
  const fiscal=new Map();
  if (analysis==="Federal fiscal accounts") for(const r of data) {
    fields(r,"authority obligations outlays agencyOutlays");
    const id=JSON.stringify([r.area,r.year]);
    const total=fiscal.get(id)||{sum:0,amount:r.agencyOutlays,known:r.known};
    check(total.amount===r.agencyOutlays && total.known===r.known,"Reconcile agency totals and release dates first.");
    total.sum+=r.outlays;fiscal.set(id,total);
  }
  let columns=[],note=definition;
  const output=data.sort((a,b)=>b.year-a.year || a.area.localeCompare(b.area)).map(r=>{
    let values;
    const missing=v=>v===null || nonnegative(v);
    switch(analysis) {
      case "Profit and income bridge":
        fields(r,"gdp gdi discrepancy domestic foreign profits iva ccadj adjusted");
        columns=["GDP","GDI","GDP − GDI","Domestic","Rest of world","Before","IVA","CCAdj","Adjusted","Identity check"];
        values=[r.gdp,r.gdi,r.gdp-r.gdi,r.domestic,r.foreign,r.profits,r.iva,r.ccadj,r.adjusted,
          [!match(r.gdp-r.gdi,r.discrepancy)&&"Discrepancy",!match(r.domestic+r.foreign,r.profits)&&"Components",
            !match(r.profits+r.iva+r.ccadj,r.adjusted)&&"Adjustments"].filter(Boolean).join(", ")||"Reconciled"];
        break;
      case "Household saving":
        fields(r,"dpi realDpi transfers pce realPce",nonnegative);fields(r,"saving");
        check(text(packet.priceBase) && Number.isSafeInteger(r.population) && r.population>0 && r.dpi>0,"Check base, population and income.");
        columns=["DPI","Real DPI","Saving","Saving %","Transfers","PCE","Real PCE","Real DPI / person","Real PCE / person"];
        values=[r.dpi,r.realDpi,r.saving,100*r.saving/r.dpi,r.transfers,r.pce,r.realPce,r.realDpi*1e6/r.population,r.realPce*1e6/r.population];
        break;
      case "Fixed assets":
        fields(r,"stock investment depreciation quantityIndex age",nonnegative);
        check(text(packet.priceBase),"State quantity index base.");
        columns=["Net stock","Gross investment","Economic depreciation","Net investment","Quantity index","Age years"];
        values=[r.stock,r.investment,r.depreciation,r.investment-r.depreciation,r.quantityIndex,r.age];
        break;
      case "Regional purchasing power":
        fields(r,"realIncome realPce",missing);
        check(text(packet.priceBase) && typeof r.discontinued==="boolean" && number(r.rpp) && r.rpp>0,"Check RPP, status and base.");
        columns=["RPP","Spatial gap % vs US","Real income / person","Real PCE / person","Series"];
        values=[r.rpp,r.rpp-100,r.realIncome,r.realPce,r.discontinued?"Discontinued":"Published"];
        break;
      case "Industry specialization": {
        fields(r,"localIndustry localTotal nationalIndustry nationalTotal",v=>v===null || Number.isSafeInteger(v)&&v>=0);
        check((r.localTotal===null || r.localIndustry<=r.localTotal) && (r.nationalTotal===null || r.nationalIndustry<=r.nationalTotal),"Industry exceeds total.");
        const p=prior.get(key(r,r.year-1));
        const valid=x=>x && x.localIndustry!==null && x.localTotal>0 && x.nationalIndustry>0 && x.nationalTotal>0;
        columns=["LQ","Base year","Employment Δ","National growth","Industry mix","Local share","Comparison"];
        const lq=valid(r)?(r.localIndustry/r.localTotal)/(r.nationalIndustry/r.nationalTotal):null;
        if (!valid(r)||!valid(p)||p.known!==r.known) values=[lq,null,null,null,null,null,"Missing, suppressed or mixed vintage"];
        else {
          const g=r.nationalTotal/p.nationalTotal-1,i=r.nationalIndustry/p.nationalIndustry-1;
          const change=r.localIndustry-p.localIndustry;
          values=[lq,String(p.year),change,p.localIndustry*g,p.localIndustry*(i-g),change-p.localIndustry*i,"Same release"];
        }
        break;
      }
      case "Satellite accounts":
        fields(r,"valueAdded output jobs",missing);
        check(typeof r.historical==="boolean","Indicate historical coverage.");
        columns=["Value added","Output","Jobs","Value added / output %","Coverage"];
        values=[r.valueAdded,r.output,r.jobs,r.valueAdded!==null && r.output>0?100*r.valueAdded/r.output:null,r.historical?"Historical":"Current edition"];
        break;
      case "Distribution and household production":
        fields(r,"weighting uncertainty",text);
        check(Array.isArray(r.quintiles) && r.quintiles.length===5 && r.quintiles.every(number) &&
          Math.abs(r.quintiles.reduce((a,b)=>a+b,0)-100)<=.26 && missing(r.unpaidProduction),"Check quintile shares, rounding and household production.");
        columns=["Q1 %","Q2 %","Q3 %","Q4 %","Q5 %","Top − bottom pp","Weights","Uncertainty","Outside GDP"];
        values=[...r.quintiles,r.quintiles[4]-r.quintiles[0],r.weighting,r.uncertainty,r.unpaidProduction];
        break;
      case "Federal fiscal accounts": {
        const group=fiscal.get(JSON.stringify([r.area,r.year]));
        columns=["Authority","Obligations","Outlays","Agency outlays","Agency less included accounts","Coverage"];
        values=[r.authority,r.obligations,r.outlays,r.agencyOutlays,group.amount-group.sum,match(group.amount,group.sum)?"Reconciled":"Check coverage"];
        break;
      }
    }
    return [r.area,r.category,String(r.year),...values,r.known,r.source];
  });
  if (text(packet.priceBase)) note+=" · Base "+packet.priceBase;
  return {note,headers:["Area","Category","Year",...columns,"Known","Source"],rows:output};
}
if (typeof document!=="undefined" && typeof report!=="undefined") queueMicrotask(()=>
  aggregateTools.mount("economic-accounts","National, regional and federal accounts",accountsGuide,economicAccounts,
    "Supply analysis (menu label), definition (table, accounting basis and coverage), rows and any required priceBase. Each row needs area, category and year."));
