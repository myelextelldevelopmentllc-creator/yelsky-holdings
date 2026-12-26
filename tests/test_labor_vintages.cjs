const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const {releaseAnalysis:run,publishedLaborReleases:archive}=vm.runInNewContext(
  ["economic_accounts","release_analysis"].map(n=>fs.readFileSync("research/"+n+".js","utf8")).join("\n")+
  ";({releaseAnalysis,publishedLaborReleases})");
// US BLS September 2026 SA totals. Tables A, 4, 5 and 6 in the dated bulletins.
const row={period:"2026-09",area:"US",category:"Total nonfarm",issued:"2026-11-03",known:"2026-11-03",
  source:"https://www.bls.gov/news.release/archives/jolts_11032026.htm",
  Openings:[7523,4.5],Hires:[5402,3.4],Separations:[5319,3.3],Quits:[3365,2.1],Layoffs:[1641,1],Other:[313,0.2]};
const rev={...row,issued:"2026-12-01",known:"2026-12-01",
  source:"https://www.bls.gov/news.release/archives/jolts_12012026.htm",
  Openings:[7525,4.5],Hires:[5469,3.4],Separations:[5400,3.4],Quits:[3434,2.2],Layoffs:[1657,1],Other:[308,0.2]};
const calc=(rows,cutoff="2026-12-01")=>run({analysis:"JOLTS revisions",definition:"BLS",adjustment:"SA",rows},cutoff).rows;
assert.equal(calc([row,rev],"2026-11-02").length,0);
assert.equal(calc([row,rev],"2026-11-30")[0][4],7523);
const result=calc([rev,row]);
assert.equal(result.map(r=>r[6]).join(","),"2,67,81,69,16,-5");
assert.equal(result.map(r=>r[7]).join(","),"0,0,0.1,0.1,0,0");
assert.equal(result[0][10],rev.source);
assert.equal(result[0][13],row.source);
assert.equal(calc([row,{...rev,known:"2026-12-02"}])[0][6],null);
assert.equal(calc([row,{...rev,Hires:[null,3.4]}])[1][6],null);
assert.throws(()=>calc([row,row]),/Duplicate/);
assert.throws(()=>calc([{...row,issued:"2026-09-30"}]),/completed month/);
assert.throws(()=>calc([{...row,adjustment:"NSA"}]),/adjustment/);
assert.throws(()=>calc([{...row,Openings:[30,110]}]),/Openings/);
console.log("BLS September 2026 levels and rates, two vintages, receipt cutoffs, suppression and adjustment passed.");

// Dates and preliminary national totals from BLS JOLTS 2026 Tables 1–6.
const bulletins=[
  ["03-13","0439",6946,5294,5105,3137,1631,337],
  ["03-31","0579",6882,4849,4971,2974,1721,277],
  ["05-05","0683",6866,5554,5378,3171,1867,339],
  ["06-02","0783",7618,5116,4978,2977,1692,310],
  ["06-30","1123",7594,5170,5101,3065,1708,328],
  ["08-04","1289",7359,5348,5351,3232,1766,353],
  ["09-01","1432",7271,5054,5072,3056,1666,350],
  ["09-29","1547",7079,5192,5070,3066,1641,363],
  ["11-03","1630",7523,5402,5319,3365,1641,313],
  ["12-01","1744",7739,5365,5202,3300,1567,334]
];
const national="Total nonfarm";
for(const [i,[day,code,...totals]] of bulletins.entries()) {
  const date="2026-"+day, previous=new Date(Date.parse(date)-86400000).toISOString().slice(0,10);
  const source="https://www.bls.gov/news.release/archives/jolts_"+day.replace("-","")+"2026.htm";
  for(const group of [national,"Total private","Government","Federal","State and local"]) {
    const earlier=archive(group,previous),current=archive(group,date);
    assert.equal(earlier.rows.length,6*i);
    assert.equal(earlier.sources.size,i);
    assert(!earlier.sources.has(date));
    if (i) {
      const oldCsv=JSON.stringify(earlier.csv(earlier.historyView.rows));
      for (const future of [date,source,"USDL-26-"+code]) assert(!oldCsv.includes(future));
    }
    assert.equal(current.sources.get(date).source,source);
    assert.equal(current.sources.get(date).edition,"USDL-26-"+code);
    assert.equal(current.rows.length,6*(i+1));
    assert.equal(current.historyView.rows.length,6*(2*i+1));
    for(const [j,r] of current.rows.slice(0,6).entries()) {
      assert.equal(r[0],"2026-"+String(i+1).padStart(2,"0"));
      assert.equal(r[2],"Preliminary");
      assert.equal(r[9],date);
      assert.equal(r[11],"Table "+(j+1));
      for(const k of [5,6,7,8,10]) assert.equal(r[k],null);
      if(group===national) assert.equal(r[3],totals[j]);
    }
    if (i) for (const r of current.rows.slice(6,12)) {
      const first=earlier.rows.find(p=>p[0]===r[0] && p[1]===r[1]);
      assert.equal(r[2],"Revised");
      assert.equal(r[9],date);
      assert.equal(r[10],first[9]);
      assert.equal(r[7],first[3]);
      assert.equal(r[8],first[4]);
      assert.equal(r[5],r[3]-first[3]);
      assert.equal(r[6]*10,Math.round(10*r[4])-Math.round(10*first[4]));
    }
  }
}
const full=archive(national,"2026-12-25");
for(const [i,measure] of ["Openings","Hires","Separations","Quits","Layoffs","Other"].entries()){
  const r=full.rows[i+6];
  assert.equal(r[1],measure);
  assert.equal(r[3],rev[measure][0]);
  assert.equal(r[4],rev[measure][1]);
  assert.equal(r[5],result[i][6]);
  assert.equal(r[6],result[i][7]);
}
// BLS reports 5,202 and rounds each October component independently.
assert.equal(full.rows[2][3],5202);
assert.equal(full.rows[3][3]+full.rows[4][3]+full.rows[5][3],5201);
const federal=archive("Federal","2026-12-01");
assert.equal(federal.rows[0][3],125);
assert.equal(federal.rows[6][3],97);
assert.equal(federal.rows[6][6],-0.2);
assert.equal(federal.rows[6][7],104);
const [header,data]=federal.csv([federal.rows[6]]);
assert.equal(header.length,data.length);
const record=Object.fromEntries(header.map((name,i)=>[name,data[i]]));
assert.equal(record.Source,rev.source);
assert.equal(record["First source"],row.source);
assert.equal(record.Group,"Federal");
assert.equal(record["Known through"],"2026-12-01");
assert.equal(record.Adjustment,"SA");
for(const day of ["2026-02-29","2026-03-13T10:00:00Z",null,42,["2026-03-13"]])
  assert.throws(()=>archive(national,day));
for(const group of ["","Private","government","__proto__",["Federal"]])
  assert.throws(()=>archive(group,"2026-12-01"));
console.log("10 original BLS bulletins, five groups, six measures, revisions and export cutoffs passed.");
