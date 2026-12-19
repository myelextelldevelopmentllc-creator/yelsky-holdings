const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const find=vm.runInNewContext(fs.readFileSync("research/identity_review.js","utf8")+";siteDirectory");
const rows=[{ticker:"Z",exchange:"N",name:"North Ltd",cik:"0012"},{ticker:"Z.A",exchange:"N",name:"North Ltd",cik:12},
 {ticker:"Z",exchange:"Q",name:"South Ltd",cik:"34"},{ticker:"Q",name:"Zero",cik:"0000"}];
assert.equal(find(rows," z ").length,2);
assert.equal(find(rows,"12").length,2);
assert.equal(find(rows,"0000000012").length,2);
assert.equal(find(rows,"nor").length,2);
assert.equal(find(rows,"Q")[0].cik,null);
assert.equal(find(rows,"0").length,0);
assert.equal(find(rows,"").length,0);
assert.equal(find(rows,"or").length,0);
assert.equal(find(rows,"Z.A")[0].cik,"0000000012");
console.log("CIK grouping, ambiguous tickers, classes and unresolved IDs passed");
