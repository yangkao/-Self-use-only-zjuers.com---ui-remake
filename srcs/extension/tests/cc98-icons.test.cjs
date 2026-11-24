const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
test('CC98 composites combine packaged alpha masks with the theme foreground',()=>{
 const context=vm.createContext({chrome:{runtime:{getURL:p=>p}}});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../ui/icons.js'),'utf8'),context);
 const maskIds=new Set();
 for(const [key,badge] of [['cc98','cc98-unread-mask.png'],['cc98Top','cc98-top-mask.png'],['cc98','cc98-unread-mask.png']]){
  const svg=context.HomeIcons.svg(key);
  const mask=svg.match(/<mask id="([^"]+)"[^>]+mask-type="alpha"/);
  assert.ok(mask,key);
  assert.equal(maskIds.has(mask[1]),false);
  maskIds.add(mask[1]);
  assert.match(svg,/assets\/cc98-mark-mask\.png/);
  assert.ok(svg.includes('assets/'+badge));
  assert.ok(svg.includes('fill="currentColor" mask="url(#'+mask[1]+')"'));
  assert.doesNotMatch(svg,/feColorMatrix|var\(--theme-panel\)/);
 }
});
