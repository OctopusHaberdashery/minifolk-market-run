// Minifolk Market Run — an autoplayer for pacing tests. Not part of the game: loaded only by dev/run-bot.js (node)
// or by hand in the browser console. It plays the way a keen player would: buys what is needed first, then the
// cheapest useful thing, and never lets a newly unlocked farm sit unsigned.
'use strict';

const BOT = { log: [], lvT: [0], buys: {}, lateAt: 0, t: 0, spent: 0, idle: 0 };

function botFreeSlot() { for (const s of allSlots()) if (slotOpen(s) && !RT.rackAt[s] && !roomAt(s)) return s; return -1; }
// the produce most in want of shelf space: least capacity for what is asked of it
function botNeediest() {
  let best = null, bv = 1e9;
  for (const p in S.farms) { const cap = capOf(p), v = cap === 0 ? -1 : cap / (PROD[p].i + 6) / (1 + 4 * (NEED.stock[p] || 0)); if (v < bv) { bv = v; best = p; } }
  return best;
}
function botOptions() {
  const out = [], add = (kind, cost, run, need, p, small) => out.push({ kind, cost, run, need: !!need, p, small });
  // things the company cannot do without
  for (const pd of PRODUCTS) if (pd.i <= S.level && !S.farms[pd.id] && farmReady(pd.id)) add('farm', farmCost(pd), () => contractFarm(pd.id), true);
  // nobody to go and see the next farm, or the next customers: that comes first
  if (!countOf('buy') && PRODUCTS.some(pd => pd.i <= S.level + 1 && !S.farms[pd.id] && !farmReady(pd.id))) add('hire_buy', hireCost('buy', 0), () => hire('buy'), true);
  if (!countOf('sell') && CUSTOMERS.some(c => c.lvl <= S.level + 1 && townOpen(c) && !custReady(c))) add('hire_sell', hireCost('sell', 0), () => hire('sell'), true);
  const slot = botFreeSlot(), norack = Object.keys(S.farms).find(p => capOf(p) === 0 && !S.racks.some(r => r.next === p));
  const nx = STAGES[S.stage + 1];
  if (norack) {
    if (slot >= 0) add('rack', rackCost(S.racks.length), () => buyRack(slot, norack), true);
    else if (nx && S.level >= nx.lvl && nx.cost <= S.coins + RT.rate * 5) add('expand', nx.cost, () => expand(), true);
    else {                                                                              // no room: give it the rack of whatever has the most of them
      let most = null, mn = 1; for (const p in S.farms) { const n = racksOf(p).length; if (n > mn) { mn = n; most = p; } }
      if (most) { const r = racksOf(most).sort((a, b) => a.lv - b.lv)[0]; add('swap', 0, () => setRackProduct(r.slot, norack), true); }
    }
  } else if (slot >= 0) { const p = botNeediest(); if (p) add('rack', rackCost(S.racks.length), () => buyRack(slot, p), false, p, capOf(p) < TRUCK_CAP[S.farms[p].lv] * 1.6); }
  else if (nx && S.level >= nx.lvl) add('expand', nx.cost, () => expand());
  // everything else
  for (const c of CUSTOMERS) if (custAvail(c) && custReady(c) && !(S.cust[c.id] && S.cust[c.id].signed)) add('cust', custCost(c), () => signCustomer(c.id));
  for (const role of LEAD_ROLES) {
    if (role === 'desk' && paperless()) continue;
    const n = countOf(role); if (n < ROLES[role].max) add('hire_' + role, hireCost(role, n), () => hire(role));
    if (supAllowed(role)) add('lead_' + role, supCost(role, S.sups[role]), () => hireSup(role));
  }
  for (const id in UPG) if (upAvail(id)) add('up_' + id, UPG[id].cost(upLv(id)), () => buyUp(id));
  // added in 0.6: inspectors, checkers, forklifts, ripening rooms and training
  { const n = countOf('check'); if (S.level >= ROLES.check.lvl && n < Math.min(ROLES.check.max, Math.ceil(countOf('pick') / 3))) add('hire_check', hireCost('check', n), () => hire('check')); }
  { const n = countOf('qc'); if (S.level >= ROLES.qc.lvl && n < Math.min(ROLES.qc.max, Math.ceil(S.doors / 2))) add('hire_qc', hireCost('qc', n), () => hire('qc')); }
  if (S.level >= FORK_LVL && S.forks < forkMax()) add('fork', forkCost(S.forks), () => buyFork());
  { const green = Object.keys(S.farms).filter(p => RIPENS[p]).length; if (!norack && slot >= 0 && S.level >= ROOM_LVL && S.rooms.length < Math.min(ROOM_MAX, Math.ceil(green / 2))) add('room', roomCost(S.rooms.length), () => buildRoom(slot)); }
  for (const r of S.rooms) if (r.lv < ROOM_CAP.length - 1) add('roomup', roomUpCost(r), () => upRoom(r.slot));
  for (const w of S.workers) if (w.role !== 'haul' && (w.gr || 0) < 3) add('train', trainCost(w), () => trainWorker(w.id));
  for (const r of S.racks) if (r.lv < RACK_CAP.length - 1) add('rackup', rackUpCost(PROD[r.p], r.lv), () => upRack(r.slot), false, r.p, capOf(r.p) < TRUCK_CAP[S.farms[r.p].lv] * 1.6);
  for (const p in S.farms) {
    const f = S.farms[p];
    if (f.lv < TRUCK_CAP.length - 1) add('truck', farmTruckCost(PROD[p], f.lv), () => upFarmTruck(p), false, p);
    if (f.trucks < FARM_TRUCKS_MAX) add('truck2', farmExtraCost(PROD[p], f.trucks), () => addFarmTruck(p), false, p);
    if ((f.g || 0) < GRADES.length - 1) add('grade', farmGradeCost(PROD[p], f.g || 0), () => upFarmGrade(p), false, p);
  }
  if (S.doors < maxDoors()) add('door', DOOR_COST[S.doors], () => buyDoor());
  for (const w of workersOf('drive')) { const v = VEH[w.vl + 1]; if (v && S.level >= v.lvl) add('veh', v.cost, () => upVehicle(w.id)); }
  for (const t of TOWNS) {
    if (!(S.towns[t.id] && S.towns[t.id].open)) { if (S.level >= t.lvl) add('town', t.fee, () => openTown(t.id), true); continue; }
    const hs = haulersOf(t.id); if (hs.length < HAUL_MAX) add('hauler', haulCost(t, hs.length), () => buyHauler(t.id));
    for (const w of hs) if ((w.hl || 0) < HAUL_CAP.length - 1) add('haulup', haulUpCost(t, w.hl || 0), () => upHauler(w.id));
  }
  // added in 0.3: the garage and the lines out of town
  if (MECH[S.mech] && S.level >= MECH[S.mech].lvl) add('mech', MECH[S.mech].cost, () => hireMech());
  for (const ln of LINES) { if (!lineOpen(ln.id)) { if (lineAvail(ln)) add('line', ln.fee, () => openLine(ln.id)); } else if (S.lines[ln.id].lv < LINE_CAP.length - 1) add('lineup', lineUpCost(ln, S.lines[ln.id].lv), () => upLine(ln.id)); }
  for (const w of workersOf('drive')) for (const k in MODS) if (modAvail(w, k)) add('mod', modCost(w, k), () => buyMod(w.id, k));
  return out;
}
// What is holding the company up, as running averages: orders waiting on a picker, on a driver, on stock of each
// produce; trucks waiting on a door or on a receiver.
const NEED = { pick: 0, drive: 0, recv: 0, door: 0, stock: {}, late: 0, desk: 0 };
function botSense() {
  let qp = 0, qd = 0, late = 0; const qs = {};
  for (const o of S.orders) {
    if (S.t > o.due) late++;
    let open = 0, staged = 0, q = 0, ld = 0;
    for (const l of o.lines) { q += l.q; staged += l.st + l.dn; ld += l.ld; const rem = l.q - l.as; if (rem > 0) { if (stockOf(l.p) - 0 <= 0) qs[l.p] = (qs[l.p] || 0) + 1; else open++; } }
    if (open && !o.picker) qp++;
    if (staged >= q && ld === 0) qd++;
  }
  let hold = 0, dock = 0; for (const t of RT.trucks) { if (t.state === 'hold') hold++; if (t.state === 'dock' && t.left > 0) dock++; }
  const busyR = workersOf('recv').filter(w => w.steps).length, nR = countOf('recv');
  const k = 0.12, mix = (a, v) => a + (v - a) * k;
  NEED.pick = mix(NEED.pick, qp); NEED.drive = mix(NEED.drive, qd); NEED.door = mix(NEED.door, hold); NEED.late = mix(NEED.late, S.orders.length ? late / S.orders.length : 0);
  NEED.recv = mix(NEED.recv, dock > 0 && busyR >= nR ? dock : 0);
  NEED.desk = mix(NEED.desk, S.orders.filter(o => o.raw && S.t - o.t0 > 22).length);
  for (const p in S.farms) NEED.stock[p] = mix(NEED.stock[p] || 0, qs[p] || 0);
}
// how much a purchase is worth to the company right now, compared with its price
function botWeight(o) {
  const k = o.kind, st = o.p ? (NEED.stock[o.p] || 0) : 0, busy = NEED.pick + NEED.drive + NEED.late * 3;
  if (k === 'hire_drive' || k === 'veh' || k === 'up_drive_load' || k === 'up_drive_tune') return 0.5 + 3 * NEED.drive;
  if (k === 'hire_pick' || k.startsWith('up_pick')) return 0.5 + 3 * NEED.pick;
  if (k === 'hire_recv' || k.startsWith('up_recv')) return 0.4 + 3 * NEED.recv + 0.6 * Math.max(0, ...Object.values(NEED.stock));
  if (k === 'hire_desk' || k === 'up_desk_hand') return 0.3 + 3 * NEED.desk;
  if (k === 'hire_sell') return 0.4 + 0.5 * CUSTOMERS.filter(c => c.lvl <= S.level + 1 && townOpen(c) && !custReady(c)).length;
  if (k === 'hire_buy') return 0.6;
  if (k === 'hire_check' || k === 'hire_qc') return 1.4;
  if (k === 'fork') return 0.6 + 3 * NEED.recv;
  if (k === 'room' || k === 'roomup') return 0.9;
  if (k === 'train') return 0.45;
  if (k === 'door') return 0.2 + 4 * NEED.door;
  if (k === 'truck' || k === 'truck2') return 0.2 + 3 * st;
  if (k === 'rack' || k === 'rackup') return 0.25 + 2 * st + (o.small ? 1.5 : 0);
  if (k === 'cust') return busy > 1.2 ? 0.25 : 2.2;
  if (k.startsWith('lead_')) return 2.5;
  if (k === 'expand') return 0.8;
  if (k === 'grade') return 0.9;
  if (k === 'hauler' || k === 'haulup') return 0.5 + 2 * NEED.drive;
  if (k === 'mech') return 2.5;
  if (k === 'line') return 1.6;
  if (k === 'lineup') return 0.5;
  if (k === 'mod') return 0.8;
  return 1;                                                                             // office improvements and the rest
}
// one decision; true if something was bought
function botThink() {
  if (questNow().done) { claimQuest(); return true; }
  const ops = botOptions(); if (!ops.length) return false;
  const needs = ops.filter(o => o.need).sort((a, b) => a.cost - b.cost);
  if (needs.length && S.coins >= needs[0].cost) return botBuy(needs[0]);
  const rest = ops.filter(o => !o.need); for (const o of rest) o.score = o.cost / botWeight(o);
  rest.sort((a, b) => a.score - b.score);
  const cap = needs.length ? needs[0].cost * 0.2 : 1e18;                               // while saving for something needed, only small change is spent
  const best = rest[0]; if (!best) return false;
  if (S.coins >= best.cost && best.cost <= cap) return botBuy(best);
  // saving for the best buy: meanwhile, pocket-money purchases are fine
  for (const o of rest) if (S.coins >= o.cost && o.cost <= Math.min(cap, best.cost * 0.12)) return botBuy(o);
  return false;
}
function botBuy(o) {
  const before = S.coins; if (!o.run()) return false;
  BOT.spent += before - S.coins; BOT.buys[o.kind] = (BOT.buys[o.kind] || 0) + 1; return true;
}
// play for `hours` of game time (or until the last level), in steps of `dt`
function botRun(hours, dt, quiet) {
  dt = dt || 0.05; RT.bot = true;
  const end = S.playTime + hours * 3600; let think = 0, lastLv = S.level;
  while (S.playTime < end && S.level < LEVEL_MAX) {
    update(dt); EV.length = 0;
    think -= dt; if (think <= 0) { think = 1.5; botSense(); if (S.tender && S.tender.offer) { bidTender(1); BOT.buys.bid = (BOT.buys.bid || 0) + 1; } for (let i = 0; i < 6 && botThink(); i++); if (!S.mech) serviceAll(); if (S.playTime > (BOT.slotT || 0)) { BOT.slotT = S.playTime + 600; if (reslot()) BOT.buys.reslot = (BOT.buys.reslot || 0) + 1; } }
    if (S.level !== lastLv) { lastLv = S.level; BOT.lvT[S.level] = S.playTime; if (!quiet) console.log(botLine()); }
  }
  return botReport();
}
const H = s => (s / 3600).toFixed(2) + 'h';
function botLine() {
  const st = S.stats, tot = st.onTime + st.late, L = S.level;
  const mins = (BOT.lvT[L] - (BOT.lvT[L - 1] || 0)) / 60, de = st.earned - (BOT.lastE || 0), dc = st.cases - (BOT.lastC || 0); BOT.lastE = st.earned; BOT.lastC = st.cases;
  (BOT.rows = BOT.rows || []).push({ L: L - 1, mins, cpm: dc / mins, ipm: de / mins, need: LEVELS[L - 1].total });
  return `L${String(L + 1).padStart(2)} at ${H(S.playTime)} (+${Math.round(mins)}m)  ${Math.round(dc / mins)} cases/min  ${fmt(de / mins)} coins/min  WL ${fmt(WL(L - 1))}  team ${countOf('recv')}/${countOf('pick')}/${countOf('drive')} office ${countOf('desk')}/${countOf('sell')}/${countOf('buy')} edi ${upLv('edi')}` +
    ` leads ${S.sups.recv}${S.sups.pick}${S.sups.drive}  racks ${S.racks.length} doors ${S.doors} stage ${S.stage}  cust ${Object.values(S.cust).filter(c => c.signed).length}  on-time ${tot ? Math.round(st.onTime / tot * 100) : 0}%  open ${S.orders.length} raw ${rawOrders()}  keyed ${st.keyed} edi ${st.edi} leads ${st.leads} visits ${st.visits} deals ${st.deals}`;
}
function botReport() { return { level: S.level + 1, time: H(S.playTime), levels: BOT.lvT.map((t, i) => `L${i + 1}:${H(t)}`).join(' '), buys: BOT.buys, coins: Math.round(S.coins), earned: Math.round(S.stats.earned) }; }
