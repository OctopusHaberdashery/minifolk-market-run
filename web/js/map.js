// Minifolk Market Run — the map. Marigold, the farms along the roads out of it and five far towns are laid out here
// from a fixed seed, so the world is the same every time and nothing about it needs saving.
//
// Nothing is square any more. A town is drawn on a lattice of streets, and the lattice is then bent: every street is a
// curve, blocks are lopsided, a boulevard cuts across the corners and a river runs down one column. Country roads are
// lines with rounded corners. Everything ends up as one road graph: junctions (nodes), stretches of road between them
// (edges), and for each direction of each edge a lane to drive along.
'use strict';

const MW = 256, MH = 192, SEA_Y = 180;
const GT = { GRASS: 0, ROAD: 1, WALK: 2, WATER: 3, FIELD: 4, LOT: 5, PLAZA: 6, SAND: 7, WOOD: 8, PARK: 9, ROCK: 10, BRIDGE: 11, YARD: 12 };
const W = { tiles: null, occ: null, nodes: [], edges: [], lanes: [null], objs: [], buckets: new Map(), farms: {}, cust: {}, blocks: [], cells: [], labels: [], fields: [], lights: [], lakes: [], rounds: [], river: [], addr: [], towns: {}, ver: 1, ready: false };
const tidx = (x, y) => y * MW + x;
const tileAt = (x, y) => (x >= 0 && y >= 0 && x < MW && y < MH) ? W.tiles[y * MW + x] : GT.GRASS;
const BUCKET = 16;
// how wide each kind of road is (half its width, in tiles), how fast it is, and how much say it has at a junction
const ROADS = {
  hw: { hw: 1.1, spd: 1.5, rank: 3 }, ave: { hw: 1.1, spd: 1.15, rank: 2 }, st: { hw: 0.96, spd: 1, rank: 1 }, rd: { hw: 0.92, spd: 1.3, rank: 1 },
  lane: { hw: 0.7, spd: 0.7, rank: 0 }, ring: { hw: 0.82, spd: 0.8, rank: 4 },
};

function addObj(x, y, o) {
  const ob = { x, y, o };
  W.objs.push(ob);
  const k = Math.floor(x / T / BUCKET) + ',' + Math.floor(y / T / BUCKET);
  let b = W.buckets.get(k); if (!b) W.buckets.set(k, b = []);
  b.push(ob);
  return ob;
}

// ---------------------------------------------------------------- lines and curves (tile coordinates)
const smooth01 = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
function densify(pts, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / step)); for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
  return out;
}
// a line through the given corners, each corner rounded off
function fillet(pts, r) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1], d1 = Math.hypot(b[0] - a[0], b[1] - a[1]), d2 = Math.hypot(c[0] - b[0], c[1] - b[1]), rr = Math.min(r, d1 * 0.45, d2 * 0.45);
    const p = [b[0] + (a[0] - b[0]) / d1 * rr, b[1] + (a[1] - b[1]) / d1 * rr], q = [b[0] + (c[0] - b[0]) / d2 * rr, b[1] + (c[1] - b[1]) / d2 * rr];
    for (let k = 0; k <= 6; k++) { const t = k / 6, u = 1 - t; out.push([u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1]]); }
  }
  out.push(pts[pts.length - 1]);
  return densify(out, 1.6);
}
function cumLen(pts) { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return c; }
// the point of a line nearest to (x, y), and how far along the line it is
function nearestOn(pts, cum, x, y) {
  let best = null, bd = 1e18;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-9, t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l2, 0, 1);
    const px = a[0] + dx * t, py = a[1] + dy * t, d = (px - x) * (px - x) + (py - y) * (py - y);
    if (d < bd) { bd = d; best = { s: cum[i - 1] + Math.sqrt(l2) * t, x: px, y: py }; }
  }
  return best;
}
function sliceLine(pts, cum, s0, s1) {
  const at = s => { let i = 1; while (i < pts.length - 1 && cum[i] < s) i++; const a = pts[i - 1], b = pts[i], t = clamp((s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1e-9), 0, 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  const out = [at(s0)];
  for (let i = 0; i < pts.length; i++) if (cum[i] > s0 + 0.05 && cum[i] < s1 - 0.05) out.push(pts[i]);
  out.push(at(s1));
  return out;
}
function inPoly(poly, x, y) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }

// ---------------------------------------------------------------- Marigold's street plan
// One letter a block: h houses, m shops and flats, d downtown, o old town (cut up by lanes), c a close with a dead end,
// p park, q the town square, P the long green opposite the depot, L the depot's lot, T one tall block, r the river.
const CITY = {
  us: [52, 64, 76, 86, 96, 106, 116, 126, 132, 142, 152, 164, 176, 188],
  vs: [42, 52, 62, 74, 84, 94, 104, 114, 126],
  rows: ['..hhhmmrmoo..', '.hhmmddrdooh.', 'chmmddprddmhh', 'hhmddqdrddmhc', 'hmmdPPdrdmmh.', '.mLLLLmrmmhh.', '..LLLLTrmhh..', '......Trmh...'],
  aveU: [76, 116, 152], aveV: [62, 84],
  nameU: ['Barrow Lane', 'Cobble Street', 'Depot Avenue', 'Thimble Street', 'Larkspur Street', 'Bellflower Street', 'Marigold Avenue', 'West Embankment', 'East Embankment', 'Tanner Street', 'Orchard Avenue', 'Quince Street', 'Hollyhock Lane', 'Sunrise Road'],
  nameV: ['Northgate', 'Clover Street', 'Canal Avenue', 'Honeysuckle Street', 'Main Street', 'Depot Row', 'Foxglove Street', 'Southgate', 'Meadow End'],
  bridges: [2, 4, 6],
  diag: [{ name: 'Marigold Way', cells: [[2, 0], [3, 1], [4, 2]] }, { name: 'Harbour Road', cells: [[9, 4], [10, 5]] }],
  round: [116, 84],
};
// the bend in the plan. Round the depot it is left alone, so the lot stays square to its fences.
let BEND = 1, BPH = 0;
function cityP(u, v) {
  const dxr = Math.max(72 - u, 0, u - 120), dyr = Math.max(90 - v, 0, v - 118), w = smooth01(Math.hypot(dxr, dyr) / 20) * BEND;
  const rx = u - 124, ry = v - 80, r = Math.hypot(rx, ry), a = 0.1 * smooth01((r - 12) / 64);
  const dx = 2.8 * Math.sin((v - 30) / 27 + BPH) + 1.8 * Math.sin((v + u) / 31 + 1 + BPH * 2) - ry * a;
  const dy = 2.4 * Math.sin((u - 40) / 24 + 0.8 - BPH) + 1.5 * Math.sin((u - v) / 37 + BPH) + rx * a;
  return [u + dx * w, v + dy * w];
}
// The cities a company can be run from. The second is reached by sea once the first is won: the same country, seen
// from its harbour city, with a plan, a coast and street names of its own.
const MAPS = [
  { name: 'Marigold', seed: 20261218, bend: 1, ph: 0, quay: 'Marigold Quay', yard: 'Marigold Goods' },
  { name: 'Clementine Bay', seed: 20270314, bend: -1.3, ph: 1.8, bay: true, quay: 'Clementine Quay', yard: 'Bay Street Goods',
    names: [['Marigold', 'Clementine'], ['Port Pomelo', 'Port Quince'], ['Pomelo', 'Quince'], ['Plumstead', 'Damsonbury'], ['Plum ', 'Damson '], ['Fennel Peak', 'Sorrel Peak'], ['Walnut Wood', 'Hazel Wood'], ['Saffron', 'Paprika']],
    rows: ['.oohhmmrddmh.', 'hhmoodprmmhhc', '.hmmddqrdoomh', 'chhmmddrdmmhh', 'hmmdPPdrdmmh.', '.mLLLLmrmmhh.', '..LLLLTrmhh..', '......Trmh...'],
    bridges: [1, 4, 7], diag: [{ name: 'Lantern Hill', cells: [[10, 2], [11, 3]] }, { name: 'Harbour Road', cells: [[9, 4], [10, 5]] }],
    nameU: ['Gull Lane', 'Ropewalk', 'Depot Avenue', 'Capstan Street', 'Sailmaker Street', 'Pilot Street', 'Clementine Avenue', 'West Quay', 'East Quay', 'Chandler Street', 'Lighthouse Avenue', 'Mizzen Street', 'Anchor Lane', 'Daybreak Road'],
    nameV: ['Hilltop', 'Terrace Street', 'Signal Street', 'Halyard Street', 'Bay Street', 'Depot Row', 'Fishmarket Street', 'Seagate', 'Tide End'] },
];

// ---------------------------------------------------------------- building the world
// the second city has its own names for the far towns and the people in them
function applyMapNames(MP) {
  for (const list of [TOWNS, CUSTOMERS, LINES]) for (const x of list) for (const k of ['name', 'from']) {
    if (x[k] == null) continue; const k0 = k + '0'; if (x[k0] == null) x[k0] = x[k];
    let s = x[k0]; for (const [a, b] of MP.names || []) s = s.split(a).join(b); x[k] = s;
  }
}
function genWorld(mapId) {
  const MP = MAPS[mapId || 0]; BEND = MP.bend; BPH = MP.ph; applyMapNames(MP);
  Object.assign(W, { nodes: [], edges: [], lanes: [null], objs: [], buckets: new Map(), farms: {}, cust: {}, blocks: [], cells: [], labels: [], fields: [], lights: [], lakes: [], rounds: [], river: [], addr: [], towns: {}, ver: 1, ready: false, map: mapId || 0, term: {}, gates: [], rail: null, sea: {}, ferry: null, lift: null, square: null, painted: false, hill: null });
  _conn.clear(); _pathCache.clear(); if (typeof DEST !== 'undefined') DEST.city = null;
  const CFG = Object.assign({}, CITY, MP.rows ? { rows: MP.rows, bridges: MP.bridges, diag: MP.diag, nameU: MP.nameU, nameV: MP.nameV } : null);
  const tl = W.tiles = new Uint8Array(MW * MH), occ = W.occ = new Uint8Array(MW * MH), R = mulberry(MP.seed);
  const set = (x, y, t) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < MW && y < MH) tl[tidx(x, y)] = t; };
  const mark = (x, y, v) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < MW && y < MH) occ[tidx(x, y)] = v || 1; };
  const fill = (x0, y0, w, h, t) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { set(x, y, t); mark(x, y, 2); } };
  const SEGS = [];
  const addSeg = (pts, cls, name, o) => { const cum = cumLen(pts), sg = Object.assign({ pts, cum, len: cum[cum.length - 1], cls, name: name || '', cuts: [] }, o || {}); SEGS.push(sg); return sg; };
  // a place to stop, or for another road to join, somewhere along a stretch of road
  const cut = (sg, x, y, got) => { const n = nearestOn(sg.pts, sg.cum, x, y); sg.cuts.push({ s: n.s, got }); return [n.x, n.y]; };
  // a junction: another road starts from exactly this point of the stretch, so it gets a node of its own just there
  const join = (sg, x, y) => { const n = nearestOn(sg.pts, sg.cum, x, y); sg.cuts.push({ s: n.s, pos: [n.x, n.y] }); return [n.x, n.y]; };
  // where two stretches cross
  const crossing = (a, b, x, y) => { let p = [x, y]; for (let k = 0; k < 12; k++) { const n = nearestOn(a.pts, a.cum, p[0], p[1]), m = nearestOn(b.pts, b.cum, n.x, n.y); p = [m.x, m.y]; } const n = nearestOn(a.pts, a.cum, p[0], p[1]), m = nearestOn(b.pts, b.cum, p[0], p[1]); a.cuts.push({ s: n.s, pos: p }); b.cuts.push({ s: m.s, pos: p }); return p; };
  const namer = mulberry(77), pickName = arr => arr[(namer() * arr.length) | 0];

  // ---- the lie of the land
  const dune = (x, y) => (x - 218) * (x - 218) / 1700 + (y - 164) * (y - 164) / 620 + (vnoise(x / 7, y / 7, 31) - 0.5) * 0.5;
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    let t = GT.GRASS;
    const n = vnoise(x / 9, y / 9, 3) * 0.6 + vnoise(x / 3.5, y / 3.5, 7) * 0.4, nw = smooth01((95 - x) / 60) * smooth01((80 - y) / 50);
    if (n > 0.6 - nw * 0.2) t = GT.WOOD;
    if (y < 9 + vnoise(x / 8, 1.5, 5) * 11 - smooth01(1 - Math.abs(x - 160) / 40) * 5) t = GT.ROCK;
    if (dune(x, y) < 1) t = GT.SAND;
    if (y >= SEA_Y) t = GT.WATER; else if (y >= SEA_Y - 3) t = GT.SAND;
    if (MP.bay) { const b = (x - 170) * (x - 170) / 1156 + (y - 178) * (y - 178) / 560 + (vnoise(x / 6, y / 6, 9) - 0.5) * 0.3; if (b < 1) t = GT.WATER; else if (b < 1.2 && t !== GT.WATER) t = GT.SAND; }
    tl[tidx(x, y)] = t;
  }

  // ---- a town on a bent lattice
  function lattice(cfg) {
    const us = cfg.us, vs = cfg.vs, NI = us.length - 1, NJ = vs.length - 1, P = cfg.P, LS = {}, blocks = [];
    const kind = (i, j) => (i < 0 || j < 0 || i >= NI || j >= NJ) ? '.' : cfg.rows[j][i];
    const grp = (i, j) => { const k = kind(i, j); return k === '.' ? '' : 'LPTr'.includes(k) ? k : i + ':' + j; };
    const line = (u0, v0, u1, v1) => { const n = Math.max(2, Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 1.3)), a = []; for (let k = 0; k <= n; k++) a.push(P(u0 + (u1 - u0) * k / n, v0 + (v1 - v0) * k / n)); return a; };
    const isAve = (dir, idx) => (dir === 'h' ? cfg.aveV || [] : cfg.aveU || []).includes(dir === 'h' ? vs[idx] : us[idx]);
    for (let j = 0; j <= NJ; j++) for (let i = 0; i < NI; i++) {                   // streets running across
      const a = kind(i, j - 1), b = kind(i, j), ga = grp(i, j - 1), gb = grp(i, j);
      const river = a === 'r' || b === 'r';
      if (river ? !(a === 'r' && b === 'r' && (cfg.bridges || []).includes(j)) : (ga === gb || (a === 'L' && b === '.'))) continue;
      LS['h:' + i + ':' + j] = addSeg(line(us[i], vs[j], us[i + 1], vs[j]), isAve('h', j) ? 'ave' : 'st', (cfg.nameV || [])[j], { lat: cfg, bridge: river, u0: us[i], v0: vs[j], u1: us[i + 1], v1: vs[j] });
    }
    for (let i = 0; i <= NI; i++) for (let j = 0; j < NJ; j++) {                   // and up and down
      const ga = grp(i - 1, j), gb = grp(i, j); if (ga === gb) continue;
      LS['v:' + i + ':' + j] = addSeg(line(us[i], vs[j], us[i], vs[j + 1]), isAve('v', i) ? 'ave' : 'st', (cfg.nameU || [])[i], { lat: cfg, u0: us[i], v0: vs[j], u1: us[i], v1: vs[j + 1] });
    }
    const split = {};
    for (const d of cfg.diag || []) for (const [i, j] of d.cells) { split[i + ':' + j] = 1; addSeg(line(us[i], vs[j], us[i + 1], vs[j + 1]), 'ave', d.name, { lat: cfg }); }
    // a stop on the street along the bottom of a block, in front of (u, v1)
    const frontCut = (sg, u, v, got) => cut(sg, ...P(u, v), got);
    const quad = (u0, v0, u1, v1) => line(u0, v0, u1, v0).concat(line(u1, v0, u1, v1), line(u1, v1, u0, v1), line(u0, v1, u0, v0));
    const ground = (poly, k) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of poly) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); } W.cells.push({ poly, kind: k, x0, y0, x1, y1 }); for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) if (inPoly(poly, x + 0.5, y + 0.5)) mark(x, y, 2); };
    const loop = (u0, v0, u1, v1, m) => { const a = line(u0 + m, v0 + m, u1 - m, v0 + m).concat(line(u1 - m, v0 + m, u1 - m, v1 - m), line(u1 - m, v1 - m, u0 + m, v1 - m), line(u0 + m, v1 - m, u0 + m, v0 + m)).map(p => ({ x: p[0] * T, y: p[1] * T })); const cum = [0]; for (let i = 1; i < a.length; i++) cum.push(cum[i - 1] + Math.hypot(a[i].x - a[i - 1].x, a[i].y - a[i - 1].y)); W.blocks.push({ pts: a, cum, per: cum[cum.length - 1], town: cfg.town || null }); };
    const block = (u0, v0, u1, v1, zone, front, o) => blocks.push(Object.assign({ u0, v0, u1, v1, zone, front, fw: u1 - u0 - 4, custs: [] }, o || {}));
    const tree = (u, v, k) => { const p = P(u, v); addObj(p[0] * T, p[1] * T, { k: k || (cfg.tree || 'tree'), v: (R() * 4) | 0 }); };

    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) {
      const k = kind(i, j), u0 = us[i], v0 = vs[j], u1 = us[i + 1], v1 = vs[j + 1], bot = LS['h:' + i + ':' + (j + 1)];
      if (k === '.' || k === 'r' || k === 'L') continue;
      if (k === 'P') { if (kind(i - 1, j) === 'P') continue; const ue = us[i + 2]; ground(quad(u0, v0, ue, v1), 'park'); loop(u0, v0, ue, v1, 1.5); block(u0, v0 + 4.4, ue, v1, 'mid', [bot, LS['h:' + (i + 1) + ':' + (j + 1)]], { rows: 1, green: [u0, v0, ue, v0 + 5.4] }); continue; }
      if (k === 'T') { if (kind(i, j - 1) === 'T') continue; const ve = vs[j + 2]; ground(quad(u0, v0, u1, ve), 'plaza'); loop(u0, v0, u1, ve, 1.5); block(u0, v0, u1, ve, 'mid', [LS['h:' + i + ':' + (j + 2)]]); continue; }
      ground(quad(u0, v0, u1, v1), k === 'p' || k === 'h' || k === 'c' ? 'park' : 'plaza');
      if (k === 'p') {                                                                 // the park: a pond, paths, trees and benches
        loop(u0, v0, u1, v1, 1.5);
        const c = P((u0 + u1) / 2, (v0 + v1) / 2); W.lakes.push({ x: c[0] + 0.4, y: c[1] - 0.2, rx: 2.1, ry: 1.4, pond: true }); W.paths.push(line(u0 + 1.6, v0 + 1.6, u1 - 1.6, v1 - 1.6), line(u1 - 1.6, v0 + 1.6, u0 + 1.6, v1 - 1.6));
        for (let n = 0; n < 16; n++) { const u = u0 + 1.8 + R() * (u1 - u0 - 3.6), v = v0 + 1.9 + R() * (v1 - v0 - 3.4); if (Math.hypot(u - (u0 + u1) / 2, (v - (v0 + v1) / 2) * 1.4) > 3.2) tree(u, v, R() < 0.75 ? null : 'bush'); }
        for (const [du, dv] of [[2.4, 2.2], [-2.4, 2.4], [0, -2.9]]) { const p = P((u0 + u1) / 2 + du, (v0 + v1) / 2 + dv); addObj(p[0] * T, p[1] * T, { k: 'bench' }); }
        const bs = P(u0 + 2.6, v1 - 2.4); addObj(bs[0] * T, bs[1] * T, { k: 'bandstand' });
        continue;
      }
      if (k === 'q') {                                                                 // the square: a fountain, a clock tower and market stalls
        loop(u0, v0, u1, v1, 1.5);
        const c = P((u0 + u1) / 2, (v0 + v1) / 2); addObj(c[0] * T, (c[1] + 0.6) * T, { k: 'fountain' }); W.square = { x: c[0] * T, y: c[1] * T };
        const ct = P(u0 + 2.6, v0 + 3.4); addObj(ct[0] * T, ct[1] * T, { k: 'clocktower' }); W.lights.push({ x: ct[0] * T, y: (ct[1] - 2) * T, r: 40 });
        for (let n = 0; n < 4; n++) { const p = P(u1 - 2.4 - (n % 2) * 2.2, v0 + 2.6 + ((n / 2) | 0) * 4.6); addObj(p[0] * T, p[1] * T, { k: 'stall', v: n }); }
        for (const [du, dv] of [[1.8, 1.9], [-1.8, 1.9], [1.8, -1.6], [-1.8, -1.6]]) tree((u0 + u1) / 2 + du * 2, (v0 + v1) / 2 + dv * 1.9);
        for (const [du, dv] of [[-1.6, 2.6], [1.6, 2.6]]) { const p = P((u0 + u1) / 2 + du, (v0 + v1) / 2 + dv); addObj(p[0] * T, p[1] * T, { k: 'bench' }); }
        continue;
      }
      if (split[i + ':' + j]) {                                                        // a boulevard cuts this one corner to corner
        const m = line(u0, v0, u1, v1).map(p => ({ x: p[0] * T, y: p[1] * T }));
        block(u0, v0 + (v1 - v0) * 0.52, u0 + (u1 - u0) * 0.66, v1, k === 'h' ? 'house' : k === 'd' ? 'down' : 'mid', [bot], { rows: 1, fw: (u1 - u0) * 0.42 - 2, pad: [2, 0.4] });
        block(u0 + (u1 - u0) * 0.4, v0, u1, v0 + (v1 - v0) * 0.56, k === 'h' ? 'house' : 'mid', null, { rows: 1, fw: 0, pad: [1.2, 2], top: true });
        tree(u0 + 2.2, v0 + (v1 - v0) * 0.62 - 1.4); tree(u1 - 2.4, v1 - 2.2); tree(u1 - 2.2, v1 - 4.4, 'bush');
        continue;
      }
      if (k === 'o') {                                                                 // old town: a lane through the middle, one way or the other
        const across = (i + j) % 2 === 0, f = 0.42 + R() * 0.16;
        if (across) {
          const vm = v0 + (v1 - v0) * f, a = join(LS['v:' + i + ':' + j], ...P(u0, vm)), b = join(LS['v:' + (i + 1) + ':' + j], ...P(u1, vm));
          const ln = addSeg([a].concat(line(u0, vm, u1, vm).slice(1, -1), [b]), 'lane', pickName(['Thimble Row', 'Button Lane', 'Candle Row', 'Saddler\'s Lane']), { lat: cfg });
          loop(u0, v0, u1, vm, 1.3); loop(u0, vm, u1, v1, 1.3);
          block(u0, v0, u1, vm + 0.6, 'old', [ln], { rows: 1, pad: [2, 1.5] }); block(u0, vm - 0.4, u1, v1, 'old', [bot], { rows: 1 });
        } else {
          const um = u0 + (u1 - u0) * f, a = join(LS['h:' + i + ':' + j], ...P(um, v0)), b = join(bot, ...P(um, v1));
          addSeg([a].concat(line(um, v0, um, v1).slice(1, -1), [b]), 'lane', pickName(['Pudding Lane', 'Lantern Row', 'Weaver\'s Lane', 'Mill Passage']), { lat: cfg });
          loop(u0, v0, um, v1, 1.3); loop(um, v0, u1, v1, 1.3);
          block(u0, v0, um + 0.6, v1, 'old', [bot], { pad: [2, 1.5] }); block(um - 0.6, v0, u1, v1, 'old', [bot], { pad: [1.5, 2] });
        }
        continue;
      }
      if (k === 'c') {                                                                 // a close: a short dead end with houses round it
        const um = (u0 + u1) / 2, vt = v0 + (v1 - v0) * 0.42, a = join(bot, ...P(um, v1));
        const ln = addSeg([a].concat(line(um, v1, um, vt).slice(1)), 'lane', pickName(['Daisy Close', 'Teasel Close', 'Bramble Close']), { lat: cfg, deadEnd: true });
        loop(u0, v0, u1, v1, 1.5);
        block(u0, v0, u1, vt + 1.2, 'house', null, { rows: 1, fw: 0 }); block(u0, vt - 1, um + 1, v1, 'house', [bot], { rows: 1, pad: [2, 1.6], fw: 0 }); block(um - 1, vt - 1, u1, v1, 'house', [bot], { rows: 1, pad: [1.6, 2], fw: 0 });
        continue;
      }
      loop(u0, v0, u1, v1, 1.5);
      const rd = cfg.round, pl = rd && rd[0] === u0 && rd[1] === v1 ? 4 : 2, pr = rd && rd[0] === u1 && rd[1] === v1 ? 4 : 2;
      block(u0, v0, u1, v1, k === 'h' ? 'house' : k === 'd' ? 'down' : 'mid', [bot], { pad: [pl, pr], fw: u1 - u0 - pl - pr });
    }
    // somewhere to pull over on every stretch that has no stop of its own
    lattice.after.push(() => { for (const key in LS) { const sg = LS[key]; if (sg.len > 6.5 && !sg.cuts.some(c => c.s > sg.len * 0.3 && c.s < sg.len * 0.7)) { const m = nearestOn(sg.pts, sg.cum, ...P((sg.u0 + sg.u1) / 2, (sg.v0 + sg.v1) / 2)); sg.cuts.push({ s: m.s, got: n => W.addr.push(n) }); } } });
    return { LS, blocks, P, cfg };
  }
  lattice.after = [];
  W.paths = [];

  // ---- buildings along the rows of a block. A lot is 3 tiles deep; lots are 2 or 3 wide.
  const lightAt = (x, y, o) => { if (R() < 0.5) W.lights.push({ x, y, r: 26, o: o && o.g ? o : null }); };
  let growCfg = null;
  function building(P, u, lw, v, zone, low) {
    const p = P(u + lw / 2, v), q = P(u + lw / 2 + 0.5, v), sc = clamp(Math.hypot(q[0] - p[0], q[1] - p[1]) * 2, 0.8, 1.15);
    const x = p[0] * T, y = p[1] * T - 7, w = Math.round((lw * T * sc - 12) / 2) * 2, maxH = low ? 150 : 320;
    let o;
    if (zone === 'house') { o = { k: 'house', w: Math.min(w, 96), v: (R() * 1e6) | 0 }; if (R() < 0.55) addObj(x + (R() - 0.5) * w * 0.9, y - 70 - R() * 20, { k: R() < 0.5 ? 'bush' : 'tree', v: (R() * 4) | 0 }); }
    else if (zone === 'old') { o = { k: 'block', w, h: Math.round(70 + R() * 40), v: (R() * 1e6) | 0, t: R() < 0.6 ? 'shop' : 'flat' }; }
    else if (zone === 'mid') { const shop = R() < 0.5; o = { k: 'block', w, h: Math.round(shop ? 84 + R() * 20 : Math.min(maxH, 110 + R() * 90)), v: (R() * 1e6) | 0, t: shop ? 'shop' : 'flat' }; }
    else { const office = R() < 0.65; o = { k: 'block', w, h: Math.round(Math.min(maxH, office ? 170 + R() * 150 : 120 + R() * 80)), v: (R() * 1e6) | 0, t: office ? 'office' : 'flat' }; }
    if (growCfg && (low || zone === 'house') && hash2(Math.round(x), Math.round(y), 17) < growCfg.share) { o.g = 1 + Math.floor(hash2(Math.round(x), Math.round(y), 23) * growCfg.n); o.gt = growCfg.town; }
    addObj(x, y, o); lightAt(x, y - 40, o);
  }
  function fillRow(P, ua, ub, v, zone, low) {
    let u = ua;
    while (ub - u >= 1.9) { const left = ub - u, lw = left < 4.4 ? (left < 3.4 ? left : 2) : (zone === 'house' ? (R() < 0.7 ? 2 : 3) : (R() < 0.35 ? 2 : 3)); building(P, u, Math.min(lw, 3.4), v, zone, low); u += lw; }
  }
  function fillBlocks(L) {
    growCfg = L.cfg.town ? { share: 0.5, n: 3, town: L.cfg.town } : { share: 0.48, n: 8, town: '' };
    for (const b of L.blocks) {
      const P = L.P, pl = b.pad ? b.pad[0] : 2, pr = b.pad ? b.pad[1] : 2, ua = b.u0 + pl, ub = b.u1 - pr, vb = b.v1 - 2;
      // the front row, with whoever orders from you in it
      let u = ua; const cs = b.custs.slice();
      if (cs.length) {
        const used = cs.reduce((a, d) => a + CTYPES[d.type].w, 0), slack = Math.max(0, ub - ua - used), lead = cs.length === 1 ? Math.floor(R() * (slack + 0.99)) : 0;
        if (lead >= 1.9) fillRow(P, ua, ua + lead, vb, b.zone, false);
        u = ua + lead;
        for (const def of cs) {
          const lw = CTYPES[def.type].w, p = P(u + lw / 2, vb), x = p[0] * T, y = p[1] * T - 7;
          addObj(x, y, { k: 'cust', t: def.type, w: lw * T - 12, v: def.i * 131 + 7, id: def.id });
          const c = W.cust[def.id] = { id: def.id, def, x, y, w: lw, node: -1, town: def.town || null, h: CSTYLE[def.type].h };
          L.P && cut(b.front[b.front.length > 1 && u + lw / 2 > (b.u0 + b.u1) / 2 ? 1 : 0], ...P(u + lw / 2, b.v1), n => { c.node = n; });
          W.lights.push({ x, y: y - 30, r: 34 });
          u += lw;
        }
        if (ub - u >= 1.9) fillRow(P, u, ub, vb, b.zone, false);
      } else if (!b.top) fillRow(P, ua, ub, vb, b.zone, false);
      // the rows behind
      const rows = b.rows || 9;
      if (b.top) fillRow(P, ua, ub, b.v0 + 5, b.zone, true);
      else for (let v = vb - 3, n = 1; v >= b.v0 + 4.9 && n < rows; v -= 3, n++) fillRow(P, ua, ub, v, b.zone, true);
      if (b.green) { const [gu0, gv0, gu1, gv1] = b.green, rd = L.cfg.round; for (let n = 0; n < 22; n++) { const gu = gu0 + 1.8 + R() * (gu1 - gu0 - 3.6), gv = gv0 + 1.8 + R() * (gv1 - gv0 - 3), p = P(gu, gv); if (rd && Math.hypot(gu - rd[0], gv - rd[1]) < 4.4) continue; addObj(p[0] * T, p[1] * T, { k: R() < 0.72 ? (L.cfg.tree || 'tree') : 'bush', v: (R() * 4) | 0 }); } for (let n = 0; n < 3; n++) { const p = P(gu0 + 4 + n * (gu1 - gu0 - 8) / 2, gv1 - 0.9); addObj(p[0] * T, p[1] * T, { k: 'bench' }); } }
      if (R() < 0.5) { const p = P(b.u0 + 1.4 + R() * (b.u1 - b.u0 - 2.8), b.v1 - 1.05); addObj(p[0] * T, p[1] * T, { k: 'parked', v: (R() * 6) | 0 }); }
    }
  }
  // each customer takes the nearest block to `from` that still has room on its front row
  function assign(L, defs, from) {
    const open = L.blocks.filter(b => b.front && b.fw >= 2);
    for (const b of open) { const p = L.P((b.u0 + b.u1) / 2, b.v1); b.d = Math.abs(p[0] - from[0]) + Math.abs(p[1] - from[1]) * 1.15 + R() * 3; b.left = b.fw; }
    open.sort((a, b) => a.d - b.d);
    for (const def of defs) {
      const w = CTYPES[def.type].w;
      const b = open.find(q => !q.custs.length && q.left >= w) || open.filter(q => q.left >= w).sort((p, q) => p.left - q.left)[0];
      if (!b) { console.warn('no room for', def.id); continue; }
      b.custs.push(def); b.left -= w;
    }
  }

  // ---- Marigold
  CFG.P = cityP; CFG.town = null;
  const M = lattice(CFG);
  // the depot's gates: two on the avenues either side of the lot, and one on the street behind for each size of building
  cut(M.LS['v:2:6'], 76, LY0 + 17.5, n => { W.gateW = n; });
  cut(M.LS['v:6:6'], 116, LY0 + 17.5, n => { W.gateE = n; });
  W.gateN = [];
  STAGES.forEach((st, i) => { const gx = LX0 + GATE_N(i); cut(M.LS[gx < 106 ? 'h:4:5' : 'h:5:5'], gx, LY0 - 1, n => { W.gateN[i] = n; }); });
  assign(M, CUSTOMERS.filter(c => !c.town).slice().sort((a, b) => a.lvl - b.lvl || a.i - b.i), [LX0 + GATE_N(0), LY0 - 1]);
  fillBlocks(M);
  fill(LX0, LY0, LW, LH, GT.LOT);
  W.labels.push({ x: 122 * T, y: 80 * T, text: MP.name, town: null });

  // ---- the river: down its column of the plan, with a meander either end, and on to the sea
  {
    const top = cityP(129, 42), bot = cityP(129, 126), pts = [[139, -2], [138, 8], [135, 18], [136, 27], [top[0] + 1, top[1] - 5]];
    for (let v = 42; v <= 126; v += 3) pts.push(cityP(129, v));
    pts.push([bot[0] + 1, bot[1] + 6], [136, 142], [143, 150], [141, 160], [146, 170], [149, SEA_Y + 0.6]);
    // smooth it: a curve through all the points
    const sm = [];
    for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]; for (let k = 0; k < 5; k++) { const t = k / 5, t2 = t * t, t3 = t2 * t; sm.push([0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3), 0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3)]); } }
    sm.push(pts[pts.length - 1]);
    W.river = sm.map(p => ({ x: p[0] * T, y: p[1] * T }));
    for (const p of densify(sm, 0.5)) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 4 && p[1] + dy < SEA_Y - 3) { set(p[0] + dx, p[1] + dy, GT.WATER); mark(p[0] + dx, p[1] + dy, 3); }
  }
  W.lakes.push({ x: 36, y: 62, rx: 7.5, ry: 4.6 }, { x: 232, y: 44, rx: 9, ry: 5.5 }); if (!MP.bay) W.lakes.push({ x: 162, y: 152, rx: 5, ry: 3.2 });
  for (const l of W.lakes) if (!l.pond) { for (let y = Math.floor(l.y - l.ry - 1); y <= l.y + l.ry + 1; y++) for (let x = Math.floor(l.x - l.rx - 1); x <= l.x + l.rx + 1; x++) { const d = (x + 0.5 - l.x) * (x + 0.5 - l.x) / (l.rx * l.rx) + (y + 0.5 - l.y) * (y + 0.5 - l.y) / (l.ry * l.ry); if (d < 1.25) mark(x, y, 3); if (d < 0.9) set(x, y, GT.WATER); } for (let n = 0; n < 2; n++) addObj((l.x - l.rx * 0.4 + n * l.rx * 0.8) * T, (l.y + (n ? 0.8 : -0.6)) * T, { k: 'boat', v: n + (l.x | 0) }); }

  // ---- the far towns, each on a little bent lattice of its own
  function town(id, ox, oy, rot, bend, treeKind, gate) {
    const t = TOWN[id], cs = Math.cos(rot), sn = Math.sin(rot);
    const cfg = { us: [0, 13, 26], vs: [0, 10, 20], rows: ['mm', 'mm'], town: id, tree: treeKind, nameU: [t.name + ' West', 'High Street', t.name + ' East'], nameV: ['Back Lane', 'Market Street', 'Front Street'], aveV: [10],
      P: (u, v) => { const x = u - 13, y = v - 10 + bend * (x * x) / 169; return [ox + x * cs - y * sn, oy + x * sn + y * cs]; } };
    const L = lattice(cfg);
    assign(L, CUSTOMERS.filter(c => c.town === id).sort((a, b) => CTYPES[b.type].w - CTYPES[a.type].w), cfg.P(13, 10));
    fillBlocks(L);
    for (let k = 0; k < 2; k++) { for (let n = 0; n < 3; n++) { const p = cfg.P(3 + k * 13 + n * 3, 3.2); addObj(p[0] * T, p[1] * T, { k: treeKind, v: n }); } }
    // a ring of houses round the edge
    for (let n = 0; n < 7; n++) for (const v of [-2.2, 24.6]) { const p = cfg.P(1.5 + n * 3.8, v); if (p[1] > 3 && p[1] < SEA_Y - 5 && !occ[tidx(p[0] | 0, p[1] | 0)]) { fill((p[0] | 0) - 1, (p[1] | 0) - 2, 3, 3, GT.PARK); const o = { k: 'house', w: 84, v: (R() * 1e6) | 0, g: 1 + (n % 3), gt: id }; addObj(p[0] * T, p[1] * T, o); lightAt(p[0] * T, p[1] * T - 40, o); } }
    const c = cfg.P(13, 10); W.labels.push({ x: c[0] * T, y: c[1] * T, text: t.name, town: id });
    W.towns[id] = { x: c[0] * T, y: c[1] * T };
    return cfg.P(gate[0], gate[1]);
  }
  const gFennel = town('fennel', 160, 12, 0.05, -0.6, 'pine', [0, 10]);
  const gPomelo = town('pomelo', 100, 165, -0.03, 0.8, 'palm', [13, 0]);
  const gPlum = town('plum', 238, 84, 0.09, 0.5, 'tree', [0, 10]);
  const gWalnut = town('walnut', 26, 30, -0.14, -0.5, 'pine', [26, 10]);
  const gSaffron = town('saffron', 218, 163, 0.2, 0.7, 'palm', [13, 0]);

  // ---- the roads between them. Corners are rounded; where a farm stands the road runs straight.
  const cityNode = (u, v) => cityP(u, v);
  const road = (name, cls, pts, r) => addSeg(fillet(pts, r == null ? 5 : r), cls, name);
  const Wg = cityNode(52, 84), Ng = cityNode(116, 42), Eg = cityNode(188, 84), SEg = cityNode(164, 104);
  const depotLane = road('Depot Lane', 'rd', [[76, 114], [76, 121]], 0);
  const Jloop = join(M.LS['v:6:7'], ...cityP(116, 121));
  const eastLane = road('Windfall Lane', 'rd', [[76, 121], [110, 121], Jloop], 2);
  const westHw = road('Old Mill Road', 'hw', [Wg, [46, 88], [12, 88], [12, 56], [17, 46], gWalnut], 4);
  const orchard = road('Orchard Lane', 'rd', [[76, 121], [45, 121], [40, 116], join(westHw, 40, 88)], 4);
  const northHw = road('Fennel Pass', 'hw', [Ng, [118, 36], [118, 18], [128, 12], gFennel], 4);
  const Jn = join(northHw, 118, 34.5);
  const forest = road('Forest Road', 'rd', [Jn, [112, 32], [56, 32], [46, 30], [40, 30], gWalnut], 4);
  const ringE = road('Ring Road', 'hw', [Jn, [124, 34], [196, 34], [204, 42], [204, 108], [204, 114]], 5);
  const eastHw = road('Plumstead Road', 'hw', [Eg, [196, 84], gPlum], 3);
  crossing(ringE, eastHw, 204, 84);
  const seRoad = road('Saffron Road', 'rd', [SEg, [171, 114], [206, 114], [214, 124], [214, 146], gSaffron], 5);
  const southHw = road('Pomelo Road', 'hw', [join(eastLane, 95, 121), [95, 150], gPomelo], 4);
  const Sg = cityNode(116, 126);
  const ringS = road('South Ring', 'rd', [Sg, [118, 134], [150, 139], [188, 130], join(seRoad, 204, 114)], 8);
  ringE.cuts.push({ s: ringE.len, pos: null }); void depotLane; void forest; void southHw;
  // ---- the Plum Line: a railway from a goods yard on the South Ring, over the river and round to Plumstead
  {
    const rp = densify(fillet([[108.5, 142], [231.5, 142], [231.5, 102.5]], 7), 0.6).map(q => ({ x: q[0] * T, y: q[1] * T })), cum = [0];
    for (let i = 1; i < rp.length; i++) cum.push(cum[i - 1] + Math.hypot(rp[i].x - rp[i - 1].x, rp[i].y - rp[i - 1].y));
    W.rail = { pts: rp, cum, len: cum[cum.length - 1], gates: [] };
    for (const q of rp) { const tx = Math.round(q.x / T), ty = Math.round(q.y / T); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) mark(tx + dx, ty + dy, 2); }
    fill(109, 137, 10, 4, GT.YARD); fill(117, 135, 3, 3, GT.YARD);
    addObj(113.5 * T, 141.2 * T, { k: 'station', t: 'yard' }); addObj(229.4 * T, 105 * T, { k: 'station', t: 'halt' });
    W.lights.push({ x: 113.5 * T, y: 140 * T, r: 40 }, { x: 229.4 * T, y: 104 * T, r: 34 });
    cut(ringS, 119.5, 135, n => { W.term.rail = n; });
    W.labels2 = [{ x: 113.5 * T, y: 138 * T, text: MP.yard }];
  }
  // ---- the quay on the river, just above the bridge that lifts, and a jetty at each town by the sea
  {
    let qi = 0, bd = 1e18; W.river.forEach((q, i) => { const d = Math.abs(q.y - 131.6 * T); if (d < bd) { bd = d; qi = i; } });
    const q0 = W.river[qi], down = W.river.slice(qi).filter(q => q.y < (SEA_Y + 0.5) * T), leg = (a, b) => down.concat(a.map(q => ({ x: q[0] * T, y: q[1] * T })), b.map(q => ({ x: q[0] * T, y: q[1] * T })));
    const path = pts => { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)); return { pts, cum, len: cum[cum.length - 1] }; };
    W.sea = { quay: { x: q0.x - 1.2 * T, y: q0.y }, boat: path(leg([[148, 184.5], [143, 187.6]], [[106, 187.6], [101.5, 184.8]])), ship: path(leg([[150.5, 184.5], [156, 187.4]], [[210, 187.4], [215.5, 184.6]])) };
    addObj(q0.x - 2.5 * T, q0.y + 0.9 * T, { k: 'quay' }); fill(Math.round(q0.x / T) - 6, 130, 4, 3, GT.YARD);
    addObj(101.5 * T, 182.9 * T, { k: 'jetty' }); addObj(215.5 * T, 182.7 * T, { k: 'jetty' });
    W.lights.push({ x: q0.x - 2.5 * T, y: q0.y, r: 36 });
    cut(ringS, q0.x / T - 5, 135.4, n => { W.term.boat = n; W.term.ship = n; });
    if (MP.bay) {                                                          // the harbour ferry, a second light, and boats at anchor
      W.ferry = path([[138.5, 171], [150, 174], [190, 174], [201.5, 170.5]].map(q => ({ x: q[0] * T, y: q[1] * T })));
      addObj(137.4 * T, 170 * T, { k: 'jetty', v: 1 }); addObj(202.6 * T, 169.6 * T, { k: 'jetty', v: 1 }); addObj(206 * T, 173.5 * T, { k: 'lighthouse' });
      for (let i = 0; i < 9; i++) { const x = 146 + R() * 48, y = 160 + R() * 9; if (tileAt(x | 0, y | 0) === GT.WATER) addObj(x * T, y * T, { k: 'boat', v: i }); }
    }
  }

  // ---- farms
  const barnCols = ['#c8483a', '#a8563a', '#b84a4a', '#8a5a7a', '#4f7f98', '#c8483a'];
  const SLOTS = { OL1N: [orchard, 64, 121, 'n'], OL1S: [orchard, 64, 121, 's'], OL2N: [orchard, 52, 121, 'n'], OL2S: [orchard, 52, 121, 's'], EL1: [eastLane, 86, 121, 's'], EL2: [eastLane, 104, 121, 's'],
    OVW: [orchard, 40, 106, 'w'], OVE: [orchard, 40, 106, 'e'], WH1N: [westHw, 34, 88, 'n'], WH1S: [westHw, 34, 88, 's'], WH2N: [westHw, 22, 88, 'n'], WH2S: [westHw, 22, 88, 's'], WRW: [westHw, 12, 70, 'w'], WRE: [westHw, 12, 70, 'e'],
    NHW: [northHw, 118, 26, 'w'], NHE: [northHw, 118, 26, 'e'], FR1: [forest, 84, 32, 'n'], FR2: [forest, 98, 32, 'n'], NR1: [ringE, 178, 34, 'n'], NR2: [ringE, 191, 34, 'n'], RE1W: [ringE, 204, 52, 'w'], RE1E: [ringE, 204, 52, 'e'], RE2E: [ringE, 204, 66, 'e'], RE3W: [ringE, 204, 98, 'w'],
    EHN: [eastHw, 212, 84.4, 'n'], EHS: [eastHw, 212, 84.4, 's'], SE1N: [seRoad, 184, 114, 'n'], SE1S: [seRoad, 184, 114, 's'], SE2N: [seRoad, 196, 114, 'n'], SE2S: [seRoad, 196, 114, 's'], SE3W: [seRoad, 214, 136, 'w'], SE3E: [seRoad, 214, 136, 'e'], SHW: [southHw, 95, 140, 'w'], SHE: [southHw, 95, 140, 'e'] };
  const order = ['OL1N', 'OL1S', 'OL2S', 'EL1', 'OL2N', 'EL2', 'OVE', 'SHW', 'WH1N', 'SHE', 'WH1S', 'NHW', 'OVW', 'SE1N', 'WH2N', 'FR2', 'NHE', 'SE1S', 'EHS', 'RE3W', 'WH2S', 'FR1', 'RE1W', 'WRE', 'NR1', 'SE2N', 'SE3W', 'WRW'];
  for (const sid in SLOTS) {
    const [sg, axf, ayf, side] = SLOTS[sid], pi = order.indexOf(sid), p = pi >= 0 ? PRODUCTS[pi] : null;
    const at = nearestOn(sg.pts, sg.cum, axf, ayf), ax = Math.round(at.x), ay = Math.round(at.y);
    const x0 = side === 'w' ? ax - 11 : side === 'e' ? ax + 1 : ax - 6, y0 = side === 'n' ? ay - 11 : side === 's' ? ay + 1 : ay - 6;
    let fx, fy, fw, fh, barn, pad, silo, sign;
    fill(x0, y0, 10, 10, GT.YARD);
    if (side === 'n') { fx = x0; fy = y0; fw = 10; fh = 6; barn = [x0 + 2.4, y0 + 9.2]; silo = [x0 + 4.4, y0 + 9.0]; sign = [x0 + 5.6, y0 + 9.75]; pad = { x: (x0 + 7.6) * T, y: (y0 + 9.1) * T, a: 0 }; }
    else if (side === 's') { fx = x0; fy = y0 + 4; fw = 10; fh = 6; barn = [x0 + 2.4, y0 + 3.4]; silo = [x0 + 4.4, y0 + 3.2]; sign = [x0 + 5.6, y0 + 1.6]; pad = { x: (x0 + 7.6) * T, y: (y0 + 1.0) * T, a: Math.PI }; }
    else if (side === 'w') { fx = x0; fy = y0; fw = 6; fh = 10; barn = [x0 + 7.8, y0 + 4]; silo = [x0 + 6.6, y0 + 5.4]; sign = [x0 + 9.4, y0 + 5.6]; pad = { x: (x0 + 9.0) * T, y: (y0 + 7.6) * T, a: Math.PI / 2 }; }
    else { fx = x0 + 4; fy = y0; fw = 6; fh = 10; barn = [x0 + 2.2, y0 + 4]; silo = [x0 + 3.4, y0 + 5.4]; sign = [x0 + 0.6, y0 + 5.6]; pad = { x: (x0 + 1.0) * T, y: (y0 + 7.6) * T, a: -Math.PI / 2 }; }
    if (!p) {                                                            // a spare lot: wheat and a windmill
      fill(fx, fy, fw, fh, GT.FIELD); W.fields.push({ x0: fx, y0: fy, w: fw, h: fh, kind: 'wheat', col: '#e8c85a' });
      addObj(barn[0] * T, barn[1] * T, { k: 'windmill' });
      continue;
    }
    const orchardy = p.kind === 'tree';
    fill(fx, fy, fw, fh, orchardy ? GT.PARK : GT.FIELD);
    W.fields.push({ x0: fx, y0: fy, w: fw, h: fh, kind: p.kind, col: p.col, p: p.id });
    if (orchardy) for (let yy = fy + 1; yy < fy + fh; yy += 2) for (let xx = fx; xx < fx + fw; xx += 2) addObj((xx + 1) * T, (yy + 0.9) * T, { k: 'tree', v: p.i % 4, c: p.col });
    if (p.kind === 'shed') for (let i = 0; i < 2; i++) addObj((fx + fw / 2) * T, (fy + 2.6 + i * 3) * T, { k: 'block', w: Math.min(fw, 5) * T - 20, h: 54, v: 77 + i, t: 'flat' });
    addObj(barn[0] * T, barn[1] * T, { k: 'barn', c: barnCols[p.i % barnCols.length] });
    addObj(silo[0] * T, silo[1] * T, { k: 'silo' });
    addObj(sign[0] * T, sign[1] * T, { k: 'sign', t: p.id });
    const f = W.farms[p.id] = { p: p.id, x0, y0, side, pad, node: -1, cx: (x0 + 5) * T, cy: (y0 + 5) * T, sx: sign[0] * T, sy: sign[1] * T };
    cut(sg, at.x, at.y, n => { f.node = n; });
    W.lights.push({ x: barn[0] * T, y: (barn[1] - 0.6) * T, r: 30 });
  }
  for (const fn of lattice.after) fn();

  // ---- the harbour, a few hamlets, and things to look at along the way
  addObj(126 * T, (SEA_Y - 1.4) * T, { k: 'lighthouse' });
  for (let i = 0; i < 6; i++) addObj((84 + i * 7 + R() * 2) * T, (SEA_Y + 2.5 + R() * 3.5) * T, { k: 'boat', v: i });
  for (let i = 0; i < 34; i++) { const x = 6 + R() * 244, y = SEA_Y - 2.6 + R() * 1.6; if (tileAt(x | 0, y | 0) === GT.SAND && !occ[tidx(x | 0, y | 0)]) addObj(x * T, y * T, { k: 'palm' }); }
  for (const [hx, hy, n] of [[30, 124, 4], [150, 26, 3], [224, 106, 4], [70, 140, 3], [176, 149, 3], [60, 44, 3], [236, 128, 3]]) for (let k = 0; k < n; k++) { const x = hx + (k % 2) * 4 + R(), y = hy + ((k / 2) | 0) * 4 + R(); if (!occ[tidx(x | 0, y | 0)] && tileAt(x | 0, y | 0) !== GT.WATER) { fill((x | 0) - 1, (y | 0) - 2, 3, 3, GT.PARK); addObj(x * T, y * T, { k: 'house', w: 84, v: (R() * 1e6) | 0 }); lightAt(x * T, y * T - 40); } }
  for (const [x, y, k] of [[48, 70, 'windmill'], [150, 50, 'windmill'], [240, 20, 'castle'], [20, 150, 'windmill'], [170, 172, 'windmill'], [46, 57, 'camp'], [244, 60, 'camp']]) if (!occ[tidx(x, y)] && tileAt(x, y) !== GT.WATER) { addObj(x * T, y * T, { k }); mark(x, y, 2); mark(x - 1, y, 2); mark(x + 1, y, 2); }
  if (MP.bay) W.hill = (x, y) => smooth01((118 - y / T) / 80) * 0.7 + vnoise(x / T / 24, y / T / 24, 5) * 0.5;

  // ---- turn every stretch of road into junctions and the edges between them
  const nodeAt = new Map();
  const N = (x, y) => { const k = Math.round(x * 8) + ',' + Math.round(y * 8); let id = nodeAt.get(k); if (id == null) { id = W.nodes.length; W.nodes.push({ id, x: x * T, y: y * T, adj: [], ctl: 'none', R: 0, res: [], closed: 0, fail: 0 }); nodeAt.set(k, id); } return id; };
  for (const sg of SEGS) {
    const at = [{ s: 0, gots: [] }, { s: sg.len, gots: [] }];
    for (const c of sg.cuts) if (c.pos) at.push({ s: c.s, gots: [], pos: c.pos });
    for (const c of sg.cuts.filter(c => !c.pos && c.got).sort((a, b) => a.s - b.s)) { let best = null, bd = 1.3; for (const q of at) { const d = Math.abs(q.s - c.s); if (d < bd) { bd = d; best = q; } } if (best) best.gots.push(c.got); else at.push({ s: c.s, gots: [c.got] }); }
    at.sort((a, b) => a.s - b.s);
    const rp = ROADS[sg.cls]; let prev = -1;
    for (let i = 0; i < at.length; i++) {
      const p = at[i].pos || sliceLine(sg.pts, sg.cum, at[i].s, at[i].s)[0], id = N(p[0], p[1]);
      for (const g of at[i].gots) g(id);
      if (i > 0 && id !== prev) {
        const pts = sliceLine(sg.pts, sg.cum, at[i - 1].s, at[i].s).map(q => ({ x: q[0] * T, y: q[1] * T }));
        pts[0] = { x: W.nodes[prev].x, y: W.nodes[prev].y }; pts[pts.length - 1] = { x: W.nodes[id].x, y: W.nodes[id].y };
        let len = 0; for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
        const e = { id: W.edges.length, a: prev, b: id, pts, len, cls: sg.cls, hw: rp.hw * T, spd: rp.spd, rank: rp.rank, name: sg.name, city: !!sg.lat && !sg.lat.town, town: sg.lat ? sg.lat.town : null, bridge: !!sg.bridge, closed: 0, slow: 1, oneway: false, lanes: null };
        if (W.hill) { const st = Math.abs(W.hill(pts[0].x, pts[0].y) - W.hill(pts[pts.length - 1].x, pts[pts.length - 1].y)) / Math.max(4, len / T); e.steep = st > 0.011 ? 1 : 0; }
        W.edges.push(e);
        W.nodes[prev].adj.push({ to: id, e: e.id, dir: 0 }); W.nodes[id].adj.push({ to: prev, e: e.id, dir: 1 });
      }
      prev = id;
    }
    if (sg.deadEnd) W.nodes[prev].turn = true;
  }
  // roads over water are bridges; and nothing grows on a road
  for (const e of W.edges) {
    let wet = 0;
    for (let i = 0; i < e.pts.length; i++) { const p = e.pts[i], tx = (p.x / T) | 0, ty = (p.y / T) | 0; if (tileAt(tx, ty) === GT.WATER && ty < SEA_Y - 3) wet++; const r = Math.ceil(e.hw / T + 0.6); for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (!occ[tidx(clamp(tx + dx, 0, MW - 1), clamp(ty + dy, 0, MH - 1))]) mark(tx + dx, ty + dy, 1); }
    if (wet) e.bridge = true;
  }
  { const p = cityP(CITY.round[0], CITY.round[1]); buildRoundabout(nodeAt.get(Math.round(p[0] * 8) + ',' + Math.round(p[1] * 8))); }
  junctions();
  buildLanes();
  {
    const hit = (a, b, c, d) => { const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y, den = rx * sy - ry * sx; if (Math.abs(den) < 1e-9) return null; const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den, u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + rx * t, y: a.y + ry * t, t } : null; };
    const addGate = (e, g) => { g.e = e.id; g.shut = 0; g.up = 0; g.id = W.gates.length; W.gates.push(g); e.gate = g; for (const l of e.lanes) if (l) { let bd = 1e18, br = 0; for (let i = 0; i < l.pts.length - 1; i++) { const a = l.pts[i], b = l.pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1, t = clamp(((g.x - a.x) * dx + (g.y - a.y) * dy) / L2, 0, 1), d = Math.hypot(a.x + dx * t - g.x, a.y + dy * t - g.y); if (d < bd) { bd = d; br = a.rem - Math.sqrt(L2) * t; } } l.gate = g; l.gateRem = br; } };
    const rl = W.rail;
    for (const e of W.edges) for (let i = 0; i < e.pts.length - 1 && !e.gate; i++) for (let k = 0; k < rl.pts.length - 1; k++) {
      const h = hit(e.pts[i], e.pts[i + 1], rl.pts[k], rl.pts[k + 1]); if (!h) continue;
      const g = { k: 'rail', x: h.x, y: h.y, a: Math.atan2(e.pts[i + 1].y - e.pts[i].y, e.pts[i + 1].x - e.pts[i].x), s: rl.cum[k] + Math.hypot(h.x - rl.pts[k].x, h.y - rl.pts[k].y), hw: e.hw };
      addGate(e, g); rl.gates.push(g); break;
    }
    // where the railway itself crosses the river
    for (let k = 0; k < rl.pts.length - 1 && !rl.rb; k++) { const q = rl.pts[k]; if (tileAt((q.x / T) | 0, (q.y / T) | 0) === GT.WATER && q.y < (SEA_Y - 3) * T) { let k1 = k; while (k1 < rl.pts.length - 1 && tileAt((rl.pts[k1].x / T) | 0, (rl.pts[k1].y / T) | 0) === GT.WATER) k1++; rl.rb = { k0: Math.max(0, k - 2), k1: Math.min(rl.pts.length - 1, k1 + 2) }; } }
    const dn = W.sea.boat;
    for (const e of W.edges) if (e.bridge && !e.gate && e.name === 'South Ring') for (let i = 0; i < e.pts.length - 1 && !e.gate; i++) for (let k = 0; k < dn.pts.length - 1; k++) {
      const h = hit(e.pts[i], e.pts[i + 1], dn.pts[k], dn.pts[k + 1]); if (!h) continue;
      const g = { k: 'lift', x: h.x, y: h.y, a: Math.atan2(e.pts[i + 1].y - e.pts[i].y, e.pts[i + 1].x - e.pts[i].x), s: dn.cum[k] + Math.hypot(h.x - dn.pts[k].x, h.y - dn.pts[k].y), hw: e.hw };
      addGate(e, g); W.lift = g; break;
    }
  }
  // the bus loops: a list of stops each, with a shelter at every one
  W.bus = [];
  const cityAddr = W.addr.filter(n => { const nd = W.nodes[n]; return nd.x > 50 * T && nd.x < 190 * T && nd.y > 40 * T && nd.y < 128 * T; });
  for (const loop of [[[64, 84], [91, 84], [137, 84], [158, 84], [176, 79], [158, 62], [137, 62], [101, 62], [70, 62], [64, 68]], [[126, 47], [126, 79], [126, 99], [121, 114], [147, 104], [152, 89], [152, 68], [147, 52], [111, 52], [116, 68]]]) {
    const stops = [];
    for (const [u, v] of loop) { const p = cityP(u, v); let best = -1, bd = 1e18; for (const id of cityAddr) { const nd = W.nodes[id], d = Math.hypot(nd.x - p[0] * T, nd.y - p[1] * T); if (d < bd) { bd = d; best = id; } } if (best >= 0 && !stops.includes(best)) stops.push(best); }
    for (const id of stops) { const nd = W.nodes[id]; if (nd.stop) continue; nd.stop = true; const l = W.lanes.find(q => q && q.to === id), e = l.pts[l.pts.length - 1]; addObj(e.x - Math.sin(l.a1) * T * 0.95, e.y + Math.cos(l.a1) * T * 0.95, { k: 'busstop' }); }
    W.bus.push(stops);
  }

  // ---- trees, rocks and hills wherever the land is still wild
  for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
    if (occ[tidx(x, y)]) continue;
    const t = tl[tidx(x, y)], h = hash2(x, y, 41);
    if (t === GT.WOOD) { if (h < 0.42 && !occ[tidx(x, y + 1)]) addObj((x + 0.2 + hash2(x, y, 3) * 0.6) * T, (y + 0.5 + hash2(x, y, 4) * 0.5) * T, { k: (y < 60 || x < 70) && hash2(x, y, 6) < 0.6 ? 'pine' : 'tree', v: (h * 97 | 0) % 4 }); }
    else if (t === GT.GRASS) { if (h < 0.022) addObj((x + 0.5) * T, (y + 0.8) * T, { k: h < 0.012 ? 'tree' : 'bush', v: (h * 9973 | 0) % 4 }); else if (h > 0.994) addObj((x + 0.5) * T, (y + 0.8) * T, { k: 'rock', v: (h * 7919 | 0) % 3 }); }
    else if (t === GT.ROCK) { if (h < 0.03 && y > 3 && x % 2 === 0) addObj((x + 0.5) * T, (y + 0.9) * T, { k: 'mountain', v: (h * 9973 | 0) % 7 }); else if (h > 0.9) addObj((x + 0.5) * T, (y + 0.8) * T, { k: 'pine', v: (h * 131 | 0) % 3 }); }
    else if (t === GT.SAND && y < SEA_Y - 3) { if (h < 0.02) addObj((x + 0.5) * T, (y + 0.8) * T, { k: h < 0.008 ? 'palm' : 'cactus', v: (h * 9973 | 0) % 3 }); else if (h > 0.985) addObj((x + 0.5) * T, (y + 0.8) * T, { k: 'rock', v: (h * 7919 | 0) % 3 }); }
  }
  W.ready = true;
}

// ---------------------------------------------------------------- the roundabout: a one-way ring where four roads meet
function buildRoundabout(id) {
  if (id == null) return;
  const c = W.nodes[id], r = 2.5 * T, arms = [];
  for (const a of c.adj) {
    const e = W.edges[a.e], pts = a.dir ? e.pts.slice().reverse() : e.pts.slice();     // running from the middle outwards
    let d = 0, i = 1; while (i < pts.length - 1 && d + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) < r) { d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); i++; }
    const p = pts[i - 1], q = pts[i], t = (r - d) / (Math.hypot(q.x - p.x, q.y - p.y) || 1), sx = p.x + (q.x - p.x) * t, sy = p.y + (q.y - p.y) * t, ang = Math.atan2(sy - c.y, sx - c.x);
    const n = { id: W.nodes.length, x: c.x + Math.cos(ang) * r, y: c.y + Math.sin(ang) * r, adj: [], ctl: 'none', R: 0, res: [], closed: 0, fail: 0, ring: true }; W.nodes.push(n);
    const rest = [{ x: n.x, y: n.y }].concat(pts.slice(i)); e.pts = a.dir ? rest.reverse() : rest;
    e.len = 0; for (let k = 1; k < e.pts.length; k++) e.len += Math.hypot(e.pts[k].x - e.pts[k - 1].x, e.pts[k].y - e.pts[k - 1].y);
    if (a.dir) e.b = n.id; else e.a = n.id;
    n.adj.push({ to: a.to, e: e.id, dir: a.dir ? 1 : 0 }); n.adj[0].dir = e.a === n.id ? 0 : 1;
    const back = W.nodes[a.to].adj.find(x => x.e === e.id); back.to = n.id;
    arms.push({ n, ang });
  }
  c.adj = []; c.island = true;
  arms.sort((a, b) => b.ang - a.ang);                                                     // anticlockwise on screen: the way traffic that keeps right goes round
  const rp = ROADS.ring;
  arms.forEach((a, k) => {
    const b = arms[(k + 1) % arms.length]; let a1 = b.ang; while (a1 > a.ang) a1 -= TAU;
    const pts = [], n = Math.max(3, Math.ceil((a.ang - a1) / 0.22)); for (let i = 0; i <= n; i++) { const t = a.ang + (a1 - a.ang) * i / n; pts.push({ x: c.x + Math.cos(t) * r, y: c.y + Math.sin(t) * r }); }
    const e = { id: W.edges.length, a: a.n.id, b: b.n.id, pts, len: (a.ang - a1) * r, cls: 'ring', hw: rp.hw * T, spd: rp.spd, rank: rp.rank, name: 'Marigold Circus', city: true, bridge: false, closed: 0, slow: 1, oneway: true, lanes: null };
    W.edges.push(e); a.n.adj.push({ to: b.n.id, e: e.id, dir: 0 });
  });
  W.rounds.push({ x: c.x, y: c.y, r, ri: r - rp.hw * T });
  addObj(c.x, c.y + 14, { k: 'statue' }); W.lights.push({ x: c.x, y: c.y - 20, r: 50 });
}

// ---------------------------------------------------------------- who gives way to whom
// Lights where two big roads cross. Where a side street meets a bigger road, the side street stops. Where equals
// meet, everyone stops and takes turns. Round the ring, whoever is already on it goes first.
function junctions() {
  const angOf = (n, a) => { const e = W.edges[a.e], p = a.dir ? e.pts[Math.max(0, e.pts.length - 3)] : e.pts[Math.min(e.pts.length - 1, 2)]; return Math.atan2(p.y - n.y, p.x - n.x); };
  for (const n of W.nodes) {
    const k = n.adj.length; n.arms = n.adj.map(a => ({ e: a.e, ang: angOf(n, a), rank: W.edges[a.e].rank }));
    if (n.ring) {                                                                         // on the ring: the arm coming in gives way
      n.ctl = 'yield'; n.R = 0.5 * T; n.prio = new Set(W.edges.filter(e => e.cls === 'ring' && e.b === n.id).map(e => e.id)); continue;
    }
    if (k <= 2) { n.R = k === 2 && W.edges[n.adj[0].e].cls !== W.edges[n.adj[1].e].cls ? 0.2 * T : 0; continue; }
    let maxHw = 0, minGap = 9; for (const a of n.arms) maxHw = Math.max(maxHw, W.edges[a.e].hw);
    const sorted = n.arms.slice().sort((a, b) => a.ang - b.ang); for (let i = 0; i < sorted.length; i++) { let g = sorted[(i + 1) % sorted.length].ang - sorted[i].ang; if (g <= 0) g += TAU; minGap = Math.min(minGap, g); }
    n.R = (maxHw + 0.34 * T) * (minGap < 1.0 ? 1.5 : minGap < 1.3 ? 1.2 : 1);
    const top = Math.max(...n.arms.map(a => a.rank)), tops = n.arms.filter(a => a.rank === top), city = n.arms.every(a => W.edges[a.e].city || W.edges[a.e].town);
    const opposite = (a, b) => { let d = Math.abs(a.ang - b.ang); if (d > Math.PI) d = TAU - d; return d; };
    if (top >= 2 && tops.length >= 3 && top < 4) n.ctl = 'signal';
    else if (top === 2 && tops.length === 2 && k >= 4 && city && n.arms.every(a => a.rank >= 1) && hash2((n.x / T) | 0, (n.y / T) | 0, 5) < 0.45) n.ctl = 'signal';
    else if (tops.length === 2 && opposite(tops[0], tops[1]) > 2.2) { n.ctl = 'stop'; n.prio = new Set(tops.map(a => a.e)); }
    else if (k >= 4) n.ctl = 'allway';
    else {                                                                                // three equals: the straightest pair is the through road
      let best = null, bd = 0; for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) { const d = opposite(n.arms[i], n.arms[j]); if (d > bd) { bd = d; best = [n.arms[i].e, n.arms[j].e]; } }
      n.ctl = 'stop'; n.prio = new Set(best);
    }
    if (n.ctl === 'signal') {
      // roads that run the same way share a green
      const axes = [];
      for (const a of n.arms) { let m = ((a.ang % Math.PI) + Math.PI) % Math.PI, g = axes.findIndex(x => { let d = Math.abs(x - m); if (d > Math.PI / 2) d = Math.PI - d; return d < 0.6; }); if (g < 0) { g = axes.length; axes.push(m); } a.grp = g; }
      const dur = axes.map((x, g) => Math.max(...n.arms.filter(a => a.grp === g).map(a => a.rank)) >= 2 ? 10 : 7);
      n.sig = { n: axes.length, dur, cyc: dur.reduce((a, d) => a + d + 3, 0), off: ((n.x + n.y) / T * 0.3) % 60 };
      addObj(n.x + n.R + 10, n.y - n.R - 4, { k: 'lamp' }); W.lights.push({ x: n.x + n.R, y: n.y - n.R - 20, r: 44 });
    } else if (hash2(n.x | 0, n.y | 0, 9) < 0.45 && city) { addObj(n.x + n.R + 6, n.y - n.R, { k: 'lamp' }); W.lights.push({ x: n.x + n.R, y: n.y - n.R - 18, r: 40 }); }
  }
}
// what a set of lights is showing to one of its roads: 0 red, 1 green, 2 amber
function sigState(n, grp, t) {
  const s = n.sig; let ph = (t + s.off) % s.cyc;
  for (let g = 0; g < s.n; g++) { const d = s.dur[g]; if (ph < d) return g === grp ? 1 : 0; if (ph < d + 2) return g === grp ? 2 : 0; if (ph < d + 3) return 0; ph -= d + 3; }
  return 0;
}

// ---------------------------------------------------------------- lanes: where to drive along each edge, each way
function buildLanes() {
  W.lanes = [null];
  for (const e of W.edges) e.lanes = [mkLane(e, 0), e.oneway ? null : mkLane(e, 1)];
  for (const n of W.nodes) { n.inl = []; }
  for (const l of W.lanes) if (l) {
    const n = W.nodes[l.to]; n.inl.push(l.id); const arm = n.arms && n.arms.find(a => a.e === l.e); l.grp = arm && arm.grp != null ? arm.grp : 0; l.prio = !!(n.prio && n.prio.has(l.e));
    // a sign for whoever has to stop or give way
    const sign = n.ctl === 'allway' || (n.ctl === 'stop' && !l.prio) ? 'stopsign' : n.ctl === 'yield' && !l.prio ? 'yieldsign' : null;
    if (sign) { const E = l.pts[l.pts.length - 1], hw = W.edges[l.e].hw; addObj(E.x - Math.sin(l.a1) * (hw * 0.5 + 11), E.y + Math.cos(l.a1) * (hw * 0.5 + 11), { k: sign }); }
  }
}
function mkLane(e, dir) {
  const C = dir ? e.pts.slice().reverse() : e.pts, from = W.nodes[dir ? e.b : e.a], to = W.nodes[dir ? e.a : e.b], off = e.oneway ? 0 : e.hw * 0.5;
  const cum = [0]; for (let i = 1; i < C.length; i++) cum.push(cum[i - 1] + Math.hypot(C[i].x - C[i - 1].x, C[i].y - C[i - 1].y));
  const len = cum[cum.length - 1]; let s0 = from.R, s1 = len - to.R;
  if (s1 - s0 < 8) { const m = (s0 + s1) / 2; s0 = Math.max(0, m - 4); s1 = Math.min(len, m + 4); }
  const at = s => { let i = 1; while (i < C.length - 1 && cum[i] < s) i++; const a = C[i - 1], b = C[i], t = clamp((s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1e-9), 0, 1); return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, tx: b.x - a.x, ty: b.y - a.y }; };
  const mid = [at(s0)]; for (let i = 0; i < C.length; i++) if (cum[i] > s0 + 6 && cum[i] < s1 - 6) mid.push({ x: C[i].x, y: C[i].y, tx: C[Math.min(C.length - 1, i + 1)].x - C[Math.max(0, i - 1)].x, ty: C[Math.min(C.length - 1, i + 1)].y - C[Math.max(0, i - 1)].y }); mid.push(at(s1));
  const id = W.lanes.length, pts = mid.map(p => { const d = Math.hypot(p.tx, p.ty) || 1; return { x: p.x - p.ty / d * off, y: p.y + p.tx / d * off, ek: id, rem: 0, n: -1, spd: e.spd }; });
  let L = 0; for (let i = pts.length - 2; i >= 0; i--) { L += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y); pts[i].rem = L; }
  pts[pts.length - 1].n = to.id;
  const a = mid[0], b = mid[mid.length - 1];
  if (!dir) e.mid = mid;
  const lane = { id, e: e.id, dir, from: from.id, to: to.id, pts, len: L, a0: Math.atan2(a.ty, a.tx), a1: Math.atan2(b.ty, b.tx), grp: 0, prio: false, list: [] };
  W.lanes.push(lane);
  return lane;
}
// the sweep through a junction from the end of one lane to the start of the next
const _conn = new Map();
function connector(li, lo) {
  const key = li.id * 4096 + lo.id; let c = _conn.get(key); if (c) return c;
  const A = li.pts[li.pts.length - 1], B = lo.pts[0], ax = Math.cos(li.a1), ay = Math.sin(li.a1), bx = Math.cos(lo.a0), by = Math.sin(lo.a0);
  const den = ax * by - ay * bx, dist = Math.hypot(B.x - A.x, B.y - A.y); let cx, cy;
  const t = Math.abs(den) > 0.05 ? ((B.x - A.x) * by - (B.y - A.y) * bx) / den : -1, s = Math.abs(den) > 0.05 ? ((B.x - A.x) * ay - (B.y - A.y) * ax) / den : 1;
  if (t > 0 && s < 0 && t < dist * 2) { cx = A.x + ax * t; cy = A.y + ay * t; }
  else if (ax * bx + ay * by < -0.7) { const k = Math.max(26, dist * 0.9); cx = (A.x + B.x) / 2 + ax * k; cy = (A.y + B.y) / 2 + ay * k; }   // a U-turn swings out and back
  else { cx = (A.x + B.x) / 2; cy = (A.y + B.y) / 2; }
  const n = dist < 30 ? 1 : dist < 90 ? 3 : 5, pts = [];
  for (let k = 1; k <= n; k++) { const u = k / (n + 1), v = 1 - u; pts.push({ x: v * v * A.x + 2 * v * u * cx + u * u * B.x, y: v * v * A.y + 2 * v * u * cy + u * u * B.y, ek: lo.id, rem: 0, n: -1, spd: 1, jn: li.to }); }
  let L = lo.len, px = B.x, py = B.y; for (let k = pts.length - 1; k >= 0; k--) { L += Math.hypot(px - pts[k].x, py - pts[k].y); pts[k].rem = L; px = pts[k].x; py = pts[k].y; }
  const cross = ax * by - ay * bx, dot = ax * bx + ay * by;
  c = { pts, len: (pts.length ? pts[0].rem - lo.len : 0) + (pts.length ? Math.hypot(pts[0].x - A.x, pts[0].y - A.y) : dist), turn: dot < -0.7 ? 'u' : cross < -0.38 ? 'l' : cross > 0.38 ? 'r' : 's', ax: A.x, ay: A.y, bx: B.x, by: B.y };
  for (const q of pts) q.spd = c.turn === 's' ? Math.min(W.edges[li.e].spd, W.edges[lo.e].spd) : c.turn === 'u' ? 0.4 : 0.62;
  _conn.set(key, c);
  return c;
}

// ---------------------------------------------------------------- finding a way along the roads
// aware = 1 knows which roads are shut; aware = 0 is a driver who has not heard and takes the usual way
const _pathCache = new Map();
let _pathVer = 0;
function edgeCost(e, to, aware) {
  let c = e.len / e.spd;
  if (aware) { if (e.closed) c = c * 60 + 6000; if (e.slow > 1) c *= e.slow; const n = W.nodes[to]; if (n.closed) c += 9000; else if (n.fail) c += 2200; }
  return c;
}
function roadPath(a, b, aware) {
  aware = aware ? 1 : 0;
  if (_pathVer !== W.ver) { _pathCache.clear(); _pathVer = W.ver; }
  const key = (a * 4096 + b) * 2 + aware; let p = _pathCache.get(key); if (p) return p;
  if (a === b) { p = [a]; p.hops = []; p.cost = 0; _pathCache.set(key, p); return p; }
  const n = W.nodes.length, dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), via = new Array(n), done = new Uint8Array(n);
  dist[a] = 0;
  const heap = [a];                                                                       // small enough that a plain scan of the frontier is quick
  for (;;) {
    let bi = -1, best = Infinity; for (let i = 0; i < heap.length; i++) { const d = dist[heap[i]]; if (d < best) { best = d; bi = i; } }
    if (bi < 0) break;
    const u = heap[bi]; heap[bi] = heap[heap.length - 1]; heap.pop();
    if (done[u]) continue; done[u] = 1; if (u === b) break;
    for (const ad of W.nodes[u].adj) { const d = best + edgeCost(W.edges[ad.e], ad.to, aware); if (d < dist[ad.to]) { dist[ad.to] = d; prev[ad.to] = u; via[ad.to] = ad; heap.push(ad.to); } }
  }
  p = []; const hops = [];
  if (dist[b] < Infinity) { for (let u = b; u >= 0; u = prev[u]) { p.push(u); if (via[u] && u !== a) hops.push(via[u]); } p.reverse(); hops.reverse(); }
  if (p[0] !== a) { p = [a]; hops.length = 0; }
  p.hops = hops; p.cost = dist[b];
  _pathCache.set(key, p);
  return p;
}
// how long the drive is, in units of open road
function roadDist(a, b) { return roadPath(a, b, 0).cost; }
// points to drive through for a way found by roadPath. inLane: the lane the vehicle is on now, if it is already on the
// road. kerb: pull in to the side at the end.
function roadPts(path, inLane, kerb) {
  const pts = []; let prev = inLane || null;
  for (const h of path.hops) { const l = W.edges[h.e].lanes[h.dir]; if (prev) for (const q of connector(prev, l).pts) pts.push(q); for (const q of l.pts) pts.push(q); prev = l; }
  if (kerb && pts.length) { const q = pts[pts.length - 1], a = prev.a1; pts[pts.length - 1] = Object.assign({}, q, { x: q.x - Math.sin(a) * T * 0.26, y: q.y + Math.cos(a) * T * 0.26 }); }
  return pts;
}
const closeRoads = () => { W.ver++; };
;(window.__stage = window.__stage || []).push('map.js loaded');
