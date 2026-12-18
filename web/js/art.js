// Minifolk Market Run — procedural art. Everything is drawn in code into sprite canvases with the same
// "papercraft sticker" finish as Minifolk Meadows: warm ink outlines, a cream cut-paper edge, paper grain.
'use strict';

const ART = { S: 2, spr: {}, icons: {}, iconURL: {} };
const TAU = Math.PI * 2;
const INK = '#3d2a1f';

// ---------------------------------------------------------------- utils
function newCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
function hexRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbHex(r, g, b) { const c = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'); return '#' + c(r) + c(g) + c(b); }
// f > 0 lightens toward white, f < 0 darkens toward a warm black
function shade(hex, f) {
  const [r, g, b] = hexRgb(hex);
  if (f >= 0) return rgbHex(r + (255 - r) * f, g + (255 - g) * f, b + (255 - b) * f);
  const k = 1 + f; return rgbHex(r * k + 12 * -f, g * k + 7 * -f, b * k + 10 * -f);
}
function mix(a, b, t) { const A = hexRgb(a), B = hexRgb(b); return rgbHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }
function rgba(hex, a) { const [r, g, b] = hexRgb(hex); return `rgba(${r},${g},${b},${a})`; }
function mulberry(seed) { let a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash2(x, y, s) { let h = (x * 374761393 + y * 668265263 + (s | 0) * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
let GRAIN = null;
function grainPattern(g) {
  if (!GRAIN) {
    GRAIN = newCanvas(128, 128); const x = GRAIN.getContext('2d'), id = x.createImageData(128, 128), r = mulberry(99);
    for (let i = 0; i < id.data.length; i += 4) { const v = 128 + (r() - 0.5) * 140; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
    x.putImageData(id, 0, 0);
  }
  return g.createPattern(GRAIN, 'repeat');
}
// Turn a drawn canvas into a sticker: a dark hairline and a cream paper edge behind it.
function stickerize(c, edgePx, col = '#fbf3df') {
  const o = newCanvas(c.width, c.height), g = o.getContext('2d');
  const sil = (r, colr, alpha) => {
    const t = newCanvas(c.width, c.height), tg = t.getContext('2d'), n = 12;
    for (let i = 0; i < n; i++) { const a = i / n * TAU; tg.drawImage(c, Math.cos(a) * r, Math.sin(a) * r); }
    tg.globalCompositeOperation = 'source-in'; tg.fillStyle = colr; tg.fillRect(0, 0, t.width, t.height);
    g.globalAlpha = alpha; g.drawImage(t, 0, 0); g.globalAlpha = 1; t.width = t.height = 0;
  };
  sil(edgePx + Math.max(1, edgePx * 0.45), INK, 0.5);
  sil(edgePx, col, 1);
  g.drawImage(c, 0, 0);
  return o;
}
// Build a sprite. w, h, ax, ay are world units; draw(g) works in world units with the origin at the anchor.
function makeSprite(w, h, ax, ay, draw, opt = {}) {
  const S = opt.S || ART.S, pad = opt.sticker === false ? 1 : 4;
  const c = newCanvas((w + pad * 2) * S, (h + pad * 2) * S), g = c.getContext('2d');
  g.scale(S, S); g.translate(ax + pad, ay + pad); g.lineJoin = 'round'; g.lineCap = 'round';
  draw(g);
  if (opt.grain !== false) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = 0.08; g.fillStyle = grainPattern(g); g.fillRect(0, 0, c.width, c.height);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  const out = opt.sticker === false ? c : stickerize(c, (opt.edge || 1.5) * S);
  if (out !== c) c.width = c.height = 0;
  return { c: out, w: w + pad * 2, h: h + pad * 2, ax: ax + pad, ay: ay + pad };
}
function drawSprite(ctx, s, x, y, scale = 1) { ctx.drawImage(s.c, x - s.ax * scale, y - s.ay * scale, s.w * scale, s.h * scale); }
const SP = (key, make) => ART.spr[key] || (ART.spr[key] = make());

// ---------------------------------------------------------------- drawing primitives
function rrect(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }
function fs(g, col, lw = 1.3) { g.fillStyle = col; g.fill(); if (lw > 0) { g.strokeStyle = INK; g.lineWidth = lw; g.stroke(); } }
function box(g, x, y, w, h, col, r = 1.5, lw = 1.3) { rrect(g, x, y, w, h, r); fs(g, col, lw); }
function poly(g, pts) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); }
function line(g, x0, y0, x1, y1, col, w) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
function inkLine(g, x0, y0, x1, y1, col, w) { line(g, x0, y0, x1, y1, INK, w + 1.6); line(g, x0, y0, x1, y1, col, w); }
function circ(g, x, y, r, col, lw = 1.3) { g.beginPath(); g.arc(x, y, r, 0, TAU); fs(g, col, lw); }
function vgrad(g, y0, y1, c0, c1) { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, c0); gr.addColorStop(1, c1); return gr; }
// a shaded round thing with an ink edge
function ball(g, x, y, rx, ry, col, lw = 1.3) {
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU);
  const gr = g.createRadialGradient(x - rx * 0.35, y - ry * 0.4, Math.min(rx, ry) * 0.1, x, y, Math.max(rx, ry) * 1.05);
  gr.addColorStop(0, shade(col, 0.34)); gr.addColorStop(0.5, col); gr.addColorStop(1, shade(col, -0.3));
  g.fillStyle = gr; g.fill(); if (lw > 0) { g.strokeStyle = INK; g.lineWidth = lw; g.stroke(); }
}
function shine(g, x, y, r) { g.save(); g.translate(x, y); g.rotate(-0.6); g.beginPath(); g.ellipse(0, 0, r, r * 0.5, 0, 0, TAU); g.fillStyle = 'rgba(255,255,255,.62)'; g.fill(); g.restore(); }
function leaf(g, x, y, ang, len, wid, col) { g.save(); g.translate(x, y); g.rotate(ang); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -wid, len, 0); g.quadraticCurveTo(len * 0.5, wid, 0, 0); fs(g, col, 1.1); g.restore(); }

// ---------------------------------------------------------------- produce icons (32 x 32, centre 16,16)
const GREEN = '#5aa335', DKGREEN = '#3f7f25', STEM = '#7a5230';
const ICON = {
  apple(g) { ball(g, 16, 18, 10.5, 10, '#d8463a'); inkLine(g, 16, 10, 18, 4.5, STEM, 1.6); leaf(g, 18, 7, -0.3, 8, 3.2, GREEN); shine(g, 11.5, 13.5, 3); },
  carrot(g) { leaf(g, 20, 10, -1.2, 9, 2.6, GREEN); leaf(g, 21, 10, -0.6, 9, 2.6, DKGREEN); leaf(g, 20, 10, -1.9, 8, 2.4, GREEN); poly(g, [23.5, 11.5, 18, 8.5, 5, 27, 8, 28]); g.lineJoin = 'round'; fs(g, '#f08a2a'); line(g, 16, 15, 19, 16.5, '#c86a1a', 1); line(g, 12, 19.5, 15, 21, '#c86a1a', 1); shine(g, 17, 13, 2); },
  lettuce(g) { ball(g, 16, 18, 11.5, 10, '#6aaa3a'); ball(g, 10.5, 17, 6, 7, '#8cc84a', 1.1); ball(g, 21.5, 17, 6, 7, '#8cc84a', 1.1); ball(g, 16, 19.5, 7, 7, '#a8dc64', 1.1); g.beginPath(); g.moveTo(16, 14); g.quadraticCurveTo(14.5, 20, 16, 25.5); g.strokeStyle = '#e8f6c8'; g.lineWidth = 1.2; g.stroke(); },
  tomato(g) { ball(g, 16, 18, 11, 10, '#e8392e'); for (let i = 0; i < 5; i++) leaf(g, 16, 9.5, i / 5 * TAU + 0.3, 6, 1.8, DKGREEN); shine(g, 11, 14, 3); },
  potato(g) { g.save(); g.translate(16, 17); g.rotate(-0.35); ball(g, 0, 0, 12, 8.5, '#c09a5a'); g.restore(); for (const [x, y] of [[12, 15], [18, 19], [21, 14], [14, 21]]) circ(g, x, y, 0.9, '#8a6a3a', 0); shine(g, 11, 12.5, 2.4); },
  orange(g) { ball(g, 16, 17.5, 11, 10.5, '#f5a020'); leaf(g, 16.5, 7.5, -0.2, 8, 3, GREEN); circ(g, 16, 8.2, 1.3, '#6a8a2a', 0.8); for (const [x, y] of [[19, 20], [13, 22], [21, 15]]) circ(g, x, y, 0.6, '#d8861a', 0); shine(g, 11, 13, 3); },
  strawberry(g) { g.beginPath(); g.moveTo(16, 28); g.bezierCurveTo(4, 20, 5, 8.5, 16, 10); g.bezierCurveTo(27, 8.5, 28, 20, 16, 28); fs(g, '#e83a50'); for (const [x, y] of [[12, 15], [17, 14.5], [21, 16], [14, 19.5], [19, 20], [16, 24]]) { g.beginPath(); g.ellipse(x, y, 0.7, 1.1, 0, 0, TAU); g.fillStyle = '#ffe9a0'; g.fill(); } for (let i = 0; i < 5; i++) leaf(g, 16, 9.5, -Math.PI + i / 4 * Math.PI, 6.5, 2, GREEN); shine(g, 10.5, 14, 2.2); },
  onion(g) { g.beginPath(); g.moveTo(16, 5); g.bezierCurveTo(17, 11, 28, 13, 27, 20); g.bezierCurveTo(26, 27, 6, 27, 5, 20); g.bezierCurveTo(4, 13, 15, 11, 16, 5); fs(g, '#b0588a'); g.beginPath(); g.moveTo(16, 9); g.quadraticCurveTo(10, 16, 13, 25); g.moveTo(16, 9); g.quadraticCurveTo(22, 16, 19, 25); g.strokeStyle = '#8a3a6a'; g.lineWidth = 1; g.stroke(); line(g, 14, 26, 13, 28.5, INK, 1); line(g, 18, 26, 19, 28.5, INK, 1); line(g, 16, 26, 16, 29, INK, 1); shine(g, 10, 16, 2.4); },
  corn(g) { leaf(g, 9, 27, -1.15, 20, 5.5, '#6aaa3a'); g.save(); g.translate(17, 15); g.rotate(0.38); ball(g, 0, 0, 6.5, 12, '#f2d03a'); g.strokeStyle = 'rgba(160,110,10,.55)'; g.lineWidth = 0.8; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 2.2, -10); g.lineTo(i * 2.2, 10); g.stroke(); } for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(-6, i * 2.4); g.lineTo(6, i * 2.4); g.stroke(); } g.restore(); leaf(g, 12, 29, -1.5, 16, 5, '#8cc84a'); },
  banana(g) { const b = (dy, col) => { g.beginPath(); g.moveTo(5, 10 + dy); g.quadraticCurveTo(11, 27 + dy, 27, 17 + dy); g.quadraticCurveTo(28.5, 15 + dy, 26, 14.5 + dy); g.quadraticCurveTo(14, 20 + dy, 9, 9 + dy); g.closePath(); fs(g, col); }; b(3, '#e8c63a'); b(-1, '#f6dc4a'); box(g, 4, 6.5, 4.5, 3.5, '#8a6a2a', 1, 1.1); },
  pepper(g) { g.beginPath(); g.moveTo(16, 9); g.bezierCurveTo(24, 6, 29, 12, 26, 20); g.bezierCurveTo(24, 28, 19, 28, 16, 26); g.bezierCurveTo(13, 28, 8, 28, 6, 20); g.bezierCurveTo(3, 12, 8, 6, 16, 9); fs(g, '#e85a2a'); g.beginPath(); g.moveTo(16, 10); g.quadraticCurveTo(15, 18, 16, 25); g.strokeStyle = '#b83a1a'; g.lineWidth = 1; g.stroke(); inkLine(g, 16, 9.5, 17.5, 4.5, DKGREEN, 2.2); shine(g, 10.5, 13.5, 2.6); },
  grape(g) { inkLine(g, 16, 9, 17, 4, STEM, 1.4); leaf(g, 17, 7, 0.1, 9, 3.6, GREEN); for (const [x, y] of [[11, 12], [17, 11.5], [22, 13], [14, 16.5], [19.5, 17], [11.5, 19], [16.5, 21.5], [14, 25.5]]) { ball(g, x, y, 3.7, 3.7, '#7a4ab0', 1.1); circ(g, x - 1.1, y - 1.2, 0.8, 'rgba(255,255,255,.6)', 0); } },
  broccoli(g) { box(g, 13, 17, 6, 11, '#b8d878', 2); for (const [x, y, r] of [[10, 13, 5.5], [22, 13, 5.5], [16, 9.5, 6.5], [16, 15, 5.5]]) ball(g, x, y, r, r, '#3f8a3a', 1.2); for (const [x, y] of [[13, 9], [19, 8], [10, 13], [22, 12], [16, 14]]) circ(g, x, y, 1, '#5aaa4a', 0); },
  lemon(g) { g.save(); g.translate(16, 17); g.rotate(-0.4); g.beginPath(); g.moveTo(-13, 0); g.bezierCurveTo(-9, -11, 9, -11, 13, 0); g.bezierCurveTo(9, 11, -9, 11, -13, 0); fs(g, '#f4e04a'); g.restore(); leaf(g, 22, 9, -0.5, 7, 2.8, GREEN); shine(g, 12, 13.5, 2.8); },
  watermelon(g) { ball(g, 16, 17, 12.5, 10.5, '#3f9a4a'); g.save(); g.beginPath(); g.ellipse(16, 17, 12, 10, 0, 0, TAU); g.clip(); g.strokeStyle = '#1f6a2a'; g.lineWidth = 2.2; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(16 + i * 5.5, 6); g.quadraticCurveTo(16 + i * 8, 17, 16 + i * 5.5, 28); g.stroke(); } g.restore(); shine(g, 10, 12.5, 2.8); },
  mushroom(g) { box(g, 12, 15, 8, 12.5, '#f4ead4', 3.5); g.beginPath(); g.moveTo(4, 17); g.bezierCurveTo(4, 3, 28, 3, 28, 17); g.quadraticCurveTo(16, 20, 4, 17); fs(g, '#d8a878'); circ(g, 11, 11, 1.8, '#f4dcc0', 0); circ(g, 19, 8.5, 2.2, '#f4dcc0', 0); circ(g, 22.5, 14, 1.4, '#f4dcc0', 0); },
  blueberry(g) { for (const [x, y, r] of [[11, 19, 7], [21, 19.5, 6.5], [16.5, 11.5, 7]]) { ball(g, x, y, r, r, '#4a5ac8'); g.beginPath(); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.moveTo(x, y - r * 0.15); g.lineTo(x + Math.cos(a) * 2, y - r * 0.15 + Math.sin(a) * 2); } g.strokeStyle = '#2a3488'; g.lineWidth = 1; g.stroke(); } },
  avocado(g) { g.beginPath(); g.moveTo(16, 4.5); g.bezierCurveTo(21, 5, 27, 15, 26, 21); g.bezierCurveTo(25, 29, 7, 29, 6, 21); g.bezierCurveTo(5, 15, 11, 5, 16, 4.5); fs(g, '#4a6a2a'); g.beginPath(); g.moveTo(16, 7.5); g.bezierCurveTo(20, 8, 24, 16, 23.2, 20.5); g.bezierCurveTo(22.4, 26.4, 9.6, 26.4, 8.8, 20.5); g.bezierCurveTo(8, 16, 12, 8, 16, 7.5); g.fillStyle = '#d8e08a'; g.fill(); ball(g, 16, 19.5, 4.6, 4.8, '#8a5a30', 1.1); },
  pineapple(g) { for (let i = -2; i <= 2; i++) leaf(g, 16, 12, -Math.PI / 2 + i * 0.42, 10.5 - Math.abs(i) * 1.2, 2.4, i % 2 ? DKGREEN : GREEN); ball(g, 16, 20, 8.5, 9.5, '#e8b83a'); g.save(); g.beginPath(); g.ellipse(16, 20, 8, 9, 0, 0, TAU); g.clip(); g.strokeStyle = 'rgba(140,90,10,.7)'; g.lineWidth = 0.9; for (let i = -6; i <= 6; i++) { g.beginPath(); g.moveTo(6 + i * 4, 10); g.lineTo(16 + i * 4, 30); g.moveTo(26 + i * 4, 10); g.lineTo(16 + i * 4, 30); g.stroke(); } g.restore(); },
  peach(g) { ball(g, 16, 18, 11, 10, '#f5a070'); g.beginPath(); g.ellipse(20, 20, 5, 6, 0, 0, TAU); g.fillStyle = 'rgba(232,90,80,.35)'; g.fill(); g.beginPath(); g.moveTo(16, 8.5); g.quadraticCurveTo(12.5, 16, 15, 25); g.strokeStyle = '#c8683a'; g.lineWidth = 1.1; g.stroke(); leaf(g, 16.5, 8, -0.4, 8.5, 3, GREEN); shine(g, 10.5, 14, 2.6); },

  // ---- things that are not produce
  coin(g) { circ(g, 16, 16, 12, '#e8aa2a'); circ(g, 16, 16, 9, '#f8d048', 1); g.font = '900 13px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#a8741a'; g.fillText('M', 16, 16.8); shine(g, 10.5, 10.5, 2.6); },
  gear(g) { g.save(); g.translate(16, 16); g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.lineTo(Math.cos(a - 0.2) * 12.5, Math.sin(a - 0.2) * 12.5); g.lineTo(Math.cos(a + 0.2) * 12.5, Math.sin(a + 0.2) * 12.5); g.lineTo(Math.cos(a + 0.39) * 9, Math.sin(a + 0.39) * 9); g.lineTo(Math.cos(a + 0.39 + 0.39) * 9, Math.sin(a + 0.78) * 9); } g.closePath(); fs(g, '#8a8f98'); circ(g, 0, 0, 4, '#fbf3df'); g.restore(); },
  crate(g) { box(g, 4, 9, 24, 19, '#c89a5a', 2); poly(g, [4, 9, 9, 5, 27, 5, 28, 9]); fs(g, '#e0b878'); line(g, 16, 5.5, 16, 14, '#fbf3df', 3); box(g, 9, 16, 14, 8, '#fbf3df', 1.2, 1); line(g, 11.5, 19, 20.5, 19, INK, 0.9); line(g, 11.5, 21.5, 17.5, 21.5, INK, 0.9); },
  rack(g) { for (const y of [10, 18, 26]) { box(g, 3, y, 26, 2.6, '#e8843a', 0.8, 1); } inkLine(g, 5, 4, 5, 29, '#4f7fb8', 2.4); inkLine(g, 27, 4, 27, 29, '#4f7fb8', 2.4); for (const [x, y] of [[9, 4], [17, 4], [9, 12], [17, 12], [13, 20]]) box(g, x, y, 6.5, 5.6, '#c89a5a', 0.8, 1); },
  barn(g) { poly(g, [4, 28, 4, 15, 9, 8, 23, 8, 28, 15, 28, 28]); fs(g, '#c8483a'); poly(g, [2.5, 15.5, 8.5, 6.5, 23.5, 6.5, 29.5, 15.5, 27, 15.5, 22.5, 9, 9.5, 9, 5, 15.5]); fs(g, '#7a4a3a', 1.1); box(g, 11.5, 17, 9, 11, '#fbf3df', 0.6, 1.1); line(g, 11.5, 17, 20.5, 28, '#c8483a', 1.2); line(g, 20.5, 17, 11.5, 28, '#c8483a', 1.2); box(g, 14, 10.5, 4, 3.6, '#5a3a2a', 0.6, 0.9); },
  truck(g) { box(g, 3, 9, 17, 14, '#f2c23a', 1.6); box(g, 20, 13, 9, 10, '#5aa335', 2); box(g, 22.5, 14.5, 5, 4, '#bfe4f4', 1, 0.9); circ(g, 9, 24.5, 3.3, '#4a4038'); circ(g, 23, 24.5, 3.3, '#4a4038'); circ(g, 9, 24.5, 1.1, '#cfcfcf', 0); circ(g, 23, 24.5, 1.1, '#cfcfcf', 0); line(g, 5, 14, 18, 14, '#5aa335', 1.6); },
  bike(g) { g.strokeStyle = INK; g.lineWidth = 1.6; for (const x of [8, 24]) { g.beginPath(); g.arc(x, 22, 5.2, 0, TAU); g.stroke(); } inkLine(g, 8, 22, 14, 13, '#d8463a', 1.6); inkLine(g, 14, 13, 22, 13, '#d8463a', 1.6); inkLine(g, 22, 13, 24, 22, '#d8463a', 1.6); inkLine(g, 14, 13, 17, 22, '#d8463a', 1.6); inkLine(g, 17, 22, 8, 22, '#d8463a', 1.6); line(g, 21, 10, 25, 10, INK, 1.8); line(g, 12, 11.5, 16.5, 11.5, INK, 2.2); box(g, 3, 9, 8, 6.5, '#c89a5a', 1, 1.1); },
  city(g) { box(g, 4, 12, 8, 17, '#e0a878', 0.8); box(g, 12, 5, 9, 24, '#9ab8d8', 0.8); box(g, 21, 15, 8, 14, '#e8d8a8', 0.8); g.fillStyle = '#fff6c8'; for (const [x, y] of [[6, 15], [6, 20], [14, 8], [17.5, 8], [14, 13], [17.5, 13], [14, 18], [17.5, 18], [23, 18], [23, 23]]) g.fillRect(x, y, 2, 2.6); },
  map(g) { poly(g, [4, 8, 12, 5, 20, 8, 28, 5, 28, 25, 20, 28, 12, 25, 4, 28]); fs(g, '#e8dcae'); line(g, 12, 5.5, 12, 25, 'rgba(61,42,31,.4)', 1); line(g, 20, 8, 20, 27.5, 'rgba(61,42,31,.4)', 1); g.beginPath(); g.moveTo(7, 21); g.quadraticCurveTo(13, 12, 17, 18); g.quadraticCurveTo(21, 23, 25, 11); g.strokeStyle = '#d8463a'; g.lineWidth = 1.6; g.setLineDash([2.4, 2]); g.stroke(); g.setLineDash([]); circ(g, 25, 10.5, 2, '#d8463a', 0.9); },
  warehouse(g) { poly(g, [3, 28, 3, 13, 16, 6, 29, 13, 29, 28]); fs(g, '#e8dcc0'); poly(g, [1.5, 13.5, 16, 5, 30.5, 13.5, 28, 14.5, 16, 8, 4, 14.5]); fs(g, '#5aa335', 1.1); box(g, 7, 18, 8, 10, '#8a9aa8', 0.6, 1.1); for (const y of [20.5, 23, 25.5]) line(g, 7.5, y, 14.5, y, 'rgba(61,42,31,.45)', 0.8); box(g, 18.5, 18, 7, 5, '#bfe4f4', 0.6, 1); },
  star(g) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i / 10 * TAU, r = i % 2 ? 5.4 : 12.5; g.lineTo(16 + Math.cos(a) * r, 17 + Math.sin(a) * r); } g.closePath(); fs(g, '#f8d048'); shine(g, 12, 11.5, 2); },
  heart(g) { g.beginPath(); g.moveTo(16, 27); g.bezierCurveTo(2, 18, 6, 5, 16, 11.5); g.bezierCurveTo(26, 5, 30, 18, 16, 27); fs(g, '#e8463a'); shine(g, 10.5, 12, 2.2); },
  clock(g) { circ(g, 16, 16, 12, '#fbf3df'); circ(g, 16, 16, 12, 'rgba(0,0,0,0)', 2); line(g, 16, 16, 16, 8.5, INK, 2); line(g, 16, 16, 21.5, 18.5, INK, 2); circ(g, 16, 16, 1.4, '#d8463a', 0); },
  warn(g) { poly(g, [16, 4, 29, 27, 3, 27]); g.lineJoin = 'round'; fs(g, '#f8c838', 1.6); line(g, 16, 11.5, 16, 19.5, INK, 2.6); circ(g, 16, 23.2, 1.5, INK, 0); },
  lock(g) { g.beginPath(); g.arc(16, 13, 6, Math.PI, 0); g.strokeStyle = INK; g.lineWidth = 4.2; g.stroke(); g.strokeStyle = '#9aa0a8'; g.lineWidth = 1.8; g.stroke(); box(g, 7, 13, 18, 14, '#e8aa2a', 2.5); circ(g, 16, 19, 2, INK, 0); line(g, 16, 19, 16, 23, INK, 1.8); },
  check(g) { circ(g, 16, 16, 12, '#5aa335'); g.beginPath(); g.moveTo(10, 16.5); g.lineTo(14.5, 21); g.lineTo(22.5, 11.5); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); },
  cup(g) { box(g, 7, 11, 15, 14, '#fbf3df', 3); g.beginPath(); g.arc(23, 17, 4, -1.2, 1.2); g.strokeStyle = INK; g.lineWidth = 3.4; g.stroke(); g.strokeStyle = '#fbf3df'; g.lineWidth = 1.2; g.stroke(); g.beginPath(); g.ellipse(14.5, 12.5, 6, 1.6, 0, 0, TAU); g.fillStyle = '#7a4a2a'; g.fill(); for (const x of [11, 15, 19]) { g.beginPath(); g.moveTo(x, 8); g.quadraticCurveTo(x + 2, 6, x, 4); g.strokeStyle = 'rgba(61,42,31,.5)'; g.lineWidth = 1; g.stroke(); } line(g, 5, 27, 25, 27, INK, 1.8); },
  basket(g) { g.beginPath(); g.arc(16, 15, 9, Math.PI, 0); g.strokeStyle = INK; g.lineWidth = 3.4; g.stroke(); g.strokeStyle = '#b07a42'; g.lineWidth = 1.4; g.stroke(); ball(g, 12, 14, 4, 4, '#d8463a', 1); ball(g, 19, 13.5, 4, 4, '#f5a020', 1); poly(g, [4, 15, 28, 15, 25, 28, 7, 28]); fs(g, '#c89a5a'); for (const x of [10, 16, 22]) line(g, x, 16, x + (16 - x) * 0.15, 27.5, 'rgba(61,42,31,.4)', 1); line(g, 5.5, 20.5, 26.5, 20.5, 'rgba(61,42,31,.4)', 1); },
  fork(g) { inkLine(g, 11, 4, 11, 28, '#cfd4da', 2); for (const x of [8, 11, 14]) line(g, x, 4, x, 11, INK, 1.4); line(g, 8, 11, 14, 11, INK, 1.6); g.beginPath(); g.moveTo(21, 28); g.lineTo(21, 4); g.quadraticCurveTo(26, 8, 24, 17); g.lineTo(21, 17); fs(g, '#cfd4da'); },
  glass(g) { poly(g, [8, 7, 24, 7, 21.5, 28, 10.5, 28]); fs(g, '#f5a020'); poly(g, [8, 7, 24, 7, 23.4, 12, 8.6, 12]); fs(g, '#fbf3df', 1); inkLine(g, 18, 12, 23, 2.5, '#5aa335', 1.4); g.beginPath(); g.arc(9, 8, 4.5, 0, TAU); fs(g, '#f4e04a', 1.1); },
  loaf(g) { g.beginPath(); g.moveTo(4, 24); g.bezierCurveTo(1, 9, 31, 9, 28, 24); g.closePath(); fs(g, '#d89a4a'); for (const x of [11, 16, 21]) { g.beginPath(); g.moveTo(x - 1.5, 14); g.lineTo(x + 1.5, 19.5); g.strokeStyle = '#f4d8a0'; g.lineWidth = 1.8; g.stroke(); } },
  pizza(g) { poly(g, [16, 28, 4, 8, 28, 8]); g.lineJoin = 'round'; fs(g, '#f4c84a'); g.beginPath(); g.moveTo(4, 8); g.quadraticCurveTo(16, 2, 28, 8); g.strokeStyle = INK; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#c8843a'; g.lineWidth = 2.8; g.stroke(); circ(g, 13, 12.5, 2.3, '#d8463a', 0.9); circ(g, 19.5, 15, 2.3, '#d8463a', 0.9); circ(g, 15.5, 20, 1.9, '#d8463a', 0.9); },
  cloche(g) { g.beginPath(); g.arc(16, 22, 11, Math.PI, 0); g.closePath(); fs(g, '#cfd4da'); circ(g, 16, 9.5, 2, '#cfd4da'); box(g, 3, 22, 26, 3, '#9aa0a8', 1.4); shine(g, 11, 15.5, 2.6); },
  bell(g) { g.beginPath(); g.moveTo(5, 24); g.quadraticCurveTo(8, 21, 8, 15); g.bezierCurveTo(8, 5, 24, 5, 24, 15); g.quadraticCurveTo(24, 21, 27, 24); g.closePath(); fs(g, '#f8c838'); circ(g, 16, 26, 2.4, '#b88a1a'); circ(g, 16, 6.2, 1.8, '#b88a1a', 1); shine(g, 12, 11.5, 2.2); },
  cart(g) { g.beginPath(); g.moveTo(3, 7); g.lineTo(7, 7); g.lineTo(11, 21); g.lineTo(25, 21); g.strokeStyle = INK; g.lineWidth = 2; g.stroke(); poly(g, [8, 9.5, 28, 9.5, 25, 18.5, 10.5, 18.5]); fs(g, '#bfe4f4'); for (const x of [13, 18, 23]) line(g, x, 10, x - 0.6, 18, 'rgba(61,42,31,.5)', 0.9); circ(g, 12.5, 25.5, 2.3, '#4a4038'); circ(g, 23.5, 25.5, 2.3, '#4a4038'); },
  key(g) { circ(g, 10.5, 13, 6, '#f8c838'); circ(g, 10.5, 13, 2.2, '#fbf3df', 1); inkLine(g, 15, 16.5, 27, 26, '#f8c838', 2.4); inkLine(g, 22, 22, 24.5, 19.5, '#f8c838', 2); inkLine(g, 25.5, 24.8, 28, 22.5, '#f8c838', 2); },
  cross(g) { box(g, 4, 4, 24, 24, '#fbf3df', 5); g.fillStyle = '#d8463a'; g.fillRect(13, 8, 6, 16); g.fillRect(8, 13, 16, 6); },
  clipboard(g) { box(g, 6, 5, 20, 24, '#b07a42', 2.4); box(g, 8.5, 8, 15, 18.5, '#fbf3df', 1, 1); box(g, 12, 3, 8, 5, '#9aa0a8', 1.4, 1.1); for (const y of [12.5, 16.5, 20.5]) { line(g, 11, y, 13, y, '#5aa335', 1.8); line(g, 15, y, 21, y, 'rgba(61,42,31,.6)', 1.1); } },
  door(g) { box(g, 5, 5, 22, 24, '#8a9aa8', 1.4); for (const y of [9.5, 13.5, 17.5, 21.5, 25.5]) line(g, 6, y, 26, y, 'rgba(61,42,31,.45)', 1); box(g, 4, 3, 24, 4, '#f8c838', 1, 1.1); for (const x of [7, 13, 19, 25]) line(g, x, 3.6, x - 2.4, 6.4, INK, 1.4); },
  boots(g) { g.beginPath(); g.moveTo(9, 5); g.lineTo(17, 5); g.lineTo(17, 17); g.quadraticCurveTo(27, 18, 27, 24); g.lineTo(27, 26); g.lineTo(9, 26); g.closePath(); fs(g, '#8a5a32'); box(g, 8, 25, 20, 3, '#4a3424', 1.2, 1.1); line(g, 10, 9, 16, 9, '#f8c838', 1.4); line(g, 10, 13, 16, 13, '#f8c838', 1.4); },
  scanner(g) { g.save(); g.translate(16, 16); g.rotate(-0.5); box(g, -4, 0, 7, 13, '#5a5a66', 2); box(g, -9, -10, 18, 11, '#4f7fb8', 2.5); box(g, -6.5, -7.5, 13, 5.5, '#bfe4f4', 1, 1); g.restore(); line(g, 23, 7, 29, 4, '#e8463a', 1.4); line(g, 24, 10, 30, 10, '#e8463a', 1.4); },
  book(g) { box(g, 5, 5, 22, 23, '#d8463a', 2); box(g, 8, 5, 19, 20, '#fbf3df', 1, 1); box(g, 5, 5, 4.5, 23, '#a8281e', 1.4, 1.1); ball(g, 18, 14, 4.5, 4.5, '#f5a020', 1); leaf(g, 18, 10, -0.4, 4.5, 1.6, GREEN); },
  brush(g) { inkLine(g, 6, 26, 17, 15, '#b07a42', 3); g.save(); g.translate(21, 11); g.rotate(-Math.PI / 4); box(g, -5, -4.5, 12, 9, '#cfd4da', 1.4); box(g, 6, -4.5, 6.5, 9, '#5aa335', 2.4); g.restore(); },
  ledger(g) { box(g, 4, 4, 24, 24, '#fbf3df', 2.4); g.beginPath(); g.moveTo(8, 22); g.lineTo(13, 16); g.lineTo(17.5, 19); g.lineTo(24, 9.5); g.strokeStyle = '#5aa335'; g.lineWidth = 2.4; g.stroke(); line(g, 8, 24.5, 24, 24.5, 'rgba(61,42,31,.5)', 1.1); circ(g, 24, 9.5, 2, '#5aa335', 1); },
  team(g) { for (const [x, y, c, hc] of [[9.5, 17, '#4f7fb8', '#f5a020'], [22.5, 17, '#d8463a', '#8cc84a'], [16, 19.5, '#5aa335', '#d8463a']]) { ball(g, x, y + 5, 5.2, 6, c, 1.2); ball(g, x, y - 4, 4.4, 4.4, hc, 1.2); } },
  plus(g) { circ(g, 16, 16, 12, '#5aa335'); line(g, 16, 9.5, 16, 22.5, '#fff', 3.4); line(g, 9.5, 16, 22.5, 16, '#fff', 3.4); },
  handtruck(g) { inkLine(g, 9, 4, 13, 26, '#d8463a', 2); inkLine(g, 13, 26, 25, 26, '#d8463a', 2); box(g, 14, 16, 10, 8.5, '#c89a5a', 1, 1.1); box(g, 13.5, 8, 9, 7.5, '#c89a5a', 1, 1.1); circ(g, 12.5, 26.5, 3, '#4a4038'); },
  orders(g) { box(g, 5, 4, 22, 25, '#fbf3df', 2.2); for (const [y, c] of [[9.5, '#d8463a'], [15.5, '#f5a020'], [21.5, '#8cc84a']]) { circ(g, 10.5, y + 1, 2.3, c, 0.9); line(g, 15, y, 23, y, 'rgba(61,42,31,.6)', 1.2); line(g, 15, y + 2.6, 20, y + 2.6, 'rgba(61,42,31,.35)', 1.2); } },
  pin(g) { g.beginPath(); g.moveTo(16, 29); g.bezierCurveTo(5, 16, 6, 4, 16, 4); g.bezierCurveTo(26, 4, 27, 16, 16, 29); fs(g, '#d8463a'); circ(g, 16, 12.5, 3.6, '#fbf3df', 1); },
  pallet(g) { box(g, 3, 23, 26, 2.6, '#b07a42', 0.6, 1.1); for (const x of [4, 14.5, 25]) box(g, x, 25.6, 3, 3, '#8a5a32', 0.4, 1); box(g, 5, 13, 10.5, 10, '#c89a5a', 1, 1.1); box(g, 16.5, 13, 10.5, 10, '#c89a5a', 1, 1.1); box(g, 10.5, 4, 11, 9, '#c89a5a', 1, 1.1); },
  eye(g) { g.beginPath(); g.moveTo(3, 16); g.quadraticCurveTo(16, 3, 29, 16); g.quadraticCurveTo(16, 29, 3, 16); fs(g, '#fbf3df'); circ(g, 16, 16, 5.4, '#4f7fb8'); circ(g, 16, 16, 2.2, INK, 0); },
  snow(g) { g.strokeStyle = '#4f7fb8'; g.lineWidth = 2.2; for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI; g.beginPath(); g.moveTo(16 - Math.cos(a) * 12, 16 - Math.sin(a) * 12); g.lineTo(16 + Math.cos(a) * 12, 16 + Math.sin(a) * 12); g.stroke(); } circ(g, 16, 16, 2.4, '#4f7fb8', 0); },
};
function drawIcon(g, id) { (ICON[id] || ICON.crate)(g); }
function iconSprite(id) { return ART.icons[id] || (ART.icons[id] = makeSprite(32, 32, 0, 0, g => drawIcon(g, id), { S: 3, edge: 1.1 })); }
function iconURL(id) { return ART.iconURL[id] || (ART.iconURL[id] = iconSprite(id).c.toDataURL()); }
function iconImg(id, cls) { return `<img class="ico ${cls || ''}" src="${iconURL(id)}" alt="">`; }

// ---------------------------------------------------------------- buildings (front elevations; origin bottom centre)
const WALLS = ['#f4e4bc', '#e8c8a0', '#d8e4ec', '#f0d0c0', '#e0e8c8', '#f8ecd0', '#d8c8e0', '#e8b890', '#c8dcd0'];
const ROOFS = ['#b0503a', '#7a5a8a', '#4f7f98', '#8a5a32', '#5a8a5a', '#a8483a', '#586878'];
const GLASS = '#bfe4f4', GLASSD = '#8ab8d0';
function win(g, x, y, w, h, lit) { box(g, x, y, w, h, lit ? '#ffeaa0' : GLASS, 0.8, 1.1); line(g, x + w / 2, y + 0.6, x + w / 2, y + h - 0.6, 'rgba(61,42,31,.55)', 0.8); if (h > 9) line(g, x + 0.6, y + h / 2, x + w - 0.6, y + h / 2, 'rgba(61,42,31,.55)', 0.8); }
function doorway(g, x, w, h, col) { box(g, x - w / 2, -h, w, h, col, 1.2); circ(g, x + w * 0.28, -h * 0.45, 0.9, '#f8d048', 0.6); }
function awning(g, x0, x1, y, d, c1, c2) {
  const n = Math.max(3, Math.round((x1 - x0) / 9)), sw = (x1 - x0) / n;
  for (let i = 0; i < n; i++) { poly(g, [x0 + i * sw, y, x0 + (i + 1) * sw, y, x0 + (i + 1) * sw + 2, y + d, x0 + i * sw - 2, y + d]); g.fillStyle = i % 2 ? c2 : c1; g.fill(); }
  poly(g, [x0, y, x1, y, x1 + 2, y + d, x0 - 2, y + d]); g.strokeStyle = INK; g.lineWidth = 1.2; g.stroke();
  g.beginPath(); for (let i = 0; i < n; i++) { g.moveTo(x0 + i * sw - 2 + (i ? 2 : 0), y + d); g.quadraticCurveTo(x0 + (i + 0.5) * sw, y + d + 3.4, x0 + (i + 1) * sw + (i === n - 1 ? 2 : 0), y + d); } g.strokeStyle = INK; g.lineWidth = 1; g.stroke();
}
// a round hanging sign with one of the little icons on it
function roundSign(g, x, y, r, icon, back = '#fbf3df') { circ(g, x, y, r, back, 1.4); g.save(); g.translate(x - r * 0.72, y - r * 0.72); g.scale(r * 1.44 / 32, r * 1.44 / 32); drawIcon(g, icon); g.restore(); }
function shingles(g, x0, x1, y0, y1, col) { g.save(); g.clip(); g.strokeStyle = rgba(shade(col, -0.45), 0.5); g.lineWidth = 0.8; for (let y = y0 + 5; y < y1; y += 5) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); } g.restore(); }

function drawHouse(g, w, seed) {
  const r = mulberry(seed), wall = pick2(WALLS, r), roof = pick2(ROOFS, r), hw = 34 + r() * 8, rh = 24 + r() * 8, x0 = -w / 2;
  if (r() < 0.7) box(g, x0 + w * (0.62 + r() * 0.12), -hw - rh - 4, 7, 18, '#a0705a', 0.8);
  box(g, x0, -hw, w, hw, wall, 1.2);
  g.fillStyle = 'rgba(61,42,31,.1)'; g.fillRect(x0 + 0.6, -hw + 0.6, w - 1.2, 4);
  if (r() < 0.5) { poly(g, [x0 - 4, -hw, 0, -hw - rh, w / 2 + 4, -hw]); fs(g, roof); poly(g, [x0 - 4, -hw, 0, -hw - rh, w / 2 + 4, -hw]); shingles(g, x0 - 4, w / 2 + 4, -hw - rh, -hw, roof); win(g, -4, -hw - rh * 0.55, 8, 7); }
  else { poly(g, [x0 - 4, -hw, x0 + 8, -hw - rh, w / 2 - 8, -hw - rh, w / 2 + 4, -hw]); fs(g, roof); poly(g, [x0 - 4, -hw, x0 + 8, -hw - rh, w / 2 - 8, -hw - rh, w / 2 + 4, -hw]); shingles(g, x0 - 4, w / 2 + 4, -hw - rh, -hw, roof); }
  const dx = (r() < 0.5 ? -1 : 1) * w * 0.2;
  doorway(g, dx, 11, 20, pick2(['#b0503a', '#4f7f98', '#5a8a5a', '#8a5a32', '#d8a03a'], r));
  win(g, -dx - 8, -hw + 9, 15, 13, r() < 0.2); if (w > 70) win(g, dx + (dx > 0 ? -w * 0.36 : w * 0.2), -hw + 9, 11, 13);
}
const pick2 = (a, r) => a[(r() * a.length) | 0];
function drawBlock(g, w, h, seed, kind) {
  // flats, offices and plain shops: a box with rows of windows
  const r = mulberry(seed), x0 = -w / 2, office = kind === 'office';
  const wall = office ? pick2(['#9ab8d8', '#a8c0c8', '#c8d0d8', '#88a8c0', '#d8d0c0'], r) : pick2(WALLS, r);
  box(g, x0, -h, w, h, wall, 1.2);
  g.fillStyle = vgrad(g, -h, 0, 'rgba(255,255,255,.14)', 'rgba(61,42,31,.14)'); g.fillRect(x0 + 0.7, -h + 0.7, w - 1.4, h - 1.4);
  box(g, x0 - 2, -h - 4, w + 4, 6, shade(wall, -0.25), 1);
  const cols = Math.max(2, Math.floor(w / (office ? 15 : 20))), fl = Math.max(1, Math.floor((h - 26) / (office ? 17 : 22))), cw = (w - 10) / cols, fh = (h - 28) / fl;
  for (let f = 0; f < fl; f++) for (let c = 0; c < cols; c++) {
    const x = x0 + 5 + c * cw + cw * 0.15, y = -h + 6 + f * fh + fh * 0.15;
    if (office) { box(g, x, y, cw * 0.72, fh * 0.72, r() < 0.2 ? '#e8f4fa' : GLASSD, 0.5, 0.9); }
    else win(g, x, y, cw * 0.7, fh * 0.68, r() < 0.12);
  }
  if (kind === 'shop') { awning(g, x0 + 3, w / 2 - 3, -24, 8, pick2(['#d8463a', '#4f7fb8', '#5aa335', '#e8aa2a', '#7a5a8a'], r), '#fbf3df'); box(g, x0 + 6, -16, w * 0.5, 13, GLASS, 1, 1.1); doorway(g, w * 0.3, 10, 17, '#7a5230'); }
  else { doorway(g, 0, office ? 14 : 11, 19, office ? '#586878' : '#7a5230'); if (office) box(g, -12, -23, 24, 3.5, shade(wall, -0.35), 1, 1); }
  if (h > 150) { box(g, x0 + w * 0.2, -h - 12, 12, 8, '#9aa0a8', 1, 1.1); box(g, x0 + w * 0.6, -h - 10, 9, 6, '#b8bcc4', 1, 1.1); }
}
// a place that orders from you: shopfront with an awning and a sign that says what it is
const CSTYLE = {
  cafe: { wall: '#f4d8b0', aw: ['#7a4a2a', '#fbf3df'], h: 78, floors: 1 }, grocer: { wall: '#e0e8c8', aw: ['#5aa335', '#fbf3df'], h: 84, floors: 1, crates: 1 },
  diner: { wall: '#d8e4ec', aw: ['#d8463a', '#fbf3df'], h: 76, floors: 0, chrome: 1 }, juice: { wall: '#ffe0a8', aw: ['#f5a020', '#fbf3df'], h: 78, floors: 1 },
  bakery: { wall: '#f8e4c8', aw: ['#d89a4a', '#fbf3df'], h: 80, floors: 1 }, pizza: { wall: '#c87858', aw: ['#5aa335', '#d8463a'], h: 86, floors: 1, brick: 1 },
  bistro: { wall: '#586878', aw: ['#3a4a5a', '#e8c868'], h: 96, floors: 1 }, school: { wall: '#c8785a', h: 112, brick: 1 }, market: { wall: '#f4ecd8', h: 92 },
  hotel: { wall: '#e8d0a8', aw: ['#a8281e', '#f8d048'], h: 160, floors: 4 }, hospital: { wall: '#f4f4f0', h: 138 }, hall: { wall: '#e8c8a0', h: 142 },
};
function bricks(g, x0, y0, w, h) { g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.strokeStyle = 'rgba(61,42,31,.22)'; g.lineWidth = 0.7; for (let y = y0 + 5, k = 0; y < y0 + h; y += 5, k++) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + w, y); for (let x = x0 + (k % 2 ? 5 : 0); x < x0 + w; x += 10) { g.moveTo(x, y - 5); g.lineTo(x, y); } g.stroke(); } g.restore(); }
function drawCustomer(g, type, w, seed) {
  const st = CSTYLE[type], ct = CTYPES[type], h = st.h, x0 = -w / 2, r = mulberry(seed);
  if (type === 'school') {
    box(g, x0, -h + 26, w, h - 26, st.wall, 1.2); bricks(g, x0, -h + 26, w, h - 26);
    poly(g, [-34, -h + 26, 0, -h - 4, 34, -h + 26]); fs(g, '#7a4a3a'); box(g, -28, -h + 26, 56, h - 26, shade(st.wall, 0.12), 1); bricks(g, -28, -h + 26, 56, h - 26);
    circ(g, 0, -h + 22, 8, '#fbf3df'); line(g, 0, -h + 22, 0, -h + 17, INK, 1.2); line(g, 0, -h + 22, 4, -h + 23, INK, 1.2);
    box(g, x0 - 2, -h + 22, w / 2 - 26, 6, '#7a4a3a', 1); box(g, 28, -h + 22, w / 2 - 26, 6, '#7a4a3a', 1);
    for (let i = 0; i < 4; i++) for (let f = 0; f < 2; f++) { const x = i < 2 ? x0 + 10 + i * 30 : 40 + (i - 2) * 30; win(g, x, -h + 36 + f * 28, 18, 18, false); }
    box(g, -12, -30, 24, 30, '#5a8a5a', 1.2); line(g, 0, -30, 0, 0, INK, 1); win(g, -18, -62, 14, 16); win(g, 4, -62, 14, 16);
    inkLine(g, x0 + 8, -h + 26, x0 + 8, -h - 22, '#cfd4da', 1.2); poly(g, [x0 + 9, -h - 22, x0 + 27, -h - 17, x0 + 9, -h - 11]); fs(g, '#f8c838', 1);
    roundSign(g, w / 2 - 18, -h + 14, 10, ct.icon);
    return;
  }
  if (type === 'market') {
    box(g, x0, -h + 22, w, h - 22, st.wall, 1.2);
    box(g, x0 - 2, -h, w + 4, 26, '#3f8a5a', 2); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x0 - 1, -h + 1, w + 2, 9);
    roundSign(g, x0 + 22, -h + 13, 11, ct.icon); g.font = '900 13px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#fbf3df'; g.fillText('FRESH MARKET', x0 + 40, -h + 14);
    for (let i = 0; i < 5; i++) { const x = x0 + 8 + i * (w - 16) / 5; box(g, x, -h + 30, (w - 16) / 5 - 5, 40, GLASS, 1, 1.1); g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(x + 3, -h + 33, 5, 34); }
    box(g, -15, -34, 30, 34, GLASSD, 1, 1.2); line(g, 0, -34, 0, 0, INK, 1.1);
    for (let i = 0; i < 5; i++) { box(g, x0 + 10 + i * 9, -12, 8, 7, '#cfd4da', 1, 1); circ(g, x0 + 12 + i * 9, -3.5, 1.4, '#4a4038', 0.6); }
    for (let i = 0; i < 4; i++) ball(g, w / 2 - 14 - i * 9, -6, 4.2, 4.2, ['#d8463a', '#f5a020', '#8cc84a', '#f4e04a'][i], 1);
    return;
  }
  if (type === 'hospital') {
    box(g, x0, -h + 10, w, h - 10, st.wall, 1.2); box(g, x0 - 2, -h + 6, w + 4, 6, '#9ab8c8', 1);
    box(g, -26, -h - 10, 52, 20, st.wall, 1.2); g.fillStyle = '#d8463a'; g.fillRect(-4, -h - 7, 8, 16); g.fillRect(-9, -h - 2, 18, 6);
    for (let f = 0; f < 4; f++) for (let c = 0; c < 8; c++) { if (f === 3 && c > 2 && c < 5) continue; win(g, x0 + 10 + c * (w - 20) / 8, -h + 20 + f * 28, (w - 20) / 8 - 7, 17, r() < 0.15); }
    box(g, -22, -30, 44, 30, GLASSD, 1, 1.2); line(g, 0, -30, 0, 0, INK, 1.1); box(g, -30, -36, 60, 6, '#d8463a', 1.4, 1.1);
    roundSign(g, w / 2 - 20, -h + 2, 10, ct.icon);
    return;
  }
  if (type === 'hall') {
    box(g, x0, -70, w, 70, st.wall, 1.2); bricks(g, x0, -70, w, 70);
    g.beginPath(); g.moveTo(x0 - 3, -70); g.bezierCurveTo(x0 + w * 0.12, -h - 22, w / 2 - w * 0.12, -h - 22, w / 2 + 3, -70); g.closePath(); fs(g, '#4f7f98');
    g.save(); g.clip(); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1.2; for (let x = x0; x < w / 2; x += 14) { g.beginPath(); g.moveTo(x, -70); g.lineTo(x * 0.55, -h - 20); g.stroke(); } g.restore();
    g.beginPath(); g.moveTo(-52, -70); g.bezierCurveTo(-46, -h + 4, 46, -h + 4, 52, -70); g.closePath(); fs(g, GLASS, 1.2); for (const x of [-26, 0, 26]) line(g, x, -70, x * 0.86, -h + 22 + Math.abs(x) * 0.3, 'rgba(61,42,31,.5)', 1);
    for (let i = 0; i < 3; i++) { const x = [-(w / 2) + 12, -22, w / 2 - 56][i]; box(g, x, -52, 44, 52, '#5a4030', 1.2); g.beginPath(); g.arc(x + 22, -52, 22, Math.PI, 0); fs(g, '#5a4030', 1.2); box(g, x + 5, -44, 34, 44, '#2f2018', 0.8, 0.8); for (let k = 0; k < 4; k++) ball(g, x + 10 + k * 8, -6, 4, 4, ['#d8463a', '#f5a020', '#8cc84a', '#7a4ab0'][(k + i) % 4], 0.9); }
    for (let i = 0; i < 12; i++) { const x = x0 + 8 + i * (w - 16) / 11; poly(g, [x - 4, -64, x + 4, -64, x, -56]); fs(g, ['#d8463a', '#f8c838', '#5aa335', '#4f7fb8'][i % 4], 0.8); }
    roundSign(g, 0, -h + 2, 13, ct.icon);
    return;
  }
  // an ordinary shopfront, one to four floors
  const fl = st.floors, top = fl ? -h : -h + 12;
  box(g, x0, top, w, -top, st.wall, 1.2); if (st.brick) bricks(g, x0, top, w, -top);
  g.fillStyle = vgrad(g, top, 0, 'rgba(255,255,255,.12)', 'rgba(61,42,31,.1)'); g.fillRect(x0 + 0.7, top + 0.7, w - 1.4, -top - 1.4);
  if (st.chrome) { box(g, x0 - 3, top - 8, w + 6, 12, '#cfd4da', 5); line(g, x0, top - 2, w / 2, top - 2, '#d8463a', 2.2); }
  else { box(g, x0 - 2, top - 4, w + 4, 6, shade(st.wall, -0.3), 1); }
  const fh = fl ? (h - 46) / fl : 0;
  for (let f = 0; f < fl; f++) { const n = Math.max(2, Math.round(w / 30)); for (let c = 0; c < n; c++) win(g, x0 + 7 + c * (w - 14) / n + 2, top + 7 + f * fh, (w - 14) / n - 6, Math.min(18, fh - 8), r() < 0.2); }
  if (st.aw) awning(g, x0 + 2, w / 2 - 2, -40, 10, st.aw[0], st.aw[1]);
  box(g, x0 + 5, -27, w * 0.52, 21, GLASS, 1, 1.2); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x0 + 8, -25, 4, 17);
  doorway(g, w * 0.29, 12, 25, type === 'bistro' ? '#e8c868' : '#7a5230');
  if (st.crates) for (let i = 0; i < 3; i++) { box(g, x0 + 6 + i * 13, -9, 12, 9, '#c89a5a', 1, 1); for (let k = 0; k < 2; k++) ball(g, x0 + 9.5 + i * 13 + k * 5, -9.5, 3, 3, ['#d8463a', '#f5a020', '#8cc84a'][i], 0.9); }
  if (type === 'cafe' || type === 'bistro') { circ(g, x0 + w * 0.2, -5, 0.1, INK, 0); box(g, x0 + 6, -7, 12, 1.8, '#fbf3df', 0.6, 1); line(g, x0 + 12, -5, x0 + 12, 0, INK, 1.2); }
  roundSign(g, x0 + (fl ? w * 0.5 : w * 0.24), top - (fl ? -fh * 0 : 0) - 6 + (fl > 1 ? 0 : 0), 10.5, ct.icon);
  if (type === 'hotel') { box(g, -22, -52, 44, 8, '#a8281e', 2); g.font = '900 6.5px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f8d048'; g.fillText('HOTEL', 0, -47.6); }
}
function drawBarn(g, col) {
  poly(g, [-56, 0, -56, -54, -34, -88, 34, -88, 56, -54, 56, 0]); fs(g, col, 1.4);
  g.save(); g.clip(); g.strokeStyle = 'rgba(61,42,31,.2)'; g.lineWidth = 0.8; for (let x = -50; x < 56; x += 9) { g.beginPath(); g.moveTo(x, -90); g.lineTo(x, 0); g.stroke(); } g.restore();
  poly(g, [-62, -52, -38, -94, 38, -94, 62, -52, 55, -52, 33, -86, -33, -86, -55, -52]); fs(g, '#6a4a42', 1.3);
  box(g, -22, -44, 44, 44, '#fbf3df', 1, 1.3); box(g, -19, -41, 38, 41, shade(col, -0.12), 0.6, 1); line(g, -19, -41, 19, 0, '#fbf3df', 2.4); line(g, 19, -41, -19, 0, '#fbf3df', 2.4); line(g, 0, -41, 0, 0, INK, 1);
  box(g, -9, -74, 18, 15, '#fbf3df', 1, 1.2); box(g, -6.5, -71.5, 13, 10, '#4a3028', 0.6, 0.8);
}
function drawSilo(g) { box(g, -15, -92, 30, 92, '#cfd4da', 2, 1.4); g.strokeStyle = 'rgba(61,42,31,.3)'; g.lineWidth = 0.9; for (let y = -82; y < 0; y += 11) { g.beginPath(); g.moveTo(-15, y); g.lineTo(15, y); g.stroke(); } g.beginPath(); g.moveTo(-17, -92); g.quadraticCurveTo(0, -116, 17, -92); g.closePath(); fs(g, '#9aa0a8', 1.3); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-11, -90, 5, 88); }
function drawSignPost(g, icon) { inkLine(g, 0, 0, 0, -30, '#8a5a32', 2.4); box(g, -15, -52, 30, 26, '#fbf3df', 3, 1.4); g.save(); g.translate(-11, -50); g.scale(22 / 32, 22 / 32); drawIcon(g, icon); g.restore(); }

// ---------------------------------------------------------------- trees and other scenery
function drawTree(g, v, fruit) {
  const r = mulberry(v * 77 + 5), cols = [['#3f8a3a', '#5aaa48'], ['#4a9a3a', '#6aba4a'], ['#2f7a44', '#48a05a'], ['#6a9a2a', '#8aba3a']][v % 4];
  g.beginPath(); g.ellipse(0, 0, 20, 6, 0, 0, TAU); g.fillStyle = 'rgba(30,40,10,.22)'; g.fill();
  poly(g, [-4, 0, -2.5, -26, 2.5, -26, 4, 0]); fs(g, '#7a5230', 1.2);
  const blobs = [[-12, -34, 14], [12, -34, 14], [0, -46, 17], [-7, -27, 11], [8, -26, 11]];
  for (const [x, y, rr] of blobs) ball(g, x + (r() - 0.5) * 3, y, rr, rr * 0.92, cols[0], 1.3);
  for (const [x, y, rr] of [[-6, -42, 8], [7, -36, 7], [-12, -32, 5]]) { g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fillStyle = rgba(cols[1], 0.75); g.fill(); }
  if (fruit) for (let i = 0; i < 9; i++) { const a = r() * TAU, d = 4 + r() * 16; circ(g, Math.cos(a) * d, -38 + Math.sin(a) * d * 0.8, 2.6, fruit, 0.9); }
}
function drawPine(g, v) {
  const col = ['#2f6a4a', '#3a7a4a', '#2a5a48'][v % 3];
  g.beginPath(); g.ellipse(0, 0, 15, 5, 0, 0, TAU); g.fillStyle = 'rgba(30,40,10,.22)'; g.fill();
  box(g, -2.5, -10, 5, 10, '#6a4a30', 0.6, 1.1);
  for (let i = 0; i < 4; i++) { const y = -8 - i * 14, w = 17 - i * 3.2; poly(g, [-w, y, 0, y - 22, w, y]); g.lineJoin = 'round'; fs(g, shade(col, i * 0.06), 1.2); }
}
function drawPalm(g) {
  g.beginPath(); g.ellipse(0, 0, 14, 4.5, 0, 0, TAU); g.fillStyle = 'rgba(30,40,10,.2)'; g.fill();
  g.beginPath(); g.moveTo(-3, 0); g.quadraticCurveTo(2, -26, -2, -50); g.lineTo(3, -50); g.quadraticCurveTo(8, -26, 4, 0); g.closePath(); fs(g, '#a8845a', 1.2);
  for (let i = 0; i < 7; i++) leaf(g, 0, -50, -Math.PI + i / 6 * Math.PI + (i % 2 ? 0.1 : -0.1), 24, 6, i % 2 ? '#4a9a3a' : '#6aba4a');
  circ(g, -2, -47, 3, '#8a5a30', 1); circ(g, 3.5, -46, 3, '#8a5a30', 1);
}
function drawBush(g, v) { const c = ['#4a9a3a', '#3f8a3a', '#6a9a2a'][v % 3]; ball(g, -6, -6, 8, 7, c, 1.2); ball(g, 6, -6, 8, 7, c, 1.2); ball(g, 0, -10, 9, 8, shade(c, 0.1), 1.2); if (v % 2) for (const [x, y] of [[-5, -9], [4, -12], [7, -5]]) circ(g, x, y, 1.5, ['#f8c8d8', '#fff6c8', '#f4a0a0'][v % 3], 0.5); }
function drawMountain(g, v) {
  const r = mulberry(v * 31 + 9), w = 150 + r() * 70, h = 130 + r() * 70, lean = (r() - 0.5) * 40;
  poly(g, [-w / 2, 0, lean - 16, -h * 0.72, lean, -h, lean + 20, -h * 0.66, w / 2, 0]); g.lineJoin = 'round'; fs(g, '#8a8f98', 1.6);
  poly(g, [lean, -h, lean + 20, -h * 0.66, w / 2, 0, w * 0.12, 0]); g.fillStyle = 'rgba(40,30,50,.2)'; g.fill();
  poly(g, [lean - 12, -h * 0.76, lean, -h, lean + 15, -h * 0.74, lean + 6, -h * 0.66, lean, -h * 0.74, lean - 6, -h * 0.64]); fs(g, '#fbfbf6', 1.2);
  for (let i = 0; i < 5; i++) { const x = -w * 0.35 + r() * w * 0.7, y = -r() * h * 0.35; line(g, x, y, x + 10, y - 8, 'rgba(61,42,31,.22)', 1.2); }
}
function drawRock(g, v) { ball(g, 0, -6, 10 + v * 2, 7 + v, '#9aa0a8', 1.3); ball(g, 8, -3, 6, 4.5, '#b0b4bc', 1.1); }
function drawLamp(g) { inkLine(g, 0, 0, 0, -30, '#586878', 1.6); inkLine(g, 0, -30, 7, -30, '#586878', 1.4); box(g, 5, -31, 6, 4.5, '#fff0a0', 1.4, 1); }
function drawBench(g) { box(g, -10, -9, 20, 3, '#b07a42', 0.8, 1.1); box(g, -10, -5, 20, 2.6, '#b07a42', 0.8, 1.1); line(g, -8, -3, -8, 0, INK, 1.5); line(g, 8, -3, 8, 0, INK, 1.5); }
function drawFountain(g) { g.beginPath(); g.ellipse(0, -6, 26, 11, 0, 0, TAU); fs(g, '#cfd4da', 1.4); g.beginPath(); g.ellipse(0, -7, 21, 8, 0, 0, TAU); fs(g, '#7ac0e0', 1.1); box(g, -3, -26, 6, 20, '#cfd4da', 1.5, 1.2); g.beginPath(); g.ellipse(0, -26, 9, 3.5, 0, 0, TAU); fs(g, '#cfd4da', 1.2); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.4; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, -30); g.quadraticCurveTo(s * 9, -38, s * 12, -12); g.stroke(); } }
function drawWindmill(g) { poly(g, [-14, 0, -9, -62, 9, -62, 14, 0]); fs(g, '#fbf3df', 1.4); poly(g, [-11, -62, 0, -78, 11, -62]); fs(g, '#b0503a', 1.3); doorway(g, 0, 9, 15, '#7a5230'); win(g, -4, -44, 8, 9); g.save(); g.translate(0, -60); g.rotate(0.5); for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); box(g, -3.5, -44, 7, 38, '#f4e4bc', 0.8, 1.1); line(g, 0, -44, 0, 0, '#8a5a32', 1.6); } circ(g, 0, 0, 3.4, '#8a5a32', 1.1); g.restore(); }
function drawBoat(g, v) { poly(g, [-22, -8, 22, -8, 16, 2, -16, 2]); fs(g, ['#d8463a', '#4f7fb8', '#fbf3df'][v % 3], 1.3); box(g, -6, -18, 13, 10, '#fbf3df', 1.4, 1.2); box(g, -3, -16, 7, 4.4, GLASS, 0.6, 0.9); line(g, 9, -8, 9, -26, INK, 1.4); poly(g, [9, -26, 19, -22, 9, -19]); fs(g, '#f8c838', 0.9); }
function drawLighthouse(g) { poly(g, [-13, 0, -8, -84, 8, -84, 13, 0]); fs(g, '#fbf3df', 1.4); g.save(); poly(g, [-13, 0, -8, -84, 8, -84, 13, 0]); g.clip(); g.fillStyle = '#d8463a'; g.fillRect(-14, -66, 28, 16); g.fillRect(-14, -32, 28, 16); g.restore(); box(g, -11, -90, 22, 6, '#586878', 1, 1.2); box(g, -7, -104, 14, 14, '#fff0a0', 1, 1.2); poly(g, [-10, -104, 0, -116, 10, -104]); fs(g, '#d8463a', 1.2); doorway(g, 0, 8, 13, '#7a5230'); }
function drawParked(g, v) { const col = ['#d8463a', '#4f7fb8', '#fbf3df', '#5aa335', '#f8c838', '#8a8f98'][v % 6]; box(g, -17, -12, 34, 10, col, 3.5, 1.2); box(g, -10, -19, 20, 9, col, 3.5, 1.2); box(g, -8, -17.5, 7, 5.5, GLASS, 1, 0.8); box(g, 1, -17.5, 7, 5.5, GLASS, 1, 0.8); circ(g, -10, -2.5, 3.2, '#3a3430', 1); circ(g, 10, -2.5, 3.2, '#3a3430', 1); }

// One sprite for each kind of scenery, made the first time it is needed. `o` describes it: { k: kind, v: variant, ... }.
function scenerySprite(o) {
  const key = o.k + ':' + (o.v || 0) + ':' + (o.w || '') + ':' + (o.h || '') + ':' + (o.t || '') + ':' + (o.c || '');
  return SP(key, () => {
    switch (o.k) {
      case 'house': return makeSprite(o.w + 12, 96, o.w / 2 + 6, 94, g => drawHouse(g, o.w, o.v));
      case 'block': return makeSprite(o.w + 10, o.h + 18, o.w / 2 + 5, o.h + 16, g => drawBlock(g, o.w, o.h, o.v, o.t));
      case 'cust': return makeSprite(o.w + 12, CSTYLE[o.t].h + 34, o.w / 2 + 6, CSTYLE[o.t].h + 32, g => drawCustomer(g, o.t, o.w, o.v));
      case 'barn': return makeSprite(130, 100, 65, 98, g => drawBarn(g, o.c || '#c8483a'));
      case 'silo': return makeSprite(40, 122, 20, 120, g => drawSilo(g));
      case 'sign': return makeSprite(36, 58, 18, 56, g => drawSignPost(g, o.t));
      case 'tree': return makeSprite(60, 72, 30, 66, g => drawTree(g, o.v, o.c));
      case 'pine': return makeSprite(42, 78, 21, 72, g => drawPine(g, o.v));
      case 'palm': return makeSprite(56, 82, 28, 76, g => drawPalm(g));
      case 'bush': return makeSprite(34, 24, 17, 20, g => drawBush(g, o.v));
      case 'mountain': return makeSprite(260, 220, 130, 212, g => drawMountain(g, o.v), { edge: 2 });
      case 'rock': return makeSprite(40, 22, 16, 16, g => drawRock(g, o.v));
      case 'lamp': return makeSprite(18, 36, 4, 34, g => drawLamp(g), { edge: 1 });
      case 'bench': return makeSprite(26, 14, 13, 12, g => drawBench(g), { edge: 1 });
      case 'fountain': return makeSprite(60, 46, 30, 40, g => drawFountain(g));
      case 'windmill': return makeSprite(100, 116, 50, 106, g => drawWindmill(g));
      case 'boat': return makeSprite(52, 34, 26, 28, g => drawBoat(g, o.v));
      case 'lighthouse': return makeSprite(34, 122, 17, 118, g => drawLighthouse(g));
      case 'parked': return makeSprite(40, 26, 20, 22, g => drawParked(g, o.v), { edge: 1 });
    }
    return makeSprite(10, 10, 5, 5, g => circ(g, 0, 0, 4, '#f0f'));
  });
}

// ---------------------------------------------------------------- vehicles, seen from above and pointing east
const LIVERY = '#f2b83a', LIVERY2 = '#4f9a30', CARD = '#c89a5a';
function carBody(g, L, Wd, col, cab) {
  g.beginPath(); rrect(g, -L / 2 + 2, -Wd / 2 + 3, L, Wd, Wd * 0.35); g.fillStyle = 'rgba(30,20,10,.25)'; g.fill();      // shadow
  box(g, -L / 2, -Wd / 2, L, Wd, col, Wd * 0.32, 1.3);
  if (cab) { box(g, -L * 0.22, -Wd / 2 + 2.2, L * 0.46, Wd - 4.4, shade(col, 0.16), 3, 1); box(g, L * 0.12, -Wd / 2 + 3, L * 0.1, Wd - 6, '#9ad0e8', 1.2, 0.8); box(g, -L * 0.21, -Wd / 2 + 3, L * 0.07, Wd - 6, '#9ad0e8', 1.2, 0.8); }
  g.fillStyle = '#fff6c8'; g.fillRect(L / 2 - 2.2, -Wd / 2 + 1.6, 1.6, 3); g.fillRect(L / 2 - 2.2, Wd / 2 - 4.6, 1.6, 3);
  g.fillStyle = '#e8463a'; g.fillRect(-L / 2 + 0.6, -Wd / 2 + 1.6, 1.4, 3); g.fillRect(-L / 2 + 0.6, Wd / 2 - 4.6, 1.4, 3);
}
function crates(g, x0, y0, w, h, col, n = 99) { const cols = Math.max(1, Math.floor(w / 8)), rows = Math.max(1, Math.floor(h / 7)), cw = w / cols, rh = h / rows; let k = 0; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { if (k++ >= n) return; box(g, x0 + c * cw + 0.5, y0 + r * rh + 0.5, cw - 1, rh - 1, CARD, 0.8, 0.8); g.fillStyle = col; g.fillRect(x0 + c * cw + cw * 0.28, y0 + r * rh + rh * 0.28, cw * 0.44, rh * 0.44); } }
function rider(g, x, col, head) { if (ART.noRider) return; ball(g, x, 0, 4.6, 6.2, col, 1.1); ball(g, x + 1.5, 0, 4, 4, head, 1.1); }
const VEH_DRAW = {
  car(g, col) { carBody(g, 40, 20, col, true); },
  taxi(g) { carBody(g, 40, 20, '#f8c838', true); box(g, -3, -4, 6, 8, '#3a3430', 1, 0.8); },
  bus(g, col) { carBody(g, 82, 25, col, false); box(g, -37, -9.5, 72, 19, shade(col, 0.2), 3, 1); for (let i = 0; i < 5; i++) { g.fillStyle = '#9ad0e8'; g.fillRect(-32 + i * 13, -11.3, 9, 2); g.fillRect(-32 + i * 13, 9.3, 9, 2); } box(g, 34, -9.5, 4, 19, '#9ad0e8', 1, 0.8); },
  pickup(g, col) { carBody(g, 46, 21, col, false); box(g, 2, -8.5, 15, 17, shade(col, 0.16), 3, 1); box(g, 14, -7.5, 4, 15, '#9ad0e8', 1, 0.8); box(g, -21, -8.5, 21, 17, shade(col, -0.25), 1.2, 1); },
  lorryA(g, col) { carBody(g, 64, 25, '#e8e4d8', false); box(g, -30, -11, 44, 22, col, 1.5, 1.1); box(g, 16, -10.5, 14, 21, '#d8d4c8', 3, 1.1); box(g, 25, -9, 4, 18, '#9ad0e8', 1, 0.8); },
  bike(g, hc) { line(g, -13, 0, 13, 0, INK, 3); line(g, -13, 0, 13, 0, '#8a8f98', 1.2); line(g, 9, -5, 9, 5, INK, 1.8); box(g, -14, -5, 9, 10, CARD, 1.2, 1.1); g.fillStyle = LIVERY2; g.fillRect(-11.5, -2, 4, 4); rider(g, 0, '#d8463a', hc); },
  trike(g, hc) { line(g, -14, 0, 4, 0, INK, 3); line(g, -12, -8, -12, 8, INK, 3); box(g, 3, -9.5, 16, 19, LIVERY, 2, 1.2); crates(g, 5, -7.5, 12, 15, LIVERY2); line(g, 2, -6, 2, 6, INK, 1.8); rider(g, -5, '#d8463a', hc); },
  scooter(g, hc) { box(g, -24, -8.5, 17, 17, LIVERY, 2, 1.2); crates(g, -22.5, -7, 14, 14, LIVERY2); line(g, -7, 0, 2, 0, INK, 1.6); box(g, 0, -4.5, 22, 9, '#d8463a', 4, 1.2); line(g, 18, -6, 18, 6, INK, 1.8); rider(g, 8, '#d8463a', hc); },
  van(g) { carBody(g, 52, 24, LIVERY, false); box(g, -24, -10, 34, 20, shade(LIVERY, 0.14), 2.5, 1); line(g, -22, 0, 8, 0, LIVERY2, 3); box(g, 14, -9.5, 5, 19, '#9ad0e8', 1.4, 0.8); },
  box(g) { carBody(g, 72, 28, '#e8e4d8', false); box(g, -34, -13, 50, 26, LIVERY, 1.6, 1.2); line(g, -32, 0, 14, 0, LIVERY2, 4); ball(g, -9, 0, 5, 5, '#d8463a', 0.9); box(g, 18, -12, 16, 24, shade(LIVERY, 0.2), 3, 1.2); box(g, 28, -10.5, 4.5, 21, '#9ad0e8', 1.2, 0.8); },
  lorry(g) { carBody(g, 96, 30, '#e8e4d8', false); box(g, -46, -14, 70, 28, LIVERY, 1.6, 1.2); line(g, -44, -6, 22, -6, LIVERY2, 3); line(g, -44, 6, 22, 6, LIVERY2, 3); ball(g, -11, 0, 5.5, 5.5, '#d8463a', 0.9); box(g, 26, -13, 20, 26, '#bfe4d0', 4, 1.2); box(g, 39, -11, 5, 22, '#9ad0e8', 1.2, 0.8); },
  chiller(g) { carBody(g, 100, 30, '#e8e4d8', false); box(g, -48, -14, 72, 28, '#f4f8fa', 1.6, 1.2); line(g, -46, -10, 22, -10, '#4f9ad8', 2.4); line(g, -46, 10, 22, 10, '#4f9ad8', 2.4); g.save(); g.translate(-22, -10); g.scale(20 / 32, 20 / 32); ICON.snow(g); g.restore(); box(g, -52, -8, 5, 16, '#9aa0a8', 1, 1); box(g, 26, -13, 22, 26, LIVERY, 4, 1.2); box(g, 41, -11, 5, 22, '#9ad0e8', 1.2, 0.8); },
  hauler(g) { g.beginPath(); rrect(g, -62, -13, 126, 30, 4); g.fillStyle = 'rgba(30,20,10,.25)'; g.fill(); box(g, -64, -15, 92, 30, LIVERY, 1.6, 1.3); line(g, -62, 0, 26, 0, LIVERY2, 5); ball(g, -18, 0, 6, 6, '#d8463a', 0.9); box(g, 30, -3, 6, 6, '#5a5a66', 1, 1); box(g, 34, -14, 28, 28, '#d8463a', 4, 1.3); box(g, 54, -12, 5.5, 24, '#9ad0e8', 1.2, 0.8); box(g, 37, -11, 12, 22, shade('#d8463a', 0.18), 2, 0.9); },
  rig(g) { for (const x of [-34, -18, 26]) for (const s of [-1, 1]) box(g, x, s * 16.5 - 3.5, 14, 7, '#3a3430', 2.4, 1.1); carBody(g, 94, 30, '#5a8a4a', false); box(g, -45, -13.5, 58, 27, '#e0d4b0', 1.6, 1.2); crates(g, -43, -11.5, 54, 23, LIVERY2); box(g, 16, -13, 24, 26, '#5a8a4a', 3, 1.2); box(g, 33, -11, 5, 22, '#9ad0e8', 1.2, 0.8); box(g, 44, -9, 4, 18, '#8a8f98', 1, 1); },
  farm0(g, col) { carBody(g, 48, 22, '#c8483a', false); box(g, 4, -9, 15, 18, shade('#c8483a', 0.16), 3, 1); box(g, 15, -8, 4, 16, '#9ad0e8', 1, 0.8); box(g, -22, -9.5, 24, 19, '#8a5a32', 1.2, 1.1); crates(g, -21, -8.5, 22, 17, col); },
  farm1(g, col) { carBody(g, 68, 26, '#e8e4d8', false); box(g, -32, -12, 46, 24, '#b07a42', 1.2, 1.2); crates(g, -30.5, -10.5, 43, 21, col); box(g, 16, -11.5, 16, 23, '#c8483a', 3.5, 1.2); box(g, 26, -10, 4.5, 20, '#9ad0e8', 1.2, 0.8); },
  farm2(g, col) { carBody(g, 96, 30, '#e8e4d8', false); box(g, -46, -14, 70, 28, '#b07a42', 1.2, 1.2); crates(g, -44.5, -12.5, 67, 25, col); box(g, 26, -13.5, 20, 27, '#c8483a', 4, 1.2); box(g, 39, -11.5, 5, 23, '#9ad0e8', 1.2, 0.8); },
};
const VS = 1.4;                                                                       // vehicles are drawn this much bigger than their plans
const VEH_LEN = { car: 40, taxi: 40, bus: 82, pickup: 46, lorryA: 64, bike: 28, trike: 34, scooter: 46, van: 52, box: 72, lorry: 96, chiller: 100, hauler: 126, rig: 94, farm0: 48, farm1: 68, farm2: 96 };
for (const k in VEH_LEN) VEH_LEN[k] = Math.round(VEH_LEN[k] * VS);
function vehSprite(kind, col, mine, empty) {
  return SP('veh:' + kind + ':' + (col || '') + (mine ? 'm' : '') + (empty ? 'e' : ''), () => {
    const L = VEH_LEN[kind] + 16; ART.noRider = !!empty;
    const s = makeSprite(L, 62, L / 2, 31, g => { g.scale(VS, VS); VEH_DRAW[kind](g, col || '#e8c8a0'); }, { sticker: !!mine, edge: 1.5 });
    ART.noRider = false; return s;
  });
}
// a building drawn once and thrown away after it has been stamped onto the ground
function buildingSprite(o) {
  if (o.k === 'house') return makeSprite(o.w + 12, 96, o.w / 2 + 6, 94, g => drawHouse(g, o.w, o.v));
  if (o.k === 'block') return makeSprite(o.w + 10, o.h + 18, o.w / 2 + 5, o.h + 16, g => drawBlock(g, o.w, o.h, o.v, o.t));
  return makeSprite(o.w + 12, CSTYLE[o.t].h + 34, o.w / 2 + 6, CSTYLE[o.t].h + 32, g => drawCustomer(g, o.t, o.w, o.v));
}
function drawBuilding(g, o) { if (o.k === 'house') drawHouse(g, o.w, o.v); else if (o.k === 'block') drawBlock(g, o.w, o.h, o.v, o.t); else drawCustomer(g, o.t, o.w, o.v); }
// one shelf's worth of cases, 1 to 4 of them
function caseRowSprite(p, n) { return SP('crow:' + p + ':' + n, () => makeSprite(92, 17, 0, 17, g => { for (let c = 0; c < n; c++) caseDraw(g, 4.5 + c * 21.5 + (c > 1 ? 2 : 0), -16, 19, 15, PROD[p].col); }, { sticker: false })); }

// ---------------------------------------------------------------- inside the warehouse
function caseDraw(g, x, y, w, h, col) { box(g, x, y, w, h, CARD, 0.8, 0.9); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x + 0.6, y + 0.6, w - 1.2, 1.4); g.fillStyle = col; g.fillRect(x + w * 0.25, y + h * 0.3, w * 0.5, h * 0.45); }
// a rack two tiles wide, drawn from the front. fill: 0..12 visible cases.
function rackSprite(p, fill, lv) {
  return SP('rack:' + p + ':' + fill + ':' + lv, () => makeSprite(98, 84, 1, 83, g => {
    const col = p ? PROD[p].col : '#888', H = 74;
    g.fillStyle = 'rgba(30,20,10,.18)'; g.fillRect(1, -5, 96, 7);
    for (const x of [3, 48, 93]) inkLine(g, x, 0, x, -H, '#4f7fb8', 2.6);                       // uprights
    for (let i = 0; i < 4; i++) line(g, 3, -H + 6 + i * 8, 6, -H + 2 + i * 8, 'rgba(255,255,255,.3)', 1);
    let k = 0;
    for (let lvl = 0; lvl < 3; lvl++) {
      const y = -4 - lvl * 23;
      for (let c = 0; c < 4; c++) { if (k++ < fill) { const x = 6.5 + c * 21.5 + (c > 1 ? 2 : 0); caseDraw(g, x, y - 17, 19, 15, col); if ((c + lvl) % 3 === 0) { g.fillStyle = 'rgba(61,42,31,.35)'; g.fillRect(x + 2, y - 5, 6, 1); } } }
      box(g, 2, y - 2, 92, 3.4, '#e8843a', 0.8, 1);                                             // beams
    }
    for (let i = 0; i < lv; i++) circ(g, 10 + i * 5, -H - 1, 1.7, '#f8d048', 0.8);                // level pips
    if (p) { circ(g, 48, -H - 2, 8.5, '#fbf3df', 1.3); g.save(); g.translate(48 - 6.6, -H - 8.6); g.scale(13.2 / 32, 13.2 / 32); drawIcon(g, p); g.restore(); }
  }));
}
function caseSprite(p) { return SP('case:' + p, () => makeSprite(10, 8, 5, 8, g => caseDraw(g, -5, -8, 10, 8, PROD[p] ? PROD[p].col : '#888'), { sticker: false })); }
// a pallet with n layers of cases (0..6)
function palletSprite(p, n, tall) {
  return SP('pal:' + p + ':' + n + ':' + (tall ? 1 : 0), () => makeSprite(40, 62, 20, 58, g => {
    g.beginPath(); g.ellipse(0, -1, 20, 5, 0, 0, TAU); g.fillStyle = 'rgba(30,20,10,.2)'; g.fill();
    box(g, -17, -5, 34, 3, '#b07a42', 0.6, 1); for (const x of [-16, -2, 12]) box(g, x, -2, 4, 2.6, '#8a5a32', 0.4, 0.8);
    const col = PROD[p] ? PROD[p].col : '#888';
    for (let i = 0; i < n; i++) { const y = -5 - (i + 1) * 8.4, odd = i % 2; for (let c = 0; c < 3; c++) caseDraw(g, -16 + c * 10.8 + (odd ? 0.6 : 0), y, 10.4, 8.4, col); }
  }));
}
// what a worker pushes: 1 hand truck, 2 cart, 3 pallet jack (drawn facing right)
function cartSprite(kind, n, p) {
  return SP('cart:' + kind + ':' + n + ':' + p, () => makeSprite(34, 44, 12, 40, g => {
    const col = PROD[p] ? PROD[p].col : '#888';
    if (kind === 1) { inkLine(g, -6, -26, 0, -2, '#d8463a', 1.6); inkLine(g, 0, -2, 12, -2, '#d8463a', 1.6); circ(g, -1, -2.6, 2.6, '#3a3430', 1); for (let i = 0; i < Math.min(n, 4); i++) caseDraw(g, 1, -11 - i * 7.2, 10, 7.2, col); }
    else if (kind === 2) { box(g, -2, -7, 20, 3, '#8a8f98', 1, 1); inkLine(g, -2, -7, -5, -24, '#586878', 1.6); circ(g, 2, -2.6, 2.4, '#3a3430', 1); circ(g, 14, -2.6, 2.4, '#3a3430', 1); for (let i = 0; i < Math.min(n, 6); i++) caseDraw(g, (i % 2) * 9.5 - 1, -14.5 - Math.floor(i / 2) * 7.2, 9.5, 7.2, col); }
    else { box(g, 0, -5, 20, 2.6, '#f8c838', 0.6, 1); inkLine(g, -1, -5, -6, -25, '#f8c838', 2); box(g, -4, -9, 6, 6, '#e8843a', 1.4, 1); circ(g, -1, -2.4, 2.2, '#3a3430', 1); circ(g, 17, -2, 1.8, '#3a3430', 0.8); box(g, 0, -8, 20, 2.6, '#b07a42', 0.4, 0.9); for (let i = 0; i < Math.min(n, 8); i++) caseDraw(g, (i % 2) * 10, -15.2 - Math.floor(i / 2) * 7.2, 10, 7.2, col); }
  }, { sticker: false }));
}
;(window.__stage = window.__stage || []).push('art.js loaded');
