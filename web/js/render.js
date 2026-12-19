// Minifolk Market Run — the picture. The ground and everything that never moves is painted once into square tiles of
// canvas at several levels of detail; everything that moves, and the warehouse with its lift-off roof, is drawn on top.
'use strict';

const CAM = { x: (LX0 + IX0 + 5) * T, y: (LY0 + IY0 + 4) * T, z: 0.6, vw: 800, vh: 600, dpr: 1, zMin: 0.05, zMax: 1.7, fly: null };
const R = { cv: null, ctx: null, chunks: new Map(), base: 2, dprCap: 2, cap: 30, tick: 0, t: 0, roofA: 0, fx: [], sel: null, hl: null, roof: null, roofKey: '', view: null, shadeMap: null, glow: null, wantBake: null };
const LTOP = 5, CH = 8, WALLH = 2 * T, ROOF_Z0 = 0.25, ROOF_Z1 = 0.4;
const FONT = '"Nunito","Varela Round","Trebuchet MS","Segoe UI",Roboto,system-ui,sans-serif';

// ---------------------------------------------------------------- the camera
function resizeView() {
  const cv = R.cv, vw = window.innerWidth, vh = window.innerHeight, native = Math.min(window.devicePixelRatio || 1, R.dprCap);
  // Ultra draws at least twice over and lets the screen average it down, up to about a 4K picture's worth of pixels
  const dpr = R.ss ? Math.max(native, Math.min(R.ss, Math.sqrt(9e6 / (vw * vh)))) : native;
  CAM.vw = vw; CAM.vh = vh; CAM.dpr = dpr;
  cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); cv.style.width = vw + 'px'; cv.style.height = vh + 'px';
  const a = vw / (MW * T), b = vh / (MH * T);
  CAM.zMin = Math.max(Math.min(a, b), 0.62 * Math.max(a, b));
  clampCam();
}
function clampCam() {
  CAM.z = clamp(CAM.z, CAM.zMin, CAM.zMax);
  const hw = CAM.vw / 2 / CAM.z, hh = CAM.vh / 2 / CAM.z, mw = MW * T, mh = MH * T;
  CAM.x = hw * 2 >= mw ? mw / 2 : clamp(CAM.x, hw, mw - hw);
  CAM.y = hh * 2 >= mh ? mh / 2 : clamp(CAM.y, hh, mh - hh);
}
const w2s = (x, y) => [(x - CAM.x) * CAM.z + CAM.vw / 2, (y - CAM.y) * CAM.z + CAM.vh / 2];
const s2w = (sx, sy) => [(sx - CAM.vw / 2) / CAM.z + CAM.x, (sy - CAM.vh / 2) / CAM.z + CAM.y];
function viewTarget(kind) {
  const fit = (x0, y0, x1, y1, pad) => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.min(CAM.vw / (x1 - x0), (CAM.vh - pad) / (y1 - y0)) });
  if (kind === 'warehouse') { const L = RT.L, t = fit(lotX(IX0 - 3.4), lotY(-0.3), lotX(IX0 + L.W + 3.2), lotY(IY0 + L.H + 0.6), 190); t.z = clamp(t.z, 0.2, 1.05); t.y += 18 / t.z; return t; }
  if (kind === 'city') { const t = fit(50 * T, 40 * T, 190 * T, 128 * T, 120); t.z = clamp(t.z * 1.35, CAM.zMin, 0.2); t.x = 118 * T; t.y = 88 * T; return t; }
  return { x: 128 * T, y: 96 * T, z: CAM.zMin };
}
function flyTo(t, dur) { CAM.fly = { x0: CAM.x, y0: CAM.y, z0: CAM.z, x1: t.x, y1: t.y, z1: clamp(t.z, CAM.zMin, CAM.zMax), t: 0, dur: dur || 1.1 }; }
function updateCam(dt) {
  const f = CAM.fly; if (!f) return;
  f.t = Math.min(1, f.t + dt / f.dur);
  const e = f.t < 0.5 ? 4 * f.t * f.t * f.t : 1 - Math.pow(-2 * f.t + 2, 3) / 2;
  // zoom moves evenly by ratio, so flying in and out both feel smooth
  CAM.z = f.z0 * Math.pow(f.z1 / f.z0, e);
  const k = Math.abs(f.z1 - f.z0) < 1e-6 ? e : (1 / f.z0 - 1 / CAM.z) / (1 / f.z0 - 1 / f.z1);
  CAM.x = lerp(f.x0, f.x1, k); CAM.y = lerp(f.y0, f.y1, k);
  if (f.t >= 1) CAM.fly = null;
  clampCam();
}

// ---------------------------------------------------------------- painting the ground
const GP = {
  0: ['#8ec565', '#86bf5e', '#96cb6c'], 1: ['#77727c'], 2: ['#ddd3bd'], 3: ['#6cbbe0'], 4: ['#a9794a'], 5: ['#d3ccba'], 6: ['#e8dcbf'],
  7: ['#eedda6'], 8: ['#7fba5c', '#78b356', '#86c062'], 9: ['#9fd272'], 10: ['#b3aa98', '#aca391', '#bab1a0'], 11: ['#c2a67c'], 12: ['#cdb07c'],
};
const NATURAL = t => t === 0 || t === 8 || t === 10;
function flushChunks() { for (const c of R.chunks.values()) c.cv.width = c.cv.height = 0; R.chunks.clear(); }
function shadeAt(x, y) {
  if (!R.shadeMap) { R.shadeMap = new Uint8Array(MW * MH); for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) { const n = vnoise(i / 6, j / 6, 21); R.shadeMap[j * MW + i] = n < 0.38 ? 1 : n > 0.64 ? 2 : 0; } }
  return R.shadeMap[y * MW + x];
}
function bakeChunk(L, cx, cy) {
  const n = CH << L, s = R.base / (1 << L), px = Math.round(CH * T * R.base);
  const cv = newCanvas(px, px), g = cv.getContext('2d');
  const tx0 = cx * n, ty0 = cy * n, tx1 = Math.min(MW, tx0 + n), ty1 = Math.min(MH, ty0 + n), tl = W.tiles;
  g.setTransform(s, 0, 0, s, -tx0 * T * s, -ty0 * T * s); g.lineJoin = 'round'; g.lineCap = 'round';
  const X0 = tx0 * T, Y0 = ty0 * T, X1 = (tx0 + n) * T, Y1 = (ty0 + n) * T;
  g.fillStyle = GP[0][0]; g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
  const beach = SEA_Y - 3, wild = t => t === 0 || t === 8 || t === 10 || t === 7;
  const runs = (want, colOf) => {
    for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1;) {
      const t = tl[y * MW + x]; if (!want(t, x, y)) { x++; continue; }
      const col = colOf(t, x, y); let x2 = x + 1;
      while (x2 < tx1 && tl[y * MW + x2] === t && want(t, x2, y) && colOf(t, x2, y) === col) x2++;
      g.fillStyle = col; g.fillRect(x * T - 0.5, y * T - 0.5, (x2 - x) * T + 1, T + 1); x = x2;
    }
  };
  // wild land first, with soft mottling so it never looks like squares
  runs(t => t === 0 || t === 8, (t, x, y) => L >= 3 ? GP[t][shadeAt(x, y)] : GP[t][0]);
  // rock and sand go down as overlapping blobs, so their edges wander
  for (const tt of [10, 7]) for (let y = ty0 - 1; y <= ty1; y++) for (let x = tx0 - 1; x <= tx1; x++) {
    if (tileAt(x, y) !== tt || (tt === 7 && y >= beach)) continue;
    g.fillStyle = tt === 7 ? (L >= 3 && shadeAt(x, y) === 2 ? '#f3e6b6' : GP[7][0]) : (L >= 3 ? GP[10][shadeAt(x, y)] : GP[10][0]);
    g.beginPath(); g.ellipse((x + 0.5 + (hash2(x, y, 91) - 0.5) * 0.3) * T, (y + 0.5 + (hash2(x, y, 92) - 0.5) * 0.3) * T, T * 0.98, T * 0.86, 0, 0, TAU); g.fill();
  }
  if (L <= 2) for (let y = ty0 - 3; y < ty1 + 3; y++) for (let x = tx0 - 3; x < tx1 + 3; x++) {
    const h = hash2(x, y, 61); if (h > 0.34) continue;
    const t = tileAt(x, y); if (!wild(t) || (t === 7 && y >= beach)) continue;
    const rr = 40 + hash2(x, y, 62) * 70, a = 0.035 + hash2(x, y, 63) * 0.04;
    g.fillStyle = t === 10 ? (h < 0.17 ? `rgba(255,250,235,${a})` : `rgba(70,60,60,${a})`) : t === 7 ? (h < 0.17 ? `rgba(255,252,225,${a + 0.05})` : `rgba(170,120,40,${a})`) : (h < 0.17 ? `rgba(240,255,170,${a + 0.03})` : `rgba(20,80,30,${a})`);
    g.beginPath(); g.ellipse((x + hash2(x, y, 64)) * T, (y + hash2(x, y, 65)) * T, rr, rr * 0.62, 0, 0, TAU); g.fill();
  }
  if (L <= 1) for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) {
    const t = tl[y * MW + x]; if (t !== 0 && t !== 8 && t !== 9) continue;
    const h = hash2(x, y, 71);
    if (h < 0.3) { const px0 = (x + hash2(x, y, 72)) * T, py0 = (y + hash2(x, y, 73)) * T; g.strokeStyle = 'rgba(40,110,40,.4)'; g.lineWidth = 1.4; g.beginPath(); for (const d of [-3, 0, 3]) { g.moveTo(px0 + d, py0); g.lineTo(px0 + d * 1.5, py0 - 5); } g.stroke(); }
    else if (h > 0.94) { const px0 = (x + hash2(x, y, 72)) * T, py0 = (y + hash2(x, y, 73)) * T; g.fillStyle = ['#fff6d8', '#f8d048', '#f4a8c0'][(h * 1000 | 0) % 3]; for (const [dx, dy] of [[0, 0], [5, 3], [-4, 4]]) { g.beginPath(); g.arc(px0 + dx, py0 + dy, 1.7, 0, TAU); g.fill(); } }
  }
  // the beach and the sea, then the river as one smooth ribbon running down into it
  runs((t, x, y) => (t === 3 || t === 7) && y >= beach, t => GP[t][0]);
  paintBay(g, 0, tx0, ty0, tx1, ty1, beach);
  const rb = (W.riverBox && W.riverBox.m === W.map && W.riverBox) || (W.riverBox = Object.assign((() => { let a = 1e9, b = -1e9; for (const p of W.river) { a = Math.min(a, p.x); b = Math.max(b, p.x); } return [a - 220, b + 220]; })(), { m: W.map }));
  if (X1 > rb[0] && X0 < rb[1]) {
    const path = () => { g.beginPath(); let on = false; for (const p of W.river) { if (p.y < Y0 - 500 || p.y > Y1 + 500) { on = false; continue; } if (!on) { g.moveTo(p.x, p.y); on = true; } else g.lineTo(p.x, p.y); } };
    g.lineCap = 'butt';
    path(); g.strokeStyle = '#d9cf9f'; g.lineWidth = 4 * T + 22; g.stroke();
    path(); g.strokeStyle = '#4f9fca'; g.lineWidth = 4 * T + 5; g.stroke();
    path(); g.strokeStyle = GP[3][0]; g.lineWidth = 4 * T - 2; g.stroke();
    path(); g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 2.1 * T; g.stroke();
    g.lineCap = 'round';
  }
  paintBay(g, 1, tx0, ty0, tx1, ty1, beach);
  // farm yards, orchards and the depot's lot
  runs(t => t === 4 || t === 5 || t === 9 || t === 12, (t, x, y) => t === 9 && L <= 3 ? (shadeAt(x, y) === 1 ? '#98cc6b' : GP[9][0]) : GP[t][0]);
  if (L <= 2 && ty1 > SEA_Y - 5) {                                                   // the shore
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 5; g.beginPath();
    for (let x = X0 - 20; x <= X1 + 20; x += 20) { const y = SEA_Y * T + Math.sin(x / 70) * 5; if (x === X0 - 20 || tileAt((x / T) | 0, SEA_Y - 4) === 3) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 3;
    for (let y = SEA_Y + 1; y < Math.min(MH, ty1); y++) for (let x = tx0; x < tx1; x++) if (hash2(x, y, 81) < 0.16) { const wx = (x + 0.2) * T, wy = (y + 0.5) * T; g.beginPath(); g.moveTo(wx, wy); g.quadraticCurveTo(wx + 9, wy - 5, wx + 18, wy); g.stroke(); }
  }
  // the towns' blocks: paving under the shops, grass under the houses
  for (const c of W.cells) {
    if (c.x0 * T > X1 || c.x1 * T < X0 || c.y0 * T > Y1 || c.y1 * T < Y0) continue;
    g.beginPath(); c.poly.forEach((p, i) => { if (i) g.lineTo(p[0] * T, p[1] * T); else g.moveTo(p[0] * T, p[1] * T); }); g.closePath();
    g.fillStyle = c.kind === 'park' ? GP[9][0] : GP[2][0]; g.fill();
    if (L <= 1 && c.kind !== 'park') { g.save(); g.clip(); g.strokeStyle = 'rgba(61,42,31,.075)'; g.lineWidth = 1; g.beginPath(); for (let x = Math.floor(X0 / 24) * 24; x <= X1; x += 24) { g.moveTo(x + 0.5, Y0); g.lineTo(x + 0.5, Y1); } for (let y = Math.floor(Y0 / 24) * 24; y <= Y1; y += 24) { g.moveTo(X0, y + 0.5); g.lineTo(X1, y + 0.5); } g.stroke(); g.restore(); }
  }
  for (const p of W.paths) { g.beginPath(); p.forEach((q, i) => { if (i) g.lineTo(q[0] * T, q[1] * T); else g.moveTo(q[0] * T, q[1] * T); }); g.strokeStyle = 'rgba(61,42,31,.18)'; g.lineWidth = 19; g.stroke(); g.strokeStyle = '#e8dcbf'; g.lineWidth = 15; g.stroke(); }
  for (const l of W.lakes) {
    if ((l.x - l.rx - 2) * T > X1 || (l.x + l.rx + 2) * T < X0 || (l.y - l.ry - 2) * T > Y1 || (l.y + l.ry + 2) * T < Y0) continue;
    g.beginPath(); g.ellipse(l.x * T, l.y * T, l.rx * T, l.ry * T, 0, 0, TAU); g.fillStyle = GP[3][0]; g.fill(); g.strokeStyle = '#d9cf9f'; g.lineWidth = l.pond ? 5 : 11; g.stroke(); g.strokeStyle = '#4f9fca'; g.lineWidth = 2.5; g.stroke();
    g.beginPath(); g.ellipse((l.x - l.rx * 0.2) * T, (l.y - l.ry * 0.2) * T, l.rx * T * 0.5, l.ry * T * 0.36, 0, 0, TAU); g.fillStyle = 'rgba(255,255,255,.16)'; g.fill();
  }
  for (const f of W.fields) if (f.x0 < tx1 && f.x0 + f.w > tx0 && f.y0 < ty1 && f.y0 + f.h > ty0) paintField(g, f, L);
  paintRoads(g, L, X0, Y0, X1, Y1);
  paintExtras(g, L, X0, Y0, X1, Y1);
  if (L <= 3 && tx0 < LX0 + LW && tx1 > LX0 && ty0 < LY0 + LH && ty1 > LY0) paintLot(g, L);
  // things that stand on the ground, back to front
  const list = [], b0x = Math.floor((X0 - 150) / T / BUCKET), b1x = Math.floor((X1 + 150) / T / BUCKET), b0y = Math.floor((Y0 - 30) / T / BUCKET), b1y = Math.floor((Y1 + 350) / T / BUCKET);
  for (let by = b0y; by <= b1y; by++) for (let bx = b0x; bx <= b1x; bx++) { const b = W.buckets.get(bx + ',' + by); if (b) for (const ob of b) if (ob.x > X0 - 150 && ob.x < X1 + 150 && ob.y > Y0 - 30 && ob.y < Y1 + 350) list.push(ob); }
  list.sort((a, b) => a.y - b.y || a.x - b.x);
  for (const ob of list) {
    const o = ob.o, k = o.k;
    if (L >= 3 && (k === 'bench' || k === 'lamp' || k === 'rock' || k === 'bush' || k === 'parked' || k === 'sign' || k === 'stopsign' || k === 'yieldsign' || k === 'busstop' || k === 'cactus')) continue;
    if (o.g && !grown(o)) { if (L <= 3) drawSprite(g, scenerySprite({ k: o.g === (o.gt ? (S.tgrow[o.gt] || 0) : S.grow) + 1 ? 'site' : 'lot', w: o.w, v: o.v % 6 }), ob.x, ob.y); continue; }   // a lot the town has not grown into yet
    if (k === 'house' || k === 'block' || k === 'cust') {
      if (L <= 1) { const sp = buildingSprite(o); drawSprite(g, sp, ob.x, ob.y); sp.c.width = sp.c.height = 0; }
      else { g.save(); g.translate(ob.x, ob.y); drawBuilding(g, o); g.restore(); }
    } else drawSprite(g, scenerySprite(o), ob.x, ob.y);
  }
  return cv;
}
function paintField(g, f, L) {
  const x = f.x0 * T, y = f.y0 * T, w = f.w * T, h = f.h * T, fine = L <= 1, k = f.kind;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const dots = (step, rowStep, r, col, off) => { g.fillStyle = col; for (let yy = y + off, j = 0; yy < y + h; yy += rowStep, j++) for (let xx = x + 5 + (j % 2) * step / 2; xx < x + w; xx += step) { if (hash2(xx | 0, yy | 0, 5) < 0.12) continue; g.beginPath(); g.arc(xx, yy, r, 0, TAU); g.fill(); } };
  if (k === 'row') {
    g.fillStyle = '#a9794a'; g.fillRect(x, y, w, h);
    for (let yy = y + 8; yy < y + h; yy += 14) { g.fillStyle = '#8f633c'; g.fillRect(x, yy + 4, w, 3); g.fillStyle = mix('#62a63e', f.col, 0.18); g.fillRect(x, yy - 3, w, 6.5); }
    if (fine) dots(10, 14, 2.5, f.col, 8);
  } else if (k === 'vine') {
    g.fillStyle = '#b5c874'; g.fillRect(x, y, w, h);
    for (let yy = y + 10; yy < y + h; yy += 18) { g.fillStyle = '#4a8a3a'; g.fillRect(x, yy - 4, w, 8.5); if (fine) { g.fillStyle = '#6a4a30'; for (let xx = x + 6; xx < x + w; xx += 48) g.fillRect(xx, yy - 6, 2.4, 12); } }
    if (fine) dots(9, 18, 2.4, f.col, 10);
  } else if (k === 'tall') {
    g.fillStyle = '#9cbf5a'; g.fillRect(x, y, w, h);
    for (let yy = y + 5; yy < y + h; yy += 9) { g.fillStyle = '#6a9a3a'; g.fillRect(x, yy - 2, w, 5); }
    if (fine) dots(11, 9, 1.9, f.col, 5);
  } else if (k === 'patch') {
    g.fillStyle = '#a9794a'; g.fillRect(x, y, w, h);
    for (let yy = y + 14, j = 0; yy < y + h; yy += 26, j++) for (let xx = x + 14 + (j % 2) * 13; xx < x + w; xx += 26) { g.fillStyle = '#5a9a3a'; g.beginPath(); g.ellipse(xx, yy, 10, 7, 0, 0, TAU); g.fill(); if (fine) { g.fillStyle = f.col; g.beginPath(); g.arc(xx + 2, yy + 1, 5.4, 0, TAU); g.fill(); g.strokeStyle = 'rgba(61,42,31,.5)'; g.lineWidth = 0.8; g.stroke(); } }
  } else if (k === 'bush') {
    g.fillStyle = '#b5c874'; g.fillRect(x, y, w, h);
    for (let yy = y + 12, j = 0; yy < y + h; yy += 22, j++) for (let xx = x + 12; xx < x + w; xx += 22) { g.fillStyle = j % 2 ? '#4a9a3a' : '#3f8a3a'; g.beginPath(); g.arc(xx, yy, 8.5, 0, TAU); g.fill(); if (fine) { g.fillStyle = f.col; for (const [dx, dy] of [[-3, -2], [3, 1], [0, 4]]) { g.beginPath(); g.arc(xx + dx, yy + dy, 1.8, 0, TAU); g.fill(); } } }
  } else if (k === 'shed') { g.fillStyle = '#cdb892'; g.fillRect(x, y, w, h); }
  else if (k === 'wheat') { g.fillStyle = f.col; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 4; for (let d = -h; d < w; d += 16) { g.beginPath(); g.moveTo(x + d, y + h); g.lineTo(x + d + h, y); g.stroke(); } }
  else { g.fillStyle = 'rgba(255,255,255,.07)'; for (let yy = y; yy < y + h; yy += 2 * T) g.fillRect(x, yy, w, T); }
  g.restore();
  g.strokeStyle = 'rgba(61,42,31,.55)'; g.lineWidth = L <= 1 ? 2 : 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  if (fine) { g.fillStyle = '#8a5a32'; for (let xx = x; xx <= x + w; xx += T) { g.fillRect(xx - 1.5, y - 1.5, 4, 4); g.fillRect(xx - 1.5, y + h - 2.5, 4, 4); } }
}
// Roads are drawn as fat lines along each stretch: a pavement, a kerb, the road itself, then the paint on it.
function roadPrep() {
  if (W.painted) return; W.painted = true;
  for (const e of W.edges) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; e.wet = [];
    e.pts.forEach((p, i) => {
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
      if (tileAt((p.x / T) | 0, (p.y / T) | 0) !== GT.WATER || p.y > (SEA_Y - 3) * T) return;
      const last = e.wet[e.wet.length - 1]; if (last && i <= last[1] + 1) last[1] = Math.min(e.pts.length - 1, i + 1); else e.wet.push([Math.max(0, i - 1), Math.min(e.pts.length - 1, i + 1)]);
    });
    e.bb = [x0 - 90, y0 - 90, x1 + 90, y1 + 90];
  }
  W.sigs = W.nodes.filter(n => n.ctl === 'signal');
}
function paintRoads(g, L, X0, Y0, X1, Y1) {
  roadPrep();
  const vis = W.edges.filter(e => e.bb[0] < X1 && e.bb[2] > X0 && e.bb[1] < Y1 && e.bb[3] > Y0);
  const path = (pts, i0, i1) => { i0 = i0 || 0; if (i1 == null) i1 = pts.length - 1; g.beginPath(); g.moveTo(pts[i0].x, pts[i0].y); for (let i = i0 + 1; i <= i1; i++) g.lineTo(pts[i].x, pts[i].y); };
  const near = (x, y, m) => x > X0 - m && x < X1 + m && y > Y0 - m && y < Y1 + m, built = e => e.city || e.town;
  g.setLineDash([]); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const e of vis) if (built(e)) { path(e.pts); g.strokeStyle = GP[2][0]; g.lineWidth = e.hw * 2 + T * 0.95; g.stroke(); }
  g.lineCap = 'butt';
  for (const e of vis) for (const [a, b] of e.wet) { path(e.pts, a, b); g.strokeStyle = INK; g.lineWidth = e.hw * 2 + 25; g.stroke(); g.strokeStyle = '#c2a67c'; g.lineWidth = e.hw * 2 + 21; g.stroke(); }
  g.lineCap = 'round';
  if (L <= 3) for (const e of vis) { path(e.pts); g.strokeStyle = built(e) ? '#f7f2e6' : 'rgba(61,42,31,.3)'; g.lineWidth = e.hw * 2 + (built(e) ? 5 : 4); g.stroke(); }
  for (const n of W.nodes) if (n.turn && near(n.x, n.y, 120)) { g.beginPath(); g.arc(n.x, n.y, T * 1.25 + 2.5, 0, TAU); g.fillStyle = '#f7f2e6'; g.fill(); }
  for (const e of vis) { path(e.pts); g.strokeStyle = e.cls === 'lane' ? '#8d8892' : e.cls === 'rd' ? '#7f7a80' : GP[1][0]; g.lineWidth = e.hw * 2; g.stroke(); }
  for (const n of W.nodes) if (n.turn && near(n.x, n.y, 120)) { g.beginPath(); g.arc(n.x, n.y, T * 1.25, 0, TAU); g.fillStyle = '#8d8892'; g.fill(); }
  for (const r of W.rounds) if (near(r.x, r.y, r.r + 80)) {
    g.beginPath(); g.arc(r.x, r.y, r.ri, 0, TAU); g.fillStyle = GP[9][0]; g.fill(); g.strokeStyle = '#f7f2e6'; g.lineWidth = 4; g.stroke();
    if (L <= 1) for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; g.fillStyle = ['#f8d048', '#f4a8c0', '#fff6d8'][i % 3]; g.beginPath(); g.arc(r.x + Math.cos(a) * (r.ri - 12), r.y + Math.sin(a) * (r.ri - 12), 3.2, 0, TAU); g.fill(); }
  }
  if (L > 2) return;
  // the line down the middle
  for (const e of vis) {
    if (e.oneway || e.cls === 'lane' || !e.mid || e.mid.length < 2) continue;
    path(e.mid);
    if (e.cls === 'hw') { g.setLineDash([]); g.strokeStyle = '#f8d048'; g.lineWidth = 3; } else { g.setLineDash([16, 18]); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2.4; }
    g.stroke();
  }
  g.setLineDash([]);
  if (L > 1) return;
  for (const e of vis) if (e.cls === 'hw' && e.mid) for (const sd of [-1, 1]) {
    g.beginPath(); e.mid.forEach((p, i) => { const d = Math.hypot(p.tx, p.ty) || 1, x = p.x - p.ty / d * sd * (e.hw - 5), y = p.y + p.tx / d * sd * (e.hw - 5); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.stroke();
  }
  // stop lines, give-way lines and crossings
  for (const n of W.nodes) {
    if (n.ctl === 'none' || !near(n.x, n.y, 200)) continue;
    for (const li of n.inl) {
      const l = W.lanes[li], e = W.edges[l.e], E = l.pts[l.pts.length - 1], fx = Math.cos(l.a1), fy = Math.sin(l.a1), rx = -fy, ry = fx, hw = e.hw;
      const cx = E.x - rx * (e.oneway ? 0 : hw * 0.5), cy = E.y - ry * (e.oneway ? 0 : hw * 0.5), k0 = e.oneway ? -hw + 4 : 3;
      const stop = n.ctl === 'signal' || n.ctl === 'allway' || (n.ctl === 'stop' && !l.prio), give = n.ctl === 'yield' && !l.prio;
      if (stop || give) { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 4; g.lineCap = 'butt'; g.setLineDash(give ? [7, 5] : []); g.beginPath(); g.moveTo(cx + rx * k0, cy + ry * k0); g.lineTo(cx + rx * (hw - 3), cy + ry * (hw - 3)); g.stroke(); g.setLineDash([]); g.lineCap = 'round'; }
      if ((n.ctl === 'signal' || n.ctl === 'allway') && built(e)) { g.save(); g.translate(cx, cy); g.rotate(l.a1); g.fillStyle = 'rgba(255,255,255,.86)'; for (let k = -hw + 5; k <= hw - 11; k += 12.5) g.fillRect(T * 0.08, k, T * 0.2, 7); g.restore(); }
    }
  }
}
function paintLot(g, L) {
  const x0 = lotX(0), y0 = lotY(0), w = LW * T, h = LH * T;
  g.fillStyle = '#a39da4'; g.fillRect(x0, y0, (IX0 - 0.2) * T, 17 * T);                              // the truck yard
  g.fillStyle = '#8f8a92'; g.fillRect(x0, lotY(17), w, T);                                          // the driveway
  paintOfficeYard(g, L);
  if (L <= 2) {
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2.4; g.setLineDash([14, 14]); g.beginPath(); g.moveTo(x0 + 8, lotY(17.05)); g.lineTo(x0 + w - 8, lotY(17.05)); g.stroke(); g.setLineDash([]);
    if (L <= 1) {
      g.strokeStyle = 'rgba(61,42,31,.07)'; g.lineWidth = 1; g.beginPath(); for (let i = IX0; i < LW; i += 2) { g.moveTo(lotX(i), y0); g.lineTo(lotX(i), lotY(17)); } for (let j = 0; j < 17; j += 2) { g.moveTo(lotX(IX0), lotY(j)); g.lineTo(x0 + w, lotY(j)); } g.stroke();
      g.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 5; i < LW - 2; i += 6) { const ax = lotX(i), ay = lotY(17.5); g.beginPath(); g.moveTo(ax + 13, ay + 4); g.lineTo(ax, ay - 4); g.lineTo(ax, ay + 12); g.closePath(); g.fill(); g.fillRect(ax - 14, ay + 1, 15, 6); }
    }
    // the fence, with a gate either end of the driveway
    const fence = (ax, ay, bx, by) => { g.strokeStyle = INK; g.lineWidth = 5.6; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); g.strokeStyle = '#b08a5a'; g.lineWidth = 3; g.stroke(); };
    fence(x0 + 4, y0 + 4, x0 + w - 4, y0 + 4); fence(x0 + 4, y0 + 4, x0 + 4, lotY(17) - 2); fence(x0 + w - 4, y0 + 4, x0 + w - 4, lotY(17) - 2); fence(x0 + 4, y0 + h - 3, x0 + w - 4, y0 + h - 3); fence(x0 + 4, lotY(18) + 2, x0 + 4, y0 + h - 3); fence(x0 + w - 4, lotY(18) + 2, x0 + w - 4, y0 + h - 3);
    for (const gx of [x0 + 4, x0 + w - 4]) for (const gy of [lotY(17) - 2, lotY(18) + 2]) { g.fillStyle = '#f8c838'; g.strokeStyle = INK; g.lineWidth = 1.4; g.beginPath(); g.rect(gx - 5, gy - 5, 10, 10); g.fill(); g.stroke(); }
  }
}

function lodFor() { return clamp(Math.floor(Math.log2(R.base / (CAM.z * CAM.dpr)) + 0.2), 0, LTOP); }
function drawChunks(ctx) {
  const z = CAM.z, dpr = CAM.dpr, L = lodFor(), n = CH << L, size = n * T, px = Math.round(CH * T * R.base), V = R.view;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const cw = R.cv.width, chh = R.cv.height, sx = wx => Math.round(((wx - CAM.x) * z + CAM.vw / 2) * dpr), sy = wy => Math.round(((wy - CAM.y) * z + CAM.vh / 2) * dpr);
  // beyond the edges of the map: hills to the north, sea to the south
  const mx0 = sx(0), mx1 = sx(MW * T), my0 = sy(0), my1 = sy(MH * T);
  if (mx0 > 0 || mx1 < cw) { ctx.fillStyle = GP[0][0]; ctx.fillRect(0, 0, cw, chh); }
  if (my0 > 0) { ctx.fillStyle = GP[10][0]; ctx.fillRect(0, 0, cw, my0); }
  if (my1 < chh) { ctx.fillStyle = GP[3][0]; ctx.fillRect(0, my1, cw, chh - my1); }
  const cx0 = Math.max(0, Math.floor(V.x0 / size)), cx1 = Math.min(Math.ceil(MW / n) - 1, Math.floor(V.x1 / size)), cy0 = Math.max(0, Math.floor(V.y0 / size)), cy1 = Math.min(Math.ceil(MH / n) - 1, Math.floor(V.y1 / size));
  let miss = null, missD = 1e18;
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const dx0 = sx(cx * size), dy0 = sy(cy * size), dx1 = sx((cx + 1) * size), dy1 = sy((cy + 1) * size);
    const c = R.chunks.get(L * 1e6 + cy * 1000 + cx);
    if (c) { c.used = R.tick; ctx.drawImage(c.cv, dx0, dy0, dx1 - dx0, dy1 - dy0); continue; }
    const d = Math.hypot((cx + 0.5) * size - CAM.x, (cy + 0.5) * size - CAM.y); if (d < missD) { missD = d; miss = [L, cx, cy]; }
    // until it has been painted, show the same ground from a coarser tile
    for (let A = L + 1; A <= LTOP; A++) {
      const sh = A - L, a = R.chunks.get(A * 1e6 + (cy >> sh) * 1000 + (cx >> sh)); if (!a) continue;
      a.used = R.tick; const fr = px / (1 << sh);
      ctx.drawImage(a.cv, (cx - ((cx >> sh) << sh)) * fr, (cy - ((cy >> sh) << sh)) * fr, fr, fr, dx0, dy0, dx1 - dx0, dy1 - dy0); break;
    }
  }
  R.wantBake = miss;
}
function bakeSome() {
  if (!R.chunks.has(LTOP * 1e6)) R.chunks.set(LTOP * 1e6, { cv: bakeChunk(LTOP, 0, 0), used: R.tick, top: true });
  const m = R.wantBake; if (!m) return;
  R.wantBake = null;
  R.chunks.set(m[0] * 1e6 + m[2] * 1000 + m[1], { cv: bakeChunk(m[0], m[1], m[2]), used: R.tick });
  if (R.chunks.size > R.cap) { let old = null, ok = null; for (const [k, c] of R.chunks) if (!c.top && (!old || c.used < old.used)) { old = c; ok = k; } if (old) { old.cv.width = old.cv.height = 0; R.chunks.delete(ok); } }
}

// ---------------------------------------------------------------- small effects: floating words, sparkles, rings
function fxText(x, y, text, col, icon) { R.fx.push({ k: 't', x, y, text, col: col || '#fbf3df', icon, t: 0, life: 1.5 }); if (R.fx.length > 90) R.fx.shift(); }
function fxBurst(x, y, col, n, spd) { for (let i = 0; i < (n || 8); i++) { const a = Math.random() * TAU, v = (spd || 70) * (0.4 + Math.random() * 0.8); R.fx.push({ k: 'p', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, r: 2 + Math.random() * 2.5, col, t: 0, life: 0.5 + Math.random() * 0.4 }); } }
function fxRing(x, y, col, r) { R.fx.push({ k: 'r', x, y, col, r: r || 40, t: 0, life: 0.6 }); }
function drawFx(ctx, dt) {
  const z = CAM.z, dpr = CAM.dpr;
  for (let i = R.fx.length - 1; i >= 0; i--) { const f = R.fx[i]; f.t += dt; if (f.t >= f.life) R.fx.splice(i, 1); }
  for (const f of R.fx) {
    const u = f.t / f.life;
    if (f.k === 'p') { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 160 * dt; ctx.globalAlpha = 1 - u; ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 - u * 0.5) / Math.max(0.5, Math.min(1, z * 1.6)), 0, TAU); ctx.fill(); }
    else if (f.k === 'r') { ctx.globalAlpha = (1 - u) * 0.9; ctx.strokeStyle = f.col; ctx.lineWidth = 4 / Math.max(0.3, z); ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.3 + u) / Math.max(0.35, Math.min(1, z * 1.5)), 0, TAU); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const f of R.fx) {
    if (f.k !== 't') continue;
    const u = f.t / f.life, [sx, sy0] = w2s(f.x, f.y), sy = sy0 - 12 - u * 34, pop = u < 0.12 ? 0.6 + u / 0.12 * 0.5 : 1.1 - Math.min(0.1, (u - 0.12) * 0.6), fs2 = 16 * pop;
    ctx.globalAlpha = u > 0.72 ? (1 - u) / 0.28 : 1; ctx.font = `800 ${fs2}px ${FONT}`;
    const tw = ctx.measureText(f.text).width, iw = f.icon ? fs2 * 1.15 : 0, x0 = sx - (tw + iw) / 2;
    if (f.icon) { const s = iconSprite(f.icon); ctx.drawImage(s.c, x0 - 2, sy - iw / 2 - 1, iw, iw); }
    ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.strokeText(f.text, x0 + iw + tw / 2, sy); ctx.fillStyle = f.col; ctx.fillText(f.text, x0 + iw + tw / 2, sy);
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- vehicles and people on the streets
const inView = (x, y, m) => { const V = R.view; return x > V.x0 - m && x < V.x1 + m && y > V.y0 - m && y < V.y1 + m; };
function drawVeh(ctx, v, k) {
  const small = v.kind === 'bike' || v.kind === 'trike' || v.kind === 'scooter', w = v.w;
  const mod = w && w.mods && !small ? (w.mods.fr ? 'f' : '') + (w.mods.ev ? 'e' : '') : '';
  const sp = vehSprite(v.kind, small ? (w ? PROD[w.head].col : '#e8c8a0') : (v.own === 'farm' ? v.col : v.mine ? null : v.col), v.mine, small && w && !w.out, mod);
  if (v.pull > 0 || v.pk > 0) v.pk = clamp((v.pk || 0) + (v.pull > 0 ? 0.07 : -0.05), 0, 1);                  // tucked in to the kerb for the ambulance
  const pk = (v.pk || 0) * 11;
  if (v.siren) drawSiren(ctx, v);
  ctx.save(); ctx.translate(v.x - Math.sin(v.a) * pk, v.y + Math.cos(v.a) * pk); ctx.rotate(v.a); if (k !== 1) ctx.scale(k, k);
  ctx.drawImage(sp.c, -sp.ax, -sp.ay, sp.w, sp.h);
  ctx.restore();
}
// Vehicles are always drawn at their true size. From far away a small ring marks where your own ones are.
function drawVehicles(ctx) {
  const z = CAM.z, night = R.night;
  if (GFX.ultra && z > 0.2) drawVehShadows(ctx);
  if (GFX.ultra && night > 0.05 && z > 0.15) drawBeams(ctx, night);
  if (night > 0.05 && z > 0.12) {                                                    // headlights on the road
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = night * 0.5;
    const gl = glowSprite();
    for (const list of [CARS, VEHS]) for (const v of list) if (v.route && v.kind !== 'bike' && inView(v.x, v.y, 120)) { const d = v.len * 0.5 + 34; ctx.drawImage(gl, v.x + Math.cos(v.a) * d - 46, v.y + Math.sin(v.a) * d - 46, 92, 92); }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  if (z > 0.07) for (const v of CARS) if (inView(v.x, v.y, 80)) drawVeh(ctx, v, 1);
  for (const v of VEHS) {
    if (!inView(v.x, v.y, 100)) continue;
    drawVeh(ctx, v, 1);
    if (z < 0.24 && (v.route || v.w && v.w.out)) {
      const r = 9 / z; ctx.lineWidth = 4.4 / z; ctx.strokeStyle = 'rgba(61,42,31,.6)'; ctx.beginPath(); ctx.arc(v.x, v.y, r, 0, TAU); ctx.stroke();
      ctx.lineWidth = 2.6 / z; ctx.strokeStyle = v.own === 'farm' ? '#fbf3df' : '#f8c838'; ctx.beginPath(); ctx.arc(v.x, v.y, r, 0, TAU); ctx.stroke();
    }
  }
  if (GFX.ultra) drawPuffs(ctx);
}
function drawPeds(ctx) {
  const z = CAM.z; if (z < 0.2) return;
  for (const p of PEDS) { if (!inView(p.x, p.y, 40)) continue; if (z > 0.42) { drawFigure(ctx, p, 1); if (R.wet > 0.3 && (p.id % 5)) drawBrolly(ctx, p); } else drawFigureDot(ctx, p, 1); }
}
// a set of lights for every road into a junction, standing at its stop line
function drawSignals(ctx) {
  roadPrep();
  const z = CAM.z, far = z < 0.36;
  for (const n of W.sigs) {
    if (!inView(n.x, n.y, 200)) continue;
    const dead = n.fail, blink = (R.t * 1.7) % 1 < 0.5;
    for (const li of n.inl) {
      const l = W.lanes[li], E = l.pts[l.pts.length - 1], hw = W.edges[l.e].hw, x = E.x - Math.sin(l.a1) * (hw * 0.5 + 12), y = E.y + Math.cos(l.a1) * (hw * 0.5 + 12);
      const st = dead ? (blink ? 0 : -1) : sigState(n, l.grp, S.t), col = st === 1 ? '#6adc5a' : st === 2 ? '#f8c838' : st === 0 ? '#f0483a' : '#5a2a26';
      if (far) { ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y, 7.5, 0, TAU); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 5.4, 0, TAU); ctx.fill(); continue; }
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 12); ctx.stroke();
      ctx.fillStyle = INK; rrect(ctx, x - 5.6, y - 36, 11.2, 26, 3.4); ctx.fill();
      for (let k = 0; k < 3; k++) { const on = (k === 0 && st === 0) || (k === 1 && st === 2) || (k === 2 && st === 1); ctx.fillStyle = on ? col : '#4a4038'; ctx.beginPath(); ctx.arc(x, y - 31 + k * 8, 3.1, 0, TAU); ctx.fill(); if (on) { ctx.globalAlpha = 0.3; ctx.beginPath(); ctx.arc(x, y - 31 + k * 8, 6.4, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; } }
    }
  }
}
// ---------------------------------------------------------------- what is going on in town
function evFig(ev, i, role) { const a = ev.act || (ev.act = []); return a[i] || (a[i] = { id: 7000 + i, head: PRODUCTS[(ev.seed + i * 7) % NP].id, col: CAR_COLS[(ev.seed + i * 3) % CAR_COLS.length], role: role || null, bob: i * 0.83, x: 0, y: 0, face: 0, moving: true, pop: 0, gear: 0 }); }
function drawBarrier(ctx, p, hw) {
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(p.ty, p.tx));
  ctx.fillStyle = INK; ctx.fillRect(-4.5, -hw + 3, 9, hw * 2 - 6); ctx.fillStyle = '#fbf3df'; ctx.fillRect(-3, -hw + 4.5, 6, hw * 2 - 9);
  ctx.fillStyle = '#d8463a'; for (let k = -hw + 4.5; k < hw - 6; k += 13) ctx.fillRect(-3, k, 6, 6.5);
  for (const sd of [-1, 1]) { ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(11, sd * (hw - 11), 5.6, 0, TAU); ctx.fill(); ctx.fillStyle = '#f5822a'; ctx.beginPath(); ctx.arc(11, sd * (hw - 11), 4.3, 0, TAU); ctx.fill(); ctx.fillStyle = '#fbf3df'; ctx.beginPath(); ctx.arc(11, sd * (hw - 11), 1.9, 0, TAU); ctx.fill(); }
  ctx.restore();
}
function drawEvents(ctx, dt) {
  const z = CAM.z;
  for (const ev of RT.events) {
    const k = ev.k; if (!EVK[k].road) continue;
    // closed stretches: a red and white line from far away, barriers from close
    if (k !== 'breakdown' && k !== 'lights') for (const id of ev.edges) {
      const e = W.edges[id]; if (!e.mid || !e.bb || !inView((e.bb[0] + e.bb[2]) / 2, (e.bb[1] + e.bb[3]) / 2, (e.bb[2] - e.bb[0]) / 2 + 200)) continue;
      if (z < 0.5) { ctx.lineCap = 'butt'; ctx.beginPath(); e.pts.forEach((p, i) => { if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }); ctx.strokeStyle = '#fbf3df'; ctx.lineWidth = Math.max(e.hw * 0.7, 5 / z); ctx.setLineDash([]); ctx.stroke(); ctx.strokeStyle = '#d8463a'; ctx.setLineDash([12 / Math.max(z, 0.15), 12 / Math.max(z, 0.15)]); ctx.stroke(); ctx.setLineDash([]); ctx.lineCap = 'round'; }
      if (z > 0.2 && k !== 'parade') { drawBarrier(ctx, e.mid[0], e.hw); drawBarrier(ctx, e.mid[e.mid.length - 1], e.hw); }
    }
    if (k === 'parade' && z > 0.2) { const pp = ev.path.pts, n = pp.length, hw = ev.path.edges[0].hw; drawBarrier(ctx, { x: pp[1].x, y: pp[1].y, tx: pp[1].x - pp[0].x, ty: pp[1].y - pp[0].y }, hw); drawBarrier(ctx, { x: pp[n - 2].x, y: pp[n - 2].y, tx: pp[n - 1].x - pp[n - 2].x, ty: pp[n - 1].y - pp[n - 2].y }, hw); }
    if (!inView(ev.x, ev.y, 1700) || z < 0.16) continue;
    const big = z > 0.42, fig = f => { if (big) drawFigure(ctx, f, 1); else drawFigureDot(ctx, f, 1); };
    if (k === 'parade') {
      const P = ev.path, s0 = paradeHead(ev);
      const at = off => { const s = s0 - off; return s >= 0 && s <= P.len ? pathAt(P, s) : null; };
      const walker = (i, off, side, role) => { const p = at(off); if (!p) return null; const f = evFig(ev, i, role); f.x = p.x - Math.sin(p.a) * side; f.y = p.y + Math.cos(p.a) * side; f.face = p.a; f.bob += dt; return f; };
      const list = [];
      const b1 = walker(0, 0, -17), b2 = walker(1, 0, 17);
      for (let r = 0; r < 4; r++) for (const sd of [-11, 11]) { const f = walker(2 + r * 2 + (sd > 0 ? 1 : 0), 44 + r * 24, sd, 'drive'); if (f) { f.drum = r % 2 === 0; list.push(f); } }
      for (let r = 0; r < 3; r++) for (const sd of [-14, 0, 14]) { const f = walker(12 + r * 3 + (sd + 14) / 14, 232 + r * 22, sd + Math.sin(R.t * 3 + r) * 4); if (f) list.push(f); }
      for (let r = 0; r < 3; r++) for (const sd of [-10, 10]) { const f = walker(24 + r * 2 + (sd > 0 ? 1 : 0), 372 + r * 22, sd); if (f) { f.balloon = true; list.push(f); } }
      const floats = [[166, PRODUCTS[ev.seed % NP].id, '#d8463a'], [318, PRODUCTS[(ev.seed + 5) % NP].id, '#4f7fb8']];
      for (const [off, icon, col] of floats) {
        const p = at(off); if (!p) continue;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = 'rgba(30,20,10,.25)'; rrect(ctx, -36, -16, 76, 38, 6); ctx.fill(); ctx.fillStyle = col; ctx.strokeStyle = INK; ctx.lineWidth = 1.6; rrect(ctx, -38, -19, 76, 38, 6); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fbf3df'; for (let q = -32; q < 34; q += 13) { ctx.beginPath(); ctx.moveTo(q, -19); ctx.lineTo(q + 6.5, -12); ctx.lineTo(q + 13, -19); ctx.fill(); ctx.beginPath(); ctx.moveTo(q, 19); ctx.lineTo(q + 6.5, 12); ctx.lineTo(q + 13, 19); ctx.fill(); } ctx.restore();
        const sp = iconSprite(icon), d = 64 + Math.sin(R.t * 2.4 + off) * 3; ctx.drawImage(sp.c, p.x - d / 2, p.y - d * 0.78, d, d);
        if (Math.random() < dt * 1.6) fxBurst(p.x, p.y - 30, ['#f8d048', '#d8463a', '#6adc5a', '#4f9ad8'][(Math.random() * 4) | 0], 5, 55);
      }
      if (b1 && b2) { fig(b1); fig(b2); ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(b1.x, b1.y - 30); ctx.lineTo(b2.x, b2.y - 30); ctx.stroke(); ctx.strokeStyle = '#f8d048'; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = '#d8463a'; ctx.lineWidth = 2.4; ctx.setLineDash([5, 5]); ctx.stroke(); ctx.setLineDash([]); }
      list.sort((a, b) => a.y - b.y);
      for (const f of list) {
        fig(f);
        if (f.drum && big) { ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(f.x + Math.cos(f.face) * 8, f.y - 14, 6, 0, TAU); ctx.fill(); ctx.fillStyle = '#fbf3df'; ctx.beginPath(); ctx.arc(f.x + Math.cos(f.face) * 8, f.y - 14, 4.4, 0, TAU); ctx.fill(); }
        if (f.balloon) { const bx = f.x + Math.sin(R.t * 2 + f.id) * 3, by = f.y - 52; ctx.strokeStyle = 'rgba(61,42,31,.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(f.x, f.y - 22); ctx.lineTo(bx, by + 8); ctx.stroke(); ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(bx, by, 7.6, 9.2, 0, 0, TAU); ctx.fill(); ctx.fillStyle = ['#d8463a', '#f8c838', '#4f9ad8', '#6adc5a'][f.id % 4]; ctx.beginPath(); ctx.ellipse(bx, by, 6.3, 7.9, 0, 0, TAU); ctx.fill(); }
      }
    } else if (k === 'protest') {
      const e = W.edges[ev.edges[0]], r = mulberry(ev.seed), list = [];
      for (let i = 0; i < 15; i++) { const f = evFig(ev, i), al = (r() - 0.5) * 150, ac = (r() - 0.5) * (e.hw * 2 - 16), sw = Math.sin(R.t * 1.3 + i) * 3; f.x = ev.x + Math.cos(ev.a) * (al + sw) - Math.sin(ev.a) * ac; f.y = ev.y + Math.sin(ev.a) * (al + sw) + Math.cos(ev.a) * ac; f.face = ev.a + (i % 2 ? 0 : Math.PI); f.moving = false; f.sign = i % 3 === 0; list.push(f); }
      list.sort((a, b) => a.y - b.y);
      for (const f of list) {
        fig(f);
        if (f.sign) { const by = f.y - 44 - Math.abs(Math.sin(R.t * 4 + f.id)) * 5; ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(f.x + 5, f.y - 20); ctx.lineTo(f.x + 5, by + 6); ctx.stroke(); ctx.fillStyle = '#fbf3df'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.rect(f.x - 6, by - 7, 22, 14); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#d8463a'; ctx.fillRect(f.x - 3, by - 3.6, 16, 2.2); ctx.fillStyle = INK; ctx.fillRect(f.x - 3, by + 1, 11, 1.8); }
      }
    } else if (k === 'works') {
      ctx.save(); ctx.translate(ev.x, ev.y); ctx.rotate(ev.a);
      ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(0, 0, 31, 17, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#4a3a2a'; ctx.beginPath(); ctx.ellipse(0, 0, 29, 15, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#2f241a'; ctx.beginPath(); ctx.ellipse(2, 2, 22, 9.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#a9794a'; ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(-48, -4, 15, 11, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f2b83a'; rrect(ctx, 38, -15, 38, 30, 5); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#9ad0e8'; rrect(ctx, 44, -10, 12, 20, 2); ctx.fill(); ctx.stroke();
      const dig = Math.sin(R.t * 1.6) * 0.25; ctx.rotate(dig); ctx.strokeStyle = INK; ctx.lineWidth = 8.5; ctx.beginPath(); ctx.moveTo(40, 0); ctx.lineTo(12, 0); ctx.stroke(); ctx.strokeStyle = '#f2b83a'; ctx.lineWidth = 5.6; ctx.stroke(); ctx.fillStyle = '#5a5a66'; ctx.strokeStyle = INK; ctx.lineWidth = 1.4; rrect(ctx, 2, -7, 12, 14, 3); ctx.fill(); ctx.stroke();
      ctx.restore();
      for (let i = 0; i < 6; i++) { const al = (i - 2.5) * 30, sd = i % 2 ? -1 : 1, e = W.edges[ev.edges[0]], cx = ev.x + Math.cos(ev.a) * al - Math.sin(ev.a) * sd * (e.hw - 8), cy = ev.y + Math.sin(ev.a) * al + Math.cos(ev.a) * sd * (e.hw - 8); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(cx, cy, 5.4, 0, TAU); ctx.fill(); ctx.fillStyle = '#f5822a'; ctx.beginPath(); ctx.arc(cx, cy, 4.1, 0, TAU); ctx.fill(); ctx.fillStyle = '#fbf3df'; ctx.beginPath(); ctx.arc(cx, cy, 1.8, 0, TAU); ctx.fill(); }
      const f = evFig(ev, 0, 'recv'); f.x = ev.x - Math.cos(ev.a) * 30 + Math.sin(ev.a) * 26; f.y = ev.y - Math.sin(ev.a) * 30 - Math.cos(ev.a) * 26; f.face = ev.a - 0.9; f.moving = false; f.pose = 'reach'; f.act = R.t; fig(f);
    } else if (k === 'breakdown') {
      const l = W.edges[ev.edges[0]].lanes[0], mi = (l.pts.length / 2) | 0, p = l.pts[mi], q = l.pts[Math.min(l.pts.length - 1, mi + 1)], q0 = l.pts[Math.max(0, mi - 1)], ang = Math.atan2(q.y - q0.y, q.x - q0.x), sp = vehSprite('lorryA', '#8a8f98', false, false);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang); ctx.drawImage(sp.c, -sp.ax, -sp.ay, sp.w, sp.h);
      ctx.fillStyle = '#d8463a'; ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(-72, 0); ctx.lineTo(-62, -7); ctx.lineTo(-62, 7); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      for (let i = 0; i < 3; i++) { const u = (R.t * 0.5 + i / 3) % 1; ctx.globalAlpha = (1 - u) * 0.6; ctx.fillStyle = '#fbf3df'; ctx.beginPath(); ctx.arc(p.x + Math.cos(ang) * 30 + Math.sin(R.t + i) * 4, p.y + Math.sin(ang) * 30 - 8 - u * 34, 5 + u * 9, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1;
    }
  }
}
function glowSprite() {
  if (!R.glow) { R.glow = newCanvas(64, 64); const g = R.glow.getContext('2d'), gr = g.createRadialGradient(32, 32, 1, 32, 32, 32); gr.addColorStop(0, 'rgba(255,226,150,.95)'); gr.addColorStop(0.4, 'rgba(255,205,110,.4)'); gr.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  return R.glow;
}

// ---------------------------------------------------------------- the warehouse
function drawYard(ctx) {
  const L = RT.L, bx0 = lotX(IX0), by0 = lotY(IY0), z = CAM.z;
  // the apron on the delivery side, the lanes up to each dock door, and a painted bay for every vehicle
  const nd = Math.max(1, workersOf('drive').length), rowsN = Math.max(1, L.H - L.ship.length), apW = (1.0 + Math.ceil(nd / rowsN) * 3.1 + 1.5) * T, ax1 = Math.min(lotX(LW) - 8, bx0 + L.W * T + apW);
  ctx.fillStyle = '#b3adb0'; ctx.fillRect(bx0 + L.W * T, lotY(0) + 8, ax1 - bx0 - L.W * T, lotY(17) - lotY(0) - 8);
  ctx.fillRect(bx0 - 2, by0 + L.H * T, L.W * T + 4, lotY(17) - by0 - L.H * T);
  drawPaddock(ctx, ax1, lotY(0) + 8, lotX(LW) - 8, lotY(17) - 2);
  { const gx = lotX(GATE_N(S.stage)), gy = lotY(0);                                      // the delivery gate onto the street behind
    ctx.fillStyle = '#b3adb0'; ctx.fillRect(gx - 0.72 * T, gy - 1, 1.44 * T, 12);
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(gx - 0.62 * T, gy + 1, 1.24 * T, 2.4);
    for (const s of [-1, 1]) { ctx.fillStyle = '#f8c838'; ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.rect(gx + s * 0.72 * T - 5, gy - 1, 10, 10); ctx.fill(); ctx.stroke(); } }
  ctx.lineWidth = 3;
  for (let d = 0; d < S.doors; d++) {
    const y = lotY(IY0 + 2 * d + 1);
    ctx.fillStyle = 'rgba(248,200,56,.9)'; ctx.fillRect(bx0 - 3.1 * T, y - 3, 3.1 * T - 12, 3.2); ctx.fillRect(bx0 - 3.1 * T, y + T, 3.1 * T - 12, 3.2);
    if (z > 0.4) { ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = `800 26px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(d + 1, bx0 - 3.6 * T, y + T / 2 + 2); }
  }
  ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2.6;
  for (const w of S.workers) if (w.veh) { const b = bayOf(w), len = w.veh.len + 14, hw = 22; ctx.strokeRect(b.x - len / 2, b.y - hw, len, hw * 2); }
  for (const r of L.ship) {                                                            // the way out of each shipping door
    const y = by0 + r * T, x = bx0 + L.W * T + 9;
    ctx.fillStyle = 'rgba(248,200,56,.85)'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + i * 9, y + 6); ctx.lineTo(x + i * 9 + 5, y + 6); ctx.lineTo(x + i * 9 - 9, y + T - 6); ctx.lineTo(x + i * 9 - 14, y + T - 6); ctx.closePath(); ctx.fill(); }
  }
}
// the part of the lot that has not been built on yet: a meadow behind a rail fence, waiting for the company to grow
function drawPaddock(ctx, x0, y0, x1, y1) {
  if (x1 - x0 < 60) return;
  const z = CAM.z;
  ctx.fillStyle = '#8ec565'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  ctx.fillStyle = 'rgba(255,255,255,.07)'; for (let x = x0 + 30; x < x1 - 40; x += 190) ctx.fillRect(x, y0, 70, y1 - y0);      // mown stripes
  if (z > 0.3) {
    const sp = SP('tuft', () => makeSprite(20, 12, 10, 11, g => { for (const [x, a] of [[-5, -0.5], [0, 0], [5, 0.5]]) leaf(g, x, 0, -Math.PI / 2 + a, 9, 2.2, '#6aaa3a'); }));
    const fl = SP('daisy', () => makeSprite(10, 10, 5, 5, g => { for (let i = 0; i < 5; i++) circ(g, Math.cos(i * 1.256) * 2.6, Math.sin(i * 1.256) * 2.6, 1.8, '#fff', 0.4); circ(g, 0, 0, 1.5, '#f8c838', 0.4); }));
    const V = R.view;
    for (let j = 0, y = y0 + 34; y < y1 - 20; y += 62, j++) for (let i = 0, x = x0 + 30; x < x1 - 20; x += 74, i++) {
      const h = (hash2(i, j, 77) * 1e6) | 0, px = x + (h % 40) - 20, py = y + ((h >> 6) % 36) - 18;
      if (px < V.x0 - 20 || px > V.x1 + 20 || py < V.y0 - 20 || py > V.y1 + 20) continue;
      const s = (h >> 12) % 5 === 0 ? fl : sp; if ((h >> 15) % 3) ctx.drawImage(s.c, px - s.ax, py - s.ay, s.w, s.h);
    }
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 5.6; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0, y1); ctx.stroke(); ctx.strokeStyle = '#b08a5a'; ctx.lineWidth = 3; ctx.stroke();
  if (z > 0.34 && S.stage < STAGES.length - 1) {                                        // a hopeful little sign
    const sx = x0 + 96, sy = y0 + (y1 - y0) * 0.46;
    ctx.fillStyle = INK; ctx.fillRect(sx - 40, sy, 5, 30); ctx.fillRect(sx + 35, sy, 5, 30);
    ctx.fillStyle = '#fbf3df'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.roundRect(sx - 62, sy - 34, 124, 42, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.font = `900 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('ROOM TO GROW', sx, sy - 19); ctx.font = `800 10px ${FONT}`; ctx.fillStyle = '#6a4a32'; ctx.fillText('Minifolk Market Run', sx, sy - 4);
  }
}
function wallRect(ctx, x, y, w, h) { ctx.fillStyle = '#c9b792'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.rect(x, y, w, h); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(x + 1, y + 1, w - 2, Math.min(3, h - 2)); }
function fixtures() {
  return SP('fixtures', () => makeSprite(144, 58, 0, 56, g => {
    for (let i = 0; i < 5; i++) { box(g, 3 + i * 18, -46, 17, 46, ['#4f7fb8', '#5aa335', '#d8463a', '#4f7fb8', '#e8aa2a'][i], 1.5, 1.2); line(g, 6 + i * 18, -40, 17 + i * 18, -40, 'rgba(61,42,31,.4)', 1); line(g, 6 + i * 18, -36, 17 + i * 18, -36, 'rgba(61,42,31,.4)', 1); circ(g, 16.5 + i * 18, -22, 1.2, '#fbf3df', 0.5); }
    box(g, 100, -24, 40, 5, '#b07a42', 1.2, 1.2); box(g, 102, -19, 4, 19, '#8a5a32', 0.6, 1); box(g, 134, -19, 4, 19, '#8a5a32', 0.6, 1);
    box(g, 106, -36, 15, 12, '#586878', 1.5, 1.1); box(g, 108, -34, 11, 8, '#bfe4f4', 0.8, 0.7); box(g, 125, -31, 9, 7, '#fbf3df', 1, 1); inkLine(g, 136, -24, 136, -40, '#586878', 1.2); circ(g, 136, -42, 3, '#f8d048', 1);
  }));
}
function drawWarehouse(ctx) {
  const L = RT.L, z = CAM.z, bx0 = lotX(IX0), by0 = lotY(IY0), bw = L.W * T, bh = L.H * T, roofA = R.roofA, items = [];
  if (roofA < 0.995) {
    // ---- the floor
    ctx.fillStyle = '#ece2c9'; ctx.fillRect(bx0, by0, bw, bh);
    ctx.fillStyle = '#dbe6ea'; ctx.fillRect(bx0, by0, 3 * T, bh);
    ctx.fillStyle = '#f5e7ad'; ctx.fillRect(bx0 + bw - 3 * T, by0, 2 * T, bh);
    ctx.fillStyle = 'rgba(61,42,31,.06)'; for (let r = 0; r < L.rows; r++) ctx.fillRect(bx0 + 3 * T, by0 + 2 * r * T, bw - 6 * T, T);
    drawColdRoom(ctx, bx0, by0, bw);
    if (z > 0.3) {
      ctx.strokeStyle = 'rgba(232,170,42,.75)'; ctx.lineWidth = 2.2; ctx.beginPath();
      ctx.moveTo(bx0 + 3 * T, by0); ctx.lineTo(bx0 + 3 * T, by0 + bh); ctx.moveTo(bx0 + bw - 3 * T, by0); ctx.lineTo(bx0 + bw - 3 * T, by0 + bh); ctx.moveTo(bx0 + bw - T, by0); ctx.lineTo(bx0 + bw - T, by0 + bh); ctx.stroke();
      ctx.save(); ctx.fillStyle = 'rgba(61,42,31,.2)'; ctx.font = `800 17px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.translate(bx0 + 2.45 * T, by0 + bh / 2 + T * 0.4); ctx.rotate(-Math.PI / 2); ctx.fillText('RECEIVING', 0, 0); ctx.restore();
      ctx.save(); ctx.fillStyle = 'rgba(61,42,31,.2)'; ctx.font = `800 17px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.translate(bx0 + bw - T * 0.5, by0 + bh / 2); ctx.rotate(Math.PI / 2); ctx.fillText('DELIVERIES', 0, 0); ctx.restore();
      for (let d = 0; d < S.doors; d++) { const y = by0 + (2 * d + 1) * T; ctx.fillStyle = 'rgba(248,200,56,.5)'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(bx0 + 3 + i * 11, y + T - 4); ctx.lineTo(bx0 + 9 + i * 11, y + T - 4); ctx.lineTo(bx0 + 21 + i * 11, y + 4); ctx.lineTo(bx0 + 15 + i * 11, y + 4); ctx.closePath(); ctx.fill(); } }
      for (let s = 0; s < L.H; s++) { const p = stagePos(s); ctx.strokeStyle = 'rgba(200,140,30,.8)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.strokeRect(p.x - 19, p.y - 30, 38, 34); ctx.setLineDash([]); }
    }
    // ---- the back wall, seen from inside
    ctx.fillStyle = '#f3e9d2'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.rect(bx0, by0 - WALLH, bw, WALLH); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5f9f48'; ctx.fillRect(bx0 + 1, by0 - 26, bw - 2, 25); ctx.fillStyle = 'rgba(61,42,31,.25)'; ctx.fillRect(bx0 + 1, by0 - 28, bw - 2, 2.4);
    ctx.fillStyle = 'rgba(61,42,31,.08)'; ctx.fillRect(bx0 + 1, by0 - WALLH + 1, bw - 2, 7);
    if (z > 0.3) {
      const farms = Object.keys(S.farms);
      for (let i = 0, x = bx0 + 3.4 * T; x < bx0 + bw - 3.6 * T; x += 1.5 * T, i++) {
        if (i % 3 === 2) { ctx.fillStyle = '#bfe4f4'; ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.rect(x - 4, by0 - 84, 52, 34); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x + 22, by0 - 84); ctx.lineTo(x + 22, by0 - 50); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(x, by0 - 81, 6, 28); continue; }
        const p = farms[(i - ((i / 3) | 0)) % farms.length], s = iconSprite(p);
        ctx.fillStyle = '#fbf3df'; ctx.strokeStyle = '#8a5a32'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.rect(x + 3, by0 - 82, 36, 32); ctx.fill(); ctx.stroke();
        ctx.drawImage(s.c, x + 8, by0 - 79.5, 26, 26);
      }
      // the clock tells the time of day
      const cx = bx0 + 1.5 * T, cy = by0 - 64, a = (S.day % 1) * TAU * 2 - Math.PI / 2;
      ctx.fillStyle = '#fbf3df'; ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(cx, cy, 15, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 8, cy + Math.sin(a) * 8); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a * 12) * 11.5, cy + Math.sin(a * 12) * 11.5); ctx.stroke();
      ctx.fillStyle = '#4f7fb8'; ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.rect(bx0 + bw - 2.6 * T, by0 - 82, 1.9 * T, 30); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fbf3df'; ctx.font = `800 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('ORDERS OUT', bx0 + bw - 1.65 * T, by0 - 66);
    }
    // ---- everything that stands on the floor, back to front
    const fx = fixtures(); items.push({ y: by0 + T - 2, d: () => drawSprite(ctx, fx, bx0 + 1, by0 + T - 8) });
    if (z > 0.34) for (const slot of allSlots()) if (!RT.rackAt[slot] && !roomAt(slot)) {
      const rc = rackRect(slot), hl = R.hl && R.hl.slot === slot;
      ctx.strokeStyle = hl ? 'rgba(90,163,53,.95)' : 'rgba(61,42,31,.26)'; ctx.lineWidth = hl ? 3 : 2; ctx.setLineDash([7, 6]); ctx.strokeRect(rc.x + 5, rc.y + 5, rc.w - 10, rc.h - 10); ctx.setLineDash([]);
      ctx.fillStyle = hl ? 'rgba(90,163,53,.9)' : 'rgba(61,42,31,.26)'; ctx.fillRect(rc.x + T - 8, rc.y + T / 2 - 1.6, 16, 3.2); ctx.fillRect(rc.x + T - 1.6, rc.y + T / 2 - 8, 3.2, 16);
    }
    for (const r of S.racks) items.push({ y: rackRect(r.slot).y + T - 1, d: () => drawRack(ctx, r) });
    plusItems(ctx, items);
    const staged = {};
    for (const o of S.orders) if (o.slot >= 0) { let n = 0, p = o.lines[0].p; for (const l of o.lines) if (l.st > 0) { if (!n) p = l.p; n += l.st; } const e = staged[o.slot] || (staged[o.slot] = { n: 0, p, o, bump: 0, cnt: 0 }); e.n += n; e.cnt++; e.bump = Math.max(e.bump, o.bump || 0); }
    for (const s in staged) { const e = staged[s], p = stagePos(+s); items.push({ y: p.y, d: () => drawStaged(ctx, p, e) }); }
  }
  if (roofA < 0.995) { drawOfficeFloor(ctx); officeItems(ctx, items); }
  for (const w of S.workers) if (!w.out) items.push({ y: w.y + w.oy, d: () => drawWorker(ctx, w) });
  for (const s of RT.sups) items.push({ y: s.y + s.oy, d: () => drawWorker(ctx, s) });
  items.sort((a, b) => a.y - b.y);
  // outside the walls nothing is hidden by the roof; inside, only when it is off
  for (const it of items) it.d();
  if (roofA < 0.995) {
    // ---- the low walls round the floor, with their doors
    let y = by0;
    for (let d = 0; d <= maxDoors(); d++) {
      const gy = d < S.doors ? by0 + (2 * d + 1) * T : by0 + bh;
      if (gy > y) wallRect(ctx, bx0 - 9, y, 9, Math.min(gy, by0 + bh) - y);
      if (d < S.doors) { ctx.fillStyle = '#8a8f98'; ctx.fillRect(bx0 - 12, gy + 2, 16, T - 4); ctx.fillStyle = '#f8c838'; ctx.strokeStyle = INK; ctx.lineWidth = 1.3; for (const yy of [gy - 3, gy + T - 4]) { ctx.beginPath(); ctx.rect(bx0 - 13, yy, 17, 7); ctx.fill(); ctx.stroke(); } y = gy + T; } else break;
    }
    if (z > 0.4) for (let d = S.doors; d < maxDoors(); d++) { const gy = by0 + (2 * d + 1) * T; ctx.strokeStyle = 'rgba(61,42,31,.45)'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]); ctx.strokeRect(bx0 - 14, gy + 5, 19, T - 10); ctx.setLineDash([]); }
    y = by0;
    for (const r of L.ship.concat([L.H])) { const gy = by0 + r * T; if (gy > y) wallRect(ctx, bx0 + bw, y, 9, gy - y); if (r < L.H) { ctx.fillStyle = '#8a8f98'; ctx.fillRect(bx0 + bw - 4, gy + 2, 16, T - 4); ctx.fillStyle = '#5aa335'; ctx.strokeStyle = INK; ctx.lineWidth = 1.3; for (const yy of [gy - 3, gy + T - 4]) { ctx.beginPath(); ctx.rect(bx0 + bw - 4, yy, 17, 7); ctx.fill(); ctx.stroke(); } } y = gy + T; }
    wallRect(ctx, bx0 - 9, by0 + bh, bw + 18, 9);
    drawOfficeWalls(ctx);
    drawDockTags(ctx);
    if (R.sel) drawRoute(ctx, R.sel);
  }
  if (roofA > 0.005) {
    const key = S.stage + '|' + S.doors;
    if (R.roofKey !== key) { if (R.roof) R.roof.width = R.roof.height = 0; R.roof = buildRoof(); R.roofKey = key; }
    ctx.globalAlpha = roofA; ctx.drawImage(R.roof, bx0 - 20, by0 - WALLH - 20, R.roof.width / 1.5, R.roof.height / 1.5); ctx.globalAlpha = 1;
    drawOfficeRoof(ctx, roofA);
  }
}
function drawRack(ctx, r) {
  const rc = rackRect(r.slot), cap = rackCap(r), fill = r.stock <= 0 ? 0 : Math.max(1, Math.round(r.stock / cap * 12)), fr = rackSprite('', 0, r.lv), k = 1 + (r.bump || 0) * 0.07;
  const x = rc.x, y = rc.y + T;
  ctx.save(); ctx.translate(x + T, y); if (k !== 1) ctx.scale(k, 2 - k); ctx.translate(-T, 0);
  ctx.drawImage(fr.c, -fr.ax, -fr.ay, fr.w, fr.h);
  for (let lvl = 0, left = fill; lvl < 3 && left > 0; lvl++, left -= 4) { const s = caseRowSprite(r.p, Math.min(4, left)); ctx.drawImage(s.c, 2 - s.ax, -5 - lvl * 23 - s.ay, s.w, s.h); }
  const ic = iconSprite(r.p);
  ctx.fillStyle = '#fbf3df'; ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(48, -76, 9.5, 0, TAU); ctx.fill(); ctx.stroke(); ctx.drawImage(ic.c, 48 - 8, -76 - 8, 16, 16);
  if (r.next) { const n = iconSprite(r.next); ctx.fillStyle = '#fbf3df'; ctx.beginPath(); ctx.arc(72, -76, 7.5, 0, TAU); ctx.fill(); ctx.stroke(); ctx.drawImage(n.c, 72 - 6, -76 - 6, 12, 12); ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(58.5, -76); ctx.lineTo(63.5, -76); ctx.moveTo(61.5, -78.5); ctx.lineTo(64, -76); ctx.lineTo(61.5, -73.5); ctx.stroke(); }
  if (R.hl && R.hl.rack === r.slot) { ctx.strokeStyle = 'rgba(248,208,72,.95)'; ctx.lineWidth = 3; ctx.strokeRect(-2, -80, 100, 82); }
  ctx.restore();
  // a low-stock flag, so an empty rack is easy to spot
  if (r.stock <= 0 && !r.inc && CAM.z > 0.4 && Math.sin(R.t * 5) > -0.3) { const w = iconSprite('warn'); ctx.drawImage(w.c, x + T - 9, y - 50, 18, 18); }
}
function drawStaged(ctx, p, e) {
  const n = e.n, layers = n <= 0 ? 0 : Math.min(6, Math.ceil(n / 3)), sp = palletSprite(e.p, layers, false), k = 1 + e.bump * 0.08;
  ctx.drawImage(sp.c, p.x - sp.ax * k, p.y - sp.ay * k, sp.w * k, sp.h * k);
  if (CAM.z > 0.5 && e.o) { const c = CUST[e.o.c], s = iconSprite(CTYPES[c.type].icon), done = allPicked(e.o); ctx.fillStyle = done ? '#c8ecb0' : '#fbf3df'; ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(p.x + 13, p.y - 8 - layers * 8.4, 7.5, 0, TAU); ctx.fill(); ctx.stroke(); ctx.drawImage(s.c, p.x + 13 - 6, p.y - 14 - layers * 8.4, 12, 12); }
}
function drawWorker(ctx, w) {
  const z = CAM.z, roofed = R.roofA > 0.6 && !w.lead && inside(...tileOf(w.x, w.y)) || (R.roofA > 0.6 && (w.lead || inOffice(w.x, w.y)));
  if (roofed) return;
  const x = w.x, y = w.y; w.x += w.ox; w.y += w.oy;
  w.gear = (w.role === 'recv' || w.role === 'pick') ? Math.min(5, upLv(w.role + '_carry')) : (w.carry && w.carry.n > 3 ? 1 : 0);
  if (!w.moving) w.bob += 0.016;
  if (z > 0.3) { plusWorkerUnder(ctx, w); drawFigure(ctx, w, 1); plusWorker(ctx, w); } else if (z > 0.1) drawFigureDot(ctx, w, clamp(0.26 / z, 1, 2));
  if (R.sel === w && z > 0.3) { ctx.strokeStyle = 'rgba(248,208,72,.95)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse(w.x, w.y, 13, 5.5, 0, 0, TAU); ctx.stroke(); }
  if (w.phase === 'act' && w.actMax > 0.5 && z > 0.45) {                              // a little ring that fills while they work
    const u = 1 - w.act / w.actMax; ctx.lineWidth = 3.2; ctx.strokeStyle = 'rgba(61,42,31,.5)'; ctx.beginPath(); ctx.arc(w.x, w.y - 37, 5.2, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#f8d048'; ctx.beginPath(); ctx.arc(w.x, w.y - 37, 5.2, -Math.PI / 2, -Math.PI / 2 + u * TAU); ctx.stroke();
  }
  w.x = x; w.y = y;
}
function drawRoute(ctx, w) {
  if (w.out || !w.steps) return;
  ctx.strokeStyle = w.sup ? 'rgba(90,163,53,.9)' : 'rgba(216,70,58,.85)'; ctx.lineWidth = 3; ctx.setLineDash([3, 8]); ctx.beginPath(); ctx.moveTo(w.x, w.y);
  for (const p of w.path) ctx.lineTo(p.x, p.y);
  let px = w.path.length ? w.path[w.path.length - 1] : w;
  for (let i = w.si + 1; i < w.steps.length; i++) { const sp = stepSpot(w.steps[i]), fake = { x: px.x, y: px.y, jit: w.jit }; for (const q of walkPath(fake, sp.x, sp.y)) ctx.lineTo(q.x, q.y); px = sp; }
  ctx.stroke(); ctx.setLineDash([]);
  for (let i = w.si; i < w.steps.length; i++) { const s = w.steps[i]; if (s.px == null) continue; ctx.fillStyle = '#fbf3df'; ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(s.px, s.py, 7, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = INK; ctx.font = `800 10px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(i - w.si + 1, s.px, s.py + 0.5); }
}
function drawDockTags(ctx) {
  if (CAM.z < 0.42) return;
  for (const t of RT.trucks) {
    if (t.state !== 'dock' || t.door < 0) continue;
    const p = doorPos(t.door), s = iconSprite(t.p), x = p.x - 40, y = p.y - 30 - t.bump * 3;
    ctx.fillStyle = '#fbf3df'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5; rrect(ctx, x - 25, y - 11, 50, 22, 9); ctx.fill(); ctx.stroke();
    ctx.drawImage(s.c, x - 22, y - 9, 18, 18);
    ctx.fillStyle = INK; ctx.font = `800 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(Math.max(0, t.left), x + 9, y + 1);
  }
}
// the roof and the front wall, painted once for each size of building
function buildRoof() {
  const L = RT.L, bw = L.W * T, bh = L.H * T, sc = 1.5, c = newCanvas((bw + 40) * sc, (bh + WALLH + 40) * sc), g = c.getContext('2d');
  g.scale(sc, sc); g.translate(20, 20); g.lineJoin = 'round'; g.lineCap = 'round';
  g.fillStyle = 'rgba(30,20,10,.22)'; g.fillRect(-4, 8, bw + 14, bh + WALLH);                                       // shadow
  // roof
  box(g, -7, -7, bw + 14, bh + 12, '#5f9f48', 3, 2);
  g.save(); g.beginPath(); g.rect(-6, -6, bw + 12, bh + 10); g.clip();
  g.strokeStyle = 'rgba(30,60,20,.22)'; g.lineWidth = 1.4; for (let x = 4; x < bw + 8; x += 12) { g.beginPath(); g.moveTo(x, -8); g.lineTo(x, bh + 8); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(-8, bh * 0.5 - 12, bw + 16, 12); g.fillStyle = 'rgba(20,50,10,.16)'; g.fillRect(-8, bh * 0.5, bw + 16, 9);
  g.restore();
  for (let x = 2 * T; x < bw - 1.5 * T; x += 3 * T) for (const yy of [bh * 0.2, bh * 0.76]) { box(g, x, yy - 12, 60, 24, '#9ad0e8', 3, 1.6); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x + 5, yy - 9, 10, 18); }
  const cx = bw / 2, cy = bh / 2 - 2, rr = Math.min(62, bh * 0.2);
  circ(g, cx, cy, rr, '#f8c838', 2.4); circ(g, cx, cy, rr - 7, '#fbf3df', 1.4);
  g.save(); g.translate(cx - rr * 0.6, cy - rr * 0.62); g.scale(rr * 1.2 / 32, rr * 1.2 / 32); drawIcon(g, 'crate'); g.restore();
  for (const [vx, vy] of [[bw - 56, 26], [34, bh - 44]]) { box(g, vx, vy, 28, 20, '#cfd4da', 3, 1.5); line(g, vx + 4, vy + 6, vx + 24, vy + 6, 'rgba(61,42,31,.4)', 1.2); line(g, vx + 4, vy + 12, vx + 24, vy + 12, 'rgba(61,42,31,.4)', 1.2); }
  for (let d = 0; d < S.doors; d++) box(g, -16, (2 * d + 1) * T + WALLH - 2, 12, T + 4, '#f8c838', 2, 1.6);
  for (const r of L.ship) box(g, bw + 5, r * T + WALLH - 2, 12, T + 4, '#5aa335', 2, 1.6);
  // front wall
  box(g, -3, bh + 4, bw + 6, WALLH - 4, '#f3e9d2', 2, 2);
  g.fillStyle = '#5f9f48'; g.fillRect(-2, bh + WALLH - 22, bw + 4, 21); g.fillStyle = 'rgba(61,42,31,.1)'; g.fillRect(-2, bh + 5, bw + 4, 8);
  const sw = Math.min(bw - 60, 330);
  box(g, cx - sw / 2, bh + 16, sw, 38, '#f8c838', 8, 2.2);
  g.fillStyle = INK; g.font = `800 ${Math.min(25, sw / 13.5)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('MINIFOLK MARKET RUN', cx, bh + 36.5);
  for (let x = 20; x < bw - 50; x += 2 * T) { if (Math.abs(x + 20 - cx) < sw / 2 + 14) continue; box(g, x, bh + 22, 40, 28, '#bfe4f4', 2, 1.6); line(g, x + 20, bh + 22, x + 20, bh + 50, INK, 1.2); }
  box(g, cx - 13, bh + 58, 26, WALLH - 60, '#8a5a32', 2, 1.8); circ(g, cx + 7, bh + 78, 1.8, '#f8d048', 0.8);
  return c;
}

// ---------------------------------------------------------------- signs over the map: orders, things to buy, names
function bubble(ctx, x, y, icon, opt) {
  const z = CAM.z, rp = clamp(22 * Math.sqrt(z), 11, 20) * (opt.k || 1), r = rp / z, bob = opt.bob ? Math.sin(R.t * 3 + x) * 2 / z : 0, cy = y - r * 1.35 + bob;
  ctx.fillStyle = opt.bg || '#fbf3df'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6 / z;
  ctx.beginPath(); ctx.moveTo(x, y + bob); ctx.lineTo(x - r * 0.42, cy + r * 0.8); ctx.lineTo(x + r * 0.42, cy + r * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, cy, r, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - r * 0.36, cy + r * 0.86); ctx.lineTo(x + r * 0.36, cy + r * 0.86); ctx.lineTo(x, y + bob - 2 / z); ctx.closePath(); ctx.fill();
  const s = iconSprite(icon), d = r * 1.36; ctx.drawImage(s.c, x - d / 2, cy - d / 2, d, d);
  if (opt.ring != null) { ctx.lineWidth = 3.4 / z; ctx.strokeStyle = opt.ringCol; ctx.beginPath(); ctx.arc(x, cy, r - 1.7 / z, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(opt.ring, 0.02, 1)); ctx.stroke(); }
  if (opt.badge) { const br = r * 0.44; ctx.fillStyle = opt.badgeCol || '#d8463a'; ctx.lineWidth = 1.3 / z; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(x + r * 0.78, cy - r * 0.72, br, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = `800 ${br * 1.4}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(opt.badge, x + r * 0.78, cy - r * 0.68); }
}
function drawMarkers(ctx) {
  const z = CAM.z;
  // customers
  for (const id in W.cust) {
    const c = W.cust[id]; if (!inView(c.x, c.y, 300)) continue;
    const cs = S.cust[id], top = c.y - (z > 0.3 ? c.h + 22 : 30);
    if (cs && cs.signed) {
      const o = cs.open && S.orders.find(q => q.id === cs.open);
      if (o && o.big) {
        const left = (o.due - S.t) / (o.due - o.t0), late = left <= 0;
        bubble(ctx, c.x, top, 'gift', { ring: late ? 1 : left, ringCol: late ? '#d8463a' : '#f5a020', bob: true, bg: late ? '#ffd8d0' : '#ffe9a0', badge: o.lines.some(l => l.ld > 0) ? '✓' : late ? '!' : '★', badgeCol: late ? '#d8463a' : '#f5a020', k: 1.25 });
      } else if (o) {
        const left = (o.due - S.t) / (o.due - o.t0), late = left <= 0, onway = o.lines.some(l => l.ld > 0);
        bubble(ctx, c.x, top, o.lines[0].p, { ring: late ? 1 : left, ringCol: late ? '#d8463a' : left < 0.3 ? '#e8843a' : '#5aa335', bob: true, bg: late ? '#ffd8d0' : '#fbf3df', badge: onway ? '✓' : late ? '!' : o.fav ? '♥' : o.so ? '↻' : null, badgeCol: onway ? '#5aa335' : late ? '#d8463a' : o.fav ? '#e85a8a' : o.so ? '#4f7fb8' : '#d8463a', k: o.bump ? 1 + o.bump * 0.1 : 1 });
      } else if (z > 0.2) { const s = iconSprite('heart'), d = clamp(15 / z, 14, 60); ctx.globalAlpha = 0.9; ctx.drawImage(s.c, c.x - d / 2, top - d, d, d); ctx.globalAlpha = 1; }
    } else if (z > 0.11 && custAvail(c.def)) { if (custReady(c.def)) bubble(ctx, c.x, top, 'plus', { k: 0.8, bob: S.coins >= custCost(c.def) }); else bubble(ctx, c.x, top, 'handshake', { k: 0.7, bg: '#e8dcc0' }); }
  }
  // farms: what grows where, and which could be signed
  for (const p in W.farms) {
    const f = W.farms[p]; if (!inView(f.cx, f.cy, 400)) continue;
    if (S.farms[p]) { if (z < 0.22) bubble(ctx, f.cx, f.cy, p, { k: 0.85 }); }
    else if (PROD[p].i <= S.level && !farmReady(p)) bubble(ctx, f.sx, f.sy - 54, 'tag', { k: 0.8, bg: '#e8dcc0' });
    else if (PROD[p].i <= S.level) bubble(ctx, f.sx, f.sy - 54, 'plus', { k: 0.85, bob: S.coins >= farmCost(PROD[p]) });
    else if (z > 0.2) bubble(ctx, f.sx, f.sy - 54, 'lock', { k: 0.7, bg: '#e8dcc0' });
  }
  // the driver hands over at the door
  for (const w of S.workers) {
    if (!w.out || !w.veh || !w.veh.dropAt) continue;
    const c = w.veh.dropAt; if (!inView(c.x, c.y, 200)) continue;
    const u = 1 - w.dropT / (w.dropMax || 1), st = w.trip.stops[w.trip.i], p = st ? Object.keys(st.items)[0] : 'apple';
    if (z > 0.3) { const fx0 = lerp(w.veh.x, c.x + c.w * T * 0.2, Math.min(1, u * 2.2)), fy0 = lerp(w.veh.y, c.y + 8, Math.min(1, u * 2.2)); drawFigure(ctx, { x: fx0, y: fy0, face: Math.atan2(c.y - w.veh.y, c.x - w.veh.x), bob: R.t, moving: u < 0.45, pose: u >= 0.45 ? 'reach' : null, act: R.t, carry: { n: Math.min(3, st ? st.n : 1), p }, head: w.head, role: w.role, sup: w.sup, pop: 0, gear: 0 }, 1); }
    const r = 7 / Math.max(0.3, z); ctx.lineWidth = 4 / Math.max(0.3, z); ctx.strokeStyle = 'rgba(61,42,31,.55)'; ctx.beginPath(); ctx.arc(w.veh.x, w.veh.y - 34 / Math.max(0.5, z), r, 0, TAU); ctx.stroke(); ctx.strokeStyle = '#f8d048'; ctx.beginPath(); ctx.arc(w.veh.x, w.veh.y - 34 / Math.max(0.5, z), r, -Math.PI / 2, -Math.PI / 2 + u * TAU); ctx.stroke();
  }
  drawCalls(ctx);
  drawPhoning(ctx);
  if (z < 0.2) { const L = RT.L; bubble(ctx, lotX(IX0 + L.W / 2), lotY(IY0 + L.H / 2), 'warehouse', { k: 1.15, bg: '#ffe9a0' }); }
  drawMarkers2(ctx);
  // whatever is going on in town
  for (const ev of RT.events) { if (!ev.x || ev.k === 'heat' || ev.k === 'cold' || !inView(ev.x, ev.y, 400)) continue; bubble(ctx, ev.x, ev.y - (z > 0.4 ? 70 : 20), EVK[ev.k].icon, { k: 1.1, bg: '#ffe9a0', bob: true, ring: (ev.t1 - S.t) / (ev.t1 - ev.t0), ringCol: EVK[ev.k].road ? '#d8463a' : '#5aa335' }); }
}
function drawLabels(ctx) {
  const z = CAM.z, dpr = CAM.dpr; if (z > 0.3) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const a = clamp((0.3 - z) / 0.08, 0, 1); ctx.globalAlpha = a;
  for (const l of W.labels) {
    const [sx, sy] = w2s(l.x, l.y - (l.town ? 9.5 * T : 34 * T)); if (sx < -150 || sx > CAM.vw + 150 || sy < -40 || sy > CAM.vh + 40) continue;
    const open = !l.town || (S.towns[l.town] && S.towns[l.town].open), fsz = l.town ? 16 : 19;
    ctx.font = `800 ${fsz}px ${FONT}`; const tw = ctx.measureText(l.text).width + (open ? 0 : 22);
    ctx.fillStyle = open ? 'rgba(251,243,223,.94)' : 'rgba(232,220,192,.92)'; ctx.strokeStyle = INK; ctx.lineWidth = 1.8; rrect(ctx, sx - tw / 2 - 11, sy - fsz * 0.78, tw + 22, fsz * 1.56, fsz * 0.78); ctx.fill(); ctx.stroke();
    if (!open) { const s = iconSprite('lock'); ctx.drawImage(s.c, sx - tw / 2 - 4, sy - 10, 20, 20); }
    ctx.fillStyle = INK; ctx.fillText(l.text, sx + (open ? 0 : 11), sy + 1);
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- one whole frame
function daylight() {
  if (typeof SET !== 'undefined' && !SET.dayNight) return [0, 0];
  const sun = Math.cos(((S.day % 1) - 0.5) * TAU);
  return [clamp((-sun - 0.2) / 0.45, 0, 1), clamp(1 - Math.abs(sun + 0.05) / 0.32, 0, 1)];
}
function render(dt) {
  const ctx = R.ctx, dpr = CAM.dpr; R.t += dt; R.tick++;
  updateCam(dt);
  const z = CAM.z, hw = CAM.vw / 2 / z, hh = CAM.vh / 2 / z;
  R.view = { x0: CAM.x - hw, y0: CAM.y - hh, x1: CAM.x + hw, y1: CAM.y + hh };
  // the roof goes back on as you zoom out, but never while the whole depot only just fits the screen (a phone held upright)
  const fitZ = Math.min(CAM.vw / ((RT.L.W + 6.6) * T), (CAM.vh - 190) / ((RT.L.H + 3.2) * T)), rz1 = Math.min(ROOF_Z1, fitZ * 0.85), rz0 = rz1 * 0.62;
  const ra = clamp((rz1 - z) / (rz1 - rz0), 0, 1); R.roofA = ra * ra * (3 - 2 * ra);
  const [night, dusk] = daylight(); R.night = night;
  drawChunks(ctx);
  ctx.setTransform(z * dpr, 0, 0, z * dpr, (CAM.vw / 2 - CAM.x * z) * dpr, (CAM.vh / 2 - CAM.y * z) * dpr);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (GFX.ultra) { ultraTick(dt); drawGlints(ctx); }
  const lotVis = R.view.x1 > lotX(-2) && R.view.x0 < lotX(LW + 2) && R.view.y1 > lotY(-3) && R.view.y0 < lotY(LH + 2);
  if (lotVis) drawYard(ctx);
  if (z > 0.14) drawSignals(ctx);
  drawMovers(ctx, dt);
  drawRoutes(ctx);
  drawVehicles(ctx);
  drawEvents(ctx, dt);
  drawPeds(ctx);
  if (lotVis) drawWarehouse(ctx);
  drawRivalMarks(ctx);
  if (GFX.ultra) { drawSplashes(ctx); drawCloudShadows(ctx, night); drawBirds(ctx, night); }
  if (night > 0.01 || dusk > 0.01) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `rgb(${Math.round(255 - night * 150 - dusk * 4)},${Math.round(255 - night * 132 - dusk * 34)},${Math.round(255 - night * 62 - dusk * 62)})`; ctx.fillRect(0, 0, R.cv.width, R.cv.height);
    ctx.globalCompositeOperation = 'source-over';
    if (night > 0.05) {
      ctx.setTransform(z * dpr, 0, 0, z * dpr, (CAM.vw / 2 - CAM.x * z) * dpr, (CAM.vh / 2 - CAM.y * z) * dpr);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = night * 0.62; const gl = glowSprite(), kk = z < 0.12 ? 2.2 : 1;
      for (const l of W.lights) if (inView(l.x, l.y, 200) && !(l.o && !grown(l.o))) { const r = l.r * 2.6 * kk; ctx.drawImage(gl, l.x - r, l.y - r, r * 2, r * 2); }
      if (lotVis) { const L = RT.L; for (let x = lotX(IX0 + 1.5); x < lotX(IX0 + L.W); x += 3 * T) for (let y = lotY(IY0 + 1); y < lotY(IY0 + L.H); y += 3 * T) ctx.drawImage(gl, x - 150, y - 150, 300, 300); }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
  }
  { const hot = eventOn('heat'), chill = eventOn('cold'); if (hot || chill) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = hot ? 'rgba(255,186,70,.075)' : 'rgba(120,170,255,.085)'; ctx.fillRect(0, 0, R.cv.width, R.cv.height); } }
  drawWeather(ctx, dt);
  drawSeason(ctx);
  if (GFX.ultra) drawVignette(ctx);
  ctx.setTransform(z * dpr, 0, 0, z * dpr, (CAM.vw / 2 - CAM.x * z) * dpr, (CAM.vh / 2 - CAM.y * z) * dpr);
  drawMarkers(ctx);
  drawRivalFlags(ctx);
  drawFx(ctx, dt);
  drawLabels(ctx);
  bakeSome();
}

// ---------------------------------------------------------------- what is under a finger
function pickAt(wx, wy) {
  const z = CAM.z, L = RT.L, open = R.roofA < 0.5;
  // signs first: they float above everything
  for (const id in W.cust) { const c = W.cust[id], top = c.y - (z > 0.3 ? c.h + 22 : 30), r = clamp(22 * Math.sqrt(z), 11, 20) / z * 1.5; if (Math.hypot(wx - c.x, wy - (top - r)) < r * 1.25) return { type: 'cust', id }; }
  if (open) {
    let best = null, bd = 30;
    for (const w of S.workers.concat(RT.sups)) { if (w.out) continue; const d = Math.hypot(wx - w.x - w.ox, wy - (w.y + w.oy - 15)); if (d < bd) { bd = d; best = w; } }
    if (best) return { type: 'worker', w: best };
  }
  for (const ev of RT.events) { if (!ev.x || ev.k === 'heat' || ev.k === 'cold') continue; const r = clamp(22 * Math.sqrt(z), 11, 20) * 1.1 / z, top = ev.y - (z > 0.4 ? 70 : 20); if (Math.hypot(wx - ev.x, wy - (top - r * 1.35)) < r * 1.3) return { type: 'event', ev }; }
  for (const v of VEHS) { if (Math.hypot(wx - v.x, wy - v.y) < Math.max(v.len / 2 + 10, 20 / z)) { if (v.own === 'farm') { const t = RT.trucks.find(q => q.veh === v); return { type: 'farm', p: t ? t.p : 'apple' }; } if (v.w && (v.w.out || !open)) return { type: 'veh', w: v.w }; if (v.w) return { type: 'veh', w: v.w }; } }
  const [lx, ly] = [(wx / T) - LX0, (wy / T) - LY0];
  if (lx >= IX0 - 0.6 && lx < IX0 + L.W + 0.4 && ly >= 0 && ly < IY0 + L.H + 0.3) {
    if (!open) return { type: 'warehouse' };
    if (lx < IX0 + 0.5) for (let d = 0; d < maxDoors(); d++) if (Math.abs(ly - (IY0 + 2 * d + 1.5)) < 0.7) return { type: 'door', d };
    for (const r of S.racks) { const rc = rackRect(r.slot); if (wx >= rc.x && wx < rc.x + rc.w && wy >= rc.y - 34 && wy < rc.y + rc.h) return { type: 'rack', slot: r.slot }; }
    for (const r of S.rooms) { const rc = rackRect(r.slot); if (wx >= rc.x && wx < rc.x + rc.w && wy >= rc.y - 34 && wy < rc.y + rc.h) return { type: 'room', slot: r.slot }; }
    for (const s of allSlots()) if (!RT.rackAt[s] && !roomAt(s)) { const rc = rackRect(s); if (wx >= rc.x && wx < rc.x + rc.w && wy >= rc.y && wy < rc.y + rc.h) return { type: 'slot', slot: s }; }
    if (lx >= IX0 + L.W - 3 && lx < IX0 + L.W - 1) return { type: 'staging' };
    return { type: 'floor' };
  }
  for (const id in W.cust) { const c = W.cust[id]; if (Math.abs(wx - c.x) < c.w * T / 2 + 4 && wy > c.y - c.h - 34 && wy < c.y + 10) return { type: 'cust', id }; }
  for (const p in W.farms) { const f = W.farms[p]; if (wx >= f.x0 * T && wx < (f.x0 + 10) * T && wy >= f.y0 * T - 20 && wy < (f.y0 + 10) * T) return { type: 'farm', p }; }
  if (z < 0.3) for (const l of W.labels) if (l.town && Math.abs(wx - l.x) < 14 * T && Math.abs(wy - l.y) < 10 * T) return { type: 'town', id: l.town };
  if (lx >= OFF.x0 && lx < OFF.x1 && ly >= OFF.yt && ly < OFF.y1) return { type: 'office', lx };
  if (lx >= 0 && lx < LW && ly >= 0 && ly < LH) return { type: 'yard' };
  return null;
}
;(window.__stage = window.__stage || []).push('render.js loaded');
