document.documentElement.classList.add('js');
/* Show only a clean refresh spinner while the current page is leaving. */
(function(){
 if(window.__sgRefreshScreenInstalled)return;
 window.__sgRefreshScreenInstalled=true;
 var style=document.createElement('style');
 style.textContent='html.sg-refreshing,html.sg-refreshing body{background:#f4f7fc!important}html.sg-refreshing body>*{visibility:hidden!important}html.sg-refreshing body:before{content:"";position:fixed;z-index:2147483647;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;border:3px solid #d5e2f5;border-top-color:#0866ff;border-radius:50%;animation:sg-refresh-spin .75s linear infinite;visibility:visible}@keyframes sg-refresh-spin{to{transform:rotate(360deg)}}';
 document.head.appendChild(style);
 window.addEventListener('beforeunload',function(){document.documentElement.classList.add('sg-refreshing');});
 window.addEventListener('pageshow',function(){document.documentElement.classList.remove('sg-refreshing');});
})();
document.addEventListener('DOMContentLoaded', function () {
  var toggle = document.querySelector('.menu-toggle');
  var links = document.querySelector('.nav-links');
  if (toggle && links) {
    toggle.addEventListener('click', function () { links.classList.toggle('open'); });
  }

  // scroll reveal
  var els = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12 });
    els.forEach(function (el) { io.observe(el); });
  } else {
    els.forEach(function (el) { el.classList.add('in'); });
  }

  // contact form -> mail app
  var form = document.getElementById('contact-form');
  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = document.getElementById('cf-name').value.trim();
      var email = document.getElementById('cf-email').value.trim();
      var topic = document.getElementById('cf-topic').value;
      var message = document.getElementById('cf-message').value.trim();
      var subject = encodeURIComponent('[' + topic + '] Enquiry from ' + name);
      var body = encodeURIComponent(message + '\n\nName: ' + name + '\nReply to: ' + email);
      window.location.href = 'mailto:suhasgroup.in@gmail.com?subject=' + subject + '&body=' + body;
    });
  }
});

// PWA: register service worker + install prompt
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    fetch('release.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('release metadata unavailable'); return r.json(); }).then(function (release) {
      var version = encodeURIComponent(release.version || 'current');
      return navigator.serviceWorker.register('sw.js?v=' + version, { updateViaCache: 'none' });
    }).catch(function () { /* never register an unversioned worker: it would conflict with the versioned one */ });
  });
}

/* ---------------------------------------------------------------
   SUHAS GROUP app shell: helpers, install card, mobile tab bar
   --------------------------------------------------------------- */
window.SG = window.SG || {};
SG.esc = function (s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
};
SG.store = {
  get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } },
  del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* storage blocked */ } }
};
SG.toast = function (msg, kind) {
  var t = document.getElementById('sg-toast');
  if (!t) { t = document.createElement('div'); t.id = 'sg-toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.className = 'toast ' + (kind || '');
  void t.offsetWidth; t.classList.add('show');
  clearTimeout(SG._tt); SG._tt = setTimeout(function () { t.classList.remove('show'); }, 3600);
};
SG.sheet = function (html) {
  var back = document.createElement('div'); back.className = 'sheet-back open';
  back.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
  function close() { back.remove(); document.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') close(); }
  back.addEventListener('click', function (e) { if (e.target === back) close(); });
  back.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', close); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(back);
  return { el: back.firstChild, close: close };
};
SG.jobUrl = function (code) { return new URL('job.html?code=' + encodeURIComponent(code), location.href).href; };
SG.srcClass = function (src) {
  src = String(src || 'SUHAS GROUP').toLowerCase();
  return src === 'linkedin' ? 'src-linkedin' : src === 'bdjobs' ? 'src-bdjobs' : src === 'indeed' ? 'src-indeed' : src === 'suhas group' ? 'src-suhas' : 'src-other';
};
SG.daysLeft = function (deadline) {
  if (!deadline) return null;
  var d = new Date(deadline + 'T23:59:59'); if (isNaN(d)) return null;
  return Math.ceil((d - new Date()) / 86400000);
};
SG.nextAfterLogin = function () {
  var n = null;
  try { n = sessionStorage.getItem('sg_next'); sessionStorage.removeItem('sg_next'); } catch (e) { n = null; }
  return n && /^[a-z0-9_\-]+\.html(\?[\w=&%.\-]*)?$/i.test(n) ? n : 'profile.html';
};
SG.loginThenReturn = function () {
  try { sessionStorage.setItem('sg_next', (location.pathname.split('/').pop() || 'index.html') + location.search); } catch (e) { /* ignore */ }
  location.href = 'login.html';
};

/* install card (Android/desktop prompt, iOS instructions) */
(function () {
  var deferred = null, card = null;
  function dismissed() { var t = +SG.store.get('sg_install_dismissed') || 0; return Date.now() - t < 7 * 864e5; }
  function standalone() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function hide(remember) { if (card) { card.remove(); card = null; } if (remember) SG.store.set('sg_install_dismissed', String(Date.now())); }
  function show(kind) {
    if (card || dismissed() || standalone() || !document.body || !document.documentElement.classList.contains('suhas-authenticated')) return;
    card = document.createElement('div'); card.className = 'install-card';
    card.innerHTML = '<img src="assets/icon-192.png" alt=""><div class="t"><b>Install SUHAS GROUP app</b><small>' +
      (kind === 'ios' ? 'Tap Share, then &ldquo;Add to Home Screen&rdquo;' : 'Apply faster. Works like an app.') + '</small></div>' +
      (kind === 'ios' ? '' : '<button class="btn btn-gold btn-sm" type="button" data-i>Install</button>') +
      '<button class="x" type="button" aria-label="Dismiss" data-x>&times;</button>';
    document.body.appendChild(card);
    card.querySelector('[data-x]').addEventListener('click', function () { hide(true); });
    var ib = card.querySelector('[data-i]');
    if (ib) ib.addEventListener('click', async function () {
      if (!deferred) return;
      deferred.prompt();
      try { await deferred.userChoice; } catch (e) { /* ignore */ }
      deferred = null; hide(false);
    });
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; show('prompt'); });
  document.addEventListener('suhas-auth-ready', function(){ if(deferred) show('prompt'); });
  window.addEventListener('appinstalled', function () { deferred = null; hide(false); SG.toast('App installed', 'ok'); });
  if (/iphone|ipad|ipod/i.test(navigator.userAgent) && /safari/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent)) {
    setTimeout(function () { show('ios'); }, 2500);
  }
})();

/* mobile bottom tab bar (shown on phones only) */
document.addEventListener('DOMContentLoaded', function () {
  var page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  if(page==='login.html' && new URLSearchParams(location.search).get('max')==='1') return;
  function ic(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; }
  var nav = document.createElement('nav'); nav.className = 'tabbar'; nav.setAttribute('aria-label', 'SUHAS GROUP navigation');
  var tabs = [
    ['app.html', 'Main Menu', page === 'app.html' || page === 'main-menu.html', ic('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'), ''],
    ['jobs.html', 'Job', page === 'jobs.html' || page === 'job.html', ic('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>'), ''],
    ['o5-desk.html', "O5'Intl", page === 'o5-desk.html' || page.startsWith('barcode'), '<img class="brand-icon o5-international-icon" src="assets/icons/o5-international-logo.svg?v=6" alt="O5 International" />', 'o5-international'],
    ['group.html#careers', 'Careers', page === 'group.html', ic('<path d="M3 7h18v13H3zM8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18"/>'), ''],
    ['apps/suhas-group/career-profile/profile.html', 'User', page === 'profile.html', ic('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'), ''],
    ['home.html', 'Social', page === 'home.html' || page === 'social.html' || page === 'messenger.html', ic('<path d="M3 10.5 12 3l9 7.5V21H3z"/><path d="M9 21v-7h6v7"/>'), '']
  ];  nav.innerHTML = tabs.map(function (t) {
    return '<a href="' + t[0] + '" class="' + (t[2] ? 'on ' : '') + (t[1] === 'Social' ? 'suhas-max-launch ' : '') + t[4] + '"' + (t[1] === 'Account' ? ' id="sg-acct"' : '') + (t[2] ? ' aria-current="page"' : '') + (t[4] === 'o5-international' ? ' aria-label="O5 International" title="O5 International"' : '') + '>' + t[3] + '<span>' + t[1] + '</span></a>';
  }).join('');
  document.body.appendChild(nav); document.body.classList.add('has-tabbar');
  // Load the shared SUHAS GROUP overflow menu on every destination except the Welcome Main Menu.
  if (page !== 'main-menu.html' && page !== 'app.html' && document.querySelector('.nav-wrap') && !document.getElementById('suhas-display-mode-loader')) {
    var displayLoader = document.createElement('script');
    displayLoader.id = 'suhas-display-mode-loader';
    displayLoader.src = 'assets/display-mode.js?v=9';
    displayLoader.defer = true;
    document.body.appendChild(displayLoader);
  }
  // Careers and User are direct destinations: every bottom tab navigates on the first tap.
  if (window.sb && sb.auth) {
    sb.auth.getSession().then(async function (r) {
      var a = document.getElementById('sg-acct');
      var session = r.data && r.data.session;
      if (a && session) { a.href = 'profile.html'; a.querySelector('span').textContent = 'Account'; }
      if (!session || typeof window.checkIsAdmin !== 'function') return;
      var isOwner = await window.checkIsAdmin();
      if (!isOwner || document.getElementById('sg-edit-suhas')) return;
      var style = document.createElement('style');
      style.id = 'sg-admin-tab-style';
      style.textContent = '@media(max-width:820px){.tabbar.sg-admin-tabbar{grid-template-columns:repeat(6,minmax(0,1fr))!important;direction:ltr;grid-auto-flow:row!important}.tabbar .sg-edit-suhas{order:-1;grid-column:1;color:#8a5a00;font-weight:900}.tabbar .sg-edit-suhas .sg-admin-icon{width:23px;height:23px;display:grid;place-items:center;border-radius:8px;background:#fff1cc;font-size:18px;line-height:1}}';
      document.head.appendChild(style);
      nav.classList.add('sg-admin-tabbar');
       /* Lock the owner bar to exactly six equal tracks; inline !important wins over generic five-tab mobile rules. */
       nav.style.setProperty('grid-template-columns','repeat(6,minmax(0,1fr))','important');
       nav.style.setProperty('grid-auto-flow','row','important');
       nav.style.setProperty('grid-auto-columns','auto','important');
       nav.style.setProperty('grid-auto-rows','1fr','important');
      var edit = document.createElement('a');
      edit.id = 'sg-edit-suhas';
      edit.className = 'sg-edit-suhas';
      edit.href = 'admin.html#suhas-editor';
      edit.setAttribute('aria-label','Edit SUHAS');
      edit.innerHTML = '<span class="sg-admin-icon" aria-hidden="true">✎</span><span>Edit Suhas</span>';
      nav.insertBefore(edit, nav.firstChild);
    }).catch(function () { /* fail closed: no admin tab on auth errors */ });
  }
});
