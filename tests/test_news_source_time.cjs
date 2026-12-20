const fs=require("node:fs"),assert=require("node:assert/strict");
const source=fs.readFileSync("research/market_views.js","utf8");
const a=source.indexOf("function newsInstant("),b=source.indexOf("function newsReaderControl(",a);
assert(a>=0 && b>a);
const {snapshot,article,summary}=Function(source.slice(a,b)+
  ";return {snapshot:newsSnapshot,article:displayedArticle,summary:newsSummary};")();
const checked="2026-12-20T03:30:00+00:00",now=Date.parse(checked),cutoff="2026-12-20";
const url="https://publisher.example/source";
const item={title:" Earnings posted ",publisher:" Example ",published_at_utc:"2026-12-20T02:12:01.000123Z",
  url,tickers:["ABC","D.F","XY-Z"],summary:"Summary",image_url:null};
const good={status:"available",retrieved_at_utc:checked,items:[item],
  providers:[{provider:"Example",status:"available"},null,{status:"invalid",provider:5}]};
// Link safety uses the production URL policy in the browser suite. Isolate the
// date/field contract here so this test can also run in a pure JS interpreter.
const read=(feed,day=cutoff,at=now)=>snapshot(feed,day,at,link=>link===url);
const result=read(good);
assert.equal(result.status,"available");
assert.equal(result.items[0].title,"Earnings posted");
assert.equal(result.items[0].publisher,"Example");
assert.equal(result.items[0].url,url);
assert.equal(result.items[0].provider,null);
for (const [provider,expected] of [["  Wire A  ","Wire A"],[" ",null],[42,null],[["Wire A"],null],["a".repeat(121),null]]) {
  const story=read({...good,items:[{...item,provider}]}).items[0];
  assert.equal(story.provider,expected);
  assert.equal(story.publisher,"Example");
}
assert.deepEqual(result.items[0].tickers,item.tickers);
assert.equal(summary(result.items[0]),"Summary");
assert.equal(summary({...result.items[0],summary:"EARNINGS POSTED"}),null);
assert.equal(item.title," Earnings posted ");
assert.equal(result.retrieved_at_utc,checked);
assert.equal(result.providers.length,1);
for(const status of ["access_denied","empty","rate_limited","unavailable","stale","unconfigured"]) {
  const packet=read({...good,status});
  assert.equal(packet.status,status);
  assert.equal(packet.items.length,0);
}
assert.equal(read(null).status,"unconfigured");
for(const invalid of [true,{},[],{...good,items:"invalid"},{...good,items:new Array(101)},
    {...good,status:"constructor"},{...good,status:"debug text"}]) assert.equal(read(invalid).status,"unavailable");
for(const stamp of [null,0,{},["2026-12-20"],"2026-02-30T01:00:00Z","2026-12-21T24:00:00Z",
  "2026-12-20T03:35:01Z","2026-12-20T03:30:00","2026-12-20"])
  assert.equal(read({...good,retrieved_at_utc:stamp}).status,"unavailable");
assert.equal(read(good,"2026-12-19").status,"after_cutoff");
assert.equal(read(good,"2026-11-31").status,"unavailable");
assert.equal(read(good,cutoff,now+10800000).items.length,1);
assert.equal(read(good,cutoff,now+10800001).status,"stale");
assert.equal(read(good,cutoff,now+10800001).items.length,0);
for(const bad of [null,{},...[
    {title:null},{title:"  "},{title:"a".repeat(501)},{publisher:12},{publisher:" "},
    {url:"http://example.org"},{url:null},{published_at_utc:"2026-12-20T03:30:01Z"},
    {published_at_utc:"2026-02-31T04:00:00Z"},{published_at_utc:"2026-12-06T03:29:59Z"},
    {published_at_utc:"2026-12-19"}].map(x=>({...item,...x}))]) {
  const packet=read({...good,items:[bad,item,item]});
  assert.equal(packet.rejected,2);
  assert.equal(packet.items.length,1);
  assert.equal(packet.items[0].title,"Earnings posted");
}
const suspect=read({...good,items:[{...item,summary:{},tickers:"ABC",image_url:4}]}).items[0];
assert.deepEqual(suspect.tickers,[]);
assert.equal(suspect.summary,null);
assert.equal(suspect.image_url,null);
assert.deepEqual(read({...good,items:[{...item,tickers:["ABC","abc","a b",null,2]}]}).items[0].tickers,["ABC"]);
assert.equal(read({...good,items:[{...item,published_at_utc:"2026-12-06T03:30:00Z"}]}).items.length,1);
const cleared={text:"Synthetic licensed-text fixture",credit:"Example",display_until_utc:"2026-12-20T04:00:00Z"};
assert.equal(article(cleared,now).credit,"Example");
assert.equal(article(cleared,Date.parse(cleared.display_until_utc)),null);
for(const bad of [{credit:" "},{credit:[]},{credit:"A".repeat(301)},{text:null},{text:" "},
  {text:"A".repeat(60001)},{display_until_utc:"invalid"},{display_until_utc:checked}])
  assert.equal(article({...cleared,...bad},now),null);
assert.equal(read({...good,items:[{...item,authorized_article:{...cleared,text:42}}]}).items[0].authorized_article,null);
console.log("News eligibility, malformed row isolation, timestamps, credits and display expiry passed.");
