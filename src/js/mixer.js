// Audio page mixer: per-track faders, pan, mute/solo and live peak meters.
import { store } from './store.js';
import { engine } from './engine.js';
import { $, el, gainToDb } from './util.js';

let meters = [];
const peakHold = new Map();

function strip(name, target, key, trackId, isMaster) {
  const db = el('div', { class: 'db' });
  const fader = el('input', { type: 'range', class: 'fader', min: -60, max: 12, step: 0.1, value: target[key] || 0, title: 'Double-click for 0 dB' });
  const showDb = () => (db.textContent = (+fader.value <= -60 ? '-∞' : (+fader.value).toFixed(1)) + ' dB');
  fader.addEventListener('input', () => { target[key] = +fader.value; showDb(); });
  fader.addEventListener('change', () => store.commit('fader'));
  fader.addEventListener('dblclick', () => { fader.value = 0; target[key] = 0; showDb(); store.commit('fader'); });
  showDb();
  const meterL = el('div', { class: 'meter', style: { width: '12px' } }, el('div', { class: 'lvl' }));
  meters.push({ id: isMaster ? 'master' : trackId, el: meterL.firstChild, box: meterL });
  const children = [el('div', { class: 'name', title: name }, name), el('div', { class: 'fader-area' }, meterL, fader), db];
  if (!isMaster) {
    const pan = el('input', { type: 'range', class: 'pan', min: -1, max: 1, step: 0.01, value: target.pan || 0, title: 'Pan (double-click to center)' });
    pan.addEventListener('input', () => { target.pan = +pan.value; });
    pan.addEventListener('change', () => store.commit('pan'));
    pan.addEventListener('dblclick', () => { pan.value = 0; target.pan = 0; store.commit('pan'); });
    const m = el('button', { class: 'm' + (target.mute ? ' on' : '') }, 'M');
    const s = el('button', { class: 's' + (target.solo ? ' on' : '') }, 'S');
    m.addEventListener('click', () => { target.mute = !target.mute; m.classList.toggle('on', target.mute); store.commit('mute'); });
    s.addEventListener('click', () => { target.solo = !target.solo; s.classList.toggle('on', target.solo); store.commit('solo'); });
    children.push(el('div', { class: 'muted', style: { fontSize: '10px' } }, 'Pan'), pan, el('div', { class: 'btns' }, m, s));
  }
  return el('div', { class: 'strip' + (isMaster ? ' master' : '') }, children);
}

export function renderMixer() {
  const body = $('#mixerBody');
  body.innerHTML = '';
  meters = [];
  for (const t of store.audioTracks()) body.appendChild(strip(t.name, t, 'volume', t.id, false));
  body.appendChild(el('div', { style: { width: '12px', flex: 'none' } }));
  body.appendChild(strip('Master', store.project.master, 'volume', null, true));
}

function updateMeters() {
  requestAnimationFrame(updateMeters);
  if (store.ui.page !== 'audio' || !meters.length) return;
  const lv = engine.playing ? engine.levels() : {};
  for (const m of meters) {
    const peak = lv[m.id] || 0;
    const db = gainToDb(peak);
    const frac = Math.max(0, Math.min(1, (db + 60) / 66));
    const prev = peakHold.get(m.id) || 0;
    const v = Math.max(frac, prev - 0.015);
    peakHold.set(m.id, v);
    const h = m.box.clientHeight;
    m.el.style.setProperty('--mh', h + 'px');
    m.el.style.height = v * 100 + '%';
  }
}

export function initMixer() {
  store.on('change', (label) => { if (store.ui.page === 'audio' && !['fader', 'pan', 'mute', 'solo'].includes(label)) renderMixer(); });
  store.on('page', (p) => { if (p === 'audio') renderMixer(); });
  requestAnimationFrame(updateMeters);
}
