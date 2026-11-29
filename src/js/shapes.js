// 2D shape library for Picture Lab / Animation Lab. Paths are drawn in a 100×100 box and scaled to the layer size.
import { el } from './util.js';

const f = (n) => +n.toFixed(2);
function poly(n, inner = 0, rot = -90) {
  const pts = [];
  const count = inner ? n * 2 : n;
  for (let i = 0; i < count; i++) {
    const r = inner && i % 2 ? 50 * inner : 50;
    const a = ((rot + (i * 360) / count) * Math.PI) / 180;
    pts.push(`${f(50 + Math.cos(a) * r)} ${f(50 + Math.sin(a) * r)}`);
  }
  return 'M' + pts.join('L') + 'Z';
}
function gear(teeth = 10) {
  const pts = [];
  for (let i = 0; i < teeth * 4; i++) {
    const r = i % 4 < 2 ? 50 : 38;
    const a = ((i + 0.5) / (teeth * 4)) * Math.PI * 2;
    pts.push(`${f(50 + Math.cos(a) * r)} ${f(50 + Math.sin(a) * r)}`);
  }
  return 'M' + pts.join('L') + 'ZM50 34A16 16 0 1 0 50.01 34Z';
}

export const SHAPE_CATS = ['Basic', 'Polygons', 'Stars & badges', 'Arrows', 'Symbols', 'Callouts & banners'];
export const SHAPE_LIB = {
  // Basic
  rect: { label: 'Rectangle', cat: 'Basic', d: 'M0 0H100V100H0Z', special: true },
  rounded: { label: 'Rounded rectangle', cat: 'Basic', d: 'M20 0H80Q100 0 100 20V80Q100 100 80 100H20Q0 100 0 80V20Q0 0 20 0Z' },
  ellipse: { label: 'Circle / ellipse', cat: 'Basic', d: 'M50 0A50 50 0 1 1 49.99 0Z', special: true },
  semicircle: { label: 'Half circle', cat: 'Basic', d: 'M0 100A50 50 0 0 1 100 100Z' },
  pie: { label: 'Quarter circle', cat: 'Basic', d: 'M0 100V0A100 100 0 0 1 100 100Z' },
  ring: { label: 'Ring', cat: 'Basic', d: 'M50 0A50 50 0 1 1 49.99 0ZM50 25A25 25 0 1 0 50.01 25Z' },
  frame: { label: 'Frame', cat: 'Basic', d: 'M0 0H100V100H0ZM12 12V88H88V12Z' },
  line: { label: 'Line / bar', cat: 'Basic', d: 'M0 44H100V56H0Z' },
  triangle: { label: 'Triangle', cat: 'Basic', d: 'M50 0L100 100H0Z' },
  rtriangle: { label: 'Right triangle', cat: 'Basic', d: 'M0 0L100 100H0Z' },
  diamond: { label: 'Diamond', cat: 'Basic', d: 'M50 0L100 50L50 100L0 50Z' },
  parallelogram: { label: 'Parallelogram', cat: 'Basic', d: 'M25 0H100L75 100H0Z' },
  trapezoid: { label: 'Trapezoid', cat: 'Basic', d: 'M20 0H80L100 100H0Z' },
  // Polygons
  pentagon: { label: 'Pentagon', cat: 'Polygons', d: poly(5) },
  hexagon: { label: 'Hexagon', cat: 'Polygons', d: poly(6, 0, 0) },
  heptagon: { label: 'Heptagon', cat: 'Polygons', d: poly(7) },
  octagon: { label: 'Octagon', cat: 'Polygons', d: poly(8, 0, -67.5) },
  decagon: { label: 'Decagon', cat: 'Polygons', d: poly(10) },
  // Stars & badges
  star: { label: 'Star', cat: 'Stars & badges', d: poly(5, 0.45), special: true },
  star4: { label: '4-point star', cat: 'Stars & badges', d: poly(4, 0.35) },
  star6: { label: '6-point star', cat: 'Stars & badges', d: poly(6, 0.55) },
  star8: { label: '8-point star', cat: 'Stars & badges', d: poly(8, 0.6) },
  burst: { label: 'Burst', cat: 'Stars & badges', d: poly(16, 0.78) },
  seal: { label: 'Seal / sticker', cat: 'Stars & badges', d: poly(24, 0.88) },
  sparkle: { label: 'Sparkle', cat: 'Stars & badges', d: 'M50 0Q55 45 100 50Q55 55 50 100Q45 55 0 50Q45 45 50 0Z' },
  shield: { label: 'Shield', cat: 'Stars & badges', d: 'M50 0L100 15V45C100 75 78 92 50 100C22 92 0 75 0 45V15Z' },
  gear: { label: 'Gear', cat: 'Stars & badges', d: gear(10) },
  // Arrows
  arrow: { label: 'Arrow right', cat: 'Arrows', d: 'M0 35H60V10L100 50L60 90V65H0Z' },
  arrowL: { label: 'Arrow left', cat: 'Arrows', d: 'M100 35H40V10L0 50L40 90V65H100Z' },
  arrowU: { label: 'Arrow up', cat: 'Arrows', d: 'M35 100V40H10L50 0L90 40H65V100Z' },
  arrowD: { label: 'Arrow down', cat: 'Arrows', d: 'M35 0V60H10L50 100L90 60H65V0Z' },
  arrow2: { label: 'Double arrow', cat: 'Arrows', d: 'M0 50L25 15V35H75V15L100 50L75 85V65H25V85Z' },
  arrow4: { label: '4-way arrow', cat: 'Arrows', d: 'M50 0L68 18H57V43H82V32L100 50L82 68V57H57V82H68L50 100L32 82H43V57H18V68L0 50L18 32V43H43V18H32Z' },
  chevron: { label: 'Chevron', cat: 'Arrows', d: 'M0 0H70L100 50L70 100H0L30 50Z' },
  pentArrow: { label: 'Tag arrow', cat: 'Arrows', d: 'M0 0H75L100 50L75 100H0Z' },
  uturn: { label: 'U-turn arrow', cat: 'Arrows', d: 'M10 100V40A40 40 0 0 1 90 40V55H100L75 85L50 55H60V40A10 10 0 0 0 40 40V100Z' },
  curved: { label: 'Curved arrow', cat: 'Arrows', d: 'M0 100C0 45 35 20 70 20V0L100 32L70 64V44C45 44 22 62 20 100Z' },
  play: { label: 'Play', cat: 'Arrows', d: 'M10 0L100 50L10 100Z' },
  // Symbols
  heart: { label: 'Heart', cat: 'Symbols', d: 'M50 92C20 70 0 52 0 30C0 12 14 0 29 0C39 0 46 6 50 14C54 6 61 0 71 0C86 0 100 12 100 30C100 52 80 70 50 92Z' },
  plus: { label: 'Plus', cat: 'Symbols', d: 'M35 0H65V35H100V65H65V100H35V65H0V35H35Z' },
  cross: { label: 'Cross (X)', cat: 'Symbols', d: 'M20 0L50 30L80 0L100 20L70 50L100 80L80 100L50 70L20 100L0 80L30 50L0 20Z' },
  check: { label: 'Check mark', cat: 'Symbols', d: 'M0 55L15 40L38 62L85 10L100 25L38 92Z' },
  bolt: { label: 'Lightning', cat: 'Symbols', d: 'M60 0L10 58H45L35 100L90 38H55Z' },
  moon: { label: 'Moon', cat: 'Symbols', d: 'M70 2A50 50 0 1 0 98 70A40 40 0 1 1 70 2Z' },
  drop: { label: 'Drop', cat: 'Symbols', d: 'M50 0C50 0 90 45 90 65A40 40 0 0 1 10 65C10 45 50 0 50 0Z' },
  pin: { label: 'Location pin', cat: 'Symbols', d: 'M50 100C50 100 10 60 10 38A40 40 0 0 1 90 38C90 60 50 100 50 100ZM50 22A16 16 0 1 0 50.01 22Z' },
  cloud: { label: 'Cloud', cat: 'Symbols', d: 'M25 85A22 22 0 0 1 20 42A28 28 0 0 1 72 30A24 24 0 0 1 80 85Z' },
  sun: { label: 'Sun', cat: 'Symbols', d: poly(12, 0.72) + 'M50 26A24 24 0 1 0 50.01 26Z' },
  // Callouts & banners
  speech: { label: 'Speech bubble', cat: 'Callouts & banners', d: 'M10 0H90Q100 0 100 10V60Q100 70 90 70H45L20 95V70H10Q0 70 0 60V10Q0 0 10 0Z' },
  speechRound: { label: 'Round bubble', cat: 'Callouts & banners', d: 'M50 0C80 0 100 17 100 38C100 59 80 76 50 76C44 76 38 75 33 74L10 92L17 68C6 61 0 50 0 38C0 17 20 0 50 0Z' },
  thought: { label: 'Thought bubble', cat: 'Callouts & banners', d: 'M30 10C40 -2 60 -2 68 8C82 2 98 12 96 28C104 38 100 56 86 60C84 74 66 80 56 72C46 82 28 80 24 68C8 70 -2 54 6 42C-4 30 10 12 30 10ZM14 84A6 6 0 1 0 14.01 84ZM4 96A4 4 0 1 0 4.01 96Z' },
  banner: { label: 'Ribbon banner', cat: 'Callouts & banners', d: 'M0 20H100L85 50L100 80H0L15 50Z' },
  flag: { label: 'Flag', cat: 'Callouts & banners', d: 'M0 0H100L80 50L100 100H0Z' },
  bookmark: { label: 'Bookmark', cat: 'Callouts & banners', d: 'M10 0H90V100L50 75L10 100Z' },
  label: { label: 'Price tag', cat: 'Callouts & banners', d: 'M30 0H100V100H30L0 50ZM30 42A8 8 0 1 0 30.01 42Z' },
  pill: { label: 'Pill / button', cat: 'Callouts & banners', d: 'M25 20H75A30 30 0 0 1 75 80H25A30 30 0 0 1 25 20Z' }
};

const cache = new Map();
// Adjustable settings per shape: [key, label, min, max, step, default]
export const SHAPE_PARAMS = {
  star: [['points', 'Points', 3, 24, 1, 5], ['inner', 'Depth', 0.1, 0.95, 0.01, 0.45], ['twist', 'Twist', -45, 45, 1, 0]],
  star4: [['inner', 'Depth', 0.1, 0.95, 0.01, 0.35]], star6: [['inner', 'Depth', 0.1, 0.95, 0.01, 0.55]], star8: [['inner', 'Depth', 0.1, 0.95, 0.01, 0.6]],
  burst: [['points', 'Spikes', 6, 60, 1, 16], ['inner', 'Depth', 0.3, 0.97, 0.01, 0.78]],
  seal: [['points', 'Bumps', 8, 60, 1, 24], ['inner', 'Depth', 0.6, 0.98, 0.01, 0.88]],
  polygon: [['sides', 'Sides', 3, 24, 1, 6], ['twist', 'Turn', 0, 360, 1, 0]],
  pentagon: [], hexagon: [], octagon: [],
  ring: [['thickness', 'Thickness', 0.05, 0.95, 0.01, 0.5]],
  arc: [['sweep', 'Angle', 5, 360, 1, 270], ['thickness', 'Thickness (0 = pie)', 0, 0.95, 0.01, 0]],
  arrow: [['head', 'Head length', 0.1, 0.9, 0.01, 0.4], ['shaft', 'Shaft thickness', 0.05, 1, 0.01, 0.3]],
  arrowL: [['head', 'Head length', 0.1, 0.9, 0.01, 0.4], ['shaft', 'Shaft thickness', 0.05, 1, 0.01, 0.3]],
  arrowU: [['head', 'Head length', 0.1, 0.9, 0.01, 0.4], ['shaft', 'Shaft thickness', 0.05, 1, 0.01, 0.3]],
  arrowD: [['head', 'Head length', 0.1, 0.9, 0.01, 0.4], ['shaft', 'Shaft thickness', 0.05, 1, 0.01, 0.3]],
  arrow2: [['head', 'Head length', 0.1, 0.9, 0.01, 0.4], ['shaft', 'Shaft thickness', 0.05, 1, 0.01, 0.3]],
  chevron: [['depth', 'Point depth', 0, 0.9, 0.01, 0.3]],
  gear: [['teeth', 'Teeth', 4, 40, 1, 10], ['hole', 'Hole', 0, 0.8, 0.01, 0.32]],
  frame: [['thickness', 'Border', 0.02, 0.48, 0.01, 0.12]],
  cross: [['thickness', 'Thickness', 0.05, 0.6, 0.01, 0.28]], plus: [['thickness', 'Thickness', 0.05, 0.9, 0.01, 0.3]],
  trapezoid: [['slant', 'Slant', 0, 0.49, 0.01, 0.2]], parallelogram: [['slant', 'Slant', 0, 0.9, 0.01, 0.25]],
  speech: [['tail', 'Tail position', 0.1, 0.9, 0.01, 0.3]]
};
SHAPE_LIB.polygon = { label: 'Polygon (any sides)', cat: 'Polygons', d: poly(6, 0, 0) };
SHAPE_LIB.arc = { label: 'Pie / arc', cat: 'Basic', d: arcPath(270, 0) };
function arcPath(sweep, th) {
  const a0 = -90, a1 = a0 + Math.min(359.99, sweep), r = 50, ri = 50 * th;
  const pt = (a, rr) => `${f(50 + Math.cos((a * Math.PI) / 180) * rr)} ${f(50 + Math.sin((a * Math.PI) / 180) * rr)}`;
  const large = sweep > 180 ? 1 : 0;
  if (ri <= 0.01) return `M50 50L${pt(a0, r)}A50 50 0 ${large} 1 ${pt(a1, r)}Z`;
  return `M${pt(a0, r)}A${r} ${r} 0 ${large} 1 ${pt(a1, r)}L${pt(a1, ri)}A${f(ri)} ${f(ri)} 0 ${large} 0 ${pt(a0, ri)}Z`;
}
function arrowPath(head, shaft, dbl) {
  const sh = 50 * shaft;
  if (dbl) { const hs = 50 * head; return `M0 50L${f(hs)} 0V${f(50 - sh)}H${f(100 - hs)}V0L100 50L${f(100 - hs)} 100V${f(50 + sh)}H${f(hs)}V100Z`; }
  const hs = 100 * (1 - head);
  return `M0 ${f(50 - sh)}H${f(hs)}V0L100 50L${f(hs)} 100V${f(50 + sh)}H0Z`;
}
// path for a shape with its adjustable settings (in the 100×100 box)
function paramPath(kind, o) {
  const P = (k) => { const d = (SHAPE_PARAMS[kind] || []).find((x) => x[0] === k); return o[k] ?? (d ? d[5] : undefined); };
  switch (kind) {
    case 'star': return poly(P('points'), P('inner'), -90 + (P('twist') || 0));
    case 'star4': return poly(4, P('inner'));
    case 'star6': return poly(6, P('inner'));
    case 'star8': return poly(8, P('inner'));
    case 'burst': return poly(P('points'), P('inner'));
    case 'seal': return poly(P('points'), P('inner'));
    case 'polygon': return poly(P('sides'), 0, -90 + (P('twist') || 0));
    case 'ring': { const ri = f(50 * (1 - P('thickness'))); return `M50 0A50 50 0 1 1 49.99 0ZM50 ${f(50 - ri)}A${ri} ${ri} 0 1 0 50.01 ${f(50 - ri)}Z`; }
    case 'arc': return arcPath(P('sweep'), P('thickness'));
    case 'arrow': case 'arrowL': case 'arrowU': case 'arrowD': return arrowPath(P('head'), P('shaft'));
    case 'arrow2': return arrowPath(P('head'), P('shaft'), true);
    case 'chevron': { const d = 100 * P('depth'); return `M0 0H${f(100 - d)}L100 50L${f(100 - d)} 100H0L${f(d)} 50Z`; }
    case 'gear': { const t = P('teeth'), pts = []; for (let i = 0; i < t * 4; i++) { const r = i % 4 < 2 ? 50 : 40; const a = ((i + 0.5) / (t * 4)) * Math.PI * 2; pts.push(`${f(50 + Math.cos(a) * r)} ${f(50 + Math.sin(a) * r)}`); } const h = f(50 * P('hole')); return 'M' + pts.join('L') + 'Z' + (h > 0.5 ? `M50 ${f(50 - h)}A${h} ${h} 0 1 0 50.01 ${f(50 - h)}Z` : ''); }
    case 'frame': { const t = f(100 * P('thickness')); return `M0 0H100V100H0ZM${t} ${t}V${f(100 - t)}H${f(100 - t)}V${t}Z`; }
    case 'plus': { const a = f(50 - 50 * P('thickness')), b = f(50 + 50 * P('thickness')); return `M${a} 0H${b}V${a}H100V${b}H${b}V100H${a}V${b}H0V${a}H${a}Z`; }
    case 'cross': { const t = 50 * P('thickness') * 0.75; const pts = [[0, t], [t, 0], [50, 50 - t], [100 - t, 0], [100, t], [50 + t, 50], [100, 100 - t], [100 - t, 100], [50, 50 + t], [t, 100], [0, 100 - t], [50 - t, 50]]; return 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z'; }
    case 'trapezoid': { const s = f(100 * P('slant')); return `M${s} 0H${f(100 - s)}L100 100H0Z`; }
    case 'parallelogram': { const s = f(100 * P('slant') / 2 + 0.01); return `M${s} 0H100L${f(100 - s)} 100H0Z`; }
    case 'speech': { const x = f(100 * P('tail')); return `M10 0H90Q100 0 100 10V60Q100 70 90 70H${f(Math.min(88, +x + 25))}L${f(+x - 5)} 95V70H10Q0 70 0 60V10Q0 0 10 0Z`; }
    default: return null;
  }
}
const ROT = { arrowL: 180, arrowU: -90, arrowD: 90 };

export function shapePath2D(kind, w, h, opts = {}) {
  const p = new Path2D();
  if (kind === 'rect') { p.roundRect(-w / 2, -h / 2, w, h, Math.min(opts.radius || 0, w / 2, h / 2)); return p; }
  if (kind === 'ellipse') { p.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2); return p; }
  let d = (SHAPE_PARAMS[kind] && paramPath(kind, opts)) || (SHAPE_LIB[kind] || SHAPE_LIB.rect).d;
  if (ROT[kind] && d !== SHAPE_LIB[kind].d) {
    // directional arrows reuse the right-pointing generator, turned in the 100×100 box
    const key = d + '|' + ROT[kind];
    let b = cache.get(key);
    if (!b) { b = new Path2D(); b.addPath(new Path2D(d), new DOMMatrix().translate(50, 50).rotate(ROT[kind]).translate(-50, -50)); cache.set(key, b); }
    p.addPath(b, new DOMMatrix().translate(-w / 2, -h / 2).scale(w / 100, h / 100));
    return p;
  }
  let base = cache.get(d);
  if (!base) { base = new Path2D(d); cache.set(d, base); }
  p.addPath(base, new DOMMatrix().translate(-w / 2, -h / 2).scale(w / 100, h / 100));
  return p;
}

export function shapeIcon(kind, size = 26) {
  const s = SHAPE_LIB[kind] || SHAPE_LIB.rect;
  const d = kind === 'rect' ? 'M4 14H96V86H4Z' : kind === 'ellipse' ? 'M50 4A46 46 0 1 1 49.99 4Z' : s.d;
  const span = el('span', { class: 'shape-ico' });
  span.innerHTML = `<svg viewBox="-4 -4 108 108" width="${size}" height="${size}"><path d="${d}" fill="currentColor" fill-rule="evenodd"/></svg>`;
  return span;
}

// Popup grid of every shape, grouped by category, with search.
export function shapePicker(anchor, current, onPick) {
  document.querySelectorAll('.shape-pop').forEach((p) => p.remove());
  const search = el('input', { type: 'search', placeholder: 'Search shapes…' });
  const body = el('div', { class: 'shape-pop-body' });
  const render = () => {
    body.innerHTML = '';
    const q = search.value.trim().toLowerCase();
    for (const cat of SHAPE_CATS) {
      const items = Object.entries(SHAPE_LIB).filter(([k, s]) => s.cat === cat && (!q || s.label.toLowerCase().includes(q) || k.toLowerCase().includes(q)));
      if (!items.length) continue;
      body.append(el('div', { class: 'shape-cat' }, cat), el('div', { class: 'shape-grid' }, items.map(([k, s]) =>
        el('button', { class: 'shape-cell' + (k === current ? ' active' : ''), title: s.label, onclick: () => { close(); onPick(k); } }, shapeIcon(k, 28), el('span', {}, s.label)))));
    }
    if (!body.children.length) body.append(el('div', { class: 'muted small pad' }, 'No shapes match.'));
  };
  search.addEventListener('input', render);
  search.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
  const pop = el('div', { class: 'shape-pop' }, el('div', { class: 'shape-pop-head' }, el('b', {}, 'Shapes'), el('span', { class: 'muted small' }, Object.keys(SHAPE_LIB).length + ' shapes')), search, body);
  document.body.appendChild(pop);
  render();
  const r = anchor.getBoundingClientRect();
  const pr = pop.getBoundingClientRect();
  pop.style.left = Math.max(8, Math.min(r.right + 8, innerWidth - pr.width - 8)) + 'px';
  pop.style.top = Math.max(8, Math.min(r.top, innerHeight - pr.height - 8)) + 'px';
  const outside = (e) => { if (!pop.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) close(); };
  function close() { pop.remove(); document.removeEventListener('mousedown', outside, true); }
  setTimeout(() => document.addEventListener('mousedown', outside, true), 0);
  search.focus();
}
