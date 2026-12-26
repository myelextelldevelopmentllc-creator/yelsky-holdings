// Exercise the actual public report packets. Never query a provider.
const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),{execFileSync}=require("node:child_process");
const js=fs.readFileSync("research/global_economy.js","utf8");
const {verify,editions,study,csv}=vm.runInNewContext(js.slice(0,js.indexOf(";(() =>"))+
  js.slice(js.indexOf("function censusGoodsRows("),js.indexOf("function appendCensusGoodsRelease("))+
  ";({verify:reviewedTradeNetwork,editions:tradeNetworkEditions,study:tradeNetworkStudy,csv:tradeNetworkCSV})",
  {structuredClone,TextEncoder,crypto:require("node:crypto").webcrypto});
const asOf="2026-12-25",through=asOf+"T00:00";
const motor=JSON.parse(execFileSync("python3",["-B","-c",
  "import json;from research.motor_trade import published_motor_trade;print(json.dumps(published_motor_trade('"+asOf+"')))"],
  {encoding:"utf8"}));
const goods=JSON.parse(fs.readFileSync("research/census_goods_202610.json","utf8"));
const service=JSON.parse(fs.readFileSync("research/service_releases.json","utf8"));
const raw={goods,motor,service},book=verify(raw,asOf);
const latest={through,kind:"goods",published:"2026-12-08T08:30-05:00",period:"2026-10",
  product:"All goods",flow:"imports"};
const vehicles={...latest,kind:"motor",product:"All vehicles and parts"};
const annual={...latest,kind:"service",published:"2019-10-15",period:"2018",product:"Total services"};
const first=(b,base,query,overrides={})=>study(b,{...base,query,...overrides}).rows[0];

test("edition availability uses Eastern embargoes, the calendar report gate and the day-only delay",async()=>{
  const b=await book;
  assert.equal(b.withheld.length,0);
  assert.equal(editions(b,through).length,12);
  assert.equal(editions(b,"2019-10-15T23:59").length,0);
  assert.equal(editions(b,"2019-10-16T00:00").length,1);
  const debut=await verify({service:service.slice(0,1)},"2019-10-16");
  assert.equal(first(debut,annual,"Ireland",{through:"2019-10-16T00:00"}).value,19042);
  for(const [i,r] of motor.editions.entries()) {
    const day=r.published.slice(0,10);
    assert.equal(editions(b,day+"T08:29").length,i+1);
    assert.equal(editions(b,day+"T08:30").length,i+2+(i===9?1:0));
    assert.throws(()=>study(b,{...vehicles,published:r.published,period:r.month,through:day+"T08:29"}));
  }
  const boundary=await verify({...raw,service:service.slice(0,-1)},"2026-12-08");
  assert.equal(editions(boundary,"2026-12-08T00:00").length,10);
  assert.throws(()=>study(b,{...latest,period:"2025-10",through:"2026-12-08T08:29"}));
  for(const t of ["",null,asOf+"T00:01","2026-03-08T02:01","2026-04-31T07:30","2026-01-01T12:60"])
    assert.throws(()=>editions(b,t));
  for(const invalid of [{period:"2026 Q3"},{product:"Total services"},{flow:"balance"},
    {published:"2025-12-08"},{kind:"private"},{kind:"service"},{query:0},{query:"a".repeat(121)}])
    assert.throws(()=>study(b,{...latest,...invalid}));
  await assert.rejects(verify(raw,"2026-02-29"));
});

test("fail closed per source, retaining independently verified families and an isolated snapshot",async()=>{
  for(const [key,edit] of [
    ["goods",r=>r.tables["2026"][38][5]+=1],["goods",r=>r.tables["2025"][9][0]="Replacement"],
    ["goods",r=>r.time="12:30 UTC"],["goods",r=>r.source="https://example.invalid/"],
    ["motor",r=>r.editions[6].published="2026-08-30T08:30-04:00"],
    ["motor",r=>r.partners.MEX="Canada"],["service",r=>r[0].tables[0].rows[4].exports[1]=99],
    ["service",r=>r[0].tables[3].pages.reverse()]
  ]) {
    const altered=structuredClone(raw);
    edit(altered[key]);
    const b=await verify(altered,asOf);
    assert.equal(b.withheld.length,1,key);
    assert.equal(editions(b,through).some(e=>e.kind===key),false);
    assert.equal(new Set(editions(b,through).map(r=>r.kind)).size,2);
  }
  const copy=structuredClone(raw),b=await verify(copy,asOf);
  copy.goods.tables["2026"][0][2]=0;
  assert.equal(study(b,latest).oppositeWorld,227158.9);
  assert.equal(editions(await verify({},asOf),through).length,0);
});

test("partners and reverse directions keep their original World bases even after a filter",async()=>{
  const b=await book,s=study(b,{...latest,query:" CANADA "}),r=s.rows[0];
  assert.equal(s.rows.length,1);
  assert.equal(s.totalRows,233);
  assert.equal(r.from,"Canada");
  assert.equal(r.to,"United States");
  assert.equal(r.reverse.to,"Canada");
  assert.equal(r.value,35045.7);
  assert.equal(r.reverse.value,30149.6);
  assert.equal(s.world,387158.9);
  assert.equal(s.oppositeWorld,227158.9);
  assert.equal(r.weight,35045700/3871589);
  assert.equal(r.reverse.weight,30149600/2271589);
  const old=first(b,latest,"Taiwan",{period:"2025 YTD 10"});
  assert.equal(old.value,156463.4);
  assert.match(old.source,/#page=63$/);
  const ytd=study(b,{...latest,period:"2026 YTD 10"});
  assert.equal(ytd.start,"2026-01-01");
  assert.equal(ytd.world,3156230.9);
  assert.notEqual(ytd.rows.reduce((n,row)=>n+(row.value||0),0),ytd.world);
  const mexico=first(b,vehicles,"MEX");
  assert.equal(mexico.weight,100*13678/35257);
  assert.equal(mexico.reverse.value,3702);
  assert.match(mexico.source,/trad1026.pdf#page=38$/);
  const austria=first(b,vehicles,"Austria");
  assert.equal(austria.reverse,null);
  const prior=study(b,{...vehicles,published:motor.editions[0].published,period:"2025-12"});
  assert.equal(prior.start,"2025-12-01");assert.equal(prior.end,"2025-12-31");
  assert.throws(()=>study(b,{...vehicles,published:motor.editions[0].published,period:"2026 YTD 01"}));
  const travel=first(b,annual,"Ireland",{product:"Travel (all purposes)"});
  assert.equal(travel.value,2759);
  assert.equal(travel.reverse.value,1845);
  assert.equal(travel.line,17);
  assert.match(travel.source,/#page=28$/);
  assert.equal(study(b,{...annual,query:"CAFTA-DR"}).rows.length,0);
});

test("preserve printed marks, exact zeros and gaps without inventing paths",async()=>{
  const b=await book,repair={...annual,period:"2016",product:"Maintenance and repair services n.i.e."};
  for(const [r,mark] of [[first(b,latest,"Christmas Island"),"(-)"],
    [first(b,vehicles,"Russia",{flow:"exports"}),"(-)"],[first(b,annual,"Cyprus",{period:"2016"}),"(D)"],
    [first(b,repair,"Bulgaria"),"(*)"]]) {
    assert.equal(r.mark,mark);assert.equal(r.value,null);assert.equal(r.weight,null);
  }
  const zero=first(b,repair,"Cyprus");
  assert.equal(zero.value,0);assert.equal(zero.weight,0);
  assert.equal(zero.mark,"");assert.equal(zero.confidence,"Reported zero");
  const [keys,r]=csv(study(b,{...vehicles,query:"Austria"}));
  assert.equal(r[keys.indexOf("Opposite confidence")],"Outside named list");
  assert.equal(r[keys.indexOf("Opposite weight percent")],undefined);
});

test("reconcile all directed amounts, denominators and CSVs against the actual archived operands",async()=>{
  const b=await book;
  let studies=0,records=0;
  for(const e of editions(b,through)) for(const [pi,period] of e.periods.entries())
    for(const [group,product] of e.products.entries()) for(const flow of ["imports","exports"]) {
      const s=study(b,{...e,period,product,flow,through}), [header,...lines]=csv(s);
      assert.equal(header.length,new Set(header).size);
      assert.equal(lines.length,s.rows.length);
      const outbound=flow==="exports";
      let world,expected;
      if(e.kind==="goods") {
        const [total,...named]=goods.tables[period.slice(0,4)];
        const k=(period.includes("YTD")?6:2)+(outbound?0:1);
        world=total[k];
        expected=new Map(named.map(r=>[r[0],r[k]]));
      } else if(e.kind==="motor") {
        const issue=motor.editions.find(r=>r.published===e.published);
        const k=group*(issue.month==="2026-01"?2:3)+pi;
        world=issue[flow].World[k];
        expected=new Map(Object.entries(issue[flow]).filter(([c])=>motor.partners[c])
          .map(([c,v])=>[motor.partners[c],v[k]]));
      } else {
        const t=service[0].tables.find(r=>r.product===product),k=t.periods.indexOf(period);
        world=t.rows[0][flow][k];
        expected=new Map(t.rows.slice(1).map(r=>[r.name,r[flow][k]]));
      }
      assert.equal(s.world,world);
      assert.equal(s.rows.length,expected.size);
      for(const [i,r] of s.rows.entries()) {
        const row=Object.fromEntries(header.map((k,j)=>[k,lines[i][j]]));
        const value=expected.get(r.name);
        assert.equal(expected.delete(r.name),true);
        assert.equal(row.From,outbound?"United States":r.name);
        assert.equal(row.To,outbound?r.name:"United States");
        assert.equal(row.World,world);
        assert.equal(row.Partner,r.name);
        assert.equal(row.Product,product);assert.equal(row.Period,period);
        assert.equal(row.Published,e.published);
        assert.equal(row["Value source"],r.source);
        assert.equal(row["World source"],s.worldSource);
        assert.equal(row["Opposite value"],r.reverse?.value);
        assert.equal(row["Opposite world"],s.oppositeWorld);
        if(typeof value==="number") {
          assert.equal(row.Value,value);
          assert.ok(Math.abs(row["Weight percent"]-100*value/world)<1e-11);
          assert.equal(row["Source mark"],"");
        } else {
          assert.equal(row.Value,null);assert.equal(row["Weight percent"],null);
          assert.equal(row["Source mark"],value??"(-)");
        }
        records++;
      }
      studies++;
    }
  assert.equal(studies,300);assert.equal(records,10360);
});
