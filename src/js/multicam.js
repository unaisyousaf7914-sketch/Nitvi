// Multicam: sync camera angles by their sound, view them in a grid, and cut between them live with keys 1-4.
import { store } from './store.js';
import { engine } from './engine.js';
import { $, el, toast, modal, timecode } from './util.js';

// ---------- audio sync ----------
// Cross-correlate the loudness envelopes (100 values per second) of two recordings.
// Returns the lag in seconds: where angle B's start lines up inside angle A.
export function audioOffset(a, b, maxLag = 60) {
  const rate = a.rate;
  // loudness in dB-like units makes quiet and loud recordings comparable
  const prep = (d) => Float32Array.from(d, (v) => Math.log10(v + 1e-4));
  const x = prep(a.data), y = prep(b.data);
  const L = Math.min(Math.round(maxLag * rate), Math.max(x.length, y.length));
  const minOverlap = Math.round(rate * 3);
  let best = -Infinity, bestLag = 0;
  for (let lag = -L; lag <= L; lag++) {
    // B starts at index `lag` inside A; compare only where both have sound
    const from = Math.max(0, lag), to = Math.min(x.length, y.length + lag);
    const n = to - from;
    if (n < minOverlap) continue;
    let sx = 0, sy = 0;
    for (let i = from; i < to; i++) { sx += x[i]; sy += y[i - lag]; }
    const mx = sx / n, my = sy / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = from; i < to; i++) { const dx = x[i] - mx, dy = y[i - lag] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
    const r = sxy / (Math.sqrt(sxx * syy) || 1); // Pearson correlation over the overlap
    const score = r * Math.min(1, Math.sqrt(n / (rate * 10))); // prefer longer overlaps a little
    if (score > best) { best = score; bestLag = lag; }
  }
  return { lag: bestLag / rate, score: best };
}

async function waitPeaks(m, ms = 15000) {
  for (let t = 0; t < ms && !m._peaks; t += 200) await new Promise((r) => setTimeout(r, 200));
  return m._peaks;
}

// Build a new timeline with each angle on its own video track, aligned.
export async function createMulticam(mediaIds, name, syncBy = 'audio') {
  const media = mediaIds.map((id) => store.media(id)).filter(Boolean);
  if (media.length < 2) throw new Error('Choose at least 2 angles');
  const starts = [0];
  let note = '';
  if (syncBy === 'audio') {
    const base = await waitPeaks(media[0]);
    if (!base) throw new Error(`${media[0].name} has no sound to sync with`);
    for (let i = 1; i < media.length; i++) {
      const p = await waitPeaks(media[i]);
      if (!p) { starts.push(0); note += ` ${media[i].name} has no sound (placed at the start).`; continue; }
      starts.push(audioOffset(base, p).lag);
    }
  } else media.slice(1).forEach(() => starts.push(0));
  const min = Math.min(...starts);
  engine.pause();
  store.newTimeline(name);
  store.activeTimeline().multicam = true;
  while (store.videoTracks().length < media.length) store.addTrack('video');
  media.forEach((m, i) => {
    const t = store.videoTracks()[i];
    t.name = `Cam ${i + 1}`;
    const placed = store.placeMedia(m, t.id, starts[i] - min);
    // keep only angle 1's sound; the other angles' audio clips are removed
    for (const c of placed) {
      if (c.kind === 'audio' && i > 0) store.project.clips = store.project.clips.filter((k) => k !== c);
      c.linkId = null;
    }
  });
  // start on angle 1
  switchAngle(0, 0, true);
  return { offsets: starts.map((s) => s - min), note };
}

// ---------- live switching ----------
// From time t onward, show angle k (0-based) and hide the others. Splits clips at t.
export function switchAngle(k, t, silent = false) {
  const vids = store.videoTracks();
  if (k >= vids.length) return false;
  vids.forEach((tr) => {
    const at = store.project.clips.find((c) => c.trackId === tr.id && t > c.start + 1e-4 && t < c.start + c.duration - 1e-4);
    if (at) store.splitClip(at, t);
  });
  vids.forEach((tr, i) => {
    for (const c of store.project.clips) if (c.trackId === tr.id && c.start >= t - 1e-4) c.enabled = i === k;
  });
  engine.needsRender = true;
  if (!silent) store.commit('switch angle');
  return true;
}

export const isMulticam = () => !!store.activeTimeline().multicam;

// ---------- grid view ----------
// Builds viewer layers that show every angle in a grid (ignores which angle is enabled).
export function gridLayers(t, outW, outH) {
  const vids = store.videoTracks();
  const n = vids.length, cols = n <= 1 ? 1 : n <= 4 ? 2 : 3, rows = Math.ceil(n / cols);
  const W = store.project.settings.width, H = store.project.settings.height;
  const layers = [];
  vids.forEach((tr, i) => {
    const c = store.project.clips.find((k) => k.trackId === tr.id && t >= k.start && t < k.start + k.duration);
    if (!c || c.kind !== 'video') return;
    const s = engine.ensure(c, c.id);
    if (!s || s.el.readyState < 2) return;
    const col = i % cols, row = Math.floor(i / cols);
    layers.push({
      type: 'layer', opacity: c.enabled === false ? 0.55 : 1, scale: 1 / cols * 0.96,
      x: (col + 0.5) * (W / cols) - W / 2, y: (row + 0.5) * (H / rows) - H / 2,
      rotation: 0, blend: 'normal', source: s.el, version: true, sw: s.el.videoWidth, sh: s.el.videoHeight, grade: c.grade, fx: null, time: t
    });
  });
  return layers;
}

export function activeAngleAt(t) {
  const vids = store.videoTracks();
  for (let i = vids.length - 1; i >= 0; i--) {
    const c = store.project.clips.find((k) => k.trackId === vids[i].id && k.enabled !== false && t >= k.start && t < k.start + k.duration);
    if (c) return i;
  }
  return -1;
}

// Draw angle numbers and the live (red) frame on the viewer overlay.
export function drawGridLabels(ctx, w, h) {
  const n = store.videoTracks().length, cols = n <= 1 ? 1 : n <= 4 ? 2 : 3, rows = Math.ceil(n / cols);
  const live = activeAngleAt(store.ui.playhead);
  for (let i = 0; i < n; i++) {
    const x = (i % cols) * (w / cols), y = Math.floor(i / cols) * (h / rows);
    ctx.lineWidth = i === live ? 6 : 1;
    ctx.strokeStyle = i === live ? '#ff3d6b' : 'rgba(255,255,255,.35)';
    ctx.strokeRect(x + 3, y + 3, w / cols - 6, h / rows - 6);
    ctx.fillStyle = i === live ? '#ff3d6b' : 'rgba(0,0,0,.6)';
    ctx.fillRect(x + 10, y + 10, 44, 30);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px Segoe UI, sans-serif';
    ctx.fillText(String(i + 1), x + 25, y + 32);
  }
}

// ---------- dialog ----------
export async function multicamDialog(openTimeline) {
  const vids = store.project.media.filter((m) => m.type === 'video');
  if (vids.length < 2) { toast('Import at least 2 videos (one per camera) first'); return; }
  const checks = vids.map((m, i) => {
    const cb = el('input', { type: 'checkbox' });
    cb.checked = i < 4;
    return { m, cb };
  });
  const sync = el('select', {}, el('option', { value: 'audio' }, 'By sound (automatic)'), el('option', { value: 'start' }, 'By start (all begin together)'));
  const name = el('input', { type: 'text', value: `Multicam ${store.timelineList().filter((t) => /^Multicam/.test(t.name)).length + 1}` });
  name.addEventListener('keydown', (e) => e.stopPropagation());
  const body = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
    el('div', { class: 'muted' }, 'Choose 2 to 4 camera angles of the same moment. Nitvi lines them up and opens a multicam timeline.'),
    ...checks.map(({ m, cb }) => el('label', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, cb, m.name, el('span', { class: 'muted small' }, ` ${timecode(m.duration, store.fps)}${m.hasAudio ? '' : ' · no sound'}`))),
    el('div', { class: 'row' }, el('label', {}, 'Sync'), sync),
    el('div', { class: 'row' }, el('label', {}, 'Name'), name));
  const ok = await modal('Create multicam', body, [{ label: 'Cancel', value: false }, { label: 'Create', primary: true, value: true }]);
  if (!ok) return;
  const ids = checks.filter((c) => c.cb.checked).map((c) => c.m.id).slice(0, 4);
  try {
    toast('Syncing angles…', 4000);
    const r = await createMulticam(ids, name.value || 'Multicam', sync.value);
    store.commit('create multicam');
    engine.multicamView = true;
    store.emit('multicam');
    toast(`Synced: ${r.offsets.map((o, i) => `Cam ${i + 1} at ${o.toFixed(2)}s`).join(' · ')}.${r.note} Press Play, then 1-4 to switch angles.`, 6000);
  } catch (e) {
    toast(e.message, 4000);
  }
}
