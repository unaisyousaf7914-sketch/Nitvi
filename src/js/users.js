// User profiles. Work/Brand: Unais, Veezol. Personal: everyone else. Barera has no picture.
import { $, el, mediaUrl, toast } from './util.js';

const G = (a, b) => 'linear-gradient(135deg, ' + a + ', ' + b + ')';
export const USERS = [
  { id: 'unais', name: 'Unais', type: 'work', canHavePicture: true, color: 'linear-gradient(135deg, #ff7a3d, #ff3d6b 55%, #7b2ff7)' },
  { id: 'veezol', name: 'Veezol', type: 'work', canHavePicture: true, color: G('#ff3d6b', '#7b2ff7') },
  { id: 'barera', name: 'Barera', type: 'personal', canHavePicture: false, color: G('#b0389a', '#7b2ff7') },
  { id: 'rabbel', name: 'Rabbel', type: 'personal', canHavePicture: true, color: G('#ff7a3d', '#ff3d6b') },
  { id: 'minsa', name: 'Minsa', type: 'personal', canHavePicture: true, color: G('#ff5aa0', '#a03df7') },
  { id: 'eshaal', name: 'Eshaal', type: 'personal', canHavePicture: true, color: G('#ffa23d', '#ff3d8b') },
  { id: 'ishmal', name: 'Ishmal', type: 'personal', canHavePicture: true, color: G('#7b2ff7', '#3d7bff') },
  { id: 'ifraim', name: 'Ifraim', type: 'personal', canHavePicture: true, color: G('#ff3d6b', '#ff9a3d') }
];
export const userTypeLabel = (u) => (u.type === 'work' ? 'Work / Brand' : 'Personal');

const KEY = 'nitvi-user';
let current = null;
const listeners = [];

export function currentUser() {
  if (!current) {
    let id = null;
    try { id = localStorage.getItem(KEY); } catch (e) {}
    current = USERS.find((u) => u.id === id) || USERS[0];
  }
  return current;
}

export function setUser(id) {
  current = USERS.find((u) => u.id === id) || USERS[0];
  try { localStorage.setItem(KEY, current.id); } catch (e) {}
  listeners.forEach((f) => f(current));
}

export function onUserChange(f) { listeners.push(f); }

export function avatarPath(user) {
  if (!user.canHavePicture) return null;
  try { return localStorage.getItem('nitvi-avatar-' + user.id); } catch (e) { return null; }
}

export function avatarEl(user, cls = '') {
  const p = avatarPath(user);
  const a = el('span', { class: 'avatar ' + cls, style: { background: user.color } });
  if (p) {
    const img = el('img', { src: mediaUrl(p) + '?v=' + Date.now(), alt: user.name });
    img.onerror = () => { img.remove(); a.textContent = user.name[0]; };
    a.appendChild(img);
  } else a.textContent = user.name[0];
  return a;
}

export async function changePicture(user) {
  if (!user.canHavePicture) return;
  const p = await window.nitvi.chooseAvatar(user.id);
  if (!p) return;
  try { localStorage.setItem('nitvi-avatar-' + user.id, p); } catch (e) {}
  toast('Profile picture updated');
  listeners.forEach((f) => f(current));
}

// "Who's editing?" screen
export function showProfilePicker(onPick) {
  const root = $('#profiles');
  root.innerHTML = '';
  const last = currentUser();
  const cards = USERS.map((u) => {
    const card = el('button', { class: 'profile-pick' + (u.id === last.id ? ' last' : '') },
      avatarEl(u, 'huge-av'), el('b', {}, u.name), el('span', { class: 'muted small' }, u.id === last.id ? 'Last used' : ''));
    card.addEventListener('click', () => {
      setUser(u.id);
      root.classList.add('out');
      setTimeout(() => { root.style.display = 'none'; root.classList.remove('out'); onPick && onPick(u); }, 250);
    });
    return card;
  });
  root.append(
    el('div', { class: 'profiles-inner' },
      el('img', { class: 'profiles-logo', src: 'icon.png' }),
      el('h1', {}, "Who's editing?"),
      ...['work', 'personal'].map((t) => el('div', { class: 'profile-group' }, el('div', { class: 'profile-group-title' }, t === 'work' ? 'Work / Brand' : 'Personal'), el('div', { class: 'profile-row' + (t === 'personal' ? ' small-row' : '') }, cards.filter((x, i) => USERS[i].type === t)))),
      el('div', { class: 'muted small' }, 'Each person has their own projects list and greeting.')));
  root.style.display = 'grid';
}
