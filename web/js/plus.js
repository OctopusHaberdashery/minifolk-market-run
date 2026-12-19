// Minifolk Market Run — added in 0.6: the things that make it a produce company rather than a parcel company.
// Freshness and quality control, ripening rooms, forklifts, checkers and credit notes, the seasons, a rival
// distributor, tenders, staff who grow into the job, and other ways to start a company.
'use strict';

// ---------------------------------------------------------------- tables
const YEAR = 24, SEASON_LEN = 6;                    // game days
const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
const SEASON_ICON = ['petal', 'icecream', 'leaf', 'snow'];
// how many days a case keeps on the rack, and the season it is at its best
const LIFE = { apple: 7, carrot: 7, lettuce: 3, tomato: 4, potato: 9, orange: 7, strawberry: 2.5, onion: 9, corn: 4, banana: 4, pepper: 5, grape: 4, broccoli: 4, lemon: 8, watermelon: 6, mushroom: 3, blueberry: 3, avocado: 4, pineapple: 6, peach: 3.5, pear: 5, cucumber: 4, cherry: 3, pumpkin: 10, plum: 4, aubergine: 5, mango: 4, raspberry: 2.5 };
const PEAK = { apple: 2, carrot: 3, lettuce: 0, tomato: 1, potato: 2, orange: 3, strawberry: 0, onion: 2, corn: 1, banana: 1, pepper: 1, grape: 2, broccoli: 0, lemon: 3, watermelon: 1, mushroom: 2, blueberry: 1, avocado: 3, pineapple: 3, peach: 1, pear: 2, cucumber: 0, cherry: 0, pumpkin: 2, plum: 2, aubergine: 1, mango: 1, raspberry: 1 };
const RIPENS = { tomato: 1, banana: 1, avocado: 1, peach: 1, pear: 1, mango: 1 };
const BERRY = { strawberry: 1, blueberry: 1, raspberry: 1, cherry: 1 };
const CRISP = 0.35, TIRED = 0.75;                   // shares of its life: younger than the first is crisp, older than the second is tired
const CRISP_PAY = 0.05, TIRED_CUT = 0.4, RIPE_PAY = 0.2;
const ROOM_CAP = [60, 140, 300], ROOM_LVL = 4, ROOM_MAX = 4;
const roomCost = n => nice(3500 * Math.pow(7, n));
const roomUpCost = r => nice(9000 * Math.pow(9, r.lv));
const FORK_LVL = 9, FORK_MAX = 4;
const forkCost = n => nice(9000 * Math.pow(6, n));
const BREAK_EVERY = 330, BREAK_LEN = 13;            // seconds of work between tea breaks, and how long one lasts
const CHECK_WAIT = 9;                               // a picked order waits this long for its check before a driver takes it anyway
const PICK_ERR = 0.07;
const RIVAL = 'Thistle & Co.', RIVAL_LVL = 6, RIVAL_GAP = 200, WOBBLE = 240;
const TENDER_LVL = 8, BID_PREM = [0.05, 0.2, 0.4], BID_ODDS = [0.9, 0.62, 0.3], BID_NAME = ['Keen', 'Fair', 'Rich'];
const WEEK_LEN = 2700;                              // a weekly challenge is scored on the first 45 minutes of play
const FLOOR = { recv: 1, pick: 1, qc: 1, check: 1 };
const TRAITS = {
  brisk: { name: 'Brisk', text: 'Walks 6% faster.' },
  careful: { name: 'Careful', text: 'Makes half as many mistakes and inspects twice as surely.' },
  strong: { name: 'Strong', text: 'Carries 15% more a trip.' },
  lark: { name: 'Early bird', text: '8% quicker before noon.' },
  owl: { name: 'Night owl', text: '8% quicker from the late afternoon on.' },
  cheery: { name: 'Cheery', text: 'Takes shorter tea breaks and comes back smiling.' },
};
const TRAIT_IDS = Object.keys(TRAITS);
const GRADE_NAME = ['New to it', 'Trained', 'Skilled', 'Expert'];
const trainCost = w => nice((ROLES[w.role].base * 6 + 150) * Math.pow(7, w.gr || 0));
const promoCost = role => Math.round(supCost(role, S.sups[role]) * 0.5);
const PERKS = {
  tips: { name: 'A good name', text: 'On-time tips are 5 points bigger.' },
  legs: { name: 'Well-worn boots', text: 'Everyone walks 6% faster.' },
  purse: { name: 'A full purse', text: 'The new company starts with 5,000 coins.' },
  fresh: { name: 'The cool-chain book', text: 'Produce keeps a quarter longer.' },
  friends: { name: 'The address book', text: 'Customers who buy from the rival need one visit, not two.' },
};
const SCEN = {
  classic: { name: 'A fresh little produce company', text: 'One rack of apples, one truck from the farm, one bicycle. The game as it was meant.' },
  thin: { name: 'On a shoestring', text: 'Every case sells for a quarter less. The same town, a much longer climb.' },
  heat: { name: 'Heatwave summer', text: 'It is always summer. Produce keeps half as long, fruit sells for 15% more, and the cool room earns its keep.' },
  week: { name: 'This week\'s challenge', text: '' },
};
const WEEK_RULES = {
  rainy: { name: 'A wet week', text: 'it rains from start to finish' },
  short: { name: 'Hot lorries', text: 'produce keeps half as long' },
  berry: { name: 'Berry fever', text: 'berries and cherries sell for double' },
  lean: { name: 'Tight purses', text: 'every case sells for 15% less' },
  boom: { name: 'Boom time', text: 'every order is 30% bigger' },
  feud: { name: 'A feud', text: RIVAL + ' is after your customers from the first day' },
  frost: { name: 'A hard frost', text: 'it is winter all week' },
};
const weekNow = () => Math.floor((Date.now() / 86400000 + 3) / 7);
function weekRules(wk) { const ids = Object.keys(WEEK_RULES), a = Math.floor(hash2(wk, 3, 11) * ids.length) % ids.length; let b = Math.floor(hash2(wk, 7, 13) * (ids.length - 1)) % (ids.length - 1); if (b >= a) b++; return [ids[a], ids[b]]; }

ROLES.qc = { name: 'Inspector', plural: 'Inspectors', col: '#2f9e96', base: 420, grow: 3.2, max: 4, lvl: 5, does: 'Meets each farm truck at its door, looks the load over and sends the poor cases back.' };
ROLES.check = { name: 'Checker', plural: 'Checkers', col: '#b07a2a', base: 260, grow: 2.8, max: 5, lvl: 3, does: 'Counts every staged order against its ticket before it leaves, and puts mistakes right.' };
Object.assign(UPG, {
  highbay: { group: 'depot', name: 'High-bay racking', max: 3, cost: k => nice(40000 * Math.pow(10, k)), lvl: k => 10 + k * 4, need: () => (S.forks || 0) > 0, needText: 'Needs a forklift', desc: () => 'Racks go up another level: every rack holds 20% more a step. Only a forklift can reach, so you need one.' },
  charger: { group: 'recv', name: 'Fast chargers', max: 3, cost: k => nice(15000 * Math.pow(8, k)), lvl: k => 10 + k * 3, desc: () => 'Forklifts charge 25% quicker a step.' },
  ethylene: { group: 'depot', name: 'Ripening gas', max: 3, cost: k => nice(8000 * Math.pow(9, k)), lvl: k => 5 + k * 5, desc: () => 'Ripening rooms finish 20% sooner a step.' },
  foodbank: { group: 'office', name: 'Food bank run', max: 1, cost: () => 1200, lvl: () => 3, desc: () => 'Produce past its best goes to the food bank instead of the bin. Every 400 cases given adds a point to on-time tips, up to 5.' },
});
for (const k of ['highbay', 'charger', 'ethylene', 'foodbank']) { UPG[k].id = k; }

// ---------------------------------------------------------------- saves
function v5Defaults(d, fresh) {
  const old = !fresh && !d.rival;
  d.v = 5;
  d.rooms = d.rooms || []; d.forks = d.forks || 0; d.slips = d.slips || 0; d.leadNames = d.leadNames || {};
  d.rival = d.rival || { held: {}, free: {}, t: RIVAL_GAP, won: 0, lost: 0 };
  d.tender = d.tender || { t: 600, offer: null, live: [], next: 1, won: 0, lost: 0 };
  d.mode = d.mode || { id: 'classic' };
  d.carry = d.carry || { maps: 0 }; d.carry.perks = d.carry.perks || [];
  d.plus = d.plus || {};
  const st = d.stats; for (const k of ['spoiled', 'bank', 'poor', 'rejected', 'ripe', 'wrong', 'caught', 'refund', 'credits', 'breaks', 'trained', 'promoted', 'tenders', 'won', 'lostc', 'checks', 'loads']) st[k] = st[k] || 0;
  for (const w of d.workers || []) { if (!w.trait) w.trait = TRAIT_IDS[Math.floor(hash2(w.id, 9, 41) * TRAIT_IDS.length) % TRAIT_IDS.length]; w.gr = w.gr || 0; }
  for (const r of d.rooms) { r.lots = r.lots || []; r.lv = r.lv || 0; }
  if (!old) return;
  // a company from before 0.6: nobody it could already sign has gone over to the rival behind its back
  const lv = d.level || 0; for (const c of CUSTOMERS) if (c.lvl <= lv + 1) d.rival.free[c.id] = 1;
  d.plus.moved = 1;                                  // the game says what is new once, the first time this company is opened
}
function initPlus() {
  plusMode();
  RT.plusT = 0; RT.roomAt = RT.roomAt || {}; RT.season = seasonNow(); RT.hol = null; RT.weekDone = false;
  for (const w of S.workers) { w.en = 0.35 + Math.random() * 0.65; w.brk = false; w.promo = w.promo ? 1 : 0; w.bat = 1; }
  for (const o of S.orders) o.chkBy = null;
  plusReset(); plusAssign();
  if (typeof seasonArt === 'function') seasonArt();
}
function plusReset() {
  for (const r of S.rooms) { r.inc = 0; for (const l of r.lots) l[3] = 0; }
  for (const o of S.orders) o.chkBy = null;
  for (const t of RT.trucks) t.qcBy = null;
  RT.slipRes = 0;
  for (const w of S.workers) w.brk = false;
}
function plusSite(block) {
  RT.roomAt = {};
  for (const r of S.rooms) { RT.roomAt[r.slot] = r; const [c, rw] = slotCR(r.slot); block(IX0 + 3 + 2 * c, IY0 + 2 * rw); block(IX0 + 4 + 2 * c, IY0 + 2 * rw); }
}
const roomAt = s => (RT.roomAt ? RT.roomAt[s] : null);

// ---------------------------------------------------------------- ways to start, and what is carried over
const MOD = {};
function plusMode() {
  for (const k in MOD) delete MOD[k];
  const m = S.mode || { id: 'classic' };
  if (m.id === 'thin') MOD.pay = 0.75;
  if (m.id === 'heat') { MOD.season = 1; MOD.life = 0.5; MOD.fruit = 1.15; }
  if (m.id === 'week') for (const r of m.rules || []) {
    if (r === 'rainy') MOD.rain = 1; if (r === 'short') MOD.life = 0.5; if (r === 'berry') MOD.berry = 2; if (r === 'lean') MOD.pay = 0.85;
    if (r === 'boom') MOD.size = 1.3; if (r === 'feud') MOD.feud = 1; if (r === 'frost') MOD.season = 3;
  }
}
const perk = id => !!(S.carry && S.carry.perks && S.carry.perks.includes(id));
const modPay = p => (MOD.pay || 1) * (MOD.fruit && PROD[p].cat === 'fruit' ? MOD.fruit : 1) * (MOD.berry && BERRY[p] ? MOD.berry : 1);
const plusPrice = p => seasonPay(p) * modPay(p);
const plusTips = () => (perk('tips') ? 0.05 : 0) + (upLv('foodbank') ? Math.min(0.05, Math.floor((S.stats.bank || 0) / 400) * 0.01) : 0);
function plusSize(c) { const cs = S.cust[c.id], h = holidayNow(); return (cs && cs.sore ? 0.8 : 1) * (MOD.size || 1) * (h && h.size ? h.size : 1); }

// ---------------------------------------------------------------- the seasons
// A new company opens its doors on the first day of autumn, with the apple harvest coming in.
const dayOfYear = d => (((d == null ? S.day : d) % YEAR) + YEAR) % YEAR;
const seasonAt = d => (MOD.season != null ? MOD.season : (2 + Math.floor(dayOfYear(d) / SEASON_LEN)) % 4);
const seasonNow = () => seasonAt(S.day);
const seasonDay = d => Math.floor(dayOfYear(d) % SEASON_LEN) + 1;
function seasonPay(p) { const s = seasonNow(), k = PEAK[p]; return k == null ? 1 : k === s ? 1.1 : (k + 2) % 4 === s ? 0.92 : 1; }
const seasonLoad = p => { const m = seasonPay(p); return m > 1 ? 0.85 : m < 1 ? 1.2 : 1; };
const inSeason = () => PRODUCTS.filter(p => PEAK[p.id] === seasonNow()).map(p => p.id);
const HOLS = [
  { s: 2, d: 3, len: 2, name: 'Pumpkin Week', prods: ['pumpkin', 'apple', 'corn', 'potato'], pay: 1.5, text: 'Pumpkins, apples, sweetcorn and potatoes sell for half as much again.' },
  { s: 3, d: 5, len: 1, name: 'The Midwinter Feast', pay: 1.2, size: 1.4, text: 'Every order is 40% bigger and everything sells for a fifth more.' },
  { s: 0, d: 3, len: 1, name: 'The Blossom Fair', prods: ['strawberry', 'cherry', 'lettuce', 'cucumber', 'broccoli'], pay: 1.5, text: 'Spring greens, strawberries and cherries sell for half as much again.' },
  { s: 1, d: 4, len: 1, name: 'Regatta Day', cat: 'fruit', pay: 1.35, size: 1.2, text: 'The whole town is on the quay: orders are a fifth bigger and fruit sells for a third more.' },
];
function holidayAt(d) {
  if (MOD.season != null) return null;
  const doy = dayOfYear(d), s = (2 + Math.floor(doy / SEASON_LEN)) % 4, k = Math.floor(doy % SEASON_LEN) + 1;
  return HOLS.find(h => h.s === s && k >= h.d && k < h.d + h.len) || null;
}
const holidayNow = () => holidayAt(S.day);
function holPay(p) { const h = holidayNow(); if (!h) return 1; if (h.prods) return h.prods.includes(p) ? h.pay : 1; if (h.cat) return PROD[p].cat === h.cat ? h.pay : 1; return h.pay; }
// the next holiday, and how many days off it is
function holidayNext() { for (let k = 1; k <= YEAR; k++) { const h = holidayAt(Math.floor(S.day) + k); if (h && h !== holidayNow()) return { h, days: k }; } return null; }
const dateText = d => SEASONS[seasonAt(d)] + ' ' + seasonDay(d);

// ---------------------------------------------------------------- freshness: every rack keeps its cases in the order they came
const lifeOf = p => (LIFE[p] || 5) * (MOD.life || 1) * (perk('fresh') ? 1.25 : 1);
function lotAdd(r, n, born, ripe) { if (n <= 0) return; const L = r.lots || (r.lots = []); let i = L.length; while (i > 0 && L[i - 1][1] > born) i--; L.splice(i, 0, [n, born, ripe ? 1 : 0]); }
// cases going on to a rack: a load nobody inspected has a few poor ones in it, which have most of their life behind them
function lotIn(r, n, t, ripe) {
  let bad = 0; if (t && t.q > 0) bad = Math.min(n, Math.floor(n * t.q + Math.random()));
  lotAdd(r, n - bad, S.day, ripe); if (bad) { lotAdd(r, bad, S.day - lifeOf(r.p) * 0.72, ripe); S.stats.poor += bad; }
  if (ripe) S.stats.ripe += n;
}
// a picker takes the oldest first; what they took is remembered on the order line
function lotsTake(r, n, l) {
  const L = r.lots || (r.lots = []), life = lifeOf(r.p), fx = l.fx || (l.fx = [0, 0, 0]); let left = n;
  while (left > 0 && L.length) { const a = L[0], k = Math.min(left, a[0]), f = (S.day - a[1]) / life; if (f < CRISP) fx[0] += k; else if (f > TIRED) fx[1] += k; if (a[2]) fx[2] += k; a[0] -= k; left -= k; if (a[0] <= 0) L.shift(); }
}
function syncLots(r) {
  const L = r.lots || (r.lots = []); let sum = 0; for (const a of L) sum += a[0];
  if (sum < r.stock) L.push([r.stock - sum, S.day, 0]);
  else if (sum > r.stock) { let cut = sum - r.stock; while (cut > 0 && L.length) { const k = Math.min(cut, L[0][0]); L[0][0] -= k; cut -= k; if (L[0][0] <= 0) L.shift(); } }
}
const freshPay = l => (l.fx ? Math.max(0.4, 1 + (CRISP_PAY * l.fx[0] - TIRED_CUT * l.fx[1] + RIPE_PAY * l.fx[2]) / Math.max(1, l.q)) : 1);
// how far through its life the oldest case on a rack is (0 fresh, 1 gone), and how many are tired
function rackAge(r) { const L = r.lots; if (!L || !L.length) return { f: 0, tired: 0, ripe: 0 }; const life = lifeOf(r.p); let tired = 0, ripe = 0; for (const a of L) { if ((S.day - a[1]) / life > TIRED) tired += a[0]; if (a[2]) ripe += a[0]; } return { f: clamp((S.day - L[0][1]) / life, 0, 1), tired, ripe }; }
function updateFresh(e) {
  const chill = e / DAY_LEN * 0.5;
  for (const r of S.racks) {
    syncLots(r); const L = r.lots, life = lifeOf(r.p);
    if (isCold(r.slot)) for (const a of L) a[1] += chill;                 // the cold room: everything in it ages half as fast
    let gone = 0;
    while (L.length && (S.day - L[0][1]) / life >= 1) { const n = Math.min(L[0][0], r.stock - r.res); if (n <= 0) break; L[0][0] -= n; r.stock -= n; gone += n; if (L[0][0] <= 0) L.shift(); }
    if (gone) { S.stats.spoiled += gone; if (upLv('foodbank')) S.stats.bank += gone; r.bump = 1; const rc = rackRect(r.slot); EV.push({ t: 'spoil', n: gone, p: r.p, x: rc.x + T, y: rc.y, bank: !!upLv('foodbank') }); }
  }
}

// ---------------------------------------------------------------- quality control at the dock
function loadQuality(p) {
  const f = S.farms[p]; let q = 0.07 - 0.025 * ((f && f.g) || 0) + (seasonPay(p) < 1 ? 0.03 : 0) + (S.wx.k === 'storm' ? 0.03 : 0);
  if (Math.random() < 0.08) q += 0.22;                                   // now and then a rough load
  return clamp(q, 0, 0.4);
}
const qcHold = t => !t.chk && t.wait < 6 && countOf('qc') > 0;           // receivers give the inspector a moment to get there
function findQcJob(w) {
  const list = RT.trucks.filter(t => t.state === 'dock' && !t.chk && !t.qcBy && t.left - t.res > 0); if (!list.length) return false;
  const t = list[0], door = doorPos(t.door); t.qcBy = w.id; w.note = 'Inspecting the ' + PROD[t.p].name.toLowerCase();
  go(w, [{ tx: door.tx, ty: door.ty, px: door.x + T * 0.5, py: door.y - 15, face: Math.PI, dur: (1.5 + t.left * 0.035) * Math.pow(0.9, w.gr || 0), pose: 'note', done: () => inspect(t, w) }]);
  return true;
}
function inspect(t, w) {
  t.qcBy = null; if (t.chk) return;
  const sure = w.trait === 'careful' ? 1 : 0.85, bad = Math.min(Math.max(0, t.left - t.res), Math.round(t.left * t.q * sure));
  t.left -= bad; t.q = t.q * (1 - sure); t.chk = 1; S.stats.loads++; credit(w, 6);
  if (bad > 0) { const coins = Math.round(bad * PROD[t.p].price * 0.5); S.stats.rejected += bad; earn(coins); EV.push({ t: 'reject', n: bad, p: t.p, coins, x: w.x, y: w.y - 40 }); }
  else EV.push({ t: 'passed', p: t.p, x: w.x, y: w.y - 40 });
}

// ---------------------------------------------------------------- ripening rooms
const ripeDays = () => 0.35 * Math.pow(0.8, upLv('ethylene'));
const roomCap = r => ROOM_CAP[r.lv];
const roomUsed = r => { let n = r.inc || 0; for (const l of r.lots) n += l[1]; return n; };
function roomFor(p) { if (!RIPENS[p]) return null; let best = null, br = 0; for (const r of S.rooms) { const room = roomCap(r) - roomUsed(r); if (room > br) { br = room; best = r; } } return best; }
const lotRipe = l => S.day - l[2] >= ripeDays();
function ripeWaiting(p) { let n = 0; for (const r of S.rooms) for (const l of r.lots) if (l[0] === p && lotRipe(l)) n += l[1]; return n; }
function inRooms(p) { let n = 0; for (const r of S.rooms) for (const l of r.lots) if (l[0] === p) n += l[1]; return n; }
// green fruit goes to a room when the racks can spare it; when they are nearly bare it goes straight out, green
function useRoom(p, racks) { if (!racks.length) return true; const cap = capOf(p); return ripeWaiting(p) > 0 || stockOf(p) + inRooms(p) >= 0.35 * cap; }
function recvToRoom(w, t, rm) {
  const door = doorPos(t.door), p = t.p, n = Math.min(recvCarry(w), t.left - t.res, roomCap(rm) - roomUsed(rm)), h = handleOf(w); if (n <= 0) return false;
  t.res += n; rm.inc = (rm.inc || 0) + n; w.note = 'Taking ' + PROD[p].name.toLowerCase() + ' to ripen';
  go(w, [
    { tx: door.tx, ty: door.ty, px: door.x + T * 0.42, py: door.y + (hash2(w.id, 1, 7) - 0.5) * 16, face: Math.PI, dur: 0.25 + n * h, pose: 'reach', done: () => { t.left -= n; t.res -= n; t.bump = 1; addCarry(w, p, n, -1); EV.push({ t: 'unload', x: w.x, y: w.y, n }); } },
    Object.assign(rackStand(rm), { face: -Math.PI / 2, dur: 0.25 + n * h, pose: 'reach', done: () => { rm.inc = Math.max(0, (rm.inc || 0) - n); w.carry = null; rm.lots.push([p, n, S.day, 0]); rm.bump = 1; S.stats.put += n; credit(w, n); EV.push({ t: 'put', x: w.x, y: w.y - 30, n, p }); } }),
  ]);
  return true;
}
// a receiver with nothing at the dock looks in on the rooms: whatever is ready goes to its rack
function ripeOut(w) {
  for (const rm of S.rooms) for (const l of rm.lots) {
    const free = l[1] - (l[3] || 0); if (free <= 0 || !lotRipe(l)) continue;
    const p = l[0], racks = racksOf(p).filter(r => rackRoom(r) > 0); if (!racks.length) continue;
    const from = rackStand(rm), rack = w.sup ? racks.reduce((a, b) => { const sa = rackStand(a), sb = rackStand(b); return tileDist(from.tx, from.ty, sa.tx, sa.ty) <= tileDist(from.tx, from.ty, sb.tx, sb.ty) ? a : b; }) : pick(racks);
    const n = Math.min(recvCarry(w), free, rackRoom(rack)), h = handleOf(w);
    l[3] = (l[3] || 0) + n; rack.inc += n; w.note = 'Bringing out ripe ' + PROD[p].name.toLowerCase();
    go(w, [
      Object.assign(from, { face: -Math.PI / 2, dur: 0.25 + n * h, pose: 'reach', done: () => { l[1] -= n; l[3] = Math.max(0, (l[3] || 0) - n); if (l[1] <= 0) { const i = rm.lots.indexOf(l); if (i >= 0) rm.lots.splice(i, 1); } rm.bump = 1; addCarry(w, p, n, rack.slot); } }),
      Object.assign(rackStand(rack), { face: -Math.PI / 2, dur: 0.25 + n * h, pose: 'reach', done: () => putAway(w, rack, n, p, null, 1) }),
    ]);
    return true;
  }
  return false;
}
function buildRoom(slot) {
  if (S.level < ROOM_LVL || S.rooms.length >= ROOM_MAX || RT.rackAt[slot] || roomAt(slot) || !slotOpen(slot) || !spend(roomCost(S.rooms.length))) return false;
  S.rooms.push({ slot, lv: 0, lots: [], inc: 0, bump: 1 }); buildSite();
  for (const w of S.workers.concat(RT.sups)) if (!w.out) { const [tx, ty] = tileOf(w.x, w.y); if (!walkable(tx, ty)) w.y += T; if (w.steps && w.phase === 'walk') { const p = stepSpot(w.steps[w.si]); w.path = walkPath(w, p.x, p.y); } else if (!w.steps) w.path = []; }
  const rc = rackRect(slot); EV.push({ t: 'built', x: rc.x + T, y: rc.y });
  return true;
}
function upRoom(slot) { const r = roomAt(slot); if (!r || r.lv >= ROOM_CAP.length - 1 || !spend(roomUpCost(r))) return false; r.lv++; r.bump = 1; EV.push({ t: 'buy' }); return true; }

// ---------------------------------------------------------------- forklifts
const forkMax = () => Math.min(FORK_MAX, Math.max(1, RT.L.rows - 1), countOf('recv'));
function plusAssign() { let n = S.forks || 0; for (const w of S.workers) if (w.role === 'recv') { w.fork = n-- > 0; if (w.bat == null) w.bat = 1; } else w.fork = false; }
function buyFork() { if (S.level < FORK_LVL || S.forks >= forkMax() || !spend(forkCost(S.forks))) return false; S.forks++; plusAssign(); EV.push({ t: 'forklift', x: lotX(IX0 + 1), y: lotY(IY0 + 2) }); return true; }
const chargeSpot = k => ({ px: lotX(IX0) + T * 0.5, py: lotY(IY0 + 2 + 2 * (k % Math.max(1, RT.L.rows - 1)) + 0.5) });
function goCharge(w) {
  const k = workersOf('recv').filter(x => x.fork).indexOf(w); w.note = 'Charging the forklift';
  go(w, [Object.assign(chargeSpot(Math.max(0, k)), { face: Math.PI, dur: 15 * Math.pow(0.75, upLv('charger')), done: () => { w.bat = 1; } })]);
  return true;
}
function recvCarry(w) { const n = carryOf('recv') * (w.trait === 'strong' ? 1.15 : 1); return Math.round(w.fork ? Math.max(24, n * 2.5) : n); }
const pickCarry = w => Math.round(carryOf('pick') * (w.trait === 'strong' ? 1.15 : 1));

// ---------------------------------------------------------------- staff: traits, training, tea, and promotion from the floor
function plusHire(w) { if (!w.trait) w.trait = pick(TRAIT_IDS); w.gr = w.gr || 0; w.en = 1; w.bat = 1; if (S.workers.includes(w)) plusAssign(); }
function plusSpeed(w) {
  let m = 1 + 0.03 * (w.gr || 0); const d = S.day % 1;
  if (w.trait === 'brisk') m *= 1.06;
  if (w.trait === 'lark' && d < 0.5) m *= 1.08;
  if (w.trait === 'owl' && d >= 0.62) m *= 1.08;
  if (w.fork) m *= 1.4;
  if (FLOOR[w.role]) m *= w.en > 0.6 ? 1.04 : w.en < 0.2 ? 0.93 : 1;
  if (perk('legs')) m *= 1.06;
  return m;
}
const plusHandle = w => Math.pow(0.94, w.gr || 0);
function trainWorker(id) { const w = S.workers.find(x => x.id == id); if (!w || w.role === 'haul' || (w.gr || 0) >= 3 || !spend(trainCost(w))) return false; w.gr = (w.gr || 0) + 1; w.pop = 1; S.stats.trained++; if (w.veh) w.veh.vmax = vehSpeed(w); EV.push({ t: 'trained', w, x: w.out && w.veh ? w.veh.x : w.x, y: (w.out && w.veh ? w.veh.y : w.y) - 40 }); return true; }
const canPromote = w => !!w && !w.lead && LEAD_ROLES.includes(w.role) && supAllowed(w.role) && !w.promo && ((w.gr || 0) >= 1 || badgeOf(w) >= 1);
function promote(id) { const w = S.workers.find(x => x.id == id); if (!canPromote(w) || !spend(promoCost(w.role))) return false; w.promo = 1; return true; }
function finishPromo(w) {
  const role = w.role, k = S.sups[role] || 0, i = S.workers.indexOf(w); if (i < 0) return;
  S.leadNames[role + k] = { name: w.name, head: w.head };
  S.workers.splice(i, 1); if (w.veh) { const vi = VEHS.indexOf(w.veh); if (vi >= 0) VEHS.splice(vi, 1); }
  S.sups[role] = k + 1; S.stats.promoted++; recomputeSup(); plusAssign();
  for (const d of S.workers) if (d.veh && !d.out && (d.role === role)) makeWorkerVeh(d);
  EV.push({ t: 'promoted', name: w.name, role, x: w.x, y: w.y - 40 });
}
const breakSpot = w => ({ px: lotX(IX0 + 0.55 + hash2(w.id, 4, 3) * 1.9), py: lotY(IY0 + 1.32 + hash2(w.id, 6, 5) * 0.3) });
function takeBreak(w) {
  w.note = 'On a tea break'; w.brk = true;
  go(w, [Object.assign(breakSpot(w), { face: Math.PI / 2, dur: BREAK_LEN * Math.pow(0.92, upLv('coffee')) * (w.trait === 'cheery' ? 0.7 : 1), done: () => { w.en = 1; w.brk = false; S.stats.breaks++; } })]);
  return true;
}
// what a floor worker does before looking for the usual work
function preJob(w) {
  if (!FLOOR[w.role]) return false;
  if (w.en < 0.12) return takeBreak(w);
  if (w.role === 'recv') { if (w.fork && w.bat < 0.15) return goCharge(w); if (S.rooms.length && (Math.random() < 0.5 || !RT.trucks.some(t => t.state === 'dock' && t.left - t.res > 0 && !qcHold(t))) && ripeOut(w)) return true; }
  return false;
}
function plusIdle(w, near) {
  const L = RT.L;
  if (w.role === 'qc') return near(IX0 + 1, IY0 + 1 + ((Math.random() * (L.H - 1)) | 0));
  if (w.role === 'check') return near(IX0 + L.W - 4, IY0 + 1 + 2 * ((Math.random() * L.rows) | 0));
  return null;
}

// ---------------------------------------------------------------- mistakes, the checker, and credit notes
function pickErr(w, o, total) {
  if (allPicked(o) && !o.rdy) o.rdy = S.t;
  const p = PICK_ERR * (w.sup ? 0.6 : 1) * (w.trait === 'careful' ? 0.5 : 1) * Math.pow(0.8, w.gr || 0) * (w.en < 0.2 ? 1.5 : 1);
  if (Math.random() < p) { o.wrong = Math.min(o.n, (o.wrong || 0) + 1 + ((total * 0.08) | 0)); o.chk = 0; }
}
const checkOK = o => !!o.chk || !allPicked(o) || S.t - (o.rdy || 0) > CHECK_WAIT || countOf('check') === 0;
function findCheckJob(w) {
  const list = S.orders.filter(o => o.slot >= 0 && !o.chk && !o.chkBy && allPicked(o) && o.lines.some(l => l.st > 0)); if (!list.length) return false;
  list.sort((a, b) => a.due - b.due); const o = list[0], sp = stageStand(o.slot); o.chkBy = w.id; w.note = 'Checking the order for ' + CUST[o.c].name;
  go(w, [Object.assign(sp, { px: sp.px - 13, face: -Math.PI / 2, dur: (1.1 + o.n * 0.025) * Math.pow(0.9, w.gr || 0), pose: 'note', done: () => {
    o.chkBy = null; if (!S.orders.includes(o)) return;
    o.chk = 1; S.stats.checks++; credit(w, 3);
    if (o.wrong) { S.stats.caught += o.wrong; EV.push({ t: 'caught', n: o.wrong, x: w.x, y: w.y - 36, c: o.c }); o.wrong = 0; } else EV.push({ t: 'checked', x: w.x, y: w.y - 36 });
  } })]);
  return true;
}
// the clerk types a credit note for a customer who was sent the wrong thing
function creditJob(w) {
  if ((S.slips || 0) - (RT.slipRes || 0) <= 0) return false;
  const d = deskSpot(Math.max(0, workersOf('desk').indexOf(w))); RT.slipRes = (RT.slipRes || 0) + 1; w.note = 'Typing a credit note';
  go(w, [{ px: d.x, py: d.y, face: -Math.PI / 2, dur: 4 * Math.pow(0.82, upLv('desk_hand')), pose: 'type', done: () => { RT.slipRes = Math.max(0, (RT.slipRes || 0) - 1); creditTyped(w); } }]);
  return true;
}
function creditTyped(w) {
  if ((S.slips || 0) <= 0) return; S.slips--; S.stats.credits++; if (w) credit(w, 3);
  for (const id in S.cust) if (S.cust[id].sore) { S.cust[id].sore = 0; EV.push({ t: 'credit', c: id, x: w ? w.x : lotX(DESK_X(0)), y: (w ? w.y : lotY(OFF.y0) + 33) - 34 }); break; }
}
// when an order is finished: was it right, and what do the rival and the contract make of it?
function orderOut(o, c, w, onTime) {
  const cs = S.cust[c.id]; let val = 0; for (const l of o.lines) val += casePrice(l.p) * l.q;
  if (o.wrong > 0) {
    const refund = Math.min(S.coins, Math.round(val * payMult(c) * o.wrong / Math.max(1, o.n) * 1.5));
    S.coins -= refund; S.stats.refund += refund; S.stats.wrong++; S.slips = (S.slips || 0) + 1; if (cs) cs.sore = 1;
    if (upLv('foodbank')) S.stats.bank += o.wrong;
    EV.push({ t: 'wrong', n: o.wrong, coins: refund, c: c.id, x: c.x, y: c.y - 84 });
  }
  if (cs) {
    cs.lr = onTime ? 0 : (cs.lr || 0) + 1;
    if (onTime && cs.wob) { cs.wob = 0; EV.push({ t: 'stayed', c: c.id, x: c.x, y: c.y - 84 }); }
  }
  if (o.ct) {
    const ct = S.tender.live.find(x => x.id === o.ct);
    if (ct) { const bonus = Math.round(val * payMult(c) * ct.prem); ct.val += val * payMult(c); if (onTime) ct.ok++; else ct.late++; earn(bonus); EV.push({ t: 'ctpay', coins: bonus, c: c.id, x: c.x, y: c.y - 100 }); }
  }
}
const accuracy = () => (S.stats.orders ? 1 - (S.stats.wrong || 0) / S.stats.orders : 1);

// ---------------------------------------------------------------- the rival
const rivalOn = () => S.level >= RIVAL_LVL || !!MOD.feud;
// does this customer buy from the rival? Decided by who they are, so it is the same every time you look
function rivalHolds(c) {
  const cs = S.cust[c.id]; if (cs && cs.signed) return false;
  if (S.rival.held[c.id]) return true;
  if (S.rival.free[c.id] || c.lvl < RIVAL_LVL || !rivalOn()) return false;
  return hash2(c.i, 5, 77) < 0.4;
}
const leadNeed = c => (rivalHolds(c) && !perk('friends') ? 2 : 1);
const rivalMult = c => (S && S.rival ? (S.rival.held[c.id] ? 0.5 : rivalHolds(c) ? 1.25 : 1) : 1);
function rivalShare() { let mine = 0, theirs = 0; for (const c of CUSTOMERS) { if (c.lvl > S.level || !townOpen(c)) continue; const cs = S.cust[c.id]; if (cs && cs.signed) mine++; else if (rivalHolds(c)) theirs++; } return { mine, theirs }; }
function plusSigned(c) { if (S.rival.held[c.id] || (rivalOn() && c.lvl >= RIVAL_LVL && hash2(c.i, 5, 77) < 0.4 && !S.rival.free[c.id])) { S.rival.won++; S.stats.won++; EV.push({ t: 'poached', c: c.id, x: W.cust[c.id].x, y: W.cust[c.id].y - 70 }); } delete S.rival.held[c.id]; S.rival.free[c.id] = 1; }
function updateRival(e) {
  if (!rivalOn()) return;
  for (const id in S.cust) {
    const cs = S.cust[id]; if (!cs.signed || !cs.wob || S.t < cs.wob) continue;
    cs.wob = 0;
    if ((cs.lr || 0) < 2) continue;
    // they have gone. The order they are still waiting for is honoured, and a rep can win them back
    cs.signed = false; cs.lr = 0; cs.up = 0; S.rival.held[id] = 1; delete S.rival.free[id]; S.leads[id] = 0; S.rival.lost++; S.stats.lostc++;
    const wc = W.cust[id]; EV.push({ t: 'lost', c: id, x: wc ? wc.x : 0, y: wc ? wc.y - 70 : 0 });
  }
  S.rival.t -= e * (MOD.feud ? 2 : 1); if (S.rival.t > 0) return;
  S.rival.t = RIVAL_GAP * (0.8 + Math.random() * 0.5);
  const soft = Object.keys(S.cust).filter(id => { const cs = S.cust[id]; return cs.signed && id !== 'c0' && !cs.wob && (cs.lr || 0) >= 2 && W.cust[id]; });
  if (!soft.length) return;
  const id = pick(soft); S.cust[id].wob = S.t + WOBBLE; EV.push({ t: 'courted', c: id, x: W.cust[id].x, y: W.cust[id].y - 70 });
}
function repCalled(c, cs) { if (cs && cs.wob) { cs.wob = 0; cs.lr = 0; EV.push({ t: 'stayed', c: c.id, x: W.cust[c.id].x, y: W.cust[c.id].y - 84 }); } }

// ---------------------------------------------------------------- tenders: a few days' standing business, bid for
const BIG_TYPES = { school: 1, hospital: 1, market: 1, hotel: 1, canteen: 1, zoo: 1, hall: 1, bistro: 1 };
function newTender() {
  const busy = new Set(S.tender.live.map(x => x.c));
  let pool = Object.keys(S.cust).filter(id => S.cust[id].signed && W.cust[id] && !busy.has(id) && !CUST[id].town);
  const big = pool.filter(id => BIG_TYPES[CUST[id].type]); if (big.length) pool = big;
  if (!pool.length) return false;
  const id = pick(pool), c = CUST[id], ct = CTYPES[c.type];
  S.tender.offer = { c: id, days: randInt(3, 5), q: Math.max(6, Math.round((ct.size[0] + ct.size[1]) / 2 * sizeMult(W.cust[id]) * 2.2)), until: S.t + 320 };
  EV.push({ t: 'tender', c: id });
  return true;
}
function bidOdds(k) { const of = S.tender.offer; if (!of) return 0; const cs = S.cust[of.c] || {}; return clamp(BID_ODDS[k] + 0.04 * (cs.stars || 0) + 0.03 * countOf('sell') - (cs.lr ? 0.1 : 0) - (cs.sore ? 0.1 : 0), 0.05, 0.97); }
function bidTender(k) {
  const of = S.tender.offer; if (!of || k < 0 || k > 2) return false;
  const odds = bidOdds(k); S.tender.offer = null; S.tender.t = rand(900, 1300);
  if (Math.random() < odds) {
    S.tender.live.push({ id: S.tender.next++, c: of.c, days: of.days, left: of.days, q: of.q, prem: BID_PREM[k], ok: 0, late: 0, val: 0, at: 0.24 + Math.random() * 0.4, placed: -1 });
    S.tender.won++; EV.push({ t: 'tenderwon', c: of.c, days: of.days, prem: BID_PREM[k] });
  } else { S.tender.lost++; EV.push({ t: 'tenderlost', c: of.c }); }
  return true;
}
function updateTenders(e) {
  const tn = S.tender;
  if (tn.offer && S.t > tn.offer.until) { EV.push({ t: 'tenderlost', c: tn.offer.c, late: true }); tn.offer = null; tn.lost++; tn.t = rand(700, 1000); }
  if (!tn.offer && S.level >= TENDER_LVL && tn.live.length < 2) { tn.t -= e; if (tn.t <= 0) tn.t = newTender() ? rand(900, 1300) : 120; }
  const day = Math.floor(S.day), d1 = S.day % 1;
  for (let i = tn.live.length - 1; i >= 0; i--) {
    const ct = tn.live[i], cs = S.cust[ct.c], wc = W.cust[ct.c];
    if (!cs || !cs.signed || !wc) { tn.live.splice(i, 1); continue; }
    if (ct.left > 0 && ct.placed < day && d1 >= ct.at && !cs.open) {
      const o = placeOrder(wc, cs, null, 'so');
      if (o) {
        // the contract fixes how much: scale what they asked for to it
        const f = ct.q / Math.max(1, o.n); let n = 0; for (const l of o.lines) { l.q = Math.max(1, Math.round(l.q * f)); n += l.q; }
        o.due += (n - o.n) * 2.2; o.n = n; o.ct = ct.id; ct.placed = day; ct.left--;
      }
    }
    if (ct.left <= 0 && !S.orders.some(o => o.ct === ct.id)) {
      const good = ct.ok >= Math.ceil(ct.days * 0.8); tn.live.splice(i, 1);
      if (good) { const bonus = Math.round(ct.val * 0.5); earn(bonus); S.stats.tenders++; EV.push({ t: 'ctdone', c: ct.c, coins: bonus, ok: ct.ok, days: ct.days, x: wc.x, y: wc.y - 80 }); }
      else { const fine = Math.min(S.coins, Math.round(ct.val * 0.3)); S.coins -= fine; EV.push({ t: 'ctfail', c: ct.c, coins: fine, ok: ct.ok, days: ct.days }); }
    }
  }
}

// ---------------------------------------------------------------- one step of time
function updatePlus(dt) {
  for (const w of S.workers) if (w.promo && !w.steps && !w.out) { finishPromo(w); break; }
  RT.plusT = (RT.plusT || 0) + dt; if (RT.plusT < 1) return;
  const e = RT.plusT; RT.plusT = 0;
  updateFresh(e);
  for (const w of S.workers) {
    if (FLOOR[w.role] && w.steps && !w.brk) w.en = Math.max(0, w.en - e / BREAK_EVERY);
    if (w.fork && w.steps && w.note !== 'Charging the forklift' && !w.brk) w.bat = Math.max(0, w.bat - e / 170);
  }
  for (const r of S.rooms) if (r.bump > 0) r.bump = Math.max(0, r.bump - e * 4);
  if (paperless() && S.slips > 0) creditTyped(null);
  else if (S.slips > 0 && countOf('desk') === 0 && Math.random() < 0.05) creditTyped(null);
  updateRival(e); updateTenders(e);
  // the calendar
  const s = seasonNow(); if (s !== RT.season) { RT.season = s; EV.push({ t: 'season', s }); }
  const h = holidayNow(); if (h !== RT.hol) { RT.hol = h; if (h) EV.push({ t: 'holiday', h }); }
  if (MOD.rain && !isWet()) setWeather('rain', true);
  if (S.mode.id === 'week' && !S.mode.done && S.playTime >= WEEK_LEN) { S.mode.done = 1; S.mode.score = S.stats.cases; EV.push({ t: 'weekdone', score: S.mode.score, wk: S.mode.wk }); }
}
;(window.__stage = window.__stage || []).push('plus.js loaded');
