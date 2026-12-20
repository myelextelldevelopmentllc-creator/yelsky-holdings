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
console.log("UK dated public register, response scope, unknown flags and official charge receipts passed.");
