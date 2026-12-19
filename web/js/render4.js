// Minifolk Market Run — the Ultra picture, for a PC (0.5). The quality setting of that name draws everything sharper
// and puts more traffic on the streets; this file adds what only a desktop has the muscle for: shadows that swing round
// with the sun, cloud shadows drifting over the city, light glinting on the water, exhaust, headlight beams and tail
// lights, rain splashing on the ground, birds, and a soft darkening towards the corners of the screen.
'use strict';

const IS_PC = typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches && !/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const GFX = { ultra: false, puffs: [], flocks: [], clouds: null, cl: 0, flockT: 8, blob: null, cone: null, red: null, vig: null };

function gfxSprites() {
  if (GFX.blob) return;
  let c = GFX.blob = newCanvas(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 6, 64, 64, 64);
  gr.addColorStop(0, 'rgba(22,28,52,1)'); gr.addColorStop(0.5, 'rgba(22,28,52,.6)'); gr.addColorStop(1, 'rgba(22,28,52,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  // a headlight beam, shining along +x from the middle of its left edge
  c = GFX.cone = newCanvas(160, 96); g = c.getContext('2d');
  gr = g.createLinearGradient(0, 0, 160, 0); gr.addColorStop(0, 'rgba(255,238,176,.9)'); gr.addColorStop(0.3, 'rgba(255,228,150,.4)'); gr.addColorStop(1, 'rgba(255,220,140,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, 38); g.lineTo(160, 0); g.lineTo(160, 96); g.lineTo(0, 58); g.closePath(); g.fill();
  g.globalCompositeOperation = 'destination-in'; gr = g.createLinearGradient(0, 0, 0, 96); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 160, 96);
  c = GFX.red = newCanvas(32, 32); g = c.getContext('2d'); gr = g.createRadialGradient(16, 16, 1, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,90,70,1)'); gr.addColorStop(0.4, 'rgba(255,50,40,.5)'); gr.addColorStop(1, 'rgba(255,40,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  c = GFX.vig = newCanvas(256, 256); g = c.getContext('2d'); gr = g.createRadialGradient(128, 128, 84, 128, 128, 184);
  gr.addColorStop(0, 'rgba(26,16,8,0)'); gr.addColorStop(1, 'rgba(26,16,8,.36)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
}
const gfxMotor = v => v.kind !== 'bike' && v.kind !== 'trike';

// ---------------------------------------------------------------- once a frame: everything that drifts
function ultraTick(dt) {
  gfxSprites();
  const z = CAM.z, V = R.view, wx = S.wx ? S.wx.k : 'clear', night = R.night || 0, on = typeof SET === 'undefined' || SET.weather !== false;
  // clouds: a handful of big shadows on the wind
  if (!GFX.clouds) { GFX.clouds = []; for (let i = 0; i < 11; i++) GFX.clouds.push({ x: hash2(i, 3, 61) * (MW * T + 4000) - 2000, y: hash2(i, 5, 67) * (MH * T + 3000) - 1500, r: 620 + hash2(i, 7, 71) * 900, q: 0.62 + hash2(i, 9, 73) * 0.3 }); }
  const want = !on ? 0 : wx === 'cloud' ? 1 : wx === 'clear' ? 0.6 : 0;
  GFX.cl += clamp(want - GFX.cl, -dt * 0.15, dt * 0.15);
  for (const c of GFX.clouds) { c.x += 19 * dt; c.y += 5 * dt; if (c.x - c.r > MW * T + 2000) c.x = -2000 - c.r; if (c.y - c.r > MH * T + 1500) c.y = -1500 - c.r; }
  // exhaust from anything with a big engine
  for (let i = GFX.puffs.length - 1; i >= 0; i--) { const p = GFX.puffs[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.t >= p.life) GFX.puffs.splice(i, 1); }
  if (z > 0.3 && GFX.puffs.length < 150) for (const list of [CARS, VEHS]) for (const v of list) {
    if (!v.route || v.v < 30 || v.len < 70 || !gfxMotor(v) || (v.w && v.w.mods && v.w.mods.ev) || Math.random() > dt * 6 || !inView(v.x, v.y, 60)) continue;
    const bx = v.x - Math.cos(v.a) * v.len * 0.48, by = v.y - Math.sin(v.a) * v.len * 0.48;
    GFX.puffs.push({ x: bx + (Math.random() - 0.5) * 4, y: by + (Math.random() - 0.5) * 4, vx: -Math.cos(v.a) * 12 + 6, vy: -Math.sin(v.a) * 12 - 9, t: 0, life: 0.8 + Math.random() * 0.5 });
  }
  // birds: now and then a skein crosses whatever you are looking at
  for (let i = GFX.flocks.length - 1; i >= 0; i--) { const f = GFX.flocks[i]; f.x += f.vx * dt; f.y += f.vy * dt; f.left -= Math.hypot(f.vx, f.vy) * dt; if (f.left <= 0) GFX.flocks.splice(i, 1); }
  GFX.flockT -= dt;
  if (GFX.flockT <= 0 && GFX.flocks.length < 2 && night < 0.2 && R.wet < 0.3 && V) {
    GFX.flockT = 14 + Math.random() * 26;
    const a = Math.random() * TAU, w = V.x1 - V.x0, h = V.y1 - V.y0, diag = Math.hypot(w, h), side = (Math.random() - 0.5) * Math.min(w, h) * 0.6, sp = clamp(170 / Math.sqrt(z), 150, 420);
    GFX.flocks.push({ x: CAM.x - Math.cos(a) * (diag / 2 + 160) - Math.sin(a) * side, y: CAM.y - Math.sin(a) * (diag / 2 + 160) + Math.cos(a) * side, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, a, n: 5 + Math.floor(Math.random() * 6), left: diag + 700, seed: Math.random() * 100 });
  }
}

// ---------------------------------------------------------------- on the ground
// sunlight on the river and the sea: every so many tiles a glint that comes and goes
function drawGlints(ctx) {
  const z = CAM.z, V = R.view, night = R.night || 0, lit = (1 - night * 0.75) * (1 - (R.grey || 0) * 0.6); if (lit < 0.08 || z < 0.07) return;
  const st = z > 0.5 ? 1 : z > 0.25 ? 2 : z > 0.12 ? 3 : 5, tl = W.tiles;
  const x0 = Math.max(0, Math.floor(V.x0 / T / st) * st), x1 = Math.min(MW - 1, Math.ceil(V.x1 / T)), y0 = Math.max(0, Math.floor(V.y0 / T / st) * st), y1 = Math.min(MH - 1, Math.ceil(V.y1 / T));
  ctx.fillStyle = night > 0.5 ? '#dfe9ff' : '#ffffff';
  const len = clamp(13 / Math.pow(z, 0.75), 12, 60), th = clamp(2 / z, 2, 12);
  for (let y = y0; y <= y1; y += st) for (let x = x0; x <= x1; x += st) {
    if (tl[y * MW + x] !== GT.WATER) continue;
    const h = hash2(x, y, 83); if (h > 0.42) continue;
    const tw = Math.sin(R.t * (0.9 + h * 2.2) + h * 60); if (tw < 0.2) continue;
    const gx = (x + hash2(x, y, 85)) * T + Math.sin(R.t * 0.5 + h * 30) * 6, gy = (y + hash2(x, y, 87)) * T, l = len * (0.5 + h * 1.6);
    ctx.globalAlpha = (tw - 0.2) * 0.85 * lit;
    ctx.fillRect(gx - l / 2, gy, l, th); if (h < 0.16) ctx.fillRect(gx - l * 0.2, gy + th * 2.4, l * 0.55, th * 0.8);
  }
  ctx.globalAlpha = 1;
}
// every vehicle throws a shadow away from the sun: long to the west in the morning, long to the east at tea time
function drawVehShadows(ctx) {
  const night = R.night || 0, a = (1 - night) * (1 - (R.grey || 0) * 0.55) * 0.32; if (a < 0.02) return;
  const f = typeof SET !== 'undefined' && !SET.dayNight ? 0.42 : S.day % 1, s = Math.sin((f - 0.5) * TAU), ox = s * 15, oy = 5 + Math.abs(s) * 5;
  ctx.fillStyle = `rgba(26,18,10,${a.toFixed(3)})`;
  for (const list of [CARS, VEHS]) for (const v of list) {
    if (!inView(v.x, v.y, 90)) continue;
    const small = !gfxMotor(v) || v.kind === 'scooter', hw = small ? 6 : v.len > 100 ? 15 : 13, hl = v.len * (small ? 0.36 : 0.47);
    ctx.save(); ctx.translate(v.x + ox, v.y + oy); ctx.rotate(v.a); ctx.beginPath(); ctx.roundRect(-hl, -hw, hl * 2, hw * 2, small ? 5 : 7); ctx.fill(); ctx.restore();
  }
}
function drawPuffs(ctx) {
  if (!GFX.puffs.length) return;
  ctx.fillStyle = '#8a868e';
  for (const p of GFX.puffs) { const u = p.t / p.life; ctx.globalAlpha = 0.3 * (1 - u) * (1 - u * 0.3); ctx.beginPath(); ctx.arc(p.x, p.y, 2.6 + u * 8, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
}
// at night: a beam ahead of everything with an engine, and two red lights behind
function drawBeams(ctx, night) {
  ctx.globalCompositeOperation = 'lighter';
  for (const list of [CARS, VEHS]) for (const v of list) {
    if (!v.route || !gfxMotor(v) || !inView(v.x, v.y, 220)) continue;
    const h = v.len * 0.5;
    ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(v.a);
    ctx.globalAlpha = night * 0.42; ctx.drawImage(GFX.cone, h - 6, -40, 168, 80);
    ctx.globalAlpha = night * 0.9; ctx.drawImage(GFX.red, -h - 9, -14, 15, 15); ctx.drawImage(GFX.red, -h - 9, -1, 15, 15);
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}
// rain landing: rings that open and fade wherever there is open ground on the screen
function drawSplashes(ctx) {
  const wet = R.wet || 0, z = CAM.z; if (wet < 0.05 || z < 0.3 || (typeof SET !== 'undefined' && SET.weather === false)) return;
  const V = R.view, n = Math.round(70 * wet), w = V.x1 - V.x0, h = V.y1 - V.y0, roofOff = R.roofA < 0.5;
  ctx.strokeStyle = '#e6f0fa'; ctx.lineWidth = 1.1 / Math.max(0.6, z);
  for (let i = 0; i < n; i++) {
    const p = R.t / 0.55 + hash2(i, 1, 91), k = Math.floor(p), u = p - k, x = V.x0 + hash2(i, k, 93) * w, y = V.y0 + hash2(k, i, 95) * h;
    if (roofOff && (inside(...tileOf(x, y)) || inOffice(x, y))) continue;
    const r = (1.5 + u * 6.5) / Math.max(0.6, z);
    ctx.globalAlpha = (1 - u) * 0.55; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.45, 0, 0, TAU); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- overhead
function drawCloudShadows(ctx, night) {
  const z = CAM.z, k = GFX.cl * (1 - night) * (z < 0.5 ? 1 : clamp(1 - (z - 0.5) / 0.6, 0.35, 1)); if (k < 0.02 || !GFX.clouds) return;
  ctx.globalAlpha = 0.3 * k;
  for (const c of GFX.clouds) { if (!inView(c.x, c.y, c.r)) continue; ctx.drawImage(GFX.blob, c.x - c.r, c.y - c.r * c.q, c.r * 2, c.r * 2 * c.q); }
  ctx.globalAlpha = 1;
}
function drawBirds(ctx, night) {
  if (!GFX.flocks.length || night > 0.5) return;
  const z = CAM.z, s = clamp(1 / Math.pow(z, 0.75), 1, 4.2);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const f of GFX.flocks) {
    if (!inView(f.x, f.y, 500 * s)) continue;
    ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a); ctx.scale(s, s);
    for (let pass = 0; pass < 2; pass++) {
      // their shadows first, well below them, then the birds
      ctx.save(); if (!pass) { ctx.rotate(-f.a); ctx.translate(26, 38); ctx.rotate(f.a); }
      ctx.strokeStyle = pass ? 'rgba(52,40,34,.9)' : 'rgba(26,18,10,.13)'; ctx.lineWidth = pass ? 1.7 : 2.6; ctx.beginPath();
      for (let i = 0; i < f.n; i++) {
        const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1, bx = -row * 17 + Math.sin(R.t * 1.3 + i + f.seed) * 2, by = side * row * 13 + Math.cos(R.t * 1.1 + i * 2 + f.seed) * 2;
        const fl = Math.sin(R.t * 9.5 + i * 1.7 + f.seed), span = 7.5 * (0.6 + 0.4 * Math.abs(fl)), sweep = 2.5 + fl * 2.5;
        ctx.moveTo(bx - sweep, by - span); ctx.quadraticCurveTo(bx + 1.5, by - span * 0.4, bx, by); ctx.quadraticCurveTo(bx + 1.5, by + span * 0.4, bx - sweep, by + span);
      }
      ctx.stroke(); ctx.restore();
    }
    ctx.restore();
  }
}
// the corners of the screen fall away a little, like a photograph
function drawVignette(ctx) {
  if (!GFX.vig) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(GFX.vig, 0, 0, R.cv.width, R.cv.height);
}
;(window.__stage = window.__stage || []).push('render4.js loaded');
