// Video effects (GPU) and audio effects (WebAudio preview + FFmpeg export): definitions, library and inspector UI.
import { store } from './store.js';
import { engine } from './engine.js';
import { $, el, toast, uid } from './util.js';

const n = (label, min, max, def, step = 0.01, extra = {}) => ({ label, min, max, def, step, ...extra });

export const VIDEO_FX = {
  blur: { name: 'Gaussian Blur', cat: 'Blur & Sharpen', desc: 'Soft blur of the whole picture', params: { radius: n('Radius', 0, 60, 10, 0.5) } },
  glow: { name: 'Glow', cat: 'Light', desc: 'Bright areas bloom and glow', params: { amount: n('Amount', 0, 3, 0.9), threshold: n('Threshold', 0, 1, 0.6), radius: n('Radius', 1, 60, 18, 0.5) } },
  chromakey: {
    name: 'Chroma Key (Green Screen)', cat: 'Keying', desc: 'Remove a green or blue background',
    params: {
      color: { label: 'Key color', type: 'color', def: '#00ff00' },
      similarity: n('Similarity', 0, 1, 0.22), smoothness: n('Smoothness', 0, 1, 0.08), spill: n('Spill removal', 0, 1, 0.6),
      choke: n('Matte choke', -0.3, 0.3, 0), edge: n('Edge softness', 0, 10, 1, 0.1),
      matte: { label: 'Show matte (B/W)', type: 'bool', def: false }
    }
  },
  mask: {
    name: 'Garbage Mask', cat: 'Keying', desc: 'Keep only a rectangle or ellipse (cut out lights, stands)',
    params: {
      shape: { label: 'Shape', type: 'select', def: '0', options: [['0', 'Rectangle'], ['1', 'Ellipse']] },
      cx: n('Center X', 0, 1, 0.5), cy: n('Center Y', 0, 1, 0.5), w: n('Width', 0, 1.2, 0.8), h: n('Height', 0, 1.2, 0.8),
      feather: n('Feather', 0, 0.5, 0.03), invert: { label: 'Invert', type: 'bool', def: false },
      follow: { label: 'Follow motion track', type: 'bool', def: false }
    }
  },
  shadow: { name: 'Drop Shadow', cat: 'Light', desc: 'Shadow behind keyed people, titles and logos', params: { distance: n('Distance (px)', 0, 120, 18, 1), angle: n('Angle', 0, 360, 135, 1), softness: n('Softness (px)', 0, 40, 10, 0.5), opacity: n('Opacity', 0, 1, 0.6) } },
  motionblur: { name: 'Motion Blur', cat: 'Blur & Sharpen', desc: 'Directional streak blur', params: { length: n('Length (px)', 0, 120, 25, 1), angle: n('Angle', 0, 180, 0, 1) } },
  zoomblur: { name: 'Zoom Blur', cat: 'Blur & Sharpen', desc: 'Radial speed blur from the center', params: { amount: n('Amount', 0, 0.5, 0.12, 0.005) } },
  tint: { name: 'Color Tint', cat: 'Color', desc: 'Wash the picture with one color', params: { color: { label: 'Tint color', type: 'color', def: '#ff3d6b' }, amount: n('Amount', 0, 1, 0.5) } },
  merge: {
    name: 'Merge (second input)', cat: 'Compositing', desc: 'Layer another image or video over or under this clip',
    params: {
      media: { label: 'Input', type: 'media', def: '' },
      mode: { label: 'Layer', type: 'select', def: 'over', options: [['over', 'Over this clip (foreground)'], ['under', 'Under this clip (background)']] },
      blend: { label: 'Blend', type: 'select', def: 'normal', options: [['normal', 'Normal'], ['add', 'Add'], ['screen', 'Screen'], ['multiply', 'Multiply']] },
      scale: n('Size', 0.05, 3, 0.4, 0.01), x: n('Position X', -2000, 2000, 0, 1), y: n('Position Y', -2000, 2000, 0, 1),
      opacity: n('Opacity', 0, 1, 1), offset: n('Start offset (s)', 0, 600, 0, 0.1)
    }
  },
  glitch: { name: 'Digital Glitch', cat: 'Stylize', desc: 'Animated block shifts and RGB split', params: { amount: n('Amount', 0, 1, 0.5), speed: n('Speed', 0.1, 4, 1) } },
  lumakey: { name: 'Luma Key', cat: 'Keying', desc: 'Make dark (or bright) areas transparent', params: { threshold: n('Threshold', 0, 1, 0.15), softness: n('Softness', 0, 1, 0.1), invert: { label: 'Key out brights', type: 'bool', def: false } } },
  pixelate: { name: 'Mosaic / Pixelate', cat: 'Stylize', desc: 'Censor or retro pixel look', params: { size: n('Block size', 2, 120, 16, 1) } },
  grain: { name: 'Film Grain', cat: 'Film Look', desc: 'Animated film grain', params: { amount: n('Amount', 0, 1, 0.25) } },
  aberration: { name: 'Chromatic Aberration', cat: 'Lens', desc: 'RGB fringes toward the edges', params: { amount: n('Amount', 0, 40, 6, 0.5) } },
  lens: { name: 'Lens Distortion', cat: 'Lens', desc: 'Barrel / fisheye or pincushion', params: { amount: n('Amount', -1, 1, 0.35) } },
  mirror: { name: 'Mirror', cat: 'Transform', desc: 'Mirror one half onto the other', params: { mode: { label: 'Mode', type: 'select', def: '1', options: [['1', 'Left → right'], ['2', 'Top → bottom'], ['3', 'Four-way']] } } },
  bw: { name: 'Black & White', cat: 'Color', desc: 'Monochrome with color filter', params: { amount: n('Amount', 0, 1, 1) } },
  sepia: { name: 'Sepia', cat: 'Color', desc: 'Warm vintage photo tone', params: { amount: n('Amount', 0, 1, 1) } },
  invert: { name: 'Invert', cat: 'Color', desc: 'Negative image', params: { amount: n('Amount', 0, 1, 1) } },
  posterize: { name: 'Posterize', cat: 'Stylize', desc: 'Reduce the number of color levels', params: { levels: n('Levels', 2, 32, 6, 1) } },
  scanlines: { name: 'Retro TV / Scanlines', cat: 'Film Look', desc: 'CRT scanlines and flicker', params: { amount: n('Amount', 0, 1, 0.45), count: n('Lines', 50, 1080, 360, 1) } },
  shake: { name: 'Camera Shake', cat: 'Transform', desc: 'Hand-held camera movement', params: { amount: n('Amount (px)', 0, 120, 18, 1), speed: n('Speed', 0.1, 10, 2.5) } },
  edge: { name: 'Edge Detect / Sketch', cat: 'Stylize', desc: 'Outline drawing effect', params: { amount: n('Amount', 0, 1, 1) } }
};

export const AUDIO_DEFAULT = { lowcut: 0, eqLow: 0, eqMid: 0, eqHigh: 0, comp: 0, denoise: 0, reverb: 0 };
export const AUDIO_PRESETS = {
  'Voice Enhance': { lowcut: 90, eqLow: -2, eqMid: 2, eqHigh: 3, comp: 0.6, denoise: 0.4, reverb: 0 },
  'Podcast': { lowcut: 80, eqLow: 1, eqMid: 1.5, eqHigh: 2, comp: 0.8, denoise: 0.5, reverb: 0 },
  'Bass Boost': { lowcut: 0, eqLow: 8, eqMid: 0, eqHigh: 1, comp: 0.3, denoise: 0, reverb: 0 },
  'Telephone': { lowcut: 350, eqLow: -15, eqMid: 6, eqHigh: -15, comp: 0.5, denoise: 0, reverb: 0 },
  'Big Hall': { lowcut: 0, eqLow: 0, eqMid: 0, eqHigh: 0, comp: 0, denoise: 0, reverb: 0.7 },
  'Clean / Off': { ...AUDIO_DEFAULT }
};

export function defaultParams(type) {
  const p = {};
  for (const [k, v] of Object.entries(VIDEO_FX[type].params)) p[k] = v.def;
  return p;
}

// fill in params added in newer versions
export function withDefaults(fx) {
  const d = VIDEO_FX[fx.type];
  if (d) for (const [k, v] of Object.entries(d.params)) if (fx.params[k] === undefined) fx.params[k] = v.def;
  return fx;
}

export function addEffect(clip, type) {
  if (!clip || clip.kind === 'audio') { toast('Select a video, image, title or adjustment clip first'); return false; }
  clip.fx = clip.fx || [];
  clip.fx.push({ id: uid('fx'), type, enabled: true, params: defaultParams(type) });
  engine.needsRender = true;
  return true;
}

// ---------- Effects library (left panel tab) ----------
export function renderFxLibrary() {
  const root = $('#fxLibrary');
  root.innerHTML = '';
  const q = ($('#mediaSearch').value || '').toLowerCase();
  const cats = {};
  for (const [type, d] of Object.entries(VIDEO_FX)) {
    if (q && !d.name.toLowerCase().includes(q) && !d.cat.toLowerCase().includes(q)) continue;
    (cats[d.cat] = cats[d.cat] || []).push([type, d]);
  }
  root.appendChild(el('div', { class: 'muted small pad-s' }, 'Drag an effect onto a clip, or double-click to add it to the selected clip.'));
  for (const [cat, list] of Object.entries(cats)) {
    root.appendChild(el('div', { class: 'fx-cat' }, cat));
    for (const [type, d] of list) {
      const card = el('div', { class: 'fx-card', draggable: 'true', title: d.desc },
        el('div', { class: 'fx-swatch fx-' + type }), el('div', {}, el('b', {}, d.name), el('span', { class: 'muted' }, d.desc)));
      card.addEventListener('dragstart', (e) => { e.dataTransfer.setData('nitvi/fx', type); e.dataTransfer.effectAllowed = 'copy'; });
      card.addEventListener('dblclick', () => {
        const c = store.primaryClip(['video', 'image', 'title', 'solid', 'adjustment']);
        if (addEffect(c, type)) { store.commit('add effect'); toast(`${d.name} added to ${c.name}`); }
      });
      root.appendChild(card);
    }
  }
  root.appendChild(el('div', { class: 'fx-cat' }, 'Audio'));
  root.appendChild(el('div', { class: 'muted small pad-s' }, 'Select an audio clip: EQ, compressor, noise reduction and reverb are in the Inspector under "Audio Effects".'));
}

// ---------- Inspector sections ----------
export function videoFxSection(clip, { slider, selectField, section, commit, rerender }) {
  const items = [];
  const list = clip.fx || [];
  if (!list.length) items.push(el('div', { class: 'muted small' }, 'No effects yet. Add one below or drag it from the Effects tab.'));
  list.forEach((fx, i) => {
    const def = VIDEO_FX[fx.type];
    if (!def) return;
    withDefaults(fx);
    const en = el('input', { type: 'checkbox', title: 'Enable / disable' });
    en.checked = fx.enabled !== false;
    en.addEventListener('change', () => { fx.enabled = en.checked; engine.needsRender = true; commit('toggle effect'); });
    const up = el('button', { class: 'mini', title: 'Move up', onclick: () => { if (i > 0) { list.splice(i - 1, 0, list.splice(i, 1)[0]); commit('reorder'); rerender(); } } }, '▲');
    const rm = el('button', { class: 'mini', title: 'Remove effect', onclick: () => { list.splice(i, 1); engine.needsRender = true; commit('remove effect'); rerender(); } }, '✕');
    const head = el('div', { class: 'fx-head' }, en, el('b', {}, def.name), el('span', { style: { flex: 1 } }), up, rm);
    const rows = [head];
    for (const [k, p] of Object.entries(def.params)) {
      if (p.type === 'color') {
        const c = el('input', { type: 'color', value: fx.params[k] });
        c.addEventListener('input', () => { fx.params[k] = c.value; engine.needsRender = true; });
        c.addEventListener('change', () => commit('effect'));
        const pick = el('button', { class: 'mini', title: 'Pick the key color from the viewer' }, 'Pick');
        pick.addEventListener('click', () => pickColor((hex) => { fx.params[k] = hex; c.value = hex; engine.needsRender = true; commit('pick color'); }));
        rows.push(el('div', { class: 'field wide' }, el('label', {}, p.label), el('div', { style: { display: 'flex', gap: '6px' } }, c, pick)));
      } else if (p.type === 'media') {
        const opts = [['', 'Choose from Media Pool…'], ...store.project.media.filter((m) => m.type !== 'audio').map((m) => [m.id, m.name])];
        rows.push(selectField(p.label, opts, () => fx.params[k], (v) => (fx.params[k] = v)));
      } else if (p.type === 'select') {
        rows.push(selectField(p.label, p.options, () => fx.params[k], (v) => (fx.params[k] = v)));
      } else if (p.type === 'bool') {
        const b = el('input', { type: 'checkbox' });
        b.checked = !!fx.params[k];
        b.addEventListener('change', () => { fx.params[k] = b.checked; engine.needsRender = true; commit('effect'); });
        rows.push(el('div', { class: 'field wide' }, el('label', {}, p.label), el('div', {}, b)));
      } else {
        rows.push(slider({ label: p.label, min: p.min, max: p.max, step: p.step, def: p.def, get: () => fx.params[k], set: (v) => (fx.params[k] = v) }));
      }
    }
    items.push(el('div', { class: 'fx-item' + (fx.enabled === false ? ' off' : '') }, rows));
  });
  const add = el('select', {}, [el('option', { value: '' }, '+ Add effect…'), ...Object.entries(VIDEO_FX).map(([t, d]) => el('option', { value: t }, `${d.name}`))]);
  add.addEventListener('change', () => { if (add.value && addEffect(clip, add.value)) { commit('add effect'); rerender(); } });
  items.push(add);
  return section('Effects (VFX)', items, true);
}

export function audioFxSection(clip, { slider, section, commit, rerender }) {
  clip.afx = Object.assign({ ...AUDIO_DEFAULT }, clip.afx || {});
  const a = clip.afx;
  const presets = el('select', {}, [el('option', { value: '' }, 'Apply preset…'), ...Object.keys(AUDIO_PRESETS).map((k) => el('option', { value: k }, k))]);
  presets.addEventListener('change', () => { if (!presets.value) return; Object.assign(a, AUDIO_PRESETS[presets.value]); commit('audio preset'); rerender(); });
  const s = (label, key, min, max, step, def, extra = {}) => slider({ label, min, max, step, def, get: () => a[key], set: (v) => (a[key] = v), ...extra });
  return section('Audio Effects', [
    el('div', { class: 'field wide' }, el('label', {}, 'Preset'), presets),
    s('Low cut (Hz)', 'lowcut', 0, 500, 1, 0, { decimals: 0 }),
    s('EQ low (dB)', 'eqLow', -15, 15, 0.1, 0, { decimals: 1 }),
    s('EQ mid (dB)', 'eqMid', -15, 15, 0.1, 0, { decimals: 1 }),
    s('EQ high (dB)', 'eqHigh', -15, 15, 0.1, 0, { decimals: 1 }),
    s('Compressor', 'comp', 0, 1, 0.01, 0, { scale: 100, decimals: 0 }),
    s('Noise reduction', 'denoise', 0, 1, 0.01, 0, { scale: 100, decimals: 0 }),
    s('Reverb', 'reverb', 0, 1, 0.01, 0, { scale: 100, decimals: 0 }),
    el('div', { class: 'muted small' }, 'Noise reduction is applied when you render (the preview plays without it).')
  ], true);
}

// Click in the viewer to sample a color (used by the chroma key)
function pickColor(cb) {
  const v = $('#viewer');
  toast('Click on the color you want to remove in the viewer');
  v.style.cursor = 'crosshair';
  const handler = (e) => {
    e.stopPropagation(); e.preventDefault();
    v.removeEventListener('mousedown', handler, true);
    v.style.cursor = '';
    const r = v.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * v.width);
    const y = Math.floor((1 - (e.clientY - r.top) / r.height) * v.height);
    // sample the source without effects: temporarily bypass effects on this frame
    engine.noFx = true; engine.renderAt(store.ui.playhead);
    const gl = engine.renderer.gl;
    const px = new Uint8Array(4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, engine.renderer.fbos[engine.renderer.cur || 0].fb);
    gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    engine.noFx = false; engine.needsRender = true;
    cb('#' + [px[0], px[1], px[2]].map((c) => c.toString(16).padStart(2, '0')).join(''));
  };
  v.addEventListener('mousedown', handler, true);
}

export function initFx() {
  const tabs = $('#poolTabs');
  tabs.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    tabs.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
    const fx = b.dataset.tab === 'fx';
    $('#mediaGrid').style.display = fx ? 'none' : '';
    $('#fxLibrary').style.display = fx ? 'block' : 'none';
    if (fx) renderFxLibrary();
  }));
  $('#mediaSearch').addEventListener('input', () => { if ($('#fxLibrary').style.display === 'block') renderFxLibrary(); });
}
