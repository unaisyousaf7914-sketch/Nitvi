// Home screen: create a project, open recent projects, open the guide.
import { $, el, toast, contextMenu } from './util.js';
import { ICON } from './icons.js';
import { openGuide } from './guide.js';
import { BRAND } from './brands.js';
import { courseProgress, courseLessonCount } from './course.js';
import { currentUser, avatarEl, changePicture, showProfilePicker } from './users.js';

const api = window.nitvi;
const recentKey = () => 'nitvi-recent-' + currentUser().id;

export function getRecent() {
  try { return JSON.parse(localStorage.getItem(recentKey()) || '[]'); } catch (e) { return []; }
}

export function addRecent(entry) {
  const list = getRecent().filter((r) => r.path !== entry.path);
  list.unshift({ ...entry, opened: Date.now() });
  try { localStorage.setItem(recentKey(), JSON.stringify(list.slice(0, 30))); } catch (e) {}
}

function removeRecent(path) {
  try { localStorage.setItem(recentKey(), JSON.stringify(getRecent().filter((r) => r.path !== path))); } catch (e) {}
}

const RES = [
  ['15360x8640', '16K', '16:9'], ['7680x4320', '8K Ultra HD', '16:9'],
  ['1920x1080', 'Full HD 1080p', '16:9'], ['3840x2160', '4K Ultra HD', '16:9'], ['1280x720', 'HD 720p', '16:9'],
  ['1080x1920', 'Vertical (TikTok, Reels, Shorts)', '9:16'], ['1080x1080', 'Square (Instagram)', '1:1'], ['1080x1350', 'Portrait (Instagram, Facebook)', '4:5'],
  ['2560x1440', 'QHD 1440p', '16:9'], ['4096x2160', 'DCI 4K Cinema', '17:9']
];

let handlers = {};
let query = '';

function ago(ms) {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  if (s < 86400 * 7) return Math.floor(s / 86400) + ' days ago';
  return new Date(ms).toLocaleDateString();
}

async function projectList() {
  const me = currentUser().id;
  const found = (await api.listProjects()).filter((p) => !p.owner || p.owner === me);
  const map = new Map(found.map((p) => [p.path.toLowerCase(), p]));
  for (const r of getRecent()) {
    const key = r.path.toLowerCase();
    if (map.has(key)) { map.get(key).opened = r.opened; continue; }
    const m = await api.statPath(r.path);
    if (m == null) continue; // file no longer exists
    map.set(key, { ...r, modified: m });
  }
  return [...map.values()].sort((a, b) => Math.max(b.modified || 0, b.opened || 0) - Math.max(a.modified || 0, a.opened || 0));
}

export async function showHome(h) {
  if (h) handlers = h;
  const root = $('#home');
  root.style.display = 'grid';
  document.body.classList.add('at-home');
  const dir = await api.defaultDir();

  // ----- sidebar -----
  const side = el('aside', { class: 'home-side' });
  side.append(
    btn('plus', 'New Project', () => $('#homeName').focus(), 'primary'),
    btn('folder', 'Open Project…', () => handlers.open()),
    btn('grad', `Course · ${courseProgress()}/${courseLessonCount} lessons`, () => window.__openCourse && window.__openCourse()),
    btn('book', 'Guide', () => openGuide('start')),
    el('div', { class: 'home-sep' }, 'Labs'),
    btn('cube', '3D Modeling Lab', () => window.__open3DLab && window.__open3DLab(), 'lab-btn lab-3d'),
    btn('image', 'Picture Lab', () => window.__openLab && window.__openLab('picture'), 'lab-btn lab-pic'),
    btn('design', 'Design Lab', () => window.__openLab && window.__openLab('design'), 'lab-btn lab-design'),
    btn('motion', 'Animation Lab', () => window.__openLab && window.__openLab('anim'), 'lab-btn lab-anim'),
    btn('cartoon', 'Cartoon Lab', () => window.__openLab && window.__openLab('cartoon'), 'lab-btn lab-cartoon'),
    btn('wand', 'Project Maker', () => window.__openProjectMaker && window.__openProjectMaker(), 'lab-btn lab-maker'),
    btn('download', 'Free assets online', () => window.__openAssets && window.__openAssets('images'), 'lab-btn lab-assets'),
    el('div', { class: 'home-spacer' }),
    el('div', { class: 'profile-card' }, avatarEl(currentUser(), 'big-av'),
      el('div', { style: { flex: 1, minWidth: 0 } }, el('b', {}, currentUser().name, el('span', { class: 'profile-type' }, currentUser().type === 'work' ? 'Work / Brand' : 'Personal')),
        el('div', { class: 'profile-links' },
          el('a', { onclick: () => showProfilePicker(() => showHome()) }, 'Switch user'),
          currentUser().canHavePicture ? el('a', { onclick: async () => { await changePicture(currentUser()); showHome(); } }, 'Change picture') : ''))),
    el('div', { class: 'home-folder' }, el('div', { class: 'muted' }, 'Projects are saved in'), el('code', {}, dir),
      el('a', { onclick: () => api.showItem(dir) }, 'Open folder')),
    ...(handlers.canResume && handlers.canResume() ? [btn('edit', 'Back to current project', () => handlers.resume())] : [])
  );

  // ----- main -----
  const main = el('main', { class: 'home-main' });
  const hour = new Date().getHours();
  main.appendChild(el('h2', { class: 'home-hello' }, (hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening') + `, ${currentUser().name}`, el('span', { class: 'muted' }, ' — what are we making today?')));

  // one-click quick starts
  const quick = [
    ['YouTube video', '7680×4320 (8K) · 30 fps', BRAND.youtube, { width: 7680, height: 4320, fps: 30 }, 'qs-yt'],
    ['TikTok / Reels / Shorts', '1080×1920 · 30 fps', BRAND.tiktok, { width: 1080, height: 1920, fps: 30 }, 'qs-tt'],
    ['Cinematic film', '7680×4320 (8K) · 24 fps', ICON.clapper, { width: 7680, height: 4320, fps: 24 }, 'qs-c'],
    ['Instagram post', '1080×1080 · 30 fps', BRAND.instagram, { width: 1080, height: 1080, fps: 30 }, 'qs-ig'],
    ['Facebook video', '1920×1080 · 30 fps', BRAND.facebook, { width: 1920, height: 1080, fps: 30 }, 'qs-fb'],
    ['Facebook feed (4:5)', '1080×1350 · 30 fps', BRAND.facebook, { width: 1080, height: 1350, fps: 30 }, 'qs-fb'],
    ['X (Twitter) video', '1920×1080 · 30 fps', BRAND.x, { width: 1920, height: 1080, fps: 30 }, 'qs-x'],
    ['WhatsApp Status', '1080×1920 · 30 fps', BRAND.whatsapp, { width: 1080, height: 1920, fps: 30 }, 'qs-wa']
  ];
  const qs = el('div', { class: 'quick-grid' });
  for (const [label, sub, icon, cfg, cls] of quick) {
    const b = el('button', { class: 'quick-tile ' + cls, onclick: () => handlers.create({ name: label, ...cfg }) });
    b.innerHTML = `<span class="qi">${icon}</span><b>${label}</b><span class="muted">${sub}</span>`;
    b.addEventListener('mousemove', (e) => {
      const r = b.getBoundingClientRect();
      b.style.setProperty('--mx', ((e.clientX - r.left) / r.width) * 100 + '%');
      b.style.setProperty('--my', ((e.clientY - r.top) / r.height) * 100 + '%');
      b.style.transform = `perspective(600px) rotateX(${((e.clientY - r.top) / r.height - 0.5) * -8}deg) rotateY(${((e.clientX - r.left) / r.width - 0.5) * 8}deg) translateY(-3px)`;
    });
    b.addEventListener('mouseleave', () => { b.style.transform = ''; });
    qs.appendChild(b);
  }
  main.appendChild(el('section', {}, el('h3', { style: { marginBottom: '12px' } }, 'Quick start'), qs));

  // new project card
  const name = el('input', { id: 'homeName', type: 'text', placeholder: 'Project name', value: '' });
  let chosen = '7680x4320'; // 8K stays the default
  const resGrid = el('div', { class: 'res-grid' });
  RES.forEach(([v, label, ratio]) => {
    const [w, hgt] = v.split('x').map(Number);
    const box = el('div', { class: 'ratio-box' }, el('i', { style: { aspectRatio: `${w}/${hgt}`, [w >= hgt ? 'width' : 'height']: '100%' } }));
    const b = el('button', { class: 'res-opt' + (v === chosen ? ' active' : '') + (v === '1080x1920' ? ' wide' : ''), onclick: () => { chosen = v; resGrid.querySelectorAll('.res-opt').forEach((x) => x.classList.remove('active')); b.classList.add('active'); } },
      box, el('b', {}, label), el('span', { class: 'muted' }, `${w}×${hgt} · ${ratio}`));
    resGrid.appendChild(b);
  });
  const fps = el('select', {}, [23.976, 24, 25, 29.97, 30, 50, 59.94, 60].map((f) => el('option', { value: f }, f + ' fps')));
  fps.value = '30';
  const create = async () => {
    const [w, hh] = chosen.split('x').map(Number);
    await handlers.create({ name: name.value.trim() || 'Untitled Project', width: w, height: hh, fps: +fps.value });
  };
  name.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') create(); });
  const createBtn = el('button', { class: 'primary big', onclick: create });
  createBtn.innerHTML = ICON.plus + '<span>Create Project</span>';
  main.appendChild(el('section', { class: 'home-card' },
    el('h3', {}, 'New project'),
    el('div', { class: 'new-row' }, name, fps, createBtn),
    resGrid,
    el('div', { class: 'muted small' }, 'Default is 8K. You can change the resolution later in Settings, and export smaller sizes on the Deliver page.')));

  // recent projects
  const search = el('input', { type: 'search', placeholder: 'Search projects', value: query });
  const grid = el('div', { class: 'proj-grid' });
  search.addEventListener('input', () => { query = search.value; fill(); });
  search.addEventListener('keydown', (e) => e.stopPropagation());
  main.appendChild(el('section', {},
    el('div', { class: 'home-row' }, el('h3', {}, 'Recent projects'), search),
    grid));

  let all = [];
  const fill = () => {
    grid.innerHTML = '';
    const list = all.filter((p) => !query || p.name.toLowerCase().includes(query.toLowerCase()));
    if (!list.length) {
      grid.appendChild(el('div', { class: 'empty-hint' }, all.length ? 'No projects match your search.' : 'No projects yet. Create your first one above!'));
      return;
    }
    for (const p of list) {
      const thumb = el('div', { class: 'proj-thumb', style: p.thumb ? { backgroundImage: `url("${p.thumb}")` } : {} });
      if (!p.thumb) thumb.innerHTML = ICON.edit;
      const card = el('div', { class: 'proj-card', title: p.path },
        thumb,
        el('div', { class: 'proj-info' },
          el('b', {}, p.name),
          el('span', { class: 'muted' }, [p.width ? `${p.width}×${p.height}` : '', p.fps ? `${p.fps} fps` : '', p.clips != null ? `${p.clips} clips` : ''].filter(Boolean).join(' · ')),
          el('span', { class: 'muted' }, 'Edited ' + ago(Math.max(p.modified || 0, p.opened || 0)))));
      card.addEventListener('click', () => handlers.openPath(p.path));
      card.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        contextMenu(e.clientX, e.clientY, [
          { label: 'Open', action: () => handlers.openPath(p.path) },
          { label: 'Show in folder', action: () => api.showItem(p.path) },
          { label: 'Remove from list', action: () => { removeRecent(p.path); all = all.filter((x) => x !== p); fill(); } },
          '-',
          { label: 'Move to Recycle Bin…', action: async () => {
            if (!(await api.confirm(`Delete "${p.name}"?`, 'The project file will be moved to the Recycle Bin / Trash. Your media files are not deleted.'))) return;
            if (await api.deleteProject(p.path)) { removeRecent(p.path); all = all.filter((x) => x !== p); fill(); toast('Project moved to the Recycle Bin'); }
          } }
        ]);
      });
      grid.appendChild(card);
    }
  };

  root.innerHTML = '';
  root.append(side, main);
  all = await projectList();
  fill();
  setTimeout(() => name.focus(), 50);
}

function btn(icon, label, fn, cls = '') {
  const b = el('button', { class: 'home-btn ' + cls, onclick: fn });
  b.innerHTML = (ICON[icon] || '') + `<span>${label}</span>`;
  return b;
}

export function hideHome() {
  $('#home').style.display = 'none';
  document.body.classList.remove('at-home');
}

export const homeOpen = () => $('#home').style.display === 'grid';
