// Published levels and rates share an observation month, not a release vintage.
// Never turn a snapshot receipt into a historical revision or backtest input.
const publicLaborMeasures=[
  ["openings","Job openings","JO"],["hires","Hires","HI"],["separations","Total separations","TS"],
  ["quits","Quits","QU"],["layoffs","Layoffs and discharges","LD"],["otherSeparations","Other separations","OS"]
];

function publicLaborSnapshot(series,checked) {
  const month=new Date(checked).toISOString().slice(0,7);
  const byKey=new Map(), periods=new Set();
  for (const [key] of publicLaborMeasures) for (const field of [key,key+"Rate"]) {
    const rows=series[field];
    if (!Array.isArray(rows) || !rows.length || rows.length>6 || !rows.every((r,i)=>
      Array.isArray(r) && r.length===2 && typeof r[0]==="string" && /^20\d\d-(?:0[1-9]|1[012])$/.test(r[0]) &&
      r[0]<month && (!i || rows[i-1][0]<r[0]) && Number.isFinite(r[1]) && r[1]>=0 && r[1]<=1e12 &&
      (field!=="openingsRate" || r[1]<=100))) continue;
    byKey.set(field,new Map(rows));
    for (const [date] of rows) periods.add(date);
  }
  return {byKey,months:[...periods].sort().reverse()};
}

function showPublicLabor(panel,series,checked,stamp) {
  const {byKey,months}=publicLaborSnapshot(series,checked);
  panel.replaceChildren();
  const selector=tn("select"), result=tn("div");
  selector.setAttribute("aria-label","Published JOLTS month");
  panel.append(tn("summary","US job openings and turnover · "+(months[0]||"no observations")));
  if (!months.length) {
    panel.append(tn("p","No eligible BLS job turnover observations in this snapshot."));
    return;
  }
  for (const date of months) selector.add(new Option(date,date));
  const levelFormat=new Intl.NumberFormat("en-US",{maximumFractionDigits:3});
  const rateFormat=new Intl.NumberFormat("en-US",{minimumFractionDigits:1,maximumFractionDigits:3});
  function render() {
    const date=selector.value;
    const preceding=new Date(date+"-01T00:00:00Z");
    preceding.setUTCMonth(preceding.getUTCMonth()-1);
    const previous=preceding.toISOString().slice(0,7);
    let count=0;
    const rows=publicLaborMeasures.map(([key,name,code])=>{
      const line=[name];
      for (const [field,suffix,fmt] of [[key,"L",levelFormat],[key+"Rate","R",rateFormat]]) {
        const values=byKey.get(field);
        const now=values?.get(date), prior=values?.get(previous);
        const available=now!==undefined;
        if (available) count++;
        const change=available && prior!==undefined ? +(now-prior).toFixed(6) : null;
        line.push(available?fmt.format(now):"Unavailable",
          change===null?"—":(change>0?"+":"")+fmt.format(change),
          connectedLink(code+suffix+" ↗","https://data.bls.gov/timeseries/JTS000000000000000"+code+suffix));
      }
      return line;
    });
    result.replaceChildren(tn("p",count+" of 12 fields · "+date+" vs "+previous+
      " · BLS total nonfarm, seasonally adjusted · checked "+stamp,"val-note"),
      terminalTable(["Measure","Level (000s)","Δ (000s)","BLS","Rate (%)","Δ (pp)","BLS"],rows),
      tn("p","Openings are a last-business-day stock. Other levels are monthly flows. Changes require both months. Rates are published by BLS. This snapshot cannot establish revisions.","val-note"));
  }
  selector.onchange=render;
  panel.append(selector,result);
  render();
}

// Current public releases are separate from historical equity screens.
// Keep each published observation on its actual date, including unmatched dates.
const dailyRateKeys=["t3m","t2y","t10y","t30y","fedFunds"];
const dailyEnergyKeys=["wti","brent","gas"];

// H.15 yields and DFF are quoted in hundredths of a percentage point.
// Use the same signed reference-rate range as publicBankCredit. The three
// EIA spot assessments are dollars and cents, including negative settlements.
function dailySeriesIssue(key,rows,through) {
  if (!Array.isArray(rows) || !rows.length || rows.length>6) return "Expected one to six daily observations.";
  const rate=dailyRateKeys.includes(key);
  let previous="";
  for (const row of rows) {
    if (!Array.isArray(row) || row.length!==2 || !Number.isFinite(row[1])) return "Invalid daily observation.";
    const [day,value]=row;
    if (typeof day!=="string" || !/^20\d\d-\d\d-\d\d$/.test(day) || day>through || day<=previous ||
        !Number.isFinite(Date.parse(day)) || !new Date(day).toISOString().startsWith(day))
      return "Check observation dates, order and the receipt date.";
    if (rate && Math.abs(value)>100) return "Outside the supported range of −100% to 100%.";
    if (!rate && Math.abs(value)>1e12) return "Outside the supported price range.";
    if (Math.round(value*100)/100!==value)
      return rate?"Rate has fractions of a basis point.":"Price has fractions of a cent.";
    previous=day;
  }
  return "";
}

function dailyReceipt(checked) {
  if(typeof checked!=="string" ||
     !/^20\d\d-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(checked) ||
     !Number.isFinite(Date.parse(checked)) ||
     !new Date(checked.slice(0,10)).toISOString().startsWith(checked.slice(0,10))) return null;
  return new Date(checked);
}

function checkedDailySeries(series,checked,withheld={}) {
  const clean={},stamp=dailyReceipt(checked);
  if (!stamp || !series || typeof series!=="object" || Array.isArray(series)) return clean;
  const through=stamp.toISOString().slice(0,10);
  for (const key of [...dailyRateKeys,...dailyEnergyKeys]) {
    if (!Object.hasOwn(series,key)) continue;
    const issue=dailySeriesIssue(key,series[key],through);
    if (issue) withheld[key]=issue;
    else clean[key]=series[key];
  }
  return clean;
}

function showDailySpreads(panel,series,rates,stamp) {
  const keys=rates?dailyRateKeys:dailyEnergyKeys;
  const columns=keys.map(key=>new Map(series[key]));
  const dates=[...new Set(columns.flatMap(column=>[...column.keys()]))].sort().reverse();
  if (!dates.length) return;
  const price=n=>n==null?"—":n.toFixed(2);
  const spread=(a,b)=>{
    if (a==null || b==null) return "—";
    // FRED observations here have two decimals. Subtract integer bp or cents.
    const delta=Math.round(a*100)-Math.round(b*100);
    return (delta>0?"+":"")+(rates?delta.toString():(delta/100).toFixed(2));
  };
  const rows=dates.map(day=>{
    const values=columns.map(column=>column.get(day));
    return [day,...values.map(price),...(rates?
      [spread(values[2],values[1]),spread(values[2],values[0]),spread(values[3],values[2])]:
      [spread(values[1],values[0])])];
  });
  panel.append(tn("summary",rates?"Treasury spreads and effective federal funds":"Crude spreads and Henry Hub gas"),
    tn("p",(rates?"Federal Reserve via FRED · Annual yields and effective rate in percent. Spreads in basis points.":
      "EIA via FRED · Crude and spread in USD per barrel. Natural gas in USD per million Btu.")+
      " Same-date observations only. — means unavailable. Checked "+stamp+".","val-note"),
    terminalTable(rates?["Observation","3M %","2Y %","10Y %","30Y %","Fed funds %","10Y − 2Y bp","10Y − 3M bp","30Y − 10Y bp"]:
      ["Observation","WTI","Brent","Henry Hub","Brent − WTI"],rows));
}

// The build binds the full reviewed file with SHA-256. These synchronous
// FNV-1a checks catch transcription changes after serialization in the desk,
// risk and heatmap readers. They are not an authentication mechanism.
const fxEditionChecks=[
  ["H10","2026-12-21",399090912],
  ["ECB","2026-12-18",2687444478],
  ["H10","2026-12-14",1347274829],
  ["H10","2026-12-07",3351512325],
  ["H10","2026-11-30",526646242],
  ["H10","2026-11-23",31048317],
  ["H10","2026-11-16",1663399326],
  ["H10","2026-11-09",2094160012],
  ["H10","2026-11-02",2800987821],
  ["H10","2026-10-26",3777621010],
  ["H10","2026-10-19",3096696058],
  ["H10","2026-10-13",1778824802],
  ["H10","2026-10-05",690439900],
  ["H10","2026-09-28",1535369114],
  ["H10","2026-09-21",233225826]
];
function fxEditionCheck({source,release,anchor,inverted,link,dates,rates}) {
  const raw=JSON.stringify([source,release,anchor,inverted,link,dates,rates]);
  let hash=2166136261;
  for(let i=0;i<raw.length;i++) hash=Math.imul(hash^raw.charCodeAt(i),16777619);
  return hash>>>0;
}

// H.10 is released weekly. Its daily columns must stay behind the weekly
// publication date. Preserve published precision, including trailing zeros.
function officialFxBook(editions,through) {
  const date=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  const invalid=()=>{throw Error("The FX archive failed validation. Check dates, units and original values.");};
  if (!date(through) || !Array.isArray(editions) || editions.length>64) invalid();
  const seen=new Set(), book=[];
  const needed=new Map(fxEditionChecks.filter(([,d])=>d<=through).map(([name,d,check])=>[name+d,check]));
  for (const entry of editions) {
    if (!entry || !date(entry.release)) invalid();
    if (entry.release>through) continue;
    const {source,release,anchor,inverted,link,dates,rates}=entry;
    const fed=source==="H10", stamp=release.replaceAll("-","");
    const codes=(fed?"AUD BRL CAD CNY DKK EUR HKD INR JPY MYR MXN NZD NOK SGD ZAR KRW LKR SEK CHF TWD THB GBP VES":
      "USD JPY CZK DKK GBP HUF PLN RON SEK CHF ISK NOK TRY AUD BRL CAD CNY HKD IDR ILS INR KRW MXN MYR NZD PHP SGD THB ZAR").split(" ");
    const path=fed?"https://www.federalreserve.gov/releases/h10/"+stamp+"/":
      "https://www.ecb.europa.eu/stats/exchange/eurofxref/shared/pdf/"+release.slice(0,4)+"/"+release.slice(5,7)+"/"+stamp+".pdf";
    if ((!fed && source!=="ECB") || typeof link!=="string" || link!==path || anchor!==(fed?"USD":"EUR") ||
        !Array.isArray(inverted) || JSON.stringify(inverted)!==JSON.stringify(fed?["AUD","EUR","NZD","GBP"]:[]) ||
        !Array.isArray(dates) || dates.length!==(fed?5:1) || !Array.isArray(rates) || rates.length!==codes.length)
      invalid();
    if (fed) {
      const lag=(Date.parse(release)-Date.parse(dates[0]))/86400000;
      // The week starting October 5 was released on Tuesday after the US holiday.
      if (lag!==(dates[0]==="2026-10-05"?8:7)) invalid();
    }
    for (const [i,row] of rates.entries()) {
      if (!Array.isArray(row) || row[0]!==codes[i] || row.length!==dates.length+1) invalid();
      for (const amount of row.slice(1)) {
        if (amount===null && fed) continue;
        if (typeof amount!=="string" || !(fed?/^(0|[1-9]\d{0,6})\.\d{4}$/:/^(0|[1-9]\d{0,6})\.\d{1,6}$/).test(amount) ||
            !(Number(amount)>0)) invalid();
      }
    }
    if(fed && rates.some(row=>row.slice(1).some((v,i)=>
      (v===null)!==["2026-10-12","2026-11-11","2026-11-26"].includes(dates[i]))))
      throw Error("Incomplete H.10 archive. Missing currency leg or unexpected holiday value.");
    if(fxEditionCheck(entry)!==needed.get(source+release)) invalid();
    needed.delete(source+release);
    dates.forEach((observation,i)=>{
      const id=source+"-"+observation;
      if (!date(observation) || observation>release || seen.has(id) ||
          (fed?(new Date(observation).getUTCDay()!==i+1 ||
            Date.parse(observation)-Date.parse(dates[0])!==i*86400000):observation!==release)) invalid();
      seen.add(id);
      const rows=rates.map(row=>{
        const code=row[0], value=row[i+1], reverse=inverted.includes(code);
        return {code,value,numerator:reverse?anchor:code,denominator:reverse?code:anchor};
      });
      book.push({id,name:fed?"Federal Reserve H.10":"European Central Bank",source,anchor,observation,release,link,rows});
    });
  }
  if(needed.size) throw Error("Missing weekly release or ECB observation. Check missing FX editions.");
  return book.sort((a,b)=>b.observation.localeCompare(a.observation)||a.source.localeCompare(b.source));
}

// One published table, one observation. Normalize both legs to units per
// anchor currency and divide quote by base. A missing observation stays missing.
function officialFxCross(snapshot,base,quote) {
  if (!snapshot || !Array.isArray(snapshot.rows) || base===quote) return null;
  const anchor=snapshot.anchor;
  const leg=currency=>{
    if (currency===anchor) return {rate:1,expression:"1"};
    const row=snapshot.rows.find(r=>r.code===currency);
    if (!row || row.value===null || !Number.isFinite(Number(row.value)) || !(Number(row.value)>0)) return null;
    const inverse=row.numerator===anchor;
    return {rate:inverse?1/Number(row.value):Number(row.value),expression:inverse?"(1 ÷ "+row.value+")":row.value};
  };
  const numerator=leg(quote),denominator=leg(base);
  if (!numerator || !denominator) return null;
  const direct=snapshot.rows.find(r=>r.numerator===quote && r.denominator===base);
  const value=direct?Number(direct.value):numerator.rate/denominator.rate;
  if (!Number.isFinite(value) || value<=0) return null;
  return {value,original:direct?.value??null,expression:numerator.expression+" ÷ "+denominator.expression,
    kind:direct?"Published":base===anchor || quote===anchor?"Reciprocal":"Derived cross"};
}

// H.10 observations carry a publication date separate from the trading day.
// A scheduled ND row stays visible and never enters a rolling calculation.
function fedFxStudy(editions,cutoff,through,end,base,quote,period) {
  const day=d=>typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  if(!day(cutoff) || !day(through) || !day(end) || through>cutoff || end>through)
    throw Error("Check release and observation dates.");
  if(!Number.isInteger(period) || period<2 || period>60) throw Error("Choose 2–60 observations.");
  const series=officialFxBook(editions,through)
    .filter(s=>s.source==="H10" && s.observation<=end).reverse();
  if(!series.length || series.at(-1).observation!==end) throw Error("No published H.10 column for this date.");
  const codes=["USD",...series[0].rows.map(r=>r.code)];
  if(!codes.includes(base) || !codes.includes(quote) || base===quote) throw Error("Select a valid H.10 pair.");
  const points=[],rows=[];
  for(const [i,entry] of series.entries()){
    if(i && Date.parse(entry.observation)-Date.parse(series[i-1].observation)>3*86400000)
      throw Error("Missing weekly release. Studies withheld.");
    const rate=officialFxCross(entry,base,quote);
    const allMissing=entry.rows.every(r=>r.value===null);
    if(!rate && !allMissing) throw Error("Missing currency leg on "+entry.observation+". Check the release.");
    const row={date:entry.observation,release:entry.release,link:entry.link,rate:rate?.value??null,
      basis:rate?.kind||"ND",expression:rate?.original??rate?.expression??null};
    rows.push(row);
    if(rate) points.push({date:row.date,value:row.rate});
  }
  const studies=["sma","ema","rsi","bb-lower","bb-upper","macd","macd-signal","macd-histogram","volatility"];
  for(const key of studies){
    const values=new Map(TerminalMath.technical(points,key,period).map(p=>[p.date,p.value]));
    for(const r of rows) r[key]=values.get(r.date)??null;
  }
  return {rows,base,quote,period,through,end,observations:points.length};
}
function fedFxStudyCSV(s) {
  return [["Released through","Selected observation","Base","Quote","Window","Rate date","Release","Rate","Basis",
    "Input or expression","SMA","EMA","RSI","Lower band","Upper band","MACD 12/26","Signal 9","Histogram",
    "Log volatility % annualized (252)","H.10 release"],
    ...s.rows.map(r=>[s.through,s.end,s.base,s.quote,s.period,r.date,r.release,r.rate,r.basis,r.expression,
      r.sma,r.ema,r.rsi,r["bb-lower"],r["bb-upper"],r.macd,r["macd-signal"],r["macd-histogram"],r.volatility,r.link])];
}
function showFedFxStudy(host,editions,cutoff,through,end,base,quote,stillSelected) {
  const panel=tn("details"),bar=tn("div",undefined,"monitor-controls"),label=tn("label","Window "),
    span=tn("input"),note=tn("p","","val-note"),body=tn("div");
  panel.id="fed-fx-studies";
  span.type="number";span.min="2";span.max="60";span.step="1";span.value="14";
  span.setAttribute("aria-label","FX study window");
  label.append(span);
  let current=null;
  const save=tb("Export H.10 studies",()=>{
    if(!stillSelected()) return;
    if(!current || current.period!==span.valueAsNumber) {render();return;}
    terminalCSV(fedFxStudyCSV(current),"h10-"+base+"-"+quote+"-"+end+".csv");
  });
  bar.append(label,save);
  const value=n=>Number.isFinite(n)?String(Number(n.toPrecision(9))):"—";
  function render(){
    body.replaceChildren();current=null;save.disabled=true;
    if(!stillSelected()) return;
    try {
      const data=fedFxStudy(editions,cutoff,through,end,base,quote,span.valueAsNumber);
      note.textContent=quote+" per "+base+" · Historical H.10 rates through "+end+
        " · "+data.observations+" observed · "+(data.rows.length-data.observations)+" ND. "+
        "Windows count observations. Dates marked ND stay empty. Dashes include warm-up periods. "+
        "Bands use two population standard deviations. Log volatility uses 252 sessions. "+
        "MACD uses 12 and 26 observations with a 9-observation signal.";
      const table=terminalTable(["Observation","Rate","SMA","EMA","RSI","Band low","Band high","MACD","Signal",
        "Histogram","Volatility %/yr","Published"],data.rows.slice().reverse().map(r=>[
          r.date,r.rate===null?"ND":value(r.rate),...[r.sma,r.ema,r.rsi,r["bb-lower"],r["bb-upper"],
            r.macd,r["macd-signal"],r["macd-histogram"],r.volatility].map(value),
          connectedLink(r.release+" ↗",r.link)]));
      for(const tr of table.querySelectorAll("tbody tr"))
        for(let j=1;j<=10;j++) tr.cells[j].style.textAlign="right";
      table.style.maxHeight="22rem";table.style.overflow="auto";
      body.append(table);current=data;save.disabled=false;
    } catch(e) {note.textContent=e.message;}
  }
  panel.append(tn("summary","Historical FX studies · Federal Reserve H.10"),bar,note,body);
  span.oninput=render;
  panel.ontoggle=()=>{if(panel.open && !current) render();};
  host.append(panel);
}

const h10Source="Board of Governors of the Federal Reserve System";
const fxRateText=r=>r.original??String(Number(r.value.toPrecision(10)));

// Only a published H.10 direction may multiply an amount. Rates selected
// through officialFxCross retain their original four-place decimal string.
// Integer scaling avoids currency rounding and floating-point truncation.
function h10Amount(entry,base,quote,amount) {
  const rate=officialFxCross(entry,base,quote);
  if(entry?.source!=="H10" || !rate?.original) return null;
  if(typeof rate.original!=="string" || !/^(0|[1-9]\d{0,6})\.\d{4}$/.test(rate.original))
    throw Error("Check H.10 source precision.");
  if(typeof amount!=="string" || amount.length>100 || !/^-?\d+(?:\.\d+)?$/.test(amount))
    throw Error("Enter a signed decimal amount of up to 100 characters without grouping or exponents.");
  const places=4+(amount.split(".")[1]?.length??0);
  const n=BigInt(amount.replace(".",""))*BigInt(rate.original.replace(".",""));
  const digits=(n<0n?-n:n).toString().padStart(places+1,"0");
  const fraction=digits.slice(-places).replace(/0+$/,"");
  return (n<0n?"-":"")+digits.slice(0,-places)+(fraction?"."+fraction:"");
}

function h10HistoryCSV(history,through,base,quote) {
  if(!history.length || base===quote || history.some(e=>e.source!=="H10" || e.release>through))
    throw Error("Select dated H.10 observations through the release cutoff.");
  const sourceQuote=(entry,code)=>{
    if(code==="USD") return "USD anchor";
    const r=entry.rows.find(item=>item.code===code);
    return (r.value??"ND")+" "+r.numerator+" per "+r.denominator;
  };
  return [["Source","Release cutoff","Observation","Release","Revision","Rate basis","Base","Quote",
    "Quote per base","Method","Input or expression","Base leg","Quote leg","Precision","Dated release"],
    ...history.map(entry=>{
      const rate=officialFxCross(entry,base,quote);
      return [h10Source,through,entry.observation,entry.release,"H10:"+entry.release+":as-issued",
        "New York noon buying rate",base,quote,rate?fxRateText(rate):"ND",rate?.kind??"No observation",
        rate?.original??rate?.expression??"",sourceQuote(entry,base),sourceQuote(entry,quote),
        !rate?"":rate.original?"Printed decimal":"Up to 10 significant digits",entry.link];
    })];
}

function showH10Receipt(host,history,through,base,quote,stillSelected) {
  const entry=history[0], rate=officialFxCross(entry,base,quote);
  const actions=tn("div",undefined,"monitor-controls");
  actions.append(tb("Export H.10 history",()=>{
    if(stillSelected()) terminalCSV(h10HistoryCSV(history,through,base,quote),"h10-history-"+base+"-"+quote+"-"+entry.observation+".csv");
  }));
  host.append(tn("p","H.10 · New York noon buying rates. The original weekly release is dated to the day and may differ from later revisions. Calculated rates display up to 10 significant digits.","val-note"),actions);
  if(!rate?.original) {
    host.append(tn("p","Amount conversion requires the published H.10 direction on this date. Reciprocals and crosses are for comparison only.","val-note"));
    return;
  }
  const readAt=new Date().toISOString();
  const panel=tn("details"),form=tn("div",undefined,"monitor-controls");
  const value=tn("input"),known=tn("input"),note=tn("p","","val-note");
  const input=tn("label","Amount in "+base+" "),cutoff=tn("label","Known through UTC ");
  value.type="text";value.autocomplete="off";value.placeholder="Signed decimal";
  value.setAttribute("aria-label","H.10 original amount");
  known.type="datetime-local";known.step="0.001";
  known.value=readAt.slice(0,-1);known.setAttribute("aria-label","H.10 known through UTC");
  input.append(value);cutoff.append(known);
  note.setAttribute("aria-live","polite");
  if(note.style) note.style.overflowWrap="anywhere";
  let result=null;
  const save=tb("Export H.10 conversion",()=>{
    if(!stillSelected()) return;
    if(!result || result.amount!==value.value || result.known!==known.valueAsNumber) {update();return;}
    const [headers,row]=h10HistoryCSV([entry],through,base,quote);
    // Prefix amounts with the currency so signed long decimals remain text.
    terminalCSV([[...headers,"Local read UTC","Known through UTC","Original amount","Converted amount","Rounding"],
      [...row,readAt,new Date(result.known).toISOString(),base+" "+result.amount,quote+" "+result.product,"None"]],
      "h10-amount-"+base+"-"+quote+"-"+entry.observation+".csv");
  });
  function update() {
    result=null;save.disabled=true;
    if(!stillSelected()) return;
    if(!Number.isFinite(known.valueAsNumber) || !known.validity.valid ||
       known.valueAsNumber<Date.parse(readAt) || readAt.slice(0,10)<entry.release) {
      note.textContent="No local receipt by this cutoff. The public release date alone cannot establish what this tab knew.";
      return;
    }
    if(!value.value){note.textContent="Enter an amount to use this published direction.";return;}
    try {
      const product=h10Amount(entry,base,quote,value.value);
      result={amount:value.value,known:known.valueAsNumber,product};
      note.textContent=base+" "+result.amount+" × "+rate.original+" = "+quote+" "+product+" · No rounding.";
      save.disabled=false;
    } catch(error) {note.textContent=error.message;}
  }
  value.oninput=known.oninput=update;
  form.append(input,cutoff,save);
  panel.append(tn("summary","Convert a "+base+" amount to "+quote+" · published direction"),
    tn("p","This tab read the selected observation at "+readAt+". The local cutoff applies only to this calculation. The amount stays in the tab unless you export it.","val-note"),form,note);
  host.append(panel);update();
}

function showOfficialFx(panel,editions,through) {
  if (editions==null || (Array.isArray(editions) && !editions.length)) return;
  const wrap=tn("details"), controls=tn("div",undefined,"monitor-controls");
  wrap.id="official-fx-reference";
  const field=(title,id,type)=>{
    const label=tn("label",title+" "), el=tn(type);
    el.id="official-fx-"+id;
    el.setAttribute("aria-label",title);
    label.append(el);
    controls.append(label);
    return el;
  };
  const day=field("FX release cutoff","cutoff","input"),source=field("Official FX observation","source","select");
  const base=field("FX base currency","base","select"),quote=field("FX quote currency","quote","select");
  day.type="date";
  day.max=day.value=through;
  const output=tn("div"), status=tn("p","","val-note");
  output.id="official-fx-result";
  status.setAttribute("role","status");
  let book=[],applied="";
  function render() {
    if(day.value!==applied){refresh();return;}
    output.replaceChildren();
    status.textContent="";
    const entry=book.find(s=>s.id===source.value);
    if (!entry) return;
    const a=base.value,b=quote.value;
    const rate=officialFxCross(entry,a,b);
    const value=fxRateText,selected=applied;
    const stillSelected=()=>{
      if(day.value===selected && entry.id===source.value && a===base.value && b===quote.value) return true;
      refresh();
      return false;
    };
    if (a===b) status.textContent="Choose two different currencies.";
    else if (!rate) status.textContent="No published rate for this pair and observation. No value carried forward.";
    else {
      status.textContent=rate.kind+" · "+value(rate)+" "+b+" per "+a;
      if (rate.original===null) output.append(tn("p","Calculation · "+rate.expression+" = "+value(rate)+" "+b+" per "+a,"val-note"));
      const reverse=officialFxCross(entry,b,a);
      output.append(tn("p","Reverse pair · "+value(reverse)+" "+a+" per "+b+" · "+reverse.kind,"val-note"));
    }
    output.append(tn("p",entry.name+" · observation "+entry.observation+" · release "+entry.release,"val-note"),
      connectedLink("Open dated release ↗",entry.link),
      tn("p","Published directions are preserved. Derived pairs use both legs from this observation only. ND means no data.","val-note"));
    const details=tn("details");
    details.append(tn("summary","Published rates · "+entry.rows.length+" currencies"),
      terminalTable(["Currency","Published value","Units"],
        entry.rows.map(r=>[r.code,r.value??"ND",r.numerator+" per "+r.denominator])));
    output.append(details);
    const history=book.filter(x=>x.source===entry.source && x.observation<=entry.observation);
    if(entry.source==="H10" && a!==b) {
      showH10Receipt(output,history,selected,a,b,stillSelected);
      showFedFxStudy(output,editions,through,selected,entry.observation,a,b,stillSelected);
    }
    if (history.length>1 && a!==b) {
      const rows=history.map(x=>{
        const r=officialFxCross(x,a,b);
        return [x.observation,r?value(r):"ND",r?.kind??"No observation",connectedLink(x.release+" ↗",x.link)];
      });
      const trail=tn("details");
      trail.append(tn("summary",b+" per "+a+" · "+entry.name+" · "+rows.length+" dates"),
        terminalTable(["Observation",b+" per "+a,"Calculation","Published"],rows));
      output.append(trail);
    }
  }
  function selectObservation() {
    const entry=book.find(s=>s.id===source.value);
    const wantedBase=base.value,wantedQuote=quote.value;
    base.replaceChildren();
    quote.replaceChildren();
    if (!entry) {render();return;}
    const codes=[entry.anchor,...entry.rows.map(r=>r.code)];
    for (const code of codes) {
      base.add(new Option(code,code));
      quote.add(new Option(code,code));
    }
    base.value=codes.includes(wantedBase)?wantedBase:"EUR";
    quote.value=codes.includes(wantedQuote)?wantedQuote:"USD";
    render();
  }
  const invert=tb("Reverse pair",()=>{
    const a=base.value;
    base.value=quote.value;
    quote.value=a;
    render();
  });
  controls.append(invert);
  function refresh() {
    applied=day.value;
    const previous=source.value;
    source.replaceChildren();
    output.replaceChildren();
    status.textContent="";
    book=[];
    if (!day.value || !day.validity.valid || day.value>through) status.textContent="Choose a release cutoff through "+through+".";
    else {
      try {book=officialFxBook(editions,day.value);}
      catch (error) {status.textContent=error.message;}
      if (!book.length && !status.textContent) status.textContent="No reference edition published by this date.";
    }
    for (const el of [source,base,quote,invert]) el.disabled=!book.length;
    if (!book.length) {base.replaceChildren();quote.replaceChildren();return;}
    for (const item of book) source.add(new Option(item.observation+" · "+item.name,item.id));
    if (book.some(item=>item.id===previous)) source.value=previous;
    selectObservation();
  }
  day.oninput=refresh;
  source.onchange=selectObservation;
  base.onchange=quote.onchange=render;
  wrap.append(tn("summary","FX reference history · Federal Reserve H.10 and ECB"),
    tn("p","Board of Governors of the Federal Reserve System and European Central Bank. Historical reference values through the selected release day, inclusive. Do not use for trading.","val-note"),
    controls,status,output);
  panel.append(wrap);
  wrap.ontoggle=()=>{if (wrap.open && !source.options.length) refresh();};
}

// EIA Electric Power Monthly, Table 5.3, Residential column. Retain the source
// vintage separately from the automated API check and from BLS city averages.
const monthlyPowerIssues=[
  {release:"2026-11-24",next:"2026-12-23",
    points:[["2026-04",18.86],["2026-05",18.44],["2026-06",18.35],
      ["2026-07",18.31],["2026-08",18.16],["2026-09",18.17]]},
  {release:"2026-12-22",next:"2027-01-25",
    points:[["2026-05",18.44],["2026-06",18.35],["2026-07",18.31],
      ["2026-08",18.16],["2026-09",18.17],["2026-10",18.64]]}
].map(issue=>({...issue,source:"https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=epmt_5_03"}));
function residentialIssue(today) {
  if(typeof today!=="string" || !/^20\d\d-\d\d-\d\d$/.test(today) ||
     !Number.isFinite(Date.parse(today)) || !new Date(today).toISOString().startsWith(today)) return null;
  return monthlyPowerIssues.findLast(issue=>issue.release<=today)??null;
}

// A release table is separately dated. Do not splice it into a refresh or
// substitute the BLS city-average series for national residential prices.
function residentialDisplay(rows,checked,today,table=residentialIssue(today)) {
  const time=Date.parse(checked);
  const through=Number.isFinite(time)?new Date(time).toISOString().slice(0,7):"";
  const eligible=Array.isArray(rows) && rows.length>0 && rows.length<=6 && rows.every((row,i)=>
    Array.isArray(row) && row.length===2 && typeof row[0]==="string" &&
    /^20\d\d-(0[1-9]|1[0-2])$/.test(row[0]) && row[0]<through && row[0]<today.slice(0,7) &&
    (!i || row[0]>rows[i-1][0]) && Number.isFinite(row[1]) && row[1]>0 && row[1]<1000);
  if(table && today>=table.release && (!eligible || rows.at(-1)[0]<table.points.at(-1)[0]))
    return {reference:true,rows:table.points};
  return {reference:false,rows:eligible?rows:[]};
}

// Dates name the observations in one published snapshot. A later retrieval
// does not establish a release vintage for historical simulations.
const publicMacroUnits=Object.freeze({
  m2:"billion USD",cityPower:"USD per kWh",power:"cents per kWh",
  gdp:"percentage points",unemployment:"percentage points",CPI:"index points",PPI:"index points",
  payroll:"thousand jobs",earnings:"USD per hour",openings:"thousand openings",hires:"thousand hires",
  quits:"thousand quits",layoffs:"thousand layoffs and discharges"
});

function publicSeriesClock(checked) {
  if(typeof checked!=="string" ||
     !/^20\d\d-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|\+00:00)$/.test(checked)) return null;
  const time=Date.parse(checked);
  if(!Number.isFinite(time) || time>Date.now()+60000 ||
      !new Date(time).toISOString().startsWith(checked.slice(0,10))) return null;
  return new Date(time);
}

function publicMacroWindow(id,rows,checked) {
  if(!Object.hasOwn(publicMacroUnits,id) || !Array.isArray(rows) || !rows.length || rows.length>6) return null;
  const point=publicSeriesClock(checked),frequency=id==="gdp"?4:12;
  if(!point) return null;
  const current=point.getUTCFullYear()*frequency+Math.floor(point.getUTCMonth()*frequency/12);
  const order=[];
  for(const row of rows) {
    if(!Array.isArray(row) || row.length!==2) return null;
    const [period,value]=row;
    if(typeof period!=="string" || !Number.isFinite(value) || Math.abs(value)>1e12 ||
       (id!=="gdp" && value<0) || (id==="unemployment" && value>100) ||
       (["CPI","PPI","m2","power","cityPower"].includes(id) && value===0) ||
       (id==="power" && value>=1000)) return null;
    if(!(frequency===4?/^20\d\dQ[1-4]$/:/^20\d\d-(0[1-9]|1[0-2])$/).test(period)) return null;
    const index=Number(period.slice(0,4))*frequency+Number(period.slice(5))-1;
    if(index>=current || (order.length && index<=order.at(-1))) return null;
    order.push(index);
  }
  return {id,rows,order,frequency,unit:publicMacroUnits[id]};
}

function compareMacroPeriods(series,from,to) {
  if(!series || !Number.isInteger(from) || !Number.isInteger(to) ||
     from<0 || from>=to || to>=series.rows.length) return null;
  const {id,rows,order,frequency,unit}=series;
  const [start,a]=rows[from],[end,b]=rows[to];
  const missing=[];
  for(let i=from+1;i<=to;i++) {
    for(let k=order[i-1]+1;k<order[i];k++) {
      const year=Math.floor(k/frequency),n=k%frequency+1;
      missing.push(frequency===4?year+"Q"+n:year+"-"+String(n).padStart(2,"0"));
    }
  }
  return {start,end,unit,missing,change:+(b-a).toFixed(6),
    percent:(id==="CPI" || id==="PPI") && a>0 ? (b/a-1)*100 : null};
}

function addMacroComparison(host,series,title,number) {
  const last=series.rows.length-1;
  const start=tn("select"),end=tn("select"),result=tn("p");
  const controls=tn("div",undefined,"monitor-controls");
  start.setAttribute("aria-label",title+" from");
  end.setAttribute("aria-label",title+" through");
  result.setAttribute("role","status");
  for(let i=0;i<=last;i++) {
    const label=series.rows[i][0];
    if(i<last) start.add(new Option(label,String(i)));
    if(i>0) end.add(new Option(label,String(i)));
  }
  start.value=String(last-1);
  end.value=String(last);
  function draw() {
    const a=Number(start.value),b=Number(end.value);
    const comparison=compareMacroPeriods(series,a,b);
    if(!comparison) {
      result.textContent="Choose an earlier start period.";
      return;
    }
    const {change,percent,unit,missing}=comparison;
    const label=series.frequency===4?"quarter":"month";
    const gap=missing.length?" · missing "+(missing.length>4?
      missing.length+" "+label+"s including "+missing.slice(0,3).join(", "):missing.join(", ")):"";
    const prefix=missing.length || b-a>1?"Change across selected periods":label==="quarter"?"Quarterly change":"Monthly change";
    const labelUnit=Math.abs(change)===1?unit.replace(/points$/,"point"):unit;
    result.textContent=prefix+" · "+number.format(change)+" "+labelUnit+
      (Number.isFinite(percent)?" · "+number.format(percent)+"% unadjusted":"")+gap;
  }
  start.onchange=end.onchange=draw;
  controls.append(start,tn("span","to"),end);
  host.append(controls,result);
  draw();
}

// Share one public eligibility decision between the indicator grid and
// connection inspector. Never promote the dated EIA archive to an API result.
// Census public release date for the 2020–2024 ACS five-year estimates.
// https://www.census.gov/programs-surveys/acs/news/data-releases/2024/release.html
const acsFiveYearRelease="2026-01-29";
function publicDateOnOrAfter(day, earliest) {
  return typeof day==="string" && /^20\d\d-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().startsWith(day) &&
    day>=earliest;
}
function acsAvailableOn(day) {
  return publicDateOnOrAfter(day,acsFiveYearRelease);
}
function publicSeriesSnapshot(raw,checked,today,table,asOf=today) {
  const stamp=publicSeriesClock(checked);
  if(!stamp || !raw || typeof raw!=="object" || Array.isArray(raw)) throw Error("Invalid public report.");
  const withheld={},series=checkedDailySeries(raw,checked,withheld);
  for(const key of Object.keys(publicMacroUnits)) {
    const eligible=publicMacroWindow(key,raw[key],checked);
    if(eligible) series[key]=eligible.rows;
  }
  const {byKey}=publicLaborSnapshot(raw,checked);
  for(const key of byKey.keys()) series[key]=raw[key];

  // The survey's end year is not its publication date. A later receipt cannot
  // backfill a historical view and a pre-release receipt cannot become eligible.
  const showACS=acsAvailableOn(stamp.toISOString().slice(0,10)) &&
    acsAvailableOn(today) && acsAvailableOn(asOf);
  for(const key of ["population","income","home","rent","units"]) {
    const list=raw[key],item=list?.[0];
    if(showACS && Array.isArray(list) && list.length===1 &&
       Array.isArray(item) && item.length===2 && item[0]==="2024" &&
       Number.isSafeInteger(item[1]) && item[1]>0 && item[1]<=1e12) series[key]=list;
  }
  const cme=raw.cme,through=stamp.toISOString().slice(0,10);
  // A receipt on a later date cannot backfill a prior view. The query always
  // ends on the last full UTC day, even across leap days and year boundaries.
  const previous=new Date(stamp.getTime()-86400000).toISOString().slice(0,10);
  if(publicDateOnOrAfter(asOf,through) && publicDateOnOrAfter(today,through) &&
     Array.isArray(cme) && cme.length===1 && Array.isArray(cme[0]) && cme[0].length===2) {
    const [day,count]=cme[0];
    if(day===previous && Number.isSafeInteger(count) && count>=0 && count<=1e12) series.cme=cme;
  }
  const power=residentialDisplay(series.power,checked,today,table);
  if(power.reference) delete series.power;
  return {series,power,withheld};
}

// The inspector consumes only observations that actually passed the panel's checks.
// It never persists provider payloads or mixes the EIA release with an API check.
const publicSeriesCatalog=Object.freeze({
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
    cityPower:["Electricity · US city average","USD per kWh · unadjusted","BLS · APU000072610","https://data.bls.gov/timeseries/APU000072610"],
    wti:["WTI crude · Cushing","USD per barrel","EIA via FRED · DCOILWTICO","https://fred.stlouisfed.org/series/DCOILWTICO"],
    brent:["Brent crude · Europe","USD per barrel","EIA via FRED · DCOILBRENTEU","https://fred.stlouisfed.org/series/DCOILBRENTEU"],
    gas:["Natural gas · Henry Hub","USD per million Btu","EIA via FRED · DHHNGSP","https://fred.stlouisfed.org/series/DHHNGSP"],
    t3m:["Treasury · 3 months","% per annum","Federal Reserve via FRED · DGS3MO","https://fred.stlouisfed.org/series/DGS3MO"],
    t2y:["Treasury · 2 years","% per annum","Federal Reserve via FRED · DGS2","https://fred.stlouisfed.org/series/DGS2"],
    t10y:["Treasury · 10 years","% per annum","Federal Reserve via FRED · DGS10","https://fred.stlouisfed.org/series/DGS10"],
    t30y:["Treasury · 30 years","% per annum","Federal Reserve via FRED · DGS30","https://fred.stlouisfed.org/series/DGS30"],
    fedFunds:["Effective federal funds rate","% per annum","Federal Reserve via FRED · DFF","https://fred.stlouisfed.org/series/DFF"],
    m2:["M2 money supply","billion USD · SA","Federal Reserve via FRED · M2SL","https://fred.stlouisfed.org/series/M2SL"],
    power:["Residential electricity","cents per kWh","EIA · Retail sales","https://www.eia.gov/electricity/data/browser/"],
    population:["Population","people · 5-year estimate","Census · ACS B01003","https://data.census.gov/table/ACSDT5Y2024.B01003"],
    income:["Median household income","2024 USD · 5-year estimate","Census · ACS B19013","https://data.census.gov/table/ACSDT5Y2024.B19013"],
    cme:["Solar activity","coronal mass ejections · 7 days ending above","NASA · DONKI","https://kauai.ccmc.gsfc.nasa.gov/DONKI/"]
  });
let publicSeriesEvidence=Object.freeze([]);
function publicSeriesEntry(id,point,checked,table=null) {
  if (!Object.hasOwn(publicSeriesCatalog,id) || !Array.isArray(point) ||
      point.length!==2 || typeof point[0]!=="string" || !Number.isFinite(point[1])) return null;
  const [title,unit,source,link]=publicSeriesCatalog[id];
  if (table) {
    if (id!=="power" || !table.points?.length || point!==table.points.at(-1)) return null;
    return Object.freeze({id,title,unit,source:"EIA · Electric Power Monthly, Table 5.3",
      link:table.source,observation:point[0],value:point[1],release:table.release,next:table.next,
      method:"Residential column, published table. Preliminary historical reference."});
  }
  const stamp=publicSeriesClock(checked);
  if (!stamp) return null;
  const daily=dailyRateKeys.includes(id)||dailyEnergyKeys.includes(id);
  if (daily && dailySeriesIssue(id,[point],stamp.toISOString().slice(0,10))) return null;
  const method=id==="gdp"?"Annualized growth from the preceding quarter.":
    id==="cme"?"Count for the seven days ending on the observation date.":
    unit.includes("5-year")?"2020–2024 American Community Survey. Released "+acsFiveYearRelease+".":
    daily?"Last daily observation in this release.":
    "Last reported monthly observation in this release.";
  return Object.freeze({id,title,unit,source,link,observation:point[0],value:point[1],checked,method});
}
function publishSeriesEvidence(entries) {
  publicSeriesEvidence=Object.freeze(entries.slice());
  document.dispatchEvent(new Event("yelsky-series-evidence"));
}

function publicSeriesRetryTime(value,now) {
  if(typeof value!=="string" || !Number.isSafeInteger(now) || now<0) return null;
  const text=value.trim();
  if(/^\d+$/.test(text)) {
    const until=now+Number(text)*1000;
    return Number.isSafeInteger(until) && until>now && until<=8640000000000000?until:null;
  }
  const until=Date.parse(text);
  return Number.isFinite(until) && until>now && new Date(until).toUTCString()===text?until:null;
}

// The latest feed has its own clock. An optional historical view may only use
// a whole eligible receipt or an independently dated, published table.
function indicatorThrough(today,asOf,historical) {
  if(!publicDateOnOrAfter(today,"2000-01-01") ||
     (historical && (!publicDateOnOrAfter(asOf,"2000-01-01") || asOf>today)))
    throw Error("Invalid indicator cutoff.");
  return historical?asOf:today;
}

function indicatorReceiptView(raw,checked,today,asOf,historical) {
  const through=indicatorThrough(today,asOf,historical);
  const stamp=publicSeriesClock(checked);
  if(!stamp) throw Error("Invalid publication date.");
  const received=stamp.toISOString().slice(0,10),table=residentialIssue(through);
  if(received>through) {
    return {through,table,excluded:true,series:{},withheld:{},
      power:residentialDisplay(null,checked,through,table)};
  }
  const view=publicSeriesSnapshot(raw,checked,through,table,asOf);
  // In a vintage comparison the later table may revise the same month.
  if(historical && table && table.release>received &&
      view.series.power?.at(-1)?.[0]===table.points.at(-1)[0]) {
    view.power={reference:true,rows:table.points};
    delete view.series.power;
  }
  return {...view,table,through,excluded:false};
}

function initSourceDesk() {
  initUkRegister();
  const metrics=publicSeriesCatalog;
  const evidence=[];
  const wrap=tn("section",undefined,"health-section"), grid=tn("div",undefined,"health-grid");
  wrap.id="official-series";
  const filter=tn("select");
  filter.setAttribute("aria-label","Indicator group");
  const groups={"All indicators":Object.keys(metrics),
    "Output and prices":["gdp","CPI","PPI","power"],
    "Jobs and wages":["unemployment","payroll","earnings","openings","hires","quits","layoffs"],
    "People and housing":["population","income","units","home","rent"],
    "Energy":["power","cityPower","wti","brent","gas"],
    "Rates and money":["t3m","t2y","t10y","t30y","fedFunds","m2"],
    "Environment":["power","cme"]};
  for(const group of Object.keys(groups)) filter.append(tn("option",group));
  const rates=tn("details"), energy=tn("details"), moves=tn("details");
  moves.id="curve-moves";
  moves.hidden=true;
  rates.id="published-rates";
  energy.id="published-energy";
  rates.hidden=energy.hidden=true;
  const labor=tn("details");
  labor.id="published-labor";
  labor.hidden=true;
  const curve=tn("article",undefined,"health-card");
  curve.id="treasury-curve";
  curve.hidden=true;
  function renderCurve(series) {
    curve.replaceChildren();
    const keys=["t3m","t2y","t10y","t30y"];
    const dates=keys.map(key=>new Map(grid.querySelector('[data-series="'+key+'"]')?series[key]:[]));
    const common=[...dates[0].keys()].filter(d=>dates.every(m=>m.has(d))).sort().at(-1);
    if(!common) return;
    const values=dates.map(m=>m.get(common)), spread=Math.round(values[2]*100)-Math.round(values[1]*100);
    curve.append(tn("span","US Treasury yield curve · "+common),tn("strong",(spread>0?"+":"")+spread+" bp"),
      tn("p","10-year minus 2-year yield"+(spread<0?" · inverted":"")));
    for(const [i,label] of ["3 months","2 years","10 years","30 years"].entries()) {
      const row=tn("div",undefined,"source-line");
      row.append(tn("span",label),tn("b",number.format(values[i])+"%"));
      curve.append(row);
    }
    const chart=tn("div",undefined,"yield-profile");
    curve.append(chart,tn("p","Latest shared observation · Federal Reserve H.15 via FRED · annual % · maturity in months"));
    const ns="http://www.w3.org/2000/svg", svg=document.createElementNS(ns,"svg");
    svg.setAttribute("viewBox","0 0 450 132");
    svg.setAttribute("role","img");
    svg.setAttribute("aria-label","US Treasury maturities, "+common+" · "+values.join(", ")+" percent");
    function plot(tag,attrs,text) {
      const node=document.createElementNS(ns,tag);
      for(const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
      if(text!=null) node.textContent=text;
      svg.append(node);
    }
    const months=[3,24,120,360],min=Math.min(...values),max=Math.max(...values);
    const pad=Math.max(.05,(max-min)/8);
    const x=m=>16+363*m/360, y=v=>106-96*(v-min+pad)/(max-min+2*pad);
    const ticks=max-min>=.05?[min,(min+max)/2,max]:[min-pad,(min+max)/2,max+pad];
    for(const level of ticks) {
      plot("line",{x1:16,x2:379,y1:y(level),y2:y(level),stroke:"var(--border)"});
      plot("text",{x:446,y:y(level)+4,"text-anchor":"end",fill:"currentColor"},number.format(level)+"%");
    }
    plot("polyline",{points:months.map((m,i)=>x(m)+","+y(values[i])).join(" "),stroke:"var(--gold)",fill:"none","stroke-width":1.5});
    months.forEach((m,i)=>{
      plot("circle",{cx:x(m),cy:y(values[i]),r:3,fill:"var(--gold)"});
      plot("text",{x:x(m),y:125,fill:"currentColor","text-anchor":"middle"},m);
    });
    chart.append(svg);
  }
  filter.onchange=()=>{
    moves.hidden=!moves.childElementCount||!groups[filter.value].includes("t10y");
    rates.hidden=!rates.childElementCount||!groups[filter.value].includes("t10y");
    energy.hidden=!energy.childElementCount||!groups[filter.value].includes("wti");
    labor.hidden=!labor.childElementCount||!groups[filter.value].includes("openings");
    curve.hidden=!curve.childElementCount||!groups[filter.value].includes("t10y");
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
  function addMetric(id,rows,table,today,checked,issue) {
    const [title,unit,label,href]=metrics[id];
    const observed=table?table.release+"T00:00:00Z":checked;
    const dated=publicMacroWindow(id,rows,observed);
    if(Object.hasOwn(publicMacroUnits,id) && !dated) rows=null;
    const card=tn("article",undefined,"health-card");
    const link=table?connectedLink("EIA · Table 5.3 ↗",table.source):connectedLink(label+" ↗",href);
    card.dataset.metric=id;
    card.append(tn("span",title));
    if(Array.isArray(rows)&&rows.length&&rows.length<=6&&rows.every(row=>
      Array.isArray(row)&&row.length===2&&/^20\d\d(?:Q[1-4]|-\d\d(?:-\d\d)?)?$/.test(row[0])&&Number.isFinite(row[1]))) {
      const [period,value]=rows.at(-1);
      if (unit.includes("5-year"))
        card.append(tn("p","2020–2024 ACS · released "+acsFiveYearRelease,"val-note"));
      const proof=publicSeriesEntry(id,rows.at(-1),checked,table);
      if(proof) evidence.push(proof);
      if(table) {
        card.dataset.reference="power";
        card.append(tn("p","Published table · "+table.release+" · preliminary · "+
          (today>=table.next?"historical reference · newer issue due":"next release scheduled "+table.next)));
      } else card.dataset.series=id;
      card.append(tn("strong",number.format(value)),tn("p",period+" · "+unit,"metric-period"));
      if(rows.length>1) {
        const history=tn("details");
        history.append(tn("summary","Compare "+rows.length+" periods"));
        const prior=rows.at(-2);
        if(dated) addMacroComparison(history,dated,title,number);
        else history.append(tn("p","Change from "+prior[0]+" · "+number.format(value-prior[1])+
          (unit.startsWith("%")?" percentage points":" "+unit)));
        for(const [date,n] of rows.slice().reverse()) {
          const row=tn("div",undefined,"source-line");
          row.append(tn("span",date),tn("b",number.format(n)));
          history.append(row);
        }
        card.append(history);
      }
    } else card.append(tn("p",issue?"Withheld. "+issue:"Unavailable in this refresh"));
    card.append(link);
    grid.append(card);
    return card.dataset.series===id;
  }
  function clearMetrics() {
    evidence.length=0;
    publishSeriesEvidence(evidence);
    filter.hidden=true;
    grid.replaceChildren();
    for (const panel of [labor,rates,moves,energy,curve]) {
      panel.hidden=true;
      panel.replaceChildren();
    }
  }
  let historical=false;
  const cutoffControls=[];
  function cutoffControl() {
    const label=tn("label","Public data "),menu=tn("select");
    menu.append(new Option("Latest checks","latest"),new Option("Through report · "+report.as_of,"report"));
    menu.setAttribute("aria-label","Public indicator dates");
    cutoffControls.push(menu);
    menu.onchange=()=>{
      historical=menu.value==="report";
      for(const other of cutoffControls) other.value=menu.value;
      clearMetrics();
      clear();
      const day=historical?"through "+report.as_of:"from the latest check";
      status.textContent="Load indicators "+day+".";
      info.textContent="Check published sources "+day+".";
    };
    label.append(menu);
    return label;
  }
  let seriesHold=null;
  const holdMessage=()=>seriesHold && Date.now()<seriesHold?
    "Indicator refresh waiting. Try after "+new Date(seriesHold).toISOString().slice(0,19).replace("T"," ")+" UTC.":"";
  function recordSeriesFailure(http,retry,started) {
    const now=Date.now();
    if(retry && retry>now) seriesHold=Math.max(seriesHold||0,Math.ceil(retry/1000)*1000);
    if(typeof publicFeedReceipt==="function")
      publicFeedReceipt("series",http,http===429?"quota":"failed",null,null,seriesHold,now-started);
  }
  const load=tb("Load indicators",async()=>{
    const held=holdMessage();
    if(held) {status.textContent=held;return;}
    load.disabled=true;
    status.textContent="Checking US economic and environmental releases…";
    clearMetrics();
    const started=Date.now();
    let http,retry;
    try {
      const res=await fetch(priceHost+"/series",{credentials:"omit",redirect:"error",cache:"no-store",
        referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)});
      http=res.status;
      if(!res.ok) {
        retry=publicSeriesRetryTime(res.headers?.get?.("Retry-After"),Date.now());
        throw Error();
      }
      const {checked,series:raw}=await res.json(), stamp=when(checked);
      const today=new Date().toISOString().slice(0,10);
      const {series,power:choice,withheld,table,through,excluded}=
        indicatorReceiptView(raw,checked,today,report.as_of,historical);
      if(excluded) {
        status.textContent="Receipt after "+through+" withheld. No earlier automated snapshot retained.";
        if(table) {
          addMetric("power",table.points,table,through);
          grid.setAttribute("aria-label","EIA historical reference");
          status.textContent+=" Showing the separately dated EIA table.";
        }
        return;
      }
      let count=0;
      for(const id of Object.keys(metrics)) {
        const reference=id==="power" && choice.reference?table:null;
        if(addMetric(id,id==="power"?choice.rows:series[id],reference,through,checked,withheld[id])) count++;
      }
      renderCurve(series);
      showDailySpreads(rates,series,true,stamp);
      showCurveMoves(moves,series,checked,stamp);
      showDailySpreads(energy,series,false,stamp);
      showPublicLabor(labor,series,checked,stamp);
      // Associate only the displayed source rows with their latest release.
      grid.setAttribute("aria-label","Latest releases by indicator");
      filter.hidden=false;
      filter.onchange();
      status.textContent=count+" of "+Object.keys(metrics).length+" automated series · checked "+stamp+
        (choice.reference?". Residential electricity uses a separately dated EIA table":"")+
        ". SA means seasonally adjusted. Periods may differ. Revised values are excluded from dated equity screens.";
      if(typeof publicFeedReceipt==="function")
        publicFeedReceipt("series",http,count?"received":"empty",count,checked,null,Date.now()-started);
    } catch {
      recordSeriesFailure(http,retry,started);
      clearMetrics();
      status.textContent="Indicator refresh unavailable. "+(holdMessage()||"Try again later.");
      const today=new Date().toISOString().slice(0,10);
      const through=historical?report.as_of:today;
      const table=through<=today?residentialIssue(through):null;
      if(table) {
        addMetric("power",table.points,table,through);
        grid.setAttribute("aria-label","EIA historical reference");
        status.textContent+=" Showing only the dated EIA residential table. No automated series loaded.";
      }
    } finally {
      publishSeriesEvidence(evidence);
      load.textContent="Refresh indicators";
      load.disabled=false;
    }
  });
  load.id="load-series";
  wrap.append(tn("div","MACRO / UNITED STATES","eyebrow"),tn("h2","Economic and environmental indicators"),cutoffControl(),load,filter,status,
    tn("p","This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis.","val-note"),
    labor,rates,moves,energy,curve,grid);
  wrap.addEventListener("published-labor",()=>{
    filter.value="Jobs and wages";
    filter.onchange();
    labor.open=true;
    if (!labor.childElementCount && !load.disabled) load.click();
    wrap.scrollIntoView({block:"start"});
  });
  $("global-economy").before(wrap);
  wrap.append(policyDesk(report.as_of),liquidityDesk(report.as_of));
  showOfficialFx(wrap,report.fx_reference,report.as_of);
  mountForecastReview(wrap);
  const panel=tn("details",undefined,"connected-panel");
  panel.id="provider-status";
  const info=tn("p",undefined,"val-note"), lines=tn("div");
  info.setAttribute("role","status");
  const names={
    SEC:"SEC EDGAR", BLS:"Bureau of Labor Statistics", BEA:"Bureau of Economic Analysis",
    EIA:"Energy Information Administration", Census:"US Census Bureau", DONKI:"NASA DONKI", FIRMS:"NASA FIRMS",
    UK:"Companies House", UKstream:"Companies House stream", DART:"Open DART", CDSE:"Copernicus Data Space",
    CDS:"Climate Data Store", Alpha:"Alpha Vantage", Twelve:"Twelve Data", cmc:"CoinMarketCap",
    cg:"CoinGecko", tiingo:"Tiingo", sam:"SAM.gov", GFW:"Global Fishing Watch", EPO:"European Patent Office",
    ...Object.fromEntries(("AISStream Alpaca Comtrade CourtListener EDINET Earthdata Ember FINRA FMP FRED Finnhub "+
      "GridStatus Massive NOAA OpenAI OpenAlex OpenFIGI USGS USITC WTO").split(" ").map(id=>[id,id]))
  };
  const labels={sample:"Sample received", series:"Indicators published", metadata:"Metadata or connection verified",
    auth:"Authentication only",mapping:"Mapping only · key unconfirmed",limited:"Budget or quota check",
    retiring:"Retiring · offline", rights:"Permission needed",absent:"Unconfigured",schema:"Unexpected data",
    check:"Review response",network:"Connection failed"};
  const scope=tn("select"),filters=tn("label","Show checks "),detail=tn("p",undefined,"val-note");
  for(const [value,title] of [["all","All providers"],["review","Needs review"],["coverage","Published fields"],
                              ["sample","Samples"],["metadata","Metadata"]]) {
    const opt=tn("option",title);
    opt.value=value;
    scope.append(opt);
  }
  filters.append(scope);
  filters.hidden=true;
  detail.hidden=true;
  let current;
  function clear() {
    current?.abort();
    scope.onchange=null;
    scope.value="all";
    filters.hidden=detail.hidden=true;
    detail.textContent="";
    lines.replaceChildren();
    info.textContent="";
  }
  function ownerStatus(receipt,token) {
    const {checked,sources,elapsed_ms:times={},issues={},coverage={}}=receipt;
    const stamp=publicSeriesClock(checked);
    if(!stamp||[sources,times,issues,coverage].some(v=>!v||typeof v!=="object"||Array.isArray(v))) throw Error();
    const list=Object.entries(sources);
    const counts={BLS:18,FRED:9,EIA:1,DONKI:1,BEA:1,Census:5};
    if(!list.length||[times,issues,coverage].some(v=>Object.keys(v).some(k=>!Object.hasOwn(sources,k)))) throw Error();
    const success=["series","sample","metadata"],totals=success.map(k=>list.filter(([,v])=>v===k).length);
    const rows=list.map(([id,result])=>{
      if(!Object.hasOwn(names,id)||typeof result!=="string"||
         (!Object.hasOwn(labels,result)&&!/^[345]\d{2}$/.test(result))||
         (result==="series"&&!Object.hasOwn(counts,id))) throw Error();
      const time=times[id],issue=issues[id],fields=coverage[id];
      if(time!==undefined&&(!Number.isSafeInteger(time)||time<0||time>600000||["GFW","AISStream"].includes(id)||
          ["absent","rights","retiring"].includes(result))) throw Error();
      if(issue!==undefined&&(!/^[345]\d{2}$/.test(result)||!["gateway","rejected"].includes(issue))) throw Error();
      if(fields!==undefined&&(!Object.hasOwn(counts,id)||!Array.isArray(fields)||fields.length!==2||
         fields[1]!==counts[id]||!Number.isSafeInteger(fields[0])||fields[0]<0||fields[0]>fields[1])) throw Error();
      const partial=fields&&fields[0]!==fields[1],ok=success.includes(result)&&!partial;
      const parts=[result==="series"&&partial?"Incomplete publication":
        Object.hasOwn(labels,result)?labels[result]:"HTTP "+result];
      if(result==="429") parts.push("Rate limited at last check");
      if(issue==="gateway") parts.push("Gateway response");
      if(issue==="rejected") parts.push("Credential rejection marker");
      else if(["400","401","403"].includes(result)) parts.push("Credential status unconfirmed");
      if(fields) parts.push(fields[0]+"/"+fields[1]+" public fields");
      if(time!==undefined) parts.push(time+" ms");
      if(!ok) {
        const route={EIA:"Macro has EIA energy via FRED and the dated residential table",
          WTO:"Macro → Load world indicators for WTO trade via World Bank",
          AISStream:"Map → Live transport for independent AIS coverage"}[id];
        if(route) parts.push(route);
      }
      const row=tn("div",undefined,"source-line");
      row.append(tn("strong",names[id]),tn("span",parts.join(" · ")));
      return {row,result,ok,fields,title:names[id]};
    }).sort((a,b)=>a.title.localeCompare(b.title));
    const passed=rows.filter(r=>r.ok).length;
    const measured=Object.keys(times).length;
    detail.textContent="The receipt dates the last batch. A passing check applies only to the listed operation. "+
      "Previous successes, remaining quota and wider entitlements are unconfirmed. "+
      (measured?measured+" checks include total processing time.":"No durations recorded.");
    function show() {
      if(marketDevice()!==token) {clear();return;}
      const visible=rows.filter(r=>scope.value==="all"||(scope.value==="review"&&!r.ok)||
        (scope.value==="coverage"&&r.fields)||scope.value===r.result);
      lines.replaceChildren(...visible.map(r=>r.row));
      info.textContent=passed+" of "+list.length+" passed their listed check · "+totals[0]+" publishing checks · "+
        totals[1]+" samples · "+totals[2]+" metadata checks · "+when(checked)+" · "+visible.length+" shown";
    }
    filters.hidden=detail.hidden=false;
    scope.onchange=show;
    show();
  }
  const inspect=tb("Check connections",async()=>{
    clear();
    const request=current=new AbortController();
    let publicStart,publicHttp,publicRetry;
    try {
      const token=marketDevice();
      const options={credentials:"omit",redirect:"error",cache:"no-store",
        signal:AbortSignal.any([request.signal,AbortSignal.timeout(12000)])};
      info.textContent="Checking published sources…";
      const res=token?await fetch(priceHost+"/availability",{...options,headers:{Authorization:"Bearer "+token}}):null;
      if(request.signal.aborted) return;
      if(!res?.ok) {
        const held=holdMessage();
        if(held) {info.textContent=held;return;}
        publicStart=Date.now();
        const published=await fetch(priceHost+"/series",options);
        if(request.signal.aborted) return;
        publicHttp=published.status;
        if(!published.ok) {
          publicRetry=publicSeriesRetryTime(published.headers?.get?.("Retry-After"),Date.now());
          throw Error();
        }
        const {checked,series:raw}=await published.json();
        if(request.signal.aborted) return;
        const today=new Date().toISOString().slice(0,10);
        const {series,power,withheld,table,through,excluded}=
          indicatorReceiptView(raw,checked,today,report.as_of,historical);
        if(excluded) {
          info.textContent="Receipt after "+through+" withheld. No earlier automated snapshot retained."+
            (table?" Macro has a separate EIA table released "+table.release+".":"");
          return;
        }
        const visible={...metrics};
        const {byKey}=publicLaborSnapshot(series,checked);
        for (const [key,title,code] of publicLaborMeasures) {
          for (const [field,suffix] of [[key,"L"],[key+"Rate","R"]]) {
            if (!byKey.has(field)) {delete visible[field];continue;}
            visible[field]=[title+(suffix==="L"?" · thousands":" · rate %"),"",
              "BLS · JOLTS","https://data.bls.gov/timeseries/JTS000000000000000"+code+suffix];
          }
        }
        for(const [id,[title,,source,url]] of Object.entries(visible)) {
          const last=Array.isArray(series[id])?series[id].at(-1):null;
          if(!Array.isArray(last)||!Number.isFinite(last[1])) continue;
          const row=tn("div",undefined,"source-line");
          row.append(connectedLink(title+" ↗",url),tn("span",source+" · "+last[0]+" · "+number.format(last[1])+" "+(visible[id][1]||"")+
            (visible[id][1]?.includes("5-year")?" · released "+acsFiveYearRelease:"")));
          lines.append(row);
        }
        if(typeof publicFeedReceipt==="function") {
          const count=lines.childElementCount;
          publicFeedReceipt("series",publicHttp,count?"received":"empty",count,checked,null,Date.now()-publicStart);
        }
        info.textContent=lines.childElementCount+" published series · "+when(checked)+" · Public coverage only"+
          (power.reference?" · Macro shows the separate EIA table released "+table.release+".":"")+
          (Object.keys(withheld).length?" · Check withheld daily series in Macro.":"");
        return;
      }
      const receipt=await res.json();
      if(request.signal.aborted||marketDevice()!==token) return;
      ownerStatus(receipt,token);
    } catch {
      if(!request.signal.aborted) {
        if(publicStart!==undefined) recordSeriesFailure(publicHttp,publicRetry,publicStart);
        lines.replaceChildren();
        info.textContent=publicStart!==undefined && holdMessage()?holdMessage():"Provider report unavailable.";
      }
    }
  });
  panel.append(tn("summary","Provider connections"),
    tn("p","These checks cover individual requests. Access to a sample does not establish a live feed or publishing rights."),
    cutoffControl(),inspect,filters,info,detail,lines,privateFeedSettings(clear));
  $("private-storage").append(panel);
  panel.ontoggle=()=>{
    if(!panel.open) {clear();$("private-feed-settings").open=false;}
    else if (!marketDevice() && !info.textContent) inspect.click();
  };
  new MutationObserver(()=>{if($("view-data").hidden){panel.open=false;clear();}})
    .observe($("view-data"),{attributes:true,attributeFilter:["hidden"]});
  window.addEventListener("pagehide",clear);
  window.addEventListener("storage",e=>{if(!e.key||e.key==="yelsky.quote.device") clear();});
}

// Explicit owner queries, independent of the private identity ledger.
function showPublishedRegisters(host) {
  const reviews=UKScreen.companyReviews(report.as_of);
  if(!reviews.length) return;
  let reports=[];
  const panel=tn("details",undefined,"health-section"),controls=tn("div",undefined,"monitor-controls");
  const output=tn("div"),message=tn("p",undefined,"val-note"),pick=tn("select"),
    edition=tn("select"),year=tn("select"),kind=tn("select"),state=tn("select"),asset=tn("select");
  panel.id="uk-published-registers";
  message.setAttribute("role","status");
  for(const [label,input] of [["Register reviewed",edition],["Company record",pick],["Delivered in",year],
      ["Status on register",state],["Charge provision",kind],["Collateral class",asset]]) {
    const line=tn("label",label+" ");
    input.setAttribute("aria-label",label);
    line.append(input);
    controls.append(line);
  }
  for(const date of reviews.reverse()) edition.add(new Option(date,date));
  function draw() {
    output.replaceChildren();
    const record=reports[pick.selectedIndex];
    const matches=record.charges.filter(c=>(!year.value || c.delivered.startsWith(year.value)) &&
      (!state.value || c.status===state.value) && (!asset.value || (c.collateral||"Unknown")===asset.value) &&
      (!kind.value || c.provisions.split(" · ").includes(kind.value)));
    message.textContent=matches.length+" of "+record.charges.length+" selected charges · "+record.total+
      " registered · Companies House reviewed "+record.known;
    output.append(tn("h4",record.name+" · "+record.id),
      terminalTable(["Company type","Status","Incorporated","SIC","Accounts to","Accounts filed"],
        [[record.type,record.status,record.formed,record.sic,record.accounts,record.filed]]),
      connectedLink("Company ↗",record.company)," · ",connectedLink("Account and charge filings ↗",record.history),
      " · ",connectedLink("Charges index ↗",record.register));
    output.append(tn("p","Full register · "+Object.entries(record.counts).map(([key,n])=>
      n+" "+key.toLowerCase()).join(" · ")+(record.total>record.charges.length?
        ". Filters apply only to the selected records. Index links use the creation date to identify a charge.":""),"val-note"));
    if(matches.length) output.append(terminalTable(["Charge record","Created","Delivered","Status","Satisfied on",
        "Collateral class","Reported provisions"],
      matches.map(r=>[connectedLink(r.title+(r.source===record.register?" · index":"")+" ↗",r.source),r.created,
        r.delivered,r.status,r.satisfied??(r.status==="Satisfied"?"Unknown":null),
        r.collateral??"Unknown",r.provisions||"Unknown"])));
    else output.append(tn("p","No charge matches these filters.","val-note"));
    if(record.id==="03070191")
      output.append(tn("p","The index and two MR04 filings on 2026-07-03 record satisfaction. "+
        (record.known==="2026-12-20"?"An older version of the 2014 charge detail still showed it as outstanding.":
          "The 2014 charge detail now agrees with the index."),"val-note"));
  }
  function select() {
    const charges=reports[pick.selectedIndex].charges;
    function options(menu,label,values) {
      menu.replaceChildren(new Option(label,""));
      for(const value of new Set(values)) if(value) menu.add(new Option(value,value));
    }
    options(year,"All years",charges.map(c=>c.delivered.slice(0,4)).sort().reverse());
    options(kind,"All provisions",charges.flatMap(c=>c.provisions.split(" · ")));
    options(state,"All statuses",charges.map(c=>c.status));
    options(asset,"All classes",charges.map(c=>c.collateral||"Unknown"));
    draw();
  }
  function review() {
    const previous=pick.value;
    reports=UKScreen.publishedRegisters(edition.value);
    pick.replaceChildren();
    for(const record of reports) pick.add(new Option(record.name+" · "+record.id,record.id));
    if(reports.some(r=>r.id===previous)) pick.value=previous;
    select();
  }
  edition.onchange=review;
  pick.onchange=select;
  kind.onchange=year.onchange=state.onchange=asset.onchange=draw;
  const attribution=tn("p","Contains public sector information licensed under the ","val-note");
  attribution.append(connectedLink("Open Government Licence v3.0","https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"));
  panel.append(tn("summary","Private companies · public filings and registered charges"),controls,message,output,
    tn("p","Open the original charge record for the parties and instrument. Unknown means this review lacks evidence. "+
      "An outstanding registration does not establish the debt balance or lien priority.","val-note"),attribution);
  panel.ontoggle=()=>{if(panel.open && !output.childElementCount) review();};
  host.append(panel);
  return {
    show(id,date) {
      if (!reviews.includes(date)) return;
      edition.value=date;
      review();
      if(!reports.some(r=>r.id===id)) return;
      pick.value=id;
      select();
      panel.open=true;
      pick.focus();
    },
    close(){panel.open=false;}
  };
}

function initUkRegister() {
  const host=tn("section",undefined,"health-section"),controls=tn("div",undefined,"filters"),
    entry=tn("input"),message=tn("p",undefined,"val-note"),matches=tn("div"),detail=tn("div");
  host.id="uk-register";
  entry.type="search";entry.maxLength=80;entry.autocomplete="off";entry.id="uk-query";
  entry.setAttribute("aria-label","UK company name or number");
  entry.placeholder="Company name or number";
  message.setAttribute("role","status");
  let current,linkedReview=false;
  const base="https://find-and-update.company-information.service.gov.uk/";
  const screener=createUKScreen(base);
  function clear(reset=true) {
    current?.abort();message.textContent="";detail.replaceChildren();
    if (linkedReview) {published?.close();linkedReview=false;}
    if(reset) matches.replaceChildren();
  }
  function row(title,value) {
    const line=tn("div",undefined,"source-line");
    line.append(tn("strong",title),tn("span",value||"Not supplied"));
    return line;
  }
  function registerLinks(action,value,reason="") {
    const url=base+"company/"+encodeURIComponent(value);
    if(action==="search") {
      message.replaceChildren(connectedLink("Search Companies House for “"+value+"” ↗",base+"search/companies?q="+encodeURIComponent(value)));
    } else {
      message.replaceChildren(connectedLink(value+" · Profile ↗",url)," · ",
        connectedLink("Filings ↗",url+"/filing-history")," · ",connectedLink("Registered charges ↗",url+"/charges"));
    }
    if(reason) message.prepend(reason+" ");
    const result=UKScreen.reviewedLookup(report.as_of,action,value);
    if(!result?.matches.length) return;
    const group=tn("div");
    group.id="uk-dated-results";
    group.append(tn("h3","Reviewed Companies House records · "+result.date),
      tn("p","Selected public records as reviewed. Check the register for changes or additional results.","val-note"));
    const table=terminalTable(["Company","Number","Form","Status","Jurisdiction","Accounts to","Filed","Charge evidence"],
      result.matches.map(c=>{
        const charge=c.selected==null?null:tb("Review "+c.selected+" of "+c.charges,()=>{
          published.show(c.id,result.date);
          linkedReview=true;
        });
        return [connectedLink(c.name+" ↗",c.profile),c.id,c.form+(c.eligible?"":" · outside private screen"),
          c.dissolved?"Dissolved "+c.dissolved:c.status,c.jurisdiction,c.accounts,
          connectedLink((c.filed||"Filing history")+" ↗",c.history),charge];
      }));
    group.append(table,tb("Export reviewed companies",()=>{
      terminalCSV([["Number","Company","Legal form","Private form eligible","Status","Jurisdiction","Incorporated",
        "Dissolved","Accounts to","Accounts filed","Selected charges","Total registered charges","Register reviewed",
        "Report cutoff","Company profile","Filing history","Charges","Source","Licence"],
        ...result.matches.map(c=>[c.id,c.name,c.form,c.eligible?"Yes":"No",c.status,c.jurisdiction,c.formed,
          c.dissolved,c.accounts,c.filed,c.selected,c.charges,result.date,report.as_of,c.profile,c.history,c.register,
          "Companies House · selected public records",
          "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"])],
        "companies-house-review-"+result.date+".csv");
    }));
    detail.append(group);
  }
  async function request(action,value) {
    clear(action==="search");
    const controller=current=new AbortController();
    if(action==="search" && value.length<2) {message.textContent="Enter at least two characters.";return;}
    if(action!=="search" && !/^[A-Z0-9]{8}$/.test(value)) {message.textContent="Use the full eight-character registration number.";return;}
    try {
      const key=marketDevice();
      if(!key) return registerLinks(action,value);
      message.textContent="Querying Companies House…";
      const active=()=>{
        if(controller.signal.aborted) return false;
        if(marketDevice()===key) return true;
        clear();
        registerLinks(action,value,"The connected session changed.");
        return false;
      };
      const res=await fetch(priceHost+"/uk-register",{method:"POST",credentials:"omit",redirect:"error",
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},body:JSON.stringify({action,value}),
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),referrerPolicy:"no-referrer",cache:"no-store"});
      if(!active()) return;
      if(!res.ok) {
        if(res.status===401||res.status===403) return registerLinks(action,value);
        const reason=({400:"Check your company name or number.",
          404:"No record returned for this request. Check the register directly.",429:"Request limit reached. Please wait."})[res.status]||"Register unavailable. Try the official site.";
        return registerLinks(action,value,reason);
      }
      const data=await res.json();
      if(!active()) return;
      const checkedData=action==="search" ? UKScreen.searchPacket(data,value) :
        action==="profile" ? UKScreen.profilePacket(data,value) : UKScreen.chargesPacket(data,value);
      const stamp=" · Companies House · "+new Date(data.checked).toISOString().slice(0,16).replace("T"," ")+" UTC";
      if(action==="search") {
        message.textContent=checkedData.matches.length+" matches shown (first 10)"+stamp;
        for(const c of checkedData.matches) {
          const line=tn("div",undefined,"source-line");
          line.append(tb(c.name+" · "+c.id,()=>request("profile",c.id)),tn("span",c.status));
          matches.append(line);
        }
      } else if(action==="profile") {
        const c=checkedData.profile;
        if(c.id!==value) throw Error();
        message.textContent=c.id+stamp+" · response "+checkedData.evidence.age+
          (checkedData.evidence.partial?" · Partial profile":"");
        detail.append(tn("h3",c.name),row("Registration number",c.id),row("Company status",c.status),
          row("Legal form",c.type),row("Jurisdiction",c.jurisdiction),row("Incorporated",c.formed),
          row("SIC codes",c.sic.join(", ")));
        const asOf=checkedData.asOf;
        const deadlines=UKScreen.deadlines(c,asOf);
        const end=c.accountsTo||c.lastAccounts;
        const conflict=(c.accountsTo && c.lastAccounts && c.accountsTo!==c.lastAccounts) ||
          (end && (end>asOf || (c.accountsFrom && c.accountsFrom>end)));
        detail.append(row("Last accounts made up to",conflict?"Conflicting dates · check register":end),
          tn("h3","Accounts coverage · "+c.id),
          row("Reported period",conflict?"Conflicting dates · check register":end?(c.accountsFrom||"Start unavailable")+" – "+end:"Unavailable"),
          row("Accounts type",c.accountsType),
          tn("p","Companies House profile checked "+asOf+" UK. Period dates describe coverage only. Verify filing dates and statement values in the accounts. No market valuation is supplied.","val-note"));
        detail.append(tn("h3","Filing deadlines · "+asOf+" UK"),
          terminalTable(["Return","Due","Register flag","Date check"],deadlines.map(d=>[d.label,d.due||"Unknown",d.source,d.state])),
          tn("p","Review exceptions, extensions and recent filings at Companies House. Dates alone do not establish noncompliance.","val-note"));
        if(c.dissolved) detail.append(row("Ceased",c.dissolved));
        if (checkedData.row) {
          detail.append(tb("Add to screener",()=>screener.add(c,data.checked))," · ",
            tb("Add and view formations",()=>screener.add(c,data.checked,true))," · ");
        } else {
          detail.append(tn("p","This legal form is outside the supported private company screen.","val-note"));
        }
        detail.append(tb("Registered charges",()=>request("charges",c.id))," · ",
          connectedLink("Company record ↗",checkedData.officialUrl)," · ",
          connectedLink("Filing history ↗",UKScreen.officialLink(c.id,"filing-history")));
      } else {
        if(data.id!==value) throw Error();
        message.textContent=value+" · "+checkedData.charges.length+
          (checkedData.total===null?" charges shown · total unknown":" of "+checkedData.total+" charges shown")+stamp+
          " · response "+checkedData.evidence.age;
        detail.append(tb("Company profile",()=>request("profile",value))," · ",
          connectedLink("All charges ↗",checkedData.officialUrl),
          tn("p","A registered charge indicates security over assets. It does not give the amount currently owed.","val-note"));
        detail.append(chargeReview(checkedData,base));
      }
    } catch {
      if(!controller.signal.aborted) {clear();registerLinks(action,value,"Register unavailable. Try the official site.");}
    }
  }
  const search=tb("Find companies",()=>request("search",entry.value.trim()));
  const direct=tb("Look up number",()=>{clear();request("profile",entry.value.trim().toUpperCase());});
  const reset=()=>{entry.value="";clear();};
  entry.oninput=()=>clear();
  entry.onkeydown=e=>{
    if(e.key!=="Enter" || e.isComposing || e.repeat) return;
    e.preventDefault();
    const number=/^(?:[0-9]{8}|[a-z]{2}[0-9]{6})$/i.test(entry.value.trim());
    (number?direct:search).click();
  };
  controls.append(entry,search,direct,tb("Clear search",reset));
  host.append(tn("div","UK / COMPANY REGISTRY","eyebrow"),tn("h2","Companies House"),
    tn("p","Search dated selections and the official register. A connected private feed can return current records. Verify the number and filings before linking an issuer.","val-note"),
    controls,message,matches,detail,tn("p","Contains public sector information licensed under the Open Government Licence v3.0.","val-note"),
    connectedLink("Official register ↗",base)," · ",connectedLink("Licence ↗","https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"));
  const parent=$("view-identity");
  const published=showPublishedRegisters(host);
  parent.querySelector(".page-heading").after(host,screener.panel);
  const leave=()=>{reset();screener.clear();};
  new MutationObserver(()=>{if(parent.hidden) leave();}).observe(parent,{attributes:true,attributeFilter:["hidden"]});
  window.addEventListener("storage",e=>{if(!e.key||e.key==="yelsky.quote.device") leave();});
  window.addEventListener("pagehide",leave);
}

// One definition, region, unit, scenario and origin per extract. Calendar-month leads.
function forecastReview(packet,cutoff,actualPolicy) {
  const day=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  const text=s=>typeof s==="string" && s.trim() && s.length<=150;
  const month=s=>Number(s.slice(0,4))*12+Number(s.slice(5,7));
  const ok=v=>Number.isFinite(v) && Math.abs(v)<=1e15;
  const {origin,series,unit,region,scenario,forecasts,actuals}=packet||{};
  if (![origin,series,unit,region,scenario].every(text) || !day(cutoff) ||
      !["First release","Latest known"].includes(actualPolicy) ||
      !Array.isArray(forecasts) || !forecasts.length || !Array.isArray(actuals) || forecasts.length+actuals.length>20000)
    throw Error("Provide one monthly series, unit, origin, region and scenario, with forecasts and actuals.");
  const targets=new Map(),observations=new Map(),seen=new Set();
  for(const [rows,isForecast] of [[forecasts,true],[actuals,false]]) {
    for(const r of rows) {
      if (!day(r?.issued)) throw Error("Invalid issue date.");
      if (r.issued>cutoff) continue;
      if (!text(r.target) || !day(r.target+"-01") || !text(r.source) || !ok(r.value) ||
          (isForecast ? !text(r.edition) || r.target<=r.issued.slice(0,7) : r.target>=r.issued.slice(0,7)))
        throw Error("Check month, edition, source and value. Forecast before target, actual after month end.");
      for (const k of ["series","unit","region","scenario","origin"])
        if (Object.hasOwn(r,k) && r[k]!==packet[k]) throw Error("Mixed series definitions.");
      const key=r.target+"/"+r.issued;
      if (seen.has(key)) throw Error("Duplicate target and issue date.");
      seen.add(key);
      const map=isForecast?targets:observations;
      if (!map.has(r.target)) map.set(r.target,[]);
      map.get(r.target).push(r);
    }
  }
  const rows=[],groups=new Map();
  const byDate=(a,b)=>a.issued.localeCompare(b.issued);
  for(const [target,history] of targets) {
    const actual=observations.get(target)?.sort(byDate).at(actualPolicy==="First release"?0:-1);
    history.sort(byDate);
    history.forEach((r,i)=>{
      const horizon=month(target)-month(r.issued);
      const revision=i?r.value-history[i-1].value:null;
      const error=actual?r.value-actual.value:null;
      const counted=!history[i+1] || history[i+1].issued.slice(0,7)!==r.issued.slice(0,7);
      rows.push({...r,horizon,revision,actual,error,counted});
      if (!counted) return;
      if (!groups.has(horizon)) groups.set(horizon,{horizon,total:0,n:0,sum:0,squares:0,absolute:0});
      const g=groups.get(horizon);
      g.total++;
      if (actual) {g.n++;g.sum+=error;g.squares+=error*error;g.absolute+=Math.abs(error);}
    });
  }
  const metrics=[...groups.values()].sort((a,b)=>a.horizon-b.horizon).map(g=>({
    horizon:g.horizon,n:g.n,total:g.total,mae:g.n?g.absolute/g.n:null,rmse:g.n?Math.sqrt(g.squares/g.n):null,
    bias:g.n?g.sum/g.n:null
  }));
  rows.sort((a,b)=>b.target.localeCompare(a.target) || b.issued.localeCompare(a.issued));
  return {metrics,rows};
}

function mountForecastReview(host) {
  const panel=tn("details"), form=tn("div",undefined,"monitor-controls"), file=tn("input"), date=tn("input"),
    policy=tn("select"), status=tn("p","","val-note"), table=tn("div");
  panel.id="forecast-review";
  file.type="file";file.accept=".json";date.type="date";date.value=date.max=report.as_of;
  status.setAttribute("role","status");
  for(const p of ["First release","Latest known"]) policy.add(new Option(p));
  for(const [name,el] of [["Forecast JSON",file],["Known through",date],["Actual vintage",policy]]) {
    const label=tn("label",name+" ");el.setAttribute("aria-label",name);label.append(el);form.append(label);
  }
  let token=0,packet,offset=0;
  const fmt=v=>v==null?"—":v.toLocaleString("en-US",{maximumFractionDigits:4});
  function draw() {
    table.replaceChildren();status.textContent="";
    if (!packet) return;
    try {
      if (!date.validity.valid) throw Error("Use a date through "+report.as_of);
      const {rows,metrics}=forecastReview(packet,date.value,policy.value);
      if (!rows.length) throw Error("No eligible forecasts at this date.");
      status.textContent=[packet.origin,packet.series,packet.region,packet.unit,packet.scenario,policy.value].join(" · ");
      table.append(terminalTable(["Lead months","Matched / targets","MAE","RMSE","Bias"],
        metrics.map(g=>[g.horizon,g.n+" / "+g.total,fmt(g.mae),fmt(g.rmse),fmt(g.bias)])),
        terminalTable(["Target","Issued","Edition","Lead","Forecast","Revision","Actual","Released","Error","Evaluation","Source","Actual source"],
          rows.slice(offset,offset+15).map(r=>[r.target,r.issued,r.edition,r.horizon,fmt(r.value),fmt(r.revision),fmt(r.actual?.value),
            r.actual?.issued,fmt(r.error),!r.counted?"Superseded":r.actual?"Matched":"Awaiting actual",r.source,r.actual?.source])));
      if (offset) table.append(tb("Earlier page",()=>{offset-=15;draw();}));
      if (offset+15<rows.length) table.append(tb("More forecasts",()=>{offset+=15;draw();}));
    } catch(e) {status.textContent=e.message;}
  }
  function reset(){offset=0;draw();}
  date.oninput=policy.onchange=reset;
  file.onchange=async()=>{
    const seq=++token, item=file.files[0];
    packet=null;reset();
    if (!item) return;
    try {
      if (item.size>5000000) throw Error("Use a file up to 5 MB.");
      const raw=await item.text();
      if (seq!==token) return;
      packet=JSON.parse(raw);
      if (!packet) throw Error("Empty forecast extract.");
      reset();
    } catch(e){if(seq===token) status.textContent=e instanceof SyntaxError?"Invalid forecast JSON.":e.message;}
  };
  form.append(tb("Clear forecasts",()=>{token++;packet=null;file.value="";reset();}));
  const help=tn("details");
  help.append(tn("summary","Monthly forecast fields"),tn("p","Include origin, region, series, unit, scenario, forecasts and actuals. In both arrays use issued (YYYY-MM-DD), target (YYYY-MM), value and source. Include edition in each forecast. Use only comparable series and complete histories. Local files stay in this tab.","val-note"));
  panel.append(tn("summary","Energy and economic forecasts · revisions and accuracy"),form,
    tn("p","Forecast minus actual. Last issue per target and lead month enters accuracy. Revisions compare consecutive issues. Scenarios do not imply probabilities.","val-note"),
    status,table,help);
  host.append(panel);
}


// Review only the returned company-level slice. Filtering does not trigger another request.
function chargeReview(data,base) {
  if ((data.total!==null && (!Number.isSafeInteger(data.total) || data.total<0)) || !Array.isArray(data.charges) ||
      data.charges.length>Math.min(20,data.total??20) || (data.total && !data.charges.length)) throw Error();
  const area=tn("section"), controls=tn("div",undefined,"monitor-controls"), output=tn("div");
  area.id="uk-charge-review";
  const status=tn("p",undefined,"val-note"), scope=tn("select"), kind=tn("select");
  status.setAttribute("role","status");
  const list=data.charges, year=tn("select");
  const kinds=[["fixed","Fixed"],["floating","Floating"],["allAssets","Floating covers all"],
    ["negativePledge","Negative pledge"]];
  function picker(field,title,choices) {
    const label=tn("label",title+" ");
    field.setAttribute("aria-label",title);
    label.append(field);
    field.add(new Option("All",""));
    for (const [key,label] of choices) field.add(new Option(label,key));
    controls.append(label);
  }
  picker(scope,"Charge status",Array.from(new Set(list.map(r=>r.status||"Unknown")),s=>[s,s]));
  picker(kind,"Reported provision",kinds);
  picker(year,"Charge delivery year",Array.from(new Set(list.map(r=>r.filed?.slice(0,4)||"Unknown"))).sort().reverse().map(y=>[y,y]));
  const previous=tb("Previous",()=>{page--;draw();}), next=tb("Next",()=>{page++;draw();});
  const step=5;
  let page=0;
  function draw() {
    const visible=list.filter(r=>(!scope.value || (r.status||"Unknown")===scope.value) &&
      (!year.value || (r.filed?.slice(0,4)||"Unknown")===year.value) &&
      (!kind.value || r[kind.value]===true));
    const count=visible.length;
    previous.disabled=page===0;
    next.disabled=(page+1)*step>=count;
    const offset=page*step;
    status.textContent=(count?"Showing "+(offset+1)+"–"+Math.min(offset+step,count)+" of "+count+" matching":
      "No matching charges in this response")+" · "+list.length+
      (data.total===null?" returned · total unknown":" returned of "+data.total+" registered")+
      ((data.total===null || data.evidence?.partial || list.length<data.total)?" · Partial coverage. See the register for remaining entries.":"");
    output.replaceChildren();
    if (!count) return;
    const lines=visible.slice(offset,offset+step).map(r=>{
      const label=["Charge",r.number,r.status,r.type].filter(Boolean).join(" · ");
      const fields=kinds.filter(([key])=>r[key]===true).map(([,label])=>label);
      const review=(r.created && r.filed && r.created>r.filed) ||
        (r.created && r.satisfied && r.satisfied<r.created) || (r.status==="outstanding" && r.satisfied);
      return [label,r.created||null,r.filed||null,r.satisfied||null,
        fields.join(" · ")||(kinds.some(([key])=>r[key]==null)?"Unreported or incomplete":"None indicated"),review?"Check dates / status":null];
    });
    output.append(terminalTable(["Register status","Created","Delivered","Satisfied","Reported provisions","Review"],lines));
  }
  scope.onchange=kind.onchange=year.onchange=()=>{page=0;draw();};
  controls.append(previous,next);
  area.append(tn("h3","Registered charges · "+data.id),controls,status,output,
    tn("p","Delivery is the filing submission date. Unreported provisions remain unknown. Check the original instrument for entitled parties and collateral. No balance or priority is inferred.","val-note"),
    connectedLink("Parties and particulars at Companies House ↗",base+"company/"+data.id+"/charges"));
  draw();
  return area;
}

// H.15 constant maturities are reference yields. DFF is a separate overnight
// rate and never contributes dates or points to the Treasury curve.
function treasuryWindow(series,checked) {
  const stamp=dailyReceipt(checked);
  if(!stamp) return null;
  const data=checkedDailySeries(series,checked), dates=new Set();
  const points=[
    ["t3m","3M","DGS3MO"],["t2y","2Y","DGS2"],["t10y","10Y","DGS10"],
    ["t30y","30Y","DGS30"],["fedFunds","Fed funds","DFF"]
  ].map(([key,label,id])=>{
    const values=new Map();
    for (const [date,percent] of data[key]||[]) {
      // checkedDailySeries already required exact whole basis points.
      values.set(date,Math.round(percent*100));
      if (key!=="fedFunds") dates.add(date);
    }
    return {label,id,url:"https://fred.stlouisfed.org/series/"+id,values};
  });
  return {checked:stamp.toISOString(),points,dates:[...dates].sort()};
}

function treasuryMoves(windowData,from,to) {
  const {dates,points,checked}=windowData;
  if (!(from<to) || !dates.includes(from) || !dates.includes(to))
    throw Error("Choose two Treasury observation dates in chronological order.");
  const diff=(a,b)=>Number.isFinite(a) && Number.isFinite(b)?a-b:null;
  const shape=bp=>bp===null?"Unavailable":bp<0?"Inverted":bp>0?"Positive":"Flat";
  const yields=points.map(({id,label,url,values})=>{
    const first=values.get(from)??null, last=values.get(to)??null;
    return {id,label,url,first,last,move:diff(last,first)};
  });
  const slopes=[];
  for (const [long,short] of [[2,1],[2,0],[3,2],[1,0],[3,1],[3,0]]) {
    const a=yields[long], b=yields[short];
    const first=diff(a.first,b.first), last=diff(a.last,b.last);
    slopes.push({label:a.label+" − "+b.label,a,b,first,last,move:diff(last,first),
      initial:shape(first),ending:shape(last)});
  }
  return {checked,from,to,yields,slopes};
}

function curveMoveExport(comparison) {
  const {checked,from,to,yields,slopes}=comparison;
  const percent=bp=>bp===null?null:bp/100;
  const receipt=["Federal Reserve via FRED",checked];
  return [
    ["Measure","Label","From date","To date","Unit","From","To","Change bp","From slope","To slope",
      "Series","Reference","Subtract series","Subtract reference","Source","Checked UTC"],
    ...yields.map(r=>[r.id==="DFF"?"Effective overnight rate":"Treasury constant maturity",r.label,from,to,
      "% per annum",percent(r.first),percent(r.last),r.move,null,null,r.id,r.url,null,null,...receipt]),
    ...slopes.map(r=>["Long minus short",r.label,from,to,"bp",r.first,r.last,r.move,
      r.initial,r.ending,r.a.id,r.a.url,r.b.id,r.b.url,...receipt])
  ];
}

function showCurveMoves(panel,series,checked,stamp) {
  panel.replaceChildren();
  const data=treasuryWindow(series,checked);
  if (!data?.dates.length) return;
  panel.append(tn("summary","Treasury curve moves · Compare observation dates"));
  if (data.dates.length<2) {
    panel.append(tn("p","Two distinct Treasury dates are required. Only "+data.dates[0]+" is available.","val-note"));
    return;
  }
  const controls=tn("div",undefined,"monitor-controls"), from=tn("select"), to=tn("select");
  const body=tn("div"), status=tn("p","","val-note");
  status.setAttribute("role","status");
  for (const [label,input] of [["Earlier observation",from],["Later observation",to]]) {
    const wrapper=tn("label",label+" ");
    for (const d of data.dates) input.add(new Option(d,d));
    wrapper.append(input);
    controls.append(wrapper);
    input.onchange=draw;
  }
  from.value=data.dates.at(-2);
  to.value=data.dates.at(-1);
  let active=null;
  const download=tb("Export curve CSV",()=>{
    if (active) terminalCSV(curveMoveExport(active),"treasury-"+active.from+"-"+active.to+".csv");
  });
  controls.append(download);
  function draw() {
    active=null;
    body.replaceChildren();
    download.disabled=true;
    try { active=treasuryMoves(data,from.value,to.value); }
    catch(e) { status.textContent=e.message;return; }
    const {yields,slopes}=active;
    const count=yields.slice(0,4).filter(r=>r.move!==null).length;
    status.textContent=count+" of 4 Treasury changes available · Federal Reserve via FRED · Checked "+stamp;
    const percent=bp=>bp===null?"—":(bp/100).toFixed(2);
    const signed=bp=>bp===null?"—":(bp>0?"+":"")+bp;
    const rateTable=terminalTable(["Annual yield or rate",from.value+" %",to.value+" %","Move bp","Direction","FRED source"],
      yields.map(r=>[r.label,percent(r.first),percent(r.last),signed(r.move),
        r.move===null?"Unavailable":r.move>0?"Up":r.move<0?"Down":"Unchanged",connectedLink(r.id+" ↗",r.url)]));
    const slopeTable=terminalTable(["Long − short",from.value+" bp",to.value+" bp","Change bp","Earlier slope","Later slope"],
      slopes.map(r=>[r.label,signed(r.first),signed(r.last),signed(r.move),r.initial,r.ending]));
    for (const table of [rateTable,slopeTable]) {
      for (const row of table.querySelectorAll("tr")) {
        for (const i of [1,2,3]) row.cells[i].style.textAlign="right";
      }
      body.append(table);
    }
    body.append(tn("p","Changes use later minus earlier. Each slope uses two yields on the same date. A negative slope is inverted. A dash or blank export cell means unavailable. No missing dates are filled.","val-note"));
    download.disabled=false;
  }
  panel.append(controls,status,body,tn("p","H.15 constant maturities are reference yields. The effective federal funds rate is shown separately. These latest published observations exclude security prices and historical release vintages.","val-note"));
  draw();
}

// Scheduled 2025 decisions. Rates are integer basis points. Effective dates
// below come only from the linked release, implementation note or official Bank Rate history.
function bankDecisions2025() {
  const day=s=>s?"2025-"+s.slice(0,2)+"-"+s.slice(2):null;
  const fed="https://www.federalreserve.gov/newsevents/pressreleases/monetary2025";
  const ecb="https://www.ecb.europa.eu/press/pr/date/2025/html/ecb.mp25";
  const bankRateHistory="https://www.bankofengland.co.uk/boeapps/database/Bank-Rate.asp";
  const boe="https://www.bankofengland.co.uk/monetary-policy-summary-and-minutes/2025/";
  return [
    ...[["0129","0130",425,425],["0319","0320",425,425],["0507","0508",425,425],
      ["0618","0620",425,425],["0730","0731",425,425],["0917","0918",425,400],
      ["1029","1030",400,375],["1210","1211",375,350]]
      .map(([d,e,before,after])=>({bank:"Federal Reserve",measure:"Federal funds target range",
        meeting:day(d),published:day(d),effective:day(e),before,after,width:25,
        source:fed+d+"a.htm",note:fed+d+"a1.htm"})),
    ...[["0130","0205",300,275,"530b29e622"],["0306","0312",275,250,"d4340800b3"],
      ["0417","0423",250,225,"42727d0735"],["0605","0611",225,200,"3b5f67d007"],
      ["0724",null,200,200,"50bc70e13f"],["0911",null,200,200,"6afb7a9490"],
      ["1030",null,200,200,"cf0540b5c0"],["1218",null,200,200,"58b0e415a6"]]
      .map(([d,e,before,after,id])=>({bank:"ECB",measure:"Deposit facility",
        meeting:day(d),published:day(d),effective:day(e),before,after,width:0,
        source:ecb+d+"~"+id+".en.html"})),
    ...[["0205","0206",475,450,"february","0206"],["0319","0320",450,450,"march",null],
      ["0507","0508",450,425,"may","0508"],["0618","0619",425,425,"june",null],
      ["0806","0807",425,400,"august","0807"],["0917","0918",400,400,"september",null],
      ["1105","1106",400,400,"november",null],["1217","1218",400,375,"december","1218"]]
      .map(([m,d,before,after,month,e])=>({bank:"Bank of England",measure:"Bank Rate",
        meeting:day(m),published:day(d),effective:day(e),before,after,width:0,
        history:e?bankRateHistory:null,source:boe+month+"-2025"}))
  ];
}

function policyWindow(bank,from,to,cutoff) {
  const valid=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  const archive=bankDecisions2025();
  const banks=[...new Set(archive.map(r=>r.bank))].filter(b=>bank==="All" || b===bank);
  if(!banks.length || ![from,to,cutoff].every(valid) || from>to || from<"2025-01-01" ||
      to>"2025-12-31" || to>=cutoff) throw Error("Choose 2025 announcement dates before the report date.");
  const rows=archive.filter(r=>banks.includes(r.bank) && from<=r.published && r.published<=to)
    .sort((a,b)=>b.published.localeCompare(a.published)||a.bank.localeCompare(b.bank));
  const totals=banks.map(name=>{
    const selected=rows.filter(r=>r.bank===name);
    const delta=selected.length?selected.reduce((n,r)=>n+r.after-r.before,0):null;
    return {name,count:selected.length,delta};
  });
  return {rows,totals};
}

function policyDesk(cutoff) {
  const box=tn("details"), controls=tn("div",undefined,"monitor-controls"), output=tn("div");
  box.id="policy-decisions";
  box.append(tn("summary","Central bank policy decisions · 2025 archive"));
  const last=Date.parse(cutoff);
  if(!Number.isFinite(last) || new Date(last).toISOString().slice(0,10)!==cutoff || cutoff<="2025-01-01") {
    box.append(tn("p","No eligible decisions for this report date."));
    return box;
  }
  const end=cutoff>"2025-12-31"?"2025-12-31":new Date(last-86400000).toISOString().slice(0,10);
  function control(name,node) {
    const label=tn("label",name+" ");
    label.append(node);
    controls.append(label);
    node.setAttribute("aria-label",name);
    node.oninput=draw;
    return node;
  }
  const bank=control("Central bank",tn("select"));
  for(const b of ["All",...new Set(bankDecisions2025().map(r=>r.bank))]) bank.add(new Option(b));
  const from=control("Announced from",tn("input")),to=control("Announced through",tn("input"));
  for(const field of [from,to]) {
    field.type="date"; field.min="2025-01-01"; field.max=end;
  }
  from.value=from.min;to.value=end;
  function rate(bp,width) {
    return (bp/100).toFixed(2)+(width?"–"+((bp+width)/100).toFixed(2):"");
  }
  const signed=n=>n>0?"+"+n:String(n);
  function link(label,url) {
    const a=tn("a",label);
    a.href=url;a.target="_blank";a.rel="noopener noreferrer";
    return a;
  }
  function draw() {
    output.replaceChildren();
    let result;
    try {result=policyWindow(bank.value,from.value,to.value,cutoff);}
    catch(err) {output.append(tn("p",err.message));return;}
    output.append(tn("p",result.totals.map(t=>t.name+" · "+(t.count?
      t.count+" decisions · "+signed(t.delta)+" bp net":"No decision in this period")).join("   /   "),"val-note"));
    if(!result.rows.length) return;
    output.append(terminalTable(["Bank and instrument","Meeting ended","Announced","Effective","Prior %","New %","Change (bp)","Source"],
      result.rows.map(r=>{
        const source=tn("span");
        source.append(link("Decision",r.source));
        if(r.note) source.append(" · ",link("Implementation",r.note));
        if(r.history) source.append(" · ",link("Bank Rate history",r.history));
        const name=tn("div",r.bank);
        name.append(tn("br"),tn("small",r.measure));
        const delta=r.after-r.before;
        return [name,r.meeting,r.published,r.effective||"Unspecified",rate(r.before,r.width),rate(r.after,r.width),
          delta===0?"Hold · 0":(delta>0?"Raise · ":"Cut · ")+signed(delta),source];
      })));
  }
  box.append(controls,tn("p","Historical policy decisions by announcement date. Rates in percent per year. "+
    "Changes in basis points apply to both US range endpoints. Effective dates appear only when stated by the bank. "+
    "These are policy settings, separate from daily traded rates.","val-note"),output);
  draw();
  return box;
}

// H.4.1 tables 5 and 1 (Wednesday column) and ECB weekly balances.
// Observation, publication, total assets, reserves, lending and absorption.
// Dates are explicit because holidays shift publication.
function liquidityHistory(bank,before,reportDate) {
  const valid=date=>typeof date==="string" && /^\d{4}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date;
  if(!valid(before) || !valid(reportDate) || before>reportDate)
    throw Error("Enter a publication cutoff no later than the report date.");
  if(bank!=="Federal Reserve" && bank!=="Eurosystem") throw Error("Choose a banking system.");
  const fed=bank==="Federal Reserve";
  const levels=fed?[
    ["2026-10-28","2026-10-29",6745635,2895236,9538,325837],
    ["2026-11-04","2026-11-05",6748145,2962804,9219,334503],
    ["2026-11-11","2026-11-12",6758867,2969977,9268,336253],
    ["2026-11-18","2026-11-19",6741452,3001790,9055,317043],
    ["2026-11-25","2026-11-27",6732044,2928659,8886,327128],
    ["2026-12-02","2026-12-03",6737773,2911233,9125,334139],
    ["2026-12-09","2026-12-10",6743107,3042910,8859,329877],
    ["2026-12-16","2026-12-17",6749679,2919473,8921,339458]
  ]:[
    ["2026-10-23","2026-10-27",5934983,327018,113,1943141],
    ["2026-10-30","2026-11-03",5945410,343389,195,1899463],
    ["2026-11-06","2026-11-10",5913173,370074,70,1897040],
    ["2026-11-13","2026-11-17",5906258,350511,5,1915012],
    ["2026-11-20","2026-11-24",5923063,330951,49,1921568],
    ["2026-11-27","2026-12-01",5917480,339766,37,1851609],
    ["2026-12-04","2026-12-08",5891667,343563,16,1869469],
    ["2026-12-11","2026-12-15",5898671,338672,55,1864567]
  ];
  return levels.filter(([,issued])=>issued<before).map(([observed,issued,...balances])=>{
    const stamp=issued.replaceAll("-","");
    const url=fed?"https://www.federalreserve.gov/releases/h41/"+stamp+"/":
      "https://www.ecb.europa.eu/press/annual-reports-financial-statements/wfs/2026/html/ecb.fst"+stamp.slice(2)+".en.html";
    return {observed,issued,balances,url};
  });
}

function liquidityDesk(reportDate) {
  const box=tn("details"),controls=tn("div",undefined,"monitor-controls"),output=tn("div");
  box.id="central-bank-liquidity";
  box.append(tn("summary","Central bank liquidity · 2026 historical statements"),controls,output);
  function control(name,field,update) {
    const label=tn("label",name+" ");
    field.setAttribute("aria-label",name);
    field.oninput=update;
    label.append(field);
    controls.append(label);
    return field;
  }
  const bank=control("Banking system",tn("select"),reset);
  for(const name of ["Federal Reserve","Eurosystem"]) bank.add(new Option(name));
  const before=control("Published before",tn("input"),reset);
  before.type="date";
  before.value=before.max=reportDate;
  const start=control("First balance date",tn("select"),draw);
  const end=control("Last balance date",tn("select"),draw);
  let history;
  function reset() {
    output.replaceChildren();
    for(const field of [start,end]) {
      field.replaceChildren();
      field.disabled=true;
    }
    history=[];
    try {history=liquidityHistory(bank.value,before.value,reportDate);}
    catch(err) {output.append(tn("p",err.message));return;}
    if(!history.length) {
      output.append(tn("p","No archived statement published before this date."));
      return;
    }
    for(const field of [start,end]) {
      for(const item of history) field.add(new Option(item.observed));
      field.disabled=history.length===1;
    }
    end.selectedIndex=history.length-1;
    draw();
  }
  function draw() {
    output.replaceChildren();
    const first=history[start.selectedIndex],last=history[end.selectedIndex],single=history.length===1;
    if(!first || !last || (!single && first.observed>=last.observed)) {
      output.append(tn("p","Choose two balance dates in chronological order."));
      return;
    }
    const fed=bank.value==="Federal Reserve",units=fed?"USD millions":"EUR millions";
    const measures=fed?["Total assets","Reserve balances with Federal Reserve Banks","Primary credit","Reverse repurchase agreements"]:
      ["Total assets","Current accounts covering the minimum reserve system","Marginal lending facility","Deposit facility"];
    const note=fed?"Federal Reserve H.4.1 · Wednesday balances from tables 5 and 1. Primary credit is discount window lending.":
      "ECB weekly statement · Friday balances. Current accounts exclude deposits in the deposit facility.";
    const links=tn("p");
    for(const item of single?[first]:[first,last]) {
      const a=tn("a",bank.value+" · "+item.observed+" · published "+item.issued);
      a.href=item.url;
      a.target="_blank";
      a.rel="noopener noreferrer";
      if(links.childNodes.length) links.append(" / ");
      links.append(a);
    }
    const number=value=>value.toLocaleString("en-US");
    output.append(tn("p",note+" "+(single?"One statement available. Change requires two dates.":
      "Change is the last reported balance less the first, including any valuation effects."),"val-note"),
      terminalTable(single?[units,first.observed]:[units,first.observed,last.observed,"Change"],
        measures.map((name,i)=>{
          const a=first.balances[i],b=last.balances[i];
          return single?[name,number(a)]:[name,number(a),number(b),(b>a?"+":"")+number(b-a)];
        })),links);
  }
  reset();
  return box;
}
