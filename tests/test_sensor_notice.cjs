const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const notice=vm.runInNewContext(fs.readFileSync("research/connected.js","utf8")+"\nsensorNotice");
const at=day=>notice(day,"2026-12-19");
for (const d of ["2026-11-16","2026-11-17","2026-11-26"]) assert.equal(at(d),null);
assert.equal(at("2026-11-27").phase,"Upcoming");
assert.equal(at("2026-12-01").phase,"Scheduled today");
const record=at("2026-12-19");
assert.equal(record.phase,"Scheduled date passed");
assert.equal(record.published,"2026-11-17");
assert.equal(record.recorded,"2026-11-27");
assert.equal(record.planned,"2026-12-01");
assert.equal(record.observed,undefined);
assert.equal(new URL(record.source).hostname,"science.nasa.gov");
for (const d of ["",null,"2026-11-31","2026-12-20","2026-12-01T00:00Z"]) assert.throws(()=>at(d));
assert.throws(()=>notice("2026-11-27","bad"));

const lifecycle=at("2026-12-19");
assert.equal(lifecycle.mission,"Terra");
assert.equal(lifecycle.platform,"EOS Terra");
assert.equal(lifecycle.current_end,"2026-12-01");
assert.equal(lifecycle.planned_end,"2026-12-01");
assert.equal(lifecycle.observed_end,"2026-12-01");
assert.equal(lifecycle.confirmed,"2026-12-08");
assert.equal(at("2026-12-07").observed_end,null);
assert.equal(lifecycle.current_status,"MODIS science collection ended");
assert.equal(at("2026-12-07").confirmed,null);
assert.equal(at("2026-12-02").evidence.length,1);
assert.equal(at("2026-12-03").evidence.length,2);
assert.equal(at("2026-12-03").evidence[1].kind,"official archive availability");
assert.equal(new URL(at("2026-12-03").evidence[1].url).hostname,"forum.earthdata.nasa.gov");
assert.equal(at("2026-12-07").evidence.length,2);
assert.equal(JSON.stringify(at("2026-12-07")).includes("mcst.gsfc"),false);
assert.equal(at("2026-12-08").evidence.length,3);
assert.equal(at("2026-12-08").observed_end,"2026-12-01");
assert.equal(at("2026-12-09").evidence.length,3);
assert.equal(at("2026-12-10").evidence.length,4);
assert.equal(at("2026-12-10").evidence[3].kind,"official processing transition");
assert.equal(lifecycle.successor.availability,"Unverified");
assert.equal(lifecycle.successor.calibration,"Unverified");
assert.equal(lifecycle.successor.decision,"No automatic substitution");
assert.equal(lifecycle.evidence[0].kind,"official announcement");
assert.equal(new URL(lifecycle.evidence[1].url).hostname,"forum.earthdata.nasa.gov");
assert.equal(new URL(lifecycle.evidence[2].url).hostname,"mcst.gsfc.nasa.gov");

for (const [day,archive,processing] of [
  ["2026-12-02",null,null],["2026-12-03","2026-12-03",null],["2026-12-09","2026-12-03",null],
  ["2026-12-10","2026-12-03","2026-12-10"]]) {
  const result=at(day);
  assert.equal(result.archivePublished,archive);
  assert.equal(result.processingPublished,processing);
  assert.ok(result.evidence.every(record=>record.date<=day));
  if (!archive) assert.equal(JSON.stringify(result).includes("2026-12-03"),false);
  if (!processing) assert.equal(JSON.stringify(result).includes("2026-12-10"),false);
}

function el(type,text) {
  return {type,text,children:[],setAttribute(){},append(...items){this.children.push(...items);},
    replaceChildren(){this.children=[];}};
}
const panel=vm.runInNewContext(fs.readFileSync("research/connected.js","utf8")+";sensorNoticePanel",
  {tn:el,terminalTable:(_,rows)=>el("table",rows)})("2026-12-19");
const day=panel.children[1].children[0],body=panel.children[3];
const observed=dayValue=>{
  day.value=dayValue;
  day.oninput();
  return body.children.filter(x=>x.type==="a").map(x=>x.href);
};
const nasa="https://science.nasa.gov/blogs/science-news/2026/11/17/nasas-terra-mission-to-end/";
const lp="https://forum.earthdata.nasa.gov/viewtopic.php?t=8395";
const mcst="https://mcst.gsfc.nasa.gov/news/terra-modis-end-science";
const v7="https://forum.earthdata.nasa.gov/viewtopic.php?t=8410";
assert.deepEqual(observed("2026-12-07"),[nasa,lp]);
assert.deepEqual(observed("2026-12-08"),[nasa,lp,mcst]);
assert.deepEqual(observed("2026-12-10"),[nasa,lp,v7,mcst]);
assert.deepEqual(observed("2026-12-02"),[nasa]);
assert.deepEqual(observed("2026-11-26"),[]);
assert.deepEqual(observed("2026-12-20"),[]);
assert.equal(body.children.length,0);
