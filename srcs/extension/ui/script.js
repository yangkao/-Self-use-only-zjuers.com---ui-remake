/* SPDX-License-Identifier: GPL-3.0-only
 * Portions adapted with reference to nightTab by zombieFox and contributors.
 * ZJUers-specific modifications by yangkao, 2026-10-15. See THIRD_PARTY_NOTICES.md.
 */
function initializeHome(root, context) {
const prefs = context.prefs;
HomeControls.initialize(root);
let saveQueue = Promise.resolve();
function savePreferences() {
  const snapshot = {...prefs,folds:prefs.remember ? [...prefs.folds] : [false,false,false,false]};
  saveQueue = saveQueue.then(() => HomeExternal.call('preferences-set',{value:snapshot})).then(()=>true).catch(error => {
    console.error('偏好保存失败',error); showMessage('设置保存失败，请检查扩展错误。','error');return false;
  });
  return saveQueue;
}
function showMessage(text,tone) {HomeControls.feedback(root.querySelector('.settings-message'),text,tone);}
let eagleInstance = 0;
function eagleSvg() {
  const id = `qiushi-${++eagleInstance}`;
  // Crop the supplied 318 × 253 emblem around the eagle. The polygon
  // excludes the surrounding ring; white becomes transparent before tinting.
  return `<svg class="qiushi-eagle" viewBox="112 106 85 69" aria-hidden="true"><defs><clipPath id="${id}-crop"><path d="M114 108H196L184 145 156 175 127 145Z"/></clipPath><filter id="${id}-ink" color-interpolation-filters="sRGB"><feColorMatrix result="ink" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1 0 0 0 1"/><feFlood flood-color="currentColor"/><feComposite operator="in" in2="ink"/></filter></defs><image href="${context.resource('assets/emblem.png')}" width="318" height="253" clip-path="url(#${id}-crop)" filter="url(#${id}-ink)"/></svg>`;
}
function iconSvg(key,className) { return key === 'eagle' ? eagleSvg() : HomeIcons.svg(key,className); }
root.querySelectorAll('[data-home-symbol]').forEach(node => node.prepend(HomeIcons.element(node.dataset.homeSymbol)));

const navController=HomeNavigationUI.initialize(root,context,{iconSvg,savePreferences,onEditChange:syncEditEntry});

const settings = {
  themes: {kicker:'LOCAL THEMES',title:'主题与壁纸',body:''},
  visual: {kicker:'VISUAL',title:'视觉',body:''},
  greeting: {kicker:'GREETING',title:'问候',body:''},
  campus: { kicker: 'CAMPUS SERVICES', title: '校内服务', body: `<p class="empty-state">正在加载信息…</p>` },
  weather: { kicker: 'WEATHER', title: '天气', body: `<p class="empty-state">正在加载信息…</p>` },
  appearance: { kicker: 'APPEARANCE', title: '搜索与界面', body: `<section class="settings-section"><h3 class="settings-section-title">搜索</h3><div class="setting-row"><div>默认搜索引擎<small>主界面仍可即时切换</small></div><select class="setting-select" aria-label="默认搜索引擎"><option>Bing</option><option>Google</option><option>必应学术</option></select></div></section><section class="settings-section"><h3 class="settings-section-title">导航</h3><div class="setting-row"><div>记住分组折叠状态<small>首次打开时所有分组默认展开</small></div><button class="setting-button" type="button">关闭</button></div><div class="setting-row"><span>恢复全部展开</span><button class="setting-button" type="button">恢复</button></div></section>` },
  data: { kicker: 'DATA & ABOUT', title: '数据与关于', body: `<p class="empty-state">正在加载信息…</p>` }
};

const body = root.querySelector('.app');
const secondary = root.getElementById('secondaryView');
const topbar = root.querySelector('.topbar');
const topbarAnchor = document.createComment('main header location');
topbar.before(topbarAnchor);
const panel = root.getElementById('settingsPanel');
const narrow = matchMedia('(max-width: 600px)');
const overviewEntry = root.getElementById('narrowOverview');
const editEntry = root.getElementById('narrowEdit');
const overviewTabs = [...root.querySelectorAll('[data-overview-tab]')];
const overviewCards = [...root.querySelectorAll('[data-overview-card]')];
let activeCard = 'weather';
let secondaryOrigin, settingsOrigin, settingsCard, homeScroll;
let settingsClosing;
function showOverviewCard(key = activeCard) {
  activeCard = key;
  for (const tab of overviewTabs) tab.setAttribute('aria-pressed', String(tab.dataset.overviewTab === key));
  for (const card of overviewCards) card.hidden = narrow.matches && card.dataset.overviewCard !== key;
}
for (const tab of overviewTabs) tab.addEventListener('click', () => showOverviewCard(tab.dataset.overviewTab));
narrow.addEventListener('change', () => showOverviewCard());
showOverviewCard();
function syncEditEntry(editing) {
  editEntry.setAttribute('aria-pressed', String(editing));
  editEntry.querySelector('span').textContent = editing ? '完成编辑' : '编辑首页';
}
editEntry.addEventListener('click', () => root.querySelector('.nav-edit-toggle').click());
function setMainInert(value) {
  root.getElementById('mainView').inert=value;root.querySelector('.search-shell').inert=value;
  root.querySelector('.freshman-guide').inert=value;
}
function openSecondary(card) {
  if (card) showOverviewCard(card);
  if (body.classList.contains('is-secondary')) return;
  secondaryOrigin = root.activeElement;
  homeScroll = window.scrollY;
  secondary.prepend(topbar);
  body.classList.add('is-secondary');
  secondary.inert = false;
  secondary.setAttribute('aria-hidden', 'false');
  setMainInert(true);
  secondary.querySelector('.secondary-heading h1').focus({preventScroll:true});
  root.dispatchEvent(new CustomEvent('home-secondary-open'));
}
function closeSecondary() {
  if (panel.open) return;
  topbarAnchor.after(topbar);
  body.classList.remove('is-secondary');
  secondary.inert = true;
  secondary.setAttribute('aria-hidden', 'true');
  setMainInert(false);
  window.scrollTo({top:homeScroll,behavior:'instant'});
  const target = secondaryOrigin?.isConnected && secondaryOrigin.getClientRects().length ? secondaryOrigin :
    narrow.matches ? overviewEntry : root.getElementById('searchInput');
  target.focus({preventScroll:true});
  root.dispatchEvent(new CustomEvent('home-secondary-close'));
}
function openSettings(trigger) {
  if(panel.open)return;
  settingsOrigin=trigger||root.getElementById('settingsTrigger');
  settingsCard=trigger?.closest('.info-card');
  root.__settingsRouter?.open();
  panel.inert=false;
  panel.setAttribute('aria-hidden','false');
  secondary.inert=true;
  panel.showModal();
  panel.classList.add('open');
  root.getElementById('settingsClose').focus({preventScroll:true});
}
function closeSettings() {
  if(settingsClosing)return settingsClosing;
  if(!panel.open)return Promise.resolve();
  const finish=()=>{
    root.__settingsRouter?.close();
    panel.close();
    panel.classList.remove('open','closing');
    panel.inert=true;
    panel.setAttribute('aria-hidden','true');
    secondary.inert=false;
    settingsClosing=null;
    const returnTo=settingsOrigin?.isConnected?settingsOrigin:
      settingsCard?.querySelector('.card-state-action')||settingsCard?.querySelector('.source-heading');
    (returnTo||root.getElementById('settingsTrigger')).focus({preventScroll:true});
  };
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){
    finish();
    return Promise.resolve();
  }
  panel.getBoundingClientRect();
  panel.classList.add('closing');
  const slide=panel.getAnimations().find(animation=>animation.transitionProperty==='transform');
  if(slide)return settingsClosing=slide.finished.then(finish,finish);
  finish();
  return Promise.resolve();
}
secondary.inert=true;panel.inert=true;
root.addEventListener('contextmenu', event => {
  if (body.classList.contains('is-secondary') || navController.editing) return;
  if (event.target.closest('.preview-control, button, input, a, select')) return;
  event.preventDefault(); openSecondary();
});
overviewEntry.addEventListener('click', () => openSecondary());
secondary.addEventListener('click', event => { if (!event.target.closest('.preview-control, button, a, .secondary-heading')) closeSecondary(); });
root.getElementById('settingsTrigger').addEventListener('click',()=>openSettings());
root.addEventListener('home-source-settings',event=>{
  openSettings(event.detail.trigger);
  root.__settingsRouter?.openSource(event.detail.key);
});
root.getElementById('settingsClose').addEventListener('click', closeSettings);
panel.addEventListener('click',event=>{
  if(event.target!==panel)return;
  const box=panel.getBoundingClientRect();
  if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)closeSettings();
});
panel.addEventListener('cancel',event=>{
  event.preventDefault();
  if(!root.__settingsRouter?.closeDirectory(true))closeSettings();
});
root.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  if (panel.classList.contains('open')) {
    event.preventDefault();
    if (!root.__settingsRouter?.closeDirectory(true)) closeSettings();
  } else if (body.classList.contains('is-secondary')) closeSecondary();
});
const engineButton = root.getElementById('engineButton');
const engineMenu = root.getElementById('engineMenu');
const engineIcons = {
  Bing: '<path fill="currentColor" stroke="none" d="M5 2v17l5 3 10-6v-5l-10-4 2 6 4 2-6 3V5Z"/>',
  Google: '',
  '浙大通': '',
  '知乎': '',
  '有道': '<path d="M4 3h16v18H4z" fill="currentColor" stroke="none"/><path d="M7 7h10M11 5l-4 7M10 10h6v8M10 10v9M10 13h6M10 16h6" stroke="var(--theme-panel,#281733)" stroke-width="1.5"/>',
  'B站': '',
  CSDN: '',
  Github: '<path fill="currentColor" stroke="none" d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.86c-2.78.6-3.37-1.18-3.37-1.18-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.64-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03A9.6 9.6 0 0 1 12 6.82c.85 0 1.7.11 2.5.34 1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.84-2.34 4.69-4.57 4.94.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z"/>',
  'GH镜': '',
  '学术词': '<path d="M3 3h15v18H3V3ZM6 7h8M6 11h6M6 15h7M20 6h2v13h-2"/>',
  '学术镜': '<path d="m2 7 10-5 10 5-10 5ZM6 10v6c3 3 7 3 10 1M18 20h5m-2-2 2 2-2 2"/>',
  '学术2': '<path d="m2 7 10-5 10 5-10 5ZM6 10v6c3 3 7 3 10 1M18 17c0-3 5-3 5 0 0 2-5 2-5 5h5"/>'
};
const engineReferences = {Google:'google', CSDN:'csdn', 'B站':'bilibili', '知乎':'zhihu'};
let engineReferenceInstance = 0;
function engineSvg(name) {
  if (!Object.hasOwn(engineIcons,name)) return HomeIcons.svg('search');
  if (engineReferences[name]) {
    const id = `search-reference-${++engineReferenceInstance}`;
    // Alpha masks are extracted from the supplied PNGs without redrawing their
    // contours. Tint their original pixels with the active theme's icon color.
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><defs><filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feFlood flood-color="currentColor"/><feComposite operator="in" in2="SourceAlpha"/></filter></defs><image x="1" y="1" width="22" height="22" preserveAspectRatio="xMidYMid meet" href="${context.resource('assets/search-reference-'+engineReferences[name]+'.png')}" filter="url(#${id})"/></svg>`;
  }
  if (name === '浙大通') return eagleSvg();
  if (name === 'GH镜') return `<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="translate(0 0) scale(.82)">${engineIcons.Github}</g><rect x="13" y="14" width="11" height="10" rx="3" fill="var(--theme-panel,#281733)" stroke="none"/><path d="M15 19h7m-3-3 3 3-3 3" stroke="currentColor" fill="none" stroke-width="1.8"/></svg>`;
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${engineIcons[name]}</svg>`;
}
engineButton.innerHTML = engineSvg('Bing');
engineMenu.innerHTML = Object.keys(engineIcons).map(name => `<button type="button" data-engine="${name}" aria-pressed="${name === 'Bing'}" class="${name === 'Bing' ? 'selected' : ''}">${engineSvg(name)}<span>${name}</span><span class="engine-check" aria-hidden="true">${HomeIcons.svg('check')}</span></button>`).join('');
function populateEngineSetting() {
  const select = root.querySelector('.setting-select');
  if (select) {select.innerHTML = Object.keys(engineIcons).map(name => `<option>${name}</option>`).join(''); select.value = prefs.engine;}
}

const searchInput = root.getElementById('searchInput');
const searchClear = root.getElementById('searchClear');
const engineDropdown=HomeControls.bindMenu(root,{button:engineButton,menu:engineMenu,onSelect:choice=>{selectEngine(choice.dataset.engine);savePreferences();searchInput.focus();}});
function closeEngineMenu(){engineDropdown.close();}
searchInput.addEventListener('input', () => { searchClear.hidden = !searchInput.value; });
searchInput.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) {event.preventDefault(); submitSearch();} });
searchClear.addEventListener('click', () => { searchInput.value = ''; searchClear.hidden = true; searchInput.focus(); });
root.getElementById('searchSubmit').addEventListener('click', submitSearch);
root.getElementById('settingsPanel').addEventListener('click', event => { if (event.target.matches('.setting-button, .pill-group button')) event.target.blur(); });
root.querySelectorAll('.settings-tab').forEach(button => button.addEventListener('click', () => { root.querySelectorAll('.settings-tab').forEach(tab => tab.classList.remove('active')); button.classList.add('active'); const data = settings[button.dataset.tab]; root.getElementById('settingsKicker').textContent = data.kicker; root.getElementById('settingsTitle').textContent = data.title; root.getElementById('settingsBody').innerHTML = data.body; root.querySelector('.settings-content').scrollTop = 0; }));
root.getElementById('settingsBody').innerHTML = settings.campus.body;
root.querySelectorAll('.settings-tab').forEach(button => button.addEventListener('click', populateEngineSetting));

function renderClock(values,showSeconds) {
  const clock=root.getElementById('clock'),fields=showSeconds?['hour','minute','second']:['hour','minute'];
  const mode=showSeconds?'seconds':'minutes';
  if(clock.dataset.mode!==mode){
    clock.replaceChildren();
    fields.forEach((field,index)=>{
      if(index){const separator=document.createElement('span');separator.className='time-separator';separator.textContent=':';clock.append(separator);}
      const pair=document.createElement('span');pair.className='clock-field';
      clock.append(pair);
    });
    clock.dataset.mode=mode;
    if(typeof window!=='undefined'&&typeof requestAnimationFrame==='function'){
      if(!clock.updateReservedWidth){
        let frame=0,key='';
        const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
        const measure=()=>{
          frame=0;if(!ctx||!clock.isConnected)return;
          const s=getComputedStyle(clock),font=`${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
          const next=[font,s.columnGap,clock.dataset.mode].join('|');if(key===next)return;key=next;
          ctx.font=font;
          const widest=count=>{let width=0;for(let i=0;i<count;i++)width=Math.max(width,ctx.measureText(String(i).padStart(2,'0')).width);return width;};
          const seconds=clock.dataset.mode==='seconds',pairs=seconds?3:2,gap=parseFloat(s.columnGap)||0;
          const width=widest(24)+(pairs-1)*widest(60)+(pairs-1)*ctx.measureText(':').width+(pairs*2-2)*gap;
          clock.style.width=Math.ceil(width)+'px';
        };
        const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
        clock.updateReservedWidth=schedule;
        const app=clock.closest('.app'),observer=app?new MutationObserver(schedule):null;
        if(app)observer.observe(app,{attributes:true,attributeFilter:['style','class']});
        window.addEventListener('resize',schedule);
        const fontsChanged=()=>{key='';schedule();};
        document.fonts?.ready.then(fontsChanged);document.fonts?.addEventListener('loadingdone',fontsChanged);
        window.addEventListener('pagehide',()=>{cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener('resize',schedule);document.fonts?.removeEventListener('loadingdone',fontsChanged);},{once:true});
      }
      clock.updateReservedWidth();
    }
  }
  fields.forEach((field,index)=>{
    const value=String(values[field]).padStart(2,'0'),pair=clock.children[index*2];
    if(pair.textContent!==value)pair.textContent=value;
  });
}
function updateClock() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false,day:'numeric',month:'short'}).formatToParts(now);
  const values = Object.fromEntries(parts.map(part => [part.type,part.value]));
  const day = Number(values.day);
  const suffix = day % 100 >= 11 && day % 100 <= 13 ? 'th' : ({1:'st',2:'nd',3:'rd'}[day % 10] || 'th');
  renderClock(values,prefs.showSeconds);
  const date=root.getElementById('date'),dateKey=`${day}-${values.month}`;
  if(date.dataset.clockDate!==dateKey){date.innerHTML=`${day}${suffix}<span class="date-separator">/</span>${values.month}`;date.dataset.clockDate=dateKey;}
}
// These four legacy headings belong to this initializer; CC98 owns its own header.
root.querySelectorAll('.info-card.weather-card,.info-card.schedule-card,.info-card.exam-card,.info-card.assignments-card').forEach(card => {
  const key = ['weather','schedule','exam','assignments'].find(name => card.classList.contains(`${name}-card`));
  const heading = card.querySelector('.eyebrow');
  if (!key || !heading) return;
  heading.insertAdjacentHTML('afterbegin', iconSvg(key));
  if (key !== 'weather') heading.dataset.sourceLink = key;
});
let clockTimer;
function scheduleClock(){clearTimeout(clockTimer);updateClock();const step=prefs.showSeconds?1000:60000;clockTimer=setTimeout(scheduleClock,step-Date.now()%step+10);}
scheduleClock();window.addEventListener('pagehide',()=>clearTimeout(clockTimer),{once:true});
const hour = Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',hour:'2-digit',hour12:false}).format(new Date())); root.getElementById('greeting').textContent = `${hour < 11 ? '早上好' : hour < 18 ? '下午好' : '晚上好'}，Zjuer`;
setTimeout(() => root.getElementById('greeting').classList.add('show'), 160);
setTimeout(() => root.getElementById('greeting').classList.remove('show'), 2700);


function selectEngine(name) {
  prefs.engine = name;
  engineButton.innerHTML = engineSvg(name); engineButton.setAttribute('aria-label',`切换搜索引擎：${name}`);
  engineMenu.querySelectorAll('button').forEach(button => {const selected=button.dataset.engine === name;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));button.setAttribute('aria-selected',String(selected));});
  const select=root.querySelector('.setting-select');if(select) select.value=name;
}
function submitSearch() {
  closeEngineMenu(); const url = HomeCore.searchUrl(prefs.engine,searchInput.value);
  if (url) window.open(url,'_blank','noopener,noreferrer'); else searchInput.focus();
}
function applyVisuals() {
  body.classList.toggle('rotate-brand',prefs.rotateLogo);
  body.style.setProperty('--video-brightness',String(.68 + (55-prefs.shade)*.006));
  body.style.setProperty('--secondary-blur',`${prefs.blur*14/36}px`);
  body.classList.toggle('enhanced',prefs.contrast === 'enhanced');
}
function renderSettingsControls() {
  populateEngineSetting();
  const area=root.getElementById('settingsBody');
  if(area.querySelector('.setting-select')){
   const row=document.createElement('label');row.className='setting-row';const label=document.createElement('span');label.textContent='ZJUers 图标旋转';const toggle=document.createElement('input');toggle.type='checkbox';toggle.setAttribute('role','switch');toggle.setAttribute('aria-label','ZJUers 图标旋转');toggle.checked=prefs.rotateLogo;toggle.onchange=()=>{prefs.rotateLogo=toggle.checked;applyVisuals();savePreferences();};row.append(label,toggle);area.querySelectorAll('.settings-section')[1]?.append(row);
  }
  area.querySelectorAll('.setting-button').forEach(button => {
    const text=button.textContent.trim();
    if (text==='关闭') {button.dataset.action='remember';button.textContent=prefs.remember?'开启':'关闭';button.setAttribute('aria-pressed',String(prefs.remember));}
    else if(text==='恢复')button.dataset.action='expand';
    else if(text==='重置')button.dataset.action='reset';
    else {button.disabled=true;button.title='此功能本轮尚未接入';}
  });
  area.querySelectorAll('.setting-slider').forEach((input,index) => {input.dataset.preference=index===0?'shade':'blur';input.value=prefs[input.dataset.preference];});
  area.querySelectorAll('.pill-group button').forEach((button,index) => {button.dataset.contrast=index?'enhanced':'standard';button.classList.toggle('selected',button.dataset.contrast===prefs.contrast);});
  area.querySelectorAll('.setting-value').forEach(value => {if(value.textContent.includes('静态预览'))value.textContent='0.2.0';});
  const clockRow=document.createElement('div');clockRow.className='setting-row';const label=document.createElement('span');label.textContent='显示秒数';const toggle=document.createElement('button');toggle.type='button';toggle.className='setting-button';toggle.textContent=prefs.showSeconds?'开启':'关闭';toggle.setAttribute('aria-pressed',String(prefs.showSeconds));toggle.onclick=()=>{prefs.showSeconds=!prefs.showSeconds;toggle.textContent=prefs.showSeconds?'开启':'关闭';toggle.setAttribute('aria-pressed',String(prefs.showSeconds));scheduleClock();savePreferences();};clockRow.append(label,toggle);area.append(clockRow);
  area.insertAdjacentHTML('beforeend','<output class="settings-message" aria-live="polite"></output>');
}
function expandAll() {
  navController.expandAll();
  prefs.folds=[false,false,false,false];
  root.querySelectorAll('.nav-section').forEach(section => {
    section.classList.remove('is-collapsed');section.querySelector('.collapse-region').inert=false;
    const button=section.querySelector('.collapse-button');button.setAttribute('aria-expanded','true');button.setAttribute('aria-label',`折叠${section.querySelector('.section-title').textContent}`);
  });
}
root.querySelectorAll('.settings-tab').forEach(button => button.addEventListener('click',renderSettingsControls));
root.getElementById('settingsBody').addEventListener('change',event => {
  if(event.target.matches('.setting-select')) {selectEngine(event.target.value);savePreferences();}
});
root.getElementById('settingsBody').addEventListener('input',event => {
  const key=event.target.dataset.preference;if(!key)return;
  prefs[key]=Number(event.target.value);applyVisuals();savePreferences();
});
root.getElementById('settingsBody').addEventListener('click',event => {
  const action=event.target.dataset.action;
  if(action==='remember') {prefs.remember=!prefs.remember;event.target.textContent=prefs.remember?'开启':'关闭';event.target.setAttribute('aria-pressed',String(prefs.remember));}
  if(action==='expand') expandAll();
  if(action==='reset') {Object.assign(prefs,HomeCore.preferences());expandAll();selectEngine(prefs.engine);applyVisuals();root.getElementById('settingsBody').innerHTML=settings.data.body;renderSettingsControls();}
  if(event.target.dataset.contrast) {prefs.contrast=event.target.dataset.contrast;applyVisuals();event.target.parentElement.querySelectorAll('button').forEach(button=>button.classList.toggle('selected',button===event.target));}
  if(action || event.target.dataset.contrast) {
    const output=root.querySelector('.settings-message');
    HomeControls.feedback(output,'正在保存…');
    void savePreferences().then(ok=>{if(ok)HomeControls.feedback(output,'界面偏好已更新。','success');});
  }
});
const guideButton=root.querySelector('.freshman-guide');
guideButton.setAttribute('aria-label','打开2026新生宝典');
guideButton.addEventListener('click',()=>window.open(context.guideInfo.href,'_blank','noopener,noreferrer'));
if(context.guideInfo.title)guideButton.dataset.tip=context.guideInfo.title;
const tooltip=document.createElement('div');
tooltip.className='nav-tooltip preview-control';
tooltip.id='navigationTooltip';
tooltip.setAttribute('aria-hidden','true');
tooltip.setAttribute('role','tooltip');
root.querySelector('.app').append(tooltip);
let tipAnchor, tipToggle, tipTimer;
function hideTip() {
  clearTimeout(tipTimer);
  tooltip.setAttribute('aria-hidden','true');
  tipToggle?.setAttribute('aria-expanded','false');
  tipToggle=tipAnchor=null;
}
function showTip(element,toggle=null) {
  clearTimeout(tipTimer);
  tipToggle?.setAttribute('aria-expanded','false');
  tipAnchor=element;
  tipToggle=toggle;
  toggle?.setAttribute('aria-expanded','true');
  tooltip.textContent=element.dataset.tip;
  tooltip.setAttribute('aria-hidden','false');
  const rect=element.getBoundingClientRect(),width=tooltip.offsetWidth,height=tooltip.offsetHeight;
  const left=Math.max(8,Math.min(document.documentElement.clientWidth-width-8,rect.left+(rect.width-width)/2));
  const above=rect.top-height-6>=8;
  const top=above?rect.top-height-6:Math.min(innerHeight-height-8,rect.bottom+6);
  tooltip.dataset.placement=above?'above':'below';
  tooltip.style.left=`${left}px`;tooltip.style.top=`${Math.max(8,top)}px`;
}
function deferTipClose() {
  clearTimeout(tipTimer);
  tipTimer=setTimeout(hideTip,160);
}
root.addEventListener('pointerover',event=>{
  if(tooltip.contains(event.target)){clearTimeout(tipTimer);return;}
  const el=event.target.closest('[data-tip]');
  if(el&&event.pointerType!=='touch'&&!tipToggle)showTip(el);
});
root.addEventListener('pointerout',event=>{
  const origin=event.target.closest('[data-tip],.nav-tooltip');
  if(!tipToggle&&origin&&!origin.contains(event.relatedTarget)&&root.activeElement!==tipAnchor)deferTipClose();
});
root.addEventListener('focusin',event=>{const el=event.target.closest('[data-tip]');if(el)showTip(el);});
root.addEventListener('focusout',event=>{if(event.target===tipAnchor&&!tipAnchor.matches(':hover')&&!tooltip.matches(':hover'))deferTipClose();});
root.addEventListener('click',event=>{
  const toggle=event.target.closest('.nav-tip-toggle');
  if(toggle){
    if(toggle===tipToggle)hideTip();
    else showTip(toggle.parentElement.querySelector('[data-tip]'),toggle);
  }else if(tipToggle&&!tooltip.contains(event.target))hideTip();
});
root.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&tipAnchor){
    hideTip();
    event.preventDefault();
    event.stopImmediatePropagation();
  }
},true);
root.addEventListener('home-secondary-open',hideTip);
window.addEventListener('scroll',hideTip,{passive:true});
window.addEventListener('resize',hideTip,{passive:true});
selectEngine(prefs.engine);applyVisuals();renderSettingsControls();
root.querySelector('video').muted=true;
HomeCustomize.initialize(root,{...context,openSecondary,openSettings});
root.__settingsBase={appearance(){root.getElementById('settingsBody').insertAdjacentHTML('beforeend',settings.appearance.body);renderSettingsControls();},async editNavigation(){await closeSettings();closeSecondary();if(!navController.editing)root.querySelector('.nav-edit-toggle').click();if(narrow.matches)editEntry.focus();},reset(){Object.assign(prefs,HomeCore.preferences());expandAll();selectEngine(prefs.engine);applyVisuals();scheduleClock();return savePreferences();}};
if(globalThis.HomeWidgetsUI)HomeWidgetsUI.initialize(root,{...context,narrow,openSecondary,openSettings});
if(globalThis.HomeSettings)HomeSettings.initialize(root,{...context,narrow});
}
