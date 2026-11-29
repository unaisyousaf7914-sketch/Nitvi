// 3D scenes: data model, animation, and rendering with three.js (vendored, MIT).
// A "scene3d" clip holds c.scene = { objects, camera, bg, ambient, env, ground }.
import * as THREE from '../vendor/three/three.module.js';
import { RoundedBoxGeometry } from '../vendor/three/addons/geometries/RoundedBoxGeometry.js';
import { TextGeometry } from '../vendor/three/addons/geometries/TextGeometry.js';
import { FontLoader } from '../vendor/three/addons/loaders/FontLoader.js';
import { GLTFLoader } from '../vendor/three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from '../vendor/three/addons/loaders/OBJLoader.js';
import { RoomEnvironment } from '../vendor/three/addons/environments/RoomEnvironment.js';
import { uid, mediaUrl } from './util.js';

export { THREE };

// ---------------- data model ----------------
export const SHAPES = {
  cube: 'Cube', sphere: 'Sphere', cylinder: 'Cylinder', cone: 'Cone', torus: 'Torus', plane: 'Plane', text: '3D Text', model: 'Model',
  pyramid: 'Pyramid', capsule: 'Capsule', gem: 'Gem', hemisphere: 'Dome', ring3d: 'Ring', knot: 'Knot', heart3d: 'Heart', star3d: 'Star',
  sun: 'Sun light', point: 'Point light'
};
const COLORS = ['#ff3d6b', '#7b2ff7', '#ffb13d', '#2fbf71', '#4f8cff', '#e8e8ee'];

export function newObject(type, extra = {}) {
  const isLight = type === 'sun' || type === 'point';
  const o = {
    id: uid('obj'), type, name: SHAPES[type] || type, visible: true,
    pos: isLight ? (type === 'sun' ? [3, 5, 4] : [0, 2, 1.5]) : [0, type === 'plane' ? 0.001 : 0.5, 0],
    rot: type === 'plane' ? [-90, 0, 0] : [0, 0, 0],
    scale: [1, 1, 1],
    params: {},
    material: { color: COLORS[Math.floor(Math.random() * COLORS.length)], metalness: 0.1, roughness: 0.4, emissive: '#000000', emissiveIntensity: 1, wireframe: false, flat: false },
    keys: {}
  };
  if (type === 'cube') o.params.bevel = 0.06;
  if (type === 'text') { o.params = { text: 'NITVI', depth: 0.25, bevel: 0.02, font: 'helvetiker' }; o.material.color = '#ffd27a'; o.material.metalness = 0.8; o.material.roughness = 0.25; o.pos = [0, 0.6, 0]; }
  if (type === 'sun') o.params = { intensity: 2.5, color: '#ffffff' };
  if (type === 'point') o.params = { intensity: 6, color: '#ffd9a8', distance: 12 };
  if (type === 'plane') { o.scale = [3, 3, 3]; o.material.color = '#2a2433'; o.material.roughness = 0.8; }
  const { material, params, ...rest } = extra;
  Object.assign(o, rest);
  if (material) Object.assign(o.material, material);
  if (params) Object.assign(o.params, params);
  return o;
}

export function defaultScene() {
  return {
    bg: 'transparent', ambient: 0.6, env: true, ground: true,
    camera: { fov: 40, pos: [3.2, 2.2, 5.2], target: [0, 0.5, 0], keys: {} },
    objects: [newObject('cube', { material: { color: '#ff3d6b', metalness: 0.2, roughness: 0.35, emissive: '#000000', emissiveIntensity: 1, wireframe: false, flat: false } }), newObject('sun')]
  };
}

// keyframes: keys[channel] = [{ t (clip-local seconds), v: [x,y,z] }]
export function channelAt(base, keys, lt) {
  if (!keys || !keys.length) return base;
  if (lt <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (lt >= last.t) return last.v;
  let i = 0;
  while (i < keys.length - 2 && lt > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1];
  const u = (lt - a.t) / Math.max(1e-6, b.t - a.t), e = u * u * (3 - 2 * u);
  return a.v.map((x, k) => x + (b.v[k] - x) * e);
}

export function setKey(target, channel, lt, v) {
  target.keys = target.keys || {};
  const list = target.keys[channel] = target.keys[channel] || [];
  const ex = list.find((k) => Math.abs(k.t - lt) < 1 / 60);
  if (ex) ex.v = v.slice(); else list.push({ t: lt, v: v.slice() });
  list.sort((a, b) => a.t - b.t);
}

// ---------------- shared resources ----------------
const fonts = {};
const fontLoader = new FontLoader();
function getFont(name) {
  if (fonts[name]) return fonts[name];
  fonts[name] = { font: null, promise: null };
  const loaders = { helvetiker: () => import('../vendor/three/fonts/helvetiker_bold.js'), optimer: () => import('../vendor/three/fonts/optimer_bold.js') };
  fonts[name].promise = (loaders[name] || loaders.helvetiker)().then((mod) => mod.default).then((j) => {
    fonts[name].font = fontLoader.parse(j);
    onAsyncReady();
    return fonts[name].font;
  });
  return fonts[name];
}

const models = new Map(); // path -> { object, promise, error }
function getModel(path) {
  let m = models.get(path);
  if (m) return m;
  m = { object: null, error: null };
  const url = mediaUrl(path);
  const ext = path.split('.').pop().toLowerCase();
  m.promise = new Promise((resolve) => {
    const done = (obj) => {
      // normalize: center on the ground and fit inside ~2 units
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
      const k = 2 / Math.max(size.x, size.y, size.z, 1e-6);
      const wrap = new THREE.Group();
      obj.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));
      wrap.add(obj);
      wrap.scale.setScalar(k);
      wrap.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
      m.object = wrap;
      onAsyncReady();
      resolve(wrap);
    };
    const fail = (e) => { m.error = String(e && e.message || e); onAsyncReady(); resolve(null); };
    if (ext === 'obj') new OBJLoader().load(url, done, undefined, fail);
    else {
      // textures/.bin next to a .gltf are resolved relative to the file's folder
      const gl = new GLTFLoader();
      gl.setResourcePath(mediaUrl(path.replace(/[^\\/]+$/, '')));
      gl.load(url, (g) => done(g.scene), undefined, fail);
    }
  });
  models.set(path, m);
  return m;
}

let asyncListeners = [];
export function onAssetsReady(f) { asyncListeners.push(f); }
function onAsyncReady() { asyncListeners.forEach((f) => f()); }

// wait until fonts/models used by a scene are loaded (used before exporting a frame)
export async function sceneReady(scene) {
  const waits = [];
  for (const o of scene.objects) {
    if (o.type === 'text') waits.push(getFont(o.params.font || 'helvetiker').promise);
    if (o.type === 'model' && o.params.path) waits.push(getModel(o.params.path).promise);
  }
  await Promise.all(waits);
}

// ---------------- building three.js objects ----------------
function geometryFor(o) {
  switch (o.type) {
    case 'cube': return o.params.bevel > 0 ? new RoundedBoxGeometry(1, 1, 1, 4, Math.min(0.49, o.params.bevel)) : new THREE.BoxGeometry(1, 1, 1);
    case 'sphere': return new THREE.SphereGeometry(0.6, 48, 32);
    case 'cylinder': return new THREE.CylinderGeometry(0.5, 0.5, 1, 48);
    case 'cone': return new THREE.ConeGeometry(0.6, 1.2, 48);
    case 'torus': return new THREE.TorusGeometry(0.5, 0.18, 32, 96);
    case 'plane': return new THREE.PlaneGeometry(1, 1);
    case 'pyramid': return new THREE.ConeGeometry(0.7, 1.1, 4, 1).rotateY(Math.PI / 4);
    case 'capsule': return new THREE.CapsuleGeometry(0.35, 0.6, 12, 32);
    case 'gem': return new THREE.IcosahedronGeometry(0.6, 0);
    case 'hemisphere': return new THREE.SphereGeometry(0.6, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2);
    case 'ring3d': return new THREE.TorusGeometry(0.5, 0.06, 16, 96);
    case 'knot': return new THREE.TorusKnotGeometry(0.4, 0.13, 160, 24);
    case 'heart3d': case 'star3d': case 'doodle': {
      // extrude a 2D outline (points normalised to -0.5..0.5) into a solid
      let pts = o.params.points;
      if (o.type === 'heart3d') pts = Array.from({ length: 64 }, (_, i) => { const t = (i / 64) * Math.PI * 2; return [16 * Math.sin(t) ** 3 / 34, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 34]; });
      if (o.type === 'star3d') pts = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.22 : 0.5; return [Math.cos(a) * r, Math.sin(a) * r]; });
      if (!pts || pts.length < 3) return null;
      const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
      const soft = o.params.soft !== false && o.type === 'doodle' ? 0.12 : 0.04;
      const g = new THREE.ExtrudeGeometry(shape, { depth: o.params.depth ?? 0.25, bevelEnabled: true, bevelThickness: soft, bevelSize: soft * 0.8, bevelSegments: o.params.soft === false ? 1 : 8, curveSegments: 16 });
      g.computeBoundingBox();
      const bb = g.boundingBox;
      g.translate(-(bb.max.x + bb.min.x) / 2, -(bb.max.y + bb.min.y) / 2, -(bb.max.z + bb.min.z) / 2);
      return g;
    }
    case 'text': {
      const f = getFont(o.params.font || 'helvetiker').font;
      if (!f) return null;
      const g = new TextGeometry(String(o.params.text || ' '), { font: f, size: 0.6, depth: o.params.depth ?? 0.25, curveSegments: 10, bevelEnabled: (o.params.bevel || 0) > 0, bevelThickness: o.params.bevel || 0.02, bevelSize: (o.params.bevel || 0.02) * 0.8, bevelSegments: 4 });
      g.computeBoundingBox();
      const bb = g.boundingBox;
      g.translate(-(bb.max.x + bb.min.x) / 2, -(bb.max.y + bb.min.y) / 2, -(bb.max.z + bb.min.z) / 2);
      return g;
    }
    default: return null;
  }
}

function materialFor(m) {
  return new THREE.MeshStandardMaterial({
    color: m.color, metalness: m.metalness, roughness: m.roughness, emissive: m.emissive || '#000000',
    emissiveIntensity: m.emissiveIntensity ?? 1, wireframe: !!m.wireframe, flatShading: !!m.flat, side: THREE.DoubleSide
  });
}

// structural signature: anything that needs a new mesh (not transforms / animation)
const sigOf = (o) => JSON.stringify([o.type, o.params, o.type === 'model' || !o.material ? null : [o.material.wireframe, o.material.flat]]);

export class SceneView {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 500);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x404050, 0.6);
    this.scene.add(this.hemi);
    this.groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.35 }));
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.receiveShadow = true;
    this.groundMesh.userData.helper = true;
    this.scene.add(this.groundMesh);
    this.nodes = new Map(); // object id -> { node, sig }
  }

  // update the three.js scene from data at clip-local time lt
  sync(data, lt) {
    const S = this.scene;
    this.hemi.intensity = data.ambient ?? 0.6;
    this.groundMesh.visible = data.ground !== false;
    S.background = data.bg && data.bg !== 'transparent' ? new THREE.Color(data.bg) : null;
    const live = new Set();
    for (const o of data.objects) {
      live.add(o.id);
      let entry = this.nodes.get(o.id);
      const sig = sigOf(o);
      if (!entry || entry.sig !== sig || (o.type === 'model' && !entry.loaded) || (o.type === 'text' && !entry.loaded)) {
        if (entry) { S.remove(entry.node); dispose(entry.node); }
        entry = { node: this.build(o), sig, loaded: false };
        entry.loaded = o.type === 'model' ? !!(entry.node.userData.ready) : o.type === 'text' ? !!entry.node.isMesh : true;
        entry.node.userData.objId = o.id;
        S.add(entry.node);
        this.nodes.set(o.id, entry);
      }
      const n = entry.node;
      const p = channelAt(o.pos, o.keys && o.keys.pos, lt), r = channelAt(o.rot, o.keys && o.keys.rot, lt), sc = channelAt(o.scale, o.keys && o.keys.scale, lt);
      n.position.set(p[0], p[1], p[2]);
      n.rotation.set(THREE.MathUtils.degToRad(r[0]), THREE.MathUtils.degToRad(r[1]), THREE.MathUtils.degToRad(r[2]));
      if (o.type !== 'sun' && o.type !== 'point') n.scale.set(sc[0], sc[1], sc[2]);
      n.visible = o.visible !== false;
      // live material / light values (no rebuild needed)
      if (n.isLight) { n.intensity = o.params.intensity; n.color.set(o.params.color); if (n.isPointLight) n.distance = o.params.distance || 0; }
      else if (o.type !== 'model' && o.material) n.traverse((m) => { if (m.isMesh && m.material && m.material.isMeshStandardMaterial) { const M = o.material; m.material.color.set(M.color); m.material.metalness = M.metalness; m.material.roughness = M.roughness; m.material.emissive.set(M.emissive || '#000000'); m.material.emissiveIntensity = M.emissiveIntensity ?? 1; } });
    }
    for (const [id, e] of this.nodes) if (!live.has(id)) { S.remove(e.node); dispose(e.node); this.nodes.delete(id); }
    // camera
    const cam = data.camera;
    const cp = channelAt(cam.pos, cam.keys && cam.keys.pos, lt), ct = channelAt(cam.target, cam.keys && cam.keys.target, lt);
    this.camera.fov = cam.fov || 40;
    this.camera.position.set(cp[0], cp[1], cp[2]);
    this.camera.lookAt(ct[0], ct[1], ct[2]);
    this.camera.updateProjectionMatrix();
  }

  build(o) {
    if (o.type === 'sun') {
      const l = new THREE.DirectionalLight(o.params.color, o.params.intensity);
      l.castShadow = true;
      l.shadow.mapSize.set(2048, 2048);
      Object.assign(l.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 40 });
      l.shadow.bias = -0.0005;
      return l;
    }
    if (o.type === 'point') { const l = new THREE.PointLight(o.params.color, o.params.intensity, o.params.distance || 0); l.castShadow = true; return l; }
    if (o.type === 'model') {
      const g = new THREE.Group();
      if (o.params.path) {
        const m = getModel(o.params.path);
        if (m.object) { g.add(m.object.clone(true)); g.userData.ready = true; }
      }
      return g;
    }
    const geo = geometryFor(o);
    if (!geo) return new THREE.Group(); // font still loading
    const mesh = new THREE.Mesh(geo, materialFor(o.material));
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }
}

function dispose(n) {
  n.traverse((m) => {
    if (m.geometry && !m.userData.shared) m.geometry.dispose();
    if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose && x.dispose());
  });
}

// ---------------- offscreen renderer for timeline clips ----------------
let R = null;
function renderer() {
  if (R) return R;
  const canvas = document.createElement('canvas');
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  gl.outputColorSpace = THREE.SRGBColorSpace;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  const pmrem = new THREE.PMREMGenerator(gl);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  R = { gl, envTex, views: new Map(), outs: new Map() };
  return R;
}

export function environmentFor(gl) {
  const pmrem = new THREE.PMREMGenerator(gl);
  return pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
}

// Render a 3D clip to its own 2D canvas (so several 3D clips in one frame don't overwrite each other)
export function render3D(c, key, lt, w, h) {
  const r = renderer();
  let view = r.views.get(key);
  if (!view) { view = new SceneView(); r.views.set(key, view); }
  view.sync(c.scene, lt);
  view.scene.environment = c.scene.env !== false ? r.envTex : null;
  view.camera.aspect = w / h;
  view.camera.updateProjectionMatrix();
  if (r.gl.domElement.width !== w || r.gl.domElement.height !== h) r.gl.setSize(w, h, false);
  r.gl.setClearColor(0x000000, 0);
  r.gl.render(view.scene, view.camera);
  let out = r.outs.get(key);
  if (!out) { out = document.createElement('canvas'); r.outs.set(key, out); }
  if (out.width !== w || out.height !== h) { out.width = w; out.height = h; }
  const ctx = out.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(r.gl.domElement, 0, 0);
  return out;
}

// Render one object on a transparent background, framed to fill w×h (used by Picture / Animation Lab 3D layers)
let L3 = null;
export function renderObject(obj, w, h, light = {}) {
  if (!L3) {
    const canvas = document.createElement('canvas');
    const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    L3 = { gl, env: environmentFor(gl), view: new SceneView() };
  }
  const data = {
    bg: 'transparent', ambient: light.ambient ?? 0.8, ground: false, env: true,
    camera: { fov: 28, pos: [0, 0, 6], target: [0, 0, 0], keys: {} },
    objects: [Object.assign({ id: 'o', visible: true, pos: [0, 0, 0], scale: [1, 1, 1], keys: {} }, obj),
      { id: 'sun', type: 'sun', pos: light.pos || [3, 4, 5], rot: [0, 0, 0], scale: [1, 1, 1], params: { intensity: light.intensity ?? 2.6, color: light.color || '#ffffff' }, keys: {} }]
  };
  const v = L3.view;
  v.sync(data, 0);
  v.scene.environment = L3.env;
  const entry = v.nodes.get('o');
  const node = entry && entry.node;
  // frame the object: fit its bounding box into the view
  v.camera.aspect = w / h;
  if (node) {
    node.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(node);
    if (!box.isEmpty()) {
      const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
      node.position.sub(c);
      const vfov = THREE.MathUtils.degToRad(28);
      const dist = Math.max(s.y / 2 / Math.tan(vfov / 2), s.x / 2 / Math.tan(vfov / 2) / v.camera.aspect) * 1.08 + s.z / 2;
      v.camera.position.set(0, 0, dist); v.camera.lookAt(0, 0, 0); v.camera.near = 0.01; v.camera.far = dist * 10;
    }
  }
  v.camera.updateProjectionMatrix();
  if (L3.gl.domElement.width !== w || L3.gl.domElement.height !== h) L3.gl.setSize(w, h, false);
  L3.gl.setClearColor(0x000000, 0);
  L3.gl.render(v.scene, v.camera);
  return L3.gl.domElement;
}
export const objectReady = (obj) => sceneReady({ objects: [obj] });

export function forget3D(liveKeys) {
  if (!R) return;
  for (const k of [...R.views.keys()]) if (!liveKeys.has(k)) { R.views.delete(k); R.outs.delete(k); }
}
