// Minifolk Market Run — things that happen in town. A parade, a protest or a dug-up street shuts a road for a while
// and everyone has to find another way; a set of lights fails and its junction becomes a four-way stop; a lorry breaks
// down. Other days are good news: a heatwave, soup weather, or market day in one of the far towns.
// Nothing here is saved: an event that was going on when the game was closed is simply over.
'use strict';

const EVK = {
  parade: { name: 'Parade', icon: 'drum', road: true, dur: [75, 95], w: 3, text: e => `A parade is marching down ${e.road}. The road is closed.` },
  protest: { name: 'Protest', icon: 'placard', road: true, dur: [70, 100], w: 3, text: e => `Protesters have filled ${e.road}. "${e.chant}"` },
  works: { name: 'Roadworks', icon: 'cone', road: true, dur: [90, 130], w: 3, text: e => `They are digging up ${e.road}. It is closed.` },
  lights: { name: 'Lights out', icon: 'lights', road: true, dur: [80, 120], w: 3, text: e => `The traffic lights on ${e.road} have failed. Everyone is taking turns.` },
  breakdown: { name: 'Breakdown', icon: 'spanner', road: true, dur: [55, 80], w: 2, text: e => `A lorry has broken down on ${e.road}. Traffic is crawling past.` },
  heat: { name: 'Heatwave', icon: 'sun', dur: [100, 140], w: 2, text: () => 'A heatwave! Everyone wants fruit: it sells for 40% more.' },
  cold: { name: 'Soup weather', icon: 'pot', dur: [100, 140], w: 2, text: () => 'A chilly spell. Vegetables sell for 40% more.' },
  market: { name: 'Market day', icon: 'bunting', dur: [120, 160], w: 2, text: e => `Market day in ${e.road}! Every case delivered there pays double.` },
};
const CHANTS = ['More peas, please!', 'Lettuce be heard!', 'Beet the system!', 'Give peas a chance!', 'Turnip the volume!', 'Kale to the chief!', 'We want s\'more squash!', 'Romaine calm!'];

function resetEvents() {
  RT.events = [];
  if (!W.ready) return;
  let dirty = false;
  for (const e of W.edges) if (e.closed || e.slow !== 1) { e.closed = 0; e.slow = 1; dirty = true; }
  for (const n of W.nodes) { n.hold = 0; if (n.fail || n.closed) { n.fail = 0; n.closed = 0; dirty = true; } }
  if (dirty) closeRoads();
}
const eventOn = k => RT.events.find(e => e.k === k);
// how much more a case pays because of what is going on
function eventPayMult(p, c) {
  let m = holPay(p); const sp = spiritMult();
  for (const e of RT.events) {
    if (e.k === 'heat' && PROD[p].cat === 'fruit') m *= 1 + 0.4 * sp;
    else if (e.k === 'cold' && PROD[p].cat === 'veg') m *= 1 + 0.4 * sp;
    else if (e.k === 'market' && c.town === e.town) m *= 1 + 1 * sp;
  }
  return m;
}
// the stretches of road your drivers are likely to use, so that what happens matters
function busyEdges() {
  const from = W.gateN[S.stage], seen = new Map();
  for (const id in S.cust) {
    const cs = S.cust[id], c = W.cust[id]; if (!cs.signed || !c || c.town) continue;
    const hops = roadPath(from, c.node, 0).hops;
    for (let i = 2; i < hops.length - 1; i++) seen.set(hops[i].e, (seen.get(hops[i].e) || 0) + 1);
  }
  return seen;
}
const eventEdgeOk = e => e.city && (e.cls === 'ave' || e.cls === 'st') && !e.closed && e.slow === 1 && e.len > T * 3
  && ![W.gateW, W.gateE].concat(W.gateN).some(g => g === e.a || g === e.b) && e.name !== 'Depot Row';
function pickEdge() {
  const busy = busyEdges(), pool = [];
  for (const [id, n] of busy) { const e = W.edges[id]; if (eventEdgeOk(e)) for (let k = 0; k < Math.min(n, 4); k++) pool.push(e); }
  for (let tries = 0; tries < 24; tries++) {
    const e = pool.length && Math.random() < 0.8 ? pick(pool) : W.edges[(Math.random() * W.edges.length) | 0];
    if (!eventEdgeOk(e)) continue;
    // there has to be another way round
    e.closed++; closeRoads(); const ok = roadPath(e.a, e.b, 1).cost < 3000 && roadPath(e.b, e.a, 1).cost < 3000; e.closed--; closeRoads();
    if (ok) return e;
  }
  return null;
}
// the line a parade walks: this stretch and whatever carries straight on from each end of it
function paradeChain(e0) {
  const chain = [{ e: e0, dir: 0 }];
  const grow = (front) => {
    for (let k = 0; k < 3; k++) {
      const end = front ? chain[0] : chain[chain.length - 1], node = W.nodes[front ? (end.dir ? end.e.b : end.e.a) : (end.dir ? end.e.a : end.e.b)];
      if (node.ring || node.island) return;
      const pe = end.e.pts, pa = front ? (end.dir ? pe[pe.length - 2] : pe[1]) : (end.dir ? pe[1] : pe[pe.length - 2]), ang = Math.atan2(node.y - pa.y, node.x - pa.x);
      let best = null, bd = 0.5;
      for (const ad of node.adj) { const e = W.edges[ad.e]; if (e === end.e || !eventEdgeOk(e) || chain.some(c => c.e === e)) continue; const q = ad.dir ? e.pts[e.pts.length - 2] : e.pts[1], d = angGap(Math.atan2(q.y - node.y, q.x - node.x), ang); if (d < bd) { bd = d; best = { e, dir: front ? (ad.dir ? 0 : 1) : ad.dir }; } }
      if (!best) return;
      if (front) chain.unshift(best); else chain.push(best);
    }
  };
  grow(false); grow(true);
  const pts = [];
  for (const c of chain) { const p = c.dir ? c.e.pts.slice().reverse() : c.e.pts; for (let i = pts.length ? 1 : 0; i < p.length; i++) pts.push(p[i]); }
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return { edges: chain.map(c => c.e), pts, cum, len: cum[cum.length - 1] };
}
function pathAt(path, s) {
  s = clamp(s, 0, path.len); let i = 1; while (i < path.cum.length - 1 && path.cum[i] < s) i++;
  const a = path.pts[i - 1], b = path.pts[i], t = (s - path.cum[i - 1]) / ((path.cum[i] - path.cum[i - 1]) || 1);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: Math.atan2(b.y - a.y, b.x - a.x) };
}
function startEvent(kind) {
  const roadOn = RT.events.some(e => EVK[e.k].road), bonusOn = RT.events.some(e => !EVK[e.k].road);
  const towns = Object.keys(S.towns).filter(t => S.towns[t].open && W.towns[t]);
  let kinds = Object.keys(EVK).filter(k => (EVK[k].road ? !roadOn : !bonusOn) && (k !== 'market' || towns.length) && (k !== 'cold' || !eventOn('heat')));
  if (kind) kinds = kinds.filter(k => k === kind);
  if (!kinds.length) return null;
  // whatever has been seen least is a little more likely
  const bag = []; for (const k of kinds) for (let n = 0; n < EVK[k].w * (S.sights[k] ? 1 : 3); n++) bag.push(k);
  const k = pick(bag), def = EVK[k], ev = { k, id: (RT.evId = (RT.evId || 0) + 1), t0: S.t, t1: S.t + rand(def.dur[0], def.dur[1]), edges: [], node: -1, x: 0, y: 0, road: '', seed: (Math.random() * 1e6) | 0 };
  if (def.road) {
    if (k === 'lights') {
      const busy = busyEdges(), sigs = W.nodes.filter(n => n.ctl === 'signal' && !n.fail), hot = sigs.filter(n => n.adj.some(a => busy.has(a.e)));
      const n = pick(hot.length ? hot : sigs); if (!n) return null;
      n.fail = 1; ev.node = n.id; ev.x = n.x; ev.y = n.y;
      const names = [...new Set(n.adj.map(a => W.edges[a.e].name))]; ev.road = names.slice(0, 2).join(' and ');
    } else {
      const e = pickEdge(); if (!e) return null;
      ev.road = e.name;
      if (k === 'parade') { ev.path = paradeChain(e); ev.edges = ev.path.edges.map(x => x.id); ev.t1 = S.t + clamp(ev.path.len / 34 + 26, 60, 120); }
      else { ev.edges = [e.id]; const cum = [0]; for (let i = 1; i < e.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(e.pts[i].x - e.pts[i - 1].x, e.pts[i].y - e.pts[i - 1].y)); ev.path = { edges: [e], pts: e.pts, cum, len: e.len }; }
      const mid = pathAt(ev.path, ev.path.len / 2); ev.x = mid.x; ev.y = mid.y; ev.a = mid.a;
      if (k === 'protest') ev.chant = pick(CHANTS);
      for (const id of ev.edges) { if (k === 'breakdown') W.edges[id].slow = 3.5; else W.edges[id].closed++; }
    }
    closeRoads();
  } else if (k === 'market') { ev.town = pick(towns); ev.road = TOWN[ev.town].name; ev.x = W.towns[ev.town].x; ev.y = W.towns[ev.town].y; }
  else { ev.x = W.square.x; ev.y = W.square.y; }
  ev.text = def.text(ev);
  RT.events.push(ev);
  S.sights[k] = (S.sights[k] || 0) + 1; S.stats.events = (S.stats.events || 0) + 1;
  EV.push({ t: 'event', ev });
  return ev;
}
function endEvent(ev) {
  const i = RT.events.indexOf(ev); if (i < 0) return;
  RT.events.splice(i, 1);
  for (const id of ev.edges) { const e = W.edges[id]; if (ev.k === 'breakdown') e.slow = 1; else e.closed = Math.max(0, e.closed - 1); }
  if (ev.node >= 0) W.nodes[ev.node].fail = 0;
  if (ev.cross) for (const c of ev.cross) W.nodes[c.n].hold = 0;
  if (EVK[ev.k].road) closeRoads();
  EV.push({ t: 'eventend', ev });
}
// how far down its road the front of a parade has got
const PARADE_LEN = 440;
function paradeHead(ev) { return clamp((S.t - ev.t0 - 3) / (ev.t1 - ev.t0 - 6), 0, 1) * (ev.path.len + PARADE_LEN); }
function updateEvents(dt) {
  for (let i = RT.events.length - 1; i >= 0; i--) if (S.t >= RT.events[i].t1) endEvent(RT.events[i]);
  // side streets wait while a parade goes by, like a level crossing
  for (const ev of RT.events) if (ev.k === 'parade' && ev.path) {
    const P = ev.path;
    if (!ev.cross) { ev.cross = []; const seen = new Set(); for (const e of P.edges) for (const id of [e.a, e.b]) { if (seen.has(id)) continue; seen.add(id); const n = W.nodes[id]; let bi = 0, bd = 1e9; P.pts.forEach((p, i) => { const d = Math.hypot(p.x - n.x, p.y - n.y); if (d < bd) { bd = d; bi = i; } }); ev.cross.push({ n: id, s: P.cum[bi] }); } }
    const s0 = paradeHead(ev);
    for (const c of ev.cross) W.nodes[c.n].hold = c.s < s0 + 90 && c.s > s0 - PARADE_LEN - 60 ? 1 : 0;
  }
  if (S.level < 3) return;                // the first few levels are quiet
  S.evT -= dt;
  if (S.evT <= 0) { S.evT = startEvent() ? rand(150, 260) : 40; }
}
;(window.__stage = window.__stage || []).push('events.js loaded');
