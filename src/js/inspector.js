// Inspector for the Edit page + shared form controls.
import { store, ANIMATABLE, defaultProps } from './store.js';
import { engine } from './engine.js';
import { $, el, timecode, toast, clamp } from './util.js';
import { videoFxSection, audioFxSection } from './fx.js';
import { looksSection } from './easy.js';
import { PARTICLE_PRESETS, defaultParticles } from './particles.js';
import { masksSection } from './masks.js';
import { pickCorners, trackPlane } from './tracker.js';
import { pickArea, trackClip, attachToTrack, blurTrackedArea, stabilizeClip } from './tracker.js';

let refreshers = [];
export let inspectorBusy = false;

export function section(title, body, open = true) {
  const s = el('div', { class: 'insp-section' });
  const b = el('div', { class: 'body' }, body);
  const h = el('h4', {}, title, el('span', {}, open ? '▾' : '▸'));
  if (!open) b.style.display = 'none';
  h.addEventListener('click', () => {
    const vis = b.style.display !== 'none';
    b.style.display = vis ? 'none' : '';
    h.lastChild.textContent = vis ? '▸' : '▾';
  });
  s.append(h, b);
  return s;
}

function liveCommit(label) {
  inspectorBusy = true;
  store.commit(label);
  inspectorBusy = false;
}

// Slider + number field. opts: {label, min, max, step, get(), set(v), kf: {clip, prop}, fmt, scale, def}
export function slider(opts) {
  const scale = opts.scale || 1; // display multiplier
  const range = el('input', { type: 'range', min: opts.min, max: opts.max, step: opts.step || 0.01 });
  const num = el('input', { type: 'number', step: (opts.step || 0.01) * scale });
  const kfBtn = el('button', { class: 'kf', title: opts.kf ? 'Keyframe (animate this value)' : '' }, opts.kf ? '◇' : '');
  if (!opts.kf) kfBtn.style.visibility = 'hidden';
  const lab = el('label', { title: opts.label + (opts.def != null ? ' (double-click to reset)' : '') }, opts.label);
  const update = () => {
    const v = opts.get();
    range.value = v;
    if (document.activeElement !== num) num.value = +(v * scale).toFixed(opts.decimals ?? 2);
    if (opts.kf) {
      const { clip, prop } = opts.kf;
      const has = store.hasKeyframes(clip, prop);
      const at = has && store.keyframeAt(clip, prop, store.ui.playhead);
      kfBtn.textContent = at ? '◆' : '◇';
      kfBtn.className = 'kf' + (at ? ' on' : has ? ' has' : '');
    }
  };
  const apply = (v, commit) => {
    v = clamp(v, opts.hardMin ?? -Infinity, opts.hardMax ?? Infinity);
    opts.set(v);
    engine.needsRender = true;
    if (opts.onLive) opts.onLive(v);
    if (commit && !opts.noCommit) liveCommit(opts.label);
    update();
  };
  range.addEventListener('input', () => apply(+range.value, false));
  range.addEventListener('change', () => apply(+range.value, true));
  num.addEventListener('change', () => apply(+num.value / scale, true));
  num.addEventListener('keydown', (e) => e.stopPropagation());
  if (opts.def != null) lab.addEventListener('dblclick', () => apply(opts.def, true));
  kfBtn.addEventListener('click', () => {
    const { clip, prop } = opts.kf;
    const t = store.ui.playhead;
    if (t < clip.start || t > clip.start + clip.duration) { toast('Move the playhead over this clip to add a keyframe'); return; }
    if (store.keyframeAt(clip, prop, t)) store.removeKeyframe(clip, prop, t);
    else store.setKeyframe(clip, prop, t, store.propAt(clip, prop, t));
    liveCommit('keyframe');
    update();
    engine.needsRender = true;
  });
  update();
  refreshers.push(update);
  return el('div', { class: 'field' }, lab, range, num, kfBtn);
}

export function selectField(label, options, get, set) {
  const s = el('select', {}, options.map(([v, t]) => el('option', { value: v }, t)));
  s.value = get();
  s.addEventListener('change', () => { set(s.value); engine.needsRender = true; liveCommit(label); });
  refreshers.push(() => { s.value = get(); });
  return el('div', { class: 'field wide' }, el('label', {}, label), s);
}

function colorField(label, get, set) {
  const c = el('input', { type: 'color', value: get() });
  c.addEventListener('input', () => { set(c.value); engine.needsRender = true; });
  c.addEventListener('change', () => liveCommit(label));
  return el('div', { class: 'field wide' }, el('label', {}, label), c);
}

function toggleField(label, get, set) {
  const b = el('input', { type: 'checkbox' });
  b.checked = !!get();
  b.addEventListener('change', () => { set(b.checked); engine.needsRender = true; liveCommit(label); });
  return el('div', { class: 'field wide' }, el('label', {}, label), el('div', {}, b));
}

function prop(clip, name, extra = {}) {
  return {
    get: () => (ANIMATABLE.includes(name) ? store.propAt(clip, name, clamp(store.ui.playhead, clip.start, clip.start + clip.duration)) : clip.props[name]),
    set: (v) => store.setProp(clip, name, v),
    kf: ANIMATABLE.includes(name) ? { clip, prop: name } : null,
    def: defaultProps()[name],
    ...extra
  };
}

const FONTS = ['Segoe UI', 'Arial', 'Helvetica', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Courier New', 'Impact', 'Comic Sans MS', 'Palatino Linotype', 'Futura', 'Avenir', 'Menlo', 'Consolas'];

export function renderInspector() {
  const body = $('#inspectorBody');
  refreshers = [];
  body.innerHTML = '';
  const sel = store.selectedClips();
  const v = sel.find((c) => c.kind !== 'audio');
  const a = sel.find((c) => c.kind === 'audio');
  if (!v && !a) { body.appendChild(el('div', { class: 'muted pad' }, 'Select a clip on the timeline to edit its properties.')); return; }
  const W = store.project.settings.width, H = store.project.settings.height;
  const main = v || a;

  // clip info
  const name = el('input', { type: 'text', value: main.name, style: { width: '100%' } });
  name.addEventListener('change', () => { main.name = name.value; liveCommit('rename'); });
  name.addEventListener('keydown', (e) => e.stopPropagation());
  body.appendChild(section('Clip', [
    el('div', { class: 'field wide' }, el('label', {}, 'Name'), name),
    el('div', { class: 'field wide' }, el('label', {}, 'Start'), el('span', {}, timecode(main.start, store.fps))),
    el('div', { class: 'field wide' }, el('label', {}, 'Duration'), el('span', {}, timecode(main.duration, store.fps))),
    main.mediaId ? el('div', { class: 'field wide' }, el('label', {}, 'Source in'), el('span', {}, timecode(main.in, store.fps))) : null,
    sel.length > 2 ? el('div', { class: 'muted' }, `${sel.length} clips selected — showing the first.`) : null
  ]));

  if (v) {
    if (v.kind === 'title') {
      const T = v.title;
      const ta = el('textarea', {}, T.text);
      ta.addEventListener('input', () => { T.text = ta.value; engine.needsRender = true; });
      ta.addEventListener('change', () => liveCommit('title text'));
      ta.addEventListener('keydown', (e) => e.stopPropagation());
      body.appendChild(section('Title', [
        el('div', { class: 'field wide' }, el('label', {}, 'Text'), ta),
        selectField('Font', FONTS.map((f) => [f, f]), () => T.font, (x) => (T.font = x)),
        slider({ label: 'Size', min: 8, max: 400, step: 1, get: () => T.size, set: (x) => (T.size = x), decimals: 0 }),
        colorField('Color', () => T.color, (x) => (T.color = x)),
        toggleField('Bold', () => T.bold, (x) => (T.bold = x)),
        toggleField('Italic', () => T.italic, (x) => (T.italic = x)),
        selectField('Align', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']], () => T.align, (x) => (T.align = x)),
        slider({ label: 'Line height', min: 0.6, max: 3, step: 0.05, get: () => T.lineHeight, set: (x) => (T.lineHeight = x) }),
        slider({ label: 'Outline', min: 0, max: 30, step: 0.5, get: () => T.stroke, set: (x) => (T.stroke = x), decimals: 1 }),
        colorField('Outline color', () => T.strokeColor, (x) => (T.strokeColor = x)),
        slider({ label: 'Shadow', min: 0, max: 60, step: 1, get: () => T.shadow, set: (x) => (T.shadow = x), decimals: 0 }),
        toggleField('Background', () => T.bg, (x) => (T.bg = x)),
        colorField('Bg color', () => T.bgColor, (x) => (T.bgColor = x)),
        slider({ label: 'Bg opacity', min: 0, max: 1, step: 0.01, get: () => T.bgOpacity, set: (x) => (T.bgOpacity = x), scale: 100, decimals: 0 })
      ]));
      body.appendChild(section('3D text', [
        el('button', { class: 'primary wide-btn', onclick: () => {
          Object.assign(T, { depth: 14, depthAngle: 55, depthColor: '#6b3a00', gradient: true, color: '#fff3c4', color2: '#ffb13d', bold: true, shadow: 18 });
          Object.assign(v.props, { rotX: 14, rotY: -18 });
          liveCommit('make 3D'); engine.needsRender = true; renderInspector();
        } }, '✦ Make it 3D (gold)'),
        slider({ label: 'Depth', min: 0, max: 60, step: 1, decimals: 0, def: 0, get: () => T.depth || 0, set: (x) => (T.depth = x) }),
        slider({ label: 'Depth angle', min: 0, max: 360, step: 1, decimals: 0, def: 45, get: () => T.depthAngle ?? 45, set: (x) => (T.depthAngle = x) }),
        colorField('Depth color', () => T.depthColor || '#6b3a00', (x) => (T.depthColor = x)),
        toggleField('Gradient face', () => T.gradient, (x) => (T.gradient = x)),
        colorField('Gradient bottom', () => T.color2 || '#ff7a3d', (x) => (T.color2 = x)),
        el('div', { class: 'muted small' }, 'Use 3D tilt X / Y in Transform to turn the text in space.')
      ], false));
    }
    if (v.kind === 'solid') body.appendChild(section('Generator', [colorField('Color', () => v.color, (x) => (v.color = x))]));
    if (v.kind === 'particles') {
      const P = v.particles;
      const type = el('select', {}, Object.entries(PARTICLE_PRESETS).map(([k, p]) => el('option', { value: k }, p.label)));
      type.value = P.type;
      type.addEventListener('change', () => { v.particles = { ...defaultParticles(type.value), seed: P.seed }; v.name = 'Particles (' + PARTICLE_PRESETS[type.value].label + ')'; liveCommit('particle type'); engine.needsRender = true; renderInspector(); });
      body.appendChild(section('Particles', [
        el('div', { class: 'field wide' }, el('label', {}, 'Type'), type),
        slider({ label: 'Amount', min: 1, max: 1500, step: 1, decimals: 0, get: () => P.count, set: (x) => (P.count = x) }),
        slider({ label: 'Size', min: 0.5, max: 150, step: 0.5, decimals: 1, get: () => P.size, set: (x) => (P.size = x) }),
        slider({ label: 'Speed', min: 0, max: 4, step: 0.01, get: () => P.speed, set: (x) => (P.speed = x) }),
        slider({ label: 'Wind', min: -1, max: 1, step: 0.01, get: () => P.wind, set: (x) => (P.wind = x) }),
        slider({ label: 'Opacity', min: 0, max: 1, step: 0.01, scale: 100, decimals: 0, get: () => P.opacity, set: (x) => (P.opacity = x) }),
        colorField('Color', () => P.color, (x) => (P.color = x)),
        colorField('Second color', () => P.color2, (x) => (P.color2 = x)),
        slider({ label: 'Variation', min: 1, max: 99, step: 1, decimals: 0, get: () => P.seed, set: (x) => (P.seed = x) })
      ]));
    }
    if (v.pinTo) {
      const src = store.clip(v.pinTo);
      body.appendChild(section('Corner pin', [
        el('div', { class: 'muted small' }, `Pinned onto the tracked surface of ${src ? src.name : 'a clip'}. Position and size follow that surface.`),
        el('button', { onclick: () => { delete v.pinTo; liveCommit('unpin'); engine.needsRender = true; renderInspector(); } }, 'Unpin')
      ]));
    }
    if (v.kind !== 'adjustment') {
      body.appendChild(section('Transform', [
        slider({ label: 'Zoom', min: 0.05, max: 5, step: 0.01, ...prop(v, 'scale'), scale: 100, decimals: 1 }),
        slider({ label: 'Position X', min: -W, max: W, step: 1, ...prop(v, 'x'), decimals: 0 }),
        slider({ label: 'Position Y', min: -H, max: H, step: 1, ...prop(v, 'y'), decimals: 0 }),
        slider({ label: 'Rotation', min: -180, max: 180, step: 0.1, ...prop(v, 'rotation'), decimals: 1 }),
        slider({ label: '3D tilt X', min: -85, max: 85, step: 0.5, ...prop(v, 'rotX'), decimals: 1 }),
        slider({ label: '3D tilt Y', min: -85, max: 85, step: 0.5, ...prop(v, 'rotY'), decimals: 1 }),
        toggleField('Flip horizontal', () => v.props.flipH, (x) => (v.props.flipH = x)),
        toggleField('Flip vertical', () => v.props.flipV, (x) => (v.props.flipV = x)),
        el('div', { style: { textAlign: 'right' } }, el('button', { onclick: () => {
          ['scale', 'x', 'y', 'rotation', 'rotX', 'rotY'].forEach((k) => { v.props[k] = defaultProps()[k]; delete v.keyframes[k]; });
          v.props.flipH = v.props.flipV = false;
          liveCommit('reset transform'); renderInspector(); engine.needsRender = true;
        } }, 'Reset Transform'))
      ]));
      body.appendChild(advSec(section('Cropping', [
        slider({ label: 'Crop left', min: 0, max: 0.5, step: 0.001, ...prop(v, 'cropL'), scale: 100, decimals: 1 }),
        slider({ label: 'Crop right', min: 0, max: 0.5, step: 0.001, ...prop(v, 'cropR'), scale: 100, decimals: 1 }),
        slider({ label: 'Crop top', min: 0, max: 0.5, step: 0.001, ...prop(v, 'cropT'), scale: 100, decimals: 1 }),
        slider({ label: 'Crop bottom', min: 0, max: 0.5, step: 0.001, ...prop(v, 'cropB'), scale: 100, decimals: 1 })
      ], false)));
    }
    if (v.grade && (v.kind === 'video' || v.kind === 'image')) body.appendChild(looksSection(v, section));
    body.appendChild(advSec(section('Composite', [
      slider({ label: 'Opacity', min: 0, max: 1, step: 0.01, ...prop(v, 'opacity'), scale: 100, decimals: 0 }),
      v.kind !== 'adjustment' ? selectField('Blend mode', [['normal', 'Normal'], ['add', 'Add'], ['screen', 'Screen'], ['multiply', 'Multiply']], () => v.props.blend, (x) => (v.props.blend = x)) : null
    ])));
    body.appendChild(advSec(videoFxSection(v, { slider, selectField, section, commit: liveCommit, rerender: renderInspector })));
    if (v.kind !== 'adjustment') body.appendChild(advSec(masksSection(v, { slider, section, commit: liveCommit, rerender: renderInspector })));
    const maxFade = () => Math.min(10, v.duration);
    const transOpts = [['fade', 'Cross dissolve / fade'], ['dip', 'Dip to color'], ['wipe', 'Wipe'], ['slide', 'Slide'], ['zoom', 'Zoom']];
    body.appendChild(section('Video Transitions', [
      slider({ label: 'In duration', min: 0, max: maxFade(), step: 1 / store.fps, get: () => v.props.fadeIn, set: (x) => (v.props.fadeIn = x), decimals: 2 }),
      selectField('In type', transOpts, () => v.props.transIn, (x) => (v.props.transIn = x)),
      slider({ label: 'Out duration', min: 0, max: maxFade(), step: 1 / store.fps, get: () => v.props.fadeOut, set: (x) => (v.props.fadeOut = x), decimals: 2 }),
      selectField('Out type', transOpts, () => v.props.transOut, (x) => (v.props.transOut = x)),
      el('div', { class: 'muted', style: { fontSize: '11px' } }, 'Tip: overlap two clips on different tracks and fade the top one for a cross dissolve.')
    ]));
    if (v.kind === 'video') body.appendChild(advSec(speedSection(v)));
    if (v.kind === 'video') body.appendChild(advSec(trackingSection(v)));
  }

  if (a) {
    body.appendChild(section('Audio', [
      slider({ label: 'Volume (dB)', min: -60, max: 12, step: 0.1, ...prop(a, 'volume'), decimals: 1 }),
      slider({ label: 'Pan', min: -1, max: 1, step: 0.01, ...prop(a, 'pan'), scale: 100, decimals: 0 }),
      el('div', { style: { display: 'flex', gap: '6px', margin: '4px 0' } },
        el('button', { title: 'Raise the clip so its loudest peak reaches -1 dB', onclick: () => normalizeClip(a) }, 'Normalize')),
      slider({ label: 'Fade in', min: 0, max: Math.min(10, a.duration), step: 1 / store.fps, get: () => a.props.fadeIn, set: (x) => (a.props.fadeIn = x) }),
      slider({ label: 'Fade out', min: 0, max: Math.min(10, a.duration), step: 1 / store.fps, get: () => a.props.fadeOut, set: (x) => (a.props.fadeOut = x) })
    ]));
    body.appendChild(advSec(audioFxSection(a, { slider, section, commit: liveCommit, rerender: renderInspector })));
    if (!v) body.appendChild(advSec(speedSection(a)));
  }
}

// Normalize: set clip volume so the peak inside the used range hits -1 dBFS (uses the waveform data)
function normalizeClip(c) {
  const m = store.media(c.mediaId);
  if (!m || !m._peaks) { toast('Waveform is still loading. Try again in a moment.'); return; }
  const pk = m._peaks, sp = c.props.speed || 1;
  let peak = 0;
  for (let i = Math.floor(c.in * pk.rate); i < Math.ceil((c.in + c.duration * sp) * pk.rate); i++) peak = Math.max(peak, pk.data[i] || 0);
  if (peak <= 0.0001) { toast('This clip is silent'); return; }
  c.props.volume = Math.max(-60, Math.min(24, -1 - 20 * Math.log10(peak)));
  delete c.keyframes.volume;
  liveCommit('normalize');
  renderInspector();
  toast(`Volume set to ${c.props.volume.toFixed(1)} dB`);
}

let stabStrength = 30;
function trackingSection(c) {
  const items = [];
  // --- stabilizer ---
  items.push(el('div', { class: 'sub-h' }, 'Stabilizer'));
  items.push(slider({ label: 'Smoothness', min: 5, max: 80, step: 1, decimals: 0, get: () => stabStrength, set: (x) => (stabStrength = x), noCommit: true }));
  const sb = el('button', { class: 'primary wide-btn', onclick: async () => { if (await stabilizeClip(c, stabStrength)) renderInspector(); } }, 'Stabilize clip');
  items.push(sb, el('div', { class: 'muted small' }, 'Removes camera shake. Creates a steady copy (original stays in the Media Pool). Higher smoothness = steadier, slightly more zoom.'));
  // --- tracker ---
  items.push(el('div', { class: 'sub-h' }, 'Motion tracker'));
  const has = c.trackData && c.trackData.points && c.trackData.points.length > 1;
  items.push(el('button', { class: 'primary wide-btn', onclick: async () => {
    const area = await pickArea(c);
    if (!area) return;
    if (await trackClip(c, area)) renderInspector();
  } }, has ? 'Track again…' : 'Track an object…'));
  items.push(el('div', { class: 'muted small' }, 'Put the playhead where the object is visible, click the button, then drag a box around it. Nitvi follows it to the end of the clip.'));
  if (has) {
    const pts = c.trackData.points;
    items.push(el('div', { class: 'track-info' }, `✓ ${pts.length} frames tracked (${timecode(pts[0].t, store.fps)} → ${timecode(pts[pts.length - 1].t, store.fps)})`));
    const others = store.project.clips.filter((k) => k.id !== c.id && k.kind !== 'audio' && k.kind !== 'adjustment' && k.start < pts[pts.length - 1].t && k.start + k.duration > pts[0].t);
    const sel = el('select', {}, [el('option', { value: '' }, others.length ? 'Choose a clip…' : 'No overlapping clips'), ...others.map((k) => el('option', { value: k.id }, k.kind === 'title' ? 'Title: ' + k.title.text.split('\n')[0] : k.name))]);
    const attach = el('button', { onclick: () => {
      const t = store.clip(sel.value);
      if (!t) { toast('Choose a clip to attach'); return; }
      if (attachToTrack(t, c)) { liveCommit('attach to track'); engine.needsRender = true; toast(`${t.kind === 'title' ? 'Title' : t.name} now follows the tracked object`); }
      else toast('The clips do not overlap the tracked frames');
    } }, 'Attach');
    items.push(el('div', { class: 'field wide' }, el('label', {}, 'Make follow'), el('div', { style: { display: 'flex', gap: '6px' } }, sel, attach)));
    items.push(el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' } },
      el('button', { onclick: () => { const n = blurTrackedArea(c, 'blur'); if (n) { liveCommit('tracked blur'); engine.needsRender = true; toast('Blur added: it follows the tracked area'); } } }, 'Blur tracked area'),
      el('button', { onclick: () => { const n = blurTrackedArea(c, 'pixelate'); if (n) { liveCommit('tracked pixelate'); engine.needsRender = true; toast('Pixelation added: it follows the tracked area'); } } }, 'Pixelate (censor)'),
      el('button', { onclick: () => { delete c.trackData; liveCommit('clear track'); engine.needsRender = true; renderInspector(); } }, 'Clear track')));
  }
  // --- planar tracker / corner pin ---
  items.push(el('div', { class: 'sub-h' }, 'Planar tracker (screens, signs, walls)'));
  const hasPlane = c.planeData && c.planeData.points && c.planeData.points.length;
  items.push(el('button', { class: 'primary wide-btn', onclick: async () => {
    const corners = await pickCorners(c);
    if (!corners) return;
    if (await trackPlane(c, corners)) renderInspector();
  } }, hasPlane ? 'Track surface again…' : 'Track a surface (click 4 corners)…'));
  if (hasPlane) {
    const pts = c.planeData.points;
    items.push(el('div', { class: 'track-info', style: { color: '#b07cff' } }, `✓ Surface tracked over ${pts.length} frames`));
    const others = store.project.clips.filter((k) => k.id !== c.id && ['video', 'image', 'title', 'solid', 'compound'].includes(k.kind));
    const sel = el('select', {}, [el('option', { value: '' }, others.length ? 'Choose a clip…' : 'Add an image or video on a higher track'), ...others.map((k) => el('option', { value: k.id }, k.kind === 'title' ? 'Title: ' + k.title.text.split('\n')[0] : k.name))]);
    items.push(el('div', { class: 'field wide' }, el('label', {}, 'Pin onto it'), el('div', { style: { display: 'flex', gap: '6px' } }, sel,
      el('button', { onclick: () => {
        const t = store.clip(sel.value);
        if (!t) { toast('Choose a clip to pin'); return; }
        t.pinTo = c.id; liveCommit('corner pin'); engine.needsRender = true;
        toast(`${t.kind === 'title' ? 'Title' : t.name} is pinned onto the tracked surface`);
      } }, 'Pin'))));
    items.push(el('button', { onclick: () => { delete c.planeData; store.project.clips.forEach((k) => { if (k.pinTo === c.id) delete k.pinTo; }); liveCommit('clear plane'); engine.needsRender = true; renderInspector(); } }, 'Clear surface track'));
  }
  return section('Tracking & Stabilization', items, true);
}

// sections only shown in Pro mode
function advSec(s) { s.classList.add('adv'); return s; }

function speedSection(c) {
  const group = store.linked(c).filter((k) => k.kind === 'video' || k.kind === 'audio');
  return section('Speed', [
    slider({
      label: 'Speed', min: 0.1, max: 4, step: 0.01, scale: 100, decimals: 0, def: 1,
      get: () => c.props.speed || 1,
      set: (s) => {
        for (const k of group) {
          const span = k.duration * (k.props.speed || 1);
          k.props.speed = s;
          k.duration = span / s;
        }
      }
    }),
    el('div', { class: 'muted', style: { fontSize: '11px' } }, 'Changing speed changes the clip length on the timeline. Audio keeps its pitch.')
  ], false);
}

export function refreshInspector() {
  for (const f of refreshers) f();
}

export function initInspector() {
  store.on('selection', renderInspector);
  store.on('change', (label) => { if (!inspectorBusy) renderInspector(); });
  let last = 0;
  engine.on('time', () => {
    const now = performance.now();
    if (now - last > 80) { last = now; refreshInspector(); }
  });
  renderInspector();
}
