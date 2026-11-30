/* Suhas Messenger — chat + audio/video calls on Supabase (Realtime + WebRTC).
   Used by social.html (Messaging tab) and messenger.html (standalone). */
(function(){
'use strict';
const M=window.SuhasMessenger={};
let sb,me,opts={},root=null,active=null,convs=[],filter='all',online=new Set(),presenceCh=null,threadCh=null,msgCh=null,typingT=null,pollT=null;
const PC={};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DEF='assets/suhas-net-logo-96.png';
const safeUrl=u=>/^https?:\/\//i.test(u||'')?u:'';
const $=(s,r)=>(r||document).querySelector(s);
function toast(t,bad){let e=document.getElementById('sm-toast');if(!e){e=document.createElement('div');e.id='sm-toast';document.body.appendChild(e)}e.textContent=t;e.className=bad?'bad':'';e.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>e.style.display='none',3200)}
const must=r=>{if(r&&r.error)throw r.error;return r};
async function profs(ids){ids=[...new Set(ids.filter(Boolean))].filter(i=>!PC[i]);if(!ids.length)return;const r=await sb.from('suhas_public_profiles').select('user_id,full_name,position,company,headline,profile_photo_url').in('user_id',ids);(r.data||[]).forEach(p=>PC[p.user_id]=p);ids.forEach(i=>{if(!PC[i])PC[i]={user_id:i,full_name:'Suhas Net Member'}})}
const nm=id=>(PC[id]&&PC[id].full_name)||'Suhas Net Member';
const photo=id=>safeUrl(PC[id]&&PC[id].profile_photo_url)||DEF;
const av=(id,c='')=>`<span class="sm-avw ${c}"><img class="sm-av" src="${esc(photo(id))}" alt="" onerror="this.src='${DEF}'">${online.has(id)?'<i class="sm-on"></i>':''}</span>`;
const hm=d=>new Date(d).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
function ago(d){const s=(Date.now()-new Date(d))/1000;if(s<60)return'now';if(s<3600)return Math.floor(s/60)+'m';if(s<86400)return hm(d);if(s<604800)return new Date(d).toLocaleDateString([],{weekday:'short'});return new Date(d).toLocaleDateString()}
const css=`
.sm-app{display:grid;grid-template-columns:340px minmax(0,1fr);grid-template-rows:minmax(0,1fr);height:100%;min-height:0;overflow:hidden;background:#fff;color:#101828;font:14px/1.45 Inter,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.sm-app *{box-sizing:border-box}.sm-app button{font:inherit;cursor:pointer}
.sm-app.chat{height:var(--sm-vv-height,100%);min-height:0}
.sm-l{border-right:1px solid #e1e5ec;display:flex;flex-direction:column;min-width:0;overflow:hidden}
.sm-r{display:flex;flex-direction:column;min-width:0;min-height:0;height:100%;overflow:hidden;background:#fff}
.sm-h{display:flex;align-items:center;gap:8px;padding:12px 14px}.sm-h h2{margin:0;font-size:22px;flex:1}
.sm-ib{border:0;background:#eef1f6;width:36px;height:36px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:17px;color:#0b5fff}.sm-ib:hover{background:#dde6f7}.sm-ib.plain{background:none;color:#0b5fff}.sm-ib:disabled{opacity:.5}
.sm-s{margin:0 14px 8px;position:relative}.sm-s input{width:100%;height:38px;border:0;background:#eef1f6;border-radius:20px;padding:0 14px;font:inherit}
.sm-f{display:flex;gap:6px;padding:0 14px 8px}.sm-f button{border:0;background:#eef1f6;border-radius:16px;padding:5px 13px;font-weight:600;color:#5b6678}.sm-f button.on{background:#dbe7ff;color:#0b5fff}
.sm-list{flex:1;overflow:auto}
.sm-c{display:flex;gap:10px;align-items:center;padding:9px 14px;cursor:pointer}.sm-c:hover{background:#f3f6ff}.sm-c.on{background:#e7efff}
.sm-c .t{flex:1;min-width:0}.sm-c b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sm-c .p{color:#5b6678;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sm-c.un b,.sm-c.un .p{font-weight:800;color:#101828}
.sm-dot{width:10px;height:10px;border-radius:50%;background:#0b5fff;flex:none}
.sm-avw{position:relative;display:inline-block;flex:none}.sm-av{width:48px;height:48px;border-radius:50%;object-fit:cover;background:#dde5f5;display:block}.sm-avw.s .sm-av{width:36px;height:36px}.sm-avw.l .sm-av{width:96px;height:96px}
.sm-on{position:absolute;right:0;bottom:0;width:13px;height:13px;border-radius:50%;background:#31c553;border:2px solid #fff}.sm-avw.s .sm-on{width:10px;height:10px}
.sm-th{display:flex;align-items:center;gap:10px;padding:8px 14px;border-bottom:1px solid #e1e5ec}.sm-th .t{flex:1;min-width:0}.sm-th b{display:block}.sm-th .st{font-size:12px;color:#5b6678}
.sm-msgs{flex:1 1 0;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:14px;display:flex;flex-direction:column;gap:2px;background:#fff}
.sm-day{align-self:center;color:#5b6678;font-size:12px;margin:10px 0 4px}
.sm-b{max-width:72%;padding:8px 12px;border-radius:18px;background:#eef1f6;overflow-wrap:anywhere;white-space:pre-wrap;align-self:flex-start;position:relative}
.sm-b.me{align-self:flex-end;background:#0b5fff;color:#fff}.sm-b.call{background:none;border:1px solid #e1e5ec;color:#5b6678;font-size:13px;align-self:center;max-width:90%}
.sm-b img,.sm-b video{max-width:260px;max-height:300px;border-radius:12px;display:block}.sm-b.media{padding:3px;background:none}
.sm-b a{color:inherit;text-decoration:underline}
.sm-meta{font-size:11px;color:#5b6678;align-self:flex-end;margin:0 6px 4px}.sm-meta.o{align-self:flex-start}
.sm-typing{height:18px;font-size:12px;color:#5b6678;padding:0 16px}
.sm-form{display:flex;flex:0 0 auto;flex-shrink:0;align-items:center;gap:6px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));border-top:1px solid #e1e5ec;position:relative;bottom:auto;left:auto;right:auto;background:#fff;z-index:20;min-height:60px}
.sm-form input[type=text]{flex:1;height:40px;border:0;background:#eef1f6;border-radius:20px;padding:0 16px;font:inherit}
.sm-emo{position:absolute;bottom:58px;left:10px;background:#fff;border:1px solid #e1e5ec;border-radius:12px;box-shadow:0 8px 24px #0003;padding:8px;display:none;grid-template-columns:repeat(8,1fr);gap:2px;z-index:5;max-width:92vw}
.sm-emo.open{display:grid}.sm-emo button{border:0;background:none;font-size:22px;padding:3px;border-radius:6px}.sm-emo button:hover{background:#eef1f6}
.sm-empty{margin:auto;text-align:center;color:#5b6678;padding:30px}
.sm-back{display:none}
.sm-menu{position:fixed;background:#fff;border:1px solid #e1e5ec;border-radius:12px;box-shadow:0 10px 30px #0003;padding:6px;z-index:9000;min-width:200px}.sm-menu button,.sm-menu a{display:block;width:100%;text-align:left;border:0;background:none;padding:9px 12px;border-radius:8px;color:#101828;text-decoration:none;font-size:14px}.sm-menu button:hover,.sm-menu a:hover{background:#f3f6ff}
.sm-mod{position:fixed;inset:0;background:#0007;z-index:9500;display:flex;align-items:flex-start;justify-content:center;padding:6vh 12px;overflow:auto}.sm-mod>div{background:#fff;border-radius:14px;width:100%;max-width:460px;overflow:hidden}
.sm-mod .hd{display:flex;align-items:center;padding:14px 16px;border-bottom:1px solid #e1e5ec}.sm-mod .hd b{flex:1;font-size:17px}
#sm-toast{position:fixed;left:50%;bottom:80px;transform:translateX(-50%);background:#101828;color:#fff;padding:10px 18px;border-radius:24px;z-index:9999;display:none;max-width:90vw}#sm-toast.bad{background:#b42318}
/* call overlay */
.sm-call{position:fixed;inset:0;z-index:9800;background:#0b1220;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:Inter,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.sm-call video.rv{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}
.sm-call video.lv{position:absolute;right:14px;top:14px;width:110px;height:150px;object-fit:cover;border-radius:12px;background:#222;border:2px solid #fff3;z-index:2;transform:scaleX(-1)}
.sm-call .who{position:relative;z-index:2;text-align:center;text-shadow:0 2px 8px #0008}.sm-call .who h2{margin:12px 0 4px;font-size:26px}.sm-call .who .s{opacity:.85}
.sm-call .ctl{position:absolute;bottom:34px;left:0;right:0;display:flex;justify-content:center;gap:18px;z-index:3}
.sm-call .ctl.incoming{gap:0}.sm-call .ctl .handset{width:30px;height:30px;display:block}.sm-call .ctl .handset.accept{transform:rotate(-45deg)}.sm-call .ctl .handset.decline{transform:rotate(135deg)}
.sm-call .ctl button{width:58px;height:58px;border-radius:50%;border:1px solid #ffffff55;font-size:24px;background:linear-gradient(145deg,#526987,#18263d);color:#fff;backdrop-filter:blur(6px);box-shadow:inset 0 2px 3px #ffffff55,0 7px 16px #0008;transition:transform .14s,filter .14s}.sm-call .ctl button:active{transform:translateY(2px) scale(.96);filter:brightness(.92)}.sm-call .ctl button.off{background:#fff;color:#101828}.sm-call .ctl button.end{background:linear-gradient(145deg,#ff7777,#c91424);border-color:#ffb0b0;box-shadow:inset 0 2px 3px #ffffff66,0 7px 16px #0008}.sm-call .ctl button.acc{background:linear-gradient(145deg,#48df83,#07883e);border-color:#a5ffd0;box-shadow:inset 0 2px 3px #ffffff88,0 7px 16px #0008}
.sm-call .ctl.incoming{padding:0 5vw;justify-content:center}
.sm-call .swp{--p:0;position:relative;width:min(92vw,400px);height:84px;border-radius:42px;display:flex;align-items:center;justify-content:space-between;padding:0 8px;background:linear-gradient(90deg,rgba(220,38,38,calc(.22 + max(-1*var(--p),0)*.6)) 0%,rgba(255,255,255,.09) 50%,rgba(22,163,74,calc(.22 + max(var(--p),0)*.6)) 100%);border:1px solid #ffffff30;backdrop-filter:blur(8px);overflow:hidden;user-select:none;-webkit-user-select:none}
.sm-call .ctl .sw-side{width:auto;height:60px;border-radius:30px;display:flex;align-items:center;gap:8px;padding:0 14px;font-size:15px;color:#fff;border:0;box-shadow:none;backdrop-filter:none;background:none!important;z-index:1;position:relative;font-weight:600}
.sm-call .ctl .sw-side b{font-weight:700;letter-spacing:.2px}
.sm-call .ctl .sw-side .sw-ic{width:44px;height:44px;border-radius:50%;display:grid;place-items:center}
.sm-call .ctl .sw-side.swd .sw-ic{background:linear-gradient(145deg,#ff7777,#c91424)}
.sm-call .ctl .sw-side.swa .sw-ic{background:linear-gradient(145deg,#48df83,#07883e)}
.sm-call .sw-side .handset{width:22px;height:22px}.sm-call .handset.decline{transform:rotate(135deg)}.sm-call .handset.accept{transform:rotate(-45deg)}
.sm-call .sw-knob{position:absolute;left:50%;top:50%;margin:-30px 0 0 -30px;width:60px;height:60px;border-radius:50%;background:#fff;color:#0b1220;display:grid;place-items:center;box-shadow:0 6px 16px #0009;touch-action:none;cursor:grab;z-index:2;will-change:transform}
.sm-call .sw-knob .handset{width:26px;height:26px;transform:rotate(-45deg)}
.sm-call .sw-knob.drag{cursor:grabbing}
.sm-call .sw-hint{position:absolute;left:0;right:0;bottom:-18px;display:none;text-align:center;font-size:10px;letter-spacing:.3px;opacity:.65;pointer-events:none}
@media(max-width:380px){.sm-call .ctl .sw-side{padding:0 8px;font-size:13px}}
.sm-call .who .sm-av{width:120px;height:120px;margin:auto}
@media(max-width:760px){.sm-app{grid-template-columns:1fr}.sm-app.chat .sm-l{display:none}.sm-app:not(.chat) .sm-r{display:none}.sm-back{display:inline-flex}.sm-b{max-width:84%}.sm-call video.lv{width:90px;height:125px}}
/* Standalone SUHAS Messenger app shell: branded header, app navigation and functional settings/call surfaces. */
.sm-app.branded{grid-template-rows:minmax(0,1fr) 64px}
.sm-app.branded .sm-bottom{grid-column:1/-1;grid-row:2;display:flex;align-items:center;justify-content:space-around;gap:4px;padding:4px 10px calc(4px + env(safe-area-inset-bottom));border-top:1px solid #e1e5ec;background:#fff;z-index:30}
.sm-app.branded .sm-bottom button{display:flex;flex:1;max-width:110px;min-width:0;height:54px;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:0;border-radius:13px;background:transparent;color:#667085}
.sm-app.branded .sm-bottom button span{font-size:22px;line-height:1.1}
.sm-app.branded .sm-bottom button small{font-size:11px;font-weight:650}
.sm-app.branded .sm-bottom button.active{background:#e7f0ff;color:#0b5fff}
.sm-app.branded .sm-l,.sm-app.branded .sm-r{grid-row:1;min-height:0}
.sm-app.branded.chat{grid-template-rows:minmax(0,1fr)}
.sm-app.branded.chat .sm-bottom{display:none}
.sm-call-person{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #e1e5ec}
.sm-call-person .t{flex:1;min-width:0}.sm-call-person .p{overflow:hidden;color:#667085;font-size:12px;text-overflow:ellipsis;white-space:nowrap}
.sm-call-action{width:38px;height:38px;border:0;border-radius:50%;background:#e7f0ff;color:#0b5fff;font-size:17px}
.sm-settings section{padding:12px 0;border-bottom:1px solid #e1e5ec}
.sm-settings h3{margin:0 0 8px;color:#0b5fff;font-size:14px}
.sm-settings p,.sm-settings small{color:#667085;font-size:12px;line-height:1.5}
.sm-settings label{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 0}
.sm-settings label span{display:flex;flex-direction:column;gap:3px}
.sm-settings input{width:42px;height:24px;accent-color:#0b5fff}
.sm-setting-link{display:flex;align-items:center;justify-content:space-between;width:100%;padding:12px 0;border:0;border-bottom:1px solid #eef0f3;background:#fff;color:#101828;text-align:left;text-decoration:none;font:inherit}
.sm-setting-link span{color:#667085}
.sm-settings-note{margin:6px 0 0}
@media(max-width:760px){
 .sm-app.branded{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) 64px}
 .sm-app.branded:not(.chat) .sm-l{display:flex}
 .sm-app.branded:not(.chat) .sm-r{display:none}
 .sm-app.branded.chat{grid-template-rows:minmax(0,1fr)}
 .sm-app.branded.chat .sm-bottom{display:none}
}

/* SuhasNet premium messaging controls — same compact dimensions, evenly spaced navigation. */
.sm-app:not(.branded) .sm-h{gap:10px}
.sm-app:not(.branded) .sm-ib{flex:0 0 38px;width:38px;height:38px;min-width:38px;min-height:38px;padding:0;border:1px solid #ffffffa8;border-radius:50%;color:#fff;background:linear-gradient(145deg,#4da5f5 0%,#0966c2 58%,#064b9b 100%);box-shadow:inset 0 1px 2px #ffffff9c,0 3px 7px #0a66c233}
.sm-app:not(.branded) .sm-ib[data-new-chat]{background:linear-gradient(145deg,#45d6bd 0%,#079b87 58%,#087568 100%);box-shadow:inset 0 1px 2px #ffffffa6,0 3px 7px #079b8740}
.sm-app:not(.branded) .sm-ib[data-lmenu]{background:linear-gradient(145deg,#a78bfa 0%,#7050d8 58%,#5136a8 100%);box-shadow:inset 0 1px 2px #ffffffa6,0 3px 7px #7050d840}
.sm-app:not(.branded) .sm-ib:hover{filter:brightness(1.06);transform:translateY(-1px)}
.sm-app:not(.branded) .sm-ib:active{transform:translateY(1px);filter:brightness(.96)}
.sm-app:not(.branded) .sm-bottom{display:flex;align-items:stretch;justify-content:space-between;gap:0;width:100%;padding:7px 8px calc(7px + env(safe-area-inset-bottom));border-top:1px solid #dce5f0;background:linear-gradient(180deg,#fff 0%,#f4f8fd 100%);box-shadow:0 -3px 12px #163c6812}
.sm-app:not(.branded) .sm-bottom button{display:flex;flex:1 1 25%;width:25%;max-width:none;min-width:0;height:48px;flex-direction:column;align-items:center;justify-content:center;gap:2px;margin:0 3px;padding:3px 2px;border:1px solid #d9e4f2;border-radius:10px;background:linear-gradient(145deg,#fff 0%,#edf3fa 100%);color:#536579;box-shadow:inset 0 1px 1px #fff,0 2px 4px #183b7018;transition:background .15s,box-shadow .15s,transform .15s}
.sm-app:not(.branded) .sm-bottom button span{font-size:19px;line-height:1.1}
.sm-app:not(.branded) .sm-bottom button small{font-size:11px;line-height:1.15;font-weight:650;white-space:nowrap}
.sm-app:not(.branded) .sm-bottom button.active{border-color:#8bbcf0;background:linear-gradient(145deg,#eaf5ff 0%,#cfe5fb 100%);color:#075ca8;box-shadow:inset 0 1px 2px #fff,0 2px 6px #0a66c226}
.sm-app:not(.branded) .sm-bottom button:active{transform:translateY(1px)}
@media(max-width:380px){.sm-app:not(.branded) .sm-bottom{padding-left:5px;padding-right:5px}.sm-app:not(.branded) .sm-bottom button{margin:0 2px}.sm-app:not(.branded) .sm-bottom button small{font-size:10px}}
/* SuhasNet inbox visual refresh: LinkedIn-inspired styling, isolated from standalone Messenger. */
.sm-app:not(.branded){grid-template-columns:360px minmax(0,1fr);background:#f3f6f8;color:#191919;font-family:Arial,Inter,-apple-system,"Segoe UI",sans-serif}
.sm-app:not(.branded) .sm-l{background:#fff;border:1px solid #d8dde3;border-radius:12px;box-shadow:0 1px 2px #0000000d}
.sm-app:not(.branded) .sm-h{min-height:68px;padding:14px 16px 10px;border-bottom:1px solid #e8eaed;gap:9px}
.sm-app:not(.branded) .sm-h h2{font-size:21px;font-weight:750;letter-spacing:-.45px;color:#191919}
.sm-app:not(.branded) .sm-ib{width:38px;height:38px;border:1px solid #d5dbe2;background:#fff;color:#0a66c2;box-shadow:0 1px 2px #0000000c;transition:background .15s,transform .15s,box-shadow .15s}
.sm-app:not(.branded) .sm-ib:hover{background:#eef6fc;box-shadow:0 2px 5px #00000012}
.sm-app:not(.branded) .sm-ib:active{transform:scale(.95)}
.sm-app:not(.branded) .sm-s{margin:12px 14px 10px}
.sm-app:not(.branded) .sm-s input{height:40px;padding:0 15px;border:1px solid #d5dbe2;border-radius:6px;background:#f3f6f8;color:#191919}
.sm-app:not(.branded) .sm-s input:focus{outline:2px solid #70b5f9;outline-offset:1px;background:#fff}
.sm-app:not(.branded) .sm-f{gap:18px;padding:0 16px 8px;border-bottom:1px solid #e8eaed}
.sm-app:not(.branded) .sm-f button{position:relative;padding:8px 2px;border:0;border-radius:0;background:transparent;color:#56616c;font-size:13px;font-weight:650}
.sm-app:not(.branded) .sm-f button.on{background:transparent;color:#0a66c2}
.sm-app:not(.branded) .sm-f button.on:after{content:"";position:absolute;left:0;right:0;bottom:-9px;height:3px;border-radius:3px;background:#0a66c2}
.sm-app:not(.branded) .sm-list{background:#fff}
.sm-app:not(.branded) .sm-c{min-height:82px;padding:12px 14px;gap:12px;border-bottom:1px solid #e8eaed;background:#fff;transition:background .15s}
.sm-app:not(.branded) .sm-c:hover{background:#f3f8fc}
.sm-app:not(.branded) .sm-c.on{background:#edf5fc;box-shadow:inset 3px 0 #0a66c2}
.sm-app:not(.branded) .sm-c .sm-av{width:54px;height:54px;border:1px solid #d8dde3}
.sm-app:not(.branded) .sm-c .sm-on{width:13px;height:13px;right:0;bottom:0;border:2px solid #fff;background:#16a765}
.sm-app:not(.branded) .sm-c b{font-size:14px;font-weight:650;color:#191919}
.sm-app:not(.branded) .sm-c .p{margin-top:3px;color:#56616c;font-size:12px;font-weight:400}
.sm-app:not(.branded) .sm-c.un b,.sm-app:not(.branded) .sm-c.un .p{font-weight:750;color:#191919}
.sm-app:not(.branded) .sm-r{overflow:hidden;border:1px solid #d8dde3;border-radius:12px;background:#fff;box-shadow:0 1px 2px #0000000d}
.sm-app:not(.branded) .sm-th{min-height:68px;padding:10px 16px;border-bottom:1px solid #e8eaed;background:#fff}
.sm-app:not(.branded) .sm-th .sm-av{width:42px;height:42px;border:1px solid #d8dde3}
.sm-app:not(.branded) .sm-th b{font-size:14px;color:#191919}
.sm-app:not(.branded) .sm-th .st{font-size:12px;color:#687782}
.sm-app:not(.branded) .sm-msgs{padding:18px;background:#f3f6f8}
.sm-app:not(.branded) .sm-b{padding:10px 13px;border:1px solid #e0e5ea;border-radius:14px 14px 14px 4px;background:#fff;color:#191919;box-shadow:0 1px 1px #00000008}
.sm-app:not(.branded) .sm-b.me{border-color:#0a66c2;background:#0a66c2;color:#fff;border-radius:14px 14px 4px 14px}
.sm-app:not(.branded) .sm-form{padding:10px 12px calc(10px + env(safe-area-inset-bottom));border-top:1px solid #e0e5ea;background:#fff}
.sm-app:not(.branded) .sm-form input[type=text]{height:42px;border:1px solid #d5dbe2;border-radius:22px;background:#f3f6f8}
.sm-app:not(.branded) .sm-form .sm-ib{border:0;background:#eef6fc;box-shadow:none}
.sm-app:not(.branded) .sm-form #sm-send{background:#0a66c2;color:#fff}
@media(max-width:760px){.sm-app:not(.branded){grid-template-columns:minmax(0,1fr);background:#fff}.sm-app:not(.branded) .sm-l,.sm-app:not(.branded) .sm-r{border:0;border-radius:0;box-shadow:none}.sm-app:not(.branded) .sm-c{min-height:84px;padding:12px 14px}.sm-app:not(.branded) .sm-c .sm-av{width:56px;height:56px}}

`;
function injectCss(){if(document.getElementById('sm-css'))return;const s=document.createElement('style');s.id='sm-css';s.textContent=css;document.head.appendChild(s)}
let smViewportBound=false;
function syncChatViewport(){
 const vv=window.visualViewport;
 if(!root||!root.isConnected||!root.classList.contains('chat'))return;
 const baseTop=Math.max(0,Number(root.dataset.smBaseTop)||0);
 const vvHeight=Math.round(vv?vv.height:window.innerHeight);
 const offset=Math.max(0,Math.round(vv?vv.offsetTop:0));
 const layoutBottom=Math.round(window.innerHeight);
 const visualBottom=Math.min(layoutBottom,offset+vvHeight);
 // Android WebView may resize either the layout viewport or only the visual viewport.
 // Detect both cases so the composer sits directly against the keyboard, not above it.
 const screenHeight=Math.round((window.screen&&window.screen.height)||layoutBottom);
 const keyboardOpen=(layoutBottom<screenHeight-140)||(vvHeight<layoutBottom-140);
 const bottomNav=(!opts.brand&&!keyboardOpen)?78:0;
 const visibleBottom=keyboardOpen?visualBottom:Math.max(0,layoutBottom-bottomNav);
 const h=Math.max(200,visibleBottom-(baseTop+offset));
 root.style.setProperty('--sm-vv-height',h+'px');
 root.style.height=h+'px';
 root.style.minHeight='0';
 root.style.maxHeight=h+'px';
 root.style.transform=offset?'translateY('+offset+'px)':'none';
 const form=$('#sm-form',root);
 if(form){
  form.style.flex='0 0 auto';
  form.style.flexShrink='0';
  form.style.marginBottom='0';
 }
 if(active&&document.activeElement===$('#sm-in',root)){
  requestAnimationFrame(()=>{const list=$('#sm-msgs',root);if(list)list.scrollTop=list.scrollHeight});
 }
}
function bindChatViewport(){
 if(smViewportBound)return;smViewportBound=true;
 if(window.visualViewport){
  window.visualViewport.addEventListener('resize',syncChatViewport,{passive:true});
  window.visualViewport.addEventListener('scroll',syncChatViewport,{passive:true});
 }
 window.addEventListener('resize',syncChatViewport,{passive:true});
}
// ---------------- menu / modal helpers ----------------
function popMenu(anchor,items){closePop();const m=document.createElement('div');m.className='sm-menu';m.id='sm-pop';m.innerHTML=items.map((it,i)=>it.href?`<a href="${esc(it.href)}">${it.l}</a>`:`<button data-i="${i}">${it.l}</button>`).join('');document.body.appendChild(m);
 const r=anchor.getBoundingClientRect();m.style.top=Math.min(r.bottom+4,innerHeight-m.offsetHeight-8)+'px';m.style.left=Math.max(8,Math.min(r.right-m.offsetWidth,innerWidth-m.offsetWidth-8))+'px';
 m.onclick=e=>{const b=e.target.closest('button');if(!b)return;const it=items[+b.dataset.i];closePop();it.fn&&it.fn()};setTimeout(()=>document.addEventListener('click',closePop,{once:true}),0)}
function closePop(){const m=document.getElementById('sm-pop');if(m)m.remove()}
function modal(title,html){closeModal();const d=document.createElement('div');d.className='sm-mod';d.id='sm-modal';d.innerHTML=`<div><div class="hd"><b>${esc(title)}</b><button class="sm-ib plain" data-x>✕</button></div><div style="padding:12px 16px 16px">${html}</div></div>`;d.onclick=e=>{if(e.target===d||e.target.closest('[data-x]'))closeModal()};document.body.appendChild(d);return d}
function closeModal(){const d=document.getElementById('sm-modal');if(d)d.remove()}
// ---------------- conversations ----------------
async function findConv(other){const old=await sb.from('suhas_conversation_members').select('conversation_id').eq('user_id',me);let found=null;
 if(old.data&&old.data.length){const m=await sb.from('suhas_conversation_members').select('conversation_id').in('conversation_id',old.data.map(x=>x.conversation_id)).eq('user_id',other);found=m.data&&m.data[0]&&m.data[0].conversation_id}
 if(!found){const c=must(await sb.from('suhas_conversations').insert({created_by:me}).select('id').single());must(await sb.from('suhas_conversation_members').insert([{conversation_id:c.data.id,user_id:me},{conversation_id:c.data.id,user_id:other}]));found=c.data.id}return found}
async function loadConvs(){
 const m=await sb.from('suhas_conversation_members').select('conversation_id').eq('user_id',me);const ids=(m.data||[]).map(x=>x.conversation_id);convs=[];
 if(ids.length){const [o,lm]=await Promise.all([sb.from('suhas_conversation_members').select('conversation_id,user_id').in('conversation_id',ids).neq('user_id',me),sb.from('suhas_messages').select('conversation_id,sender_id,body,created_at,read_at').in('conversation_id',ids).order('created_at',{ascending:false}).limit(400)]);
  const other={};(o.data||[]).forEach(x=>other[x.conversation_id]=x.user_id);const last={},un={};
  (lm.data||[]).forEach(x=>{if(!last[x.conversation_id])last[x.conversation_id]=x;if(x.sender_id!==me&&!x.read_at)un[x.conversation_id]=(un[x.conversation_id]||0)+1});
  await profs(Object.values(other));convs=ids.filter(id=>other[id]&&!hidden(id)).map(id=>({id,o:other[id],last:last[id],un:un[id]||0})).sort((a,b)=>new Date((b.last||{}).created_at||0)-new Date((a.last||{}).created_at||0))}
 const n=convs.reduce((a,c)=>a+(c.un?1:0),0);opts.onUnread&&opts.onUnread(n)}
function preview(c){if(!c.last)return'Say hello 👋';const b=c.last.body||'';const mine=c.last.sender_id===me?'You: ':'';if(/^📞|^📹/.test(b))return b;const k=mediaKind(b);return mine+(k==='img'?'📷 Photo':k==='vid'?'🎬 Video':k==='file'?'📎 Attachment':b)}
function renderList(){const q=($('.sm-q',root)||{value:''}).value.toLowerCase().trim();const list=$('.sm-list',root);if(!list)return;
 const L=convs.filter(c=>(filter==='all'||c.un)&&(!q||nm(c.o).toLowerCase().includes(q)));
 list.innerHTML=L.length?L.map(c=>`<div class="sm-c ${c.id===active?'on':''} ${c.un?'un':''}" data-conv="${c.id}">${av(c.o)}<div class="t"><b>${esc(nm(c.o))}</b><div class="p">${esc(preview(c))} ${c.last?'· '+ago(c.last.created_at):''}</div></div>${c.un?'<i class="sm-dot"></i>':''}</div>`).join(''):`<div class="sm-empty">${convs.length?'No chats found.':'No conversations yet.<br>Tap ✎ to start a new chat.'}</div>`}
// ---------------- media helpers ----------------
function mediaKind(b){if(!/^https:\/\/[^\s]+$/.test(b||''))return null;if(!/\/storage\/v1\/object\/public\/suhas-max-media\//.test(b))return null;if(/\.(jpe?g|png|webp|gif)$/i.test(b))return'img';if(/\.(mp4|webm)$/i.test(b))return'vid';if(/\.pdf$/i.test(b))return'file';return null}
function bubble(m){const mine=m.sender_id===me,b=m.body||'',k=mediaKind(b);
 if(/^(📞|📹)/.test(b))return`<div class="sm-b call">${esc(b)} · ${hm(m.created_at)}</div>`;
 const inner=k==='img'?`<a href="${esc(b)}" target="_blank" rel="noopener"><img src="${esc(b)}" alt="Photo" loading="lazy"></a>`:k==='vid'?`<video src="${esc(b)}" controls preload="metadata" playsinline></video>`:k==='file'?`<a href="${esc(b)}" target="_blank" rel="noopener">📎 Open attachment</a>`:esc(b).replace(/(https?:\/\/[^\s<]+)/g,u=>`<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
 return`<div class="sm-b ${mine?'me':''} ${k==='img'||k==='vid'?'media':''}" data-mid="${m.id}" title="${new Date(m.created_at).toLocaleString()}">${inner}</div>`}
// ---------------- thread ----------------
const EMO='😀 😂 😍 🥰 😎 🤔 😢 😡 👍 👏 🙏 🔥 💯 🎉 ❤️ 💡 ✅ 👋 🤝 💪 🌟 😅 😉 🙌'.split(' ');
function renderThread(){const c=convs.find(x=>x.id===active);if(!c)return;const o=c.o;
 $('.sm-r',root).innerHTML=`<div class="sm-th"><button class="sm-ib plain sm-back" data-back>←</button>${av(o,'s')}<div class="t"><b><a href="social.html#/in/${o}" style="color:inherit;text-decoration:none">${esc(nm(o))}</a></b><div class="st" id="sm-st">${online.has(o)?'Active now':esc((PC[o]&&(PC[o].headline||PC[o].position))||'')}</div></div><button class="sm-ib" data-call="audio" title="Audio call">📞</button><button class="sm-ib" data-call="video" title="Video call">🎥</button><button class="sm-ib" data-tmenu title="More">⋯</button></div>
 <div class="sm-msgs" id="sm-msgs"></div><div class="sm-typing" id="sm-typing"></div>
 <form class="sm-form" id="sm-form"><button type="button" class="sm-ib plain" data-emoji title="Emoji">😊</button><button type="button" class="sm-ib plain" data-attach title="Photo, video or PDF">📎</button><input type="text" id="sm-in" maxlength="1500" placeholder="Aa" autocomplete="off"><button type="submit" class="sm-ib plain" id="sm-send" title="Send" style="font-size:20px">➤</button><input type="file" id="sm-file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf" hidden><div class="sm-emo" id="sm-emo">${EMO.map(e=>`<button type="button" data-e="${e}">${e}</button>`).join('')}</div></form>`;
 root.classList.add('chat');
 syncChatViewport();requestAnimationFrame(syncChatViewport);
 const f=$('#sm-form',root),inp=$('#sm-in',root),send=$('#sm-send',root);
 // Do not let tapping Send steal focus from the input and collapse Android's keyboard.
 send?.addEventListener('pointerdown',e=>e.preventDefault());
 f.onsubmit=async e=>{
  e.preventDefault();
  const b=inp.value.trim();if(!b)return;
  const keepFocus=document.activeElement===inp||!!(window.visualViewport&&window.visualViewport.height<window.innerHeight-100);
  inp.value='';
  await sendBody(b);
  if(keepFocus&&active){
   requestAnimationFrame(()=>{try{inp.focus({preventScroll:true})}catch(_){inp.focus()}syncChatViewport();});
  }
 };
 inp.oninput=()=>{if(threadCh&&!typingT){threadCh.send({type:'broadcast',event:'typing',payload:{u:me}});typingT=setTimeout(()=>typingT=null,2000)}};
 $('#sm-file',root).onchange=async e=>{const file=e.target.files[0];e.target.value='';if(file)await sendFile(file)};
 inp.focus&&setTimeout(()=>{try{inp.focus()}catch(e){}},50)}
async function sendBody(b){const id=active;const r=await sb.from('suhas_messages').insert({conversation_id:id,sender_id:me,body:b});if(r.error){toast(r.error.message,true);return}await loadThread(true);const inp=$('#sm-in',root);if(inp&&active===id){requestAnimationFrame(()=>{const list=$('#sm-msgs',root);if(list)list.scrollTop=list.scrollHeight;try{inp.focus({preventScroll:true})}catch(_){inp.focus()}})}}
async function sendFile(file){const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','video/mp4':'mp4','video/webm':'webm','application/pdf':'pdf'})[file.type];
 if(!ext)return toast('Only photos, MP4/WebM videos and PDF files can be sent.',true);if(file.size>26214400)return toast('File must be under 25 MB.',true);
 toast('Sending…');const path=me+'/msg-'+crypto.randomUUID()+'.'+ext;const u=await sb.storage.from('suhas-max-media').upload(path,file,{cacheControl:'31536000',contentType:file.type});if(u.error)return toast(u.error.message,true);
 await sendBody(sb.storage.from('suhas-max-media').getPublicUrl(path).data.publicUrl)}
async function loadThread(forceScroll){
 const id=active;if(!id)return;const r=await sb.from('suhas_messages').select('id,sender_id,body,created_at,read_at').eq('conversation_id',id).order('created_at').limit(400);if(id!==active)return;
 const t=$('#sm-msgs',root);if(!t)return;const stick=forceScroll||t.scrollHeight-t.scrollTop-t.clientHeight<100;
 const rows=r.data||[];let html='',day='';
 rows.forEach(m=>{const d=new Date(m.created_at).toDateString();if(d!==day){day=d;html+=`<div class="sm-day">${new Date(m.created_at).toLocaleDateString([],{weekday:'long',month:'short',day:'numeric'})}</div>`}html+=bubble(m)});
 const lastMine=[...rows].reverse().find(m=>m.sender_id===me);if(lastMine&&!/^(📞|📹)/.test(lastMine.body))html+=`<div class="sm-meta">${lastMine.read_at?'Seen '+hm(lastMine.read_at):'Sent '+hm(lastMine.created_at)}</div>`;
 t.innerHTML=html||'<div class="sm-empty">No messages yet.<br>Say hello 👋</div>';if(stick)t.scrollTop=t.scrollHeight;
 if(rows.some(m=>m.sender_id!==me&&!m.read_at)){await sb.from('suhas_messages').update({read_at:new Date().toISOString()}).eq('conversation_id',id).neq('sender_id',me).is('read_at',null);const c=convs.find(x=>x.id===id);if(c){c.un=0}opts.onUnread&&opts.onUnread(convs.filter(x=>x.un).length);renderList()}}
function subscribeThread(id){unsub();const o=(convs.find(x=>x.id===id)||{}).o;
 threadCh=sb.channel('sm-conv-'+id,{config:{broadcast:{self:false}}}).on('broadcast',{event:'typing'},({payload})=>{if(payload&&payload.u!==me){const e=$('#sm-typing',root);if(e){e.textContent=nm(payload.u)+' is typing…';clearTimeout(subscribeThread.t);subscribeThread.t=setTimeout(()=>{const x=$('#sm-typing',root);if(x)x.textContent=''},2500)}}}).on('postgres_changes',{event:'INSERT',schema:'public',table:'suhas_messages',filter:'conversation_id=eq.'+id},()=>{loadThread();refreshList()}).on('postgres_changes',{event:'UPDATE',schema:'public',table:'suhas_messages',filter:'conversation_id=eq.'+id},()=>loadThread()).subscribe();
 clearInterval(pollT);pollT=setInterval(()=>{if(active===id&&document.body.contains(root)){loadThread();}else clearInterval(pollT)},9000)}
function unsub(){if(threadCh){try{sb.removeChannel(threadCh)}catch(e){}threadCh=null}}
async function refreshList(){await loadConvs();renderList()}
async function open(id){active=id;if(!convs.find(x=>x.id===id)){await refreshList()}const c=convs.find(x=>x.id===id);if(!c){$('.sm-r',root).innerHTML='<div class="sm-empty">Conversation not found.</div>';return}
 renderThread();renderList();await loadThread(true);subscribeThread(id);opts.onOpen&&opts.onOpen(id)}
function closeThread(){active=null;unsub();root.classList.remove('chat');$('.sm-r',root).innerHTML='<div class="sm-empty"><div style="font-size:42px">💬</div><b>Your messages</b><br>Select a chat or start a new one.</div>';renderList();opts.onOpen&&opts.onOpen(null)}
// ---------------- new chat ----------------
function newChat(){const d=modal('New message','<input id="sm-nq" placeholder="Search people by name" style="width:100%;height:40px;border:1px solid #c3cad5;border-radius:10px;padding:0 12px;font:inherit"><div id="sm-nr" style="margin-top:8px"></div>');
 const run=async()=>{const q=$('#sm-nq').value.trim().replace(/[%,()*_]/g,' ').trim();let rows;if(q.length>=2){rows=(await sb.from('suhas_public_profiles').select('user_id,full_name,position,company,headline,profile_photo_url').neq('user_id',me).or(`full_name.ilike.%${q}%,position.ilike.%${q}%,company.ilike.%${q}%`).limit(12)).data||[]}else{rows=(await sb.from('suhas_public_profiles').select('user_id,full_name,position,company,headline,profile_photo_url').neq('user_id',me).order('updated_at',{ascending:false}).limit(10)).data||[]}
  rows.forEach(p=>PC[p.user_id]=p);$('#sm-nr').innerHTML=rows.map(p=>`<div class="sm-c" data-new="${p.user_id}">${av(p.user_id)}<div class="t"><b>${esc(p.full_name)}</b><div class="p">${esc(p.headline||[p.position,p.company].filter(Boolean).join(' at '))}</div></div></div>`).join('')||'<div class="sm-empty">No people found.</div>'};
 let t;$('#sm-nq').oninput=()=>{clearTimeout(t);t=setTimeout(run,250)};run();
 d.addEventListener('click',async e=>{const c=e.target.closest('[data-new]');if(!c)return;closeModal();try{const id=await findConv(c.dataset.new);await refreshList();await open(id)}catch(err){toast(err.message,true)}})}
function showCalls(){
 const rows=convs.filter(c=>c.o);
 const html=rows.length?rows.map(c=>`<div class="sm-call-person">${av(c.o,'s')}<div class="t"><b>${esc(nm(c.o))}</b><div class="p">${esc(preview(c))}</div></div><button class="sm-call-action" data-call-person="${c.o}" data-call-kind="audio" data-call-conv="${c.id}">☎</button><button class="sm-call-action" data-call-person="${c.o}" data-call-kind="video" data-call-conv="${c.id}">▣</button></div>`).join(''):'<div class="sm-empty">No recent conversations yet. Start a chat to make a call.</div>';
 const d=modal('Calls',html);
 d.addEventListener('click',e=>{const b=e.target.closest('[data-call-person]');if(!b)return;const uid=b.dataset.callPerson,id=b.dataset.callConv,video=b.dataset.callKind==='video';closeModal();M.startCall(uid,video,id)});
}
function showSettings(){
 const silent=localStorage.getItem('sm-silent')==='1';
 const html=`<div class="sm-settings">
  <section><h3>Notifications & sounds</h3><label><span><b>Silent mode</b><small>Turn off Messenger ringtone on this device.</small></span><input id="sm-silent-switch" type="checkbox" ${silent?'checked':''}></label><button class="sm-setting-link" id="sm-enable-notifications">Enable notifications & call alerts <span>›</span></button></section>
  <section><h3>Privacy & security</h3><p>Manage your account privacy, profile visibility and security from SUHAS NET settings.</p><a class="sm-setting-link" href="social.html#/settings">Open Privacy & Security Settings <span>›</span></a></section>
  <section><h3>Chats</h3><button class="sm-setting-link" id="sm-restore-hidden">Show hidden chats on this device <span>›</span></button><p class="sm-settings-note">Hidden chats are restored only on this device. Your messages remain stored in your account.</p></section>
  <section><h3>About</h3><p>SUHAS MESSENGER · Secure account-based messaging</p><a class="sm-setting-link" href="privacy-policy.html">Privacy Policy <span>›</span></a></section>
 </div>`;
 const d=modal('Settings',html);
 d.querySelector('#sm-silent-switch')?.addEventListener('change',e=>{localStorage.setItem('sm-silent',e.target.checked?'1':'0');toast(e.target.checked?'Silent mode enabled':'Ringtone enabled')});
 d.querySelector('#sm-enable-notifications')?.addEventListener('click',async()=>{try{await askNotify()}catch(e){toast(e.message||'Could not enable notifications.',true)}});
 d.querySelector('#sm-restore-hidden')?.addEventListener('click',()=>{localStorage.removeItem('sm-hidden');closeModal();refreshList();toast('Hidden chats restored')});
}
// ---------------- mount ----------------
function mount(el,o){root=el;opts=Object.assign({},opts,o||{});injectCss();root.style.transform='none';root.dataset.smBaseTop=String(Math.max(0,Math.round(root.getBoundingClientRect().top)));bindChatViewport();syncChatViewport();root.classList.add('sm-app');root.classList.toggle('branded',!!opts.brand);root.classList.remove('chat');
 root.innerHTML=`<div class="sm-l"><div class="sm-h"><h2>${opts.brand?'<span style="display:flex;align-items:center;gap:10px"><img src="assets/suhas-messenger-icon-96.png" alt="" style="width:36px;height:36px;border-radius:50%;object-fit:cover;border:2px solid #fff;box-shadow:0 2px 8px #10182833">Suhas Messenger</span>':'Messaging'}</h2><button class="sm-ib" data-nav="calls" title="Calls">☎</button><button class="sm-ib" data-new-chat title="Create post">＋</button><button class="sm-ib" data-lmenu title="More">⋯</button></div><div class="sm-s"><input class="sm-q" type="search" placeholder="Search conversations and people" autocomplete="off"></div><div class="sm-f"><button data-f="all" class="on">All</button><button data-f="unread">Unread</button></div><div class="sm-list"><div class="sm-empty">Loading…</div></div></div><div class="sm-r"><div class="sm-empty"><div style="font-size:42px">💬</div><b>Your messages</b><br>Select a chat or start a new one.</div></div><nav class="sm-bottom" aria-label="Messenger navigation"><button class="active" data-nav="chats"><span>▣</span><small>Chats</small></button><button data-nav="people"><span>♙</span><small>People</small></button><button data-nav="calls"><span>☎</span><small>Calls</small></button><button data-nav="settings"><span>⚙</span><small>Settings</small></button></nav>`;
 root.onclick=async e=>{const t=e.target.closest('[data-conv],[data-new-chat],[data-lmenu],[data-f],[data-back],[data-call],[data-tmenu],[data-emoji],[data-attach],[data-e],[data-nav]');if(!t)return;const d=t.dataset;
  if(d.conv)open(d.conv);else if(d.nav==='chats'){if(active)closeThread();root.querySelectorAll('.sm-bottom [data-nav]').forEach(b=>b.classList.toggle('active',b===t))}else if(d.nav==='people'){root.querySelectorAll('.sm-bottom [data-nav]').forEach(b=>b.classList.toggle('active',b===t));newChat()}else if(d.nav==='calls'){root.querySelectorAll('.sm-bottom [data-nav]').forEach(b=>b.classList.toggle('active',b===t));showCalls()}else if(d.nav==='settings'){root.querySelectorAll('.sm-bottom [data-nav]').forEach(b=>b.classList.toggle('active',b===t));showSettings()}else if('newChat' in d)newChat();else if(d.f){filter=d.f;root.querySelectorAll('[data-f]').forEach(b=>b.classList.toggle('on',b===t));renderList()}
  else if('back' in d)closeThread();
  else if(d.call){const c=convs.find(x=>x.id===active);if(c)M.startCall(c.o,d.call==='video',c.id)}
  else if('emoji' in d)$('#sm-emo',root).classList.toggle('open');
  else if(d.e){const i=$('#sm-in',root);i.value+=d.e;i.focus()}
  else if('attach' in d)$('#sm-file',root).click();
  else if('tmenu' in d){const c=convs.find(x=>x.id===active);popMenu(t,[{l:'👤 View profile',fn:()=>location.href='social.html#/in/'+c.o},{l:'📞 Audio call',fn:()=>M.startCall(c.o,false,c.id)},{l:'🎥 Video call',fn:()=>M.startCall(c.o,true,c.id)},{l:'🔇 '+(muted(c.id)?'Unmute':'Mute')+' notifications',fn:()=>{toggleMute(c.id);toast(muted(c.id)?'Muted':'Unmuted')}},{l:'🙈 Hide this chat on this device',fn:()=>{hide(c.id);closeThread();refreshList()}}])}
  else if('lmenu' in d)popMenu(t,[{l:'✎ New message',fn:newChat},{l:'🔔 Call permissions',fn:showCallPermissions},{l:'🔔 Enable notifications & ringtone',fn:askNotify},{l:'👁 Show hidden chats',fn:()=>{localStorage.removeItem('sm-hidden');refreshList()}},{l:'⚙ Settings & privacy',fn:showSettings},{l:'☎ Audio / video calls',fn:showCalls},{l:'🏠 Suhas Net',href:'social.html'}])};
 $('.sm-q',root).oninput=renderList;
 const ld=async()=>{await loadConvs();renderList();let mic='prompt',pushReady=false;try{if(navigator.permissions&&navigator.permissions.query)mic=(await navigator.permissions.query({name:'microphone'})).state}catch(e){}try{if('serviceWorker' in navigator&&'PushManager' in window){const reg=await navigator.serviceWorker.getRegistration('/');pushReady=!!(reg&&await reg.pushManager.getSubscription())}}catch(e){}if(!IN_APP&&(!('Notification' in window)||Notification.permission!=='granted'||mic!=='granted'||!pushReady))await showCallPermissions()};
 return ld()}
const hidSet=()=>{try{return JSON.parse(localStorage.getItem('sm-hidden')||'[]')}catch(e){return[]}};
const hidden=id=>hidSet().includes(id);const hide=id=>{try{localStorage.setItem('sm-hidden',JSON.stringify([...new Set([...hidSet(),id])]))}catch(e){}};
const muteSet=()=>{try{return JSON.parse(localStorage.getItem('sm-muted')||'[]')}catch(e){return[]}};
const muted=id=>muteSet().includes(id);const toggleMute=id=>{const s=new Set(muteSet());s.has(id)?s.delete(id):s.add(id);try{localStorage.setItem('sm-muted',JSON.stringify([...s]))}catch(e){}};
function base64UrlBytes(value){const pad='='.repeat((4-value.length%4)%4),raw=atob((value+pad).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(raw,c=>c.charCodeAt(0))}
async function enablePushNotifications(){
 if(!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window))throw new Error('This browser does not support background call notifications.');
 const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
 if(permission!=='granted')throw new Error('Allow notifications in your browser settings to receive calls.');
 const cfg=window.SUHAS_CONFIG||{};
 if(!cfg.SUPABASE_URL||!cfg.SUPABASE_PUBLISHABLE_KEY)throw new Error('Push configuration is missing.');
 const registration=await navigator.serviceWorker.register('/sw.js',{scope:'/'});
 await navigator.serviceWorker.ready;
 let subscription=await registration.pushManager.getSubscription();
 if(!subscription){
  const keyResponse=await fetch(cfg.SUPABASE_URL+'/functions/v1/suhas-push-dispatch?action=public-key',{headers:{apikey:cfg.SUPABASE_PUBLISHABLE_KEY}});
  const keyData=await keyResponse.json().catch(()=>({}));
  if(!keyResponse.ok||!keyData.publicKey)throw new Error(keyData.error||'Call notification keys are not configured yet.');
  subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64UrlBytes(keyData.publicKey)});
 }
 const keys=subscription.toJSON().keys||{};
 if(!keys.p256dh||!keys.auth)throw new Error('The browser returned an incomplete push subscription.');
 const {error}=await sb.from('suhas_push_subscriptions').upsert({user_id:me,endpoint:subscription.endpoint,p256dh:keys.p256dh,auth:keys.auth},{onConflict:'endpoint'});
 if(error)throw error;
 toast('Background call notifications enabled on this device.');
}
function askNotify(){enablePushNotifications().catch(e=>{toast(e.message||'Could not enable notifications',true);showCallPermissions()})}
async function askMicrophone(){
 try{
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw new Error('Microphone permission needs a supported HTTPS browser.');
  const stream=await navigator.mediaDevices.getUserMedia({audio:true});
  stream.getTracks().forEach(track=>track.stop());
  toast('Microphone permission enabled on this device.');
  showCallPermissions();
 }catch(e){
  const denied=e&&(['NotAllowedError','PermissionDeniedError'].includes(e.name));
  toast(denied?'Microphone is blocked. Allow it in your phone browser site settings.':(e.message||'Could not enable microphone.'),true);
  showCallPermissions();
 }
}
async function askCamera(){
 try{
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw new Error('Camera permission needs a supported HTTPS browser.');
  const stream=await navigator.mediaDevices.getUserMedia({video:true});
  stream.getTracks().forEach(track=>track.stop());
  toast('Camera permission enabled on this device.');
  showCallPermissions();
 }catch(e){
  const denied=e&&(['NotAllowedError','PermissionDeniedError'].includes(e.name));
  toast(denied?'Camera is blocked. Allow it in your phone browser site settings.':(e.message||'Could not enable camera.'),true);
  showCallPermissions();
 }
}
async function showCallPermissions(){
 if(IN_APP){toast('Permissions are managed by the app. Change them in Android Settings → Apps → SUHAS GROUP → Permissions.');return}
 let mic='unknown',camera='unknown',persisted='unknown';
 try{if(navigator.permissions&&navigator.permissions.query){const p=await navigator.permissions.query({name:'microphone'});mic=p.state}}catch(e){}
 try{if(navigator.permissions&&navigator.permissions.query){const p=await navigator.permissions.query({name:'camera'});camera=p.state}}catch(e){}
 try{if(navigator.storage&&navigator.storage.persisted)persisted=(await navigator.storage.persisted())?'Persistent':'Browser managed'}catch(e){}
 const notify=('Notification' in window)?Notification.permission:'unsupported';
 const stateLabel=s=>s==='granted'?'Allowed':s==='denied'?'Blocked — change browser site settings':'Not enabled';
 const micLabel=stateLabel(mic),cameraLabel=stateLabel(camera);
 const notifyLabel=notify==='granted'?'Allowed':notify==='denied'?'Blocked — change browser site settings':notify==='unsupported'?'Not supported':'Not enabled';
 const d=modal('Suhas Group — Social app permissions',`<p style="margin:0 0 12px;color:#52627b">Enable only the access needed for Suhas Net. Camera and microphone are used only for the related feature.</p><div style="padding:10px 0;border-bottom:1px solid #e1e5ec"><b>Notifications:</b> <span id="sm-notify-state">${esc(notifyLabel)}</span><button id="sm-allow-notify" style="display:block;margin-top:8px;padding:10px 14px;border:0;border-radius:8px;background:#0b5fff;color:white;font-weight:700">Allow notifications</button></div><div style="padding:10px 0;border-bottom:1px solid #e1e5ec"><b>Camera:</b> <span id="sm-camera-state">${esc(cameraLabel)}</span><button id="sm-allow-camera" style="display:block;margin-top:8px;padding:10px 14px;border:0;border-radius:8px;background:#0b5fff;color:white;font-weight:700">Allow camera</button></div><div style="padding:10px 0;border-bottom:1px solid #e1e5ec"><b>Microphone:</b> <span id="sm-mic-state">${esc(micLabel)}</span><button id="sm-allow-mic" style="display:block;margin-top:8px;padding:10px 14px;border:0;border-radius:8px;background:#0b5fff;color:white;font-weight:700">Allow microphone</button></div><div style="padding:10px 0;border-bottom:1px solid #e1e5ec"><b>Gallery / Photos / Videos:</b> <span id="sm-gallery-state">Choose files when needed</span><button id="sm-allow-gallery" style="display:block;margin-top:8px;padding:10px 14px;border:0;border-radius:8px;background:#0b5fff;color:white;font-weight:700">Open gallery / files</button></div><div style="padding:10px 0"><b>Storage:</b> <span id="sm-storage-state">${esc(persisted)}</span><button id="sm-allow-storage" style="display:block;margin-top:8px;padding:10px 14px;border:0;border-radius:8px;background:#0b5fff;color:white;font-weight:700">Enable persistent storage</button></div><p style="font-size:12px;color:#667085;margin:8px 0 0">Android browsers do not provide a blanket Gallery or Storage permission prompt. Choose specific media in the system picker. Persistent storage is requested from the browser and may be granted automatically or denied. If Camera or Microphone was blocked, allow it in Android Settings → Apps → browser → Permissions or browser site settings.</p>`);
 const nb=d.querySelector('#sm-allow-notify'),mb=d.querySelector('#sm-allow-mic'),cb=d.querySelector('#sm-allow-camera'),gb=d.querySelector('#sm-allow-gallery'),sb=d.querySelector('#sm-allow-storage');
 if(nb)nb.onclick=async()=>{nb.disabled=true;nb.textContent='Enabling…';try{await enablePushNotifications();d.querySelector('#sm-notify-state').textContent='Allowed'}catch(e){toast(e.message||'Could not enable notifications',true);d.querySelector('#sm-notify-state').textContent=('Notification' in window&&Notification.permission==='denied')?'Blocked — allow in browser settings':'Not enabled'}finally{nb.disabled=false;nb.textContent='Allow notifications'}};
 if(cb)cb.onclick=async()=>{cb.disabled=true;cb.textContent='Requesting…';await askCamera();try{const p=await navigator.permissions.query({name:'camera'});d.querySelector('#sm-camera-state').textContent=stateLabel(p.state)}catch(e){d.querySelector('#sm-camera-state').textContent='Check browser permission settings'}cb.disabled=false;cb.textContent='Allow camera'};
 if(mb)mb.onclick=async()=>{mb.disabled=true;mb.textContent='Requesting…';await askMicrophone();try{const p=await navigator.permissions.query({name:'microphone'});d.querySelector('#sm-mic-state').textContent=stateLabel(p.state)}catch(e){d.querySelector('#sm-mic-state').textContent='Check browser permission settings'}mb.disabled=false;mb.textContent='Allow microphone'};
 if(gb)gb.onclick=()=>{const input=document.createElement('input');input.type='file';input.accept='image/*,video/*,audio/*';input.multiple=true;input.onchange=()=>{d.querySelector('#sm-gallery-state').textContent=input.files&&input.files.length?input.files.length+' file(s) selected':'No files selected'};input.click()};
 if(sb)sb.onclick=async()=>{sb.disabled=true;sb.textContent='Requesting…';try{if(!navigator.storage||!navigator.storage.persist)throw new Error('Persistent storage is not supported in this browser.');const ok=await navigator.storage.persist();const p=await navigator.storage.persisted();d.querySelector('#sm-storage-state').textContent=p?'Persistent storage granted':'Browser-managed storage';toast(ok?'Persistent storage enabled.': 'Browser kept storage under automatic management.')}catch(e){toast(e.message||'Could not request persistent storage.',true)}finally{sb.disabled=false;sb.textContent='Enable persistent storage'}};
}
// ---------------- init (presence, incoming message alerts, calls) ----------------
M.init=async function(o){sb=o.sb;me=o.me;opts=Object.assign({},o);injectCss();
 presenceCh=sb.channel('sm-presence',{config:{presence:{key:me}}}).on('presence',{event:'sync'},()=>{online=new Set(Object.keys(presenceCh.presenceState()));if(root&&document.body.contains(root)){renderList();const c=convs.find(x=>x.id===active);const st=$('#sm-st',root);if(c&&st&&online.has(c.o))st.textContent='Active now'}}).subscribe(s=>{if(s==='SUBSCRIBED')presenceCh.track({at:Date.now()})});
 sb.channel('sm-inbox-'+me).on('postgres_changes',{event:'INSERT',schema:'public',table:'suhas_messages'},async p=>{const m=p.new;if(!m||m.sender_id===me)return;await profs([m.sender_id]);
   if(root&&document.body.contains(root))refreshList();
   if(muted(m.conversation_id)||document.hasFocus()&&active===m.conversation_id)return;
   if('Notification' in window&&Notification.permission==='granted'&&document.hidden){try{new Notification(nm(m.sender_id),{body:mediaKind(m.body)?'Sent an attachment':m.body,icon:photo(m.sender_id)})}catch(e){}}
   if(!document.hidden&&!(root&&document.body.contains(root)))toast('💬 '+nm(m.sender_id)+': '+(mediaKind(m.body)?'Sent an attachment':(m.body||'').slice(0,60)))}).subscribe();
 await initCalls();loadConvs();await resumePendingCall()};
M.mount=mount;M.open=open;
M.findConv=async function(uid){const id=await findConv(uid);try{localStorage.setItem('sm-hidden',JSON.stringify(hidSet().filter(x=>x!==id)))}catch(e){}return id};
M.popMenu=popMenu;M.modal=modal;M.closeModal=closeModal;
M.refresh=refreshList;M.isOnline=id=>online.has(id);
// ================= CALLS (WebRTC, signalling over Supabase Realtime broadcast) =================
let call=null,inCh=null,outCh={},ring=null;
const IN_APP=/\bwv\b|SuhasGroupApp/i.test(navigator.userAgent||'');
async function ice(){const cfg=window.SUHAS_CONFIG||{};const base=[{urls:['stun:stun.cloudflare.com:3478','stun:stun.l.google.com:19302']}];let relay=[];
 try{const r=await Promise.race([sb.functions.invoke('suhas-turn-credentials'),new Promise((_,j)=>setTimeout(()=>j(new Error('timeout')),4000))]);const sv=r&&r.data&&r.data.iceServers;if(Array.isArray(sv))relay=sv.filter(x=>x&&x.urls)}catch(e){}
 if(!relay.length&&cfg.TURN_URL)relay=[{urls:String(cfg.TURN_URL).split(','),username:cfg.TURN_USERNAME,credential:cfg.TURN_CREDENTIAL}];
 if(!relay.length)relay=[{urls:['turn:openrelay.metered.ca:80','turn:openrelay.metered.ca:443','turn:openrelay.metered.ca:443?transport=tcp','turns:openrelay.metered.ca:443?transport=tcp'],username:'openrelayproject',credential:'openrelayproject'}];
 return{iceServers:base.concat(relay)}}
function chOut(uid){if(outCh[uid])return outCh[uid];const ch=sb.channel('sm-call-'+uid,{config:{broadcast:{self:false}}});outCh[uid]={ch,ready:new Promise(res=>ch.subscribe(s=>{if(s==='SUBSCRIBED')res()}))};return outCh[uid]}
async function signal(uid,ev,payload){const o=chOut(uid);await o.ready;o.ch.send({type:'broadcast',event:ev,payload:Object.assign({from:me},payload||{})})}
async function initCalls(){inCh=sb.channel('sm-call-'+me,{config:{broadcast:{self:false}}});
 ['invite','accept','reject','busy','end','offer','answer','ice'].forEach(ev=>inCh.on('broadcast',{event:ev},({payload})=>onSignal(ev,payload||{})));
 await new Promise(resolve=>{let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);resolve()};const timer=setTimeout(finish,6000);inCh.subscribe(state=>{if(state==='SUBSCRIBED'||state==='CHANNEL_ERROR'||state==='TIMED_OUT')finish()})})}
function tone(on){if(!on){if(ring){clearInterval(ring.t);try{ring.c.close()}catch(e){}ring=null}if(navigator.vibrate)navigator.vibrate(0);return}
 if(ring||localStorage.getItem('sm-silent')==='1')return;
 try{const c=new (window.AudioContext||window.webkitAudioContext)();const beep=()=>{if(c.state==='suspended')return;const o=c.createOscillator(),g=c.createGain();o.frequency.value=440;o.connect(g);g.connect(c.destination);g.gain.setValueAtTime(.001,c.currentTime);g.gain.exponentialRampToValueAtTime(.25,c.currentTime+.05);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.9);o.start();o.stop(c.currentTime+1)};ring={c,t:setInterval(()=>{beep();if(navigator.vibrate)navigator.vibrate([400,200,400])},2500)};c.resume().then(beep).catch(()=>{})}catch(e){}}
document.addEventListener('pointerdown',()=>{if(ring&&ring.c&&ring.c.state==='suspended')ring.c.resume().then(()=>{if(ring) {const o=ring.c.createOscillator(),g=ring.c.createGain();o.frequency.value=440;o.connect(g);g.connect(ring.c.destination);g.gain.setValueAtTime(.001,ring.c.currentTime);g.gain.exponentialRampToValueAtTime(.2,ring.c.currentTime+.05);g.gain.exponentialRampToValueAtTime(.001,ring.c.currentTime+.7);o.start();o.stop(ring.c.currentTime+.8)}}).catch(()=>{})},{passive:true});
function fmt(s){return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
function callUi(){let d=document.getElementById('sm-call');if(d)d.remove();d=document.createElement('div');d.id='sm-call';d.className='sm-call';document.body.appendChild(d);return d}
function drawCall(){const d=document.getElementById('sm-call');if(!d||!call)return;const c=call,vid=c.video;
 const status=c.state==='ringing-out'?'Calling…':c.state==='ringing-in'?(vid?'Incoming video call':'Incoming audio call'):c.state==='connecting'?'Connecting…':fmt(c.secs||0);
 const keep=d.querySelector('video.rv'),keepL=d.querySelector('video.lv');
 d.innerHTML=`${vid?'<video class="rv" autoplay playsinline></video><video class="lv" autoplay playsinline muted></video>':'<audio class="ra" autoplay playsinline></audio>'}<div class="who">${vid&&c.state==='live'?'':`<img class="sm-av" src="${esc(photo(c.peer))}" alt="" onerror="this.src='${DEF}'">`}<h2>${esc(nm(c.peer))}</h2><div class="s" id="sm-cs">${status}</div></div>
 <div class="ctl ${c.state==='ringing-in'?'incoming':''}">${c.state==='ringing-in'?`<div class="swp" id="sm-swp" role="group" aria-label="Incoming call"><button class="sw-side swd" data-act="decline" aria-label="Decline call"><span class="sw-ic"><svg class="handset decline" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.5c4.7-4.2 11.3-4.2 16 0l-2.2 3.1a1.5 1.5 0 0 1-1.8.5l-2.2-.9a1.5 1.5 0 0 1-.9-1.4v-1.2a12 12 0 0 0-2 0v1.2a1.5 1.5 0 0 1-.9 1.4l-2.2.9a1.5 1.5 0 0 1-1.8-.5L4 14.5Z"/></svg></span><b>Decline</b></button><button class="sw-side swa" data-act="accept" aria-label="Accept call"><b>Accept</b><span class="sw-ic"><svg class="handset accept" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.5c4.7-4.2 11.3-4.2 16 0l-2.2 3.1a1.5 1.5 0 0 1-1.8.5l-2.2-.9a1.5 1.5 0 0 1-.9-1.4v-1.2a12 12 0 0 0-2 0v1.2a1.5 1.5 0 0 1-.9 1.4l-2.2.9a1.5 1.5 0 0 1-1.8-.5L4 14.5Z"/></svg></span></button><div class="sw-knob" id="sm-knob" aria-hidden="true"><svg class="handset knob" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.5c4.7-4.2 11.3-4.2 16 0l-2.2 3.1a1.5 1.5 0 0 1-1.8.5l-2.2-.9a1.5 1.5 0 0 1-.9-1.4v-1.2a12 12 0 0 0-2 0v1.2a1.5 1.5 0 0 1-.9 1.4l-2.2.9a1.5 1.5 0 0 1-1.8-.5L4 14.5Z"/></svg></div><div class="sw-hint">‹ swipe to decline · swipe to accept ›</div></div>`:`<button data-act="mute" class="${c.muted?'off':''}" title="Mute">${c.muted?'🔇':'🎤'}</button>${vid?`<button data-act="cam" class="${c.camOff?'off':''}" title="Camera">${c.camOff?'🚫':'📷'}</button><button data-act="flip" title="Switch camera">🔄</button>`:''}<button class="end" data-act="end" title="End call">📞</button>`}</div>`;
 const rv=d.querySelector('video.rv'),lv=d.querySelector('video.lv'),ra=d.querySelector('audio.ra');
 if(c.remote){if(rv)rv.srcObject=c.remote;if(ra){ra.srcObject=c.remote;ra.play&&ra.play().catch(()=>{})}}if(c.local&&lv)lv.srcObject=c.local;
 d.onclick=e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;if(a==='accept')acceptCall();else if(a==='decline')endCall('reject');else if(a==='end')endCall('end');else if(a==='mute'){c.muted=!c.muted;c.local&&c.local.getAudioTracks().forEach(t=>t.enabled=!c.muted);drawCall()}else if(a==='cam'){c.camOff=!c.camOff;c.local&&c.local.getVideoTracks().forEach(t=>t.enabled=!c.camOff);drawCall()}else if(a==='flip')flipCam()};
 if(c.state==='ringing-in')bindSwipe(d,c)}
function bindSwipe(d,c){const sw=d.querySelector('#sm-swp'),k=d.querySelector('#sm-knob');if(!sw||!k)return;let x0=0,dx=0,on=false,max=1;
 const lim=()=>Math.max(60,(sw.clientWidth-k.clientWidth)/2-6);
 const setX=v=>{dx=Math.max(-max,Math.min(max,v));k.style.transform='translate('+dx+'px,0) rotate('+(dx/max*40)+'deg)';sw.style.setProperty('--p',(dx/max).toFixed(3))};
 k.addEventListener('pointerdown',e=>{on=true;x0=e.clientX-dx;max=lim();k.classList.add('drag');try{k.setPointerCapture(e.pointerId)}catch(_){}e.preventDefault()});
 k.addEventListener('pointermove',e=>{if(on)setX(e.clientX-x0)});
 const end=e=>{if(!on)return;on=false;k.classList.remove('drag');if(call!==c||c.state!=='ringing-in')return;if(dx>max*.7){setX(max);if(navigator.vibrate)try{navigator.vibrate(30)}catch(_){}acceptCall()}else if(dx<-max*.7){setX(-max);endCall('reject')}else{k.style.transition='transform .2s';setX(0);setTimeout(()=>{k.style.transition=''},220)}};
 k.addEventListener('pointerup',end);k.addEventListener('pointercancel',end)}
async function flipCam(){if(!call||!call.local)return;try{call.facing=call.facing==='user'?'environment':'user';const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:call.facing}});const nt=s.getVideoTracks()[0];const snd=call.pc.getSenders().find(x=>x.track&&x.track.kind==='video');if(snd)await snd.replaceTrack(nt);call.local.getVideoTracks().forEach(t=>{t.stop();call.local.removeTrack(t)});call.local.addTrack(nt);drawCall()}catch(e){toast('Could not switch camera',true)}}
async function media(video){if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw new Error('Calls need a secure (https) browser with microphone access.');
 try{return await navigator.mediaDevices.getUserMedia({audio:true,video:video?{facingMode:'user'}:false})}catch(e){const reason=[e&&e.name,e&&e.message].filter(Boolean).join(': ');throw new Error((video?'Allow camera and microphone to make a video call.':'Allow microphone access to make a call.')+(reason?' ['+reason+']':''))}}
async function mkPc(){const c=call;const config=await ice();if(call!==c)throw new Error('Call ended before connection setup.');const pc=new RTCPeerConnection(config);
 pc.onicecandidate=e=>{if(e.candidate)signal(c.peer,'ice',{callId:c.id,cand:e.candidate.toJSON()})};
 pc.ontrack=e=>{c.remote=e.streams[0];const d=document.getElementById('sm-call');if(d){const rv=d.querySelector('video.rv'),ra=d.querySelector('audio.ra');if(rv){rv.srcObject=c.remote;rv.play&&rv.play().catch(()=>{})}if(ra){ra.srcObject=c.remote;ra.play&&ra.play().catch(()=>{})}}};
 pc.onconnectionstatechange=()=>{if(!call||call!==c)return;if(pc.connectionState==='connected'&&c.state!=='live'){c.state='live';c.t0=Date.now();c.secs=0;tone(false);clearTimeout(c.to);c.tick=setInterval(()=>{c.secs=Math.floor((Date.now()-c.t0)/1000);const s=document.getElementById('sm-cs');if(s)s.textContent=fmt(c.secs)},1000);drawCall()}
  else if((pc.connectionState==='failed'||pc.connectionState==='closed')&&c.state==='live')endCall('end');else if(pc.connectionState==='failed'){toast('Could not connect the call. Network may block direct calls.',true);endCall('end')}};
 c.local.getTracks().forEach(t=>pc.addTrack(t,c.local));c.pc=pc;return pc}
async function logCall(c,text){if(!c.conv||!c.outgoing)return;await sb.from('suhas_messages').insert({conversation_id:c.conv,sender_id:me,body:text})}
async function sendCallPush(callId){
 const cfg=window.SUHAS_CONFIG||{},sessionResult=await sb.auth.getSession(),session=sessionResult.data&&sessionResult.data.session;
 if(!session)throw new Error('Your session expired. Please sign in again.');
 const response=await fetch(cfg.SUPABASE_URL+'/functions/v1/suhas-push-dispatch',{
  method:'POST',
  headers:{apikey:cfg.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
  body:JSON.stringify({action:'call-invite',call_id:callId})
 });
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(result.error||'Push dispatch failed.');
 return result;
}
function updateCallStatus(callId,status){
 if(!callId||!sb)return;
 sb.from('suhas_call_invites').update({status,updated_at:new Date().toISOString()}).eq('call_id',callId)
  .then(({error})=>{if(error)console.warn('Call status update failed:',error.message)}).catch(()=>{});
}
async function resumePendingCall(){
 if(call)return;
 let query=sb.from('suhas_call_invites').select('call_id,caller_id,conversation_id,is_video,status,expires_at')
  .eq('recipient_id',me).eq('status','ringing').gt('expires_at',new Date().toISOString())
  .order('created_at',{ascending:false}).limit(1);
 const requested=new URLSearchParams(location.search).get('incomingCall');
 if(requested&&/^[0-9a-f-]{36}$/i.test(requested))query=query.eq('call_id',requested);
 const {data,error}=await query.maybeSingle();
 if(error){console.warn('Could not restore incoming call:',error.message);return}
 if(data)await onSignal('invite',{from:data.caller_id,callId:data.call_id,video:!!data.is_video,conv:data.conversation_id});
}
M.startCall=async function(other,video,conv){
 if(call)return toast('You are already in a call.',true);
 try{
  // Request camera/microphone immediately from the user's tap, before any network wait.
  const local=await media(video);await profs([other]);
  call={id:crypto.randomUUID(),peer:other,video,conv,outgoing:true,state:'ringing-out',local,remote:null,muted:false,camOff:false,facing:'user',q:[]};
  const {error:rowError}=await sb.from('suhas_call_invites').insert({call_id:call.id,caller_id:me,recipient_id:other,conversation_id:conv,is_video:!!video,status:'ringing'});
  if(rowError)throw rowError;
  callUi();drawCall();await mkPc();tone(true);
  await signal(other,'invite',{callId:call.id,video,conv});
  try{const push=await sendCallPush(call.id);if(!push.sent)toast('Call sent. The other user has not enabled background notifications on this device.',true)}
  catch(pushError){console.warn('Background call push failed:',pushError);toast('Call sent while Messenger is open; background alert could not be delivered.',true)}
  call.to=setTimeout(()=>{if(call&&call.state==='ringing-out')endCall('end',true)},45000);
 }catch(e){toast(e.message||'Could not start the call',true);cleanup()}};
async function acceptCall(){const c=call;if(!c||c.state!=='ringing-in'||c.accepting)return;c.accepting=true;tone(false);
 try{c.local=await media(c.video);if(call!==c)return;await mkPc();if(call!==c)return;updateCallStatus(c.id,'accepted');c.state='connecting';drawCall();connGuard(c);await signal(c.peer,'accept',{callId:c.id})}
 catch(e){if(call===c){try{c.local&&c.local.getTracks().forEach(t=>t.stop())}catch(_){}try{c.pc&&c.pc.close()}catch(_){}c.local=null;c.pc=null;c.state='ringing-in';c.accepting=false;drawCall();tone(true)}toast((e&&e.message)||'Could not answer. Check microphone/camera permission and try again.',true);return}
 if(call===c)c.accepting=false}
async function onSignal(ev,p){
 if(ev==='invite'){if(call){if(call.id===p.callId)return;updateCallStatus(p.callId,'busy');signal(p.from,'busy',{callId:p.callId});return}await profs([p.from]);call={id:p.callId,peer:p.from,video:!!p.video,conv:p.conv,outgoing:false,state:'ringing-in',local:null,remote:null,q:[]};callUi();drawCall();tone(true);
  if('Notification' in window&&Notification.permission==='granted'&&document.hidden){try{new Notification(nm(p.from),{body:p.video?'Incoming video call':'Incoming audio call',icon:photo(p.from),requireInteraction:true})}catch(e){}}
  call.to=setTimeout(()=>{if(call&&call.state==='ringing-in')endCall('reject',true)},45000);return}
 if(!call||p.callId!==call.id||p.from!==call.peer)return;const c=call;
 if(ev==='accept'&&c.outgoing){clearTimeout(c.to);c.state='connecting';drawCall();connGuard(c);tone(false);const o=await c.pc.createOffer();await c.pc.setLocalDescription(o);signal(c.peer,'offer',{callId:c.id,sdp:{type:c.pc.localDescription.type,sdp:c.pc.localDescription.sdp}})}
 else if(ev==='offer'&&!c.outgoing){await c.pc.setRemoteDescription(p.sdp);for(const i of c.q)await c.pc.addIceCandidate(i).catch(()=>{});c.q=[];const a=await c.pc.createAnswer();await c.pc.setLocalDescription(a);signal(c.peer,'answer',{callId:c.id,sdp:{type:c.pc.localDescription.type,sdp:c.pc.localDescription.sdp}})}
 else if(ev==='answer'&&c.outgoing){await c.pc.setRemoteDescription(p.sdp);for(const i of c.q)await c.pc.addIceCandidate(i).catch(()=>{});c.q=[]}
 else if(ev==='ice'){if(c.pc&&c.pc.remoteDescription)await c.pc.addIceCandidate(p.cand).catch(()=>{});else c.q.push(p.cand)}
 else if(ev==='reject'||ev==='busy'){updateCallStatus(c.id,ev==='busy'?'busy':'rejected');toast(ev==='busy'?nm(c.peer)+' is on another call':nm(c.peer)+' declined the call',true);logCall(c,(c.video?'📹 ':'📞 ')+(ev==='busy'?'Call — user busy':'Call declined'));cleanup()}
 else if(ev==='end'){updateCallStatus(c.id,'completed');const secs=c.secs||0;if(c.outgoing)logCall(c,secs?(c.video?'📹 Video call · ':'📞 Audio call · ')+fmt(secs):(c.video?'📹 Missed video call':'📞 Missed audio call'));toast('Call ended');cleanup()}}
function connGuard(c){clearTimeout(c.ct);c.ct=setTimeout(()=>{if(call===c&&c.state==='connecting'){toast('Call could not connect. Check internet on both phones and try again.',true);endCall('end')}},30000)}
function endCall(kind,timeout){const c=call;if(!c)return;signal(c.peer,kind==='reject'?'reject':'end',{callId:c.id});
 updateCallStatus(c.id,timeout?'expired':kind==='reject'?'rejected':c.state==='live'?'completed':'cancelled');
 if(c.outgoing){const secs=c.secs||0;logCall(c,secs?(c.video?'📹 Video call · ':'📞 Audio call · ')+fmt(secs):timeout?(c.video?'📹 Missed video call':'📞 Missed audio call'):(c.video?'📹 Cancelled video call':'📞 Cancelled audio call'))}
 cleanup()}
function cleanup(){const c=call;tone(false);if(c){clearTimeout(c.to);clearTimeout(c.ct);clearInterval(c.tick);try{c.local&&c.local.getTracks().forEach(t=>t.stop())}catch(e){}try{c.pc&&c.pc.close()}catch(e){}}call=null;const d=document.getElementById('sm-call');if(d)d.remove();if(root&&document.body.contains(root))refreshList()}
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{
 const p=e.data;if(sb&&me&&p&&p.type==='SUHAS_CALL_INVITE'&&p.callId&&p.from)onSignal('invite',p).catch(err=>console.warn('Push invite handling failed:',err));
});
window.addEventListener('beforeunload',()=>{if(call)try{signal(call.peer,'end',{callId:call.id});updateCallStatus(call.id,call.outgoing?'cancelled':'completed')}catch(e){}});
})();
