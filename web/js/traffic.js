// Minifolk Market Run — everything that drives: your own vehicles, the farm trucks, and the town's own traffic.
// Vehicles keep to the right-hand lane, queue behind each other, wait at red lights and ease round corners.
'use strict';

const VEHS = [];              // the company's vehicles and the farm trucks
const CARS = [];              // everyone else on the road
const PEDS = [];              // people on the pavements
const EK = new Map();         // stretch of road -> who is on it
const STOPD = T * 1.3;        // how far from the middle of a junction the stop line is
let _vid = 1;

function mkVeh(kind, col, mine) {
  const v = { id: _vid++, kind, col, mine: !!mine, x: 0, y: 0, a: 0, ta: 0, v: 0, len: VEH_LEN[kind], vmax: 150, route: null, ri: 0, done: null, ek: 0, remN: 0, stuck: 0, cargo: 0 };
  if (mine) VEHS.push(v);
  return v;
}
function clearCompanyVehicles() { VEHS.length = 0; }
const yardPt = (lx, ly, o) => Object.assign({ x: lotX(lx), y: lotY(ly), n: -1, ek: 0 }, o);
function vehRoute(v, pts, done) { v.route = pts; v.ri = 0; v.done = done || null; v.stuck = 0; if (!pts.length) { v.route = null; if (done) done(); } }

// a direction snapped to the nearest of north, south, east, west
function axisDir(dx, dy) { return Math.abs(dx) >= Math.abs(dy) ? [dx >= 0 ? 1 : -1, 0] : [0, dy >= 0 ? 1 : -1]; }
// Points to drive through for a list of junctions, keeping right. from / to: where the vehicle comes from before the
// first junction and goes after the last (off the road), or null. With no `to`, it ends pulled in at the kerb.
function roadPts(nodes, from, to) {
  const pts = [], OFF = T * 0.5, C = T * 0.42, P = nodes.map(i => W.nodes[i]), n = P.length;
  for (let i = 0; i < n; i++) {
    const cur = P[i], prev = i > 0 ? P[i - 1] : from, next = i < n - 1 ? P[i + 1] : to;
    let d1 = prev ? axisDir(cur.x - prev.x, cur.y - prev.y) : null, d2 = next ? axisDir(next.x - cur.x, next.y - cur.y) : null;
    if (!d1 && !d2) { pts.push({ x: cur.x, y: cur.y, n: cur.id, ek: 0 }); continue; }
    if (!d1) d1 = d2; if (!d2) d2 = d1;
    const e = i > 0 ? edgeOf(P[i - 1].id, cur.id) : null, ek = i > 0 ? P[i - 1].id * 4096 + cur.id : 0, hw = !!(e && e.hw);
    const r1x = -d1[1], r1y = d1[0], r2x = -d2[1], r2y = d2[0], dot = d1[0] * d2[0] + d1[1] * d2[1];
    if (dot > 0.5) pts.push({ x: cur.x + r1x * OFF, y: cur.y + r1y * OFF, n: cur.id, ek, hw });
    else if (dot < -0.5) { pts.push({ x: cur.x + r1x * OFF - d1[0] * C, y: cur.y + r1y * OFF - d1[1] * C, n: cur.id, ek, hw }); pts.push({ x: cur.x + r2x * OFF + d2[0] * C, y: cur.y + r2y * OFF + d2[1] * C, n: -1, ek: 0 }); }
    else { const mx = cur.x + (r1x + r2x) * OFF, my = cur.y + (r1y + r2y) * OFF; pts.push({ x: mx - d1[0] * C, y: my - d1[1] * C, n: cur.id, ek, hw }); pts.push({ x: mx + d2[0] * C, y: my + d2[1] * C, n: -1, ek: 0 }); }
  }
  if (!to && n) {
    const prev = n > 1 ? P[n - 2] : from, last = pts[pts.length - 1];
    if (prev) { const d = axisDir(P[n - 1].x - prev.x, P[n - 1].y - prev.y); last.x += -d[1] * T * 0.3; last.y += d[0] * T * 0.3; }
  }
  return pts;
}
function lightGreen(nd, horiz) { const ph = (S.t + nd.ph) % 14; return horiz ? (ph >= 7 && ph < 13) : ph < 6; }
function turnTo(a, b, k) { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return a + d * Math.min(1, k); }

function vehStep(v, dt) {
  const r = v.route; if (!r) { v.v = 0; return; }
  let p = r[v.ri], dx = p.x - v.x, dy = p.y - v.y, d = Math.hypot(dx, dy);
  const vmax = v.vmax * (p.spd || 1) * (p.hw ? 1.5 : 1);
  let free = 1e9, tail = d;
  for (let i = v.ri; i < r.length - 1 && tail < 220; i++) tail += Math.hypot(r[i + 1].x - r[i].x, r[i + 1].y - r[i].y);
  if (v.ek) {
    const nd = W.nodes[p.n];
    if (nd.sig && v.remN > STOPD - 10 && !lightGreen(nd, Math.abs(dx) > Math.abs(dy))) free = v.remN - STOPD;
    const list = EK.get(v.ek);
    if (list && list.length > 1) for (const o of list) if (o !== v && (o.remN < v.remN || (o.remN === v.remN && o.id < v.id))) { const gap = v.remN - o.remN - (v.len + o.len) / 2 - 12; if (gap < free) free = gap; }
    if (v.remN > STOPD - 10) {
      let nek = 0; for (let i = v.ri + 1; i < r.length && i <= v.ri + 2; i++) if (r[i].ek) { nek = r[i].ek; break; }
      const l2 = nek && EK.get(nek);
      if (l2) for (const o of l2) if (o !== v && Math.max(Math.abs(o.x - nd.x), Math.abs(o.y - nd.y)) < T * 1.5 + (o.len + v.len) / 2 + 12) { free = Math.min(free, v.remN - STOPD); break; }
    }
    if (free < 3) { v.stuck += dt; if (v.stuck > 22) free = 1e9; } else v.stuck = 0;
  }
  let want = Math.min(vmax, Math.max(0, free) * 2.6);
  if (tail < 220) want = Math.min(want, Math.max(22, tail * 2.4));
  v.v += clamp(want - v.v, -560 * dt, (v.len < 50 ? 240 : 170) * dt);
  let move = v.v * dt;
  while (move > 0) {
    p = r[v.ri]; dx = p.x - v.x; dy = p.y - v.y; d = Math.hypot(dx, dy);
    if (d > 0.5) v.ta = Math.atan2(dy, dx) + (p.rev ? Math.PI : 0);
    if (d <= move) {
      v.x = p.x; v.y = p.y; move -= d; if (p.face != null) v.ta = p.face;
      if (++v.ri >= r.length) { v.route = null; v.v = 0; const f = v.done; v.done = null; if (f) f(); break; }
    } else { v.x += dx / d * move; v.y += dy / d * move; move = 0; }
  }
  v.a = turnTo(v.a, v.ta, dt * (v.len < 50 ? 9 : 5.5));
}

function updateTraffic(dt) {
  EK.clear();
  const idx = v => { v.ek = 0; if (!v.route) return; const p = v.route[v.ri]; if (!p.ek) return; const nd = W.nodes[p.n]; v.ek = p.ek; v.remN = Math.max(Math.abs(v.x - nd.x), Math.abs(v.y - nd.y)); let l = EK.get(p.ek); if (!l) EK.set(p.ek, l = []); l.push(v); };
  for (const v of VEHS) idx(v);
  if (!RT.bot) for (const v of CARS) idx(v);
  for (const v of VEHS) { if (v.route) vehStep(v, dt); else v.a = turnTo(v.a, v.ta, dt * 5); }
  if (RT.bot) return;
  for (const v of CARS) {
    if (v.route) vehStep(v, dt);
    else { v.pause -= dt; if (v.pause <= 0) carRoute(v); }
  }
  for (const p of PEDS) {
    p.s += p.spd * p.dir * dt; p.bob += dt;
    const b = p.b, w = (b.x1 - b.x0) * T, h = (b.y1 - b.y0) * T, per = 2 * (w + h);
    let s = ((p.s % per) + per) % per; const x0 = (b.x0 + 0.5) * T, y0 = (b.y0 + 0.5) * T;
    if (s < w) { p.x = x0 + s; p.y = y0; p.face = p.dir > 0 ? 0 : Math.PI; }
    else if (s < w + h) { p.x = x0 + w; p.y = y0 + s - w; p.face = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
    else if (s < 2 * w + h) { p.x = x0 + w - (s - w - h); p.y = y0 + h; p.face = p.dir > 0 ? Math.PI : 0; }
    else { p.x = x0; p.y = y0 + h - (s - 2 * w - h); p.face = p.dir > 0 ? -Math.PI / 2 : Math.PI / 2; }
  }
}

// ---------------------------------------------------------------- the town's own traffic
const CAR_COLS = ['#d8463a', '#4f7fb8', '#fbf3df', '#5aa335', '#8a8f98', '#3a4a5a', '#e8843a', '#7a5a8a', '#58b8b0', '#f4d8b0'];
function carRoute(v) {
  let to = v.node, tries = 0;
  while ((to === v.node || W.nodes[to].adj.length === 0) && tries++ < 20) to = (Math.random() * W.nodes.length) | 0;
  const path = roadPath(v.node, to); if (path.length < 2) { v.pause = 1; return; }
  const pts = roadPts(path, null, null);
  v.node = to;
  vehRoute(v, pts, () => { v.pause = 1 + Math.random() * 5; });
}
function setAmbient(nCars, nPeds) {
  while (CARS.length > nCars) CARS.pop();
  while (CARS.length < nCars) {
    const r = Math.random(), kind = r < 0.62 ? 'car' : r < 0.72 ? 'taxi' : r < 0.82 ? 'pickup' : r < 0.93 ? 'lorryA' : 'bus';
    const v = mkVeh(kind, kind === 'bus' ? pick(['#d8463a', '#4f7fb8', '#5aa335']) : pick(CAR_COLS), false);
    v.vmax = kind === 'bus' ? 115 : kind === 'lorryA' ? 130 : 135 + Math.random() * 45;
    // start somewhere along a road, not all at junctions
    let a = (Math.random() * W.nodes.length) | 0; while (!W.nodes[a].adj.length) a = (Math.random() * W.nodes.length) | 0;
    v.node = a; v.pause = 0; carRoute(v);
    if (v.route && v.route.length > 1) { const skip = Math.min(v.route.length - 1, (Math.random() * 4) | 0); v.ri = Math.max(1, skip); const p = v.route[v.ri - 1], q = v.route[v.ri], t = Math.random(); v.x = p.x + (q.x - p.x) * t; v.y = p.y + (q.y - p.y) * t; v.a = v.ta = Math.atan2(q.y - p.y, q.x - p.x); }
    else { v.x = W.nodes[a].x; v.y = W.nodes[a].y; }
    CARS.push(v);
  }
  while (PEDS.length > nPeds) PEDS.pop();
  const heads = PRODUCTS.map(p => p.id);
  while (PEDS.length < nPeds) {
    const b = pick(W.blocks);
    PEDS.push({ b, s: Math.random() * 2000, dir: Math.random() < 0.5 ? 1 : -1, spd: 22 + Math.random() * 16, bob: Math.random() * 9, x: 0, y: 0, face: 0, head: pick(heads), col: pick(CAR_COLS), id: 5000 + PEDS.length });
  }
}
;(window.__stage = window.__stage || []).push('traffic.js loaded');
