// Opt-in, present-day feeds are deliberately outside the dated SEC report.
const connectedHost = "https://yelsky-connected.myel-extelldevelopmentllc.workers.dev/";
function currentSymbol(row) {
  const venue = {NASDAQ:"NASDAQ",N:"NYSE",A:"AMEX",P:"NYSEARCA",Z:"CBOE"}[row?.exchange];
  if (!venue || !/^[A-Z][A-Z0-9.]{0,11}$/.test(row.ticker)) return "";
  return venue+":"+row.ticker;
}
function connectedLink(text, href) {
  const a=tn("a",text);
  a.href=href;
  a.target="_blank";
  a.rel="noopener noreferrer";
  return a;
}
function marketPanel(host, symbol, newsOnly=false, open=false) {
  host.querySelector("#personal-stream")?.disconnect();
  host.querySelector("#owner-price")?.disconnect();
  host.replaceChildren();
  if (!symbol && !newsOnly) {
    if (terminalState.selected) host.append(tn("p","No verified exchange symbol for this listing.","val-note"));
    return;
  }
  const body=tn("div",undefined,"feed-grid");
  const title=newsOnly ? "Stock market news" : symbol+" · Price, market cap & news";
  const button=tb(title,()=>show(!body.childElementCount));
  const prices=symbol?pricePanel(symbol,()=>{
    if(!body.childElementCount) show(true);
    body.scrollIntoView({block:"nearest"});
  }):null;
  function show(active) {
    prices?.disconnect();
    body.replaceChildren();
    button.textContent=(active?"Close ":"Open ")+title;
    button.setAttribute("aria-expanded",String(active));
    if (!active) return;
    for (const view of newsOnly?["news"]:["quote","news"]) {
      const frame=tn("iframe");
      frame.title=(symbol||"Market")+(view==="news"?" news":" quote and market capitalization");
      frame.className="feed-"+view;
      frame.referrerPolicy="no-referrer";
      frame.setAttribute("sandbox","allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox");
      frame.src=connectedHost+"market?"+new URLSearchParams({view,symbol});
      body.append(frame);
    }
    const source=symbol?"symbols/"+symbol.replace(":","-")+"/":"news/";
    body.append(connectedLink("Open directly on TradingView ↗","https://www.tradingview.com/"+source));
  }
  host.append(button,tn("small"," TradingView · delayed US prices · current provider news. Separate from dated scans and exports.","val-note"),body);
  if (symbol) {body.before(prices);host.append(personalStream(symbol));}
  show(open);
}
function initConnected() {
  const panel=tn("div",undefined,"connected-panel");
  panel.id="issuer-market";
  $("terminal-selected").after(panel);
  marketPanel(panel,currentSymbol(terminalState.selected));
  const room=tn("section",undefined,"connected-panel");
  room.id="market-news";
  const heading=$("view-news").querySelector(".page-heading");
  heading.querySelector("p").textContent="Follow current stock news and review filing events separately.";
  heading.after(room);
  if (report.news_status!=="available") $("news-query").closest("section").hidden=true;
  marketPanel(room,"",true);
  $("price-connection").textContent="Market · quotes and provider news";
  function disconnect() {
    $("personal-stream")?.disconnect();
    $("owner-price")?.disconnect();
  }
  new MutationObserver(()=>{
    if ($("view-terminal").hidden) disconnect();
  }).observe($("view-terminal"),{attributes:true,attributeFilter:["hidden"]});
  window.addEventListener("pagehide",disconnect);
  initTraffic();
  initVault();
  initSourceDesk();
  queueMicrotask(initCountryCycle);
  queueMicrotask(initMacroEvidence);
}
// The Worker shares a single aircraft allowance across all map centers.
// Hold only a deadline in this tab, never searches, callsigns or coordinates.
function flightRetryDeadline(header,now) {
  const value=(header||"").trim();
  // Retry-After supports delta seconds and IMF-fixdate. Refuse partial numbers
  // and ambiguous dates, and use a conservative wait when the header is absent.
  const fallback=now+900000;
  if (/^\d+$/.test(value)) {
    const end=now+Number(value)*1000;
    return !Number.isSafeInteger(end)||end>8640000000000000 ? Infinity : Math.max(now+1000,end);
  }
  const time=Date.parse(value);
  return Number.isFinite(time) && new Date(time).toUTCString()===value && time>now ? time : fallback;
}

function flightRetryNotice(deadline) {
  if (!Number.isFinite(deadline)) return "Try again later.";
  // Round up so the displayed second is never earlier than the deadline.
  return "Try again after "+new Date(Math.ceil(deadline/1000)*1000).toISOString().slice(0,19).replace("T"," ")+" UTC.";
}

function initTraffic() {
  const panel=tn("details",undefined,"connected-panel"), controls=tn("div",undefined,"monitor-controls");
  panel.id="live-traffic";
  const status=tn("p"), source=tn("p",undefined,"val-note"), display=tn("div");
  status.setAttribute("role","status");
  panel.append(tn("summary","Transport · world maps and regional feeds"),controls,status,source,display);
  $("view-atlas").querySelector(".monitor-header").after(panel);
  const feeds={vessels:"Vessels · AIS",flights:"Flights · ADS-B",trains:"Rail"};
  const buttons={}, filter=tn("input");
  filter.placeholder="Find ID or callsign";
  filter.setAttribute("aria-label","Filter live transport");
  let selected="", task, timer, expiry, trailExpiry, data, area;
  const world=tn("div",undefined,"monitor-controls"), areaForm=tn("div",undefined,"monitor-controls");
  world.id="world-traffic";
  controls.before(world,areaForm,tn("strong","Finland & Gulf of Finland · local feeds"));
  world.append(tn("strong","Global coverage"));
  function showMap(key,url,content) {
    stop();
    selected=key;filter.hidden=true;
    const frame=tn("iframe");
    frame.title=key;
    frame.referrerPolicy="origin";
    // geOps requires a standard cross-origin frame for its SSO and map initialization.
    // Its origin is pinned both here and by the report's frame-src policy.
    if (key==="MyShipTracking")
      frame.setAttribute("sandbox","allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms");
    frame.allow="fullscreen";
    frame.src=url;
    display.append(frame);
    status.textContent=content;
    source.append(tb("Reload map",()=>showMap(key,url,content)),connectedLink("Open "+key+" ↗",key==="MyShipTracking"?"https://www.myshiptracking.com/":url),
      " · Third-party interactive map. Coverage and delays vary. For research only.");
  }
  const ships=tb("World vessels",()=>showMap("MyShipTracking",connectedHost+"maritime",
    "MyShipTracking · worldwide AIS. Pan and zoom, then select a vessel to check its last report."));
  ships.id="world-vessels";
  const rail=tb("World rail & transit",()=>showMap("geOps","https://mobility.portal.geops.io/en/world.geops.transit",
    "geOps · positions are estimated from timetables unless a real-time indicator is shown. Check the source for each vehicle."));
  rail.id="world-rail";
  world.append(ships,rail);
  const marine=tn("div",undefined,"monitor-controls"),ports=tn("select"),number=tn("input");
  ports.id="ais-port";
  ports.setAttribute("aria-label","World port");
  ports.append(new Option("Choose a port",""));
  for(const [,name,x,y] of atlasData.points.filter(r=>r[0]==="port"&&Math.abs(r[3])<=85).sort((a,b)=>a[1].localeCompare(b[1])))
    ports.append(new Option(name+" · "+y+"°, "+x+"°",[y,x].join(",")));
  const openPort=tb("View port",()=>{
    if(!ports.value) return;
    const [lat,lon]=ports.value.split(",");
    showMap("MyShipTracking",connectedHost+"maritime?"+new URLSearchParams({lat,lon}),
      "MyShipTracking · "+ports.selectedOptions[0].text+" · reference location from Natural Earth.");
  });
  openPort.id="ais-open-port";
  openPort.disabled=true;
  ports.onchange=()=>{openPort.disabled=!ports.value;};
  number.id="ais-mmsi";number.inputMode="numeric";number.maxLength=9;
  number.setAttribute("aria-label","Vessel MMSI");
  const locate=mmsi=>{
    if(!/^[2-7]\d{8}$/.test(mmsi)) {
      stop();status.textContent="Enter a nine-digit vessel MMSI starting with 2–7.";return;
    }
    number.value=mmsi;
    showMap("MyShipTracking",connectedHost+"maritime?mmsi="+mmsi,
      "MyShipTracking · requested MMSI "+mmsi+". Confirm the identifier and last report on the map. Some vessels have no recent signal.");
  };
  const find=tb("Locate vessel",()=>locate(number.value.trim()));
  find.id="ais-locate";
  marine.append(tn("strong","World AIS"),ports,openPort,"MMSI",number,find);
  world.after(marine,tn("p","View port and Locate vessel send only the selected coordinates or public MMSI to MyShipTracking. No AISStream account is needed.","val-note"));
  let tracked="";
  const trails=new Map();
  const airports=tn("select"), latitude=tn("input"),longitude=tn("input");
  airports.id="flight-center";
  airports.setAttribute("aria-label","Flight map center");
  airports.append(new Option("Select airport or enter coordinates",""));
  for(const [,name,x,y] of atlasData.points.filter(r=>r[0]==="airport").sort((a,b)=>a[1].localeCompare(b[1])))
    airports.append(new Option(name,[y,x].join(",")));
  for (const [el,name,max,start] of [[latitude,"Latitude",90,40.6],[longitude,"Longitude",180,-73.8]]) {
    el.type="number";el.min=-max;el.max=max;el.step="any";el.value=start;
    el.setAttribute("aria-label",name);
    el.oninput=()=>{airports.value="";};
  }
  airports.onchange=()=>{
    if(airports.value) [latitude.value,longitude.value]=airports.value.split(",");
  };
  const search=tb("Track flights",()=>{
    if([latitude,longitude].some(input=>!Number.isFinite(input.valueAsNumber)||!input.checkValidity())) {
      stop();status.textContent="Use latitude from −90 to 90 and longitude from −180 to 180.";return;
    }
    startFeed("flights",{lat:Math.round(latitude.valueAsNumber*10)/10,lon:Math.round(longitude.valueAsNumber*10)/10});
  });
  search.id="world-flights";
  areaForm.append(tn("strong","World flights"),airports,"Lat",latitude,"Lon",longitude,search);
  const filters=tn("div",undefined,"monitor-controls");
  controls.after(filters);
  // These are rectangular filters on the current Fintraffic response.
  // Changing the window never requests additional AIS data.
  const waters=tn("select");
  waters.id="ais-window";
  waters.setAttribute("aria-label","Vessel map window");
  const windows=[
    ["Full regional feed",17,33,57,67],
    ["Gulf of Finland",22,31,59,61.5],
    ["Archipelago Sea",19,23,59,61],
    ["Gulf of Bothnia",17,26,60,67],
  ];
  for(const [i,[label]] of windows.entries()) waters.append(new Option(label,String(i)));
  waters.onchange=()=>{tracked="";paint();};
  const format=time=>new Date(time).toISOString().slice(11,19);
  function stop() {
    task?.abort();
    clearTimeout(timer);
    clearTimeout(expiry);
    clearTimeout(trailExpiry);
    display.replaceChildren();
    status.textContent="Select a feed to start. Positions expire after five minutes. For research only.";
    source.replaceChildren();
    waters.hidden=true;waters.value="0";
    data=null;area=null;filter.hidden=false;tracked="";trails.clear();
    selected="";
    for (const b of Object.values(buttons)) b.setAttribute("aria-pressed","false");
  }
  function transportRows(kind, rows, received, retrieved=null, issues=null) {
    const pattern=kind==="vessels"?/^MMSI [2-7]\d{8}$/:
      kind==="flights"?/^[A-Z]{3}\d[A-Z0-9]{0,4}$/:
      kind==="trains"?/^Train \d{1,6}$/:null;
    if (!pattern || !Array.isArray(rows) || !validTrafficTime(received)) return [];
    const samples=new Map(), latest=new Map();
    for (const row of rows.slice(0,1000)) {
      if (typeof row?.id!=="string" || !pattern.test(row.id) ||
          !validTrafficTime(row.time) || row.time>received+5000 || received-row.time>=300000 ||
          !Number.isFinite(row.lat) || Math.abs(row.lat)>90 ||
          !Number.isFinite(row.lon) || Math.abs(row.lon)>180) continue;
      const {id,lat,lon,time}=row;
      // Cached positions also had to be current at provider retrieval.
      // The daily vessel particulars may have been fetched separately later.
      if (retrieved!==null && (time>retrieved+5000 || retrieved-time>=300000)) {
        if (issues) issues.timeErrors++;
        continue;
      }
      const clean={id,lat,lon,time};
      if (kind==="vessels") {
        if (Number.isFinite(row.knots) && row.knots>=0 && row.knots<102.3) clean.knots=row.knots;
        if (Number.isFinite(row.course) && row.course>=0 && row.course<360) clean.course=row.course;
        const ship=vesselParticulars(row.ship,received);
        if (ship) clean.ship=ship;
      }
      // Resolve ties at each timestamp before choosing the latest one.
      // Delayed packets may also challenge a previously displayed point.
      const key=id+"@"+time, prior=samples.get(key);
      if (prior) {
        if (JSON.stringify(prior.row)!==JSON.stringify(clean)) prior.conflict=true;
        continue;
      }
      const sample={row:clean,conflict:false};
      samples.set(key,sample);
      if (!latest.has(id) || latest.get(id).row.time<time) latest.set(id,sample);
    }
    if (issues && kind==="vessels") {
      for (const sample of samples.values()) {
        const {id,time}=sample.row;
        if (latest.get(id)!==sample) (issues.historyChecks??=[]).push(sample);
        else if (sample.conflict) (issues.ties??=[]).push({id,time});
      }
    }
    const positions=[];
    for (const {row,conflict} of latest.values()) if (!conflict) positions.push(row);
    if (issues) issues.conflicts=latest.size-positions.length;
    return positions;
  }
  function vesselParticulars(ship, now) {
    if (!ship || typeof ship!=="object" || Array.isArray(ship) ||
        !validTrafficTime(ship.updated) || ship.updated>now+5000 || now-ship.updated>86400000) return null;
    const clean={};
    for (const [key,max] of [["name",20],["call",7],["destination",20]]) {
      const value=ship[key];
      if (typeof value==="string" && value.length<=max && /^[ -~]+$/.test(value)) {
        const label=value.replace(/[@ ]+$/,"").trim();
        if (label) clean[key]=label;
      }
    }
    if (typeof ship.imo==="string" && /^[1-9]\d{6}$/.test(ship.imo)) {
      const sum=[...ship.imo.slice(0,6)].reduce((total,digit,i)=>total+Number(digit)*(7-i),0);
      if (sum%10===Number(ship.imo[6])) clean.imo=ship.imo;
    }
    if (Number.isInteger(ship.type) && ship.type>0 && ship.type<100) clean.type=ship.type;
    if (Number.isFinite(ship.draught) && ship.draught>0 && ship.draught<=25.5 &&
        Number.isInteger(ship.draught*10)) clean.draught=ship.draught;
    const eta=typeof ship.eta==="string" && /^(\d\d)-(\d\d) (\d\d):(\d\d)$/.exec(ship.eta);
    // AIS has no year. February 29 is a valid report without inferring an arrival date.
    if (eta && +eta[1]>=1 && +eta[1]<=12 && +eta[2]>=1 &&
        +eta[2]<=new Date(Date.UTC(2000,+eta[1],0)).getUTCDate() &&
        +eta[3]<24 && +eta[4]<60) clean.eta=ship.eta;
    return Object.keys(clean).length?{...clean,updated:ship.updated}:null;
  }
  function validTrafficTime(value) {
    return Number.isSafeInteger(value) && value>=1e12 && value<=8640000000000000;
  }
  function safeUtc(value) {
    return validTrafficTime(value)?new Date(value).toISOString().slice(0,16).replace("T"," ")+" UTC":null;
  }
  function normalizeTransportReceipt(kind,result,received) {
    if (!["vessels","flights","trains"].includes(kind) || result?.kind!==kind ||
        !validTrafficTime(received) || !Array.isArray(result.rows) || result.rows.length>1000) return null;
    const floor=kind==="flights"?200:60;
    const interval=Number.isSafeInteger(result.interval) && result.interval>=floor && result.interval<=3600
      ? result.interval : floor;
    const retrieved=validTrafficTime(result.retrieved) && result.retrieved<=received+5000 ?
      result.retrieved:null;
    const issues={conflicts:0,timeErrors:0};
    const rows=transportRows(kind,result.rows,received,retrieved,issues);
    return {kind,rows,interval,retrieved,...issues};
  }
  // Only speed and course need to survive a missed poll. Associate them
  // with the in-memory point for its five-minute position lifetime.
  const recentMotion=new WeakMap();
  function pruneVesselTrails(history, now) {
    let next=Infinity;
    for (const [id,points] of history) {
      const recent=now-points[0].time>=1800000 || points.at(-1).time>now+5000 ?
        points.filter(p=>now-p.time<1800000 && p.time<=now+5000) : points;
      for (const point of points) {
        if (!recentMotion.has(point)) continue;
        if (now-point.time>=300000 || point.time>now+5000) recentMotion.delete(point);
        else next=Math.min(next,point.time+300000);
      }
      if (!recent.length) history.delete(id);
      else {
        if (recent!==points) history.set(id,recent);
        next=Math.min(next,recent[0].time+1800000);
      }
    }
    return next;
  }
  function expireVesselTrails() {
    // Expire even during a long Retry-After. This timer never polls a feed.
    clearTimeout(trailExpiry);
    const now=Date.now(), first=trails.get(tracked)?.[0];
    const next=pruneVesselTrails(trails,now);
    if (first && now-first.time>=1800000 && data) paint();
    if (Number.isFinite(next))
      trailExpiry=setTimeout(expireVesselTrails,Math.max(100,next-now));
  }
  function updateVesselTrails(history, rows, now, receipt={}, previous=[]) {
    pruneVesselTrails(history,now);
    const last=new Map(previous.map(r=>[r.id,r])), current=[];
    // Keep an unresolved time without either coordinate. A repeated copy
    // cannot restore it, even after a feed gap. Never store ship particulars.
    function record({id,time,lon,lat,knots,course,ship},contested,historyOnly=false) {
      const points=history.get(id)||[], prior=last.get(id);
      const i=points.findIndex(p=>p.time===time), existing=points[i];
      if (historyOnly && (!existing || existing.conflict)) return;
      const motion=recentMotion.get(existing);
      const conflict=contested || existing && (existing.conflict || existing.lon!==lon || existing.lat!==lat) ||
        motion && (motion.knots!==knots || motion.course!==course) ||
        prior?.time===time && ship && prior.ship?.updated===ship.updated && JSON.stringify(ship)!==JSON.stringify(prior.ship);
      if (historyOnly && !conflict) return;
      const point=conflict?{time,conflict:true}:{time,lon,lat};
      if (!conflict) recentMotion.set(point,{knots,course});
      if (existing) {
        recentMotion.delete(existing);
        points[i]=point;
      } else {
        points.push(point);
        points.sort((a,b)=>a.time-b.time);
        if (points.length>31) recentMotion.delete(points.shift());
      }
      history.set(id,points);
      return conflict?"conflicts":points.at(-1).time>time?"older":null;
    }
    for (const tie of receipt.ties||[]) record(tie,true);
    delete receipt.ties;
    // Older rows bundled with a newer position are evidence against an
    // existing timestamp only. Never append or retain this extra payload.
    for (const {row,conflict} of receipt.historyChecks||[]) {
      if (record(row,conflict,true)) receipt.trailConflicts=(receipt.trailConflicts||0)+1;
    }
    delete receipt.historyChecks;
    for (const row of rows) {
      const issue=record(row,false);
      if (issue) receipt[issue]=(receipt[issue]||0)+1;
      else current.push(row);
    }
    return current;
  }
  function trafficFailure(kind,http,code,retryAfter,now) {
    const quota=http===429 || code==="http-429" || code==="flight-quota";
    const empty=!quota && code==="no-recent-data";
    const state=quota?"quota":empty?"empty":"failed";
    const message=quota?"Provider request limit reached.":empty?"No recent positions reported.":
      code==="timeout"?"The provider request timed out.":
      code==="invalid-json"?"The provider response was malformed.":
      code==="invalid-receipt"?"The position report could not be validated.":
      "No current response.";
    const minimum=now+(kind==="flights"?200000:60000);
    const explicit=quota || !!retryAfter?.trim();
    const until=explicit?Math.max(minimum,flightRetryDeadline(retryAfter,now)):minimum;
    return {state,message,until,explicit};
  }
  function paint() {
    clearTimeout(expiry);
    if (!data) return;
    const now=Date.now();
    const fresh=transportRows(selected,data.rows,now);
    data.rows=fresh;
    const marineWindow=selected==="vessels"?windows[waters.selectedIndex]:null;
    const [label,west,east,south,north]=marineWindow||[];
    const visible=marineWindow?fresh.filter(r=>r.lon>=west&&r.lon<=east&&r.lat>=south&&r.lat<=north):fresh;
    const query=filter.value.trim().toLowerCase();
    const rows=visible.filter(r=>[r.id,r.ship?.name,r.ship?.call,r.ship?.destination,r.ship?.imo].join(" ").toLowerCase().includes(query));
    display.replaceChildren();
    status.textContent=rows.length+" of "+fresh.length+" recent positions · "+feeds[selected]+
      " · retrieved "+(safeUtc(data.retrieved)||"unknown time")+" · refresh every "+data.interval+"s";
    if (data.conflicts) status.textContent+=" · IDs withheld for conflicting reports ("+data.conflicts+")";
    if (data.trailConflicts) status.textContent+=" · Conflicting historical points withheld ("+data.trailConflicts+")";
    if (data.timeErrors) status.textContent+=" · Reports withheld for inconsistent times ("+data.timeErrors+")";
    if (data.older) status.textContent+=" · Older reports omitted from current positions ("+data.older+")";
    if(marineWindow) {
      status.textContent+=" · "+label+" · "+south+"–"+north+"° N, "+west+"–"+east+"° E · "+visible.length+" in window";
      if(rows.length) {
        const latest=Math.max(...rows.map(r=>r.time));
        status.textContent+=" · latest shown "+new Date(latest).toISOString().slice(0,19).replace("T"," ")+" UTC";
      }
    }
    if (fresh.length) {
      const next=Math.min(...fresh.map(r=>Math.min(r.time+300000,
        r.ship?r.ship.updated+86400001:Infinity)));
      expiry=setTimeout(paint,Math.max(100,next-Date.now()));
    }
    if (!rows.length) {
      display.append(tn("p",fresh.length?"No matching positions.":"No recent positions. Waiting for the next refresh."));
      return;
    }
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    const center=area||(marineWindow?{lat:(south+north)/2,lon:(west+east)/2}:{lat:62,lon:25});
    const width=area?Math.min(360,Math.max(10,6/Math.max(.01,Math.cos(center.lat*Math.PI/180)))):marineWindow?east-west:16;
    const height=area?Math.max(7,Math.min(24,width*.5)):marineWindow?north-south:10,scale=Math.max(.7,width/16);
    svg.setAttribute("viewBox",[180+center.lon-width/2,90-center.lat-height/2,width,height].join(" "));
    svg.setAttribute("role","img");
    svg.setAttribute("aria-label",feeds[selected]+" · "+center.lat+", "+center.lon);
    const draw=(tag,attrs,title)=>{
      const node=document.createElementNS(svg.namespaceURI,tag);
      for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
      if (title) {
        const label=document.createElementNS(svg.namespaceURI,"title");
        label.textContent=title;
        node.append(label);
      }
      svg.append(node);
      return node;
    };
    const shifts=[0];
    if (center.lon-width/2 < -180) shifts.push(-360);
    if (center.lon+width/2 > 180) shifts.push(360);
    for (const shift of shifts) for (const [,name,d] of atlasData.areas)
      draw("path",{d,transform:"translate("+shift+" 0)",fill:"var(--surface-2)",stroke:"var(--muted)","stroke-width":.015*scale},name);
    if(area) draw("circle",{cx:180+center.lon,cy:90-center.lat,r:.11*scale,fill:"var(--gold)"},"Search center");
    for (const [name,x,y] of [["Helsinki",24.94,60.17],["Tallinn",24.75,59.44],["Oulu",25.47,65.01],["Turku",22.27,60.45]])
      draw("text",{x:180+x,y:90-y,fill:"var(--ink)","font-size":.29}).textContent=name;
    const xPos=x=>180+center.lon+((x-center.lon+540)%360)-180;
    const dots=rows.map(r=>draw("circle",{cx:xPos(r.lon),cy:90-r.lat,r:.066*scale,fill:"var(--accent)",stroke:"var(--ink)","stroke-width":.01},r.id+" · "+format(r.time)));
    const table=tn("div"), detail=tn("div","Select a dot or identifier to locate a position.");
    let page=0, active, line;
    const focus=i=>{
      if(Date.now()-rows[i].time>=300000) return paint();
      active?.setAttribute("r",.066*scale);
      active?.setAttribute("fill","var(--accent)");
      active=dots[i];
      active.setAttribute("r",.16*scale);
      active.setAttribute("fill","var(--gold)");
      svg.append(active);
      const r=rows[i];
      tracked=r.id;
      line?.remove();
      detail.textContent=[r.id,Math.abs(r.lat).toFixed(4)+(r.lat<0?"° S":"° N"),Math.abs(r.lon).toFixed(4)+(r.lon<0?"° W":"° E"),format(r.time)+" UTC"].join(" · ");
      if(selected==="vessels") {
        const v=r.ship,points=(trails.get(r.id)||[]).filter(p=>Date.now()-p.time<1800000 && p.time<=r.time);
        const history=points.filter(p=>!p.conflict);
        const label=[v?.name,v?.call,v?.imo&&"IMO "+v.imo,
          r.knots!=null&&r.knots+" kn",r.course!=null&&"Course "+r.course+"°",
          v?.type&&"AIS type "+v.type,v?.destination&&"Reported destination "+v.destination,
          v?.eta&&"Reported ETA "+v.eta+" UTC (month-day, no year)",v?.draught!=null&&"Draught "+(v.draught===25.5?"≥":"")+v.draught+" m",
          v&&safeUtc(v.updated)?"Particulars reported "+safeUtc(v.updated):"No recent vessel particulars"];
        detail.append(tn("br"),label.filter(Boolean).join(" · "),tn("br"),
          tn("span",history.length+" observed point"+(history.length===1?"":"s")+" in this tab · up to 30 minutes across all windows. "),
          tb("Locate on world map",()=>locate(r.id.slice(5))));
        if(history.length>1) {
          detail.append(tn("span"," First to latest observation "+format(history[0].time)+"–"+format(history.at(-1).time)+
            " UTC. Tracks break at conflicting reports and gaps over five minutes."));
          const log=tn("details");
          log.append(tn("summary","Observed positions · UTC"),
            terminalTable(["Observed","Latitude","Longitude","Gap (s)"],history.map((p,n)=>[
              new Date(p.time).toISOString().slice(0,19).replace("T"," "),p.lat.toFixed(4),p.lon.toFixed(4),
              n?String((p.time-history[n-1].time)/1000):"—"
            ])));
          detail.append(log);
          const d=history.map((p,n)=>{
            const prev=history[n-1], gap=!prev || p.time-prev.time>300000 ||
              points.some(t=>t.conflict && t.time>prev.time && t.time<p.time);
            return (gap?"M":"L")+xPos(p.lon)+" "+(90-p.lat);
          }).join(" ");
          line=draw("path",{d,fill:"none",stroke:"var(--gold)","stroke-width":.035,"pointer-events":"none"});
        }
      }
    };
    const activeRow=rows.findIndex(r=>r.id===tracked);
    if(activeRow>=0) focus(activeRow);
    dots.forEach((dot,i)=>dot.onclick=()=>focus(i));
    function render() {
      const prev=tb("Previous",()=>{page--;render();}),next=tb("Next",()=>{page++;render();});
      prev.disabled=!page;
      next.disabled=(page+1)*12>=rows.length;
      table.replaceChildren(terminalTable(["Identifier","Latitude","Longitude","Seen UTC"],
        rows.slice(12*page,12*page+12).map((r,i)=>[tb(r.ship?.name?r.ship.name+" · "+r.id:r.id,()=>focus(12*page+i)),r.lat.toFixed(4),r.lon.toFixed(4),format(r.time)])),
        prev,tn("span"," "+(page+1)+" / "+Math.ceil(rows.length/12)+" "),next);
    }
    render();
    display.append(svg,detail,table);
  }
  let flightHold=0;
  const responseHolds=new Map();
  function showTrafficFailure(failure) {
    clearTimeout(expiry);
    data=null;
    display.replaceChildren();
    const wait=Math.ceil(failure.until-Date.now());
    // A long Retry-After must never wrap into a zero-delay timer.
    if (!Number.isFinite(wait) || wait>2147483647) {
      status.textContent=failure.message+" "+flightRetryNotice(failure.until);
      return;
    }
    status.textContent=failure.message+" Retrying in "+Math.max(1,Math.ceil(wait/1000))+" seconds.";
    timer=setTimeout(refresh,Math.max(1000,wait));
  }
  function showFlightLimit() {
    const center=area||{lat:60,lon:25};
    stop();
    status.textContent="The shared flight feed has reached its request limit. "+flightRetryNotice(flightHold);
    const link=connectedLink("Open ADSB.lol map ↗","https://adsb.lol/?"+new URLSearchParams({...center,zoom:7}));
    link.id="flight-map-alternative";
    source.append(link," · View this area on the provider’s site. The link shares the map center. The external map includes unfiltered traffic.");
  }
  async function refresh() {
    if (document.hidden || $("view-atlas").hidden || !panel.open) return stop();
    if (selected==="flights" && Date.now()<flightHold) return showFlightLimit();
    const key=selected+(area?"?"+new URLSearchParams(area):"");
    const held=responseHolds.get(key);
    if (held && Date.now()<held.until) return showTrafficFailure(held);
    responseHolds.delete(key);
    const controller=task=new AbortController();
    const started=Date.now();
    let http,code,retryAfter;
    try {
      const res=await fetch(connectedHost+key,{credentials:"omit",redirect:"error",signal:controller.signal});
      if (task!==controller || controller.signal.aborted) return;
      http=res.status;
      if (selected==="flights" && (res.status===429 ||
          ["flight-quota","http-429"].includes(res.headers.get("X-Feed-Status")))) {
        flightHold=flightRetryDeadline(res.headers.get("Retry-After"),Date.now());
        if(typeof publicFeedReceipt==="function") publicFeedReceipt("flights",http,"quota",null,null,flightHold,Date.now()-started);
        return showFlightLimit();
      }
      if(!res.ok) {
        code=res.headers.get("X-Feed-Status");
        retryAfter=res.headers.get("Retry-After");
        throw Error();
      }
      code="invalid-json";
      const packet=await res.json();
      code="invalid-receipt";
      if (task!==controller || controller.signal.aborted) return;
      const received=Date.now(), result=normalizeTransportReceipt(selected,packet,received);
      if (!result) throw Error();
      if (selected==="vessels") {
        result.rows=updateVesselTrails(trails,result.rows,received,result,data?.rows);
        expireVesselTrails();
      }
      data=result;
      paint();
      if(typeof publicFeedReceipt==="function") {
        const now=Date.now();
        const count=transportRows(selected,result.rows,now).length;
        publicFeedReceipt(selected,http,count?"received":"empty",count,result.retrieved,null,received-started);
      }
    } catch {
      if (task!==controller || controller.signal.aborted) return;
      const failure=trafficFailure(selected,http,code,retryAfter,Date.now());
      if(failure.explicit) responseHolds.set(key,failure);
      if(typeof publicFeedReceipt==="function")
        publicFeedReceipt(selected,http,failure.state,failure.state==="empty"?0:null,null,
          failure.explicit?failure.until:null,Date.now()-started);
      return showTrafficFailure(failure);
    }
    timer=setTimeout(refresh,data.interval*1000);
  }
  function startFeed(key,center=null) {
      const label=feeds[key];
      stop();
      filter.value="";
      selected=key;area=center;
      waters.hidden=key!=="vessels";
      filter.placeholder=key==="vessels"?"Ship, MMSI, IMO or destination":"Find ID or callsign";
      buttons[key].setAttribute("aria-pressed","true");
      status.textContent="Loading "+label+"…";
      source.append(...(key==="flights"?[connectedLink("ADSB.lol","https://www.adsb.lol/")," · ",
        connectedLink("ODbL 1.0","https://opendatacommons.org/licenses/odbl/1-0/"),area?" · Airline callsigns within 150 nm of "+area.lat+"°, "+area.lon+"°":" · Airline callsigns within 100 nm of 60° N, 25° E"]:
        [connectedLink("Fintraffic / Digitraffic","https://www.digitraffic.fi/en/")," · ",
        connectedLink("CC BY 4.0","https://creativecommons.org/licenses/by/4.0/")]),
        " · Filtered and reformatted, up to 1,000 positions. No warranty. Never use for navigation. Independent of the historical cutoff.");
      if(key==="vessels") source.append(" Map windows filter current positions by coordinates. Voyages are self-reported. Select a ship for its recent track. Stop or leave Atlas to clear this tab’s tracks.");
      refresh();
  }
  for (const [key,label] of Object.entries(feeds)) {
    buttons[key]=tb(label,()=>startFeed(key));
    buttons[key].id="track-"+key;
    controls.append(buttons[key]);
  }
  filters.append(waters,filter,tb("Stop",stop));
  filter.oninput=paint;
  panel.ontoggle=()=>{if(!panel.open) stop();};
  document.addEventListener("visibilitychange",()=>{if (document.hidden) stop();});
  new MutationObserver(()=>{if ($("view-atlas").hidden) stop();}).observe($("view-atlas"),{attributes:true,attributeFilter:["hidden"]});
  stop();
}

// A personal streaming entitlement stays in the current tab. Never send it to
// Graphite, include it in exports or persist it with browser research.
function personalStream(symbol) {
  const ticker=symbol.split(":")[1];
  const panel=tn("details"), input=tn("input"), status=tn("output");
  panel.id="personal-stream";
  input.type="password";
  input.autocomplete="off";
  input.placeholder="Personal Finnhub token";
  input.setAttribute("aria-label",input.placeholder);
  const quote=tn("div"),cap=tn("div");
  let socket,deadline,expiry,last,request;
  async function snapshot(path,token,target,controller) {
    target.textContent="Loading Finnhub "+(path==="quote"?"price":"capitalization")+"…";
    try {
      const response=await fetch("https://finnhub.io/api/v1/"+path+"?symbol="+encodeURIComponent(ticker),{
        headers:{"X-Finnhub-Token":token},cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])
      });
      if (!response.ok) throw Error();
      const record=await response.json();
      if (controller.signal.aborted) return;
      if (path==="quote") {
        const {c,t}=record;
        if(!Number.isFinite(c)||c<=0||!Number.isSafeInteger(t)||t<=0||t*1000>Date.now()+5000) throw Error();
        target.textContent=ticker+" · Last quoted $"+c.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:6})+
          " · "+new Date(t*1000).toISOString().slice(0,19).replace("T"," ")+" UTC";
      } else {
        const {marketCapitalization:amount,currency}=record;
        if(record.ticker!==ticker || currency!=="USD" || !Number.isFinite(amount) || amount<=0) throw Error();
        target.textContent="Finnhub market cap · $"+amount.toLocaleString("en-US",{maximumFractionDigits:2})+
          " million · profile retrieved "+new Date().toISOString().slice(0,19).replace("T"," ")+" UTC";
      }
    } catch {
      if (!controller.signal.aborted) target.textContent=(path==="quote"?"Latest quote":"USD market cap")+" unavailable.";
    }
  }
  function stop(message="Disconnected.") {
    clearTimeout(deadline);
    clearTimeout(expiry);
    request?.abort();
    quote.textContent=cap.textContent="";
    const current=socket;
    socket=null;
    current?.close();
    input.value="";
    status.textContent=message;
  }
  const start=tb("Connect live",()=>{
    const token=input.value.trim();
    if (!/^[A-Za-z0-9_-]{12,128}$/.test(token)) {
      status.textContent="Enter your personal token.";
      return;
    }
    stop("Connecting…");
    request=new AbortController();
    snapshot("quote",token,quote,request);
    snapshot("stock/profile2",token,cap,request);
    last=0;
    let ws;
    try {ws=socket=new WebSocket("wss://ws.finnhub.io?token="+encodeURIComponent(token));}
    catch {stop("Connection unavailable.");return;}
    deadline=setTimeout(()=>stop("Connection timed out."),15000);
    ws.onopen=()=>{
      if (socket!==ws) return;
      clearTimeout(deadline);
      ws.send(JSON.stringify({type:"subscribe",symbol:ticker}));
      status.textContent="Connected · waiting for "+ticker+" trades during market hours.";
    };
    ws.onmessage=event=>{
      if (socket!==ws) return;
      let message;
      try {message=JSON.parse(event.data);} catch {return;}
      if (message.type==="error") {stop("Check your Finnhub token and exchange access.");return;}
      if (message.type!=="trade" || !Array.isArray(message.data)) return;
      for (const trade of message.data) {
        const {p,t,s}=trade||{};
        if (s!==ticker || !Number.isFinite(p) || p<=0 || !Number.isSafeInteger(t) ||
          t<last || t>Date.now()+5000 || Date.now()-t>=60000) continue;
        last=t;
        status.textContent=ticker+" · $"+p.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:6})+
          " · Finnhub trade · "+new Date(t).toISOString().slice(11,19)+" UTC";
        clearTimeout(expiry);
        expiry=setTimeout(()=>{status.textContent="Connected · no recent trade for "+ticker+".";},Math.max(0,t+60000-Date.now()));
      }
    };
    ws.onclose=ws.onerror=()=>{
      if(socket!==ws) return;
      clearTimeout(deadline);
      clearTimeout(expiry);
      socket=null;
      status.textContent="Live trades disconnected. Check feed access before reconnecting.";
    };
  });
  panel.append(tn("summary","Live trades · "+ticker+" · personal feed"),
    tn("p","Connect directly to Finnhub with your own authorized personal subscription. One connection per token. Your token stays out of Graphite storage. Quotes depend on market hours and permissions. "),
    connectedLink("Finnhub account ↗","https://finnhub.io/dashboard"),input,start,tb("Disconnect",()=>stop()),status,quote,cap);
  panel.ontoggle=()=>{if (!panel.open) stop();};
  panel.disconnect=()=>stop();
  return panel;
}

// The public widget and the private price service have distinct data paths.
// The one-time approval code cannot be used as a bearer credential.
const priceHost="https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev";
const marketDeviceKey="yelsky.quote.device";
function marketDevice() {
  const key=readPreference(marketDeviceKey,"");
  return /^[a-f0-9]{64}$/.test(key)?key:"";
}
// Private setup is intentional and isolated from all public research actions.
function privateFeedSettings(onForget) {
  const panel=tn("details"), box=tn("div"), note=tn("p");
  panel.id="private-feed-settings";
  note.setAttribute("role","status");
  const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
  let version=0;
  const reset=()=>{
    version++;
    box.replaceChildren();
    note.textContent=marketDevice()?"Device key saved locally. A saved key alone does not verify access.":"Using public sources.";
    $("owner-price")?.disconnect();
  };
  const setup=tb("Set up private feeds",async()=>{
    reset();
    const current=version;
    try {
      const key=marketDevice()||hex(crypto.getRandomValues(new Uint8Array(32)));
      localStorage.setItem(marketDeviceKey,key);
      const input=new TextEncoder().encode("yelsky-market-v1/"+key);
      const code=tn("input");
      code.value=hex(new Uint8Array(await crypto.subtle.digest("SHA-256",input)));
      if(version!==current||key!==marketDevice()||!panel.open) return;
      code.readOnly=true;
      code.setAttribute("aria-label","Public device fingerprint");
      const copy=tb("Copy fingerprint",async()=>{
        try {await navigator.clipboard.writeText(code.value);copy.textContent="Copied";}
        catch {code.select();}
      });
      note.textContent="For private services only, run the GitHub workflow with approve and paste this public fingerprint into device. The 30-day grant replaces the previous browser. Then check connections.";
      box.replaceChildren(code,copy,connectedLink("Device settings on GitHub ↗","https://github.com/myelextelldevelopmentllc-creator/yelsky-holdings/actions/workflows/quote-device.yml"));
    } catch {note.textContent="Private setup needs secure storage. Public sources remain available.";}
  });
  const forget=tb("Forget price access",()=>{
    try {localStorage.removeItem(marketDeviceKey);onForget();reset();note.textContent="Local device key removed. Revoke its grant in GitHub if needed.";}
    catch {note.textContent="Could not clear browser storage.";}
  });
  panel.append(tn("summary","Private feed settings"),setup,forget,note,box);
  panel.ontoggle=reset;
  window.addEventListener("storage",event=>{if(!event.key||event.key===marketDeviceKey) reset();});
  window.addEventListener("pagehide",reset);
  return panel;
}
function pricePanel(symbol,openPublic) {
  const ticker=symbol.split(":")[1], card=tn("section",undefined,"price-card");
  card.id="owner-price";
  const status=tn("output");
  function publicIds() {
    const row=terminalState.selected;
    ids.replaceChildren(tn("span",symbol+(row?.cik?" · SEC CIK "+row.cik:"")+" · FIGI unverified · "),
      connectedLink("Search OpenFIGI ↗","https://www.openfigi.com/search?query="+encodeURIComponent(ticker)));
  }
  const ids=tn("div"), lookup=tb("Look up FIGIs",findIds);
  ids.setAttribute("role","status");
  let mapping;
  function clearIds() {
    mapping?.abort();
    ids.replaceChildren();
    lookup.disabled=false;
  }
  async function findIds() {
    clearIds();
    const current=mapping=new AbortController();
    lookup.disabled=true;
    try {
      const token=marketDevice();
      if(!/^[a-f0-9]{64}$/.test(token)) {
        publicIds();
        return;
      }
      ids.textContent="Checking OpenFIGI for "+ticker+"…";
      const res=await fetch(priceHost+"/identifiers/"+encodeURIComponent(ticker),{
        credentials:"omit",redirect:"error",cache:"no-store",referrerPolicy:"no-referrer",
        headers:{Authorization:"Bearer "+token},signal:AbortSignal.any([current.signal,AbortSignal.timeout(12000)])});
      if(current.signal.aborted||!card.isConnected) return;
      if(res.status===403||res.status===401) {
        publicIds();
        return;
      }
      if(!res.ok) throw Error();
      const data=await res.json();
      if(current.signal.aborted||!card.isConnected||marketDevice()!==token) return;
      if(data.symbol!==ticker||!Array.isArray(data.candidates)||data.candidates.length>20) throw Error();
      const count=data.candidates.length;
      const label=count>1?count+" candidates · ambiguous":count?"1 candidate":"No matching identifier";
      ids.replaceChildren(tn("p",ticker+" · "+label+" · "+new Date(data.checked).toISOString().slice(0,16).replace("T"," ")+" UTC"));
      for(const item of data.candidates) {
        const line=tn("div",undefined,"source-line");
        for(const [key,name] of [["figi","Instrument"],["compositeFIGI","Composite"],["shareClassFIGI","Share class"]]) {
          const value=item[key];
          if(value!=null&&!/^[A-Z0-9]{12}$/.test(value)) throw Error();
          line.append(tn("span",name+" · "+(value??"Unavailable")));
        }
        ids.append(line);
      }
    } catch {
      if(!current.signal.aborted) publicIds();
    } finally {if(mapping===current) lookup.disabled=false;}
  }
  let timer,controller,running=false;
  function stop() {
    clearIds();
    clearTimeout(timer);
    controller?.abort();
    running=false;
    toggle.textContent="Show price";
    status.textContent="";
  }
  function publicPrice(){
    stop();
    openPublic();
    status.textContent=ticker+" · TradingView · US prices may be delayed.";
  }
  async function poll(device) {
    clearTimeout(timer);
    controller?.abort();
    if(!running||!card.isConnected||$("view-terminal").hidden) return stop();
    if(document.hidden) {
      status.textContent="Paused while the tab is hidden.";
      timer=setTimeout(()=>poll(device),5000);return;
    }
    const current=controller=new AbortController();
    try {
      const result=await fetch(priceHost+"/quote/"+encodeURIComponent(ticker),{
        credentials:"omit",redirect:"error",cache:"no-store",referrerPolicy:"no-referrer",
        headers:{Authorization:"Bearer "+device},signal:AbortSignal.any([current.signal,AbortSignal.timeout(12000)])});
      if(current.signal.aborted) return;
      if(result.status===401||result.status===403) return publicPrice();
      if(!result.ok) throw Error();
      const {price,observed,checked,symbol:returned}=await result.json();
      if(current.signal.aborted) return;
      if(ticker!==returned||!Number.isFinite(price)||price<=0||!Number.isFinite(observed)||
         !Number.isFinite(checked)||observed>checked+5000||observed<=0) throw Error();
      if(marketDevice()!==device) return stop();
      const recent=checked-observed<60000;
      status.textContent=ticker+" · $"+price.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:6})+
        (recent?" · recent quote":" · last reported price")+" · "+new Date(observed).toISOString().slice(0,19).replace("T"," ")+
        " UTC · Finnhub · checked every 5s";
      timer=setTimeout(()=>poll(device),5000);
    } catch {
      if(current.signal.aborted) return;
      publicPrice();
    }
  }
  const toggle=tb("Show price",()=>{
    if(running) return stop();
    const device=marketDevice();
    if(!device) return publicPrice();
    running=true;
    toggle.textContent="Stop live price";
    status.textContent="Checking Finnhub…";
    poll(device);
  });
  lookup.title="Look up US ticker candidates. Verify the exchange and share class independently.";
  card.append(toggle,lookup,status,ids);
  card.disconnect=stop;
  return card;
}

// Public annual WDI snapshot, independent of the private file-import workspace.
const cycleCountries = "ARG AUS BRA CAN CHN DEU FRA GBR IDN IND ITA JPN KOR MEX RUS SAU TUR USA ZAF".split(" ");
function countryCycle(pages, year, cutoff, peers=cycleCountries) {
  if(!Array.isArray(peers) || !peers.length || peers.length>cycleCountries.length ||
     peers.some(code=>!cycleCountries.includes(code)) || new Set(peers).size!==peers.length)
    throw Error("Select distinct national economies from the list.");
  const fields = ["NY.GDP.MKTP.KD.ZG", "FP.CPI.TOTL.ZG", "SL.UEM.TOTL.ZS", "BN.CAB.XOKA.GD.ZS"];
  if (!Array.isArray(pages) || !pages.length || pages.length > 10 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(cutoff) || !Number.isFinite(Date.parse(cutoff)) ||
      new Date(cutoff).toISOString().slice(0,10) !== cutoff ||
      !Number.isInteger(year) || year < 1961 || year >= Number(cutoff.slice(0,4)))
    throw Error("Use a completed calendar year and valid report date.");
  const updates = new Map(), data = new Map();
  for (const page of pages) {
    if (!Array.isArray(page) || page.length !== 2 || !Array.isArray(page[1])) throw Error("Invalid WDI page.");
    const [meta,records] = page, id = records[0]?.indicator?.id;
    if (!fields.includes(id)) continue;
    const updated = meta?.lastupdated;
    if (String(meta?.sourceid) !== "2" || meta.page !== 1 || meta.pages !== 1 ||
        records.length !== meta.total || records.length > 5000 || updates.has(id) ||
        typeof updated !== "string" || !/^\d{4}-\d\d-\d\d$/.test(updated) ||
        !Number.isFinite(Date.parse(updated)) || new Date(updated).toISOString().slice(0,10) !== updated ||
        updated > cutoff) throw Error("Invalid, duplicate or future WDI page.");
    updates.set(id,updated);
    for (const r of records) {
      if (r?.indicator?.id !== id) throw Error("Mixed indicator identities.");
      if (!cycleCountries.includes(r.countryiso3code)) continue;
      const key = [r.countryiso3code,id,r.date].join("/");
      if (typeof r.date !== "string" || !/^\d{4}$/.test(r.date) ||
          r.date >= updated.slice(0,4) || data.has(key) ||
          (r.value !== null && (!Number.isFinite(r.value) || Math.abs(r.value) > 1e6 ||
            (id === fields[2] && (r.value < 0 || r.value > 100)))))
        throw Error("Invalid or duplicate WDI observation.");
      data.set(key, r.value);
    }
  }
  if (!updates.has(fields[0])) throw Error("No real GDP growth series in this snapshot.");
  const rows = peers.map(code => {
    const value = (i, y = year) => data.get([code,fields[i],y].join("/")) ?? null;
    const growth = value(0), prior = value(0,year-1), inflation = value(1);
    const unemployment = value(2), balance = value(3);
    const phase = growth === null ? "Unknown" : prior === null ? "No prior" :
      growth === 0 ? "Flat" : growth < 0 ? (prior < 0 ? "Continued decline" : "Turned negative") :
      prior < 0 ? "Rebound" : growth > prior ? "Accelerating" : growth < prior ? "Slowing" : "Steady";
    // Descriptive thresholds only. Never infer an official recession or crisis.
    const pressure = [growth, inflation, balance].includes(null) ? null :
      Number(growth < 0) + Number(inflation >= 10) + Number(balance <= -5);
    const factors = [growth,inflation,unemployment,balance].includes(null) ? null :
      [growth,-Math.abs(inflation-2),-unemployment,balance];
    return {code, growth, prior, inflation, unemployment, balance, phase, pressure, factors, score:null};
  });
  const eligible = rows.filter(r => r.factors);
  const matched = updates.size === fields.length && new Set(updates.values()).size === 1;
  if (matched && eligible.length >= 3) {
    for (const row of eligible) {
      row.components = row.factors.map((v,i) => {
        const lower = eligible.filter(r => r.factors[i] < v).length;
        const ties = eligible.filter(r => r.factors[i] === v).length;
        return {lower,ties,rank:100 * (lower + (ties-1)/2) / (eligible.length-1)};
      });
      row.score = row.components.reduce((sum,c) => sum+c.rank,0) / row.components.length;
    }
  }
  for (const row of rows) if (!matched) row.pressure = null;
  rows.sort((a,b) => (b.score ?? -1) - (a.score ?? -1) || a.code.localeCompare(b.code));
  const sources=fields.map(id=>({id,updated:updates.get(id)??null,url:"https://data.worldbank.org/indicator/"+id}));
  const stale=sources.some(s=>s.updated && Date.parse(cutoff)-Date.parse(s.updated)>365*86400000);
  return {rows, complete:eligible.length, matched, sources, stale,
    dates:fields.map(id => id+" "+(updates.get(id) ?? "unavailable"))};
}

function countryCycleHistory(pages,year,cutoff,peers,focus,span) {
  if(!Array.isArray(peers)||!peers.includes(focus)||![3,5,10].includes(span))
    throw Error("Choose an economy from this cohort and a supported history.");
  const years=[];
  for(let y=year;y>=Math.max(1961,year-span+1);y--) {
    const result=countryCycle(pages,y,cutoff,peers);
    const row=result.rows.find(r=>r.code===focus);
    const absent=["growth","inflation","unemployment","balance"].filter(key=>row[key]===null);
    const reason=absent.length?"Missing "+absent.join(", "):!result.matched?"Unmatched WDI updates":
      result.complete<3?"Fewer than three complete economies":"Scored";
    years.push({year:y,...row,complete:result.complete,reason,sources:result.sources,
      eligible:result.rows.filter(r=>r.factors).map(r=>r.code).sort()});
  }
  if(!years.length) throw Error("Choose a completed calendar year.");
  return years;
}

function cycleHistoryCSV(years,cutoff,peers) {
  const names=["growth","inflation","unemployment","balance"];
  return [["report_cutoff","requested_economies","economy","year","score_status","complete_economies",
    "prior_growth_pct","growth_pct","annual_phase","inflation_pct","unemployment_pct","current_account_pct_gdp",
    "pressure_count","score","vintage_basis",...names.flatMap(name=>["rank","ties_including_self","contribution","indicator","updated","source"].map(v=>name+"_"+v))],
    ...years.map(r=>[cutoff,peers.join(" "),r.code,r.year,r.reason,r.eligible.join(" "),r.prior,r.growth,r.phase,
      r.inflation,r.unemployment,r.balance,r.pressure,r.score,"World Bank WDI · latest revisions",
      ...r.sources.flatMap(({id,updated,url},i)=>{
        const part=r.components?.[i];
        return [part?.rank,part?.ties,part?part.rank/4:null,id,updated,url];
      })])];
}

function showCycleHistory(pages,study,year,cutoff,peers,pct) {
  const box=tn("div"), toolbar=tn("div",undefined,"monitor-controls"), detail=tn("div");
  box.id="cycle-history";
  const field=(label,options)=>{
    const wrap=tn("label",label+" "), control=tn("select");
    for(const code of options) control.add(new Option(code,code));
    wrap.append(control);toolbar.append(wrap);
    return control;
  };
  const focus=field("Cycle economy",peers), span=field("Calendar years",["3","5","10"]);
  focus.value=peers.includes("USA")?"USA":study.rows[0].code;
  span.value="5";
  function draw() {
    detail.replaceChildren();
    try {
      const years=countryCycleHistory(pages,year,cutoff,peers,focus.value,Number(span.value));
      const current=years[0], data=cycleHistoryCSV(years,cutoff,peers);
      const notes=tn("p","Peer ranks use complete observations in each year. Ties include the selected economy and split the tied ranks. Each percentile contributes one quarter of its value. Peer membership can change. Missing years stay blank in exports.","val-note");
      detail.append(tn("h3",current.code+" · revised annual history"),notes,
        tb("Export cycle history",()=>terminalCSV(data,"wdi-cycle-"+current.code+"-"+year+".csv")),
        terminalTable(["Year","GDP growth","Phase","CPI","Unemployment","Current acct / GDP","Pressure / 3","Score / 100","Eligibility","Complete economies"],
          years.map(r=>[r.year,pct(r.growth),r.phase,pct(r.inflation),pct(r.unemployment),pct(r.balance),r.pressure,
            r.score?.toFixed(2),r.reason,r.complete+" / "+peers.length+" · "+r.eligible.join(" ")])));
      const factors=["Real GDP growth · higher","CPI inflation · closer to 2%","Unemployment · lower","Current account / GDP · higher"];
      detail.append(tn("h3",year+" · "+current.reason),terminalTable(["Factor","Observed","Below","Tied","Percentile","Points","World Bank WDI"],
        current.sources.map(({updated,url},i)=>{
          const p=current.components?.[i], source=tn("a",updated||"Series details");
          source.href=url;source.target="_blank";source.rel="noopener noreferrer";
          return [factors[i],pct([current.growth,current.inflation,current.unemployment,current.balance][i]),
            p?.lower,p?.ties,p?.rank.toFixed(2),p?(p.rank/4).toFixed(2):null,source];
        })));
    } catch(error){detail.replaceChildren(tn("p",error.message,"val-alert"));}
  }
  focus.onchange=span.onchange=()=>detail.replaceChildren();
  toolbar.append(tb("Inspect cycle history",draw));
  box.append(toolbar,detail);
  return box;
}

function initCountryCycle() {
  const root = tn("section"), panel = tn("details"), year = tn("input");
  root.id = "country-cycle";
  root.append(panel);
  root.className = "health-section";
  root.style.gridColumn = "1 / -1";
  root.style.minWidth = "0";
  const macro = $("global-economy").closest(".macro-workspace");
  (macro || $("global-economy")).prepend(root);
  year.type = "number";
  year.min = "1961";
  year.max = year.value = String(Number(report.as_of.slice(0,4))-1);
  year.setAttribute("aria-label","Cycle observation year");
  const label = tn("label","Observation year"), result = tn("div");
  label.append(year);
  result.setAttribute("role","status");
  let version = 0;
  const toolbar=tn("div",undefined,"monitor-controls"), group=tn("select"), custom=tn("input");
  const cohort=tn("label","Peer group "), subset=tn("label","Economy codes ");
  for(const [name,codes] of [["G20 national economies",cycleCountries.join(" ")],["G7","CAN DEU FRA GBR ITA JPN USA"],
    ["North America","CAN MEX USA"],["Custom G20 subset","custom"]]) group.add(new Option(name,codes));
  custom.value=cycleCountries.join(" ");custom.maxLength=100;custom.autocomplete="off";
  cohort.append(group);subset.append(custom);subset.hidden=true;
  const invalidate=()=>{version++;result.replaceChildren();};
  year.oninput=custom.oninput=invalidate;
  group.onchange=()=>{subset.hidden=group.value!=="custom";invalidate();};
  const run = tb("Compare annual cycles",async () => {
    const token = ++version;
    result.replaceChildren(tn("p","Reading published WDI observations…"));
    try {
      if (!year.validity.valid || !year.value) throw Error("Choose a completed calendar year.");
      const peers=(group.value==="custom"?custom.value:group.value).trim().toUpperCase().split(/[\s,]+/);
      if(peers.some(c=>!cycleCountries.includes(c)) || peers.length!==new Set(peers).size)
        throw Error("Use distinct G20 country codes. "+cycleCountries.join(" "));
      const response = await fetch("./world-indicators.json",{cache:"no-cache",credentials:"omit",redirect:"error",
        referrerPolicy:"no-referrer",mode:"same-origin",signal:AbortSignal.timeout(30000)});
      if (!response.ok || !response.headers.get("Content-Type")?.startsWith("application/json"))
        throw Error("Published World Bank data unavailable.");
      const text = await response.text();
      if (token !== version) return;
      if (text.length > 10000000) throw Error("Snapshot exceeds size limit.");
      const pages=JSON.parse(text);
      const study = countryCycle(pages, Number(year.value),report.as_of,peers);
      const pct = v => v === null ? "Unavailable" : v.toFixed(2)+"%";
      const summary = study.complete + "/"+peers.length+" complete · " + (study.stale?"WDI update over a year old · ":"") + (study.matched ?
        "Common WDI update · minimum three complete economies for scores" : "Missing or mixed updates. Composite measures withheld.");
      result.replaceChildren(tn("p",summary,"val-note"),
        tn("p","World Bank WDI · " + study.dates.join(" · "),"val-note"),
        renderFinancialTable({title:year.value+" · annual conditions · "+peers.length+" national G20 economies",
          headers:["Economy","Prior growth","GDP growth","Annual phase","CPI","Unemployment","Current acct / GDP","Pressure","Score / 100"],
          rows:study.rows.map(r => [r.code,pct(r.prior),pct(r.growth),r.phase,pct(r.inflation),
            pct(r.unemployment),pct(r.balance),r.pressure === null ? "Unavailable" : r.pressure + " / 3",
            r.score === null ? "Unavailable" : r.score.toFixed(1)])}),
        showCycleHistory(pages,study,Number(year.value),report.as_of,peers,pct));
    } catch (e) {
      if (token === version) result.replaceChildren(tn("p",e instanceof SyntaxError ?
        "Invalid WDI snapshot." : e.message,"val-alert"));
    }
  });
  toolbar.append(label,cohort,subset,run);
  panel.append(tn("summary","Annual economic cycles and country scores"),
    tn("p","Published WDI only · latest revisions through " + report.as_of +
      ". Observation year is not a historical release cutoff. Annual contraction and pressure flags do not determine official recessions or crises.","val-note"),
    tn("p","Pressure counts GDP growth below zero, CPI inflation ≥10% and current account ≤−5% of GDP. Score averages peer percentile ranks for higher growth and current balance, lower unemployment and inflation closer to 2%. Analyst conventions, not forecasts.","val-note"),
    toolbar,result);
}

// A file contains one published series family. No mixing frequencies or averaging medians.
function activityExtract(packet,cutoff,helpers) {
  const {label,day,num,requireRow}=helpers;
  const {source,series,unit,scope,adjustment,rows}=packet;
  const choices={
    "Census":["Retail sales","Wholesale sales","Wholesale inventories"],
    "UN Comtrade":["Exports","Imports"],
    "WFE":["Domestic market capitalization","Domestic listings","Foreign listings","Trading value"]
  };
  const listed=series==="Domestic listings"||series==="Foreign listings";
  requireRow(choices[source].includes(series) && label(scope) && label(adjustment) &&
    (listed?unit==="count":label(unit) && /^[A-Z]{3} millions$/.test(unit)),"Check activity series, coverage, currency scale and seasonal adjustment.");
  const byPeriod=new Map(), seen=new Set();
  for (const r of rows) {
    requireRow(day(r?.release)&&day(r.vintage)&&r.release<=r.vintage,"Check release and vintage dates.");
    if (r.vintage>cutoff) continue;
    requireRow(label(r.region)&&label(r.citation)&&label(r.period)&&day(r.period+"-01")&&r.period<r.release.slice(0,7)
      && (r.value===null || Number.isFinite(r.value)&&r.value>=0&&r.value<=1e15&&(!listed||Number.isInteger(r.value)))
      && (source!=="Census"||r.region==="USA"),"Check completed month, region, citation and nonnegative value.");
    const stamp=Number(r.period.slice(0,4))*12+Number(r.period.slice(-2));
    const key=JSON.stringify([r.region,stamp]), version=key+r.vintage;
    requireRow(!seen.has(version),"Duplicate activity vintage.");seen.add(version);
    if (!byPeriod.has(key)) byPeriod.set(key,[]);
    byPeriod.get(key).push({...r,stamp});
  }
  for (const group of byPeriod.values()) group.sort((a,b)=>b.vintage.localeCompare(a.vintage));
  const list=[];
  for (const [r,prior] of byPeriod.values()) {
    const earlier=n=>byPeriod.get(JSON.stringify([r.region,r.stamp-n]))?.[0];
    const change=n=>{
      const base=earlier(n);
      const delta=base?.value>0 && r.value!==null?100*(r.value/base.value-1):null;
      return Number.isFinite(delta)?num(delta):"—";
    };
    list.push([r.region,r.period,num(r.value),change(1),change(12),prior?.vintage||"—",
      prior?.value!=null && r.value!==null?num(r.value-prior.value):"—",r.release,r.vintage,r.citation]);
  }
  list.sort((a,b)=>b[1].localeCompare(a[1]) || a[0].localeCompare(b[0]));
  return {note:[source,series,"Monthly",scope,adjustment,"Aggregates only"].join(" · "),
    headers:["Region / exchange","Period",unit,"MoM %","YoY %","Prior vintage","Revision","Release","Vintage","Source"],rows:list};
}

function macroEvidence(packet, cutoff) {
  const day = d => typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  const label = s => typeof s==="string" && s===s.trim() && s.length>0 && s.length<=160;
  const requireRow = (ok, hint) => { if (!ok) throw Error(hint); };
  const num = v => v===null ? "Withheld" : v.toLocaleString("en-US",{maximumFractionDigits:4});
  const count = v => v===null || (Number.isSafeInteger(v) && v>=0);
  const {source,rows} = packet || {};
  requireRow(day(cutoff) && Array.isArray(rows) && rows.length && rows.length<=20000,
    "Check cutoff and provide 1–20,000 dated observations.");
  if (["Image catalog","Surface observations","Regional events","Ocean grid","Land cover","Capacity","Power mix",
    "Climate ensemble","Energy sensitivity","Activity validation"].includes(source))
    return regionalEvidence(packet,cutoff,{day,label,requireRow});
  if (["Census","UN Comtrade","WFE"].includes(source)) return activityExtract(packet,cutoff,{label,day,num,requireRow});
  const cli=source==="OECD CLI", weekly=source==="Dallas Fed WEI";
  const area=["CBP","ZBP"].includes(source);
  let headers, note;
  if (cli || weekly) {
    requireRow(label(packet.adjustment),"Specify seasonal treatment.");
    note=(cli?"Monthly · amplitude-adjusted · trend = 100 · change in index points":
      "Weekly · US activity scaled to four-quarter real GDP growth · change in percentage points")+" · "+packet.adjustment;
    headers=["Region","Period",cli?"Index":"Growth scale %","Previous","Change","Earlier vintage","Revision"];
  } else if (area) {
    requireRow(label(packet.naicsEdition) && label(packet.geographyVintage) && label(packet.coverage),
      "Supply geography vintage, NAICS edition and coverage.");
    note=packet.coverage+" · NAICS "+packet.naicsEdition+" · boundaries "+packet.geographyVintage+
      (source==="ZBP"?" · postal ZIP, not ZCTA":" · state or county FIPS")+" · March employment";
    headers=["Area","Year","NAICS","Establishments","Employees","Payroll USD thousands","Employees / est."];
  } else {
    requireRow(source==="PSEO" && Number.isInteger(packet.dollarYear) && packet.dollarYear>=1990 &&
      packet.dollarYear<=Number(cutoff.slice(0,4)) && label(packet.coverage),
      "Choose OECD CLI, Dallas Fed WEI, CBP, ZBP or PSEO with base dollar year and coverage.");
    note=packet.coverage+" · earnings and flows have separate published populations. No pooling or inferred employment rates.";
    headers=["Institution","Cohort","CIP","Degree","Years out","Median USD "+packet.dollarYear,"Employed graduates"];
  }
  const lookup=new Map();
  if (area) {
    const concordance=packet.concordance??[];
    requireRow(Array.isArray(concordance) && concordance.length<=20000,"Use a bounded area reference table.");
    for (const c of concordance) {
      requireRow(day(c?.known),"Each geographic mapping needs a known date.");
      if (c.known>cutoff) continue;
      requireRow(label(c.area) && (source==="ZBP"?/^\d{5}$/:/^(\d{2}|\d{5})$/).test(c.area) &&
        c.system===(source==="ZBP"?"ZIP":"FIPS") && c.vintage===packet.geographyVintage &&
        label(c.name) && label(c.source) && !lookup.has(c.area),
        "Require unique geographic references in the same system and vintage.");
      lookup.set(c.area,c);
    }
    headers.push("Prior employees","Employee Δ","Area label","Reference","Reference known");
  }
  const series=new Map();
  for (const input of rows) {
    const r={...input};
    requireRow(day(r?.release) && day(r.vintage) && r.release<=r.vintage,"Check release and known vintage dates.");
    if (r.vintage>cutoff) continue;
    requireRow(label(r.citation),"Include each source reference.");
    if (area || source==="PSEO") {
      const measures=area?["establishments","employment","payroll"]:["employed","median"];
      requireRow(Array.isArray(r.withheld) && r.withheld.every(m=>measures.includes(m)),
        "Declare withheld measures for each Census row, even if empty.");
      for (const field of r.withheld) r[field]=null;
    }
    let keys, cells, stamp;
    const year=Number(r.release.slice(0,4));
    if (cli || weekly) {
      requireRow(label(r.region) && (cli || r.region==="USA") &&
        (r.value===null || (Number.isFinite(r.value) && Math.abs(r.value)<1e6 && (!cli || r.value>0))),
        "Check region and index level. WEI is US only.");
      requireRow(cli ? label(r.period) && day(r.period+"-01") && r.period<r.release.slice(0,7) :
        day(r.period) && r.period<=r.release && new Date(r.period).getUTCDay()===6,
        "Use a completed month or a Saturday week ending before release.");
      stamp=cli?Number(r.period.slice(0,4))*12+Number(r.period.slice(-2)):Date.parse(r.period)/604800000;
      keys=[r.region,r.period];
      cells=[...keys,num(r.value)];
    } else if (area) {
      const format=source==="ZBP"?/^\d{5}$/:/^(\d{2}|\d{5})$/;
      requireRow(label(r.area) && format.test(r.area) && label(r.naics) && /^(all|\d{2,6}|31-33|44-45|48-49)$/.test(r.naics)
        && Number.isInteger(r.year) && r.year>=1960 && r.year<year &&
        [r.establishments,r.employment,r.payroll].every(count),"Check area, industry, year, counts or suppressed nulls.");
      keys=[r.area,r.year,r.naics];
      cells=[...keys,num(r.establishments),num(r.employment),num(r.payroll),
        r.establishments && r.employment!==null ? (r.employment/r.establishments).toFixed(2) : "—"];
    } else {
      requireRow([r.institution,r.cip,r.degree,r.cohort].every(label) &&
        /^\d{4}-\d{4}$/.test(r.cohort) && r.cohort.slice(0,4)<=r.cohort.slice(-4) &&
        [1,5,10].includes(r.horizon) && Number(r.cohort.slice(-4))+r.horizon<=year &&
        count(r.median) && count(r.employed),"Check institution, CIP, degree, cohort, horizon and published amounts.");
      keys=[r.institution,r.cohort,r.cip,r.degree,r.horizon];
      cells=[...keys,num(r.median),num(r.employed)];
    }
    const key=JSON.stringify(keys);
    if (!series.has(key)) series.set(key,[]);
    series.get(key).push({r,cells,stamp});
  }
  const out=[];
  for (const bucket of series.values()) {
    bucket.sort((a,b)=>b.r.vintage.localeCompare(a.r.vintage));
    requireRow(!bucket.some((v,i)=>i && v.r.vintage===bucket[i-1].r.vintage),"Duplicate observation vintage.");
    out.push({...bucket[0],earlier:bucket[1]?.r});
  }
  if (cli || weekly) {
    const byTime=new Map(out.map(v=>[JSON.stringify([v.r.region,v.stamp]),v.r]));
    for (const {r,cells,stamp,earlier} of out) {
      const prev=byTime.get(JSON.stringify([r.region,stamp-1]));
      const diff=ref=>ref?.value==null || r.value===null?"—":num(r.value-ref.value);
      cells.push(prev?num(prev.value):"Gap",diff(prev),earlier?.vintage || "—",diff(earlier));
    }
  }
  if (area) {
    const years=new Map(out.map(v=>[JSON.stringify([v.r.area,v.r.naics,v.r.year]),v.r]));
    for (const {r,cells} of out) {
      const prev=years.get(JSON.stringify([r.area,r.naics,r.year-1])), ref=lookup.get(r.area);
      cells.push(prev?num(prev.employment):"Gap",prev?.employment!=null && r.employment!==null?num(r.employment-prev.employment):"—",
        ref?.name||"No mapping",ref?.source||"—",ref?.known||"—");
    }
    if (label(packet.methodology)) note+=" · "+packet.methodology;
    if (label(packet.uncertainty)) note+=" · "+packet.uncertainty;
  }
  out.sort((a,b)=>b.r.vintage.localeCompare(a.r.vintage) || a.cells[0].localeCompare(b.cells[0]));
  return {note:source+" · "+note,headers:[...headers,"Release","Vintage","Source"],
    rows:out.map(({r,cells})=>[...cells,r.release,r.vintage,r.citation])};
}

// Manual review only. Day-level cutoff is inclusive through end of UTC day.
// First recorded in b345b2b86e7cf6c024061ae82d3d74e4f5bd5fed.
// Keep mission, instrument and product chronology separate. A later archive update
// does not extend the instrument's observation period.
function sensorNotice(day, through) {
  const valid=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  if (!valid(day) || !valid(through) || day>through) throw Error("Choose a date through the report date.");
  const published="2026-11-17", recorded="2026-11-27", planned="2026-12-01", confirmed="2026-12-08";
  // Public NASA notices are dated separately from the repository's recorded date.
  // Never expose a later archive or processing record to an earlier cutoff.
  const archivePublished="2026-12-03", processingPublished="2026-12-10";
  if (day<published || day<recorded) return null;
  const beforePlanned=day<planned, observed=day>=confirmed;
  return {
    mission:"Terra",platform:"EOS Terra",instrument:"MODIS",
    published,recorded,planned,
    archivePublished:day>=archivePublished?archivePublished:null,
    processingPublished:day>=processingPublished?processingPublished:null,
    current_end:observed?planned:null,planned_end:planned,observed_end:observed?planned:null,confirmed:observed?confirmed:null,
    current_status:observed?"MODIS science collection ended":"End date awaiting confirmation",
    observation_status:observed?"Last product unknown":"Unknown · no dated last observation in the reviewed evidence",
    source:"https://science.nasa.gov/blogs/science-news/2026/11/17/nasas-terra-mission-to-end/",
    evidence:[
      {label:"NASA Terra mission announcement",url:"https://science.nasa.gov/blogs/science-news/2026/11/17/nasas-terra-mission-to-end/",date:published,kind:"official announcement"},
      {label:"NASA LP DAAC Terra archive notice",url:"https://forum.earthdata.nasa.gov/viewtopic.php?t=8395",date:archivePublished,kind:"official archive availability"},
      {label:"NASA MCST Terra MODIS end-of-science notice",url:"https://mcst.gsfc.nasa.gov/news/terra-modis-end-science",date:confirmed,kind:"official observed-end confirmation"},
      {label:"NASA LP DAAC MODIS processing transition notice",url:"https://forum.earthdata.nasa.gov/viewtopic.php?t=8410",date:processingPublished,kind:"official processing transition"}
    ].filter(item=>item.date<=day),
    successor:{candidates:["NOAA-20 VIIRS","NOAA-21 VIIRS"],availability:"Unverified",calibration:"Unverified",decision:"No automatic substitution"},
    phase:beforePlanned?"Upcoming":day===planned?"Scheduled today":"Scheduled date passed"
  };
}

function sensorNoticePanel(through) {
  const panel=tn("details"), label=tn("label","Notice through (UTC) "), date=tn("input");
  panel.id="sensor-notice";
  date.type="date";
  date.value=date.max=through;
  const status=tn("p","", "val-note"), body=tn("div");
  status.setAttribute("role","status");
  label.append(date);
  panel.append(tn("summary","Satellite mission notices · Manual review"),label,status,body);
  function draw() {
    body.replaceChildren();
    let notice;
    try {notice=sensorNotice(date.value,through);}
    catch(e) {status.textContent=e.message;return;}
    if (!notice) {status.textContent="No notices recorded through this date.";return;}
    status.textContent=notice.mission+" · "+notice.phase+" · MODIS · "+(notice.observed_end?"Observed end confirmed":"Observed end unconfirmed");
    const archive=notice.evidence.find(item=>item.kind==="official archive availability");
    const confirmation=notice.evidence.find(item=>item.kind==="official observed-end confirmation");
    const processing=notice.evidence.find(item=>item.kind==="official processing transition");
    body.append(terminalTable(["Mission / platform","Current state","NASA announcement","Planned cutoff","Observed end","Last observation","Archive evidence","Processing evidence","Successor review"],
        [[notice.platform+" / "+notice.instrument,notice.current_status,notice.published,notice.planned,notice.observed_end||"Unknown",notice.observation_status,
          archive?archive.date+" · historical products remain accessible":"Not recorded through this date",
          processing?processing.date+" · transition notice":"Not recorded through this date",notice.successor.decision]]),
      connectedLink("NASA · Terra mission announcement",notice.source),
      ...(archive?[
        connectedLink("NASA LP DAAC · Terra archive notice",archive.url),
        tn("p","The mission archive reports that Terra stopped collecting new data on December 1. Later file updates can still describe older observations.","val-note")
      ]:[]),
      ...(processing?[
        connectedLink("NASA LP DAAC · MODIS processing transition",processing.url),
        tn("p","MODIS land Version 7 begins with historical surface reflectance. Calibration, geolocation and file format changed. Compare versions separately.","val-note")
      ]:[]),
      ...(confirmation?[
        connectedLink("NASA MCST · Terra MODIS end of science",confirmation.url),
        tn("p","NASA MCST confirmed the December 1 end of science collection on "+notice.confirmed+
          ". The safe mode command around 15:50 UTC does not establish the last product timestamp.","val-note")
      ]:[tn("p","The MODIS instrument team has no confirmation in this selection. The latest product time is unknown.","val-note")]),
      tn("p","Successor candidates · "+notice.successor.candidates.join(" and ")+". Availability and cross-sensor calibration are unverified, so historical Terra observations remain intact and no fallback is automatic.", "val-note"));
  }
  date.oninput=draw;
  draw();
  return panel;
}

// US Census PSEO Explorer in the July 2020 Texas State Data Center presentation.
// Keep this historical cohort separate from private packets and current-dollar releases.
function graduateHistory(cutoff,through,measure,term="",horizon="all") {
  const date=v=>typeof v==="string" && /^\d{4}-\d\d-\d\d$/.test(v) &&
    Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
  if(!date(cutoff) || !date(through) || through>cutoff) throw Error("Check the presentation cutoff.");
  if(!["earnings","destination"].includes(measure) || typeof term!=="string" ||
    !["1","5","10","all"].includes(horizon)) throw Error("Choose a published outcome and horizon.");
  const known="2020-07-29";
  if(through<known) return null;
  const source="https://demographics.texas.gov/Resources/TDC/Conference/a530df7c-e6ea-48f0-ac0c-06e16892b607/20200729_EarningsAndEmploymentOutcomesData.pdf#page=";
  const earnings=measure==="earnings", units=earnings?"2016 USD":"% of graduates in destination flow";
  const context=["University of Texas at Austin","Baccalaureate","2004–2006"];
  const fields=earnings?[
    ["Business administration, management and operations",47846,60665,92632],
    ["Psychology, general",34372,49711,62116]
  ]:[
    ["Texas",80,75,73],["Pacific",6,7,9],["Middle Atlantic",4,5,4],["South Atlantic",3,4,4],
    ["East North Central",2,3,3],["Mountain",2,2,3],["West South Central balance",1,1,1],
    ["West North Central",1,1,1],["East South Central",1,1,1],["New England",0,1,1]
  ];
  const subject=earnings?"Field of study":"Work destination";
  const metric=earnings?"Median annual earnings":"Share of graduates";
  const columns=[1,5,10].map((year,i)=>({year,i,link:source+(earnings?17:18+i)}))
    .filter(c=>horizon==="all" || String(c.year)===horizon);
  const rows=fields.filter(r=>r[0].toLowerCase().includes(term.trim().toLowerCase()))
    .map(([label,...values])=>[label,...columns.map(c=>values[c.i])]);
  return {known,context,subject,metric,earnings,units,columns,rows};
}
function graduateExport(view) {
  return [["Institution","Degree","Graduation cohort",view.subject,"Years after graduation",
    "Measure","Value","Unit","Presentation date","Census PSEO source"],
    ...view.rows.flatMap(r=>view.columns.map((c,j)=>[...view.context,r[0],c.year,
      view.metric,r[j+1],view.units,view.known,c.link]))];
}
function graduateHistoryPanel(cutoff) {
  const panel=tn("details"),controls=tn("div",undefined,"monitor-controls");
  panel.id="census-graduate-history";
  function field(caption,tag){
    const el=tn(tag),label=tn("label",caption+" ");
    el.setAttribute("aria-label",caption);label.append(el);controls.append(label);
    return el;
  }
  const measure=field("Graduate outcome","select");
  measure.add(new Option("Median earnings","earnings"));
  measure.add(new Option("Work destinations","destination"));
  const horizon=field("Years after graduation","select");
  for(const value of ["all","1","5","10"]) horizon.add(new Option(value==="all"?"All horizons":value,value));
  const date=field("Presentation cutoff","input");
  date.type="date";date.max=date.value=cutoff;
  const term=field("Find field or destination","input");term.type="search";
  const note=tn("p","","val-note"),body=tn("div");
  note.setAttribute("role","status");
  let current=null;
  const save=tb("Export graduate outcomes",()=>{
    if(current?.rows.length) terminalCSV(graduateExport(current),"pseo-austin-2004-2006-"+measure.value+".csv");
  });
  controls.append(save);
  function draw(){
    current=null;body.replaceChildren();save.disabled=true;
    try{
      const view=graduateHistory(cutoff,date.value,measure.value,term.value,horizon.value);
      if(!view){note.textContent="No archived Census presentation by this cutoff.";return;}
      note.textContent=view.context.join(" · ")+" · "+view.metric+" · "+view.units+
        " · US Census PSEO presentation "+view.known;
      body.append(tn("p",view.earnings?
        "Experimental historical earnings by field for graduates in the earnings data. Each horizon has its own population.":
        "All fields combined. Displayed whole percentages may not sum to 100. A rounded zero can include workers. These shares do not measure employment rates.","val-note"));
      if(!view.rows.length){body.append(tn("p","No matching "+view.subject.toLowerCase()+"."));return;}
      const table=terminalTable([view.subject,...view.columns.map(c=>"Year "+c.year)],
        view.rows.map(([label,...values])=>[label,...values.map(v=>view.earnings?"$"+v.toLocaleString("en-US"):v+"%")]));
      for(const r of table.querySelectorAll("tr"))
        for(let i=1;i<r.cells.length;i++)r.cells[i].style.textAlign="right";
      const links=tn("div",undefined,"monitor-controls");
      if(view.earnings) links.append(connectedLink("Census earnings chart ↗",view.columns[0].link));
      else for(const c of view.columns) links.append(connectedLink("Year "+c.year+" geography ↗",c.link));
      body.append(table,links);
      save.disabled=false;current=view;
    }catch(e){note.textContent=e.message;}
  }
  measure.onchange=()=>{term.value="";draw();};
  horizon.onchange=date.oninput=term.oninput=draw;
  panel.append(tn("summary","Graduate outcomes · Historical Census PSEO"),controls,note,body);
  draw();
  return panel;
}

function initMacroEvidence() {
  const host=$("country-cycle");
  if (!host) return;
  const root=tn("section",undefined,"health-section"), panel=tn("details"), controls=tn("div",undefined,"scan-grid");
  root.id="macro-evidence";
  root.style.gridColumn="1 / -1";
  root.style.minWidth="0";
  root.append(panel,graduateHistoryPanel(report.as_of),sensorNoticePanel(report.as_of));
  host.after(root);
  function field(name,type) {
    const label=tn("label",name), input=tn("input");
    input.type=type; input.setAttribute("aria-label",name);
    label.append(input); controls.append(label);
    return input;
  }
  const file=field("Published extract JSON","file"), cutoff=field("Vintage through","date"), query=field("Filter rows","search");
  cutoff.value=cutoff.max=report.as_of;
  file.accept=".json";
  const status=tn("p","","val-note"), table=tn("div");
  status.setAttribute("role","status");
  let packet, result, offset=0, version=0;
  function draw() {
    table.replaceChildren(); status.textContent="";
    if (!result) return;
    const term=query.value.trim().toLowerCase();
    const rows=result.rows.filter(row=>row.some(v=>String(v).toLowerCase().includes(term)));
    status.textContent=result.note+" · "+rows.length+" / "+result.rows.length+" observations through "+cutoff.value;
    if (!rows.length) return;
    table.append(terminalTable(result.headers,rows.slice(offset,offset+20)));
    if (offset) table.append(tb("Previous observations",()=>{offset-=20;draw();}));
    if (offset+20<rows.length) table.append(tb("More observations",()=>{offset+=20;draw();}));
  }
  function rebuild() {
    offset=0; result=null; draw();
    if (!packet) return;
    try {
      if (!cutoff.value || !cutoff.validity.valid) throw Error("Check vintage through date.");
      result=macroEvidence(packet,cutoff.value);
      draw();
    } catch(e) {status.textContent=e.message;}
  }
  function reset() {version++; packet=null; query.value=""; rebuild();}
  file.onchange=async()=>{
    reset();
    const token=version, item=file.files[0];
    if (!item) return;
    try {
      if (item.size>5000000) throw Error("Use a file up to 5 MB.");
      const text=await item.text();
      if (token!==version) return;
      packet=JSON.parse(text);
      if (!packet) throw Error("Missing extract.");
      rebuild();
    } catch(e) { if (token===version) status.textContent=e instanceof SyntaxError?"Invalid extract JSON.":e.message; }
  };
  cutoff.oninput=rebuild;
  query.oninput=()=>{offset=0;draw();};
  const help=tn("details");
  help.append(tn("summary","Extract fields"),
    tn("p","Supply source and rows. Every row requires release, vintage (first known date for this version) and citation. Use ISO dates and null for withheld figures. Translate Census suppression flags into a withheld array of measure names on each row. Use [] only when clear. Local files only.","val-note"),
    tn("p","Regional products require permitted true, product, edition, unit, method, and id and region per row. Image catalog · collection, platform, variable, acquired, resolutionM, access, doi, cloudPct. Regional events · threshold and at, sensor, kind, state, signal, confidence, coveragePct, resolutionM.","val-note"),
    tn("p","Surface observations · kind, basis, variable, date, value, quality, uncertainty, coveragePct, resolutionM, applicable masks. Ocean grid and Land cover · region, grid, baseline, resolutionM, minimumCoverage, start and end. Use cell, date, kind, grid, areaKm2 and accepted per cell.","val-note"),
    tn("p","Power mix · fuels including Imports, then start, minutes, fuel, meanMW, factor, factorBasis. Capacity · date, kind, gw, weatherModel, factorPct, hours, resolutionKm, observedMWh. Climate ensemble · skillMetric then model, scenario, member, kind, issued, valid, calibration, skill, value.","val-note"),
    tn("p","Energy sensitivity · temperatureChange, priceChangePct and issuer, date, filing, disclosed, energy, tariff, currency, perDegree. Activity validation · driver, baseline, region, outputUnit, trainThrough and minimumCoverage. Monthly rows use month, value, normal, inputKnown, normalKnown, coveragePct, masked and output.","val-note"),
    tn("p","Census (Retail sales, Wholesale sales or Wholesale inventories), UN Comtrade (Exports or Imports) or WFE (Domestic market capitalization, Trading value, Domestic listings or Foreign listings) · include series, scope, unit (USD millions or currency equivalent, count for listings) and adjustment. Rows need region (USA for Census), period (YYYY-MM) and value.","val-note"),
    tn("p","CBP and ZBP accept optional methodology, uncertainty and concordance rows with area, name, system (FIPS or ZIP), vintage, known and source. No ZIP to ZCTA conversion.","val-note"),
    tn("p","OECD CLI or Dallas Fed WEI · include adjustment, then region (USA for WEI), period (YYYY-MM or Saturday date) and value. CBP or ZBP · include naicsEdition, geographyVintage and coverage, then area, year, naics, establishments, employment and payroll (thousands). PSEO · include dollarYear and coverage, then institution, cohort (YYYY-YYYY), cip, degree, horizon (1, 5 or 10), median and employed.","val-note"));
  panel.append(tn("summary","Leading indicators and activity · Regional data, climate and graduate outcomes"),
    controls,tb("Clear extract",()=>{file.value="";reset();}),status,table,help);
}

// Local regional observations. No new network or imagery requests.
function regionalEvidence(p,cutoff,{day,label,requireRow:check}) {
  const {source}=p;
  const finite=n=>Number.isFinite(n) && Math.abs(n)<=1e14;
  const positive=n=>finite(n) && n>0;
  const amount=n=>finite(n) && n>=0;
  const percent=n=>amount(n) && n<=100;
  const integer=n=>Number.isSafeInteger(n) && amount(n);
  const time=s=>label(s) && /^\d{4}-\d\d-\d\dT\d\d:\d\dZ$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString()===s.slice(0,-1)+":00.000Z";
  check(p.permitted===true && [p.product,p.edition,p.unit,p.method].every(label),
    "Supply permitted observations with product, edition, unit and method.");
  const groups=new Map(), seen=new Set();
  for(const r of p.rows) {
    check(day(r?.vintage),"Check first-known date.");
    if(r.vintage>cutoff) continue;
    check(day(r.release) && r.release<=r.vintage && [r.citation,r.id,r.region].every(label) &&
      ["edition","unit","product","method"].every(k=>!Object.hasOwn(r,k) || r[k]===p[k]),
      "Verify region, record ID, release, metadata consistency and citation.");
    const key=JSON.stringify([r.id,r.vintage]);
    check(!seen.has(key),"Duplicate record vintage.");
    seen.add(key);
    const prior=groups.get(r.id);
    if(!prior || r.release>prior.release || r.release===prior.release && r.vintage>prior.vintage) groups.set(r.id,r);
  }
  const rows=[...groups.values()];
  const evidence="ID · release / known · source";
  const cite=r=>r.id+" · "+r.release+" / "+r.vintage+" · "+r.citation;
  const fmt=v=>v===null?"—":typeof v==="number"?v.toLocaleString("en-US",{maximumSignificantDigits:8}):v;
  const table=(headers,data,note)=>({headers,rows:data.map(r=>r.map(fmt)),
    note:[source,p.product,p.edition,p.method,p.unit,note].join(" · ")});
  const unique=new Set();
  function once(...parts) {
    const key=JSON.stringify(parts);
    check(!unique.has(key),"Duplicate observation for the same interval.");
    unique.add(key);
  }
  if(source==="Image catalog") {
    return table(["Acquired","Region","Collection","Granule","Platform","Variable","Resolution m","Access","DOI","Cloud %",evidence],
      rows.map(r=>{
        check([r.collection,r.platform,r.variable,r.access].every(label) && day(r.acquired) &&
          r.acquired<=r.release && positive(r.resolutionM) && (r.doi===null || label(r.doi)) &&
          (r.cloudPct===null || percent(r.cloudPct)) && ["Sentinel-1","Sentinel-2","Aerial","Other"].includes(r.platform) &&
          (r.platform!=="Sentinel-1" || r.cloudPct===null),"Check acquisition, platform, resolution and access constraints.");
        return [r.acquired,r.region,r.collection,r.id,r.platform,r.variable,r.resolutionM,r.access,r.doi,r.cloudPct,cite(r)];
      }).sort((a,b)=>b[0].localeCompare(a[0])),"Metadata only. Inspect collection rights before retrieval.");
  }
  if(source==="Surface observations") {
    const valid={
      Weather:r=>["Temperature","Precipitation","Wind"].includes(r.variable) &&
        p.unit===({Temperature:"°C",Precipitation:"mm",Wind:"m/s"})[r.variable] && (r.variable==="Temperature" || r.value>=0),
      Soil:r=>["Surface","Root zone"].includes(r.variable) && p.unit==="m³/m³" &&
        r.value>=0 && r.value<=1 && typeof r.frozen==="boolean",
      Vegetation:r=>["NDVI","EVI"].includes(r.variable) && p.unit==="index" && Math.abs(r.value)<=1 &&
        label(r.season) && label(r.mask) && finite(r.normal) && Math.abs(r.normal)<=1 && label(r.baseline),
      Pollution:r=>["NO2","SO2","O3"].includes(r.variable) && ["mol/m²","molecules/cm²"].includes(p.unit) &&
        r.basis==="Column" && (p.product!=="TEMPO" || r.daylight===true && r.domain==="North America"),
      Atmosphere:r=>p.unit===({Inventory:"t CO₂e",Concentration:"ppm","Modeled flux":"g C/m²/day"})[r.basis],
      Coastal:r=>label(r.mask) && ["Chlorophyll","Reflectance"].includes(r.variable) &&
        (r.variable==="Chlorophyll"?p.unit==="mg/m³" && r.value>=0:p.unit==="sr⁻¹"),
      Productivity:r=>["GPP","NPP"].includes(r.variable) && p.unit==="g C/m²/day" && r.basis==="Modeled",
      Lake:r=>label(r.mask) && label(r.season) && ["Temperature","Chlorophyll"].includes(r.variable) &&
        (r.variable==="Temperature"?p.unit==="°C":p.unit==="mg/m³" && r.value>=0),
      Snow:r=>label(r.season) && ["Cover","Water equivalent","Ice day"].includes(r.variable) &&
        (r.variable==="Cover"?p.unit==="%" && percent(r.value):r.variable==="Water equivalent"?
          p.unit==="mm" && r.value>=0:p.unit==="day of season" && integer(r.value) && r.value>0 && r.value<=366),
      Cryosphere:r=>["Sea ice area","Glacier area","Ocean heat"].includes(r.variable) &&
        (r.variable==="Ocean heat"?p.unit==="ZJ":p.unit==="km²" && r.value>=0)
    };
    const prior=new Map();
    const data=rows.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(r=>{
      check(label(r.kind) && Object.hasOwn(valid,r.kind) && day(r.date) && r.date<=r.release &&
        [r.basis,r.variable,r.quality].every(label) && ["Accepted","Flagged","Missing"].includes(r.quality) &&
        positive(r.resolutionM) && percent(r.coveragePct) && (r.uncertainty===null || amount(r.uncertainty)) &&
        (r.quality==="Missing"?r.value===null:finite(r.value)) && valid[r.kind]({...r,value:r.value??1}),
        "Check type, native units, quality, resolution, period, retrieval flags and source domain.");
      const group=JSON.stringify([r.region,r.kind,r.variable,r.basis,r.resolutionM,r.season,r.mask,r.baseline]);
      once(group,r.date);
      const old=prior.get(group);
      const reason=r.quality!=="Accepted"?r.quality:!r.coveragePct?"No coverage":
        r.kind==="Soil" && r.frozen?"Frozen":"Accepted";
      const value=reason==="Accepted"?r.value:null;
      const delta=value!==null && old?.value!=null?value-old.value:null;
      prior.set(group,{value,r});
      return [r.date,r.region,r.kind,r.variable,r.basis,value,reason,r.coveragePct,r.resolutionM,r.uncertainty,
        r.kind==="Vegetation" && value!==null?value-r.normal:null,
        [r.mask,r.season,r.baseline].filter(label).join(" · ")||null,cite(r),delta,delta!==null?cite(old.r):null];
    });
    return table(["Date","Region","Type","Variable","Basis","Value","QA","Coverage %","Grid m","±","Anomaly","Mask / season / baseline",evidence,"Δ prior","Prior evidence"],
      data.reverse(),"Previous supplied observation within the same series. Columns do not measure surface exposure. No health, emissions attribution or offset claim.");
  }
  if(source==="Regional events") {
    return table(["Region","Time UTC","Type","State","Signal","Confidence %","Coverage %","Resolution m","Review",evidence],rows.map(r=>{
      check(time(r.at) && ["Drought","Flood","Water stress","Thermal","Change"].includes(r.kind) &&
        ["Forecast","Observed","Modeled"].includes(r.state) &&
        (r.state==="Forecast"?r.at.slice(0,10)>=r.release:r.at.slice(0,10)<=r.release) &&
        finite(r.signal) && percent(r.confidence) && percent(r.coveragePct) && positive(r.resolutionM) &&
        finite(p.threshold) && label(r.sensor) && (r.kind!=="Thermal" || r.state==="Observed"),
        "Check event time, state, signal, threshold and sensor support.");
      return [r.region,r.at,r.kind,r.state,r.signal,r.confidence,r.coveragePct,r.resolutionM,
        !r.coveragePct?"Withheld":r.signal>=p.threshold?"At or above threshold":"Below threshold",r.sensor+" · "+cite(r)];
    }),"Review threshold "+p.threshold+". Confidence is supplied. No confirmed fire, loss or facility impact.");
  }
  if(source==="Ocean grid" || source==="Land cover") {
    const ocean=source==="Ocean grid";
    check(label(p.grid) && label(p.baseline) && p.unit===(ocean?"°C":"km²") && positive(p.resolutionM) &&
      percent(p.minimumCoverage) && p.minimumCoverage>0 && day(p.start) && day(p.end) && p.start<=p.end &&
      label(p.region),"Specify grid, baseline, resolution, date range, region and coverage threshold.");
    const dates=new Map();
    for(const r of rows) {
      check(day(r.date) && r.date<=r.release && label(r.cell) && r.grid===p.grid &&
        positive(r.areaKm2) && typeof r.accepted==="boolean","Check aligned observation date, grid, area and mask.");
      if(r.region!==p.region || r.date<p.start || r.date>p.end) continue;
      check(ocean?["Observation","Analysis"].includes(r.kind):["Forest","Urban"].includes(r.kind),
        "Choose observation or analysis, or one land-cover class.");
      once(r.kind,r.cell,r.date);
      const id=JSON.stringify([r.kind,r.date]);
      const g=dates.get(id)??{kind:r.kind,date:r.date,total:0,used:0,sum:0,base:0,n:0,refs:new Set(),quality:100};
      g.total+=r.areaKm2;
      g.refs.add(cite(r));
      if(r.accepted) {
        if(ocean) {
          check(finite(r.value) && finite(r.normal),"Supply temperature and climatology.");
          g.sum+=r.value*r.areaKm2; g.base+=r.normal*r.areaKm2;
        } else {
          check(label(p.season) && r.season===p.season && r.cloudFree===true && percent(r.accuracy) &&
            percent(r.currentPct) && percent(r.baselinePct) && label(p.classification),
            "Use cloud-free matched seasons, classification, accuracy and shares.");
          g.sum+=r.currentPct*r.areaKm2/100; g.base+=r.baselinePct*r.areaKm2/100;
          g.quality=Math.min(g.quality,r.accuracy);
        }
        g.n++;g.used+=r.areaKm2;
      }
      dates.set(id,g);
    }
    return table(["Date","Region","Basis","Valid cells","Area km²","Coverage %","Current","Baseline","Change","Min accuracy %","First source","Sources"],
      [...dates.values()].map(g=>{
        const coverage=100*g.used/g.total, ok=g.used>0 && coverage>=p.minimumCoverage;
        const divisor=ocean?g.used:1;
        return [g.date,p.region,g.kind,g.n,g.used,coverage,ok?g.sum/divisor:null,ok?g.base/divisor:null,
          ok?(g.sum-g.base)/divisor:null,!ocean && g.n?g.quality:null,g.refs.values().next().value,g.refs.size];
      }),[p.grid,p.resolutionM+" m",p.baseline,p.classification,p.season,"Coverage within submitted cells. Compare aligned masks only."].filter(Boolean).join(" · "));
  }
  if(source==="Capacity") {
    return table(["Region","Date","Source","Installed GW","Factor %","Window h","Potential MWh","Observed MWh",evidence],rows.map(r=>{
      check(p.unit==="GW" && day(r.date) && r.date<=r.release && ["Wind","Solar"].includes(r.kind) &&
        amount(r.gw) && (r.observedMWh===null || amount(r.observedMWh)) &&
        positive(r.hours) && r.hours<=8784 && (r.factorPct===null || percent(r.factorPct)) && label(r.weatherModel) &&
        positive(r.resolutionKm),"Check technology, capacity, weather model, duration and factor.");
      once(r.region,r.date,r.kind);
      return [r.region,r.date,r.kind,r.gw,r.factorPct,r.hours,r.factorPct===null?null:r.gw*1000*r.hours*r.factorPct/100,
        r.observedMWh,r.weatherModel+" · "+r.resolutionKm+" km · "+cite(r)];
    }),"Scenario potential uses declared capacity factors. Installed power and measured generation remain separate.");
  }
  if(source==="Power mix") {
    check(p.unit==="MW" && Array.isArray(p.fuels) && p.fuels.length>0 && p.fuels.length<=40 &&
      p.fuels.every(label) && new Set(p.fuels).size===p.fuels.length && p.fuels.includes("Imports"),
      "List the full fuel universe including Imports.");
    const intervals=new Map();
    for(const r of rows) {
      check(time(r.start) && integer(r.minutes) && r.minutes>=1 && r.minutes<=1440 &&
        new Date(Date.parse(r.start)+r.minutes*60000-1).toISOString().slice(0,10)<=r.release &&
        p.fuels.includes(r.fuel) && amount(r.meanMW) && (r.factor===null || amount(r.factor)) && label(r.factorBasis),
        "Check UTC interval means and documented gCO₂e/kWh factors.");
      once(r.region,r.start,r.fuel);
      const key=JSON.stringify([r.region,r.start]);
      const group=intervals.get(key)??{items:[],total:0,weighted:0,minutes:r.minutes,complete:true};
      check(group.minutes===r.minutes,"Mixed interval lengths.");
      group.items.push(r);
      group.total+=r.meanMW;
      if(r.meanMW && r.factor===null) group.complete=false;
      else group.weighted+=r.meanMW*r.factor;
      intervals.set(key,group);
    }
    const values=[];
    for(const g of intervals.values()) {
      const full=g.items.length===p.fuels.length && g.total>0;
      for(const r of g.items) values.push([r.region,r.start,r.fuel,r.minutes,r.meanMW,r.meanMW*r.minutes/60,
        full?100*r.meanMW/g.total:null,r.factor,full && g.complete?g.weighted/g.total:null,
        g.items.length+"/"+p.fuels.length,r.factorBasis,cite(r)]);
    }
    return table(["Zone","UTC","Fuel","Minutes","Mean MW","MWh","Share %","Factor","Zone gCO₂e/kWh","Fuels","Factor basis",evidence],
      values,"Gross generation plus imports. Missing fuels withhold shares. Missing factors on positive output withhold intensity.");
  }
  if(source==="Climate ensemble") {
    const sets=new Map();
    for(const r of rows) {
      check(["Forecast","Hindcast","Scenario"].includes(r.kind) && [r.model,r.scenario,r.member,r.calibration].every(label) &&
        day(r.issued) && r.issued<=r.release && day(r.valid) && r.valid>=r.issued && finite(r.value) &&
        (r.skill===null || finite(r.skill)) && label(p.skillMetric),"Check ensemble labels, issue date, validity and calibration.");
      const key=JSON.stringify([r.region,r.model,r.kind,r.scenario,r.issued,r.valid,r.calibration]);
      once(key,r.member);
      const g=sets.get(key)??{r,values:[]};
      check(g.r.skill===r.skill,"Use a consistent skill estimate per ensemble.");
      g.values.push(r.value);sets.set(key,g);
    }
    return table(["Region","Type","Model","Scenario","Issued","Valid","Lead d","Members","P10","Median","P90","Skill","Calibration","First source"],
      [...sets.values()].map(({r,values})=>{
        values.sort((a,b)=>a-b);
        function q(pct) {
          const pos=(values.length-1)*pct;
          return values.length<2?null:values[Math.floor(pos)]+(values[Math.ceil(pos)]-values[Math.floor(pos)])*(pos%1);
        }
        return [r.region,r.kind,r.model,r.scenario,r.issued,r.valid,(Date.parse(r.valid)-Date.parse(r.issued))/86400000,
          values.length,q(.1),q(.5),q(.9),r.skill,r.calibration,cite(r)];
      }),"Equal member weights · linear quantiles · "+p.skillMetric+" supplied. No deterministic impact.");
  }
  if(source==="Energy sensitivity") {
    check(finite(p.temperatureChange) && finite(p.priceChangePct) && p.priceChangePct>=-100 && p.unit==="MWh",
      "Supply change in °C and tariff change in percent.");
    return table(["Issuer","Region","Period","Base MWh","Scenario MWh","Tariff","Currency","Cost Δ","Filing",evidence],rows.map(r=>{
      check(label(r.issuer) && label(r.filing) && day(r.disclosed) && r.disclosed<=r.release &&
        day(r.date) && r.date<=r.disclosed && amount(r.energy) && finite(r.perDegree) &&
        amount(r.tariff) && label(r.currency) && /^[A-Z]{3}$/.test(r.currency),"Check disclosed regional energy use, tariff and assumption.");
      once(r.issuer,r.region,r.date);
      const energy=r.energy+r.perDegree*p.temperatureChange;
      return [r.issuer,r.region,r.date,r.energy,energy>=0?energy:null,r.tariff,r.currency,
        energy>=0?energy*r.tariff*(1+p.priceChangePct/100)-r.energy*r.tariff:null,r.filing,cite(r)];
    }),p.temperatureChange+" °C · price "+p.priceChangePct+"% · Assumed linear response. Negative demand scenarios withheld.");
  }
  check(source==="Activity validation" && ["Weather","Night lights"].includes(p.driver) &&
    label(p.region) && label(p.outputUnit) && label(p.baseline) && day(p.trainThrough) && p.trainThrough<cutoff &&
    percent(p.minimumCoverage) && p.minimumCoverage>0,"Specify driver, stable region, seasonal baseline, coverage and training cutoff.");
  const training=[], held=[];
  for(const r of rows) {
    check(r.region===p.region && label(r.month) && day(r.month+"-01") && r.month<r.release.slice(0,7) &&
      day(r.inputKnown) && r.inputKnown<=r.release && r.month<r.inputKnown.slice(0,7) &&
      finite(r.value) && finite(r.normal) && finite(r.output) && percent(r.coveragePct) &&
      day(r.normalKnown) && r.normalKnown<=p.trainThrough && r.normalKnown<=r.inputKnown &&
      (p.driver!=="Night lights" || r.masked===true && r.normal>0 && r.value>=0),
      "Supply dated output, driver, prior seasonal normal and accepted coverage. Mask night lights.");
    once(r.month);
    if(r.coveragePct<p.minimumCoverage) continue;
    const x=p.driver==="Weather"?r.value-r.normal:100*(r.value/r.normal-1);
    check(finite(x),"Invalid driver anomaly.");
    if(r.vintage<=p.trainThrough) training.push({x,r});
    else if(r.month>p.trainThrough.slice(0,7) && r.inputKnown<r.release) held.push({x,r});
  }
  check(training.length>=3 && held.length,"Require three eligible training months and a later held-out month with earlier driver data.");
  const mean=fn=>training.reduce((sum,t)=>sum+fn(t),0)/training.length;
  const mx=mean(t=>t.x), my=mean(t=>t.r.output);
  const variance=mean(t=>(t.x-mx)**2);
  check(variance>0,"Driver needs variation in the training window.");
  const beta=mean(t=>(t.x-mx)*(t.r.output-my))/variance;
  const intercept=my-beta*mx;
  let error=0, naive=0;
  const data=held.sort((a,b)=>a.r.month.localeCompare(b.r.month)).map(({x,r})=>{
    const predicted=intercept+x*beta;
    check(finite(predicted),"Model exceeds supported precision.");
    error+=Math.abs(predicted-r.output);
    naive+=Math.abs(my-r.output);
    return [r.month,r.value,r.normal,x,r.coveragePct,r.inputKnown,r.output,predicted,predicted-r.output,
      p.driver==="Weather"?r.output-beta*x:null,cite(r)];
  });
  return table(["Month","Driver","Normal","Anomaly","Coverage %","Input known","Actual","Fit","Error","Weather adjusted",evidence],
    data,[p.region,p.driver,p.baseline,p.outputUnit,"OLS training n="+training.length+" through "+p.trainThrough,
      "Intercept "+fmt(intercept),"Slope "+fmt(beta),"Held-out MAE "+fmt(error/held.length),
      "Training-mean MAE "+fmt(naive/held.length),"Radiance anomaly in %. Association only."].join(" · "));
}
