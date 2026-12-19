// Minifolk Market Run — HUD, panels, menus, input handling.
'use strict';

const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- settings
const SET_DEFAULT = { master: 0.8, music: 0.5, sfx: 0.7, amb: 0.5, quality: 'medium', fps: 60, dayNight: true, weather: true, showFps: false, uiScale: 1, autosave: 60, keepAwake: true, hints: true, lastSlot: null };
// an iPad's screen is sharp enough to show the difference and its chip quick enough not to mind
if (/iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) SET_DEFAULT.quality = 'high';
let SET = Object.assign({}, SET_DEFAULT);
function loadSettings() { try { Object.assign(SET, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) { } }
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(SET)); } catch (e) { } }
const QUALITY = { low: { base: 1, dpr: 1, cap: 26, cars: 26, peds: 18 }, medium: { base: 1.5, dpr: 1.5, cap: 28, cars: 46, peds: 40 }, high: { base: 2, dpr: 2, cap: 30, cars: 66, peds: 64 },
  // for a PC: ground and sprites drawn half as sharp again, the picture supersampled, busier streets, and render4.js
  ultra: { base: 3, dpr: 3, cap: 48, cars: 96, peds: 110, spr: 4, ss: 2 } };
function applyQuality() {
  const key = SET.quality === 'ultra' && !IS_PC ? 'high' : SET.quality, q = QUALITY[key] || QUALITY.medium, spr = q.spr || 2;
  if (ART.S !== spr) { ART.S = spr; ART.spr = {}; R.roofKey = ''; flushChunks(); }       // every sprite is drawn afresh at the new sharpness
  if (R.base !== q.base) { R.base = q.base; flushChunks(); }
  R.dprCap = q.dpr; R.cap = q.cap; R.ss = q.ss || 0; GFX.ultra = key === 'ultra';
  if (W.ready) setAmbient(q.cars, q.peds);
  if (R.cv) resizeView();
}
function applySettings() {
  AUDIO.vol = { master: SET.master, music: SET.music, sfx: SET.sfx, amb: SET.amb }; AUDIO.applyVolume();
  document.documentElement.style.fontSize = (16 * SET.uiScale) + 'px';
  $('fps').classList.toggle('hidden', !SET.showFps);
  applyQuality();
  if (typeof keepAwake === 'function') keepAwake();
}

// ---------------------------------------------------------------- state
const UI = { panel: null, sig: '', paused: false, inGame: false, lastHud: {}, coin: 0, hintMini: false, outT: {}, alertT: 0, mixT: 0, pdown: false, hush: 0 };
const vURL = {};
function vehURL(kind) { LIVERY = LIV.a; if (!vURL[kind]) { const s = vehSprite(kind, kind === 'bike' || kind === 'trike' || kind === 'scooter' ? '#d8463a' : null, true, false); vURL[kind] = s.c.toDataURL(); } return vURL[kind]; }
const lvl1 = L => 'Level ' + (L + 1);
const stars = n => '<span class="mstar">' + '★'.repeat(n) + '<span class="o">' + '★'.repeat(5 - n) + '</span></span>';

// ---------------------------------------------------------------- toasts and modals
function toast(html, bad, icon) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.innerHTML = (icon ? iconImg(icon) : '') + '<span>' + html + '</span>';
  const box = $('toasts'); box.appendChild(t);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { t.style.transition = 'opacity .4s'; t.style.opacity = 0; setTimeout(() => t.remove(), 400); }, bad ? 1800 : 3000);
  if (bad) AUDIO.sfx('error');
}
// A tap on the map is followed by a click at the same spot, and by then that tap may have opened a panel or dialog
// there. Nothing that a tap has only just put on screen is pressed by that same tap.
let worldTapAt = -1e9, freshAt = -1e9;
const strayClick = () => freshAt >= worldTapAt && performance.now() - worldTapAt < 400;
function modal(html, onclick, onBack) {
  const m = $('modal');
  freshAt = performance.now();
  UI.modalBack = onBack || null;
  m.innerHTML = '<div class="mbox">' + html + '</div>';
  m.classList.remove('hidden');
  m.onclick = e => {
    if (strayClick()) return;
    const el = e.target.closest('[data-a]');
    if (el) { AUDIO.sfx('click'); onclick && onclick(el.dataset.a, el.dataset.v, el); }
  };
  m.oninput = null; m.onchange = null;
  return m;
}
function closeModal() { $('modal').classList.add('hidden'); $('modal').innerHTML = ''; UI.modalBack = null; if (UI.inGame) UI.paused = false; }
function modalOpen() { return !$('modal').classList.contains('hidden'); }
function bump(el) { if (!el) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
function shake(el) { if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }

// coins fly from where they were earned to the purse
function flyCoins(sx, sy, n) {
  const box = $('fxl'), pill = $('hCoins'); if (!pill || sx < -40 || sy < -40 || sx > innerWidth + 40 || sy > innerHeight + 40) return;
  const r = pill.getBoundingClientRect(), tx = r.left + 18, ty = r.top + r.height / 2;
  for (let i = 0; i < Math.min(7, n); i++) {
    const c = document.createElement('img'); c.className = 'fcoin'; c.src = iconURL('coin');
    const ox = (Math.random() - 0.5) * 46, oy = (Math.random() - 0.5) * 30 - 16;
    c.style.transform = `translate(${sx}px,${sy}px) scale(.4)`; box.appendChild(c);
    const d = 420 + i * 70 + Math.random() * 80;
    c.animate([{ transform: `translate(${sx}px,${sy}px) scale(.4)`, offset: 0 }, { transform: `translate(${sx + ox}px,${sy + oy}px) scale(1.15)`, offset: 0.28, easing: 'ease-in' }, { transform: `translate(${tx}px,${ty}px) scale(.7)`, offset: 1 }], { duration: d, easing: 'ease-out' })
      .onfinish = () => { c.remove(); AUDIO.sfx('plink'); bump(pill); };
  }
}
function celebrate(o, then) {
  const b = document.createElement('div'); b.className = 'banner' + (o.big ? ' big' : '');
  b.innerHTML = iconImg(o.icon, 'xl') + `<div><b>${o.title}</b><span>${o.sub || ''}</span></div>`;
  $('fxl').appendChild(b);
  setTimeout(() => b.remove(), o.big ? 2350 : 2050);
  if (then) setTimeout(then, o.big ? 1500 : 1200);
}

// ---------------------------------------------------------------- HUD
const TOOLS = [['team', 'team', 'Team'], ['warehouse', 'warehouse', 'Depot'], ['farms', 'barn', 'Farms'], ['customers', 'heart', 'Customers'], ['fleet', 'truck', 'Fleet'], ['office', 'ledger', 'Office']];
function buildHud() {
  $('hMenu').innerHTML = iconImg('gear');
  $('hMenu').onclick = () => { AUDIO.sfx('click'); openPause(); };
  $('toolbar').innerHTML = TOOLS.map(([a, ic, l]) => `<button class="btn tool" data-a="${a}">${iconImg(ic)}<span>${l}</span></button>`).join('');
  $('toolbar').onclick = e => {
    const el = e.target.closest('[data-a]'); if (!el) return;
    AUDIO.sfx('click');
    const a = el.dataset.a;
    if (UI.panel && UI.panel.type === a) closePanel(); else openPanel(a);
  };
  $('views').innerHTML = [['warehouse', 'warehouse'], ['city', 'city'], ['region', 'map']].map(([a, ic]) => `<button class="btn iconbtn" data-a="${a}">${iconImg(ic)}</button>`).join('');
  $('views').onclick = e => { const el = e.target.closest('[data-a]'); if (!el) return; AUDIO.sfx('whoosh'); flyTo(viewTarget(el.dataset.a), 1.2); };
  $('hGoal').onclick = () => { AUDIO.sfx('click'); openPanel('office', null, 'goals'); };
  $('hCoins').onclick = () => { AUDIO.sfx('click'); openPanel('office', null, 'ledger'); };
  $('hOrders').onclick = () => { AUDIO.sfx('click'); openPanel('orders'); };
  $('hWx').onclick = () => { AUDIO.sfx('click'); openPanel('calendar'); };
  $('hint').onclick = e => {
    const a = e.target.closest('[data-a]'); if (!a) { if (UI.hintMini) { UI.hintMini = false; UI.lastHud.q = null; } return; }
    AUDIO.sfx('click');
    if (a.dataset.a === 'x') { UI.hintMini = true; UI.lastHud.q = null; }
    else if (a.dataset.a === 'claim') { const r = $('hint').getBoundingClientRect(); if (claimQuest()) flyCoins(r.left + r.width / 2, r.top + 20, 6); }
    else if (a.dataset.a === 'show') { const q = questNow(); if (q.tool) openPanel(q.tool); }
  };
  $('hAlerts').onclick = e => {
    const el = e.target.closest('[data-a]'); if (!el) return; AUDIO.sfx('click'); const [p, tab] = el.dataset.a.split(':');
    if (p === 'event') { const ev = RT.events.find(q => q.id == tab); if (ev) showEvent(ev); return; }
    if (p === 'bigday') { const o = S.orders.find(q => q.big), c = o && W.cust[o.c]; if (c) { flyFocus({ x: c.x, y: c.y - 40, z: 0.55 }, 1.1); openPanel('orders'); } return; }
    openPanel(p, null, tab || null);
  };
  UI.coin = S.coins; UI.lastHud = {};
}
function updateHud(dt) {
  const L = UI.lastHud;
  // the purse counts up, rather than jumping
  const dc = S.coins - UI.coin; UI.coin = Math.abs(dc) < 1 || dc < 0 ? S.coins : UI.coin + dc * Math.min(1, dt * 7);
  const c = fmt(UI.coin), rate = RT.rate >= 1 ? '+' + fmt(RT.rate) + '/min' : '';
  if (L.c !== c || L.r !== rate) { const n = $('hCoins').querySelector('.n'); if (n && L.r === rate) n.textContent = c; else $('hCoins').innerHTML = iconImg('coin') + `<span class="n">${c}</span><small>${rate}</small>`; L.c = c; L.r = rate; }
  let late = 0; for (const o of S.orders) if (S.t > o.due) late++;
  const os = S.orders.length + ':' + late;
  if (L.o !== os) { const el = $('hOrders'); el.innerHTML = iconImg('orders') + `<span class="n">${S.orders.length}</span>`; el.classList.toggle('late', late > 0); if (L.o != null && S.orders.length > +L.o.split(':')[0]) bump(el); L.o = os; }
  const pr = levelProgress();
  const gsig = S.level + ':' + (pr ? pr.parts.map(p => p.have).join(',') : 'won' + S.crates + ':' + S.crateN);
  if (L.g !== gsig) {
    let h;
    if (pr) {
      const tot = pr.parts.reduce((a, p) => a + p.have / p.need, 0) / pr.parts.length, nx = S.level + 1 < NP ? PRODUCTS[S.level + 1] : null;
      h = `<div class="gt">${iconImg(nx ? nx.id : 'star')}<span>${lvl1(S.level)}</span><div class="bar gold"><i style="width:${(tot * 100).toFixed(1)}%"></i></div></div><div class="reqs">` +
        pr.parts.map(p => `<div class="req">${iconImg(p.icon)}<span>${fmt(p.have)}/${fmt(p.need)}</span><div class="bar"><i style="width:${(p.have / p.need * 100).toFixed(1)}%"></i></div></div>`).join('') + '</div>';
    } else { const need = crateNeed(); h = `<div class="gt">${iconImg('star')}<span>Golden Crate ${S.crates + 1}</span><div class="bar gold"><i style="width:${(S.crateN / need * 100).toFixed(1)}%"></i></div></div>`; }
    $('hGoal').innerHTML = h; L.g = gsig;
  }
  // little numbers on the toolbar: things that could be bought
  const nf = PRODUCTS.filter(p => p.i <= S.level && !S.farms[p.id] && farmReady(p.id)).length, nc = CUSTOMERS.filter(d => custAvail(d) && custReady(d) && !(S.cust[d.id] && S.cust[d.id].signed)).length, q = questNow();
  const bs = nf + ':' + nc + ':' + (q.tool || '') + ':' + q.done;
  if (L.b !== bs) {
    L.b = bs;
    for (const el of $('toolbar').children) {
      const a = el.dataset.a, n = a === 'farms' ? nf : a === 'customers' ? nc : 0; let bd = el.querySelector('.badge');
      if (n && !bd) { bd = document.createElement('span'); bd.className = 'badge'; el.appendChild(bd); }
      if (bd) { if (n) bd.textContent = n; else bd.remove(); }
      el.classList.toggle('nudge', !q.done && q.tool === a && SET.hints);
    }
  }
  updateHint(q);
  updateHud2(L, dt);
  UI.alertT -= dt; if (UI.alertT <= 0) { UI.alertT = 1; updateAlerts(); }
  UI.mixT -= dt; if (UI.mixT <= 0) { UI.mixT = 0.3; updateMix(); }
}
// Dot keeps the list of things worth doing next
function updateHint(q) {
  const el = $('hint');
  if (!SET.hints) { el.classList.add('hidden'); return; }
  const key = q.text + '|' + q.done + '|' + (q.prog ? q.prog[0] : '') + '|' + UI.hintMini + '|' + (UI.panel ? 1 : 0);
  if (UI.lastHud.q === key) return; UI.lastHud.q = key;
  const who = figureURL('lead', 'orange', true, false);
  el.classList.remove('hidden'); el.classList.toggle('ready', q.done); el.classList.toggle('mini', UI.hintMini || (!!UI.panel && innerWidth < 700));
  if (el.classList.contains('mini')) { el.innerHTML = `<img class="who" src="${who}">` + (q.done ? '<span class="dot">!</span>' : ''); return; }
  el.innerHTML = `<img class="who" src="${who}"><span class="x" data-a="x">✕</span><b>Dot's list</b><br>${q.text}` +
    (q.prog ? `<div class="qrow"><div class="bar"><i style="width:${(q.prog[0] / q.prog[1] * 100).toFixed(1)}%"></i></div><span class="qn">${fmt(q.prog[0])}/${fmt(q.prog[1])}</span></div>` : '') +
    (q.done ? `<button class="btn sm green claim" data-a="claim">Claim ${iconImg('coin', 'sm')}${fmt(q.reward)}</button>` : `<div class="qrow"><span class="qn">Reward ${iconImg('coin', 'sm')}${fmt(q.reward)}</span>${q.tool ? '<span class="grow"></span><button class="btn sm" data-a="show">Show me</button>' : ''}</div>`);
}
function updateAlerts() {
  const out = [], add = (cls, icon, text, a) => out.push(`<button class="pill alert ${cls}" data-a="${a}">${iconImg(icon)}${text}</button>`);
  for (const ev of RT.events) add('ev', EVK[ev.k].icon, `${EVK[ev.k].name} · ${fmtTime(Math.max(1, ev.t1 - S.t))}`, 'event:' + ev.id);
  { const o = S.orders.find(q => q.big); if (o) add('big', 'gift', `${esc(CUST[o.c].name)}: ${o.big.what}`, 'bigday'); }
  for (const p in S.farms) {
    if (capOf(p) === 0 && !S.racks.some(r => r.next === p)) { add('bad', p, `${PROD[p].name} need a rack`, 'warehouse'); continue; }
    if (stockOf(p) === 0) UI.outT[p] = (UI.outT[p] || 0) + 1; else UI.outT[p] = 0;
    if (UI.outT[p] > 40 && out.length < 2) add('bad', p, `Out of ${PROD[p].name}`, 'farms');
  }
  let late = 0; for (const o of S.orders) if (S.t > o.due) late++;
  if (late >= 2) add('bad', 'clock', `${late} orders running late`, 'orders');
  if (RT.trucks.some(t => t.state === 'hold')) { UI.holdT = (UI.holdT || 0) + 1; if (UI.holdT > 12) add('bad', 'door', 'Trucks queuing for a door', 'warehouse'); } else UI.holdT = 0;
  if (freeStage() < 0 && S.orders.some(o => o.slot === -1)) { UI.stT = (UI.stT || 0) + 1; if (UI.stT > 12) add('bad', 'pallet', 'Staging floor is full', 'fleet'); } else UI.stT = 0;
  officeAlerts(add);
  plusAlerts(add);
  for (const role of LEAD_ROLES) if (supAllowed(role) && S.sups[role] === 0 && S.coins >= supCost(role, 0)) { add('good', 'clipboard', `${/^[AEIOU]/.test(ROLES[role].lead) ? 'An' : 'A'} ${ROLES[role].lead} could be hired`, 'team:' + role); break; }
  const h = out.slice(0, 4).join('');
  if (UI.lastHud.al !== h) { $('hAlerts').innerHTML = h; UI.lastHud.al = h; }
}
function showEvent(ev) {
  const k = EVK[ev.k];
  if (ev.x) flyFocus({ x: ev.x, y: ev.y, z: Math.max(CAM.z, 0.5) }, 1.1);
  toast(`<b>${k.name}.</b> ${esc(ev.text)}${k.road && ev.edges && ev.edges.length && ev.k !== 'lights' && ev.k !== 'breakdown' ? (S.up.satnav || S.sups.drive ? ' Your drivers know, and will go round.' : ' Drivers without a sat-nav or a Dispatcher only find out when they get there.') : ''}`, false, k.icon);
}
// a little something on the mat, once a day
function morningPost() {
  if (!UI.inGame || S.level < 1 || modalOpen()) return;
  const day = t => { const d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }, today = day(Date.now());
  if (S.gift === today) return;
  S.streak = S.gift === day(Date.now() - 864e5) ? Math.min(7, (S.streak || 0) + 1) : 1; S.gift = today;
  const prize = nice(WL(S.level) * (0.1 + 0.03 * S.streak) + 30);
  S.coins += prize; S.stats.earned += prize; AUDIO.sfx('quest'); saveGame();
  modal(`<div class="burst">${iconImg('post', 'xl')}</div><h2>The morning post</h2><p class="p">A thank-you card from the ${cityName()} traders, with ${iconImg('coin', 'sm')}<b>${fmt(prize)}</b> tucked inside.<br><br>${S.streak > 1 ? `That is <b>${S.streak} mornings</b> in a row${S.streak >= 7 ? ', as big as the envelope gets' : ', and it gets a little fatter each day'}.` : 'Come back tomorrow and the envelope is a little fatter.'}</p><div class="btns"><button class="btn green" data-a="ok">Lovely</button></div>`, () => closeModal());
}
// what the camera is looking at decides what is heard
function updateMix() {
  const z = CAM.z, V = R.view, M = AUDIO.mix; if (!V) return;
  const L = RT.L, lx0 = lotX(IX0), ly0 = lotY(IY0), lx1 = lotX(IX0 + L.W), ly1 = lotY(IY0 + L.H);
  const ov = Math.max(0, Math.min(V.x1, lx1) - Math.max(V.x0, lx0)) * Math.max(0, Math.min(V.y1, ly1) - Math.max(V.y0, ly0)) / ((lx1 - lx0) * (ly1 - ly0));
  M.ware = clamp(ov * 1.4, 0, 1) * (1 - R.roofA) * clamp((z - 0.15) / 0.3, 0.35, 1);
  let mv = 0, carts = 0; for (const w of S.workers) if (!w.out && w.moving) { mv++; if (w.carry && w.gear) carts++; }
  M.steps = clamp(mv / 5, 0, 1); M.carts = clamp(carts / 3, 0, 1);
  const inCity = CAM.x > 50 * T && CAM.x < 190 * T && CAM.y > 40 * T && CAM.y < 128 * T;
  M.city = inCity ? clamp((0.75 - z) / 0.3, 0, 1) * (1 - M.ware) : 0;
  let fd = 1e9; for (const p in W.farms) { const f = W.farms[p]; fd = Math.min(fd, Math.hypot(f.cx - CAM.x, f.cy - CAM.y)); }
  M.farm = clamp(1 - fd / (9 * T), 0, 1) * clamp((z - 0.14) / 0.2, 0, 1);
  M.sea = clamp((V.y1 - (SEA_Y - 6) * T) / (10 * T), 0, 1) * clamp(z / 0.2, 0.3, 1);
  M.hills = clamp((36 * T - V.y0) / (12 * T), 0, 1) * clamp(z / 0.2, 0.3, 1);
  // whatever is going on in town can be heard when it is on screen
  UI.evS = (UI.evS || 0) + 1;
  if (z > 0.15) for (const ev of RT.events) {
    if (ev.k === 'parade' && ev.path) { const P = ev.path, q = pathAt(P, clamp(paradeHead(ev) - 200, 0, P.len)); AUDIO.world('drum', q.x, q.y); }
    else if (ev.k === 'protest' && UI.evS % 8 === 0) AUDIO.world('chant', ev.x, ev.y);
    else if (ev.k === 'works' && UI.evS % 6 === 0) AUDIO.world('drill', ev.x, ev.y);
  }
  updateMix2(M);
  AUDIO.setZoom(clamp((z - 0.45) / 0.7, 0, 1));
  AUDIO.rich = S.level < 2 ? 0 : S.level < 5 ? 1 : S.level < 9 ? 2 : S.level < 14 ? 3 : 4;
  if (UI.inGame && z < 0.2 && !S.seen.city) S.seen.city = true;
}

// ---------------------------------------------------------------- panels
const PANELS = {};
function openPanel(type, id, tab) {
  const P = PANELS[type];
  UI.panel = { type, id: id == null ? null : id, tab: tab || (P.tabs ? P.tabs().filter(Boolean)[0][0] : null) };
  R.sel = null; R.hl = type === 'rack' ? { rack: id } : type === 'slot' ? { slot: id } : null;
  if (type === 'worker') R.sel = findWorker(id);
  UI.sig = ''; UI.pkey = null; $('panel').classList.remove('hidden'); freshAt = performance.now();
  document.body.classList.add('panel-open');
  AUDIO.sfx('open');
  renderPanel(true);
}
function closePanel() {
  if (!UI.panel) return;
  UI.panel = null; R.sel = null; R.hl = null;
  $('panel').classList.add('hidden'); $('panel').innerHTML = '';
  document.body.classList.remove('panel-open');
}
function renderPanel(force) {
  if (!UI.panel) return;
  const P = PANELS[UI.panel.type];
  if (P.valid && !P.valid(UI.panel)) { closePanel(); return; }
  if (UI.pdown && !force) return;                       // never swap the buttons out from under a finger
  const head = P.head(UI.panel), body = P.body(UI.panel);
  let tabs = '';
  if (P.tabs) tabs = '<div class="tabs">' + P.tabs().filter(Boolean).map(([k, l]) => `<button class="btn sm tab ${UI.panel.tab === k ? 'on' : ''}" data-a="tab" data-v="${k}">${l}</button>`).join('') + '</div>';
  const html = `<div class="ph">${head}<button class="btn close" data-a="close">✕</button></div>${tabs}<div class="pb">${body}</div>`;
  if (force || html !== UI.sig) {
    UI.sig = html;
    const el = $('panel'), sc = el.querySelector('.pb') ? el.querySelector('.pb').scrollTop : 0;
    el.innerHTML = html;
    const pkey = UI.panel.type + '|' + UI.panel.id + '|' + UI.panel.tab;
    if (pkey === UI.pkey) el.querySelector('.pb').scrollTop = sc;
    else { const s = el.querySelector('.card.sel'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'center' }); }
    UI.pkey = pkey;
    if (P.after) P.after(el, UI.panel);
  }
  liveUpdate();
}
function liveUpdate() {
  const el = $('panel');
  el.querySelectorAll('[data-live]').forEach(n => { const v = liveVal(n.dataset.live); if (n.textContent !== v) n.textContent = v; });
  el.querySelectorAll('[data-bar]').forEach(n => { const v = clamp(+liveVal(n.dataset.bar) || 0, 0, 1); n.style.width = (v * 100).toFixed(1) + '%'; });
}
const findWorker = id => S.workers.find(w => w.id == id) || RT.sups.find(w => w.id == id);
function workerTask(w) {
  if (!w) return '';
  if (w.lead) return 'Walking the floor, keeping everyone on the best route';
  if (w.out && w.trip && w.trip.calls) return callTask(w);
  if (w.out) { const tr = w.trip; if (!tr) return 'On the road'; return tr.i < tr.stops.length ? `Delivering ${tr.stops[tr.i].n} cases to ${CUST[tr.stops[tr.i].o.c].name}` : 'Heading back to the depot'; }
  if (w.steps && w.role === 'desk' && w.keys) return deskTask(w);
  if (w.steps) return w.note || 'Working';
  if (officeRole(w.role)) return officeIdleText(w);
  if (w.promo) return 'Finishing up before taking the clipboard';
  return w.role === 'qc' ? 'Waiting for a truck to look over' : w.role === 'check' ? 'Waiting for an order to check' : w.role === 'recv' ? 'Waiting for a truck' : w.role === 'pick' ? 'Waiting for an order' : 'Waiting for a load';
}
function orderStatus(o) {
  let st = 0, ld = 0, dn = 0, q = 0; for (const l of o.lines) { st += l.st; ld += l.ld; dn += l.dn; q += l.q; }
  const left = o.due - S.t, when = left > 0 ? 'due in ' + fmtTime(left) : 'late by ' + fmtTime(-left);
  if (o.raw) return rawStatus(o, when);
  if (ld > 0) return 'On its way · ' + when;
  if (st + dn >= q) return 'Staged, waiting for a driver · ' + when;
  if (o.picker) return 'Being picked · ' + when;
  return (o.lines.some(l => l.q - l.as > 0 && stockOf(l.p) === 0) ? 'Waiting for stock · ' : 'Waiting for a picker · ') + when;
}
function truckStatus(p) {
  const ts = RT.trucks.filter(t => t.p === p); if (!ts.length) return '';
  return ts.map(t => t.state === 'farm' ? (capOf(p) ? (t.timer > 0 ? 'Loading at the farm' : 'Waiting: racks are full') : 'Waiting for a rack') : t.state === 'toWh' ? `Bringing ${t.load} cases` : t.state === 'hold' ? 'Queuing for a door' : t.state === 'docking' ? 'Backing in' : t.state === 'dock' ? `Unloading (${Math.max(0, t.left)} left)` : 'Driving home').join(' · ');
}
function liveVal(k) {
  const i = k.indexOf(':'), a = i < 0 ? k : k.slice(0, i), b = i < 0 ? '' : k.slice(i + 1);
  switch (a) {
    case 'coins': return fmt(S.coins);
    case 'stock': return stockOf(b) + ' / ' + capOf(b);
    case 'stockb': return capOf(b) ? stockOf(b) / capOf(b) : 0;
    case 'rack': { const r = RT.rackAt[b]; return r ? r.stock + ' / ' + rackCap(r) + ' cases' : ''; }
    case 'rackb': { const r = RT.rackAt[b]; return r ? r.stock / rackCap(r) : 0; }
    case 'wt': return workerTask(findWorker(b));
    case 'ord': { const o = S.orders.find(q => q.id == b); return o ? orderStatus(o) : 'Delivered'; }
    case 'ordb': { const o = S.orders.find(q => q.id == b); return o ? (o.due - S.t) / (o.due - o.t0) : 0; }
    case 'ol': { const [oid, li] = b.split('/'), o = S.orders.find(q => q.id == oid); if (!o) return ''; const l = o.lines[li]; return (l.st + l.ld + l.dn) + '/' + l.q; }
    case 'cust': { const cs = S.cust[b]; if (!cs) return ''; const o = cs.open && S.orders.find(q => q.id === cs.open); return o ? o.n + ' cases ordered · ' + orderStatus(o) : 'Next order in about ' + fmtTime(Math.max(1, cs.next)); }
    case 'truck': return truckStatus(b);
    case 'rate': return fmt(RT.rate);
    case 'time': return fmtTime(S.playTime);
    case 'line': case 'wear': case 'wearb': return liveVal2(a, b);
  }
  return liveVal4(a, b);
}
const costHtml = c => `<span class="cost ${S.coins < c ? 'no' : ''}">${iconImg('coin', 'sm')}${fmt(c)}</span>`;
const buyBtn = (a, v, cost, label, lock) => lock ? `<button class="btn sm dis">${iconImg('lock', 'sm')}${lock}</button>` : `<button class="btn sm ${S.coins >= cost ? 'green' : 'poor'}" data-a="${a}" data-v="${v}" data-c="${cost}">${label}${cost > 0 ? ' ' + iconImg('coin', 'sm') + fmt(cost) : ''}</button>`;
const needLv = L => S.level < L ? lvl1(L) : null;
const liveBar = (k, cls) => `<div class="bar ${cls || ''}"><i data-bar="${k}"></i></div>`;
function findBtn(x, y, z) { return `<button class="btn sm" data-a="find" data-v="${Math.round(x)},${Math.round(y)},${z}">${iconImg('eye', 'sm')}</button>`; }
// every purchase goes through here: a click on a button the purse cannot cover says so, kindly
function tryBuy(el, fn) {
  const cost = +el.dataset.c || 0;
  if (S.coins < cost) { shake(el); toast(`You need ${fmt(cost - S.coins)} more coins for that.`, true, 'coin'); return false; }
  const ok = fn(); if (!ok) { shake(el); AUDIO.sfx('error'); return false; }
  const r = el.getBoundingClientRect(); UI.lastBuy = { x: r.left + r.width / 2, y: r.top };
  renderPanel(true); return true;
}
// fly to something, leaving it in the part of the screen the open panel does not cover
function flyFocus(t, dur) {
  const z = clamp(t.z, CAM.zMin, CAM.zMax), pn = $('panel'); let x = t.x, y = t.y;
  if (UI.panel && pn) { if (innerWidth >= 700) x += pn.offsetWidth / 2 / z; else y += pn.offsetHeight / 2 / z; }
  flyTo({ x, y, z }, dur);
}
function panelClick(e) {
  if (strayClick()) return;
  const el = e.target.closest('[data-a]'); if (!el || !UI.panel) return;
  const a = el.dataset.a, v = el.dataset.v;
  if (a === 'close') { AUDIO.sfx('close'); closePanel(); return; }
  AUDIO.sfx('click');
  if (a === 'tab') { UI.panel.tab = v; renderPanel(true); return; }
  if (a === 'find') { const [x, y, z] = v.split(',').map(Number); if (innerWidth < 700) closePanel(); flyFocus({ x, y, z }, 1.1); return; }
  if (a === 'goto') { const [p, tab, id] = v.split(':'); openPanel(p, id || null, tab || null); return; }
  const P = PANELS[UI.panel.type]; if (P.click) P.click(a, v, el, UI.panel);
}
const UPG_ICON = { recv_carry: 'handtruck', recv_speed: 'boots', recv_hand: 'scanner', pick_carry: 'cart', pick_speed: 'boots', pick_hand: 'scanner', drive_load: 'pallet', drive_tune: 'gear', lead: 'book', brand: 'brush', catalogue: 'book', shelves: 'pallet', recv_dock: 'door', drive_crates: 'crate', satnav: 'satnav', stack: 'rack', cool: 'snow', wash: 'drop', coffee: 'cup', tips: 'heart', grace: 'clock', forecast: 'ledger', loyalty: 'star', spirit: 'bunting' };
function upgCard(id) {
  const u = UPG[id], k = upLv(id), done = k >= u.max;
  const title = u.tiers ? `${u.name}: ${u.tiers[k]}` : `${u.name} <span class="s">${k}/${u.max}</span>`;
  const desc = u.tiers ? (done ? u.desc(u.vals[k]) : `Next: <b>${u.tiers[k + 1]}</b>. ${u.desc(u.vals[k + 1])}`) : u.desc();
  return `<div class="card"><div class="row">${iconImg(UPG_ICON[id], 'lg')}<div class="grow"><div class="t">${title}</div><div class="s">${desc}</div></div>${done ? '<span class="chip ok">Best</span>' : buyBtn('up', id, u.cost(k), u.tiers ? 'Get' : 'Buy', needLv(u.lvl(k)))}</div></div>`;
}
const ros = (lv, hideNone) => lv || !hideNone ? `<i class="ros b${lv}" title="${lv ? MASTERY_NAME[lv - 1] : 'None yet'}"></i>` : '';
const ros3 = lv => [1, 2, 3].map(k => `<i class="ros b${lv >= k ? k : 0}"></i>`).join('');
const SUP_TEXT = {
  recv: 'Left alone, receivers unload any truck and wander to any rack. A lead sends them to the produce that is running low and the nearest rack with room, and they handle cases 20% quicker.',
  pick: 'Left alone, pickers visit racks in whatever order comes to mind, doubling back along the aisles. A supervisor plans each walk: nearest rack first, no wasted turns, 20% quicker hands.',
  drive: 'Left alone, drivers grab any staged order and drop off in any order. A dispatcher bundles neighbouring stops into one load and plans the shortest round.',
};

PANELS.team = {
  tabs: () => [['recv', 'Receivers'], ['pick', 'Pickers'], ['drive', 'Drivers'], ['desk', 'Clerks'], ['sell', 'Sales'], ['buy', 'Buyers']].concat(S.level >= ROLES.check.lvl - 1 ? [['check', 'Checkers']] : [], S.level >= ROLES.qc.lvl - 1 ? [['qc', 'Inspectors']] : []),
  head: () => `${iconImg('team')}<h2>Team<small>${S.workers.filter(w => w.role !== 'haul').length} on the payroll</small></h2>`,
  body(p) {
    const role = p.tab, ro = ROLES[role], ws = workersOf(role), n = ws.length, cov = Math.min(n, S.sups[role] * supCover());
    let h = `<div class="card"><div class="row"><img class="bimg" src="${figureURL(role, 'apple', false, false)}"><div class="grow"><div class="t">${ro.plural} · ${n}/${ro.max}</div><div class="s">${ro.does}</div></div>${n >= ro.max ? '<span class="chip ok">Full team</span>' : buyBtn('hire', role, hireCost(role, n), 'Hire', needLv(ro.lvl || 0))}</div></div>`;
    if (ro.lead) h += `<div class="card ${n < SUP_AT ? 'locked' : ''}"><div class="row"><img class="bimg" src="${figureURL('lead', 'orange', true, false)}"><div class="grow"><div class="t">${ro.lead}${S.sups[role] ? ' · ' + S.sups[role] : ''}</div><div class="s">${n < SUP_AT ? `Can be hired once you have ${SUP_AT} ${ro.plural.toLowerCase()} (you have ${n}).` : S.sups[role] ? `Looks after ${cov} of your ${n} ${ro.plural.toLowerCase()}${cov < n ? '. The rest still wander.' : '.'}` : 'Nobody is planning the work yet.'}</div></div>${n >= SUP_AT ? (supAllowed(role) ? buyBtn('sup', role, supCost(role, S.sups[role]), 'Hire') : '<span class="chip ok">All hired</span>') : ''}</div><p class="s" style="margin:.4rem 0 0">${SUP_TEXT[role]} Each one covers ${supCover()} people.</p></div>`;
    if (officeRole(role)) h += officeCard(role);
    h += plusTeamCard(role);
    h += '<div class="sec">Kit</div>' + Object.keys(UPG).filter(id => UPG[id].group === role).map(upgCard).join('');
    h += `<div class="sec">${ro.plural}</div>` + ws.map(w => `<div class="card"><div class="row"><img class="bimg" style="width:2.8rem;height:3.1rem" src="${figureURL(role, w.head, false, w.sup)}"><div class="grow"><div class="t">${esc(w.name)}${ros(badgeOf(w), true)} ${w.sup ? '<span class="chip ok">Has a lead</span>' : n >= SUP_AT && ro.lead ? '<span class="chip">No lead</span>' : ''}${w.fork ? ' <span class="chip">' + iconImg('forklift', 'sm') + 'Forklift</span>' : ''}</div><div class="s" data-live="wt:${w.id}"></div></div><button class="btn sm" data-a="who" data-v="${w.id}">${iconImg('eye', 'sm')}</button></div></div>`).join('');
    return h;
  },
  click(a, v, el) {
    if (a === 'hire') tryBuy(el, () => hire(v));
    else if (a === 'sup') tryBuy(el, () => hireSup(v));
    else if (a === 'up') tryBuy(el, () => buyUp(v));
    else if (a === 'who') { const w = findWorker(v); if (w) { openPanel('worker', w.id); if (!w.out) flyFocus({ x: w.x, y: w.y, z: Math.max(CAM.z, 0.8) }, 0.9); else flyFocus({ x: w.veh.x, y: w.veh.y, z: 0.5 }, 0.9); } }
    else plusClick(a, v, el);
  },
};
PANELS.worker = {
  valid: p => !!findWorker(p.id),
  head(p) { const w = findWorker(p.id), ro = w.lead ? null : ROLES[w.role]; return `<img class="ico" style="width:2.6rem;height:2.9rem" src="${figureURL(w.lead ? 'lead' : w.role, w.head, w.lead, w.sup)}"><h2>${esc(w.name)}<small>${w.lead ? ROLES[w.role].lead : w.role === 'haul' ? TOWN[w.town].truck + ' driver' : ro.name}</small></h2>`; },
  body(p) {
    const w = findWorker(p.id); R.sel = w;
    let h = `<div class="card"><div class="t" data-live="wt:${w.id}"></div></div>`;
    if (w.lead) return h + `<p class="p">${SUP_TEXT[w.role]}</p>`;
    if (w.role === 'haul') return h + `<p class="p">Drives the ${TOWN[w.town].truck} to ${TOWN[w.town].name}, ${HAUL_CAP[w.hl || 0]} cases at a time.</p><div class="btns"><button class="btn sm" data-a="goto" data-v="fleet:towns">Out-of-town routes</button></div>`;
    if (ROLES[w.role].lead) h += `<div class="card"><div class="row">${iconImg('clipboard', 'lg')}<div class="grow"><div class="t">${w.sup ? 'Working to a plan' : 'Finding their own way'}</div><div class="s">${w.sup ? (officeRole(w.role) ? OFFICE_PLAN[w.role] : 'A lead plans this route. Watch the dotted line: nearest stop first.') : countOf(w.role) >= SUP_AT ? `No ${ROLES[w.role].lead} covers ${esc(w.name)} yet, so ${officeRole(w.role) ? 'the day' : 'the route'} is anyone's guess.` : `With ${SUP_AT} ${ROLES[w.role].plural.toLowerCase()} you can hire ${/^[AEIOU]/.test(ROLES[w.role].lead) ? 'an' : 'a'} ${ROLES[w.role].lead} to plan ${officeRole(w.role) ? 'the work' : 'routes'}.`}</div></div></div></div>`;
    if (w.role === 'drive') { const v = VEH[w.vl], nx = VEH[w.vl + 1]; h += `<div class="card"><div class="row"><img class="bimg" style="height:2.4rem" src="${vehURL(v.id)}"><div class="grow"><div class="t">${v.name}</div><div class="s">Carries ${v.cap} cases</div></div>${nx ? buyBtn('veh', w.id, nx.cost, nx.name, needLv(nx.lvl)) : '<span class="chip ok">Best</span>'}</div></div>`; }
    else if (officeRole(w.role)) h += officeWorkerCard(w);
    else if (w.role === 'qc' || w.role === 'check') h += plusRoleText(w);
    else h += `<p class="s">Carries ${w.role === 'recv' ? recvCarry(w) : pickCarry(w)} cases a trip. Better kit is under Team.</p>`;
    if (w.role === 'drive') h += driverExtra(w);
    { const n = w.st ? w.st.n : 0, b = badgeOf(w), nx = WBADGE[b]; h += `<div class="card"><div class="row">${iconImg('boots', 'lg')}<div class="grow"><div class="t">${b ? MASTERY_NAME[b - 1] + ' badge' : 'No badge yet'} ${ros3(b)}</div><div class="s">${fmt(n)} ${officeRole(w.role) ? 'points of good work' : 'cases handled'}${w.st && w.st.trips ? ' · ' + fmt(w.st.trips) + (fieldRole(w.role) ? ' calls' : ' rounds') : ''}. ${nx ? `Next badge at ${fmt(nx)}.` : 'An old hand.'} Each badge makes ${esc(w.name)} 3% quicker.</div>${nx ? `<div class="bar" style="margin-top:.25rem"><i style="width:${(n / nx * 100).toFixed(1)}%"></i></div>` : ''}</div></div></div>`; }
    h += plusWorkerCard(w);
    return h + `<div class="btns"><button class="btn sm" data-a="goto" data-v="team:${w.role}">${iconImg('team', 'sm')} All ${ROLES[w.role].plural.toLowerCase()}</button></div>`;
  },
  click(a, v, el) { if (a === 'veh') tryBuy(el, () => upVehicle(+v)); else if (!plusClick(a, v, el)) garageClick(a, v, el); },
};
const prodGrid = (sel, next) => '<div class="grid">' + Object.keys(S.farms).sort((a, b) => PROD[a].i - PROD[b].i).map(id => `<div class="cell ${sel === id ? 'sel' : ''}" data-a="prod" data-v="${id}">${iconImg(id)}${PROD[id].name}<div class="hv">${next === id ? 'next' : capOf(id) ? racksOf(id).length + (racksOf(id).length === 1 ? ' rack' : ' racks') : 'no rack yet'}</div></div>`).join('') + '</div>';
PANELS.warehouse = {
  head: () => `${iconImg('warehouse')}<h2>Depot<small>${STAGES[S.stage].name}</small></h2>`,
  body() {
    const st = STAGES[S.stage], nx = STAGES[S.stage + 1], slots = RT.L.cols * RT.L.rows;
    let h = `<div class="card"><div class="row">${iconImg('warehouse', 'lg')}<div class="grow"><div class="t">${st.name}</div><div class="s">${S.racks.length} of ${slots} rack spots used${nx ? `. Next: <b>${nx.name}</b>, room for ${((nx.w - 6) / 2) * (nx.h / 2)} racks.` : '. As big as it gets.'}</div></div>${nx ? buyBtn('expand', '', nx.cost, 'Extend', needLv(nx.lvl)) : ''}</div></div>`;
    h += `<div class="card"><div class="row">${iconImg('door', 'lg')}<div class="grow"><div class="t">Receiving doors · ${S.doors}/${maxDoors()}</div><div class="s">Each door takes one farm truck at a time.${S.doors >= maxDoors() && S.doors < DOORS_MAX ? ' A bigger building has room for more.' : ''}</div></div>${S.doors < maxDoors() ? buyBtn('door', '', DOOR_COST[S.doors], 'Add') : ''}</div></div>`;
    h += `<div class="card"><div class="row">${iconImg('rack', 'lg')}<div class="grow"><div class="t">Racks · ${S.racks.length}</div><div class="s">${S.racks.length < slots ? `Tap an empty spot on the floor to put one up (${fmt(rackCost(S.racks.length))} coins). Tap a rack to make it bigger or change what it holds.` : 'Every spot is taken. Extend the building for more.'}</div></div><button class="btn sm" data-a="floor">${iconImg('eye', 'sm')}</button></div></div>`;
    h += slotCard();
    h += plusDepotCards();
    h += '<div class="sec">Fittings</div>' + Object.keys(UPG).filter(id => UPG[id].group === 'depot').map(upgCard).join('');
    h += '<div class="sec">On the racks</div>' + Object.keys(S.farms).sort((a, b) => PROD[a].i - PROD[b].i).map(p => `<div class="hbar">${iconImg(p)}<span class="nm">${PROD[p].name}</span>${capOf(p) || S.racks.some(r => r.next === p) ? liveBar('stockb:' + p) + `<span class="v" data-live="stock:${p}"></span>` : '<span class="chip bad">needs a rack</span>'}</div>`).join('');
    return h;
  },
  click(a, v, el) {
    if (a === 'expand') tryBuy(el, () => expand());
    else if (a === 'up') tryBuy(el, () => buyUp(v));
    else if (a === 'door') tryBuy(el, () => buyDoor());
    else if (a === 'reslot') { if (reslot()) renderPanel(true); else { shake(el); AUDIO.sfx('error'); } }
    else if (a === 'floor') { flyTo(viewTarget('warehouse'), 1); if (innerWidth < 700) closePanel(); }
  },
};
PANELS.rack = {
  valid: p => !!RT.rackAt[p.id],
  head(p) { const r = RT.rackAt[p.id]; return `${iconImg(r.p)}<h2>${PROD[r.p].name} rack<small>Size ${r.lv + 1} of ${RACK_CAP.length}</small></h2>`; },
  body(p) {
    const r = RT.rackAt[p.id], pd = PROD[r.p], top = r.lv >= RACK_CAP.length - 1;
    return `<div class="card"><div class="row"><div class="grow"><div class="t" data-live="rack:${r.slot}"></div>${liveBar('rackb:' + r.slot, 'big')}</div></div></div>
      <div class="card"><div class="row">${iconImg('rack', 'lg')}<div class="grow"><div class="t">${top ? 'Full-height racking' : 'Taller racking'}</div><div class="s">${top ? `Holds ${rackCap(r)} cases.` : `Holds ${rackCap({ lv: r.lv + 1 })} cases instead of ${rackCap(r)}.`}</div></div>${top ? '<span class="chip ok">Best</span>' : buyBtn('uprack', r.slot, rackUpCost(pd, r.lv), 'Build')}</div></div>
      <div class="sec">What it holds</div>${prodGrid(r.p, r.next)}<p class="s">${r.next ? `Switching to <b>${PROD[r.next].name}</b> as soon as the last few ${pd.name.toLowerCase()} have been picked.` : 'Pick another produce and the rack switches over. What is on it moves to your other racks of the same kind.'}</p>` + plusRackCard(r);
  },
  click(a, v, el, p) { if (a === 'uprack') tryBuy(el, () => upRack(+v)); else if (a === 'prod') { setRackProduct(p.id, v); AUDIO.sfx('buy'); renderPanel(true); } },
};
PANELS.slot = {
  valid: p => slotOpen(p.id) && !RT.rackAt[p.id] && !roomAt(p.id),
  head: () => `${iconImg('rack')}<h2>Empty spot<small>Room for a rack</small></h2>`,
  body() { return `<p class="p">A new rack costs ${costHtml(rackCost(S.racks.length))} and holds ${rackCap({ lv: 0 })} cases. What should it hold?</p>${prodGrid(null, null)}<p class="s">More racks of the same produce mean it runs out less often, and the farm truck can bring a full load.</p>` + plusSlotExtra(); },
  click(a, v, el, p) {
    if (a === 'room') { const s = p.id; if (tryBuy(el, () => buildRoom(s))) openPanel('room', s); return; }
    if (a !== 'prod') return;
    el.dataset.c = rackCost(S.racks.length);
    const slot = p.id; if (tryBuy(el, () => buyRack(slot, v))) openPanel('rack', slot);
  },
};
PANELS.farms = {
  head: () => `${iconImg('barn')}<h2>Farms<small>${Object.keys(S.farms).length} under contract</small></h2>`,
  body(p) {
    let h = '', locked = 0;
    for (const pd of PRODUCTS) {
      const f = S.farms[pd.id], wf = W.farms[pd.id], sel = p.id === pd.id ? 'sel' : '';
      if (f) {
        h += `<div class="card ${sel}"><div class="row">${iconImg(pd.id, 'lg')}<div class="grow"><div class="t">${pd.name} ${ros3(masteryOf(pd.id))} <span class="s">${iconImg('coin', 'sm')}${fmt(Math.round(casePrice(pd.id) * 10) / 10)} a case</span></div><div class="s">${f.trucks > 1 ? f.trucks + ' × ' : ''}${TRUCK_NAME[f.lv]} · ${TRUCK_CAP[f.lv]} cases a run</div><div class="s" data-live="truck:${pd.id}"></div>${termsLine(f)}</div>${findBtn(wf.cx, wf.cy, 0.5)}</div>
          <div class="hbar">${capOf(pd.id) ? liveBar('stockb:' + pd.id) + `<span class="v" data-live="stock:${pd.id}"></span>` : '<span class="chip bad">needs a rack in the depot</span>'}</div>
          <div class="row wrap" style="margin-top:.35rem">${f.lv < TRUCK_CAP.length - 1 ? buyBtn('truck', pd.id, farmTruckCost(pd, f.lv), `${TRUCK_NAME[f.lv + 1]} (${TRUCK_CAP[f.lv + 1]})`) : '<span class="chip ok">Biggest truck</span>'}${f.trucks < FARM_TRUCKS_MAX ? buyBtn('extra', pd.id, farmExtraCost(pd, f.trucks), 'Another truck') : ''}${(f.g || 0) < GRADES.length - 1 ? buyBtn('grade', pd.id, farmGradeCost(pd, f.g || 0), GRADES[(f.g || 0) + 1] + ' grade') : '<span class="chip ok">Prize-winning</span>'}</div>
          <div class="s" style="margin-top:.25rem">${GRADES[f.g || 0]} grade. ${masteryOf(pd.id) < 3 ? `${fmt(S.stats.byProd[pd.id] || 0)} of ${fmt(MASTERY[masteryOf(pd.id)])} cases to the ${MASTERY_NAME[masteryOf(pd.id)].toLowerCase()} rosette.` : 'Gold rosette: nobody does it better.'}</div></div>`;
      } else if (pd.i <= S.level && !farmReady(pd.id)) {
        h += farmTalkCard(pd, wf, sel);
      } else if (pd.i <= S.level) {
        h += `<div class="card ${sel}"><div class="row">${iconImg(pd.id, 'lg')}<div class="grow"><div class="t">${pd.name} farm</div><div class="s">Sells for ${iconImg('coin', 'sm')}${pd.price} a case. Sign them up and a truck starts running.</div></div>${findBtn(wf.cx, wf.cy, 0.5)}${buyBtn('contract', pd.id, farmCost(pd), 'Sign')}</div></div>`;
      } else if (locked++ < 2) h += `<div class="card locked"><div class="row">${iconImg(pd.id, 'lg')}<div class="grow"><div class="t">${pd.name} farm</div><div class="s">Opens its gate at ${lvl1(pd.i)}.</div></div>${iconImg('lock')}</div></div>`;
    }
    return h + `<p class="s">A better <b>grade</b> makes every case worth ${Math.round(GRADE_PAY * 100)}% more. Every <b>rosette</b>, earned by delivering plenty of one kind, adds ${Math.round(MASTERY_PAY * 100)}% for good. <b>Terms</b> get better each time your buyers have called often enough: ${Math.round(dealPay() * 100)}% a step.</p>`;
  },
  click(a, v, el) {
    if (a === 'grade') { tryBuy(el, () => upFarmGrade(v)); return; }
    if (a === 'contract') { if (tryBuy(el, () => contractFarm(v))) toast(`Now give ${PROD[v].name} a rack: tap an empty spot on the depot floor.`, false, 'rack'); }
    else if (a === 'truck') tryBuy(el, () => upFarmTruck(v));
    else if (a === 'extra') tryBuy(el, () => addFarmTruck(v));
  },
};
const WANT_TEXT = { fruit: 'fruit', veg: 'vegetables', all: 'a bit of everything' };
PANELS.customers = {
  tabs: () => [['home', cityName()]].concat(TOWNS.filter(t => S.towns[t.id] && S.towns[t.id].open).map(t => [t.id, t.name])),
  head: () => `${iconImg('heart')}<h2>Customers<small>${Object.values(S.cust).filter(c => c.signed).length} on the books</small></h2>`,
  body(p) {
    const town = p.tab === 'home' ? null : p.tab, list = CUSTOMERS.filter(c => (c.town || null) === town);
    const rank = c => (S.cust[c.id] && S.cust[c.id].signed) ? 0 : custAvail(c) ? (custReady(c) ? 1 : 1.5) : 2;
    list.sort((a, b) => rank(a) - rank(b) || (rank(a) === 1 ? custCost(a) - custCost(b) : a.i - b.i));
    let h = town ? '' : plusCustTop(), locked = 0;
    for (const c of list) {
      const cs = S.cust[c.id], ct = CTYPES[c.type], wc = W.cust[c.id], sel = p.id === c.id ? 'sel' : '', fb = findBtn(wc.x, wc.y - 40, 0.55);
      if (cs && cs.signed) { const nx = STAR_AT[cs.stars] && starNeed(cs.stars); h += `<div class="card ${sel}"><div class="row">${iconImg(ct.icon, 'lg')}<div class="grow"><div class="t">${esc(c.name)}</div><div class="s">${stars(cs.stars)} ${cs.done} on time${nx ? ` · next star at ${nx}` : ''}</div><div class="s" data-live="cust:${c.id}"></div>${regularLine(c, cs)}${cs.up ? `<div class="s">${iconImg('handshake', 'sm')} A rep has looked in: the next order will be bigger.</div>` : ''}</div>${fb}</div></div>`; }
      else if (custAvail(c) && !custReady(c)) h += prospectCard(c, ct, sel, fb);
      else if (custAvail(c)) h += `<div class="card ${sel}"><div class="row">${iconImg(ct.icon, 'lg')}<div class="grow"><div class="t">${esc(c.name)}${rivalLine(c)}</div><div class="s">${ct.name} · orders ${ct.size[0]}–${ct.size[1]} cases of ${WANT_TEXT[ct.want]}</div></div>${fb}${buyBtn('sign', c.id, custCost(c), 'Sign')}</div></div>`;
      else if (locked++ < 3) h += `<div class="card locked"><div class="row">${iconImg(ct.icon, 'lg')}<div class="grow"><div class="t">${esc(c.name)}</div><div class="s">${ct.name} · will talk to you at ${lvl1(c.lvl)}</div></div>${iconImg('lock')}</div></div>`;
    }
    return h + `<p class="s">Deliver on time for a ${Math.round(tipRate() * 100)}% tip. On-time orders earn loyalty stars, and every star makes that customer order more. A business that has not heard of you needs a call from a sales rep before it will sign.</p>`;
  },
  click(a, v, el) { if (a === 'sign') tryBuy(el, () => signCustomer(v)); else plusClick(a, v, el); },
};
PANELS.fleet = {
  tabs: () => [['drivers', 'Vehicles'], ['dispatch', 'Dispatch'], ['garage', 'Garage'], ['towns', 'Out of town']],
  head: () => `${iconImg('truck')}<h2>Fleet<small>${workersOf('drive').length} vehicles in ${cityName()}</small></h2>`,
  body(p) {
    if (p.tab === 'dispatch') return dispatchBody();
    if (p.tab === 'garage') return garageBody();
    if (p.tab === 'towns') {
      return TOWNS.map(t => {
        const open = S.towns[t.id] && S.towns[t.id].open, lab = W.labels.find(l => l.town === t.id), fb = findBtn(lab.x, lab.y, 0.2);
        if (!open) return `<div class="card ${S.level < t.lvl ? 'locked' : ''}"><div class="row"><img class="bimg" style="height:2.2rem" src="${vehURL(t.veh)}"><div class="grow"><div class="t">${t.name}</div><div class="s">${t.blurb} Needs a <b>${t.truck}</b>. Customers there pay ${Math.round(t.mult * 100)}% of town prices.</div></div>${fb}</div><div class="btns" style="margin-top:.4rem">${buyBtn('town', t.id, t.fee, 'Open the route', needLv(t.lvl))}</div></div>`;
        const hs = haulersOf(t.id);
        return `<div class="card"><div class="row">${iconImg('pin', 'lg')}<div class="grow"><div class="t">${t.name}</div><div class="s">${CUSTOMERS.filter(c => c.town === t.id && S.cust[c.id] && S.cust[c.id].signed).length} customers signed</div></div>${fb}<button class="btn sm" data-a="goto" data-v="customers:${t.id}">${iconImg('heart', 'sm')}</button></div>` +
          hs.map(w => `<div class="row" style="margin-top:.4rem"><img class="bimg" style="height:2rem" src="${vehURL(t.veh)}"><div class="grow"><div class="t">${esc(w.name)}'s ${t.truck}</div><div class="s">${HAUL_CAP[w.hl || 0]} cases · <span data-live="wt:${w.id}"></span></div></div>${(w.hl || 0) < HAUL_CAP.length - 1 ? buyBtn('haulup', w.id, haulUpCost(t, w.hl || 0), `${HAUL_CAP[(w.hl || 0) + 1]} cases`) : '<span class="chip ok">Biggest</span>'}</div>`).join('') +
          (hs.length < HAUL_MAX ? `<div class="btns" style="margin-top:.4rem">${buyBtn('haul', t.id, haulCost(t, hs.length), 'A second ' + t.truck)}</div>` : '') + lineCard(t) + '</div>';
      }).join('') + '<p class="s">Out-of-town trucks wait for a full load, or a finished order, before setting off. With a barge, train or coaster chartered they only run to the quay or the goods yard, and the freight does the rest.</p>';
    }
    return workersOf('drive').map(w => {
      const v = VEH[w.vl], nx = VEH[w.vl + 1];
      return `<div class="card"><div class="row"><img class="bimg" style="height:2.3rem" src="${vehURL(v.id)}"><div class="grow"><div class="t">${esc(w.name)} · ${v.name}</div><div class="s">${v.cap} cases · <span data-live="wt:${w.id}"></span></div></div>${nx ? buyBtn('veh', w.id, nx.cost, nx.name, needLv(nx.lvl)) : '<span class="chip ok">Best</span>'}</div></div>`;
    }).join('') + `<div class="btns"><button class="btn sm" data-a="goto" data-v="team:drive">${iconImg('team', 'sm')} Hire drivers</button></div><p class="s">A bigger vehicle carries several orders in one round.</p>`;
  },
  click(a, v, el) {
    if (a === 'veh') tryBuy(el, () => upVehicle(+v));
    else if (a === 'town') tryBuy(el, () => openTown(v));
    else if (a === 'haul') tryBuy(el, () => buyHauler(v));
    else if (a === 'haulup') tryBuy(el, () => upHauler(+v));
    else fleetClick(a, v, el);
  },
};
function unlocksAt(L) {
  const out = [];
  if (L < NP) out.push([PRODUCTS[L].id, PRODUCTS[L].name + ' farm']);
  for (const c of CUSTOMERS) if (c.lvl === L && !c.town) out.push([CTYPES[c.type].icon, c.name]);
  for (const s of STAGES) if (s.lvl === L && s.cost) out.push(['warehouse', s.name]);
  for (const v of VEH) if (v.lvl === L && v.cost) out.push(['truck', v.name]);
  for (const t of TOWNS) if (t.lvl === L) out.push(['pin', 'Route to ' + t.name]);
  for (const id in UPG) { const u = UPG[id]; for (let k = 0; k < u.max; k++) if (u.lvl(k) === L) out.push([UPG_ICON[id], u.tiers ? u.tiers[k + 1] : u.name + (k ? ' ' + (k + 1) : '')]); }
  plusUnlocks(L, out);
  return out;
}
PANELS.office = {
  tabs: () => [['up', 'Improvements'], ['ledger', 'Ledger'], ['quality', 'Quality'], ['goals', 'Goals'], ['scrap', 'Scrapbook']],
  head: () => `${iconImg('ledger')}<h2>Office<small>${lvl1(S.level)} · ${fmt(S.stats.cases)} cases delivered</small></h2>`,
  body(p) {
    if (p.tab === 'up') return Object.keys(UPG).filter(id => UPG[id].group === 'office').map(upgCard).join('') + '<p class="s">Kit for receivers, pickers and drivers is under Team. Fittings for the building are under Depot.</p>';
    if (p.tab === 'quality') return qualityBody();
    if (p.tab === 'ledger') {
      const st = S.stats, tot = st.onTime + st.late, by = Object.keys(st.byProd).sort((a, b) => st.byProd[b] - st.byProd[a]).slice(0, 8), mx = by.length ? st.byProd[by[0]] : 1;
      return `<div class="tiles"><div class="tile"><b>${fmt(st.earned)}</b>coins earned</div><div class="tile"><b data-live="rate"></b>coins a minute</div><div class="tile"><b>${fmt(st.cases)}</b>cases delivered</div>
        <div class="tile"><b>${fmt(st.orders)}</b>orders</div><div class="tile"><b>${tot ? Math.round(st.onTime / tot * 100) + '%' : '—'}</b>on time</div><div class="tile"><b data-live="time"></b>played</div></div>
        <div class="sec">Takings, last half hour</div><div class="chartbox"><canvas id="ledgerChart"></canvas></div>
        <div class="sec">Best sellers</div>${by.map(id => `<div class="hbar">${iconImg(id)}<span class="nm">${PROD[id].name}</span><div class="trk"><i style="width:${(st.byProd[id] / mx * 100).toFixed(1)}%"></i></div><span class="v">${fmt(st.byProd[id])}</span></div>`).join('') || '<p class="s">Nothing delivered yet.</p>'}`;
    }
    if (p.tab === 'scrap') {
      const got = MILESTONES.filter(m => S.badges[m.id]).length, kinds = Object.keys(EVK);
      let h = `<div class="tiles"><div class="tile"><b>${got + Object.keys(S.tales).length}/${MILESTONES.length + TALES.length}</b>pages filled</div><div class="tile"><b>${rosettes()}</b>rosettes</div><div class="tile"><b>${fmt(S.stats.big || 0)}</b>big days saved</div></div>`;
      h += '<div class="sec">Rosettes</div><div class="row wrap">' + (Object.keys(S.farms).sort((a, b) => PROD[a].i - PROD[b].i).map(id => `<span class="chip">${iconImg(id, 'sm')}${ros3(masteryOf(id))}</span>`).join('') || '<span class="s">Sign a farm to start.</span>') + '</div>';
      h += '<div class="sec">Seen around town</div><div class="row wrap">' + kinds.map(k => `<span class="chip ${S.sights[k] ? 'ok' : ''}" style="${S.sights[k] ? '' : 'opacity:.5'}">${iconImg(S.sights[k] ? EVK[k].icon : 'lock', 'sm')}${S.sights[k] ? EVK[k].name + ' ×' + S.sights[k] : '???'}</span>`).join('') + '</div>';
      h += talesHtml();
      h += '<div class="sec">Milestones</div><div class="scrap">' + MILESTONES.slice().sort((a, b) => (S.badges[b.id] ? 1 : 0) - (S.badges[a.id] ? 1 : 0)).map(m => { const done = S.badges[m.id], have = Math.min(m.need, m.have()); return `<div class="card ${done ? 'sel' : 'todo'}"><div class="row">${iconImg(m.icon)}<div class="grow"><div class="t" style="font-size:.85rem">${esc(m.name)}</div><div class="s">${m.text}</div>${done ? '<span class="chip ok">Done</span>' : `<div class="bar" style="margin-top:.2rem"><i style="width:${(have / m.need * 100).toFixed(1)}%"></i></div><div class="s">${fmt(have)}/${fmt(m.need)}</div>`}</div></div></div>`; }).join('') + '</div>';
      return h + '<p class="s">Every milestone pays a prize the moment it is reached.</p>';
    }
    const pr = levelProgress();
    let h = pr ? `<div class="card sel"><div class="t">${lvl1(S.level)} → ${lvl1(S.level + 1)}</div>${pr.parts.map(q => `<div class="req" style="margin-top:.3rem">${iconImg(q.icon)}<span style="width:9rem">${q.label}</span><span>${fmt(q.have)}/${fmt(q.need)}</span><div class="bar"><i style="width:${(q.have / q.need * 100).toFixed(1)}%"></i></div></div>`).join('')}<div class="s" style="margin-top:.3rem">Prize: ${iconImg('coin', 'sm')}${fmt(nice(WL(S.level + 1) * 0.25))}</div></div>`
      : `<div class="card sel"><div class="t">Golden Crate ${S.crates + 1}</div><div class="s">${cityName()}'s favourite produce company. Every ${fmt(crateNeed())} cases earns another Golden Crate and a prize.</div><div class="req" style="margin-top:.3rem">${iconImg('crate')}<span>${fmt(S.crateN)}/${fmt(crateNeed())}</span><div class="bar gold"><i style="width:${(S.crateN / crateNeed() * 100).toFixed(1)}%"></i></div></div></div>`;
    for (let L = S.level + 1; L <= Math.min(LEVEL_MAX, S.level + 4); L++) { const u = unlocksAt(L); h += `<div class="sec">${L >= LEVEL_MAX ? 'The finish' : lvl1(L) + ' brings'}</div><div class="row wrap">${L >= LEVEL_MAX ? `<span class="chip">${iconImg('star', 'sm')}The Pride of ${cityName()}</span>` : u.map(([ic, n]) => `<span class="chip">${iconImg(ic, 'sm')}${esc(n)}</span>`).join('') || '<span class="s">A bigger prize</span>'}</div>`; }
    return h + (S.won ? voyageCard() : '');
  },
  after(el, p) {
    const cv = el.querySelector('#ledgerChart'); if (!cv) return;
    const w = cv.clientWidth || 300, hgt = cv.clientHeight || 150; cv.width = w * 2; cv.height = hgt * 2;
    const g = cv.getContext('2d'), hs = S.stats.hist, mx = Math.max(10, ...hs); g.scale(2, 2);
    g.strokeStyle = 'rgba(61,42,31,.15)'; g.lineWidth = 1; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(0, hgt * i / 4); g.lineTo(w, hgt * i / 4); g.stroke(); }
    if (hs.length < 2) { g.fillStyle = '#6a4a32'; g.font = '700 13px sans-serif'; g.textAlign = 'center'; g.fillText('The chart fills in as you trade.', w / 2, hgt / 2); return; }
    const X = i => 4 + i * (w - 8) / 179, Y = v => hgt - 6 - v / mx * (hgt - 16), off = 180 - hs.length;
    g.beginPath(); g.moveTo(X(off), hgt); hs.forEach((v, i) => g.lineTo(X(off + i), Y(v))); g.lineTo(X(179), hgt); g.closePath(); g.fillStyle = 'rgba(90,163,53,.28)'; g.fill();
    g.beginPath(); hs.forEach((v, i) => i ? g.lineTo(X(off + i), Y(v)) : g.moveTo(X(off + i), Y(v))); g.strokeStyle = '#3f7f25'; g.lineWidth = 2.2; g.lineJoin = 'round'; g.stroke();
    g.fillStyle = '#6a4a32'; g.font = '700 11px sans-serif'; g.textAlign = 'left'; g.fillText(fmt(mx * 6) + ' a minute', 6, 13);
  },
  click(a, v, el) { if (a === 'up') tryBuy(el, () => buyUp(v)); else if (a === 'voyage') askVoyage(); },
};
PANELS.orders = {
  head: () => `${iconImg('orders')}<h2>Orders<small>${S.orders.length} open</small></h2>`,
  body() {
    if (!S.orders.length) return '<p class="p">No open orders just now. More customers keep the team busy: see <b>Customers</b>.</p>';
    return S.orders.slice().sort((a, b) => (b.big ? 1 : 0) - (a.big ? 1 : 0)).map(o => { const c = CUST[o.c], wc = W.cust[o.c]; return `<div class="card ${o.big ? 'sel' : ''}"><div class="row">${iconImg(o.big ? 'gift' : CTYPES[c.type].icon, 'lg')}<div class="grow"><div class="t">${esc(c.name)}${o.big ? ` <span class="chip ok">${o.big.what}</span>` : ''}${o.so ? ' <span class="chip">↻ standing order</span>' : ''}${o.fav ? ' <span class="chip ok">♥ a favour</span>' : ''}</div><div class="s" data-live="ord:${o.id}"></div></div>${findBtn(wc.x, wc.y - 40, 0.55)}</div><div class="row wrap">${o.lines.map((l, i) => `<span class="chip">${iconImg(l.p, 'sm')}<span data-live="ol:${o.id}/${i}"></span></span>`).join('')}</div>${liveBar('ordb:' + o.id)}</div>`; }).join('');
  },
};

// ---------------------------------------------------------------- taps on the world
function onWorldTap(sx, sy) {
  const [wx, wy] = s2w(sx, sy), hit = pickAt(wx, wy), now = performance.now();
  const dbl = UI.lastTap && now - UI.lastTap.t < 320 && Math.hypot(sx - UI.lastTap.x, sy - UI.lastTap.y) < 34; UI.lastTap = { t: now, x: sx, y: sy };
  if (!hit || hit.type === 'floor' || hit.type === 'yard') {
    if (dbl) { flyTo({ x: wx, y: wy, z: CAM.z < 0.3 ? 0.55 : CAM.z < 0.9 ? 1.15 : 0.5 }, 0.6); AUDIO.sfx('whoosh'); }
    else if (UI.panel) closePanel();
    R.sel = null; return;
  }
  AUDIO.sfx('click');
  if (hit.type === 'cust') { const c = CUST[hit.id]; if (c.town && !(S.towns[c.town] && S.towns[c.town].open)) openPanel('fleet', null, 'towns'); else openPanel('customers', hit.id, c.town || 'home'); }
  else if (hit.type === 'farm') openPanel('farms', hit.p);
  else if (hit.type === 'worker' || hit.type === 'veh') { openPanel('worker', hit.w.id); fxRing(hit.w.out ? hit.w.veh.x : hit.w.x, hit.w.out ? hit.w.veh.y : hit.w.y - 12, '#f8d048', 26); }
  else if (hit.type === 'rack') { openPanel('rack', hit.slot); const r = RT.rackAt[hit.slot]; if (r) r.bump = 1; keepInView(sx, sy); }
  else if (hit.type === 'slot') { openPanel('slot', hit.slot); keepInView(sx, sy); }
  else if (hit.type === 'room') { openPanel('room', hit.slot); const r = roomAt(hit.slot); if (r) r.bump = 1; keepInView(sx, sy); }
  else if (hit.type === 'door') openPanel('warehouse');
  else if (hit.type === 'staging') openPanel('orders');
  else if (hit.type === 'warehouse') { flyTo(viewTarget('warehouse'), 1.1); AUDIO.sfx('whoosh'); }
  else if (hit.type === 'town') openPanel('fleet', null, 'towns');
  else if (hit.type === 'office') { if (R.roofA >= 0.5) { flyTo({ x: lotX(13), y: lotY(20.4), z: clamp(CAM.vw / (23 * T), 0.45, 1) }, 1.1); AUDIO.sfx('whoosh'); } else openPanel('team', null, hit.lx < 12.68 ? 'desk' : hit.lx < 16.18 ? 'sell' : 'buy'); }
  else if (hit.type === 'event') showEvent(hit.ev);
}

// if the thing just tapped would sit under the panel, slide the map so that it does not
function keepInView(sx, sy) {
  const pn = $('panel'); if (!pn) return;
  if (innerWidth >= 700) { const edge = innerWidth - pn.offsetWidth - 70; if (sx > edge) flyTo({ x: CAM.x + (sx - edge) / CAM.z, y: CAM.y, z: CAM.z }, 0.45); }
  else { const edge = innerHeight - pn.offsetHeight - 150; if (sy > edge) flyTo({ x: CAM.x, y: CAM.y + (sy - edge) / CAM.z, z: CAM.z }, 0.45); }
}

// ---------------------------------------------------------------- input (pan / pinch / tap)
const PTR = new Map();
let pinch = null, dragMoved = false, downAt = null;
const FLING = { vx: 0, vy: 0, on: false, lx: 0, ly: 0, lt: 0 };
function zoomAt(z, sx, sy) { const [bx, by] = s2w(sx, sy); CAM.z = z; clampCam(); const [ax, ay] = s2w(sx, sy); CAM.x += bx - ax; CAM.y += by - ay; clampCam(); }
function updateFling(dt) {
  if (!FLING.on) return;
  CAM.x += FLING.vx * dt; CAM.y += FLING.vy * dt; clampCam();
  const k = Math.exp(-dt * 4.2); FLING.vx *= k; FLING.vy *= k;
  if (Math.hypot(FLING.vx, FLING.vy) * CAM.z < 12) FLING.on = false;
}
function setupInput() {
  const cv = R.cv;
  cv.addEventListener('pointerdown', e => {
    AUDIO.unlock(); CAM.fly = null; FLING.on = false;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { }
    PTR.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    if (PTR.size === 1) { dragMoved = false; downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; FLING.vx = FLING.vy = 0; FLING.lt = performance.now(); }
    if (PTR.size === 2) { const [a, b] = [...PTR.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: CAM.z, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; dragMoved = true; }
  });
  cv.addEventListener('pointermove', e => {
    const p = PTR.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (!UI.inGame) return;
    if (PTR.size === 1) {
      if (Math.hypot(p.x - p.sx, p.y - p.sy) > 9) dragMoved = true;
      if (dragMoved) {
        CAM.x -= dx / CAM.z; CAM.y -= dy / CAM.z; clampCam();
        const now = performance.now(), dtm = Math.max(1, now - FLING.lt) / 1000; FLING.lt = now;
        FLING.vx = lerp(FLING.vx, -dx / CAM.z / dtm, 0.35); FLING.vy = lerp(FLING.vy, -dy / CAM.z / dtm, 0.35);
      }
    } else if (PTR.size === 2 && pinch) {
      const [a, b] = [...PTR.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      zoomAt(pinch.z * d / pinch.d, cx, cy);
      CAM.x -= (cx - pinch.cx) / CAM.z; CAM.y -= (cy - pinch.cy) / CAM.z; pinch.cx = cx; pinch.cy = cy;
      clampCam();
    }
  });
  const up = e => {
    const p = PTR.get(e.pointerId); if (!p) return;
    PTR.delete(e.pointerId);
    if (PTR.size < 2) pinch = null;
    if (PTR.size === 0 && !dragMoved && downAt && performance.now() - downAt.t < 600 && UI.inGame && !UI.paused) { worldTapAt = performance.now(); onWorldTap(e.clientX, e.clientY); }
    if (PTR.size === 0 && dragMoved && UI.inGame && performance.now() - FLING.lt < 80 && Math.hypot(FLING.vx, FLING.vy) * CAM.z > 120) FLING.on = true;
    if (PTR.size === 0) downAt = null;
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', e => { PTR.delete(e.pointerId); pinch = null; downAt = null; });
  cv.addEventListener('wheel', e => {
    e.preventDefault(); if (!UI.inGame) return; CAM.fly = null;
    zoomAt(CAM.z * Math.pow(1.0016, -e.deltaY * (e.ctrlKey ? 6 : 1)), e.clientX, e.clientY);
  }, { passive: false });
  // Sound may only start from a finished tap, click or key press (iOS does not count the press itself).
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(ev, () => AUDIO.unlock(), { capture: true });
  window.addEventListener('keydown', e => { if (e.key === 'Escape') handleBack(); });
  const pn = $('panel');
  pn.onclick = panelClick;
  pn.addEventListener('pointerdown', () => { UI.pdown = true; });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) pn.addEventListener(ev, () => { setTimeout(() => { UI.pdown = false; }, 60); });
}

// ---------------------------------------------------------------- events from the sim
function onGameEvent(e) {
  const z = CAM.z, near = z > 0.42;
  switch (e.t) {
    case 'unload': AUDIO.world('thunk', e.x, e.y); break;
    case 'put': AUDIO.world('shelf', e.x, e.y); if (near) fxText(e.x, e.y, '+' + e.n, '#fbf3df', e.p); break;
    case 'pick': AUDIO.world('pick', e.x, e.y); break;
    case 'staged': AUDIO.world('stage', e.x, e.y); break;
    case 'ready': AUDIO.world('ready', e.x, e.y); if (near) fxText(e.x, e.y - 14, 'Ready!', '#c8f0a8'); break;
    case 'order': AUDIO.world('order', e.x, e.y); fxRing(e.x, e.y, '#fbf3df', 46); break;
    case 'deliver': {
      AUDIO.world('coin', e.x, e.y); fxText(e.x, e.y, '+' + fmt(e.coins), '#ffe48a', 'coin'); fxBurst(e.x, e.y + 20, '#f8d048', 7);
      const [sx, sy] = w2s(e.x, e.y); flyCoins(sx, sy, 2 + Math.min(4, Math.floor(e.n / 4)));
      break;
    }
    case 'tip': AUDIO.world('tip', e.x, e.y); if (e.coins > 0) fxText(e.x, e.y - 22, 'On time! +' + fmt(e.coins), '#c8f0a8', 'clock'); break;
    case 'short': fxText(e.x, e.y, 'Sent short: ' + e.n + ' missing', '#ffb0a0'); AUDIO.world('late', e.x, e.y); break;
    case 'donate': toast(`${e.n} cases of ${PROD[e.p].name.toLowerCase()} had no shelf to go to, so they went to the ${cityName()} food bank.`, false, e.p); break;
    case 'late': AUDIO.world('late', e.x, e.y); fxText(e.x, e.y - 22, e.big ? 'Too late for the big day' : 'Late… no tip', '#ffb0a0'); break;
    case 'honk': AUDIO.world('carhorn', e.x, e.y); break;
    case 'detour': AUDIO.world('detour', e.x, e.y); fxText(e.x, e.y - 30, 'Detour!', '#ffe9a0', 'detour'); break;
    case 'event': {
      const ev = e.ev, k = EVK[ev.k]; AUDIO.sfx('event'); if (ev.x) fxRing(ev.x, ev.y, '#f8d048', 90);
      toast(`<b>${k.name}.</b> ${esc(ev.text)}`, false, k.icon);
      if (k.road && ev.k !== 'lights' && ev.k !== 'breakdown' && !S.seen.detour) { S.seen.detour = true; setTimeout(() => { if (UI.inGame) toast(S.up.satnav || S.sups.drive ? 'Your drivers have heard about the closed road and will plan round it.' : 'Your drivers only find a closed road when they reach it. A <b>Dispatcher</b> or <b>sat-navs</b> (Team → Drivers) lets them plan ahead.', false, 'satnav'); }, 5200); }
      break;
    }
    case 'eventend': { const ev = e.ev, k = EVK[ev.k]; AUDIO.sfx('eventend'); if (k.road) toast(ev.k === 'lights' ? `The lights on ${esc(ev.road)} are working again.` : `${esc(ev.road)} is clear again.`, false, k.icon); break; }
    case 'mastery': AUDIO.sfx('rosette'); fxBurst(e.x, e.y, ['#c98a4c', '#cfd5dc', '#f8c838'][e.lv - 1], 16, 110); celebrate({ title: `${MASTERY_NAME[e.lv - 1]} rosette: ${PROD[e.p].name}`, sub: `Worth ${Math.round(MASTERY_PAY * 100)}% more a case, for good`, icon: 'rosette' }); break;
    case 'badge': AUDIO.world('tip', e.x, e.y); fxBurst(e.x, e.y - 14, '#f8d048', 10); toast(`${esc(e.w.name)} has earned a <b>${MASTERY_NAME[e.lv - 1].toLowerCase()} badge</b> and works a little quicker.`, false, 'boots'); break;
    case 'big': AUDIO.sfx('bigorder'); fxRing(e.x, e.y, '#f5a020', 80); toast(`<b>${esc(CUST[e.c].name)}</b> needs ${e.o.n} cases for ${e.o.big.what}. On time pays more than double.`, false, 'gift'); break;
    case 'bigdone': AUDIO.sfx('star'); fxBurst(e.x, e.y, '#f5a020', 18, 120); celebrate({ title: 'Saved the day!', sub: `${e.what[0].toUpperCase() + e.what.slice(1)} · +${fmt(e.coins)}`, icon: 'gift' }); break;
    case 'grade': AUDIO.sfx('built'); fxBurst(e.x, e.y, '#c8f0a8', 14, 90); toast(`The ${PROD[e.p].name.toLowerCase()} farm now grows <b>${GRADES[e.g].toLowerCase()}</b> produce.`, false, e.p); break;
    case 'milestone': AUDIO.sfx('quest'); toast(`Scrapbook: <b>${esc(e.m.name)}</b> · ${iconImg('coin', 'sm')}+${fmt(e.prize)}`, false, e.m.icon); break;
    case 'star': if (e.stars === 2 || e.stars === 4) flushChunks(); AUDIO.sfx('star'); fxBurst(e.x, e.y, '#f8d048', 16, 110); toast(`${esc(CUST[e.c].name)} gave you a loyalty star. Their orders just got bigger.`, false, 'star'); break;
    case 'hire': AUDIO.sfx('hire'); fxBurst(e.x, e.y - 14, '#fbf3df', 10); if (e.lead) toast(`Your ${ROLES[e.role].lead} has started. Watch the team fall into step.`, false, 'clipboard'); break;
    case 'buy': AUDIO.sfx('buy'); break;
    case 'built': AUDIO.sfx('built'); fxBurst(e.x, e.y, '#e8d8b0', 14, 90); break;
    case 'contract': AUDIO.sfx('contract'); celebrate({ title: PROD[e.p].name + ' farm signed', sub: 'A truck will start running', icon: e.p }); break;
    case 'signed': AUDIO.sfx('contract'); fxRing(e.x, e.y, '#f8d048', 60); fxBurst(e.x, e.y, '#f08090', 10); break;
    case 'quest': AUDIO.sfx('quest'); break;
    case 'truckgo': AUDIO.world('engine', e.x, e.y, 1); break;
    case 'backup': AUDIO.world('beep', e.x, e.y); break;
    case 'docked': AUDIO.world('hiss', e.x, e.y); break;
    case 'truckout': AUDIO.world('engine', e.x, e.y, 1); break;
    case 'depart': AUDIO.world(e.kind === 'bike' || e.kind === 'trike' ? 'bell' : e.kind === 'scooter' ? 'moped' : 'engine', e.x, e.y); break;
    case 'expand': AUDIO.sfx('expand'); flyTo(viewTarget('warehouse'), 1.2); celebrate({ title: STAGES[S.stage].name + '!', sub: 'More room for racks', icon: 'warehouse', big: true }); saveGame(); break;
    case 'town': { AUDIO.sfx('town'); const t = TOWN[e.id], lab = W.labels.find(l => l.town === e.id); closePanel(); flyTo({ x: lab.x, y: lab.y, z: 0.3 }, 2.2); celebrate({ title: t.name + ' is open!', sub: 'Sign its customers to start hauling', icon: 'pin', big: true }, () => openPanel('customers', null, e.id)); saveGame(); break; }
    case 'crate': AUDIO.sfx('level'); celebrate({ title: 'Golden Crate ' + e.n + '!', sub: '+' + fmt(e.prize) + ' coins', icon: 'star' }); break;
    case 'level': {
      const L = e.level, u = unlocksAt(L);
      AUDIO.duck(1.4); AUDIO.sfx('level'); UI.hush = 0.5;
      celebrate({ title: lvl1(L) + '!', sub: L < NP ? PRODUCTS[L].name + ' unlocked' : 'Onwards', icon: L < NP ? PRODUCTS[L].id : 'star', big: true }, () => {
        UI.paused = true;
        modal(`<div class="burst">${iconImg(L < NP ? PRODUCTS[L].id : 'star', 'xl')}</div><h2>${lvl1(L)}!</h2><p class="p">A prize of ${iconImg('coin', 'sm')}<b>${fmt(e.prize)}</b> for the company.${L < NP ? ` The <b>${PRODUCTS[L].name}</b> farm is ready to sign.` : ''}</p>` +
          (u.length ? `<div class="sec">New this level</div><div class="row wrap" style="justify-content:center">${u.map(([ic, n]) => `<span class="chip">${iconImg(ic, 'sm')}${esc(n)}</span>`).join('')}</div>` : '') +
          `<div class="btns"><button class="btn green" data-a="ok">Onwards!</button>${L < NP ? '<button class="btn" data-a="farm">Go to Farms</button>' : ''}</div>`, a => { closeModal(); if (a === 'farm') openPanel('farms', PRODUCTS[L].id); });
      });
      saveGame(); break;
    }
    case 'win': {
      AUDIO.duck(1.6); AUDIO.sfx('level');
      celebrate({ title: 'The Pride of ' + cityName() + '!', sub: 'Every level complete', icon: 'star', big: true }, () => {
        UI.paused = true;
        modal(`<div class="burst">${iconImg('star', 'xl')}</div><h2>The Pride of ${cityName()}!</h2><p class="p">From one rack of apples to a company that feeds six towns. You played for <b>${fmtTime(S.playTime)}</b>, delivered <b>${fmt(S.stats.cases)}</b> cases and earned <b>${fmt(S.stats.earned)}</b> coins.<br><br>The company keeps running: every ${fmt(crateNeed())} cases from here earns a <b>Golden Crate</b> and a prize.<br><br>And across the water, <b>${MAPS[(S.map + 1) % MAPS.length].name}</b> is looking for a produce company. When you are ready, see <b>Office → Goals</b>.</p><div class="btns"><button class="btn green" data-a="ok">Keep moving</button></div>`, () => closeModal());
      });
      saveGame(); break;
    }
    default: onGameEvent2(e);
  }
}

// ---------------------------------------------------------------- menus
function handleBack() {
  if (modalOpen()) { const b = UI.modalBack; if (b) b(); else closeModal(); return true; }
  if (UI.panel) { closePanel(); return true; }
  if (UI.inGame) { openPause(); return true; }
  return false;
}
function slotInfo(s) {
  const d = readSlot(s); if (!d) return null;
  const team = d.workers.length, newest = PRODUCTS[Math.min(NP - 1, d.level)].id;
  return { d, icon: newest, text: `${d.map ? MAPS[d.map].name + ' · ' : ''}${lvl1(d.level)} · team of ${team} · ${fmt(d.coins)} coins`, sub: `Played ${fmtTime(d.playTime)} · saved ${new Date(d.savedAt || d.created).toLocaleString()}` };
}
function openSlots(mode) {
  const rows = [1, 2, 3].map(s => {
    const inf = slotInfo(s);
    return `<div class="card slot">${iconImg(inf ? inf.icon : 'crate', 'xl')}<div class="grow"><div class="t">Company ${s}</div><div class="s">${inf ? inf.text + '<br>' + inf.sub : 'Empty'}</div></div>
      <div style="display:flex;flex-direction:column;gap:.3rem">${inf ? `<button class="btn sm green" data-a="load" data-v="${s}">Play</button>` : `<button class="btn sm green" data-a="new" data-v="${s}">New</button>`}
      ${inf ? `<button class="btn sm red" data-a="del" data-v="${s}">Delete</button>` : ''}</div></div>`;
  }).join('');
  modal(`<h2>${mode === 'new' ? 'Choose a slot' : 'Your companies'}</h2>${rows}<div class="btns"><button class="btn" data-a="back">Back</button></div>`, (a, v) => {
    if (a === 'back') closeModal();
    else if (a === 'load') { closeModal(); startGame(+v, false); }
    else if (a === 'new') { closeModal(); pickStart(+v); }
    else if (a === 'del') {
      modal(`<h2>Delete Company ${v}?</h2><p class="p">This can't be undone.</p><div class="btns"><button class="btn" data-a="no">Cancel</button><button class="btn red" data-a="yes">Delete</button></div>`,
        b => { if (b === 'yes') { deleteSlot(+v); if (SET.lastSlot == v) { SET.lastSlot = null; saveSettings(); } } openSlots(mode); buildTitleMenu(); });
    }
  });
}
function buildTitleMenu() {
  const last = SET.lastSlot && readSlot(SET.lastSlot) ? SET.lastSlot : null;
  const items = [];
  if (last) items.push(`<button class="btn green" data-a="continue">▶ Continue</button>`);
  items.push(`<button class="btn ${last ? '' : 'green'}" data-a="newgame">New Company</button>`);
  if ([1, 2, 3].some(s => readSlot(s))) items.push(`<button class="btn" data-a="load">Load</button>`);
  items.push(`<button class="btn" data-a="settings">${iconImg('gear', 'sm')} Settings</button>`);
  items.push(`<button class="btn" data-a="help">How to Play</button>`);
  $('mainMenu').innerHTML = items.join('');
  $('mainMenu').onclick = e => {
    const el = e.target.closest('[data-a]'); if (!el) return;
    AUDIO.unlock(); AUDIO.sfx('click');
    const a = el.dataset.a;
    if (a === 'continue') startGame(last, false);
    else if (a === 'newgame') { const free = [1, 2, 3].find(s => !readSlot(s)); if (free && !last) startGame(free, true); else openSlots('new'); }
    else if (a === 'load') openSlots('load');
    else if (a === 'settings') openSettings();
    else if (a === 'help') openHelp();
  };
  $('logoMinifolks').innerHTML = [['recv', 'apple'], ['pick', 'carrot'], ['lead', 'orange'], ['drive', 'blueberry'], ['pick', 'lettuce']].map(([r, h]) => `<img src="${figureURL(r, h, r === 'lead', false)}">`).join('');
  // in Safari on an iPad or iPhone, say how to put the game on the home screen
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let tip = $('installTip');
  if (ios && !navigator.standalone && location.protocol === 'https:') {
    if (!tip) { tip = document.createElement('div'); tip.id = 'installTip'; tip.className = 'install'; $('title').appendChild(tip); }
    tip.textContent = 'To install: tap Share, then “Add to Home Screen”. It then opens full screen and works offline.';
  } else if (tip) tip.remove();
}
function openPause() {
  UI.paused = true;
  modal(`<h2>Paused</h2><div class="menu" style="margin:0 auto">
    <button class="btn green" data-a="resume">▶ Resume</button>
    <button class="btn" data-a="save">Save Game</button>
    <button class="btn" data-a="settings">${iconImg('gear', 'sm')} Settings</button>
    <button class="btn" data-a="help">How to Play</button>
    <button class="btn" data-a="title">Save & Return to Title</button></div>`, a => {
    if (a === 'resume') { closeModal(); UI.paused = false; }
    else if (a === 'save') { const ok = saveGame(); toast(ok ? 'Game saved' : 'Save failed!', !ok, 'ledger'); }
    else if (a === 'settings') openSettings(true);
    else if (a === 'help') openHelp(true);
    else if (a === 'title') { saveGame(); closeModal(); UI.paused = false; toTitle(); }
  }, () => { closeModal(); UI.paused = false; });
}
function openSettings(fromPause) {
  const sl = (k, l) => `<div class="setrow"><span>${l}</span><input type="range" min="0" max="1" step="0.05" value="${SET[k]}" data-k="${k}"></div>`;
  const tg = (k, l, opts) => `<div class="setrow"><span>${l}</span><div class="toggle">${opts.map(([v, t]) => `<button class="${SET[k] === v ? 'on' : ''}" data-a="set" data-v="${k}|${esc(JSON.stringify(v))}">${t}</button>`).join('')}</div></div>`;
  const m = modal(`<h2>${iconImg('gear')} Settings</h2><div style="text-align:left">
    <div class="sec">Audio</div>${sl('master', 'Master')}${sl('music', 'Music')}${sl('sfx', 'Effects')}${sl('amb', 'Ambience')}
    <div class="setrow"><span>Sound check</span><div class="toggle"><button data-a="testsound">Play test sound</button></div></div>
    <p class="s" id="sndState">${esc(AUDIO.status())}</p>
    <div class="sec">Graphics</div>
    ${tg('quality', 'Quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']].concat(IS_PC ? [['ultra', 'Ultra']] : []))}
    <p class="s">Lower quality draws a softer picture with less traffic, for older devices.${IS_PC ? ' <b>Ultra</b> is for a PC with a proper graphics card: a much sharper picture, busier streets, shadows that follow the sun, cloud shadows, glinting water, exhaust, headlight beams, rain splashes and birds.' : ''}</p>
    ${tg('fps', 'Frame rate', [[30, '30'], [60, '60'], [0, 'Max']])}
    ${tg('dayNight', 'Day & night', [[true, 'On'], [false, 'Off']])}
    ${tg('weather', 'Rain & mist', [[true, 'On'], [false, 'Off']])}
    ${tg('showFps', 'Show FPS', [[true, 'On'], [false, 'Off']])}
    <div class="sec">Interface</div>
    ${tg('uiScale', 'UI size', [[0.85, 'Small'], [1, 'Medium'], [1.15, 'Large'], [1.3, 'Huge']])}
    ${tg('hints', "Dot's list", [[true, 'On'], [false, 'Off']])}
    <div class="sec">System</div>
    ${tg('autosave', 'Autosave', [[30, '30s'], [60, '1 min'], [180, '3 min'], [300, '5 min']])}
    ${tg('keepAwake', 'Keep screen on', [[true, 'On'], [false, 'Off']])}
    <p class="s">While the game is closed the night crew keeps a little trade going, for up to 8 hours. Their report is waiting when you come back.</p>
    </div><div class="btns"><button class="btn" data-a="reset">Reset defaults</button><button class="btn green" data-a="done">Done</button></div>`, (a, v) => {
    if (a === 'set') {
      const [k, raw] = v.split('|'); SET[k] = JSON.parse(raw);
      saveSettings(); applySettings(); UI.lastHud = {};
      openSettings(fromPause);
    } else if (a === 'reset') {
      const ls = SET.lastSlot; SET = Object.assign({}, SET_DEFAULT, { lastSlot: ls }); saveSettings(); applySettings(); openSettings(fromPause);
    } else if (a === 'done') { if (fromPause) openPause(); else closeModal(); }
    else if (a === 'testsound') {
      AUDIO.unlock();
      setTimeout(() => { AUDIO.test(); const el = $('sndState'); if (el) el.textContent = AUDIO.status(); }, 250);
    }
  }, () => { saveSettings(); if (fromPause) openPause(); else closeModal(); });
  m.oninput = e => { const k = e.target.dataset.k; if (k) { SET[k] = +e.target.value; applySettings(); } };
  m.onchange = e => { if (e.target.dataset.k) { saveSettings(); AUDIO.sfx('pick'); } };
}
function openHelp(fromPause) {
  modal(`<h2>How to Play</h2><div style="text-align:left" class="p">
    <p>${iconImg('barn', 'sm')} <b>Farms</b> send trucks of produce to your depot. A truck only sets off when there's room on the racks for a decent load.</p>
    <p>${iconImg('handtruck', 'sm')} <b>Receivers</b> unload at the dock doors on the left and stock the <b>racks</b>.</p>
    <p>${iconImg('orders', 'sm')} <b>Customers</b> around town send orders. <b>Pickers</b> walk the racks, pick each order and stage it on the yellow floor by the delivery doors.</p>
    <p>${iconImg('bike', 'sm')} <b>Drivers</b> load staged orders and deliver them. On time earns a <b>tip</b> and counts towards a loyalty star.</p>
    <p>${iconImg('rack', 'sm')} <b>Tap an empty spot</b> on the floor to put up a rack. Tap a rack to make it taller or change what it holds. Customers only ask for what you have in stock, so an empty rack is money left on the table.</p>
    <p>${iconImg('clipboard', 'sm')} With <b>five</b> of any job you can hire a <b>lead</b>. Without one the team wanders: any rack, any order of stops. With one they take the shortest route. Tap anyone to see their route as a dotted line.</p>
    <p>${iconImg('star', 'sm')} Delivered cases fill the <b>goal</b> at the top. Each level opens a new farm, more customers and better kit.</p>
    <p>${iconImg('map', 'sm')} The three buttons on the right jump between the <b>depot</b>, the <b>city</b> and the whole <b>region</b>. Zoom out and the roof goes back on; zoom in and it lifts off.</p>
    <p>${iconImg('truck', 'sm')} Far-off towns need their own trucks: see <b>Fleet → Out of town</b> later on.</p>
    <p>${iconImg('cone', 'sm')} The city has a life of its own. <b>Parades, protests and roadworks</b> close streets, and now and then the <b>traffic lights fail</b>. Drivers with a <b>Dispatcher</b> or a <b>sat-nav</b> plan round a closed road; the rest find out when they get there.</p>
    <p>${iconImg('gift', 'sm')} Sometimes a customer has a <b>big day</b>: a large order, wanted soon, that pays more than double if it's on time.</p>
    <p>${iconImg('rosette', 'sm')} Deliver plenty of one kind of produce to earn its <b>rosettes</b>, and pay a farm to grow a better <b>grade</b>. Both make every case worth more. The <b>Scrapbook</b> in the Office keeps your milestones.</p>
    <p>${iconImg('heart', 'sm')} Every customer has a <b>regular</b> behind the counter with a favourite produce. From two stars they place a <b>standing order</b> at the same time each day: keep the run going for a thank-you. Now and then one asks a <b>favour</b>.</p>
    <p>${iconImg('route', 'sm')} A Dispatcher bundles drops into <b>rounds</b>: see <b>Fleet → Dispatch</b>. The <b>Garage</b> next to it services engines, fits fridge units and electric drives, and paints the fleet.</p>
    <p>${iconImg('rain', 'sm')} <b>Rain</b> slows bikes and scooters, <b>rush hour</b> fills the roads, the <b>bridge lifts</b> for boats and the <b>level crossing</b> closes for the train. Everybody pulls over for the <b>ambulance</b>.</p>
    <p>${iconImg('train', 'sm')} A <b>barge</b>, a <b>goods train</b> and a <b>coaster</b> can be chartered for the far towns, so your trucks only run to the quay or the yard.</p>
    <p>${iconImg('snow', 'sm')} The <b>cold room</b> chills the back rows: fruit picked there sells for more. A Floor Supervisor can <b>re-slot</b> the racks so fast sellers sit by the door.</p>
    <p>${iconImg('city', 'sm')} The city <b>grows</b> as your customers do well: empty lots get built on, and a five-star customer does up the shopfront.</p>
    <p>👆 Drag to look around, pinch to zoom, double-tap to zoom in. While the game is closed, the <b>night crew</b> keeps a little trade going.</p></div>
    <div class="btns"><button class="btn green" data-a="ok">Got it</button></div>`, () => { if (fromPause) openPause(); else closeModal(); }, () => { if (fromPause) openPause(); else closeModal(); });
}
;(window.__stage = window.__stage || []).push('ui.js loaded');
