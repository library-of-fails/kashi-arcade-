/*
  KASHI ARCADE — interactive night sky
  Usage: <script src="./sky.js" data-mode="calm"></script>   (home page, quiet)
         <script src="../sky.js" data-mode="full"></script>  (owner page, lively)

  - Stars drift with a depth parallax that follows the pointer
  - Stars near the pointer connect to it like a constellation
  - Sweeping the pointer through a star knocks it loose as a shooting star
  - Click / tap anywhere on empty sky to launch a shooting star + ripple
  - window.KASHI_SKY.wish() fires a volley of shooting stars
*/
(function () {
  'use strict';

  var script = document.currentScript;
  var full = ((script && script.getAttribute('data-mode')) || 'calm') === 'full';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var canvas = document.createElement('canvas');
  canvas.id = 'kashiSky';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block';
  if (document.body) document.body.insertBefore(canvas, document.body.firstChild);
  else document.addEventListener('DOMContentLoaded', function () { document.body.insertBefore(canvas, document.body.firstChild); });

  var ctx = canvas.getContext('2d');
  var w = 0, h = 0, dpr = 1;
  var stars = [], bolts = [], sparks = [], rings = [];
  var P = { x: -999, y: -999, dx: 0, dy: 0, speed: 0, active: false, sx: 0, sy: 0 };
  var lastKnock = 0, nextAuto = 0;

  var WHITE = '255,255,255', SAND = '233,214,170', RED = '226,70,59', GREEN = '127,207,156';
  var STAR_COLORS = [WHITE, WHITE, WHITE, WHITE, SAND, SAND, RED, GREEN];

  function rnd(a, b) { return Math.random() * (b - a) + a; }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }

  function makeStar(now) {
    var z = rnd(0.25, 1);
    return {
      x: rnd(0, w), y: rnd(0, h), z: z,
      r: rnd(0.5, 1.7) * (0.6 + z * 0.6),
      ph: rnd(0, 6.28), sp: rnd(0.0006, 0.0022),
      c: pick(STAR_COLORS), born: now === undefined ? -1e9 : now
    };
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var count = Math.min(full ? 260 : 150, Math.floor((w * h) / (full ? 5200 : 9000)));
    stars = [];
    for (var i = 0; i < count; i++) stars.push(makeStar());
    if (reduce) drawStatic();
  }

  function drawStatic() {
    ctx.clearRect(0, 0, w, h);
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, 6.283);
      ctx.fillStyle = 'rgba(' + s.c + ',0.7)';
      ctx.fill();
    }
  }

  function boltColor() {
    var r = Math.random();
    return r < 0.62 ? SAND : r < 0.82 ? WHITE : r < 0.93 ? RED : GREEN;
  }

  function spawnAuto(fast, i, n) {
    var dir = Math.random() < 0.65 ? 1 : -1;
    var ang = rnd(0.45, 0.85);
    var speed = fast ? rnd(15, 21) : rnd(9, 15);
    var x = fast ? ((i + 0.5) / n) * w * 0.9 - 60 : (dir === 1 ? rnd(-40, w * 0.7) : rnd(w * 0.3, w + 40));
    var y = fast ? rnd(-40, h * 0.22) : rnd(-40, h * 0.45);
    bolts.push({
      x: x, y: y, vx: Math.cos(ang) * speed * (fast ? 1 : dir), vy: Math.sin(ang) * speed,
      life: 1, decay: fast ? 0.009 : rnd(0.008, 0.014),
      len: fast ? rnd(200, 300) : rnd(110, 220), w: fast ? rnd(1.8, 2.8) : rnd(1.1, 2.1), col: boltColor()
    });
  }

  function launchFrom(x, y) {
    var ang = rnd(0.5, 0.9);
    bolts.push({
      x: x, y: y, vx: Math.cos(ang) * 14, vy: Math.sin(ang) * 14,
      life: 1, decay: 0.014, len: 170, w: 2.4, col: boltColor()
    });
    rings.push({ x: x, y: y, r: 4, life: 1 });
    var n = full ? 22 : 10;
    for (var i = 0; i < n; i++) {
      var a = (Math.PI * 2 * i) / n, sp = rnd(0.7, 2.8);
      sparks.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, decay: 0.025, r: rnd(0.8, 1.9), col: pick([WHITE, SAND, SAND, RED, GREEN]) });
    }
  }

  function knock(s, x, y, t) {
    var len = Math.hypot(P.dx, P.dy) || 1;
    var ux = P.dx / len, uy = P.dy / len;
    bolts.push({
      x: x, y: y, vx: ux * 5 + 2, vy: uy * 4 + 6.5,
      life: 1, decay: 0.017, len: 95, w: s.r * 1.3 + 0.6, col: s.c
    });
    s.x = rnd(0, w); s.y = rnd(0, h);
    s.born = t + rnd(600, 2600);
    lastKnock = t;
  }

  function drawBolt(b) {
    var sp = Math.hypot(b.vx, b.vy) || 1;
    var ux = b.vx / sp, uy = b.vy / sp;
    var L = b.len * (0.35 + 0.65 * b.life);
    var tx = b.x - ux * L, ty = b.y - uy * L;
    var g = ctx.createLinearGradient(b.x, b.y, tx, ty);
    g.addColorStop(0, 'rgba(255,255,255,' + b.life + ')');
    g.addColorStop(0.35, 'rgba(' + b.col + ',' + (b.life * 0.75) + ')');
    g.addColorStop(1, 'rgba(' + b.col + ',0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = b.w;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.shadowColor = 'rgba(' + b.col + ',1)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = 'rgba(255,255,255,' + b.life + ')';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.w * 0.9, 0, 6.283); ctx.fill();
    ctx.shadowBlur = 0;
  }

  var lastT = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    var k = Math.min(3, Math.max(0.4, (t - (lastT || t)) / 16.667));
    lastT = t;
    if (!nextAuto) nextAuto = t + 1200;

    ctx.clearRect(0, 0, w, h);

    // smooth parallax toward the pointer
    var tx = P.active ? (P.x / w - 0.5) * 2 : 0;
    var ty = P.active ? (P.y / h - 0.5) * 2 : 0;
    P.sx += (-tx - P.sx) * 0.04 * k;
    P.sy += (-ty - P.sy) * 0.04 * k;

    // soft glow under the pointer
    if (full && P.active) {
      var gr = ctx.createRadialGradient(P.x, P.y, 0, P.x, P.y, 110);
      gr.addColorStop(0, 'rgba(233,214,170,0.10)');
      gr.addColorStop(1, 'rgba(233,214,170,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(P.x - 110, P.y - 110, 220, 220);
    }

    var R = full ? 150 : 120;
    var near = [];

    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var x = s.x + P.sx * 30 * s.z;
      var y = s.y + P.sy * 20 * s.z;
      var fade = Math.min(1, Math.max(0, (t - s.born) / 1200));
      if (fade <= 0) continue;
      var a = (0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * s.sp * 6 + s.ph))) * fade;
      var glow = s.r > 1.15;
      if (glow) { ctx.shadowColor = 'rgba(' + s.c + ',1)'; ctx.shadowBlur = 6; }
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, 6.283);
      ctx.fillStyle = 'rgba(' + s.c + ',' + a + ')';
      ctx.fill();
      if (glow) ctx.shadowBlur = 0;

      if (P.active) {
        var d = Math.hypot(x - P.x, y - P.y);
        if (d < R) near.push({ x: x, y: y, d: d });
        if (d < 15 && P.speed > 4 && t - lastKnock > 70) knock(s, x, y, t);
      }
    }

    // constellation lines
    if (near.length) {
      near.sort(function (a, b) { return a.d - b.d; });
      var n = near.slice(0, 9);
      ctx.lineWidth = 1;
      for (var j = 0; j < n.length; j++) {
        ctx.strokeStyle = 'rgba(233,214,170,' + ((1 - n[j].d / R) * 0.5) + ')';
        ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(n[j].x, n[j].y); ctx.stroke();
        for (var m = j + 1; m < n.length; m++) {
          var dd = Math.hypot(n[j].x - n[m].x, n[j].y - n[m].y);
          if (dd < R * 0.7) {
            ctx.strokeStyle = 'rgba(255,255,255,' + ((1 - dd / (R * 0.7)) * 0.16) + ')';
            ctx.beginPath(); ctx.moveTo(n[j].x, n[j].y); ctx.lineTo(n[m].x, n[m].y); ctx.stroke();
          }
        }
      }
    }

    // automatic shooting stars
    if (t > nextAuto) {
      spawnAuto(false);
      nextAuto = t + (full ? rnd(1400, 3200) : rnd(5000, 10000));
    }

    for (var bi = bolts.length - 1; bi >= 0; bi--) {
      var b = bolts[bi];
      b.x += b.vx * k; b.y += b.vy * k; b.life -= b.decay * k;
      if (b.life <= 0 || b.x > w + 300 || b.x < -300 || b.y > h + 300) { bolts.splice(bi, 1); continue; }
      drawBolt(b);
    }

    // ripples
    for (var ri = rings.length - 1; ri >= 0; ri--) {
      var rg = rings[ri];
      rg.r += 2.6 * k; rg.life -= 0.022 * k;
      if (rg.life <= 0) { rings.splice(ri, 1); continue; }
      ctx.strokeStyle = 'rgba(233,214,170,' + (rg.life * 0.6) + ')';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, 6.283); ctx.stroke();
    }

    // sparks (cursor trail and click bursts)
    for (var si = sparks.length - 1; si >= 0; si--) {
      var sp = sparks[si];
      sp.x += sp.vx * k; sp.y += sp.vy * k; sp.vx *= 0.97; sp.vy *= 0.97; sp.life -= sp.decay * k;
      if (sp.life <= 0) { sparks.splice(si, 1); continue; }
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r * sp.life, 0, 6.283);
      ctx.fillStyle = 'rgba(' + sp.col + ',' + sp.life + ')';
      ctx.fill();
    }
  }

  function wish() {
    if (reduce) return;
    var n = 9;
    for (var i = 0; i < n; i++) (function (i) { setTimeout(function () { spawnAuto(true, i, n); }, i * 140); })(i);
  }
  window.KASHI_SKY = { wish: wish };

  if (reduce) { resize(); window.addEventListener('resize', resize); return; }

  window.addEventListener('pointermove', function (e) {
    var dx = e.clientX - P.x, dy = e.clientY - P.y;
    P.speed = P.active ? Math.hypot(dx, dy) : 0;
    P.dx = dx; P.dy = dy; P.x = e.clientX; P.y = e.clientY; P.active = true;
    if (P.speed > 1 && sparks.length < 160) {
      var c = full ? 2 : 1;
      for (var i = 0; i < c; i++) {
        sparks.push({ x: P.x + rnd(-3, 3), y: P.y + rnd(-3, 3), vx: rnd(-0.4, 0.4), vy: rnd(0.2, 0.9), life: 1, decay: 0.03, r: rnd(0.7, 1.7), col: pick([WHITE, SAND, SAND, RED, GREEN]) });
      }
    }
  }, { passive: true });

  document.addEventListener('pointerout', function (e) { if (!e.relatedTarget) P.active = false; });
  document.addEventListener('pointerup', function (e) { if (e.pointerType && e.pointerType !== 'mouse') P.active = false; });

  window.addEventListener('pointerdown', function (e) {
    if (e.target && e.target.closest && e.target.closest('a,button,input,select,textarea,label,audio,summary')) return;
    launchFrom(e.clientX, e.clientY);
  }, { passive: true });

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
})();
