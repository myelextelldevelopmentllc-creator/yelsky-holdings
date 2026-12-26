// Real MOF releases and the matching US Census edition already in this repository.
const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const js=fs.readFileSync("research/global_economy.js","utf8");
const {verify,issues,study,csv,bounds}=vm.runInNewContext(js.slice(0,js.indexOf(";(() =>"))+
  js.slice(js.indexOf("function censusGoodsRows("),js.indexOf("function appendCensusGoodsRelease("))+
  ";({verify:reviewedTaiwanTrade,issues:taiwanTradeIssues,study:taiwanTradeStudy,csv:taiwanTradeCSV,bounds:taiwanConcentration})",
  {structuredClone,TextEncoder,crypto:require("node:crypto").webcrypto});
const raw=JSON.parse(fs.readFileSync("research/taiwan_trade.json","utf8"));
const us=JSON.parse(fs.readFileSync("research/census_goods_202610.json","utf8"));
const asOf="2026-12-25",through=asOf+"T00:00",ready=verify(raw,asOf,us);
const march={through,published:"2026-04-16",flow:"exports",product:"All goods",period:"2026-03"};
const october={...march,published:"2026-11-09T16:00+08:00",period:"2026-10"};
const november={...march,published:"2026-12-09T16:00+08:00",period:"2026-11"};
const first=(b,s,query,other={})=>study(b,{...s,...other,query}).rows[0];

test("calendar exclusion, Taipei clock conversion and cross-border eligibility",async()=>{
  const b=await ready;
  for(const [t,count] of [["2026-04-10T03:00",0],["2026-04-16T23:59",0],["2026-04-17T00:00",1],
    ["2026-11-09T02:59",1],["2026-11-09T03:00",2],["2026-12-09T02:59",2],["2026-12-09T03:00",3]])
    assert.equal(issues(b,t).length,count);
  for(const [i,r] of raw.entries()) {
    const cutoff=r.published.slice(0,10);
    assert.equal((await verify(raw.slice(0,i),cutoff)).editions.length,i);
    await assert.rejects(verify(raw.slice(0,i+1),cutoff));
  }
  assert.throws(()=>study(b,{...march,through:"2026-04-16T23:59"}));
  assert.throws(()=>study(b,{...november,through:"2026-12-09T02:59"}));
  for(const invalid of [{period:"2026 YTD 04"},{flow:"net"},{published:"2026-04-10"},{query:1},
    {query:"a".repeat(121)},{through:"2026-03-08T02:30"},{through:"2026-12-25T00:01"},
    {product:"Memories"},{through:"2026-11-31T00:00"}]) assert.throws(()=>study(b,{...march,...invalid}));
  assert.throws(()=>study(b,{...november,product:"Electronic integrated circuits"}));
});

test("a switched label, changed right, missing country, date or amount withholds the MOF packet",async()=>{
  for(const edit of [b=>b.pop(),b=>b.reverse(),b=>b[0].published="2026-04-10",
    b=>b[1].published="2026-11-09T08:00+08:00",b=>b[2].license="CC0",
    b=>b[0].exports.products[4].values[0][5]=0,b=>b[0].exports.products[1].page=9,
    b=>b[0].imports.products.at(-1).partners.reverse(),b=>b[2].exports.products[0].shareTenths[0][1]++,
    b=>b[0].imports.partners.pop(),b=>b[0].imports.control="https://example.invalid",
    b=>b[1].unit="USD thousands",b=>b[0].exports.chinese[4]="美國"]) {
    const altered=structuredClone(raw);edit(altered);await assert.rejects(verify(altered,asOf,us));
  }
  const copy=structuredClone(raw),original=await verify(copy,asOf,us);
  copy[0].exports.products[0].values[0][0]=0;
  assert.equal(study(original,march).total,80182500);
  await assert.rejects(verify(null,asOf));
});

test("the final import page binds its own four changed labels",async()=>{
  const b=await ready,settings={...march,flow:"imports",product:"Aircraft and parts of headings 8801–8802"};
  const india=first(b,settings,"印度"),uk=first(b,settings,"United Kingdom");
  assert.equal(india.name,"India");assert.equal(india.value,876);assert.equal(uk.value,5522);
  assert.equal(first(b,settings,"Belgium").value,899);
  const png=first(b,settings,"Papua");
  assert.equal(png.original,"巴布亞新幾內亞");assert.equal(png.mark,"－");
  assert.equal(png.weight,null);assert.equal(png.value,null);
  assert.equal(first(b,{...march,flow:"imports"},"Vietnam").name,"Vietnam");
  assert.equal(first(b,march,"Viet Nam").name,"Viet Nam");
});

test("concentration bounds distinguish the residual, printed areas and arithmetic remainder",async()=>{
  const b=await ready,options={...march,product:"Electronic integrated circuits"};
  const s=study(b,{...options,query:"Japan"}),c=s.stats;
  assert.equal(s.rows.length,1);assert.equal(s.total,23991136);
  assert.equal(c.count,40);assert.equal(c.stated,35);assert.equal(c.unassigned,131253);
  assert.equal(s.residual.value,131253);assert.equal(c.lower,1609);assert.equal(c.upper,1610);
  assert.equal(c.namedHHI.toFixed(2),"1609.61");
  const imp=study(b,{...options,flow:"imports"});
  assert.equal(imp.stats.lower,1970);assert.equal(imp.stats.upper,2186);
  assert.equal(imp.total,17627350);assert.equal(imp.residual.value,2582065);
  const summary=study(b,november);
  assert.equal(summary.stats.count,3);assert.equal(summary.stats.sum,41330);assert.equal(summary.total,92732);
  assert.equal(summary.residual,undefined);
  assert.equal(summary.stats.lower,1307);assert.equal(summary.stats.upper,4381);
  const group=first(b,november,"Mainland");
  assert.equal(group.role,"Group");assert.equal(group.from,"");assert.equal(group.to,"");
  assert.equal(group.value,19906);assert.equal(group.reported,21.5);
  assert.throws(()=>bounds([],100));
  assert.throws(()=>bounds([{value:100}],0));
  assert.throws(()=>bounds([{value:100}],90));
});

test("only October's two matched directions compare with a public US edition",async()=>{
  const b=await ready;
  for(const selection of [march,november,{...october,through:"2026-12-08T08:29"}]) {
    const s=study(b,selection);
    assert.ok(s.rows.every(r=>!r.mirror));
    assert.doesNotMatch(JSON.stringify(csv(s)),/census.gov|CB 26-196/);
  }
  for(const [flow,period,value,usValue,gap] of [
    ["exports","2026-10",32933,33103.9,-170.9],["imports","2026-10",5358,6208.8,850.8],
    ["exports","2026 YTD 10",240708,248435.9,-7727.9],["imports","2026 YTD 10",49746,50420.3,674.3]]) {
    const s=study(b,{...october,flow,period,through:"2026-12-08T08:30"});
    const rows=s.rows.filter(r=>r.mirror);
    assert.equal(rows.length,1);assert.equal(rows[0].name,"U.S.A.");
    assert.equal(rows[0].value,value);assert.equal(rows[0].mirror.value,usValue);
    assert.equal(rows[0].mirror.gap,gap);assert.match(rows[0].mirror.source,/ft900_2610.pdf#page=58$/);
  }
  const badUS=structuredClone(us);badUS.tables["2026"][1][0]="Replacement";
  for(const packet of [badUS,undefined]) {
    const r=first(await verify(raw,asOf,packet),october,"U.S.A.");
    assert.equal(r.value,32933);assert.equal(r.mirror,null);
  }
});

test("every reported column, partner, release link, denominator, share and scope reaches CSV",async()=>{
  const b=await ready;
  let studies=0,count=0,missing=0,reported=0;
  for(const r of raw) for(const flow of ["imports","exports"]) for(const p of r[flow].products)
    for(const [i,period] of r.periods.entries()) {
      const s=study(b,{through,published:r.published,flow,product:p.name,period});
      const [keys,...body]=csv(s);
      assert.equal(keys.length,new Set(keys).size);
      const names=p.partners||r[flow].partners;
      assert.equal(body.length,names.length);
      for(const [j,line] of body.entries()) {
        assert.equal(line.length,keys.length);
        const row=Object.fromEntries(keys.map((key,index)=>[key,line[index]]));
        const v=p.values[i][j],t=p.values[i][0];
        assert.equal(row.Geography,names[j]);assert.equal(row.Published,r.published);
        assert.equal(row.Product,p.name);assert.equal(row.Period,period);assert.equal(row.Flow,flow);
        assert.equal(row.Reporter,"Taiwan");assert.equal(row.Unit,r.unit);
        assert.equal(row["Taiwan total"],t);assert.equal(row.License,"OGDL-Taiwan-1.0");
        assert.equal(row["License URL"],"https://data.gov.tw/license");
        assert.equal(row["Total source"],r[flow].control+"#page="+p.totalPage);
        assert.equal(row["Value source"],r[flow].pdf+"#page="+(!s.detail && j===0?1:p.page));
        if(row.Role==="Country or territory") {
          assert.equal(row.From,flow==="exports"?"Taiwan":names[j]);
          assert.equal(row.To,flow==="exports"?names[j]:"Taiwan");
        } else {assert.equal(row.From,"");assert.equal(row.To,"");}
        if(typeof v==="number") {
          assert.equal(row.Value,v);assert.equal(row["Weight percent"],100*v/t);
        } else {
          assert.equal(row.Value,null);assert.equal(row.Mark,"－");assert.equal(row["Weight percent"],null);missing++;
        }
        if(p.shareTenths && j) {
          assert.equal(row["Published share percent"],p.shareTenths[i][j]/10);reported++;
        }
        count++;
      }
      studies++;
    }
  assert.equal(studies,218);assert.equal(count,8880);assert.equal(missing,3190);assert.equal(reported,52);
});
