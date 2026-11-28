// Small shared helpers
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

let _id = Date.now() % 100000;
export const uid = (p = 'id') => `${p}_${(++_id).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dbToGain = (db) => (db <= -60 ? 0 : Math.pow(10, db / 20));
export const gainToDb = (g) => (g <= 0.001 ? -60 : 20 * Math.log10(g));
export const deepClone = (o) => JSON.parse(JSON.stringify(o));

export function mediaUrl(path) {
  return 'media://local/' + encodeURIComponent(path);
}

export function timecode(t, fps) {
  fps = fps || 30;
  const rfps = Math.round(fps);
  const totalFrames = Math.round(Math.max(0, t) * fps);
  const f = totalFrames % rfps;
  const s = Math.floor(totalFrames / rfps);
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  const p = (n) => String(n).padStart(2, '0');
  return `${p(hh)}:${p(mm)}:${p(ss)}:${p(f)}`;
}

export function shortTime(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return m > 0 ? `${m}:${s.toFixed(1).padStart(4, '0')}` : `${s.toFixed(1)}s`;
}

export function snapToFrame(t, fps) {
  return Math.round(t * fps) / fps;
}

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// Simple event emitter
export class Emitter {
  constructor() { this._h = {}; }
  on(e, f) { (this._h[e] = this._h[e] || []).push(f); return () => this.off(e, f); }
  off(e, f) { this._h[e] = (this._h[e] || []).filter((x) => x !== f); }
  emit(e, ...a) { (this._h[e] || []).slice().forEach((f) => f(...a)); }
}

let toastTimer;
export function toast(msg, ms = 2200) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

export function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  return e;
}

export function modal(title, bodyEl, buttons = [{ label: 'Close', value: null }]) {
  return new Promise((resolve) => {
    const root = document.getElementById('modalRoot');
    const back = el('div', { class: 'modal-back' });
    const close = (v) => { back.remove(); resolve(v); };
    const foot = el('div', { class: 'mfoot' }, buttons.map((b) =>
      el('button', { class: b.primary ? 'primary' : '', onclick: () => close(typeof b.value === 'function' ? b.value() : b.value) }, b.label)));
    const box = el('div', { class: 'modal' }, el('h3', {}, title), el('div', { class: 'mbody' }, bodyEl), foot);
    back.appendChild(box);
    back.addEventListener('mousedown', (e) => { if (e.target === back) close(null); });
    back.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(null); e.stopPropagation(); });
    root.appendChild(back);
    const first = box.querySelector('input,select,textarea');
    if (first) first.focus();
  });
}

export function promptText(title, value = '') {
  const input = el('input', { type: 'text', value, style: { width: '100%' } });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); input.closest('.modal').querySelector('.mfoot button.primary').click(); }
  });
  return modal(title, input, [{ label: 'Cancel', value: null }, { label: 'OK', primary: true, value: () => input.value }]);
}

export function contextMenu(x, y, items) {
  const m = document.getElementById('ctxMenu');
  m.innerHTML = '';
  for (const it of items.filter(Boolean)) {
    if (it === '-') { m.appendChild(el('hr')); continue; }
    m.appendChild(el('div', { class: it.disabled ? 'disabled' : '', onclick: () => { hide(); it.action(); } },
      el('span', {}, it.label), it.key ? el('span', { class: 'k' }, it.key) : null));
  }
  m.style.display = 'block';
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(x, innerWidth - r.width - 4) + 'px';
  m.style.top = Math.min(y, innerHeight - r.height - 4) + 'px';
  const hide = () => { m.style.display = 'none'; document.removeEventListener('mousedown', outside, true); };
  const outside = (e) => { if (!m.contains(e.target)) hide(); };
  setTimeout(() => document.addEventListener('mousedown', outside, true), 0);
}

export function isTyping() {
  const a = document.activeElement;
  if (!a) return false;
  const t = a.tagName;
  if (t === 'TEXTAREA' || a.isContentEditable) return true;
  if (t === 'INPUT') return !['range', 'checkbox', 'button', 'color', 'radio'].includes(a.type);
  if (t === 'SELECT') return false;
  return false;
}
