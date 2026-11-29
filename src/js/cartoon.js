// Cartoon Lab drawing: build-your-own cartoon characters (with blinking, talking, waving, walking),
// animated cartoon backgrounds, and a "cartoonize" filter for photos. Everything is drawn with canvas paths,
// so it stays sharp at any size (up to 16K).

const INK = '#2b1d2e';
export const SKINS = ['#ffe0c4', '#f5c9a0', '#e0a878', '#c68652', '#8d5a3b', '#5c3a26', '#a8e6a1', '#9fd3ff'];
export const HAIR_COLORS = ['#2b1d16', '#5a3825', '#a0522d', '#e8b04a', '#f2dc9b', '#c0392b', '#9b59b6', '#3498db', '#ecf0f1'];
export const OPTIONS = {
  head: ['round', 'oval', 'square'],
  hair: ['short', 'spiky', 'long', 'bun', 'curly', 'ponytail', 'mohawk', 'bald'],
  eyes: ['round', 'big', 'dots', 'sleepy', 'happy'],
  expression: ['happy', 'big smile', 'neutral', 'sad', 'angry', 'surprised', 'cheeky'],
  pose: ['down', 'wave', 'hips', 'up', 'point', 'think'],
  hat: ['none', 'cap', 'beanie', 'crown', 'party', 'top hat'],
  body: ['shirt', 'dress', 'hoodie', 'suit']
};
export const CHAR_PRESETS = {
  Boy: { skin: '#f5c9a0', hair: 'spiky', hairColor: '#2b1d16', eyes: 'round', expression: 'happy', shirt: '#3498db', pants: '#34495e', shoes: '#e74c3c', body: 'shirt', pose: 'wave', hat: 'none' },
  Girl: { skin: '#ffe0c4', hair: 'long', hairColor: '#a0522d', eyes: 'big', expression: 'big smile', shirt: '#ff6fa5', pants: '#7b2ff7', shoes: '#ffffff', body: 'dress', pose: 'down', blush: true },
  Grandpa: { skin: '#e0a878', hair: 'bald', hairColor: '#ecf0f1', eyes: 'sleepy', expression: 'cheeky', shirt: '#8e6e53', pants: '#5d4037', shoes: '#3e2723', body: 'suit', pose: 'hips', glasses: true, beard: true },
  Kid: { skin: '#c68652', hair: 'curly', hairColor: '#2b1d16', eyes: 'happy', expression: 'big smile', shirt: '#2ecc71', pants: '#f39c12', shoes: '#3498db', body: 'hoodie', pose: 'up', hat: 'cap', hatColor: '#e74c3c' },
  Queen: { skin: '#ffe0c4', hair: 'bun', hairColor: '#e8b04a', eyes: 'big', expression: 'happy', shirt: '#8e44ad', pants: '#8e44ad', shoes: '#f1c40f', body: 'dress', pose: 'down', hat: 'crown', blush: true },
  Alien: { skin: '#a8e6a1', hair: 'mohawk', hairColor: '#9b59b6', eyes: 'big', expression: 'surprised', shirt: '#1abc9c', pants: '#16a085', shoes: '#2c3e50', body: 'shirt', pose: 'point' },
  Teacher: { skin: '#8d5a3b', hair: 'ponytail', hairColor: '#2b1d16', eyes: 'round', expression: 'neutral', shirt: '#ffffff', pants: '#2c3e50', shoes: '#2c3e50', body: 'suit', pose: 'think', glasses: true },
  Party: { skin: '#f5c9a0', hair: 'short', hairColor: '#c0392b', eyes: 'happy', expression: 'big smile', shirt: '#f1c40f', pants: '#2980b9', shoes: '#ffffff', body: 'shirt', pose: 'up', hat: 'party', hatColor: '#ff3d6b' }
};
export function defaultChar(preset = 'Boy') {
  return Object.assign({ head: 'round', skin: '#f5c9a0', hair: 'short', hairColor: '#2b1d16', eyes: 'round', expression: 'happy', look: 0, shirt: '#3498db', pants: '#34495e', shoes: '#e74c3c', body: 'shirt', pose: 'down', hat: 'none', hatColor: '#2c3e50', glasses: false, beard: false, blush: false, blink: true, idle: true, talk: false, walk: false }, JSON.parse(JSON.stringify(CHAR_PRESETS[preset] || {})));
}
export function randomChar() {
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const bright = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#ff6fa5', '#1abc9c', '#e67e22', '#ffffff', '#34495e'];
  return Object.assign(defaultChar(), {
    head: pick(OPTIONS.head), skin: pick(SKINS), hair: pick(OPTIONS.hair), hairColor: pick(HAIR_COLORS), eyes: pick(OPTIONS.eyes), expression: pick(OPTIONS.expression),
    shirt: pick(bright), pants: pick(bright), shoes: pick(bright), body: pick(OPTIONS.body), pose: pick(OPTIONS.pose), hat: Math.random() < 0.35 ? pick(OPTIONS.hat) : 'none', hatColor: pick(bright),
    glasses: Math.random() < 0.25, beard: Math.random() < 0.15, blush: Math.random() < 0.4
  });
}

const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};
function outlined(x, U, fill) { x.fillStyle = fill; x.fill(); x.lineWidth = U * 0.012; x.strokeStyle = INK; x.stroke(); }
function limb(x, U, pts, color, width) {
  x.lineCap = 'round'; x.lineJoin = 'round';
  const path = () => { x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]); };
  path(); x.lineWidth = width + U * 0.024; x.strokeStyle = INK; x.stroke();
  path(); x.lineWidth = width; x.strokeStyle = color; x.stroke();
}

// Draw a character centred in a box of height h (width ~0.62h). t = seconds (drives blinking/talking/waving).
export function drawCharacter(x, c, w, h, t = 0) {
  const U = Math.min(h, w / 0.62);
  x.save();
  x.lineJoin = 'round';
  const bob = c.idle ? Math.sin(t * 2.2) * U * 0.008 : 0;
  const step = c.walk ? Math.sin(t * 9) : 0;
  x.translate(0, bob + (c.walk ? -Math.abs(Math.cos(t * 9)) * U * 0.012 : 0));
  const R = U * 0.2, hy = -U * 0.27;
  // ---- legs & shoes ----
  if (c.body !== 'dress') {
    for (const s of [-1, 1]) {
      const sw = s * step * U * 0.035;
      x.beginPath(); x.roundRect(s * U * 0.062 - U * 0.045 + sw, U * 0.17, U * 0.09, U * 0.28, U * 0.03); outlined(x, U, c.pants);
    }
  } else {
    for (const s of [-1, 1]) { const sw = s * step * U * 0.03; limb(x, U, [[s * U * 0.055 + sw, U * 0.22], [s * U * 0.055 + sw, U * 0.44]], c.skin, U * 0.06); }
  }
  for (const s of [-1, 1]) {
    const sw = s * step * U * 0.035;
    x.beginPath(); x.ellipse(s * U * 0.072 + sw, U * 0.465, U * 0.075, U * 0.038, 0, 0, Math.PI * 2); outlined(x, U, c.shoes);
  }
  // ---- arms (behind body for some poses) ----
  const sh = [[-U * 0.125, -U * 0.04], [U * 0.125, -U * 0.04]];
  const wave = Math.sin(t * 6) * U * 0.05;
  const hands = {
    down: [[[-U * 0.17, U * 0.06], [-U * 0.18, U * 0.17]], [[U * 0.17, U * 0.06], [U * 0.18, U * 0.17]]],
    wave: [[[-U * 0.17, U * 0.06], [-U * 0.18, U * 0.17]], [[U * 0.22, -U * 0.1], [U * 0.24 + wave, -U * 0.24]]],
    hips: [[[-U * 0.22, U * 0.04], [-U * 0.13, U * 0.12]], [[U * 0.22, U * 0.04], [U * 0.13, U * 0.12]]],
    up: [[[-U * 0.22, -U * 0.14], [-U * 0.25 - wave * 0.3, -U * 0.3]], [[U * 0.22, -U * 0.14], [U * 0.25 + wave * 0.3, -U * 0.3]]],
    point: [[[-U * 0.17, U * 0.06], [-U * 0.18, U * 0.17]], [[U * 0.24, -U * 0.05], [U * 0.36, -U * 0.06]]],
    think: [[[-U * 0.17, U * 0.06], [-U * 0.18, U * 0.17]], [[U * 0.2, U * 0.04], [U * 0.08, -U * 0.12]]]
  }[c.pose] || [[[-U * 0.17, U * 0.06], [-U * 0.18, U * 0.17]], [[U * 0.17, U * 0.06], [U * 0.18, U * 0.17]]];
  const armColor = c.body === 'dress' ? c.skin : c.body === 'suit' ? c.pants : c.shirt;
  hands.forEach(([el, hand], i) => {
    const swing = c.walk && c.pose === 'down' ? (i ? -1 : 1) * step * U * 0.04 : 0;
    limb(x, U, [sh[i], [el[0] + swing, el[1]], [hand[0] + swing, hand[1]]], armColor, U * 0.065);
    x.beginPath(); x.arc(hand[0] + swing, hand[1], U * 0.036, 0, Math.PI * 2); outlined(x, U, c.skin);
  });
  // ---- body ----
  x.beginPath();
  if (c.body === 'dress') { x.moveTo(-U * 0.11, -U * 0.08); x.lineTo(U * 0.11, -U * 0.08); x.lineTo(U * 0.2, U * 0.25); x.quadraticCurveTo(0, U * 0.29, -U * 0.2, U * 0.25); x.closePath(); }
  else x.roundRect(-U * 0.135, -U * 0.085, U * 0.27, U * 0.3, U * 0.06);
  outlined(x, U, c.body === 'suit' ? c.pants : c.shirt);
  if (c.body === 'suit') {
    x.beginPath(); x.moveTo(-U * 0.05, -U * 0.085); x.lineTo(0, U * 0.06); x.lineTo(U * 0.05, -U * 0.085); x.closePath(); outlined(x, U, c.shirt);
    x.beginPath(); x.moveTo(0, -U * 0.06); x.lineTo(-U * 0.018, U * 0.02); x.lineTo(0, U * 0.05); x.lineTo(U * 0.018, U * 0.02); x.closePath(); outlined(x, U, '#c0392b');
  }
  if (c.body === 'hoodie') {
    x.beginPath(); x.roundRect(-U * 0.08, U * 0.08, U * 0.16, U * 0.08, U * 0.025); outlined(x, U, shade(c.shirt, 0.85));
    x.beginPath(); x.moveTo(-U * 0.03, -U * 0.08); x.lineTo(-U * 0.03, U * 0.0); x.moveTo(U * 0.03, -U * 0.08); x.lineTo(U * 0.03, U * 0.0); x.lineWidth = U * 0.01; x.strokeStyle = INK; x.stroke();
  }
  if (c.body === 'shirt') { x.beginPath(); x.arc(0, -U * 0.085, U * 0.05, 0, Math.PI); x.lineWidth = U * 0.01; x.strokeStyle = INK; x.stroke(); }
  // ---- back hair ----
  const hc = c.hairColor;
  if (c.hair === 'long') { x.beginPath(); x.roundRect(-R * 1.12, hy - R * 0.6, R * 2.24, R * 2.0, R * 0.9); outlined(x, U, hc); }
  if (c.hair === 'ponytail') { x.beginPath(); x.ellipse(R * 1.05, hy + R * 0.2, R * 0.32, R * 0.75, -0.4, 0, Math.PI * 2); outlined(x, U, hc); }
  // ---- head ----
  for (const s of [-1, 1]) { x.beginPath(); x.arc(s * R * 0.98, hy + R * 0.08, R * 0.2, 0, Math.PI * 2); outlined(x, U, c.skin); }
  x.beginPath();
  if (c.head === 'oval') x.ellipse(0, hy, R * 0.9, R * 1.08, 0, 0, Math.PI * 2);
  else if (c.head === 'square') x.roundRect(-R * 0.95, hy - R * 0.95, R * 1.9, R * 1.9, R * 0.45);
  else x.arc(0, hy, R, 0, Math.PI * 2);
  outlined(x, U, c.skin);
  // ---- front hair ----
  x.save();
  const cap = () => { x.beginPath(); x.arc(0, hy, R * 1.04, Math.PI * 1.02, Math.PI * 1.98); x.quadraticCurveTo(R * 0.5, hy - R * 0.25, 0, hy - R * 0.42); x.quadraticCurveTo(-R * 0.55, hy - R * 0.2, -R * 1.03, hy - R * 0.05); x.closePath(); };
  if (['short', 'long', 'bun', 'ponytail'].includes(c.hair)) { cap(); outlined(x, U, hc); }
  if (c.hair === 'bun') { x.beginPath(); x.arc(0, hy - R * 1.12, R * 0.34, 0, Math.PI * 2); outlined(x, U, hc); }
  if (c.hair === 'spiky') {
    x.beginPath(); x.moveTo(-R * 1.02, hy - R * 0.05);
    for (let i = 0; i <= 8; i++) { const a = Math.PI * (1.02 + i * 0.12), r = i % 2 ? R * 1.45 : R * 0.98; x.lineTo(Math.cos(a) * r, hy + Math.sin(a) * r); }
    x.lineTo(R * 1.02, hy - R * 0.05); x.quadraticCurveTo(0, hy - R * 0.5, -R * 1.02, hy - R * 0.05); x.closePath(); outlined(x, U, hc);
  }
  if (c.hair === 'curly') {
    x.fillStyle = hc; x.strokeStyle = INK; x.lineWidth = U * 0.012;
    for (let i = 0; i <= 9; i++) { const a = Math.PI * (1.0 + i * 0.111); x.beginPath(); x.arc(Math.cos(a) * R * 0.98, hy + Math.sin(a) * R * 0.98, R * 0.27, 0, Math.PI * 2); x.fill(); x.stroke(); }
    x.beginPath(); x.arc(0, hy - R * 0.55, R * 0.55, 0, Math.PI * 2); x.fill();
  }
  if (c.hair === 'mohawk') {
    x.beginPath(); x.moveTo(-R * 0.18, hy - R * 0.9);
    for (let i = 0; i <= 6; i++) x.lineTo(-R * 0.18 + (i % 2 ? 0 : R * 0.18) + i * 0.0, hy - R * (1.0 + (i % 2 ? 0.5 : 0.15)) + i * 0.0);
    x.lineTo(R * 0.18, hy - R * 0.9); x.closePath();
    x.beginPath(); x.ellipse(0, hy - R * 1.08, R * 0.2, R * 0.45, 0, 0, Math.PI * 2); outlined(x, U, hc);
  }
  x.restore();
  // ---- face ----
  const ey = hy - R * 0.02, ex = R * 0.38;
  const blinking = c.blink && ((t + (c.seed || 0)) % 3.4) < 0.13;
  const look = (c.look || 0) * R * 0.08;
  // eyebrows
  const browY = ey - R * 0.33, ex2 = c.expression;
  x.lineCap = 'round'; x.strokeStyle = shade(hc === '#ecf0f1' ? '#95a5a6' : hc, 0.8); x.lineWidth = U * 0.014;
  for (const s of [-1, 1]) {
    x.beginPath();
    if (ex2 === 'angry') { x.moveTo(s * ex * 1.45, browY - R * 0.06); x.lineTo(s * ex * 0.55, browY + R * 0.06); }
    else if (ex2 === 'sad') { x.moveTo(s * ex * 1.45, browY + R * 0.06); x.lineTo(s * ex * 0.55, browY - R * 0.06); }
    else if (ex2 === 'surprised') { x.arc(s * ex, browY - R * 0.02, R * 0.14, Math.PI * 1.15, Math.PI * 1.85); }
    else { x.arc(s * ex, browY + R * 0.06, R * 0.15, Math.PI * 1.2, Math.PI * 1.8); }
    x.stroke();
  }
  // eyes
  for (const s of [-1, 1]) {
    const cx = s * ex;
    if (blinking || c.eyes === 'happy') {
      x.beginPath(); x.lineWidth = U * 0.012; x.strokeStyle = INK;
      if (blinking) { x.moveTo(cx - R * 0.14, ey); x.quadraticCurveTo(cx, ey + R * 0.08, cx + R * 0.14, ey); }
      else { x.moveTo(cx - R * 0.15, ey + R * 0.04); x.quadraticCurveTo(cx, ey - R * 0.16, cx + R * 0.15, ey + R * 0.04); }
      x.stroke(); continue;
    }
    if (c.eyes === 'dots') { x.beginPath(); x.ellipse(cx + look, ey, R * 0.075, R * 0.1, 0, 0, Math.PI * 2); x.fillStyle = INK; x.fill(); continue; }
    const er = c.eyes === 'big' ? R * 0.26 : R * 0.19;
    x.beginPath(); x.ellipse(cx, ey, er * 0.85, er, 0, 0, Math.PI * 2); outlined(x, U, '#ffffff');
    x.beginPath(); x.arc(cx + look, ey + er * 0.12, er * (c.eyes === 'big' ? 0.62 : 0.5), 0, Math.PI * 2); x.fillStyle = c.eyes === 'big' ? '#3b2a4a' : INK; x.fill();
    x.beginPath(); x.arc(cx + look - er * 0.18, ey - er * 0.12, er * 0.2, 0, Math.PI * 2); x.fillStyle = '#ffffff'; x.fill();
    if (c.eyes === 'sleepy') { x.beginPath(); x.ellipse(cx, ey - er * 0.45, er * 0.95, er * 0.62, 0, Math.PI, Math.PI * 2); outlined(x, U, c.skin); }
  }
  // nose
  x.beginPath(); x.arc(0, hy + R * 0.18, R * 0.08, Math.PI * 0.15, Math.PI * 0.85); x.lineWidth = U * 0.01; x.strokeStyle = shade(c.skin, 0.6); x.stroke();
  // blush
  if (c.blush) { x.fillStyle = 'rgba(255,105,140,0.4)'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * R * 0.58, hy + R * 0.28, R * 0.15, R * 0.09, 0, 0, Math.PI * 2); x.fill(); } }
  // mouth
  const my = hy + R * 0.48;
  const talkOpen = c.talk ? Math.max(0, Math.sin(t * 15) * 0.6 + Math.sin(t * 7.3) * 0.4) : 0;
  x.lineWidth = U * 0.012; x.strokeStyle = INK;
  if (talkOpen > 0.08 || ex2 === 'big smile' || ex2 === 'surprised') {
    const o = ex2 === 'surprised' ? 0.9 : Math.max(talkOpen, ex2 === 'big smile' ? 0.75 : 0);
    x.beginPath();
    if (ex2 === 'surprised') x.ellipse(0, my, R * 0.13, R * 0.17 * o + R * 0.04, 0, 0, Math.PI * 2);
    else { x.moveTo(-R * 0.3, my - R * 0.03); x.quadraticCurveTo(0, my - R * 0.06, R * 0.3, my - R * 0.03); x.quadraticCurveTo(R * 0.2, my + R * 0.38 * o, 0, my + R * 0.38 * o); x.quadraticCurveTo(-R * 0.2, my + R * 0.38 * o, -R * 0.3, my - R * 0.03); x.closePath(); }
    x.fillStyle = '#8e2433'; x.fill(); x.stroke();
    if (ex2 !== 'surprised' && o > 0.3) { x.save(); x.clip(); x.beginPath(); x.ellipse(0, my + R * 0.34 * o, R * 0.14, R * 0.09, 0, 0, Math.PI * 2); x.fillStyle = '#ff7b8a'; x.fill(); x.restore(); }
  } else {
    x.beginPath();
    if (ex2 === 'happy') x.arc(0, my - R * 0.12, R * 0.24, Math.PI * 0.2, Math.PI * 0.8);
    else if (ex2 === 'sad') x.arc(0, my + R * 0.16, R * 0.2, Math.PI * 1.2, Math.PI * 1.8);
    else if (ex2 === 'angry') { x.moveTo(-R * 0.2, my + R * 0.04); x.quadraticCurveTo(0, my - R * 0.06, R * 0.2, my + R * 0.04); }
    else if (ex2 === 'cheeky') { x.moveTo(-R * 0.18, my); x.quadraticCurveTo(R * 0.05, my + R * 0.12, R * 0.24, my - R * 0.08); }
    else { x.moveTo(-R * 0.14, my); x.lineTo(R * 0.14, my); }
    x.stroke();
  }
  // beard
  if (c.beard) { x.beginPath(); x.moveTo(-R * 0.75, hy + R * 0.3); x.quadraticCurveTo(-R * 0.6, hy + R * 1.25, 0, hy + R * 1.3); x.quadraticCurveTo(R * 0.6, hy + R * 1.25, R * 0.75, hy + R * 0.3); x.quadraticCurveTo(R * 0.4, hy + R * 0.85, 0, hy + R * 0.72); x.quadraticCurveTo(-R * 0.4, hy + R * 0.85, -R * 0.75, hy + R * 0.3); x.closePath(); outlined(x, U, c.hairColor === '#2b1d16' ? '#4a3426' : c.hairColor); }
  // glasses
  if (c.glasses) {
    x.lineWidth = U * 0.012; x.strokeStyle = INK; x.fillStyle = 'rgba(180,220,255,0.25)';
    for (const s of [-1, 1]) { x.beginPath(); x.arc(s * ex, ey, R * 0.27, 0, Math.PI * 2); x.fill(); x.stroke(); }
    x.beginPath(); x.moveTo(-ex + R * 0.27, ey); x.lineTo(ex - R * 0.27, ey); x.stroke();
  }
  // hat
  const hcol = c.hatColor || '#2c3e50';
  if (c.hat === 'cap') { x.beginPath(); x.arc(0, hy - R * 0.25, R * 0.98, Math.PI, 0); x.closePath(); outlined(x, U, hcol); x.beginPath(); x.ellipse(R * 0.55, hy - R * 0.25, R * 0.7, R * 0.14, 0, 0, Math.PI * 2); outlined(x, U, shade(hcol, 0.8)); }
  if (c.hat === 'beanie') { x.beginPath(); x.arc(0, hy - R * 0.2, R * 1.02, Math.PI, 0); x.closePath(); outlined(x, U, hcol); x.beginPath(); x.roundRect(-R * 1.08, hy - R * 0.35, R * 2.16, R * 0.3, R * 0.12); outlined(x, U, shade(hcol, 0.8)); x.beginPath(); x.arc(0, hy - R * 1.25, R * 0.18, 0, Math.PI * 2); outlined(x, U, '#ffffff'); }
  if (c.hat === 'crown') { x.beginPath(); x.moveTo(-R * 0.6, hy - R * 0.75); x.lineTo(-R * 0.7, hy - R * 1.35); x.lineTo(-R * 0.3, hy - R * 1.0); x.lineTo(0, hy - R * 1.45); x.lineTo(R * 0.3, hy - R * 1.0); x.lineTo(R * 0.7, hy - R * 1.35); x.lineTo(R * 0.6, hy - R * 0.75); x.closePath(); outlined(x, U, '#f1c40f'); x.fillStyle = '#e74c3c'; x.beginPath(); x.arc(0, hy - R * 0.95, R * 0.08, 0, Math.PI * 2); x.fill(); }
  if (c.hat === 'party') { x.beginPath(); x.moveTo(-R * 0.45, hy - R * 0.82); x.lineTo(R * 0.05, hy - R * 1.75); x.lineTo(R * 0.5, hy - R * 0.8); x.closePath(); outlined(x, U, hcol); x.beginPath(); x.arc(R * 0.05, hy - R * 1.78, R * 0.13, 0, Math.PI * 2); outlined(x, U, '#f1c40f'); }
  if (c.hat === 'top hat') { x.beginPath(); x.roundRect(-R * 0.6, hy - R * 1.75, R * 1.2, R * 1.0, R * 0.08); outlined(x, U, '#1d1d24'); x.beginPath(); x.ellipse(0, hy - R * 0.78, R * 1.05, R * 0.16, 0, 0, Math.PI * 2); outlined(x, U, '#1d1d24'); x.fillStyle = hcol; x.fillRect(-R * 0.6, hy - R * 1.05, R * 1.2, R * 0.16); }
  x.restore();
}

// ---------- cartoon backgrounds ----------
export const SCENES = { park: 'Sunny park', city: 'City at sunset', night: 'Starry night', beach: 'Beach', room: 'Cozy room', space: 'Outer space', snow: 'Snowy hills', classroom: 'Classroom' };
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function cloud(x, cx, cy, s) { x.beginPath(); x.arc(cx, cy, s, 0, Math.PI * 2); x.arc(cx + s * 0.9, cy - s * 0.35, s * 0.85, 0, Math.PI * 2); x.arc(cx + s * 1.8, cy, s * 0.95, 0, Math.PI * 2); x.arc(cx + s * 0.9, cy + s * 0.2, s * 0.9, 0, Math.PI * 2); x.fill(); }
function tree(x, cx, by, s) { x.fillStyle = '#7a4a2a'; x.fillRect(cx - s * 0.12, by - s * 1.0, s * 0.24, s * 1.0); x.fillStyle = '#3f9e4d'; x.beginPath(); x.arc(cx, by - s * 1.25, s * 0.6, 0, Math.PI * 2); x.arc(cx - s * 0.4, by - s * 0.95, s * 0.42, 0, Math.PI * 2); x.arc(cx + s * 0.4, by - s * 0.95, s * 0.42, 0, Math.PI * 2); x.fill(); }
export function drawScene(x, kind, w, h, t = 0) {
  x.save();
  x.translate(-w / 2, -h / 2);
  const r = rng(kind.length * 977 + 13);
  const sky = (a, b) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, w, h); };
  const drift = (sp, span) => ((t * sp) % span + span) % span;
  if (kind === 'park' || kind === 'snow') {
    const snow = kind === 'snow';
    sky(snow ? '#9fc4e8' : '#6ec3ff', snow ? '#eaf4ff' : '#d6f0ff');
    x.fillStyle = snow ? 'rgba(255,250,220,.9)' : '#ffd84d'; x.beginPath(); x.arc(w * 0.82, h * 0.18, h * 0.08, 0, Math.PI * 2); x.fill();
    if (!snow) { x.fillStyle = 'rgba(255,216,77,.25)'; x.beginPath(); x.arc(w * 0.82, h * 0.18, h * 0.13, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = 'rgba(255,255,255,.95)';
    for (let i = 0; i < 4; i++) cloud(x, (r() * w * 1.3 + drift(12 + i * 4, w * 1.4)) % (w * 1.4) - w * 0.2, h * (0.1 + r() * 0.2), h * (0.035 + r() * 0.025));
    x.fillStyle = snow ? '#f4f8ff' : '#7fd07a'; x.beginPath(); x.ellipse(w * 0.25, h * 0.86, w * 0.55, h * 0.3, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = snow ? '#ffffff' : '#5cbd5f'; x.beginPath(); x.ellipse(w * 0.85, h * 0.92, w * 0.6, h * 0.32, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = snow ? '#e3ecf7' : '#4caf50'; x.fillRect(0, h * 0.86, w, h * 0.14);
    for (let i = 0; i < 4; i++) { const tx = w * (0.08 + i * 0.27 + r() * 0.05); tree(x, tx, h * (0.78 + r() * 0.06), h * 0.14); if (snow) { x.fillStyle = '#fff'; x.beginPath(); x.arc(tx, h * 0.63, h * 0.05, Math.PI, 0); x.fill(); } }
    if (snow) { x.fillStyle = '#fff'; for (let i = 0; i < 90; i++) { const sx = r() * w, sy = (r() * h + t * h * 0.08 * (0.5 + r())) % h; x.beginPath(); x.arc(sx, sy, h * 0.004 * (1 + r()), 0, Math.PI * 2); x.fill(); } }
    else for (let i = 0; i < 40; i++) { x.fillStyle = ['#ff6fa5', '#fff36b', '#ffffff', '#ff9f43'][i % 4]; x.beginPath(); x.arc(r() * w, h * (0.88 + r() * 0.1), h * 0.007, 0, Math.PI * 2); x.fill(); }
  } else if (kind === 'city') {
    sky('#ff9a5a', '#7b2ff7');
    x.fillStyle = '#ffdf6e'; x.beginPath(); x.arc(w * 0.5, h * 0.62, h * 0.16, 0, Math.PI * 2); x.fill();
    for (let layer = 0; layer < 2; layer++) {
      let bx = -10;
      while (bx < w) {
        const bw = w * (0.05 + r() * 0.07), bh = h * (layer ? 0.25 + r() * 0.35 : 0.35 + r() * 0.4);
        x.fillStyle = layer ? '#2a1846' : '#4a2a6e'; x.fillRect(bx, h * 0.85 - bh, bw, bh);
        if (layer) for (let wy = h * 0.85 - bh + h * 0.03; wy < h * 0.82; wy += h * 0.05) for (let wx = bx + bw * 0.15; wx < bx + bw * 0.8; wx += bw * 0.28) { x.fillStyle = r() < 0.55 ? '#ffd35c' : '#3b2560'; x.fillRect(wx, wy, bw * 0.14, h * 0.025); }
        bx += bw + w * 0.005;
      }
    }
    x.fillStyle = '#26203a'; x.fillRect(0, h * 0.85, w, h * 0.15);
    x.fillStyle = '#ffd35c'; for (let i = 0; i < 8; i++) x.fillRect(((i * w) / 7 + drift(80, w / 7)) % w, h * 0.925, w * 0.05, h * 0.01);
  } else if (kind === 'night' || kind === 'space') {
    const space = kind === 'space';
    sky(space ? '#05010f' : '#0b1440', space ? '#2a0a4a' : '#3a2a6e');
    for (let i = 0; i < 160; i++) { const tw = 0.5 + 0.5 * Math.sin(t * 2 + i); x.fillStyle = `rgba(255,255,255,${0.35 + 0.65 * tw * r()})`; x.beginPath(); x.arc(r() * w, r() * h * (space ? 1 : 0.75), h * 0.0025 * (1 + r() * 1.5), 0, Math.PI * 2); x.fill(); }
    if (space) {
      x.fillStyle = '#ff7a59'; x.beginPath(); x.arc(w * 0.72, h * 0.38, h * 0.17, 0, Math.PI * 2); x.fill();
      x.fillStyle = 'rgba(0,0,0,.15)'; x.beginPath(); x.arc(w * 0.75, h * 0.42, h * 0.15, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#ffd59e'; x.lineWidth = h * 0.012; x.beginPath(); x.ellipse(w * 0.72, h * 0.38, h * 0.3, h * 0.07, -0.3, 0, Math.PI * 2); x.stroke();
      x.fillStyle = '#7fd3ff'; x.beginPath(); x.arc(w * 0.18, h * 0.75, h * 0.08, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#8f7cff'; x.beginPath(); x.arc(w * 0.35 + drift(30, w * 0.3), h * 0.15, h * 0.025, 0, Math.PI * 2); x.fill();
    } else {
      x.fillStyle = '#fff6d5'; x.beginPath(); x.arc(w * 0.78, h * 0.2, h * 0.085, 0, Math.PI * 2); x.fill();
      x.fillStyle = 'rgba(0,0,0,.08)'; x.beginPath(); x.arc(w * 0.76, h * 0.18, h * 0.018, 0, Math.PI * 2); x.arc(w * 0.8, h * 0.23, h * 0.012, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#1b2a5a'; x.beginPath(); x.ellipse(w * 0.3, h * 0.95, w * 0.6, h * 0.28, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#14204a'; x.beginPath(); x.ellipse(w * 0.9, h * 1.0, w * 0.55, h * 0.3, 0, 0, Math.PI * 2); x.fill();
    }
  } else if (kind === 'beach') {
    sky('#58c4ff', '#c9f0ff');
    x.fillStyle = '#ffe066'; x.beginPath(); x.arc(w * 0.2, h * 0.2, h * 0.08, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(255,255,255,.95)'; cloud(x, drift(15, w * 1.3) - w * 0.15, h * 0.15, h * 0.04);
    x.fillStyle = '#1e90d6'; x.fillRect(0, h * 0.55, w, h * 0.25);
    x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = h * 0.006;
    for (let row = 0; row < 4; row++) { x.beginPath(); for (let px = 0; px <= w; px += w / 60) x.lineTo(px, h * (0.6 + row * 0.05) + Math.sin(px / w * 30 + t * 2 + row) * h * 0.006); x.stroke(); }
    x.fillStyle = '#f7d794'; x.beginPath(); x.moveTo(0, h * 0.78); x.quadraticCurveTo(w * 0.5, h * 0.72, w, h * 0.8); x.lineTo(w, h); x.lineTo(0, h); x.fill();
    const px = w * 0.82; x.strokeStyle = '#8b5a2b'; x.lineWidth = h * 0.03; x.beginPath(); x.moveTo(px, h * 0.85); x.quadraticCurveTo(px - w * 0.04, h * 0.6, px + w * 0.02, h * 0.42); x.stroke();
    x.fillStyle = '#2e9e48'; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.sin(t) * 0.05; x.beginPath(); x.ellipse(px + w * 0.02 + Math.cos(a) * h * 0.08, h * 0.42 + Math.sin(a) * h * 0.04, h * 0.1, h * 0.025, a, 0, Math.PI * 2); x.fill(); }
  } else if (kind === 'room' || kind === 'classroom') {
    const cls = kind === 'classroom';
    x.fillStyle = cls ? '#f3e6c4' : '#f7d6e0'; x.fillRect(0, 0, w, h * 0.72);
    x.fillStyle = cls ? '#c49a6c' : '#b07a4f'; x.fillRect(0, h * 0.72, w, h * 0.28);
    x.strokeStyle = 'rgba(0,0,0,.12)'; x.lineWidth = h * 0.004; for (let i = 1; i < 10; i++) { x.beginPath(); x.moveTo((i * w) / 10, h * 0.72); x.lineTo((i * w) / 10 - w * 0.03, h); x.stroke(); }
    if (cls) {
      x.fillStyle = '#2f5d3a'; x.fillRect(w * 0.25, h * 0.12, w * 0.5, h * 0.38); x.strokeStyle = '#8b5a2b'; x.lineWidth = h * 0.02; x.strokeRect(w * 0.25, h * 0.12, w * 0.5, h * 0.38);
      x.fillStyle = 'rgba(255,255,255,.85)'; x.font = `${h * 0.07}px "Segoe Print", "Comic Sans MS"`; x.textAlign = 'center'; x.fillText('ABC 123', w * 0.5, h * 0.33);
    } else {
      x.fillStyle = '#8fd3ff'; x.fillRect(w * 0.12, h * 0.15, w * 0.22, h * 0.3); x.strokeStyle = '#fff'; x.lineWidth = h * 0.015; x.strokeRect(w * 0.12, h * 0.15, w * 0.22, h * 0.3);
      x.beginPath(); x.moveTo(w * 0.23, h * 0.15); x.lineTo(w * 0.23, h * 0.45); x.moveTo(w * 0.12, h * 0.3); x.lineTo(w * 0.34, h * 0.3); x.stroke();
      x.fillStyle = '#ffcc4d'; x.fillRect(w * 0.6, h * 0.18, w * 0.16, h * 0.2); x.strokeStyle = '#8b5a2b'; x.lineWidth = h * 0.012; x.strokeRect(w * 0.6, h * 0.18, w * 0.16, h * 0.2);
      x.fillStyle = '#ff6f91'; x.beginPath(); x.ellipse(w * 0.5, h * 0.9, w * 0.3, h * 0.06, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#6c5ce7'; x.fillRect(w * 0.86, h * 0.3, w * 0.012, h * 0.42); x.fillStyle = '#ffeaa7'; x.beginPath(); x.moveTo(w * 0.83, h * 0.3); x.lineTo(w * 0.9, h * 0.3); x.lineTo(w * 0.88, h * 0.2); x.lineTo(w * 0.85, h * 0.2); x.fill();
    }
  }
  x.restore();
}

// ---------- cartoonize photos ----------
export function cartoonize(src, levels = 6, lines = 0.6) {
  const W0 = src.naturalWidth || src.width, H0 = src.naturalHeight || src.height;
  const k = Math.min(1, 1400 / Math.max(W0, H0)), w = Math.max(2, Math.round(W0 * k)), h = Math.max(2, Math.round(H0 * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.filter = 'blur(1.6px) saturate(1.45) contrast(1.08)';
  x.drawImage(src, 0, 0, w, h);
  x.filter = 'none';
  const d = x.getImageData(0, 0, w, h), p = d.data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = 0.299 * p[i * 4] + 0.587 * p[i * 4 + 1] + 0.114 * p[i * 4 + 2];
  const step = 255 / Math.max(2, levels - 1);
  const out = x.createImageData(w, h), o = out.data;
  const thr = 120 - lines * 90;
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const i = y * w + xx, j = i * 4;
    let edge = 0;
    if (xx > 0 && y > 0 && xx < w - 1 && y < h - 1) {
      const gx = -lum[i - w - 1] - 2 * lum[i - 1] - lum[i + w - 1] + lum[i - w + 1] + 2 * lum[i + 1] + lum[i + w + 1];
      const gy = -lum[i - w - 1] - 2 * lum[i - w] - lum[i - w + 1] + lum[i + w - 1] + 2 * lum[i + w] + lum[i + w + 1];
      edge = Math.hypot(gx, gy);
    }
    const ink = lines > 0 && edge > thr ? Math.min(1, (edge - thr) / 60) : 0;
    for (let ch = 0; ch < 3; ch++) o[j + ch] = Math.round(p[j + ch] / step) * step * (1 - ink * 0.9);
    o[j + 3] = p[j + 3];
  }
  x.putImageData(out, 0, 0);
  return c;
}
