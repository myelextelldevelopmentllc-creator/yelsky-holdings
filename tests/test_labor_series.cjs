// Offline checks. Each digest was derived from an independent transcription
// of one official BLS bulletin, Tables 1–6, using the ordering below.
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"), vm=require("node:vm"), {createHash}=require("node:crypto");
const {archive,series,csv}=vm.runInNewContext(["economic_accounts","release_analysis"]
  .map(name=>fs.readFileSync("research/"+name+".js","utf8")).join("\n")+
  ";({archive:publishedLaborReleases,series:laborSeries,csv:laborSeriesCSV})");
const groups=["Total nonfarm","Total private","Government","Federal","State and local"];
const measures=["Openings","Hires","Separations","Quits","Layoffs","Other"];
const releases=[
  ["2026-03-13","USDL-26-0439","77e729b193d833194df17f93abecc369eb59a488b8de254b3a43eaad651f9122"],
  ["2026-03-31","USDL-26-0579","e4f2e44c98b5b5d0ebb91124b0b82b9f9f77a18385aa35551ca7135a704cdd81"],
  ["2026-05-05","USDL-26-0683","ee5eecd898fe67584403c869903e5d174907ccb89129f3e7acf1efab30db06e0"],
  ["2026-06-02","USDL-26-0783","48481067a37899d450e8bd6e269bbe66f07ce6d34cde486f22d6320e872399cb"],
  ["2026-06-30","USDL-26-1123","11a62cfbe0a8ec631432a71093d17f1bf2420f591ffba3c87bb444eeb875927e"],
  ["2026-08-04","USDL-26-1289","b99a5aac29f0dec8562f48f094bbbf1f0736efa643e5f1356a1e3681123eb62a"],
  ["2026-09-01","USDL-26-1432","3f779065564836fd2ffaab7ee6ab47cbbfca88a44ce494ed70bddca4e7d478aa"],
  ["2026-09-29","USDL-26-1547","52fe6db786cdb2baeac79582754ed867063992148ada49aa49dcedcd974e2ef3"],
  ["2026-11-03","USDL-26-1630","2686054ac8b66eda377ed3314429125631a9518c01ef31ea5c9f88502ca408a5"],
  ["2026-12-01","USDL-26-1744","e36d37a5a3924342aebc90a37ea2e10fe336dafee03ba50dacff9dc40b09e718"],
];
const full=archive(groups[0],"2026-12-25");
const exported=([header,...rows])=>rows.map(row=>{
  assert.equal(row.length,header.length);
  assert.equal(new Set(header).size,header.length);
  return Object.fromEntries(header.map((k,i)=>[k,row[i]]));
});

test("570 original level and rate pairs, all release IDs, source links, stages, groups and tables",()=>{
  let count=0;
  for(const [day,id,expected] of releases) {
    const items=[];
    for(const group of groups) {
      const s=archive(group,day,"10:00");
      const ref=s.sources.get(day);
      assert.equal(ref.edition,id);
      for(const r of s.historyView.rows.filter(row=>row[9]===day)) {
        assert.equal(r[11],"Table "+(measures.indexOf(r[1])+1));
        items.push([day,ref.edition,ref.source,group,r[11],r[0],r[2],r[3],r[4]]);
      }
    }
    const content=items.map(r=>JSON.stringify(r)).sort().join("\n");
    assert.equal(createHash("sha256").update(content).digest("hex"),expected,day);
    count+=items.length;
  }
  assert.equal(count,570);
});

test("the first visible minute is 10:00 Eastern on each BLS release date",()=>{
  for(const [i,[day,id]] of releases.entries()) {
    const before=archive(groups[0],day,"09:59"), at=archive(groups[0],day,"10:00");
    assert.equal(before.sources.size,i);
    assert.equal(at.sources.size,i+1);
    assert.equal(at.sources.get(day).issuedAt,day+"T10:00"+(i<8?"-04:00":"-05:00"));
    assert.equal(new Date(at.known).toISOString(),day+(i<8?"T14":"T15")+":00:00.000Z");
    assert.equal(before.rows.length,6*i);
    assert.equal(at.rows.length,6*(i+1));
    if(i) {
      const [last]=before.rows;
      assert.equal(last[2],"Preliminary");
      const changed=at.rows.find(r=>r[0]===last[0] && r[1]===last[1]);
      assert.equal(changed[2],"Revised");
      assert.equal(changed[7],last[3]);
      const old=JSON.stringify([csv(series(before)),before.csv(before.historyView.rows)]);
      assert(!old.includes(id));
      assert(!old.includes(at.sources.get(day).source));
      assert(!old.includes(day+"T10:00"));
    }
  }
  assert.equal(archive(groups[0],"2026-11-01","01:30").known,"2026-11-01T01:30-04:00");
  for(const value of ["02:30","9:59","10:60","10:00Z","23:59:00","24:00",42,null,["10:00"]])
    assert.throws(()=>archive(groups[0],"2026-03-08",value));
});

test("every plotted estimate maps to its actual table row and export in both views",()=>{
  let windows=0, points=0;
  for(const [day] of releases) for(const group of groups) {
    const book=archive(group,day);
    for(const measure of measures) for(const unit of ["level","rate"]) for(const history of [true,false]) {
      const s=series(book,{measure,unit,history}), lines=exported(csv(s));
      windows++;
      assert.equal(s.group,group);
      assert.equal(s.measure,measure);
      assert.equal(s.points.length,Number(day.slice(5,7))-1);
      assert.equal(s.rows.length,(history?book.historyView:book).rows.length/6);
      const at=unit==="rate"?4:3;
      for(const [i,p] of s.points.entries()) {
        const data=lines[i];
        assert.equal(data.Month,p.month);
        assert.equal(data.Area,"US");
        assert.equal(data.Measure,measure);
        assert.equal(data.Adjustment,"SA");
        assert.equal(data.Frequency,"Monthly");
        assert.equal(data.Unit,unit==="rate"?"percent":"thousands");
        assert.equal(data["Known through ET"],day+"T23:59"+(day<"2026-11"?"-04:00":"-05:00"));
        const expected=book.rows.find(r=>r[0]===p.month && r[1]===measure);
        if(!expected) {
          assert.equal(p.value,null);
          assert.equal(data.Value,null);
          assert.equal(data.Source,undefined);
          assert.match(data.Status,/No eligible release/);
          continue;
        }
        points++;
        const row=s.rows[p.index];
        assert.equal(row[0],p.month);
        assert.equal(row[1],measure);
        assert.equal(row[9],expected[9]);
        assert.equal(p.value,expected[at]);
        assert.equal(data.Value,unit==="rate"?expected[4].toFixed(1):expected[3]);
        assert.equal(data["BLS table"],expected[11]);
        assert.equal(data.Status,expected[2]);
        assert.equal(data["Issued ET"],book.sources.get(expected[9]).issuedAt);
        assert.equal(data.Source,book.sources.get(expected[9]).source);
        assert.equal(data["First source"],book.sources.get(expected[10])?.source);
        assert.equal(data.Revision,expected[at+2]);
        assert.equal(data["Revision unit"],unit==="rate"?"percentage points":"thousands");
      }
    }
  }
  assert.equal(windows,1200);
  assert.equal(points,6600);
});

test("a filtered preliminary row never replaces a newer edition on the plot",()=>{
  const q=series(full,{history:true,term:"Preliminary",measure:"Openings",start:"2026-09",end:"2026-11"});
  assert.equal(q.rows.length,2);
  assert.equal(q.rows[1][3],7523);
  assert.equal(q.points[0].value,null);
  assert.match(q.points[0].reason,/excluded by search/);
  assert.equal(q.points[1].value,7739);
  assert.equal(q.points[2].value,null);
  assert.match(q.points[2].reason,/No eligible release/);
  const unfiltered=series(full,{unit:"rate",history:true});
  assert.equal(unfiltered.points[8].value,4.5);
  assert.equal(unfiltered.points[8].revision,0);
  assert.equal(unfiltered.points[8].prior,4.5);
  const quits=series(full,{term:"Quits"});
  assert.equal(quits.measure,"Quits");
  assert.equal(quits.points[8].value,3434);
  assert.match(quits.basis,/Monthly flow/);
  assert.match(unfiltered.basis,/employment plus openings/);
  const noData=series(full,{measure:"Hires",start:"2026-11"});
  assert.equal(noData.rows.length,0);
  assert.equal(noData.points.length,1);
  assert.equal(noData.points[0].value,null);
});

test("missing month, missing value, valid zero, duplicate and invalid selections",()=>{
  const modified=archive("Federal","2026-12-25");
  const target=modified.rows.find(r=>r[0]==="2026-06" && r[1]==="Hires");
  const options={measure:"Hires",start:"2026-05",end:"2026-07"};
  target[3]=0;
  assert.equal(series(modified,options).points[1].value,0);
  target[3]=null;
  assert.equal(series(modified,options).points[1].value,null);
  assert.equal(series(modified,{...options,unit:"rate"}).points[1].value,target[4]);
  modified.rows=modified.rows.filter(r=>r!==target);
  const sparse=series(modified,options);
  assert.deepEqual(Array.from(sparse.points,p=>p.value===null),[false,true,false]);
  modified.rows.push(modified.rows.find(r=>r[0]==="2026-05" && r[1]==="Hires"));
  assert.throws(()=>series(modified,options),/Duplicate/);
  for(const opts of [{start:"2026-10",end:"2026-08"},{end:"2026-12"},{start:"2025-10"},
    {measure:"Private"},{unit:"flows"},{history:"true"},{measure:["Quits"]},{term:42}])
    assert.throws(()=>series(full,opts));
  assert.throws(()=>series({...full,area:"CA"}));
});
