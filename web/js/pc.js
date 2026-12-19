// Minifolk Market Run — playing on a PC: the keyboard, a mouse that tells you what it is over,
// pause and fast-forward, fullscreen, and roomier panels on a big screen.
'use strict';

const PC = { pause: false, speed: 1, keys: {}, tipT: 0, mx: -1, my: -1, over: false, el: null, tip: null };
Object.assign(ICON, {
  pause(g) { box(g, 8, 7, 6, 18, '#fbf3df', 1.5, 1.5); box(g, 18, 7, 6, 18, '#fbf3df', 1.5, 1.5); },
  play(g) { poly(g, [10, 6, 25, 16, 10, 26]); fs(g, '#8fd06a', 1.5); },
  fast(g) { poly(g, [5, 7, 16, 16, 5, 25]); fs(g, '#f8c838', 1.5); poly(g, [16, 7, 27, 16, 16, 25]); fs(g, '#f8c838', 1.5); },
  full(g) { for (const [x, y, dx, dy] of [[6, 6, 1, 1], [26, 6, -1, 1], [6, 26, 1, -1], [26, 26, -1, -1]]) { poly(g, [x, y, x + 9 * dx, y, x + 9 * dx, y + 3 * dy, x + 3 * dx, y + 3 * dy, x + 3 * dx, y + 9 * dy, x, y + 9 * dy]); fs(g, '#fbf3df', 1.3); } },
});
const PC_KEYS = [
  ['Space', 'Pause, and carry on'], ['Tab', 'Normal speed or double speed'], ['W A S D or the arrows', 'Move about'], ['+ and −, or the wheel', 'Zoom, towards the pointer'],
  ['H · C · M', 'The depot, the city, the whole map'], ['1 to 6', 'Team, Depot, Farms, Customers, Fleet, Office'], ['O', 'Orders'], ['L', 'The calendar'], ['F', 'Fullscreen'], ['Esc', 'Close, or the pause menu'], ['K', 'This list'],
];

function pcSetup() {
  if (!IS_PC) return;
  const st = document.createElement('style');
  st.textContent = `.pcbar{position:absolute;left:calc(.5rem + env(safe-area-inset-left));bottom:calc(.6rem + env(safe-area-inset-bottom));display:flex;gap:.3rem;padding:.3rem .35rem;background:var(--paper);border:2px solid var(--ink);border-radius:1rem;box-shadow:0 .2rem 0 var(--ink),0 .3rem .6rem var(--shadow)}
.pcbar .btn{padding:.2rem .3rem;min-width:0;box-shadow:none;border-width:1.5px}.pcbar .btn .ico{width:1.5rem;height:1.5rem}.pcbar .btn.on{background:#ffe9a0}
#pctip{position:fixed;z-index:30;pointer-events:none;background:var(--paper);border:2px solid var(--ink);border-radius:.7rem;padding:.25rem .6rem;font-weight:800;font-size:.85rem;max-width:19rem;box-shadow:0 .15rem 0 var(--ink),0 .3rem .6rem var(--shadow);line-height:1.25}
#pctip small{display:block;font-weight:600;opacity:.78}
#pcpause{position:fixed;top:5.2rem;left:50%;transform:translateX(-50%);z-index:12;pointer-events:none;background:var(--ink);color:var(--paper);border-radius:2rem;padding:.25rem 1rem;font-weight:900;letter-spacing:.06em}
#hud.hidden ~ #pcpause{display:none}
@media (max-width:1000px){.pcbar [data-a=full],.pcbar [data-a=keys]{display:none}}
@media (max-width:700px){.pcbar{display:none}}
@media (min-width:1500px) and (min-height:800px){#panel,.panelghost{width:min(32rem,94vw)}}
@media (min-width:2300px) and (min-height:1200px){html{font-size:19px}}`;
  document.head.appendChild(st);
  PC.tip = document.createElement('div'); PC.tip.id = 'pctip'; PC.tip.className = 'hidden'; document.body.appendChild(PC.tip);
  PC.flag = document.createElement('div'); PC.flag.id = 'pcpause'; PC.flag.className = 'hidden'; PC.flag.textContent = 'PAUSED · SPACE'; document.body.appendChild(PC.flag);
  window.addEventListener('keydown', pcKey);
  window.addEventListener('keyup', e => { delete PC.keys[e.code]; });
  window.addEventListener('blur', () => { PC.keys = {}; });
  const cv = R.cv;
  cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { PC.mx = e.clientX; PC.my = e.clientY; PC.over = true; PC.down = e.buttons > 0; } });
  cv.addEventListener('pointerleave', () => { PC.over = false; pcHide(); });
  cv.addEventListener('pointerdown', () => { PC.down = true; pcHide(); });
  cv.addEventListener('pointerup', () => { PC.down = false; });
}
// the little bar at the bottom left: pause, play, double speed, fullscreen
function pcHud() {
  if (!IS_PC) return;
  let b = $('pcbar'); if (!b) { b = document.createElement('div'); b.id = 'pcbar'; b.className = 'pcbar'; $('hud').appendChild(b); }
  b.innerHTML = [['pause', 'pause', 'Pause (Space)'], ['play', 'play', 'Normal speed (Tab)'], ['fast', 'fast', 'Double speed (Tab)'], ['full', 'full', 'Fullscreen (F)'], ['keys', 'book', 'Keyboard (K)']].map(([a, ic, t]) => `<button class="btn iconbtn" data-a="${a}" title="${t}">${iconImg(ic)}</button>`).join('');
  b.onclick = e => { const el = e.target.closest('[data-a]'); if (!el) return; AUDIO.sfx('click'); const a = el.dataset.a; if (a === 'pause') pcPause(!PC.pause); else if (a === 'play') { pcPause(false); pcSpeed(1); } else if (a === 'fast') { pcPause(false); pcSpeed(2); } else if (a === 'full') pcFull(); else pcHelp(); };
  [...$('toolbar').children].forEach((el, i) => { el.title = el.textContent.trim() + ' (' + (i + 1) + ')'; });
  [...$('views').children].forEach((el, i) => { el.title = ['The depot (H)', 'The city (C)', 'The whole map (M)'][i] || ''; });
  $('hWx').title = 'The calendar (L)'; $('hOrders').title = 'Orders (O)'; $('hMenu').title = 'Menu (Esc)';
  PC.pause = false; PC.speed = 1; pcMark();
}
function pcMark() {
  const b = $('pcbar'); if (!b) return;
  for (const el of b.children) el.classList.toggle('on', el.dataset.a === (PC.pause ? 'pause' : PC.speed > 1 ? 'fast' : 'play'));
  PC.flag.classList.toggle('hidden', !PC.pause || !UI.inGame);
}
function pcPause(on) { PC.pause = !!on; pcMark(); }
function pcSpeed(k) { PC.speed = k; pcMark(); }
function pcFull() { try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch (e) { } }
function pcHelp() {
  UI.paused = true;
  modal(`<h2>Keyboard</h2>${PC_KEYS.map(([k, t]) => `<div class="hbar"><span class="nm" style="width:11rem;font-weight:900">${k}</span><span class="s" style="flex:1;text-align:left">${t}</span></div>`).join('')}<p class="s">Hold the pointer over anything in the town or the depot to see what it is. Drag to move about; double-click to dive in.</p><div class="btns"><button class="btn green" data-a="ok">Close</button></div>`, () => { closeModal(); UI.paused = false; }, () => { closeModal(); UI.paused = false; });
}
function pcKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const tg = e.target && e.target.tagName; if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT') return;
  if (e.code === 'KeyF') { e.preventDefault(); pcFull(); return; }
  if (!UI.inGame || modalOpen()) return;
  PC.keys[e.code] = true;
  const view = k => { AUDIO.sfx('whoosh'); flyTo(viewTarget(k), 1.1); };
  switch (e.code) {
    case 'Space': e.preventDefault(); if (!e.repeat) { AUDIO.sfx('click'); pcPause(!PC.pause); } break;
    case 'Tab': e.preventDefault(); if (!e.repeat) { AUDIO.sfx('click'); pcPause(false); pcSpeed(PC.speed > 1 ? 1 : 2); } break;
    case 'KeyH': view('warehouse'); break;
    case 'KeyC': view('city'); break;
    case 'KeyM': view('region'); break;
    case 'KeyO': AUDIO.sfx('click'); if (UI.panel && UI.panel.type === 'orders') closePanel(); else openPanel('orders'); break;
    case 'KeyL': AUDIO.sfx('click'); if (UI.panel && UI.panel.type === 'calendar') closePanel(); else openPanel('calendar'); break;
    case 'KeyK': pcHelp(); break;
    case 'ArrowUp': case 'ArrowDown': case 'ArrowLeft': case 'ArrowRight': e.preventDefault(); break;
    default: { const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code), el = m && $('toolbar').children[+m[1] - 1]; if (el) el.click(); }
  }
}
// every frame: held keys move the view, and the pointer says what it is over
function pcTick(dt) {
  if (!IS_PC || !UI.inGame) return;
  const K = PC.keys;
  if (!modalOpen()) {
    const dx = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0), dy = (K.KeyS || K.ArrowDown ? 1 : 0) - (K.KeyW || K.ArrowUp ? 1 : 0);
    if (dx || dy) { CAM.fly = null; const sp = 900 * (K.ShiftLeft || K.ShiftRight ? 2.2 : 1) / CAM.z; CAM.x += dx * sp * dt; CAM.y += dy * sp * dt; clampCam(); }
    const zz = (K.Equal || K.NumpadAdd ? 1 : 0) - (K.Minus || K.NumpadSubtract ? 1 : 0);
    if (zz) { CAM.fly = null; zoomAt(CAM.z * Math.pow(2.6, zz * dt), PC.over ? PC.mx : CAM.vw / 2, PC.over ? PC.my : CAM.vh / 2); }
  }
  PC.tipT -= dt; if (PC.tipT > 0) return; PC.tipT = 0.1;
  if (!PC.over || PC.down || modalOpen() || UI.paused) { pcHide(); return; }
  const [wx, wy] = s2w(PC.mx, PC.my); let hit = null; try { hit = pickAt(wx, wy); } catch (e) { }
  const txt = hit && pcTipText(hit);
  R.cv.style.cursor = txt ? 'pointer' : '';
  if (!txt) { pcHide(); return; }
  if (PC.tipHtml !== txt) { PC.tip.innerHTML = txt; PC.tipHtml = txt; }
  PC.tip.classList.remove('hidden');
  const w = PC.tip.offsetWidth, h = PC.tip.offsetHeight;
  PC.tip.style.left = clamp(PC.mx + 16, 6, innerWidth - w - 6) + 'px'; PC.tip.style.top = clamp(PC.my + 20 + h > innerHeight ? PC.my - h - 12 : PC.my + 20, 6, innerHeight - h - 6) + 'px';
}
function pcHide() { if (PC.tip && !PC.tip.classList.contains('hidden')) PC.tip.classList.add('hidden'); if (R.cv) R.cv.style.cursor = ''; }
function pcTipText(hit) {
  const t = (a, b) => esc(a) + (b ? '<small>' + b + '</small>' : '');
  switch (hit.type) {
    case 'cust': { const c = CUST[hit.id], cs = S.cust[hit.id], ct = CTYPES[c.type]; if (cs && cs.signed) { const n = S.orders.filter(o => o.c === hit.id).length; return t(c.name, ct.name + ' · ' + cs.stars + (cs.stars === 1 ? ' star' : ' stars') + (n ? ' · ' + n + (n === 1 ? ' order' : ' orders') + ' open' : '') + (cs.wob ? ' · listening to ' + RIVAL : '')); } return t(c.name, ct.name + (S.level < c.lvl ? ' · will talk to you at ' + lvl1(c.lvl) : rivalHolds(c) ? ' · buys from ' + RIVAL : custReady(c) ? ' · ready to sign' : ' · needs a call from a rep')); }
    case 'farm': { const f = S.farms[hit.p]; return t(PROD[hit.p].name + ' farm', f ? stockOf(hit.p) + ' of ' + capOf(hit.p) + ' cases on your racks' : PROD[hit.p].i <= S.level ? 'Not signed yet' : 'Opens its gate at ' + lvl1(PROD[hit.p].i)); }
    case 'worker': case 'veh': { const w = hit.w; return t(w.name, (w.lead ? ROLES[w.role].lead : w.role === 'haul' ? 'Driver' : ROLES[w.role].name) + ' · ' + esc(workerTask(w))); }
    case 'rack': { const r = RT.rackAt[hit.slot]; if (!r) return ''; const g = rackAge(r); return t(PROD[r.p].name + ' rack', r.stock + ' of ' + rackCap(r) + ' cases' + (g.tired ? ' · ' + g.tired + ' tired' : '') + (g.ripe ? ' · ' + g.ripe + ' ripe' : '')); }
    case 'room': { const r = roomAt(hit.slot); return r ? t('Ripening room', roomUsed(r) + ' of ' + roomCap(r) + ' cases' + (r.lots.some(l => lotRipe(l)) ? ' · a load is ready' : '')) : ''; }
    case 'slot': return t('Empty spot', 'Click to put up a rack' + (S.level >= ROOM_LVL ? ' or a ripening room' : ''));
    case 'door': return t('Receiving door ' + (hit.d + 1), hit.d < S.doors ? 'Farm trucks unload here' : 'Not built yet');
    case 'staging': return t('The staging floor', 'Picked orders wait here for a driver');
    case 'warehouse': return t('Your depot', 'Click to look inside');
    case 'town': return t(TOWN[hit.id].name, S.towns[hit.id] && S.towns[hit.id].open ? 'You deliver here' : 'Out of town');
    case 'office': return t('The office', 'Clerks, sales reps and buyers');
    case 'event': return t(EVK[hit.ev.k] ? EVK[hit.ev.k].name : 'Something going on', 'Click to see');
  }
  return '';
}
;(window.__stage = window.__stage || []).push('pc.js loaded');
