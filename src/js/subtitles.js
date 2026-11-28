// Subtitles: a dedicated "Subtitles" video track of styled title clips, with SRT / WebVTT import and export.
import { store } from './store.js';
import { engine } from './engine.js';
import { toast, contextMenu } from './util.js';

const api = window.nitvi;

function parseTime(s) {
  const m = s.trim().match(/(?:(\d+):)?(\d+):(\d+)[,.](\d{1,3})/);
  if (!m) return null;
  return (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4].padEnd(3, '0')) / 1000;
}

// Parses SRT and WebVTT into [{start, end, text}]
export function parseSubs(text) {
  const out = [];
  const blocks = text.replace(/\r/g, '').replace(/^﻿/, '').split(/\n\s*\n/);
  for (const b of blocks) {
    const lines = b.split('\n').filter((l) => l.trim() !== '');
    const i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    const [a, z] = lines[i].split('-->');
    const start = parseTime(a), end = parseTime(z.split(' ').filter(Boolean)[0] || z);
    if (start == null || end == null || end <= start) continue;
    const body = lines.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim();
    if (body) out.push({ start, end, text: body });
  }
  return out;
}

const fmt = (t, sep) => {
  const ms = Math.round(t * 1000);
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000), r = ms % 1000;
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(h)}:${p(m)}:${p(s)}${sep}${p(r, 3)}`;
};

export function subtitleClips() {
  return store.project.clips.filter((c) => c.kind === 'title' && c.title.subtitle && c.enabled !== false).sort((a, b) => a.start - b.start);
}

export function toSRT(clips = subtitleClips(), offset = 0) {
  return clips.map((c, i) => `${i + 1}\n${fmt(Math.max(0, c.start - offset), ',')} --> ${fmt(Math.max(0, c.start + c.duration - offset), ',')}\n${c.title.text}\n`).join('\n');
}

function subtitleTrack() {
  let t = store.project.tracks.find((x) => x.kind === 'video' && x.subtitles);
  if (!t) {
    t = store.addTrack('video');
    t.name = 'Subtitles';
    t.subtitles = true;
  }
  return t;
}

export function makeSubtitle(start, end, text) {
  const s = store.project.settings;
  const k = s.height / 1080;
  const track = subtitleTrack();
  const c = store.makeClip('title', track.id, start, Math.max(0.2, end - start), {
    name: 'Subtitle',
    title: { text, size: 52 * k, bold: false, shadow: 0, stroke: 0, bg: true, bgColor: '#000000', bgOpacity: 0.6, subtitle: true, lineHeight: 1.2 }
  });
  c.props.y = s.height * 0.38;
  store.clearRange(track.id, c.start, c.start + c.duration);
  store.project.clips.push(c);
  return c;
}

export async function importSubs() {
  const r = await api.openSubs();
  if (!r) return;
  const items = parseSubs(r.text);
  if (!items.length) { toast('No subtitles found in that file'); return; }
  const at = store.ui.playhead > 0.01 ? store.ui.playhead : 0;
  for (const it of items) makeSubtitle(at + it.start, at + it.end, it.text);
  store.commit('import subtitles');
  engine.needsRender = true;
  toast(`Imported ${items.length} subtitles`);
}

export async function exportSubs(path) {
  const clips = subtitleClips();
  if (!clips.length) { toast('There are no subtitles to export'); return null; }
  const saved = await api.saveSubs(toSRT(clips), path || `${store.project.name}.srt`, !!path);
  if (saved) toast('Subtitles saved: ' + saved.split(/[\\/]/).pop());
  return saved;
}

export function addSubtitleAtPlayhead() {
  const t = store.ui.playhead;
  const c = makeSubtitle(t, t + 3, 'New subtitle');
  store.ui.selection = new Set([c.id]);
  store.commit('add subtitle');
  store.emit('selection');
  engine.needsRender = true;
}

export function subtitleMenu(x, y) {
  contextMenu(x, y, [
    { label: 'Add subtitle at playhead', key: 'Shift+T', action: addSubtitleAtPlayhead },
    { label: 'Import subtitles (.srt / .vtt)…', action: importSubs },
    { label: 'Export subtitles (.srt)…', disabled: !subtitleClips().length, action: () => exportSubs() }
  ]);
}
