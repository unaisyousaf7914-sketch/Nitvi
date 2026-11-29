// Multi-track timeline UI: clips, trimming, moving, blade, snapping, markers, drag & drop.
import { store, ANIMATABLE } from './store.js';
import { engine } from './engine.js';
import { $, el, clamp, contextMenu, toast, timecode, promptText } from './util.js';
import { importFiles } from './media.js';
import { ICON } from './icons.js';
import { addEffect, VIDEO_FX } from './fx.js';
import { multicamDialog } from './multicam.js';

const TRACK_H = 58;
const RULER_H = 28;
const SNAP_PX = 8;

let scroll, content, tracksEl, rulerCanvas, playheadEl, snapLine, marquee, headersInner;
let drag = null;

// zoom slider (0..100) <-> pixels per second
const sliderToPps = (v) => 2 * Math.pow(250, v / 100);
const ppsToSlider = (p) => (Math.log(p / 2) / Math.log(250)) * 100;

export function displayTracks() {
  return [...store.videoTracks().slice().reverse(), ...store.audioTracks()];
}

function xToTime(clientX) {
  const r = content.getBoundingClientRect();
  return Math.max(0, (clientX - r.left) / store.ui.pps);
}

function yToTrack(clientY) {
  const r = tracksEl.getBoundingClientRect();
  const i = Math.floor((clientY - r.top) / TRACK_H);
  const list = displayTracks();
  return list[clamp(i, 0, list.length - 1)];
}

function snapPoints(exclude) {
  const pts = [0, store.ui.playhead];
  for (const c of store.project.clips) {
    if (exclude && exclude.has(c.id)) continue;
    pts.push(c.start, c.start + c.duration);
  }
  for (const m of store.project.markers) pts.push(m.t);
  if (store.project.inPoint != null) pts.push(store.project.inPoint);
  if (store.project.outPoint != null) pts.push(store.project.outPoint);
  return pts;
}

function snapTime(t, exclude, candidates = [0]) {
  if (!store.ui.snap) { snapLine.style.display = 'none'; return { t, snapped: false }; }
  const thr = SNAP_PX / store.ui.pps;
  let best = null;
  for (const p of snapPoints(exclude)) {
    for (const off of candidates) {
      const d = Math.abs(t + off - p);
      if (d < thr && (!best || d < best.d)) best = { d, p, off };
    }
  }
  if (best) {
    snapLine.style.display = 'block';
    snapLine.style.left = best.p * store.ui.pps + 'px';
    return { t: best.p - best.off, snapped: true };
  }
  snapLine.style.display = 'none';
  return { t, snapped: false };
}

const frame = (t) => Math.round(t * store.fps) / store.fps;

// ---------- render ----------
export function render() {
  const pps = store.ui.pps;
  const list = displayTracks();
  const dur = store.duration();
  const minW = scroll.clientWidth;
  const width = Math.max(minW, (dur + 30) * pps);
  content.style.width = width + 'px';
  tracksEl.style.height = list.length * TRACK_H + 'px';
  content.style.height = RULER_H + list.length * TRACK_H + 'px';

  // headers
  headersInner.innerHTML = '';
  tracksEl.innerHTML = '';
  let firstAudio = true;
  for (const t of list) {
    const sepVA = t.kind === 'audio' && firstAudio && store.videoTracks().length > 0;
    if (t.kind === 'audio') firstAudio = false;
    headersInner.appendChild(trackHeader(t, sepVA));
    const row = el('div', { class: 'track' + (t.locked ? ' locked' : '') + (sepVA ? ' sep-va' : ''), 'data-track': t.id });
    tracksEl.appendChild(row);
    for (const c of store.clipsOn(t.id)) row.appendChild(clipEl(c));
  }
  // markers
  content.querySelectorAll('.marker,.inout').forEach((m) => m.remove());
  for (const m of store.project.markers) {
    const mk = el('div', { class: 'marker', title: (m.name || 'Marker') + ' — ' + timecode(m.t, store.fps), style: { left: m.t * pps + 'px', background: m.color } });
    mk.addEventListener('mousedown', (e) => { e.stopPropagation(); if (e.button === 0) engine.seek(m.t); });
    mk.addEventListener('dblclick', async (e) => {
      e.stopPropagation();
      const name = await promptText('Marker name', m.name || '');
      if (name != null) { m.name = name; store.commit('marker'); }
    });
    mk.addEventListener('contextmenu', (e) => {
      e.preventDefault(); e.stopPropagation();
      contextMenu(e.clientX, e.clientY, [
        ...['#4fc3f7', '#e5484d', '#2fbf71', '#f2c94c', '#b07cff'].map((col) => ({ label: '\u25CF ' + ({ '#4fc3f7': 'Blue', '#e5484d': 'Red', '#2fbf71': 'Green', '#f2c94c': 'Yellow', '#b07cff': 'Purple' })[col], action: () => { m.color = col; store.commit('marker'); } })),
        '-',
        { label: 'Delete marker', action: () => { store.project.markers = store.project.markers.filter((x) => x !== m); store.commit('marker'); } }
      ]);
    });
    content.appendChild(mk);
  }
  drawRuler();
  updatePlayhead();
  renderSwitcher();
}

export async function makeCompound() {
  if (!store.ui.selection.size) { toast('Select the clips to nest first'); return; }
  const n = await promptText('Compound clip name', `Compound ${store.timelineList().filter((t) => t.compound).length + 1}`);
  if (!n) return;
  const comp = store.createCompound(store.ui.selection, n);
  if (comp) { store.commit('create compound'); engine.needsRender = true; store.emit('selection'); toast(`"${n}" created. Double-click it to open and edit inside.`); }
}

// ---------- timeline switcher ----------
function renderSwitcher() {
  const sel = $('#tlSwitch');
  if (!sel) return;
  const list = store.timelineList();
  sel.innerHTML = '';
  for (const t of list) sel.appendChild(el('option', { value: t.id }, (t.compound ? '⧉ ' : '▤ ') + t.name));
  sel.value = list[0].id;
}

export function openTimeline(id) {
  engine.pause();
  store.switchTimeline(id);
  engine.needsRender = true;
  store.commit('switch timeline');
  store.emit('selection');
  zoomFit();
}

async function timelineMenu(x, y) {
  const a = store.activeTimeline();
  contextMenu(x, y, [
    { label: 'Create multicam from camera angles…', action: () => multicamDialog() },
    '-',
    { label: 'New timeline', action: async () => {
      const n = await promptText('New timeline name', `Timeline ${store.timelineList().filter((t) => !t.compound).length + 1}`);
      if (n) { engine.pause(); store.newTimeline(n); store.commit('new timeline'); engine.needsRender = true; store.emit('selection'); }
    } },
    { label: 'Duplicate this timeline', action: async () => {
      const n = await promptText('Name for the copy', a.name + ' copy');
      if (n) { engine.pause(); store.duplicateTimeline(n); store.commit('duplicate timeline'); engine.needsRender = true; }
    } },
    { label: 'Rename this timeline', action: async () => {
      const n = await promptText('Timeline name', a.name);
      if (n) { a.name = n; store.commit('rename timeline'); }
    } },
    '-',
    { label: 'Delete this timeline', action: async () => {
      if (!(await window.nitvi.confirm(`Delete "${a.name}"?`, 'Its clips are removed. Media files are not affected. You can undo with Ctrl+Z.'))) return;
      const r = store.deleteTimeline(a.id);
      if (r === 'in-use') toast('This timeline is used as a compound clip. Decompose or delete that clip first.');
      else if (r === 'last') toast('A project needs at least one timeline');
      else { store.commit('delete timeline'); engine.needsRender = true; }
    } }
  ]);
}

function trackHeader(t, sepVA) {
  const btn = (label, cls, on, title, fn) => {
    const b = el('button', { class: cls + (on ? ' on' : ''), title, onclick: (e) => { e.stopPropagation(); fn(); store.commit('track'); engine.needsRender = true; } });
    if (ICON[label]) b.innerHTML = ICON[label]; else b.textContent = label;
    return b;
  };
  const name = el('input', { type: 'text', value: t.name, title: 'Rename track' });
  name.addEventListener('change', () => { t.name = name.value || t.name; store.commit('rename track'); });
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') name.blur(); e.stopPropagation(); });
  const btns = t.kind === 'video'
    ? [btn(t.hidden ? 'eyeOff' : 'eye', 'eye', t.hidden, 'Show / hide track', () => (t.hidden = !t.hidden)),
       btn(t.locked ? 'lock' : 'unlock', 'lock', t.locked, 'Lock track', () => (t.locked = !t.locked))]
    : [btn('M', 'mute', t.mute, 'Mute', () => (t.mute = !t.mute)),
       btn('S', 'solo', t.solo, 'Solo', () => (t.solo = !t.solo)),
       btn(t.locked ? 'lock' : 'unlock', 'lock', t.locked, 'Lock track', () => (t.locked = !t.locked))];
  const h = el('div', { class: `track-header ${t.kind}` + (sepVA ? ' sep-va' : '') },
    el('div', { class: 'tname' }, name, el('span', { class: 'muted' }, t.kind === 'video' ? 'Video' : 'Audio')),
    el('div', { class: 'tbtns' }, btns));
  h.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    contextMenu(e.clientX, e.clientY, [
      { label: 'Add video track', action: () => { store.addTrack('video'); store.commit('add track'); } },
      { label: 'Add audio track', action: () => { store.addTrack('audio'); store.commit('add track'); } },
      '-',
      { label: 'Delete this track', action: () => { if (store.removeTrack(t.id) === false) toast('You need at least one track of each kind'); store.commit('delete track'); } }
    ]);
  });
  return h;
}

function clipEl(c) {
  const pps = store.ui.pps;
  const media = store.media(c.mediaId);
  const sel = store.ui.selection.has(c.id);
  const w = Math.max(2, c.duration * pps);
  const e = el('div', {
    class: `clip ${c.kind}` + (sel ? ' selected' : '') + (c.enabled === false ? ' disabled' : ''),
    'data-clip': c.id,
    style: { left: c.start * pps + 'px', width: w + 'px' }
  });
  const sp = c.props.speed || 1;
  const label = (c.linkId ? '\u{1F517} ' : '') + (c.kind === 'title' ? 'T  ' + (c.title.text.split('\n')[0] || 'Title') : c.kind === 'compound' ? '⧉ ' + c.name : c.kind === 'particles' ? '✦ ' + c.name : c.kind === 'scene3d' ? '◈ ' + c.name : c.name) + (sp !== 1 ? `  (${Math.round(sp * 100)}%)` : '');
  e.appendChild(el('div', { class: 'cname' }, label));
  if ((c.kind === 'video' || c.kind === 'image') && media && (media._sprite || media._thumb)) {
    const strip = el('div', { class: 'filmstrip' });
    const th = TRACK_H - 6 - 15;
    if (media._sprite) {
      const s = media._sprite;
      const tw = Math.max(20, th * (s.fw / s.fh));
      const n = Math.min(300, Math.ceil(w / tw));
      const realTw = n >= 300 ? w / 300 : tw;
      for (let i = 0; i < n; i++) {
        const src = c.in + ((i * realTw + realTw / 2) / pps) * sp;
        const idx = clamp(Math.floor((src / media.duration) * s.n), 0, s.n - 1);
        strip.appendChild(el('div', {
          style: {
            position: 'absolute', top: '15px', left: i * realTw + 'px', width: realTw + 'px', height: th + 'px',
            backgroundImage: `url("${s.url}")`, backgroundSize: `${s.n * tw}px ${th}px`, backgroundPosition: `${-idx * tw}px 0`,
            borderRight: '1px solid rgba(0,0,0,.35)'
          }
        }));
      }
    } else {
      strip.style.backgroundImage = `url("${media._thumb}")`;
    }
    e.appendChild(strip);
  }
  if (c.kind === 'audio' && media && media._peaks) {
    const cw = Math.min(8000, Math.ceil(w));
    const cv = el('canvas', { class: 'wave', width: cw, height: TRACK_H - 20 });
    const ctx = cv.getContext('2d');
    ctx.fillStyle = 'rgba(210,255,235,.75)';
    const pk = media._peaks;
    const hh = cv.height;
    const gainMul = Math.pow(10, (c.props.volume || 0) / 20);
    for (let x = 0; x < cw; x++) {
      const t0 = c.in + (x / cw) * c.duration * sp, t1 = c.in + ((x + 1) / cw) * c.duration * sp;
      let p = 0;
      for (let i = Math.floor(t0 * pk.rate); i <= Math.floor(t1 * pk.rate); i++) p = Math.max(p, pk.data[i] || 0);
      const h = Math.min(1, p * gainMul) * hh;
      ctx.fillRect(x, (hh - h) / 2, 1, Math.max(1, h));
    }
    e.appendChild(cv);
  }
  if (c.kind === 'audio' && media && !media._peaks) e.appendChild(el('div', { class: 'filmstrip' }));
  if (c.kind === 'title' || c.kind === 'solid' || c.kind === 'adjustment') {
    const sw = c.kind === 'solid' ? el('div', { class: 'filmstrip', style: { background: c.color, margin: '2px', borderRadius: '3px' } }) : el('div', { class: 'filmstrip' });
    e.appendChild(sw);
  }
  if (c.props.fadeIn > 0) e.appendChild(el('div', { class: 'fade in', style: { width: c.props.fadeIn * pps + 'px' } }));
  if (c.props.fadeOut > 0) e.appendChild(el('div', { class: 'fade out', style: { width: c.props.fadeOut * pps + 'px' } }));
  const graded = c.grade && JSON.stringify(c.grade) !== JSON.stringify(window.__defaultGrade);
  const nfx = (c.fx || []).filter((f) => f.enabled !== false).length;
  const afx = c.afx && Object.values(c.afx).some((v) => v);
  const badges = (graded ? '\u25D0 ' : '') + (nfx ? `fx${nfx > 1 ? nfx : ''} ` : '') + (afx ? '\u266B fx' : '');
  if (badges) e.appendChild(el('span', { class: 'fx', title: 'Has color grade / effects' }, badges.trim()));
  const kfs = el('div', { class: 'kfdots' });
  let anyKf = false;
  for (const k of ANIMATABLE) for (const f of (c.keyframes && c.keyframes[k]) || []) { anyKf = true; kfs.appendChild(el('i', { style: { left: f.t * pps + 'px' } })); }
  if (anyKf) e.appendChild(kfs);
  e.appendChild(el('div', { class: 'handle l', 'data-h': 'l' }));
  e.appendChild(el('div', { class: 'handle r', 'data-h': 'r' }));
  return e;
}

function drawRuler() {
  const pps = store.ui.pps;
  const w = scroll.clientWidth;
  const dpr = devicePixelRatio || 1;
  rulerCanvas.width = w * dpr;
  rulerCanvas.height = RULER_H * dpr;
  rulerCanvas.style.width = w + 'px';
  rulerCanvas.style.left = '0px';
  const ctx = rulerCanvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.fillStyle = '#18191d';
  ctx.fillRect(0, 0, w, RULER_H);
  const t0 = scroll.scrollLeft / pps, t1 = (scroll.scrollLeft + w) / pps;
  const p = store.project;
  if (p.inPoint != null || p.outPoint != null) {
    const a = (p.inPoint ?? 0) * pps - scroll.scrollLeft, b = (p.outPoint ?? store.duration()) * pps - scroll.scrollLeft;
    ctx.fillStyle = 'rgba(79,140,255,.25)';
    ctx.fillRect(a, 0, b - a, RULER_H);
  }
  const steps = [1 / store.fps, 0.1, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];
  let major = steps.find((s) => s * pps >= 90) || 3600;
  const minor = major / (major >= 1 ? 5 : 2);
  ctx.strokeStyle = '#3a3d46';
  ctx.fillStyle = '#9aa0ad';
  ctx.font = '10px Consolas, monospace';
  ctx.beginPath();
  for (let t = Math.floor(t0 / minor) * minor; t <= t1 + minor; t += minor) {
    const x = Math.round(t * pps - scroll.scrollLeft) + 0.5;
    const isMajor = Math.abs(t / major - Math.round(t / major)) < 1e-6;
    ctx.moveTo(x, RULER_H); ctx.lineTo(x, isMajor ? 10 : RULER_H - 6);
    if (isMajor) ctx.fillText(timecode(t, store.fps), x + 3, 10);
  }
  ctx.stroke();
}

export function updatePlayhead() {
  playheadEl.style.left = store.ui.playhead * store.ui.pps + 'px';
}

function followPlayhead() {
  const x = store.ui.playhead * store.ui.pps;
  if (x > scroll.scrollLeft + scroll.clientWidth - 40) scroll.scrollLeft = x - 80;
  else if (x < scroll.scrollLeft) scroll.scrollLeft = Math.max(0, x - 80);
}

export function setZoom(pps, anchorClientX) {
  pps = clamp(pps, 2, 500);
  const r = scroll.getBoundingClientRect();
  const ax = anchorClientX != null ? anchorClientX - r.left : scroll.clientWidth / 2;
  const tAtAnchor = (scroll.scrollLeft + ax) / store.ui.pps;
  store.ui.pps = pps;
  $('#zoomSlider').value = ppsToSlider(pps);
  render();
  scroll.scrollLeft = Math.max(0, tAtAnchor * pps - ax);
  drawRuler();
}

export function zoomFit() {
  const d = store.duration() || 30;
  setZoom((scroll.clientWidth - 60) / d);
  scroll.scrollLeft = 0;
}

// ---------- interactions ----------
function selectClip(c, e) {
  const additive = e.shiftKey || e.ctrlKey || e.metaKey;
  const group = e.altKey ? [c.id] : store.linked(c).map((x) => x.id);
  if (additive) {
    const on = store.ui.selection.has(c.id);
    group.forEach((id) => (on ? store.ui.selection.delete(id) : store.ui.selection.add(id)));
  } else if (!store.ui.selection.has(c.id)) {
    store.ui.selection = new Set(group);
  }
  store.emit('selection');
}

function onTracksMouseDown(e) {
  if (e.button === 2) return;
  const clipNode = e.target.closest('.clip');
  const t = xToTime(e.clientX);
  if (store.ui.tool === 'blade' && clipNode) {
    const c = store.clip(clipNode.dataset.clip);
    if (!c || store.trackLocked(c.trackId)) return;
    const st = snapTime(frame(t), null).t;
    const targets = e.altKey ? [c] : store.linked(c);
    const prev = store.ui.selection;
    store.ui.selection = new Set(targets.map((x) => x.id));
    store.splitAt(st, true);
    store.ui.selection = prev;
    snapLine.style.display = 'none';
    store.commit('blade');
    return;
  }
  if (clipNode && store.ui.tool === 'trim') {
    const c = store.clip(clipNode.dataset.clip);
    if (!c || store.trackLocked(c.trackId)) return;
    if (startTrimTool(c, clipNode, e)) return;
  }
  if (clipNode) {
    const c = store.clip(clipNode.dataset.clip);
    if (!c) return;
    selectClip(c, e);
    if (store.trackLocked(c.trackId)) { render(); return; }
    const handle = e.target.dataset.h;
    const ids = handle ? (e.altKey ? [c.id] : store.linked(c).map((x) => x.id)) : [...store.ui.selection].filter((id) => store.clip(id) && !store.trackLocked(store.clip(id).trackId));
    drag = {
      mode: handle ? 'trim-' + handle : 'move', x0: e.clientX, y0: e.clientY, t0: t, anchor: c, moved: false,
      orig: ids.map((id) => { const k = store.clip(id); return { id, start: k.start, in: k.in, duration: k.duration, trackId: k.trackId, kfs: JSON.stringify(k.keyframes || {}) }; }),
      later: null
    };
    if (handle && store.ui.ripple) {
      // remember clips that come after the trimmed edge for ripple
      const tracks = new Set(drag.orig.map((o) => o.trackId));
      const edge = handle === 'r' ? c.start + c.duration : c.start;
      drag.later = store.project.clips.filter((k) => tracks.has(k.trackId) && !ids.includes(k.id) && k.start >= edge - 1e-6).map((k) => ({ id: k.id, start: k.start }));
    }
    render();
    return;
  }
  // empty area: marquee selection
  if (!(e.shiftKey || e.ctrlKey || e.metaKey)) store.ui.selection.clear();
  const r = content.getBoundingClientRect();
  drag = { mode: 'marquee', x0: e.clientX - r.left, y0: e.clientY - r.top, base: new Set(store.ui.selection) };
  store.emit('selection');
  render();
}

// ---------- Trim tool: roll / slip / slide / ripple ----------
const EPS = 0.002;
const neighbor = (c, side) => store.clipsOn(c.trackId).find((k) => k !== c && (side === 'left'
  ? Math.abs(k.start + k.duration - c.start) < EPS : Math.abs(k.start - (c.start + c.duration)) < EPS));
const snap = (c) => ({ id: c.id, start: c.start, in: c.in, duration: c.duration });
const hasSource = (c) => c.kind === 'video' || c.kind === 'audio';

function startTrimTool(c, node, e) {
  const r = node.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  const edge = x < 8 ? 'l' : x > r.width - 8 ? 'r' : null;
  const group = e.altKey ? [c] : store.linked(c);
  store.ui.selection = new Set(group.map((k) => k.id));
  let mode, pairs = [];
  if (edge) {
    // roll if the edge touches a neighbor, otherwise ripple-trim that edge
    for (const g of group) {
      const left = edge === 'l' ? neighbor(g, 'left') : g, right = edge === 'l' ? g : neighbor(g, 'right');
      if (left && right && left !== right) pairs.push({ a: snap(left), b: snap(right) });
    }
    if (pairs.length) mode = 'roll';
    else {
      // ripple trim using the normal trim with ripple forced on
      const was = store.ui.ripple; store.ui.ripple = true;
      const tracks = new Set(group.map((g) => g.trackId));
      const edgeT = edge === 'r' ? c.start + c.duration : c.start;
      drag = { mode: 'trim-' + edge, x0: e.clientX, y0: e.clientY, anchor: c, moved: false, restoreRipple: was,
        orig: group.map((k) => ({ id: k.id, start: k.start, in: k.in, duration: k.duration, trackId: k.trackId, kfs: JSON.stringify(k.keyframes || {}) })),
        later: store.project.clips.filter((k) => tracks.has(k.trackId) && !group.includes(k) && k.start >= edgeT - 1e-6).map((k) => ({ id: k.id, start: k.start })) };
      render();
      return true;
    }
  } else if (y < 15) {
    mode = 'slide';
    pairs = group.map((g) => ({ c: snap(g), left: neighbor(g, 'left') && snap(neighbor(g, 'left')), right: neighbor(g, 'right') && snap(neighbor(g, 'right')) }));
  } else {
    if (!hasSource(c)) return false; // titles/solids have nothing to slip
    mode = 'slip';
    pairs = group.filter(hasSource).map((g) => ({ c: snap(g) }));
  }
  drag = { mode: 'tt-' + mode, x0: e.clientX, y0: e.clientY, anchor: c, moved: false, pairs };
  render();
  return true;
}

function moveTrimTool(e) {
  const fps = store.fps;
  let dt = Math.round(((e.clientX - drag.x0) / store.ui.pps) * fps) / fps;
  const C = (s) => store.clip(s.id);
  const sp = (k) => k.props.speed || 1;
  if (drag.mode === 'tt-roll') {
    for (const { a, b } of drag.pairs) {
      const A = C(a), B = C(b);
      dt = Math.min(dt, store.maxDuration(A, a.in) - a.duration, b.duration - 1 / fps);
      dt = Math.max(dt, 1 / fps - a.duration, hasSource(B) ? -b.in / sp(B) : -Infinity);
    }
    for (const { a, b } of drag.pairs) {
      const A = C(a), B = C(b);
      A.duration = a.duration + dt;
      B.start = b.start + dt; B.duration = b.duration - dt;
      if (hasSource(B)) B.in = b.in + dt * sp(B);
    }
    showDragTip(e, `Roll ${dt >= 0 ? '+' : '-'}${timecode(Math.abs(dt), fps)}`);
  } else if (drag.mode === 'tt-slip') {
    // dragging right reveals earlier source frames (content moves right with the mouse)
    let d = -dt;
    for (const { c } of drag.pairs) {
      const K = C(c), m = store.media(K.mediaId);
      const maxIn = m ? m.duration - c.duration * sp(K) : c.in;
      d = Math.max(-c.in / sp(K), Math.min(d, (maxIn - c.in) / sp(K)));
    }
    for (const { c } of drag.pairs) { const K = C(c); K.in = c.in + d * sp(K); }
    const K0 = C(drag.pairs[0].c);
    showDragTip(e, `Slip · source ${timecode(K0.in, fps)} → ${timecode(K0.in + K0.duration * sp(K0), fps)}`);
    engine.seek(Math.max(store.ui.playhead, 0));
  } else if (drag.mode === 'tt-slide') {
    for (const { c, left, right } of drag.pairs) {
      dt = Math.max(dt, -c.start);
      if (left) dt = Math.max(dt, 1 / fps - left.duration);
      if (left) dt = Math.min(dt, store.maxDuration(C(left), left.in) - left.duration);
      if (right) dt = Math.min(dt, right.duration - 1 / fps);
      if (right && hasSource(C(right))) dt = Math.max(dt, -right.in / sp(C(right)));
    }
    for (const { c, left, right } of drag.pairs) {
      C(c).start = c.start + dt;
      if (left) C(left).duration = left.duration + dt;
      if (right) { const R = C(right); R.start = right.start + dt; R.duration = right.duration - dt; if (hasSource(R)) R.in = right.in + dt * sp(R); }
    }
    showDragTip(e, `Slide ${dt >= 0 ? '+' : '-'}${timecode(Math.abs(dt), fps)}`);
  }
  drag.moved = true;
  engine.needsRender = true;
  render();
}

function onMouseMove(e) {
  if (!drag) return;
  if (drag.mode && drag.mode.startsWith('tt-')) { if (drag.moved || Math.abs(e.clientX - drag.x0) > 2) moveTrimTool(e); return; }
  if (drag.mode === 'scrub') {
    let t = xToTime(e.clientX);
    if (e.shiftKey) t = snapTime(t, null).t;
    engine.seek(frame(t));
    return;
  }
  if (drag.mode === 'marquee') {
    const r = content.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const x0 = Math.min(x, drag.x0), x1 = Math.max(x, drag.x0), y0 = Math.min(y, drag.y0), y1 = Math.max(y, drag.y0);
    Object.assign(marquee.style, { display: 'block', left: x0 + 'px', top: y0 + 'px', width: x1 - x0 + 'px', height: y1 - y0 + 'px' });
    const list = displayTracks();
    const sel = new Set(drag.base);
    const t0 = x0 / store.ui.pps, t1 = x1 / store.ui.pps;
    list.forEach((tr, i) => {
      const top = RULER_H + i * TRACK_H, bot = top + TRACK_H;
      if (bot < y0 || top > y1) return;
      for (const c of store.clipsOn(tr.id)) if (c.start < t1 && c.start + c.duration > t0) sel.add(c.id);
    });
    store.ui.selection = sel;
    tracksEl.querySelectorAll('.clip').forEach((n) => n.classList.toggle('selected', sel.has(n.dataset.clip)));
    return;
  }
  const dx = e.clientX - drag.x0;
  if (!drag.moved && Math.abs(dx) < 3 && Math.abs(e.clientY - drag.y0) < 3) return;
  drag.moved = true;
  let dt = dx / store.ui.pps;
  const ex = new Set(drag.orig.map((o) => o.id));
  const fps = store.fps;
  if (drag.mode === 'move') {
    const minStart = Math.min(...drag.orig.map((o) => o.start));
    dt = Math.max(dt, -minStart);
    // snap any moving clip edge
    const a = drag.orig.find((o) => o.id === drag.anchor.id) || drag.orig[0];
    const snapped = snapTime(a.start + dt, ex, [0, a.duration]);
    dt = Math.max(-minStart, frame(snapped.t) - a.start);
    if (!snapped.snapped) dt = frame(a.start + dt) - a.start;
    // vertical move (within same kind)
    const hovered = yToTrack(e.clientY);
    const anchorTrack = store.track(a.trackId);
    let dIdx = 0;
    if (hovered && anchorTrack && hovered.kind === anchorTrack.kind) {
      const list = anchorTrack.kind === 'video' ? store.videoTracks() : store.audioTracks();
      dIdx = list.indexOf(hovered) - list.indexOf(anchorTrack);
    }
    for (const o of drag.orig) {
      const c = store.clip(o.id);
      c.start = o.start + dt;
      const tr = store.track(o.trackId);
      if (tr && tr.kind === (anchorTrack && anchorTrack.kind) && dIdx) {
        const list = tr.kind === 'video' ? store.videoTracks() : store.audioTracks();
        const ni = clamp(list.indexOf(tr) + dIdx, 0, list.length - 1);
        c.trackId = list[ni].locked ? o.trackId : list[ni].id;
      } else c.trackId = o.trackId;
    }
    render();
    showDragTip(e, (dt >= 0 ? '+' : '-') + timecode(Math.abs(dt), fps));
  } else if (drag.mode === 'trim-l') {
    const a = drag.orig.find((o) => o.id === drag.anchor.id);
    let ns = snapTime(a.start + dt, ex).t;
    dt = frame(ns) - a.start;
    for (const o of drag.orig) {
      const c = store.clip(o.id);
      const sp = c.props.speed || 1;
      const hasMedia = c.kind === 'video' || c.kind === 'audio';
      let d = dt;
      if (hasMedia) d = Math.max(d, -o.in / sp);
      d = Math.max(d, -o.start);
      d = Math.min(d, o.duration - 1 / fps);
      dt = d;
    }
    for (const o of drag.orig) {
      const c = store.clip(o.id);
      const sp = c.props.speed || 1;
      c.keyframes = JSON.parse(o.kfs);
      if (store.ui.ripple) {
        c.start = o.start; c.in = (c.kind === 'video' || c.kind === 'audio') ? o.in + dt * sp : o.in; c.duration = o.duration - dt;
      } else {
        c.start = o.start + dt; c.in = (c.kind === 'video' || c.kind === 'audio') ? o.in + dt * sp : o.in; c.duration = o.duration - dt;
      }
      shiftKfs(c, -dt);
      c.props.fadeIn = Math.min(c.props.fadeIn, c.duration);
    }
    if (drag.later) for (const l of drag.later) store.clip(l.id).start = l.start - dt;
    render();
    showDragTip(e, 'Duration ' + timecode(store.clip(a.id).duration, fps));
  } else if (drag.mode === 'trim-r') {
    const a = drag.orig.find((o) => o.id === drag.anchor.id);
    let ne = snapTime(a.start + a.duration + dt, ex).t;
    dt = frame(ne) - (a.start + a.duration);
    for (const o of drag.orig) {
      const c = store.clip(o.id);
      const max = store.maxDuration(c, o.in);
      dt = Math.min(dt, max - o.duration);
      dt = Math.max(dt, 1 / fps - o.duration);
    }
    for (const o of drag.orig) {
      const c = store.clip(o.id);
      c.duration = o.duration + dt;
      c.props.fadeOut = Math.min(c.props.fadeOut, c.duration);
    }
    if (drag.later) for (const l of drag.later) store.clip(l.id).start = Math.max(0, l.start + dt);
    render();
    showDragTip(e, 'Duration ' + timecode(store.clip(a.id).duration, fps));
  }
  engine.needsRender = true;
}

function shiftKfs(c, delta) {
  if (!c.keyframes) return;
  for (const k of Object.keys(c.keyframes)) {
    c.keyframes[k] = c.keyframes[k].map((f) => ({ ...f, t: f.t + delta })).filter((f) => f.t >= -1e-6 && f.t <= c.duration + 1e-6);
    if (!c.keyframes[k].length) delete c.keyframes[k];
  }
}

let tip;
function showDragTip(e, text) {
  if (!tip) { tip = el('div', { style: { position: 'fixed', zIndex: 200, background: '#000c', padding: '3px 7px', borderRadius: '4px', fontFamily: 'Consolas, monospace', fontSize: '11px', pointerEvents: 'none' } }); document.body.appendChild(tip); }
  tip.style.display = 'block';
  tip.textContent = text;
  tip.style.left = e.clientX + 14 + 'px';
  tip.style.top = e.clientY + 16 + 'px';
}

function onMouseUp() {
  if (!drag) return;
  const d = drag;
  drag = null;
  snapLine.style.display = 'none';
  marquee.style.display = 'none';
  if (tip) tip.style.display = 'none';
  if (d.mode === 'scrub') return;
  if (d.restoreRipple !== undefined) store.ui.ripple = d.restoreRipple;
  if (d.mode.startsWith('tt-')) { if (d.moved) store.commit('trim ' + d.mode.slice(3)); else render(); store.emit('selection'); return; }
  if (d.mode === 'marquee') { store.emit('selection'); render(); return; }
  if (!d.moved) { render(); return; }
  // overwrite whatever is underneath moved / trimmed clips
  const ids = new Set(d.orig.map((o) => o.id));
  if (d.later) d.later.forEach((l) => ids.add(l.id));
  for (const o of d.orig) {
    const c = store.clip(o.id);
    if (c) store.clearRange(c.trackId, c.start, c.start + c.duration, ids);
  }
  store.commit(d.mode);
}

function onContextMenu(e) {
  const clipNode = e.target.closest('.clip');
  e.preventDefault();
  const t = xToTime(e.clientX);
  if (!clipNode) {
    contextMenu(e.clientX, e.clientY, [
      { label: 'Paste here', key: 'Ctrl+V', disabled: !store.clipboard, action: () => { const m = store.paste(frame(t)); store.ui.selection = new Set(m.map((c) => c.id)); store.commit('paste'); } },
      { label: 'Add title here', action: () => { const c = store.addGenerated('title', frame(t)); store.ui.selection = new Set([c.id]); store.commit('title'); } },
      { label: 'Add marker here', action: () => { store.addMarker(frame(t)); store.commit('marker'); } }
    ]);
    return;
  }
  const c = store.clip(clipNode.dataset.clip);
  if (!store.ui.selection.has(c.id)) { store.ui.selection = new Set(store.linked(c).map((x) => x.id)); store.emit('selection'); render(); }
  const speed = (s) => () => {
    for (const k of store.selectedClips()) {
      if (k.kind !== 'video' && k.kind !== 'audio') continue;
      const span = k.duration * (k.props.speed || 1);
      k.props.speed = s;
      k.duration = span / s;
    }
    store.commit('speed');
  };
  contextMenu(e.clientX, e.clientY, [
    { label: 'Split at playhead', key: 'Ctrl+B', action: () => { store.splitAt(store.ui.playhead); store.commit('split'); } },
    { label: 'Copy', key: 'Ctrl+C', action: () => store.copySelection() },
    { label: 'Duplicate after', action: () => {
      store.copySelection();
      const end = Math.max(...store.selectedClips().map((k) => k.start + k.duration));
      const m = store.paste(end); store.ui.selection = new Set(m.map((k) => k.id)); store.commit('duplicate');
    } },
    '-',
    { label: c.enabled === false ? 'Enable clip' : 'Disable clip', key: 'D', action: () => { store.selectedClips().forEach((k) => (k.enabled = k.enabled === false)); store.commit('enable'); } },
    { label: c.linkId ? 'Unlink' : 'Link selected', key: 'Ctrl+L', action: () => { store.toggleLink(store.ui.selection); store.commit('link'); } },
    '-',
    { label: 'Speed 25%', action: speed(0.25) },
    { label: 'Speed 50%', action: speed(0.5) },
    { label: 'Speed 100%', action: speed(1) },
    { label: 'Speed 200%', action: speed(2) },
    { label: 'Speed 400%', action: speed(4) },
    '-',
    { label: 'Create compound clip (nest)', key: 'Alt+C', action: () => makeCompound() },
    c.kind === 'compound' ? { label: 'Open compound clip', action: () => openTimeline(c.ref) } : null,
    c.kind === 'compound' ? { label: 'Decompose (break apart)', action: () => { const n = store.decompose(c); store.commit('decompose'); engine.needsRender = true; toast(`Put ${n} clips back on the timeline`); } } : null,
    { label: 'Open in Color page', disabled: c.kind === 'audio', action: () => window.__setPage('color') },
    { label: 'Delete', key: 'Del', action: () => { store.deleteClips(store.ui.selection); store.commit('delete'); } },
    { label: 'Ripple delete', key: 'Shift+Del', action: () => { store.deleteClips(store.ui.selection, true); store.commit('ripple delete'); } }
  ]);
}

// drag & drop from media pool or OS
function onDragOver(e) {
  const types = [...e.dataTransfer.types];
  if (types.includes('nitvi/fx')) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    tracksEl.querySelectorAll('.clip').forEach((n) => n.classList.toggle('fx-target', n === e.target.closest('.clip')));
    return;
  }
  if (!types.includes('nitvi/media') && !types.includes('Files')) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
  const tr = yToTrack(e.clientY);
  tracksEl.querySelectorAll('.track').forEach((n) => n.classList.toggle('drop-target', tr && n.dataset.track === tr.id));
  const t = snapTime(xToTime(e.clientX), null).t;
  snapLine.style.display = 'block';
  snapLine.style.left = t * store.ui.pps + 'px';
}

async function onDrop(e) {
  e.preventDefault();
  const fxType = e.dataTransfer.getData('nitvi/fx');
  if (fxType) {
    tracksEl.querySelectorAll('.fx-target').forEach((n) => n.classList.remove('fx-target'));
    const node = e.target.closest('.clip');
    const c = node && store.clip(node.dataset.clip);
    if (c && addEffect(c, fxType)) {
      store.ui.selection = new Set([c.id]);
      store.commit('add effect');
      store.emit('selection');
      toast(`${VIDEO_FX[fxType].name} added to ${c.name}`);
    } else if (!c) toast('Drop the effect onto a clip');
    return;
  }
  tracksEl.querySelectorAll('.track').forEach((n) => n.classList.remove('drop-target'));
  snapLine.style.display = 'none';
  const tr = yToTrack(e.clientY);
  const t = frame(snapTime(xToTime(e.clientX), null).t);
  snapLine.style.display = 'none';
  const id = e.dataTransfer.getData('nitvi/media');
  if (id) {
    const m = store.media(id);
    if (!m) return;
    const placed = store.placeMedia(m, tr && tr.id, t);
    store.ui.selection = new Set(placed.map((c) => c.id));
    store.commit('drop');
    return;
  }
  if (e.dataTransfer.files.length) {
    const paths = [...e.dataTransfer.files].map((f) => window.nitvi.pathForFile(f)).filter(Boolean);
    const before = store.project.media.length;
    await importFiles(paths);
    let at = t;
    for (const m of store.project.media.slice(before)) {
      const placed = store.placeMedia(m, tr && tr.id, at);
      at += placed.length ? placed[0].duration : 0;
    }
    store.commit('drop files');
  }
}

export function initTimeline() {
  scroll = $('#tlScroll');
  content = $('#tlContent');
  tracksEl = $('#tracks');
  rulerCanvas = $('#ruler');
  playheadEl = $('#playhead');
  snapLine = $('#snapLine');
  marquee = $('#marquee');
  headersInner = $('#trackHeadersInner');

  $('#tlSwitch').addEventListener('change', (e) => openTimeline(e.target.value));
  $('#tlMenu').addEventListener('click', (e) => { const r = e.currentTarget.getBoundingClientRect(); timelineMenu(r.left, r.bottom + 4); });
  const zs = $('#zoomSlider');
  zs.min = 0; zs.max = 100; zs.step = 0.5;
  zs.value = ppsToSlider(store.ui.pps);
  zs.addEventListener('input', () => setZoom(sliderToPps(+zs.value)));
  $('#btnZoomFit').addEventListener('click', zoomFit);

  tracksEl.addEventListener('mousedown', onTracksMouseDown);
  tracksEl.addEventListener('contextmenu', onContextMenu);
  tracksEl.addEventListener('dblclick', (e) => {
    const n = e.target.closest('.clip');
    if (n) { const c = store.clip(n.dataset.clip); if (c && c.kind === 'compound') { openTimeline(c.ref); return; } if (c && c.kind !== 'audio') engine.seek(Math.max(store.ui.playhead, c.start)); }
  });
  tracksEl.addEventListener('dragover', onDragOver);
  tracksEl.addEventListener('dragleave', () => { snapLine.style.display = 'none'; });
  tracksEl.addEventListener('drop', onDrop);
  // hover line + time readout over the timeline
  const hover = el('div', { class: 'hover-line' }, el('span'));
  content.appendChild(hover);
  content.addEventListener('mousemove', (e) => {
    if (drag) { hover.style.display = 'none'; return; }
    const t = xToTime(e.clientX);
    hover.style.display = 'block';
    hover.style.left = t * store.ui.pps + 'px';
    hover.firstChild.textContent = timecode(t, store.fps);
  });
  content.addEventListener('mouseleave', () => { hover.style.display = 'none'; });
  rulerCanvas.addEventListener('mousedown', (e) => {
    drag = { mode: 'scrub' };
    engine.pause();
    engine.seek(frame(xToTime(e.clientX)));
  });
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
  scroll.addEventListener('scroll', () => {
    headersInner.scrollTop = scroll.scrollTop;
    drawRuler();
  });
  scroll.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      setZoom(store.ui.pps * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX);
    } else if (e.altKey || (!e.shiftKey && Math.abs(e.deltaY) > 0 && e.target.closest('#ruler'))) {
      e.preventDefault();
      scroll.scrollLeft += e.deltaY;
    }
  }, { passive: false });
  new ResizeObserver(() => { drawRuler(); }).observe(scroll);

  engine.on('time', () => { updatePlayhead(); if (engine.playing) followPlayhead(); });
  store.on('change', render);
  store.on('visuals', render);
  render();
}
