// Minifolk Market Run — boot, main loop, app lifecycle.
'use strict';

// ?dev=N runs the company N times faster, for testing
const DEV = (() => { const m = /[?&]dev=(\d+)/.exec(location.search); return m ? Math.max(1, +m[1]) : 0; })();
let DEV_SPEED = DEV || 1;
let lastT = 0, acc = 0, saveT = 0, fpsN = 0, fpsT = 0, frameAcc = 0, hidden = false, titleT = 0;

function startGame(slot, fresh, mode) {
  let ok = false;
  if (!fresh) { try { ok = loadGame(slot); } catch (e) { console.error(e); ok = false; } if (!ok) { toast("That save couldn't be opened.", true, 'warn'); return; } }
  else newGame(slot, undefined, mode);
  SET.lastSlot = slot; saveSettings();
  if (!fresh) nightShift();
  UI.inGame = true; UI.paused = false; UI.hintMini = false; UI.outT = {};
  $('title').classList.add('hidden'); document.querySelector('.ver').classList.add('hidden');
  $('hud').classList.remove('hidden');
  closePanel(); buildHud(); pcHud(); flushChunks();
  // open on the whole of Marigold, then swoop down to the depot and lift the roof off
  const wh = viewTarget('warehouse');
  if (fresh) { const c = viewTarget('city'); CAM.x = c.x; CAM.y = c.y; CAM.z = c.z; clampCam(); flyTo(wh, 3.2); S.seen.city = false; }
  else { CAM.x = wh.x; CAM.y = wh.y; CAM.z = wh.z * 0.6; clampCam(); flyTo(wh, 1.4); }
  saveT = 0; saveGame(); keepAwake();
  if (fresh) setTimeout(() => { if (UI.inGame && S.playTime < 30) toast('Welcome to ' + cityName() + '! Your first apple truck is on its way.', false, 'apple'); }, 3400);
  else setTimeout(() => nightReport(() => officeNote(() => plusNote(morningPost))), 2200);
  if (fresh) setTimeout(officeHello, 11000);
}
function toTitle() {
  UI.inGame = false; UI.paused = false;
  closePanel(); $('hud').classList.add('hidden');
  $('title').classList.remove('hidden'); document.querySelector('.ver').classList.remove('hidden');
  demoWorld(); buildTitleMenu();
}
// behind the title: a little company going about its day
function demoWorld() {
  newGame(-1);
  S.coins = 0; S.day = 0.36;
  flushChunks();
  const wh = viewTarget('warehouse'); CAM.x = wh.x; CAM.y = wh.y - 300; CAM.z = Math.max(CAM.zMin, Math.min(0.62, wh.z * 0.8)); CAM.fly = null; clampCam(); titleT = 0;
}

function frame(now) {
  requestAnimationFrame(frame);
  if (hidden) { lastT = now; return; }
  let dt = (now - lastT) / 1000;
  if (!(dt > 0)) { lastT = now; return; }
  if (SET.fps > 0) { const min = 1 / SET.fps - 0.003; frameAcc += dt; lastT = now; if (frameAcc < min) return; dt = frameAcc; frameAcc = 0; } else lastT = now;
  dt = Math.min(dt, 0.25);
  const running = (!UI.paused && !PC.pause) || !UI.inGame;
  if (running) {
    acc += dt * (UI.inGame ? DEV_SPEED * PC.speed : 1);
    let n = 0;
    while (acc > 0.0001 && n < 400) { const st = Math.min(0.05, acc); update(st); acc -= st; n++; }
    if (n >= 400) acc = 0;
    if (UI.inGame) { for (const e of EV) { try { onGameEvent(e); } catch (err) { console.error(err); } } }
    EV.length = 0;
  }
  if (UI.inGame) {
    updateFling(dt);
    pcTick(dt);
    updateHud(dt);
    if (running) { saveT += dt; if (saveT >= SET.autosave) { saveT = 0; saveGame(); } }
  } else {
    // a slow drift across the yard behind the title
    titleT += dt; const wh = viewTarget('warehouse');
    CAM.x = wh.x + Math.sin(titleT * 0.07) * 300; CAM.y = wh.y - 300 + Math.cos(titleT * 0.05) * 110; clampCam();
    if (S.coins > 200) S.coins = 0;
  }
  render(dt);
  AUDIO.tick(R.night || 0);
  if (!UI.inGame) { AUDIO.mix.ware = 0.5; AUDIO.mix.city = 0.2; }
  fpsN++; fpsT += dt;
  if (fpsT >= 0.5) { if (SET.showFps) $('fps').textContent = Math.round(fpsN / fpsT) + ' fps' + (DEV ? ' ×' + DEV_SPEED : ''); fpsN = 0; fpsT = 0; }
}
setInterval(() => { if (UI.inGame && UI.panel) renderPanel(); }, 250);

// ---------------------------------------------------------------- lifecycle
function appPause() {
  if (hidden) return; hidden = true;
  if (UI.inGame) saveGame();
  AUDIO.suspend();
}
function appResume() {
  if (!hidden) return; hidden = false; lastT = performance.now(); frameAcc = 0; acc = 0;
  AUDIO.resume(); keepAwake();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) appPause(); else appResume(); });
window.addEventListener('pagehide', appPause);
window.addEventListener('pageshow', appResume);
window.addEventListener('beforeunload', () => { if (UI.inGame) saveGame(); });

const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let wakeLock = null;
function keepAwake() {
  try {
    if (!('wakeLock' in navigator)) return;
    if (SET.keepAwake && UI.inGame && !document.hidden) { if (!wakeLock) navigator.wakeLock.request('screen').then(l => { wakeLock = l; l.addEventListener('release', () => { wakeLock = null; }); }).catch(() => { }); }
    else if (wakeLock) { wakeLock.release().catch(() => { }); wakeLock = null; }
  } catch (e) { }
}
function refit() { if (R.cv) resizeView(); UI.lastHud = {}; }
window.addEventListener('resize', refit);
window.addEventListener('orientationchange', () => { setTimeout(refit, 120); setTimeout(refit, 500); });
if (window.visualViewport) window.visualViewport.addEventListener('resize', refit);
document.addEventListener('contextmenu', e => e.preventDefault());
// Safari: stop the page itself zooming; trackpad pinch on a Mac zooms the map instead
let gz = 1;
document.addEventListener('gesturestart', e => { e.preventDefault(); gz = CAM.z; });
document.addEventListener('gesturechange', e => { e.preventDefault(); if (UI.inGame && !PTR.size) { CAM.fly = null; zoomAt(gz * e.scale, e.clientX || CAM.vw / 2, e.clientY || CAM.vh / 2); } });
document.addEventListener('gestureend', e => e.preventDefault());
// no rubber-band scrolling of the page under the game
document.addEventListener('touchmove', e => { if (!e.target.closest || !e.target.closest('.pb,.mbox')) e.preventDefault(); }, { passive: false });
let lastTouchEnd = 0;
document.addEventListener('touchend', e => { const n = Date.now(); if (n - lastTouchEnd < 320 && e.target === R.cv) e.preventDefault(); lastTouchEnd = n; }, { passive: false });

// ---------------------------------------------------------------- boot
function boot() {
  const stage = s => (window.__stage = window.__stage || []).push(s);
  stage('boot');
  loadSettings();
  stage('world'); genWorld();
  R.cv = $('game'); R.ctx = R.cv.getContext('2d', { alpha: false });
  stage('settings'); applySettings();
  resizeView();
  stage('input'); setupInput(); pcSetup();
  stage('title'); toTitle();
  stage('first frame'); render(0.016);
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }
  const ld = $('loading'); if (ld) ld.remove();
  window.__booted = true;
  lastT = performance.now(); requestAnimationFrame(frame);
  stage('running');
}
let bootStarted = false;
function startBoot() {
  if (bootStarted) return; bootStarted = true;
  try { boot(); } catch (e) { window.__bootError = e; console.error(e); throw e; }
}
if (document.readyState !== 'loading') setTimeout(startBoot, 0);
else { document.addEventListener('DOMContentLoaded', startBoot); window.addEventListener('load', startBoot); setTimeout(startBoot, 300); }
