const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),test=require("node:test");
const source=fs.readFileSync("research/desk.js","utf8");
const {editions,read,csv}=vm.runInNewContext(source.slice(source.indexOf("function circleSupplyEditions("))+
  ";({editions:circleSupplyEditions,read:disclosedSupply,csv:disclosedSupplyCSV})");
const before="2026-12-25";
test("reported quarters and comparatives are visible only once published",()=>{
  for (const [date,count] of [["2026-03-08",0],["2026-03-09",2],["2026-05-10",2],
    ["2026-05-11",4],["2026-08-05",6],["2026-11-03",6],["2026-11-04",8]]) {
    assert.equal(read(before,date).length,count);
  }
  assert.equal(read("2026-11-04","2026-11-04").length,6);
  assert.throws(()=>read(before,"2026-12-26"));
  assert.throws(()=>read(before,"2026-02-29"));
});
test("issuer flow, closing stocks, on-platform subset and same-quarter difference remain distinct",()=>{
  const rows=read(before,before);
  const top=rows[0];
  assert.deepEqual([top.start,top.end,top.closing,top.average,top.platform,top.minted,top.redeemed],
      ["2026-07-01","2026-09-30",73879,73264,13868,104304,103694]);
  assert.deepEqual([top.opening,top.net,top.residual,top.change],[73269,610,0,130]);
  assert.deepEqual(Array.from(rows,r=>r.net),[610,-3780,1783,31409,12416,1357,16119,19445]);
  assert.ok(rows.every(r=>r.residual===0 || r.residual===null));
  assert.equal(read(before,before,[editions()[3]])[0].opening,null);
  assert.equal(rows.at(-1).residual,null);
  assert.equal(rows[4].percent,null);
  assert.equal(top.index,"https://www.sec.gov/Archives/edgar/data/1876042/000187604226000311/0001876042-26-000311-index.htm");
  assert.equal(top.source,"https://www.sec.gov/Archives/edgar/data/1876042/000187604226000311/crcl-20260930.htm");
  assert.ok(top.openingSource.endsWith("/0001876042-26-000248-index.htm"));
  assert.equal(top.accepted,"2026-11-04T09:12:46-05:00");
  const [header,...out]=csv(rows,before,before);
  assert.equal(out.length,8);
  assert.equal(header.length,27);
  assert.ok(out.every(row=>row.length===27 && row[1]==="0001876042" && row[7]==="USD millions"));
  assert.equal(out[0][18],top.openingSource);
});
test("reject a changed observation, filing, identity, duplicate or YTD substitution",()=>{
  const sample=editions();
  for (const patch of [a=>a[0][1]="10-Q",a=>a[0][2]="0000000001-26-000062",
    a=>a[0][3]="2026-03-08",a=>a[3][4][3]=260847,a=>a[1][5][1]=null,
    a=>a.push(a[0]),a=>a[3][5]=[],a=>a[3][4].fill(-1)]) {
    const data=structuredClone(sample);patch(data);assert.throws(()=>read(before,before,data));
  }
  const stale=structuredClone(sample);
  stale[3][4][0]=0;
  assert.equal(read(before,"2026-10-22",stale).length,6);
});
