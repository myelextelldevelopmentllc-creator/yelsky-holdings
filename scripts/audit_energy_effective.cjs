const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const run=vm.runInNewContext(fs.readFileSync("research/global_economy.js","utf8").split(";(() =>")[0]+";energyAssets");
const dates={start:"2023-04-01",known:"2023-05-01",end:null,source:"Synthetic"};
const a={...dates,id:"A",kind:"Refinery",name:"Alpha",aliases:[],coordinates:[[10,5]]};
const b={...a,id:"B",name:"Beta",coordinates:[[11,5]]};
const current={...dates,id:"L",company:"Operator",role:"Operator",asset:"A",cik:"0000000001"};
const moved={...current,asset:"B",start:"2025-07-01",known:"2025-05-01",end:"2025-08-01"};
const renamed={...a,name:"New",start:moved.start,known:moved.known};
let count=0;
for(const reverse of [false,true]) for(const [day,expected,name] of [
  ["2025-04-30",["Alpha"],"Alpha"],["2025-05-01",["Alpha"],"Alpha"],
  ["2025-06-30",["Alpha"],"Alpha"],["2025-07-01",["Beta"],"New"],
  ["2025-07-31",["Beta"],"New"],["2025-08-01",[],"New"]]){
  const arrange=list=>reverse?list.reverse():list;
  const {list}=run({assets:arrange([a,b,renamed]),links:arrange([current,moved])},day);
  assert.ok(list.some(row=>row.name===name));
  assert.deepEqual(Array.from(list).filter(item=>item.relationships.length).map(item=>item.name),expected);
  count++;
}
console.log(JSON.stringify({count,failed:0}));
