// Current public releases are separate from historical equity screens.
function initSourceDesk() {
  const metrics={
    gdp:["Real GDP growth","% annualized","BEA · NIPA 1.1.1","https://www.bea.gov/data/gdp/gross-domestic-product"],
    unemployment:["Unemployment rate","% · seasonally adjusted","BLS · LNS14000000","https://data.bls.gov/timeseries/LNS14000000"],
    payroll:["Nonfarm payrolls","thousand jobs · seasonally adjusted","BLS · CES0000000001","https://data.bls.gov/timeseries/CES0000000001"],
    CPI:["Consumer price index","1982–84 = 100 · unadjusted","BLS · CUUR0000SA0","https://data.bls.gov/timeseries/CUUR0000SA0"],
    PPI:["Producer prices · all commodities","1982 = 100 · unadjusted","BLS · WPU00000000","https://data.bls.gov/timeseries/WPU00000000"],
    earnings:["Private hourly earnings","USD · seasonally adjusted","BLS · CES0500000003","https://data.bls.gov/timeseries/CES0500000003"],
    openings:["Job openings","thousands · last business day · SA","BLS · JOLTS","https://data.bls.gov/timeseries/JTS000000000000000JOL"],
    hires:["Hires","thousands during month · SA","BLS · JOLTS","https://data.bls.gov/timeseries/JTS000000000000000HIL"],
    quits:["Quits","thousands during month · SA","BLS · JOLTS","https://data.bls.gov/timeseries/JTS000000000000000QUL"],
    layoffs:["Layoffs and discharges","thousands during month · SA","BLS · JOLTS","https://data.bls.gov/timeseries/JTS000000000000000LDL"],
    home:["Median owner-occupied home value","2024 USD · 5-year estimate","Census · ACS B25077","https://data.census.gov/table/ACSDT5Y2024.B25077"],
    rent:["Median monthly gross rent","2024 USD · 5-year estimate","Census · ACS B25064","https://data.census.gov/table/ACSDT5Y2024.B25064"],
    units:["Housing units","units · 5-year estimate","Census · ACS B25001","https://data.census.gov/table/ACSDT5Y2024.B25001"],
    power:["Residential electricity","cents per kWh","EIA · Retail sales","https://www.eia.gov/electricity/data/browser/"],
    population:["Population","people · 5-year estimate","Census · ACS B01003","https://data.census.gov/table/ACSDT5Y2024.B01003"],
    income:["Median household income","2024 USD · 5-year estimate","Census · ACS B19013","https://data.census.gov/table/ACSDT5Y2024.B19013"],
    cme:["Solar activity","coronal mass ejections · 7 days ending above","NASA · DONKI","https://kauai.ccmc.gsfc.nasa.gov/DONKI/"]
  };
  const wrap=tn("section",undefined,"health-section"), grid=tn("div",undefined,"health-grid");
  wrap.id="official-series";
  const filter=tn("select");
  filter.setAttribute("aria-label","Indicator group");
  const groups={"All indicators":Object.keys(metrics),
    "Output and prices":["gdp","CPI","PPI","power"],
    "Jobs and wages":["unemployment","payroll","earnings","openings","hires","quits","layoffs"],
    "People and housing":["population","income","units","home","rent"],
    "Environment":["power","cme"]};
  for(const group of Object.keys(groups)) filter.append(tn("option",group));
  filter.onchange=()=>{
    for(const card of grid.children) card.hidden=!groups[filter.value].includes(card.dataset.metric);
  };
  filter.hidden=true;
  const status=tn("p","Load the latest published periods from US government sources.","val-note");
  status.setAttribute("role","status");
  const number=new Intl.NumberFormat("en-US",{maximumFractionDigits:4});
  function when(checked) {
    const time=Date.parse(checked);
    if(!Number.isFinite(time)||time>Date.now()+60000) throw Error();
    return new Date(time).toISOString().slice(0,16).replace("T"," ")+" UTC"+
      (Date.now()-time>36*3600000?" · refresh overdue":"");
  }
  const load=tb("Load indicators",async()=>{
    load.disabled=true;
    filter.hidden=true;
    status.textContent="Checking US economic and environmental releases…";
    grid.replaceChildren();
    try {
      const res=await fetch(priceHost+"/series",{credentials:"omit",redirect:"error",cache:"no-store",
        referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)});
      if(!res.ok) throw Error();
      const {checked,series}=await res.json(), stamp=when(checked);
      let count=0;
      for(const [id,[title,unit,label,href]] of Object.entries(metrics)) {
        const rows=series[id], card=tn("article",undefined,"health-card");
        const link=connectedLink(label+" ↗",href);
        card.dataset.metric=id;
        card.append(tn("span",title));
        if(Array.isArray(rows)&&rows.length&&rows.length<=6&&rows.every(row=>
          Array.isArray(row)&&row.length===2&&/^20\d\d(?:Q[1-4]|-\d\d(?:-\d\d)?)?$/.test(row[0])&&Number.isFinite(row[1]))) {
          const [period,value]=rows.at(-1);
          card.dataset.series=id;
          card.append(tn("strong",number.format(value)),tn("p",period+" · "+unit));
          if(rows.length>1) {
            const history=tn("details");
            history.append(tn("summary","Compare "+rows.length+" periods"));
            for(const [date,n] of rows.slice().reverse()) {
              const row=tn("div",undefined,"source-line");
              row.append(tn("span",date),tn("b",number.format(n)));
              history.append(row);
            }
            card.append(history);
          }
          count++;
        } else card.append(tn("p","Unavailable in this refresh"));
        card.append(link);
        grid.append(card);
      }
      filter.hidden=false;
      filter.onchange();
      status.textContent=count+" of "+Object.keys(metrics).length+" series · checked "+stamp+
        ". SA means seasonally adjusted. Periods may differ. Revised values are excluded from dated equity screens.";
    } catch {
      grid.replaceChildren();
      status.textContent="Indicator refresh unavailable. Try again later.";
    } finally {
      load.textContent="Refresh indicators";
      load.disabled=false;
    }
  });
  load.id="load-series";
  wrap.append(tn("div","MACRO / UNITED STATES","eyebrow"),tn("h2","Economic and environmental indicators"),load,filter,status,grid);
  $("global-economy").before(wrap);
  const panel=tn("details",undefined,"connected-panel");
  panel.id="provider-status";
  const info=tn("p",undefined,"val-note"), lines=tn("div");
  info.setAttribute("role","status");
  const names={
    SEC:"SEC EDGAR", CPI:"Consumer prices", BLS:"Bureau of Labor Statistics", BEA:"Bureau of Economic Analysis",
    EIA:"Energy Information Administration", Census:"US Census Bureau", DONKI:"NASA DONKI", FIRMS:"NASA FIRMS",
    UK:"Companies House", UKstream:"Companies House stream", DART:"Open DART", CDSE:"Copernicus Data Space",
    CDS:"Climate Data Store", Alpha:"Alpha Vantage", Twelve:"Twelve Data", cmc:"CoinMarketCap",
    cg:"CoinGecko", tiingo:"Tiingo", sam:"SAM.gov", GFW:"Global Fishing Watch", EPO:"European Patent Office"
  };
  const labels={sample:"Sample received", series:"Indicators published", metadata:"Metadata or connection verified",
    auth:"Authentication only",mapping:"Mapping only · key unconfirmed",limited:"Budget or quota check",
    retiring:"Retiring · offline", rights:"Permission needed",absent:"Unconfigured",schema:"Unexpected data",
    check:"Review response",network:"Connection failed"};
  let current;
  function clear() {
    current?.abort();
    lines.replaceChildren();
    info.textContent="";
  }
  const inspect=tb("Check connections",async()=>{
    clear();
    const request=current=new AbortController();
    try {
      const token=localStorage.getItem("yelsky.quote.device");
      if(!/^[a-f0-9]{64}$/.test(token)) {
        info.textContent="Enroll this browser under Market → Live price first.";
        return;
      }
      info.textContent="Checking access…";
      const res=await fetch(priceHost+"/availability",{credentials:"omit",redirect:"error",cache:"no-store",
        headers:{Authorization:"Bearer "+token},signal:AbortSignal.any([request.signal,AbortSignal.timeout(12000)])});
      if(request.signal.aborted) return;
      if(res.status===403||res.status===401) {
        info.textContent="Approval required. Open Market → Live price to enroll this browser.";
        return;
      }
      if(!res.ok) throw Error();
      const {checked,sources}=await res.json();
      if(request.signal.aborted||localStorage.getItem("yelsky.quote.device")!==token) return;
      let passed=0;
      const list=Object.entries(sources).sort(([a],[b])=>(names[a]||a).localeCompare(names[b]||b));
      for(const [name,result] of list) {
        const row=tn("div",undefined,"source-line");
        if(["sample","series","metadata"].includes(result)) passed++;
        const note=/^[345]\d{2}$/.test(result)?"HTTP "+result:labels[result]||"Review required";
        row.append(tn("strong",names[name]||name),tn("span",note));
        lines.append(row);
      }
      info.textContent=passed+" of "+list.length+" passed their listed check · "+when(checked);
    } catch {
      if(!request.signal.aborted) {lines.replaceChildren();info.textContent="Provider report unavailable.";}
    }
  });
  panel.append(tn("summary","Provider connections · owner only"),
    tn("p","These checks cover individual requests. Access to a sample does not establish a live feed or publishing rights."),
    inspect,info,lines);
  $("private-storage").append(panel);
  panel.ontoggle=()=>{if(!panel.open) clear();};
  new MutationObserver(()=>{if($("view-data").hidden){panel.open=false;clear();}})
    .observe($("view-data"),{attributes:true,attributeFilter:["hidden"]});
  window.addEventListener("pagehide",clear);
  window.addEventListener("storage",e=>{if(!e.key||e.key==="yelsky.quote.device") clear();});
}
