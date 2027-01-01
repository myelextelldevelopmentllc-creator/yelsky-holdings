const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const code=fs.readFileSync("research/terminal.js","utf8");
const api=vm.runInNewContext(code.slice(code.indexOf("function filedRecords("),code.indexOf("function mountIssuerRelationships("))+
  ";({issuerRelationships,relationshipIssuers})");
const records=JSON.parse(fs.readFileSync("research/issuer_relationships.json"));
const run=rows=>api.issuerRelationships(rows,"2026-12-31","2026-12-30");
assert.equal(run(records).length,records.length);
let count=0;
for(const record of records) {
  assert.equal(run([record])[0].cik,record.cik);
  for(const cik of Object.keys(api.relationshipIssuers).filter(c=>c!==record.cik)){
    assert.throws(()=>run([{...record,cik}]));count++;
  }
  assert.equal(run([{...record,document:"replacement.htm",cik:"0001490281"}]).length,0);count++;
  assert.throws(()=>run([{...record,kind:record.kind==="ventures"?"competition":"ventures"}]));count++;
  if(record.kind!=="subsidiaries") continue;
  for(const parent of [record.direct,api.relationshipIssuers[record.cik]]){
    for(const alias of [parent,parent.toUpperCase(),parent.toLowerCase().replace(/[.,]/g,"")]){
      const copy=structuredClone(record);
      copy.entities[0][0]=alias;
      assert.throws(()=>run([copy]));count++;
    }
  }
}
console.log(JSON.stringify({count,failed:0,originals:records.length}));
