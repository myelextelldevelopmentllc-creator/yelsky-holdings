const fs=require("node:fs"),assert=require("node:assert/strict"),vm=require("node:vm");
const src=fs.readFileSync("research/global_economy.js","utf8");
const scan=vm.runInNewContext(src.slice(src.indexOf("function globalRelease("))+";globalRelease");
const units=["tonnes","TEU","m³"];
let checked=0;
for(const unit of units) for(const cargoUnit of units) {
  const row={id:"Control",public:true,imo:"1234567",date:"2025-01-31",published:"2025-02-02",
    known:"2025-02-03",citation:"Synthetic",registry:"Control",flag:"XX",capacity:150,
    capacityBasis:"Disclosed",parties:[],cargoClass:"Control",low:45,high:150,cargoUnit,cargoMethod:"Control",notice:null};
  const run=v=>scan({mode:"Commercial fleet",source:"Control",basis:"Synthetic",edition:"Control",
    unit,permitted:true,commercialOnly:true,rows:[{...row,...v}]},"2025-05-01",new Set());
  for(const extra of [{},{low:null,high:null},{capacity:null},{low:0,high:0,capacity:0},{high:138}]){
    assert.equal(run(extra).rows.length,1);checked++;
  }
  for(const high of [150.00000000000003,190]){
    if(unit===cargoUnit) assert.throws(()=>run({high}),/bounds/);
    else assert.equal(run({high}).rows.length,1);
    checked++;
  }
}
console.log(JSON.stringify({checked,failed:0}));
