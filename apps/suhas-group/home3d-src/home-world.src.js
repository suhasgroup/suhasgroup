/* SUHAS GROUP home - 3D robotics world. Built from apps/suhas-group/home3d-src (see README). Humans: Microsoft Rocketbox (MIT). */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skinClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
(function () {
  'use strict';
  var T = THREE, D = null, R = null;
  var APPS = window.SG_APPS;
  var SPOTS = [[0,-34],[-14,-34],[14,-34],[-31,-18],[-31,-4],[-31,10],[31,-18],[31,-4],[31,10],[-17,34],[0,36],[17,34]];
  var STYLE = [['tower',8,17,0x9fc3e6],['office',9,10,0xf2d9b0],['hall',10,6,0xeef2f6],['office',9,9,0xbfe3f2],['house',8,6,0xf6efe2,0xb4532f],['office',8,8,0xcdebd6],['office',9,11,0xf6c9d6],['house',8,6,0xe4d8fb,0x6b4fb3],['tower',9,14,0xa9d5d1],['hall',9,7,0xfbdcae],['office',8,9,0xd9dee8],['house',9,7,0xf8e9a8,0x3f7d4a]];
  var PLACES = APPS.slice(0, 12).map(function (a, i) { var s = STYLE[i]; return { k: a.k, t: a.t, sub: a.sub, app: a, x: SPOTS[i][0], z: SPOTS[i][1], w: s[1], h: s[2], col: s[3], roof: s[4], type: s[0] }; });
  /* ---------- helpers ---------- */
  var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  function range(a, b) { return a + rnd() * (b - a); }
  var mats = {};
  function mat(hex, rough, metal) { var k = hex + '|' + rough + '|' + metal; return mats[k] || (mats[k] = new T.MeshStandardMaterial({ color: hex, roughness: rough == null ? .8 : rough, metalness: metal || 0 })); }
  function mesh(geo, m, x, y, z, parent, cast) { var o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = !!cast; o.receiveShadow = true; parent.add(o); return o; }
  function box(w, h, d, m, x, y, z, p, cast) { return mesh(new T.BoxGeometry(w, h, d), m, x, y, z, p, cast !== false); }
  function canvasTex(w, h, draw, repX, repY) {
    var c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    if (repX) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repX, repY); }
    return t;
  }
  function noiseTex(base, dots, n, rep) {
    return canvasTex(256, 256, function (g, w, h) { g.fillStyle = base; g.fillRect(0, 0, w, h); for (var i = 0; i < n; i++) { g.fillStyle = dots[i % dots.length]; g.globalAlpha = range(.25, .7); g.fillRect(rnd() * w, rnd() * h, range(1, 3), range(1, 4)); } g.globalAlpha = 1; }, rep, rep);
  }
  function label(text, sub, scale) {
    var t = canvasTex(512, 128, function (g) {
      g.fillStyle = 'rgba(255,255,255,.94)'; round(g, 8, 8, 496, 112, 56); g.fill();
      g.fillStyle = '#10305c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 42px system-ui,sans-serif'; g.fillText(text, 256, sub ? 48 : 64, 470);
      if (sub) { g.fillStyle = '#4d74a8'; g.font = '600 26px system-ui,sans-serif'; g.fillText(sub, 256, 92, 470); }
    });
    var s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false, fog: false })); s.scale.set(6.4 * scale, 1.6 * scale, 1); s.renderOrder = 20; return s;
  }
  function round(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function bubble() {
    var c = document.createElement('canvas'); c.width = 512; c.height = 200; var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    var s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false, fog: false })); s.scale.set(3.4, 1.33, 1); s.renderOrder = 30; s.visible = false;
    s.userData.say = function (name, text) {
      var g = c.getContext('2d'); g.clearRect(0, 0, 512, 200);
      g.fillStyle = 'rgba(255,255,255,.97)'; round(g, 6, 6, 500, 164, 30); g.fill(); g.beginPath(); g.moveTo(236, 168); g.lineTo(256, 196); g.lineTo(278, 168); g.fill();
      g.textBaseline = 'top'; g.textAlign = 'left'; g.fillStyle = '#1769e0'; g.font = '800 30px system-ui,sans-serif'; g.fillText(name, 28, 18, 456);
      g.fillStyle = '#12243f'; g.font = '600 31px system-ui,sans-serif';
      var words = String(text).split(' '), line = '', y = 60, n = 0;
      for (var i = 0; i < words.length; i++) { var tryL = line ? line + ' ' + words[i] : words[i]; if (g.measureText(tryL).width > 456 && line) { g.fillText(n === 2 ? line + '…' : line, 28, y); n++; y += 36; line = words[i]; if (n > 2) { line = ''; break; } } else line = tryL; }
      if (line) g.fillText(line, 28, y, 456);
      t.needsUpdate = true; s.visible = true;
    };
    return s;
  }

  /* ---------- sky, land, water ---------- */
  function sky(sc) {
    var m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: {},
      vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 p; void main(){ float h=clamp(normalize(p).y,0.,1.); vec3 c=mix(vec3(.87,.94,1.),vec3(.42,.68,.98),pow(h,.55)); float s=max(dot(normalize(p),normalize(vec3(.5,.55,.35))),0.); c+=vec3(1.,.92,.7)*(pow(s,600.)*1.2+pow(s,12.)*.18); gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n }' });
    sc.add(new T.Mesh(new T.SphereGeometry(420, 24, 16), m));
    var puff = canvasTex(256, 128, function (g) { for (var i = 0; i < 26; i++) { var x = range(50, 206), y = range(52, 86), r = range(18, 40); var gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 128); } });
    var clouds = [];
    for (var i = 0; i < 14; i++) { var s = new T.Sprite(new T.SpriteMaterial({ map: puff, transparent: true, depthWrite: false, fog: false })); var w = range(35, 70); s.scale.set(w, w * .45, 1); s.position.set(range(-200, 200), range(45, 90), range(-220, 60)); sc.add(s); clouds.push(s); }
    return clouds;
  }
  function land(world) {
    var grass = new T.MeshStandardMaterial({ map: noiseTex('#79b84a', ['#8fcd5c', '#5f9c38', '#a5d96a'], 5200, 34), roughness: 1 });
    var ground = new T.Mesh(new T.CircleGeometry(190, 48), grass); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; world.add(ground);
    // plaza
    var pave = new T.MeshStandardMaterial({ map: canvasTex(256, 256, function (g) { g.fillStyle = '#e8ddc9'; g.fillRect(0, 0, 256, 256); for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) { g.fillStyle = ['#e2d6c0', '#eee4d2', '#dccfb8'][(x * 3 + y * 5) % 3]; g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30); } }, 5, 5), roughness: .95 });
    var pl = new T.Mesh(new T.CircleGeometry(17, 56), pave); pl.rotation.x = -Math.PI / 2; pl.position.y = .03; pl.receiveShadow = true; world.add(pl);
    var path = function (x, z, w, d) { var p = new T.Mesh(new T.PlaneGeometry(w, d), mat(0xe4d9c4, .95)); p.rotation.x = -Math.PI / 2; p.position.set(x, .025, z); p.receiveShadow = true; world.add(p); };
    PLACES.forEach(function (p) { if (Math.abs(p.x) > 20) path(p.x / 2, p.z, Math.abs(p.x) - 4, 2.2); else path(p.x, p.z / 2, 2.2, Math.abs(p.z) - 4); });
    // fountain
    var f = new T.Group(); world.add(f);
    mesh(new T.CylinderGeometry(3.3, 3.5, .6, 36), mat(0xd9d4c8, .6), 0, .3, 0, f, true);
    mesh(new T.CylinderGeometry(3, 3, .1, 36), mat(0x6fcbe8, .12, .1), 0, .62, 0, f);
    mesh(new T.CylinderGeometry(.35, .55, 2, 16), mat(0xd9d4c8, .6), 0, 1.3, 0, f, true);
    mesh(new T.CylinderGeometry(1.2, .6, .35, 24), mat(0xd9d4c8, .6), 0, 2.4, 0, f, true);
    var n = 140, pos = new Float32Array(n * 3), drops = [];
    for (var i = 0; i < n; i++) drops.push({ a: rnd() * 6.28, r: range(.5, 2.1), p: rnd() });
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3));
    var spray = new T.Points(g, new T.PointsMaterial({ color: 0xeaf8ff, size: .13, transparent: true, opacity: .9 })); f.add(spray);
    return function (t) { for (var i = 0; i < n; i++) { var d = drops[i], k = (t * .7 + d.p) % 1; pos[i * 3] = Math.cos(d.a) * d.r * k; pos[i * 3 + 1] = 2.6 + 2.2 * k - 4.2 * k * k; pos[i * 3 + 2] = Math.sin(d.a) * d.r * k; } g.attributes.position.needsUpdate = true; };
  }
  var RIVER_Z = 58;
  function river(world) {
    var u = { time: { value: 0 } };
    var water = new T.ShaderMaterial({ uniforms: u, fog: false,
      vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: 'uniform float time; varying vec3 w; void main(){ float a=sin(w.x*.55+time*1.3)+sin(w.z*1.1-time*1.7+w.x*.21)+sin((w.x+w.z)*.83+time*2.1); vec3 c=mix(vec3(.11,.45,.66),vec3(.36,.72,.86),.5+a*.17); c+=vec3(.9)*smoothstep(2.25,2.9,a)*.55; gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n }' });
    var r = new T.Mesh(new T.PlaneGeometry(380, 16), water); r.rotation.x = -Math.PI / 2; r.position.set(0, .05, RIVER_Z); world.add(r);
    [-1, 1].forEach(function (s) { box(380, .35, 1.1, mat(0xc9b98f, 1), 0, .17, RIVER_Z + s * 8.5, world, false); });
    // arched bridge
    var br = new T.Group(); br.position.set(-44, 0, RIVER_Z); world.add(br);
    for (var i = -10; i <= 10; i++) { var y = .5 + 2.2 * Math.cos(i / 10 * 1.45); box(5, .35, 1.05, mat(0xb8855a, .8), 0, y - .4, i, br); [-2.4, 2.4].forEach(function (x) { box(.16, 1, .16, mat(0x7c5334, .8), x, y + .2, i, br); box(.2, .14, 1.15, mat(0x7c5334, .8), x, y + .7, i, br); }); }
    var boats = [];
    [[-20, -2.5, 0xd9483b, 1], [30, 2.5, 0x2a6fdb, -1], [75, -1, 0xf2a73b, 1]].forEach(function (b) {
      var g = new T.Group(); var hull = mesh(new T.CylinderGeometry(.9, .55, 4, 8, 1, false), mat(b[2], .4), 0, .35, 0, g, true); hull.rotation.z = Math.PI / 2; hull.scale.set(.55, 1, 1);
      box(1.6, .8, 1, mat(0xffffff, .5), -.2, 1, 0, g); box(1.8, .12, 1.15, mat(0x33445c, .6), -.2, 1.45, 0, g);
      g.position.set(b[0], 0, RIVER_Z + b[1]); g.rotation.y = b[3] > 0 ? 0 : Math.PI; world.add(g); boats.push({ g: g, v: b[3] * 2.2 });
    });
    return function (t, dt) { u.time.value = t; boats.forEach(function (b, i) { b.g.position.x += b.v * dt; if (b.g.position.x > 120) b.g.position.x = -120; if (b.g.position.x < -120) b.g.position.x = 120; b.g.position.y = Math.sin(t * 1.6 + i) * .07; }); };
  }

  /* ---------- roads + cars ---------- */
  var ROAD = 46; // half size of the ring road
  var CAR = null;
  function carGeo() {
    if (CAR) return CAR;
    var shape = function (pts, depth, bevel) { var s = new T.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); var g = new T.ExtrudeGeometry(s, { depth: depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -depth / 2); return g; };
    CAR = { body: shape([[-2.05, .42], [2.05, .42], [2.12, .82], [1.35, 1.02], [-1.9, 1.08], [-2.1, .8]], 1.5, .14), cab: shape([[-1.35, 1.05], [.95, 1.02], [.35, 1.62], [-.95, 1.65]], 1.38, .1), roof: shape([[-.98, 1.64], [.34, 1.61], [.2, 1.72], [-.85, 1.74]], 1.36, .06), wheel: new T.CylinderGeometry(.4, .4, .3, 18), hub: new T.CylinderGeometry(.2, .2, .32, 12) };
    CAR.wheel.rotateX(Math.PI / 2); CAR.hub.rotateX(Math.PI / 2); return CAR;
  }
  function carModel(color) {
    var c = carGeo(), g = new T.Group(), paint = mat(color, .22, .35);
    mesh(c.body, paint, 0, 0, 0, g, true); mesh(c.cab, mat(0x8fbbe0, .06, .5), 0, 0, 0, g, true); mesh(c.roof, paint, 0, 0, 0, g, true);
    [[-1.35, .82], [1.35, .82], [-1.35, -.82], [1.35, -.82]].forEach(function (p) { mesh(c.wheel, mat(0x15181d, .9), p[0], .4, p[1], g, true); mesh(c.hub, mat(0xc9ced6, .3, .8), p[0], .4, p[1] * 1.01, g); });
    box(.08, .18, 1.2, mat(0xfff7d6, .2), 2.2, .75, 0, g, false); box(.08, .18, 1.2, mat(0xff3b30, .3), -2.2, .82, 0, g, false);
    return g;
  }
  function roads(world, lite) {
    var asphalt = mat(0x565d68, .95), line = mat(0xf7f3e3, .8), kerb = mat(0xd7d9dd, .9);
    var strip = function (x, z, w, d, m, y) { var p = new T.Mesh(new T.PlaneGeometry(w, d), m); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; world.add(p); };
    [[0, -ROAD, ROAD * 2 + 7, 7], [0, ROAD, ROAD * 2 + 7, 7]].forEach(function (s) { strip(s[0], s[1], s[2], s[3], asphalt, .04); strip(s[0], s[1] - 3.8, s[2], .5, kerb, .05); strip(s[0], s[1] + 3.8, s[2], .5, kerb, .05); for (var x = -ROAD; x <= ROAD; x += 5) strip(x, s[1], 2.4, .22, line, .055); });
    [-ROAD, ROAD].forEach(function (x) { strip(x, 0, 7, ROAD * 2 - 7, asphalt, .041); strip(x - 3.8, 0, .5, ROAD * 2 - 7, kerb, .05); strip(x + 3.8, 0, .5, ROAD * 2 - 7, kerb, .05); for (var z = -ROAD + 5; z < ROAD - 4; z += 5) strip(x, z, .22, 2.4, line, .055); });
    var cars = [], colors = [0xe0433a, 0x2563eb, 0xf8fafc, 0x1f2937, 0xf59e0b, 0x10b981, 0x8b5cf6, 0x94a3b8];
    for (var i = 0; i < (lite ? 6 : 11); i++) {
      var g = carModel(colors[i % colors.length]);
      if (i < 3) { var tag = label(['Robot 1-এর private car', 'Robot 2-এর private car', 'Employee bus'][i], null, .55); tag.position.set(0, 3.2, 0); g.add(tag); }
      var dir = i % 2 ? 1 : -1; world.add(g);
      cars.push({ g: g, s: i * (ROAD * 8 / (lite ? 6 : 11)), v: range(5.5, 8) * dir, lane: ROAD + dir * 1.7 });
    }
    return function (t, dt) {
      cars.forEach(function (c) {
        var a = c.lane, P = a * 8; c.s = (c.s + c.v * dt + P) % P; var s = c.s, side = Math.floor(s / (a * 2)), k = s - side * a * 2 - a, x, z, h;
        if (side === 0) { x = k; z = -a; h = 0; } else if (side === 1) { x = a; z = k; h = -Math.PI / 2; } else if (side === 2) { x = -k; z = a; h = Math.PI; } else { x = -a; z = -k; h = Math.PI / 2; }
        c.g.position.set(x, 0, z); c.g.rotation.y = c.v > 0 ? h : h + Math.PI;
      });
    };
  }

  /* ---------- buildings ---------- */
  function windowsTex(base, cols, rows, glass) {
    return canvasTex(256, 256, function (g) {
      g.fillStyle = base; g.fillRect(0, 0, 256, 256); var cw = 256 / cols, rh = 256 / rows;
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
        var gx = x * cw + cw * (glass ? .05 : .2), gy = y * rh + rh * (glass ? .06 : .2), gw = cw * (glass ? .9 : .6), gh = rh * (glass ? .86 : .6);
        var gr = g.createLinearGradient(gx, gy, gx + gw, gy + gh); gr.addColorStop(0, '#d8efff'); gr.addColorStop(.45, '#7fb6e6'); gr.addColorStop(1, '#3f78b0');
        if (!glass) { g.fillStyle = '#ffffff'; g.fillRect(gx - 3, gy - 3, gw + 6, gh + 6); }
        g.fillStyle = gr; g.fillRect(gx, gy, gw, gh);
        g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(gx + gw * .48, gy, 2, gh);
      }
    });
  }
  function building(p, world, pick) {
    var g = new T.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = Math.atan2(-p.x, -p.z); world.add(g);
    var hex = '#' + new T.Color(p.col).getHexString(), w = p.w, h = p.h, d = w * .72, top = h;
    var wall = function (tx) { return new T.MeshStandardMaterial({ map: tx, roughness: p.type === 'tower' ? .25 : .8, metalness: p.type === 'tower' ? .25 : 0 }); };
    var cols = Math.max(3, Math.round(w / 2)), rows = Math.max(1, Math.round(h / 3));
    box(w + 1.4, .5, d + 1.4, mat(0xcfc8b8, .9), 0, .25, 0, g);
    var side = wall(windowsTex(hex, cols, rows, p.type === 'tower'));
    var capM = mat(p.col, .8);
    mesh(new T.BoxGeometry(w, h, d), [side, side, capM, capM, side, side], 0, h / 2 + .4, 0, g, true);
    if (p.type === 'house') {
      var rh = 3.2, shape = new T.Shape(); shape.moveTo(-w / 2 - .7, 0); shape.lineTo(0, rh); shape.lineTo(w / 2 + .7, 0); shape.closePath();
      var rg = new T.ExtrudeGeometry(shape, { depth: d + 1, bevelEnabled: false }); rg.translate(0, 0, -(d + 1) / 2);
      mesh(rg, mat(p.roof, .75), 0, h + .4, 0, g, true); box(.8, 2, .8, mat(0x9a5a44, .9), w * .25, h + 2.2, -d * .15, g); top = h + rh;
    } else {
      box(w + .5, .45, d + .5, mat(0xffffff, .7), 0, h + .6, 0, g);
      for (var i = 1; i < rows; i++) box(w + .2, .14, d + .2, mat(0xffffff, .7), 0, h * i / rows + .4, 0, g, false);
      if (p.type === 'tower') { box(w * .6, 1.6, d * .6, mat(p.col, .3, .3), 0, h + 1.6, 0, g); mesh(new T.CylinderGeometry(.08, .08, 3.5, 6), mat(0x8792a3, .4, .7), 0, h + 4, 0, g); top = h + 5; }
      else if (p.type === 'hall') { for (var col = -3; col <= 3; col += 2) mesh(new T.CylinderGeometry(.24, .3, h - .4, 12), mat(0xfaf6ec, .6), col * w * .14, h / 2 + .2, d / 2 + .5, g, true); box(w * .96, .5, 1.2, mat(0xfaf6ec, .6), 0, h + .1, d / 2 + .5, g); var dome = mesh(new T.SphereGeometry(w * .26, 24, 12, 0, 6.29, 0, 1.57), mat(0x86b7d9, .2, .4), 0, h + .8, 0, g, true); dome.scale.y = .8; top = h + w * .24; }
      else { box(2, .9, 1.6, mat(0xb9c0cc, .7), -w * .2, h + 1.2, 0, g); box(1.2, 1.4, 1.2, mat(0xe6e9ef, .7), w * .25, h + 1.4, -d * .1, g); top = h + 2.2; }
    }
    // entrance
    box(1.7, 2.6, .12, mat(0x2b4a75, .15, .5), 0, 1.7, d / 2 + .05, g); box(2.8, .18, 1.3, mat(p.roof || 0x1769e0, .6), 0, 3.15, d / 2 + .6, g);
    box(2.6, .25, 1.6, mat(0xd9d4c8, .9), 0, .55, d / 2 + .9, g);
    [-1.2, 1.2].forEach(function (x) { mesh(new T.CylinderGeometry(.09, .09, 2.6, 8), mat(0xffffff, .5), x, 1.8, d / 2 + 1.15, g, true); });
    var lb = appSign(p); lb.position.set(p.x, Math.min(top + 2.2, 17), p.z); lb.userData.room = p.k; world.add(lb); pick.push(lb);
    g.userData.room = p.k; pick.push(g);
  }
  function suburbs(world, lite) {
    // small homes and city blocks outside the ring road
    var wallCols = [0xfff4e0, 0xfde2d2, 0xe1f0ff, 0xf0ffe6, 0xfff9c9, 0xf3e8ff], roofCols = [0xc2553a, 0x3b6ea5, 0x8a5a3c, 0x4c8b57, 0x6d5bb0];
    var win = wallCols.map(function (c) { return new T.MeshStandardMaterial({ map: windowsTex('#' + new T.Color(c).getHexString(), 3, 2, false), roughness: .85 }); });
    var shape = new T.Shape(); shape.moveTo(-2.7, 0); shape.lineTo(0, 1.9); shape.lineTo(2.7, 0); shape.closePath();
    var rg = new T.ExtrudeGeometry(shape, { depth: 4.4, bevelEnabled: false }); rg.translate(0, 0, -2.2);
    var spots = [];
    for (var x = -72; x <= 72; x += 9) spots.push([x, -57], [x, -68]);
    for (var z = -46; z <= 40; z += 10) spots.push([-57, z], [57, z], [-69, z], [69, z]);
    var FACTORIES = [[-27, -61, 'Garments Factory'], [9, -62, 'Denim Washing Plant'], [40, -61, 'Sweater Factory']];
    var smoke = [];
    FACTORIES.forEach(function (f) {
      var g = new T.Group(); g.position.set(f[0], 0, f[1]); world.add(g);
      box(13, 4.2, 7, mat(0xd8c3a5, .85), 0, 2.1, 0, g);
      var tooth = new T.Shape(); tooth.moveTo(-1.6, 0); tooth.lineTo(1.6, 0); tooth.lineTo(-1.6, 1.8); tooth.closePath();
      var tg = new T.ExtrudeGeometry(tooth, { depth: 7, bevelEnabled: false }); tg.translate(0, 0, -3.5);
      for (var i = 0; i < 4; i++) mesh(tg, mat(0x8e4b3a, .8), -4.8 + i * 3.2, 4.2, 0, g, true);
      for (var w = -5; w <= 5; w += 2.5) box(1.5, 1.3, .1, mat(0x7fb6e6, .15, .4), w, 2.4, 3.55, g, false);
      box(1.8, 2.2, .12, mat(0x2b4a75, .3), 0, 1.1, 3.58, g, false);
      mesh(new T.CylinderGeometry(.45, .6, 9, 14), mat(0xb4533c, .8), 7.4, 4.5, -2, g, true);
      for (var k = 0; k < 5; k++) { var puff = new T.Mesh(new T.SphereGeometry(.7, 10, 8), new T.MeshStandardMaterial({ color: 0xf4f6fa, transparent: true, opacity: .7, roughness: 1 })); g.add(puff); smoke.push({ m: puff, p: k / 5 }); }
      var name = label(f[2], 'SUHAS GROUP', 1.25); name.position.set(0, 8.2, 2); g.add(name);
    });
    spots.forEach(function (s, i) {
      if (FACTORIES.some(function (f) { return Math.abs(s[0] - f[0]) < 11 && Math.abs(s[1] - f[1]) < 9; })) return;
      if (lite && i % 2) return; if (Math.abs(s[0] + 44) < 6 && s[1] > 40) return;
      var g = new T.Group(); g.position.set(s[0] + range(-1, 1), 0, s[1] + range(-1, 1)); world.add(g);
      box(4.6, 3, 4, win[i % win.length], 0, 1.5, 0, g); mesh(rg, mat(roofCols[i % roofCols.length], .8), 0, 3, 0, g, true);
      g.rotation.y = Math.abs(s[0]) > 50 ? (s[0] > 0 ? -1.57 : 1.57) : 0;
      if (i % 3 === 0) { var car = carModel([0x2563eb, 0xe0433a, 0xf8fafc, 0x10b981, 0xf59e0b][i % 5]); car.scale.setScalar(.72); car.position.set(3.9, 0, 1.4); car.rotation.y = Math.PI / 2; g.add(car); box(2.4, .05, 4.4, mat(0x9aa1ac, .95), 3.9, .04, 1.4, g, false); }
    });
    R.tick.push(function (t) { smoke.forEach(function (q) { var k = (t * .14 + q.p) % 1; q.m.position.set(7.4 + k * 3.2, 9.4 + k * 6, -2); q.m.scale.setScalar(.6 + k * 1.6); q.m.material.opacity = .75 * (1 - k); }); });
    // skyline beyond the river and behind the homes
    var glass = [0x9ec5e8, 0xb9d3ea, 0xd7c9b6, 0xa7d0cc].map(function (c) { return new T.MeshStandardMaterial({ map: windowsTex('#' + new T.Color(c).getHexString(), 4, 8, true), roughness: .3, metalness: .2 }); });
    for (var i = 0; i < (lite ? 16 : 34); i++) { var hh = range(10, 30), ww = range(5, 9); var zz = i % 3 ? range(-110, -84) : range(80, 108); box(ww, hh, ww, glass[i % 4], range(-105, 105), hh / 2, zz, world, false); }
    // hills
    for (var k = 0; k < 16; k++) { var a = k / 16 * 6.283, r = 170 + range(-10, 10); var m = mesh(new T.SphereGeometry(range(28, 48), 20, 10, 0, 6.29, 0, 1.57), mat(k % 2 ? 0x6fa85a : 0x86b96b, 1), Math.cos(a) * r, -3, Math.sin(a) * r, world); m.scale.y = range(.35, .6); }
  }

  /* ---------- trees, flowers, street furniture ---------- */
  function nature(world, lite) {
    var blob = new T.IcosahedronGeometry(1, 2), pa = blob.attributes.position;
    for (var i = 0; i < pa.count; i++) { var x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), k = 1 + .16 * Math.sin(x * 7.1 + y * 3.3) * Math.cos(z * 6.7 + x * 2.1) + .08 * Math.sin((x + y + z) * 13); pa.setXYZ(i, x * k, y * k, z * k); }
    blob.computeVertexNormals();
    var crown = mergeGeometries([[0, 2.9, 0, 1.25], [.75, 2.45, .2, .85], [-.7, 2.5, -.2, .9], [.1, 3.8, -.15, .8], [-.2, 2.4, .7, .75]].map(function (c) { var g = blob.clone(); g.scale(c[3], c[3] * .92, c[3]); g.translate(c[0], c[1], c[2]); return g; }));
    var trunk = new T.CylinderGeometry(.14, .26, 2.3, 7); trunk.translate(0, 1.15, 0);
    var spots = [];
    var free = function (x, z) {
      if (Math.hypot(x, z) < 18.5) return false;
      if (Math.abs(Math.abs(x) - ROAD) < 5.5 && Math.abs(z) < ROAD + 6) return false;
      if (Math.abs(Math.abs(z) - ROAD) < 5.5 && Math.abs(x) < ROAD + 6) return false;
      if (Math.abs(z - RIVER_Z) < 10) return false;
      for (var i = 0; i < PLACES.length; i++) { var p = PLACES[i]; if (Math.hypot(x - p.x, z - p.z) < p.w * .95) return false; if (Math.abs(p.x) > 20 ? (Math.abs(z - p.z) < 2.4 && x * p.x > 0 && Math.abs(x) < Math.abs(p.x)) : (Math.abs(x - p.x) < 2.4 && z * p.z > 0 && Math.abs(z) < Math.abs(p.z))) return false; }
      return true;
    };
    var want = lite ? 130 : 300, guard = 0;
    while (spots.length < want && guard++ < 6000) { var inner = spots.length < want * .45, x = inner ? range(-42, 42) : range(-95, 95), z = inner ? range(-42, 42) : range(-80, 90); if (free(x, z) && !spots.some(function (s) { return Math.hypot(s[0] - x, s[1] - z) < 2.8; })) spots.push([x, z, range(.7, 1.35), rnd()]); }
    var leaves = new T.InstancedMesh(crown, new T.MeshStandardMaterial({ color: 0xffffff, roughness: .95 }), spots.length), stems = new T.InstancedMesh(trunk, mat(0x7a5438, 1), spots.length), o = new T.Object3D(), c = new T.Color();
    spots.forEach(function (s, i) { o.position.set(s[0], 0, s[1]); o.scale.setScalar(s[2]); o.rotation.y = s[3] * 6.28; o.updateMatrix(); leaves.setMatrixAt(i, o.matrix); stems.setMatrixAt(i, o.matrix); leaves.setColorAt(i, c.setHex([0x4f9a3a, 0x67b04a, 0x3d8a3f, 0x86bd4b, 0x55a05a, 0xe59ab0][s[3] > .93 ? 5 : Math.floor(s[3] * 5.3) % 5])); });
    leaves.castShadow = stems.castShadow = true; world.add(leaves, stems);
    var n = lite ? 300 : 900, fl = new T.InstancedMesh(new T.IcosahedronGeometry(.13, 0), new T.MeshStandardMaterial({ roughness: .8 }), n), fi = 0;
    for (var r = 0; r < n * 2 && fi < n; r++) { var a = rnd() * 6.283, rr = range(17.4, 19.4), px = Math.cos(a) * rr, pz = Math.sin(a) * rr; if (PLACES.some(function (p) { return Math.abs(p.x) > 20 ? Math.abs(pz - p.z) < 1.4 && px * p.x > 0 : Math.abs(px - p.x) < 1.4 && pz * p.z > 0; })) continue; o.position.set(px, range(.1, .25), pz); o.scale.setScalar(range(.7, 1.4)); o.updateMatrix(); fl.setMatrixAt(fi, o.matrix); fl.setColorAt(fi, c.setHex([0xff5d73, 0xffd23f, 0xffffff, 0xc77dff, 0xff9f1c][r % 5])); fi++; }
    fl.count = fi; world.add(fl);
    for (var j = 0; j < 8; j++) {
      var ang = j / 8 * 6.283 + .39, lx = Math.cos(ang) * 16, lz = Math.sin(ang) * 16;
      mesh(new T.CylinderGeometry(.08, .12, 3.6, 8), mat(0x33445c, .5, .6), lx, 1.8, lz, world, true); mesh(new T.SphereGeometry(.28, 12, 8), new T.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd978, emissiveIntensity: .5 }), lx, 3.75, lz, world);
      var bg = new T.Group(); bg.position.set(Math.cos(ang + .39) * 14.5, 0, Math.sin(ang + .39) * 14.5); bg.lookAt(0, 0, 0); world.add(bg);
      box(2, .12, .6, mat(0x9b6b43, .8), 0, .5, 0, bg); box(2, .5, .1, mat(0x9b6b43, .8), 0, .9, -.3, bg); [-.85, .85].forEach(function (x) { box(.1, .5, .5, mat(0x33445c, .6), x, .25, 0, bg); });
    }
    var birds = [];
    var wing = new T.BufferGeometry(); wing.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, .25, 0, 0, -.25, 1, 0, 0]), 3)); wing.computeVertexNormals();
    var bm = new T.MeshBasicMaterial({ color: 0x33445c, side: T.DoubleSide });
    for (var b = 0; b < 9; b++) { var bird = new T.Group(), l = new T.Mesh(wing, bm), rg2 = new T.Mesh(wing, bm); rg2.scale.x = -1; bird.add(l, rg2); world.add(bird); birds.push({ g: bird, l: l, r: rg2, a: rnd() * 6.28, rad: range(20, 55), y: range(18, 30), s: range(.12, .22) }); }
    return function (t) { birds.forEach(function (b, i) { var a = b.a + t * b.s; b.g.position.set(Math.cos(a) * b.rad, b.y + Math.sin(t + i) * .8, Math.sin(a) * b.rad); b.g.rotation.y = -a; var f = Math.sin(t * 7 + i) * .6; b.l.rotation.z = f; b.r.rotation.z = -f; }); };
  }

  /* ---------- humans ---------- */
  var MALE = ['Male_02', 'Male_06'], FEMALE = ['Female_01', 'Female_04'];
  var TEX = { Male_01: 'm005', Male_02: 'm008', Male_04: 'm015', Male_06: 'm025', Female_01: 'f014', Female_02: 'f015', Female_04: 'f020' };
  var FEMALE_ID = { suhasini: 1, hr: 1, care: 1, social: 1, wa: 1, ecom: 1 };
  var SK = 1.55; // people are drawn a little large so they read well on a phone
  var models = {}, clips = {};
  function b64(s) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
  function loadModels() {
    var loader = new GLTFLoader(), tl = new T.TextureLoader();
    var tex = function (name) { if (!D.tex[name]) return null; var t = tl.load(D.tex[name]); t.flipY = false; t.colorSpace = T.SRGBColorSpace; return t; };
    Object.keys(D.anim).forEach(function (k) {
      var a = D.anim[k], times = []; for (var i = 0; i < a.n; i++) times.push(a.d * i / (a.n - 1));
      var tracks = a.t.map(function (tr) {
        var v = tr[2].slice();
        if (tr[1] === 'position') { for (var j = 0; j < v.length; j += 3) { if (/_walk$/.test(k)) { v[j] = 0; v[j + 2] = 0; } } return new T.VectorKeyframeTrack(tr[0] + '.position', times, v); }
        return new T.QuaternionKeyframeTrack(tr[0] + '.quaternion', times, v);
      });
      clips[k] = new T.AnimationClip(k, a.d, tracks);
    });
    return Promise.all(MALE.concat(FEMALE).map(function (name) {
      return new Promise(function (res) {
        loader.parse(b64(D.glb[name]), '', function (g) {
          var p = TEX[name];
          g.scene.traverse(function (o) {
            if (!o.isMesh) return;
            var list = Array.isArray(o.material) ? o.material : [o.material];
            var out = list.map(function (m) {
              var n = String(m.name || '').toLowerCase();
              if (/opacity/.test(n)) return new T.MeshStandardMaterial({ name: n, map: tex(/glasses/.test(n) ? p + '_glasses_opacity' : p + '_opacity'), transparent: true, alphaTest: .35, side: T.DoubleSide, roughness: .8 });
              var mp = tex(p + (/head/.test(n) ? '_head' : '_body'));
              return new T.MeshStandardMaterial({ name: n, map: mp, emissive: 0xffffff, emissiveMap: mp, emissiveIntensity: .1, roughness: /head/.test(n) ? .62 : .82 });
            });
            o.material = Array.isArray(o.material) ? out : out[0]; o.castShadow = true; o.frustumCulled = false;
          });
          models[name] = g.scene; res();
        }, function () { res(); });
      });
    }));
  }
  function person(model, female) {
    var src = models[model]; if (!src) return null;
    var root = new T.Group(), body = skinClone(src); body.scale.multiplyScalar(SK); root.add(body);
    var mix = new T.AnimationMixer(body), s = female ? 'f_' : 'm_', acts = {};
    ['idle', 'walk', 'talk', 'talk2'].forEach(function (k) { if (clips[s + k]) acts[k] = mix.clipAction(clips[s + k]); });
    var h = { root: root, mix: mix, acts: acts, cur: '', female: female };
    h.play = function (k) { if (h.cur === k || !acts[k]) return; var prev = acts[h.cur]; acts[k].reset().fadeIn(.35).play(); if (prev) prev.fadeOut(.35); else acts[k].time = Math.random() * 3; h.cur = k; };
    h.play('idle');
    return h;
  }


  function appSign(p) {
    var c = document.createElement('canvas'); c.width = 320; c.height = 330; var g = c.getContext('2d');
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    var paint = function (img) {
      g.clearRect(0, 0, 320, 330);
      g.fillStyle = 'rgba(16,48,92,.25)'; round(g, 62, 16, 204, 204, 46); g.fill();
      g.fillStyle = '#fff'; round(g, 56, 6, 208, 208, 48); g.fill();
      if (img) { g.save(); round(g, 70, 20, 180, 180, 38); g.clip(); var k = Math.min(180 / img.width, 180 / img.height); g.drawImage(img, 160 - img.width * k / 2, 110 - img.height * k / 2, img.width * k, img.height * k); g.restore(); }
      else { g.fillStyle = p.app.color; round(g, 70, 20, 180, 180, 38); g.fill(); g.font = '104px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.app.emoji, 160, 118); }
      g.fillStyle = 'rgba(255,255,255,.96)'; round(g, 8, 236, 304, 80, 40); g.fill();
      g.fillStyle = '#10305c'; g.font = '800 40px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.t, 160, 278, 284);
      t.needsUpdate = true;
    };
    paint(null);
    if (p.app.icon) { var im = new Image(); im.onload = function () { paint(im); }; im.src = p.app.icon; }
    var s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false, fog: false })); s.scale.set(5.6, 5.8, 1); s.renderOrder = 20; s.userData.room = p.k; return s;
  }
  /* a robot: rigid armour parts fixed to the same skeleton that drives the humans, so it walks the same way */
  function robot(accent) {
    var h = person('Male_02', false); if (!h) return null;
    h.root.updateMatrixWorld(true);
    var bones = [], meshes = [];
    h.root.traverse(function (o) { if (o.isBone) bones.push(o); if (o.isMesh) meshes.push(o); });
    meshes.forEach(function (m) { m.visible = false; });
    var find = function (re) { for (var i = 0; i < bones.length; i++) if (re.test(bones[i].name)) return bones[i]; return null; };
    var shell = new T.MeshStandardMaterial({ color: 0xf2f5fa, metalness: .55, roughness: .24 }), dark = new T.MeshStandardMaterial({ color: 0x27313f, metalness: .7, roughness: .35 }), glow = new T.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.1 });
    var at = function (b) { return b.getWorldPosition(new T.Vector3()); };
    var fix = function (bone, geo, m, pos, quat) { var o = new T.Mesh(geo, m); o.position.copy(pos); if (quat) o.quaternion.copy(quat); o.castShadow = true; h.root.add(o); o.updateMatrixWorld(true); bone.attach(o); return o; };
    var limb = function (a, b, r, m) { var A = find(a), B = find(b); if (!A || !B) return; var p = at(A), q = at(B), dir = q.clone().sub(p), len = dir.length(); var quat = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()); fix(A, new T.CapsuleGeometry(r * SK, Math.max(.02, len - r * SK * 1.6), 4, 12), m, p.clone().add(q).multiplyScalar(.5), quat); fix(A, new T.SphereGeometry(r * SK * .92, 12, 10), dark, p); };
    ['L', 'R'].forEach(function (s) {
      limb(new RegExp(s + '[ _]?Thigh$'), new RegExp(s + '[ _]?Calf$'), .075, shell);
      limb(new RegExp(s + '[ _]?Calf$'), new RegExp(s + '[ _]?Foot$'), .06, shell);
      limb(new RegExp(s + '[ _]?UpperArm$'), new RegExp(s + '[ _]?Forearm$'), .052, shell);
      limb(new RegExp(s + '[ _]?Forearm$'), new RegExp(s + '[ _]?Hand$'), .043, shell);
      var hand = find(new RegExp(s + '[ _]?Hand$')); if (hand) fix(hand, new T.SphereGeometry(.052 * SK, 12, 10), dark, at(hand));
      var foot = find(new RegExp(s + '[ _]?Foot$')); if (foot) fix(foot, new T.BoxGeometry(.12 * SK, .07 * SK, .24 * SK), dark, at(foot).add(new T.Vector3(0, -.03, .1)));
    });
    var pelvis = find(/Pelvis$/), spine = find(/Spine1$/) || find(/Spine$/), head = find(/Head$/);
    if (pelvis) fix(pelvis, new T.CapsuleGeometry(.1 * SK, .12 * SK, 4, 14), dark, at(pelvis), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI / 2));
    if (spine) { var c = at(spine).add(new T.Vector3(0, .1 * SK, 0)); var chest = fix(spine, new T.CapsuleGeometry(.15 * SK, .16 * SK, 6, 16), shell, c); chest.scale.z *= .72; fix(spine, new T.SphereGeometry(.045 * SK, 14, 12), glow, c.clone().add(new T.Vector3(0, .05 * SK, .112 * SK))); fix(spine, new T.CylinderGeometry(.06 * SK, .08 * SK, .16 * SK, 12), dark, c.clone().add(new T.Vector3(0, -.2 * SK, 0))); }
    if (head) { var hp = at(head).add(new T.Vector3(0, .09 * SK, 0)); fix(head, new T.SphereGeometry(.125 * SK, 24, 18), shell, hp); var visor = fix(head, new T.SphereGeometry(.098 * SK, 20, 14), dark, hp.clone().add(new T.Vector3(0, 0, .045 * SK))); visor.scale.y *= .62; [-.04, .04].forEach(function (x) { fix(head, new T.SphereGeometry(.018 * SK, 10, 8), glow, hp.clone().add(new T.Vector3(x * SK, .005, .14 * SK))); }); fix(head, new T.CylinderGeometry(.006 * SK, .006 * SK, .1 * SK, 6), dark, hp.clone().add(new T.Vector3(0, .16 * SK, 0))); fix(head, new T.SphereGeometry(.022 * SK, 10, 8), glow, hp.clone().add(new T.Vector3(0, .22 * SK, 0))); }
    h.robot = true; return h;
  }
  function plazaPoint() { var a = Math.random() * 6.283, r = 6 + Math.random() * 8; return new T.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r); }
  var LINES = [['SUHAS GROUP-এ স্বাগতম!', 'ধন্যবাদ! আজ কোন app খুলবেন?'], ['নতুন চাকরির খবর দেখেছেন?', 'Jobs building-এ tap করলেই পাবেন।'], ['Suhas Net-এ আজ কী নতুন?', 'নতুন post আর বন্ধুরা অপেক্ষা করছে।'], ['Quality report দরকার?', 'Quality Department-এ সব tool আছে।'], ['আমি robot, সাহায্য করতে প্রস্তুত।', 'চলুন, একসাথে কাজ করি।']];
  /* voice: the Android app speaks through the phone's own engine, browsers through speechSynthesis */
  var native_ = function () { return window.SuhasApp && typeof window.SuhasApp.speak === 'function'; };
  function canSpeak() { return native_() || !!(window.speechSynthesis && window.SpeechSynthesisUtterance); }
  function hush() { try { if (native_()) window.SuhasApp.stopSpeaking(); else if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {} }
  function speak(text, pitch) {
    if (!R.voice) return;
    try {
      if (native_()) { window.SuhasApp.speak(String(text), pitch); return; }
      var u = new SpeechSynthesisUtterance(text); u.lang = 'bn-BD'; u.pitch = pitch; u.rate = 1;
      var v = window.speechSynthesis.getVoices().filter(function (x) { return /^bn/i.test(x.lang); })[0]; if (v) u.voice = v;
      window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
    } catch (e) { console.warn('voice', e); }
  }
  function crew() {
    var list = [];
    MALE.concat(FEMALE).forEach(function (m, i) { var h = person(m, i >= MALE.length); if (h) list.push({ h: h, name: i >= MALE.length ? 'Team member' : 'Colleague' }); });
    var nR = R.lite ? 3 : 5;
    for (var k = 0; k < nR; k++) { var rb = robot([0x22d3ee, 0xf59e0b, 0x34d399, 0xa78bfa, 0xfb7185][k]); if (rb) list.push({ h: rb, name: 'Suhas Robot ' + (k + 1) }); }
    list.forEach(function (a, i) {
      var an = i / list.length * 6.283; a.h.root.position.set(Math.cos(an) * 9.5, 0, Math.sin(an) * 9.5); R.people.add(a.h.root);
      a.bub = bubble(); a.bub.position.set(0, 2.7 * SK, 0); a.h.root.add(a.bub); a.path = []; a.wait = Math.random() * 3; a.cool = i * 1.5; R.agents.push(a);
    });
  }
  function face(a, v, dt) { var y = Math.atan2(v.x - a.h.root.position.x, v.z - a.h.root.position.z), d = y - a.h.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); a.h.root.rotation.y += d * Math.min(1, dt * 6); }
  function walk(a, dt) {
    var p = a.h.root.position, to = a.path[0], dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), step = 1.5 * dt;
    if (d <= step) { p.set(to.x, 0, to.z); a.path.shift(); return; }
    face(a, to, dt); p.x += dx / d * step; p.z += dz / d * step; a.h.play('walk'); if (a.h.acts.walk) a.h.acts.walk.timeScale = 1.5 / (1.02 * SK);
  }
  function go_(a, to) { var mid = a.h.root.position.clone().add(to).multiplyScalar(.5); a.path = mid.length() < 7 ? [mid.lengthSq() > .2 ? mid.setLength(8.5) : new T.Vector3(8.5, 0, 0), to] : [to]; }
  function end(c) { [c.a, c.b].forEach(function (x) { x.chat = null; x.bub.visible = false; x.h.play('idle'); x.wait = 1 + Math.random() * 2; x.cool = 10 + Math.random() * 10; }); R.chats.splice(R.chats.indexOf(c), 1); }
  function behave(dt) {
    R.next -= dt;
    if (R.next <= 0 && R.chats.length < 1) {
      R.next = 2;
      var free = R.agents.filter(function (a) { return !a.chat && !(a.cool > 0); });
      if (free.length > 1) {
        var a = free[Math.floor(Math.random() * free.length)], b = free.filter(function (x) { return x !== a; }).sort(function (x, y) { return x.h.root.position.distanceTo(a.h.root.position) - y.h.root.position.distanceTo(a.h.root.position); })[0];
        var mid = a.h.root.position.clone().add(b.h.root.position).multiplyScalar(.5); if (mid.length() < 7) mid.setLength(8.5); if (mid.length() > 14) mid.setLength(12);
        var tan = new T.Vector3(-mid.z, 0, mid.x).normalize(); go_(a, mid.clone().addScaledVector(tan, 1.05)); go_(b, mid.clone().addScaledVector(tan, -1.05));
        var c = { a: a, b: b, step: -1, t: 0, age: 0, lines: LINES[Math.floor(Math.random() * LINES.length)] }; a.chat = b.chat = c; R.chats.push(c);
      }
    }
    R.chats.slice().forEach(function (c) {
      c.age += dt;
      if (c.a.path.length || c.b.path.length) { if (c.age > 40) end(c); return; }
      face(c.a, c.b.h.root.position, dt); face(c.b, c.a.h.root.position, dt); c.t -= dt;
      if (c.t <= 0) { c.step++; if (c.step >= c.lines.length) return end(c); var who = c.step ? c.b : c.a, other = c.step ? c.a : c.b; other.bub.visible = false; who.bub.userData.say(who.name, c.lines[c.step]); speak(c.lines[c.step], who.h.robot ? .7 : who.h.female ? 1.25 : .95); who.h.play('talk'); other.h.play('idle'); c.t = R.voice ? 5.2 : 4.2; }
    });
    R.agents.forEach(function (a) {
      if (a.cool > 0) a.cool -= dt;
      if (a.path.length) walk(a, dt);
      else if (!a.chat) { a.h.play('idle'); a.wait -= dt; if (a.wait <= 0) { go_(a, plazaPoint()); a.wait = 2 + Math.random() * 4; } }
      a.h.mix.update(dt);
    });
  }
  var HOME = { th: .3, ph: 1.19, d: 56, x: 0, z: -8 };
  function placeCam() { var c = R.cam, v = R.view; c.position.set(v.x + v.d * Math.sin(v.ph) * Math.sin(v.th), v.d * Math.cos(v.ph) + 1, v.z + v.d * Math.sin(v.ph) * Math.cos(v.th)); c.lookAt(v.x, 4.5, v.z); }
  function resize() { var w = R.box.clientWidth; if (!w) return; var h = Math.round(Math.max(380, Math.min(window.innerHeight * .66, w * 1.28))); R.canvas.style.height = h + 'px'; R.renderer.setSize(w, h, false); R.cam.aspect = w / h; R.cam.updateProjectionMatrix(); }
  function open_(k) { for (var i = 0; i < PLACES.length; i++) if (PLACES[i].k === k) { location.href = PLACES[i].app.href; return; } }
  function doPick(e) {
    var r = R.canvas.getBoundingClientRect(), rc = new T.Raycaster();
    rc.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), R.cam);
    var hits = rc.intersectObjects(R.pick, true);
    for (var i = 0; i < hits.length; i++) { var o = hits[i].object; while (o) { if (o.userData && o.userData.room) return open_(o.userData.room); o = o.parent; } }
  }
  function bindInput() {
    var cv = R.canvas, ptrs = {}, down = null;
    cv.style.touchAction = 'pan-y'; // one finger up/down still scrolls the page
    cv.addEventListener('pointerdown', function (e) { ptrs[e.pointerId] = { x: e.clientX, y: e.clientY }; down = { x: e.clientX, y: e.clientY, t: Date.now(), n: Object.keys(ptrs).length }; });
    cv.addEventListener('pointermove', function (e) {
      var p = ptrs[e.pointerId]; if (!p) return; var ids = Object.keys(ptrs), v = R.view;
      if (ids.length === 1) { v.th -= (e.clientX - p.x) * .008; R.idle = 0; }
      else if (ids.length === 2) { var o = ptrs[ids.filter(function (i) { return +i !== e.pointerId; })[0]], d0 = Math.hypot(p.x - o.x, p.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y); v.d = Math.max(14, Math.min(95, v.d * (d0 / Math.max(20, d1)))); R.idle = 0; }
      ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
    });
    function up(e) { var moved = down ? Math.hypot(e.clientX - down.x, e.clientY - down.y) : 99; if (down && down.n === 1 && moved < 8 && Date.now() - down.t < 600 && e.type === 'pointerup') doPick(e); delete ptrs[e.pointerId]; if (!Object.keys(ptrs).length) down = null; }
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }
  function frame(ts) {
    requestAnimationFrame(frame);
    var vr = R.canvas.getBoundingClientRect();
    if (document.hidden || !vr.width || vr.bottom < 0 || vr.top > window.innerHeight) { if (R.lt) hush(); R.lt = 0; return; }
    var t = ts / 1000, dt = R.lt ? Math.min(.05, t - R.lt) : .016; R.lt = t;
    R.idle += dt; if (R.idle > 6) R.view.th += dt * .025;
    R.tick.forEach(function (f) { f(t, dt); });
    R.clouds.forEach(function (c) { c.position.x += dt * 1.1; if (c.position.x > 220) c.position.x = -220; });
    behave(dt); placeCam(); R.renderer.render(R.scene, R.cam);
  }
  window.SG_WORLD = {
    start: function (box, canvas) {
      D = window.WORLD_DATA;
      var lite = !!((navigator.deviceMemory && navigator.deviceMemory <= 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4));
      var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite ? 1.25 : 2)); renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
      renderer.shadowMap.enabled = !lite; renderer.shadowMap.type = T.PCFSoftShadowMap;
      var scene = new T.Scene(); scene.fog = new T.Fog(0xd5e8fb, 110, 330); scene.add(new T.HemisphereLight(0xdcefff, 0x8fae6a, 1.5));
      var sun = new T.DirectionalLight(0xfff0d6, 2.3); sun.position.set(40, 55, 28); sun.castShadow = !lite;
      var sc = sun.shadow.camera; sc.left = sc.bottom = -52; sc.right = sc.top = 52; sc.near = 10; sc.far = 160; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .04; scene.add(sun);
      var cam = new T.PerspectiveCamera(46, 1, .5, 900), world = new T.Group(), people = new T.Group(); scene.add(world, people);
      R = { lite: lite, renderer: renderer, scene: scene, cam: cam, canvas: canvas, box: box, people: people, agents: [], chats: [], next: 3, idle: 0, pick: [], tick: [], view: { th: HOME.th, ph: HOME.ph, d: HOME.d, x: HOME.x, z: HOME.z } };
      R.clouds = sky(scene); R.tick.push(land(world), river(world), roads(world, lite), nature(world, lite));
      PLACES.forEach(function (p) { building(p, world, R.pick); }); suburbs(world, lite);
      bindInput(); resize(); if (window.ResizeObserver) new ResizeObserver(resize).observe(box);
      loadModels().then(crew); requestAnimationFrame(frame);
      return { canSpeak: canSpeak, voice: function (on) { R.voice = !!on; if (on) speak('SUHAS GROUP-এ স্বাগতম! আমরা আপনার AI team।', .9); else hush(); }, reset: function () { R.view.th = HOME.th; R.view.d = HOME.d; }, zoom: function (k) { R.view.d = Math.max(14, Math.min(95, R.view.d * k)); R.idle = 0; }, _r: R };
    }
  };
})();

