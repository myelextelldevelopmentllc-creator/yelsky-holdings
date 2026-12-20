"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {reports,read,table}=vm.runInNewContext(fs.readFileSync("research/investments.js","utf8")+
  ";({reports:specifiedReports,read:specifiedInterests,table:specifiedTable})");
const get=(through="2026-12-19",mode="latest",scope="all",name="",data=reports)=>
  read("2026-12-20",through,mode,scope,name,data);
const all=get(undefined,"history");
assert.equal(all.length,3);
assert.equal(table(all).length,130);
assert.equal(get("2024-06-24").length,0);
assert.equal(get("2024-06-25")[0].rows.length,49);
assert.equal(get("2025-06-17")[0].period,"2024-03-31");
assert.equal(get("2025-06-18")[0].rows.length,43);
assert.equal(get("2026-06-16")[0].filed,"2025-06-18");
assert.equal(get("2026-06-17")[0].rows.length,37);
assert.equal(get(undefined,"history","held").map(d=>d.rows.length).join(),"34,34,40");
assert.equal(get(undefined,"history","mutual").map(d=>d.rows.length).join(),"20,18,27");
assert.equal(get(undefined,"history","absent").map(d=>d.rows.length).join(),"3,9,9");
const mazda=table(get(undefined,"history","mutual"," mAZda ")).slice(1);
assert.equal(mazda.length,3);
assert.equal(mazda.map(r=>r[4]).join(),"33174,30083,56050");
assert.equal(mazda.map(r=>r[5]).join(),"30083,56050,39112");
for(const r of mazda){
  assert.equal(r[2],31928500);
  assert.equal(r[3],31928500);
  assert.equal(r[6],"Yes");
}
assert.equal(mazda[0][8],"https://www.sec.gov/Archives/edgar/data/1094517/000119312526273320/d175179dex991.htm");
assert.equal(mazda[0][9],"https://www.sec.gov/Archives/edgar/data/1094517/000119312526273320/0001193125-26-273320-index.htm");
const interest=(name,day)=>table(get(day,"latest","all",name))[1];
assert.equal(interest("Panasonic")[2],"No specified shares");
assert.equal(interest("Panasonic")[3],8227800);
assert.equal(interest("Panasonic","2024-06-25")[6],"Yes");
assert.equal(interest("Panasonic","2025-06-18")[6],"No");
assert.equal(get(undefined,"latest","held","Panasonic")[0].rows.length,0);
assert.equal(interest("Pony AI","2025-06-18")[3],"Omitted");
assert.equal(interest("Pony AI","2025-06-18")[5],"Omitted");
assert.equal(interest("Electreon","2025-06-18")[3],"No specified shares");
assert.equal(interest("Pony AI","2024-06-25"),undefined);
assert.equal(interest("KDDI")[2],363365900);
assert.equal(interest("KDDI")[3],203294600);
assert.equal(interest("KDDI")[4],989627);
assert.equal(interest("KDDI")[5],959347);
let paired=0;
for(const [i,d] of all.entries()){
  assert.equal(new Set(d.rows.map(r=>r.name)).size,d.rows.length);
  for(const r of d.rows){
    assert.equal(r.mutual,r.holder==="Yes" && r.shares>0);
    assert.equal(r.value===null,r.shares===null);
    const prev=all[i+1]?.rows.find(x=>x.name===r.name);
    if(!prev || r.comparison!=="reported") continue;
    assert.equal(r.prior,prev.shares);
    assert.equal(r.priorValue,prev.value);
    paired++;
  }
}
assert.ok(paired>=40);
for(const date of ["2026-12-20","2026-12-21","2025-02-29",null]) assert.throws(()=>get(date),/cutoff/);
assert.throws(()=>get(undefined,"future"),/filter/);
assert.throws(()=>get(undefined,"latest","control"),/filter/);
const broken=edit=>{const data=JSON.parse(JSON.stringify(reports));edit(data);return ()=>get(undefined,"history","all","",data);};
for(const edit of [a=>a.push(a[0]),a=>a[0].accession=a[1].accession,a=>a[0].document="../other",
  a=>a[0].rows.pop(),a=>a[0].rows[0]=a[0].rows[1],a=>a[0].rows[0][1]=0,a=>a[0].rows[0][3]=null,
  a=>a[0].rows[0][5]="Unknown",a=>a[1].rows[0][6]="none"])assert.throws(broken(edit));
// The March 2026 6-K separately lists prior deemed holdings for Bridgestone.
assert.equal(interest("Bridgestone")[2],7977348);
assert.equal(interest("Bridgestone")[3],"No specified shares");
assert.equal(interest("Bridgestone")[5],"No specified shares");
assert.doesNotMatch(JSON.stringify(table(all)),/None held/);
