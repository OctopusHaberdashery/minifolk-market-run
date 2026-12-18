// Minifolk Market Run — the map. The city of Marigold, the farms along the roads out of it and three far towns are laid
// out here from a fixed seed, so the world is the same every time and nothing about it needs saving.
'use strict';

const MW = 240, MH = 168;
const GT = { GRASS: 0, ROAD: 1, WALK: 2, WATER: 3, FIELD: 4, LOT: 5, PLAZA: 6, SAND: 7, WOOD: 8, PARK: 9, ROCK: 10, BRIDGE: 11, YARD: 12 };
const W = { tiles: null, nodes: [], segs: [], objs: [], buckets: new Map(), farms: {}, cust: {}, blocks: [], labels: [], fields: [], lights: [], ready: false };
const tidx = (x, y) => y * MW + x;
const tileAt = (x, y) => (x >= 0 && y >= 0 && x < MW && y < MH) ? W.tiles[y * MW + x] : GT.GRASS;
const AVES = [76, 86, 96, 106, 116, 126, 136, 146, 156], STS = [54, 64, 74, 84, 94, 104, 114];
const BUCKET = 16;

function addObj(x, y, o) {
  const ob = { x, y, o };
  W.objs.push(ob);
  const k = Math.floor(x / T / BUCKET) + ',' + Math.floor(y / T / BUCKET);
  let b = W.buckets.get(k); if (!b) W.buckets.set(k, b = []);
  b.push(ob);
  return ob;
}

function genWorld() {
  const tl = W.tiles = new Uint8Array(MW * MH), R = mulberry(20261217);
  const set = (x, y, t) => { if (x >= 0 && y >= 0 && x < MW && y < MH) tl[tidx(x, y)] = t; };
  const fill = (x0, y0, w, h, t) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) set(x, y, t); };
  const stops = [];           // { x, y, got(nodeId) } in tile coordinates on a road's centre line

  // ---- the lie of the land
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    let t = GT.GRASS;
    const n = vnoise(x / 9, y / 9, 3) * 0.6 + vnoise(x / 3.5, y / 3.5, 7) * 0.4;
    if (n > 0.6) t = GT.WOOD;
    if (y < 31 + vnoise(x / 8, 1.5, 5) * 9 && Math.abs(x - 106) > 25 + vnoise(x / 5, y / 5, 11) * 6) t = GT.ROCK;
    if (y >= 160) t = GT.WATER; else if (y >= 157) t = GT.SAND;
    tl[tidx(x, y)] = t;
  }
  const riverX = y => { const far = y < 54 ? 54 - y : y > 114 ? y - 114 : 0; return Math.round(131 + Math.sin(y / 8.5) * 7 * clamp(far / 8, 0, 1)); };
  W.riverX = y => { const far = y < 54 ? 54 - y : y > 114 ? y - 114 : 0; return 131 + Math.sin(y / 8.5) * 7 * clamp(far / 8, 0, 1); };
  for (let y = 0; y < 160; y++) { const cx = riverX(y); for (let d = -2; d <= 1; d++) set(cx + d, y, GT.WATER); if (y < 54 || y > 114) { if (tileAt(cx - 3, y) !== GT.WATER) set(cx - 3, y, GT.GRASS); if (tileAt(cx + 2, y) !== GT.WATER) set(cx + 2, y, GT.GRASS); } }

  // ---- roads. A road "at x" covers tile columns x-1 and x; its centre line is the line between them.
  const seg = (x0, y0, x1, y1, hw) => W.segs.push({ x0, y0, x1, y1, hw: !!hw, v: x0 === x1 });
  for (const ax of AVES) { if (ax === 86 || ax === 96 || ax === 106) seg(ax, 54, ax, 94); else seg(ax, 54, ax, 114); }
  for (const sy of STS) { if (sy === 104) seg(116, sy, 156, sy); else seg(76, sy, 156, sy); }
  seg(0, 84, 76, 84, 1); seg(156, 84, 196, 84, 1); seg(106, 26, 106, 54, 1); seg(106, 114, 106, 142, 1);
  // Fennel Peak (north), Port Pomelo (south), Plumstead (east)
  for (const ty of [14, 26]) seg(94, ty, 118, ty); for (const tx of [94, 106, 118]) seg(tx, 14, tx, 26);
  for (const ty of [142, 154]) seg(94, ty, 118, ty); for (const tx of [94, 106, 118]) seg(tx, 142, tx, 154);
  for (const tx of [196, 208, 220]) seg(tx, 78, tx, 90); for (const ty of [78, 90]) seg(196, ty, 220, ty);
  for (const s of W.segs) {
    const road = (x, y) => set(x, y, tileAt(x, y) === GT.WATER || tileAt(x, y) === GT.BRIDGE ? GT.BRIDGE : GT.ROAD);
    if (s.v) for (let y = s.y0 - 1; y <= s.y1; y++) { road(s.x0 - 1, y); road(s.x0, y); }
    else for (let x = s.x0 - 1; x <= s.x1; x++) { road(x, s.y0 - 1); road(x, s.y0); }
  }

  // ---- buildings on a row of lots, three tiles deep. yb = the bottom tile row of the lots.
  const lightAt = (x, y) => { if (R() < 0.5) W.lights.push({ x, y, r: 26 }); };
  function building(lx, lw, yb, zone, topRow) {
    const x = (lx + lw / 2) * T, y = (yb + 1) * T - 7, w = lw * T - 12, maxH = topRow ? 160 : 320;
    let o;
    if (zone === 'house') { o = { k: 'house', w: Math.min(w, 96), v: (R() * 1e6) | 0 }; if (R() < 0.6) addObj(x + (R() - 0.5) * w * 0.9, y - 70 - R() * 20, { k: R() < 0.5 ? 'bush' : 'tree', v: (R() * 4) | 0 }); }
    else if (zone === 'mid') { const shop = R() < 0.5; o = { k: 'block', w, h: Math.round(shop ? 84 + R() * 20 : Math.min(maxH, 110 + R() * 90)), v: (R() * 1e6) | 0, t: shop ? 'shop' : 'flat' }; }
    else { const office = R() < 0.65; o = { k: 'block', w, h: Math.round(Math.min(maxH, office ? 170 + R() * 150 : 120 + R() * 80)), v: (R() * 1e6) | 0, t: office ? 'office' : 'flat' }; }
    addObj(x, y, o); lightAt(x, y - 40);
  }
  function fillRow(x0, w, yb, zone, topRow) {
    let x = x0;
    while (x < x0 + w) {
      const left = x0 + w - x, lw = left === 4 ? 2 : left <= 3 ? left : (zone === 'house' ? (R() < 0.7 ? 2 : 3) : (R() < 0.35 ? 2 : 3));
      if (lw < 2) break;
      building(x, lw, yb, zone, topRow); x += lw;
    }
  }
  function placeCustomer(def, lx, yb, stopX, stopY) {
    const lw = CTYPES[def.type].w, x = (lx + lw / 2) * T, y = (yb + 1) * T - 7;
    addObj(x, y, { k: 'cust', t: def.type, w: lw * T - 12, v: def.i * 131 + 7 });
    const c = W.cust[def.id] = { id: def.id, def, x, y, w: lw, node: -1, town: def.town || null, h: CSTYLE[def.type].h };
    stops.push({ x: stopX, y: stopY, got: n => { c.node = n; } });
    W.lights.push({ x, y: y - 30, r: 34 });
    return c;
  }

  // ---- Marigold's blocks
  const eligible = [];
  for (let by = 0; by < 6; by++) for (let bx = 0; bx < 8; bx++) {
    const x0 = AVES[bx] + 1, y0 = STS[by] + 1, b = { bx, by, x0, y0, x1: x0 + 7, y1: y0 + 7 };
    if (bx <= 3 && by >= 4) continue;                                    // the warehouse lot
    if (bx === 5) {                                                      // the river runs down this one
      for (let y = y0; y <= b.y1; y++) for (const x of [127, 128, 133, 134]) set(x, y, GT.WALK);
      for (let y = y0 + 1; y <= b.y1; y += 3) { addObj(128.1 * T, (y + 0.9) * T, { k: 'tree', v: (y * 7) % 4 }); addObj(134.9 * T, (y + 1.9) * T, { k: 'tree', v: (y * 5) % 4 }); }
      addObj(127.6 * T, (y0 + 4.2) * T, { k: 'bench' }); addObj(134.5 * T, (y0 + 6.2) * T, { k: 'bench' });
      continue;
    }
    fill(x0, y0, 8, 8, GT.WALK);
    W.blocks.push(b);
    if ((bx === 2 && by === 1) || (bx === 6 && by === 3)) { b.park = true; continue; }
    const d = Math.max(Math.abs(x0 + 4 - 116) / 10, Math.abs(y0 + 4 - 84) / 10);
    b.zone = d < 1.3 ? 'down' : d < 2.6 ? 'mid' : 'house';
    b.dist = Math.abs(x0 + 4 - (LX0 + GATE_N(0))) + Math.abs(b.y1 + 2 - (LY0 - 1)) * 1.15 + R() * 3;      // how far a bike has to go from the delivery gate
    eligible.push(b);
  }
  eligible.sort((a, b) => a.dist - b.dist);
  const home = CUSTOMERS.filter(c => !c.town);
  home.forEach((def, i) => { eligible[i].cust = def; });
  for (const b of W.blocks) {
    if (b.park) {
      fill(b.x0 + 1, b.y0 + 1, 6, 6, GT.PARK);
      if (b.bx === 2) { fill(b.x0 + 3, b.y0 + 3, 2, 2, GT.WATER); for (let i = 0; i < 9; i++) addObj((b.x0 + 1.5 + R() * 5) * T, (b.y0 + 1.6 + R() * 5.2) * T, { k: R() < 0.7 ? 'tree' : 'bush', v: (R() * 4) | 0 }); addObj((b.x0 + 2) * T, (b.y0 + 6.6) * T, { k: 'bench' }); }
      else { fill(b.x0 + 3, b.y0 + 3, 2, 2, GT.PLAZA); addObj((b.x0 + 4) * T, (b.y0 + 4.4) * T, { k: 'fountain' }); for (const [dx, dy] of [[1.6, 1.9], [6.4, 1.9], [1.6, 6.7], [6.4, 6.7], [4, 1.8], [1.5, 4.4], [6.5, 4.4]]) addObj((b.x0 + dx) * T, (b.y0 + dy) * T, { k: 'tree', v: (R() * 4) | 0 }); addObj((b.x0 + 2.8) * T, (b.y0 + 6.8) * T, { k: 'bench' }); addObj((b.x0 + 5.2) * T, (b.y0 + 6.8) * T, { k: 'bench' }); }
      continue;
    }
    fill(b.x0 + 1, b.y0 + 1, 6, 6, b.zone === 'house' ? GT.PARK : GT.PLAZA);
    fillRow(b.x0 + 1, 6, b.y0 + 3, b.zone, true);
    if (b.cust) {
      const lw = CTYPES[b.cust.type].w, off = lw === 6 ? 0 : (R() * (7 - lw)) | 0;
      placeCustomer(b.cust, b.x0 + 1 + off, b.y0 + 6, b.x0 + 1 + off + lw / 2, b.y1 + 2);
      if (off >= 2) fillRow(b.x0 + 1, off, b.y0 + 6, b.zone, false);
      if (6 - off - lw >= 2) fillRow(b.x0 + 1 + off + lw, 6 - off - lw, b.y0 + 6, b.zone, false);
    } else fillRow(b.x0 + 1, 6, b.y0 + 6, b.zone, false);
    if (R() < 0.5) addObj((b.x0 + 0.5 + R() * 7) * T, (b.y1 + 0.8) * T, { k: 'parked', v: (R() * 6) | 0 });
  }
  fill(LX0, LY0, LW, LH, GT.LOT);

  // ---- the three towns: two blocks each
  const townAt = { fennel: [94, 14], pomelo: [94, 142], plum: [196, 78] };
  for (const t of TOWNS) {
    const [tx, ty] = townAt[t.id], rows = [];
    for (let k = 0; k < 2; k++) {
      const x0 = tx + 1 + k * 12, y0 = ty + 1, b = { x0, y0, x1: x0 + 9, y1: y0 + 9, town: t.id };
      fill(x0, y0, 10, 10, GT.WALK); fill(x0 + 1, y0 + 1, 8, 8, GT.PLAZA); fill(x0 + 1, y0 + 4, 8, 2, GT.PARK);
      W.blocks.push(b);
      for (let i = 0; i < 3; i++) addObj((x0 + 1.6 + i * 3.2 + R()) * T, (y0 + 5.6) * T, { k: t.id === 'fennel' ? 'pine' : t.id === 'pomelo' ? 'palm' : 'tree', v: i });
      rows.push({ b, yb: y0 + 8, used: 0, top: false, sy: b.y1 + 2 });
    }
    for (let k = 0; k < 2; k++) rows.push({ b: rows[k].b, yb: rows[k].b.y0 + 3, used: 0, top: true, sy: rows[k].b.y0 - 1 });
    for (const def of CUSTOMERS.filter(c => c.town === t.id)) {
      const lw = CTYPES[def.type].w, row = rows.find(r => r.used + lw <= 8);
      placeCustomer(def, row.b.x0 + 1 + row.used, row.yb, row.b.x0 + 1 + row.used + lw / 2, row.sy);
      row.used += lw;
    }
    for (const row of rows) if (8 - row.used >= 2) fillRow(row.b.x0 + 1 + row.used, 8 - row.used, row.yb, R() < 0.5 ? 'mid' : 'house', row.top);
    // a ring of houses round the edge
    for (let i = 0; i < 7; i++) { const hx = tx + 1 + i * 4; if (t.id !== 'pomelo') { if (tileAt(hx, ty - 3) !== GT.WATER && tileAt(hx, ty - 3) !== GT.ROAD) { fill(hx, ty - 4, 2, 3, GT.PARK); building(hx, 2, ty - 2, 'house', true); } } if (t.id !== 'fennel' && tileAt(hx, ty + 15) !== GT.ROAD && tileAt(hx, ty + 15) !== GT.WATER && ty + 16 < 157) { fill(hx, ty + 14, 2, 3, GT.PARK); building(hx, 2, ty + 16, 'house', true); } }
    W.labels.push({ x: (tx + 12) * T, y: (ty + 6) * T, text: t.name, town: t.id });
  }
  W.labels.push({ x: 116 * T, y: 80 * T, text: 'Marigold', town: null });
  // the harbour and the hills
  addObj(124.5 * T, 158.6 * T, { k: 'lighthouse' });
  for (let i = 0; i < 5; i++) addObj((92 + i * 6.5 + R() * 2) * T, (162.5 + R() * 3.5) * T, { k: 'boat', v: i });
  for (let i = 0; i < 26; i++) { const x = 6 + R() * 228, y = 157.4 + R() * 1.6; if (tileAt(x | 0, y | 0) === GT.SAND) addObj(x * T, y * T, { k: 'palm' }); }

  // ---- farms
  const slots = [];
  for (let k = 0; k < 5; k++) { slots.push({ id: 'W' + k + 'N', x0: 63 - 12 * k, y0: 73, side: 'n' }); slots.push({ id: 'W' + k + 'S', x0: 63 - 12 * k, y0: 85, side: 's' }); }
  for (let k = 0; k < 3; k++) { slots.push({ id: 'E' + k + 'N', x0: 160 + 12 * k, y0: 73, side: 'n' }); slots.push({ id: 'E' + k + 'S', x0: 160 + 12 * k, y0: 85, side: 's' }); }
  for (let k = 0; k < 2; k++) { slots.push({ id: 'N' + k + 'W', x0: 95, y0: 42 - 12 * k, side: 'w' }); slots.push({ id: 'N' + k + 'E', x0: 107, y0: 42 - 12 * k, side: 'e' }); }
  for (let k = 0; k < 2; k++) { slots.push({ id: 'S' + k + 'W', x0: 95, y0: 118 + 12 * k, side: 'w' }); slots.push({ id: 'S' + k + 'E', x0: 107, y0: 118 + 12 * k, side: 'e' }); }
  const order = ['W0N', 'W0S', 'S0W', 'W1N', 'N0W', 'S0E', 'W1S', 'E0N', 'N0E', 'W2N', 'E0S', 'S1W', 'W2S', 'N1W', 'E1N', 'S1E', 'W3N', 'N1E', 'E1S', 'W3S'];
  const barnCols = ['#c8483a', '#a8563a', '#b84a4a', '#8a5a7a', '#4f7f98', '#c8483a'];
  for (const s of slots) {
    const pi = order.indexOf(s.id), p = pi >= 0 ? PRODUCTS[pi] : null, x0 = s.x0, y0 = s.y0;
    let fx, fy, fw, fh, barn, pad, stop, silo, sign;
    fill(x0, y0, 10, 10, GT.YARD);
    if (s.side === 'n') { fx = x0; fy = y0; fw = 10; fh = 6; barn = [x0 + 2.4, y0 + 9.2]; silo = [x0 + 4.4, y0 + 9.0]; sign = [x0 + 5.6, y0 + 9.75]; pad = { x: (x0 + 7.6) * T, y: (y0 + 9.1) * T, a: 0 }; stop = [x0 + 6, 84]; }
    else if (s.side === 's') { fx = x0; fy = y0 + 4; fw = 10; fh = 6; barn = [x0 + 2.4, y0 + 3.4]; silo = [x0 + 4.4, y0 + 3.2]; sign = [x0 + 5.6, y0 + 1.6]; pad = { x: (x0 + 7.6) * T, y: (y0 + 1.0) * T, a: Math.PI }; stop = [x0 + 6, 84]; }
    else if (s.side === 'w') { fx = x0; fy = y0; fw = 6; fh = 10; barn = [x0 + 7.8, y0 + 4]; silo = [x0 + 6.6, y0 + 5.4]; sign = [x0 + 9.4, y0 + 5.6]; pad = { x: (x0 + 9.0) * T, y: (y0 + 7.6) * T, a: Math.PI / 2 }; stop = [106, y0 + 6]; }
    else { fx = x0 + 4; fy = y0; fw = 6; fh = 10; barn = [x0 + 2.2, y0 + 4]; silo = [x0 + 3.4, y0 + 5.4]; sign = [x0 + 0.6, y0 + 5.6]; pad = { x: (x0 + 1.0) * T, y: (y0 + 7.6) * T, a: -Math.PI / 2 }; stop = [106, y0 + 6]; }
    if (!p) {                                                            // a spare lot: wheat and a windmill
      fill(fx, fy, fw, fh, GT.FIELD); W.fields.push({ x0: fx, y0: fy, w: fw, h: fh, kind: 'wheat', col: '#e8c85a' });
      addObj(barn[0] * T, barn[1] * T, { k: 'windmill' });
      continue;
    }
    const orchard = p.kind === 'tree';
    fill(fx, fy, fw, fh, orchard ? GT.PARK : GT.FIELD);
    W.fields.push({ x0: fx, y0: fy, w: fw, h: fh, kind: p.kind, col: p.col, p: p.id });
    if (orchard) for (let yy = fy + 1; yy < fy + fh; yy += 2) for (let xx = fx; xx < fx + fw; xx += 2) addObj((xx + 1) * T, (yy + 0.9) * T, { k: 'tree', v: p.i % 4, c: p.col });
    if (p.kind === 'shed') for (let i = 0; i < 2; i++) addObj((fx + fw / 2) * T, (fy + 2.6 + i * 3) * T, { k: 'block', w: Math.min(fw, 5) * T - 20, h: 54, v: 77 + i, t: 'flat' });
    addObj(barn[0] * T, barn[1] * T, { k: 'barn', c: barnCols[p.i % barnCols.length] });
    addObj(silo[0] * T, silo[1] * T, { k: 'silo' });
    addObj(sign[0] * T, sign[1] * T, { k: 'sign', t: p.id });
    const f = W.farms[p.id] = { p: p.id, x0, y0, side: s.side, pad, node: -1, cx: (x0 + 5) * T, cy: (y0 + 5) * T, sx: sign[0] * T, sy: sign[1] * T };
    stops.push({ x: stop[0], y: stop[1], got: n => { f.node = n; } });
    W.lights.push({ x: barn[0] * T, y: (barn[1] - 0.6) * T, r: 30 });
  }
  // the gates of the warehouse lot, on the avenues either side of it
  stops.push({ x: 76, y: LY0 + 17.5, got: n => { W.gateW = n; } });
  stops.push({ x: 116, y: LY0 + 17.5, got: n => { W.gateE = n; } });
  W.gateN = [];                                                                       // one delivery gate for each size of building
  STAGES.forEach((st, i) => stops.push({ x: LX0 + GATE_N(i), y: LY0 - 1, got: n => { W.gateN[i] = n; } }));

  // ---- trees, rocks and hills wherever the land is still wild
  for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
    const t = tl[tidx(x, y)], h = hash2(x, y, 41);
    if (t === GT.WOOD) { if (h < 0.42 && tileAt(x, y + 1) !== GT.ROAD && tileAt(x, y - 1) !== GT.ROAD) addObj((x + 0.2 + hash2(x, y, 3) * 0.6) * T, (y + 0.5 + hash2(x, y, 4) * 0.5) * T, { k: y < 60 && hash2(x, y, 6) < 0.6 ? 'pine' : 'tree', v: (h * 97 | 0) % 4 }); }
    else if (t === GT.GRASS) { if (h < 0.022) addObj((x + 0.5) * T, (y + 0.8) * T, { k: h < 0.012 ? 'tree' : 'bush', v: (h * 9973 | 0) % 4 }); else if (h > 0.994) addObj((x + 0.5) * T, (y + 0.8) * T, { k: 'rock', v: (h * 7919 | 0) % 3 }); }
    else if (t === GT.ROCK) { if (h < 0.03 && y > 3 && x % 2 === 0) addObj((x + 0.5) * T, (y + 0.9) * T, { k: 'mountain', v: (h * 9973 | 0) % 7 }); else if (h > 0.9) addObj((x + 0.5) * T, (y + 0.8) * T, { k: 'pine', v: (h * 131 | 0) % 3 }); }
  }

  // ---- the road graph: a node at every junction, road end and stop
  const nodeAt = new Map();
  const N = (x, y) => { const k = x + ',' + y; let id = nodeAt.get(k); if (id == null) { id = W.nodes.length; W.nodes.push({ id, x: x * T, y: y * T, adj: [], sig: false, ph: 0 }); nodeAt.set(k, id); } return id; };
  for (const s of W.segs) {
    const at = new Set();
    if (s.v) {
      at.add(s.y0); at.add(s.y1);
      for (const o of W.segs) if (!o.v && o.y0 >= s.y0 && o.y0 <= s.y1 && s.x0 >= o.x0 && s.x0 <= o.x1) at.add(o.y0);
      for (const st of stops) if (st.x === s.x0 && st.y >= s.y0 && st.y <= s.y1) at.add(st.y);
    } else {
      at.add(s.x0); at.add(s.x1);
      for (const o of W.segs) if (o.v && o.x0 >= s.x0 && o.x0 <= s.x1 && s.y0 >= o.y0 && s.y0 <= o.y1) at.add(o.x0);
      for (const st of stops) if (st.y === s.y0 && st.x >= s.x0 && st.x <= s.x1) at.add(st.x);
    }
    const list = [...at].sort((a, b) => a - b);
    for (let i = 0; i + 1 < list.length; i++) {
      const a = s.v ? N(s.x0, list[i]) : N(list[i], s.y0), b = s.v ? N(s.x0, list[i + 1]) : N(list[i + 1], s.y0), len = (list[i + 1] - list[i]) * T;
      if (!W.nodes[a].adj.some(e => e.to === b)) { W.nodes[a].adj.push({ to: b, len, hw: s.hw }); W.nodes[b].adj.push({ to: a, len, hw: s.hw }); }
    }
  }
  for (const st of stops) st.got(N(st.x, st.y));
  for (const n of W.nodes) { n.sig = n.adj.length >= 3; n.ph = hash2(n.x | 0, n.y | 0, 9) < 0.5 ? 0 : 7; if (n.sig) { addObj(n.x + 1.28 * T, n.y - 1.05 * T, { k: 'lamp' }); W.lights.push({ x: n.x + 1.4 * T, y: n.y - 1.6 * T, r: 44 }); } }
  W.ready = true;
}

// ---------------------------------------------------------------- finding a way along the roads
const _pathCache = new Map();
function roadPath(a, b) {
  if (a === b) return [a];
  const key = a * 4096 + b; let p = _pathCache.get(key); if (p) return p;
  const n = W.nodes.length, dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  dist[a] = 0;
  for (;;) {
    let u = -1, best = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u < 0 || u === b) break;
    done[u] = 1;
    for (const e of W.nodes[u].adj) { const d = best + e.len / (e.hw ? 1.5 : 1); if (d < dist[e.to]) { dist[e.to] = d; prev[e.to] = u; } }
  }
  p = []; for (let u = b; u >= 0; u = prev[u]) p.push(u); p.reverse();
  if (p[0] !== a) p = [a];
  _pathCache.set(key, p);
  return p;
}
// how far it is by road, in units (highways count for less: everything goes faster on them)
function roadDist(a, b) { const p = roadPath(a, b); let d = 0; for (let i = 0; i + 1 < p.length; i++) { const e = W.nodes[p[i]].adj.find(x => x.to === p[i + 1]); d += e ? e.len / (e.hw ? 1.5 : 1) : 0; } return d; }
const edgeOf = (a, b) => W.nodes[a].adj.find(e => e.to === b);
;(window.__stage = window.__stage || []).push('map.js loaded');
