// Minifolk Market Run — the company itself: the warehouse floor, the team, trucks in and deliveries out, orders, money.
'use strict';

let S = null;                 // everything that is saved
const EV = [];                // things that just happened, for the picture and the sound
const RT = { grid: null, L: null, rackAt: {}, dist: new Map(), trucks: [], sups: [], doorUse: [], stageUse: [], think: 0, rate: 0, minAcc: 0, minT: 0, bot: false };

const lotX = lx => (LX0 + lx) * T, lotY = ly => (LY0 + ly) * T;
const upLv = id => (S.up[id] || 0);
const rackCap = r => Math.round(RACK_CAP[r.lv] * (1 + 0.12 * upLv('stack')) * (1 + 0.2 * upLv('highbay')));
const slotCR = s => [s % 16, (s / 16) | 0];
const workersOf = role => S.workers.filter(w => w.role === role);
const countOf = role => { let n = 0; for (const w of S.workers) if (w.role === role) n++; return n; };

// ---------------------------------------------------------------- a new company
function newGame(slot, map, mode) {
  S = {
    v: 4, slot, created: Date.now(), savedAt: 0, playTime: 0, t: 0, day: 0.32,
    coins: 40, level: 0, lvCases: 0, lvNew: 0, lvTown: {}, won: false, crates: 0, crateN: 0,
    stats: { earned: 0, cases: 0, orders: 0, onTime: 0, late: 0, put: 0, byProd: {}, hist: [], tips: 0, big: 0, detours: 0, events: 0 },
    stage: 0, doors: 1, farms: { apple: { lv: 0, trucks: 1, g: 0 } }, racks: [{ slot: 1, p: 'apple', lv: 0, stock: 10 }],
    workers: [], sups: { recv: 0, pick: 0, drive: 0 }, up: {}, cust: { c0: { signed: true, stars: 0, done: 0, next: 9, open: 0 } },
    orders: [], nextOrder: 1, towns: {}, quest: { i: 0, gen: null }, nextId: 1, seen: {},
    badges: {}, sights: {}, bigT: 300, evT: 200, gift: '', streak: 0,
  };
  S.map = map || 0; S.mode = mode || { id: 'classic' }; v3Defaults(S); v4Defaults(S, true); v5Defaults(S, true);
  addWorker('recv'); addWorker('pick'); addWorker('drive'); addWorker('desk');
  initRuntime(true);
}
function addWorker(role, extra) {
  const heads = Object.keys(S.farms), w = Object.assign({ id: S.nextId++, role, name: pick(NAMES), head: pick(heads), vl: 0, know: {}, wear: 0, mods: {} }, extra || {});
  const used = new Set(S.workers.map(x => x.name)); for (let i = 0; i < 30 && used.has(w.name); i++) w.name = pick(NAMES);
  S.workers.push(w);
  if (typeof plusHire === 'function') plusHire(w);
  return w;
}
function initWorker(w, x, y) {
  w.x = x; w.y = y; w.face = Math.PI / 2; w.path = []; w.steps = null; w.si = 0; w.phase = null; w.act = 0; w.actMax = 0; w.pose = null; w.carry = null;
  w.think = Math.random() * 0.5; w.idleT = 2 + Math.random() * 4; w.bob = Math.random() * 9; w.moving = false; w.sup = false; w.out = false; w.trip = null; w.dropT = 0; w.pop = 0;
  w.ox = (hash2(w.id, 3, 1) - 0.5) * 12; w.oy = (hash2(w.id, 5, 2) - 0.5) * 9;
  if (!w.st) w.st = { n: 0, trips: 0 };
}

// ---------------------------------------------------------------- saving and loading
function serialize() {
  const racks = S.racks.map(r => ({ slot: r.slot, p: r.p, lv: r.lv, stock: r.stock, next: r.next || undefined, lots: r.lots }));
  const at = {}; racks.forEach(r => { at[r.slot] = r; });
  // cases in a worker's hands go back where they came from, or on to where they were going
  for (const w of S.workers) if (w.carry && w.steps) for (const k of w.carry.list || []) if (at[k.slot] && at[k.slot].p === k.p) at[k.slot].stock = Math.min(rackCap(at[k.slot]), at[k.slot].stock + k.n);
  return JSON.stringify({
    v: S.v, slot: S.slot, created: S.created, savedAt: Date.now(), playTime: S.playTime, t: S.t, day: S.day,
    coins: S.coins, level: S.level, lvCases: S.lvCases, lvNew: S.lvNew, lvTown: S.lvTown, won: S.won, crates: S.crates, crateN: S.crateN,
    stats: S.stats, stage: S.stage, doors: S.doors, farms: S.farms, racks,
    workers: S.workers.map(w => ({ id: w.id, role: w.role, name: w.name, head: w.head, vl: w.vl, town: w.town, hl: w.hl, st: w.st, know: w.know, wear: w.wear ? Math.round(w.wear * 1000) / 1000 : 0, mods: w.mods, trait: w.trait, gr: w.gr || 0, promo: w.promo ? 1 : 0 })),
    sups: S.sups, up: S.up, cust: S.cust,
    orders: S.orders.map(o => ({ id: o.id, c: o.c, t0: o.t0, due: o.due, town: o.town, n: o.n, big: o.big || undefined, so: o.so || undefined, fav: o.fav || undefined, raw: o.raw || undefined, ct: o.ct || undefined, wrong: o.wrong || undefined, chk: o.chk || undefined, slot: -1, lines: o.lines.map(l => ({ p: l.p, q: l.q, st: l.st + l.ld, dn: l.dn, cold: l.cold || undefined, fx: l.fx })) })),
    nextOrder: S.nextOrder, towns: S.towns, quest: S.quest, nextId: S.nextId, seen: S.seen,
    badges: S.badges, sights: S.sights, bigT: S.bigT, evT: S.evT, gift: S.gift, streak: S.streak,
    map: S.map, wx: S.wx, grow: S.grow, tgrow: S.tgrow, lines: S.lines, mech: S.mech, livery: S.livery, tales: S.tales, favT: S.favT, carry: S.carry,
    leads: S.leads, talks: S.talks, office: S.office,
    rooms: S.rooms.map(r => ({ slot: r.slot, lv: r.lv, lots: r.lots.map(l => [l[0], l[1], l[2]]) })), forks: S.forks, slips: S.slips, leadNames: S.leadNames, rival: S.rival, tender: S.tender, mode: S.mode, plus: S.plus,
  });
}
function saveGame() {
  if (!S || S.slot < 0) return false;
  let json; try { json = serialize(); } catch (e) { console.error(e); return false; }
  try { localStorage.setItem(SAVE_KEY(S.slot), json); S.savedAt = Date.now(); return true; } catch (e) { console.error(e); return false; }
}
function readSlot(slot) { try { const raw = localStorage.getItem(SAVE_KEY(slot)); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
function deleteSlot(slot) { try { localStorage.removeItem(SAVE_KEY(slot)); } catch (e) { } }
function loadGame(slot, data) {
  const d = data || readSlot(slot); if (!d || !d.workers || !d.racks) return false;
  d.slot = slot;
  d.stats = Object.assign({ earned: 0, cases: 0, orders: 0, onTime: 0, late: 0, put: 0, byProd: {}, hist: [], tips: 0, big: 0, detours: 0, events: 0 }, d.stats);
  // a company from before 0.2: the map and the list of levels have both grown since
  if ((d.v || 1) < 2) { d.v = 2; d.won = false; d.crateN = 0; }
  v3Defaults(d); v4Defaults(d, false); v5Defaults(d, false);
  d.badges = d.badges || {}; d.sights = d.sights || {}; d.bigT = d.bigT == null ? 300 : d.bigT; d.evT = d.evT == null ? 120 : d.evT; d.gift = d.gift || ''; d.streak = d.streak || 0;
  d.level = Math.min(d.level, LEVEL_MAX); if (d.level >= LEVEL_MAX) d.won = true;
  for (const p in d.farms) { if (!PROD[p]) delete d.farms[p]; else d.farms[p].g = d.farms[p].g || 0; }
  d.workers = d.workers.filter(w => w.role !== 'haul' || TOWN[w.town]);
  d.lvTown = d.lvTown || {}; d.seen = d.seen || {}; d.quest = d.quest || { i: 0, gen: null }; d.towns = d.towns || {}; d.up = d.up || {};
  d.racks = d.racks.filter(r => PROD[r.p]);
  for (const o of d.orders) for (const l of o.lines) { l.as = l.st + l.dn; l.cl = 0; l.ld = 0; }
  d.orders = d.orders.filter(o => CUST[o.c] && o.lines.every(l => PROD[l.p]));
  for (const id in d.cust) if (d.cust[id].open && !d.orders.some(o => o.id === d.cust[id].open)) d.cust[id].open = 0;
  S = d;
  initRuntime(false);
  // orders that already had cases staged get their place on the staging floor back
  for (const o of S.orders) if (o.lines.some(l => l.st > 0)) { const s = freeStage(); if (s >= 0) { o.slot = s; RT.stageUse[s]++; } else { for (const l of o.lines) { l.as -= l.st; l.st = 0; } } }
  return true;
}
function initRuntime(fresh) {
  if ((S.map || 0) !== W.map) { genWorld(S.map || 0); CARS.length = 0; PEDS.length = 0; if (typeof applyQuality === 'function') { flushChunks(); applyQuality(); } }
  RT.trucks = []; RT.sups = []; RT.dist.clear(); RT.rate = 0; RT.minAcc = 0; RT.minT = 0; RT.think = 0; RT.dispT = 0; RT.mileT = 0; RT.wx = 1;
  resetEvents();
  // The streets keep a few times on the clock of whichever company was open last. Wipe them, or a company with a
  // younger clock finds a junction still held for an ambulance that passed hours ago, and cars frozen at stop signs.
  for (const n of W.nodes) n.amb = 0;
  if (typeof CARS !== 'undefined') for (const v of CARS) { v.arr = -1; v.go = 0; v.honk = 0; v.stuck = 0; }
  for (const r of S.racks) { r.res = 0; r.inc = 0; r.bump = 0; }
  buildSite();
  RT.doorUse = []; RT.stageUse = new Array(RT.L.H).fill(0);
  for (const o of S.orders) { o.picker = null; o.bump = 0; }
  clearCompanyVehicles();
  for (const w of S.workers) { const p = idleSpot(w); initWorker(w, p.x, p.y); if (w.role === 'drive' || w.role === 'haul' || fieldRole(w.role)) makeWorkerVeh(w); }
  for (const p in S.farms) syncFarmTrucks(p, true);
  recomputeSup();
  initMore();
  initOffice();
  initPlus();
}

// ---------------------------------------------------------------- numbers that come from improvements
const carryOf = role => UPG[role + '_carry'].vals[upLv(role + '_carry')];
function walkSpeed(w) { const r = w.role === 'haul' ? 'drive' : w.role; return plusSpeed(w) * WALK * (1 + 0.12 * upLv(r + '_speed')) * (1 + 0.04 * upLv('coffee')) * (1 + 0.03 * badgeOf(w)) * (w.carry && w.carry.n > 12 ? 0.92 : 1); }
// a team member's own record: cases handled, and a badge at each of these
const WBADGE = [200, 2000, 20000];
const badgeOf = w => { const n = w.st ? w.st.n : 0; return n >= WBADGE[2] ? 3 : n >= WBADGE[1] ? 2 : n >= WBADGE[0] ? 1 : 0; };
function credit(w, n) { if (!w.st) w.st = { n: 0, trips: 0 }; const b = badgeOf(w); w.st.n += n; if (badgeOf(w) > b) { if (w.veh) w.veh.vmax = vehSpeed(w); EV.push({ t: 'badge', w, lv: badgeOf(w), x: w.out && w.veh ? w.veh.x : w.x, y: w.out && w.veh ? w.veh.y : w.y }); } }
const masteryOf = p => { const n = S.stats.byProd[p] || 0; return n >= MASTERY[2] ? 3 : n >= MASTERY[1] ? 2 : n >= MASTERY[0] ? 1 : 0; };
// what one case sells for: the farm's grade, your rosettes for it, how it is kept, and whatever the town is in the mood for
function casePrice(p) { const d = PROD[p], f = S.farms[p]; return plusPrice(p) * d.price * (1 + GRADE_PAY * (f ? f.g || 0 : 0)) * (1 + MASTERY_PAY * masteryOf(p)) * (d.cat === 'fruit' ? 1 : 1 + 0.08 * upLv('wash')) * (1 + dealPay() * (f ? f.deal || 0 : 0)); }
const tipRate = () => TIP + 0.05 * upLv('tips') + careTips() + plusTips();
const spiritMult = () => 1 + 0.25 * upLv('spirit');
const graceMult = () => 1 + 0.12 * upLv('grace');
const starNeed = k => Math.max(1, Math.ceil(STAR_AT[k] * (1 - 0.15 * upLv('loyalty'))));
const farmLoadMult = () => Math.pow(0.85, upLv('forecast'));
const dockMult = () => 1 + 0.25 * upLv('recv_dock');
function handleOf(w) { const base = HANDLE * Math.pow(0.85, upLv(w.role + '_hand')) * (w.sup ? 0.8 : 1) * plusHandle(w); return Math.max(0.07, base); }
const loadMult = () => Math.pow(0.82, upLv('drive_load'));
const tuneMult = () => 1 + 0.08 * upLv('drive_tune');
const supCover = () => SUP_COVER + upLv('lead');
function payMult(c) { const cs = S.cust[c.id]; return (1 + 0.1 * upLv('brand')) * (c.town ? TOWN[c.town].mult : 1) * (1 + 0.03 * (cs ? cs.stars : 0)); }
function sizeMult(c) { const cs = S.cust[c.id]; return (1 + STAR_SIZE * (cs ? cs.stars : 0)) * (1 + 0.15 * upLv('catalogue')) * plusSize(c); }
function recomputeSup() {
  for (const role of LEAD_ROLES) { let left = (S.sups[role] || 0) * supCover(); for (const w of S.workers) if (w.role === role) { w.sup = left > 0; left--; } }
  for (const w of S.workers) if (w.role === 'haul') w.sup = true;
  // the leads themselves, walking the floor
  const want = []; for (const role of LEAD_ROLES) for (let k = 0; k < (S.sups[role] || 0); k++) want.push(role + k);
  RT.sups = RT.sups.filter(s => want.includes(s.key));
  for (const key of want) if (!RT.sups.some(s => s.key === key)) {
    const role = key.replace(/\d+$/, ''), s = { key, role, id: 9000 + RT.sups.length, name: (S.leadNames[key] || {}).name || pick(NAMES), head: (S.leadNames[key] || {}).head || pick(Object.keys(S.farms)), lead: true };
    const p = officeRole(role) ? officeDoor() : tileCentre(IX0 + RT.L.W + 2, IY0 + 1); initWorker(s, p.x, p.y); RT.sups.push(s);
  }
}

// ---------------------------------------------------------------- the floor: what is where, and ways to walk
function buildSite() {
  const st = STAGES[S.stage], Wd = st.w, H = st.h;
  RT.L = { W: Wd, H, cols: (Wd - 6) / 2, rows: H / 2, ship: S.stage >= 2 ? [1, H - 1] : [1] };
  const g = RT.grid = new Uint8Array(LW * LH).fill(1), block = (x, y) => { g[y * LW + x] = 0; };
  for (let x = IX0; x < IX0 + Wd; x++) for (let y = 0; y < IY0; y++) block(x, y);                    // the back wall, seen from the front
  RT.rackAt = {};
  for (const r of S.racks) { RT.rackAt[r.slot] = r; const [c, rw] = slotCR(r.slot); block(IX0 + 3 + 2 * c, IY0 + 2 * rw); block(IX0 + 4 + 2 * c, IY0 + 2 * rw); }
  plusSite(block);
  for (let rw = 0; rw < H / 2; rw++) for (let c = 0; c < 2; c++) block(IX0 + Wd - 3 + c, IY0 + 2 * rw);   // staging spots
  for (let x = 0; x < 3; x++) block(IX0 + x, IY0);                                                   // lockers and the lead's desk
  RT.dist.clear(); RT.nav = null;
  const old = RT.stageUse || []; RT.stageUse = new Array(H).fill(0); for (let i = 0; i < Math.min(old.length, H); i++) RT.stageUse[i] = old[i];
}
const inside = (lx, ly) => lx >= IX0 && lx < IX0 + RT.L.W && ly >= IY0 && ly < IY0 + RT.L.H;
const walkable = (lx, ly) => lx >= 0 && ly >= 0 && lx < LW && ly < LH && RT.grid[ly * LW + lx] === 1;
function canStep(x0, y0, x1, y1) {
  if (!walkable(x1, y1)) return false;
  const a = inside(x0, y0), b = inside(x1, y1);
  if (a === b) return true;
  // the only way through a wall is a shipping door, on the east side
  return y0 === y1 && RT.L.ship.includes(y0 - IY0) && Math.max(x0, x1) === IX0 + RT.L.W;
}
const tileCentre = (lx, ly) => ({ x: lotX(lx + 0.5), y: lotY(ly + 0.5) });
const tileOf = (wx, wy) => [clamp(Math.floor(wx / T) - LX0, 0, LW - 1), clamp(Math.floor(wy / T) - LY0, 0, LH - 1)];
// steps from every tile to this one
function distField(tx, ty) {
  const key = ty * LW + tx; let d = RT.dist.get(key); if (d) return d;
  d = new Int16Array(LW * LH).fill(-1); d[key] = 0;
  const q = [key];
  for (let h = 0; h < q.length; h++) {
    const k = q[h], x = k % LW, y = (k / LW) | 0, nd = d[k] + 1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= LW || ny >= LH) continue; const nk = ny * LW + nx; if (d[nk] >= 0 || !canStep(nx, ny, x, y)) continue; d[nk] = nd; q.push(nk); }
  }
  RT.dist.set(key, d);
  return d;
}
const tileDist = (ax, ay, bx, by) => { const v = distField(bx, by)[ay * LW + ax]; return v < 0 ? 999 : v; };
// ---------------------------------------------------------------- walking: straight to the job, round whatever is in the way
// Everything solid on the lot is a box: a run of racks, a wall, a desk. Each box is grown by the room a walker keeps, and
// the corners of the grown boxes are the only places a shortest walk ever turns. So which corner can see which is worked
// out once, whenever the floor changes; a walk is then one straight line if nothing is in the way, and otherwise goes
// from corner to corner by the shortest way round.
const BODY = 9;
function navBoxes() {
  const L = RT.L, B = [], add = (x0, y0, x1, y1) => { B.push(x0 - BODY, y0 - BODY, x1 + BODY, y1 + BODY); };
  const bx0 = lotX(IX0), by0 = lotY(IY0), bx1 = lotX(IX0 + L.W), by1 = lotY(IY0 + L.H);
  for (let y = IY0; y < IY0 + L.H; y++) for (let x = IX0; x < IX0 + L.W; x++) {            // racks, staging pallets, lockers: one box for each run along a row
    if (RT.grid[y * LW + x]) continue;
    let x1 = x; while (x1 < IX0 + L.W && !RT.grid[y * LW + x1]) x1++;
    add(lotX(x), lotY(y), lotX(x1), lotY(y + 1)); x = x1;
  }
  add(bx0, lotY(0), bx1, by0);                                                             // the back wall
  add(bx0 - 1, by0, bx0 + 1, by1); add(bx0, by1 - 1, bx1, by1 + 1);                        // the dock wall (its doors are for trucks) and the front wall
  let y = by0;                                                                             // the delivery wall, with a gap at each shipping door
  for (const r of L.ship.slice().sort((a, b) => a - b)) { const dy = by0 + r * T; if (dy > y) add(bx1 - 1, y, bx1 + 1, dy); y = dy + T; }
  if (y < by1) add(bx1 - 1, y, bx1 + 1, by1);
  if (typeof officeBoxes === 'function') officeBoxes(add);
  return B;
}
function navIn(nav, x, y) { const B = nav.B; let s = null; for (let i = 0; i < B.length; i += 4) if (x > B[i] + 0.3 && x < B[i + 2] - 0.3 && y > B[i + 1] + 0.3 && y < B[i + 3] - 0.3) (s || (s = [])).push(i); return s; }
// is the straight line from a to b clear of every box? (sk, sk2: boxes to overlook, because an end of the line is inside them)
function navClear(nav, ax, ay, bx, by, sk, sk2) {
  const B = nav.B, dx = bx - ax, dy = by - ay;
  for (let i = 0; i < B.length; i += 4) {
    const x0 = B[i] + 0.3, y0 = B[i + 1] + 0.3, x1 = B[i + 2] - 0.3, y1 = B[i + 3] - 0.3;
    if ((ax <= x0 && bx <= x0) || (ax >= x1 && bx >= x1) || (ay <= y0 && by <= y0) || (ay >= y1 && by >= y1)) continue;
    if ((sk && sk.includes(i)) || (sk2 && sk2.includes(i))) continue;
    let t0 = 0, t1 = 1;
    if (dx !== 0) { let a = (x0 - ax) / dx, b = (x1 - ax) / dx; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; }
    if (dy !== 0) { let a = (y0 - ay) / dy, b = (y1 - ay) / dy; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; }
    if (t0 < t1) return false;
  }
  return true;
}
function navMake() {
  const B = navBoxes(), px = [], py = [], ox = [], oy = [], e = 0.7;
  const X0 = lotX(0) + 2, Y0 = lotY(0) + 2, X1 = lotX(LW) - 2, Y1 = lotY(LH) - 2;
  const nav = RT.nav = { B, px, py, ox, oy, N: 0, adj: [], len: [], goals: new Map(), paths: new Map() };
  for (let i = 0; i < B.length; i += 4) for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = (sx < 0 ? B[i] : B[i + 2]) + sx * e, y = (sy < 0 ? B[i + 1] : B[i + 3]) + sy * e;
    if (x < X0 || y < Y0 || x > X1 || y > Y1 || navIn(nav, x, y)) continue;
    px.push(x); py.push(y); ox.push(sx); oy.push(sy); nav.adj.push([]); nav.len.push([]);
  }
  const N = nav.N = px.length;
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (navClear(nav, px[i], py[i], px[j], py[j])) { const d = Math.hypot(px[i] - px[j], py[i] - py[j]); nav.adj[i].push(j); nav.len[i].push(d); nav.adj[j].push(i); nav.len[j].push(d); }
  return nav;
}
// from every corner: how far it is to this spot, and which corner comes next on the way
function navGoal(nav, bx, by) {
  const key = Math.round(bx) + ',' + Math.round(by); let g = nav.goals.get(key); if (g) return g;
  const N = nav.N, d = new Float32Array(N).fill(1e9), nx = new Int16Array(N).fill(-1), done = new Uint8Array(N), sk = navIn(nav, bx, by);
  for (let i = 0; i < N; i++) if (navClear(nav, nav.px[i], nav.py[i], bx, by, sk)) d[i] = Math.hypot(nav.px[i] - bx, nav.py[i] - by);
  for (;;) {
    let u = -1, best = 1e9; for (let i = 0; i < N; i++) if (!done[i] && d[i] < best) { best = d[i]; u = i; }
    if (u < 0) break; done[u] = 1;
    const adj = nav.adj[u], len = nav.len[u]; for (let k = 0; k < adj.length; k++) { const v = adj[k], nd = best + len[k]; if (nd < d[v]) { d[v] = nd; nx[v] = u; } }
  }
  g = { d, nx, sk }; if (nav.goals.size > 900) nav.goals.clear(); nav.goals.set(key, g);
  return g;
}
// the points to walk through from a to b (corners carry ox, oy: the way that leads out from the box they belong to)
function navPath(ax, ay, bx, by) {
  const nav = RT.nav || navMake(), key = Math.round(ax) + ',' + Math.round(ay) + ',' + Math.round(bx) + ',' + Math.round(by);
  let p = nav.paths.get(key);
  if (!p) {
    const g = navGoal(nav, bx, by), skA = navIn(nav, ax, ay); p = [];
    if (!navClear(nav, ax, ay, bx, by, skA, g.sk)) {
      let bi = -1, bd = 1e9;
      for (let i = 0; i < nav.N; i++) { if (g.d[i] >= 1e9) continue; const d = Math.hypot(nav.px[i] - ax, nav.py[i] - ay) + g.d[i]; if (d < bd && navClear(nav, ax, ay, nav.px[i], nav.py[i], skA)) { bd = d; bi = i; } }
      for (let i = bi, n = 0; i >= 0 && n < 99; i = g.nx[i], n++) p.push({ x: nav.px[i], y: nav.py[i], ox: nav.ox[i], oy: nav.oy[i] });
    }
    p.push({ x: bx, y: by });
    if (nav.paths.size > 6000) nav.paths.clear(); nav.paths.set(key, p);
  }
  return p;
}
const navDist = (ax, ay, bx, by) => { let d = 0, x = ax, y = ay; for (const p of navPath(ax, ay, bx, by)) { d += Math.hypot(p.x - x, p.y - y); x = p.x; y = p.y; } return d; };
// the same walk for one particular walker: everyone gives corners a slightly different berth, so they do not all tread one line
function walkPath(w, x, y) {
  const j = w.jit == null ? (w.jit = hash2(w.id || 1, 9, 4) * 8) : w.jit, out = [];
  for (const p of navPath(w.x, w.y, x, y)) out.push(p.ox ? { x: p.x + p.ox * j, y: p.y + p.oy * j } : p);
  return out;
}
const sitePath = (w, tx, ty) => { const c = tileCentre(tx, ty); return walkPath(w, c.x, c.y); };
const stepSpot = s => (s.px != null ? { x: s.px, y: s.py } : tileCentre(s.tx, s.ty));
function stepWalker(w, dt, speed) {
  let left = speed * dt; w.moving = true;
  while (left > 0 && w.path.length) {
    const p = w.path[0], dx = p.x - w.x, dy = p.y - w.y, d = Math.hypot(dx, dy);
    if (d > 0.01) w.face = turnTo(w.face, Math.atan2(dy, dx), dt * 15);
    if (d <= left) { w.x = p.x; w.y = p.y; w.path.shift(); left -= d; } else { w.x += dx / d * left; w.y += dy / d * left; left = 0; }
  }
  w.bob += dt;
}

// where things stand (lot tiles and world points)
function rackStand(r) { const [c, rw] = slotCR(r.slot); return { tx: IX0 + 3 + 2 * c + (r.slot % 2), ty: IY0 + 2 * rw + 1, px: lotX(IX0 + 4 + 2 * c) + ((r.slot * 7) % 5 - 2) * 5, py: lotY(IY0 + 2 * rw + 1) + T * 0.36 }; }
function rackRect(slot) { const [c, rw] = slotCR(slot); return { x: lotX(IX0 + 3 + 2 * c), y: lotY(IY0 + 2 * rw), w: 2 * T, h: T }; }
function slotOpen(slot) { const [c, rw] = slotCR(slot); return c < RT.L.cols && rw < RT.L.rows; }
function allSlots() { const a = []; for (let rw = 0; rw < RT.L.rows; rw++) for (let c = 0; c < RT.L.cols; c++) a.push(rw * 16 + c); return a; }
function stagePos(s) { const c = s % 2, rw = (s / 2) | 0; return { x: lotX(IX0 + RT.L.W - 3 + c + 0.5), y: lotY(IY0 + 2 * rw + 0.86), tx: IX0 + RT.L.W - 3 + c, ty: IY0 + 2 * rw + 1 }; }
function stageStand(s) { const p = stagePos(s); return { tx: p.tx, ty: p.ty, px: p.x, py: lotY(p.ty) + T * 0.34 }; }
const stageCap = () => 1 + upLv('shelves');
function freeStage() { let best = -1; for (let s = 0; s < RT.L.H; s++) if (RT.stageUse[s] < stageCap() && (best < 0 || RT.stageUse[s] < RT.stageUse[best])) best = s; return best; }
function doorPos(d) { return { tx: IX0, ty: IY0 + 2 * d + 1, x: lotX(IX0), y: lotY(IY0 + 2 * d + 1.5) }; }
const maxDoors = () => Math.min(DOORS_MAX, RT.L.H / 2);
function bayOf(w) {
  if (fieldRole(w.role)) return carBay(w);
  if (w.role === 'haul') { const k = workersOf('haul').indexOf(w); return { x: lotX(9 + k * 4.7), y: lotY(16.45), a: 0, tx: Math.floor(9 + k * 4.7), ty: 17, lane: 0 }; }
  const L = RT.L, rows = []; for (let r = 0; r < L.H; r++) if (!L.ship.includes(r)) rows.push(r);
  const ds = workersOf('drive'), b = Math.max(0, ds.indexOf(w)), col = (b / rows.length) | 0, row = rows[b % rows.length], cols = Math.ceil(Math.max(1, ds.length) / rows.length);
  const bx = IX0 + L.W + 1.7 + col * 3.1;
  return { x: lotX(bx), y: lotY(IY0 + row + 0.5), a: Math.PI, tx: Math.floor(bx), ty: IY0 + row, lane: IX0 + L.W + 1.0 + cols * 3.1 + 0.1 };
}
function idleSpot(w) {
  const L = RT.L;
  const near = (tx, ty) => { const c = tileCentre(tx, ty); c.x += (Math.random() - 0.5) * 18; c.y += (Math.random() - 0.5) * 14; return c; };
  if (typeof officeIdle === 'function') { const p = officeIdle(w); if (p) return p; }
  { const p = plusIdle(w, near); if (p) return p; }
  if (w.lead) { const r = w.role; return near(r === 'recv' ? IX0 + 1 : r === 'pick' ? IX0 + 3 + ((Math.random() * L.cols * 2) | 0) : IX0 + L.W - 1, IY0 + 1 + 2 * ((Math.random() * L.rows) | 0)); }
  if (w.role === 'recv') return near(IX0 + 1 + ((Math.random() * 2) | 0), IY0 + 1 + ((Math.random() * (L.H - 1)) | 0));
  if (w.role === 'pick') return near(IX0 + L.W - 1, IY0 + ((Math.random() * L.H) | 0));
  const b = bayOf(w); return { x: b.x + (w.role === 'haul' ? 0 : 6), y: b.y + (w.role === 'haul' ? T * 0.9 : T * 0.42) };
}

// ---------------------------------------------------------------- racks and stock
const racksOf = p => S.racks.filter(r => r.p === p);
const rackRoom = r => r.next ? 0 : rackCap(r) - r.stock - r.inc;
function stockOf(p) { let n = 0; for (const r of S.racks) if (r.p === p) n += r.stock; return n; }
function capOf(p) { let n = 0; for (const r of S.racks) if (r.p === p && !r.next) n += rackCap(r); return n; }
function inboundOf(p) { let n = 0; for (const r of S.racks) if (r.p === p) n += r.inc; for (const t of RT.trucks) if (t.p === p && t.state !== 'farm' && t.state !== 'toFarm') n += t.left; return n; }
function demandOf(p) { let n = 0; for (const o of S.orders) for (const l of o.lines) if (l.p === p) n += l.q - l.as; return n; }

// ---------------------------------------------------------------- farm trucks
function syncFarmTrucks(p, reset) {
  const f = S.farms[p], have = RT.trucks.filter(t => t.p === p);
  for (let k = have.length; k < f.trucks; k++) {
    const t = { p, k, state: 'farm', timer: reset ? 1.5 + k * 6 + PROD[p].i * 0.7 : 2, load: 0, left: 0, res: 0, door: -1, wait: 0, bump: 0 };
    t.veh = mkVeh(farmVehKind(p), PROD[p].col, true); t.veh.own = 'farm';
    parkAtFarm(t); RT.trucks.push(t);
  }
  for (const t of have) { const kind = farmVehKind(p); if (t.veh.kind !== kind) { t.veh.kind = kind; t.veh.len = VEH_LEN[kind]; } }
}
const farmVehKind = p => 'farm' + Math.min(2, (S.farms[p].lv / 2) | 0);
function padOf(t) { const f = W.farms[t.p].pad, k = t.k; return { x: f.x - Math.cos(f.a) * k * 58, y: f.y - Math.sin(f.a) * k * 58, a: f.a }; }
function parkAtFarm(t) { const p = padOf(t); t.veh.x = p.x; t.veh.y = p.y; t.veh.a = p.a; t.veh.v = 0; t.veh.route = null; }
function wantLoad(t) {
  const cap = capOf(t.p); if (!cap) return 0;
  const K = TRUCK_CAP[S.farms[t.p].lv], room = cap - stockOf(t.p) - inboundOf(t.p), n = Math.min(K, room);
  return n >= Math.max(1, Math.min(K, cap) * (0.4 - 0.08 * upLv('forecast'))) ? n : 0;
}
function updateTrucks(dt) {
  let active = 0; for (const t of RT.trucks) if (t.state === 'toWh' || t.state === 'hold' || t.state === 'docking' || t.state === 'dock') active++;
  for (const t of RT.trucks) {
    if (t.bump > 0) t.bump = Math.max(0, t.bump - dt * 4);
    if (t.state === 'farm') t.timer -= dt;
    else if (t.state === 'hold') { const d = freeDoor(); if (d >= 0) dockTruck(t, d); }
    else if (t.state === 'dock') {
      t.wait += dt;
      if (t.left <= 0 && t.res <= 0) leaveDock(t);
      else if (t.wait > 75 && t.res <= 0 && !racksOf(t.p).some(r => rackRoom(r) > 0)) { t.left = 0; leaveDock(t); }
    }
  }
  RT.dispT -= dt;
  if (RT.dispT <= 0) {
    RT.dispT = 0.4;
    const ready = RT.trucks.filter(t => t.state === 'farm' && t.timer <= 0);
    const most = Math.ceil(S.doors * 1.5) + 1;
    if (ready.length && active < most) {
      // whichever produce is shortest goes first
      // whichever produce is shortest goes first; bare shelves jump the queue, and nobody waits for ever
      const score = t => { const c = capOf(t.p); if (!c) return 9; const have = stockOf(t.p) + inboundOf(t.p); return (have - demandOf(t.p)) / c - (have === 0 ? 1 : 0) + t.timer / 240; };
      ready.sort((a, b) => score(a) - score(b));
      for (const t of ready) { if (active >= most) break; const n = wantLoad(t); if (n > 0) { dispatchTruck(t, n); active++; } }
    }
  }
}
function freeDoor() { for (let d = 0; d < S.doors; d++) if (!RT.doorUse[d]) return d; return -1; }
function dispatchTruck(t, n) {
  t.load = t.left = n; t.res = 0; t.state = 'toWh'; t.wait = 0; t.q = loadQuality(t.p); t.chk = 0; t.qcBy = null;
  const f = W.farms[t.p], pad = padOf(t);
  const q = RT.trucks.filter(o => o !== t && (o.state === 'toWh' || o.state === 'hold')).length % 5;
  driveTo(t.veh, f.node, W.gateW, { head: [], aware: true, tail: [yardPt(1, 17.5), yardPt(3.4 + q * 3.3, 17.5), yardPt(3.4 + q * 3.3, 16.3)] }, () => { t.state = 'hold'; const d = freeDoor(); if (d >= 0) dockTruck(t, d); });
  EV.push({ t: 'truckgo', x: pad.x, y: pad.y });
}
function dockTruck(t, d) {
  RT.doorUse[d] = t; t.door = d; t.state = 'docking';
  const dy = IY0 + 2 * d + 1.5, cx = IX0 - t.veh.len / T / 2 - 0.12;
  const dk = dockMult(); t.veh.lane = 0;
  vehRoute(t.veh, [yardPt(3.4, dy + 0.9, { spd: dk }), yardPt(cx - 0.9, dy, { spd: 0.5 * dk }), yardPt(cx, dy, { rev: true, spd: 0.35 * dk, face: Math.PI })], () => { t.state = 'dock'; t.wait = 0; EV.push({ t: 'docked', x: t.veh.x, y: t.veh.y }); });
  EV.push({ t: 'backup', x: lotX(4), y: lotY(dy) });
}
function leaveDock(t) {
  RT.doorUse[t.door] = null; const dy = IY0 + 2 * t.door + 1.5; t.door = -1; t.state = 'toFarm';
  const f = W.farms[t.p], pad = padOf(t);
  driveTo(t.veh, W.gateW, f.node, { head: [yardPt(1.3, dy, { spd: dockMult() }), yardPt(1.3, 17.5, { spd: dockMult() })], aware: true, tail: [{ x: pad.x, y: pad.y, n: -1, ek: 0, rem: 0, face: pad.a, spd: 0.5 }] }, () => { t.state = 'farm'; t.timer = (5 + Math.random() * 2) * farmLoadMult() * seasonLoad(t.p); parkAtFarm(t); });
  EV.push({ t: 'truckout', x: t.veh.x, y: t.veh.y });
}

// ---------------------------------------------------------------- the team at work
function go(w, steps) { w.steps = steps; w.si = -1; nextStep(w); }
function nextStep(w) {
  w.si++; const s = w.steps && w.steps[w.si];
  if (!s) { w.steps = null; w.phase = null; w.pose = null; return; }
  const p = stepSpot(s); w.path = walkPath(w, p.x, p.y);
  w.phase = 'walk';
}
function updateWorker(w, dt) {
  if (w.pop > 0) w.pop = Math.max(0, w.pop - dt * 3);
  if (w.out) { if (fieldRole(w.role)) updateCall(w, dt); else updateTrip(w, dt); return; }
  w.moving = false;
  if (w.steps) {
    const s = w.steps[w.si];
    if (w.phase === 'walk') {
      if (w.path.length) stepWalker(w, dt, walkSpeed(w));
      else { w.phase = 'act'; w.act = w.actMax = s.dur || 0; w.pose = s.pose || null; if (s.face != null) w.face = s.face; }
    } else {
      w.act -= dt;
      if (w.act <= 0) { w.pose = null; const cur = w.steps; if (s.done) s.done(); if (w.steps === cur) nextStep(w); }
    }
    return;
  }
  if (w.path.length) { stepWalker(w, dt, walkSpeed(w) * 0.8); return; }
  w.think -= dt;
  if (w.think <= 0) {
    w.think = 0.25 + Math.random() * 0.25;
    const got = preJob(w) || (w.role === 'qc' ? findQcJob(w) : w.role === 'check' ? findCheckJob(w) : w.role === 'recv' ? findRecvJob(w) : w.role === 'pick' ? findPickJob(w) : w.role === 'desk' ? findDeskJob(w) : w.role === 'sell' ? findSellJob(w) : w.role === 'buy' ? findBuyJob(w) : findDriveJob(w));
    if (got) return;
  }
  w.idleT -= dt;
  if (w.idleT <= 0) { w.idleT = 5 + Math.random() * 7; const p = idleSpot(w); w.path = walkPath(w, p.x, p.y); }
}
function updateLead(s, dt) {
  s.moving = false; s.sup = true;
  if (s.path.length) { stepWalker(s, dt, WALK * 0.7); return; }
  s.idleT -= dt;
  if (s.idleT <= 0) { s.idleT = 3 + Math.random() * 6; const p = idleSpot(s); s.path = walkPath(s, p.x, p.y); s.pose = null; } else s.pose = s.idleT < 2.5 ? 'note' : null;
}
function addCarry(w, p, n, slot) { if (!w.carry) w.carry = { n: 0, p, list: [] }; w.carry.n += n; w.carry.list.push({ p, n, slot }); }

// receivers: from a docked truck to a rack
function findRecvJob(w) {
  const cands = [];
  for (const t of RT.trucks) { if (t.state !== 'dock' || t.left - t.res <= 0 || qcHold(t)) continue; const racks = racksOf(t.p).filter(r => rackRoom(r) > 0); if (racks.length || roomFor(t.p)) cands.push([t, racks]); }
  if (!cands.length) return false;
  let t, racks;
  if (w.sup) { const sc = c => { const cap = capOf(c[0].p); return (stockOf(c[0].p) - demandOf(c[0].p)) / (cap || 1); }; cands.sort((a, b) => sc(a) - sc(b)); [t, racks] = cands[0]; }
  else [t, racks] = pick(cands);
  { const rm = roomFor(t.p); if (rm && useRoom(t.p, racks)) return recvToRoom(w, t, rm); if (!racks.length) return false; }
  const door = doorPos(t.door);
  // a lead sends them to the nearest rack with room; left alone they wander off to any old one
  const rack = w.sup ? racks.reduce((a, b) => { const sa = rackStand(a), sb = rackStand(b); return tileDist(door.tx, door.ty, sa.tx, sa.ty) <= tileDist(door.tx, door.ty, sb.tx, sb.ty) ? a : b; }) : pick(racks);
  const n = Math.min(recvCarry(w), t.left - t.res, rackRoom(rack)), h = handleOf(w), p = t.p;
  t.res += n; rack.inc += n; w.note = 'Stocking ' + PROD[p].name;
  go(w, [
    { tx: door.tx, ty: door.ty, px: door.x + T * 0.42, py: door.y + (hash2(w.id, 1, 7) - 0.5) * 16, face: Math.PI, dur: 0.25 + n * h, pose: 'reach', done: () => { t.left -= n; t.res -= n; t.bump = 1; addCarry(w, p, n, rack.slot); EV.push({ t: 'unload', x: w.x, y: w.y, n }); } },
    Object.assign(rackStand(rack), { face: -Math.PI / 2, dur: 0.25 + n * h, pose: 'reach', done: () => putAway(w, rack, n, p, t) }),
  ]);
  return true;
}
function putAway(w, rack, n, p, t, ripe) {
  rack.inc = Math.max(0, rack.inc - n); w.carry = null;
  if (rack.p === p && !rack.next) { rack.stock = Math.min(rackCap(rack), rack.stock + n); rack.bump = 1; lotIn(rack, n, t, ripe); }
  rackFlip(rack);
  S.stats.put += n; credit(w, n);
  EV.push({ t: 'put', x: w.x, y: w.y - 30, n, p });
}
// pickers: round the racks for one order, then to its place on the staging floor
function findPickJob(w) {
  const cap = pickCarry(w), [wx, wy] = tileOf(w.x, w.y);
  for (const o of S.orders) {
    if (o.picker || o.raw) continue;                      // not keyed in yet: the floor has not heard of it
    let rem = 0; for (const l of o.lines) rem += l.q - l.as; if (rem <= 0) continue;
    let slot = o.slot; if (slot < 0) { slot = freeStage(); if (slot < 0) continue; }
    const sp = stageStand(slot), stops = []; let room = cap;
    const lines = w.sup ? o.lines : shuffle(o.lines.slice());
    for (const l of lines) {
      let need = l.q - l.as; if (need <= 0 || room <= 0) continue;
      const racks = racksOf(l.p).filter(r => r.stock - r.res > 0); if (!racks.length) continue;
      if (w.sup) racks.sort((a, b) => { const sa = rackStand(a), sb = rackStand(b); return tileDist(sa.tx, sa.ty, sp.tx, sp.ty) - tileDist(sb.tx, sb.ty, sp.tx, sp.ty); }); else shuffle(racks);
      for (const r of racks) { const n = Math.min(need, room, r.stock - r.res); if (n <= 0) continue; stops.push({ r, n, l }); need -= n; room -= n; if (!need || !room) break; }
    }
    if (!stops.length) continue;
    if (o.slot < 0) { o.slot = slot; RT.stageUse[slot]++; }
    o.picker = w.id; w.note = 'Picking for ' + CUST[o.c].name;
    for (const s of stops) { s.r.res += s.n; s.l.as += s.n; }
    // a supervisor plans the walk: nearest rack first, no doubling back. Without one, any order will do.
    let route = stops;
    if (w.sup && stops.length > 1) { route = []; const left = stops.slice(); let cx = wx, cy = wy; while (left.length) { let bi = 0, bd = 1e9; left.forEach((s, i) => { const st = rackStand(s.r), d = tileDist(cx, cy, st.tx, st.ty); if (d < bd) { bd = d; bi = i; } }); const s = left.splice(bi, 1)[0], st = rackStand(s.r); cx = st.tx; cy = st.ty; route.push(s); } }
    else if (!w.sup) shuffle(route);
    const h = handleOf(w); let total = 0;
    const steps = route.map(s => { total += s.n; return Object.assign(rackStand(s.r), { face: -Math.PI / 2, dur: 0.2 + s.n * h, pose: 'reach', done: () => { lotsTake(s.r, s.n, s.l); s.r.stock = Math.max(0, s.r.stock - s.n); s.r.res = Math.max(0, s.r.res - s.n); s.r.bump = 1; if (isCold(s.r.slot) && PROD[s.l.p].cat === 'fruit') { s.l.cold = (s.l.cold || 0) + s.n; S.stats.cold += s.n; } rackFlip(s.r); addCarry(w, s.l.p, s.n, s.r.slot); EV.push({ t: 'pick', x: w.x, y: w.y - 30, n: s.n }); } }); });
    steps.push(Object.assign({}, sp, { face: -Math.PI / 2, dur: 0.3 + total * h * 0.35, pose: 'reach', done: () => {
      for (const s of route) s.l.st += s.n;
      pickErr(w, o, total);
      w.carry = null; o.picker = null; o.bump = 1; credit(w, total);
      EV.push({ t: 'staged', x: w.x, y: w.y - 20, n: total });
      if (allPicked(o)) EV.push({ t: 'ready', x: w.x, y: w.y - 20, o });
    } }));
    go(w, steps);
    return true;
  }
  return false;
}
// a rack that was given new produce changes over once the old stock is gone
function rackFlip(r) { if (r.next && r.stock <= 0 && r.res <= 0 && r.inc <= 0) { r.p = r.next; r.next = null; r.stock = 0; } }
const allPicked = o => o.lines.every(l => l.st + l.ld + l.dn >= l.q);
const orderFree = o => { let n = 0; for (const l of o.lines) n += l.st - l.cl; return n; };
const orderLeft = o => { let n = 0; for (const l of o.lines) n += l.q - l.dn; return n; };

// drivers: load from the staging floor, then out on the road
function vehCap(w) { return Math.round((w.role === 'haul' ? HAUL_CAP[w.hl || 0] : VEH[w.vl].cap) * (1 + 0.1 * upLv('drive_crates'))); }
const vehSpeed = w => (w.role === 'haul' ? HAUL_SPEED : fieldRole(w.role) ? CAR_SPEED : VEH[w.vl].speed) * tuneMult() * (1 + 0.03 * badgeOf(w)) * speedExtra(w);
function findDriveJob(w) {
  const cap = vehCap(w), town = w.role === 'haul' ? w.town : null;
  const cands = S.orders.filter(o => (o.town || null) === town && o.slot >= 0 && orderFree(o) > 0 && (allPicked(o) || orderFree(o) >= cap) && checkOK(o));
  if (!cands.length) return false;
  // the oldest order goes first; a dispatcher fills the rest of the load with drops near it, a driver alone grabs whatever
  const seed = cands[0]; let rest = cands.slice(1);
  if (w.sup) { const sn = W.cust[seed.c].node; rest.sort((a, b) => roadDist(sn, W.cust[a.c].node) - roadDist(sn, W.cust[b.c].node)); } else shuffle(rest);
  const load = []; let room = cap;
  for (const o of [seed].concat(rest)) {
    if (room <= 0) break;
    const items = {}; let n = 0;
    for (const l of o.lines) { const k = Math.min(room - n, l.st - l.cl); if (k > 0) { l.cl += k; items[l.p] = (items[l.p] || 0) + k; n += k; } }
    if (n > 0) { load.push({ o, items, n }); room -= n; }
  }
  if (!load.length) return false;
  const lm = loadMult(), steps = load.slice().sort((a, b) => a.o.slot - b.o.slot).map(st => Object.assign(stageStand(st.o.slot), { face: -Math.PI / 2, dur: 0.3 + st.n * 0.1 * lm, pose: 'reach', done: () => {
    st.taken = {};
    for (const l of st.o.lines) { const k = Math.min(st.items[l.p] || 0, l.st); if (k > 0) { st.taken[l.p] = k; l.st -= k; l.cl = Math.max(0, l.cl - k); l.ld += k; addCarry(w, l.p, k, -1); } }
    st.o.bump = 1; releaseStage(st.o);
    EV.push({ t: 'pick', x: w.x, y: w.y - 20, n: st.n });
  } }));
  const bay = bayOf(w);
  steps.push({ tx: bay.tx, ty: bay.ty, px: bay.x + (w.role === 'haul' ? 0 : 6), py: bay.y + (w.role === 'haul' ? T * 0.9 : T * 0.42), dur: 0.5 + cap * 0.01 * lm, pose: 'reach', face: -Math.PI / 2, done: () => startTrip(w, load) });
  w.pend = load; w.note = 'Loading up for ' + CUST[seed.c].name;
  go(w, steps);
  return true;
}
function releaseStage(o) { if (o.slot >= 0 && allPicked(o) && o.lines.every(l => l.st <= 0)) { RT.stageUse[o.slot] = Math.max(0, RT.stageUse[o.slot] - 1); o.slot = -2; } }
function makeWorkerVeh(w) {
  const kind = w.role === 'haul' ? TOWN[w.town].veh : w.role === 'sell' ? 'repcar' : w.role === 'buy' ? 'buycar' : VEH[w.vl].id;
  if (w.veh) { w.veh.kind = kind; w.veh.len = VEH_LEN[kind]; } else { w.veh = mkVeh(kind, null, true); w.veh.own = w.role; w.veh.w = w; }
  if (!w.out) { const b = bayOf(w); w.veh.x = b.x; w.veh.y = b.y; w.veh.a = b.a; w.veh.route = null; w.veh.v = 0; }
  w.veh.vmax = vehSpeed(w);
}
function startTrip(w, load) {
  w.carry = null; w.out = true; w.steps = null; w.phase = null; w.pend = null;
  let stops = load.filter(s => s.n > 0);
  if (w.sup && stops.length > 1) { const left = stops; stops = []; let at = W.gateN[S.stage]; while (left.length) { let bi = 0, bd = 1e12; left.forEach((s, i) => { const d = roadDist(at, W.cust[s.o.c].node); if (d < bd) { bd = d; bi = i; } }); const s = left.splice(bi, 1)[0]; at = W.cust[s.o.c].node; stops.push(s); } tidyRun(stops); } else shuffle(stops);
  S.stats.runs++; S.stats.drops += stops.length;
  w.trip = { stops, i: 0, at: -1, n: stops.reduce((a, s) => a + s.n, 0) };
  w.veh.cargo = w.trip.n;
  driveLeg(w);
  EV.push({ t: 'depart', x: w.veh.x, y: w.veh.y, kind: w.veh.kind });
}
// a dispatcher looks the round over once more: if going to two stops the other way about is shorter, they swap
function tidyRun(stops) {
  if (stops.length < 3) return;
  const g = W.gateN[S.stage], nd = i => (i < 0 || i >= stops.length ? g : W.cust[stops[i].o.c].node);
  for (let pass = 0, better = true; better && pass < 6; pass++) {
    better = false;
    for (let i = 0; i < stops.length - 1; i++) for (let j = i + 1; j < stops.length; j++) {
      const was = roadDist(nd(i - 1), nd(i)) + roadDist(nd(j), nd(j + 1)), now = roadDist(nd(i - 1), nd(j)) + roadDist(nd(i), nd(j + 1));
      if (now < was - 1) { let a = i, b = j; while (a < b) { const t = stops[a]; stops[a] = stops[b]; stops[b] = t; a++; b--; } better = true; }
    }
  }
}
const roadWise = w => !!(w.sup || S.up.satnav);          // does this driver hear about closed roads before setting off?
function driveLeg(w) {
  const tr = w.trip, b = bayOf(w), haul = w.role === 'haul', v = w.veh, gx = GATE_N(S.stage), aware = roadWise(w);
  if (tr.i < tr.stops.length) {
    const ln = haul ? lineFor(w.town) : null, c = ln ? lineStop(ln) : W.cust[tr.stops[tr.i].o.c], arrive = () => { w.dropT = w.dropMax = ln ? 1.4 + tr.n * 0.012 : (1.1 + tr.stops[tr.i].n * 0.07) * loadMult() * knowMult(w, c); v.dropAt = c; w.toLine = ln; };
    if (tr.at < 0) {
      const out = haul ? [yardPt(b.x / T - LX0 + 2.4, 17.5), yardPt(37.4, 17.5)] : [yardPt(b.lane, b.y / T - LY0, { rev: true, spd: 0.4, face: Math.PI }), yardPt(b.lane, 0.8)].concat(Math.abs(b.lane - gx) > 0.1 ? [yardPt(gx, 0.8)] : []);
      driveTo(v, haul ? W.gateE : W.gateN[S.stage], c.node, { head: out, kerb: true, aware }, arrive);
    } else driveTo(v, tr.at, c.node, { kerb: true, aware }, arrive);
  } else {
    const gate = haul ? W.gateW : W.gateN[S.stage];
    const back = haul ? [yardPt(1, 17.5), yardPt(b.x / T - LX0 - 2.6, 17.5), { x: b.x, y: b.y, n: -1, ek: 0, rem: 0, spd: 0.5, face: 0 }] : [yardPt(gx, 0.8)].concat(Math.abs(b.lane - gx) > 0.1 ? [yardPt(b.lane, 0.8)] : [], [yardPt(b.lane, b.y / T - LY0, { spd: 0.5 }), { x: b.x, y: b.y, n: -1, ek: 0, rem: 0, spd: 0.4, face: Math.PI }]);
    v.cargo = 0;
    driveTo(v, tr.at, gate, { tail: back, aware }, () => { w.out = false; w.trip = null; makeWorkerVeh(w); const p = idleSpot(w); w.x = p.x; w.y = p.y; w.think = 0.2; w.face = Math.PI / 2; });
  }
}
function updateTrip(w, dt) {
  if (w.dropT > 0) {
    w.dropT -= dt;
    if (w.dropT <= 0 && w.toLine) lineHandover(w);
    else if (w.dropT <= 0) { const tr = w.trip, st = tr.stops[tr.i]; deliver(w, st); tr.at = W.cust[st.o.c].node; tr.i++; w.veh.dropAt = null; driveLeg(w); }
  }
}
function deliver(w, st, ln) {
  const o = st.o, c = W.cust[o.c], pm = payMult(c); let coins = 0; if (w) { credit(w, st.n); w.st.trips++; }
  for (const l of o.lines) {
    const k = Math.min(st.items[l.p] || 0, l.ld); if (k <= 0) continue;
    st.items[l.p] = 0; l.ld -= k; l.dn += k; coins += casePrice(l.p) * k * pm * eventPayMult(l.p, c) * linePay(l, c, w) * freshPay(l); S.stats.rec[l.p] = (S.stats.rec[l.p] || 0) + k;
    const m0 = masteryOf(l.p); S.stats.byProd[l.p] = (S.stats.byProd[l.p] || 0) + k;
    if (masteryOf(l.p) > m0) EV.push({ t: 'mastery', p: l.p, lv: masteryOf(l.p), x: c.x, y: c.y - 70 });
    if (S.level < NP && l.p === PRODUCTS[S.level].id) S.lvNew += k;
  }
  S.stats.cases += st.n; S.lvCases += st.n; if (w) w.veh.cargo = Math.max(0, (w.veh.cargo || 0) - st.n);
  delivered(w, st, c, ln);
  if (c.town) S.lvTown[c.town] = (S.lvTown[c.town] || 0) + st.n;
  if (S.won) S.crateN += st.n;
  coins = Math.round(coins); earn(coins);
  EV.push({ t: 'deliver', x: c.x, y: c.y - 40, coins, n: st.n, c: c.id });
  if (orderLeft(o) <= 0) finishOrder(o, c, w);
  checkLevel();
}
function finishOrder(o, c, w) {
  const cs = S.cust[c.id], onTime = S.t <= o.due;
  S.orders.splice(S.orders.indexOf(o), 1);
  if (o.slot >= 0) { RT.stageUse[o.slot] = Math.max(0, RT.stageUse[o.slot] - 1); o.slot = -2; }
  S.stats.orders++; orderOut(o, c, w, onTime);
  if (cs) { cs.open = 0; const ct = CTYPES[c.def.type]; cs.next = rand(ct.cool[0], ct.cool[1]) * (c.town ? 1.3 / (lineFor(c.town) ? LINE_ORDERS : 1) : 1); }
  if (onTime) {
    let val = 0; for (const l of o.lines) val += casePrice(l.p) * l.q; const tip = Math.round(val * payMult(c) * (o.big ? BIG_BONUS * spiritMult() : tipRate())) + regularDone(o, c, cs, true, val * payMult(c), w);
    earn(tip); S.stats.onTime++; S.stats.tips += tip; if (o.big) { S.stats.big++; EV.push({ t: 'bigdone', x: c.x, y: c.y - 80, c: c.id, coins: tip, what: o.big.what }); }
    if (cs) { cs.done++; const st = STAR_AT.filter((n, k) => cs.done >= starNeed(k)).length; if (st > cs.stars) { cs.stars = st; EV.push({ t: 'star', x: c.x, y: c.y - 60, c: c.id, stars: st }); } }
    EV.push({ t: 'tip', x: c.x, y: c.y - 64, coins: tip, c: c.id });
  } else { S.stats.late++; regularDone(o, c, cs, false, 0, w); EV.push({ t: 'late', x: c.x, y: c.y - 64, c: c.id, big: !!o.big }); }
}
function earn(n) { S.coins += n; S.stats.earned += n; RT.minAcc += n; }

// ---------------------------------------------------------------- customers and their orders
// An order that is overdue and still waiting on produce the depot has run out of goes out short, so that one empty
// rack never holds the whole company up.
function trimOrders() {
  for (let i = S.orders.length - 1; i >= 0; i--) {
    const o = S.orders[i]; if (S.t < o.due + 15 || o.picker) continue;
    let cut = 0; for (const l of o.lines) { const rem = l.q - l.as; if (rem > 0 && !S.racks.some(r => r.p === l.p && r.stock - r.res > 0)) { l.q = l.as; cut += rem; } }
    if (!cut) continue;
    o.lines = o.lines.filter(l => l.q > 0); o.n = o.lines.reduce((a, l) => a + l.q, 0);
    const c = W.cust[o.c]; EV.push({ t: 'short', x: c.x, y: c.y - 50, n: cut, c: o.c });
    if (!o.lines.length || orderLeft(o) <= 0) {
      S.orders.splice(i, 1); if (o.slot >= 0) { RT.stageUse[o.slot] = Math.max(0, RT.stageUse[o.slot] - 1); o.slot = -2; }
      const cs = S.cust[o.c]; if (cs) { cs.open = 0; cs.next = 12 + Math.random() * 10; } S.stats.late++;
    } else releaseStage(o);
  }
}
function updateCustomers(dt) {
  RT.trimT = (RT.trimT || 0) - dt; if (RT.trimT <= 0) { RT.trimT = 2; trimOrders(); }
  for (const id in S.cust) {
    const cs = S.cust[id]; if (!cs.signed || cs.open) continue;
    cs.next -= dt; if (cs.next <= 0) placeOrder(W.cust[id], cs);
  }
  // now and then somebody has a big day coming, and wants a lot, soon
  if (S.level >= 4) { S.bigT -= dt; if (S.bigT <= 0) { S.bigT = placeBigOrder() ? rand(330, 560) : 30; } }
}
const BIG_BONUS = 1.2;                    // a big-day order delivered on time pays this much of its worth again
const BIG_WHAT = { cafe: 'a book club morning', grocer: 'a street party', diner: 'the breakfast rush', juice: 'a fun run', bakery: 'a bake sale', pizza: 'a birthday party', bistro: 'a wedding supper', school: 'sports day', market: 'a grand re-opening', hotel: 'a wedding', hospital: 'the summer fete', hall: 'the harvest fair', icecream: 'a sunny Saturday', deli: 'a picnic order', canteen: 'the works do', zoo: 'feeding day' };
function placeBigOrder() {
  if (S.orders.some(o => o.big)) return false;
  const free = Object.keys(S.cust).filter(id => S.cust[id].signed && !S.cust[id].open && W.cust[id]); if (!free.length) return false;
  const c = W.cust[pick(free)];
  return !!placeOrder(c, S.cust[c.id], { what: BIG_WHAT[c.def.type] || 'a big day' });
}
function placeOrder(c, cs, big, kind) {
  const ct = CTYPES[c.def.type], have = Object.keys(S.farms).filter(p => capOf(p) > 0);
  const inStock = have.filter(p => stockOf(p) > 0), from = inStock.length ? inStock : have;            // they ask for what is on the shelves
  let pool = from.filter(p => ct.want === 'all' || PROD[p].cat === ct.want); if (!pool.length) pool = from;
  if (!pool.length) { cs.next = 5; return null; }
  // newer produce is asked for a little more often
  pool.sort((a, b) => PROD[b].i - PROD[a].i);
  const nl = Math.min(pool.length, randInt(ct.lines[0], ct.lines[1])), chosen = [];
  const bag = pool.slice();
  { const fi = bag.indexOf(favOf(c.id)); if (fi >= 0 && (kind || Math.random() < 0.4)) chosen.push(bag.splice(fi, 1)[0]); }       // a regular asks for the favourite
  while (chosen.length < nl && bag.length) { const i = Math.min(bag.length - 1, Math.floor(Math.pow(Math.random(), 1.5) * bag.length)); chosen.push(bag.splice(i, 1)[0]); }
  const ups = cs.up && !big ? upsellMult() : 1;                                            // a rep has looked in since the last one
  const total = Math.max(chosen.length, Math.round(rand(ct.size[0], ct.size[1]) * sizeMult(c) * (big ? 2.6 : 1) * ups));
  const lines = chosen.map(p => ({ p, q: 0, as: 0, st: 0, cl: 0, ld: 0, dn: 0 }));
  for (let k = 0; k < total; k++) lines[k < lines.length ? k : (Math.random() * lines.length) | 0].q++;
  const o = { id: S.nextOrder++, c: c.id, lines, n: total, t0: S.t, due: S.t + (c.town ? 260 + total * 1.5 : 100 + total * 3 + (c.far || (c.far = roadDist(W.gateN[0], c.node) / T * 1.1))) * graceMult() * (big ? 1.25 : kind === 'fav' ? 0.8 : kind === 'so' ? 1.15 : 1), slot: -1, picker: null, town: c.town || null, bump: 0, big: big || null, so: kind === 'so' || undefined, fav: kind === 'fav' || undefined };
  S.orders.push(o); cs.open = o.id;
  if (ups > 1) { cs.up = 0; o.ups = 1; S.stats.upsold++; }
  orderArrives(o, kind);
  EV.push({ t: big ? 'big' : kind === 'fav' ? 'favour' : kind === 'so' ? 'standing' : 'order', x: c.x, y: c.y - 50, c: c.id, o });
  return o;
}

// ---------------------------------------------------------------- levels
function levelProgress() {
  if (S.level >= LEVEL_MAX) return null;
  const L = LEVELS[S.level], parts = [{ icon: 'crate', label: 'Cases delivered', have: Math.min(S.lvCases, L.total), need: L.total }];
  if (L.newest) { const p = PRODUCTS[S.level]; parts.push({ icon: p.id, label: p.name, have: Math.min(S.lvNew, L.newest), need: L.newest }); }
  if (L.towns) for (const t of L.towns) parts.push({ icon: 'pin', label: 'To ' + TOWN[t].name, have: Math.min(S.lvTown[t] || 0, L.townN), need: L.townN });
  return { parts, done: parts.every(p => p.have >= p.need) };
}
function checkLevel() {
  const pr = levelProgress();
  if (pr && pr.done) {
    S.level++; S.lvCases = 0; S.lvNew = 0; S.lvTown = {};
    const prize = nice(WL(S.level) * 0.25);
    earn(prize);
    if (S.level >= LEVEL_MAX) { S.won = true; S.crateN = 0; EV.push({ t: 'win', prize }); } else EV.push({ t: 'level', level: S.level, prize });
  }
  if (S.won) { const need = crateNeed(); if (S.crateN >= need) { S.crateN -= need; S.crates++; const prize = nice(WL(LEVEL_MAX - 2) * (1 + S.crates * 0.5)); earn(prize); EV.push({ t: 'crate', prize, n: S.crates }); } }
}
const crateNeed = () => nice(LEVELS[LEVEL_MAX - 1].total * 0.5 * Math.pow(1.2, S.crates));

// ---------------------------------------------------------------- Dot's list: small jobs that teach the ropes, then keep things lively
const QUESTS = [
  { text: 'A truck is on its way from the apple farm. Watch your Receiver stock the rack.', icon: 'apple', check: () => S.stats.put >= 6, reward: 10 },
  { text: 'Deliver your first order to the Bean & Leaf Café.', icon: 'cup', check: () => S.stats.orders >= 1, reward: 15 },
  { text: 'Win a second customer: open <b>Customers</b> and sign the Corner Crate Grocer.', icon: 'basket', tool: 'customers', check: () => S.cust.c1 && S.cust.c1.signed, reward: 20 },
  { text: 'Hire a second Picker from <b>Team</b>.', icon: 'team', tool: 'team', check: () => countOf('pick') >= 2, reward: 25 },
  { text: 'Put up a second rack: tap an empty spot on the floor.', icon: 'rack', tool: 'warehouse', check: () => S.racks.length >= 2, reward: 25 },
  { text: 'Reach Level 2 to unlock Carrots.', icon: 'carrot', check: () => S.level >= 1, reward: 40 },
  { text: 'Sign a contract with the Carrot farm in <b>Farms</b>.', icon: 'barn', tool: 'farms', check: () => !!S.farms.carrot, reward: 40 },
  { text: 'Give Carrots a rack of their own.', icon: 'rack', tool: 'warehouse', check: () => S.racks.some(r => r.p === 'carrot' || r.next === 'carrot'), reward: 40 },
  { text: 'Swap a bicycle for a Cargo Trike in <b>Fleet</b>.', icon: 'bike', tool: 'fleet', check: () => S.workers.some(w => w.role === 'drive' && w.vl >= 1), reward: 60 },
  { text: 'Zoom all the way out and have a look at the whole city.', icon: 'city', check: () => !!S.seen.city, reward: 50 },
  { text: 'Have 4 customers on the books.', icon: 'heart', tool: 'customers', check: () => Object.values(S.cust).filter(c => c.signed).length >= 4, reward: 90 },
  // the two after this were added in 0.4; saves from before it step over them (see v4Defaults)
  { text: 'Word of mouth only goes so far. Hire a Sales Rep in <b>Team</b> and watch them drive out to find new customers.', icon: 'handshake', tool: 'team', check: () => countOf('sell') >= 1, reward: 60 },
  { text: 'New farms want to talk terms first. Hire a Buyer in <b>Team</b> to go and see them.', icon: 'tag', tool: 'team', check: () => countOf('buy') >= 1, reward: 60 },
  { text: 'Make room: extend the building in <b>Warehouse</b>.', icon: 'warehouse', tool: 'warehouse', check: () => S.stage >= 1, reward: 200 },
  { text: 'Open a second receiving door.', icon: 'door', tool: 'warehouse', check: () => S.doors >= 2, reward: 200 },
  { text: 'Earn a customer\'s first loyalty star by delivering on time.', icon: 'star', check: () => Object.values(S.cust).some(c => c.stars >= 1), reward: 300 },
  { text: 'Grow a team to five, then hire a lead for it. Watch how they walk after that.', icon: 'clipboard', tool: 'team', check: () => S.sups.recv + S.sups.pick + S.sups.drive >= 1, reward: 1500 },
  { text: 'Have a Sales Rep look in on a customer of yours, and watch their next order grow.', icon: 'handshake', check: () => (S.stats.visits || 0) >= 1, reward: 600 },
  { text: 'Keep a Buyer calling on a farm you already use until the terms get better.', icon: 'tag', tool: 'farms', check: () => (S.stats.deals || 0) >= 1, reward: 800 },
];
function questNow() {
  const q = S.quest;
  if (q.i < QUESTS.length) { const d = QUESTS[q.i]; return { text: d.text, icon: d.icon, tool: d.tool, reward: d.reward, done: d.check(), prog: null }; }
  if (!q.gen) newGenQuest();
  const g = q.gen, have = g.kind === 'prod' ? (S.stats.byProd[g.p] || 0) - g.from : g.kind === 'orders' ? S.stats.onTime - g.from : S.stats.cases - g.from;
  const text = g.kind === 'prod' ? `Deliver ${g.n} cases of ${PROD[g.p].name}.` : g.kind === 'orders' ? `Deliver ${g.n} orders on time.` : `Deliver ${g.n} cases of anything.`;
  return { text, icon: g.kind === 'prod' ? g.p : g.kind === 'orders' ? 'clock' : 'crate', reward: g.reward, done: have >= g.n, prog: [Math.min(have, g.n), g.n] };
}
function newGenQuest() {
  const kinds = ['prod', 'orders', 'cases'], kind = pick(kinds), size = LEVELS[Math.min(S.level, LEVEL_MAX - 1)].total, reward = nice(WL(S.level) * 0.3);
  const ps = Object.keys(S.farms).filter(p => capOf(p) > 0);
  if (kind === 'prod' && ps.length) { const p = pick(ps); S.quest.gen = { kind, p, n: nice(size * 0.12 + 4), from: S.stats.byProd[p] || 0, reward }; }
  else if (kind === 'orders') S.quest.gen = { kind, n: Math.max(3, Math.round(4 + S.level * 0.8)), from: S.stats.onTime, reward };
  else S.quest.gen = { kind: 'cases', n: nice(size * 0.3 + 6), from: S.stats.cases, reward };
}
function claimQuest() {
  const q = questNow(); if (!q.done) return false;
  earn(q.reward);
  if (S.quest.i < QUESTS.length) S.quest.i++; else S.quest.gen = null;
  EV.push({ t: 'quest', reward: q.reward });
  return true;
}

// ---------------------------------------------------------------- the scrapbook: milestones, each worth a little something
const rosettes = () => { let n = 0; for (const p in S.farms) n += masteryOf(p); return n; };
const MILESTONES = [
  { id: 'c1k', name: 'A thousand cases', text: 'Deliver 1,000 cases.', icon: 'crate', have: () => S.stats.cases, need: 1000 },
  { id: 'c10k', name: 'Ten thousand cases', text: 'Deliver 10,000 cases.', icon: 'crate', have: () => S.stats.cases, need: 10000 },
  { id: 'c100k', name: 'A mountain of produce', text: 'Deliver 100,000 cases.', icon: 'crate', have: () => S.stats.cases, need: 100000 },
  { id: 'c1m', name: 'The millionth case', text: 'Deliver 1,000,000 cases.', icon: 'crate', have: () => S.stats.cases, need: 1000000 },
  { id: 'o50', name: 'Right on time', text: 'Deliver 50 orders on time.', icon: 'clock', have: () => S.stats.onTime, need: 50 },
  { id: 'o500', name: 'Like clockwork', text: 'Deliver 500 orders on time.', icon: 'clock', have: () => S.stats.onTime, need: 500 },
  { id: 'o5k', name: 'Never a minute late', text: 'Deliver 5,000 orders on time.', icon: 'clock', have: () => S.stats.onTime, need: 5000 },
  { id: 'star3', name: 'Regulars', text: 'Take a customer to 3 loyalty stars.', icon: 'star', have: () => Math.max(0, ...Object.values(S.cust).map(c => c.stars || 0)), need: 3 },
  { id: 'star5', name: 'Talk of the town', text: 'Take 5 customers to 5 loyalty stars.', icon: 'star', have: () => Object.values(S.cust).filter(c => c.stars >= 5).length, need: 5 },
  { id: 'cust10', name: 'A full order book', text: 'Have 10 customers on the books.', icon: 'heart', have: () => Object.values(S.cust).filter(c => c.signed).length, need: 10 },
  { id: 'cust40', name: 'Everybody\'s grocer', text: 'Have 40 customers on the books.', icon: 'heart', have: () => Object.values(S.cust).filter(c => c.signed).length, need: 40 },
  { id: 'm1', name: 'First rosette', text: 'Earn a rosette for any produce.', icon: 'rosette', have: rosettes, need: 1 },
  { id: 'm20', name: 'A wall of rosettes', text: 'Earn 20 rosettes.', icon: 'rosette', have: rosettes, need: 20 },
  { id: 'mg', name: 'Gold standard', text: 'Earn a gold rosette.', icon: 'rosette', have: () => Object.keys(S.farms).filter(p => masteryOf(p) >= 3).length, need: 1 },
  { id: 'mg10', name: 'Best in show', text: 'Earn 10 gold rosettes.', icon: 'rosette', have: () => Object.keys(S.farms).filter(p => masteryOf(p) >= 3).length, need: 10 },
  { id: 'grade', name: 'Prize-winning', text: 'Help a farm grow prize-winning produce.', icon: 'barn', have: () => Object.values(S.farms).filter(f => (f.g || 0) >= 2).length, need: 1 },
  { id: 'town1', name: 'Out of town', text: 'Start delivering to a far town.', icon: 'map', have: () => Object.values(S.towns).filter(t => t.open).length, need: 1 },
  { id: 'town5', name: 'All over the map', text: 'Deliver to all five far towns.', icon: 'map', have: () => Object.values(S.towns).filter(t => t.open).length, need: 5 },
  { id: 'big1', name: 'Saved the day', text: 'Deliver a big-day order on time.', icon: 'gift', have: () => S.stats.big || 0, need: 1 },
  { id: 'big10', name: 'The one to call', text: 'Deliver 10 big-day orders on time.', icon: 'gift', have: () => S.stats.big || 0, need: 10 },
  { id: 'det5', name: 'The scenic route', text: 'Have drivers find a way round 5 closed roads.', icon: 'cone', have: () => S.stats.detours || 0, need: 5 },
  { id: 'sights', name: 'Seen it all', text: 'See every kind of town event.', icon: 'eye', have: () => Object.keys(S.sights).length, need: 8 },
  { id: 'team20', name: 'Quite a crew', text: 'Have 20 people on the team.', icon: 'team', have: () => S.workers.length, need: 20 },
  { id: 'lead3', name: 'Chain of command', text: 'Hire a lead for all three teams.', icon: 'clipboard', have: () => (S.sups.recv ? 1 : 0) + (S.sups.pick ? 1 : 0) + (S.sups.drive ? 1 : 0), need: 3 },
  { id: 'badge', name: 'Old hand', text: 'Have someone on the team earn a gold badge.', icon: 'boots', have: () => S.workers.filter(w => badgeOf(w) >= 3).length, need: 1 },
  { id: 'hub', name: 'Regional hub', text: 'Build the depot out to its full size.', icon: 'warehouse', have: () => S.stage, need: STAGES.length - 1 },
  // ---- added in 0.4
  { id: 'lead1', name: 'Foot in the door', text: 'Have a sales rep win over a new business.', icon: 'handshake', have: () => S.stats.leads || 0, need: 1 },
  { id: 'lead20', name: 'Talk of the town', text: 'Have sales reps win over 20 businesses.', icon: 'handshake', have: () => S.stats.leads || 0, need: 20 },
  { id: 'deal1', name: 'A firm handshake', text: 'Have a buyer agree better terms with a farm.', icon: 'tag', have: () => S.stats.deals || 0, need: 1 },
  { id: 'deal25', name: 'Sharp pencil', text: 'Agree better terms with the farms 25 times.', icon: 'tag', have: () => S.stats.deals || 0, need: 25 },
  { id: 'keyed', name: 'Fast fingers', text: 'Key in 500 orders by hand.', icon: 'phone', have: () => S.stats.keyed || 0, need: 500 },
  { id: 'edi', name: 'Paperless office', text: 'Link every customer to the EDI system.', icon: 'server', have: () => upLv('edi'), need: 3 },
];
function checkMilestones() {
  for (const m of MILESTONES) if (!S.badges[m.id] && m.have() >= m.need) { const prize = nice(WL(S.level) * 0.2 + 20); S.badges[m.id] = Math.round(S.playTime) || 1; earn(prize); EV.push({ t: 'milestone', m, prize }); }
}

// ---------------------------------------------------------------- buying things
function spend(cost) { if (S.coins < cost) return false; S.coins -= cost; return true; }
function hire(role) {
  const n = countOf(role); if (n >= ROLES[role].max || S.level < (ROLES[role].lvl || 0) || !spend(hireCost(role, n))) return false;
  const w = addWorker(role), off = officeRole(role); initWorker(w, off ? lotX(OFF.x1 + 1.1) : lotX(GATE_N(S.stage)), off ? lotY(18.45) : lotY(0.9));
  if (fieldRole(role)) makeWorkerVeh(w);
  if (role === 'drive') { makeWorkerVeh(w); for (const d of workersOf('drive')) if (!d.out) makeWorkerVeh(d); }
  const p = idleSpot(w); w.path = walkPath(w, p.x, p.y); w.pop = 1;
  recomputeSup();
  EV.push({ t: 'hire', x: w.x, y: w.y, role });
  return w;
}
const supAllowed = role => countOf(role) >= SUP_AT && S.sups[role] < Math.ceil(ROLES[role].max / SUP_COVER);
function hireSup(role) { if (!supAllowed(role) || !spend(supCost(role, S.sups[role]))) return false; S.sups[role]++; recomputeSup(); EV.push({ t: 'hire', x: lotX(IX0 + RT.L.W + 2), y: lotY(IY0 + 1), role, lead: true }); return true; }
function upAvail(id) { const u = UPG[id], k = upLv(id); return k < u.max && S.level >= u.lvl(k) && (!u.need || u.need()); }
function buyUp(id) { const u = UPG[id], k = upLv(id); if (k >= u.max || S.level < u.lvl(k) || (u.need && !u.need()) || !spend(u.cost(k))) return false; S.up[id] = k + 1; if (id === 'lead') recomputeSup(); if (id === 'drive_tune') for (const w of S.workers) if (w.veh) makeWorkerVeh(w); EV.push({ t: 'buy' }); return true; }
function buyRack(slot, p) {
  if (RT.rackAt[slot] || roomAt(slot) || !slotOpen(slot) || !S.farms[p] || !spend(rackCost(S.racks.length))) return false;
  const r = { slot, p, lv: 0, stock: 0, res: 0, inc: 0, bump: 1 }; S.racks.push(r); buildSite();
  // nobody is left standing inside it
  for (const w of S.workers.concat(RT.sups)) if (!w.out) { const [tx, ty] = tileOf(w.x, w.y); if (!walkable(tx, ty)) { w.y += T; } if (w.steps && w.phase === 'walk') { const p = stepSpot(w.steps[w.si]); w.path = walkPath(w, p.x, p.y); } else if (!w.steps) w.path = []; }
  const rc = rackRect(slot); EV.push({ t: 'built', x: rc.x + T, y: rc.y });
  return true;
}
function upRack(slot) { const r = RT.rackAt[slot]; if (!r || r.lv >= RACK_CAP.length - 1 || !spend(rackUpCost(PROD[r.p], r.lv))) return false; r.lv++; r.bump = 1; EV.push({ t: 'buy' }); return true; }
function setRackProduct(slot, p) {
  const r = RT.rackAt[slot]; if (!r || !S.farms[p]) return false;
  if (r.p === p) { r.next = null; return true; }
  // what is on the shelves moves to other racks of the same produce; whatever will not fit goes to the food bank.
  // Cases a picker is already walking over to fetch stay put until they have been picked.
  let move = r.stock - r.res; const old = r.p;
  if (move > 0) {
    for (const o of S.racks) if (o !== r && o.p === old && !o.next) { const k = Math.min(move, rackCap(o) - o.stock - o.inc); if (k > 0) { o.stock += k; move -= k; o.bump = 1; } }
    r.stock = Math.max(0, r.res);
    if (move > 0) EV.push({ t: 'donate', n: move, p: old });
  }
  r.next = p; rackFlip(r); r.bump = 1; return true;
}
function contractFarm(p) { const d = PROD[p]; if (S.farms[p] || d.i > S.level || !farmReady(p) || !spend(farmCost(d))) return false; S.farms[p] = { lv: 0, trucks: 1, g: 0, deal: 0, dv: 0 }; syncFarmTrucks(p); EV.push({ t: 'contract', x: W.farms[p].cx, y: W.farms[p].cy, p }); return true; }
function upFarmTruck(p) { const f = S.farms[p]; if (!f || f.lv >= TRUCK_CAP.length - 1 || !spend(farmTruckCost(PROD[p], f.lv))) return false; f.lv++; syncFarmTrucks(p); EV.push({ t: 'buy' }); return true; }
function upFarmGrade(p) { const f = S.farms[p]; if (!f || (f.g || 0) >= GRADES.length - 1 || !spend(farmGradeCost(PROD[p], f.g || 0))) return false; f.g = (f.g || 0) + 1; EV.push({ t: 'grade', p, g: f.g, x: W.farms[p].cx, y: W.farms[p].cy }); return true; }
function addFarmTruck(p) { const f = S.farms[p]; if (!f || f.trucks >= FARM_TRUCKS_MAX || !spend(farmExtraCost(PROD[p], f.trucks))) return false; f.trucks++; syncFarmTrucks(p); EV.push({ t: 'buy' }); return true; }
function custAvail(c) { return c.lvl <= S.level && (!c.town || (S.towns[c.town] && S.towns[c.town].open)); }
function signCustomer(id) { const c = CUST[id]; if ((S.cust[id] && S.cust[id].signed) || !custAvail(c) || !custReady(c) || !spend(custCost(c))) return false; { const was = S.cust[id] || {}; S.cust[id] = { signed: true, stars: was.stars || 0, done: was.done || 0, next: 3 + Math.random() * 5, open: was.open || 0 }; plusSigned(c); } EV.push({ t: 'signed', x: W.cust[id].x, y: W.cust[id].y - 40, c: id }); return true; }
function expand() {
  const nx = STAGES[S.stage + 1]; if (!nx || S.level < nx.lvl || !spend(nx.cost)) return false;
  // the staging floor moves with the east wall: whatever is on it goes along
  for (const w of S.workers) if (!w.out && w.pend) { for (const st of w.pend) if (st.taken) for (const l of st.o.lines) { const k = st.taken[l.p] || 0; l.ld -= k; l.st += k; } w.pend = null; }
  S.stage++; buildSite(); RT.stageUse.fill(0);
  for (const o of S.orders) { let st = 0; for (const l of o.lines) st += l.st; if (st > 0) { const s = freeStage(); o.slot = s; if (s >= 0) RT.stageUse[s]++; } else if (o.slot >= 0) o.slot = -1; }
  for (const w of S.workers.concat(RT.sups)) { if (w.out) { continue; } w.steps = null; w.phase = null; w.pose = null; w.path = []; if (w.carry) dropCarry(w); const p = idleSpot(w); w.x = p.x; w.y = p.y; if (w.veh) makeWorkerVeh(w); }
  for (const o of S.orders) { o.picker = null; for (const l of o.lines) { l.cl = 0; l.as = l.st + l.ld + l.dn; } }
  for (const r of S.racks) { r.res = 0; r.inc = 0; }
  for (const t of RT.trucks) t.res = 0;
  plusReset();
  EV.push({ t: 'expand' });
  return true;
}
function dropCarry(w) { for (const k of (w.carry.list || [])) { const r = RT.rackAt[k.slot]; if (r && r.p === k.p) r.stock = Math.min(rackCap(r), r.stock + k.n); } w.carry = null; }
function buyDoor() { if (S.doors >= maxDoors() || !spend(DOOR_COST[S.doors])) return false; S.doors++; EV.push({ t: 'built', x: lotX(IX0), y: lotY(IY0 + 2 * S.doors) }); return true; }
function upVehicle(id) { const w = S.workers.find(x => x.id === id); if (!w || w.role !== 'drive') return false; const nx = VEH[w.vl + 1]; if (!nx || S.level < nx.lvl || !spend(nx.cost)) return false; w.vl++; w.wear = 0; makeWorkerVeh(w); w.pop = 1; EV.push({ t: 'buy' }); return true; }
function openTown(id) { const t = TOWN[id]; if ((S.towns[id] && S.towns[id].open) || S.level < t.lvl || !spend(t.fee)) return false; S.towns[id] = { open: true }; const w = addWorker('haul', { town: id, hl: 0 }); const b = bayOf(w); initWorker(w, b.x, b.y + T); makeWorkerVeh(w); recomputeSup(); EV.push({ t: 'town', id }); return true; }
const haulersOf = id => S.workers.filter(w => w.role === 'haul' && w.town === id);
function buyHauler(id) { const t = TOWN[id], n = haulersOf(id).length; if (!S.towns[id] || n >= HAUL_MAX || !spend(haulCost(t, n))) return false; const w = addWorker('haul', { town: id, hl: 0 }); const b = bayOf(w); initWorker(w, b.x, b.y + T); makeWorkerVeh(w); recomputeSup(); EV.push({ t: 'buy' }); return true; }
function upHauler(wid) { const w = S.workers.find(x => x.id === wid); if (!w || w.role !== 'haul' || (w.hl || 0) >= HAUL_CAP.length - 1 || !spend(haulUpCost(TOWN[w.town], w.hl || 0))) return false; w.hl = (w.hl || 0) + 1; w.pop = 1; EV.push({ t: 'buy' }); return true; }

// ---------------------------------------------------------------- one step of time
function update(dt) {
  S.t += dt; S.playTime += dt; S.day += dt / DAY_LEN;
  updateCustomers(dt);
  updateTrucks(dt);
  for (const w of S.workers) updateWorker(w, dt);
  for (const s of RT.sups) updateLead(s, dt);
  for (const r of S.racks) { if (r.bump > 0) r.bump = Math.max(0, r.bump - dt * 4); if (r.next) rackFlip(r); }
  for (const o of S.orders) if (o.bump > 0) o.bump = Math.max(0, o.bump - dt * 4);
  updateEvents(dt);
  updateTraffic(dt);
  updateMore(dt);
  updateOffice(dt);
  updatePlus(dt);
  RT.mileT -= dt; if (RT.mileT <= 0) { RT.mileT = 2.5; checkMilestones(); }
  RT.minT += dt;
  if (RT.minT >= 10) { RT.rate = RT.rate * 0.6 + (RT.minAcc * 6) * 0.4; S.stats.hist.push(Math.round(RT.minAcc)); if (S.stats.hist.length > 180) S.stats.hist.shift(); RT.minAcc = 0; RT.minT = 0; }
}
;(window.__stage = window.__stage || []).push('sim.js loaded');
