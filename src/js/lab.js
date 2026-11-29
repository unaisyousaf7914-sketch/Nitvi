// Nitvi Labs: one layered canvas engine with three modes
//   Picture Lab   – Paint 3D style: brushes, fill, 2D + 3D shapes, 3D doodles, stickers, effects, magic select, crop
//   Design Lab    – Canva style: templates for every format, elements, photo frames, text styles, brand kit, smart guides
//   Animation Lab – the same layers plus a keyframe timeline, exported to MP4 / see-through WebM / GIF
import { $, el, toast, uid, clamp, mediaUrl, contextMenu, isTyping, promptText } from './util.js';
import { ICON, icon } from './icons.js';
import { currentUser } from './users.js';
import { SHAPE_LIB, SHAPE_PARAMS, shapePath2D, shapeIcon, shapePicker } from './shapes.js';
import { captureFromCamera } from './camera.js';
import { drawCharacter, drawScene, cartoonize, defaultChar, randomChar, CHAR_PRESETS, OPTIONS as CHAR_OPTIONS, SKINS, HAIR_COLORS, SCENES } from './cartoon.js';

const api = window.nitvi;
const SIZES = [
  ['YouTube thumbnail', 1280, 720], ['Full HD', 1920, 1080], ['4K UHD', 3840, 2160], ['8K UHD', 7680, 4320], ['16K', 15360, 8640],
  ['Instagram post', 1080, 1080], ['Instagram portrait', 1080, 1350], ['Story / Reel / TikTok / Status', 1080, 1920],
  ['Facebook cover', 1640, 624], ['X (Twitter) post', 1600, 900], ['X header', 1500, 500], ['YouTube channel art', 2560, 1440],
  ['Presentation slide', 1920, 1080], ['Business card', 1050, 600], ['Logo', 1000, 1000], ['Poster A4', 2480, 3508], ['Certificate (A4 landscape)', 3508, 2480], ['Flyer (Letter)', 2550, 3300]
];
const MAXDIM = 16384;
const FONTS = ['Segoe UI', 'Segoe UI Black', 'Arial Black', 'Impact', 'Bahnschrift', 'Georgia', 'Times New Roman', 'Palatino Linotype', 'Trebuchet MS', 'Verdana', 'Tahoma', 'Courier New', 'Consolas', 'Comic Sans MS', 'Segoe Script', 'Segoe Print', 'Gabriola', 'Ink Free', 'Franklin Gothic Medium', 'Lucida Handwriting', 'Candara', 'Constantia', 'Corbel', 'Cambria'];
const BLENDS = { normal: 'source-over', multiply: 'multiply', screen: 'screen', overlay: 'overlay', darken: 'darken', lighten: 'lighten', 'color dodge': 'color-dodge', 'color burn': 'color-burn', 'hard light': 'hard-light', 'soft light': 'soft-light', difference: 'difference', exclusion: 'exclusion', hue: 'hue', saturation: 'saturation', color: 'color', luminosity: 'luminosity' };
const FILTERS = [['brightness', 'Brightness', 0, 2, 1], ['contrast', 'Contrast', 0, 2, 1], ['saturate', 'Saturation', 0, 3, 1], ['hue', 'Hue', -180, 180, 0], ['blur', 'Blur', 0, 40, 0], ['grayscale', 'Black & white', 0, 1, 0], ['sepia', 'Sepia', 0, 1, 0], ['invert', 'Invert', 0, 1, 0]];
const LOOKS = { None: {}, Vivid: { saturate: 1.5, contrast: 1.15 }, Warm: { sepia: 0.25, saturate: 1.2 }, Cool: { hue: -12, saturate: 1.1 }, Faded: { contrast: 0.8, brightness: 1.1, saturate: 0.7 }, Noir: { grayscale: 1, contrast: 1.4 }, Dramatic: { contrast: 1.5, saturate: 1.2, brightness: 0.9 }, Dreamy: { blur: 1.5, brightness: 1.15, saturate: 1.2 } };
const EFFECTS = {
  None: '', Sunrise: 'sepia(.25) saturate(1.35) brightness(1.06)', Sunset: 'sepia(.35) saturate(1.5) hue-rotate(-12deg)', Dusk: 'saturate(.9) hue-rotate(18deg) brightness(.92) contrast(1.1)',
  Ice: 'saturate(.8) hue-rotate(-28deg) brightness(1.08)', Neon: 'saturate(1.9) contrast(1.25)', Vintage: 'sepia(.55) contrast(.9) brightness(1.05)', Noir: 'grayscale(1) contrast(1.4)',
  Pastel: 'saturate(.65) brightness(1.15) contrast(.88)', Cinematic: 'contrast(1.2) saturate(1.1) brightness(.95)', Dream: 'saturate(1.3) brightness(1.1)', Matrix: 'hue-rotate(80deg) saturate(1.6) contrast(1.2)'
};
const BRUSHES = {
  marker: { label: 'Marker', size: 18 }, pen: { label: 'Ink pen', size: 6 }, calligraphy: { label: 'Calligraphy', size: 22 }, oil: { label: 'Oil brush', size: 30 },
  watercolor: { label: 'Watercolor', size: 40 }, pencil: { label: 'Pencil', size: 3 }, crayon: { label: 'Crayon', size: 18 }, spray: { label: 'Spray can', size: 46 },
  pixel: { label: 'Pixel pen', size: 12 }, highlighter: { label: 'Highlighter', size: 26 }, neon: { label: 'Neon glow', size: 10 }
};
const SHAPES3D = { cube: 'Cube', sphere: 'Sphere', cylinder: 'Cylinder', cone: 'Cone', pyramid: 'Pyramid', torus: 'Donut', capsule: 'Capsule', gem: 'Gem', hemisphere: 'Dome', knot: 'Knot', heart3d: '3D heart', star3d: '3D star', text: '3D text' };
const STICKERS = {
  Faces: '😀 😂 🤣 😍 🥰 😎 🤩 😇 🤔 😴 😭 😡 🥳 🤯 😱 🙄 😏 😜 🤗 🫡',
  Hands: '👍 👎 👏 🙌 🙏 💪 ✌️ 🤞 👌 🤙 👉 👈 👆 👇 ✋ 🫶',
  Symbols: '❤️ 🧡 💛 💚 💙 💜 🖤 💯 🔥 ⭐ ✨ ⚡ 💥 ✅ ❌ ❗ ❓ 💬 🔔 🎯',
  Objects: '🎬 🎥 📷 🎮 🎧 🎤 💡 📌 📍 🏆 🎁 🎉 🎈 💰 💎 🚀 ⏰ 📱 💻 🔑',
  Nature: '🌸 🌹 🌻 🌴 🍀 🌈 ☀️ 🌙 ☁️ ❄️ 🌊 🍁 🐱 🐶 🦋 🐼 🦁 🐯',
  Food: '🍕 🍔 🍟 🍩 🍰 🍦 🍓 🍉 🍎 ☕ 🧃 🍫 🍿 🥤'
};
const TEXT_STYLES = [
  { label: 'Heading', font: 'Segoe UI Black', size: 0.12, bold: true, color: '#ffffff' },
  { label: 'Subheading', font: 'Segoe UI', size: 0.06, bold: true, color: '#ffd27a' },
  { label: 'Body text', font: 'Segoe UI', size: 0.035, bold: false, color: '#e8e4f0', stroke: false, shadowOff: true },
  { label: 'Big impact', font: 'Impact', size: 0.16, bold: false, color: '#ffffff', stroke: true },
  { label: 'Elegant serif', font: 'Georgia', size: 0.09, italic: true, bold: false, color: '#ffffff', stroke: false },
  { label: 'Handwritten', font: 'Segoe Script', size: 0.08, bold: false, color: '#ffb13d', stroke: false },
  { label: 'Neon', font: 'Bahnschrift', size: 0.1, bold: true, color: '#7df9ff', stroke: false, glow: '#00e5ff' },
  { label: 'Label / tag', font: 'Segoe UI', size: 0.045, bold: true, color: '#1a0b2e', stroke: false, box: '#ffe14d' },
  { label: 'Gradient title', font: 'Arial Black', size: 0.12, bold: true, color: '#ff7a3d', color2: '#7b2ff7', gradient: true },
  { label: 'Outline', font: 'Arial Black', size: 0.12, bold: true, color: 'rgba(0,0,0,0)', stroke: true, strokeColor: '#ffffff' }
];
const PALETTES = [['#ff7a3d', '#ff3d6b', '#7b2ff7', '#16121c', '#ffffff'], ['#0b132b', '#1c2541', '#3a506b', '#5bc0be', '#ffffff'], ['#f4f1de', '#e07a5f', '#3d405b', '#81b29a', '#f2cc8f'], ['#000000', '#14213d', '#fca311', '#e5e5e5', '#ffffff'], ['#ffbe0b', '#fb5607', '#ff006e', '#8338ec', '#3a86ff'], ['#2b2d42', '#8d99ae', '#edf2f4', '#ef233c', '#d90429']];
const ANIM_PROPS = ['x', 'y', 'rot', 'scale', 'opacity', 'rx', 'ry', 'rz'];
const EASES = { smooth: (u) => u * u * (3 - 2 * u), linear: (u) => u, in: (u) => u * u * u, out: (u) => 1 - (1 - u) ** 3, back: (u) => 1 + 2.70158 * (u - 1) ** 3 + 1.70158 * (u - 1) ** 2, bounce: (u) => { const n = 7.5625, d = 2.75; if (u < 1 / d) return n * u * u; if (u < 2 / d) return n * (u -= 1.5 / d) * u + 0.75; if (u < 2.5 / d) return n * (u -= 2.25 / d) * u + 0.9375; return n * (u -= 2.625 / d) * u + 0.984375; }, hold: () => 0 };
const MODES = { picture: { title: 'Picture Lab', icon: 'image' }, design: { title: 'Design Lab', icon: 'design' }, anim: { title: 'Animation Lab', icon: 'motion' }, cartoon: { title: 'Cartoon Lab', icon: 'cartoon' } };
const ANIM = () => mode === 'anim' || mode === 'cartoon';

let mode = 'picture', doc = null, sel = null, tool = 'select', panel = null, open = false, zoom = 1, ox = 0, oy = 0, sideTab = 'layers';
let hist = [], hpos = -1, file = null, shapeKind = 'rect', shape3d = 'cube', doodleSoft = true;
let brush = { type: 'marker', color: '#ff3d6b', size: 18, hardness: 0.7, opacity: 1 };
const docs = {}, files = {}, hists = {};
const imgCache = new Map(), keyCache = new Map(), magicCache = new Map(), brushCanvases = new Map(), obj3dCache = new Map();
let stage, ctx, wrap, layersEl, propsEl, tl, tlCtx;
let T3 = null, gl3dFailed = false; // three3d module (loaded on demand)
let animT = 0, playing = false, lastEval = new Map();

const newDoc = (w = 1280, h = 720) => ({ w, h, bg: { type: 'color', color: '#16121c', color2: '#7b2ff7', angle: 135 }, layers: [], fx: { preset: 'None', vignette: 0, glow: 0, light: { on: false, angle: 45, color: '#ffd9a0', amount: 0.45 } }, anim: { duration: 5, fps: 30 } });
const L = (id) => doc.layers.find((l) => l.id === id);
const cur = () => L(sel);
const baseLayer = (type, extra) => Object.assign({ id: uid('lyr'), type, name: type, x: doc.w / 2, y: doc.h / 2, w: 400, h: 300, rot: 0, scale: 1, opacity: 1, blend: 'normal', visible: true, locked: false, flipX: false, flipY: false, filters: {}, shadow: { on: false, color: '#000000', blur: 20, x: 0, y: 8, alpha: 0.6 }, keys: {} }, extra);
const fixDoc = (d) => { d.fx = d.fx || newDoc().fx; d.anim = d.anim || { duration: 5, fps: 30 }; for (const l of d.layers) { l.keys = l.keys || {}; if (l.scale == null) l.scale = 1; } return d; };

// ---------- history ----------
function snapshot() {
  for (const l of doc.layers) if (l.type === 'paint') { const c = brushCanvases.get(l.id); if (c && c.__dirty) { l.data = c.toDataURL('image/png'); c.__dirty = false; } }
  for (const l of doc.layers) if (l.type === 'flip') for (const fr of l.frames) { const c = brushCanvases.get(l.id + '#' + fr.id); if (c && c.__dirty) { fr.data = c.toDataURL('image/png'); c.__dirty = false; } }
  return JSON.stringify(doc);
}
function commit(label = 'Edit') {
  if (ANIM()) autoKey();
  hist = hist.slice(0, hpos + 1);
  hist.push({ s: snapshot(), label });
  if (hist.length > 80) hist.shift();
  hpos = hist.length - 1;
  autosave();
  if (sideTab === 'history') renderSide();
}
function restore(i) {
  hpos = i;
  doc = fixDoc(JSON.parse(hist[i].s));
  brushCanvases.clear();
  if (!L(sel)) sel = null;
  evalAt(animT);
  refreshAll();
}
const undo = () => { if (hpos > 0) { restore(hpos - 1); toast('Undo'); } };
const redo = () => { if (hpos < hist.length - 1) { restore(hpos + 1); toast('Redo'); } };
let saveT;
const storeKey = () => `nitvi-lab-${mode}-${currentUser().id}`;
function autosave() {
  clearTimeout(saveT);
  saveT = setTimeout(() => { try { localStorage.setItem(storeKey(), hist[hpos].s); } catch (e) {} }, 700);
}

// ---------- assets ----------
function image(path) {
  let im = imgCache.get(path);
  if (!im) {
    im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => { renderLayers(); draw(); };
    im.src = path.startsWith('data:') ? path : mediaUrl(path);
    imgCache.set(path, im);
  }
  return im;
}
const ready = (im) => im && im.complete && im.naturalWidth > 0;
const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
// remove one color (green screen / plain background)
function keyed(l, src) {
  const k = l.key;
  if (!k || !k.on) return src;
  const id = `${l.src}|${k.color}|${k.tol}|${k.soft}|${src.width || src.naturalWidth}`;
  let c = keyCache.get(l.id);
  if (c && c.__id === id) return c;
  c = document.createElement('canvas');
  c.width = src.naturalWidth || src.width; c.height = src.naturalHeight || src.height;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(src, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  const [kr, kg, kb] = hexRgb(k.color);
  const tol = k.tol * 4.4, soft = Math.max(1, k.soft * 4.4);
  for (let i = 0; i < p.length; i += 4) {
    const dist = Math.sqrt((p[i] - kr) ** 2 + (p[i + 1] - kg) ** 2 + (p[i + 2] - kb) ** 2);
    if (dist < tol) p[i + 3] = 0; else if (dist < tol + soft) p[i + 3] = Math.round(p[i + 3] * (dist - tol) / soft);
  }
  x.putImageData(d, 0, 0);
  c.__id = id; keyCache.set(l.id, c);
  return c;
}
// Magic select: grow the background in from the picture's border and cut it away
function magic(l, src) {
  const m = l.magic;
  if (!m || !m.on) return src;
  const W0 = src.naturalWidth || src.width, H0 = src.naturalHeight || src.height;
  const id = `${l.src}|${m.tol}|${m.feather}|${W0}|${(m.keep || []).length}`;
  let out = magicCache.get(l.id);
  if (out && out.__id === id) return out;
  const k = Math.min(1, 900 / Math.max(W0, H0)), w = Math.max(2, Math.round(W0 * k)), h = Math.max(2, Math.round(H0 * k));
  const sc = document.createElement('canvas'); sc.width = w; sc.height = h;
  const sx = sc.getContext('2d', { willReadFrequently: true }); sx.drawImage(src, 0, 0, w, h);
  const px = sx.getImageData(0, 0, w, h).data;
  const bg = new Uint8Array(w * h), q = new Int32Array(w * h);
  let qh = 0, qt = 0;
  const tol = 6 + m.tol * 0.9, tol2 = tol * tol;
  // average border colour, as a global guard
  let br = 0, bgc = 0, bb = 0, bn = 0;
  const addSeed = (i) => { if (!bg[i]) { bg[i] = 1; q[qt++] = i; } br += px[i * 4]; bgc += px[i * 4 + 1]; bb += px[i * 4 + 2]; bn++; };
  for (let x = 0; x < w; x++) { addSeed(x); addSeed((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { addSeed(y * w); addSeed(y * w + w - 1); }
  br /= bn; bgc /= bn; bb /= bn;
  const keep = new Set((m.keep || []).map(([u, v]) => Math.round(v * (h - 1)) * w + Math.round(u * (w - 1))));
  while (qh < qt) {
    const i = q[qh++], x = i % w, y = (i / w) | 0;
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
      if (j < 0 || bg[j] || keep.has(j)) continue;
      const dr = px[j * 4] - r, dg = px[j * 4 + 1] - g, db = px[j * 4 + 2] - b;
      const gr = px[j * 4] - br, gg = px[j * 4 + 1] - bgc, gb = px[j * 4 + 2] - bb;
      if (dr * dr + dg * dg + db * db < tol2 && gr * gr + gg * gg + gb * gb < tol2 * 9) { bg[j] = 1; q[qt++] = j; }
    }
  }
  const mask = document.createElement('canvas'); mask.width = w; mask.height = h;
  const mx = mask.getContext('2d'); const md = mx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { md.data[i * 4 + 3] = bg[i] ? 0 : 255; }
  mx.putImageData(md, 0, 0);
  out = document.createElement('canvas'); out.width = W0; out.height = H0;
  const ox2 = out.getContext('2d');
  ox2.drawImage(src, 0, 0);
  ox2.globalCompositeOperation = 'destination-in';
  ox2.filter = m.feather ? `blur(${m.feather * (W0 / w) * 0.5}px)` : 'none';
  ox2.drawImage(mask, 0, 0, W0, H0);
  out.__id = id; magicCache.set(l.id, out);
  return out;
}
const toonCache = new Map();
function toon(l, src) {
  const t = l.toon;
  if (!t || !t.on) return src;
  const id = `${l.src}|${t.levels}|${t.lines}|${src.width || src.naturalWidth}|${(l.magic && l.magic.on) ? 'm' : ''}`;
  let c = toonCache.get(l.id);
  if (c && c.__id === id) return c;
  c = cartoonize(src, t.levels, t.lines); c.__id = id; toonCache.set(l.id, c);
  return c;
}
const flipIndex = (l) => (l.frames.length ? Math.floor(animT * (l.fps || 12) + 1e-6) % l.frames.length : 0);
const flipFrame = (l) => l.frames[flipIndex(l)];
function flipCanvas(l, fr) {
  const key = l.id + '#' + fr.id;
  let c = brushCanvases.get(key);
  if (!c || c.width !== doc.w || c.height !== doc.h) {
    c = document.createElement('canvas'); c.width = doc.w; c.height = doc.h;
    brushCanvases.set(key, c);
    if (fr.data) { const im = new Image(); im.onload = () => { c.getContext('2d').drawImage(im, 0, 0); draw(); }; im.src = fr.data; }
  }
  return c;
}
function paintCanvas(l) {
  let c = brushCanvases.get(l.id);
  if (!c || c.width !== doc.w || c.height !== doc.h) {
    c = document.createElement('canvas'); c.width = doc.w; c.height = doc.h;
    brushCanvases.set(l.id, c);
    if (l.data) { const im = new Image(); im.onload = () => { c.getContext('2d').drawImage(im, 0, 0); draw(); renderLayers(); }; im.src = l.data; }
  }
  return c;
}
async function load3D() {
  if (T3) return T3;
  T3 = await import('./three3d.js');
  T3.onAssetsReady(() => { obj3dCache.clear(); draw(); renderLayers(); });
  return T3;
}
// 3D layer → transparent 2D canvas (cached until something about it changes)
function obj3dCanvas(l) {
  if (!T3) { load3D().then(() => draw()); return null; }
  const W = Math.max(8, Math.min(2048, Math.round(l.w))), H = Math.max(8, Math.min(2048, Math.round(l.h)));
  const sig = JSON.stringify([l.kind, l.params, l.material, l.rx, l.ry, l.rz, W, H, doc.fx.light]);
  let e = obj3dCache.get(l.id);
  if (e && e.sig === sig) return e.c;
  const lt = doc.fx.light;
  const lp = lt && lt.on ? [Math.cos((lt.angle * Math.PI) / 180) * 6, Math.sin((lt.angle * Math.PI) / 180) * 6, 5] : [3, 4, 5];
  if (gl3dFailed) return e ? e.c : null;
  let src;
  try {
    src = T3.renderObject({ type: l.kind, params: l.params, material: Object.assign({ emissive: '#000000', emissiveIntensity: 1, wireframe: false, flat: false }, l.material), rot: [l.rx || 0, l.ry || 0, l.rz || 0] }, W, H, { pos: lp, color: lt && lt.on ? lt.color : '#ffffff' });
  } catch (err) {
    // graphics driver refused a WebGL context (e.g. after running out of video memory): stop retrying
    gl3dFailed = true;
    toast('3D objects cannot be drawn right now (graphics driver). Restart Nitvi to try again.', 6000);
    return e ? e.c : null;
  }
  const c = (e && e.c) || document.createElement('canvas');
  c.width = W; c.height = H;
  c.getContext('2d').drawImage(src, 0, 0);
  obj3dCache.set(l.id, { sig, c });
  return c;
}

// ---------- rendering ----------
function filterStr(f, scale) {
  const parts = [];
  if (f.brightness != null && f.brightness !== 1) parts.push(`brightness(${f.brightness})`);
  if (f.contrast != null && f.contrast !== 1) parts.push(`contrast(${f.contrast})`);
  if (f.saturate != null && f.saturate !== 1) parts.push(`saturate(${f.saturate})`);
  if (f.hue) parts.push(`hue-rotate(${f.hue}deg)`);
  if (f.blur) parts.push(`blur(${f.blur * scale}px)`);
  if (f.grayscale) parts.push(`grayscale(${f.grayscale})`);
  if (f.sepia) parts.push(`sepia(${f.sepia})`);
  if (f.invert) parts.push(`invert(${f.invert})`);
  return parts.join(' ') || 'none';
}
const fontOf = (l) => `${l.italic ? 'italic ' : ''}${l.bold ? '800' : '400'} ${l.size}px "${l.font}", "Segoe UI Emoji"`;
function textMetrics(l, x) {
  x.font = fontOf(l);
  const lines = String(l.text || ' ').split('\n');
  const lh = l.size * (l.lineHeight || 1.15);
  const w = Math.max(10, ...lines.map((s) => x.measureText(s).width + (l.spacing || 0) * s.length));
  return { lines, lh, w: w + (l.stroke ? l.strokeW * 2 : 0) + 8, h: lines.length * lh + (l.stroke ? l.strokeW : 0) };
}
function fillStyle(x, l, w, h, c1, c2) {
  if (!l.gradient) return c1;
  const a = ((l.gradAngle ?? 90) * Math.PI) / 180, dx = Math.cos(a) * w / 2, dy = Math.sin(a) * h / 2;
  const g = x.createLinearGradient(-dx, -dy, dx, dy);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  return g;
}
function drawBg(x) {
  const b = doc.bg;
  if (b.type === 'transparent') return;
  if (b.type === 'gradient') {
    const a = (b.angle * Math.PI) / 180, r = Math.hypot(doc.w, doc.h) / 2;
    const g = x.createLinearGradient(doc.w / 2 - Math.cos(a) * r, doc.h / 2 - Math.sin(a) * r, doc.w / 2 + Math.cos(a) * r, doc.h / 2 + Math.sin(a) * r);
    g.addColorStop(0, b.color); g.addColorStop(1, b.color2);
    x.fillStyle = g;
  } else if (b.type === 'radial') {
    const g = x.createRadialGradient(doc.w / 2, doc.h / 2, 0, doc.w / 2, doc.h / 2, Math.hypot(doc.w, doc.h) / 2);
    g.addColorStop(0, b.color); g.addColorStop(1, b.color2);
    x.fillStyle = g;
  } else x.fillStyle = b.color;
  x.fillRect(0, 0, doc.w, doc.h);
}
function drawLayer(x, l, scale) {
  if (!l.visible) return;
  x.save();
  x.globalAlpha = clamp(l.opacity, 0, 1);
  x.globalCompositeOperation = BLENDS[l.blend] || 'source-over';
  x.filter = filterStr(l.filters || {}, scale);
  if (l.shadow && l.shadow.on) {
    const s = l.shadow, [r, g, b] = hexRgb(s.color);
    x.shadowColor = `rgba(${r},${g},${b},${s.alpha})`;
    x.shadowBlur = s.blur * scale; x.shadowOffsetX = s.x * scale; x.shadowOffsetY = s.y * scale;
  }
  if (l.type === 'paint') { x.drawImage(paintCanvas(l), 0, 0); x.restore(); return; }
  if (l.type === 'flip') { const fr = flipFrame(l); if (fr) x.drawImage(flipCanvas(l, fr), 0, 0); x.restore(); return; }
  x.translate(l.x, l.y);
  x.rotate((l.rot * Math.PI) / 180);
  x.scale((l.flipX ? -1 : 1) * (l.scale ?? 1), (l.flipY ? -1 : 1) * (l.scale ?? 1));
  if (l.type === 'image') {
    const im = l.src ? image(l.src) : null;
    if (l.mask) { x.save(); x.clip(shapePath2D(l.mask, l.w, l.h, { radius: l.radius }), 'evenodd'); }
    else if (l.radius) { x.beginPath(); x.roundRect(-l.w / 2, -l.h / 2, l.w, l.h, l.radius); x.clip(); }
    if (ready(im)) {
      const src = toon(l, magic(l, keyed(l, im)));
      const c = l.crop || [0, 0, 1, 1];
      const sw = src.width || src.naturalWidth, sh = src.height || src.naturalHeight;
      if (l.mask) {
        // cover the frame, keeping the photo's proportions
        const k = Math.max(l.w / sw, l.h / sh) * (l.fz || 1);
        x.drawImage(src, -sw * k / 2 + (l.fx || 0), -sh * k / 2 + (l.fy || 0), sw * k, sh * k);
      } else x.drawImage(src, c[0] * sw, c[1] * sh, (c[2] - c[0]) * sw, (c[3] - c[1]) * sh, -l.w / 2, -l.h / 2, l.w, l.h);
    } else if (l.mask) {
      x.fillStyle = '#3a3346'; x.fillRect(-l.w / 2, -l.h / 2, l.w, l.h);
      x.fillStyle = '#8d82a3'; x.font = `600 ${Math.max(12, Math.min(l.w, l.h) / 10)}px "Segoe UI"`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('Drop a photo', 0, 0);
    }
    if (l.mask) {
      x.restore();
      if (l.frameW > 0) { x.lineWidth = l.frameW; x.strokeStyle = l.frameColor || '#ffffff'; x.stroke(shapePath2D(l.mask, l.w, l.h, { radius: l.radius })); }
    }
  } else if (l.type === 'shape') {
    drawShape(x, l);
  } else if (l.type === 'char') {
    drawCharacter(x, Object.assign({ seed: l.seed || 0 }, l.char), l.w, l.h, animT);
  } else if (l.type === 'scene') {
    drawScene(x, l.scene, l.w, l.h, l.still ? 0 : animT);
  } else if (l.type === 'obj3d') {
    const c = obj3dCanvas(l);
    if (c) x.drawImage(c, -l.w / 2, -l.h / 2, l.w, l.h);
  } else if (l.type === 'text') {
    const m = textMetrics(l, x);
    l.w = m.w; l.h = m.h;
    x.textBaseline = 'middle';
    x.textAlign = l.align || 'center';
    if (l.spacing) x.letterSpacing = l.spacing + 'px';
    const ax = l.align === 'left' ? -m.w / 2 + 4 : l.align === 'right' ? m.w / 2 - 4 : 0;
    if (l.box) {
      x.save(); x.shadowColor = 'transparent'; x.fillStyle = l.boxColor; x.beginPath(); const p = l.size * 0.3; x.roundRect(-m.w / 2 - p, -m.h / 2 - p * 0.6, m.w + p * 2, m.h + p * 1.2, l.size * 0.25); x.fill(); x.restore();
    }
    if (l.glow) { x.shadowColor = l.glow; x.shadowBlur = l.size * 0.45; x.shadowOffsetX = 0; x.shadowOffsetY = 0; }
    m.lines.forEach((s, i) => {
      const y = -m.h / 2 + m.lh * (i + 0.5) + (l.stroke ? l.strokeW / 2 : 0);
      if (l.stroke && l.strokeW > 0) { x.lineWidth = l.strokeW * 2; x.strokeStyle = l.strokeColor; x.lineJoin = 'round'; x.strokeText(s, ax, y); if (!l.glow) x.shadowColor = 'transparent'; }
      x.fillStyle = fillStyle(x, l, m.w, m.h, l.color, l.color2);
      x.fillText(s, ax, y);
    });
  }
  x.restore();
}
// ---------- advanced shapes ----------
const fillKind = (l) => l.fillType || (l.gradient ? 'linear' : 'solid');
function shapeFill(x, l, w, h) {
  const k = fillKind(l);
  if (k === 'linear' || k === 'three') {
    const a = ((l.gradAngle ?? 90) * Math.PI) / 180, dx = Math.cos(a) * w / 2, dy = Math.sin(a) * h / 2;
    const g = x.createLinearGradient(-dx, -dy, dx, dy);
    g.addColorStop(0, l.color); if (k === 'three') g.addColorStop(0.5, l.color3 || '#ffb13d'); g.addColorStop(1, l.color2);
    return g;
  }
  if (k === 'radial') {
    const g = x.createRadialGradient(-w * 0.15, -h * 0.2, 0, 0, 0, Math.max(w, h) * 0.62);
    g.addColorStop(0, l.color); g.addColorStop(1, l.color2);
    return g;
  }
  return l.color;
}
function drawShape(x, l) {
  const w = l.w, h = l.h, fx = l.sfx || {};
  const path = shapePath2D(l.shape, w, h, Object.assign({ radius: l.radius, points: l.points }, l.sp || {}));
  const filled = l.fill !== false;
  const shadowState = [x.shadowColor, x.shadowBlur, x.shadowOffsetX, x.shadowOffsetY];
  const noShadow = () => { x.shadowColor = 'transparent'; x.shadowBlur = 0; };
  // long (flat-design) shadow, always pointing down-right on the picture
  if (fx.long > 0) {
    const n = Math.round(Math.max(w, h) * fx.long), lp = new Path2D(), a = (-l.rot * Math.PI) / 180;
    const ux = Math.cos(a) - Math.sin(a), uy = Math.sin(a) + Math.cos(a);
    for (let i = 1; i <= n; i += 1.5) lp.addPath(path, new DOMMatrix().translate(ux * i / Math.SQRT2, uy * i / Math.SQRT2));
    x.save(); noShadow(); x.fillStyle = fx.longColor || 'rgba(0,0,0,0.35)'; x.fill(lp); x.restore();
  }
  // sticker: thick white outline behind the shape
  if (fx.sticker) { x.save(); x.lineJoin = 'round'; x.lineWidth = Math.max(6, Math.min(w, h) * 0.08); x.strokeStyle = fx.stickerColor || '#ffffff'; x.stroke(path); x.restore(); noShadow(); }
  if (filled) {
    if (fillKind(l) === 'photo' && l.fillSrc) {
      const im = image(l.fillSrc);
      x.save(); x.clip(path, 'evenodd');
      if (ready(im)) { const k = Math.max(w / im.naturalWidth, h / im.naturalHeight); x.drawImage(im, -im.naturalWidth * k / 2, -im.naturalHeight * k / 2, im.naturalWidth * k, im.naturalHeight * k); }
      else { x.fillStyle = '#3a3346'; x.fillRect(-w / 2, -h / 2, w, h); }
      x.restore();
    } else { x.fillStyle = shapeFill(x, l, w, h); x.fill(path, 'evenodd'); }
  }
  noShadow();
  if (filled && (fx.inner > 0 || fx.bevel > 0 || fx.glass)) {
    x.save();
    x.clip(path, 'evenodd');
    if (fx.inner > 0) {
      // inner shadow: a big frame around the shape casts its shadow inwards
      const hole = new Path2D(); hole.rect(-w * 2, -h * 2, w * 4, h * 4); hole.addPath(path);
      x.shadowColor = `rgba(0,0,0,${0.75 * fx.inner})`; x.shadowBlur = Math.min(w, h) * 0.12 * fx.inner + 2; x.shadowOffsetX = 0; x.shadowOffsetY = Math.min(w, h) * 0.04 * fx.inner;
      x.fillStyle = '#000'; x.fill(hole, 'evenodd');
      noShadow();
    }
    if (fx.bevel > 0) {
      const g = x.createLinearGradient(0, -h / 2, 0, h / 2);
      g.addColorStop(0, `rgba(255,255,255,${0.55 * fx.bevel})`); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${0.45 * fx.bevel})`);
      x.fillStyle = g; x.fillRect(-w / 2, -h / 2, w, h);
      x.lineWidth = Math.max(2, Math.min(w, h) * 0.05 * fx.bevel); x.strokeStyle = `rgba(255,255,255,${0.35 * fx.bevel})`;
      x.save(); x.translate(0, x.lineWidth / 3); x.stroke(path); x.restore();
    }
    if (fx.glass) {
      const g = x.createLinearGradient(0, -h / 2, 0, h * 0.1);
      g.addColorStop(0, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0.04)');
      x.fillStyle = g; x.beginPath(); x.ellipse(0, -h * 0.28, w * 0.62, h * 0.34, 0, 0, Math.PI * 2); x.fill();
    }
    x.restore();
  }
  if (l.strokeW > 0) {
    x.lineWidth = l.strokeW; x.lineJoin = 'round';
    x.strokeStyle = l.strokeGrad ? (() => { const g = x.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, l.strokeColor); g.addColorStop(1, l.strokeColor2 || l.color2); return g; })() : l.strokeColor;
    if (l.dash) x.setLineDash([l.strokeW * 2.5, l.strokeW * 1.6]);
    if (fx.neon) { x.shadowColor = l.strokeColor; x.shadowBlur = l.strokeW * 4; x.stroke(path); x.stroke(path); noShadow(); x.lineWidth = Math.max(1, l.strokeW * 0.35); x.strokeStyle = '#ffffff'; }
    else if (!filled) { [x.shadowColor, x.shadowBlur, x.shadowOffsetX, x.shadowOffsetY] = shadowState; }
    x.stroke(path);
    x.setLineDash([]);
  }
}
const SHAPE_STYLES = {
  Flat: (l) => { l.fillType = 'solid'; l.sfx = {}; l.strokeW = 0; l.fill = true; l.shadow.on = false; },
  Gradient: (l) => { l.fillType = 'linear'; l.gradAngle = 45; l.sfx = {}; l.strokeW = 0; l.fill = true; },
  Radial: (l) => { l.fillType = 'radial'; l.sfx = {}; l.strokeW = 0; l.fill = true; },
  '3D bevel': (l) => { l.fill = true; if (fillKind(l) === 'solid') l.fillType = 'linear'; l.sfx = { bevel: 0.8 }; l.shadow = { on: true, color: '#000000', blur: 22, x: 0, y: 10, alpha: 0.45 }; },
  Glass: (l) => { l.fill = true; l.fillType = 'linear'; l.gradAngle = 90; l.sfx = { glass: true, inner: 0.25 }; l.strokeW = Math.max(2, Math.min(l.w, l.h) * 0.015); l.strokeColor = 'rgba(255,255,255,0.7)'; l.opacity = 0.9; },
  Neon: (l) => { l.fill = false; l.sfx = { neon: true }; l.strokeW = Math.max(4, Math.min(l.w, l.h) * 0.03); l.strokeColor = l.color; l.shadow.on = false; },
  Outline: (l) => { l.fill = false; l.sfx = {}; l.strokeW = Math.max(3, Math.min(l.w, l.h) * 0.03); l.strokeColor = l.color; },
  Sticker: (l) => { l.fill = true; l.sfx = { sticker: true }; l.shadow = { on: true, color: '#000000', blur: 16, x: 0, y: 8, alpha: 0.4 }; },
  'Long shadow': (l) => { l.fill = true; l.sfx = { long: 0.35 }; l.shadow.on = false; },
  'Inner shadow': (l) => { l.fill = true; l.sfx = { inner: 0.8 }; },
  'Soft shadow': (l) => { l.fill = true; l.sfx = {}; l.shadow = { on: true, color: '#000000', blur: 40, x: 0, y: 18, alpha: 0.5 }; }
};
function shapeStylePreview(l, name) {
  const c = el('canvas', { width: 56, height: 44 });
  const t = JSON.parse(JSON.stringify(l));
  SHAPE_STYLES[name](t);
  const x = c.getContext('2d');
  const k = Math.min(36 / t.w, 30 / t.h);
  x.translate(28, 21); x.scale(k, k);
  t.x = 0; t.y = 0; t.rot = 0; t.scale = 1;
  try { x.save(); if (t.shadow && t.shadow.on) { x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = t.shadow.blur * k * 4; x.shadowOffsetY = t.shadow.y * k * 4; } drawShape(x, t); x.restore(); } catch (e) {}
  return c;
}

// whole-picture effects (Paint 3D "Effects" + lighting)
function applyFx(x) {
  const f = doc.fx, c = x.canvas;
  const filter = EFFECTS[f.preset] || '';
  if (filter || f.glow > 0) {
    const tmp = document.createElement('canvas'); tmp.width = c.width; tmp.height = c.height;
    tmp.getContext('2d').drawImage(c, 0, 0);
    if (filter) { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.filter = filter; x.drawImage(tmp, 0, 0); x.restore(); }
    if (f.glow > 0) { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'screen'; x.globalAlpha = f.glow; x.filter = `blur(${Math.max(c.width, c.height) / 90}px) brightness(1.2)`; x.drawImage(filter ? c : tmp, 0, 0); x.restore(); }
  }
  if (f.light && f.light.on) {
    const a = (f.light.angle * Math.PI) / 180, r = Math.hypot(doc.w, doc.h) / 2;
    const g = x.createLinearGradient(doc.w / 2 + Math.cos(a) * r, doc.h / 2 - Math.sin(a) * r, doc.w / 2 - Math.cos(a) * r, doc.h / 2 + Math.sin(a) * r);
    const [lr, lg, lb] = hexRgb(f.light.color);
    g.addColorStop(0, `rgba(${lr},${lg},${lb},${f.light.amount})`); g.addColorStop(1, 'rgba(0,0,0,' + f.light.amount * 0.6 + ')');
    x.save(); x.globalCompositeOperation = 'soft-light'; x.fillStyle = g; x.fillRect(0, 0, doc.w, doc.h); x.restore();
  }
  if (f.vignette > 0) {
    const g = x.createRadialGradient(doc.w / 2, doc.h / 2, Math.min(doc.w, doc.h) * 0.35, doc.w / 2, doc.h / 2, Math.hypot(doc.w, doc.h) / 2);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${f.vignette})`);
    x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(0, 0, doc.w, doc.h); x.restore();
  }
}
function renderDoc(x, scale = 1) {
  x.save();
  drawBg(x);
  for (const l of doc.layers) drawLayer(x, l, scale);
  x.restore();
  applyFx(x);
}

let full;
function draw() {
  if (!open || !doc) return;
  const W = wrap.clientWidth, H = wrap.clientHeight, dpr = devicePixelRatio;
  if (stage.width !== Math.round(W * dpr) || stage.height !== Math.round(H * dpr)) { stage.width = Math.round(W * dpr); stage.height = Math.round(H * dpr); }
  if (!full || full.width !== doc.w || full.height !== doc.h) { full = document.createElement('canvas'); full.width = doc.w; full.height = doc.h; }
  const fx = full.getContext('2d');
  fx.clearRect(0, 0, doc.w, doc.h);
  renderDoc(fx);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0d0b11';
  ctx.fillRect(0, 0, stage.width, stage.height);
  ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * ox, dpr * oy);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 30 / zoom; ctx.fillStyle = '#2a2730'; ctx.fillRect(0, 0, doc.w, doc.h);
  ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, doc.w, doc.h); ctx.clip();
  const cs = 16 / zoom;
  ctx.fillStyle = '#35313c';
  for (let yy = 0, r = 0; yy < doc.h; yy += cs, r++) for (let xx = (r % 2) * cs; xx < doc.w; xx += cs * 2) ctx.fillRect(xx, yy, cs, cs);
  ctx.restore();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(full, 0, 0);
  const l = cur();
  if (l && l.type === 'flip' && l.onion !== false && l.frames.length > 1 && !playing) {
    const i = flipIndex(l), n = l.frames.length;
    ctx.save(); ctx.globalAlpha = 0.28; ctx.filter = 'sepia(1) hue-rotate(-50deg) saturate(4)'; ctx.drawImage(flipCanvas(l, l.frames[(i - 1 + n) % n]), 0, 0);
    if (n > 2) { ctx.globalAlpha = 0.16; ctx.filter = 'sepia(1) hue-rotate(160deg) saturate(4)'; ctx.drawImage(flipCanvas(l, l.frames[(i + 1) % n]), 0, 0); }
    ctx.restore();
  }
  if (l && l.type !== 'paint' && tool === 'select') {
    const s = l.scale ?? 1, w = l.w * s, h = l.h * s;
    ctx.save();
    ctx.translate(l.x, l.y); ctx.rotate((l.rot * Math.PI) / 180);
    ctx.strokeStyle = '#ff3d6b'; ctx.lineWidth = 1.5 / zoom;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    const hs = 9 / zoom;
    ctx.fillStyle = '#fff';
    for (const [hx, hy] of handlePts(w, h)) { ctx.beginPath(); ctx.rect(hx - hs / 2, hy - hs / 2, hs, hs); ctx.fill(); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, -h / 2); ctx.lineTo(0, -h / 2 - 30 / zoom); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -h / 2 - 30 / zoom, 6 / zoom, 0, Math.PI * 2); ctx.fillStyle = '#ff3d6b'; ctx.fill();
    if (l.type === 'obj3d') { ctx.beginPath(); ctx.arc(w / 2 + 22 / zoom, 0, 8 / zoom, 0, Math.PI * 2); ctx.fillStyle = '#7b2ff7'; ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `${11 / zoom}px Segoe UI`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('3D', w / 2 + 22 / zoom, 0); }
    ctx.restore();
  }
  if (guides.length) { ctx.strokeStyle = '#ff3d6b'; ctx.lineWidth = 1 / zoom; ctx.setLineDash([4 / zoom, 3 / zoom]); ctx.beginPath(); for (const g of guides) { if (g.v != null) { ctx.moveTo(g.v, -20); ctx.lineTo(g.v, doc.h + 20); } else { ctx.moveTo(-20, g.h); ctx.lineTo(doc.w + 20, g.h); } } ctx.stroke(); ctx.setLineDash([]); }
  if (cropRect) { const [a, b] = cropRect; ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.beginPath(); ctx.rect(0, 0, doc.w, doc.h); ctx.rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); ctx.fill('evenodd'); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 / zoom; ctx.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); ctx.restore(); }
  if (doodlePts && doodlePts.length > 1) { ctx.save(); ctx.strokeStyle = '#7b2ff7'; ctx.lineWidth = 4 / zoom; ctx.lineJoin = 'round'; ctx.beginPath(); doodlePts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.stroke(); ctx.restore(); }
  if (brushPos && (tool === 'brush' || tool === 'eraser')) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1 / zoom; ctx.beginPath(); ctx.arc(brushPos[0], brushPos[1], Math.max(1, brush.size / 2), 0, Math.PI * 2); ctx.stroke(); ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.arc(brushPos[0], brushPos[1], Math.max(1, brush.size / 2) + 1 / zoom, 0, Math.PI * 2); ctx.stroke(); }
  const z = $('#labZoom'); if (z) z.textContent = Math.round(zoom * 100) + '%';
  if (ANIM()) drawTimeline();
}
const handlePts = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];

function fit() {
  const W = wrap.clientWidth, H = wrap.clientHeight;
  zoom = Math.min((W - 60) / doc.w, (H - 60) / doc.h);
  ox = (W - doc.w * zoom) / 2; oy = (H - doc.h * zoom) / 2;
  draw();
}

// ---------- brushes ----------
function stroke(l, a, b, pressure = 1) {
  const c = l.id === '__prev' ? brushCanvases.get('__prev') : l.type === 'flip' ? flipCanvas(l, flipFrame(l)) : paintCanvas(l), x = c.getContext('2d');
  const t = tool === 'eraser' ? 'eraser' : brush.type, s = brush.size * pressure;
  x.save();
  x.globalCompositeOperation = t === 'eraser' ? 'destination-out' : t === 'highlighter' || t === 'watercolor' ? 'multiply' : 'source-over';
  x.globalAlpha = brush.opacity;
  x.strokeStyle = x.fillStyle = brush.color; x.lineCap = 'round'; x.lineJoin = 'round';
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 0.01;
  const line = (w) => { x.lineWidth = w; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); };
  switch (t) {
    case 'eraser': x.globalAlpha = 1; x.shadowColor = 'rgba(0,0,0,1)'; x.shadowBlur = (1 - brush.hardness) * s; line(s); break;
    case 'marker': x.shadowColor = brush.color; x.shadowBlur = (1 - brush.hardness) * s * 0.6; line(s); break;
    case 'pen': line(Math.max(1, s * clamp(1.4 - len / 40, 0.35, 1.4))); break;
    case 'calligraphy': {
      const nx = Math.cos(-Math.PI / 4) * s / 2, ny = Math.sin(-Math.PI / 4) * s / 2;
      x.beginPath(); x.moveTo(a[0] - nx, a[1] - ny); x.lineTo(a[0] + nx, a[1] + ny); x.lineTo(b[0] + nx, b[1] + ny); x.lineTo(b[0] - nx, b[1] - ny); x.closePath(); x.fill();
      break;
    }
    case 'oil': {
      const px = -dy / len, py = dx / len;
      for (let i = 0; i < 9; i++) {
        const o = (i / 8 - 0.5) * s, j = (Math.sin(i * 12.9898) * 0.5) * 0.25;
        x.globalAlpha = brush.opacity * (0.55 + 0.45 * Math.abs(Math.sin(i * 3.1)));
        x.lineWidth = s / 7; x.beginPath(); x.moveTo(a[0] + px * o, a[1] + py * o); x.lineTo(b[0] + px * (o + j), b[1] + py * (o + j)); x.stroke();
      }
      break;
    }
    case 'watercolor': x.globalAlpha = brush.opacity * 0.09; x.shadowColor = brush.color; x.shadowBlur = s * 0.5; line(s); line(s * 0.6); break;
    case 'pencil': for (let i = 0; i < 3; i++) { x.globalAlpha = brush.opacity * (0.25 + Math.random() * 0.35); x.lineWidth = Math.max(0.8, s * 0.6); x.beginPath(); x.moveTo(a[0] + Math.random() - 0.5, a[1] + Math.random() - 0.5); x.lineTo(b[0] + Math.random() - 0.5, b[1] + Math.random() - 0.5); x.stroke(); } break;
    case 'crayon': {
      const n = Math.ceil(len / 1.5) * Math.ceil(s / 3);
      for (let i = 0; i < n; i++) { const u = Math.random(), r = (Math.random() - 0.5) * s, ang = Math.random() * 6.283; x.globalAlpha = brush.opacity * (0.2 + Math.random() * 0.6); x.fillRect(a[0] + dx * u + Math.cos(ang) * r * 0.5, a[1] + dy * u + Math.sin(ang) * r * 0.5, 1.6, 1.6); }
      break;
    }
    case 'spray': {
      const n = Math.ceil(s * 1.2);
      for (let i = 0; i < n; i++) { const r = Math.sqrt(Math.random()) * s / 2, ang = Math.random() * 6.283; x.fillRect(b[0] + Math.cos(ang) * r, b[1] + Math.sin(ang) * r, 1.4, 1.4); }
      break;
    }
    case 'pixel': {
      const g = Math.max(2, Math.round(s));
      const steps = Math.ceil(len / (g / 2));
      for (let i = 0; i <= steps; i++) { const u = i / steps; x.fillRect(Math.floor((a[0] + dx * u) / g) * g, Math.floor((a[1] + dy * u) / g) * g, g, g); }
      break;
    }
    case 'highlighter': x.globalAlpha = brush.opacity * 0.35; x.lineCap = 'square'; line(s); break;
    case 'neon': x.shadowColor = brush.color; x.shadowBlur = s * 2.5; line(s); x.strokeStyle = '#ffffff'; x.shadowBlur = 0; line(s * 0.35); break;
    default: line(s);
  }
  x.restore();
  c.__dirty = true;
}
// Paint bucket: fill the area of similar colour (as seen on the picture) into a brush layer
function bucket(p) {
  if (doc.w * doc.h > 4096 * 4096) { toast('Fill works on pictures up to 4096×4096'); return; }
  const fx = full.getContext('2d', { willReadFrequently: true });
  const W = doc.w, H = doc.h, d = fx.getImageData(0, 0, W, H).data;
  const sx = Math.floor(p[0]), sy = Math.floor(p[1]);
  if (sx < 0 || sy < 0 || sx >= W || sy >= H) return;
  const i0 = (sy * W + sx) * 4, r0 = d[i0], g0 = d[i0 + 1], b0 = d[i0 + 2], a0 = d[i0 + 3];
  const tol = (brush.fillTol ?? 32) ** 2 * 3;
  const seen = new Uint8Array(W * H), stack = [sy * W + sx];
  const l = paintLayer('Fill');
  const out = new ImageData(W, H), od = out.data;
  const [cr, cg, cb] = hexRgb(brush.color);
  while (stack.length) {
    const i = stack.pop();
    if (seen[i]) continue;
    const j = i * 4, dr = d[j] - r0, dg = d[j + 1] - g0, db = d[j + 2] - b0, da = d[j + 3] - a0;
    if (dr * dr + dg * dg + db * db + da * da > tol) continue;
    seen[i] = 1; od[j] = cr; od[j + 1] = cg; od[j + 2] = cb; od[j + 3] = 255 * brush.opacity;
    const x = i % W;
    if (x > 0) stack.push(i - 1); if (x < W - 1) stack.push(i + 1); if (i >= W) stack.push(i - W); if (i < W * (H - 1)) stack.push(i + W);
  }
  const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; tmp.getContext('2d').putImageData(out, 0, 0);
  const c = paintCanvas(l); const x = c.getContext('2d'); x.drawImage(tmp, 0, 0);
  // grow the fill a few pixels *underneath* existing paint so soft/anti-aliased edges don't leave a halo
  x.save();
  x.globalCompositeOperation = 'destination-over';
  for (let r = 1; r <= 4; r++) for (let a = 0; a < 8; a++) x.drawImage(tmp, Math.round(Math.cos(a * Math.PI / 4) * r), Math.round(Math.sin(a * Math.PI / 4) * r));
  x.restore();
  c.__dirty = true;
  commit('Fill'); draw(); renderLayers();
}

// ---------- interaction ----------
let drag = null, guides = [], brushPos = null, cropRect = null, doodlePts = null, space = false, pickTarget = null, prevTool = null, nudgeT;
const toDoc = (e) => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left - ox) / zoom, (e.clientY - r.top - oy) / zoom]; };
const toLocal = (l, p) => { const a = (-l.rot * Math.PI) / 180, dx = p[0] - l.x, dy = p[1] - l.y; return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]; };
function hit(p) {
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const l = doc.layers[i];
    if (!l.visible || l.locked || l.type === 'paint' || l.type === 'flip') continue;
    const [u, v] = toLocal(l, p), s = l.scale ?? 1;
    if (Math.abs(u) <= (l.w * s) / 2 && Math.abs(v) <= (l.h * s) / 2) return l;
  }
  return null;
}
function paintLayer(name) {
  let l = cur();
  if (l && l.type === 'flip') return l;
  if (!l || l.type !== 'paint') {
    l = baseLayer('paint', { name: name || (BRUSHES[brush.type] ? BRUSHES[brush.type].label : 'Brush') + ' ' + (doc.layers.filter((x) => x.type === 'paint').length + 1) });
    doc.layers.push(l); sel = l.id; renderLayers(); renderSide();
  }
  return l;
}
function onDown(e) {
  if (e.button === 1 || (e.button === 0 && space)) { drag = { pan: true, sx: e.clientX, sy: e.clientY, ox, oy }; stage.setPointerCapture(e.pointerId); return; }
  if (e.button !== 0) return;
  const p = toDoc(e);
  stage.setPointerCapture(e.pointerId);
  if (tool === 'brush' || tool === 'eraser') {
    const l = paintLayer();
    stroke(l, p, [p[0] + 0.01, p[1]], e.pressure || 1);
    drag = { paint: l, last: p };
    draw(); return;
  }
  if (tool === 'fill') { bucket(p); return; }
  if (tool === 'text') { addText({ x: p[0], y: p[1] }); setTool('select'); return; }
  if (tool === 'shape') { drag = { newShape: true, start: p }; return; }
  if (tool === 'crop') { cropRect = [p, p]; drag = { crop: true }; return; }
  if (tool === 'doodle') { doodlePts = [p]; drag = { doodle: true }; return; }
  if (tool === 'picker') { pickColor(p); return; }
  const l = cur();
  if (l && l.type !== 'paint' && !l.locked) {
    const [u, v] = toLocal(l, p), tol = 10 / zoom, s = l.scale ?? 1, w = l.w * s, h = l.h * s;
    if (Math.hypot(u, v + h / 2 + 30 / zoom) < tol * 1.3) { drag = { rot: l }; return; }
    if (l.type === 'obj3d' && Math.hypot(u - (w / 2 + 22 / zoom), v) < tol * 1.3) { drag = { spin: l, sx: e.clientX, sy: e.clientY, o: [l.rx || 0, l.ry || 0] }; return; }
    const hi = handlePts(w, h).findIndex(([hx, hy]) => Math.abs(u - hx) < tol && Math.abs(v - hy) < tol);
    if (hi >= 0) { drag = { resize: l, hi, o: { x: l.x, y: l.y, w: l.w, h: l.h, size: l.size, s } }; return; }
    if (l.type === 'obj3d' && e.altKey && Math.abs(u) <= w / 2 && Math.abs(v) <= h / 2) { drag = { spin: l, sx: e.clientX, sy: e.clientY, o: [l.rx || 0, l.ry || 0] }; return; }
    if (l.type === 'image' && l.mask && e.ctrlKey && Math.abs(u) <= w / 2 && Math.abs(v) <= h / 2) { drag = { inner: l, sx: p[0], sy: p[1], o: [l.fx || 0, l.fy || 0] }; return; }
  }
  const h = hit(p);
  sel = h ? h.id : null;
  if (h) panel = null;
  renderLayers(); renderSide();
  if (h) drag = { move: h, start: p, o: [h.x, h.y] };
  draw();
}
function snapMove(l, nx, ny, off) {
  guides = [];
  if (off) return [nx, ny];
  const s = l.scale ?? 1, hw = (l.w * s) / 2, hh = (l.h * s) / 2, snap = 7 / zoom;
  const xs = [0, doc.w / 2, doc.w], ys = [0, doc.h / 2, doc.h];
  for (const o of doc.layers) { if (o === l || !o.visible || o.type === 'paint') continue; const os = o.scale ?? 1; xs.push(o.x, o.x - (o.w * os) / 2, o.x + (o.w * os) / 2); ys.push(o.y, o.y - (o.h * os) / 2, o.y + (o.h * os) / 2); }
  let bx = null, by = null;
  for (const [d, edge] of [[0, nx], [-hw, nx - hw], [hw, nx + hw]]) for (const gx of xs) if (Math.abs(edge - gx) < snap && (bx == null || Math.abs(edge - gx) < bx.dist)) bx = { dist: Math.abs(edge - gx), v: gx - d, g: gx };
  for (const [d, edge] of [[0, ny], [-hh, ny - hh], [hh, ny + hh]]) for (const gy of ys) if (Math.abs(edge - gy) < snap && (by == null || Math.abs(edge - gy) < by.dist)) by = { dist: Math.abs(edge - gy), v: gy - d, g: gy };
  if (bx) { nx = bx.v; guides.push({ v: bx.g }); }
  if (by) { ny = by.v; guides.push({ h: by.g }); }
  return [nx, ny];
}
function onMove(e) {
  const p = toDoc(e);
  brushPos = p;
  if (!drag) { if (tool === 'brush' || tool === 'eraser') draw(); return; }
  if (drag.pan) { ox = drag.ox + e.clientX - drag.sx; oy = drag.oy + e.clientY - drag.sy; draw(); return; }
  if (drag.paint) { stroke(drag.paint, drag.last, p, e.pressure || 1); drag.last = p; draw(); return; }
  if (drag.newShape) { drag.end = p; draw(); ctx.save(); ctx.strokeStyle = '#ff3d6b'; ctx.lineWidth = 2 / zoom; ctx.setLineDash([6 / zoom, 4 / zoom]); const a = drag.start; ctx.strokeRect(Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.abs(p[0] - a[0]), Math.abs(p[1] - a[1])); ctx.restore(); return; }
  if (drag.crop) { cropRect[1] = p; draw(); return; }
  if (drag.doodle) { const last = doodlePts[doodlePts.length - 1]; if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 3 / zoom) doodlePts.push(p); draw(); return; }
  if (drag.move) { const l = drag.move; [l.x, l.y] = snapMove(l, drag.o[0] + p[0] - drag.start[0], drag.o[1] + p[1] - drag.start[1], e.altKey); draw(); renderProps(true); return; }
  if (drag.inner) { const l = drag.inner; l.fx = drag.o[0] + p[0] - drag.sx; l.fy = drag.o[1] + p[1] - drag.sy; draw(); return; }
  if (drag.spin) { const l = drag.spin; l.ry = Math.round(drag.o[1] + (e.clientX - drag.sx) * 0.6); l.rx = Math.round(drag.o[0] + (e.clientY - drag.sy) * 0.6); draw(); renderProps(true); return; }
  if (drag.rot) {
    const l = drag.rot;
    let a = (Math.atan2(p[1] - l.y, p[0] - l.x) * 180) / Math.PI + 90;
    if (a > 180) a -= 360;
    if (e.shiftKey) a = Math.round(a / 15) * 15;
    l.rot = Math.round(a * 10) / 10; draw(); renderProps(true); return;
  }
  if (drag.resize) {
    const l = drag.resize, o = drag.o;
    const [u, v] = toLocal({ ...l, x: o.x, y: o.y }, p);
    const sx = [-1, 1, 1, -1][drag.hi], sy = [-1, -1, 1, 1][drag.hi];
    const ow = o.w * o.s, oh = o.h * o.s;
    let w = Math.max(8, u * sx + ow / 2), h = Math.max(8, v * sy + oh / 2);
    const keep = ['text', 'image', 'obj3d'].includes(l.type) ? !e.shiftKey : e.shiftKey;
    if (keep) { const k = Math.max(w / ow, h / oh); w = ow * k; h = oh * k; }
    if (l.type === 'text') l.size = Math.max(4, Math.round(o.size * (w / ow)));
    else { l.w = w / o.s; l.h = h / o.s; }
    const a = (l.rot * Math.PI) / 180, dw = (w - ow) / 2 * sx, dh = ((l.type === 'text' ? oh * (w / ow) : h) - oh) / 2 * sy;
    l.x = o.x + dw * Math.cos(a) - dh * Math.sin(a); l.y = o.y + dw * Math.sin(a) + dh * Math.cos(a);
    draw(); renderProps(true);
  }
}
function onUp() {
  if (!drag) return;
  const d = drag; drag = null; guides = [];
  if (d.newShape) {
    const a = d.start, b = d.end;
    let w = b ? Math.abs(b[0] - a[0]) : 0, h = b ? Math.abs(b[1] - a[1]) : 0;
    let cx = b ? (a[0] + b[0]) / 2 : a[0], cy = b ? (a[1] + b[1]) / 2 : a[1];
    if (w < 6 || h < 6) { w = doc.w * 0.22; h = shapeKind === 'line' ? w * 0.1 : w; cx = a[0]; cy = a[1]; }
    addShape(shapeKind, { x: cx, y: cy, w, h });
    setTool('select');
    return;
  }
  if (d.crop) { applyCrop(); return; }
  if (d.doodle) { finishDoodle(); return; }
  if (d.pan) return;
  commit(d.paint ? 'Brush stroke' : d.move ? 'Move' : d.rot ? 'Rotate' : d.resize ? 'Resize' : d.spin ? '3D rotate' : 'Edit');
  renderProps(); draw(); renderLayers();
}
function pickColor(p) {
  const d = full.getContext('2d', { willReadFrequently: true }).getImageData(clamp(Math.round(p[0]), 0, doc.w - 1), clamp(Math.round(p[1]), 0, doc.h - 1), 1, 1).data;
  const hex = '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
  if (pickTarget) { pickTarget(hex); pickTarget = null; } else { brush.color = hex; toast('Color ' + hex); }
  setTool(prevTool && prevTool !== 'picker' ? prevTool : 'select'); renderSide(); draw();
}
function applyCrop() {
  const [a, b] = cropRect; cropRect = null;
  const x0 = Math.round(clamp(Math.min(a[0], b[0]), 0, doc.w)), y0 = Math.round(clamp(Math.min(a[1], b[1]), 0, doc.h));
  const x1 = Math.round(clamp(Math.max(a[0], b[0]), 0, doc.w)), y1 = Math.round(clamp(Math.max(a[1], b[1]), 0, doc.h));
  if (x1 - x0 < 16 || y1 - y0 < 16) { draw(); toast('Drag a bigger area to crop'); return; }
  for (const l of doc.layers) {
    if (l.type === 'paint') { const c = paintCanvas(l), n = document.createElement('canvas'); n.width = x1 - x0; n.height = y1 - y0; n.getContext('2d').drawImage(c, -x0, -y0); l.data = n.toDataURL(); brushCanvases.delete(l.id); }
    else { l.x -= x0; l.y -= y0; }
  }
  doc.w = x1 - x0; doc.h = y1 - y0;
  commit('Crop'); setTool('select'); refreshAll(); fit();
}
function finishDoodle() {
  const pts = doodlePts; doodlePts = null;
  if (!pts || pts.length < 6) { draw(); toast('Draw a closed outline to make a 3D doodle'); return; }
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const s = Math.max(maxX - minX, maxY - minY) || 1;
  const step = Math.max(1, Math.floor(pts.length / 120));
  const norm = pts.filter((_, i) => i % step === 0).map(([x, y]) => [+((x - (minX + maxX) / 2) / s).toFixed(4), +(-(y - (minY + maxY) / 2) / s).toFixed(4)]);
  add3D('doodle', { x: (minX + maxX) / 2, y: (minY + maxY) / 2, w: (maxX - minX) * 1.25 + 20, h: (maxY - minY) * 1.25 + 20, params: { points: norm, depth: 0.22, soft: doodleSoft }, material: { color: brush.color, metalness: 0.05, roughness: 0.45 }, name: doodleSoft ? 'Soft doodle' : 'Sharp doodle' });
  setTool('doodle');
}

// ---------- layer creation ----------
function add(l, label) { doc.layers.push(l); sel = l.id; commit(label || 'Add ' + l.name); refreshAll(); }
function addText(extra = {}, style) {
  const st = style || {};
  const size = Math.round(Math.min(doc.w, doc.h) * (st.size || 0.12));
  add(baseLayer('text', Object.assign({ name: 'Text', text: st.label === 'Body text' ? 'Write something here' : 'Your text', font: st.font || 'Arial Black', size, bold: st.bold ?? true, italic: !!st.italic, align: 'center', color: st.color || '#ffffff', color2: st.color2 || '#ffb13d', gradient: !!st.gradient, gradAngle: 90, stroke: st.stroke ?? true, strokeW: Math.max(1, Math.round(size / 16)), strokeColor: st.strokeColor || '#000000', spacing: 0, lineHeight: 1.1, box: !!st.box, boxColor: st.box || '#ff3d6b', glow: st.glow || null, shadow: { on: !st.shadowOff && !st.glow, color: '#000000', blur: 18, x: 0, y: 6, alpha: 0.55 } }, extra)), 'Add text');
}
function addShape(kind, extra = {}) {
  const pal = brand().colors;
  add(baseLayer('shape', Object.assign({ name: (SHAPE_LIB[kind] || SHAPE_LIB.rect).label, shape: kind, color: pal[1] || '#ff3d6b', color2: pal[2] || '#7b2ff7', gradient: false, gradAngle: 0, fill: true, strokeW: 0, strokeColor: '#ffffff', radius: kind === 'rect' ? 24 : 0, points: 5 }, extra)), 'Add shape');
}
async function add3D(kind, extra = {}) {
  await load3D();
  const d = Math.min(doc.w, doc.h) * 0.35;
  const params = kind === 'text' ? { text: 'Nitvi', depth: 0.3, bevel: 0.03, font: 'helvetiker' } : kind === 'cube' ? { bevel: 0.08 } : {};
  add(baseLayer('obj3d', Object.assign({ name: SHAPES3D[kind] || '3D', kind, params, material: { color: brand().colors[1] || '#ff3d6b', metalness: 0.15, roughness: 0.35 }, rx: kind === 'text' ? 0 : -20, ry: kind === 'text' ? -15 : 30, rz: 0, w: kind === 'text' ? d * 2 : d, h: d }, extra)), 'Add 3D ' + (SHAPES3D[kind] || 'object'));
  T3.objectReady({ type: kind, params: L(sel).params }).then(() => { obj3dCache.delete(sel); draw(); renderLayers(); });
}
async function addImages(paths, at) {
  for (const p of paths) {
    const im = image(p);
    await new Promise((r) => { if (ready(im)) r(); else { im.addEventListener('load', r, { once: true }); im.addEventListener('error', r, { once: true }); } });
    if (!ready(im)) { toast('Could not open ' + p.split(/[\\/]/).pop()); continue; }
    // dropping onto an empty photo frame fills the frame
    const frame = at && hit(at);
    if (frame && frame.type === 'image' && frame.mask) { frame.src = p; frame.fx = 0; frame.fy = 0; sel = frame.id; commit('Fill frame'); refreshAll(); continue; }
    const k = Math.min(1, (doc.w * 0.9) / im.naturalWidth, (doc.h * 0.9) / im.naturalHeight);
    add(baseLayer('image', { name: p.split(/[\\/]/).pop(), src: p, w: im.naturalWidth * k, h: im.naturalHeight * k, x: at ? at[0] : doc.w / 2, y: at ? at[1] : doc.h / 2, radius: 0, key: { on: false, color: '#00ff00', tol: 30, soft: 10 }, magic: { on: false, tol: 30, feather: 2 } }), 'Add photo');
  }
}
function addFrame(kind) {
  const d = Math.min(doc.w, doc.h) * 0.5;
  add(baseLayer('image', { name: 'Photo frame', src: null, mask: kind, w: kind === 'rect' ? d * 1.4 : d, h: d, radius: kind === 'rect' ? 24 : 0, frameW: 0, frameColor: '#ffffff', key: { on: false, color: '#00ff00', tol: 30, soft: 10 }, magic: { on: false, tol: 30, feather: 2 } }), 'Add frame');
  toast('Drop a photo onto the frame, or pick one in Properties. Ctrl+drag moves the photo inside.');
}
function addCharacter(preset, extra = {}) {
  const ch = preset === 'Random' ? randomChar() : defaultChar(preset);
  const h = doc.h * 0.62;
  add(baseLayer('char', Object.assign({ name: preset === 'Random' ? 'Character' : preset, char: ch, seed: Math.random() * 3, w: h * 0.62, h, y: doc.h * 0.62 }, extra)), 'Add character');
}
function addScene(kind) {
  const ex = doc.layers.find((l) => l.type === 'scene');
  if (ex) { ex.scene = kind; ex.name = SCENES[kind]; commit('Background'); refreshAll(); return; }
  const l = baseLayer('scene', { name: SCENES[kind], scene: kind, w: doc.w, h: doc.h, locked: true });
  doc.layers.unshift(l); sel = null; commit('Add background'); refreshAll();
}
function addFlip() {
  const l = baseLayer('flip', { name: 'Flip-book ' + (doc.layers.filter((x) => x.type === 'flip').length + 1), frames: [{ id: uid('fr'), data: null }], fps: 12, onion: true });
  add(l, 'Add flip-book');
  brush.type = 'marker'; brush.size = Math.max(6, Math.round(doc.h / 120)); brush.color = '#2b1d2e';
  setTool('brush');
  toast('Draw frame 1, then click + Frame and draw the next one. The faint red copy is the previous frame (onion skin).', 6000);
}
function flipGo(l, i) { setTime(((i + l.frames.length) % l.frames.length) / (l.fps || 12) + 0.0001); renderProps(); }
function flipAdd(l, copy) {
  snapshot();
  const i = flipIndex(l), fr = { id: uid('fr'), data: copy ? l.frames[i].data || null : null };
  if (copy) { const c = brushCanvases.get(l.id + '#' + l.frames[i].id); if (c) fr.data = c.toDataURL('image/png'); }
  l.frames.splice(i + 1, 0, fr);
  const need = l.frames.length / (l.fps || 12);
  if (doc.anim.duration < need) { doc.anim.duration = Math.ceil(need * 2) / 2; refreshDur(); }
  commit(copy ? 'Copy frame' : 'Add frame'); flipGo(l, i + 1); renderLayers();
}
function flipDelete(l) {
  if (l.frames.length < 2) { toast('A flip-book needs at least one frame'); return; }
  const i = flipIndex(l); l.frames.splice(i, 1); commit('Delete frame'); flipGo(l, Math.min(i, l.frames.length - 1)); renderLayers(); draw();
}
const COMIC = { 'POW!': ['#ffe14d', '#e74c3c'], 'BOOM!': ['#ff7a3d', '#ffe14d'], 'WOW!': ['#7df9ff', '#7b2ff7'], 'ZAP!': ['#fff36b', '#3498db'], 'BAM!': ['#ff3d6b', '#ffe14d'], 'OOPS!': ['#a8e6a1', '#e67e22'], 'LOL': ['#ffffff', '#ff3d6b'], 'YAY!': ['#ffd1f0', '#9b59b6'] };
function addComic(word) {
  const [fill, edge] = COMIC[word];
  const s = Math.min(doc.w, doc.h) * 0.3, cx = doc.w * (0.3 + Math.random() * 0.4), cy = doc.h * (0.25 + Math.random() * 0.2);
  doc.layers.push(baseLayer('shape', { name: word + ' burst', shape: 'burst', sp: { points: 18, inner: 0.72 }, x: cx, y: cy, w: s * 1.5, h: s, rot: -8, color: fill, color2: fill, fillType: 'solid', fill: true, strokeW: Math.max(4, s * 0.035), strokeColor: '#2b1d2e', sfx: { sticker: true }, shadow: { on: true, color: '#000000', blur: 18, x: 0, y: 10, alpha: 0.35 } }));
  addText({ name: word, text: word, x: cx, y: cy, rot: -8, font: 'Impact', bold: false, size: Math.round(s * 0.32), color: edge, color2: edge, gradient: false, stroke: true, strokeW: Math.max(2, s * 0.025), strokeColor: '#2b1d2e', shadow: { on: false, color: '#000', blur: 0, x: 0, y: 0, alpha: 0 } });
}
function addSticker(ch) {
  add(baseLayer('text', { name: 'Sticker ' + ch, text: ch, font: 'Segoe UI Emoji', size: Math.round(Math.min(doc.w, doc.h) * 0.18), bold: false, italic: false, align: 'center', color: '#ffffff', color2: '#fff', gradient: false, stroke: false, strokeW: 0, strokeColor: '#000', spacing: 0, lineHeight: 1, box: false, boxColor: '#000', shadow: { on: true, color: '#000000', blur: 14, x: 0, y: 6, alpha: 0.4 } }), 'Add sticker');
}
async function importImages() { const paths = await api.labOpenImages(); if (paths && paths.length) await addImages(paths); }
async function cameraPhoto() { const p = await captureFromCamera(); if (p) await addImages([p]); }
async function chooseFramePhoto(l) { const paths = await api.labOpenImages(); if (paths && paths[0]) { image(paths[0]); l.src = paths[0]; l.fx = 0; l.fy = 0; commit('Frame photo'); refreshAll(); } }
function duplicate() {
  const l = cur(); if (!l) return;
  if (l.type === 'paint') { const c = brushCanvases.get(l.id); if (c) l.data = c.toDataURL(); }
  const k = JSON.parse(JSON.stringify(l)); k.id = uid('lyr'); k.name = l.name + ' copy'; if (k.type !== 'paint') { k.x += 24; k.y += 24; }
  doc.layers.splice(doc.layers.indexOf(l) + 1, 0, k); sel = k.id; commit('Duplicate'); refreshAll();
}
function remove() {
  const l = cur(); if (!l) return;
  doc.layers = doc.layers.filter((x) => x !== l); sel = null; commit('Delete layer'); refreshAll();
}
function moveLayer(dir) {
  const l = cur(); if (!l) return;
  const i = doc.layers.indexOf(l), j = clamp(i + dir, 0, doc.layers.length - 1);
  if (i === j) return;
  doc.layers.splice(i, 1); doc.layers.splice(j, 0, l); commit('Reorder'); refreshAll();
}
function mergeDown() {
  const l = cur(); if (!l) return;
  const i = doc.layers.indexOf(l); if (i < 1) { toast('Nothing below to merge into'); return; }
  const below = doc.layers[i - 1];
  const c = document.createElement('canvas'); c.width = doc.w; c.height = doc.h;
  const x = c.getContext('2d'); drawLayer(x, below, 1); drawLayer(x, l, 1);
  const m = baseLayer('paint', { name: below.name + ' + ' + l.name, data: c.toDataURL() });
  doc.layers.splice(i - 1, 2, m); sel = m.id; commit('Merge down'); refreshAll();
}
function align(how) {
  const l = cur(); if (!l || l.type === 'paint') return;
  const s = l.scale ?? 1, hw = (l.w * s) / 2, hh = (l.h * s) / 2;
  if (how === 'cx') l.x = doc.w / 2; if (how === 'cy') l.y = doc.h / 2;
  if (how === 'l') l.x = hw; if (how === 'r') l.x = doc.w - hw; if (how === 't') l.y = hh; if (how === 'b') l.y = doc.h - hh;
  if (how === 'cover' && l.type === 'image') { const k = Math.max(doc.w / (l.w * s), doc.h / (l.h * s)); l.w *= k; l.h *= k; l.x = doc.w / 2; l.y = doc.h / 2; l.rot = 0; }
  commit('Align'); refreshAll();
}
// brand kit per profile (colors + fonts), handy for Work/Brand profiles
function brand() {
  try { const b = JSON.parse(localStorage.getItem('nitvi-brand-' + currentUser().id)); if (b && b.colors) return b; } catch (e) {}
  return { colors: ['#16121c', '#ff3d6b', '#7b2ff7', '#ffb13d', '#ffffff'], heading: 'Arial Black', body: 'Segoe UI' };
}
function saveBrand(b) { try { localStorage.setItem('nitvi-brand-' + currentUser().id, JSON.stringify(b)); } catch (e) {} }

// ---------- templates ----------
const T = (extra) => (type, o) => baseLayer(type, Object.assign({}, extra, o));
const txt = T({ name: 'Text', font: 'Arial Black', bold: true, italic: false, align: 'center', color: '#ffffff', color2: '#ffffff', gradient: false, gradAngle: 90, stroke: false, strokeW: 0, strokeColor: '#000000', spacing: 0, lineHeight: 1.1, box: false, boxColor: '#000000' });
const shp = T({ name: 'Shape', color: '#ff3d6b', color2: '#7b2ff7', gradient: false, gradAngle: 0, fill: true, strokeW: 0, strokeColor: '#ffffff', radius: 0, points: 5 });
const frm = (o) => baseLayer('image', Object.assign({ name: 'Photo frame', src: null, frameW: 0, frameColor: '#ffffff', radius: 0, key: { on: false, color: '#00ff00', tol: 30, soft: 10 }, magic: { on: false, tol: 30, feather: 2 } }, o));
const TEMPLATES = {
  'YouTube thumbnail': { size: [1280, 720], build: () => {
    doc.bg = { type: 'gradient', color: '#ff7a3d', color2: '#7b2ff7', angle: 135 };
    doc.layers.push(shp('shape', { name: 'Glow', shape: 'ellipse', x: 900, y: 360, w: 700, h: 700, color: '#ffffff', opacity: 0.18, filters: { blur: 30 } }));
    doc.layers.push(frm({ name: 'Face photo', mask: 'ellipse', x: 960, y: 330, w: 430, h: 430, frameW: 10, frameColor: '#ffffff', shadow: { on: true, color: '#000000', blur: 30, x: 0, y: 12, alpha: 0.5 } }));
    doc.layers.push(txt('text', { name: 'Title', x: 450, y: 300, text: 'HOW I\nEDIT VIDEOS', size: 112, align: 'left', color2: '#ffe14d', gradient: true, stroke: true, strokeW: 10, strokeColor: '#1a0b2e', lineHeight: 1.0, rot: -4, shadow: { on: true, color: '#000000', blur: 24, x: 0, y: 10, alpha: 0.7 } }));
    doc.layers.push(shp('shape', { name: 'Badge', shape: 'pill', x: 300, y: 570, w: 420, h: 150, color: '#ff3d6b', color2: '#ff7a3d', gradient: true }));
    doc.layers.push(txt('text', { name: 'Badge text', x: 300, y: 570, text: 'IN 10 MINUTES', size: 40, spacing: 1 }));
    doc.layers.push(shp('shape', { name: 'Arrow', shape: 'arrow', x: 700, y: 560, w: 200, h: 90, rot: -20, color: '#ffe14d', strokeW: 6, strokeColor: '#1a0b2e' }));
  } },
  'Instagram post': { size: [1080, 1080], build: () => {
    doc.bg = { type: 'color', color: '#f4f1de' };
    doc.layers.push(frm({ name: 'Photo', mask: 'rounded', x: 540, y: 470, w: 860, h: 700 }));
    doc.layers.push(txt('text', { name: 'Caption', x: 540, y: 930, text: 'Weekend vibes', font: 'Segoe Script', bold: false, size: 84, color: '#3d405b' }));
    doc.layers.push(shp('shape', { name: 'Sparkle', shape: 'sparkle', x: 900, y: 140, w: 110, h: 110, color: '#e07a5f' }));
  } },
  'Story / Status': { size: [1080, 1920], build: () => {
    doc.bg = { type: 'gradient', color: '#ff3d6b', color2: '#7b2ff7', angle: 70 };
    doc.layers.push(shp('shape', { name: 'Card', shape: 'rect', x: 540, y: 960, w: 880, h: 1100, radius: 60, color: '#ffffff', opacity: 0.15 }));
    doc.layers.push(txt('text', { name: 'Headline', x: 540, y: 700, text: 'NEW\nVIDEO', font: 'Impact', bold: false, size: 260, spacing: 4, color2: '#ffe14d', gradient: true, lineHeight: 1, shadow: { on: true, color: '#2a0b3e', blur: 30, x: 0, y: 14, alpha: 0.6 } }));
    doc.layers.push(txt('text', { name: 'CTA', x: 540, y: 1300, text: 'Link in bio', font: 'Segoe UI', size: 64, color: '#1a0b2e', box: true, boxColor: '#ffe14d' }));
  } },
  'Quote card': { size: [1080, 1080], build: () => {
    doc.bg = { type: 'gradient', color: '#1a1030', color2: '#3d1340', angle: 90 };
    doc.layers.push(txt('text', { name: 'Quote mark', x: 540, y: 250, text: '“', font: 'Georgia', size: 300, color: '#ff3d6b', color2: '#7b2ff7', gradient: true, gradAngle: 0 }));
    doc.layers.push(txt('text', { name: 'Quote', x: 540, y: 560, text: 'Make something\nyou are proud of.', font: 'Georgia', size: 76, bold: false, italic: true, lineHeight: 1.25 }));
    doc.layers.push(txt('text', { name: 'Author', x: 540, y: 820, text: '— NITVI', font: 'Segoe UI', size: 40, color: '#ffb13d', spacing: 6 }));
  } },
  'Poster': { size: [2480, 3508], build: () => {
    doc.bg = { type: 'color', color: '#0b132b' };
    doc.layers.push(frm({ name: 'Hero photo', mask: 'rect', x: 1240, y: 1300, w: 2480, h: 2600 }));
    doc.layers.push(shp('shape', { name: 'Fade', shape: 'rect', x: 1240, y: 2700, w: 2480, h: 1700, color: 'rgba(11,19,43,0)', color2: '#0b132b', gradient: true, gradAngle: 90 }));
    doc.layers.push(txt('text', { name: 'Title', x: 1240, y: 2650, text: 'SUMMER\nFESTIVAL', font: 'Impact', bold: false, size: 420, lineHeight: 0.95, color: '#5bc0be' }));
    doc.layers.push(txt('text', { name: 'Details', x: 1240, y: 3200, text: 'AUG 24 · CITY PARK · 6 PM', font: 'Bahnschrift', size: 110, spacing: 8 }));
  } },
  'Business card': { size: [1050, 600], build: () => {
    doc.bg = { type: 'color', color: '#14213d' };
    doc.layers.push(shp('shape', { name: 'Accent', shape: 'rect', x: 60, y: 300, w: 24, h: 600, color: '#fca311' }));
    doc.layers.push(txt('text', { name: 'Name', x: 150, y: 230, text: 'Your Name', font: 'Segoe UI', size: 64, align: 'left' }));
    doc.layers.push(txt('text', { name: 'Role', x: 150, y: 300, text: 'Video Creator', font: 'Segoe UI', bold: false, size: 34, align: 'left', color: '#fca311' }));
    doc.layers.push(txt('text', { name: 'Contact', x: 150, y: 430, text: 'hello@example.com\n+00 000 000 000', font: 'Segoe UI', bold: false, size: 26, align: 'left', color: '#e5e5e5', lineHeight: 1.5 }));
  } },
  'Logo': { size: [1000, 1000], build: () => {
    doc.bg = { type: 'transparent' };
    doc.layers.push(shp('shape', { name: 'Badge', shape: 'hexagon', x: 500, y: 430, w: 520, h: 520, color: '#ff7a3d', color2: '#7b2ff7', gradient: true, gradAngle: 45 }));
    doc.layers.push(txt('text', { name: 'Initial', x: 500, y: 430, text: 'N', font: 'Segoe UI Black', size: 300 }));
    doc.layers.push(txt('text', { name: 'Brand', x: 500, y: 820, text: 'BRAND', font: 'Bahnschrift', size: 110, spacing: 18, color: '#16121c' }));
  } },
  'Presentation slide': { size: [1920, 1080], build: () => {
    doc.bg = { type: 'color', color: '#ffffff' };
    doc.layers.push(shp('shape', { name: 'Side', shape: 'rect', x: 1440, y: 540, w: 960, h: 1080, color: '#3a86ff', color2: '#8338ec', gradient: true, gradAngle: 45 }));
    doc.layers.push(frm({ name: 'Image', mask: 'rounded', x: 1440, y: 540, w: 760, h: 760 }));
    doc.layers.push(txt('text', { name: 'Title', x: 120, y: 420, text: 'Big idea\ngoes here', font: 'Segoe UI', size: 120, align: 'left', color: '#14213d' }));
    doc.layers.push(txt('text', { name: 'Body', x: 120, y: 700, text: 'One clear sentence about it.', font: 'Segoe UI', bold: false, size: 44, align: 'left', color: '#5c677d' }));
  } },
  'Certificate': { size: [3508, 2480], build: () => {
    doc.bg = { type: 'color', color: '#fffaf0' };
    doc.layers.push(shp('shape', { name: 'Border', shape: 'frame', x: 1754, y: 1240, w: 3300, h: 2280, color: '#c9a227' }));
    doc.layers.push(txt('text', { name: 'Heading', x: 1754, y: 600, text: 'CERTIFICATE', font: 'Georgia', size: 260, spacing: 30, color: '#3d2c00' }));
    doc.layers.push(txt('text', { name: 'Sub', x: 1754, y: 900, text: 'OF ACHIEVEMENT', font: 'Georgia', bold: false, size: 110, spacing: 20, color: '#8a6d1f' }));
    doc.layers.push(txt('text', { name: 'Name', x: 1754, y: 1350, text: 'Full Name', font: 'Segoe Script', bold: false, size: 260, color: '#14213d' }));
    doc.layers.push(shp('shape', { name: 'Seal', shape: 'seal', x: 1754, y: 1950, w: 420, h: 420, color: '#c9a227', color2: '#8a6d1f', gradient: true }));
  } },
  'Facebook cover': { size: [1640, 624], build: () => {
    doc.bg = { type: 'gradient', color: '#0866ff', color2: '#7b2ff7', angle: 0 };
    doc.layers.push(txt('text', { name: 'Title', x: 820, y: 280, text: 'Welcome to my page', font: 'Segoe UI', size: 96 }));
    doc.layers.push(txt('text', { name: 'Sub', x: 820, y: 400, text: 'New videos every week', font: 'Segoe UI', bold: false, size: 44, color: '#dfe7ff' }));
  } },
  Blank: { size: null, build: () => {} }
};
function useTemplate(name) {
  const t = TEMPLATES[name];
  const [w, h] = t.size || [doc ? doc.w : 1280, doc ? doc.h : 720];
  doc = newDoc(w, h);
  t.build();
  sel = null; file = null; brushCanvases.clear(); obj3dCache.clear(); commit('Template: ' + name); refreshAll(); fit();
}

// ---------- animation ----------
function evalProp(keys, t) {
  if (!keys || !keys.length) return null;
  if (t <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (t >= last.t) return last.v;
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1];
  const u = (t - a.t) / Math.max(1e-6, b.t - a.t), e = (EASES[b.e] || EASES.smooth)(u);
  return a.v + (b.v - a.v) * e;
}
function evalAt(t) {
  lastEval = new Map();
  for (const l of doc.layers) {
    const ev = {};
    for (const p of ANIM_PROPS) { const v = evalProp(l.keys && l.keys[p], t); if (v != null) l[p] = v; ev[p] = valOf(l, p); }
    lastEval.set(l.id, ev);
  }
}
function setKey(l, p, t, v, e = 'smooth') {
  l.keys = l.keys || {};
  const list = l.keys[p] = l.keys[p] || [];
  const ex = list.find((k) => Math.abs(k.t - t) < 0.5 / doc.anim.fps);
  if (ex) { ex.v = v; } else list.push({ t: +t.toFixed(4), v, e });
  list.sort((a, b) => a.t - b.t);
}
const valOf = (l, p) => (p === 'scale' ? l.scale ?? 1 : p === 'opacity' ? l.opacity : l[p] || 0);
function autoKey() {
  for (const l of doc.layers) {
    if (!l.keys || !Object.values(l.keys).some((k) => k.length)) continue;
    const ev = lastEval.get(l.id);
    if (!ev) continue;
    // anything that changed since the last evaluation gets a keyframe at the current time
    for (const p of ANIM_PROPS) { const v = valOf(l, p); if (ev[p] != null && Math.abs(ev[p] - v) > 1e-6) setKey(l, p, animT, v); }
  }
  evalAt(animT);
}
function keyAll() {
  const l = cur(); if (!l) { toast('Select a layer first'); return; }
  for (const p of ANIM_PROPS) if (!((p === 'rx' || p === 'ry' || p === 'rz') && l.type !== 'obj3d')) setKey(l, p, animT, valOf(l, p));
  evalAt(animT); hist.push({ s: snapshot(), label: 'Keyframe' }); hpos = hist.length - 1; autosave(); refreshAll();
  toast(`Keyframe at ${animT.toFixed(2)}s · move the time, change the layer, it records automatically`);
}
const PRESETS = {
  'Fade in': (l, t) => [['opacity', t, 0], ['opacity', t + 0.6, l.opacity || 1]],
  'Fade out': (l, t) => [['opacity', t, l.opacity || 1], ['opacity', t + 0.6, 0]],
  'Fly in from left': (l, t) => [['x', t, -l.w], ['x', t + 0.8, l.x, 'out']],
  'Fly in from right': (l, t) => [['x', t, doc.w + l.w], ['x', t + 0.8, l.x, 'out']],
  'Drop in from top': (l, t) => [['y', t, -l.h], ['y', t + 0.9, l.y, 'bounce']],
  'Rise from bottom': (l, t) => [['y', t, doc.h + l.h], ['y', t + 0.8, l.y, 'out']],
  'Pop in': (l, t) => [['scale', t, 0], ['scale', t + 0.5, l.scale || 1, 'back']],
  'Zoom out': (l, t) => [['scale', t, l.scale || 1], ['scale', t + 0.6, 0, 'in']],
  'Spin in': (l, t) => [['rot', t, l.rot - 360], ['rot', t + 0.9, l.rot, 'out'], ['scale', t, 0], ['scale', t + 0.9, l.scale || 1, 'out']],
  'Pulse (3×)': (l, t) => { const s = l.scale || 1, o = []; for (let i = 0; i < 3; i++) o.push(['scale', t + i * 0.5, s], ['scale', t + i * 0.5 + 0.25, s * 1.12]); o.push(['scale', t + 1.5, s]); return o; },
  'Shake': (l, t) => { const o = []; for (let i = 0; i <= 8; i++) o.push(['x', t + i * 0.05, l.x + (i === 8 ? 0 : (i % 2 ? -1 : 1) * 14), 'linear']); return o; },
  'Swing': (l, t) => [['rot', t, l.rot - 12], ['rot', t + 0.5, l.rot + 12], ['rot', t + 1, l.rot - 8], ['rot', t + 1.5, l.rot]],
  '3D turntable': (l, t) => l.type === 'obj3d' ? [['ry', t, l.ry || 0, 'linear'], ['ry', Math.min(doc.anim.duration, t + 4), (l.ry || 0) + 360, 'linear']] : [['rot', t, l.rot, 'linear'], ['rot', Math.min(doc.anim.duration, t + 4), l.rot + 360, 'linear']]
};
function applyPreset(name) {
  const l = cur(); if (!l) { toast('Select a layer first'); return; }
  for (const [p, t, v, e] of PRESETS[name](l, animT)) setKey(l, p, clamp(t, 0, doc.anim.duration), v, e || 'smooth');
  evalAt(animT); hist.push({ s: snapshot(), label: 'Animate: ' + name }); hpos = hist.length - 1; autosave(); refreshAll();
}
function setTime(t) { animT = clamp(t, 0, doc.anim.duration); evalAt(animT); draw(); renderProps(true); }
function togglePlay() {
  playing = !playing;
  $('#labPlay').textContent = playing ? '❚❚' : '▶';
  if (!playing) return;
  let last = performance.now();
  const step = (now) => {
    if (!playing || !open) return;
    animT += (now - last) / 1000; last = now;
    if (animT > doc.anim.duration) animT = 0;
    evalAt(animT); draw();
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
let tlDrag = null;
const TL_LEFT = 150, TL_ROW = 22, TL_TOP = 24;
const tlX = (t) => TL_LEFT + (t / doc.anim.duration) * (tl.clientWidth - TL_LEFT - 14);
const tlT = (x) => clamp(((x - TL_LEFT) / (tl.clientWidth - TL_LEFT - 14)) * doc.anim.duration, 0, doc.anim.duration);
function drawTimeline() {
  if (!tl) return;
  const rows = [...doc.layers].reverse();
  const W = tl.clientWidth, H = Math.max(tl.parentElement.clientHeight - 2, TL_TOP + rows.length * TL_ROW + 6), dpr = devicePixelRatio;
  tl.style.height = H + 'px';
  if (tl.width !== Math.round(W * dpr) || tl.height !== Math.round(H * dpr)) { tl.width = Math.round(W * dpr); tl.height = Math.round(H * dpr); }
  const x = tlCtx; x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.fillStyle = '#121017'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#18141f'; x.fillRect(0, 0, W, TL_TOP);
  x.font = '11px Segoe UI'; x.textBaseline = 'middle';
  const d = doc.anim.duration, stepT = d <= 6 ? 0.5 : d <= 20 ? 1 : 5;
  for (let t = 0; t <= d + 1e-6; t += stepT) { const px = tlX(t); x.fillStyle = '#3a3346'; x.fillRect(px, TL_TOP - 6, 1, 6); x.fillStyle = '#8d82a3'; x.fillText(t.toFixed(stepT < 1 ? 1 : 0) + 's', px + 3, 10); }
  rows.forEach((l, i) => {
    const y = TL_TOP + i * TL_ROW;
    if (l.id === sel) { x.fillStyle = 'rgba(255,61,107,.14)'; x.fillRect(0, y, W, TL_ROW); }
    x.fillStyle = i % 2 ? '#15121a' : 'transparent'; if (l.id !== sel) x.fillRect(TL_LEFT, y, W, TL_ROW);
    x.fillStyle = l.id === sel ? '#fff' : '#b9b0c9'; x.fillText((l.type === 'text' ? (l.text || '').split('\n')[0] : l.name).slice(0, 20), 10, y + TL_ROW / 2);
    const times = new Set(); Object.values(l.keys || {}).forEach((ks) => ks.forEach((k) => times.add(k.t)));
    if (times.size > 1) { const ts = [...times].sort((a, b) => a - b); x.fillStyle = 'rgba(123,47,247,.35)'; x.fillRect(tlX(ts[0]), y + TL_ROW / 2 - 2, tlX(ts[ts.length - 1]) - tlX(ts[0]), 4); }
    for (const t of times) { const px = tlX(t); x.save(); x.translate(px, y + TL_ROW / 2); x.rotate(Math.PI / 4); x.fillStyle = tlDrag && tlDrag.layer === l && Math.abs(tlDrag.t - t) < 1e-6 ? '#fff' : '#ffb13d'; x.fillRect(-4, -4, 8, 8); x.restore(); }
  });
  const px = tlX(animT); x.fillStyle = '#ff3d6b'; x.fillRect(px - 0.5, 0, 1.5, H); x.beginPath(); x.moveTo(px - 6, 0); x.lineTo(px + 6, 0); x.lineTo(px, 8); x.fill();
  $('#labTime').textContent = animT.toFixed(2) + ' / ' + d.toFixed(1) + 's';
}
function tlDown(e) {
  const r = tl.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  const rows = [...doc.layers].reverse();
  const row = Math.floor((my - TL_TOP) / TL_ROW);
  if (my > TL_TOP && rows[row]) {
    const l = rows[row];
    sel = l.id; renderLayers(); renderSide();
    for (const ks of Object.values(l.keys || {})) for (const k of ks) if (Math.abs(tlX(k.t) - mx) < 6 && mx > TL_LEFT) { tlDrag = { layer: l, t: k.t, sx: mx }; tl.setPointerCapture(e.pointerId); draw(); return; }
    if (mx < TL_LEFT) { draw(); return; }
  }
  tlDrag = { scrub: true }; tl.setPointerCapture(e.pointerId); setTime(tlT(mx));
}
function tlMove(e) {
  if (!tlDrag) return;
  const r = tl.getBoundingClientRect(), mx = e.clientX - r.left;
  if (tlDrag.scrub) { setTime(tlT(mx)); return; }
  const nt = +(Math.round(tlT(mx) * doc.anim.fps) / doc.anim.fps).toFixed(4);
  for (const ks of Object.values(tlDrag.layer.keys)) { for (const k of ks) if (Math.abs(k.t - tlDrag.t) < 1e-6) k.t = nt; ks.sort((a, b) => a.t - b.t); }
  tlDrag.t = nt; tlDrag.moved = true; evalAt(animT); draw();
}
function tlUp() { if (tlDrag && tlDrag.moved) commit('Move keyframe'); tlDrag = null; }
function deleteKeyAtTime() {
  const l = cur(); if (!l) return;
  let n = 0;
  for (const p of Object.keys(l.keys || {})) { const b = l.keys[p].length; l.keys[p] = l.keys[p].filter((k) => Math.abs(k.t - animT) > 0.5 / doc.anim.fps); n += b - l.keys[p].length; }
  if (!n) { toast('No keyframe on this layer at the current time'); return; }
  evalAt(animT); commit('Delete keyframe'); refreshAll();
}
async function exportAnimation(fmt) {
  if (playing) togglePlay();
  const fps = doc.anim.fps, n = Math.max(1, Math.round(doc.anim.duration * fps));
  if (T3 === null && doc.layers.some((l) => l.type === 'obj3d')) await load3D();
  const W = doc.w + (doc.w % 2), H = doc.h + (doc.h % 2);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const prog = el('div', { class: 'lab-progress' }, el('b', {}, 'Rendering animation…'), el('div', { class: 'bar' }, el('i', {})), el('span', { class: 'muted small' }, ''));
  document.body.appendChild(prog);
  const keepT = animT;
  try {
    await api.animBegin();
    for (let i = 0; i < n; i++) {
      animT = i / fps; evalAt(animT);
      x.clearRect(0, 0, W, H);
      if (fmt === 'mp4' && doc.bg.type === 'transparent') { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); }
      renderDoc(x);
      await api.animFrame(i, c.toDataURL('image/png'));
      prog.querySelector('i').style.width = ((i + 1) / n) * 100 + '%';
      prog.querySelector('span').textContent = `Frame ${i + 1} of ${n}`;
    }
    prog.querySelector('b').textContent = 'Encoding…';
    const name = (files[mode] ? files[mode].split(/[\\/]/).pop().replace(/\.nitvipic$/i, '') : 'Animation');
    const p = await api.animEnd(name, fmt, fps);
    if (p) { toast('Saved ' + p, 4000); if (window.__nitviProjectOpen && window.__nitviProjectOpen()) { await window.__nitviImport([p]); toast('Saved and added to the Media Pool', 3500); } }
  } catch (e) { toast('Export failed: ' + e.message, 5000); }
  prog.remove();
  setTime(keepT);
}

// ---------- file ops ----------
async function exportImage(fmt = 'png', quality = 0.92, sendToPool = false) {
  const c = document.createElement('canvas'); c.width = doc.w; c.height = doc.h;
  const x = c.getContext('2d');
  if (fmt === 'jpeg' && doc.bg.type === 'transparent') { x.fillStyle = '#ffffff'; x.fillRect(0, 0, doc.w, doc.h); }
  renderDoc(x);
  let data;
  try { data = c.toDataURL('image/' + fmt, quality); } catch (e) { toast('Export failed: ' + e.message); return null; }
  const name = files[mode] ? files[mode].split(/[\\/]/).pop().replace(/\.nitvipic$/i, '') : MODES[mode].title.replace(' Lab', '');
  const p = await api.labExport(data, name, fmt === 'jpeg' ? 'jpg' : fmt);
  if (!p) return null;
  toast('Saved ' + p, 3500);
  if (sendToPool && window.__nitviImport) { await window.__nitviImport([p]); toast('Added to the Media Pool'); }
  return p;
}
async function saveDesign(as) {
  const s = snapshot();
  const p = await api.labSaveDesign(s, as ? null : files[mode], MODES[mode].title.replace(' Lab', ''));
  if (p) { files[mode] = p; toast('Saved'); renderTitle(); }
}
async function openDesign() {
  const r = await api.labOpenDesign();
  if (!r) return;
  try { doc = fixDoc(JSON.parse(r.text)); } catch (e) { toast('Not a Nitvi design file'); return; }
  files[mode] = r.path; sel = null; brushCanvases.clear(); obj3dCache.clear(); hist = []; hpos = -1; commit('Open'); refreshAll(); fit();
}
function resizeDoc() {
  const body = el('div', { class: 'lab-sizes' }, SIZES.map(([n, w, h]) => el('button', { onclick: () => apply(w, h) }, el('b', {}, n), el('span', { class: 'muted small' }, `${w}×${h}`))));
  const wI = el('input', { type: 'number', value: doc.w }), hI = el('input', { type: 'number', value: doc.h });
  [wI, hI].forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
  const scaleCb = el('input', { type: 'checkbox' }); scaleCb.checked = true;
  const back = el('div', { class: 'modal-back' }, el('div', { class: 'modal' }, el('h3', {}, 'Canvas size'),
    el('div', { class: 'mbody' }, body, el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', marginTop: '12px', flexWrap: 'wrap' } }, 'Custom', wI, '×', hI, el('label', { class: 'lab-check' }, scaleCb, 'Scale layers to fit'), el('button', { class: 'primary', onclick: () => apply(+wI.value, +hI.value) }, 'Apply'))),
    el('div', { class: 'mfoot' }, el('button', { onclick: () => back.remove() }, 'Close'))));
  $('#modalRoot').appendChild(back);
  function apply(w, h) {
    w = Math.round(w); h = Math.round(h);
    if (!(w >= 16 && h >= 16 && w <= MAXDIM && h <= MAXDIM)) { toast(`Size must be 16–${MAXDIM}`); return; }
    const kx = w / doc.w, ky = h / doc.h, k = Math.min(kx, ky);
    for (const l of doc.layers) {
      if (l.type === 'paint') { if (scaleCb.checked) { const c = paintCanvas(l), n = document.createElement('canvas'); n.width = w; n.height = h; n.getContext('2d').drawImage(c, 0, 0, w, h); l.data = n.toDataURL(); } continue; }
      l.x *= kx; l.y *= ky;
      if (scaleCb.checked) { if (l.type === 'text') { l.size *= k; if (l.strokeW) l.strokeW *= k; } else { l.w *= k; l.h *= k; } }
    }
    doc.w = w; doc.h = h; brushCanvases.clear(); obj3dCache.clear();
    back.remove(); commit('Canvas size'); refreshAll(); fit();
    if (w * h > 8192 * 8192) toast('Very large canvas: editing may be slower. Export works up to 16K.', 4000);
  }
}

// ---------- side panel: layers / history ----------
function renderTitle() { const t = $('#labTitle'); if (t) t.textContent = (files[mode] ? files[mode].split(/[\\/]/).pop() : 'Untitled') + ` · ${doc.w}×${doc.h}`; }
function thumb(l) {
  const c = el('canvas', { class: 'lab-thumb', width: 52, height: 36 });
  const x = c.getContext('2d');
  const k = Math.min(52 / doc.w, 36 / doc.h);
  x.fillStyle = '#2a2730'; x.fillRect(0, 0, 52, 36);
  x.save(); x.translate((52 - doc.w * k) / 2, (36 - doc.h * k) / 2); x.scale(k, k);
  if (l.type === 'paint' || l.type === 'flip' || l.type === 'scene' || !l.visible) { try { drawLayer(x, Object.assign({}, l, { visible: true }), k); } catch (e) {} }
  else {
    // frame the layer itself so small layers are visible
    if (l.type === 'text') { const m = textMetrics(l, x); l.w = m.w; l.h = m.h; }
    const s = Math.max(0.05, l.scale ?? 1), lw = l.w * s, lh = l.h * s, kk = Math.min(doc.w / lw, doc.h / lh) * 0.85;
    x.translate(doc.w / 2, doc.h / 2); x.scale(kk, kk); x.translate(-l.x, -l.y);
    try { drawLayer(x, Object.assign({}, l, { shadow: { on: false }, opacity: 1, scale: s }), k * kk); } catch (e) {}
  }
  x.restore();
  return c;
}
function renderLayers() {
  if (!layersEl || sideTab !== 'layers') return;
  layersEl.innerHTML = '';
  const l0 = cur();
  if (l0) {
    const op = el('input', { type: 'range', min: 0, max: 1, step: 0.01, value: l0.opacity });
    op.addEventListener('input', () => { l0.opacity = +op.value; draw(); });
    op.addEventListener('change', () => commit('Opacity'));
    const bl = el('select', {}, Object.keys(BLENDS).map((b) => el('option', { value: b }, b))); bl.value = l0.blend;
    bl.addEventListener('change', () => { l0.blend = bl.value; commit('Blend'); draw(); renderLayers(); });
    layersEl.appendChild(el('div', { class: 'lab-layer-top' }, bl, el('span', { class: 'muted small' }, 'Opacity'), op));
  }
  const list = el('div', { class: 'lab-layer-list' });
  [...doc.layers].reverse().forEach((l) => {
    const eye = el('button', { class: 'lab-ib' + (l.visible ? '' : ' off'), title: l.visible ? 'Hide' : 'Show', html: l.visible ? ICON.eye : ICON.eyeOff, onclick: (e) => { e.stopPropagation(); l.visible = !l.visible; commit(l.visible ? 'Show' : 'Hide'); renderLayers(); draw(); } });
    const lock = el('button', { class: 'lab-ib lock' + (l.locked ? ' on' : ''), title: l.locked ? 'Unlock' : 'Lock', html: l.locked ? ICON.lock : ICON.unlock, onclick: (e) => { e.stopPropagation(); l.locked = !l.locked; commit(l.locked ? 'Lock' : 'Unlock'); renderLayers(); } });
    const kind = { text: 'Text', image: l.mask ? 'Frame' : 'Photo', shape: 'Shape', paint: 'Brush', obj3d: '3D', char: 'Character', scene: 'Background', flip: 'Flip-book · ' + (l.frames ? l.frames.length : 0) + ' frames' }[l.type];
    const animated = Object.values(l.keys || {}).some((k) => k.length);
    const sub = [kind, l.blend !== 'normal' ? l.blend : null, l.opacity < 1 ? Math.round(l.opacity * 100) + '%' : null, animated ? '◆ animated' : null].filter(Boolean).join(' · ');
    const row = el('div', { class: 'lab-layer' + (l.id === sel ? ' sel' : '') + (l.visible ? '' : ' hidden') + (l.locked ? ' locked' : ''), draggable: 'true', onclick: () => { sel = l.id; panel = null; if (!['brush', 'eraser', 'fill'].includes(tool)) setTool('select'); renderLayers(); renderSide(); draw(); } },
      thumb(l), el('div', { class: 'lab-lmeta' }, el('span', { class: 'lab-lname' }, l.type === 'text' ? (l.text || '').split('\n')[0] || 'Text' : l.name), el('span', { class: 'lab-lsub' }, sub)), lock, eye);
    row.addEventListener('dblclick', async () => { const n = await promptText('Layer name', l.name); if (n) { l.name = n; commit('Rename'); renderLayers(); } });
    row.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/lab-layer', l.id); row.classList.add('dragging'); });
    row.addEventListener('dragend', () => row.classList.remove('dragging'));
    row.addEventListener('dragover', (e) => { e.preventDefault(); row.classList.add('over'); });
    row.addEventListener('dragleave', () => row.classList.remove('over'));
    row.addEventListener('drop', (e) => {
      row.classList.remove('over');
      const m = L(e.dataTransfer.getData('text/lab-layer')); if (!m || m === l) return;
      doc.layers.splice(doc.layers.indexOf(m), 1); doc.layers.splice(doc.layers.indexOf(l) + 1, 0, m); commit('Reorder'); refreshAll();
    });
    list.appendChild(row);
  });
  if (!doc.layers.length) list.appendChild(el('div', { class: 'muted small pad' }, 'No layers yet. Pick a tool on the left, add a photo, or start from a template.'));
  layersEl.appendChild(list);
  const ib = (ic, title, fn, txt) => el('button', { class: 'lab-ib', title, onclick: fn, html: ic ? ICON[ic] : txt });
  layersEl.appendChild(el('div', { class: 'lab-layer-foot' },
    ib('plus', 'New brush layer', () => { const l = baseLayer('paint', { name: 'Layer ' + (doc.layers.length + 1) }); add(l, 'New layer'); }),
    ib(null, 'Duplicate (Ctrl+D)', duplicate, '⧉'), ib(null, 'Move up', () => moveLayer(1), '↑'), ib(null, 'Move down', () => moveLayer(-1), '↓'),
    ib(null, 'Merge down', mergeDown, '⤓'), ib('trash', 'Delete (Del)', remove)));
}
function renderHistory() {
  layersEl.innerHTML = '';
  const range = el('input', { type: 'range', min: 0, max: Math.max(0, hist.length - 1), step: 1, value: hpos, class: 'lab-hist-slider' });
  range.addEventListener('input', () => restore(+range.value));
  const list = el('div', { class: 'lab-layer-list' });
  hist.forEach((h, i) => list.appendChild(el('div', { class: 'lab-hist' + (i === hpos ? ' sel' : '') + (i > hpos ? ' future' : ''), onclick: () => { restore(i); renderHistory(); } }, el('span', { class: 'n' }, i + 1), h.label)));
  layersEl.append(el('div', { class: 'lab-layer-top' }, el('span', { class: 'muted small' }, 'Scrub through your history'), range), list);
  setTimeout(() => { const s = list.querySelector('.sel'); if (s) s.scrollIntoView({ block: 'nearest' }); }, 0);
}
function renderSide() {
  document.querySelectorAll('#labSideTabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === sideTab));
  if (sideTab === 'history') renderHistory(); else renderLayers();
  renderProps();
}

// ---------- properties / tool panels ----------
const sec = (title, ...kids) => el('div', { class: 'lab-sec' }, el('h4', {}, title), ...kids);
let refreshers = [];
function num(label, get, set, min, max, step = 1, onSet) {
  const r = el('input', { type: 'range', min, max, step }), n = el('input', { type: 'number', step });
  const upd = () => { const v = get(); r.value = v; if (document.activeElement !== n) n.value = +(+v).toFixed(step < 1 ? 2 : 0); };
  r.addEventListener('input', () => { set(+r.value); upd(); if (onSet) onSet(); draw(); });
  r.addEventListener('change', () => commit(label));
  n.addEventListener('change', () => { set(+n.value); upd(); if (onSet) onSet(); draw(); commit(label); });
  n.addEventListener('keydown', (e) => e.stopPropagation());
  upd(); refreshers.push(upd);
  return el('div', { class: 'lab-f' }, el('label', {}, label), r, n);
}
function color(label, get, set) {
  const c = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(get()) ? get() : '#000000' });
  c.addEventListener('input', () => { set(c.value); draw(); });
  c.addEventListener('change', () => { commit(label); renderLayers(); });
  const pick = el('button', { class: 'lab-ib', title: 'Pick a color from the picture (eyedropper)', html: ICON.drop, onclick: () => { prevTool = tool; pickTarget = (hex) => { set(hex); commit(label); }; setTool('picker'); toast('Click on the picture to pick a color'); } });
  const sw = el('div', { class: 'lab-swatches' }, brand().colors.map((bc) => el('button', { class: 'sw', title: bc, style: { background: bc }, onclick: () => { set(bc); c.value = bc; commit(label); draw(); renderLayers(); } })));
  return el('div', { class: 'lab-f' }, el('label', {}, label), el('div', { class: 'lab-colrow' }, c, pick, sw));
}
function check(label, get, set) {
  const b = el('input', { type: 'checkbox' }); b.checked = !!get();
  b.addEventListener('change', () => { set(b.checked); draw(); commit(label); renderProps(); });
  return el('label', { class: 'lab-check' }, b, label);
}
function select(label, opts, get, set) {
  const s = el('select', {}, opts.map((o) => Array.isArray(o) ? el('option', { value: o[0] }, o[1]) : el('option', { value: o }, o)));
  s.value = get();
  s.addEventListener('change', () => { set(s.value); draw(); commit(label); renderProps(); });
  return el('div', { class: 'lab-f' }, el('label', {}, label), s);
}
const grid = (cls, items) => el('div', { class: 'lab-grid ' + cls }, items);

function toolPanel() {
  const out = [];
  if (tool === 'brush' || tool === 'eraser' || tool === 'fill') {
    if (tool === 'brush') out.push(sec('Brushes', grid('brushes', Object.entries(BRUSHES).map(([k, b]) => el('button', { class: 'lab-tile' + (brush.type === k ? ' active' : ''), onclick: () => { brush.type = k; brush.size = b.size; renderProps(); } }, brushPreview(k), el('span', {}, b.label))))));
    out.push(sec(tool === 'brush' ? 'Brush settings' : tool === 'eraser' ? 'Eraser' : 'Fill',
      tool !== 'eraser' ? color('Color', () => brush.color, (v) => (brush.color = v)) : null,
      tool !== 'fill' ? num('Size', () => brush.size, (v) => (brush.size = v), 1, 400) : num('Tolerance', () => brush.fillTol ?? 32, (v) => (brush.fillTol = v), 0, 160),
      tool !== 'fill' ? num('Softness', () => 1 - brush.hardness, (v) => (brush.hardness = 1 - v), 0, 1, 0.05) : null,
      tool !== 'eraser' ? num('Opacity', () => brush.opacity, (v) => (brush.opacity = v), 0.05, 1, 0.05) : null,
      el('div', { class: 'muted small' }, tool === 'fill' ? 'Click an area to fill it with color. Raise tolerance to fill more.' : 'Paints on the selected brush layer (a new one is made if needed). [ and ] change size. Pen pressure works on tablets.')));
  }
  if (tool === 'shape') out.push(sec('2D shapes', el('button', { class: 'shape-current', onclick: (e) => shapePicker(e.currentTarget, shapeKind, chooseShape) }, shapeIcon(shapeKind, 22), el('span', {}, SHAPE_LIB[shapeKind].label), el('span', { class: 'muted' }, 'All shapes ▸')),
    grid('shapes', Object.keys(SHAPE_LIB).slice(0, 24).map((k) => el('button', { class: 'lab-tile mini' + (k === shapeKind ? ' active' : ''), title: SHAPE_LIB[k].label, onclick: () => chooseShape(k) }, shapeIcon(k, 22)))),
    el('div', { class: 'muted small' }, 'Drag on the picture to draw it, or click for a default size.')));
  if (tool === 'shape3d') out.push(sec('3D shapes', grid('three', Object.entries(SHAPES3D).map(([k, n]) => el('button', { class: 'lab-tile', onclick: () => add3D(k) }, el('span', { class: 'ico3d i3-' + k }), el('span', {}, n)))),
    el('div', { class: 'muted small' }, 'Drag the purple 3D handle (or Alt+drag) to turn a 3D object. Use Doodle 3D to draw your own.'),
    el('button', { onclick: async () => { const p = await api.open3dModel(); if (p) add3D('model', { name: p.split(/[\\/]/).pop(), params: { path: p }, material: {} }); } }, 'Import 3D model (.glb / .obj)…'),
    el('button', { onclick: () => window.__openAssets && window.__openAssets('models', (p) => add3D('model', { name: p.split(/[\\/]/).pop(), params: { path: p }, material: {} })) }, '⬇ Get free 3D models online…')));
  if (tool === 'doodle') out.push(sec('3D doodle', el('div', { class: 'lab-seg' }, el('button', { class: doodleSoft ? 'active' : '', onclick: () => { doodleSoft = true; renderProps(); } }, 'Soft edge'), el('button', { class: doodleSoft ? '' : 'active', onclick: () => { doodleSoft = false; renderProps(); } }, 'Sharp edge')),
    color('Color', () => brush.color, (v) => (brush.color = v)), el('div', { class: 'muted small' }, 'Draw an outline on the picture: it becomes a 3D object you can turn around.')));
  if (tool === 'crop') out.push(sec('Crop', el('div', { class: 'muted small' }, 'Drag a box on the picture. The canvas is cut to it.'), el('button', { onclick: resizeDoc }, 'Or set an exact canvas size…')));
  return out;
}
function brushPreview(k) {
  const c = el('canvas', { width: 64, height: 22 });
  const save = { ...brush }, saveTool = tool;
  const tmpL = { id: '__prev' };
  const pc = document.createElement('canvas'); pc.width = 64; pc.height = 22;
  brushCanvases.set('__prev', pc);
  Object.assign(brush, { type: k, size: Math.min(10, BRUSHES[k].size * 0.5), color: '#ffffff', opacity: 1 }); tool = 'brush';
  let a = [6, 15];
  for (let i = 1; i <= 14; i++) { const b = [6 + i * 3.8, 11 + Math.sin(i / 2) * 5]; stroke(tmpL, a, b); a = b; }
  Object.assign(brush, save); tool = saveTool; brushCanvases.delete('__prev');
  c.getContext('2d').drawImage(pc, 0, 0);
  return c;
}
function panelContent() {
  const out = [];
  if (panel === 'templates') out.push(sec('Templates', grid('tpls', Object.entries(TEMPLATES).map(([n, t]) => el('button', { class: 'lab-tile tpl', onclick: () => useTemplate(n) }, el('b', {}, n), el('span', { class: 'muted small' }, t.size ? t.size.join('×') : 'same size'))))));
  if (panel === 'stickers') out.push(...Object.entries(STICKERS).map(([cat, s]) => sec(cat, grid('stickers', s.split(' ').map((ch) => el('button', { class: 'sticker', onclick: () => addSticker(ch) }, ch))))));
  if (panel === 'text') out.push(sec('Text styles', grid('tstyles', TEXT_STYLES.map((st) => el('button', { class: 'lab-tile tstyle', style: { fontFamily: `"${st.font}"`, fontWeight: st.bold ? 800 : 400, fontStyle: st.italic ? 'italic' : 'normal', color: st.gradient ? st.color : st.color === 'rgba(0,0,0,0)' ? '#fff' : st.color, background: st.box || '' }, onclick: () => addText({}, st) }, st.label)))));
  if (panel === 'elements') {
    out.push(sec('Photo frames', grid('frames', ['rect', 'rounded', 'ellipse', 'hexagon', 'heart', 'star', 'diamond', 'shield', 'speechRound', 'drop', 'pentagon', 'triangle'].map((k) => el('button', { class: 'lab-tile mini', title: SHAPE_LIB[k].label + ' frame', onclick: () => addFrame(k) }, shapeIcon(k, 22))))));
    out.push(sec('Shapes', grid('shapes', Object.keys(SHAPE_LIB).map((k) => el('button', { class: 'lab-tile mini', title: SHAPE_LIB[k].label, onclick: () => addShape(k, { w: Math.min(doc.w, doc.h) * 0.3, h: k === 'line' ? Math.min(doc.w, doc.h) * 0.03 : Math.min(doc.w, doc.h) * 0.3 }) }, shapeIcon(k, 22))))));
    out.push(sec('Lines', grid('lines', [['Solid line', 0], ['Dashed line', 1]].map(([n, dash]) => el('button', { class: 'lab-tile', onclick: () => addShape('line', { w: doc.w * 0.4, h: Math.max(4, doc.h * 0.006), fill: !dash, strokeW: dash ? Math.max(3, doc.h * 0.006) : 0, strokeColor: '#ffffff', dash: !!dash }) }, n)))));
    out.push(sec('Backgrounds', grid('bgs', PALETTES.map((p) => el('button', { class: 'lab-tile bgsw', style: { background: `linear-gradient(135deg, ${p[1]}, ${p[2]})` }, onclick: () => { doc.bg = { type: 'gradient', color: p[1], color2: p[2], angle: 135 }; commit('Background'); draw(); } })))));
  }
  if (panel === 'effects') {
    const f = doc.fx;
    out.push(sec('Effects', grid('effects', Object.keys(EFFECTS).map((n) => el('button', { class: 'lab-tile eff' + (f.preset === n ? ' active' : ''), style: { filter: EFFECTS[n] || 'none' }, onclick: () => { f.preset = n; commit('Effect ' + n); renderProps(); draw(); } }, el('i', {}), el('span', {}, n)))),
      num('Glow', () => f.glow, (v) => (f.glow = v), 0, 1, 0.01), num('Vignette', () => f.vignette, (v) => (f.vignette = v), 0, 1, 0.01)));
    out.push(sec('Lighting', check('Colored light', () => f.light.on, (v) => { f.light.on = v; obj3dCache.clear(); }),
      f.light.on ? num('Light direction', () => f.light.angle, (v) => { f.light.angle = v; obj3dCache.clear(); }, 0, 360) : null,
      f.light.on ? color('Light color', () => f.light.color, (v) => { f.light.color = v; obj3dCache.clear(); }) : null,
      f.light.on ? num('Strength', () => f.light.amount, (v) => (f.light.amount = v), 0, 1, 0.01) : null,
      el('div', { class: 'muted small' }, 'Lighting also moves the light on your 3D objects.')));
  }
  if (panel === 'cartoon') out.push(...cartoonPanel());
  if (panel === 'brand') {
    const b = brand();
    out.push(sec('Brand kit · ' + currentUser().name,
      el('div', { class: 'lab-brand-colors' }, b.colors.map((c, i) => { const ci = el('input', { type: 'color', value: c }); ci.addEventListener('change', () => { b.colors[i] = ci.value; saveBrand(b); renderProps(); }); return ci; })),
      grid('palettes', PALETTES.map((p) => el('button', { class: 'lab-tile pal', onclick: () => { b.colors = p.slice(); saveBrand(b); renderProps(); } }, p.map((c) => el('i', { style: { background: c } }))))),
      el('div', { class: 'lab-f' }, el('label', {}, 'Heading font'), (() => { const s = el('select', {}, FONTS.map((f) => el('option', { value: f }, f))); s.value = b.heading; s.addEventListener('change', () => { b.heading = s.value; saveBrand(b); }); return s; })()),
      el('div', { class: 'lab-f' }, el('label', {}, 'Body font'), (() => { const s = el('select', {}, FONTS.map((f) => el('option', { value: f }, f))); s.value = b.body; s.addEventListener('change', () => { b.body = s.value; saveBrand(b); }); return s; })()),
      el('button', { class: 'primary', onclick: () => { let n = 0; for (const l of doc.layers) { if (l.type === 'text') { l.font = l.size > Math.min(doc.w, doc.h) * 0.07 ? b.heading : b.body; n++; } if (l.type === 'shape') { l.color = b.colors[1 + (n++ % 3)]; } } commit('Apply brand'); refreshAll(); } }, 'Apply brand to this design'),
      el('div', { class: 'muted small' }, 'Your colors show up as swatches next to every color picker.')));
  }
  return out;
}
function charPreview(ch, size = 64) {
  const c = el('canvas', { width: size, height: size });
  const x = c.getContext('2d'); x.translate(size / 2, size * 0.56); drawCharacter(x, Object.assign({}, ch, { blink: false, talk: false, idle: false }), size * 0.5, size * 0.84, 0);
  return c;
}
function scenePreview(kind) {
  const c = el('canvas', { width: 96, height: 54 });
  const x = c.getContext('2d'); x.translate(48, 27); drawScene(x, kind, 96, 54, 0);
  return c;
}
function cartoonPanel() {
  return [
    sec('Characters', grid('chars', [...Object.keys(CHAR_PRESETS), 'Random'].map((n) => el('button', { class: 'lab-tile chartile', onclick: () => addCharacter(n) }, n === 'Random' ? el('span', { class: 'dice' }, '🎲') : charPreview(defaultChar(n)), el('span', {}, n)))),
      el('div', { class: 'muted small' }, 'Add a character, then change face, hair, clothes, pose and expression on the right. Characters blink and breathe by themselves; turn on Talking for a speaking mouth.')),
    sec('Backgrounds', grid('scenes', Object.entries(SCENES).map(([k, n]) => el('button', { class: 'lab-tile scenetile', onclick: () => addScene(k) }, scenePreview(k), el('span', {}, n))))),
    sec('Speech & comic words', el('div', { class: 'lab-btns' },
      el('button', { onclick: () => addShape('speechRound', { x: doc.w * 0.68, y: doc.h * 0.25, w: doc.w * 0.3, h: doc.h * 0.26, color: '#ffffff', fillType: 'solid', strokeW: Math.max(3, doc.h * 0.006), strokeColor: '#2b1d2e' }) }, '💬 Speech bubble'),
      el('button', { onclick: () => addShape('thought', { x: doc.w * 0.7, y: doc.h * 0.22, w: doc.w * 0.28, h: doc.h * 0.26, color: '#ffffff', fillType: 'solid', strokeW: Math.max(3, doc.h * 0.006), strokeColor: '#2b1d2e' }) }, '💭 Thought'),
      el('button', { onclick: () => addText({ x: doc.w * 0.68, y: doc.h * 0.24, text: 'Hello!', font: 'Comic Sans MS', bold: true, color: '#2b1d2e', stroke: false, size: Math.round(doc.h * 0.06), shadow: { on: false, color: '#000', blur: 0, x: 0, y: 0, alpha: 0 } }) }, 'Aa Comic text')),
      grid('comics', Object.keys(COMIC).map((w2) => el('button', { class: 'lab-tile comic', style: { color: COMIC[w2][1], background: COMIC[w2][0] }, onclick: () => addComic(w2) }, w2)))),
    sec('Frame-by-frame', el('button', { class: 'primary', onclick: addFlip }, '✎ New flip-book layer'),
      el('div', { class: 'muted small' }, 'Hand-drawn animation like a flip-book: draw each frame with the brushes, with onion skin to see the previous drawing.'))
  ];
}
function charProps(l) {
  const ch = l.char;
  const opt = (label, key, list) => select(label, list.map((v) => [v, v[0].toUpperCase() + v.slice(1)]), () => ch[key], (v) => (ch[key] = v));
  const sw = (label, key, list) => el('div', { class: 'lab-f' }, el('label', {}, label), el('div', { class: 'lab-colrow' }, (() => { const ci = el('input', { type: 'color', value: ch[key] }); ci.addEventListener('input', () => { ch[key] = ci.value; draw(); }); ci.addEventListener('change', () => { commit(label); renderLayers(); }); return ci; })(),
    el('div', { class: 'lab-swatches' }, list.map((v) => el('button', { class: 'sw', title: v, style: { background: v }, onclick: () => { ch[key] = v; commit(label); renderProps(); renderLayers(); draw(); } })))));
  const tog = (label, key) => check(label, () => ch[key], (v) => (ch[key] = v));
  return [
    sec('Character', el('div', { class: 'char-hero' }, charPreview(ch, 120), el('div', { class: 'char-hero-btns' },
      el('button', { onclick: () => { const keep = { blink: ch.blink, idle: ch.idle, talk: ch.talk, walk: ch.walk }; l.char = Object.assign(randomChar(), keep); commit('Randomize'); refreshAll(); } }, '🎲 Randomize'),
      el('button', { onclick: () => { ch.look = ((ch.look || 0) + 2) % 3 - 1; commit('Look'); draw(); renderProps(); } }, '👀 Look ' + ['left', 'ahead', 'right'][(ch.look || 0) + 1]),
      el('button', { onclick: () => { l.flipX = !l.flipX; commit('Flip'); draw(); } }, '⇋ Face other way'))),
      grid('expr', CHAR_OPTIONS.expression.map((e) => el('button', { class: 'lab-tile mini2' + (ch.expression === e ? ' active' : ''), onclick: () => { ch.expression = e; commit('Expression'); renderProps(); renderLayers(); draw(); } }, e[0].toUpperCase() + e.slice(1))))),
    sec('Face & hair', opt('Head', 'head', CHAR_OPTIONS.head), sw('Skin', 'skin', SKINS), opt('Eyes', 'eyes', CHAR_OPTIONS.eyes), opt('Hair', 'hair', CHAR_OPTIONS.hair), sw('Hair color', 'hairColor', HAIR_COLORS),
      el('div', { class: 'lab-checks' }, tog('Glasses', 'glasses'), tog('Beard', 'beard'), tog('Blush', 'blush'))),
    sec('Clothes', opt('Outfit', 'body', CHAR_OPTIONS.body), sw('Top', 'shirt', ['#3498db', '#e74c3c', '#2ecc71', '#f1c40f', '#9b59b6', '#ff6fa5', '#ffffff', '#2c3e50']), sw('Bottom', 'pants', ['#34495e', '#2c3e50', '#7b2ff7', '#8e6e53', '#16a085', '#c0392b']), sw('Shoes', 'shoes', ['#e74c3c', '#ffffff', '#2c3e50', '#f1c40f', '#3498db']),
      opt('Hat', 'hat', CHAR_OPTIONS.hat), ch.hat !== 'none' ? sw('Hat color', 'hatColor', ['#2c3e50', '#e74c3c', '#3498db', '#ff3d6b', '#2ecc71', '#f1c40f']) : null),
    sec('Pose & acting', grid('poses', CHAR_OPTIONS.pose.map((p) => el('button', { class: 'lab-tile posetile' + (ch.pose === p ? ' active' : ''), onclick: () => { ch.pose = p; commit('Pose'); renderProps(); renderLayers(); draw(); } }, charPreview(Object.assign({}, ch, { pose: p }), 56), el('span', {}, p[0].toUpperCase() + p.slice(1))))),
      el('div', { class: 'lab-checks' }, tog('Talking', 'talk'), tog('Blinking', 'blink'), tog('Breathing', 'idle'), tog('Walking', 'walk')),
      el('div', { class: 'muted small' }, 'Talking moves the mouth like speech while the animation plays. For a walk across the screen, turn on Walking and use the Fly in preset, or key X at two times.'))
  ];
}
function flipProps(l) {
  const i = flipIndex(l);
  const fpsSel = el('select', {}, [6, 8, 12, 15, 24].map((v) => el('option', { value: v }, v + ' fps'))); fpsSel.value = l.fps || 12;
  fpsSel.addEventListener('change', () => { l.fps = +fpsSel.value; commit('Frame rate'); renderProps(); draw(); });
  return [sec('Flip-book', el('div', { class: 'flip-counter' }, el('b', {}, `Frame ${i + 1}`), el('span', { class: 'muted' }, ` of ${l.frames.length}`)),
    el('div', { class: 'lab-btns' }, el('button', { title: 'Previous frame (,)', onclick: () => flipGo(l, i - 1) }, '◀ Prev'), el('button', { title: 'Next frame (.)', onclick: () => flipGo(l, i + 1) }, 'Next ▶')),
    el('div', { class: 'lab-btns' }, el('button', { class: 'primary', onclick: () => flipAdd(l, false) }, '+ Frame'), el('button', { onclick: () => flipAdd(l, true) }, '⧉ Copy frame'), el('button', { onclick: () => flipDelete(l) }, '✕ Delete')),
    el('div', { class: 'flip-strip' }, l.frames.map((fr, k) => { const t = el('canvas', { width: 48, height: 27, class: 'flip-thumb' + (k === i ? ' on' : ''), title: 'Frame ' + (k + 1) }); const cx = t.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, 48, 27); const src = brushCanvases.get(l.id + '#' + fr.id); if (src) cx.drawImage(src, 0, 0, 48, 27); else if (fr.data) { const im = new Image(); im.onload = () => cx.drawImage(im, 0, 0, 48, 27); im.src = fr.data; } t.addEventListener('click', () => flipGo(l, k)); return t; })),
    el('div', { class: 'lab-f' }, el('label', {}, 'Speed'), fpsSel),
    check('Onion skin (see the frames before/after)', () => l.onion !== false, (v) => (l.onion = v)),
    el('button', { onclick: () => setTool('brush') }, '✎ Draw on this frame'),
    el('div', { class: 'muted small' }, 'Tip: draw a bouncing ball over 8 frames, then press Space to play it. 12 fps is the classic cartoon speed.'))];
}
function renderProps(soft) {
  if (!propsEl) return;
  if (soft) { refreshers.forEach((f) => f()); return; }
  propsEl.innerHTML = ''; refreshers = [];
  propsEl.append(...toolPanel(), ...panelContent());
  const l = cur();
  if (!l) {
    if (!panel && !['brush', 'eraser', 'fill', 'shape', 'shape3d', 'doodle'].includes(tool)) {
      const b = doc.bg;
      propsEl.append(sec('Canvas',
        el('button', { onclick: resizeDoc }, `Size… (${doc.w}×${doc.h})`),
        select('Background', [['color', 'Color'], ['gradient', 'Gradient'], ['radial', 'Radial gradient'], ['transparent', 'See-through']], () => b.type, (v) => (b.type = v)),
        b.type !== 'transparent' ? color(b.type === 'color' ? 'Color' : 'Color 1', () => b.color, (v) => (b.color = v)) : null,
        b.type === 'gradient' || b.type === 'radial' ? color('Color 2', () => b.color2 || '#7b2ff7', (v) => (b.color2 = v)) : null,
        b.type === 'gradient' ? num('Angle', () => b.angle, (v) => (b.angle = v), 0, 360) : null));
      if (mode === 'design') propsEl.append(sec('Start from a template', grid('tpls', Object.keys(TEMPLATES).slice(0, 6).map((n) => el('button', { class: 'lab-tile tpl', onclick: () => useTemplate(n) }, el('b', {}, n))))));
    }
    return;
  }
  const name = el('input', { type: 'text', value: l.name });
  name.addEventListener('keydown', (e) => e.stopPropagation());
  name.addEventListener('change', () => { l.name = name.value; commit('Rename'); renderLayers(); });
  if (l.type === 'text') {
    const ta = el('textarea', { rows: 3 }); ta.value = l.text;
    ta.addEventListener('keydown', (e) => e.stopPropagation());
    ta.addEventListener('input', () => { l.text = ta.value; draw(); });
    ta.addEventListener('change', () => { commit('Edit text'); renderLayers(); });
    const al = el('div', { class: 'lab-seg' }, ['left', 'center', 'right'].map((a) => el('button', { class: l.align === a ? 'active' : '', onclick: () => { l.align = a; commit('Align text'); renderProps(); draw(); } }, a)));
    const fonts = el('select', {}, FONTS.map((f) => el('option', { value: f, style: { fontFamily: `"${f}"` } }, f)));
    if (!FONTS.includes(l.font)) fonts.appendChild(el('option', { value: l.font }, l.font));
    fonts.value = l.font;
    fonts.addEventListener('change', () => { l.font = fonts.value; commit('Font'); draw(); });
    propsEl.append(sec('Text', ta, el('div', { class: 'lab-f' }, el('label', {}, 'Font'), fonts),
      num('Size', () => l.size, (v) => (l.size = v), 6, Math.max(600, doc.h)),
      el('div', { class: 'lab-checks' }, check('Bold', () => l.bold, (v) => (l.bold = v)), check('Italic', () => l.italic, (v) => (l.italic = v))), al,
      num('Letter spacing', () => l.spacing || 0, (v) => (l.spacing = v), -10, 80),
      num('Line height', () => l.lineHeight || 1.15, (v) => (l.lineHeight = v), 0.6, 2.5, 0.05),
      color('Color', () => l.color, (v) => (l.color = v)),
      check('Gradient fill', () => l.gradient, (v) => (l.gradient = v)),
      l.gradient ? color('Color 2', () => l.color2, (v) => (l.color2 = v)) : null,
      l.gradient ? num('Gradient angle', () => l.gradAngle ?? 90, (v) => (l.gradAngle = v), 0, 360) : null,
      check('Outline', () => l.stroke, (v) => (l.stroke = v)),
      l.stroke ? num('Outline width', () => l.strokeW, (v) => (l.strokeW = v), 0, 80) : null,
      l.stroke ? color('Outline color', () => l.strokeColor, (v) => (l.strokeColor = v)) : null,
      check('Neon glow', () => !!l.glow, (v) => (l.glow = v ? l.color : null)),
      l.glow ? color('Glow color', () => l.glow, (v) => (l.glow = v)) : null,
      check('Background box', () => l.box, (v) => (l.box = v)),
      l.box ? color('Box color', () => l.boxColor, (v) => (l.boxColor = v)) : null));
  }
  if (l.type === 'shape') {
    const pickBtn = el('button', { class: 'shape-current', onclick: (e) => shapePicker(e.currentTarget, l.shape, (k) => { if (l.name === (SHAPE_LIB[l.shape] || {}).label) l.name = SHAPE_LIB[k].label; l.shape = k; commit('Change shape'); renderLayers(); renderProps(); draw(); }) },
      shapeIcon(l.shape, 22), el('span', {}, (SHAPE_LIB[l.shape] || SHAPE_LIB.rect).label), el('span', { class: 'muted' }, 'Change ▸'));
    l.sp = l.sp || {}; l.sfx = l.sfx || {};
    if (l.shape === 'star' && l.points && l.sp.points == null) l.sp.points = l.points;
    const params = (SHAPE_PARAMS[l.shape] || []).map(([k2, lab, mn, mx, st, d]) => num(lab, () => l.sp[k2] ?? d, (v) => (l.sp[k2] = v), mn, mx, st));
    const fk = fillKind(l);
    propsEl.append(sec('Shape', pickBtn,
      l.shape === 'rect' ? num('Corner radius', () => l.radius || 0, (v) => (l.radius = v), 0, Math.max(600, Math.min(l.w, l.h) / 2)) : null,
      ...params,
      el('div', { class: 'lab-btns' }, el('button', { title: 'Make width = height', onclick: () => { const s = Math.max(l.w, l.h); l.w = s; l.h = s; commit('Square up'); draw(); renderProps(); } }, '⬚ Equal sides'))));
    propsEl.append(sec('Shape style', grid('sstyles', Object.keys(SHAPE_STYLES).map((n) => el('button', { class: 'lab-tile sstyle', title: n, onclick: () => { SHAPE_STYLES[n](l); commit('Style ' + n); renderProps(); renderLayers(); draw(); } }, shapeStylePreview(l, n), el('span', {}, n))))));
    propsEl.append(sec('Fill',
      check('Fill', () => l.fill !== false, (v) => (l.fill = v)),
      l.fill !== false ? select('Type', [['solid', 'Solid color'], ['linear', 'Gradient'], ['radial', 'Radial gradient'], ['three', '3-color gradient'], ['photo', 'Photo inside']], () => fk, (v) => { l.fillType = v; l.gradient = v !== 'solid'; }) : null,
      l.fill !== false && fk !== 'photo' ? color(fk === 'solid' ? 'Color' : 'Color 1', () => l.color, (v) => (l.color = v)) : null,
      l.fill !== false && fk === 'three' ? color('Middle', () => l.color3 || '#ffb13d', (v) => (l.color3 = v)) : null,
      l.fill !== false && ['linear', 'radial', 'three'].includes(fk) ? color('Color 2', () => l.color2, (v) => (l.color2 = v)) : null,
      l.fill !== false && (fk === 'linear' || fk === 'three') ? num('Angle', () => l.gradAngle ?? 0, (v) => (l.gradAngle = v), 0, 360) : null,
      l.fill !== false && fk === 'photo' ? el('button', { onclick: async () => { const p = await api.labOpenImages(); if (p && p[0]) { image(p[0]); l.fillSrc = p[0]; commit('Photo fill'); draw(); renderLayers(); } } }, l.fillSrc ? 'Replace photo…' : 'Choose photo…') : null));
    propsEl.append(sec('Outline',
      num('Width', () => l.strokeW || 0, (v) => (l.strokeW = v), 0, 120),
      l.strokeW ? color('Color', () => l.strokeColor, (v) => (l.strokeColor = v)) : null,
      l.strokeW ? check('Gradient outline', () => l.strokeGrad, (v) => (l.strokeGrad = v)) : null,
      l.strokeW && l.strokeGrad ? color('Color 2', () => l.strokeColor2 || l.color2, (v) => (l.strokeColor2 = v)) : null,
      l.strokeW ? el('div', { class: 'lab-checks' }, check('Dashed', () => l.dash, (v) => (l.dash = v)), check('Neon glow', () => l.sfx.neon, (v) => (l.sfx.neon = v))) : null));
    propsEl.append(sec('Shape effects',
      num('3D bevel', () => l.sfx.bevel || 0, (v) => (l.sfx.bevel = v), 0, 1, 0.01),
      num('Inner shadow', () => l.sfx.inner || 0, (v) => (l.sfx.inner = v), 0, 1, 0.01),
      num('Long shadow', () => l.sfx.long || 0, (v) => (l.sfx.long = v), 0, 1.5, 0.01),
      l.sfx.long ? color('Long shadow color', () => /^#/.test(l.sfx.longColor || '') ? l.sfx.longColor : '#000000', (v) => (l.sfx.longColor = v + '59')) : null,
      el('div', { class: 'lab-checks' }, check('Glass shine', () => l.sfx.glass, (v) => (l.sfx.glass = v)), check('Sticker edge', () => l.sfx.sticker, (v) => (l.sfx.sticker = v)))));
  }
  if (l.type === 'obj3d') {
    const M = l.material;
    const items = [
      num('Turn X', () => l.rx || 0, (v) => (l.rx = v), -180, 180), num('Turn Y', () => l.ry || 0, (v) => (l.ry = v), -180, 180), num('Turn Z', () => l.rz || 0, (v) => (l.rz = v), -180, 180)];
    if (l.kind !== 'model') items.push(color('Color', () => M.color || '#ff3d6b', (v) => (M.color = v)),
      el('div', { class: 'lab-seg' }, [['Matte', 0, 0.85], ['Gloss', 0, 0.15], ['Dull metal', 1, 0.55], ['Polished metal', 1, 0.12]].map(([n, m, r]) => el('button', { class: M.metalness === m && M.roughness === r ? 'active' : '', onclick: () => { M.metalness = m; M.roughness = r; commit('Material'); renderProps(); draw(); } }, n))),
      num('Shine', () => 1 - (M.roughness ?? 0.4), (v) => (M.roughness = 1 - v), 0, 1, 0.01), num('Metal', () => M.metalness ?? 0, (v) => (M.metalness = v), 0, 1, 0.01));
    if (l.kind === 'text') {
      const tx = el('input', { type: 'text', value: l.params.text }); tx.addEventListener('keydown', (e) => e.stopPropagation());
      tx.addEventListener('change', () => { l.params.text = tx.value; commit('3D text'); draw(); renderLayers(); });
      items.unshift(el('div', { class: 'lab-f' }, el('label', {}, 'Text'), tx), num('Depth', () => l.params.depth ?? 0.3, (v) => (l.params.depth = v), 0.02, 1.5, 0.01));
    }
    if (l.kind === 'doodle') items.unshift(num('Thickness', () => l.params.depth ?? 0.22, (v) => (l.params.depth = v), 0.02, 1, 0.01));
    propsEl.append(sec('3D object', ...items, el('div', { class: 'muted small' }, 'Tip: drag the purple 3D handle, or hold Alt and drag the object, to turn it.')));
  }
  if (l.type === 'image') {
    const k = l.key || (l.key = { on: false, color: '#00ff00', tol: 30, soft: 10 });
    const mg = l.magic || (l.magic = { on: false, tol: 30, feather: 2 });
    if (l.mask) propsEl.append(sec('Photo frame',
      el('button', { onclick: () => chooseFramePhoto(l) }, l.src ? 'Replace photo…' : 'Choose photo…'),
      el('button', { onclick: (e) => shapePicker(e.currentTarget, l.mask, (s) => { l.mask = s; commit('Frame shape'); draw(); renderLayers(); }) }, shapeIcon(l.mask, 18), ' Frame shape ▸'),
      num('Photo zoom', () => l.fz || 1, (v) => (l.fz = v), 1, 4, 0.01), num('Border', () => l.frameW || 0, (v) => (l.frameW = v), 0, 80),
      l.frameW ? color('Border color', () => l.frameColor || '#ffffff', (v) => (l.frameColor = v)) : null,
      el('div', { class: 'muted small' }, 'Ctrl+drag moves the photo inside the frame.')));
    else propsEl.append(sec('Photo',
      num('Rounded corners', () => l.radius || 0, (v) => (l.radius = v), 0, 600),
      el('div', { class: 'lab-btns' }, el('button', { onclick: () => align('cover') }, 'Fill canvas'),
        el('button', { onclick: () => { const im = image(l.src); if (ready(im)) { l.h = l.w * im.naturalHeight / im.naturalWidth; commit('Reset ratio'); draw(); } } }, 'Reset ratio'))));
    if (l.src) propsEl.append(sec('Magic select (cut out)',
      check('Remove background automatically', () => mg.on, (v) => { mg.on = v; magicCache.delete(l.id); }),
      mg.on ? num('Strength', () => mg.tol, (v) => { mg.tol = v; }, 0, 100) : null,
      mg.on ? num('Soft edge', () => mg.feather, (v) => { mg.feather = v; }, 0, 12, 0.5) : null,
      el('div', { class: 'muted small' }, 'Finds the background from the picture edges and cuts the subject out.')),
    sec('Remove a color (green screen)',
      check('Remove a color', () => k.on, (v) => { k.on = v; const im = image(l.src); if (v && ready(im)) { const c = document.createElement('canvas'); c.width = 1; c.height = 1; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 1, 1, 0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; k.color = '#' + [d[0], d[1], d[2]].map((q) => q.toString(16).padStart(2, '0')).join(''); } }),
      k.on ? color('Color to remove', () => k.color, (v) => (k.color = v)) : null,
      k.on ? num('Tolerance', () => k.tol, (v) => (k.tol = v), 0, 100) : null,
      k.on ? num('Softness', () => k.soft, (v) => (k.soft = v), 0, 60) : null));
  }
  if (l.type === 'char') propsEl.append(...charProps(l));
  if (l.type === 'flip') propsEl.append(...flipProps(l));
  if (l.type === 'scene') propsEl.append(sec('Background', grid('scenes', Object.entries(SCENES).map(([k, n]) => el('button', { class: 'lab-tile scenetile' + (l.scene === k ? ' active' : ''), onclick: () => { l.scene = k; l.name = n; commit('Background'); refreshAll(); } }, scenePreview(k), el('span', {}, n)))),
    check('Still (no moving clouds, waves or stars)', () => l.still, (v) => (l.still = v)), el('div', { class: 'muted small' }, 'Backgrounds are locked so you can click the characters on top. Unlock with the lock icon in Layers.')));
  if (l.type === 'image' && l.src) { const t = l.toon || (l.toon = { on: false, levels: 6, lines: 0.6 }); propsEl.append(sec('Cartoon effect', check('Turn this photo into a cartoon', () => t.on, (v) => { t.on = v; toonCache.delete(l.id); }), t.on ? num('Colors', () => t.levels, (v) => (t.levels = v), 2, 12) : null, t.on ? num('Ink lines', () => t.lines, (v) => (t.lines = v), 0, 1, 0.01) : null)); }
  if (l.type === 'paint') propsEl.append(sec('Brush layer', el('div', { class: 'lab-btns' }, el('button', { onclick: () => setTool('brush') }, '✎ Paint here'), el('button', { onclick: () => { const c = paintCanvas(l); c.getContext('2d').clearRect(0, 0, c.width, c.height); c.__dirty = true; commit('Clear layer'); draw(); renderLayers(); } }, 'Clear'))));
  if (l.type !== 'paint' && l.type !== 'flip' && l.type !== 'scene') {
    propsEl.append(sec('Position & size',
      el('div', { class: 'lab-f' }, el('label', {}, 'Name'), name),
      num('X', () => Math.round(l.x), (v) => (l.x = v), -doc.w, doc.w * 2),
      num('Y', () => Math.round(l.y), (v) => (l.y = v), -doc.h, doc.h * 2),
      l.type !== 'text' ? num('Width', () => Math.round(l.w), (v) => (l.w = Math.max(4, v)), 4, doc.w * 3) : null,
      l.type !== 'text' ? num('Height', () => Math.round(l.h), (v) => (l.h = Math.max(4, v)), 4, doc.h * 3) : null,
      num('Scale', () => l.scale ?? 1, (v) => (l.scale = v), 0, 4, 0.01),
      num('Rotation', () => l.rot, (v) => (l.rot = v), -180, 180),
      el('div', { class: 'lab-btns' }, el('button', { onclick: () => { l.flipX = !l.flipX; commit('Flip'); draw(); } }, '⇋ Flip'), el('button', { onclick: () => { l.flipY = !l.flipY; commit('Flip'); draw(); } }, '⇵ Flip')),
      el('div', { class: 'lab-btns' }, [['l', '⇤', 'Left'], ['cx', '↔', 'Center'], ['r', '⇥', 'Right'], ['t', '⤒', 'Top'], ['cy', '↕', 'Middle'], ['b', '⤓', 'Bottom']].map(([k2, s, t]) => el('button', { title: 'Align ' + t, onclick: () => align(k2) }, s)))));
  }
  propsEl.append(sec('Look',
    el('div', { class: 'lab-tpls' }, Object.entries(LOOKS).map(([n, f]) => el('button', { class: 'mini', onclick: () => { l.filters = { ...f }; commit('Look ' + n); renderProps(); draw(); } }, n))),
    ...FILTERS.map(([k2, lab, mn, mx, d]) => num(lab, () => l.filters[k2] ?? d, (v) => (l.filters[k2] = v), mn, mx, mx - mn > 10 ? 1 : 0.01))));
  const s = l.shadow;
  propsEl.append(sec('Shadow / glow', check('Shadow', () => s.on, (v) => (s.on = v)),
    s.on ? color('Color', () => s.color, (v) => (s.color = v)) : null,
    s.on ? num('Blur', () => s.blur, (v) => (s.blur = v), 0, 160) : null,
    s.on ? num('Offset X', () => s.x, (v) => (s.x = v), -120, 120) : null,
    s.on ? num('Offset Y', () => s.y, (v) => (s.y = v), -120, 120) : null,
    s.on ? num('Strength', () => s.alpha, (v) => (s.alpha = v), 0, 1, 0.01) : null));
  if (ANIM()) propsEl.append(sec('Animate this layer', grid('presets', Object.keys(PRESETS).map((n) => el('button', { class: 'lab-tile mini2', onclick: () => applyPreset(n) }, n))),
    el('div', { class: 'muted small' }, 'Presets start at the current time. After adding a keyframe, any change you make at another time is recorded automatically.')));
}
function refreshAll() { renderTitle(); renderSide(); draw(); }

function setTool(t) {
  tool = t;
  if (['brush', 'eraser', 'fill', 'shape', 'shape3d', 'doodle', 'crop', 'picker', 'text'].includes(t)) panel = null;
  document.querySelectorAll('#labTools [data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === t && !panel));
  document.querySelectorAll('#labTools [data-panel]').forEach((b) => b.classList.toggle('active', b.dataset.panel === panel));
  if (stage) stage.style.cursor = t === 'brush' || t === 'eraser' ? 'none' : t === 'text' ? 'text' : ['shape', 'picker', 'crop', 'doodle', 'fill'].includes(t) ? 'crosshair' : 'default';
  if (t !== 'crop') cropRect = null;
  renderProps(); draw();
}
function setPanel(p) {
  panel = panel === p ? null : p;
  tool = 'select';
  setTool('select');
}
function chooseShape(k) { shapeKind = k; setTool('shape'); toast(`Drag on the picture to draw: ${SHAPE_LIB[k].label}`); }

// ---------- build / open / close ----------
function build() {
  const root = $('#lab');
  const tb = (t, ic, label, key) => el('button', { 'data-tool': t, title: `${label}${key ? ' (' + key + ')' : ''}`, onclick: () => setTool(t) }, icon(ic), el('span', {}, label));
  const pb = (p, ic, label, modes) => el('button', { 'data-panel': p, 'data-modes': modes || '', title: label, onclick: () => setPanel(p) }, icon(ic), el('span', {}, label));
  const ab = (ic, label, fn, title) => el('button', { title: title || label, onclick: fn }, icon(ic), el('span', {}, label));
  root.append(
    el('header', { class: 'lab-head' },
      el('div', { class: 'lab-brand' }, el('span', { id: 'labModeIcon' }), el('b', { id: 'labModeTitle' }), el('span', { id: 'labTitle', class: 'muted' })),
      el('div', { class: 'lab-modes', id: 'labModes' }, Object.entries(MODES).map(([m, d]) => el('button', { 'data-mode': m, onclick: () => switchMode(m) }, icon(d.icon), d.title.replace(' Lab', '')))),
      el('div', { class: 'lab-actions' },
        el('button', { title: 'Undo (Ctrl+Z)', class: 'lab-ib', html: ICON.undo, onclick: undo }), el('button', { title: 'Redo (Ctrl+Y)', class: 'lab-ib', html: ICON.redo, onclick: redo }),
        el('button', { onclick: () => useTemplate('Blank') }, 'New'),
        el('button', { onclick: openDesign }, 'Open'), el('button', { onclick: () => saveDesign(false) }, 'Save'),
        el('button', { onclick: resizeDoc }, 'Canvas'),
        el('button', { class: 'primary', onclick: (e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const anim = ANIM();
          contextMenu(r.left, r.bottom + 4, [
            ...(anim ? [{ label: 'Export video (MP4)', action: () => exportAnimation('mp4') }, { label: 'Export see-through video (WebM)', action: () => exportAnimation('webm') }, { label: 'Export animated GIF', action: () => exportAnimation('gif') }, '-'] : []),
            { label: anim ? 'Export current frame as PNG' : 'Export PNG (keeps see-through)', action: () => exportImage('png') },
            { label: 'Export JPG', action: () => exportImage('jpeg', 0.93) },
            { label: 'Export WebP', action: () => exportImage('webp', 0.92) },
            '-', { label: 'Export PNG + add to Media Pool', action: () => exportImage('png', 1, true), disabled: !window.__nitviProjectOpen || !window.__nitviProjectOpen() },
            { label: 'Save design as…', action: () => saveDesign(true) }
          ]);
        } }, 'Export ▾'),
        el('button', { title: 'Close (Esc)', class: 'lab-ib', onclick: closeLab }, '✕'))),
    el('div', { class: 'lab-body' },
      el('div', { id: 'labTools', class: 'lab-tools' },
        tb('select', 'pointer', 'Select', 'V'),
        pb('templates', 'grid', 'Templates'),
        tb('brush', 'brush', 'Brushes', 'B'), tb('eraser', 'eraser', 'Eraser', 'E'), tb('fill', 'bucket', 'Fill', 'G'),
        tb('text', 'type', 'Text', 'T'), pb('text', 'textstyle', 'Styles'),
        tb('shape', 'square', '2D shapes', 'U'), tb('shape3d', 'cube', '3D shapes', '3'), tb('doodle', 'doodle', '3D doodle', 'D'),
        pb('elements', 'elements', 'Elements'), pb('stickers', 'sticker', 'Stickers'), pb('effects', 'sparkle', 'Effects'),
        tb('crop', 'crop', 'Crop', 'C'), tb('picker', 'drop', 'Picker', 'I'),
        ab('image', 'Photo', importImages, 'Add photos (Ctrl+I)'), ab('webcam', 'Camera', cameraPhoto, 'Take a photo with your camera'),
        ab('download', 'Online', () => window.__openAssets && window.__openAssets('images', (p) => addImages([p])), 'Free photos & 3D models online'),
        pb('cartoon', 'cartoon', 'Cartoon'),
        pb('brand', 'palette', 'Brand kit')),
      el('div', { class: 'lab-center' },
        el('div', { id: 'labWrap', class: 'lab-stage' }, el('canvas', { id: 'labStage' }),
          el('div', { class: 'lab-zoom' }, el('button', { class: 'mini', onclick: () => zoomBy(1 / 1.25) }, '−'), el('span', { id: 'labZoom' }, '100%'), el('button', { class: 'mini', onclick: () => zoomBy(1.25) }, '+'), el('button', { class: 'mini', onclick: fit }, 'Fit'), el('button', { class: 'mini', onclick: () => { zoom = 1; ox = (wrap.clientWidth - doc.w) / 2; oy = (wrap.clientHeight - doc.h) / 2; draw(); } }, '1:1'))),
        el('div', { id: 'labTimeline', class: 'lab-timeline' },
          el('div', { class: 'lab-tl-bar' },
            el('button', { id: 'labPlay', class: 'primary', onclick: togglePlay }, '▶'),
            el('button', { title: 'Go to start', onclick: () => setTime(0) }, '⏮'),
            el('span', { id: 'labTime', class: 'lab-time' }, '0.00'),
            el('button', { onclick: keyAll, title: 'Add a keyframe for the selected layer (K)' }, '◆ Keyframe'),
            el('button', { onclick: deleteKeyAtTime, title: 'Delete the selected layer\'s keyframe at this time' }, '✕ Key'),
            el('button', { onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); contextMenu(r.left, r.top - 4, Object.keys(PRESETS).map((n) => ({ label: n, action: () => applyPreset(n) }))); } }, '✦ Presets ▾'),
            el('span', { style: { flex: 1 } }),
            el('label', { class: 'muted small' }, 'Length'), (() => { const i = el('input', { type: 'number', min: 0.5, max: 120, step: 0.5, class: 'lab-dur' }); i.addEventListener('keydown', (e) => e.stopPropagation()); i.addEventListener('change', () => { doc.anim.duration = clamp(+i.value || 5, 0.5, 120); commit('Length'); setTime(animT); }); refreshDur = () => { i.value = doc.anim.duration; }; return i; })(),
            el('label', { class: 'muted small' }, 'fps'), (() => { const s = el('select', {}, [24, 25, 30, 50, 60].map((f) => el('option', { value: f }, f))); s.addEventListener('change', () => { doc.anim.fps = +s.value; commit('FPS'); }); refreshFps = () => { s.value = doc.anim.fps; }; return s; })()),
          el('div', { class: 'lab-tl-scroll' }, el('canvas', { id: 'labTl' })))),
      el('aside', { class: 'lab-side' },
        el('div', { class: 'lab-side-tabs', id: 'labSideTabs' }, el('button', { 'data-tab': 'layers', onclick: () => { sideTab = 'layers'; renderSide(); } }, 'Layers'), el('button', { 'data-tab': 'history', onclick: () => { sideTab = 'history'; renderSide(); } }, 'History')),
        el('div', { id: 'labLayers', class: 'lab-layers' }), el('div', { id: 'labProps', class: 'lab-props' }))));
  stage = $('#labStage'); ctx = stage.getContext('2d'); wrap = $('#labWrap'); layersEl = $('#labLayers'); propsEl = $('#labProps');
  tl = $('#labTl'); tlCtx = tl.getContext('2d');
  tl.addEventListener('pointerdown', tlDown); tl.addEventListener('pointermove', tlMove); tl.addEventListener('pointerup', tlUp);
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointerleave', () => { brushPos = null; draw(); });
  stage.addEventListener('dblclick', (e) => { const h = hit(toDoc(e)); if (h && h.type === 'text') { sel = h.id; renderSide(); const ta = propsEl.querySelector('textarea'); if (ta) { ta.focus(); ta.select(); } } else if (h && h.type === 'image' && h.mask) chooseFramePhoto(h); });
  wrap.addEventListener('wheel', (e) => { e.preventDefault(); const r = stage.getBoundingClientRect(); zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  wrap.addEventListener('dragover', (e) => e.preventDefault());
  wrap.addEventListener('drop', async (e) => {
    e.preventDefault();
    const at = toDoc(e);
    const paths = [...e.dataTransfer.files].map((f) => api.pathForFile ? api.pathForFile(f) : f.path).filter((p) => p && /\.(png|jpe?g|webp|bmp|gif)$/i.test(p));
    const models = [...e.dataTransfer.files].map((f) => api.pathForFile ? api.pathForFile(f) : f.path).filter((p) => p && /\.(glb|gltf|obj)$/i.test(p));
    const mid = e.dataTransfer.getData('text/media-id');
    if (paths.length) await addImages(paths, at);
    for (const m of models) await add3D('model', { name: m.split(/[\\/]/).pop(), params: { path: m }, material: {}, x: at[0], y: at[1] });
    if (!paths.length && !models.length && mid && window.__nitviMediaPath) { const p = window.__nitviMediaPath(mid); if (p) await addImages([p], at); }
  });
  new ResizeObserver(() => draw()).observe(wrap);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') space = false; }, true);
}
let refreshDur = () => {}, refreshFps = () => {};
function zoomBy(k, cx, cy) {
  if (cx == null) { cx = wrap.clientWidth / 2; cy = wrap.clientHeight / 2; }
  const nz = clamp(zoom * k, 0.02, 16);
  ox = cx - ((cx - ox) * nz) / zoom; oy = cy - ((cy - oy) * nz) / zoom; zoom = nz; draw();
}
function onKey(e) {
  if (!open) return;
  if (document.querySelector('.modal-back') || document.querySelector('.shape-pop')) return;
  const typing = isTyping();
  const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  const eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (ctrl && k === 'z' && !typing) { eat(); e.shiftKey ? redo() : undo(); return; }
  if (ctrl && k === 'y' && !typing) { eat(); redo(); return; }
  if (ctrl && k === 's') { eat(); saveDesign(e.shiftKey); return; }
  if (ctrl && k === 'o') { eat(); openDesign(); return; }
  if (ctrl && k === 'd') { eat(); duplicate(); return; }
  if (ctrl && k === 'i') { eat(); importImages(); return; }
  if (ctrl && k === 'e') { eat(); ANIM() ? exportAnimation('mp4') : exportImage('png'); return; }
  if (ctrl && (k === '=' || k === '+')) { eat(); zoomBy(1.25); return; }
  if (ctrl && k === '-') { eat(); zoomBy(1 / 1.25); return; }
  if (ctrl && k === '0') { eat(); fit(); return; }
  e.stopImmediatePropagation();
  if (typing) return;
  if (e.code === 'Space') { e.preventDefault(); if (ANIM() && !drag) { togglePlay(); return; } space = true; return; }
  if (e.key === 'Escape') { if (cropRect || doodlePts) { cropRect = null; doodlePts = null; draw(); return; } if (tool !== 'select' || panel) { panel = null; setTool('select'); } else if (sel) { sel = null; refreshAll(); } else closeLab(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { remove(); return; }
  if (e.key === 'Enter' && tool === 'crop' && cropRect) { applyCrop(); return; }
  const l = cur();
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (arrows[e.key] && l && l.type !== 'paint') { e.preventDefault(); const s = e.shiftKey ? 10 : 1; l.x += arrows[e.key][0] * s; l.y += arrows[e.key][1] * s; draw(); renderProps(true); clearTimeout(nudgeT); nudgeT = setTimeout(() => commit('Nudge'), 400); return; }
  if (ANIM() && (e.key === ',' || e.key === '.')) { setTime(animT + (e.key === '.' ? 1 : -1) / doc.anim.fps); return; }
  if (ctrl) return;
  const map = { v: 'select', t: 'text', u: 'shape', b: 'brush', e: 'eraser', g: 'fill', c: 'crop', d: 'doodle', 3: 'shape3d' };
  if (map[k]) { setTool(map[k]); return; }
  if (k === 'i') { prevTool = tool; pickTarget = null; setTool('picker'); return; }
  if (k === 'k' && ANIM()) { keyAll(); return; }
  if (k === '[') { brush.size = Math.max(1, brush.size - (brush.size > 20 ? 5 : 1)); renderProps(true); draw(); }
  if (k === ']') { brush.size = Math.min(400, brush.size + (brush.size >= 20 ? 5 : 1)); renderProps(true); draw(); }
  if (k === '0') fit();
}

function loadModeDoc() {
  if (docs[mode]) { doc = docs[mode]; hist = hists[mode]; hpos = hist.length - 1; return; }
  let saved = null;
  try { saved = localStorage.getItem(storeKey()); } catch (e) {}
  try { doc = saved ? fixDoc(JSON.parse(saved)) : null; } catch (e) { doc = null; }
  hist = []; hpos = -1;
  if (!doc) {
    doc = newDoc();
    if (mode === 'picture') TEMPLATES['YouTube thumbnail'].build();
    if (mode === 'design') { doc = newDoc(1080, 1080); TEMPLATES['Instagram post'].build(); }
    if (mode === 'cartoon') {
      doc = newDoc(1920, 1080);
      doc.anim.duration = 6;
      doc.layers.push(baseLayer('scene', { name: SCENES.park, scene: 'park', w: 1920, h: 1080, locked: true }));
      const kid = baseLayer('char', { name: 'Boy', char: Object.assign(defaultChar('Boy'), { talk: true }), w: 410, h: 660, x: 620, y: 690, seed: 0.4 });
      const girl = baseLayer('char', { name: 'Girl', char: defaultChar('Girl'), w: 410, h: 660, x: 1280, y: 700, seed: 1.7, flipX: true });
      doc.layers.push(kid, girl);
      doc.layers.push(baseLayer('shape', { name: 'Speech bubble', shape: 'speechRound', x: 860, y: 250, w: 560, h: 260, color: '#ffffff', color2: '#ffffff', fillType: 'solid', fill: true, strokeW: 6, strokeColor: '#2b1d2e', gradient: false, gradAngle: 0, radius: 0, points: 5 }));
      doc.layers.push(baseLayer('text', { name: 'Speech', text: 'Hi! Welcome to\nmy cartoon!', x: 860, y: 232, font: 'Comic Sans MS', size: 54, bold: true, italic: false, align: 'center', color: '#2b1d2e', color2: '#2b1d2e', gradient: false, gradAngle: 90, stroke: false, strokeW: 0, strokeColor: '#000', spacing: 0, lineHeight: 1.1, box: false, boxColor: '#000' }));
      for (const [p, tt, v, e] of PRESETS['Pop in'](doc.layers[3], 0.3)) setKey(doc.layers[3], p, tt, v, e);
      for (const [p, tt, v, e] of PRESETS['Fade in'](doc.layers[4], 0.6)) setKey(doc.layers[4], p, tt, v, e);
    }
    if (mode === 'anim') {
      doc = newDoc(1920, 1080);
      doc.bg = { type: 'gradient', color: '#16121c', color2: '#3a1450', angle: 120 };
      const t = baseLayer('text', { name: 'Title', x: 960, y: 500, text: 'NITVI', font: 'Arial Black', size: 220, bold: true, italic: false, align: 'center', color: '#ffffff', color2: '#ffb13d', gradient: true, gradAngle: 90, stroke: false, strokeW: 0, strokeColor: '#000', spacing: 10, lineHeight: 1, box: false, boxColor: '#000', shadow: { on: true, color: '#ff3d6b', blur: 40, x: 0, y: 0, alpha: 0.8 } });
      const s = baseLayer('text', { name: 'Subtitle', x: 960, y: 680, text: 'animation lab', font: 'Segoe UI', size: 64, bold: false, italic: false, align: 'center', color: '#d9cfee', color2: '#fff', gradient: false, stroke: false, strokeW: 0, strokeColor: '#000', spacing: 12, lineHeight: 1, box: false, boxColor: '#000' });
      doc.layers.push(t, s);
      for (const [p, tt, v, e] of PRESETS['Pop in'](t, 0.2)) setKey(t, p, tt, v, e);
      for (const [p, tt, v, e] of PRESETS['Rise from bottom'](s, 0.6)) setKey(s, p, tt, v, e);
      for (const [p, tt, v, e] of PRESETS['Fade in'](s, 0.6)) setKey(s, p, tt, v, e);
    }
  }
  docs[mode] = doc; hists[mode] = hist;
  commit('Open');
  hists[mode] = hist;
}
function switchMode(m) {
  if (!MODES[m]) m = 'picture';
  if (doc) { docs[mode] = doc; hists[mode] = hist; }
  if (playing) togglePlay();
  mode = m; sel = null; panel = null;
  loadModeDoc();
  animT = 0; evalAt(0);
  $('#lab').classList.toggle('anim', ANIM());
  $('#labModeTitle').textContent = MODES[mode].title;
  $('#labModeIcon').innerHTML = ICON[MODES[mode].icon] || '';
  document.querySelectorAll('#labModes button').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  refreshDur(); refreshFps();
  if (mode === 'design') { panel = 'templates'; }
  if (mode === 'cartoon') { panel = 'cartoon'; }
  setTool('select');
  if (mode === 'design' || mode === 'cartoon') { const pn = mode === 'design' ? 'templates' : 'cartoon'; panel = pn; setTool('select'); panel = pn; document.querySelectorAll('#labTools [data-panel]').forEach((b) => b.classList.toggle('active', b.dataset.panel === panel)); renderProps(); }
  requestAnimationFrame(() => { refreshAll(); fit(); });
}

export function openLab(m = 'picture', paths) {
  if (!stage) build();
  open = true;
  $('#lab').style.display = 'grid';
  document.body.classList.add('lab-open');
  if (m !== mode || !doc) switchMode(m); else requestAnimationFrame(() => { refreshAll(); fit(); });
  if (doc.layers.some((l) => l.type === 'obj3d')) load3D().then(() => draw());
  if (paths && paths.length) addImages(paths);
}
export function closeLab() {
  if (playing) togglePlay();
  open = false;
  $('#lab').style.display = 'none';
  document.body.classList.remove('lab-open');
  document.querySelectorAll('.shape-pop').forEach((p) => p.remove());
}
export const labOpen = () => open;
// for self-tests
export const __lab = { addCharacter, addScene, addFlip, addComic, flipAdd, get doc() { return doc; }, get mode() { return mode; }, addText, addShape, add3D, addImages, addFrame, addSticker, exportImage, exportAnimation, useTemplate, setTool, setPanel, applyPreset, setTime, keyAll, select: (id) => { sel = id; refreshAll(); }, bucket, stroke: (pts) => { setTool('brush'); const l = paintLayer(); for (let i = 1; i < pts.length; i++) stroke(l, pts[i - 1], pts[i]); commit('Brush stroke'); draw(); }, doodle: (pts) => { doodlePts = pts; finishDoodle(); }, set brushType(t) { brush.type = t; } };
