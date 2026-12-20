"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const script=fs.readFileSync("research/terminal_shell.js","utf8");
const {releasePanels:names,releaseLayout:layout,releaseColumns:columns}=vm.runInNewContext(
  script+";({releasePanels,releaseLayout,releaseColumns})");
const panels=names();
assert.equal(panels.length,3);
for(const [first] of panels) for(const [second] of panels){
  if(first===second){
    assert.equal(layout({first,second,split:50}),null);
    continue;
  }
  for(const split of [35,42,50,65]){
    const stored={first,second,split};
    const read=layout({...stored,secret:"do not carry form data"});
    assert.deepEqual({...read},stored);
    assert.equal(columns(split,390),"minmax(0,1fr)");
    for(const width of [1280,1440,1920,2560,3440])
      assert.equal(columns(split,width),"minmax(0,"+split+"fr) minmax(0,"+(100-split)+"fr)");
  }
  for(const split of [0,34,66,65.1,"40",null,undefined,NaN,Infinity])
    assert.equal(layout({first,second,split}).split,50);
}
for(const id of ["__proto__","terminal-portfolio-table","risk-history","#main-content",[],null,undefined]){
  assert.equal(layout({first:id,second:panels[0][0]}),null);
  assert.equal(layout({first:panels[0][0],second:id}),null);
}
assert.equal(columns(50,805),"minmax(0,1fr)");
assert.equal(columns(50,806),"minmax(0,50fr) minmax(0,50fr)");
assert.equal(columns(35,900),"minmax(0,1fr)");
assert.equal(columns(35,NaN),"minmax(0,1fr)");
assert.equal(layout(null),null);
