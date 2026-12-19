// Minifolk Market Run — added in 0.3. Everything here is part of the simulation (no drawing): the weather, the town
// that grows, the regulars and their standing orders, the garage, the lines out of town (train, barge, coaster),
// slotting and the cold room, the night shift, the stories for the scrapbook, and the things that move without
// being road traffic (the train, the boats, the ambulance on a call).
'use strict';

// ---------------------------------------------------------------- what 0.3 added to a company
function v3Defaults(d) {
  d.v = 3; d.map = d.map || 0; d.wx = d.wx || { k: 'clear', t: 150 }; d.grow = d.grow || 0; d.tgrow = d.tgrow || {};
  d.lines = d.lines || {}; d.mech = d.mech || 0; d.livery = d.livery || 'gold'; d.tales = d.tales || {};
  d.favT = d.favT == null ? 420 : d.favT; d.carry = d.carry || { maps: 0 };
  const st = d.stats; st.rec = st.rec || {}; st.byLine = st.byLine || {};
  for (const k of ['rain', 'storm', 'rainbow', 'favours', 'so', 'nights', 'night', 'services', 'runs', 'drops', 'cold', 'bridge', 'xing', 'amb', 'breakdowns']) st[k] = st[k] || 0;
  for (const w of d.workers || []) { w.know = w.know || {}; w.wear = w.wear || 0; w.mods = w.mods || {}; }
}
function applyLivery() { const l = LIVERIES.find(x => x.id === S.livery) || LIVERIES[0]; LIV.id = l.id; LIV.a = l.a; LIV.b = l.b; }
function initMore() {
  for (const w of S.workers) { w.know = w.know || {}; w.wear = w.wear || 0; w.mods = w.mods || {}; w.fixT = 0; w.toLine = null; }
  applyLivery();
  RT.wx = S.wx.k === 'storm' ? 0.9 : 1;
  for (const g of W.gates) { g.shut = 0; g.up = 0; g.shutT = 0; g.want = 0; }
  RT.train = { s: TRAIN_LEN, dir: 1, v: 0, state: 'yard', t: rand(12, 35), cargo: [], n: 0, dock: [] };
  RT.ves = {};
  for (const id of ['boat', 'ship']) RT.ves[id] = { id, s: 0, dir: 1, v: 0, state: 'quay', t: rand(25, 70), cargo: [], n: 0, dock: [] };
  RT.ferry = W.ferry ? { s: 0, dir: 1, t: 5, v: 0 } : null;
  for (let i = CARS.length - 1; i >= 0; i--) if (CARS[i].amb) CARS.splice(i, 1);
  RT.amb = null; RT.moreT = 0; RT.flash = 0; RT.away = null;
  _fav.clear();
}

// ---------------------------------------------------------------- the weather
const isWet = () => S.wx.k === 'rain' || S.wx.k === 'storm';
function setWeather(k, quiet) {
  const was = S.wx.k; S.wx.k = k; S.wx.t = rand(110, 250) * (k === 'storm' ? 0.45 : k === 'fog' ? 0.6 : k === 'clear' ? 1.5 : 1);
  RT.wx = k === 'storm' ? 0.9 : 1;
  for (const w of S.workers) if (w.veh && !(w.fixT > 0)) w.veh.vmax = vehSpeed(w);
  if (!quiet) EV.push({ t: 'weather', k });
  const d = S.day % 1;
  if ((was === 'rain' || was === 'storm') && k === 'clear' && d > 0.27 && d < 0.72) { S.stats.rainbow++; EV.push({ t: 'rainbow' }); }
}
function updateWeather(dt) {
  if (S.level < 1) return;                                                     // blue skies while the company finds its feet
  S.wx.t -= dt; if (S.wx.t > 0) return;
  const d = S.day % 1, cur = S.wx.k; let k;
  if (cur === 'rain') k = Math.random() < 0.22 ? 'storm' : Math.random() < 0.45 ? 'cloud' : 'clear';
  else if (cur === 'storm') k = Math.random() < 0.7 ? 'rain' : 'clear';
  else { const bag = []; for (const id in WXK) { if (id === cur || id === 'storm') continue; if (id === 'fog' && !(d > 0.2 && d < 0.33)) continue; for (let n = 0; n < WXK[id].w; n++) bag.push(id); } k = pick(bag); }
  setWeather(k);
}
// everything that changes how fast one of your own vehicles goes, on top of the vehicle itself
function speedExtra(w) {
  if (w.role !== 'drive') return 1;
  let m = 1;
  if (w.vl <= 2 && isWet() && !upLv('rain')) m *= 0.8;
  if (w.mods && w.mods.ev) m *= 1.06;
  if (S.mech >= 2) m *= 1.05;
  if (w.wear >= 1) m *= 0.85;
  return m;
}

// ---------------------------------------------------------------- the town grows as its traders do well
function growPoints(town) { let n = 0; for (const id in S.cust) { const cs = S.cust[id], c = CUST[id]; if (!c || !cs.signed || (c.town || '') !== town) continue; n += 1 + cs.stars; } return n; }
const growLevel = (pts, table) => { let g = 0; while (g < table.length - 1 && pts >= table[g + 1]) g++; return g; };
function updateGrowth() {
  const g = growLevel(growPoints(''), GROW_AT);
  if (g > S.grow) { S.grow = g; const gift = nice(WL(S.level) * 0.5); earn(gift); EV.push({ t: 'grow', lv: g, town: '', coins: gift }); }
  for (const t of TOWNS) if (S.towns[t.id] && S.towns[t.id].open) { const tg = growLevel(growPoints(t.id), TOWN_GROW); if (tg > (S.tgrow[t.id] || 0)) { S.tgrow[t.id] = tg; EV.push({ t: 'grow', lv: tg, town: t.id }); } }
}
const grown = o => !o.g || o.g <= (o.gt ? (S.tgrow[o.gt] || 0) : S.grow);
const custTier = id => { const cs = S.cust[id]; return !cs || !cs.signed ? 0 : cs.stars >= 4 ? 2 : cs.stars >= 2 ? 1 : 0; };

// ---------------------------------------------------------------- regulars: who they are, what they love, what they ask
const REG_NAMES = ['Odette', 'Barnaby', 'Clemmie', 'Wilbur', 'Posy', 'Ferdinand', 'Mabel', 'Otis', 'Tilly', 'Rufus', 'Hattie', 'Cosmo', 'Dot', 'Linus', 'Greta', 'Monty', 'Edie', 'Jasper', 'Nell', 'Alfie', 'Winnie', 'Hugo', 'Flora', 'Stanley', 'Ada', 'Kit', 'Beryl', 'Gus', 'Ivy', 'Ned', 'Pearl', 'Rollo', 'Sadie', 'Tobias', 'Una', 'Vernon', 'Wren', 'Xander', 'Yvette', 'Zeb'];
const whoOf = id => REG_NAMES[Math.floor(hash2(CUST[id].i, 7, 91) * REG_NAMES.length) % REG_NAMES.length];
const _fav = new Map();
function favOf(id) {
  let f = _fav.get(id); if (f) return f;
  const c = CUST[id], ct = CTYPES[c.type], pool = PRODUCTS.filter(p => (ct.want === 'all' || p.cat === ct.want) && p.i <= Math.max(c.lvl + 3, 3));
  f = (pool.length ? pool : PRODUCTS)[Math.floor(hash2(c.i, 11, 57) * (pool.length || NP)) % (pool.length || NP)].id; _fav.set(id, f); return f;
}
const soTime = id => 0.2 + hash2(CUST[id].i, 3, 29) * 0.52;                    // when in the day their standing order comes in
const SO_STARS = 2;
function updateRegulars(dt) {
  const d1 = S.day % 1, d0 = d1 - dt / DAY_LEN;
  for (const id in S.cust) {
    const cs = S.cust[id]; if (!cs.signed || cs.stars < SO_STARS || !W.cust[id]) continue;
    const tt = soTime(id); if (!(d0 < tt && d1 >= tt)) continue;
    if (cs.open) continue;                                                     // still waiting on the last one
    cs.next = Math.max(cs.next, 20); placeOrder(W.cust[id], cs, null, 'so');
  }
  if (S.level >= 2) { S.favT -= dt; if (S.favT <= 0) S.favT = askFavour() ? rand(400, 640) : 45; }
}
function askFavour() {
  const free = Object.keys(S.cust).filter(id => S.cust[id].signed && !S.cust[id].open && S.cust[id].stars >= 1 && W.cust[id] && !CUST[id].town);
  if (!free.length) return false;
  const id = pick(free); return !!placeOrder(W.cust[id], S.cust[id], null, 'fav');
}
// when an order is finished: what the regular makes of it. Returns extra coins.
function regularDone(o, c, cs, onTime, val, w) {
  let extra = 0;
  if (o.so && cs) {
    if (onTime) {
      cs.run = (cs.run || 0) + 1; S.stats.so++; extra += val * 0.15;
      if (cs.run === 5 || cs.run === 15 || cs.run === 40) { const gift = Math.round(val * cs.run * 0.5); extra += gift; EV.push({ t: 'thanks', c: c.id, run: cs.run, coins: gift, x: c.x, y: c.y - 80 }); }
    } else { if ((cs.run || 0) >= 3) EV.push({ t: 'runlost', c: c.id, run: cs.run }); cs.run = 0; }
  }
  if (o.fav && onTime) { S.stats.favours++; extra += val * 0.6; EV.push({ t: 'favdone', c: c.id, x: c.x, y: c.y - 80, coins: Math.round(val * 0.6) }); }
  if (onTime && w && w.know && w.know[c.id] >= KNOW_AT) extra += val * 0.05;
  return Math.round(extra);
}
// what one line of an order is worth on top of its price: a favourite, the cold room, a fridge unit, a founder's name
function linePay(l, c, w) {
  let m = 1 + 0.2 * (S.carry.maps || 0);
  if (l.p === favOf(c.id)) m *= 1.1;
  if (l.cold) m *= 1 + 0.08 * upLv('cool') * Math.min(1, l.cold / Math.max(1, l.q));
  if (w && w.mods && w.mods.fr) m *= 1.06;
  return m;
}
const knowMult = (w, c) => (c.id && w.know && w.know[c.id] >= KNOW_AT ? 0.6 : 1);
const doorsKnown = w => { let n = 0; for (const id in w.know || {}) if (w.know[id] >= KNOW_AT) n++; return n; };
// after a drop at a customer's door
function delivered(w, st, c, ln) {
  if (isWet()) { S.stats.rain += st.n; if (S.wx.k === 'storm') S.stats.storm++; }
  if (w && w.role === 'drive') { const n = w.know[c.id] = (w.know[c.id] || 0) + 1; if (n === KNOW_AT) EV.push({ t: 'knows', w, c: c.id, x: c.x, y: c.y - 60 }); }
  if (ln) S.stats.byLine[ln.id] = (S.stats.byLine[ln.id] || 0) + st.n;
}

// ---------------------------------------------------------------- the garage
const motor = w => w.role === 'drive' && w.vl >= 2;
const wears = w => motor(w) && !(w.mods && w.mods.ev) && S.level >= MECH[0].lvl;
const serviceCost = w => nice(VEH[w.vl].cost * 0.012 + 25);
function serviceVeh(id, quiet) {
  const w = S.workers.find(x => x.id === id); if (!w || !motor(w) || (w.wear || 0) < 0.25 || w.fixT > 0 || !spend(serviceCost(w))) return false;
  w.wear = 0; S.stats.services++; if (w.veh) w.veh.vmax = vehSpeed(w); w.pop = 1; if (!quiet) EV.push({ t: 'service', w }); return true;
}
function serviceAll() { let n = 0; for (const w of S.workers) if (motor(w) && w.wear >= 0.25 && serviceVeh(w.id, true)) n++; if (n) EV.push({ t: 'service', n }); return n > 0; }
function hireMech() { const m = MECH[S.mech]; if (!m || S.level < m.lvl || !spend(m.cost)) return false; S.mech++; for (const w of S.workers) if (w.veh) w.veh.vmax = vehSpeed(w); EV.push({ t: 'mech', lv: S.mech }); return true; }
const modCost = (w, k) => nice(MODS[k].base * Math.pow(MODS[k].grow, Math.max(0, w.vl - 3)) * (w.vl >= 4 ? 4 : 1) * (w.vl >= 5 ? 3 : 1));
const modAvail = (w, k) => w.role === 'drive' && w.vl >= 3 && !(w.mods && w.mods[k]) && S.level >= MODS[k].lvl;
function buyMod(id, k) {
  const w = S.workers.find(x => x.id === id); if (!w || !MODS[k] || !modAvail(w, k) || !spend(modCost(w, k))) return false;
  w.mods[k] = 1; if (k === 'ev') w.wear = 0; if (w.veh) w.veh.vmax = vehSpeed(w); w.pop = 1; EV.push({ t: 'mod', w, k }); return true;
}
const scrapPages = () => Object.keys(S.badges).length + Object.keys(S.tales).length;
function setLivery(id) { const l = LIVERIES.find(x => x.id === id); if (!l || l.need > scrapPages()) return false; S.livery = id; applyLivery(); EV.push({ t: 'livery', id }); return true; }
function updateGarage(dt) {
  for (const w of S.workers) {
    if (w.role !== 'drive') continue;
    if (w.fixT > 0) { w.fixT -= dt; w.veh.vmax = 0; if (w.fixT <= 0) { w.fixT = 0; w.wear = 0.5; w.veh.vmax = vehSpeed(w); EV.push({ t: 'fixed', w, x: w.veh.x, y: w.veh.y }); } continue; }
    if (!wears(w)) continue;
    if (w.out && w.veh.v > 1) {
      const was = w.wear; w.wear += w.veh.v * dt / WEAR_DIST;
      if (was < 1 && w.wear >= 1) { w.veh.vmax = vehSpeed(w); EV.push({ t: 'worn', w }); }
      if (w.wear >= 1 && w.veh.ek && !w.veh.dropAt && Math.random() < dt * 0.01) { w.fixT = 24; S.stats.breakdowns++; EV.push({ t: 'brokedown', w, x: w.veh.x, y: w.veh.y }); }
    } else if (!w.out && S.mech >= 1 && w.wear >= 0.7 && !w.steps) { w.wear = 0; S.stats.services++; w.think = S.mech >= 2 ? 2.5 : 5; w.veh.vmax = vehSpeed(w); w.pop = 1; EV.push({ t: 'service', w, auto: true }); }
  }
}

// ---------------------------------------------------------------- the lines out of town
const lineOpen = id => !!(S.lines[id] && S.lines[id].open);
const lineFor = town => { const ln = LINE_OF[town]; return ln && lineOpen(ln.id) ? ln : null; };
const lineCap = id => LINE_CAP[(S.lines[id] && S.lines[id].lv) || 0];
const lineAvail = ln => S.level >= ln.lvl && !!(S.towns[ln.town] && S.towns[ln.town].open);
function openLine(id) { const ln = LINE[id]; if (!ln || lineOpen(id) || !lineAvail(ln) || !spend(ln.fee)) return false; S.lines[id] = { open: true, lv: 0 }; const q = lineQ(id); if (q.state === 'quay') q.t = Math.min(q.t, 14); EV.push({ t: 'line', id }); return true; }
function upLine(id) { const st = S.lines[id]; if (!st || !st.open || st.lv >= LINE_CAP.length - 1 || !spend(lineUpCost(LINE[id], st.lv))) return false; st.lv++; EV.push({ t: 'buy' }); return true; }
const lineQ = id => (id === 'rail' ? RT.train : RT.ves[id]);
function termPos(id) { return id === 'rail' ? { x: 113.5 * T, y: 141.2 * T } : { x: W.sea.quay.x - 1.3 * T, y: W.sea.quay.y + 0.9 * T }; }
function lineStop(ln) { const p = termPos(ln.id); return { x: p.x, y: p.y - 10, w: 2, h: 70, node: W.term[ln.id], id: null, term: ln.id }; }
// a town's truck reaches the yard or the quay: everything on it goes on to the platform
function lineHandover(w) {
  const ln = w.toLine, q = lineQ(ln.id), tr = w.trip; let n = 0;
  for (let i = tr.i; i < tr.stops.length; i++) { const st = tr.stops[i]; q.dock.push({ o: st.o, items: st.items, n: st.n }); credit(w, st.n); n += st.n; }
  w.st.trips++; tr.i = tr.stops.length; tr.at = W.term[ln.id]; w.veh.cargo = 0; w.veh.dropAt = null; w.toLine = null;
  const p = termPos(ln.id); EV.push({ t: 'linedrop', id: ln.id, n, x: p.x, y: p.y - 40 });
  driveLeg(w);
}
function loadLine(q, id) { const cap = lineCap(id); while (q.dock.length && (q.n + q.dock[0].n <= cap || !q.cargo.length)) { const it = q.dock.shift(); q.cargo.push(it); q.n += it.n; } }
function unloadLine(q, id) {
  if (!q.cargo.length) return;
  const ln = LINE[id], before = S.stats.earned, tw = W.towns[ln.town]; let n = 0;
  for (const it of q.cargo) if (S.orders.includes(it.o)) { deliver(null, it, ln); n += it.n; }
  q.cargo = []; q.n = 0;
  EV.push({ t: 'linearrive', id, n, coins: Math.round(S.stats.earned - before), x: tw.x, y: tw.y });
}
const dockWaiting = id => { let n = 0; for (const it of lineQ(id).dock) n += it.n; return n; };

// ---------------------------------------------------------------- the train, the boats and the ferry
const TRAIN_LEN = 400, TRAIN_SPD = 340;
function along(ph, s) {
  s = clamp(s, 0, ph.len); const c = ph.cum; let lo = 1, hi = c.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (c[m] < s) lo = m + 1; else hi = m; }
  const a = ph.pts[lo - 1], b = ph.pts[lo], t = (s - c[lo - 1]) / ((c[lo] - c[lo - 1]) || 1);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: Math.atan2(b.y - a.y, b.x - a.x) };
}
function updateTrain(dt) {
  const tr = RT.train, rl = W.rail, open = lineOpen('rail');
  if (tr.state !== 'run') {
    tr.v = 0; tr.t -= dt;
    if (tr.state === 'yard' && open) loadLine(tr, 'rail');
    if (tr.t <= 0) { tr.dir = tr.state === 'yard' ? 1 : -1; tr.state = 'run'; const p = along(rl, tr.s); EV.push({ t: 'trainhorn', x: p.x, y: p.y }); }
  } else {
    const left = tr.dir > 0 ? rl.len - tr.s : tr.s - TRAIN_LEN, want = Math.min(TRAIN_SPD, Math.sqrt(2 * 110 * Math.max(0, left)) + 14);
    tr.v += clamp(want - tr.v, -400 * dt, 95 * dt); tr.s += tr.dir * tr.v * dt;
    if (left <= 2) {
      tr.s = tr.dir > 0 ? rl.len : TRAIN_LEN; tr.v = 0;
      if (tr.dir > 0) { tr.state = 'halt'; tr.t = 13; unloadLine(tr, 'rail'); } else { tr.state = 'yard'; tr.t = open ? 26 : rand(40, 80); }
    }
  }
  for (const g of rl.gates) {
    const run = tr.state === 'run', ahead = tr.dir > 0 ? g.s - tr.s : (tr.s - TRAIN_LEN) - g.s, past = tr.dir > 0 ? (tr.s - TRAIN_LEN) - g.s : g.s - tr.s;
    g.want = run && ahead < 1250 && past < 90 ? 1 : 0;
  }
}
function updateVessel(vs, dt) {
  const open = lineOpen(vs.id), ph = W.sea[vs.id], g = W.lift, spd = vs.id === 'ship' ? 190 : 155;
  if (vs.id === 'ship' && !open) return;
  if (vs.state === 'quay' || vs.state === 'town') {
    vs.v = 0; vs.t -= dt;
    if (vs.state === 'quay' && open) loadLine(vs, vs.id);
    if (vs.t <= 0 && (vs.state === 'town' || !open || vs.cargo.length)) { vs.dir = vs.state === 'quay' ? 1 : -1; vs.state = 'sail'; const p = along(ph, vs.s); EV.push({ t: 'shiphorn', x: p.x, y: p.y }); }
    return;
  }
  const left = vs.dir > 0 ? ph.len - vs.s : vs.s; let want = Math.min(spd, Math.sqrt(2 * 40 * Math.max(0, left)) + 10);
  if (g) { const da = vs.dir > 0 ? g.s - vs.s : vs.s - g.s; if (da > -210 && da < 640) { g.want = 1; if (da > 0 && da < 300 && g.up < 0.95) want = 0; } }
  vs.v += clamp(want - vs.v, -160 * dt, 50 * dt); vs.s += vs.dir * vs.v * dt;
  if (left <= 2) {
    vs.v = 0;
    if (vs.dir > 0) { vs.s = ph.len; vs.state = 'town'; vs.t = 9; if (open) unloadLine(vs, vs.id); }
    else { vs.s = 0; vs.state = 'quay'; vs.t = open ? 12 : rand(110, 200); }
  }
}
function updateGates(dt) {
  for (const g of W.gates) {
    if (g.k === 'lift') {
      g.shut = g.want || g.up > 0.04 ? 1 : 0; g.shutT = g.shut ? g.shutT + dt : 0;
      const to = g.want && g.shutT > 2.4 ? 1 : 0; if (to > g.up && g.up === 0) EV.push({ t: 'bridgebell', x: g.x, y: g.y });
      g.up = clamp(g.up + (to > g.up ? dt / 2.4 : -dt / 2), 0, 1);
    } else { if (g.want && !g.shut) EV.push({ t: 'xingbell', x: g.x, y: g.y }); g.shut = g.want; g.up = clamp(g.up + (g.shut ? dt / 0.7 : -dt / 0.7), 0, 1); }
    g.want = g.k === 'lift' ? 0 : g.want;
  }
}
function updateFerry(dt) {
  const f = RT.ferry; if (!f) return;
  if (f.t > 0) { f.t -= dt; f.v = 0; return; }
  const ph = W.ferry, left = f.dir > 0 ? ph.len - f.s : f.s, want = Math.min(120, Math.sqrt(2 * 30 * Math.max(0, left)) + 8);
  f.v += clamp(want - f.v, -120 * dt, 40 * dt); f.s += f.dir * f.v * dt;
  if (left <= 2) { f.s = f.dir > 0 ? ph.len : 0; f.dir = -f.dir; f.t = 10; }
}
// the ambulance: parked at the hospital until there is a call. Everyone on its road pulls in to the kerb.
function updateAmbulance(dt) {
  if (RT.bot || !CARS.length || !W.cust.c14) return;
  let am = RT.amb;
  if (!am) { const v = mkVeh('ambulance', '#fbfbf6', false), n = W.nodes[W.cust.c14.node]; v.vmax = 215; v.x = n.x; v.y = n.y + 18; v.node = n.id; v.amb = true; am = RT.amb = { v, state: 'home', t: rand(70, 150) }; }
  const v = am.v; if (!CARS.includes(v)) CARS.unshift(v);
  v.pause = 1e9;
  if (am.state === 'home' || am.state === 'scene') {
    am.t -= dt; if (am.t > 0 || v.route) return;
    if (am.state === 'home') {
      destLists(); let to = pick(DEST.city), tries = 0; while (to === v.node && tries++ < 6) to = pick(DEST.city);
      if (to === v.node) { am.t = 20; return; }
      am.from = v.node; am.state = 'call'; v.siren = true; v.node = to;
      driveTo(v, am.from, to, { kerb: true, aware: true }, () => { am.state = 'scene'; am.t = 8; v.siren = false; });
      EV.push({ t: 'siren', x: v.x, y: v.y }); am.sT = 2.2;
    } else {
      const from = v.node; v.node = W.cust.c14.node; am.state = 'back';
      driveTo(v, from, v.node, { kerb: true, aware: true }, () => { am.state = 'home'; am.t = rand(140, 300); });
    }
    if (!v.route) { am.state = 'home'; am.t = 30; v.siren = false; }
    return;
  }
  if (!v.siren) return;
  am.sT -= dt; if (am.sT <= 0) { am.sT = 2.2; EV.push({ t: 'siren', x: v.x, y: v.y }); }
  // clear the road ahead
  const pull = (list, test) => { if (list) for (const o of list) if (o !== v && test(o)) { if (o.mine && !(o.pull > 0)) S.stats.amb++; o.pull = 1.3; } };
  if (v.ek) {
    const lane = W.lanes[v.ek]; pull(EK.get(v.ek), o => o.rem < v.rem && v.rem - o.rem < 380);
    if (v.rem < 300) {
      W.nodes[lane.to].amb = S.t + 1.2;
      const r = v.route; for (let i = v.ri; i < r.length; i++) if (r[i].ek && r[i].ek !== v.ek) { const nl = W.lanes[r[i].ek]; pull(EK.get(nl.id), o => nl.len - o.rem < 260); break; }
    }
  }
}

// ---------------------------------------------------------------- slotting and the cold room
const coldRows = () => Math.min(RT.L.rows, upLv('cool'));
const isCold = slot => slotCR(slot)[1] < coldRows();
function slotDist(slot) {
  const st = rackStand({ slot }), H = RT.L.H; let d = 0;
  for (const s of [0, (H / 2) | 0, H - 1]) { const sp = stageStand(s); d += tileDist(st.tx, st.ty, sp.tx, sp.ty); }
  return d / 3;
}
const recOf = p => (S.stats.rec[p] || 0) + 0.02 * (PROD[p].i + 1);
// the best place for every rack: fruit in the cold room first, then the fastest sellers nearest the staging floor
function slotPlan() {
  const racks = S.racks.filter(r => slotOpen(r.slot)); if (racks.length < 2) return null;
  const per = {}; for (const r of racks) { const p = r.next || r.p; per[p] = (per[p] || 0) + 1; }
  const wt = r => { const p = r.next || r.p; return recOf(p) / per[p]; };
  const slots = allSlots().filter(s => !roomAt(s)).map(s => ({ s, d: slotDist(s), cold: isCold(s) })).sort((a, b) => a.d - b.d || a.s - b.s);
  const items = racks.slice().sort((a, b) => wt(b) - wt(a) || a.slot - b.slot), plan = new Map(), used = new Set();
  const take = (r, list) => { const sl = list.find(q => !used.has(q.s)); if (!sl) return false; used.add(sl.s); plan.set(r, sl.s); return true; };
  if (coldRows() > 0) { const cold = slots.filter(q => q.cold); for (const r of items) if (PROD[r.next || r.p].cat === 'fruit') take(r, cold); }
  for (const r of items) if (!plan.has(r)) take(r, slots);
  const dOf = {}; for (const q of slots) dOf[q.s] = q.d;
  let now = 0, best = 0, tot = 0, moves = 0, coldNow = 0, coldBest = 0;
  for (const r of racks) { const k = wt(r), fruit = PROD[r.next || r.p].cat === 'fruit'; tot += k; now += k * dOf[r.slot]; best += k * dOf[plan.get(r)]; if (plan.get(r) !== r.slot) moves++; if (fruit && isCold(r.slot)) coldNow++; if (fruit && isCold(plan.get(r))) coldBest++; }
  return { plan, now: now / tot, best: best / tot, moves, coldNow, coldBest };
}
function worthReslot(pl) { return !!pl && pl.moves > 0 && (pl.best < pl.now * 0.97 || pl.coldBest > pl.coldNow); }
// everybody puts down what they are holding and goes back to their spot
function resetFloor() {
  for (const w of S.workers) if (!w.out && w.pend) { for (const st of w.pend) if (st.taken) for (const l of st.o.lines) { const k = st.taken[l.p] || 0; l.ld -= k; l.st += k; } w.pend = null; }
  for (const w of S.workers.concat(RT.sups)) { if (w.out) continue; w.steps = null; w.phase = null; w.pose = null; w.path = []; if (w.carry) dropCarry(w); const p = idleSpot(w); w.x = p.x; w.y = p.y; w.think = 0.6; if (w.veh) makeWorkerVeh(w); }
  for (const o of S.orders) { o.picker = null; for (const l of o.lines) { l.cl = 0; l.as = l.st + l.ld + l.dn; } }
  for (const r of S.racks) { r.res = 0; r.inc = 0; }
  for (const t of RT.trucks) t.res = 0;
  plusReset();
}
function reslot() {
  if (!S.sups.pick) return false;
  const pl = slotPlan(); if (!worthReslot(pl)) return false;
  resetFloor();
  for (const [r, s] of pl.plan) { r.slot = s; r.bump = 1; }
  buildSite();
  EV.push({ t: 'reslot', moves: pl.moves });
  return true;
}

// ---------------------------------------------------------------- the night shift
// While the game is closed the night crew keeps a little trade going. Worked out once, when a company is opened.
function nightShift() {
  if (!S.savedAt || S.playTime < 600) return null;
  const away = (Date.now() - S.savedAt) / 1000; if (!(away > 900)) return null;
  const hist = S.stats.hist.slice(-90); if (!hist.length) return null;
  const perSec = hist.reduce((a, b) => a + b, 0) / hist.length / 10; if (!(perSec > 0)) return null;
  const hours = Math.min(NIGHT_HOURS, away / 3600), share = NIGHT_SHARE * (1 + upLv('night'));
  const coins = Math.round(perSec * hours * 3600 * share); if (coins < 1) return null;
  S.coins += coins; S.stats.earned += coins; S.stats.night += coins; S.stats.nights++;
  const per = S.stats.earned / Math.max(1, S.stats.cases), cases = Math.max(1, Math.round(coins / Math.max(0.5, per)));
  const team = S.workers.filter(w => w.st), bag = []; for (const w of team) for (let n = 0; n < 1 + Math.min(6, Math.floor(Math.sqrt(w.st.n) / 12)); n++) bag.push(w);
  const best = bag.length ? pick(bag) : null;
  // one thing that went wrong, taken from how the company really stands
  const wrong = [];
  for (const p in S.farms) if (capOf(p) > 0 && stockOf(p) <= 0) wrong.push({ icon: p, text: `The ${PROD[p].name.toLowerCase()} ran out before dawn. A bigger farm truck or another rack would keep them on the shelf.` });
  const tired = S.workers.find(w => wears(w) && w.wear >= 0.7); if (tired && !S.mech) wrong.push({ icon: 'spanner', text: `${tired.name}'s ${VEH[tired.vl].name.toLowerCase()} was coughing all night. It is due a service.` });
  const st = S.stats, tot = st.onTime + st.late; if (tot > 20 && st.late / tot > 0.2) wrong.push({ icon: 'clock', text: 'A few orders went out late again. Another driver, or a Dispatcher, would take the strain.' });
  if (S.sups.pick && worthReslot(slotPlan())) wrong.push({ icon: 'rack', text: 'The pickers were walking the long way round. The Floor Supervisor would like to re-slot the racks.' });
  if (isWet()) wrong.push({ icon: 'rain', text: 'It rained from two till five, and the bikes came back soaked.' });
  const silly = ['A fox got into the yard, and was politely shown out.', 'The radio in the break room is stuck on polka again.', 'Somebody left the cold room door open. The lettuce did not mind.', 'The night crew drank all the cocoa.', 'A crate of ' + PROD[pick(Object.keys(S.farms))].name.toLowerCase() + ' was found asleep behind the lockers.'];
  const trouble = wrong.length && Math.random() < 0.8 ? pick(wrong) : { icon: 'moon', text: pick(silly) };
  return RT.away = { hours, coins, cases, share, best: best ? { name: best.name, head: best.head, role: best.role } : null, trouble };
}

// ---------------------------------------------------------------- stories for the scrapbook
const maxRun = () => { let n = 0; for (const id in S.cust) n = Math.max(n, S.cust[id].run || 0); return n; };
const maxDoorsKnown = () => { let n = 0; for (const w of S.workers) if (w.role === 'drive') n = Math.max(n, doorsKnown(w)); return n; };
const TALES = [
  { id: 'so1', name: 'Regular as clockwork', text: 'The first standing order went out on time.', icon: 'clock', have: () => S.stats.so, need: 1 },
  { id: 'so100', name: 'Set your watch by us', text: 'A hundred standing orders, every one on time.', icon: 'clock', have: () => S.stats.so, need: 100 },
  { id: 'run15', name: 'Fifteen mornings running', text: 'One regular has had fifteen standing orders in a row without a miss.', icon: 'heart', have: maxRun, need: 15 },
  { id: 'fav5', name: 'Nothing is too much trouble', text: 'Five favours done for the regulars.', icon: 'gift', have: () => S.stats.favours, need: 5 },
  { id: 'know1', name: 'Round the back', text: 'A driver has learned the quick way in at a customer\'s door.', icon: 'door', have: maxDoorsKnown, need: 1 },
  { id: 'know10', name: 'Knows every doorbell', text: 'One driver knows ten doors by heart.', icon: 'door', have: maxDoorsKnown, need: 10 },
  { id: 'rain', name: 'Come rain', text: 'Five hundred cases delivered in the wet.', icon: 'rain', have: () => S.stats.rain, need: 500 },
  { id: 'storm', name: 'Or come thunder', text: 'A delivery made in the middle of a thunderstorm.', icon: 'storm', have: () => S.stats.storm, need: 1 },
  { id: 'rainbow', name: 'After the rain', text: 'The clouds broke, and there was a rainbow over the depot.', icon: 'rainbow', have: () => S.stats.rainbow, need: 1 },
  { id: 'night', name: 'While you were away', text: 'The night crew handed in their first report.', icon: 'moon', have: () => S.stats.nights, need: 1 },
  { id: 'grow3', name: 'New neighbours', text: 'The city has grown three times since you opened.', icon: 'city', have: () => S.grow, need: 3 },
  { id: 'grow8', name: 'The city that fruit built', text: 'Every empty lot in the city has been built on.', icon: 'city', have: () => S.grow, need: 8 },
  { id: 'bridge', name: 'Bridge up!', text: 'One of your drivers waited while the bridge lifted for a boat.', icon: 'anchor', have: () => S.stats.bridge, need: 1 },
  { id: 'xing', name: 'Mind the train', text: 'One of your drivers stopped at the level crossing.', icon: 'train', have: () => S.stats.xing, need: 1 },
  { id: 'amb', name: 'Make way', text: 'One of your drivers pulled over for the ambulance.', icon: 'cross', have: () => S.stats.amb, need: 1 },
  { id: 'boat', name: 'Slow boat to the harbour', text: 'A thousand cases sent down the river by barge.', icon: 'anchor', have: () => S.stats.byLine.boat, need: 1000 },
  { id: 'rail', name: 'Full steam', text: 'Five thousand cases sent out on the goods train.', icon: 'train', have: () => S.stats.byLine.rail, need: 5000 },
  { id: 'ship', name: 'Round the point', text: 'Twenty thousand cases sent to the sands by coaster.', icon: 'anchor', have: () => S.stats.byLine.ship, need: 20000 },
  { id: 'service', name: 'Purring', text: 'Ten services done in the garage.', icon: 'spanner', have: () => S.stats.services, need: 10 },
  { id: 'ev', name: 'Whisper quiet', text: 'A vehicle has gone over to electric drive.', icon: 'bolt', have: () => S.workers.filter(w => w.mods && w.mods.ev).length, need: 1 },
  { id: 'cold', name: 'Crisp', text: 'A thousand cases of fruit picked from the cold room.', icon: 'snow', have: () => S.stats.cold, need: 1000 },
  { id: 'voyage', name: 'A second city', text: 'The company crossed the water and opened in a new city.', icon: 'map', have: () => S.carry.maps, need: 1 },
];
function checkTales() { for (const t of TALES) if (!S.tales[t.id] && (t.have() || 0) >= t.need) { S.tales[t.id] = Math.floor(S.day) + 1; EV.push({ t: 'tale', id: t.id }); } }

// ---------------------------------------------------------------- a second city
// Once the first is won, the company can cross the water. The slot becomes the new company; the scrapbook, the
// livery and the founder's good name come along.
function voyage(keepsake) {
  if (!S.won) return false;
  const perks = ((S.carry && S.carry.perks) || []).concat(keepsake && PERKS[keepsake] && !perk(keepsake) ? [keepsake] : []);
  const keep = { slot: S.slot, created: S.created, playTime: S.playTime, badges: S.badges, sights: S.sights, tales: S.tales, livery: S.livery, crates: S.crates, maps: (S.carry.maps || 0) + 1, nights: S.stats.nights };
  newGame(keep.slot, (S.map + 1) % MAPS.length);
  S.created = keep.created; S.playTime = keep.playTime; S.badges = keep.badges; S.sights = keep.sights; S.tales = keep.tales; S.livery = keep.livery; S.crates = keep.crates;
  S.carry = { maps: keep.maps, perks }; plusMode(); S.stats.nights = keep.nights; S.coins = perks.includes('purse') ? 5000 : 400; applyLivery();
  EV.push({ t: 'voyage', map: S.map });
  return true;
}

// ---------------------------------------------------------------- one step of time for all of the above
function updateMore(dt) {
  updateWeather(dt);
  updateRegulars(dt);
  updateGarage(dt);
  updateTrain(dt);
  updateVessel(RT.ves.boat, dt); updateVessel(RT.ves.ship, dt);
  updateGates(dt);
  if (!RT.bot) { updateFerry(dt); updateAmbulance(dt); }
  RT.moreT -= dt; if (RT.moreT <= 0) { RT.moreT = 2.5; updateGrowth(); checkTales(); const rec = S.stats.rec; for (const p in rec) rec[p] *= 0.996; }
}
;(window.__stage = window.__stage || []).push('more.js loaded');
