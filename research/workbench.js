// Embedded into each report so downloaded dashboards also work offline.
function scenarioDCF(revenue,a){
  if(!Number.isFinite(revenue)||revenue<=0)throw Error('Positive annual revenue is required.');
  const bounds={revenue_growth:[-.3,.5],operating_margin:[-1,1],tax_rate:[0,.6],fcff_to_nopat:[-5,5],discount_rate:[.01,1],terminal_growth:[-.05,.1],net_debt:[-1e15,1e15],shares:[0,1e15],years:[1,15],ev_ebitda_multiple:[0,100],ebitda_margin:[-1,2]};
  // A 3% WACC less two points lands one representable value below 1%.
  // Normalize only that rounding interval, without mutating the input.
  const floor=bounds.discount_rate[0];
  if(Number.isFinite(a.discount_rate) && a.discount_rate<floor &&
      floor-a.discount_rate<=floor*Number.EPSILON) a={...a,discount_rate:floor};
  for(const [key,[lo,hi]] of Object.entries(bounds))if(!Number.isFinite(a[key])||a[key]<lo||a[key]>hi)throw Error('Invalid '+key.replaceAll('_',' ')+'.');
  // WACC and growth may reach the same rate via different grid offsets.
  // A floating point residue cannot support a perpetuity denominator.
  if(!Number.isInteger(a.years)||a.discount_rate-a.terminal_growth<=Number.EPSILON)throw Error('Use whole forecast years and a discount rate above terminal growth.');
  const forecast=[];let pv=0;
  for(let year=1;year<=a.years;year++){revenue*=1+a.revenue_growth;const cash=revenue*a.operating_margin*(1-a.tax_rate)*a.fcff_to_nopat;const discounted=cash/(1+a.discount_rate)**year;pv+=discounted;forecast.push({year,revenue,cash,discounted});}
  const terminal=forecast.at(-1).cash*(1+a.terminal_growth)/(a.discount_rate-a.terminal_growth);
  const enterprise=pv+terminal/(1+a.discount_rate)**a.years,equity=enterprise-a.net_debt;
  if(![enterprise,equity].every(Number.isFinite))throw Error('Scenario exceeds numeric limits.');
  const exitEbitda=forecast.at(-1).revenue*a.ebitda_margin;
  const exitEnterprise=exitEbitda>0?exitEbitda*a.ev_ebitda_multiple:null;
  const exitEquity=exitEnterprise===null?null:exitEnterprise-a.net_debt;
  return {forecast,terminal,enterprise,equity,perShare:a.shares>0?equity/a.shares:null,
    exitEbitda,exitEnterprise,exitEquity,exitPerShare:exitEquity!==null&&a.shares>0?exitEquity/a.shares:null};
}
function sectorScenario(type,facts,a){
  const bounds={
    residual_income:{roe:[-2,2],cost_of_equity:[.01,1],terminal_growth:[-.05,.1],retention_rate:[0,1],years:[1,15],shares:[0,1e15]},
    ffo_multiple:{ffo_growth:[-.5,1],exit_ffo_multiple:[0,100],discount_rate:[.01,1],years:[1,15],shares:[0,1e15]},
    rnpv_runway:{annual_cash_burn:[0,1e15],pipeline_rnpv:[0,1e15],cash:[0,1e15],debt:[0,1e15],shares:[0,1e15]},
    dividend_discount:{dividend_per_share:[0,1e9],dividend_growth:[-.5,1],cost_of_equity:[.01,1],terminal_growth:[-.5,.99],years:[1,15],shares:[0,1e15]}
  }[type];
  if(!bounds||Object.keys(a).length!==Object.keys(bounds).length)throw Error('Model assumptions are invalid.');
  for(const [key,[lo,hi]] of Object.entries(bounds))if(!Number.isFinite(a[key])||a[key]<lo||a[key]>hi||(key==='years'&&!Number.isInteger(a[key])))throw Error('Invalid '+key.replaceAll('_',' ')+'.');
  if(type==='residual_income'){
    if(!(facts.equity>0))throw Error('Positive reported equity is required.');
    if(a.cost_of_equity<=a.terminal_growth)throw Error('Cost of equity must exceed terminal growth.');
    let book=facts.equity,pv=0;const forecast=[];
    for(let year=1;year<=a.years;year++){const ri=(a.roe-a.cost_of_equity)*book,discounted=ri/(1+a.cost_of_equity)**year;forecast.push({year,beginning_book:book,residual_income:ri,present_value:discounted});pv+=discounted;book*=1+a.roe*a.retention_rate;}
    const last=forecast.at(-1).residual_income,terminal=last*(1+a.terminal_growth)/(a.cost_of_equity-a.terminal_growth);
    const equityValue=facts.equity+pv+terminal/(1+a.cost_of_equity)**a.years;
    return {forecast,equity_value:equityValue,per_share:a.shares>0?equityValue/a.shares:null};
  }
  if(type==='ffo_multiple'){
    const ffo=facts.net_income+facts.depreciation_amortization;
    if(!Number.isFinite(ffo)||ffo<=0)throw Error('Positive net-income-plus-D&A FFO proxy is required.');
    const projected=ffo*(1+a.ffo_growth)**a.years,equityValue=projected*a.exit_ffo_multiple/(1+a.discount_rate)**a.years;
    return {base_ffo:ffo,projected_ffo:projected,equity_value:equityValue,per_share:a.shares>0?equityValue/a.shares:null};
  }
  if(type==='rnpv_runway'){
    const runway=a.annual_cash_burn>0?a.cash/a.annual_cash_burn:null,netCash=a.cash-a.debt,equityValue=netCash+a.pipeline_rnpv;
    return {cash_runway_years:runway,net_cash:netCash,equity_value:equityValue,per_share:a.shares>0?equityValue/a.shares:null};
  }
  if(type==='dividend_discount'){
    if(a.cost_of_equity<=a.terminal_growth)throw Error('Cost of equity must exceed terminal growth.');
    if(a.dividend_per_share<=0)return {forecast:[],per_share:null,equity_value:null};
    const forecast=[];let payment=a.dividend_per_share,pv=0;
    for(let year=1;year<=a.years;year++){payment*=1+a.dividend_growth;const discounted=payment/(1+a.cost_of_equity)**year;forecast.push({year,dividend_per_share:payment,present_value:discounted});pv+=discounted;}
    const terminal=payment*(1+a.terminal_growth)/(a.cost_of_equity-a.terminal_growth),perShare=pv+terminal/(1+a.cost_of_equity)**a.years;
    return {forecast,per_share:perShare,equity_value:a.shares>0?perShare*a.shares:null};
  }
  throw Error('This valuation model is not available.');
}
function weightedScenario(screen,weights,minimum){
  // Reweight saved percentiles only. An absent observation contributes to
  // the configured denominator, but never to covered weight or score.
  if(!Number.isFinite(screen?.score) || !Number.isFinite(minimum) || minimum<0 || minimum>1)
    return null;
  // A change of units must not move an issuer over a half-cent tie.
  // Canonicalize relative weights to 15 significant decimal digits (including
  // inputs such as 3 * 0.1). Never round a published percentile in advance.
  function decimal(value,weight=false){
    const [base,exp="0"]=(weight?value.toPrecision(15):String(value)).split("e");
    const [integer,fraction=""]=base.split(".");
    return [BigInt(integer+fraction),fraction.length-Number(exp)];
  }
  const terms=[];
  let weightScale=0,pointScale=0;
  for(const [factor,weight] of Object.entries(weights??{})){
    if(!Number.isFinite(weight) || weight<0) return null;
    if(weight===0) continue;
    const [w,ws]=decimal(weight,true);
    const percentile=screen.components?.[factor]?.percentile;
    const valid=Number.isFinite(percentile) && percentile>=0 && percentile<=100;
    const [points,ps]=valid?decimal(percentile):[null,0];
    terms.push({w,ws,points,ps});
    weightScale=Math.max(weightScale,ws);
    pointScale=Math.max(pointScale,ps);
  }
  const power=n=>10n**BigInt(n);
  let total=0n,covered=0n,score=0n;
  for(const {w,ws,points,ps} of terms){
    const units=w*power(weightScale-ws);
    total+=units;
    if(points===null) continue;
    covered+=units;
    score+=units*points*power(pointScale-ps);
  }
  // Keep the saved screen's 1e-8 coverage tolerance, including equality.
  const [threshold,scale]=decimal(minimum);
  if(!covered || (covered*100000000n+total)*power(scale)<threshold*total*100000000n) return null;
  const denominator=covered*power(pointScale);
  return Number((200n*score+denominator)/(2n*denominator))/100;
}
function saveDownload(text,name,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function action(text,fn){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=text;b.onclick=fn;return b;}
function appendModel(box,row){
  box.append(heading('Build a financial model'));
  const panel=document.createElement('section');panel.className='workbench';box.append(panel);
  const link=document.createElement('a');link.href='https://www.sec.gov/edgar/browse/?CIK='+encodeURIComponent(row.cik);link.target='_blank';link.rel='noopener noreferrer';link.textContent='Verify SEC filings ↗';panel.append(link);
  if(!row.model?.defaults){panel.append(line('Model unavailable',row.model?.reason||'Rebuild this report to include model inputs.'));return;}
  if(row.model.model_type&&row.model.model_type!=='operating_dcf'){
    const note=document.createElement('p');note.textContent=row.model.warnings.join(' ');panel.append(note);
    const form=document.createElement('form'),grid=document.createElement('div');grid.className='workbench-grid';form.append(grid);panel.append(form);const inputs={};
    for(const [key,value] of Object.entries(row.model.defaults)){const label=document.createElement('label'),input=document.createElement('input');label.textContent=key.replaceAll('_',' ');input.type='number';input.step=key==='years'?'1':'any';input.required=true;input.value=value;label.append(input);grid.append(label);inputs[key]=input;}
    const result=document.createElement('div');result.setAttribute('aria-live','polite');panel.append(result);let current=null;
    function calculateModel(){try{if(Object.values(inputs).some(i=>i.value.trim()===''))throw Error('Complete all assumptions.');const a=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,Number(i.value)]));current={a,...sectorScenario(row.model.model_type,row.metrics,a)};result.replaceChildren(...Object.entries(current).filter(([k])=>k!=='a'&&k!=='forecast').map(([k,v])=>line(k.replaceAll('_',' '),typeof v==='number'?(k.endsWith('years')?v.toFixed(1)+' years':money(v)):v===null?'Not available':String(v))));}catch(e){current=null;result.textContent=e.message;}}
    form.addEventListener('input',calculateModel);form.onsubmit=e=>e.preventDefault();calculateModel();
    panel.append(action('Download model CSV',()=>{calculateModel();if(!current)return;const lines=[['Sector model',row.ticker],['Model type',row.model.model_type],['Decision cutoff',report.as_of],...Object.entries(current.a),...Object.entries(current).filter(([k])=>k!=='a').map(([k,v])=>[k,JSON.stringify(v)]),['Source','https://www.sec.gov/edgar/browse/?CIK='+row.cik]];const csv=lines.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');saveDownload(csv,row.ticker+'-'+row.model.model_type+'.csv','text/csv');}));
    return;
  }
  const note=document.createElement('p');note.textContent='Open the full financial model workspace for historical statements, editable assumptions, forecast tables, valuation sensitivities and a formatted Excel download.';panel.append(note);
  panel.append(action('Open financial model workspace',()=>{close();openValuation(row);$('valuation-studio').scrollIntoView({behavior:'smooth'});}));
}

function setupWeights(){
  const panel=$('workbench');panel.replaceChildren(heading('Customize '+strategy.replaceAll('_',' ')+' weights'));
  const info=document.createElement('p');info.textContent='Change factor weights to explore rankings using saved peer percentiles. Original exclusions stay in place; missing factors must meet the saved coverage threshold. Browser scenarios do not overwrite saved research runs. Data cutoff: '+report.as_of+'.';panel.append(info);
  const spec=report.screen_configs?.[strategy];if(!spec?.weights){panel.append(line('Weights unavailable','Run screens and regenerate the report first.'));return;}
  const grid=document.createElement('div');grid.className='workbench-grid';panel.append(grid);const inputs={};
  for(const [key,w] of Object.entries(spec.weights)){const label=document.createElement('label'),input=document.createElement('input');label.textContent=key.replaceAll('_',' ')+' (%)';input.type='number';input.min=0;input.max=100;input.step='any';input.value=w*100;label.append(input);grid.append(label);inputs[key]=input;}
  const status=document.createElement('p');status.setAttribute('aria-live','polite');panel.append(status);
  panel.append(action('Apply custom weights',()=>{const weights=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,Number(i.value)]));if(Object.values(inputs).some(i=>i.value.trim()==='')||Object.values(weights).some(w=>!Number.isFinite(w)||w<0||w>100)||!Object.values(weights).some(w=>w>0)){status.textContent='Use weights from 0 to 100 with at least one positive weight.';return;}
    $('scan-strategy').value=strategy;scanWeightInputs();$('scan-custom').checked=true;
    for(const input of $('scan-weights').querySelectorAll('input'))input.value=weights[input.dataset.factor]||0;
    invalidateScan();navigateWorkspace('universe');$('scan-status').textContent='Custom weights loaded. Review criteria, then run the scan.';
  }),action('Reset saved rankings',()=>{$('scan-custom').checked=false;invalidateScan();setupWeights();}));
}
if(typeof document!=='undefined'){
  const originalScreens=new Map(report.rows.map(r=>[r,structuredClone(r.screens)]));
  // Retain original results for reversible browser-only scenarios.
  globalThis.originalScreens=originalScreens;
  setupWeights();for(const btn of document.querySelectorAll('[data-strategy]'))btn.addEventListener('click',setupWeights);
}

// A versioned correspondence can be directional, non-unique and incomplete.
function commodityMatches(records,query) {
  const systems=new Set(["HS","HTS","Schedule B","SITC","BEC","EBOPS"]);
  const text=x=>typeof x==="string" && x===x.trim() && x.length>0 && x.length<=180;
  const code=x=>text(x) && /^[A-Z0-9][A-Z0-9.\-]{0,23}$/.test(x);
  const day=x=>text(x) && /^\d{4}-\d\d-\d\d$/.test(x) && Number.isFinite(Date.parse(x)) &&
    new Date(x).toISOString().slice(0,10)===x;
  const pair=x=>systems.has(x.source) && systems.has(x.target) && text(x.edition) && text(x.destination);
  if(!Array.isArray(records) || !records.length || records.length>5000)
    throw Error("Choose 1–5,000 classification rows.");
  if(!pair(query) || !code(query.original) || !day(query.valid) || !day(query.through))
    throw Error("Enter both editions, a case-sensitive code and two valid dates.");
  const rows=[], targets=new Set(), origins=new Map();
  for (const [i,r] of records.entries()) {
    if (!r || !pair(r) || !day(r.known) || !day(r.start) ||
      !(r.end===null || (day(r.end) && r.end>=r.start)) ||
      !code(r.original) || !code(r.converted) || !text(r.citation) ||
      !["exact","partial","uncertain"].includes(r.relation))
      throw Error("Invalid correspondence at record "+(i+1)+". Codes must be strings.");
    if (r.source!==query.source || r.target!==query.target || r.edition!==query.edition ||
      r.destination!==query.destination || r.known>query.through || r.start>query.valid ||
      r.end!==null && r.end<query.valid) continue;
    if (!origins.has(r.converted)) origins.set(r.converted,new Set());
    origins.get(r.converted).add(r.original);
    if (r.original!==query.original) continue;
    rows.push(r);
    targets.add(r.converted);
  }
  return {targets:targets.size,rows:rows.map(r=>({...r,origins:origins.get(r.converted).size})),
    shared:rows.some(r=>origins.get(r.converted).size>1),
    qualified:rows.some(r=>r.relation!=="exact")};
}

function initCommodityCodes() {
  const panel=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  panel.id="commodity-codes";
  const file=tn("input"), form=tn("div",undefined,"scan-grid"), inputs={};
  const host=tn("div"), status=tn("p");
  file.type="file";
  file.accept=".json";
  file.setAttribute("aria-label","Correspondence JSON");
  status.setAttribute("role","status");
  let records=null, version=0;
  function empty() {
    status.textContent="";
    host.replaceChildren();
  }
  for (const [key,label,type] of [
    ["source","Original system","select"],["edition","Original edition","text"],["original","Original code","text"],
    ["target","Target system","select"],["destination","Target edition","text"],
    ["valid","Effective date","date"],["through","Known through","date"]
  ]) {
    const field=tn("label",label), input=tn(type==="select"?"select":"input");
    if (type==="select") {
      for(const v of ["HS","HTS","Schedule B","SITC","BEC","EBOPS"]) input.add(new Option(v,v));
    } else input.type=type;
    if(type==="date") input.max=input.value=report.as_of;
    input.setAttribute("aria-label",label);
    input.oninput=empty;
    inputs[key]=input;
    field.append(input);
    form.append(field);
  }
  function clear() {
    version++;
    empty();
    records=null;
    file.value="";
    for(const key of ["edition","destination","original"]) inputs[key].value="";
  }
  file.onchange=async()=>{
    const f=file.files[0];
    version++;
    const id=version;
    records=null;
    empty();
    file.value="";
    if(!f) return;
    try {
      if (f.size>2097152) throw Error();
      const data=JSON.parse(await f.text());
      if (id!==version) return;
      if(!Array.isArray(data) || !data.length || data.length>5000) throw Error();
      records=data;
      status.textContent="Local table loaded. Choose the mapping and dates to validate.";
    } catch { if(id===version) status.textContent="Choose a JSON array of 1–5,000 rows up to 2 MiB."; }
  };
  function convert() {
    empty();
    try {
      const q=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value.trim()]));
      if (q.valid>report.as_of || q.through>report.as_of)
        throw Error("Use dates through "+report.as_of+".");
      const matches=commodityMatches(records,q);
      if(!matches.rows.length) {
        status.textContent="Unsupported in this table at these dates. No conversion inferred.";
        return;
      }
      status.textContent=(matches.targets>1?matches.targets+" distinct targets · ambiguous":"1 distinct target")+
        (matches.shared?" · shared destination":"")+(matches.qualified?" · partial or uncertain":"")+
        " · "+q.source+" "+q.edition+" → "+q.target+" "+q.destination;
      let offset=0;
      function page() {
        const previous=tb("Previous",()=>{offset-=20;page();}), next=tb("Next",()=>{offset+=20;page();});
        previous.disabled=offset===0;
        next.disabled=offset+20>=matches.rows.length;
        host.replaceChildren(terminalTable(["Original","Target","Origins","Relation","Valid from","Through","Known","Evidence"],
          matches.rows.slice(offset,offset+20).map(r=>[r.original,r.converted,r.origins,r.relation,r.start,r.end??"Open",r.known,r.citation])));
        if(matches.rows.length>20) host.append(previous,next);
      }
      page();
    } catch(e) { status.textContent=e.message; }
  }
  const help=tn("details");
  help.append(tn("summary","JSON fields and conventions"),
    tn("p","Each row needs source, edition, original, target, destination (target edition), converted, relation (exact, partial or uncertain), start, end, known and citation. Preserve codes and editions as strings. Use YYYY-MM-DD dates, inclusive validity and null for an open end. Only explicit forward links are returned."));
  controls.append(file,tb("Find mappings",convert),tb("Clear table",clear));
  panel.append(tn("summary","Commodity classification converter"),
    tn("p","Use an authorized local correspondence table. Multiple mappings stay separate. No allocation weights are assumed. Data remains in this tab.","val-note"),
    form,controls,help,status,host);
  $("view-identity").append(panel);
  mountTradeExposure(panel);
}

if(typeof document!=="undefined" && report.sec_issuers) queueMicrotask(initCommodityCodes);

function tradeExposure(p,through) {
  const text=v=>typeof v==="string" && v.trim()===v && v.length>0 && v.length<=150;
  const day=v=>text(v) && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0,10)===v;
  const number=v=>Number.isFinite(v) && Math.abs(v)<=1e14;
  const nn=v=>number(v) && v>=0;
  const pct=v=>nn(v) && v<=100;
  function check(ok,msg) {if(!ok) throw Error(msg);}
  check(p?.permitted===true && [p.edition,p.unit,p.method].every(text) && day(through) && Array.isArray(p.rows) &&
    p.rows.length && p.rows.length<=2000,"Use a permitted extract, edition, unit, method and 1–2,000 rows.");
  const records=new Map(),seen=new Set();
  for(const r of p.rows) {
    check(day(r?.known),"Check receipt date.");
    if(r.known>through) continue;
    check(text(r.id) && text(r.source) && day(r.published) && r.published<=r.known &&
      ["unit","edition","method"].every(k=>!Object.hasOwn(r,k) || r[k]===p[k]),"Check source, edition and publication.");
    const pair=JSON.stringify([r.id,r.known]);
    check(!seen.has(pair),"Duplicate version.");
    seen.add(pair);
    const old=records.get(r.id);
    if(!old || r.published>old.published || r.published===old.published && r.known>old.known) records.set(r.id,r);
  }
  const data=[...records.values()], evidence="Published / known · source";
  const cite=r=>r.published+" / "+r.known+" · "+r.source;
  const table=(head,rows,note)=>({head,rows,note:[p.mode,p.edition,p.method,p.unit,note].join(" · ")});
  const year=r=>Number.isInteger(r.year) && r.year>=1900 && r.year<Number(r.published.slice(0,4));
  if(p.mode==="Requirements") {
    check(data.length<=1 && p.unit==="USD million","Supply one complete input-output snapshot.");
    const rows=[];
    if(data.length) {
      const r=data[0], keys=r.sectors, a=r.coefficients, d=r.demand;
      check(year(r) && Array.isArray(keys) && keys.length>0 && keys.length<=30 && keys.every(text) &&
        new Set(keys).size===keys.length && [a,d].every(v=>Array.isArray(v) && v.length===keys.length) &&
        d.every(nn) && a.every(v=>Array.isArray(v) && v.length===keys.length && v.every(nn)),
        "Supply a square, complete supplier-by-user matrix and one demand per country-sector.");
      const col=keys.map((_,i)=>a.reduce((sum,row)=>sum+row[i],0));
      check(col.every(v=>v<1),"Require every input column sum below one for this bounded model.");
      const apply=x=>a.map(v=>v.reduce((sum,k,i)=>sum+k*x[i],0));
      const direct=apply(d);
      let x=d.slice(),converged=false;
      for(let step=0;step<1000;step++) {
        const y=apply(x).map((v,i)=>v+d[i]);
        converged=y.every((v,i)=>number(v) && Math.abs(v-x[i])<=1e-10*Math.max(1,v));
        x=y;
        if(converged) break;
      }
      check(converged,"Unstable requirements. Refine the coefficients.");
      keys.forEach((key,i)=>rows.push([r.year,key,d[i],direct[i],Math.max(0,x[i]-d[i]-direct[i]),x[i],cite(r),
        ...a[i]]));
    }
    return table(["Year","Supplier","Final","Direct","Indirect","Total",evidence,...(data[0]?.sectors??[])],rows,
      "x = d + Ax · columns are consuming sectors. Fixed coefficients, no capacity response or named supplier inference.");
  }
  if(p.mode==="Tariffs") {
    check(pct(p.passThroughPct) && number(p.volumeChangePct) && p.volumeChangePct>=-100 &&
      p.volumeChangePct<=1000 && pct(p.shockRatePct),"Check scenario rates and volume.");
    const covered=new Set(), rows=[];
    for(const r of data) {
      check(text(r.hs) && /^\d{6}$/.test(r.hs) && text(r.origin) && text(r.destination) && r.origin!==r.destination &&
        day(r.start) && (r.end===null || day(r.end) && r.end>=r.start) && pct(r.ratePct) && nn(r.customsValue),
        "Check HS6, direction, rate, value and effective dates.");
      if(r.start>through || r.end && r.end<through) continue;
      const id=JSON.stringify([r.hs,r.origin,r.destination]);
      check(!covered.has(id),"Overlapping tariff schedules.");covered.add(id);
      const base=r.customsValue*r.ratePct/100;
      const duty=r.customsValue*(1+p.volumeChangePct/100)*p.shockRatePct/100;
      rows.push([r.hs,r.origin,r.destination,r.start,r.end,r.ratePct,base,duty,(duty-base)*p.passThroughPct/100,cite(r)]);
    }
    return table(["HS6","From","To","Start","End","Base %","Base duty","Scenario duty","Passed change",evidence],rows,
      "Ad valorem scenario only. No legal determination.");
  }
  if(p.mode==="Value added") {
    return table(["Year","Economy","Partner","Industry","Domestic","Foreign","Domestic %","Foreign %",evidence],data.map(r=>{
      check(year(r) && [r.economy,r.partner,r.industry].every(text) && nn(r.domestic) && nn(r.foreign),
        "Check country, partner, sector and value-added basis.");
      const total=r.domestic+r.foreign;
      return [r.year,r.economy,r.partner,r.industry,r.domestic,r.foreign,total?100*r.domestic/total:null,
        total?100*r.foreign/total:null,cite(r)];
    }),"Shares of supplied value added only. No gross-export denominator.");
  }
  if(p.mode==="Affiliates") {
    const groups=new Map();
    for(const r of data) {
      check(year(r) && [r.home,r.host,r.industry,r.affiliate].every(text) && r.home!==r.host &&
        ["sales","jobs","capex","valueAdded","research","exports","imports"].every(k=>r[k]===null ||
          (k==="jobs"?Number.isSafeInteger(r[k]) && r[k]>=0:k==="valueAdded"?number(r[k]):nn(r[k]))),
        "Check affiliate scope, counts and currency.");
      const keys=[r.year,r.home,r.host,r.industry], key=JSON.stringify(keys);
      const g=groups.get(key)??{keys,rows:[],ids:new Set()};
      check(!g.ids.has(r.affiliate),"Duplicate affiliate.");g.ids.add(r.affiliate);g.rows.push(r);groups.set(key,g);
    }
    return table(["Year","Home","Host","Industry","Affiliates","Sales","Jobs","Capex","VA","R&D","Exports","Imports","First source"],
      [...groups.values()].map(g=>[...g.keys,g.rows.length,...["sales","jobs","capex","valueAdded","research","exports","imports"]
        .map(k=>g.rows.every(r=>r[k]!==null)?g.rows.reduce((s,r)=>s+r[k],0):null),cite(g.rows[0])]),
      "Totals across supplied affiliates only. Incomplete columns withheld. Jobs are counts.");
  }
  if(p.mode==="Minerals") {
    return table(["Year","Mineral","Market","HHI","Net import %","Issuer","Disclosed use","Confidence",evidence],data.map(r=>{
      check(year(r) && [r.mineral,r.market,r.confidence].every(text) && nn(r.imports) && nn(r.exports) && nn(r.consumption) &&
        (r.issuer===null?r.usage===null:text(r.issuer) && text(r.usage)) && Array.isArray(r.producers) &&
        r.producers.length>0 && r.producers.length<=200 && r.producers.every(x=>text(x?.area) && nn(x.amount)) &&
        new Set(r.producers.map(x=>x.area)).size===r.producers.length,"Verify mineral, area, confidence and production coverage.");
      const sum=r.producers.reduce((s,x)=>s+x.amount,0);
      return [r.year,r.mineral,r.market,sum?r.producers.reduce((s,x)=>s+10000*(x.amount/sum)**2,0):null,
        r.consumption?100*(r.imports-r.exports)/r.consumption:null,r.issuer,r.usage,r.confidence,cite(r)];
    }),"Supplied production HHI and net imports / consumption. No stock adjustment or inferred issuer dependency.");
  }
  if(p.mode==="Policy") {
    const index=new Map();
    const key=(r,m)=>JSON.stringify([r.area,r.series,m]);
    for(const r of data) {
      check(text(r.area) && ["Governance","Uncertainty","Geopolitical risk"].includes(r.series) &&
        text(r.month) && day(r.month+"-01") && r.month<r.published.slice(0,7) && (r.value===null || number(r.value)),
        "Use published monthly index observations.");
      const id=key(r,r.month);
      check(!index.has(id),"Duplicate policy month.");index.set(id,r);
    }
    return table(["Area","Measure","Month","Index","Point change",evidence,"Prior source"],data.map(r=>{
      const prev=index.get(key(r,new Date(Date.parse(r.month+"-01")-86400000).toISOString().slice(0,7)));
      return [r.area,r.series,r.month,r.value,prev?.value!=null && r.value!==null?r.value-prev.value:null,cite(r),prev?cite(prev):null];
    }),"Consecutive monthly changes only. No implied conflict probability.");
  }
  check(p.mode==="Sanctions notices","Choose a documented trade or policy mode.");
  return table(["Authority","Program","Record","Jurisdiction","From","To","Published status","Date window",evidence],
    data.map(r=>{
      check([r.authority,r.program,r.jurisdiction,r.status].every(text) && day(r.start) &&
        (r.end===null || day(r.end) && r.start<=r.end),"Check authority notice reference and validity.");
      return [r.authority,r.program,r.id,r.jurisdiction,r.start,r.end,r.status,
        r.start>through?"Future":r.end && r.end<through?"Ended":"Within dates",cite(r)];
    }),"Program notices only. No person matching or legal clearance.");
}

// USGS Mineral Commodity Summaries 2026 v1.3, Figure 2. These figures
// use the USGS definition, separate from the user's raw trade-flow ratio.
function mineralReliance(through,query="") {
  if(typeof through!=="string" || !/^\d{4}-\d\d-\d\d$/.test(through) ||
     !Number.isFinite(Date.parse(through)) || new Date(through).toISOString().slice(0,10)!==through)
    throw Error("Choose a valid date.");
  if(through<"2026-05-27") return {rows:[],note:"No selected USGS edition available by this date."};
  const records=[
    ["Fluorspar",100,"Mexico, Vietnam, China (including Hong Kong), South Africa"],
    ["Gallium",100,"Canada, Japan, China, Germany"],
    ["Graphite (natural)",100,"China (including Hong Kong), Canada, Mozambique, Mexico"],
    ["Indium",100,"Republic of Korea, Japan, China (including Hong Kong), Canada"],
    ["Manganese",100,"Gabon, South Africa, Malaysia, Australia"],
    ["Mica (natural), sheet",100,"China, Vietnam, Brazil, India"],
    ["Niobium (columbium)",100,"Brazil, Canada"],
    ["Rubidium",100,"China, Germany, Russia"],
    ["Scandium",100,"Japan, China"],
    ["Strontium",100,"Mexico, Germany, China"],
    ["Tantalum",100,"China (including Hong Kong), Australia, Germany, Indonesia"],
    ["Titanium, sponge metal",100,"Japan, Saudi Arabia, Kazakhstan"],
    ["Yttrium",100,"China (including Hong Kong), Germany, Austria, Republic of Korea"],
    ["Bismuth",92,"China (including Hong Kong), Republic of Korea, Germany"],
    ["Potash",92,"Canada, Russia, Israel"],
    ["Antimony, metal and oxide",91,"China, Belgium, Thailand, India"],
    ["Platinum",89,"South Africa, Belgium, Germany, Italy"],
    ["Titanium mineral concentrates",88,"South Africa, Canada, Madagascar, Mozambique"],
    ["Chromium, all forms",79,"South Africa, Kazakhstan, Finland, Canada"],
    ["Cobalt",79,"Norway, Finland, Canada, Japan"]
  ];
  const terms=query.trim().toLowerCase().split(/\s+/);
  const rows=records.filter(([name,,areas])=>terms.every(term=>(name+" "+areas).toLowerCase().includes(term)));
  return {head:["Commodity","US net import reliance · 2025 (%)","Leading import sources · 2021–24"],
    rows,url:"https://pubs.usgs.gov/periodicals/mcs2026/mcs2026.pdf#page=15",
    note:"USGS Mineral Commodity Summaries 2026 · v1.3 · May 27, 2026 · "+rows.length+" of "+records.length+
      " selected commodities. Reliance is a share of US apparent consumption. Source countries cover earlier years. "+
      "Country weights and issuer dependencies are unknown."};
}

function mountTradeExposure(anchor) {
  const panel=tn("details",undefined,"health-section"), bar=tn("div",undefined,"monitor-controls");
  panel.id="trade-exposure";
  const file=tn("input"), date=tn("input"),status=tn("p","","val-note"),output=tn("div"),settings=tn("div",undefined,"monitor-controls");
  status.setAttribute("role","status");file.type="file";file.accept=".json";
  date.type="date";date.max=date.value=report.as_of;
  const field=(name,input,root)=>{
    const label=tn("label",name);input.setAttribute("aria-label",name);label.append(input);root.append(label);
  };
  const local=tn("details"), search=tn("input");
  local.append(tn("summary","Use a private trade file"));
  field("Trade JSON",file,local);
  search.type="search";search.maxLength=100;
  field("Through",date,bar);
  let packet,version=0,inputs={},published=false;
  function draw(){
    output.replaceChildren();status.textContent="";
    if(!packet && !published) return;
    try {
      if(!date.value || !date.validity.valid) throw Error("Choose a date through "+report.as_of+".");
      const assumptions=Object.fromEntries(Object.entries(inputs).map(([name,i])=>[name,i.valueAsNumber]));
      const result=published?mineralReliance(date.value,search.value):tradeExposure({...packet,...assumptions},date.value);
      status.textContent=result.note+" · "+result.rows.length+" results through "+date.value;
      function page(at){
        output.replaceChildren();
        if(published && result.url) {
          const link=tn("a","USGS Figure 2 ↗");
          link.href=result.url;link.target="_blank";link.rel="noopener noreferrer";
          output.append(link);
        }
        if(!result.rows.length) return;
        output.append(terminalTable(result.head,result.rows.slice(at,at+15).map(row=>row.map(x=>
          typeof x==="number"?x.toLocaleString("en-US",{maximumSignificantDigits:8}):x))));
        if(at) output.append(tb("Previous results",()=>page(at-15)));
        if(at+15<result.rows.length) output.append(tb("More results",()=>page(at+15)));
      }
      page(0);
    } catch(e) {status.textContent=e.message;}
  }
  function clear(){
    version++;packet=null;inputs={};published=false;settings.replaceChildren();
    file.value=search.value="";draw();
  }
  search.oninput=draw;
  bar.append(tb("US mineral reliance",()=>{
    clear();
    local.open=false;
    published=true;
    field("Mineral or source country",search,settings);
    draw();
  }));
  date.oninput=draw;
  file.onchange=async()=>{
    const item=file.files[0];clear();const id=version;
    if(!item) return;
    try {
      if(item.size>5000000) throw Error();
      const data=JSON.parse(await item.text());
      if(id!==version) return;
      if(!data) throw Error();
      packet=data;
      if(packet.mode==="Tariffs") for(const [key,name] of [["shockRatePct","Duty %"],["passThroughPct","Pass through %"],["volumeChangePct","Volume Δ %"]]) {
        const input=tn("input");input.type="number";input.step="any";
        if(Number.isFinite(packet[key])) input.value=String(packet[key]);
        input.oninput=draw;inputs[key]=input;field(name,input,settings);
      }
      draw();
    } catch {if(id===version) status.textContent="Use a trade JSON file up to 5 MB.";}
  };
  window.addEventListener("pagehide",clear);
  bar.append(tb("Clear trade",clear));
  const help=tn("details");
  help.append(tn("summary","Trade file fields"));
  for(const line of [
    "Supply mode, method, unit, edition, permitted true and rows with id, published, known and source.",
    "Requirements · year, sectors, coefficients, demand in USD million. Value added · year, economy, partner, industry, domestic, foreign.",
    "Tariffs · hs, origin, destination, start, end, ratePct and customsValue. Minerals · year, mineral, market, confidence, producers (area and amount), imports, exports, consumption, issuer and usage.",
    "Affiliates · home, host, affiliate, industry, year, sales, jobs, capex, valueAdded, research, exports, imports. Policy · area, series, month and value. Sanctions notices · authority, program, jurisdiction, start, end and status."
  ]) help.append(tn("p",line,"val-note"));
  local.append(help);
  panel.append(tn("summary","Trade requirements, tariffs and policy · Mineral reliance"),bar,settings,local,status,output);
  anchor.after(panel);
}
