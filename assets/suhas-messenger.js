/* Native call UI reliability: queue incoming intents and render both call screens immediately.
   Suhas Messenger — chat + audio/video calls on Supabase (Realtime + WebRTC).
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
const av=(id,c='')=>`<span class="sm-avw ${c}"><img class="sm-av" data-uid="${esc(id&&id.id||id)}" title="View profile" src="${esc(photo(id))}" alt="" onerror="this.src='${DEF}'">${online.has(id)?'<i class="sm-on"></i>':''}</span>`;
const hm=d=>new Date(d).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
function ago(d){const s=(Date.now()-new Date(d))/1000;if(s<60)return'now';if(s<3600)return Math.floor(s/60)+'m';if(s<86400)return hm(d);if(s<604800)return new Date(d).toLocaleDateString([],{weekday:'short'});return new Date(d).toLocaleDateString()}
// ---------------- icons ----------------
const P={
 chat:'<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
 users:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
 user:'<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
 phone:'<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
 video:'<polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>',
 videooff:'<path d="M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m5.66 0H14a2 2 0 0 1 2 2v3.34l1 1L23 7v10"/><path d="M1 1l22 22"/>',
 mic:'<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v4"/><path d="M8 23h8"/>',
 speaker:'<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>',
 speakeroff:'<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M22 9l-6 6"/><path d="M16 9l6 6"/>',
 micoff:'<path d="M1 1l22 22"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"/><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"/><path d="M12 19v4"/><path d="M8 23h8"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
 edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
 more:'<circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/><circle cx="5" cy="12" r="1.2"/>',
 back:'<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
 search:'<circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>',
 send:'<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>',
 smile:'<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01"/><path d="M15 9h.01"/>',
 clip:'<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
 image:'<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
 x:'<path d="M18 6L6 18"/><path d="M6 6l12 12"/>',
 flip:'<path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
 home:'<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
 bell:'<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
 shield:'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
 eye:'<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
 info:'<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
 chev:'<path d="M9 18l6-6-6-6"/>',
 plus:'<path d="M12 5v14"/><path d="M5 12h14"/>',
 lock:'<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'
};
const ic=(n,c)=>'<svg class="ic'+(c?' '+c:'')+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(P[n]||'')+'</svg>';
const css=`
.sm-app{--b:#0084ff;--b2:#0a6cff;--bg:#fff;--ink:#050505;--mut:#65676b;--line:#e4e6eb;--soft:#f0f2f5;--hov:#f5f6f7;--tint:#e7f3ff;--ok:#31a24c;--bad:#e41e3f;
 display:grid;grid-template-columns:372px minmax(0,1fr);grid-template-rows:minmax(0,1fr);height:100%;min-height:0;overflow:hidden;background:var(--bg);color:var(--ink);font:15px/1.4 Inter,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;-webkit-tap-highlight-color:transparent}
.sm-app *{box-sizing:border-box}.sm-app button{font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.sm-app .ic{width:22px;height:22px;display:block;flex:none}
.sm-app.sm-full{position:fixed;inset:0;z-index:90;height:100dvh;border:0;border-radius:0}
.sm-app.chat{height:var(--sm-vv-height,100%);min-height:0}
.sm-l{border-right:1px solid var(--line);display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden;background:#fff}
.sm-r{display:flex;flex-direction:column;min-width:0;min-height:0;height:100%;overflow:hidden;background:#fff}
.sm-h{display:flex;align-items:center;gap:10px;padding:12px 14px 6px;padding-top:calc(12px + env(safe-area-inset-top))}
.sm-h h2{margin:0;font-size:25px;line-height:1.15;font-weight:800;letter-spacing:-.4px;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sm-logo{width:38px;height:38px;border-radius:50%;object-fit:cover;flex:none;box-shadow:0 0 0 1px #0000000d}
.sm-ib{border:0;background:var(--soft);width:38px;height:38px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;color:var(--ink);flex:none;padding:0;transition:background .15s,transform .12s}
.sm-ib:hover{background:#e4e6eb}.sm-ib:active{transform:scale(.92)}
.sm-ib.plain{background:transparent;color:var(--b)}.sm-ib.plain:hover{background:var(--soft)}.sm-ib:disabled{opacity:.5}
.sm-ib .ic{width:20px;height:20px}.sm-ib.plain .ic{width:24px;height:24px}
.sm-body{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;display:flex;flex-direction:column}
.sm-s{margin:6px 14px 8px;position:relative;flex:none}.sm-s .ic{position:absolute;left:13px;top:50%;margin-top:-9px;width:18px;height:18px;color:var(--mut);pointer-events:none}
.sm-s input{width:100%;height:40px;border:0;background:var(--soft);border-radius:20px;padding:0 14px 0 40px;font:inherit;color:var(--ink);outline:none}
.sm-s input::placeholder{color:var(--mut)}.sm-s input:focus{box-shadow:0 0 0 2px #0084ff40}
.sm-f{display:flex;gap:8px;padding:0 14px 8px;flex:none}.sm-f button{border:0;background:var(--soft);border-radius:18px;padding:6px 14px;font-weight:600;font-size:14px;color:var(--ink)}.sm-f button.on{background:var(--tint);color:var(--b)}
.sm-act{display:flex;gap:10px;overflow-x:auto;padding:4px 14px 10px;flex:none;scrollbar-width:none}.sm-act::-webkit-scrollbar{display:none}
.sm-act:empty{display:none}
.sm-ai{display:flex;flex-direction:column;align-items:center;gap:4px;width:64px;flex:none;cursor:pointer;border:0;background:none;padding:0;color:var(--ink)}.sm-ai span.n{font-size:12px;max-width:64px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--mut)}
.sm-list{flex:1;padding-bottom:8px}
.sm-sec{font-size:14px;font-weight:700;color:var(--mut);padding:10px 16px 4px}
.sm-c{display:flex;gap:12px;align-items:center;padding:8px 10px;margin:0 6px;border-radius:10px;cursor:pointer;transition:background .12s}
.sm-c:hover{background:var(--hov)}.sm-c:active{background:var(--soft)}.sm-c.on{background:var(--tint)}
.sm-c .t{flex:1;min-width:0}.sm-c b{display:block;font-weight:600;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sm-c .p{color:var(--mut);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sm-c.un b{font-weight:800}.sm-c.un .p{color:var(--ink);font-weight:700}
.sm-dot{width:12px;height:12px;border-radius:50%;background:var(--b);flex:none}
.sm-acts{display:flex;gap:6px;flex:none}
.sm-avw{position:relative;display:inline-block;flex:none}
.sm-av{width:56px;height:56px;border-radius:50%;object-fit:cover;background:#dde5f5;display:block}
.sm-avw.s .sm-av{width:40px;height:40px}.sm-avw.xs .sm-av{width:28px;height:28px}.sm-avw.l .sm-av{width:96px;height:96px}
.sm-on{position:absolute;right:1px;bottom:1px;width:15px;height:15px;border-radius:50%;background:var(--ok);border:2.5px solid #fff}
.sm-avw.s .sm-on{width:12px;height:12px;border-width:2px}.sm-avw.xs .sm-on{display:none}
.sm-empty{margin:auto;text-align:center;color:var(--mut);padding:30px}
.sm-empty .big{width:76px;height:76px;margin:0 auto 12px;border-radius:50%;background:var(--tint);color:var(--b);display:grid;place-items:center}.sm-empty .big .ic{width:36px;height:36px}
.sm-empty b{color:var(--ink);font-size:20px;display:block;margin-bottom:4px}
/* bottom navigation */
.sm-bottom{flex:none;display:flex;align-items:stretch;justify-content:space-around;border-top:1px solid var(--line);background:#fff;padding:4px 6px calc(4px + env(safe-area-inset-bottom))}
.sm-bottom button{position:relative;flex:1;max-width:120px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:6px 0;border:0;border-radius:12px;background:transparent;color:var(--mut);transition:color .15s,transform .12s}
.sm-bottom button .ic{width:25px;height:25px}.sm-bottom button small{font-size:11px;font-weight:600}
.sm-bottom button:active{transform:scale(.94)}.sm-bottom button.active{color:var(--b)}.sm-bottom button.active .ic{fill:#0084ff22}.sm-bottom button.active small{font-weight:800}
.sm-bd{position:absolute;top:0;left:calc(50% + 6px);min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--bad);color:#fff;font-size:11px;font-weight:700;display:none;align-items:center;justify-content:center;border:2px solid #fff;box-sizing:content-box;line-height:1}
.sm-bd.on{display:flex}
/* thread */
.sm-th{display:flex;align-items:center;gap:8px;padding:6px 8px;padding-top:calc(6px + env(safe-area-inset-top));min-height:62px;border-bottom:1px solid var(--line);background:#fff;flex:none}
.sm-th .t{flex:1;min-width:0}.sm-th b{display:block;font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sm-th .st{font-size:12px;color:var(--mut)}.sm-th .st.on{color:var(--ok)}
.sm-back{display:none}
.sm-msgs{flex:1 1 0;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:12px 10px;display:flex;flex-direction:column;gap:2px;background:#fff}
.sm-day{align-self:center;color:var(--mut);font-size:12px;font-weight:600;margin:12px 0 6px}
.sm-row{display:flex;align-items:flex-end;gap:6px;max-width:100%}.sm-row.me{justify-content:flex-end}.sm-row.gs,.sm-row.gl{margin-bottom:6px}
.sm-slot{width:28px;flex:none}
.sm-b{max-width:min(72%,520px);padding:8px 13px;border-radius:19px;background:var(--soft);color:var(--ink);overflow-wrap:anywhere;white-space:pre-wrap;position:relative;font-size:15px;line-height:1.35}
.sm-b.me{background:linear-gradient(180deg,#1a9bff 0%,#0079f2 100%);color:#fff}
.sm-row.o.gf .sm-b,.sm-row.o.gm .sm-b{border-bottom-left-radius:5px}.sm-row.o.gm .sm-b,.sm-row.o.gl .sm-b{border-top-left-radius:5px}
.sm-row.me.gf .sm-b,.sm-row.me.gm .sm-b{border-bottom-right-radius:5px}.sm-row.me.gm .sm-b,.sm-row.me.gl .sm-b{border-top-right-radius:5px}
.sm-b img,.sm-b video{max-width:260px;max-height:320px;border-radius:16px;display:block}.sm-b.media{padding:2px;background:none}
.sm-b a{color:inherit;text-decoration:underline}
.sm-b.like{background:none;font-size:42px;padding:0 4px;line-height:1.1}
.sm-callmsg{align-self:center;display:flex;align-items:center;gap:8px;margin:8px 0;padding:7px 14px;border-radius:18px;background:var(--soft);color:var(--mut);font-size:13px;font-weight:600}
.sm-callmsg .ic{width:16px;height:16px}.sm-callmsg.miss{color:var(--bad);background:#fdecef}
.sm-meta{font-size:11px;color:var(--mut);align-self:flex-end;margin:2px 8px 4px}
.sm-typing{height:20px;font-size:12px;color:var(--mut);padding:0 16px;flex:none}
.sm-form{display:flex;flex:0 0 auto;flex-shrink:0;align-items:center;gap:2px;padding:8px 8px calc(8px + env(safe-area-inset-bottom));border-top:1px solid var(--line);position:relative;background:#fff;z-index:20;min-height:58px}
.sm-form input[type=text]{flex:1;min-width:0;height:40px;border:0;background:var(--soft);border-radius:20px;padding:0 16px;font:inherit;color:var(--ink);outline:none}
.sm-form input[type=text]:focus{box-shadow:0 0 0 2px #0084ff33}
.sm-form .sm-ib.plain{width:40px}.sm-form #sm-send{font-size:26px;line-height:1}.sm-form #sm-send .ic{width:24px;height:24px}
.sm-emo{position:absolute;bottom:62px;left:8px;background:#fff;border:1px solid var(--line);border-radius:16px;box-shadow:0 8px 28px #0000002e;padding:8px;display:none;grid-template-columns:repeat(8,1fr);gap:2px;z-index:5;max-width:94vw}
.sm-emo.open{display:grid}.sm-emo button{border:0;background:none;font-size:23px;padding:4px;border-radius:8px}.sm-emo button:hover{background:var(--soft)}
/* people / calls rows */
.sm-pr{display:flex;gap:12px;align-items:center;padding:8px 10px;margin:0 6px;border-radius:10px}
.sm-pr:hover{background:var(--hov)}.sm-pr.link{cursor:pointer}.sm-pr .t{flex:1;min-width:0}.sm-pr b{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sm-pr .p{color:var(--mut);font-size:13px;display:flex;align-items:center;gap:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sm-pr .p .ic{width:14px;height:14px;flex:none}.sm-pr .p.miss{color:var(--bad)}
.sm-cb{width:40px;height:40px;border:0;border-radius:50%;background:var(--tint);color:var(--b);display:grid;place-items:center;flex:none;transition:transform .12s,background .15s}.sm-cb .ic{width:20px;height:20px}.sm-cb:hover{background:#d4e8ff}.sm-cb:active{transform:scale(.9)}
/* settings page */
.sm-me{flex:none;display:flex;align-items:center;gap:14px;padding:12px 16px 14px}.sm-me b{font-size:19px;display:block}.sm-me span.p{color:var(--mut);font-size:13px}
.sm-grp{flex:none;margin:6px 12px 12px;background:#fff;border:1px solid var(--line);border-radius:14px;overflow:hidden}
.sm-grp h3{margin:0;padding:12px 16px 4px;font-size:13px;font-weight:700;color:var(--mut);text-transform:uppercase;letter-spacing:.4px}
.sm-st{display:flex;align-items:center;gap:14px;width:100%;padding:11px 16px;border:0;background:#fff;color:var(--ink);text-align:left;text-decoration:none;font:inherit;cursor:pointer}
.sm-st:hover{background:var(--hov)}.sm-st .ico{width:38px;height:38px;border-radius:50%;background:var(--tint);color:var(--b);display:grid;place-items:center;flex:none}.sm-st .ico .ic{width:19px;height:19px}
.sm-st .tx{flex:1;min-width:0}.sm-st .tx b{display:block;font-weight:600;font-size:15px}.sm-st .tx small{display:block;color:var(--mut);font-size:12.5px;line-height:1.35}
.sm-st>.ic{width:18px;height:18px;color:#9aa0a6}
.sm-sw{position:relative;width:46px;height:28px;flex:none}.sm-sw input{position:absolute;inset:0;opacity:0;margin:0;cursor:pointer;z-index:1}.sm-sw i{position:absolute;inset:0;border-radius:14px;background:#c8ccd2;transition:background .18s}.sm-sw i:after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0003;transition:transform .18s}.sm-sw input:checked+i{background:var(--b)}.sm-sw input:checked+i:after{transform:translateX(18px)}
.sm-foot{flex:none;text-align:center;color:var(--mut);font-size:12px;padding:6px 16px 18px}
/* popups */
.sm-menu{position:fixed;background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:0 12px 36px #0000003a;padding:6px;z-index:9000;min-width:230px}
.sm-menu button,.sm-menu a{display:flex;align-items:center;gap:12px;width:100%;text-align:left;border:0;background:none;padding:10px 12px;border-radius:9px;color:#050505;text-decoration:none;font-size:15px;font-weight:500}
.sm-menu .ic{width:20px;height:20px;color:#65676b}.sm-menu button:hover,.sm-menu a:hover{background:#f0f2f5}
.sm-mod{position:fixed;inset:0;background:#0009;z-index:9500;display:flex;align-items:flex-start;justify-content:center;padding:6vh 12px;overflow:auto}
.sm-mod>div{background:#fff;border-radius:16px;width:100%;max-width:460px;overflow:hidden;box-shadow:0 20px 60px #0005;font-family:Inter,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#050505}
.sm-mod .hd{display:flex;align-items:center;padding:14px 16px;border-bottom:1px solid #e4e6eb}.sm-mod .hd b{flex:1;font-size:18px;font-weight:800}
.sm-mod .sm-ib{background:#f0f2f5;color:#050505;width:36px;height:36px;border:0;border-radius:50%;display:inline-flex;align-items:center;justify-content:center}.sm-mod .ic{width:20px;height:20px}
.sm-mod button[id^="sm-allow"]{background:#0084ff!important;border-radius:10px!important}
.sm-mod .sm-c,.sm-mod .sm-call-person{display:flex;gap:12px;align-items:center;padding:8px 6px;border-radius:10px;cursor:pointer}.sm-mod .sm-c:hover{background:#f5f6f7}.sm-mod .sm-av{width:48px;height:48px;border-radius:50%;object-fit:cover}.sm-mod .sm-avw{position:relative}.sm-mod .t{flex:1;min-width:0}.sm-mod .t b{display:block;font-weight:600}.sm-mod .p{color:#65676b;font-size:13px}.sm-mod .sm-empty{text-align:center;color:#65676b;padding:24px}
#sm-toast{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);background:#050505;color:#fff;padding:11px 18px;border-radius:24px;z-index:9999;display:none;max-width:90vw;font-size:14px;box-shadow:0 6px 20px #0004}#sm-toast.bad{background:#c4122f}
/* call screen */
.sm-call{position:fixed;inset:0;z-index:9800;background:#0b1626;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;font-family:Inter,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.sm-call .bgimg{position:absolute;inset:-30px;background-size:cover;background-position:center;filter:blur(38px) saturate(1.3) brightness(.55);transform:scale(1.1)}
.sm-call:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,#05101f66 0%,#05101f22 40%,#05101fcc 100%);pointer-events:none}
.sm-call.vid.live .bgimg{display:none}
.sm-call.vid:not(.live) video.rv{display:none}
.sm-call video.rv{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000;z-index:1}
.sm-call video.lv{position:absolute;right:14px;top:calc(14px + env(safe-area-inset-top));width:104px;height:144px;object-fit:cover;border-radius:16px;background:#222;border:2px solid #ffffff55;z-index:4;transform:scaleX(-1);box-shadow:0 6px 18px #0006}
.sm-call .who{position:relative;z-index:3;text-align:center;text-shadow:0 2px 10px #0008;padding:0 20px}
.sm-call.vid.live .who{position:absolute;top:calc(14px + env(safe-area-inset-top));left:14px;text-align:left;padding:0}.sm-call.vid.live .who h2{font-size:18px;margin:0}.sm-call.vid.live .who .s{font-size:13px}
.sm-call .who .pv{position:relative;width:132px;height:132px;margin:0 auto 18px}
.sm-call .who .pv img{width:132px;height:132px;border-radius:50%;object-fit:cover;border:3px solid #ffffff66;position:relative;z-index:1;background:#223}
.sm-call .who .pv i{position:absolute;inset:0;border-radius:50%;border:2px solid #ffffff55;opacity:0}
.sm-call.ringing .who .pv i{animation:smp 2s ease-out infinite}.sm-call.ringing .who .pv i:nth-child(2){animation-delay:.7s}.sm-call.ringing .who .pv i:nth-child(3){animation-delay:1.4s}
@keyframes smp{0%{transform:scale(1);opacity:.7}100%{transform:scale(1.9);opacity:0}}
.sm-call .who .call-kind{font-size:16px;font-weight:750;letter-spacing:.4px;margin-bottom:8px;text-transform:uppercase}.sm-call .who .call-kind{font-size:16px;font-weight:750;letter-spacing:.4px;margin-bottom:8px;text-transform:uppercase}.sm-call .who h2{margin:0 0 6px;font-size:28px;font-weight:700;letter-spacing:-.3px}.sm-call .who .s{opacity:.9;font-size:16px;font-variant-numeric:tabular-nums}
.sm-call .ctl{position:absolute;bottom:calc(30px + env(safe-area-inset-bottom));left:0;right:0;display:flex;justify-content:center;align-items:flex-start;gap:20px;z-index:5;padding:0 12px}
.sm-call .cb2{display:flex;flex-direction:column;align-items:center;gap:8px;border:0;background:none;color:#fff;padding:0;min-width:64px}
.sm-call .cb2 .ci{width:62px;height:62px;border-radius:50%;display:grid;place-items:center;background:#ffffff2e;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid #ffffff33;transition:transform .12s,background .15s}
.sm-call .cb2 .ci .ic{width:27px;height:27px}.sm-call .cb2:active .ci{transform:scale(.92)}
.sm-call .cb2 small{font-size:12px;font-weight:600;opacity:.92}
.sm-call .cb2.off .ci{background:#fff;color:#0b1626}
.sm-call .cb2.end .ci,.sm-call .cb2.dec .ci{background:#f02849;border-color:#ff8aa0}.sm-call .cb2.end .ic,.sm-call .cb2.dec .ic{transform:rotate(135deg)}
.sm-call .cb2.acc .ci{background:#31c24d;border-color:#9bf0ac}
.sm-call .ctl.incoming{gap:70px}.sm-call .ctl.incoming .ci{width:70px;height:70px}
@media(max-width:760px){.sm-app{grid-template-columns:1fr}.sm-app.chat .sm-l{display:none}.sm-app:not(.chat) .sm-r{display:none}.sm-back{display:inline-flex}.sm-b{max-width:80%}.sm-call video.lv{width:90px;height:125px}}
@media(min-width:761px){.sm-app.sm-full{inset:0}.sm-r{background:#fff}.sm-call .ctl{gap:26px}}
/* Suhas Net (embed) = LinkedIn style; call buttons and call screen stay Messenger style */
.sm-app.li{--b:#0a66c2;--b2:#004182;--ink:#191919;--mut:#56616c;--line:#d8dde3;--soft:#f3f6f8;--hov:#f3f8fc;--tint:#edf5fc;font-family:Arial,Inter,-apple-system,"Segoe UI",sans-serif;background:#f3f6f8}
.sm-app.li .sm-l,.sm-app.li .sm-r,.sm-app.li .sm-body,.sm-app.li .sm-list{background:#fff}
.sm-app.li .sm-h{border-bottom:1px solid var(--line);padding-bottom:10px}
.sm-app.li .sm-h h2{font-size:20px;font-weight:700;letter-spacing:-.2px;color:#191919}
.sm-app.li .sm-ib{background:#fff;border:1px solid #d5dbe2;color:#0a66c2;box-shadow:0 1px 2px #0000000c}.sm-app.li .sm-ib:hover{background:#eef6fc}
.sm-app.li .sm-ib.plain{background:transparent;border:0;box-shadow:none}.sm-app.li .sm-ib.plain:hover{background:#eef6fc}
.sm-app.li .sm-s input{border:1px solid #d5dbe2;border-radius:6px;background:#f3f6f8;height:40px}.sm-app.li .sm-s input:focus{box-shadow:none;outline:2px solid #70b5f9;background:#fff}
.sm-app.li .sm-f{gap:18px;padding:0 16px;border-bottom:1px solid var(--line);margin-bottom:4px}
.sm-app.li .sm-f button{position:relative;background:transparent;border-radius:0;padding:9px 2px;color:#56616c;font-size:13px;font-weight:650}
.sm-app.li .sm-f button.on{background:transparent;color:#0a66c2}.sm-app.li .sm-f button.on:after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:3px;border-radius:3px 3px 0 0;background:#0a66c2}
.sm-app.li .sm-c{margin:0;border-radius:0;padding:12px 14px;border-bottom:1px solid #e8eaed}.sm-app.li .sm-c.on{background:#edf5fc;box-shadow:inset 3px 0 #0a66c2}
.sm-app.li .sm-c b{font-weight:650}.sm-app.li .sm-c.un b,.sm-app.li .sm-c.un .p{font-weight:750;color:#191919}
.sm-app.li .sm-dot{background:#0a66c2}.sm-app.li .sm-av{border:1px solid #d8dde3}
.sm-app.li .sm-pr{margin:0;border-radius:0;border-bottom:1px solid #e8eaed}
.sm-app.li .sm-th{background:#fff;border-bottom:1px solid var(--line)}.sm-app.li .sm-th b{font-size:15px}
.sm-app.li .sm-msgs{background:#f3f6f8;padding:16px 12px}
.sm-app.li .sm-b{background:#fff;color:#191919;border:1px solid #e0e5ea;border-radius:12px 12px 12px 4px;box-shadow:0 1px 1px #00000008;font-size:14.5px}
.sm-app.li .sm-b.me{background:#0a66c2;border-color:#0a66c2;color:#fff;border-radius:12px 12px 4px 12px}
.sm-app.li .sm-b.media,.sm-app.li .sm-b.like{background:none;border:0;box-shadow:none}
.sm-app.li .sm-callmsg{background:#fff;border:1px solid #e0e5ea}
.sm-app.li .sm-form{background:#fff;border-top:1px solid var(--line)}
.sm-app.li .sm-form input[type=text]{border:1px solid #d5dbe2;border-radius:22px;background:#f3f6f8}.sm-app.li .sm-form input[type=text]:focus{box-shadow:none;outline:2px solid #70b5f9}
.sm-app.li .sm-form #sm-send{color:#0a66c2}
.sm-app.li.web-embed{padding-bottom:calc(62px + env(safe-area-inset-bottom))}.sm-app.li.web-embed .sm-bottom{position:fixed;left:0;right:0;bottom:0;z-index:95;width:100%;border-top:1px solid var(--line);box-shadow:0 -2px 10px #0000000a}.sm-app.li .sm-bottom button{border-radius:0;color:#56616c}.sm-app.li .sm-bottom button.active{color:#0a66c2}.sm-app.li .sm-bottom button.active .ic{fill:#0a66c21f}.sm-app.li.web-embed.sm-kb-open .sm-bottom{display:none}
.sm-app.li .sm-grp{border-radius:10px}.sm-app.li .sm-st .ico,.sm-app.li .sm-empty .big{background:#edf5fc;color:#0a66c2}
.sm-app.li .sm-th [data-call]{background:#e7f3ff;color:#0084ff;width:40px;height:40px;border:0;box-shadow:none}.sm-app.li .sm-th [data-call]:hover{background:#d6eaff}.sm-app.li .sm-th [data-call] .ic{width:22px;height:22px}
.sm-app.li .sm-cb{background:#e7f3ff;color:#0084ff}
.sm-app.li .sm-av{cursor:pointer}
@media(prefers-reduced-motion:reduce){.sm-app *,.sm-call *{animation:none!important;transition:none!important}}
`;
function injectCss(){const o=document.getElementById('sm-css');if(o){o.textContent=css;return}const s=document.createElement('style');s.id='sm-css';s.textContent=css;document.head.appendChild(s)}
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
 root.classList.toggle('sm-kb-open',keyboardOpen);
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
function modal(title,html){closeModal();const d=document.createElement('div');d.className='sm-mod';d.id='sm-modal';d.innerHTML=`<div><div class="hd"><b>${esc(title)}</b><button class="sm-ib" data-x aria-label="Close">${ic('x')}</button></div><div style="padding:12px 16px 16px">${html}</div></div>`;d.onclick=e=>{if(e.target===d||e.target.closest('[data-x]'))closeModal()};document.body.appendChild(d);return d}
function closeModal(){const d=document.getElementById('sm-modal');if(d)d.remove()}
async function findConv(other){const old=await sb.from('suhas_conversation_members').select('conversation_id').eq('user_id',me);let found=null;
 if(old.data&&old.data.length){const m=await sb.from('suhas_conversation_members').select('conversation_id').in('conversation_id',old.data.map(x=>x.conversation_id)).eq('user_id',other);found=m.data&&m.data[0]&&m.data[0].conversation_id}
 if(!found){const c=must(await sb.from('suhas_conversations').insert({created_by:me}).select('id').single());must(await sb.from('suhas_conversation_members').insert([{conversation_id:c.data.id,user_id:me},{conversation_id:c.data.id,user_id:other}]));found=c.data.id}return found}
// ---------------- conversations ----------------
let tab='chats',unreadCount=0;
async function loadConvs(){
 const m=await sb.from('suhas_conversation_members').select('conversation_id').eq('user_id',me);const ids=(m.data||[]).map(x=>x.conversation_id);convs=[];
 if(ids.length){const [o,lm]=await Promise.all([sb.from('suhas_conversation_members').select('conversation_id,user_id').in('conversation_id',ids).neq('user_id',me),sb.from('suhas_messages').select('conversation_id,sender_id,body,created_at,read_at').in('conversation_id',ids).order('created_at',{ascending:false}).limit(400)]);
  const other={};(o.data||[]).forEach(x=>other[x.conversation_id]=x.user_id);const last={},un={};
  (lm.data||[]).forEach(x=>{if(!last[x.conversation_id])last[x.conversation_id]=x;if(x.sender_id!==me&&!x.read_at)un[x.conversation_id]=(un[x.conversation_id]||0)+1});
  await profs(Object.values(other));convs=ids.filter(id=>other[id]&&!hidden(id)).map(id=>({id,o:other[id],last:last[id],un:un[id]||0})).sort((a,b)=>new Date((b.last||{}).created_at||0)-new Date((a.last||{}).created_at||0))}
 profs([me]).then(()=>{if(root&&tab==='settings')renderTab()}).catch(()=>{});
 const n=convs.reduce((a,c)=>a+(c.un?1:0),0);unreadCount=n;paintBadge();opts.onUnread&&opts.onUnread(n)}
function paintBadge(){const b=root&&$('.sm-bd',root);if(!b)return;b.textContent=unreadCount>99?'99+':String(unreadCount);b.classList.toggle('on',unreadCount>0)}
function preview(c){if(!c.last)return'Say hello 👋';const b=c.last.body||'';const mine=c.last.sender_id===me?'You: ':'';if(/^📞|^📹/.test(b))return callText(b);const k=mediaKind(b);return mine+(k==='img'?'Sent a photo':k==='vid'?'Sent a video':k==='file'?'Sent an attachment':b)}
const emptyRight=()=>'<div class="sm-empty"><div class="big">'+ic('chat')+'</div><b>Your messages</b>Select a chat or start a new one.</div>';
function renderList(){const q=($('.sm-q',root)||{value:''}).value.toLowerCase().trim();const list=$('.sm-list',root);if(!list||tab!=='chats')return;
 const L=convs.filter(c=>(filter==='all'||c.un)&&(!q||nm(c.o).toLowerCase().includes(q)));
 list.innerHTML=L.length?L.map(c=>`<div class="sm-c ${c.id===active?'on':''} ${c.un?'un':''}" data-conv="${c.id}">${av(c.o)}<div class="t"><b>${esc(nm(c.o))}</b><div class="p">${esc(preview(c))} ${c.last?'· '+ago(c.last.created_at):''}</div></div>${c.un?'<i class="sm-dot"></i>':''}</div>`).join(''):`<div class="sm-empty"><div class="big">${ic('chat')}</div>${convs.length?'No chats found.':'<b>No conversations yet</b>Tap the pencil to start a new chat.'}</div>`;
 renderActive()}
function renderActive(){const el=$('.sm-act',root);if(!el)return;el.innerHTML=convs.filter(c=>online.has(c.o)).slice(0,14).map(c=>`<button class="sm-ai" data-conv="${c.id}">${av(c.o)}<span class="n">${esc(nm(c.o).split(' ')[0])}</span></button>`).join('')}
// ---------------- media helpers ----------------
function mediaKind(b){if(!/^https:\/\/[^\s]+$/.test(b||''))return null;if(!/\/storage\/v1\/object\/public\/suhas-max-media\//.test(b))return null;if(/\.(jpe?g|png|webp|gif)$/i.test(b))return'img';if(/\.(mp4|webm)$/i.test(b))return'vid';if(/\.pdf$/i.test(b))return'file';return null}
const MISS=/missed|declined|busy|cancelled/i;
function callText(b){return String(b||'').replace(/^(📞|📹)\s*/,'')}
function bubbleRow(m,pos,showAv){const mine=m.sender_id===me,b=m.body||'',k=mediaKind(b);
 if(/^(📞|📹)/.test(b)){const vid=/^📹/.test(b);return`<div class="sm-callmsg ${MISS.test(b)?'miss':''}">${ic(vid?'video':'phone')}<span>${esc(callText(b))} · ${hm(m.created_at)}</span></div>`}
 const like=b==='👍';
 const inner=k==='img'?`<a href="${esc(b)}" target="_blank" rel="noopener"><img src="${esc(b)}" alt="Photo" loading="lazy"></a>`:k==='vid'?`<video src="${esc(b)}" controls preload="metadata" playsinline></video>`:k==='file'?`<a href="${esc(b)}" target="_blank" rel="noopener">Open attachment</a>`:esc(b).replace(/(https?:\/\/[^\s<]+)/g,u=>`<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
 const slot=mine?'':`<span class="sm-slot">${showAv?av(m.sender_id,'xs'):''}</span>`;
 return`<div class="sm-row ${mine?'me':'o'} g${pos}">${slot}<div class="sm-b ${mine?'me':''} ${k==='img'||k==='vid'?'media':''} ${like?'like':''}" data-mid="${m.id}" title="${new Date(m.created_at).toLocaleString()}">${inner}</div></div>`}
// ---------------- thread ----------------
const EMO='😀 😂 😍 🥰 😎 🤔 😢 😡 👍 👏 🙏 🔥 💯 🎉 ❤️ 💡 ✅ 👋 🤝 💪 🌟 😅 😉 🙌'.split(' ');
function sendIcon(has){return has?ic('send'):'👍'}
function renderThread(){const c=convs.find(x=>x.id===active);if(!c)return;const o=c.o;
 $('.sm-r',root).innerHTML=`<div class="sm-th"><button class="sm-ib plain sm-back" data-back title="Back">${ic('back')}</button>${av(o,'s')}<div class="t"><b><a data-sm-profile="${o}" href="social-legacy.html#/in/${o}" style="color:inherit;text-decoration:none">${esc(nm(o))}</a></b><div class="st ${online.has(o)?'on':''}" id="sm-st">${online.has(o)?'Active now':esc((PC[o]&&(PC[o].headline||PC[o].position))||'')}</div></div><button class="sm-ib plain" data-call="audio" title="Audio call">${ic('phone')}</button><button class="sm-ib plain" data-call="video" title="Video call">${ic('video')}</button><button class="sm-ib plain" data-tmenu title="More">${ic('more')}</button></div>
 <div class="sm-msgs" id="sm-msgs"></div><div class="sm-typing" id="sm-typing"></div>
 <form class="sm-form" id="sm-form"><button type="button" class="sm-ib plain" data-attach title="Photo, video or PDF">${ic('image')}</button><button type="button" class="sm-ib plain" data-emoji title="Emoji">${ic('smile')}</button><input type="text" id="sm-in" maxlength="1500" placeholder="Message" autocomplete="off" enterkeyhint="send"><button type="submit" class="sm-ib plain" id="sm-send" title="Send">${sendIcon(false)}</button><input type="file" id="sm-file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf" hidden><div class="sm-emo" id="sm-emo">${EMO.map(e=>`<button type="button" data-e="${e}">${e}</button>`).join('')}</div></form>`;
 root.classList.add('chat');
 syncChatViewport();requestAnimationFrame(syncChatViewport);
 chOut(o.id||o);prewarmIce();
 const f=$('#sm-form',root),inp=$('#sm-in',root),send=$('#sm-send',root);
 // Do not let tapping Send steal focus from the input and collapse Android's keyboard.
 send?.addEventListener('pointerdown',e=>e.preventDefault());
 f.onsubmit=async e=>{
  e.preventDefault();
  const b=inp.value.trim()||'👍';
  const keepFocus=document.activeElement===inp||!!(window.visualViewport&&window.visualViewport.height<window.innerHeight-100);
  inp.value='';send.innerHTML=sendIcon(false);
  await sendBody(b);
  if(keepFocus&&active){
   requestAnimationFrame(()=>{try{inp.focus({preventScroll:true})}catch(_){inp.focus()}syncChatViewport();});
  }
 };
 inp.oninput=()=>{send.innerHTML=sendIcon(!!inp.value.trim());if(threadCh&&!typingT){threadCh.send({type:'broadcast',event:'typing',payload:{u:me}});typingT=setTimeout(()=>typingT=null,2000)}};
 $('#sm-file',root).onchange=async e=>{const file=e.target.files[0];e.target.value='';if(file)await sendFile(file)};
 inp.focus&&setTimeout(()=>{try{if(innerWidth>760)inp.focus()}catch(e){}},50)}
async function sendBody(b){const id=active;const r=await sb.from('suhas_messages').insert({conversation_id:id,sender_id:me,body:b});if(r.error){toast(r.error.message,true);return}await loadThread(true);const inp=$('#sm-in',root);if(inp&&active===id){requestAnimationFrame(()=>{const list=$('#sm-msgs',root);if(list)list.scrollTop=list.scrollHeight;try{inp.focus({preventScroll:true})}catch(_){inp.focus()}})}}
async function sendFile(file){const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','video/mp4':'mp4','video/webm':'webm','application/pdf':'pdf'})[file.type];
 if(!ext)return toast('Only photos, MP4/WebM videos and PDF files can be sent.',true);if(file.size>26214400)return toast('File must be under 25 MB.',true);
 toast('Sending…');const path=me+'/msg-'+crypto.randomUUID()+'.'+ext;const u=await sb.storage.from('suhas-max-media').upload(path,file,{cacheControl:'31536000',contentType:file.type});if(u.error)return toast(u.error.message,true);
 await sendBody(sb.storage.from('suhas-max-media').getPublicUrl(path).data.publicUrl)}
async function loadThread(forceScroll){
 const id=active;if(!id)return;const r=await sb.from('suhas_messages').select('id,sender_id,body,created_at,read_at').eq('conversation_id',id).order('created_at').limit(400);if(id!==active)return;
 const t=$('#sm-msgs',root);if(!t)return;const stick=forceScroll||t.scrollHeight-t.scrollTop-t.clientHeight<100;
 const rows=r.data||[];let html='',day='';
 const isCall=m=>/^(📞|📹)/.test(m.body||'');
 const same=(a,b)=>a&&b&&!isCall(a)&&!isCall(b)&&a.sender_id===b.sender_id&&new Date(a.created_at).toDateString()===new Date(b.created_at).toDateString()&&Math.abs(new Date(b.created_at)-new Date(a.created_at))<5*60000;
 rows.forEach((m,i)=>{const d=new Date(m.created_at).toDateString();const prev=rows[i-1],next=rows[i+1];
  if(d!==day){day=d;html+=`<div class="sm-day">${new Date(m.created_at).toLocaleDateString([],{weekday:'long',month:'short',day:'numeric'})}</div>`}
  else if(prev&&new Date(m.created_at)-new Date(prev.created_at)>30*60000){html+=`<div class="sm-day">${hm(m.created_at)}</div>`}
  const a=same(prev,m),b=same(m,next);const pos=a&&b?'m':a?'l':b?'f':'s';
  html+=bubbleRow(m,pos,!b)});
 const lastMine=[...rows].reverse().find(m=>m.sender_id===me);if(lastMine&&!isCall(lastMine))html+=`<div class="sm-meta">${lastMine.read_at?'Seen '+hm(lastMine.read_at):'Sent '+hm(lastMine.created_at)}</div>`;
 t.innerHTML=html||`<div class="sm-empty"><div class="big">${ic('chat')}</div><b>No messages yet</b>Say hello 👋</div>`;if(stick)t.scrollTop=t.scrollHeight;
 if(rows.some(m=>m.sender_id!==me&&!m.read_at)){await sb.from('suhas_messages').update({read_at:new Date().toISOString()}).eq('conversation_id',id).neq('sender_id',me).is('read_at',null);const c=convs.find(x=>x.id===id);if(c){c.un=0}unreadCount=convs.filter(x=>x.un).length;paintBadge();opts.onUnread&&opts.onUnread(unreadCount);renderList()}}
function subscribeThread(id){unsub();const o=(convs.find(x=>x.id===id)||{}).o;
 threadCh=sb.channel('sm-conv-'+id,{config:{broadcast:{self:false}}}).on('broadcast',{event:'typing'},({payload})=>{if(payload&&payload.u!==me){const e=$('#sm-typing',root);if(e){e.textContent=nm(payload.u)+' is typing…';clearTimeout(subscribeThread.t);subscribeThread.t=setTimeout(()=>{const x=$('#sm-typing',root);if(x)x.textContent=''},2500)}}}).on('postgres_changes',{event:'INSERT',schema:'public',table:'suhas_messages',filter:'conversation_id=eq.'+id},()=>{loadThread();refreshList()}).on('postgres_changes',{event:'UPDATE',schema:'public',table:'suhas_messages',filter:'conversation_id=eq.'+id},()=>loadThread()).subscribe();
 clearInterval(pollT);pollT=setInterval(()=>{if(active===id&&document.body.contains(root)){loadThread();}else clearInterval(pollT)},9000)}
function unsub(){if(threadCh){try{sb.removeChannel(threadCh)}catch(e){}threadCh=null}}
async function refreshList(){await loadConvs();renderList();if(tab==='calls')renderTab()}
async function open(id){active=id;if(!convs.find(x=>x.id===id)){await refreshList()}const c=convs.find(x=>x.id===id);if(!c){$('.sm-r',root).innerHTML='<div class="sm-empty">Conversation not found.</div>';return}
 renderThread();renderList();await loadThread(true);subscribeThread(id);opts.onOpen&&opts.onOpen(id)}
function closeThread(){active=null;unsub();root.classList.remove('chat');$('.sm-r',root).innerHTML=emptyRight();renderList();opts.onOpen&&opts.onOpen(null)}
// ---------------- people search ----------------
const PSEL='user_id,full_name,position,company,headline,profile_photo_url';
async function searchPeople(q){q=String(q||'').trim().replace(/[%,()*_]/g,' ').trim();let rows;
 if(q.length>=2)rows=(await sb.from('suhas_public_profiles').select(PSEL).neq('user_id',me).or(`full_name.ilike.%${q}%,position.ilike.%${q}%,company.ilike.%${q}%`).limit(20)).data||[];
 else rows=(await sb.from('suhas_public_profiles').select(PSEL).neq('user_id',me).order('updated_at',{ascending:false}).limit(15)).data||[];
 rows.forEach(p=>PC[p.user_id]=p);return rows}
const sub=p=>esc(p.headline||[p.position,p.company].filter(Boolean).join(' at '));
function newChat(){const d=modal('New message','<div class="sm-s" style="margin:0 0 8px">'+ic('search')+'<input id="sm-nq" placeholder="Search people by name" autocomplete="off"></div><div id="sm-nr"></div>');
 const run=async()=>{const rows=await searchPeople($('#sm-nq').value);$('#sm-nr').innerHTML=rows.map(p=>`<div class="sm-c" data-new="${p.user_id}">${av(p.user_id)}<div class="t"><b>${esc(p.full_name)}</b><div class="p">${sub(p)}</div></div></div>`).join('')||'<div class="sm-empty">No people found.</div>'};
 let t;$('#sm-nq').oninput=()=>{clearTimeout(t);t=setTimeout(run,250)};run();
 d.addEventListener('click',async e=>{const c=e.target.closest('[data-new]');if(!c)return;closeModal();try{const id=await findConv(c.dataset.new);await refreshList();setTab('chats');await open(id)}catch(err){toast(err.message,true)}})}
// ---------------- tabs ----------------
const TABS=[['chats','Chats','chat'],['people','People','users'],['calls','Calls','phone'],['settings','Settings','gear']];
function setTab(t){tab=t;renderTab()}
function renderHeader(){const title=opts.embed?({chats:'Chats',people:'People',calls:'Calls',settings:'Settings'}[tab]):'Suhas Messenger';
 const lead=opts.embed?`<button class="sm-ib plain" data-exit title="Back to Suhas Net">${ic('back')}</button>`:`<img class="sm-logo" src="/file_000000002e8082079dbd6e8c784417b5.png" alt="Suhas Messenger">`;
 const act=tab==='settings'?'':`<button class="sm-ib" data-new-chat title="New message">${ic('edit')}</button>`;
 $('#sm-hd',root).innerHTML=`${lead}<h2>${title}</h2>${act}<button class="sm-ib" data-lmenu title="More">${ic('more')}</button>`}
function renderTab(){if(!root)return;renderHeader();
 root.querySelectorAll('.sm-bottom [data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
 const b=$('#sm-bd',root);if(!b)return;
 if(tab==='chats'){b.innerHTML=`<div class="sm-s">${ic('search')}<input class="sm-q" type="search" placeholder="Search Messenger" autocomplete="off"></div><div class="sm-f"><button data-f="all" class="${filter==='all'?'on':''}">All</button><button data-f="unread" class="${filter==='unread'?'on':''}">Unread</button></div><div class="sm-act"></div><div class="sm-list"><div class="sm-empty">Loading…</div></div>`;$('.sm-q',root).oninput=renderList;renderList()}
 else if(tab==='people')renderPeople(b);
 else if(tab==='calls')renderCalls(b);
 else renderSettings(b)}
async function renderPeople(b){
 b.innerHTML=`<div class="sm-s">${ic('search')}<input id="sm-pq" type="search" placeholder="Search people" autocomplete="off"></div><div class="sm-list" id="sm-pl"><div class="sm-empty">Loading…</div></div>`;
 const run=async()=>{const q=$('#sm-pq',root).value;const rows=await searchPeople(q);const mine=convs.filter(c=>online.has(c.o));
  let h='';if(q.trim().length<2&&mine.length)h+='<div class="sm-sec">Active now</div>'+mine.map(c=>`<div class="sm-pr link" data-conv="${c.id}">${av(c.o)}<div class="t"><b>${esc(nm(c.o))}</b><div class="p">Active now</div></div><div class="sm-acts"><button class="sm-cb" data-callp="${c.o}" data-conv="${c.id}" data-video="0" title="Audio call">${ic('phone')}</button><button class="sm-cb" data-callp="${c.o}" data-conv="${c.id}" data-video="1" title="Video call">${ic('video')}</button></div></div>`).join('');
  h+='<div class="sm-sec">'+(q.trim().length>=2?'Results':'Suggested people')+'</div>'+(rows.map(p=>`<div class="sm-pr link" data-chatwith="${p.user_id}">${av(p.user_id)}<div class="t"><b>${esc(p.full_name)}</b><div class="p">${sub(p)}</div></div><div class="sm-acts"><button class="sm-cb" data-callp="${p.user_id}" data-video="0" title="Audio call">${ic('phone')}</button><button class="sm-cb" data-callp="${p.user_id}" data-video="1" title="Video call">${ic('video')}</button></div></div>`).join('')||'<div class="sm-empty">No people found.</div>');
  const l=$('#sm-pl',root);if(l&&tab==='people')l.innerHTML=h};
 let t;$('#sm-pq',root).oninput=()=>{clearTimeout(t);t=setTimeout(run,250)};run()}
async function renderCalls(b){
 b.innerHTML='<div style="padding:12px 14px 4px"><button class="sm-cb" data-group-call style="width:100%;min-height:44px;border-radius:12px;background:#0a66c2;color:#fff;font-weight:700">＋ Start group call (up to 8)</button></div><div class="sm-list" id="sm-cl"><div class="sm-empty">Loading…</div></div>';
 const ids=convs.map(c=>c.id),cmap={};convs.forEach(c=>cmap[c.id]=c);let rows=[];
 if(ids.length){try{const r=await sb.from('suhas_messages').select('id,conversation_id,sender_id,body,created_at').in('conversation_id',ids).or('body.like.📞*,body.like.📹*').order('created_at',{ascending:false}).limit(60);rows=r.data||[]}catch(e){}}
 const l=$('#sm-cl',root);if(!l||tab!=='calls')return;
 const btn=(c,v)=>`<button class="sm-cb" data-callp="${c.o}" data-conv="${c.id}" data-video="${v}" title="${v?'Video':'Audio'} call">${ic(v?'video':'phone')}</button>`;
 let h='';
 if(rows.length)h+='<div class="sm-sec">Recent</div>'+rows.filter(m=>cmap[m.conversation_id]).map(m=>{const c=cmap[m.conversation_id],vid=/^📹/.test(m.body),out=m.sender_id===me,miss=MISS.test(m.body)&&!out;
  return`<div class="sm-pr">${av(c.o)}<div class="t"><b>${esc(nm(c.o))}</b><div class="p ${miss?'miss':''}">${ic(vid?'video':'phone')}${out?'Outgoing':'Incoming'} · ${esc(callText(m.body))} · ${ago(m.created_at)}</div></div><div class="sm-acts">${btn(c,vid?1:0)}</div></div>`}).join('');
 h+='<div class="sm-sec">'+(rows.length?'Call a friend':'Start a call')+'</div>'+(convs.length?convs.map(c=>`<div class="sm-pr">${av(c.o)}<div class="t"><b>${esc(nm(c.o))}</b><div class="p">${online.has(c.o)?'Active now':esc(preview(c))}</div></div><div class="sm-acts">${btn(c,0)}${btn(c,1)}</div></div>`).join(''):'<div class="sm-empty"><div class="big">'+ic('phone')+'</div><b>No contacts yet</b>Start a chat first, then call from here.</div>');
 l.innerHTML=h}
function setRow(icon,title,sub,attr,tag){const inner=`<span class="ico">${ic(icon)}</span><span class="tx"><b>${title}</b>${sub?`<small>${sub}</small>`:''}</span>`;return tag==='a'?`<a class="sm-st" ${attr}>${inner}${ic('chev')}</a>`:`<button class="sm-st" ${attr}>${inner}${ic('chev')}</button>`}
function renderSettings(b){const silent=localStorage.getItem('sm-silent')==='1',p=PC[me]||{};
 b.innerHTML=`<div class="sm-me">${av(me)}<div><b>${esc(p.full_name||'Suhas Net Member')}</b><span class="p">${esc(p.headline||p.position||'Suhas Messenger')}</span></div></div>
 <div class="sm-grp"><h3>Notifications &amp; calls</h3>
  ${setRow('phone','Call settings','Alert style, ringtone, volume, vibration, lock screen and more.','id="sm-call-settings"')}
  ${setRow('bell','Enable notifications','Get message and call alerts in the background.','id="sm-enable-notifications"')}
  ${setRow('mic','Call permissions','Allow microphone, camera and notifications.','id="sm-perm"')}
 </div>
 <div class="sm-grp"><h3>Chats</h3>
  ${setRow('eye','Show hidden chats','Restore chats you hid on this device.','id="sm-restore-hidden"')}
 </div>
 <div class="sm-grp"><h3>Account</h3>
  ${setRow('shield','Privacy &amp; security','Manage account privacy in Suhas Net settings.','href="social-legacy.html#/settings"','a')}
  ${setRow('home','Suhas Net','Open your professional network.','href="social-legacy.html#/home"','a')}
  ${setRow('info','Privacy Policy','','href="privacy-policy.html"','a')}
 </div>
 <div class="sm-foot">SUHAS MESSENGER · One account, one conversation history across Suhas Net</div>`;
 const g=id=>b.querySelector(id);
 g('#sm-call-settings').addEventListener('click',()=>openCallSettings());
 g('#sm-enable-notifications').addEventListener('click',async()=>{try{await enablePushNotifications()}catch(e){toast(e.message||'Could not enable notifications.',true)}});
 g('#sm-perm').addEventListener('click',()=>showCallPermissions());
 g('#sm-restore-hidden').addEventListener('click',()=>{localStorage.removeItem('sm-hidden');refreshList();toast('Hidden chats restored')})}
// ---------------- call settings ----------------
function injectCallSettingsCss(){if(document.getElementById('sm-cs-css'))return;const s=document.createElement('style');s.id='sm-cs-css';s.textContent=`
.sm-cs,.sm-cs *,.sm-cs *::before,.sm-cs *::after{box-sizing:border-box}.sm-cs svg.ic{width:18px;height:18px;flex:none;color:#9aa0a6;display:block}.sm-cs .rw{min-width:0}.sm-cs .rw .tx{overflow-wrap:anywhere}
.sm-cs{position:fixed;inset:0;z-index:99990;background:#eef1f5;display:flex;flex-direction:column;overflow:hidden;font:15px/1.4 Inter,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#050505}
.sm-cs-hd{display:flex;align-items:center;gap:10px;padding:max(env(safe-area-inset-top,0px),34px) 14px 10px;background:#fff;border-bottom:1px solid #e4e6eb;flex:none;box-shadow:0 1px 3px #0000000d}
.sm-cs-hd b{font-size:18px;font-weight:700}.sm-cs-hd button{border:0;background:#f0f2f5;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;color:#050505;flex:none;padding:0}.sm-cs-hd button svg.ic{color:#050505;width:20px;height:20px}
.sm-cs-hd .ic{width:20px;height:20px}
.sm-cs-bd{flex:1;overflow-y:auto;overflow-x:hidden;padding:6px 12px calc(env(safe-area-inset-bottom,0px) + 56px);-webkit-overflow-scrolling:touch}
.sm-cs h3{margin:18px 6px 8px;font-size:12.5px;letter-spacing:.06em;text-transform:uppercase;color:#65676b;font-weight:700}
.sm-cs .grp{background:#fff;border:1px solid #e4e6eb;border-radius:14px;overflow:hidden}
.sm-cs .rw{display:flex;align-items:center;gap:12px;padding:13px 14px;border-bottom:1px solid #f0f2f5;width:100%;margin:0;text-align:left;border-left:0;border-right:0;border-top:0;background:#fff;font:inherit;color:inherit}
.sm-cs .rw:last-child{border-bottom:0}.sm-cs .rw .tx{flex:1;min-width:0}.sm-cs .rw .tx b{display:block;font-weight:600;font-size:15px}.sm-cs .rw .tx small{display:block;color:#65676b;font-size:12.5px;line-height:1.35}
.sm-cs .rd{width:22px;height:22px;border-radius:50%;border:2px solid #b0b3b8;flex:none;display:grid;place-items:center}.sm-cs .rw.on .rd{border-color:#0084ff}.sm-cs .rw.on .rd::after{content:"";width:11px;height:11px;border-radius:50%;background:#0084ff}
.sm-cs .sl{padding:10px 16px 14px;background:#fff;border-bottom:1px solid #f0f2f5}.sm-cs .sl:last-child{border-bottom:0}
.sm-cs .sl .top{display:flex;justify-content:space-between;font-weight:600;margin-bottom:6px}.sm-cs .sl .top span{color:#0084ff;font-weight:700}
.sm-cs input[type=range]{width:100%;accent-color:#0084ff}
.sm-cs .chips{display:flex;flex-wrap:wrap;gap:8px;padding:12px 16px;background:#fff}
.sm-cs .chips button{border:1px solid #d0d3d8;background:#fff;border-radius:18px;padding:7px 14px;font:inherit;font-weight:600;font-size:14px;color:#050505}
.sm-cs .chips button.on{background:#e7f3ff;border-color:#0084ff;color:#0a6cff}
.sm-cs .sw{position:relative;width:46px;height:26px;flex:none}.sm-cs .sw input{opacity:0;position:absolute;inset:0;width:100%;height:100%;margin:0;z-index:2}
.sm-cs .sw i{position:absolute;inset:0;border-radius:13px;background:#c4c7cc;transition:.15s}.sm-cs .sw i::after{content:"";position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:.15s;box-shadow:0 1px 2px #0003}
.sm-cs .sw input:checked+i{background:#0084ff}.sm-cs .sw input:checked+i::after{left:23px}
.sm-cs .st{font-size:12.5px;font-weight:700;padding:3px 10px;border-radius:12px;flex:none}.sm-cs .st.ok{background:#e3f6e8;color:#1c7c36}.sm-cs .st.fix{background:#fde8ec;color:#c4122f}
.sm-cs .btns{display:flex;gap:10px;padding:14px 16px;background:#fff}.sm-cs .btns button{flex:1;border:0;border-radius:10px;padding:12px;font:inherit;font-weight:700}
.sm-cs .btns .pri{background:#0084ff;color:#fff}.sm-cs .btns .sec{background:#e4e6eb;color:#050505}.sm-cs .btns .dng{background:#fde8ec;color:#c4122f}
.sm-cs .upd{margin:8px 0 4px;padding:14px;border-radius:14px;background:#fff4e5;border:1px solid #ffd8a8;color:#7a4300;display:flex;flex-direction:column;gap:6px}.sm-cs .upd b{font-size:15px}.sm-cs .upd span{font-size:13px;line-height:1.4}.sm-cs .upd a{align-self:flex-start;margin-top:4px;background:#0a66c2;color:#fff;text-decoration:none;font-weight:700;padding:9px 14px;border-radius:10px;font-size:14px}
.sm-cs .note{padding:10px 16px;color:#65676b;font-size:12.5px}
@media (prefers-color-scheme:dark){.sm-cs-hd button svg.ic{color:#e4e6eb}.sm-cs{background:#18191a;color:#e4e6eb}.sm-cs-hd,.sm-cs .grp,.sm-cs .rw,.sm-cs .sl,.sm-cs .chips,.sm-cs .btns{background:#242526;border-color:#3a3b3c}.sm-cs-hd button{background:#3a3b3c;color:#e4e6eb}.sm-cs .chips button{background:#242526;color:#e4e6eb;border-color:#4e4f50}.sm-cs .rw .tx small,.sm-cs h3,.sm-cs .note{color:#b0b3b8}.sm-cs .btns .sec{background:#3a3b3c;color:#e4e6eb}}
`;document.head.appendChild(s)}
function openCallSettings(){
 injectCallSettingsCss();const N=window.SuhasNative;
 const native=!!(N&&typeof N.getCallSettings==='function');
 let cfg={alert_mode:'ring_vibrate',volume:-1,gradual:false,ring_first_secs:10,vib_pattern:'classic',vib_strength:100,ring_secs:45,follow_silent:true,wake_screen:true,msg_sound:true,msg_vibrate:true,ringtone_name:'Default device ringtone'};
 let health={};
 const load=()=>{if(!native)return;try{cfg=Object.assign(cfg,JSON.parse(N.getCallSettings()))}catch(e){}try{health=JSON.parse(N.getCallHealth())}catch(e){health={}}};
 const set=(k,v)=>{cfg[k]=v;if(native){try{if(!N.setCallSetting(k,String(v)))toast('Could not save this setting.',true)}catch(e){toast('Could not save this setting.',true)}}};
 const old=document.getElementById('sm-cs');if(old)old.remove();
 const d=document.createElement('div');d.id='sm-cs';d.className='sm-cs';document.body.appendChild(d);
 const modes=[['ring','Only ringtone','Plays the ringtone. No vibration.'],['ring_vibrate','Ringtone + vibration','Plays the ringtone and vibrates together.'],['vibrate','Only vibration','Vibrates silently. No ringtone.'],['ring_then_vibrate','First ringtone, then vibration','Rings first, then keeps vibrating quietly.']];
 const pats=[['classic','Classic'],['short','Short pulses'],['long','Long'],['heartbeat','Heartbeat'],['pulse','Fast pulse']];
 const VP={classic:[0,800,600,800,600,1200,900],short:[0,300,250,300,250,300,900],long:[0,1500,700],heartbeat:[0,120,140,120,900],pulse:[0,500,200,500,200,500,200,500,1200]};
 const swRow=(id,t,sub,on)=>`<label class="rw"><span class="tx"><b>${t}</b><small>${sub}</small></span><span class="sw"><input id="${id}" type="checkbox" ${on?'checked':''}><i></i></span></label>`;
 const hRow=(k,t,sub)=>{const ok=health[k]!==false;return`<button class="rw" data-fix="${k}"><span class="tx"><b>${t}</b><small>${sub}</small></span><span class="st ${ok?'ok':'fix'}">${ok?'Good':'Fix'}</span></button>`};
 function render(){const _sc=d.querySelector('.sm-cs-bd'),_st=_sc?_sc.scrollTop:0;load();const m=cfg.alert_mode,ringy=m!=='vibrate',vibey=m!=='ring';
  const vol=cfg.volume<0?100:cfg.volume;
  d.innerHTML=`<div class="sm-cs-hd"><button data-x aria-label="Back">${ic('back')}</button><b>Call settings</b></div><div class="sm-cs-bd">
  ${native?'':'<div class="upd"><b>Update needed</b><span>This version of the app cannot save call alerts, test them or open phone settings. Install the latest Suhas Messenger to use these controls.</span><a href="/suhasmess/download/">Get the latest app</a></div>'}
  <h3>Incoming call alert</h3><div class="grp">${modes.map(([v,t,s])=>`<button class="rw ${m===v?'on':''}" data-mode="${v}"><span class="rd"></span><span class="tx"><b>${t}</b><small>${s}</small></span></button>`).join('')}
   ${m==='ring_then_vibrate'?`<div class="sl"><div class="top">Ring for first<span id="v-rf">${cfg.ring_first_secs} sec</span></div><input id="s-rf" type="range" min="3" max="30" step="1" value="${cfg.ring_first_secs}"></div>`:''}</div>
  ${ringy?`<h3>Ringtone</h3><div class="grp">
   <button class="rw" id="b-tone"><span class="tx"><b>Caller ringtone</b><small>${esc(cfg.ringtone_name||'Default device ringtone')}</small></span>${ic('chev')}</button>
   <div class="sl"><div class="top">Ringtone volume<span id="v-vol">${cfg.volume<0?'Phone volume':vol+'%'}</span></div><input id="s-vol" type="range" min="5" max="100" step="5" value="${vol}" ${cfg.volume<0?'disabled':''}></div>
   ${swRow('c-sysvol','Use phone ringtone volume','Follow the volume set with your phone volume keys.',cfg.volume<0)}
   ${swRow('c-grad','Increase volume gradually','Starts quietly and gets louder while ringing.',cfg.gradual)}</div>`:''}
  ${vibey?`<h3>Vibration</h3><div class="grp"><div class="chips">${pats.map(([v,t])=>`<button data-vp="${v}" class="${cfg.vib_pattern===v?'on':''}">${t}</button>`).join('')}</div>
   <div class="sl"><div class="top">Vibration strength<span id="v-vs">${cfg.vib_strength}%</span></div><input id="s-vs" type="range" min="20" max="100" step="10" value="${cfg.vib_strength}"></div></div>`:''}
  <h3>Ringing</h3><div class="grp"><div class="chips">${[15,30,45].map(s=>`<button data-rs="${s}" class="${cfg.ring_secs===s?'on':''}">Ring ${s} sec</button>`).join('')}</div>
   ${swRow('c-follow','Follow phone silent mode','Silent: no ring or vibration. Vibrate mode: vibration only.',cfg.follow_silent)}
   ${swRow('c-wake','Wake screen &amp; show over lock screen','Turn the screen on for incoming calls, like WhatsApp.',cfg.wake_screen)}
   ${swRow('c-inapp','Ringtone while app is open','Play the in-app ringtone when you are inside Messenger.',localStorage.getItem('sm-silent')!=='1')}</div>
  <h3>Messages</h3><div class="grp">${swRow('c-msnd','Message sound','Play a sound for new message notifications.',cfg.msg_sound)}${swRow('c-mvib','Message vibration','Vibrate for new message notifications.',cfg.msg_vibrate)}
   <button class="rw" data-sys="notifications"><span class="tx"><b>Notification settings</b><small>Open Android notification categories for Messenger.</small></span>${ic('chev')}</button></div>
  <h3>Make calls ring when screen is off</h3><div class="grp">
   ${hRow('notifications','Notifications allowed','Required to show incoming calls.')}
   ${hRow('full_screen','Full-screen call alerts','Lets calls appear over the lock screen.')}
   ${hRow('battery','Battery: unrestricted','Stops Android from delaying calls in the background.')}
   ${hRow('microphone','Microphone','Needed to talk in calls.')}${hRow('camera','Camera','Needed for video calls.')}
   <button class="rw" data-sys="app"><span class="tx"><b>App info &amp; permissions</b><small>Autostart, background activity and more.</small></span>${ic('chev')}</button>
   <button class="rw" data-sys="sound"><span class="tx"><b>Phone sound settings</b><small>Ringer, volume and Do Not Disturb.</small></span>${ic('chev')}</button></div>
  <h3>Test</h3><div class="grp"><div class="btns"><button class="pri" id="b-test">Test call alert</button><button class="sec" id="b-stop">Stop</button></div>
   <div class="btns"><button class="dng" id="b-reset">Reset to default</button></div></div>
  <div class="note">Settings are saved on this device and apply to the next incoming call.</div></div>`;
  wire();const _nb=d.querySelector('.sm-cs-bd');if(_nb&&_st)_nb.scrollTop=_st}
 function wire(){
  d.querySelector('[data-x]').onclick=()=>{try{N&&N.stopCallAlert&&N.stopCallAlert()}catch(e){}d.remove()};
  d.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{set('alert_mode',b.dataset.mode);render()});
  const rf=d.querySelector('#s-rf');if(rf){rf.oninput=()=>d.querySelector('#v-rf').textContent=rf.value+' sec';rf.onchange=()=>set('ring_first_secs',rf.value)}
  const vol=d.querySelector('#s-vol');if(vol){vol.oninput=()=>d.querySelector('#v-vol').textContent=vol.value+'%';vol.onchange=()=>set('volume',vol.value)}
  const sv=d.querySelector('#c-sysvol');if(sv)sv.onchange=()=>{set('volume',sv.checked?-1:80);render()};
  const gr=d.querySelector('#c-grad');if(gr)gr.onchange=()=>set('gradual',gr.checked);
  d.querySelectorAll('[data-vp]').forEach(b=>b.onclick=()=>{set('vib_pattern',b.dataset.vp);try{navigator.vibrate&&navigator.vibrate(VP[b.dataset.vp].slice(0,5))}catch(e){}render()});
  const vs=d.querySelector('#s-vs');if(vs){vs.oninput=()=>d.querySelector('#v-vs').textContent=vs.value+'%';vs.onchange=()=>set('vib_strength',vs.value)}
  d.querySelectorAll('[data-rs]').forEach(b=>b.onclick=()=>{set('ring_secs',b.dataset.rs);render()});
  d.querySelector('#c-follow').onchange=e=>set('follow_silent',e.target.checked);
  d.querySelector('#c-wake').onchange=e=>set('wake_screen',e.target.checked);
  d.querySelector('#c-inapp').onchange=e=>localStorage.setItem('sm-silent',e.target.checked?'0':'1');
  d.querySelector('#c-msnd').onchange=e=>set('msg_sound',e.target.checked);
  d.querySelector('#c-mvib').onchange=e=>set('msg_vibrate',e.target.checked);
  const tone=d.querySelector('#b-tone');if(tone)tone.onclick=()=>{if(native&&N.selectCallerRingtone){N.selectCallerRingtone();setTimeout(render,1500);setTimeout(render,6000)}else toast('Update the Android app to choose ringtones.',true)};
  d.querySelectorAll('[data-sys]').forEach(b=>b.onclick=()=>{if(native&&N.openSystemSetting)N.openSystemSetting(b.dataset.sys);else toast('Available in the Android app.',true)});
  d.querySelectorAll('[data-fix]').forEach(b=>b.onclick=()=>{const k=b.dataset.fix;if(!native){toast('Available in the Android app.',true);return}
   if(k==='microphone'||k==='camera'){try{if(typeof showCallPermissions==='function'){showCallPermissions();return}}catch(e){}}
   N.openSystemSetting(k==='full_screen'?'full_screen':k==='battery'?'battery':k==='notifications'?'notifications':'app');setTimeout(render,2500)});
  d.querySelector('#b-test').onclick=()=>{if(native&&N.testCallAlert){N.testCallAlert();toast('Test alert started (8 seconds)')}else toast('Update the Android app to test call alerts.',true)};
  d.querySelector('#b-stop').onclick=()=>{try{N&&N.stopCallAlert&&N.stopCallAlert()}catch(e){}};
  d.querySelector('#b-reset').onclick=()=>{if(!confirm('Reset all call settings to default?'))return;try{N&&N.resetCallSettings&&N.resetCallSettings()}catch(e){}localStorage.removeItem('sm-silent');render();toast('Call settings reset')};
 }
 document.addEventListener('visibilitychange',function f(){if(!document.getElementById('sm-cs')){document.removeEventListener('visibilitychange',f);return}if(!document.hidden)render()});
 render()}
function showCalls(){setTab('calls')}
function showSettings(){setTab('settings')}
// ---------------- mount ----------------
function openNetProfile(uid){if(!uid)return;if(window.SuhasNative&&typeof window.SuhasNative.openNetProfile==='function'){window.SuhasNative.openNetProfile(uid);return}location.href='social-legacy.html#/in/'+encodeURIComponent(uid)}
function mount(el,o){root=el;opts=Object.assign({},opts,o||{});injectCss();root.style.transform='none';root.dataset.smBaseTop=String(Math.max(0,Math.round(root.getBoundingClientRect().top)));bindChatViewport();root.classList.add('sm-app');root.classList.toggle('branded',!!opts.brand);root.classList.toggle('sm-full',!!opts.embed);root.classList.toggle('li',!!opts.embed);root.classList.toggle('web-embed',!!opts.embed&&!window.SuhasNative);root.classList.remove('chat');tab='chats';
 syncChatViewport();
 root.innerHTML=`<div class="sm-l"><div class="sm-h" id="sm-hd"></div><div class="sm-body" id="sm-bd"></div><nav class="sm-bottom" aria-label="Messenger navigation">${TABS.map(t=>`<button data-tab="${t[0]}" class="${t[0]==='chats'?'active':''}">${t[0]==='chats'?'<span class="sm-bd"></span>':''}${ic(t[2])}<small>${t[1]}</small></button>`).join('')}</nav></div><div class="sm-r">${emptyRight()}</div>`;
 renderTab();paintBadge();
 root.onclick=async e=>{const profileLink=e.target.closest('a[data-sm-profile]');if(profileLink){e.preventDefault();e.stopPropagation();openNetProfile(profileLink.dataset.smProfile);return}const pa=e.target.closest('img.sm-av[data-uid]');if(pa&&pa.dataset.uid&&!pa.closest('.sm-call')){e.stopPropagation();const u=pa.dataset.uid;if(opts.embed){location.hash='#/in/'+u}else openNetProfile(u);return}
 const t=e.target.closest('[data-conv],[data-new-chat],[data-lmenu],[data-f],[data-back],[data-call],[data-tmenu],[data-emoji],[data-attach],[data-e],[data-tab],[data-exit],[data-callp],[data-chatwith],[data-group-call]');if(!t)return;const d=t.dataset;
  if('groupCall' in d){startGroupCallPicker();return}
  if(d.callp){e.stopPropagation();try{const conv=d.conv||await findConv(d.callp);M.startCall(d.callp,d.video==='1',conv)}catch(err){toast(err.message,true)}return}
  if(d.chatwith){try{const id=await findConv(d.chatwith);await refreshList();setTab('chats');await open(id)}catch(err){toast(err.message,true)}return}
  if(d.conv)open(d.conv);
  else if(d.tab){if(d.tab==='chats'&&active&&innerWidth<=760)closeThread();setTab(d.tab)}
  else if('exit' in d){opts.exit?opts.exit():(location.href='social-legacy.html#/home')}
  else if('newChat' in d)newChat();
  else if(d.f){filter=d.f;root.querySelectorAll('[data-f]').forEach(b=>b.classList.toggle('on',b===t));renderList()}
  else if('back' in d)closeThread();
  else if(d.call){const c=convs.find(x=>x.id===active);if(c)M.startCall(c.o,d.call==='video',c.id)}
  else if('emoji' in d)$('#sm-emo',root).classList.toggle('open');
  else if(d.e){const i=$('#sm-in',root);i.value+=d.e;i.dispatchEvent(new Event('input'));i.focus()}
  else if('attach' in d)$('#sm-file',root).click();
  else if('tmenu' in d){const c=convs.find(x=>x.id===active);popMenu(t,[{l:ic('user')+'View profile',fn:()=>openNetProfile(c.o)},{l:ic('phone')+'Audio call',fn:()=>M.startCall(c.o,false,c.id)},{l:ic('video')+'Video call',fn:()=>M.startCall(c.o,true,c.id)},{l:ic('bell')+(muted(c.id)?'Unmute':'Mute')+' notifications',fn:()=>{toggleMute(c.id);toast(muted(c.id)?'Muted':'Unmuted')}},{l:ic('eye')+'Hide this chat on this device',fn:()=>{hide(c.id);closeThread();refreshList()}}])}
  else if('lmenu' in d)popMenu(t,[{l:ic('edit')+'New message',fn:newChat},{l:ic('phone')+'Call settings',fn:openCallSettings},{l:ic('mic')+'Call permissions',fn:showCallPermissions},{l:ic('bell')+'Enable notifications &amp; ringtone',fn:askNotify},{l:ic('eye')+'Show hidden chats',fn:()=>{localStorage.removeItem('sm-hidden');refreshList()}},{l:ic('gear')+'Settings &amp; privacy',fn:showSettings},{l:ic('phone')+'Audio / video calls',fn:showCalls},{l:ic('home')+'Suhas Net',href:'social-legacy.html#/home'},{l:ic('user')+'Log out',fn:async()=>{if(window.SuhasNative&&typeof window.SuhasNative.logout==='function'){window.SuhasNative.logout();return}const r=await sb.auth.signOut();if(r.error){toast(r.error.message,true);return}location.replace('login.html')}}])};
 const ld=async()=>{await loadConvs();renderTab();let mic='prompt',pushReady=false;try{if(navigator.permissions&&navigator.permissions.query)mic=(await navigator.permissions.query({name:'microphone'})).state}catch(e){}try{if('serviceWorker' in navigator&&'PushManager' in window){const reg=await navigator.serviceWorker.getRegistration('/');pushReady=!!(reg&&await reg.pushManager.getSubscription())}}catch(e){}if(!IN_APP&&!opts.embed&&(!('Notification' in window)||Notification.permission!=='granted'||mic!=='granted'||!pushReady))await showCallPermissions()};
 return ld()}
const hidSet=()=>{try{return JSON.parse(localStorage.getItem('sm-hidden')||'[]')}catch(e){return[]}};
const hidden=id=>hidSet().includes(id);const hide=id=>{try{localStorage.setItem('sm-hidden',JSON.stringify([...new Set([...hidSet(),id])]))}catch(e){}};
const muteSet=()=>{try{return JSON.parse(localStorage.getItem('sm-muted')||'[]')}catch(e){return[]}};
const muted=id=>muteSet().includes(id);const toggleMute=id=>{const s=new Set(muteSet());s.has(id)?s.delete(id):s.add(id);try{localStorage.setItem('sm-muted',JSON.stringify([...s]))}catch(e){}};
function base64UrlBytes(value){const pad='='.repeat((4-value.length%4)%4),raw=atob((value+pad).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(raw,c=>c.charCodeAt(0))}
async function enablePushNotifications(){
 // Installed Android app uses native Firebase Messaging, not browser Web Push.
 if(window.SuhasNative){
  const ready=typeof window.SuhasNativePushReady==='function' && await window.SuhasNativePushReady();
  if(ready){toast('Native background call alerts are enabled on this device.');return;}
  throw new Error('Native call alerts are not registered yet. Check your internet connection and reopen SUHAS Messenger.');
 }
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
 presenceCh=sb.channel('sm-presence',{config:{presence:{key:me}}}).on('presence',{event:'sync'},()=>{online=new Set(Object.keys(presenceCh.presenceState()));if(root&&document.body.contains(root)){renderList();if(tab==='people'||tab==='calls')renderTab();const c=convs.find(x=>x.id===active);const st=$('#sm-st',root);if(c&&st){const on=online.has(c.o);st.classList.toggle('on',on);if(on)st.textContent='Active now'}}}).subscribe(s=>{if(s==='SUBSCRIBED')presenceCh.track({at:Date.now()})});
 sb.channel('sm-inbox-'+me).on('postgres_changes',{event:'INSERT',schema:'public',table:'suhas_messages'},async p=>{const m=p.new;if(!m||m.sender_id===me)return;await profs([m.sender_id]);
   if(root&&document.body.contains(root))refreshList();
   if(muted(m.conversation_id)||document.hasFocus()&&active===m.conversation_id)return;
   if('Notification' in window&&Notification.permission==='granted'&&document.hidden){try{new Notification(nm(m.sender_id),{body:mediaKind(m.body)?'Sent an attachment':m.body,icon:photo(m.sender_id)})}catch(e){}}
   if(!document.hidden&&!(root&&document.body.contains(root)))toast('💬 '+nm(m.sender_id)+': '+(mediaKind(m.body)?'Sent an attachment':(m.body||'').slice(0,60)))}).subscribe();
 prewarmIce();
 await initCalls();await initGroupCalls();loadConvs();if(pendingIncomingCallIntent){const id=pendingIncomingCallIntent;pendingIncomingCallIntent=null;await resumePendingCall(id)}else await resumePendingCall();startCallWatch()};
M.mount=mount;M.open=open;
M.findConv=async function(uid){const id=await findConv(uid);try{localStorage.setItem('sm-hidden',JSON.stringify(hidSet().filter(x=>x!==id)))}catch(e){}return id};
M.popMenu=popMenu;M.modal=modal;M.closeModal=closeModal;
M.refresh=refreshList;M.isOnline=id=>online.has(id);
// ================= CALLS (WebRTC, signalling over Supabase Realtime broadcast + DB invites) =================
let call=null,inCh=null,dbCh=null,outCh={},ring=null,icePromise=null,iceCache=null,iceAt=0,watchT=null,pendingIncomingCallIntent=null,groupCall=null,groupInCh=null,groupOutCh={};
const seen=new Set();
const IN_APP=/\bwv\b|SuhasGroupApp/i.test(navigator.userAgent||'');
const MESSENGER_NATIVE=/SuhasMessengerNative/i.test(navigator.userAgent||'');
const STUN=[{urls:['stun:stun.cloudflare.com:3478','stun:stun.l.google.com:19302']}];
const OPEN_RELAY=[{urls:['turn:openrelay.metered.ca:80','turn:openrelay.metered.ca:443','turn:openrelay.metered.ca:443?transport=tcp','turns:openrelay.metered.ca:443?transport=tcp'],username:'openrelayproject',credential:'openrelayproject'}];
async function fetchIce(){const cfg=window.SUHAS_CONFIG||{};let relay=[];
 try{
  const r=await Promise.race([sb.functions.invoke('suhas-turn-credentials'),new Promise((_,j)=>setTimeout(()=>j(new Error('TURN credential request timed out')),8000))]);
  if(r&&r.error)throw r.error;
  const sv=r&&r.data&&r.data.iceServers;
  if(Array.isArray(sv))relay=sv.filter(x=>x&&Array.isArray(x.urls)&&x.urls.length);
  if(!relay.length)throw new Error('Supabase did not return usable TURN servers.');
 }catch(e){
  if(cfg.TURN_URL)relay=[{urls:String(cfg.TURN_URL).split(','),username:cfg.TURN_USERNAME,credential:cfg.TURN_CREDENTIAL}];
  else throw new Error('Secure call relay is unavailable. Check the SUHAS Messenger TURN configuration and try again.');
 }
 if(!relay.length)throw new Error('No secure call relay server is configured.');
 return{iceServers:STUN.concat(relay)}}
// Fetch relay credentials once in the background and reuse them for their short validity period.
function prewarmIce(force){if(!sb)return Promise.resolve(null);if(!force&&icePromise&&Date.now()-iceAt<3*3600*1000)return icePromise;iceAt=Date.now();icePromise=fetchIce().then(v=>{iceCache=v;return v}).catch(e=>{console.warn('SUHAS call relay setup failed:',e&&e.message?e.message:e);iceAt=0;icePromise=null;iceCache=null;return null});return icePromise}
async function ice(){if(iceCache&&Date.now()-iceAt<3*3600*1000)return iceCache;const r=await prewarmIce();if(!r)throw new Error('Secure call relay credentials could not be loaded. Please check your connection and try again.');return r}
function chOut(uid){if(!uid||!sb)throw new Error('Call signaling is not ready. Please sign in again.');if(outCh[uid])return outCh[uid];const ch=sb.channel('sm-call-'+uid,{config:{broadcast:{self:false}}});const entry={ch,ready:new Promise(resolve=>{let done=false;const finish=ok=>{if(done)return;done=true;clearTimeout(timer);resolve(ok)};const timer=setTimeout(()=>finish(false),10000);ch.subscribe(state=>{if(state==='SUBSCRIBED')finish(true);else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(state))finish(false)})})};outCh[uid]=entry;entry.ready.then(ok=>{if(!ok&&outCh[uid]===entry){delete outCh[uid];try{sb.removeChannel(ch)}catch(e){}}});return entry}
async function signal(uid,ev,payload){try{const o=chOut(uid);if(!await o.ready){console.warn('Call signaling channel did not connect:',ev);return false}const status=await o.ch.send({type:'broadcast',event:ev,payload:Object.assign({from:me},payload||{})});if(status!=='ok'){console.warn('Call signaling was not delivered:',ev,status);return false}return true}catch(e){console.warn('Call signaling failed:',ev,e&&e.message?e.message:e);return false}}
async function initCalls(){inCh=sb.channel('sm-call-'+me,{config:{broadcast:{self:false}}});
 ['invite','accept','reject','busy','end','offer','answer','ice','ringing'].forEach(ev=>inCh.on('broadcast',{event:ev},({payload})=>onSignal(ev,payload||{}).catch(e=>console.warn('call signal',ev,e))));
 await new Promise(resolve=>{let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);resolve()};const timer=setTimeout(finish,6000);inCh.subscribe(state=>{if(state==='SUBSCRIBED'||state==='CHANNEL_ERROR'||state==='TIMED_OUT')finish()})});
 // Reliable second path: the invite row itself is delivered through Postgres changes.
 try{dbCh=sb.channel('sm-invites-'+me)
  .on('postgres_changes',{event:'INSERT',schema:'public',table:'suhas_call_invites',filter:'recipient_id=eq.'+me},({new:r})=>{if(!r||r.status!=='ringing'||Date.now()-new Date(r.created_at)>(MESSENGER_NATIVE?24*60*60*1000:60000))return;onSignal('invite',{from:r.caller_id,callId:r.call_id,video:!!r.is_video,conv:r.conversation_id}).catch(()=>{})})
  .on('postgres_changes',{event:'UPDATE',schema:'public',table:'suhas_call_invites',filter:'recipient_id=eq.'+me},({new:r})=>{if(call&&r&&r.call_id===call.id&&call.state==='ringing-in'&&['cancelled','expired','completed'].includes(r.status)){toast('Missed call from '+nm(call.peer));cleanup()}})
  .on('postgres_changes',{event:'UPDATE',schema:'public',table:'suhas_call_invites',filter:'caller_id=eq.'+me},({new:r})=>{if(call&&call.outgoing&&r&&r.call_id===call.id&&call.state==='ringing-out'&&(r.status==='rejected'||r.status==='busy'))onSignal(r.status==='busy'?'busy':'reject',{from:call.peer,callId:call.id}).catch(()=>{})})
  .subscribe()}catch(e){console.warn('call invite realtime',e)}}
function startCallWatch(){if(watchT)return;watchT=setInterval(()=>{if(!call&&!document.hidden&&sb&&me)resumePendingCall()},6000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!call&&sb&&me)resumePendingCall()});window.addEventListener('online',()=>{if(!call&&sb&&me)resumePendingCall()})}
function tone(on,kind){const bridge=window.SuhasNative;
 if(!on){try{if(bridge&&bridge.stopRingbackTone)bridge.stopRingbackTone();if(call&&!call.outgoing&&bridge&&bridge.stopCallAlert)bridge.stopCallAlert()}catch(e){}if(ring){if(ring.t)clearInterval(ring.t);if(ring.c)try{ring.c.close()}catch(e){}ring=null}if(navigator.vibrate)navigator.vibrate(0);return}
 if(ring)return;
 if(kind==='outgoing'&&localStorage.getItem('sm-silent')==='1')return;
 if(kind==='outgoing'&&bridge&&typeof bridge.startRingbackTone==='function'){try{bridge.startRingbackTone();ring={native:true};return}catch(e){}}
 if(kind!=='outgoing'&&call&&!call.outgoing&&bridge&&typeof bridge.startIncomingCallAlert==='function'){
  try{bridge.startIncomingCallAlert(call.id,call.peer,nm(call.peer),call.video?'video':'audio');ring={nativeIncoming:true};return}catch(e){console.warn('Native incoming ringtone failed:',e)}
 }
 try{const c=new (window.AudioContext||window.webkitAudioContext)();const beep=()=>{if(c.state==='suspended')return;const g=c.createGain();g.connect(c.destination);const t=c.currentTime;g.gain.setValueAtTime(.001,t);[440,480].forEach(freq=>{const o=c.createOscillator();o.type='sine';o.frequency.value=freq;o.connect(g);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.18,t+.04);g.gain.setValueAtTime(.18,t+1.9);g.gain.exponentialRampToValueAtTime(.001,t+2.0);o.start(t);o.stop(t+2.02)})};ring={c,t:setInterval(()=>{beep();if(kind!=='outgoing'&&navigator.vibrate)navigator.vibrate([500,250,500])},6000)};c.resume().then(beep).catch(()=>{})}catch(e){}}
document.addEventListener('pointerdown',()=>{if(ring&&ring.c&&ring.c.state==='suspended')ring.c.resume().catch(()=>{})},{passive:true});
function fmt(s){return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
function callUi(){let d=document.getElementById('sm-call');if(d)d.remove();d=document.createElement('div');d.id='sm-call';d.className='sm-call';document.body.appendChild(d);return d}
const cbtn=(act,icon,label,cls)=>`<button class="cb2 ${cls||''}" data-act="${act}" aria-label="${label}"><span class="ci">${ic(icon)}</span><small>${label}</small></button>`;
function drawCall(){const d=document.getElementById('sm-call');if(!d||!call)return;const c=call,vid=c.video;
 const incoming=c.state==='ringing-in',outgoing=c.outgoing&&c.state==='ringing-out';
 const status=outgoing?(c.ringing?'Ringing…':'Calling…'):incoming?(MESSENGER_NATIVE?(vid?'Video Call':'Audio Call'):(vid?'Incoming video call':'Incoming audio call')):c.state==='connecting'?'Connecting…':fmt(c.secs||0);
 d.className='sm-call '+(vid?'vid':'aud')+(c.state==='live'?' live':'')+(incoming||outgoing||c.state==='connecting'?' ringing':'');
 const ctl=incoming?`<div class="ctl incoming">${cbtn('decline','phone','Decline','dec')}${cbtn('accept',vid?'video':'phone','Accept','acc')}</div>`:MESSENGER_NATIVE?`<div class="ctl">${cbtn('mute',c.muted?'micoff':'mic',c.muted?'Unmute':'Mute',c.muted?'off':'')}${cbtn('speaker',c.speaker?'speaker':'speakeroff','Loud Speaker',c.speaker?'on':'off')}${vid?cbtn('cam',c.camOff?'videooff':'video',c.camOff?'Camera on':'Camera off',c.camOff?'off':'')+cbtn('flip','flip','Flip'):''}${cbtn('reject','phone','Reject','end')}</div>`:`<div class="ctl">${cbtn('mute',c.muted?'micoff':'mic',c.muted?'Unmute':'Mute',c.muted?'off':'')}${vid?cbtn('cam',c.camOff?'videooff':'video',c.camOff?'Camera on':'Camera off',c.camOff?'off':'')+cbtn('flip','flip','Flip'):''}${cbtn('end','phone','End','end')}</div>`;
 d.innerHTML=`<div class="bgimg" style="background-image:url('${esc(photo(c.peer))}')"></div>${vid?'<video class="rv" autoplay playsinline></video><video class="lv" autoplay playsinline muted></video>':'<audio class="ra" autoplay playsinline></audio>'}<div class="who">${vid&&c.state==='live'?'':`<div class="pv"><i></i><i></i><i></i><img src="${esc(photo(c.peer))}" alt="" onerror="this.src='${DEF}'"></div>`}${MESSENGER_NATIVE?`<div class="call-kind">${incoming?'Incoming Call':outgoing?'Outgoing Call':''}</div>`:''}<h2>${esc(nm(c.peer))}</h2><div class="s" id="sm-cs">${status}</div></div>${ctl}`;
 const rv=d.querySelector('video.rv'),lv=d.querySelector('video.lv'),ra=d.querySelector('audio.ra');
 if(c.remote){if(rv){rv.srcObject=c.remote;rv.play&&rv.play().catch(()=>{})}if(ra){ra.srcObject=c.remote;ra.play&&ra.play().catch(()=>{})}}if(c.local&&lv){lv.srcObject=c.local;lv.play&&lv.play().catch(()=>{})}
 d.onclick=e=>{const el=d.querySelector('audio.ra,video.rv');if(el&&el.paused)el.play&&el.play().catch(()=>{});const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;if(a==='accept')acceptCall();else if(a==='decline')endCall('reject');else if(a==='end'||a==='reject')endCall('end');else if(a==='mute'){c.muted=!c.muted;c.local&&c.local.getAudioTracks().forEach(t=>t.enabled=!c.muted);drawCall()}else if(a==='speaker'){c.speaker=!c.speaker;try{if(window.SuhasNative&&window.SuhasNative.setCallSpeakerphone)window.SuhasNative.setCallSpeakerphone(c.speaker)}catch(err){}drawCall()}else if(a==='cam'){c.camOff=!c.camOff;c.local&&c.local.getVideoTracks().forEach(t=>t.enabled=!c.camOff);drawCall()}else if(a==='flip')flipCam()}}
async function flipCam(){
 const c=call;
 if(!c||!c.local||!c.pc||!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)return;
 if(c.switchingCamera)return;
 const oldTrack=c.local.getVideoTracks()[0];
 if(!oldTrack){toast('Video camera is not active.',true);return}
 const oldFacing=c.facing==='environment'?'environment':'user';
 const nextFacing=oldFacing==='user'?'environment':'user';
 const sender=c.pc.getSenders().find(x=>x.track&&x.track.kind==='video');
 if(!sender){toast('Video connection is not ready. Try again.',true);return}
 c.switchingCamera=true;
 const oldEnabled=oldTrack.enabled;
 const oldSettings=oldTrack.getSettings?oldTrack.getSettings():{};
 try{
  // Android WebView may refuse to open the second lens while the first track is active.
  // Release the old camera before requesting the opposite-facing camera.
  c.local.removeTrack(oldTrack);
  oldTrack.stop();
  await sleepMs(350);
  let stream=null,lastError=null;
  const candidates=[
   {video:{facingMode:{exact:nextFacing},width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30}},audio:false}
  ];
  let devices=[];
  try{devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput')}catch(_){}
  const wanted=devices.find(d=>nextFacing==='environment'?/(back|rear|environment)/i.test(d.label):/(front|user|fac(e)? ?cam)/i.test(d.label));
  if(wanted)candidates.push({video:{deviceId:{exact:wanted.deviceId},width:{ideal:640},height:{ideal:480}},audio:false});
  for(const constraints of candidates){
   try{stream=await navigator.mediaDevices.getUserMedia(constraints);break}catch(e){lastError=e}
  }
  if(!stream)throw lastError||new Error('Requested camera is unavailable.');
  const nt=stream.getVideoTracks()[0];
  if(!nt)throw new Error('No video track was returned by the camera.');
  const actual=nt.getSettings?nt.getSettings():{};
  if(actual.facingMode&&actual.facingMode!==nextFacing){
   nt.stop();
   throw new Error('The phone did not open the requested '+(nextFacing==='environment'?'back':'front')+' camera.');
  }
  nt.enabled=oldEnabled;
  await sender.replaceTrack(nt);
  c.local.addTrack(nt);
  liveStreams.add(stream);
  c.facing=nextFacing;
  drawCall();
 }catch(e){
  // Restore the previous lens if switching failed, so the caller is not left without video.
  try{
   const restore={video:oldSettings.deviceId?{deviceId:{exact:oldSettings.deviceId}}:{facingMode:{exact:oldFacing}},audio:false};
   const restored=await navigator.mediaDevices.getUserMedia(restore);
   const rt=restored.getVideoTracks()[0];
   if(rt){rt.enabled=oldEnabled;await sender.replaceTrack(rt);c.local.addTrack(rt);liveStreams.add(restored);c.facing=oldFacing;drawCall()}
  }catch(restoreError){console.warn('Could not restore previous camera:',restoreError)}
  const detail=e&&e.name?e.name+': '+(e.message||''):String(e||'');
  console.warn('SUHAS Messenger camera switch failed:',detail);
  toast('Could not switch camera. '+(detail||'Check camera permission and close other camera apps.'),true);
 }finally{c.switchingCamera=false}
}
function nativeCallAudioMode(enabled){
 try{const bridge=window.SuhasNative;if(!bridge)return;if(enabled&&typeof bridge.beginCallAudioMode==='function')bridge.beginCallAudioMode();if(!enabled&&typeof bridge.endCallAudioMode==='function')bridge.endCallAudioMode()}catch(e){console.warn('Native call audio mode:',e)}
}
const liveStreams=new Set();
function releaseStaleStreams(){try{liveStreams.forEach(st=>{try{st.getTracks().forEach(t=>t.stop())}catch(e){}});liveStreams.clear()}catch(e){}}
const sleepMs=ms=>new Promise(r=>setTimeout(r,ms));
async function media(video){
 if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw new Error('Calls need a secure (https) browser with microphone access.');
 // A microphone left open by an earlier failed call makes every next call fail with NotReadableError, so free it first.
 if(!call)releaseStaleStreams();
 const videoTrack=video?{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30}}:false;
 const attempts=[
  {audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:videoTrack},
  {audio:true,video:videoTrack}
 ];
 let lastError=null;
 for(let round=0;round<3;round++){
  if(round>0){if(!call)releaseStaleStreams();await sleepMs(500*round)}
  for(const constraints of attempts){
   try{
    const stream=await navigator.mediaDevices.getUserMedia(constraints);
    if(!stream.getAudioTracks().length){stream.getTracks().forEach(t=>t.stop());throw new Error('No microphone audio track was created.')}
    liveStreams.add(stream);
    nativeCallAudioMode(true);
    return stream;
   }catch(e){
    lastError=e;
    if(e&&['NotAllowedError','PermissionDeniedError','SecurityError'].includes(e.name)){round=99;break}
   }
  }
 }
 nativeCallAudioMode(false);
 const reason=[lastError&&lastError.name,lastError&&lastError.message].filter(Boolean).join(': ');
 if(lastError&&lastError.name==='NotReadableError')throw new Error('Your microphone is allowed but unavailable. Close other apps using the microphone, check the Android microphone privacy switch, then try again.'+(reason?' ['+reason+']':''));
 throw new Error((video?'Allow camera and microphone to make a video call.':'Microphone could not start. Check app permission and microphone availability.')+(reason?' ['+reason+']':''));
}
function attachRemote(c){const d=document.getElementById('sm-call');if(!d||!c.remote)return;const rv=d.querySelector('video.rv'),ra=d.querySelector('audio.ra');if(rv){rv.srcObject=c.remote;rv.play&&rv.play().catch(()=>{})}if(ra){ra.srcObject=c.remote;ra.play&&ra.play().catch(()=>{})}}
async function restartIce(c){if(!c||call!==c||!c.outgoing||!c.pc||(c.restarts||0)>=3)return;c.restarts=(c.restarts||0)+1;try{const o=await c.pc.createOffer({iceRestart:true});await c.pc.setLocalDescription(o);signal(c.peer,'offer',{callId:c.id,sdp:{type:c.pc.localDescription.type,sdp:c.pc.localDescription.sdp}})}catch(e){}}
async function mkPc(c){const config=await ice();if(call!==c)throw new Error('Call ended before connection setup.');const pc=new RTCPeerConnection(Object.assign({bundlePolicy:'max-bundle',iceCandidatePoolSize:2},config));
 pc.onicecandidate=e=>{if(e.candidate)signal(c.peer,'ice',{callId:c.id,cand:e.candidate.toJSON()})};
 pc.ontrack=e=>{let st=e.streams&&e.streams[0];if(!st){st=c.remote||new MediaStream();st.addTrack(e.track)}c.remote=st;attachRemote(c)};
 pc.onconnectionstatechange=()=>{if(!call||call!==c)return;const s=pc.connectionState;
  if(s==='connected'){clearTimeout(c.dt);if(c.state!=='live'){c.state='live';c.t0=Date.now();c.secs=0;tone(false);clearTimeout(c.to);clearTimeout(c.ct);c.tick=setInterval(()=>{c.secs=Math.floor((Date.now()-c.t0)/1000);const el=document.getElementById('sm-cs');if(el)el.textContent=fmt(c.secs)},1000);drawCall()}}
  else if(s==='disconnected'&&c.state==='live'){clearTimeout(c.dt);c.dt=setTimeout(()=>{if(call===c&&pc.connectionState!=='connected'){restartIce(c);c.dt=setTimeout(()=>{if(call===c&&pc.connectionState!=='connected'){toast('Connection lost',true);endCall('end')}},12000)}},3000)}
  else if(s==='failed'){if(c.state==='live'&&c.outgoing&&(c.restarts||0)<3){restartIce(c)}else if(c.state==='live'){clearTimeout(c.dt);c.dt=setTimeout(()=>{if(call===c&&pc.connectionState!=='connected')endCall('end')},12000)}else{toast('Could not connect the call. Network may block direct calls.',true);endCall('end')}}
  else if(s==='closed'&&c.state==='live')endCall('end')};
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
async function resumePendingCall(requestedCallId){
 if(call||!sb||!me)return;
 let query=sb.from('suhas_call_invites').select('call_id,caller_id,conversation_id,is_video,status,expires_at')
  .eq('recipient_id',me).eq('status','ringing').gt('expires_at',new Date().toISOString())
  .order('created_at',{ascending:false}).limit(1);
 const requested=requestedCallId||new URLSearchParams(location.search).get('incomingCall');
 if(requested&&/^[0-9a-f-]{36}$/i.test(requested))query=query.eq('call_id',requested);
 const {data,error}=await query.maybeSingle();
 if(error){console.warn('Could not restore incoming call:',error.message);return}
 if(data)await onSignal('invite',{from:data.caller_id,callId:data.call_id,video:!!data.is_video,conv:data.conversation_id});
 }
 // Android call intents are delivered into the existing WebView without reloading it.
 M.handleIncomingCallIntent=function(callId){if(!callId)return;if(!sb||!me){pendingIncomingCallIntent=callId;return}resumePendingCall(callId).catch(e=>console.warn('Could not open incoming call:',e))};
 M.startCall=async function(other,video,conv){
 if(call||groupCall)return toast('You are already in a call.',true);
 let c=null,local=null;
 try{
  prewarmIce();chOut(other);
  c=call={id:crypto.randomUUID(),peer:other,video,conv,outgoing:true,state:'ringing-out',local:null,remote:null,muted:false,speaker:false,camOff:false,facing:'user',q:[]};
  seen.add(c.id);callUi();drawCall();tone(true,'outgoing');
  // Show outgoing UI immediately while requesting microphone/camera.
  local=await media(video);if(call!==c){local.getTracks().forEach(t=>t.stop());nativeCallAudioMode(false);return}c.local=local;
  await profs([other]);if(call!==c)return;drawCall();
  // Ring the other phone right away; the DB row, relay setup and push run in parallel.
  const rowP=sb.from('suhas_call_invites').insert({call_id:c.id,caller_id:me,recipient_id:other,conversation_id:conv,is_video:!!video,status:'ringing',...(MESSENGER_NATIVE?{expires_at:new Date(Date.now()+24*60*60*1000).toISOString()}:{})});
  signal(other,'invite',{callId:c.id,video,conv});
  c.pcReady=mkPc(c);c.pcReady.catch(()=>{});
  const {error:rowError}=await rowP;if(rowError)throw rowError;
  sendCallPush(c.id).then(push=>{if(call===c&&!push.sent)toast('Calling… the other user has not enabled background notifications on this device.')}).catch(err=>console.warn('Background call push failed:',err));
  await c.pcReady;
  c.to=setTimeout(()=>{if(call===c&&c.state==='ringing-out'&&!MESSENGER_NATIVE)endCall('end',true)},45000);
 }catch(e){toast(e.message||'Could not start the call',true);if(c&&call===c)signal(c.peer,'end',{callId:c.id});try{local&&local.getTracks().forEach(t=>t.stop())}catch(_){}cleanup()}};
async function acceptCall(){const c=call;if(!c||c.state!=='ringing-in'||c.accepting)return;c.accepting=true;tone(false);
 try{c.local=await media(c.video);if(call!==c){try{c.local&&c.local.getTracks().forEach(t=>t.stop())}catch(_){}nativeCallAudioMode(false);return}await mkPc(c);if(call!==c){nativeCallAudioMode(false);return}updateCallStatus(c.id,'accepted');c.state='connecting';drawCall();connGuard(c);if(!await signal(c.peer,'accept',{callId:c.id}))throw new Error('The caller could not be notified that you answered. Check your connection and try again.');if(window.SuhasNative&&typeof window.SuhasNative.stopCallAlert==='function')window.SuhasNative.stopCallAlert()}
 catch(e){nativeCallAudioMode(false);if(call===c){try{c.local&&c.local.getTracks().forEach(t=>t.stop())}catch(_){}try{c.pc&&c.pc.close()}catch(_){}c.local=null;c.pc=null;c.state='ringing-in';c.accepting=false;drawCall();tone(true)}toast((e&&e.message)||'Could not answer. Check microphone/camera permission and try again.',true);return}
 if(call===c)c.accepting=false}
async function onSignal(ev,p){
 if(ev==='invite'){if(!p.callId||!p.from||p.from===me)return;if(seen.has(p.callId))return;seen.add(p.callId);if(seen.size>200)seen.delete(seen.values().next().value);
  if(call||groupCall){updateCallStatus(p.callId,'busy');signal(p.from,'busy',{callId:p.callId});return}
  prewarmIce();call={id:p.callId,peer:p.from,video:!!p.video,conv:p.conv,outgoing:false,state:'ringing-in',local:null,remote:null,muted:false,speaker:false,q:[]};const c=call;callUi();drawCall();tone(true);profs([p.from]).then(()=>{if(call===c)drawCall()}).catch(e=>console.warn('Caller profile unavailable:',e));
  signal(p.from,'ringing',{callId:p.callId});
  if('Notification' in window&&Notification.permission==='granted'&&document.hidden){try{new Notification(nm(p.from),{body:p.video?'Incoming video call':'Incoming audio call',icon:photo(p.from),requireInteraction:true})}catch(e){}}
  if(!MESSENGER_NATIVE)c.to=setTimeout(()=>{if(call===c&&c.state==='ringing-in')endCall('reject',true)},45000);return}
 if(!call||p.callId!==call.id||p.from!==call.peer)return;const c=call;
 if(ev==='ringing'){if(c.outgoing&&c.state==='ringing-out'){c.ringing=true;const el=document.getElementById('sm-cs');if(el)el.textContent='Ringing…'}return}
 if(ev==='accept'&&c.outgoing){if(c.accepted)return;c.accepted=true;clearTimeout(c.to);c.state='connecting';drawCall();connGuard(c);tone(false);try{await c.pcReady;if(call!==c)return;const o=await c.pc.createOffer();await c.pc.setLocalDescription(o);const sent=await signal(c.peer,'offer',{callId:c.id,sdp:{type:c.pc.localDescription.type,sdp:c.pc.localDescription.sdp}});if(!sent)throw new Error('The call offer could not be sent to the other phone.')}catch(e){toast(e&&e.message?e.message:'Could not establish call signaling.',true);if(call===c)endCall('end')}}
 else if(ev==='offer'&&!c.outgoing){try{if(!c.pc)throw new Error('Call connection is not ready.');await c.pc.setRemoteDescription(p.sdp);for(const i of c.q)await c.pc.addIceCandidate(i).catch(()=>{});c.q=[];const a=await c.pc.createAnswer();await c.pc.setLocalDescription(a);const sent=await signal(c.peer,'answer',{callId:c.id,sdp:{type:c.pc.localDescription.type,sdp:c.pc.localDescription.sdp}});if(!sent)throw new Error('The call answer could not be sent to the caller.')}catch(e){toast(e&&e.message?e.message:'Could not answer the call.',true);if(call===c)endCall('end')}}
 else if(ev==='answer'&&c.outgoing){if(!c.pc)return;await c.pc.setRemoteDescription(p.sdp);for(const i of c.q)await c.pc.addIceCandidate(i).catch(()=>{});c.q=[]}
 else if(ev==='ice'){if(c.pc&&c.pc.remoteDescription)await c.pc.addIceCandidate(p.cand).catch(()=>{});else c.q.push(p.cand)}
 else if(ev==='reject'||ev==='busy'){updateCallStatus(c.id,ev==='busy'?'busy':'rejected');toast(ev==='busy'?nm(c.peer)+' is on another call':'Your call was rejected',true);logCall(c,(c.video?'📹 ':'📞 ')+(ev==='busy'?'Call — user busy':'Call declined'));cleanup()}
 else if(ev==='end'){updateCallStatus(c.id,'completed');const secs=c.secs||0;if(c.outgoing)logCall(c,secs?(c.video?'📹 Video call · ':'📞 Audio call · ')+fmt(secs):(c.video?'📹 Missed video call':'📞 Missed audio call'));toast('Call ended');cleanup()}}

/* SUHAS Messenger group calling: mesh WebRTC, authenticated participant records,
   Supabase Realtime signalling. The initiator plus up to seven invitees. */
const GROUP_EVENTS=['group-invite','group-accept','group-decline','group-join','group-offer','group-answer','group-ice','group-left','group-end'];
function groupOut(uid){if(!uid||!sb)return{ready:Promise.resolve()};if(groupOutCh[uid])return groupOutCh[uid];const ch=sb.channel('sm-group-'+uid,{config:{broadcast:{self:false}}});groupOutCh[uid]={ch,ready:new Promise(resolve=>{ch.subscribe(st=>{if(st==='SUBSCRIBED'||st==='CHANNEL_ERROR'||st==='TIMED_OUT')resolve()})})};return groupOutCh[uid]}
async function groupSignal(uid,ev,payload){const o=groupOut(uid);await o.ready;try{await o.ch.send({type:'broadcast',event:ev,payload:Object.assign({from:me},payload||{})})}catch(e){console.warn('Group call signal failed',ev,e)}}
async function initGroupCalls(){
 groupInCh=sb.channel('sm-group-'+me,{config:{broadcast:{self:false}}});
 GROUP_EVENTS.forEach(ev=>groupInCh.on('broadcast',{event:ev},({payload})=>onGroupSignal(ev,payload||{}).catch(e=>console.warn('Group call event',ev,e))));
 groupInCh.subscribe();
 sb.channel('sm-group-db-'+me)
  .on('postgres_changes',{event:'INSERT',schema:'public',table:'suhas_group_call_participants',filter:'user_id=eq.'+me},({new:r})=>{if(r&&r.status==='invited')onGroupSignal('group-invite',{callId:r.call_id,from:null}).catch(()=>{})})
  .on('postgres_changes',{event:'UPDATE',schema:'public',table:'suhas_group_call_participants',filter:'user_id=eq.'+me},({new:r})=>{if(groupCall&&r&&r.call_id===groupCall.id&&r.status==='left')leaveGroupCall(false)})
  .subscribe();
}
async function groupParticipants(g){const r=await sb.from('suhas_group_call_participants').select('user_id,status,joined_at').eq('call_id',g.id);if(r.error)throw r.error;return r.data||[]}
async function groupProfile(ids){await profs(ids);return ids.map(id=>({id,name:nm(id),photo:photo(id)}))}
function groupOverlay(){let d=document.getElementById('sm-group-call');if(d)d.remove();d=document.createElement('div');d.id='sm-group-call';d.style.cssText='position:fixed;inset:0;z-index:100001;background:#07172d;color:#fff;display:flex;flex-direction:column;padding:env(safe-area-inset-top) 14px env(safe-area-inset-bottom);font-family:Inter,Arial,sans-serif';document.body.appendChild(d);return d}
function drawGroupCall(){
 const g=groupCall,d=document.getElementById('sm-group-call');if(!g||!d)return;
 const rows=[{id:me,local:true,stream:g.local},...Array.from(g.peers.entries()).map(([id,p])=>({id,stream:p.stream,status:p.status}))];
 const tiles=rows.map(p=>'<div style="position:relative;min-height:130px;border-radius:14px;overflow:hidden;background:#142b48;display:flex;align-items:center;justify-content:center;flex-direction:column">'+
 (g.video?'<video data-gvideo="'+p.id+'" autoplay playsinline '+(p.local?'muted':'')+' style="width:100%;height:100%;min-height:130px;object-fit:cover;position:absolute;inset:0"></video>':'<div style="font-size:34px;font-weight:800">'+esc((nm(p.id)||'?').slice(0,1).toUpperCase())+'</div>'+(p.local?'':'<audio data-gaudio="'+p.id+'" autoplay playsinline></audio>'))+
 '<span style="position:absolute;bottom:8px;left:8px;background:#0009;border-radius:8px;padding:4px 7px;font-size:12px">'+esc(p.id===me?'You':nm(p.id))+'</span></div>').join('');
 d.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 2px"><b style="font-size:18px">SUHAS Group Call</b><span style="font-size:12px;color:#b8c8dc">'+(g.video?'Video':'Audio')+' · '+(g.participantsCount||rows.length)+'/8</span></div>'+
 '<div id="sm-group-status" style="text-align:center;padding:8px;color:#b8c8dc">'+(g.state==='incoming'?'Incoming group call':g.state==='connecting'?'Connecting…':'Connected participants')+'</div>'+
 '<div style="flex:1;min-height:0;overflow:auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-content:center">'+tiles+'</div>'+
 '<div style="display:flex;justify-content:center;gap:12px;padding:18px 0 12px;flex-wrap:wrap">'+
 (g.state==='incoming'?'<button data-gaccept style="border:0;border-radius:24px;padding:14px 22px;background:#16a34a;color:#fff;font-weight:700">Accept</button><button data-gdecline style="border:0;border-radius:24px;padding:14px 22px;background:#dc2626;color:#fff;font-weight:700">Decline</button>':
 '<button data-gmute style="border:0;border-radius:24px;padding:14px 18px;background:'+(g.muted?'#b45309':'#24476d')+';color:#fff">'+(g.muted?'Unmute':'Mute')+'</button><button data-gspeaker style="border:0;border-radius:24px;padding:14px 18px;background:#24476d;color:#fff">Speaker</button><button data-gend style="border:0;border-radius:24px;padding:14px 22px;background:#dc2626;color:#fff;font-weight:700">'+(g.host?'<button data-gadd style="border:0;border-radius:24px;padding:14px 16px;background:#24476d;color:#fff">＋ Add people</button>':'')+'<button data-gend style="border:0;border-radius:24px;padding:14px 22px;background:#dc2626;color:#fff;font-weight:700">'+(g.host?'End call':'Leave')+'</button>')+'</div>';
 rows.forEach(p=>{if(!p.stream)return;const v=d.querySelector('[data-gvideo="'+p.id+'"]');if(v){v.srcObject=p.stream;v.play&&v.play().catch(()=>{})}const a=d.querySelector('[data-gaudio="'+p.id+'"]');if(a){a.srcObject=p.stream;a.play&&a.play().catch(()=>{})}});
}
async function startGroupCallPicker(){
 if(call||groupCall)return toast('End the current call before starting another.',true);
 let chosen=new Set(),timer;
 const d=modal('Start a group call','<p style="margin:0 0 10px;color:#63738a">Select up to 7 people. You will be the 1st participant (maximum 8).</p><div style="display:flex;gap:8px;margin-bottom:10px"><input id="sm-gq" placeholder="Search people" style="flex:1;min-width:0;padding:10px;border:1px solid #cbd5e1;border-radius:9px"><select id="sm-gvideo" style="padding:8px;border:1px solid #cbd5e1;border-radius:9px"><option value="0">Audio call</option><option value="1">Video call</option></select></div><div id="sm-gresults" style="max-height:48vh;overflow:auto"></div><div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px"><span id="sm-gcount">0 selected</span><button id="sm-gstart" style="border:0;border-radius:10px;background:#0a66c2;color:white;padding:11px 16px;font-weight:700">Start call</button></div>');
 const render=async()=>{const q=d.querySelector('#sm-gq').value;const people=await searchPeople(q);if(!document.body.contains(d))return;d.querySelector('#sm-gresults').innerHTML=people.map(p=>'<label style="display:flex;align-items:center;gap:10px;padding:9px;border-bottom:1px solid #e5e7eb"><input type="checkbox" data-guser="'+p.user_id+'" '+(chosen.has(p.user_id)?'checked':'')+'><img src="'+esc(photo(p.user_id))+'" style="width:34px;height:34px;border-radius:50%;object-fit:cover"><span style="flex:1"><b>'+esc(p.full_name||'Suhas Member')+'</b><small style="display:block;color:#64748b">'+esc(sub(p))+'</small></span></label>').join('')||'<div style="padding:18px;text-align:center;color:#64748b">No people found</div>';};
 d.querySelector('#sm-gq').oninput=()=>{clearTimeout(timer);timer=setTimeout(render,250)};
 d.querySelector('#sm-gresults').onchange=e=>{const c=e.target.closest('[data-guser]');if(!c)return;if(c.checked){if(chosen.size>=7){c.checked=false;return toast('Maximum 7 invitees plus you.',true)}chosen.add(c.dataset.guser)}else chosen.delete(c.dataset.guser);d.querySelector('#sm-gcount').textContent=chosen.size+' selected'};
 d.querySelector('#sm-gstart').onclick=async()=>{const ids=[...chosen];if(!ids.length)return toast('Select at least one person.',true);const video=d.querySelector('#sm-gvideo').value==='1';closeModal();await createGroupCall(ids,video)};
 await render();
}
async function createGroupCall(invitees,video){
 if(call||groupCall)return toast('You are already in a call.',true);
 const id=crypto.randomUUID();let g={id,host:me,video,host:true,state:'connecting',local:null,peers:new Map(),muted:false,speaker:false};
 groupCall=g;groupOverlay();drawGroupCall();
 try{
  const cr=await sb.from('suhas_group_calls').insert({id,created_by:me,is_video:video,status:'ringing'});if(cr.error)throw cr.error;
  const rows=[{call_id:id,user_id:me,status:'accepted',joined_at:new Date().toISOString()},...invitees.map(user_id=>({call_id:id,user_id,status:'invited'}))];
  const ins=await sb.from('suhas_group_call_participants').insert(rows);if(ins.error)throw ins.error;g.participantsCount=rows.length;
  g.local=await media(video);if(groupCall!==g)return;drawGroupCall();
  await groupProfile(invitees);
  invitees.forEach(uid=>groupSignal(uid,'group-invite',{callId:id,from:me,video}));
  g.state='live';drawGroupCall();toast('Group call invitations sent.');
 }catch(e){toast(e.message||'Could not create group call.',true);await sb.from('suhas_group_calls').update({status:'ended',ended_at:new Date().toISOString()}).eq('id',id);leaveGroupCall(false)}
}
async function onGroupSignal(ev,p){
 if(ev==='group-invite'){
  if(!p.callId)return;
  const chk=await sb.from('suhas_group_call_participants').select('call_id,status').eq('call_id',p.callId).eq('user_id',me).maybeSingle();
  if(chk.error||!chk.data||chk.data.status!=='invited')return;
  const callRow=await sb.from('suhas_group_calls').select('id,created_by,is_video,status').eq('id',p.callId).maybeSingle();if(callRow.error||!callRow.data||callRow.data.status==='ended')return;
  if(call||groupCall){await sb.from('suhas_group_call_participants').update({status:'declined',updated_at:new Date().toISOString()}).eq('call_id',p.callId).eq('user_id',me);groupSignal(callRow.data.created_by,'group-decline',{callId:p.callId,from:me});return}
  const g={id:p.callId,host:callRow.data.created_by,video:!!callRow.data.is_video,host:false,state:'incoming',local:null,peers:new Map(),muted:false,speaker:false};groupCall=g;await profs([g.host]);groupOverlay();drawGroupCall();try{if(window.SuhasNative&&window.SuhasNative.startIncomingCallAlert)window.SuhasNative.startIncomingCallAlert(g.id,g.host,nm(g.host),g.video?'video':'audio')}catch(e){}if(document.hidden&&'Notification'in window&&Notification.permission==='granted'){try{new Notification('Incoming SUHAS group call',{body:g.video?'Video group call':'Audio group call',icon:photo(g.host),requireInteraction:true})}catch(e){}}return;
 }
 const g=groupCall;if(!g||p.callId!==g.id||!p.from||p.from===me)return;
 if(ev==='group-accept'||ev==='group-join'){if(g.state==='incoming')return;g.participantsCount=Math.min(8,(g.participantsCount||1)+1);await ensureGroupPeer(g,p.from);drawGroupCall();return}
 if(ev==='group-offer'){const peer=g.peers.get(p.from);if(!peer)return;await peer.pc.setRemoteDescription(p.sdp);for(const c of peer.queue)await peer.pc.addIceCandidate(c).catch(()=>{});peer.queue=[];const answer=await peer.pc.createAnswer();await peer.pc.setLocalDescription(answer);groupSignal(p.from,'group-answer',{callId:g.id,sdp:peer.pc.localDescription.toJSON()});return}
 if(ev==='group-answer'){const peer=g.peers.get(p.from);if(peer&&peer.pc.signalingState==='have-local-offer'){await peer.pc.setRemoteDescription(p.sdp);for(const c of peer.queue)await peer.pc.addIceCandidate(c).catch(()=>{});peer.queue=[]}return}
 if(ev==='group-ice'){const peer=g.peers.get(p.from);if(peer&&peer.pc.remoteDescription)await peer.pc.addIceCandidate(p.candidate).catch(()=>{});else if(peer)peer.queue.push(p.candidate);return}
 if(ev==='group-left'||ev==='group-decline'){const peer=g.peers.get(p.from);if(peer){peer.pc.close();g.peers.delete(p.from)}await profs([p.from]);drawGroupCall();return}
 if(ev==='group-end'){leaveGroupCall(false);return}
}
async function addGroupParticipantsPicker(){
 const g=groupCall;if(!g||!g.host)return;
 const rows=await groupParticipants(g),used=new Set(rows.map(x=>x.user_id)),activeCount=rows.filter(x=>x.status!=='declined').length,remaining=8-activeCount;
 if(remaining<=0)return toast('This group call has reached 8 participants.',true);
 let chosen=new Set(),timer;
 const d=modal('Add people to group call','<p style="margin:0 0 10px;color:#64748b">Add up to '+remaining+' more participant(s). Total limit is 8.</p><input id="sm-gaq" placeholder="Search people" style="width:100%;box-sizing:border-box;padding:10px;border:1px solid #cbd5e1;border-radius:9px"><div id="sm-garesults" style="max-height:45vh;overflow:auto;margin-top:8px"></div><div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px"><span id="sm-gacount">0 selected</span><button id="sm-gaadd" style="border:0;border-radius:10px;background:#0a66c2;color:#fff;padding:11px 16px;font-weight:700">Invite</button></div>');
 const render=async()=>{const people=await searchPeople(d.querySelector('#sm-gaq').value);if(!document.body.contains(d))return;d.querySelector('#sm-garesults').innerHTML=people.filter(p=>!used.has(p.user_id)).map(p=>'<label style="display:flex;align-items:center;gap:10px;padding:9px;border-bottom:1px solid #e5e7eb"><input type="checkbox" data-gadduser="'+p.user_id+'"><img src="'+esc(photo(p.user_id))+'" style="width:34px;height:34px;border-radius:50%;object-fit:cover"><span>'+esc(p.full_name||'Suhas Member')+'</span></label>').join('')||'<div style="padding:16px;color:#64748b">No available people found.</div>'};
 d.querySelector('#sm-gaq').oninput=()=>{clearTimeout(timer);timer=setTimeout(render,250)};
 d.querySelector('#sm-garesults').onchange=e=>{const c=e.target.closest('[data-gadduser]');if(!c)return;if(c.checked){if(chosen.size>=remaining){c.checked=false;return toast('Only '+remaining+' places remain.',true)}chosen.add(c.dataset.gadduser)}else chosen.delete(c.dataset.gadduser);d.querySelector('#sm-gacount').textContent=chosen.size+' selected'};
 d.querySelector('#sm-gaadd').onclick=async()=>{const ids=[...chosen];if(!ids.length)return toast('Select people first.',true);const ins=await sb.from('suhas_group_call_participants').insert(ids.map(user_id=>({call_id:g.id,user_id,status:'invited'})));if(ins.error)return toast(ins.error.message,true);g.participantsCount=(g.participantsCount||activeCount)+ids.length;await profs(ids);ids.forEach(uid=>groupSignal(uid,'group-invite',{callId:g.id,from:me,video:g.video}));closeModal();drawGroupCall();toast('Group call invitations sent.')};
 await render();
}
async function acceptGroupCall(){
 const g=groupCall;if(!g||g.state!=='incoming')return;
 try{if(window.SuhasNative&&window.SuhasNative.stopCallAlert)window.SuhasNative.stopCallAlert();
  g.local=await media(g.video);if(groupCall!==g)return;
  const upd=await sb.from('suhas_group_call_participants').update({status:'accepted',joined_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('call_id',g.id).eq('user_id',me);if(upd.error)throw upd.error;
  g.state='live';await sb.from('suhas_group_calls').update({status:'active'}).eq('id',g.id);const members=await groupParticipants(g);const ids=members.filter(x=>x.status==='accepted'&&x.user_id!==me).map(x=>x.user_id);await groupProfile(ids);for(const uid of ids)await ensureGroupPeer(g,uid);
  for(const uid of ids)await groupSignal(uid,'group-join',{callId:g.id,from:me});
  groupSignal(g.host,'group-accept',{callId:g.id,from:me});drawGroupCall();
 }catch(e){toast(e.message||'Could not join group call.',true);leaveGroupCall(false)}
}
async function ensureGroupPeer(g,uid){
 if(!g||groupCall!==g||uid===me||g.peers.has(uid)||!g.local)return;
 const cfg=await ice();if(groupCall!==g)return;
 const pc=new RTCPeerConnection(Object.assign({bundlePolicy:'max-bundle',iceCandidatePoolSize:1},cfg));
 const peer={pc,queue:[],stream:new MediaStream(),status:'connecting'};g.peers.set(uid,peer);
 g.local.getTracks().forEach(t=>pc.addTrack(t,g.local));
 pc.onicecandidate=e=>{if(e.candidate)groupSignal(uid,'group-ice',{callId:g.id,candidate:e.candidate.toJSON()})};
 pc.ontrack=e=>{const stream=e.streams&&e.streams[0];if(stream)peer.stream=stream;else peer.stream.addTrack(e.track);drawGroupCall()};
 pc.onconnectionstatechange=()=>{if(!groupCall||groupCall!==g)return;if(pc.connectionState==='connected'){peer.status='connected';const st=document.getElementById('sm-group-status');if(st)st.textContent='Connected · '+(g.peers.size+1)+' participants'}else if(pc.connectionState==='failed'||pc.connectionState==='closed'){peer.status='disconnected';drawGroupCall()}};
 if(String(me).localeCompare(String(uid))<0){const offer=await pc.createOffer();await pc.setLocalDescription(offer);await groupSignal(uid,'group-offer',{callId:g.id,sdp:pc.localDescription.toJSON()})}
 drawGroupCall();
}
async function declineGroupCall(){
 const g=groupCall;if(!g)return;
 try{if(window.SuhasNative&&window.SuhasNative.stopCallAlert)window.SuhasNative.stopCallAlert()}catch(e){}
 await sb.from('suhas_group_call_participants').update({status:'declined',updated_at:new Date().toISOString()}).eq('call_id',g.id).eq('user_id',me);
 groupSignal(g.host,'group-decline',{callId:g.id,from:me});leaveGroupCall(false);
}
async function leaveGroupCall(notify){
 const g=groupCall;if(!g)return;
 try{if(window.SuhasNative&&window.SuhasNative.stopCallAlert)window.SuhasNative.stopCallAlert()}catch(e){}
 if(notify!==false){
  const rows=await groupParticipants(g);
  if(g.host){for(const p of rows)if(p.user_id!==me&&p.status==='accepted')groupSignal(p.user_id,'group-end',{callId:g.id,from:me});await sb.from('suhas_group_calls').update({status:'ended',ended_at:new Date().toISOString()}).eq('id',g.id)}
  else{for(const p of rows)if(p.user_id!==me&&p.status==='accepted')groupSignal(p.user_id,'group-left',{callId:g.id,from:me});await sb.from('suhas_group_call_participants').update({status:'left',updated_at:new Date().toISOString()}).eq('call_id',g.id).eq('user_id',me)}
 }
 if(g.local)g.local.getTracks().forEach(t=>{try{t.stop()}catch(e){}});
 g.peers.forEach(p=>{try{p.pc.close()}catch(e){}});g.peers.clear();groupCall=null;const d=document.getElementById('sm-group-call');if(d)d.remove();nativeCallAudioMode(false);
}
document.addEventListener('click',e=>{
 const d=document.getElementById('sm-group-call');if(!d||!groupCall)return;
 const b=e.target.closest('[data-gaccept],[data-gdecline],[data-gmute],[data-gspeaker],[data-gend],[data-gadd]');if(!b)return;
 if(b.hasAttribute('data-gaccept'))acceptGroupCall();
 else if(b.hasAttribute('data-gdecline'))declineGroupCall();
 else if(b.hasAttribute('data-gmute')){groupCall.muted=!groupCall.muted;groupCall.local.getAudioTracks().forEach(t=>t.enabled=!groupCall.muted);drawGroupCall()}
 else if(b.hasAttribute('data-gspeaker')){groupCall.speaker=!groupCall.speaker;try{if(window.SuhasNative&&window.SuhasNative.setCallSpeakerphone)window.SuhasNative.setCallSpeakerphone(groupCall.speaker)}catch(e){}}
 else if(b.hasAttribute('data-gadd'))addGroupParticipantsPicker();
 else if(b.hasAttribute('data-gend'))leaveGroupCall(true);
});
window.addEventListener('beforeunload',()=>{if(groupCall){try{groupCall.peers.forEach((p,uid)=>groupSignal(uid,'group-left',{callId:groupCall.id,from:me}))}catch(e){}}});

function connGuard(c){clearTimeout(c.ct);c.ct=setTimeout(()=>{if(call===c&&c.state==='connecting'){toast('Call could not connect. Check internet on both phones and try again.',true);endCall('end')}},30000)}
function endCall(kind,timeout){const c=call;if(!c)return;signal(c.peer,kind==='reject'?'reject':'end',{callId:c.id});
 updateCallStatus(c.id,timeout?'expired':kind==='reject'?'rejected':c.state==='live'?'completed':'cancelled');
 if(c.outgoing){const secs=c.secs||0;logCall(c,secs?(c.video?'📹 Video call · ':'📞 Audio call · ')+fmt(secs):timeout?(c.video?'📹 Missed video call':'📞 Missed audio call'):(c.video?'📹 Cancelled video call':'📞 Cancelled audio call'))}
 cleanup()}
function cleanup(){const c=call;tone(false);if(window.SuhasNative&&typeof window.SuhasNative.stopCallAlert==='function')window.SuhasNative.stopCallAlert();nativeCallAudioMode(false);releaseStaleStreams();if(c){seen.add(c.id);clearTimeout(c.to);clearTimeout(c.ct);clearTimeout(c.dt);clearInterval(c.tick);try{c.local&&c.local.getTracks().forEach(t=>t.stop())}catch(e){}try{c.pc&&c.pc.close()}catch(e){}}call=null;const d=document.getElementById('sm-call');if(d)d.remove();if(root&&document.body.contains(root))refreshList()}
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{
 const p=e.data;if(sb&&me&&p&&p.type==='SUHAS_CALL_INVITE'&&p.callId&&p.from)onSignal('invite',p).catch(err=>console.warn('Push invite handling failed:',err));
});
window.addEventListener('beforeunload',()=>{if(call)try{signal(call.peer,'end',{callId:call.id});updateCallStatus(call.id,call.outgoing?'cancelled':'completed')}catch(e){}});
})();
