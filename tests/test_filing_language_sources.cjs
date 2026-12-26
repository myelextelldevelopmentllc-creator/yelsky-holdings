const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=fs.readFileSync("research/terminal.js","utf8");
const records=JSON.parse(fs.readFileSync("research/filing_language_sources.json","utf8"));
const read=vm.runInNewContext(src.slice(src.indexOf("function filedRecords("),
  src.indexOf("function mountFilingLanguages("))+";pairedFilingSections");
const limit="2026-12-20";
assert.equal(read(records,limit,"2017-04-27").length,0);
assert.equal(read(records,"2017-04-28","2017-04-28").length,0);
assert.equal(read(records,limit,"2017-04-28").length,1);
assert.equal(read(records,limit,"2017-10-29").length,1);
const [bit,sen]=read(records,limit,"2017-10-30");
assert.equal(bit.form,"20-F");
assert.equal(bit.sections[0].zh,"2006年 月 日");
assert.equal(bit.sections[0].en,"March 9, 2006");
assert.equal(bit.effective,null);
assert.equal(bit.opening_zh,"2006");
assert.equal(bit.opening_en,"2006-03-09");
assert.equal(bit.party_a[1],"Beijing Bitauto Internet Information Company");
assert.equal(bit.party_b[1],"Beijing C&I Advertising Company Limited");
assert.match(bit.sections[0].note,/leaves month and day blank/);
assert.equal(bit.source,"https://www.sec.gov/Archives/edgar/data/1499781/000114420417023266/v462190_ex4-46.htm");
assert.equal(sen.source,"https://www.sec.gov/Archives/edgar/data/1711012/000157104917008361/t1702779_ex10-1.htm");
assert.equal(sen.index,"https://www.sec.gov/Archives/edgar/data/1711012/000157104917008361/0001571049-17-008361-index.htm");
assert.equal(sen.sections[0].zh,"2017年9月18日");
assert.equal(sen.sections[0].en,"September 18, 2017");
assert.equal(sen.effective,"2017-09-18");
assert.equal(sen.party_a[0],"四川森淼泽成商务咨询有限公司");
assert.equal(sen.party_b[0],"四川森淼融联科技有限公司");
for(const doc of [bit,sen]) {
  assert.equal(doc.sections.length,5);
  for(const section of doc.sections) {
    for(const [link,text] of [[section.original,section.zh],[section.english,section.en]]) {
      assert.ok(link.startsWith(doc.source+"#:~:text="));
      assert.equal(decodeURIComponent(link.split("#:~:text=")[1]),text);
    }
  }
  assert.match(doc.sections[3].note,/not evidence of an amendment/);
}
for(const fn of [
  a=>a.push(a[0]),a=>a[0].pair="derived",a=>a[0].document="https://bad.example/",
  a=>a[0].anchors[0][1]="",a=>a[0].anchors[0][2]=null,
  a=>a[0].anchors.push(a[0].anchors[0]),a=>a[0].anchors[1][3]="x\n",
  a=>a[0].effective="2006-03-09",a=>a[0].opening_zh="2006-03-09",
  a=>a[0].issuer=a[1].issuer,a=>a[1].party_b=a[0].party_b,
  a=>a[0].anchors[4][2]=a[1].anchors[4][2],a=>a[0].anchors[4][2]="=different",
  a=>a[0].filed="2017-04-27",a=>a[1].cik=a[0].cik,a=>a[1].document=a[0].document,
  a=>a[1].filed="2017-02-29",a=>a[0].anchors[1].reverse()
]) {
  const copy=JSON.parse(JSON.stringify(records));fn(copy);
  assert.throws(()=>read(copy,limit,limit),/SEC|paired/);
}
assert.throws(()=>read(records,limit,"2026-12-21"),/cutoff/);
console.log("Issuer-filed English, Chinese anchors, blank date, lineage and exclusive report cutoff passed.");
