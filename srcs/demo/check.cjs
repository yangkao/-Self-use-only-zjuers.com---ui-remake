/* Isolated Chromium smoke/visual checks. No packages or personal browser profiles. */
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'../..'),directory=path.join(root,'temp/demo-check-'+new Date().toISOString().replace(/[:.]/g,'-')),readme=process.argv.includes('--readme');fs.mkdirSync(directory,{recursive:true});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
class CDP{
 constructor(ws){this.ws=ws;this.seq=0;this.pending=new Map();this.errors=[];ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=this.pending.get(m.id);if(p){clearTimeout(p.timer);this.pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}}else if(m.method==='Runtime.exceptionThrown')this.errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);};}
 call(method,params={}){return new Promise((resolve,reject)=>{const id=++this.seq,timer=setTimeout(()=>reject(Error('CDP timeout: '+method)),15000);this.pending.set(id,{resolve,reject,timer});this.ws.send(JSON.stringify({id,method,params}));});}
 async eval(expression){const r=await this.call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
}
const dirFlag=process.argv.indexOf('--dir'),demoDir=path.resolve(root,dirFlag<0?'bin/demo':process.argv[dirFlag+1]||'');if(!demoDir.startsWith(path.join(root,'bin')+path.sep)||!fs.existsSync(path.join(demoDir,'.demo-generated')))throw Error('Choose a generated demo under bin/');
let server,edge,cdp;const result={demo:path.relative(root,demoDir),requests:[]};
(async()=>{
 server=require('./server.cjs').create(demoDir);await new Promise((r,j)=>{server.once('error',j);server.listen(8766,'127.0.0.1',r);});
 edge=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--disable-extensions','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+path.join(directory,'profile'),'--window-size=1600,1000','http://127.0.0.1:8766/'],{windowsHide:true,stdio:'ignore'});
 let port;for(let i=0;i<100;i++){try{port=fs.readFileSync(path.join(directory,'profile/DevToolsActivePort'),'utf8').split(/\r?\n/)[0];break;}catch{}await delay(100);}if(!port)throw Error('Edge debugging port unavailable');
 const targets=await(await fetch('http://127.0.0.1:'+port+'/json')).json(),page=targets.find(t=>t.type==='page');const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});cdp=new CDP(ws);await cdp.call('Runtime.enable');await cdp.call('Page.enable');await cdp.call('Network.enable');const previousMessage=ws.onmessage;ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.method==='Network.requestWillBeSent')result.requests.push(m.params.request.url);previousMessage(e);};await cdp.call('Page.reload');
 if(readme)await cdp.call('Emulation.setDeviceMetricsOverride',{width:1600,height:1200,deviceScaleFactor:1,mobile:false});
 if(process.argv.includes('--offline-bing')){await cdp.call('Network.enable');await cdp.call('Network.setBlockedURLs',{urls:['*://*.bing.com/*']});await cdp.call('Page.navigate',{url:'about:blank'});await cdp.call('Page.navigate',{url:'http://127.0.0.1:8766/'});}
 const wait=async expression=>{for(let i=0;i<250;i++){if(await cdp.eval(expression))return;await delay(100);}throw Error('Wait timed out: '+expression+'\n'+JSON.stringify(cdp.errors));};
 await wait("document.documentElement.dataset.demoReady==='true'");
 const q="document.getElementById('zjuers-personal-host').shadowRoot";
 const run=code=>cdp.eval(`(async()=>{const r=${q};${code}})()`);
 const screenshot=async name=>{await delay(300);const shot=await cdp.call('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(directory,name+'.png'),Buffer.from(shot.data,'base64'));};
 if(process.argv.includes('--mobile-refresh')){
  const assert=require('node:assert/strict');
  await cdp.eval(`(() => {
   const offset=12*3600000, started=Date.now()+offset-5000;
   localStorage.setItem('zjuers-demo-v1:clock',JSON.stringify({real:false,offset}));
   HomeDemo.backend.set('runtime',{oldTimer:{running:true,started}});
  })()`);
  await cdp.call('Page.reload');
  await wait("document.documentElement.dataset.demoReady==='true'");
  assert(await cdp.eval(`(() => {
   const elapsed=Date.now()-HomeDemo.backend.get('runtime',{}).oldTimer?.started;
   return Math.abs(HomeDemo.now()-Date.now())<1000 && elapsed>=5000 && elapsed<20000 &&
     !localStorage.getItem('zjuers-demo-v1:clock') && !document.getElementById('demoClock');
  })()`),'Old Demo data uses the real clock and preserves timer progress');
  assert(await run("return !(await fetch('navigation.json').then(r=>r.json()).then(c=>Object.values(c).flat().some(i=>i.id==='ttzx'))) && ![...r.querySelectorAll('#navigation a')].some(a=>a.href==='https://tuotuzju.com/')"),'Removed upstream link');
  const colorsMatch=(extra='true')=>run("const app=r.querySelector('.app'),outer=document.querySelector('.demo-toolbar');return ['background','panel','accent','text','muted','border','shadow'].every(k=>{const n='--theme-'+k,s=getComputedStyle(app).getPropertyValue(n);return s&&getComputedStyle(outer).getPropertyValue(n)===s}) && ("+extra+")");
  assert(await colorsMatch(),'Initial toolbar theme');
  for(const width of [390,320]){
   await cdp.call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});
   await cdp.call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
   await wait('innerWidth==='+width);
   assert(await run("const e=r.getElementById('searchInput');e.value='搜索 Search';e.focus();const s=getComputedStyle(e);return s.appearance==='none'&&parseFloat(s.lineHeight)===22&&s.paddingTop===s.paddingBottom&&e.getBoundingClientRect().height>=44"),'Mobile search line box');
   await screenshot('search-'+width);
   await run("r.getElementById('narrowOverview').click();r.getElementById('settingsTrigger').click()");
   await delay(300);
   assert(await run("const e=r.querySelector('.settings-content .ui-select-trigger');return e.getBoundingClientRect().height>=44"),'Compact settings controls keep usable height');
   await run("r.querySelector('.settings-content').scrollTop=280;r.getElementById('settingsDirectory').click()");
   assert(await run("const d=r.getElementById('settingsDirectory'),close=r.getElementById('settingsClose');return getComputedStyle(r.querySelector('.settings-header')).position==='static' && d.getBoundingClientRect().top>=0 && close.getBoundingClientRect().bottom<=75"),'Directory and close stay reachable on scroll');
   await screenshot('directory-'+width);
   await run("r.querySelector('[data-category=theme]').click()");
   assert(await run("const p=r.querySelector('.theme-colors');return getComputedStyle(p).gridTemplateColumns.split(' ').length===2&&[...p.querySelectorAll('.color-hex')].every(e=>e.clientWidth>=65)"),'Two readable palette columns');
   await run("r.querySelector('.theme-colors').scrollIntoView({block:'start'})");
   await screenshot('palette-'+width);
   await run("r.getElementById('settingsClose').click()");
   await wait(`!${q}.getElementById('settingsPanel').open`);
   await run("r.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
  }
  await run("r.getElementById('narrowOverview').click();r.getElementById('settingsTrigger').click();r.getElementById('settingsDirectory').click();r.querySelector('[data-category=theme]').click()");
  const original=await run("return r.querySelector('.app').style.getPropertyValue('--theme-accent')");
  await run("r.querySelector('[data-custom-action=create]').click()");
  await wait(`[...${q}.querySelectorAll('.color-hex')].some(e=>!e.disabled)`);
  const draftColor="const e=r.querySelector('.color-hex[data-custom-field=\"color.accent\"]');e.value='#bea1d4';e.dispatchEvent(new InputEvent('input',{bubbles:true}));";
  await run(draftColor);
  await delay(100);
  assert(await colorsMatch("getComputedStyle(app).getPropertyValue('--theme-accent')==='#bea1d4'"),'Draft palette reaches toolbar');
  await run("r.querySelector('[data-custom-action=cancel-draft]').click()");
  await wait(`${q}.querySelector('.app').style.getPropertyValue('--theme-accent')===${JSON.stringify(original)}`);
  assert(await colorsMatch(),'Cancelled draft restores toolbar');
  await run("r.querySelector('[data-custom-action=create]').click()");
  await wait(`[...${q}.querySelectorAll('.color-hex')].some(e=>!e.disabled)`);
  await run(draftColor+"r.querySelector('[data-custom-action=save]').click()");
  await wait("HomeDemo.theme().activeId!=='default'");
  assert(await colorsMatch("getComputedStyle(app).getPropertyValue('--theme-accent')==='#bea1d4'"),'Saved theme reaches toolbar');
  await run("r.querySelector('.theme-tile[data-theme-id=default]').click()");
  await wait("HomeDemo.theme().activeId==='default'");
  assert(await colorsMatch("getComputedStyle(app).getPropertyValue('--theme-accent')==="+JSON.stringify(original)),'Switching back restores toolbar');
  for(const category of ['sources','data']){
   await run("r.getElementById('settingsDirectory').click();r.querySelector('[data-category="+category+"]').click()");
   const frames=await run("return [...r.querySelectorAll('#settingsBody iframe')].map(e=>e.title)");
   for(const title of frames){
    const frame=`[...${q}.querySelectorAll('#settingsBody iframe')].find(e=>e.title===${JSON.stringify(title)})`;
    await cdp.eval(`${frame}.scrollIntoView({block:'center'})`);
    await wait(`(() => {
     const doc=${frame}.contentDocument;
     return doc?.readyState==='complete' && doc.documentElement.classList.contains('demo-mobile');
    })()`);
    const size=await cdp.eval(`(() => {
     const doc=${frame}.contentDocument,b=doc.querySelector('main button');
     return {height:b.getBoundingClientRect().height,scrollWidth:doc.body.scrollWidth,width:doc.body.clientWidth};
    })()`);
    assert(size.height>=44 && size.scrollWidth<=size.width,'Mobile frame layout: '+title+' '+JSON.stringify(size));
   }
  }
  await cdp.call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await wait('innerWidth===1440');
  assert(await run("return r.getElementById('settingsClose').parentElement.matches('.settings-header') && r.getElementById('settingsDirectory').getBoundingClientRect().width===0"),'Wide settings header restored');
  assert.deepEqual(cdp.errors,[]);
  console.log(JSON.stringify({directory,mobileRefresh:'passed'}));
  return;
 }
 // The older interaction and screenshot cases need a populated morning timetable.
 // Freeze a morning start only in the test browser and let its minutes advance.
 await cdp.call('Page.addScriptToEvaluateOnNewDocument',{source:`(() => {
  const RealDate=Date, started=RealDate.now();
  const day=new RealDate(started+8*3600000).toISOString().slice(0,10);
  const morning=RealDate.parse(day+'T09:20:00+08:00');
  globalThis.Date=class extends RealDate {
   constructor(...args){super(...(args.length?args:[Date.now()]));}
   static now(){return morning+RealDate.now()-started;}
  };
 })()`});
 await cdp.call('Page.reload');
 await wait("document.documentElement.dataset.demoReady==='true'");
 if(process.argv.includes('--ui-update')){
  const failures=[];
  const check=async (name,code)=>{if(!await run(code))failures.push(name);};
  const key=name=>run(`(r.activeElement||r.querySelector('.app')).dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(name)},bubbles:true,cancelable:true}))`);
  await cdp.call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await wait('innerWidth===1440');
  await run("const a=[...r.querySelectorAll('.link-grid a[data-tip]')].find(e=>{const b=e.getBoundingClientRect();return b.left>180&&b.right<innerWidth-180&&b.bottom<innerHeight});a.focus({preventScroll:true})");
  await delay(250);
  await check('tooltip is centered on the navigation item', "const a=r.activeElement.getBoundingClientRect(),n=r.querySelector('.nav-tooltip'),p=n.getBoundingClientRect();return p.width>0&&Math.abs((a.left+a.right-p.left-p.right)/2)<2&&getComputedStyle(n).pointerEvents!=='none'");
  await key('Escape');
  await check('Escape closes tooltip and keeps focus', "return r.querySelector('.nav-tooltip').getAttribute('aria-hidden')==='true'&&r.activeElement.matches('.link-grid a')");
  await check('no new wide homepage overview entry', "return r.getElementById('narrowOverview').getBoundingClientRect().width===0");
  await check('search placeholder is subdued but remains visible', "const a=Number(getComputedStyle(r.getElementById('searchInput'),'::placeholder').opacity);return a>=.5&&a<1");
  await run("r.getElementById('mainView').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));r.getElementById('settingsTrigger').click()");
  await delay(400);
  await check('expanded desktop directory has a visible emphasis line', "const s=getComputedStyle(r.querySelector('.settings-tree-group.expanded'));return parseFloat(s.borderLeftWidth)>0&&s.borderLeftColor!=='rgba(0, 0, 0, 0)'");
  await run("r.getElementById('settingsClose').click()");
  await check('settings slides out while still modal', "const p=r.getElementById('settingsPanel');return p.matches(':modal')&&p.getAnimations().some(a=>a.transitionProperty==='transform')");
  await wait(`!${q}.getElementById('settingsPanel').open`);
  await check('settings restores focus when slide finishes', "return r.activeElement===r.getElementById('settingsTrigger')");
  await check('overview has no dedicated return button', "return ![...r.getElementById('secondaryView').querySelectorAll('button')].some(b=>b.textContent.trim()==='返回首页')");
  await check('wallpaper controls show no separate pause button', "return !r.querySelector('.wallpaper-motion-button')&&!!r.querySelector('.theme-audio-control button')");
  await key('Escape');
  await cdp.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await wait('innerWidth===390');
  await run("r.getElementById('narrowOverview').click();r.querySelector('[data-overview-tab=courses]').click()");
  await wait(`${q}.querySelector('.schedule-card .course-row')`);
  await run("r.querySelector('.calendar-toggle').click()");
  await delay(250);
  await check('calendar fits and initially focuses the selected date', "const p=r.querySelector('.calendar-panel'),b=p.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth&&p.contains(r.activeElement)&&r.activeElement.getAttribute('aria-pressed')==='true'");
  await key('ArrowRight');
  await check('calendar arrow navigation', "return !!r.activeElement?.matches('.calendar-day[tabindex=\"0\"]:not(.selected)')");
  await run("r.activeElement?.click()");
  await check('selecting a date restores the trigger', "return r.activeElement===r.querySelector('.calendar-toggle')&&r.querySelector('.calendar-toggle').getAttribute('aria-expanded')==='false'");
  await run("r.querySelector('[data-overview-tab=exams]').click();r.querySelector('.exam-card .small-action').click()");
  await check('range changes announce the selected filter and animate', "const a=r.querySelector('.exam-card');return a.querySelector('.card-filter-label').textContent.includes('全部未来考试')&&a.getAnimations({subtree:true}).length>0");
  await cdp.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await run("r.querySelector('.exam-card .small-action').click()");
  await check('range changes skip animation with reduced motion', "const a=r.querySelector('.exam-card');return a.querySelector('.card-filter-label').textContent.includes('14 天')&&!a.getAnimations({subtree:true}).length");
  await run("r.getElementById('settingsTrigger').click();const p=r.querySelector('.settings-content');p.scrollTop=p.scrollHeight");
  await check('settings header remains available after scrolling', "const b=r.getElementById('settingsClose').getBoundingClientRect(),d=r.getElementById('settingsDirectory').getBoundingClientRect();return b.top>=0&&d.top>=0&&b.bottom<innerHeight");
  await check('settings uses a modal surface', "return r.getElementById('settingsPanel').matches(':modal')");
  await run("r.getElementById('settingsDirectory').click();r.querySelector('[data-category=theme]').click()");
  await delay(150);
  const focusedSave=await run("const b=r.querySelector('[data-custom-action=save]');b.focus();return r.activeElement===b");
  if(!focusedSave)throw Error(JSON.stringify(await run("const p=r.getElementById('settingsPanel'),b=r.querySelector('[data-custom-action=save]');return {modal:p.matches(':modal'),panelVisibility:getComputedStyle(p).visibility,saveVisibility:getComputedStyle(b).visibility,saveWidth:b.offsetWidth,active:r.activeElement?.id,document:document.activeElement?.localName};")));
  await run("r.activeElement.click()");
  await wait(`[...${q}.querySelectorAll('.custom-message')].some(m=>m.textContent.includes('保存在本机'))`);
  await check('save feedback is next to its controls and focus is restored', "const b=r.activeElement,s=b?.closest('.settings-section');return b?.dataset.customAction==='save'&&s?.querySelector('.custom-message')?.textContent.includes('保存在本机')");
  if(failures.includes('save feedback is next to its controls and focus is restored'))console.error(JSON.stringify(await run("const b=r.activeElement;return {focus:b?.outerHTML?.slice(0,175),messages:[...r.querySelectorAll('.custom-message')].map(m=>[m.closest('section')?.querySelector('h3')?.textContent,m.textContent]).filter(x=>x[1])};")));
  for(let i=0;i<6;i++){
   await cdp.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
   await cdp.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
  }
  await check('modal focus stays away from the Demo toolbar', "return !document.activeElement?.closest('.demo-toolbar')&&!!r.activeElement?.closest('#settingsPanel')");
  const videoFlag=process.argv.indexOf('--motion-file');
  if(videoFlag>=0){
   const file=fs.realpathSync(path.resolve(root,process.argv[videoFlag+1]||''));
   if(!file.startsWith(path.join(root,'temp')+path.sep)||path.extname(file)!=='.webm'||fs.statSync(file).size>100_000)
    throw Error('Expected a short synthetic WebM under the project temp directory');
   const encoded=JSON.stringify(fs.readFileSync(file).toString('base64'));
   await wait(`${q}.querySelector('.wallpaper-editor-frame')?.contentDocument?.getElementById('file')`);
   await run(`
    const input=r.querySelector('.wallpaper-editor-frame').contentDocument.getElementById('file');
    const sample=new File([Uint8Array.from(atob(${encoded}),c=>c.charCodeAt(0))],'motion-check.webm',{type:'video/webm'});
    const files=new DataTransfer();files.items.add(sample);
    input.files=files.files;input.dispatchEvent(new Event('change',{bubbles:true}));
   `);
   await wait(`${q}.querySelector('.wallpaper video')?.readyState>=2`);
   await check('video wallpaper starts paused and has only a sound control', "return r.querySelector('.wallpaper video').paused&&r.querySelectorAll('.theme-audio-control button').length===1");
   await cdp.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
   await wait(`!${q}.querySelector('.wallpaper video').paused`);
   await cdp.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
   await wait(`${q}.querySelector('.wallpaper video').paused`);
  }
  await run("r.getElementById('settingsClose').click()");
  await check('reduced motion closes settings immediately', "return !r.getElementById('settingsPanel').open");
  if(failures.length||cdp.errors.length)throw Error(JSON.stringify({failures,exceptions:cdp.errors}));
  console.log(JSON.stringify({directory,uiUpdate:'passed',video:videoFlag>=0?'passed':'skipped',errors:cdp.errors}));
  return;
 }
 if(process.argv.includes('--narrow')){
  const viewport=(width,mobile=true)=>cdp.call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile});
  const check=async(name,code)=>{if(!await run(code))throw Error('Narrow layout: '+name);(result.narrow??=[]).push(name);};
  const tap=async selector=>{
   const point=await run(`const b=r.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2};`);
   await cdp.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
   await cdp.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  await viewport(390);
  await cdp.call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  await wait(`${q}.querySelectorAll('.widget-list .widget-row').length>=4`);
  await check('three matching home actions on the same row',`
   const buttons=[...r.querySelectorAll('.narrow-home-actions button')];
   const boxes=buttons.map(b=>b.getBoundingClientRect()),styles=buttons.map(b=>getComputedStyle(b));
   return buttons.length===3&&buttons.every(b=>b.firstElementChild.matches('svg'))&&boxes.every(b=>b.height>=44&&b.top===boxes[0].top&&Math.abs(b.width-boxes[0].width)<1)
    &&styles.every(s=>s.borderTopWidth==='0px'&&s.backgroundColor===styles[0].backgroundColor);
  `);
  await check('three navigation entries per row and 50px folding controls',`
   const fold=r.querySelector('.collapse-button'),box=fold.getBoundingClientRect();
   return box.width===50&&box.height===50&&[...r.querySelectorAll('.link-grid')].every(g=>getComputedStyle(g).gridTemplateColumns.split(' ').length===3);
  `);
  await screenshot('narrow-home');
  await tap('.collapse-button');
  await check('collapse hides links from focus', "const s=r.querySelector('.nav-section');return s.classList.contains('is-collapsed')&&s.querySelector('.collapse-region').inert");
  await tap('.collapse-button');
  await tap('#narrowWidgets');
  await check('bottom sheet with all enabled components', "return r.getElementById('widgetSheet').open&&r.querySelectorAll('#widgetSheet .widget-row').length>=6");
  await tap('#widgetSheet .widget-button[aria-label=当天课程]');
  await check('touch expansion reveals course entries', "return !!r.querySelector('#widgetSheet .widget-row.is-open .widget-entry')");
  await screenshot('narrow-widgets');
  await cdp.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await wait(`!${q}.getElementById('widgetSheet').open`);
  await check('sheet restores focus', "return r.activeElement===r.getElementById('narrowWidgets')");
  await tap('#narrowEdit');
  await check('edit entry activates existing navigation and widget editors', "return r.getElementById('narrowEdit').getAttribute('aria-pressed')==='true'&&!!r.querySelector('#mainView .widget-edit-row')&&r.getElementById('navigation').classList.contains('is-editing')");
  await run("r.getElementById('narrowEdit').click();r.getElementById('narrowOverview').click()");
  for(const name of ['weather','courses','exams','assignments','cc98']){
   await run(`r.querySelector('[data-overview-tab=${name}]').click()`);
   await check('single '+name+' card',`const cards=[...r.querySelectorAll('[data-overview-card]')].filter(c=>getComputedStyle(c).display!=='none');return cards.length===1&&cards[0].dataset.overviewCard==='${name}';`);
   if(name==='weather'||name==='courses')await screenshot('narrow-'+name);
  }
  await run("r.getElementById('settingsTrigger').click();r.getElementById('settingsDirectory').click()");
  await check('single-column settings with directory open', "const p=r.getElementById('settingsPanel');return getComputedStyle(p).gridTemplateColumns.split(' ').length===1&&r.getElementById('settingsDirectory').getAttribute('aria-expanded')==='true'&&r.querySelector('.settings-nav').getBoundingClientRect().width>0");
  await run("r.querySelector('[data-category=theme]').click()");
  await check('directory selection opens the chosen category and closes the menu', "return r.getElementById('settingsTitle').textContent==='主题与外观'&&r.getElementById('settingsDirectory').getAttribute('aria-expanded')==='false'");
  await check('settings editor fits its scroll area', "const p=r.querySelector('.settings-content');return p.scrollWidth<=p.clientWidth+1");
  await run("r.getElementById('settingsDirectory').click()");
  await screenshot('narrow-settings');
  await run("r.getElementById('settingsClose').click()");
  await wait(`!${q}.getElementById('settingsPanel').open`);
  await tap('#secondaryView .topbar');
  await wait(`!${q}.querySelector('.app').classList.contains('is-secondary')`);
  await viewport(320);
  await check('320px layout fits the viewport', "return innerWidth===320&&r.querySelector('.main-inner').scrollWidth<=innerWidth&&[...r.querySelectorAll('.narrow-home-actions button')].every(b=>b.scrollWidth<=b.clientWidth+1)");
  await screenshot('narrow-home-320');
  await run("r.getElementById('narrowWidgets').click()");
  await viewport(601,false);
  await check('crossing the breakpoint closes the sheet and restores the rail', "const rail=r.querySelector('#mainView>.widget-rail');return !r.getElementById('widgetSheet').open&&rail&&getComputedStyle(rail).display!=='none'");
  await run("r.getElementById('mainView').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))");
  await check('wide overview keeps its cards and right-click interaction', "return r.querySelector('.app').classList.contains('is-secondary')&&[...r.querySelectorAll('[data-overview-card]')].every(c=>getComputedStyle(c).display!=='none')");
  if(cdp.errors.length)throw Error('Narrow page exceptions: '+JSON.stringify(cdp.errors));
  console.log(JSON.stringify({demo:result.demo,narrow:result.narrow,errors:cdp.errors},null,2));
  return;
 }
 await run("r.getElementById('engineButton').click()");await delay(200);
 result.engineMenu=await run("const m=r.getElementById('engineMenu');r.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true}));const end=r.activeElement.dataset.engine;r.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true}));return {common:m.classList.contains('ui-select-menu'),role:m.getAttribute('role'),count:m.children.length,end,home:r.activeElement.dataset.engine};");if(!result.engineMenu.common||result.engineMenu.role!=='listbox'||result.engineMenu.home!=='Bing')throw Error('Engine common menu/keyboard failed');
 await run("r.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");await delay(220);result.engineMenu.escape=await run("return r.getElementById('engineMenu').hidden&&r.activeElement===r.getElementById('engineButton')");if(!result.engineMenu.escape)throw Error('Engine Escape failed');
 await run("r.getElementById('engineButton').click();r.getElementById('engineMenu').querySelector('[data-engine=Google]').click()");await delay(220);result.engineMenu.selection=await run("return {engine:HomeDemo.backend.get('preferences',{}).engine,focus:r.activeElement===r.getElementById('searchInput')};");
 if(result.engineMenu.selection.engine!=='Google'||!result.engineMenu.selection.focus)throw Error('Engine selection/focus failed');
 result.searchOpacity=await run("return {setting:HomeDemo.theme().themes[0].visuals.searchOpacity,css:getComputedStyle(r.querySelector('.app')).getPropertyValue('--visual-searchOpacity').trim(),background:getComputedStyle(r.querySelector('.search-shell input')).backgroundColor};");if(result.searchOpacity.setting!==30||result.searchOpacity.css!=='0.3')throw Error('Search opacity is not 30%: '+JSON.stringify(result.searchOpacity));
 if(readme){
  const capture=async name=>{await delay(900);const shot=await cdp.call('Page.captureScreenshot',{format:'webp',quality:85});fs.writeFileSync(path.join(directory,name+'.webp'),Buffer.from(shot.data,'base64'));};
  await capture('demo-main');
  await run("r.getElementById('mainView').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true}));");await wait(`${q}.querySelectorAll('.course-row').length===5`);await capture('demo-secondary');
  await run("r.getElementById('settingsTrigger').click();r.querySelector('[data-category=theme]').click()");await wait(`${q}.querySelector('.wallpaper-editor-frame')?.contentDocument?.getElementById('preview')?.querySelector('img')?.complete===true`);await capture('demo-settings');
  result.captures=['demo-main.webp','demo-secondary.webp','demo-settings.webp'];
  if(await run("return !!r.__cc98")){
   await run("r.getElementById('settingsClose').click();r.querySelector('.cc98-card').scrollIntoView({block:'center'});r.__cc98.show()");await wait(`${q}.querySelectorAll('.cc98-forum-pane .cc98-post').length===10`);await capture('demo-cc98-panel');
   await run("r.__cc98.openDetail()");await capture('demo-cc98-detail');result.captures.push('demo-cc98-panel.webp','demo-cc98-detail.webp');
  }
  result.bing=await cdp.eval('HomeDemo.bing');result.businessRequests=result.requests.filter(url=>/^https?:/.test(url)&&!require('./backend.js').networkAllowed('http://127.0.0.1:8766/',url));if(result.businessRequests.length)throw Error('Screenshot page remote traffic: '+JSON.stringify(result.businessRequests));result.errors=cdp.errors;if(result.errors.length)throw Error('Screenshot page errors: '+JSON.stringify(result.errors));result.passed=true;console.log(JSON.stringify({directory,result},null,2));return;
 }
 result.main=await run("return {sections:r.querySelectorAll('.nav-section').length,links:r.querySelectorAll('.link-grid a').length,widgets:r.querySelectorAll('.widget-button').length};");if(result.main.sections!==4||result.main.links<100)throw Error('Main navigation incomplete: '+JSON.stringify(result.main));await screenshot('main');
 result.bing=await cdp.eval("({status:HomeDemo.bing,palette:HomeDemo.theme().themes[0].colors,src:document.getElementById('zjuers-personal-host').shadowRoot.querySelector('.demo-wallpaper').src})");
 if(process.argv.includes('--offline-bing')&&(result.bing.status.loaded||!result.bing.src.endsWith('/wallpaper.svg')))throw Error('Bing network failure must show local fallback');
 await run("r.querySelector('.nav-edit-toggle').click();r.querySelector('.nav-edit-toggle').click();r.querySelector('.collapse-button').click();");await delay(150);if(!await run("return r.querySelector('.nav-section').classList.contains('is-collapsed')"))throw Error('Fold failed');await run("r.querySelector('.collapse-button').click();");await delay(150);
 await run("r.querySelector('.nav-edit-toggle').click();r.querySelector('.nav-edit-detail .nav-edit-add').click();const f=r.querySelector('.nav-editor-dialog');f.elements.title.value='演示自定义栏目';f.requestSubmit();");await wait(`${q}.querySelectorAll('.nav-section').length===5`);await run("r.querySelector('.nav-edit-toggle').click()");
 result.navigationEdited=true;
 result.smallUi=await run("const marker=r.querySelector('.nav-section.nav-custom .section-title'),exam=r.querySelector('.widget-button[aria-label=\"最近考试\"]');return {markerWidth:marker?getComputedStyle(marker,'::after').width:null,examHeading:exam?.parentElement.querySelector('.widget-copy strong')?.textContent};");if(result.smallUi.markerWidth!=='5px'||result.smallUi.examHeading!=='最近考试')throw Error('Small UI checks failed: '+JSON.stringify(result.smallUi));
 await run("r.querySelector('.nav-edit-toggle').click();r.querySelector('.widget-add-inline').click();const f=r.querySelector('.widget-popover');f.querySelector('select').value='focus';f.requestSubmit();");await wait(`${q}.querySelectorAll('.widget-edit-row').length===7`);result.widgetAdded=true;await run("r.querySelector('.nav-edit-toggle').click()");
 result.topLinks=await run("return [...r.querySelectorAll('a.widget-entry')].map(a=>a.href)");if(result.topLinks.length!==10||new Set(result.topLinks).size!==10)throw Error('CC98 topics must have ten distinct links');
 await run("r.getElementById('mainView').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true}));");await delay(500);result.secondary=await run("return {courses:r.querySelectorAll('.course-row').length,assignments:r.querySelectorAll('.assignment-row').length,exams:r.querySelectorAll('.exam-row').length,text:r.querySelector('.weather-card').textContent};");if(result.secondary.courses<5||result.secondary.assignments<5||result.secondary.exams<2)throw Error('Sparse example cards: '+JSON.stringify(result.secondary));await screenshot('secondary');
 await run("r.querySelector('.schedule-card .detail-expand').click()");await wait(`${q}.querySelectorAll('.semester-course').length>=16`);result.semester=await run("return r.querySelectorAll('.semester-course').length");await screenshot('semester');await run("r.querySelector('.detail-close').click()");await delay(300);
 await run("r.querySelector('.weather-card .detail-expand').click()");await delay(500);await run("const e=r.querySelector('.hourly-strip');e?.scrollIntoView();");await delay(250);result.weather=await run("return {hours:r.querySelectorAll('.hourly-cell').length,days:r.querySelectorAll('.detail-day').length,air:r.querySelectorAll('.air-index').length};");if(result.weather.hours!==24||result.weather.days!==7)throw Error('Weather details incomplete: '+JSON.stringify(result.weather));await run("r.querySelector('.detail-body').scrollTop=0");await screenshot('weather');await run("r.querySelector('.detail-close').click()");await delay(300);
 // Exercise the shared forum UI, including its 500-item browse cap and bounded DOM.
 if(await cdp.eval('typeof HomeCC98!=="undefined"')){
  await run("r.__cc98.openDetail()");await wait(`${q}.querySelectorAll('.cc98-forum-pane .cc98-post').length===10`);
  const click=async(scope,text)=>{await run(`const b=[...r.querySelectorAll(${JSON.stringify(scope+' button')})].find(b=>b.textContent===${JSON.stringify(text)}&&!b.disabled);if(!b)throw Error('Missing button '+${JSON.stringify(text)});b.click();`);await delay(100);};
  await click('.cc98-forum-pane','新帖');await wait(`${q}.querySelectorAll('.cc98-forum-pane .cc98-post').length===20`);
  for(let page=1;page<25;page++){await click('.cc98-forum-pane','加载更多');await wait(`${q}.querySelector('.cc98-forum-pane .cc98-forum-content')?.getAttribute('aria-busy')==='false'&&${q}.querySelector('.cc98-forum-pane')?.textContent.includes('示例 ${page*20+20} ·')`);}
  result.forum=await run("return {cap:r.querySelector('.cc98-forum-pane').textContent.includes('小水怡情'),posts:r.querySelectorAll('.cc98-forum-pane .cc98-post').length,stats:r.__cc98.stats()}");if(!result.forum.cap||result.forum.posts>60)throw Error('Forum cap/DOM bound failed');await screenshot('cc98-cap');
  await click('.cc98-forum-pane','版面');await click('.cc98-forum-pane','选择版面');await wait(`${q}.querySelectorAll('.cc98-board-option').length===12`);await run("r.querySelector('.cc98-board-option').click()");await wait(`${q}.querySelectorAll('.cc98-forum-pane .cc98-post').length===20`);
  await wait(`${q}.querySelector('.cc98-profile')?.textContent.includes('Demo')`);
  await click('.cc98-personal-pane','消息');await wait(`${q}.querySelectorAll('.cc98-message').length===20`);
  for(const category of ['@ 我的','系统通知','私信']){await click('.cc98-personal-pane',category);await wait(`${q}.querySelectorAll('.cc98-message').length===20`);}
  await run("r.querySelector('.cc98-message button').click()");await wait(`${q}.querySelector('.cc98-conversation')?.textContent.includes('Demo')`);
  await click('.cc98-personal-pane','签到');await wait(`${q}.querySelector('.cc98-personal')?.textContent.includes('今日已签到')`);result.forum.signin=true;await screenshot('cc98-signin');await run("r.__cc98.closeDetail()");await delay(250);
 }
 await run("r.getElementById('settingsTrigger').click();r.querySelector('[data-category=theme]').click()");await delay(500);await screenshot('settings');
 result.version=await run("return {expected:chrome.runtime.getManifest().version,footer:r.querySelector('.settings-nav-foot').textContent};");if(!result.version.footer.includes(result.version.expected))throw Error('Settings footer version mismatch');
 await run("r.querySelector('[data-category=about]').click()");result.version.about=await run("return r.getElementById('settingsBody').textContent;");if(!result.version.about.includes(result.version.expected))throw Error('About version mismatch');await run("r.querySelector('[data-category=theme]').click()");
 await wait(`${q}.querySelector('.wallpaper-editor-frame')?.contentDocument?.body?.dataset.frame==='editor'`);
 result.frames=await run("return [...r.querySelectorAll('iframe')].map(f=>({src:f.getAttribute('src'),loaded:!!f.contentDocument?.body,frame:f.contentDocument?.body?.dataset.frame}));");
 await run("const f=r.querySelector('.wallpaper-editor-frame').contentWindow;const blob=await(await fetch('wallpaper.svg')).blob();const file=new File([blob],'example.svg',{type:'image/svg+xml'}),dt=new DataTransfer();dt.items.add(file);f.document.getElementById('file').files=dt.files;f.document.getElementById('file').dispatchEvent(new Event('change')); ");await delay(500);
 await run("r.querySelector('.wallpaper-editor-frame').contentDocument.getElementById('palette').click()");await delay(300);
 await run("r.querySelector('[data-custom-action=save]').click()");await delay(500);
 result.materials=[];
 for(const material of ['current','blend','liquid']){await run(`const e=r.querySelector('[data-custom-field=material]');e.value='${material}';e.dispatchEvent(new Event('change',{bubbles:true}));`);await delay(400);const state=await run("return {requested:r.querySelector('.app').dataset.materialRequested,effective:r.querySelector('.app').dataset.material}");if(state.requested!==material||!['current','blend','liquid'].includes(state.effective))throw Error('Material preview failed');result.materials.push(state);}
 await run("const d=r.querySelector('.wallpaper-editor-frame').contentDocument;d.getElementById('solidHex').value='#235667';d.getElementById('solid').click()");await delay(300);await run("r.querySelector('.wallpaper-editor-frame').contentDocument.getElementById('palette').click()");await delay(500);await run("r.querySelector('[data-custom-action=save]').click()");await delay(300);
 result.solid=await run("const n=r.querySelector('.demo-wallpaper');return {tag:n.tagName,color:n.style.backgroundColor}");if(result.solid.tag!=='DIV'||result.solid.color!=='rgb(35, 86, 103)')throw Error('Solid wallpaper adaptation failed');
 result.theme=await cdp.eval("({count:HomeDemo.theme().themes.length,active:HomeDemo.theme().activeId,temporary:[...HomeDemo.media.keys()].length})");if(result.theme.count<2||result.theme.temporary!==1)throw Error('Local image palette/theme save failed: '+JSON.stringify(result.theme));
 await run("r.querySelector('[data-category=sources]').click();");await delay(500);result.credentials=await run("return [...r.querySelectorAll('.protected-settings-frame')].filter(f=>f.getAttribute('src')).map(f=>({inputs:f.contentDocument.querySelectorAll('input').length,disabled:[...f.contentDocument.querySelectorAll('input')].every(i=>i.disabled),text:f.contentDocument.body.textContent}));");if(!result.credentials.length||result.credentials.some(x=>!x.disabled||!x.inputs))throw Error('Demo credential forms must load with disabled fields: '+JSON.stringify(result.credentials));await screenshot('sources');
 await run("r.getElementById('settingsClose').click();r.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));");await delay(400);
 await cdp.call('Page.reload');await wait("document.documentElement.dataset.demoReady==='true'");await delay(300);
 result.persisted=await run("return {sections:r.querySelectorAll('.nav-section').length,themes:HomeDemo.theme().themes.length,notice:document.getElementById('demoNotice').textContent};");if(result.persisted.sections!==5||result.persisted.themes<2)throw Error('Local settings did not survive refresh');
 result.businessRequests=result.requests.filter(url=>/^https?:/.test(url)&&!require('./backend.js').networkAllowed('http://127.0.0.1:8766/',url));if(result.businessRequests.length)throw Error('Unexpected remote traffic: '+JSON.stringify(result.businessRequests));
 result.errors=cdp.errors;if(result.errors.length)throw Error('Page exceptions: '+JSON.stringify(result.errors));result.passed=true;
 console.log(JSON.stringify({directory,result},null,2));
})().catch(async e=>{result.error=e.message;if(cdp){result.diagnostic=await cdp.eval("({url:location.href,notice:document.getElementById('demoNotice')?.textContent,globals:{demo:typeof HomeDemo,external:typeof HomeExternal,initialize:typeof initializeHome},html:document.body.innerText.slice(0,1800)})").catch(()=>null);const shot=await cdp.call('Page.captureScreenshot',{format:'png'}).catch(()=>null);if(shot)fs.writeFileSync(path.join(directory,'failed.png'),Buffer.from(shot.data,'base64'));}console.error(JSON.stringify({error:e.message,diagnostic:result.diagnostic}));process.exitCode=1;}).finally(async()=>{fs.writeFileSync(path.join(directory,'report.json'),JSON.stringify(result,null,2));if(cdp){await cdp.call('Browser.close').catch(()=>{});cdp.ws.close();}else edge?.kill();server?.close();});
