// Embedded into each report so downloaded dashboards also work offline.
function scenarioDCF(revenue,a){
  if(!Number.isFinite(revenue)||revenue<=0)throw Error('Positive annual revenue is required.');
  const bounds={revenue_growth:[-.3,.5],operating_margin:[-1,1],tax_rate:[0,.6],fcff_to_nopat:[-5,5],discount_rate:[.01,1],terminal_growth:[-.05,.1],net_debt:[-1e15,1e15],shares:[0,1e15],years:[1,15],ev_ebitda_multiple:[0,100],ebitda_margin:[-1,2]};
  for(const [key,[lo,hi]] of Object.entries(bounds))if(!Number.isFinite(a[key])||a[key]<lo||a[key]>hi)throw Error('Invalid '+key.replaceAll('_',' ')+'.');
  if(!Number.isInteger(a.years)||a.discount_rate<=a.terminal_growth)throw Error('Use whole forecast years and a discount rate above terminal growth.');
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
function weightedScenario(screen,weights,minimum){
  // Keep the saved run's eligibility and peer population fixed.
  if(screen.score===null)return null;
  const total=Object.values(weights).reduce((a,b)=>a+b,0);let covered=0,score=0;
  if(total<=0)return null;
  for(const [factor,w] of Object.entries(weights)){const c=screen.components?.[factor];if(c){covered+=w;score+=w*c.percentile;}}
  return covered>0&&covered/total+1e-8>=minimum?Math.round(score/covered*100)/100:null;
}
function saveDownload(text,name,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function action(text,fn){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=text;b.onclick=fn;return b;}
function appendModel(box,row){
  box.append(heading('Build a financial model'));
  const panel=document.createElement('section');panel.className='workbench';box.append(panel);
  const link=document.createElement('a');link.href='https://www.sec.gov/edgar/browse/?CIK='+encodeURIComponent(row.cik);link.target='_blank';link.rel='noopener noreferrer';link.textContent='Verify SEC filings ↗';panel.append(link);
  if(!row.model?.defaults){panel.append(line('Model unavailable',row.model?.reason||'Rebuild this report to include model inputs.'));return;}
  const note=document.createElement('p');note.textContent='Editable operating-company DCF and EV/EBITDA exit-multiple scenarios based on annual SEC facts through '+report.as_of+'. The exit multiple is an analyst input, not a sourced peer multiple. Cash flow conversion is an approximation of FCFF. Assumptions are scenarios, not company guidance. '+row.model.warnings.join(' ');panel.append(note);
  const form=document.createElement('form'),grid=document.createElement('div');grid.className='workbench-grid';form.append(grid);panel.append(form);const inputs={};
  for(const [key,value] of Object.entries(row.model.defaults)){const label=document.createElement('label'),input=document.createElement('input');label.textContent=key.replaceAll('_',' ')+(key==='shares'?' (0 = unknown)':'');input.type='number';input.step=key==='years'?'1':'any';input.required=true;input.value=value;label.append(input);grid.append(label);inputs[key]=input;}
  const result=document.createElement('div');result.setAttribute('aria-live','polite');panel.append(result);let current=null;
  function calculate(){try{if(Object.values(inputs).some(i=>i.value.trim()===''))throw Error('Complete all assumptions.');const a=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,Number(i.value)]));current={a,...scenarioDCF(row.metrics.revenue,a)};result.replaceChildren(line('DCF enterprise value',money(current.enterprise)),line('DCF equity value',money(current.equity)),line('DCF value per share',current.perShare===null?'Enter verified diluted shares':money(current.perShare)),line('EV/EBITDA exit scenario',current.exitEnterprise===null?'Enter a positive EBITDA margin':money(current.exitEnterprise)),line('EV/EBITDA equity value',money(current.exitEquity)),line('EV/EBITDA value per share',current.exitPerShare===null?'Enter a positive EBITDA margin and verified shares':money(current.exitPerShare)));}catch(e){current=null;result.textContent=e.message;}}
  form.addEventListener('input',calculate);form.onsubmit=e=>e.preventDefault();calculate();
  panel.append(action('Download model CSV',()=>{calculate();if(!current)return;const lines=[['Valuation scenarios',row.ticker],['Decision cutoff',report.as_of],['Annual period',row.period_end],...Object.entries(current.a),['Year','Revenue USD','Approximate FCFF USD','Present value USD'],...current.forecast.map(f=>[f.year,f.revenue,f.cash,f.discounted]),['DCF enterprise value',current.enterprise],['DCF equity value',current.equity],['DCF per share',current.perShare??'Unknown'],['Exit EV/EBITDA enterprise value',current.exitEnterprise??'Unavailable'],['Exit EV/EBITDA equity value',current.exitEquity??'Unavailable'],['Exit EV/EBITDA per share',current.exitPerShare??'Unavailable'],['Source','https://www.sec.gov/edgar/browse/?CIK='+row.cik]];const csv=lines.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');saveDownload(csv,row.ticker+'-valuation-scenarios.csv','text/csv');}));
}
function setupWeights(){
  const panel=$('workbench');panel.replaceChildren(heading('Customize '+strategy+' weights'));
  const info=document.createElement('p');info.textContent='Change factor weights to explore rankings using saved peer percentiles. Original exclusions stay in place; missing factors must meet the saved coverage threshold. Browser scenarios do not overwrite saved research runs. Data cutoff: '+report.as_of+'.';panel.append(info);
  const spec=report.screen_configs?.[strategy];if(!spec?.weights){panel.append(line('Weights unavailable','Run screens and regenerate the report first.'));return;}
  const grid=document.createElement('div');grid.className='workbench-grid';panel.append(grid);const inputs={};
  for(const [key,w] of Object.entries(spec.weights)){const label=document.createElement('label'),input=document.createElement('input');label.textContent=key.replaceAll('_',' ')+' (%)';input.type='number';input.min=0;input.max=100;input.step='any';input.value=w*100;label.append(input);grid.append(label);inputs[key]=input;}
  const status=document.createElement('p');status.setAttribute('aria-live','polite');panel.append(status);
  panel.append(action('Apply custom weights',()=>{const weights=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,Number(i.value)]));if(Object.values(inputs).some(i=>i.value.trim()==='')||Object.values(weights).some(w=>!Number.isFinite(w)||w<0||w>100)||!Object.values(weights).some(w=>w>0)){status.textContent='Use weights from 0 to 100 with at least one positive weight.';return;}
    for(const row of report.rows){const s=row.screens[strategy];s.score=weightedScenario(originalScreens.get(row)[strategy],weights,spec.min_weight_coverage);s.reason=s.score===null?(originalScreens.get(row)[strategy].reason==='screened'?'insufficient_factor_coverage':originalScreens.get(row)[strategy].reason):'browser_scenario';delete s.rank;}
    status.textContent='Custom browser scenario applied. Saved run identifiers and CSV download refer to the original run. Reset to return to saved rankings.';page=0;render();
  }),action('Reset saved rankings',()=>{for(const row of report.rows)row.screens[strategy]=structuredClone(originalScreens.get(row)[strategy]);page=0;render();setupWeights();}));
}
if(typeof document!=='undefined'){
  const originalScreens=new Map(report.rows.map(r=>[r,structuredClone(r.screens)]));
  // Retain original results for reversible browser-only scenarios.
  globalThis.originalScreens=originalScreens;
  setupWeights();for(const btn of document.querySelectorAll('[data-strategy]'))btn.addEventListener('click',setupWeights);
}
