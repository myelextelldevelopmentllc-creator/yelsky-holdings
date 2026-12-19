const assert=require("node:assert/strict");
const fs=require("node:fs"), vm=require("node:vm");
const screen=vm.runInNewContext(fs.readFileSync("research/uk_screen.js","utf8")+";UKScreen");
const headers=screen.fields.slice(0,8).join(",")+"\r\n", date="2026-06-30";
const sample='00001234,"Example, ""test"" ltd",Private Limited Company,Active,England-Wales,01/07/2024,01110 - Crops,62012';
const data=screen.parse("\ufeff"+headers+[sample,"SC000001,Other Ltd,private-unlimited,,,,,",
  "00000019,PLC,PLC,Active,England,2020-02-29,,","00000020,Assumed Ltd,,,,,,"].join("\r\n"),date);
assert.equal(data.rows.length,2);
assert.equal(data.excluded,2);
const [a,b]=data.rows;
assert.equal(a.name,'Example, "test" ltd');
assert.equal(a.age,1);
assert.equal(b.age,null);
assert.equal(screen.filter(data.rows,{age:"new",sic:"011",status:"active",jurisdiction:"england-wales",form:"Private limited",query:"1234"})[0].id,a.id);
assert.equal(screen.filter(data.rows,{age:"new",sic:"62"}).length,1);
assert.equal(screen.filter(data.rows,{age:"new",status:"dissolved"}).length,0);
assert.equal(screen.filter(data.rows,{age:"unknown",missing:true,jurisdiction:"—"})[0].id,b.id);
assert.equal(screen.filter(data.rows,{missing:true}).length,1);
for (const [day,years] of [["2024-07-01",0],["2026-07-01",2]])
  assert.equal(screen.parse(headers+sample,day).rows[0].age,years);
for (const invalid of [headers+sample+"\n"+sample,headers+sample.replace("01/07/2024","2026-02-30"),
  headers+sample.replace("01/07/2024","2026-07-01"),headers+sample.replace("62012","6201oops"),
  headers+sample.replace("00001234","1234"),headers+sample.replace('""test""','"test"'),
  headers.replace("CompanyName","Address")+sample,headers.replace("CompanyStatus","CompanyName")+sample,
  headers+sample+",extra",headers+Array(5001).fill(sample).join("\n")])
  assert.throws(()=>screen.parse(invalid,date));
assert.throws(()=>screen.parse(headers+sample,"2999-12-31"));
const max=screen.parse(headers+Array.from({length:5000},(_,i)=>sample.replace("00001234",String(i+1).padStart(8,"0"))).join("\n"),date);
assert.equal(max.rows.length,5000);
assert.equal(max.rows[4999].id,"00005000");
console.log("UK extract validation, private forms, combined filters, coverage gaps, age and 5,000-row limit passed");
const record={id:"00445790",name:"Fixture",type:"ltd",status:"dissolved",sic:["01000","01100"],
  jurisdiction:"wales",formed:"2024-02-29",dissolved:"2025-01-01"};
const closed=screen.normalize(record,date,"Test");
assert.equal(closed.age,2);
assert.equal(screen.incomplete(closed),false);
assert.equal(screen.incomplete({...closed,dissolved:""}),true);
assert.deepEqual(JSON.parse(JSON.stringify(screen.events([a,b,closed]))),
  [{year:"2025",formed:0,dissolved:1},{year:"2024",formed:2,dissolved:0}]);
for(const change of [{status:"active"},{dissolved:"2023-01-01"},{dissolved:"2026-07-01"}])
  assert.throws(()=>screen.normalize({...record,...change},date,"Test"));
console.log("Dated registrations and dissolutions, missingness and multi-SIC counting passed");
