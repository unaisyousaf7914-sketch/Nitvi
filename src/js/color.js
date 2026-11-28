// Color page: primary wheels, curves, LUTs, grade copy/paste and video scopes.
import { store, defaultGrade } from './store.js';
import { engine } from './engine.js';
import { $, el, clamp, toast, uid, deepClone } from './util.js';
import { slider, selectField } from './inspector.js';
import { sampleCurve, parseCube } from './gl.js';

const WHEELS = [
  { key: 'lift', label: 'Lift', master: 'liftM', mmin: -0.5, mmax: 0.5, k: 0.3 },
  { key: 'gamma', label: 'Gamma', master: 'gammaM', mmin: -0.8, mmax: 0.8, k: 0.35 },
  { key: 'gain', label: 'Gain', master: 'gainM', mmin: -1, mmax: 1.5, k: 0.6 },
  { key: 'offset', label: 'Offset', master: 'offsetM', mmin: -0.5, mmax: 0.5, k: 0.25 }
];

let gradeClipboard = null;
let curveChannel = 'm';

export function colorClip() {
  const sel = store.primaryClip(['video', 'image', 'title', 'solid', 'adjustment']);
  if (sel) return sel;
  return store.topVideoClipAt(store.ui.playhead);
}

function hsvToRgb(h, s, v) {
  const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5), f(3), f(1)];
}

function wheelToRgb(x, y, k) {
  const r = Math.min(1, Math.hypot(x, y));
  if (r < 1e-4) return [0, 0, 0];
  const hue = ((Math.atan2(-y, x) * 180) / Math.PI + 360) % 360;
  const c = hsvToRgb(hue, 1, 1);
  const m = (c[0] + c[1] + c[2]) / 3;
  return c.map((v) => (v - m) * r * k);
}

function drawWheel(cv, pos) {
  const ctx = cv.getContext('2d');
  const s = cv.width, R = s / 2 - 4, cx = s / 2, cy = s / 2;
  ctx.clearRect(0, 0, s, s);
  const img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (x - cx) / R, dy = (y - cy) / R, d = Math.hypot(dx, dy);
    if (d > 1) continue;
    const hue = ((Math.atan2(-dy, dx) * 180) / Math.PI + 360) % 360;
    const c = hsvToRgb(hue, d * 0.75, 0.42);
    const i = (y * s + x) * 4;
    img.data[i] = c[0] * 255; img.data[i + 1] = c[1] * 255; img.data[i + 2] = c[2] * 255;
    img.data[i + 3] = d > 0.97 ? (1 - d) * 255 * 33 : 255;
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = 'rgba(255,255,255,.25)';
  ctx.beginPath(); ctx.moveTo(cx - 6, cy); ctx.lineTo(cx + 6, cy); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx, cy + 6); ctx.stroke();
  const px = cx + pos[0] * R, py = cy + pos[1] * R;
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#000'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(px, py, 8, 0, Math.PI * 2); ctx.stroke();
}

function wheelBox(clip, W) {
  const g = clip.grade;
  g.wheelPos = g.wheelPos || {};
  const pos = g.wheelPos[W.key] || [0, 0];
  const cv = el('canvas', { width: 130, height: 130, title: 'Drag to tint. Double-click to reset.' });
  const vals = el('div', { class: 'vals' });
  const showVals = () => {
    const v = g[W.key], m = g[W.master];
    vals.textContent = `R ${(v[0] + m).toFixed(2)}  G ${(v[1] + m).toFixed(2)}  B ${(v[2] + m).toFixed(2)}`;
  };
  const set = (x, y, commit) => {
    const r = Math.hypot(x, y);
    if (r > 1) { x /= r; y /= r; }
    g.wheelPos[W.key] = [x, y];
    g[W.key] = wheelToRgb(x, y, W.k);
    drawWheel(cv, [x, y]);
    showVals();
    engine.needsRender = true;
    if (commit) store.commit('wheel');
  };
  let dragging = false;
  const fromEvent = (e) => {
    const r = cv.getBoundingClientRect();
    const R = r.width / 2 - 4;
    return [(e.clientX - r.left - r.width / 2) / R, (e.clientY - r.top - r.height / 2) / R];
  };
  let start = null;
  cv.addEventListener('mousedown', (e) => {
    dragging = true;
    // relative drag gives fine control (hold Shift for even finer)
    start = { m: fromEvent(e), p: (g.wheelPos[W.key] || [0, 0]).slice() };
    const mv = (ev) => {
      if (!dragging) return;
      const m = fromEvent(ev);
      const f = ev.shiftKey ? 0.2 : 1;
      set(start.p[0] + (m[0] - start.m[0]) * f, start.p[1] + (m[1] - start.m[1]) * f, false);
    };
    const up = () => { dragging = false; window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); store.commit('wheel'); };
    window.addEventListener('mousemove', mv);
    window.addEventListener('mouseup', up);
  });
  cv.addEventListener('dblclick', () => { set(0, 0, false); g[W.master] = 0; store.commit('reset wheel'); renderColor(); });
  drawWheel(cv, pos);
  showVals();
  const master = el('input', { type: 'range', min: W.mmin, max: W.mmax, step: 0.001, value: g[W.master], title: 'Master ' + W.label + ' (double-click to reset)' });
  master.addEventListener('input', () => { g[W.master] = +master.value; showVals(); engine.needsRender = true; });
  master.addEventListener('change', () => store.commit('master'));
  master.addEventListener('dblclick', () => { g[W.master] = 0; master.value = 0; showVals(); engine.needsRender = true; store.commit('master'); });
  return el('div', { class: 'wheel-box' }, el('h5', {}, W.label), cv, master, vals);
}

function curveBox(clip) {
  const g = clip.grade;
  const size = 200;
  const cv = el('canvas', { width: size, height: size, title: 'Click to add a point, drag to move, double-click a point to delete' });
  const tabs = el('div', { style: { display: 'flex', gap: '3px', marginBottom: '4px' } });
  const colors = { m: '#ddd', r: '#ff5a5a', g: '#4cd964', b: '#4f8cff' };
  const draw = () => {
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#111'; ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#2a2a2a';
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo((i * size) / 4, 0); ctx.lineTo((i * size) / 4, size); ctx.moveTo(0, (i * size) / 4); ctx.lineTo(size, (i * size) / 4); ctx.stroke(); }
    ctx.strokeStyle = '#333'; ctx.beginPath(); ctx.moveTo(0, size); ctx.lineTo(size, 0); ctx.stroke();
    for (const ch of ['m', 'r', 'g', 'b']) {
      if (ch !== curveChannel && JSON.stringify(g.curves[ch]) === '[[0,0],[1,1]]') continue;
      const s = sampleCurve(g.curves[ch]);
      ctx.strokeStyle = colors[ch]; ctx.globalAlpha = ch === curveChannel ? 1 : 0.35; ctx.lineWidth = ch === curveChannel ? 2 : 1;
      ctx.beginPath();
      for (let i = 0; i < 256; i++) { const x = (i / 255) * size, y = size - s[i] * size; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const p of g.curves[curveChannel]) {
      ctx.fillStyle = colors[curveChannel];
      ctx.beginPath(); ctx.arc(p[0] * size, size - p[1] * size, 4, 0, Math.PI * 2); ctx.fill();
    }
  };
  for (const ch of ['m', 'r', 'g', 'b']) {
    const b = el('button', { class: 'toggle' + (ch === curveChannel ? ' active' : ''), style: { padding: '1px 8px', color: colors[ch] } }, ch === 'm' ? 'Y' : ch.toUpperCase());
    b.addEventListener('click', () => { curveChannel = ch; tabs.querySelectorAll('button').forEach((x) => x.classList.remove('active')); b.classList.add('active'); draw(); });
    tabs.appendChild(b);
  }
  const reset = el('button', { style: { padding: '1px 8px', marginLeft: 'auto' }, onclick: () => { g.curves[curveChannel] = [[0, 0], [1, 1]]; draw(); engine.needsRender = true; store.commit('curve'); } }, 'Reset');
  tabs.appendChild(reset);
  const pt = (e) => { const r = cv.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp(1 - (e.clientY - r.top) / r.height, 0, 1)]; };
  cv.addEventListener('mousedown', (e) => {
    const pts = g.curves[curveChannel];
    const p = pt(e);
    let idx = pts.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05);
    if (idx < 0) { pts.push(p); pts.sort((a, b) => a[0] - b[0]); idx = pts.indexOf(p); }
    const mv = (ev) => {
      const q = pt(ev);
      const isEnd = idx === 0 || idx === pts.length - 1;
      if (!isEnd) {
        const lo = pts[idx - 1][0] + 0.01, hi = pts[idx + 1][0] - 0.01;
        pts[idx][0] = clamp(q[0], lo, hi);
      }
      pts[idx][1] = q[1];
      draw(); engine.needsRender = true;
    };
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); store.commit('curve'); };
    window.addEventListener('mousemove', mv);
    window.addEventListener('mouseup', up);
    draw(); engine.needsRender = true;
  });
  cv.addEventListener('dblclick', (e) => {
    const pts = g.curves[curveChannel];
    const p = pt(e);
    const idx = pts.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05);
    if (idx > 0 && idx < pts.length - 1) { pts.splice(idx, 1); draw(); engine.needsRender = true; store.commit('curve'); }
  });
  draw();
  return el('div', { class: 'wheel-box curve-box' }, el('h5', {}, 'Curves'), tabs, cv);
}

async function loadLut(clip) {
  const r = await window.nitvi.openLut();
  if (!r) return;
  try {
    parseCube(r.text);
  } catch (e) { toast(e.message); return; }
  const id = uid('lut');
  store.project.luts[id] = { name: r.name, path: r.path, text: r.text };
  clip.grade.lut = id;
  clip.grade.lutMix = 1;
  engine.needsRender = true;
  store.commit('lut');
  renderColor();
  toast('LUT loaded: ' + r.name);
}

export function renderColor() {
  const body = $('#colorBody');
  body.innerHTML = '';
  renderStrip();
  const clip = colorClip();
  $('#colorTitle').textContent = clip ? `Color — ${clip.kind === 'title' ? 'Title' : clip.name}` : 'Color';
  if (!clip || !clip.grade) {
    body.appendChild(el('div', { class: 'muted pad' }, 'Put a video clip under the playhead or pick one from the strip below to start grading.'));
    return;
  }
  const g = clip.grade;
  for (const W of WHEELS) body.appendChild(wheelBox(clip, W));
  body.appendChild(curveBox(clip));
  const s = (label, key, min, max, step, def, extra = {}) =>
    slider({ label, min, max, step, def, get: () => g[key], set: (v) => (g[key] = v), ...extra });
  const lutOptions = [['', 'None'], ...Object.entries(store.project.luts).map(([id, l]) => [id, l.name])];
  const sliders = el('div', { class: 'color-sliders' },
    s('Exposure', 'exposure', -4, 4, 0.01, 0),
    s('Contrast', 'contrast', 0, 2.5, 0.01, 1),
    s('Pivot', 'pivot', 0, 1, 0.001, 0.435),
    s('Saturation', 'saturation', 0, 2.5, 0.01, 1, { scale: 100, decimals: 0 }),
    s('Hue', 'hue', -180, 180, 0.5, 0, { decimals: 1 }),
    s('Temperature', 'temperature', -100, 100, 0.5, 0, { decimals: 1 }),
    s('Tint', 'tint', -100, 100, 0.5, 0, { decimals: 1 }),
    s('Shadows', 'shadows', -1, 1, 0.005, 0, { scale: 100, decimals: 0 }),
    s('Highlights', 'highlights', -1, 1, 0.005, 0, { scale: 100, decimals: 0 }),
    s('Vignette', 'vignette', -1, 1, 0.01, 0, { scale: 100, decimals: 0 }),
    s('Sharpen', 'sharpen', 0, 1, 0.01, 0, { scale: 100, decimals: 0 }),
    selectField('LUT', lutOptions, () => g.lut || '', (v) => (g.lut = v || null)),
    s('LUT mix', 'lutMix', 0, 1, 0.01, 1, { scale: 100, decimals: 0 }),
    el('div', { class: 'lut-row' },
      el('button', { onclick: () => loadLut(clip) }, 'Load .cube LUT…'),
      el('span', { class: 'muted' }, 'Double-click a label to reset it.'))
  );
  body.appendChild(sliders);
}

function renderStrip() {
  const strip = $('#colorStrip');
  strip.innerHTML = '';
  const cur = colorClip();
  const clips = store.project.clips.filter((c) => c.kind !== 'audio').sort((a, b) => a.start - b.start || 0);
  clips.forEach((c, i) => {
    const m = store.media(c.mediaId);
    const img = m && m._thumb ? el('img', { src: m._thumb }) : el('div', { class: 'ph', style: { background: c.kind === 'solid' ? c.color : c.kind === 'title' ? '#4a2f6e' : '#333', display: 'grid', placeItems: 'center' } }, c.kind === 'title' ? 'T' : c.kind === 'adjustment' ? 'ADJ' : '');
    const item = el('div', { class: 'strip-item' + (cur && cur.id === c.id ? ' active' : ''), title: c.name },
      img, el('span', {}, c.kind === 'title' ? c.title.text.split('\n')[0] : c.name), el('div', { class: 'num' }, String(i + 1).padStart(2, '0')));
    item.addEventListener('click', () => {
      store.ui.selection = new Set([c.id]);
      if (store.ui.playhead < c.start || store.ui.playhead >= c.start + c.duration) engine.seek(c.start + Math.min(c.duration / 2, 1));
      store.emit('selection');
    });
    strip.appendChild(item);
  });
  if (!clips.length) strip.appendChild(el('div', { class: 'muted', style: { padding: '20px' } }, 'No clips on the timeline yet.'));
}

// ---------- scopes ----------
function drawScope() {
  const cv = $('#scope');
  const r = cv.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const W = Math.floor(r.width), H = Math.floor(r.height);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const ctx = cv.getContext('2d');
  const sw = 192, sh = 108;
  let px;
  try { px = engine.renderer.readSmall(sw, sh); } catch (e) { return; }
  const mode = $('#scopeMode').value;
  ctx.fillStyle = '#070708'; ctx.fillRect(0, 0, W, H);
  const pad = 8, gw = W - pad * 2, gh = H - pad * 2;
  ctx.strokeStyle = '#222'; ctx.fillStyle = '#555'; ctx.font = '9px Consolas, monospace';
  if (mode !== 'vectorscope' && mode !== 'histogram') {
    for (let i = 0; i <= 4; i++) {
      const y = pad + (gh * i) / 4;
      ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(W - pad, y); ctx.stroke();
      ctx.fillText(String(1023 - Math.round((1023 * i) / 4)), pad + 2, y - 2);
    }
  }
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const plot = (x, y, r, g, b) => {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    d[i] = Math.min(255, d[i] + r); d[i + 1] = Math.min(255, d[i + 1] + g); d[i + 2] = Math.min(255, d[i + 2] + b);
  };
  if (mode === 'parade' || mode === 'waveform') {
    const third = gw / 3;
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const i = (y * sw + x) * 4;
      const R = px[i], G = px[i + 1], B = px[i + 2];
      if (mode === 'parade') {
        const fx = (x / sw) * third;
        plot(pad + fx, pad + gh - (R / 255) * gh, 70, 12, 12);
        plot(pad + third + fx, pad + gh - (G / 255) * gh, 12, 70, 12);
        plot(pad + third * 2 + fx, pad + gh - (B / 255) * gh, 14, 24, 80);
      } else {
        const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
        plot(pad + (x / sw) * gw, pad + gh - (Y / 255) * gh, 40, 60, 40);
      }
    }
    ctx.putImageData(img, 0, 0);
  } else if (mode === 'vectorscope') {
    const cx = W / 2, cy = H / 2, R = Math.min(gw, gh) / 2;
    for (let i = 0; i < sw * sh * 4; i += 4) {
      const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
      const cb = -0.1146 * r - 0.3854 * g + 0.5 * b, cr = 0.5 * r - 0.4542 * g - 0.0458 * b;
      plot(cx + cb * 2 * R, cy - cr * 2 * R, 30, 60, 30);
    }
    ctx.putImageData(img, 0, 0);
    ctx.strokeStyle = '#333';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    // skin tone line
    ctx.strokeStyle = '#6b4a2a';
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(-2.15) * R, cy + Math.sin(-2.15) * R); ctx.stroke();
    const targets = [['R', 1, 0, 0], ['G', 0, 1, 0], ['B', 0, 0, 1], ['Cy', 0, 1, 1], ['Mg', 1, 0, 1], ['Yl', 1, 1, 0]];
    ctx.fillStyle = '#777';
    for (const [n, r, g, b] of targets) {
      const cb = -0.1146 * r - 0.3854 * g + 0.5 * b, cr = 0.5 * r - 0.4542 * g - 0.0458 * b;
      const x = cx + cb * 2 * R * 0.75, y = cy - cr * 2 * R * 0.75;
      ctx.strokeRect(x - 4, y - 4, 8, 8);
      ctx.fillText(n, x + 6, y + 3);
    }
  } else {
    const bins = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
    for (let i = 0; i < sw * sh * 4; i += 4) { bins[0][px[i]]++; bins[1][px[i + 1]]++; bins[2][px[i + 2]]++; }
    const max = Math.max(...bins.map((b) => Math.max(...b.slice(1, 255)))) || 1;
    const cols = ['rgba(255,80,80,.55)', 'rgba(80,220,100,.55)', 'rgba(80,140,255,.55)'];
    ctx.globalCompositeOperation = 'lighter';
    bins.forEach((b, ci) => {
      ctx.fillStyle = cols[ci];
      ctx.beginPath(); ctx.moveTo(pad, pad + gh);
      for (let i = 0; i < 256; i++) ctx.lineTo(pad + (i / 255) * gw, pad + gh - Math.min(1, b[i] / max) * gh);
      ctx.lineTo(pad + gw, pad + gh); ctx.closePath(); ctx.fill();
    });
    ctx.globalCompositeOperation = 'source-over';
  }
}

export function initColor() {
  let lastScope = 0;
  engine.on('rendered', () => {
    if (store.ui.page !== 'color') return;
    const now = performance.now();
    if (now - lastScope > 90) { lastScope = now; drawScope(); }
  });
  $('#scopeMode').addEventListener('change', drawScope);
  $('#btnColorCopy').addEventListener('click', () => {
    const c = colorClip();
    if (!c || !c.grade) return;
    gradeClipboard = deepClone(c.grade);
    toast('Grade copied');
  });
  $('#btnColorPaste').addEventListener('click', () => {
    if (!gradeClipboard) { toast('Copy a grade first'); return; }
    const targets = store.selectedClips().filter((c) => c.grade);
    const list = targets.length ? targets : [colorClip()].filter(Boolean);
    list.forEach((c) => (c.grade = deepClone(gradeClipboard)));
    engine.needsRender = true;
    store.commit('paste grade');
    renderColor();
    toast(`Grade pasted to ${list.length} clip(s)`);
  });
  $('#btnColorReset').addEventListener('click', () => {
    const c = colorClip();
    if (!c || !c.grade) return;
    c.grade = defaultGrade();
    engine.needsRender = true;
    store.commit('reset grade');
    renderColor();
  });
  $('#btnBypass').addEventListener('click', (e) => {
    engine.bypass = !engine.bypass;
    e.currentTarget.classList.toggle('active', engine.bypass);
    engine.needsRender = true;
  });
  let lastClip = null;
  const maybe = () => {
    if (store.ui.page !== 'color') return;
    const c = colorClip();
    if ((c && c.id) !== lastClip) { lastClip = c && c.id; renderColor(); }
  };
  engine.on('time', maybe);
  store.on('selection', () => { if (store.ui.page === 'color') { lastClip = null; maybe(); } });
  store.on('change', (label) => { if (store.ui.page === 'color' && ['history', 'load', 'delete', 'split', 'blade', 'drop', 'append'].includes(label)) { lastClip = null; maybe(); } });
  store.on('page', (p) => { if (p === 'color') { lastClip = null; maybe(); setTimeout(drawScope, 50); } });
}
