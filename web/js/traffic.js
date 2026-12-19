// Minifolk Market Run — everything that drives: your own vehicles, the farm trucks, and the town's own traffic.
//
// Every stretch of road has a lane each way. A vehicle follows the one ahead of it, and at the end of its lane it
// obeys whatever rules that junction has: lights (with an amber, and a pause while everything is red), a stop sign
// for the side road, an all-way stop where equals meet, or giving way to whoever is already on the roundabout.
// Turning left across the traffic waits for a gap. Nobody drives into a junction they cannot get out of.
'use strict';

const VEHS = [];              // the company's vehicles and the farm trucks
const CARS = [];              // everyone else on the road
const PEDS = [];              // people on the pavements
const EK = new Map();         // lane -> who is on it
const JN = new Map();         // junction -> who is in the middle of it
let _vid = 1;

function mkVeh(kind, col, mine) {
  const v = { id: _vid++, kind, col, mine: !!mine, x: 0, y: 0, a: 0, ta: 0, v: 0, len: VEH_LEN[kind], vmax: 150, route: null, ri: 0, done: null, ek: 0, rem: 0, lane: 0, stuck: 0, cargo: 0, arr: -1, go: 0, jl: 0, jt: 's', turn: 's', plan: null, wait: '', rver: 0, tried: 0, honk: 0 };
  if (mine) VEHS.push(v);
  return v;
}
function clearCompanyVehicles() { VEHS.length = 0; }
const yardPt = (lx, ly, o) => Object.assign({ x: lotX(lx), y: lotY(ly), n: -1, ek: 0, rem: 0 }, o);
function vehRoute(v, pts, done, plan) {
  v.route = pts; v.ri = 0; v.done = done || null; v.stuck = 0; v.arr = -1; v.go = 0; v.plan = plan || null; v.rver = W.ver; v.tried = 0;
  if (!pts.length) { v.route = null; v.done = null; if (done) done(); }
}
// Drive along the roads from one junction to another. o.head: points to drive through first (off the road, so the
// vehicle joins the road fresh); o.tail: points after leaving the road; o.kerb: pull in at the end; o.aware: the
// driver knows which roads are shut.
function driveTo(v, from, to, o, done) {
  o = o || {};
  const cur = !o.head && v.lane ? W.lanes[v.lane] : null, lane = cur && cur.to === from ? cur : null;
  const path = roadPath(from, to, o.aware ? 1 : 0);
  const pts = (o.head || []).concat(roadPts(path, lane, o.kerb), o.tail || []);
  if (o.head) v.lane = 0;
  vehRoute(v, pts, done, { to, kerb: !!o.kerb, tail: o.tail || [], aware: !!o.aware });
}
// find another way from the end of the lane the vehicle is on
function replan(v, lane, endIdx) {
  const pl = v.plan; if (!pl) return false;
  const path = roadPath(lane.to, pl.to, 1); if (path.length < 2) return false;
  v.route = v.route.slice(0, endIdx + 1).concat(roadPts(path, lane, pl.kerb), pl.tail);
  return true;
}
function turnTo(a, b, k) { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return a + d * Math.min(1, k); }
const angGap = (a, b) => { let d = Math.abs(a - b) % TAU; return d > Math.PI ? TAU - d : d; };

// would a vehicle already in the junction get in the way of one coming off `lane` and turning `turn`?
function crosses(v, lane, turn, o) {
  if (o === v) return false;
  if (o.jl === lane.id) { const e = lane.pts[lane.pts.length - 1]; return Math.hypot(o.x - e.x, o.y - e.y) < o.len * 0.5 + 12; }
  const ol = W.lanes[o.jl]; if (!ol) return true;
  if (angGap(ol.a1, lane.a1) > 2.3 && turn !== 'l' && turn !== 'u' && o.jt !== 'l' && o.jt !== 'u') return false;     // passing each other head on
  return true;
}
// may this vehicle, `line` away from the stop line at the end of `lane`, go on into the junction and out along `nl`?
function junctionMay(v, lane, nl, n, turn, line) {
  if (v.go === lane.id || v.siren) return true;
  if (n.amb > S.t && n.amb < S.t + 5 && line < 90) { v.wait = 'red'; return false; }                              // the ambulance is coming through
  if (n.hold && line < 80 && !W.edges[lane.e].closed) { v.wait = 'red'; return false; }       // a parade is going by
  let ctl = n.ctl; if (ctl === 'signal' && n.fail) ctl = 'allway';
  if (ctl === 'none' || line > 80) return true;
  if (ctl === 'signal') {
    const st = sigState(n, lane.grp, S.t);
    if (st === 0) { v.wait = 'red'; return false; }
    if (st === 2 && line > 5 + v.v * 0.4) { v.wait = 'red'; return false; }
  }
  // is there room on the far side?
  const out = EK.get(nl.id);
  if (out) for (const o of out) if (o !== v && o.rem <= nl.len && nl.len - o.rem < o.len * 0.5 + v.len + 10 && o.v < 40) { v.wait = 'box'; return false; }
  const inJ = JN.get(n.id);
  if (ctl === 'signal') {
    if (turn === 'l' || turn === 'u') {
      for (const li of n.inl) {
        if (li === lane.id) continue; const ol = W.lanes[li]; if (ol.grp !== lane.grp || angGap(ol.a1, lane.a1) < 2.3) continue;
        const l3 = EK.get(li); if (l3) for (const o of l3) if (o.rem <= ol.len + 1 && o.rem < 100 + o.v * 0.6 && o.turn !== 'l' && (o.v > 14 || o.rem < o.len * 0.5 + 16)) { v.wait = 'gap'; return false; }
      }
      if (inJ) for (const o of inJ) if (crosses(v, lane, turn, o)) { v.wait = 'gap'; return false; }
    } else if (inJ) for (const o of inJ) if (o.jl !== lane.id && W.lanes[o.jl] && W.lanes[o.jl].grp !== lane.grp) { v.wait = 'gap'; return false; }   // someone caught out by the change
    return true;
  }
  const busy = inJ && inJ.some(o => crosses(v, lane, turn, o));
  if (ctl === 'allway' || (ctl === 'stop' && !lane.prio)) {
    if (v.arr < 0) { if (line < 10 && v.v < 16) v.arr = S.t; v.wait = 'stop'; return false; }
    if (v.arr > S.t) v.arr = S.t;
    if (S.t - v.arr < 0.5) { v.wait = 'stop'; return false; }
    if (busy) { v.wait = 'gap'; return false; }
    if (ctl === 'allway') {                                                            // whoever stopped first goes first
      for (const li of n.inl) if (li !== lane.id) { const l3 = EK.get(li); if (l3) for (const o of l3) if (o.arr >= 0 && o.ek === li && (o.arr < v.arr || (o.arr === v.arr && o.id < v.id))) { v.wait = 'gap'; return false; } }
    } else {                                                                           // wait for a gap on the main road
      for (const li of n.inl) { const ol = W.lanes[li]; if (!ol.prio) continue; const l3 = EK.get(li); if (l3) for (const o of l3) if (o.rem <= ol.len + 1 && o.rem < 34 + o.v * 1.7) { v.wait = 'gap'; return false; } }
    }
    return true;
  }
  if (ctl === 'yield' && !lane.prio) {                                                 // joining the roundabout
    if (busy) { v.wait = 'gap'; return false; }
    for (const li of n.inl) { const ol = W.lanes[li]; if (!ol.prio) continue; const l3 = EK.get(li); if (l3) for (const o of l3) if (o.rem <= ol.len + 1 && o.rem < 44 + o.v * 0.7) { v.wait = 'gap'; return false; } }
    return true;
  }
  // on the main road
  if (busy && line < 46) { v.wait = 'gap'; return false; }
  if (turn === 'l' || turn === 'u') for (const li of n.inl) {
    if (li === lane.id) continue; const ol = W.lanes[li]; if (!ol.prio || angGap(ol.a1, lane.a1) < 2.3) continue;
    const l3 = EK.get(li); if (l3) for (const o of l3) if (o.rem <= ol.len + 1 && o.rem < 30 + o.v * 1.5 && o.turn !== 'l') { v.wait = 'gap'; return false; }
  }
  return true;
}

function vehStep(v, dt) {
  const r = v.route; if (!r) { v.v = 0; return; }
  let p = r[v.ri], dx = p.x - v.x, dy = p.y - v.y, d = Math.hypot(dx, dy);
  let vmax = v.vmax * (p.spd || 1) * (RT.wx || 1);
  if (v.pull > 0) { v.pull -= dt; vmax *= 0.1; }                                       // pulled in to let the ambulance by
  let free = 1e9, tail = d; v.wait = '';
  for (let i = v.ri; i < r.length - 1 && tail < 220; i++) tail += Math.hypot(r[i + 1].x - r[i].x, r[i + 1].y - r[i].y);
  if (v.ek) {
    const lane = W.lanes[v.ek], e = W.edges[lane.e];
    if (e.closed) vmax *= 0.45; else if (e.slow > 1) vmax /= e.slow;
    if (e.steep && v.mine && v.len < 50) vmax *= 0.7;                                    // a hill is hard work on a bicycle
    const list = EK.get(v.ek);
    let lead = null;
    if (list && list.length > 1) for (const o of list) if (o !== v && !(v.siren && o.pull > 0) && (o.rem < v.rem || (o.rem === v.rem && o.id < v.id))) { const gap = v.rem - o.rem - (v.len + o.len) / 2 - 10; if (gap < free) { free = gap; lead = o; } }
    // a level crossing with its barriers down, or a bridge lifted for a boat
    if (lane.gate && lane.gate.shut && !v.siren) {
      const g = lane.gate, gap = v.rem - lane.gateRem - v.len * 0.5 - (g.k === 'lift' ? 150 : 46);
      if (gap > -16 && gap < free) { free = Math.max(0, gap); lead = null; v.wait = 'red'; if (v.mine && gap < 30 && v.v < 4) S.stats[g.k === 'lift' ? 'bridge' : 'xing'] = 1; }
    }
    if (v.rem <= lane.len + 1 && v.rem < 170) {
      // the end of this lane is coming up: where next?
      let ei = v.ri; while (ei < r.length - 1 && r[ei + 1].ek === v.ek && r[ei + 1].rem < r[ei].rem) ei++;
      let nx = r[ei + 1], nl = nx && nx.ek && nx.ek !== v.ek ? W.lanes[nx.ek] : null;
      if (nl && v.plan) {
        const shut = W.edges[nl.e].closed || W.nodes[nl.to].closed, key = W.ver * 4096 + lane.id;
        if ((shut || (v.plan.aware && v.rver !== W.ver)) && v.tried !== key) {
          v.tried = key; v.rver = W.ver;
          const was = nl.id;
          if (replan(v, lane, ei)) { nx = v.route[ei + 1]; nl = nx && nx.ek && nx.ek !== v.ek ? W.lanes[nx.ek] : null; if (shut && nl && nl.id !== was && v.mine) { S.stats.detours = (S.stats.detours || 0) + 1; } if (shut && nl && nl.id !== was && v.mine) EV.push({ t: 'detour', x: v.x, y: v.y, veh: v, road: W.edges[W.lanes[was].e].name }); }
        }
      }
      if (nl) {
        const n = W.nodes[lane.to], c = connector(lane, nl), line = v.rem - v.len * 0.5 - 3;
        v.turn = c.turn;
        if (c.turn !== 's') vmax = Math.min(vmax, v.vmax * (0.42 + 0.58 * clamp(v.rem / 100, 0, 1)));
        // whoever is ahead on the next stretch
        const out = EK.get(nl.id);
        if (out) for (const o of out) if (o !== v && !(v.siren && o.pull > 0)) { const gap = v.rem + c.len + nl.len - o.rem - (v.len + o.len) / 2 - 10; if (gap < free && gap > -o.len) { free = Math.max(gap, 0); lead = o; } }
        if (junctionMay(v, lane, nl, n, c.turn, line)) { if (line < 14) { v.go = lane.id; v.jl = lane.id; v.jt = c.turn; } }
        else free = Math.min(free, line);
      } else v.turn = 's';
    }
    if (free < 3) {
      if (!v.wait && lead) v.wait = lead.wait === 'red' || lead.wait === 'stop' ? 'red' : 'lead';       // in a queue: waiting for whatever the front of it is waiting for
      if (v.wait !== 'red' && v.wait !== 'stop') v.stuck += dt;
      if (v.stuck > 9 && (v.wait === 'gap' || v.wait === 'box')) v.go = v.ek;      // edge out
      if (v.stuck > 24) free = 1e9;                                   // and if the whole road is jammed solid, squeeze through
      if (!v.mine && v.stuck > 7 && S.t > v.honk) { v.honk = S.t + 6 + Math.random() * 8; EV.push({ t: 'honk', x: v.x, y: v.y }); }
    } else v.stuck = 0;
  }
  let want = Math.min(vmax, Math.max(0, free) * 2.6);
  if (tail < 220) want = Math.min(want, Math.max(22, tail * 2.4));
  v.v += clamp(want - v.v, -560 * dt, (v.len < 50 ? 240 : 170) * dt);
  let move = v.v * dt;
  const rt = v.route;
  while (move > 0) {
    p = rt[v.ri]; dx = p.x - v.x; dy = p.y - v.y; d = Math.hypot(dx, dy);
    if (d > 0.5) v.ta = Math.atan2(dy, dx) + (p.rev ? Math.PI : 0);
    if (d <= move) {
      v.x = p.x; v.y = p.y; move -= d; if (p.face != null) v.ta = p.face;
      if (p.ek) v.lane = p.ek;
      if (++v.ri >= rt.length) { v.route = null; v.v = 0; const f = v.done; v.done = null; if (f) f(); break; }
    } else { v.x += dx / d * move; v.y += dy / d * move; move = 0; }
  }
  v.a = turnTo(v.a, v.ta, dt * (v.len < 50 ? 9 : 5.5));
}

function updateTraffic(dt) {
  EK.clear(); JN.clear();
  const idx = v => {
    const was = v.ek; v.ek = 0; if (!v.route) return;
    const p = v.route[v.ri]; if (!p.ek) { if (was) { v.arr = -1; v.go = 0; } return; }
    v.ek = p.ek; v.rem = p.rem + Math.hypot(p.x - v.x, p.y - v.y);
    if (was !== v.ek) { v.arr = -1; v.go = 0; }
    let l = EK.get(p.ek); if (!l) EK.set(p.ek, l = []); l.push(v);
    const ln = W.lanes[p.ek]; if (v.rem > ln.len + 3) { let j = JN.get(ln.from); if (!j) JN.set(ln.from, j = []); j.push(v); }
  };
  for (const v of VEHS) idx(v);
  if (!RT.bot) for (const v of CARS) idx(v);
  for (const v of VEHS) { if (v.route) vehStep(v, dt); else v.a = turnTo(v.a, v.ta, dt * 5); }
  if (RT.bot) return;
  for (const v of CARS) {
    if (v.route) vehStep(v, dt);
    else { v.pause -= dt; if (v.pause <= 0) carRoute(v); }
  }
  for (const p of PEDS) {
    p.bob += dt;
    if (p.pause > 0) { p.pause -= dt; p.moving = false; continue; }
    if (Math.random() < dt * 0.02) { p.pause = 1.5 + Math.random() * 4; continue; }           // something in a shop window
    p.s += p.spd * p.dir * dt; p.moving = true;
    const b = p.b, s = ((p.s % b.per) + b.per) % b.per; let i = p.i;
    if (!(b.cum[i - 1] <= s && s <= b.cum[i])) { i = 1; while (i < b.cum.length - 1 && b.cum[i] < s) i++; p.i = i; }
    const a = b.pts[i - 1], c = b.pts[i], t = (s - b.cum[i - 1]) / ((b.cum[i] - b.cum[i - 1]) || 1);
    p.x = a.x + (c.x - a.x) * t; p.y = a.y + (c.y - a.y) * t; p.face = Math.atan2(c.y - a.y, c.x - a.x) + (p.dir > 0 ? 0 : Math.PI);
  }
}

// ---------------------------------------------------------------- the town's own traffic
// Everyone is going somewhere. Cars run errands between addresses and pull in when they get there; a few head out of
// town. Taxis hop between the shops. Pick-ups and lorries work the farms and the far towns. Buses run their loops.
const CAR_COLS = ['#d8463a', '#4f7fb8', '#fbf3df', '#5aa335', '#8a8f98', '#3a4a5a', '#e8843a', '#7a5a8a', '#58b8b0', '#f4d8b0'];
const DEST = { city: null, out: null, shop: null, farm: null };
function destLists() {
  if (DEST.city) return;
  const inCity = n => { const nd = W.nodes[n]; return nd.x > 50 * T && nd.x < 190 * T && nd.y > 40 * T && nd.y < 128 * T; };
  DEST.city = W.addr.filter(inCity); DEST.out = W.addr.filter(n => !inCity(n));
  DEST.shop = Object.values(W.cust).filter(c => !c.town).map(c => c.node);
  DEST.farm = Object.values(W.farms).map(f => f.node);
}
function carDest(v) {
  const r = Math.random();
  if (v.kind === 'taxi') return pick(r < 0.6 ? DEST.shop : DEST.city);
  if (v.kind === 'pickup') return pick(r < 0.5 ? DEST.farm : r < 0.8 ? DEST.city : DEST.out);
  if (v.kind === 'lorryA') return pick(r < 0.4 ? DEST.out : r < 0.7 ? DEST.farm : DEST.shop);
  return pick(r < 0.8 ? DEST.city : r < 0.92 ? DEST.out : DEST.shop);
}
function carRoute(v) {
  destLists();
  let to;
  if (v.kind === 'bus') { v.si = (v.si + 1) % v.stops.length; to = v.stops[v.si]; }
  else { let tries = 0; do to = carDest(v); while (to === v.node && tries++ < 8); }
  if (to === v.node) { v.pause = 1; return; }
  const from = v.node; v.node = to;
  driveTo(v, from, to, { kerb: true, aware: true }, () => { v.pause = v.kind === 'bus' ? 3.2 : v.kind === 'taxi' ? 2 + Math.random() * 4 : 4 + Math.random() * 16; });
  if (!v.route) v.pause = 1;
}
function setAmbient(nCars, nPeds) {
  destLists();
  while (CARS.length > nCars) CARS.pop();
  while (CARS.length < nCars) {
    const nb = CARS.filter(c => c.kind === 'bus').length, r = Math.random();
    const kind = nb < Math.min(W.bus.length * 2, Math.ceil(nCars / 14)) ? 'bus' : r < 0.66 ? 'car' : r < 0.78 ? 'taxi' : r < 0.89 ? 'pickup' : 'lorryA';
    const v = mkVeh(kind, kind === 'bus' ? ['#d8463a', '#4f7fb8', '#5aa335'][nb % 3] : kind === 'taxi' ? '#f8c838' : pick(CAR_COLS), false);
    v.vmax = kind === 'bus' ? 112 : kind === 'lorryA' ? 126 : 128 + Math.random() * 50; v.pause = 0;
    // start part-way along a road, already going somewhere
    let ln;
    if (kind === 'bus') { v.stops = W.bus[nb % W.bus.length]; v.si = (Math.random() * v.stops.length) | 0; const nd = W.nodes[v.stops[v.si]]; ln = W.lanes.find(l => l && l.to === nd.id); }
    else { do ln = W.lanes[1 + ((Math.random() * (W.lanes.length - 1)) | 0)]; while (!ln || (Math.random() < 0.75 && !W.edges[ln.e].city)); }
    const k = (Math.random() * (ln.pts.length - 1)) | 0, a = ln.pts[k], b = ln.pts[k + 1], t = Math.random();
    v.x = a.x + (b.x - a.x) * t; v.y = a.y + (b.y - a.y) * t; v.a = v.ta = Math.atan2(b.y - a.y, b.x - a.x); v.lane = ln.id; v.node = ln.to;
    let to = v.node, tries = 0;
    if (kind === 'bus') { v.si = (v.si + 1) % v.stops.length; to = v.stops[v.si]; } else do to = carDest(v); while (to === v.node && tries++ < 8);
    v.node = to;
    const path = roadPath(ln.to, to, 1), pts = ln.pts.slice(k + 1).concat(roadPts(path, ln, true));
    vehRoute(v, pts, () => { v.pause = 2 + Math.random() * 6; }, { to, kerb: true, tail: [], aware: true });
    CARS.push(v);
  }
  while (PEDS.length > nPeds) PEDS.pop();
  const heads = PRODUCTS.map(p => p.id);
  while (PEDS.length < nPeds) {
    const b = pick(W.blocks);
    PEDS.push({ b, i: 1, s: Math.random() * b.per, dir: Math.random() < 0.5 ? 1 : -1, spd: 20 + Math.random() * 16, bob: Math.random() * 9, pause: 0, x: b.pts[0].x, y: b.pts[0].y, face: 0, moving: true, head: pick(heads), col: pick(CAR_COLS), id: 5000 + PEDS.length });
  }
}
;(window.__stage = window.__stage || []).push('traffic.js loaded');
