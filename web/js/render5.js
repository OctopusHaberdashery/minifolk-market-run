// Minifolk Market Run — drawing for what 0.6 added: ripening rooms, forklifts and their chargers, the tea urn,
// inspectors and checkers, the rival's flag, and the turn of the seasons.
'use strict';

Object.assign(ICON, {
  flag(g) { line(g, 9, 5, 9, 28, INK, 3.4); line(g, 9, 5, 9, 28, '#8a6a4a', 1.8); poly(g, [10, 6, 26, 9, 21, 13.5, 26, 18, 10, 20]); fs(g, '#8a4fb0', 1.4); circ(g, 16, 13, 2.4, '#f4e8ff', 0.8); },
  leaf(g) { g.beginPath(); g.moveTo(6, 25); g.quadraticCurveTo(5, 9, 25, 6); g.quadraticCurveTo(27, 24, 6, 25); fs(g, '#e08a2a', 1.4); line(g, 7, 24, 22, 9, '#a85a18', 1.4); line(g, 13, 18, 13, 11, '#a85a18', 1); line(g, 17, 14, 22, 15, '#a85a18', 1); },
  petal(g) { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - Math.PI / 2; g.beginPath(); g.ellipse(16 + Math.cos(a) * 6.5, 16 + Math.sin(a) * 6.5, 5.6, 4, a, 0, TAU); fs(g, '#f6b6cc', 1.2); } circ(g, 16, 16, 3.4, '#f8d048', 1.1); },
});
Object.assign(OUTFIT, {
  qc: { body: '#f4f7f8', legs: '#3f6f7a', hat: '#2f9e96', vest: null },
  check: { body: '#e8b84a', legs: '#5a4a3a', hat: null, vest: '#fbf3df' },
});

// ---------------------------------------------------------------- the seasons: the colour of the ground and the trees
const GP_BASE = { 0: GP[0].slice(), 8: GP[8].slice(), 9: GP[9].slice(), 4: GP[4].slice() };
const SEASON_TINT = [null, ['#c8cc6a', 0.16], ['#c9a24a', 0.3], ['#f1f5f8', 0.7]];
const TREE_COLS = [
  [['#5aaa48', '#f6c2d6'], ['#6aba4a', '#fbe0ea'], ['#48a05a', '#c8e89a'], ['#8aba3a', '#f8d8e4']],
  null,
  [['#d8862a', '#f0b040'], ['#c8502a', '#e8843a'], ['#b89a2a', '#e8c84a'], ['#a8482a', '#d87838']],
  [['#8a9a8a', '#f4f8fa'], ['#7a8a80', '#f4f8fa'], ['#5a7a62', '#eef4f6'], ['#8a9486', '#f4f8fa']],
];
let RSEASON = 1;
const seasonTree = v => (TREE_COLS[RSEASON] ? TREE_COLS[RSEASON][v % 4] : null);
function seasonArt() {
  const s = S ? seasonNow() : 1; if (s === RSEASON && seasonArt.done) return;
  seasonArt.done = true; RSEASON = s;
  const t = SEASON_TINT[s];
  for (const k of [0, 8, 9, 4]) GP[k] = GP_BASE[k].map(c => (t ? mix(c, t[0], k === 4 ? t[1] * 0.6 : t[1]) : c));
  for (const key of Object.keys(ART.spr)) if (/^(tree|bush|pine):/.test(key)) delete ART.spr[key];
  if (typeof flushChunks === 'function' && R.chunks) flushChunks();
}
// leaves in autumn, blossom in spring, and snow when a winter sky is grey
function drawSeason(ctx) {
  if (!S || (typeof SET !== 'undefined' && SET.weather === false)) return;
  const s = RSEASON, cw = R.cv.width, ch = R.cv.height, dpr = CAM.dpr, t = R.t, many = GFX.ultra ? 2.4 : 1, area = cw * ch / (1400 * 900 * dpr * dpr);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (s === 3) {
    const k = Math.max(R.grey || 0, R.wet || 0); if (k < 0.12) return;
    const n = Math.round(90 * k * area * many); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath();
    for (let i = 0; i < n; i++) { const sp = 0.5 + hash2(i, 3, 17) * 0.8, x = ((hash2(i, 1, 19) * cw + Math.sin(t * 0.8 + i) * 26 * dpr + t * 16 * dpr) % (cw + 40)) - 20, y = ((hash2(i, 2, 23) * ch + t * 62 * dpr * sp) % (ch + 40)) - 20, r = (1.2 + sp * 1.5) * dpr; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
    ctx.fill(); return;
  }
  if (s !== 2 && s !== 0) return;
  if ((R.night || 0) > 0.7) return;
  const n = Math.round((s === 2 ? 11 : 7) * area * many), cols = s === 2 ? ['#e08a2a', '#c8502a', '#e8c84a'] : ['#f8c8d8', '#fbe4ec', '#f6b6cc'];
  for (let i = 0; i < n; i++) {
    const sp = 0.6 + hash2(i, 5, 31) * 0.8, x = ((hash2(i, 1, 37) * cw + t * 44 * dpr * sp + Math.sin(t * 1.3 + i * 2) * 30 * dpr) % (cw + 60)) - 30, y = ((hash2(i, 2, 41) * ch + t * 30 * dpr * sp) % (ch + 60)) - 30;
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * (1 + sp) + i); ctx.scale(dpr, dpr * Math.abs(Math.cos(t * 2.2 * sp + i)) * 0.9 + 0.1 * dpr);
    ctx.fillStyle = cols[i % 3]; ctx.globalAlpha = 0.85; ctx.beginPath(); if (s === 2) ctx.ellipse(0, 0, 5.2, 2.6, 0, 0, TAU); else ctx.ellipse(0, 0, 3.2, 2.2, 0, 0, TAU); ctx.fill(); ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- on the depot floor
function drawRoom(ctx, r) {
  const rc = rackRect(r.slot), x = rc.x, y = rc.y + T, k = 1 + (r.bump || 0) * 0.06, used = roomUsed(r), cap = roomCap(r), ripe = r.lots.some(l => lotRipe(l));
  ctx.save(); ctx.translate(x + T, y); if (k !== 1) ctx.scale(k, 2 - k); ctx.translate(-T, 0);
  ctx.fillStyle = 'rgba(30,22,10,.2)'; ctx.fillRect(1, -4, 94, 7);
  ctx.fillStyle = '#eef0dc'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.rect(1, -84, 94, 82); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d9dcc0'; for (let i = 1; i < 4; i++) ctx.fillRect(1 + i * 23.5, -83, 1.4, 80);
  ctx.fillStyle = '#c8b23a'; ctx.fillRect(2, -84, 92, 8); ctx.strokeRect(1, -84, 94, 8);
  // the door, with a window that glows the colour of what is inside
  ctx.fillStyle = '#b9c2b0'; ctx.beginPath(); ctx.rect(56, -66, 30, 64); ctx.fill(); ctx.stroke();
  const fill = clamp(used / cap, 0, 1), glow = used ? (ripe ? '#f8d048' : '#9ad06a') : '#5a6a6a';
  ctx.fillStyle = glow; ctx.beginPath(); ctx.rect(61, -60, 20, 18); ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK; ctx.fillRect(59, -32, 3, 9);
  // how full it is
  ctx.fillStyle = '#fbf3df'; ctx.beginPath(); ctx.rect(8, -34, 40, 9); ctx.fill(); ctx.stroke(); ctx.fillStyle = ripe ? '#e8a82a' : '#6aa84a'; ctx.fillRect(9, -33, 38 * fill, 7);
  const ic = iconSprite(r.lots.length ? r.lots[0][0] : 'banana');
  ctx.fillStyle = '#fbf3df'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(28, -56, 12, 0, TAU); ctx.fill(); ctx.stroke(); ctx.drawImage(ic.c, 28 - 10, -56 - 10, 20, 20);
  // the lamp: green and blinking when a load is ready to come out
  ctx.fillStyle = ripe ? (Math.sin(R.t * 6) > 0 ? '#7be04a' : '#3f8a2a') : used ? '#e8a82a' : '#8a8f98'; ctx.beginPath(); ctx.arc(88, -79.5, 3.2, 0, TAU); ctx.fill(); ctx.stroke();
  if (R.hl && R.hl.room === r.slot) { ctx.strokeStyle = 'rgba(248,208,72,.95)'; ctx.lineWidth = 3; ctx.strokeRect(-2, -87, 100, 89); }
  ctx.restore();
}
function plusItems(ctx, items) {
  const z = CAM.z, bx0 = lotX(IX0), by0 = lotY(IY0);
  for (const r of S.rooms) items.push({ y: rackRect(r.slot).y + T - 1, d: () => drawRoom(ctx, r) });
  if (z < 0.34) return;
  // the tea urn on its trolley, by the lockers
  items.push({ y: by0 + T + 6, d: () => {
    const x = bx0 + 1.72 * T, y = by0 + T + 7;
    ctx.fillStyle = 'rgba(30,22,10,.2)'; ctx.beginPath(); ctx.ellipse(x, y, 11, 3.5, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.fillStyle = '#a8794a'; ctx.beginPath(); ctx.rect(x - 10, y - 13, 20, 4); ctx.fill(); ctx.stroke(); ctx.fillRect(x - 9, y - 9, 2.4, 8); ctx.fillRect(x + 6.6, y - 9, 2.4, 8);
    ctx.fillStyle = '#c9d2d8'; ctx.beginPath(); ctx.rect(x - 6, y - 29, 12, 16); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#8a8f98'; ctx.fillRect(x - 7, y - 31, 14, 3); ctx.fillStyle = '#d8463a'; ctx.fillRect(x + 5, y - 19, 4, 2.4);
    if (S.workers.some(w => w.brk && w.phase === 'act')) { ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.6; for (let i = 0; i < 2; i++) { const u = (R.t * 0.7 + i * 0.5) % 1; ctx.globalAlpha = 1 - u; ctx.beginPath(); ctx.arc(x - 2 + i * 4 + Math.sin(u * 5 + i) * 2, y - 33 - u * 14, 2 + u * 2, 0, TAU); ctx.stroke(); } ctx.globalAlpha = 1; }
  } });
  // a charger on the dock wall for each forklift
  for (let k = 0; k < (S.forks || 0); k++) { const p = chargeSpot(k); items.push({ y: p.py - 20, d: () => {
    const x = bx0 + 3, y = p.py - 6; ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.fillStyle = '#f8c838'; ctx.beginPath(); ctx.rect(x, y - 20, 10, 16); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(x + 6, y - 18); ctx.lineTo(x + 3, y - 11.5); ctx.lineTo(x + 5.4, y - 11.5); ctx.lineTo(x + 4, y - 6); ctx.lineTo(x + 7.4, y - 13); ctx.lineTo(x + 5, y - 13); ctx.closePath(); ctx.fill();
  } }); }
  // a little clock on any rack with tired stock
  if (z > 0.5) for (const r of S.racks) { if (!r.lots || !r.lots.length || (S.day - r.lots[0][1]) / lifeOf(r.p) <= TIRED) continue; const rc = rackRect(r.slot), ic = iconSprite('clock'); items.push({ y: rc.y + T, d: () => { ctx.fillStyle = '#ffe9a0'; ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(rc.x + 22, rc.y + T - 76, 8, 0, TAU); ctx.fill(); ctx.stroke(); ctx.drawImage(ic.c, rc.x + 15, rc.y + T - 83, 14, 14); } }); }
}
// what a worker has with them: a forklift under a receiver who drives one, a mug on a break, a clipboard
function plusWorkerUnder(ctx, w) {
  if (w.fork && !w.brk && !w.out) {
    const ic = iconSprite('forklift'), dir = Math.cos(w.face) < -0.2 ? -1 : 1, bob = w.moving ? Math.sin(R.t * 22) * 0.6 : 0;
    ctx.save(); ctx.translate(w.x, w.y + 3 + bob); ctx.scale(dir * 1.5, 1.5); ctx.drawImage(ic.c, -17, -25, 32, 32); ctx.restore();
    if (w.note === 'Charging the forklift' && w.phase === 'act') { const b = iconSprite('bolt'); ctx.globalAlpha = 0.6 + Math.sin(R.t * 7) * 0.4; ctx.drawImage(b.c, w.x - 8, w.y - 54, 16, 16); ctx.globalAlpha = 1; }
  }
}
function plusWorker(ctx, w) {
  if (w.brk && w.phase === 'act') { const c = iconSprite('cup'); ctx.drawImage(c.c, w.x + 3, w.y - 22, 12, 12); }
  if ((w.role === 'qc' || w.role === 'check') && !w.brk) { ctx.fillStyle = '#fbf3df'; ctx.strokeStyle = INK; ctx.lineWidth = 1; const dx = Math.cos(w.face) >= 0 ? 5 : -11; ctx.beginPath(); ctx.rect(w.x + dx, w.y - 19, 6, 8); ctx.fill(); ctx.stroke(); }
}

// ---------------------------------------------------------------- out in the town
function drawRivalFlags(ctx) {
  if (!S || !S.rival || !rivalOn()) return;
  const z = CAM.z; if (z < 0.16) return;
  const fl = iconSprite('flag'), V = R.view;
  for (const c of CUSTOMERS) {
    const wc = W.cust[c.id]; if (!wc || !inView(wc.x, wc.y, 120)) continue;
    const cs = S.cust[c.id], wob = cs && cs.signed && cs.wob;
    if (!wob && !(c.lvl <= S.level + 1 && rivalHolds(c))) continue;
    const top = wc.y - (z > 0.3 ? wc.h + 22 : 30), r = clamp(22 * Math.sqrt(z), 11, 20) / z, k = wob ? 1 + Math.sin(R.t * 7) * 0.12 : 0.85;
    ctx.drawImage(fl.c, wc.x + r * 0.5, top - r * 2.75, r * 1.55 * k, r * 1.55 * k);
  }
}
// their vans are on the same streets
function drawRivalMarks(ctx) {
  if (!S || !S.rival || !rivalOn()) return;
  const z = CAM.z;
  if (z > 0.25) for (let i = 0; i < CARS.length; i++) { const v = CARS[i]; if ((v.kind !== 'pickup' && v.kind !== 'lorryA') || i % 2 || !inView(v.x, v.y, 60)) continue; ctx.fillStyle = '#8a4fb0'; ctx.strokeStyle = '#f4e8ff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(v.x - Math.cos(v.a) * v.len * 0.18, v.y - Math.sin(v.a) * v.len * 0.18, 5.2, 0, TAU); ctx.fill(); ctx.stroke(); }
}
;(window.__stage = window.__stage || []).push('render5.js loaded');
