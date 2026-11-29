// Project state, undo/redo history and all timeline editing operations.
import { uid, deepClone, Emitter, clamp } from './util.js';
import { defaultScene } from './three3d.js';
import { defaultParticles } from './particles.js';

export const ANIMATABLE = ['scale', 'x', 'y', 'rotation', 'rotX', 'rotY', 'opacity', 'volume'];

export function defaultGrade() {
  return {
    exposure: 0, contrast: 1, pivot: 0.435, saturation: 1, hue: 0, temperature: 0, tint: 0,
    shadows: 0, highlights: 0, vignette: 0, sharpen: 0,
    lift: [0, 0, 0], liftM: 0, gamma: [0, 0, 0], gammaM: 0, gain: [0, 0, 0], gainM: 0, offset: [0, 0, 0], offsetM: 0,
    curves: { m: [[0, 0], [1, 1]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] },
    lut: null, lutMix: 1
  };
}

export function defaultProps() {
  return {
    scale: 1, x: 0, y: 0, rotation: 0, rotX: 0, rotY: 0, opacity: 1, blend: 'normal', flipH: false, flipV: false,
    cropL: 0, cropR: 0, cropT: 0, cropB: 0,
    speed: 1, volume: 0, pan: 0,
    fadeIn: 0, fadeOut: 0, transIn: 'fade', transOut: 'fade'
  };
}

export function defaultTitle() {
  return {
    text: 'Your Title', font: 'Segoe UI', size: 96, color: '#ffffff', bold: true, italic: false, align: 'center',
    stroke: 0, strokeColor: '#000000', shadow: 8, bg: false, bgColor: '#000000', bgOpacity: 0.5, lineHeight: 1.15
  };
}

export function newProject() {
  return {
    version: 1,
    name: 'Untitled Project',
    settings: { width: 1920, height: 1080, fps: 30, background: '#000000' },
    media: [],
    tracks: [
      { id: uid('trk'), kind: 'video', name: 'V1', hidden: false, locked: false },
      { id: uid('trk'), kind: 'video', name: 'V2', hidden: false, locked: false },
      { id: uid('trk'), kind: 'audio', name: 'A1', mute: false, solo: false, locked: false, volume: 0, pan: 0 },
      { id: uid('trk'), kind: 'audio', name: 'A2', mute: false, solo: false, locked: false, volume: 0, pan: 0 }
    ],
    clips: [],
    markers: [],
    luts: {},
    master: { volume: 0 },
    inPoint: null,
    outPoint: null
  };
}

class Store extends Emitter {
  constructor() {
    super();
    this.project = newProject();
    this.ui = {
      playhead: 0, pps: 60, tool: 'select', snap: true, ripple: false, page: 'edit',
      selection: new Set(), selectedMedia: null, filePath: null, dirty: false, loop: false
    };
    this.undoStack = [];
    this.redoStack = [];
    this.clipboard = null;
    this._last = JSON.stringify(this.project);
  }

  // ---------- history ----------
  commit(label = '') {
    const snap = JSON.stringify(this.project);
    if (snap === this._last) { this.emit('change'); return; }
    this.undoStack.push(this._last);
    if (this.undoStack.length > 200) this.undoStack.shift();
    this.redoStack = [];
    this._last = snap;
    this.ui.dirty = true;
    this.emit('change', label);
  }

  undo() {
    if (!this.undoStack.length) return false;
    this.redoStack.push(this._last);
    this._last = this.undoStack.pop();
    this._restore();
    return true;
  }

  redo() {
    if (!this.redoStack.length) return false;
    this.undoStack.push(this._last);
    this._last = this.redoStack.pop();
    this._restore();
    return true;
  }

  _restore() {
    const media = new Map(this.project.media.map((m) => [m.id, m]));
    this.project = JSON.parse(this._last);
    // keep runtime-only media data (thumbnails, waveforms)
    for (const m of this.project.media) {
      const old = media.get(m.id);
      if (old) { m._thumb = old._thumb; m._sprite = old._sprite; m._peaks = old._peaks; }
    }
    this.restoreLutRuntime(media);
    for (const id of [...this.ui.selection]) if (!this.clip(id)) this.ui.selection.delete(id);
    this.ui.dirty = true;
    this.emit('change', 'history');
    this.emit('media');
  }

  restoreLutRuntime() { /* LUT data is stored in project.luts directly */ }

  load(project, filePath) {
    this.project = Object.assign(newProject(), project);
    const fix = (c) => {
      c.props = Object.assign(defaultProps(), c.props);
      if (c.grade) c.grade = Object.assign(defaultGrade(), c.grade);
      c.keyframes = c.keyframes || {};
    };
    this.project.clips.forEach(fix);
    this.project.timelines = this.project.timelines || [];
    this.project.timelines.forEach((tl) => tl.clips.forEach(fix));
    this.activeTimeline();
    this.ui.selection.clear();
    this.ui.playhead = 0;
    this.ui.filePath = filePath || null;
    this.ui.dirty = false;
    this.undoStack = [];
    this.redoStack = [];
    this._last = JSON.stringify(this.project);
    this.emit('load');
    this.emit('media');
    this.emit('change', 'load');
  }

  serialize() {
    return JSON.stringify(this.project, (k, v) => (k.startsWith('_') ? undefined : v), 1);
  }

  // ---------- queries ----------
  get fps() { return this.project.settings.fps; }
  clip(id) { return this.project.clips.find((c) => c.id === id); }
  track(id) { return this.project.tracks.find((t) => t.id === id); }
  media(id) { return this.project.media.find((m) => m.id === id); }
  videoTracks() { return this.project.tracks.filter((t) => t.kind === 'video'); }
  audioTracks() { return this.project.tracks.filter((t) => t.kind === 'audio'); }
  clipsOn(trackId) { return this.project.clips.filter((c) => c.trackId === trackId).sort((a, b) => a.start - b.start); }
  duration() { return this.project.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0); }
  linked(clip) {
    if (!clip.linkId) return [clip];
    return this.project.clips.filter((c) => c.linkId === clip.linkId);
  }
  withLinked(ids) {
    const out = new Set();
    for (const id of ids) {
      const c = this.clip(id);
      if (!c) continue;
      this.linked(c).forEach((l) => out.add(l.id));
    }
    return out;
  }
  selectedClips() { return [...this.ui.selection].map((id) => this.clip(id)).filter(Boolean); }
  primaryClip(kinds) {
    const sel = this.selectedClips().filter((c) => !kinds || kinds.includes(c.kind));
    return sel[0] || null;
  }
  // topmost visible video clip under time
  topVideoClipAt(t) {
    const vts = this.videoTracks();
    for (let i = vts.length - 1; i >= 0; i--) {
      if (vts[i].hidden) continue;
      const c = this.project.clips.find((c) => c.trackId === vts[i].id && c.enabled !== false && t >= c.start && t < c.start + c.duration && c.kind !== 'adjustment');
      if (c) return c;
    }
    return null;
  }
  trackLocked(trackId) { const t = this.track(trackId); return !t || t.locked; }

  // ---------- keyframes ----------
  propAt(clip, name, t) {
    const kfs = clip.keyframes && clip.keyframes[name];
    if (!kfs || !kfs.length) return clip.props[name];
    const lt = t - clip.start;
    if (lt <= kfs[0].t) return kfs[0].v;
    const last = kfs[kfs.length - 1];
    if (lt >= last.t) return last.v;
    for (let i = 0; i < kfs.length - 1; i++) {
      const a = kfs[i], b = kfs[i + 1];
      if (lt >= a.t && lt <= b.t) {
        let u = (lt - a.t) / Math.max(1e-6, b.t - a.t);
        if (a.ease) u = u * u * (3 - 2 * u);
        return a.v + (b.v - a.v) * u;
      }
    }
    return clip.props[name];
  }
  hasKeyframes(clip, name) { return !!(clip.keyframes && clip.keyframes[name] && clip.keyframes[name].length); }
  keyframeAt(clip, name, t) {
    const lt = t - clip.start, eps = 0.5 / this.fps;
    return (clip.keyframes[name] || []).find((k) => Math.abs(k.t - lt) < eps);
  }
  setKeyframe(clip, name, t, v) {
    clip.keyframes = clip.keyframes || {};
    const list = clip.keyframes[name] = clip.keyframes[name] || [];
    const lt = clamp(t - clip.start, 0, clip.duration);
    const ex = this.keyframeAt(clip, name, t);
    if (ex) ex.v = v; else list.push({ t: lt, v, ease: true });
    list.sort((a, b) => a.t - b.t);
  }
  removeKeyframe(clip, name, t) {
    const ex = this.keyframeAt(clip, name, t);
    if (!ex) return;
    clip.keyframes[name] = clip.keyframes[name].filter((k) => k !== ex);
    if (!clip.keyframes[name].length) delete clip.keyframes[name];
  }
  // Set a property respecting keyframes (if the property is animated, writes a keyframe at the playhead)
  setProp(clip, name, v) {
    if (ANIMATABLE.includes(name) && this.hasKeyframes(clip, name)) {
      const t = this.ui.playhead;
      if (t >= clip.start && t <= clip.start + clip.duration) { this.setKeyframe(clip, name, t, v); return; }
    }
    clip.props[name] = v;
  }

  // ---------- media ----------
  addMedia(info) {
    const m = {
      id: uid('med'), name: info.name, path: info.path, playPath: info.playPath || info.path, type: info.type,
      duration: info.duration, width: info.width, height: info.height, fps: info.fps, hasAudio: info.hasAudio,
      hasVideo: info.hasVideo, vcodec: info.vcodec, acodec: info.acodec, proxy: info.proxy || null
    };
    this.project.media.push(m);
    this.emit('media');
    return m;
  }

  removeMedia(id) {
    this.project.media = this.project.media.filter((m) => m.id !== id);
    this.project.clips = this.project.clips.filter((c) => c.mediaId !== id);
    if (this.ui.selectedMedia === id) this.ui.selectedMedia = null;
    this.emit('media');
    this.commit('remove media');
  }

  // ---------- clips ----------
  makeClip(kind, trackId, start, duration, extra = {}) {
    const c = {
      id: uid('clp'), kind, trackId, start, duration, in: 0, name: extra.name || kind,
      mediaId: extra.mediaId || null, linkId: extra.linkId || null, enabled: true,
      props: Object.assign(defaultProps(), extra.props || {}), keyframes: {}
    };
    if (kind !== 'audio') c.grade = defaultGrade();
    if (kind === 'title') c.title = Object.assign(defaultTitle(), extra.title || {});
    if (kind === 'solid') c.color = extra.color || '#1e3a5f';
    if (kind === 'particles') c.particles = extra.particles || defaultParticles(extra.ptype || 'snow');
    if (kind === 'scene3d') c.scene = extra.scene || defaultScene();
    if (kind === 'audio') delete c.grade;
    return c;
  }

  // Overwrite: clear [a,b) on a track, trimming/splitting clips that overlap
  clearRange(trackId, a, b, exclude = new Set()) {
    const out = [];
    for (const c of this.project.clips) {
      if (c.trackId !== trackId || exclude.has(c.id)) { out.push(c); continue; }
      const s = c.start, e = c.start + c.duration;
      if (e <= a + 1e-6 || s >= b - 1e-6) { out.push(c); continue; }
      if (s >= a && e <= b) continue; // fully covered -> removed
      if (s < a && e > b) { // split around
        const right = deepClone(c);
        right.id = uid('clp');
        const cut = b - s;
        right.start = b; right.in = c.in + cut * (c.props.speed || 1); right.duration = e - b;
        right.props.fadeIn = 0;
        shiftKeyframes(right, -cut, right.duration);
        c.duration = a - s; c.props.fadeOut = 0;
        shiftKeyframes(c, 0, c.duration);
        if (c.linkId) right.linkId = null;
        out.push(c, right);
        continue;
      }
      if (s < a) { c.duration = a - s; c.props.fadeOut = Math.min(c.props.fadeOut, c.duration); shiftKeyframes(c, 0, c.duration); out.push(c); continue; }
      // e > b, s >= a
      const cut = b - s;
      c.start = b; c.in += cut * (c.props.speed || 1); c.duration = e - b;
      c.props.fadeIn = Math.min(c.props.fadeIn, c.duration);
      shiftKeyframes(c, -cut, c.duration);
      out.push(c);
    }
    this.project.clips = out;
  }

  // Insert a media item into the timeline (creates linked audio for video with sound)
  placeMedia(media, trackId, start) {
    let track = this.track(trackId);
    const fps = this.fps;
    start = Math.max(0, Math.round(start * fps) / fps);
    const dur = media.type === 'image' ? 5 : media.duration;
    const placed = [];
    if (!track) track = media.type === 'audio' ? this.audioTracks()[0] : this.videoTracks()[0];
    if (media.type === 'audio' && track.kind !== 'audio') track = this.audioTracks()[0] || this.addTrack('audio');
    const wantVideo = media.type !== 'audio' && track.kind === 'video';
    const wantAudio = media.type === 'audio' || (media.hasAudio && media.type === 'video');
    const linkId = wantVideo && wantAudio ? uid('lnk') : null;
    if (wantVideo) {
      const c = this.makeClip(media.type === 'image' ? 'image' : 'video', track.id, start, dur, { mediaId: media.id, name: media.name, linkId });
      this.clearRange(track.id, start, start + dur);
      this.project.clips.push(c);
      placed.push(c);
    }
    if (wantAudio) {
      let at = track.kind === 'audio' ? track : null;
      if (!at) {
        const vi = this.videoTracks().indexOf(track);
        at = this.audioTracks()[vi] || this.audioTracks()[0] || this.addTrack('audio');
      }
      const c = this.makeClip('audio', at.id, start, dur, { mediaId: media.id, name: media.name, linkId });
      this.clearRange(at.id, start, start + dur);
      this.project.clips.push(c);
      placed.push(c);
    }
    return placed;
  }

  addGenerated(kind, start, extra = {}) {
    const vts = this.videoTracks();
    const dur = extra.duration || 5;
    // use the top-most video track if it is free in that range, otherwise add a new track on top
    let track = vts[vts.length - 1];
    const busy = (t) => this.project.clips.some((c) => c.trackId === t.id && c.start < start + dur && c.start + c.duration > start);
    if (!track || track.locked || busy(track)) track = this.addTrack('video');
    const name = kind === 'title' ? 'Title' : kind === 'solid' ? 'Solid Color' : kind === 'particles' ? 'Particles' : kind === 'scene3d' ? '3D Scene' : 'Adjustment';
    const c = this.makeClip(kind, track.id, start, dur, { name, ...extra });
    this.project.clips.push(c);
    return c;
  }

  addTrack(kind) {
    const list = kind === 'video' ? this.videoTracks() : this.audioTracks();
    const t = kind === 'video'
      ? { id: uid('trk'), kind, name: 'V' + (list.length + 1), hidden: false, locked: false }
      : { id: uid('trk'), kind, name: 'A' + (list.length + 1), mute: false, solo: false, locked: false, volume: 0, pan: 0 };
    const idx = kind === 'video' ? this.project.tracks.indexOf(list[list.length - 1]) + 1 : this.project.tracks.length;
    this.project.tracks.splice(idx, 0, t);
    return t;
  }

  removeTrack(id) {
    const t = this.track(id);
    if (!t) return;
    const same = this.project.tracks.filter((x) => x.kind === t.kind);
    if (same.length <= 1) return false;
    this.project.tracks = this.project.tracks.filter((x) => x.id !== id);
    this.project.clips = this.project.clips.filter((c) => c.trackId !== id);
    return true;
  }

  splitClip(c, t) {
    if (t <= c.start + 1e-4 || t >= c.start + c.duration - 1e-4) return null;
    const right = deepClone(c);
    right.id = uid('clp');
    const cut = t - c.start;
    right.start = t;
    right.in = c.in + cut * (c.props.speed || 1);
    right.duration = c.duration - cut;
    right.props.fadeIn = 0;
    shiftKeyframes(right, -cut, right.duration);
    c.duration = cut;
    c.props.fadeOut = 0;
    shiftKeyframes(c, 0, c.duration);
    this.project.clips.push(right);
    return right;
  }

  splitAt(t, onlySelected = true) {
    let targets = this.selectedClips().filter((c) => t > c.start && t < c.start + c.duration);
    if (!targets.length || !onlySelected) {
      targets = this.project.clips.filter((c) => t > c.start && t < c.start + c.duration && !this.trackLocked(c.trackId));
    } else {
      targets = [...this.withLinked(targets.map((c) => c.id))].map((id) => this.clip(id)).filter((c) => t > c.start && t < c.start + c.duration);
    }
    const linkMap = new Map();
    let n = 0;
    for (const c of targets) {
      const r = this.splitClip(c, t);
      if (!r) continue;
      n++;
      if (c.linkId) {
        if (!linkMap.has(c.linkId)) linkMap.set(c.linkId, uid('lnk'));
        r.linkId = linkMap.get(c.linkId);
      }
    }
    return n;
  }

  deleteClips(ids, ripple = false) {
    const all = this.withLinked(ids);
    const removed = this.project.clips.filter((c) => all.has(c.id) && !this.trackLocked(c.trackId));
    if (!removed.length) return;
    const rmIds = new Set(removed.map((c) => c.id));
    this.project.clips = this.project.clips.filter((c) => !rmIds.has(c.id));
    if (ripple) {
      // close gaps on the affected tracks
      const byTrack = new Map();
      for (const c of removed) {
        if (!byTrack.has(c.trackId)) byTrack.set(c.trackId, []);
        byTrack.get(c.trackId).push(c);
      }
      // use the earliest removed region as the gap applied to all affected tracks for sync
      const start = Math.min(...removed.map((c) => c.start));
      const end = Math.max(...removed.map((c) => c.start + c.duration));
      const gap = end - start;
      const tracks = new Set(removed.map((c) => c.trackId));
      for (const c of this.project.clips) {
        if (tracks.has(c.trackId) && c.start >= end - 1e-6 && !this.trackLocked(c.trackId)) c.start -= gap;
      }
    }
    for (const id of rmIds) this.ui.selection.delete(id);
  }

  toggleLink(ids) {
    const clips = [...ids].map((id) => this.clip(id)).filter(Boolean);
    if (!clips.length) return;
    const anyLinked = clips.some((c) => c.linkId);
    if (anyLinked) {
      const links = new Set(clips.map((c) => c.linkId).filter(Boolean));
      this.project.clips.forEach((c) => { if (links.has(c.linkId)) c.linkId = null; });
      return 'unlinked';
    }
    if (clips.length < 2) return null;
    const l = uid('lnk');
    clips.forEach((c) => (c.linkId = l));
    return 'linked';
  }

  copySelection() {
    const clips = [...this.withLinked(this.ui.selection)].map((id) => this.clip(id)).filter(Boolean);
    if (!clips.length) return 0;
    const base = Math.min(...clips.map((c) => c.start));
    this.clipboard = clips.map((c) => ({ ...deepClone(c), start: c.start - base }));
    return clips.length;
  }

  paste(at) {
    if (!this.clipboard) return [];
    const linkMap = new Map();
    const made = [];
    for (const src of this.clipboard) {
      const c = deepClone(src);
      c.id = uid('clp');
      c.start = at + src.start;
      if (c.linkId) {
        if (!linkMap.has(c.linkId)) linkMap.set(c.linkId, uid('lnk'));
        c.linkId = linkMap.get(c.linkId);
      }
      if (!this.track(c.trackId)) continue;
      this.clearRange(c.trackId, c.start, c.start + c.duration);
      this.project.clips.push(c);
      made.push(c);
    }
    return made;
  }

  // max allowed duration for a clip given its media and in point
  maxDuration(c, inPoint = c.in) {
    if (c.kind === 'compound') return Math.max(1 / this.fps, this.timelineDuration(this.timelineById(c.ref)) - inPoint);
    const m = this.media(c.mediaId);
    if (!m || m.type === 'image') return Infinity;
    return (m.duration - inPoint) / (c.props.speed || 1);
  }

  addMarker(t, color = '#4fc3f7', name = '') {
    this.project.markers.push({ id: uid('mrk'), t, color, name });
  }

  // ---------- multiple timelines & compound clips ----------
  // The active timeline lives in project.tracks/clips/markers; others are stored in project.timelines.
  activeTimeline() {
    const p = this.project;
    if (!p.activeTimeline) p.activeTimeline = { id: uid('tl'), name: 'Timeline 1' };
    if (!p.timelines) p.timelines = [];
    return p.activeTimeline;
  }
  timelineList() {
    const a = this.activeTimeline();
    return [{ id: a.id, name: a.name, compound: !!a.compound, active: true }, ...this.project.timelines.map((t) => ({ id: t.id, name: t.name, compound: !!t.compound, active: false }))];
  }
  // {tracks, clips} view of any timeline (the active one or a stored one)
  timelineById(id) {
    const a = this.activeTimeline();
    if (id === a.id) return { id: a.id, name: a.name, tracks: this.project.tracks, clips: this.project.clips, markers: this.project.markers };
    return this.project.timelines.find((t) => t.id === id) || null;
  }
  timelineDuration(tl) { return tl ? tl.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0) : 0; }
  trackAnywhere(id) {
    return this.project.tracks.find((t) => t.id === id) || (this.project.timelines || []).reduce((f, tl) => f || tl.tracks.find((t) => t.id === id), null);
  }
  _stashActive() {
    const p = this.project, a = this.activeTimeline();
    return { ...a, tracks: p.tracks, clips: p.clips, markers: p.markers, inPoint: p.inPoint, outPoint: p.outPoint };
  }
  _loadTimeline(tl) {
    const p = this.project;
    p.activeTimeline = { id: tl.id, name: tl.name, compound: !!tl.compound, multicam: !!tl.multicam };
    p.tracks = tl.tracks; p.clips = tl.clips; p.markers = tl.markers || []; p.inPoint = tl.inPoint ?? null; p.outPoint = tl.outPoint ?? null;
    this.ui.selection.clear();
  }
  switchTimeline(id) {
    const a = this.activeTimeline();
    if (id === a.id) return;
    const target = this.project.timelines.find((t) => t.id === id);
    if (!target) return;
    this.project.timelines = this.project.timelines.filter((t) => t !== target);
    this.project.timelines.unshift(this._stashActive());
    this._loadTimeline(target);
  }
  newTimeline(name, from = null) {
    const fresh = from ? deepClone(from) : { tracks: newProject().tracks, clips: [], markers: [] };
    fresh.id = uid('tl');
    fresh.name = name;
    fresh.compound = false;
    this.project.timelines.unshift(this._stashActive());
    this._loadTimeline(fresh);
  }
  duplicateTimeline(name) {
    const copy = deepClone(this._stashActive());
    // new ids so the copy is independent
    const map = new Map();
    copy.tracks.forEach((t) => { const n = uid('trk'); map.set(t.id, n); t.id = n; });
    copy.clips.forEach((c) => { c.id = uid('clp'); c.trackId = map.get(c.trackId); });
    this.newTimeline(name, copy);
  }
  deleteTimeline(id) {
    const a = this.activeTimeline();
    const used = (tid) => [this.project.clips, ...this.project.timelines.map((t) => t.clips)].some((cl) => cl.some((c) => c.kind === 'compound' && c.ref === tid));
    if (used(id)) return 'in-use';
    if (id === a.id) {
      const next = this.project.timelines.find((t) => !t.compound) || this.project.timelines[0];
      if (!next) return 'last';
      this.project.timelines = this.project.timelines.filter((t) => t !== next);
      this._loadTimeline(next);
    } else this.project.timelines = this.project.timelines.filter((t) => t.id !== id);
    return 'ok';
  }

  // Move the selected clips into a new nested timeline and put one compound clip in their place.
  createCompound(ids, name) {
    const clips = [...this.withLinked(ids)].map((id) => this.clip(id)).filter(Boolean);
    if (!clips.length) return null;
    const start = Math.min(...clips.map((c) => c.start));
    const end = Math.max(...clips.map((c) => c.start + c.duration));
    const usedTracks = this.project.tracks.filter((t) => clips.some((c) => c.trackId === t.id));
    const map = new Map();
    const tracks = usedTracks.map((t) => { const n = { ...deepClone(t), id: uid('trk') }; map.set(t.id, n.id); return n; });
    if (!tracks.some((t) => t.kind === 'video')) tracks.unshift({ id: uid('trk'), kind: 'video', name: 'V1', hidden: false, locked: false });
    if (!tracks.some((t) => t.kind === 'audio')) tracks.push({ id: uid('trk'), kind: 'audio', name: 'A1', mute: false, solo: false, locked: false, volume: 0, pan: 0 });
    const nestedClips = clips.map((c) => ({ ...deepClone(c), start: c.start - start, trackId: map.get(c.trackId) }));
    const tl = { id: uid('tl'), name, compound: true, tracks, clips: nestedClips, markers: [] };
    this.project.timelines.push(tl);
    const rm = new Set(clips.map((c) => c.id));
    this.project.clips = this.project.clips.filter((c) => !rm.has(c.id));
    const host = usedTracks.find((t) => t.kind === 'video') || this.videoTracks()[0];
    const comp = this.makeClip('compound', host.id, start, end - start, { name });
    comp.ref = tl.id;
    this.clearRange(host.id, start, end);
    this.project.clips.push(comp);
    this.ui.selection = new Set([comp.id]);
    return comp;
  }

  // Put a compound clip's contents back onto the current timeline.
  decompose(comp) {
    const tl = this.timelineById(comp.ref);
    if (!tl || comp.kind !== 'compound') return 0;
    const offset = comp.start - comp.in;
    const vids = this.videoTracks(), auds = this.audioTracks();
    const nv = tl.tracks.filter((t) => t.kind === 'video'), na = tl.tracks.filter((t) => t.kind === 'audio');
    const hostIdx = Math.max(0, vids.findIndex((t) => t.id === comp.trackId));
    const target = (t) => {
      if (t.kind === 'video') { const i = hostIdx + nv.indexOf(t); while (this.videoTracks().length <= i) this.addTrack('video'); return this.videoTracks()[i].id; }
      const i = na.indexOf(t); while (this.audioTracks().length <= i) this.addTrack('audio'); return this.audioTracks()[i].id;
    };
    this.project.clips = this.project.clips.filter((c) => c !== comp);
    let n = 0;
    const linkMap = new Map();
    for (const c of tl.clips) {
      const s = c.start + offset, e = s + c.duration;
      const a = Math.max(s, comp.start), b = Math.min(e, comp.start + comp.duration);
      if (b - a < 1e-3) continue;
      const k = deepClone(c);
      k.id = uid('clp');
      if (k.linkId) { if (!linkMap.has(k.linkId)) linkMap.set(k.linkId, uid('lnk')); k.linkId = linkMap.get(k.linkId); }
      k.trackId = target(tl.tracks.find((t) => t.id === c.trackId));
      k.in = c.in + (a - s) * (c.props.speed || 1);
      k.start = a; k.duration = b - a;
      this.clearRange(k.trackId, k.start, k.start + k.duration);
      this.project.clips.push(k);
      n++;
    }
    const stillUsed = [this.project.clips, ...this.project.timelines.map((t) => t.clips)].some((cl) => cl.some((c) => c.kind === 'compound' && c.ref === tl.id));
    if (!stillUsed) this.project.timelines = this.project.timelines.filter((t) => t.id !== tl.id);
    return n;
  }
}

export function shiftKeyframes(c, delta, dur) {
  if (!c.keyframes) return;
  for (const k of Object.keys(c.keyframes)) {
    c.keyframes[k] = c.keyframes[k].map((f) => ({ ...f, t: f.t + delta })).filter((f) => f.t >= -1e-6 && f.t <= dur + 1e-6);
    if (!c.keyframes[k].length) delete c.keyframes[k];
  }
}

export const store = new Store();
window.__nitviStore = store;
