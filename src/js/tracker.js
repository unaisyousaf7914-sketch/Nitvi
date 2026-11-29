// Motion tracking (template matching on decoded frames) and video stabilization (FFmpeg vidstab).
import { store, defaultProps } from './store.js';
import { engine } from './engine.js';
import { $, el, toast, clamp, mediaUrl, uid, deepClone } from './util.js';
import { defaultParams } from './fx.js';
import { generateVisuals } from './media.js';

const api = window.nitvi;
let job = null; // { cancel }

// ---------------- progress bar ----------------
function progressUI(title, onCancel) {
  let bar = $('#jobBar');
  if (!bar) {
    bar = el('div', { id: 'jobBar' }, el('span', { class: 'jb-title' }), el('div', { class: 'progress-bar' }, el('div')), el('button', { class: 'mini' }, 'Cancel'));
    document.body.appendChild(bar);
  }
  bar.querySelector('.jb-title').textContent = title;
  bar.querySelector('.progress-bar div').style.width = '0%';
  bar.querySelector('button').onclick = onCancel;
  bar.style.display = 'flex';
  return {
    set: (p, text) => { bar.querySelector('.progress-bar div').style.width = (p * 100).toFixed(1) + '%'; if (text) bar.querySelector('.jb-title').textContent = text; },
    done: () => { bar.style.display = 'none'; }
  };
}

// ---------------- coordinate helpers ----------------
function sourceSize(c) {
  const m = store.media(c.mediaId);
  return m && m.width ? [m.width, m.height] : [store.project.settings.width, store.project.settings.height];
}

// clip-normalized source coords (u,v in 0..1) -> project pixels at time t (rotation ignored)
export function uvToProject(c, u, v, t) {
  const { width: W, height: H } = store.project.settings;
  const [sw, sh] = sourceSize(c);
  const fit = Math.min(W / sw, H / sh) * store.propAt(c, 'scale', t);
  const cx = W / 2 + store.propAt(c, 'x', t), cy = H / 2 + store.propAt(c, 'y', t);
  const flipU = c.props.flipH ? 1 - u : u, flipV = c.props.flipV ? 1 - v : v;
  return [cx + (flipU - 0.5) * sw * fit, cy + (flipV - 0.5) * sh * fit];
}

function projectToUv(c, x, y, t) {
  const { width: W, height: H } = store.project.settings;
  const [sw, sh] = sourceSize(c);
  const fit = Math.min(W / sw, H / sh) * store.propAt(c, 'scale', t);
  const cx = W / 2 + store.propAt(c, 'x', t), cy = H / 2 + store.propAt(c, 'y', t);
  return [(x - cx) / (sw * fit) + 0.5, (y - cy) / (sh * fit) + 0.5];
}

// tracked position (u,v) at timeline time t (linear interpolation between samples)
export function trackAt(c, t) {
  const pts = c.trackData && c.trackData.points;
  if (!pts || !pts.length) return null;
  if (t <= pts[0].t) return pts[0];
  if (t >= pts[pts.length - 1].t) return pts[pts.length - 1];
  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (pts[mid].t <= t) lo = mid; else hi = mid; }
  const a = pts[lo], b = pts[hi], k = (t - a.t) / Math.max(1e-6, b.t - a.t);
  return { t, u: a.u + (b.u - a.u) * k, v: a.v + (b.v - a.v) * k };
}

// ---------------- pick an area in the viewer ----------------
export function pickArea(clip) {
  return new Promise((resolve) => {
    const viewer = $('#viewer');
    const overlay = el('div', { class: 'pick-overlay' }, el('div', { class: 'pick-hint' }, 'Drag a box around the object to track · Esc to cancel'), el('div', { class: 'pick-box' }));
    viewer.parentElement.appendChild(overlay);
    const box = overlay.querySelector('.pick-box');
    let start = null;
    const finish = (res) => { overlay.remove(); window.removeEventListener('keydown', onKey, true); resolve(res); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); finish(null); } };
    window.addEventListener('keydown', onKey, true);
    overlay.addEventListener('mousedown', (e) => {
      const r = overlay.getBoundingClientRect();
      start = [e.clientX - r.left, e.clientY - r.top];
      Object.assign(box.style, { display: 'block', left: start[0] + 'px', top: start[1] + 'px', width: '0px', height: '0px' });
      const mv = (ev) => {
        const x = clamp(ev.clientX - r.left, 0, r.width), y = clamp(ev.clientY - r.top, 0, r.height);
        Object.assign(box.style, { left: Math.min(x, start[0]) + 'px', top: Math.min(y, start[1]) + 'px', width: Math.abs(x - start[0]) + 'px', height: Math.abs(y - start[1]) + 'px' });
      };
      const up = (ev) => {
        window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up);
        const x = clamp(ev.clientX - r.left, 0, r.width), y = clamp(ev.clientY - r.top, 0, r.height);
        const { width: W, height: H } = store.project.settings;
        const x0 = (Math.min(x, start[0]) / r.width) * W, x1 = (Math.max(x, start[0]) / r.width) * W;
        const y0 = (Math.min(y, start[1]) / r.height) * H, y1 = (Math.max(y, start[1]) / r.height) * H;
        if (x1 - x0 < 8 || y1 - y0 < 8) { toast('Box too small. Drag a bigger box.'); finish(null); return; }
        const t = store.ui.playhead;
        const [u0, v0] = projectToUv(clip, x0, y0, t), [u1, v1] = projectToUv(clip, x1, y1, t);
        finish({ u: (u0 + u1) / 2, v: (v0 + v1) / 2, w: Math.abs(u1 - u0), h: Math.abs(v1 - v0) });
      };
      window.addEventListener('mousemove', mv);
      window.addEventListener('mouseup', up);
    });
  });
}

// ---------------- tracking engine ----------------
function loadVideo(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous'; v.muted = true; v.preload = 'auto';
    v.onloadeddata = () => resolve(v);
    v.onerror = () => reject(new Error('Could not open the video for tracking'));
    v.src = url;
  });
}
function seekTo(v, t) {
  return new Promise((resolve) => {
    if (Math.abs(v.currentTime - t) < 0.0005 && v.readyState >= 2) return resolve();
    const done = () => { v.removeEventListener('seeked', done); resolve(); };
    v.addEventListener('seeked', done);
    v.currentTime = t;
    setTimeout(done, 4000);
  });
}
function gray(ctx, w, h) {
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = d[j] * 0.299 + d[j + 1] * 0.587 + d[j + 2] * 0.114;
  return g;
}
// Normalized-mean SAD search of template T (tw x th) in frame F around (cx, cy); returns best top-left
function search(F, fw, fh, T, tw, th, cx, cy, radius, step) {
  let best = Infinity, bx = cx, by = cy;
  let tMean = 0; for (let i = 0; i < T.length; i++) tMean += T[i]; tMean /= T.length;
  for (let y = Math.max(0, cy - radius); y <= Math.min(fh - th, cy + radius); y += step) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(fw - tw, cx + radius); x += step) {
      let mean = 0;
      for (let j = 0; j < th; j += 2) for (let i = 0; i < tw; i += 2) mean += F[(y + j) * fw + x + i];
      mean /= Math.ceil(th / 2) * Math.ceil(tw / 2);
      let s = 0;
      for (let j = 0; j < th && s < best; j += 1) {
        const row = (y + j) * fw + x, trow = j * tw;
        for (let i = 0; i < tw; i++) s += Math.abs((F[row + i] - mean) - (T[trow + i] - tMean));
      }
      if (s < best) { best = s; bx = x; by = y; }
    }
  }
  return { x: bx, y: by, score: best / (tw * th) };
}

export async function trackClip(clip, area) {
  if (job) { toast('Another job is running'); return false; }
  const m = store.media(clip.mediaId);
  if (!m || clip.kind !== 'video') { toast('Tracking needs a video clip'); return false; }
  job = { cancel: false };
  const ui = progressUI('Tracking…', () => (job.cancel = true));
  try {
    const v = await loadVideo(mediaUrl(m.playPath));
    const AW = 480, AH = Math.round(AW * (v.videoHeight / v.videoWidth));
    const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const sp = clip.props.speed || 1, fps = store.fps;
    const t0 = clamp(store.ui.playhead, clip.start, clip.start + clip.duration - 1 / fps);
    const end = clip.start + clip.duration;
    const tw = Math.max(8, Math.round(area.w * AW)), th = Math.max(8, Math.round(area.h * AH));
    let px = Math.round(area.u * AW - tw / 2), py = Math.round(area.v * AH - th / 2);
    let vx = 0, vy = 0; // velocity prediction
    const srcT = (t) => clip.in + (t - clip.start) * sp;
    await seekTo(v, srcT(t0));
    ctx.drawImage(v, 0, 0, AW, AH);
    let F = gray(ctx, AW, AH);
    const T = new Float32Array(tw * th);
    const cut = (G, x, y, out) => { for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) out[j * tw + i] = G[(clamp(y + j, 0, AH - 1)) * AW + clamp(x + i, 0, AW - 1)]; };
    cut(F, px, py, T);
    const T0 = T.slice();
    const points = [{ t: t0, u: (px + tw / 2) / AW, v: (py + th / 2) / AH }];
    const radius = Math.max(10, Math.round(Math.max(tw, th) * 0.8));
    const total = Math.max(1, Math.round((end - t0) * fps));
    let lost = 0;
    for (let f = 1; f < total; f++) {
      if (job.cancel) throw new Error('cancelled');
      const t = t0 + f / fps;
      await seekTo(v, srcT(t));
      ctx.drawImage(v, 0, 0, AW, AH);
      F = gray(ctx, AW, AH);
      const gx = px + Math.round(vx), gy = py + Math.round(vy);
      let r = search(F, AW, AH, T, tw, th, gx, gy, radius, 2);
      r = search(F, AW, AH, T, tw, th, r.x, r.y, 2, 1);
      vx = (r.x - px) * 0.7 + vx * 0.3; vy = (r.y - py) * 0.7 + vy * 0.3;
      px = r.x; py = r.y;
      if (r.score > 40) lost++; else lost = 0;
      // slowly adapt the template to lighting/shape changes, anchored to the first frame
      const cur = new Float32Array(tw * th); cut(F, px, py, cur);
      for (let i = 0; i < T.length; i++) T[i] = T[i] * 0.85 + cur[i] * 0.1 + T0[i] * 0.05;
      points.push({ t, u: (px + tw / 2) / AW, v: (py + th / 2) / AH });
      if (f % 4 === 0) { ui.set(f / total, `Tracking… frame ${f} of ${total}`); clip.trackData = { points: points.slice(), w: area.w, h: area.h }; engine.needsRender = true; await new Promise((r2) => setTimeout(r2, 0)); }
      if (lost > 12) { toast('Lost the object. The track stops here. Try a bigger box with clear detail.', 4000); break; }
    }
    clip.trackData = { points, w: area.w, h: area.h };
    v.removeAttribute('src'); v.load();
    store.commit('track');
    toast(`Tracked ${points.length} frames`);
    return true;
  } catch (e) {
    if (String(e.message) !== 'cancelled') toast('Tracking failed: ' + e.message, 4000);
    else { toast('Tracking stopped'); store.commit('track (partial)'); }
    return false;
  } finally {
    ui.done();
    job = null;
  }
}

// ---------------- planar (4-corner) tracking ----------------
// Click the 4 corners of a flat surface (top-left, top-right, bottom-right, bottom-left) in the viewer.
export function pickCorners(clip) {
  return new Promise((resolve) => {
    const viewer = $('#viewer');
    const names = ['top-left', 'top-right', 'bottom-right', 'bottom-left'];
    const overlay = el('div', { class: 'pick-overlay' }, el('div', { class: 'pick-hint' }, `Click the ${names[0]} corner of the surface · Esc to cancel`));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'pick-svg');
    overlay.appendChild(svg);
    viewer.parentElement.appendChild(overlay);
    const pts = [], screen = [];
    const finish = (res) => { overlay.remove(); window.removeEventListener('keydown', onKey, true); resolve(res); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); finish(null); } };
    window.addEventListener('keydown', onKey, true);
    overlay.addEventListener('mousedown', (e) => {
      const r = overlay.getBoundingClientRect();
      const { width: W, height: H } = store.project.settings;
      const x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
      pts.push(projectToUv(clip, x, y, store.ui.playhead));
      screen.push([e.clientX - r.left, e.clientY - r.top]);
      svg.innerHTML = `<polygon points="${screen.map((p) => p.join(',')).join(' ')}" />` + screen.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="5"/><text x="${p[0] + 8}" y="${p[1] - 8}">${i + 1}</text>`).join('');
      if (pts.length === 4) return finish(pts);
      overlay.querySelector('.pick-hint').textContent = `Click the ${names[pts.length]} corner · Esc to cancel`;
    });
  });
}

// Track 4 corners together (one pass over the frames). Stores clip.planeData = { points: [{ t, p: [[u,v] x4] }] }.
export async function trackPlane(clip, corners) {
  if (job) { toast('Another job is running'); return false; }
  const m = store.media(clip.mediaId);
  if (!m || clip.kind !== 'video') { toast('Planar tracking needs a video clip'); return false; }
  job = { cancel: false };
  const ui = progressUI('Planar tracking…', () => (job.cancel = true));
  try {
    const v = await loadVideo(mediaUrl(m.playPath));
    const AW = 640, AH = Math.round(AW * (v.videoHeight / v.videoWidth));
    const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const sp = clip.props.speed || 1, fps = store.fps;
    const t0 = clamp(store.ui.playhead, clip.start, clip.start + clip.duration - 1 / fps);
    const end = clip.start + clip.duration;
    const srcT = (t) => clip.in + (t - clip.start) * sp;
    // Track 4 points INSIDE the surface (25% in from each corner), where the texture belongs to the plane,
    // then compute the plane's homography each frame and map the original corners through it.
    const cpx = corners.map(([u, vv]) => [u * AW, vv * AH]);
    const ctr = cpx.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]);
    const inner0 = cpx.map(([x, y]) => [x + (ctr[0] - x) * 0.3, y + (ctr[1] - y) * 0.3]);
    const side = Math.min(...cpx.map((p, i) => Math.hypot(p[0] - cpx[(i + 1) % 4][0], p[1] - cpx[(i + 1) % 4][1])));
    const P = Math.max(10, Math.min(40, Math.round(side * 0.4))); // patch size in analysis pixels
    await seekTo(v, srcT(t0));
    ctx.drawImage(v, 0, 0, AW, AH);
    let F = gray(ctx, AW, AH);
    const cut = (G, x, y) => { const T = new Float32Array(P * P); for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) T[j * P + i] = G[clamp(y + j, 0, AH - 1) * AW + clamp(x + i, 0, AW - 1)]; return T; };
    const st = inner0.map(([x0, y0]) => { const x = Math.round(x0 - P / 2), y = Math.round(y0 - P / 2); const T = cut(F, x, y); return { x, y, ox: x, oy: y, T, T0: T.slice(), vx: 0, vy: 0 }; });
    const points = [{ t: t0, p: corners.map((q) => q.slice()) }];
    const total = Math.max(1, Math.round((end - t0) * fps));
    for (let f = 1; f < total; f++) {
      if (job.cancel) throw new Error('cancelled');
      const t = t0 + f / fps;
      await seekTo(v, srcT(t));
      ctx.drawImage(v, 0, 0, AW, AH);
      F = gray(ctx, AW, AH);
      for (const s of st) {
        let r = search(F, AW, AH, s.T, P, P, s.x + Math.round(s.vx), s.y + Math.round(s.vy), 24, 2);
        r = search(F, AW, AH, s.T, P, P, r.x, r.y, 2, 1);
        s.vx = (r.x - s.x) * 0.7 + s.vx * 0.3; s.vy = (r.y - s.y) * 0.7 + s.vy * 0.3;
        s.x = r.x; s.y = r.y;
        const cur = cut(F, s.x, s.y);
        for (let i = 0; i < s.T.length; i++) s.T[i] = s.T[i] * 0.85 + cur[i] * 0.1 + s.T0[i] * 0.05;
      }
      // plane transform from the 4 inner points: original -> current
      const H = homography(st.map((s) => [s.ox, s.oy]), st.map((s) => [s.x, s.y]));
      const cur = H ? cpx.map(([x, y]) => applyH(H, x, y)) : points[points.length - 1].p.map(([u, vv]) => [u * AW, vv * AH]);
      points.push({ t, p: cur.map(([x, y]) => [x / AW, y / AH]) });
      if (f % 4 === 0) { ui.set(f / total, `Planar tracking… frame ${f} of ${total}`); await new Promise((r2) => setTimeout(r2, 0)); }
    }
    // light smoothing against jitter (3-frame average, ends kept)
    const sm = points.map((pt, i) => {
      if (i === 0 || i === points.length - 1) return pt;
      return { t: pt.t, p: pt.p.map((q, k) => [0, 1].map((a) => (points[i - 1].p[k][a] + q[a] + points[i + 1].p[k][a]) / 3)) };
    });
    clip.planeData = { points: sm };
    v.removeAttribute('src'); v.load();
    store.commit('planar track');
    toast(`Tracked the surface over ${sm.length} frames`);
    return true;
  } catch (e) {
    toast(String(e.message) === 'cancelled' ? 'Planar tracking stopped' : 'Planar tracking failed: ' + e.message, 4000);
    return false;
  } finally {
    ui.done();
    job = null;
  }
}

// 3x3 homography mapping 4 source points to 4 destination points (direct linear solve, h33 = 1)
export function homography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [X, Y] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -X * x, -X * y]); b.push(X);
    A.push([0, 0, 0, x, y, 1, -Y * x, -Y * y]); b.push(Y);
  }
  // Gaussian elimination with partial pivoting
  const n = 8;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-10) return null;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const h = new Array(n);
  for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < n; k++) s -= A[r][k] * h[k]; h[r] = s / A[r][r]; }
  return [...h, 1];
}
export function applyH(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}

// corner positions (clip uv) at timeline time t
export function planeAt(c, t) {
  const pts = c.planeData && c.planeData.points;
  if (!pts || !pts.length) return null;
  if (t <= pts[0].t) return pts[0].p;
  if (t >= pts[pts.length - 1].t) return pts[pts.length - 1].p;
  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (pts[mid].t <= t) lo = mid; else hi = mid; }
  const a = pts[lo], b = pts[hi], k = (t - a.t) / Math.max(1e-6, b.t - a.t);
  return a.p.map((q, i) => [q[0] + (b.p[i][0] - q[0]) * k, q[1] + (b.p[i][1] - q[1]) * k]);
}

// project-pixel corners for a clip pinned to another clip's tracked surface
export function pinCorners(target, clips, t) {
  if (!target.pinTo) return null;
  const src = clips.find((k) => k.id === target.pinTo);
  const p = src && planeAt(src, t);
  if (!p) return null;
  return p.map(([u, v]) => uvToProject(src, u, v, t));
}

// ---------------- using a track ----------------
// Make `target` follow the tracked object of `source` (position keyframes)
export function attachToTrack(target, source) {
  const pts = source.trackData && source.trackData.points;
  if (!pts || !pts.length) return false;
  const first = pts[0];
  const p0 = uvToProject(source, first.u, first.v, first.t);
  const x0 = store.propAt(target, 'x', first.t), y0 = store.propAt(target, 'y', first.t);
  target.keyframes = target.keyframes || {};
  target.keyframes.x = []; target.keyframes.y = [];
  const step = Math.max(1, Math.round(pts.length / 400));
  for (let i = 0; i < pts.length; i += step) {
    const p = pts[i];
    if (p.t < target.start || p.t > target.start + target.duration) continue;
    const q = uvToProject(source, p.u, p.v, p.t);
    target.keyframes.x.push({ t: p.t - target.start, v: Math.round((x0 + q[0] - p0[0]) * 10) / 10 });
    target.keyframes.y.push({ t: p.t - target.start, v: Math.round((y0 + q[1] - p0[1]) * 10) / 10 });
  }
  if (!target.keyframes.x.length) { delete target.keyframes.x; delete target.keyframes.y; return false; }
  return true;
}

// Duplicate the clip on a new top track with a blur/pixelate limited to a mask that follows the track
export function blurTrackedArea(source, mode = 'blur') {
  if (!source.trackData) return null;
  const t = store.addTrack('video');
  const c = deepClone(source);
  c.id = uid('clp'); c.trackId = t.id; c.linkId = null; c.name = source.name + ' (tracked ' + mode + ')';
  c.fx = [];
  const fxBlur = mode === 'pixelate'
    ? { id: uid('fx'), type: 'pixelate', enabled: true, params: { ...defaultParams('pixelate'), size: 28 } }
    : { id: uid('fx'), type: 'blur', enabled: true, params: { ...defaultParams('blur'), radius: 30 } };
  const mask = { id: uid('fx'), type: 'mask', enabled: true, params: { ...defaultParams('mask'), shape: '1', w: source.trackData.w * 1.4, h: source.trackData.h * 1.4, feather: 0.02, follow: true } };
  c.fx.push(fxBlur, mask);
  store.project.clips.push(c);
  return c;
}

// ---------------- stabilizer ----------------
export async function stabilizeClip(clip, smoothing = 30) {
  if (job) { toast('Another job is running'); return false; }
  const m = store.media(clip.mediaId);
  if (!m || clip.kind !== 'video') { toast('Stabilizing needs a video clip'); return false; }
  job = { cancel: false };
  const id = uid('stab');
  const ui = progressUI('Stabilizing: analyzing camera motion…', () => { job.cancel = true; api.cancelStabilize(); });
  const off = (e) => {};
  const onProg = (mid, p) => { if (mid === id) ui.set(p, p < 0.5 ? 'Stabilizing: analyzing camera motion…' : 'Stabilizing: smoothing and rendering…'); };
  window.__stabProgress = onProg;
  try {
    const out = await api.stabilize({ path: m.path, duration: m.duration, hasAudio: m.hasAudio }, smoothing, id);
    const info = await api.probe(out);
    const nm = store.addMedia({ ...info, name: m.name.replace(/\.[^.]+$/, '') + ' (stabilized).mp4', playPath: out });
    // swap every video clip that used this media for the stabilized version (same timing)
    store.project.clips.forEach((c) => { if (c.mediaId === m.id && c.kind === 'video' && (c === clip || c.linkId === clip.linkId && clip.linkId)) { c.mediaId = nm.id; engine.dispose(c.id); } });
    if (clip.mediaId !== nm.id) { clip.mediaId = nm.id; engine.dispose(clip.id); }
    store.commit('stabilize');
    generateVisuals(nm);
    toast('Clip stabilized. The original is still in the Media Pool.', 3500);
    return true;
  } catch (e) {
    toast(job.cancel ? 'Stabilizing cancelled' : 'Stabilizing failed: ' + e.message, 4000);
    return false;
  } finally {
    ui.done();
    job = null;
    window.__stabProgress = null;
  }
}

// outline of the tracked surface at the playhead
export function drawPlane(ctx, k, clip) {
  const p = planeAt(clip, store.ui.playhead);
  if (!p) return;
  const pts = p.map(([u, v]) => uvToProject(clip, u, v, store.ui.playhead));
  ctx.save();
  ctx.lineWidth = 2 * (devicePixelRatio || 1);
  ctx.strokeStyle = '#b07cff';
  ctx.fillStyle = 'rgba(176,124,255,.15)';
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k))); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

// ---------------- viewer overlay: draw the track path ----------------
export function drawTrack(ctx, k, clip) {
  const pts = clip && clip.trackData && clip.trackData.points;
  if (!pts || pts.length < 2) return;
  ctx.save();
  ctx.lineWidth = 2 * (devicePixelRatio || 1);
  ctx.strokeStyle = 'rgba(79, 223, 255, .85)';
  ctx.beginPath();
  const step = Math.max(1, Math.floor(pts.length / 300));
  for (let i = 0; i < pts.length; i += step) {
    const [x, y] = uvToProject(clip, pts[i].u, pts[i].v, pts[i].t);
    i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k);
  }
  ctx.stroke();
  const cur = trackAt(clip, store.ui.playhead);
  if (cur) {
    const [x, y] = uvToProject(clip, cur.u, cur.v, store.ui.playhead);
    const [sw, sh] = sourceSize(clip);
    const { width: W, height: H } = store.project.settings;
    const fit = Math.min(W / sw, H / sh) * store.propAt(clip, 'scale', store.ui.playhead);
    const bw = clip.trackData.w * sw * fit * k, bh = clip.trackData.h * sh * fit * k;
    ctx.strokeStyle = '#4fdfff';
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(x * k - bw / 2, y * k - bh / 2, bw, bh);
    ctx.setLineDash([]);
    ctx.fillStyle = '#4fdfff';
    ctx.beginPath(); ctx.arc(x * k, y * k, 4 * (devicePixelRatio || 1), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export const trackerBusy = () => !!job;
