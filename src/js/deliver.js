// Deliver page: render settings and the frame-accurate export pipeline (GPU render -> FFmpeg).
import { store } from './store.js';
import { engine } from './engine.js';
import { BRAND } from './brands.js';
import { subtitleClips, toSRT } from './subtitles.js';
import { $, el, toast, dbToGain, timecode, clamp } from './util.js';

const PRESETS = [
  { id: 'master', label: 'H.264 Master', sub: 'MP4 · project size', format: 'mp4-h264', scale: 1, crf: 16 },
  { id: 'youtube', label: 'YouTube 1080p', sub: 'MP4 · 1920 wide', format: 'mp4-h264', width: 1920, crf: 18, brand: 'youtube' },
  { id: 'youtube4k', label: 'YouTube 4K', sub: 'MP4 · 3840 wide', format: 'mp4-h264', width: 3840, crf: 18, brand: 'youtube' },
  { id: 'master16k', label: '16K Master', sub: 'H.265 · 15360 wide', format: 'mp4-h265', width: 15360, crf: 18 },
  { id: 'youtube8k', label: 'YouTube 8K', sub: 'H.265 · 7680 wide', format: 'mp4-h265', width: 7680, crf: 18, brand: 'youtube' },
  { id: 'tiktok', label: 'TikTok', sub: 'MP4 · 1080 wide', format: 'mp4-h264', width: 1080, crf: 20, brand: 'tiktok' },
  { id: 'instagram', label: 'Instagram', sub: 'MP4 · 1080 wide', format: 'mp4-h264', width: 1080, crf: 20, brand: 'instagram' },
  { id: 'facebook', label: 'Facebook 1080p', sub: 'MP4 · 1920 wide', format: 'mp4-h264', width: 1920, crf: 19, brand: 'facebook' },
  { id: 'facebook4k', label: 'Facebook 4K', sub: 'MP4 · 3840 wide', format: 'mp4-h264', width: 3840, crf: 19, brand: 'facebook' },
  { id: 'facebookfeed', label: 'Facebook Feed / Reels', sub: 'MP4 · 1080 wide (4:5, 9:16)', format: 'mp4-h264', width: 1080, crf: 19, brand: 'facebook' },
  { id: 'x', label: 'X (Twitter) 1080p', sub: 'MP4 · 1920 wide · ≤ 2:20', format: 'mp4-h264', width: 1920, crf: 21, brand: 'x' },
  { id: 'xvert', label: 'X vertical / square', sub: 'MP4 · 1080 wide', format: 'mp4-h264', width: 1080, crf: 21, brand: 'x' },
  { id: 'whatsapp', label: 'WhatsApp video', sub: 'MP4 · 720p · small file', format: 'mp4-h264', width: 1280, crf: 26, brand: 'whatsapp' },
  { id: 'whatsappstatus', label: 'WhatsApp Status', sub: 'MP4 · 1080 wide · small', format: 'mp4-h264', width: 1080, crf: 25, brand: 'whatsapp' },
  { id: 'hevc', label: 'H.265 / HEVC', sub: 'MP4 · smaller files', format: 'mp4-h265', scale: 1, crf: 18 },
  { id: 'prores', label: 'ProRes 422 HQ', sub: 'MOV · for editing', format: 'mov-prores', scale: 1, crf: 16 },
  { id: 'webm', label: 'WebM VP9', sub: 'for the web', format: 'webm', scale: 1, crf: 20 },
  { id: 'gif', label: 'Animated GIF', sub: '480 wide', format: 'gif', width: 480, crf: 20 },
  { id: 'audio', label: 'Audio only', sub: 'MP3 / WAV', format: 'mp3', scale: 1, crf: 20 }
];

const FORMATS = [
  ['mp4-h264', 'MP4 (H.264)', 'mp4'], ['mp4-h265', 'MP4 (H.265/HEVC)', 'mp4'], ['mov-prores', 'QuickTime (ProRes 422 HQ)', 'mov'],
  ['webm', 'WebM (VP9)', 'webm'], ['gif', 'GIF', 'gif'], ['mp3', 'MP3 audio', 'mp3'], ['wav', 'WAV audio', 'wav']
];

const cfg = { preset: 'master', format: 'mp4-h264', width: 0, quality: 16, speed: 'medium', range: 'all', name: '', gpu: true, srt: true };
let encoders = null; // detected GPU encoders
window.nitvi.exportEncoders().then((e) => { encoders = e; if (store.ui.page === 'deliver' && !job) renderDeliver(); });
let job = null;
const history = [];

function outSize() {
  const s = store.project.settings;
  let w = cfg.width || s.width;
  w = Math.round(w / 2) * 2;
  const h = Math.round((w * s.height) / s.width / 2) * 2;
  return [w, h];
}

function range() {
  const p = store.project;
  if (cfg.range === 'inout' && p.inPoint != null && p.outPoint != null && p.outPoint > p.inPoint) return [p.inPoint, p.outPoint];
  return [0, store.duration()];
}

function volumeExpr(c, cs, ce, trackDb) {
  const kfs = c.keyframes && c.keyframes.volume;
  if (!kfs || !kfs.length) return null;
  // piecewise-linear gain over local time t (0 = cs)
  const pts = [];
  pts.push([0, store.propAt(c, 'volume', cs)]);
  for (const k of kfs) { const lt = c.start + k.t - cs; if (lt > 0 && lt < ce - cs) pts.push([lt, k.v]); }
  pts.push([ce - cs, store.propAt(c, 'volume', ce - 1e-4)]);
  const g = pts.map(([t, db]) => [t, dbToGain(db + trackDb)]);
  let expr = g[g.length - 1][1].toFixed(5);
  for (let i = g.length - 2; i >= 0; i--) {
    const [t0, a] = g[i], [t1, b] = g[i + 1];
    const seg = `${a.toFixed(5)}+(${(b - a).toFixed(5)})*(t-${t0.toFixed(4)})/${Math.max(1e-4, t1 - t0).toFixed(4)}`;
    expr = `if(lt(t,${t1.toFixed(4)}),${seg},${expr})`;
  }
  return expr;
}

// Collect every audible clip in [rs, re), walking into compound clips (nested timelines).
function audioList(rs, re) {
  const out = [];
  gatherAudio({ tracks: store.project.tracks, clips: store.project.clips }, 0, rs, re, rs, out, 0);
  return out;
}

// offset: absolute time = local time + offset. [ws, we): absolute window this timeline may sound in.
function gatherAudio(tl, offset, ws, we, rs, out, depth) {
  const soloAny = tl.tracks.some((t) => t.kind === 'audio' && t.solo);
  for (const c of tl.clips) {
    if (c.enabled === false) continue;
    const tr = tl.tracks.find((t) => t.id === c.trackId);
    if (c.kind === 'compound') {
      const nested = store.timelineById(c.ref);
      if (!nested || depth > 3 || (tr && tr.hidden)) continue;
      const a = Math.max(ws, c.start + offset), b = Math.min(we, c.start + c.duration + offset);
      if (b - a > 0.001) gatherAudio(nested, c.start + offset - c.in, a, b, rs, out, depth + 1);
      continue;
    }
    if (c.kind !== 'audio') continue;
    if (!tr || tr.mute || (soloAny && !tr.solo)) continue;
    const m = store.media(c.mediaId);
    if (!m || m._missing) continue;
    const s = c.start + offset, end = s + c.duration;
    const cs = Math.max(s, ws), ce = Math.min(end, we);
    if (ce - cs < 0.001) continue;
    const sp = c.props.speed || 1;
    out.push({
      path: m.path,
      in: c.in + (cs - s) * sp,
      duration: ce - cs,
      speed: sp,
      start: cs - rs,
      volume: dbToGain((c.props.volume || 0) + (tr.volume || 0)),
      volExpr: volumeExpr(c, cs - offset, ce - offset, tr.volume || 0),
      pan: clamp((c.props.pan || 0) + (tr.pan || 0), -1, 1),
      afx: c.afx || null,
      fadeIn: Math.abs(cs - s) < 1e-6 ? c.props.fadeIn : 0,
      fadeOut: Math.abs(ce - end) < 1e-6 ? c.props.fadeOut : 0
    });
  }
}

export async function startRender(outputOverride, cfgOverride) {
  if (job) return;
  if (cfgOverride) Object.assign(cfg, cfgOverride);
  const [rs, re] = range();
  if (re - rs <= 0) { toast('The timeline is empty — add some clips first.'); return; }
  const fmt = FORMATS.find((f) => f[0] === cfg.format);
  const base = (cfg.name || store.project.name || 'Nitvi Export').replace(/[\\/:*?"<>|]+/g, '_');
  const output = typeof outputOverride === 'string' ? outputOverride : await window.nitvi.exportPath(`${base}.${fmt[2]}`, fmt[2]);
  if (!output) return;
  const audioOnly = cfg.format === 'mp3' || cfg.format === 'wav';
  const [W, H] = outSize();
  // above 8K the GPU renders at half size and FFmpeg upscales to the full size (keeps GPU memory in bounds)
  const big = W > 8192 || H > 8192;
  const w = big ? Math.round(W / 4) * 2 : W, h = big ? Math.round(H / 4) * 2 : H;
  if (big && cfg.format === 'mp4-h264') { cfg.format = 'mp4-h265'; toast('16K needs H.265 (H.264 stops at 8K), switched automatically', 4000); }
  let fps = store.fps;
  if (cfg.format === 'gif') fps = Math.min(15, fps);
  const total = Math.max(1, Math.round((re - rs) * fps));
  job = { cancel: false, output, started: performance.now(), frames: total };
  const entry = { name: output.split(/[\\/]/).pop(), output, status: 'Rendering…', progress: 0 };
  history.unshift(entry);
  renderDeliver();
  const useYuv = w % 8 === 0 && h % 4 === 0;
  try {
    await window.nitvi.exportStart({
      pixfmt: useYuv ? 'yuv420p' : 'rgba',
      upscale: big ? { w: W, h: H } : null,
      output, width: w, height: h, fps, duration: re - rs, format: cfg.format, crf: cfg.quality, preset: cfg.speed,
      audio: audioList(rs, re), masterVolume: dbToGain(store.project.master.volume || 0), audioOnly, useGpu: cfg.gpu && !big
    });
    if (!audioOnly) {
      await engine.beginExport(w, h);
      // Pipeline per frame f: render -> GPU converts to YUV -> async readback starts;
      // while that frame is read back and sent to the encoder, the next source frame is already seeking.
      const R = engine.renderer;
      let pending = Promise.resolve();
      const send = async (rd) => {
        const px = await R.readFinish(rd);
        await pending; // at most one frame waiting in the encoder pipe
        pending = window.nitvi.exportFrame(px);
      };
      let prep = engine.prepareFrame(rs);
      for (let f = 0; f < total; f++) {
        if (job.cancel) throw new Error('cancelled');
        const t = rs + f / fps;
        await prep;
        engine.renderAt(t);
        const rd = R.readStart(useYuv);
        prep = f + 1 < total ? engine.prepareFrame(rs + (f + 1) / fps) : Promise.resolve();
        await send(rd);
        if (f % 3 === 0) updateProgress(entry, (f + 1) / total, t);
      }
      await prep;
      await pending;
    }
    entry.status = 'Finishing…';
    updateProgress(entry, 1);
    await window.nitvi.exportFinish();
    // side-car subtitle file next to the video
    const subs = subtitleClips().filter((c) => c.start < re && c.start + c.duration > rs);
    if (cfg.srt && subs.length && !audioOnly) await window.nitvi.saveSubs(toSRT(subs, rs), output.replace(/\.[^.\\/]+$/, '') + '.srt', true);
    const secs = (performance.now() - job.started) / 1000;
    entry.status = `Done in ${secs.toFixed(1)} s`;
    entry.done = true;
    toast('Render complete: ' + entry.name, 4000);
  } catch (e) {
    console.error(e);
    if (String(e.message).includes('cancelled')) { entry.status = 'Cancelled'; await window.nitvi.exportCancel(); }
    else { entry.status = 'Failed: ' + String(e.message || e).slice(-300); await window.nitvi.exportCancel(); toast('Render failed', 4000); }
  } finally {
    if (!audioOnly) engine.endExport();
    job = null;
    renderDeliver();
  }
}

function updateProgress(entry, p, t) {
  entry.progress = p;
  const bar = $('#renderBar');
  if (bar) bar.style.width = (p * 100).toFixed(1) + '%';
  const info = $('#renderInfo');
  if (info && job) {
    const el2 = (performance.now() - job.started) / 1000;
    const eta = p > 0.01 ? el2 / p - el2 : 0;
    const fpsNow = (p * job.frames) / Math.max(0.001, el2);
    info.textContent = `${(p * 100).toFixed(1)}%  ·  ${fpsNow.toFixed(1)} fps  ·  ${eta > 0 ? Math.ceil(eta) + ' s left' : ''}${t != null ? '  ·  ' + timecode(t, store.fps) : ''}`;
  }
}

export function renderDeliver() {
  const body = $('#deliverBody');
  body.innerHTML = '';
  const presets = el('div', { class: 'presets' }, PRESETS.map((p) => el('button', {
    class: cfg.preset === p.id ? 'active' : '',
    onclick: () => {
      cfg.preset = p.id; cfg.format = p.format; cfg.quality = p.crf;
      cfg.width = p.width || 0;
      renderDeliver();
    }
  }, p.brand ? el('span', { class: 'preset-brand b-' + p.brand, html: BRAND[p.brand] }) : null, el('b', {}, p.label), el('span', { class: 'muted' }, p.sub))));
  body.appendChild(el('div', { class: 'muted' }, 'Presets'));
  body.appendChild(presets);
  const [w, h] = outSize();
  const s = store.project.settings;
  const row = (label, input) => el('div', { class: 'row' }, el('label', { class: 'muted' }, label), input);
  const name = el('input', { type: 'text', value: cfg.name || store.project.name, placeholder: 'File name' });
  name.addEventListener('input', () => (cfg.name = name.value));
  name.addEventListener('keydown', (e) => e.stopPropagation());
  const fmt = el('select', {}, FORMATS.map(([v, t]) => el('option', { value: v }, t)));
  fmt.value = cfg.format;
  fmt.addEventListener('change', () => { cfg.format = fmt.value; cfg.preset = ''; renderDeliver(); });
  const res = el('select', {}, [
    [0, `Project (${s.width} x ${s.height})`], [15360, '15360 wide (16K)'], [7680, '7680 wide (8K UHD)'], [3840, '3840 wide (4K UHD)'], [2560, '2560 wide (1440p)'], [1920, '1920 wide (1080p)'],
    [1280, '1280 wide (720p)'], [854, '854 wide (480p)'], [480, '480 wide']
  ].map(([v, t]) => el('option', { value: v }, t)));
  res.value = cfg.width;
  res.addEventListener('change', () => { cfg.width = +res.value; cfg.preset = ''; renderDeliver(); });
  const q = el('select', {}, [[12, 'Best (very large)'], [16, 'High'], [18, 'Very good'], [20, 'Good'], [23, 'Medium'], [28, 'Small file']].map(([v, t]) => el('option', { value: v }, t)));
  q.value = cfg.quality;
  q.addEventListener('change', () => (cfg.quality = +q.value));
  const sp = el('select', {}, [['ultrafast', 'Fastest'], ['veryfast', 'Fast'], ['medium', 'Balanced'], ['slow', 'Smallest file (slow)']].map(([v, t]) => el('option', { value: v }, t)));
  sp.value = cfg.speed;
  sp.addEventListener('change', () => (cfg.speed = sp.value));
  const rg = el('select', {}, [['all', 'Entire timeline'], ['inout', 'In to Out marks (I / O)']].map(([v, t]) => el('option', { value: v }, t)));
  rg.value = cfg.range;
  rg.addEventListener('change', () => (cfg.range = rg.value));
  const [rs, re] = range();
  const audioOnly = cfg.format === 'mp3' || cfg.format === 'wav';
  body.append(
    row('File name', name),
    row('Format', fmt),
    audioOnly ? null : row('Resolution', res),
    audioOnly ? null : row('Output', el('span', {}, `${w} x ${h} @ ${cfg.format === 'gif' ? Math.min(15, s.fps) : s.fps} fps`)),
    ['mp4-h264', 'mp4-h265', 'webm'].includes(cfg.format) ? row('Quality', q) : null,
    ['mp4-h264', 'mp4-h265'].includes(cfg.format) ? row('Encoder', (() => {
      const s = el('select', {}, [
        el('option', { value: 'gpu' }, encoders == null ? 'GPU (detecting…)' : encoders.length ? `GPU: ${encoders[0].label} (fast)` : 'GPU (none found, uses CPU)'),
        el('option', { value: 'cpu' }, 'CPU: x264/x265 (smallest files)')
      ]);
      s.value = cfg.gpu ? 'gpu' : 'cpu';
      s.addEventListener('change', () => { cfg.gpu = s.value === 'gpu'; renderDeliver(); });
      return s;
    })()) : null,
    ['mp4-h264', 'mp4-h265'].includes(cfg.format) && !(cfg.gpu && encoders && encoders.length) ? row('Encoder speed', sp) : null,
    row('Range', rg),
    subtitleClips().length && !audioOnly ? row('Subtitles', (() => {
      const cb = el('input', { type: 'checkbox' });
      cb.checked = cfg.srt;
      cb.addEventListener('change', () => (cfg.srt = cb.checked));
      return el('label', { style: { display: 'flex', gap: '6px', alignItems: 'center' } }, cb, `Also save .srt file (${subtitleClips().length} subtitles, burned in too)`);
    })()) : null,
    row('Duration', el('span', {}, timecode(re - rs, s.fps)))
  );
  const btn = el('button', { class: 'primary big', disabled: !!job, onclick: startRender }, job ? 'Rendering…' : '▶  Render');
  body.appendChild(btn);
  if (job) {
    body.appendChild(el('div', { class: 'progress-bar' }, el('div', { id: 'renderBar' })));
    body.appendChild(el('div', { id: 'renderInfo', class: 'muted' }, 'Starting…'));
    body.appendChild(el('button', { onclick: () => { if (job) job.cancel = true; } }, 'Cancel render'));
  }
  if (history.length) {
    body.appendChild(el('div', { class: 'muted', style: { marginTop: '6px' } }, 'Render queue'));
    for (const hItem of history) {
      body.appendChild(el('div', { class: 'queue-item' },
        el('b', {}, hItem.name),
        el('span', { class: 'muted' }, hItem.status),
        hItem.done ? el('a', { onclick: () => window.nitvi.showItem(hItem.output) }, 'Show in folder') : null));
    }
  }
}

export function initDeliver() {
  store.on('page', (p) => { if (p === 'deliver') renderDeliver(); });
  store.on('change', () => { if (store.ui.page === 'deliver' && !job) renderDeliver(); });
}

export const isRendering = () => !!job;
