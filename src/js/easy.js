// Easy mode (hides advanced tools, adds one-click actions) and Quick Looks (one-click color styles).
import { store, defaultGrade } from './store.js';
import { engine } from './engine.js';
import { $, el, toast, contextMenu } from './util.js';
import { currentUser } from './users.js';

// ---------- Quick looks ----------
export const LOOKS = {
  Natural: {},
  Warm: { temperature: 28, saturation: 1.08, gain: [0.03, 0.01, -0.03] },
  Cool: { temperature: -25, tint: -4, saturation: 0.98 },
  Cinematic: { contrast: 1.12, saturation: 0.92, lift: [-0.03, 0.01, 0.04], gain: [0.04, 0.015, -0.03], liftM: -0.02, vignette: 0.28 },
  Vivid: { contrast: 1.1, saturation: 1.35, exposure: 0.05 },
  Moody: { exposure: -0.25, contrast: 1.18, saturation: 0.75, lift: [-0.02, 0, 0.03], vignette: 0.45 },
  Vintage: { contrast: 0.88, saturation: 0.8, temperature: 18, liftM: 0.05, gain: [0.02, 0.01, -0.04], vignette: 0.3 },
  'Black & White': { saturation: 0, contrast: 1.15 }
};

export function applyLook(clips, name) {
  const look = LOOKS[name];
  let n = 0;
  for (const c of clips) {
    if (!c.grade) continue;
    const g = defaultGrade();
    g.curves = c.grade.curves; g.lut = c.grade.lut; g.lutMix = c.grade.lutMix; // keep the user's own curves/LUT
    Object.assign(g, JSON.parse(JSON.stringify(look)));
    c.grade = g;
    n++;
  }
  if (n) { engine.needsRender = true; store.commit('quick look'); toast(`${name} look applied to ${n} clip${n > 1 ? 's' : ''}`); }
  else toast('Select a video clip (or use "All clips")');
}

export function looksSection(clip, section) {
  const grid = el('div', { class: 'look-grid' });
  for (const name of Object.keys(LOOKS)) grid.appendChild(el('button', { class: 'look-btn look-' + name.replace(/\W+/g, '').toLowerCase(), onclick: () => applyLook([clip], name) }, name));
  const all = el('button', { class: 'wide-btn', onclick: (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    contextMenu(r.left, r.bottom + 4, Object.keys(LOOKS).map((name) => ({ label: name, action: () => applyLook(store.project.clips.filter((c) => c.kind === 'video' || c.kind === 'image'), name) })));
  } }, 'Apply a look to ALL clips…');
  return section('Quick looks', [grid, all], true);
}

// ---------- Easy actions ----------
async function addMusic() {
  const files = await window.nitvi.importDialog();
  if (!files || !files.length) return;
  const before = store.project.media.length;
  await window.__nitviImport(files);
  const m = store.project.media.slice(before).find((x) => x.hasAudio);
  if (!m) { toast('That file has no sound'); return; }
  const tr = store.audioTracks()[1] || store.addTrack('audio');
  const placed = store.placeMedia(m, tr.id, 0);
  const end = Math.max(store.duration(), 1);
  for (const c of placed) {
    if (c.kind !== 'audio') continue;
    if (c.duration > end) c.duration = end; // music ends with the video
    c.props.volume = -16;
    c.props.fadeIn = Math.min(1, c.duration / 4);
    c.props.fadeOut = Math.min(3, c.duration / 3);
  }
  store.commit('add music');
  toast('Music added under your video, quieter and with fades');
}

function fadeAll() {
  const vids = store.project.clips.filter((c) => c.kind !== 'audio' && c.kind !== 'adjustment');
  if (!vids.length) return toast('Add some clips first');
  const first = vids.reduce((a, b) => (b.start < a.start ? b : a));
  const last = vids.reduce((a, b) => (b.start + b.duration > a.start + a.duration ? b : a));
  first.props.fadeIn = Math.min(1, first.duration / 3); first.props.transIn = 'fade';
  last.props.fadeOut = Math.min(1.5, last.duration / 3); last.props.transOut = 'fade';
  for (const c of store.project.clips) if (c.kind === 'audio' && c.start + c.duration >= last.start + last.duration - 0.05) c.props.fadeOut = Math.min(2, c.duration / 3);
  engine.needsRender = true;
  store.commit('fade in/out');
  toast('Faded in from black and out to black');
}

function smoothCuts() {
  // short cross-fades between neighbouring clips on V1 (dip style) for a softer edit
  const v1 = store.videoTracks()[0];
  const list = store.clipsOn(v1.id);
  let n = 0;
  for (let i = 1; i < list.length; i++) {
    if (Math.abs(list[i].start - (list[i - 1].start + list[i - 1].duration)) < 0.05) {
      list[i - 1].props.fadeOut = Math.min(0.25, list[i - 1].duration / 4); list[i - 1].props.transOut = 'dip';
      list[i].props.fadeIn = Math.min(0.25, list[i].duration / 4); list[i].props.transIn = 'dip';
      n++;
    }
  }
  engine.needsRender = true;
  store.commit('smooth cuts');
  toast(n ? `Softened ${n} cut${n > 1 ? 's' : ''}` : 'No back-to-back clips on V1');
}

// ---------- mode switch ----------
const key = () => 'nitvi-easy-' + currentUser().id;
export const isEasy = () => document.body.classList.contains('easy');

export function setEasy(on, hooks) {
  document.body.classList.toggle('easy', on);
  try { localStorage.setItem(key(), on ? '1' : '0'); } catch (e) {}
  $('#btnEasy').classList.toggle('active', on);
  $('#btnEasy').querySelector('span').textContent = on ? 'Easy mode' : 'Pro mode';
  if (on && ['fusion', 'color', 'audio'].includes(window.__nitviPage && window.__nitviPage())) hooks.setPage('edit');
  store.emit('selection'); // re-render the inspector for the new mode
}

export function initEasy(hooks) {
  const bar = $('#easyBar');
  const btn = (label, fn, title) => el('button', { class: 'easy-act', title, onclick: fn }, label);
  bar.append(
    btn('♫ Add music', addMusic, 'Choose a song: it goes under your video, quieter, with fades'),
    btn('◐ Quick look', (e) => { const r = e.currentTarget.getBoundingClientRect(); contextMenu(r.left, r.bottom + 4, Object.keys(LOOKS).map((n) => ({ label: n, action: () => applyLook(store.project.clips.filter((c) => c.kind === 'video' || c.kind === 'image'), n) }))); }, 'One-click color style for all clips'),
    btn('◑ Fade in & out', fadeAll, 'Fade from black at the start and to black at the end'),
    btn('≈ Soften cuts', smoothCuts, 'Add short dips between clips on V1'),
    btn('⇪ Export', () => hooks.setPage('deliver'), 'Go to the Deliver page'));
  $('#btnEasy').addEventListener('click', () => setEasy(!isEasy(), hooks));
  let on = false;
  try { on = localStorage.getItem(key()) === '1'; } catch (e) {}
  setEasy(on, hooks);
}
