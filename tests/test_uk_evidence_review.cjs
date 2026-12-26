"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source=fs.readFileSync("research/uk_screen.js","utf8");
const UK=vm.runInNewContext(source+";UKScreen",{Date,Intl});
assert.equal(typeof UK.officialLink, "function");
assert.equal(UK.officialLink("00000001", "charges"),
  "https://find-and-update.company-information.service.gov.uk/company/00000001/charges");
assert.throws(() => UK.officialLink("bad"), /Check Companies House/);

const now = Date.now();
const profile = UK.profilePacket({
  checked: now - 2 * 86400000,
  profile: {id:"00000001", name:"Evidence Ltd", type:"ltd", status:"active",
    jurisdiction:"England-Wales", sic:["62012"], formed:"2020-01-02",
    nextAccounts:"2027-01-01", nextConfirmation:"2027-02-01"}
}, "00000001");
assert.equal(profile.evidence.age, "at least 24 hours old");
assert.equal(profile.row.status, "active");
assert.equal(profile.officialUrl.endsWith("/company/00000001"), true);
assert.equal(profile.row.source, "Companies House");

const charges = UK.chargesPacket({
  checked: now - 2 * 86400000, id:"00000001", total:2,
  charges:[
    {number:1,status:"outstanding",type:"charge-description",created:"2025-01-01",
      filed:"2025-01-02",satisfied:"",fixed:true,floating:null,allAssets:false,negativePledge:null},
    {number:2,status:"satisfied",type:"nature-of-charge",created:"2025-02-01",
      filed:"2025-02-02",satisfied:"2026-01-01",fixed:false,floating:true,allAssets:null,negativePledge:false}
  ]
}, "00000001");
assert.equal(charges.evidence.partial, false);
assert.equal(charges.evidence.age, "at least 24 hours old");
assert.equal(charges.charges[0].floating, null);
assert.equal(charges.officialUrl,
  "https://find-and-update.company-information.service.gov.uk/company/00000001/charges");

assert.equal(UK.evidenceState({checked:now-31*86400000}, now).age, "at least 24 hours old");
assert.equal(UK.evidenceState({checked:now, partial:true}, now).partial, true);
assert.equal(UK.evidenceState({}, now).age, "missing");
assert.throws(() => UK.chargesPacket({
  checked:now,id:"00000001",total:2,charges:[
    {number:1,status:"outstanding",type:"",created:"2025-01-01"},
    {number:1,status:"satisfied",type:"",created:"2025-01-02"}]}, "00000001"), /invalid record/);
assert.equal(UK.evidenceState({checked:now-1000,charges:[],total:4},now).partial,true);
assert.equal(UK.evidenceState({checked:now-1000,charges:[],total:4},now).age,"within 24 hours");
assert.throws(()=>UK.officialLink("00000001","../personal"),/Check Companies/);
for(const invalid of ["2026-12-19","2026-02-29",null,{}, "2026-12-20T18:00:00Z"])
  assert.equal(UK.publishedRegisters(invalid).length,0);
const [p,m]=UK.publishedRegisters("2026-12-20");
assert.equal(p.id,"08375332");
assert.equal(p.filed,"2026-06-19");
assert.equal(p.charges.length,6);
assert.equal(m.id,"03070191");
assert.equal(m.filed,"2026-07-07");
assert.equal(m.charges.length,2);
assert.ok(m.charges.every(c=>c.satisfied==="2026-07-03"));
assert.equal(p.charges.filter(c=>c.provisions.includes("Floating")).length,4);
assert.equal(p.charges.filter(c=>c.delivered.startsWith("2014")).length,4);
assert.equal(m.charges[0].source,"https://find-and-update.company-information.service.gov.uk/company/03070191/charges/HFHVpoc-PG39ELpvzp1yBIZRY-Y");
const unique=new Set();
for(const record of [p,m]) {
  assert.ok(record.formed<record.accounts && record.accounts<=record.filed && record.filed<=record.known);
  for(const charge of record.charges) {
    assert.ok(charge.created<=charge.delivered && charge.delivered<=charge.satisfied && charge.satisfied<=record.known);
    assert.ok(charge.source.startsWith(record.register+"/"));
    unique.add(charge.source);
  }
}
assert.equal(unique.size,8);
assert.doesNotMatch(JSON.stringify([p,m]),/address|amount|officer|director|holder|balance/i);
// Neither the later collateral review nor the third company belongs to Dec 25.
assert.deepEqual([...UK.publishedRegisters("2026-12-25")],[p,m]);
assert.equal(p.charges[0].collateral,null);
assert.equal(m.charges[1].status,"Satisfied");
assert.equal(UK.registerEditions("2026-02-29").length,0);
assert.equal(UK.registerEditions("2026-12-25").join(","),"2026-12-20");
assert.equal(UK.registerEditions("2026-12-26").join(","),"2026-12-20,2026-12-26");
const latest=UK.publishedRegisters("2026-12-27"), [pink,moorland,tesco]=latest;
assert.equal(latest.length,3);
assert.equal(pink.charges[0].collateral,"Ordinary shares");
assert.equal(pink.charges[0].provisions,"Fixed · Negative pledge");
assert.equal(pink.charges.filter(c=>c.collateral==="Freehold property").length,2);
assert.equal(pink.charges.at(-1).collateral,null);
assert.equal(moorland.charges[0].collateral,null);
assert.equal(moorland.charges[1].provisions,"Fixed · Floating");
assert.equal(moorland.charges[1].collateral,"Undertaking and assets");
assert.equal(tesco.id,"00243011");
assert.equal(tesco.formed,"1929-10-16");
assert.equal(tesco.accounts,"2026-02-28");
assert.equal(tesco.filed,"2026-10-26");
assert.equal(tesco.total,14);
assert.equal(tesco.counts.Outstanding,12);
assert.equal(tesco.counts.Satisfied,2);
assert.equal(tesco.charges.length,3);
assert.equal(tesco.charges[0].status,"Outstanding");
assert.equal(tesco.charges[0].created,"1981-08-07");
assert.equal(tesco.charges[0].delivered,"1981-08-13");
assert.equal(tesco.charges[0].source,tesco.register);
assert.equal(tesco.charges[0].satisfied,null);
assert.equal(tesco.charges[1].status,"Satisfied");
assert.equal(tesco.charges[1].satisfied,null); // no verified satisfaction date in this selection
assert.equal(tesco.charges[2].source,tesco.register+"/kKyS4LY1x5UO6H0FxyFcgu_6sYg");
assert.equal(tesco.charges[2].satisfied,"2005-06-18");
assert.equal(tesco.charges[2].collateral,"Freehold property");
const covered=new Set();
for(const record of latest) {
  assert.equal(record.known,"2026-12-26");
  assert.equal(Object.values(record.counts).reduce((a,b)=>a+b),record.total);
  assert.ok(record.formed<=record.accounts && record.accounts<=record.filed && record.filed<=record.known);
  for(const [status,count] of Object.entries(record.counts))
    assert.ok(record.charges.filter(c=>c.status===status).length<=count);
  for(const charge of record.charges) {
    assert.ok(record.formed<=charge.created && charge.created<=charge.delivered && charge.delivered<=record.known);
    assert.ok(charge.satisfied===null || charge.status==="Satisfied" &&
      charge.delivered<=charge.satisfied && charge.satisfied<=record.known);
    assert.ok(charge.source===record.register || charge.source.startsWith(record.register+"/"));
    assert.ok(Object.hasOwn(record.counts,charge.status));
    assert.ok([null,"Ordinary shares","Freehold property","Undertaking and assets"].includes(charge.collateral));
    assert.deepEqual(Object.keys(charge).sort(),
      ["collateral","created","delivered","provisions","satisfied","source","status","title"]);
    covered.add([record.id,charge.title,charge.created,charge.source].join("|"));
  }
}
assert.equal(covered.size,11);
assert.doesNotMatch(JSON.stringify(latest),/address|amount|officer|director|holder|balance|entitled|particulars|party/i);
// The separate authenticated packet still drops names, addresses and free text.
const restricted=UK.chargesPacket({checked:now,id:"00000001",total:1,charges:[{
  status:"part-satisfied",persons_entitled:[{name:"REDACT"}],description:"REDACT",
  address:"REDACT",particulars:"REDACT",fixed:null,floating:false
}]},"00000001");
assert.doesNotMatch(JSON.stringify(restricted),/REDACT/);
assert.equal(restricted.charges[0].status,"part-satisfied");
assert.equal(restricted.charges[0].fixed,null);
assert.equal(restricted.charges[0].floating,false);
console.log("UK dated public register, response scope, unknown flags and official charge receipts passed.");
