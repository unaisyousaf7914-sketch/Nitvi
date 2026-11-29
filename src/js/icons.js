// Inline SVG icon set (stroke icons, inherit currentColor).
const s = (body, extra = '') => `<svg class="i" viewBox="0 0 24 24" ${extra}>${body}</svg>`;

export const ICON = {
  media: s('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18M7.5 5v4M12 5v4M16.5 5v4"/>'),
  edit: s('<path d="M3 7h9M3 12h18M3 17h6"/><path d="M15 3v18"/><rect x="12" y="15" width="8" height="4" rx="1"/>'),
  color: s('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" class="f"/>'),
  audio: s('<path d="M6 4v16M12 4v16M18 4v16"/><rect x="3.5" y="13" width="5" height="3" rx="1" class="f"/><rect x="9.5" y="7" width="5" height="3" rx="1" class="f"/><rect x="15.5" y="10" width="5" height="3" rx="1" class="f"/>'),
  deliver: s('<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4 14v4.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V14"/>'),
  start: s('<path d="M6 5v14"/><path d="M19 5 9 12l10 7z" class="f"/>'),
  end: s('<path d="M18 5v14"/><path d="M5 5l10 7-10 7z" class="f"/>'),
  prev: s('<path d="M17 6l-8 6 8 6z" class="f"/><path d="M7 6v12"/>'),
  next: s('<path d="M7 6l8 6-8 6z" class="f"/><path d="M17 6v12"/>'),
  play: s('<path d="M7 4.5v15l12.5-7.5z" class="f"/>'),
  pause: s('<rect x="6" y="5" width="4" height="14" rx="1" class="f"/><rect x="14" y="5" width="4" height="14" rx="1" class="f"/>'),
  loop: s('<path d="M4 11V9a3 3 0 0 1 3-3h12l-3-3M20 13v2a3 3 0 0 1-3 3H5l3 3"/>'),
  undo: s('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  redo: s('<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>'),
  select: s('<path d="M5 3l14 7-6 2-2 6z" class="f"/>'),
  blade: s('<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.1 8.1 20 20M8.1 15.9 20 4"/>'),
  split: s('<path d="M12 3v18"/><rect x="3" y="7" width="6" height="10" rx="1"/><rect x="15" y="7" width="6" height="10" rx="1"/>'),
  trash: s('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  ripple: s('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13"/><path d="M2 4h4M18 4h4"/>'),
  link: s('<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>'),
  marker: s('<path d="M6 3h12v12l-6 6-6-6z" class="f"/>'),
  snap: s('<path d="M6 3v8a6 6 0 0 0 12 0V3"/><path d="M6 7h4M14 7h4"/>'),
  rippleMode: s('<path d="M3 12h4l2-5 3 10 3-8 2 3h4"/>'),
  eye: s('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: s('<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/>'),
  lock: s('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  unlock: s('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>'),
  title: s('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'),
  solid: s('<rect x="4" y="4" width="16" height="16" rx="2" class="f"/>'),
  adjust: s('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M12 7h6M12 11h8M12 15h7"/>'),
  import: s('<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15"/>'),
  plus: s('<path d="M12 5v14M5 12h14"/>'),
  fit: s('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  settings: s('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  folder: s('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  save: s('<path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v5h8V3M7 21v-7h10v7"/>'),
  file: s('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>'),
  proxy: s('<rect x="3" y="6" width="12" height="12" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.2"/><path d="M8 10l3 2-3 2z" class="f"/>'),
  trim: s('<path d="M7 4v16M17 4v16M7 12h10M10 9l-3 3 3 3M14 9l3 3-3 3"/>'),
  multicam: s('<rect x="3" y="4" width="8" height="7" rx="1"/><rect x="13" y="4" width="8" height="7" rx="1"/><rect x="3" y="13" width="8" height="7" rx="1"/><rect x="13" y="13" width="8" height="7" rx="1"/>'),
  easy: s('<circle cx="12" cy="12" r="9"/><path d="M8 13.5s1.5 2 4 2 4-2 4-2"/><circle cx="9" cy="9.5" r="1" class="f"/><circle cx="15" cy="9.5" r="1" class="f"/>'),
  grad: s('<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5M22 9v6"/>'),
  cc: s('<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M10.5 10.2a2.3 2.3 0 1 0 0 3.6M17 10.2a2.3 2.3 0 1 0 0 3.6"/>'),
  nodes: s('<rect x="2" y="4" width="7" height="5" rx="1.2"/><rect x="15" y="4" width="7" height="5" rx="1.2"/><rect x="8.5" y="15" width="7" height="5" rx="1.2"/><path d="M9 6.5h6M5.5 9v3.5a2 2 0 0 0 2 2H10M18.5 9v3.5a2 2 0 0 1-2 2H14"/>'),
  image: s('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m3 17 5-5 4 4 3-3 6 6"/>'),
  pointer: s('<path d="M5 3l14 7-6 2-2 6z"/>'),
  type: s('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'),
  square: s('<rect x="4" y="4" width="16" height="16" rx="3"/>'),
  brush: s('<path d="M14.5 4.5 19.5 9.5 11 18l-5-5z"/><path d="M6 13c-2 0-3 1.5-3 3.5S2 20 2 20s3.5.5 5-1 1-3 1-3"/>'),
  eraser: s('<path d="m7 20-4-4 10-10 7 7-7 7z"/><path d="M7 20h13M9 10l7 7"/>'),
  drop: s('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'),
  download: s('<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M4 17v2.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V17"/>'),
  ruler: s('<rect x="2" y="8" width="20" height="8" rx="1.5" transform="rotate(-30 12 12)"/><path d="m7.5 13.5-1-1.7M10.5 11.8l-1.5-2.6M13.5 10l-1-1.7M16.5 8.3l-1.5-2.6"/>'),
  design: s('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M9 21V9"/>'),
  motion: s('<circle cx="15" cy="12" r="5"/><path d="M3 8h5M2 12h6M3 16h5"/>'),
  grid: s('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  bucket: s('<path d="m5 11 7-7 7 7-7 7z"/><path d="M5 11h14"/><path d="M20 15s2 2.5 2 4a2 2 0 0 1-4 0c0-1.5 2-4 2-4z" class="f"/>'),
  textstyle: s('<path d="M4 7V5h10v2M9 5v14M7 19h4"/><path d="M14 13h7M17.5 13v6"/>'),
  doodle: s('<path d="M4 16c2-6 5-10 8-10s3 4 0 7-2 6 2 6 5-3 6-5"/><path d="M4 16l3 3" />'),
  elements: s('<circle cx="7" cy="7" r="4"/><path d="m17 3 4 7h-8z"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 17.5h7M17.5 14v7"/>'),
  sticker: s('<path d="M20 12a8 8 0 1 1-8-8h8z"/><path d="M12 4v4a4 4 0 0 0 4 4h4"/><path d="M8.5 14.5s1 1.5 3 1.5"/><circle cx="9" cy="10" r=".8" class="f"/>'),
  crop: s('<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M2 6h14a2 2 0 0 1 2 2v14"/>'),
  palette: s('<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.9 1.2-1.8-.5-1-.1-2.2 1.1-2.2H17a4 4 0 0 0 4-4c0-5.5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1.2" class="f"/><circle cx="10.5" cy="7" r="1.2" class="f"/><circle cx="15" cy="7.5" r="1.2" class="f"/>'),
  webcam: s('<path d="M3 8.5A1.5 1.5 0 0 1 4.5 7H7l1.5-2h7L17 7h2.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.5"/>'),
  wand: s('<path d="m4 20 11-11M14 4v3M12.5 5.5h3M19 9v3M17.5 10.5h3"/><path d="m13 8 3 3"/>'),
  cartoon: s('<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1.6" class="f"/><circle cx="15" cy="10" r="1.6" class="f"/><path d="M7.5 14.5c2.5 3 6.5 3 9 0"/><path d="M5 6.5 3 4M19 6.5 21 4"/>'),
  cube: s('<path d="M12 2.5 3.5 7v10l8.5 4.5 8.5-4.5V7z"/><path d="M3.5 7 12 11.5 20.5 7M12 11.5v10"/>'),
  sparkle: s('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" class="f"/><path d="M19 3v4M17 5h4M5 17v4M3 19h4"/>'),
  send: s('<path d="M4 12l16-8-6 16-2.5-6.5z" class="f"/>'),
  note: s('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3" class="f"/><circle cx="17" cy="16" r="3" class="f"/>'),
  clapper: s('<rect x="3" y="9" width="18" height="12" rx="1.5"/><path d="M3 9l1.5-5 16.5 0L21 9M8 4l-1.5 5M13 4l-1.5 5M18 4l-1.5 5"/>'),
  camera: s('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r="1" class="f"/>'),
  home: s('<path d="M3 11 12 4l9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>'),
  book: s('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M8 7h7M8 11h5"/>'),
  search: s('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>'),
  guides: s('<rect x="3" y="5" width="18" height="14" rx="1"/><rect x="6" y="8" width="12" height="8" rx="1" stroke-dasharray="2 2"/>')
};

// Replace contents of any element with data-icon="name" (keeps its text label after the icon)
export function applyIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((e) => {
    const name = e.dataset.icon;
    if (!ICON[name]) return;
    const label = e.dataset.label != null ? e.dataset.label : '';
    e.innerHTML = ICON[name] + (label ? `<span>${label}</span>` : '');
  });
}

export function icon(name) {
  const sp = document.createElement('span');
  sp.className = 'ico';
  sp.innerHTML = ICON[name] || '';
  return sp;
}
