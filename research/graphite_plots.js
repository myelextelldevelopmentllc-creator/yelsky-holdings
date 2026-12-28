// Explicitly scoped to the current browser session. Never infer a high or low from a close.
const GraphitePlots = (() => {
  const finite = Number.isFinite;
  const fields = ["date", "open", "high", "low", "close", "volume"];
  function parse(text, curve, cutoff, index=false) {
    const lines = text.trim().split(/\r?\n/);
    const columns = lines.shift().toLowerCase().trim();
    const keys = curve ? ["date", "months", "yield_pct"] : index ? fields.slice(0,5) : fields;
    if (columns !== keys.join(",") || !lines.length || lines.length > 10000)
      throw Error("Expected " + keys.join(",") + " and 1–10,000 rows.");
    const seen = new Set();
    const points = lines.map(line => {
      const cells = line.split(",").map(v => v.trim());
      const date = cells[0];
      if (cells.length !== keys.length || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          !finite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date || date > cutoff)
        throw Error("Check the ISO dates, column count and decision cutoff.");
      const row = index ? {date,volume:null} : {date};
      for (const [i,k] of keys.entries()) if (i) {
        if (!/^-?\d+(\.\d+)?$/.test(cells[i]) || !finite(+cells[i]) || Math.abs(+cells[i]) > 1e15)
          throw Error("Missing or invalid numeric value.");
        row[k] = +cells[i];
      }
      if (curve) {
        if (!Number.isInteger(row.months) || row.months < 1 || row.months > 1200)
          throw Error("Use positive maturities in months.");
      } else if (row.low <= 0 || row.low > Math.min(row.open,row.close) ||
          row.high < Math.max(row.open,row.close) || (!index && (row.volume < 0 || !Number.isInteger(row.volume))))
        throw Error("Invalid OHLC range or share volume.");
      const key = curve ? row.months : date;
      if (seen.has(key)) throw Error("Duplicate observation.");
      seen.add(key);
      return row;
    });
    if (curve && points.some(p => p.date !== points[0].date)) throw Error("Import one curve date at a time.");
    return points.sort((a,b) => curve ? a.months-b.months : a.date.localeCompare(b.date));
  }
  function enterIndex(text, meta, through) {
    const validDay=d=>typeof d==="string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && finite(Date.parse(d)) &&
      new Date(d).toISOString().slice(0,10)===d;
    if(!validDay(through) || !validDay(meta.date) || meta.date>through)
      throw Error("Use a source edition date on or before the report cutoff.");
    function credit(value,max) {
      if(typeof value!=="string" || !value.trim() || value.length>max ||
          /^[=+@-]/.test(value.trim()) || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value))
        throw Error("Supply a plain index name and publisher credit.");
      return value.trim();
    }
    const name=credit(meta.name,80),publisher=credit(meta.publisher,512);
    // A printed citation only. No requests, redirects or remote resources.
    const source=credit(meta.source,512);
    if(!/^https:\/\/[^\s?#\\]+$/.test(source) || source.includes("@"))
      throw Error("Use a public HTTPS catalog URL without credentials, query or fragment.");
    const link=new URL(source);
    if(!link.hostname || link.username || link.password) throw Error("Check the public source URL.");
    return {name,publisher,source,date:meta.date,unit:"index points",entered:true,
      points:entered(text,meta.date,true)};
  }
  function enterBars(text,through) {return entered(text,through,false);}
  function entered(text,through,index) {
    const columns=index?fields.slice(0,5):fields;
    if (typeof text!=="string" || text.length>2000000 || !text.trim()) throw Error("Supply at most 2 million characters of daily bars.");
    const lines=text.replace(/\r\n?/g,"\n").replace(/\n+$/,"").split("\n");
    const header=lines[0].split(/[,\t]/).map(v=>v.trim().toLowerCase()).join(",");
    if (header===columns.join(",")) lines.shift();
    if (!lines.length) throw Error("Supply at least one bar.");
    const delimiter=lines[0].includes("\t")?"\t":",";
    const body=lines.map(line=>{
      const cells=line.split(delimiter);
      if (cells.length!==columns.length || cells.some(c=>!c.trim() || (delimiter==="\t" && c.includes(","))))
        throw Error("Use "+columns.length+" nonempty columns and plain decimals.");
      return cells.map(c=>c.trim()).join(",");
    });
    body.unshift(columns.join(","));
    return parse(body.join("\n"),false,through,index);
  }
  function resample(points, interval) {
    if (interval === "day") return points;
    const result = [];
    let lastKey;
    for (const p of points) {
      const d = new Date(p.date);
      d.setUTCDate(d.getUTCDate() - (d.getUTCDay()+6)%7);
      const key = interval === "week" ? d.toISOString().slice(0,10) : p.date.slice(0,7);
      if (key !== lastKey) result.push({...p});
      else {
        const item = result.at(-1);
        item.date = p.date;
        item.high = Math.max(item.high,p.high);
        item.low = Math.min(item.low,p.low);
        item.close = p.close;
        item.volume = item.volume==null || p.volume==null ? null : item.volume+p.volume;
        if (item.volume!==null && !Number.isSafeInteger(item.volume)) throw Error("Volume exceeds precise numeric range.");
      }
      lastKey = key;
    }
    return result;
  }
  function relative(a,b) {
    const other = new Map(b.map(p => [p.date,p.close]));
    const both = a.filter(p => other.has(p.date));
    return both.map(p => ({date:p.date, value:100*(p.close/both[0].close - other.get(p.date)/other.get(both[0].date))}));
  }
  // The visible end day is the decision boundary. Warm-up can precede the viewport.
  function dailyStudies(points, reference, through) {
    const bars = points.filter(p => p.date <= through);
    if (!bars.length) return null;
    const end = bars.at(-1).date, start = new Date(Date.parse(end)-364*86400000).toISOString().slice(0,10);
    const window = bars.filter(p => p.date > start);
    const high = window.reduce((a,b)=>a.high>b.high?a:b);
    const low = window.reduce((a,b)=>a.low<b.low?a:b);
    const months = new Map(), pairs = [];
    let atr = 0, continuous = true;
    const atrByDate = new Map(), firstDay=Date.parse(bars[0].date);
    const market = new Map();
    let firstPair=null, lastPair=null, referenceEnd=null;
    for(const point of reference) {
      if(point.date>end) break;
      referenceEnd=point.date;
    }
    for (let i=1;i<reference.length && reference[i].date<=end;i++) {
      const a=reference[i-1], b=reference[i];
      market.set(a.date+"/"+b.date,b.close/a.close-1);
    }
    for (const [i,p] of bars.entries()) {
      const prev = bars[i-1], close = prev?.close ?? p.close;
      const tr = Math.max(p.high,close)-Math.min(p.low,close);
      atr = i<14 ? atr+tr : (13*atr+tr)/14;
      if (i===13) atr /= 14;
      // Same daily cadence as TerminalMath.dailyWindow, over each prefix in linear time.
      const day=Date.parse(p.date);
      if (prev && day-Date.parse(prev.date)>7*86400000) continuous=false;
      atrByDate.set(p.date, i>=13 && continuous && day-firstDay<=i*2*86400000 ? atr : null);
      const r = prev && market.get(prev.date+"/"+p.date);
      if (Number.isFinite(r)) {
        firstPair ??= prev.date;
        lastPair=p.date;
        pairs.push([r,p.close/close-1]);
      }
      const m = +p.date.slice(0,4)*12 + Number(p.date.slice(5,7))-1;
      months.set(m,p);
    }
    const season = Array.from({length:12},()=>[]), seasonalYears = new Map();
    const terminalMonth = +end.slice(0,4)*12 + Number(end.slice(5,7))-1;
    // Require adjacent month ends and a subsequent month. Exclude the terminal month.
    for (const [m,p] of months) {
      const before = months.get(m-1);
      const year = p.date.slice(0,4);
      if (!seasonalYears.has(year)) seasonalYears.set(year,Array(12).fill(null));
      const reason=m===terminalMonth?"Terminal month":!before?"Previous month missing":
        !months.has(m+1)?"Following month missing":"";
      const value=!reason && before.close>0 && p.close>0 ? 100*(p.close/before.close-1) : null;
      const valid=finite(value);
      seasonalYears.get(year)[m%12]={date:p.date,from:before?.date,
        value:valid?value:null, reason:valid?"":reason||"Invalid close"};
      if (valid) season[m%12].push(value);
    }
    const n = pairs.length;
    const mx = pairs.reduce((s,p)=>s+p[0],0)/n, my = pairs.reduce((s,p)=>s+p[1],0)/n;
    const variance = pairs.reduce((s,[x])=>s+(x-mx)**2,0);
    const cov = pairs.reduce((s,[x,y])=>s+(x-mx)*(y-my),0);
    // Coincident last prices alone do not establish a shared final return.
    const aligned=lastPair===end;
    const beta = aligned && n>=30 && variance>1e-15 ? cov/variance : null;
    return {end, start, high, low, observations:window.length, short:bars[0].date>start,
      atr:bars.length>=14?atr:null, atrByDate, beta, n, season, seasonalYears, firstPair, lastPair, referenceEnd, aligned};
  }
  // One result per eligible day. The plot cursor reads this prefix, never a
  // shifted value from the future. Resampled bars are only used for display.
  function datedIndicators(points, through) {
    const day = d => typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
      finite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
    if (!day(through) || !Array.isArray(points) || points.length>10000)
      throw Error("Check the daily study cutoff and bar count.");
    const rows=[], days=[], flow=[];
    let start=0, obv=0, tr=0, plus=0, minus=0, dxCount=0, adx=0;
    function range(i,n) {
      if (i-start+1<n) return null;
      let low=Infinity,high=-Infinity;
      for(let j=i-n+1;j<=i;j++) {
        low=Math.min(low,points[j].low);
        high=Math.max(high,points[j].high);
      }
      return {low,high,mid:(low+high)/2};
    }
    // H+L determines the directional winner. H+L+C determines the money
    // flow sign. Resolve close calls in the decimal precision of the bars
    // so a tie never becomes a move and a real small tick survives.
    function direction(a,b,withClose) {
      const x=a.high+a.low+(withClose?a.close:0), y=b.high+b.low+(withClose?b.close:0);
      if (Math.abs(x-y)>4*Number.EPSILON*Math.max(x,y)) return Math.sign(x-y);
      const fields=withClose?["high","low","close"]:["high","low"];
      if(fields.every(k=>a[k]===b[k])) return 0;
      const terms=[a,b].flatMap(p=>fields.map(key=>{
        const [digits,exponent]=p[key].toExponential().split("e");
        const parts=digits.split(".");
        return [BigInt(parts.join("")),Number(exponent)-(parts[1]?.length||0)];
      }));
      const base=Math.min(...terms.map(t=>t[1]));
      const diff=terms.reduce((sum,[mantissa,power],j)=>
        sum+(j<fields.length?mantissa:-mantissa)*10n**BigInt(power-base),0n);
      return diff===0n?0:diff>0n?1:-1;
    }
    for(const [i,p] of points.entries()) {
      if(!day(p?.date) || (i && p.date<=points[i-1].date))
        throw Error("Use unique daily observations in ascending order.");
      if(p.date>through) continue;
      if(![p.low,p.high,p.open,p.close].every(x=>finite(x)&&x>0&&x<=1e15) ||
          p.low>Math.min(p.open,p.close) || p.high<Math.max(p.open,p.close) ||
          (p.volume!=null && (!Number.isSafeInteger(p.volume)||p.volume<0||p.volume>1e15)))
        throw Error("Invalid daily study price range or volume.");
      days.push(Date.parse(p.date)/86400000);
      // Restart after a long gap or a clearly sparse 14-observation window.
      if((i && days[i]-days[i-1]>7) || (i-start>=13 && days[i]-days[i-13]>26)) {
        start=i;
        obv=tr=plus=minus=dxCount=adx=0;
      }
      const age=i-start, prev=points[i-1], r=range(i,14);
      const dense=age>0 && (age>=13 || days[i]-days[start]<=2*age);
      const k=r && r.high>r.low ? 100*(p.close-r.low)/(r.high-r.low) : null;
      const d=age>=15 && [rows[i-2].k,rows[i-1].k,k].every(finite)
        ? (rows[i-2].k+rows[i-1].k+k)/3 : null;
      if (p.volume==null) obv=null;
      if(age) {
        const up=p.high-prev.high, down=prev.low-p.low, move=direction(p,prev,false);
        const smooth=(prior,x)=>age<=14 ? prior+x : prior*13/14+x;
        tr=smooth(tr,Math.max(p.high,prev.close)-Math.min(p.low,prev.close));
        plus=smooth(plus,up>0 && move>0?up:0);
        minus=smooth(minus,down>0 && move<0?down:0);
        if(age>=14) {
          // The common true-range divisor cancels in the DX ratio.
          if(tr>0 && plus+minus>0) {
            const dx=100*Math.abs(plus-minus)/(plus+minus);
            adx=dxCount<14 ? adx+dx/14 : (13*adx+dx)/14;
            dxCount++;
          } else dxCount=adx=0;
        }
        if(obv!==null) {
          const total=obv+Math.sign(p.close-prev.close)*p.volume;
          obv=Number.isSafeInteger(total)?total:null;
        }
        const price=(p.high+p.low+p.close)/3;
        flow[i]=p.volume==null ? null : direction(p,prev,true)*price*p.volume;
      }
      let mfi=null;
      if(age>=14) {
        let inflow=0,outflow=0;
        for(let j=i-13;j<=i;j++) {
          if(!finite(flow[j])) {inflow=outflow=0;break;}
          if(flow[j]>0) inflow+=flow[j];
          else outflow-=flow[j];
        }
        if(inflow+outflow>0) mfi=100*inflow/(inflow+outflow);
      }
      const roc=age>=12 ? 100*(p.close/points[i-12].close-1) : null;
      const lag=age>=26?rows[i-26]:null;
      // Senkou spans at t use t−26. Chikou is today's known close
      // paired with its plotting date, never written into a past row.
      rows.push({date:p.date,from:points[start].date,k,d,adx:dxCount>=14?adx:null,
        obv:dense?obv:null,
        mfi,roc:dense && finite(roc)?roc:null,conversion:dense ? range(i,9)?.mid??null : null,
        base:range(i,26)?.mid??null,
        spanA:lag?.base!=null && lag.conversion!=null ? (lag.conversion+lag.base)/2 : null,
        spanB:lag ? range(i-26,52)?.mid??null : null,
        lagDate:lag?.date??null,lagClose:lag?p.close:null});
    }
    return rows;
  }
  return {parse, resample, relative, dailyStudies, enterBars, enterIndex, datedIndicators};
})();

// The public snapshot contains revised observations, not historical vintages.
function gpTreasuryDates({series,checked},now=Date.now()) {
  const instant=Date.parse(checked);
  if (typeof checked!=="string" || !/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(checked) ||
      !Number.isFinite(instant) || instant>now ||
      new Date(checked.slice(0,10)).toISOString().slice(0,10)!==checked.slice(0,10))
    throw Error("Invalid publication check time.");
  const clean=checkedDailySeries(series,checked);
  const tenors=[["t3m","DGS3MO","3 mo"],["t2y","DGS2","2 yr"],["t10y","DGS10","10 yr"],["t30y","DGS30","30 yr"]];
  const columns=tenors.map(([key])=>new Map(clean[key] || []));
  const dates=new Map();
  for (const date of [...columns[0].keys()].reverse()) {
    if (columns.every(col=>col.has(date))) {
      dates.set(date,tenors.map(([,id,label],i)=>({date:label,value:columns[i].get(date),id})));
    }
  }
  return {checked:new Date(instant).toISOString(),dates};
}

let refreshGraphitePlots = () => {};
function initGraphitePlots() {
  mountConstituents();
  mountIntradaySample();
  mountSourceSpread();
  $("gp").hidden = false;
  const mode = $("gp-mode"), interval = $("gp-interval"), range = $("gp-window");
  const host = $("gp-plot"), output = $("gp-output"), status = $("gp-source");
  const inputs = new Map();
  const tools=tn("div",undefined,"gp-tools"), day=tn("select"), origin=tn("select");
  const privateCurve=new Option("Private CSV","private");
  origin.id="gp-curve-origin";
  day.id="gp-curve-date";
  origin.add(new Option("US Treasury","public"));
  origin.add(privateCurve);
  privateCurve.disabled=true;
  const curveLabel=tn("label","Curve"), dateLabel=tn("label","Observed");
  curveLabel.append(origin);
  dateLabel.append(day);
  let treasury, loading=false, attempted=false;
  const reload=tb("Refresh Treasury",async()=>{
    if (loading) return;
    attempted=loading=true;
    treasury=undefined;
    day.replaceChildren();
    refreshGraphitePlots();
    try {
      const res=await fetch(priceHost+"/series",{credentials:"omit",redirect:"error",cache:"no-store",
        referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)});
      if (!res.ok) throw Error();
      treasury=gpTreasuryDates(await res.json());
      for (const date of treasury.dates.keys()) day.add(new Option(date,date));
    } catch {
      treasury=undefined;
    } finally {
      loading=false;
      if (mode.value==="Sovereign curve" && origin.value==="public") refreshGraphitePlots();
    }
  });
  reload.id="gp-curve-refresh";
  tools.append(curveLabel,dateLabel,reload);
  status.before(tools);
  day.onchange=origin.onchange=()=>refreshGraphitePlots();

  initEquityDivider();
  const average=$("gp-average"),back=$("gp-back"),forward=$("gp-forward"),expand=$("gp-expand");
  let offset=0, previousContext="", repaint;
  function zoom(on) {
    $("gp").classList.toggle("expanded",on);
    expand.setAttribute("aria-pressed",String(on));
    expand.textContent=on?"Restore":"Expand";
    if(!on && expand.offsetWidth) expand.focus({preventScroll:true});
    // Do not leave background navigation reachable under the expanded chart.
    for(const node of document.querySelectorAll(".topline,#shell-tools,#shell-inspector,.equity-context,[data-terminal-panel=charts]>:not(#gp),.research-status"))
      node.inert=on;
    repaint?.();
  }
  expand.onclick=()=>zoom(!$("gp").classList.contains("expanded"));
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape" && $("gp").classList.contains("expanded")) zoom(false);
  });
  const observer=new ResizeObserver(()=>{
    if(repaint && host.clientWidth>0) repaint();
  });
  observer.observe(host);
  average.onchange=()=>refreshGraphitePlots();
  function pan(direction) {
    offset=Math.max(0,offset+direction*Math.ceil(Number(range.value)/2));
    refreshGraphitePlots();
  }
  back.onclick=()=>pan(1);
  forward.onclick=()=>pan(-1);
  for (const view of ["Financials","Candles","OHLC","Line","Area","Volume","Relative","Sovereign curve",
    "Sector","Correlation","Drawdown","Allocation","Economics","Factors"]) mode.add(new Option(view, view));
  const revisions={price:0,benchmark:0,curve:0,index:0};
  const instrument=tn("select"), instrumentLabel=tn("label","Series");
  instrument.id="gp-instrument";
  instrument.append(new Option("Ticker","ticker"),new Option("Index","index"));
  instrumentLabel.append(instrument);
  mode.closest("label").after(instrumentLabel);
  const indexViews=["Candles","OHLC","Area","Line","Drawdown"];
  const indexActive=()=>instrument.value==="index" && indexViews.includes(mode.value);
  instrument.onchange=()=>{offset=0; refreshGraphitePlots();};
  const local=$("gp-load"), entry=tn("textarea"), kindSelect=tn("select");
  const entryBar=tn("div",undefined,"gp-tools"), instructions=tn("p",undefined,"val-note");
  let entryKey;
  entry.id="gp-entry";
  entry.rows=3;
  entry.autocomplete="off";
  entry.spellcheck=false;
  entry.style.width="100%";
  entry.setAttribute("aria-label","Daily price observations");
  kindSelect.setAttribute("aria-label","Daily price target");
  kindSelect.append(new Option("Selected ticker","price"),new Option("Reference series","benchmark"),new Option("Index points","index"));
  const metadata=tn("div",undefined,"gp-tools");
  metadata.hidden=true;
  function field(key,title,type="text") {
    const label=tn("label",title), el=tn("input");
    el.id="gp-index-"+key;
    el.type=type;
    el.autocomplete="off";
    el.oninput=beginEntry;
    label.append(el);
    metadata.append(label);
    return el;
  }
  const indexName=field("name","Index"), publisher=field("publisher","Attribution"),
    catalog=field("source","Public catalog","url"), edition=field("date","Edition date","date");
  edition.max=report.as_of;
  instructions.textContent="Paste USD bars with tabs or commas in date, open, high, low, close, volume order. "+
    "Optional header. Use matching price bases. No splitting, dividend adjustment or missing-day fill is applied.";
  const priceGuide=instructions.textContent;
  function beginEntry(){
    revisions[kindSelect.value]++;
    local.textContent=entry.value?"Draft only. Apply bars to replace the active series.":"";
  }
  entry.oninput=beginEntry;
  kindSelect.onchange=()=>{
    entry.value="";
    metadata.hidden=kindSelect.value!=="index";
    instructions.textContent=metadata.hidden ? priceGuide :
      "Paste daily price index points as date, open, high, low, close. No volume. Include publisher credit, a public HTTPS catalog URL without query and edition date. Private session only. No source fetch or adjustment.";
    beginEntry();
  };
  const apply=tb("Apply bars",()=>{
    const kind=kindSelect.value, row=terminalState.selected;
    const key=kind==="price"?entryKey:"benchmark";
    if (kind!=="index" && (!row || entryKey!==securityKey(row))) {
      local.textContent="Select a ticker before entering data.";
      return;
    }
    revisions[kind]++;
    try {
      const input=kind==="index" ? GraphitePlots.enterIndex(entry.value,
        {name:indexName.value,publisher:publisher.value,source:catalog.value,date:edition.value},report.as_of) :
        {name:kind==="price"?"Entered USD bars":"Entered reference",
          points:GraphitePlots.enterBars(entry.value,report.as_of),entered:true};
      inputs.set(key,input);
      if(kind!=="benchmark") instrument.value=kind==="index"?"index":"ticker";
      entry.value="";
      local.textContent=input.points.length+" entered rows for "+key+".";
      offset=0;
      if (kind!=="benchmark") mode.value="Candles";
      refreshGraphitePlots();
    } catch (error) {
      local.textContent="Entry rejected. "+error.message+" Existing series unchanged.";
    }
  });
  const remove=tb("Clear bars",()=>{
    const kind=kindSelect.value;
    revisions[kind]++;
    const key=kind==="price"?entryKey:"benchmark";
    inputs.delete(key);
    entry.value="";
    if(kind==="index"){
      for(const el of [indexName,publisher,catalog,edition]) el.value="";
      instrument.value="ticker";
    }
    local.textContent=kind==="price"?"Selected ticker bars cleared.":kind==="index"?"Index cleared.":"Reference bars cleared.";
    refreshGraphitePlots();
  });
  entryBar.append(kindSelect,apply,remove);
  local.before(instructions,metadata,entry,entryBar);
  for (const kind of ["price","benchmark","curve"]) {
    const input = $("gp-" + kind);
    input.onchange = async () => {
      const file = input.files[0], row = terminalState.selected;
      if (!file) return;
      const id = ++revisions[kind], key = kind === "price" ? securityKey(row || {}) : kind;
      try {
        if (kind === "price" && !row) throw Error("Select a ticker before importing prices.");
        if (file.size > 2000000) throw Error("Maximum file size is 2 MB.");
        const points = GraphitePlots.parse(await file.text(),kind === "curve",report.as_of);
        if (revisions[kind] !== id) return;
        if (kind!=="curve" && kind===kindSelect.value) entry.value="";
        offset=0;
        inputs.set(key,{name:file.name,points});
        $("gp-load").textContent = file.name + " · " + points.length + " rows for " + key;
        if (kind === "curve") {
          privateCurve.disabled=false;
          origin.value="private";
          mode.value="Sovereign curve";
        }
        if (kind === "price" && row === terminalState.selected) {
          instrument.value="ticker";
          mode.value="Candles";
        }
        refreshGraphitePlots();
      } catch (error) {
        if (id === revisions[kind]) $("gp-load").textContent = "Import rejected. " + error.message + " Existing series unchanged.";
      } finally { if (id === revisions[kind]) input.value = ""; }
    };
  }
  const monthNames="Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  function seasonMatrix(detail, d) {
    const grid=tn("div",undefined,"gp-season-matrix"), output=tn("output");
    grid.setAttribute("role","table");
    grid.setAttribute("aria-label","Monthly close returns in percent through "+d.end);
    const header=tn("div");
    header.setAttribute("role","row");
    for (const name of ["Year",...monthNames]) {
      const column=tn("span",name);
      column.setAttribute("role","columnheader");
      header.append(column);
    }
    grid.append(header);
    const legend=tn("p","Last observed close to close (%) · Sign gives direction. Shading deepens at 2% and 5% absolute return. "+
      "0.00% is unchanged. Gap needs adjacent months. End is excluded. A dash means no observation. Only observed years are shown.","val-note");
    output.textContent="Select a month to inspect its dates.";
    const years=Array.from(d.seasonalYears.keys()).reverse();
    // Keep the work surface bounded even with a very sparse, long source.
    let offset=0;
    const controls=tn("div",undefined,"gp-tools");
    const newer=tb("Newer years",()=>draw(offset-10)), older=tb("Older years",()=>draw(offset+10));
    const range=tn("span");
    controls.append(newer,range,older);
    function draw(start) {
      grid.replaceChildren(header);
      offset=start;
      const chunk=years.slice(offset,offset+10);
      range.textContent=chunk[0]+" – "+chunk.at(-1);
      newer.disabled=offset===0;
      older.disabled=offset+10>=years.length;
      output.textContent="Select a month to inspect its dates.";
      for (const year of chunk) {
        const row=tn("div"), label=tn("span",year);
        row.setAttribute("role","row");
        label.setAttribute("role","rowheader");
        row.append(label);
        for (const [month,item] of d.seasonalYears.get(year).entries()) {
          const cell=tn("span");
          cell.setAttribute("role","cell");
          const v=item?.value, magnitude=Math.abs(v);
          const name=monthNames[month]+" "+year;
          const observed=Number.isFinite(v);
          let text=!item?"—":item.reason==="Terminal month"?"End":"Gap";
          if (observed) {
            const sign=v>0?"+":v<0?"−":"";
            text=sign+(magnitude>0 && magnitude<.005?"<0.01":
              magnitude>9999?magnitude.toExponential(2):magnitude.toFixed(2))+"%";
            if (v) cell.className=(v>0?"rise":"fall")+
              (magnitude>=5-1e-12?" strong":magnitude>=2-1e-12?" medium":"");
          }
          const note=name+" · "+(!item?"No observation":!observed?item.date+" · "+item.reason:
            item.from+" to "+item.date+" · "+text);
          const inspect=()=>{output.textContent=note;};
          const button=tn("button",text);
          button.type="button";
          button.title=note;
          button.setAttribute("aria-label",note);
          button.onfocus=button.onpointerenter=button.onclick=inspect;
          cell.append(button);
          row.append(cell);
        }
        grid.append(row);
      }
    }
    draw(0);
    detail.append(legend);
    if (years.length>10) detail.append(controls);
    detail.append(grid,output);
  }
  let showSeason = false;
  function displayStudies(source,through) {
    const unit=source.unit || "USD";
    const ref = source.unit ? null : inputs.get("benchmark");
    const d = GraphitePlots.dailyStudies(source.points,ref?.points || [],through);
    if (!d) return;
    const block = tn("section");
    block.id = "gp-daily";
    const num = v => Number.isFinite(v) ? v.toLocaleString("en-US",{maximumFractionDigits:6}) : "—";
    const closes=source.points.filter(p=>p.date<=d.end).map(p=>({date:p.date,value:p.close}));
    const refCloses=(ref?.points||[]).filter(p=>p.date<=d.end).map(p=>({date:p.date,value:p.close}));
    const daily=TerminalMath.dailyWindow(closes), referenceDaily=TerminalMath.dailyWindow(refCloses);
    const paired=daily && referenceDaily && d.aligned;
    const study=(name,n)=>TerminalMath.technical(closes,name,n).at(-1)?.value;
    const pair=paired?TerminalMath.returnCorrelation(closes,refCloses):null;
    const rangeStart=closes.findIndex(p=>p.date>d.start);
    const rangeDense=TerminalMath.dailyWindow(closes,rangeStart);
    const extreme = (p,key) => num(p[key])+" · "+p.date;
    block.append(tn("h3","Daily studies   /   "+unit+" · through "+d.end+" · "+source.name),
      terminalTable(["Wilder ATR (14)", "52w high · date","52w low · date","Range coverage","Beta · daily","Paired intervals"],
        [[num(daily?d.atr:null),extreme(d.high,"high"),extreme(d.low,"low"),
          d.observations+" bars"+(d.short?" · short history":"")+(!rangeDense?" · sparse":""),num(paired?d.beta:null),source.unit?"No benchmark":ref?d.n+" · "+ref.name:"Add reference"]]));
    const latest=terminalTable(["SMA (20)","EMA (20)","RSI (14)","Band low (20)","Band high (20)"],
      [[study("sma",20),study("ema",20),study("rsi",14),study("bb-lower",20),study("bb-upper",20)].map(num)]);
    latest.id="gp-momentum";
    const signal=terminalTable(["MACD (12,26)","Signal (9)","Histogram","Volatility (20) · %/yr","Log correlation"],
      [[study("macd"),study("macd-signal"),study("macd-histogram"),study("volatility",20),pair?.value].map(num)]);
    signal.id="gp-signals";
    block.append(latest,signal);
    const byDay=new Map(GraphitePlots.datedIndicators(source.points,d.end).map(r=>[r.date,r]));
    const label=tn("h3"), cursor=tn("section");
    cursor.id="gp-dated-studies";
    const momentum=terminalTable(["Fast %K (14)","%D (3)","ADX (14)","OBV · shares","MFI (14)","ROC (12) · %"],
      [Array(6).fill(null)]);
    const cloud=terminalTable(["Ichimoku · "+unit,"Conversion (9)","Base (26)","Span A","Span B (52)","Lagging close"],
      [Array(6).fill(null)]);
    const reading=tn("output");
    reading.id="gp-cursor-atr";
    cursor.append(label,reading,momentum,cloud);
    block.append(cursor);
    const cells=cursor.querySelectorAll("td");
    let selectedDay;
    function inspect(date) {
      if(selectedDay===date) return;
      selectedDay=date;
      const r=byDay.get(date);
      reading.textContent="ATR (14) · "+num(d.atrByDate.get(date))+" "+(source.unit?"points":"USD");
      label.textContent="Daily cursor · "+date+" · "+source.name+" · "+(r.from!==source.points[0].date?
        "Restarted after sparse dates · ":"")+"From "+r.from;
      const values=[r.k,r.d,r.adx,r.obv,r.mfi,r.roc,r.conversion,r.base,r.spanA,r.spanB,r.lagClose];
      cells[6].textContent=r.lagDate?"Shift date "+r.lagDate:"26-bar shift";
      values.forEach((value,i)=>{ cells[i<6?i:i+1].textContent=num(value); });
    }
    inspect(d.end);
    if(ref) {
      const coverage=d.n?d.firstPair+" to "+d.lastPair:"none";
      block.append(tn("p","Reference through "+(d.referenceEnd||"no eligible observation")+
        " · Matched intervals "+coverage+(d.aligned?".":
          ". Beta and correlation withheld. The last return interval must match the chart end."),"val-note"));
    }
    if (!daily || (ref && !referenceDaily)) block.append(tn("p","Sparse history. Daily ATR, beta and correlation require sufficiently frequent inputs. Volatility checks its own 20-return window.","val-note"));
    if (Date.parse(report.as_of)-Date.parse(d.end)>7*86400000)
      block.append(tn("p","Historical observations end more than seven days before the report cutoff.","val-note"));
    const detail = tn("details");
    detail.open = showSeason;
    detail.ontoggle = () => { if (detail.isConnected) showSeason = detail.open; };
    detail.append(tn("summary","Monthly seasonality and calculation basis"));
    seasonMatrix(detail,d);
    const rows=[];
    for (const [month,values] of d.season.entries()) {
      if (!values.length) continue;
      const mean = values.reduce((s,r)=>s+r,0)/values.length;
      rows.push([monthNames[month],values.length,
        num(mean),values.filter(v=>v>0).length,num(Math.min(...values)),num(Math.max(...values))]);
    }
    detail.append(tn("p","Raw local bars through the chart end, including earlier history. No split or dividend correction. "+
      "Range uses observed highs and lows over 364 days after "+d.start+". Gaps may bias results. ATR needs 14 bars. "+
      "Beta uses at least 30 matching daily return intervals and a varying reference. "+
      "Seasonality uses successive last observed closes with a following month present. Verify calendar coverage.","val-note"));
    detail.append(tn("p","Periods count observations. Bands use two population standard deviations. Signal uses a 9-observation EMA of MACD. Histogram equals MACD less signal. Sample volatility uses log returns and 252 sessions. Log correlation and simple-return beta use identical date pairs. A dash means insufficient or undefined inputs. No exchange calendar validation.","val-note"));
    detail.append(tn("p","Cursor uses original daily bars through the selected date. %K, %D, ADX and MFI use a 0–100 scale. "+
      "%K is the percentage of the 14-bar high-low range below the close. %D averages three consecutive valid %K values. "+
      "ROC is the percentage close change over 12 bars. OBV starts at zero and counts signed share volume from the first close change. "+
      "MFI is 100 × positive flow divided by total absolute flow across 14 changes. Flow uses (high + low + close) / 3 × shares and the sign of the change in that average. "+
      "Unchanged prices add no flow. Undefined ratios, missing inputs and incomplete windows show a dash.","val-note"),
      tn("p","Wilder ADX keeps the larger positive move in the high or decline in the low, neither on ties. "+
      "Each direction starts with 14 changes, then uses Wilder smoothing (1/14). DX is 100 × the absolute difference of the smoothed moves divided by their sum. "+
      "ADX starts with the mean of 14 consecutive valid DX values at bar 28 or later, then uses the same smoothing.","val-note"),
      tn("p","Ichimoku uses high-low midpoints. Span A averages conversion and base. Span B uses 52 bars. "+
      "Both spans use the indicated date 26 bars earlier. Lagging close pairs the cursor close with that earlier date. "+
      "A gap over seven days or 14 bars spanning over 26 days restarts cursor calculations. "+
      "Shorter histories must average at most two days between bars.","val-note"));
    if (rows.length) detail.append(terminalTable(["Month","Samples","Mean %","Positive months","Min %","Max %"],rows));
    else detail.append(tn("p","Need three consecutive calendar months."));
    block.append(detail);
    $("gp-history").prepend(block);
    return inspect;
  }
  function dataset(view, row) {
    const history = terminalState.historyRow === row ? terminalState.history : null;
    if (view === "Financials") {
      const key = $("terminal-financial-metric").value;
      // SEC history is newest first. Plot and export in ascending time without mutating it.
      const annual = (history || []).filter(h => Number.isFinite(h.values?.[key]))
        .map(h => ({date:h.period_end,value:h.values[key]}));
      return ["SEC fiscal years · " + key + " · USD", TerminalMath.series(annual),
        "Select a company and load financial history."];
    }
    if (view === "Economics") {
      const {rows,label,year,published} = graphiteGeography.current();
      const source=published===true?"Published WDI":published===false?"Private WDI":"WDI";
      const receipt=rows.length ? [source,label,year,"source updated "+rows[0].updated,"reported values only"].join(" · ") : "World Bank WDI";
      return [receipt,rows.filter(r => Number.isFinite(r.value)).sort((a,b)=>b.value-a.value)
          .map(r => ({date:r.code,value:r.value})), rows.length ?
          "No reported values for this year. Select another year in Macro." : "Open Macro to load world indicators."];
    }
    if (view === "Allocation") {
      const book = frozenRiskBook || TerminalMath.ledger(terminalStore("ledger", []),new Map());
      const marked = Number.isFinite(book.equity);
      const holdings = book.positions.filter(p=>p.quantity>0).map(p=>({date:p.key,value:marked?p.value:p.cost}));
      holdings.push({date:"Cash",value:book.cash});
      const total = holdings.reduce((sum,h)=>sum+h.value,0);
      return [(frozenRiskBook ? "Frozen RISK" : "Paper ledger") + (marked ? " · marked %" : " · cost including fees %"),
        total > 0 ? holdings.map(h=>({...h,value:h.value/total*100})) : [], "No funded paper portfolio."];
    }
    if (view === "Sector") {
      const groups = new Map(), issuers = new Set();
      for (const r of report.rows) {
        if (!r.sic || issuers.has(r.cik)) continue;
        issuers.add(r.cik);
        const group = r.sic.slice(0,2);
        groups.set(group,(groups.get(group)||0)+1);
      }
      return ["SEC · distinct issuers by two-digit SIC group", [...groups].sort((a,b)=>b[1]-a[1])
        .map(([k,value])=>({date:"SIC "+k,value}))];
    }
    if (view === "Factors") return ["SEC · quality factor peer percentiles (0–100)",
      Object.entries(row?.screens.quality?.components || {}).filter(([,v])=>Number.isFinite(v.percentile))
        .map(([date,v])=>({date,value:v.percentile})), "No quality factor coverage for this company."];
    if (view === "Sovereign curve") {
      if (origin.value==="public") {
        if (!treasury) return ["US Treasury",[],loading?"Loading published rates…":"Rates unavailable. Try Refresh Treasury."];
        const points=treasury.dates.get(day.value) || [];
        const overdue=Date.now()-Date.parse(treasury.checked)>36*3600000;
        const source=["Federal Reserve via FRED · US Treasury · % per annum",day.value,
          "current revisions · independent of SEC cutoff","checked "+treasury.checked,
          overdue?"refresh overdue":""].filter(Boolean).join(" · ");
        return [source,points,"No common observation date for all four maturities."];
      }
      const curve = inputs.get("curve");
      return ["Local yield % · " + (curve ? curve.name + " · " + curve.points[0].date : ""),
        (curve?.points || []).map(p=>({date:p.months+" mo",value:p.yield_pct})), "Import one dated sovereign curve."];
    }
    const source = indexActive() ? inputs.get("index") : row && inputs.get(securityKey(row));
    if (!source) return ["No local price history",[],
      "Local studies and price exports use private OHLCV data."];
    const windowSize=Number(range.value);
    const canPan=["Candles","OHLC","Line","Area","Volume"].includes(view)&&windowSize>0;
    const maxOffset=canPan?Math.max(0,source.points.length-windowSize):0;
    offset=Math.min(offset,maxOffset);
    back.disabled=offset===maxOffset;
    forward.disabled=!offset;
    const bars = input => GraphitePlots.resample(input.points.slice(-windowSize-offset,offset?-offset:undefined),interval.value);
    const series = bars(source), unit = (source.entered?"Local entry · ":"Local CSV · ") + source.name + " · " + interval.value;
    if (["Correlation","Relative"].includes(view)) {
      const reference = inputs.get("benchmark");
      if (!reference) return [unit,[], "Import a reference series on the same adjustment basis."];
      const other = bars(reference), names = unit + " / " + reference.name;
      if (view === "Relative") {
        const matched = GraphitePlots.relative(series,other);
        return [names+" · return spread in percentage points",matched.length >= 2 ? matched : [], "Need two matched closing dates."];
      }
      const close = p => ({date:p.date,value:p.close});
      if (interval.value==="day" && (!TerminalMath.dailyWindow(series) || !TerminalMath.dailyWindow(other)))
        return [names,[], "Daily correlation withheld for sparse inputs. Check dates or choose a coarser interval."];
      const pair = matchedEndCorrelation(series.map(close),other.map(close));
      const dates=" · Asset through "+(series.at(-1)?.date||"—")+" · Reference through "+(other.at(-1)?.date||"—");
      return [names+dates+" · Pearson coefficient on matched log returns",
        pair ? [{date:pair.observations+" paired intervals",value:pair.value}] : [],
        "Need 30 identical return intervals with nonzero variance, including the final interval."];
    }
    const inspect=series.length ? displayStudies(source,series.at(-1).date) : null;
    let peak = 0;
    return [unit + (view === "Volume" ? " · shares" : view === "Drawdown" ? " · security drawdown %" : " · "+(source.unit || "USD")),
      series.map(p => {
        peak = Math.max(peak,p.close);
        return {...p, value:view === "Volume" ? p.volume : view === "Drawdown" ? 100*(p.close/peak-1) : p.close};
      }),null,inspect];
  }
  refreshGraphitePlots = () => {
    output.disabled = back.disabled = forward.disabled = true;
    output.onclick=null;
    repaint=null;
    host.replaceChildren();
    const view = mode.value, row = terminalState.selected;
    const nextKey=row?securityKey(row):null;
    if (entryKey!==nextKey) {
      entryKey=nextKey;
      instrument.value="ticker";
      entry.value=local.textContent="";
      revisions.price++;
      revisions.benchmark++;
      $("gp-price").value=$("gp-benchmark").value="";
    }
    instrumentLabel.hidden=!inputs.has("index") || !indexViews.includes(view);
    if(instrumentLabel.hidden) instrument.value="ticker";
    const index=indexActive()?inputs.get("index"):null;
    tools.hidden=view!=="Sovereign curve";
    const published=!tools.hidden && origin.value==="public";
    dateLabel.hidden=reload.hidden=!published;
    day.disabled=!day.options.length;
    reload.disabled=loading;
    if (published && !attempted) {
      reload.click();
      return;
    }
    const key=[row&&securityKey(row),view,interval.value,range.value].join("/");
    if(key!==previousContext) offset=0;
    previousContext=key;
    average.disabled=!["Candles","OHLC","Line","Area"].includes(view);
    renderEquityFacts(index?null:row);
    if(index) {
      const facts=$("gp-facts");
      facts.hidden=false;
      facts.append(tn("h3","Price index · points"),tn("strong",index.name),
        tn("p","Private observations · edition "+index.date+" · unverified"),
        tn("p",index.publisher),tn("p",index.source),
        tn("p","No volume, issuer or reference linked. No conversions or dividend adjustment."));
      for (const child of facts.children) child.style.overflowWrap="anywhere";
    }
    interval.disabled = range.disabled = !["Candles","OHLC","Line","Area","Volume","Relative","Correlation","Drawdown"].includes(view);
    try {
      const [source,points,missing,inspect] = dataset(view,row);
      const context = index ? index.name : ["Sector","Allocation","Economics","Sovereign curve"].includes(view) ? "" : row?.ticker || "";
      status.textContent = [view,context,source,points.length+" observations",points.length ? "" : missing].filter(Boolean).join(" · ");
      if (!points.length) {
        if (["Candles","OHLC","Line","Area","Volume","Relative","Correlation","Drawdown"].includes(view) &&
            row && !inputs.has(securityKey(row)) && currentSymbol(row) && $("market-chart")) {
          const symbol=currentSymbol(row);
          const chart=tb("Chart "+symbol+" on TradingView",()=>{
            if (terminalState.selected!==row || currentSymbol(row)!==symbol) return;
            if ($("gp").classList.contains("expanded")) zoom(false);
            $("market-chart").click();
          });
          chart.id="gp-provider-chart";
          host.append(chart,tn("p","Opens the market board. US quotes may be delayed. "+
            "Provider data stays separate from local calculations, downloads and the SEC cutoff.","val-note"));
        }
        return;
      }
      let width,expanded;
      repaint=()=>{
        const full=$("gp").classList.contains("expanded");
        if(width===host.clientWidth && expanded===full) return;
        width=host.clientWidth;
        expanded=full;
        host.replaceChildren();
        drawGraphitePlot(host,points,view,average.disabled?0:Number(average.value),full,inspect);
      };
      repaint();
      output.disabled = false;
      if (published) {
        const observed=day.value, checked=treasury.checked;
        for (const {id} of points) {
          const link=tn("a",id);
          link.href="https://fred.stlouisfed.org/series/"+id;
          link.target="_blank";
          link.rel="noopener noreferrer";
          status.append(" · ",link);
        }
        output.onclick=()=>terminalCSV([["observed","checked_utc","source","series","maturity","yield_pct_per_annum"],
          ...points.map(p=>[observed,checked,"https://fred.stlouisfed.org/series/"+p.id,p.id,p.date,p.value])],
          "us-treasury-"+observed+".csv");
        return;
      }
      if(index) {
        output.onclick=()=>terminalCSV([["cutoff","view","index","unit","edition","publisher","source","interval",
          "date","value","open","high","low","close"],
          ...points.map(p=>[report.as_of,view,index.name,view==="Drawdown"?"%":index.unit,
            index.date,index.publisher,index.source,interval.value,p.date,p.value,p.open,p.high,p.low,p.close])],
          "graphite-index-"+view.toLowerCase()+".csv");
        return;
      }
      output.onclick = () => terminalCSV([["cutoff","view","symbol","source","label","value","open","high","low","close","volume"],
        ...points.map(p=>[report.as_of,view,context,source,p.date,p.value,p.open,p.high,p.low,p.close,p.volume])],
        "graphite-"+view.toLowerCase().replaceAll(" ","-")+".csv");
    } catch (error) { status.textContent = error.message; }
  };
  mode.onchange = interval.onchange = range.onchange = refreshGraphitePlots;
  $("terminal-financial-metric").addEventListener("change", refreshGraphitePlots);
  refreshGraphitePlots();
}

// Persist a layout preference only. Never store chart inputs or a device grant.
function initEquityDivider() {
  const layout=$("gp-layout"), grip=tn("div"), key="yelsky.gp.factsPercent";
  grip.id="gp-divider";
  grip.tabIndex=0;
  grip.title="Drag to resize. Left or right arrows adjust the company panel. Home resets.";
  grip.setAttribute("role","separator");
  grip.setAttribute("aria-label","Company panel width");
  grip.setAttribute("aria-controls","gp-facts");
  grip.setAttribute("aria-orientation","vertical");
  grip.setAttribute("aria-valuemin","20");
  grip.setAttribute("aria-valuemax","42");
  $("gp-facts").before(grip);
  let percent;
  const apply=value=>{
    percent=Math.max(20,Math.min(42,Math.round(value)));
    layout.style.setProperty("--facts-width",percent+"%");
    grip.setAttribute("aria-valuenow",percent);
    grip.setAttribute("aria-valuetext",percent+" percent, minimum 294 pixels");
  };
  const saved=Number(readPreference(key,"25"));
  apply(Number.isFinite(saved)?saved:25);
  grip.onkeydown=event=>{
    if(!["ArrowLeft","ArrowRight","Home"].includes(event.key)) return;
    event.preventDefault();
    apply(event.key==="Home"?25:percent+(event.key==="ArrowLeft"?1:-1));
    writePreference(key,String(percent));
  };
  grip.onpointerdown=event=>{
    if(event.button===0) grip.setPointerCapture(event.pointerId);
  };
  grip.onpointermove=event=>{
    if(!grip.hasPointerCapture(event.pointerId)) return;
    const area=layout.getBoundingClientRect();
    apply((area.right-event.clientX)*100/area.width);
  };
  grip.onlostpointercapture=()=>writePreference(key,String(percent));
}

function renderEquityFacts(row) {
  const facts=$("gp-facts"), summary=$("gp-history");
  facts.replaceChildren();
  summary.replaceChildren();
  facts.hidden=!row;
  if(!row) return;
  const metrics=row.metrics||{}, cap=row.reported_shares;
  const margin=terminalMetric(row,"margin");
  const eligible=eligibleShares(cap) && cap.shares_date && cap.shares_date<=cap.shares_filed;
  const values=[
    ["SEC CIK",row.cik],["SIC",row.sic],["Fiscal year end",row.period_end],
    ["Revenue",money(metrics.revenue)],["Operating income",money(metrics.operating_income)],
    ["Operating margin",Number.isFinite(margin)?percent(margin/100):null],
    ["Net income",money(metrics.net_income)],["Free cash flow",money(metrics.free_cash_flow)],
    ["Assets",money(metrics.assets)],["Liabilities",money(metrics.liabilities)]
  ];
  facts.append(tn("h3","Company   /   FY · USD"),tn("strong",row.name));
  for(const [k,v] of values) facts.append(line(k,v||"—"));
  facts.append(tn("h3","Filing evidence"),
    line("Shares",eligible?fmt(cap.shares):"—"),
    line("Observed",eligible?cap.shares_date:"—"), line("Filed",eligible?cap.shares_filed:"—"),
    tb("View SEC facts",()=>terminalTab("filing")),tb("Compare peers",()=>terminalTab("compare")));
  const history=terminalState.historyRow===row?terminalState.history?.slice(0,5):null;
  if(!history?.length) {
    summary.append(tb("Load fiscal history",()=>terminalLoadHistory(row)));
    return;
  }
  const fields=["revenue","operating_income","net_income","operating_cash","capex","free_cash_flow"];
  summary.append(tn("h3","Financial summary   /   SEC fiscal years · USD"),
    terminalTable(["Period end",...fields.map(key=>labels[key])],
      history.map(item=>[item.period_end,...fields.map(key=>money(item.values[key]))])));
}

function drawGraphitePlot(host, points, view, period, expanded, inspect) {
  const ns="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(ns,"svg");
  const width=Math.max(260,host.clientWidth);
  const height=host.id==="risk-drawdown"?245:expanded?Math.max(320,innerHeight-210):Math.max(340,Math.min(640,innerHeight*.46));
  const right=width-81, left=8, top=22, bottom=height-27;
  const step=(right-left)/points.length;
  const price=["Candles","OHLC","Area","Line"].includes(view);
  const ohlc=view==="Candles"||view==="OHLC";
  const columns=["Volume","Financials","Allocation","Economics","Factors","Sector","Correlation"].includes(view);
  const volume=price && points.every(p=>Number.isFinite(p.volume));
  const base=volume?Math.floor(height*.73):bottom;
  const format=n=>n.toLocaleString("en-US",{maximumFractionDigits:6});
  const compact=new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:3});
  svg.setAttribute("viewBox",[0,0,width,height].join(" "));
  svg.setAttribute("role","img");
  svg.setAttribute("aria-label",view+" · equally spaced observations");
  const elem=(tag,attrs,text)=>{
    const el=document.createElementNS(ns,tag);
    for(const [name,value] of Object.entries(attrs)) el.setAttribute(name,value);
    if(text!==undefined) el.textContent=text;
    svg.append(el);
    return el;
  };
  const rule=(x1,y1,x2,y2,stroke="var(--grid)")=>elem("line",{x1,y1,x2,y2,stroke});
  const label=(x,y,value,anchor="start",fill="currentColor")=>elem("text",
    {x,y,"text-anchor":anchor,fill,"font-size":12},value);
  let lo=Math.min(...points.map(p=>ohlc?p.low:p.value));
  let hi=Math.max(...points.map(p=>ohlc?p.high:p.value));
  if(columns) {lo=Math.min(0,lo);hi=Math.max(0,hi);}
  if(view==="Drawdown"){hi=0;if(lo===0) lo=-1;}
  if(view==="Correlation"){lo=-1;hi=1;}
  if(lo===hi){hi+=1;lo-=1;}
  if(price){const pad=(hi-lo)*.05;lo-=pad;hi+=pad;}
  const x=i=>left+step*(i+.5), y=n=>base-(base-top)*(n-lo)/(hi-lo);
  const w=Math.min(34,step*.68), volMax=volume?Math.max(...points.map(p=>p.volume)):0;
  const ticks=Math.min(8,Math.floor((base-top)/45));
  const lastY=price?y(points.at(-1).close):Infinity;
  for(let i=0;i<=ticks;i++){
    const tick=lo+(hi-lo)*i/ticks;
    rule(left,y(tick),right,y(tick));
    if(Math.abs(y(tick)-lastY)>16) label(width-4,y(tick)+4,view==="Drawdown"?tick.toFixed(2)+"%":compact.format(tick),"end");
  }
  if(lo<0&&hi>0) rule(left,y(0),right,y(0),"var(--muted)");
  const count=Math.max(2,Math.min(points.length,Math.floor((right-left)/112)));
  for(let j=0;j<count;j++){
    const i=Math.round(j*(points.length-1)/(count-1));
    if(!i&&j) continue;
    rule(x(i),top,x(i),base);
    const date=String(points[i].date);
    label(!j?left:j===count-1?right:x(i),height-6,date.length>14?date.slice(0,12)+"…":date,
      !j?"start":j===count-1?"end":"middle","var(--muted)");
  }
  if(volume) {
    rule(left,base+7,right,base+7);
    label(left,base+20,"Volume · shares","start","var(--muted)");
    label(width-4,base+26,compact.format(volMax),"end");
    label(width-4,bottom,"0","end");
  }
  points.forEach((p,i)=>{
    const cx=x(i), dir=p.close===p.open?"flat":p.close>p.open?"up":"down";
    const color="var(--wick-"+dir+")", fill="var(--body-"+dir+")";
    if(price&&volMax) {
      const h=(bottom-base-24)*p.volume/volMax;
      elem("rect",{x:cx-w/2,y:bottom-h,width:w,height:h,fill,stroke:color,"stroke-width":.45});
    }
    if(ohlc) {
      rule(cx,y(p.high),cx,y(p.low),color);
      if(view==="OHLC"){
        rule(cx-w/2,y(p.open),cx,y(p.open),color);
        rule(cx,y(p.close),cx+w/2,y(p.close),color);
      } else elem("rect",{x:cx-w/2,y:y(Math.max(p.open,p.close)),width:w,
        height:Math.max(.7,Math.abs(y(p.open)-y(p.close))),stroke:color,fill});
    } else if(columns) elem("rect",{x:cx-w/2,y:Math.min(y(0),y(p.value)),width:w,
      height:Math.abs(y(0)-y(p.value)),fill:view==="Volume"?fill:"var(--accent)"});
  });
  if(!ohlc&&!columns) {
    const d=points.map((p,i)=>(i?"L":"M")+x(i)+","+y(p.value)).join("");
    if(view==="Area") elem("path",{d:d+"L"+x(points.length-1)+","+base+"L"+x(0)+","+base+"Z",fill:"var(--selected)","fill-opacity":.42});
    elem("path",{d,fill:"none",stroke:"currentColor","stroke-width":1.25});
    if(points.length<=60) points.forEach((p,i)=>elem("circle",{cx:x(i),cy:y(p.value),r:2.4,fill:"var(--accent)"}));
  }
  const ma=[];
  if(period && points.length>=period) {
    // Compute only complete trailing windows of the displayed, resampled bars.
    for(let i=period-1;i<points.length;i++)
      ma[i]=points.slice(i-period+1,i+1).reduce((sum,p)=>sum+p.close,0)/period;
    elem("path",{d:ma.map((n,i)=>(i===period-1?"M":"L")+x(i)+","+y(n)).join(""),
      stroke:"var(--gold)","stroke-width":1.4,fill:"none","data-study":"sma"});
  }
  if(price){
    const close=points.at(-1).close, py=y(close);
    rule(left,py,right,py,"var(--accent)").setAttribute("stroke-dasharray","5 4");
    elem("rect",{x:right,y:py-9,width:81,height:18,fill:"var(--selected)"});
    label(width-4,py+4,compact.format(close),"end","var(--chrome-text)");
  }
  const cursor=rule(0,top,0,bottom,"var(--muted)"), cross=rule(left,0,right,0,"var(--muted)");
  cross.setAttribute("stroke-dasharray","2 5");
  const slider=tn("input"), text=tn("output");
  slider.type="range";
  slider.min=0;
  slider.max=points.length-1;
  slider.value=points.length-1;
  slider.setAttribute("aria-label",view==="Drawdown"?"Inspect portfolio drawdown":"Inspect GP observation");
  const update=()=>{
    const i=Number(slider.value),p=points[i];
    if (inspect) inspect(p.date);
    cursor.setAttribute("x1",x(i));cursor.setAttribute("x2",x(i));
    cross.setAttribute("y1",y(p.value));cross.setAttribute("y2",y(p.value));
    text.replaceChildren(tn("strong",p.date),tn("b",view==="Drawdown"?p.value.toFixed(2)+"%":format(p.value)));
    if(price){
      const change=i?p.close-points[i-1].close:null;
      if(change!==null) text.append(tn("span",(change>0?"+":"")+format(change)+" vs prior close",
        change>0?"gain":change<0?"loss":""));
      for(const key of ["open","high","low","close","volume"]) if(p[key]!=null) text.append(tn("span",key+" "+format(p[key])));
      if(period) text.append(tn("span","SMA ("+period+") "+(ma[i]===undefined?"—":format(ma[i])),"study"));
    }
    slider.setAttribute("aria-valuetext",Array.from(text.children,c=>c.textContent).join(" · "));
  };
  slider.oninput=update;
  svg.addEventListener("pointermove",event=>{
    const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    slider.value=Math.max(0,Math.min(points.length-1,Math.floor((point.x-left)/step)));
    update();
  });
  update();
  host.append(text,svg,slider,tn("p","Equal observation spacing · gaps omitted · inspect with pointer or arrow keys.","val-note"));
}

// Independent cross-section. Never read the currently selected issuer's bars.
function constituentReview(packet,cutoff) {
  const day=d=>typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  const text=s=>typeof s==="string" && s.trim()===s && s.length>0 && s.length<=160;
  const positive=v=>Number.isFinite(v) && v>0 && v<=1e15;
  const {universe,unit,basis,asOf,previous,formation,skip,membershipKnown,rows}=packet||{};
  if (!day(cutoff) || !text(universe) || unit!=="USD" || basis!=="total return" ||
      ![asOf,previous,formation,skip,membershipKnown].every(day) || asOf>cutoff ||
      membershipKnown>previous || !(formation<skip && skip<previous && previous<asOf) ||
      !Array.isArray(rows) || !rows.length || rows.length>10000)
    throw Error("Check USD total return basis, ordered dates, prior membership and 1–10,000 rows.");
  // A total return series includes distributions. Never use it as a price
  // change, or infer trading volume from capitalization or an index level.
  const {movers}=packet;
  const instant=t=>typeof t==="string" && day(t.slice(0,10)) &&
    /^.{10}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{3})?Z$/.test(t);
  const fields=(item,keys)=>item && typeof item==="object" && !Array.isArray(item) &&
    Object.keys(item).every(k=>keys.includes(k));
  if (movers!==undefined && (!fields(movers,["session","basis","observedAt"]) || !text(movers?.session) || movers.basis!=="split adjusted" ||
      !instant(movers.observedAt) || movers.observedAt.slice(0,10)!==asOf))
    throw Error("Check movers session, split adjusted basis and UTC timestamp on the final date.");
  // Decimal ratios are ordered by cross multiplication, so 0.10 to 0.11
  // and 10 to 11 rank equally without a tolerance that hides small changes.
  function decimal(value) {
    const [digits,exponent]=value.toExponential().split("e");
    const [whole,fraction=""]=digits.split(".");
    return [BigInt(whole+fraction),Number(exponent)-fraction.length];
  }
  function compare(a,b) {
    const gap=a.num*b.den-b.num*a.den;
    return gap<0n?-1:gap>0n?1:0;
  }
  const prices=[], volumes=[], exclusions=[];
  function consider(r,first,last,volume,target) {
    const m=r.moves;
    if (!movers || !m) return "missing paired observations";
    if (!fields(m,["session","basis","priorPrice","price","priorShares","shares"])) return "invalid mover fields";
    if (m.session!==movers.session) return "different session";
    if (m.basis!==movers.basis) return "different share basis";
    const pair=[m[first],m[last]];
    for (const [i,p] of pair.entries()) {
      const label=i?"current":"prior";
      if (p==null || p.value==null) return label+" missing";
      if (!fields(p,["date","knownAt","value"])) return label+" unexpected fields";
      if (p.date!==(i?asOf:previous)) return label+" session date mismatch";
      if (!instant(p.knownAt) || p.knownAt.slice(0,10)<p.date) return label+" publication invalid";
      if (Date.parse(p.knownAt)>Date.parse(movers.observedAt)) return label+" after cutoff";
      if (volume && !i && p.value===0) return "zero volume base";
      if (!positive(p.value) && !(volume && i && p.value===0)) return label+" value invalid";
    }
    const [before,after]=pair.map(p=>p.value);
    const change=100*(after/before-1);
    if (!Number.isFinite(change)) return "invalid ratio";
    const [n,np]=decimal(after), [d,dp]=decimal(before);
    const num=n*10n**BigInt(Math.max(0,np-dp)), den=d*10n**BigInt(Math.max(0,dp-np));
    target.push({id:r.id,sector:r.sector,source:r.source,change,before,after,num,den});
    return "Eligible";
  }
  function ranked(input,ascending=false) {
    const sorted=input.slice().sort((a,b)=>compare(a,b)*(ascending?1:-1)||a.id.localeCompare(b.id));
    let rank;
    return sorted.map((r,i)=>{
      if (!i || compare(r,sorted[i-1])) rank=i+1;
      return [rank,r.id,r.sector,r.change,r.before,r.after,r.source];
    });
  }
  const names=new Set(),eligible=[],sectors=new Map();
  let outside=0;
  for(const r of rows) {
    if (!text(r?.id) || names.has(r.id) || !text(r.sector) || !text(r.source) ||
        !day(r.start) || !(r.end===null || day(r.end) && r.end>r.start))
      throw Error("Check unique security ID, sector, source and membership interval.");
    names.add(r.id);
    if (r.start>previous || (r.end && r.end<=previous)) {outside++;continue;}
    function read(key,date) {
      const p=r[key];
      if (p===null || p===undefined) return null;
      if (!day(p.known) || !day(p.date) || p.known<p.date) throw Error("Check publication dates.");
      if (p.date!==date || p.known>asOf) return null;
      if (!Number.isFinite(p.value) || p.value<0 || p.value>1e15) throw Error("Check nonnegative values.");
      return p.value;
    }
    const before=read("priorIndex",previous), after=read("endIndex",asOf);
    const start=read("formationIndex",formation), end=read("skipIndex",skip);
    const div=read("trailingCash",asOf),price=read("close",asOf),cap=read("marketCap",asOf);
    const rate=(a,b)=>a!==null && positive(b)?100*(a/b-1):null;
    const change=rate(after,before);
    const item={id:r.id,sector:r.sector,source:r.source,change,momentum:rate(end,start),
      yieldRate:div!==null && positive(price)?100*div/price:null,cap:positive(cap)?cap:null};
    if ([change,item.momentum,item.yieldRate].some(v=>v!==null && !Number.isFinite(v))) throw Error("Invalid ratio.");
    const priceReason=consider(r,"priorPrice","price",false,prices);
    const volumeReason=consider(r,"priorShares","shares",true,volumes);
    if (priceReason!=="Eligible" || volumeReason!=="Eligible")
      exclusions.push([r.id,r.sector,priceReason,volumeReason,r.source]);
    eligible.push(item);
    if (!sectors.has(r.sector)) sectors.set(r.sector,[]);
    sectors.get(r.sector).push(item);
  }
  function breadth(name,items) {
    const values=items.map(r=>r.change).filter(Number.isFinite);
    const up=values.filter(v=>v>0).length, down=values.filter(v=>v<0).length;
    return [name,items.length,values.length,items.length-values.length,up,down,values.length-up-down,
      values.length?100*up/values.length:null,values.length?values.reduce((a,b)=>a+b,0)/values.length:null];
  }
  const tables={gainers:ranked(prices),decliners:ranked(prices,true),volume:ranked(volumes),exclusions};
  for (const key of ["momentum","yieldRate","cap"]) {
    const rows=eligible.filter(r=>r[key]!==null).sort((a,b)=>(a[key]-b[key])*(key==="cap"?1:-1)||a.id.localeCompare(b.id));
    let rank;
    tables[key]=rows.map((r,i)=>{
      if (!i || r[key]!==rows[i-1][key]) rank=i+1;
      return [rank,r.id,r.sector,r[key],r.change,r.source];
    });
  }
  return {outside,eligible:eligible.length,tables,breadth:[breadth("All members",eligible),
    ...[...sectors].sort(([a],[b])=>a.localeCompare(b)).map(([name,items])=>breadth(name,items))]};
}

function mountConstituents() {
  const panel=tn("details"), controls=tn("div",undefined,"monitor-controls"), file=tn("input"), mode=tn("select");
  panel.id="constituent-review";panel.style.flexBasis="100%";panel.style.minWidth="0";
  const status=tn("p","","val-note"), table=tn("div");
  status.setAttribute("role","status");
  const choices={breadth:"Sector performance and breadth",gainers:"Price % · highest first",
    decliners:"Price % · lowest first",volume:"Volume % · highest first",exclusions:"Mover exclusions",
    momentum:"Momentum %",yieldRate:"Trailing cash yield %",cap:"Microcap · smallest first"};
  for(const [value,label] of Object.entries(choices)) mode.add(new Option(label,value));
  file.type="file"; file.accept=".json";file.setAttribute("aria-label","Constituent JSON");
  mode.setAttribute("aria-label","Constituent analysis");
  let token=0,study,summary,session,offset=0;
  function draw(){
    table.replaceChildren();status.textContent="";
    if (!study) return;
    const key=mode.value, overview=key==="breadth";
    const rows=overview?study.breadth:study.tables[key];
    const mover=["gainers","decliners","volume","exclusions"].includes(key);
    status.textContent=summary+" · "+study.eligible+" members · "+study.outside+" outside universe";
    let headers;
    if (mover) {
      status.textContent+=" · Supplied cohort only";
      if (!session) {
        status.textContent+=" · No dated price or volume packet. See constituent file fields.";
        return;
      }
      status.textContent+=" · "+session+" · Split adjusted";
      if (key==="exclusions") {
        headers=["Security","Sector","Price","Volume","Source"];
        status.textContent+=" · "+rows.length+" members with exclusions";
      } else {
        const unit=key==="volume"?"shares":"USD";
        headers=["Rank","Security","Sector",key==="volume"?"Volume Δ %":"Price Δ %",
          "Prior "+unit,"Current "+unit,"Source"];
        status.textContent+=" · "+rows.length+" ranked · "+(study.eligible-rows.length)+" excluded";
      }
    } else if (overview) {
      headers=["Sector","Members","Matched","Missing","Adv","Dec","Flat","Adv % matched","Equal weight %"];
    } else {
      status.textContent+=" · "+rows.length+" eligible for rank";
      headers=["Rank","Security","Sector",key==="cap"?"Market cap USD":choices[key],"Session %","Source"];
    }
    const fmt=v=>typeof v==="number"?v.toLocaleString("en-US",{maximumFractionDigits:4}):v;
    if (rows.length) table.append(terminalTable(headers,rows.slice(offset,offset+15).map(row=>row.map(fmt))));
    if (offset) table.append(tb("Previous constituents",()=>{offset-=15;draw();}));
    if (offset+15<rows.length) table.append(tb("More constituents",()=>{offset+=15;draw();}));
  }
  function reset(){token++;study=null;session=null;offset=0;draw();}
  file.onchange=async()=>{
    reset();
    const seq=token,item=file.files[0];
    if (!item) return;
    try {
      if (item.size>8000000) throw Error("Use a file up to 8 MB.");
      const raw=await item.text();
      if (seq!==token) return;
      const p=JSON.parse(raw);
      study=constituentReview(p,report.as_of);
      session=p.movers?p.movers.session+" · "+p.movers.observedAt:null;
      summary=p.universe+" · "+p.previous+" → "+p.asOf+" · Momentum "+p.formation+" → "+p.skip;
      draw();
    } catch(e){if (seq===token) status.textContent=e instanceof SyntaxError?"Invalid constituent JSON.":e.message;}
  };
  mode.onchange=()=>{offset=0;draw();};
  controls.append(file,mode,tb("Clear universe",()=>{file.value="";reset();}));
  const guide=tn("details");
  guide.append(tn("summary","Constituent file fields"),
    tn("p","Include universe, unit (USD), basis (total return), membershipKnown, formation, skip, previous, asOf and rows. Each row needs id, sector, source, start and end (exclusive or null). Each observation requires date, known and value. Use formationIndex, skipIndex, priorIndex, endIndex, trailingCash, close and marketCap. Omit unavailable observations.","val-note"),
    tn("p","For movers, add movers with session, basis (split adjusted) and observedAt (UTC with Z on asOf). For each member, moves must repeat session and basis. Supply priorPrice and price (USD closes), priorShares and shares (share volume), each with only date, knownAt (UTC with Z) and value. Use the same share basis for both sessions. Rank ties share the same place. View Mover exclusions for missing or mismatched pairs.","val-note"));
  panel.append(tn("summary","Market breadth and constituent ranks"),controls,
    tn("p","Local universe independent of selected issuer. Supply consecutive market sessions, adjusted return indexes, matching trailing 12-month per-share cash and historical capitalization. Smallest first is a ranking, without a fixed microcap threshold.","val-note"),status,table,guide);
  $("gp-history").after(panel);
  new MutationObserver(()=>{panel.hidden=$("gp").classList.contains("expanded");}).observe($("gp"),{attributes:true,attributeFilter:["class"]});
}

function intradaySample(p,at,minutes) {
  const text=s=>typeof s==="string" && s.trim()!=="" && s.length<=180;
  const stamp=s=>text(s) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().replace(".000","")===s;
  function check(ok,msg){if(!ok) throw Error(msg);}
  check([p?.instrument,p?.venue,p?.source,p?.session,p?.eligibility].every(text) &&
    typeof p.currency==="string" && /^[A-Z]{3}$/.test(p.currency) && p.unit==="shares" &&
    Array.isArray(p.rows) && p.rows.length && p.rows.length<=25000,"Supply a single sourced venue sample with 1–25,000 observations.");
  check([p.start,p.end,at].every(stamp) && p.start<p.end && p.end<=at &&
    Date.parse(p.end)-Date.parse(p.start)<=86400000 && [1,5,15,30,60].includes(minutes),
    "Choose a completed UTC window up to one day within the cutoff.");
  const start=Date.parse(p.start),end=Date.parse(p.end),step=minutes*60000;
  const iso=t=>new Date(t).toISOString().replace(".000","");
  const bins=Array.from({length:Math.ceil((end-start)/step)},(_,i)=>({
    start:iso(start+i*step),end:iso(Math.min(end,start+(i+1)*step)),volume:0,turnover:0,trades:0,quotes:0
  }));
  const versions=new Map(), prints=new Map();
  let excluded=0,cancelled=0,corrected=0;
  for(const r of p.rows) {
    check(stamp(r?.known),"Use UTC timestamps with seconds and Z.");
    if(r.known>at) continue;
    check(text(r.id) && Number.isSafeInteger(r.version) && r.version>0 && ["trade","quote"].includes(r.type) &&
      stamp(r.time) && r.time>=p.start && r.time<p.end && r.time<=r.known &&
      r.instrument===p.instrument && r.venue===p.venue && typeof r.cancelled==="boolean",
      "Check observation time, venue, instrument, version and cancellation flag.");
    if(!versions.has(r.id)) versions.set(r.id,[]);
    versions.get(r.id).push(r);
  }
  const price=x=>Number.isFinite(x) && x>=0.000001 && x<=1e9;
  const size=x=>Number.isSafeInteger(x) && x>0 && x<=1e11;
  const seqs=new Set();
  for(const group of versions.values()) {
    group.sort((a,b)=>a.version-b.version);
    group.forEach((r,i)=>check(r.version===i+1 && r.type===group[0].type && (!i || group[i-1].known<=r.known),
      "Resolve duplicate or incomplete version history."));
    const r=group[group.length-1];
    corrected+=group.length-1;
    if(r.cancelled){cancelled++;continue;}
    const b=bins[Math.floor((Date.parse(r.time)-start)/step)];
    if(r.type==="trade") {
      check(typeof r.eligible==="boolean","Classify trade eligibility.");
      if(!r.eligible){excluded++;continue;}
      check(price(r.price) && size(r.shares),"Invalid trade price or shares.");
      b.volume+=r.shares;b.turnover+=r.price*r.shares;b.trades++;
      if(!prints.has(b)) prints.set(b,[]);
      prints.get(b).push(r);
    } else {
      check(price(r.bid) && price(r.ask) && r.ask>=r.bid && size(r.bidShares) && size(r.askShares) &&
        Number.isSafeInteger(r.sequence) && r.sequence>=0 && !seqs.has(r.sequence),
        "Check positive quote sizes, uncrossed prices and unique quote sequence.");
      seqs.add(r.sequence);b.quotes++;
      if(!b.last || r.time>b.last.time || r.time===b.last.time && r.sequence>b.last.sequence) b.last=r;
    }
  }
  let volume=0,turnover=0,spreads=0,observed=0,traded=0;
  for(const b of bins) {
    b.vwap=b.volume?b.turnover/b.volume:null;
    const tick=prints.get(b);
    if(tick) {
      const prices=tick.map(r=>r.price);
      b.high=Math.max(...prices);
      b.low=Math.min(...prices);
      // Version and receipt order do not establish execution order.
      tick.sort((a,c)=>a.time.localeCompare(c.time));
      function endpoint(first) {
        const time=(first?tick[0]:tick.at(-1)).time;
        const same=tick.filter(r=>r.time===time);
        if(same.every(r=>r.price===same[0].price)) return same[0].price;
        const unique=new Set();
        for(const r of same) {
          if(!Number.isSafeInteger(r.sequence) || r.sequence<0 || unique.has(r.sequence)) return null;
          unique.add(r.sequence);
        }
        same.sort((a,c)=>a.sequence-c.sequence);
        return (first?same[0]:same.at(-1)).price;
      }
      b.open=endpoint(true);
      b.close=endpoint(false);
      b.ordered=b.open!==null && b.close!==null;
    }
    if(b.volume) traded++;
    turnover+=b.turnover;volume+=b.volume;
    if(b.last) {
      b.spread=b.last.ask-b.last.bid;
      b.bps=20000*b.spread/(b.last.ask+b.last.bid);
      spreads+=b.bps;observed++;
    }
  }
  return {bins,volume,vwap:volume?turnover/volume:null,meanBps:observed?spreads/observed:null,
    observed,traded,excluded,cancelled,corrected};
}

// Each run has consecutive, ordered intervals. No interpolated prices,
// no bridging unobserved minutes and no comparison across a break.
function intradayRuns(bins) {
  const runs=[];
  let run=null;
  for(const b of bins) {
    if(!b.ordered) {run=null;continue;}
    if(!run || run.end!==b.start) {
      run={start:b.start,points:[]};
      runs.push(run);
    }
    run.end=b.end;
    run.points.push({date:b.start.slice(11,19),value:b.close,open:b.open,high:b.high,
      low:b.low,close:b.close,volume:b.volume});
  }
  return runs;
}

function intradayCandles(bins,currency) {
  const host=tn("div"), runs=intradayRuns(bins);
  const missing=bins.filter(b=>!b.trades).length, ambiguous=bins.filter(b=>b.trades && !b.ordered).length;
  host.append(tn("p",missing+" without eligible trades · "+ambiguous+" with unresolved order · "+
    "No candle crosses a gap. Volume and VWAP include all eligible trades.","val-note"));
  if(!runs.length) return host;
  const select=tn("select"), controls=tn("div",undefined,"monitor-controls"), plot=tn("div");
  const label=tn("label","Continuous window UTC ");
  select.setAttribute("aria-label","Continuous window UTC");
  select.style.maxWidth="100%";
  for(const [i,r] of runs.entries()) {
    const end=r.end.slice(0,10)===r.start.slice(0,10)?r.end.slice(11,19):r.end.slice(0,19);
    select.add(new Option(r.start.slice(0,19)+" – "+end+" · "+r.points.length,String(i)));
  }
  select.value=String(runs.length-1);
  label.append(select);
  controls.append(label);
  host.append(controls,plot);
  function render() {
    const run=runs[Number(select.value)];
    plot.replaceChildren();
    if(!run || !plot.isConnected) return;
    drawGraphitePlot(plot,run.points,"Candles",0,false);
    const output=plot.querySelector("output"), svg=plot.querySelector("svg"), slider=plot.querySelector("input");
    Object.assign(output.style,{display:"flex",gap:"4px 12px",flexWrap:"wrap"});
    Object.assign(svg.style,{display:"block",width:"100%",height:"auto",maxHeight:"none"});
    svg.setAttribute("aria-label","Observed intraday candles in "+currency+" and volume in shares");
    slider.setAttribute("aria-label","Inspect intraday trade interval");
    slider.style.width="100%";
    plot.querySelector("p").textContent="Interval starts in UTC · Prices in "+currency+" · Volume in shares · Inspect with pointer or arrow keys.";
  }
  select.onchange=render;
  requestAnimationFrame(render);
  return host;
}

function mountIntradaySample() {
  const panel=tn("details"),controls=tn("div"),file=tn("input"),cut=tn("input"),interval=tn("select");
  const status=tn("p","","val-note"),output=tn("div");
  panel.id="intraday-sample";panel.style.flexBasis="100%";panel.style.minWidth="0";
  Object.assign(controls.style,{display:"flex",flexWrap:"wrap",gap:"6px",alignItems:"center"});
  status.setAttribute("role","status");
  file.type="file";file.accept=".json";cut.type="datetime-local";cut.step="1";cut.value=cut.max=report.as_of+"T23:59:59";
  for(const n of [1,5,15,30,60]) interval.add(new Option(n+" min",String(n)));
  for(const [name,el] of [["Observations JSON",file],["Known by UTC",cut],["Sample interval",interval]]) {
    const label=tn("label",name+" ");el.setAttribute("aria-label",name);label.append(el);controls.append(label);
  }
  let token=0,sample;
  function draw() {
    output.replaceChildren();status.textContent="";
    if(!sample) return;
    try {
      if(!cut.validity.valid) throw Error("Choose a cutoff through "+report.as_of+".");
      const p=sample,at=cut.value+(cut.value.length===16?":00Z":"Z");
      const s=intradaySample(p,at,Number(interval.value)),n=s.bins.length;
      const fmt=x=>x==null?"—":x.toLocaleString("en-US",{maximumFractionDigits:7});
      status.textContent=[p.instrument,p.venue,p.session,p.currency,p.source,"Known by "+at,"Trade rule · "+p.eligibility].join(" · ");
      const box=tn("div");
      function page(i) {
        const utc=t=>t.slice(0,10)+" "+t.slice(11,19);
        const rows=s.bins.slice(i,i+12).map(b=>[utc(b.start),utc(b.end),b.last?utc(b.last.time):null,b.quotes,fmt(b.last?.bid),fmt(b.last?.ask),
          fmt(b.last?.bidShares),fmt(b.last?.askShares),fmt(b.spread),fmt(b.bps),b.trades,fmt(b.volume||null),fmt(b.vwap),
          fmt(b.open),fmt(b.high),fmt(b.low),fmt(b.close),!b.trades?"No trades":b.ordered?"Ordered":"Check sequence"]);
        box.replaceChildren(terminalTable(["Start UTC","End excl.","Quote UTC","Quotes","Bid","Ask","Bid sh","Ask sh","Spread","bp","Trades","Trade sh","VWAP","Open","High","Low","Close","Order"],rows));
        if(i) box.append(tb("Previous",()=>page(i-12)));
        if(i+12<n) box.append(tb("Next",()=>page(i+12)));
      }
      page(0);
      output.append(tn("p","Quoted intervals "+s.observed+"/"+n+" · Mean spread "+fmt(s.meanBps)+" bp · Traded intervals "+
        s.traded+"/"+n+" · Observed volume "+fmt(s.volume||null)+" shares · Sample VWAP "+fmt(s.vwap)+" "+p.currency),
        tn("p","Excluded trades "+s.excluded+" · Cancelled "+s.cancelled+" · Replaced versions "+s.corrected+
          " · Missing intervals may reflect gaps or inactivity. No carry-forward.","val-note"),intradayCandles(s.bins,p.currency),box);
    } catch(e) {output.replaceChildren();status.textContent=e.message;}
  }
  function clear(){token++;file.value="";sample=null;draw();}
  file.onchange=async()=>{
    const item=file.files[0];clear();const seq=token;
    if(!item) return;
    try {
      if(item.size>8000000) throw Error();
      const data=JSON.parse(await item.text());
      if(seq!==token) return;
      if(!data || typeof data!=="object") throw Error();
      sample=data;draw();
    } catch {if(seq===token) status.textContent="Use an intraday JSON object up to 8 MB.";}
  };
  cut.oninput=interval.onchange=draw;controls.append(tb("Clear observations",clear));
  const help=tn("details");
  help.append(tn("summary","Observation fields"),
    tn("p","Supply instrument, venue, session, source, eligibility, currency, unit (shares), start, end and rows. Use UTC timestamps with seconds and Z. Rows need instrument, venue, id, type, time, known, version from 1 and cancelled flag.","val-note"),
    tn("p","quote · sequence, bid, ask, bidShares, askShares. trade · eligible flag, price and shares. Supply unique nonnegative execution sequence numbers to order trades at the same second. Use full replacements.","val-note"));
  panel.append(tn("summary","Intraday research · spreads, depth and VWAP"),
    tn("p","Private instrument independent of chart selection. Last quote per interval, equally weighted across observed intervals. VWAP uses eligible trades only. Research use only.","val-note"),
    controls,help,status,output);
  $("gp-history").after(panel);
  new MutationObserver(()=>{panel.hidden=$("gp").classList.contains("expanded");}).observe($("gp"),{attributes:true,attributeFilter:["class"]});
}

// Compare two supplied close series to an explicit list of expected sessions.
// No venue translation, currency conversion, carry-forward or inferred schedule.
function sourceSpread(p,cutoff,delay) {
  const utc=x=>typeof x==="string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(x) &&
    Number.isFinite(Date.parse(x)) && new Date(x).toISOString().replace(".000Z","Z")===x;
  const text=x=>typeof x==="string" && x.length>0 && x.length<=100 && x===x.trim() && !/[\x00-\x1f]/.test(x);
  const requireField=(ok,msg)=>{if (!ok) throw Error(msg);};
  requireField(utc(cutoff) && Number.isInteger(delay) && delay>=0 && delay<=1440,"Use UTC and a maximum delay from 0 to 1440 minutes.");
  requireField(Array.isArray(p?.sources) && p.sources.length===2 && p.sources.every(text) &&
    p.sources[0].toLowerCase()!==p.sources[1].toLowerCase() && p.permitted===true,
    "Two distinct sources with private comparison permission are required.");
  const basis=["instrument","venue","currency","adjustment","unit","closeType"];
  requireField(basis.every(k=>text(p[k])) && /^[A-Z]{3}$/.test(p.currency) &&
    ["raw","split","total_return"].includes(p.adjustment) &&
    (p.adjustment==="raw" || text(p.factorSet)), "Check instrument, venue, currency, units, close type and adjustment basis.");
  if (p.adjustment!=="raw") basis.push("factorSet");
  requireField(Array.isArray(p.sessions) && p.sessions.length>0 && p.sessions.length<=2500 &&
    Array.isArray(p.rows) && p.rows.length<=20000,"Use 1–2,500 sessions and at most 20,000 observations.");
  const schedule=new Map();
  for (const s of p.sessions) {
    requireField(text(s?.id) && utc(s.close) && !schedule.has(s.id),"Invalid or duplicate session.");
    schedule.set(s.id,{...s,feeds:[[],[]]});
  }
  for (const r of p.rows) {
    const s=schedule.get(r?.session), i=p.sources.indexOf(r?.source);
    requireField(s && i>=0 && utc(r.known) && utc(r.published) && r.known>=r.published &&
      Number.isSafeInteger(r.version) && r.version>0,"Check session, source, revision and UTC clocks.");
    if (r.known<=cutoff) s.feeds[i].push(r);
  }
  function inspect(r,s) {
    const state=name=>({state:name,version:r.version,known:r.known,published:r.published,
      lagSeconds:(Date.parse(r.known)-Date.parse(s.close))/1000});
    if (r.withdrawn===true) return state("Withdrawn");
    const different=basis.filter(k=>p[k]!==r[k]);
    if (r.close!==s.close) different.push("session close");
    if (different.length) return state("Mismatch · "+different.join(", "));
    if (r.published<s.close || !Number.isFinite(r.price) || r.price<=0 || r.price>1e12 ||
        r.price<1e-10 || r.withdrawn!==false) return state("Invalid close");
    if (Date.parse(r.known)-Date.parse(s.close)>delay*60000) return state("Late");
    return {...state("Eligible"),value:r.price};
  }
  function latest(rows,s) {
    if (!rows.length) return {state:"Missing",history:[]};
    rows.sort((a,b)=>a.version-b.version);
    const history=rows.map((r,i)=>{
      requireField(r.version===i+1 && (!i || rows[i-1].known<r.known),"Revision order is incomplete or ambiguous.");
      return inspect(r,s);
    });
    // Never backfill from an older eligible close after a cancellation or invalid revision.
    return {...history.at(-1),history};
  }
  return [...schedule.values()].filter(s=>s.close<=cutoff).sort((a,b)=>b.close.localeCompare(a.close)).map(s=>{
    const [a,b]=s.feeds.map(rows=>latest(rows,s));
    const delta=a.value!=null && b.value!=null ? b.value-a.value : null;
    return {session:s.id,close:s.close,a,b,delta,bps:delta===null?null:delta/a.value*10000};
  });
}

function sourceSpreadCounts(rows,key) {
  if(!["a","b"].includes(key)) throw Error("Choose a comparison source.");
  const counts=new Map();
  let revisions=0;
  for(const r of rows) {
    const item=r[key], name=item.state.split(" · ")[0];
    counts.set(name,(counts.get(name)||0)+1);
    revisions+=Math.max(0,item.history.length-1);
  }
  return {counts,revisions};
}

function mountSourceSpread() {
  const panel=tn("details"), controls=tn("div",undefined,"monitor-controls"), file=tn("input");
  Object.assign(controls.style,{display:"flex",alignItems:"center",gap:"6px",flexWrap:"wrap"});
  panel.id="source-spread";
  panel.style.flexBasis="100%";
  panel.style.minWidth="0";
  const cutoff=tn("input"), delay=tn("input"), gaps=tn("input"), status=tn("p"), output=tn("div");
  status.setAttribute("role","status");
  file.type="file"; file.accept=".json";
  cutoff.type="datetime-local"; cutoff.step="1"; cutoff.value=cutoff.max=report.as_of+"T23:59:59";
  Object.assign(delay,{type:"number",min:"0",max:"1440",value:"60"});
  gaps.type="checkbox";
  for (const [label,el] of [["Permitted prices",file],["Known by UTC",cutoff],["Max delay (min)",delay],["Gaps only",gaps]]) {
    const wrapper=tn("label",label+" ");
    Object.assign(wrapper.style,{display:"flex",alignItems:"center",whiteSpace:"nowrap",gap:"4px"});
    Object.assign(el.style,{height:"auto",width:el===delay?"5rem":"auto",padding:"3px",borderRadius:"2px"});
    el.setAttribute("aria-label",label);
    wrapper.append(el); controls.append(wrapper);
  }
  let token=0, packet, offset=0;
  function draw() {
    output.replaceChildren();
    status.textContent="";
    if (!packet) return;
    try {
      if (!cutoff.value || !cutoff.validity.valid || !delay.value) throw Error("Choose a UTC cutoff through the report date and a delay.");
      const time=cutoff.value+(cutoff.value.length===16?":00Z":"Z");
      const p=packet, all=sourceSpread(p,time,Number(delay.value));
      const pairs=all.filter(r=>r.delta!==null);
      const rows=gaps.checked?all.filter(r=>r.delta===null):all;
      status.textContent=[p.instrument,p.venue,p.currency+" / "+p.unit,p.closeType,p.adjustment,
        p.adjustment==="raw"?"":p.factorSet,"A · "+p.sources[0],"B · "+p.sources[1],"Known by "+time,
        pairs.length+" of "+all.length+" comparable",pairs.filter(x=>x.delta!==0).length+" differing",
        (all.length-pairs.length)+" gaps"].filter(Boolean).join(" · ");
      const fmt=n=>n==null?"—":n.toLocaleString("en-US",{maximumSignificantDigits:15});
      const signed=n=>n>0?"+"+fmt(n):fmt(n);
      if(all.length) for(const [key,source] of [["a",p.sources[0]],["b",p.sources[1]]]) {
        const {counts,revisions}=sourceSpreadCounts(all,key);
        const summary=Array.from(counts,([name,count])=>name+" "+count);
        output.append(tn("p",[source+" · All completed sessions",...summary,"Revisions "+revisions].join(" · "),"val-note"));
      }
      function detail(d) {
        if (!d.known) return d.state;
        const item=tn("details"), listing=tn("div");
        item.append(tn("summary",d.state+" · v"+d.version),listing);
        function page(index) {
          const entries=d.history.slice(Math.max(0,index-10),index).reverse();
          listing.replaceChildren();
          for(const e of entries) {
            const block=tn("div");
            const label=e.version===d.version?"Latest":"Superseded";
            block.append(tn("strong",label+" v"+e.version+" · "+e.state+(e.value==null?"":" · "+fmt(e.value))),
              tn("div","Published "+e.published),tn("div","Known "+e.known),
              tn("div","Known minus scheduled close "+signed(e.lagSeconds)+" s"));
            listing.append(block);
          }
          if(index>10) listing.append(tb("Older revisions",()=>page(index-10)));
          if(index<d.history.length) listing.append(tb("Newer revisions",()=>page(Math.min(index+10,d.history.length))));
        }
        item.addEventListener("toggle",()=>{if(item.open && !listing.childElementCount) page(d.history.length);});
        return item;
      }
      if (!rows.length) output.append(tn("p",all.length?"No gaps.":"No completed sessions by this cutoff."));
      else output.append(terminalTable(["Session","Close UTC","A","A evidence","B","B evidence","B − A","Difference (bp)"],
        rows.slice(offset,offset+20).map(r=>[r.session,r.close,fmt(r.a.value),detail(r.a),fmt(r.b.value),detail(r.b),
          signed(r.delta),signed(r.bps)])));
      if (offset) output.append(tb("Previous sessions",()=>{offset-=20;draw();}));
      if (offset+20<rows.length) output.append(tb("More sessions",()=>{offset+=20;draw();}));
    } catch (e) {status.textContent=e.message;}
  }
  const update=()=>{offset=0;draw();};
  function clear(){token++;file.value="";packet=null;update();}
  file.onchange=async()=>{
    const f=file.files[0];clear();const id=token;
    if (!f) return;
    try {
      if (f.size>8000000) throw Error();
      const data=JSON.parse(await f.text());
      if (token!==id) return;
      if (!data || typeof data!=="object") throw Error();
      packet=data;update();
    } catch {if (id===token) status.textContent="Use a valid JSON file up to 8 MB.";}
  };
  cutoff.oninput=delay.oninput=gaps.onchange=update;
  controls.append(tb("Clear prices",clear));
  const help=tn("details");
  help.append(tn("summary","File fields"),
    tn("p","Supply permitted (true), sources [A, B], instrument, venue, currency, unit, closeType and adjustment (raw, split or total_return). Include factorSet for adjusted series. Sessions in sessions have id and close. Repeat the basis and close per observation in rows."),
    tn("p","Rows include session, source, price, version starting at 1, withdrawn (boolean), published and known. Use UTC timestamps through seconds ending in Z. Supply all revisions and expected sessions, including missing days."));
  panel.append(tn("summary","Price sources · differences and gaps"),
    tn("p","Private file independent of the selected ticker. Difference = (B − A) / A × 10,000 bp. Late means known after the session close plus your tolerance. Expand a source to inspect earlier versions through the cutoff. Only each latest eligible observation enters a pair. No carry-forward, source ranking or automated provider requests.","val-note"),
    controls,help,status,output);
  $("gp-history").after(panel);
  new MutationObserver(()=>{panel.hidden=$("gp").classList.contains("expanded");}).observe($("gp"),{attributes:true,attributeFilter:["class"]});
  window.addEventListener("pagehide",clear);
}
