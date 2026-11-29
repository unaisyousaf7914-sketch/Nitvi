// WebGL2 compositor with a full per-clip color pipeline.
import { hexToRgb } from './util.js';

const VS = `#version 300 es
in vec2 aPos;
in vec3 aUv;
out vec3 vUvq;
out vec2 vFrag;
void main() {
  vUvq = aUv;
  vFrag = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const GRADE = `
uniform float uExposure, uContrast, uPivot, uSat, uHue, uShadows, uHighlights, uVignette, uSharpen;
uniform vec3 uLift, uGamma, uGain, uOffset, uWB;
uniform sampler2D uCurve;
uniform bool uHasCurve;
uniform mediump sampler3D uLut;
uniform bool uHasLut;
uniform float uLutSize, uLutMix;
uniform bool uBypass;
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

vec3 hueRotate(vec3 c, float a) {
  float Y = dot(c, vec3(0.299, 0.587, 0.114));
  float I = dot(c, vec3(0.596, -0.274, -0.322));
  float Q = dot(c, vec3(0.211, -0.523, 0.312));
  float h = atan(Q, I) + a;
  float ch = sqrt(I * I + Q * Q);
  I = ch * cos(h); Q = ch * sin(h);
  return vec3(Y + 0.956 * I + 0.621 * Q, Y - 0.272 * I - 0.647 * Q, Y - 1.106 * I + 1.703 * Q);
}

vec3 grade(vec3 c, vec2 uv) {
  if (uBypass) return c;
  c *= exp2(uExposure);
  c *= uWB;
  c = c * uGain + uLift * (1.0 - c);
  c = max(c, 0.0);
  c = pow(c, 1.0 / max(uGamma, vec3(0.05)));
  c += uOffset;
  c = (c - uPivot) * uContrast + uPivot;
  float l = dot(c, LUMA);
  c += uShadows * 0.5 * (1.0 - smoothstep(0.0, 0.55, l));
  c += uHighlights * 0.5 * smoothstep(0.45, 1.0, l);
  if (uHue != 0.0) c = hueRotate(c, uHue);
  l = dot(c, LUMA);
  c = mix(vec3(l), c, uSat);
  c = clamp(c, 0.0, 1.0);
  if (uHasCurve) {
    float s = 255.0 / 256.0, o = 0.5 / 256.0;
    c = vec3(texture(uCurve, vec2(c.r * s + o, 0.5)).r,
             texture(uCurve, vec2(c.g * s + o, 0.5)).g,
             texture(uCurve, vec2(c.b * s + o, 0.5)).b);
  }
  if (uHasLut) {
    vec3 lc = texture(uLut, c * ((uLutSize - 1.0) / uLutSize) + 0.5 / uLutSize).rgb;
    c = mix(c, lc, uLutMix);
  }
  if (uVignette != 0.0) {
    float d = distance(uv, vec2(0.5)) * 1.4142;
    c *= 1.0 - uVignette * smoothstep(0.35, 1.0, d);
  }
  return clamp(c, 0.0, 1.0);
}`;

const FS_LAYER = `#version 300 es
precision highp float;
precision mediump sampler3D;
in vec3 vUvq;
in vec2 vFrag;
vec2 vUv;
uniform sampler2D uTex;
uniform float uOpacity;
uniform vec2 uTexel;
uniform vec3 uWipe; // enabled, progress, direction
uniform bool uSolid;
uniform vec3 uSolidColor;
// ---- effects ----
uniform float fBlur, fGlow, fGlowThr, fGlowRad, fPixel, fGrain, fAberr, fLens, fBW, fSepia, fInvert, fPoster, fScan, fScanN, fEdge, fTime;
uniform float fMBlur, fMBlurAng, fZBlur, fGlitch;
uniform int fMirror;
uniform vec4 fKey;    // key rgb, enabled
uniform vec3 fKeyP;   // similarity, smoothness, spill
uniform vec4 fKeyX;   // choke, edge softness (texels), show matte, -
uniform vec4 fLuma;   // enabled, threshold, softness, invert
uniform vec4 fTint;   // rgb, amount
uniform vec4 fMask;   // cx, cy, w, h
uniform vec4 fMask2;  // enabled, shape, feather, invert
uniform vec4 fShadow; // dx, dy (texels), softness (texels), opacity
uniform sampler2D uMaskTex;
uniform bool uHasMask;
out vec4 outColor;
${GRADE}

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

vec2 fxUv(vec2 uv) {
  if (fGlitch > 0.0) {
    float tt = floor(fTime * 12.0);
    float band = floor(uv.y * 24.0);
    float r = hash(vec2(band, tt));
    if (r > 1.0 - fGlitch * 0.45) uv.x += (hash(vec2(tt, band + 7.0)) - 0.5) * 0.12 * fGlitch;
  }
  if (fMirror == 1 || fMirror == 3) { if (uv.x > 0.5) uv.x = 1.0 - uv.x; }
  if (fMirror == 2 || fMirror == 3) { if (uv.y > 0.5) uv.y = 1.0 - uv.y; }
  if (fLens != 0.0) {
    vec2 d = uv - 0.5;
    float r2 = dot(d, d);
    uv = 0.5 + d * (1.0 - fLens * r2 * 1.6) / (1.0 - fLens * 0.4);
  }
  if (fPixel > 1.0) { vec2 px = fPixel * uTexel; uv = (floor(uv / px) + 0.5) * px; }
  return uv;
}

vec4 samp(vec2 uv) {
  if (uSolid) return vec4(uSolidColor, 1.0);
  float ab = fAberr + fGlitch * 6.0 * step(0.6, hash(vec2(floor(fTime * 10.0), 3.0)));
  if (ab > 0.0) {
    vec2 o = (uv - 0.5) * ab * uTexel * 2.0 + vec2(fGlitch * 2.0 * uTexel.x, 0.0);
    vec4 c = texture(uTex, uv);
    return vec4(texture(uTex, uv + o).r, c.g, texture(uTex, uv - o).b, c.a);
  }
  return texture(uTex, uv);
}

vec4 blurAt(vec2 uv, float rad) {
  vec4 acc = samp(uv);
  float w = 1.0;
  for (int i = 1; i < 40; i++) {
    float fi = float(i);
    float r = sqrt(fi / 40.0) * rad;
    float an = fi * 2.39996;
    float wt = exp(-2.0 * fi / 40.0);
    acc += samp(uv + vec2(cos(an), sin(an)) * r * uTexel) * wt;
    w += wt;
  }
  return acc / w;
}

vec4 base(vec2 uv) {
  if (fMBlur > 0.0) {
    vec2 dir = vec2(cos(fMBlurAng), sin(fMBlurAng)) * fMBlur * uTexel;
    vec4 acc = vec4(0.0);
    for (int i = 0; i < 24; i++) acc += samp(uv + dir * (float(i) / 23.0 - 0.5));
    return acc / 24.0;
  }
  if (fZBlur > 0.0) {
    vec4 acc = vec4(0.0);
    for (int i = 0; i < 24; i++) acc += samp(mix(uv, vec2(0.5), fZBlur * float(i) / 23.0));
    return acc / 24.0;
  }
  return fBlur > 0.0 ? blurAt(uv, fBlur) : samp(uv);
}

vec2 cbcr(vec3 c) { return vec2(-0.1146 * c.r - 0.3854 * c.g + 0.5 * c.b, 0.5 * c.r - 0.4542 * c.g - 0.0458 * c.b); }

float keyAlpha(vec3 rgb) {
  float dist = distance(cbcr(clamp(rgb, 0.0, 1.0)), cbcr(fKey.rgb)) * 2.0;
  float s = fKeyP.x + fKeyX.x;
  return smoothstep(s, s + fKeyP.y + 0.0001, dist);
}

float matteAt(vec2 uv) {
  vec4 t = samp(uv);
  float a = t.a;
  if (fKey.w > 0.5) a *= keyAlpha(t.rgb);
  return a;
}

float maskAlpha(vec2 uv) {
  if (fMask2.x < 0.5) return 1.0;
  vec2 d = (uv - fMask.xy) / max(fMask.zw * 0.5, vec2(0.0001));
  float f = max(fMask2.z, 0.0001) / max(min(fMask.z, fMask.w), 0.0001) * 2.0;
  float m;
  if (fMask2.y > 0.5) m = 1.0 - smoothstep(1.0 - f, 1.0, length(d));
  else { vec2 q = abs(d); m = (1.0 - smoothstep(1.0 - f, 1.0, q.x)) * (1.0 - smoothstep(1.0 - f, 1.0, q.y)); }
  return fMask2.w > 0.5 ? 1.0 - m : m;
}

void main() {
  vUv = vUvq.xy / vUvq.z;
  vec2 uv = fxUv(vUv);
  vec4 t = base(uv);
  if (uSharpen > 0.0 && fBlur <= 0.0 && !uSolid) {
    vec3 b = (samp(uv + vec2(uTexel.x, 0.0)).rgb + samp(uv - vec2(uTexel.x, 0.0)).rgb +
              samp(uv + vec2(0.0, uTexel.y)).rgb + samp(uv - vec2(0.0, uTexel.y)).rgb) * 0.25;
    t.rgb = clamp(t.rgb + (t.rgb - b) * uSharpen * 2.0, 0.0, 1.0);
  }
  // ---- keying ----
  if (fKey.w > 0.5) {
    float al = keyAlpha(t.rgb);
    if (fKeyX.y > 0.0) { // soften matte edges
      float acc = al, n = 1.0;
      for (int i = 0; i < 8; i++) {
        float an = float(i) * 0.785398;
        acc += keyAlpha(samp(uv + vec2(cos(an), sin(an)) * fKeyX.y * uTexel).rgb);
        n += 1.0;
      }
      al = acc / n;
    }
    float dist = distance(cbcr(clamp(t.rgb, 0.0, 1.0)), cbcr(fKey.rgb)) * 2.0;
    float sp = (1.0 - smoothstep(fKeyP.x, fKeyP.x + fKeyP.y + 0.3, dist)) * fKeyP.z;
    t.rgb = mix(t.rgb, vec3(dot(t.rgb, LUMA)), sp);
    t.a *= al;
  }
  if (fLuma.x > 0.5) {
    float l = dot(t.rgb, LUMA);
    float al = fLuma.w > 0.5 ? 1.0 - smoothstep(1.0 - fLuma.y - fLuma.z - 0.0001, 1.0 - fLuma.y, l)
                             : smoothstep(fLuma.y, fLuma.y + fLuma.z + 0.0001, l);
    t.a *= al;
  }
  t.a *= maskAlpha(vUv);
  if (uHasMask) t.a *= texture(uMaskTex, vUv).r; // drawn masks (rotoscoping)
  if (fKey.w > 0.5 && fKeyX.z > 0.5) { outColor = vec4(vec3(t.a) * uOpacity, uOpacity); return; }
  if (fGlow > 0.0) {
    vec4 g = blurAt(uv, fGlowRad);
    t.rgb += max(g.rgb - fGlowThr, 0.0) * fGlow * 1.5 * t.a;
  }
  if (fEdge > 0.0) {
    float tl = dot(samp(uv + uTexel * vec2(-1, -1)).rgb, LUMA), tr = dot(samp(uv + uTexel * vec2(1, -1)).rgb, LUMA);
    float bl = dot(samp(uv + uTexel * vec2(-1, 1)).rgb, LUMA), br = dot(samp(uv + uTexel * vec2(1, 1)).rgb, LUMA);
    float l = dot(samp(uv + uTexel * vec2(-1, 0)).rgb, LUMA), r = dot(samp(uv + uTexel * vec2(1, 0)).rgb, LUMA);
    float u = dot(samp(uv + uTexel * vec2(0, -1)).rgb, LUMA), d = dot(samp(uv + uTexel * vec2(0, 1)).rgb, LUMA);
    float gx = -tl - 2.0 * l - bl + tr + 2.0 * r + br, gy = -tl - 2.0 * u - tr + bl + 2.0 * d + br;
    float e = clamp(length(vec2(gx, gy)) * 1.5, 0.0, 1.0);
    t.rgb = mix(t.rgb, vec3(1.0 - e), fEdge);
  }
  vec3 c = grade(clamp(t.rgb, 0.0, 1.0), vUv);
  if (fTint.a > 0.0) c = mix(c, clamp(vec3(dot(c, LUMA)) * fTint.rgb * 1.6, 0.0, 1.0), fTint.a);
  if (fBW > 0.0) c = mix(c, vec3(dot(c, LUMA)), fBW);
  if (fSepia > 0.0) {
    vec3 s = vec3(dot(c, vec3(0.393, 0.769, 0.189)), dot(c, vec3(0.349, 0.686, 0.168)), dot(c, vec3(0.272, 0.534, 0.131)));
    c = mix(c, min(s, vec3(1.0)), fSepia);
  }
  if (fInvert > 0.0) c = mix(c, 1.0 - c, fInvert);
  if (fPoster >= 2.0) c = floor(c * (fPoster - 1.0) + 0.5) / (fPoster - 1.0);
  if (fScan > 0.0) {
    float s = 0.5 + 0.5 * sin(vUv.y * fScanN * 6.28318);
    c *= 1.0 - fScan * 0.55 * (1.0 - s);
    c *= 1.0 - fScan * 0.06 * (0.5 + 0.5 * sin(fTime * 50.0));
  }
  if (fGrain > 0.0) {
    float nse = hash(vUv * vec2(1931.0, 1087.0) + fract(fTime * 7.13) * 91.7) - 0.5;
    c += nse * fGrain * 0.35;
  }
  c = clamp(c, 0.0, 1.0);
  float a = clamp(t.a, 0.0, 1.0);
  vec3 pre = c * a;
  // ---- drop shadow (under the picture) ----
  if (fShadow.w > 0.0) {
    vec2 so = uv - fShadow.xy * uTexel;
    float sa = matteAt(so);
    if (fShadow.z > 0.0) {
      float acc = sa, n = 1.0;
      for (int i = 0; i < 12; i++) {
        float an = float(i) * 0.5236;
        acc += matteAt(so + vec2(cos(an), sin(an)) * fShadow.z * uTexel);
        acc += matteAt(so + vec2(cos(an), sin(an)) * fShadow.z * 0.5 * uTexel);
        n += 2.0;
      }
      sa = acc / n;
    }
    sa *= fShadow.w * maskAlpha(vUv);
    a = a + sa * (1.0 - a);
  }
  a *= uOpacity;
  pre *= uOpacity;
  if (uWipe.x > 0.5) {
    float x = uWipe.z > 0.0 ? vUv.x : 1.0 - vUv.x;
    float w = 1.0 - smoothstep(uWipe.y - 0.01, uWipe.y + 0.01, x);
    a *= w; pre *= w;
  }
  outColor = vec4(pre, a);
}`;

// RGBA frame -> packed I420 (BT.709, limited range). Output texel = 4 consecutive bytes of a plane.
const FS_YUV = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uSize;
out vec4 o;
vec3 rgbAt(vec2 p) { return texture(uSrc, vec2(p.x / uSize.x, 1.0 - p.y / uSize.y)).rgb; }
float fY(vec3 c) { return (16.0 + 219.0 * dot(c, vec3(0.2126, 0.7152, 0.0722))) / 255.0; }
float fU(vec3 c) { return (128.0 + 224.0 * (-0.1146 * c.r - 0.3854 * c.g + 0.5 * c.b)) / 255.0; }
float fV(vec3 c) { return (128.0 + 224.0 * (0.5 * c.r - 0.4542 * c.g - 0.0458 * c.b)) / 255.0; }
void main() {
  int W = int(uSize.x), H = int(uSize.y);
  int x = int(gl_FragCoord.x), r = int(gl_FragCoord.y);
  vec4 res;
  if (r < H) {
    for (int k = 0; k < 4; k++) res[k] = fY(rgbAt(vec2(float(4 * x + k) + 0.5, float(r) + 0.5)));
  } else {
    int q = H / 4;
    bool isV = r >= H + q;
    int rr = r - H - (isV ? q : 0);
    int cw = W / 2;
    for (int k = 0; k < 4; k++) {
      int i = rr * W + 4 * x + k;
      int ux = i - (i / cw) * cw, uy = i / cw;
      vec3 c = rgbAt(vec2(float(2 * ux + 1), float(2 * uy + 1)));
      res[k] = isV ? fV(c) : fU(c);
    }
  }
  o = clamp(res, 0.0, 1.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

function program(gl, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VS));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'aPos');
  gl.bindAttribLocation(p, 1, 'aUv');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    u[info.name] = gl.getUniformLocation(p, info.name);
  }
  return { p, u };
}

// ----- curves: monotone cubic interpolation -> 256 samples -----
export function sampleCurve(points) {
  const pts = points.slice().sort((a, b) => a[0] - b[0]);
  const out = new Float32Array(256);
  const n = pts.length;
  if (n < 2) { for (let i = 0; i < 256; i++) out[i] = i / 255; return out; }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / Math.max(1e-6, xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  for (let k = 0; k < 256; k++) {
    const x = k / 255;
    let i = 0;
    if (x <= xs[0]) { out[k] = ys[0]; continue; }
    if (x >= xs[n - 1]) { out[k] = ys[n - 1]; continue; }
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h;
    const t2 = t * t, t3 = t2 * t;
    out[k] = (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
    out[k] = Math.min(1, Math.max(0, out[k]));
  }
  return out;
}

const isIdentity = (pts) => pts.length === 2 && pts[0][0] === 0 && pts[0][1] === 0 && pts[1][0] === 1 && pts[1][1] === 1;
export function curvesActive(curves) {
  return curves && !(isIdentity(curves.m) && isIdentity(curves.r) && isIdentity(curves.g) && isIdentity(curves.b));
}

export function parseCube(text) {
  let size = 0;
  const data = [];
  let dmin = [0, 0, 0], dmax = [1, 1, 1];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line[0] === '#') continue;
    if (/^LUT_3D_SIZE/i.test(line)) { size = parseInt(line.split(/\s+/)[1], 10); continue; }
    if (/^DOMAIN_MIN/i.test(line)) { dmin = line.split(/\s+/).slice(1).map(Number); continue; }
    if (/^DOMAIN_MAX/i.test(line)) { dmax = line.split(/\s+/).slice(1).map(Number); continue; }
    if (/^[A-Z_]/i.test(line)) continue;
    const v = line.split(/\s+/).map(Number);
    if (v.length >= 3 && !v.slice(0, 3).some(isNaN)) data.push(v[0], v[1], v[2]);
  }
  if (!size || data.length < size * size * size * 3) throw new Error('Not a valid 3D .cube LUT');
  const arr = new Float32Array(data.slice(0, size * size * size * 3));
  for (let i = 0; i < arr.length; i++) {
    const ch = i % 3;
    arr[i] = (arr[i] - dmin[ch]) / ((dmax[ch] - dmin[ch]) || 1);
  }
  return { size, data: arr };
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false, alpha: false });
    if (!gl) throw new Error('WebGL2 is not available on this computer');
    this.gl = gl;
    this.layer = program(gl, FS_LAYER);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 8);
    this.texCache = new WeakMap();
    this.curveCache = new Map();
    this.lutCache = new Map();
    this.solidTex = this._tex();
    gl.bindTexture(gl.TEXTURE_2D, this.solidTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    // dummy 3D texture so the sampler is always valid
    this.dummy3d = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, this.dummy3d);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    this.fbos = [];
    this.w = 0; this.h = 0;
    this.small = null;
  }

  _tex() {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  _fbo(w, h) {
    const gl = this.gl;
    const tex = this._tex();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fb, tex, w, h };
  }

  resize(w, h) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    if (w === this.w && h === this.h) return;
    const gl = this.gl;
    this.fbos.forEach((f) => { gl.deleteFramebuffer(f.fb); gl.deleteTexture(f.tex); });
    this.canvas.width = w; this.canvas.height = h;
    this.w = w; this.h = h;
    this.fbos = [this._fbo(w, h), this._fbo(w, h)];
  }

  uploadSource(src, dynamic) {
    const gl = this.gl;
    let entry = this.texCache.get(src);
    if (!entry) { entry = { tex: this._tex(), version: -1 }; this.texCache.set(src, entry); }
    const ver = dynamic === true ? Math.random() : dynamic;
    if (entry.version !== ver) {
      gl.bindTexture(gl.TEXTURE_2D, entry.tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
        entry.version = ver;
      } catch (e) { return null; }
    }
    return entry.tex;
  }

  curveTexture(curves) {
    const key = JSON.stringify(curves);
    let t = this.curveCache.get(key);
    if (t) return t;
    const gl = this.gl;
    const m = sampleCurve(curves.m), r = sampleCurve(curves.r), g = sampleCurve(curves.g), b = sampleCurve(curves.b);
    const px = new Uint8Array(256 * 4);
    const look = (arr, v) => arr[Math.min(255, Math.max(0, Math.round(v * 255)))];
    for (let i = 0; i < 256; i++) {
      const mv = m[i];
      px[i * 4] = Math.round(look(r, mv) * 255);
      px[i * 4 + 1] = Math.round(look(g, mv) * 255);
      px[i * 4 + 2] = Math.round(look(b, mv) * 255);
      px[i * 4 + 3] = 255;
    }
    t = this._tex();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (this.curveCache.size > 64) {
      const first = this.curveCache.keys().next().value;
      gl.deleteTexture(this.curveCache.get(first));
      this.curveCache.delete(first);
    }
    this.curveCache.set(key, t);
    return t;
  }

  lutTexture(id, lut) {
    if (!lut) return null;
    let e = this.lutCache.get(id);
    if (e) return e;
    const gl = this.gl;
    const parsed = lut._parsed || (lut._parsed = parseCube(lut.text));
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, tex);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.CLAMP_TO_EDGE);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB16F, parsed.size, parsed.size, parsed.size, 0, gl.RGB, gl.FLOAT, parsed.data);
    e = { tex, size: parsed.size };
    this.lutCache.set(id, e);
    return e;
  }

  _setGrade(prog, g, luts, bypass) {
    const gl = this.gl, u = prog.u;
    gl.uniform1i(u.uBypass, bypass || !g ? 1 : 0);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_3D, this.dummy3d);
    gl.uniform1i(u.uLut, 2);
    gl.uniform1i(u.uHasLut, 0);
    gl.uniform1i(u.uHasCurve, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.solidTex);
    gl.uniform1i(u.uCurve, 1);
    gl.uniform1f(u.uSharpen, 0);
    if (!g || bypass) { gl.uniform1f(u.uVignette, 0); return; }
    const add = (m, v) => [m + v[0], m + v[1], m + v[2]];
    gl.uniform1f(u.uExposure, g.exposure);
    gl.uniform1f(u.uContrast, g.contrast);
    gl.uniform1f(u.uPivot, g.pivot);
    gl.uniform1f(u.uSat, g.saturation);
    gl.uniform1f(u.uHue, (g.hue * Math.PI) / 180);
    gl.uniform1f(u.uShadows, g.shadows);
    gl.uniform1f(u.uHighlights, g.highlights);
    gl.uniform1f(u.uVignette, g.vignette);
    gl.uniform1f(u.uSharpen, g.sharpen || 0);
    gl.uniform3fv(u.uLift, add(g.liftM, g.lift));
    gl.uniform3fv(u.uGamma, add(1 + g.gammaM, g.gamma));
    gl.uniform3fv(u.uGain, add(1 + g.gainM, g.gain));
    gl.uniform3fv(u.uOffset, add(g.offsetM, g.offset));
    const t = g.temperature, ti = g.tint;
    gl.uniform3fv(u.uWB, [1 + t * 0.004 + ti * 0.002, 1 - ti * 0.004, 1 - t * 0.004 + ti * 0.002]);
    if (curvesActive(g.curves)) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.curveTexture(g.curves));
      gl.uniform1i(u.uHasCurve, 1);
    }
    if (g.lut && luts && luts[g.lut]) {
      try {
        const l = this.lutTexture(g.lut, luts[g.lut]);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_3D, l.tex);
        gl.uniform1i(u.uHasLut, 1);
        gl.uniform1f(u.uLutSize, l.size);
        gl.uniform1f(u.uLutMix, g.lutMix);
      } catch (e) { /* bad LUT */ }
    }
  }

  // Effects uniforms. `k` scales pixel-sized params from project pixels to source texels.
  _setFx(P, fx, time, k) {
    const gl = this.gl, u = P.u;
    const f1 = (name, v) => gl.uniform1f(u[name], v);
    for (const name of ['fBlur', 'fGlow', 'fGlowThr', 'fGlowRad', 'fPixel', 'fGrain', 'fAberr', 'fLens', 'fBW', 'fSepia', 'fInvert', 'fPoster', 'fScan', 'fScanN', 'fEdge', 'fMBlur', 'fMBlurAng', 'fZBlur', 'fGlitch']) f1(name, 0);
    f1('fTime', time);
    gl.uniform1i(u.fMirror, 0);
    for (const v4 of ['fKey', 'fKeyX', 'fLuma', 'fTint', 'fMask', 'fMask2', 'fShadow']) gl.uniform4f(u[v4], 0, 0, 0, 0);
    gl.uniform3f(u.fKeyP, 0, 0, 0);
    if (!fx) return;
    for (const e of fx) {
      if (e.enabled === false) continue;
      const p = e.params;
      switch (e.type) {
        case 'blur': f1('fBlur', p.radius * k); break;
        case 'glow': f1('fGlow', p.amount); f1('fGlowThr', p.threshold); f1('fGlowRad', p.radius * k); break;
        case 'pixelate': f1('fPixel', p.size * k); break;
        case 'grain': f1('fGrain', p.amount); break;
        case 'aberration': f1('fAberr', p.amount * k); break;
        case 'lens': f1('fLens', p.amount); break;
        case 'bw': f1('fBW', p.amount); break;
        case 'sepia': f1('fSepia', p.amount); break;
        case 'invert': f1('fInvert', p.amount); break;
        case 'posterize': f1('fPoster', p.levels); break;
        case 'scanlines': f1('fScan', p.amount); f1('fScanN', p.count); break;
        case 'edge': f1('fEdge', p.amount); break;
        case 'mirror': gl.uniform1i(u.fMirror, +p.mode); break;
        case 'chromakey': {
          const c = hexToRgb(p.color);
          gl.uniform4f(u.fKey, c[0], c[1], c[2], 1);
          gl.uniform3f(u.fKeyP, p.similarity, p.smoothness, p.spill);
          gl.uniform4f(u.fKeyX, p.choke || 0, (p.edge || 0) * k, p.matte ? 1 : 0, 0);
          break;
        }
        case 'mask': gl.uniform4f(u.fMask, p.cx, p.cy, p.w, p.h); gl.uniform4f(u.fMask2, 1, +p.shape, p.feather, p.invert ? 1 : 0); break;
        case 'shadow': {
          const a = (p.angle * Math.PI) / 180;
          gl.uniform4f(u.fShadow, Math.cos(a) * p.distance * k, Math.sin(a) * p.distance * k, p.softness * k, p.opacity);
          break;
        }
        case 'motionblur': f1('fMBlur', p.length * k); f1('fMBlurAng', (p.angle * Math.PI) / 180); break;
        case 'zoomblur': f1('fZBlur', p.amount); break;
        case 'tint': { const c = hexToRgb(p.color); gl.uniform4f(u.fTint, c[0], c[1], c[2], p.amount); break; }
        case 'glitch': f1('fGlitch', p.amount); f1('fTime', time * p.speed); break;
        case 'lumakey': gl.uniform4f(u.fLuma, 1, p.threshold, p.softness, p.invert ? 1 : 0); break;
        default: break;
      }
    }
  }

  // layers: [{type:'layer'|'adjust', ...}] in bottom-to-top order. project space = pw x ph pixels.
  render(layers, pw, ph, bg, luts, bypass) {
    const gl = this.gl;
    const cur = this._compose(layers, pw, ph, bg, luts, bypass, this.fbos, false);
    this.cur = cur;
    // present
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbos[cur].fb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }

  // Called once per frame before nested timelines are composed
  beginFrame() { this.nestIdx = 0; }

  // Compose a nested (compound) timeline into its own buffer pair and return the texture.
  renderNested(layers, pw, ph, depth, luts, bypass) {
    this.nestPool = this.nestPool || [];
    const i = this.nestIdx = (this.nestIdx || 0) + 1;
    let pair = this.nestPool[i];
    if (!pair || pair[0].w !== this.w || pair[0].h !== this.h) {
      if (pair) pair.forEach((f) => { this.gl.deleteFramebuffer(f.fb); this.gl.deleteTexture(f.tex); });
      pair = this.nestPool[i] = [this._fbo(this.w, this.h), this._fbo(this.w, this.h)];
    }
    const cur = this._compose(layers, pw, ph, null, luts, bypass, pair, true);
    return pair[cur].tex;
  }

  _compose(layers, pw, ph, bg, luts, bypass, fbos, transparent) {
    const gl = this.gl;
    let cur = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[0].fb);
    gl.viewport(0, 0, this.w, this.h);
    const c = hexToRgb(bg || '#000000');
    gl.clearColor(c[0], c[1], c[2], transparent ? 0 : 1);
    if (transparent) gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);

    for (let L of layers) {
      let tex;
      if (L.type === 'adjust') {
        // copy what is below, then draw the processed version of it on top (opacity = mix)
        const src = fbos[cur], dst = fbos[1 - cur];
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, src.fb);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst.fb);
        gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        cur = 1 - cur;
        tex = src.tex;
        L = { ...L, sw: pw, sh: ph, tw: this.w, th: this.h, fill: true, flipV: !L.flipV, blend: 'normal', scale: L.scale || 1 };
      } else if (L.solid) tex = this.solidTex;
      else if (L.tex) tex = L.tex;
      else {
        tex = this.uploadSource(L.source, L.version);
        if (!tex) continue;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[cur].fb);
      gl.viewport(0, 0, this.w, this.h);
      gl.enable(gl.BLEND);
      switch (L.blend) {
        case 'add': gl.blendFunc(gl.ONE, gl.ONE); break;
        case 'screen': gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); break;
        case 'multiply': gl.blendFunc(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA); break;
        default: gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      const P = this.layer;
      gl.useProgram(P.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(P.u.uTex, 0);
      gl.uniform1f(P.u.uOpacity, L.opacity);
      gl.uniform2f(P.u.uTexel, 1 / (L.tw || L.sw || 1), 1 / (L.th || L.sh || 1));
      // pixel-sized effect params are given in project pixels -> convert to source texels
      const ssw = L.solid ? pw : L.sw, ssh = L.solid ? ph : L.sh;
      const dispW = ssw * (L.fill ? 1 : Math.min(pw / ssw, ph / ssh)) * (L.scale || 1);
      L.fxScale = (L.tw || ssw) / Math.max(1, dispW);
      gl.uniform3fv(P.u.uWipe, L.wipe || [0, 0, 1]);
      gl.uniform1i(P.u.uSolid, L.solid ? 1 : 0);
      gl.uniform3fv(P.u.uSolidColor, L.solid ? hexToRgb(L.color) : [1, 1, 1]);
      this._setGrade(P, L.grade, luts, bypass);
      this._setFx(P, L.fx, L.time || 0, L.fxScale || 1);
      // drawn masks: rasterized shape texture on unit 3
      if (L.maskCanvas) {
        const mt = this.uploadSource(L.maskCanvas, L.maskVersion);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, mt || this.solidTex);
        gl.uniform1i(P.u.uHasMask, mt ? 1 : 0);
      } else {
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, this.solidTex);
        gl.uniform1i(P.u.uHasMask, 0);
      }
      gl.uniform1i(P.u.uMaskTex, 3);
      gl.bufferData(gl.ARRAY_BUFFER, quad(L, pw, ph), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);
    return cur;
  }

  readPixels() {
    const gl = this.gl;
    const out = new Uint8Array(this.w * this.h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos[this.cur || 0].fb);
    gl.readPixels(0, 0, this.w, this.h, gl.RGBA, gl.UNSIGNED_BYTE, out);
    return out;
  }

  // Can this output size be packed as I420 (YUV 4:2:0)? Width must be /8 and height /4.
  yuvOk() { return this.w % 8 === 0 && this.h % 4 === 0; }

  // GPU pass: convert the finished RGBA frame into planar I420 bytes packed into an RGBA8 target
  // of (w/4) x (1.5h): Y rows first, then U rows, then V rows (top-down, ready for the encoder).
  _yuvPass() {
    const gl = this.gl;
    if (!this.yuvProg) {
      this.yuvProg = program(gl, FS_YUV);
    }
    const tw = this.w / 4, th = this.h * 1.5;
    if (!this.yuv || this.yuv.w !== tw || this.yuv.h !== th) {
      if (this.yuv) { gl.deleteFramebuffer(this.yuv.fb); gl.deleteTexture(this.yuv.tex); }
      this.yuv = this._fbo(tw, th);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.yuv.fb);
    gl.viewport(0, 0, tw, th);
    gl.disable(gl.BLEND);
    gl.useProgram(this.yuvProg.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fbos[this.cur || 0].tex);
    gl.uniform1i(this.yuvProg.u.uSrc, 0);
    gl.uniform2f(this.yuvProg.u.uSize, this.w, this.h);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 0, 1, 1, -1, 1, 0, 1, -1, 1, 0, 1, 1, 1, 1, 1, 1, 1]), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.viewport(0, 0, this.w, this.h);
    return { fb: this.yuv.fb, w: tw, h: th };
  }

  // Asynchronous readback through pixel-pack buffers: start the copy now, collect it later,
  // so the GPU->CPU transfer overlaps with preparing the next frame.
  // yuv=true returns I420 bytes (w*h*1.5) instead of RGBA (w*h*4).
  readStart(yuv = false) {
    const gl = this.gl;
    const src = yuv ? this._yuvPass() : { fb: this.fbos[this.cur || 0].fb, w: this.w, h: this.h };
    const size = src.w * src.h * 4;
    this.pbos = this.pbos || [];
    if (!this.pbos.length || this.pbos[0].size !== size) {
      this.pbos.forEach((p) => gl.deleteBuffer(p.buf));
      this.pbos = [0, 1, 2].map(() => {
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf);
        gl.bufferData(gl.PIXEL_PACK_BUFFER, size, gl.STREAM_READ);
        return { buf, size };
      });
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      this.pboIdx = 0;
    }
    const p = this.pbos[this.pboIdx++ % this.pbos.length];
    gl.bindFramebuffer(gl.FRAMEBUFFER, src.fb);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, p.buf);
    gl.readPixels(0, 0, src.w, src.h, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    return { p, fence, size };
  }

  async readFinish(r) {
    const gl = this.gl;
    for (let i = 0; i < 2000; i++) {
      const s = gl.clientWaitSync(r.fence, 0, 0);
      if (s === gl.ALREADY_SIGNALED || s === gl.CONDITION_SATISFIED) break;
      if (s === gl.WAIT_FAILED) break;
      await new Promise((res) => setTimeout(res, 1));
    }
    gl.deleteSync(r.fence);
    const out = new Uint8Array(r.size);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, r.p.buf);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, out);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    return out;
  }

  // downsampled copy of the last frame for scopes
  readSmall(sw, sh) {
    const gl = this.gl;
    if (!this.small || this.small.w !== sw || this.small.h !== sh) {
      if (this.small) { gl.deleteFramebuffer(this.small.fb); gl.deleteTexture(this.small.tex); }
      this.small = this._fbo(sw, sh);
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbos[this.cur || 0].fb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.small.fb);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, sw, sh, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.small.fb);
    const out = new Uint8Array(sw * sh * 4);
    gl.readPixels(0, 0, sw, sh, gl.RGBA, gl.UNSIGNED_BYTE, out);
    return out;
  }
}

// Build a transformed quad (triangle strip) in NDC with crop-aware UVs.
// Build the clip's quad (triangle strip) in NDC with perspective-correct UVs.
// Supports crop, flip, 2D rotation, 3D tilt (rotX/rotY) and a 4-corner pin (L.pin, project pixels tl,tr,br,bl).
export function quadCorners(L, pw, ph) {
  const sw = L.solid ? pw : L.sw, sh = L.solid ? ph : L.sh;
  const fit = L.fill ? 1 : Math.min(pw / sw, ph / sh);
  const cl = L.cropL || 0, cr = L.cropR || 0, ct = L.cropT || 0, cb = L.cropB || 0;
  const w = sw * fit * L.scale, h = sh * fit * L.scale;
  const cx = pw / 2 + L.x, cy = ph / 2 + L.y;
  const x0 = -w / 2 + cl * w, x1 = w / 2 - cr * w;
  const y0 = -h / 2 + ct * h, y1 = h / 2 - cb * h;
  if (L.pin) return L.pin;
  const a = (L.rotation * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  const rx = ((L.rotX || 0) * Math.PI) / 180, ry = ((L.rotY || 0) * Math.PI) / 180;
  const f = Math.max(pw, ph) * 1.4; // camera distance (about a 40 degree lens)
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => {
    const X1 = x * Math.cos(ry), Z1 = -x * Math.sin(ry);
    const Y2 = y * Math.cos(rx) - Z1 * Math.sin(rx), Z2 = y * Math.sin(rx) + Z1 * Math.cos(rx);
    const X3 = X1 * ca - Y2 * sa, Y3 = X1 * sa + Y2 * ca;
    const s = f / Math.max(f * 0.05, f + Z2);
    return [cx + X3 * s, cy + Y3 * s];
  });
}

function quad(L, pw, ph) {
  const cl = L.cropL || 0, cr = L.cropR || 0, ct = L.cropT || 0, cb = L.cropB || 0;
  let u0 = L.pin ? 0 : cl, u1 = L.pin ? 1 : 1 - cr, v0 = L.pin ? 0 : ct, v1 = L.pin ? 1 : 1 - cb;
  if (L.flipH) [u0, u1] = [u1, u0];
  if (L.flipV) [v0, v1] = [v1, v0];
  const p = quadCorners(L, pw, ph); // tl, tr, br, bl
  // projective weights from the diagonals' intersection (keeps textures straight in perspective)
  const q = [1, 1, 1, 1];
  const [A, B, C, D] = p;
  const den = (C[0] - A[0]) * (D[1] - B[1]) - (C[1] - A[1]) * (D[0] - B[0]);
  if (Math.abs(den) > 1e-9) {
    const t = ((B[0] - A[0]) * (D[1] - B[1]) - (B[1] - A[1]) * (D[0] - B[0])) / den;
    const s = ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) / den;
    if (t > 0 && t < 1 && s > 0 && s < 1) {
      const ix = A[0] + t * (C[0] - A[0]), iy = A[1] + t * (C[1] - A[1]);
      const d = p.map(([x, y]) => Math.hypot(x - ix, y - iy));
      q[0] = (d[0] + d[2]) / d[2]; q[2] = (d[2] + d[0]) / d[0];
      q[1] = (d[1] + d[3]) / d[3]; q[3] = (d[3] + d[1]) / d[1];
    }
  }
  const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  const V = (i) => [(p[i][0] / pw) * 2 - 1, 1 - (p[i][1] / ph) * 2, uv[i][0] * q[i], uv[i][1] * q[i], q[i]];
  return new Float32Array([...V(3), ...V(2), ...V(0), ...V(1)]); // bl, br, tl, tr
}
