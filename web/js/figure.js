// Minifolk Market Run — the Minifolk themselves. Little jointed figures with produce for heads and no faces, as in
// Minifolk Meadows: feet, legs, a round body, swinging arms. Each is posed from what it is doing and which way it faces.
'use strict';

const FIG_KY = 0.46;           // how far a step towards the camera moves down the screen
const _figBall = {};
function figBall(col) {
  let c = _figBall[col]; if (c) return c;
  c = _figBall[col] = newCanvas(44, 44); const g = c.getContext('2d');
  g.beginPath(); g.arc(22, 22, 20.5, 0, TAU); g.fillStyle = INK; g.fill();
  g.beginPath(); g.arc(22, 22, 18.6, 0, TAU);
  const gr = g.createRadialGradient(15, 13, 2, 22, 22, 19.5); gr.addColorStop(0, shade(col, 0.42)); gr.addColorStop(0.45, col); gr.addColorStop(1, shade(col, -0.36));
  g.fillStyle = gr; g.fill();
  return c;
}
const OUTFIT = {
  recv: { body: '#4f7fb8', legs: '#3f5f8a', hat: '#f8c838', vest: '#f8e040' },
  pick: { body: '#5aa335', legs: '#4a6a9a', hat: null, vest: '#f4ecd8' },
  drive: { body: '#d8463a', legs: '#3a4a5a', hat: '#d8463a', vest: null },
  haul: { body: '#e8843a', legs: '#3a4a5a', hat: '#3a4a5a', vest: null },
  lead: { body: '#fbf6ea', legs: '#5a5a66', hat: '#fbfbf6', vest: null },
};
const _pedFit = {};
function outfitOf(f) {
  if (f.lead) return OUTFIT.lead;
  if (OUTFIT[f.role]) return OUTFIT[f.role];
  return _pedFit[f.col] || (_pedFit[f.col] = { body: f.col, legs: ['#4a6a9a', '#6a5238', '#5a5a66', '#3a4a5a'][(hexRgb(f.col)[0] >> 3) % 4], hat: null, vest: null });
}

// f: { x, y, face, bob, moving, pose, carry: { n, p }, head, role, lead, sup, pop, gear, act }
function drawFigure(ctx, f, sc) {
  const fit = outfitOf(f), a = f.face, Fx = Math.cos(a), Fy = Math.sin(a), Rx = -Fy, Ry = Fx, k = sc || 1;
  const X = f.x, Y = f.y, mv = f.moving, ph = f.bob * 11.5;
  const P = (fx, sx, z) => [X + (fx * Fx + sx * Rx) * k, Y + ((fx * Fy + sx * Ry) * FIG_KY - z) * k];
  const sq = f.pop ? 1 + Math.sin(f.pop * Math.PI) * 0.3 : 1;
  const bounce = mv ? Math.abs(Math.sin(ph)) * 1.1 : 0, carrying = f.carry && f.carry.n > 0, cart = carrying && f.gear > 0 && !f.lead;
  // shadow
  ctx.fillStyle = 'rgba(30,22,10,.26)'; ctx.beginPath(); ctx.ellipse(X, Y, 8.4 * k, 3.4 * k, 0, 0, TAU); ctx.fill();
  const away = Fy < -0.25;
  if (carrying && away) drawCarry(ctx, f, P, k, cart, Fx, Fy);
  // legs
  const st = mv ? Math.sin(ph) * 4.1 : 0, lf = mv ? Math.max(0, Math.cos(ph)) * 2.3 : 0, lf2 = mv ? Math.max(0, -Math.cos(ph)) * 2.3 : 0;
  const hipL = P(0, -2.2, 7.6 * sq), hipR = P(0, 2.2, 7.6 * sq), ftL = P(st, -2.3, 1.3 + lf), ftR = P(-st, 2.3, 1.3 + lf2);
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hipL[0], hipL[1]); ctx.lineTo(ftL[0], ftL[1]); ctx.moveTo(hipR[0], hipR[1]); ctx.lineTo(ftR[0], ftR[1]);
  ctx.strokeStyle = INK; ctx.lineWidth = 5 * k; ctx.stroke(); ctx.strokeStyle = fit.legs; ctx.lineWidth = 3.3 * k; ctx.stroke();
  ctx.fillStyle = '#4a3424'; ctx.beginPath(); ctx.ellipse(ftL[0] + Fx * 1.2 * k, ftL[1], 2.5 * k, 1.8 * k, 0, 0, TAU); ctx.ellipse(ftR[0] + Fx * 1.2 * k, ftR[1], 2.5 * k, 1.8 * k, 0, 0, TAU); ctx.fill();
  // arms: where the hands are depends on what it is doing
  const zb = bounce * sq, shZ = 14.2 * sq + zb;
  let hL, hR;
  if (f.pose === 'reach') { const t = Math.sin((f.act || 0) * 13); hL = P(5.4, -2.8, 13 + t * 2.2); hR = P(5.4, 2.8, 13 - t * 2.2); }
  else if (f.pose === 'type') { const t = Math.sin((f.act || 0) * 21); hL = P(5.6, -2.5, 12.4 + t * 1.1); hR = P(5.6, 2.5, 12.4 - t * 1.1); }
  else if (f.slip && !(f.carry && f.carry.n > 0)) { const sw = mv ? Math.sin(ph) * 3.6 : 0; hL = P(-sw, -5.4, 8.4 + bounce * sq); hR = P(5, 3.2, 11.2 + bounce * sq); }
  else if (f.pose === 'note') { hL = P(4.6, -1.5, 11.5); hR = P(4.2, 2.2, 12.6 + Math.sin(f.bob * 9) * 0.8); }
  else if (carrying) { hL = P(cart ? 6.4 : 5.2, -3, cart ? 12 : 9.6 + zb); hR = P(cart ? 6.4 : 5.2, 3, cart ? 12 : 9.6 + zb); }
  else { const sw = mv ? Math.sin(ph) * 3.6 : Math.sin(f.bob * 1.7) * 0.4; hL = P(-sw, -5.4, 8.4 + zb); hR = P(sw, 5.4, 8.4 + zb); }
  const sL = P(0, -4.5, shZ), sR = P(0, 4.5, shZ), hand = shade(PROD[f.head] ? PROD[f.head].col : '#e8c8a0', 0.45), sleeve = shade(fit.body, -0.08);
  const arm = (s, h) => { ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(h[0], h[1]); ctx.strokeStyle = INK; ctx.lineWidth = 4.5 * k; ctx.stroke(); ctx.strokeStyle = sleeve; ctx.lineWidth = 2.9 * k; ctx.stroke(); ctx.fillStyle = hand; ctx.beginPath(); ctx.arc(h[0], h[1], 1.75 * k, 0, TAU); ctx.fill(); };
  const leftNear = Ry < 0;          // which arm is on the camera's side
  arm(leftNear ? sR : sL, leftNear ? hR : hL);
  // body
  const b = P(0, 0, 11.4 * sq + zb), br = 5.6 * k, ball = figBall(fit.body);
  ctx.drawImage(ball, b[0] - br * 1.12, b[1] - br * 1.24 * sq, br * 2.24, br * 2.48 * sq);
  if (Fy > 0.15) {                  // what shows from the front
    const w = (2.6 + Fy * 1.2) * k, ox = Fx * 2.6 * k;
    if (fit.vest) { ctx.fillStyle = fit.vest; ctx.strokeStyle = 'rgba(61,42,31,.6)'; ctx.lineWidth = 0.5 * k; ctx.beginPath(); ctx.rect(b[0] + ox - w, b[1] - 2.2 * k, w * 2, 6.2 * k); ctx.fill(); ctx.stroke(); if (f.role === 'recv') { ctx.fillStyle = '#e8843a'; ctx.fillRect(b[0] + ox - w, b[1] + 0.4 * k, w * 2, 1.3 * k); } }
    else if (f.lead) { ctx.fillStyle = '#d8463a'; ctx.beginPath(); ctx.moveTo(b[0] + ox - 0.9 * k, b[1] - 3.6 * k); ctx.lineTo(b[0] + ox + 0.9 * k, b[1] - 3.6 * k); ctx.lineTo(b[0] + ox + 1.2 * k, b[1] + 2 * k); ctx.lineTo(b[0] + ox, b[1] + 3.6 * k); ctx.lineTo(b[0] + ox - 1.2 * k, b[1] + 2 * k); ctx.closePath(); ctx.fill(); }
    else { ctx.strokeStyle = 'rgba(61,42,31,.45)'; ctx.lineWidth = 0.6 * k; ctx.beginPath(); ctx.moveTo(b[0] + ox, b[1] - 3.8 * k); ctx.lineTo(b[0] + ox, b[1] + 4 * k); ctx.stroke(); }
  }
  if (f.sup && !f.lead && f.role !== 'haul') { const s = leftNear ? sL : sR; ctx.fillStyle = '#f8e040'; ctx.strokeStyle = INK; ctx.lineWidth = 0.5 * k; ctx.beginPath(); ctx.arc(s[0], s[1] + 2.2 * k, 1.9 * k, 0, TAU); ctx.fill(); ctx.stroke(); }
  // head: the produce it was made from
  const hd = P(0.6, 0, 21.2 * sq + zb * 1.15), hs = iconSprite(f.head), hw = 14.5 * k * (hs.w / 32);
  ctx.drawImage(hs.c, hd[0] - hw / 2, hd[1] - hw / 2, hw, hw);
  if (fit.hat) {
    ctx.fillStyle = fit.hat; ctx.strokeStyle = INK; ctx.lineWidth = 0.9 * k;
    ctx.beginPath(); ctx.ellipse(hd[0], hd[1] - 4.6 * k, 5.2 * k, 3.6 * k, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(hd[0] + Fx * 3.6 * k, hd[1] - 4.5 * k + Fy * 0.8 * k, 3.6 * k, 1.2 * k, 0, 0, TAU); ctx.fill(); ctx.stroke();
  }
  arm(leftNear ? sL : sR, leftNear ? hL : hR);
  if (f.pose === 'note' || (f.lead && !mv)) { const c = P(5.2, 0.4, 11.4); ctx.fillStyle = '#b07a42'; ctx.strokeStyle = INK; ctx.lineWidth = 0.6 * k; ctx.beginPath(); ctx.rect(c[0] - 2.6 * k, c[1] - 3.2 * k, 5.2 * k, 6.2 * k); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fbf3df'; ctx.fillRect(c[0] - 1.9 * k, c[1] - 2.4 * k, 3.8 * k, 4.8 * k); }
  if (f.slip && f.pose !== 'type' && !carrying && !away) { const c = P(6, 3.2, 12.6 + bounce * sq); ctx.fillStyle = '#fbf3df'; ctx.strokeStyle = INK; ctx.lineWidth = 0.6 * k; ctx.beginPath(); ctx.rect(c[0] - 2 * k, c[1] - 3 * k, 4 * k, 5.2 * k); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(61,42,31,.45)'; ctx.fillRect(c[0] - 1.2 * k, c[1] - 1.8 * k, 2.4 * k, 0.6 * k); ctx.fillRect(c[0] - 1.2 * k, c[1] - 0.4 * k, 2.4 * k, 0.6 * k); }
  if (carrying && !away) drawCarry(ctx, f, P, k, cart, Fx, Fy);
}
function drawCarry(ctx, f, P, k, cart, Fx, Fy) {
  const n = f.carry.n, p = f.carry.p;
  if (cart) {
    const kind = Math.min(5, f.gear), s = cartSprite(kind, Math.min(8, Math.max(1, Math.ceil(n / (kind === 1 ? 1 : kind === 2 ? 1.2 : 2.5)))), p), c = P(9, 0, 0), flip = Fx < -0.15 ? -1 : 1;
    ctx.save(); ctx.translate(c[0], c[1]); ctx.scale(flip * k, k); ctx.drawImage(s.c, -s.ax, -s.ay, s.w, s.h); ctx.restore();
  } else {
    const s = caseSprite(p), m = Math.min(3, n);
    for (let i = 0; i < m; i++) { const c = P(6.6, 0, 6.2 + i * 6.2); ctx.drawImage(s.c, c[0] - s.ax * k * 0.95, c[1] - s.ay * k * 0.95, s.w * k * 0.95, s.h * k * 0.95); }
  }
}
// far away, a figure is two dots
function drawFigureDot(ctx, f, k) {
  const fit = outfitOf(f);
  ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(f.x, f.y - 9 * k, 6.2 * k, 0, TAU); ctx.arc(f.x, f.y - 20 * k, 6.6 * k, 0, TAU); ctx.fill();
  ctx.fillStyle = fit.body; ctx.beginPath(); ctx.arc(f.x, f.y - 9 * k, 4.8 * k, 0, TAU); ctx.fill();
  ctx.fillStyle = PROD[f.head] ? PROD[f.head].col : '#e8c8a0'; ctx.beginPath(); ctx.arc(f.x, f.y - 20 * k, 5.2 * k, 0, TAU); ctx.fill();
}
// a portrait for the menus
const _figURL = {};
function figureURL(role, head, lead, sup) {
  const key = role + head + (lead ? 'L' : '') + (sup ? 'S' : '');
  if (!_figURL[key]) {
    const c = newCanvas(96, 108), g = c.getContext('2d'); g.lineJoin = 'round';
    drawFigure(g, { x: 48, y: 98, face: 1.05, bob: 0.3, moving: false, pose: lead ? 'note' : null, carry: null, head, role, lead, sup, pop: 0, gear: 0 }, 3.2);
    _figURL[key] = c.toDataURL();
  }
  return _figURL[key];
}
;(window.__stage = window.__stage || []).push('figure.js loaded');
