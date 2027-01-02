/* SUHAS GROUP home: 3D robotics world, 3D app launcher and colourful bottom navigation.
   Adds to main-menu.html without removing anything. The same page is what the Android app shows. */
(function () {
  'use strict';
  var V = '20270102a';
  var APPS = [
    { k: 'net', t: 'Suhas Net', sub: 'Social network', href: '/suhasnet/download/', icon: '/assets/suhas-net-logo-192.png', emoji: '🌐', color: '#1769e0' },
    { k: 'msg', t: 'Messenger', sub: 'Chat and calls', href: '/suhasmess/download/', icon: '/file_000000002e8082079dbd6e8c784417b5.png', emoji: '💬', color: '#7c3aed' },
    { k: 'jobs', t: 'Find Jobs', sub: 'Careers', href: '/jobs.html', emoji: '💼', color: '#0f766e' },
    { k: 'ai', t: 'Suhas AI', sub: 'Assistant', href: '/suhasai/download/', icon: '/assets/logo.png', emoji: '✨', color: '#0891b2' },
    { k: 'aitech', t: 'AI Tech', sub: 'AI company', href: '/suhasaitech/download/', emoji: '🤖', color: '#4338ca' },
    { k: 'o5', t: "O5 Intl", sub: 'O5 desk', href: '/o5-desk.html', icon: '/assets/icons/o5-international-logo.svg', emoji: '🏷️', color: '#334155' },
    { k: 'quality', t: 'Quality', sub: 'AQL and CAPA', href: '/quality.html', emoji: '✅', color: '#15803d' },
    { k: 'docs', t: 'Documents', sub: 'PDF, Word, Excel', href: '/apps/suhas-group/document-studio/', emoji: '📄', color: '#b45309' },
    { k: 'social', t: 'Social', sub: 'Community', href: '/home.html', emoji: '🏠', color: '#e11d48' },
    { k: 'factory', t: 'Factories', sub: 'Directory', href: '/factories.html', emoji: '🏭', color: '#a16207' },
    { k: 'group', t: 'Companies', sub: 'Suhas Group', href: '/group.html', icon: '/assets/icon-192.png', emoji: '🏢', color: '#1d4ed8' },
    { k: 'menu', t: 'All Apps', sub: 'Main menu', href: '/app.html', emoji: '🧭', color: '#be185d' }
  ];
  window.SG_APPS = APPS;
  function css(welcome) {
    var s = document.createElement('style');
    s.textContent = (welcome ? [
      /* the old home was one fixed screen; it now scrolls so the world and apps both fit */
      'html,html body,html body.has-tabbar{position:static!important;height:auto!important;max-height:none!important;overflow-x:hidden!important;overflow-y:auto!important}',
      'body .menu-wrap{height:auto!important;max-height:none!important;overflow:hidden!important;align-items:flex-start!important;padding-top:14px!important;padding-bottom:170px!important}',
      'body .welcome-stage{height:auto!important;max-height:none!important;overflow:visible!important;gap:10px!important}',
      'body .welcome-kicker{margin-top:12px!important}body .welcome-orbit{display:none!important}body .logo-halo{width:84px!important;height:84px!important}body .logo-halo img{max-width:74px;max-height:74px}'
    ] : []).concat([
      '#sg3d{width:min(100%,720px);margin:2px auto 6px;text-align:left}',
      '#sg3d .sgw{position:relative;border-radius:26px;overflow:hidden;background:linear-gradient(#6fb4f7,#dbeeff 55%,#86bd62);border:3px solid #fff;box-shadow:0 8px 0 #b7d2ee,0 22px 38px rgba(12,52,104,.34)}',
      '#sg3d canvas{display:block;width:100%;height:420px}',
      '#sg3d .sgt{position:absolute;left:12px;top:12px;padding:8px 12px;border-radius:14px;background:rgba(255,255,255,.93);color:#10305c;font:900 12px/1.25 system-ui;letter-spacing:.08em;pointer-events:none;text-shadow:none}',
      '#sg3d .sgt small{display:block;font:600 10px system-ui;letter-spacing:0;color:#4d74a8}',
      '#sg3d .sgc{position:absolute;right:10px;top:10px;display:flex;flex-direction:column;gap:6px}',
      '#sg3d .sgc button{width:36px;height:36px;border:0;border-radius:12px;background:#fff;color:#10305c;font:800 18px system-ui;box-shadow:0 3px 0 #b7d2ee}',
      '#sg3d .sgm{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#10305c;font:800 14px system-ui;text-shadow:none}',
      '#sg3d .sga{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px 9px;padding:20px 2px 6px}',
      '#sg3d .sga a{display:flex;flex-direction:column;align-items:center;gap:7px;text-decoration:none;text-align:center}',
      '#sg3d .sgi{width:66px;height:66px;border-radius:21px;display:grid;place-items:center;font-size:31px;background:var(--c);box-shadow:inset 0 3px 6px rgba(255,255,255,.55),inset 0 -6px 9px rgba(0,0,0,.22),0 6px 0 rgba(10,35,70,.28),0 12px 18px rgba(10,35,70,.3);transition:transform .12s}',
      '#sg3d .sgi.img{background:linear-gradient(#fff,#e6eefb)}',
      '#sg3d .sgi img{width:48px;height:48px;object-fit:contain;border-radius:12px}',
      '#sg3d .sga a:active .sgi{transform:translateY(4px)}',
      '#sg3d .sga b{font:800 11.5px/1.2 system-ui;color:#10305c;background:rgba(255,255,255,.88);border-radius:999px;padding:3px 8px;text-shadow:none;white-space:nowrap}',
      /* colourful 3D bottom navigation */
      'nav.tabbar{background:linear-gradient(#fff,#e8f1ff)!important;border-top:2px solid #fff!important;box-shadow:0 -8px 22px rgba(12,52,104,.25)!important}',
      'nav.tabbar>a{--n:#1769e0;margin:2px!important;border:0!important;border-radius:16px!important;background:linear-gradient(160deg,var(--n2,#5aa2ff),var(--n))!important;color:#fff!important;box-shadow:inset 0 2px 3px rgba(255,255,255,.55),0 4px 0 var(--d,#0d3f8c),0 7px 10px rgba(10,35,70,.3)!important;text-shadow:0 1px 2px rgba(0,0,0,.35)}',
      'nav.tabbar>a *{color:#fff!important}nav.tabbar>a svg{stroke:#fff!important}',
      'nav.tabbar>a:nth-child(2){--n:#0f9f7a;--n2:#3ddcae;--d:#08664e}',
      'nav.tabbar>a:nth-child(3){--n:#475569;--n2:#94a3b8;--d:#27313f}',
      'nav.tabbar>a:nth-child(4){--n:#7c3aed;--n2:#b18cff;--d:#4c1d95}',
      'nav.tabbar>a:nth-child(5){--n:#e11d48;--n2:#ff6f91;--d:#8f0f2e}',
      'nav.tabbar>a:nth-child(6){--n:#d98a07;--n2:#ffc94a;--d:#8a5503}',
      'nav.tabbar>a:active{transform:translateY(3px)}',
      'html body.has-tabbar nav.tabbar>a.on{background:linear-gradient(160deg,#5aa2ff,#1769e0)!important;outline:3px solid #ffd75e;outline-offset:-1px}',
      'nav.tabbar>a.on:before{display:none!important}',
      'nav.tabbar>a:nth-child(6){background:linear-gradient(160deg,#ffc94a,#d98a07)!important}',
      'nav.tabbar{min-height:78px!important;padding:6px 4px calc(6px + env(safe-area-inset-bottom,0px))!important}',
      'html body nav.tabbar>a,html body nav.tabbar>button{min-height:64px!important;font-size:11.5px!important;font-weight:800!important;gap:4px!important;padding:6px 1px!important}',
      'html body nav.tabbar>*>svg{width:30px!important;height:30px!important;flex:0 0 30px!important}',
      'html body nav.tabbar>*>img,html body nav.tabbar>* .brand-icon,html body nav.tabbar>* .o5-international-icon{width:34px!important;height:34px!important;max-width:34px!important;max-height:34px!important;flex:0 0 34px!important}',
      'html body nav.tabbar>* span{font-size:11.5px!important}',
      'html body.has-tabbar{padding-bottom:96px!important}'
    ]).join('');
    document.head.appendChild(s);
  }
  function load(src) { return new Promise(function (ok, bad) { var s = document.createElement('script'); s.src = src + '?v=' + V; s.onload = ok; s.onerror = bad; document.body.appendChild(s); }); }
  function build() {
    var stage = document.querySelector('.welcome-stage');
    var grid = stage ? null : document.querySelector('.app-grid'); // Main Menu: the city sits above the app folders
    if ((!stage && !grid) || document.getElementById('sg3d')) return;
    css(!!stage);
    var el = document.createElement('section'); el.id = 'sg3d'; el.setAttribute('aria-label', 'SUHAS GROUP robotics world and apps');
    el.innerHTML = '<div class="sgw"><canvas aria-label="3D robotics city. Tap a building to open its app."></canvas><div class="sgm">Robotics World লোড হচ্ছে…</div><div class="sgt">SUHAS ROBOTICS WORLD<small>building-এ tap করে app খুলুন</small></div><div class="sgc"><button type="button" data-z=".8" aria-label="Zoom in">+</button><button type="button" data-z="1.25" aria-label="Zoom out">−</button><button type="button" data-r aria-label="Reset view">⌂</button><button type="button" data-v aria-label="Voice on or off" aria-pressed="false">🔇</button></div></div>' + (stage ? '<nav class="sga" aria-label="SUHAS apps">' +
      APPS.map(function (a) { return '<a href="' + a.href + '"><span class="sgi' + (a.icon ? ' img' : '') + '" style="--c:linear-gradient(160deg,' + a.color + 'cc,' + a.color + ')">' + (a.icon ? '<img src="' + a.icon + '" alt="" loading="lazy">' : a.emoji) + '</span><b>' + a.t + '</b></a>'; }).join('') + '</nav>' : '');
    if (stage) stage.insertBefore(el, stage.querySelector('.welcome-divider'));
    else {
      var oldWorld = document.getElementById('suhas-open-world'), at = oldWorld || grid.parentElement;
      at.parentElement.insertBefore(el, at); el.style.margin = '6px auto 14px'; el.style.padding = '0 10px';
      if (oldWorld) oldWorld.style.display = 'none'; // the earlier Main Menu city stays in the page, replaced on screen
    }
    var old = document.getElementById('suhas-ambient-showcase'); if (old) old.style.display = 'none'; // kept in the page, replaced on screen
    var box = el.querySelector('.sgw'), canvas = el.querySelector('canvas'), msg = el.querySelector('.sgm'), world = null;
    function start() {
      msg.textContent = 'Robotics World লোড হচ্ছে…'; msg.onclick = null;
      load('/assets/home3d/home-world-data.js').then(function () { return load('/assets/home3d/home-world.js'); }).then(function () {
        world = window.SG_WORLD.start(box, canvas); msg.style.display = 'none';
      }).catch(function (e) { console.warn('SUHAS 3D world:', e); box.style.display = 'none'; }); // apps below keep working
    }
    el.querySelector('.sgc').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b || !world) return; if (b.hasAttribute('data-v')) {
      if (!world.canSpeak()) { b.textContent = '🔇'; alert('এই phone-এ voice চালু করতে SUHAS GROUP app-টি update করুন।'); return; }
      var on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '🔊' : '🔇'; world.voice(on); return;
    } if (b.dataset.z) world.zoom(+b.dataset.z); else world.reset(); });
    if (navigator.connection && navigator.connection.saveData) { msg.textContent = '▶ 3D চালু করুন (প্রায় 2 MB)'; msg.onclick = start; msg.style.cursor = 'pointer'; }
    else if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
