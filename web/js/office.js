// Minifolk Market Run — the office, added in 0.4. Three departments work out of a wing across the driveway from the
// warehouse. Order clerks key in what customers phone through, so the floor can start picking, until the EDI link takes
// the typing over. Sales reps drive out to win new customers and look in on the ones already on the books. Buyers go
// round the farms: opening talks with new ones, and haggling with the rest for better terms.
'use strict';

// where the office stands, in lot tiles: the walls, the top of the back wall as drawn, the door in the east wall, and
// the row of kerbside bays for the company cars
const OFF = { x0: 2.5, x1: 19.5, yt: 18.8, y0: 19.9, y1: 22.6, dy0: 21.2, dy1: 22.25, strip: 20, carX: 21.7, carY: 18.66, carGap: 1.3 };
const DEAL_MAX = DEAL_VISITS.length;
Object.assign(VEH_LEN, { repcar: 40, buycar: 46 });
Object.assign(VEH_DRAW, {
  // a little hatchback in the company colours, with a sample case on the roof
  repcar(g) { carBody(g, 40, 20, LIVERY, true); box(g, -8, -5, 11, 10, '#c89a5a', 1.6, 1); line(g, -2.5, -5, -2.5, 5, 'rgba(61,42,31,.5)', 1); box(g, -19, -3, 3, 6, LIVERY2, 1, 0.8); },
  // the buyers' estate: longer, with muddy sills and a roof rack for the produce they bring back to try
  buycar(g) { carBody(g, 46, 21, LIVERY2, true); box(g, -15, -7, 17, 14, shade(LIVERY2, -0.12), 2, 1); for (const x of [-13, -8.5, -4]) line(g, x, -7, x, 7, 'rgba(61,42,31,.45)', 1); box(g, -22, -3.5, 3, 7, LIVERY, 1, 0.8); g.fillStyle = 'rgba(120,90,60,.45)'; g.fillRect(-20, -10.5, 40, 1.6); g.fillRect(-20, 8.9, 40, 1.6); },
});

// ---------------------------------------------------------------- saves from before the office
// Everything here has to leave an old company able to carry on exactly as it was: the customers and farms it could sign
// that day can still be signed, and enough people start in the office that no order waits for a clerk nobody hired.
function v4Defaults(d, fresh) {
  const old = !fresh && !d.office;
  d.v = 4; d.office = d.office || {};
  d.leads = d.leads || {}; d.talks = d.talks || {};
  d.sups = d.sups || {}; for (const r of LEAD_ROLES) d.sups[r] = d.sups[r] || 0;
  const st = d.stats; for (const k of ['keyed', 'edi', 'leads', 'visits', 'upsold', 'talks', 'deals', 'haggles', 'calls']) st[k] = st[k] || 0;
  for (const p in d.farms || {}) { d.farms[p].deal = d.farms[p].deal || 0; d.farms[p].dv = d.farms[p].dv || 0; }
  if (!old) return;
  const lv = d.level || 0, signed = Object.values(d.cust || {}).filter(c => c.signed).length;
  for (const c of CUSTOMERS) if (c.lvl <= lv + 1) d.leads[c.id] = 1;
  for (const p of PRODUCTS) if (p.i <= lv + 1) d.talks[p.id] = 1;
  const heads = Object.keys(d.farms || {}).filter(p => PROD[p]), used = new Set((d.workers || []).map(w => w.name));
  const join = role => { let name = pick(NAMES); for (let i = 0; i < 30 && used.has(name); i++) name = pick(NAMES); used.add(name); d.workers.push({ id: d.nextId++, role, name, head: pick(heads.length ? heads : ['apple']), vl: 0, know: {}, wear: 0, mods: {} }); };
  const clerks = clamp(Math.ceil(signed / 6), 1, ROLES.desk.max), field = lv > WALKIN ? 1 : 0;
  for (let i = 0; i < clerks; i++) join('desk');
  if (field) { join('sell'); join('buy'); }
  // and they arrive as well trained as a company of this size would have had them by now
  d.up = d.up || {}; let typing = 0; for (let k = 0; k < UPG.desk_hand.max; k++) if (UPG.desk_hand.lvl(k) <= lv) typing = k + 1;
  d.up.desk_hand = Math.max(d.up.desk_hand || 0, typing);
  d.office.moved = { clerks, field, typing };                    // the game says so once, the first time this company is opened
  if (d.quest && d.quest.i >= 11) d.quest.i += 2;        // Dot's list grew by two in the middle
}
function initOffice() { RT.offT = 0; for (const w of S.workers) { w.calls = null; w.keys = null; w.slip = 0; } }

// ---------------------------------------------------------------- the building: what is solid, and where people stand
function officeBoxes(add) {
  const x0 = lotX(OFF.x0), x1 = lotX(OFF.x1), y0 = lotY(OFF.y0), y1 = lotY(OFF.y1);
  add(x0, lotY(OFF.yt), x1, y0 + OFF.strip);                                           // the back wall, and the desks and cabinets along it
  add(x0 - 1, y0, x0 + 1, y1); add(x0, y1 - 1, x1, y1 + 1);
  add(x1 - 1, y0, x1 + 1, lotY(OFF.dy0)); add(x1 - 1, lotY(OFF.dy1), x1 + 1, y1);      // the east wall, either side of the door
}
const inOffice = (x, y) => x > lotX(OFF.x0) && x < lotX(OFF.x1) && y > lotY(OFF.yt) && y < lotY(OFF.y1);
const officeDoor = () => ({ x: lotX(OFF.x1 + 0.7), y: lotY((OFF.dy0 + OFF.dy1) / 2) });
const DESK_X = k => 4.95 + k * 0.86;
const deskSpot = k => ({ x: lotX(DESK_X(k)), y: lotY(OFF.y0) + 33 });
const traySpot = () => ({ x: lotX(3.45), y: lotY(OFF.y0) + 33 });
function carBay(w) {
  let k = 0; for (const x of S.workers) { if (x === w) break; if (fieldRole(x.role)) k++; }
  const bx = OFF.carX + k * OFF.carGap;
  return { x: lotX(bx), y: lotY(OFF.carY), a: 0, tx: Math.floor(bx), ty: 18, lane: 0, bx };
}
const carDoor = b => ({ x: b.x - 5, y: b.y + 21 });
function officeIdle(w) {
  if (!officeRole(w.role)) return null;
  const ya = lotY(OFF.y0) + 36, yb = lotY(OFF.y1) - 14, at = (xa, xb) => ({ x: lotX(xa + Math.random() * (xb - xa)), y: ya + Math.random() * (yb - ya) });
  if (w.role === 'desk') { if (w.lead || paperless() || Math.random() < 0.2) return at(3.3, 12.3); return deskSpot(Math.max(0, workersOf('desk').indexOf(w))); }
  if (!w.lead && Math.random() < 0.4) { const p = carDoor(carBay(w)); p.x += (Math.random() - 0.5) * 12; p.y += Math.random() * 7; return p; }
  return w.role === 'sell' ? at(12.9, 15.8) : at(16.3, 19.1);
}

// ---------------------------------------------------------------- order entry
const ediShare = () => EDI_SHARE[Math.min(EDI_SHARE.length - 1, upLv('edi'))];
const paperless = () => upLv('edi') >= EDI_SHARE.length - 1;
const careTips = () => (paperless() ? 0.01 * countOf('desk') : 0);                      // clerks with nothing to key look after customers instead
const rawOrders = () => { let n = 0; for (const o of S.orders) if (o.raw) n++; return n; };
const keyTime = (w, o) => (KEY_TIME[0] + KEY_TIME[1] * o.lines.length) * Math.pow(0.82, upLv('desk_hand')) * (w.sup ? 0.8 : 1);
// A new order: standing orders are already on file, and the EDI link brings its share in ready keyed. The rest come by
// telephone, and wait in the tray until a clerk has typed them up.
function orderArrives(o, kind) {
  if (kind === 'so') return;
  if (Math.random() < ediShare()) { S.stats.edi++; EV.push({ t: 'edi', o }); return; }
  o.raw = 1; o.due += KEY_GRACE; EV.push({ t: 'ring', o });
}
function keyed(o, w) {
  if (!o.raw) return;
  o.raw = 0; S.stats.keyed++; if (w) credit(w, 4);
  EV.push({ t: 'keyed', x: w ? w.x : lotX(DESK_X(0)), y: (w ? w.y : lotY(OFF.y0) + 33) - 34, o, by: w || null });
}
// the slip a clerk is working on just now, and which clerk (if any) has taken a given order from the tray
const deskOrder = w => (w.keys && w.slip > 0 ? w.keys[w.keys.length - w.slip] || null : null);
function clerkOn(o) { for (const w of S.workers) if (w.role === 'desk' && w.steps && w.keys && w.keys.includes(o)) return w; return null; }
function findDeskJob(w) {
  w.keys = null; w.slip = 0;
  if (paperless()) return false;
  const busy = new Set(); for (const x of S.workers) if (x.role === 'desk' && x !== w && x.steps && x.keys) for (const o of x.keys) busy.add(o);
  const list = S.orders.filter(o => o.raw && !busy.has(o)); if (!list.length) return creditJob(w);
  if (w.sup) list.sort((a, b) => a.due - b.due); else shuffle(list);                    // an office manager has the most pressing typed up first
  const mine = list.slice(0, list.length >= 6 ? 3 : list.length >= 3 ? 2 : 1), d = deskSpot(Math.max(0, workersOf('desk').indexOf(w))), t = traySpot();
  w.keys = mine; w.note = 'Keying in an order';
  const steps = [{ px: t.x + (hash2(w.id, 2, 5) - 0.5) * 24, py: t.y, face: -Math.PI / 2, dur: 0.35, pose: 'reach', done: () => { w.slip = mine.length; } }];
  mine.forEach((o, i) => steps.push({ px: d.x, py: d.y, face: -Math.PI / 2, dur: keyTime(w, o), pose: 'type', done: () => { w.slip = mine.length - i - 1; if (S.orders.includes(o)) keyed(o, w); } }));
  go(w, steps);
  return true;
}

// ---------------------------------------------------------------- who is ready to do business
const townOpen = c => !c.town || !!(S.towns[c.town] && S.towns[c.town].open);
const custReady = c => c.lvl <= WALKIN || (S.leads[c.id] || 0) >= leadNeed(c) || !!(S.cust[c.id] && S.cust[c.id].signed);
const farmReady = p => PROD[p].i <= WALKIN || !!S.talks[p] || !!S.farms[p];
const dealPay = () => DEAL_PAY + 0.01 * upLv('buy_deal');
const upsellMult = () => 1 + UPSELL + 0.1 * upLv('sell_up');
function busyCalls(role) { const s = new Set(); for (const w of S.workers) if (w.role === role && (w.out || w.steps) && w.calls) for (const c of w.calls) s.add(c.id); return s; }
const callNode = c => (c.kind === 'farm' ? W.farms[c.id].node : W.cust[c.id].node);
const callSpot = c => (c.kind === 'farm' ? { x: W.farms[c.id].cx, y: W.farms[c.id].cy, w: 0 } : W.cust[c.id]);
const callName = c => (c.kind === 'farm' ? 'the ' + PROD[c.id].one.toLowerCase() + ' farm' : CUST[c.id].name);

// sales reps: a cold call on a business that is not a customer yet, or a look in on one that is
function findSellJob(w) {
  w.calls = null;
  const out = busyCalls('sell'), cold = [], warm = [];
  for (const c of CUSTOMERS) {
    const wc = W.cust[c.id]; if (!wc || wc.node < 0 || out.has(c.id) || !townOpen(c)) continue;
    const cs = S.cust[c.id];
    if (cs && cs.signed) { if (!cs.up && S.t - (cs.vis == null ? -1e9 : cs.vis) > VISIT_GAP) warm.push(c); }
    else if (c.lvl <= S.level + 1 && !custReady(c)) cold.push(c);
  }
  if (!cold.length && !warm.length) return false;
  let calls;
  if (w.sup) {
    // a sales manager plans a round: the prospects wanted soonest, then accounts that are on the way
    cold.sort((a, b) => a.lvl - b.lvl); calls = cold.slice(0, 3);
    if (calls.length < 3 && warm.length) { const n0 = calls.length ? W.cust[calls[0].id].node : W.gateE; warm.sort((a, b) => roadDist(n0, W.cust[a.id].node) - roadDist(n0, W.cust[b.id].node)); calls = calls.concat(warm.slice(0, 3 - calls.length)); }
  } else calls = [pick(cold.length ? cold : warm)];
  return goCall(w, calls.map(c => ({ id: c.id, kind: 'cust' })));
}
// buyers: opening talks with a farm you do not buy from yet, or pressing one you do for a better price
function findBuyJob(w) {
  w.calls = null;
  const out = busyCalls('buy'), fresh = [], old = [];
  for (const d of PRODUCTS) {
    if (!W.farms[d.id] || out.has(d.id)) continue;
    const f = S.farms[d.id];
    if (f) { if ((f.deal || 0) < DEAL_MAX) old.push(d); }
    else if (d.i <= S.level + 1 && !farmReady(d.id)) fresh.push(d);
  }
  if (!fresh.length && !old.length) return false;
  let calls;
  if (w.sup) {
    // a head buyer goes where a better price counts for most: the produce you sell most of, and the terms nearest to moving
    const worth = d => ((S.stats.rec[d.id] || 0) + 1) * d.price / (DEAL_VISITS[S.farms[d.id].deal || 0] - (S.farms[d.id].dv || 0));
    fresh.sort((a, b) => a.i - b.i); old.sort((a, b) => worth(b) - worth(a)); calls = fresh.concat(old).slice(0, 2);
  } else calls = [pick(fresh.length ? fresh : old)];
  return goCall(w, calls.map(d => ({ id: d.id, kind: 'farm' })));
}
function goCall(w, calls) {
  const p = carDoor(carBay(w));
  w.calls = calls; w.note = 'Off to see ' + callName(calls[0]);
  go(w, [{ px: p.x, py: p.y, face: -Math.PI / 2, dur: 0.6, pose: 'reach', done: () => startCalls(w) }]);
  return true;
}
function startCalls(w) {
  let calls = (w.calls || []).filter(c => callNode(c) >= 0); if (!calls.length) { w.calls = null; return; }
  if (w.sup && calls.length > 1) { const left = calls; calls = []; let at = W.gateE; while (left.length) { let bi = 0, bd = 1e12; left.forEach((c, i) => { const d = roadDist(at, callNode(c)); if (d < bd) { bd = d; bi = i; } }); const c = left.splice(bi, 1)[0]; at = callNode(c); calls.push(c); } }
  w.calls = calls; w.out = true; w.steps = null; w.phase = null; w.pose = null; w.carry = null;
  w.trip = { calls, i: 0, at: -1 }; S.stats.calls++;
  callLeg(w);
  EV.push({ t: 'depart', x: w.veh.x, y: w.veh.y, kind: w.veh.kind });
}
function callLeg(w) {
  const tr = w.trip, v = w.veh, b = carBay(w);
  if (tr.i < tr.calls.length) {
    const c = tr.calls[tr.i], arrive = () => { w.dropT = w.dropMax = callTime(w, c); v.callAt = c; EV.push({ t: 'knock', x: v.x, y: v.y, kind: c.kind }); };
    if (tr.at < 0) driveTo(v, W.gateE, callNode(c), { head: [yardPt(b.bx + 1.2, 17.5), yardPt(37.4, 17.5)], kerb: true, aware: true }, arrive);
    else driveTo(v, tr.at, callNode(c), { kerb: true, aware: true }, arrive);
  } else {
    driveTo(v, tr.at, W.gateW, { tail: [yardPt(1, 17.5), yardPt(b.bx - 1.6, 17.5), { x: b.x, y: b.y, n: -1, ek: 0, rem: 0, spd: 0.5, face: 0 }], aware: true }, () => {
      const p = carDoor(b); w.out = false; w.trip = null; w.calls = null; makeWorkerVeh(w); w.x = p.x; w.y = p.y; w.think = 0.5; w.face = Math.PI / 2; w.path = [];
      EV.push({ t: 'carback', x: b.x, y: b.y });
    });
  }
}
function callTime(w, c) {
  if (c.kind === 'farm') { const f = S.farms[c.id]; return (f ? 7 + 2 * (f.deal || 0) : 10) * Math.pow(0.8, upLv('buy_talk')); }
  const cs = S.cust[c.id];
  return (cs && cs.signed ? 5 : 8 + CTYPES[CUST[c.id].type].size[1] / 10) * Math.pow(0.8, upLv('sell_pitch'));
}
function updateCall(w, dt) {
  if (!(w.dropT > 0)) return;
  w.dropT -= dt; if (w.dropT > 0) return;
  const tr = w.trip, c = tr.calls[tr.i];
  w.veh.callAt = null; callDone(w, c);
  tr.at = callNode(c); tr.i++; callLeg(w);
}
function callDone(w, c) {
  const at = callSpot(c), x = at.x, y = at.y - 50;
  credit(w, 10); w.st.trips++;
  if (c.kind === 'farm') {
    const p = c.id, f = S.farms[p];
    if (!f) { if (!S.talks[p]) { S.talks[p] = 1; S.stats.talks++; EV.push({ t: 'talks', p, x, y, w }); } return; }
    if ((f.deal || 0) >= DEAL_MAX) return;
    f.dv = (f.dv || 0) + 1;
    if (f.dv >= DEAL_VISITS[f.deal || 0]) { f.deal = (f.deal || 0) + 1; f.dv = 0; S.stats.deals++; EV.push({ t: 'deal', p, lv: f.deal, x, y, w }); }
    else { S.stats.haggles++; EV.push({ t: 'haggle', p, x, y, w, left: DEAL_VISITS[f.deal || 0] - f.dv }); }
    return;
  }
  const cs = S.cust[c.id];
  if (cs && cs.signed) { repCalled(c, cs); cs.up = 1; cs.vis = S.t; S.stats.visits++; EV.push({ t: 'visit', c: c.id, x, y, w }); }
  else if (!custReady(CUST[c.id])) { S.leads[c.id] = (S.leads[c.id] || 0) + 1; S.stats.leads++; EV.push({ t: 'lead', c: c.id, x, y, w, left: Math.max(0, leadNeed(CUST[c.id]) - S.leads[c.id]) }); }
}

// ---------------------------------------------------------------- one step of time
function updateOffice(dt) {
  RT.offT = (RT.offT || 0) - dt; if (RT.offT > 0) return; RT.offT = 1;
  // nothing ever waits for ever: with nobody on the desk at all, Dot types the orders up herself, slowly
  const none = countOf('desk') === 0, pl = paperless();
  for (const o of S.orders) if (o.raw && (pl || (none && S.t - o.t0 > 20))) keyed(o, null);
}
;(window.__stage = window.__stage || []).push('office.js loaded');
