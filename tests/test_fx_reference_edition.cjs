const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const src=fs.readFileSync("research/indicators.js","utf8");
const complete=JSON.parse(fs.readFileSync("research/fx_reference_editions.json","utf8"));
// Preserve the original assertions for the exact historical report packet.
const editions=complete.filter(e=>e.release<="2026-12-20");
const {book,cross}=vm.runInNewContext(src+";({book:officialFxBook,cross:officialFxCross})");
const all=book(editions,"2026-12-20");
assert.equal(all.length,66);
assert.equal(all.flatMap(entry=>entry.rows).filter(r=>r.value===null).length,69);
assert.equal(all.flatMap(entry=>entry.rows).filter(r=>r.value!==null).length,1455);
assert.equal(book(editions,"2026-09-20").length,0);
assert.equal(book(editions,"2026-09-21").length,5);
assert.equal(book(editions,"2026-12-13")[0].observation,"2026-12-04");
assert.equal(book(editions,"2026-12-14")[0].observation,"2026-12-11");
assert.equal(book(editions,"2026-12-17").length,65);
assert.equal(book(editions,"2026-12-18").length,66);
const fed=all[1],ecb=all[0];
assert.equal(fed.link,"https://www.federalreserve.gov/releases/h10/20261214/");
assert.equal(ecb.link,"https://www.ecb.europa.eu/stats/exchange/eurofxref/shared/pdf/2026/12/20261218.pdf");
assert.equal(fed.observation,"2026-12-11");
assert.equal(fed.release,"2026-12-14");
assert.equal(cross(fed,"USD","CAD").original,"1.4365");
assert.equal(cross(fed,"EUR","USD").original,"1.0790");
assert.equal(cross(fed,"NZD","USD").original,"0.5385");
assert.equal(cross(fed,"AUD","USD").original,"0.6528");
assert.equal(cross(fed,"GBP","USD").original,"1.2918");
assert.equal(cross(fed,"USD","JPY").original,"161.3300");
assert.equal(cross(fed,"USD","EUR").kind,"Reciprocal");
assert.equal(cross(fed,"EUR","CAD").kind,"Derived cross");
assert.equal(cross(fed,"EUR","CAD").expression,"1.4365 ÷ (1 ÷ 1.0790)");
assert.ok(Math.abs(cross(fed,"EUR","CAD").value-1.5499835)<1e-12);
assert.ok(Math.abs(cross(fed,"JPY","EUR").value-1/(161.33*1.0790))<1e-12);
assert.ok(Math.abs(cross(fed,"EUR","GBP").value-1.0790/1.2918)<1e-12);
assert.equal(cross(ecb,"EUR","USD").original,"1.0704");
assert.equal(cross(ecb,"EUR","GBP").original,"0.83648");
assert.equal(cross(ecb,"EUR","JPY").original,"172.87");
assert.ok(Math.abs(cross(ecb,"USD","JPY").value-172.87/1.0704)<1e-12);
assert.equal(cross(ecb,"RUB","EUR"),null);
assert.equal(cross(fed,"CAD","CAD"),null);
assert.equal(cross(null,"BAD","BAD"),null);
assert.equal(cross(fed,"USD","ZXX"),null);
for(const day of ["2026-10-12","2026-11-11","2026-11-26"]) {
  const missing=all.find(row=>row.observation===day);
  assert.equal(cross(missing,"EUR","CAD"),null);
  assert.equal(cross(missing,"USD","CAD"),null);
  assert.equal(cross(missing,"EUR","USD"),null);
}
assert.equal(cross(all.find(row=>row.observation==="2026-11-27"),"AUD","USD").original,"0.6645");
for(const entry of all) {
  const currencies=[entry.anchor,...entry.rows.map(r=>r.code)];
  for(const code of currencies.slice(1)) {
    const forward=cross(entry,entry.anchor,code),reverse=cross(entry,code,entry.anchor);
    if(entry.rows.find(r=>r.code===code).value===null) {
      assert.equal(forward,null);
      assert.equal(reverse,null);
    } else {
      assert.ok(Math.abs(forward.value*reverse.value-1)<1e-12);
      assert.ok(Boolean(forward.original)!==Boolean(reverse.original));
    }
  }
}
for(const mutate of [
  e=>e[0].link="https://example.invalid",e=>e[0].source="ECB New",e=>e[0].rates.pop(),
  e=>e[0].rates[0][1]=null,e=>e[0].dates[0]="2026-12-19",e=>e[1].dates.reverse(),
  e=>e[1].inverted.pop(),e=>e[1].anchor="GBP",e=>e[1].dates[0]="2026-11-31",
  e=>{const week=e.find(x=>x.release==="2026-10-13");week.release="2026-10-12";week.link=week.link.replace("20261013","20261012");},
  e=>e[1].dates[2]=e[1].dates[3],e=>e[1].rates[1][0]="AUD",e=>e[1].rates[1].pop(),
  e=>e.push(e[0]),e=>e[1].rates[4][1]="3.00",e=>e[1].rates[5][1]=true,e=>e[0].rates[2][1]="0.0000",
  e=>e[0].rates[3][1]="1e-7",e=>e[1].rates[2][1]="-2.0000",e=>e[1].release="2026-12-01"
]) {
  const changed=JSON.parse(JSON.stringify(editions));
  mutate(changed);
  assert.throws(()=>book(changed,"2026-12-20"));
}
for(const bad of [null,undefined,"","2026-11-31","2026-02-29","2026-12-20T00:00:00Z"])
  assert.throws(()=>book(editions,bad));

// Exercise selection, clearing and reopening independently of network services.
function control(type,text) {
  return {type,text,value:"",children:[],setAttribute(){},append(...kids){this.children.push(...kids);},
    get options(){return this.children;},validity:{valid:true},
    add(option){this.children.push(option);if(this.children.length===1)this.value=option.value;},
    replaceChildren(){this.children=[];this.value="";}};
}
const panel=control("section");
const show=vm.runInNewContext(src+";showOfficialFx",{
  tn:control,tb:(label,click)=>({label,click}),Option:function(text,value){this.text=text;this.value=value;},
  terminalTable:(headers,rows)=>({headers,rows}),connectedLink:(text,url)=>({text,url})
});
show(panel,editions,"2026-12-20");
const wrap=panel.children[0], controls=wrap.children[2],status=wrap.children[3],output=wrap.children[4];
const [day,source,base,quote]=controls.children.slice(0,4).map(x=>x.children[0]);
wrap.open=true;
wrap.ontoggle();
assert.equal(source.options.length,66);
assert.equal(status.textContent,"Published · 1.0704 USD per EUR");
source.value="H10-2026-12-11";
source.onchange();
quote.value="CAD";
quote.onchange();
assert.equal(status.textContent,"Derived cross · 1.5499835 CAD per EUR");
controls.children.at(-1).click();
assert.equal(base.value,"CAD");
assert.equal(quote.value,"EUR");
source.value="H10-2026-11-26";
source.onchange();
assert.ok(status.textContent.includes("No published rate"));
day.value="2026-09-20";
day.oninput();
assert.ok(source.disabled);
assert.equal(output.children.length,0);
day.value="2026-12-14";
day.oninput();
assert.equal(status.textContent,"Published · 1.0790 USD per EUR");
day.value="2026-12-31";
day.oninput();
assert.ok(source.disabled);
assert.equal(output.children.length,0);
console.log("H.10 and ECB published pairs, reciprocals, dated crosses and missing observations passed.");

// The new H.10 fixing and the ECB reference for 18 December coexist. One
// agency's date does not release the other agency's observations.
const {h10Amount:amount,h10HistoryCSV:history}=vm.runInNewContext(src+";({h10Amount,h10HistoryCSV})");
const expanded=book(complete,"2026-12-25"), weekly=expanded.filter(s=>s.source==="H10");
assert.equal(expanded.length,71);
assert.equal(weekly.length,70);
assert.equal(book(complete,"2026-12-20").length,66);
assert.equal(book(complete,"2026-12-21").length,71);
assert.equal(weekly[0].release,"2026-12-21");
assert.equal(weekly[0].observation,"2026-12-18");
assert.equal(weekly[0].link,"https://www.federalreserve.gov/releases/h10/20261221/");
assert.equal(cross(weekly[0],"EUR","USD").original,"1.0693");
assert.equal(cross(weekly[0],"USD","JPY").original,"161.6700");
assert.equal(cross(weekly[0],"USD","TWD").original,"33.1400");
assert.equal(cross(weekly[0],"GBP","USD").original,"1.2787");
assert.equal(amount(weekly[0],"EUR","USD","-12345678901234567890.12345678"),"-13201234449090123444.909012334854");
assert.equal(amount(weekly[0],"USD","JPY","0012.000"),"1940.04");
assert.equal(amount(weekly[0],"EUR","USD","-0.000"),"0");
assert.equal(amount(weekly[0],"EUR","USD","0.00000001"),"0.000000010693");
assert.equal(amount(ecb,"EUR","USD","100"),null);
assert.equal(amount(weekly[0],"EUR","JPY","100"),null);
assert.equal(amount(weekly[0],"USD","EUR","100"),null);
for(const bad of [1,null,true,"0x3","NaN","1e-999","1.00.00","1,234","=BAD"," 123","-","", "9".repeat(101)])
  assert.throws(()=>amount(weekly[0],"EUR","USD",bad),/decimal/);
let missingCount=0,verifiedCount=0;
for(const snapshot of weekly) for(const row of snapshot.rows){
  const {numerator:n,denominator:d,value:v}=row;
  const result=amount(snapshot,d,n,"10000");
  assert.equal(amount(snapshot,n,d,"1"),null);
  if(v===null){missingCount++;assert.equal(result,null);}
  else {
    verifiedCount++;
    assert.equal(result,BigInt(v.replace(".","")).toString());
    assert.equal(cross(snapshot,d,n).original,v);
  }
}
assert.equal(missingCount,69);
assert.equal(verifiedCount,1541);
const outputRows=history(weekly,"2026-12-21","EUR","JPY");
assert.equal(outputRows.length,71);
assert.equal(outputRows[1][10],"161.6700 ÷ (1 ÷ 1.0693)");
assert.equal(outputRows[1][11],"1.0693 USD per EUR");
assert.equal(outputRows[1][12],"161.6700 JPY per USD");
assert.equal(outputRows.slice(1).filter(r=>r[8]==="ND").length,3);
assert.throws(()=>history(expanded,"2026-12-21","EUR","JPY"),/H.10/);
assert.throws(()=>history(weekly,"2026-12-20","EUR","JPY"),/H.10/);
for(const change of [
 e=>e[0].rates[5][5]="1.0704",e=>e[1].rates[0][1]="1.0693",
 e=>e[0].rates.forEach(row=>row[2]=null),e=>e[0].inverted.reverse(),
 e=>e[0].link=e[2].link,e=>e[0].rates[4][2]="1.23",
 e=>e[0].dates[0]="2026-12-07",e=>e.shift(),e=>e.pop(),e=>e.push(e[0])
]) {
  const edited=structuredClone(complete);change(edited);
  assert.throws(()=>book(edited,"2026-12-21"),/validation|Incomplete|missing/);
}
const future=structuredClone(complete);
future[0].rates[5][1]="9.9999";
assert.equal(book(future,"2026-12-20").length,66);
console.log("All 1,541 H.10 direct amounts, 69 ND cells and original directions checked.");
