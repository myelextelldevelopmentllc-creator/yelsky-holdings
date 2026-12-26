"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"), test=require("node:test"), vm=require("node:vm");
const code=fs.readFileSync("research/interface.js","utf8");
const {validate,review}=vm.runInNewContext(code.slice(code.indexOf("function publicFigiField("),
  code.indexOf("function publicFigiPanel("))+";({validate:publicFigiField,review:publicFigiRoles})");
const day="2026-12-26", empty={instrument:"",composite:"",shareClass:""};
const query=(input,through=day)=>review({...empty,...input},through);
const plain=x=>JSON.parse(JSON.stringify(x));

test("FAQ check digit, provider scope, all alternate check digits and hostile fields",()=>{
  assert.equal(validate(" bbg000blnq16 ").id,"BBG000BLNQ16");
  assert.match(validate("BBG000BLNQ15").issue,/Check digit/);
  assert.equal(validate("  ").id,null);
  // KK and Y exercise allowed characters. These strings make no claim of assignment.
  assert.equal(validate("KKG000000007").id,"KKG000000007");
  assert.equal(validate("BBGYYYYYYYY3").id,"BBGYYYYYYYY3");
  assert.match(validate("ZZG000000000").issue,/prefix/);
  for(const input of [null,false,123,[],{},undefined,"BBG000BLNQ1","BBG000BLNQ161","BBG000BLNQ1B",
    "11G000000000","BBA000000001","BBG000BLNQ\n16","BBG000BLNQ16\n","BBG000BLNQ16\t",
    "BBG000BL NQ16","BBG000BLNQ16?","BBG000BLNQ1６","BBG000BLNQ16"+" ".repeat(53),
    "BBGßSSSSSS3","BBGſSSSSSSS3","BBG000BLNQ16\0","<script>","https://www.openfigi.com/id/BBG000BLNQ16",
    ...[..."AEIOU"].map(v=>"BBG000"+v+"LNQ16")]) {
    assert.match(validate(input).issue,/12-character/);
    const result=query({shareClass:input});
    assert.equal(result.valid,false);
    assert.equal(result.matches.length,0);
    assert.equal(result.conflicts.length,0);
  }
  assert.equal(review({},day).valid,false);
  const ids=new Set(query({}).matches.flatMap(r=>[r.instrument,r.composite,r.shareClass]).filter(Boolean));
  assert.equal(ids.size,15);
  for(const id of ids) {
    assert.equal(validate(id).id,id);
    for(let i=0;i<=9;i++) if(i!==Number(id[11]))
      assert.match(validate(id.slice(0,-1)+i).issue,/Check digit/);
  }
});

test("dated documentation examples preserve null parents and distinct roles",()=>{
  const result=query({});
  assert.equal(result.review,day);
  assert.equal(result.total,9);
  const rows=result.matches;
  assert.deepEqual(plain(rows.filter(r=>r.example).map(r=>[r.instrument,r.composite,r.shareClass])),[
    ["BBG000BLNNH6","BBG000BLNNH6","BBG001S5S399"],
    ["BBG000NHN466","BBG000NHN304","BBG001S5S399"],
    ["BBG000NRMJ71","BBG000NRMD01","BBG001S5S399"],
    ["BBG009R4CLR3",null,null],
    ["BBG0002ZTPD8","BBG0002ZTPD8",null]
  ]);
  assert.deepEqual(plain(rows.filter(r=>r.registry)),[
    {instrument:"BBG000BLNNH6",composite:"BBG000BLNNH6",shareClass:"BBG001S5S399",example:true,registry:true},
    {instrument:"BBG00W5FR2T5",composite:"BBG00W5FR2T5",shareClass:"BBG00W5FR3L1",registry:true},
    {instrument:"BBG01X4QY3R1",composite:"BBG01X4QY3R1",shareClass:"BBG01X4QY4Q0",registry:true},
    {instrument:"BBG01J1GXZF0",composite:"BBG01J1GXZF0",shareClass:"BBG01J1GY084",registry:true},
    {instrument:"BBG000H4FSM0",registry:true}
  ]);
  for(const record of rows) assert.ok(Object.keys(record).every(key=>
    ["instrument","composite","shareClass","registry","example"].includes(key)));
  assert.equal(rows.filter(r=>r.composite===r.instrument).length,5);
  assert.equal(rows.filter(r=>r.shareClass===null).length,2);
  assert.equal(rows.filter(r=>r.shareClass===undefined).length,1);
  assert.deepEqual(query({},"2027-01-01"),result);
  for(const cutoff of [null,"","2026-12-25","2026-12-26T00:00Z","2026-12-32","2027-02-29",{},false]) {
    const prior=query({instrument:"BBG000BLNNH6"},cutoff);
    assert.equal(prior.valid,true);
    assert.equal(prior.review,null);
    assert.equal(prior.total,0);
    assert.equal(prior.matches.length,0);
    assert.equal(prior.conflicts.length,0);
  }
});

test("exact matches, unknown evidence and contradictory supplied parents are separate",()=>{
  const instrument="BBG000BLNNH6", composite="BBG000NHN304", shareClass="BBG001S5S399";
  assert.equal(query({instrument,composite:instrument,shareClass}).matches.length,1);
  assert.equal(query({instrument:composite}).matches.length,0);
  assert.equal(query({instrument:shareClass}).matches.length,0);
  assert.equal(query({instrument:"BBG000BLNQ16"}).matches.length,0);
  assert.deepEqual(plain(query({shareClass}).matches.map(c=>c.instrument)),[instrument,"BBG000NHN466","BBG000NRMJ71"]);
  assert.equal(query({composite,shareClass}).matches[0].instrument,"BBG000NHN466");
  const bad=query({instrument,composite,shareClass:"BBG01X4QY4Q0"});
  assert.equal(bad.valid,true);
  assert.equal(bad.matches.length,0);
  assert.deepEqual(plain(bad.conflicts),["composite","shareClass"]);
  for(const id of ["BBG000H4FSM0","BBG009R4CLR3","BBG0002ZTPD8"]) {
    const unknown=query({instrument:id,shareClass});
    assert.equal(unknown.matches.length,0);
    assert.equal(unknown.conflicts.length,0);
  }
  const a=query({instrument});
  a.matches[0].shareClass="altered";
  assert.equal(query({instrument}).matches[0].shareClass,shareClass);
});
