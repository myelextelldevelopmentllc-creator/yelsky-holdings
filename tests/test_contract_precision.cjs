const fs = require("fs"),
  vm = require("vm"),
  assert = require("assert/strict");
const box = {URL};
vm.createContext(box);
vm.runInContext(
  fs.readFileSync("research/terminal_math.js", "utf8") +
    ";globalThis.TM=TerminalMath;",
  box,
);
const a = {cik:"0000320193",party:"Fictional",id:"P1",direction:"purchase",start:"2024-01-01",
  end:"2025-01-01",known:"2024-01-02",reviewed:"2024-01-05",reviewer:"Analyst",status:"confirmed",
  citation:"Contract section 3",url:"https://example.invalid/a",currency:"USD",value:100,
  sourcing:"sole",country:"US",commodity:"Copper",regulation:"Rule 1",transport:"Rail",government:"Local"};
const peer="0000789019", shock="0000000111", intermediary="0000000222", third="0000000333";
const filters={cik:a.cik,through:"2024-01-05",dimension:"country",direction:"purchase"};
const first={...a,basis:"Synthetic",complete:true,partyCik:shock,linkCitation:"Test"};
const second={...first,id:"P2",partyCik:intermediary,value:300,country:"GB"};
const rows=[first,second,{...first,cik:peer,value:500},{...first,cik:intermediary,value:200},
  {...second,cik:intermediary,partyCik:third,value:300}];
const scope=(data)=>box.TM.contractScope(data,filters).groups;
const row=(id,value,country,props={})=>({...first,id,value,country,...props});
const data=[row("A",.1,"US"),row("B",.2,"US"),row("C",.3,"GB"),row("D",.2,"CA"),
  row("E",null,"MX"),row("F",.0001,"DE",{currency:"EUR",basis:"Foreign"}),row("G",0,"CN")];
const g=scope(data);
assert.equal(g[0].value,.3);
assert.equal(g[0].known,2);
assert.ok(Math.abs(g[0].share-.375)<1e-12);
assert.deepEqual(Array.from(g,r=>r.rank),[1,1,3,null,4,1]);
assert.equal(g[5].share,1);
assert.equal(g[3].value,null);
assert.equal(scope([data[6]])[0].rank,null);
assert.equal(scope([row("H",.0001,"GB"),row("J",.0002,"GB")])[0].value,.0003);
assert.equal(scope([row("A",1e15,"US")])[0].value,1e15);
assert.throws(()=>scope([row("A",1e15,"US"),row("B",.0001,"CA")]),/precision/);
assert.throws(()=>scope(Array.from({length:10},(_,i)=>row(String(i),1e15,"US"))),/precision/);
for(const value of [.00001,1e-7,1.00001]) assert.throws(()=>scope([row("A",value,"US")]),/four decimal/);
for(const basis of [null,"Ceiling",false,""," Other "]) assert.throws(()=>scope([data[0],row("B",1,"GB",{basis})]),/basis/);
assert.equal(box.TM.contractPacket('[{"value":0.0101}]')[0].value,.0101);
assert.throws(()=>box.TM.contractPacket('[{"value":999999999999999.0001}]'));
assert.throws(()=>box.TM.contractPacket('[{"value":0.00001}]'));
const compare=(book)=>box.TM.contractComparison(book,filters,peer,shock,50);
const split=[...rows.slice(0,3),{...rows[3],value:.1},{...rows[3],id:"P1b",value:.2},{...rows[4],value:.3}];
assert.equal(compare(split).scenarios[0].indirect,18.75);
assert.equal(compare(split).scenarios[0].total,31.25);
assert.throws(()=>compare([...rows.slice(0,3),{...rows[3],value:1e15},{...rows[4],value:.0001}]),/precision/);
