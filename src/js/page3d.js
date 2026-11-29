// 3D page: a Blender-style editor for the selected 3D Scene clip.
import { store } from './store.js';
import { engine } from './engine.js';
import { $, el, toast, contextMenu, isTyping, deepClone, uid } from './util.js';
import { THREE, SceneView, SHAPES, newObject, defaultScene, channelAt, setKey, environmentFor, onAssetsReady } from './three3d.js';
import { OrbitControls } from '../vendor/three/addons/controls/OrbitControls.js';
import { TransformControls } from '../vendor/three/addons/controls/TransformControls.js';
import { slider, section } from './inspector.js';

let gl, view, editCam, orbit, gizmo, grid, helpers, needs = true, built = false;
let selectedId = null, camView = false, mode = 'translate';

const sceneClip = () => {
  const sel = store.primaryClip(['scene3d']);
  if (sel) return sel;
  const t = store.ui.playhead;
  return store.project.clips.find((c) => c.kind === 'scene3d' && t >= c.start && t < c.start + c.duration) || store.project.clips.find((c) => c.kind === 'scene3d') || null;
};
const localT = (c) => Math.max(0, Math.min(c.duration, store.ui.playhead - c.start));
const selObj = (c) => c && c.scene.objects.find((o) => o.id === selectedId);
export const request3D = () => { needs = true; };

function build() {
  if (built) return;
  built = true;
  const canvas = $('#v3dCanvas');
  gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  gl.outputColorSpace = THREE.SRGBColorSpace;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  const env = environmentFor(gl);
  view = new SceneView();
  view.envTex = env;
  editCam = new THREE.PerspectiveCamera(45, 16 / 9, 0.05, 500);
  editCam.position.set(5, 4, 7);
  orbit = new OrbitControls(editCam, canvas);
  orbit.target.set(0, 0.5, 0);
  orbit.enableDamping = false;
  orbit.update();
  if (window.nitvi && window.nitvi.test) window.__v3d = { editCam, orbit };
  orbit.addEventListener('change', () => (needs = true));
  gizmo = new TransformControls(editCam, canvas);
  gizmo.addEventListener('dragging-changed', (e) => {
    orbit.enabled = !e.value && !camView;
    if (!e.value) store.commit('3d transform');
  });
  gizmo.addEventListener('objectChange', onGizmoChange);
  view.scene.add(gizmo.getHelper ? gizmo.getHelper() : gizmo);
  grid = new THREE.GridHelper(20, 20, 0x5a4870, 0x2c2538);
  grid.userData.helper = true;
  view.scene.add(grid);
  helpers = new THREE.Group();
  view.scene.add(helpers);
  // click to select
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4 || gizmo.dragging) return;
    pick(e);
  });
  new ResizeObserver(() => (needs = true)).observe(canvas.parentElement);
  onAssetsReady(() => { needs = true; engine.needsRender = true; });
  const loop = () => {
    requestAnimationFrame(loop);
    if (store.ui.page !== '3d' || !needs) return;
    needs = false;
    draw();
  };
  requestAnimationFrame(loop);
}

function pick(e) {
  const c = sceneClip();
  if (!c) return;
  const r = gl.domElement.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camView ? view.camera : editCam);
  const targets = [];
  view.nodes.forEach((en) => targets.push(en.node));
  helpers.children.forEach((h) => targets.push(h));
  const hit = ray.intersectObjects(targets, true)[0];
  let n = hit && hit.object;
  while (n && !n.userData.objId) n = n.parent;
  selectedId = n ? n.userData.objId : null;
  renderProps();
  needs = true;
}

function onGizmoChange() {
  const c = sceneClip(), o = selObj(c);
  if (!o) return;
  const n = view.nodes.get(o.id) && view.nodes.get(o.id).node;
  if (!n) return;
  const lt = localT(c);
  const pos = [n.position.x, n.position.y, n.position.z].map((v) => +v.toFixed(4));
  const rot = [n.rotation.x, n.rotation.y, n.rotation.z].map((v) => +THREE.MathUtils.radToDeg(v).toFixed(3));
  const sc = [n.scale.x, n.scale.y, n.scale.z].map((v) => +v.toFixed(4));
  // auto-key: channels that are already animated get a keyframe at the playhead; others change their base value
  for (const [ch, v] of [['pos', pos], ['rot', rot], ['scale', sc]]) {
    if (o.keys && o.keys[ch] && o.keys[ch].length) setKey(o, ch, lt, v); else o[ch] = v;
  }
  engine.needsRender = true;
  renderTransformFields();
}

function draw() {
  const wrap = $('#v3dWrap');
  const w = Math.max(2, wrap.clientWidth), h = Math.max(2, wrap.clientHeight);
  if (gl.domElement.width !== Math.round(w * devicePixelRatio)) { gl.setPixelRatio(devicePixelRatio); gl.setSize(w, h, false); }
  const c = sceneClip();
  $('#v3dEmpty').style.display = c ? 'none' : 'grid';
  if (!c) { gl.clear(); return; }
  const lt = localT(c);
  view.sync(c.scene, lt);
  view.scene.environment = c.scene.env !== false ? view.envTex : null;
  if (!view.scene.background) view.scene.background = new THREE.Color('#15111b');
  grid.visible = !camView;
  // light helpers (editor only)
  helpers.clear();
  for (const o of c.scene.objects) {
    if (o.type !== 'sun' && o.type !== 'point') continue;
    const p = channelAt(o.pos, o.keys && o.keys.pos, lt);
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshBasicMaterial({ color: o.type === 'sun' ? 0xffd27a : 0xffa860 }));
    m.position.set(p[0], p[1], p[2]);
    m.userData.objId = o.id;
    helpers.add(m);
  }
  helpers.visible = !camView;
  const o = selObj(c);
  const node = o && view.nodes.get(o.id) && view.nodes.get(o.id).node;
  if (node && !camView) { gizmo.attach(node); gizmo.setMode(mode); } else gizmo.detach();
  const cam = camView ? view.camera : editCam;
  cam.aspect = w / h; cam.updateProjectionMatrix();
  gl.render(view.scene, cam);
}

// ---------- actions ----------
function addObject(type, extra) {
  const c = sceneClip();
  if (!c) return;
  const o = newObject(type, extra);
  c.scene.objects.push(o);
  selectedId = o.id;
  store.commit('add 3d object');
  engine.needsRender = true; needs = true;
  renderProps();
}

async function importModel() {
  const p = await window.nitvi.open3dModel();
  if (!p) return;
  const name = p.split(/[\\/]/).pop();
  addObject('model', { name, params: { path: p } });
  toast(`Importing ${name}…`);
}

function duplicate() {
  const c = sceneClip(), o = selObj(c);
  if (!o) return;
  const k = deepClone(o);
  k.id = uid('obj'); k.name = o.name + ' copy'; k.pos = [o.pos[0] + 0.6, o.pos[1], o.pos[2] + 0.6];
  c.scene.objects.push(k);
  selectedId = k.id;
  store.commit('duplicate 3d'); engine.needsRender = true; needs = true; renderProps();
}

function remove() {
  const c = sceneClip(), o = selObj(c);
  if (!o) return;
  c.scene.objects = c.scene.objects.filter((x) => x !== o);
  selectedId = null;
  store.commit('delete 3d'); engine.needsRender = true; needs = true; renderProps();
}

function keyAll() {
  const c = sceneClip(), o = selObj(c);
  if (!o) { toast('Select an object first'); return; }
  const lt = localT(c);
  for (const ch of ['pos', 'rot', 'scale']) setKey(o, ch, lt, channelAt(o[ch], o.keys && o.keys[ch], lt));
  store.commit('3d keyframe'); renderProps();
  toast(`Keyframe at ${lt.toFixed(2)}s · move the playhead, change the object, press I again`);
}

function keyCamera() {
  const c = sceneClip();
  if (!c) return;
  const lt = localT(c);
  const pos = editCam.position.toArray().map((v) => +v.toFixed(3)), tgt = orbit.target.toArray().map((v) => +v.toFixed(3));
  const cam = c.scene.camera;
  if (cam.keys && cam.keys.pos && cam.keys.pos.length) { setKey(cam, 'pos', lt, pos); setKey(cam, 'target', lt, tgt); }
  else { cam.pos = pos; cam.target = tgt; }
  store.commit('3d camera'); engine.needsRender = true; needs = true; renderProps();
  toast('Render camera set to this view');
}

function animateCamera() {
  const c = sceneClip();
  if (!c) return;
  const lt = localT(c);
  const cam = c.scene.camera;
  setKey(cam, 'pos', lt, editCam.position.toArray().map((v) => +v.toFixed(3)));
  setKey(cam, 'target', lt, orbit.target.toArray().map((v) => +v.toFixed(3)));
  store.commit('3d camera key'); engine.needsRender = true; renderProps();
  toast('Camera keyframe added. Move the playhead, change the view, add another.');
}

function setMode(m) {
  mode = m;
  document.querySelectorAll('#tools3d .mode').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
  needs = true;
}

function toggleCamView() {
  camView = !camView;
  orbit.enabled = !camView;
  $('#btnCamView').classList.toggle('active', camView);
  needs = true;
}

function frameSelected() {
  const c = sceneClip(), o = selObj(c);
  const n = o && view.nodes.get(o.id) && view.nodes.get(o.id).node;
  const box = n ? new THREE.Box3().setFromObject(n) : null;
  const ctr = box && !box.isEmpty() ? box.getCenter(new THREE.Vector3()) : new THREE.Vector3(0, 0.5, 0);
  const size = box && !box.isEmpty() ? box.getSize(new THREE.Vector3()).length() : 3;
  const dir = editCam.position.clone().sub(orbit.target).normalize();
  orbit.target.copy(ctr);
  editCam.position.copy(ctr.clone().add(dir.multiplyScalar(Math.max(2, size * 1.8))));
  orbit.update(); needs = true;
}

// ---------- properties panel ----------
let tfRefs = [];
function vec3Field(label, get, set) {
  const inputs = [0, 1, 2].map((i) => {
    const n = el('input', { type: 'number', step: label === 'Rotation' ? 1 : 0.05 });
    n.addEventListener('keydown', (e) => e.stopPropagation());
    n.addEventListener('change', () => { const v = get().slice(); v[i] = +n.value; set(v); store.commit('3d field'); engine.needsRender = true; needs = true; });
    return n;
  });
  const refresh = () => { const v = get(); inputs.forEach((n, i) => { if (document.activeElement !== n) n.value = +(+v[i]).toFixed(3); }); };
  refresh();
  tfRefs.push(refresh);
  return el('div', { class: 'field v3' }, el('label', {}, label), el('div', { class: 'xyz' }, ...inputs.map((n, i) => el('span', {}, el('i', {}, 'XYZ'[i]), n))));
}

function renderTransformFields() { tfRefs.forEach((f) => f()); }

function renderProps() {
  const body = $('#props3d');
  if (!body) return;
  body.innerHTML = '';
  tfRefs = [];
  const c = sceneClip();
  if (!c) return;
  const lt = () => localT(c);
  // outliner
  const list = el('div', { class: 'outliner' });
  c.scene.objects.forEach((o) => {
    const eye = el('button', { class: 'mini', title: 'Show / hide', onclick: (e) => { e.stopPropagation(); o.visible = o.visible === false; store.commit('3d visible'); engine.needsRender = true; needs = true; renderProps(); } }, o.visible === false ? '◌' : '●');
    const anim = Object.values(o.keys || {}).some((k) => k.length) ? el('span', { class: 'anim', title: 'Animated' }, '◆') : null;
    list.appendChild(el('div', { class: 'ol-row' + (o.id === selectedId ? ' sel' : ''), onclick: () => { selectedId = o.id; needs = true; renderProps(); } },
      el('span', { class: 'ol-ico t-' + o.type }), el('span', { class: 'ol-name' }, o.name), anim, eye));
  });
  list.appendChild(el('div', { class: 'ol-row cam' + (selectedId === '__cam' ? ' sel' : ''), onclick: () => { selectedId = '__cam'; needs = true; renderProps(); } }, el('span', { class: 'ol-ico t-camera' }), el('span', { class: 'ol-name' }, 'Camera'), Object.values(c.scene.camera.keys || {}).some((k) => k.length) ? el('span', { class: 'anim' }, '◆') : null));
  body.appendChild(section('Outliner', [list], true));

  const o = selObj(c);
  if (o) {
    const name = el('input', { type: 'text', value: o.name, style: { width: '100%' } });
    name.addEventListener('keydown', (e) => e.stopPropagation());
    name.addEventListener('change', () => { o.name = name.value || o.name; store.commit('3d name'); renderProps(); });
    const at = (ch) => () => channelAt(o[ch], o.keys && o.keys[ch], lt());
    const put = (ch) => (v) => { if (o.keys && o.keys[ch] && o.keys[ch].length) setKey(o, ch, lt(), v); else o[ch] = v; };
    const items = [el('div', { class: 'field wide' }, el('label', {}, 'Name'), name), vec3Field('Location', at('pos'), put('pos')), vec3Field('Rotation', at('rot'), put('rot'))];
    if (o.type !== 'sun' && o.type !== 'point') items.push(vec3Field('Scale', at('scale'), put('scale')));
    const nk = Object.values(o.keys || {}).reduce((s, k) => s + k.length, 0);
    items.push(el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' } },
      el('button', { class: 'primary', onclick: keyAll }, '◆ Insert keyframe (I)'),
      nk ? el('button', { onclick: () => { o.keys = {}; store.commit('3d clear keys'); engine.needsRender = true; renderProps(); } }, `Clear ${nk} keys`) : null));
    body.appendChild(section('Object', items, true));
    if (o.type === 'sun' || o.type === 'point') {
      const col = el('input', { type: 'color', value: o.params.color });
      col.addEventListener('input', () => { o.params.color = col.value; engine.needsRender = true; needs = true; });
      col.addEventListener('change', () => store.commit('light color'));
      body.appendChild(section('Light', [
        slider({ label: 'Strength', min: 0, max: o.type === 'sun' ? 10 : 40, step: 0.1, get: () => o.params.intensity, set: (v) => { o.params.intensity = v; needs = true; } }),
        el('div', { class: 'field wide' }, el('label', {}, 'Color'), col)
      ], true));
    } else if (o.type !== 'model') {
      const M = o.material;
      const col = el('input', { type: 'color', value: M.color }), emi = el('input', { type: 'color', value: M.emissive || '#000000' });
      col.addEventListener('input', () => { M.color = col.value; engine.needsRender = true; needs = true; });
      emi.addEventListener('input', () => { M.emissive = emi.value; engine.needsRender = true; needs = true; });
      [col, emi].forEach((x) => x.addEventListener('change', () => store.commit('material')));
      const presets = { Plastic: [0, 0.4], Metal: [1, 0.25], Chrome: [1, 0.05], Gold: [1, 0.2, '#ffcc55'], Glass: [0, 0.02], Rubber: [0, 0.9] };
      const pre = el('div', { class: 'mat-presets' }, Object.entries(presets).map(([n, [m, r, c2]]) => el('button', { class: 'mini', onclick: () => { M.metalness = m; M.roughness = r; if (c2) M.color = c2; store.commit('material preset'); engine.needsRender = true; needs = true; renderProps(); } }, n)));
      const flags = el('div', { style: { display: 'flex', gap: '12px', margin: '4px 0' } },
        ...[['wireframe', 'Wireframe'], ['flat', 'Flat shading']].map(([k, l]) => { const cb = el('input', { type: 'checkbox' }); cb.checked = !!M[k]; cb.addEventListener('change', () => { M[k] = cb.checked; store.commit('material'); engine.needsRender = true; needs = true; }); return el('label', { style: { display: 'flex', gap: '4px' } }, cb, l); }));
      body.appendChild(section('Material', [
        pre,
        el('div', { class: 'field wide' }, el('label', {}, 'Base color'), col),
        slider({ label: 'Metallic', min: 0, max: 1, step: 0.01, get: () => M.metalness, set: (v) => { M.metalness = v; needs = true; } }),
        slider({ label: 'Roughness', min: 0, max: 1, step: 0.01, get: () => M.roughness, set: (v) => { M.roughness = v; needs = true; } }),
        el('div', { class: 'field wide' }, el('label', {}, 'Glow color'), emi),
        slider({ label: 'Glow strength', min: 0, max: 10, step: 0.1, get: () => M.emissiveIntensity ?? 1, set: (v) => { M.emissiveIntensity = v; needs = true; } }),
        flags
      ], true));
    }
    const shape = [];
    if (o.type === 'cube') shape.push(slider({ label: 'Bevel', min: 0, max: 0.45, step: 0.01, get: () => o.params.bevel || 0, set: (v) => { o.params.bevel = v; needs = true; } }));
    if (o.type === 'text') {
      const tx = el('input', { type: 'text', value: o.params.text, style: { width: '100%' } });
      tx.addEventListener('keydown', (e) => e.stopPropagation());
      tx.addEventListener('change', () => { o.params.text = tx.value; store.commit('3d text'); engine.needsRender = true; needs = true; });
      const fs = el('select', {}, el('option', { value: 'helvetiker' }, 'Helvetiker'), el('option', { value: 'optimer' }, 'Optimer'));
      fs.value = o.params.font || 'helvetiker';
      fs.addEventListener('change', () => { o.params.font = fs.value; store.commit('3d font'); engine.needsRender = true; needs = true; });
      shape.push(el('div', { class: 'field wide' }, el('label', {}, 'Text'), tx), el('div', { class: 'field wide' }, el('label', {}, 'Font'), fs),
        slider({ label: 'Depth', min: 0, max: 1.5, step: 0.01, get: () => o.params.depth, set: (v) => { o.params.depth = v; needs = true; } }),
        slider({ label: 'Bevel', min: 0, max: 0.1, step: 0.002, get: () => o.params.bevel, set: (v) => { o.params.bevel = v; needs = true; } }));
    }
    if (o.type === 'model') shape.push(el('div', { class: 'muted small' }, o.params.path || 'No file'));
    if (shape.length) body.appendChild(section('Shape', shape, true));
  } else if (selectedId === '__cam') {
    const cam = c.scene.camera;
    body.appendChild(section('Camera', [
      slider({ label: 'Lens (FOV)', min: 10, max: 100, step: 1, decimals: 0, get: () => cam.fov, set: (v) => { cam.fov = v; needs = true; } }),
      el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } },
        el('button', { class: 'primary', onclick: keyCamera }, 'Use current view'),
        el('button', { onclick: animateCamera }, '◆ Key camera here'),
        Object.values(cam.keys || {}).some((k) => k.length) ? el('button', { onclick: () => { cam.keys = {}; store.commit('cam keys'); engine.needsRender = true; renderProps(); } }, 'Clear camera keys') : null),
      el('div', { class: 'muted small' }, 'Orbit the viewport to a nice angle, then "Use current view". For a camera move, key the camera at two or more times.')
    ], true));
  }
  // scene settings
  const S = c.scene;
  const bgT = el('input', { type: 'checkbox' }); bgT.checked = S.bg === 'transparent';
  const bgC = el('input', { type: 'color', value: S.bg === 'transparent' ? '#101018' : S.bg });
  bgT.addEventListener('change', () => { S.bg = bgT.checked ? 'transparent' : bgC.value; store.commit('3d bg'); engine.needsRender = true; needs = true; });
  bgC.addEventListener('change', () => { if (!bgT.checked) { S.bg = bgC.value; store.commit('3d bg'); engine.needsRender = true; needs = true; } });
  const chk = (k, label) => { const cb = el('input', { type: 'checkbox' }); cb.checked = S[k] !== false; cb.addEventListener('change', () => { S[k] = cb.checked; store.commit('3d scene'); engine.needsRender = true; needs = true; }); return el('div', { class: 'field wide' }, el('label', {}, label), el('div', {}, cb)); };
  body.appendChild(section('Scene', [
    el('div', { class: 'field wide' }, el('label', {}, 'See-through bg'), el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, bgT, bgC)),
    slider({ label: 'Ambient light', min: 0, max: 3, step: 0.05, get: () => S.ambient ?? 0.6, set: (v) => { S.ambient = v; needs = true; } }),
    chk('env', 'Studio reflections'), chk('ground', 'Ground shadow'),
    el('div', { class: 'muted small' }, 'With a see-through background, the 3D scene sits on top of your video tracks below it.')
  ], false));
}

// ---------- init ----------
export function init3D() {
  const bar = $('#tools3d');
  const addBtn = el('button', { class: 'primary', onclick: (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    contextMenu(r.left, r.bottom + 4, [
      ...['cube', 'sphere', 'cylinder', 'cone', 'torus', 'pyramid', 'capsule', 'gem', 'hemisphere', 'ring3d', 'knot', 'heart3d', 'star3d', 'plane', 'text'].map((t) => ({ label: SHAPES[t], action: () => addObject(t) })),
      '-', { label: 'Sun light', action: () => addObject('sun') }, { label: 'Point light', action: () => addObject('point') },
      '-', { label: 'Import model (.glb / .gltf / .obj)…', action: importModel },
      { label: 'Get free 3D models online…', action: () => window.__openAssets && window.__openAssets('models', (p) => addObject('model', { name: p.split(/[\\/]/).pop(), params: { path: p } })) }
    ]);
  } }, '+ Add');
  const modeBtn = (m, label, key) => el('button', { class: 'mode toggle' + (m === mode ? ' active' : ''), 'data-mode': m, title: `${label} (${key})`, onclick: () => setMode(m) }, label);
  bar.append(addBtn,
    el('span', { class: 'sep' }), modeBtn('translate', 'Move', 'G'), modeBtn('rotate', 'Rotate', 'R'), modeBtn('scale', 'Scale', 'S'),
    el('span', { class: 'sep' }), el('button', { title: 'Duplicate (Shift+D)', onclick: duplicate }, 'Duplicate'), el('button', { title: 'Delete (X)', onclick: remove }, 'Delete'),
    el('button', { title: 'Insert keyframe for the selected object (I)', onclick: keyAll }, '◆ Key'),
    el('span', { style: { flex: 1 } }),
    el('button', { title: 'Frame selected (F)', onclick: frameSelected }, 'Frame'),
    el('button', { id: 'btnCamView', class: 'toggle', title: 'Look through the render camera (0)', onclick: toggleCamView }, '🎥 Camera view'),
    el('button', { title: 'Set the render camera to this view', onclick: keyCamera }, 'Set camera'));
  $('#v3dNew').addEventListener('click', () => {
    const c = store.addGenerated('scene3d', store.ui.playhead, { duration: 6, name: '3D Scene' });
    store.ui.selection = new Set([c.id]);
    store.commit('new 3d scene'); store.emit('selection');
    engine.needsRender = true; needs = true; renderProps();
  });
  // Blender-style shortcuts, only on the 3D page
  window.addEventListener('keydown', (e) => {
    if (store.ui.page !== '3d' || isTyping() || document.querySelector('.modal-back')) return;
    const k = e.key;
    const map = { g: () => setMode('translate'), r: () => setMode('rotate'), s: () => setMode('scale'), x: remove, Delete: remove, i: keyAll, 0: toggleCamView, f: frameSelected, Escape: () => { selectedId = null; renderProps(); needs = true; } };
    if (e.shiftKey && (k === 'D' || k === 'd')) { e.preventDefault(); e.stopImmediatePropagation(); duplicate(); return; }
    const fn = !e.ctrlKey && !e.altKey && !e.shiftKey && (map[k] || map[k.toLowerCase()]);
    if (fn) { e.preventDefault(); e.stopImmediatePropagation(); fn(); }
  }, true);
  store.on('page', (p) => { if (p === '3d') { build(); needs = true; renderProps(); } });
  store.on('selection', () => { if (store.ui.page === '3d') { needs = true; renderProps(); } });
  store.on('change', (label) => { if (store.ui.page === '3d') { needs = true; if (!/^3d|material|light|cam/.test(label || '')) renderProps(); } });
  engine.on('time', () => { if (store.ui.page === '3d') { needs = true; renderTransformFields(); } });
}
