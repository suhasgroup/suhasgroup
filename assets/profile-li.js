/* Builds LinkedIn-style headline and section cards from the existing profile form. */
(function () {
  'use strict';
  var form = document.getElementById('form');
  var hero = document.querySelector('main .hero');
  var bar = document.querySelector('.profile-edit-socialbar');
  var card = form && form.closest('.card');
  var summary = document.querySelector('.profile-summary');
  if (!form || !hero || !bar || !card || !summary) return;
  var KEYS = ['full_name','mobile','gender','dob','email','location','company','position','education_level','major','school','college','university','graduation_year','study_status','bio','skills','linkedin_url','facebook_url','instagram_url'];
  function val(k) {
    var e = form.elements[k];
    if (!e || !e.value) return '';
    if (e.tagName === 'SELECT') return e.options[e.selectedIndex].text.trim();
    return e.value.trim();
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }
  var head = el('div'); summary.appendChild(head);
  var box = el('div'); bar.parentNode.insertBefore(box, bar.nextSibling);
  var editbar = el('div', 'li-editbar'); editbar.appendChild(el('b', '', 'Edit profile'));
  var toggle = el('button', 'li-pill', 'Open'); toggle.type = 'button'; editbar.appendChild(toggle);
  card.insertBefore(editbar, form);
  var userChose = false;
  function setOpen(open) { form.classList.toggle('li-closed', !open); toggle.textContent = open ? 'Close' : 'Open'; }
  function openForm(field) {
    userChose = true; setOpen(true);
    var t = field && form.elements[field];
    (t || card).scrollIntoView({ behavior: 'smooth', block: t ? 'center' : 'start' });
  }
  toggle.addEventListener('click', function () { userChose = true; setOpen(form.classList.contains('li-closed')); });
  var main = document.getElementById('profile-edit-main');
  if (main) main.addEventListener('click', function () { openForm('full_name'); });
  form.addEventListener('invalid', function () { setOpen(true); }, true);
  var save = document.getElementById('save');
  if (save) save.addEventListener('click', function () { setOpen(true); });

  function section(title, field) {
    var s = el('section', 'li-card'), h = el('h3', '', title);
    if (field) {
      var b = el('button', '', '\u270E'); b.type = 'button'; b.setAttribute('aria-label', 'Edit ' + title);
      b.addEventListener('click', function () { openForm(field); });
      h.appendChild(b);
    }
    s.appendChild(h); box.appendChild(s); return s;
  }
  function row(parent, icon, title, lines) {
    var r = el('div', 'li-row'), d = el('div');
    r.appendChild(el('div', 'li-logo', icon));
    d.appendChild(el('b', '', title));
    lines.filter(Boolean).forEach(function (t) { d.appendChild(el('span', '', t)); });
    r.appendChild(d); parent.appendChild(r);
  }
  function render() {
    var done = KEYS.filter(val).length, pct = Math.round(done / KEYS.length * 100);
    head.textContent = '';
    var headline = [val('position'), val('company')].filter(Boolean).join(' at ');
    head.appendChild(el('div', 'li-head' + (headline ? '' : ' li-empty'), headline || 'Add your position and company'));
    var school = val('university') || val('college') || val('school');
    head.appendChild(el('div', 'li-sub', [school, val('location')].filter(Boolean).join(' · ')));

    box.textContent = '';
    if (pct < 100) {
      var m = section('Profile strength: ' + pct + '%');
      var meter = el('div', 'li-meter'), fill = el('i'); fill.style.width = pct + '%'; meter.appendChild(fill); m.appendChild(meter);
      m.appendChild(el('div', 'li-sub', done + ' of ' + KEYS.length + ' details added. A complete profile is easier for employers to trust.'));
    }
    var about = section('About', 'bio');
    about.appendChild(el('div', 'li-text' + (val('bio') ? '' : ' li-empty'), val('bio') || 'Write a short summary about your experience and goals.'));
    var exp = section('Experience', 'position');
    if (val('position') || val('company')) row(exp, (val('company') || val('position')).charAt(0).toUpperCase(), val('position') || 'Position', [val('company'), val('location')]);
    else exp.appendChild(el('div', 'li-text li-empty', 'Add your current or latest job.'));
    var edu = section('Education', 'university');
    var any = false;
    [['university', [val('major'), val('education_level'), val('graduation_year'), val('study_status')]], ['college', []], ['school', []]].forEach(function (x) {
      if (val(x[0])) { any = true; row(edu, val(x[0]).charAt(0).toUpperCase(), val(x[0]), [x[1].filter(Boolean).join(' · ')]); }
    });
    if (!any) edu.appendChild(el('div', 'li-text li-empty', 'Add your school, college or university.'));
    var sk = section('Skills', 'skills'), list = val('skills').split(/[,\n;]+/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (list.length) { var chips = el('div', 'li-chips'); list.forEach(function (s) { chips.appendChild(el('i', '', s)); }); sk.appendChild(chips); }
    else sk.appendChild(el('div', 'li-text li-empty', 'Add skills, separated by commas.'));
    var c = section('Contact info', 'mobile');
    [['✉', 'Email', 'email'], ['✆', 'Mobile', 'mobile']].forEach(function (x) { if (val(x[2])) row(c, x[0], x[1], [val(x[2])]); });
    ['linkedin_url', 'facebook_url', 'instagram_url'].forEach(function (k) {
      var u = val(k); if (!/^https?:\/\//i.test(u)) return;
      var p = el('div', 'li-text'), a = el('a', '', u); a.href = encodeURI(u).replace(/%25/g, '%'); a.target = '_blank'; a.rel = 'noopener noreferrer'; p.appendChild(a); c.appendChild(p);
    });
    if (c.children.length === 1) c.appendChild(el('div', 'li-text li-empty', 'Add your mobile number and social links.'));
    if (!userChose) setOpen(done < 5);
  }
  var last = null;
  function tick() { var now = JSON.stringify(KEYS.map(val)); if (now !== last) { last = now; render(); } }
  tick(); setInterval(tick, 1000);
})();
