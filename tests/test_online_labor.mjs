import assert from "node:assert/strict";
import worker from "../cloudflare/quotes.mjs";
const site="https://yelsky-holdings-research.myel-extelldevelopmentllc.workers.dev";
const fields=["openings","hires","separations","quits","layoffs","otherSeparations"];
const complete=Object.fromEntries(fields.flatMap(name=>[name,name+"Rate"]).map(k=>[k,[["2024-12",0]]]));
const checked="2025-02-01T00:00:00.000Z";
function get(series,path="series",origin=site) {
  const request=new Request("https://example.test/"+path,{headers:{Origin:origin}});
  return worker.fetch(request,{SOURCE_REPORT:JSON.stringify({checked,sources:{BLS:"private"},series})});
}
const res=await get({...complete,diagnostic:[["2024-12",13]]});
assert.equal(res.status,200);
assert.deepEqual(await res.json(),{checked,series:complete});
assert.equal((await get(complete,"availability")).status,401);
assert.equal((await get(complete,"series","https://example.org")).status,403);
for(const invalid of [[["2024-12",-1]],[["2024-12",101]],[["2025-02",3]],
  [["2024-11",0],["2024-11",1]],[["2024-12",0],["2024-11",1]],[["2024-12-01",2]]]) {
  const body=await (await get({openingsRate:invalid,hires:complete.hires})).json();
  assert.deepEqual(body.series,{hires:complete.hires});
}
console.log("12 public JOLTS fields, timing, validation, private diagnostics and origin isolation passed");
