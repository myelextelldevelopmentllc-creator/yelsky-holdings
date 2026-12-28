// Private, user-entered real-investment records. No order execution or broker feed.
const investmentPrefix = 'yelsky.investment.';
let investmentDraftBrain = null;
function investmentRecords() {
  const records=[];
  for (const key of Object.keys(localStorage).filter(key=>key.startsWith(investmentPrefix))) {
    const record=JSON.parse(localStorage.getItem(key));
    if (!record || record.id!==key.slice(investmentPrefix.length) ||
        typeof record.created_at_utc!=="string" || typeof record.review_date!=="string" ||
        !["invest","watch","no_trade"].includes(record.choice) ||
        [record.fills,record.sales].some(items=>items!==undefined &&
          (!Array.isArray(items) || items.some(f=>!f || typeof f.reference!=="string"))))
      throw Error('Investment journal needs review. Export browser data before changing it.');
    records.push(record);
  }
  return records.sort((a,b)=>a.created_at_utc.localeCompare(b.created_at_utc));
}
function investmentToday() {
  return new Intl.DateTimeFormat('sv-SE', {timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
}
// Private USD confirmations only. Replay within a decision, never across listings
// or accounts. Existing records keep their buy-only fills array unchanged.
function investmentLots(record, now) {
  const {fills:buys=[],sales=[]}=record;
  const created=Date.parse(record.created_at_utc);
  if (!Array.isArray(buys) || !Array.isArray(sales) || buys.length+sales.length>100 ||
      !Number.isFinite(now) || !Number.isFinite(created) || created>now || record.choice!=="invest")
    throw Error("Review this decision before reconciling.");
  const seen=new Set(), lots=[], closed=[];
  let open=0, realized=0;
  const events=[...buys.map(fill=>({fill,sale:false})),...sales.map(fill=>({fill,sale:true}))];
  events.sort((a,b)=>Date.parse(a.fill.executed_at_utc)-Date.parse(b.fill.executed_at_utc));
  let previous;
  for (const {fill,sale} of events) {
    const when=Date.parse(fill.executed_at_utc), units=Math.round(fill.quantity*1e6);
    if (!Number.isFinite(when) || when<created || when>now ||
        new Date(when).toISOString()!==fill.executed_at_utc ||
        !Number.isSafeInteger(units) || units<=0 || units/1e6!==fill.quantity ||
        !Number.isFinite(fill.price) || fill.price<=0 || !Number.isFinite(fill.fee) || fill.fee<0 ||
        typeof fill.reference!=="string" || !fill.reference.trim())
      throw Error("Check confirmation dates, amounts and quantities (up to six decimals).");
    if (seen.has(fill.reference.trim())) throw Error("Confirmation reference already recorded.");
    seen.add(fill.reference.trim());
    if (previous===when) throw Error("Confirmations need distinct execution times for FIFO.");
    previous=when;
    const gross=fill.price*fill.quantity;
    if (!Number.isSafeInteger(open+units) || gross+fill.fee>1e12)
      throw Error("Confirmation exceeds the journal limits.");
    if (!sale) {
      lots.push({units,cost:gross+fill.fee,reference:fill.reference});
      open+=units;
      continue;
    }
    if (units>open) throw Error("Sale exceeds shares available for this decision at execution.");
    let left=units, basis=0;
    const matched=[];
    while (left) {
      const lot=lots[0], take=Math.min(left,lot.units), cost=lot.cost*(take/lot.units);
      matched.push({reference:lot.reference,quantity:take/1e6,cost});
      basis+=cost;
      left-=take;
      lot.units-=take;
      lot.cost-=cost;
      if (!lot.units) lots.shift();
    }
    open-=units;
    const net=gross-fill.fee, gain=net-basis;
    closed.push({fill,matched,basis,net,gain});
    realized+=gain;
  }
  return {quantity:open/1e6,cost:lots.reduce((sum,l)=>sum+l.cost,0),realized,closed};
}

function investmentFiling(row, cutoff, today) {
  const cap=row?.reported_shares;
  function date(s) {
    return typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
      Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  }
  if (!cap || !Number.isSafeInteger(cap.shares) || cap.shares<1 ||
      !date(cap.shares_date) || !date(cap.shares_filed) || !date(cutoff) || !date(today) ||
      cap.shares_date>cap.shares_filed || cap.shares_filed>=cutoff || cap.shares_filed>today ||
      !/^\d{1,10}$/.test(row.cik) || !Number(row.cik) ||
      typeof cap.accession!=="string" || !/^\d{10}-\d{2}-\d{6}$/.test(cap.accession)) return null;
  const url="https://www.sec.gov/Archives/edgar/data/"+Number(row.cik)+"/"+
    cap.accession.replaceAll("-","")+"/"+cap.accession+"-index.htm";
  return cap.filing_url===url || cap.filing_url===url+"l" ? cap : null;
}

function investmentBook(records, rows, cutoff, today, now) {
  const listings=new Map();
  for (const row of rows) {
    const key=securityKey(row);
    listings.set(key,listings.has(key)?null:row);
  }
  const references=new Set(), duplicates=new Set();
  for (const record of records) {
    for (const fill of [...(record.fills || []), ...(record.sales || [])]) {
      const ref=fill.reference.trim();
      if (references.has(ref)) duplicates.add(ref);
      references.add(ref);
    }
  }
  return records.map(record=>{
    const row=record.key===securityKey(record) && listings.get(record.key);
    const source=investmentFiling(row,cutoff,today);
    const notices=[];
    if (!row) notices.push("Check listing");
    const created=Date.parse(record.created_at_utc), review=Date.parse(record.review_date);
    const validDates=Number.isFinite(created) && created<=now &&
      new Date(created).toISOString()===record.created_at_utc &&
      Number.isFinite(review) && new Date(review).toISOString().slice(0,10)===record.review_date;
    const duplicate=[...(record.fills || []), ...(record.sales || [])].some(f=>duplicates.has(f.reference.trim()));
    if (duplicate) notices.push("Duplicate confirmation");
    if (!validDates) notices.push("Check decision dates");
    else if (record.review_date<=today) notices.push(record.review_date===today?"Due today":"Overdue");
    // Published SEC snapshots exclude the cutoff day itself.
    if (source && source.shares_filed>=record.cutoff) notices.push("New share filing");
    let position=null;
    if (row && validDates && !duplicate && record.choice==="invest") {
      try { position=investmentLots(record,now); }
      catch { notices.push("Reconcile fills"); }
    }
    return {record,source,notices,position,listed:Boolean(row)};
  }).sort((a,b)=>a.record.review_date.localeCompare(b.record.review_date));
}

function investmentUSD(value) {
  return value==null?"—":value.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
}

function investmentSourceLink(source) {
  const link=tn("a",source.shares_filed+" ↗");
  link.href=source.filing_url;
  link.target="_blank";
  link.rel="noopener noreferrer";
  link.title="SEC · "+source.accession+" · "+source.shares.toLocaleString("en-US")+" shares as of "+source.shares_date;
  return link;
}

// Filter the confirmed execution stream only after the full decision has
// reconciled. This is a restated history, not a log of when entries were typed.
function investmentCashPath(entries,through) {
  if(typeof through!=="string" || !/^\d{4}-\d\d-\d\d$/.test(through) ||
     !Number.isFinite(Date.parse(through)) || new Date(through).toISOString().slice(0,10)!==through)
    throw Error("Choose an execution date.");
  const events=[], references=new Set();
  for(const {record,position,listed} of entries) {
    if(record.choice!=="invest") {
      if(record.fills?.length || record.sales?.length) throw Error("Check confirmations on watch decisions.");
      continue;
    }
    if(!listed || !position || record.deleted || record.tombstone || (record.currency!=null && record.currency!=="USD"))
      throw Error("Reconcile the selected decisions before comparing cash flows.");
    const add=(fill,sale)=>{
      if(fill.deleted || fill.tombstone || (fill.currency!=null && fill.currency!=="USD"))
        throw Error("Check confirmation status and currency.");
      const ref=fill.reference.trim();
      if(references.has(ref)) throw Error("Confirmation reference already recorded.");
      references.add(ref);
      if(fill.executed_at_utc.slice(0,10)>through) return;
      const gross=fill.quantity*fill.price;
      events.push({record,fill,side:sale?"Sale":"Buy",gross,
        change:sale?sale.net:-(gross+fill.fee),basis:sale?.basis??null,gain:sale?.gain??null,
        matched:sale?.matched??[]});
    };
    for(const fill of record.fills||[]) add(fill,null);
    for(const sale of position.closed) add(sale.fill,sale);
  }
  events.sort((a,b)=>a.fill.executed_at_utc.localeCompare(b.fill.executed_at_utc)||
    a.fill.reference.localeCompare(b.fill.reference));
  let fees=0,cash=0,realized=0,cost=0,buys=0,sales=0;
  for(const event of events) {
    fees+=event.fill.fee;
    cash+=event.change;
    if(event.side==="Buy") {buys+=event.gross;cost-=event.change;}
    else {sales+=event.gross;cost-=event.basis;realized+=event.gain;}
    if(!Number.isFinite(buys+sales+fees) || buys+sales+fees>1e13 ||
       Math.abs(cash+cost-realized)>0.005 || cost< -0.005)
      throw Error("Cash, cost and realized results do not reconcile to the cent.");
    event.cumulative=cash;
  }
  return {events,fees,cash,realized,cost:Math.max(cost,0),buys,sales};
}

function investmentCashView(entries,cards) {
  const panel=tn("details"),controls=tn("div",undefined,"monitor-controls"),body=tn("div");
  panel.id="investment-cash-path";
  const choose=tn("select"), end=tn("input"), status=tn("p","","val-note");
  const decisions=entries.filter(e=>e.record.choice==="invest");
  const label=(name,control)=>{
    const el=tn("label",name+" ");
    el.append(control);controls.append(el);
  };
  choose.add(new Option("All shown decisions",""));
  decisions.forEach(({record:r},i)=>choose.add(new Option(r.ticker+" · "+r.exchange+" · "+r.created_at_utc,String(i))));
  end.type="date";end.value=end.max=new Date().toISOString().slice(0,10);
  label("Confirmation scope",choose);
  label("Executed through UTC",end);
  status.setAttribute("role","status");
  function draw() {
    body.replaceChildren();
    try {
      if(!end.value || end.value>end.max) throw Error("Choose a date through today in UTC.");
      const shown=choose.value===""?entries:[decisions[Number(choose.value)]];
      const path=investmentCashPath(shown,end.value);
      if(!path.events.length) {
        status.textContent="No confirmed executions in this selection.";
        return;
      }
      const usd=investmentUSD;
      status.textContent=path.events.length+" confirmations · Gross sales "+usd(path.sales)+" − gross purchases "+
        usd(path.buys)+" − fees "+usd(path.fees)+" = net cash change "+usd(path.cash)+
        " · Net cash change + open cost "+usd(path.cost)+" = realized P/L "+usd(path.realized)+" USD";
      body.append(terminalTable(["Executed UTC","Listing","Side","Reference","Shares","Gross","Fee","Net change",
        "Running change","FIFO cost","Realized P/L","Matched buys"],
        path.events.map(({record:r,fill:f,side,gross,change,cumulative,basis,gain,matched})=>[
          f.executed_at_utc,r.ticker+" · "+r.exchange,side,f.reference,f.quantity,usd(gross),usd(f.fee),
          usd(change),usd(cumulative),usd(basis),usd(gain),
          matched.map(m=>m.reference+" × "+m.quantity+" ("+usd(m.cost)+")").join(", ")||"—"
        ])));
      if(shown.length===1) body.append(tb("Review original decision",()=>{
        const card=cards.get(shown[0].record);
        card.open=true;card.querySelector("summary").focus();
        card.scrollIntoView({block:"center"});
      }));
    } catch(error){status.textContent=error.message;}
  }
  choose.onchange=end.oninput=draw;
  controls.append(tb("Reset cash view",()=>{choose.value="";end.value=end.max;draw();}));
  panel.append(tn("summary","Confirmation cash flows · USD"),controls,
    tn("p","Restated from current entries by execution time. Scope follows the current journal filter. Running change starts at zero. Excludes starting cash, transfers and income. No account balance inferred. Values round independently to cents.","val-note"),
    status,body);
  panel.ontoggle=()=>{if(panel.open) draw();};
  return panel;
}

function renderInvestmentBook(records, cards) {
  const panel=$("investment-book"), issuer=$("investment-security");
  const today=investmentToday(), book=investmentBook(records,report.rows,report.as_of,today,Date.now());
  const filter=$("investment-filter"), result=$("investment-positions");
  const matches=report.rows.filter(r=>securityKey(r)===issuer.value);
  const row=matches.length===1?matches[0]:null;
  const source=investmentFiling(row,report.as_of,today);
  const context=$("investment-evidence");
  context.replaceChildren((row?.ticker || "Select company")+" · SEC snapshot "+report.as_of+" · ");
  if (source) context.append(source.shares.toLocaleString("en-US")+" issuer shares at "+source.shares_date+
    " · filed ",investmentSourceLink(source));
  else context.append("No eligible reported share filing");
  const attention=book.filter(e=>e.notices.length);
  $("investment-notices").textContent=attention.length+" of "+book.length+
    " decisions need attention · "+today+" ET · in this journal only";
  function draw() {
    const shown=filter.value==="notice"?attention:filter.value==="issuer"?
      book.filter(e=>e.listed && e.record.key===issuer.value):filter.value==="open"?book.filter(e=>e.position?.quantity>0):book;
    result.replaceChildren();
    if (!shown.length) {
      result.append(tn("p","No matching decisions.","val-note"));
      return;
    }
    const trades=shown.filter(e=>e.record.choice==="invest");
    if (trades.length) {
      if (trades.some(e=>!e.position)) result.append(tn("p","Totals withheld until fills are reconciled.","val-alert"));
      else {
        const sum=field=>investmentUSD(trades.reduce((n,e)=>n+e.position[field],0));
        result.append(tn("p","Shown decisions · Open cost USD "+sum("cost")+" · Realized P/L USD "+sum("realized"),"val-note"));
      }
    }
    result.append(terminalTable(["Decision","Review ET","Notices","Open shares","Cost USD","Realized USD","Share filing"],
      shown.map(({record:r,notices,position:p,source})=>{
        const open=tb(r.ticker+" · "+r.exchange+" · "+r.created_at_utc.slice(0,10),()=>{
          const card=cards.get(r);
          card.open=true;
          card.querySelector("summary").focus();
          card.scrollIntoView({block:"center"});
        });
        return [open,r.review_date,notices.join(" · ")||"—",p?.quantity,investmentUSD(p?.cost),
          investmentUSD(p?.closed.length?p.realized:null),source?investmentSourceLink(source):null];
      })));
    if (trades.length) result.append(investmentCashView(shown,cards));
  }
  filter.onchange=draw;
  panel.hidden=false;
  draw();
  return book;
}

// An unsaved decision belongs to the selected listing. Updating the dropdown
// alone (including via a command) must never relabel prices or investment notes.
function selectInvestmentDraft(key, replace=false) {
  const issuer=$("investment-security"), form=$("investment-decision-form");
  if (!replace && form.dataset.listing===key) return;
  form.reset();
  issuer.value=key;
  form.dataset.listing=issuer.value;
  investmentDraftBrain=null;
  $("investment-status").textContent="";
  $("investment-fill-status").textContent="";
}
function renderInvestmentJournal(followTerminal=true) {
  const host=$('investment-records'),select=$('investment-fill-decision');
  host.replaceChildren();select.replaceChildren(new Option("Select a decision",""));
  $("investment-book").hidden=true;
  $("investment-positions").replaceChildren();
  $("investment-evidence").replaceChildren();
  $("investment-fill-form").reset();
  $("investment-fill-side").onchange();
  selectInvestmentDraft(followTerminal && terminalState.selected ?
    securityKey(terminalState.selected) : $("investment-security").value);
  $('proxy-review')?.syncIssuer();
  $('grant-review')?.syncIssuer();
  $('issuer-disclosures')?.syncIssuer();
  let records;
  try { records=investmentRecords(); }
  catch (error) { host.append(tn('p',error.message,'val-alert'));return; }
  if (!records.length) host.append(tn('p','No decisions recorded yet. Write one before a real order.','val-note'));
  const cards=new Map(), book=renderInvestmentBook(records,cards);
  const positions=new Map(book.map(e=>[e.record,e.position]));
  select.originals=new Map();
  for (const {record,position,listed} of book) {
    if (!listed || !position || record.key!==$("investment-security").value) continue;
    select.originals.set(record.id,JSON.stringify(record));
    const option=tn('option',record.ticker+' · '+record.exchange+' · '+record.created_at_utc+
      ' · '+position.quantity+' open');
    option.value=record.id;select.append(option);
  }
  const exportButton=tb('Download private investment journal JSON',()=>
    saveDownload(JSON.stringify(records,null,2),'yelsky-private-investment-journal.json','application/json'));
  exportButton.classList.add('investment-export');
  host.append(exportButton);
  for (const record of records.slice().reverse()) {
    const card=tn('details',undefined,'health-section'),title=tn('summary',record.ticker+' · '+record.choice.replaceAll('_',' ')+' · '+record.created_at_utc.slice(0,10));
    cards.set(record,card);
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
    const position=positions.get(record);
    if (position?.closed.length) {
      card.append(terminalTable(["Sale UTC","Reference","Shares","Price USD","Fee USD","Net USD","FIFO cost USD","P/L USD"],
        position.closed.map(({fill:f,basis,net,gain})=>[f.executed_at_utc,f.reference,f.quantity,
          f.price,f.fee,investmentUSD(net),investmentUSD(basis),investmentUSD(gain)])));
      for (const sale of position.closed) card.append(tn("p","Sale "+sale.fill.reference+" · Matched buys "+
        sale.matched.map(m=>m.reference+" × "+m.quantity+" ($"+investmentUSD(m.cost)+")").join(", "),"val-note"));
    }
    host.append(card);
  }
}
function initInvestmentJournal() {
  terminalSecurityOptions($('investment-security'));
  const panel=tn("section",undefined,"health-section"), filter=tn("select"), heading=tn("p","","val-note");
  panel.id="investment-book";
  heading.id="investment-notices";
  heading.setAttribute("role","status");
  filter.id="investment-filter";
  for (const [v,label] of [["all","All decisions"],["issuer","Selected listing"],["notice","Needs attention"],["open","Open shares"]])
    filter.add(new Option(label,v));
  const controls=tn("div",undefined,"scan-grid"), field=tn("label","Journal view ");
  field.append(filter);
  controls.append(field,tb("Refresh journal",()=>renderInvestmentJournal(false)));
  const result=tn("div"), context=tn("p","","val-note");
  result.id="investment-positions";
  context.id="investment-evidence";
  panel.append(heading,controls,result,tn("p","Manual USD confirmations · FIFO within each decision, fees included. "+
    "Assumes unchanged shares. Excludes distributions, taxes and corporate actions. Cost is not market value.","val-note"),context);
  $("investment-from-brain").before(panel);
  const form=$("investment-fill-form"), side=tn("select"), label=tn("label","Confirmation type ");
  side.id="investment-fill-side";
  side.add(new Option("Buy","buy"));
  side.add(new Option("Sale","sale"));
  label.append(side);
  form.prepend(label);
  form.parentElement.querySelector("summary").textContent="Record a broker-confirmed buy or sale · selected listing";
  side.onchange=()=>{ form.querySelector("button").textContent="Record confirmed "+side.value; };
  // A company-qualified JOURNAL command can change selection after opening the tab.
  new MutationObserver(()=>{
    if (terminalState.tab==="investments" && !$("view-terminal").hidden &&
        terminalState.selected && securityKey(terminalState.selected)!==$("investment-security").value)
      renderInvestmentJournal();
  }).observe($("terminal-selected"),{childList:true});
  $("investment-security").addEventListener("change",()=>{
    renderInvestmentJournal(false);
  });
  initProxyReview();
  initGrantReview();
  initIssuerDisclosures();
  $('investment-from-brain').onclick=()=>{
    const status=$('investment-status'),row=terminalState.selected;
    if (!row) { status.textContent='Select a company in Research terminal first.';return; }
    const notes=readBrainNotes();
    const note=notes.slice().reverse().find(item=>item.ticker===row.ticker);
    if (!note) { status.textContent='Save a dated Brain note for this company first.';return; }
    if (report.rows.filter(item=>item.ticker===row.ticker).length!==1 || note.snapshot_id!==report.snapshot_id) {
      status.textContent="Confirm the issuer and snapshot before copying this ticker-only note.";
      return;
    }
    selectInvestmentDraft(securityKey(row),true);
    investmentDraftBrain={key:securityKey(row),created_at_utc:note.created_at_utc,snapshot_id:note.snapshot_id,
      state:note.evaluation?.state || null,model_source:note.evaluation?.model_source || null,
      base:note.evaluation?.assumptions?.base ?? null,bear:note.evaluation?.assumptions?.bear ?? null};
    renderInvestmentJournal(false);
    $('proxy-review').syncIssuer();
    $('grant-review').syncIssuer();
    $('issuer-disclosures').syncIssuer();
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
      if (key!==$("investment-decision-form").dataset.listing) throw Error("Re-select this company.");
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
      renderInvestmentJournal(false);
    } catch(error) { status.textContent=error.message; }
  };
  $('investment-fill-form').onsubmit=event=>{
    event.preventDefault();
    const status=$('investment-fill-status');
    try {
      const records=investmentRecords(),record=records.find(r=>r.id===$('investment-fill-decision').value);
      if (!record||record.choice!=='invest') throw Error('Select an original investment decision.');
      const select=$("investment-fill-decision");
      if (record.key!==$("investment-security").value || select.originals.get(record.id)!==JSON.stringify(record))
        throw Error("Decision changed. Refresh journal before recording a confirmation.");
      const sale=$("investment-fill-side").value==="sale";
      const executed=new Date($('investment-fill-time').value),quantity=Number($('investment-fill-quantity').value),
        price=Number($('investment-fill-price').value),fee=Number($('investment-fill-fee').value),
        reference=$('investment-fill-reference').value.trim();
      if (!Number.isFinite(executed.getTime())||executed.getTime()>Date.now()||
          executed.getTime()<Date.parse(record.created_at_utc)||!Number.isFinite(quantity)||quantity<=0||
          !Number.isFinite(price)||price<=0||!Number.isFinite(fee)||fee<0||!reference)
        throw Error('Enter a broker-confirmed trade after the original decision, with valid quantity, price, fee and reference.');
      const fill={executed_at_utc:executed.toISOString(),quantity,price,fee,reference,recorded_at_utc:new Date().toISOString()};
      if (records.some(r=>[...(r.fills||[]),...(r.sales||[])].some(f=>f.reference.trim()===reference)))
        throw Error("Confirmation reference already recorded.");
      const field=sale?"sales":"fills";
      record[field]=[...(record[field]||[]),fill];
      investmentLots(record,Date.now());
      localStorage.setItem(investmentPrefix+record.id,JSON.stringify(record));
      status.textContent="Confirmed "+(sale?"sale":"buy")+" recorded from your manual entry. Reconcile against the broker statement.";
      renderInvestmentJournal(false);
    } catch(error) { status.textContent=error.message; }
  };
}

// Local diligence only. Never parse a filing as active HTML or include it in a decision.
function definitiveProxy(source, issuer, through) {
  const date = s => typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
  if (!date(through) || typeof source !== "string" || source.length > 25000000)
    throw Error("Check the filing cutoff and 25 MB submission limit.");
  const header = source.match(/<SEC-HEADER>([\s\S]*?)<\/SEC-HEADER>/i)?.[1];
  if (!header) throw Error("Use a complete EDGAR submission text file.");
  const lines = header.split(/\r?\n/).map(line => line.trim());
  function field(label) {
    const matches = lines.filter(line => line.startsWith(label + ":"));
    if (matches.length !== 1) throw Error("Missing or ambiguous " + label + ".");
    return matches[0].slice(label.length + 1).trim();
  }
  const cik = field("CENTRAL INDEX KEY"), accession = field("ACCESSION NUMBER");
  if (!/^\d{10}$/.test(cik) || !Number(cik) || cik !== String(issuer).padStart(10,"0"))
    throw Error("The filing issuer must match the selected company.");
  const form = field("CONFORMED SUBMISSION TYPE");
  if (!/^DEF 14A(?:\/A)?$/.test(form)) throw Error("Use a definitive DEF 14A or DEF 14A/A proxy.");
  const stamp = field("FILED AS OF DATE");
  const filed = stamp.replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3");
  if (!date(filed) || filed > through) throw Error("Invalid filing date or after the cutoff.");
  if (!/^\d{10}-\d{2}-\d{6}$/.test(accession)) throw Error("Invalid SEC accession.");
  const url = "https://www.sec.gov/Archives/edgar/data/" + Number(cik) + "/" +
    accession.replaceAll("-","") + "/" + accession + "-index.htm";
  const docs = source.split(/<DOCUMENT>/i).slice(1).map(d => d.split(/<\/DOCUMENT>/i,1)[0]);
  const primary = docs.filter(d => d.match(/^[ \t]*<TYPE>([^\r\n]+)/im)?.[1].trim() === form &&
    /^[ \t]*<SEQUENCE>1[ \t]*\r?$/im.test(d));
  const raw = primary.length === 1 && primary[0].match(/<TEXT>([\s\S]*?)<\/TEXT>/i)?.[1];
  if (!raw) throw Error("Expected one matching primary proxy with text.");
  const body = raw.replace(/<!--[\s\S]*?-->/g," ")
    .replace(/<(script|style|ix:header|ix:hidden)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ");
  function clean(text) {
    return text.replace(/<[^<>]*>/g," ").replace(/&(?:nbsp|#160|#xa0);/gi," ")
      .replace(/&(?:rsquo|#8217);/gi,"’").replace(/&(?:ndash|#8211);/gi,"–")
      .replace(/&(?:mdash|#8212);/gi,"—").replace(/&amp;/gi,"&")
      .replace(/\s+/g," ").trim();
  }
  const topics = [
    ["Management and board",/\b(?:director nominees?|election of directors|board of directors|directors? since|executive officers?|principal occupation|director qualifications)\b/i],
    ["Executive compensation",/\b(?:summary compensation|named executive officers?|executive compensation|compensation discussion|pay versus performance|stock awards|option awards|salary)\b/i],
    ["Governance",/\b(?:corporate governance|director independence|independent directors?|compensation committee|governance committee|audit committee|nominating committee|board leadership|board oversight|related (?:party|person) transactions|code of ethics|voting (?:rights|standard))\b/i],
  ];
  const sections = topics.map(([name]) => ({name,tables:[],passages:[]}));
  // Preserve the original row and unit labels. Do not assign values from merged
  // cells to a guessed column, aggregate pay or promote a nominee to director.
  const tags = /<\/?(?:table|tr|td|th)\b[^<>]*>/gi;
  let depth = 0, number = 0, start = 0, row, rows, cellStart, preceding = "", count = 0, merged;
  for (const token of body.matchAll(tags)) {
    if (++count > 180000) throw Error("Too many table elements.");
    const tag = token[0].match(/^<\/?(\w+)/)[1].toLowerCase();
    const closing = token[0][1] === "/";
    if (tag === "table") {
      if (!closing) {
        if (depth) merged=true;
        if (!depth++) {
          preceding = clean(body.slice(Math.max(start,token.index-650),token.index)).slice(-240);
          rows = []; number++; row = null; merged = false;
        }
      } else if (depth && !--depth) {
        start = token.index + token[0].length;
        if (rows.length < 2) continue;
        const head = rows.slice(0,4).flat().join(" ").slice(0,1500);
        for (const [i,[,pattern]] of topics.entries()) {
          if (!pattern.test(head) && !pattern.test(preceding)) continue;
          if (sections[i].tables.length >= 60 || rows.length > 500)
            throw Error("Too many candidate tables or rows. Check the source directly.");
          sections[i].tables.push({number,preceding,rows,merged});
        }
      }
    } else if (depth === 1) {
      if (tag === "tr") {
        if (!closing) { row = []; cellStart = null; }
        else if (row) { if (row.some(Boolean)) rows.push(row); row = null; }
      } else if (row) {
        if (!closing) {
          cellStart = token.index + token[0].length;
          if (/\b(?:colspan|rowspan)\s*=/i.test(token[0])) merged=true;
        }
        else if (cellStart != null) {
          row.push(clean(body.slice(cellStart,token.index)));
          cellStart = null;
        }
      }
    }
  }
  const paragraphs = body.replace(/<\/?(?:div|p|h[1-6]|li|br|tr)\b[^<>]*>/gi,"\n").split(/\r?\n/);
  for (let i=0; i<paragraphs.length; i++) {
    const line = clean(paragraphs[i]);
    if (line.length < 35 || /<\/?t[dh]\b/i.test(paragraphs[i])) continue;
    for (const [j,[,pattern]] of topics.entries())
      if (pattern.test(line)) sections[j].passages.push({line:i+1,text:line});
  }
  return {cik,accession,form,filed,url,sections};
}

// Extract literal fields from aligned proxy tables. Never fill a blank person from another row.
function proxyFields(table,topic,filing) {
  const [headers,...rows]=table.rows;
  if (table.merged || !headers || headers.length>20 || rows.some(r=>r.length!==headers.length)) return [];
  const normalized=headers.map(h=>h.trim().toLowerCase().replace(/\s+/g," "));
  function unique(pattern) {
    const indices=normalized.flatMap((h,i)=>pattern.test(h)?[i]:[]);
    return indices.length===1?indices[0]:-1;
  }
  const person=unique(/^(?:name|nominee|director|director nominee|name and (?:role|principal position|position)|executive officer)$/);
  if (person<0) return [];
  const fieldNames={
    "Management and board":[/^(?:principal occupation|position|role|title|director since|age|term expires|board position)$/],
    "Executive compensation":[/^(?:salary|bonus|stock awards|option awards|non-equity incentive plan compensation|all other compensation|total)\s*\((?:\$|usd)\)$/],
    "Governance":[/^(?:independent|independence|director independence|(?:audit|compensation|nominating|governance|nominating and governance) committee)$/]
  }[topic];
  if (!fieldNames || new Set(normalized.filter(Boolean)).size!==normalized.filter(Boolean).length) return [];
  const pay=topic==="Executive compensation";
  const fiscal=unique(/^(?:year|fiscal year|fy)$/);
  if (pay && (fiscal<0 || !/summary compensation/i.test(table.preceding) ||
      /thousands|millions|000s|in units/i.test(table.preceding))) return [];
  const out=[];
  rows.forEach((row,i)=>{
    const name=row[person];
    if (!name || name.length>150 || !/[A-Za-z]/.test(name) || /^(?:total|all directors|group|name)\b/i.test(name)) return;
    if (pay && (!/^\d{4}$/.test(row[fiscal]) || row[fiscal]>filing.slice(0,4))) return;
    for (let j=0;j<headers.length;j++) {
      if (!fieldNames.some(re=>re.test(normalized[j]))) continue;
      let value=row[j];
      if (!value || /^[—–-]$/.test(value)) continue;
      if (pay) {
        if (!/^\$?\s*(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(value)) continue;
        const amount=Number(value.replace(/[$,\s]/g,""));
        if (!Number.isSafeInteger(Math.round(amount*100))) continue;
        value=amount.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
      }
      if (normalized[j]==="director since" && (!/^\d{4}$/.test(value) || value>filing.slice(0,4))) continue;
      out.push([name,headers[person],pay?row[fiscal]:"—",headers[j],value,pay?(normalized[j].endsWith("(usd)")?"USD":"$ as filed"):"As filed",table.number,i+2,j+1]);
    }
  });
  return out;
}

// A definitive proxy describes nominees as of filing. Only Item 5.07 supplies an outcome.
function boardMeetings(raw,cik,before,through) {
  const day=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s);
  const label=s=>typeof s==="string" && s.length<=180 && s.trim() && s===s.trim();
  const integer=n=>Number.isSafeInteger(n) && n>=0;
  const unique=(rows,n)=>Array.isArray(rows) && rows.length===n && rows.every(r=>label(r?.name)) &&
    new Set(rows.map(r=>r.name)).size===n;
  const sum=row=>row.reduce((a,b)=>a+b,0);
  const meetings=new Map();
  if(typeof cik!=="string" || !/^\d{10}$/.test(cik) || !Number(cik)) throw Error("Select a company.");
  for(const r of filedRecords(raw,before,through)) {
    if(r.cik!==cik) continue;
    if(!day(r.period) || r.cik!=="0000320193" || r.accession.slice(11,13)!==r.filed.slice(2,4))
      throw Error("Check the issuer and meeting date.");
    const year=Number(r.period.slice(0,4)),item=meetings.get(r.period);
    if(r.form==="DEF 14A") {
      if(item || r.filed>=r.period || r.fy!==year-1 || !unique(r.nominees,8) ||
          !unique(r.compensation,r.fy===2025?6:5) || ![2023,2024,2025].includes(r.fy))
        throw Error("Incomplete proxy roster or mismatched fiscal year.");
      const roles=["audit","people","nominating"];
      if(r.nominees.filter(n=>n.chair).length!==1 || roles.some(k=>r.nominees.filter(n=>n[k]==="Chair").length!==1))
        throw Error("Check the board and committee chairs.");
      for(const n of r.nominees) {
        if(!label(n.occupation) || !integer(n.age) || n.age<18 || n.age>110 ||
            typeof n.independent!=="boolean" || typeof n.chair!=="boolean" ||
            !roles.every(k=>["","Member","Chair"].includes(n[k])) ||
            (n.since===null ? (n.chair || roles.some(k=>n[k])) :
              (!integer(n.since) || n.since>year || n.since<year-n.age+17)))
          throw Error("Invalid tenure, independence or committee disclosure.");
      }
      for(const e of r.compensation) {
        const amounts=[e.salary,e.stock,e.incentive,e.other];
        if(!label(e.role) || !amounts.every(integer) || !integer(e.total) || sum(amounts)!==e.total)
          throw Error("Check Summary Compensation Table units and total.");
      }
      meetings.set(r.period,{proxy:r,result:null});
    } else {
      if(r.form!=="8-K" || !item || item.result || item.proxy.accession!==r.proxy ||
          r.filed<r.period || !unique(r.elected,item.proxy.nominees.length) ||
          !r.elected.every(e=>item.proxy.nominees.some(n=>n.name===e.name)))
        throw Error("Cannot pair this Item 5.07 result with its definitive proxy.");
      const valid=(v,n)=>Array.isArray(v) && v.length===n && v.every(integer) && v[0]+v[1]>0 && integer(sum(v));
      if(!valid(r.auditor,3) || !valid(r.advisory,4) || sum(r.auditor)!==sum(r.advisory) ||
          r.elected.some(e=>!valid(e.votes,4) || sum(e.votes)!==sum(r.advisory)))
        throw Error("Check Item 5.07 vote counts and meeting totals.");
      item.result=r;
    }
  }
  return [...meetings.values()].reverse();
}

function boardSupport(votes) {
  return 100*votes[0]/(votes[0]+votes[1]);
}

function showBoardMeetings(root,meetings) {
  const year=tn("select"),topic=tn("select"),search=tn("input"),out=tn("div");
  const bar=tn("div",undefined,"scan-grid"),status=tn("p","","val-note");
  status.setAttribute("role","status");
  year.setAttribute("aria-label","Annual meeting");
  year.add(new Option("All meetings",""));
  for(const m of meetings) year.add(new Option(m.proxy.period,m.proxy.period));
  year.selectedIndex=1;
  topic.setAttribute("aria-label","Board disclosures");
  for(const t of ["Directors and committees","Executive compensation","Election and advisory votes"])
    topic.add(new Option(t,t));
  search.type="search";
  search.placeholder="Name, role, committee or year";
  search.setAttribute("aria-label","Filter board records");
  const fmt=x=>x.toLocaleString("en-US");
  function receipt(r) {
    const p=tn("p",r.form+" · filed "+r.filed+" · ","val-note");
    p.append(documentLink(r.section,r.source)," · ",documentLink(r.accession,r.index));
    return p;
  }
  function selected() { return meetings.filter(m=>!year.value || m.proxy.period===year.value); }
  function render() {
    const query=search.value.trim().toLowerCase();
    out.replaceChildren();
    let count=0;
    for(const {proxy:p,result:v} of selected()) {
      const box=tn("section");
      box.append(tn("h3","Annual meeting · "+p.period),receipt(p));
      if(v) box.append(receipt(v));
      else box.append(tn("p","Nominations only. No matching Item 5.07 outcome at this cutoff.","val-note"));
      let heads,rows;
      if(topic.selectedIndex===0) {
        heads=["Nominee","Role at filing","Age","Director since","Independent","Audit","People and Compensation","Nominating","Occupation","Result"];
        rows=p.nominees.map(n=>[n.name,n.chair?"Board chair":n.since?"Director":"New nominee",n.age,
          n.since??"Nominated",n.independent?"Yes":"No",n.audit||"—",n.people||"—",n.nominating||"—",
          n.occupation,v?"Elected":"Unconfirmed"]);
        box.append(tn("p","Committee roles and independence as disclosed in the proxy. A dash means no role listed.","val-note"));
      } else if(topic.selectedIndex===1) {
        heads=["Executive","Position as filed","Fiscal year","Salary","Stock awards","Non-equity incentive","Other","Total"];
        rows=p.compensation.map(e=>[e.name,e.role,p.fy,...[e.salary,e.stock,e.incentive,e.other,e.total].map(fmt)]);
        box.append(tn("p","USD · Stock awards use grant-date fair value. Cash incentives are reported separately. See the proxy footnotes for award and transition terms.","val-note"));
      } else {
        if(!v) { out.append(box); continue; }
        heads=["Item 5.07","Outcome","For","Against","Abstained","Broker non-vote","Support"];
        const vote=(title,decision,a)=>[title,decision,...a.slice(0,3).map(fmt),a.length===4?fmt(a[3]):"—",
          boardSupport(a).toFixed(2)+"%"];
        rows=v.elected.map(e=>vote(e.name,"Elected",e.votes));
        rows.push(vote("Ernst & Young LLP · ratification","Approved",v.auditor),
          vote("Executive compensation · advisory","Approved",v.advisory));
        box.append(tn("p","Proposals 1–3 · Support = For ÷ (For + Against). A dash means no broker non-vote column. Decisions come directly from the 8-K.","val-note"));
      }
      rows=rows.filter(row=>!query || row.map((x,i)=>x==="—"?"":heads[i]+" "+x).join(" ").toLowerCase().includes(query));
      count+=rows.length;
      if(rows.length) { box.append(terminalTable(heads,rows)); out.append(box); }
    }
    status.textContent=count?count+" records · Apple Inc. · Selected SEC filings. Check EDGAR for amendments.":
      "No matching board records for this view and cutoff.";
  }
  const save=tb("Export meeting data",()=>saveDownload(JSON.stringify(selected(),null,2),
    "yelsky-board-"+(year.value||"meetings")+".json","application/json"));
  save.title="All proxy and eligible election fields for the selected meetings";
  year.onchange=topic.onchange=search.oninput=render;
  bar.append(year,topic,search,save);
  root.append(bar,status,out);
  render();
}

function initProxyReview() {
  const panel = tn("details"), issuer = $("investment-security"), caption = tn("p","","val-note");
  panel.id = "proxy-review";
  const inputs = tn("div",undefined,"scan-grid"), files = tn("input"), through = tn("input");
  const output = tn("div"), message = tn("p","","val-note");
  const max = new Date(Date.parse(report.as_of) - (report.sec_issuers ? 86400000 : 0)).toISOString().slice(0,10);
  files.type="file"; files.accept=".txt"; files.multiple=true;
  through.type="date"; through.max=through.value=max;
  const mode=tn("select"),local=tn("div"),run=tb("Read definitive proxies",read);
  mode.add(new Option("Filed board records","archive"));
  mode.add(new Option("Local definitive proxies","local"));
  for (const [title,control] of [["Board source",mode],["Filed through",through],["EDGAR proxy files",files]]) {
    const label = tn("label",title);
    control.setAttribute("aria-label",title);
    label.append(control);
    (control===files?local:inputs).append(label);
  }
  local.append(run,tb("Clear proxy files",reset));
  message.setAttribute("role","status");
  let key = null, generation = 0;
  function clear() { generation++; output.replaceChildren(); message.textContent=""; }
  function reset() { clear(); files.value=""; }
  function display() {
    clear();
    local.hidden=mode.value!=="local";
    if(!local.hidden) return;
    const company=report.rows.find(r=>securityKey(r)===issuer.value);
    if(!company) return;
    try {
      if(!through.value || through.value>max) throw Error("Choose a date through "+max+".");
      const matches=boardMeetings(report.board_elections??[],company.cik,report.as_of,through.value);
      if(!matches.length) {
        message.textContent="No matching SEC board record through "+through.value+
          ". The archive covers Apple annual meetings in 2024–26. Local proxies are optional.";
        return;
      }
      showBoardMeetings(output,matches);
    } catch(e) {
      output.replaceChildren();
      message.textContent=e.message;
    }
  }
  panel.syncIssuer = () => {
    if (key === issuer.value) return;
    reset();
    key = issuer.value;
    const company = report.rows.find(r => securityKey(r) === key);
    caption.textContent = company ? company.ticker + " · CIK " + company.cik +
      " · Change Company in the journal to switch issuers." : "Choose a journal company.";
    mode.value="archive";
    display();
  };
  mode.onchange=()=>{ reset(); display(); };
  files.onchange=()=>{ mode.value="local"; display(); };
  through.oninput=display;
  issuer.addEventListener("change",panel.syncIssuer);
  async function read() {
    panel.syncIssuer();
    clear();
    const ticket=generation, company=report.rows.find(r => securityKey(r) === key);
    try {
      if (!company || !through.value || through.value > max) throw Error("Choose a company and cutoff through "+max+".");
      const selected = [...files.files], reports = [];
      if (!selected.length || selected.length>6 || selected.some(f=>f.size>25000000) ||
          selected.reduce((n,f)=>n+f.size,0)>50000000) throw Error("Select 1–6 files up to 25 MB each and 50 MB combined.");
      for (const file of selected) {
        const text=await file.text();
        if (ticket !== generation || key !== issuer.value) return;
        const proxy=definitiveProxy(text,company.cik,through.value);
        if (reports.some(p=>p.accession===proxy.accession)) throw Error("Duplicate proxy accession.");
        reports.push(proxy);
      }
      reports.sort((a,b)=>b.filed.localeCompare(a.filed)||a.accession.localeCompare(b.accession));
      const topic = tn("select"), query = tn("input"), result = tn("div");
      const view=tn("select");
      view.setAttribute("aria-label","Disclosure view");
      for (const label of ["Source passages","Structured fields"]) view.add(new Option(label));
      topic.setAttribute("aria-label","Proxy topic");
      query.type="search"; query.placeholder="Person, role, committee or fiscal year";
      query.setAttribute("aria-label","Filter disclosures");
      for (const section of reports[0].sections) topic.add(new Option(section.name, section.name));
      function show() {
        result.replaceChildren();
        const term=query.value.toLowerCase().trim();
        for (const r of reports) {
          const section = r.sections[topic.selectedIndex];
          const title = tn("h3",r.form+" · filed "+r.filed+" · ");
          title.append(connectedLink(r.accession,r.url));
          result.append(title);
          if (view.selectedIndex===1) {
            const fields=section.tables.flatMap(t=>proxyFields(t,section.name,r.filed)).filter(row=>
              !term || row.slice(0,6).join(" ").toLowerCase().includes(term));
            const group=tn("div");
            result.append(group);
            let start=0;
            function displayFields() {
              group.replaceChildren(tn("p",fields.length+" matching fields · single headers only · no inferred roles, committee membership or pay totals.","val-note"));
              if (!fields.length) {
                group.append(tn("p","No supported fields. Check source passages for merged cells, units, footnotes and omitted data."));
                return;
              }
              group.append(terminalTable(["Name as filed","Name column","Fiscal year","Field","Value","Units","Table","Row","Column"],fields.slice(start,start+15)));
              if (start) group.append(tb("Previous fields",()=>{start-=15;displayFields();}));
              if (start+15<fields.length) group.append(tb("Next fields",()=>{start+=15;displayFields();}));
            }
            displayFields();
            continue;
          }
          const tables=section.tables.filter(t=>!term||t.rows.some(row=>row.join(" ").toLowerCase().includes(term)));
          const lines=section.passages.filter(p=>p.text.toLowerCase().includes(term));
          result.append(tn("p",tables.length+" matching tables · "+lines.length+" matching passages","val-note"));
          if (!tables.length && !lines.length)
            result.append(tn("p","No match in extracted text. Check the primary document for omitted disclosures.","val-note"));
          const entries = [...tables, ...lines];
          let offset=0;
          const more = tb("Show next 8 results",append);
          function append() {
            more.remove();
            for (const item of entries.slice(offset,offset+8)) {
              if (item.rows) {
                const details = tn("details");
                details.append(tn("summary","Source table "+item.number+" · "+item.rows.length+" rows"),
                  tn("p",item.preceding,"val-note"));
                function display() {
                  if (!details.open || details.querySelector("table")) return;
                  const width=Math.max(...item.rows.map(r=>r.length));
                  // Cells can span columns. Show source order instead of implying alignment.
                  const aligned = item.rows.every(r=>r.length===width) && width<=14 && !item.merged;
                  details.append(aligned ? terminalTable(item.rows[0],item.rows.slice(1)) :
                    terminalTable(["Source row","Cells in source order"],item.rows.map((r,i)=>[i+1,r.join("  |  ")])));
                }
                details.ontoggle = display;
                result.append(details);
                if (item===tables[0]) { details.open=true; display(); }
              } else {
                const p=tn("p","Line "+item.line+" · "+item.text);
                p.style.overflowWrap="anywhere";
                result.append(p);
              }
            }
            offset+=8;
            if (offset<entries.length) result.append(more);
          }
          append();
        }
      }
      view.onchange=topic.onchange=query.oninput=show;
      message.textContent="Review candidate matches in the filing. Amounts retain source units. Nominees may not be elected. Amendments are shown separately.";
      const controls=tn("div",undefined,"scan-grid");
      controls.append(topic,view,query);
      output.append(controls,result);
      show();
    } catch (e) {
      if (ticket===generation) { output.replaceChildren(); message.textContent=e.message; }
    }
  }
  panel.append(tn("summary","Proxy review · board, executive compensation and governance"),caption,inputs,
    local,message,output);
  $("investment-from-brain").before(panel);
  panel.syncIssuer();
}

// Identify the corporate assignee at grant time, not the present patent owner.
function issuerGrants(packet, cik, through) {
  const date = s => typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
  const validCik = s => typeof s==="string" && /^\d{10}$/.test(s) && Number(s)>0;
  const text = s => typeof s==="string" && s.length<=500 && s.trim() && s===s.trim();
  const bounded = rows => Array.isArray(rows) && rows.length<=5000;
  if (!validCik(cik) || !date(through) || !bounded(packet?.patents) || !bounded(packet?.links))
    throw Error("Check the issuer, filing cutoff and two arrays of at most 5,000 entries.");
  const index=new Map();
  for (const link of packet.links) {
    if (!text(link?.assignee_id) || !validCik(link.cik) || !text(link.reviewer) ||
        link.decision!=="confirmed" || !date(link.known) || !date(link.start) ||
        (link.end!==null && (!date(link.end) || link.end<=link.start)) || !text(link.url))
      throw Error("Use confirmed, dated organization links with a reviewer and source.");
    const url = new URL(link.url);
    if (url.protocol!=="https:" || url.username || url.password) throw Error("Use HTTPS links without credentials.");
    if (link.known>through) continue;
    if (!index.has(link.assignee_id)) index.set(link.assignee_id,[]);
    const history=index.get(link.assignee_id);
    if (history.length>=50) throw Error("Limit each assignee to 50 resolved intervals.");
    if (history.some(h=>(!h.end || link.start<h.end) && (!link.end || h.start<link.end)))
      throw Error("Overlapping assignee links. Resolve the issuer and effective dates first.");
    history.push(link);
  }
  const seen=new Set(), rows=[];
  let eligible=0, unresolved=0;
  for (const grant of packet.patents) {
    const id=grant?.patent_id;
    if (typeof id!=="string" || !/^[1-9]\d{5,7}$/.test(id) ||
        !date(grant.patent_date) || !date(grant.known) || grant.known<grant.patent_date)
      throw Error("Use US utility grant numbers and valid grant and evidence dates.");
    if (grant.known>through) continue;
    if (seen.has(id)) throw Error("Duplicate grant number. Reconcile versions first.");
    seen.add(id); eligible++;
    if (!text(grant.patent_title) || !Array.isArray(grant.assignees) || grant.assignees.length>50)
      throw Error("Supply a title and a list of corporate assignees.");
    const matches=[], ids=new Set();
    let unknown=!grant.assignees.length;
    for (const a of grant.assignees) {
      if (!text(a?.assignee_id) || !text(a.assignee_organization) || ids.has(a.assignee_id))
        throw Error("Require distinct assignee IDs and organization names.");
      ids.add(a.assignee_id);
      const link=index.get(a.assignee_id)?.find(l=>l.start<=grant.patent_date && (!l.end || grant.patent_date<l.end));
      if (!link) unknown=true;
      if (link?.cik===cik) matches.push({name:a.assignee_organization,link});
    }
    if (unknown) unresolved++;
    if (matches.length) rows.push({id,title:grant.patent_title,issued:grant.patent_date,
      known:grant.known,matches,assignees:grant.assignees.length,unknown});
  }
  rows.sort((a,b)=>b.issued.localeCompare(a.issued) || a.id.localeCompare(b.id));
  return {eligible,unresolved,rows};
}

// This is a product-to-document disclosure. It makes no assignee or legal status determination.
function disclosedPatents(raw,before,through) {
  const issuers=new Map(),days=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
  const title=s=>typeof s==="string" && s.trim() && s===s.trim() && s.length<=400;
  for(const r of filedRecords(raw,before,through)) {
    if(!days(r.period) || r.period>r.filed || r.accession.slice(11,13)!==r.filed.slice(2,4))
      throw Error("Invalid patent disclosure period.");
    const original=issuers.get(r.cik);
    if(r.form==="10-Q") {
      if(!original || original.accession!==r.annual || r.period<=original.period ||
          r.filed<=original.filed || !title(r.context) || r.products!==undefined)
        throw Error("Quarterly reference does not match an earlier patent table.");
      const product=original.products.find(p=>p.name===r.product);
      if(!product || product.followup) throw Error("Check the quarterly product reference.");
      product.followup=r;
      continue;
    }
    const names={"0000874015":"Ionis Pharmaceuticals","0001157601":"Madrigal Pharmaceuticals"};
    if(r.form!=="10-K" || original || !title(r.name) || names[r.cik]!==r.name || !Array.isArray(r.products) ||
        !r.products.length || r.products.length>50)
      throw Error("Invalid or duplicate annual patent disclosure.");
    const products=[],keys=new Map();
    for(const p of r.products) {
      if(!title(p?.name) || products.some(x=>x.name===p.name) || !title(p.basis) ||
          !Array.isArray(p.items) || !p.items.length || p.items.length>250)
        throw Error("Check the product and issuer’s rights description.");
      const entries=new Set(),items=[];
      for(const a of p.items) {
        const {number,expiry,region,scope}=a||{};
        const us=region==="United States",key=region+"/"+number;
        if(!(us || region==="Europe") || typeof number!=="string" ||
            !(us?/^[1-9]\d{5,7}$/:/^[1-9]\d{6}$/).test(number) || !title(scope) ||
            typeof expiry!=="string" || !(days(expiry) || /^20\d\d$/.test(expiry)) ||
            (r.cik==="0001157601" ? (!days(expiry) || !us) : expiry.length!==4) ||
            expiry.slice(0,4)<r.period.slice(0,4) ||
            entries.has(key) || (keys.has(key) && keys.get(key)!==expiry))
          throw Error("Invalid, duplicate or conflicting patent disclosure.");
        keys.set(key,expiry);
        entries.add(key);
        items.push({number,expiry,region,scope});
      }
      products.push({name:p.name,basis:p.basis,items,followup:null});
    }
    issuers.set(r.cik,{...r,products});
  }
  return [...issuers.values()].sort((a,b)=>a.name.localeCompare(b.name));
}

function patentMatches(issuer,query,region) {
  const norm=s=>s.toLowerCase().replaceAll(",","").replace(/\s+/g," ").trim();
  const q=norm(query),rows=[],numbers=new Set();
  for(const product of issuer.products) {
    for(const item of product.items) {
      if(region && item.region!==region) continue;
      if(!norm([product.name,item.region,item.number,item.expiry,item.scope].join(" ")).includes(q)) continue;
      numbers.add(item.region+"/"+item.number);
      rows.push({product:product.name,...item});
    }
  }
  return {rows,count:numbers.size};
}

function publicPatents(root,issuers,current) {
  const bar=tn("div",undefined,"scan-grid"),issuer=tn("select"),region=tn("select"),search=tn("input");
  const message=tn("p","","val-note"),box=tn("div");
  message.setAttribute("role","status");
  const choice=tn("label","Filing issuer"),where=tn("label","Jurisdiction");
  issuer.add(new Option("Choose a filing issuer",""));
  for(const r of issuers) issuer.add(new Option(r.name+" · "+r.cik,r.cik));
  issuer.value=issuers.some(r=>r.cik===current)?current:"";
  region.add(new Option("All jurisdictions",""));
  for(const r of ["United States","Europe"]) region.add(new Option(r,r));
  search.type="search";
  search.placeholder="Product, patent number, topic or year";
  search.setAttribute("aria-label","Filter filed patents");
  choice.append(issuer); where.append(region); bar.append(choice,where,search);
  root.append(bar,message,box);
  let offset=0;
  function citation(r) {
    const p=tn("p",r.form+" · period "+r.period+" · filed "+r.filed+" · ","val-note");
    p.append(documentLink(r.section,r.source)," · ",documentLink(r.accession,r.index));
    return p;
  }
  function view() {
    box.replaceChildren();
    const r=issuers.find(x=>x.cik===issuer.value);
    search.disabled=region.disabled=!r;
    if(!r) {
      message.textContent=issuers.length?"Choose a reporting company from the SEC archive. This selection leaves your journal unchanged.":
        "No selected patent disclosures through this date.";
      return;
    }
    const {rows,count}=patentMatches(r,search.value,region.value);
    message.textContent=r.name+" · "+rows.length+" product references · "+count+" distinct patent numbers.";
    box.append(citation(r));
    if(!rows.length) { box.append(tn("p","No product matches these filters.")); return; }
    const target=rows.slice(offset,offset+10);
    box.append(tn("p","The issuer’s expiration dates exclude term extensions. Year-only entries retain the original precision. Verify current title and legal status separately.","val-note"),
      terminalTable(["Product","Jurisdiction","Patent number","Disclosed expiration","Scope"],target.map(x=>
        [x.product,x.region,x.region==="United States"?
          documentLink(x.number,"https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/"+x.number):x.number,
          x.expiry,x.scope])));
    if(offset) box.append(tb("Previous references",()=>{offset-=10;view();}));
    if(offset+10<rows.length) box.append(tb("Next references",()=>{offset+=10;view();}));
    const shown=r.products.filter(p=>target.some(x=>x.product===p.name));
    for(const basis of new Set(shown.map(p=>p.basis)))
      box.append(tn("p",shown.filter(p=>p.basis===basis).map(p=>p.name).join(", ")+" · "+basis,"val-note"));
    for(const p of shown) {
      if(!p.followup) continue;
      box.append(tn("p",p.name+" · "+p.followup.context),citation(p.followup));
    }
  }
  issuer.onchange=()=>{search.value="";region.value="";offset=0;view();};
  search.oninput=region.onchange=()=>{offset=0;view();};
  view();
}

function initGrantReview() {
  const panel=tn("details"), issuer=$("investment-security"), grid=tn("div",undefined,"scan-grid");
  const caption=tn("p","","val-note"), file=tn("input"), cutoff=tn("input"), results=tn("div");
  panel.id="grant-review";
  file.type="file"; file.accept=".json";
  cutoff.type="date";
  cutoff.max=cutoff.value=new Date(Date.parse(report.as_of)-(report.sec_issuers?86400000:0)).toISOString().slice(0,10);
  const mode=tn("select"),local=tn("div");
  mode.add(new Option("SEC product tables","archive"));
  mode.add(new Option("Local grant evidence","local"));
  for (const [name,control] of [["Patent source",mode],["Evidence through",cutoff],["Utility grants JSON",file]]) {
    const label=tn("label",name);
    control.setAttribute("aria-label",name);
    label.append(control); (control===file?local:grid).append(label);
  }
  let key=null, version=0;
  function clear() { version++; results.replaceChildren(); }
  function reset() { clear(); file.value=""; }
  function display(keep=false) {
    const selected=keep && results.querySelector("select")?.value;
    clear();
    const row=report.rows.find(r=>securityKey(r)===issuer.value);
    local.hidden=mode.value!=="local";
    if(!local.hidden) {
      caption.textContent=row ? row.ticker+" · CIK "+row.cik+" · US utility grants by documented assignee at issue. Current ownership may differ." : "Select a company.";
      return;
    }
    caption.textContent="Public SEC product disclosures · Issuer selection is independent of the journal.";
    try {
      if(!cutoff.value || cutoff.value>cutoff.max) throw Error("Choose a date through "+cutoff.max+".");
      const archive=disclosedPatents(report.disclosed_patents??[],report.as_of,cutoff.value);
      publicPatents(results,archive,selected||row?.cik);
    } catch(e) { results.replaceChildren(tn("p",e.message,"val-alert")); }
  }
  panel.syncIssuer=()=>{
    if (issuer.value===key) return;
    reset(); key=issuer.value;
    mode.value="archive";
    display();
  };
  issuer.addEventListener("change",panel.syncIssuer);
  mode.onchange=()=>{reset();display();};
  file.onchange=()=>{mode.value="local";display();};
  cutoff.oninput=()=>display(true);
  async function read() {
    panel.syncIssuer();
    clear();
    const current=version, item=file.files[0], row=report.rows.find(r=>securityKey(r)===key);
    try {
      if (!row || !item || item.size>5000000 || !cutoff.value || cutoff.value>cutoff.max)
        throw Error("Select a company, local JSON up to 5 MB and a date through "+cutoff.max+".");
      const source=await item.text();
      if (current!==version || key!==issuer.value) return;
      const review=issuerGrants(JSON.parse(source),String(row.cik).padStart(10,"0"),cutoff.value);
      const search=tn("input"), table=tn("div"), summary=tn("p","","val-note");
      search.type="search"; search.placeholder="Number, title or linked organization";
      search.setAttribute("aria-label","Filter patents");
      let offset=0;
      function draw() {
        const q=search.value.trim().toLowerCase();
        const rows=review.rows.filter(r=>[r.id,r.title,...r.matches.map(a=>a.name)].some(s=>s.toLowerCase().includes(q)));
        summary.textContent=rows.length+" filtered · "+review.rows.length+" issuer grants of "+review.eligible+
          " eligible records · "+review.unresolved+" with unresolved assignees in file · "+cutoff.value;
        table.replaceChildren();
        if (!rows.length) { table.append(tn("p","No matching grant in the supplied evidence.","val-note")); return; }
        const cells=rows.slice(offset,offset+15).map(r=>{
          const evidence=tn("div");
          for (const {name,link} of r.matches) {
            const line=tn("p");
            line.append(connectedLink(name+" · "+link.assignee_id,link.url),
              document.createTextNode(" · "+link.reviewer+" · known "+link.known));
            evidence.append(line);
          }
          return [connectedLink("US "+r.id,"https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/"+r.id),
            r.issued,r.known,r.title,evidence,r.matches.length+" / "+r.assignees+(r.unknown?" · incomplete":"")];
        });
        table.append(terminalTable(["Grant","Issued","Known","Title","Organization · evidence","Linked / listed"],cells));
        if (offset) table.append(tb("Previous grants",()=>{offset-=15;draw();}));
        if (offset+15<rows.length) table.append(tb("Next grants",()=>{offset+=15;draw();}));
      }
      search.oninput=()=>{offset=0;draw();};
      results.append(search,summary,table);
      draw();
    } catch (e) {
      if (version===current) results.replaceChildren(tn("p",e instanceof SyntaxError?"Invalid JSON. Check the grant packet.":e.message,"val-alert"));
    }
  }
  const fields=tn("details");
  fields.append(tn("summary","Required fields"),
    tn("p","Provide patents with patent_id, patent_date, known, patent_title and assignees (assignee_id, assignee_organization). Include links with assignee_id, cik, start, end (exclusive or null), known, decision (confirmed), reviewer and url. ISO dates and text IDs. Organization evidence only. Files stay local.","val-note"));
  local.append(fields,tb("Review grants",read),tb("Clear grant file",reset));
  panel.append(tn("summary","Patents · issuer and assignee evidence"),caption,grid,local,results);
  $("investment-from-brain").before(panel);
  panel.syncIssuer();
}

// Review complete source versions. Never combine a corrected balance with its predecessor.
function issuerDisclosures(data,cik,through,history=false) {
  const text=v=>typeof v==="string" && v.trim()===v && v.length>0 && v.length<=240;
  const day=v=>text(v) && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0,10)===v;
  const money=v=>v===null || Number.isFinite(v) && v>=0 && v<=1e15;
  function check(ok,reason) { if(!ok) throw Error(reason); }
  function fields(r,names,test=text) {
    for(const name of names.split(" ")) check(test(r[name]),"Check "+name+" in the disclosure.");
  }
  const types={
    "Appointments":["Organization","Public ID","Party","Role","Mandate","Committee","From","Through","Scope","Link basis"],
    "Workforce":["Period","Scope","Region","Measure","Status","Count","Revision"],
    "Interests":["Type","Public ID","Instrument","As of","Action","Basis","Disclosure","Shares","After","Stake %","Reported range","Mapped"],
    "Procurement":["Type","Agency","Reference","NAICS","Status","Deadline / award","Check / recipient","Relevance / program","Currency","Total","Change¹"],
    "Public affairs":["Type","Organization","Authority","Issue / recipient group","Start","End","Currency","Amount","Revision"],
    "Holdings":["As of","Public","Lag days","Type","Portfolio","Instrument","Weight %","Shares","Evidence basis"],
    "Audit fees":["Auditor","Period start","Period end","Currency","Audit","Audit related","Tax","Other","Non-audit %¹","Engagement"],
    "Funding":["Type","Agency","Recipient ID","Recipient","Program","Award date","Currency","Current total","Status"],
    "Restructuring":["Action","Counterparty","Stage","Stage date","Terms","Change from prior"],
    "Capital":["Instrument","Balance date","Currency","Issued","Outstanding","Trigger terms","Loss absorption"]
  };
  check(data && Object.hasOwn(types,data.analysis) && text(data.analysis) && day(through) &&
    Array.isArray(data.rows) && data.rows.length>0 && data.rows.length<=3000,"Choose one analysis and 1–3,000 disclosure rows.");
  check(typeof cik==="string" && /^\d{10}$/.test(cik) && data.cik===cik,"The extract CIK must match the selected issuer.");
  check(text(data.entity) && text(data.linkSource) && day(data.linkKnown),"Document the issuer identifier link and knowledge date.");
  const {analysis}=data, groups=new Map();
  const local=["Appointments","Workforce","Interests","Procurement","Public affairs"].includes(analysis);
  if(local) check(data.permitted===true && data.publicOnly===true,
    "Confirm processing permission and public-only records. Exclude private details.");
  const unique=new Set(), boards=new Map(),trades=new Map(), summary=[];
  if(data.linkKnown<=through) for(const r of data.rows) {
    check(day(r?.known),"Supply the knowledge date.");
    if (r.known>through) continue;
    fields(r,"id version source");
    check(r.entity===data.entity && day(r.filed) && r.filed<=r.known &&
      Number.isInteger(r.sequence) && r.sequence>=1 && r.sequence<=3000,"Check entity, filing date and version sequence.");
    if(!local && analysis!=="Restructuring") check(text(r.currency) && /^[A-Z]{3}$/.test(r.currency),"Supply a three-letter currency.");
    if(!groups.has(r.id)) groups.set(r.id,[]);
    groups.get(r.id).push(r);
  }
  const results=[], totals=new Map(), portfolios=new Map(), overlaps=[];
  let count=0;
  for(const versions of groups.values()) {
    versions.sort((a,b)=>a.sequence-b.sequence);
    const seen=new Set();
    let prev;
    for(const r of versions) {
      const current=r===versions.at(-1);
      check(r.sequence===(prev?.sequence??0)+1 && !seen.has(r.version) &&
        (prev?r.replaces===prev.version && prev.filed<=r.filed:r.replaces===null),
        "Ambiguous or incomplete history. Include prior versions in sequence with explicit replacements.");
      seen.add(r.version);
      let values;
      if(local) check((!prev || prev.known<=r.known) && r.known>=data.linkKnown,
        "Verify link availability and chronological receipt order.");
      if(analysis==="Appointments") {
        fields(r,"partyId party role mandate organization");
        check(["Director","Executive","Auditor","Legal advisor","Financial advisor","Lender"].includes(r.role)
          && r.verified===true && day(r.start) && day(r.confirmedThrough) && r.start<=r.confirmedThrough &&
          r.confirmedThrough<=r.filed && (r.end===null || r.end===r.confirmedThrough)
          && (r.committee===null || r.role==="Director" && text(r.committee))
          && (r.organization===r.entity || r.role==="Director" && text(r.linkEvidence)) &&
          (!prev || r.organization===prev.organization && r.partyId===prev.partyId && r.role===prev.role),
          "Check verified professional identity, outside board evidence, role and effective interval.");
        values=[r.organization,r.partyId,r.party,r.role,r.mandate,r.committee,r.start,r.confirmedThrough,
          r.end?"Ended":"Last confirmed",r.organization===r.entity?data.linkSource:r.linkEvidence];
        if(current && r.role==="Director") {
          const list=boards.get(r.partyId)??[];
          check(list.length<60,"Limit each director to 60 appointments.");
          list.push(r);
          boards.set(r.partyId,list);
        }
      } else if(analysis==="Workforce") {
        fields(r,"scope geography");
        check(day(r.period) && r.period<=r.filed && ["Headcount","FTE"].includes(r.basis) &&
          ["Reported","Suppressed","Unavailable"].includes(r.status) &&
          (r.status==="Reported"?money(r.count) && r.count!==null &&
            (r.basis==="FTE" || Number.isSafeInteger(r.count)):r.count===null) &&
          (!prev || ["period","basis","scope","geography"].every(k=>prev[k]===r[k])),
          "Check period, workforce measure and suppression. Supply aggregate counts only.");
        values=[r.period,r.scope,r.geography,r.basis,r.status,r.count,
          prev && prev.count!==null && r.count!==null?r.count-prev.count:null];
      } else if(analysis==="Interests") {
        fields(r,"partyId instrument basis");
        check(["Insider","Major holder","Congress"].includes(r.kind) && day(r.date) && r.date<=r.filed &&
          day(r.mapped) && r.mapped<=r.known && ["Buy","Sell","Position","Other"].includes(r.action) &&
          (!prev || ["partyId","instrument","kind"].every(k=>r[k]===prev[k])),
          "Check source class, instrument mapping, transaction and public party ID.");
        const congress=r.kind==="Congress", major=r.kind==="Major holder";
        if(congress) {
          check(["House","Senate"].includes(r.chamber) && money(r.low) && money(r.high) &&
            r.low!==null && (r.high===null || r.high>=r.low),"Check chamber and disclosed bounds.");
        } else if(major) {
          check(r.action==="Position" && Number.isFinite(r.percent) && r.percent>=0 &&
            r.percent<=100 && text(r.intent),"Supply the reported stake and stated intent.");
        } else {
          check(typeof r.openMarket==="boolean" && money(r.after) && money(r.quantity) &&
            (!["Buy","Sell"].includes(r.action) || r.quantity>0),"Check share movement, trading basis and reported balance.");
        }
        values=[r.kind,r.partyId,r.instrument,r.date,r.action,r.basis,
          congress?r.chamber:major?r.intent:r.openMarket?"Open market":"Other basis",
          !major && !congress?r.quantity:null,!major && !congress?r.after:null,major?r.percent:null,
          congress?r.currency+" "+r.low+" – "+(r.high??"upper unavailable"):null,r.mapped];
        if(current && r.kind==="Insider" && r.openMarket && ["Buy","Sell"].includes(r.action)) {
          const key=JSON.stringify([r.instrument,r.action]);
          const list=trades.get(key)??[];
          list.push(r);
          trades.set(key,list);
        }
      } else if(analysis==="Procurement") {
        fields(r,"agency reference");
        const notice=r.kind==="Notice";
        const identifier=JSON.stringify([r.kind,r.agency,r.reference]);
        check((notice || r.kind==="Contract") && (!prev || ["kind","agency","reference"].every(k=>prev[k]===r[k])) &&
          (!current || !unique.has(identifier)),"Duplicate reference or changed agency. Use one version chain per reference.");
        if(current) unique.add(identifier);
        if(notice) {
          check(text(r.naics) && /^\d{6}$/.test(r.naics) && (r.deadline===null || day(r.deadline)) &&
            ["Open","Closed","Cancelled","Archived"].includes(r.status) && text(r.relevance),
            "Supply NAICS, deadline or null, analyst relevance and published notice status.");
          const change=prev?["status","deadline","naics"].filter(k=>r[k]!==prev[k]).join(", ")||"No tracked change":"Initial";
          values=[r.kind,r.agency,r.reference,r.naics,r.status,r.deadline,
            r.deadline && r.status==="Open" && r.deadline<through?"Past date · verify status":null,
            r.relevance,null,null,change];
        } else {
          fields(r,"recipientId program currency");
          check(/^[A-Z]{3}$/.test(r.currency) && day(r.awarded) && r.awarded<=r.filed && money(r.amount) &&
            ["Active","Completed","Cancelled"].includes(r.status) &&
            (!prev || prev.recipientId===r.recipientId && prev.currency===r.currency),
            "Check award date, status, recipient and full contract total.");
          values=[r.kind,r.agency,r.reference,null,r.status,r.awarded,r.recipientId,r.program,r.currency,r.amount,
            prev && prev.amount!==null && r.amount!==null?r.amount-prev.amount:null];
        }
      } else if(analysis==="Public affairs") {
        fields(r,"organizationId authority topic currency");
        check(["Lobbying","Committee aggregate"].includes(r.kind) && /^[A-Z]{3}$/.test(r.currency)
          && day(r.start) && day(r.end) && r.start<=r.end && r.end<=r.filed &&
          (r.kind==="Lobbying" || r.aggregate===true) && money(r.amount) &&
          (!prev || ["currency","organizationId","kind","authority","start","end"].every(k=>r[k]===prev[k])),
          "Check organization-level totals, authority, currency and reported interval.");
        values=[r.kind,r.organizationId,r.authority,r.topic,r.start,r.end,r.currency,r.amount,
          prev && prev.amount!==null && r.amount!==null?r.amount-prev.amount:null];
      } else if(analysis==="Holdings") {
        fields(r,"portfolio classification basis instrument");
        check(["Index","Institution","Hedge fund","ETF"].includes(r.kind) && r.public===true &&
          day(r.period) && r.period<=r.filed && day(r.released) && r.filed<=r.released && r.released<=r.known &&
          day(r.mapped) && r.mapped<=r.known && r.mapped>=data.linkKnown &&
          (!prev || prev.portfolio===r.portfolio && prev.kind===r.kind && prev.period===r.period &&
            prev.instrument===r.instrument && prev.known<=r.known && prev.released<=r.released),
          "Check public release, mapping date and portfolio identity.");
        check(typeof r.complete==="boolean" && Array.isArray(r.positions) && r.positions.length,
          "Supply positions and a completeness flag.");
        const weights=new Map();
        let sum=0,shares=null;
        for(const h of r.positions) {
          check(++count<=25000 && text(h?.security) && !weights.has(h.security) &&
            Number.isFinite(h.weightPct) && h.weightPct>=0 && h.weightPct<=100 && money(h.shares),
            "Use at most 25,000 positions with unique security IDs, long weights and shares or null.");
          weights.set(h.security,h.weightPct);
          sum+=h.weightPct;
          if(h.security===r.instrument) shares=h.shares;
        }
        check(sum<=100.0001 && (!r.complete || Math.abs(100-sum)<=0.0001),
          "Check weight coverage. Complete samples must total 100%.");
        const lag=(Date.parse(r.released)-Date.parse(r.period))/86400000;
        values=[r.period,r.released,lag,r.kind,r.portfolio,r.instrument,weights.get(r.instrument)??null,shares,
          [r.classification,r.basis,r.currency,"Mapped "+r.mapped,r.complete?"Complete per input":"Partial"].join(" · ")];
        if(current) {
          const key=JSON.stringify([r.portfolio,r.period]);
          check(!portfolios.has(key) && portfolios.size<30,"Supply at most 30 distinct portfolio and period pairs.");
          portfolios.set(key,{r,weights});
        }
      } else if(analysis==="Audit fees") {
        fields(r,"auditor engagement");
        fields(r,"audit related tax other",money);
        check(day(r.start) && day(r.end) && r.start<=r.end && r.end<=r.filed,"Verify the fee reporting period.");
        const total=[r.audit,r.related,r.tax,r.other].every(n=>n!==null)?r.audit+r.related+r.tax+r.other:null;
        values=[r.auditor,r.start,r.end,r.currency,r.audit,r.related,r.tax,r.other,
          total>0?100*(r.tax+r.other)/total:null,r.engagement];
      } else if(analysis==="Funding") {
        fields(r,"agency recipientId recipient program");
        check(["Grant","Contract"].includes(r.kind) && day(r.awarded) && r.awarded<=r.filed && money(r.amount) &&
          ["Active","Completed","Cancelled"].includes(r.status),"Check award date, type, status and total.");
        values=[r.kind,r.agency,r.recipientId,r.recipient,r.program,r.awarded,r.currency,r.amount,r.status];
        if(current) {
          const terms=[r.kind,r.agency,r.recipientId,r.program,r.awarded.slice(0,4),r.currency,r.status];
          const key=JSON.stringify(terms);
          if(!totals.has(key)) totals.set(key,{terms,total:0,count:0,reported:0});
          const g=totals.get(key);
          g.count++;
          if(r.amount!==null) {g.total+=r.amount; g.reported++;}
        }
      } else if(analysis==="Restructuring") {
        fields(r,"counterparty terms");
        check(["Merger","Split","Split-merger","Share exchange","Share transfer"].includes(r.action) &&
          ["Announced","Approved","Completed","Cancelled","Proposed"].includes(r.stage) &&
          day(r.stageDate) && r.stageDate<=r.filed,"Check corporate action, reported stage and date.");
        values=[r.action,r.counterparty,r.stage,r.stageDate,r.terms,!prev?"Initial":
          [r.stage!==prev.stage?"Stage":"",r.terms!==prev.terms?"Terms":"",r.counterparty!==prev.counterparty?"Party":"",
            r.action!==prev.action?"Action":"",r.stageDate!==prev.stageDate?"Date":""].filter(Boolean).join(" + ")||"No field change"];
      } else {
        fields(r,"instrument");
        fields(r,"issued outstanding",money);
        check(day(r.balanceDate) && r.balanceDate<=r.filed && (r.trigger===null || text(r.trigger)) &&
          (r.absorption===null || text(r.absorption)),"Check the reported balance date and terms.");
        values=[r.instrument,r.balanceDate,r.currency,r.issued,r.outstanding,r.trigger,r.absorption];
      }
      if(current || history) results.push([r.id,r.version,current?"Latest":"Earlier",...values,r.filed,r.known,r.source]);
      prev=r;
    }
  }
  for(const list of boards.values()) {
    for(const a of list.filter(r=>r.organization===r.entity)) for(const b of list) {
      if(b.organization===b.entity) continue;
      const start=a.start>b.start?a.start:b.start;
      const end=a.confirmedThrough<b.confirmedThrough?a.confirmedThrough:b.confirmedThrough;
      if(start<=end) {
        check(summary.length<3000,"Refine the date range or director list.");
        summary.push([a.partyId,a.id,b.id,b.organization,start,end]);
      }
    }
  }
  for(const list of trades.values()) {
    list.sort((a,b)=>a.date.localeCompare(b.date));
    const holders=new Map();
    for(let i=0,j=0;i<list.length;i++) {
      const row=list[i];
      const start=new Date(Date.parse(row.date)-29*86400000).toISOString().slice(0,10);
      while(j<i && list[j].date<start) {
        const id=list[j++].partyId;
        if(holders.get(id)===1) holders.delete(id);
        else holders.set(id,holders.get(id)-1);
      }
      holders.set(row.partyId,(holders.get(row.partyId)??0)+1);
      if(list[i+1]?.date!==row.date && holders.size>=2)
        summary.push([row.instrument,row.action,start,row.date,holders.size,i-j+1]);
    }
  }
  const samples=[...portfolios.values()];
  for(let i=0;i<samples.length;i++) for(const b of samples.slice(i+1)) {
    const a=samples[i],x=a.r,y=b.r;
    if(x.period!==y.period || x.kind==="Index" || y.kind==="Index") continue;
    const comparable=x.complete && y.complete && x.currency===y.currency && x.basis===y.basis &&
      x.instrument===y.instrument;
    let common=0,share=0;
    if(comparable) for(const [key,w] of a.weights) {
      const other=b.weights.get(key);
      if(w>0 && other>0) {common++;share+=Math.min(w,other);}
    }
    overlaps.push([x.period,x.portfolio,y.portfolio,comparable?common:null,comparable?Math.min(100,share):null,
      comparable?x.basis+" · "+x.currency:"Withheld · verify basis or coverage"]);
  }
  results.sort((a,b)=>b.at(-3).localeCompare(a.at(-3)) || a[0].localeCompare(b[0]));
  return {headers:["Record","Version","View",...types[analysis],"Filed","Known","Source"],rows:results,
    local,overlaps,summary,link:data.linkKnown<=through?[data.entity,data.linkSource,data.linkKnown].join(" · "):null,
    totals:[...totals.values()].map(g=>[...g.terms,g.reported+"/"+g.count,
      g.count===g.reported && g.total<=Number.MAX_SAFE_INTEGER?g.total:null])};
}

// Toyota 6-K Exhibit 99.1, "Specified investment shares". Each tuple has
// name, shares, prior shares, balance sheet JPY millions, prior JPY millions,
// reported holder of TMC shares, and the comparative disclosure state.
// Never aggregate with deemed holdings or interpret a split as a purchase.
const specifiedReports=[
  {
    period:"2024-03-31",filed:"2024-06-25",
    accession:"0001193125-24-167425",document:"d70988dex991.htm",
    rows:[
      ["KDDI CORPORATION",253094600,316794400,1134370,1296639,"Yes","reported"],
      ["MS&AD Insurance Group Holdings, Inc.",52610933,52610933,427885,216020,"Yes","reported"],
      ["NIPPON TELEGRAPH AND TELEPHONE CORPORATION",2019385000,80775400,363085,320032,"Yes","reported"],
      ["Mitsubishi UFJ Financial Group, Inc.",149263153,149263153,232403,126560,"Yes","reported"],
      ["Renesas Electronics Corporation",75015900,75015900,200330,143543,"No","reported"],
      ["Suzuki Motor Corporation",24000000,24000000,166896,115296,"Yes","reported"],
      ["Hotai Motor Co., Ltd.",45294234,44406112,138049,124868,"Yes","reported"],
      ["Grab Holdings Limited",222906079,222906079,105976,89592,"No","reported"],
      ["PT Astra International Tbk",1920000000,1920000000,94925,102528,"Yes","reported"],
      ["Isuzu Motors Limited",39000000,39000000,80145,61581,"Yes","reported"],
      ["Uber Technologies, Inc.",5125868,5125868,59753,21697,"No","reported"],
      ["Joby Aviation, Inc.",72871831,72871831,59140,42231,"No","reported"],
      ["Mazda Motor Corporation",31928500,31928500,56050,39112,"Yes","reported"],
      ["Yamaha Motor Co., Ltd.",37500000,12500000,53381,43250,"Yes","reported"],
      ["Sumitomo Metal Mining Co., Ltd.",11058000,11058000,50723,55832,"Yes","reported"],
      ["Sumitomo Mitsui Financial Group, Inc.",5375312,5375312,47889,28478,"Yes","reported"],
      ["Hamamatsu Photonics K.K.",8400000,8400000,44965,59724,"No","reported"],
      ["Tokio Marine Holdings, Inc.",9414165,9414165,44275,23978,"Yes","reported"],
      ["Panasonic Holdings Corporation",20700000,20700000,29922,24467,"Yes","reported"],
      ["Aurora Innovation, Inc.",47348178,47348178,20217,8788,"No","reported"],
      ["Yamato Holdings Co., Ltd.",5748133,5748133,12404,13043,"No","reported"],
      ["Central Japan Railway Company",3000000,1300000,11178,20553,"Yes","reported"],
      ["Inchcape plc",6666327,6666327,9229,8548,"No","reported"],
      ["Mitsui High-tec, Inc.",935500,935500,8160,7821,"Yes","reported"],
      ["Daido Steel Co., Ltd.",4345000,869000,7893,4519,"Yes","reported"],
      ["KYB Corporation",1469417,1965417,7597,7901,"Yes","reported"],
      ["GS Yuasa Corporation",2236080,2236080,7035,5326,"Yes","reported"],
      ["Toyo Tire Corporation",2387475,4774875,6752,7377,"Yes","reported"],
      ["Sumitomo Electric Industries, Ltd.",2420000,2420000,5681,4107,"Yes","reported"],
      ["Shin-Etsu Chemical Co., Ltd.",744000,148800,4898,3181,"Yes","reported"],
      ["Seino Holdings Co., Ltd.",2210716,2210716,4676,3228,"Yes","reported"],
      ["PKSHA Technology Inc.",766600,766600,4186,1384,"No","reported"],
      ["ZENRIN CO., LTD",4272000,4272000,3627,3563,"Yes","reported"],
      ["Akebono Brake Industry Co., Ltd.",15495175,15495175,2262,2247,"Yes","reported"],
      ["Fukuyama Transporting Co., Ltd.",309100,618295,1120,2220,"Yes","reported"],
      ["DAIICHI KOUTSU SANGYO Co., Ltd.",1078000,1078000,911,866,"No","reported"],
      ["CHUO MALLEABLE IRON CO., LTD.",792000,792000,392,323,"Yes","reported"],
      ["MISONOZA Inc.",80000,80000,149,142,"No","reported"],
      ["Nakanihon KOGYO Co., Ltd.",12000,15000,128,148,"No","reported"],
      ["Getaround,Inc.",702127,702127,33,27,"No","reported"],
      ["Harmonic Drive Systems Inc. (Note 2)",null,4379400,null,19247,"No","reported"],
      ["NOK CORPORATION (Note 2)",null,6809500,null,9962,"Yes","reported"],
      ["NSK Ltd. (Note 2)",null,10000000,null,7560,"No","reported"],
      ["ANA HOLDINGS INC. (Note 2)",null,1933800,null,5562,"No","reported"],
      ["East Japan Railway Company",null,491000,null,3601,"No","reported"],
      ["NICHIAS Corporation (Note 2)",null,1237851,null,3294,"Yes","reported"],
      ["Japan Airlines Co., Ltd. (Note 2)",null,921000,null,2378,"No","reported"],
      ["Toho Gas Co., Ltd (Note 2)",null,526200,null,1296,"Yes","reported"],
      ["Pacific Industrial Co., Ltd. (Note 2)",null,1097397,null,1266,"Yes","reported"]
    ]
  },
  {
    period:"2025-03-31",filed:"2025-06-18",
    accession:"0001193125-25-142314",document:"d53506dex991.htm",
    rows:[
      ["KDDI CORPORATION",203294600,253094600,959347,1134370,"Yes","reported"],
      ["MS&AD Insurance Group Holdings, Inc.",105551899,52610933,340405,427885,"Yes","reported"],
      ["NIPPON TELEGRAPH AND TELEPHONE CORPORATION",2019385000,2019385000,292205,363085,"Yes","reported"],
      ["Mitsubishi UFJ Financial Group, Inc.",102580000,149263153,206288,232403,"Yes","reported"],
      ["Suzuki Motor Corporation",96000000,24000000,173760,166896,"Yes","reported"],
      ["Grab Holdings Limited",222906079,222906079,150980,105976,"No","reported"],
      ["Renesas Electronics Corporation",75015900,75015900,149094,200330,"No","reported"],
      ["Hotai Motor Co., Ltd.",45294234,45294234,124609,138049,"Yes","reported"],
      ["PT Astra International Tbk",1920000000,1920000000,85962,94925,"Yes","reported"],
      ["Isuzu Motors Limited",39000000,39000000,78644,80145,"Yes","reported"],
      ["Joby Aviation, Inc",72871831,72871831,65593,59140,"No","reported"],
      ["Pony AI Inc. (Note 2)",42453831,null,55987,null,"No","omitted"],
      ["Uber Technologies, Inc.",5125868,5125868,55841,59753,"No","reported"],
      ["Aurora Innovation, Inc.",47348178,47348178,47610,20217,"No","reported"],
      ["Sumitomo Metal Mining Co., Ltd.",11058000,11058000,35883,50723,"Yes","reported"],
      ["Mazda Motor Corporation",31928500,31928500,30083,56050,"Yes","reported"],
      ["Yamaha Motor Co., Ltd.",18750000,37500000,22350,53381,"Yes","reported"],
      ["Panasonic Holdings Corporation",8227800,20700000,14576,29922,"No","reported"],
      ["Yamato Holdings Co., Ltd.",5748133,5748133,11275,12404,"No","reported"],
      ["Inchcape plc",6666327,6666327,8657,9229,"No","reported"],
      ["KYB Corporation",2938834,1469417,8637,7597,"No","reported"],
      ["Sumitomo Electric Industries, Ltd.",2420000,2420000,5968,5681,"Yes","reported"],
      ["GS Yuasa Corporation",2236080,2236080,5327,7035,"Yes","reported"],
      ["Daido Steel Co., Ltd.",4345000,4345000,5171,7893,"Yes","reported"],
      ["ZENRIN CO., LTD",4272000,4272000,4533,3627,"Yes","reported"],
      ["Mitsui High-tec, Inc.",4677500,935500,3237,8160,"Yes","reported"],
      ["Shin-Etsu Chemical Co., Ltd.",744000,744000,3152,4898,"Yes","reported"],
      ["PKSHA Technology Inc.",766600,766600,2251,4186,"No","reported"],
      ["Akebono Brake Industry Co., Ltd.",15495175,15495175,1658,2262,"No","reported"],
      ["Electreon Wireless Ltd.",291911,null,955,null,"No","none"],
      ["DAIICHI KOUTSU SANGYO Co., Ltd.",1078000,1078000,825,911,"No","reported"],
      ["CHUO MALLEABLE IRON CO., LTD.",792000,792000,371,392,"Yes","reported"],
      ["MISONOZA Inc.",80000,80000,136,149,"No","reported"],
      ["Dynamic Map Platform Co., Ltd. (Note 3)",10000,null,15,null,"No","omitted"],
      ["Sumitomo Mitsui Financial Group, Inc. (Note 4)",null,5375312,null,47889,"Yes","reported"],
      ["Hamamatsu Photonics K.K. (Note 4)",null,8400000,null,44965,"No","reported"],
      ["Tokio Marine Holdings, Inc. (Note 4)",null,9414165,null,44275,"Yes","reported"],
      ["Central Japan Railway Company (Note 4)",null,3000000,null,11178,"No","reported"],
      ["Toyo Tire Corporation (Note 4)",null,2387475,null,6752,"Yes","reported"],
      ["Seino Holdings Co., Ltd. (Note 4)",null,2210716,null,4676,"No","reported"],
      ["Fukuyama Transporting Co., Ltd. (Note 4)",null,309100,null,1120,"Yes","reported"],
      ["Nakanihon KOGYO Co., Ltd. (Note 4)",null,12000,null,128,"No","reported"],
      ["Getaround, Inc(Note 4)",null,702127,null,33,"No","reported"]
    ]
  },
  {
    period:"2026-03-31",filed:"2026-06-17",
    accession:"0001193125-26-273320",document:"d175179dex991.htm",
    rows:[
      ["KDDI CORPORATION",363365900,203294600,989627,959347,"Yes","reported"],
      ["NTT, Inc. (Note 2)",2019385000,2019385000,317447,292205,"Yes","reported"],
      ["MS&AD Insurance Group Holdings, Inc.",70371899,105551899,283739,340405,"Yes","reported"],
      ["Mitsubishi UFJ Financial Group, Inc.",102580000,102580000,266708,206288,"Yes","reported"],
      ["Suzuki Motor Corporation",96000000,96000000,180048,173760,"Yes","reported"],
      ["Joby Aviation, Inc",122573621,72871831,161872,65593,"No","reported"],
      ["Renesas Electronics Corporation",75015900,75015900,161397,149094,"No","reported"],
      ["Hotai Motor Co., Ltd.",56617792,45294234,136600,124609,"Yes","reported"],
      ["Grab Holdings Limited",222906079,222906079,130436,150980,"No","reported"],
      ["PT Astra International Tbk",1920000000,1920000000,112800,85962,"Yes","reported"],
      ["Sumitomo Metal Mining Co., Ltd.",11058000,11058000,97919,35883,"Yes","reported"],
      ["Isuzu Motors Limited",39000000,39000000,86619,78644,"Yes","reported"],
      ["Pony AI Inc.",42453831,42453831,64074,55987,"No","reported"],
      ["Uber Technologies, Inc.",5125868,5125868,58948,55841,"No","reported"],
      ["Mazda Motor Corporation",31928500,31928500,33174,30083,"Yes","reported"],
      ["Aurora Innovation, Inc.",47348178,47348178,31189,47610,"No","reported"],
      ["Bridgestone Corporation",7977348,null,26062,null,"Yes","none"],
      ["Yamaha Motor Co., Ltd.",18750000,18750000,21103,22350,"Yes","reported"],
      ["Sumitomo Electric Industries, Ltd.",2420000,2420000,20280,5968,"Yes","reported"],
      ["GS Yuasa Corporation",2236080,2236080,11800,5327,"Yes","reported"],
      ["Inchcape plc",6666327,6666327,10551,8657,"No","reported"],
      ["Yamato Holdings Co., Ltd.",5748133,5748133,10028,11275,"No","reported"],
      ["Daido Steel Co., Ltd.",4345000,4345000,7875,5171,"Yes","reported"],
      ["Shin-Etsu Chemical Co., Ltd.",744000,744000,4657,3152,"Yes","reported"],
      ["ZENRIN CO., LTD",4272000,4272000,4229,4533,"Yes","reported"],
      ["Mitsui High-tec, Inc.",4677500,4677500,2755,3237,"Yes","reported"],
      ["PKSHA Technology Inc.",766600,766600,2033,2251,"No","reported"],
      ["Akebono Brake Industry Co., Ltd.",15495175,15495175,1813,1658,"No","reported"],
      ["Electreon Wireless Ltd.",291911,291911,678,955,"No","reported"],
      ["CHUO MALLEABLE IRON CO., LTD.",792000,792000,493,371,"Yes","reported"],
      ["Gold Hydrogen Limited",7142857,null,290,null,"No","none"],
      ["MISONOZA Inc.",85000,80000,132,136,"No","reported"],
      ["OKAYA & CO., LTD",13000,null,117,null,"Yes","none"],
      ["Dynamic Map Platform Co., Ltd.",10000,10000,6,15,"No","reported"],
      ["Panasonic Holdings Corporation (Note 3)",null,8227800,null,14576,"No","reported"],
      ["KYB Corporation (Note 3)",null,2938834,null,8637,"No","reported"],
      ["DAIICHI KOUTSU SANGYO Co., Ltd. (Note 3)",null,1078000,null,825,"No","reported"]
    ]
  }
];
function specifiedInterests(before,through,mode="latest",side="all",query="",archive=specifiedReports){
  const valid=x=>typeof x==="string" && /^\d{4}-\d\d-\d\d$/.test(x) &&
    Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10)===x;
  if(!valid(before) || !valid(through) || through>=before)
    throw Error("Choose a filing cutoff before the report date.");
  if(!["latest","history"].includes(mode) || !["all","held","mutual","absent"].includes(side) ||
      typeof query!=="string" || !Array.isArray(archive)) throw Error("Check the filing filters.");
  const term=query.trim().toLowerCase();
  const editions=[];
  const seen=new Set();
  for(const entry of archive){
    if(!valid(entry?.filed)) throw Error("Invalid governance filing date.");
    if(entry.filed>through) continue;
    const {period,filed,accession,document,rows}=entry;
    const ref=specifiedReports.find(t=>t.filed===filed);
    if(!ref || ref.period!==period || ref.accession!==accession || ref.document!==document ||
        seen.has(filed) || !Array.isArray(rows) || rows.length!==ref.rows.length)
      throw Error("Check the Toyota filing and table coverage.");
    seen.add(filed);
    const dir="https://www.sec.gov/Archives/edgar/data/1094517/"+accession.replaceAll("-","")+"/";
    const names=new Set();
    const count=n=>Number.isSafeInteger(n) && n>0;
    const money=n=>Number.isSafeInteger(n) && n>=0;
    const observations=rows.map(row=>{
      if(!Array.isArray(row) || row.length!==7) throw Error("Incomplete shareholding record.");
      const [name,shares,prior,value,priorValue,holder,comparison]=row;
      if(typeof name!=="string" || !name.trim() || names.has(name) ||
         !(shares===null?value===null:count(shares) && money(value)) ||
         !["reported","none","omitted"].includes(comparison) ||
         !(comparison==="reported"?count(prior) && money(priorValue):prior===null && priorValue===null) ||
         !["Yes","No"].includes(holder)) throw Error("Invalid shareholding observation.");
      names.add(name);
      return {name,shares,prior,value,priorValue,holder,comparison,mutual:shares!==null && holder==="Yes"};
    });
    editions.push({period,filed,accession,index:dir+accession+"-index.htm",link:dir+document,observations});
  }
  editions.sort((a,b)=>b.filed.localeCompare(a.filed));
  // Choose the report before filtering parties. Do not backfill a missing
  // company with an older year's position or propagate prior holder flags.
  return (mode==="latest"?editions.slice(0,1):editions).map(({observations,...ref})=>({
    ...ref,rows:observations.filter(r=>r.name.toLowerCase().includes(term) &&
      (side==="all" || (side==="held" && r.shares!==null) || (side==="mutual" && r.mutual) ||
        (side==="absent" && r.shares===null)))
  }));
}
function specifiedTable(history){
  const headers=["March end","Company","Specified shares","Prior specified shares","JPY m","Prior JPY m",
    "Holds Toyota shares (flag)","Filed","Exhibit 99.1","SEC index"];
  const previous=(r,n)=>r.comparison==="omitted"?"Omitted":r.comparison==="none"?"No specified shares":n;
  const rows=history.flatMap(d=>d.rows.map(r=>[d.period,r.name,r.shares??"No specified shares",previous(r,r.prior),
    r.value??"—",previous(r,r.priorValue),r.holder,d.filed,d.link,d.index]));
  return [headers,...rows];
}
function specifiedPanel(before){
  const box=tn("details"),controls=tn("div",undefined,"monitor-controls");
  box.id="specified-investments";
  function choice(name,options){
    const label=tn("label",name+" "),el=tn(options?"select":"input");
    if(options) for(const [key,title] of options)el.add(new Option(title,key));
    el.setAttribute("aria-label",name);label.append(el);controls.append(label);return el;
  }
  const through=choice("Governance filings through");
  through.type="date";through.max=through.value=new Date(Date.parse(before)-86400000).toISOString().slice(0,10);
  const mode=choice("Governance history",[["latest","Latest eligible filing"],["history","All eligible filings"]]);
  const side=choice("Holding scope",[["all","All reported rows"],["held","Shares held"],
    ["mutual","Shares held and holder flag Yes"],["absent","No specified shares"]]);
  const query=choice("Find investment");query.type="search";
  const status=tn("p","","val-note"),body=tn("div");
  status.setAttribute("role","status");
  let sheet=null;
  const save=tb("Export specified shares",()=>{
    if(sheet) terminalCSV(sheet,"toyota-specified-shares-"+through.value+".csv");
  });
  controls.append(save);
  function render(){
    body.replaceChildren();sheet=null;save.disabled=true;status.textContent="";
    if(!box.open) return;
    try{
      const history=specifiedInterests(before,through.value,mode.value,side.value,query.value);
      if(!history.length){status.textContent="No archived governance filing through this date.";return;}
      const [headers,...rows]=specifiedTable(history);
      status.textContent=rows.length+" matching rows · "+history.length+(history.length===1?" filing":" filings")+" · Latest filed "+history[0].filed+
        " · Historical, unadjusted share counts and balance sheet values in millions of yen.";
      if(!rows.length) return;
      const table=terminalTable(headers,rows.map(r=>r.map((v,i)=>i===8?connectedLink("Table ↗",v):
        i===9?connectedLink("Index ↗",v):typeof v==="number"?v.toLocaleString("en-US"):v)));
      table.style.maxHeight="27rem";table.style.overflow="auto";
      for(const tr of table.querySelectorAll("tr"))
        for(let i=2;i<=5;i++)tr.cells[i].style.textAlign="right";
      body.append(table);sheet=[headers,...rows];save.disabled=false;
    }catch(e){status.textContent=e.message;}
  }
  box.ontoggle=render;
  mode.onchange=side.onchange=through.oninput=query.oninput=render;
  box.append(tn("summary","Cross-shareholdings · Toyota governance archive"),
    tn("p","Toyota Motor Corporation · CIK 0001094517 · Form 6-K, Exhibit 99.1 · Specified investment shares. This fixed archive is independent of the company worksheet.","val-note"),
    controls,status,
    tn("p","The holder flag records Toyota’s disclosure of the reverse interest. It gives no reverse size, voting rights or control. Prior figures are the same filing’s comparatives. Omitted figures and absent rows cannot establish a zero position. Splits can change counts. No specified shares means none in this table. Deemed holdings are separate.","val-note"),body);
  return box;
}

function initIssuerDisclosures() {
  const issuer=$("investment-security"), panel=tn("details"), grid=tn("div",undefined,"scan-grid");
  panel.id="issuer-disclosures";
  // Also reflow in a narrow panel on an otherwise wide desktop.
  grid.style.gridTemplateColumns="repeat(auto-fit,minmax(min(100%,12rem),1fr))";
  grid.style.alignItems="center";
  const caption=tn("p","","val-note"), file=tn("input"), cutoff=tn("input"), history=tn("input"), filter=tn("input");
  file.type="file"; file.accept=".json"; cutoff.type="date"; history.type="checkbox"; filter.type="search";
  cutoff.max=cutoff.value=new Date(Date.parse(report.as_of)-(report.sec_issuers?86400000:0)).toISOString().slice(0,10);
  for(const [name,input] of [["Disclosure JSON",file],["Known through",cutoff],["Find disclosures",filter],["Show earlier versions",history]]) {
    const label=tn("label",name+" ");
    label.style.marginInlineEnd="0.65em";
    if(input===history) {label.style.display="flex";label.style.alignItems="center";input.style.width="1em";input.style.minHeight="auto";}
    input.setAttribute("aria-label",name);
    label.append(input); grid.append(label);
  }
  const results=tn("div"), status=tn("p","","val-note");
  status.setAttribute("role","status");
  let data=null, serial=0, key=null, cik=null, offset=0;
  function draw() {
    results.replaceChildren();
    status.textContent="";
    if(!data) return;
    try {
      if(!cutoff.value || !cutoff.validity.valid) throw Error("Choose a date through "+cutoff.max+".");
      const report=issuerDisclosures(data,cik,cutoff.value,history.checked);
      if(!report.link) {status.textContent="Issuer evidence unavailable at this cutoff.";return;}
      const q=filter.value.trim().toLowerCase();
      const includes=row=>row.some(x=>String(x??"").toLowerCase().includes(q));
      const rows=report.rows.filter(includes), totals=report.totals.filter(includes);
      const format=row=>row.map(v=>typeof v==="number"?v.toLocaleString("en-US",{maximumFractionDigits:6}):v);
      status.textContent=data.analysis+" · "+rows.length+" matching disclosures · "+report.link;
      if(rows.length>offset) {
        const cells=rows.slice(offset,offset+12).map(row=>{
          const citation=tn("div");
          citation.append(tn("div",row.at(-1)),tn("div","Filed "+row.at(-3)),tn("div","Known "+row.at(-2)));
          const values=format(row.slice(0,-3));
          if(report.local) values.splice(3,0,citation);
          else values.push(citation);
          return values;
        });
        const headings=report.headers.slice(0,-3);
        headings.splice(report.local?3:headings.length,0,"Evidence");
        results.append(terminalTable(headings,cells));
      }
      if(["Appointments","Interests"].includes(data.analysis)) {
        const board=data.analysis==="Appointments";
        const subset=report.summary.filter(includes);
        results.append(tn("h4",board?"Director overlaps · confirmed intervals":"Open-market clusters · 30 days ending on trade date"),
          tn("p",subset.length+(subset.length===1?" match":" matches")+" · latest versions only · summary filtered separately. "+
            (board?"Professional IDs and reported dates only.":"At least two distinct public insider IDs per instrument and direction. No coordination inferred."),"val-note"));
        if(subset.length>offset) results.append(terminalTable(board?
          ["Director","Issuer record","External record","Organization","From","Through"]:
          ["Instrument","Side","From","Through","Insiders","Trades"],subset.slice(offset,offset+12)));
      }
      if(data.analysis==="Procurement") results.append(tn("p","¹ Notice fields changed or contract total revision. Notice relevance is analyst-supplied. Verify deadlines and times with the agency.","val-note"));
      if(data.analysis==="Holdings") {
        results.append(tn("p","Reported long weights only. Blank weight means absent from supplied lines. Partial reports cannot establish absence or portfolio overlap. Verify effective dates, mapping and classification evidence.","val-note"));
        const pairs=report.overlaps.filter(includes);
        if(pairs.length) {
          const box=tn("div");
          function page(i) {
            box.replaceChildren(tn("h4","Latest comparable reports · portfolio overlap"),
              terminalTable(["As of","Portfolio A","Portfolio B","Common securities","Overlap %","Basis"],
                pairs.slice(i,i+10).map(format)));
            if(i) box.append(tb("Previous pairs",()=>page(i-10)));
            if(i+10<pairs.length) box.append(tb("More pairs",()=>page(i+10)));
          }
          page(0);results.append(box);
        }
      }
      if(data.analysis==="Audit fees") results.append(tn("p","¹ Tax and other fees / all four reported categories. Review the source classification. No independence determination.","val-note"));
      if(data.analysis==="Capital") results.append(tn("p","Contract language only. Trigger activation and conversion are unverified.","val-note"));
      if(totals.length) results.append(tn("h4","Award totals · latest versions by award year · group filter"),
        terminalTable(["Type","Agency","Recipient ID","Program","Year","Currency","Status","Reported","Total"],
          totals.slice(offset,offset+12).map(format)));
      if(offset) results.append(tb("Previous records",()=>{offset-=12;draw();}));
      if(offset+12<Math.max(rows.length,totals.length,report.summary.filter(includes).length)) results.append(tb("More records",()=>{offset+=12;draw();}));
    } catch(e) {results.replaceChildren();status.textContent=e.message;}
  }
  function clear() {
    serial++; data=null; offset=0; filter.value=""; history.checked=false; file.value=""; draw();
  }
  panel.syncIssuer=()=>{
    if(key===issuer.value) return;
    clear(); key=issuer.value;
    resetPair();
    const row=report.rows.find(r=>securityKey(r)===key);
    cik=row?String(row.cik).padStart(10,"0"):null;
    caption.textContent=row?row.ticker+" · "+cik+" · Private evidence, separate from journal entries.":"Select an issuer.";
    file.disabled=!row;
  };
  file.onchange=async()=>{
    const item=file.files[0];
    clear();
    const id=serial;
    if(!item || !cik) return;
    try {
      if(item.size>5000000) throw Error();
      const parsed=JSON.parse(await item.text());
      if(id!==serial || key!==issuer.value) return;
      if(!parsed) throw Error();
      data=parsed; draw();
    } catch {if(id===serial) status.textContent="Use disclosure JSON up to 5 MB.";}
  };
  cutoff.oninput=history.onchange=filter.oninput=()=>{offset=0;draw();};
  issuer.addEventListener("change",panel.syncIssuer);
  window.addEventListener("pagehide",clear);
  const help=tn("details");
  help.append(tn("summary","Extract fields"),
    tn("p","Use analysis, cik, entity, linkKnown, linkSource and rows. Each row needs entity, id, sequence from 1, version, replaces (prior version or null), filed, known and source. Dates use YYYY-MM-DD. Use full replacements and currency codes for amounts.","val-note"),
    tn("p","Appointments, Workforce, Interests, Procurement and Public affairs require permitted and publicOnly set to true. No personal contact details. Supply public role or organization IDs only.","val-note"),
    tn("p","Appointments · partyId, party, role, mandate, committee or null, organization, verified, start, confirmedThrough, end or null, linkEvidence for external boards. Workforce · period, scope, geography, basis, status, count.","val-note"),
    tn("p","Interests · kind (Insider, Major holder, Congress), partyId, instrument, mapped, date, action, basis and respectively openMarket / quantity / after, percent / intent or chamber / low / high / currency.","val-note"),
    tn("p","Procurement · kind, agency, reference, status and Notice (naics, deadline, relevance) or Contract (recipientId, awarded, currency, amount, program). Public affairs · kind (Lobbying, Committee aggregate), organizationId, authority, topic, start, end, currency, amount, aggregate.","val-note"),
    tn("p","Holdings · public true, portfolio, period, released, mapped, instrument, kind (Index, Institution, Hedge fund or ETF), classification source, basis, currency, complete flag and positions (security, weightPct, shares or null). Supply a stable security ID matching the selected issuer for instrument. Use full long-only reports for overlap.","val-note"),
    tn("p","Audit fees · auditor, engagement, start, end, audit, related, tax, other. Funding · kind (Grant or Contract), agency, recipientId, recipient, program, awarded, amount, status (Active, Completed or Cancelled).","val-note"),
    tn("p","Restructuring · action, counterparty, stage, stageDate, terms. Capital · instrument, balanceDate, issued, outstanding, trigger, absorption. Use null for missing amounts.","val-note"));
  grid.append(tb("Clear disclosures",clear));
  panel.append(tn("summary","Issuer disclosures · ownership, roles, public affairs and finance"),caption,grid,
    help,status,results);
  const resetPair=interestWorksheet(panel,cutoff,()=>cik);
  $("investment-from-brain").before(specifiedPanel(report.as_of),panel);
  panel.syncIssuer();
}

// Read-only filing references for an analyst to inspect. The presence of an
// issuer in the report, or of an accession, is never ownership evidence.
function interestReceipts(rows,ciks,through) {
  const items=new Map();
  for(const row of rows){
    const cik=String(row.cik).padStart(10,"0");
    if(!/^\d{10}$/.test(cik)||!Number(cik)||!ciks.includes(cik)) continue;
    const add=(acc,day)=>{
      if(typeof acc!=="string" || !/^\d{10}-\d\d-\d{6}$/.test(acc) || !Number(acc.slice(0,10)) ||
         !Number(acc.slice(-6)) || !/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day)) ||
         !new Date(day).toISOString().startsWith(day) || day>through) return;
      const key=cik+"/"+acc, old=items.get(key);
      if(old===null) return;
      if(old && old.day!==day) {items.set(key,null);return;}
      items.set(key,{key,cik,day,acc,url:"https://www.sec.gov/Archives/edgar/data/"+
        Number(cik)+"/"+acc.replaceAll("-","")+"/"+acc+"-index.htm"});
    };
    add(row.reported_shares?.accession,row.reported_shares?.shares_filed);
    add(row.quarterly_filing?.accession,row.quarterly_filing?.filed);
    for(const e of [...Object.values(row.evidence||{}),...(row.event_evidence||[])])
      add(e?.accession,e?.filed||e?.filing_date);
  }
  return [...items.values()].filter(Boolean).sort((a,b)=>b.day.localeCompare(a.day)||a.key.localeCompare(b.key));
}

function interestTimeline(points,receipts,through) {
  const latest=new Map(),seen=new Set();
  for(const p of points) {
    const receipt=receipts.find(r=>r.key===p.key);
    if(!receipt || receipt.day>through) continue;
    if(!/^\d{4}-\d\d-\d\d$/.test(p.date)||!Number.isFinite(Date.parse(p.date))||
       !new Date(p.date).toISOString().startsWith(p.date)||p.date>receipt.day ||
       ![p.from,p.to].every(v=>/^\d{10}$/.test(v)&&Number(v)) || p.from===p.to ||
       ![p.from,p.to].includes(receipt.cik) || !p.locator.trim() ||
       !["Direct equity","Direct voting","Control obtained","Control lost"].includes(p.scope))
      throw Error("Check the pair, source location and observation date on or before the filing.");
    const control=p.scope.startsWith("Control");
    if(control ? p.percent!=="" : !/^(?:0|[1-9]\d{0,2})(?:\.\d{1,8})?$/.test(p.percent)||Number(p.percent)>100)
      throw Error("Use a reported percentage from 0 to 100 for equity or voting. Leave it blank for control events.");
    const key=[p.from,p.to,p.date,control?"Control":p.scope].join("/");
    const old=latest.get(key);
    if(seen.has(key+"/"+receipt.day)) throw Error("Resolve same-day duplicates before recording this point.");
    seen.add(key+"/"+receipt.day);
    if(!old || old.receipt.day<receipt.day) latest.set(key,{...p,receipt});
  }
  const rows=[...latest.values()];
  for(const p of rows) p.reciprocal=p.scope==="Direct equity" && Number(p.percent)>0 &&
    rows.some(r=>r.from===p.to&&r.to===p.from&&r.date===p.date&&r.scope===p.scope&&Number(r.percent)>0);
  return rows.sort((a,b)=>b.date.localeCompare(a.date)||b.receipt.day.localeCompare(a.receipt.day));
}

function interestWorksheet(host,through,issuer) {
  const panel=tn("details"), form=tn("div",undefined,"monitor-controls");
  panel.id="interest-history";
  function field(name,options){
    const label=tn("label",name+" "), el=tn(Array.isArray(options)?"select":"input");
    if(Array.isArray(options)) for(const value of options) el.add(new Option(value));
    else el.type=options;
    el.setAttribute("aria-label",name);
    label.append(el);form.append(label);return el;
  }
  const other=field("Other CIK","search"), direction=field("Holding direction",["Selected → other","Other → selected"]),
    source=field("Published filing",[]), date=field("Observation date","date"),
    scope=field("Disclosure type",["Direct equity","Direct voting","Control obtained","Control lost"]),
    percent=field("Reported %","text"), purpose=field("Disclosed purpose","text"), locator=field("Filing location","text");
  other.maxLength=10;purpose.maxLength=locator.maxLength=140;percent.maxLength=12;
  const info=tn("p",undefined,"val-note"), status=tn("p",undefined,"val-note"), results=tn("div",undefined,"table-wrap");
  status.setAttribute("role","status");
  let points=[], receipts=[],pair=[];
  function link(r) {
    const a=tn("a",r.acc+" ↗");a.href=r.url;a.rel="noopener noreferrer";a.target="_blank";return a;
  }
  function render(){
    results.replaceChildren();
    if(!pair.length) return;
    const visible=interestTimeline(points,receipts,through.value);
    if(!visible.length) return;
    results.append(terminalTable(["Observed","From CIK","To CIK","Disclosure","%","Purpose","Filed","Evidence","Location","Reciprocal equity"],
      visible.map(r=>[r.date,r.from,r.to,r.scope,r.percent||"—",r.purpose||"—",r.receipt.day,link(r.receipt),r.locator,r.reciprocal?"Same date":"—"])));
  }
  function draft(){
    date.value=percent.value=purpose.value=locator.value="";
    direction.selectedIndex=scope.selectedIndex=0;
    percent.disabled=false;
  }
  function sync(){
    draft();pair=[];receipts=[];info.replaceChildren();results.replaceChildren();
    source.replaceChildren();status.textContent="";
    const first=issuer(), second=other.value.trim().padStart(10,"0");
    if(!panel.open || !first || !other.value.trim()) return;
    const entity=report.rows.find(r=>String(r.cik).padStart(10,"0")===second);
    if(!through.value || !through.validity.valid || !/^\d{10}$/.test(first) || !Number(first) || first===second || !/^\d{10}$/.test(second) || !Number(second) || !entity){
      status.textContent="Choose a different published CIK and a valid knowledge date.";return;
    }
    pair=[first,second];
    receipts=interestReceipts(report.rows,pair,through.value);
    for(const r of receipts) source.add(new Option(r.day+" · "+r.cik+" · "+r.acc,r.key));
    info.append(entity.name+" · "+receipts.length+" filing references through "+through.value+". ");
    const ref=tn("span");
    const current=()=>{ref.replaceChildren();const r=receipts[source.selectedIndex];if(r)ref.append(link(r));};
    source.onchange=()=>{draft();current();};
    current();info.append(ref);
    render();
  }
  function reset(){points=[];other.value="";sync();}
  other.oninput=()=>{points=[];sync();};
  through.addEventListener("input",sync);
  scope.onchange=()=>{percent.disabled=scope.value.startsWith("Control");percent.value="";};
  panel.ontoggle=sync;
  form.append(tb("Record point",()=>{
    if(!pair.length || !source.value){status.textContent="Select a published citation first.";return;}
    if(points.length>=100){status.textContent="Limit of 100 points per pair.";return;}
    const [from,to]=direction.selectedIndex===0?pair:[pair[1],pair[0]];
    const point={from,to,scope:scope.value,date:date.value,key:source.value,percent:percent.value.trim(),
      locator:locator.value.trim(),purpose:purpose.value.trim()};
    try{
      interestTimeline([...points,point],receipts,through.value);
      points.push(point);render();draft();status.textContent="Unverified analyst entry. No graph change.";
    } catch(e){status.textContent=e.message;}
  }),tb("Clear pair",reset));
  panel.append(tn("summary","Corporate interests over time"),
    tn("p","Use the selected issuer and Known through above. Changing either company clears the worksheet. Inspect the filing before entering public corporate evidence. Entries stay in this tab. Same-date percentages never establish control. Later filings replace earlier entries for the same date, direction and type.","val-note"),
    form,info,status,results);
  host.append(panel);
  window.addEventListener("pagehide",reset);
  return reset;
}
