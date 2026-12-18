// Minifolk Market Run — synthesized audio: a bouncy generative work tune, ambience that follows what is on screen,
// and sound effects. The warehouse's own sounds (cases thumping, shelves clacking, coins) are tuned to the chord
// the music is on and land on its beat, so a busy depot plays along with the tune.
'use strict';

const AUDIO = {
  ctx: null, master: null, music: null, sfxBus: null, amb: null,
  vol: { master: 0.8, music: 0.5, sfx: 0.7, amb: 0.5 },
  started: false, nextBeat: 0, step: 0, lastSfx: {},
  rich: 0,          // 0..4: how many instruments the music has, set from how far the company has come
  combo: 0, comboT: 0,
  mix: { ware: 0, steps: 0, carts: 0, city: 0, farm: 0, sea: 0, hills: 0, night: 0 },   // what is on screen, 0..1 each
};

// Called from every finished tap, click and key press. Tablets and phones only let sound start from inside
// one of those, and can stop it again at any time (a call, the app switcher, the lock screen), so this
// keeps checking instead of running once.
AUDIO.unlock = function () {
  if (AUDIO.paused) return;
  // iPad and iPhone: play as media rather than as a ring sound, which the silent switch would mute
  try { const s = navigator.audioSession; if (s && s.type !== 'playback') s.type = 'playback'; } catch (e) { }
  try {
    if (!AUDIO.ctx && (AUDIO.fails || 0) < 3) AUDIO.create();
    const c = AUDIO.ctx; if (!c) return;
    if (c.state !== 'running') { const p = c.resume(); if (p && p.catch) p.catch(() => { }); }
    if (!AUDIO.primed) {
      const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, c.sampleRate); s.connect(c.destination); s.start(0);
      AUDIO.primed = c.state === 'running';
    }
  } catch (e) { AUDIO.err = String((e && e.message) || e); }
};
AUDIO.create = function () {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  let c = null;
  try { c = AUDIO.ctx = new AC(); AUDIO.build(c); AUDIO.err = null; }
  catch (e) {
    AUDIO.ctx = null; AUDIO.started = false;
    AUDIO.fails = (AUDIO.fails || 0) + 1; AUDIO.err = String((e && e.message) || e);
    try { if (c) c.close(); } catch (e2) { }
  }
};
AUDIO.build = function (c) {
  AUDIO.master = c.createGain(); AUDIO.master.connect(c.destination);
  AUDIO.music = c.createGain(); AUDIO.music.connect(AUDIO.master);
  AUDIO.sfxBus = c.createGain(); AUDIO.sfxBus.connect(AUDIO.master);
  AUDIO.amb = c.createGain(); AUDIO.amb.connect(AUDIO.master);
  const conv = c.createConvolver(), len = Math.floor(c.sampleRate * 1.6), buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  conv.buffer = buf;
  AUDIO.verb = c.createGain(); AUDIO.verb.gain.value = 0.28; AUDIO.verb.connect(conv); conv.connect(AUDIO.music);
  // one second of noise, reused for every hiss, thump and shaker
  AUDIO.nbuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const nd = AUDIO.nbuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  AUDIO.applyVolume();
  AUDIO.nextBeat = c.currentTime + 0.3;
  AUDIO.started = true;
};
AUDIO.status = function () {
  if (!(window.AudioContext || window.webkitAudioContext)) return 'This browser has no sound engine.';
  if (!AUDIO.ctx) return AUDIO.err ? 'Sound could not start: ' + AUDIO.err : 'Sound has not started yet. Tap the button.';
  const c = AUDIO.ctx, ses = navigator.audioSession ? ', ' + navigator.audioSession.type : '';
  const tech = ` (${c.state}, ${c.sampleRate} Hz${ses})`;
  if (c.state !== 'running') return 'The device is holding the sound back' + tech + '. Tap the button again.';
  if (AUDIO.vol.master < 0.05) return 'Sound is running, but Master is turned all the way down' + tech + '.';
  return 'Sound is running' + tech + '. If you hear nothing, turn the volume up with the side buttons while the game is open.';
};
AUDIO.test = function () {
  if (!AUDIO.started || AUDIO.ctx.state !== 'running') return;
  const t = AUDIO.ctx.currentTime;
  [392, 494, 587, 784].forEach((f, i) => tone(AUDIO.master, 'triangle', f, f * 1.01, t + i * 0.1, 0.35, 0.2));
};
const musicLevel = () => AUDIO.vol.music * 0.5 * (1 - 0.3 * (AUDIO.zf || 0));
AUDIO.applyVolume = function () {
  if (!AUDIO.ctx) return;
  const v = AUDIO.vol, t = AUDIO.ctx.currentTime;
  AUDIO.master.gain.value = v.master;
  AUDIO.music.gain.cancelScheduledValues(t); AUDIO.music.gain.value = musicLevel();
  AUDIO.sfxBus.gain.value = v.sfx;
  AUDIO.amb.gain.value = v.amb * 0.6;
};
AUDIO.suspend = function () { AUDIO.paused = true; if (AUDIO.ctx && AUDIO.ctx.state === 'running') AUDIO.ctx.suspend(); };
AUDIO.resume = function () {
  AUDIO.paused = false;
  try { if (AUDIO.ctx && AUDIO.ctx.state !== 'running') { const p = AUDIO.ctx.resume(); if (p && p.catch) p.catch(() => { }); } } catch (e) { }
};
// the music holds its breath for a moment (before a fanfare), then swells back
AUDIO.duck = function (sec) {
  if (!AUDIO.started) return;
  const g = AUDIO.music.gain, t = AUDIO.ctx.currentTime, v = musicLevel();
  AUDIO.duckUntil = t + sec + 0.8;
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(v * 0.15, t + 0.08); g.setValueAtTime(v * 0.15, t + sec); g.linearRampToValueAtTime(v, t + sec + 0.7);
};
// zoomed right in, the music steps back a little to let the floor be heard
AUDIO.setZoom = function (zf) {
  if (!AUDIO.started || Math.abs(zf - (AUDIO.zf || 0)) < 0.04) return;
  AUDIO.zf = zf;
  const t = AUDIO.ctx.currentTime; if (t < (AUDIO.duckUntil || 0)) return;
  AUDIO.music.gain.setTargetAtTime(musicLevel(), t, 0.3);
};
function tone(dest, type, f0, f1, t, dur, peak, attack = 0.005, filter) {
  const c = AUDIO.ctx, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let n = o;
  if (filter) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; o.connect(f); n = f; }
  n.connect(g); g.connect(dest);
  o.start(t); o.stop(t + dur + 0.05);
  return g;
}
function noise(dest, t, dur, peak, freq, q = 1, type = 'bandpass', swell) {
  const c = AUDIO.ctx, s = c.createBufferSource(); s.buffer = AUDIO.nbuf; s.loop = dur > 0.95;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = c.createGain();
  if (swell) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + dur * swell); } else g.gain.setValueAtTime(Math.max(0.0002, peak), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 0.9); s.stop(t + dur + 0.02);
}

// ------------------------------------------------- the tune everything shares
// G major over a four-chord loop, 96 bpm in eighths: a walking bass, off-beat plucks and a marimba that hums a phrase.
const CHORDS = [[55, 59, 62, 66], [52, 59, 62, 67], [48, 55, 60, 64], [50, 57, 62, 66]];
const SCALE = [62, 64, 67, 69, 71, 74, 76, 79, 81, 83];
const BEAT = 60 / 96 / 2;
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const chordNow = () => CHORDS[Math.floor(AUDIO.step / 16) % 4];
const chordTone = (oct, i) => { const ch = chordNow(); return mtof(ch[(i == null ? (Math.random() * ch.length) | 0 : i) % ch.length] + 12 * oct); };
const scaleTone = k => mtof(SCALE[Math.max(0, Math.min(SCALE.length - 1, k))]);
// the next sixteenth-note on the music's grid, so work sounds fall in time
AUDIO.grid = function (t) {
  const sub = BEAT / 2; if (!(AUDIO.nextBeat > 0)) return t;
  const g = AUDIO.nextBeat + Math.ceil((t - AUDIO.nextBeat) / sub - 1e-6) * sub;
  return g - t > sub * 1.01 ? t : g;
};
const ON_GRID = { drum: 1, thunk: 1, shelf: 1, pick: 1, stage: 1, coin: 1, plink: 1, ready: 1, order: 1 };
const LIMIT = { thunk: 0.1, shelf: 0.1, pick: 0.08, stage: 0.14, coin: 0.16, plink: 0.02, ready: 0.3, order: 0.25, tip: 0.3, late: 0.6, engine: 0.5, bell: 0.5, moped: 0.5, beep: 1.5, hiss: 0.6, horn: 2, carhorn: 1.5, step: 0.05, drum: 0.2, chant: 1.5, drill: 1, detour: 1.2, event: 1, eventend: 1, rosette: 0.6, bigorder: 1, thunder: 3, rainstart: 5, wx: 5, rainbow: 5, siren: 2, trainhorn: 4, shiphorn: 5, bridgebell: 4, xingbell: 3, service: 0.4, breakdown: 2 };

// A sound that happens somewhere in the world: only heard if it is on screen, louder the closer the camera is,
// and to the left or right as it is on the screen.
AUDIO.world = function (name, x, y, arg) {
  if (!AUDIO.started || AUDIO.ctx.state !== 'running') return;
  const V = R.view; if (!V) return;
  const mx = (V.x1 - V.x0) * 0.12, my = (V.y1 - V.y0) * 0.12;
  if (x < V.x0 - mx || x > V.x1 + mx || y < V.y0 - my || y > V.y1 + my) return;
  const vol = clamp(0.25 + CAM.z * 1.1, 0.25, 1), pan = clamp(((x - V.x0) / (V.x1 - V.x0) - 0.5) * 1.4, -0.8, 0.8);
  AUDIO.sfx(name, arg, vol, pan);
};
AUDIO.sfx = function (name, arg, vol, pan) {
  if (!AUDIO.started || AUDIO.ctx.state !== 'running') return;
  const c = AUDIO.ctx, now = c.currentTime;
  // rate-limit repeats so a busy depot doesn't become a wall of noise
  const lim = LIMIT[name] || 0.03;
  if (AUDIO.lastSfx[name] && now - AUDIO.lastSfx[name] < lim) return;
  AUDIO.lastSfx[name] = now;
  let d = AUDIO.sfxBus;
  if (vol != null && (vol < 0.99 || pan)) {
    const g = c.createGain(); g.gain.value = vol; d = g;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(AUDIO.sfxBus); } else g.connect(AUDIO.sfxBus);
  }
  const t = ON_GRID[name] ? AUDIO.grid(now) : now;
  switch (name) {
    // ---- menus
    case 'click': tone(d, 'sine', 940, 700, t, 0.055, 0.14); break;
    case 'open': tone(d, 'triangle', chordTone(1, 0), chordTone(1, 2), t, 0.11, 0.12); noise(d, t, 0.06, 0.03, 3000, 1); break;
    case 'close': tone(d, 'triangle', chordTone(1, 2), chordTone(1, 0), t, 0.1, 0.1); break;
    case 'error': tone(d, 'square', 220, 175, t, 0.16, 0.06, 0.005, 1000); break;
    case 'buy': noise(d, t, 0.03, 0.12, 4200, 2, 'highpass'); tone(d, 'triangle', chordTone(1, 0), chordTone(1, 2), t + 0.02, 0.14, 0.14); tone(d, 'sine', chordTone(2, 2), 0, t + 0.1, 0.3, 0.08); break;
    case 'whoosh': noise(d, t, 0.4, 0.08, 1500, 0.6, 'bandpass', 0.4); break;
    // ---- the warehouse floor
    // a case comes off the truck: a cardboard thump on the root of the chord
    case 'thunk': { const f = chordTone(0, 0); tone(d, 'triangle', f * 1.5, f * 0.75, t, 0.11, 0.2, 0.004, 900); noise(d, t, 0.07, 0.1, 420, 0.9, 'lowpass'); break; }
    // cases slide onto a shelf: two wooden clacks
    case 'shelf': { const a = chordTone(1, 0), b = chordTone(1, 2); noise(d, t, 0.03, 0.13, 2400, 4); tone(d, 'triangle', a, a * 0.97, t, 0.07, 0.12, 0.002, 2600); tone(d, 'triangle', b, b * 0.97, t + BEAT / 2, 0.08, 0.1, 0.002, 2600); break; }
    // a picker takes a case: a quick pluck
    case 'pick': { const f = chordTone(2); tone(d, 'triangle', f, f * 0.99, t, 0.12, 0.13, 0.003, 3000); tone(d, 'sine', f * 2, f * 2, t, 0.05, 0.03); break; }
    case 'stage': { const f = chordTone(0, 0); tone(d, 'sine', f * 2, f, t, 0.12, 0.15); noise(d, t, 0.05, 0.08, 800, 1.2); tone(d, 'triangle', chordTone(2, 1), 0, t + BEAT / 2, 0.09, 0.07); break; }
    // an order is all on the staging floor: two notes going up
    case 'ready': { const a = chordTone(2, 0), b = chordTone(2, 2); tone(d, 'sine', a, a, t, 0.3, 0.1); tone(d, 'sine', b, b, t + BEAT, 0.45, 0.1); tone(d, 'triangle', b * 2, b * 2, t + BEAT, 0.2, 0.025); break; }
    // ---- out in the town
    // a shop door bell: someone wants produce
    case 'order': { const a = chordTone(3, 0), b = chordTone(3, 1); [0, 1, 2].forEach(i => { const f = i === 1 ? b : a; tone(d, 'sine', f, f, t + i * BEAT / 2, 0.22, 0.075); tone(d, 'sine', f * 2.4, f * 2.4, t + i * BEAT / 2, 0.08, 0.02); }); break; }
    // delivered: the till rings
    case 'coin': { const a = chordTone(3, 1), b = chordTone(3, 3); noise(d, t, 0.035, 0.1, 5000, 2, 'highpass'); tone(d, 'square', a, a, t, 0.08, 0.04, 0.003, 3200); tone(d, 'square', b, b, t + 0.07, 0.24, 0.045, 0.003, 3200); tone(d, 'sine', b * 2, b * 2, t + 0.07, 0.3, 0.02); break; }
    case 'plink': {
      if (now - AUDIO.comboT > 1.3) AUDIO.combo = 0;
      AUDIO.comboT = now;
      const f = scaleTone(AUDIO.combo++ % SCALE.length) * 2;
      tone(d, 'sine', f, f, t, 0.16, 0.085); tone(d, 'triangle', f * 2, f * 2, t, 0.07, 0.028);
      break;
    }
    case 'tip': [5, 7, 9].forEach((k, i) => { const f = scaleTone(k) * 2; tone(d, 'sine', f, f, t + i * 0.06, 0.25, 0.06); }); noise(d, t, 0.3, 0.02, 7000, 0.7, 'highpass'); break;
    case 'late': { const a = chordTone(2, 2), b = chordTone(2, 0) * 0.94; tone(d, 'sine', a, b, t, 0.42, 0.08, 0.02, 1800); tone(d, 'triangle', a / 2, b / 2, t, 0.42, 0.04, 0.02, 900); break; }
    case 'star': { const ch = chordNow(); [0, 1, 2, 3, 0, 1, 2].forEach((k, i) => tone(d, 'sine', mtof(ch[k] + 24 + (i > 3 ? 12 : 0)), 0, t + i * 0.055, 0.5, 0.07)); noise(d, t, 0.6, 0.035, 7000, 0.7, 'highpass'); tone(d, 'triangle', mtof(ch[0] + 12), 0, t, 0.7, 0.08); break; }
    // ---- things that drive
    case 'bell': [0, 0.13, 0.42, 0.55].forEach((o, i) => { tone(d, 'sine', 2350, 2350, t + o, 0.2, 0.07); tone(d, 'sine', 3520, 3520, t + o, 0.12, 0.03); noise(d, t + o, 0.012, 0.05, 5000, 3); }); break;
    case 'moped': tone(d, 'sawtooth', 120, 190, t, 0.55, 0.07, 0.05, 950); tone(d, 'square', 60, 95, t, 0.55, 0.035, 0.05, 500); break;
    case 'engine': { const big = arg ? 0.8 : 1; tone(d, 'sawtooth', 62 * big, 104 * big, t, 0.8, 0.1, 0.12, 420); tone(d, 'square', 31 * big, 52 * big, t, 0.8, 0.07, 0.12, 240); noise(d, t, 0.7, 0.045, 260, 0.7, 'lowpass', 0.3); break; }
    case 'beep': [0, 0.36, 0.72].forEach(o => tone(d, 'square', 1250, 1250, t + o, 0.2, 0.035, 0.01, 2600)); break;
    case 'hiss': noise(d, t, 0.45, 0.09, 5200, 0.6, 'highpass'); tone(d, 'sine', 95, 55, t + 0.05, 0.18, 0.2); noise(d, t + 0.05, 0.08, 0.1, 500, 1, 'lowpass'); break;
    case 'horn': tone(d, 'sawtooth', 220, 218, t, 0.55, 0.06, 0.04, 1100); tone(d, 'sawtooth', 277, 275, t, 0.55, 0.05, 0.04, 1100); break;
    case 'carhorn': tone(d, 'square', 415, 415, t, 0.14, 0.03, 0.01, 1500); tone(d, 'square', 523, 523, t, 0.14, 0.03, 0.01, 1500); break;
    // ---- things going on in town
    // a marching band going by: boom, tap-tap, and a brass note every bar
    case 'drum': {
      const k = AUDIO.drumN = (AUDIO.drumN || 0) + 1;
      if (k % 2) tone(d, 'sine', 122, 52, t, 0.16, 0.22); else { noise(d, t, 0.07, 0.12, 1900, 1.2); noise(d, t + BEAT / 2, 0.05, 0.07, 2100, 1.2); }
      if (k % 4 === 1) { const f = chordTone(1, (k >> 2) % 4); tone(d, 'sawtooth', f, f, t, 0.27, 0.05, 0.02, 1400); tone(d, 'sawtooth', f * 1.5, f * 1.5, t, 0.27, 0.03, 0.02, 1400); }
      break;
    }
    // a crowd chanting: five syllables, no words
    case 'chant': [0, 0.22, 0.44, 0.8, 1.02].forEach((o, i) => { const f = [196, 196, 233, 196, 175][i]; tone(d, 'sawtooth', f, f * 0.97, t + o, 0.17, 0.035, 0.02, 700); tone(d, 'sawtooth', f * 1.51, f * 1.46, t + o, 0.17, 0.02, 0.02, 800); }); break;
    case 'drill': for (let i = 0; i < 9; i++) { noise(d, t + i * 0.055, 0.03, 0.09, 900, 2); tone(d, 'square', 85, 80, t + i * 0.055, 0.03, 0.04, 0.002, 500); } break;
    case 'event': tone(d, 'triangle', chordTone(2, 0), 0, t, 0.25, 0.12); tone(d, 'triangle', chordTone(2, 2), 0, t + 0.16, 0.25, 0.12); tone(d, 'triangle', chordTone(2, 0), 0, t + 0.32, 0.45, 0.12); noise(d, t, 0.5, 0.025, 5000, 0.7, 'highpass'); break;
    case 'eventend': tone(d, 'sine', chordTone(2, 2), 0, t, 0.3, 0.09); tone(d, 'sine', chordTone(2, 0), 0, t + 0.14, 0.5, 0.09); break;
    // the sat-nav pipes up
    case 'detour': [0, 0.11].forEach(o => tone(d, 'square', 1480, 1480, t + o, 0.07, 0.03, 0.004, 3000)); tone(d, 'sine', 990, 990, t + 0.24, 0.16, 0.05); break;
    case 'rosette': [4, 6, 8, 9].forEach((k, i) => { const f = scaleTone(k); tone(d, 'triangle', f, f, t + i * 0.08, 0.4, 0.1); }); noise(d, t + 0.28, 0.7, 0.03, 7000, 0.7, 'highpass'); tone(d, 'sine', chordTone(3, 0), 0, t + 0.34, 0.9, 0.07); break;
    // somebody rings the depot in a hurry
    case 'bigorder': [0, 0.14, 0.28].forEach(o => { tone(d, 'sine', 1760, 1760, t + o, 0.2, 0.06); tone(d, 'sine', 2640, 2640, t + o, 0.1, 0.025); }); tone(d, 'triangle', chordTone(1, 0), chordTone(1, 2), t + 0.42, 0.4, 0.1); break;
    // ---- growing the company
    case 'hire': chordNow().forEach((n, i) => tone(d, 'triangle', mtof(n + 12), mtof(n + 12) * 1.01, t + i * 0.08, 0.3, 0.12)); tone(d, 'sine', chordTone(3, 0), 0, t + 0.34, 0.5, 0.08); break;
    case 'built': {
      [0, 0.1, 0.2].forEach(o => { noise(d, t + o, 0.035, 0.18, 2200, 4); tone(d, 'triangle', chordTone(1, 0), 0, t + o, 0.06, 0.12); });
      chordNow().forEach((n, i) => tone(d, 'triangle', mtof(n + 12), 0, t + 0.34 + i * 0.07, 0.6, 0.11));
      tone(d, 'sine', chordTone(3, 0), 0, t + 0.62, 0.9, 0.09);
      break;
    }
    // a contract: the rubber stamp comes down, the pen scratches, the chord answers
    case 'contract': {
      tone(d, 'sine', 130, 58, t, 0.2, 0.3); noise(d, t, 0.1, 0.14, 380, 0.8, 'lowpass');
      [0.26, 0.36, 0.44].forEach((o, i) => noise(d, t + o, 0.07, 0.05, 3200 + i * 500, 2));
      tone(d, 'triangle', chordTone(1, 0), 0, t + 0.56, 0.4, 0.12); tone(d, 'triangle', chordTone(1, 2), 0, t + 0.66, 0.5, 0.12); tone(d, 'sine', chordTone(2, 0), 0, t + 0.76, 0.7, 0.08);
      break;
    }
    case 'expand': {
      [0, 0.16, 0.3, 0.42, 0.52, 0.6, 0.67].forEach((o, i) => { noise(d, t + o, 0.035, 0.16, 2000 + i * 120, 4); tone(d, 'triangle', chordTone(1, i % 2 ? 2 : 0), 0, t + o, 0.06, 0.11); });
      noise(d, t + 0.1, 0.5, 0.04, 1200, 3, 'bandpass', 0.5);
      const ch = chordNow(); ch.forEach((n, i) => { tone(d, 'triangle', mtof(n + 12), 0, t + 0.82 + i * 0.06, 1.1, 0.12); tone(d, 'sine', mtof(n), 0, t + 0.82, 1.3, 0.06, 0.05); });
      tone(d, 'sine', mtof(ch[0] + 36), 0, t + 1.1, 1.2, 0.06);
      break;
    }
    case 'quest': [3, 5, 6, 8].forEach((k, i) => { const f = scaleTone(k); tone(d, 'triangle', f, f, t + i * 0.07, 0.3, 0.1); tone(d, 'sine', f * 2, f * 2, t + i * 0.07, 0.2, 0.04); }); noise(d, t + 0.2, 0.5, 0.025, 7000, 0.7, 'highpass'); break;
    // a level-up: the chord climbs two octaves and holds
    case 'level': {
      const ch = chordNow(), run = [ch[0], ch[1], ch[2], ch[3], ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[0] + 24];
      run.forEach((n, i) => { tone(d, 'triangle', mtof(n + 12), 0, t + i * 0.085, 0.5, 0.13); tone(d, 'sine', mtof(n), 0, t + i * 0.085, 0.6, 0.07); });
      ch.forEach(n => tone(d, 'sine', mtof(n + 12), 0, t + 0.72, 1.6, 0.06, 0.05));
      noise(d, t + 0.68, 0.9, 0.05, 6000, 0.6, 'highpass');
      break;
    }
    // ---- weather, rails and water
    case 'thunder': noise(d, t, 0.22, 0.12, 1100, 0.6, 'bandpass'); noise(d, t + 0.06, 2.4, 0.26, 130, 0.5, 'lowpass', 0.07); tone(d, 'sine', 58, 30, t + 0.05, 1.7, 0.2, 0.03); noise(d, t + 0.9, 1.6, 0.1, 90, 0.6, 'lowpass', 0.3); break;
    case 'rainstart': noise(d, t, 1.6, 0.05, 5200, 0.5, 'highpass', 0.7); [0.1, 0.3, 0.42, 0.7].forEach(o => noise(d, t + o, 0.02, 0.05, 2400 + Math.random() * 1500, 4)); break;
    case 'wx': tone(d, 'sine', chordTone(2, 0), chordTone(2, 0) * 0.99, t, 0.9, 0.05, 0.3); noise(d, t, 1.1, 0.02, 900, 0.5, 'bandpass', 0.5); break;
    case 'rainbow': [2, 4, 5, 7, 9, 11].forEach((k, i) => { const f = scaleTone(k) * 2; tone(d, 'sine', f, f, t + i * 0.09, 0.6, 0.06); tone(d, 'triangle', f / 2, f / 2, t + i * 0.09, 0.3, 0.03); }); noise(d, t + 0.4, 0.9, 0.025, 7500, 0.7, 'highpass'); break;
    case 'siren': [0, 1].forEach(k => { tone(d, 'square', 660, 660, t + k, 0.5, 0.03, 0.02, 1700); tone(d, 'square', 880, 880, t + k + 0.5, 0.5, 0.03, 0.02, 1900); }); break;
    case 'trainhorn': [[0, 0.75], [0.95, 0.4]].forEach(([o, len]) => { tone(d, 'sawtooth', 311, 309, t + o, len, 0.06, 0.05, 1300); tone(d, 'sawtooth', 370, 368, t + o, len, 0.05, 0.05, 1300); tone(d, 'sawtooth', 466, 463, t + o, len, 0.03, 0.05, 1500); }); [1.6, 1.95, 2.25, 2.5].forEach(o => noise(d, t + o, 0.16, 0.05, 700, 0.8, 'bandpass')); break;
    case 'shiphorn': tone(d, 'sawtooth', 110, 108, t, 1.7, 0.1, 0.18, 520); tone(d, 'sawtooth', 165, 163, t, 1.7, 0.055, 0.18, 640); tone(d, 'sine', 55, 54, t, 1.7, 0.08, 0.2); break;
    case 'bridgebell': [0, 0.3, 0.6, 0.9, 1.2, 1.5].forEach(o => { tone(d, 'sine', 1320, 1320, t + o, 0.26, 0.05); tone(d, 'sine', 1985, 1985, t + o, 0.16, 0.025); noise(d, t + o, 0.012, 0.03, 4200, 3); }); break;
    // ---- the office: the telephone, the keys, the link's chirrup, a knock at a door, a car door, a door opening, a deal done
    case 'ring': for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) { const tt = t + k * 0.36 + i * 0.034; tone(d, 'sine', i % 2 ? 1480 : 1240, 0, tt, 0.05, 0.045); tone(d, 'triangle', i % 2 ? 2960 : 2480, 0, tt, 0.03, 0.012); } break;
    case 'keys': for (let i = 0; i < 5; i++) noise(d, t + i * 0.055 + Math.random() * 0.02, 0.018, 0.07, 2600 + Math.random() * 1400, 3); tone(d, 'sine', 1900, 0, t + 0.34, 0.09, 0.035); break;
    case 'edi': [0, 1, 2, 3, 4].forEach(i => tone(d, 'square', 900 + ((i * 7) % 5) * 260, 0, t + i * 0.045, 0.04, 0.02, 0.003, 3000)); tone(d, 'sine', chordTone(3, 1), 0, t + 0.26, 0.25, 0.05); break;
    case 'knock': [0, 0.13, 0.26].forEach(o => { tone(d, 'sine', 210, 120, t + o, 0.07, 0.2); noise(d, t + o, 0.03, 0.1, 900, 1.5); }); break;
    case 'cardoor': tone(d, 'sine', 150, 70, t, 0.12, 0.22); noise(d, t, 0.05, 0.12, 500, 0.9, 'lowpass'); break;
    case 'lead': tone(d, 'sine', chordTone(3, 2), 0, t, 0.5, 0.11); tone(d, 'sine', chordTone(3, 0), 0, t + 0.22, 0.7, 0.11); tone(d, 'triangle', chordTone(4, 0), 0, t + 0.22, 0.2, 0.03); break;
    case 'deal': noise(d, t, 0.05, 0.1, 3000, 2); tone(d, 'triangle', 2100, 0, t + 0.02, 0.35, 0.08); tone(d, 'sine', 3150, 0, t + 0.02, 0.2, 0.03); chordNow().forEach((n, i) => tone(d, 'triangle', mtof(n + 12), 0, t + 0.18 + i * 0.07, 0.45, 0.09)); break;
    case 'xingbell': for (let i = 0; i < 8; i++) { const f = i % 2 ? 1245 : 1568; tone(d, 'sine', f, f, t + i * 0.21, 0.19, 0.05); tone(d, 'triangle', f * 2, f * 2, t + i * 0.21, 0.08, 0.02); } break;
    case 'service': [0, 0.07, 0.14, 0.21, 0.28].forEach(o => noise(d, t + o, 0.025, 0.07, 3200, 5)); tone(d, 'triangle', 1400, 1900, t + 0.4, 0.12, 0.06); tone(d, 'sine', chordTone(2, 2), 0, t + 0.5, 0.3, 0.06); break;
    case 'breakdown': [0, 0.16, 0.36, 0.62].forEach((o, i) => tone(d, 'sawtooth', 120 - i * 18, 70 - i * 12, t + o, 0.14, 0.07, 0.01, 600)); noise(d, t + 0.75, 0.8, 0.07, 2600, 0.5, 'highpass'); tone(d, 'sine', 300, 120, t + 0.75, 0.5, 0.04); break;
    case 'town': {
      tone(d, 'sawtooth', 196, 194, t, 0.7, 0.07, 0.05, 1000); tone(d, 'sawtooth', 247, 245, t, 0.7, 0.06, 0.05, 1000);
      const ch = chordNow(); [ch[0], ch[2], ch[0] + 12, ch[2] + 12, ch[0] + 24].forEach((n, i) => tone(d, 'triangle', mtof(n + 12), 0, t + 0.8 + i * 0.1, 0.7, 0.12));
      noise(d, t + 1.2, 0.9, 0.04, 6000, 0.6, 'highpass');
      break;
    }
  }
};

// ------------------------------------------------- generative music
let melIdx = 4, motif = null, motifAge = 0;
function newMotif() {
  // a little phrase of steps along the scale, with gaps; it is hummed twice, then answered
  motif = []; let k = 3 + ((Math.random() * 4) | 0);
  for (let i = 0; i < 16; i++) { if (i % 4 === 0 || Math.random() < 0.42) { k = Math.max(0, Math.min(SCALE.length - 1, k + [-2, -1, -1, 1, 1, 2, 3][(Math.random() * 7) | 0])); motif.push(k); } else motif.push(-1); }
  motifAge = 0;
}
AUDIO.tick = function (night) {
  if (!AUDIO.started || AUDIO.ctx.state !== 'running') return;
  const c = AUDIO.ctx, beat = BEAT, rich = AUDIO.rich, M = AUDIO.mix, A = AUDIO.amb;
  if (AUDIO.nextBeat < c.currentTime - 1) AUDIO.nextBeat = c.currentTime + 0.05;       // after a pause, don't play catch-up
  while (AUDIO.nextBeat < c.currentTime + 0.25) {
    const t = AUDIO.nextBeat, s = AUDIO.step, b = s % 16;
    if (AUDIO.vol.music > 0.001) {
      const ch = CHORDS[Math.floor(s / 16) % 4], mu = AUDIO.music, soft = night ? 0.7 : 1;
      if (b === 0) { ch.forEach(n => { const g = tone(mu, 'sine', mtof(n), 0, t, beat * 16, 0.022, 0.5); g.connect(AUDIO.verb); }); if (rich >= 4) [ch[2] + 24, ch[0] + 24].forEach((n, i) => tone(mu, 'sine', mtof(n), 0, t + i * 0.07, beat * 5, 0.018).connect(AUDIO.verb)); }
      // the bass walks: root, fifth, root an octave up, a step back down
      const bass = { 0: ch[0] - 12, 3: ch[2] - 12, 4: ch[0], 8: ch[0] - 12, 11: ch[1] - 12, 12: ch[2] - 12, 14: ch[2] - 14 }[b];
      if (bass != null && (!night || b % 8 === 0 || b === 12)) tone(mu, 'triangle', mtof(bass), 0, t, beat * (b % 8 === 0 ? 2.4 : 1.2), 0.1 * soft, 0.008, 520);
      // off-beat plucks, like a ukulele keeping time
      if (rich >= 1 && !night && b % 4 === 2) { tone(mu, 'triangle', mtof(ch[1] + 12), 0, t, beat * 0.8, 0.028, 0.003, 2200); tone(mu, 'triangle', mtof(ch[2] + 12), 0, t + 0.012, beat * 0.8, 0.028, 0.003, 2200); if (rich >= 3) tone(mu, 'triangle', mtof(ch[3] + 12), 0, t + 0.024, beat * 0.8, 0.022, 0.003, 2200); }
      // a shaker and a soft kick once the place is busy
      if (rich >= 2) { if (s % 2 === 1) noise(mu, t, 0.045, night ? 0.008 : 0.016, 7000, 0.8, 'highpass'); if (b % 8 === 0) tone(mu, 'sine', 92, 46, t, 0.18, 0.1 * soft); }
      if (rich >= 3 && !night && b % 8 === 4) { noise(mu, t, 0.03, 0.05, 1900, 3); tone(mu, 'triangle', 330, 300, t, 0.04, 0.03); }
      // the marimba hums its phrase
      if (!motif || (b === 0 && Math.floor(s / 16) % 4 === 0 && ++motifAge > 2 && Math.random() < 0.6)) newMotif();
      const bar = Math.floor(s / 16) % 4; let k = motif[b];
      if (k >= 0 && (!night || b % 4 === 0)) {
        if (bar === 3 && b >= 8) k = Math.max(0, k - 1 - (b >= 12 ? 1 : 0));               // the answer falls away at the end
        let n = SCALE[k];
        if (b === 0) { const ct = ch.map(x => x + 12).concat(ch.map(x => x + 24)); n = ct.reduce((a, q) => Math.abs(q - n) < Math.abs(a - n) ? q : a); }
        if (night) n -= 12;
        const f = mtof(n), g = tone(mu, 'sine', f, f, t, beat * 2.2, 0.075 * soft, 0.004); g.connect(AUDIO.verb);
        tone(mu, 'sine', f * 4, f * 4, t, 0.09, 0.012 * soft); tone(mu, 'triangle', f, f, t, beat * 0.9, 0.02 * soft, 0.003, 2600);
        if (rich >= 4 && b % 8 === 0) tone(mu, 'sine', f * 2, f * 2, t + beat, beat * 2, 0.02).connect(AUDIO.verb);
      }
    }
    // ---- ambience: you hear what you are looking at
    if (AUDIO.vol.amb > 0.001) {
      if (M.ware > 0.05) {
        if (b === 0) noise(A, t, beat * 16.5, 0.012 * M.ware, 180, 0.5, 'lowpass', 0.5);                                          // the hum of the building
        for (let k = 0; k < Math.min(4, Math.round(M.steps * 4)); k++) noise(A, t + k * beat / 4 + Math.random() * 0.03, 0.03, 0.05 * M.ware, 420 + Math.random() * 120, 1.2, 'lowpass');
        if (M.carts > 0.05 && s % 2 === 0) { noise(A, t, beat * 1.9, 0.02 * M.carts * M.ware, 240, 1.1, 'bandpass', 0.5); if (Math.random() < 0.25) tone(A, 'sine', 2100 + Math.random() * 300, 2500, t + Math.random() * 0.2, 0.05, 0.012 * M.ware); }
      }
      if (M.city > 0.05) {
        if (b % 8 === 0) noise(A, t, beat * 8.6, 0.03 * M.city, 300, 0.4, 'lowpass', 0.5);                                        // traffic in the distance
        if (Math.random() < 0.02 * M.city) { tone(A, 'square', 415, 415, t, 0.13, 0.016, 0.01, 1500); tone(A, 'square', 523, 523, t, 0.13, 0.016, 0.01, 1500); }
        if (Math.random() < 0.012 * M.city) [0, 0.13].forEach(o => tone(A, 'sine', 2350, 2350, t + o, 0.18, 0.02));
      }
      if (M.farm > 0.05) {
        if (s % 2 === 0 && Math.floor(s / 32) % 3 === 0) tone(A, 'sawtooth', 58, 50, t, 0.16, 0.05 * M.farm, 0.01, 300);         // a tractor, somewhere
        if (Math.random() < 0.05 * M.farm) [0, 0.09].forEach(o => tone(A, 'square', 620, 380, t + o, 0.05, 0.035, 0.003, 1800));
        if (Math.random() < 0.012 * M.farm) tone(A, 'sawtooth', 150, 118, t, 0.7, 0.05, 0.08, 600);
      }
      if (M.sea > 0.05) {
        if (b === 0 || b === 9) noise(A, t, beat * 8, 0.05 * M.sea, 700, 0.3, 'lowpass', 0.45);
        if (Math.random() < 0.03 * M.sea) [0, 0.2, 0.36].forEach(o => tone(A, 'sine', 1900, 1300, t + o, 0.16, 0.03, 0.03));
      }
      if (M.hills > 0.05 && b % 8 === 0) noise(A, t, beat * 9, 0.03 * M.hills, 480 + Math.random() * 300, 1.4, 'bandpass', 0.5);
      if (M.rain > 0.05) {
        if (b % 4 === 0) noise(A, t, beat * 4.6, 0.055 * M.rain, 5400, 0.4, 'highpass', 0.35);                                    // rain on the roofs
        if (b % 8 === 0) noise(A, t, beat * 8.6, 0.03 * M.rain, 1500, 0.5, 'bandpass', 0.5);
        if (Math.random() < 0.6 * M.rain) noise(A, t + Math.random() * 0.2, 0.018, 0.03 * M.rain, 2200 + Math.random() * 2600, 5);
      }
      const out = (1 - M.ware * 0.8) * (1 - Math.min(1, (M.rain || 0) * 1.6));
      if (!night && Math.random() < 0.05 * out) { const f = 2400 + Math.random() * 1600; for (let k = 0; k < 2 + (Math.random() * 3 | 0); k++) tone(A, 'sine', f, f * (1.3 + Math.random() * 0.4), t + k * 0.09, 0.07, 0.026); }
      if (night && s % 2 === 0 && out > 0.3) for (let k = 0; k < 3; k++) tone(A, 'sine', 4200, 4300, t + k * 0.035, 0.025, 0.007 * out);
    }
    AUDIO.nextBeat += beat; AUDIO.step++;
  }
};
;(window.__stage = window.__stage || []).push('audio.js loaded');
