// Source reference from the 32 rows of each original BLS Table 1–6.
// Offline digests use the published columns documented in LABOR_VINTAGES.md.
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"), vm=require("node:vm"), {createHash}=require("node:crypto");
const {archive,series,seriesCSV,compareCSV,places,groups,measures}=vm.runInNewContext(
  ["economic_accounts","release_analysis"].map(m=>fs.readFileSync("research/"+m+".js","utf8")).join("\n")+
  ";({archive:publishedLaborReleases,series:laborSeries,seriesCSV:laborSeriesCSV,compareCSV:laborRegionsCSV,"+
  "places:laborRegions,groups:laborGroups,measures:laborMeasures})");
const receipts=[
  ["2026-03-13","161079cf5c2b20cc26b0b580989f2209bc2b9e12c27a090609ebb34890f174ed"],
  ["2026-03-31","dbfb03c2319881a0c72a26f6a28f4c9e0de9d998e8d50595822b2159cc2955e1"],
  ["2026-05-05","c937e5417b1d4c992a1bb8df9d3c0ead97a68080b12d41ee86b6c15908d6c098"],
  ["2026-06-02","5fb92148cc820c110c5560068b288e62b022486dc04e7c8caaab04cb2bd9f76d"],
  ["2026-06-30","9e3f770eeb85bcf43cde2cf9b820218debc9978a60e503daa48639215e720943"],
  ["2026-08-04","8f75dc51cf6e9e2fa0a9e3db178713e5d95762ddec5c8ae9fd416097d4394ee3"],
  ["2026-09-01","5efe29070cd0576679fd583884b734f60222f72a8ba249b4ab42f7aad71a2e06"],
  ["2026-09-29","e14168276ed3468b5ef50ee49635320713b63524c639c0c4fcfd126acce4634a"],
  ["2026-11-03","1bc4c40c1b03c1f2ceb12a0868a7342426b2f8322307181d146db95f7c5aa949"],
  ["2026-12-01","0926286aeef0254519aed7a2c6e24b89edb381ba34deb1892990191d5b2bbe48"],
];
const nat="United States", total="Total nonfarm", latest="2026-12-25";
const scopes=[...groups.map(g=>[nat,g]),...places.slice(1).map(p=>[p,total])];
const observations=scopes.map(([area,g])=>archive(g,latest,"23:59",area));
const read=([keys,...body])=>body.map(row=>{
  assert.equal(row.length,keys.length);
  assert.equal(new Set(keys).size,keys.length);
  return Object.fromEntries(keys.map((k,i)=>[k,row[i]]));
});
test("all 3,648 published level and rate pairs retain their labels, order, release dates and grouping",()=>{
  assert.equal(groups.length,28);
  assert.equal(places.length,5);
  assert.equal(new Set(groups).size,28);
  const items=new Map(receipts.map(([day])=>[day,[]]));
  let pairs=0;
  for(const [i,book] of observations.entries()) {
    const [region,group]=scopes[i];
    assert.equal(book.historyView.rows.length,114);
    const csv=read(book.csv(book.historyView.rows));
    for(const [index,r] of book.historyView.rows.entries()) {
      const ref=book.sources.get(r[9]);
      const row=csv[index];
      assert.equal(r[11],"Table "+(measures.indexOf(r[1])+1));
      assert.equal(row.Geography,region);
      assert.equal(row["Region members"],book.members);
      assert.equal(row.Group,group);
      assert.equal(row["Level (000s)"],r[3]);
      assert.equal(row["Rate %"],r[4]);
      assert.equal(row["Release ID"],ref.edition);
      items.get(r[9]).push([r[9],ref.edition,ref.source,region,group,r[11],r[0],r[2],r[3],r[4]]);
      pairs++;
    }
  }
  assert.equal(pairs,3648);
  for(const [day,hash] of receipts) {
    const body=items.get(day).map(row=>JSON.stringify(row)).sort().join("\n");
    assert.equal(createHash("sha256").update(body).digest("hex"),hash,day);
  }
});

test("industry groups cannot masquerade as regional cross-tabs or private areas",()=>{
  for(const group of groups.slice(1)) for(const place of places.slice(1))
    assert.throws(()=>archive(group,latest,"23:59",place),/national industry/);
  for(const place of [["Northeast"],"NORTHEAST","North America","District of Columbia","",null,42,"__proto__"])
    assert.throws(()=>archive(total,latest,"23:59",place));
  const lists=observations.slice(28).map(s=>s.members.replaceAll(", and ",", ").split(", "));
  assert.deepEqual(lists.map(r=>r.length),[9,17,12,13]);
  assert.equal(new Set(lists.flat()).size,51);
  assert.ok(lists[1].includes("District of Columbia"));
  assert.ok(lists[0].includes("New Jersey"));
  assert.ok(lists[2].includes("North Dakota"));
  assert.ok(lists[3].includes("Alaska"));
  const south=observations[29];
  for(const change of [{region:"West"},{area:"CA"},{group:"Construction"},{members:"Georgia"}])
    assert.throws(()=>series({...south,...change}));
  const industry=series(observations[groups.indexOf("Manufacturing")]);
  assert.ok(industry.points.every(p=>!p.comparison));
  assert.throws(()=>compareCSV(industry,industry.points[0]));
  const s=series(south);
  assert.throws(()=>compareCSV(s,s.points.at(-1)));
  assert.throws(()=>compareCSV(s,series(observations[0]).points[0]));
});

test("the regional panel and both exported values always come from the same issue as the selected point",()=>{
  let checks=0;
  const rounded=[0,0,0];
  for(const [day] of receipts) {
    const books=places.map(region=>archive(total,day,"10:00",region));
    const before=archive(total,day,"09:59","West");
    assert.equal(before.rows.length,books[0].rows.length-6);
    if(before.rows.length) {
      const old=series(before);
      assert(!JSON.stringify(compareCSV(old,old.points.find(p=>p.value!=null))).includes(books[0].sources.get(day).source));
    }
    for(const measure of measures) {
      const values=books.map(b=>series(b,{measure,unit:"rate"}));
      for(const [i,point] of values[0].points.entries()) {
        if(!point.source || point.source.issuedAt.slice(0,10)!==day) continue;
        const csv=read(compareCSV(values[0],point));
        assert.equal(csv.length,5);
        const difference=csv.slice(1).reduce((sum,r)=>sum+r["Level (000s)"],0)-csv[0]["Level (000s)"];
        rounded[difference+1]++;
        for(const [j,row] of csv.entries()) {
          const area=values[j].points[i];
          assert.equal(row.Geography,places[j]);
          assert.equal(row.Month,point.month);
          assert.equal(row.Measure,measure);
          assert.equal(row.Group,total);
          assert.equal(row.Status,area.stage);
          assert.equal(row["Regions less US (000s)"],difference);
          assert.equal(row.Source,point.source.source);
          assert.equal(row["Issued ET"],area.source.issuedAt);
          assert.equal(row["Rate %"],area.value.toFixed(1));
          assert.equal(row["Level (000s)"],values[j].rows[area.index][3]);
          assert.deepEqual(area.comparison.areas,point.comparison.areas);
          checks++;
        }
      }
    }
  }
  assert.equal(checks,570);
  assert.deepEqual(rounded,[19,67,28]);
});

test("the chart, rate scale and source revision follow all 32 series selections",()=>{
  let count=0;
  for(const book of observations) for(const measure of measures) for(const unit of ["level","rate"]) {
    const result=series(book,{measure,unit,history:true});
    const csv=read(seriesCSV(result));
    for(const [i,p] of result.points.entries()) {
      const row=csv[i];
      assert.equal(row.Geography,book.region);
      assert.equal(row["Region members"],book.members);
      if(i===10) {
        assert.equal(row.Value,null);
        assert.equal(row.Source,undefined);
        continue;
      }
      const shown=result.rows[p.index];
      assert.equal(row.Group,book.group);
      assert.equal(row.Measure,shown[1]);
      assert.equal(row.Value,unit==="level"?shown[3]:shown[4].toFixed(1));
      assert.equal(row.Revision,unit==="level"?shown[5]:shown[6]);
      assert.equal(row.Source,book.sources.get(shown[9]).source);
      count++;
    }
  }
  assert.equal(count,3840);
});

test("true printed zero, later revision and independently rounded parent totals",()=>{
  const info=archive("Information","2026-03-31","10:00");
  const other=series(info,{measure:"Other"}).points[1];
  assert.equal(other.value,0);
  assert.equal(other.reason,undefined);
  const revised=series(archive("Information","2026-05-05"),{measure:"Other"}).points[1];
  assert.equal(revised.value,1);
  assert.equal(revised.prior,0);
  assert.equal(revised.revision,1);
  const rate=series(archive("Information",latest),{measure:"Other",unit:"rate"}).points[9];
  assert.equal(rate.value,0);
  const levels=g=>archive(g,"2026-11-03").rows[0][3];
  assert.equal(levels("Manufacturing"),584);
  assert.equal(levels("Durable goods")+levels("Nondurable goods"),583);
  const west=series(archive(total,latest,"23:59","West"));
  assert.equal(west.points[8].value,1804);
  assert.equal(west.points[8].prior,1870);
  assert.equal(west.points[8].revision,-66);
});
