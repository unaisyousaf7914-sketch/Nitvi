// Drawn masks (rotoscoping): free-form shapes in clip space, animated by shape keyframes.
// mask = { id, name, mode: 'add'|'subtract', feather (project px), keys: [{ t (clip-local s), pts: [[u,v], ...] }] }
import { store } from './store.js';
import { engine } from './engine.js';
import { $, el, toast, uid, clamp } from './util.js';
import { uvToProject } from './tracker.js';

const MASK_W = 768; // mask raster resolution (height follows the source aspect)

// ---------- shape over time ----------
export function shapeAt(mask, lt) {
  const k = mask.keys;
  if (!k.length) return [];
  if (lt <= k[0].t || k.length === 1) return k[0].pts;
  if (lt >= k[k.length - 1].t) return k[k.length - 1].pts;
  let i = 0;
  while (i < k.length - 2 && lt > k[i + 1].t) i++;
  const a = k[i], b = k[i + 1];
  if (a.pts.length !== b.pts.length) return a.pts; // different point counts: hold
  const u = (lt - a.t) / Math.max(1e-6, b.t - a.t), e = u * u * (3 - 2 * u);
  return a.pts.map((p, j) => [p[0] + (b.pts[j][0] - p[0]) * e, p[1] + (b.pts[j][1] - p[1]) * e]);
}

// smooth closed curve through the points (Catmull-Rom as cubic Beziers)
function tracePath(ctx, pts, W, H) {
  const n = pts.length;
  if (n < 3) return;
  const P = (i) => { const p = pts[(i + n) % n]; return [p[0] * W, p[1] * H]; };
  ctx.moveTo(...P(0));
  for (let i = 0; i < n; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const t = 1 / 6;
    ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t, p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t, p2[0], p2[1]);
  }
  ctx.closePath();
}

// Rasterize all masks of a clip at clip-local time lt. Returns { canvas, version } or null.
const cache = new Map();
export function maskFor(c, key, lt, sw, sh) {
  const masks = (c.masks || []).filter((m) => m.keys.length && m.enabled !== false);
  if (!masks.length) return null;
  const W = MASK_W, H = Math.max(2, Math.round(MASK_W * (sh / sw || 9 / 16)));
  const shapes = masks.map((m) => ({ mode: m.mode, feather: m.feather, pts: shapeAt(m, lt) }));
  const version = JSON.stringify([W, H, c.masksInvert, shapes]);
  let e = cache.get(key);
  if (e && e.version === version) return e;
  if (!e) { e = { canvas: document.createElement('canvas') }; cache.set(key, e); }
  e.version = version;
  const cv = e.canvas;
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const anyAdd = shapes.some((s) => s.mode !== 'subtract');
  ctx.fillStyle = anyAdd ? '#000' : '#fff'; // only "subtract" masks: start from a full picture
  ctx.fillRect(0, 0, W, H);
  const k = W / store.project.settings.width; // feather is given in project pixels
  for (const s of shapes) {
    ctx.save();
    ctx.filter = s.feather > 0 ? `blur(${(s.feather * k).toFixed(2)}px)` : 'none';
    ctx.globalCompositeOperation = s.mode === 'subtract' ? 'destination-out' : 'source-over';
    ctx.fillStyle = '#fff';
    ctx.beginPath(); tracePath(ctx, s.pts, W, H); ctx.fill();
    ctx.restore();
  }
  if (!anyAdd || shapes.some((s) => s.mode === 'subtract')) {
    // destination-out leaves transparency: flatten onto black so the red channel is the matte
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }
  if (c.masksInvert) {
    ctx.globalCompositeOperation = 'difference';
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }
  return e;
}

// ---------- editing in the viewer ----------
let edit = null; // { clipId, maskId, drawing: bool, pts: [] }
export const maskEditing = () => edit;

function sourceUV(c, e) {
  const viewer = $('#viewer');
  const r = viewer.getBoundingClientRect();
  const s = store.project.settings;
  const px = ((e.clientX - r.left) / r.width) * s.width, py = ((e.clientY - r.top) / r.height) * s.height;
  const t = store.ui.playhead;
  // inverse of uvToProject (no rotation): find u,v whose projection is (px,py)
  const [x0, y0] = uvToProject(c, 0, 0, t), [x1, y1] = uvToProject(c, 1, 1, t);
  return [(px - x0) / (x1 - x0 || 1), (py - y0) / (y1 - y0 || 1)];
}

function setKeyAtPlayhead(c, mask, pts) {
  const lt = clamp(store.ui.playhead - c.start, 0, c.duration);
  const eps = 0.5 / store.fps;
  const ex = mask.keys.find((k) => Math.abs(k.t - lt) < eps);
  if (ex) ex.pts = pts; else { mask.keys.push({ t: lt, pts }); mask.keys.sort((a, b) => a.t - b.t); }
}

export function startDrawMask(c, onDone) {
  stopEdit();
  edit = { clipId: c.id, drawing: true, pts: [], onDone };
  toast('Click around the object to place points. Click the first point (or press Enter) to close the shape. Esc cancels.', 5000);
  attach();
  engine.needsRender = true;
}

export function startEditMask(c, mask, onDone) {
  stopEdit();
  edit = { clipId: c.id, maskId: mask.id, drawing: false, onDone };
  toast('Drag points to reshape. Moving a point at a new time adds a shape keyframe there. Double-click a line to add a point. Esc or Done to finish.', 5000);
  attach();
  engine.needsRender = true;
}

export function stopEdit() {
  if (!edit) return;
  const done = edit.onDone;
  edit = null;
  detach();
  engine.needsRender = true;
  if (done) done();
}

let handlers = null;
function attach() {
  const viewer = $('#viewer');
  const down = (e) => {
    if (!edit) return;
    e.stopImmediatePropagation(); e.preventDefault();
    const c = store.clip(edit.clipId);
    if (!c) return stopEdit();
    const p = sourceUV(c, e);
    const tol = 0.02;
    if (edit.drawing) {
      if (edit.pts.length >= 3 && Math.hypot(p[0] - edit.pts[0][0], p[1] - edit.pts[0][1]) < tol * 1.5) return finishDraw();
      edit.pts.push(p);
      engine.needsRender = true;
      return;
    }
    const mask = (c.masks || []).find((m) => m.id === edit.maskId);
    if (!mask) return;
    const pts = shapeAt(mask, store.ui.playhead - c.start).map((q) => q.slice());
    const idx = pts.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < tol);
    if (idx < 0) return;
    const mv = (ev) => {
      pts[idx] = sourceUV(c, ev);
      setKeyAtPlayhead(c, mask, pts.map((q) => q.slice()));
      engine.needsRender = true;
    };
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); store.commit('mask shape'); };
    window.addEventListener('mousemove', mv);
    window.addEventListener('mouseup', up);
  };
  const dbl = (e) => {
    if (!edit || edit.drawing) return;
    e.stopImmediatePropagation();
    const c = store.clip(edit.clipId);
    const mask = c && (c.masks || []).find((m) => m.id === edit.maskId);
    if (!mask) return;
    // insert a point on the nearest edge, in every keyframe so shapes stay compatible
    const p = sourceUV(c, e);
    const cur = shapeAt(mask, store.ui.playhead - c.start);
    let best = 0, bd = Infinity;
    cur.forEach((a, i) => { const b = cur[(i + 1) % cur.length]; const d = Math.hypot((a[0] + b[0]) / 2 - p[0], (a[1] + b[1]) / 2 - p[1]); if (d < bd) { bd = d; best = i; } });
    for (const k of mask.keys) { const a = k.pts[best], b = k.pts[(best + 1) % k.pts.length]; k.pts.splice(best + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); }
    const cur2 = shapeAt(mask, store.ui.playhead - c.start).map((q) => q.slice());
    cur2[best + 1] = p;
    setKeyAtPlayhead(c, mask, cur2);
    store.commit('mask point');
    engine.needsRender = true;
  };
  const key = (e) => {
    if (!edit) return;
    if (e.key === 'Escape') { e.stopPropagation(); if (edit.drawing) { edit.pts = []; } stopEdit(); }
    if (e.key === 'Enter' && edit.drawing) { e.stopPropagation(); finishDraw(); }
  };
  viewer.addEventListener('mousedown', down, true);
  viewer.addEventListener('dblclick', dbl, true);
  window.addEventListener('keydown', key, true);
  viewer.style.cursor = 'crosshair';
  handlers = { down, dbl, key };
}

function detach() {
  if (!handlers) return;
  const viewer = $('#viewer');
  viewer.removeEventListener('mousedown', handlers.down, true);
  viewer.removeEventListener('dblclick', handlers.dbl, true);
  window.removeEventListener('keydown', handlers.key, true);
  viewer.style.cursor = '';
  handlers = null;
}

function finishDraw() {
  const c = store.clip(edit.clipId);
  if (!c || edit.pts.length < 3) { toast('A mask needs at least 3 points'); return; }
  c.masks = c.masks || [];
  const m = { id: uid('msk'), name: `Mask ${c.masks.length + 1}`, mode: 'add', feather: 6, enabled: true, keys: [] };
  setKeyAtPlayhead(c, m, edit.pts);
  c.masks.push(m);
  store.commit('draw mask');
  const pts = edit.pts;
  edit.pts = [];
  stopEdit();
  toast(`Mask with ${pts.length} points created. Move the playhead and use Edit shape to animate it.`, 4000);
}

// Programmatic creation (used by tests and presets)
export function addMask(c, pts, opts = {}) {
  c.masks = c.masks || [];
  const m = { id: uid('msk'), name: opts.name || `Mask ${c.masks.length + 1}`, mode: opts.mode || 'add', feather: opts.feather ?? 6, enabled: true, keys: [] };
  m.keys.push({ t: clamp((opts.t ?? store.ui.playhead) - c.start, 0, c.duration), pts });
  c.masks.push(m);
  return m;
}

// ---------- overlay ----------
export function drawMaskOverlay(ctx, k) {
  const c = edit ? store.clip(edit.clipId) : store.primaryClip(['video', 'image', 'title', 'solid', 'compound']);
  if (!c) return;
  const t = store.ui.playhead;
  const toPx = (p) => { const [x, y] = uvToProject(c, p[0], p[1], t); return [x * k, y * k]; };
  const drawShape = (pts, active, closed = true) => {
    if (!pts.length) return;
    ctx.save();
    ctx.lineWidth = 2 * (devicePixelRatio || 1);
    ctx.strokeStyle = active ? '#ffd27a' : 'rgba(255,210,122,.45)';
    ctx.setLineDash(active ? [] : [6, 4]);
    ctx.beginPath();
    pts.map(toPx).forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    if (closed) ctx.closePath();
    ctx.stroke();
    if (active) {
      const r = 5 * (devicePixelRatio || 1);
      pts.map(toPx).forEach((p, i) => { ctx.fillStyle = i === 0 ? '#ff3d6b' : '#fff'; ctx.fillRect(p[0] - r, p[1] - r, r * 2, r * 2); });
    }
    ctx.restore();
  };
  if (edit && edit.drawing) { drawShape(edit.pts, true, false); return; }
  for (const m of c.masks || []) {
    if (!m.keys.length) continue;
    drawShape(shapeAt(m, t - c.start), !!edit && edit.maskId === m.id);
  }
}

// ---------- Inspector section ----------
export function masksSection(c, { slider, section, commit, rerender }) {
  const items = [];
  const masks = c.masks || [];
  if (!masks.length) items.push(el('div', { class: 'muted small' }, 'Draw a shape in the viewer to keep (or cut out) part of this clip. Reshape it over time to follow moving objects (rotoscoping).'));
  masks.forEach((m, i) => {
    const lt = store.ui.playhead - c.start;
    const onKey = m.keys.some((k) => Math.abs(k.t - lt) < 0.5 / store.fps);
    const mode = el('select', {}, el('option', { value: 'add' }, 'Keep inside'), el('option', { value: 'subtract' }, 'Cut out'));
    mode.value = m.mode;
    mode.addEventListener('change', () => { m.mode = mode.value; engine.needsRender = true; commit('mask mode'); });
    const editing = edit && edit.maskId === m.id;
    items.push(el('div', { class: 'fx-item' },
      el('div', { class: 'fx-head' }, el('b', {}, m.name), el('span', { class: 'muted small' }, ` · ${m.keys.length} shape key${m.keys.length > 1 ? 's' : ''}${onKey ? ' · ◆ here' : ''}`), el('span', { style: { flex: 1 } }),
        el('button', { class: 'mini', onclick: () => { c.masks.splice(i, 1); if (editing) stopEdit(); engine.needsRender = true; commit('delete mask'); rerender(); } }, '✕')),
      el('div', { class: 'field wide' }, el('label', {}, 'Mode'), mode),
      slider({ label: 'Feather (px)', min: 0, max: 200, step: 1, decimals: 0, def: 6, get: () => m.feather, set: (v) => (m.feather = v) }),
      el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' } },
        el('button', { class: editing ? 'primary' : '', onclick: () => (editing ? stopEdit() : startEditMask(c, m, rerender)) }, editing ? 'Done' : 'Edit shape'),
        el('button', { disabled: !onKey || m.keys.length < 2, title: 'Remove the shape keyframe at the playhead', onclick: () => { m.keys = m.keys.filter((k) => Math.abs(k.t - lt) >= 0.5 / store.fps); engine.needsRender = true; commit('delete mask key'); rerender(); } }, 'Delete key here'))));
  });
  const inv = el('input', { type: 'checkbox' });
  inv.checked = !!c.masksInvert;
  inv.addEventListener('change', () => { c.masksInvert = inv.checked; engine.needsRender = true; commit('invert masks'); });
  items.push(el('button', { class: 'primary wide-btn', onclick: () => startDrawMask(c, rerender) }, edit && edit.drawing ? 'Drawing… (click first point to close)' : '+ Draw mask'));
  if (masks.length) items.push(el('div', { class: 'field wide' }, el('label', {}, 'Invert all'), el('div', {}, inv)));
  return section('Masks (rotoscoping)', items, true);
}
