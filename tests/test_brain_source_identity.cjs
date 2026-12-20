const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const js=fs.readFileSync("research/brain.js","utf8");
const {valid,lexical,words,concepts}=vm.runInNewContext(
  'let brainSource="";'+js.slice(js.indexOf("function validBrainReviewDate("),
    js.indexOf("function initBrainSearchScope("))+
  "({valid:validBrainIndex,lexical:brainSearch,words:brainWordSearch,concepts:brainConceptRetrieve})");
const doc={document_id:"d",title:"Test report",source_path:"memo.pdf",version_sha256:"a".repeat(64)};
const first={...doc,chunk_id:"d:1",text:"Internet capital expenditures",publication_date:"2025-05-01"};
const next={...doc,chunk_id:"d:2",text:"Net profit"};
const other={...doc,document_id:"r",source_path:"other.pdf",chunk_id:"r:1",text:"Net loss",publication_year:2025};
const packet=(passages,documents)=>({format:"yelsky-brain-pilot-v1",passages,documents});
const entries=[first,next,other];
assert.equal(valid(packet(entries)),true);
assert.equal(valid(packet([first,next],[doc])),true);
assert.equal(valid(packet([{...first,title:"Page heading"}],[doc])),true);
assert.equal(valid(packet([next],[{...doc,publication_year:2025}])),true);
assert.equal(valid(packet([{...first,version_sha256:null}], [{...doc,version_sha256:null}])),true);
for(const d of [null,{},[],{documents:[]},packet([null]),packet([first],[null]),
    packet([first],[doc,doc]),packet([first,other],[doc]),packet([first,first]),
    packet([first,{...other,chunk_id:first.chunk_id}]),packet([next],[{...doc,version_sha256:"b".repeat(64)}]),
    packet([first],[{...doc,publication_date:"2025-04-30"}]),
    packet([first],[{...doc,publication_year:2024}]),packet([first],[{...doc,source_path:"wrong.pdf"}]),
    packet([first],false),packet([first],42),packet([first],[{...doc,title:""}])])
  assert.equal(valid(d),false);
for(const change of [{version_sha256:"b".repeat(64)},{version_sha256:undefined},{version_sha256:["a".repeat(64)]},
    {source_path:"different.pdf"},{chunk_id:""},{chunk_id:" "},{chunk_id:"x\ny"},{title:"other"},
    {publication_year:2026},{publication_date:"2025-05-02"},{publication_date:"2026-02-29"},
    {text:" "},{text:null},{document_id:" d"}])
  assert.equal(valid(packet([first,{...next,...change}])),false);
assert.equal(lexical("net",entries).length,3);
assert.equal(words("net",entries).length,2);
assert.equal(words("test net",entries,"d")[0].chunk_id,"d:2");
assert.equal(words("test net",entries,"r")[0].chunk_id,"r:1");
assert.equal(words("net expenditures",entries).length,0);
assert.equal(words("NET PROFIT",entries).length,1);
assert.equal(words("  ",entries).length,0);
assert.equal(words("   --- ",entries).length,0);
assert.equal(words("a".repeat(513),entries).length,0);
assert.equal(words("électricité",[{...next,text:"ÉLECTRICITÉ et gaz"}]).length,1);
assert.equal(words("profit",Array.from({length:30},(_,i)=>({...next,chunk_id:"d:"+i}))).length,20);
assert.equal(concepts("capex",entries,"2025-05-01").length,0);
assert.equal(concepts("capex",entries,"2025-05-02").length,1);
assert.equal(concepts("net profit",entries,"2026-01-01").length,0);
assert.equal(concepts("net loss",entries,"2026-01-01","d").length,0);
// Reviewed private snapshots retain their separate version and expiry filter.
const reviewed={...doc,review_until:"2026-12-20"};
const good={...first,review_until:reviewed.review_until,chunk_id:"d:"+doc.version_sha256+":1"};
const privateIndex={...packet([good],[reviewed]),coverage:{source:"private-kae",generated_on:"2026-12-19"}};
assert.equal(valid(privateIndex),true);
assert.equal(valid({...privateIndex,passages:[good,good]}),false);
