// Private, user-entered real-investment records. No order execution or broker feed.
const investmentPrefix = 'yelsky.investment.';
let investmentDraftBrain = null;
function investmentRecords() {
  const records=[];
  for (const key of Object.keys(localStorage).filter(key=>key.startsWith(investmentPrefix))) {
    const record=JSON.parse(localStorage.getItem(key));
    if (!record||record.id!==key.slice(investmentPrefix.length))
      throw Error('Investment journal needs review. Export browser data before changing it.');
    records.push(record);
  }
  return records.sort((a,b)=>a.created_at_utc.localeCompare(b.created_at_utc));
}
function investmentToday() {
  return new Intl.DateTimeFormat('sv-SE', {timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
}
function renderInvestmentJournal() {
  const host=$('investment-records'),select=$('investment-fill-decision');
  host.replaceChildren();select.replaceChildren();
  if (terminalState.selected) $('investment-security').value=securityKey(terminalState.selected);
  let records;
  try { records=investmentRecords(); }
  catch (error) { host.append(tn('p',error.message,'val-alert'));return; }
  if (!records.length) host.append(tn('p','No decisions recorded yet. Write one before a real order.','val-note'));
  for (const record of records.filter(r=>r.choice==='invest')) {
    const option=tn('option',record.ticker+' · '+record.created_at_utc.slice(0,10));
    option.value=record.id;select.append(option);
  }
  const exportButton=tb('Download private investment journal JSON',()=>
    saveDownload(JSON.stringify(records,null,2),'yelsky-private-investment-journal.json','application/json'));
  exportButton.classList.add('investment-export');
  host.append(exportButton);
  for (const record of records.slice().reverse()) {
    const card=tn('details',undefined,'health-section'),title=tn('summary',record.ticker+' · '+record.choice.replaceAll('_',' ')+' · '+record.created_at_utc.slice(0,10));
    card.append(title);
    for (const [label,value] of [
      ['Original decision time',record.created_at_utc],['Snapshot',record.snapshot_id],
      ['Financial cutoff',record.cutoff],['Horizon / benchmark',record.horizon+' · '+record.benchmark],
      ['Observed price',record.observed_price+' · '+record.price_date+' · '+record.price_source],
      ['Base / bear value per share',(record.base ?? 'Unavailable')+' / '+(record.bear ?? 'Unavailable')],
      ['Thesis',record.thesis],['Counter thesis and risk',record.counter],
      ['Primary sources',record.sources],['Invalidation / trigger',record.trigger],
      ['Review date',record.review_date]
    ]) card.append(tn('p',label+': '+value,'val-note'));
    if (record.brain_note) card.append(tn('p','Brain note: '+record.brain_note.created_at_utc+
      ' · snapshot '+record.brain_note.snapshot_id+
      ' · '+(record.brain_note.model_source?.method || 'Manually entered valuation'), 'val-note'));
    for (const fill of record.fills || []) card.append(tn('p',
      'Broker-confirmed buy · '+fill.executed_at_utc+' · quantity '+fill.quantity+
      ' · $'+fill.price+' · fee $'+fill.fee+' · reference '+fill.reference,'val-note'));
    host.append(card);
  }
}
function initInvestmentJournal() {
  terminalSecurityOptions($('investment-security'));
  $('investment-from-brain').onclick=()=>{
    const status=$('investment-status'),row=terminalState.selected;
    if (!row) { status.textContent='Select a company in Research terminal first.';return; }
    const notes=readBrainNotes();
    const note=notes.slice().reverse().find(item=>item.ticker===row.ticker);
    if (!note) { status.textContent='Save a dated Brain note for this company first.';return; }
    investmentDraftBrain={key:securityKey(row),created_at_utc:note.created_at_utc,snapshot_id:note.snapshot_id,
      state:note.evaluation?.state || null,model_source:note.evaluation?.model_source || null,
      base:note.evaluation?.assumptions?.base ?? null,bear:note.evaluation?.assumptions?.bear ?? null};
    $('investment-security').value=securityKey(row);
    $('investment-choice').value='watch';
    $('investment-thesis').value=note.thesis || '';
    $('investment-trigger').value=note.missing || '';
    $('investment-review-date').value=note.review_date || '';
    const priceFact=note.evaluation?.facts?.find(fact=>fact.label==='Dated close');
    const quote=priceFact?.value ? {close:priceFact.value,as_of:priceFact.date,source:priceFact.source} : row.market_price;
    $('investment-observed-price').value=Number.isFinite(quote?.close) ? quote.close : '';
    $('investment-price-date').value=quote?.as_of || '';
    $('investment-price-source').value=quote?.source || '';
    $('investment-base').value=note.evaluation?.assumptions?.base ?? '';
    $('investment-bear').value=note.evaluation?.assumptions?.bear ?? '';
    const filing=note.evaluation?.facts?.find(fact=>fact.label==='Latest 10-Q accession')?.value;
    $('investment-sources').value=[...(note.citations||[]),filing?'SEC 10-Q accession '+filing:''].filter(Boolean).join('\n');
    status.textContent='Brain note copied into a new journal draft. Review price, sources, counter thesis, horizon and benchmark before saving.';
  };
  $('investment-decision-form').onsubmit=event=>{
    event.preventDefault();
    const status=$('investment-status');
    try {
      const records=investmentRecords();
      if (records.length>=200) throw Error('Export this journal before adding more than 200 decisions.');
      const key=$('investment-security').value;
      const row=report.rows.find(r=>securityKey(r)===key);
      if (!row) throw Error('Choose a published company.');
      const get=id=>$('investment-'+id).value.trim();
      const price=Number(get('observed-price')),base=get('base')?Number(get('base')):null,
        bear=get('bear')?Number(get('bear')):null,priceDate=get('price-date'),reviewDate=get('review-date');
      if (!Number.isFinite(price)||price<=0||priceDate>investmentToday()||
          !/^\d{4}-\d{2}-\d{2}$/.test(priceDate)) throw Error('Enter a valid observed price and nonfuture date.');
      if (!reviewDate||reviewDate<investmentToday()) throw Error('Choose a current or future review date.');
      if (base!==null&&(!Number.isFinite(base)||base<=0)||bear!==null&&(!Number.isFinite(bear)||bear<0)||
          base!==null&&bear!==null&&bear>base) throw Error('Review base and bear values.');
      if (['horizon','benchmark','price-source','thesis','counter','sources','trigger'].some(id=>!get(id)))
        throw Error('Complete the thesis, opposing case, source references and review plan.');
      const record={id:crypto.randomUUID(),key,ticker:row.ticker,exchange:row.exchange,cik:row.cik,
        created_at_utc:new Date().toISOString(),snapshot_id:report.snapshot_id,cutoff:report.as_of,
        choice:get('choice'),horizon:get('horizon'),benchmark:get('benchmark'),review_date:reviewDate,
        observed_price:price,price_date:priceDate,price_source:get('price-source'),base,bear,
        thesis:get('thesis'),counter:get('counter'),sources:get('sources'),trigger:get('trigger'),
        brain_note:investmentDraftBrain?.key===key && investmentDraftBrain.base===base &&
          investmentDraftBrain.bear===bear ? investmentDraftBrain : null,
        fills:[]};
      localStorage.setItem(investmentPrefix+record.id,JSON.stringify(record));
      investmentDraftBrain=null;
      status.textContent='Original decision saved in this browser. A broker fill must be recorded separately.';
      renderInvestmentJournal();
    } catch(error) { status.textContent=error.message; }
  };
  $('investment-fill-form').onsubmit=event=>{
    event.preventDefault();
    const status=$('investment-fill-status');
    try {
      const records=investmentRecords(),record=records.find(r=>r.id===$('investment-fill-decision').value);
      if (!record||record.choice!=='invest') throw Error('Select an original investment decision.');
      const executed=new Date($('investment-fill-time').value),quantity=Number($('investment-fill-quantity').value),
        price=Number($('investment-fill-price').value),fee=Number($('investment-fill-fee').value),
        reference=$('investment-fill-reference').value.trim();
      if (!Number.isFinite(executed.getTime())||executed.getTime()>Date.now()||
          executed.getTime()<Date.parse(record.created_at_utc)||!Number.isFinite(quantity)||quantity<=0||
          !Number.isFinite(price)||price<=0||!Number.isFinite(fee)||fee<0||!reference)
        throw Error('Enter a broker-confirmed buy after the original decision, with valid quantity, price, fee and reference.');
      const fill={executed_at_utc:executed.toISOString(),quantity,price,fee,reference,recorded_at_utc:new Date().toISOString()};
      if ((record.fills||[]).length>=100) throw Error('Export and reconcile this investment before adding more fills.');
      record.fills=[...(record.fills||[]),fill];
      localStorage.setItem(investmentPrefix+record.id,JSON.stringify(record));
      status.textContent='Confirmed buy recorded from your manual entry. Reconcile against the broker statement.';
      renderInvestmentJournal();
    } catch(error) { status.textContent=error.message; }
  };
}
