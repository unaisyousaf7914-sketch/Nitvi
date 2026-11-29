// "Free assets online" window: search photos (Openverse) and 3D models (Poly Haven, CC0) and download them.
import { el, toast } from './util.js';

const api = window.nitvi;
let state = { kind: 'images', q: '', page: 1, cc0: true };

export function openAssets(kind = 'images', onPick) {
  state.kind = kind === 'models' ? 'models' : 'images';
  const grid = el('div', { class: 'as-grid' });
  const status = el('div', { class: 'muted small' });
  const q = el('input', { type: 'search', placeholder: 'Search… (e.g. mountains, car, chair, food)', value: state.q });
  const cc0 = el('input', { type: 'checkbox' }); cc0.checked = state.cc0;
  const cc0Label = el('label', { class: 'lab-check' }, cc0, 'No credit needed (CC0 / public domain only)');
  const more = el('button', { onclick: () => { state.page++; search(true); } }, 'More results');
  const tabs = el('div', { class: 'as-tabs' },
    ...[['images', 'Photos'], ['models', '3D models']].map(([k, label]) => el('button', { 'data-k': k, class: k === state.kind ? 'active' : '', onclick: () => { state.kind = k; state.page = 1; tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.k === k)); cc0Label.style.display = k === 'images' ? '' : 'none'; search(); } }, label)));
  cc0Label.style.display = state.kind === 'images' ? '' : 'none';
  let busy = false;
  async function search(append) {
    if (busy) return;
    busy = true;
    state.q = q.value.trim();
    if (!append) { grid.innerHTML = ''; state.page = 1; }
    status.textContent = 'Searching…';
    more.style.display = 'none';
    try {
      const r = state.kind === 'images' ? await api.assetsSearchImages(state.q || 'landscape', state.page, state.cc0) : await api.assetsSearchModels(state.q);
      for (const it of r.items) grid.appendChild(card(it));
      status.textContent = r.items.length ? (state.kind === 'images' ? 'Photos from Openverse (Creative Commons). Click to download.' : 'Free CC0 models from Poly Haven. Click to download.') : 'Nothing found. Try another word.';
      more.style.display = state.kind === 'images' && r.items.length && state.page < (r.pages || 1) ? '' : 'none';
    } catch (e) {
      status.textContent = 'Could not reach the asset library (' + e.message + '). Check your internet connection.';
    }
    busy = false;
  }
  function card(it) {
    const c = el('button', { class: 'as-card', title: `${it.title}\n${it.creator} · ${it.license}` },
      el('img', { src: it.thumb, alt: '' }),
      el('div', { class: 'as-meta' }, el('b', {}, it.title), el('span', {}, `${it.creator} · ${it.license}`)));
    c.addEventListener('click', async () => {
      if (c.classList.contains('busy')) return;
      c.classList.add('busy');
      const badge = el('div', { class: 'as-dl' }, 'Downloading…'); c.appendChild(badge);
      try {
        const p = state.kind === 'images' ? await api.assetsDownloadImage(it) : await api.assetsDownloadModel(it.id);
        badge.textContent = '✓ Saved';
        c.classList.add('done');
        toast('Saved to ' + p, 3500);
        if (onPick) { close(); onPick(p); }
        else if (window.__nitviProjectOpen && window.__nitviProjectOpen() && state.kind === 'images') { await window.__nitviImport([p]); toast('Downloaded and added to the Media Pool'); }
      } catch (e) { badge.textContent = 'Failed'; toast('Download failed: ' + e.message, 4000); }
      c.classList.remove('busy');
    });
    return c;
  }
  q.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') search(); if (e.key === 'Escape') close(); });
  cc0.addEventListener('change', () => { state.cc0 = cc0.checked; search(); });
  const back = el('div', { class: 'modal-back' });
  const close = () => back.remove();
  back.appendChild(el('div', { class: 'modal as-modal' },
    el('div', { class: 'as-head' }, el('h3', {}, 'Free assets online'), tabs),
    el('div', { class: 'as-search' }, q, el('button', { class: 'primary', onclick: () => search() }, 'Search'), cc0Label),
    status, el('div', { class: 'as-scroll' }, grid, el('div', { style: { textAlign: 'center', padding: '10px' } }, more)),
    el('div', { class: 'mfoot' }, el('span', { class: 'muted small', style: { marginRight: 'auto' } }, 'Saved in C:\\Nitvi\\media\\Assets · credits are saved next to each file'), el('button', { onclick: close }, 'Close'))));
  back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
  document.getElementById('modalRoot').appendChild(back);
  q.focus();
  search();
}
