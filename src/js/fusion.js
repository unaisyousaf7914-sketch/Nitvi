// Fusion page: node-based view of a clip's compositing chain (MediaIn -> Transform -> effects -> Color -> MediaOut).
import { store, defaultGrade } from './store.js';
import { engine } from './engine.js';
import { $, el, toast, clamp, uid } from './util.js';
import { VIDEO_FX, defaultParams, addEffect, withDefaults } from './fx.js';
import { slider, selectField, section } from './inspector.js';

const CAT_COLOR = {
  'Blur & Sharpen': '#5b8cff', Light: '#ffb13d', Keying: '#2fbf71', Stylize: '#c05bff', 'Film Look': '#b0895b',
  Lens: '#3fc8d8', Transform: '#ff7a3d', Color: '#ff3d6b', Compositing: '#ffd27a', io: '#8a8f9e', grade: '#ff3d6b', xf: '#ff7a3d'
};

let view = { x: 0, y: 0, z: 1 };
let selected = 'in';
let clipId = null;

function target() {
  const sel = store.primaryClip(['video', 'image', 'title', 'solid', 'adjustment', 'compound']);
  if (sel) return sel;
  return store.topVideoClipAt(store.ui.playhead);
}

// The chain shown as nodes
function nodesFor(c) {
  const nodes = [{ id: 'in', label: 'MediaIn', sub: c.kind === 'title' ? 'Text+' : c.kind === 'solid' ? 'Background' : c.name, cat: 'io', fixed: true }];
  if (c.kind !== 'adjustment') nodes.push({ id: 'xf', label: 'Transform', sub: 'Position · Zoom · Angle', cat: 'xf', fixed: true });
  (c.fx || []).forEach((f) => {
    const d = VIDEO_FX[f.type];
    if (d) nodes.push({ id: f.id, label: f.type === 'merge' ? 'Merge' : d.name, sub: f.type === 'merge' ? (f.params.mode === 'under' ? 'Background input' : 'Foreground input') : d.cat, cat: d.cat, fx: f });
  });
  nodes.push({ id: 'cc', label: 'ColorCorrector', sub: 'Grade', cat: 'grade', fixed: true });
  nodes.push({ id: 'out', label: 'MediaOut', sub: 'To timeline', cat: 'io', fixed: true });
  c.nodePos = c.nodePos || {};
  nodes.forEach((n, i) => { if (!c.nodePos[n.id]) c.nodePos[n.id] = { x: 40 + i * 190, y: 90 + (i % 2) * 24 }; });
  return nodes;
}

function render() {
  const wrap = $('#fusionCanvas');
  if (!wrap) return;
  const c = target();
  clipId = c && c.id;
  $('#fusionTitle').textContent = c ? `Fusion — ${c.kind === 'title' ? 'Title' : c.name}` : 'Fusion';
  const world = $('#fusionWorld');
  world.innerHTML = '';
  world.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.z})`;
  if (!c) {
    world.appendChild(el('div', { class: 'fu-empty' }, 'Select a clip on the Edit page (or move the playhead over one) to see its node tree.'));
    renderInspector(null, null);
    return;
  }
  const nodes = nodesFor(c);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'fu-wires');
  svg.setAttribute('width', '6000'); svg.setAttribute('height', '3000');
  world.appendChild(svg);
  const W = 150, H = 54;
  // second inputs of Merge nodes
  const extras = [];
  for (const nd of nodes) {
    if (!nd.fx || nd.fx.type !== 'merge') continue;
    const id = nd.id + '_in';
    const mp = c.nodePos[nd.id];
    if (!c.nodePos[id]) c.nodePos[id] = { x: mp.x, y: mp.y + 120 };
    const m = store.media(nd.fx.params.media);
    extras.push({ id, label: 'MediaIn 2', sub: m ? m.name : 'Choose an input…', cat: 'io', fixed: true, inputOf: nd });
  }
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = c.nodePos[nodes[i].id], b = c.nodePos[nodes[i + 1].id];
    const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x, y2 = b.y + H / 2;
    const dx = Math.max(40, Math.abs(x2 - x1) / 2);
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`);
    const off = nodes[i + 1].fx && nodes[i + 1].fx.enabled === false;
    p.setAttribute('class', 'fu-wire' + (off ? ' off' : ''));
    svg.appendChild(p);
  }
  for (const x of extras) {
    const a = c.nodePos[x.id], b = c.nodePos[x.inputOf.id];
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', `M${a.x + W / 2},${a.y} C${a.x + W / 2},${a.y - 40} ${b.x + W / 2},${b.y + H + 40} ${b.x + W / 2},${b.y + H}`);
    p.setAttribute('class', 'fu-wire merge');
    svg.appendChild(p);
  }
  for (const n of [...nodes, ...extras]) {
    const pos = c.nodePos[n.id];
    const off = n.fx && n.fx.enabled === false;
    const node = el('div', {
      class: 'fu-node' + (selected === n.id ? ' sel' : '') + (off ? ' off' : '') + (n.fixed ? ' fixed' : ''),
      style: { left: pos.x + 'px', top: pos.y + 'px', '--nc': CAT_COLOR[n.cat] || '#888' },
      title: n.fx ? 'Click to edit · Double-click to bypass · Delete to remove' : 'Click to edit'
    },
      el('i', { class: 'port in' }), el('i', { class: 'port out' }),
      el('b', {}, n.label), el('span', {}, off ? 'Bypassed' : n.sub));
    node.addEventListener('mousedown', (e) => {
      e.stopPropagation();
      selected = n.id;
      const sx = e.clientX, sy = e.clientY, ox = pos.x, oy = pos.y;
      let moved = false;
      const mv = (ev) => {
        moved = true;
        pos.x = Math.round(ox + (ev.clientX - sx) / view.z);
        pos.y = Math.round(oy + (ev.clientY - sy) / view.z);
        render();
      };
      const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); if (moved) store.commit('node move'); else render(); };
      window.addEventListener('mousemove', mv);
      window.addEventListener('mouseup', up);
    });
    node.addEventListener('dblclick', () => { if (n.fx) { n.fx.enabled = n.fx.enabled === false; engine.needsRender = true; store.commit('bypass node'); render(); } });
    world.appendChild(node);
  }
  const selN = nodes.find((n) => n.id === selected) || extras.find((x) => x.id === selected);
  renderInspector(c, selN && selN.inputOf ? selN.inputOf : selN || nodes[0]);
}

function renderInspector(c, n) {
  const body = $('#fusionInspector');
  body.innerHTML = '';
  if (!c || !n) { body.appendChild(el('div', { class: 'muted pad' }, 'No node selected.')); return; }
  const commit = (label) => store.commit(label);
  if (n.id === 'in') {
    body.appendChild(section('MediaIn', [
      el('div', { class: 'muted small' }, 'The source picture of this clip. Effects you add are applied left to right, then the color grade, then the result goes to MediaOut (the timeline).'),
      el('div', { class: 'field wide' }, el('label', {}, 'Clip'), el('span', {}, c.kind === 'title' ? c.title.text : c.name)),
      el('div', { class: 'field wide' }, el('label', {}, 'Type'), el('span', {}, c.kind))
    ]));
  } else if (n.id === 'xf') {
    const p = (name, label, min, max, step, extra = {}) => slider({ label, min, max, step, def: name === 'scale' ? 1 : name === 'opacity' ? 1 : 0, get: () => store.propAt(c, name, store.ui.playhead), set: (v) => store.setProp(c, name, v), kf: { clip: c, prop: name }, ...extra });
    const { width: W, height: H } = store.project.settings;
    body.appendChild(section('Transform', [
      p('x', 'Center X', -W, W, 1, { decimals: 0 }), p('y', 'Center Y', -H, H, 1, { decimals: 0 }),
      p('scale', 'Size', 0.05, 5, 0.01, { scale: 100, decimals: 1 }), p('rotation', 'Angle', -180, 180, 0.1, { decimals: 1 }),
      p('opacity', 'Blend', 0, 1, 0.01, { scale: 100, decimals: 0 })
    ]));
  } else if (n.id === 'cc') {
    if (!c.grade) c.grade = defaultGrade();
    const g = c.grade;
    const s = (label, key, min, max, step, def, extra = {}) => slider({ label, min, max, step, def, get: () => g[key], set: (v) => (g[key] = v), ...extra });
    body.appendChild(section('ColorCorrector', [
      s('Exposure', 'exposure', -4, 4, 0.01, 0), s('Contrast', 'contrast', 0, 2.5, 0.01, 1), s('Saturation', 'saturation', 0, 2.5, 0.01, 1, { scale: 100, decimals: 0 }),
      s('Temperature', 'temperature', -100, 100, 0.5, 0), s('Tint', 'tint', -100, 100, 0.5, 0), s('Hue', 'hue', -180, 180, 0.5, 0),
      el('button', { class: 'wide-btn', onclick: () => window.__setPage('color') }, 'Open full Color page (wheels, curves, LUTs)')
    ]));
  } else if (n.id === 'out') {
    body.appendChild(section('MediaOut', [el('div', { class: 'muted small' }, 'The finished picture of this node tree, placed on the timeline. Render it on the Deliver page.')]));
  } else if (n.fx) {
    const fx = withDefaults(n.fx);
    const d = VIDEO_FX[fx.type];
    const rows = [];
    const en = el('input', { type: 'checkbox' });
    en.checked = fx.enabled !== false;
    en.addEventListener('change', () => { fx.enabled = en.checked; engine.needsRender = true; commit('bypass'); render(); });
    rows.push(el('div', { class: 'field wide' }, el('label', {}, 'Enabled'), el('div', {}, en)));
    for (const [k, p] of Object.entries(d.params)) {
      if (p.type === 'color') {
        const ci = el('input', { type: 'color', value: fx.params[k] });
        ci.addEventListener('input', () => { fx.params[k] = ci.value; engine.needsRender = true; });
        ci.addEventListener('change', () => commit('node param'));
        rows.push(el('div', { class: 'field wide' }, el('label', {}, p.label), ci));
      } else if (p.type === 'media') {
        rows.push(selectField(p.label, [['', 'Choose from Media Pool…'], ...store.project.media.filter((m) => m.type !== 'audio').map((m) => [m.id, m.name])], () => fx.params[k], (v) => { fx.params[k] = v; render(); }));
      } else if (p.type === 'select') rows.push(selectField(p.label, p.options, () => fx.params[k], (v) => (fx.params[k] = v)));
      else if (p.type === 'bool') {
        const b = el('input', { type: 'checkbox' });
        b.checked = !!fx.params[k];
        b.addEventListener('change', () => { fx.params[k] = b.checked; engine.needsRender = true; commit('node param'); });
        rows.push(el('div', { class: 'field wide' }, el('label', {}, p.label), el('div', {}, b)));
      } else rows.push(slider({ label: p.label, min: p.min, max: p.max, step: p.step, def: p.def, get: () => fx.params[k], set: (v) => (fx.params[k] = v) }));
    }
    rows.push(el('div', { style: { display: 'flex', gap: '6px', marginTop: '8px' } },
      el('button', { onclick: () => { Object.assign(fx.params, defaultParams(fx.type)); engine.needsRender = true; commit('reset node'); render(); } }, 'Reset'),
      el('button', { onclick: () => removeSelected() }, 'Delete node')));
    body.appendChild(section(d.name, rows));
  }
}

function removeSelected() {
  const c = store.clip(clipId);
  if (!c || !c.fx) return;
  const i = c.fx.findIndex((f) => f.id === selected);
  if (i < 0) return;
  c.fx.splice(i, 1);
  selected = 'out';
  engine.needsRender = true;
  store.commit('delete node');
  render();
}

function addTool(type) {
  const c = target();
  if (!c) { toast('Select a clip first'); return; }
  if (!addEffect(c, type)) return;
  const fx = c.fx[c.fx.length - 1];
  // insert visually before ColorCorrector: shift the last nodes right
  c.nodePos = c.nodePos || {};
  const cc = c.nodePos.cc, out = c.nodePos.out;
  if (cc) { c.nodePos[fx.id] = { x: cc.x, y: cc.y }; cc.x += 190; if (out) out.x += 190; }
  selected = fx.id;
  store.commit('add node');
  render();
}

// Shift+Space tool search, like Fusion's "Select Tool" dialog
function toolSearch() {
  const box = el('div', { class: 'fu-search' });
  const input = el('input', { type: 'text', placeholder: 'Search tools…' });
  const list = el('div', { class: 'fu-list' });
  let items = [], idx = 0;
  const fill = () => {
    const q = input.value.toLowerCase();
    items = Object.entries(VIDEO_FX).filter(([t, d]) => !q || d.name.toLowerCase().includes(q) || d.cat.toLowerCase().includes(q) || t.includes(q));
    idx = 0;
    list.innerHTML = '';
    items.forEach(([t, d], i) => list.appendChild(el('div', { class: i === idx ? 'on' : '', onmousedown: (e) => { e.preventDefault(); close(); addTool(t); } }, el('b', {}, d.name), el('span', { class: 'muted' }, d.cat))));
  };
  const close = () => box.remove();
  input.addEventListener('input', fill);
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      idx = clamp(idx + (e.key === 'ArrowDown' ? 1 : -1), 0, items.length - 1);
      [...list.children].forEach((n, i) => n.classList.toggle('on', i === idx));
      e.preventDefault();
    }
    if (e.key === 'Enter' && items[idx]) { close(); addTool(items[idx][0]); }
  });
  input.addEventListener('blur', () => setTimeout(close, 150));
  box.append(input, list);
  $('#fusionPanel').appendChild(box);
  fill();
  input.focus();
}

export function initFusion() {
  const canvas = $('#fusionCanvas');
  // toolbar
  const bar = $('#fusionTools');
  const quick = [['merge', 'Merge'], ['blur', 'Blur'], ['glow', 'Glow'], ['chromakey', 'Keyer'], ['mask', 'Mask'], ['shadow', 'Shadow'], ['motionblur', 'Motion Blur'], ['tint', 'Tint'], ['glitch', 'Glitch'], ['shake', 'Shake']];
  for (const [t, label] of quick) bar.appendChild(el('button', { class: 'fu-tool', style: { '--nc': CAT_COLOR[VIDEO_FX[t].cat] }, title: VIDEO_FX[t].desc, onclick: () => addTool(t) }, label));
  bar.appendChild(el('button', { class: 'fu-tool all', title: 'All tools (Shift+Space)', onclick: toolSearch }, 'All tools…'));
  bar.appendChild(el('span', { style: { flex: 1 } }));
  bar.appendChild(el('button', { class: 'mini', title: 'Fit nodes', onclick: () => { view = { x: 0, y: 0, z: 1 }; render(); } }, 'Reset view'));
  // pan & zoom
  canvas.addEventListener('mousedown', (e) => {
    if (e.target.closest('.fu-node')) return;
    const sx = e.clientX, sy = e.clientY, ox = view.x, oy = view.y;
    canvas.classList.add('panning');
    const mv = (ev) => { view.x = ox + ev.clientX - sx; view.y = oy + ev.clientY - sy; $('#fusionWorld').style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.z})`; };
    const up = () => { canvas.classList.remove('panning'); window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); };
    window.addEventListener('mousemove', mv);
    window.addEventListener('mouseup', up);
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const z = clamp(view.z * (e.deltaY < 0 ? 1.1 : 1 / 1.1), 0.3, 2.5);
    view.x = mx - ((mx - view.x) * z) / view.z;
    view.y = my - ((my - view.y) * z) / view.z;
    view.z = z;
    $('#fusionWorld').style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.z})`;
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); toolSearch(); });
  window.addEventListener('keydown', (e) => {
    if (store.ui.page !== 'fusion' || document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
    if (e.key === ' ' && e.shiftKey) { e.preventDefault(); e.stopPropagation(); toolSearch(); }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); removeSelected(); }
  }, true);
  store.on('page', (p) => { if (p === 'fusion') render(); });
  store.on('selection', () => { if (store.ui.page === 'fusion') { selected = 'in'; render(); } });
  store.on('change', (label) => { if (store.ui.page === 'fusion' && !['node move', 'node param'].includes(label)) render(); });
  let last = null;
  engine.on('time', () => { if (store.ui.page !== 'fusion') return; const c = target(); if ((c && c.id) !== last) { last = c && c.id; selected = 'in'; render(); } });
}
