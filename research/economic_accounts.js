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
    const laborGroup=tn("select"), laborLabel=tn("label","BLS industry ");
    laborGroup.setAttribute("aria-label","BLS industry");
    laborLabel.append(laborGroup);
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
      const labor=archive && mode.value==="JOLTS revisions";
      if (labor) {
        const data=study.csv(rows), name="jolts-"+(historyOpen?"history":"revisions")+"-"+date.value+".csv";
        table.append(tb("Export BLS rows",()=>terminalCSV(data,name)));
      }
      function cell(value,i) {
        if (labor && value!=null) {
          if ([4,6,8].includes(i)) return value.toFixed(1);
          if ([9,10].includes(i)) {
            const {edition,source}=study.sources.get(value);
            const link=tn("a",value+" ↗");
            link.href=source;
            link.title=edition+" · BLS JOLTS, 10 a.m. ET";
            link.target="_blank";
            link.rel="noopener noreferrer";
            return link;
          }
        }
        return fmt(value);
      }
      table.append(terminalTable(view.headers,rows.slice(offset,offset+20).map(r=>r.map(cell))));
      if (offset) table.append(tb("Previous rows",()=>{offset-=20;draw();}));
      if (offset+20<rows.length) table.append(tb("Next rows",()=>{offset+=20;draw();}));
    }
    function update() {
      study=null;offset=0;status.textContent="";table.replaceChildren();historyButton.hidden=true;
      citations.replaceChildren();
      citations.hidden=true;
      guide.textContent=options[mode.value];
      const labor=archive && mode.value==="JOLTS revisions";
      laborLabel.hidden=!labor;
      if (!packet && !labor) return;
      try {
        check(date.validity.valid && day(date.value) && date.value<=report.as_of,"Choose a valid cutoff.");
        if (labor) {
          guide.textContent="US JOLTS · Selected BLS releases at 10 a.m. ET. Known through includes that day. "+
            "Government includes federal, state and local employers. Layoffs include discharges. Other means other separations.";
          study=publishedLaborReleases(laborGroup.value,date.value);
          draw();
          return;
        }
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
      if (name!=="JOLTS revisions") packet=cropArchive(name,commodity);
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
      if (id==="release-analysis" && ["Crop balance","Export sales","JOLTS revisions"].includes(mode.value))
        showArchive(mode.value,archive?packet?.commodity:"Wheat");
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
      for (const group of laborGroups) laborGroup.add(new Option(group,group));
      laborGroup.onchange=()=>{query.value="";update();};
      form.insertBefore(laborLabel,form.children[1]);
      actions.append(tb("BLS release comparisons",()=>showArchive("JOLTS revisions")),
        tb("USDA wheat balance",()=>showArchive("Crop balance")),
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
// BEA state release maps on pages 4 and 5. Preserve each quarter's original
// announcement. The September annual revision also changed previous periods.
const stateReleases=[
  ["2025 Q4","2026-04-09","2026-04/gdp4q25-3rd","BEA 26-19"],
  ["2026 Q1","2026-06-25","2026-06/gdp1q26-3rd","BEA 26-30"],
  ["2026 Q2","2026-09-30","2026-09/gdp2q26-3rd","BEA 26-42"]
];
// Pairs in release order. Real output, then current-dollar personal income.
// Values are quarter-to-quarter percent changes at seasonally adjusted annual rates.
const stateRates=[
  ["US","United States",0.5,3.4,2.1,3.4,2.2,4.7],
  ["AL","Alabama",0.1,2.2,2.4,2.7,2.6,4.6],
  ["AK","Alaska",-0.1,4.6,2.8,1.3,-1.3,2.7],
  ["AZ","Arizona",1.5,4.3,1.4,4.8,2.5,3.2],
  ["AR","Arkansas",0.4,0.7,2.1,3.7,1.1,2.2],
  ["CA","California",0.9,2.9,3.7,2.6,2.5,4.9],
  ["CO","Colorado",1.4,2.9,1.4,3.7,1,4.1],
  ["CT","Connecticut",0.5,3.8,1.8,2.2,3,5.3],
  ["DE","Delaware",-0.2,2,0,1.7,3.5,6.3],
  ["DC","District of Columbia",-8.3,1,2.2,1,0.8,2.4],
  ["FL","Florida",1.2,3.6,1.6,3.4,3,5.7],
  ["GA","Georgia",0.2,1.9,2.5,3,3.1,4.4],
  ["HI","Hawaii",-0.4,41.5,2.4,-23.9,0.7,4],
  ["ID","Idaho",0.7,2.4,0.6,2.1,1.5,5.8],
  ["IL","Illinois",1.1,3.9,0.5,4,2.2,4.5],
  ["IN","Indiana",0,2.1,2.2,3.4,1.3,3.7],
  ["IA","Iowa",1.8,-1.5,-0.1,7.7,1.7,2.9],
  ["KS","Kansas",0.9,0.5,1,7.7,-0.6,2.6],
  ["KY","Kentucky",-1,2.1,1.8,3.9,0.7,3.5],
  ["LA","Louisiana",0.2,5.1,2.9,6.3,0.2,2.8],
  ["ME","Maine",0,2.9,1.3,3.3,1.4,3.6],
  ["MD","Maryland",-3.3,1.7,1.5,1.5,1.3,3.6],
  ["MA","Massachusetts",1.2,3.5,2.4,2.1,2.7,4.4],
  ["MI","Michigan",1.5,4,0.4,3.1,2.4,5],
  ["MN","Minnesota",2.2,1.1,0.3,7,3.4,5.5],
  ["MS","Mississippi",-1.7,0.6,2.5,3.2,2.1,3.3],
  ["MO","Missouri",0.8,3.2,0.6,4.1,1.9,4.5],
  ["MT","Montana",1.3,2.3,1.1,7.2,0.1,2.4],
  ["NE","Nebraska",1,1.5,-0.9,8.8,-0.1,3.7],
  ["NV","Nevada",0.2,2.1,2.9,3.6,1.3,5.1],
  ["NH","New Hampshire",1.6,4.4,1.8,3.4,2,3.8],
  ["NJ","New Jersey",0.9,3.9,0.8,2.3,1.7,5.8],
  ["NM","New Mexico",-1,3.6,3.1,4.1,0.4,5.4],
  ["NY","New York",0.8,4.8,0.9,3.2,4,6],
  ["NC","North Carolina",1.1,5.5,3.2,3.8,2.9,5.1],
  ["ND","North Dakota",3.8,-4,0.1,22.4,-0.9,-4.2],
  ["OH","Ohio",0.3,2.9,1.8,3.2,2,5.6],
  ["OK","Oklahoma",1.1,2.4,1.2,6.2,0.3,4.2],
  ["OR","Oregon",0.7,3.5,1.1,3,0.8,2],
  ["PA","Pennsylvania",0.7,3.8,1.7,3.4,2.5,4.9],
  ["RI","Rhode Island",-0.4,3.7,1.5,2.5,0.9,2],
  ["SC","South Carolina",0.1,3.4,3.2,4.2,3.5,5.2],
  ["SD","South Dakota",3,-2,-1.6,11.8,2.7,1.3],
  ["TN","Tennessee",0.5,4.1,1.2,2.2,1.7,3.6],
  ["TX","Texas",1.4,3.8,0.9,4.5,2.2,5.7],
  ["UT","Utah",1,3.6,2.6,3.2,3.4,5.3],
  ["VT","Vermont",-0.4,2.5,0.6,2.8,2.7,4.8],
  ["VA","Virginia",-1.8,2.3,0.5,2.6,1.2,3],
  ["WA","Washington",-0.4,3.1,4.5,3.6,0.6,3.4],
  ["WV","West Virginia",-1,3.5,1.4,5.1,-2.3,5.8],
  ["WI","Wisconsin",0.1,2.1,0.9,3.8,2.4,6.4],
  ["WY","Wyoming",-0.4,3.1,1.3,3.6,-1.6,3.4]
];

// Original annual spending, income and regional price levels plus the next
// quarterly state release. Bind source, identity, revisions and all printed
// cells together. A partial or reordered report packet is not a new vintage.
const regionalReceipts=[
  ["2026-02-19","93c28b31f8c2d6da2e3c9ebd9b898e8faf7c6fe7c41d55ebecee3d1e7a5663a3"],
  ["2026-12-10","ac5192d9dd9c43503296e940315b7f64e826a0163a20d7597b8d1f5651baef12"],
  ["2026-12-23","1214b926a97eb4e25d5f434b8d9f9dd8e8c13c1e12ac09da421f372e30e81677"]
];

async function reviewedStateReleases(raw,asOf) {
  const expected=regionalReceipts.filter(([date])=>date<asOf);
  const invalid=()=>{throw Error("Check the reviewed BEA state releases and report date.");};
  if(!aggregateTools.day(asOf) || !Array.isArray(raw) || raw.length!==expected.length) invalid();
  const book=structuredClone(raw);
  const ordered=x=>Array.isArray(x)?x.map(ordered):x && typeof x==="object"?
    Object.fromEntries(Object.keys(x).sort().map(k=>[k,ordered(x[k])])):x;
  for(const [i,r] of book.entries()) {
    if(typeof r?.published!=="string" || r.published.slice(0,10)!==expected[i][0]) invalid();
    const bytes=new TextEncoder().encode(JSON.stringify(ordered(r)));
    const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
    if(Array.from(hash,n=>n.toString(16).padStart(2,"0")).join("")!==expected[i][1]) invalid();
  }
  return book;
}

const stateMeasures={
  gdp:["Real GDP",4],
  income:["Current-dollar personal income",5],
  realPce:["Real personal consumption expenditures",1],
  realIncome:["Real personal income",2],
  rpp:["Regional price parity, all items",3]
};
function stateInstant(cutoff,through,time) {
  const {day,check}=aggregateTools, stamp=through+"T"+time;
  check(day(cutoff) && day(through) && typeof time==="string" &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) && stamp<=cutoff+"T00:00",
    "Check the regional release cutoff. Use Eastern time through the start of the report date.");
  if(time.startsWith("02:")) {
    const clock=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",hour:"2-digit",hourCycle:"h23"});
    check(["-04:00","-05:00"].some(zone=>clock.format(Date.parse(stamp+zone))==="02"),
      "Choose an Eastern time outside the daylight saving gap.");
  }
  return stamp;
}

function stateGap(value,us) {
  return (Math.round(10*value)-Math.round(10*us))/10;
}

// Same-year price level relative to a second geography. Work from the
// printed tenths and round once, including negative differences.
function statePriceDifference(value,reference) {
  const numerator=Math.round(10*value)-Math.round(10*reference);
  return Math.sign(numerator)*Math.round(1000*Math.abs(numerator)/Math.round(10*reference))/10;
}

function stateQuarterly(cutoff,through,measure,scope="",order="high",archive=stateRates,
                        book=[],time=through===cutoff?"00:00":"23:59",compare="US") {
  const {check}=aggregateTools, known=stateInstant(cutoff,through,time);
  check(typeof measure==="string" && Object.hasOwn(stateMeasures,measure) &&
    ["high","low","name"].includes(order) && typeof scope==="string","Choose a regional measure and ordering.");
  const [title,page]=stateMeasures[measure], annual=page<=3, prices=measure==="rpp";
  const eligible=r=>r.published.slice(0,10)<cutoff && r.published.slice(0,16)<=known;
  const quarters=annual?[]:stateReleases.map(([period,date,slug,issue],i)=>({
    period,issue,published:date+"T08:30-04:00",source:"https://www.bea.gov/sites/default/files/"+slug+".pdf",
    column:2+2*i+Number(measure==="income")
  }));
  const releases=[...quarters,...book.filter(r=>r.columns.includes(measure))]
    .filter(eligible).map(r=>({...r,date:r.published.slice(0,10),link:r.source+"#page="+page}));
  const basis=prices?"All consumption goods and services including housing rents. US price level = 100 each year.":
    annual?"Annual percent change in the real total from the previous year. BEA adjusts current dollars with the regional price parity and national PCE price index.":
      "Quarter-over-quarter growth at seasonally adjusted annual rates (SAAR).";
  const notes=[];
  if(annual) {
    for(const r of releases) notes.push({label:r.issue+" revised state real PCE for "+r.revisions.realPce+
      " and real personal income for "+r.revisions.realIncome+".",link:r.source+"#page=4"});
    if(releases.length) notes.push({label:releases[0].metro,link:releases[0].source+"#page=4"});
  } else if(measure==="gdp" && releases.length>=3) {
    notes.push({label:"The September revision put US real GDP growth for 2026 Q1 at +2.5%. The June column retains +2.1% as first released.",
      link:releases[2].source+"#page=8"});
  } else if(measure==="income") {
    if(releases.length>=2) notes.push({label:"BEA 26-30 revised state personal income for all four quarters of 2025.",
      link:releases[1].source+"#page=7"});
    if(releases.length>=4) notes.push({label:releases[3].issue+" revised state personal income for "+
      releases[3].revisions.income+".",link:releases[3].source+"#page=7"});
  }
  const view={title,releases,known,cutoff,basis,annual,prices,notes};
  if(!releases.length) return {...view,rows:[],benchmark:[]};
  const ids=new Set();
  check(Array.isArray(archive) && archive.length===52,"Incomplete BEA geography set.");
  const data=archive.map((row,i)=>{
    check(Array.isArray(row) && row.length===2+stateReleases.length*2 &&
      row[0]===stateRates[i][0] && row[1]===stateRates[i][1] && !ids.has(row[0]),"Check state coverage.");
    const [code,name]=row;
    ids.add(code);
    const values=releases.map(r=>{
      if(r.column!=null) return row[r.column];
      check(r.rows.length===52 && r.rows[i]?.[0]===code,"Check BEA state coverage.");
      return r.rows[i][r.columns.indexOf(measure)+1];
    });
    check(values.every(n=>Number.isFinite(n) && Number.isSafeInteger(n*10) &&
      (prices?n>0 && (i!==0 || n===100):n>=-100)),"Missing or malformed BEA observation.");
    return {code,name,values};
  });
  const term=scope.trim().toLowerCase(), benchmark=data[0].values;
  const reference=prices?data.find(r=>r.code===compare):null, postal=ids.has(term.toUpperCase());
  check(!prices || reference,"Choose a valid BEA price comparison area.");
  const rows=data.slice(1).filter(r=>postal?r.code.toLowerCase()===term:
    r.name.toLowerCase().includes(term)).map(r=>({...r,
      gap:stateGap(r.values.at(-1),benchmark.at(-1)),
      relative:prices?r.values.map((v,i)=>statePriceDifference(v,reference.values[i])):null}));
  rows.sort((a,b)=>(order==="name"?0:(order==="high"?-1:1)*(a.gap-b.gap))||a.name.localeCompare(b.name));
  return {...view,rows,benchmark,reference};
}

function stateReleaseExport(view) {
  const {prices,annual,notes,reference}=view;
  const value=prices?"RPP index":annual?"Annual % change":"% change SAAR";
  return [["State","Name","Measure",annual?"Year":"Quarter",value,"US "+value,prices?"Gap index points":"Gap pp",
    "Release","BEA source","Issue","Published Eastern","Known through ET","Report cutoff day","Basis","Vintage",
    "Coverage and revisions","Evidence for notes",...(prices?["Comparison area","Comparison index","Price difference %"]:[])],
    ...view.rows.flatMap(r=>view.releases.map((edition,j)=>[
      r.code,r.name,view.title,edition.period,r.values[j],view.benchmark[j],
      stateGap(r.values[j],view.benchmark[j]),edition.date,edition.link,edition.issue,edition.published,view.known,
      view.cutoff,view.basis,"First state release",notes.map(n=>n.label).join(" "),[...new Set(notes.map(n=>n.link))].join(" "),
      ...(prices?[reference.code,reference.values[j],r.relative[j]]:[])
    ]))];
}

function mountStateQuarterly(host,cutoff,raw) {
  const panel=tn("details"), controls=tn("div",undefined,"monitor-controls");
  panel.id="state-quarterly";
  Object.assign(controls.style,{display:"flex",flexWrap:"wrap",gap:".6rem",alignItems:"end"});
  const label=(caption,field)=>{
    field.setAttribute("aria-label",caption);
    const item=tn("label",caption+" ");
    Object.assign(item.style,{minWidth:"0",maxWidth:"100%"});
    Object.assign(field.style,{display:"block",maxWidth:"100%",boxSizing:"border-box"});
    item.append(field);controls.append(item);
    return field;
  };
  const series=label("Regional measure",tn("select"));
  for(const [code,[title,page]] of Object.entries(stateMeasures))
    series.add(new Option((code==="realPce"?"Real PCE":code==="rpp"?"All-items RPP":title)+(page<=3?" · annual":" · quarterly"),code));
  const compare=label("Reference price level",tn("select"));
  for(const [code,name] of stateRates) compare.add(new Option(name,code));
  const until=label("Regional releases through",tn("input"));
  until.type="date";until.max=cutoff;
  const time=label("Eastern time",tn("input"));
  time.type="time";
  const area=label("State or DC",tn("input"));
  area.type="search";area.placeholder="Name or postal code";
  const sort=label("State order",tn("select"));
  for(const [v,t] of [["high","Highest latest value"],["low","Lowest latest value"],["name","Alphabetical"]])
    sort.add(new Option(t,v));
  const note=tn("p","","val-note"), citations=tn("div",undefined,"monitor-controls"), output=tn("div");
  note.setAttribute("role","status");
  let current=null, book=[], ready=raw===undefined, warning="";
  const selection=()=>JSON.stringify([series.value,compare.value,until.value,time.value,area.value,sort.value]);
  const save=tb("Export state series",()=>{
    if(!current || current.selection!==selection()) {render();return;}
    terminalCSV(stateReleaseExport(current.view),"bea-state-"+series.value+"-"+until.value+".csv");
  });
  function latest(){
    until.value=new Date(Date.parse(cutoff)-86400000).toISOString().slice(0,10);
    time.value="23:59";
    render();
  }
  controls.append(tb("Latest state releases",latest),save);
  const signed=x=>(x>0?"+":"")+x.toFixed(1);
  function render(){
    current=null;save.disabled=true;
    output.replaceChildren();citations.replaceChildren();
    compare.parentElement.hidden=series.value!=="rpp";
    if(!ready){note.textContent="Checking BEA state releases…";return;}
    if(warning){note.textContent=warning;return;}
    try{
      const view=stateQuarterly(cutoff,until.value,series.value,area.value,sort.value,
        stateRates,book,time.value,compare.value);
      const {releases,rows,benchmark,annual,prices,reference}=view;
      const legacy=raw===undefined?" This report includes only the original quarterly archive.":"";
      if(!releases.length){note.textContent="No archived BEA state release by this cutoff."+legacy;return;}
      const value=x=>prices?x.toFixed(1):signed(x);
      note.textContent=view.title+" · "+rows.length+" of 51 areas · "+releases.at(-1).period+
        " US "+value(benchmark.at(-1))+(prices?" index":"%")+" · "+
        rows.filter(r=>r.gap>0).length+" above the US value in this selection."+legacy;
      for(const r of releases) citations.append(connectedLink(r.period+" · "+r.issue+" · "+r.date+" 08:30 ET ↗",r.link));
      output.append(tn("p",view.basis+" Each column retains its first state release. "+
        (prices?"A higher index means higher prices in that year. This is a spatial comparison and cannot measure local inflation.":
          annual?"These are aggregate growth rates. No per-person or disposable income figures are inferred.":
            "Figures in later releases can revise prior quarters."),"val-note"));
      for(const n of view.notes) {
        const line=tn("p",n.label+" ","val-note");
        if(annual) line.append(connectedLink("BEA p. 4 ↗",n.link));
        else line.append("BEA p. "+n.link.split("#page=")[1]+".");
        output.append(line);
      }
      if(!rows.length){output.append(tn("p","No matching area."));return;}
      const gapUnit=prices?"index points":"percentage points";
      const end=releases.at(-1).period;
      const scale=Math.max(...rows.map(r=>Math.abs(r.gap))) || 1;
      function bar(n) {
        const box=tn("span"),track=tn("span"),fill=tn("span");
        Object.assign(box.style,{display:"inline-flex",alignItems:"center",gap:".6em"});
        track.setAttribute("aria-hidden","true");
        Object.assign(track.style,{display:"inline-block",width:"6em",position:"relative",height:".8em",
          background:"linear-gradient(to right,transparent calc(50% - .5px),currentColor calc(50% - .5px),currentColor calc(50% + .5px),transparent calc(50% + .5px))"});
        Object.assign(fill.style,{position:"absolute",left:(50+50*Math.min(0,n)/scale)+"%",height:"100%",
          background:"currentColor",opacity:".65",width:50*Math.abs(n)/scale+"%"});
        track.append(fill);box.append(signed(n),track);
        return box;
      }
      output.append(tn("p",end+" gap from US in "+gapUnit+". Bars use the same scale across visible areas, from −"+
        scale.toFixed(1)+" to +"+scale.toFixed(1)+"."+(prices?" The last column compares each price level with "+
        reference.name+" ("+value(reference.values.at(-1))+") in "+end+".":""),
        "val-note"));
      const table=terminalTable(["Code","Area",...releases.map(r=>r.period+(prices?" RPP":" %")),
        "US gap ("+(prices?"pts":"pp")+")",...(prices?["vs "+reference.code+" (%)"]:[])],[
        ["US","United States",...benchmark.map(value),"—",
          ...(prices?[signed(statePriceDifference(100,reference.values.at(-1)))]:[])],
        ...rows.map(r=>[r.code,r.name,...r.values.map(value),bar(r.gap),...(prices?[signed(r.relative.at(-1))]:[])])
      ]);
      table.style.maxHeight="28rem";table.style.overflow="auto";
      table.tabIndex=0;table.setAttribute("role","region");table.setAttribute("aria-label","BEA regional comparison");
      for(const row of table.querySelectorAll("tr"))
        for(let i=2;i<row.cells.length;i++)
          Object.assign(row.cells[i].style,{textAlign:"right",whiteSpace:"nowrap",fontVariantNumeric:"tabular-nums"});
      output.append(table);current={view,selection:selection()};save.disabled=false;
    }catch(e){note.textContent=e.message;}
  }
  area.oninput=until.oninput=time.oninput=series.onchange=sort.onchange=compare.onchange=render;
  panel.append(tn("summary","State GDP, income, spending and price levels · BEA releases"),controls,note,citations,output);
  host.append(panel);latest();
  if(!ready) reviewedStateReleases(raw,cutoff).then(checked=>{
    book=checked;ready=true;render();
  },()=>{
    ready=true;warning="State releases withheld. Check the report date and BEA archive.";render();
  });
}

if (typeof document!=="undefined" && typeof report!=="undefined") queueMicrotask(()=>{
  aggregateTools.mount("economic-accounts","National, regional and federal accounts",accountsGuide,economicAccounts,
    "Supply analysis (menu label), definition (table, accounting basis and coverage), rows and any required priceBase. Each row needs area, category and year.");
  mountStateQuarterly($("economic-accounts"),report.as_of,report.state_releases);
});
