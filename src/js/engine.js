// Playback engine: keeps media elements in sync with the timeline, builds render layers, runs the audio graph.
import { store } from './store.js';
import { Renderer } from './gl.js';
import { mediaUrl, dbToGain, Emitter, clamp } from './util.js';
import { trackAt, pinCorners } from './tracker.js';
import { gridLayers } from './multicam.js';
import { maskFor } from './masks.js';
import { drawParticles, defaultParticles } from './particles.js';
import { render3D, sceneReady } from './three3d.js';

function shadeHex(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = (s) => Math.round(((n >> s) & 255) * f);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}

export function drawTitle(canvas, T, w, h) {
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  const k = w / store.project.settings.width;
  const size = T.size * k;
  ctx.font = `${T.italic ? 'italic ' : ''}${T.bold ? '700' : '400'} ${size}px "${T.font}", "Segoe UI", Arial, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = T.align;
  const lines = String(T.text).split('\n');
  const lh = size * T.lineHeight;
  const x = T.align === 'left' ? w * 0.08 : T.align === 'right' ? w * 0.92 : w / 2;
  const y0 = h / 2 - ((lines.length - 1) * lh) / 2;
  if (T.bg) {
    const widths = lines.map((l) => ctx.measureText(l).width);
    const mw = Math.max(...widths);
    const pad = size * 0.35;
    const bx = T.align === 'left' ? x - pad : T.align === 'right' ? x - mw - pad : x - mw / 2 - pad;
    ctx.globalAlpha = T.bgOpacity;
    ctx.fillStyle = T.bgColor;
    ctx.fillRect(bx, y0 - lh / 2 - pad * 0.5, mw + pad * 2, lh * lines.length + pad);
    ctx.globalAlpha = 1;
  }
  lines.forEach((line, i) => {
    const y = y0 + i * lh;
    // 3D extrusion: stack darker copies behind the face along the depth direction
    const depth = (T.depth || 0) * k;
    if (depth > 0) {
      const a = ((T.depthAngle ?? 45) * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a);
      const steps = Math.ceil(depth);
      for (let s = steps; s >= 1; s--) {
        const shade = 0.55 + 0.45 * (1 - s / steps);
        ctx.fillStyle = shadeHex(T.depthColor || '#5a2a00', shade);
        if (s === steps && T.shadow > 0) { ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = T.shadow * k; ctx.shadowOffsetY = T.shadow * 0.3 * k; }
        ctx.fillText(line, x + dx * s, y + dy * s);
        ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      }
    }
    if (T.shadow > 0 && depth <= 0) {
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = T.shadow * k;
      ctx.shadowOffsetY = T.shadow * 0.3 * k;
    }
    if (T.stroke > 0) {
      ctx.lineWidth = T.stroke * k * 2;
      ctx.strokeStyle = T.strokeColor;
      ctx.lineJoin = 'round';
      ctx.strokeText(line, x, y);
    }
    if (T.gradient) {
      const g = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
      g.addColorStop(0, T.color); g.addColorStop(1, T.color2 || '#ff7a3d');
      ctx.fillStyle = g;
    } else ctx.fillStyle = T.color;
    ctx.fillText(line, x, y);
    if (depth > 0) { // subtle top highlight for a bevel feel
      ctx.save(); ctx.globalAlpha = 0.25; ctx.fillStyle = '#ffffff'; ctx.fillText(line, x - 0.6 * k, y - 0.8 * k); ctx.restore();
      ctx.fillStyle = T.gradient ? ctx.fillStyle : T.color;
    }
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  });
}

function waitEvent(el, names, timeout = 5000) {
  return new Promise((resolve) => {
    let done = false;
    const fin = () => { if (done) return; done = true; names.forEach((n) => el.removeEventListener(n, fin)); clearTimeout(tm); resolve(); };
    names.forEach((n) => el.addEventListener(n, fin));
    const tm = setTimeout(fin, timeout);
  });
}

class Engine extends Emitter {
  constructor() {
    super();
    this.sources = new Map(); // clipId -> { el, url, kind, nodes }
    this.images = new Map(); // mediaId -> img
    this.titles = new Map(); // clipId -> { canvas, key }
    this.playing = false;
    this.bypass = false;
    this.exporting = false;
    this.needsRender = true;
    this.renderScale = 1;
  }

  init(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.actx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 });
    this.master = this.actx.createGain();
    this.masterAnalyser = this.actx.createAnalyser();
    this.masterAnalyser.fftSize = 1024;
    this.master.connect(this.masterAnalyser);
    this.masterAnalyser.connect(this.actx.destination);
    this.buses = new Map();
    this._buf = new Float32Array(1024);
    const loop = () => {
      requestAnimationFrame(loop);
      if (this.exporting) return;
      this.tick();
    };
    requestAnimationFrame(loop);
  }

  // ---------- audio buses ----------
  bus(trackId) {
    let b = this.buses.get(trackId);
    if (!b) {
      const gain = this.actx.createGain();
      const pan = this.actx.createStereoPanner();
      const an = this.actx.createAnalyser();
      an.fftSize = 1024;
      gain.connect(pan); pan.connect(an); an.connect(this.master);
      b = { gain, pan, an };
      this.buses.set(trackId, b);
    }
    return b;
  }

  peak(an) {
    an.getFloatTimeDomainData(this._buf);
    let p = 0;
    for (let i = 0; i < this._buf.length; i++) { const v = Math.abs(this._buf[i]); if (v > p) p = v; }
    return p;
  }

  levels() {
    const out = { master: this.peak(this.masterAnalyser) };
    for (const [id, b] of this.buses) out[id] = this.peak(b.an);
    return out;
  }

  // ---------- media elements ----------
  ensure(clip, key = clip.id) {
    let s = this.sources.get(key);
    const media = store.media(clip.mediaId);
    if (!media) return null;
    // proxy mode: small edit proxies for smooth playback; exports always use the full-quality file
    const useProxy = clip.kind === 'video' && store.ui.proxyMode && !this.exporting && media.editProxy;
    const url = mediaUrl(useProxy ? media.editProxy : media.playPath);
    if (s && s.url === url) {
      if (s.nodes && s.trackId !== clip.trackId) {
        s.nodes.pan.disconnect();
        s.nodes.pan.connect(this.bus(clip.trackId).gain);
        s.trackId = clip.trackId;
      }
      return s;
    }
    if (s) this.dispose(key);
    const isVideo = clip.kind === 'video';
    const el = document.createElement(isVideo ? 'video' : 'audio');
    el.crossOrigin = 'anonymous';
    el.preload = 'auto';
    if (isVideo) { el.muted = true; el.playsInline = true; }
    el.src = url;
    const rerender = () => { this.needsRender = true; };
    el.addEventListener('loadeddata', rerender);
    el.addEventListener('seeked', rerender);
    s = { el, url, kind: clip.kind, trackId: clip.trackId };
    if (!isVideo) {
      // clip audio chain: low cut -> 3-band EQ -> compressor -> (+ reverb send) -> gain -> pan -> track bus
      const A = this.actx;
      const src = A.createMediaElementSource(el);
      const hp = A.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 10;
      const low = A.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 120;
      const mid = A.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1000; mid.Q.value = 0.9;
      const high = A.createBiquadFilter(); high.type = 'highshelf'; high.frequency.value = 6000;
      const comp = A.createDynamicsCompressor();
      const dry = A.createGain();
      const wet = A.createGain(); wet.gain.value = 0;
      const verb = A.createConvolver(); verb.buffer = this.impulse();
      const gain = A.createGain();
      const pan = A.createStereoPanner();
      src.connect(hp); hp.connect(low); low.connect(mid); mid.connect(high); high.connect(comp);
      comp.connect(dry); dry.connect(gain);
      comp.connect(verb); verb.connect(wet); wet.connect(gain);
      gain.connect(pan); pan.connect(this.bus(clip.trackId).gain);
      s.nodes = { src, hp, low, mid, high, comp, dry, wet, gain, pan };
    }
    this.sources.set(key, s);
    return s;
  }

  // synthetic hall impulse response for the reverb
  impulse() {
    if (this._ir) return this._ir;
    const A = this.actx, len = Math.floor(A.sampleRate * 2.4);
    const buf = A.createBuffer(2, len, A.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * (i < 200 ? i / 200 : 1);
    }
    this._ir = buf;
    return buf;
  }

  applyAudioFx(s, afx) {
    const n = s.nodes, a = afx || {};
    n.hp.frequency.value = Math.max(10, a.lowcut || 0);
    n.low.gain.value = a.eqLow || 0;
    n.mid.gain.value = a.eqMid || 0;
    n.high.gain.value = a.eqHigh || 0;
    const c = a.comp || 0;
    n.comp.threshold.value = c > 0 ? -10 - c * 25 : 0;
    n.comp.ratio.value = c > 0 ? 1 + c * 7 : 1;
    n.comp.knee.value = 6;
    n.comp.attack.value = 0.005;
    n.comp.release.value = 0.12;
    n.dry.gain.value = (c > 0 ? 1 + c * 0.8 : 1) * (1 - (a.reverb || 0) * 0.35);
    n.wet.gain.value = (a.reverb || 0) * 0.9;
  }

  dispose(id) {
    const s = this.sources.get(id);
    if (!s) return;
    try { s.el.pause(); } catch (e) {}
    s.el.removeAttribute('src');
    try { s.el.load(); } catch (e) {}
    if (s.nodes) { try { s.nodes.pan.disconnect(); s.nodes.src.disconnect(); } catch (e) {} }
    this.sources.delete(id);
  }

  image(media) {
    let img = this.images.get(media.id);
    if (!img) {
      img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => { this.needsRender = true; };
      img.src = mediaUrl(media.playPath);
      this.images.set(media.id, img);
    }
    return img;
  }

  title(clip, w, h, k = clip.id) {
    let t = this.titles.get(k);
    if (!t) { t = { canvas: document.createElement('canvas'), key: '' }; this.titles.set(k, t); }
    const key = JSON.stringify(clip.title) + w + 'x' + h;
    if (t.key !== key) { drawTitle(t.canvas, clip.title, w, h); t.key = key; t.version = (t.version || 0) + 1; }
    return t;
  }

  // ---------- transport ----------
  play() {
    if (this.playing) return;
    const end = store.duration();
    if (store.ui.playhead >= end - 0.01) store.ui.playhead = 0;
    if (this.actx.state === 'suspended') this.actx.resume();
    this.playing = true;
    this.t0 = store.ui.playhead;
    this.w0 = performance.now();
    this.emit('play', true);
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    for (const s of this.sources.values()) if (!s.el.paused) s.el.pause();
    store.ui.playhead = Math.round(store.ui.playhead * store.fps) / store.fps;
    this.emit('play', false);
    this.needsRender = true;
    this.emit('time', store.ui.playhead);
  }

  toggle() { this.rate = 1; this.playing ? this.pause() : this.play(); }

  // J/K/L style shuttle: rate can be negative (reverse) or faster than realtime
  shuttle(dir) {
    if (dir === 0) { this.rate = 1; this.pause(); return; }
    const cur = this.playing ? (this.rate || 1) : 0;
    let r;
    if (dir > 0) r = cur <= 0 ? 1 : Math.min(8, cur * 2);
    else r = cur >= 0 ? -1 : Math.max(-8, cur * 2);
    if (this.playing) this.pause();
    this.rate = r;
    for (const s of this.sources.values()) s.el.pause();
    this.playing = true;
    this.t0 = store.ui.playhead;
    this.w0 = performance.now();
    if (this.actx.state === 'suspended') this.actx.resume();
    this.emit('play', true);
  }

  seek(t) {
    store.ui.playhead = Math.max(0, t);
    if (this.playing) { this.t0 = store.ui.playhead; this.w0 = performance.now(); for (const s of this.sources.values()) s.el.pause(); }
    this.needsRender = true;
    this.emit('time', store.ui.playhead);
  }

  tick() {
    if (this.playing) {
      let t = this.t0 + ((performance.now() - this.w0) / 1000) * (this.rate || 1);
      const p = store.project;
      const end = p.outPoint != null && store.ui.loop ? p.outPoint : store.duration();
      const start = p.inPoint != null && store.ui.loop ? p.inPoint : 0;
      if (t >= end) {
        if (store.ui.loop && end > 0) { t = start; this.t0 = start; this.w0 = performance.now(); for (const s of this.sources.values()) s.el.pause(); }
        else { store.ui.playhead = end; this.pause(); return; }
      }
      if (t < 0) { t = 0; this.pause(); }
      store.ui.playhead = t;
      this.emit('time', t);
      this.needsRender = true;
    }
    this.sync(store.ui.playhead, this.playing && (this.rate || 1) > 0);
    if (this.needsRender) {
      this.needsRender = false;
      this.renderAt(store.ui.playhead);
      this.emit('rendered');
    }
  }

  // the timeline being played: active one, or a nested (compound) one
  _top() { return { tracks: store.project.tracks, clips: store.project.clips }; }

  sync(t, playing) {
    const p = store.project;
    const live = new Set();
    this._syncTl(this._top(), t, playing, live, '', 0);
    this.master.gain.value = dbToGain(p.master.volume || 0);
    for (const id of [...this.sources.keys()]) if (!live.has(id)) this.dispose(id);
  }

  _syncTl(tl, t, playing, live, prefix, depth) {
    const fps = store.project.settings.fps;
    const soloAny = tl.tracks.some((tr) => tr.kind === 'audio' && tr.solo);
    for (const c of tl.clips) {
      const track = tl.tracks.find((x) => x.id === c.trackId);
      const end = c.start + c.duration;
      if (c.kind === 'compound') {
        const nested = store.timelineById(c.ref);
        const on = c.enabled !== false && track && !track.hidden && t >= c.start - 2 && t < end;
        if (nested && on && depth < 4) this._syncTl(nested, c.in + (t - c.start), playing && t >= c.start, live, prefix + c.id + '/', depth + 1);
        continue;
      }
      // Merge-node video inputs follow their host clip
      if (c.fx && c.enabled !== false && track && !track.hidden) {
        for (const f of c.fx) {
          if (f.type !== 'merge' || f.enabled === false || !f.params.media) continue;
          const m = store.media(f.params.media);
          if (!m || m.type !== 'video') continue;
          const pc = this.mergeClip(c, prefix + c.id, f);
          live.add(pc.id);
          const on = t >= c.start && t < end;
          if (!on && !(c.start - t > 0 && c.start - t < 2)) continue;
          const s = this.ensure(pc, pc.id);
          if (!s) continue;
          const want = pc.in + Math.max(0, t - c.start);
          if (playing && on) { if (s.el.paused) { s.el.currentTime = want; s.el.play().catch(() => {}); } else if (Math.abs(s.el.currentTime - want) > 0.25) s.el.currentTime = want; }
          else { if (!s.el.paused) s.el.pause(); if (Math.abs(s.el.currentTime - want) > 0.5 / fps && !s.el.seeking) s.el.currentTime = want; }
        }
      }
      if (c.kind !== 'video' && c.kind !== 'audio') continue;
      const key = prefix + c.id;
      live.add(key);
      // in the multicam grid every angle keeps playing, even the ones not currently cut in
      const shown = c.enabled !== false || (this.multicamView && depth === 0 && c.kind === 'video' && store.activeTimeline().multicam);
      const active = shown && t >= c.start && t < end && track && !(c.kind === 'video' && track.hidden);
      const near = c.start - t > 0 && c.start - t < 2;
      const sp = c.props.speed || 1;
      if (active) {
        const s = this.ensure(c, key);
        if (!s) continue;
        const el = s.el;
        const desired = c.in + (t - c.start) * sp;
        if (Math.abs(el.playbackRate - sp * (this.rate || 1)) > 0.001 && playing) el.playbackRate = clamp(sp * (this.rate || 1), 0.0625, 16);
        if (playing) {
          if (el.paused) {
            if (Math.abs(el.currentTime - desired) > 0.04) el.currentTime = desired;
            el.play().catch(() => {});
          } else if (Math.abs(el.currentTime - desired) > 0.25) el.currentTime = desired;
        } else {
          if (!el.paused) el.pause();
          if (Math.abs(el.currentTime - desired) > 0.5 / fps && !el.seeking) el.currentTime = desired;
        }
        if (s.nodes) {
          const audible = !track.mute && (!soloAny || track.solo);
          const lt = t - c.start;
          let g = dbToGain(store.propAt(c, 'volume', t));
          if (c.props.fadeIn > 0 && lt < c.props.fadeIn) g *= lt / c.props.fadeIn;
          if (c.props.fadeOut > 0 && end - t < c.props.fadeOut) g *= (end - t) / c.props.fadeOut;
          s.nodes.gain.gain.setTargetAtTime(playing ? g : 0, this.actx.currentTime, 0.015);
          s.nodes.pan.pan.value = clamp(store.propAt(c, 'pan', t) || 0, -1, 1);
          this.applyAudioFx(s, c.afx);
          const b = this.bus(c.trackId);
          b.gain.gain.value = audible ? dbToGain(track.volume || 0) : 0;
          b.pan.pan.value = clamp(track.pan || 0, -1, 1);
        }
      } else if (near) {
        const s = this.ensure(c, key);
        if (!s) continue;
        if (!s.el.paused) s.el.pause();
        if (Math.abs(s.el.currentTime - c.in) > 0.05 && !s.el.seeking) s.el.currentTime = c.in;
        if (s.nodes) s.nodes.gain.gain.value = 0;
      } else {
        const s = this.sources.get(key);
        if (s) {
          if (!s.el.paused) s.el.pause();
          if (s.nodes) s.nodes.gain.gain.value = 0;
        }
      }
    }
  }

  // ---------- rendering ----------
  buildLayers(t, outW, outH, tl = this._top(), prefix = '', depth = 0) {
    const p = store.project;
    const W = p.settings.width, H = p.settings.height;
    const layers = [];
    if (depth === 0) this._titleSeen = new Set();
    for (const track of tl.tracks.filter((x) => x.kind === 'video')) {
      if (track.hidden) continue;
      const c = tl.clips.find((c) => c.trackId === track.id && c.enabled !== false && t >= c.start && t < c.start + c.duration);
      if (!c) continue;
      const key = prefix + c.id;
      const lt = t - c.start, end = c.start + c.duration;
      const L = {
        type: c.kind === 'adjustment' ? 'adjust' : 'layer',
        grade: c.grade,
        opacity: store.propAt(c, 'opacity', t),
        scale: store.propAt(c, 'scale', t),
        x: store.propAt(c, 'x', t),
        y: store.propAt(c, 'y', t),
        rotation: store.propAt(c, 'rotation', t),
        rotX: store.propAt(c, 'rotX', t) || 0, rotY: store.propAt(c, 'rotY', t) || 0,
        blend: c.props.blend, flipH: c.props.flipH, flipV: c.props.flipV,
        cropL: c.props.cropL, cropR: c.props.cropR, cropT: c.props.cropT, cropB: c.props.cropB,
        fx: this.noFx ? null : c.fx, time: t,
        _mc: c.masks && c.masks.length ? c : null, _key: key, _lt: lt,
        _merges: !this.noFx && c.fx ? c.fx.filter((f) => f.type === 'merge' && f.enabled !== false && f.params.media) : null, _clip: c
      };
      // corner pin: this clip is pinned onto another clip's tracked surface
      const pin = c.pinTo ? pinCorners(c, tl.clips, t) : null;
      if (pin) L.pin = pin;
      // masks set to follow the clip's motion track
      if (L.fx && c.trackData && L.fx.some((f) => f.type === 'mask' && f.params.follow)) {
        const tp = trackAt(c, t);
        if (tp) L.fx = L.fx.map((f) => (f.type === 'mask' && f.params.follow ? { ...f, params: { ...f.params, cx: tp.u, cy: tp.v } } : f));
      }
      // camera shake (smooth pseudo-random motion)
      const shake = !this.noFx && c.fx && c.fx.find((e) => e.type === 'shake' && e.enabled !== false);
      if (shake) {
        const s = shake.params.speed, a = shake.params.amount, tt = t * s;
        const nz = (x) => Math.sin(x * 1.7) * 0.5 + Math.sin(x * 3.1 + 1.3) * 0.3 + Math.sin(x * 7.3 + 2.1) * 0.2;
        L.x += nz(tt) * a;
        L.y += nz(tt + 11.7) * a;
        L.rotation += nz(tt + 5.3) * a * 0.03;
        L.scale *= 1 + a / Math.max(1, W) * 1.2;
      }
      // transitions
      const applyT = (type, prog, dir) => {
        prog = clamp(prog, 0, 1);
        if (type === 'fade') L.opacity *= prog;
        else if (type === 'wipe') L.wipe = [1, prog, dir];
        else if (type === 'slide') L.x += (1 - prog) * W * dir * -1;
        else if (type === 'zoom') { L.scale *= 0.6 + 0.4 * prog; L.opacity *= prog; }
        else if (type === 'dip') L.opacity *= prog;
      };
      if (c.props.fadeIn > 0 && lt < c.props.fadeIn) applyT(c.props.transIn, lt / c.props.fadeIn, 1);
      if (c.props.fadeOut > 0 && end - t < c.props.fadeOut) applyT(c.props.transOut, (end - t) / c.props.fadeOut, -1);

      if (c.kind === 'adjustment') { layers.push(L); continue; }
      if (c.kind === 'solid') { L.solid = true; L.color = c.color; layers.push(L); continue; }
      if (c.kind === 'compound') {
        const nested = store.timelineById(c.ref);
        if (!nested || depth >= 4) continue;
        const sub = this.buildLayers(c.in + lt, outW, outH, nested, key + '/', depth + 1);
        L.tex = this.renderer.renderNested(sub, W, H, depth, p.luts, this.bypass);
        L.sw = W; L.sh = H; L.tw = this.renderer.w; L.th = this.renderer.h; L.fill = true; L.flipV = !L.flipV;
        layers.push(L);
        continue;
      }
      if (c.kind === 'scene3d') {
        L.source = render3D(c, key, lt, outW, outH);
        L.version = true; L.sw = outW; L.sh = outH;
        layers.push(L);
        continue;
      }
      if (c.kind === 'particles') {
        this.pcanvases = this.pcanvases || new Map();
        let cv = this.pcanvases.get(key);
        if (!cv) { cv = document.createElement('canvas'); this.pcanvases.set(key, cv); }
        drawParticles(cv, c.particles, lt, outW, outH, outW / W);
        this._titleSeen.add('p:' + key);
        L.source = cv; L.version = true; L.sw = outW; L.sh = outH;
        layers.push(L);
        continue;
      }
      if (c.kind === 'title') {
        const tt = this.title(c, outW, outH, key);
        this._titleSeen.add(key);
        L.source = tt.canvas; L.version = 't' + tt.version; L.sw = outW; L.sh = outH;
        layers.push(L);
        continue;
      }
      const media = store.media(c.mediaId);
      if (!media) continue;
      if (c.kind === 'image') {
        const img = this.image(media);
        if (!img.complete || !img.naturalWidth) continue;
        L.source = img; L.version = 'img'; L.sw = img.naturalWidth; L.sh = img.naturalHeight;
        layers.push(L);
        continue;
      }
      const s = this.ensure(c, key);
      if (!s || s.el.readyState < 2) continue;
      L.source = s.el; L.version = true; L.sw = s.el.videoWidth || media.width; L.sh = s.el.videoHeight || media.height;
      layers.push(L);
    }
    if (depth === 0) for (const k of [...this.titles.keys()]) if (!this._titleSeen.has(k)) this.titles.delete(k);
    // Merge nodes: insert their input layers right above/below the clip they belong to
    if (layers.some((L) => L._merges && L._merges.length)) {
      const out = [];
      for (const L of layers) {
        const ms = L._merges || [];
        const make = (f) => this.mergeLayer(L._clip, L._key, f, t);
        ms.filter((f) => f.params.mode === 'under').forEach((f) => { const M = make(f); if (M) out.push(M); });
        out.push(L);
        ms.filter((f) => f.params.mode !== 'under').forEach((f) => { const M = make(f); if (M) out.push(M); });
      }
      layers.length = 0;
      layers.push(...out);
    }
    // drawn masks are rasterized once the source size is known
    for (const L of layers) {
      if (!L._mc || this.noFx) continue;
      const m = maskFor(L._mc, L._key, L._lt, L.sw || W, L.sh || H);
      if (m) { L.maskCanvas = m.canvas; L.maskVersion = m.version; }
    }
    return layers;
  }

  // pseudo clip that plays a Merge node's input in step with its host clip
  mergeClip(host, key, f) {
    return { id: key + '/m/' + f.id, kind: 'video', mediaId: f.params.media, trackId: host.trackId, start: host.start, duration: host.duration, in: f.params.offset || 0, props: { speed: 1 } };
  }

  mergeLayer(host, key, f, t) {
    const m = store.media(f.params.media);
    if (!m) return null;
    const L = { type: 'layer', opacity: f.params.opacity, scale: f.params.scale, x: f.params.x, y: f.params.y, rotation: 0, blend: f.params.blend, time: t };
    if (m.type === 'image') {
      const img = this.image(m);
      if (!img.complete || !img.naturalWidth) return null;
      Object.assign(L, { source: img, version: 'img', sw: img.naturalWidth, sh: img.naturalHeight });
      return L;
    }
    const pc = this.mergeClip(host, key, f);
    const s = this.ensure(pc, pc.id);
    if (!s || s.el.readyState < 2) return null;
    return Object.assign(L, { source: s.el, version: true, sw: s.el.videoWidth || m.width, sh: s.el.videoHeight || m.height });
  }

  setPreviewSize(w, h) {
    this.previewW = w; this.previewH = h;
    if (!this.exporting) { this.renderer.resize(w, h); this.needsRender = true; }
  }

  renderAt(t) {
    const p = store.project;
    const r = this.renderer;
    if (!r.w) return;
    r.beginFrame();
    const grid = this.multicamView && !this.exporting && store.activeTimeline().multicam;
    const layers = grid ? gridLayers(t, r.w, r.h) : this.buildLayers(t, r.w, r.h);
    r.render(layers, p.settings.width, p.settings.height, p.settings.background, p.luts, this.bypass);
  }

  // ---------- export helpers ----------
  async beginExport(w, h) {
    this.pause();
    this.exporting = true;
    this.renderer.resize(w, h);
  }

  endExport() {
    this.exporting = false;
    this.renderer.resize(this.previewW || 960, this.previewH || 540);
    this.needsRender = true;
  }

  async prepareFrame(t, tl = this._top(), prefix = '', depth = 0) {
    const waits = [];
    for (const track of tl.tracks.filter((x) => x.kind === 'video')) {
      if (track.hidden) continue;
      const c = tl.clips.find((c) => c.trackId === track.id && c.enabled !== false && t >= c.start && t < c.start + c.duration);
      if (!c) continue;
      if (c.kind === 'compound') {
        const nested = store.timelineById(c.ref);
        if (nested && depth < 4) waits.push(this.prepareFrame(c.in + (t - c.start), nested, prefix + c.id + '/', depth + 1));
        continue;
      }
      if (c.kind === 'scene3d') { waits.push(sceneReady(c.scene)); continue; }
      if (c.kind === 'image') {
        const m = store.media(c.mediaId);
        if (m) { const img = this.image(m); if (!img.complete) waits.push(img.decode().catch(() => {})); }
      }
      for (const f of c.fx || []) {
        if (f.type !== 'merge' || f.enabled === false) continue;
        const m = store.media(f.params.media);
        if (!m || m.type !== 'video') continue;
        const pc = this.mergeClip(c, prefix + c.id, f);
        const ms = this.ensure(pc, pc.id);
        if (!ms) continue;
        const want = pc.in + (t - c.start);
        waits.push((async () => {
          if (ms.el.readyState < 1) await waitEvent(ms.el, ['loadedmetadata', 'error'], 10000);
          if (Math.abs(ms.el.currentTime - want) > 0.0005 || ms.el.readyState < 2) { const pr = waitEvent(ms.el, ['seeked', 'error'], 8000); ms.el.currentTime = Math.min(want, Math.max(0, (ms.el.duration || want + 1) - 0.001)); await pr; }
        })());
      }
      if (c.kind !== 'video') continue;
      const s = this.ensure(c, prefix + c.id);
      if (!s) continue;
      const el = s.el;
      const desired = c.in + (t - c.start) * (c.props.speed || 1);
      waits.push((async () => {
        if (el.readyState < 1) await waitEvent(el, ['loadedmetadata', 'error'], 10000);
        if (Math.abs(el.currentTime - desired) > 0.0005 || el.readyState < 2) {
          const pr = waitEvent(el, ['seeked', 'error'], 8000);
          el.currentTime = Math.min(desired, Math.max(0, (el.duration || desired + 1) - 0.001));
          await pr;
        }
        if (el.readyState < 2) await waitEvent(el, ['canplay', 'loadeddata', 'error'], 5000);
      })());
    }
    await Promise.all(waits);
  }
}

export const engine = new Engine();
