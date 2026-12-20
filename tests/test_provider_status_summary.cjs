const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const src=fs.readFileSync("research/interface.js","utf8");
const code=src.slice(src.indexOf("const publicSessionChecks="),src.indexOf("function renderDataHealth("));
const {record,rows,snapshot,render}=vm.runInNewContext(code+
  ";({record:publicFeedReceipt,rows:publicSessionRows,snapshot:providerSnapshotRows,render:renderProviderStatus})",{
    document:{getElementById:()=>null},
    interfaceNode:(tag,text)=>({tag,text,items:[],append(...values){this.items.push(...values);},
      setAttribute(){},replaceChildren(...values){this.items=values;}}),
    terminalTable:(headers,values)=>({headers,values})
  });
const forbidden="private-test-message";
assert.equal(rows().length,0);
record("/availability",401,"failed");
record("series/"+forbidden,200,"received",4);
assert.equal(rows().length,0);
record("series",200,"received",26,"2020-01-01T02:03:04Z");
assert.equal(rows()[0][3],"26 automated series");
assert.match(rows()[0][4],/2020-01-01 02:03:04 UTC · refresh overdue/);
record("series",200,"failed");
assert.equal(rows()[0][2],"Invalid response · HTTP 200");
assert.equal(rows()[0][3],"—");
assert.equal(rows()[0][4],"—");
record("series",403,"failed");
assert.equal(rows()[0][2],"Request failed · HTTP 403");
record("series",429,"quota");
assert.equal(rows()[0][5],"Retry time unknown");
record("series",undefined,"failed");
assert.equal(rows()[0][2],"Request failed");
record("series",200,"empty",0,Date.now()+150000);
assert.equal(rows()[0][3],"0 automated series");
assert.equal(rows()[0][4],"—");
const later=Date.now()+380501;
record("flights",503,"quota",null,null,later);
const flight=()=>rows().find(r=>r[0]==="Atlas · ADS-B");
assert.equal(flight()[2],"Quota reached · HTTP 503");
assert.equal(flight()[5],"Try after "+new Date(Math.ceil(later/1000)*1000).toISOString().slice(0,19).replace("T"," ")+" UTC");
record("flights",429,"quota",null,null,Infinity);
assert.equal(flight()[5],"Retry time unknown");
record("flights",200,"received",3,Date.now());
assert.equal(flight()[5],"—");
assert.equal(flight()[3],"3 recent positions at receipt");
record("trains",200,forbidden,-1,forbidden);
record("vessels",200,"received",12,Date.now());
assert.equal(rows().length,4);
assert.doesNotMatch(JSON.stringify(rows()),/private-test|availability|NaN|Infinity/);
const data={
  price_refresh:{status:"cached",provider_status:"access_denied",http_status:403,price_date:"2026-02-29",
    retrieved_at_utc:"2026-11-17T01:02:03.123456+00:00",symbols:0,message:forbidden},
  history_status:{status:"stale",requested:4,available:0,retrieved_at_utc:"2026-11-17T01:02:03"},
  extended_research:{status:forbidden,symbols:["MSFT",forbidden]},
  rows:[{ticker:"MSFT"}],
  provider_pilots:[null,{source:forbidden},{source:"GLEIF",indicator:forbidden},
    {source:"World Bank",indicator:"US annual population",status:"blocked",refresh_status:"blocked",
      refresh_reason:"optional provider release review pending",latest_value:12345,rows_cached:12345},
    {source:"GLEIF",indicator:"Global LEI entity identity candidates",status:"cached",rows_cached:0,
      source_last_updated:"2026-01-01",license_url:forbidden,rights:forbidden,attribution:forbidden,refresh_reason:forbidden}]
};
const result=snapshot(data);
assert.equal(result.rows.length,5);
assert.equal(result.rows[0][1],"Price refresh: cached");
assert.equal(result.rows[0][2],"HTTP 403 · Access denied");
assert.equal(result.rows[0][3],"2026-11-17 01:02:03 UTC");
assert.equal(result.rows[0][4],"0 symbols · —");
assert.equal(result.rows[1][1],"stale");
assert.equal(result.rows[1][3],"—");
assert.equal(result.rows[1][4],"0 / 4 symbols");
assert.equal(result.rows[2][1],"unknown");
assert.match(result.rows[3][2],/Release review pending/);
assert.match(result.rows[4][4],/0 cached rows/);
assert.match(result.notes[0],/MSFT/);
assert.doesNotMatch(JSON.stringify(result),/private-test|12345|2026-02-29/);
for(const [code,message] of [[401,"Authentication required"],[402,"Plan restriction"],
  [429,"Quota reached"],[500,"unknown"]]) {
  const output=snapshot({price_refresh:{http_status:code,status:"unavailable"}});
  assert.equal(output.rows[0][2],"HTTP "+code+" · "+message);
}
assert.equal(snapshot({provider_pilots:forbidden}).rows.length,3);
const host={append(panel){this.panel=panel;}};
render(host,data);
assert.equal(host.panel.id,"provider-status-summary");
assert.doesNotMatch(JSON.stringify(host),/private-test|authorization|Bearer|12345/);
assert.doesNotMatch(code,/fetch\(|localStorage|marketDevice|\/availability/);
// Failed, stale, empty, and over-quota receipts must never revive a value or reveal text.
const macro=()=>rows().find(r=>r[0]==="Macro · indicators");
record("series",200,"received",4,"2026-02-30T00:00:00Z",null,12.6);
const last=macro()[7];
assert.match(last,/ UTC$/);
assert.equal(macro()[4],"—");
assert.equal(macro()[6],"13 ms");
record("series",429,"received",9,"2025-09-05T01:02:03Z",later,37);
assert.equal(macro()[2],"Quota reached · HTTP 429");
assert.equal(macro()[3],"—");
assert.equal(macro()[4],"—");
assert.match(macro()[5],/^Try after /);
assert.equal(macro()[6],"37 ms");
assert.equal(macro()[7],last);
assert.match(rows(later+1000).find(r=>r[0]==="Macro · indicators")[5],/^Wait ended /);
for(const [http,amount] of [[401,3],[200,NaN],[200,3.5],[200,-1],[null,1],[200,0]]) {
  record("series",http,"received",amount,Date.now(),Infinity,forbidden);
  assert.equal(macro()[3],"—");
  assert.equal(macro()[4],"—");
  assert.equal(macro()[6],"—");
  assert.equal(macro()[7],last);
}
record("series",200,"empty",0,Date.now(),null,0);
assert.equal(macro()[7],last);
assert.equal(macro()[6],"0 ms");
assert.equal(macro()[3],"0 automated series");
assert.ok(result.rows.every(r=>r.length===8));
assert.equal(result.rows[0][5],"Grouped daily bars");
assert.equal(result.rows[0][6],"Server key status private");
assert.equal(result.rows[0][7],"Market display review required");
assert.equal(result.rows[4][7],"Source terms unverified");
assert.doesNotMatch(JSON.stringify(rows()),/private-test|authorization|Bearer|NaN|Infinity/);
console.log("Passive public feed outcomes, coverage, cooldown, UTC and safe fields passed.");
