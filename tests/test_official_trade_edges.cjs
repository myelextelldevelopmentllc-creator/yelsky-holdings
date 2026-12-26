// Read the actual resource packaged with the Python report. No external calls.
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {test}=require("node:test"),{execFileSync}=require("node:child_process");
const source=fs.readFileSync("research/global_economy.js","utf8");
const {read,flows,csv,review}=vm.runInNewContext(source.slice(0,source.indexOf(";(() =>"))+
  ";({read:motorPublications,flows:motorFlows,csv:motorFlowCSV,review:reviewedMotorTrade})",
  {structuredClone,TextEncoder,crypto:require("node:crypto").webcrypto});
const end="2026-12-25", last="2026-10";
const book=JSON.parse(execFileSync("python3",["-B","-c",
  "import json;from research.motor_trade import published_motor_trade;print(json.dumps(published_motor_trade('"+end+"')))"],{encoding:"utf8"}));
test("publication day, selected direction, denominator and bounds are explicit",()=>{
  const first=flows(book,"2026-03-12","2026-01","exports",2,1);
  assert.equal(first.start,"2025-12-01");
  assert.equal(first.end,"2025-12-31");
  assert.equal(first.total,1523);
  assert.equal(flows(book,"2026-12-07",last,"imports",0,0),null);
  const latest=flows(book,"2026-12-08",last,"imports",0,0);
  assert.equal(latest.rows.length,14);
  assert.equal(latest.issue.source,"https://www.bea.gov/sites/default/files/2026-12/trad1026.pdf#page=38");
  assert.equal(latest.total,35257);
  assert.equal(latest.other,2960);
  assert.equal(latest.rows[0].partner,"MEX");
  assert.equal(latest.rows[0].from,"MEX");
  assert.equal(latest.rows[0].to,"USA");
  assert.equal(latest.rows[0].value,13678);
  assert.equal(latest.rows[0].weight,100*13678/35257);
  const outward=flows(book,end,last,"exports",0,0);
  assert.equal(outward.rows.length,22);
  const mexico=outward.rows.find(r=>r.partner==="MEX");
  assert.equal(mexico.from,"USA");assert.equal(mexico.to,"MEX");
  assert.equal(mexico.value,3702);
  const small=outward.rows.find(r=>r.partner==="RUS");
  assert.equal(small.weight,null);
  assert.equal(small.value,null);
  const [keys,result]=csv(outward,[small]);
  assert.equal(result[keys.indexOf("Printed mark")],"(-)");
  assert.equal(result[keys.indexOf("Partner weight (%)")],null);
  const ytd=flows(book,end,last,"imports",0,2);
  assert.equal(ytd.total,340182);
  assert.equal(ytd.start,"2026-01-01");assert.equal(ytd.end,"2026-10-31");
  assert.equal(flows(book,end,last,"imports",0,1).end,"2026-09-30");
});
test("all named partners, original amounts and editions survive filters and export",()=>{
  let calls=0,cells=0;
  for(const [i,e] of book.editions.entries()) {
    const known=e.published.slice(0,10), strides=i?3:2;
    assert.equal(read(book,known).length,i+1);
    for(const flow of ["imports","exports"]) for(let group=0;group<4;group++)
      for(let period=0;period<strides;period++) {
        const key=group*strides+period, data=flows(book,known,e.month,flow,group,period);
        const [headers,...rows]=csv(data,data.rows);
        assert.equal(rows.length,flow==="exports"?22:14);
        const seen=new Set();
        for(const row of rows) {
          assert.equal(row.length,headers.length);
          const item=Object.fromEntries(headers.map((header,j)=>[header,row[j]]));
          assert.equal(item["Partner value"],e[flow][item.Partner][key]);
          assert.equal(item["World"],e[flow].World[key]);
          assert.equal(item["Other aggregate"],e[flow].Other[key]);
          assert.equal(item["Published"],e.published);
          assert.equal(item["Direction"],flow);
          assert.equal(item["Start"]<=item["End"] && item["End"]<known,true);
          const stored=item["Partner weight (%)"],v=item["Partner value"];
          if(v==null) assert.equal(stored,null);
          else assert.ok(Math.abs(stored-100*v/item["World"])<1e-10);
          assert.ok(!["World","Other","USA"].includes(item.Partner) && !seen.has(item.Partner));
          seen.add(item.Partner);cells++;
        }
        calls++;
      }
  }
  assert.equal(calls,232);assert.equal(cells,4176);
});
test("reject unsafe edits, dates, unknowns and mislabeled windows",()=>{
  for (const modify of [e=>e.page++,e=>e.published=e.published.replace("08:30","07:30"),
    e=>e.month="2026-11",e=>e.exports.World[2]=null,e=>delete e.imports.MEX,
    e=>e.imports.USA=e.imports.CAN,e=>e.imports.CAN[0]=false,e=>e.exports.BEL[0]=-5,
    e=>e.exports.BEL[1]="10",e=>e.imports.Other.splice(3),e=>e.imports.CAN[0]+=50,
    e=>e.exports.World[4]=Number.MAX_SAFE_INTEGER]) {
    const x=structuredClone(book);modify(x.editions.at(-1));
    assert.throws(()=>read(x,end));
  }
  for (const when of ["2026-02-29","",null]) assert.throws(()=>read(book,when));
  assert.throws(()=>flows(book,end,"2026-01","exports",0,2));
  assert.throws(()=>flows(book,end,last,"imports",4,0));
  assert.throws(()=>flows(book,end,last,"Both",0,0));
});

test("post-build partner swaps, silent edits and release truncation block display",async()=>{
  const verified=await review(book,end);
  assert.deepEqual(verified,book);
  assert.notEqual(verified.editions[0],book.editions[0]);
  for (const [i,e] of book.editions.entries()) {
    const partial={...book,editions:book.editions.slice(0,i+1)};
    await review(partial,e.published.slice(0,10));
  }
  const swap=rows=>{[rows.MEX,rows.CAN]=[rows.CAN,rows.MEX];};
  for(const change of [
    x=>swap(x.partners),
    x=>swap(x.editions.at(-1).imports),
    x=>x.editions.at(-1).imports.World[0]++,
    x=>x.editions.at(-1).imports.MEX[0]++,
    x=>x.editions.at(-1).exports.RUS[0]=0,
    x=>x.editions.pop()
  ]) {
    const copy=structuredClone(book);
    change(copy);
    await assert.rejects(review(copy,end));
  }
  await assert.rejects(review(book,"2026-12-07"));
});
