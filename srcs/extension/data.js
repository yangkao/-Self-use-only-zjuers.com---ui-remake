(()=>{
 const byId=id=>document.getElementById(id);
 const chooser=byId('chooseFile'),input=byId('file'),fileName=byId('fileName');
 let busy=false,hasBackup=false;
 function updateButtons(){
  byId('backup').disabled=busy||!hasBackup;
  byId('restore').disabled=busy||!hasBackup;
 }
 async function call(action,args={}){
  const result=await chrome.runtime.sendMessage({type:'HOME_EXTERNAL',action,...args});
  if(!result?.ok)throw Error(result?.error||'扩展未响应');
  return result.value;
 }
 async function checkBackup(){
  hasBackup=!!await call('portable-backup');
  byId('backupState').textContent=hasBackup?'已保存导入前副本，可下载或恢复。':'暂无导入前副本。首次导入配置后会自动生成。';
  updateButtons();
 }
 function download(data,name){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
 }
 function feedback(trigger,text,tone){
  HomeControls.feedback(trigger.closest('.data-block').querySelector('output'),text,tone);
 }
 async function run(trigger,task,{validateOnly=false}={}){
  if(busy)return;
  const focused=document.activeElement===trigger;
  busy=true;HomeFrameState.busy('data',true);
  const controls=[...document.querySelectorAll('button,input')].filter(e=>!e.disabled);
  controls.forEach(e=>e.disabled=true);
  feedback(trigger,validateOnly?'正在校验文件…':'正在处理…');
  try{
   await task();
   if(!validateOnly){HomeFrameState.clean(document);await checkBackup();}
  }catch(e){
   feedback(trigger,e.message||'操作失败','error');
   if(validateOnly){fileName.textContent='尚未选择文件';HomeFrameState.clean(document);}
  }finally{
   busy=false;HomeFrameState.busy('data',false);
   controls.forEach(e=>e.disabled=false);updateButtons();
   if(focused&&!document.activeElement?.closest('.action-confirmation'))trigger.focus({preventScroll:true});
  }
 }
 chooser.onclick=()=>{HomeControls.dismissConfirmation(document);input.click();};
 byId('export').onclick=event=>{const trigger=event.currentTarget;void run(trigger,async()=>{
  download(await call('portable-export'),'zjuers-home-config.json');feedback(trigger,'已导出首页配置。','success');
 });};
 byId('backup').onclick=event=>{const trigger=event.currentTarget;void run(trigger,async()=>{
  const data=await call('portable-backup');if(!data)throw Error('暂无导入前副本');
  download(data,'zjuers-home-before-import.json');feedback(trigger,'已下载导入前副本。','success');
 });};
 byId('restore').onclick=event=>{
  const trigger=event.currentTarget;
  HomeControls.confirmAction(trigger,'将用导入前副本恢复首页配置，并把当前配置保存为新的副本。',()=>void run(trigger,async()=>{
   await call('portable-restore');feedback(trigger,'已恢复导入前配置。当前配置已保存为新副本。','success');
  }),{label:'恢复配置'});
 };
 input.onchange=()=>{
  const file=input.files[0];
  if(!file)return;
  input.value='';fileName.textContent=file.name;
  void run(chooser,async()=>{
   if(file.size>4*1024*1024)throw Error('配置文件不能超过 4 MB');
   let data;try{data=JSON.parse(await file.text());}catch{throw Error('无法读取 JSON 配置文件');}
   await call('portable-check',{data});
   feedback(chooser,'校验通过，请核对文件名和导入范围。');
   HomeControls.confirmAction(chooser,'文件 '+file.name+' 将覆盖导航、主题、搜索、问候、小组件及天气地点。当前配置会保存为副本，信息源凭据继续可用。',()=>void run(chooser,async()=>{
    await call('portable-import',{data});fileName.textContent='尚未选择文件';
    feedback(chooser,'配置已导入。可从「恢复副本」找回导入前配置。','success');
   }),{label:'导入配置',onCancel:()=>{
    fileName.textContent='尚未选择文件';HomeFrameState.clean(document);feedback(chooser,'已取消导入。');
   }});
  },{validateOnly:true});
 };
 void checkBackup().catch(error=>{byId('backupState').textContent=error.message;});
})();
