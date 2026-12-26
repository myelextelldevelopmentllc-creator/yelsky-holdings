// Nine original UK factsheets. Verify the same release and source controls as the report.
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"), vm=require("node:vm");
const read=f=>fs.readFileSync("research/"+f,"utf8");
const common=read("global_economy.js");
const {verify,study,csv}=vm.runInNewContext(common.slice(0,common.indexOf(";(() =>"))+
  read("uk_trade.js")+"\n;({verify:reviewedUKTrade,study:ukTradeStudy,csv:ukTradeCSV})",
  {structuredClone,TextEncoder,crypto:require("node:crypto").webcrypto});
const records=JSON.parse(read("uk_trade.json"));
const asOf="2026-12-25", through=asOf+"T00:00";
const book=verify(records,asOf);
const query=(b,changes={})=>study(b,{kind:"goods",flow:"imports",through,...changes});
const row=(b,partner,options)=>query(b,{partner,...options}).rows[0];

test("the calendar day is excluded at both boundaries, including earlier clock selections",async()=>{
  const b=await book;
  const earlier=await verify([],"2026-12-21");
  assert.equal(earlier.editions.length,0);
  assert.throws(()=>query(earlier,{through:"2026-12-21T00:00"}));
  await assert.rejects(verify(records,"2026-12-21"));
  await assert.rejects(verify([],"2026-12-22"));
  const first=await verify(records,"2026-12-22");
  assert.throws(()=>query(first,{through:"2026-12-21T23:59"}));
  assert.equal(query(first,{through:"2026-12-22T00:00"}).rows.length,45);
  for(const through of ["2026-12-25T00:01","2026-12-21T23:59","2026-12-20T00:00",
    "2026-11-31T00:00","2026-03-08T02:30",null,true,"2026-12-22"]) assert.throws(()=>query(b,{through}));
  for(const options of [{category:"Cars"},{partner:"USA"},{partner:null},{flow:"net"},{kind:"all"},
    {category:"Financial"},{category:["78M - Cars"]},{flow:["imports"]}]) assert.throws(()=>query(b,options));
});

test("replaced labels, amounts, dates, terms, partner directions or service gaps withhold the packet",async()=>{
  for(const edit of [a=>a.push(a[0]),a=>a[0].published="2026-12-20",a=>a[0].basis="SA",
    a=>a[0].partners.reverse(),a=>a[0].partners[0].goods.exports.reverse(),
    a=>a[0].partners[0].source="https://example.invalid",a=>a[0].terms="https://example.invalid",
    a=>a[0].partners.at(-1).services={imports:[],exports:[]},a=>a[0].partners[2].goods.imports[0][1]=0,
    a=>a[0].partners[0].goods.imports[0][2]="million",a=>a[0].partners[7].services.exports[2][0]="Travel",
    a=>a[0].partners[0].goods.exports[1][4]="*",a=>a[0].partners[0].goods.imports[1][3]="10"]) {
    const packet=structuredClone(records);
    edit(packet);
    await assert.rejects(verify(packet,asOf));
  }
  const packet=structuredClone(records), b=await verify(packet,asOf);
  packet[0].partners[0].goods.imports[0][1]="0";
  assert.equal(row(b,"DEU").amount,"18.6");
  await assert.rejects(verify(null,asOf));
});

test("the printed bilateral shares stay on the correct side of a UK-reported flow",async()=>{
  const b=await book, imports=row(b,"DEU"), exports=row(b,"DEU",{flow:"exports"});
  assert.equal(imports.label,"78M - Cars");
  assert.equal(imports.amount,"18.6");
  assert.equal(imports.share,"24.3");
  assert.equal(imports.denominator,"UK goods imports from Germany");
  assert.equal(exports.denominator,"UK goods exports to Germany");
  assert.equal(exports.label,"71MI - Mechanical power generators (intermediate)");
  assert.equal(exports.share,"13.4");
  assert.equal(exports.changePercent,20.1);
  const vehicle=row(b,"DEU",{flow:"exports",category:imports.label});
  assert.equal(vehicle.rank,4);
  assert.equal(vehicle.share,"5.7");
  assert.equal(vehicle.changePercent,-3);
  assert.equal(row(b,"BRA",{category:"1 - Beverages & tobacco"}).rank,1);
  assert.equal(row(b,"BRA",{category:"01 - Meat & meat preparations"}).rank,2);
  assert.equal(row(b,"CHN",{category:"78M - Cars"}).changePercent,70.9);
  const travel=row(b,"ESP",{kind:"services",category:"Travel"});
  assert.equal(travel.amount,"14.7");
  assert.equal(travel.share,"64.9");
  assert.equal(travel.scale,"billion");
  assert.match(travel.source,/2026-12-21\.pdf#page=8$/);
});

test("thresholds, missing ranks and marks remain distinguishable from exact levels",async()=>{
  const b=await book;
  const gold=row(b,"CAN"), steel=row(b,"KOR",{category:"67 - Iron & steel"});
  assert.equal(gold.change,"an increase of > 100%");
  assert.equal(steel.change,"a change of less than 0.05%");
  assert.equal(gold.changePercent,null);
  assert.equal(steel.changePercent,null);
  const partial=row(b,"BRA",{kind:"services",category:"Other Business Services"});
  assert.equal(partial.label,"Other Business Services**");
  assert.equal(partial.amount,"506");
  assert.equal(partial.share,"35.0");
  assert.equal(partial.change,"*");
  assert.equal(partial.partial,true);
  assert.match(partial.status,/understated/);
  const current=row(b,"DEU",{kind:"services",category:"Intellectual property"});
  assert.equal(current.partial,false);
  assert.equal(current.changePercent,null);
  assert.match(current.status,/comparison suppressed/);
  const missing=row(b,"ARE",{kind:"services"}), unlisted=row(b,"CAN",{category:"78M - Cars"});
  assert.match(missing.status,/unavailable/);
  assert.equal(missing.listSize,undefined);
  assert.match(unlisted.status,/Outside the published top 5/);
  assert.equal(unlisted.listSize,5);
  for(const gap of [missing,unlisted]) for(const key of ["rank","amount","share","change","scale","changePercent"])
    assert.equal(gap[key],undefined);
});

test("all partner, direction, product and service selections preserve the source list and export",async()=>{
  const b=await book, issue=records[0], ids=["",...issue.partners.map(p=>p.iso)];
  const seen=new Set();
  for(const kind of ["goods","services"]) {
    const labels=new Set([""]);
    for(const p of issue.partners) for(const flow of ["imports","exports"])
      for(const [label] of p[kind][flow]??[]) labels.add(label.replaceAll("*",""));
    for(const flow of ["imports","exports"]) for(const partner of ids) for(const category of labels) {
      const result=query(b,{kind,flow,partner,category});
      const [keys,...rows]=csv(result);
      assert.equal(keys.length,new Set(keys).size);
      const targets=issue.partners.filter(p=>!partner || p.iso===partner);
      let index=0;
      for(const target of targets) {
        const table=target[kind][flow]??[];
        const selected=table.filter(([label])=>!category || category===label.replaceAll("*",""));
        if(!selected.length) selected.push(null);
        for(const source of selected) {
          const line=rows[index++];
          assert.equal(keys.length,line.length);
          const get=key=>line[keys.indexOf(key)];
          assert.equal(get("Known through ET"),through);
          assert.equal(get("Published"),issue.published);
          assert.equal(get("Partner ISO3"),target.iso);
          assert.equal(get("From"),flow==="imports"?target.partner:issue.reporter);
          assert.equal(get("To"),flow==="imports"?issue.reporter:target.partner);
          assert.equal(get("Source"),target.source+"#page="+(kind==="goods"?7:8));
          assert.equal(get("Attribution"),issue.attribution);
          assert.equal(get("Terms"),issue.terms);
          assert.equal(get("Limits"),issue.limitations);
          assert.equal(get("Source list size"),table.length||undefined);
          for(const [j,column] of ["Category as printed","GBP amount","Scale","Published share percent",
            "Change as printed"].entries()) assert.equal(get(column),source?.[j]);
          if(!source) {
            assert.ok(get("Coverage"));
            assert.equal(get("Rank"),undefined);
            continue;
          }
          assert.equal(get("Rank"),table.indexOf(source)+1);
          seen.add([kind,flow,target.iso,get("Rank")].join(" "));
          const x=source[4].match(/of (\d+\.\d)%/);
          assert.equal(get("Change percent"),x?Number(x[1])*(source[4].includes("decrease")?-1:1):null);
        }
      }
      assert.equal(rows.length,index);
    }
  }
  assert.equal(seen.size,138);
});
