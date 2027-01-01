// Local synthetic journal. No account, broker, storage or price lookup.
const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const securityKey=r=>[r.cik,r.exchange,r.ticker].join(':');
const {lots,book,cash}=vm.runInNewContext(fs.readFileSync('research/investments.js','utf8')+
  ';({lots:investmentLots,book:investmentBook,cash:investmentCashPath})',{securityKey});
const issuer={cik:'0000000001',exchange:'TEST',ticker:'TEST'};
const date='2026-11-04', now=Date.parse(date);
const fill=(reference,day,quantity,price)=>({reference,executed_at_utc:'2026-11-0'+day+'T15:00:00.000Z',quantity,price,fee:1});
const item={...issuer,key:securityKey(issuer),id:'paper',choice:'invest',created_at_utc:'2026-11-01T00:00:00.000Z',
  review_date:'2026-12-01',cutoff:'2026-10-01',fills:[fill('buy',2,2,50)],sales:[fill('sale',3,1,64)]};
let count=0;
for (const target of ['decision','buy','sale']) {
  for (const [change,allow] of [[{},true],[{currency:'USD'},true],[{deleted:false,tombstone:false},true],
    [{currency:null},false],[{currency:'EUR'},false],[{currency:''},false],[{currency:'usd'},false],[{currency:0},false],
    [{deleted:true},false],[{tombstone:true},false]]) {
    const row=structuredClone(item);
    Object.assign(target==='decision'?row:target==='buy'?row.fills[0]:row.sales[0],change);
    const original=JSON.stringify(row);
    const entries=book([row],[issuer],date,date,now);
    if (allow) {
      const pos=lots(row,now);
      assert.equal(pos.cost,50.5);
      assert.equal(pos.realized,12.5);
      assert.equal(entries[0].position.cost,pos.cost);
      assert.equal(cash(entries,date).realized,pos.realized);
    } else {
      assert.throws(()=>lots(row,now),/status and currency/);
      assert.equal(entries[0].position,null);
      assert.ok(entries[0].notices.includes('Check confirmation status and currency.'));
      assert.throws(()=>cash(entries,date));
    }
    assert.equal(JSON.stringify(row),original);
    count++;
  }
}
console.log(JSON.stringify({synthetic:true,cases:count,legacyAndUSD:9,withheld:21}));
