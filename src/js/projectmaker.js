// Project Maker: pick what you are making, your photos/videos and music; Nitvi builds the edit
// (opening title, clips with transitions and slow zooms, color look, music with fade-out, end card).
import { store, defaultGrade } from './store.js';
import { engine } from './engine.js';
import { el, toast } from './util.js';
import { BRAND } from './brands.js';
import { ICON } from './icons.js';
import { LOOKS } from './easy.js';

const api = window.nitvi;
const KINDS = [
  { id: 'youtube', label: 'YouTube video', w: 3840, h: 2160, fps: 30, icon: BRAND.youtube, cls: 'qs-yt', hint: '4K · 16:9' },
  { id: 'shorts', label: 'Shorts / Reels / TikTok', w: 1080, h: 1920, fps: 30, icon: BRAND.tiktok, cls: 'qs-tt', hint: '9:16 · max 60 s', max: 60 },
  { id: 'facebook', label: 'Facebook video', w: 1920, h: 1080, fps: 30, icon: BRAND.facebook, cls: 'qs-fb', hint: '1080p · 16:9' },
  { id: 'fbfeed', label: 'Facebook / Instagram feed', w: 1080, h: 1350, fps: 30, icon: BRAND.instagram, cls: 'qs-ig', hint: '4:5' },
  { id: 'x', label: 'X (Twitter) video', w: 1920, h: 1080, fps: 30, icon: BRAND.x, cls: 'qs-x', hint: '16:9 · max 2:20', max: 140 },
  { id: 'whatsapp', label: 'WhatsApp Status', w: 1080, h: 1920, fps: 30, icon: BRAND.whatsapp, cls: 'qs-wa', hint: '9:16 · 90 s', max: 90 },
  { id: 'slideshow', label: 'Photo slideshow / memories', w: 1920, h: 1080, fps: 30, icon: ICON.image, cls: 'qs-c', hint: 'photos + music' },
  { id: 'film', label: 'Cinematic short film', w: 3840, h: 1634, fps: 24, icon: ICON.clapper, cls: 'qs-c', hint: '4K scope · 24 fps' }
];
const STYLES = {
  Clean: { look: 'Natural', fade: 0.35, zoom: 1.06, font: 'Segoe UI', color: '#ffffff' },
  Energetic: { look: 'Vivid', fade: 0.15, zoom: 1.14, font: 'Arial Black', color: '#ffe14d' },
  Cinematic: { look: 'Cinematic', fade: 0.7, zoom: 1.08, font: 'Georgia', color: '#f2e6d0' },
  Warm: { look: 'Warm', fade: 0.5, zoom: 1.08, font: 'Segoe UI', color: '#ffffff' },
  Moody: { look: 'Moody', fade: 0.6, zoom: 1.05, font: 'Bahnschrift', color: '#d8d8ff' },
  Vintage: { look: 'Vintage', fade: 0.5, zoom: 1.07, font: 'Georgia', color: '#fff3d6' },
  'Black & White': { look: 'Black & White', fade: 0.5, zoom: 1.06, font: 'Segoe UI', color: '#ffffff' }
};

export function openProjectMaker() {
  const s = { kind: KINDS[0], files: [], music: null, title: '', subtitle: '', end: 'Thanks for watching', style: 'Clean', photoDur: 3, maxClip: 6, fill: true };
  let step = 0;
  const body = el('div', { class: 'pm-body' });
  const dots = el('div', { class: 'pm-steps' }, ['What', 'Media', 'Style'].map((n, i) => el('span', { 'data-i': i }, `${i + 1}. ${n}`)));
  const back = el('button', { onclick: () => { step--; render(); } }, 'Back');
  const next = el('button', { class: 'primary', onclick: () => { if (step < 2) { if (step === 1 && !s.files.length) { toast('Add some photos or videos first'); return; } step++; render(); } else build(); } }, 'Next');
  const root = el('div', { class: 'modal-back' });
  const close = () => root.remove();
  const input = (label, key, ph) => { const i = el('input', { type: 'text', value: s[key], placeholder: ph }); i.addEventListener('input', () => (s[key] = i.value)); i.addEventListener('keydown', (e) => e.stopPropagation()); return el('label', { class: 'pm-field' }, el('span', {}, label), i); };
  const range = (label, key, min, max, step2, unit) => { const v = el('b', {}, s[key] + unit); const r = el('input', { type: 'range', min, max, step: step2, value: s[key] }); r.addEventListener('input', () => { s[key] = +r.value; v.textContent = s[key] + unit; }); return el('label', { class: 'pm-field' }, el('span', {}, label, ' ', v), r); };

  function render() {
    body.innerHTML = '';
    dots.querySelectorAll('span').forEach((d) => d.classList.toggle('on', +d.dataset.i <= step));
    back.style.visibility = step ? 'visible' : 'hidden';
    next.textContent = step < 2 ? 'Next' : '✨ Make my project';
    if (step === 0) {
      body.append(el('h4', {}, 'What are you making?'), el('div', { class: 'pm-kinds' }, KINDS.map((k) => {
        const b = el('button', { class: 'pm-kind ' + k.cls + (s.kind === k ? ' active' : ''), onclick: () => { s.kind = k; render(); } });
        b.innerHTML = `<span class="qi">${k.icon}</span><b>${k.label}</b><span class="muted small">${k.w}×${k.h} · ${k.hint}</span>`;
        return b;
      })));
    }
    if (step === 1) {
      const list = el('div', { class: 'pm-files' }, s.files.length ? s.files.map((p, i) => el('div', { class: 'pm-file' }, el('span', { class: 'n' }, i + 1), el('span', { class: 'f' }, p.split(/[\\/]/).pop()),
        el('button', { class: 'mini', title: 'Move up', onclick: () => { if (i) { [s.files[i - 1], s.files[i]] = [s.files[i], s.files[i - 1]]; render(); } } }, '↑'),
        el('button', { class: 'mini', title: 'Remove', onclick: () => { s.files.splice(i, 1); render(); } }, '✕'))) : el('div', { class: 'muted pad' }, 'No photos or videos yet.'));
      body.append(el('h4', {}, 'Your photos and videos (in order)'),
        el('div', { class: 'pm-row' },
          el('button', { class: 'primary', onclick: async () => { const p = await api.importDialog(); const vis = (p || []).filter((f) => !/\.(mp3|wav|aac|m4a|flac|ogg|opus|aif|aiff|wma)$/i.test(f)); s.files.push(...vis); render(); } }, '+ Add photos / videos'),
          el('button', { onclick: async () => { const { captureFromCamera } = await import('./camera.js'); const p = await captureFromCamera(); if (p) { s.files.push(p); render(); } } }, '📷 Take a photo'),
          el('button', { onclick: () => window.__openAssets && window.__openAssets('images', (p) => { s.files.push(p); render(); }) }, '⬇ Free photos online')),
        list,
        el('h4', {}, 'Music (optional)'),
        el('div', { class: 'pm-row' }, el('button', { onclick: async () => { const p = await api.importDialog(); const a = (p || []).find((f) => /\.(mp3|wav|aac|m4a|flac|ogg|opus|aif|aiff|wma)$/i.test(f)); if (a) { s.music = a; render(); } else if (p && p.length) toast('Pick an audio file (mp3, wav, m4a…)'); } }, s.music ? '♫ ' + s.music.split(/[\\/]/).pop() : '+ Choose a song'), s.music ? el('button', { class: 'mini', onclick: () => { s.music = null; render(); } }, 'Remove') : null));
    }
    if (step === 2) {
      body.append(el('h4', {}, 'Style'), el('div', { class: 'pm-styles' }, Object.keys(STYLES).map((n) => el('button', { class: 'pm-style look-' + STYLES[n].look.replace(/\W+/g, '').toLowerCase() + (s.style === n ? ' active' : ''), onclick: () => { s.style = n; render(); } }, n))),
        el('div', { class: 'pm-grid2' },
          input('Opening title', 'title', 'e.g. Our Trip to Hunza'), input('Subtitle', 'subtitle', 'e.g. Summer 2026'), input('End card', 'end', 'e.g. Thanks for watching'),
          range('Each photo shows for', 'photoDur', 1, 8, 0.5, ' s'), range('Longest video piece', 'maxClip', 2, 30, 1, ' s')),
        el('label', { class: 'lab-check' }, (() => { const c = el('input', { type: 'checkbox' }); c.checked = s.fill; c.addEventListener('change', () => (s.fill = c.checked)); return c; })(), 'Fill the frame (crop edges instead of black bars)'));
    }
  }

  async function build() {
    next.disabled = true; next.textContent = 'Building…';
    try {
      const ok = await makeProject(s, close);
      if (!ok) { next.disabled = false; render(); }
    } catch (e) {
      toast('Project Maker failed: ' + e.message, 5000);
      next.disabled = false; render();
    }
  }
  root.appendChild(el('div', { class: 'modal pm-modal' },
    el('div', { class: 'pm-head' }, el('h3', {}, '✨ Project Maker'), dots),
    el('div', { class: 'muted small' }, 'Tell Nitvi what you are making, add your media, pick a style. It builds the whole edit for you to fine-tune.'),
    body,
    el('div', { class: 'mfoot' }, el('button', { onclick: close, style: { marginRight: 'auto' } }, 'Cancel'), back, next)));
  root.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
  document.getElementById('modalRoot').appendChild(root);
  render();
}

// Build the whole edit from the wizard settings (also used by self-tests)
export async function makeProject(s, onCreated) {
  const k = typeof s.kind === 'string' ? KINDS.find((x) => x.id === s.kind) : s.kind;
  const st = STYLES[s.style] || STYLES.Clean;
  {
    {
      await window.__nitviCreate({ name: s.title || k.label, width: k.w, height: k.h, fps: k.fps });
      if (!window.__nitviProjectOpen()) return false;
      if (onCreated) onCreated();
      toast('Importing your media…', 4000);
      await window.__nitviImport([...s.files, ...(s.music ? [s.music] : [])]);
      const media = s.files.map((p) => store.project.media.find((m) => m.path.toLowerCase() === p.toLowerCase())).filter(Boolean);
      const W = k.w, H = k.h;
      const v1 = store.videoTracks()[0];
      let t = 0;
      const titleDur = s.title ? 3 : 0;
      const look = LOOKS[st.look] || {};
      for (const m of media) {
        const placed = store.placeMedia(m, v1.id, t);
        const vis = placed.find((c) => c.kind !== 'audio');
        if (!vis) continue;
        let dur = m.type === 'image' ? s.photoDur : Math.min(m.duration, s.maxClip);
        if (k.max) dur = Math.min(dur, Math.max(1, (k.max - titleDur) / media.length));
        const inPt = m.type === 'video' && m.duration > dur + 1 ? Math.min(m.duration - dur, m.duration * 0.15) : 0;
        for (const c of placed) { c.duration = dur; c.in = inPt; }
        if (s.music) for (const c of placed) if (c.kind === 'audio') c.props.volume = -14; // keep voices quiet under the music
        vis.props.fadeIn = st.fade; vis.props.fadeOut = st.fade;
        if (s.fill && m.width && m.height) {
          const fit = Math.min(W / m.width, H / m.height), cover = Math.max(W / m.width, H / m.height);
          vis.props.scale = +(cover / fit).toFixed(4);
        }
        if (m.type === 'image') {
          const base = vis.props.scale;
          store.setKeyframe(vis, 'scale', vis.start, base);
          store.setKeyframe(vis, 'scale', vis.start + dur, +(base * st.zoom).toFixed(4));
        }
        const g = defaultGrade(); Object.assign(g, JSON.parse(JSON.stringify(look))); vis.grade = g;
        t += dur;
      }
      const total = t;
      const tsize = Math.round(Math.min(W, H) * 0.09);
      if (s.title) {
        const c = store.addGenerated('title', 0, { duration: Math.min(titleDur, total || titleDur), name: 'Title' });
        Object.assign(c.title, { text: s.title + (s.subtitle ? '\n' + s.subtitle : ''), size: tsize, font: st.font, color: st.color, bold: true, shadow: 14 });
        c.props.fadeIn = 0.4; c.props.fadeOut = 0.4;
      }
      if (s.end && total) {
        const c = store.addGenerated('title', Math.max(0, total - 2.5), { duration: 2.5, name: 'End card' });
        Object.assign(c.title, { text: s.end, size: Math.round(tsize * 0.8), font: st.font, color: st.color, bold: true, shadow: 14 });
        c.props.fadeIn = 0.5;
      }
      if (s.music) {
        const mm = store.project.media.find((m) => m.path.toLowerCase() === s.music.toLowerCase());
        if (mm) {
          const at = store.audioTracks()[1] || store.addTrack('audio');
          const [mc] = store.placeMedia(mm, at.id, 0);
          if (mc) { mc.duration = Math.min(mm.duration, total || mm.duration); mc.props.fadeIn = 0.5; mc.props.fadeOut = Math.min(3, mc.duration / 4); }
        }
      }
      store.ui.playhead = 0;
      store.commit('project maker');
      store.emit('change', 'project maker');
      engine.needsRender = true;
      toast(`Your ${k.label} is ready: ${media.length} clips${s.music ? ' with music' : ''}. Press Space to watch it.`, 5000);
      return true;
    }
  }
}
