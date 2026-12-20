const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {book,cash}=vm.runInNewContext(fs.readFileSync("research/investments.js","utf8")+
  ";({book:investmentBook,cash:investmentCashPath})",{securityKey:r=>[r.cik,r.exchange,r.ticker].join(":")});
const today="2026-12-19",now=Date.parse(today);
const a={cik:"0000320193",ticker:"AAPL",exchange:"NASDAQ"};
const b={cik:"0000789019",ticker:"MSFT",exchange:"N"};
const fill=(d,quantity,price,fee,reference)=>({executed_at_utc:"2026-10-"+d+"T14:00:00.000Z",quantity,price,fee,reference});
const decision=(r,id,fills,sales)=>({...r,id,key:[r.cik,r.exchange,r.ticker].join(":"),choice:"invest",
  created_at_utc:"2026-10-01T00:00:00.000Z",review_date:today,cutoff:"2026-10-10",fills,sales});
const x=decision(a,"A",[fill(12,2,70,1,"a2"),fill(10,2,50,1,"a1")],[fill(13,3,60,2,"a3")]);
const y=decision(b,"B",[fill(11,0.25,100,1,"b1")],[fill(13,0.25,90,1,"b2")]);
const read=(records,rows=[a,b],day=today)=>cash(book(records,rows,today,today,now),day);
const before=JSON.stringify([x,y]), all=read([y,x]);
assert.equal(all.events.map(e=>e.fill.reference).join(","),"a1,b1,a2,a3,b2");
assert.equal(all.events.map(e=>e.cumulative).join(","),"-101,-127,-268,-90,-68.5");
assert.equal(all.buys,265);
assert.equal(all.sales,202.5);
assert.equal(all.fees,6);
assert.equal(all.cost,70.5);
assert.equal(all.cash,-68.5);
assert.equal(all.realized,2);
assert.equal(all.events[3].matched.length,2);
assert.equal(all.events[3].basis,171.5);
assert.equal(all.events[4].gain,-4.5);
assert.equal(all.events[4].matched[0].reference,"b1");
assert.equal(read([x]).realized,6.5);
assert.equal(read([x],[a],"2026-10-09").events.length,0);
const interim=read([y,x],[a,b],"2026-10-12");
assert.equal(interim.realized,0);
assert.equal(interim.cost,268);
assert.equal(interim.cash,-268);
assert.equal(JSON.stringify([x,y]),before);
for(const bad of [{...x,currency:"EUR"},{...x,deleted:true},{...x,choice:"watch"},
  {...x,fills:[{...x.fills[0],fee:-1},x.fills[1]]},{...x,fills:[{...x.fills[0],tombstone:true},x.fills[1]]},
  {...x,sales:[fill(13,5,50,1,"over")]},{...x,sales:[fill(13,1,50,1,"b2")]}])
  assert.throws(()=>read([bad,y]));
assert.throws(()=>read([x],[b]),/Reconcile/);
assert.throws(()=>read([x],[a,a]),/Reconcile/);
assert.throws(()=>read([x],[a],"2026-02-30"),/execution date/);
const flat=read([decision(a,"F",[fill(10,0.1,0.2,0,"f1")],[fill(11,0.1,0.2,0,"f2")])]);
assert.equal(flat.cost,0);
assert.equal(flat.cash,0);
assert.equal(flat.realized,0);
const parallel=decision(a,"C",[fill(10,1,1,0,"c1")],[fill(11,1,5,0,"c2")]);
const paired=read([parallel,x]);
assert.equal(paired.realized,10.5);
assert.equal(paired.events.find(e=>e.fill.reference==="c2").matched[0].reference,"c1");
console.log("Private confirmation history, through dates, fees, FIFO, malformed records and listing boundaries passed.");
