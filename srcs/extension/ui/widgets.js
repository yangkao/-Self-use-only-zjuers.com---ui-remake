(function(global){
 'use strict';
 const W=HomeWidgetsCore;
 const widgetSymbols={exams:'exam',date:'event',focus:'hourglass_top',stopwatch:'timer',interval:'timelapse'};
 const actionSymbols={up:'arrow_upward',down:'arrow_downward',remove:'close',config:'tune',drag:'drag_indicator'};
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const text=(e,value)=>{if(e&&e.textContent!==value)e.textContent=value;};
 const fmt=n=>{n=Math.max(0,Math.floor(n/1000));return (n>=3600?String(Math.floor(n/3600)).padStart(2,'0')+':':'')+String(Math.floor(n/60)%60).padStart(2,'0')+':'+String(n%60).padStart(2,'0');};
 function icon(kind){return HomeIcons.element(widgetSymbols[kind]||kind);}
 function paintQuickAction(button,running){
  const symbol=running?'pause':'play_arrow';
  if(button.dataset.icon===symbol)return;
  button.dataset.icon=symbol;
  const label=running?'暂停计时':'开始计时';
  button.title=label;
  button.setAttribute('aria-label',label);
  button.replaceChildren(HomeIcons.element(symbol));
 }
 function initialize(root,context){
  let saved={state:{schemaVersion:1,instances:[]},runtime:{}},source={entries:{},config:{}},page=0,capacity=5,pop=null,popId=null,disposed=false,busy=false,editing=false,dragId=null,editorKey='',repaintSettings=null;const drafts=new Map();
  const main=root.getElementById('mainView'),nav=root.getElementById('navigation');
  const app=root.querySelector('.app'),sheet=root.getElementById('widgetSheet'),sheetEntry=root.getElementById('narrowWidgets');
  const rail=el('aside',undefined,'widget-rail preview-control'),list=el('div',undefined,'widget-list'),paging=el('div',undefined,'widget-pagination'),tools=root.querySelector('.nav-edit-bar');rail.setAttribute('aria-label','首页小组件');rail.append(list,paging);main.append(rail);if(tools)rail.append(tools);
  const editToggle=tools.querySelector('.nav-edit-toggle'),editAdd=button('','添加组件',()=>openAdd(editAdd));
  editAdd.className='widget-add-inline nav-edit-add';editAdd.innerHTML=HomeIcons.svg('add_circle');editAdd.inert=true;tools.querySelector('.nav-edit-detail').append(editAdd);tools.classList.add('home-edit-bar');
  editToggle.addEventListener('click',()=>setEditing(editToggle.getAttribute('aria-pressed')==='true'));
  function placeRail(){
   if(context.narrow.matches){rail.style.removeProperty('top');rail.style.removeProperty('max-height');nav.before(rail);}
   else main.append(rail);
  }
  function closeSheet(restoreFocus=true){
   if(!sheet.open)return;
   closePopover();
   sheet.close();
   placeRail();
   if(restoreFocus&&context.narrow.matches)sheetEntry.focus();
  }
  sheetEntry.addEventListener('click',()=>{
   if(!context.narrow.matches||sheet.open||editing)return;
   sheet.append(rail);
   sheet.showModal();
   render();
  });
  root.getElementById('widgetSheetClose').onclick=()=>closeSheet();
  sheet.addEventListener('cancel',event=>{event.preventDefault();closeSheet();});
  sheet.addEventListener('click',event=>{
   if(event.target!==sheet)return;
   const box=sheet.getBoundingClientRect();
   if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)closeSheet();
  });
  function setEditing(value){closeSheet(false);closePopover();editing=value;editorKey='';paging.dataset.page='';rail.classList.toggle('is-widget-editing',editing);editAdd.inert=!editing;sheetEntry.disabled=editing;render();scheduleTimer();}

  function actionIcon(b,key){b.classList.add('widget-icon-action');b.replaceChildren(HomeIcons.element(actionSymbols[key]));return b;}
  async function move(id,offset){const next=structuredClone(saved.state),index=next.instances.findIndex(i=>i.id===id);if(index<0||index+offset<0||index+offset>=next.instances.length)return;const [item]=next.instances.splice(index,1);next.instances.splice(index+offset,0,item);try{await save(next);}catch(e){error(e);}}
  function renderEditor(){const key=JSON.stringify(saved.state);if(editorKey===key)return;editorKey=key;list.replaceChildren();paging.replaceChildren();for(const [index,i]of saved.state.instances.entries()){
   const row=el('div',undefined,'widget-edit-row'),heading=el('div',undefined,'widget-edit-heading'),name=el('span',i.config.name||W.definitions[i.kind].name),check=el('input');check.type='checkbox';check.setAttribute('role','switch');check.checked=i.enabled;check.setAttribute('aria-label','显示'+name.textContent);check.onchange=async()=>{const next=structuredClone(saved.state);next.instances.find(v=>v.id===i.id).enabled=check.checked;try{await save(next);}catch(e){error(e);}};heading.append(check,name);const actions=el('div',undefined,'widget-edit-actions');
   const handle=actionIcon(button('','拖动排序',()=>{}),'drag');handle.draggable=true;handle.ondragstart=e=>{dragId=i.id;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',i.id);};handle.ondragend=()=>dragId=null;actions.append(handle);
   for(const [key,offset]of [['up',-1],['down',1]]){const b=actionIcon(button('',offset<0?'上移':'下移',()=>void move(i.id,offset)),key);b.disabled=index+offset<0||index+offset>=saved.state.instances.length;actions.append(b);}
   if(Object.keys(W.definitions[i.kind].defaults||{}).length){const config=actionIcon(button('','配置组件',()=>openPopover(i,config)),'config');actions.append(config);}
   actions.append(actionIcon(button('','移除组件',async()=>{const next=structuredClone(saved.state);next.instances=next.instances.filter(v=>v.id!==i.id);try{await save(next);}catch(e){error(e);}}),'remove'));
   row.ondragover=e=>{if(dragId){e.preventDefault();e.dataTransfer.dropEffect='move';}};row.ondrop=e=>{e.preventDefault();const from=saved.state.instances.findIndex(v=>v.id===dragId),to=saved.state.instances.findIndex(v=>v.id===i.id);if(from>=0)void move(dragId,to-from);dragId=null;};row.append(heading,actions);list.append(row);
  }}
  function openAdd(anchor){closePopover();popId='add';pop=el('form',undefined,'widget-popover preview-control');pop.setAttribute('role','dialog');pop.setAttribute('aria-label','添加组件');pop.append(el('h3','添加组件'));const select=el('select');select.setAttribute('aria-label','组件类型');for(const [kind,d]of Object.entries(W.definitions)){if(!d.multiple&&saved.state.instances.some(i=>i.kind===kind))continue;const o=el('option',d.name);o.value=kind;select.append(o);}const add=button('添加','添加组件',()=>{});add.type='submit';add.disabled=!select.options.length;pop.append(select,add,button('取消','取消',closePopover));pop.onsubmit=async e=>{e.preventDefault();if(!select.value)return;const kind=select.value,next=structuredClone(saved.state);next.instances.push({id:crypto.randomUUID(),kind,enabled:true,config:{...W.definitions[kind].defaults}});try{await save(next);closePopover();}catch(e){error(e);}};root.querySelector('.app').append(pop);const r=anchor.getBoundingClientRect();pop.style.width='260px';pop.style.left=Math.max(12,r.left-272)+'px';pop.style.top=Math.max(12,Math.min(r.top,innerHeight-pop.offsetHeight-12))+'px';}
  const toast=el('div',undefined,'widget-toast preview-control');toast.setAttribute('role','status');root.querySelector('.app').append(toast);
  const seen=new Set(),pinned=new Set(),hovered=new Set(),suppressed=new Set();let seeded=false;
  async function call(action,data={}){const r=await chrome.runtime.sendMessage({type:'HOME_WIDGETS',action,...data});if(!r?.ok)throw Error(r?.error||'组件后台未响应');return r.value;}
  function error(e){toast.textContent=e.message;setTimeout(()=>toast.textContent='',6000);}
  function accept(s){const changed=JSON.stringify(saved.state)!==JSON.stringify(s.state);saved=s;if(changed)repaintSettings?.();for(const [id,r]of Object.entries(s.runtime)){const key=id+':'+r.completedAt;if(r.completedAt&&!seen.has(key)){seen.add(key);if(seeded||Date.now()-r.completedAt<60000){const i=s.state.instances.find(i=>i.id===id);if(i){toast.textContent=`${i.config.name} · 已完成`;setTimeout(()=>toast.textContent='',12000);}}}}seeded=true;render();scheduleTimer();}
  async function load(){try{accept(await call('read'));}catch(e){error(e);}}
  async function save(state){accept(await call('save',{state}));root.dispatchEvent(new CustomEvent('home-widgets-changed'));}
  async function operate(id,operation){try{accept(await call('timer',{id,operation}));if(popId===id)updateTimerControls();}catch(e){error(e);}}
  function updateTimerControls(){if(!pop)return;const i=saved.state.instances.find(x=>x.id===popId);if(!i||W.definitions[i.kind].source)return;const c=W.clock(i,saved.runtime[i.id]);const b=pop.querySelector('[data-run]');if(b)text(b,c.running?'暂停':c.done?'重新开始':'开始／继续');const out=pop.querySelector('output');if(out)text(out,clockText(i,c));}
  function clockText(i,c){if(i.kind==='date')return c.remaining===null?'选择日期':c.done?'日期已到':c.remaining>=86400000?`${Math.ceil(c.remaining/86400000)} 天`:fmt(c.remaining);if(c.done)return '已完成';return (i.kind==='interval'?`${c.phase==='rest'?'休息':'学习'} ${c.cycle}/${i.config.cycles} · `:'')+fmt(i.kind==='stopwatch'?c.elapsed:c.remaining);}
  function dataText(i){const d=W.definitions[i.kind],entry=source.entries[d.source],data=entry?.data;
   if(!data){const configured=i.kind==='weather'?source.config.weatherConfigured:['cc98','cc98Top'].includes(i.kind)?source.config.cc98Configured:source.config.campusConfigured;return {title:d.name,small:entry?.error||(!configured?'尚未配置':'正在加载…'),loading:configured&&(!entry||entry.status==='loading'),entry};}
   if(i.kind==='weather')return {title:`${Math.round(data.temperature)}°`,small:data.text,entry,weather:data};
   if(i.kind==='cc98')return {title:`${data.total??0} 条未读`,small:'CC98',entry};
   if(['courses','assignments','cc98Top'].includes(i.kind)){const items=W.listItems(i.kind,data,i.config.limit||5);return {title:d.name,small:items.length?'':i.kind==='cc98Top'?'暂无帖子':i.kind==='courses'?'今天暂无剩余课程':'暂无待完成作业',items,entry};}
   const field=i.kind==='assignments'?'deadline':'start',now=Date.now(),items=(data.items||[]).filter(x=>Number.isFinite(Date.parse(x[field]))&&Date.parse(x[field])>=now).sort((a,b)=>Date.parse(a[field])-Date.parse(b[field])),next=items[0];
   if(!next)return {title:d.name,small:'暂无后续安排',entry};
   return {title:next.title,small:new Date(next[field]).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}),entry};
  }
  function button(text,title,fn){const b=el('button',text);b.type='button';b.title=title;b.setAttribute('aria-label',title);b.onclick=fn;return b;}
  function paintCopy(copy,i,v){
   const signature=JSON.stringify([v.title,v.small,v.items,v.entry?.status,v.entry?.error]);if(copy.dataset.value===signature)return;copy.dataset.value=signature;
   copy.replaceChildren(el('strong',i.kind==='exams'?'最近考试':v.title),...(i.kind==='exams'&&v.title!==W.definitions.exams.name?[el('span',v.title,'widget-exam-name')]:[]),el('small',v.small));
   if(v.items){const entries=el('div',undefined,'widget-entries');for(const [index,item]of v.items.entries()){
    const entry=i.kind==='cc98Top'?el('a'):button('',item.title,()=>activate(i,entry));entry.className='widget-entry';if(i.kind==='cc98Top'){const url=HomeExternal.safeLink(item.url);if(url)entry.href=url;entry.target='_blank';entry.rel='noopener noreferrer';entry.title=item.title;}
    entry.append(el('span',(i.kind==='cc98Top'?`${index+1}. `:'')+item.title,'widget-entry-title'));
    if(i.kind!=='cc98Top'){const time=item[i.kind==='assignments'?'deadline':'start'];entry.append(el('small',new Date(time).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',...(i.kind==='assignments'?{month:'numeric',day:'numeric'}:{}),hour:'2-digit',minute:'2-digit',hour12:false})));}
    entries.append(entry);
   }copy.append(entries);}
   if(v.entry?.data&&v.entry.status!=='ready'){const mark=el('span',undefined,'widget-cache');mark.append(HomeIcons.element('history'));mark.title='正在使用缓存 · '+(v.entry.error||'更新中');mark.setAttribute('aria-label',mark.title);copy.append(mark);}
  }
  function paintNarrowSummary(button,i,value){
   const label=button.querySelector('.narrow-widget-label');
   text(label.querySelector('span'),i.config.name||W.definitions[i.kind].name);
   const summary=value.title===W.definitions[i.kind].name?value.small:[value.title,value.small].filter(Boolean).join(' · ');
   text(label.querySelector('small'),summary||'');
  }
  function render(){
   if(editing){renderEditor();return;}
   const enabled=saved.state.instances.filter(i=>i.enabled);
   const narrow=context.narrow.matches;
   capacity=narrow?Math.max(1,enabled.length):Math.max(1,Math.floor((innerHeight-rail.getBoundingClientRect().top-(parseFloat(getComputedStyle(rail).paddingTop)||0)-112)/62));
   const pages=Math.max(1,Math.ceil(enabled.length/capacity));
   if(!narrow)page=Math.min(page,pages-1);
   const visiblePage=narrow?0:page;
   const visible=enabled.slice(visiblePage*capacity,(visiblePage+1)*capacity),ids=new Set(visible.map(i=>i.id));for(const row of [...list.children])if(!ids.has(row.dataset.instanceId))row.remove();
   if(narrow&&!visible.length&&!list.firstElementChild)list.append(el('p','暂无已启用的小组件','widget-empty'));
   for(const [index,i]of visible.entries()){
    const existing=[...list.children].find(row=>row.dataset.instanceId===i.id);
    if(existing&&existing.dataset.signature===JSON.stringify(i)){
     const copy=existing.querySelector('.widget-copy'),b=existing.querySelector('.widget-button');
     if(W.definitions[i.kind].source){const v=dataText(i);paintCopy(copy,i,v);paintNarrowSummary(b,i,v);existing.classList.toggle('loading',!!v.loading);if(i.kind==='weather'){const key=JSON.stringify([v.weather?.text,v.weather?.code,new Date().getHours()]);if(b.dataset.weather!==key){b.dataset.weather=key;b.firstElementChild.replaceWith(v.weather?HomeExternal.weatherIcon(v.weather.text,v.weather.code):icon(i.kind));}}}
     else {const value=clockText(i,W.clock(i,saved.runtime[i.id]));text(copy.querySelector('small'),value);paintNarrowSummary(b,i,{title:W.definitions[i.kind].name,small:value});}
     if(list.children[index]!==existing)list.insertBefore(existing,list.children[index]||null);continue;
    }
    existing?.remove();
    const d=W.definitions[i.kind],row=el('div',undefined,'widget-row'),b=button('',d.name,()=>{if(pinned.has(i.id)){pinned.delete(i.id);suppressed.add(i.id);row.classList.remove('is-open');}else{pinned.add(i.id);suppressed.delete(i.id);row.classList.add('is-open');}b.setAttribute('aria-pressed',String(pinned.has(i.id)));b.setAttribute('aria-expanded',String(row.classList.contains('is-open')));syncInk();});b.className='widget-button';b.dataset.widgetId=i.id;const content=el('span',undefined,'widget-copy'),detail=['courses','assignments','cc98Top'].includes(i.kind)?el('div'):button('',d.name+'详情',()=>activate(i,detail));detail.className='widget-detail';detail.id='widget-detail-'+i.id;detail.append(content);b.setAttribute('aria-controls',detail.id);b.setAttribute('aria-pressed',String(pinned.has(i.id)));b.setAttribute('aria-expanded',String(pinned.has(i.id)));row.classList.toggle('is-open',pinned.has(i.id)||(hovered.has(i.id)&&!suppressed.has(i.id)));b.setAttribute('aria-expanded',String(row.classList.contains('is-open')));
    row.classList.toggle('widget-multi',['courses','assignments','cc98Top','exams'].includes(i.kind));
    row.dataset.instanceId=i.id;row.dataset.signature=JSON.stringify(i);
    const syncInk=()=>root.__homeControlsApi?.expansionInk(detail,content,row.classList.contains('is-open'));
    const expand=()=>{if(context.narrow.matches)return;hovered.add(i.id);if(!suppressed.has(i.id)){row.classList.add('is-open');b.setAttribute('aria-expanded','true');syncInk();}};const collapse=()=>{hovered.delete(i.id);suppressed.delete(i.id);if(!pinned.has(i.id)){row.classList.remove('is-open');b.setAttribute('aria-expanded','false');syncInk();}};row.addEventListener('pointerenter',expand);row.addEventListener('pointerleave',collapse);row.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))expand();});row.addEventListener('focusout',e=>{if(!row.contains(e.relatedTarget)&&!row.matches(':hover'))collapse();});
    const label=el('span',undefined,'narrow-widget-label');
    label.append(el('span'),el('small'));
    const arrow=el('span',undefined,'narrow-widget-chevron');
    arrow.append(HomeIcons.element('expand_more'));
    b.append(label,arrow);
    if(d.source){const value=dataText(i);b.prepend(value.weather?HomeExternal.weatherIcon(value.weather.text,value.weather.code):icon(i.kind));paintCopy(content,i,value);paintNarrowSummary(b,i,value);if(value.loading)row.classList.add('loading');}
    else {const c=W.clock(i,saved.runtime[i.id]),value=clockText(i,c);b.prepend(icon(i.kind));content.append(el('strong',i.config.name),el('small',value));paintNarrowSummary(b,i,{title:d.name,small:value});if(i.kind!=='date'){const quick=button('',c.running?'暂停计时':'开始计时',e=>{e.stopPropagation();void operate(i.id,c.running?'pause':'start');});quick.className='widget-quick';paintQuickAction(quick,c.running);row.append(quick);}}
    row.prepend(b,detail);list.insertBefore(row,list.children[index]||null);syncInk();
   }
   const pageKey=visiblePage+'/'+pages;if(paging.dataset.page!==pageKey){paging.dataset.page=pageKey;paging.replaceChildren();if(pages>1){
     const previous=button('','上一页组件',()=>{page=(page-1+pages)%pages;render();});
     const next=button('','下一页组件',()=>{page=(page+1)%pages;render();});
     previous.append(HomeIcons.element('chevron_left'));
     next.append(HomeIcons.element('chevron_right'));
     paging.append(previous,el('span',String(page+1)+' / '+pages),next);
    }}updateTimerControls();
  }
  function activate(i,anchor){if(!W.definitions[i.kind].source){openPopover(i,anchor);return;}
   if(i.kind==='cc98'){const url=HomeExternal.safeLink(source.entries.cc98?.data?.url);if(url)window.open(url.replace(/\/$/,'')+'/message','_blank','noopener');else {closeSheet(false);context.openSecondary('cc98');context.openSettings();root.__settingsRouter.select('sources');}return;}
   closeSheet(false);
   context.openSecondary(i.kind);
   if(['weather','courses'].includes(i.kind))root.__details?.open(i.kind);
   else if(!context.narrow.matches)root.querySelector(i.kind==='exams'?'.exam-card':'.assignments-card')?.scrollIntoView({block:'center',behavior:'smooth'});
  }
  function closePopover(){if(!pop)return;const fields=Object.fromEntries([...pop.querySelectorAll('input')].map(e=>[e.name,e.value]));drafts.set(popId,fields);pop.remove();pop=null;popId=null;}
  function openPopover(i,anchor){if(popId===i.id){closePopover();return;}closePopover();popId=i.id;pop=el('form',undefined,'widget-popover preview-control');pop.setAttribute('role','dialog');pop.setAttribute('aria-label',W.definitions[i.kind].name);pop.append(el('h3',W.definitions[i.kind].name));const values=drafts.get(i.id)||i.config;
   for(const [key,value]of Object.entries(i.config)){const label=el('label',{name:'名称',minutes:i.kind==='interval'?'学习（分钟）':'时长（分钟）',rest:'休息（分钟）',cycles:'循环次数',target:'目标日期与时间',limit:'最大条目数（1–20）'}[key]),input=el('input');input.name=key;input.type=key==='name'?'text':key==='target'?'datetime-local':'number';input.value=values[key]??value;if(key==='name'){input.maxLength=60;input.required=true;}else if(key==='target'){input.required=true;input.value=values[key]?String(values[key]).slice(0,16):'';}else{input.min=1;input.max=key==='limit'?20:key==='cycles'?100:1440;input.required=true;}label.append(input);pop.append(label);}
   if(!W.definitions[i.kind].source)pop.append(el('output',clockText(i,W.clock(i,saved.runtime[i.id]))));const actions=el('div',undefined,'widget-popover-actions');const commit=button('保存','保存组件配置',()=>{});commit.type='submit';actions.append(commit);if(!W.definitions[i.kind].source&&i.kind!=='date'){const run=button('开始／继续','开始或暂停计时',()=>{const current=saved.state.instances.find(x=>x.id===i.id);void operate(i.id,W.clock(current,saved.runtime[i.id]).running?'pause':'start');});run.dataset.run='';actions.append(run,button('重置','重置计时',()=>void operate(i.id,'reset')));}actions.append(button('关闭','关闭',()=>closePopover()));pop.append(actions);pop.onsubmit=async e=>{e.preventDefault();const next=structuredClone(saved.state),item=next.instances.find(x=>x.id===i.id);for(const input of pop.querySelectorAll('input'))item.config[input.name]=input.type==='number'?Number(input.value):input.value;try{W.validate(next);await save(next);drafts.delete(i.id);closePopover();drafts.delete(i.id);}catch(e){error(e);}};
   (sheet.open?sheet:app).append(pop);const r=anchor.getBoundingClientRect(),width=Math.min(290,innerWidth-24);pop.style.width=width+'px';pop.style.left=Math.max(12,r.left-width-12)+'px';pop.style.top=Math.max(12,Math.min(r.top,innerHeight-pop.offsetHeight-12))+'px';pop.querySelector('input')?.focus();updateTimerControls();
  }
  function renderSettings(parent){const rows=el('div',undefined,'widget-settings');parent.append(rows);function paint(){rows.replaceChildren();for(const [index,i]of saved.state.instances.entries()){const row=el('div',undefined,'widget-setting-row'),label=el('label'),check=el('input');check.type='checkbox';check.setAttribute('role','switch');check.checked=i.enabled;check.onchange=async()=>{const next=structuredClone(saved.state);next.instances[index].enabled=check.checked;try{await save(next);}catch(e){error(e);}paint();};label.append(check,document.createTextNode(i.config.name||W.definitions[i.kind].name));row.append(label);if(['courses','assignments'].includes(i.kind)){const limitLabel=el('label','最多','widget-limit'),limit=el('input');limit.type='number';limit.min=1;limit.max=20;limit.step=1;limit.value=i.config.limit||5;limit.setAttribute('aria-label',W.definitions[i.kind].name+'最大条目数');limit.onchange=async()=>{const next=structuredClone(saved.state);next.instances[index].config.limit=Number(limit.value);try{W.validate(next);await save(next);}catch(e){error(e);limit.value=saved.state.instances[index].config.limit||5;}};limitLabel.append(limit);row.append(limitLabel);}for(const offset of [-1,1]){const b=button('',offset<0?'上移':'下移',async()=>{const next=structuredClone(saved.state),[item]=next.instances.splice(index,1);next.instances.splice(index+offset,0,item);try{await save(next);paint();}catch(e){error(e);}});b.disabled=index+offset<0||index+offset>=saved.state.instances.length;row.append(actionIcon(b,offset<0?'up':'down'));}row.append(actionIcon(button('','移除组件',async()=>{const next=structuredClone(saved.state);next.instances.splice(index,1);try{await save(next);paint();}catch(e){error(e);}}),'remove'));rows.append(row);}
    const add=el('div',undefined,'widget-add-row'),select=el('select');select.setAttribute('aria-label','添加组件类型');for(const [kind,d]of Object.entries(W.definitions)){if(!d.multiple&&saved.state.instances.some(i=>i.kind===kind))continue;const o=el('option',d.name);o.value=kind;select.append(o);}const b=button('添加','添加小组件',async()=>{const kind=select.value;if(!kind)return;const next=structuredClone(saved.state);next.instances.push({id:crypto.randomUUID(),kind,enabled:true,config:{...(W.definitions[kind].defaults||{})}});try{await save(next);paint();}catch(e){error(e);}});b.disabled=!select.options.length;add.append(select,b);rows.append(add,el('p','计时完成同时在页面和系统通知中提醒；关闭浏览器期间继续计时。','custom-help'));}repaintSettings=()=>{if(parent.isConnected)paint();};paint();}
  root.__widgets={renderSettings,releaseSettings(){repaintSettings=null;},get enabledSources(){return saved.state.instances.filter(i=>i.enabled).map(i=>W.definitions[i.kind].source).filter(Boolean);},get hasSources(){return saved.state.instances.some(i=>i.enabled&&W.definitions[i.kind].source);}};
  root.addEventListener('home-external-state',e=>{source=e.detail;render();});
  root.addEventListener('home-secondary-open',closePopover);
  root.addEventListener('pointerdown',e=>{if(pop&&!pop.contains(e.target)&&!e.target.closest('.widget-button,.widget-edit-actions,.widget-add-inline'))closePopover();},true);
  root.addEventListener('keydown',e=>{if(e.key==='Escape'&&pop){e.stopImmediatePropagation();e.preventDefault();closePopover();}},true);
  const listener=m=>{if(m.type==='HOME_WIDGETS_CHANGED'||m.type==='HOME_CONFIG_CHANGED')void load();};chrome.runtime.onMessage.addListener(listener);
  // All measurements use viewport coordinates. The 24px ink gutter is outside
  // this content anchor; a short window reduces scrolling space, never its top.
  function position(){
   if(disposed||context.narrow.matches||app.classList.contains('is-secondary'))return;
   const card=root.querySelector('#navigation .nav-card'),search=root.querySelector('.search-shell');
   if(!card||!search)return;
   const top=Math.ceil(Math.max(16,card.getBoundingClientRect().top,search.getBoundingClientRect().bottom+24));
   const values={top:top+'px',maxHeight:Math.max(0,innerHeight-top-16)+'px'};
   for(const [key,value]of Object.entries(values))if(rail.style[key]!==value)rail.style[key]=value;
   render();
  }
  let layoutFrame=null;
  function schedulePosition(){if(disposed||layoutFrame!==null)return;layoutFrame=requestAnimationFrame(()=>{layoutFrame=null;position();});}
  const resize=()=>{closePopover();schedulePosition();};window.addEventListener('resize',resize);window.addEventListener('scroll',schedulePosition,{passive:true});
  function relayout(){
   closeSheet(false);
   placeRail();
   hovered.clear();
   suppressed.clear();
   if(!editing)list.replaceChildren();
   render();
   schedulePosition();
  }
  context.narrow.addEventListener('change',relayout);
  if(context.narrow.matches)placeRail();
  root.addEventListener('home-secondary-close',schedulePosition);
  const onMainTransition=e=>{if(e.target===root.getElementById('mainView')&&e.propertyName==='transform')schedulePosition();};root.addEventListener('transitionend',onMainTransition);
  const layoutObserver=new ResizeObserver(schedulePosition);for(const node of [root.querySelector('#navigation'),root.querySelector('.topbar'),root.querySelector('.search-shell')])if(node)layoutObserver.observe(node);
  document.fonts?.ready.then(schedulePosition);document.fonts?.addEventListener('loadingdone',schedulePosition);schedulePosition();
  root.addEventListener('keydown',e=>{if(e.key!=='Tab'||!pop)return;const items=[...pop.querySelectorAll('input,button')].filter(x=>!x.disabled),first=items[0],last=items.at(-1);if(e.shiftKey&&root.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&root.activeElement===last){e.preventDefault();first.focus();}},true);
  let timer,lastMinute=-1;function scheduleTimer(){clearTimeout(timer);if(disposed||document.hidden||editing)return;const seconds=saved.state.instances.some(i=>i.enabled&&!W.definitions[i.kind].source&&(()=>{const c=W.clock(i,saved.runtime[i.id]);return i.kind==='date'?c.remaining!=null&&c.remaining<86400000:!!c.running&&!c.done;})());timer=setTimeout(tick,seconds?1000:60000);}
  function tick(){if(disposed||document.hidden||editing)return;for(const i of saved.state.instances){if(W.definitions[i.kind].source)continue;const b=list.querySelector(`[data-widget-id="${i.id}"]`);if(!b)continue;const c=W.clock(i,saved.runtime[i.id]);const value=clockText(i,c);text(b.parentElement.querySelector('.widget-copy small'),value);paintNarrowSummary(b,i,{title:W.definitions[i.kind].name,small:value});const quick=b.parentElement.querySelector('.widget-quick');if(quick){paintQuickAction(quick,c.running);quick.onclick=e=>{e.stopPropagation();void operate(i.id,c.running?'pause':'start');};}}updateTimerControls();if(!busy&&saved.state.instances.some(i=>!W.definitions[i.kind].source&&W.clock(i,saved.runtime[i.id]).done&&!saved.runtime[i.id]?.notified)){busy=true;void load().finally(()=>busy=false);}const minute=Math.floor(Date.now()/60000);if(lastMinute!==minute){lastMinute=minute;render();}scheduleTimer();}
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)render();scheduleTimer();});
  window.addEventListener('pagehide',()=>{disposed=true;clearTimeout(timer);if(layoutFrame!==null)cancelAnimationFrame(layoutFrame);layoutObserver.disconnect();window.removeEventListener('resize',resize);window.removeEventListener('scroll',schedulePosition);root.removeEventListener('home-secondary-close',schedulePosition);root.removeEventListener('transitionend',onMainTransition);document.fonts?.removeEventListener('loadingdone',schedulePosition);chrome.runtime.onMessage.removeListener(listener);closePopover();},{once:true});
  void load().then(()=>root.__settingsRouter?.render());
 }
 global.HomeWidgetsUI={initialize};
})(globalThis);


