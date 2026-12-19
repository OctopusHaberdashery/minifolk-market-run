// Minifolk Market Run — added in 0.3: drawing the railway, the boats and the bridge that lifts for them, the weather,
// the routes a dispatcher has planned, and the cold room.
'use strict';

// ---------------------------------------------------------------- the railway, painted on to the ground
function railLine(g, k0, k1, off) {
  const p = W.rail.pts; g.beginPath();
  for (let i = k0; i <= k1; i++) {
    let x = p[i].x, y = p[i].y;
    if (off) { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], d = Math.hypot(b.x - a.x, b.y - a.y) || 1; x -= (b.y - a.y) / d * off; y += (b.x - a.x) / d * off; }
    if (i === k0) g.moveTo(x, y); else g.lineTo(x, y);
  }
}
function paintRail(g, L, k0, k1, bridge) {
  g.setLineDash([]); g.lineCap = 'butt'; g.lineJoin = 'round';
  if (bridge) { railLine(g, k0, k1, 0); g.strokeStyle = INK; g.lineWidth = 36; g.stroke(); g.strokeStyle = '#8a6a4a'; g.lineWidth = 32; g.stroke(); }
  railLine(g, k0, k1, 0); g.strokeStyle = bridge ? '#a48866' : '#b9ad98'; g.lineWidth = 25; g.stroke();
  if (L <= 2) { railLine(g, k0, k1, 0); g.strokeStyle = '#7a5a3a'; g.lineWidth = 19; g.setLineDash([4.5, 8.5]); g.stroke(); g.setLineDash([]); }
}
function paintRails(g, L, k0, k1) { for (const sd of [-1, 1]) { railLine(g, k0, k1, sd * 6.5); g.strokeStyle = '#4a4e58'; g.lineWidth = L <= 2 ? 2.4 : 4; g.setLineDash([]); g.stroke(); } }
function paintExtras(g, L, X0, Y0, X1, Y1) {
  const rl = W.rail; if (!rl) return;
  let k0 = -1, k1 = -1; rl.pts.forEach((p, i) => { if (p.x > X0 - 70 && p.x < X1 + 70 && p.y > Y0 - 70 && p.y < Y1 + 70) { if (k0 < 0) k0 = i; k1 = i; } });
  if (k0 < 0) return;
  k0 = Math.max(0, k0 - 1); k1 = Math.min(rl.pts.length - 1, k1 + 1);
  paintRail(g, L, k0, k1, false);
  if (rl.rb && rl.rb.k0 < k1 && rl.rb.k1 > k0) paintRail(g, L, Math.max(k0, rl.rb.k0), Math.min(k1, rl.rb.k1), true);
  // at a level crossing the road carries on over the sleepers
  for (const gt of rl.gates) if (gt.x > X0 - 90 && gt.x < X1 + 90 && gt.y > Y0 - 90 && gt.y < Y1 + 90) { g.save(); g.translate(gt.x, gt.y); g.rotate(gt.a); g.fillStyle = '#8f8578'; g.fillRect(-17, -gt.hw, 34, gt.hw * 2); if (L <= 2) { g.fillStyle = 'rgba(255,255,255,.85)'; for (const sx of [-30, 26]) g.fillRect(sx, -gt.hw + 3, 4, gt.hw * 2 - 6); } g.restore(); }
  paintRails(g, L, k0, k1);
  for (const k of [0, rl.pts.length - 1]) if (k >= k0 && k <= k1) { const p = rl.pts[k]; g.fillStyle = INK; g.fillRect(p.x - 11.5, p.y - 11.5, 23, 23); g.fillStyle = '#d8463a'; g.fillRect(p.x - 9.5, p.y - 9.5, 19, 19); }
}

// the second city's bay: a sandy rim goes down before the river, the water after it, both as blobs so the shore wanders
function paintBay(g, pass, tx0, ty0, tx1, ty1, beach) {
  if (!MAPS[W.map].bay || tx1 < 130 || tx0 > 210 || ty1 < 148) return;
  const R0 = pass ? 1.02 : 1.5; g.fillStyle = pass ? GP[3][0] : '#e9dcae';
  for (let y = ty0 - 2; y <= ty1 + 1; y++) for (let x = tx0 - 2; x <= tx1 + 1; x++) {
    if (y > beach || tileAt(x, y) !== 3) continue;
    const dx = x - 170, dy = y - 178; if (dx * dx / 1156 + dy * dy / 560 > 1.3) continue;
    if (!pass && tileAt(x - 1, y) === 3 && tileAt(x + 1, y) === 3 && tileAt(x, y - 1) === 3 && tileAt(x, y + 1) === 3) continue;
    g.beginPath(); g.ellipse((x + 0.5 + (hash2(x, y, 93) - 0.5) * 0.3) * T, (y + 0.5 + (hash2(x, y, 94) - 0.5) * 0.3) * T, T * R0, T * R0 * 0.9, 0, 0, TAU); g.fill();
  }
  if (pass) { g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 3; for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) { if (y >= beach || tileAt(x, y) !== 3 || tileAt(x, y - 2) !== 3 || tileAt(x - 2, y) !== 3 || tileAt(x + 2, y) !== 3 || hash2(x, y, 81) > 0.1) continue; const dx = x - 170, dy = y - 178; if (dx * dx / 1156 + dy * dy / 560 > 1.1) continue; const wx = (x + 0.2) * T, wy = (y + 0.5) * T; g.beginPath(); g.moveTo(wx, wy); g.quadraticCurveTo(wx + 9, wy - 5, wx + 18, wy); g.stroke(); } }
}

// ---------------------------------------------------------------- things on rails and on the water
function drawMover(ctx, kind, p, fill, col, k) { const sp = moverSprite(kind, fill, col); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); if (k) ctx.scale(k, k); ctx.drawImage(sp.c, -sp.ax, -sp.ay, sp.w, sp.h); ctx.restore(); }
function cargoCol(q) { const it = q.cargo[0]; if (!it) return '#e8843a'; const p = Object.keys(it.items)[0]; return PROD[p] ? PROD[p].col : '#e8843a'; }
function drawGateArms(ctx, g, dist) {
  const z = CAM.z; if (z < 0.16) return;
  ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.a);
  const hw = g.hw, down = g.up, on = g.shut && Math.sin(R.t * 9) > 0;
  for (const sd of [-1, 1]) {
    const x = sd * dist, y = sd * (hw + 9);                                    // a post on the nearside kerb of each approach
    const len = (hw + 6) * (0.25 + 0.75 * down);
    ctx.lineCap = 'butt'; ctx.strokeStyle = INK; ctx.lineWidth = 6.4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - sd * len); ctx.stroke();
    ctx.strokeStyle = '#fbfbf6'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - sd * len); ctx.stroke();
    ctx.strokeStyle = '#d8463a'; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - sd * len); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y, 5.4, 0, TAU); ctx.fill();
    for (const k of [0, 1]) { ctx.fillStyle = g.shut && (on ? k === 0 : k === 1) ? '#ff5040' : '#5a2a26'; ctx.beginPath(); ctx.arc(x + (k ? 4.6 : -4.6) * 0.9, y + sd * 9, 3.4, 0, TAU); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke(); }
  }
  ctx.restore();
}
function drawLift(ctx) {
  const g = W.lift; if (!g || !inView(g.x, g.y, 320)) return;
  const u = g.up, half = 64, hw = g.hw + 11.5;
  if (u > 0.01) {
    ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.a);
    ctx.fillStyle = GP[3][0]; ctx.fillRect(-half, -hw - 2.5, half * 2, hw * 2 + 5);
    ctx.fillStyle = 'rgba(30,60,90,.18)'; ctx.fillRect(-half, -hw + 6, half * 2, hw * 2 + 5 - 6);
    for (const sd of [-1, 1]) {                                                // each leaf gets shorter as it tips up, and shows its underside
      const len = half * (1 - 0.74 * u), x0 = sd > 0 ? half - len : -half;
      ctx.fillStyle = INK; ctx.fillRect(x0 - 1.5, -hw - 1.5, len + 3, hw * 2 + 3);
      ctx.fillStyle = shade('#c2a67c', -0.22 * u); ctx.fillRect(x0, -hw, len, hw * 2);
      ctx.fillStyle = shade(GP[1][0], -0.25 * u); ctx.fillRect(x0, -g.hw, len, g.hw * 2);
      ctx.fillStyle = shade('#f8d048', -0.1 * u); ctx.fillRect(sd > 0 ? x0 : x0 + len - 4, -hw, 4, hw * 2);
    }
    ctx.restore();
  }
  drawGateArms(ctx, g, half + 78);
}
function drawWake(ctx, p, v, w, heading) {
  if (v < 18) return;
  const a = Math.min(0.5, v / 260), bx = Math.cos(heading), by = Math.sin(heading);
  ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) { const d = w * 0.55 + k * 34, s = (w * 0.2 + k * 15) * sd, wob = Math.sin(R.t * 3 + k) * 3; ctx.beginPath(); ctx.moveTo(p.x - bx * d + (-by) * s, p.y - by * d + bx * s); ctx.lineTo(p.x - bx * (d + 24) + (-by) * (s + sd * (9 + wob)), p.y - by * (d + 24) + bx * (s + sd * (9 + wob))); ctx.stroke(); }
}
function drawVessel(ctx, vs, dt) {
  const open = lineOpen(vs.id); if (vs.id === 'ship' && !open) return;
  const ph = W.sea[vs.id], p = along(ph, vs.s); if (!inView(p.x, p.y, 320)) return;
  const kind = vs.id === 'ship' ? 'coaster' : open ? 'barge' : 'tug', want = vs.dir > 0 ? p.a : p.a + Math.PI;
  vs.ha = vs.ha == null ? want : turnTo(vs.ha, want, dt * 1.1);
  if (vs.state !== 'sail') { p.x += Math.cos(p.a + Math.PI / 2) * (vs.state === 'quay' ? 26 : 0); p.y += Math.sin(p.a + Math.PI / 2) * (vs.state === 'quay' ? 26 : 0); }
  p.y += Math.sin(R.t * 1.3 + vs.s * 0.01) * 1.2;
  drawWake(ctx, p, vs.v, MOVER[kind].L * VS, vs.ha);
  drawMover(ctx, kind, { x: p.x, y: p.y, a: vs.ha }, open ? vs.n / lineCap(vs.id) : 0, cargoCol(vs));
}
function drawTrain(ctx, dt) {
  const tr = RT.train, rl = W.rail, open = lineOpen('rail');
  const cars = open ? ['loco', 'wagon', 'wagon', 'coach'] : ['loco', 'coach', 'coach'], fill = open ? tr.n / lineCap('rail') : 0, col = cargoCol(tr);
  let s = tr.s;
  for (let i = 0; i < cars.length; i++) {
    const m = MOVER[cars[i]], len = m.L * VS, p = along(rl, s - len / 2); s -= len + 5;
    if (!inView(p.x, p.y, 160)) continue;
    drawMover(ctx, cars[i], p, cars[i] === 'wagon' ? clamp(fill * 2 - (i - 1), 0, 1) : 0, col);
    if (i === 0 && tr.v > 10) { R.smokeT = (R.smokeT || 0) - dt; if (R.smokeT <= 0) { R.smokeT = 0.16; (R.smoke = R.smoke || []).push({ x: p.x + Math.cos(p.a) * 30, y: p.y + Math.sin(p.a) * 30, t: 0 }); if (R.smoke.length > 24) R.smoke.shift(); } }
  }
  if (R.smoke) { for (const q of R.smoke) { q.t += dt; q.y -= 14 * dt; q.x -= 6 * dt; const a = 1 - q.t / 2.2; if (a <= 0) continue; ctx.fillStyle = `rgba(250,250,250,${a * 0.6})`; ctx.beginPath(); ctx.arc(q.x, q.y, 7 + q.t * 12, 0, TAU); ctx.fill(); } R.smoke = R.smoke.filter(q => q.t < 2.2); }
}
function drawMovers(ctx, dt) {
  if (!RT.train) return;
  drawLift(ctx);
  drawVessel(ctx, RT.ves.boat, dt); drawVessel(ctx, RT.ves.ship, dt);
  if (RT.ferry && W.ferry) { const p = along(W.ferry, RT.ferry.s); if (inView(p.x, p.y, 320)) { p.y += Math.sin(R.t * 1.1) * 1.4; drawWake(ctx, p, RT.ferry.v, 150, RT.ferry.dir > 0 ? p.a : p.a + Math.PI); drawMover(ctx, 'ferry', p, 0, null); } }
  // the railway bridge goes over the boats
  const rl = W.rail, rb = rl.rb;
  if (rb) { const a = rl.pts[rb.k0], b = rl.pts[rb.k1]; if (inView((a.x + b.x) / 2, (a.y + b.y) / 2, 400)) { paintRail(ctx, 0, rb.k0, rb.k1, true); paintRails(ctx, 0, rb.k0, rb.k1); ctx.lineCap = 'round'; } }
  for (const g of rl.gates) if (inView(g.x, g.y, 200)) drawGateArms(ctx, g, 44);
  drawTrain(ctx, dt);
}

// ---------------------------------------------------------------- the rounds a dispatcher has planned
function drawRoutes(ctx) {
  const all = R.routes, z = CAM.z, k = 1 / clamp(z, 0.1, 1);
  for (const w of S.workers) {
    if (!w.out || !w.veh || !w.trip || (w.role !== 'drive' && w.role !== 'haul')) continue;
    const sel = R.sel === w; if (!sel && !all) continue;
    const v = w.veh, r = v.route, tr = w.trip, col = sel ? '#f8d048' : w.role === 'haul' ? '#e8843a' : LIV.a;
    const stroke = () => { ctx.setLineDash([]); ctx.strokeStyle = 'rgba(61,42,31,.55)'; ctx.lineWidth = 6.5 * k; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 3.6 * k; ctx.setLineDash([11 * k, 9 * k]); ctx.lineDashOffset = -R.t * 26 * k; ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0; };
    if (r) { ctx.beginPath(); ctx.moveTo(v.x, v.y); for (let i = v.ri; i < r.length; i++) ctx.lineTo(r[i].x, r[i].y); stroke(); }
    if (w.toLine || (w.role === 'haul' && lineFor(w.town))) continue;
    // the legs still to come, worked out once for each round
    if (sel || all) {
      if (!tr.legs) { tr.legs = []; for (let i = 1; i < tr.stops.length; i++) tr.legs[i] = roadPts(roadPath(W.cust[tr.stops[i - 1].o.c].node, W.cust[tr.stops[i].o.c].node, 1), null, false); }
      ctx.globalAlpha = 0.6; for (let i = tr.i + 1; i < tr.stops.length; i++) { const lp = tr.legs[i]; if (!lp || lp.length < 2) continue; ctx.beginPath(); ctx.moveTo(lp[0].x, lp[0].y); for (let j = 1; j < lp.length; j++) ctx.lineTo(lp[j].x, lp[j].y); stroke(); } ctx.globalAlpha = 1;
    }
    for (let i = tr.i; i < tr.stops.length; i++) {
      const c = W.cust[tr.stops[i].o.c], rr = 10 * k, x = c.x + c.w * T * 0.32, y = c.y - 6;
      ctx.fillStyle = col; ctx.strokeStyle = INK; ctx.lineWidth = 1.6 * k; ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK; ctx.font = `800 ${rr * 1.25}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(i - tr.i + 1, x, y + rr * 0.06);
    }
  }
}

// ---------------------------------------------------------------- in the warehouse and on the pavement
function drawColdRoom(ctx, bx0, by0, bw) {
  const n = coldRows(); if (!n) return;
  const x = bx0 + 3 * T, w = bw - 6 * T, h = 2 * n * T - (n >= RT.L.rows ? 0 : 3);
  ctx.fillStyle = 'rgba(150,208,244,.34)'; ctx.fillRect(x, by0, w, h);
  ctx.strokeStyle = 'rgba(70,140,200,.75)'; ctx.lineWidth = 2.2; ctx.setLineDash([9, 6]); ctx.strokeRect(x + 1, by0 + 1, w - 2, h - 2); ctx.setLineDash([]);
  if (CAM.z > 0.3) {
    ctx.fillStyle = 'rgba(235,246,252,.75)'; for (let sx = x + 3; sx < x + w - 3; sx += 9) ctx.fillRect(sx, by0 + h - 7, 6, 7);                   // the strip curtain
    const s = iconSprite('snow'); ctx.globalAlpha = 0.8; ctx.drawImage(s.c, x + 5, by0 + h - T * 0.92, 22, 22); ctx.drawImage(s.c, x + w - 27, by0 + h - T * 0.92, 22, 22); ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(40,100,160,.55)'; ctx.font = `800 13px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('COLD ROOM', x + 31, by0 + h - T * 0.92 + 12);
  }
}
function drawBrolly(ctx, p) {
  const y = p.y - 33; ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(p.x + 3, y); ctx.lineTo(p.x + 3, y + 16); ctx.stroke();
  ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x + 3, y, 11.5, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.beginPath(); ctx.arc(p.x + 3, y, 11.5, Math.PI * 1.12, Math.PI * 1.45); ctx.lineTo(p.x + 3, y); ctx.closePath(); ctx.fill();
}
function drawSiren(ctx, v) {
  const on = Math.sin(R.t * 15) > 0;
  ctx.fillStyle = on ? 'rgba(255,70,60,.22)' : 'rgba(80,130,255,.22)'; ctx.beginPath(); ctx.arc(v.x, v.y, 46, 0, TAU); ctx.fill();
  ctx.fillStyle = on ? '#ff4a3a' : '#4a80ff'; ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(v.x + Math.cos(v.a) * 6, v.y + Math.sin(v.a) * 6, 4.6, 0, TAU); ctx.fill(); ctx.stroke();
}
function drawRainbow(ctx) {
  const t = R.rainbow, a = clamp(Math.min(t / 4, (34 - t) / 4), 0, 1) * 0.42 * clamp((0.75 - CAM.z) / 0.4, 0.12, 1); if (a <= 0) return;
  const c = viewTarget('warehouse'), cx = c.x + 260, cy = c.y + 240, r0 = 1500, cols = ['#e8584a', '#f5a020', '#f8d048', '#6ab84a', '#4f9ad8', '#8a6ad0'];
  ctx.save(); ctx.globalAlpha = a; ctx.lineCap = 'butt';
  cols.forEach((col, i) => { ctx.strokeStyle = col; ctx.lineWidth = 34; ctx.beginPath(); ctx.arc(cx, cy, r0 - i * 32, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); });
  ctx.restore();
}
function drawMarkers2(ctx) {
  const z = CAM.z;
  if (R.rainbow > 0) drawRainbow(ctx);
  for (const w of S.workers) {
    if (!w.veh || w.role !== 'drive') continue;
    if (w.fixT > 0 && inView(w.veh.x, w.veh.y, 200)) bubble(ctx, w.veh.x, w.veh.y - 26, 'spanner', { bg: '#ffd8d0', ring: 1 - w.fixT / 24, ringCol: '#e8843a', bob: true });
  }
  for (const ln of LINES) {
    if (!lineOpen(ln.id)) continue;
    const p = termPos(ln.id); if (!inView(p.x, p.y, 300)) continue;
    const n = dockWaiting(ln.id);
    if (z < 0.3 || n > 0) bubble(ctx, p.x, p.y - (z > 0.3 ? 84 : 20), ln.id === 'rail' ? 'train' : 'anchor', { k: 0.9, bg: n > 0 ? '#ffe9a0' : '#fbf3df', badge: n > 0 ? (n > 99 ? '99+' : n) : null, badgeCol: '#e8843a' });
    // what is waiting on the platform
    if (n > 0 && z > 0.3) { const sp = palletSprite(Object.keys(lineQ(ln.id).dock[0].items)[0], Math.min(3, Math.ceil(n / 60)), false); for (let i = 0; i < Math.min(3, Math.ceil(n / 80)); i++) ctx.drawImage(sp.c, p.x + 60 + i * 24 - sp.ax, p.y + 14 - sp.ay, sp.w, sp.h); }
  }
}

// ---------------------------------------------------------------- the weather, over everything
function drawWeather(ctx, dt) {
  const k = S.wx ? S.wx.k : 'clear', on = typeof SET === 'undefined' || SET.weather !== false;
  const ease = (v, to, rate) => v + clamp(to - v, -dt * rate, dt * rate);
  R.wet = ease(R.wet || 0, k === 'storm' ? 1 : k === 'rain' ? 0.65 : 0, 0.25);
  R.grey = ease(R.grey || 0, k === 'storm' ? 1 : k === 'rain' ? 0.62 : k === 'cloud' ? 0.34 : k === 'fog' ? 0.16 : 0, 0.2);
  R.fog = ease(R.fog || 0, k === 'fog' ? 1 : 0, 0.15);
  if (!on) return;
  const cw = R.cv.width, ch = R.cv.height, dpr = CAM.dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (R.grey > 0.01) { const g = R.grey; ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgb(${Math.round(255 - 74 * g)},${Math.round(255 - 64 * g)},${Math.round(255 - 44 * g)})`; ctx.fillRect(0, 0, cw, ch); ctx.globalCompositeOperation = 'source-over'; }
  if (R.fog > 0.01) { const gr = ctx.createLinearGradient(0, 0, 0, ch); gr.addColorStop(0, `rgba(238,242,246,${0.5 * R.fog})`); gr.addColorStop(0.5, `rgba(238,242,246,${0.26 * R.fog})`); gr.addColorStop(1, `rgba(238,242,246,${0.44 * R.fog})`); ctx.fillStyle = gr; ctx.fillRect(0, 0, cw, ch); }
  if (R.wet > 0.02) {
    const indoors = 0.4 + 0.6 * R.roofA, n = Math.round(150 * R.wet * (cw * ch) / (1400 * 900 * dpr * dpr) * (GFX.ultra ? 1.8 : R.cap >= 60 ? 1 : 0.7)), t = R.t;
    ctx.strokeStyle = `rgba(214,230,246,${0.5 * indoors})`; ctx.lineWidth = 1.3 * dpr; ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const sp = 0.75 + hash2(i, 7, 3) * 0.6, x = ((hash2(i, 1, 9) * cw + t * 210 * dpr * sp) % (cw + 60)) - 30, y = ((hash2(i, 2, 5) * ch + t * 1150 * dpr * sp) % (ch + 60)) - 30, l = (13 + sp * 12) * dpr;
      ctx.moveTo(x, y); ctx.lineTo(x - l * 0.18, y - l);
    }
    ctx.stroke();
  }
  if (k === 'storm') { R.flashT = (R.flashT == null ? 4 : R.flashT) - dt; if (R.flashT <= 0) { R.flashT = 5 + Math.random() * 9; R.flash = 1; if (typeof AUDIO !== 'undefined') AUDIO.sfx('thunder'); } }
  if (R.flash > 0) { ctx.fillStyle = `rgba(255,255,244,${0.42 * R.flash * R.flash})`; ctx.fillRect(0, 0, cw, ch); R.flash -= dt * 2.6; }
}
;(window.__stage = window.__stage || []).push('render2.js loaded');
