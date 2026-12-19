// Minifolk Market Run — drawing added in 0.4: the office wing across the driveway (its floor, desks, fax tray, EDI
// cabinet, walls and roof), the row of company cars, and the reps and buyers standing talking at somebody's door.
'use strict';

Object.assign(ICON, {
  phone(g) { box(g, 5, 15, 22, 12, '#d8463a', 4, 1.4); g.beginPath(); g.moveTo(4, 13); g.quadraticCurveTo(16, 2, 28, 13); g.lineTo(24, 15.5); g.quadraticCurveTo(16, 9, 8, 15.5); g.closePath(); fs(g, '#5a3a32', 1.3); circ(g, 16, 21, 3.6, '#fbf3df', 1); circ(g, 16, 21, 1.1, '#5a3a32', 0); },
  handshake(g) { box(g, 1.5, 12, 10, 9, '#2f9a9a', 2, 1.3); box(g, 20.5, 12, 10, 9, '#b8793a', 2, 1.3); ball(g, 13.2, 16.5, 4.8, 3.9, '#f6d2a8', 1.2); ball(g, 18.8, 16.5, 4.8, 3.9, '#e8b888', 1.2); for (const [x0, y0, x1, y1] of [[16, 8, 16, 4.5], [11, 9, 9, 6], [21, 9, 23, 6]]) line(g, x0, y0, x1, y1, '#f5a020', 1.8); },
  server(g) { box(g, 8, 3, 16, 26, '#586878', 2.5, 1.5); for (const y of [7, 13, 19]) { box(g, 10.5, y, 11, 4, '#39424e', 1, 0.7); circ(g, 12.6, y + 2, 0.9, '#7ee08a', 0); circ(g, 15.2, y + 2, 0.9, '#f8d048', 0); } line(g, 11, 26, 21, 26, 'rgba(255,255,255,.35)', 1); },
  tag(g) { poly(g, [4, 16, 12, 7, 28, 7, 28, 25, 12, 25]); fs(g, '#f8c838', 1.5); circ(g, 11.5, 16, 2.1, '#fbf3df', 1); circ(g, 17.5, 12.5, 1.7, '#5a3a32', 0); circ(g, 23.5, 19.5, 1.7, '#5a3a32', 0); line(g, 24, 11.5, 17, 20.5, '#5a3a32', 1.7); },
});
Object.assign(OUTFIT, {
  desk: { body: '#8a6ab8', legs: '#4a4a5a', hat: null, vest: null },
  sell: { body: '#2f9a9a', legs: '#3a4a5a', hat: null, vest: null },
  buy: { body: '#b8793a', legs: '#5a6a3a', hat: '#7a5a32', vest: null },
});

// ---------------------------------------------------------------- the ground the office stands on (baked with the lot)
function paintOfficeYard(g, L) {
  const x0 = lotX(0), w = LW * T, ya = lotY(18), yb = lotY(LH), bx0 = lotX(OFF.x0), bx1 = lotX(OFF.x1);
  g.fillStyle = '#8ec565'; g.fillRect(x0 + 6, ya + 3, w - 12, yb - ya - 8);                                         // lawn
  g.fillStyle = 'rgba(255,255,255,.07)'; for (let x = x0 + 40; x < x0 + w - 70; x += 150) g.fillRect(x, ya + 3, 60, yb - ya - 8);
  g.fillStyle = '#8f8a92'; g.fillRect(lotX(OFF.carX - 1), ya, lotX(37.3) - lotX(OFF.carX - 1), lotY(19.36) - ya);      // the bays along the kerb
  g.fillStyle = '#d9cfb8';
  g.fillRect(bx1 - 4, lotY(19.36), lotX(37.3) - bx1 + 4, 0.72 * T); g.fillRect(bx1 - 4, lotY(19.36), 1.5 * T, lotY(OFF.dy1 + 0.25) - lotY(19.36));
  g.fillRect(bx0 - 12, lotY(OFF.yt) - 8, bx1 - bx0 + 24, lotY(OFF.y1) - lotY(OFF.yt) + 20);                          // a paved skirt round the building
  if (L <= 1) {
    g.strokeStyle = 'rgba(61,42,31,.1)'; g.lineWidth = 1; g.beginPath();
    for (let x = bx1 + 20; x < lotX(37.3); x += 24) { g.moveTo(x, lotY(19.36)); g.lineTo(x, lotY(19.36) + 0.72 * T); }
    g.stroke();
    for (let i = 0; i < 46; i++) {                                                                                    // flowers along the fence
      const fx = x0 + 22 + hash2(i, 3, 41) * (w - 44), fy = yb - 12 - hash2(i, 5, 43) * 12; if (fx > bx0 - 20 && fx < bx1 + 20) continue;
      g.fillStyle = ['#f8d048', '#fbf3df', '#f08090', '#e85a3a'][i % 4]; g.beginPath(); g.arc(fx, fy, 2.2, 0, TAU); g.fill();
    }
  }
}

// ---------------------------------------------------------------- furniture, drawn once each
function deskSprite(on) {
  return SP('odesk' + (on ? 1 : 0), () => makeSprite(42, 40, 21, 38, g => {
    box(g, -8.5, -34, 17, 12.5, '#586878', 2, 1.2); box(g, -6.5, -32, 13, 8.5, on ? '#b9f2c2' : '#bfe4f4', 1, 0.7);
    if (on) for (const y of [-30, -27.5, -25.5]) line(g, -4.5, y, 2.5 + (y % 2) * 2, y, 'rgba(40,120,60,.7)', 0.9);
    box(g, -1.5, -21.5, 3, 3.5, '#586878', 0.5, 0.8);
    box(g, -19.5, -18, 39, 5, '#b07a42', 1.5, 1.2); box(g, -18, -13, 3.5, 13, '#8a5a32', 0.6, 1); box(g, 14.5, -13, 3.5, 13, '#8a5a32', 0.6, 1); box(g, -14.5, -13, 29, 7, '#9a6a3a', 0.6, 1);
    box(g, 10.5, -22.5, 7, 4.5, '#d8463a', 1.5, 0.9); box(g, -17, -21, 6, 3, '#fbf3df', 0.5, 0.8);
  }));
}
function traySprite() {
  return SP('otray', () => makeSprite(46, 44, 23, 42, g => {
    box(g, -21, -18, 42, 5, '#b07a42', 1.5, 1.2); box(g, -19, -13, 3.5, 13, '#8a5a32', 0.6, 1); box(g, 15.5, -13, 3.5, 13, '#8a5a32', 0.6, 1);
    box(g, -18, -30, 19, 12, '#e8e4d8', 2, 1.2); box(g, -15.5, -34, 14, 5, '#fbf3df', 0.8, 0.9); line(g, -15, -24, -3, -24, 'rgba(61,42,31,.5)', 1); circ(g, -2, -21, 1, '#7ee08a', 0);      // the fax
    box(g, 4, -24, 15, 6, '#9a6a3a', 1, 1);                                                                                                                                              // the in-tray
  }));
}
function ediSprite() {
  return SP('oedi', () => makeSprite(40, 62, 20, 60, g => {
    box(g, -17, -56, 34, 56, '#4a5868', 2.5, 1.5); box(g, -14, -52, 28, 44, '#39424e', 1.5, 1);
    for (let i = 0; i < 6; i++) box(g, -12, -50 + i * 7, 24, 5, '#586878', 0.8, 0.6);
    box(g, -17, -6, 34, 6, '#39424e', 1, 1); line(g, -10, -3, 10, -3, 'rgba(255,255,255,.25)', 1);
  }));
}
function benchSprite(kind) {
  return SP('obench' + kind, () => makeSprite(70, 36, 35, 34, g => {
    box(g, -33, -16, 66, 5, '#b07a42', 1.5, 1.2); box(g, -31, -11, 3.5, 11, '#8a5a32', 0.6, 1); box(g, 27.5, -11, 3.5, 11, '#8a5a32', 0.6, 1);
    if (kind === 'sell') { box(g, -27, -27, 20, 11, '#c89a5a', 2, 1.1); g.beginPath(); g.arc(-17, -27, 8, Math.PI, 0); g.strokeStyle = INK; g.lineWidth = 2.6; g.stroke(); g.strokeStyle = '#8a5a32'; g.lineWidth = 1.3; g.stroke(); box(g, 2, -22, 26, 6, '#fbf3df', 1, 0.9); line(g, 5, -19, 25, -19, 'rgba(61,42,31,.35)', 1); box(g, 14, -29, 11, 7, '#2f9a9a', 1.5, 1); }
    else { poly(g, [10, -16, 14, -26, 28, -26, 32, -16]); fs(g, '#cfd4da', 1.1); line(g, 21, -26, 21, -31, INK, 1.6); box(g, 13, -33, 16, 3, '#9aa4b2', 1, 0.9); }                      // the scales
  }));
}

// ---------------------------------------------------------------- the office with its roof off
function drawOfficeFloor(ctx) {
  const x0 = lotX(OFF.x0), x1 = lotX(OFF.x1), yt = lotY(OFF.yt), y0 = lotY(OFF.y0), y1 = lotY(OFF.y1), z = CAM.z;
  ctx.fillStyle = '#e6cfa6'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  if (z > 0.3) { ctx.strokeStyle = 'rgba(120,80,40,.15)'; ctx.lineWidth = 1; ctx.beginPath(); for (let y = y0 + 17; y < y1; y += 16) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); } ctx.stroke(); }
  const rug = (xa, xb, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(lotX(xa), y0 + 27, lotX(xb) - lotX(xa), y1 - y0 - 36, 9); ctx.fill(); };
  rug(2.85, 12.55, 'rgba(138,106,184,.24)'); rug(12.8, 16.05, 'rgba(47,154,154,.24)'); rug(16.3, 19.2, 'rgba(184,121,58,.26)');
  // the back wall, seen from inside: a band of each department's colour along the bottom
  ctx.fillStyle = '#f3e9d2'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.rect(x0, yt, x1 - x0, y0 - yt); ctx.fill(); ctx.stroke();
  const xs = [x0 + 1, lotX(12.68), lotX(16.18), x1 - 1], cols = [ROLES.desk.col, ROLES.sell.col, ROLES.buy.col];
  for (let i = 0; i < 3; i++) { ctx.fillStyle = cols[i]; ctx.fillRect(xs[i], y0 - 11, xs[i + 1] - xs[i], 10); }
  ctx.fillStyle = 'rgba(61,42,31,.22)'; ctx.fillRect(x0 + 1, y0 - 13, x1 - x0 - 2, 2);
  if (z <= 0.3) return;
  const plate = (x, text, col) => { ctx.font = `800 10px ${FONT}`; const w = ctx.measureText(text).width + 14; ctx.fillStyle = col; ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.roundRect(x, yt + 6, w, 15, 4); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fbf3df'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 7, yt + 14); };
  plate(x0 + 8, paperless() ? 'CUSTOMER CARE' : 'ORDER DESK', ROLES.desk.col); plate(lotX(12.82), 'SALES', ROLES.sell.col); plate(lotX(16.32), 'BUYING', ROLES.buy.col);
  // sales: a map of the town with a pin for every customer on the books
  { const mx = lotX(13.95), my = yt + 5, mw = 92, mh = 33; let n = 0; for (const id in S.cust) if (S.cust[id].signed) n++;
    ctx.fillStyle = '#dfeccf'; ctx.strokeStyle = '#8a5a32'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.rect(mx, my, mw, mh); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 2; ctx.beginPath(); for (const yy of [11, 23]) { ctx.moveTo(mx + 2, my + yy); ctx.lineTo(mx + mw - 2, my + yy); } for (const xx of [22, 47, 70]) { ctx.moveTo(mx + xx, my + 2); ctx.lineTo(mx + xx, my + mh - 2); } ctx.stroke();
    for (let i = 0; i < Math.min(n, 26); i++) { ctx.fillStyle = ['#d8463a', '#f5a020', '#4f7fb8'][i % 3]; ctx.beginPath(); ctx.arc(mx + 6 + hash2(i, 7, 3) * (mw - 12), my + 5 + hash2(i, 9, 5) * (mh - 10), 2, 0, TAU); ctx.fill(); } }
  // buying: a blackboard, a tick for every time the terms got better
  { const bx = lotX(17.75), by = yt + 5, bw = 70, bh = 33; let n = 0; for (const p in S.farms) n += S.farms[p].deal || 0;
    ctx.fillStyle = '#3f5a4a'; ctx.strokeStyle = '#8a5a32'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.rect(bx, by, bw, bh); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(251,243,223,.85)'; ctx.lineWidth = 1.2; ctx.beginPath();
    for (let i = 0; i < Math.min(n, 30); i++) { const tx = bx + 6 + (i % 10) * 6.2, ty = by + 8 + Math.floor(i / 10) * 9; ctx.moveTo(tx, ty + 2.5); ctx.lineTo(tx + 1.8, ty + 4.5); ctx.lineTo(tx + 4.6, ty); }
    ctx.stroke(); }
  // the order desk: windows over the clerks
  for (let x = lotX(6.1); x < lotX(11); x += 3 * T) { ctx.fillStyle = '#bfe4f4'; ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.rect(x, yt + 6, 46, 22); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x + 23, yt + 6); ctx.lineTo(x + 23, yt + 28); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(x + 4, yt + 9, 6, 16); }
}
function officeItems(ctx, items) {
  const z = CAM.z; if (z <= 0.2) return;
  const y = lotY(OFF.y0) + OFF.strip + 1, clerks = workersOf('desk'), raw = rawOrders(), pl = paperless(), edi = upLv('edi');
  items.push({ y, d: () => {
    // the fax tray: one slip for every order waiting to be keyed
    const tx = lotX(3.45); drawSprite(ctx, traySprite(), tx, y);
    for (let i = 0; i < Math.min(raw, 10); i++) { ctx.fillStyle = i % 2 ? '#fbf3df' : '#f3ead0'; ctx.strokeStyle = 'rgba(61,42,31,.55)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.rect(tx + 5 + (i % 3) * 0.8, y - 25.5 - i * 1.7, 13, 2); ctx.fill(); ctx.stroke(); }
    if (raw > 0 && !pl && z > 0.5) { const k = Math.sin(R.t * 34) * 1.2; ctx.strokeStyle = '#d8463a'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(tx - 9 + k, y - 38, 5, -2.5, -0.65); ctx.stroke(); ctx.beginPath(); ctx.arc(tx - 9 + k, y - 38, 8.5, -2.4, -0.75); ctx.stroke(); }
    for (let k = 0; k < clerks.length; k++) {
      const w = clerks[k], typing = w.phase === 'act' && w.pose === 'type', dx = lotX(DESK_X(k)); drawSprite(ctx, deskSprite(typing), dx, y);
      const o = typing && z > 0.45 ? deskOrder(w) : null, c = o && CUST[o.c];
      if (c) {                                                                          // whose order is on the screen: the caller's sign over the desk
        const s = iconSprite(CTYPES[c.type].icon), by = y - 47 + Math.sin(R.t * 5 + k) * 0.8;
        ctx.fillStyle = '#fbf3df'; ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(dx - 3, by + 7); ctx.lineTo(dx, by + 12); ctx.lineTo(dx + 3, by + 7); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(dx, by, 8.6, 0, TAU); ctx.fill(); ctx.stroke(); ctx.drawImage(s.c, dx - 6.5, by - 6.5, 13, 13);
      }
    }
    if (edi) {
      const ex = lotX(12.05); drawSprite(ctx, ediSprite(), ex, y);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const lit = i < edi * 2 && hash2(i * 3 + j, Math.floor(R.t * 5 + i * 1.7), 9) > 0.35; ctx.fillStyle = lit ? (j === 2 ? '#f8d048' : '#7ee08a') : 'rgba(20,28,36,.8)'; ctx.fillRect(ex - 10 + j * 4.2, y - 48.6 + i * 7, 2.4, 2.2); }
    }
    drawSprite(ctx, benchSprite('sell'), lotX(13.45), y);
    drawSprite(ctx, benchSprite('buy'), lotX(17.0), y);
    if (z > 0.45) { const fs0 = Object.keys(S.farms).slice(-3); fs0.forEach((p, i) => { const s = caseSprite(p); ctx.drawImage(s.c, lotX(17.0) - 30 + i * 13 - s.ax * 0.8, y - 17 - s.ay * 0.8, s.w * 0.8, s.h * 0.8); }); }
  } });
}
function drawOfficeWalls(ctx) {
  const x0 = lotX(OFF.x0), x1 = lotX(OFF.x1), y0 = lotY(OFF.y0), y1 = lotY(OFF.y1), d0 = lotY(OFF.dy0), d1 = lotY(OFF.dy1);
  wallRect(ctx, x0 - 9, y0, 9, y1 - y0); wallRect(ctx, x1, y0, 9, d0 - y0); wallRect(ctx, x1, d1, 9, y1 - d1);
  ctx.fillStyle = '#8a5a32'; ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.rect(x1 + 1, d0 - 4, 26, 5); ctx.fill(); ctx.stroke();        // the door, standing open
  ctx.fillStyle = '#5aa335'; for (const yy of [d0 - 3, d1 - 3]) { ctx.beginPath(); ctx.rect(x1 - 2, yy, 13, 6); ctx.fill(); ctx.stroke(); }
  wallRect(ctx, x0 - 9, y1, x1 - x0 + 18, 9);
}
function drawOfficeRoof(ctx, a) {
  const x0 = lotX(OFF.x0), x1 = lotX(OFF.x1), yt = lotY(OFF.yt), y0 = lotY(OFF.y0), y1 = lotY(OFF.y1), wh = y0 - yt, w = x1 - x0, ry1 = y1 - wh;
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(30,20,10,.22)'; ctx.fillRect(x0 - 4, yt + 6, w + 16, y1 - yt + 4);
  ctx.fillStyle = '#c9744a'; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x0 - 8, yt - 7, w + 16, ry1 - yt + 11, 3); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.rect(x0 - 7, yt - 6, w + 14, ry1 - yt + 9); ctx.clip();
  ctx.strokeStyle = 'rgba(90,40,20,.24)'; ctx.lineWidth = 1.3; ctx.beginPath(); for (let x = x0 + 4; x < x1 + 8; x += 12) { ctx.moveTo(x, yt - 8); ctx.lineTo(x, ry1 + 8); } ctx.stroke();
  const my = (yt + ry1) / 2; ctx.fillStyle = 'rgba(255,255,255,.17)'; ctx.fillRect(x0 - 8, my - 9, w + 16, 9); ctx.fillStyle = 'rgba(70,30,10,.16)'; ctx.fillRect(x0 - 8, my, w + 16, 7);
  ctx.restore();
  for (let x = x0 + 1.4 * T; x < x1 - 1.6 * T; x += 3.4 * T) { ctx.fillStyle = '#9ad0e8'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(x, my - 22, 52, 17, 3); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(x + 5, my - 19, 9, 11); }
  // the front wall, with its sign and door
  ctx.fillStyle = '#f3e9d2'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x0 - 3, ry1 + 4, w + 6, wh - 4, 2); ctx.fill(); ctx.stroke();
  const cols = [ROLES.desk.col, ROLES.sell.col, ROLES.buy.col], xs = [x0 - 2, lotX(12.68), lotX(16.18), x1 + 2];
  for (let i = 0; i < 3; i++) { ctx.fillStyle = cols[i]; ctx.fillRect(xs[i], y1 - 12, xs[i + 1] - xs[i], 11); }
  const cx = (x0 + x1) / 2; ctx.fillStyle = '#f8c838'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.roundRect(cx - 62, ry1 + 10, 124, 22, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK; ctx.font = `800 14px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('THE OFFICE', cx, ry1 + 21.5);
  for (let x = x0 + 22; x < x1 - 60; x += 2 * T) { if (Math.abs(x + 20 - cx) < 86) continue; ctx.fillStyle = '#bfe4f4'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.rect(x, ry1 + 12, 40, 20); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x + 20, ry1 + 12); ctx.lineTo(x + 20, ry1 + 32); ctx.stroke(); }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- out on a call: the rep or buyer and whoever they came to see
function drawCalls(ctx) {
  const z = CAM.z;
  for (const w of S.workers) {
    if (!w.out || !w.veh || !w.veh.callAt) continue;
    const c = w.veh.callAt, v = w.veh, at = callSpot(c); if (!inView(v.x, v.y, 260)) continue;
    const u = 1 - w.dropT / (w.dropMax || 1);
    let tx, ty;
    if (c.kind === 'farm') { const dx = at.x - v.x, dy = at.y - v.y, d = Math.hypot(dx, dy) || 1, k = Math.min(d, 54) / d; tx = v.x + dx * k; ty = v.y + dy * k; }
    else { tx = at.x + at.w * T * 0.2; ty = at.y + 8; }
    if (z > 0.3) {
      const k = Math.min(1, u * 3), fx = lerp(v.x, tx, k), fy = lerp(v.y, ty, k), face = Math.atan2(ty - v.y, tx - v.x);
      const host = { x: tx + Math.cos(face) * 17, y: ty + Math.sin(face) * 9 - 1, face: face + Math.PI, bob: R.t * 0.6 + 2, moving: false, pose: k >= 1 && Math.sin(R.t * 2.2) > 0.2 ? 'reach' : null, act: R.t * 0.5, carry: null, head: c.kind === 'farm' ? c.id : favOf(c.id) || 'apple', col: c.kind === 'farm' ? '#7a9a4a' : '#e8c8a0', pop: 0, gear: 0 };
      const me = { x: fx, y: fy, face, bob: R.t, moving: k < 1, pose: k >= 1 ? 'note' : null, act: R.t, carry: null, head: w.head, role: w.role, sup: w.sup, pop: 0, gear: 0 };
      if (k > 0.5) { if (host.y < me.y) { drawFigure(ctx, host, 1); drawFigure(ctx, me, 1); } else { drawFigure(ctx, me, 1); drawFigure(ctx, host, 1); } } else drawFigure(ctx, me, 1);
      if (k >= 1) bubble(ctx, tx + Math.cos(face) * 8, ty - 36, c.kind === 'farm' ? 'tag' : 'handshake', { k: 0.72, bob: true, bg: c.kind === 'farm' ? '#ffe9a0' : '#d8f0ec' });
    }
    const r = 7 / Math.max(0.3, z), ry = v.y - 34 / Math.max(0.5, z); ctx.lineWidth = 4 / Math.max(0.3, z); ctx.strokeStyle = 'rgba(61,42,31,.55)'; ctx.beginPath(); ctx.arc(v.x, ry, r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = ROLES[w.role].col; ctx.beginPath(); ctx.arc(v.x, ry, r, -Math.PI / 2, -Math.PI / 2 + u * TAU); ctx.stroke();
  }
}
// ---------------------------------------------------------------- a customer on the telephone
// Every order still waiting at the office shows a little telephone on the customer's sign: it jangles while the slip
// sits in the tray, and holds still (on the desk's colour) once a clerk has picked it up.
function drawPhoning(ctx) {
  const z = CAM.z; if (z <= 0.11) return;
  const s = iconSprite('phone');
  for (const o of S.orders) {
    if (!o.raw) continue;
    const c = W.cust[o.c]; if (!c || !inView(c.x, c.y, 300)) continue;
    const k = (o.big ? 1.25 : 1) * (o.bump ? 1 + o.bump * 0.1 : 1), r = clamp(22 * Math.sqrt(z), 11, 20) * k / z, top = c.y - (z > 0.3 ? c.h + 22 : 30), bob = Math.sin(R.t * 3 + c.x) * 2 / z;
    const held = clerkOn(o), bx = c.x - r * 0.8, by = top - r * 1.35 + bob - r * 0.7, br = r * 0.5, burst = !held && Math.sin(R.t * 4 + c.x) > -0.2;
    ctx.save(); ctx.translate(bx, by); ctx.rotate(burst ? Math.sin(R.t * 34) * 0.24 : 0);
    ctx.fillStyle = held ? '#dccdf6' : '#fbf3df'; ctx.strokeStyle = INK; ctx.lineWidth = 1.3 / z; ctx.beginPath(); ctx.arc(0, 0, br, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.drawImage(s.c, -br * 0.82, -br * 0.82, br * 1.64, br * 1.64);
    if (burst && z > 0.25) { ctx.strokeStyle = '#d8463a'; ctx.lineWidth = 1.5 / z; for (const q of [1.35, 1.75]) { ctx.beginPath(); ctx.arc(0, 0, br * q, -2.6, -1.9); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, br * q, -1.25, -0.55); ctx.stroke(); } }
    ctx.restore();
  }
}
;(window.__stage = window.__stage || []).push('render3.js loaded');
