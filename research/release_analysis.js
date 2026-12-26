const releaseGuide={
  "Construction":"Monthly · permits and starts, thousands of units on the same annualization basis. Compare year-over-year changes.",
  "Consumer sentiment":"Monthly · index in source points. Motion is measured in points, not percent.",
  "Sector sensitivity":"Monthly · sectorReturn and marketReturn in percent. Trailing 12 consecutive observations. Exposure is descriptive.",
  "Repo market":"Daily · desk, instrument and tenor in category. rate in %, volume in USD billions. Compare consecutive supplied dates.",
  "Dealer positioning":"Weekly · desk, instrument and tenor in category. net in USD millions. Compare same weekday seven days apart.",
  "Credit cycle":"Quarterly · lendingGrowth %, spreadBp, delinquency %, all on comparable bases. Watch requires three simultaneous signs.",
  "Industrial activity":"Monthly · factoryMwh and coveredDays. Only complete calendar months enter the power use proxy.",
  "Regional wages":"Quarterly · weeklyWage in USD and employment count. Compare wages year over year.",
  "Bank health":"Quarterly · loans, noncurrent, deposits and assets in USD millions. Use bank identifier in category.",
  "Bank stress tests":"Quarterly · startingCet1 and minimumCet1 in %, same scenario, exercise, methodology and horizon in definition. Category identifies bank.",
  "Crops":"Annual · production and harvestedArea. Specify crop, quantity and area units in definition. Suppression must use null.",
  "Grid energy":"Daily · generationMwh, loadMwh, observedHours and expectedHours. Use one time zone. Incomplete days are withheld.",
  "Disaster impacts":"Daily · identify event in category. lossLow and lossHigh in USD millions, deaths as counts. Use cumulative estimates. No aggregation across events.",
  "Yield validation":"Annual · one official crop and yield unit. Use area as region, category as crop and yield as the observed quantity per harvested area. Include target year in targetYear.",
  "Energy dependence":"Annual · imports, exports and total energy supply in TJ. Net exporters can have negative dependence.",
  "Oil inventories":"Weekly · commercial crude excluding reserves and strategic stocks in thousand barrels. Use null for missing. Changes require seven days.",
  "Residential energy burden":"Annual · centsKwh, households, expenditure and income in USD for one identical population. Ratio of aggregates only.",
  "Energy intensity":"Annual · energy and sectorEnergy in TJ, population, gdp and sectorOutput in millions. Supply file basis and weighting. Intensity does not measure causal efficiency.",
  "SPS and TBT notices":"Daily · notification date as period. Use notice ID in category, kind (SPS or TBT), products, status and deadline (ISO date or null). A notice does not enact law.",
  "Yield seasons":"Supply targetYears (2–10 distinct numeric years) with official annual rows as for Yield validation. Results hold out each season and each region.",
  "Crop progress":"Use category as crop, period as observation day, seasonStart, seasonEnd, stage, cropClass, confidencePct, coveragePct, progressPct and ndvi. Optional outcomes use annual yield records. Null means missing.",
  "Farmland":"Use category as farm type, period as year, landClass, stratum, weight, valuePerAcre, rentPerAcre and uncertainty. Supply expectedStrata names per file. Use comparable aggregate weights only.",
  "Quantitative restrictions":"Daily · notification date as period. Use measure ID and line in category. Include tariffLine, measure, justification, status, start and inclusive end (dates or null). Verify status independently.",
  "Crop balance":"Set one commodity, area, unit and useBasis (Domestic or Domestic plus exports). Each marketing year needs seasonStart, seasonEnd, vintage, issued, known, source, status (Forecast, Estimate, Reported or Final), opening, production, imports, domestic, exports and ending. Use null for missing quantities.",
  "Export sales":"Set one commodity, area, destination and unit. Use seasonStart, seasonEnd, period (week ending), vintage, issued, known, source, netSales, shipped and outstanding. Net sales can include cancellations. Use null for missing quantities.",
  "JOLTS revisions":"Monthly · area, category, period, issued, known, source and six pairs [thousands, rate %] named Openings, Hires, Separations, Quits, Layoffs and Other. Adjustment SA or NSA. Use null for a withheld value.",
};

function validateYields(packet,cutoff) {
  const {number,check,latest,text}=aggregateTools;
  const target=packet.targetYear;
  check(Number.isInteger(target) && target>=1950 && target<=Number(cutoff.slice(0,4))+1,"Choose a target year through next season.");
  const rows=latest(packet.rows,cutoff,r=>{
    check(text(r.area) && text(r.category) && Number.isInteger(r.period) && r.period>=1900 &&
      r.period<=Number(r.known.slice(0,4)) && (r.yield===null || number(r.yield)&&r.yield>=0),"Check season, crop, region and official yield.");
    return [r.area,r.category,r.period];
  });
  check(new Set(rows.map(r=>r.category)).size<=1,"Use one crop.");
  // Reconstruct the training vintage independently. Later revisions must not delete old labels.
  const train=latest(packet.rows,cutoff<target+"-01-01"?cutoff:(target-1)+"-12-31",r=>[r.area,r.category,r.period])
    .filter(r=>r.period<target && r.period>=target-5 && r.yield!==null);
  const universe=[...new Set(train.map(r=>r.area))].sort();
  check(universe.length<=300,"Use at most 300 areas.");
  const errors=[];
  let inside=0;
  const output=universe.map(area=>{
    const peers=train.filter(r=>r.area!==area), values=peers.map(r=>r.yield).sort((a,b)=>a-b);
    const actual=rows.find(r=>r.area===area && r.period===target);
    const n=values.length, valid=n>=10 && new Set(peers.map(r=>r.area)).size>=3 && new Set(peers.map(r=>r.period)).size>=3;
    const quantile=p=>values[Math.ceil(n*p)-1];
    const estimate=valid?(values[Math.floor((n-1)/2)]+values[Math.floor(n/2)])/2:null;
    const error=valid && actual?.yield!=null?estimate-actual.yield:null;
    if (error!==null) {errors.push(error);if (actual.yield>=quantile(.1) && actual.yield<=quantile(.9)) inside++;}
    return [area,String(target),n,estimate,valid?quantile(.1):null,valid?quantile(.9):null,actual?.yield,error,actual?.known,actual?.source];
  });
  const n=errors.length;
  const metrics=n?"MAE "+(errors.reduce((s,v)=>s+Math.abs(v),0)/n).toFixed(3)+" · RMSE "+
    Math.sqrt(errors.reduce((s,v)=>s+v*v,0)/n).toFixed(3)+" · in peer band "+inside+"/"+n:"No matched outcomes";
  return {note:[packet.definition,"Prior five seasons · region held out · empirical peer band",metrics].join(" · "),
    headers:["Region","Season","Training n","Median forecast","P10","P90","Observed","Error","Released","Actual source"],rows:output};
}

function releaseAnalysis(packet,cutoff) {
  const {number,check,fields,latest,text,day}=aggregateTools;
  const {analysis,definition,adjustment}=packet;
  check(Object.hasOwn(releaseGuide,analysis) && text(definition) && text(adjustment),"Supply definition, seasonal adjustment and analysis.");
  if (analysis==="JOLTS revisions") return laborVintages(packet,cutoff);
  if (analysis==="Crop balance" || analysis==="Export sales") return cropTrade(packet,cutoff);
  if (analysis==="Yield validation") return validateYields(packet,cutoff);
  if (analysis==="Yield seasons") return yieldSeasons(packet,cutoff);
  if (analysis==="Crop progress") return cropProgress(packet,cutoff);
  if (analysis==="Farmland") return farmlandReview(packet,cutoff);
  const freq=releaseGuide[analysis].split(" ")[0];
  const stamp=s=>Date.parse(s)/86400000;
  function time(r) {
    const p=r.period;
    check(text(p),"Use period strings.");
    if (freq==="Monthly" && day(p+"-01") && p<r.known.slice(0,7)) return +p.slice(0,4)*12 + +p.slice(-2);
    if (freq==="Quarterly" && /^\d{4}-Q[1-4]$/.test(p)) {
      const n=+p.slice(0,4)*4 + +p.at(-1);
      if (n<=+r.known.slice(0,4)*4+Math.floor((+r.known.slice(5,7)-1)/3)) return n;
    }
    if (freq==="Annual" && /^\d{4}$/.test(p) && p<r.known.slice(0,4)) return +p;
    if (["Daily","Weekly"].includes(freq) && day(p) && p<=r.known) return stamp(p);
    throw Error("Check "+freq.toLowerCase()+" observation and release date.");
  }
  const observations=latest(packet.rows,cutoff,r=>{
    fields(r,"area category",text);
    return [r.area,r.category,time(r)];
  });
  const groups=new Map();
  for(const r of observations) {
    const key=JSON.stringify([r.area,r.category]);
    if (!groups.has(key)) groups.set(key,new Map());
    groups.get(key).set(time(r),r);
  }
  const output=[];
  const nn=v=>number(v) && v>=0;
  const natural=v=>nn(v) && Number.isSafeInteger(v);
  const ratio=(a,b)=>b>0?100*a/b:null;
  const growth=(a,b)=>b>0 && a!=null?100*(a/b-1):null;
  let columns=[];
  for (const series of groups.values()) {
    let last;
    for (const [t,r] of [...series].sort((a,b)=>a[0]-b[0])) {
      const prev=series.get(t-1),year=series.get(t-(freq==="Quarterly"?4:12));
      let values;
      switch(analysis) {
        case "Construction":
          fields(r,"starts permits",nn);
          columns=["Permits","Starts","Permits YoY %","Starts YoY %"];
          values=[r.permits,r.starts,growth(r.permits,year?.permits),growth(r.starts,year?.starts)];
          break;
        case "Consumer sentiment":
          fields(r,"index",nn);
          columns=["Index","Monthly Δ points","Annual Δ points"];
          values=[r.index,prev?r.index-prev.index:null,year?r.index-year.index:null];
          break;
        case "Sector sensitivity": {
          fields(r,"marketReturn sectorReturn",v=>number(v) && v>=-100 && v<=10000);
          const history=Array.from({length:12},(_,i)=>series.get(t-i)).filter(Boolean);
          const mean=k=>history.reduce((s,v)=>s+v[k],0)/history.length;
          const x=mean("marketReturn"),y=mean("sectorReturn");
          const variance=history.reduce((s,v)=>s+(v.marketReturn-x)**2,0);
          const cov=history.reduce((s,v)=>s+(v.marketReturn-x)*(v.sectorReturn-y),0);
          const beta=history.length===12 && variance>1e-12?cov/variance:null;
          columns=["Sector %","Market %","Months / 12","Beta","Intercept pp"];
          values=[r.sectorReturn,r.marketReturn,history.length,beta,beta===null?null:y-beta*x];
          break;
        }
        case "Repo market":
          fields(r,"rate");fields(r,"volume",nn);
          columns=["Rate %","Volume USD bn","Previous date","Δ bp","Δ USD bn"];
          values=[r.rate,r.volume,last?.period,last?(r.rate-last.rate)*100:null,last?r.volume-last.volume:null];
          break;
        case "Dealer positioning": {
          fields(r,"net");
          const base=series.get(t-7);
          columns=["Net USD m","Prior week","Δ USD m"];
          values=[r.net,base?.net,base?r.net-base.net:null];
          break;
        }
        case "Credit cycle":
          fields(r,"lendingGrowth spreadBp");fields(r,"delinquency",v=>nn(v)&&v<=100);
          columns=["Lending growth %","Spread bp","Delinquency %","Joint pressure"];
          values=[r.lendingGrowth,r.spreadBp,r.delinquency,!prev?"Missing prior quarter":
            r.lendingGrowth<0 && r.spreadBp>prev.spreadBp && r.delinquency>prev.delinquency?"Watch":"Criteria unmet"];
          break;
        case "Industrial activity": {
          fields(r,"factoryMwh",nn);fields(r,"coveredDays",natural);
          const daily=v=>v && v.coveredDays===new Date(Date.UTC(+v.period.slice(0,4),+v.period.slice(-2),0)).getUTCDate()?v.factoryMwh/v.coveredDays:null;
          columns=["Days","Factory MWh/day","Proxy YoY %"];
          values=[r.coveredDays,daily(r),growth(daily(r),daily(year))];
          break;
        }
        case "Regional wages":
          fields(r,"weeklyWage",nn);fields(r,"employment",natural);
          columns=["Weekly USD","Employment","Wage YoY %","Jobs YoY %"];
          values=[r.weeklyWage,r.employment,growth(r.weeklyWage,year?.weeklyWage),growth(r.employment,year?.employment)];
          break;
        case "Bank health":
          fields(r,"loans noncurrent deposits assets",nn);
          check(r.noncurrent<=r.loans && r.loans<=r.assets,"Check loan balances.");
          columns=["Loans","Deposits","Assets","Noncurrent / loans %","Loans / deposits %","Deposits YoY %"];
          values=[r.loans,r.deposits,r.assets,ratio(r.noncurrent,r.loans),ratio(r.loans,r.deposits),growth(r.deposits,year?.deposits)];
          break;
        case "Bank stress tests":
          fields(r,"startingCet1 minimumCet1",v=>number(v) && Math.abs(v)<=100);
          columns=["Starting CET1 %","Minimum CET1 %","Start less minimum bp"];
          values=[r.startingCet1,r.minimumCet1,(r.startingCet1-r.minimumCet1)*100];
          break;
        case "Crops":
          fields(r,"production harvestedArea",v=>v===null || nn(v));
          columns=["Production","Harvested area","Yield","Production YoY %"];
          values=[r.production,r.harvestedArea,r.production!=null && r.harvestedArea>0?r.production/r.harvestedArea:null,growth(r.production,prev?.production)];
          break;
        case "Grid energy": {
          fields(r,"generationMwh loadMwh",nn);
          check([23,24,25].includes(r.expectedHours) && natural(r.observedHours) && r.observedHours<=r.expectedHours,"Check hours and time zone.");
          const full=r.observedHours===r.expectedHours;
          columns=["Hours","Generation MWh","Load MWh","Generation less load MWh"];
          values=[r.observedHours+"/"+r.expectedHours,full?r.generationMwh:null,full?r.loadMwh:null,full?r.generationMwh-r.loadMwh:null];
          break;
        }
        case "Energy dependence":
          fields(r,"imports exports supply",nn);
          columns=["Imports TJ","Exports TJ","Supply TJ","Net imports TJ","Net imports / supply %"];
          values=[r.imports,r.exports,r.supply,r.imports-r.exports,ratio(r.imports-r.exports,r.supply)];
          break;
        case "Oil inventories": {
          fields(r,"commercial strategic",v=>v===null || nn(v));
          const base=series.get(t-7);
          columns=["Commercial kbbl","Strategic kbbl","Commercial Δ wk","Strategic Δ wk"];
          const delta=k=>r[k]!=null && base?.[k]!=null?r[k]-base[k]:null;
          values=[r.commercial,r.strategic,delta("commercial"),delta("strategic")];
          break;
        }
        case "Residential energy burden":
          fields(r,"centsKwh expenditure income",v=>v===null || nn(v));
          fields(r,"households",v=>natural(v)&&v>0);
          columns=["Cents/kWh","Households","Energy USD","Income USD","Expenditure / household","Aggregate burden %"];
          values=[r.centsKwh,r.households,r.expenditure,r.income,r.expenditure===null?null:r.expenditure/r.households,
            r.expenditure===null?null:ratio(r.expenditure,r.income)];
          break;
        case "Energy intensity":
          fields(r,"energy gdp sectorEnergy sectorOutput",v=>v===null || nn(v));
          check(r.population===null || natural(r.population),"Check population.");
          fields(packet,"basis weighting",text);
          columns=["Total TJ","GDP millions","GJ / person","TJ / GDP million","Sector TJ / output million","Basis","Weights"];
          values=[r.energy,r.gdp,r.population>0&&r.energy!=null?1000*r.energy/r.population:null,
            r.gdp>0&&r.energy!=null?r.energy/r.gdp:null,r.sectorOutput>0&&r.sectorEnergy!=null?r.sectorEnergy/r.sectorOutput:null,
            packet.basis,packet.weighting];
          break;
        case "SPS and TBT notices":
          fields(r,"products status",text);
          check(["SPS","TBT"].includes(r.kind) && (r.deadline===null || day(r.deadline)),"Check notification type and deadline.");
          columns=["Notice","Products","Reported status","Comment deadline","Deadline as of cutoff"];
          values=[r.kind,r.products,r.status,r.deadline,r.deadline===null?"Unknown":r.deadline<cutoff?"Passed":r.deadline===cutoff?"Due today":"Upcoming"];
          break;
        case "Quantitative restrictions":
          fields(r,"measure tariffLine justification status",text);
          check(/^\d{6,12}$/.test(r.tariffLine) && (r.start===null || day(r.start)) &&
            (r.end===null || (day(r.end) && r.start && r.end>=r.start)),"Check tariff line and notified dates.");
          columns=["Tariff line","Measure","Notified justification","Reported status","From","Through","Notified interval"];
          values=[r.tariffLine,r.measure,r.justification,r.status,r.start,r.end,!r.start?"Unknown":
            r.start>cutoff?"Future":r.end && r.end<cutoff?"Ended":"Within dates"];
          break;
        case "Disaster impacts":
          fields(r,"lossLow lossHigh",v=>v===null || nn(v));
          check((r.deaths===null || natural(r.deaths)) && ((r.lossLow===null && r.lossHigh===null) ||
            (r.lossLow!==null && r.lossHigh!==null && r.lossLow<=r.lossHigh)),"Check casualty counts and loss range.");
          columns=["Loss low USD m","Loss high USD m","Deaths","Prior update","Change in deaths"];
          values=[r.lossLow,r.lossHigh,r.deaths,last?.period,last?.deaths!=null && r.deaths!=null?r.deaths-last.deaths:null];
          break;
      }
      check(values.every(v=>typeof v!=="number" || Number.isFinite(v)),"Calculation exceeds numeric limits.");
      output.push([r.area,r.category,r.period,...values,r.known,r.source]);
      last=r;
    }
  }
  output.sort((a,b)=>b[2].localeCompare(a[2]) || a[0].localeCompare(b[0]));
  return {note:definition+" · "+adjustment,headers:["Area","Category","Period",...columns,"Known","Source"],rows:output};
}

if (typeof document!=="undefined" && typeof report!=="undefined") queueMicrotask(()=>
  aggregateTools.mount("release-analysis","Markets, banking, sector exposure and physical activity",releaseGuide,releaseAnalysis,
    "Supply analysis (menu label), definition (source series, units and scope), adjustment and rows. Each row needs area, category and period (YYYY, YYYY-Q1, YYYY-MM or ISO date). Yield validation uses numeric years."));

function yieldSeasons(packet,cutoff) {
  const years=packet.targetYears;
  aggregateTools.check(Array.isArray(years) && years.length>=2 && years.length<=10 &&
    new Set(years).size===years.length && years.every(y=>Number.isInteger(y) && y>=1950 && y<=2100),
    "Supply two to ten distinct seasons from 1950 through 2100.");
  const eligible=years.filter(y=>y<=Number(cutoff.slice(0,4))+1).sort((a,b)=>a-b);
  const rows=[];
  for (const targetYear of eligible) {
    const study=validateYields({...packet,targetYear},cutoff);
    const matched=study.rows.filter(r=>r[7]!=null);
    const errors=matched.map(r=>r[7]), n=errors.length;
    const mean=fn=>n?errors.reduce((s,v)=>s+fn(v),0)/n:null;
    const inside=matched.filter(r=>r[6]>=r[4] && r[6]<=r[5]).length;
    const boundary=(targetYear-1)+"-12-31";
    rows.push([String(targetYear),cutoff<boundary?cutoff:boundary,study.rows.length,n,
      mean(Math.abs),n?Math.sqrt(mean(x=>x*x)):null,mean(x=>x),n?inside+"/"+n:null,
      n?100*inside/n:null,[...new Set(matched.map(r=>r[9]))].join(" / ")||null]);
  }
  return {headers:["Season","Training cutoff","Regions","Matched","MAE","RMSE","Mean error","In P10–P90","Inside %","Outcome sources"],
    note:packet.definition+" · separate past vintages and region holdouts · peer bands are empirical · Yield validation shows individual errors",rows};
}

function cropProgress(packet,cutoff) {
  const {latest,day,check,fields,text,number}=aggregateTools;
  const obs=latest(packet.rows,cutoff,r=>{
    fields(r,"area category stage cropClass",text);
    fields(r,"period seasonStart seasonEnd",day);
    check(r.seasonStart<=r.period && r.period<=r.seasonEnd && r.period<=r.known &&
      Date.parse(r.seasonEnd)-Date.parse(r.seasonStart)<=366*86400000,"Check season bounds and publication timing.");
    fields(r,"confidencePct coveragePct progressPct",v=>v===null || (number(v) && v>=0 && v<=100));
    check(r.ndvi===null || (number(r.ndvi) && Math.abs(r.ndvi)<=1 && r.coveragePct>0),
      "NDVI needs a value from −1 to 1 and positive coverage.");
    return [r.area,r.category,r.seasonStart,r.stage,r.period];
  });
  const actual=new Map();
  if(packet.outcomes!==undefined) {
    const releases=latest(packet.outcomes,cutoff,r=>{
      check(text(r.area) && text(r.category) && Number.isInteger(r.period) && r.period>=1900 &&
        r.period<=Number(r.known.slice(0,4)) && (r.yield===null || number(r.yield) && r.yield>=0),
        "Check official yield, unit and season.");
      return [r.area,r.category,r.period];
    });
    for(const r of releases) actual.set(JSON.stringify([r.area,r.category,r.period]),r);
  }
  const prev=new Map(), seasons=new Map(), rows=[];
  for(const r of obs.sort((a,b)=>a.period.localeCompare(b.period))) {
    const season=JSON.stringify([r.area,r.category,r.seasonStart]);
    check(!seasons.has(season) || seasons.get(season)===r.seasonEnd,"Use consistent season boundaries.");
    seasons.set(season,r.seasonEnd);
    const key=JSON.stringify([season,r.stage,r.cropClass]), previous=prev.get(key);
    const change=previous && Date.parse(r.period)-Date.parse(previous.period)===7*86400000 &&
      r.progressPct!==null && previous.progressPct!==null?r.progressPct-previous.progressPct:null;
    const outcome=actual.get(JSON.stringify([r.area,r.category,Number(r.seasonEnd.slice(0,4))]));
    rows.push([r.area,r.category,r.period,r.stage,r.progressPct,change,r.cropClass,r.confidencePct,r.coveragePct,
      r.ndvi,r.seasonStart,r.seasonEnd,r.known,r.source,outcome?.yield??null,outcome?.known??null,outcome?.source??null]);
    prev.set(key,r);
  }
  const headers=["Region","Crop","Date","Stage","Progress %","7d pp","Class","Confidence %","Coverage %","NDVI","Start","End","Known","Source","Observed yield","Released","Outcome source"];
  const joined=packet.outcomes!==undefined;
  return {headers:joined?headers:headers.slice(0,-3),
    note:packet.definition+" · NDVI is a vegetation proxy · no yield inference"+
      (joined?" · supplied annual outcomes repeat by region and harvest year":""),
    rows:joined?rows:rows.map(row=>row.slice(0,-3))};
}

function farmlandReview(packet,cutoff) {
  const {latest,check,text,number,fields}=aggregateTools;
  const expected=packet.expectedStrata;
  check(Array.isArray(expected) && expected.length && expected.length<=100 && expected.every(text) &&
    new Set(expected).size===expected.length,"List each expected survey stratum once.");
  const obs=latest(packet.rows,cutoff,r=>{
    fields(r,"area category landClass stratum",text);
    check(expected.includes(r.stratum) && typeof r.period==="string" && /^\d{4}$/.test(r.period) &&
      r.period<=r.known.slice(0,4) && (r.uncertainty===null || text(r.uncertainty)),
      "Check land year, survey stratum and uncertainty.");
    fields(r,"weight valuePerAcre rentPerAcre",v=>v===null || number(v) && v>=0);
    check(r.weight===null || r.weight>0,"Survey weights must be positive or null.");
    return [r.area,r.category,r.landClass,r.period,r.stratum];
  });
  const groups=new Map();
  for(const r of obs) {
    const key=JSON.stringify([r.area,r.category,r.landClass,r.period]);
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(r);
  }
  const rows=[];
  for (const cells of groups.values()) {
    const first=cells[0], complete=cells.length===expected.length && cells.every(c=>c.weight!==null);
    const weight=complete?cells.reduce((sum,c)=>sum+c.weight,0):null;
    const average=key=>complete && cells.every(c=>c[key]!==null)?
      cells.reduce((sum,c)=>sum+c.weight*c[key],0)/weight:null;
    const value=average("valuePerAcre"), rent=average("rentPerAcre");
    const ratio=value>0 && rent!==null?100*rent/value:null;
    check([weight,value,rent,ratio].every(n=>n===null || Number.isFinite(n)),"Survey calculation out of range.");
    const label=key=>cells.map(c=>c.stratum+" · "+(c[key]??"Unknown")).join(" / ");
    rows.push([first.area,first.category,first.landClass,first.period,cells.length+"/"+expected.length,value,rent,ratio,
      weight,complete?"All weights":"Incomplete",label("uncertainty"),label("known"),label("source")]);
  }
  return {headers:["Region","Farm type","Land","Year","Strata","Value / acre","Annual rent / acre","Gross rent %","Weight","Basis","Uncertainty by stratum","Known","Source"],
    note:packet.definition+" · supplied aggregate acreage weights · gross annual rent / land value · no parcel valuation or farm balance sheet",rows};
}

// Each file describes one commodity, origin and reporting basis. Keep dated
// full versions, including the first available version of each observation.
// Selected USDA publications, transcribed at reported precision. Source
// editions are immutable here. Both 2023 weeks were read in the Dec 21 issue.
function wheatArchive(analysis) {
  return cropArchive(analysis,"Wheat");
}

function cropArchive(analysis,commodity) {
  if (!["Wheat","Corn","Soybeans"].includes(commodity)) throw Error("Unknown USDA commodity.");
  const annual=analysis==="Crop balance";
  if (!annual && analysis!=="Export sales") throw Error("Unknown USDA crop view.");
  const wasde="https://esmis.nal.usda.gov/sites/default/release-files/";
  const fas="https://apps.fas.usda.gov/";
  const wheat=commodity==="Wheat";
  function wheatEditions() {
    return annual?[
      ["WASDE 652","2024-09-12",wasde+"3t945q76s/rf5610383/t148h943n/wasde0924.pdf#page=11",[
        [2023,"Estimate",570,1812,138,1111,707,702],
        [2024,"Forecast",702,1982,105,1136,825,828]]],
      ["WASDE 677","2026-11-10",wasde+"796142/wasde1126.pdf#page=11",[
        [2024,"Reported",696,1979,150,1141,829,855],
        [2025,"Estimate",855,1989,125,1141,908,920],
        [2026,"Forecast",920,1534,145,1106,750,743]]],
      ["WASDE 678","2026-12-10",wasde+"796182/wasde1226.pdf#page=11",[
        [2024,"Reported",696,1979,150,1141,829,855],
        [2025,"Estimate",855,1989,125,1141,908,920],
        [2026,"Forecast",920,1534,150,1106,750,748]]]
    ]:[
      ["FAS 2023-12-21","2023-12-21",fas+"export-sales/Year2023/CAM%2012-14-23.pdf#page=4",[
        [2023,"2023-12-07",1490.5,289.6,6142.5],
        [2023,"2023-12-14",322.7,337.4,6127.9]]],
      ["FAS 2026-02-20","2026-02-20",fas+"export-sales/Year2026/CAM%202-12-26.pdf#page=4",[
        [2025,"2026-02-12",288,322.6,5175]]],
      ["FAS 2026-02-26","2026-02-26",fas+"export-sales/Year2026/CAM%202-19-26.pdf#page=4",[
        [2025,"2026-02-12",288,322.6,5175],
        [2025,"2026-02-19",243,540,4878]]],
      ["FAS 2026-03-05","2026-03-05",fas+"export-Sales/Year2026/CAM%202-26-26.pdf#page=4",[
        [2025,"2026-02-19",243,540,4878],
        [2025,"2026-02-26",203.1,348.9,4732.2]]],
      ["FAS 2026-03-12","2026-03-12",fas+"export-Sales/Year2026/CAM%203-5-26.pdf#page=4",[
        [2025,"2026-02-26",203.1,348.9,4732.2],
        [2025,"2026-03-05",455.4,432,4755.6]]]
    ];
  }
  function cornEditions() {
    // Net sales from the summary. Subtracting rounded transaction rows
    // would change both the February 12 and March 5 reported totals.
    return annual?[
      ["WASDE 676","2026-10-09",wasde+"796099/wasde1026.pdf#page=12",[
        [2024,"Reported",1763,14892,22,12253,2873,1551],
        [2025,"Estimate",1551,16964,31,13022,3429,2095],
        [2026,"Forecast",2095,16034,25,13005,3300,1849]]],
      ["WASDE 677","2026-11-10",wasde+"796142/wasde1126.pdf#page=12",[
        [2024,"Reported",1763,14892,22,12253,2873,1551],
        [2025,"Estimate",1551,16964,31,13022,3429,2095],
        [2026,"Forecast",2095,15893,25,12980,3275,1758]]],
      ["WASDE 678","2026-12-10",wasde+"796182/wasde1226.pdf#page=12",[
        [2024,"Reported",1763,14892,22,12253,2873,1551],
        [2025,"Estimate",1551,16964,31,13022,3429,2095],
        [2026,"Forecast",2095,15893,25,12980,3175,1858]]]
    ]:[
      ["FAS 2026-02-20","2026-02-20",fas+"export-sales/Year2026/CAM%202-12-26.pdf#page=1",[
        [2025,"2026-02-12",1469.5,1626.9,25913.4]]],
      ["FAS 2026-02-26","2026-02-26",fas+"export-sales/Year2026/CAM%202-19-26.pdf#page=1",[
        [2025,"2026-02-19",685.8,1967.4,24631.8]]],
      ["FAS 2026-03-05","2026-03-05",fas+"export-Sales/Year2026/CAM%202-26-26.pdf#page=1",[
        [2025,"2026-02-26",2022.6,1696,24958.3]]],
      ["FAS 2026-03-12","2026-03-12",fas+"export-sales/Year2026/CAM%203-5-26.pdf#page=1",[
        [2025,"2026-03-05",1503.3,1684.8,24776.8]]]
    ];
  }
  function soybeanEditions() {
    // Whole beans only. Domestic use is crush + seed + the USDA residual.
    // The oil and meal tables on p.15 use different units and crop years.
    if(annual) {
      const edition=(n,issued,path,production,crush,exports,seed,residual,ending)=>
        ["WASDE "+n,issued,wasde+path+"#page=15",[
          [2024,"Reported",342,4374,30,2445+70+14,1892,325],
          [2025,"Estimate",325,4261,22,2646+75+57,1515,315],
          [2026,"Forecast",315,production,25,crush+seed+residual,exports,ending]]];
      return [
        edition(676,"2026-10-09","796099/wasde1026.pdf",4562,2780,1695,73,39,315),
        edition(677,"2026-11-10","796142/wasde1126.pdf",4574,2780,1720,76,38,300),
        edition(678,"2026-12-10","796182/wasde1226.pdf",4574,2760,1740,76,38,300)
      ];
    }
    return [
      ["FAS 2026-03-05","2026-03-05",fas+"export-sales/Bell%20Report/Combined%20Bell%20Report%202-26-26.pdf#page=30",[
        [2025,"2026-02-26",383.5,1119.5,9880.6]]],
      ["FAS 2026-03-12","2026-03-12",fas+"export-Sales/Bell%20Report/Combined%20Bell%20Report%203-5-26.pdf#page=32",[
        [2025,"2026-03-05",456.7,995.3,9342]]]
    ];
  }
  const soy=commodity==="Soybeans";
  const editions=soy?soybeanEditions():wheat?wheatEditions():cornEditions();
  const rows=[],publications=[];
  for (const [vintage,issued,url,values] of editions) {
    const source=annual?"USDA WASDE p. "+(soy?15:wheat?11:12):
      soy?"USDA FAS · Soybeans 801 · MY1":
      wheat?"USDA FAS · All wheat transactions":"USDA FAS · Corn summary and transactions";
    publications.push({vintage,issued,url});
    for (const [year,...fields] of values) {
      const keys=annual?["status","opening","production","imports","domestic","exports","ending"]:
        ["period","netSales","shipped","outstanding"];
      rows.push({vintage,issued,known:issued,source,seasonStart:year+(wheat?"-06-01":"-09-01"),
        seasonEnd:(year+1)+(wheat?"-05-31":"-08-31"),
        ...Object.fromEntries(keys.map((key,i)=>[key,fields[i]]))});
    }
  }
  return {analysis,rows,publications,area:"US",commodity,adjustment:"Unadjusted",
    definition:annual?"USDA supply and use":"USDA FAS · current marketing year",
    ...(annual?{useBasis:"Domestic plus exports",unit:"million bushels"}:
      {destination:"All destinations",unit:"thousand metric tons"})};
}

function cropTrade(p,cutoff) {
  const {text,number,check,fields,day}=aggregateTools;
  const balance=p.analysis==="Crop balance";
  fields(p,"commodity area unit",text);
  if(balance) check(["Domestic","Domestic plus exports"].includes(p.useBasis),"Choose the reported use denominator.");
  else check(text(p.destination),"Supply one export destination.");
  check(day(cutoff) && Array.isArray(p.rows) && p.rows.length && p.rows.length<=10000,"Supply a date and 1–10,000 observations.");
  const dates=new Map(),groups=new Map();
  const qty=x=>x===null || number(x) && x>=0;
  for(const r of p.rows) {
    check(day(r?.known),"Check the knowledge date.");
    if(r.known>cutoff) continue;
    fields(r,"source vintage",text);
    fields(r,"issued seasonStart seasonEnd",day);
    check(r.issued<=r.known,"Publication cannot follow the knowledge date.");
    for(const key of ["commodity","area","unit","destination","useBasis","definition","adjustment"])
      if(Object.hasOwn(r,key)) check(r[key]===p[key],"Mixed "+key+" in one extract.");
    const start=r.seasonStart, end=r.seasonEnd;
    const days=1+(Date.parse(end)-Date.parse(start))/86400000;
    check(days>=350 && days<=380 && (!dates.has(start) || dates.get(start)===end),
      "Check annual marketing year boundaries.");
    dates.set(start,end);
    if(balance) {
      fields(r,"opening production imports domestic exports ending",qty);
      check(["Forecast","Estimate","Reported","Final"].includes(r.status),"Check forecast status.");
    } else {
      check(day(r.period) && r.period>=start && r.period<=end && r.period<=r.issued,"Check shipment week and publication.");
      fields(r,"shipped outstanding",qty);
      check(r.netSales===null || number(r.netSales),"Check net sales including cancellations.");
    }
    const key=balance?start:r.period;
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(r);
  }
  let priorEnd="";
  for(const [start,end] of [...dates].sort(([a],[b])=>a.localeCompare(b))) {
    check(start>priorEnd,"Overlapping marketing years.");
    priorEnd=end;
  }
  const rows=[],history=[];
  const changes=(current,prior,keys)=>keys.map(key=>
    prior && current[key]!==null && prior[key]!==null?current[key]-prior[key]:null);
  const ratios=r=>{
    const complete=[r.opening,r.production,r.imports,r.domestic,r.exports,r.ending].every(number);
    const supply=complete?r.opening+r.production+r.imports:null;
    const raw=complete?supply-r.domestic-r.exports-r.ending:null;
    const residual=complete && Math.abs(raw)<=8*Number.EPSILON*supply?0:raw;
    const use=p.useBasis==="Domestic"?r.domestic:
      r.domestic!==null && r.exports!==null?r.domestic+r.exports:null;
    const ratio=residual===0 && use>0?100*r.ending/use:null;
    check(ratio===null || Number.isFinite(ratio),"Ratio out of range.");
    return {residual,use,ratio};
  };
  let previous;
  for(const key of [...groups.keys()].sort()) {
    const versions=groups.get(key).sort((a,b)=>a.issued.localeCompare(b.issued));
    const first=versions[0],r=versions.at(-1);
    check(new Set(versions.map(x=>x.issued)).size===versions.length &&
      new Set(versions.map(x=>x.vintage)).size===versions.length,"Resolve duplicate release dates or vintage IDs.");
    const evidence=x=>[x.vintage,x.issued,x.known,x.source].join(" · ");
    const revision=versions.length>1?evidence(first):null;
    // Same observation only. A release can become known after its issue date.
    let prior;
    for(const item of versions) {
      const context=[key,item.vintage,item.issued,item.known,prior?.vintage??null];
      if(balance) {
        const {ratio,residual}=ratios(item);
        const priorRatio=prior?ratios(prior).ratio:null;
        history.push([...context,item.status,item.ending,residual,ratio,
          ratio!==null && priorRatio!==null?ratio-priorRatio:null,
          ...changes(item,prior,["opening","production","imports","domestic","exports","ending"]),item.source]);
      } else {
        history.push([...context,item.netSales,item.shipped,item.outstanding,
          ...changes(item,prior,["netSales","shipped","outstanding"]),item.seasonStart,item.source]);
      }
      prior=item;
    }
    if(balance) {
      const current=ratios(r),original=ratios(first);
      const delta=revision && current.ratio!==null && original.ratio!==null?current.ratio-original.ratio:null;
      rows.push([key,r.seasonEnd,r.status,r.opening,r.production,r.imports,r.domestic,r.exports,r.ending,
        current.residual,current.use,current.ratio,delta,evidence(r),revision]);
    } else {
      const matched=previous && previous.seasonStart===r.seasonStart &&
        Date.parse(key)-Date.parse(previous.period)===7*86400000;
      const gap=r.netSales!==null && r.shipped!==null?r.netSales-r.shipped:null;
      const change=matched && r.outstanding!==null && previous.outstanding!==null?r.outstanding-previous.outstanding:null;
      let unexplained=null;
      if (gap!==null && change!==null) {
        // Suppress binary subtraction noise only. Retain published rounding gaps.
        const scale=Math.max(r.outstanding,previous.outstanding,Math.abs(r.netSales),r.shipped);
        unexplained=Math.abs(change-gap)<=4*Number.EPSILON*scale?0:change-gap;
      }
      rows.push([r.seasonStart,r.seasonEnd,key,r.netSales,r.shipped,r.outstanding,gap,change,
        unexplained,evidence(r),revision,matched?evidence(previous):null]);
    }
    previous=r;
  }
  const historyView={
    headers:[balance?"Season start":"Week end","Vintage","Issued","Known","Prior vintage",
      ...(balance?["Status","Ending","Residual","Stocks / use %","Δ pp","Δ opening","Δ output",
        "Δ imports","Δ domestic","Δ exports","Δ ending"]:
        ["Net sales","Shipped","Outstanding","Δ sales","Δ shipped","Δ outstanding","Season start"]),"Source"],
    rows:history,
    note:"Changes compare consecutive eligible publications for the same "+(balance?"marketing year":"week")+
      ". A dash indicates missing data or no valid comparison."
  };
  return {historyView,headers:balance?
    ["Start","End","Status","Opening","Output","Imports","Domestic","Exports","Ending","Residual","Use","Stocks / use %","Δ pp vs first","Latest · issued / known / source","First supplied"]:
    ["Start","End","Week end","Net sales","Shipped","Outstanding","Sales − shipped","7d change","Unexplained","Latest · issued / known / source","First supplied","Prior week · issued / known / source"],
    rows,note:[p.commodity,p.area,balance?p.useBasis:p.destination,p.unit,p.definition,p.adjustment,balance?
      "Ratios require complete balanced rows and positive use. Revisions compare supplied vintages.":
      "Unexplained = change in outstanding − (net sales − shipped). No cargo inference."].join(" · ")};
}

// BLS JOLTS archived news releases, Tables 1–6, seasonally adjusted.
// Release day and number, then month, stage and five separately published
// rows in laborGroups order. Each row alternates level (000s) and rate (%)
// in table order. Keep published totals even when rounded parts differ.
const laborGroups=["Total nonfarm","Total private","Government","Federal","State and local"];
const laborMeasures=["Openings","Hires","Separations","Quits","Layoffs","Other"];

// Compare local Eastern wall times, independent of the viewer's browser zone.
// Both occurrences of the repeated autumn hour precede 10 a.m. Use the
// earlier occurrence for the exported timestamp. Reject spring clock gaps.
function laborEasternStamp(day,clock) {
  const {check}=aggregateTools;
  check(aggregateTools.day(day) && typeof clock==="string" &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock),"Choose a BLS date and Eastern hour and minute.");
  const local=day+"T"+clock;
  const time=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",hourCycle:"h23",
    hour:"2-digit",minute:"2-digit"});
  const offset=["-04:00","-05:00"].find(z=>time.format(Date.parse(local+z))===clock);
  check(offset,"Choose an existing Eastern time outside the daylight saving gap.");
  return local+offset;
}

// The selected archive covers 2026. Include completed months without an
// eligible issue. A missing month or filtered estimate must break the line.
function laborSeries(study,{measure="",unit="level",start="",end="",history=false,term=""}={}) {
  const {check}=aggregateTools;
  const months=study.months;
  check(months?.length && laborGroups.includes(study.group) && study.area==="US" &&
    (measure==="" || laborMeasures.includes(measure)) && ["level","rate"].includes(unit) &&
    typeof history==="boolean" && typeof term==="string","Check the BLS series selection.");
  if(start==="") start=months[0];
  if(end==="") end=months.at(-1);
  check(months.includes(start) && months.includes(end) && start<=end,
    "Choose a first and last completed month in chronological order.");
  const view=history?study.historyView:study;
  const search=term.toLowerCase().trim();
  const rows=view.rows.filter(r=>r[0]>=start && r[0]<=end && (!measure || r[1]===measure) &&
    r.some(v=>String(v??"").toLowerCase().includes(search)));
  // In the all-measures table show its first matching measure. Never promote
  // an older vintage when a search happens to match a preliminary row.
  const plotted=measure || rows[0]?.[1] || laborMeasures[0];
  const latest=new Map();
  for(const row of study.rows) {
    if(row[1]!==plotted || row[0]<start || row[0]>end) continue;
    check(!latest.has(row[0]),"Duplicate latest BLS estimate.");
    latest.set(row[0],row);
  }
  const rate=unit==="rate", column=rate?4:3;
  const points=months.filter(month=>month>=start && month<=end).map(month=>{
    const row=latest.get(month);
    const gap=reason=>({month,reason,value:null});
    if(!row) return gap("No eligible release in this archive");
    const index=rows.findIndex(r=>r[0]===month && r[1]===plotted && r[9]===row[9]);
    if(index<0) return gap("Latest estimate excluded by search");
    const value=row[column];
    if(value===null) return gap("Selected value unavailable");
    const source=study.sources.get(row[9]), first=study.sources.get(row[10]);
    check(Number.isFinite(value) && value>=0 && Number.isSafeInteger(rate?value*10:value) &&
      source && source.issuedAt<=study.known && (!row[10] || first && first.issuedAt<source.issuedAt),
      "Check BLS precision, release dates and source references.");
    return {month,value,index,source,first,stage:row[2],table:row[11],
      prior:row[column+4],revision:row[column+2]};
  });
  const scale=rate?"percent":"thousands", revisionUnit=rate?"percentage points":"thousands";
  const basis=plotted==="Openings"?"Last business day stock. Rate denominator is employment plus openings.":
    "Monthly flow. Rate denominator is employment.";
  return {rows,points,start,end,measure:plotted,scale,revisionUnit,basis,
    group:study.group,known:study.known,area:study.area};
}

function laborSeriesCSV(s) {
  const format=v=>v==null?null:s.scale==="percent"?v.toFixed(1):v;
  return [["Known through ET","Area","Group","Adjustment","Frequency","Start","End","Measure","Unit",
    "Month","Value","Status","Issued ET","Release ID","BLS table","Source","First value","Revision",
    "Revision unit","First issued ET","First release ID","First source","Basis"],
    ...s.points.map(p=>[s.known,s.area,s.group,"SA","Monthly",s.start,s.end,s.measure,s.scale,p.month,
      format(p.value),p.reason||p.stage,p.source?.issuedAt,p.source?.edition,p.table,p.source?.source,
      format(p.prior),p.revision,s.revisionUnit,p.first?.issuedAt,p.first?.edition,p.first?.source,s.basis])];
}

function publishedLaborReleases(group,cutoff,clock="23:59") {
  const {check,day}=aggregateTools;
  const index=laborGroups.indexOf(group),known=laborEasternStamp(cutoff,clock);
  check(index>=0 && day(cutoff),"Choose a BLS group and valid cutoff.");
  const releases=[
    ["2026-03-13","USDL-26-0439",
      ["2026-01","Preliminary",
        [6946,4.2,5294,3.3,5105,3.2,3137,2.0,1631,1.0,337,0.2],
        [6198,4.4,4976,3.7,4773,3.5,2955,2.2,1558,1.2,260,0.2],
        [748,3.1,318,1.4,333,1.4,182,0.8,73,0.3,77,0.3],
        [95,3.4,28,1.0,48,1.8,19,0.7,8,0.3,21,0.8],
        [653,3.1,290,1.4,285,1.4,163,0.8,66,0.3,56,0.3]]],
    ["2026-03-31","USDL-26-0579",
      ["2026-02","Preliminary",
        [6882,4.2,4849,3.1,4971,3.1,2974,1.9,1721,1.1,277,0.2],
        [6181,4.4,4523,3.3,4657,3.4,2795,2.1,1653,1.2,210,0.2],
        [701,2.9,326,1.4,315,1.3,179,0.8,69,0.3,67,0.3],
        [89,3.2,25,0.9,31,1.2,14,0.5,3,0.1,14,0.5],
        [612,2.9,301,1.5,283,1.4,165,0.8,66,0.3,53,0.3]],
      ["2026-01","Revised",
        [7240,4.4,5347,3.4,5144,3.2,3131,2.0,1660,1.0,352,0.2],
        [6488,4.6,5026,3.7,4820,3.6,2952,2.2,1591,1.2,277,0.2],
        [752,3.1,321,1.4,324,1.4,178,0.8,70,0.3,76,0.3],
        [92,3.3,28,1.0,47,1.7,20,0.7,6,0.2,21,0.8],
        [660,3.1,293,1.4,277,1.3,159,0.8,63,0.3,55,0.3]]],
    ["2026-05-05","USDL-26-0683",
      ["2026-03","Preliminary",
        [6866,4.1,5554,3.5,5378,3.4,3171,2.0,1867,1.2,339,0.2],
        [6143,4.3,5236,3.9,5065,3.7,2997,2.2,1794,1.3,274,0.2],
        [723,3.0,318,1.4,312,1.3,174,0.7,73,0.3,65,0.3],
        [76,2.8,19,0.7,35,1.3,17,0.6,6,0.2,12,0.5],
        [647,3.0,298,1.4,278,1.3,158,0.8,67,0.3,53,0.3]],
      ["2026-02","Revised",
        [6922,4.2,4899,3.1,5022,3.2,3046,1.9,1714,1.1,263,0.2],
        [6197,4.4,4567,3.4,4697,3.5,2867,2.1,1637,1.2,193,0.1],
        [725,3.0,332,1.4,325,1.4,179,0.8,77,0.3,70,0.3],
        [92,3.3,26,1.0,34,1.3,15,0.5,6,0.2,14,0.5],
        [633,3.0,306,1.5,291,1.4,164,0.8,71,0.3,56,0.3]]],
    ["2026-06-02","USDL-26-0783",
      ["2026-04","Preliminary",
        [7618,4.6,5116,3.2,4978,3.1,2977,1.9,1692,1.1,310,0.2],
        [6841,4.8,4794,3.5,4652,3.4,2782,2.1,1617,1.2,253,0.2],
        [777,3.2,322,1.4,326,1.4,195,0.8,74,0.3,57,0.2],
        [95,3.4,23,0.9,32,1.2,15,0.6,6,0.2,12,0.5],
        [682,3.2,299,1.4,294,1.4,180,0.9,69,0.3,45,0.2]],
      ["2026-03","Revised",
        [6887,4.2,5535,3.5,5377,3.4,3160,2.0,1884,1.2,333,0.2],
        [6157,4.4,5217,3.9,5065,3.7,2986,2.2,1811,1.3,269,0.2],
        [730,3.0,317,1.4,312,1.3,174,0.7,74,0.3,64,0.3],
        [78,2.8,21,0.8,35,1.3,17,0.6,6,0.2,12,0.5],
        [652,3.1,296,1.4,277,1.3,158,0.8,68,0.3,52,0.3]]],
    ["2026-06-30","USDL-26-1123",
      ["2026-05","Preliminary",
        [7594,4.6,5170,3.3,5101,3.2,3065,1.9,1708,1.1,328,0.2],
        [6794,4.8,4811,3.5,4777,3.5,2882,2.1,1623,1.2,272,0.2],
        [800,3.3,359,1.5,324,1.4,183,0.8,85,0.4,57,0.2],
        [83,3.0,36,1.3,34,1.3,19,0.7,5,0.2,10,0.4],
        [717,3.3,323,1.6,290,1.4,164,0.8,80,0.4,47,0.2]],
      ["2026-04","Revised",
        [7585,4.6,5215,3.3,5038,3.2,3043,1.9,1667,1.0,328,0.2],
        [6792,4.8,4888,3.6,4715,3.5,2845,2.1,1596,1.2,274,0.2],
        [793,3.3,327,1.4,323,1.4,198,0.8,71,0.3,55,0.2],
        [97,3.5,25,0.9,32,1.2,15,0.6,6,0.2,12,0.4],
        [697,3.3,302,1.5,291,1.4,183,0.9,65,0.3,43,0.2]]],
    ["2026-08-04","USDL-26-1289",
      ["2026-06","Preliminary",
        [7359,4.4,5348,3.4,5351,3.4,3232,2.0,1766,1.1,353,0.2],
        [6536,4.6,5027,3.7,5022,3.7,3046,2.2,1681,1.2,294,0.2],
        [823,3.4,322,1.4,329,1.4,186,0.8,85,0.4,59,0.3],
        [139,4.9,28,1.0,28,1.0,12,0.5,6,0.2,10,0.4],
        [684,3.2,294,1.4,301,1.5,174,0.8,79,0.4,49,0.2]],
      ["2026-05","Revised",
        [7537,4.5,5252,3.3,5260,3.3,3153,2.0,1761,1.1,346,0.2],
        [6723,4.7,4909,3.6,4930,3.6,2969,2.2,1676,1.2,285,0.2],
        [813,3.4,343,1.5,331,1.4,184,0.8,85,0.4,62,0.3],
        [100,3.6,34,1.3,31,1.2,16,0.6,5,0.2,10,0.4],
        [713,3.3,309,1.5,300,1.4,168,0.8,80,0.4,52,0.2]]],
    ["2026-09-01","USDL-26-1432",
      ["2026-07","Preliminary",
        [7271,4.4,5054,3.2,5072,3.2,3056,1.9,1666,1.0,350,0.2],
        [6461,4.5,4758,3.5,4731,3.5,2866,2.1,1582,1.2,283,0.2],
        [810,3.4,296,1.3,341,1.5,190,0.8,84,0.4,67,0.3],
        [108,3.9,26,1.0,31,1.1,14,0.5,7,0.2,10,0.4],
        [702,3.3,270,1.3,311,1.5,176,0.9,78,0.4,57,0.3]],
      ["2026-06","Revised",
        [7182,4.3,5332,3.4,5337,3.4,3213,2.0,1785,1.1,340,0.2],
        [6420,4.5,5016,3.7,5002,3.7,3022,2.2,1700,1.3,279,0.2],
        [762,3.2,316,1.4,336,1.4,190,0.8,84,0.4,61,0.3],
        [110,3.9,28,1.0,30,1.1,13,0.5,6,0.2,10,0.4],
        [652,3.1,288,1.4,306,1.5,177,0.9,78,0.4,51,0.2]]],
    ["2026-09-29","USDL-26-1547",
      ["2026-08","Preliminary",
        [7079,4.3,5192,3.3,5070,3.2,3066,1.9,1641,1.0,363,0.2],
        [6348,4.5,4846,3.6,4761,3.5,2895,2.1,1567,1.2,300,0.2],
        [731,3.0,346,1.5,309,1.3,172,0.7,74,0.3,63,0.3],
        [113,4.0,26,1.0,32,1.2,15,0.5,7,0.2,10,0.4],
        [618,2.9,320,1.6,277,1.3,157,0.8,67,0.3,53,0.3]],
      ["2026-07","Revised",
        [7335,4.4,5146,3.2,5128,3.2,3089,1.9,1702,1.1,337,0.2],
        [6562,4.6,4847,3.6,4785,3.5,2893,2.1,1617,1.2,274,0.2],
        [773,3.2,299,1.3,343,1.5,195,0.8,85,0.4,63,0.3],
        [97,3.5,25,0.9,32,1.2,14,0.5,7,0.2,11,0.4],
        [676,3.2,274,1.3,312,1.5,181,0.9,79,0.4,52,0.3]]],
    ["2026-11-03","USDL-26-1630",
      ["2026-09","Preliminary",
        [7523,4.5,5402,3.4,5319,3.3,3365,2.1,1641,1.0,313,0.2],
        [6644,4.7,5078,3.7,4997,3.7,3187,2.3,1559,1.1,250,0.2],
        [880,3.6,324,1.4,322,1.4,178,0.8,82,0.4,62,0.3],
        [104,3.7,28,1.0,31,1.1,16,0.6,5,0.2,10,0.4],
        [776,3.6,297,1.4,292,1.4,162,0.8,78,0.4,52,0.3]],
      ["2026-08","Revised",
        [7190,4.3,5271,3.3,5175,3.3,3044,1.9,1768,1.1,363,0.2],
        [6408,4.5,4923,3.6,4871,3.6,2876,2.1,1693,1.2,302,0.2],
        [782,3.2,348,1.5,304,1.3,168,0.7,75,0.3,61,0.3],
        [114,4.1,28,1.0,32,1.2,16,0.6,7,0.2,10,0.4],
        [668,3.1,320,1.6,272,1.3,153,0.7,68,0.3,51,0.2]]],
    ["2026-12-01","USDL-26-1744",
      ["2026-10","Preliminary",
        [7739,4.6,5365,3.4,5202,3.3,3300,2.1,1567,1.0,334,0.2],
        [6875,4.8,5028,3.7,4853,3.6,3119,2.3,1467,1.1,267,0.2],
        [864,3.6,338,1.4,349,1.5,181,0.8,100,0.4,67,0.3],
        [125,4.5,31,1.1,31,1.2,15,0.6,5,0.2,11,0.4],
        [739,3.5,307,1.5,317,1.5,166,0.8,95,0.5,56,0.3]],
      ["2026-09","Revised",
        [7525,4.5,5469,3.4,5400,3.4,3434,2.2,1657,1.0,308,0.2],
        [6653,4.7,5156,3.8,5087,3.7,3267,2.4,1573,1.2,246,0.2],
        [871,3.6,314,1.3,313,1.3,167,0.7,84,0.4,62,0.3],
        [97,3.5,28,1.0,32,1.2,16,0.6,5,0.2,11,0.4],
        [775,3.6,286,1.4,281,1.4,151,0.7,79,0.4,51,0.2]]]
  ];
  const rows=[],sources=new Map();
  for (const [issued,edition,...months] of releases) {
    if (issued>cutoff || issued===cutoff && clock<"10:00") continue;
    const stamp=issued.slice(5,7)+issued.slice(8)+issued.slice(0,4);
    const source="https://www.bls.gov/news.release/archives/jolts_"+stamp+".htm";
    sources.set(issued,{edition,source,issuedAt:laborEasternStamp(issued,"10:00")});
    for (const [period,stage,...groups] of months) {
      const values=groups[index];
      check(groups.length===laborGroups.length && values.length===12 &&
        values.every((value,i)=>Number.isSafeInteger(i%2?value*10:value)),"Check BLS table precision.");
      const row={period,stage,issued,known:issued,source,area:"US",category:group};
      laborMeasures.forEach((measure,i)=>{row[measure]=values.slice(2*i,2*i+2);});
      rows.push(row);
    }
  }
  if (!rows.length) return {headers:[],rows:[],sources,known,note:"No archived BLS release was published by this cutoff."};
  const months=Array.from({length:12},(_,i)=>"2026-"+String(i+1).padStart(2,"0"))
    .filter(month=>month<cutoff.slice(0,7));
  const study=laborVintages({rows,adjustment:"SA",definition:"US · "+group},cutoff,true);
  const headers=study.headers;
  const citation=issued=>{
    const r=sources.get(issued);
    return [r?.edition??null,r?.source??null];
  };
  function csv(selected) {
    return [["Known through","Area","Group","Adjustment",...headers,"Release ID","Source","First release ID","First source",
      "Known through ET","Issued ET","First issued ET"],
      ...selected.map(r=>[cutoff,"US",group,"SA",...r,...citation(r[9]),...citation(r[10]),
        known,sources.get(r[9]).issuedAt,sources.get(r[10])?.issuedAt])];
  }
  return {...study,sources,csv,months,known,area:"US",group};
}

// Preserve each released stock/flow series and its published rate independently.
// The sum of rounded separation components can differ from the reported total.
function laborVintages(packet,cutoff,published=false) {
  const {check,text,day,number}=aggregateTools;
  check(day(cutoff) && ["SA","NSA"].includes(packet.adjustment) && Array.isArray(packet.rows) &&
    packet.rows.length && packet.rows.length<=10000,"Supply SA or NSA and 1–10,000 labor releases.");
  const groups=new Map();
  for(const r of packet.rows) {
    check(day(r?.known),"Check labor receipt date.");
    if(r.known>cutoff) continue;
    check(text(r.area) && text(r.category) && text(r.source) && text(r.period) && day(r.period+"-01") &&
      day(r.issued) && r.period<r.issued.slice(0,7) && r.issued<=r.known &&
      (r.adjustment===undefined || r.adjustment===packet.adjustment),"Check labor scope, completed month, adjustment and release.");
    for(const m of laborMeasures) {
      const v=r[m];
      check(Array.isArray(v) && v.length===2 && v.every(n=>n===null || number(n) && n>=0) &&
        (m!=="Openings" || v[1]===null || v[1]<=100),"Supply "+m+" as [level in thousands, published percent] or use null for missing fields.");
    }
    const key=JSON.stringify([r.period,r.area,r.category]);
    const versions=groups.get(key)??new Map();
    check(!versions.has(r.issued),"Duplicate release for this month and group.");
    versions.set(r.issued,r);
    groups.set(key,versions);
  }
  const rows=[],history=[];
  for(const group of groups.values()) {
    const versions=[...group.values()].sort((a,b)=>a.issued.localeCompare(b.issued));
    const now=versions.at(-1), first=versions[0];
    const diff=(m,k)=>now===first || first[m][k]===null || now[m][k]===null?null:
      Number((now[m][k]-first[m][k]).toFixed(8));
    for(const [i,m] of laborMeasures.entries()) {
      if (published) {
        const line=(r,prior)=>[r.period,m,r.stage,...r[m],prior?diff(m,0):null,prior?diff(m,1):null,
          prior?prior[m][0]:null,prior?prior[m][1]:null,r.issued,prior?.issued??null,"Table "+(i+1)];
        const latest=line(now,now===first?null:first);
        rows.push(latest);
        history.push(latest);
        if (now!==first) history.push(line(first,null));
        continue;
      }
      rows.push([now.period,now.area,now.category,m,now[m][0],now[m][1],diff(m,0),diff(m,1),
        now.issued,now.known,now.source,first===now?null:first.issued,first===now?null:first.known,
        first===now?null:first.source]);
    }
  }
  rows.sort((a,b)=>b[0].localeCompare(a[0]));
  if (published) {
    const headers=["Month","Measure","Status","Level (000s)","Rate %","Δ level (000s)","Δ rate (pp)",
      "First level (000s)","First rate %","Issued","First issued","BLS table"];
    history.sort((a,b)=>b[0].localeCompare(a[0]));
    return {headers,rows,historyView:{headers,rows:history,note:"Preliminary and revised observations shown separately."},
      note:"BLS JOLTS archive · "+packet.definition+" · Seasonally adjusted. "+
        "Revisions compare each month’s first estimate with the next bulletin. A dash means no comparison. "+
        "Openings are measured on the last business day. Hires and separations are monthly flows. "+
        "Rates are published percentages. Changes are in thousands and percentage points (pp)."};
  }
  return {headers:["Month","Area","Group","Measure","Level (000s)","Rate %","Δ level (000s)","Δ rate (pp)",
    "Issued","Known","Source","First issued","First known","First source"],rows,
    note:"JOLTS · "+packet.definition+" · "+packet.adjustment+
      " · Changes vs earliest supplied release of the same month. Openings are a last-business-day stock. Other measures are monthly flows. Published rates use their own denominators."};
}

// Use the same public GDP page, date checks and 19 economies as Country cycles.
// Keep this separate from personal uploads and the private forecast review.
function growthHistory(pages, cutoff) {
  const series = "NY.GDP.MKTP.KD.ZG";
  if (!Array.isArray(pages) || pages.length > 10 || typeof cutoff !== "string")
    throw Error("Invalid World Bank snapshot.");
  const selected = pages.filter(page => Array.isArray(page?.[1]) &&
    page[1].some(row => row?.indicator?.id === series));
  if (selected.length !== 1 || selected[0][1][0]?.indicator?.id !== series)
    throw Error("Expected one complete real GDP growth series.");
  const end = Number(cutoff.slice(0,4)) - 1;
  const cycle = countryCycle(selected,end,cutoff);
  const [meta,rows] = selected[0];
  const economies = new Map(cycle.rows.map(r => [r.code,new Map()]));
  for (const row of rows) {
    if (economies.has(row.countryiso3code)) {
      if (row.value !== null && row.value < -100) throw Error("Invalid real GDP growth.");
      economies.get(row.countryiso3code).set(Number(row.date),row.value);
    }
  }
  return {economies,end,cutoff,updated:meta.lastupdated,series};
}

// Preserve the sign of the published decimal sum near zero. A residual from
// adding binary floats can otherwise turn a flat estimate into a contraction.
function annualGrowthMean(values) {
  const parts = values.map(n => {
    const [digits,exp="0"] = String(n).split("e");
    return [BigInt(digits.replace(".","")),Number(exp)-(digits.split(".")[1]?.length || 0)];
  });
  const scale = Math.min(...parts.map(([,power])=>power));
  const sum = parts.reduce((total,[n,power])=>total+n*10n**BigInt(power-scale),0n);
  return Number(String(sum)+"e"+scale) / values.length;
}

function growthScore(history, code, span) {
  if (![3,5].includes(span) || !history.economies.has(code))
    throw Error("Choose a covered economy and a three- or five-year mean.");
  const {end,cutoff,updated,series} = history;
  const observations = history.economies.get(code);
  const value = year => observations.get(year) ?? null;
  const first = end - 9;
  const rows = [];
  // Each estimate sees only the preceding calendar years in this ten-year
  // observation window. A missing year never shifts the training window.
  for (let year = first; year <= end + 1; year++) {
    const actual = year <= end ? value(year) : null;
    const prior = year > first ? value(year-1) : null;
    const start = year - span;
    const training = start < first ? [] : Array.from({length:span},(_,i)=>value(start+i));
    const mean = training.length && training.every(Number.isFinite)
      ? annualGrowthMean(training) : null;
    const state = year > end ? "Projection" : actual === null
      ? (observations.has(year) ? "Unreported" : "Absent")
      : actual < 0 ? "Contraction" : actual === 0 ? "Flat" : "Growth";
    const paired = actual !== null && mean !== null;
    rows.push({year,actual,state,prior,mean,
      meanError:paired ? actual-mean : null, priorError:paired ? actual-prior : null});
  }
  const scored = rows.filter(r => r.meanError !== null);
  function metrics(key) {
    const errors = scored.map(r => r[key+"Error"]);
    if (!errors.length) return null;
    const average = f => errors.reduce((sum,e)=>sum+f(e),0)/errors.length;
    return {mae:average(Math.abs),rmse:Math.sqrt(average(e=>e*e)),bias:average(e=>e),
      missedContractions:scored.filter(r=>r.actual<0 && r[key]>=0).length,
      falseContractions:scored.filter(r=>r.actual>=0 && r[key]<0).length};
  }
  return {method:"annual-gdp-v1",code,span,first,end,cutoff,updated,series,
    source:"https://data.worldbank.org/indicator/"+series,
    basis:"World Bank WDI latest revised annual real GDP growth (%). No historical release vintages.",
    rule:"One-year baseline from preceding consecutive years. Errors = actual minus estimate (pp). Both methods scored only on complete pairs. Contraction = growth below zero.",
    pairedYears:scored.length,contractions:scored.filter(r=>r.actual<0).length,
    mean:metrics("mean"),prior:metrics("prior"),rows};
}

function initGrowthForecast() {
  const macro = $("global-economy").closest(".macro-workspace");
  if (!macro) return;
  const panel = tn("details",undefined,"health-section");
  panel.id = "growth-forecast";
  panel.style.gridColumn = "1 / -1";
  const controls = tn("div",undefined,"monitor-controls"), output = tn("div");
  const country = tn("select"), windowSize = tn("select"), status = tn("span");
  status.setAttribute("role","status");
  const economy = tn("label","Economy "), mean = tn("label","Trailing mean ");
  economy.append(country);
  mean.append(windowSize);
  for (const n of [3,5]) windowSize.add(new Option(n+" years",n));
  const reload = tb("Reload WDI",load);
  controls.append(economy,mean,reload,status);
  panel.append(tn("summary","Real GDP growth · annual forecast baseline and historical errors"),
    controls,output);
  macro.prepend(panel);
  let history = null;
  function table(label, headers, rows) {
    const wrap = terminalTable(headers, rows);
    wrap.querySelector("table").setAttribute("aria-label",label);
    for (const cell of wrap.querySelectorAll("td,th")) {
      if (cell.cellIndex && headers[cell.cellIndex] !== "Annual state") cell.style.textAlign = "right";
    }
    return wrap;
  }
  function render() {
    output.replaceChildren();
    if (!history) return;
    const study = growthScore(history,country.value,Number(windowSize.value));
    const forecast = study.rows.at(-1);
    const number = n => n === null ? "—" : n !== 0 && Math.abs(n)<0.005
      ? n.toExponential(2) : n.toFixed(2);
    const name = study.span+"Y mean";
    status.textContent = forecast.year+" baseline · "+(forecast.mean===null ?
      "Unavailable due to gaps" : number(forecast.mean)+"%")+" · "+study.pairedYears+
      " paired years · Contractions in sample "+study.contractions;
    const audit = tb("Export review JSON",()=>saveDownload(JSON.stringify(study,null,2),
      "wdi-growth-"+study.code+"-"+study.span+"y-"+study.cutoff+".json","application/json"));
    const source = tn("p",undefined,"val-note");
    source.append(connectedLink("World Bank WDI · "+study.series+" ↗",study.source),
      " · Source update "+study.updated+" · Report "+study.cutoff+
      " · Latest revisions only. Historical estimates use revised data and cannot reconstruct historical releases.");
    output.append(source,tn("p","Each estimate uses only preceding consecutive years. Errors in percentage points (pp) equal observed growth minus estimate. A missing input withholds the mean. Both scores use identical years.","val-note"));
    if (study.pairedYears) {
      const metrics = ([label,m]) => [label,number(m.mae),number(m.rmse),number(m.bias),
        m.missedContractions,m.falseContractions];
      output.append(table("Paired historical scores",["Method","MAE (pp)","RMSE (pp)","Mean error (pp)","Missed contractions","False contractions"],
        [[name,study.mean],["Prior year",study.prior]].map(metrics)));
    } else output.append(tn("p","No complete estimate and observation pairs."));
    output.append(table("Annual GDP estimates and errors",["Year","Real GDP growth %","Annual state",name+" %","Prior year %",name+" error (pp)","Prior error (pp)"],
      study.rows.slice().reverse().map(r=>[r.year,number(r.actual),r.state,number(r.mean),number(r.prior),
        number(r.meanError),number(r.priorError)])),
      tn("p","Contraction means annual growth below zero. This baseline cannot date or predict official recessions. Dashes indicate unavailable or unscored values.","val-note"),audit);
  }
  async function load() {
    if (reload.disabled) return;
    country.disabled = windowSize.disabled = reload.disabled = true;
    history = null;
    output.replaceChildren();
    status.textContent = "Reading published GDP growth…";
    try {
      const response = await fetch("./world-indicators.json",{mode:"same-origin",credentials:"omit",
        referrerPolicy:"no-referrer",redirect:"error",signal:AbortSignal.timeout(30000)});
      if (!response.ok || !response.headers.get("Content-Type")?.startsWith("application/json"))
        throw Error();
      const body = await response.text();
      if (body.length > 10000000) throw Error();
      history = growthHistory(JSON.parse(body),report.as_of);
      const code = country.value || "USA";
      country.replaceChildren(...[...history.economies.keys()].sort().map(c=>new Option(c,c)));
      country.value = code;
      render();
    } catch {
      history = null;
      output.replaceChildren();
      status.textContent = "No valid GDP snapshot through "+report.as_of+". Reload WDI to retry.";
    } finally {
      reload.disabled = false;
      country.disabled = windowSize.disabled = !history;
    }
  }
  country.onchange = windowSize.onchange = render;
  panel.ontoggle = () => { if (panel.open && !history) load(); };
}

if (typeof document !== "undefined") queueMicrotask(initGrowthForecast);

// Federal Reserve Table 6. Keep each severely adverse exercise and its
// published aggregate intact. The 2025 table includes September revisions.
function fedBankStress(editions,cutoff,through,exercise,hurdle) {
  const {day,check,text}=aggregateTools;
  check(day(cutoff)&&day(through)&&through<=cutoff,"Choose a valid date through the report cutoff.");
  check(Number.isFinite(hurdle)&&hurdle>=0&&hurdle<=100&&Math.round(hurdle*100)/100===hurdle,
    "Use a CET1 threshold from 0 to 100 percent with at most two decimal places.");
  check(Array.isArray(editions)&&editions.length<=2,"Check the Federal Reserve archive.");
  const years=new Set(), available=[];
  for(const item of editions) {
    check(item && [2025,2026].includes(item.year) && !years.has(item.year),"Invalid or duplicate stress exercise.");
    const {year,issued,known,source,scenario,start,from,end,columns,banks,aggregate}=item;
    years.add(year);
    const revised=year===2025, count=revised?22:32;
    const url="https://www.federalreserve.gov/publications/files/"+year+"-dfast-results-";
    check(issued===(revised?"2025-06-27":"2026-06-24") && known===(revised?"2025-09-30":"2026-06-24") &&
      source===url+(revised?"20250627.pdf#page=24":"20260624.pdf#page=20") &&
      start===(year-1)+"-Q4" && from===year+"-Q1" && end===(year+2)+"-Q1" && scenario==="Severely adverse",
      "Check the exercise, publication, horizon and scenario.");
    if(known>through) continue;
    check(JSON.stringify(columns)===JSON.stringify(["Bank","Actual CET1 %","Projected ending CET1 %","Projected minimum CET1 %"]) &&
      Array.isArray(banks)&&banks.length===count && aggregate?.[0]===count+" banks",
      "Check the bank count and CET1 columns.");
    const names=new Set();
    for(const row of [aggregate,...banks]) {
      check(Array.isArray(row) && row.length===4 && text(row[0]) && !names.has(row[0]) &&
        row.slice(1).every(n=>Number.isFinite(n)&&Math.abs(n)<=100&&Math.round(n*10)/10===n) &&
        row[3]<=row[2],"Check duplicate institutions and published capital ratios.");
      names.add(row[0]);
    }
    available.push(item);
  }
  available.sort((a,b)=>b.year-a.year);
  check(available.length,"No packaged exercise had been released in this edition by that date.");
  const edition=exercise===null?available[0]:available.find(e=>e.year===exercise);
  check(edition,"The selected exercise is outside this cutoff.");
  const measure=([name,start,ending,minimum])=>({
    name,start,ending,minimum,
    decline:Math.round(100*start)-Math.round(100*minimum),
    base:Math.round(100*minimum)-450,
    margin:Math.round(100*minimum)-Math.round(100*hurdle)
  });
  const banks=edition.banks.map(measure).sort((a,b)=>a.minimum-b.minimum||a.name.localeCompare(b.name));
  return {years:available.map(e=>e.year),edition,banks,aggregate:measure(edition.aggregate),hurdle,through};
}

function fedBankCSV(study,selection) {
  const {edition:e,hurdle,through,banks,aggregate}=study;
  const subset=banks.filter(r=>!selection||r.name===selection);
  if(!subset.length) throw Error("Select a bank from the displayed exercise.");
  return [["exercise","issued","edition_known","released_through","scenario","actual_period","projected_from","projected_through",
    "scope","bank","actual_cet1_pct","projected_ending_pct","projected_minimum_pct","actual_less_minimum_bp","margin_vs_4.5_pct_bp",
    "selected_threshold_pct","margin_vs_selection_bp","source_table_6"],
    ...[aggregate,...subset].map(r=>[e.year,e.issued,e.known,through,e.scenario,e.start,e.from,e.end,
      r===aggregate?"Published aggregate":"Institution",r.name,r.start,r.ending,r.minimum,r.decline,r.base,hurdle,r.margin,e.source])];
}

function initBankStress() {
  const host=$("release-analysis");
  if(!host || !report.bank_stress?.length) return;
  const box=tn("details",undefined,"health-section"), tools=tn("div",undefined,"monitor-controls");
  box.id="bank-stress-history";box.style.gridColumn="1 / -1";box.style.minWidth="0";
  const field=(name,type)=>{
    const label=tn("label",name+" "),el=tn(type?"input":"select");
    if(type) el.type=type;
    el.setAttribute("aria-label",name);label.append(el);tools.append(label);return el;
  };
  const day=field("Fed editions through","date"),year=field("Stress exercise"),bank=field("Stress institution");
  const target=field("CET1 threshold (%)","number"), status=tn("p","","val-note"), output=tn("div");
  day.value=day.max=report.as_of;
  target.min="0";target.max="100";target.step="0.01";target.value="4.5";
  status.setAttribute("role","status");
  const fmt=v=>v.toFixed(1)+"%",bp=v=>(v>0?"+":"")+v;
  function update(reset) {
    output.replaceChildren();status.textContent="";
    if(reset==="date") year.replaceChildren();
    if(reset) bank.replaceChildren();
    try {
      const study=fedBankStress(report.bank_stress,report.as_of,day.value,year.value?Number(year.value):null,target.valueAsNumber);
      const {edition:e,banks,aggregate,hurdle}=study;
      if(!year.options.length) for(const y of study.years) year.add(new Option(String(y),String(y)));
      if(!bank.options.length) {
        bank.add(new Option("All institutions",""));
        for(const name of banks.map(r=>r.name).sort()) bank.add(new Option(name,name));
      }
      const csv=fedBankCSV(study,bank.value);
      const subset=banks.filter(r=>!bank.value||r.name===bank.value);
      const source=tn("a","Federal Reserve · Table 6 ↗");
      source.href=e.source;source.target="_blank";source.rel="noopener noreferrer";
      status.textContent=e.scenario+" · Actual "+e.start+" · Projected "+e.from+" through "+e.end+
        " · Published "+e.issued+(e.known!==e.issued?" · Revised "+e.known:"")+
        " · "+subset.filter(r=>r.margin<0).length+" of "+subset.length+" shown institutions below "+hurdle.toFixed(2)+"%";
      output.append(source,tb("Export stress comparison",()=>terminalCSV(csv,"fed-cet1-"+e.year+"-"+study.through+".csv")),
        terminalTable(["Bank","Actual CET1","Projected ending","Projected minimum","Start − min (bp)","Min − 4.5% (bp)","Min − "+hurdle.toFixed(2)+"% (bp)"],
          [aggregate,...subset].map(r=>[r.name,fmt(r.start),fmt(r.ending),fmt(r.minimum),bp(r.decline),bp(r.base),bp(r.margin)])));
    } catch(error){status.textContent=error.message;}
  }
  day.oninput=()=>update("date");
  year.onchange=()=>update("year");
  bank.onchange=target.oninput=()=>update();
  tools.append(tb("Reset threshold",()=>{target.value="4.5";update();}));
  box.append(tn("summary","Federal Reserve · supervisory bank stress tests"),tools,status,
    tn("p","Common equity tier 1 as a share of risk-weighted assets. Hypothetical nine-quarter path using supervisory capital actions. Minimum excludes the starting quarter and may exceed the starting ratio. The first row is the Fed aggregate. Differences use rounded Table 6 ratios.","val-note"),
    tn("p","The 4.5% reference excludes buffers and surcharges. Changing the threshold compares margins in basis points. It leaves the published projections unchanged. Institution-specific regulatory compliance cannot be inferred.","val-note"),output);
  host.before(box);update("date");
}
if(typeof document!=="undefined" && typeof report!=="undefined") queueMicrotask(initBankStress);

// FDIC QBP condition data in USD millions, with each published vintage
// isolated. FRED labels quarterly levels by the first month of the quarter.
function publicBankCredit(editions,cutoff,through,vintage=null) {
  const {check,day}=aggregateTools;
  check(day(through)&&day(cutoff)&&through<=cutoff,"Choose a credit release date through the report cutoff.");
  check(Array.isArray(editions)&&editions.length<=4,"Invalid credit archive.");
  const dates={"FDIC Table II-A":"2026-05-27",SLOOS:"2026-11-02","FDIC QBP":"2026-11-24","H.15":"2026-12-01"};
  const codes={
    "FDIC QBP":"QBPBSNUMINST QBPBSTAS QBPBSTASTLN QBPBSTASTLNLESSRES QBPBSTLKDP QBPBSTLKDPDOFFDP QBPBSTLKFHLB QBPBSTLKTEQK QBPBSLN30889 QBPBSLN90 QBPBSLNNAC QBPLNTLNNCUR QBPLNTLNNTCGOFFR QBPLNTLN3089DUR",
    SLOOS:"DRTSCILM","H.15":"MPRIME GS3M"
  };
  const info=new Map(), streams=new Map();
  const expected=["2025-Q1","2025-Q4","2026-Q1"];
  const validAmount=n=>Number.isFinite(n)&&Math.abs(n)<=1e10;
  const quarter=n=>(Math.floor(n/4))+"-Q"+(n%4+1);
  for(const item of editions) {
    check(item&&Object.hasOwn(dates,item.kind)&&item.known===dates[item.kind]&&item.issued===item.known,
      "Invalid agency or publication date.");
    if(item.known>through) continue;
    const {kind,source,fields,rows}=item, original=kind==="FDIC Table II-A", profile=kind==="FDIC QBP";
    check(!info.has(kind)&&Array.isArray(rows)&&rows.length===(original?3:43),"Missing or duplicate credit edition or rows.");
    if(original || profile) {
      const schema=original?"period institutions assets loans reserves deposits domestic equity late noncurrent":
        "period institutions assets loans reserves deposits domestic advances equity late past90 nonaccrual noncurrentPct chargeOffPct latePct";
      check(JSON.stringify(fields)===JSON.stringify(schema.split(" ")) &&
        source===(original?"https://www.fdic.gov/quarterly-banking-profile/quarterly-banking-profile-first-quarter-2026.pdf#page=11":
          "https://fred.stlouisfed.org/release/tables?eid=1217638&rid=482"),"Check the FDIC columns and publication.");
    }
    if(!original) check(JSON.stringify(item.codes)===JSON.stringify(codes[kind].split(" ")),"Wrong FRED series.");
    const byPeriod=new Map();
    for(const [i,row] of rows.entries()) {
      const size=original||profile?fields.length:kind==="SLOOS"?2:7;
      check(Array.isArray(row)&&row.length===size && row[0]===(original?expected[i]:quarter(2016*4+i)) &&
        row.slice(1).every(validAmount),"Missing, malformed or duplicate quarter.");
      const [period,...values]=row;
      if(original||profile) {
        const r=Object.fromEntries(fields.map((key,j)=>[key,row[j]]));
        if(profile) r.noncurrent=r.past90+r.nonaccrual;
        check(values.every(n=>n>=0) && Number.isSafeInteger(r.institutions)&&r.institutions>0&&
          r.loans>0&&r.loans<=r.assets && r.deposits>0&&r.deposits<=r.assets &&
          r.domestic<=r.deposits && r.equity<=r.assets && r.noncurrent+r.late<=r.loans && r.reserves<=r.loans,
          "Check FDIC balances, units and institution count.");
        const lateRate=100*r.late/r.loans,noncurrentRate=100*r.noncurrent/r.loans;
        if(profile) check(Math.abs(noncurrentRate-r.noncurrentPct)<1e-8 && Math.abs(lateRate-r.latePct)<1e-8 &&
          r.chargeOffPct<=100,"Reported credit rates and balances do not reconcile.");
        byPeriod.set(period,{...r,lateRate,noncurrentRate,delinquency:lateRate+noncurrentRate,
          coverage:r.noncurrent?100*r.reserves/r.noncurrent:null,loanDeposit:100*r.loans/r.deposits,
          equityRatio:100*r.equity/r.assets});
      } else {
        check(values.every(n=>Math.abs(n)<=100),"Check the survey or reference rates.");
        if(kind==="SLOOS") byPeriod.set(period,values[0]);
        else {
          const [p1,p2,p3,t1,t2,t3]=values;
          const bp=(a,b,c)=>Math.round(100*a)+Math.round(100*b)+Math.round(100*c);
          byPeriod.set(period,{monthly:values,spread:(bp(p1,p2,p3)-bp(t1,t2,t3))/3});
        }
      }
    }
    info.set(kind,item);
    streams.set(kind,byPeriod);
  }
  const choices=["FDIC QBP","FDIC Table II-A"].filter(k=>info.has(k));
  check(choices.length,"No packaged FDIC edition published through this date.");
  const key=vintage??choices[0];
  check(choices.includes(key),"Choose a published FDIC edition.");
  const base=streams.get(key), rates=streams.get("H.15"), survey=streams.get("SLOOS");
  const periods=Array.from(base.keys());
  const ordinal=s=>Number(s.slice(0,4))*4+Number(s.at(-1))-1;
  const records=[];
  for(let n=ordinal(periods[0]);n<=ordinal(periods.at(-1));n++) {
    const period=quarter(n), row=base.get(period);
    if(!row) {records.push({period,missing:true,signal:"No FDIC row in this edition"});continue;}
    const prev=base.get(quarter(n-1)), prior=base.get(quarter(n-4));
    const r=rates?.get(period), last=rates?.get(quarter(n-1));
    const growth=prev?100*(row.loans/prev.loans-1):null;
    const signal=!prev?"Missing prior quarter":!r||!last?"Spread edition absent":
      growth<0 && r.spread>last.spread && row.delinquency>prev.delinquency?"Watch":"Criteria unmet";
    records.push({...row,growth,depositYoy:prior?100*(row.deposits/prior.deposits-1):null,
      loanYoy:prior?100*(row.loans/prior.loans-1):null,signal,spread:r?.spread??null,
      monthly:r?.monthly,tightening:survey?.get(period)??null,changeBp:prev?100*(row.delinquency-prev.delinquency):null,
      spreadChange:r&&last?r.spread-last.spread:null});
  }
  return {records:records.reverse(),edition:info.get(key),choices,through,
    conditions:["SLOOS","H.15"].filter(k=>info.has(k)).map(k=>info.get(k))};
}

function bankCreditCSV(book,rows) {
  const {edition:e,conditions,through}=book;
  const [survey,rates]=["SLOOS","H.15"].map(k=>conditions.find(item=>item.kind===k));
  return [["period","scope","released_through","fdic_edition","fdic_known","fdic_source","fdic_series","institutions",
    "assets_usd_m","loans_usd_m","reserves_usd_m","deposits_usd_m","domestic_deposits_usd_m","equity_usd_m","fhlb_advances_usd_m",
    "late_30_89_usd_m","past_90_usd_m","nonaccrual_usd_m","noncurrent_usd_m","noncurrent_pct","coverage_pct","loans_deposits_pct",
    "loan_qoq_pct","loan_yoy_pct","deposit_yoy_pct","delinquency_pct","delinquency_change_bp","charge_off_pct_annualized",
    "net_tightening_pct","DRTSCILM_updated","MPRIME_1","MPRIME_2","MPRIME_3","GS3M_1","GS3M_2","GS3M_3","H15_updated",
    "prime_less_treasury_bp","spread_change_bp","joint_pressure"],
    ...rows.map(r=>[r.period,"All FDIC-insured institutions",through,e.kind,e.known,e.source,e.codes?.join(" "),
      r.institutions,r.assets,r.loans,r.reserves,r.deposits,r.domestic,r.equity,r.advances,r.late,r.past90,r.nonaccrual,r.noncurrent,
      r.noncurrentRate,r.coverage,r.loanDeposit,r.growth,r.loanYoy,r.depositYoy,r.delinquency,r.changeBp,r.chargeOffPct,
      r.tightening,survey?.known,...(r.monthly??Array(6).fill(null)),rates?.known,r.spread,r.spreadChange,r.signal])];
}

// Published quarterly comparisons sit beside the optional private reader.
function initBankCredit() {
  const host=$("release-analysis");
  if(!host || !report.bank_credit?.length) return;
  const box=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  box.id="bank-credit-history";box.style.gridColumn="1 / -1";box.style.minWidth="0";
  function field(title,type) {
    const label=tn("label",title+" "),el=tn(type?"input":"select");
    if(type) el.type=type;
    el.setAttribute("aria-label",title);label.append(el);controls.append(label);
    return el;
  }
  const day=field("Credit data through","date"), edition=field("FDIC edition"), end=field("Credit quarter");
  const span=field("Credit history"), mode=field("Bank measure");
  day.max=day.value=report.as_of;
  for(const n of [4,12,43]) span.add(new Option(n===43?"All earlier quarters":n+" quarters",String(n)));
  for(const name of ["Loan quality","Funding and capital","Credit conditions"]) mode.add(new Option(name,name));
  const status=tn("p","","val-note"),result=tn("div");status.setAttribute("role","status");
  const num=(n,d=2)=>Number.isFinite(n)?n.toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d}):"—";
  const pct=n=>Number.isFinite(n)?num(n,3)+"%":"—";
  function link(label,url) {
    const el=tn("a",label);el.href=url;el.rel="noopener noreferrer";el.target="_blank";return el;
  }
  function draw(reset) {
    result.replaceChildren();status.textContent="";
    if(reset==="date") edition.replaceChildren();
    if(reset) end.replaceChildren();
    try {
      const book=publicBankCredit(report.bank_credit,report.as_of,day.value,edition.value||null);
      const {records,edition:e,conditions}=book;
      if(!edition.options.length) for(const k of book.choices) {
        const known=report.bank_credit.find(entry=>entry.kind===k).known;
        edition.add(new Option(known+" · "+k,k));
      }
      if(!end.options.length) for(const r of records) end.add(new Option(r.period,r.period));
      const rows=records.filter(r=>r.period<=end.value).slice(0,Number(span.value));
      const current=rows[0];
      if(!current) throw Error("Choose a covered quarter.");
      status.textContent="All FDIC-insured institutions · USD millions · NSA · FDIC "+e.known+
        (e.kind==="FDIC QBP"?" · Revised history":" · Table II-A comparison columns")+
        conditions.map(c=>" · "+c.kind+" update "+c.known).join("")+
        " · "+rows.filter(r=>!r.missing).length+" of "+rows.length+" displayed periods reported";
      const descriptions=[
        ["Institutions","Loans","30–89 days late","Noncurrent","Noncurrent / loans","Reserves","Coverage","Net charge-offs*"],
        ["Assets","Total deposits","Domestic","Deposit YoY","Loans / deposits","FHLB advances","Equity","Equity / assets"],
        ["Loan QoQ","Loan YoY","Delinquency","Change (bp)","Net tightening","Prime spread (bp)","Change (bp)","Joint pressure"]
      ];
      const index=mode.selectedIndex;
      const columns=r=>r.missing?["No FDIC row",...Array(7).fill(null)]:index===0?
        [r.institutions,num(r.loans,3),num(r.late,3),num(r.noncurrent,3),pct(r.noncurrentRate),num(r.reserves,3),pct(r.coverage),pct(r.chargeOffPct)]:
        index===1?[num(r.assets,3),num(r.deposits,3),num(r.domestic,3),pct(r.depositYoy),pct(r.loanDeposit),num(r.advances,3),num(r.equity,3),pct(r.equityRatio)]:
        [pct(r.growth),pct(r.loanYoy),pct(r.delinquency),num(r.changeBp),pct(r.tightening),num(r.spread),num(r.spreadChange),r.signal];
      result.append(terminalTable(["Quarter",...descriptions[index]],rows.map(r=>[r.period,...columns(r)])),
        tb("Export credit evidence",()=>terminalCSV(bankCreditCSV(book,rows),"fdic-"+current.period+"-"+e.known+".csv")),
        link("FDIC · "+e.kind+" ↗",e.source));
      if(!current.missing) {
        const notes=tn("p",current.period+" · "+current.institutions+" institutions · "+num(current.noncurrent,3)+
          " noncurrent"+(current.past90!=null?" = "+num(current.past90,3)+" at least 90 days late + "+num(current.nonaccrual,3)+" nonaccrual":"")+
          " · Loans "+num(current.loans,3)+" · Deposits "+num(current.deposits,3),"val-note");
        result.append(notes);
        if(index===2&&current.monthly) result.append(tn("p",current.period+" monthly inputs (%) · Prime "+
          current.monthly.slice(0,3).map(v=>num(v)).join(" / ")+" · Treasury "+
          current.monthly.slice(3).map(v=>num(v)).join(" / "),"val-note"));
      }
      const sources=tn("details");
      sources.append(tn("summary","Sources, timing and method"),
        tn("p","Point-in-time balances. Noncurrent includes nonaccrual and 90+ days overdue. Delinquency also includes 30–89 days late. Both divide by total loans and leases before reserves. Coverage divides reserves by noncurrent loans. * Annualized quarterly net charge-offs measure losses after recoveries. Default counts are separate.","val-note"),
        tn("p","Watch requires shrinking loans from the preceding quarter, a wider spread and rising delinquency together. Quarterly spread averages three monthly bank prime rates less three-month constant-maturity Treasury yields, in basis points. Prime averages daily values and Treasury averages business days. This lending benchmark differs from a traded credit spread.","val-note"),
        tn("p","Net tightening is the domestic bank survey balance for large and middle-market commercial and industrial loans, by survey quarter. It describes changes over the prior three months. Survey values and rates use their own dated updates. Earlier observations reflect revisions in the chosen editions. Historical comparisons only, with no real-time crisis signal.","val-note"));
      for(const item of [e,...conditions]) {
        if(!item.codes) continue;
        const line=tn("p",item.kind+" · "+item.known+" via FRED · ","val-note");
        for(const code of item.codes) line.append(link(code,"https://fred.stlouisfed.org/series/"+code)," ");
        sources.append(line);
      }
      result.append(sources);
    } catch(error){status.textContent=error.message;}
  }
  day.oninput=()=>draw("date");edition.onchange=()=>draw("edition");
  end.onchange=mode.onchange=span.onchange=()=>draw();
  box.append(tn("summary","US banking · loan quality, funding and credit conditions"),controls,status,
    tn("p","Credit fields use the updates available by the chosen date. Missing quarters stay visible. The quarter selector changes observation time only. — indicates an absent field or comparison.","val-note"),result);
  host.before(box);draw("date");
}
if(typeof document!=="undefined" && typeof report!=="undefined") queueMicrotask(initBankCredit);
