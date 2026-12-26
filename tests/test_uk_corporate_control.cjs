"use strict";
const {test}=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"), vm=require("node:vm");
const src=fs.readFileSync("research/uk_screen.js","utf8");
const review="2026-12-26", base="https://find-and-update.company-information.service.gov.uk/company/";
function screen(stamp="2026-12-26T00:00:00Z") {
  class Clock extends Date { static now(){ return Date.parse(stamp); } }
  return vm.runInNewContext(src+";UKScreen",{Date:Clock,Intl});
}
const uk=screen(), source=()=>uk.corporateEvidence(review), read=()=>uk.corporateRegister(source());
const plain=x=>JSON.parse(JSON.stringify(x));
const lookup=(query,filter={})=>uk.controlLinks(read(),{query,...filter});
const pairs=x=>plain(x.links.map(r=>r.controller.id+">"+r.subject.id));

test("the London review day and report cutoff both constrain a separate public selection",()=>{
  const earlier=screen("2026-12-25T23:59:59Z");
  for(const bad of [undefined,null,[],{},false,123,"","2026-02-29","2026-12-25","20261226","2026-12-26T00:00:00Z"])
    assert.equal(uk.corporateRegister(uk.corporateEvidence(bad)),null);
  assert.equal(earlier.corporateEvidence("2027-06-01"),null);
  assert.throws(()=>earlier.corporateRegister(source()));
  assert.deepEqual(uk.corporateEvidence("2027-06-01"),source());
  const r=read();
  assert.equal(r.reviewed,review);
  assert.equal(r.profiles.size,16);
  assert.equal(r.relationships.length,16);
  assert.equal([...r.profiles.values()].flatMap(p=>p.former).length,21);
  assert.equal(r.filings.length,12);
  assert.equal(r.other.length,2);
  assert.equal(uk.reviewedCompanies(review).rows.length,9);
  assert.equal(uk.establishmentLinks(uk.establishmentEvidence(review)).length,4);
  assert.doesNotMatch(JSON.stringify(uk.reviewedCompanies(review)),/CLAREPHARM|TSFM|TESCO STORES LIMITED|BOOKER GROUP/);
  assert.doesNotMatch(JSON.stringify(source()),/officer|shareholder|birth|postal|postcode|address|number of shares|graph score|valuation|document|transaction/i);
});

test("registered directions, declared control types and status are independent of direct or indirect ownership",()=>{
  const r=read();
  assert.deepEqual(pairs(lookup("",{status:"Active"})),[
    "00445790>00243011","00243011>00519500","00243011>05145685","00519500>14263834","03920939>02940027",
    "04780729>04780736","04780734>04780736","04271548>04780736","00445790>04780729","04780729>04780734","02604354>04271548"
  ]);
  assert.deepEqual(pairs(lookup("",{status:"Ceased"})),[
    "00445790>05145685","14260962>14263834","03921152>02940027","00519500>02940027","00928555>02940027"
  ]);
  for(const x of r.relationships) {
    assert.equal(x.subject.link,base+x.subject.id);
    assert.equal(x.controller.link,base+x.controller.id);
    assert.equal(x.link,base+x.subject.id+"/persons-with-significant-control");
    assert.equal(x.status,x.ceased?"Ceased":"Active");
    assert.ok(x.shares!==null || x.votes!==null);
    assert.ok(!Object.hasOwn(x,"percentage"));
  }
  assert.deepEqual(pairs(lookup("00243011",{role:"controller"})),["00243011>00519500","00243011>05145685"]);
  assert.deepEqual(pairs(lookup("00243011",{role:"subject"})),["00445790>00243011"]);
  assert.deepEqual(pairs(lookup("05145685",{basis:"board"})),["00445790>05145685"]);
  assert.equal(lookup("05145685",{basis:"board",status:"Active"}).links.length,0);
  assert.deepEqual(plain(lookup("05145685").links.map(x=>[x.notified,x.ceased,x.shares,x.votes,x.board])),[
    ["2018-11-16",null,"≥75%","≥75%",null],["2018-03-05","2018-11-16","≥75%","≥75%",true]
  ]);
  const mobile=lookup("04780736").links;
  assert.deepEqual(plain(mobile.map(r=>[r.printed,r.controller.id,r.shares,r.votes,r.board])),[
    ["4780729","04780729",">25% to ≤50%",null,null],
    ["4780734","04780734",">25% to ≤50%",">25% to ≤50%",null],
    ["04271548","04271548",null,">25% to ≤50%",null]
  ]);
  assert.deepEqual(pairs(lookup("04780736",{basis:"votes"})),["04780734>04780736","04271548>04780736"]);
  assert.deepEqual(pairs(lookup("04780736",{basis:"shares"})),["04780729>04780736","04780734>04780736"]);
  assert.equal(lookup("02604354").links[0].printed,"2604354");
  assert.deepEqual(plain(lookup("00445790").other.map(r=>[r.kind,r.date])),[["Exemption","2018-06-18"]]);
  assert.equal(lookup("00445790",{role:"controller"}).other.length,0);
  assert.deepEqual(plain(lookup("sc018375").other.map(r=>[r.kind,r.date])),[["Statement","2017-05-10"]]);
  assert.equal(lookup("sc018375",{basis:"shares"}).other.length,0);
  assert.equal(lookup("",{basis:"Statement"}).links.length,0);
  assert.equal(lookup("",{basis:"Exemption"}).other[0].company.id,"00445790");
});

test("company numbers survive name collisions, old names and later dissolution",()=>{
  const matches=lookup("  Tesco Mobile Communications Limited  ").profiles;
  assert.deepEqual(plain(matches.map(c=>[c.id,c.name])),[
    ["04780736","TESCO MOBILE LIMITED"],["04780729","TESCO MOBILE COMMUNICATIONS LIMITED"]
  ]);
  assert.deepEqual(plain(matches[0].former.at(-1)),
    {name:matches[1].name,start:"2003-06-27",end:"2003-08-04"});
  assert.equal(lookup("Hillards").profiles[0].id,"00243011");
  assert.equal(lookup("bt wireless").profiles[0].id,"02604354");
  assert.equal(lookup("BLUEHEATH").profiles[0].id,"05145685");
  assert.equal(lookup("resource insects").profiles[0].id,"14263834");
  const old=lookup("14260962").links[0];
  assert.equal(old.controller.dissolved,"2024-12-31");
  assert.equal(old.ceased,"2023-09-26");
  assert.equal(old.notified,"2022-07-29");
  assert.deepEqual(pairs(lookup("RESOURCE INSECTS LTD",{status:"Active"})),["00519500>14263834"]);
  assert.equal(lookup("no such entity").profiles.length,0);
});

test("release-day filing search withholds unfiled changes and present-day metadata",()=>{
  const r=read(), list=(day,q)=>uk.controlFilings(r,day,q);
  for(const day of [null,"","2026-12-27","2024-02-30","2026-04-07Z",false,undefined])
    assert.throws(()=>list(day,""));
  for(const f of r.filings) {
    const before=new Date(Date.parse(f.filed)-86400000).toISOString().slice(0,10);
    assert.equal(list(before,f.id).includes(f),false);
    assert.equal(list(f.filed,f.id).includes(f),true);
    assert.ok(f.link.startsWith(base+f.id+"/filing-history"));
    assert.deepEqual(Object.keys(f).sort(),["days","event","filed","form","id","link","party"]);
  }
  assert.equal(list("2018-03-05","").length,0);
  assert.equal(list("2018-11-28","05145685").length,1);
  assert.equal(list("2018-11-28","Tesco Holdings Limited").length,0);
  assert.equal(list("2018-11-29","05145685").length,3);
  assert.equal(list("2019-06-20","02940027").length,0);
  assert.equal(lookup("02940027").links.find(r=>r.controller.id==="00519500").notified,"2018-03-29");
  assert.equal(list("2023-10-03","psc05").length,0);
  assert.equal(list("2023-10-04","PSC05")[0].days,8);
  const prior=list("2026-03-05","02940027");
  assert.equal(prior.length,3);
  assert.doesNotMatch(JSON.stringify(prior),/Modern Pharma|2024-04-12|2026-03|active|≥|≤|CESSATION|03920939|reviewed/);
  assert.equal(list("2026-03-05","modern pharma").length,0);
  const changes=list("2026-03-06","02940027").slice(0,2);
  assert.deepEqual(plain(changes.map(f=>[f.party,f.form,f.event,f.days])),[
    ["Modern Pharma Limited","PSC02","2024-04-12",693],
    ["Westbourne Pharmacy Limited","PSC07","2024-04-12",693]
  ]);
  assert.equal(list("2026-04-06","modern pharma").length,1);
  assert.equal(list("2026-04-07","modern pharma")[0].days,19);
  assert.equal(list(review,"TSFM LIMITED").length,0);
  assert.equal(list(review,"04780736").length,0);
  assert.equal(list(review,"Tesco Stores Limited").length,3);
});

test("fail closed for identity, alias, chronology, unsupported claim and source conflicts",()=>{
  for(const change of [
    x=>x.reviewed="2026-12-25",x=>x.profiles.push(x.profiles[0]),x=>x.profiles[0][0]="../00000",
    x=>x.profiles[0][3]="Dissolved",x=>x.profiles[5][4]="2023-09-25",
    x=>x.names[0][2]="1947-11-26",x=>x.names[0][3]="1981-12-15",x=>x.names.push(x.names[0]),
    x=>x.names[2][3]="2026-12-27",x=>x.names[1][0]="00445791",x=>x.names[1][1]="",
    x=>x.declarations[0][1]="0044579",x=>x.declarations[0][1]="445790",x=>x.declarations[0][1]="00243011",
    x=>x.declarations[0][2]="Tesco Stores Limited",x=>x.declarations[0][4]="2016-02-30",
    x=>x.declarations[2][4]="2018-11-15",x=>x.declarations[3][5]=null,x=>x.declarations[3][5]="2018-03-04",
    x=>x.declarations[5][3]="Active",x=>x.declarations[10][1]="4780736",x=>x.declarations[10][1]="4780734",
    x=>x.declarations[0][6]="100%",x=>x.declarations[1][7]="51%",x=>x.declarations[2][8]=false,
    x=>x.declarations[10][6]=null,x=>x.declarations.push(x.declarations[0]),
    x=>x.other[0][0]="00519500",x=>x.other[1][1]="Exemption",x=>x.other[0][2]="2027-01-01",
    x=>x.filings[0][2]="PSC01",x=>x.filings[0][3]="2018-03-07",x=>x.filings[2][1]="Tesco Plc",
    x=>x.filings[4][0]="00519500",x=>x.filings[1][4]="2027-11-06",x=>x.filings[6][5]="evil",
    x=>x.filings.push(x.filings[0])
  ]) {
    const x=source();change(x);
    assert.throws(()=>uk.corporateRegister(x),String(change));
  }
  const x=source();
  x.names.reverse();x.profiles.reverse();x.filings.reverse();x.declarations.reverse();
  x.declarations[0].push("EXCLUDED");x.profiles[0].push(null,"EXCLUDED");
  const reread=uk.corporateRegister(x);
  assert.doesNotMatch(JSON.stringify([...reread.relationships,...reread.profiles.values()]),/EXCLUDED/);
  assert.deepEqual(plain(reread.filings),plain(read().filings));
  assert.equal(reread.profiles.get("05145685").former.at(-1).name,"BOOKER GROUP PLC");
});

test("all filing dates, declared sources and search intersections remain reproducible",()=>{
  const raw=source(), registry=read();
  const dates=[
    ["2018-03-06",1],["2018-11-29",2],["2021-03-03",3],["2023-09-28",2],
    ["2023-10-04",1],["2026-03-06",2],["2026-04-07",1]
  ];
  for(let t=Date.parse("2018-03-01");t<=Date.parse(review);t+=86400000) {
    const day=new Date(t).toISOString().slice(0,10);
    const rows=uk.controlFilings(registry,day);
    assert.equal(rows.length,dates.reduce((n,[date,count])=>n+(day>=date?count:0),0),day);
    assert.ok(rows.every(r=>r.filed<=day));
  }
  const sources=new Set([...registry.profiles.values(),...registry.relationships,...registry.other,
    ...registry.filings].map(r=>r.link));
  const doc=fs.readFileSync("docs/UK_CORPORATE_CONTROL.md","utf8");
  assert.equal(sources.size,32);
  for(const link of sources) assert.ok(doc.includes("("+link+")"),link);
  const terms=new Set(["","other",...raw.profiles.flatMap(r=>r.slice(0,2)),...raw.names.map(r=>r[1]),
    ...raw.declarations.map(r=>r[1])]);
  for(const query of terms) for(const status of ["","Active","Ceased"])
    for(const role of ["","controller","subject"]) for(const basis of ["","shares","votes","board","Statement","Exemption"]) {
      const hits=new Set(raw.profiles.filter(([id,name])=>id.includes(query)||name.includes(query)||
        raw.names.some(([number,alias])=>number===id && alias.includes(query))).map(([id])=>id));
      const expected=raw.declarations.filter(([subject,printed,,state,,,shares,votes,board])=>{
        const controller=printed.length===7?"0"+printed:printed;
        const endpoints=role==="controller"?[controller]:role==="subject"?[subject]:[controller,subject];
        return endpoints.some(id=>hits.has(id)) && (!status||status===state) && (!basis||{shares,votes,board}[basis]);
      });
      const rows=uk.controlLinks(registry,{query,role,status,basis});
      assert.equal(rows.links.length,expected.length);
      assert.equal(rows.other.length,raw.other.filter(([id,kind])=>hits.has(id) && !status &&
        role!=="controller" && (!basis || basis===kind)).length);
    }
});
