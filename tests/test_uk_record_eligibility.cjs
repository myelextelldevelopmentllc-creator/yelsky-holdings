"use strict";
const assert=require("node:assert/strict");
const fs=require("fs");
const vm=require("vm");
const src=fs.readFileSync("research/uk_screen.js","utf8");
const UKScreen=vm.runInNewContext(src+";UKScreen",{Date,Intl,Number,Error});
const checked=Date.now(), id="01234567";
const good={checked,matches:[{id,name:"Example Ltd",status:"active"}]};
assert.equal(UKScreen.searchPacket(good,"ex").matches[0].id,id);
assert.throws(()=>UKScreen.searchPacket({...good,checked:checked+120000},"ex"),/future|response/);
assert.throws(()=>UKScreen.searchPacket({checked,matches:[{id:"bad",name:"x",status:"active"}]},"ex"),/invalid/);
const profile={checked,id,profile:{id,name:"Example Ltd",type:"ltd",status:"active",jurisdiction:"england-wales",
  formed:"2020-01-01",sic:["62020"],nextAccounts:"2027-01-01",nextConfirmation:"2027-02-01"}};
const p=UKScreen.profilePacket(profile,id);
assert.equal(p.row.id,id);
assert.equal(p.row.form,"Private limited");
assert.equal(p.asOf,UKScreen.registerDate(checked));
assert.throws(()=>UKScreen.profilePacket({...profile,profile:{...profile.profile,id:"87654321"}},id),/match/);
assert.equal(UKScreen.profilePacket({...profile,profile:{...profile.profile,type:"plc"}},id).row,null);
assert.throws(()=>UKScreen.profilePacket({...profile,profile:{...profile.profile,formed:"2099-01-01"}},id),/future/);
const charge={number:1,status:"outstanding",type:"nature-of-charge",created:"2025-01-01",filed:"2025-01-02",fixed:true};
const cp=UKScreen.chargesPacket({checked,id,total:2,charges:[charge]},id);
assert.equal(cp.charges.length,1);
assert.equal(cp.charges[0].fixed,true);
assert.throws(()=>UKScreen.chargesPacket({checked,id,total:1,charges:[{...charge,filed:"2099-01-01"}]},id),/invalid date/);
assert.throws(()=>UKScreen.chargesPacket({checked,id:"87654321",total:1,charges:[charge]},id),/match|unavailable/);
assert.equal(UKScreen.chargesPacket({checked,id,total:0,charges:[]},id).charges.length,0);
const conflict=UKScreen.deadlines({status:"active",formed:"2020-01-01",nextAccounts:"2025-01-01",accountsOverdue:false},p.asOf);
assert.equal(conflict[0].state,"Check flag against date");
// Same shapes as the bounded Worker, including nulls, empty values and number types.
const fromWorker={...profile.profile,accountsFrom:"",accountsTo:"",accountsType:"",lastAccounts:"",
  dissolved:"",accountsConflict:false,accountsOverdue:null,confirmationOverdue:null};
const wrap=c=>UKScreen.profilePacket({checked,profile:{...fromWorker,...c}},id);
assert.equal(wrap({}).profile.accountsOverdue,null);
assert.equal(wrap({}).row.deadlines[0].source,"Not supplied");
assert.equal(wrap({type:"plc"}).profile.name,"Example Ltd");
assert.equal(wrap({type:undefined}).row,null);
assert.equal(wrap({status:""}).row.deadlines[0].state,"Check company status");
assert.equal(wrap({officer:"redacted"}).profile.officer,undefined);
for(const change of [{name:["x"]},{id:[id]},{sic:["62020","bad"]},{sic:"62020"},
  {formed:"2021-02-29"},{accountsTo:"2099-01-01"},{nextAccounts:"2027-02-29"},
  {accountsOverdue:0},{confirmationOverdue:"false"},{accountsConflict:[]},
  {status:"active\nok"},{type:5},{name:""},{jurisdiction:4}])
  assert.throws(()=>wrap(change));
const minimal={id,checked,total:37,charges:[{number:3,status:"satisfied",type:"",
  fixed:null,floating:null,allAssets:null,negativePledge:null,created:"",filed:"",satisfied:""}]};
const bounded=UKScreen.chargesPacket(minimal,id);
assert.equal(bounded.charges[0].number,3);
assert.equal(bounded.charges[0].floating,null);
const withCharge=details=>UKScreen.chargesPacket({...minimal,charges:[details]},id);
assert.equal(withCharge({number:null,status:"",type:""}).charges[0].number,null);
assert.equal(withCharge({number:1,status:"satisfied",address:"redacted"}).charges[0].address,undefined);
for(const invalid of [{number:"3"},{number:-1},{number:0},{number:1.5},{fixed:0},{allAssets:"no"},
  {created:"2026-02-29"},{satisfied:"2099-12-31"},{status:"garbage"},{type:"debt"}])
  assert.throws(()=>withCharge({...charge,...invalid}));
for(const packet of [{checked,id,total:37,charges:[]},{...minimal,total:0},{...minimal,id:[id]},
  {...minimal,charges:[charge,charge]},{...minimal,charges:Array(21).fill(charge)}])
  assert.throws(()=>UKScreen.chargesPacket(packet,id));
assert.throws(()=>UKScreen.searchPacket({...good,matches:[...good.matches,...good.matches]},"ex"));
const indicators=fs.readFileSync("research/indicators.js","utf8");
const start=indicators.indexOf("function chargeReview(");
const end=indicators.indexOf("\n}",start)+2;
assert.ok(start>=0 && end>start);
function el(tag,text) {
  return {tag,text,children:[],value:"",append(...items){this.children.push(...items);},
    add(option){this.children.push(option);},setAttribute(){},replaceChildren(...items){this.children=items;}};
}
const review=vm.runInNewContext(indicators.slice(start,end)+"\nchargeReview",{
  tn:el,tb:name=>el("button",name),connectedLink:(a,url)=>({a,url}),Option:function(){},
  terminalTable:(headers,lines)=>({headers,lines})});
const panel=JSON.stringify(review(bounded,"https://find-and-update.company-information.service.gov.uk/"));
assert.match(panel,/Charge · 3 · satisfied/);
assert.match(panel,/1 returned of 37/);
assert.match(panel,/Partial coverage/);
assert.match(panel,/01234567\/charges/);
console.log("UK lookup, screener eligibility, date, charge and coverage checks passed.");
