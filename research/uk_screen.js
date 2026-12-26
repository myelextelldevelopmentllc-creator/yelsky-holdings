// UK company-level records only. Never submit the file, infer private status from a name,
// or treat an incomplete extract as a full search of the register.
const UKScreen = (() => {
  const fields = ["CompanyNumber","CompanyName","CompanyCategory","CompanyStatus",
    "Jurisdiction","IncorporationDate","SICCode.SicText_1","SICCode.SicText_2",
    "SICCode.SicText_3","SICCode.SicText_4","DissolutionDate","Accounts.NextDueDate","ConfStmtNextDueDate"];
  const forms = new Map([
    ["ltd","Private limited"], ["private limited company","Private limited"],
    ["private-limited-guarant-nsc","Private guarantee"],
    ["private-limited-guarant-nsc-limited-exemption","Private guarantee · exempt"],
    ["private limited company by guarantee without share capital","Private guarantee"],
    ["private limited company by guarantee without share capital use of 'limited' exemption","Private guarantee · exempt"],
    ["private-unlimited","Private unlimited"], ["private unlimited company","Private unlimited"],
    ["private-unlimited-nsc","Private unlimited · no share capital"],
    ["private unlimited company without share capital","Private unlimited · no share capital"],
    ["private-limited-shares-section-30-exemption","Private shares · exempt"],
    ["private limited company by share capital use of 'limited' exemption","Private shares · exempt"]
  ]);
  function day(raw) {
    const iso = raw.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, "$3-$2-$1");
    if (!/^\d{4}-\d\d-\d\d$/.test(iso) || !Number.isFinite(Date.parse(iso)) ||
        new Date(iso).toISOString().slice(0,10)!==iso) throw Error("Invalid calendar date.");
    return iso;
  }
  function deadlines(c, asOf) {
    const stamp=day(asOf);
    const status=(c.status||"").trim().toLowerCase();
    function check(label, raw, flag, conflict) {
      const due=raw ? day(raw) : "";
      const source=typeof flag==="boolean" ? (flag ? "Overdue" : "Not overdue") : "Not supplied";
      const delta=due ? (Date.parse(due)-Date.parse(stamp))/86400000 : null;
      let state;
      if (c.dissolved || status==="dissolved") state="Ceased · check final filings";
      else if (status!=="active") state="Check company status";
      else if (conflict || (due && c.formed && due<day(c.formed))) state="Check conflicting dates";
      else if (!due) state="Due date unavailable";
      else if (typeof flag==="boolean" && (delta<0)!==flag) state="Check flag against date";
      else if (delta<0) state=(-delta)+(delta===-1 ? " day" : " days")+" past date";
      else if (!delta) state="Due today";
      else state="Due in "+delta+(delta===1 ? " day" : " days");
      return {label,due,source,state,stamp};
    }
    return [check("Accounts",c.nextAccounts,c.accountsOverdue,c.accountsConflict),
      check("Confirmation statement",c.nextConfirmation,c.confirmationOverdue,false)];
  }
  function registerDate(checked) {
    if (!Number.isSafeInteger(checked) || checked<=0 || checked>Date.now()+60000)
      throw Error("Missing or future register response time.");
    return new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"})
      .format(new Date(checked));
  }
  function normalize(c, stamp, source) {
    const asOf = day(stamp);
    if (asOf > registerDate(Date.now())) throw Error("Use a snapshot date through today.");
    const id = c.id.trim().toUpperCase(), name = c.name.trim();
    if (!/^[A-Z0-9]{8}$/.test(id) || !name || name.length>200) throw Error("Check the company name and eight-character number.");
    const form = forms.get((c.type || "").trim().toLowerCase());
    if (!form) return null;
    const formed = c.formed ? day(c.formed) : "";
    if ((c.status||"").length>100 || (c.jurisdiction||"").length>100)
      throw Error("Use company-level status and jurisdiction only.");
    if (formed > asOf) throw Error("Incorporation follows the snapshot date.");
    const dissolved = c.dissolved ? day(c.dissolved) : "";
    const status = (c.status||"").trim().toLowerCase();
    if (dissolved && (status!=="dissolved" || dissolved>asOf || (formed && dissolved<formed)))
      throw Error("Check dissolution date, snapshot and dissolved status.");
    const age = formed ? Number(asOf.slice(0,4))-Number(formed.slice(0,4))-
      Number(asOf.slice(5)<formed.slice(5)) : null;
    const sic = new Set();
    for (const code of c.sic || []) {
      if (!code) continue;
      const match = /^(\d{4,5})(?:\s*-.*)?$/.exec(code);
      if (!match) throw Error("Check SIC codes. Keep leading zeroes.");
      sic.add(match[1]);
    }
    return {id,name,form,asOf,source,age,formed,dissolved,deadlines:deadlines(c,asOf),sic:[...sic],status,
      jurisdiction:(c.jurisdiction||"").toLowerCase()};
  }
  // Single-line, comma-separated company fields. Quoted commas and doubled quotes are valid.
  function cells(line) {
    const items = [];
    const field = /(?:^|,)[ \t]*(?:"((?:[^"]|"")*)"|([^",]*))[ \t]*(?=,|$)/y;
    let pos = 0;
    do {
      field.lastIndex = pos;
      const match = field.exec(line);
      if (!match || field.lastIndex===pos) throw Error("Malformed CSV quoting.");
      items.push((match[1]===undefined ? match[2] : match[1].replaceAll('""','"')).trim());
      pos = field.lastIndex;
    } while (pos<line.length);
    return items;
  }
  function parse(text, stamp) {
    if (text.length>2*1024*1024 || (text.match(/\n|\r(?!\n)/g)||[]).length>5001)
      throw Error("Use up to 5,000 rows and 2 MiB.");
    const lines = text.replace(/^\uFEFF/,"").split(/\r\n?|\n/).filter(s=>s.trim());
    if (lines.length<2 || lines.length>5001 || lines.some(s=>s.length>4096 || /[\x00-\x08\x0b-\x1f\x7f\uFFFD]/.test(s)))
      throw Error("Use 1–5,000 single-line company records in UTF-8.");
    const headers = cells(lines.shift());
    if (headers.some(h=>!fields.includes(h)) || new Set(headers).size!==headers.length ||
        !fields.slice(0,3).every(h=>headers.includes(h)))
      throw Error("Use the template headings only. Exclude addresses and personal fields.");
    const seen = new Set(), rows = [];
    let excluded = 0;
    for (const [i,line] of lines.entries()) {
      try {
        const values = cells(line);
        if (values.length!==headers.length) throw Error("Column count differs from the heading.");
        const c = Object.fromEntries(headers.map((h,j)=>[h,values[j]]));
        const id = c.CompanyNumber.toUpperCase();
        if (seen.has(id)) throw Error("Duplicate company number. Check the extract.");
        seen.add(id);
        const row = normalize({id,name:c.CompanyName,type:c.CompanyCategory,status:c.CompanyStatus,
          jurisdiction:c.Jurisdiction,formed:c.IncorporationDate,dissolved:c.DissolutionDate,
          nextAccounts:c["Accounts.NextDueDate"],nextConfirmation:c.ConfStmtNextDueDate,sic:fields.slice(6,10).map(h=>c[h])},stamp,"Local CSV");
        if (row) rows.push(row);
        else excluded++;
      } catch (e) { throw Error("Record "+(i+1)+" · "+e.message); }
    }
    return {rows,excluded};
  }
  function incomplete(c) {
    return !c.sic.length || !c.status || !c.jurisdiction || !c.formed || (c.status==="dissolved" && !c.dissolved) ||
      (Object.hasOwn(c,"accounts") && (!c.accounts || !c.filed));
  }
  // Count each company once per dated event even when more than one SIC matches.
  function events(rows) {
    const years = new Map();
    for (const row of rows) {
      for (const field of ["formed","dissolved"]) {
        if (!row[field]) continue;
        const year = row[field].slice(0,4);
        if (!years.has(year)) years.set(year,{year,formed:0,dissolved:0});
        years.get(year)[field]++;
      }
    }
    return [...years.values()].sort((a,b)=>b.year.localeCompare(a.year));
  }
  function filter(rows, f) {
    return rows.filter(c=> (!f.query || (c.name+" "+c.id).toLowerCase().includes(f.query.toLowerCase()))
      && (!f.sic || c.sic.some(s=>s.startsWith(f.sic)))
      && ["status","jurisdiction","form"].every(k=>!f[k] || f[k]===(c[k]||"—"))
      && (!f.age || (c.age===null ? f.age==="unknown" :
        f.age===(c.age<2 ? "new" : c.age<5 ? "young" : c.age<10 ? "mature" : "older")))
      && (!f.missing || incomplete(c)));
  }
  function checkedStamp(data) {
    if (!data || !Number.isSafeInteger(data.checked)) throw Error("Missing register response time.");
    return registerDate(data.checked);
  }
  function safeText(value, limit) {
    return typeof value==="string" && value.length<=limit && !/[\x00-\x1f\x7f]/.test(value);
  }
  function registration(id) {
    return typeof id==="string" && /^[A-Z0-9]{8}$/.test(id);
  }
  function company(c) {
    if (!c || !registration(c.id) || !safeText(c.name,200) || !c.name.trim() ||
        !safeText(c.status??"",100) || !safeText(c.type??"",100))
      throw Error("Register returned an invalid company.");
    return {id:c.id,name:c.name.trim(),status:(c.status??"").trim(),type:(c.type??"").trim()};
  }
  function packetDate(raw, asOf) {
    if (raw===undefined || raw==="") return "";
    if (typeof raw!=="string" || !/^\d{4}-\d\d-\d\d$/.test(raw) || !Number.isFinite(Date.parse(raw)) ||
        new Date(raw).toISOString().slice(0,10)!==raw || (asOf && raw>asOf))
      throw Error("Register returned a future or invalid date.");
    return raw;
  }
  function flag(value) {
    if (value!=null && typeof value!=="boolean") throw Error("Register returned an invalid flag.");
    return value??null;
  }
  function searchPacket(data, query) {
    checkedStamp(data);
    if (!Array.isArray(data.matches) || data.matches.length>10 || !safeText(query,80) || query.trim().length<2)
      throw Error("Register search is unavailable.");
    const matches=data.matches.map(company);
    if (new Set(matches.map(c=>c.id)).size!==matches.length) throw Error("Repeated register number.");
    return {checked:data.checked,matches};
  }
  function profilePacket(data, expected) {
    const asOf=checkedStamp(data), c=data.profile;
    if (!registration(expected) || c?.id!==expected || (data.id!=null && data.id!==expected))
      throw Error("Register profile does not match the requested company.");
    const profile=company(c);
    if (!safeText(c.jurisdiction??"",100) || !safeText(c.accountsType??"",100))
      throw Error("Register profile returned invalid period data.");
    const sic=c.sic??[];
    if (!Array.isArray(sic) || sic.length>5 || !sic.every(code=>typeof code==="string" && /^\d{4,5}$/.test(code)))
      throw Error("Register profile returned invalid SIC data.");
    profile.sic=[...new Set(sic)];
    profile.jurisdiction=c.jurisdiction??"";
    profile.accountsType=c.accountsType??"";
    for (const key of ["formed","dissolved","lastAccounts","accountsFrom","accountsTo"])
      profile[key]=packetDate(c[key],asOf);
    if (profile.dissolved && profile.formed && profile.dissolved<profile.formed)
      throw Error("Invalid dissolution date.");
    for (const key of ["nextAccounts","nextConfirmation"]) profile[key]=packetDate(c[key]);
    for (const key of ["accountsOverdue","confirmationOverdue","accountsConflict"]) profile[key]=flag(c[key]);
    // Lookup covers the entire register. Only verified private forms can enter the screener.
    const row=normalize(profile,asOf,"Companies House");
    return {checked:data.checked,profile,row,asOf,evidence:evidenceState(data),officialUrl:officialLink(expected)};
  }
  function chargesPacket(data, expected) {
    const asOf=checkedStamp(data);
    if (!registration(expected) || data.id!==expected ||
        (data.total!==null && (!Number.isSafeInteger(data.total) || data.total<0)) ||
        !Array.isArray(data.charges) || data.charges.length>Math.min(20,data.total??20) ||
        (data.total>0 && !data.charges.length))
      throw Error("Register charges are unavailable.");
    const seen=new Set();
    const charges=data.charges.map(charge=>{
      if (!charge || typeof charge!=="object" || Array.isArray(charge) ||
          (charge.number!=null && (!Number.isSafeInteger(charge.number) || charge.number<=0 || seen.has(charge.number))) ||
          !["","outstanding","satisfied","fully-satisfied","part-satisfied"].includes(charge.status??"") ||
          !["","charge-description","nature-of-charge"].includes(charge.type??""))
        throw Error("Register charges returned an invalid record.");
      if (charge.number!=null) seen.add(charge.number);
      const clean={number:charge.number??null,status:charge.status??"",type:charge.type??""};
      for (const key of ["created","filed","satisfied"]) clean[key]=packetDate(charge[key],asOf);
      for (const key of ["fixed","floating","allAssets","negativePledge"]) clean[key]=flag(charge[key]);
      return clean;
    });
    return {id:expected,total:data.total,checked:data.checked,charges,asOf,
      evidence:evidenceState(data),officialUrl:officialLink(expected,"charges")};
  }
  function officialLink(id,section="") {
    const establishments=section==="ukestablishments" && /^FC\d{6}$/.test(id);
    if(!registration(id) || (!establishments && !["","charges","filing-history"].includes(section)))
      throw Error("Check Companies House number and register section.");
    return "https://find-and-update.company-information.service.gov.uk/company/"+id+(section?"/"+section:"");
  }
  function evidenceState(data,now=Date.now()) {
    if(!Number.isSafeInteger(data?.checked) || data.checked<=0 || data.checked>now+60000)
      return {age:"missing",partial:true};
    const partial=data.partial===true || data.complete===false ||
      (Array.isArray(data.charges) && (data.total===null || data.charges.length<data.total));
    return {age:now-data.checked>=86400000?"at least 24 hours old":"within 24 hours",partial};
  }

  function registerEditions(through) {
    try { packetDate(through); } catch { return []; }
    return ["2026-12-20","2026-12-26"].filter(date=>date<=through);
  }

  // Observations of the public index. Neither the report date nor a blank
  // satisfaction date determines status. Keep the earlier review reproducible.
  function publishedRegisters(through) {
    const known=registerEditions(through).at(-1);
    if(!known) return [];
    const updated=known==="2026-12-26";
    const issuers=[
      ["08375332","PINK SINK LTD","2013-01-25","68209","2026-03-31","2026-06-19",[0,6,0],[
        ["0837 5332 0006","2018-09-07","2018-09-14","Satisfied","2021-08-16","kb0OgyOJTgoDd38i2bFgA1zUqeI",
          "Fixed · Negative pledge","Ordinary shares"],
        ["0837 5332 0005","2014-12-18","2014-12-23","Satisfied","2021-08-16","roWCwFMYLM-7V13Il3vJfZ-WUHs",
          "Fixed · Floating · All property · Negative pledge","Freehold property"],
        ["0837 5332 0004","2014-12-18","2014-12-23","Satisfied","2021-08-16","_0G31uinE15OgymP97TdVX2hhss",
          "Fixed · Floating · Negative pledge","Freehold property"],
        ["0837 5332 0002","2014-04-15","2014-04-17","Satisfied","2021-08-16","gnE5u9XTvDFLRYGN3IL2LG2Z2MI",
          "Floating · All property · Negative pledge","Undertaking and assets"],
        ["0837 5332 0003","2014-04-14","2014-04-17","Satisfied","2014-05-21","IJxPHyipGi6dkOEa1ZS7AgxWkMA",
          "Floating · All property · Negative pledge","Undertaking and assets"],
        ["Legal charge","2013-03-04","2013-03-05","Satisfied","2021-08-16","DG0CvOD93EbeaUkwG2LYquzksuo"]
      ]],
      ["03070191","MOORLAND SITE SECURITY LIMITED","1995-06-20","82990","2026-01-31","2026-07-07",[0,2,0],[
        ["0307 0191 0002","2014-04-09","2014-04-29","Satisfied","2026-07-03","HFHVpoc-PG39ELpvzp1yBIZRY-Y","Fixed"],
        ["Debenture","1997-04-14","1997-04-19","Satisfied","2026-07-03","nS09uNOAjatSEDi8fL_xL5yQf4U",
          updated?"Fixed · Floating":"","Undertaking and assets"]
      ]]
    ];
    // The two 1981 records have index evidence only. Never invent a detail ID
    // or assign them a date or property class from a different mortgage.
    if(updated) issuers.push(["00243011","TESCO HOLDINGS LIMITED","1929-10-16","70100","2026-02-28","2026-10-26",[12,2,0],[
      ["Charge","1981-08-07","1981-08-13","Outstanding",null],
      ["Legal charge","1981-06-29","1981-07-17","Satisfied",null],
      ["Mortgage","1977-01-12","1977-01-18","Satisfied","2005-06-18","kKyS4LY1x5UO6H0FxyFcgu_6sYg","","Freehold property"]
    ]]);
    return issuers.map(([id,name,formed,sic,accounts,filed,[outstanding,satisfied,partial],items])=>{
      const register=officialLink(id,"charges");
      const counts={Outstanding:outstanding,Satisfied:satisfied,"Part satisfied":partial};
      const total=outstanding+satisfied+partial;
      return {id,name,formed,sic,accounts,filed,known,total,counts,status:"Active",type:"Private limited company",
        company:officialLink(id),history:officialLink(id,"filing-history"),register,
        charges:items.map(([title,created,delivered,status,satisfied,key,provisions="",category=null])=>({
          title,created,delivered,status,satisfied,provisions,collateral:updated?category:null,
          source:key ? register+"/"+key : register
        }))};
    });
  }
  function companyReviews(through) {
    const today=registerDate(Date.now());
    return registerEditions(through).filter(date=>date<=today);
  }

  // A dated, bounded selection of company profiles. Only the filing histories
  // checked in the charge review supply filing dates. Never use a due date.
  function reviewedCompanies(through) {
    const date=companyReviews(through).at(-1);
    if (!date) return null;
    const profiles=publishedRegisters(date).map(({id,name,type,status,formed,sic,accounts,filed})=>
      ({id,name,type,status,formed,sic:[sic],accounts,filed}));
    if (date==="2026-12-26") {
      const guarantee="private-limited-guarant-nsc-limited-exemption";
      for (const [id,name,type,status,formed,sic,accounts,dissolved] of [
        ["SC259206","THE SCOTTISH SPORTS ASSOCIATION",guarantee,"Active","2003-11-13","93199","2026-03-31"],
        ["SC334748","SCOTTISH ORIENTEERING ASSOCIATION",guarantee,"Active","2007-12-02","93199","2025-12-31"],
        ["SC886053","AERO GROUND ROBOTICS LTD","ltd","Active","2026-04-13","72190",""],
        ["NI026853","ASSET MANAGEMENT (NI) LIMITED","ltd","Active","1992-09-08","68320","2025-09-30"],
        ["NI033057","ULSTER-NET (NI) LIMITED","ltd","Active","1997-10-08","62090","2026-03-31"],
        ["NI656008","NORTHERN NANO LIMITED","ltd","Dissolved","2018-09-28","20301","2022-09-30","2024-03-12"],
        ["00445790","TESCO PLC","Public limited company","Active","1947-11-27","47110","2026-02-28"]
      ]) profiles.push({id,name,type,status,formed,sic:[sic],accounts,dissolved});
    }
    const rows=[], excluded=[], seen=new Set();
    for (const p of profiles) {
      if (seen.has(p.id)) throw Error("Repeated company in register review.");
      seen.add(p.id);
      // Only these three Companies House number series have been reviewed.
      const jurisdiction=/^SC\d{6}$/.test(p.id) ? "Scotland" : /^NI\d{6}$/.test(p.id) ?
        "Northern Ireland" : /^\d{8}$/.test(p.id) ? "England & Wales" : "";
      const row=normalize({...p,jurisdiction},date,"Companies House");
      if (!row) {
        excluded.push({id:p.id,name:p.name,type:p.type});
        continue;
      }
      const accounts=packetDate(p.accounts,date), filed=packetDate(p.filed,date);
      if ((accounts && (accounts<row.formed || (row.dissolved && accounts>row.dissolved))) ||
          (filed && (!accounts || filed<accounts))) throw Error("Check register review dates.");
      rows.push({...row,accounts,filed});
    }
    return {date,rows,excluded};
  }

  // Search the reviewed, dated register separately from connected responses.
  // Public companies can be discovered without entering a private-company screen.
  function reviewedLookup(through,action,value) {
    if (typeof value!=="string" || value.length>80 || !["search","profile","charges"].includes(action))
      throw Error("Choose a company name or number.");
    const key=value.trim().toUpperCase();
    if (action==="search" ? key.length<2 : !registration(key))
      throw Error("Use a company name or eight-character number.");
    const evidence=reviewedCompanies(through);
    if (!evidence) return null;
    const charges=new Map(publishedRegisters(evidence.date).map(c=>[c.id,c]));
    const profiles=[...evidence.rows,...evidence.excluded];
    const matches=profiles.filter(c=>c.id===key ||
      (action==="search" && c.name.toUpperCase().includes(key))).map(c=>{
      const record=charges.get(c.id);
      return {id:c.id,name:c.name,form:c.form||c.type,eligible:!!c.form,status:c.status||null,
        formed:c.formed||null,dissolved:c.dissolved||null,jurisdiction:c.jurisdiction||null,
        accounts:c.accounts||null,filed:c.filed||null,charges:record?.total??null,
        selected:record?.charges.length??null,profile:officialLink(c.id),
        history:officialLink(c.id,"filing-history"),register:officialLink(c.id,"charges")};
    });
    return {date:evidence.date,matches};
  }

  // FC profiles, their establishment lists, and BR profiles are distinct
  // records. Retain the reciprocal numbers even when the names differ.
  function establishmentEvidence(through) {
    const reviewed="2026-12-26";
    if(!companyReviews(through).includes(reviewed)) return null;
    return {reviewed,companies:[
      {id:"FC042172",name:"CEM 10 SAGL",country:"Switzerland",number:"417447788",
        registry:"Business Register Of Canton Tessin (Ch)",status:"Active",first:"2018-01-01",
        listed:[["BR027290","Open"]]},
      {id:"FC005522",name:"THE BANK OF NEW YORK MELLON",country:"United States",number:null,
        registry:"State Of New York",status:"Active",first:"1965-06-01",
        listed:[["BR000818","Closed"],["BR025038","Open"]]},
      {id:"FC036868",name:"WATERFORD LIMITED",country:"Guernsey",number:"7436",
        registry:"Guernsey",status:"Converted / Closed",first:"2018-02-02",closed:"2026-05-21",
        listed:[["BR021956","Closed"]]}
    ],branches:[
      {id:"BR027290",company:"FC042172",name:"CEM 10 SAL",status:"Open",opened:"2018-01-01"},
      {id:"BR000818",company:"FC005522",name:"THE BANK OF NEW YORK MELLON",status:"Closed",opened:"1965-06-01"},
      {id:"BR025038",company:"FC005522",name:"THE BANK OF NEW YORK MELLON",status:"Open",opened:"2022-10-14"},
      {id:"BR021956",company:"FC036868",name:"WATERFORD LIMITED",status:"Closed",opened:"2018-02-02"}
    ],notices:[
      {company:"FC036868",branch:"BR021956",form:"OSDS01",closure:"2026-05-05",filed:"2026-05-21"}
    ]};
  }

  function establishmentLinks(evidence) {
    if(!evidence) return [];
    const {reviewed,companies,branches,notices}=evidence;
    function check(ok) { if(!ok) throw Error("Check establishment evidence against the register."); }
    const label=s=>safeText(s,200) && !!s.trim();
    const dated=s=>!!packetDate(s,reviewed);
    const ids=new Set(), index=new Map(), links=new Map();
    check(reviewed==="2026-12-26" && companyReviews(reviewed).includes(reviewed));
    for(const c of companies) {
      check(registration(c.id) && /^FC\d{6}$/.test(c.id) && !ids.has(c.id) &&
        label(c.name) && label(c.country) && label(c.registry) && (c.number===null || label(c.number)) &&
        dated(c.first) && c.listed.length>0);
      check(c.status==="Active" ? !c.closed :
        c.status==="Converted / Closed" && dated(c.closed) && c.first<=c.closed);
      ids.add(c.id);
      for(const [br,status] of c.listed) {
        check(registration(br) && /^BR\d{6}$/.test(br) && !index.has(br));
        index.set(br,{company:c,status});
      }
    }
    for(const b of branches) {
      const entry=index.get(b.id), c=entry?.company;
      check(c && c.id===b.company && b.status===entry.status && ["Open","Closed"].includes(b.status) &&
        !links.has(b.id) && label(b.name) && dated(b.opened) && b.opened>=c.first &&
        (!c.closed || (b.status==="Closed" && b.opened<=c.closed)));
      links.set(b.id,{reviewed,id:b.id,name:b.name,status:b.status,opened:b.opened,
        company:c.id,companyName:c.name,country:c.country,registry:c.registry,number:c.number,
        companyStatus:c.status,first:c.first,profileClosed:c.closed||null,notice:null});
    }
    check(links.size===index.size);
    for(const n of notices) {
      const link=links.get(n.branch);
      check(link && !link.notice && n.company===link.company && link.status==="Closed" &&
        n.form==="OSDS01" && dated(n.closure) && dated(n.filed) &&
        link.opened<=n.closure && n.closure<=n.filed);
      link.notice={form:n.form,closure:n.closure,filed:n.filed};
    }
    return [...links.values()];
  }

  // Company-only review of the public register. Preserve each printed PSC
  // number independently of the profile number. No document text or people.
  function corporateEvidence(through) {
    const reviewed="2026-12-26";
    if(!companyReviews(through).includes(reviewed)) return null;
    return {reviewed,profiles:[
      ["00445790","TESCO PLC","1947-11-27","Active"],
      ["00243011","TESCO HOLDINGS LIMITED","1929-10-16","Active"],
      ["00519500","TESCO STORES LIMITED","1953-05-09","Active"],
      ["05145685","BOOKER GROUP LIMITED","2004-06-04","Active"],
      ["14263834","TSFM LIMITED","2022-07-29","Active"],
      ["14260962","RESOURCE INNOVATIONS GROUP LTD","2022-07-28","Dissolved","2024-12-31"],
      ["02940027","CLAREPHARM LIMITED","1994-06-17","Active"],
      ["03920939","MODERN PHARMA LIMITED","2000-02-07","Active"],
      ["03921152","WESTBOURNE PHARMACY LIMITED","2000-02-08","Active"],
      ["00928555","BOOTS UK LIMITED","1968-03-11","Active"],
      ["04780736","TESCO MOBILE LIMITED","2003-05-29","Active"],
      ["04780729","TESCO MOBILE COMMUNICATIONS LIMITED","2003-05-29","Active"],
      ["04780734","TESCO MOBILE SERVICES LIMITED","2003-05-29","Active"],
      ["04271548","O2 COMMUNICATIONS LIMITED","2001-08-16","Active"],
      ["02604354","O2 HOLDINGS LIMITED","1991-04-23","Active"],
      ["SC018375","THE SCOTTISH SPORTING CAR CLUB LIMITED","1935-03-21","Active"]
    ],names:[
      ["00445790","TESCO STORES (HOLDINGS) LIMITED","1947-11-27","1981-12-14"],
      ["00445790","TESCO STORES (HOLDINGS) PUBLIC LIMITED COMPANY","1981-12-14","1983-08-25"],
      ["00243011","HILLARDS PUBLIC LIMITED COMPANY","1929-10-16","1992-01-15"],
      ["00519500","J. COLYER (FURNISHERS) LIMITED","1953-05-09","1987-03-02"],
      ["05145685","BLUEHEATH HOLDINGS LIMITED","2004-06-04","2004-07-13"],
      ["05145685","BLUEHEATH HOLDINGS PLC","2004-07-13","2007-06-01"],
      ["05145685","BOOKER GROUP PLC","2007-06-01","2018-09-18"],
      ["14263834","RESOURCE INSECTS LTD","2022-07-29","2023-12-20"],
      ["03921152","CHEM1ST LIMITED","2000-02-08","2002-10-16"],
      ["00928555","BOOTS THE CHEMISTS LIMITED","1968-03-11","2007-10-01"],
      ["04780736","REYWAS NEWCO 3 LIMITED","2003-05-29","2003-06-27"],
      ["04780736","TESCO MOBILE COMMUNICATIONS LIMITED","2003-06-27","2003-08-04"],
      ["04780729","REYWAS NEWCO 1 LIMITED","2003-05-29","2003-12-04"],
      ["04780734","REYWAS NEWCO 2 LIMITED","2003-05-29","2003-12-04"],
      ["04271548","MMO2 LIMITED","2001-08-16","2001-09-12"],
      ["04271548","O2 ASH LIMITED","2001-09-12","2008-11-10"],
      ["02604354","BT THIRTY-EIGHT LIMITED","1991-04-23","1992-05-20"],
      ["02604354","ADNOX 1 LIMITED","1992-05-20","1992-07-07"],
      ["02604354","CELLNET GROUP LIMITED","1992-07-07","2001-03-30"],
      ["02604354","BT WIRELESS LIMITED","2001-03-30","2001-09-03"],
      ["02604354","O2 LIMITED","2001-09-03","2004-12-10"]
    ],declarations:[
      // Subject, PSC number and name as listed, status, notified, ceased, shares,
      // votes, right to appoint or remove directors. Null = no such entry.
      ["00243011","00445790","Tesco Plc","Active","2016-04-06",null,"≥75%","≥75%",true],
      ["00519500","00243011","Tesco Holdings Limited","Active","2016-04-06",null,"≥75%","≥75%",true],
      ["05145685","00243011","Tesco Holdings Limited","Active","2018-11-16",null,"≥75%","≥75%",null],
      ["05145685","00445790","Tesco Plc","Ceased","2018-03-05","2018-11-16","≥75%","≥75%",true],
      ["14263834","00519500","Tesco Stores Limited","Active","2023-09-26",null,"≥75%","≥75%",true],
      ["14263834","14260962","Resource Innovations Group Ltd","Ceased","2022-07-29","2023-09-26","≥75%","≥75%",true],
      ["02940027","03920939","Modern Pharma Limited","Active","2024-04-12",null,"≥75%","≥75%",null],
      ["02940027","03921152","Westbourne Pharmacy Limited","Ceased","2021-03-02","2024-04-12","≥75%","≥75%",null],
      ["02940027","00519500","Tesco Stores Limited","Ceased","2018-03-29","2021-03-02",">25% to ≤50%",">25% to ≤50%",null],
      ["02940027","00928555","Boots Uk Limited","Ceased","2016-04-06","2021-03-02",">25% to ≤50%",">25% to ≤50%",null],
      ["04780736","4780729","Tesco Mobile Communications Limited","Active","2016-04-06",null,">25% to ≤50%",null,null],
      ["04780736","4780734","Tesco Mobile Services Limited","Active","2016-04-06",null,">25% to ≤50%",">25% to ≤50%",null],
      ["04780736","04271548","O2 Communications Limited","Active","2016-04-06",null,null,">25% to ≤50%",null],
      ["04780729","00445790","Tesco Plc","Active","2016-04-06",null,"≥75%","≥75%",true],
      ["04780734","4780729","Tesco Mobile Communications Limited","Active","2016-04-06",null,"≥75%","≥75%",true],
      ["04271548","2604354","O2 Holdings Limited","Active","2016-04-06",null,"≥75%","≥75%",true]
    ],other:[
      ["00445790","Exemption","2018-06-18"],
      ["SC018375","Statement","2017-05-10"]
    ],filings:[
      // Company, party as indexed, filing type, date in description,
      // filing date and the history page on which the entry was checked.
      ["05145685","Tesco Plc","PSC02","2018-03-05","2018-03-06",3],
      ["05145685","Tesco Plc","PSC07","2018-11-16","2018-11-29",2],
      ["05145685","Tesco Holdings Limited","PSC02","2018-11-16","2018-11-29",2],
      ["14263834","Resource Innovations Group Ltd","PSC07","2023-09-26","2023-09-28",2],
      ["14263834","Tesco Stores Limited","PSC02","2023-09-26","2023-09-28",2],
      ["14263834","Tesco Stores Limited","PSC05","2023-09-26","2023-10-04",2],
      ["02940027","Tesco Stores Limited","PSC07","2021-03-02","2021-03-03",2],
      ["02940027","Boots Uk Limited","PSC07","2021-03-02","2021-03-03",2],
      ["02940027","Westbourne Pharmacy Limited","PSC02","2021-03-02","2021-03-03",2],
      ["02940027","Westbourne Pharmacy Limited","PSC07","2024-04-12","2026-03-06",1],
      ["02940027","Modern Pharma Limited","PSC02","2024-04-12","2026-03-06",1],
      ["02940027","Modern Pharma Limited","PSC05","2026-03-19","2026-04-07",1]
    ]};
  }

  function corporateRegister(evidence) {
    if(!evidence) return null;
    const {reviewed}=evidence;
    const profiles=new Map(), relationships=[], other=[], filings=[];
    const check=ok=>{if(!ok) throw Error("Check company numbers, dates and control records against Companies House.");};
    const dated=d=>!!packetDate(d,reviewed);
    const name=s=>safeText(s,150) && s.trim()===s && s.length>0;
    const psc=id=>officialLink(id)+"/persons-with-significant-control";
    check(reviewed==="2026-12-26" && companyReviews(reviewed).includes(reviewed));
    for(const [id,label,formed,status,dissolved=null] of evidence.profiles) {
      check(registration(id) && /^(?:\d{8}|SC\d{6})$/.test(id) && !profiles.has(id) &&
        name(label) && dated(formed) && (status==="Active"?dissolved===null :
          status==="Dissolved" && dated(dissolved) && dissolved>=formed));
      profiles.set(id,{id,name:label,formed,status,dissolved,former:[],link:officialLink(id)});
    }
    for(const [id,label,start,end] of evidence.names) {
      const company=profiles.get(id);
      check(company && name(label) && dated(start) && dated(end) &&
        start>=company.formed && start<end && end<=(company.dissolved||reviewed));
      company.former.push({name:label,start,end});
    }
    for(const company of profiles.values()) {
      let previous=company.formed;
      for(const alias of company.former.sort((a,b)=>a.start.localeCompare(b.start))) {
        check(alias.start===previous);
        previous=alias.end;
      }
    }
    const pairs=new Set(), subjects=new Set();
    for(const [id,printed,party,status,notified,ceased,shares,votes,board] of evidence.declarations) {
      // Only these three seven-digit numbers in the reviewed entries have
      // independently checked UK profiles. Do not pad arbitrary inputs.
      const holder=["4780729","4780734","2604354"].includes(printed)?"0"+printed:printed;
      const subject=profiles.get(id), controller=profiles.get(holder), key=id+"/"+holder;
      check(subject && controller && id!==holder && name(party) && party.toUpperCase()===controller.name &&
        !pairs.has(key) && dated(notified) && notified>=subject.formed && notified>=controller.formed);
      check(status==="Active"?ceased===null : status==="Ceased" && dated(ceased) && ceased>=notified);
      for(const record of [subject,controller])
        check(!record.dissolved || (ceased && ceased<=record.dissolved));
      check([shares,votes].every(v=>[null,"≥75%",">25% to ≤50%"].includes(v)) &&
        [true,null].includes(board) && (shares || votes || board));
      pairs.add(key);
      subjects.add(id);
      relationships.push({subject,controller,printed,party,notified,ceased,shares,votes,board,
        status,link:psc(id)});
    }
    for(const [id,kind,date] of evidence.other) {
      const company=profiles.get(id);
      check(company && !subjects.has(id) && dated(date) && date>=company.formed &&
        ((kind==="Exemption" && id==="00445790") || (kind==="Statement" && id==="SC018375")));
      subjects.add(id);
      other.push({company,kind,date,link:psc(id)});
    }
    const seen=new Set();
    for(const [id,party,form,event,filed,page] of evidence.filings) {
      const key=[id,party,form,event].join("|");
      check(name(party) && !seen.has(key) && dated(event) && dated(filed) && event<=filed &&
        [1,2,3].includes(page) && ["PSC02","PSC05","PSC07"].includes(form));
      // This is a consistency check against one identified company's PSC
      // page. Never assign a controller number to a filing by its name alone.
      const agrees=relationships.filter(r=>r.subject.id===id && r.party===party &&
        (form==="PSC02"?r.notified===event : form==="PSC07"?r.ceased===event :
          r.notified<=event && (!r.ceased || event<=r.ceased)));
      check(agrees.length===1);
      seen.add(key);
      filings.push({id,party,form,event,filed,days:(Date.parse(filed)-Date.parse(event))/86400000,
        link:officialLink(id,"filing-history")+(page===1?"":"?page="+page)});
    }
    filings.sort((a,b)=>b.filed.localeCompare(a.filed) || a.id.localeCompare(b.id) ||
      a.form.localeCompare(b.form) || a.party.localeCompare(b.party) || a.event.localeCompare(b.event));
    return {reviewed,profiles,relationships,other,filings};
  }

  function controlLinks(register,{query="",role="",status="",basis=""}={}) {
    const term=query.trim().toUpperCase();
    const profiles=[...register.profiles.values()].filter(c=>!term ||
      [c.id,c.name,...c.former.map(a=>a.name)].some(s=>s.toUpperCase().includes(term)));
    const match=new Set(profiles.map(c=>c.id));
    const links=register.relationships.filter(r=>
      ((!role || role==="subject") && match.has(r.subject.id) ||
        (!role || role==="controller") && match.has(r.controller.id)) &&
      (!status || r.status===status) &&
      (!basis || (["shares","votes","board"].includes(basis) && r[basis])));
    const other=register.other.filter(r=>match.has(r.company.id) && role!=="controller" &&
      !status && (!basis || basis===r.kind));
    return {profiles,links,other};
  }

  // Project the history index by filing day. Keep the current profile,
  // control bands, cessation and later filings out of this view and search.
  function controlFilings(register,through,query="") {
    if(!packetDate(through,register.reviewed)) throw Error("Choose a filing date.");
    const term=query.trim().toUpperCase();
    return register.filings.filter(f=>f.filed<=through &&
      [f.id,f.form,f.party].some(s=>s.toUpperCase().includes(term)));
  }

  return {officialLink,evidenceState,registerEditions,publishedRegisters,companyReviews,reviewedCompanies,reviewedLookup,
    corporateEvidence,corporateRegister,controlLinks,controlFilings,
    establishmentEvidence,establishmentLinks,fields,normalize,parse,filter,incomplete,events,
    deadlines,registerDate,searchPacket,profilePacket,chargesPacket};
})();

function showUKEstablishments(host,through) {
  const evidence=UKScreen.establishmentEvidence(through);
  if(!evidence) return ()=>{};
  const rows=UKScreen.establishmentLinks(evidence);
  const panel=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  const query=tn("input"), country=tn("select"), status=tn("select"), message=tn("p",undefined,"val-note");
  const output=tn("div");
  panel.id="uk-establishments";
  message.setAttribute("role","status");
  query.type="search";
  query.maxLength=100;
  query.autocomplete="off";
  query.placeholder="FC, BR, home number or name";
  for(const [caption,input] of [["Company or establishment",query],["Incorporated in",country],["Establishment status",status]]) {
    const label=tn("label",caption+" ");
    input.setAttribute("aria-label",caption);
    label.append(input);
    controls.append(label," ");
  }
  for(const [field,menu] of [["country",country],["status",status]]) {
    menu.add(new Option("All",""));
    for(const value of [...new Set(rows.map(r=>r[field]))].sort()) menu.add(new Option(value,value));
  }
  function link(label,id,section="") {
    return connectedLink(label+" ↗",UKScreen.officialLink(id,section));
  }
  function draw() {
    output.replaceChildren();
    const term=query.value.trim().toUpperCase();
    const matches=rows.filter(r=>(!country.value || r.country===country.value) &&
      (!status.value || r.status===status.value) && [r.id,r.name,r.company,r.companyName,r.number].some(
        s=>s && s.toUpperCase().includes(term)));
    const companies=[...new Map(matches.map(r=>[r.company,r])).values()];
    message.textContent=matches.length+" of "+rows.length+" UK establishments · "+companies.length+
      " overseas companies · Companies House reviewed "+evidence.reviewed+".";
    if(!matches.length) {
      output.append(tn("p","No matching establishment in this selection."));
      return;
    }
    function table(title,headers,cells) {
      const wrap=terminalTable(headers,cells);
      wrap.tabIndex=0;
      wrap.setAttribute("role","region");
      wrap.setAttribute("aria-label",title);
      output.append(tn("h4",title),wrap);
    }
    table("Overseas companies on the UK register",
      ["Company","UK record","UK status","First UK opening","UK profile closed on","Incorporated in","Home register","Home number"],
      companies.map(c=>[c.companyName,link(c.company,c.company),c.companyStatus,c.first,c.profileClosed,
        c.country,c.registry,c.number??"Not supplied"]));
    table("UK establishments",
      ["Establishment","UK record","Company list","Status","Opened","Closure in notice","Notice filed"],
      matches.map(b=>[b.name,link(b.id,b.id),link(b.company,b.company,"ukestablishments"),b.status,b.opened,
        b.notice?.closure??(b.status==="Closed"?"Unknown":null),
        b.notice?link(b.notice.form+" · "+b.notice.filed,b.company,"filing-history"):null]));
    if(matches.some(r=>r.name!==r.companyName))
      output.append(tn("p","The company and establishment names differ. Both records identify the link by number.","val-note"));
    if(matches.some(r=>r.notice))
      output.append(tn("p","OSDS01 reports the closure event. The UK company profile shows the later filing date. "+
        "These dates describe separate register entries.","val-note"));
  }
  function clear() {
    query.value=country.value=status.value=message.textContent="";
    output.replaceChildren();
  }
  controls.append(tb("Reset establishment filters",()=>{clear();draw();}));
  controls.oninput=draw;
  const note=tn("p","This selection pairs each BR profile with its FC establishment list. "+
    "The UK records alone cannot establish overseas registration status, a subsidiary, a joint venture or ownership. "+
    "Contains public sector information licensed under the ","val-note");
  note.append(connectedLink("Open Government Licence v3.0","https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"),".");
  panel.append(tn("summary","Overseas companies and UK establishments"),note,controls,message,output);
  panel.ontoggle=()=>{if(panel.open) draw(); else clear();};
  host.append(panel);
  return ()=>{panel.open=false;clear();};
}

function showUKCorporateControl(host,through) {
  const evidence=UKScreen.corporateEvidence(through);
  if(!evidence) return ()=>{};
  const panel=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  panel.id="uk-corporate-control";
  panel.append(tn("summary","UK corporate control · companies, former names and filings"));
  host.append(panel);
  let register;
  try { register=UKScreen.corporateRegister(evidence); }
  catch {
    panel.append(tn("p","Corporate control records failed verification. Check Companies House.","val-note"));
    return ()=>{panel.open=false;};
  }
  const note=tn("p",undefined,"val-note"), message=tn("p",undefined,"val-note"), output=tn("div");
  message.setAttribute("role","status");
  function field(caption,input) {
    const label=tn("label",caption+" ");
    input.setAttribute("aria-label",caption);
    label.append(input);
    controls.append(label);
    return input;
  }
  function menu(label,options) {
    const element=field(label,tn("select"));
    for(const [value,text] of options) element.add(new Option(text,value));
    return element;
  }
  const mode=menu("Control evidence",[["register","Corporate links"],["names","Company names"],["filings","Filing history"]]);
  const query=field("Company or former name",tn("input"));
  const role=menu("Match as",[["","Either end"],["controller","Controller"],["subject","Filing company"]]);
  const status=menu("PSC status",[["","All"],["Active","Active"],["Ceased","Ceased"]]);
  const basis=menu("Control type",[["","All"],["shares","Shares"],["votes","Voting rights"],
    ["board","Director rights"],["Statement","Statement"],["Exemption","Exemption"]]);
  const term=field("Company number, party or form",tn("input")), cutoff=field("Filed through",tn("input"));
  for(const input of [query,term]) {
    input.type="search";
    input.maxLength=150;
    input.autocomplete="off";
  }
  query.placeholder="Company number or name";
  term.placeholder="Company number, party or PSC form";
  cutoff.type="date";
  cutoff.max=register.reviewed;
  cutoff.required=true;
  const credit=tn("p","Source · Companies House public register, reviewed "+register.reviewed+". Selected records may lag current filings. ","val-note");
  credit.append(connectedLink("Register reuse terms ↗",
    "https://www.gov.uk/government/publications/companies-house-accreditation-to-information-fair-traders-scheme/public-task-copyright-and-crown-copyright"),
    " · ",connectedLink("OGL v3.0 for eligible government guidance ↗",
    "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"));
  function table(title,headers,cells) {
    const wrap=terminalTable(headers,cells);
    wrap.tabIndex=0;
    wrap.setAttribute("role","region");
    wrap.setAttribute("aria-label",title);
    output.append(tn("h4",title),wrap);
  }
  function explore(company) {
    const cell=tn("div");
    const button=tb(company.name,()=>{
      mode.value="register";
      reset();
      query.value=company.id;
      draw();
      query.focus();
    });
    button.setAttribute("aria-label","Explore "+company.id+" "+company.name);
    button.style.whiteSpace="normal";
    button.style.maxWidth="22ch";
    cell.append(button,tn("br"),connectedLink(company.id+" ↗",company.link));
    return cell;
  }
  function profileTable(profiles) {
    if(!profiles.length) return;
    table("Matching profiles at review",["Company","Formed","Profile status","Former names and registered periods"],
      profiles.map(c=>{
        const names=tn("div");
        for(const a of c.former) names.append(tn("div",a.name+" · "+a.start+" – "+a.end));
        return [explore(c),c.formed,c.status+(c.dissolved?" "+c.dissolved:""),c.former.length?names:null];
      }));
    if(query.value.trim() && profiles.length>1)
      output.append(tn("p","Several profiles match. Use the company number to separate current and former names.","val-note"));
  }
  function names() {
    const {profiles}=UKScreen.controlLinks(register,{query:query.value});
    const previous=profiles.reduce((n,c)=>n+c.former.length,0);
    note.textContent="Search any registered name or number in the selection. A former name can reappear on another company's profile. "+
      "The date ranges follow the register. Choose a company name for its control records or its number for the source.";
    message.textContent=profiles.length+" of "+register.profiles.size+" profiles · "+previous+
      (previous===1?" former name.":" former names.");
    profileTable(profiles);
  }
  function review() {
    const {profiles,links,other}=UKScreen.controlLinks(register,
      {query:query.value,role:role.value,status:status.value,basis:basis.value});
    note.textContent="People with significant control (PSC) · corporate entries only. Choose a company name to follow its direct links. "+
      "Numbers open the register. Percentages are separate declared bands. Do not add them or infer indirect ownership. "+
      "A dash means no such entry here. Notifications and cessations are distinct from filing dates. Only selected filings have date evidence here.";
    const ceased=links.filter(r=>r.ceased).length;
    message.textContent=links.length+" of "+register.relationships.length+" corporate links · "+
      (links.length-ceased)+" active · "+ceased+" ceased · Statements and exemptions "+other.length+".";
    if(query.value.trim()) profileTable(profiles);
    if(!links.length && !other.length) {
      output.append(tn("p","No matching control records in this selection. This does not establish an absence of control."));
      return;
    }
    if(links.length) {
      table("Declared corporate links",["Controller","Filing company","PSC register","Shares","Voting rights",
        "Appoint or remove directors","Notified on","Ceased on","PSC no. as printed"],
        links.map(r=>[explore(r.controller),explore(r.subject),connectedLink(r.status+" ↗",r.link),
          r.shares,r.votes,r.board?"Right reported":null,r.notified,r.ceased,r.printed]));
      if(links.some(r=>r.printed!==r.controller.id))
        output.append(tn("p","Some PSC entries omit a leading zero. The full profile numbers and legal names were checked separately.","val-note"));
    }
    if(other.length) table("Statements and exemptions",["Company","PSC register","Register date","Reported basis"],
      other.map(r=>[explore(r.company),connectedLink(r.kind+" ↗",r.link),(r.kind==="Statement"?"Notified ":"From ")+r.date,
        r.kind==="Statement"?"Active statement · company reports no known registrable person or relevant legal entity":
          "Exempt · voting shares admitted to trading on a UK regulated market"]));
    if(profiles.length===1 && register.filings.some(f=>f.id===profiles[0].id)) {
      output.append(tb("Review filings for "+profiles[0].id,()=>{
        mode.value="filings";
        reset();
        term.value=profiles[0].id;
        draw();
        term.focus();
      }));
    }
  }
  function history() {
    note.textContent="Selected Companies House index entries through the filing day, inclusive. The gap counts calendar days "+
      "from the event described to the filing. A change of details does not specify which fields changed. "+
      "Current names, bands and statuses cannot establish the earlier position. Source pages may move or show later filings.";
    if(!cutoff.validity.valid || !cutoff.value || cutoff.value>register.reviewed) {
      message.textContent="Choose a filing day through "+register.reviewed+".";
      return;
    }
    const rows=UKScreen.controlFilings(register,cutoff.value,term.value);
    message.textContent=rows.length+(rows.length===1?" matching filing through ":" matching filings through ")+cutoff.value+".";
    if(!rows.length) return;
    const label={PSC02:"Notification",PSC05:"Change of details",PSC07:"Cessation"};
    table("Filed control events",["Filing company no.","Party as indexed","Event","Event date","Filed","Days","History index"],
      rows.map(r=>[r.id,r.party,label[r.form],r.event,r.filed,r.days,connectedLink(r.form+" ↗",r.link)]));
  }
  function draw() {
    output.replaceChildren();
    if(!panel.open) return;
    const byDate=mode.value==="filings";
    query.parentElement.hidden=byDate;
    for(const el of [role,status,basis]) el.parentElement.hidden=mode.value!=="register";
    for(const el of [term,cutoff]) el.parentElement.hidden=!byDate;
    if(byDate) history();
    else if(mode.value==="names") names();
    else review();
  }
  function reset() {
    query.value=role.value=status.value=basis.value=term.value="";
    cutoff.value=register.reviewed;
    note.textContent=message.textContent="";
    output.replaceChildren();
  }
  function clear() {mode.value="register";reset();}
  controls.append(tb("Reset control filters",()=>{reset();draw();}));
  controls.oninput=event=>{if(event.target===mode) reset();draw();};
  panel.append(credit,controls,note,message,output);
  panel.ontoggle=()=>{if(panel.open) draw(); else clear();};
  clear();
  return ()=>{panel.open=false;clear();};
}

function createUKScreen(base) {
  const panel=tn("section",undefined,"health-section");
  panel.id="uk-screen";
  const controls=tn("div",undefined,"uk-controls"), filters=tn("div",undefined,"uk-controls");
  const note=tn("p",undefined,"val-note"), summary=tn("p",undefined,"val-note"), results=tn("div");
  note.setAttribute("role","status");
  summary.setAttribute("aria-live","polite");
  function label(parent,caption,input) {
    const l=tn("label",caption);
    input.setAttribute("aria-label",caption);
    l.append(input);
    parent.append(l);
    return input;
  }
  const stamp=label(controls,"Extract date",tn("input"));
  stamp.type="date";
  stamp.max=UKScreen.registerDate(Date.now());
  const file=label(controls,"Company extract",tn("input"));
  file.type="file";
  file.accept=".csv,text/csv";
  let local={rows:[],excluded:0}, review=null, matched=[], offset=0, version=0;
  const sources=tn("div",undefined,"uk-controls"), scope=tn("p",undefined,"val-note");
  const selection=label(sources,"Company selection",tn("select"));
  selection.add(new Option("My list",""));
  const reviews=UKScreen.companyReviews(report.as_of);
  for (const date of reviews.reverse()) selection.add(new Option("Companies House · "+date,date));
  sources.hidden=!reviews.length;
  const pageSize=10;
  const query=label(filters,"Name or number",tn("input"));
  query.type="search";
  const sic=label(filters,"SIC prefix",tn("input"));
  sic.inputMode="numeric";
  sic.maxLength=5;
  const menus={};
  for (const [field,title] of [["jurisdiction","Jurisdiction"],["form","Legal form"],["status","Status"],["age","Years since formation"]]) {
    menus[field]=label(filters,title,tn("select"));
  }
  for (const [text,value] of [["All",""],["Under 2","new"],["2–4","young"],["5–9","mature"],["10 or more","older"],["Unknown","unknown"]])
    menus.age.add(new Option(text,value));
  const missing=label(filters,"Show gaps only",tn("input"));
  missing.type="checkbox";
  const prev=tb("Previous",()=>{offset-=pageSize; draw();});
  const next=tb("Next",()=>{offset+=pageSize; draw();});
  const pageText=tn("span");
  const view=label(filters,"View",tn("select"));
  view.add(new Option("Companies","companies"));
  view.add(new Option("Registry events","events"));
  const context=tn("p",undefined,"val-note");
  const pages=tn("div",undefined,"uk-controls");
  pages.append(prev,pageText,next);
  function draw() {
    results.replaceChildren();
    const counts=view.value==="events";
    const deadlines=view.value==="deadlines";
    const periods=view.value==="periods";
    const data=counts ? UKScreen.events(matched) : deadlines ?
      matched.flatMap(c=>c.deadlines.map(d=>({...d,id:c.id,name:c.name,origin:c.source})))
        .sort((a,b)=>(a.due||"9999").localeCompare(b.due||"9999") || a.id.localeCompare(b.id)) : matched;
    context.hidden=(!counts && !deadlines && !periods) || !matched.length;
    if (periods) context.textContent="Last accounts period on the profile. Filing dates require separate filing history evidence. "+
      "Unknown means this review lacks the date.";
    if (deadlines) context.textContent="As of each extract or register check. Compare dates with registry flags. Check extensions, exemptions, filing history and recent status changes directly. No legal conclusion.";
    if (counts) {
      const missingDate=matched.filter(c=>!c.formed).length;
      const undated=matched.filter(c=>c.status==="dissolved"&&!c.dissolved).length;
      context.textContent="Selected registration records only · "+missingDate+" without incorporation date · "+
        undated+" dissolved without date. Registration and dissolution alone cannot establish operations or a security delisting. "+
        "Filters use snapshot classifications. Each company counts once per event.";
    }
    prev.disabled=offset===0;
    next.disabled=offset+pageSize>=data.length;
    pages.hidden=data.length<=pageSize;
    if (!data.length) return;
    pageText.textContent=(offset+1)+"–"+Math.min(offset+pageSize,data.length)+" of "+data.length;
    if (periods) {
      results.append(terminalTable(["Company","Register","Accounts to","Filed","Filing history","Reviewed"],
        data.slice(offset,offset+pageSize).map(c=>[c.name,connectedLink(c.id+" ↗",UKScreen.officialLink(c.id)),
          c.accounts||"Unknown",c.filed||"Unknown",connectedLink("Filings ↗",UKScreen.officialLink(c.id,"filing-history")),c.asOf])));
      return;
    }
    if (deadlines) {
      results.append(terminalTable(["Company","Filing history","Source · as of","Return","Due","Register flag","Date check"],
        data.slice(offset,offset+pageSize).map(d=>[d.name,connectedLink(d.id+" ↗",base+"company/"+d.id+"/filing-history"),
          d.origin+" · "+d.stamp,d.label,d.due||"Unknown",d.source,d.state])));
      return;
    }
    const headers=counts ? ["Year","Registrations","Dissolutions"] : ["Company","Register","Form","Status","Jurisdiction","SIC","Formed","Years","Dissolved","Evidence"];
    const cells=data.slice(offset,offset+pageSize).map(c=>counts ? [c.year,c.formed,c.dissolved] : [c.name,connectedLink(c.id+" ↗",base+"company/"+c.id),
      c.form,c.status||"—",c.jurisdiction||"—",c.sic.join(", ")||"—",c.formed||"—",c.age,c.dissolved||"—",c.source+" · "+c.asOf]);
    const table=terminalTable(headers,cells);
    results.append(table);
  }
  function search() {
    const rows=review ? review.rows : local.rows, excluded=review ? review.excluded.length : local.excluded;
    const f={query:query.value.trim(),sic:sic.value.trim(),missing:missing.checked};
    for (const [key,menu] of Object.entries(menus)) f[key]=menu.value;
    const invalid=!/^\d{0,5}$/.test(f.sic);
    matched=invalid ? [] : UKScreen.filter(rows,f);
    const gap=rows.filter(UKScreen.incomplete).length;
    summary.textContent=(invalid?"Use digits for SIC. ":"")+matched.length+" of "+rows.length+
      " private companies · "+gap+" with missing fields · "+excluded+" other or unknown legal forms excluded";
    offset=0;
    draw();
  }
  function resetFilters() {
    query.value=sic.value="";
    missing.checked=false;
    view.value="companies";
    for (const menu of Object.values(menus)) menu.value="";
    search();
  }
  function update() {
    const rows=review ? review.rows : local.rows;
    selection.value=review?.date||"";
    clearList.hidden=optional.hidden=!!review;
    scope.replaceChildren();
    scope.hidden=!review;
    view.options[2]=review ? new Option("Accounts and filings","periods") : new Option("Filing deadlines","deadlines");
    if (review) {
      scope.append("Companies House · "+review.date+" · "+(rows.length+review.excluded.length)+
        " profiles reviewed. This is a dated selection. It makes no live lookup. "+
        "Jurisdiction follows the registration number. Business location may differ. "+
        rows.filter(c=>c.accounts).length+" of "+rows.length+" private companies have a last accounts period here. "+
        rows.filter(c=>c.filed).length+" have a verified filing date. Gaps include either missing date. ");
      for (const c of review.excluded)
        scope.append("Excluded ",connectedLink(c.name+" · "+c.id+" ↗",UKScreen.officialLink(c.id))," ("+c.type+"). ");
      scope.append("Contains public sector information licensed under the ",
        connectedLink("Open Government Licence v3.0","https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"),".");
    }
    for(const key of ["form","status","jurisdiction"]) {
      const values=[...new Set(rows.map(c=>c[key]||"—"))].sort();
      menus[key].replaceChildren(new Option("All",""));
      const options=document.createDocumentFragment();
      for (const value of values) options.append(new Option(value==="—"?"Unknown":value,value));
      menus[key].append(options);
    }
    filters.hidden=!rows.length;
    summary.hidden=!rows.length&&!local.excluded&&!review;
    resetFilters();
  }
  function clear() {
    version++;
    local={rows:[],excluded:0};
    review=null;
    stamp.value=file.value=note.textContent="";
    optional.open=false;
    update();
  }
  async function load() {
    if (review) return;
    const pick=file.files[0], cutoff=stamp.value, current=++version;
    if (!pick || !cutoff) { note.textContent="Select a dated company CSV and its extract date."; return; }
    try {
      if (pick.size>2*1024*1024) throw Error("Use a CSV extract up to 2 MiB.");
      const text=await pick.text();
      if (current!==version) return;
      const parsed=UKScreen.parse(text,cutoff);
      local=parsed;
      file.value="";
      note.textContent="Loaded local extract · "+cutoff+".";
      update();
    } catch(e) {
      if (current===version) note.textContent="Import failed. "+e.message+" Existing selection unchanged.";
    }
  }
  function add(profile, checked, events=false) {
    try {
      const row=UKScreen.normalize(profile,UKScreen.registerDate(checked),"Companies House");
      if (!row) throw Error("Legal form is outside the supported private company set.");
      if (local.rows.some(c=>c.id===row.id)) throw Error("Number already present in my list. No record replaced.");
      if (local.rows.length>=5000) throw Error("Selection limit reached.");
      version++;
      local.rows.push(row);
      review=null;
      note.textContent="Added "+row.name+" from Companies House to my list.";
      update();
      if(events) {view.value="events";draw();}
    } catch(e) { note.textContent=e.message; }
    panel.scrollIntoView({block:"nearest"});
  }
  file.onchange=stamp.oninput=()=>{version++; note.textContent="Load CSV replaces the current list.";};
  filters.oninput=search;
  filters.append(tb("Reset filters",resetFilters));
  const optional=tn("details");
  const clearList=tb("Clear list",clear);
  selection.onchange=()=>{
    version++;
    review=reviews.includes(selection.value) ? UKScreen.reviewedCompanies(selection.value) : null;
    file.value=note.textContent="";
    optional.open=false;
    update();
  };
  controls.append(tb("Load CSV",load),tb("CSV template",()=>terminalCSV([UKScreen.fields],"uk-company-template.csv")));
  optional.append(tn("summary","Optional UK extract"),controls);
  const find=tb("Find a register profile",()=>{
    const input=$("uk-query");
    input.focus();
    input.scrollIntoView({block:"center"});
  });
  panel.append(tn("h2","Private company screener"),
    tn("p",(reviews.length?"Choose a dated Companies House selection without a file or connection. ":"")+
      "Build your own list from connected profiles or a local extract. Up to 5,000 companies in this view only.","val-note"),
    sources,scope,find,clearList,optional,note,filters,summary,context,results,pages,
    tn("p","Years are measured at each record’s snapshot date. A dash means unavailable or not applicable. Coverage is limited to the selected records.","val-note"));
  update();
  // Public control and establishment records never enter the private list.
  const sections=document.createDocumentFragment();
  const clearControl=showUKCorporateControl(sections,report.as_of);
  const clearEstablishments=showUKEstablishments(sections,report.as_of);
  sections.append(panel);
  return {panel:sections,add,clear:()=>{clear();clearControl();clearEstablishments();}};
}
