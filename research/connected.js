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
function initTraffic() {
  const panel=tn("details",undefined,"connected-panel"), controls=tn("div",undefined,"monitor-controls");
  panel.id="live-traffic";
  const status=tn("p"), source=tn("p",undefined,"val-note"), display=tn("div");
  status.setAttribute("role","status");
  panel.append(tn("summary","Live transport · worldwide"),controls,status,source,display);
  $("view-atlas").querySelector(".monitor-header").after(panel);
  const feeds={vessels:"Vessels · AIS",flights:"Flights · ADS-B",trains:"Rail"};
  const buttons={}, filter=tn("input");
  filter.placeholder="Find ID or callsign";
  filter.setAttribute("aria-label","Filter live transport");
  let selected="", task, timer, expiry, data, area;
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
  const format=time=>new Date(time).toISOString().slice(11,19);
  function stop() {
    task?.abort();
    clearTimeout(timer);
    clearTimeout(expiry);
    display.replaceChildren();
    status.textContent="Select a feed to start. Positions expire after five minutes. For research only.";
    source.replaceChildren();
    data=null;area=null;filter.hidden=false;tracked="";trails.clear();
    selected="";
    for (const b of Object.values(buttons)) b.setAttribute("aria-pressed","false");
  }
  function paint() {
    clearTimeout(expiry);
    if (!data) return;
    const fresh=data.rows.filter(r=>Date.now()-r.time<300000);
    const query=filter.value.trim().toLowerCase();
    const rows=fresh.filter(r=>[r.id,r.ship?.name,r.ship?.call,r.ship?.destination,r.ship?.imo].join(" ").toLowerCase().includes(query));
    display.replaceChildren();
    status.textContent=rows.length+" of "+fresh.length+" recent positions · "+feeds[selected]+
      " · retrieved "+new Date(data.retrieved).toISOString().slice(0,19).replace("T"," ")+" UTC · refresh every "+data.interval+"s";
    if (fresh.length) expiry=setTimeout(paint,Math.max(100,Math.min(...fresh.map(r=>r.time))+300010-Date.now()));
    if (!rows.length) {
      display.append(tn("p",fresh.length?"No matching positions.":"No recent positions. Waiting for the next refresh."));
      return;
    }
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    const center=area||{lat:62,lon:25};
    const width=area?Math.min(360,Math.max(10,6/Math.max(.01,Math.cos(center.lat*Math.PI/180)))):16;
    const height=area?Math.max(7,Math.min(24,width*.5)):10,scale=Math.max(.7,width/16);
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
    const table=tn("div"), detail=tn("p","Select a dot or identifier to locate a position.");
    let page=0, active, line;
    const focus=i=>{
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
        const v=r.ship,history=trails.get(r.id)||[];
        const label=[v?.name,v?.call,v?.imo&&"IMO "+v.imo,
          r.knots!=null&&r.knots+" kn",r.course!=null&&"Course "+r.course+"°",
          v?.type&&"AIS type "+v.type,v?.destination&&"Reported destination "+v.destination,
          v?.eta&&"ETA "+v.eta+" UTC (month-day, no year)",v?.draught&&"Draught "+(v.draught===25.5?"≥":"")+v.draught+" m",
          v?"Particulars reported "+new Date(v.updated).toISOString().slice(0,16).replace("T"," ")+" UTC":"No recent vessel particulars"];
        detail.append(tn("br"),label.filter(Boolean).join(" · "),tn("br"),
          tn("span",history.length+" observed point"+(history.length===1?"":"s")+" in this tab · up to 30 minutes. "),
          tb("Locate on world map",()=>locate(r.id.slice(5))));
        if(history.length>1) {
          const d=history.map((p,n)=>(!n||p.time-history[n-1].time>300000?"M":"L")+xPos(p.lon)+" "+(90-p.lat)).join(" ");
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
  async function refresh() {
    if (document.hidden || $("view-atlas").hidden || !panel.open) return stop();
    const controller=task=new AbortController();
    try {
      const res=await fetch(connectedHost+selected+(area?"?"+new URLSearchParams(area):""),{credentials:"omit",redirect:"error",signal:controller.signal});
      if(selected==="flights"&&["flight-quota","http-429"].includes(res.headers.get("X-Feed-Status"))) {
        if(task!==controller||controller.signal.aborted) return;
        const center=area||{lat:60,lon:25};
        const seconds=Number(res.headers.get("Retry-After"));
        const retry=Number.isSafeInteger(seconds)&&seconds>0&&seconds<=172800?
          " Try again after "+new Date(Date.now()+seconds*1000).toISOString().slice(0,19).replace("T"," ")+" UTC.":" Try again later.";
        stop();
        status.textContent="The shared flight feed has reached its request limit."+retry;
        const link=connectedLink("Open ADSB.lol map ↗","https://adsb.lol/?"+new URLSearchParams({...center,zoom:7}));
        link.id="flight-map-alternative";
        source.append(link," · View this area on the provider’s site. The link shares the map center. The external map includes unfiltered traffic.");
        return;
      }
      if(!res.ok) throw Error();
      const result=await res.json();
      if (task!==controller || controller.signal.aborted) return;
      if (result.kind!==selected) throw Error();
      if(selected==="vessels") {
        const live=new Set(result.rows.map(r=>r.id));
        for(const key of trails.keys()) if(!live.has(key)) trails.delete(key);
        for(const row of result.rows) {
          const history=(trails.get(row.id)||[]).filter(p=>Date.now()-p.time<1800000);
          if(!history.length||row.time>history.at(-1).time) history.push({time:row.time,lon:row.lon,lat:row.lat});
          trails.set(row.id,history.slice(-31));
        }
      }
      data=result;
      paint();
    } catch {
      if (task!==controller || controller.signal.aborted) return;
      data=null;
      display.replaceChildren();
      status.textContent="No current response. Retrying in one minute.";
    }
    timer=setTimeout(refresh,(data?.interval||60)*1000);
  }
  function startFeed(key,center=null) {
      const label=feeds[key];
      stop();
      filter.value="";
      selected=key;area=center;
      filter.placeholder=key==="vessels"?"Ship, MMSI, IMO or destination":"Find ID or callsign";
      buttons[key].setAttribute("aria-pressed","true");
      status.textContent="Loading "+label+"…";
      source.append(...(key==="flights"?[connectedLink("ADSB.lol","https://www.adsb.lol/")," · ",
        connectedLink("ODbL 1.0","https://opendatacommons.org/licenses/odbl/1-0/"),area?" · Airline callsigns within 150 nm of "+area.lat+"°, "+area.lon+"°":" · Airline callsigns within 100 nm of 60° N, 25° E"]:
        [connectedLink("Fintraffic / Digitraffic","https://www.digitraffic.fi/en/")," · ",
        connectedLink("CC BY 4.0","https://creativecommons.org/licenses/by/4.0/")]),
        " · Filtered and reformatted, up to 1,000 positions. No warranty. Never use for navigation. Independent of the historical cutoff.");
      if(key==="vessels") source.append(" AIS voyage details are self-reported. Select a ship for its recent track. Stop or leave Atlas to clear this tab’s tracks.");
      refresh();
  }
  for (const [key,label] of Object.entries(feeds)) {
    buttons[key]=tb(label,()=>startFeed(key));
    buttons[key].id="track-"+key;
    controls.append(buttons[key]);
  }
  filters.append(filter,tb("Stop",stop));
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
function countryCycle(pages, year, cutoff) {
  const peers = "ARG AUS BRA CAN CHN DEU FRA GBR IDN IND ITA JPN KOR MEX RUS SAU TUR USA ZAF".split(" ");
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
      if (!peers.includes(r.countryiso3code)) continue;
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
      const ranks = row.factors.map((v,i) => {
        const lower = eligible.filter(r => r.factors[i] < v).length;
        const ties = eligible.filter(r => r.factors[i] === v).length;
        return 100 * (lower + (ties-1)/2) / (eligible.length-1);
      });
      row.score = ranks.reduce((sum,n) => sum+n,0) / ranks.length;
    }
  }
  for (const row of rows) if (!matched) row.pressure = null;
  rows.sort((a,b) => (b.score ?? -1) - (a.score ?? -1) || a.code.localeCompare(b.code));
  return {rows, complete:eligible.length, matched, dates:fields.map(id => id+" "+(updates.get(id) ?? "unavailable"))};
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
  year.oninput = () => { version++; result.replaceChildren(); };
  const run = tb("Compare annual cycles",async () => {
    const token = ++version;
    result.replaceChildren(tn("p","Reading published WDI observations…"));
    try {
      if (!year.validity.valid || !year.value) throw Error("Choose a completed calendar year.");
      const response = await fetch("./world-indicators.json",{credentials:"omit",redirect:"error",
        referrerPolicy:"no-referrer",mode:"same-origin",signal:AbortSignal.timeout(30000)});
      if (!response.ok || !response.headers.get("Content-Type")?.startsWith("application/json"))
        throw Error("Published World Bank data unavailable.");
      const text = await response.text();
      if (token !== version) return;
      if (text.length > 10000000) throw Error("Snapshot exceeds size limit.");
      const study = countryCycle(JSON.parse(text), Number(year.value),report.as_of);
      const pct = v => v === null ? "Unavailable" : v.toFixed(2)+"%";
      const summary = study.complete + "/19 complete · " + (study.matched ?
        "Common WDI update · minimum three complete economies for scores" : "Missing or mixed updates. Composite measures withheld.");
      result.replaceChildren(tn("p",summary,"val-note"),
        tn("p","World Bank WDI · " + study.dates.join(" · "),"val-note"),
        renderFinancialTable({title:year.value+" · annual conditions · 19 national G20 economies",
          headers:["Economy","Prior growth","GDP growth","Annual phase","CPI","Unemployment","Current acct / GDP","Pressure","Score / 100"],
          rows:study.rows.map(r => [r.code,pct(r.prior),pct(r.growth),r.phase,pct(r.inflation),
            pct(r.unemployment),pct(r.balance),r.pressure === null ? "Unavailable" : r.pressure + " / 3",
            r.score === null ? "Unavailable" : r.score.toFixed(1)])}));
    } catch (e) {
      if (token === version) result.replaceChildren(tn("p",e instanceof SyntaxError ?
        "Invalid WDI snapshot." : e.message,"val-alert"));
    }
  });
  panel.append(tn("summary","Annual economic cycles and country scores"),
    tn("p","Published WDI only · latest revisions through " + report.as_of +
      ". Observation year is not a historical release cutoff. Annual contraction and pressure flags do not determine official recessions or crises.","val-note"),
    tn("p","Pressure counts GDP growth below zero, CPI inflation ≥10% and current account ≤−5% of GDP. Score averages peer percentile ranks for higher growth and current balance, lower unemployment and inflation closer to 2%. Analyst conventions, not forecasts.","val-note"),
    label,run,result);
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

function initMacroEvidence() {
  const host=$("country-cycle");
  if (!host) return;
  const root=tn("section",undefined,"health-section"), panel=tn("details"), controls=tn("div",undefined,"scan-grid");
  root.id="macro-evidence";
  root.style.gridColumn="1 / -1";
  root.style.minWidth="0";
  root.append(panel);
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
    tn("p","Census (Retail sales, Wholesale sales or Wholesale inventories), UN Comtrade (Exports or Imports) or WFE (Domestic market capitalization, Trading value, Domestic listings or Foreign listings) · include series, scope, unit (USD millions or currency equivalent, count for listings) and adjustment. Rows need region (USA for Census), period (YYYY-MM) and value.","val-note"),
    tn("p","CBP and ZBP accept optional methodology, uncertainty and concordance rows with area, name, system (FIPS or ZIP), vintage, known and source. No ZIP to ZCTA conversion.","val-note"),
    tn("p","OECD CLI or Dallas Fed WEI · include adjustment, then region (USA for WEI), period (YYYY-MM or Saturday date) and value. CBP or ZBP · include naicsEdition, geographyVintage and coverage, then area, year, naics, establishments, employment and payroll (thousands). PSEO · include dollarYear and coverage, then institution, cohort (YYYY-YYYY), cip, degree, horizon (1, 5 or 10), median and employed.","val-note"));
  panel.append(tn("summary","Leading indicators and activity · Regional business patterns · Graduate outcomes"),
    controls,tb("Clear extract",()=>{file.value="";reset();}),status,table,help);
}
