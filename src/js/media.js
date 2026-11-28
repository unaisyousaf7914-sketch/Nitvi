// Media pool: importing, proxies, thumbnails, filmstrips and waveforms.
import { store } from './store.js';
import { engine } from './engine.js';
import { $, el, mediaUrl, toast, contextMenu, shortTime, timecode } from './util.js';

const api = window.nitvi;
const status = new Map(); // mediaId -> { text, progress }

export async function importFiles(paths) {
  if (!paths || !paths.length) return;
  let n = 0;
  const known = new Set(store.project.media.map((m) => m.path.toLowerCase()));
  let i = 0;
  for (const p of paths) {
    i++;
    if (known.has(p.toLowerCase())) continue; // already in the media pool
    if (paths.length > 1) toast(`Importing ${i} of ${paths.length}…`, 1500);
    try {
      const info = await api.probe(p);
      if (!info.hasVideo && !info.hasAudio && info.type !== 'image') { toast(`Unsupported file: ${info.name}`); continue; }
      const m = store.addMedia(info);
      n++;
      if (info.needsProxy) await createProxy(m, info);
      generateVisuals(m);
    } catch (e) {
      console.error(e);
      toast('Import failed: ' + (e.message || e));
    }
  }
  if (n) { store.commit('import'); toast(`Imported ${n} file${n > 1 ? 's' : ''}`); }
  renderPool();
}

export async function createProxy(m, info) {
  status.set(m.id, { text: 'Optimizing media…', progress: 0 });
  renderPool();
  try {
    const out = await api.makeProxy(info || { path: m.path, duration: m.duration, hasVideo: m.hasVideo, hasAudio: m.hasAudio }, m.id);
    m.playPath = out;
    m.proxy = out;
    status.delete(m.id);
    engine.needsRender = true;
    // refresh sources using this media
    store.project.clips.filter((c) => c.mediaId === m.id).forEach((c) => engine.dispose(c.id));
    store.commit('proxy');
  } catch (e) {
    status.set(m.id, { text: 'Cannot decode this file', progress: 0 });
    toast('Could not create optimized media for ' + m.name);
  }
  renderPool();
}

api.onProxyProgress((id, p) => {
  if (window.__stabProgress) window.__stabProgress(id, p);
  const s = status.get(id);
  if (s) { s.progress = p; const bar = document.querySelector(`.media-item[data-id="${id}"] .progress`); if (bar) bar.style.width = (p * 100).toFixed(1) + '%'; }
});

function loadVideo(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous';
    v.muted = true;
    v.preload = 'auto';
    v.onloadeddata = () => resolve(v);
    v.onerror = () => reject(new Error('video load failed'));
    v.src = url;
  });
}

function seek(v, t) {
  return new Promise((resolve) => {
    const done = () => { v.removeEventListener('seeked', done); resolve(); };
    v.addEventListener('seeked', done);
    v.currentTime = t;
    setTimeout(done, 3000);
  });
}

export async function generateVisuals(m) {
  try {
    if (m.type === 'image') {
      m._thumb = mediaUrl(m.playPath);
    } else if (m.type === 'video') {
      const v = await loadVideo(mediaUrl(m.playPath));
      const fh = 54, fw = Math.round(fh * (v.videoWidth / v.videoHeight || 16 / 9));
      const N = Math.max(2, Math.min(40, Math.ceil(m.duration / 2)));
      const sprite = document.createElement('canvas');
      sprite.width = fw * N; sprite.height = fh;
      const sctx = sprite.getContext('2d');
      const thumb = document.createElement('canvas');
      thumb.width = 240; thumb.height = Math.round(240 / (fw / fh));
      await seek(v, Math.min(m.duration * 0.1, 2));
      thumb.getContext('2d').drawImage(v, 0, 0, thumb.width, thumb.height);
      m._thumb = thumb.toDataURL('image/jpeg', 0.8);
      renderPool();
      for (let i = 0; i < N; i++) {
        await seek(v, Math.min(m.duration - 0.05, (i + 0.5) * (m.duration / N)));
        sctx.drawImage(v, i * fw, 0, fw, fh);
      }
      m._sprite = { url: sprite.toDataURL('image/jpeg', 0.7), n: N, fw, fh };
      v.removeAttribute('src'); v.load();
    }
    if (m.hasAudio) await computePeaks(m);
    if (m.type === 'audio') m._thumb = waveThumb(m);
  } catch (e) {
    console.warn('visuals', m.name, e);
  }
  renderPool();
  store.emit('visuals');
}

async function computePeaks(m) {
  const res = await fetch(mediaUrl(m.playPath));
  const len = +res.headers.get('content-length') || 0;
  if (len > 700 * 1024 * 1024) return;
  const buf = await res.arrayBuffer();
  const audio = await engine.actx.decodeAudioData(buf);
  const rate = 100; // peaks per second
  const n = Math.ceil(audio.duration * rate);
  const peaks = new Float32Array(n);
  const step = audio.sampleRate / rate;
  const chans = [];
  for (let c = 0; c < Math.min(2, audio.numberOfChannels); c++) chans.push(audio.getChannelData(c));
  for (let i = 0; i < n; i++) {
    let p = 0;
    const s0 = Math.floor(i * step), s1 = Math.min(chans[0].length, Math.floor((i + 1) * step));
    for (const ch of chans) for (let s = s0; s < s1; s += 4) { const v = Math.abs(ch[s]); if (v > p) p = v; }
    peaks[i] = p;
  }
  m._peaks = { data: peaks, rate };
}

function waveThumb(m) {
  const c = document.createElement('canvas');
  c.width = 240; c.height = 135;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#123327'; ctx.fillRect(0, 0, 240, 135);
  if (m._peaks) {
    ctx.fillStyle = '#3aa87d';
    const d = m._peaks.data;
    for (let x = 0; x < 240; x++) {
      const i = Math.floor((x / 240) * d.length);
      const h = (d[i] || 0) * 120;
      ctx.fillRect(x, 67 - h / 2, 1, Math.max(1, h));
    }
  }
  return c.toDataURL();
}

// ---------- UI ----------
export function renderPool() {
  const grid = $('#mediaGrid');
  const q = ($('#mediaSearch').value || '').toLowerCase();
  grid.innerHTML = '';
  const items = store.project.media.filter((m) => !q || m.name.toLowerCase().includes(q));
  if (!store.project.media.length) {
    grid.appendChild(el('div', { class: 'empty-hint' }, 'Drop video, audio or image files here', el('br'), 'or click ', el('b', {}, '+ Import')));
    return;
  }
  for (const m of items) {
    const st = status.get(m.id);
    const icon = m.type === 'audio' ? '♫' : m.type === 'image' ? '🖼' : '🎞';
    const thumb = el('div', { class: 'thumb', style: m._thumb ? { backgroundImage: `url("${m._thumb}")` } : {} }, m._thumb ? '' : icon);
    thumb.appendChild(el('span', { class: 'kind' }, (m.type === 'video' ? (m.hasAudio ? 'A/V' : 'V') : m.type === 'audio' ? 'A' : 'IMG') + (m.editProxy ? ' · P' : '')));
    if (m.type !== 'image') thumb.appendChild(el('span', { class: 'badge' }, shortTime(m.duration)));
    if (st) {
      thumb.appendChild(el('div', { class: 'status' }, st.text));
      thumb.appendChild(el('div', { class: 'progress', style: { width: (st.progress * 100) + '%' } }));
    }
    const item = el('div', {
      class: 'media-item' + (store.ui.selectedMedia === m.id ? ' selected' : '') + (m._missing ? ' missing' : ''),
      'data-id': m.id, draggable: 'true', title: m.path
    }, thumb, el('div', { class: 'name' }, m.name));
    // hover skimming through the filmstrip
    if (m._sprite) {
      const th = item.querySelector('.thumb');
      item.addEventListener('mousemove', (e) => {
        const r = th.getBoundingClientRect();
        const f = Math.max(0, Math.min(0.999, (e.clientX - r.left) / r.width));
        const s = m._sprite, idx = Math.floor(f * s.n);
        th.style.backgroundImage = `url("${s.url}")`;
        th.style.backgroundSize = `${s.n * 100}% 100%`;
        th.style.backgroundPosition = `${(idx / Math.max(1, s.n - 1)) * 100}% 0`;
        th.style.setProperty('--skim', f * 100 + '%');
        item.classList.add('skimming');
      });
      item.addEventListener('mouseleave', () => {
        th.style.backgroundImage = `url("${m._thumb}")`;
        th.style.backgroundSize = '';
        th.style.backgroundPosition = '';
        item.classList.remove('skimming');
      });
    }
    item.addEventListener('click', () => { store.ui.selectedMedia = m.id; renderPool(); renderMeta(); store.emit('mediaSelect', m); });
    item.addEventListener('dblclick', () => appendToTimeline(m));
    item.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('nitvi/media', m.id);
      e.dataTransfer.effectAllowed = 'copy';
      window.__dragMedia = m.id;
    });
    item.addEventListener('dragend', () => { window.__dragMedia = null; });
    item.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      contextMenu(e.clientX, e.clientY, [
        { label: 'Append to end of timeline', action: () => appendToTimeline(m) },
        { label: 'Insert at playhead', action: () => insertAtPlayhead(m) },
        '-',
        { label: 'Generate optimized media', disabled: m.type === 'image', action: () => createProxy(m) },
        { label: 'Reveal in folder', action: () => api.showItem(m.path) },
        '-',
        { label: 'Remove from project', action: () => store.removeMedia(m.id) }
      ]);
    });
    grid.appendChild(item);
  }
}

// ---------- edit proxies (background queue) ----------
let proxyQueueRunning = false;
export async function generateEditProxies() {
  if (proxyQueueRunning) return;
  proxyQueueRunning = true;
  try {
    for (const m of store.project.media) {
      if (m.type !== 'video' || m.editProxy || m._missing) continue;
      if (!store.ui.proxyMode) break; // user switched proxy mode off
      if ((m.width || 0) <= 1280) { m.editProxy = null; continue; } // already small: no proxy needed
      status.set(m.id, { text: 'Making proxy…', progress: 0 });
      renderPool();
      try {
        m.editProxy = await api.makeEditProxy({ path: m.path, duration: m.duration }, 960, m.id);
        store.project.clips.filter((c) => c.mediaId === m.id).forEach((c) => engine.dispose(c.id));
        engine.needsRender = true;
      } catch (e) {
        toast('Could not make a proxy for ' + m.name);
      }
      status.delete(m.id);
      renderPool();
    }
    store.commit('proxies');
  } finally {
    proxyQueueRunning = false;
  }
}

export function appendToTimeline(m) {
  const target = m.type === 'audio' ? store.audioTracks()[0] : store.videoTracks()[0];
  const end = store.clipsOn(target.id).reduce((e, c) => Math.max(e, c.start + c.duration), 0);
  const placed = store.placeMedia(m, target.id, end);
  store.ui.selection = new Set(placed.map((c) => c.id));
  store.commit('append');
}

export function insertAtPlayhead(m) {
  const target = m.type === 'audio' ? store.audioTracks()[0] : store.videoTracks()[0];
  const placed = store.placeMedia(m, target.id, store.ui.playhead);
  store.ui.selection = new Set(placed.map((c) => c.id));
  store.commit('insert');
}

export function renderMeta() {
  const body = $('#metaBody');
  const m = store.media(store.ui.selectedMedia);
  if (!m) { body.innerHTML = '<div class="muted">Select a clip in the media pool.</div>'; return; }
  const rows = [
    ['Name', m.name], ['Type', m.type], ['Duration', m.type === 'image' ? '—' : timecode(m.duration, m.fps || store.fps)],
    ['Resolution', m.width ? `${m.width} x ${m.height}` : '—'], ['Frame rate', m.fps ? m.fps + ' fps' : '—'],
    ['Video codec', m.vcodec || '—'], ['Audio codec', m.acodec || '—'],
    ['Optimized media', m.proxy ? 'Yes' : 'No'], ['Used in timeline', String(store.project.clips.filter((c) => c.mediaId === m.id).length) + ' clip(s)'],
    ['File', m.path]
  ];
  body.innerHTML = '';
  if (m._thumb) body.appendChild(el('img', { src: m._thumb, style: { width: '100%', borderRadius: '6px', marginBottom: '8px' } }));
  rows.forEach(([k, v]) => body.appendChild(el('div', { class: 'row' }, el('span', {}, k), el('span', {}, v))));
  body.appendChild(el('div', { style: { marginTop: '10px', display: 'flex', gap: '6px', flexWrap: 'wrap' } },
    el('button', { class: 'primary', onclick: () => appendToTimeline(m) }, 'Append to Timeline'),
    el('button', { onclick: () => insertAtPlayhead(m) }, 'Insert at Playhead')));
}

export function initPool() {
  $('#btnImport').addEventListener('click', async () => importFiles(await api.importDialog()));
  $('#btnImportFolder').addEventListener('click', async () => {
    const files = await api.importFolderDialog();
    if (files.length) importFiles(files); else toast('No media files found in that folder');
  });
  $('#mediaSearch').addEventListener('input', renderPool);
  const ts = $('#thumbSize');
  const applySize = () => { document.documentElement.style.setProperty('--thumb', ts.value + 'px'); try { localStorage.setItem('nitvi-thumb2', ts.value); } catch (e) {} };
  try { const v = localStorage.getItem('nitvi-thumb2'); if (v) ts.value = v; } catch (e) {}
  ts.addEventListener('input', applySize);
  applySize();
  const grid = $('#mediaGrid');
  // OS file drops anywhere on the window
  document.addEventListener('dragover', (e) => {
    if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); grid.classList.add('drop'); }
  });
  document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) grid.classList.remove('drop'); });
  document.addEventListener('drop', (e) => {
    grid.classList.remove('drop');
    if (!e.dataTransfer || !e.dataTransfer.files.length) return;
    e.preventDefault();
    if (e.target.closest && e.target.closest('#tracks')) return; // the timeline handles its own drops
    const paths = [...e.dataTransfer.files].map((f) => api.pathForFile(f)).filter(Boolean);
    importFiles(paths);
  });
  store.on('media', () => { renderPool(); renderMeta(); });
}

export async function checkMissing() {
  for (const m of store.project.media) {
    const ok = await api.exists(m.path);
    m._missing = !ok;
    if (m.proxy && !(await api.exists(m.proxy))) { m.playPath = m.path; m.proxy = null; }
    if (m.editProxy && !(await api.exists(m.editProxy))) m.editProxy = null;
    if (ok) generateVisuals(m);
  }
  const missing = store.project.media.filter((m) => m._missing);
  if (missing.length) toast(`${missing.length} media file(s) are offline (moved or deleted).`, 4000);
  renderPool();
}
