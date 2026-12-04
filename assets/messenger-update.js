/* SUHAS Messenger: app-scoped update prompt. No APK reinstall is required for web-content updates. */
(function(){
 'use strict';
 var VERSION_URL='/messenger-release.json';
 var KEY='suhas-messenger-installed-release';
 var NOTICE_ID='suhas-messenger-update-notice';
 function read(){try{return localStorage.getItem(KEY)||'';}catch(e){return '';}}
 function write(v){try{localStorage.setItem(KEY,v);}catch(e){}}
 function show(version){
  if(document.getElementById(NOTICE_ID))return;
  var style=document.createElement('style');
  style.textContent='#'+NOTICE_ID+'{position:fixed;z-index:2147483000;top:calc(12px + env(safe-area-inset-top));left:12px;right:12px;max-width:430px;margin:auto;display:flex;align-items:center;gap:10px;padding:11px 12px;border:1px solid #c8d7ee;border-radius:14px;background:linear-gradient(180deg,#fff,#edf4ff);color:#172b4d;box-shadow:0 8px 28px #102b5140;font:13px/1.35 Arial,sans-serif}#'+NOTICE_ID+' strong{display:block;font-size:14px}#'+NOTICE_ID+' small{display:block;color:#52627b;margin-top:2px}#'+NOTICE_ID+' .actions{margin-left:auto;display:flex;align-items:center;gap:5px}#'+NOTICE_ID+' .install{border:1px solid #0849a9;border-radius:9px;padding:9px 12px;background:linear-gradient(180deg,#398bff,#0849a9);color:#fff;font-weight:800;font-size:12px;white-space:nowrap}#'+NOTICE_ID+' .close{border:0;background:transparent;color:#52627b;font-size:20px;padding:3px 5px}';
  document.head.appendChild(style);
  var box=document.createElement('div');box.id=NOTICE_ID;box.setAttribute('role','status');box.setAttribute('aria-live','polite');
  var copy=document.createElement('span');var title=document.createElement('strong');title.textContent='Software Updated';
  var detail=document.createElement('small');detail.textContent='A new Suhas Messenger version is ready.';
  copy.append(title,detail);
  var actions=document.createElement('span');actions.className='actions';
  var install=document.createElement('button');install.type='button';install.className='install';install.textContent='Install Now';
  install.addEventListener('click',function(){
   install.disabled=true;install.textContent='Updating…';write(version);
   var url=new URL(location.href);url.searchParams.set('_sm_update',version);location.replace(url.href);
  });
  var close=document.createElement('button');close.type='button';close.className='close';close.textContent='×';close.setAttribute('aria-label','Close update notice');close.addEventListener('click',function(){box.remove();});
  actions.append(install,close);box.append(copy,actions);(document.body||document.documentElement).appendChild(box);
 }
 async function check(){
  try{
   var response=await fetch(VERSION_URL+'?check='+Date.now(),{cache:'no-store'});
   if(!response.ok)return;
   var data=await response.json();if(!data||!data.version)return;
   var installed=read();
   if(!installed||installed!==String(data.version))show(String(data.version));
  }catch(e){console.warn('Suhas Messenger update check unavailable:',e);}
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',check,{once:true});else check();
})();