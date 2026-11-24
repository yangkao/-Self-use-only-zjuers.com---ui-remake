const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function harness(){const data={privateConfig:{campus:{username:'dummy',password:'secret-campus'},webvpn:{username:'different',password:'secret-vpn'},weather:{host:'demo.qweatherapi.com',key:'secret-key'}},preferences:{engine:'Bing'}},listeners=[],broadcasts=[];let writes=0,windowState='normal';
 const chrome={runtime:{id:'test',getURL:p=>'chrome-extension://test/'+p,onMessage:{addListener:f=>listeners.push(f)},getManifest:()=>({version:'0.4.0'})},storage:{local:{setAccessLevel:async()=>{},get:async keys=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(k=>Object.hasOwn(data,k)).map(k=>[k,structuredClone(data[k])])),set:async patch=>{writes++;Object.assign(data,structuredClone(patch));}}},tabs:{query:async()=>[{id:1}],sendMessage:async(id,m)=>broadcasts.push(m)},windows:{get:async()=>({state:windowState})},webRequest:{}};
 chrome.alarms={getAll:async()=>[],clear:async()=>{}};
 const context=vm.createContext({chrome,URL,Response,AbortController,structuredClone,setTimeout,clearTimeout,crypto:require('node:crypto').webcrypto,CampusProvider:{create:()=>({reset(){}})}});
 for(const f of ['core.js','theme-core.js','external-core.js','navigation-core.js','widget-core.js','portable-core.js','navigation-background.js','external-background.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),context);
 const send=(message,url='chrome-extension://test/data.html')=>new Promise(resolve=>{for(const listener of listeners)listener(message,{id:'test',url,frameId:0,tab:{id:1,windowId:2}},resolve);});
 return {data,send,broadcasts,setWindowState:s=>{windowState=s;},get writes(){return writes;}};
}
test('wallpaper authorization reads appearance only, with no storage writes or privileged configuration access',async()=>{
 const h=harness(),Core=require('../theme-core.js'),state=Core.normalizeState(),t=Core.createThemeDraft(state.themes[0],'fixture','Fixture');
 t.colors.primary='#118866';t.wallpaper={type:'video',path:'PRIVATE_LOCAL_FILE'};state.themes.push(t);state.activeId=t.id;h.data.update1Themes=state;
 const url='chrome-extension://test/wallpaper-editor.html?request=fixture',reply=await h.send({type:'HOME_EXTERNAL',action:'appearance-get'},url);
 assert.equal(reply.ok,true);assert.equal(reply.value.colors.primary,'#118866');assert.equal(h.writes,0);
 assert.deepEqual(Object.keys(reply.value).sort(),['colors','material','visuals']);assert.doesNotMatch(JSON.stringify(reply),/secret-|PRIVATE_LOCAL_FILE|wallpaper|username/);
 for(const page of ['sources.html','diagnostics.html']){
  const sender='chrome-extension://test/'+page;
  const appearance=await h.send({type:'HOME_EXTERNAL',action:'appearance-get'},sender);
  assert.equal(appearance.ok,true);assert.equal(appearance.value.colors.primary,'#118866');
  assert.doesNotMatch(JSON.stringify(appearance),/secret-|PRIVATE_LOCAL_FILE|wallpaper|username/);
  for(const action of ['configuration','portable-export','themes-get','save-webvpn'])assert.equal((await h.send({type:'HOME_EXTERNAL',action},sender)).ok,false);
 }
 for(const action of ['save-webvpn','portable-export','themes-set'])assert.equal((await h.send({type:'HOME_EXTERNAL',action},url)).ok,false);
 for(const invalid of ['https://zjuers.com/','chrome-extension://test/other.html','https://evil.test/'])assert.equal((await h.send({type:'HOME_EXTERNAL',action:'appearance-get'},invalid)).ok,false);
 assert.equal(h.writes,0);
});
test('invalid portable import performs no writes; valid import and restore preserve credentials',async()=>{const h=harness(),exported=await h.send({type:'HOME_EXTERNAL',action:'portable-export'});assert.equal(exported.ok,true);assert(!JSON.stringify(exported).includes('secret-'));const broken=structuredClone(exported.value);broken.settings.navigation={schemaVersion:99};assert.equal((await h.send({type:'HOME_EXTERNAL',action:'portable-import',data:broken})).ok,false);assert.equal(h.writes,0);const next=structuredClone(exported.value);next.settings.preferences.engine='Google';assert.equal((await h.send({type:'HOME_EXTERNAL',action:'portable-import',data:next})).ok,true);assert.equal(h.writes,1);assert.equal(h.data.preferences.engine,'Google');assert.equal(h.data.privateConfig.webvpn.username,'different');assert.equal(h.data.privateConfig.weather.key,'secret-key');assert.equal((await h.send({type:'HOME_EXTERNAL',action:'portable-restore'})).ok,true);assert.equal(h.data.preferences.engine,'Bing');assert.equal(h.data.update2ImportBackup.settings.preferences.engine,'Google');});
test('import preview validates the same file without writing or returning credentials',async()=>{
 const h=harness(),exported=await h.send({type:'HOME_EXTERNAL',action:'portable-export'});
 const data=structuredClone(exported.value);data.settings.preferences.engine='Google';
 const result=await h.send({type:'HOME_EXTERNAL',action:'portable-check',data});
 assert.equal(result.ok,true);assert.equal(result.value.valid,true);
 assert(!JSON.stringify(result).includes('secret-'));assert.equal(h.writes,0);assert.equal(h.data.preferences.engine,'Bing');
 data.settings.navigation={schemaVersion:99};
 assert.equal((await h.send({type:'HOME_EXTERNAL',action:'portable-check',data})).ok,false);
 assert.equal(h.writes,0);
});
test('webpage cannot export configuration or import credentials',async()=>{const h=harness();for(const url of ['https://zjuers.com/','https://evil.test/'])assert.equal((await h.send({type:'HOME_EXTERNAL',action:'portable-export'},url)).ok,false);assert.equal(h.writes,0);});
test('embedded source form saves independent VPN credentials; homepage cannot read or write them',async()=>{const h=harness();const m={type:'HOME_EXTERNAL',action:'save-webvpn',username:'vpn-only',password:'vpn-pass'};assert.equal((await h.send(m,'https://zjuers.com/')).ok,false);assert.equal((await h.send(m,'chrome-extension://test/account.html?section=webvpn')).ok,true);assert.equal(h.data.privateConfig.webvpn.username,'vpn-only');assert.equal(h.data.privateConfig.campus.username,'dummy');const c=await h.send({type:'HOME_EXTERNAL',action:'configuration'},'chrome-extension://test/account.html?section=webvpn');assert.equal(c.value.webvpnConfigured,true);assert(!JSON.stringify(c).includes('vpn-pass'));});
test('concurrent navigation writes reject stale revision and do not lose accepted edit',async()=>{const h=harness(),f=structuredClone(require('./navigation-fixture.json'));for(const links of Object.values(f))for(const l of links)l.href=new URL(l.href,'https://zjuers.com/').href;const read=await h.send({type:'HOME_NAV',action:'read',categories:f},'https://zjuers.com/');assert.equal(read.ok,true);const message={type:'HOME_NAV',action:'apply',categories:f,revision:read.value.state.revision,op:{type:'add',kind:'group',title:'第一组',icon:'star'}};const results=await Promise.all([h.send(message,'https://zjuers.com/'),h.send({...message,op:{...message.op,title:'第二组'}},'https://zjuers.com/')]);assert.deepEqual(results.map(r=>r.ok),[true,false]);assert.equal(h.data.navigationState.groups.length,1);});

test('navigation conflicts expose a machine-readable recovery code without accepting stale edits',async()=>{const h=harness(),f=structuredClone(require('./navigation-fixture.json'));for(const links of Object.values(f))for(const l of links)l.href=new URL(l.href,'https://zjuers.com/').href;const read=await h.send({type:'HOME_NAV',action:'read',categories:f},'https://zjuers.com/');const before=h.writes;const conflict=await h.send({type:'HOME_NAV',action:'apply',categories:f,revision:read.value.state.revision-1,op:{type:'fold',id:'dg-zju',value:true}},'https://zjuers.com/');assert.equal(conflict.ok,false);assert.equal(conflict.code,'NAV_CONFLICT');assert.equal(h.writes,before);});
test('wallpaper ratio records maximized viewport only and separates monitors',async()=>{const h=harness(),m={type:'HOME_EXTERNAL',action:'wallpaper-viewport',screen:'1920x1080@1',width:1440,height:900},send=x=>h.send({...m,...x},'https://zjuers.com/');assert.equal((await send()).value.measured,false);assert.equal(h.writes,0);h.setWindowState('maximized');assert.equal((await send()).value.ratio,1.6);assert.equal(h.writes,1);h.setWindowState('normal');assert.equal((await send({width:800,height:900})).value.ratio,1.6);assert.equal((await send({screen:'2560x1440@1'})).value.measured,false);assert.equal(h.writes,1);});
