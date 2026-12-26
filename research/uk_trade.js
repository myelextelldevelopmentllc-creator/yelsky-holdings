// UK-reported bilateral composition. Each digest includes the OGL notice,
// all nine country receipts and even the explicitly unavailable split.
async function reviewedUKTrade(raw,asOf) {
  const invalid=()=>{throw Error("Check the UK trade factsheets, publication date and source terms.");};
  if(!serviceDay(asOf) || !Array.isArray(raw) || raw.length!==(asOf>"2026-12-21"?1:0)) invalid();
  const editions=structuredClone(raw);
  if(editions.length && (editions[0]?.published!=="2026-12-21" ||
    await publicTradeDigest(editions[0])!=="b789662295bae36a999c779197b10232f74c3697e969215b52e69a7b50b704c9")) invalid();
  return {asOf,editions};
}

function ukTradeCategories(issue,kind) {
  if(!["goods","services"].includes(kind)) throw Error("Choose goods or services.");
  // Preserve a selected category when changing direction. A missing rank
  // means the UK did not publish it in this list, never a zero.
  return [...new Set(issue.partners.flatMap(p=>["imports","exports"].flatMap(flow=>
    (p[kind][flow]??[]).map(([label])=>label.replace(/\*\*$/,"")))))].sort();
}

function ukTradeStudy(book,{through,kind,flow,partner="",category=""}) {
  const [issue]=availableServiceReleases(book.editions,book.asOf,through);
  if(!issue) throw Error("No eligible UK factsheets at this cutoff.");
  const categories=ukTradeCategories(issue,kind);
  if(!["imports","exports"].includes(flow) || (category!=="" && !categories.includes(category)) ||
     (partner!=="" && !issue.partners.some(p=>p.iso===partner))) throw Error("Check the UK trade selection.");
  const inbound=flow==="imports", goods=kind==="goods";
  const page=goods?7:8, limit=goods?5:3;
  const classification=goods?"ONS commodities derived from SITC":"EBOPS 2010";
  const rows=[];
  for(const p of issue.partners) {
    if(partner && partner!==p.iso) continue;
    const common={partner:p.partner,iso:p.iso,listSize:p[kind][flow]?.length,source:p.source+"#page="+page,
      from:inbound?p.partner:issue.reporter,to:inbound?issue.reporter:p.partner,
      denominator:"UK "+kind+" "+flow+(inbound?" from ":" to ")+p.partner};
    const table=p[kind][flow]??[];
    const first=rows.length;
    for(const [index,[label,amount,scale,share,change]] of table.entries()) {
      const product=label.replace(/\*\*$/,"");
      if(category && category!==product) continue;
      const partial=label.endsWith("**");
      const rate=change.match(/^(?:an increase|a decrease) of (\d+\.\d)%$/);
      const changePercent=rate?Number(rate[1])*(change.startsWith("a decrease")?-1:1):null;
      const level=partial?"At least one quarter suppressed. Value and share may be understated.":"Published, rounded.";
      const status=level+(change==="*"?" Year comparison suppressed.":"");
      rows.push({...common,rank:index+1,product,label,amount,scale,share,change,changePercent,status,partial});
    }
    if(first===rows.length) rows.push({...common,product:category,
      status:p[kind].unavailable??"Outside the published top "+limit+" for this direction"});
  }
  return {asOf:book.asOf,through,issue,partner,category,kind,flow,rows,classification,limit,page};
}

function ukTradeCSV(study) {
  const {asOf,through,issue:s,kind,flow,rows,classification,page}=study;
  return [["Report before","Known through ET","Published","Reporter","Partner","Partner ISO3","UK flow",
    "From","To","Series","Classification","Source list size","Rank","Category","Category as printed",
    "GBP amount","Scale","Published share percent","Denominator","Change as printed","Change percent","Coverage",
    "Period start","Period end","Comparison start","Comparison end","Basis","Publisher","Data source",
    "Title","Page","Source","Collection","License","Terms","Attribution","Limits"],
    ...rows.map(r=>[asOf,through,s.published,s.reporter,r.partner,r.iso,flow,r.from,r.to,kind,classification,
      r.listSize,r.rank,r.product,r.label,r.amount,r.scale,r.share,r.denominator,r.change,r.changePercent,r.status,
      s.start,s.end,s.comparisonStart,s.comparisonEnd,s.basis,s.publisher,s.dataSource,s.title,page,r.source,
      s.collection,s.license,s.terms,s.attribution,s.limitations])];
}

function appendUKTrade(host,raw,asOf) {
  if(raw===undefined || (Array.isArray(raw) && !raw.length && asOf<="2026-12-21")) return;
  const panel=tn("details"), controls=tn("div",undefined,"monitor-controls"), output=tn("div");
  const status=tn("p","Checking UK trade factsheets…","val-note");
  panel.id="uk-trade";
  status.setAttribute("role","status");
  panel.append(tn("summary","UK trade · goods and services by partner"),status);
  host.append(panel);
  let book,loading=false;
  panel.ontoggle=async()=>{
    if(!panel.open || loading) return;
    if(book) return draw();
    loading=true;
    try {
      book=await reviewedUKTrade(raw,asOf);
      panel.append(controls,output);
      reset();
    } catch {
      status.textContent="UK figures withheld. Check the reviewed factsheets, publication date and attribution.";
    } finally {loading=false;}
  };
  function field(label,tag="select") {
    const holder=tn("label",label+" "), input=tn(tag);
    input.setAttribute("aria-label",label);
    holder.style.maxWidth=input.style.maxWidth="100%";
    holder.style.minWidth=input.style.minWidth="0";
    holder.append(input);
    controls.append(holder);
    return input;
  }
  const time=field("UK trade known through ET","input"), kind=field("UK trade type");
  const flow=field("UK trade direction"), partner=field("UK trade partner"), category=field("UK trade category");
  const download=tb("Export UK trade CSV",()=>draw(true));
  controls.append(download,tb("Latest UK trade",reset));
  time.type="datetime-local";
  time.max=asOf+"T00:00";
  kind.append(new Option("Goods","goods"),new Option("Services","services"));
  flow.append(new Option("UK imports","imports"),new Option("UK exports","exports"));
  time.oninput=partner.onchange=category.onchange=flow.onchange=()=>draw();
  kind.onchange=()=>{category.replaceChildren();draw();};
  function reset() {
    time.value=time.max;
    kind.value="goods";
    flow.value="imports";
    partner.replaceChildren();
    category.replaceChildren();
    draw();
  }
  function link(title,url) {
    const anchor=tn("a",title+" ↗");
    anchor.href=url;
    anchor.target="_blank";
    anchor.rel="noopener noreferrer";
    return anchor;
  }
  function amount(r) {
    return r.amount?"£"+r.amount+" "+r.scale:"—";
  }
  function chart(study) {
    const {partner:single,category:selected,rows}=study;
    const bars=tn("div"), leaders=!single && !selected;
    const items=rows.filter(r=>r.rank && (!leaders || r.rank===1));
    if(!items.length) return;
    const title=leaders?"Leading published category on each route":selected?
      "Published shares for "+selected:"Published shares by category";
    bars.setAttribute("role","group");
    bars.setAttribute("aria-label",title);
    Object.assign(bars.style,{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,20rem),1fr))",
      gap:"8px",marginBlock:"10px"});
    const guidance=single?"Choose a category to compare partners.":"Choose a route to inspect that partner.";
    output.append(tn("strong",title),tn("p","Each bar uses a 0 to 100% scale for that bilateral flow. "+guidance,
      "val-note"),bars);
    for(const r of items) {
      const button=tb("",()=>{
        partner.value=single?"":r.iso;
        if(single) category.value=r.product;
        draw();
        (single?category:partner).focus();
      });
      const track=tn("span"), fill=tn("span");
      Object.assign(button.style,{display:"block",padding:"10px",whiteSpace:"normal",textAlign:"left",
        height:"auto",minWidth:"0",overflowWrap:"anywhere"});
      Object.assign(track.style,{display:"block",background:"var(--border)",marginTop:"6px"});
      Object.assign(fill.style,{display:"block",height:"5px",width:r.share+"%",background:"var(--accent)"});
      track.setAttribute("aria-hidden","true");
      track.append(fill);
      button.append(tn("strong",r.from+" → "+r.to),tn("br"),r.label,tn("br"),
        tn("strong",r.share+"%")," · "+amount(r),r.partial?" · May be understated":"",track);
      bars.append(button);
    }
  }
  function render(study) {
    const {issue,rows,kind,flow,page,limit,classification}=study;
    const count=rows.filter(r=>r.rank).length, gaps=rows.length-count;
    status.textContent=count+" published "+(count===1?"row":"rows")+" · "+gaps+" coverage "+(gaps===1?"gap":"gaps")+" · "+issue.published+
      " issue · Available from the day after publication.";
    const heading=tn("p"), credit=tn("p",undefined,"val-note");
    heading.append(tn("strong","UK "+kind+" "+flow+" · "+issue.start+" to "+issue.end),
      tn("br"),issue.basis+" · "+classification,tn("br"),
      "Annual change compares with "+issue.comparisonStart+" to "+issue.comparisonEnd+".");
    credit.append(link(issue.title,issue.collection)," · "+issue.publisher+" · "+issue.dataSource,
      tn("br"),issue.attribution," ",link(issue.license,issue.terms)," ",issue.limitations);
    output.append(heading,tn("p","The UK reports both directions. Each percentage uses all UK "+kind+" "+flow+
      (flow==="imports"?" from":" to")+" one partner. Shares across partners have different denominators. "+
      "The seasonally adjusted headlines use a different basis. No partner-side mirror is implied.","val-note"),
      tn("p","Nine selected partners · Top "+limit+" per direction in the factsheets. "+
      "Unlisted categories may still trade. Estimates may be revised. These flows cannot identify individual companies.","val-note"));
    if(kind==="services") output.append(tn("p",
      "* The year comparison is unavailable due to suppression in one or both periods. "+
      "** At least one quarter is suppressed. The amount and share may be understated.","val-note"));
    chart(study);
    const grid=terminalTable(["Route","Rank","Category","Current GBP","Bilateral share","Annual change","Coverage","Evidence"],
      rows.map(r=>[r.from+" → "+r.to,r.rank??"—",r.label||r.product||"—",amount(r),r.share?r.share+"%":"—",
        r.change??"—",r.status,link(r.iso+" · p"+page,r.source)]));
    grid.tabIndex=0;
    grid.style.maxHeight="28rem";
    grid.setAttribute("role","region");
    grid.setAttribute("aria-label","UK trade observations");
    grid.querySelector("table").classList.add("wdi-observations");
    grid.querySelectorAll("tbody td:is(:first-child,:nth-child(3),:nth-child(7))")
      .forEach(cell=>cell.classList.add("wdi-description"));
    output.append(grid,tn("p","The CSV includes every visible row and coverage gap. "+
      "Bounded and suppressed changes have no exact numeric rate.","val-note"),credit);
  }
  function draw(exporting=false) {
    output.replaceChildren();
    download.disabled=true;
    try {
      if(report.as_of!==asOf) throw Error("Reopen this report to review UK trade.");
      const study=ukTradeStudy(book,{through:time.value,kind:kind.value,flow:flow.value,
        partner:partner.value,category:category.value});
      const {issue}=study;
      if(!partner.options.length) partner.replaceChildren(new Option("All partners",""),
        ...issue.partners.map(p=>new Option(p.partner,p.iso)));
      if(!category.options.length) category.replaceChildren(new Option("All categories",""),
        ...ukTradeCategories(issue,kind.value).map(item=>new Option(item,item)));
      render(study);
      download.disabled=false;
      if(exporting) terminalCSV(ukTradeCSV(study),"uk-"+kind.value+"-"+flow.value+"-"+issue.published+".csv");
    } catch(error) {
      output.replaceChildren();
      partner.replaceChildren();
      category.replaceChildren();
      download.disabled=true;
      status.textContent=error.message;
    }
  }
}
