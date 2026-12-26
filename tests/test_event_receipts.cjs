const assert=require("node:assert/strict"), test=require("node:test"), vm=require("node:vm"), fs=require("node:fs");
const {rows,csv}=vm.runInNewContext(fs.readFileSync("research/model_suite.js","utf8")+
  ";({rows:actionReceiptRows,csv:actionReceiptCSV})");
const cutoff="2026-12-25";
const read=(query="",before=cutoff,history=false,kind="")=>rows(cutoff,before,{query,history,kind});
const dayAfter=date=>new Date(Date.parse(date)+86400000).toISOString().slice(0,10);
const values=(rows,key)=>Array.from(rows,r=>r[key]);
const validDay=date=>new Date(date).toISOString().slice(0,10)===date;

test("cutoff applies before revision selection, including links, notes and raw CSV fields",()=>{
  for(const bad of ["",null,42,"0000-01-01","2026-02-29","2025-11-31","2026-1-01","2026-12-26","2026-12-25T00:00:00Z"])
    assert.throws(()=>rows(cutoff,bad),/valid filing cutoff/);
  assert.throws(()=>rows("2026-02-29","2026-02-28"),/valid filing cutoff/);
  assert.equal(read("","2020-10-26",true).length,0);
  const history=read("",cutoff,true);
  assert.equal(history.length,22);
  assert.equal(read().length,16);
  assert.equal(new Set(values(history,"cik")).size,5);
  assert.equal(new Set(values(history,"accession")).size,11);
  for(const filing of history) {
    const excluded=read("",filing.filed,true), rendered=JSON.stringify([excluded,csv(excluded)]);
    assert.ok(!rendered.includes(filing.accession) && !rendered.includes(filing.accession.replaceAll("-","")));
    assert.ok(excluded.every(r=>r.filed<filing.filed && !Object.hasOwn(r,"editions")));
    const included=read("",dayAfter(filing.filed)).filter(r=>r.action_id===filing.action_id);
    assert.equal(included.length,1);
    assert.equal(included[0].accession,filing.accession);
    assert.equal(included[0].edition,"Latest by cutoff");
  }
});

test("the TCF amendment only corrects the record date for two distinct instruments",()=>{
  const original=read("19612","2020-10-28",true);
  assert.deepEqual(values(original,"ticker"),["TCF","TCFCP"]);
  assert.ok(original.every(r=>r.record_date==="2020-11-16" && !r.prior_accession && !r.correction_announced));
  assert.doesNotMatch(JSON.stringify(original),/2020-11-13|correc|Earlier filing|0000019612-20-000193/);
  const corrected=read("0000019612","2020-10-29");
  for(const [i,r] of corrected.entries()) {
    assert.equal(r.form,"8-K/A");
    assert.equal(r.accession,"0000019612-20-000193");
    assert.equal(r.correction_announced,"2020-10-27");
    assert.equal(r.record_date,"2020-11-13");
    assert.equal(r.scheduled_payment_date,"2020-12-01");
    assert.equal(r.ex_date,undefined);
    assert.equal(r.prior_accession,original[i].accession);
    assert.equal(r.original_index,original[i].index_url);
    for(const key of ["ticker","instrument","action_id","basis","currency","amount_per_share"])
      assert.equal(r[key],original[i][key]);
  }
  assert.deepEqual(values(corrected,"amount_per_share"),["0.35","0.35625"]);
  assert.equal(read(" tcf ")[0].basis,"Common share");
  assert.equal(read("tcfcp")[0].basis,"Depositary share");
  assert.match(read("TCFCP")[0].instrument,/1\/1,000/);
  assert.deepEqual(values(read("TCF",cutoff,true),"edition"),["Latest by cutoff","Earlier filing"]);
});

test("issuer split evidence separates approval, effectiveness, distribution and expected trading",()=>{
  const split=before=>read("nvda",before,false,"Forward split")[0];
  const announcement=split("2024-06-07"), effective=split("2024-08-28"), delivered=split("2024-08-29");
  assert.equal(announcement.evidence,"Announced");
  assert.equal(effective.evidence,"Effective");
  assert.equal(delivered.evidence,"Distribution confirmed");
  assert.deepEqual([announcement.effectiveness,announcement.distribution],["Expected","Scheduled"]);
  assert.deepEqual([effective.effectiveness,effective.distribution],["Confirmed","Scheduled"]);
  assert.deepEqual([delivered.effectiveness,delivered.distribution],["Confirmed","Confirmed"]);
  assert.equal(delivered.prior_accession,effective.accession);
  assert.equal(delivered.prior_index,effective.index_url);
  assert.equal(delivered.original_index,announcement.index_url);
  assert.deepEqual([announcement.new_shares,announcement.old_shares],[10,1]);
  assert.deepEqual([delivered.record_date,delivered.distribution_date,delivered.expected_trading_date],
    ["2024-06-06","2024-06-07","2024-06-10"]);
  assert.equal(delivered.ex_date,undefined);
  const [cash]=read("nvda",cutoff,false,"Cash dividend");
  assert.equal(cash.accession,announcement.accession);
  assert.deepEqual([cash.amount_per_share,cash.alternate_amount,cash.scheduled_payment_date],["0.10","0.01","2024-06-28"]);
  assert.match(cash.alternate_basis,/Post-split/);
  assert.equal(cash.evidence,"Announced");
  const [ge]=read("GE","2021-07-30");
  assert.equal(read("GE","2021-06-21").length,0);
  assert.deepEqual([ge.approved,ge.announced,ge.filed],["2021-05-04","2021-06-18","2021-06-21"]);
  assert.deepEqual([ge.new_shares,ge.old_shares],[1,8]);
  assert.equal(ge.evidence,"Approved");
  assert.equal(read("GE","2021-07-31")[0].evidence,"Effective");
  assert.match(read("GE")[0].primary_url,/\/40545\/000120677421001925\/ge3936671-8k\.htm$/);
  assert.equal(read("GE",cutoff,false,"Forward split").length,0);
});

test("MAIN tracks each payout separately and dates alone never confirm a payment",()=>{
  const first=read("MAIN","2026-11-03");
  assert.deepEqual(values(first,"ex_date"),["2026-09-21","2026-10-08","2026-11-06","2026-12-08"]);
  assert.deepEqual(values(first,"record_date"),values(first,"ex_date"));
  assert.deepEqual(values(first,"scheduled_payment_date"),["2026-09-28","2026-10-15","2026-11-13","2026-12-15"]);
  assert.ok(first.every(r=>r.declared==="2026-08-03" && r.announced==="2026-08-04" && r.evidence==="Declared"));
  assert.ok(read("MAIN","2026-11-05").every(r=>r.evidence==="Declared"));
  const current=read("MAIN","2026-11-06");
  assert.equal(current.length,8);
  assert.deepEqual(values(current.filter(r=>r.evidence!=="Declared"),"scheduled_payment_date"),["2026-09-28"]);
  const future=current.filter(r=>r.declared==="2026-11-02");
  assert.deepEqual(values(future,"amount_per_share"),["0.30","0.27","0.27","0.27"]);
  assert.deepEqual(values(future,"scheduled_payment_date"),["2026-12-28","2027-01-15","2027-02-12","2027-03-15"]);
  assert.deepEqual(values(future,"ex_date"),["2026-12-18","2027-01-08","2027-02-05","2027-03-08"]);
  assert.equal(read("MAIN").filter(r=>r.evidence==="Declared").length,7);
});

test("currency elections and preferred classes remain distinct at full precision",()=>{
  assert.equal(read("AQN","2026-11-06").length,0);
  const [common,a,d]=read("1174169");
  assert.deepEqual([common.currency,common.amount_per_share,common.alternate_currency,common.alternate_amount],
    ["USD","0.0650","CAD","0.0907"]);
  assert.match(common.alternate_basis,/election/);
  assert.equal(read("AQN").length,1);
  assert.deepEqual([a.currency,a.amount_per_share,d.currency,d.amount_per_share],["CAD","0.41100","CAD","0.42831"]);
  assert.equal(read("aqn.pr.d")[0].instrument,d.instrument);
  assert.ok(!a.alternate_amount && !d.alternate_amount && !common.ex_date);
  for(const q of ["AQ","AQN.PR","11741690","00001174169","1.174169e6","-1174169","GE/","TCF.P","<script>"])
    assert.equal(read(q).length,0);
});

test("every exported field and source is tied to the visible action, issuer and SEC accession",()=>{
  const chosen=read("",cutoff,true), [fields,...data]=csv(chosen);
  assert.equal(data.length,chosen.length);
  assert.equal(fields.length,new Set(fields).size);
  for(const [i,r] of chosen.entries()) {
    assert.ok(Object.keys(r).every(key=>fields.includes(key)));
    for(const [j,key] of fields.entries()) assert.equal(data[i][j],r[key]??"");
    for(const key of ["filed","announced","declared","approved","correction_announced","scheduled_payment_date",
      "effective_date","distribution_date","expected_trading_date","ex_date","record_date"]) if(r[key]) assert.ok(validDay(r[key]));
    assert.ok(r.announced<=r.filed && r.filed<r.filed_before);
    assert.match(r.cik,/^\d{10}$/);
    assert.match(r.accession,/^\d{10}-\d{2}-\d{6}$/);
    const base="https://www.sec.gov/Archives/edgar/data/"+Number(r.cik)+"/"+r.accession.replaceAll("-","")+"/";
    assert.equal(r.index_url,base+r.accession+"-index.htm");
    for(const url of [r.primary_url,r.exhibit_url].filter(Boolean)) {
      assert.ok(url.startsWith(base));
      assert.match(url.slice(base.length),/^[a-z0-9_-]+\.htm$/);
    }
    const prior=chosen.find(p=>p.action_id===r.action_id && p.accession===r.prior_accession);
    if(r.prior_accession) assert.ok(prior && prior.filed<r.filed && prior.cik===r.cik && prior.index_url===r.prior_index);
    else assert.equal(r.original_index,r.index_url);
  }
});

test("filing dates, forms, issuer paths and exhibit names match the reviewed SEC index references",()=>{
  const sources=fs.readFileSync("docs/EVENT_RECEIPTS.md","utf8").split("\n").filter(l=>l.includes("www.sec.gov/Archives/"));
  assert.equal(sources.length,11);
  for(const r of read("",cutoff,true)) {
    const matches=sources.filter(l=>l.includes("["+r.accession+"]("+r.index_url+")"));
    assert.equal(matches.length,1);
    assert.ok(matches[0].includes(r.filed) && matches[0].includes("["+r.form+"]("+r.primary_url+")"));
    assert.equal(matches[0].includes("[Exhibit "),!!r.exhibit_url);
    if(r.exhibit_url) assert.ok(matches[0].includes("]("+r.exhibit_url+")"));
  }
});
