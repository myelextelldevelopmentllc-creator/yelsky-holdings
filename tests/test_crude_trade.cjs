const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const js=fs.readFileSync("research/global_economy.js","utf8");
const {verify,study,csv}=vm.runInNewContext(js.slice(0,js.indexOf(";(() =>"))+
  ";({verify:reviewedCrudeTrade,study:crudeImportStudy,csv:crudeImportCSV})",
  {structuredClone,TextEncoder,crypto:require("node:crypto").webcrypto});
const archive=JSON.parse(fs.readFileSync("research/crude_trade.json","utf8"));
const asOf="2026-12-25",through=asOf+"T00:00",verified=verify(archive,asOf);
const latest={asOf,through,published:"2026-12-08T08:30-05:00",period:"2026-10",measure:"barrels"};

test("calendar cutoff and precise embargo apply to whole editions including previous months",async()=>{
  const book=await verified;
  assert.equal(book.length,10);
  for(const [i,r] of book.entries()) {
    const day=r.published.slice(0,10);
    assert.equal((await verify(archive.slice(0,i),day)).length,i);
    await assert.rejects(verify(archive.slice(0,i+1),day));
    const s={...latest,published:r.published,period:r.periods[1]};
    assert.throws(()=>study(book,{...s,through:day+"T08:29"}));
    assert.equal(study(book,{...s,through:day+"T08:30"}).source,r.source);
    assert.throws(()=>study(book,{...s,asOf:day,through:day+"T00:00"}));
  }
  assert.equal(study(book,{...latest,period:"2025-12",published:book[0].published}).start,"2025-12-01");
  assert.equal(study(book,{...latest,period:"2026 YTD 10"}).end,"2026-10-31");
  assert.equal(study(book,{...latest,period:"2026 YTD 10"}).start,"2026-01-01");
  for(const fields of [{period:"2026-08"},{published:"2026-12-08"},{through:"2026-12-25T00:01"},
    {through:"2026-03-08T02:30"},{through:"2026-11-31T00:01"},{measure:"price"},
    {query:null},{query:"a".repeat(121)},{role:"Private"},{asOf:"2026-12-35"}])
    assert.throws(()=>study(book,{...latest,...fields}));
});

test("verified receipts bind source, column scale, hierarchy, issue, order and every mark",async()=>{
  for(const change of [
    b=>b.reverse(),b=>b.pop(),b=>b[5]=b[4],
    b=>b[0].published="2026-03-12T08:00-04:00",b=>b[0].source="https://example.invalid",
    b=>b[2].rows[1].role="Country",b=>b[7].rows[3].area="Asia",b=>b[3].rows[15].name="Canada",
    b=>b[1].rows[5].barrels[0]=0,b=>b[9].rows[0].customs.reverse(),b=>b[8].periods.reverse(),
    b=>b[3].rows[0].cif[0]++,b=>b[2].rows[8].customs[1]*=1000
  ]) {
    const altered=structuredClone(archive);change(altered);
    await assert.rejects(verify(altered,asOf));
  }
  const copy=structuredClone(archive),book=await verify(copy,asOf);
  copy[9].rows[2].barrels[0]=0;
  assert.equal(study(book,{...latest,query:"Canada"}).rows[0].value,116419);
  await assert.rejects(verify(null,asOf));await assert.rejects(verify(archive,"2026-02-29"));
});

test("world totals and quantified coverage do not depend on filtering, amounts, areas or residuals",async()=>{
  const book=await verified;
  const query="Canada";
  for(const [measure,value,total,sum] of [["barrels",116419,180254,172056],
    ["customs",9396646,15546211,14628145],["cif",9806010,16177193,15228261]]) {
    const s=study(book,{...latest,measure,query});
    assert.equal(s.rows.length,1);assert.equal(s.rows[0].value,value);
    assert.equal(s.active.total,total);assert.equal(s.active.sum,sum);
    assert.equal(s.rows[0].weight,100*value/total);
    assert.equal(s.active.named,20);assert.equal(s.active.quantified,14);
    assert.equal(s.active.share,100*sum/total);
  }
  const areas=study(book,{...latest,role:"Area"});
  assert.equal(areas.rows.length,5);
  assert.ok(areas.rows.every(r=>!r.from && !r.to));
  const other=study(book,{...latest,role:"Residual",query:"other"});
  assert.equal(other.rows.length,5);
  assert.equal(other.rows.filter(r=>r.name==="Other").length,4);
  assert.equal(new Set(other.rows.map(r=>r.area)).size,5);
  assert.equal(study(book,{...latest,role:"Country",query:"Asia"}).rows.length,4);
  const marked=study(book,{...latest,query:"Iraq"}).rows[0];
  assert.equal(marked.value,null);assert.equal(marked.weight,null);
  assert.equal(study(book,{...latest,period:"2026-09",query:"Iraq"}).rows[0].value,354);
  assert.equal(study(book,{...latest,query:"Private"}).rows.length,0);
});

test("all 87 views preserve all three printed measures and coverage on each CSV row",async()=>{
  const book=await verified;
  let views=0,lines=0;
  const names=[["barrels","Quantity","thousand barrels"],["customs","Customs value","USD thousands"],
    ["cif","CIF value","USD thousands"]];
  for(const issue of archive) for(const [index,period] of issue.periods.entries())
    for(const [measure,title] of names) {
      const s=study(book,{...latest,period,published:issue.published,measure});
      const [header,...body]=csv(s);
      assert.equal(header.length,new Set(header).size);
      assert.equal(body.length,31);
      for(const [j,line] of body.entries()) {
        assert.equal(line.length,header.length);
        const r=Object.fromEntries(header.map((k,i)=>[k,line[i]])), original=issue.rows[j];
        assert.equal(r.Row,original.name);assert.equal(r.Role,original.role);assert.equal(r.Area,original.area);
        assert.equal(r.Source,issue.source);assert.equal(r.Published,issue.published);
        assert.equal(r.Period,period);assert.equal(r["Chart measure"],title);
        assert.equal(r.From,r.Role==="Country"?r.Row:"");assert.equal(r.To,r.Role==="Country"?"United States":"");
        for(const [key,label,unit] of names) {
          const v=original[key][index], t=issue.rows[0][key][index];
          const m=k=>r[label+" · "+k];
          assert.equal(m("Unit"),unit);assert.equal(m("US total"),t);
          assert.equal(m("Value"),v==="(-)"?null:v);
          assert.equal(m("Mark"),v==="(-)"?v:"");
          assert.equal(m("Weight percent"),v==="(-)"?null:100*v/t);
          const set=issue.rows.filter(row=>row.role==="Country" && row[key][index]!=="(-)");
          const sum=set.reduce((n,row)=>n+row[key][index],0);
          assert.equal(m("Named countries"),20);assert.equal(m("Quantified countries"),set.length);
          assert.equal(m("Named sum"),sum);assert.equal(m("Named coverage percent"),100*sum/t);
        }
        lines++;
      }
      views++;
    }
  assert.equal(views,87);assert.equal(lines,2697);
});
