// Picture Lab: make thumbnails, posters and pictures with layers (photos, text, shapes, brush),
// filters, blend modes, shadows and background removal. Exports PNG / JPG / WebP.
import { $, el, toast, uid, clamp, mediaUrl, contextMenu, isTyping, promptText } from './util.js';
import { icon } from './icons.js';
import { currentUser } from './users.js';

const api = window.nitvi;
const SIZES = [
  ['YouTube thumbnail', 1280, 720], ['Full HD', 1920, 1080], ['4K', 3840, 2160], ['Instagram post', 1080, 1080],
  ['Instagram portrait', 1080, 1350], ['Story / Reel / TikTok', 1080, 1920], ['Facebook cover', 1640, 624], ['Poster A4', 2480, 3508]
];
const FONTS = ['Segoe UI', 'Arial Black', 'Impact', 'Georgia', 'Times New Roman', 'Trebuchet MS', 'Verdana', 'Courier New', 'Comic Sans MS', 'Bahnschrift', 'Consolas'];
const BLENDS = { normal: 'source-over', multiply: 'multiply', screen: 'screen', overlay: 'overlay', darken: 'darken', lighten: 'lighten', 'color dodge': 'color-dodge', 'color burn': 'color-burn', 'hard light': 'hard-light', 'soft light': 'soft-light', difference: 'difference', exclusion: 'exclusion', hue: 'hue', saturation: 'saturation', color: 'color', luminosity: 'luminosity' };
const FILTERS = [['brightness', 'Brightness', 0, 2, 1], ['contrast', 'Contrast', 0, 2, 1], ['saturate', 'Saturation', 0, 3, 1], ['hue', 'Hue', -180, 180, 0], ['blur', 'Blur', 0, 40, 0], ['grayscale', 'Black & white', 0, 1, 0], ['sepia', 'Sepia', 0, 1, 0], ['invert', 'Invert', 0, 1, 0]];
const LOOKS = { None: {}, Vivid: { saturate: 1.5, contrast: 1.15 }, Warm: { sepia: 0.25, saturate: 1.2 }, Cool: { hue: -12, saturate: 1.1 }, Faded: { contrast: 0.8, brightness: 1.1, saturate: 0.7 }, Noir: { grayscale: 1, contrast: 1.4 }, Dramatic: { contrast: 1.5, saturate: 1.2, brightness: 0.9 }, Dreamy: { blur: 1.5, brightness: 1.15, saturate: 1.2 } };

let doc = null, sel = null, tool = 'select', open = false, zoom = 1, ox = 0, oy = 0;
let hist = [], hpos = -1, brush = { color: '#ff3d6b', size: 24, hardness: 0.7 }, shapeKind = 'rect', file = null, dirty = false;
const imgCache = new Map(), keyCache = new Map(), brushCanvases = new Map();
let stage, ctx, wrap, layersEl, propsEl;

const newDoc = (w = 1280, h = 720) => ({ w, h, bg: { type: 'color', color: '#16121c', color2: '#7b2ff7', angle: 135 }, layers: [] });
const L = (id) => doc.layers.find((l) => l.id === id);
const cur = () => L(sel);
const baseLayer = (type, extra) => Object.assign({ id: uid('lyr'), type, name: type, x: doc.w / 2, y: doc.h / 2, w: 400, h: 300, rot: 0, opacity: 1, blend: 'normal', visible: true, locked: false, flipX: false, filters: {}, shadow: { on: false, color: '#000000', blur: 20, x: 0, y: 8, alpha: 0.6 } }, extra);

// ---------- history ----------
function snapshot() {
  for (const l of doc.layers) if (l.type === 'paint') { const c = brushCanvases.get(l.id); if (c && c.__dirty) { l.data = c.toDataURL('image/png'); c.__dirty = false; } }
  return JSON.stringify(doc);
}
function commit() {
  hist = hist.slice(0, hpos + 1);
  hist.push(snapshot());
  if (hist.length > 60) hist.shift();
  hpos = hist.length - 1;
  dirty = true;
  autosave();
}
function restore(s) {
  doc = JSON.parse(s);
  brushCanvases.clear();
  if (!L(sel)) sel = null;
  refreshAll();
}
const undo = () => { if (hpos > 0) { hpos--; restore(hist[hpos]); toast('Undo'); } };
const redo = () => { if (hpos < hist.length - 1) { hpos++; restore(hist[hpos]); toast('Redo'); } };
let saveT;
function autosave() {
  clearTimeout(saveT);
  saveT = setTimeout(() => { try { localStorage.setItem('nitvi-lab-' + currentUser().id, hist[hpos]); } catch (e) {} }, 600);
}

// ---------- assets ----------
function image(path) {
  let im = imgCache.get(path);
  if (!im) {
    im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => draw();
    im.src = path.startsWith('data:') ? path : mediaUrl(path);
    imgCache.set(path, im);
  }
  return im;
}
const ready = (im) => im && im.complete && im.naturalWidth > 0;
// background removal by color key (keeps a cache per settings)
function keyed(l, im) {
  const k = l.key;
  if (!k || !k.on) return im;
  const id = `${l.id}|${l.src}|${k.color}|${k.tol}|${k.soft}`;
  let c = keyCache.get(l.id);
  if (c && c.__id === id) return c;
  c = document.createElement('canvas');
  c.width = im.naturalWidth; c.height = im.naturalHeight;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  const n = parseInt(k.color.slice(1), 16), kr = n >> 16, kg = (n >> 8) & 255, kb = n & 255;
  const tol = k.tol * 4.4, soft = Math.max(1, k.soft * 4.4);
  for (let i = 0; i < p.length; i += 4) {
    const dist = Math.sqrt((p[i] - kr) ** 2 + (p[i + 1] - kg) ** 2 + (p[i + 2] - kb) ** 2);
    if (dist < tol) p[i + 3] = 0; else if (dist < tol + soft) p[i + 3] = Math.round(p[i + 3] * (dist - tol) / soft);
  }
  x.putImageData(d, 0, 0);
  c.__id = id;
  keyCache.set(l.id, c);
  return c;
}
function paintCanvas(l) {
  let c = brushCanvases.get(l.id);
  if (!c || c.width !== doc.w || c.height !== doc.h) {
    c = document.createElement('canvas');
    c.width = doc.w; c.height = doc.h;
    brushCanvases.set(l.id, c);
    if (l.data) { const im = new Image(); im.onload = () => { c.getContext('2d').drawImage(im, 0, 0); draw(); }; im.src = l.data; }
  }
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
function textMetrics(l, x) {
  x.font = `${l.italic ? 'italic ' : ''}${l.bold ? '800' : '400'} ${l.size}px "${l.font}"`;
  const lines = String(l.text || ' ').split('\n');
  const lh = l.size * (l.lineHeight || 1.15);
  const w = Math.max(10, ...lines.map((s) => x.measureText(s).width + (l.spacing || 0) * s.length));
  return { lines, lh, w: w + (l.stroke ? l.strokeW : 0) + 8, h: lines.length * lh + (l.stroke ? l.strokeW : 0) };
}
function shapePath(x, l, w, h) {
  x.beginPath();
  if (l.shape === 'ellipse') x.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
  else if (l.shape === 'star') {
    const pts = l.points || 5;
    for (let i = 0; i < pts * 2; i++) {
      const r = i % 2 ? 0.45 : 1, a = -Math.PI / 2 + i * Math.PI / pts;
      x.lineTo(Math.cos(a) * w / 2 * r, Math.sin(a) * h / 2 * r);
    }
    x.closePath();
  } else if (l.shape === 'triangle') { x.moveTo(0, -h / 2); x.lineTo(w / 2, h / 2); x.lineTo(-w / 2, h / 2); x.closePath(); }
  else if (l.shape === 'arrow') {
    const t = h * 0.32;
    x.moveTo(-w / 2, -t / 2); x.lineTo(w / 2 - h / 2, -t / 2); x.lineTo(w / 2 - h / 2, -h / 2); x.lineTo(w / 2, 0);
    x.lineTo(w / 2 - h / 2, h / 2); x.lineTo(w / 2 - h / 2, t / 2); x.lineTo(-w / 2, t / 2); x.closePath();
  } else x.roundRect(-w / 2, -h / 2, w, h, Math.min(l.radius || 0, w / 2, h / 2));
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
  } else x.fillStyle = b.color;
  x.fillRect(0, 0, doc.w, doc.h);
}
function drawLayer(x, l, scale) {
  if (!l.visible) return;
  x.save();
  x.globalAlpha = l.opacity;
  x.globalCompositeOperation = BLENDS[l.blend] || 'source-over';
  x.filter = filterStr(l.filters || {}, scale);
  if (l.shadow && l.shadow.on) {
    const s = l.shadow, n = parseInt(s.color.slice(1), 16);
    x.shadowColor = `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${s.alpha})`;
    x.shadowBlur = s.blur * scale; x.shadowOffsetX = s.x * scale; x.shadowOffsetY = s.y * scale;
  }
  if (l.type === 'paint') { x.drawImage(paintCanvas(l), 0, 0); x.restore(); return; }
  x.translate(l.x, l.y);
  x.rotate((l.rot * Math.PI) / 180);
  if (l.flipX) x.scale(-1, 1);
  if (l.type === 'image') {
    const im = image(l.src);
    if (ready(im)) {
      const src = keyed(l, im);
      const c = l.crop || [0, 0, 1, 1];
      const sw = src.width || src.naturalWidth, sh = src.height || src.naturalHeight;
      if (l.radius) { x.beginPath(); x.roundRect(-l.w / 2, -l.h / 2, l.w, l.h, l.radius); x.clip(); }
      x.drawImage(src, c[0] * sw, c[1] * sh, (c[2] - c[0]) * sw, (c[3] - c[1]) * sh, -l.w / 2, -l.h / 2, l.w, l.h);
    }
  } else if (l.type === 'shape') {
    shapePath(x, l, l.w, l.h);
    if (l.fill !== false) { x.fillStyle = fillStyle(x, l, l.w, l.h, l.color, l.color2); x.fill(); }
    if (l.strokeW > 0) { x.shadowColor = 'transparent'; x.lineWidth = l.strokeW; x.strokeStyle = l.strokeColor; x.lineJoin = 'round'; x.stroke(); }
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
    m.lines.forEach((s, i) => {
      const y = -m.h / 2 + m.lh * (i + 0.5) + (l.stroke ? l.strokeW / 2 : 0);
      if (l.stroke && l.strokeW > 0) { x.lineWidth = l.strokeW * 2; x.strokeStyle = l.strokeColor; x.lineJoin = 'round'; x.strokeText(s, ax, y); x.shadowColor = 'transparent'; }
      x.fillStyle = fillStyle(x, l, m.w, m.h, l.color, l.color2);
      x.fillText(s, ax, y);
    });
  }
  x.restore();
}
function renderDoc(x, scale = 1) {
  x.save();
  drawBg(x);
  for (const l of doc.layers) drawLayer(x, l, scale);
  x.restore();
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
  // checkerboard under transparent areas
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, doc.w, doc.h); ctx.clip();
  const cs = 16 / zoom;
  ctx.fillStyle = '#2a2730'; ctx.fillRect(0, 0, doc.w, doc.h);
  ctx.fillStyle = '#35313c';
  for (let yy = 0, r = 0; yy < doc.h; yy += cs, r++) for (let xx = (r % 2) * cs; xx < doc.w; xx += cs * 2) ctx.fillRect(xx, yy, cs, cs);
  ctx.restore();
  ctx.drawImage(full, 0, 0);
  ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1 / zoom; ctx.strokeRect(0, 0, doc.w, doc.h);
  // selection handles
  const l = cur();
  if (l && l.type !== 'paint' && tool === 'select') {
    ctx.save();
    ctx.translate(l.x, l.y); ctx.rotate((l.rot * Math.PI) / 180);
    ctx.strokeStyle = '#ff3d6b'; ctx.lineWidth = 2 / zoom; ctx.setLineDash([6 / zoom, 4 / zoom]);
    ctx.strokeRect(-l.w / 2, -l.h / 2, l.w, l.h); ctx.setLineDash([]);
    const hs = 9 / zoom;
    ctx.fillStyle = '#fff';
    for (const [hx, hy] of handlePts(l)) { ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs); ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs); }
    ctx.beginPath(); ctx.moveTo(0, -l.h / 2); ctx.lineTo(0, -l.h / 2 - 30 / zoom); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -l.h / 2 - 30 / zoom, 6 / zoom, 0, Math.PI * 2); ctx.fillStyle = '#ff3d6b'; ctx.fill();
    ctx.restore();
  }
  if (guide) { ctx.strokeStyle = '#ff3d6b'; ctx.lineWidth = 1 / zoom; ctx.beginPath(); if (guide.v != null) { ctx.moveTo(guide.v, 0); ctx.lineTo(guide.v, doc.h); } if (guide.h != null) { ctx.moveTo(0, guide.h); ctx.lineTo(doc.w, guide.h); } ctx.stroke(); }
  if (brushPos && (tool === 'brush' || tool === 'eraser')) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1 / zoom; ctx.beginPath(); ctx.arc(brushPos[0], brushPos[1], brush.size / 2, 0, Math.PI * 2); ctx.stroke(); }
  $('#labZoom').textContent = Math.round(zoom * 100) + '%';
}
const handlePts = (l) => [[-l.w / 2, -l.h / 2], [l.w / 2, -l.h / 2], [l.w / 2, l.h / 2], [-l.w / 2, l.h / 2]];

function fit() {
  const W = wrap.clientWidth, H = wrap.clientHeight;
  zoom = Math.min((W - 60) / doc.w, (H - 60) / doc.h);
  ox = (W - doc.w * zoom) / 2; oy = (H - doc.h * zoom) / 2;
  draw();
}

// ---------- interaction ----------
let drag = null, guide = null, brushPos = null;
const toDoc = (e) => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left - ox) / zoom, (e.clientY - r.top - oy) / zoom]; };
const toLocal = (l, p) => { const a = (-l.rot * Math.PI) / 180, dx = p[0] - l.x, dy = p[1] - l.y; return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]; };
function hit(p) {
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const l = doc.layers[i];
    if (!l.visible || l.locked || l.type === 'paint') continue;
    const [u, v] = toLocal(l, p);
    if (Math.abs(u) <= l.w / 2 && Math.abs(v) <= l.h / 2) return l;
  }
  return null;
}
function paintLayer() {
  let l = cur();
  if (!l || l.type !== 'paint') {
    l = baseLayer('paint', { name: 'Brush ' + (doc.layers.filter((x) => x.type === 'paint').length + 1) });
    doc.layers.push(l); sel = l.id; renderLayers(); renderProps();
  }
  return l;
}
function stroke(l, a, b) {
  const c = paintCanvas(l), x = c.getContext('2d');
  x.save();
  x.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
  x.strokeStyle = brush.color; x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = brush.size;
  x.shadowColor = tool === 'eraser' ? 'transparent' : brush.color; x.shadowBlur = (1 - brush.hardness) * brush.size;
  x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke();
  x.restore();
  c.__dirty = true;
}
function onDown(e) {
  if (e.button === 1 || (e.button === 0 && space)) { drag = { pan: true, sx: e.clientX, sy: e.clientY, ox, oy }; return; }
  if (e.button !== 0) return;
  const p = toDoc(e);
  stage.setPointerCapture(e.pointerId);
  if (tool === 'brush' || tool === 'eraser') {
    const l = paintLayer();
    stroke(l, p, [p[0] + 0.01, p[1]]);
    drag = { paint: l, last: p };
    draw(); return;
  }
  if (tool === 'text') { addText(p); setTool('select'); return; }
  if (tool === 'shape') { drag = { newShape: true, start: p }; return; }
  if (tool === 'picker') { pickColor(p); return; }
  const l = cur();
  if (l && l.type !== 'paint' && !l.locked) {
    const [u, v] = toLocal(l, p), tol = 10 / zoom;
    if (Math.hypot(u, v + l.h / 2 + 30 / zoom) < tol * 1.2) { drag = { rot: l, start: p }; return; }
    const hi = handlePts(l).findIndex(([hx, hy]) => Math.abs(u - hx) < tol && Math.abs(v - hy) < tol);
    if (hi >= 0) { drag = { resize: l, hi, o: { x: l.x, y: l.y, w: l.w, h: l.h, size: l.size }, start: p }; return; }
  }
  const h = hit(p);
  sel = h ? h.id : null;
  renderLayers(); renderProps();
  if (h) drag = { move: h, start: p, o: [h.x, h.y] };
  draw();
}
function onMove(e) {
  const p = toDoc(e);
  brushPos = p;
  if (!drag) { if (tool === 'brush' || tool === 'eraser') draw(); return; }
  if (drag.pan) { ox = drag.ox + e.clientX - drag.sx; oy = drag.oy + e.clientY - drag.sy; draw(); return; }
  if (drag.paint) { stroke(drag.paint, drag.last, p); drag.last = p; draw(); return; }
  if (drag.newShape) { drag.end = p; const s = drag.start; guide = null; drawPreviewRect(s, p); return; }
  if (drag.move) {
    const l = drag.move;
    let nx = drag.o[0] + p[0] - drag.start[0], ny = drag.o[1] + p[1] - drag.start[1];
    guide = {};
    const snap = 8 / zoom;
    if (!e.altKey) {
      if (Math.abs(nx - doc.w / 2) < snap) { nx = doc.w / 2; guide.v = nx; }
      if (Math.abs(ny - doc.h / 2) < snap) { ny = doc.h / 2; guide.h = ny; }
    }
    l.x = nx; l.y = ny; draw(); return;
  }
  if (drag.rot) {
    const l = drag.rot;
    let a = (Math.atan2(p[1] - l.y, p[0] - l.x) * 180) / Math.PI + 90;
    if (e.shiftKey) a = Math.round(a / 15) * 15;
    l.rot = Math.round(a * 10) / 10; draw(); renderProps(true); return;
  }
  if (drag.resize) {
    const l = drag.resize, o = drag.o;
    const [u, v] = toLocal({ ...l, x: o.x, y: o.y }, p);
    const sx = [-1, 1, 1, -1][drag.hi], sy = [-1, -1, 1, 1][drag.hi];
    let w = Math.max(8, u * sx + o.w / 2), h = Math.max(8, v * sy + o.h / 2);
    const keep = l.type === 'text' || l.type === 'image' ? !e.shiftKey : e.shiftKey;
    if (keep) { const k = Math.max(w / o.w, h / o.h); w = o.w * k; h = o.h * k; }
    if (l.type === 'text') { l.size = Math.max(4, Math.round(o.size * (w / o.w))); }
    else { l.w = w; l.h = h; }
    // keep the opposite corner fixed
    const a = (l.rot * Math.PI) / 180, dw = ((l.type === 'text' ? o.w * (w / o.w) : w) - o.w) / 2 * sx, dh = ((l.type === 'text' ? o.h * (w / o.w) : h) - o.h) / 2 * sy;
    l.x = o.x + dw * Math.cos(a) - dh * Math.sin(a); l.y = o.y + dw * Math.sin(a) + dh * Math.cos(a);
    draw(); renderProps(true);
  }
}
function drawPreviewRect(a, b) {
  draw();
  ctx.save(); ctx.strokeStyle = '#ff3d6b'; ctx.lineWidth = 2 / zoom; ctx.setLineDash([6 / zoom, 4 / zoom]);
  ctx.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); ctx.restore();
}
function onUp() {
  if (!drag) return;
  const d = drag; drag = null; guide = null;
  if (d.newShape) {
    const a = d.start, b = d.end || [a[0] + 300, a[1] + 200];
    let w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]);
    if (w < 6 || h < 6) { w = 300; h = shapeKind === 'arrow' ? 120 : 200; }
    addShape(shapeKind, { x: (a[0] + (d.end ? b[0] : a[0] + w)) / 2, y: (a[1] + (d.end ? b[1] : a[1] + h)) / 2, w, h });
    setTool('select');
    return;
  }
  if (d.pan) return;
  commit(); renderProps(); draw();
}
function pickColor(p) {
  const fx = full.getContext('2d', { willReadFrequently: true }).getImageData(clamp(Math.round(p[0]), 0, doc.w - 1), clamp(Math.round(p[1]), 0, doc.h - 1), 1, 1).data;
  const hex = '#' + [fx[0], fx[1], fx[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
  const l = cur();
  if (l && pickTarget) { pickTarget(hex); pickTarget = null; }
  else { brush.color = hex; toast('Brush color ' + hex); }
  setTool(prevTool || 'select'); renderProps();
}
let pickTarget = null, prevTool = null, space = false;

// ---------- layer creation ----------
function add(l) { doc.layers.push(l); sel = l.id; commit(); refreshAll(); }
function addText(p, extra = {}) {
  add(baseLayer('text', Object.assign({ name: 'Text', x: p ? p[0] : doc.w / 2, y: p ? p[1] : doc.h / 2, text: 'Your text', font: 'Arial Black', size: Math.round(doc.h / 8), bold: true, italic: false, align: 'center', color: '#ffffff', color2: '#ffb13d', gradient: false, gradAngle: 90, stroke: true, strokeW: Math.round(doc.h / 160), strokeColor: '#000000', spacing: 0, lineHeight: 1.1, box: false, boxColor: '#ff3d6b', shadow: { on: true, color: '#000000', blur: 18, x: 0, y: 6, alpha: 0.6 } }, extra)));
}
function addShape(kind, extra = {}) {
  add(baseLayer('shape', Object.assign({ name: kind[0].toUpperCase() + kind.slice(1), shape: kind, color: '#ff3d6b', color2: '#7b2ff7', gradient: kind !== 'arrow', gradAngle: 0, fill: true, strokeW: 0, strokeColor: '#ffffff', radius: kind === 'rect' ? 24 : 0, points: 5 }, extra)));
}
async function addImages(paths) {
  for (const p of paths) {
    const im = image(p);
    await new Promise((r) => { if (ready(im)) r(); else { im.addEventListener('load', r, { once: true }); im.addEventListener('error', r, { once: true }); } });
    if (!ready(im)) { toast('Could not open ' + p.split(/[\\/]/).pop()); continue; }
    const k = Math.min(1, (doc.w * 0.9) / im.naturalWidth, (doc.h * 0.9) / im.naturalHeight);
    add(baseLayer('image', { name: p.split(/[\\/]/).pop(), src: p, w: im.naturalWidth * k, h: im.naturalHeight * k, radius: 0, key: { on: false, color: '#00ff00', tol: 30, soft: 10 } }));
  }
}
async function importImages() {
  const paths = await api.labOpenImages();
  if (paths && paths.length) await addImages(paths);
}
function duplicate() {
  const l = cur(); if (!l) return;
  if (l.type === 'paint') { const c = brushCanvases.get(l.id); if (c) l.data = c.toDataURL(); }
  const k = JSON.parse(JSON.stringify(l)); k.id = uid('lyr'); k.name = l.name + ' copy'; k.x += 24; k.y += 24;
  doc.layers.splice(doc.layers.indexOf(l) + 1, 0, k); sel = k.id; commit(); refreshAll();
}
function remove() {
  const l = cur(); if (!l) return;
  doc.layers = doc.layers.filter((x) => x !== l); sel = null; commit(); refreshAll();
}
function moveLayer(dir) {
  const l = cur(); if (!l) return;
  const i = doc.layers.indexOf(l), j = clamp(i + dir, 0, doc.layers.length - 1);
  if (i === j) return;
  doc.layers.splice(i, 1); doc.layers.splice(j, 0, l); commit(); refreshAll();
}
function align(how) {
  const l = cur(); if (!l || l.type === 'paint') return;
  if (how === 'cx') l.x = doc.w / 2; if (how === 'cy') l.y = doc.h / 2;
  if (how === 'l') l.x = l.w / 2; if (how === 'r') l.x = doc.w - l.w / 2; if (how === 't') l.y = l.h / 2; if (how === 'b') l.y = doc.h - l.h / 2;
  if (how === 'cover' && l.type === 'image') { const k = Math.max(doc.w / l.w, doc.h / l.h); l.w *= k; l.h *= k; l.x = doc.w / 2; l.y = doc.h / 2; l.rot = 0; }
  commit(); refreshAll();
}

// ---------- templates ----------
const TEMPLATES = {
  'YouTube thumbnail': () => {
    doc = newDoc(1280, 720); doc.bg = { type: 'gradient', color: '#ff7a3d', color2: '#7b2ff7', angle: 135 };
    doc.layers.push(baseLayer('shape', { name: 'Glow', shape: 'ellipse', x: 900, y: 360, w: 700, h: 700, color: '#ffffff', color2: '#ffffff', gradient: false, fill: true, strokeW: 0, strokeColor: '#fff', opacity: 0.18, filters: { blur: 30 } }));
    doc.layers.push(baseLayer('text', { name: 'Title', x: 420, y: 300, text: 'HOW I\nEDIT VIDEOS', font: 'Arial Black', size: 112, bold: true, align: 'left', color: '#ffffff', color2: '#ffe14d', gradient: true, gradAngle: 90, stroke: true, strokeW: 10, strokeColor: '#1a0b2e', spacing: 0, lineHeight: 1.0, box: false, boxColor: '#ff3d6b', rot: -4, shadow: { on: true, color: '#000000', blur: 24, x: 0, y: 10, alpha: 0.7 } }));
    doc.layers.push(baseLayer('shape', { name: 'Badge', shape: 'rect', x: 300, y: 560, w: 360, h: 90, radius: 45, color: '#ff3d6b', color2: '#ff7a3d', gradient: true, gradAngle: 0, fill: true, strokeW: 0, strokeColor: '#fff' }));
    doc.layers.push(baseLayer('text', { name: 'Badge text', x: 300, y: 560, text: 'IN 10 MINUTES', font: 'Arial Black', size: 40, bold: true, align: 'center', color: '#ffffff', color2: '#fff', gradient: false, stroke: false, strokeW: 0, strokeColor: '#000', spacing: 1, lineHeight: 1, box: false, boxColor: '#000' }));
    doc.layers.push(baseLayer('shape', { name: 'Arrow', shape: 'arrow', x: 860, y: 520, w: 260, h: 110, rot: -25, color: '#ffe14d', color2: '#ffe14d', gradient: false, fill: true, strokeW: 6, strokeColor: '#1a0b2e', radius: 0, shadow: { on: true, color: '#000000', blur: 16, x: 0, y: 6, alpha: 0.6 } }));
  },
  'Quote card': () => {
    doc = newDoc(1080, 1080); doc.bg = { type: 'gradient', color: '#1a1030', color2: '#3d1340', angle: 90 };
    doc.layers.push(baseLayer('text', { name: 'Quote mark', x: 540, y: 250, text: '“', font: 'Georgia', size: 300, bold: true, align: 'center', color: '#ff3d6b', color2: '#7b2ff7', gradient: true, gradAngle: 0, stroke: false, strokeW: 0, strokeColor: '#000', spacing: 0, lineHeight: 1, box: false, boxColor: '#000' }));
    doc.layers.push(baseLayer('text', { name: 'Quote', x: 540, y: 560, text: 'Make something\nyou are proud of.', font: 'Georgia', size: 76, bold: false, italic: true, align: 'center', color: '#ffffff', color2: '#fff', gradient: false, stroke: false, strokeW: 0, strokeColor: '#000', spacing: 0, lineHeight: 1.25, box: false, boxColor: '#000' }));
    doc.layers.push(baseLayer('text', { name: 'Author', x: 540, y: 820, text: '— NITVI', font: 'Segoe UI', size: 40, bold: true, align: 'center', color: '#ffb13d', color2: '#fff', gradient: false, stroke: false, strokeW: 0, strokeColor: '#000', spacing: 6, lineHeight: 1, box: false, boxColor: '#000' }));
  },
  'Story': () => {
    doc = newDoc(1080, 1920); doc.bg = { type: 'gradient', color: '#ff3d6b', color2: '#7b2ff7', angle: 70 };
    doc.layers.push(baseLayer('shape', { name: 'Card', shape: 'rect', x: 540, y: 960, w: 880, h: 1100, radius: 60, color: '#ffffff', color2: '#fff', gradient: false, fill: true, strokeW: 0, strokeColor: '#fff', opacity: 0.15 }));
    doc.layers.push(baseLayer('text', { name: 'Headline', x: 540, y: 700, text: 'NEW\nVIDEO', font: 'Impact', size: 260, bold: false, align: 'center', color: '#ffffff', color2: '#ffe14d', gradient: true, gradAngle: 90, stroke: false, strokeW: 0, strokeColor: '#000', spacing: 4, lineHeight: 1, box: false, boxColor: '#000', shadow: { on: true, color: '#2a0b3e', blur: 30, x: 0, y: 14, alpha: 0.6 } }));
    doc.layers.push(baseLayer('text', { name: 'CTA', x: 540, y: 1300, text: 'Link in bio', font: 'Segoe UI', size: 64, bold: true, align: 'center', color: '#1a0b2e', color2: '#fff', gradient: false, stroke: false, strokeW: 0, strokeColor: '#000', spacing: 0, lineHeight: 1, box: true, boxColor: '#ffe14d' }));
  },
  Blank: () => { doc = newDoc(doc ? doc.w : 1280, doc ? doc.h : 720); }
};
function useTemplate(name) {
  TEMPLATES[name]();
  sel = null; file = null; commit(); refreshAll(); fit();
}

// ---------- file ops ----------
async function exportImage(fmt = 'png', quality = 0.92, sendToPool = false) {
  const c = document.createElement('canvas'); c.width = doc.w; c.height = doc.h;
  const x = c.getContext('2d');
  if (fmt === 'jpeg' && doc.bg.type === 'transparent') { x.fillStyle = '#ffffff'; x.fillRect(0, 0, doc.w, doc.h); }
  renderDoc(x);
  let data;
  try { data = c.toDataURL('image/' + fmt, quality); } catch (e) { toast('Export failed: ' + e.message); return null; }
  const name = (file ? file.split(/[\\/]/).pop().replace(/\.nitvipic$/i, '') : 'Picture') ;
  const p = await api.labExport(data, name, fmt === 'jpeg' ? 'jpg' : fmt);
  if (!p) return null;
  toast('Saved ' + p);
  if (sendToPool && window.__nitviImport) { await window.__nitviImport([p]); toast('Added to the Media Pool'); }
  return p;
}
async function saveDesign(as) {
  const s = snapshot();
  const p = await api.labSaveDesign(s, as ? null : file, 'Design');
  if (p) { file = p; dirty = false; toast('Design saved'); renderTitle(); }
}
async function openDesign() {
  const r = await api.labOpenDesign();
  if (!r) return;
  try { doc = JSON.parse(r.text); } catch (e) { toast('Not a Nitvi design file'); return; }
  file = r.path; sel = null; brushCanvases.clear(); hist = []; hpos = -1; commit(); refreshAll(); fit();
}
async function resizeDoc() {
  const body = el('div', { class: 'lab-sizes' }, SIZES.map(([n, w, h]) => el('button', { onclick: () => { apply(w, h); } }, el('b', {}, n), el('span', { class: 'muted small' }, `${w}×${h}`))));
  const wI = el('input', { type: 'number', value: doc.w }), hI = el('input', { type: 'number', value: doc.h });
  [wI, hI].forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
  body.append(el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', marginTop: '10px' } }, 'Custom', wI, '×', hI, el('button', { class: 'primary', onclick: () => apply(+wI.value, +hI.value) }, 'Apply')));
  const back = el('div', { class: 'modal-back' }, el('div', { class: 'modal' }, el('h3', {}, 'Canvas size'), el('div', { class: 'mbody' }, body), el('div', { class: 'mfoot' }, el('button', { onclick: () => back.remove() }, 'Close'))));
  $('#modalRoot').appendChild(back);
  function apply(w, h) {
    if (!(w > 15 && h > 15 && w <= 8192 && h <= 8192)) { toast('Size must be 16–8192'); return; }
    const kx = w / doc.w, ky = h / doc.h;
    for (const l of doc.layers) if (l.type !== 'paint') { l.x *= kx; l.y *= ky; }
    doc.w = w; doc.h = h; brushCanvases.clear();
    back.remove(); commit(); refreshAll(); fit();
  }
}

// ---------- panels ----------
function renderTitle() { $('#labTitle').textContent = (file ? file.split(/[\\/]/).pop() : 'Untitled design') + ` · ${doc.w}×${doc.h}`; }
function renderLayers() {
  layersEl.innerHTML = '';
  [...doc.layers].reverse().forEach((l) => {
    const eye = el('button', { class: 'mini', title: 'Show / hide', onclick: (e) => { e.stopPropagation(); l.visible = !l.visible; commit(); renderLayers(); draw(); } }, l.visible ? '●' : '◌');
    const lock = el('button', { class: 'mini', title: 'Lock', onclick: (e) => { e.stopPropagation(); l.locked = !l.locked; commit(); renderLayers(); } }, l.locked ? '🔒' : '🔓');
    const row = el('div', { class: 'lab-layer' + (l.id === sel ? ' sel' : ''), draggable: 'true', onclick: () => { sel = l.id; if (tool !== 'brush' && tool !== 'eraser') setTool('select'); renderLayers(); renderProps(); draw(); } },
      el('span', { class: 'lab-ltype t-' + l.type }, { text: 'T', image: '▣', shape: '◆', paint: '✎' }[l.type]), el('span', { class: 'lab-lname' }, l.type === 'text' ? (l.text || '').split('\n')[0] || 'Text' : l.name), lock, eye);
    row.addEventListener('dblclick', async () => { const n = await promptText('Layer name', l.name); if (n) { l.name = n; commit(); renderLayers(); } });
    row.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/lab-layer', l.id); });
    row.addEventListener('dragover', (e) => e.preventDefault());
    row.addEventListener('drop', (e) => {
      const id = e.dataTransfer.getData('text/lab-layer'); const m = L(id); if (!m || m === l) return;
      doc.layers.splice(doc.layers.indexOf(m), 1); doc.layers.splice(doc.layers.indexOf(l) + 1, 0, m); commit(); refreshAll();
    });
    layersEl.appendChild(row);
  });
  if (!doc.layers.length) layersEl.appendChild(el('div', { class: 'muted small pad' }, 'No layers yet. Add text, a photo or a shape from the left toolbar, or pick a template.'));
}

const sec = (title, ...kids) => el('div', { class: 'lab-sec' }, el('h4', {}, title), ...kids);
function num(label, get, set, min, max, step = 1, live = true) {
  const r = el('input', { type: 'range', min, max, step }), n = el('input', { type: 'number', step });
  const upd = () => { const v = get(); r.value = v; if (document.activeElement !== n) n.value = +(+v).toFixed(step < 1 ? 2 : 0); };
  r.addEventListener('input', () => { set(+r.value); upd(); draw(); });
  r.addEventListener('change', () => commit());
  n.addEventListener('change', () => { set(+n.value); upd(); draw(); commit(); });
  n.addEventListener('keydown', (e) => e.stopPropagation());
  upd(); refreshers.push(upd);
  return el('div', { class: 'lab-f' }, el('label', {}, label), r, n);
}
function color(label, get, set) {
  const c = el('input', { type: 'color', value: get() });
  c.addEventListener('input', () => { set(c.value); draw(); });
  c.addEventListener('change', () => commit());
  const pick = el('button', { class: 'mini', title: 'Pick a color from the picture', onclick: () => { prevTool = tool; pickTarget = (hex) => { set(hex); commit(); }; setTool('picker'); toast('Click anywhere on the picture to pick a color'); } }, '⌖');
  return el('div', { class: 'lab-f' }, el('label', {}, label), el('div', { class: 'lab-colrow' }, c, pick));
}
function check(label, get, set) {
  const b = el('input', { type: 'checkbox' }); b.checked = !!get();
  b.addEventListener('change', () => { set(b.checked); draw(); commit(); renderProps(); });
  return el('label', { class: 'lab-check' }, b, label);
}
function select(label, opts, get, set) {
  const s = el('select', {}, opts.map((o) => el('option', { value: o }, o)));
  s.value = get();
  s.addEventListener('change', () => { set(s.value); draw(); commit(); renderProps(); });
  return el('div', { class: 'lab-f' }, el('label', {}, label), s);
}
let refreshers = [];
function renderProps(soft) {
  if (soft) { refreshers.forEach((f) => f()); return; }
  propsEl.innerHTML = ''; refreshers = [];
  const l = cur();
  if (tool === 'brush' || tool === 'eraser') {
    propsEl.append(sec(tool === 'brush' ? 'Brush' : 'Eraser',
      tool === 'brush' ? color('Color', () => brush.color, (v) => (brush.color = v)) : null,
      num('Size', () => brush.size, (v) => (brush.size = v), 1, 300),
      num('Hardness', () => brush.hardness, (v) => (brush.hardness = v), 0, 1, 0.05),
      el('div', { class: 'muted small' }, 'Paints on the selected brush layer (a new one is made if needed). Hold Space to pan.')));
  }
  if (!l) {
    const b = doc.bg;
    propsEl.append(sec('Background',
      select('Type', ['color', 'gradient', 'transparent'], () => b.type, (v) => (b.type = v)),
      b.type !== 'transparent' ? color(b.type === 'gradient' ? 'Color 1' : 'Color', () => b.color, (v) => (b.color = v)) : null,
      b.type === 'gradient' ? color('Color 2', () => b.color2, (v) => (b.color2 = v)) : null,
      b.type === 'gradient' ? num('Angle', () => b.angle, (v) => (b.angle = v), 0, 360) : null,
      el('button', { onclick: resizeDoc }, `Canvas size… (${doc.w}×${doc.h})`)));
    propsEl.append(sec('Templates', el('div', { class: 'lab-tpls' }, Object.keys(TEMPLATES).map((n) => el('button', { onclick: () => useTemplate(n) }, n)))));
    return;
  }
  const name = el('input', { type: 'text', value: l.name });
  name.addEventListener('keydown', (e) => e.stopPropagation());
  name.addEventListener('change', () => { l.name = name.value; commit(); renderLayers(); });
  if (l.type === 'text') {
    const ta = el('textarea', { rows: 3 }); ta.value = l.text;
    ta.addEventListener('keydown', (e) => e.stopPropagation());
    ta.addEventListener('input', () => { l.text = ta.value; draw(); renderLayers(); });
    ta.addEventListener('change', () => commit());
    const al = el('div', { class: 'lab-seg' }, ['left', 'center', 'right'].map((a) => el('button', { class: l.align === a ? 'active' : '', onclick: () => { l.align = a; commit(); renderProps(); draw(); } }, a)));
    const fonts = el('select', {}, FONTS.map((f) => el('option', { value: f, style: { fontFamily: f } }, f))); fonts.value = l.font;
    fonts.addEventListener('change', () => { l.font = fonts.value; commit(); draw(); });
    propsEl.append(sec('Text', ta, el('div', { class: 'lab-f' }, el('label', {}, 'Font'), fonts),
      num('Size', () => l.size, (v) => (l.size = v), 6, 600),
      el('div', { class: 'lab-checks' }, check('Bold', () => l.bold, (v) => (l.bold = v)), check('Italic', () => l.italic, (v) => (l.italic = v))), al,
      num('Letter spacing', () => l.spacing || 0, (v) => (l.spacing = v), -10, 60),
      num('Line height', () => l.lineHeight || 1.15, (v) => (l.lineHeight = v), 0.6, 2.5, 0.05),
      color('Color', () => l.color, (v) => (l.color = v)),
      check('Gradient fill', () => l.gradient, (v) => (l.gradient = v)),
      l.gradient ? color('Color 2', () => l.color2, (v) => (l.color2 = v)) : null,
      l.gradient ? num('Gradient angle', () => l.gradAngle ?? 90, (v) => (l.gradAngle = v), 0, 360) : null,
      check('Outline', () => l.stroke, (v) => (l.stroke = v)),
      l.stroke ? num('Outline width', () => l.strokeW, (v) => (l.strokeW = v), 0, 60) : null,
      l.stroke ? color('Outline color', () => l.strokeColor, (v) => (l.strokeColor = v)) : null,
      check('Background box', () => l.box, (v) => (l.box = v)),
      l.box ? color('Box color', () => l.boxColor, (v) => (l.boxColor = v)) : null));
  }
  if (l.type === 'shape') {
    propsEl.append(sec('Shape',
      select('Shape', ['rect', 'ellipse', 'triangle', 'star', 'arrow'], () => l.shape, (v) => (l.shape = v)),
      l.shape === 'rect' ? num('Corner radius', () => l.radius || 0, (v) => (l.radius = v), 0, 400) : null,
      l.shape === 'star' ? num('Points', () => l.points || 5, (v) => (l.points = v), 3, 16) : null,
      check('Fill', () => l.fill !== false, (v) => (l.fill = v)),
      color('Color', () => l.color, (v) => (l.color = v)),
      check('Gradient', () => l.gradient, (v) => (l.gradient = v)),
      l.gradient ? color('Color 2', () => l.color2, (v) => (l.color2 = v)) : null,
      l.gradient ? num('Gradient angle', () => l.gradAngle ?? 0, (v) => (l.gradAngle = v), 0, 360) : null,
      num('Outline', () => l.strokeW || 0, (v) => (l.strokeW = v), 0, 60),
      l.strokeW ? color('Outline color', () => l.strokeColor, (v) => (l.strokeColor = v)) : null));
  }
  if (l.type === 'image') {
    const k = l.key || (l.key = { on: false, color: '#00ff00', tol: 30, soft: 10 });
    propsEl.append(sec('Photo',
      num('Rounded corners', () => l.radius || 0, (v) => (l.radius = v), 0, 400),
      el('div', { class: 'lab-btns' }, el('button', { onclick: () => align('cover') }, 'Fill canvas'), el('button', { onclick: () => { l.flipX = !l.flipX; commit(); draw(); } }, 'Flip'),
        el('button', { onclick: () => { const im = image(l.src); if (ready(im)) { const kk = l.w / im.naturalWidth; l.h = im.naturalHeight * kk; commit(); draw(); } } }, 'Reset ratio'))),
      sec('Remove background (color)',
        check('Remove a color', () => k.on, (v) => { k.on = v; if (v && !l.__picked) { const im = image(l.src); if (ready(im)) { const c = document.createElement('canvas'); c.width = 1; c.height = 1; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 1, 1, 0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; k.color = '#' + [d[0], d[1], d[2]].map((q) => q.toString(16).padStart(2, '0')).join(''); } } }),
        k.on ? color('Color to remove', () => k.color, (v) => (k.color = v)) : null,
        k.on ? num('Tolerance', () => k.tol, (v) => (k.tol = v), 0, 100) : null,
        k.on ? num('Softness', () => k.soft, (v) => (k.soft = v), 0, 60) : null,
        el('div', { class: 'muted small' }, 'Great for green screens and plain backgrounds. Starts with the top-left corner color — use ⌖ to pick another.')));
  }
  if (l.type === 'paint') propsEl.append(sec('Brush layer', el('button', { onclick: () => { setTool('brush'); } }, '✎ Paint on this layer'), el('button', { onclick: () => { const c = paintCanvas(l); c.getContext('2d').clearRect(0, 0, c.width, c.height); c.__dirty = true; commit(); draw(); } }, 'Clear')));
  if (l.type !== 'paint') {
    propsEl.append(sec('Position',
      el('div', { class: 'lab-f' }, el('label', {}, 'Name'), name),
      num('X', () => Math.round(l.x), (v) => (l.x = v), -doc.w, doc.w * 2),
      num('Y', () => Math.round(l.y), (v) => (l.y = v), -doc.h, doc.h * 2),
      l.type !== 'text' ? num('Width', () => Math.round(l.w), (v) => (l.w = Math.max(4, v)), 4, doc.w * 3) : null,
      l.type !== 'text' ? num('Height', () => Math.round(l.h), (v) => (l.h = Math.max(4, v)), 4, doc.h * 3) : null,
      num('Rotation', () => l.rot, (v) => (l.rot = v), -180, 180),
      el('div', { class: 'lab-btns' }, [['l', '⇤'], ['cx', '↔'], ['r', '⇥'], ['t', '⤒'], ['cy', '↕'], ['b', '⤓']].map(([k2, s]) => el('button', { title: 'Align ' + k2, onclick: () => align(k2) }, s)))));
  }
  propsEl.append(sec('Look',
    num('Opacity', () => l.opacity, (v) => (l.opacity = v), 0, 1, 0.01),
    select('Blend', Object.keys(BLENDS), () => l.blend, (v) => (l.blend = v)),
    el('div', { class: 'lab-tpls' }, Object.entries(LOOKS).map(([n, f]) => el('button', { class: 'mini', onclick: () => { l.filters = { ...f }; commit(); renderProps(); draw(); } }, n))),
    ...FILTERS.map(([k2, lab, mn, mx, d]) => num(lab, () => l.filters[k2] ?? d, (v) => (l.filters[k2] = v), mn, mx, mx - mn > 10 ? 1 : 0.01))));
  const s = l.shadow;
  propsEl.append(sec('Shadow / glow', check('Shadow', () => s.on, (v) => (s.on = v)),
    s.on ? color('Color', () => s.color, (v) => (s.color = v)) : null,
    s.on ? num('Blur', () => s.blur, (v) => (s.blur = v), 0, 120) : null,
    s.on ? num('Offset X', () => s.x, (v) => (s.x = v), -100, 100) : null,
    s.on ? num('Offset Y', () => s.y, (v) => (s.y = v), -100, 100) : null,
    s.on ? num('Strength', () => s.alpha, (v) => (s.alpha = v), 0, 1, 0.01) : null,
    el('div', { class: 'muted small' }, 'Tip: a bright color with 0 offset makes a glow.')));
  propsEl.append(el('div', { class: 'lab-btns', style: { padding: '8px 10px' } }, el('button', { onclick: duplicate }, 'Duplicate'), el('button', { onclick: () => moveLayer(1) }, 'Up'), el('button', { onclick: () => moveLayer(-1) }, 'Down'), el('button', { class: 'danger', onclick: remove }, 'Delete')));
}
function refreshAll() { renderTitle(); renderLayers(); renderProps(); draw(); }

function setTool(t) {
  tool = t;
  document.querySelectorAll('#labTools button[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === t));
  stage.style.cursor = t === 'brush' || t === 'eraser' ? 'none' : t === 'text' ? 'text' : t === 'shape' || t === 'picker' ? 'crosshair' : 'default';
  renderProps(); draw();
}

// ---------- build / open / close ----------
function build() {
  const root = $('#lab');
  const tb = (t, ic, label, key) => el('button', { 'data-tool': t, title: `${label} (${key})`, onclick: () => setTool(t) }, icon(ic), el('span', {}, label));
  root.append(
    el('header', { class: 'lab-head' },
      el('div', { class: 'lab-brand' }, icon('image'), el('b', {}, 'Picture Lab'), el('span', { id: 'labTitle', class: 'muted' })),
      el('div', { class: 'lab-actions' },
        el('button', { title: 'Undo (Ctrl+Z)', onclick: undo }, icon('undo')), el('button', { title: 'Redo (Ctrl+Y)', onclick: redo }, icon('redo')),
        el('button', { onclick: () => { useTemplate('Blank'); } }, 'New'),
        el('button', { onclick: openDesign }, 'Open'), el('button', { onclick: () => saveDesign(false) }, 'Save'),
        el('button', { onclick: resizeDoc }, 'Size'),
        el('button', { class: 'primary', onclick: (e) => {
          const r = e.currentTarget.getBoundingClientRect();
          contextMenu(r.left, r.bottom + 4, [
            { label: 'Export PNG (keeps see-through)', action: () => exportImage('png') },
            { label: 'Export JPG', action: () => exportImage('jpeg', 0.93) },
            { label: 'Export WebP', action: () => exportImage('webp', 0.92) },
            '-', { label: 'Export PNG + add to Media Pool', action: () => exportImage('png', 1, true), disabled: !window.__nitviProjectOpen || !window.__nitviProjectOpen() },
            { label: 'Save design as…', action: () => saveDesign(true) }
          ]);
        } }, 'Export ▾'),
        el('button', { title: 'Close (Esc)', onclick: closeLab }, '✕'))),
    el('div', { class: 'lab-body' },
      el('div', { id: 'labTools', class: 'lab-tools' },
        tb('select', 'pointer', 'Select', 'V'), tb('text', 'type', 'Text', 'T'), tb('shape', 'square', 'Shape', 'U'), tb('brush', 'brush', 'Brush', 'B'), tb('eraser', 'eraser', 'Eraser', 'E'),
        el('button', { title: 'Add photos (Ctrl+I)', onclick: importImages }, icon('image'), el('span', {}, 'Photo')),
        el('button', { title: 'Pick color (I)', 'data-tool': 'picker', onclick: () => { prevTool = tool; pickTarget = null; setTool('picker'); } }, icon('drop'), el('span', {}, 'Picker')),
        el('div', { class: 'lab-shape-kinds', id: 'labShapes' }, ['rect', 'ellipse', 'triangle', 'star', 'arrow'].map((k) => el('button', { class: 'mini' + (k === shapeKind ? ' active' : ''), title: k, 'data-k': k, onclick: (e) => { shapeKind = k; document.querySelectorAll('#labShapes button').forEach((b) => b.classList.toggle('active', b.dataset.k === k)); setTool('shape'); } }, { rect: '▭', ellipse: '◯', triangle: '△', star: '☆', arrow: '➜' }[k])))),
      el('div', { id: 'labWrap', class: 'lab-stage' }, el('canvas', { id: 'labStage' }),
        el('div', { class: 'lab-zoom' }, el('button', { class: 'mini', onclick: () => zoomBy(1 / 1.25) }, '−'), el('span', { id: 'labZoom' }, '100%'), el('button', { class: 'mini', onclick: () => zoomBy(1.25) }, '+'), el('button', { class: 'mini', onclick: fit }, 'Fit'))),
      el('aside', { class: 'lab-side' }, el('div', { class: 'lab-side-head' }, 'Layers', el('span', { class: 'muted small' }, 'drag to reorder')), el('div', { id: 'labLayers', class: 'lab-layers' }), el('div', { id: 'labProps', class: 'lab-props' }))));
  stage = $('#labStage'); ctx = stage.getContext('2d'); wrap = $('#labWrap'); layersEl = $('#labLayers'); propsEl = $('#labProps');
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointerleave', () => { brushPos = null; draw(); });
  stage.addEventListener('dblclick', (e) => { const h = hit(toDoc(e)); if (h && h.type === 'text') { sel = h.id; renderProps(); const ta = propsEl.querySelector('textarea'); if (ta) { ta.focus(); ta.select(); } } });
  wrap.addEventListener('wheel', (e) => { e.preventDefault(); const r = stage.getBoundingClientRect(); zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  wrap.addEventListener('dragover', (e) => e.preventDefault());
  wrap.addEventListener('drop', async (e) => {
    e.preventDefault();
    const paths = [...e.dataTransfer.files].map((f) => api.pathForFile ? api.pathForFile(f) : f.path).filter((p) => p && /\.(png|jpe?g|webp|bmp|gif)$/i.test(p));
    const mid = e.dataTransfer.getData('text/media-id');
    if (paths.length) await addImages(paths);
    else if (mid && window.__nitviMediaPath) { const p = window.__nitviMediaPath(mid); if (p) await addImages([p]); }
  });
  new ResizeObserver(() => draw()).observe(wrap);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') { space = false; } }, true);
}
function zoomBy(k, cx, cy) {
  if (cx == null) { cx = wrap.clientWidth / 2; cy = wrap.clientHeight / 2; }
  const nz = clamp(zoom * k, 0.05, 8);
  ox = cx - ((cx - ox) * nz) / zoom; oy = cy - ((cy - oy) * nz) / zoom; zoom = nz; draw();
}
function onKey(e) {
  if (!open) return;
  if (document.querySelector('.modal-back')) return;
  const typing = isTyping();
  const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (ctrl && k === 'z' && !typing) { e.preventDefault(); e.stopImmediatePropagation(); e.shiftKey ? redo() : undo(); return; }
  if (ctrl && k === 'y' && !typing) { e.preventDefault(); e.stopImmediatePropagation(); redo(); return; }
  if (ctrl && k === 's') { e.preventDefault(); e.stopImmediatePropagation(); saveDesign(false); return; }
  if (ctrl && k === 'd') { e.preventDefault(); e.stopImmediatePropagation(); duplicate(); return; }
  if (ctrl && k === 'i') { e.preventDefault(); e.stopImmediatePropagation(); importImages(); return; }
  if (ctrl && k === 'e') { e.preventDefault(); e.stopImmediatePropagation(); exportImage('png'); return; }
  e.stopImmediatePropagation();
  if (typing) return;
  if (e.code === 'Space') { space = true; e.preventDefault(); return; }
  if (e.key === 'Escape') { if (tool !== 'select') setTool('select'); else if (sel) { sel = null; refreshAll(); } else closeLab(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { remove(); return; }
  const l = cur();
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (arrows[e.key] && l && l.type !== 'paint') { e.preventDefault(); const s = e.shiftKey ? 10 : 1; l.x += arrows[e.key][0] * s; l.y += arrows[e.key][1] * s; draw(); renderProps(true); clearTimeout(nudgeT); nudgeT = setTimeout(commit, 400); return; }
  if (ctrl) return;
  const map = { v: 'select', t: 'text', u: 'shape', b: 'brush', e: 'eraser' };
  if (map[k]) { setTool(map[k]); return; }
  if (k === 'i') { prevTool = tool; pickTarget = null; setTool('picker'); return; }
  if (k === '[') { brush.size = Math.max(1, brush.size - 4); renderProps(true); draw(); }
  if (k === ']') { brush.size = Math.min(300, brush.size + 4); renderProps(true); draw(); }
  if (k === '0') fit();
}
let nudgeT;

export function openLab(paths) {
  if (!stage) build();
  open = true;
  $('#lab').style.display = 'grid';
  document.body.classList.add('lab-open');
  if (!doc) {
    let saved = null;
    try { saved = localStorage.getItem('nitvi-lab-' + currentUser().id); } catch (e) {}
    try { doc = saved ? JSON.parse(saved) : null; } catch (e) { doc = null; }
    if (!doc) { doc = newDoc(); TEMPLATES['YouTube thumbnail'](); }
    hist = []; hpos = -1; commit();
  }
  requestAnimationFrame(() => { refreshAll(); fit(); setTool(tool); if (paths && paths.length) addImages(paths); });
}
export function closeLab() {
  open = false;
  $('#lab').style.display = 'none';
  document.body.classList.remove('lab-open');
}
export const labOpen = () => open;
// for self-tests
export const __lab = { get doc() { return doc; }, addText, addShape, addImages, exportImage, useTemplate, setTool, select: (id) => { sel = id; refreshAll(); } };
