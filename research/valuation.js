// Financial statement and valuation workspace. No external scripts or network calls.
function valueCell(v,fmt='usd'){return {v:Number.isFinite(v)?v:null,fmt};}
// Keep distinct discount and growth assumptions readable on both axes.
// Allow sub-basis-point inputs, suppress floating point tails from the grid shifts.
function modelRate(value){
  return valueCell(value,'rate');
}
function showValue(cell){if(cell===null||cell===undefined)return '—';if(typeof cell!=='object')return String(cell);if(cell.v===null)return '—';const n=cell.v;if(cell.fmt==='rate')return (n*100).toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:10,useGrouping:false})+'%';if(cell.fmt==='percent')return (n*100).toFixed(1)+'%';if(cell.fmt==='multiple')return n.toFixed(1)+'×';return new Intl.NumberFormat('en-US',{minimumFractionDigits:1,maximumFractionDigits:cell.fmt==='price'?2:1}).format(cell.fmt==='usd'||cell.fmt==='shares'?n/1e6:n);}
function modelProjection(revenue,a,mode='proxy'){
  // The explicit bridge uses the validated revenue path, then replaces every
  // proxy cash flow. A blank, unused proxy never becomes an analyst input.
  const projection=mode==="bridge" && a.fcff_to_nopat==null?{...a,fcff_to_nopat:0}:a;
  if (a.discount_rate-a.terminal_growth>Number.EPSILON &&
      showValue(modelRate(a.discount_rate))===showValue(modelRate(a.terminal_growth)))
    throw Error("The spread is below display precision. Use distinct discount and growth rates.");
  let result=scenarioDCF(revenue,projection);
  const forecast=[];let prior=revenue,pv=0;
  if(mode==='bridge')for(const k of ['da_ratio','capex_ratio','nwc_ratio'])if(!Number.isFinite(a[k])||a[k]<-1||a[k]>2)throw Error('Complete the D&A, capex and incremental working-capital assumptions (−100% to 200%).');
  for(const f of result.forecast){const ebit=f.revenue*a.operating_margin,tax=ebit*a.tax_rate,nopat=ebit-tax;
    const da=mode==='bridge'?f.revenue*a.da_ratio:null,capex=mode==='bridge'?f.revenue*a.capex_ratio:null,nwc=mode==='bridge'?(f.revenue-prior)*a.nwc_ratio:null;
    const cash=mode==='bridge'?nopat+da-capex-nwc:f.cash,discount=1/(1+a.discount_rate)**f.year;
    forecast.push({...f,ebit,tax,nopat,da,capex,nwc,cash,discount,discounted:cash*discount});pv+=cash*discount;prior=f.revenue;}
  const terminal=forecast.at(-1).cash*(1+a.terminal_growth)/(a.discount_rate-a.terminal_growth),terminalPV=terminal*forecast.at(-1).discount,enterprise=pv+terminalPV;
  if(![pv,terminalPV,enterprise].every(Number.isFinite))throw Error('Scenario exceeds numeric limits.');
  return {...result,forecast,pv,terminal,terminalPV,enterprise,equity:enterprise-a.net_debt,perShare:a.shares>0?(enterprise-a.net_debt)/a.shares:null};
}
const PROJECTION_PERIODS=[
  {id:'week',label:'Next week',days:7},
  {id:'month',label:'Next month',months:1},
  {id:'three_months',label:'Next 3 months',months:3},
  {id:'six_months',label:'Next 6 months',months:6},
  {id:'twelve_months',label:'Next 12 months',months:12},
  {id:'three_years',label:'Next 3 years',months:36},
  {id:'five_years',label:'Next 5 years',months:60},
  {id:'ten_years',label:'Next 10 years',months:120}
];
function projectTimePeriods(baseRevenue,a,asOf,mode='proxy'){
  modelProjection(baseRevenue,a,mode); // Apply the same input validation as the DCF.
  const start=new Date(asOf+'T00:00:00Z');
  if(!Number.isFinite(start.getTime())||start.toISOString().slice(0,10)!==asOf)throw Error('Projection start date must be a valid YYYY-MM-DD date.');
  return PROJECTION_PERIODS.map(period=>{
    const end=new Date(start);let years;
    if(period.days){end.setUTCDate(end.getUTCDate()+period.days);years=period.days/365.25;}
    else{const day=start.getUTCDate();end.setUTCDate(1);end.setUTCMonth(end.getUTCMonth()+period.months);const lastDay=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()+1,0)).getUTCDate();end.setUTCDate(Math.min(day,lastDay));years=period.months/12;}
    const rate=Math.log1p(a.revenue_growth),annualRunRate=baseRevenue*Math.exp(rate*years);
    // Integral of a smoothly compounded annual revenue run rate over the period.
    const revenue=Math.abs(rate)<1e-12?baseRevenue*years:baseRevenue*Math.expm1(rate*years)/rate;
    const ebit=revenue*a.operating_margin,nopat=ebit*(1-a.tax_rate);
    const cash=mode==='bridge'?nopat+revenue*a.da_ratio-revenue*a.capex_ratio-(annualRunRate-baseRevenue)*a.nwc_ratio:nopat*a.fcff_to_nopat;
    if(![annualRunRate,revenue,ebit,cash].every(Number.isFinite))throw Error('Projection exceeds numeric limits.');
    return {id:period.id,label:period.label,endDate:end.toISOString().slice(0,10),years,annualRunRate,revenue,ebit,cash};
  });
}
function xmlEscape(value){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));}
// Minimal OOXML writer: a real .xlsx workbook with typed cells and number formats.
function storedZip(files){
  const encoder=new TextEncoder(),parts=[],directory=[];let offset=0;
  function block(size){const a=new Uint8Array(size);return {a,v:new DataView(a.buffer)};}
  function crc32(bytes){let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;}
  for(const [name,text] of Object.entries(files)){const path=encoder.encode(name),data=encoder.encode(text),crc=crc32(data),local=block(30);local.v.setUint32(0,0x04034b50,true);local.v.setUint16(4,20,true);local.v.setUint32(14,crc,true);local.v.setUint32(18,data.length,true);local.v.setUint32(22,data.length,true);local.v.setUint16(26,path.length,true);parts.push(local.a,path,data);
    const central=block(46);central.v.setUint32(0,0x02014b50,true);central.v.setUint16(4,20,true);central.v.setUint16(6,20,true);central.v.setUint32(16,crc,true);central.v.setUint32(20,data.length,true);central.v.setUint32(24,data.length,true);central.v.setUint16(28,path.length,true);central.v.setUint32(42,offset,true);directory.push(central.a,path);offset+=30+path.length+data.length;}
  const dirSize=directory.reduce((n,a)=>n+a.length,0),end=block(22);end.v.setUint32(0,0x06054b50,true);end.v.setUint16(8,Object.keys(files).length,true);end.v.setUint16(10,Object.keys(files).length,true);end.v.setUint32(12,dirSize,true);end.v.setUint32(16,offset,true);
  const all=[...parts,...directory,end.a],output=new Uint8Array(offset+dirSize+22);let i=0;for(const a of all){output.set(a,i);i+=a.length;}return output;
}
function financialWorkbook(sections,company,asOf,filings=false){
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const files={'_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'};
  files['[Content_Types].xml']='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sections.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>';
  files['xl/workbook.xml']='<workbook xmlns="'+ns+'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+sections.map((s,i)=>'<sheet name="'+xmlEscape(s.title.slice(0,31))+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>';
  files['xl/_rels/workbook.xml.rels']='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+sections.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="styles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
  files['xl/styles.xml']='<styleSheet xmlns="'+ns+'"><numFmts count="4"><numFmt numFmtId="167" formatCode="0.0#########%"/><numFmt numFmtId="164" formatCode="#,##0.0;[Red](#,##0.0);&quot;—&quot;"/><numFmt numFmtId="165" formatCode="0.0%"/><numFmt numFmtId="166" formatCode="0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/><color rgb="FF172B43"/></font><font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF173452"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf fontId="0" fillId="0" borderId="0" xfId="0"/><xf fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="167" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  for(const [index,s] of sections.entries()){
    const rows=[[company+' | YELSKY HOLDINGS'],['Decision cutoff',asOf],[s.units || (filings?'USD in dollars. Percentages and percentage points as displayed.':'USD in millions, except ratios and per-share amounts')],[s.note || (filings?'SEC annual snapshot. Blank changes indicate unavailable comparisons.':'Exported scenario snapshot; edit assumptions in the website to recalculate.')],[],s.headers,...s.rows.map(r=>r.cells||r)];
    const cols=Math.max(...rows.map(r=>r.length));
    function column(n){let out='';for(n++;n>0;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;}
    const content=rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((c,j)=>{const ref=column(j)+(i+1);if(filings && c==null)return '<c r="'+ref+'"/>';if(filings && Number.isFinite(c))return '<c r="'+ref+'"><v>'+c+'</v></c>';if(c&&typeof c==='object'){if(c.v===null)return '<c r="'+ref+'"/>';const val=c.fmt==='usd'||c.fmt==='shares'?c.v/1e6:c.v;return '<c r="'+ref+'" s="'+(c.fmt==='rate'?5:c.fmt==='percent'?3:c.fmt==='price'?4:2)+'"><v>'+val+'</v></c>';}return '<c r="'+ref+'" s="'+(i===0||i===5?1:0)+'" t="inlineStr"><is><t xml:space="preserve">'+xmlEscape(c??'')+'</t></is></c>';}).join('')+'</row>').join('');
    files['xl/worksheets/sheet'+(index+1)+'.xml']='<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="6" topLeftCell="B7" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="46" customWidth="1"/><col min="2" max="'+Math.max(2,cols)+'" width="22" customWidth="1"/></cols><sheetData>'+content+'</sheetData><pageSetup orientation="landscape" paperSize="9"/></worksheet>';
  }
  return storedZip(files);
}
// The trend, table and workbook must agree even when history loads
// after the summary row was checked. Do not modify the filing packet.
function reviewedStatementHistory(row,asOf=null){
  let history=(row.history?.length?row.history:[{period_end:row.period_end,values:row.metrics,evidence:row.evidence,period_starts:row.period_starts,annual_sources:row.annual_sources,annual_exclusions:row.annual_exclusions}]).slice(0,5).reverse();
  if (typeof report!=="undefined" && report.sec_issuers) {
    // Apply the same public receipt checks to displayed history and the
    // workbook. A later scenario date cannot unlock a newer filing.
    const cutoff=asOf && asOf<report.as_of?asOf:report.as_of;
    const eligible=new Map(), tags=statementTags();
    try {
      for (const year of annualReceipts(row,cutoff)) eligible.set(year.period,year);
    } catch {
      // Keep unrelated scenario controls usable without exporting rejected facts.
      eligible.clear();
    }
    // Keep dated trend slots when a user moves the analytical cutoff.
    // The one-row fallback must still have a real published fiscal date.
    history=history.filter(h=>h && typeof h.period_end==="string" &&
      (row.history?.length || eligible.has(h.period_end))).map(h=>{
      const year=eligible.get(h.period_end), values={}, evidence={}, origins={};
      for(const line of year?.lines||[]) {
        if(!line.url || !tags[line.key]?.includes(line.tag)) continue;
        values[line.key]=line.value;
        evidence[line.key]=h.evidence[line.key];
        if(line.origin) origins[line.key]=line.origin;
      }
      const fcf=year?.calculations.find(c=>c.name==="Free cash flow")?.value;
      if (Number.isFinite(fcf) && fcf===h.values?.free_cash_flow) {
        const cash=evidence.operating_cash, payment=evidence.capex;
        const dated=cash?.start && cash.start===payment?.start && cash.form===payment.form &&
          (!year.prior || adjacentFiscalStart(cash,year.prior));
        const current=h.period_end===row.period_end;
        if (!publishedOperatingModel(row) || dated && (!current ||
            fcf===publishedStatementFCF(row.metrics) && matchingModelPeriod(row,["operating_cash","capex"],cutoff,year))) {
          values.free_cash_flow=fcf;
        }
      }
      return {period_end:h.period_end,values,evidence,origins,period_starts:h.period_starts};
    });
  }
  return history.map(h=>({...h,values:{...h.values,free_cash_flow:publishedStatementFCF(h.values)}}));
}
// A downloaded detail is independent of the summary used by the screener.
// A failed detail load cannot use the embedded summary to validate itself.
function missingAnnualDetail(row) {
  return typeof report!=="undefined" && report.sec_issuers &&
    (row.history_path || report.row_chunks?.length) && (!Array.isArray(row.history) || !row.history.length);
}
function annualDetailNotice(row) {
  if (limitedModelHistory(row)) return (!row.history?.length ? "Embedded summary only. " : "")+
    "Legacy detail omitted: "+row.unlinked_model_fields+
    " observations, "+row.unlinked_model_years+" entire periods. "+
    "The issuer summary cannot validate all filing evidence. DCF withheld.";
  const failed = row.history_warning ? "Historical detail could not be loaded. " : "";
  return failed + "Embedded summary only. Annual detail unavailable for reconciliation. DCF withheld.";
}
function dcfRevenueMatches(row,asOf,history) {
  if (typeof report==="undefined" || !report.sec_issuers) return true;
  if (missingAnnualDetail(row) || limitedModelHistory(row)) return false;
  const latest=history.at(-1);
  if (!latest || latest.period_end!==row.period_end || !(latest.values.revenue>0) ||
      latest.values.revenue!==row.metrics?.revenue) return false;
  const annual=latest.evidence.revenue;
  const summary=reviewedStatementHistory({...row,history:undefined},asOf)[0]?.evidence?.revenue;
  if(!annual || !summary) return false;
  return ["tag","filed","accession"].every(k=>annual[k]===summary[k]) &&
    ["start","form","taxonomy","currency","unit"].every(k=>
      annual[k]==null || summary[k]==null || annual[k]===summary[k]);
}
function financialSections(row,a,result,mode,debtKnown,sharesKnown,asOf=null){
  const history=reviewedStatementHistory(row,asOf);
  if(result && !dcfRevenueMatches(row,asOf,history)) result=null;
  const groups=[['Income statement',[['Revenue','revenue'],['Cost of revenue','cost_of_revenue'],['Gross profit','gross_profit'],['Research and development','research_development'],['Selling, general and administrative','selling_general_administrative'],['Operating income','operating_income'],['Interest expense','interest_expense'],['Income before tax','pretax_income'],['Income tax expense','tax_expense'],['Net income','net_income']]],['Balance sheet',[['Cash and equivalents','cash'],['Current assets','current_assets'],['Property, plant and equipment, net','property_plant_equipment'],['Total assets','assets'],['Current liabilities','current_liabilities'],['Current portion of long-term debt','debt_current'],['Noncurrent long-term debt','debt_noncurrent'],['Total liabilities','liabilities'],["Stockholders’ equity",'equity'],['Retained earnings','retained_earnings']]],['Cash flow statement',[['Operating cash flow','operating_cash'],['Depreciation and amortization','depreciation_amortization'],['Capital expenditure (cash outlay)','capex'],['Investing cash flow','investing_cash'],['Financing cash flow','financing_cash'],['Free cash flow (CFO − capex)','free_cash_flow']]]];
  const sections=groups.map(([title,keys])=>({title,headers:['USD in millions',...history.map(h=>h.period_end||'Unavailable')],rows:keys.map(([name,key])=>({cells:[name,...history.map(h=>valueCell(key==="free_cash_flow"?publishedStatementFCF(h.values):h.values[key]))],total:['net_income','assets','liabilities','equity','free_cash_flow'].includes(key)}))}));
  // Comparative periods can be revised unevenly. Three individually valid
  // amounts do not prove that the same filing reported all three together.
  const sec=typeof report!=="undefined" && report.sec_issuers;
  const mixed=[], balances=history.map(h=>{
    const keys=["assets","liabilities","equity"], v=h.values;
    if(!keys.every(k=>Number.isFinite(v[k]))) return null;
    if(sec) {
      // reviewedStatementHistory has already checked identity, units, tags
      // and fiscal end for each accepted line, including legacy receipts.
      const proofs=keys.map(k=>h.evidence[k]);
      if(!proofs.every(p=>p.accession===proofs[0].accession && p.filed===proofs[0].filed) ||
         new Set(proofs.map(p=>p.form).filter(f=>f!=null)).size>1) {
        mixed.push(h.period_end);
        return null;
      }
    }
    const difference=v.assets-v.liabilities-v.equity;
    return Number.isFinite(difference)?difference:null;
  });
  if(sec) sections[1].note="Balance check requires one filing. "+
    (mixed.length?"Different filings for "+mixed.join(", ")+". ":"")+
    "Noncontrolling interests and other items may affect the difference.";
  sections[1].rows.push({cells:['Assets − liabilities − reported equity',...balances.map(v=>valueCell(v))],total:true});
  const assumptions={title:'Assumptions',headers:['Model input','Value','Basis'],rows:Object.entries(a).filter(([k])=>mode==='bridge'||!['da_ratio','capex_ratio','nwc_ratio'].includes(k)).map(([k,v])=>[k.replaceAll('_',' '),valueCell(k==='net_debt'&&!debtKnown||k==='shares'&&!sharesKnown?null:v,['net_debt'].includes(k)?'usd':k==='shares'?'shares':k==='years'?'number':k==='ev_ebitda_multiple'||k==='fcff_to_nopat'?'multiple':['discount_rate','terminal_growth'].includes(k)?'rate':'percent'),'Editable scenario input; verify before use'])};
  sections.push(assumptions);
  if(result){
    const f=result.forecast,metric=(label,key,fmt='usd')=>({cells:[label,...f.map(y=>valueCell(y[key],fmt))],total:['cash','discounted'].includes(key)});
    sections.push({title:'DCF forecast',headers:['USD in millions',...f.map(y=>'Year '+y.year+'E')],rows:[metric('Revenue','revenue'),metric('Operating income (EBIT)','ebit'),metric('Cash taxes on EBIT (scenario)','tax'),metric('Net operating profit after tax','nopat'),...(mode==='bridge'?[metric('Add depreciation and amortization','da'),metric('Less capital expenditure','capex'),metric('Less change in working capital','nwc')]:[]),metric(mode==='bridge'?'Unlevered free cash flow':'FCFF proxy (not reconciled FCFF)','cash'),metric('Discount factor','discount','number'),metric('Present value of cash flows','discounted')]});
    const equity=debtKnown?result.equity:null,perShare=debtKnown&&sharesKnown?result.perShare:null;
    sections.push({title:'Valuation bridge',headers:['Valuation component','Value'],rows:[['PV of forecast cash flows',valueCell(result.pv)],['Terminal value, undiscounted',valueCell(result.terminal)],['PV of terminal value',valueCell(result.terminalPV)],{cells:['Enterprise value',valueCell(result.enterprise)],total:true},['Less net debt (negative = net cash)',valueCell(debtKnown?a.net_debt:null)],{cells:['Equity value scenario',valueCell(equity)],total:true},['Diluted shares (millions)',valueCell(sharesKnown?a.shares:null,'shares')],['Value per share',valueCell(perShare,'price')],['Discount to modeled value at dated close',valueCell(perShare>0&&row.market_price?.close>0?1-row.market_price.close/perShare:null,'percent')],['Modeled upside / downside at dated close',valueCell(perShare>0&&row.market_price?.close>0?perShare/row.market_price.close-1:null,'percent')],['Terminal value / enterprise value',valueCell(result.enterprise>0?result.terminalPV/result.enterprise:null,'percent')],['Exit-year EV / EBITDA enterprise value (future value)',valueCell(result.exitEnterprise)],['Present value of exit-year enterprise value',valueCell(result.exitEnterprise===null?null:result.exitEnterprise/(1+a.discount_rate)**a.years)]]});
    const growths=[-0.01,-0.005,0,.005,.01].map(d=>a.terminal_growth+d),discounts=[-.02,-.01,0,.01,.02].map(d=>a.discount_rate+d);
    sections.push({title:'Sensitivity',headers:['Enterprise value / discount rate',...growths.map(modelRate)],rows:discounts.map(d=>[modelRate(d),...growths.map(g=>{try{return valueCell(modelProjection(row.metrics.revenue,{...a,discount_rate:d,terminal_growth:g},mode).enterprise);}catch{return valueCell(null);}})])});
  }
  if(result&&asOf){
    const periods=projectTimePeriods(row.metrics.revenue,a,asOf,mode);
    sections.push({title:'Time-period projections',headers:['Financial scenario','Period end','End annual revenue run-rate ($m)','Revenue over period ($m)','EBIT over period ($m)',mode==='bridge'?'FCFF over period ($m)':'FCFF proxy over period ($m)'],rows:periods.map(p=>({id:p.id,cells:[p.label,p.endDate,valueCell(p.annualRunRate),valueCell(p.revenue),valueCell(p.ebit),valueCell(p.cash)]}))});
  }
  if(row.market_price){
    const quote=row.market_price;
    sections.push({title:'Market price',headers:['End-of-day price snapshot','Value'],rows:[['Last daily close',valueCell(quote.close,'price')],['Price date',quote.as_of],['Source',quote.source],['Currency',quote.currency],['Adjustment policy',quote.adjustment_policy],['Availability','End-of-day; not live or intraday. A downloaded workbook is a dated snapshot.']]});
  }
  const sources=[];
  if(missingAnnualDetail(row) || limitedModelHistory(row)) {
    const detailNotice = annualDetailNotice(row);
    for (const statement of sections.slice(0,3)) statement.note=[detailNotice,statement.note].filter(Boolean).join(" ");
    sources.push(["Coverage",detailNotice]);
  }
  for(const h of history)for(const [key,e] of Object.entries(h.evidence||{})){
    const accession=String(e.accession||'');
    const index=/^\d{10}-\d{2}-\d{6}$/.test(accession) && /^\d{1,10}$/.test(row.cik) && Number(row.cik)>0?
      'https://www.sec.gov/Archives/edgar/data/'+Number(row.cik)+'/'+accession.replaceAll('-','')+'/'+accession+'-index.htm':'';
    const origin=h.origins?.[key];
    sources.push([key.replaceAll('_',' '),h.period_end,e.tag,e.filed,accession,index,
      e.form||'',e.start||h.period_starts?.[key]||'',e.unit||'',e.taxonomy||'',String(row.cik||''),
      origin?.event||'',origin?.timestamp||'',origin?.digest||'']);
  }
  if(row.market_cap_provenance){const p=row.market_cap_provenance;sources.push(['Market-cap source',p.source,p.estimated?'Estimated · not verified current diluted shares':'Provider/supplied input']);if(p.estimated)sources.push(['Share-count evidence',p.shares_date,'dei:EntityCommonStockSharesOutstanding',p.shares_filed,p.accession,p.filing_url],['Estimate adjustment','Price '+p.price_date+' · split multiplier '+p.split_adjustment+' · '+p.split_source],['Estimate limitation','Issuance, buybacks and conversions since the share date are not modeled.']);}
  sources.push(['Methodology','Historical values are selected SEC facts, not complete audited statements. Missing figures remain blank.']);
  if(sec) sources.push(['Balance check',sections[1].note]);
  sources.push(['Historical FCF','Operating cash less a nonnegative PP&E payment. Signed payments stay as filed. Missing or unreconciled free cash flow is blank.']);
  if(typeof report!=="undefined" && report.sec_issuers) sources.push(['SEC coverage','Blank historical values include rejected filing receipts. Cash flow requires matching filings and consistent fiscal starts.']);
  sources.push(['Projection convention','Smooth annual growth, no seasonality; months use months/12 and the week uses 7/365.25 years. Not price forecasts or company guidance.']);
  if (mode==="proxy" && row.model?.defaults) {
    const proxy=cashConversionDefault(row,row.model.defaults);
    const basis=!Number.isFinite(a.fcff_to_nopat)?"No conversion supplied.":
      proxy===null?"Analyst input. No verified historical default.":
      publishedOperatingModel(row) && a.fcff_to_nopat===Number(proxy.toPrecision(9))?
        "Matches the dated annual cash conversion default.":"Analyst input.";
    sources.push(["FCFF conversion",basis]);
  }
  sources.push(['Cash-flow method',mode==='bridge'?'NOPAT + D&A - capex - change in working capital; analyst assumptions':'FCFF proxy; CFO minus capex is not unlevered FCFF.']);
  if(!debtKnown)sources.push(['Missing input','Net debt is unknown; equity value is unavailable.']);
  if(!sharesKnown)sources.push(['Missing input','Verified diluted shares are unknown; per-share value is unavailable.']);
  for(const warning of row.model?.warnings||[])sources.push(['Review',warning]);
  sections.push({title:'Sources and notes',headers:['Metric','Period end','SEC tag','Filed','Accession','Original filing',
    'Form','Period start','Reported unit','Taxonomy','Issuer CIK','Source event','Recorded UTC','Member SHA-256'],rows:sources});return sections;
}
function modelTemplates(row){
  const operating=row.model?.model_type==='operating_dcf'&&Boolean(row.model.defaults);
  const sector=row.model?.model_type;
  return [
    {id:'statements',name:'Historical statements',enabled:true,note:'Review available annual income, balance-sheet and cash-flow extracts.'},
    {id:'dcf_proxy',name:'Operating DCF · proxy',enabled:operating,note:'Uses the existing FCFF conversion scenario. Operating companies with sufficient facts only.'},
    {id:'dcf_bridge',name:'Operating DCF · explicit FCFF',enabled:operating,note:'NOPAT plus D&A, less capex and working-capital investment.'},
    {id:'multiple',name:'EV / EBITDA exit multiple',enabled:operating,note:'Analyst-supplied exit multiple and EBITDA margin; future and present values are separated.'},
    {id:'residual_income',name:'Bank / insurer residual income',enabled:sector==='residual_income',note:'Available for eligible banks and insurers with equity and earnings facts.'},
    {id:'ffo_multiple',name:'REIT FFO proxy',enabled:sector==='ffo_multiple',note:'Available for eligible REITs; the proxy is not reported or adjusted FFO.'},
    {id:'rnpv_runway',name:'Biotech runway / rNPV scenario',enabled:sector==='rnpv_runway',note:'Available for eligible pre-revenue biotech. Pipeline rNPV is an analyst input.'},
    {id:'dividend_discount',name:'Utility dividend discount',enabled:sector==='dividend_discount',note:'Available for eligible utilities; verify dividends and cost of equity.'},
    {id:'three_statement',name:'Integrated three-statement model',enabled:row.category==='operating',note:'Linked annual income statement, balance sheet, cash flow and debt/cash schedules. Verify opening balances and assumptions.'},
    {id:'comps',name:'Comparable company analysis',enabled:row.category==='operating',note:'Trailing P/E and EV proxy multiples across same-SIC operating peers, with coverage counts.'},
    {id:'scenarios',name:'Bull / base / bear and sensitivity',enabled:operating,note:'Growth, margin and WACC shifts around your editable base DCF; includes sensitivity grid.'},
    {id:'factors',name:'Factor and quantitative rankings',enabled:true,note:'Saved quality, growth, value and profitability ranks; unsupported price factors remain unavailable.'},
    {id:'lbo',name:'Leveraged buyout model',enabled:false,note:'Planned: acquisition financing, debt waterfall, cash sweeps, MOIC and IRR.'}
  ];
}
let valuationCompany=null,valuationState=null;
function valElement(tag,text,className){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;}
function renderFinancialTable(section){const wrap=valElement('div',undefined,'val-table-wrap'),table=valElement('table',undefined,'val-table'),head=document.createElement('thead'),tr=document.createElement('tr');table.append(valElement('caption',section.title));for(const cell of section.headers)tr.append(valElement('th',showValue(cell)));head.append(tr);table.append(head);const body=document.createElement('tbody');for(const record of section.rows){const row=valElement('tr',undefined,record.total?'val-total':'');for(const cell of record.cells||record){const td=valElement('td',showValue(cell));if(typeof cell==='string'&&cell.startsWith('https://www.sec.gov/')){td.replaceChildren();const a=valElement('a','Open filing ↗');a.href=cell;a.target='_blank';a.rel='noopener noreferrer';td.className='val-source';td.append(a);}row.append(td);}body.append(row);}table.append(body);wrap.append(table);return wrap;}
// A comparative column can change classification in a later filing. Never
// treat a missing payment in that filing as either zero or the earlier line.
function matchedCashReceipts(row,cutoff) {
  const t=row.trailing;
  if (!t?.evidence && !cutoff) return true; // arithmetic-only, unpublished model
  if (trailingStatementScope(row,t?.annual_end,t?.period_end,cutoff)) return false;
  const q=row.quarterly_filing;
  if (q?.status==="available" && q.period_end===t?.period_end) {
    try {
      const b=periodBridge(row,cutoff);
      return !!b.ttm && !b.conflict && b.ttm.fcf===t.free_cash_flow;
    } catch {
      return false;
    }
  }
  // A later 10-Q can reprint the interim column used by an earlier TTM.
  // Its current-period facts cannot replace that comparative column.
  if (reviewedTrailingCash(row,t?.annual_end,t?.period_end)) return false;
  try {
    const year=annualReceipts(row,cutoff)[0];
    const pair=["operating_cash","capex"].map(k=>year?.lines.find(x=>x.key===k));
    if (!year || year.period!==t?.annual_end || year.fcfConflict || !sameAnnualFiling(...pair) ||
        pair.some(line=>line.value!==row.metrics?.[line.key] ||
          year.prior && !adjacentFiscalStart(line,year.prior))) return false;
    if (q?.accession && q.accession===t?.evidence?.current?.[0]?.accession) {
      if (q.period_end<=t.period_end || q.filed!==t.evidence.current[0].filed ||
          !interimReceipts(row,cutoff) || (!q.cik && !q.source_url)) return false;
    }
    return !!trailingCashClaims(row,cutoff,null,null,year);
  } catch {
    return false;
  }
}
function standaloneAnnualCash(row,cutoff) {
  const amount=publishedStatementFCF(row.metrics);
  if (amount===null) return null;
  try {
    const year=annualReceipts(row,cutoff)[0];
    if (!year || year.period!==row.period_end || year.fcfConflict) return null;
    const pair=["operating_cash","capex"].map(key=>year.lines.find(line=>line.key===key));
    if (!sameAnnualFiling(...pair) || pair.some(line=>row.prior_end && !adjacentFiscalStart(line,row.prior_end))) return null;
    return statementFCF(pair[0].value,pair[1].value)===amount?amount:null;
  } catch {
    return null;
  }
}

function interimModelEvidence(row) {
  const filing = modelFiling(row);
  // Standalone cash-only packets have no forecast or history detail. Their
  // trailing bridge still validates the annual and two interim receipts.
  const cashOnly=!row.model && row.history===undefined && row.metrics?.revenue===undefined;
  const cutoff=typeof report==="undefined"?undefined:report.as_of;
  const annual=cashOnly && typeof report!=="undefined" && report.sec_issuers?
    standaloneAnnualCash(row,cutoff):modelAnnualCash(row);
  const t=row.trailing;
  const trailing=t?.status==="available" && annual!==null && t.annual_end===row.period_end &&
    matchedCashReceipts(row,cutoff) &&
    publishedStatementFCF(t)!==null && Number.isFinite(t.current_ytd_fcf) && Number.isFinite(t.prior_ytd_fcf) &&
    annual+t.current_ytd_fcf-t.prior_ytd_fcf===t.free_cash_flow ? t : null;
  const annualPeriod = row.period_end || "Annual period unavailable";
  const sections = [{
    title: "Annual and trailing free cash flow",
    headers: ["Cash flow measure", "Period end", "USD millions"],
    rows: [
      ["Annual CFO less capex", annualPeriod, valueCell(annual)],
      ["Trailing CFO less capex", trailing?.period_end || "Unavailable",
        valueCell(trailing?.status === "available" ? trailing.free_cash_flow : null)],
    ],
  }];
  if (trailing?.status === "available") {
    sections[0].rows.push(
      ["Current comparable YTD FCF", trailing.period_end, valueCell(trailing.current_ytd_fcf)],
      ["Prior comparable YTD FCF", trailing.comparable_end || "Prior comparable period", valueCell(trailing.prior_ytd_fcf)],
    );
  }
  if (filing?.status !== "available") return sections;
  const scope=trailingStatementScope(row,row.period_end,filing.period_end,cutoff);
  if (scope?.paymentOnly) {
    let cash=null;
    try { cash=periodBridge(row,cutoff).operatingCash; } catch { /* No matching year. */ }
    sections[0].rows.push(["Trailing operating cash",filing.period_end,valueCell(cash)]);
  }
  if (scope?.note) sections.push({
    title:scope.paymentOnly?"Change of payment scope":"Change of accounting acquirer",
    headers:["Basis","Filed","Accession","SEC filing"],
    rows:scope.sources.map(s=>[s.label,s.filed,s.accession,s.url]).concat([[scope.note,"","",""]])
  });
  const factLabels = {
    revenue: "Revenue", operating_income: "Operating income",
    operating_cash: "Operating cash flow", capex: "Capital expenditures",
    cash: "Cash and equivalents", debt_current: "Current portion of long-term debt",
    debt_noncurrent: "Noncurrent long-term debt", shares_outstanding: "Common shares outstanding",
    basic_weighted_average_shares: "Basic weighted-average shares (EPS basis)",
    diluted_weighted_average_shares: "Diluted weighted-average shares (EPS basis)",
  };
  const basisLabels = {
    three_months: "Three months", year_to_date: "Fiscal year to date",
    point_in_time: "Point in time",
  };
  const facts = filing.facts.filter(fact => Object.hasOwn(factLabels, fact.key));
  if (!facts.length) return sections;
  sections.push({
    title: "Selected " + filing.form + " evidence",
    headers: ["Metric", "Basis", "Period / observation", "Amount (millions)", "SEC tag", "Filed", "Accession", "Source"],
    rows: facts.map(fact => [
      factLabels[fact.key], basisLabels[fact.basis],
      fact.start ? fact.start + " to " + fact.end : fact.end,
      valueCell(fact.value, fact.unit === "shares" ? "shares" : "usd"),
      fact.tag, filing.filed, filing.accession, filing.source_url,
    ]),
  });
  return sections;
}

// The wrapper CIK alone cannot establish ownership of a legacy history.
// Validate the raw shape before retaining any year or caching its notes.
function modelHistoryMatches(row, packet) {
  const years=packet?.history;
  if (!Array.isArray(years) || !filingIdentity(row,packet)) return false;
  if (!years.length) return row.period_end==null && row.prior_end==null &&
    !Object.keys(row.evidence||{}).length;
  if (years[0]?.period_end!==row.period_end ||
      (row.prior_end!=null && years[1]?.period_end!==row.prior_end)) return false;
  const isRecord=value=>value && typeof value==="object" && !Array.isArray(value);
  const bound=report.financial_build_id!==undefined;
  const accessions=new Set();
  for (const [i,h] of years.entries()) {
    if (!isRecord(h) || !filingIdentity(row,h) || (bound && h.cik===undefined) || !terminalFilingDay(h.period_end) || h.period_end>=report.as_of ||
        (i && h.period_end>=years[i-1].period_end) ||
        !isRecord(h.values) || !isRecord(h.evidence) ||
        !Object.keys(h.evidence).some(key=>Number.isFinite(h.values[key]))) return false;
    for (const receipt of Object.values(h.evidence)) {
      if (!filingIdentity(row,receipt) || (bound && receipt.cik===undefined)) return false;
      if (receipt.accession) accessions.add(receipt.accession);
    }
  }
  if (report.financial_history_root===undefined && !legacyAnnualOwner(row,years,false)) return false;
  // Accessions, not their prefixes, identify submissions. Another listing
  // of the same CIK is fine. A different issuer claiming one is a conflict.
  for (const other of report.rows||[]) {
    if (!filingRowCik(other) || Number(other.cik)===Number(row.cik)) continue;
    if (Object.values(other.evidence||{}).some(r=>accessions.has(r?.accession))) return false;
  }
  return true;
}

// Model views clone rows for period comparisons but retain the original
// summary evidence object. Never revive a rejected receipt on fallback.
const modelSummaryConflicts=new WeakMap();
function reviewModelSummary(row, history) {
  const evidence=row.evidence;
  if (!evidence || typeof evidence!=="object") return;
  const subject={...row,history};
  const bad=annualFormConflicts([subject]);
  for (const acc of filingDateConflicts([subject])) bad.add(acc);
  const ids=new Set(Object.values(evidence).map(r=>r?.accession).filter(Boolean));
  for (const peer of report.rows||[]) {
    if (!filingRowCik(peer) || Number(peer.cik)===Number(row.cik)) continue;
    for (const receipt of Object.values(peer.evidence||{})) {
      if (ids.has(receipt?.accession)) bad.add(receipt.accession);
    }
  }
  modelSummaryConflicts.set(evidence,bad);
}

// Historical publications have no per-fact issuer. Only a validated
// issuer summary can bind a filing. A trusted field in a mixed year must
// never authorize another receipt or extend trust to a different filing.
function linkedModelYears(row, years, original=years) {
  if (!years.length || report.financial_build_id!==undefined)
    return {history:years,omitted:0};
  const tags=statementTags(), known=new Set(), currentKeys=new Set();
  const reviewed=line=>line.url && line.comparable && tags[line.key]?.includes(line.tag);
  const pair=line=>line.accession+"|"+line.filed;
  function addSummary(peer) {
    const current=annualReceipts({...peer,history:undefined},report.as_of)[0];
    for (const line of current?.lines||[]) {
      if (reviewed(line) && filingIdentity(peer,peer.evidence?.[line.key])) {
        known.add(pair(line));
        if (peer===row) currentKeys.add(line.key);
      }
    }
  }
  addSummary(row);
  for (const peer of report.rows||[]) {
    if (peer!==row && filingRowCik(peer) && Number(peer.cik)===Number(row.cik) &&
        terminalFilingDay(peer.period_end)) addSummary(peer);
  }
  const periods=new Map(annualReceipts({...row,history:years},report.as_of).map(p=>[p.period,p]));
  const history=[];
  let omitted=0;
  for (const year of years) {
    const values={}, evidence={}, period_starts={};
    for (const line of periods.get(year.period_end)?.lines||[]) {
      if (!reviewed(line) || !known.has(pair(line))) continue;
      const key=line.key;
      if (year.period_end===row.period_end) {
        const anchor=row.evidence?.[key];
        if (!currentKeys.has(key) || row.metrics?.[key]!==line.value ||
            anchor?.tag!==line.tag || pair(anchor)!==pair(line)) continue;
      }
      values[key]=line.value;
      evidence[key]=year.evidence[key];
      if (year.period_starts?.[key]) period_starts[key]=year.period_starts[key];
    }
    if (!Object.keys(evidence).length) continue;
    // Retain a conflicting stored result for the existing FCF check only
    // when both of its inputs survived the ownership filter.
    if (evidence.operating_cash && evidence.capex && Object.hasOwn(year.values,"free_cash_flow"))
      values.free_cash_flow=year.values.free_cash_flow;
    history.push({period_end:year.period_end,values,evidence,period_starts,
      annual_exclusions:year.annual_exclusions});
  }
  // Count before any conflict, scope or unit filter. A missing key,
  // its orphaned amount and its receipt are one observation, not three.
  const retained=new Map(history.map(h=>[h.period_end,h.evidence]));
  for (const raw of original) {
    const expected=new Set(Object.keys(raw.evidence));
    for (const key of Object.keys(raw.values)) {
      if (Object.hasOwn(tags,key) && raw.values[key]!=null) expected.add(key);
    }
    if (raw.period_end===row.period_end) for (const key of currentKeys) expected.add(key);
    const actual=retained.get(raw.period_end)||{};
    for (const key of expected) if (!Object.hasOwn(actual,key)) omitted++;
  }
  return {history,omitted};
}
function limitedModelHistory(row) {
  return !!(row.unlinked_model_years || row.unlinked_model_fields);
}

async function openValuation(row){
  if(typeof navigateWorkspace==='function')navigateWorkspace('models');
  valuationCompany=row;valuationState=null;
  if (report.sec_issuers) reviewModelSummary(row,row.history);
  if(row.history_path && (!row.history || (report.sec_issuers && ((missingAnnualDetail(row) && row.period_end) || limitedModelHistory(row))))){
    $('valuation-studio').replaceChildren(valElement('div','Loading financial statements…','val-body'));
    try{
      const data=await verifiedAnnualHistory(row);
      const raw=originalAnnualPackets.get(data)||data;
      if (report.sec_issuers) {
        if (!modelHistoryMatches(row,raw))
          throw Error("Annual history cannot be reconciled to the issuer summary.");
        reviewModelSummary(row,raw.history);
      }
      const {history:visible,omitted}=report.sec_issuers ? linkedModelYears(row,data.history,raw.history) :
        {history:data.history,omitted:0};
      row.unlinked_model_fields=omitted;
      row.unlinked_model_years=raw.history.length-visible.length;
      row.history=visible;
      row.annual_notes=limitedModelHistory(row) ? undefined : data.annual_notes;
      row.history_warning=null;
    }
    catch {
      delete row.history;
      delete row.annual_notes;
      delete row.unlinked_model_years;
      delete row.unlinked_model_fields;
      row.history_warning='Historical detail could not be loaded.';
    }
  }
  if(valuationCompany===row)renderValuationStudio();
}
// Filed supplemental tables only. No series is backfilled with a later release,
// a third-party adjusted close, diluted EPS shares or a different issuer's debt.
// Reference keys for the reviewed 8-K supplements only. The publisher
// strips later keys before assembling a report. DOC uses a filing agent.
// Check components in printed order. Swapping two debt lines can preserve
// the reconciled total while changing the meaning of each displayed value.
const capitalizationReview=Object.freeze(/*CAPITALIZATION_KEYS*/{
  "0000726728": ["Realty Income Corporation","Common units of Realty Income Limited Partnership held by third parties","Pro-rata debt",["Senior unsecured notes and bonds","Unsecured term loans","Revolvers and commercial paper","Mortgages payable"]],
  "0000726728|2025-03-31|2025-05-05|0000726728-25-000093|19": [903062,58.01,2682,[23157503,2393940,1701896,702197],52386627,155583,52542210,27955536,319007,80498,80179,52542,27956,319],
  "0000726728|2025-06-30|2025-08-06|0000726728-25-000129|19": [914285,57.61,2682,[25198035,1956659,1472185,697930],52671959,154510,52826469,29324809,800447,82151,81351,52826,29325,800],
  "0000726728|2025-09-30|2025-11-03|0000726728-25-000146|19": [919893,60.79,2682,[25087.2,1637.4,1915.5,697.5],55920.3,163,56083.3,29337.6,417.2,85421,85004,56083,29338,417],
  "0000726728|2025-12-31|2026-02-24|0000726728-26-000009|20": [933975,56.37,2682,[25343.8,1711,1967.8,697.1],52648.2,151.2,52799.4,29719.7,419.4,82519,82100,52799,29720,419],
  "0000726728|2026-03-31|2026-05-06|0000726728-26-000028|24": [932474,61.18,2682,[25229,2383,2232,697],57049,164,57213,30541,388,87754,87366,57213,30541,388],
  "0000726728|2026-06-30|2026-08-05|0000726728-26-000044|32": [946202,61.96,2682,[25416.1,2496.7,2556.5,696.2],58626.7,166.2,58792.9,31165.5,534.6,89959,89424,58793,31166,535],
  "0000726728|2026-09-30|2026-11-02|0000726728-26-000056|32": [950964,54.3,2682,[26788.3,2494.8,1791.4,929.6],51637.3,145.6,51782.9,32004.1,355.8,83787,83431,51783,32004,356],
  "0000765880": ["Healthpeak Properties, Inc.","Convertible partnership and OP units","Consolidated and joint venture debt",["Consolidated debt","Joint venture debt"]],
  "0000765880|2026-03-31|2026-05-05|0001628280-26-030561|11": [695263,16.43,13945,[10422772,211936],null,null,11652287,null,null,null,22286995,null,null,null],
  "0000765880|2026-06-30|2026-08-04|0001628280-26-052608|11": [689465,21.4,13852,[10032186,212248],null,null,15050984,null,null,null,25295418,null,null,null],
  "0000765880|2026-09-30|2026-11-02|0001628280-26-068878|11": [689536,19.97,13821,[9382345,221768],null,null,14046039,null,null,null,23650152,null,null,null]
}/*END_CAPITALIZATION_KEYS*/);

function datedValueBridge(archive,cik,cutoff) {
  const iso=v=>typeof v==="string" && /^\d{4}-\d\d-\d\d$/.test(v) &&
    Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
  const error=()=>{throw Error("Capitalization evidence failed validation. No values are shown.");};
  const amount=v=>Number.isFinite(v) && v>=0 && v<1e12;
  const count=v=>Number.isSafeInteger(v) && v>=0 && v<=1e10;
  const matches=(a,b,tolerance=1e-6)=>Math.abs(a-b)<=tolerance;
  if(!Array.isArray(archive) || typeof cik!=="string" || !/^\d{10}$/.test(cik) || !iso(cutoff)) error();
  const candidates=archive.filter(f=>f?.cik===cik);
  if(!candidates.length) return [];
  const realty=cik==="0000726728", company=candidates[0];
  if(candidates.length!==1 || !["0000726728","0000765880"].includes(cik) ||
      company.currency!=="USD" || company.ticker!==(realty?"O":"DOC") ||
      !Array.isArray(company.rows) || company.rows.length>120 || !Array.isArray(company.debtLabels) ||
      company.debtLabels.length!==(realty?4:2) ||
      JSON.stringify([company.name,company.otherClass,company.debtBasis,company.debtLabels])!==
        JSON.stringify(capitalizationReview[cik])) error();
  const periods=new Set(),accessions=new Set(),points=[];
  for(const r of company.rows) {
    if(!iso(r?.filed) || !iso(r.period) || typeof r.accession!=="string" || !Number.isInteger(r.page)) error();
    const key=[cik,r.period,r.filed,r.accession,r.page].join("|");
    const amounts=[r.shares,r.price,r.otherShares,r.debtParts,r.common,r.other,r.equity,r.debt,r.cash,
      r.totalMarket,r.enterprise,r.summaryEquity,r.summaryDebt,r.summaryCash];
    if(JSON.stringify(amounts)!==JSON.stringify(capitalizationReview[key])) error();
    if(r.filed>=cutoff) continue;
    const {period,filed,accession,shares,price,otherShares}=r;
    if(period>filed || periods.has(period) || accessions.has(accession) ||
        !/^\d{10}-\d{2}-\d{6}$/.test(accession) ||
        accession.slice(11,13)!==filed.slice(2,4) || r.form!=="8-K" || r.attachment!=="99.2") error();
    periods.add(period);
    accessions.add(accession);
    const folder="https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+accession.replaceAll("-","")+"/";
    const quarter=["03-31","06-30","09-30","12-31"].indexOf(period.slice(5))+1;
    const document=realty?"realtyincomeq"+quarter+period.slice(0,4)+"supple.htm":
      "ex992"+period.slice(5,7)+period.slice(8,10)+period.slice(0,4)+".pdf#page="+r.page;
    if (!quarter || r.index!==folder+accession+"-index.htm" || r.exhibit!==folder+document ||
        !Number.isInteger(r.page) || r.page<1 || r.page>100 || r.shareUnit!=="thousands" ||
        !count(shares) || shares===0 || !count(otherShares) || !amount(price) || !price || price>1e6 ||
        !matches(price*100,Math.round(price*100)) || !Array.isArray(r.debtParts) ||
        r.debtParts.length!==company.debtLabels.length || !r.debtParts.every(amount) ||
        !amount(r.equity) || !amount(r.enterprise)) error();
    const thousands=!realty || period<"2025-09-30";
    const scale=thousands?1000:1;
    if (r.amountUnit!==(thousands?"USD thousands":"USD millions") ||
        r.summaryUnit!==(realty?"USD millions":"USD thousands")) error();
    const calculated=shares*price/1000,units=otherShares*price/1000;
    const equity=r.equity/scale,parts=r.debtParts.map(v=>v/scale);
    const debt=parts.reduce((a,b)=>a+b,0);
    const enterprise=r.enterprise/(realty?1:1000);
    let common=calculated,other=units,cash=null,method;
    if(realty) {
      const digits=thousands || period==="2026-03-31"?0:1;
      const tolerance=0.5/scale/10**digits+1e-7;
      const basis=period<"2025-12-31"?"Cash and cash equivalents":"Pro-rata cash and cash equivalents";
      if(r.debtNetLabel!==undefined || ![r.cash,r.common,r.other,r.debt,r.totalMarket].every(amount) ||
          r.amountDigits!==digits || r.cashBasis!==basis || !matches(debt,r.debt/scale) ||
          !matches(calculated,r.common/scale,tolerance) || !matches(units,r.other/scale,tolerance) ||
          !matches(equity,(r.common+r.other)/scale) || Math.round(equity)!==r.summaryEquity ||
          Math.round(r.debt/scale)!==r.summaryDebt || Math.round(r.cash/scale)!==r.summaryCash ||
          r.summaryEquity+r.summaryDebt!==r.totalMarket || r.totalMarket-r.summaryCash!==r.enterprise) error();
      common=r.common/scale;
      other=r.other/scale;
      cash=r.cash/scale;
      method="Equity + pro-rata debt − "+basis.toLowerCase();
    } else {
      if (r.debtNetLabel!==(period==="2026-03-31") || !matches(calculated+units,equity,0.000501) ||
          r.cash!==undefined || r.common!==undefined || r.other!==undefined) error();
      method="Equity + consolidated debt + joint venture debt"+(r.debtNetLabel?" (both labeled net)":"");
    }
    const reconstruction=realty?equity+debt-cash:equity+debt;
    if(!matches(reconstruction,enterprise,realty?0.500001:1e-6)) error();
    points.push({period,filed,accession,shares,otherShares,price,common,other,calculated,units,
      equity,parts,debt,cash,enterprise,reconstruction,residual:enterprise-reconstruction,
      method,debtNetLabel:r.debtNetLabel,commonReported:realty,cashBasis:r.cashBasis,exhibit:r.exhibit,index:r.index,page:r.page,
      originalUnit:r.amountUnit,summaryUnit:r.summaryUnit,summaryEquity:r.summaryEquity,
      summaryDebt:r.summaryDebt,summaryCash:r.summaryCash,totalMarket:r.totalMarket});
  }
  points.sort((a,b)=>a.period.localeCompare(b.period));
  for(const [i,current] of points.entries()) {
    if(!i) continue;
    const previous=points[i-1];
    const priceEffect=previous.shares*(current.price-previous.price)/1000;
    const sharesEffect=(current.shares-previous.shares)*current.price/1000;
    current.change={from:previous.period,priceEffect,sharesEffect,
      common:current.common-previous.common,
      rounding:current.common-previous.common-priceEffect-sharesEffect,
      enterprise:current.method===previous.method?current.enterprise-previous.enterprise:null};
  }
  return points;
}

function mountDatedValueBridge(root,archive,model,through) {
  if (!Array.isArray(archive) || !archive.length) return;
  const panel=valElement("details"),controls=valElement("div",undefined,"monitor-controls");
  panel.id="dated-value-bridge";
  const body=valElement("div"),status=valElement("p","","val-note"),detail=valElement("div");
  status.setAttribute("role","status");
  const field=(label,kind="select")=>{
    const el=valElement(kind),group=valElement("label",label+" ");
    el.setAttribute("aria-label",label);
    group.append(el);
    controls.append(group);
    return el;
  };
  const company=field("Capitalization issuer"), cutoff=field("Filed before","input"), measure=field("History measure");
  cutoff.type="date";
  cutoff.max=cutoff.value=through;
  for(const [k,v] of [["common","Common market cap"],["enterprise","Enterprise value"],["equity","Equity including units"]])
    measure.add(new Option(v,k));
  const fixed=(v,n=3)=>v==null?"—":(Math.abs(v)<0.5/10**n?0:v).toLocaleString("en-US",
    {minimumFractionDigits:n,maximumFractionDigits:n});
  const link=(title,href)=>{
    const a=valElement("a",title+" ↗");
    a.href=href;
    a.target="_blank";
    a.rel="noopener noreferrer";
    return a;
  };
  const note=text=>valElement("p",text,"val-note");
  const empty=()=>{body.replaceChildren();detail.replaceChildren();status.textContent="";};
  function inspect(firm,p) {
    detail.replaceChildren();
    const title=valElement("h4",firm.ticker+" · "+p.period+" · filed "+p.filed);
    const sources=note("8-K · ");
    sources.append(link(p.accession,p.index)," · ",link("Exhibit 99.2 · p. "+p.page,p.exhibit));
    detail.append(title,sources,note("Original table in "+p.originalUnit+", shares and units in thousands. "+
      "Period-end price in USD per share. All values below are USD millions."),
      terminalTable(["Component","Calculation or basis","Value"],[
        ["Common stock",fixed(p.shares,0)+" × $"+fixed(p.price,2)+" ÷ 1,000",fixed(p.calculated,5)],
        [firm.otherClass,fixed(p.otherShares,0)+" × $"+fixed(p.price,2)+" ÷ 1,000",fixed(p.units,5)],
        ["Reported equity","Common stock and units",fixed(p.equity)],
        ...p.parts.map((amount,i)=>[firm.debtLabels[i]+(p.debtNetLabel?", net":""),
          firm.debtBasis,fixed(amount)]),
        ...(p.cash===null?[]:[[p.cashBasis,"Deduct once",fixed(-p.cash)]]),
        ["Calculated EV",p.method,fixed(p.reconstruction)],
        ["Reported EV","As presented by the issuer",fixed(p.enterprise)],
        ["Difference","Reported EV − calculated EV",fixed(p.residual)]
      ]));
    if(p.commonReported) detail.append(note("Published common stock "+fixed(p.common)+" · partnership units "+fixed(p.other)+
      ". The issuer rounds each component in its summary. "+fixed(p.summaryEquity,0)+" + "+fixed(p.summaryDebt,0)+
      " = "+fixed(p.totalMarket,0)+" in market value. Subtract "+fixed(p.summaryCash,0)+" for EV of "+fixed(p.enterprise,0)+"."));
    else detail.append(note("Common stock and partnership values are derived separately. Healthpeak reports their combined equity value. "+
      "Its enterprise value adds both published debt lines. No separate cash deduction applies."));
    if(p.change) {
      const c=p.change;
      detail.append(valElement("h4","Change since "+c.from+" · USD millions"),
        terminalTable(["Common stock bridge","Basis","Change"],[
          ["Price","Earlier share count × price change",fixed(c.priceEffect,5)],
          ["Share count","Change in shares × current price",fixed(c.sharesEffect,5)],
          ["Rounding","Difference from reported values",fixed(c.rounding,5)],
          ["Common market cap","Price + shares + rounding",fixed(c.common,5)],
          ["Reported EV",c.enterprise===null?"Presentation changed":"Same reported basis",fixed(c.enterprise)]
        ]),note("Share changes are arithmetic effects. The table does not assign a cause to changes in share count."));
    }
  }
  function draw() {
    empty();
    const firm=archive.find(item=>item.cik===company.value);
    if(!firm) {
      status.textContent=model && !Array.from(company.options).some(el=>el.value===model.cik)?
        model.ticker+" · CIK "+model.cik+" · no matching issuer supplement. Choose a separate archive issuer to inspect.":
        "Select an issuer supplement.";
      return;
    }
    let points;
    try {points=datedValueBridge(archive,company.value,cutoff.value);}
    catch(e) {status.textContent=e.message;return;}
    if(!points.length) {status.textContent="No eligible filing before this cutoff.";return;}
    const key=measure.value;
    status.textContent=(model && model.cik!==firm.cik?"Separate archive · ":"")+firm.name+" · CIK "+firm.cik+
      " · "+points.length+" filings · USD millions · latest period "+points.at(-1).period;
    const headers=["Period","Filed","Stock price ($)","Common shares (000s)","Common market cap",
      "Equity incl. units","Debt","Cash deduction","Reported EV","Source"];
    const visible=key==="enterprise"?[0,1,5,6,7,8,9]:key==="equity"?[0,1,4,5,9]:[0,1,2,3,4,9];
    const rows=points.slice().reverse().map(p=>{
      const row=[p.period,p.filed,fixed(p.price,2),fixed(p.shares,0),fixed(p.common),fixed(p.equity),
        fixed(p.debt),p.cash===null?"Outside formula":fixed(p.cash),fixed(p.enterprise),link("8-K",p.index)];
      return visible.map(i=>row[i]);
    });
    const selected=valElement("select"), label=valElement("label","Inspect period ");
    selected.setAttribute("aria-label","Inspect capitalization period");
    for(const p of points.slice().reverse()) selected.add(new Option(p.period,p.period));
    selected.onchange=()=>inspect(firm,points.find(p=>p.period===selected.value));
    label.append(selected);
    body.append(terminalTable(visible.map(i=>headers[i]),rows),
      note((points[0].commonReported?"Published":"Calculated")+" common market cap excludes partnership units. "+
        "Reported EV follows each issuer’s own formula. Historical stock prices come from the same supplemental tables."),label);
    selected.onchange();
  }
  function update(preferred) {
    empty();
    company.replaceChildren();
    company.add(new Option("Select issuer",""));
    if(!cutoff.value || !cutoff.validity.valid || cutoff.value>through) {
      status.textContent="Choose a filing cutoff through "+through+".";
      company.disabled=measure.disabled=true;
      return;
    }
    try {
      for(const firm of archive) {
        if(datedValueBridge(archive,firm.cik,cutoff.value).length)
          company.add(new Option(firm.ticker+" · "+firm.name,firm.cik));
      }
    } catch(e) {
      company.replaceChildren();
      status.textContent=e.message;
      company.disabled=measure.disabled=true;
      return;
    }
    company.disabled=measure.disabled=company.options.length<2;
    if(company.disabled) {status.textContent="No eligible filing before this cutoff.";return;}
    company.value=preferred??model?.cik??"";
    if(!company.value) company.value="";
    draw();
  }
  company.onchange=draw;
  measure.onchange=draw;
  cutoff.oninput=()=>update(company.value);
  panel.append(valElement("summary","Historical market capitalization and enterprise value"),
    note("SEC supplemental filings · archived issuer tables only. This selection leaves the financial model unchanged."),
    controls,status,body,detail);
  root.append(panel);
  panel.ontoggle=()=>{if(panel.open && !company.options.length) update(model?.cik);};
}

// Preserve the actual listing object. An issuer name containing a ticker
// does not establish a security match, especially across report chunks.
function modelLookup(all,query,current) {
  const q=query.trim().toLowerCase();
  const exact=q?all.filter(r=>r.ticker?.toLowerCase()===q):[];
  if(exact.length>1) return {rows:exact,selected:null};
  const rows=all.filter(r=>(r.ticker+" "+r.name).toLowerCase().includes(q)).slice(0,150);
  const preferred=exact[0] || (!q && all.includes(current)?current:null);
  if(preferred && !rows.includes(preferred)) rows.unshift(preferred);
  return {rows,selected:preferred || (rows.includes(current)?current:rows[0]) || null};
}
function renderValuationStudio(){
  const root=$('valuation-studio');root.replaceChildren();const top=valElement('div',undefined,'val-top');root.append(top);top.append(valElement('span','YELSKY HOLDINGS / FINANCIAL MODEL WORKSPACE','eyebrow'),valElement('h2',valuationCompany?valuationCompany.ticker+' · '+valuationCompany.name:'From filings to a financial model.'),valElement('p','Review historical statements, edit assumptions, and inspect the forecast and valuation in one place. USD in millions unless stated. Decision cutoff: '+report.as_of+'.'));
  const controls=valElement('div',undefined,'val-controls'),searchLabel=valElement('label','Find a company'),search=document.createElement('input'),selectLabel=valElement('label','Company'),select=document.createElement('select');search.type='search';search.placeholder='Ticker or company name';search.setAttribute('aria-label','Find company for financial model');select.setAttribute('aria-label','Select company for financial model');searchLabel.append(search);selectLabel.append(select);controls.append(searchLabel,selectLabel);top.append(controls);
  const open=valElement('button','Open model','val-button');
  open.type='button';
  function fill(){
    const {rows,selected}=modelLookup(report.rows,search.value,valuationCompany);
    select.replaceChildren();
    if(!selected) select.append(new Option(rows.length?"Select a listing":"No matching companies",""));
    for(const r of rows){
      const label=r.ticker+" · "+r.name+" / "+r.exchange+(!selected && r.cik?" · CIK "+r.cik:"");
      const opt=new Option(label,String(report.rows.indexOf(r)));
      opt.selected=r===selected;
      select.append(opt);
    }
    open.disabled=!selected;
  }
  function openSelected(){
    if(select.value!=="")openValuation(report.rows[Number(select.value)]);
  }
  fill();
  search.oninput=fill;
  select.onchange=openSelected;
  open.onclick=openSelected;
  controls.append(open);
  bondWorkbench(root);
  if(report.sec_issuers) mountDatedValueBridge(root,report.issuer_capitalization,valuationCompany,report.as_of);
  if(!valuationCompany){root.append(valElement('div','Search for a company and choose Open model. Historical figures remain available even when valuation inputs are incomplete.','val-body'));return;}
  if(report.sec_issuers) {
    mountAnnualReceipts(root,valuationCompany,report.as_of);
    mountPeriodBridge(root,valuationCompany,report.as_of);
  }
  const linkedDraft={};
  const row=valuationCompany,body=valElement('div',undefined,'val-body');root.append(body);
  const sectionsHost=document.createElement('div'),tabs=valElement('div',undefined,'val-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Financial model sections');body.append(tabs);
  const pages=['Overview','Model templates','Historical statements','10-Q & assumptions','Assumptions & forecast','Time-period projections','Valuation & sensitivity','Three-statement model','Comparable companies','Scenario analysis','Factor analysis','Extended research','Sources'];let active='Overview',selectedPeriod='twelve_months';
  let mode='proxy';const eligible=row.model?.model_type==='operating_dcf'&&row.model.defaults;
  const allInputs=eligible?statementDefaults(row):{};
  let inputs={},sections=[],current=null;
  const inputPanel=document.createElement('div'),output=document.createElement('div');body.append(inputPanel,sectionsHost,output);
  const actions=valElement('div',undefined,'val-actions');actions.append(action('Download formatted Excel (.xlsx)',()=>{if(!sections.length)return;saveDownload(financialWorkbook(sections,row.ticker,report.as_of),row.ticker+'-financial-model.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');}),action('Print current view / PDF',()=>window.print()));body.append(actions);
  const draftStatus=valElement('p','','val-note');body.append(draftStatus);
  const draftKey='yelsky.model.'+[row.cik,row.exchange,row.ticker].join(':');
  actions.append(action('Save model draft',()=>{try{localStorage.setItem(draftKey,JSON.stringify({snapshot_id:report.snapshot_id,company:row.cik,mode,inputs:Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.value])),linkedDraft}));draftStatus.textContent='Model draft saved in this browser. Use Data & coverage to sync privately.';}catch{draftStatus.textContent='Browser storage unavailable; export the workbook before leaving.';}}),action('Load saved model draft',()=>{try{const draft=JSON.parse(localStorage.getItem(draftKey)||'null');if(!draft||draft.company!==row.cik)throw Error('No matching saved draft.');if(draft.snapshot_id!==report.snapshot_id&&!confirm('This draft uses an older source snapshot. Apply its assumptions to current figures and review every input?'))return;for(const [key,value] of Object.entries(draft.inputs||{}))if(inputs[key]&&typeof value==='string')inputs[key].value=value;if(draft.mode==='proxy'||draft.mode==='bridge'){mode=draft.mode;const select=inputPanel.querySelector('select');if(select){select.value=mode;select.dispatchEvent(new Event('change'));}}Object.assign(linkedDraft,draft.linkedDraft||{});recalculate();draftStatus.textContent='Draft loaded. Verify source dates, financing and assumptions.';}catch(error){draftStatus.textContent=error.message;}}));
  actions.append(action('Use DCF scenarios in Investment Brain',()=>{
    if(!eligible){draftStatus.textContent='This company needs a suitable model before scenario transfer.';return;}
    const debtKnown=inputs.net_debt.value.trim()!=='',sharesKnown=inputs.shares.value.trim()!==''&&Number(inputs.shares.value)>0;
    if(!debtKnown||!sharesKnown||!current?.result){draftStatus.textContent='Enter verified net debt and diluted shares, then complete valid DCF assumptions.';return;}
    const scenarios=dcfScenarioSet(row.metrics.revenue,current.a,mode);
    const bear=scenarios.find(s=>s.name==='Bear')?.result?.perShare;
    const base=scenarios.find(s=>s.name==='Base')?.result?.perShare;
    const bull=scenarios.find(s=>s.name==='Bull')?.result?.perShare;
    if(![bear,base,bull].every(v=>Number.isFinite(v)&&v>0)||bear>base||base>bull){draftStatus.textContent='Scenario values are incomplete or out of order. Review model assumptions.';return;}
    brainModelSource={ticker:row.ticker,snapshot_id:report.snapshot_id,annual_period:row.period_end,
      method:mode==='bridge'?'Explicit FCFF DCF':'FCFF proxy DCF',mode,assumptions:{...current.a},
      bear,base,bull,transferred_at_utc:new Date().toISOString()};
    $('brain-bear-value').value=bear.toFixed(2);
    $('brain-base-value').value=base.toFixed(2);
    // Save the displayed precision so provenance matches the values actually evaluated.
    brainModelSource.bear=Number($('brain-bear-value').value);
    brainModelSource.base=Number($('brain-base-value').value);
    lastBrainDecision=null;
    terminalSelect(row);
    navigateWorkspace('brain');
    $('brain-base-value').focus();
  }));
  const panel = valElement('div', undefined, 'val-panel');
  panel.id = 'financial-model-panel';
  panel.setAttribute('role', 'tabpanel');
  body.insertBefore(panel, inputPanel);
  panel.append(inputPanel, sectionsHost, output);
  function tab(name) {
    active = name;
    for (const button of tabs.children) {
      const selected = button.textContent === name;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
      if (selected) panel.setAttribute('aria-labelledby', button.id);
    }
    inputPanel.hidden = name !== 'Assumptions & forecast';
    recalculate();
  }
  for (const [index, name] of pages.entries()) {
    const button = valElement('button', name);
    button.id = 'financial-model-tab-' + index;
    button.type = 'button';
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', panel.id);
    button.onclick = () => tab(name);
    button.onkeydown = event => {
      const next = {
        ArrowLeft: (index + pages.length - 1) % pages.length,
        ArrowRight: (index + 1) % pages.length,
        Home: 0, End: pages.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      tab(pages[next]);
      tabs.children[next].focus();
    };
    tabs.append(button);
  }
  if(eligible){inputPanel.append(valElement('h3','Scenario assumptions'),valElement('p','Blue input fields are editable. Rates are percentages; debt and diluted shares are entered in millions. Blank means unknown.','val-note'));
    const label=valElement('label','Cash-flow method'),method=document.createElement('select');for(const [v,t] of [['proxy','FCFF proxy · existing research method'],['bridge','Explicit FCFF bridge · NOPAT + D&A − capex − ΔNWC']]){const o=valElement('option',t);o.value=v;method.append(o);}label.append(method);inputPanel.append(label);method.onchange=()=>{mode=method.value;for(const k of ['da_ratio','capex_ratio','nwc_ratio'])inputs[k].closest('label').hidden=mode!=='bridge';recalculate();};
    const grid=valElement('div',undefined,'val-inputs');inputPanel.append(grid);
    const names={revenue_growth:'Revenue growth (%)',operating_margin:'Operating margin (%)',tax_rate:'Tax rate on EBIT (%)',fcff_to_nopat:'FCFF proxy / NOPAT (×)',discount_rate:'Discount rate / WACC (%)',terminal_growth:'Terminal growth (%)',net_debt:'Net debt / (cash), USD millions',shares:'Verified diluted shares, millions',years:'Forecast years',ev_ebitda_multiple:'Exit EV / EBITDA (×)',ebitda_margin:'EBITDA margin (%)',da_ratio:'D&A / revenue (%)',capex_ratio:'Capex / revenue (%)',nwc_ratio:'Incremental NWC / revenue change (%)'};
    for(const [key,value] of Object.entries(allInputs)){const label=valElement('label',names[key]||key),input=document.createElement('input');input.type='number';input.step=key==='years'?'1':'any';input.setAttribute('aria-label',names[key]||key);const ratio=!['fcff_to_nopat','net_debt','shares','years','ev_ebitda_multiple'].includes(key);input.dataset.scale=key==='net_debt'||key==='shares'?1e6:ratio?.01:1;input.value=value===null?'':String(Number((value/Number(input.dataset.scale)).toPrecision(9)));if(['da_ratio','capex_ratio','nwc_ratio'].includes(key))label.hidden=true;input.oninput=recalculate;label.append(input);grid.append(label);inputs[key]=input;}
    inputPanel.append(action('Reset source defaults',()=>openValuation(row)));
  }
  function recalculate(){
    let a={},result=null,error=null;const debtKnown=eligible&&inputs.net_debt.value.trim()!=='',sharesKnown=eligible&&inputs.shares.value.trim()!==''&&Number(inputs.shares.value)>0;
    const reconciled=!eligible || dcfRevenueMatches(row,report.as_of,reviewedStatementHistory(row,report.as_of));
    if(!reconciled) error="DCF withheld. Verify annual revenue, fiscal period and filing against the summary before projecting.";
    if(eligible && reconciled)try{for(const [k,i] of Object.entries(inputs)){if(!i.value.trim()){if(['net_debt','shares'].includes(k))a[k]=0;else if(['da_ratio','capex_ratio','nwc_ratio','fcff_to_nopat'].includes(k))a[k]=null;else throw Error('Complete '+(i.getAttribute('aria-label'))+'.');}else a[k]=Number(i.value)*Number(i.dataset.scale);}if(mode==='proxy' && a.fcff_to_nopat===null)throw Error('Enter an FCFF proxy / NOPAT assumption or choose the explicit bridge.');
      result=modelProjection(row.metrics.revenue,a,mode);}catch(e){error=e.message;}
    sections=financialSections(row,a,result,mode,debtKnown,sharesKnown,report.as_of);current={a,result};sectionsHost.replaceChildren();output.replaceChildren();
    if(active==='Overview'){
      sectionsHost.append(valElement('h3','Investment model summary'),valElement('p','SEC annual period: '+(row.period_end||'Unavailable')+' · '+row.exchange+' · '+(row.category||'Unknown category').replaceAll('_',' '),'val-note'));
      const kpis=valElement('div',undefined,'val-kpis');for(const [label,value] of [['Annual revenue ($m)',valueCell(reconciled?row.metrics.revenue:null)],['Operating margin',valueCell(reconciled&&row.metrics.revenue>0&&Number.isFinite(row.metrics.operating_income)?row.metrics.operating_income/row.metrics.revenue:null,'percent')],['Free cash flow ($m)',valueCell(modelAnnualCash(row))],['DCF enterprise value ($m)',valueCell(result?.enterprise)]]){const card=valElement('div',undefined,'val-kpi');card.append(valElement('span',label),valElement('strong',showValue(value)));kpis.append(card);}sectionsHost.append(kpis);
      if(row.market_price){const quote=row.market_price;sectionsHost.append(valElement('p','Last daily close: $'+showValue(valueCell(quote.close,'price'))+' · '+quote.as_of+' · '+quote.source+' · End-of-day, not live.','val-note'));}
      else sectionsHost.append(valElement('p','Market price unavailable. Financial modeling remains available without invented prices.','val-note'));
      sectionsHost.append(valElement('p','Historical statements are selected standardized SEC facts, not complete reproduced audited statements. A dash means unavailable, never zero. The DCF forecast uses valuation assumptions. Open Three-statement model for the linked accounting forecast.','val-note'));
      if(!eligible)sectionsHost.append(valElement('p',row.model?.reason||'This company uses a specialized sector model; open company details for its existing model.','val-alert'));
      else if(row.model.warnings.length){const details=valElement('details',undefined,'model-notes'),summary=valElement('summary','Source assumptions & missing inputs · '+row.model.warnings.length+' notes');details.append(summary);for(const warning of row.model.warnings)details.append(valElement('p',warning,'val-note'));sectionsHost.append(details);}
      const checks=valElement('details'),checkSummary=valElement('summary','Accounting verification checks');checks.append(checkSummary);for(const check of row.accounting_checks||[])checks.append(line(check.name,check.status+(Number.isFinite(check.difference)?' · difference '+money(check.difference):'')));checks.append(valElement('p','These checks identify missing inputs and accounting inconsistencies; they do not certify a model or replace review of original filings.','val-note'));sectionsHost.append(checks);
      if(row.market_cap_provenance)sectionsHost.append(valElement('p','Market-cap basis: '+row.market_cap_provenance.source+(row.market_cap_provenance.estimated?' · estimate; reported shares '+row.market_cap_provenance.shares_date+', filed '+row.market_cap_provenance.shares_filed+'. Not diluted valuation shares.':''),'val-note'));
      sectionsHost.append(action('Review 10-Q & assumptions', () => { tab('10-Q & assumptions'); tabs.children[pages.indexOf('10-Q & assumptions')].focus(); }));
      const history=reviewedStatementHistory(row,report.as_of);
      const withheld=history.filter(h=>h.values.free_cash_flow==null && row.history?.some(source=>
        source?.period_end===h.period_end && Number.isFinite(source.values?.free_cash_flow)));
      if (withheld.length) sectionsHost.append(valElement("p",
        "Free cash flow withheld for "+withheld.map(h=>h.period_end).join(", ")+
        ". Check the fiscal periods, filing receipts and cash outlay in Historical statements.","val-note"));
      appendFinancialTrend(sectionsHost,{...row,history});
    }
    if (modelAnnualCash(row)===null && ["Overview","Historical statements","Assumptions & forecast","10-Q & assumptions"].includes(active))
      output.append(valElement("p","Annual free cash flow requires operating cash and a nonnegative PP&E payment that reconcile to the snapshot. Historical statements preserve the signed payment. Check the original filing before entering scenario assumptions.","val-note"));
    if (eligible && mode==="proxy" && allInputs.fcff_to_nopat===null)
      output.append(valElement("p",inputs.fcff_to_nopat.value.trim()?
        "Using an analyst FCFF conversion. The filing evidence does not support a historical default.":
        "No verified historical FCFF conversion. Check the cash and earnings periods, then enter an assumption or choose the explicit bridge.","val-note"));
    if (eligible && allInputs.revenue_growth===null && !inputs.revenue_growth.value.trim())
      output.append(valElement("p","Revenue growth needs an analyst assumption. The published annual comparison is missing, inconsistent or uses different SEC concepts.","val-alert"));
    if(missingAnnualDetail(row) || row.history_warning || limitedModelHistory(row))
      output.append(valElement('p',missingAnnualDetail(row) || limitedModelHistory(row) ? annualDetailNotice(row) : row.history_warning,'val-alert'));
    if(active==='Model templates'){
      sectionsHost.append(valElement('h3','Choose a financial model'),valElement('p','Availability depends on this company’s business type and source data. Unavailable models remain disabled; no business is forced into an incompatible valuation.','val-note'));
      const grid=valElement('div',undefined,'val-templates');sectionsHost.append(grid);
      for(const template of modelTemplates(row)){
        const card=valElement('div',undefined,'val-template');card.append(valElement('h4',template.name),valElement('p',template.note,'val-note'));
        const button=action(template.enabled?'Open model':'Not available',()=>{
          if(template.id==='comps'){tab('Comparable companies');return;}
          if(template.id==='scenarios'){tab('Scenario analysis');return;}
          if(template.id==='factors'){tab('Factor analysis');return;}
          if(template.id==='three_statement'){tab('Three-statement model');return;}
          if(template.id==='statements'){tab('Historical statements');return;}
          if(template.id==='multiple'){tab('Valuation & sensitivity');return;}
          if(template.id==='dcf_proxy'||template.id==='dcf_bridge'){
            const method=inputPanel.querySelector('select');method.value=template.id==='dcf_bridge'?'bridge':'proxy';method.dispatchEvent(new Event('change'));tab('Assumptions & forecast');return;
          }
          sectionsHost.replaceChildren();appendModel(sectionsHost,row);
        });button.disabled=!template.enabled;card.append(button);grid.append(card);
      }
    }
    if (active === '10-Q & assumptions') {
      const filing = modelFiling(row);
      sectionsHost.append(valElement('h3', 'Interim evidence for your scenario'),
        valElement('p', filing?.status === 'available'
          ? filing.form + ' · period ended ' + (filing.period_end || 'unavailable') + ' · filed ' + filing.filed + ' · ' + filing.accession
          : 'No eligible 10-Q is available in this snapshot.', 'val-note'),
        valElement('p', 'DCF starts with the reported annual revenue base. Use interim revenue and EBIT to challenge growth and margin, and compare trailing with annual free cash flow to assess cash conversion. Check seasonality and one-time items before editing assumptions.', 'val-note'),
        valElement('p', 'Review current debt, cash, transactions and financing notes before entering net debt. Verify the diluted valuation share count independently. Outstanding shares and diluted weighted-average EPS shares measure different things.', 'val-note'));
      sections = interimModelEvidence(row);
      for (const section of sections) sectionsHost.append(renderFinancialTable(section));
      if (filing?.status === 'available') sectionsHost.append(action('Inspect 10-Q in research terminal', () => {
        navigateWorkspace('terminal');
        terminalSelect(row);
        terminalTab('filing');
      }));
    }
    if(active==='Historical statements') for(const section of sections.slice(0,3)) {
      sectionsHost.append(renderFinancialTable(section));
      if(section.note) sectionsHost.append(valElement("p",section.note,"val-note"));
    }
    if(active==='Assumptions & forecast'){if(!eligible)sectionsHost.append(valElement('p','Generic DCF is unavailable for this company. Historical statements and sources remain accessible.','val-alert'));for(const s of sections.filter(s=>s.title==='DCF forecast'))sectionsHost.append(renderFinancialTable(s));}
    if(active==='Time-period projections'){
      sectionsHost.append(valElement('h3','Financial scenarios by time period'),valElement('p','Scenario start: '+report.as_of+' · Base SEC fiscal period: '+(row.period_end||'Unavailable')+'. Projections use the annual inputs in Assumptions & forecast, held constant across horizons.','val-note'));
      if(!result)sectionsHost.append(valElement('p','Complete valid DCF assumptions for an eligible operating company to see these projections.','val-alert'));
      else{
        const control=valElement('label','Highlight a projection period'),select=document.createElement('select');select.setAttribute('aria-label','Projection time period');
        for(const p of PROJECTION_PERIODS){const option=valElement('option',p.label);option.value=p.id;option.selected=p.id===selectedPeriod;select.append(option);}control.append(select);sectionsHost.append(control);select.onchange=()=>{selectedPeriod=select.value;recalculate();};
        const period=PROJECTION_PERIODS.find(p=>p.id===selectedPeriod);
        if(period.months>=12)sectionsHost.append(action('Use '+period.months/12+'-year DCF horizon',()=>{inputs.years.value=period.months/12;tab('Assumptions & forecast');}));
        const table=sections.find(s=>s.title==='Time-period projections');sectionsHost.append(renderFinancialTable({...table,rows:table.rows.map(r=>({...r,total:r.id===selectedPeriod}))}));
      }
      sectionsHost.append(valElement('p','These are smoothed financial scenarios, not share-price targets, near-term trading signals, or management guidance. Revenue over a period is the integral of the modeled annual run-rate; it differs from the annual run-rate at the period end. Seasonality, quarterly actuals, acquisitions and shocks are not modeled. A week uses 7/365.25 years; month/year horizons use calendar months/12 with month-end dates clamped.','val-alert'));
    }
    if(active==='Valuation & sensitivity'){for(const s of sections.filter(s=>['Valuation bridge','Sensitivity'].includes(s.title)))sectionsHost.append(renderFinancialTable(s));sectionsHost.append(valElement('p','Sensitivity shows enterprise value in USD millions: columns vary terminal growth and rows vary discount rate. Dashes mark unsupported scenarios. Exit multiples show future exit-year values separately from present values.','val-note'));}
    if(active==='Three-statement model')renderThreeStatement(sectionsHost,row,s=>{sections=s;actions.querySelector('button').disabled=s.length===0;},linkedDraft);

    if(active==='Comparable companies'&&row.category!=='operating'){sections=[];sectionsHost.append(valElement('p','Operating-company comps are unavailable for this specialized business. Use the sector model and verify sector-specific peers.','val-alert'));}
    if(active==='Comparable companies'&&row.category==='operating'){
      const comps=comparableCompanies(row,report.rows);
      sectionsHost.append(valElement('h3','Comparable-company analysis'),valElement('p','Operating peers in the same two-digit SIC group, one security per issuer. The table shows up to 50 peers; medians use all eligible peers. Validate business mix, fiscal dates and accounting comparability before using medians. Multiples require recent financials and a market cap dated within 30 days. EV uses the disclosed debt/cash proxy.','val-note'));
      sections=[{title:'Comparable company multiples',headers:['Company / period','P/E proxy','EV / EBITDA proxy','EV / sales proxy'],rows:[row,...comps.peers.slice(0,50)].map(r=>[r.ticker+' · '+(r.period_end||'No annual facts')+(r.market_cap_provenance?.estimated?' · cap estimate':''),...['pe','ev_ebitda','ev_sales'].map(k=>valueCell(r.selection?.values?.[k],'multiple'))])},{title:'Peer medians',headers:['Metric','Median','Usable peers'],rows:Object.entries(comps.medians).map(([k,v])=>[k,valueCell(v.value,'multiple'),String(v.count)])}];
      for(const s of sections)sectionsHost.append(renderFinancialTable(s));if(!comps.peers.length)sectionsHost.append(valElement('p','No eligible operating peers found.','val-alert'));
    }
    if(active==='Scenario analysis'){
      sectionsHost.append(valElement('h3','Bull / base / bear DCF scenarios'),valElement('p','Illustrative analyst shifts around your current DCF assumptions: growth ±2 percentage points, operating margin ±2 points, WACC ∓1 point. Terminal growth stays fixed. These are scenarios, not probabilities or return forecasts. Edit base assumptions in Assumptions & forecast.','val-note'));
      const scenarios=result?dcfScenarioSet(row.metrics.revenue,a,mode):[];
      sections=[{title:'DCF scenario comparison',headers:['Scenario','Growth','Operating margin','WACC','Enterprise value ($m)','Equity value ($m)','Per share ($)'],rows:scenarios.map(s=>[s.name,valueCell(s.assumptions.revenue_growth,'percent'),valueCell(s.assumptions.operating_margin,'percent'),modelRate(s.assumptions.discount_rate),valueCell(s.result?.enterprise),valueCell(debtKnown&&s.result?s.result.enterprise-a.net_debt:null),valueCell(debtKnown&&sharesKnown&&s.result?(s.result.enterprise-a.net_debt)/a.shares:null,'price')])},...sections.filter(s=>s.title==='Sensitivity')];
      if(!scenarios.length) sections=[];
      for(const s of sections)sectionsHost.append(renderFinancialTable(s));for(const s of scenarios.filter(s=>s.error))sectionsHost.append(valElement('p',s.name+': '+s.error,'val-alert'));if(!result)sectionsHost.append(valElement('p','Complete valid DCF assumptions for an eligible company.','val-alert'));
    }
    if(active==='Factor analysis'){
      sectionsHost.append(valElement('h3','Factor and quantitative model'),valElement('p','Saved value, quality, growth and profitability peer ranks. Custom weights and investment-funnel thresholds are configured in Scan builder. Momentum, volatility, analyst revisions and insider ownership require additional verified source history; news alone does not supply these signals.','val-note'));
      sections=[{title:'Saved factor rankings',headers:['Strategy','Score','Coverage / exclusion'],rows:Object.entries(originalScreens.get(row)||row.screens).map(([name,s])=>[displayStrategy(name),formatScreenScore(s.score),describe(s.reason)])}];for(const s of sections)sectionsHost.append(renderFinancialTable(s));
    }
    if(active==='Extended research')renderExtendedResearch(sectionsHost,row,s=>{sections=s;actions.querySelector('button').disabled=s.length===0;});
    if(active==='Sources')sectionsHost.append(renderFinancialTable(sections.at(-1)));
    const usesDcf = ['Overview','Assumptions & forecast','Time-period projections','Valuation & sensitivity','Scenario analysis'].includes(active);
    if(error&&usesDcf)output.append(valElement('p',error,'val-alert'));
    if(eligible&&usesDcf){output.append(valElement('p',mode==='proxy'?'Proxy method: CFO minus capex is not unlevered FCFF. The conversion factor is a modeling approximation. Select the explicit bridge to enter reinvestment and working-capital assumptions.':'Explicit bridge: cash taxes assume EBIT × tax rate, including modeled tax benefits on losses. ΔNWC assumes constant incremental working-capital intensity. These are analyst assumptions.','val-note'));if(!debtKnown||!sharesKnown){const missing=valElement('div',undefined,'val-alert');missing.append(valElement('strong','Complete the per-share bridge'),valElement('p','Enter verified net debt and diluted shares under Assumptions & forecast. A blank is unknown; enter zero only if supported by the filings. The SEC common-share figure used for estimated market cap is not a verified diluted share count.'));if(active!=='Assumptions & forecast')missing.append(action('Review missing inputs',()=>tab('Assumptions & forecast')));output.append(missing);}}
    actions.querySelector('button').disabled = !sections.length;
    valuationState={company:row.ticker,mode,assumptions:a};
  }
  tab('Overview');root.append(valElement('div','Research scenario · No live market prices · No investment recommendation · Historical periods use each company’s fiscal calendar. Excel exports contain formatted numeric snapshots; change assumptions in the dashboard to recalculate.','val-footer'));
}
if(typeof document!=='undefined')renderValuationStudio();

// Regular, non-callable bullets. Yield is a nominal annual decimal compounded
// at the payment frequency. Differentiate the discounted flows with respect to it.
function bulletBond({price,coupon,periods,frequency,remaining,shock}) {
  if (![price,coupon,periods,frequency,remaining,shock].every(Number.isFinite)
      || ![1,2,4,12].includes(frequency) || price<=0 || price>10000 || coupon<0 || coupon>100
      || !Number.isInteger(periods) || periods<1 || periods>100*frequency
      || remaining<=0 || remaining>1 || Math.abs(shock)>10000)
    throw Error("Check price, coupon, payment count (up to 100 years), fraction and yield shock.");
  const payment=coupon/frequency;
  const accrued=payment*(1-remaining), dirty=price+accrued;
  function pv(y) {
    const rate=1+y/frequency;
    let value=0, time=0, curvature=0;
    for(let i=0;i<periods;i++) {
      const t=i+remaining, flow=payment+(i===periods-1?100:0);
      if (!flow) continue;
      const present=flow/Math.pow(rate,t);
      value+=present;
      time+=present*t/frequency;
      curvature+=present*t*(t+1)/(frequency*rate)**2;
    }
    return {value,time,curvature};
  }
  let lo=-frequency*(1-1e-10), hi=1;
  while(hi<1024 && pv(hi).value>dirty) hi*=2;
  if (pv(lo).value<dirty || pv(hi).value>dirty)
    throw Error("Yield outside the supported numerical range.");
  for(let i=0;i<90;i++) {
    const mid=(hi+lo)/2;
    if (pv(mid).value>dirty) lo=mid;
    else hi=mid;
  }
  const ytm=(hi+lo)/2, result=pv(ytm);
  const macaulay=result.time/dirty, modified=macaulay/(1+ytm/frequency);
  const convexity=result.curvature/dirty;
  if (!Number.isFinite(modified+convexity+result.value) || Math.abs(result.value-dirty)>1e-9*dirty)
    throw Error("Yield could not be verified by repricing.");
  const shift=shock/10000, stressed=ytm+shift;
  const shifted=stressed>-frequency ? pv(stressed).value : NaN;
  return {accrued,dirty,ytm,macaulay,modified,convexity,dv01:modified*dirty/10000,
    shifted:Number.isFinite(shifted)?shifted:null,
    estimate:dirty*(1-modified*shift+convexity*shift*shift/2)};
}

// Dated Treasury constant maturities from the public series response only.
// A missing standard point must not silently widen an interpolation interval.
function treasuryBenchmark(packet,cutoff,today) {
  const day=d=>typeof d==="string" && /^20\d\d-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  const stamp=packet?.checked;
  if(typeof stamp!=="string" || !/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|\+00:00)$/.test(stamp) ||
     !day(stamp.slice(0,10)) || Number(stamp.slice(11,13))>23 ||
     !Number.isFinite(today) || !Number.isFinite(Date.parse(stamp)) || Date.parse(stamp)>today ||
     !day(cutoff) || !packet.series || typeof packet.series!=="object" || Array.isArray(packet.series)) throw Error();
  const curves=new Map();
  for(const [key,term] of [["t3m",0.25],["t2y",2],["t10y",10],["t30y",30]]) {
    const rows=packet.series[key];
    if(rows==null) continue;
    if(!Array.isArray(rows) || rows.length>6) throw Error();
    let previous="";
    for(const row of rows) {
      if(!Array.isArray(row) || row.length!==2 || !day(row[0]) || row[0]<=previous ||
          row[0]>stamp.slice(0,10) || !Number.isFinite(row[1]) || Math.abs(row[1])>100 ||
          Math.round(row[1]*100)/100!==row[1]) throw Error();
      previous=row[0];
      if(row[0]>cutoff) continue;
      if(!curves.has(row[0])) curves.set(row[0],new Map());
      curves.get(row[0]).set(term,row[1]);
    }
  }
  if(!curves.size) throw Error();
  return curves;
}

function indicativeSpread(curve,params,ytm) {
  const years=(params.periods-1+params.remaining)/params.frequency;
  const tenors=[0.25,2,10,30];
  const high=tenors.find(t=>t>=years);
  if(!high || years<tenors[0]) throw Error("Use a maturity from 3 months to 30 years. No extrapolation.");
  const low=years===high?high:tenors[tenors.indexOf(high)-1];
  if(!curve.has(low)||!curve.has(high)) throw Error("Required maturity unavailable on this date.");
  const weight=low===high?0:(years-low)/(high-low);
  const reference=curve.get(low)+(curve.get(high)-curve.get(low))*weight;
  const rate=200*Math.expm1(params.frequency/2*Math.log1p(ytm/params.frequency));
  const bp=100*(rate-reference);
  if(!Number.isFinite(bp)) throw Error("Yield convention unavailable.");
  return {years,low,high,reference,rate,bp};
}

function bondBenchmark(panel) {
  const box=tn("section"), controls=tn("div",undefined,"monitor-controls"), day=tn("select");
  box.id="treasury-benchmark";
  const message=tn("p","","val-note"), result=tn("div");
  result.setAttribute("role","status");
  const label=tn("label","Observation date ");
  label.append(day);
  day.disabled=true;
  let curves=null, scenario=null;
  function draw() {
    result.replaceChildren();
    if(!curves || !day.value) return;
    if(!scenario) {result.textContent="Enter valid USD bond terms for this observation date.";return;}
    try {
      const {params,ytm}=scenario, curve=curves.get(day.value);
      const s=indicativeSpread(curve,params,ytm);
      const format=t=>t===0.25?"3M":t+"Y";
      const point=t=>format(t)+" "+curve.get(t).toFixed(2)+"%";
      const basis=s.low===s.high?point(s.low):"Linear interpolation · "+point(s.low)+" to "+point(s.high);
      result.append(terminalTable(["Date","Years left","Bond yield %","Treasury %","Spread bp"],
        [[day.value,s.years.toFixed(3),s.rate.toFixed(4),s.reference.toFixed(4),(s.bp>=0.005?"+":"")+s.bp.toFixed(2)]]),
        tn("p",basis+" · Semiannual-equivalent yield less Treasury. Indicative spread only.","val-note"));
    } catch(e) { result.textContent=e.message; }
  }
  const load=tb("Load Treasury dates",async()=>{
    load.disabled=day.disabled=true;
    curves=null;result.replaceChildren();day.replaceChildren();
    message.textContent="Loading public Treasury observations…";
    try {
      const response=await fetch(priceHost+"/series",{credentials:"omit",redirect:"error",cache:"no-store",
        referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)});
      if(!response.ok) throw Error();
      const packet=await response.json();
      curves=treasuryBenchmark(packet,report.as_of,Date.now());
      day.add(new Option("Choose date",""));
      for(const d of [...curves.keys()].sort().reverse()) day.add(new Option(d,d));
      day.disabled=false;
      message.textContent="Federal Reserve H.15 via FRED · checked "+packet.checked+" · latest published vintage through "+report.as_of+".";
      load.textContent="Refresh Treasury dates";
    } catch { message.textContent="Treasury data unavailable. No benchmark applied."; }
    finally {load.disabled=false;}
  });
  day.onchange=draw;
  controls.append(load,label);
  box.append(tn("h4","USD bond spread to Treasury"),
    tn("p","Use a price and remaining term for the selected date. This scenario uses your inputs and published Treasury rates. It is neither a market quote nor an option-adjusted spread.","val-note"),
    controls,message,result);
  panel.append(box);
  return value=>{scenario=value;draw();};
}

function bondWorkbench(root) {
  const panel=valElement("details",undefined,"val-body");
  panel.id="bond-study";
  const fields=valElement("div",undefined,"val-inputs");
  const output=valElement("div"), inputs={};
  output.setAttribute("role","status");
  panel.append(valElement("summary","Fixed income · Yield, duration and convexity"),
    valElement("p","Standalone scenario per 100 face, independent of the company model. Regular fixed coupons, redemption at par, no options or default. Use the applicable day count to enter the fraction left until the next coupon (1 on a coupon date).","val-note"),
    fields,output);
  for(const [key,label,value] of [
    ["price","Clean price per 100",""],["coupon","Annual coupon (%)",""],
    ["frequency","Payments per year","2"],["periods","Payments remaining",""],
    ["remaining","Period left (0–1, excluding 0)","1"],["shock","Yield shift (bp)","100"]
  ]) {
    const group=valElement("label",label);
    const input=document.createElement(key==="frequency"?"select":"input");
    if (key==="frequency") {
      for(const n of [1,2,4,12]) input.add(new Option(String(n),String(n)));
    } else {
      input.type="number";
      input.step=key==="periods"?"1":"any";
    }
    input.value=value;
    input.oninput=calculate;
    inputs[key]=input;
    group.append(input);
    fields.append(group);
  }
  const benchmark=report.sec_issuers?bondBenchmark(panel):()=>{};
  function calculate() {
    benchmark(null);
    output.replaceChildren();
    const params={};
    for(const [key,input] of Object.entries(inputs)) {
      if (!input.value.trim()) {
        output.textContent="Enter all terms. Use 0 for a zero coupon.";
        return;
      }
      params[key]=Number(input.value);
    }
    try {
      const b=bulletBond(params);
      benchmark({params,ytm:b.ytm});
      const fmt=n=>n.toLocaleString("en-US",{minimumFractionDigits:4,maximumFractionDigits:6});
      output.append(terminalTable(["Yield to maturity","Accrued","Dirty price","Macaulay (yr)","Modified (yr)",
        "Convexity (yr²)","DV01 per 100"],[[fmt(100*b.ytm)+"%",fmt(b.accrued),fmt(b.dirty),
          fmt(b.macaulay),fmt(b.modified),fmt(b.convexity),fmt(b.dv01)]]),
        valElement("p",b.shifted===null?"Shift outside the supported pricing range.":
          "Shift "+params.shock+" bp · Repriced dirty "+fmt(b.shifted)+" · Change "+fmt(b.shifted-b.dirty)+
          " · Duration and convexity approximation "+fmt(b.estimate),"val-note"),
        valElement("p","Source · Your inputs. Nominal annual yield compounded at coupon frequency, including fractional periods. The Treasury auction study uses simple interest for the first interval. DV01 is the approximate loss for +1 bp. Local approximation can diverge for large shifts.","val-note"));
    } catch (e) { output.textContent=e.message; }
  }
  calculate();
  root.append(panel,debtDirectoryPanel());
}

function debtDirectory(rows,at,query="") {
  function check(ok,msg) {if(!ok) throw Error(msg);}
  const text=v=>typeof v==="string" && !!v.trim() && v.trim()===v && v.length<=200;
  const day=d=>text(d) && /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().startsWith(d);
  const stamp=d=>text(d) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().replace(".000","")===d;
  const money=x=>Number.isSafeInteger(x) && x>=0;
  check(stamp(at) && Array.isArray(rows) && rows.length && rows.length<=3000,"Supply a valid UTC cutoff and 1–3,000 entries.");
  const groups=new Map(), terms=new Set(), issuers=new Map(), matches=new Set();
  for(const r of rows) {
    check(stamp(r?.known),"Use UTC timestamps with seconds and Z.");
    if(r.known>at) continue;
    check([r.id,r.instrument,r.version,r.issuer,r.source].every(text) && ["Bond","Municipal","Auction"].includes(r.type),
      "Check instrument, issuer, source, record ID, type and version.");
    if(!groups.has(r.id)) groups.set(r.id,[]);
    groups.get(r.id).push(r);
  }
  const bonds=[],events=[],auctions=[],history=[];
  const q=query.trim().toLowerCase();
  for(const versions of groups.values()) {
    versions.sort((a,b)=>a.known.localeCompare(b.known));
    let prior;
    const seen=new Set();
    for(const v of versions) {
      check(!seen.has(v.version) && (prior?v.replaces===prior.version && prior.known<v.known &&
        prior.instrument===v.instrument && prior.type===v.type && prior.issuer===v.issuer:v.replaces===null),
        "Check record version order and instrument identity.");
      prior=v; seen.add(v.version);
    }
    const r=prior;
    // Search affects visibility only. Check identity across all selected versions,
    // including events and auctions whose bond terms have not yet been supplied.
    check(!issuers.has(r.instrument) || issuers.get(r.instrument)===r.issuer,"Resolve issuer mismatch.");
    issuers.set(r.instrument,r.issuer);
    if(r.type==="Bond") {
      check(!terms.has(r.instrument) && text(r.currency) && /^[A-Z]{3}$/.test(r.currency) && text(r.seniority) &&
        day(r.issue) && day(r.maturity) && r.issue<r.maturity &&
        (r.couponPct===null || Number.isFinite(r.couponPct) && r.couponPct>=0 && r.couponPct<=100),
        "Check unique bond terms, coupon %, currency and dates.");
      terms.add(r.instrument);
    }
    const fields=[r.id,r.instrument,r.issuer,r.type,r.category,r.seniority,r.currency];
    if(fields.some(s=>text(s) && s.toLowerCase().includes(q))) matches.add(r.id);
    const common=[r.id,r.instrument,r.issuer];
    history.push(...versions.map(v=>[v.id,v.version,v.replaces,v.known,v.source]));
    if(r.type==="Bond") {
      const d=at.slice(0,10);
      bonds.push([...common,r.currency,r.seniority,r.issue,r.maturity,r.couponPct,
        d<r.issue?"Pre-issue":d>=r.maturity?"At or past maturity":"Within term"]);
    } else if(r.type==="Municipal") {
      check(day(r.event) && text(r.category) && stamp(r.filed) && r.event<=r.filed.slice(0,10) && r.filed<=r.known,
        "Check municipal event, disclosure type and filing timestamp.");
      events.push([...common,r.category,r.event,r.filed,(Date.parse(r.filed.slice(0,10))-Date.parse(r.event))/86400000]);
    } else {
      check(stamp(r.announced) && r.announced<=r.known && typeof r.reopening==="boolean" && day(r.settlement),
        "Check announcement, settlement and reopening flag.");
      const identity=[...common,r.reopening?"Reopening":"New issue",r.settlement,r.announced];
      if(r.results===null) {
        check(["tendered","accepted","allocations","highYieldPct"].every(k=>r[k]==null),"Remove unpublished auction fields.");
        auctions.push([...identity,"Pending",null,null,null,null,null,null,null]);
        continue;
      }
      check(stamp(r.results) && r.announced<=r.results && r.results<=r.known &&
        money(r.tendered) && money(r.accepted) && r.accepted>0 && r.tendered>=r.accepted &&
        (r.highYieldPct===null || Number.isFinite(r.highYieldPct) && Math.abs(r.highYieldPct)<=100),
        "Verify result time, comparable tendered and accepted dollars and auction high yield.");
      const alloc=r.allocations;
      if(alloc!==null) check(Array.isArray(alloc) && alloc.length===3 && alloc.every(money) &&
        alloc.reduce((x,y)=>x+y,0)===r.accepted,"Competitive allocations must sum to competitive accepted dollars.");
      auctions.push([...identity,r.results,r.tendered,r.accepted,r.tendered/r.accepted,r.highYieldPct,...(alloc??[null,null,null])]);
    }
  }
  const visible=entries=>entries.filter(([id])=>matches.has(id));
  return {bonds:visible(bonds),events:visible(events),auctions:visible(auctions),history:visible(history)};
}

// TreasuryDirect original fixed-principal auction results. USD amounts are
// [tendered, accepted]. Keep the printed subtotal separate from competitive bids.
function treasuryResults(through,term="",query="") {
  if(typeof through!=="string" || !/^\d{4}-\d\d-\d\d$/.test(through) ||
      !Number.isFinite(Date.parse(through)) || new Date(through).toISOString().slice(0,10)!==through ||
      !["","3","10","30"].includes(term) || typeof query!=="string" || query.length>80)
    throw Error("Choose a valid date and Treasury term.");
  const releases=[
    {pdf:"R_20260210_2",term:3,series:"AK-2029",coupon:3.5,high:3.518,clean:99.948932,accrued:0.19337,
      bid:[151909720000,57729734400],other:[165278500,165278500],fima:[105000000,105000000],subtotal:[152179998500,58000012900],cover:2.62,
      dealer:[85688000000,6313424000],direct:[21633000000,18425590400],indirect:[44588720000,32990720000],
      release:"2026-02-10",issue:"2026-02-17",dated:"2026-02-15",next:"2026-08-15",maturity:"2029-02-15"},
    {pdf:"R_20260211_2",term:10,series:"B-2036",coupon:4.125,high:4.177,clean:99.578196,accrued:0.2279,
      bid:[100115133000,41834683000],other:[165357500,165357500],fima:[0,0],subtotal:[100280490500,42000040500],cover:2.39,
      dealer:[57120000000,5595700000],direct:[11451000000,9236850000],indirect:[31544133000,27002133000],
      release:"2026-02-11",issue:"2026-02-17",dated:"2026-02-15",next:"2026-08-15",maturity:"2036-02-15"},
    {pdf:"R_20260212_3",term:30,series:"Bonds of February 2056",coupon:4.75,high:4.75,clean:99.999398,accrued:0.26243,
      bid:[66513037000,24961985000],other:[38086800,38086800],fima:[0,0],subtotal:[66551123800,25000071800],cover:2.66,
      dealer:[31548100000,1468440000],direct:[10187100000,6035250000],indirect:[24777837000,17458295000],
      release:"2026-02-12",issue:"2026-02-17",dated:"2026-02-15",next:"2026-08-15",maturity:"2056-02-15"},
    {pdf:"R_20260511_3",term:3,series:"AN-2029",coupon:3.875,high:3.965,clean:99.747787,accrued:0,
      bid:[146914420000,57599404500],other:[200595700,200595700],fima:[200000000,200000000],subtotal:[147315015700,58000000200],cover:2.54,
      dealer:[85456000000,9737000000],direct:[14626000000,11600454500],indirect:[46832420000,36261950000],
      release:"2026-05-11",issue:"2026-05-15",dated:"2026-05-15",next:"2026-11-15",maturity:"2029-05-15"},
    {pdf:"R_20260512_3",term:10,series:"C-2036",coupon:4.375,high:4.468,clean:99.256552,accrued:0,
      bid:[100759818000,41869018000],other:[131024400,131024400],fima:[0,0],subtotal:[100890842400,42000042400],cover:2.4,
      dealer:[55974000000,5015000000],direct:[12418500000,10078500000],indirect:[32367318000,26775518000],
      release:"2026-05-12",issue:"2026-05-15",dated:"2026-05-15",next:"2026-11-15",maturity:"2036-05-15"},
    {pdf:"R_20260513_2",term:30,series:"Bonds of May 2056",coupon:5,high:5.046,clean:99.292811,accrued:0,
      bid:[57504603000,24937681600],other:[62324000,62324000],fima:[0,0],subtotal:[57566927000,25000005600],cover:2.3,
      dealer:[30894500000,2907060000],direct:[6770900000,5420900000],indirect:[19839203000,16609721600],
      release:"2026-05-13",issue:"2026-05-15",dated:"2026-05-15",next:"2026-11-15",maturity:"2056-05-15"}
  ];
  const match=query.trim().toLowerCase();
  return releases.filter(r=>r.release<=through && (!term || +term===r.term) &&
    [r.series,r.issue,r.release,r.maturity].some(s=>s.toLowerCase().includes(match))).reverse();
}

function treasuryReprice(r,shift=0) {
  if(!Number.isFinite(shift) || Math.abs(shift)>1000) throw Error("Enter a yield change within ±1,000 bp.");
  const check=ok=>{if(!ok) throw Error("Treasury result does not reconcile. Check the dated notice.");};
  const date=x=>typeof x==="string" && /^\d{4}-\d\d-\d\d$/.test(x) &&
    Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10)===x;
  check(r && [r.release,r.dated,r.issue,r.next,r.maturity].every(date) && r.release<=r.issue &&
    r.dated<=r.issue && r.issue<r.next && r.next<r.maturity &&
    [3,10,30].includes(r.term) && r.maturity===(+r.dated.slice(0,4)+r.term)+r.dated.slice(4) &&
    [r.clean,r.coupon,r.high,r.accrued,r.cover].every(n=>Number.isFinite(n) && n>=0) && r.clean>0);
  const classes=[r.dealer,r.direct,r.indirect];
  for(const bids of [r.bid,r.other,r.fima,r.subtotal,...classes])
    check(Array.isArray(bids) && bids.length===2 && bids.every(v=>Number.isSafeInteger(v) && v>=0) && bids[0]>=bids[1]);
  for(const i of [0,1]) {
    check(classes.reduce((sum,pair)=>sum+pair[i],0)===r.bid[i]);
    check(r.bid[i]+r.other[i]+r.fima[i]===r.subtotal[i]);
  }
  check(r.bid[1]>0 && +(r.subtotal[0]/r.subtotal[1]).toFixed(2)===r.cover);
  // 31 CFR 356 App. B, non-indexed notes and bonds. Discount the first
  // interval using simple interest and all subsequent half-years geometrically.
  const span=Date.parse(r.next)-Date.parse(r.dated);
  const couponEnd=new Date(r.dated);
  couponEnd.setUTCMonth(couponEnd.getUTCMonth()+6);
  check(couponEnd.toISOString().slice(0,10)===r.next);
  const fraction=(Date.parse(r.next)-Date.parse(r.issue))/span;
  const pay=r.coupon/2, accrued=pay*(1-fraction);
  function price(yieldPct) {
    const rate=yieldPct/200;
    let value=100;
    for(let i=1;i<r.term*2;i++) value=(value+pay)/(1+rate);
    // At the first coupon date the current coupon is due, plus all future flows.
    return (value+pay)/(1+fraction*rate)-accrued;
  }
  const clean=price(r.high);
  check(+clean.toFixed(6)===r.clean && +(10*accrued).toFixed(5)===r.accrued);
  let lower=-10,upper=50;
  for(let i=0;i<70;i++) {
    const mid=(lower+upper)/2;
    if(price(mid)>r.clean) lower=mid;
    else upper=mid;
  }
  const ytm=(lower+upper)/2;
  check(+ytm.toFixed(3)===r.high);
  const shifted=price(r.high+shift/100);
  return {competitive:r.bid[0]/r.bid[1],shares:classes.map(pair=>100*pair[1]/r.bid[1]),
    fraction,accrued,clean,ytm,shifted,change:shifted-clean};
}

// Sensitivities per unit change in nominal annual yield (decimal). Value
// cash flows at the next coupon, then differentiate the simple first leg.
function treasuryRisk(r,shift=0) {
  const base=treasuryReprice(r,shift), half=r.high/200, rate=1+half;
  const span=base.fraction/(2*(1+half*base.fraction));
  let pv=0, slope=0, curvature=0;
  for(let j=0;j<2*r.term;j++) {
    const cash=r.coupon/2+(j===2*r.term-1?100:0);
    const value=cash/rate**j;
    pv+=value;
    slope-=j*value/(2*rate);
    curvature+=j*(j+1)*value/(4*rate**2);
  }
  const modified=span-slope/pv;
  const convexity=curvature/pv+2*span*modified;
  const dirty=base.clean+base.accrued, dy=shift/10000;
  const estimate=dirty*(-modified*dy+convexity*dy*dy/2);
  return {...base,dirty,modified,convexity,dv01:dirty*modified/10000,estimate,error:estimate-base.change};
}

function treasuryPrior(r) {
  const earlier=treasuryResults(r.release,String(r.term)).find(p=>p.release<r.release);
  if(!earlier) return null;
  treasuryReprice(earlier);
  return {earlier,bp:100*(r.high-earlier.high),coverChange:r.cover-earlier.cover};
}

function publishedTreasuryAuctions(panel) {
  const box=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  box.id="treasury-auction-results";
  const through=tn("input"), term=tn("select"), search=tn("input"), shift=tn("input");
  through.type="date";
  through.value=through.max=report.as_of;
  term.add(new Option("All terms",""));
  for(const t of [3,10,30]) term.add(new Option(t+" years",t));
  search.type="search";
  search.maxLength=80;
  Object.assign(shift,{type:"number",min:"-1000",max:"1000",step:"any",value:"0"});
  for(const [label,input] of [["Results through",through],["Original term",term],["Series or date",search],["Auction shift (bp)",shift]]) {
    const wrap=tn("label",label+" ");
    wrap.append(input);
    controls.append(wrap);
  }
  const status=tn("p",undefined,"val-note"), listing=tn("div"), detail=tn("div");
  status.setAttribute("role","status");
  let selected="";
  function draw() {
    listing.replaceChildren();
    detail.replaceChildren();
    try {
      if(!through.value || through.value>report.as_of) throw Error("Use a date within this report.");
      const rows=treasuryResults(through.value,term.value,search.value).map(r=>[r,treasuryRisk(r,shift.valueAsNumber)]);
      status.textContent=rows.length+" selected original issues · Historical TreasuryDirect results by publication date. USD per 100 face unless noted.";
      if(!rows.length) {selected="";return;}
      if(!rows.some(([r])=>r.pdf===selected)) selected=rows[0][0].pdf;
      const [r,m]=rows.find(([r])=>r.pdf===selected);
      listing.append(terminalTable(["Auction","Series","Term","Coupon","Maturity","Clean","High yield","Treasury cover","Competitive ×"],
        rows.map(([x,y])=>{
          const button=tb(x.release,()=>{
            selected=x.pdf;
            draw();
            listing.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
          });
          button.setAttribute("aria-pressed",String(x.pdf===selected));
          return [button,x.series,x.term+"Y",x.coupon.toFixed(3)+"%",x.maturity,x.clean.toFixed(6),x.high.toFixed(3)+"%",
            x.cover.toFixed(2),y.competitive.toFixed(3)];
        })));
      const usd=v=>v.toLocaleString("en-US");
      const prev=treasuryPrior(r);
      if(prev) {
        const u=prev.earlier;
        detail.append(tn("p","Previous "+r.term+"Y original in the archive, independent of series search. Each observation is a distinct issue.","val-note"),
          terminalTable(["Earlier result","Earlier series","Earlier high","Selected high","Change bp","Headline cover Δ"],
            [[connectedLink(u.release+" ↗","https://www.treasurydirect.gov/instit/annceresult/press/preanre/2026/"+u.pdf+".pdf"),
              u.series,u.high.toFixed(3)+"%",r.high.toFixed(3)+"%",prev.bp.toFixed(1),prev.coverChange.toFixed(2)]]));
      }
      detail.append(tn("h4",r.series+" · Dated "+r.dated+" · Issued "+r.issue+" · Next coupon "+r.next),
        terminalTable(["Bids","Tendered USD","Accepted USD","Of competitive awards"],
          [["Primary dealer",r.dealer],["Direct",r.direct],["Indirect",r.indirect],["Competitive",r.bid],
            ["Noncompetitive",r.other],["FIMA",r.fima],["Treasury subtotal",r.subtotal]]
            .map(([name,pair],i)=>[name,usd(pair[0]),usd(pair[1]),i<3?m.shares[i].toFixed(2)+"%":"—"])),
        tn("p","Headline cover includes noncompetitive and FIMA tenders and excludes SOMA. The competitive ratio uses only the first three classes.","val-note"),
        terminalTable(["Implied YTM","Repriced clean","Accrued per 1,000","Yield shift","Scenario clean","Change per 100"],
          [[m.ytm.toFixed(6)+"%",m.clean.toFixed(6),r.accrued.toFixed(5),shift.value+" bp",m.shifted.toFixed(6),m.change.toFixed(6)]]),
        terminalTable(["Base dirty","Modified duration (yr)","Convexity (yr²)","DV01 per 100","Approx. change","Approx. less exact"],
          [[m.dirty,m.modified,m.convexity,m.dv01,m.estimate,m.error].map(v=>v.toFixed(6))]),
        tn("p","Duration and convexity use the base dirty price and the auction high yield. DV01 estimates loss for +1 bp. The approximation includes curvature. Differences from exact repricing can grow for larger moves.","val-note"),
        tn("p","YTM uses the published clean price. The scenario shifts the quoted high yield and holds the settlement date fixed. Simple interest to the first coupon, then semiannual compounding.","val-note"),
        connectedLink("Treasury result ↗","https://www.treasurydirect.gov/instit/annceresult/press/preanre/2026/"+r.pdf+".pdf"),
        " · ",connectedLink("31 CFR 356, Appendix B ↗","https://www.treasurydirect.gov/files/laws-and-regulations/auction-regulations-uoc/31-cfr-part-356.pdf#page=31"));
    } catch(e) {status.textContent=e.message;}
  }
  through.oninput=term.onchange=search.oninput=shift.oninput=draw;
  controls.append(tb("Reset auction shift",()=>{shift.value="0";draw();}));
  box.append(tn("summary","Treasury auctions · Bidding, allocation and yield checks"),controls,status,listing,detail);
  panel.append(box);
  draw();
}

function debtDirectoryPanel() {
  const panel=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  panel.id="debt-directory";
  Object.assign(controls.style,{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"6px"});
  const input=tn("input"),time=tn("input"),query=tn("input"),status=tn("p","","val-note"),out=tn("div");
  input.type="file";input.accept=".json";query.type="search";
  time.type="datetime-local";time.step="1";time.value=time.max=report.as_of+"T23:59:59";
  status.setAttribute("role","status");
  for(const [name,el] of [["Debt JSON",input],["Known by UTC",time],["Instrument or issuer",query]]) {
    const label=tn("label",name+" ");el.setAttribute("aria-label",name);label.append(el);controls.append(label);
  }
  let token=0, rows;
  function draw() {
    status.textContent="";out.replaceChildren();
    if(!rows) return;
    try {
      if(!time.validity.valid) throw Error("Choose a cutoff through "+report.as_of+".");
      const at=time.value+(time.value.length===16?":00Z":"Z");
      const {bonds,events,auctions,history}=debtDirectory(rows,at,query.value);
      status.textContent=(bonds.length+events.length+auctions.length)+" records · "+at+" · local sample";
      function table(title,headers,data) {
        if(!data.length) return;
        const box=tn("div");
        function page(i) {
          box.replaceChildren(tn("h4",title+" · "+data.length),terminalTable(headers,
            data.slice(i,i+12).map(r=>r.map(v=>typeof v==="number"?v.toLocaleString("en-US",{maximumFractionDigits:6}):v))));
          if(i) box.append(tb("Previous",()=>page(i-12)));
          if(i+12<data.length) box.append(tb("Next",()=>page(i+12)));
        }
        page(0);out.append(box);
      }
      const ids=["Record","Instrument","Issuer"];
      table("Terms",[...ids,"CCY","Seniority","Issue","Maturity","Coupon %","Calendar"],bonds);
      table("Municipal disclosures",[...ids,"Category","Event","Filed UTC","Calendar days"],events);
      table("Treasury auctions",[...ids,"Issue","Settle","Announcement UTC","Result UTC"],auctions.map(r=>r.slice(0,7)));
      table("Competitive bids · USD",["Record","Tendered","Accepted","Cover ×","Auction high yield %","Dealers","Direct","Indirect"],
        auctions.filter(r=>r[7]!==null).map(r=>[r[0],...r.slice(7)]));
      table("Sources",["Record","Version","Replaces","Known UTC","Source"],history);
    } catch(e) {out.replaceChildren();status.textContent=e.message;}
  }
  function clear(){token++;input.value=query.value="";rows=null;draw();}
  input.onchange=async()=>{
    const file=input.files[0];clear();const id=token;
    if(!file) return;
    try {
      if(file.size>5000000) throw Error();
      const data=JSON.parse(await file.text());
      if(id!==token) return;
      if(!Array.isArray(data)) throw Error();
      rows=data;draw();
    } catch {if(id===token) status.textContent="Use a debt array up to 5 MB.";}
  };
  query.oninput=time.oninput=draw;
  controls.append(tb("Clear debt",clear));
  const help=tn("details");
  help.append(tn("summary","Debt fields"),
    tn("p","Array of full versions with id, version, replaces (first null), type, instrument, issuer, source and known UTC. Use YYYY-MM-DD and UTC timestamps ending in seconds and Z.","val-note"),
    tn("p","Bond · issue, maturity, couponPct, seniority, currency. Municipal · category, event, filed UTC. Auction · announced UTC, reopening flag, settlement, results UTC (null pending), tendered, accepted, highYieldPct and allocations [dealers, direct, indirect] or null.","val-note"));
  panel.append(tn("summary","Debt search · bonds, municipal disclosures and Treasury auctions"));
  if(report.sec_issuers) publishedIssuerDebt(panel);
  publishedTreasuryAuctions(panel);
  const local=tn("details");
  local.append(tn("summary","Optional private instruments and auction results"),
    tn("p","Private sample · Competitive cover uses comparable competitive bids only. High yield is an auction result. Calendar dates do not confirm redemption.","val-note"),
    controls,help,status,out);
  input.addEventListener("change",()=>{local.open=true;});
  panel.append(local);
  return panel;
}

// Read the already published SEC snapshot without changing the model or source defaults.
function annualReceipts(row,cutoff) {
  const day=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0,10)===s;
  const validIssuer=id=>(typeof id==="string" || Number.isSafeInteger(id)) && /^\d{1,10}$/.test(id) && Number(id)>0;
  if(!day(cutoff) || !validIssuer(row.cik)) throw Error("Invalid issuer or cutoff.");
  // Check known dates and columns even for a single year. Only a series
  // needs the separate, dated comparison between reporting scopes.
  const columns=typeof annualPresentationColumns==="function"?annualPresentationColumns(row.cik):null;
  const scope=row.history?.length>1 && typeof annualPresentationReview==="function" ?
    annualPresentationReview(row.cik,cutoff) : null;
  const tags=statementTags(), knownTags=new Set(Object.values(tags).flat());
  const bad=annualFormConflicts([row]);
  if (typeof modelSummaryConflicts!=="undefined") {
    for (const id of modelSummaryConflicts.get(row.evidence)||[]) bad.add(id);
  }
  if (typeof filingDateConflicts==="function") {
    const disputed=filingDateConflicts([row],typeof publishedFilingDays!=="undefined"?publishedFilingDays:undefined);
    for (const accession of disputed) bad.add(accession);
  }
  const series=(row.history?.length?row.history:[{period_end:row.period_end,values:row.metrics,evidence:row.evidence,period_starts:row.period_starts,annual_sources:row.annual_sources,annual_exclusions:row.annual_exclusions}])
    .filter(h=>day(h?.period_end) && h.period_end<cutoff).sort((a,b)=>b.period_end.localeCompare(a.period_end));
  if(new Set(series.map(h=>h.period_end)).size!==series.length) throw Error("Duplicate fiscal years. Check filing versions.");
  // A retrieval or extraction event is not the filing date. Never pass
  // arbitrary cache metadata, local paths or an unreviewed URL to the UI.
  function originFor(h,key,filed) {
    if(!Array.isArray(h.annual_sources)) return null;
    const matches=h.annual_sources.filter(o=>Array.isArray(o?.fields) && o.fields.includes(key));
    if(matches.length!==1) return null;
    const o=matches[0], name="CIK"+String(row.cik).padStart(10,"0")+".json";
    const event=o.url==="https://www.sec.gov/Archives/edgar/daily-index/xbrl/companyfacts.zip#"+name?"member_extracted":
      o.url==="https://data.sec.gov/api/xbrl/companyfacts/"+name?"response_retrieved":null;
    const timestamp=o.recorded_at_utc;
    if(!event || o.event!==event || typeof timestamp!=="string" ||
       !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?\+00:00$/.test(timestamp) ||
       !day(timestamp.slice(0,10)) || timestamp.slice(0,10)<filed ||
       typeof o.member_sha256!=="string" || !/^[a-f0-9]{64}$/.test(o.member_sha256)) return null;
    return {event,timestamp,digest:o.member_sha256};
  }
  const groups={
    Income:"revenue cost_of_revenue gross_profit research_development selling_general_administrative operating_income interest_expense pretax_income tax_expense net_income",
    Balance:"cash current_assets property_plant_equipment assets debt_current debt_noncurrent current_liabilities liabilities retained_earnings equity",
    Cash:"operating_cash capex depreciation_amortization investing_cash financing_cash"
  };
  const periods=series.map(h=>{
    const period=h.period_end, lines=[], values={};
    for(const [section,items] of Object.entries(groups)) for(const key of items.split(" ")) {
      const receipt=h.evidence?.[key], value=h.values?.[key];
      const ok=!bad.has(receipt?.accession) && Number.isFinite(value) && day(receipt?.filed) && receipt.filed>=period && receipt.filed<cutoff &&
        typeof receipt.tag==="string" && /^[a-zA-Z][a-zA-Z0-9]*$/.test(receipt.tag) &&
        typeof receipt.accession==="string" && /^\d{10}-\d\d-\d{6}$/.test(receipt.accession) &&
        Number(receipt.accession.slice(0,10))>0 && Number(receipt.accession.slice(-6))>0;
      if(!ok || Object.hasOwn(h.annual_exclusions||{},key)) {
        const held=h.annual_exclusions?.[key];
        lines.push({section,key,value:null,...(held?{reason:held==="segment_only"?"Segment revenue":
          held==="conflicting_annual_observations"?"Conflicting observations":"Unverified observation"}:{})});
        continue;
      }
      if(key==="revenue" && typeof issuerRevenueEligible==="function" && !issuerRevenueEligible(row.cik,h,cutoff)) {
        lines.push({section,key,value:null,reason:"Issuer revenue withheld"});
        continue;
      }
      const {tag,filed,accession}=receipt;
      const reviewed=columns?presentationColumnDay(columns,period,key):null;
      const url="https://www.sec.gov/Archives/edgar/data/"+Number(row.cik)+"/"+accession.replaceAll("-","")+"/"+accession+"-index.htm";
      // The SEC builder preserves proved duration starts separately on
      // each year. Reconcile both representations before deriving ratios.
      const published=h.period_starts?.[key], start=receipt.start ?? published;
      const length=day(start)?1+(Date.parse(period)-Date.parse(start))/86400000:null;
      // Earlier snapshots had only tag, filing day and accession. A new
      // receipt must agree with the actual fact, not just its display key.
      // Classify the line, never the entire year. A damaged receipt on
      // one line must not suppress another field in an older archive.
      const bound=Object.hasOwn(receipt,"value") ||
        ["cik","end","currency","unit","taxonomy","form"].every(field=>Object.hasOwn(receipt,field));
      const agrees=!bound || receipt.value===value && validIssuer(receipt.cik) &&
        receipt.end===period && receipt.currency==="USD" && receipt.unit==="USD" &&
        receipt.taxonomy==="us-gaap" && ["10-K","10-K/A"].includes(receipt.form) &&
        tags[key]?.includes(tag) && (section==="Balance"?
          !Object.hasOwn(receipt,"start") && !Object.hasOwn(h.period_starts||{},key):
          day(receipt.start) && (h.period_starts===undefined || published===receipt.start));
      const comparable=agrees && (h.cik===undefined || validIssuer(h.cik) && Number(h.cik)===Number(row.cik)) &&
        (!reviewed || reviewed<cutoff) &&
        (!columns || matchesPresentationColumn(columns,period,key,receipt,value,start)) &&
        (published==null || published===start) &&
        (receipt.cik==null || validIssuer(receipt.cik) && Number(receipt.cik)===Number(row.cik)) &&
        (!knownTags.has(tag) || tags[key]?.includes(tag)) &&
        (receipt.end==null || receipt.end===period) && (receipt.unit==null || receipt.unit==="USD") &&
        (receipt.currency==null || receipt.currency==="USD") &&
        (receipt.taxonomy==null || receipt.taxonomy==="us-gaap") &&
        (receipt.form==null || ["10-K","10-K/A"].includes(receipt.form)) &&
        (section==="Balance"?start==null:start==null || length>=350 && length<=380);
      // A contradictory receipt cannot support a USD amount or an index URL
      // for this issuer, including in comparison exports and derived views.
      if(!comparable) {
        lines.push({section,key,value:null,reason:"Incompatible receipt"});
        continue;
      }
      values[key]=value;
      const origin=bound?originFor(h,key,filed):null;
      lines.push({section,key,value,tag,filed,accession,url,comparable,start,form:receipt.form,origin,
        ...(reviewed && filed<reviewed?{reviewed}:{})});
    }
    // A stored FCF is a derived check on these inputs. A conflict must
    // not turn into a new, apparently valid amount on a different tab.
    // Older packets with no stored result may still expose the formula.
    const derived=statementFCF(values.operating_cash,values.capex);
    const fcfConflict=Object.hasOwn(h.annual_exclusions||{},"free_cash_flow") ||
      derived!==null && Object.hasOwn(h.values||{},"free_cash_flow") && h.values.free_cash_flow!==derived;
    return {period,lines,values,fcfConflict};
  });
  const divide=(a,b)=>Number.isFinite(a) && Number.isFinite(b) && b>0 && Number.isFinite(a/b)?a/b:null;
  const multiply=(n,f)=>n===null?null:n*f;
  // Do not let a positive balance conceal a negative debt component. The
  // underlying reported amounts stay visible for a filing-level review.
  const debt=v=>v.debt_current>=0 && v.debt_noncurrent>=0?v.debt_current+v.debt_noncurrent:NaN;
  const capital=v=>v.cash>=0?debt(v)+v.equity-v.cash:NaN;
  return periods.map(({period,lines,values:v,fcfConflict},index)=>{
    const prior=periods[index+1];
    const gap=prior?(Date.parse(period)-Date.parse(prior.period))/86400000:0;
    const p=gap>=350 && gap<=380?prior:null;
    const average=fn=>{
      const start=p && fn(p.values), end=fn(v);
      return start>0 && end>0?(start+end)/2:null;
    };
    const tax=divide(v.tax_expense,v.pretax_income);
    const nopat=tax!==null && tax>=0 && tax<=1?v.operating_income*(1-tax):null;
    const coherent=(...keys)=>sameAnnualFiling(...keys.map(key=>lines.find(r=>r.key===key)));
    const coherentOpening=(...keys)=>p && sameAnnualFiling(...keys.map(key=>p.lines.find(r=>r.key===key)));
    const invested=["debt_current","debt_noncurrent","equity","cash"];
    // An adjacent fiscal year can still be the wrong opening balance when
    // the income statement starts after a change in the reporting calendar.
    const aligned=(...keys)=>p && keys.every(key=>{
      const first=lines.find(r=>r.key===key)?.start;
      return first==null || Date.parse(first)-Date.parse(p.period)===86400000;
    });
    // Permit a standalone ratio when the other balance is absent. When both
    // are supplied, an inconsistent opening pair needs separate review.
    const openingPair=p && (!Number.isFinite(p.values.assets) || !Number.isFinite(p.values.equity) ||
      coherentOpening("assets","equity"));
    const ready=key=>openingPair && coherentOpening(key) && coherent("net_income",key) && aligned("net_income");
    // A single filing can combine continuing income with consolidated
    // net income, cash flows and opening capital. Keep the two income
    // inputs independent when one receipt is missing or from an older edition.
    const scopeOf=key=>columns && mixedAnnualScope(columns,period,lines.find(r=>r.key===key),cutoff);
    const salesScope=scopeOf("revenue"), operatingScope=scopeOf("operating_income");
    const calculations=[
      ["Free cash flow","USD",!fcfConflict && coherent("operating_cash","capex")?statementFCF(v.operating_cash,v.capex):null,"Operating cash − nonnegative PP&E payments"],
      ["ROA","%",ready("assets")?multiply(divide(v.net_income,average(x=>x.assets)),100):null,"Net income / mean assets"],
      ["ROE","%",ready("equity")?multiply(divide(v.net_income,average(x=>x.equity)),100):null,"Net income / mean equity"],
      ["Estimated ROIC","%",!operatingScope && coherent("operating_income","pretax_income","tax_expense",...invested) &&
        coherentOpening(...invested) && aligned("operating_income","pretax_income","tax_expense")?
        multiply(divide(nopat,average(capital)),100):null,operatingScope?.reason ??
          "Operating income × (1 − effective tax) / mean invested capital"],
      ["Long-term debt / equity","×",coherent("debt_current","debt_noncurrent","equity")?divide(debt(v),v.equity):null,"Current + noncurrent long-term debt, divided by equity"],
      ["Liabilities / assets","%",v.liabilities>=0 && coherent("liabilities","assets")?multiply(divide(v.liabilities,v.assets),100):null,"Total liabilities / total assets"],
      ["Interest coverage","×",coherent("operating_income","interest_expense")?divide(v.operating_income,v.interest_expense):null,"Operating income / interest expense"]
    ].map(([name,unit,value,formula])=>({name,unit,value:Number.isFinite(value)?value:null,formula}));
    const result={period,prior:p?.period??null,lines,calculations};
    if (fcfConflict) result.fcfConflict=true;
    if (salesScope) result.mixedScope=salesScope;
    if (operatingScope) result.operatingScope=operatingScope;
    if (scope && p && scope.periods.some(end=>end<=period)) {
      const fields=scope.fields.filter(key=>differentAnnualPresentation(scope,period,p.period,key,
        lines.find(line=>line.key===key),p.lines.find(line=>line.key===key)));
      if (fields.length) result.presentation={fields,filed:scope.filed,accession:scope.accession,source:scope.source};
    }
    if (columns?.pension && p && typeof pensionComparison==="function") {
      const policy=pensionComparison(columns,period,p.period,lines,p.lines,cutoff);
      if (policy) result.presentation=policy;
    }
    return result;
  });
}

// An amendment has its own accession. Check the entire annual packet before
// selecting a period, so field order, aliases and omitted rows cannot decide
// which filing type wins. Absent legacy forms make no competing claim.
function annualFormConflicts(records) {
  const forms=new Map(), conflicts=new Set();
  function inspect(group) {
    for (const value of Object.values(group||{})) {
      for (const receipt of Array.isArray(value)?value:[value]) {
        const {form,accession}=receipt||{};
        if ((form!=="10-K" && form!=="10-K/A") || typeof accession!=="string") continue;
        if (forms.has(accession) && forms.get(accession)!==form) conflicts.add(accession);
        else forms.set(accession,form);
      }
    }
  }
  function annual(year) {
    inspect(year?.evidence);
    inspect(year?.comparative_facts);
    inspect(year?.other_observations);
    inspect(year?.conflicting_observations);
    inspect(year?.revenue_review?.observations);
  }
  for (const record of records) {
    annual(record);
    if (Array.isArray(record?.history)) record.history.forEach(annual);
  }
  return conflicts;
}

// The two filings operate on different bases for the documented years.
// Withhold only a derived comparison that crosses this presentation break.
// The annual lines themselves remain eligible for same-period analysis.
function differentAnnualPresentation(review,period,prior,key,current,previous) {
  if (!review || !review.fields.includes(key) || !current?.accession || !previous?.accession) return false;
  const [original,later]=review.columns[key];
  const covered=end=>Object.hasOwn(original,end) || Object.hasOwn(later,end);
  if (![period,prior].some(covered)) return false;
  // A later amendment can still carry the earlier amount. Match each
  // observation to its column. Two unknown amounts in one amendment
  // cannot establish the scope of either amount.
  function basis(line,end) {
    if (!covered(end)) return end<review.periods[0] ? "original" : "later";
    const old=original[end]===line.value, revised=later[end]===line.value;
    if (revised && !old && line.filed>=review.filed) return "later";
    return old && !revised ? "original" : null;
  }
  const a=basis(current,period),b=basis(previous,prior);
  return !a || !b || a!==b;
}

function presentationNote(review) {
  if (review.kind==="pension") {
    const note=valElement("p","3M changed its pension accounting and revised the 2019 and 2020 figures. "+
      "A change requires two amounts on the same accounting basis. ","val-note");
    note.append(documentLink("Pension accounting · filed "+review.filed,review.source));
    return note;
  }
  const note=valElement("p","Reporting scope changed. The later filing separates discontinued operations. "+
    "Amounts stay visible. Comparisons that cross this change are withheld. ","val-note");
  note.append(documentLink("Discontinued operations · filed "+review.filed,review.source));
  return note;
}

// Only combine same-period inputs from the same filing. Opening balances
// come from the adjacent year and are checked separately.
function sameAnnualFiling(...items) {
  // Interest coverage divides two flows. A shared accession does not prove
  // annual duration. annualReceipts already checks each dated line against
  // the fiscal end, including the 350–380 day range. Keep undated amounts
  // visible individually without deriving a ratio from them.
  const operating=items.find(r=>r?.key==="operating_income");
  const interest=items.find(r=>r?.key==="interest_expense");
  if(operating && interest && (!operating.start || !interest.start ||
      (operating.form && interest.form && operating.form!==interest.form))) return false;
  return items.every(r=>r?.url && r.accession===items[0].accession && r.filed===items[0].filed) &&
    new Set(items.map(r=>r.start).filter(d=>d!=null)).size<=1;
}

// A signed XBRL payment can be negative. Keep the observation intact and
// withhold the outlay calculation instead of treating it as a cash inflow.
function statementFCF(cash,payment) {
  if (!Number.isFinite(cash) || !Number.isFinite(payment) || payment<0) return null;
  const result=cash-payment;
  return Number.isFinite(result)?result:null;
}

function publishedStatementFCF(v) {
  const fcf=statementFCF(v?.operating_cash,v?.capex);
  return fcf===v?.free_cash_flow?fcf:null;
}

// Reconcile a supplied bounded growth assumption to the issuer's two
// published annual sales lines. An analyst can enter a different scenario.
function sourcedGrowth(row) {
  const supplied=row.model.defaults.revenue_growth;
  if (typeof report==="undefined" || !report.sec_issuers || !row.history_path) return supplied;
  if (!Array.isArray(row.history) || row.history.length<2) return null;
  const years=reviewedStatementHistory(row,report.as_of);
  const [current,prior]=years.slice(-2).reverse();
  const a=current?.evidence?.revenue, b=prior?.evidence?.revenue;
  if (!a || !b || current.period_end!==row.period_end || prior.period_end!==row.prior_end ||
      a.tag!==b.tag || current.values.revenue!==row.metrics.revenue || !(prior.values.revenue>0)) return null;
  if (typeof annualPresentationReview==="function" && differentAnnualPresentation(
      annualPresentationReview(row.cik,report.as_of),current.period_end,prior.period_end,"revenue",
      {...a,value:current.values.revenue},{...b,value:prior.values.revenue})) return null;
  const delta=(Date.parse(current.period_end)-Date.parse(prior.period_end))/86400000;
  if (!(delta>=350 && delta<=380)) return null;
  const start=row.history[0].period_starts?.revenue ?? a.start;
  if (start!=null && Date.parse(start)-Date.parse(prior.period_end)!==86400000) return null;
  const growth=current.values.revenue/prior.values.revenue-1;
  if (!Number.isFinite(growth) || !Number.isFinite(supplied) ||
      Math.abs(supplied-Math.max(-.2,Math.min(.2,growth)))>1e-12) return null;
  return supplied;
}

// Only published SEC forecasts claim a historical calibration. A stand-alone
// worksheet may supply analyst assumptions without an issuer model.
function publishedOperatingModel(row) {
  return typeof report!=="undefined" && report.sec_issuers &&
    (row.model?.model_type==="operating_dcf" || row.history_path || report.row_chunks?.length);
}

// Compare the independently validated summary and detail lines. A shared
// fiscal end does not prove that two flows cover the same duration.
function matchingModelPeriod(row,keys,cutoff,year) {
  if (missingAnnualDetail(row) || limitedModelHistory(row)) return false;
  try {
    const detail=year || annualReceipts(row,cutoff)[0];
    const summary=annualReceipts({...row,history:undefined},cutoff)[0];
    if (detail?.period!==row.period_end || summary?.period!==row.period_end) return false;
    const lines=[], prior=row.prior_end || detail.prior;
    for (const key of keys) {
      const a=detail.lines.find(r=>r.key===key), b=summary.lines.find(r=>r.key===key);
      if (!a?.start || !b?.start || a.tag!==b.tag || a.value!==b.value ||
          !Number.isFinite(a.value) || (prior && !adjacentFiscalStart(a,prior))) return false;
      lines.push(a,b);
    }
    return sameAnnualFiling(...lines) && new Set(lines.map(r=>r.form)).size===1 &&
      (!keys.includes("operating_cash") || (!summary.fcfConflict && !detail.fcfConflict));
  } catch {
    return false;
  }
}

function modelAnnualCash(row) {
  const cash=publishedStatementFCF(row.metrics);
  if (cash===null || !publishedOperatingModel(row)) return cash;
  const year=reviewedStatementHistory(row,report.as_of).at(-1);
  return year?.period_end===row.period_end && year.values.free_cash_flow===cash?cash:null;
}

function cashConversionDefault(row,inputs,cash=modelAnnualCash(row)) {
  const supplied=inputs.fcff_to_nopat;
  if (cash===null || !Number.isFinite(supplied)) return null;
  if (!publishedOperatingModel(row)) return supplied;
  if (!matchingModelPeriod(row,["operating_cash","capex","operating_income","revenue"],report.as_of)) return null;
  const {operating_income:ebit,revenue}=row.metrics;
  const tax=inputs.tax_rate;
  if (!(revenue>0 && ebit>0) || !Number.isFinite(tax) || tax<0 || tax>.6 ||
      !Number.isFinite(inputs.operating_margin) || Math.abs(inputs.operating_margin-ebit/revenue)>1e-12) return null;
  const ratio=cash/(ebit*(1-tax));
  return Number.isFinite(ratio) && Math.abs(supplied-Math.max(-5,Math.min(5,ratio)))<=1e-12?supplied:null;
}

function statementDefaults(row) {
  const v=row.metrics, inputs={...row.model.defaults};
  if (Object.hasOwn(inputs,"revenue_growth")) inputs.revenue_growth=sourcedGrowth(row);
  inputs.da_ratio=Number.isFinite(v.depreciation_amortization) && Number.isFinite(v.revenue) && v.revenue>0
    ?v.depreciation_amortization/v.revenue:null;
  inputs.capex_ratio=Number.isFinite(v.capex) && v.capex>=0 && Number.isFinite(v.revenue) && v.revenue>0
    ?v.capex/v.revenue:null;
  const cash=modelAnnualCash(row);
  inputs.fcff_to_nopat=cashConversionDefault(row,inputs,cash);
  if (publishedOperatingModel(row)) {
    if (cash===null || !matchingModelPeriod(row,["capex","revenue"],report.as_of)) inputs.capex_ratio=null;
    if (!matchingModelPeriod(row,["depreciation_amortization","revenue"],report.as_of)) inputs.da_ratio=null;
  }
  if (typeof report!=="undefined" && report.sec_issuers &&
      typeof annualPresentationColumns==="function" && annualPresentationColumns(row.cik)) {
    let year;
    try { year=annualReceipts(row,report.as_of).find(y=>y.period===row.period_end); }
    catch { /* An ambiguous or damaged history cannot supply defaults. */ }
    const matched=key=>year?.lines.some(r=>r.key===key && r.url && r.value===v[key]);
    if (year?.mixedScope || !matched("revenue")) inputs.capex_ratio=inputs.da_ratio=null;
    if (year?.operatingScope || year?.mixedScope || !matched("operating_income") || !matched("revenue")) {
      inputs.fcff_to_nopat=null;
      if (Object.hasOwn(inputs,"ebitda_margin")) inputs.ebitda_margin=null;
    }
  }
  inputs.nwc_ratio=null;
  if(row.model.warnings.some(w=>w.startsWith("Net debt defaults"))) inputs.net_debt=null;
  inputs.shares=null;
  return inputs;
}

// A valid duration can still overlap the previous fiscal end or leave a gap.
// Annual amounts remain inspectable even if their change is not comparable.
function adjacentFiscalStart(item,priorEnd) {
  return item?.start==null || Date.parse(item.start)-Date.parse(priorEnd)===86400000;
}

function filedComparison(years,index,section) {
  const latest=years[index], prior=years[index+1];
  if(!latest?.prior || latest.prior!==prior?.period) return null;
  const line=(period,key)=>period?.lines.find(item=>item.key===key);
  function compare(name,unit,a,b,pairs) {
    const missing=!Number.isFinite(a)||!Number.isFinite(b)||
      pairs.some(([x,y])=>!x?.url || !y?.url);
    const different=!missing && pairs.some(([x,y])=>x.tag!==y.tag);
    const misaligned=pairs.some(([x])=>!adjacentFiscalStart(x,prior.period));
    const changed=pairs.some(([x])=>latest.presentation?.fields.includes(x?.key));
    const delta=missing||different||misaligned||changed?null:a-b;
    const growth=unit==="USD" && b>0 && delta!==null?100*delta/b:null;
    return {name,unit,a,b,pairs,delta:Number.isFinite(delta)?delta:null,
      growth:Number.isFinite(growth)?growth:null,
      reason:pairs.flat().some(r=>r?.reason==="Incompatible receipt")?"Incompatible receipt":
        pairs.flat().some(r=>["Segment revenue","Issuer revenue withheld"].includes(r?.reason))?"Issuer revenue withheld":
        missing?"Missing input":different?"Tag changed":misaligned?"Fiscal start differs":
        changed?"Reporting scope changed":!Number.isFinite(delta)?"Unavailable":""};
  }
  if(section!=="Ratios") return latest.lines.filter(r=>r.section===section).map(r=>{
    const before=line(prior,r.key);
    return compare(r.key.replaceAll("_"," "),"USD",r.value,before?.value,[[r,before]]);
  });
  const inputs={
    "Free cash flow":[["operating_cash","capex"]],
    "ROA":[["net_income"],["assets"]],
    "ROE":[["net_income"],["equity"]],
    "Estimated ROIC":[["operating_income","tax_expense","pretax_income"],["equity","debt_current","debt_noncurrent","cash"]],
    "Long-term debt / equity":[["debt_current","debt_noncurrent","equity"]],
    "Liabilities / assets":[["liabilities","assets"]],
    "Interest coverage":[["operating_income","interest_expense"]]
  };
  return latest.calculations.map(c=>{
    const [keys,balances=[]]=inputs[c.name];
    const pairs=[...keys,...balances].map(key=>[line(latest,key),line(prior,key)]);
    for(const key of balances) pairs.push([line(prior,key),line(years[index+2],key)]);
    const before=prior.calculations.find(r=>r.name===c.name);
    return compare(c.name,c.unit,c.value,before?.value,pairs);
  });
}

function filedLink(r,label) {
  if(!r?.url) return null;
  const a=tn("a",label);
  a.href=r.url;
  a.target="_blank";
  a.rel="noopener noreferrer";
  a.title=r.tag+" · "+r.accession;
  return a;
}

function filedSheets(years,index,data,cik,cutoff) {
  const headers=["CIK","Filed before","Line","Unit",years[index].period,years[index+1].period,
    "Change","Change unit","Growth %","Withheld reason"];
  const rows=data.map(item=>[cik,cutoff,item.name,item.unit,item.a,item.b,item.delta,
    item.unit==="%"?"pp":item.unit,item.growth,item.reason]);
  if (data.some(item=>item.reason==="Reporting scope changed")) {
    const evidence=years[index].presentation;
    headers.push("Scope filed","Scope accession",evidence.kind==="pension"?"Pension accounting":"Discontinued operations");
    rows.forEach((row,i)=>row.push(...(data[i].reason==="Reporting scope changed" ?
      [evidence.filed,evidence.accession,evidence.source] : [null,null,null])));
  }
  const receipts=[];
  for(const item of data) {
    const seen=new Set();
    for(const pair of item.pairs) for(const r of pair) {
      if(!r?.url || seen.has(r)) continue;
      seen.add(r);
      receipts.push([cik,cutoff,item.name,years.find(y=>y.lines.includes(r)).period,r.key,r.value,r.tag,
        r.filed,r.accession,r.url]);
    }
  }
  return [{title:"Annual comparison",headers,rows},{title:"SEC receipts",
    headers:["CIK","Filed before","Line","Period","Input","USD","US-GAAP tag","Filed","Accession","SEC index"],rows:receipts}];
}

// Selection is evaluated once for the table, workbook, text and print views.
function selectedFiledLines(data,term,scope) {
  if(!["all","changes","review"].includes(scope)) throw Error("Invalid comparison scope.");
  const query=term.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return data.filter(item=>{
    if(scope==="changes" && (!Number.isFinite(item.delta) || item.delta===0)) return false;
    if(scope==="review" && !item.reason) return false;
    const text=[item.name,...item.pairs.flat().map(r=>r?.url?r.tag:"")].join(" ").toLowerCase();
    return query.every(word=>text.includes(word));
  });
}
function printFiledSelection(files,cik,cutoff) {
  // Build only from the selected public rows. Never clone the model workspace.
  const reportBody=tn("article");
  reportBody.append(tn("h3","YELSKY · Annual SEC comparison · CIK "+cik),
    tn("p","Filed before "+cutoff+" · Change is selected year less prior year. "+
      "Percentage growth requires a positive USD base. A dash denotes missing or inapplicable data."));
  for(const sheet of files) {
    reportBody.append(tn("h4",sheet.title));
    if(!sheet.rows.length) {
      reportBody.append(tn("p","No eligible filing receipts in this selection."));
      continue;
    }
    const table=terminalTable(sheet.headers,sheet.rows.map(row=>row.map(value=>value===""?"—":value)));
    for(const [i,tr] of table.querySelectorAll("tbody tr").entries()) {
      for(const [j,value] of sheet.rows[i].entries()) {
        const cell=tr.cells[j];
        if(typeof value==="number") cell.style.textAlign="right";
        if(["SEC index","Discontinued operations","Pension accounting"].includes(sheet.headers[j])) cell.style.overflowWrap="anywhere";
      }
    }
    reportBody.append(table);
  }
  return printDecisionReport(reportBody);
}

function comparisonTable(years,index,view,format,cik,cutoff) {
  const all=filedComparison(years,index,view);
  if(!all) return tn("p","No adjacent annual period 350–380 days earlier in this snapshot.","val-note");
  const signed=n=>n===null?"—":(n>0?"+":"")+format(n);
  const box=tn("div");
  const controls=tn("div",undefined,"monitor-controls"), search=tn("input"), scope=tn("select");
  const status=tn("p","","val-note"), result=tn("div");
  search.type="search";search.maxLength=90;search.autocomplete="off";
  search.placeholder="Line or SEC tag";
  search.setAttribute("aria-label","Filter comparison lines");
  scope.setAttribute("aria-label","Comparison scope");
  scope.add(new Option("All lines","all"));
  scope.add(new Option("Changed values","changes"));
  scope.add(new Option("Review required","review"));
  status.setAttribute("role","status");
  controls.append(search,scope,tb("Reset comparison",()=>{
    search.value="";scope.value="all";draw();search.focus();
  }));
  box.append(controls,status,result);
  function draw(){
    result.replaceChildren();
    const data=selectedFiledLines(all,search.value,scope.value);
    status.textContent=data.length+" of "+all.length+" lines · Exports include only the displayed lines and their SEC receipts.";
    if(!data.length) return;
    const files=filedSheets(years,index,data,cik,cutoff);
    if(data.some(item=>item.reason==="Reporting scope changed")) result.append(presentationNote(years[index].presentation));
    const base=cik+"-"+years[index].period+"-"+view;
    const exports=tn("div",undefined,"monitor-controls");
    exports.append(tb("Comparison CSV",()=>{
      const [figures,sources]=files;
      terminalCSV([figures.headers,...figures.rows,[],sources.headers,...sources.rows],base+".csv");
    }),tb("Comparison XLSX",()=>saveDownload(financialWorkbook(files,"SEC "+cik,cutoff,true),
      base+".xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")),
      tb("Print comparison / PDF",()=>{
        const ok=printFiledSelection(files,cik,cutoff);
        status.textContent=ok?"Print dialog requested for "+data.length+" lines.":"Print window blocked. Allow pop-ups to print this selection.";
      }));
    result.append(exports);
    result.append(tn("p","Change is selected year minus prior year. Percentage changes require a positive prior USD value. Ratios require matching receipts within each year. Rates change in percentage points. Expand sources for dates, tags and filings.","val-note"));
    const table=terminalTable(["Line",years[index].period,years[index+1].period,"Change","Change %","Evidence"],
      data.map(item=>{
        const audit=tn("details");
        audit.append(tn("summary",item.reason||"Sources"));
        const seen=new Set();
        for(const pair of item.pairs) pair.forEach(r=>{
          if(!r?.url) return;
          const end=years.find(y=>y.lines.includes(r)).period;
          const key=end+r.key;
          if(seen.has(key)) return;
          seen.add(key);
          const p=tn("p",end+" · "+r.tag+" · ");
          p.style.overflowWrap="anywhere";
          p.append(filedLink(r,"Filed "+r.filed+" ↗"));
          audit.append(p);
        });
        const change=item.unit==="%"?" pp":item.unit==="×"?"×":"";
        return [item.name+" ("+item.unit+")",format(item.a),format(item.b),
          item.delta===null?"—":signed(item.delta)+change,signed(item.growth),audit];
      }));
    for(const cell of table.querySelectorAll("tr > :nth-child(n+2):nth-child(-n+5)")){
      cell.style.textAlign="right";
      cell.style.whiteSpace="nowrap";
    }
    result.append(table);
  }
  search.oninput=scope.onchange=draw;
  draw();
  return box;
}

function publishedIssuerDebt(panel) {
  const form=tn("form",undefined,"monitor-controls"), search=tn("input"), status=tn("p","","val-note"), out=tn("div");
  form.id="filed-debt";
  search.type="search";search.placeholder="Ticker or CIK";search.maxLength=16;
  search.setAttribute("aria-label","SEC debt ticker or CIK");
  status.setAttribute("role","status");
  const submit=tn("button","Find filed debt","btn secondary");
  submit.type="submit";
  function reset(){
    out.replaceChildren();
    status.textContent="SEC annual long-term debt · USD · Filed before "+report.as_of+
      ". Issuer balances only. Bond terms and auction results require separate evidence.";
  }
  function draw(){
    reset();
    const key=search.value.trim().toUpperCase();
    if(!key) return;
    const cik=/^\d{1,10}$/.test(key)&&Number(key)>0?key.padStart(10,"0"):null;
    const matches=report.rows.filter(r=>cik?r.cik===cik:r.ticker===key);
    if(!matches.length){status.textContent="No issuer found in the published snapshot.";return;}
    if(new Set(matches.map(r=>r.cik)).size!==1){status.textContent="Multiple issuers. Search by CIK.";return;}
    const row=matches[0];
    let current;
    try {
      // Use only embedded snapshot values, independent of previously opened models.
      [current]=annualReceipts({cik:row.cik,period_end:row.period_end,metrics:row.metrics,evidence:row.evidence},report.as_of);
    } catch {status.textContent="Issuer evidence unavailable.";return;}
    if(!current){status.textContent="No eligible annual filing period.";return;}
    const fields=[["debt_current","Current portion","LongTermDebtCurrent"],
      ["debt_noncurrent","Noncurrent portion","LongTermDebtNoncurrent"],["equity","Equity","StockholdersEquity"]];
    const lines=fields.map(([key,,tag])=>current.lines.find(r=>r.key===key && r.tag===tag));
    const number=n=>Number.isFinite(n)?n.toLocaleString("en-US",{maximumFractionDigits:2}):"—";
    // Equity has its own receipt. Rejecting it must not hide an otherwise
    // complete debt total. Never add the two portions across filings.
    const [due,later,equity]=lines;
    const total=due?.value>=0 && later?.value>=0 && sameAnnualFiling(due,later)
      ? due.value+later.value : null;
    const multiple=equity && Number.isFinite(total)
      ? current.calculations.find(c=>c.name==="Long-term debt / equity")?.value : null;
    out.append(tn("p",row.name+" · CIK "+row.cik+" · "+current.period+" · Long-term debt USD "+number(total)+
      " · Debt / equity "+(Number.isFinite(multiple)?number(multiple)+"×":"—")),
      terminalTable(["Annual balance","USD","US-GAAP tag","SEC filing"],fields.map(([,label],i)=>{
        const r=lines[i];
        return [label,number(r?.value),r?.tag,filedLink(r,r?.filed+" ↗")];
      })));
  }
  search.oninput=reset;
  form.onsubmit=e=>{e.preventDefault();draw();};
  form.append(search,submit,tb("Clear issuer",()=>{search.value="";reset();}));
  panel.append(form,status,out);
  search.value=valuationCompany?.ticker||"";
  draw();
}

// Re-evaluate receipt eligibility using only the current archive's selected
// observations. An earlier date cannot recover superseded versions.
function annualFactorView(years,through,before) {
  return years.filter(y=>y.period<=through && y.period<before).map((y,i,list)=>{
    const prev=list[i+1];
    const line=(year,key)=>year?.lines.find(r=>r.key===key && r.url && r.filed<before &&
      (!r.reviewed || r.reviewed<before) && Number.isFinite(r.value));
    const rev=line(y,"revenue"), income=line(y,"operating_income"), cash=line(y,"operating_cash"),
          capex=line(y,"capex"), net=line(y,"net_income"), assets=line(y,"assets"),
          liabilities=line(y,"liabilities"), prior=y.prior===prev?.period?line(prev,"revenue"):null;
    const inputs=[rev,income,cash,capex,net,assets,liabilities,prior].filter(Boolean);
    const pct=(a,b)=>Number.isFinite(a) && b>0 && Number.isFinite(a/b*100)?a/b*100:null;
    const changed=rev && prior && y.presentation?.filed<before && y.presentation.fields.includes("revenue");
    const growth=rev && prior && !changed && rev.tag===prior.tag && adjacentFiscalStart(rev,prev.period)?
      pct(rev.value-prior.value,prior.value):null;
    const mixed=rev && y.mixedScope?.filed<before;
    const fcf=!mixed && !y.fcfConflict && sameAnnualFiling(cash,capex,rev)?statementFCF(cash.value,capex.value):null;
    const rate=(a,b)=>sameAnnualFiling(a,b)?pct(a.value,b.value):null;
    return {period:y.period,inputs,growth,margin:rate(income,rev),fcf:pct(fcf,rev?.value),
      conversion:rate(cash,net),leverage:rate(liabilities,assets),
      latest:inputs.map(r=>r.filed).sort().at(-1),...(changed?{presentation:y.presentation}:{}),
      ...(mixed?{mixedScope:y.mixedScope}:{})};
  });
}

function showAnnualFactors(output,years,through,cutoff,selected,format) {
  const host=valElement("div",undefined,"table-wrap"), date=valElement("input");
  const label=valElement("label","Factor filings before ");
  date.type="date";date.max=cutoff;date.value=selected.value;
  label.append(date);
  const note=valElement("p","Percentages use positive denominators. Growth requires adjacent years and the same revenue tag. Cash conversion uses operating cash / net income. These are the current archive’s surviving receipts, not a historical backtest.","val-note");
  output.append(label,note,host);
  function draw() {
    host.replaceChildren();
    selected.value=date.value;
    if(!date.value || !date.validity.valid || date.value>cutoff) {
      host.append(valElement("p","Choose a valid cutoff through "+cutoff+"."));return;
    }
    const data=annualFactorView(years,through,date.value);
    if(!data.some(r=>r.inputs.length)){
      host.append(valElement("p","No eligible receipts before "+date.value+"."));return;
    }
    const changed=data.find(r=>r.presentation);
    if(changed) host.append(presentationNote(changed.presentation));
    const mixed=data.find(r=>r.mixedScope);
    if(mixed) host.append(mixedScopeNote(mixed.mixedScope));
    host.append(terminalTable(["Fiscal end","Revenue growth %","Operating margin %","FCF margin %",
      "Cash conversion %","Liabilities / assets %","Latest input filed","Evidence"],data.map(r=>{
        const evidence=valElement("details");
        evidence.append(valElement("summary",r.inputs.length+" inputs"));
        for(const line of r.inputs) {
          evidence.append(filedLink(line,line.tag+" · "+line.filed),valElement("br"));
        }
        return [r.period,...[r.growth,r.margin,r.fcf,r.conversion,r.leverage].map(format),r.latest||"—",r.inputs.length?evidence:"—"];
      })));
  }
  date.oninput=draw;
  draw();
}

// Compare like annual lines without combining different filing versions.
function statementMix(years,index) {
  const tags=statementTags();
  const periods=years.slice(index,index+6);
  const series=periods[0].lines.map(({section,key})=>{
    const base=section==="Balance"?"assets":"revenue";
    const cells=periods.map(year=>{
      // Annual receipts already materialize missing lines. Keep sparse years
      // safe for both the inspector and the CSV if a row is absent entirely.
      const line=name=>year.lines.find(r=>r.key===name) ?? {key:name,value:null};
      const amount=line(key), divisor=line(base);
      const inputs=[amount,divisor];
      const scope=section==="Cash" || key==="net_income"?year.mixedScope:null;
      let reason="";
      if(inputs.some(r=>r.reason==="Incompatible receipt")) reason="Incompatible receipt";
      else if(inputs.some(r=>!r?.url || !Number.isFinite(r.value))) reason="Missing receipt";
      else if(inputs.some(r=>!r.comparable || !tags[r.key]?.includes(r.tag))) reason="Check tag or period";
      else if(amount.accession!==divisor.accession || amount.filed!==divisor.filed ||
        (amount.start!=null && divisor.start!=null && amount.start!==divisor.start)) reason="Different filing or period";
      else if(divisor.value<=0) reason="Nonpositive denominator";
      else if(key==="capex" && amount.value<0) reason="Check payment sign";
      else if(scope) reason=scope.reason;
      const percent=reason?null:amount.value/divisor.value*100;
      if(!reason && !Number.isFinite(percent)) reason="Outside numeric range";
      return {period:year.period,amount,divisor,percent:reason?null:percent,reason,
        ...(scope && reason===scope.reason?{scope}:{})};
    });
    const [now,prior]=cells;
    let change=null, reason="";
    if(!prior || periods[0].prior!==prior.period) reason="No adjacent year";
    else if(now.reason || prior.reason) reason=now.reason || prior.reason;
    else if(now.amount.tag!==prior.amount.tag || now.divisor.tag!==prior.divisor.tag) reason="Tag changed";
    else if(![now.amount,now.divisor].every(item=>adjacentFiscalStart(item,prior.period))) reason="Fiscal start differs";
    else if([key,base].some(name=>periods[0].presentation?.fields.includes(name))) reason="Reporting scope changed";
    else if(!Number.isFinite(now.percent-prior.percent)) reason="Outside numeric range";
    else change=now.percent-prior.percent;
    const review=periods[0].presentation;
    if (reason==="Reporting scope changed" && review?.kind==="pension")
      now.scope=review;
    return {section,key,base,cells,change,reason};
  });
  return {periods:periods.map(y=>y.period),series};
}

function statementMixExport(mix,cik,cutoff) {
  const header=["CIK","Filed before","Section","Line","Period","% of base","Base","Change pp","Review",
    "Amount USD","Amount tag","Amount filed","Amount SEC index","Base USD","Base tag","Base filed","Base SEC index",
    "Scope filed","Scope accession","Scope note"];
  const rows=[];
  for(const row of mix.series) row.cells.forEach((cell,i)=>{
    const {amount,divisor}=cell;
    const scope=cell.scope || (i===0?row.cells[1]?.scope:null);
    rows.push([cik,cutoff,row.section,row.key,cell.period,cell.percent,row.base,i===0?row.change:null,
      cell.reason || (i===0?row.reason:""),amount.value,amount.tag??null,amount.filed??null,amount.url??null,
      divisor.value,divisor.tag??null,divisor.filed??null,divisor.url??null,
      scope?.filed??null,scope?.accession??null,scope?.source??null]);
  });
  return [header,...rows];
}

function showStatementMix(output,years,index,cik,cutoff,format) {
  const mix=statementMix(years,index);
  const mixed=years.slice(index,index+6).find(y=>y.mixedScope);
  if(mixed) output.append(mixedScopeNote(mixed.mixedScope));
  const status=tn("p","Income and cash flow use revenue. Balance sheet uses total assets. "+
    "Change compares the selected year to the previous year in percentage points. Select a line to inspect sources.","val-note");
  const controls=tn("div",undefined,"monitor-controls"), evidence=tn("div");
  controls.append(tb("Common-size CSV",()=>terminalCSV(statementMixExport(mix,cik,cutoff),
    cik+"-"+mix.periods[0]+"-common-size.csv")));
  const pct=n=>n===null?"—":format(n)+"%";
  const label=r=>r.key.replaceAll("_"," ");
  function inspect(row) {
    evidence.replaceChildren(tn("h4",label(row)+" / "+row.base+" · USD"),
      terminalTable(["Period","Amount","Amount filing","Base","Base filing","Share","Review"],
        row.cells.map(c=>[c.period,format(c.amount.value),filedLink(c.amount,c.amount.filed+" ↗"),
          format(c.divisor.value),filedLink(c.divisor,c.divisor.filed+" ↗"),pct(c.percent),c.reason || "Matched"])));
  }
  const table=terminalTable(["Statement","Line",...mix.periods,"Change · pp"],mix.series.map(r=>
    [r.section,tb(label(r),()=>inspect(r)),...r.cells.map(c=>pct(c.percent)),
      r.change===null?r.reason:(r.change>0?"+":"")+format(r.change)]));
  for(const cell of table.querySelectorAll("tr > :nth-child(n+3)")) cell.style.textAlign="right";
  output.append(controls,status,evidence,table);
  inspect(mix.series[0]);
}

function mountAnnualReceipts(root,row,cutoff) {
  const factorDate={value:cutoff};
  const panel=valElement("details",undefined,"val-body");
  panel.id="annual-receipts";
  panel.append(valElement("summary","Annual statements · Filing receipts and ratios"));
  root.append(panel);
  const period=valElement("select"), section=valElement("select"), output=valElement("div");
  const bar=valElement("div",undefined,"val-controls");
  for(const [title,input] of [["Fiscal year end",period],["Statement view",section]]) {
    const label=valElement("label",title);
    label.append(input);bar.append(label);
  }
  for(const [key,name] of [["Income","Income statement"],["Balance","Balance sheet"],["Cash","Cash flow"],["Ratios","Returns and leverage"],["Factors","Factor history"],["Mix","Common-size trends"]])
    section.add(new Option(name,key));
  let years;
  try {years=annualReceipts(row,cutoff);} catch(e) {panel.append(valElement("p",e.message));return;}
  if(!years.length) {panel.append(valElement("p","No published annual periods before this cutoff."));return;}
  for(const {period:end} of years) period.add(new Option(end,end));
  const compare=tn("input"), compareLabel=tn("label","Compare prior year ");
  compare.type="checkbox";
  compareLabel.append(compare);
  bar.append(compareLabel);
  panel.append(bar,output);
  function update() {
    output.replaceChildren();
    if(!panel.open) return;
    const current=years[period.selectedIndex];
    const format=n=>n===null?"—":n.toLocaleString("en-US",{maximumFractionDigits:2});
    output.append(valElement("p",row.ticker+" · SEC annual USD · filed before "+cutoff+
      " · Selected lines only. Missing values or incomplete filing receipts are withheld. Free cash flow requires a nonnegative PP&E payment.","val-note"));
    if (current.lines.some(r=>["Segment revenue","Issuer revenue withheld"].includes(r.reason)))
      output.append(valElement("p","Issuer revenue withheld. Inspect the issuer and segment figures in the annual accounts before comparing years.","val-note"));
    compareLabel.hidden=section.value==="Factors" || section.value==="Mix";
    if(section.value==="Mix") {
      if(current.presentation) output.append(presentationNote(current.presentation));
      showStatementMix(output,years,period.selectedIndex,row.cik,cutoff,format);
      return;
    }
    if(section.value==="Factors") {
      showAnnualFactors(output,years,current.period,cutoff,factorDate,format);
      return;
    }
    if(compare.checked){
      output.append(comparisonTable(years,period.selectedIndex,section.value,format,row.cik,cutoff));
      return;
    }
    if(section.value==="Ratios") {
      if(current.operatingScope) output.append(mixedScopeNote(current.operatingScope));
      output.append(terminalTable(["Calculation","Value","Unit","Basis"],current.calculations.map(c=>
        [c.name,format(c.value),c.unit,c.formula])),
        valElement("p","Opening balances · "+(current.prior??"unavailable")+
        ". Returns require two positive balances 350–380 days apart. Invested capital uses current and noncurrent long-term debt plus equity less cash. Effective tax requires positive pretax income and a rate of 0–100%.","val-note"));
      return;
    }
    const origins=new Map();
    for(const r of current.lines) if(r.section===section.value && r.origin) {
      const key=JSON.stringify(r.origin);
      if(!origins.has(key)) origins.set(key,[]);
      origins.get(key).push(r.key.replaceAll("_"," "));
    }
    output.append(terminalTable(["Line","USD","Filed","US-GAAP tag","SEC index","Form","Period"],
      current.lines.filter(r=>r.section===section.value).map(r=>{
        let link=null;
        if(r.url) {
          link=valElement("a",r.accession);
          link.href=r.url;link.target="_blank";link.rel="noopener noreferrer";
        }
        return [r.key.replaceAll("_"," "),format(r.value),r.filed??null,r.tag??null,link??r.reason??null,
          r.form??null,!r.url?null:r.section==="Balance"?current.period:
            r.start?r.start+" to "+current.period:"End "+current.period];
      })));
    for(const [record,fields] of origins){
      const {event,timestamp,digest}=JSON.parse(record), detail=valElement("details");
      detail.append(valElement("summary","SEC Companyfacts · "+
        (event==="member_extracted"?"Archive member extracted ":"Response retrieved ")+timestamp),
        valElement("p","This records processing time. Eligibility uses the filing date.","val-note"),
        valElement("p",fields.join(", ")),valElement("code","SHA-256 · "+digest));
      output.append(detail);
    }
  }
  panel.ontoggle=period.onchange=section.onchange=compare.onchange=update;
}

// Same tag choices as the published SEC annual and interim producers.
function statementTags() {
  return {"revenue":["RevenueFromContractWithCustomerExcludingAssessedTax","Revenues","SalesRevenueNet"],
    "operating_income":["OperatingIncomeLoss"],
    "net_income":["NetIncomeLoss"],
    "operating_cash":["NetCashProvidedByUsedInOperatingActivities"],
    "capex":["PaymentsToAcquirePropertyPlantAndEquipment"],
    "depreciation_amortization":["DepreciationDepletionAndAmortization","DepreciationDepletionAndAmortizationPropertyPlantAndEquipment"],
    "assets":["Assets"],
    "liabilities":["Liabilities"],
    "gross_profit":["GrossProfit"],
    "cost_of_revenue":["CostOfRevenue","CostOfGoodsAndServicesSold"],
    "research_development":["ResearchAndDevelopmentExpense"],
    "selling_general_administrative":["SellingGeneralAndAdministrativeExpense"],
    "interest_expense":["InterestExpenseNonOperating","InterestExpense"],
    "current_assets":["AssetsCurrent"],
    "current_liabilities":["LiabilitiesCurrent"],
    "property_plant_equipment":["PropertyPlantAndEquipmentNet"],
    "retained_earnings":["RetainedEarningsAccumulatedDeficit"],
    "investing_cash":["NetCashProvidedByUsedInInvestingActivities"],
    "financing_cash":["NetCashProvidedByUsedInFinancingActivities"],
    "pretax_income":["IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest","IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments"],
    "tax_expense":["IncomeTaxExpenseBenefit"],
    "equity":["StockholdersEquity"],
    "cash":["CashAndCashEquivalentsAtCarryingValue"],
    "debt_current":["LongTermDebtCurrent"],
    "debt_noncurrent":["LongTermDebtNoncurrent"]};
}

// The quarterly table, spreadsheet and period bridge must use the same
// receipt rules even for an issuer with no eligible annual statement.
function interimReceipts(row,cutoff) {
  const tags=statementTags();
  const date=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s);
  const days=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000;
  const validAcc=a=>typeof a==="string" && /^\d{10}-\d\d-\d{6}$/.test(a) && +a.slice(0,10)>0 && +a.slice(-6)>0;
  const issuer=id=>(typeof id==="string" || Number.isSafeInteger(id)) &&
    /^\d{1,10}$/.test(id) && Number(id)===Number(row.cik);
  const identity=x=>(x.cik===undefined || issuer(x.cik)) &&
    (x.ticker===undefined || x.ticker===row.ticker) &&
    (x.symbol===undefined || x.symbol===row.ticker) &&
    (x.exchange===undefined || x.exchange===row.exchange);
  const q=row.quarterly_filing;
  if (!issuer(row.cik) || Number(row.cik)<=0 || !date(cutoff) ||
      q?.status!=="available" || !["10-Q","10-Q/A"].includes(q.form) ||
      !date(q.period_end) || !date(q.filed) || q.filed<q.period_end || q.filed>=cutoff ||
      !validAcc(q.accession) || !Array.isArray(q.facts) || !identity(q)) return null;
  const end=q.period_end;
  const quarterURL=a=>"https://www.sec.gov/Archives/edgar/data/"+Number(row.cik)+"/"+a.replaceAll("-","")+"/"+a+"-index.htm";
  const index=quarterURL(q.accession);
  if (q.source_url!=null && ![index,index+"l"].includes(q.source_url)) return null;
  if (q.end!==undefined && q.end!==end || q.currency!==undefined && q.currency!=="USD" ||
      q.unit!==undefined && q.unit!=="USD") return null;
  const compatible=x=>identity(x) && (x.form==null || x.form===q.form) &&
    (x.taxonomy==null || x.taxonomy==="us-gaap") && (x.currency==null || x.currency==="USD");
  const shareTags={shares_outstanding:"EntityCommonStockSharesOutstanding",
    diluted_weighted_average_shares:"WeightedAverageNumberOfDilutedSharesOutstanding",
    basic_weighted_average_shares:"WeightedAverageNumberOfSharesOutstandingBasic"};
  const balance=new Set(["cash","debt_current","debt_noncurrent","assets","liabilities",
    "current_assets","current_liabilities","property_plant_equipment","retained_earnings","equity"]);
  // A duplicate is never resolved by array order, including duplicates of
  // a current line in the non-comparable observations.
  const rows=new Map(), current=new Set(q.facts), other=Array.isArray(q.other_observations)?q.other_observations:[];
  for (const item of [...q.facts,...other]) {
    if (!item || typeof item.key!=="string" ||
        !["point_in_time","three_months","year_to_date"].includes(item.basis)) continue;
    const id=item.key+"/"+item.basis;
    rows.set(id,rows.has(id)?null:item);
  }
  const facts=(key,basis,reviewOnly=false)=>{
    if (typeof key!=="string" || typeof basis!=="string") return null;
    const x=rows.get(key+"/"+basis);
    if (!x || (!reviewOnly && !current.has(x))) return null;
    if (x.accession!==q.accession || x.filed!==q.filed || !identity(x) ||
        (x.form!=null && x.form!==q.form) || (x.period_end!=null && x.period_end!==end) ||
        (x.source_url!=null && ![index,index+"l"].includes(x.source_url)) ||
        !Number.isFinite(x.value)) return null;
    if (Object.hasOwn(shareTags,key)) {
      if (x.unit!=="shares" || x.tag!==shareTags[key] || !Number.isSafeInteger(x.value) ||
          x.value<=0 || x.currency!=null) return null;
      if (key==="shares_outstanding") {
        return basis==="point_in_time" && x.start==null && date(x.end) && x.end>=end &&
          x.end<=q.filed && (x.taxonomy==null || x.taxonomy==="dei")?x:null;
      }
      if (x.taxonomy!=null && x.taxonomy!=="us-gaap") return null;
    } else if (!Object.hasOwn(tags,key) || !tags[key].includes(x.tag) ||
               x.unit!=="USD" || !compatible(x)) return null;
    if (balance.has(key)) {
      if (basis!=="point_in_time" || x.start!=null || !date(x.end)) return null;
      return (reviewOnly?x.end<end:x.end===end)?x:null;
    }
    if (x.end!==end || !date(x.start)) return null;
    const length=days(end,x.start)+1;
    const regular=basis==="three_months" && length>=75 && length<=105 ||
      basis==="year_to_date" && (length>=165 && length<=205 || length>=255 && length<=285);
    if (!reviewOnly) return regular?x:null;
    return !regular && (basis==="three_months" && length>=66 && length<=106 ||
      basis==="year_to_date" && length>=107 && length<=311)?x:null;
  };
  return {tags,date,days,validAcc,issuer,q,end,quarterURL,compatible,facts,other};
}

function modelFiling(row) {
  if (typeof report==="undefined") return null;
  const input=interimReceipts(row,report.as_of);
  if (!input || (!input.q.cik && !input.q.source_url)) return null;
  const {q,facts,quarterURL,other}=input;
  const current=q.facts.filter(x=>x && facts(x.key,x.basis)===x);
  const excluded=Array.isArray(q.excluded_facts)?q.excluded_facts.length:0;
  const observations=[...q.facts,...other].filter(x=>x && x.key!=="shares_outstanding" &&
    facts(x.key,x.basis,true)===x);
  return {...q,source_url:q.source_url || quarterURL(q.accession),facts:current,
    other_observations:observations,excluded_count:excluded+q.facts.length+other.length-current.length-observations.length};
}

// The legal registrant survives a reverse merger. Its old annual statement
// can describe a different business from both columns of the next 10-Q.
// Keep this review tied to the affected periods and publication dates.
function trailingEntityChange(row,annualEnd,end,cutoff) {
  if (Number(row.cik)!==1785424 || annualEnd!=="2025-12-31" || end!=="2026-09-30") return null;
  const q=row.quarterly_filing;
  const withheld={reason:"unverified_trailing_scope"};
  if (!(cutoff>"2026-11-13") || q?.period_end!==end || q.filed!=="2026-11-13" ||
      q.accession!=="0001785424-26-000009" || q.form!=="10-Q" || q.status!=="available") return withheld;
  return {reason:"accounting_acquirer_changed",
    note:"Trailing figures withheld. FY 2025 covers pre-merger Katapult. CCFI was the accounting acquirer. The 10-Q uses CCFI history before August 11, 2026 and the combined business from that date. Its prior-year column cannot be subtracted from Katapult’s annual figures.",
    sources:[
      {label:"Katapult 10-K",filed:"2026-03-11",accession:"0001628280-26-016661",
       url:"https://www.sec.gov/Archives/edgar/data/1785424/000162828026016661/kplt-20251231.htm"},
      {label:"10-Q · Reverse Merger and Basis of Presentation",filed:"2026-11-13",accession:"0001785424-26-000009",
       url:"https://www.sec.gov/Archives/edgar/data/1785424/000178542426000009/kplt-20260930.htm"}
    ]};
}

// Trulieve changed the scope of its payment line. The two prior-year
// purchases add up exactly to each broader 2026 comparative. Never infer
// the current PP&E portion or rebuild the missing annual base.
function trailingPaymentChange(row,annualEnd,end,cutoff) {
  if (Number(row.cik)!==1754195 || annualEnd!=="2025-12-31") return null;
  // Months, 2025 and 2026 SEC accessions and dates, equipment, software,
  // broader comparative payment and current/prior CFO in USD thousands.
  const table=[
    ["03-31","0001754195-25-000037","2025-05-07","0001754195-26-000032","2026-05-07",16883,3912,20795,55706,51129],
    ["06-30","0001754195-25-000053","2025-08-06","0001754195-26-000069","2026-08-07",28453,8355,36808,108847,137224],
    ["09-30","0001754195-25-000067","2025-11-05","0001754195-26-000089","2026-11-05",40782,12626,53408,183268,213605]
  ];
  const entry=table.find(([md])=>"2026-"+md===end);
  if (!entry) return null;
  const [md,older,oldDay,acc,filed,equipment,software,total,current,prior]=entry;
  const q=row.quarterly_filing;
  if (q?.period_end!==end || !(filed<cutoff) || q.filed!==filed || q.accession!==acc ||
      q.form!=="10-Q" || q.status!=="available" || equipment+software!==total)
    return {paymentOnly:true,reason:"unverified_payment_scope"};
  function source(label,accession,filed,period) {
    const url="https://www.sec.gov/Archives/edgar/data/1754195/"+accession.replaceAll("-","")+
      "/tcnnf-"+period.replaceAll("-","")+".htm";
    return {label,accession,filed,url};
  }
  const amount=x=>x.toLocaleString("en-US");
  return {paymentOnly:true,reason:"changed_payment_scope",current:current*1000,prior:prior*1000,
    note:"Trailing PP&E payments and free cash flow withheld. Trulieve’s 2025 10-K separates equipment and software. "+
      "For the period through 2025-"+md+", the original 10-Q lists "+amount(equipment)+" for equipment and "+
      amount(software)+" for software. The later 10-Q reports their sum, "+amount(total)+
      ", as capital expenditures (USD thousands). It does not split the current payment."+
      (md==="03-31"?"":" Trulieve deconsolidated Harvest on June 3, 2026. Reported totals span that change and cannot measure like-for-like growth."),
    sources:[source("2025 interim payments",older,oldDay,"2025-"+md),
      source("Annual cash flows","0001754195-26-000019","2026-02-26",annualEnd),
      source("Interim cash flows",acc,filed,end)]};
}

function trailingStatementScope(row,annualEnd,end,cutoff) {
  return trailingEntityChange(row,annualEnd,end,cutoff) || trailingPaymentChange(row,annualEnd,end,cutoff);
}

// The independent operating cash column can survive a payment-only
// exclusion. A fresh pair of complete facts or a checked, amount-bearing
// publication is required. The reviewed amounts can only validate a claim.
function reviewedOperatingCash(row,scope,annual,now,flow,input) {
  if (scope?.reason!=="changed_payment_scope") return null;
  const {q,issuer,quarterURL}=input, t=row.trailing;
  const end=q.period_end, priorEnd="2025"+end.slice(4), [,fy]=scope.sources;
  if (annual?.value!==272821e3 || annual.accession!==fy.accession || annual.filed!==fy.filed ||
      (annual.form!==undefined && annual.form!=="10-K") || (annual.start && annual.start!=="2025-01-01") ||
      now?.value!==scope.current || now.start!=="2026-01-01" || (!q.cik && !q.source_url)) return null;
  const value=annual.value+now.value-scope.prior;
  if (q.comparative_facts!==undefined && (!flow || flow.prior.end!==priorEnd ||
      flow.prior.value!==scope.prior || flow.value!==value)) return null;
  if (!t || t.period_end!==end) return flow?value:null;
  if (t.annual_end!=="2025-12-31" || t.comparable_end!==priorEnd || t.operating_cash!==value ||
      t.status!=="available" && !(t.status==="unavailable" && t.reason===scope.reason)) return null;
  const url=quarterURL(q.accession);
  const identity=x=>(x.cik===undefined || issuer(x.cik)) &&
    (x.ticker===undefined || x.ticker===row.ticker) && (x.symbol===undefined || x.symbol===row.ticker) &&
    (x.exchange===undefined || x.exchange===row.exchange) &&
    (x.currency===undefined || x.currency==="USD") && (x.unit===undefined || x.unit==="USD") &&
    (x.taxonomy===undefined || x.taxonomy==="us-gaap") && (x.form===undefined || x.form===q.form) &&
    (x.source_url===undefined || [url,url+"l"].includes(x.source_url));
  if (!identity(t) || t.end!==undefined && t.end!==end ||
      t.filed!==undefined && t.filed!==q.filed || t.accession!==undefined && t.accession!==q.accession) return null;
  for (const [role,start,through] of [["current","2026-01-01",end],["prior","2025-01-01",priorEnd]]) {
    const list=t.evidence?.[role];
    if (!Array.isArray(list)) return null;
    const matches=list.filter(x=>x?.tag===now.tag || x?.key==="operating_cash");
    const x=matches[0];
    if (matches.length!==1 || !identity(x) || x.tag!==now.tag ||
        x.accession!==q.accession || x.filed!==q.filed ||
        x.key!==undefined && x.key!=="operating_cash" || x.basis!==undefined && x.basis!==now.basis ||
        x.start!==undefined && x.start!==start || x.end!==undefined && x.end!==through ||
        x.period_end!==undefined && x.period_end!==through ||
        x.value!==undefined && x.value!==scope[role]) return null;
  }
  return value;
}

function trailingScopeNote(scope,operatingCash) {
  const note=valElement("p",scope.note,"val-note");
  note.style.overflowWrap="anywhere";
  if (Number.isFinite(operatingCash))
    note.append(document.createElement("br"),"Trailing operating cash · "+operatingCash.toLocaleString("en-US")+" USD");
  for (const source of scope.sources) {
    const a=valElement("a",source.label+" · filed "+source.filed+" · "+source.accession+" ↗");
    a.href=source.url;a.target="_blank";a.rel="noopener noreferrer";
    note.append(document.createElement("br"),a);
  }
  return note;
}

// The legacy SEC archive publishes net interim FCF but omits the prior
// component amounts. Check the actual USD cash and payment columns of
// these reviewed editions, never fill an absent input from this table.
// Sources, units and dates are in docs/TRAILING_STATEMENT_SCOPE.md.
function reviewedTrailingCash(row,annualEnd,end) {
  if (end!=="2026-09-30" || !(row.history_path || row.quarterly_filing?.primary_document ||
      typeof report!=="undefined" && report?.financial_history_root)) return null;
  if (Number(row.cik)===789019 && annualEnd==="2026-06-30")
    return {fy:"0001193125-26-323660",fyFiled:"2026-07-29",start:"2025-07-01",
      q:"0001193125-26-436133",filed:"2026-10-28",priorEnd:"2025-09-30",
      annual:[182935e6,115948e6],current:[58000e6,39367e6],prior:[45057e6,19394e6]};
  if (Number(row.cik)===66740 && annualEnd==="2025-12-31")
    return {fy:"0000066740-26-000014",fyFiled:"2026-02-03",start:"2025-01-01",
      q:"0000066740-26-000311",filed:"2026-10-20",priorEnd:"2025-09-30",
      annual:[2306e6,910e6],current:[2046e6,704e6],prior:[723e6,662e6]};
  if (Number(row.cik)===914475 && annualEnd==="2025-12-31")
    return {fy:"0000914475-26-000007",fyFiled:"2026-02-11",start:"2025-01-01",
      q:"0000914475-26-000054",filed:"2026-11-02",priorEnd:"2025-09-30",
      annual:[782.7e6,34e6],current:[677.4e6,28.5e6],prior:[394.3e6,36.4e6]};
  return null;
}

function reviewedCashMatches(review,q,pair,current,prior,end) {
  return q.accession===review.q && q.filed===review.filed && q.form==="10-Q" &&
    end===review.priorEnd && pair.every(({annual},i)=>annual &&
      annual.accession===review.fy && annual.filed===review.fyFiled &&
      (!annual.form || annual.form==="10-K") && (!annual.start || annual.start===review.start) &&
      annual.value===review.annual[i] && current[i]?.value===review.current[i] &&
      prior[i]===review.prior[i]);
}

function trailingDuration(days) {
  return days>=75 && days<=105?1:days>=165 && days<=205?2:days>=255 && days<=285?3:0;
}

// Paired cash-flow receipts may predate the quarterly index. An attached
// amount, duration or issuer is evidence, even when the net FCF still adds up.
function trailingCashClaims(row,cutoff,pair,current,year) {
  const t=row.trailing, q=current?row.quarterly_filing:null;
  const day=d=>typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  const days=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000;
  const keys=["operating_cash","capex"], tags=statementTags();
  const owner=id=>(typeof id==="string" || Number.isSafeInteger(id)) &&
    /^\d{1,10}$/.test(id) && Number(id)>0 && Number(id)===Number(row.cik);
  const identity=x=>(x.cik===undefined || owner(x.cik)) &&
    (x.ticker===undefined || x.ticker===row.ticker) &&
    (x.symbol===undefined || x.symbol===row.ticker) &&
    (x.exchange===undefined || x.exchange===row.exchange) &&
    (x.taxonomy===undefined || x.taxonomy==="us-gaap") &&
    (x.currency===undefined || x.currency==="USD") && (x.unit===undefined || x.unit==="USD");
  if (!owner(row.cik) || !day(t?.period_end) || !day(t.comparable_end) || !day(t.annual_end) ||
      !(t.comparable_end<t.annual_end && t.annual_end<t.period_end) || !identity(t) ||
      days(t.period_end,t.comparable_end)<350 || days(t.period_end,t.comparable_end)>380 ||
      (cutoff!=null && !day(cutoff)) ||
      ![t.operating_cash,t.capex,t.current_ytd_fcf,t.prior_ytd_fcf,t.free_cash_flow].every(Number.isFinite) ||
      statementFCF(t.operating_cash,t.capex)!==t.free_cash_flow) return null;
  const fy=pair?pair.map(x=>x.annual.value):keys.map(k=>row.metrics?.[k]);
  const annual=statementFCF(...fy);
  if (annual===null || annual+t.current_ytd_fcf-t.prior_ytd_fcf!==t.free_cash_flow ||
      (!pair && (t.annual_end!==row.period_end || row.metrics?.free_cash_flow!==annual))) return null;
  const values={}, links=[], source=t.evidence?.current?.[0];
  const start=year.lines.find(x=>keys.includes(x.key) && x.start)?.start;
  const duration=days(t.period_end,t.annual_end);
  const span=trailingDuration(duration),basis=span===1?"three_months":"year_to_date";
  if (!span || !source || t.filed!==undefined && t.filed!==source.filed ||
      t.accession!==undefined && t.accession!==source.accession ||
      t.end!==undefined && t.end!==t.period_end) return null;
  for (const role of ["current","prior"]) {
    const now=role==="current", end=now?t.period_end:t.comparable_end;
    const sources=t.evidence?.[role], amounts=values[role]=[];
    if (!Array.isArray(sources) || sources.length!==2 ||
        new Set(sources.map(x=>x?.start).filter(x=>x!==undefined)).size>1) return null;
    for (const [i,x] of sources.entries()) {
      const key=keys[i];
      if (x?.tag!==tags[key][0] || !identity(x) || typeof x.accession!=="string" ||
          !/^\d{10}-\d\d-\d{6}$/.test(x.accession) || !Number(x.accession.slice(0,10)) ||
          !Number(x.accession.slice(-6)) || !day(x.filed) || x.filed<end ||
          (cutoff && x.filed>=cutoff) || x.filed!==sources[0].filed ||
          x.accession!==sources[0].accession || x.filed>source.filed ||
          (x.accession===source.accession && x.filed!==source.filed) ||
          (now && q && (x.filed!==q.filed || x.accession!==q.accession)) ||
          keys.some((k,j)=>x.accession===(pair?pair[j].annual.accession:row.evidence?.[k]?.accession)) ||
          x.key!==undefined && x.key!==key || x.basis!==undefined && x.basis!==basis ||
          x.end!==undefined && x.end!==end || x.period_end!==undefined && x.period_end!==end ||
          x.form!==undefined && (q && x.accession===q.accession?x.form!==q.form:!["10-Q","10-Q/A"].includes(x.form)) ||
          x.start!==undefined && (!day(x.start) || trailingDuration(days(end,x.start)+1)!==span ||
            Math.abs(days(end,x.start)+1-duration)>7 ||
            (now?days(x.start,t.annual_end)!==1:
              start && x.start!==start || year?.prior && days(x.start,year.prior)!==1))) return null;
      const url="https://www.sec.gov/Archives/edgar/data/"+Number(row.cik)+"/"+x.accession.replaceAll("-","")+"/"+x.accession+"-index.htm";
      if (x.source_url!==undefined && ![url,url+"l"].includes(x.source_url) ||
          now && t.source_url!==undefined && ![url,url+"l"].includes(t.source_url)) return null;
      const value=current?(now?current[i].value:fy[i]+current[i].value-t[key]):x.value;
      if ((x.value!==undefined && (!Number.isFinite(x.value) || value!==x.value)) ||
          (value!==undefined && (!Number.isFinite(value) || i===1 && value<0))) return null;
      amounts.push(value);
      links.push({role,key,filed:x.filed,accession:x.accession,url});
    }
    // An isolated amount on a legacy packet without its quarter has no
    // independent counterpart. Preserve only the original unbound pair or
    // complete, reconcilable receipts.
    if (amounts.some(x=>x!==undefined) && statementFCF(...amounts)!==t[role+"_ytd_fcf"]) return null;
  }
  if (!current && values.current.concat(values.prior).some(x=>x!==undefined) &&
      keys.some((key,i)=>fy[i]+values.current[i]-values.prior[i]!==t[key])) return null;
  return {annual,current:t.current_ytd_fcf,prior:t.prior_ytd_fcf,comparable:t.comparable_end,
    cash:t.operating_cash,capex:t.capex,fcf:t.free_cash_flow,links,values};
}

function periodBridge(row,cutoff) {
  const year=annualReceipts(row,cutoff)[0], input=interimReceipts(row,cutoff);
  if (!year || !input) throw Error("Matching annual and interim filing records unavailable before this cutoff.");
  const {tags,date,days,issuer,q,end,quarterURL,compatible,facts}=input;
  const gap=days(year.period,end);
  const lines=year.lines.map(line=>{
    const balance=line.section==="Balance", key=line.key;
    const interim=facts(key,balance?"point_in_time":"three_months");
    const ytd=balance?null:facts(key,"year_to_date");
    const annual=tags[key]?.includes(line.tag)?line:null;
    // Fiscal boundaries come from consecutive annual period ends. A residual
    // quarter is never a balance-sheet change or a separately filed amount.
    const coherent=annual && ytd && year.prior && gap>=75 && gap<=105 &&
      days(ytd.start,year.prior)===1 && days(end,ytd.start)+1>=255 &&
      (annual.start==null || annual.start===ytd.start) &&
      annual.tag===ytd.tag && annual.filed>=q.filed && annual.accession!==q.accession;
    const residual=coherent?annual.value-ytd.value:null;
    return {key,section:line.section,annual,interim,ytd,
      derived:Number.isFinite(residual) && !(key==="capex" && (residual<0 || ytd.value<0 || annual.value<0))?residual:null};
  });
  const t=row.trailing;
  const scope=trailingStatementScope(row,year.period,end,cutoff);
  const review=reviewedTrailingCash(row,year.period,end);
  const keys=["operating_cash","capex"];
  const pair=keys.map(key=>lines.find(x=>x.key===key));
  const current=pair.map(x=>gap>=-105?x.interim:x.ytd);
  // Older SEC extracts identify the issuer through the canonical 10-Q
  // URL. Bare, unaffiliated arithmetic fixtures do not represent a report.
  const identified=issuer(q.cik) || !!q.source_url ||
    (!row.history_path && (typeof report==="undefined" || !report?.sec_issuers));
  function trailing() {
    if (scope || !identified || t?.status!=="available" || t.period_end!==end ||
        t.annual_end!==year.period || gap>=0 || !sameAnnualFiling(...pair.map(x=>x.annual)) ||
        pair.some(x=>x.annual.filed>q.filed || x.annual.accession===q.accession ||
          year.prior && !adjacentFiscalStart(x.annual,year.prior)) ||
        !current.every(x=>x && days(x.start,year.period)===1)) return null;
    const result=trailingCashClaims(row,cutoff,pair,current,year);
    if (!result) return null;
    if (review && (!reviewedCashMatches(review,q,pair,current,result.values.prior,t.comparable_end) ||
        t.evidence.prior.some(x=>x.accession!==review.q || x.start!==undefined && x.start!==review.start))) return null;
    return result;
  }
  // A full fiscal year needs no synthetic fourth quarter. For an interim year
  // the two year-to-date amounts must come from this exact same submission.
  function trailingStatements() {
    const annualOnly=gap>=0;
    const original=Array.isArray(row.history)?row.history.find(h=>h.period_end===year.period):row;
    if (!original || (original.cik!=null && !issuer(original.cik))) return [];
    const result=[];
    const duration=trailingDuration(-gap);
    const comparison=q.comparative_facts;
    if (!annualOnly && (!duration || !Array.isArray(comparison) || !issuer(q.cik))) return [];
    const next=day=>new Date(Date.parse(day)+86400000).toISOString().slice(0,10);
    for (const {key,section,annual,interim,ytd} of lines) {
      if (!annual || section==="Balance" || !annual.comparable || (key==="capex" && annual.value<0)) continue;
      const supplied=original.period_starts?.[key];
      if (supplied!=null && annual.start!=null && supplied!==annual.start) continue;
      const start=supplied??annual.start;
      if (!date(start) || days(year.period,start)+1<350 || days(year.period,start)+1>380 ||
          year.prior && days(start,year.prior)!==1) continue;
      const fy={...annual,start,end:year.period};
      if (annualOnly) {
        result.push({key,annual:fy,value:fy.value,start,end:year.period});
        continue;
      }
      const current=duration===1?interim:ytd;
      if (!current || current.tag!==fy.tag || fy.accession===q.accession || fy.filed>q.filed ||
          days(current.start,year.period)!==1 || trailingDuration(days(end,current.start)+1)!==duration) continue;
      const matches=comparison.filter(f=>f?.key===key && f.basis===current.basis);
      if (matches.length!==1) continue;
      const prior=matches[0];
      if (prior.tag!==current.tag || prior.unit!=="USD" || prior.taxonomy!=="us-gaap" ||
          prior.form!==q.form || !issuer(prior.cik) || !compatible(prior) ||
          prior.accession!==q.accession || prior.filed!==q.filed || !Number.isFinite(prior.value) ||
          prior.source_url!==undefined && ![quarterURL(q.accession),quarterURL(q.accession)+"l"].includes(prior.source_url) ||
          prior.period_end!==undefined && prior.period_end!==prior.end ||
          prior.start!==start || !date(prior.end) || prior.end>=year.period ||
          days(end,prior.end)<350 || days(end,prior.end)>380 ||
          trailingDuration(days(prior.end,start)+1)!==duration ||
          Math.abs(days(prior.end,start)-days(end,current.start))>7) continue;
      const value=fy.value+current.value-prior.value;
      if (!Number.isFinite(value) || (key==="capex" && Math.min(current.value,prior.value,value)<0)) continue;
      const url=quarterURL(q.accession);
      result.push({key,annual:fy,current:{...current,url},prior:{...prior,url},
        start:next(prior.end),end,value});
    }
    return result;
  }
  const flows=!scope?trailingStatements():scope.paymentOnly?
    trailingStatements().filter(f=>f.key!=="capex"):[];
  const cash=flows.find(x=>x.key==="operating_cash"),payment=flows.find(x=>x.key==="capex");
  const operatingCash=reviewedOperatingCash(row,scope,pair[0].annual,current[0],cash,input);
  const comparable=cash && payment && cash.start===payment.start && cash.end===payment.end &&
    sameAnnualFiling(cash.annual,payment.annual);
  const derivedFCF=comparable?statementFCF(cash.value,payment.value):null;
  const published=trailing();
  // An explicit comparative packet must reconcile each matching component,
  // end date and source. Do not let the statement tab reconstruct a disputed
  // net from otherwise plausible figures after the intake guard runs.
  const samePeriod=gap<0 && t?.period_end===end;
  const conflictingClaim=samePeriod && (!published && t.status==="available" ||
    ["incompatible_trailing_cash","incompatible_annual_cash","conflicting_filing_dates",
      "incompatible_cash_receipts","negative_annual_payment","accounting_acquirer_changed"].includes(t.reason));
  const breakdown=published && q.comparative_facts!==undefined &&
    (!Array.isArray(q.comparative_facts) || keys.some((key,i)=>{
      const prior=t.evidence.prior[i];
      if (prior.accession!==q.accession && !q.comparative_facts.some(x=>x?.key===key)) return false;
      const flow=i===0?cash:payment;
      return !flow || flow.value!==t[key] || flow.prior.end!==t.comparable_end ||
        flow.prior.value!==published.values.prior[i] || flow.prior.accession!==prior.accession;
    }));
  const disputedReview=review && (cash || payment) &&
    (!comparable || !reviewedCashMatches(review,q,pair,current,[cash.prior.value,payment.prior.value],cash.prior.end));
  const conflict=!scope && !!(year.fcfConflict || conflictingClaim || breakdown || disputedReview);
  // Inferred components are reconciliation checks, never filed amounts.
  const {values:checked,...summary}=published||{};
  const retained=flows.filter(f=>!(conflict && keys.includes(f.key)) &&
    !(scope?.paymentOnly && f.key==="operating_cash" && operatingCash===null));
  return {year:year.period,end,filed:q.filed,url:quarterURL(q.accession),accession:q.accession,lines,scope,operatingCash,
    ttm:conflict || !published?null:summary,flows:retained,
    derivedFCF:conflict?null:derivedFCF,conflict};
}

function mountPeriodBridge(root,row,cutoff) {
  const panel=valElement("details",undefined,"val-body"), host=valElement("div");
  panel.id="period-bridge";
  panel.append(valElement("summary","Quarter, fiscal year and trailing cash flow"),host);
  root.append(panel);
  panel.ontoggle=()=>{
    host.replaceChildren();
    if (!panel.open) return;
    let b;
    try { b=periodBridge(row,cutoff); } catch(e) { host.append(valElement("p",e.message)); return; }
    function link(source) {
      if (!source) return null;
      const a=valElement("a",source.accession);
      a.href=source.url;a.rel="noopener noreferrer";a.target="_blank";
      return a;
    }
    const fmt=x=>Number.isFinite(x)?x.toLocaleString("en-US",{maximumFractionDigits:2}):"—";
    function amounts(headers,values,start,end) {
      const wrap=terminalTable(headers,values);
      for (const tr of wrap.querySelectorAll("tr")) {
        for (let i=start;i<=end;i++) {
          const style=tr.cells[i].style;
          style.textAlign="right";
          style.fontVariantNumeric="tabular-nums";
          style.whiteSpace="nowrap";
        }
      }
      for (const a of wrap.querySelectorAll("a")) a.style.whiteSpace="nowrap";
      return wrap;
    }
    const intro=valElement("p",row.ticker+" · USD · FY "+b.year+" · Interim "+b.end+" · Filed "+b.filed+" · ","val-note");
    intro.append(link(b)," · SEC filings before "+cutoff);
    const view=valElement("select"), body=valElement("div");
    view.setAttribute("aria-label","Period comparison");
    for (const [id,title] of [["Income","Income"],["Balance","Balance sheet"],["Cash","Cash flow"],["TTM","Trailing cash flow"],["Flows","Trailing statements"]])
      view.add(new Option(title,id));
    host.append(intro,view,body);
    function draw() {
      body.replaceChildren();
      if (b.scope?.note) {
        body.append(trailingScopeNote(b.scope,b.operatingCash));
        if (view.value==="TTM" || view.value==="Flows" && !b.flows.length) return;
      }
      if (view.value==="Flows") {
        if (!b.flows.length) {
          body.append(valElement("p","No compatible fiscal and comparative receipts for trailing statements."));
          return;
        }
        const annualOnly=b.year>=b.end;
        const heading=annualOnly?"The latest full fiscal year is the trailing period.":
          "Trailing amount = fiscal year + current fiscal YTD − comparable prior fiscal YTD.";
        body.append(valElement("p",heading+" Dated USD flows only. Balances and unmatched lines are omitted.","val-note"));
        const rows=b.flows.map(x=>{
          const source=valElement("details");
          source.append(valElement("summary","Receipts"));
          for (const [title,item] of [["FY",x.annual],["Current",x.current],["Prior",x.prior]]) {
            if (!item) continue;
            const evidence=valElement("p",title+" · "+item.tag+" · "+item.start+" to "+item.end+" · filed "+item.filed+" · ");
            evidence.style.overflowWrap="anywhere";
            evidence.append(link(item));
            source.append(evidence);
          }
          return [x.key.replaceAll("_"," "),x.start,x.end,fmt(x.annual.value),
            ...annualOnly?[]:[fmt(x.current.value),fmt(x.prior.value)],fmt(x.value),source];
        });
        body.append(amounts(["Line","From","Through","FY",...annualOnly?[]:["Current YTD","Prior YTD"],
            "Trailing USD","Evidence"],rows,3,annualOnly?4:6));
        if (b.conflict)
          body.append(valElement("p","Trailing cash-flow sources disagree. Reconcile the receipts before using FCF.","val-alert"));
        else if (b.derivedFCF!=null)
          body.append(valElement("p","Trailing free cash flow · "+fmt(b.derivedFCF)+" USD · operating cash less PP&E payments.","val-note"));
        return;
      }
      if (view.value==="TTM") {
        const t=b.ttm;
        if (!t) {
          body.append(valElement("p",b.conflict?"Trailing cash-flow sources disagree. Review the trailing statements.":
            "No reconciled trailing cash flow for this interim period."));
          return;
        }
        body.append(amounts(["FY FCF","Current YTD FCF","Prior YTD FCF","TTM operating cash","TTM capex","TTM FCF"],
          [[t.annual,t.current,t.prior,t.cash,t.capex,t.fcf].map(fmt)],0,5),
          valElement("p","FY + current YTD − comparable YTD through "+t.comparable+
            ". This must also equal trailing operating cash less capex. See Cash flow for FY sources.","val-note"),
          terminalTable(["Input","Line","Filed","SEC index"],t.links.map(s=>[s.role,s.key,s.filed,link(s)])));
        return;
      }
      const balance=view.value==="Balance";
      function evidence(x) {
        if (!x.interim && !x.ytd && !x.annual) return null;
        const info=valElement("details");
        info.append(valElement("summary","Sources"));
        for (const [name,item] of [["FY",x.annual],["Interim",x.interim],["YTD",x.ytd]]) {
          if (!item) continue;
          const text=valElement("div",name+" · "+item.tag+(item.start?" · "+item.start+" to "+item.end:""));
          text.style.overflowWrap="anywhere";
          info.append(text);
        }
        return info;
      }
      const rows=b.lines.filter(x=>x.section===view.value).map(x=>[
        x.key.replaceAll("_"," "),fmt(x.annual?.value),fmt(x.interim?.value),
        ...balance?[]:[fmt(x.ytd?.value),fmt(x.derived)],
        x.annual?.filed,link(x.annual),evidence(x)]);
      body.append(amounts(["Line","FY",balance?"Interim balance":"3 months",
        ...balance?[]:["Filed YTD","Derived Q4"],"FY filed","FY index","US-GAAP"],rows,1,balance?2:4),
        valElement("p",balance?"Balances are observations at the two dates. No subtraction.":
          "Derived Q4 = annual less matching nine-month YTD. This residual can include annual revisions. A dash indicates missing or incompatible evidence.","val-note"));
    }
    view.onchange=draw;
    draw();
  };
}
