// Minifolk Market Run — added in 0.3: the menus for the garage, the dispatch board, freight lines, regulars and the
// night shift, and what the game says and plays when the new things happen.
'use strict';

const cityName = () => MAPS[(S && S.map) || 0].name;
const clockAt = d => { d = ((d % 1) + 1) % 1; const h = Math.floor(d * 24), m = Math.floor((d * 24 - h) * 6) * 10; return h + ':' + String(m).padStart(2, '0'); };
const clockOf = () => clockAt(S.day);
const rushNow = () => { const d = S.day % 1; return (d > 0.3 && d < 0.38) || (d > 0.68 && d < 0.76); };
const nightNow = () => { const d = S.day % 1; return d < 0.21 || d > 0.86; };

// ---------------------------------------------------------------- the weather chip, and how busy the streets are
function updateHud2(L, dt) {
  const ic = S.wx.k === 'clear' && nightNow() ? 'moon' : WXK[S.wx.k].icon, ck = clockOf(), sn = seasonNow(), hol = holidayNow(), sig = ic + ck + sn + (hol ? 1 : 0);
  if (L.wx !== sig) { $('hWx').innerHTML = iconImg(ic) + iconImg(hol ? 'bunting' : SEASON_ICON[sn]) + `<span class="n">${ck}</span>`; L.wx = sig; }
  if (R.rainbow > 0) R.rainbow -= dt;
}
function wxInfo() {
  AUDIO.sfx('click');
  const k = WXK[S.wx.k], small = workersOf('drive').some(w => w.vl <= 2);
  let say = S.wx.k === 'storm' ? 'Everything on the road is a tenth slower.' : '';
  if (isWet() && small) say += upLv('rain') ? ' Your riders have their rain capes on.' : ' Bikes, trikes and scooters are a fifth slower in the wet. <b>Rain capes</b> (Team → Drivers) fix that.';
  if (rushNow()) say += ' It is rush hour, and the roads are busy.';
  toast(`<b>${k.name}</b>, ${clockOf()}.${say ? ' ' + say : ''}`, false, k.icon);
}
// more cars at rush hour, fewer at night; fewer people out in the rain. Anything added or taken away is out of sight.
function updateMix2(M) {
  M.rain = (R.wet || 0) * (1 - 0.6 * M.ware);
  if (!W.ready || !CARS.length) return;
  const q = QUALITY[GFX.ultra ? 'ultra' : SET.quality === 'ultra' ? 'high' : SET.quality] || QUALITY.medium, night = nightNow();
  const wantC = Math.round(q.cars * (rushNow() ? 1.3 : night ? 0.55 : 1)) + (RT.amb ? 1 : 0), wantP = Math.round(q.peds * (night ? 0.35 : 1) * (isWet() ? 0.55 : 1));
  const V = R.view, seen = o => !V || (o.x > V.x0 - 80 && o.x < V.x1 + 80 && o.y > V.y0 - 80 && o.y < V.y1 + 80);
  if (CARS.length < wantC) { setAmbient(CARS.length + 1, PEDS.length); if (seen(CARS[CARS.length - 1])) CARS.pop(); }
  else if (CARS.length > wantC) for (let i = CARS.length - 1; i > 0; i--) { const v = CARS[i]; if (!v.amb && v.kind !== 'bus' && !v.pull && !seen(v)) { CARS.splice(i, 1); break; } }
  if (PEDS.length < wantP) { setAmbient(CARS.length, PEDS.length + 1); if (seen(PEDS[PEDS.length - 1])) PEDS.pop(); }
  else if (PEDS.length > wantP) for (let i = PEDS.length - 1; i >= 0; i--) if (!seen(PEDS[i])) { PEDS.splice(i, 1); break; }
}

// ---------------------------------------------------------------- live numbers for the panels
function liveVal2(a, b) {
  if (a === 'line') {
    const q = lineQ(b), wait = dockWaiting(b), rail = b === 'rail', home = rail ? 'yard' : 'quay';
    if (q.state === home) return (q.n ? `Loading, ${q.n} aboard` : wait ? 'Loading' : `Waiting at the ${home}`) + (wait ? ` · ${wait} more on the ${rail ? 'platform' : 'quayside'}` : '');
    if (q.state === 'halt' || q.state === 'town') return 'Unloading at ' + TOWN[LINE[b].town].name;
    return q.dir > 0 ? `On the way with ${q.n} cases` : 'Coming back empty' + (wait ? ` · ${wait} waiting` : '');
  }
  const w = findWorker(b); if (!w) return '';
  if (a === 'wearb') return w.mods && w.mods.ev ? 0 : clamp(w.wear || 0, 0, 1);
  if (a === 'wear') return w.fixT > 0 ? 'Broken down at the roadside' : w.mods && w.mods.ev ? 'Electric: nothing to wear out' : !wears(w) ? 'Good as new' : w.wear >= 1 ? 'Worn out: 15% slower, and may break down' : w.wear >= 0.7 ? 'Due a service' : w.wear >= 0.25 ? 'A few miles on the clock' : 'Running sweetly';
  return '';
}

// ---------------------------------------------------------------- Fleet → Dispatch
function dispatchBody() {
  const ds = workersOf('drive'), out = ds.filter(w => w.out && w.trip && w.trip.stops), lead = S.sups.drive, st = S.stats;
  let h = `<div class="card"><div class="row">${iconImg('route', 'lg')}<div class="grow"><div class="t">${lead ? 'The dispatch board' : 'No Dispatcher yet'}</div><div class="s">${lead ? 'Your Dispatcher bundles nearby drops into one round and puts the stops in order, so nobody crosses their own tracks.' : ds.length >= SUP_AT ? 'Drivers set off with whatever is nearest the door. A <b>Dispatcher</b> (Team → Drivers) plans proper multi-drop rounds.' : `With ${SUP_AT} drivers you can hire a <b>Dispatcher</b>, who plans multi-drop rounds.`}</div></div></div>
    <div class="btns" style="margin-top:.4rem"><button class="btn sm ${R.routes ? 'green' : ''}" data-a="routes">${iconImg('eye', 'sm')} ${R.routes ? 'Rounds shown on the map' : 'Show every round on the map'}</button></div></div>`;
  h += `<div class="tiles"><div class="tile"><b>${out.length}/${ds.length}</b>out now</div><div class="tile"><b>${fmt(st.runs)}</b>rounds driven</div><div class="tile"><b>${st.runs ? (st.drops / st.runs).toFixed(1) : '—'}</b>drops a round</div></div>`;
  if (!out.length) h += '<p class="s">Everybody is at the depot just now.</p>';
  for (const w of out) {
    const tr = w.trip, left = tr.stops.slice(tr.i), n = left.reduce((a, s) => a + s.n, 0);
    h += `<div class="card"><div class="row"><img class="bimg" style="height:2rem" src="${vehURL(VEH[w.vl].id)}"><div class="grow"><div class="t">${esc(w.name)} <span class="s">${left.length ? left.length + (left.length === 1 ? ' drop' : ' drops') + ' to go · ' + n + ' cases' : 'heading home'}</span></div></div><button class="btn sm" data-a="who" data-v="${w.id}">${iconImg('eye', 'sm')}</button></div>
      <div class="row wrap">${left.map((s, i) => { const c = CUST[s.o.c], late = S.t > s.o.due; return `<span class="chip ${late ? 'bad' : ''}"><b style="margin:0 .25rem 0 .3rem">${i + 1}</b>${iconImg(CTYPES[c.type].icon, 'sm')}${esc(c.name)}</span>`; }).join('')}</div></div>`;
  }
  const hs = S.workers.filter(w => w.role === 'haul' && w.out);
  if (hs.length) h += '<div class="sec">Out of town</div>' + hs.map(w => `<div class="hbar">${iconImg('truck')}<span class="nm" style="width:auto">${esc(w.name)}</span><span class="s" data-live="wt:${w.id}"></span></div>`).join('');
  return h + '<p class="s">Tap a driver, or one of their vehicles, to see that round as a dotted line with its stops numbered.</p>';
}

// ---------------------------------------------------------------- Fleet → Garage
function garageRow(w) {
  const v = VEH[w.vl], mods = Object.keys(MODS).filter(k => w.vl >= 3).map(k => w.mods[k] ? `<span class="chip ok">${iconImg(MODS[k].icon, 'sm')}${MODS[k].name}</span>` : buyBtn('mod', w.id + ':' + k, modCost(w, k), MODS[k].name, needLv(MODS[k].lvl))).join('');
  return `<div class="card"><div class="row"><img class="bimg" style="height:2.2rem" src="${vehURL(v.id)}"><div class="grow"><div class="t">${esc(w.name)} · ${v.name}</div><div class="s" data-live="wear:${w.id}"></div>${liveBar('wearb:' + w.id, 'wear')}</div>${wears(w) && w.wear >= 0.25 && !(w.fixT > 0) ? buyBtn('service', w.id, serviceCost(w), 'Service') : ''}</div>${mods ? `<div class="row wrap" style="margin-top:.35rem">${mods}</div>` : ''}</div>`;
}
function garageBody() {
  const ds = workersOf('drive'), motors = ds.filter(motor), m = MECH[S.mech], open = S.level >= MECH[0].lvl;
  let h = '';
  if (!open) h += `<div class="card locked"><div class="row">${iconImg('spanner', 'lg')}<div class="grow"><div class="t">The garage</div><div class="s">Opens at ${lvl1(MECH[0].lvl)}. Until then nothing wears out.</div></div>${iconImg('lock')}</div></div>`;
  else {
    h += `<div class="card"><div class="row">${iconImg('spanner', 'lg')}<div class="grow"><div class="t">${S.mech ? MECH[S.mech - 1].name : 'No mechanic'}</div><div class="s">${S.mech >= 2 ? 'Services every vehicle between rounds in half the time, and keeps them tuned 5% quicker.' : S.mech ? 'Services every vehicle between rounds, so nothing breaks down.' : 'Anything with an engine wears as it drives. Worn out, it is 15% slower and may break down mid-round. Service them here, or hire a mechanic to do it between rounds.'}</div></div>${m ? buyBtn('mech', '', m.cost, S.mech ? 'Promote' : 'Hire', needLv(m.lvl)) : '<span class="chip ok">Best</span>'}</div></div>`;
    const due = motors.filter(w => wears(w) && w.wear >= 0.25 && !(w.fixT > 0)), tot = due.reduce((a, w) => a + serviceCost(w), 0);
    if (!S.mech && due.length > 1) h += `<div class="btns">${buyBtn('serviceall', '', tot, `Service all ${due.length}`)}</div>`;
  }
  h += '<div class="sec">Vehicles</div>' + (motors.map(garageRow).join('') || '<p class="s">Nothing with an engine yet. Bikes and trikes never need the garage.</p>');
  if (motors.length && motors.length < ds.length) h += '<p class="s">Bikes and trikes never need the garage.</p>';
  h += `<p class="s">${iconImg('snow', 'sm')} A <b>fridge unit</b> makes everything aboard worth 6% more. ${iconImg('bolt', 'sm')} <b>Electric drive</b> is 6% quicker and never wears out. Both fit vans and bigger.</p>`;
  const pages = scrapPages();
  h += '<div class="sec">Livery</div><div class="grid">' + LIVERIES.map(l => `<div class="cell ${S.livery === l.id ? 'sel' : ''} ${l.need > pages ? 'dim' : ''}" data-a="livery" data-v="${l.id}"><span class="sw" style="background:linear-gradient(135deg,${l.a} 0 55%,${l.b} 55%)"></span>${l.name}<div class="hv">${l.need > pages ? iconImg('lock', 'sm') + l.need + ' pages' : S.livery === l.id ? 'on the fleet' : 'ready'}</div></div>`).join('') + '</div>';
  return h + `<p class="s">New colours come from the paint shop as the <b>Scrapbook</b> fills up. You have ${pages} pages.</p>`;
}
function fleetClick(a, v, el) {
  if (a === 'routes') { R.routes = !R.routes; renderPanel(true); if (R.routes) { flyTo(viewTarget('city'), 1.2); if (innerWidth < 700) closePanel(); } }
  else if (a === 'who') { const w = findWorker(v); if (w) { openPanel('worker', w.id); flyFocus(w.out && w.veh ? { x: w.veh.x, y: w.veh.y, z: 0.5 } : { x: w.x, y: w.y, z: 0.8 }, 0.9); } }
  else if (a === 'line') tryBuy(el, () => openLine(v));
  else if (a === 'lineup') tryBuy(el, () => upLine(v));
  else garageClick(a, v, el);
}
function garageClick(a, v, el) {
  if (a === 'service') tryBuy(el, () => serviceVeh(+v));
  else if (a === 'serviceall') tryBuy(el, () => serviceAll());
  else if (a === 'mech') tryBuy(el, () => hireMech());
  else if (a === 'mod') { const [id, k] = v.split(':'); tryBuy(el, () => buyMod(+id, k)); }
  else if (a === 'livery') { if (setLivery(v)) renderPanel(true); else { shake(el); toast(`The paint shop mixes that one once the Scrapbook has ${LIVERIES.find(l => l.id === v).need} pages.`, true, 'brush'); } }
}
// one driver, seen from their own panel
function driverExtra(w) {
  const n = doorsKnown(w);
  let h = `<div class="card"><div class="row">${iconImg('door', 'lg')}<div class="grow"><div class="t">${n ? `Knows ${n} ${n === 1 ? 'door' : 'doors'} by heart` : 'Still learning the doors'}</div><div class="s">After ${KNOW_AT} drops at one customer, ${esc(w.name)} knows the quick way in there: unloading takes 40% less time, and an on-time drop pays 5% more.</div></div></div></div>`;
  if (motor(w)) h += garageRow(w);
  return h;
}

// ---------------------------------------------------------------- Fleet → Out of town: the barge, the train and the coaster
function lineCard(t) {
  const ln = LINE_OF[t.id]; if (!ln) return '';
  const st = S.lines[ln.id], ic = ln.id === 'rail' ? 'train' : 'anchor', p = termPos(ln.id), bar = 'margin-top:.5rem;padding-top:.45rem;border-top:2px dashed rgba(61,42,31,.25)';
  if (!st || !st.open) return `<div class="row" style="${bar}">${iconImg(ic, 'lg')}<div class="grow"><div class="t">${ln.name}</div><div class="s">${ln.blurb} Your ${t.truck} then only runs as far as ${ln.from}, and orders from ${t.name} come in half as often again.</div></div>${findBtn(p.x, p.y, 0.5)}</div><div class="btns" style="margin-top:.4rem">${buyBtn('line', ln.id, ln.fee, 'Charter it', needLv(ln.lvl))}</div>`;
  return `<div class="row" style="${bar}">${iconImg(ic, 'lg')}<div class="grow"><div class="t">${ln.name} · ${lineCap(ln.id)} cases</div><div class="s" data-live="line:${ln.id}"></div></div>${findBtn(p.x, p.y, 0.5)}${st.lv < LINE_CAP.length - 1 ? buyBtn('lineup', ln.id, lineUpCost(ln, st.lv), LINE_CAP[st.lv + 1] + ' cases') : '<span class="chip ok">Biggest</span>'}</div>`;
}

// ---------------------------------------------------------------- Customers: who is behind the counter
function regularLine(c, cs) {
  const fav = favOf(c.id), who = whoOf(c.id);
  return `<div class="s">${iconImg(fav, 'sm')} ${who} pays 10% more for ${PROD[fav].name.toLowerCase()}${cs.stars >= SO_STARS ? ` · ${iconImg('clock', 'sm')} standing order at ${clockAt(soTime(c.id))}${cs.run ? `, <b>${cs.run}</b> on time in a row` : ''}` : ` · a standing order from ${SO_STARS} stars`}</div>`;
}

// ---------------------------------------------------------------- Depot: where the racks stand
function slotCard() {
  const pl = slotPlan(); if (!pl) return '';
  const lead = S.sups.pick, worth = worthReslot(pl), cut = Math.round((1 - pl.best / pl.now) * 100), cold = coldRows() > 0, more = pl.coldBest - pl.coldNow;
  const s = worth ? `Moving ${pl.moves} ${pl.moves === 1 ? 'rack' : 'racks'} would ${cut > 0 ? `cut the pickers' walk by <b>${cut}%</b>` : 'tidy the floor'}${more > 0 ? `${cut > 0 ? ' and' : ''} put <b>${more}</b> more fruit ${more === 1 ? 'rack' : 'racks'} in the cold room` : ''}.` : `Fast sellers are nearest the staging floor${cold ? ', and the fruit is in the cold room' : ''}. Nothing to move.`;
  return `<div class="card"><div class="row">${iconImg('clipboard', 'lg')}<div class="grow"><div class="t">Slotting</div><div class="s">${s}${worth && !lead ? ` A <b>${ROLES.pick.lead}</b> can re-slot the floor for you.` : ''}</div></div>${!worth ? '<span class="chip ok">Well slotted</span>' : lead ? '<button class="btn sm green" data-a="reslot">Re-slot</button>' : `<span class="chip">Needs a lead</span>`}</div></div>`;
}

// ---------------------------------------------------------------- Office: stories, and the way to the second city
function talesHtml() {
  return '<div class="sec">Stories</div><div class="scrap">' + TALES.slice().sort((a, b) => (S.tales[b.id] ? 1 : 0) - (S.tales[a.id] ? 1 : 0)).map(t => { const done = S.tales[t.id], have = Math.min(t.need, t.have() || 0); return `<div class="card ${done ? 'sel' : 'todo'}"><div class="row">${iconImg(done ? t.icon : 'lock')}<div class="grow"><div class="t" style="font-size:.85rem">${done ? esc(t.name) : '???'}</div><div class="s">${done ? t.text : 'A story not yet told.'}</div>${done ? '' : t.need > 1 ? `<div class="bar" style="margin-top:.2rem"><i style="width:${(have / t.need * 100).toFixed(1)}%"></i></div>` : ''}</div></div></div>`; }).join('') + '</div>';
}
function voyageCard() {
  const nx = MAPS[(S.map + 1) % MAPS.length], pc = 20 * ((S.carry.maps || 0) + 1);
  return `<div class="card"><div class="row">${iconImg('anchor', 'lg')}<div class="grow"><div class="t">A second city: ${nx.name}</div><div class="s">${nx.bay ? 'A harbour city across the water, with ferries on the bay and streets steep enough to slow a bike.' : 'Back where it all began, with everything you have learned.'} Start again there with your scrapbook, your livery and your Golden Crates, and a founder's good name that makes every case worth <b>${pc}%</b> more.</div></div></div><div class="btns" style="margin-top:.4rem"><button class="btn green" data-a="voyage">${iconImg('anchor', 'sm')} Set sail</button></div></div>`;
}
function askVoyage() {
  const nx = MAPS[(S.map + 1) % MAPS.length], pc = 20 * ((S.carry.maps || 0) + 1); UI.paused = true;
  modal(`<div class="burst">${iconImg('anchor', 'xl')}</div><h2>Set sail for ${nx.name}?</h2><p class="p">This save becomes a brand-new company in <b>${nx.name}</b>: one rack, one bike and 400 coins.<br><br><b>Coming with you:</b> the scrapbook, your livery, your Golden Crates, and +${pc}% on every case.<br><b>Staying behind:</b> ${cityName()}'s racks, team, vehicles and coins. There is no way back.</p><div class="btns"><button class="btn" data-a="no">Not yet</button><button class="btn green" data-a="go">Set sail</button></div>`,
    a => { closeModal(); UI.paused = false; if (a === 'go') pickKeepsake(); }, () => { closeModal(); UI.paused = false; });
}
function arriveVoyage() {
  closePanel(); UI.paused = false; UI.hintMini = false; UI.outT = {}; R.routes = false; R.sel = null;
  for (const k in vURL) delete vURL[k];
  buildHud(); pcHud(); flushChunks();
  const wh = viewTarget('warehouse'), c = viewTarget('city'); CAM.x = c.x; CAM.y = c.y; CAM.z = c.z; CAM.fly = null; clampCam(); flyTo(wh, 3.6);
  AUDIO.sfx('town'); saveGame();
  celebrate({ title: 'Welcome to ' + cityName() + '!', sub: 'A new city, and one rack of apples', icon: 'anchor', big: true });
}

// ---------------------------------------------------------------- the night shift report
const NIGHT_LINES = { recv: 'Had every truck unloaded before the kettle boiled.', pick: 'Did not put one case on the wrong pallet all night.', drive: 'Knew every short cut in the dark.', haul: 'Drove through the night and was back for breakfast.' };
function nightReport(then) {
  const r = RT.away; if (!r || !UI.inGame || modalOpen()) { if (then) then(); return; }
  RT.away = null; UI.paused = true; AUDIO.sfx('quest'); UI.coin = S.coins - r.coins;
  const hrs = r.hours >= 1 ? (Math.round(r.hours * 10) / 10) + (r.hours >= NIGHT_HOURS ? ' hours, a full shift' : ' hours') : Math.round(r.hours * 60) + ' minutes';
  modal(`<div class="burst">${iconImg('moon', 'xl')}</div><h2>The night shift report</h2><p class="p">While you were away the night crew kept a few rounds going for <b>${hrs}</b>.</p>
    <div class="tiles"><div class="tile"><b>${fmt(r.cases)}</b>cases moved</div><div class="tile"><b>+${fmt(r.coins)}</b>coins taken</div><div class="tile"><b>${Math.round(r.share * 100)}%</b>of daytime pace</div></div>
    ${r.best ? `<div class="card" style="text-align:left;margin-top:.5rem"><div class="row"><img class="bimg" style="width:2.6rem;height:2.9rem" src="${figureURL(r.best.role === 'haul' ? 'drive' : r.best.role, r.best.head, false, false)}"><div class="grow"><div class="t">Star of the night: ${esc(r.best.name)}</div><div class="s">${NIGHT_LINES[r.best.role] || NIGHT_LINES.pick}</div></div></div></div>` : ''}
    <div class="card" style="text-align:left"><div class="row">${iconImg(r.trouble.icon, 'lg')}<div class="grow"><div class="t">In the log book</div><div class="s">${esc(r.trouble.text)}</div></div></div></div>
    <div class="btns"><button class="btn green" data-a="ok">Morning, all</button></div>`, () => { closeModal(); UI.paused = false; flyCoins(innerWidth / 2, innerHeight / 2, 6); if (then) setTimeout(then, 900); });
}

// ---------------------------------------------------------------- what the new happenings look and sound like
function onGameEvent2(e) {
  const near = CAM.z > 0.3;
  switch (e.t) {
    case 'weather': {
      UI.lastHud.wx = null; const k = WXK[e.k];
      if (e.k === 'rain' || e.k === 'storm' || e.k === 'fog') { AUDIO.sfx(e.k === 'storm' ? 'thunder' : e.k === 'rain' ? 'rainstart' : 'wx'); toast(`<b>${k.name}.</b> ${k.say}`, false, k.icon); }
      break;
    }
    case 'rainbow': R.rainbow = 34; AUDIO.sfx('rainbow'); toast('The rain has stopped, and there is a <b>rainbow</b> over the depot.', false, 'rainbow'); break;
    case 'grow':
      flushChunks(); AUDIO.sfx('built');
      if (e.town) toast(`<b>${TOWN[e.town].name}</b> is growing: new roofs are going up.`, false, 'city');
      else celebrate({ title: cityName() + ' is growing!', sub: 'New buildings on the empty lots · +' + fmt(e.coins) + ' coins', icon: 'city' });
      break;
    case 'standing': AUDIO.world('order', e.x, e.y); fxRing(e.x, e.y, '#cfe4ff', 46); if (near) fxText(e.x, e.y - 16, 'Standing order', '#cfe4ff', 'clock'); break;
    case 'favour': AUDIO.sfx('bigorder'); fxRing(e.x, e.y, '#f08ab0', 70); toast(`<b>${whoOf(e.c)}</b> at ${esc(CUST[e.c].name)} asks a favour: ${e.o.n} cases, as quick as you can. It pays well over the odds.`, false, 'heart'); break;
    case 'thanks': { AUDIO.sfx('star'); fxBurst(e.x, e.y, '#f08ab0', 16, 110); const [sx, sy] = w2s(e.x, e.y); flyCoins(sx, sy, 5); toast(`${whoOf(e.c)} at <b>${esc(CUST[e.c].name)}</b> has had ${e.run} standing orders in a row on time, and sent ${iconImg('coin', 'sm')}${fmt(e.coins)} to say thank you.`, false, 'heart'); break; }
    case 'runlost': toast(`A standing order for ${esc(CUST[e.c].name)} went out late. ${whoOf(e.c)} had counted ${e.run} in a row.`, true, 'clock'); break;
    case 'favdone': AUDIO.world('tip', e.x, e.y); fxText(e.x, e.y - 44, 'Favour done! +' + fmt(e.coins), '#ffd0e0', 'heart'); break;
    case 'knows': fxText(e.x, e.y, 'Knows the way in', '#c8f0a8', 'door'); if (!S.seen.knows) { S.seen.knows = true; toast(`${esc(e.w.name)} now knows the quick way in at <b>${esc(CUST[e.c].name)}</b>, and unloads there in half the time.`, false, 'door'); } break;
    case 'service': AUDIO.sfx('service'); if (e.auto && near && e.w.veh) fxText(e.w.veh.x, e.w.veh.y - 30, 'Serviced', '#c8f0a8', 'spanner'); break;
    case 'mech': AUDIO.sfx('hire'); celebrate({ title: MECH[e.lv - 1].name + ' hired', sub: 'Every vehicle is serviced between rounds', icon: 'spanner' }); break;
    case 'mod': AUDIO.sfx('built'); toast(`${esc(e.w.name)}'s ${VEH[e.w.vl].name.toLowerCase()} now has ${e.k === 'ev' ? 'an <b>electric drive</b>' : 'a <b>fridge unit</b>'}.`, false, MODS[e.k].icon); break;
    case 'livery': for (const k in vURL) delete vURL[k]; AUDIO.sfx('buy'); UI.sig = ''; break;
    case 'worn': if (!S.mech) toast(`${esc(e.w.name)}'s ${VEH[e.w.vl].name.toLowerCase()} is worn out and running slow. It needs a service: <b>Fleet → Garage</b>.`, true, 'spanner'); break;
    case 'brokedown': AUDIO.world('breakdown', e.x, e.y); fxText(e.x, e.y - 30, 'Broken down!', '#ffb0a0', 'spanner'); toast(`${esc(e.w.name)} has <b>broken down</b> at the roadside. A service in the garage would have caught it.`, true, 'spanner'); break;
    case 'fixed': AUDIO.world('service', e.x, e.y); fxText(e.x, e.y - 30, 'Going again', '#c8f0a8', 'spanner'); break;
    case 'line': { AUDIO.sfx('town'); const ln = LINE[e.id], p = termPos(e.id); closePanel(); flyTo({ x: p.x, y: p.y - 40, z: 0.5 }, 2); celebrate({ title: ln.name + ' chartered!', sub: `Loads for ${TOWN[ln.town].name} now go from ${ln.from}`, icon: e.id === 'rail' ? 'train' : 'anchor', big: true }); saveGame(); break; }
    case 'linedrop': AUDIO.world('thunk', e.x, e.y); if (near) fxText(e.x, e.y, `${e.n} on the ${e.id === 'rail' ? 'platform' : 'quayside'}`, '#fbf3df', 'crate'); break;
    case 'linearrive': if (e.n) { AUDIO.world('coin', e.x, e.y); fxBurst(e.x, e.y, '#f8d048', 12, 100); if (CAM.z <= 0.3) fxText(e.x, e.y - 30, '+' + fmt(e.coins), '#ffe48a', 'coin'); } break;
    case 'trainhorn': AUDIO.world('trainhorn', e.x, e.y); break;
    case 'shiphorn': AUDIO.world('shiphorn', e.x, e.y); break;
    case 'bridgebell': AUDIO.world('bridgebell', e.x, e.y); break;
    case 'xingbell': AUDIO.world('xingbell', e.x, e.y); break;
    case 'siren': AUDIO.world('siren', e.x, e.y); break;
    case 'reslot': AUDIO.sfx('built'); toast(`Your ${ROLES.pick.lead} has re-slotted <b>${e.moves} ${e.moves === 1 ? 'rack' : 'racks'}</b>. The fast sellers are by the door now.`, false, 'rack'); break;
    case 'tale': { const t = TALES.find(x => x.id === e.id); AUDIO.sfx('quest'); toast(`A story for the Scrapbook: <b>${esc(t.name)}</b>`, false, t.icon); break; }
    case 'voyage': arriveVoyage(); break;
    default: onGameEvent3(e);
  }
}
;(window.__stage = window.__stage || []).push('ui2.js loaded');
