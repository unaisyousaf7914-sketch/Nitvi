// Course viewer: lesson list, progress per user, and read-aloud (offline Windows/Mac voices via speechSynthesis).
import { $, el } from './util.js';
import { ICON } from './icons.js';
import { MODULES, ALL_LESSONS } from './course-content.js';
import { currentUser } from './users.js';

let current = null;
let speaking = false;
let queue = [];
let rate = 1;
let voiceName = null;

const progKey = () => 'nitvi-course-' + currentUser().id;
function progress() { try { return JSON.parse(localStorage.getItem(progKey()) || '{}'); } catch (e) { return {}; } }
function setDone(id, done) {
  const p = progress();
  if (done) p[id] = Date.now(); else delete p[id];
  try { localStorage.setItem(progKey(), JSON.stringify(p)); } catch (e) {}
}
try { rate = +localStorage.getItem('nitvi-tts-rate') || 1; voiceName = localStorage.getItem('nitvi-tts-voice'); } catch (e) {}

// ---------- speech ----------
function voices() { return (window.speechSynthesis && speechSynthesis.getVoices()) || []; }
function pickVoice() {
  const vs = voices();
  return vs.find((v) => v.name === voiceName) || vs.find((v) => /en[-_](US|GB|IN)/i.test(v.lang)) || vs[0] || null;
}

function stopSpeaking() {
  speaking = false;
  queue = [];
  if (window.speechSynthesis) speechSynthesis.cancel();
  document.querySelectorAll('.co-say').forEach((n) => n.classList.remove('co-say'));
  const b = $('#coPlay');
  if (b) b.innerHTML = ICON.play + '<span>Read aloud</span>';
}

function speakFrom(nodes, i) {
  if (!speaking || i >= nodes.length) { stopSpeaking(); return; }
  const n = nodes[i];
  document.querySelectorAll('.co-say').forEach((x) => x.classList.remove('co-say'));
  n.classList.add('co-say');
  n.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const u = new SpeechSynthesisUtterance(n.dataset.say || n.textContent);
  const v = pickVoice();
  if (v) u.voice = v;
  u.rate = rate;
  u.onend = () => speakFrom(nodes, i + 1);
  u.onerror = () => speakFrom(nodes, i + 1);
  speechSynthesis.speak(u);
}

function toggleSpeak() {
  if (!window.speechSynthesis) return;
  if (speaking) { stopSpeaking(); return; }
  speaking = true;
  $('#coPlay').innerHTML = ICON.pause + '<span>Stop reading</span>';
  const nodes = [...document.querySelectorAll('#coBody [data-read]')];
  // start from a clicked paragraph if one is marked, else from the top
  const startAt = Math.max(0, nodes.findIndex((n) => n.classList.contains('co-start')));
  speakFrom(nodes, startAt);
}

// ---------- rendering ----------
function block(b) {
  if (typeof b === 'string') return el('p', { 'data-read': '' }, b);
  if (b.h) return el('h3', { 'data-read': '' }, b.h);
  if (b.steps) return el('ol', {}, b.steps.map((s, i) => el('li', { 'data-read': '', 'data-say': `Step ${i + 1}. ${s}` }, s)));
  if (b.list) return el('ul', {}, b.list.map((s) => el('li', { 'data-read': '' }, s)));
  return null;
}

function renderNav() {
  const nav = $('#coNav');
  const p = progress();
  const done = ALL_LESSONS.filter((l) => p[l.id]).length;
  nav.innerHTML = '';
  nav.appendChild(el('div', { class: 'co-brand' },
    el('b', {}, 'Nitvi Course'),
    el('div', { class: 'muted small' }, `${done} of ${ALL_LESSONS.length} lessons done`),
    el('div', { class: 'progress-bar' }, el('div', { style: { width: (done / ALL_LESSONS.length) * 100 + '%' } }))));
  for (const m of MODULES) {
    nav.appendChild(el('div', { class: 'co-mod' }, m.title));
    for (const l of m.lessons) {
      const b = el('button', { class: (current === l.id ? 'active ' : '') + (p[l.id] ? 'done' : ''), onclick: () => openCourse(l.id) },
        el('i', { class: 'co-check' }, p[l.id] ? '✓' : ''), el('span', {}, l.title), el('small', {}, `${l.minutes} min`));
      nav.appendChild(b);
    }
  }
}

export function openCourse(id, hooks) {
  if (hooks) openCourse.hooks = hooks;
  stopSpeaking();
  const p = progress();
  current = id || current || (ALL_LESSONS.find((l) => !p[l.id]) || ALL_LESSONS[0]).id;
  const root = $('#course');
  if (!root.dataset.built) {
    root.innerHTML = '';
    root.append(el('nav', { id: 'coNav', class: 'co-nav' }), el('div', { class: 'co-main', id: 'coMain' }),
      el('button', { class: 'guide-close', title: 'Close (Esc)', onclick: closeCourse }, '✕'));
    root.dataset.built = '1';
  }
  const lesson = ALL_LESSONS.find((l) => l.id === current);
  const idx = ALL_LESSONS.indexOf(lesson);
  renderNav();
  const main = $('#coMain');
  main.innerHTML = '';
  // toolbar: read aloud, voice, speed
  const play = el('button', { id: 'coPlay', class: 'primary', onclick: toggleSpeak });
  play.innerHTML = ICON.play + '<span>Read aloud</span>';
  const vsel = el('select', { title: 'Voice' });
  const fillVoices = () => {
    vsel.innerHTML = '';
    const vs = voices();
    if (!vs.length) vsel.appendChild(el('option', {}, 'Default voice'));
    vs.forEach((v) => vsel.appendChild(el('option', { value: v.name }, `${v.name.replace('Microsoft ', '')} (${v.lang})`)));
    const pv = pickVoice();
    if (pv) vsel.value = pv.name;
  };
  fillVoices();
  if (window.speechSynthesis) speechSynthesis.onvoiceschanged = fillVoices;
  vsel.addEventListener('change', () => { voiceName = vsel.value; try { localStorage.setItem('nitvi-tts-voice', voiceName); } catch (e) {} });
  const spd = el('select', { title: 'Reading speed' }, [0.75, 0.9, 1, 1.15, 1.3, 1.5].map((r) => el('option', { value: r }, r === 1 ? 'Normal speed' : `${r}×`)));
  spd.value = String(rate);
  spd.addEventListener('change', () => { rate = +spd.value; try { localStorage.setItem('nitvi-tts-rate', rate); } catch (e) {} });
  const bar = el('div', { class: 'co-bar' }, play, vsel, spd, el('span', { style: { flex: 1 } }),
    lesson.page && openCourse.hooks ? el('button', { onclick: () => { closeCourse(); openCourse.hooks.setPage(lesson.page); } }, 'Try it now →') : null);
  const body = el('article', { id: 'coBody', class: 'co-body guide-body' },
    el('div', { class: 'co-kicker' }, `${lesson.module} · Lesson ${idx + 1} of ${ALL_LESSONS.length} · ${lesson.minutes} min`),
    el('h2', { 'data-read': '' }, lesson.title),
    el('div', { class: 'co-goal', 'data-read': '', 'data-say': 'Goal. ' + lesson.goal }, el('b', {}, 'Goal: '), lesson.goal),
    lesson.body.map(block),
    el('div', { class: 'co-box practice' }, el('b', {}, 'Practice'), el('p', { 'data-read': '', 'data-say': 'Practice. ' + lesson.practice }, lesson.practice)),
    lesson.tips && lesson.tips.length ? el('div', { class: 'co-box tips' }, el('b', {}, 'Pro tips'), el('ul', {}, lesson.tips.map((t) => el('li', { 'data-read': '' }, t)))) : null);
  // click any paragraph to start reading from there
  body.querySelectorAll('[data-read]').forEach((n) => n.addEventListener('dblclick', () => {
    body.querySelectorAll('.co-start').forEach((x) => x.classList.remove('co-start'));
    n.classList.add('co-start');
    stopSpeaking();
    toggleSpeak();
  }));
  const isDone = !!progress()[lesson.id];
  const doneBtn = el('button', { class: isDone ? '' : 'primary', onclick: () => {
    setDone(lesson.id, !isDone);
    if (!isDone && idx < ALL_LESSONS.length - 1) openCourse(ALL_LESSONS[idx + 1].id); else openCourse(lesson.id);
  } }, isDone ? '✓ Completed (click to undo)' : 'Mark complete & continue →');
  const pager = el('div', { class: 'guide-pager' },
    idx > 0 ? el('button', { onclick: () => openCourse(ALL_LESSONS[idx - 1].id) }, '← ' + ALL_LESSONS[idx - 1].title) : el('span'),
    doneBtn);
  body.appendChild(pager);
  main.append(bar, body);
  main.scrollTop = 0;
  root.style.display = 'grid';
}

export function closeCourse() { stopSpeaking(); $('#course').style.display = 'none'; }
export const courseOpen = () => $('#course') && $('#course').style.display === 'grid';
export const courseLessonCount = ALL_LESSONS.length;
export function courseProgress() { const p = progress(); return ALL_LESSONS.filter((l) => p[l.id]).length; }
