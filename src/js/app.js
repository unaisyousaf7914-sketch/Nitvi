// Nitvi renderer entry point.
import { store, newProject, defaultGrade } from './store.js';
import { engine } from './engine.js';
import { $, $$, el, toast, timecode, modal, isTyping, promptText, mediaUrl, contextMenu } from './util.js';
import { PARTICLE_PRESETS } from './particles.js';
import { initPool, renderPool, importFiles, checkMissing, renderMeta, generateEditProxies } from './media.js';
import { initTimeline, render as renderTimeline, setZoom, zoomFit, makeCompound } from './timeline.js';
import { initInspector } from './inspector.js';
import { initColor, renderColor } from './color.js';
import { initMixer } from './mixer.js';
import { initDeliver, isRendering } from './deliver.js';
import { ICON, applyIcons } from './icons.js';
import { showHome, hideHome, homeOpen, addRecent } from './home.js';
import { openGuide, closeGuide, guideOpen } from './guide.js';
import { initFx } from './fx.js';
import { drawTrack, drawPlane } from './tracker.js';
import { drawMaskOverlay, maskEditing } from './masks.js';
import { initFusion } from './fusion.js';
import { init3D } from './page3d.js';
import { openLab, closeLab, labOpen } from './lab.js';
import { openAssets } from './assets.js';
window.__openAssets = (kind, cb) => openAssets(kind, cb);
import { openProjectMaker } from './projectmaker.js';
window.__openProjectMaker = () => openProjectMaker();
import { subtitleMenu, addSubtitleAtPlayhead, importSubs, exportSubs } from './subtitles.js';
import { openCourse, closeCourse, courseOpen } from './course.js';
import { initEasy } from './easy.js';
import { switchAngle, isMulticam, drawGridLabels } from './multicam.js';

function updateMulticamButton() {
  const b = $('#btnMulticam');
  const on = isMulticam();
  b.style.display = on ? '' : 'none';
  if (!on) engine.multicamView = false;
  b.classList.toggle('active', !!engine.multicamView);
  engine.needsRender = true;
}
import { currentUser, avatarEl, showProfilePicker, onUserChange, setUser } from './users.js';

function renderUserChip() {
  const chip = document.getElementById('userChip');
  const u = currentUser();
  chip.innerHTML = '';
  chip.append(avatarEl(u), el('span', {}, u.name));
}

async function switchUser() {
  if (projectOpen && store.ui.dirty && !(await api.confirm('Switch user?', 'Your project has unsaved changes. Save first if you want to keep them.'))) return;
  showProfilePicker(() => { projectOpen = false; goHome(); });
}

let projectOpen = false;

const api = window.nitvi;
window.__defaultGrade = defaultGrade();

// ---------- viewer ----------
const viewer = $('#viewer');
const guides = $('#guides');
const stage = $('#viewerStage');
const wrap = $('#viewerWrap');
let showGuides = false;
let sourceVideo = null;

function layoutViewer() {
  const s = store.project.settings;
  const r = wrap.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const zoom = $('#viewerZoom').value;
  let w, h;
  if (zoom === 'fit') {
    const k = Math.min((r.width - 16) / s.width, (r.height - 16) / s.height);
    w = s.width * k; h = s.height * k;
  } else {
    const k = +zoom / (devicePixelRatio || 1);
    w = s.width * k; h = s.height * k;
  }
  stage.style.width = Math.round(w) + 'px';
  stage.style.height = Math.round(h) + 'px';
  const dpr = devicePixelRatio || 1;
  const q = store.ui.previewScale || 1;
  const pw = Math.max(64, Math.round(Math.min(s.width, Math.round(w * dpr)) * q)), ph = Math.round(pw * (s.height / s.width));
  engine.setPreviewSize(pw, ph);
  guides.width = Math.round(w * dpr); guides.height = Math.round(h * dpr);
  drawGuides();
}

function drawGuides() {
  const ctx = guides.getContext('2d');
  ctx.clearRect(0, 0, guides.width, guides.height);
  if (!showGuides) return;
  const W = guides.width, H = guides.height;
  ctx.strokeStyle = 'rgba(255,255,255,.45)';
  ctx.setLineDash([6, 6]);
  ctx.strokeRect(W * 0.05, H * 0.05, W * 0.9, H * 0.9);
  ctx.strokeRect(W * 0.1, H * 0.1, W * 0.8, H * 0.8);
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(W / 2 - 12, H / 2); ctx.lineTo(W / 2 + 12, H / 2);
  ctx.moveTo(W / 2, H / 2 - 12); ctx.lineTo(W / 2, H / 2 + 12);
  for (const f of [1 / 3, 2 / 3]) { ctx.moveTo(W * f, 0); ctx.lineTo(W * f, H); ctx.moveTo(0, H * f); ctx.lineTo(W, H * f); }
  ctx.strokeStyle = 'rgba(255,255,255,.2)';
  ctx.stroke();
}

// ---------- on-viewer transform box (move / scale / rotate the selected clip) ----------
function transformTarget() {
  const c = store.primaryClip(['video', 'image', 'title', 'solid', 'compound']);
  if (!c || store.ui.page === 'deliver' || store.ui.page === 'media') return null;
  const t = store.ui.playhead;
  if (t < c.start || t >= c.start + c.duration) return null;
  return c;
}

function clipBox(c) {
  const s = store.project.settings, W = s.width, H = s.height, t = store.ui.playhead;
  let sw = W, sh = H;
  const m = store.media(c.mediaId);
  if (m && m.width) { sw = m.width; sh = m.height; }
  if (c.kind === 'image') { const img = engine.images.get(c.mediaId); if (img && img.naturalWidth) { sw = img.naturalWidth; sh = img.naturalHeight; } }
  const scale = store.propAt(c, 'scale', t), rot = (store.propAt(c, 'rotation', t) * Math.PI) / 180;
  const fit = Math.min(W / sw, H / sh);
  const w = sw * fit * scale, h = sh * fit * scale;
  const cx = W / 2 + store.propAt(c, 'x', t), cy = H / 2 + store.propAt(c, 'y', t);
  const P = (x, y) => [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)];
  return { cx, cy, rot, corners: [P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2)], rotHandle: P(0, -h / 2 - 40 * (W / Math.max(1, stage.clientWidth))) };
}

function drawOverlay() {
  drawGuides();
  if (engine.multicamView && isMulticam()) { drawGridLabels(guides.getContext('2d'), guides.width, guides.height); return; }
  const sel = store.primaryClip(['video']);
  if (sel && sel.trackData && store.ui.page !== 'deliver') drawTrack(guides.getContext('2d'), guides.width / store.project.settings.width, sel);
  if (sel && sel.planeData && store.ui.page !== 'deliver') drawPlane(guides.getContext('2d'), guides.width / store.project.settings.width, sel);
  if (store.ui.page === 'edit' || store.ui.page === 'fusion') drawMaskOverlay(guides.getContext('2d'), guides.width / store.project.settings.width);
  if (maskEditing()) return; // no transform box while drawing or editing a mask
  const c = transformTarget();
  if (!c) return;
  const ctx = guides.getContext('2d');
  const k = guides.width / store.project.settings.width;
  const b = clipBox(c);
  const pts = b.corners.map(([x, y]) => [x * k, y * k]);
  ctx.save();
  ctx.lineWidth = 1.5 * (devicePixelRatio || 1);
  ctx.strokeStyle = '#ff3d6b';
  ctx.setLineDash([6, 4]);
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.stroke();
  ctx.setLineDash([]);
  const topMid = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2];
  const rh = [b.rotHandle[0] * k, b.rotHandle[1] * k];
  ctx.beginPath(); ctx.moveTo(...topMid); ctx.lineTo(...rh); ctx.stroke();
  const hs = 5 * (devicePixelRatio || 1);
  ctx.fillStyle = '#fff';
  for (const [x, y] of pts) { ctx.fillRect(x - hs, y - hs, hs * 2, hs * 2); ctx.strokeRect(x - hs, y - hs, hs * 2, hs * 2); }
  ctx.beginPath(); ctx.arc(rh[0], rh[1], hs * 1.2, 0, Math.PI * 2); ctx.fillStyle = '#ffd27a'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(b.cx * k, b.cy * k, hs * 0.8, 0, Math.PI * 2); ctx.strokeStyle = '#ffd27a'; ctx.stroke();
  ctx.restore();
}

function initViewerDrag() {
  const toProject = (e) => {
    const r = viewer.getBoundingClientRect();
    const s = store.project.settings;
    return [((e.clientX - r.left) / r.width) * s.width, ((e.clientY - r.top) / r.height) * s.height];
  };
  viewer.addEventListener('mousemove', (e) => {
    const c = transformTarget();
    if (!c) { viewer.style.cursor = ''; return; }
    const b = clipBox(c), p = toProject(e);
    const tol = 14 * (store.project.settings.width / stage.clientWidth);
    const near = (q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < tol;
    viewer.style.cursor = near(b.rotHandle) ? 'grab' : b.corners.some(near) ? 'nwse-resize' : 'move';
  });
  viewer.addEventListener('mousedown', (e) => {
    const c = transformTarget();
    if (!c || e.button !== 0) return;
    const s = store.project.settings;
    const tol = 14 * (s.width / stage.clientWidth);
    const b = clipBox(c), p0 = toProject(e);
    const near = (q) => Math.hypot(q[0] - p0[0], q[1] - p0[1]) < tol;
    const t = store.ui.playhead;
    const x0 = store.propAt(c, 'x', t), y0 = store.propAt(c, 'y', t), sc0 = store.propAt(c, 'scale', t), r0 = store.propAt(c, 'rotation', t);
    const mode = near(b.rotHandle) ? 'rotate' : b.corners.some(near) ? 'scale' : 'move';
    const d0 = Math.hypot(p0[0] - b.cx, p0[1] - b.cy) || 1;
    const a0 = Math.atan2(p0[1] - b.cy, p0[0] - b.cx);
    const mv = (ev) => {
      const p = toProject(ev);
      if (mode === 'move') {
        let nx = Math.round(x0 + p[0] - p0[0]), ny = Math.round(y0 + p[1] - p0[1]);
        if (!ev.altKey) { if (Math.abs(nx) < 12) nx = 0; if (Math.abs(ny) < 12) ny = 0; } // snap to center
        store.setProp(c, 'x', nx); store.setProp(c, 'y', ny);
      } else if (mode === 'scale') {
        const d = Math.hypot(p[0] - b.cx, p[1] - b.cy);
        let ns = Math.max(0.02, sc0 * (d / d0));
        if (!ev.altKey && Math.abs(ns - 1) < 0.03) ns = 1;
        store.setProp(c, 'scale', +ns.toFixed(4));
      } else {
        let a = r0 + ((Math.atan2(p[1] - b.cy, p[0] - b.cx) - a0) * 180) / Math.PI;
        if (ev.shiftKey) a = Math.round(a / 15) * 15;
        store.setProp(c, 'rotation', +a.toFixed(2));
      }
      engine.needsRender = true;
    };
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); store.commit('viewer ' + mode); };
    window.addEventListener('mousemove', mv);
    window.addEventListener('mouseup', up);
  });
  engine.on('rendered', drawOverlay);
  store.on('selection', drawOverlay);
  viewer.addEventListener('wheel', (e) => {
    const c = store.primaryClip(['video', 'image', 'title', 'solid']);
    if (!c || !e.altKey) return;
    e.preventDefault();
    const z = store.propAt(c, 'scale', store.ui.playhead) * (e.deltaY < 0 ? 1.05 : 1 / 1.05);
    store.setProp(c, 'scale', Math.max(0.05, Math.min(10, z)));
    engine.needsRender = true;
    clearTimeout(viewer._wt);
    viewer._wt = setTimeout(() => store.commit('viewer zoom'), 300);
  }, { passive: false });
}

// Media page: preview the selected source clip
function showSource(m) {
  if (store.ui.page !== 'media' || !m || m.type === 'image' && false) { hideSource(); return; }
  if (!sourceVideo) {
    sourceVideo = el('video', { controls: true, style: { position: 'absolute', inset: '0', width: '100%', height: '100%', background: '#000', zIndex: 3 } });
    wrap.appendChild(sourceVideo);
  }
  if (m.type === 'image') {
    sourceVideo.removeAttribute('src');
    sourceVideo.poster = mediaUrl(m.playPath);
  } else {
    sourceVideo.poster = '';
    sourceVideo.src = mediaUrl(m.playPath);
  }
  sourceVideo.style.display = 'block';
  $('#viewerTitle').textContent = 'Source — ' + m.name;
}

function hideSource() {
  if (sourceVideo) { sourceVideo.pause(); sourceVideo.style.display = 'none'; }
  $('#viewerTitle').textContent = 'Timeline Viewer';
}

// ---------- pages ----------
function setPage(p) {
  if (isRendering() && p !== 'deliver') { toast('Please wait for the render to finish'); return; }
  if (document.body.classList.contains('easy') && ['fusion', '3d', 'color', 'audio'].includes(p)) { toast('That page is part of Pro mode. Switch with the Pro/Easy button at the top.'); return; }
  store.ui.page = p;
  const keep = ['easy', 'at-home'].filter((k) => document.body.classList.contains(k));
  document.body.className = ['page-' + p, store.ui.tool === 'blade' ? 'tool-blade' : '', ...keep].filter(Boolean).join(' ');
  $$('#pagebar button').forEach((b) => b.classList.toggle('active', b.dataset.page === p));
  if (p === 'media') { const m = store.media(store.ui.selectedMedia); if (m) showSource(m); } else hideSource();
  store.emit('page', p);
  requestAnimationFrame(() => { layoutViewer(); renderTimeline(); engine.needsRender = true; });
}
window.__setPage = setPage;

// ---------- transport ----------
function updateTC() {
  $('#tcCurrent').textContent = timecode(store.ui.playhead, store.fps);
  $('#tcDuration').textContent = timecode(store.duration(), store.fps);
}

function stepFrames(n) {
  engine.pause();
  engine.seek(Math.max(0, Math.round(store.ui.playhead * store.fps + n) / store.fps));
}

function editPoints() {
  const pts = new Set([0]);
  for (const c of store.project.clips) { pts.add(+c.start.toFixed(5)); pts.add(+(c.start + c.duration).toFixed(5)); }
  return [...pts].sort((a, b) => a - b);
}

function jumpEdit(dir) {
  const t = store.ui.playhead, pts = editPoints();
  const target = dir > 0 ? pts.find((p) => p > t + 1e-4) : [...pts].reverse().find((p) => p < t - 1e-4);
  if (target != null) { engine.pause(); engine.seek(target); }
}

// ---------- project files ----------
function setTitle() {
  $('#projectName').textContent = store.project.name + (store.ui.dirty ? ' •' : '');
  const s = store.project.settings;
  $('#projectInfo').textContent = `${s.width}×${s.height} · ${s.fps} fps`;
  document.title = `${store.project.name} — Nitvi`;
}

function projectThumb() {
  try {
    const c = document.createElement('canvas');
    const s = store.project.settings;
    c.width = 320; c.height = Math.round(320 * s.height / s.width);
    engine.renderAt(store.ui.playhead);
    c.getContext('2d').drawImage(viewer, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7);
  } catch (e) { return null; }
}

async function saveProject(as = false, quiet = false) {
  if (store.project.clips.length) store.project.thumb = projectThumb();
  const path = await api.saveProject(store.serialize(), as ? null : store.ui.filePath);
  if (!path) return false;
  store.ui.filePath = path;
  store.ui.dirty = false;
  if (store.project.name === 'Untitled Project') {
    store.project.name = path.split(/[\\/]/).pop().replace(/\.nitvi$/i, '');
  }
  addRecent({ path, name: store.project.name });
  setTitle();
  if (!quiet) toast('Project saved');
  return true;
}

// ---------- home screen actions ----------
function loadProjectData(json, path) {
  const proj = JSON.parse(json);
  engine.pause();
  store.load(proj, path);
  projectOpen = true;
  if (path) addRecent({ path, name: store.project.name });
  hideHome();
  closeGuide();
  afterLoad();
  setPage('edit');
}

async function openPath(p) {
  if (projectOpen && !(await confirmDiscard())) return;
  const r = await api.openProjectPath(p);
  if (!r) { toast('That project file could not be found'); return; }
  try { loadProjectData(r.json, r.path); toast('Opened ' + store.project.name); } catch (e) { toast('Could not open project: ' + e.message); }
}

async function createProject({ name, width, height, fps }) {
  if (projectOpen && !(await confirmDiscard())) return;
  const p = newProject();
  p.name = name;
  p.owner = currentUser().id;
  Object.assign(p.settings, { width, height, fps });
  const path = await api.uniqueProjectPath(name);
  engine.pause();
  store.load(p, path);
  store.project.name = path.split(/[\\/]/).pop().replace(/\.nitvi$/i, '');
  projectOpen = true;
  await saveProject(false, true);
  hideHome();
  afterLoad();
  setPage('edit');
  toast(`Created "${store.project.name}". Import some media to begin.`, 3500);
}

const homeHandlers = {
  create: createProject,
  openPath,
  open: () => openProject(),
  canResume: () => projectOpen,
  resume: () => hideHome()
};

window.__openPictureLab = () => openLab('picture');
window.__openLab = (m) => openLab(m);
window.__nitviCreate = (o) => createProject(o);
window.__nitviImport = (paths) => importFiles(paths);
window.__nitviProjectOpen = () => projectOpen && !homeOpen();
window.__nitviMediaPath = (id) => { const m = store.media(id); return m && m.type === 'image' ? m.path : null; };
window.__open3DLab = async () => {
  if (!projectOpen) await createProject({ name: '3D Scene', width: 1920, height: 1080, fps: 30 });
  if (!projectOpen) return;
  hideHome();
  setPage('3d');
  if (!store.project.clips.some((c) => c.kind === 'scene3d')) {
    const c = store.addGenerated('scene3d', store.ui.playhead, { duration: 6 });
    store.ui.selection = new Set([c.id]); store.commit('new 3d scene'); store.emit('selection');
  }
};

function goHome() {
  engine.pause();
  showHome(homeHandlers);
}

async function confirmDiscard() {
  if (!store.ui.dirty) return true;
  return api.confirm('Discard unsaved changes?', 'Your current project has changes that are not saved.');
}

async function openProject() {
  if (projectOpen && !(await confirmDiscard())) return;
  const r = await api.openProject();
  if (!r) return;
  try {
    loadProjectData(r.json, r.path);
    toast('Opened ' + store.project.name);
  } catch (e) {
    toast('Could not open project: ' + e.message);
  }
}

async function newProjectCmd() {
  goHome();
  setTimeout(() => { const n = document.getElementById('homeName'); if (n) n.focus(); }, 100);
}

function afterLoad() {
  setTitle();
  renderPool();
  renderMeta();
  layoutViewer();
  checkMissing();
  engine.seek(0);
}

async function projectSettings() {
  const s = store.project.settings;
  const name = el('input', { type: 'text', value: store.project.name });
  const res = el('select', {}, [
    ['1280x720', 'HD 720p (1280×720)'], ['1920x1080', 'Full HD 1080p (1920×1080)'], ['2560x1440', 'QHD 1440p (2560×1440)'],
    ['15360x8640', '16K (15360×8640)'], ['7680x4320', '8K UHD (7680×4320)'], ['3840x2160', '4K UHD (3840×2160)'], ['4096x2160', 'DCI 4K (4096×2160)'], ['1080x1920', 'Vertical 9:16 (1080×1920)'],
    ['1080x1350', 'Portrait 4:5 (1080×1350)'], ['1080x1080', 'Square 1:1 (1080×1080)'], ['custom', 'Custom…']
  ].map(([v, t]) => el('option', { value: v }, t)));
  const key = `${s.width}x${s.height}`;
  res.value = [...res.options].some((o) => o.value === key) ? key : 'custom';
  const cw = el('input', { type: 'number', value: s.width, min: 16, max: 16384, style: { width: '90px' } });
  const ch = el('input', { type: 'number', value: s.height, min: 16, max: 16384, style: { width: '90px' } });
  const custom = el('div', { style: { display: res.value === 'custom' ? 'flex' : 'none', gap: '6px', alignItems: 'center' } }, cw, '×', ch);
  res.addEventListener('change', () => {
    custom.style.display = res.value === 'custom' ? 'flex' : 'none';
    if (res.value !== 'custom') { const [w, h] = res.value.split('x'); cw.value = w; ch.value = h; }
  });
  const fps = el('select', {}, [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60].map((f) => el('option', { value: f }, f + ' fps')));
  fps.value = String(s.fps);
  if (fps.value !== String(s.fps)) fps.appendChild(el('option', { value: s.fps, selected: true }, s.fps + ' fps'));
  const bg = el('input', { type: 'color', value: s.background });
  const body = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
    el('div', { class: 'row' }, el('label', {}, 'Project name'), name),
    el('div', { class: 'row' }, el('label', {}, 'Resolution'), res),
    el('div', { class: 'row' }, el('label', {}, ''), custom),
    el('div', { class: 'row' }, el('label', {}, 'Frame rate'), fps),
    el('div', { class: 'row' }, el('label', {}, 'Background'), bg));
  body.addEventListener('keydown', (e) => e.stopPropagation());
  const ok = await modal('Project Settings', body, [{ label: 'Cancel', value: false }, { label: 'Apply', primary: true, value: true }]);
  if (!ok) return;
  store.project.name = name.value || store.project.name;
  s.width = Math.max(16, Math.round(+cw.value / 2) * 2);
  s.height = Math.max(16, Math.round(+ch.value / 2) * 2);
  s.fps = +fps.value;
  s.background = bg.value;
  store.commit('settings');
  setTitle();
  layoutViewer();
}

function shortcuts() {
  const rows = [
    ['Space', 'Play / pause'], ['J / K / L', 'Shuttle reverse / stop / forward (press again for faster)'], ['← / →', 'Previous / next frame (Shift = 1 second)'],
    ['↑ / ↓', 'Previous / next edit point'], ['Home / End', 'Go to start / end'], ['I / O', 'Mark in / out'], ['Alt+X', 'Clear in / out'],
    ['A', 'Selection tool'], ['B', 'Blade tool'], ['Ctrl+B', 'Split at playhead'], ['Delete', 'Delete selected clips'],
    ['Shift+Delete', 'Ripple delete'], ['Ctrl+C / Ctrl+V', 'Copy / paste clips at playhead'], ['Ctrl+L', 'Link / unlink clips'],
    ['D', 'Enable / disable clip'], ['M', 'Add marker'], ['N', 'Toggle snapping'], ['+ / -', 'Zoom timeline'], ['Shift+Z', 'Zoom to fit'],
    ['Ctrl+A', 'Select all'], ['Esc', 'Deselect'], ['Ctrl+T', 'Add title'], ['Ctrl+Z / Ctrl+Shift+Z', 'Undo / redo'],
    ['Ctrl+S', 'Save project'], ['Ctrl+I', 'Import media'], ['Ctrl+E', 'Go to Deliver'], ['Shift+1 … 6', 'Media / Edit / Fusion / Color / Audio / Deliver page'],
    ['Alt + scroll on viewer', 'Zoom the selected clip'], ['Drag in viewer', 'Move the selected clip'], ['Alt + click clip', 'Select without linked clip']
  ];
  modal('Keyboard Shortcuts', el('table', {}, rows.map(([k, v]) => el('tr', {}, el('td', {}, k), el('td', {}, v)))));
}

// ---------- commands ----------
const cmds = {
  new: newProjectCmd,
  open: openProject,
  save: () => saveProject(false),
  saveAs: () => saveProject(true),
  import: async () => { if (projectOpen) importFiles(await api.importDialog()); },
  importFolder: async () => { if (projectOpen) importFiles(await api.importFolderDialog()); },
  home: () => goHome(),
  guide: () => openGuide(),
  settings: projectSettings,
  deliver: () => setPage('deliver'),
  undo: () => { if (isTyping()) document.execCommand('undo'); else if (store.undo()) { engine.needsRender = true; toast('Undo'); } },
  redo: () => { if (isTyping()) document.execCommand('redo'); else if (store.redo()) { engine.needsRender = true; toast('Redo'); } },
  copy: () => { if (isTyping()) return document.execCommand('copy'); const n = store.copySelection(); if (n) toast(`Copied ${n} clip(s)`); },
  cut: () => { if (isTyping()) return document.execCommand('cut'); if (store.copySelection()) { store.deleteClips(store.ui.selection); store.commit('cut'); } },
  paste: () => {
    if (isTyping()) return document.execCommand('paste');
    const m = store.paste(store.ui.playhead);
    if (m.length) { store.ui.selection = new Set(m.map((c) => c.id)); store.commit('paste'); }
  },
  selectAll: () => {
    if (isTyping()) return document.execCommand('selectAll');
    store.ui.selection = new Set(store.project.clips.map((c) => c.id)); store.emit('selection'); renderTimeline();
  },
  split: () => { if (store.splitAt(store.ui.playhead)) store.commit('split'); },
  rippleDelete: () => { store.deleteClips(store.ui.selection, true); store.commit('ripple delete'); },
  toggleLink: () => { const r = store.toggleLink(store.ui.selection); if (r) { toast(r === 'linked' ? 'Clips linked' : 'Clips unlinked'); store.commit('link'); } },
  addVideoTrack: () => { store.addTrack('video'); store.commit('add track'); },
  addAudioTrack: () => { store.addTrack('audio'); store.commit('add track'); },
  addTitle: () => { const c = store.addGenerated('title', store.ui.playhead); store.ui.selection = new Set([c.id]); store.commit('title'); store.emit('selection'); },
  addSolid: () => { const c = store.addGenerated('solid', store.ui.playhead); store.ui.selection = new Set([c.id]); store.commit('solid'); store.emit('selection'); },
  addAdjustment: () => { const c = store.addGenerated('adjustment', store.ui.playhead); store.ui.selection = new Set([c.id]); store.commit('adjustment'); store.emit('selection'); },
  marker: () => { store.addMarker(Math.round(store.ui.playhead * store.fps) / store.fps); store.commit('marker'); },
  shortcuts,
  'page:media': () => setPage('media'),
  'page:edit': () => setPage('edit'),
  'page:fusion': () => setPage('fusion'),
  'page:3d': () => setPage('3d'),
  pictureLab: () => openLab('picture'),
  designLab: () => openLab('design'),
  animLab: () => openLab('anim'),
  cartoonLab: () => openLab('cartoon'),
  projectMaker: () => window.__openProjectMaker && window.__openProjectMaker(),
  lab3d: () => window.__open3DLab(),
  addSubtitle: addSubtitleAtPlayhead,
  importSubs: () => importSubs(),
  exportSubs: () => exportSubs(),
  'page:color': () => setPage('color'),
  'page:audio': () => setPage('audio'),
  'page:deliver': () => setPage('deliver')
};
// commands that need an open project
const NEEDS_PROJECT = new Set(['save', 'saveAs', 'settings', 'deliver', 'undo', 'redo', 'split', 'rippleDelete', 'toggleLink', 'addVideoTrack',
  'addAudioTrack', 'addTitle', 'addSolid', 'addAdjustment', 'marker', 'copy', 'cut', 'paste', 'selectAll', 'page:media', 'page:edit',
  'page:color', 'page:audio', 'page:deliver', 'page:fusion', 'addSubtitle', 'importSubs', 'exportSubs']);
const run = (c) => {
  if (!cmds[c]) return;
  if ((homeOpen() || !projectOpen) && NEEDS_PROJECT.has(c)) {
    if (['copy', 'cut', 'paste', 'selectAll', 'undo', 'redo'].includes(c) && isTyping()) document.execCommand(c === 'selectAll' ? 'selectAll' : c);
    return;
  }
  cmds[c]();
};

function setTool(t) {
  store.ui.tool = t;
  $('#toolSelect').classList.toggle('active', t === 'select');
  $('#toolBlade').classList.toggle('active', t === 'blade');
  $('#toolTrim').classList.toggle('active', t === 'trim');
  document.body.classList.toggle('tool-blade', t === 'blade');
  document.body.classList.toggle('tool-trim', t === 'trim');
  if (t === 'trim') toast('Trim tool: edge between clips = roll · middle = slip · name bar = slide');
}

function onKey(e) {
  if (labOpen()) return;
  if (e.key === 'F1') { e.preventDefault(); guideOpen() ? closeGuide() : openGuide(); return; }
  if (e.key === 'F2') { e.preventDefault(); courseOpen() ? closeCourse() : openCourse(null, { setPage }); return; }
  if (guideOpen()) { if (e.key === 'Escape') closeGuide(); return; }
  if (courseOpen()) { if (e.key === 'Escape') closeCourse(); return; }
  if (homeOpen()) return;
  if (isTyping() || document.querySelector('.modal-back')) return;
  const ctrl = e.ctrlKey || e.metaKey;
  const k = e.key;
  if (e.shiftKey && !ctrl && /^Digit[1-6]$/.test(e.code)) {
    setPage(['media', 'edit', 'fusion', 'color', 'audio', 'deliver'][+e.code.slice(5) - 1]);
    e.preventDefault();
    return;
  }
  // multicam: 1-4 cuts to that angle at the playhead (works while playing)
  if (!ctrl && !e.shiftKey && !e.altKey && /^[1-9]$/.test(k) && isMulticam()) {
    if (switchAngle(+k - 1, store.ui.playhead)) { renderTimeline(); toast(`Cam ${k}`, 600); }
    return;
  }
  if (ctrl) {
    const lower = k.toLowerCase();
    // Ctrl+C/X/V/A/Z/B/... arrive through the app menu accelerators
    if (lower === 'y') { run('redo'); e.preventDefault(); }    return;
  }
  switch (k) {
    case ' ': e.preventDefault(); engine.toggle(); break;
    case 'j': case 'J': engine.shuttle(-1); break;
    case 'k': case 'K': engine.shuttle(0); break;
    case 'l': case 'L': engine.shuttle(1); break;
    case 'ArrowLeft': e.preventDefault(); stepFrames(e.shiftKey ? -Math.round(store.fps) : -1); break;
    case 'ArrowRight': e.preventDefault(); stepFrames(e.shiftKey ? Math.round(store.fps) : 1); break;
    case 'ArrowUp': e.preventDefault(); jumpEdit(-1); break;
    case 'ArrowDown': e.preventDefault(); jumpEdit(1); break;
    case 'Home': engine.pause(); engine.seek(0); break;
    case 'End': engine.pause(); engine.seek(store.duration()); break;
    case 'a': case 'A': setTool('select'); break;
    case 'b': case 'B': setTool('blade'); break;
    case 'Delete': case 'Backspace':
      if (store.ui.selection.size) { store.deleteClips(store.ui.selection, e.shiftKey); store.commit(e.shiftKey ? 'ripple delete' : 'delete'); }
      break;
    case 'Escape': store.ui.selection.clear(); store.emit('selection'); renderTimeline(); break;
    case 'm': case 'M': run('marker'); break;
    case 'T': if (e.shiftKey) run('addSubtitle'); break;
    case 't': if (!document.body.classList.contains('easy')) setTool('trim'); break;
    case 'c': case 'C': if (e.altKey) { e.preventDefault(); makeCompound(); } break;
    case 'n': case 'N': toggleSnap(); break;
    case 'd': case 'D': if (store.ui.selection.size) { store.selectedClips().forEach((c) => (c.enabled = c.enabled === false)); store.commit('enable'); engine.needsRender = true; } break;
    case 'i': case 'I': store.project.inPoint = store.ui.playhead; store.commit('in'); break;
    case 'o': case 'O': store.project.outPoint = store.ui.playhead; store.commit('out'); break;
    case 'x': case 'X': if (e.altKey) { store.project.inPoint = store.project.outPoint = null; store.commit('clear in/out'); } break;
    case '+': case '=': setZoom(store.ui.pps * 1.25); break;
    case '-': case '_': setZoom(store.ui.pps / 1.25); break;
    case 'Z': if (e.shiftKey) zoomFit(); break;
    default: return;
  }
}

function toggleSnap() {
  store.ui.snap = !store.ui.snap;
  $('#btnSnap').classList.toggle('active', store.ui.snap);
  toast('Snapping ' + (store.ui.snap ? 'on' : 'off'));
}

// ---------- boot ----------
function bind(id, fn) { $(id).addEventListener('click', fn); }

// Material-style ripple on every button click
function initRipples() {
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button, .proj-card, .media-item, .fx-card, .strip-item');
    if (!b || b.disabled) return;
    const r = b.getBoundingClientRect();
    const d = Math.max(r.width, r.height) * 2;
    const s = document.createElement('span');
    s.className = 'ripple';
    s.style.width = s.style.height = d + 'px';
    s.style.left = e.clientX - r.left - d / 2 + 'px';
    s.style.top = e.clientY - r.top - d / 2 + 'px';
    if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
    b.classList.add('has-ripple');
    b.appendChild(s);
    setTimeout(() => s.remove(), 600);
  });
}

function hideSplash() {
  const s = document.getElementById('splash');
  if (!s) return;
  s.classList.add('out');
  setTimeout(() => s.remove(), 600);
}

function boot() {
  applyIcons();
  initRipples();
  setTimeout(hideSplash, api.test ? 200 : 1400);
  try {
    engine.init(viewer);
  } catch (e) {
    document.body.innerHTML = `<div style="padding:40px;font-size:15px">Nitvi needs WebGL2 graphics support.<br><br>${e.message}</div>`;
    return;
  }
  initPool();
  initTimeline();
  initInspector();
  initColor();
  initMixer();
  initDeliver();
  initViewerDrag();
  initFx();
  initFusion();
  init3D();
  window.__nitviImport = importFiles;
  window.__nitviPage = () => store.ui.page;
  window.__openCourse = (id) => openCourse(id, { setPage });
  initEasy({ setPage });
  $('#btnMulticam').addEventListener('click', () => { engine.multicamView = !engine.multicamView; updateMulticamButton(); });
  store.on('change', updateMulticamButton);
  store.on('multicam', updateMulticamButton);
  bind('#btnCourse', () => openCourse(null, { setPage }));
  bind('#btnHome', goHome);
  bind('#btnGuide', () => openGuide());

  $$('#pagebar button').forEach((b) => b.addEventListener('click', () => setPage(b.dataset.page)));
  bind('#btnNew', () => run('new'));
  bind('#btnOpen', () => run('open'));
  bind('#btnSave', () => run('save'));
  bind('#btnCamera', async () => { const { captureFromCamera } = await import('./camera.js'); const p = await captureFromCamera(); if (p) importFiles([p]); });
  bind('#btnUndo', () => run('undo'));
  bind('#btnRedo', () => run('redo'));
  bind('#btnSettings', projectSettings);
  $('#projectName').addEventListener('click', async () => {
    const n = await promptText('Project name', store.project.name);
    if (n) { store.project.name = n; store.commit('rename project'); setTitle(); }
  });
  bind('#btnPlay', () => engine.toggle());
  bind('#btnStart', () => { engine.pause(); engine.seek(0); });
  bind('#btnEnd', () => { engine.pause(); engine.seek(store.duration()); });
  bind('#btnPrevFrame', () => stepFrames(-1));
  bind('#btnNextFrame', () => stepFrames(1));
  bind('#btnLoop', (e) => { store.ui.loop = !store.ui.loop; e.currentTarget.classList.toggle('active', store.ui.loop); });
  bind('#btnSafe', (e) => { showGuides = !showGuides; e.currentTarget.classList.toggle('active', showGuides); drawGuides(); });
  $('#viewerZoom').addEventListener('change', layoutViewer);
  // playback quality + proxy mode (remembered on this computer)
  try { store.ui.previewScale = +localStorage.getItem('nitvi-preview-q') || 1; store.ui.proxyMode = localStorage.getItem('nitvi-proxy') === '1'; } catch (e) {}
  $('#previewQuality').value = String(store.ui.previewScale);
  $('#previewQuality').addEventListener('change', (e) => {
    store.ui.previewScale = +e.target.value;
    try { localStorage.setItem('nitvi-preview-q', e.target.value); } catch (er) {}
    layoutViewer();
  });
  const proxyBtn = $('#btnProxy');
  proxyBtn.classList.toggle('active', !!store.ui.proxyMode);
  proxyBtn.addEventListener('click', () => {
    store.ui.proxyMode = !store.ui.proxyMode;
    proxyBtn.classList.toggle('active', store.ui.proxyMode);
    try { localStorage.setItem('nitvi-proxy', store.ui.proxyMode ? '1' : '0'); } catch (er) {}
    engine.needsRender = true;
    if (store.ui.proxyMode) { toast('Proxy mode on: making small copies of large videos in the background'); generateEditProxies(); }
    else toast('Proxy mode off: playing original files');
  });
  store.on('media', () => { if (store.ui.proxyMode) setTimeout(generateEditProxies, 500); });
  bind('#toolSelect', () => setTool('select'));
  bind('#toolBlade', () => setTool('blade'));
  bind('#toolTrim', () => setTool('trim'));
  bind('#btnSplit', () => run('split'));
  bind('#btnDelete', () => { store.deleteClips(store.ui.selection); store.commit('delete'); });
  bind('#btnRipple', () => run('rippleDelete'));
  bind('#btnLink', () => run('toggleLink'));
  bind('#btnMarker', () => run('marker'));
  $('#btnSubs').addEventListener('click', (e) => { const r = e.currentTarget.getBoundingClientRect(); subtitleMenu(r.left, r.bottom + 4); });
  bind('#btnSnap', toggleSnap);
  bind('#btnRippleMode', (e) => { store.ui.ripple = !store.ui.ripple; e.currentTarget.classList.toggle('active', store.ui.ripple); toast('Ripple editing ' + (store.ui.ripple ? 'on' : 'off')); });
  bind('#btnAddV', () => run('addVideoTrack'));
  bind('#btnAddA', () => run('addAudioTrack'));
  bind('#btnAddTitle', () => run('addTitle'));
  bind('#btnAddSolid', () => run('addSolid'));
  bind('#btnAddAdj', () => run('addAdjustment'));
  $('#btnAddParticles').addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    contextMenu(r.left, r.top - 8 - 26 * Object.keys(PARTICLE_PRESETS).length, Object.entries(PARTICLE_PRESETS).map(([k, p]) => ({ label: p.label, action: () => {
      const c = store.addGenerated('particles', store.ui.playhead, { ptype: k, name: 'Particles (' + p.label + ')' });
      store.ui.selection = new Set([c.id]); store.commit('particles'); store.emit('selection'); engine.needsRender = true;
    } })));
  });

  engine.on('play', (p) => { $('#btnPlay').innerHTML = p ? ICON.pause : ICON.play; });
  let lastTc = 0;
  engine.on('time', () => { const n = performance.now(); if (n - lastTc > 33 || !engine.playing) { lastTc = n; updateTC(); } });
  store.on('change', () => { updateTC(); setTitle(); engine.needsRender = true; });
  store.on('settings', () => { layoutViewer(); setTitle(); });
  store.on('mediaSelect', (m) => showSource(m));

  window.addEventListener('keydown', onKey);
  api.onMenu(run);
  api.onRequestClose(async () => {
    if (isRendering() && !(await api.confirm('A render is running.', 'Quit and cancel the render?'))) return;
    api.confirmClose(store.ui.dirty);
  });
  new ResizeObserver(layoutViewer).observe(wrap);

  // autosave / crash recovery
  setInterval(() => {
    if (projectOpen && store.ui.dirty && store.project.clips.length) {
      try { localStorage.setItem('nitvi-autosave', JSON.stringify({ t: Date.now(), path: store.ui.filePath, project: JSON.parse(store.serialize()) })); } catch (e) {}
    }
  }, 30000);
  window.addEventListener('beforeunload', () => {
    if (!store.ui.dirty) try { localStorage.removeItem('nitvi-autosave'); } catch (e) {}
  });

  setTitle();
  updateTC();
  layoutViewer();
  setPage('edit');
  renderUserChip();
  onUserChange(renderUserChip);
  document.getElementById('userChip').addEventListener('click', switchUser);
  if (api.test) { setUser('unais'); showHome(homeHandlers).then(recover); }
  else setTimeout(() => showProfilePicker(() => showHome(homeHandlers).then(recover)), 1300);
}

async function recover() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem('nitvi-autosave') || 'null'); } catch (e) { saved = null; }
  if (!saved || !saved.project) return;
  const when = new Date(saved.t).toLocaleString();
  const ok = await modal('Recover project?', el('div', {}, `Nitvi found an unsaved project "${saved.project.name}" from ${when}. Do you want to restore it?`),
    [{ label: 'Discard', value: false }, { label: 'Restore', primary: true, value: true }]);
  try { localStorage.removeItem('nitvi-autosave'); } catch (e) {}
  if (!ok) return;
  store.load(saved.project, saved.path);
  store.ui.dirty = true;
  projectOpen = true;
  hideHome();
  afterLoad();
  setPage('edit');
}

boot();
if (api.test) import('./deliver.js').then((d) => { window.__nitvi = { store, engine, importFiles, setPage, startRender: d.startRender, run, createProject, goHome, openGuide, closeGuide, showProfilePicker }; });
