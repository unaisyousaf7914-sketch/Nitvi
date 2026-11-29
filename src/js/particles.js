// Particle generator: deterministic (same frame always looks the same), so playback, scrubbing and export match.
export const PARTICLE_PRESETS = {
  snow: { label: 'Snow', count: 260, size: 5, speed: 1, color: '#ffffff', color2: '#dfeaff', wind: 0.15, opacity: 0.9 },
  rain: { label: 'Rain', count: 420, size: 2, speed: 1, color: '#9fb8d8', color2: '#c8d8ee', wind: 0.25, opacity: 0.55 },
  sparks: { label: 'Sparks', count: 220, size: 3, speed: 1, color: '#ffb13d', color2: '#ff3d1f', wind: 0, opacity: 1 },
  confetti: { label: 'Confetti', count: 180, size: 10, speed: 1, color: '#ff3d6b', color2: '#7b2ff7', wind: 0.1, opacity: 1 },
  dust: { label: 'Dust in light', count: 160, size: 2.5, speed: 0.4, color: '#fff3d6', color2: '#ffffff', wind: 0.05, opacity: 0.55 },
  bokeh: { label: 'Bokeh lights', count: 40, size: 60, speed: 0.3, color: '#ffd27a', color2: '#ff7a95', wind: 0.05, opacity: 0.45 },
  fireflies: { label: 'Fireflies', count: 70, size: 4, speed: 0.6, color: '#d8ff6b', color2: '#ffe27a', wind: 0, opacity: 1 }
};

export function defaultParticles(type = 'snow') {
  return { type, seed: 7, ...PARTICLE_PRESETS[type] };
}

// cheap deterministic random numbers in [0,1)
const R = (i, k, seed) => { const x = Math.sin(i * 127.1 + k * 311.7 + seed * 74.7) * 43758.5453; return x - Math.floor(x); };
const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
const mix = (a, b, k) => { const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16); const c = (s) => Math.round(((A >> s) & 255) * (1 - k) + ((B >> s) & 255) * k); return `#${((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, '0')}`; };

export function drawParticles(canvas, P, t, w, h, scaleK) {
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  const n = Math.max(0, Math.min(3000, Math.round(P.count)));
  const s = P.size * scaleK, sp = P.speed, seed = P.seed || 1;
  ctx.globalCompositeOperation = ['sparks', 'bokeh', 'fireflies', 'dust'].includes(P.type) ? 'lighter' : 'source-over';
  for (let i = 0; i < n; i++) {
    const r1 = R(i, 1, seed), r2 = R(i, 2, seed), r3 = R(i, 3, seed), r4 = R(i, 4, seed);
    const col = mix(P.color, P.color2, r3);
    switch (P.type) {
      case 'snow': {
        const fall = 0.06 + r2 * 0.08;
        const y = ((t * sp * fall + r1) % 1.15) - 0.07;
        const x = (r4 + Math.sin(t * (0.6 + r2) + r1 * 20) * 0.02 + P.wind * y * 0.3) % 1;
        const rad = s * (0.4 + r3 * 0.9);
        const g = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, rad);
        g.addColorStop(0, hexA(col, P.opacity)); g.addColorStop(1, hexA(col, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x * w, y * h, rad, 0, 6.283); ctx.fill();
        break;
      }
      case 'rain': {
        const fall = 0.9 + r2 * 0.8;
        const y = ((t * sp * fall + r1) % 1.2) - 0.1;
        const x = (r4 + P.wind * y) % 1;
        const len = (0.04 + r3 * 0.05) * h;
        ctx.strokeStyle = hexA(col, P.opacity * (0.4 + r3 * 0.6)); ctx.lineWidth = Math.max(1, s * 0.6);
        ctx.beginPath(); ctx.moveTo(x * w, y * h); ctx.lineTo(x * w - P.wind * len * 0.5, y * h - len); ctx.stroke();
        break;
      }
      case 'sparks': {
        const life = 0.9 + r2 * 0.9;
        const age = ((t * sp + r1 * life * 3) % life);
        const ang = -Math.PI / 2 + (r4 - 0.5) * 1.4;
        const vel = (0.35 + r3 * 0.45) * h;
        const x = w * 0.5 + Math.cos(ang) * vel * age + P.wind * w * age;
        const y = h * 0.98 + Math.sin(ang) * vel * age + 0.5 * 0.9 * h * age * age;
        const a = P.opacity * (1 - age / life);
        const rad = s * (0.5 + r3) * (1 - age / life * 0.5);
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad * 3);
        g.addColorStop(0, hexA('#ffffff', a)); g.addColorStop(0.25, hexA(col, a)); g.addColorStop(1, hexA(col, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad * 3, 0, 6.283); ctx.fill();
        break;
      }
      case 'confetti': {
        const fall = 0.12 + r2 * 0.12;
        const y = ((t * sp * fall + r1) % 1.15) - 0.07;
        const x = (r4 + Math.sin(t * 1.7 + r1 * 30) * 0.03 + P.wind * y * 0.3 + 1) % 1;
        const palette = [P.color, P.color2, '#ffd27a', '#2fbf71', '#4f8cff', '#ffffff'];
        ctx.save();
        ctx.translate(x * w, y * h);
        ctx.rotate(t * (2 + r3 * 4) + r1 * 10);
        ctx.scale(1, Math.cos(t * (3 + r2 * 5) + r4 * 6));
        ctx.globalAlpha = P.opacity;
        ctx.fillStyle = palette[Math.floor(r3 * palette.length)];
        ctx.fillRect(-s / 2, -s / 4, s, s / 2);
        ctx.restore();
        break;
      }
      case 'dust': {
        const x = (r4 + t * sp * 0.01 * (r2 - 0.3) + Math.sin(t * 0.3 + r1 * 9) * 0.02 + 1) % 1;
        const y = (r1 + t * sp * 0.006 * (r3 - 0.6) + Math.cos(t * 0.25 + r2 * 9) * 0.02 + 1) % 1;
        const tw = 0.5 + 0.5 * Math.sin(t * (1 + r3 * 2) + r4 * 20);
        const rad = s * (0.5 + r3);
        ctx.fillStyle = hexA(col, P.opacity * tw);
        ctx.beginPath(); ctx.arc(x * w, y * h, rad, 0, 6.283); ctx.fill();
        break;
      }
      case 'bokeh': {
        const x = (r4 + t * sp * 0.01 * (r2 - 0.5) + 1) % 1;
        const y = (r1 + Math.sin(t * sp * 0.2 + r3 * 9) * 0.03 + 1) % 1;
        const rad = s * (0.5 + r3);
        const g = ctx.createRadialGradient(x * w, y * h, rad * 0.6, x * w, y * h, rad);
        g.addColorStop(0, hexA(col, P.opacity * 0.6)); g.addColorStop(0.9, hexA(col, P.opacity)); g.addColorStop(1, hexA(col, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x * w, y * h, rad, 0, 6.283); ctx.fill();
        break;
      }
      case 'fireflies': {
        const x = (r4 + Math.sin(t * sp * (0.3 + r2 * 0.4) + r1 * 20) * 0.06 + 1) % 1;
        const y = (0.35 + r1 * 0.6 + Math.cos(t * sp * (0.25 + r3 * 0.4) + r2 * 20) * 0.05);
        const fl = Math.max(0, Math.sin(t * (1.5 + r3 * 2) + r4 * 30));
        const rad = s * (1 + r3);
        const g = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, rad * 4);
        g.addColorStop(0, hexA('#ffffff', P.opacity * fl)); g.addColorStop(0.2, hexA(col, P.opacity * fl)); g.addColorStop(1, hexA(col, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x * w, y * h, rad * 4, 0, 6.283); ctx.fill();
        break;
      }
      default: break;
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}
